/*
 * verify:nox-payroll — 給与確定サーバ TS（F2c-2）の DB 直・HTTP 無し係留。
 *   npm run verify:nox-payroll（事前に seed:f0 済み・env: URL/PUBLISHABLE/SECRET/SEED_PASSWORD）
 *
 * route は薄いラッパなので core/pure を直接 import して係留（seed は本節内で admin 投入・NOX-VERIFY-pay* 命名・
 * 未来の空 period 2026-09/2026-10 に隔離・再実行冪等・dev 専用の建付け維持）。
 *
 * 係留（plan §7 の7項目＋確定拒否ガード＋セルフレビュー確認2点）:
 *  1 PayInput 組み立ての正しさ（窓・cast.sales/hon・daily.hours・taxMode）
 *  2 champCnt ゴールデン（check_lines kind から集計・既知会計→champCnt=2）
 *  3 net 恒等（net===pay.net・extras は gross 内在化＝裁定26）
 *  4 権限拒否（decidePayrollAccess 純関数）
 *  5 プレビューが書き込まない（computePayrollDraft 前後で payroll_runs 件数不変）
 *  6 退職者 cast の確定（is_active=false でも対象列挙→finalize で payslip 生成）
 *  7 稼働ゼロ除外（売上も打刻も無い cast は行に出ない）
 *  8 確定拒否ガード（税区分未登録=no_tax／プラン未設定=no_plan を cast 名つき blockers・route は 422）
 *  9 get_cast_sales store スコープ（owner は org 内他店の全 cast 売上・manager は自店のみ＝確認1）
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { FIXTURE_USERS, STORE_A1, STORE_A2, loadEnvOrExit, endedRuns, fenceVerifyStoresOrThrow } from "./fixtures-f0"; // ★起票88: 確定の直前に run を「終了済み」にする（0158 ★3 の確定ガード）
import { payOf, simAddedPay, withholdingOf, type CompPlan, type PayInput, type Deduction } from "../lib/nox/pay"; // ★0172: withholdingOf（段0156-3）
import { roundYen, floorYen } from "../lib/nox/money";
import { resolvePayrollWindow } from "../lib/nox/payroll/window";
import { collectPeriod } from "../lib/nox/payroll/collect";
import { buildPayInput, type StoreMasters } from "../lib/nox/payroll/assemble";
import { computePayrollDraft, allocateCategory, employmentBlockerOf, sanctionWarningsOf } from "../lib/nox/payroll/core";
import { kpiOfDraftRows, payStatusOf, issuesOfDraft } from "../lib/nox/payroll/ui-calc";
import { adoptedMethodsOf, compSummaryOf, prepItemOf, PREP_ITEMS } from "../lib/nox/comp-methods";
import { simulate, type SimInput } from "../lib/nox/payroll/sim";
import { decidePayrollAccess, decideTaxReportAccess, decideReopenAccess } from "../lib/nox/payroll/authz";
import { Client as PgClient } from "pg"; // ★B5 9 段目: 静的確認（pg_proc）用・★0154 段（calc_period）
import { pgTx } from "./fixtures-pgtx"; // ★0154
import { readdirSync, readFileSync } from "node:fs";
import { breakdownLinesOf } from "../lib/nox/payroll/breakdown-lines"; // ★便 N1014 A-4

const env = loadEnvOrExit([
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SEED_PASSWORD",
  "SUPABASE_DB_URL", // ★B5 9 段目（A2 静的確認・pg_proc）
]);

// ★裁定113 追補: PR_INVERT=1 で全 check の期待を反転（全赤）・PR_BREAK=1 で 113 節の算術期待値を裏書き（1本のみ赤）
const INV = process.env.PR_INVERT === "1";
const BREAK = process.env.PR_BREAK === "1";
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  const eff = INV ? !ok : ok;
  if (eff) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

const P = "2026-09"; // 完全期間（P1 完備＋P2 退職＋A2 owner×他店）
const P2 = "2026-10"; // 未登録（P3=no_tax・P4=no_plan）
const CAST_NAMES = [
  "NOX-VERIFY-payP1", "NOX-VERIFY-payP2", "NOX-VERIFY-payP3", "NOX-VERIFY-payP4", "NOX-VERIFY-payNo", "NOX-VERIFY-payA2",
  "NOX-VERIFY-payI1", "NOX-VERIFY-payI2", "NOX-VERIFY-payI3", "NOX-VERIFY-payI4", "NOX-VERIFY-payI5", // #32 incentive 係留用
  "NOX-VERIFY-payFED", "NOX-VERIFY-payFE1", "NOX-VERIFY-payFE2", "NOX-VERIFY-payFE3", "NOX-VERIFY-payFEV", // F2e-1 売掛天引き
  "NOX-VERIFY-payORD", "NOX-VERIFY-payAD1", "NOX-VERIFY-payOK1", "NOX-VERIFY-payBW", "NOX-VERIFY-payALL", // F2e-2 前借り/送り
  "NOX-VERIFY-payReopen", // D1 給与確定解除 reopen サイクル段
  "NOX-VERIFY-payMark", // ★B5 9 段目（A1 RLS スコープ・A3 mark_paid）
  "NOX-VERIFY-payCP1", "NOX-VERIFY-payCP2", // mig0114 set_cast_plan 同値検証（段内で即消し・teardown は保険）
  "NOX-VERIFY-pay97A", "NOX-VERIFY-pay97B", "NOX-VERIFY-pay97C", "NOX-VERIFY-pay97D", // 裁定97 適用行フォールバック（段内で即消し・teardown は保険）
];
const AR_PERIODS = ["2027-01", "2027-03", "2027-05"]; // F2e-1 隔離 period
const F2E2_PERIODS = ["2027-07", "2027-08", "2027-09", "2027-11", "2027-12"]; // F2e-2 隔離 period（前借り/送り）
const REOPEN_PERIODS = ["2029-01"]; // D1 reopen サイクル段 隔離 period
const B5_PERIODS = ["2031-04", "2031-05"]; // ★B5 9 段目 隔離 period（A1=A2 店の run・A3=mark_paid の run）
const SEATS = ["NOX-VERIFY-paySeat", "NOX-VERIFY-paySeat2"];
const PLANS = ["NOX-VERIFY-payPlan", "NOX-VERIFY-payPlan2", "NOX-VERIFY-payPlanCP", "NOX-VERIFY-payPlanV2", "NOX-VERIFY-payPlanV2b",
  "NOX-VERIFY-payPlan97A1", "NOX-VERIFY-payPlan97A2", "NOX-VERIFY-payPlan97B", "NOX-VERIFY-payPlan97C", "NOX-VERIFY-payPlan97D"]; // 3本目=mig0114 段・4/5本目=mig0115 段・97* =裁定97 段

// ★起票#35: 異常終了時にも teardown を走らせるための参照。
//   本スイートは fixture 作成が `data!.id` の非 null 断言に依存するため、statement timeout 等で
//   data が null になるとその場で throw し、末尾の teardown に到達しない。すると
//   NOX-VERIFY-pay* の cast が store A1 に active のまま残り、**次 run の anon-guard 段35**
//   （verify:f0 の並びが anon-guard → payroll のため先に当たる）の
//   「kiosk_cast_list = 自店 active のみ（A1=2人）」が 2+N 行になって赤くなる。
//   段35 の wipe35() は `NOX-VERIFY-段35` 接頭辞しか消さないので payroll 由来は素通りする。
//   main() の catch から呼べるようモジュール層に参照を上げる（try/finally 化は本体 880 行の
//   再インデントになるため採らない＝差分を最小に保つ）。
let teardownRef: (() => Promise<void>) | null = null;

async function main() {
  await fenceVerifyStoresOrThrow(env, "verify:nox-payroll"); // ★門 14（相談役 12/13 18:25）: 書く前の柵（書く先の店が NOX-VERIFY- の会社か・読むだけ）
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signIn = async (key: "managerA1" | "ownerA" | "castA1a" | "staffA1") => {
    const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await c.auth.signInWithPassword({ email: FIXTURE_USERS[key].email, password: env.SEED_PASSWORD });
    if (error) {
      console.error(`✗ ${key} サインイン失敗（seed:f0 実行済みか確認）: ${error.message}`);
      process.exit(1);
    }
    return c;
  };
  const manager = await signIn("managerA1");
  const owner = await signIn("ownerA");

  const { data: sA1 } = await admin.from("stores").select("id, org_id").eq("name", STORE_A1).single();
  const storeA1Id = sA1!.id as string;
  const orgAId = sA1!.org_id as string;
  const { data: sA2 } = await admin.from("stores").select("id").eq("name", STORE_A2).single();
  const storeA2Id = sA2!.id as string;
  const { data: mgr } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
  const actorId = mgr!.id as string;

  // ── teardown（名前ベース・両店横断・再実行冪等）──
  async function teardown() {
    const { data: cs } = await admin.from("casts").select("id").in("name", CAST_NAMES);
    const castIds = (cs ?? []).map((r) => r.id as string);
    // F2e-1/F2e-2: receivables/advances/transport は casts を参照するため最初に削除
    if (castIds.length) {
      await admin.from("receivables").delete().in("cast_id", castIds);
      await admin.from("advances").delete().in("cast_id", castIds);
      await admin.from("transport").delete().in("cast_id", castIds);
    }
    const { data: runs } = await admin.from("payroll_runs").select("id").in("period", [P, P2, ...AR_PERIODS, ...F2E2_PERIODS, ...REOPEN_PERIODS, ...B5_PERIODS]).in("store_id", [storeA1Id, storeA2Id]);
    const runIds = (runs ?? []).map((r) => r.id as string);
    if (runIds.length) {
      await admin.from("payment_records").delete().in("run_id", runIds);
      await admin.from("payslips").delete().in("run_id", runIds);
      await admin.from("payroll_runs").delete().in("id", runIds);
    }
    const { data: seats } = await admin.from("seats").select("id").in("name", SEATS);
    const seatIds = (seats ?? []).map((r) => r.id as string);
    if (seatIds.length) {
      const { data: chks } = await admin.from("checks").select("id").in("seat_id", seatIds);
      const chkIds = (chks ?? []).map((r) => r.id as string);
      if (chkIds.length) {
        for (const t of ["check_cast_backs", "check_nominations", "check_lines"]) await admin.from(t).delete().in("check_id", chkIds);
        await admin.from("checks").delete().in("id", chkIds);
      }
    }
    if (castIds.length) {
      for (const t of ["punches", "shifts", "attendance", "cast_plan", "cast_tax_profiles", "cast_norms", "daily_pays"]) { // ★0156: daily_pays（cast FK）
        await admin.from(t).delete().in("cast_id", castIds);
      }
      await admin.from("casts").delete().in("id", castIds);
    }
    if (seatIds.length) await admin.from("seats").delete().in("id", seatIds);
    // 裁定97 段の planB は components を持つ＝FK 先を先に消さないと plan 削除が黙って失敗し残置される（起票#35 と同型の予防）
    const { data: pls } = await admin.from("comp_plans").select("id").in("name", PLANS);
    const planIds = (pls ?? []).map((r) => r.id as string);
    if (planIds.length) await admin.from("comp_plan_components").delete().in("plan_id", planIds);
    await admin.from("comp_plans").delete().in("name", PLANS);
    await admin.from("deductions").delete().eq("store_id", storeA1Id).like("name", "NOX-VERIFY-0156-%"); // ★0156 段の固定控除 fixture（override 行は run 削除で cascade）
    // #32 incentive（2026-11 隔離）
    await admin.from("attendance_incentives").delete().eq("store_id", storeA1Id).gte("biz_date", "2026-11-01").lte("biz_date", "2026-11-30");
  }
  teardownRef = teardown; // ★起票#35: 異常終了時の後始末に使う
  await teardown();

  // ── seed ──────────────────────────────────────────────────────
  const mkCast = async (name: string, active: boolean, storeId = storeA1Id) => {
    // mig0074 CHECK casts_active_left_on_chk: is_active = (left_on is null) ゆえ対で書く（固定日付＝時限装置化しない）。
    // ★0265（起票255 の決め ウ・2026-12-02）: 入店日を書かないと既定＝作った日（mig0074）＝過去の月の打刻が「入店日より前」になり payroll_finalize が 'work before joined' で断る＝入店日を固定の過去の日に（verify-nox-rls.ts:3287 と同じ形・柵は緩めない）
  const { data } = await admin.from("casts").insert({ org_id: orgAId, store_id: storeId, name, is_active: active, joined_on: "2026-01-01", left_on: active ? null : "2026-01-15" }).select("id").single();
    return data!.id as string;
  };
  const mkSeat = async (name: string, storeId: string) => {
    const { data } = await admin.from("seats").insert({ org_id: orgAId, store_id: storeId, name, kind: "卓", sort_order: 0, is_active: true }).select("id").single();
    return data!.id as string;
  };
  const mkPlan = async (name: string, storeId: string) => {
    const { data } = await admin.from("comp_plans").insert({
      org_id: orgAId, store_id: storeId, name, base: 5000, hon_back: 4000, jonai_back: 1500, dohan_back: 4000, sales_slide: [], point_slide: [], is_active: true,
    }).select("id").single();
    return data!.id as string;
  };
  const mkCheck = async (storeId: string, seatId: string, startedAt: string, nomCast: string, lines: { kind: string; unit: number; qty: number }[]) => {
    const { data: c } = await admin.from("checks").insert({
      org_id: orgAId, store_id: storeId, seat_id: seatId, status: "closed",
      started_at: startedAt, closed_at: startedAt, nom_type: "hon", service_rate: 10, round_unit: 100, round_mode: "down", created_by: actorId,
    }).select("id").single();
    const checkId = c!.id as string;
    let sort = 0;
    for (const l of lines) {
      await admin.from("check_lines").insert({
        org_id: orgAId, store_id: storeId, check_id: checkId, kind: l.kind, pay_group: "A",
        name_snapshot: l.kind, unit_price_snapshot: l.unit, qty: l.qty, line_total: l.unit * l.qty, sort_order: sort++,
      });
    }
    // ★R-2b（0119）: 本数はキャスト行 nom_kind 起点＝fixture も明示（default 'free' だと hon=0 になる）
    await admin.from("check_nominations").insert({ org_id: orgAId, store_id: storeId, check_id: checkId, cast_id: nomCast, ratio_weight: 1, position: 0, nom_kind: "hon", is_dohan: false });
    return checkId;
  };
  const mkPunchDay = async (cid: string, date: string, nextDay: string, storeId = storeA1Id) => {
    await admin.from("shifts").insert({ org_id: orgAId, store_id: storeId, cast_id: cid, date, start_hm: "20:00", end_hm: "25:00", status: "confirmed", created_by: actorId });
    await admin.from("punches").insert([
      { org_id: orgAId, store_id: storeId, cast_id: cid, punched_at: `${date}T20:00:00+09:00`, type: "in", source: "manager" },
      { org_id: orgAId, store_id: storeId, cast_id: cid, punched_at: `${nextDay}T01:00:00+09:00`, type: "out", source: "manager" },
    ]);
  };

  // store A1: P1（完備）・P2（退職）・P3（no_tax）・P4（no_plan）・pNo（稼働ゼロ）
  const p1 = await mkCast(CAST_NAMES[0], true);
  const p2 = await mkCast(CAST_NAMES[1], false);
  const p3 = await mkCast(CAST_NAMES[2], true);
  const p4 = await mkCast(CAST_NAMES[3], true);
  const pNo = await mkCast(CAST_NAMES[4], true);
  const seatId = await mkSeat(SEATS[0], storeA1Id);
  const planId = await mkPlan(PLANS[0], storeA1Id);
  for (const cid of [p1, p2, p3]) await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: planId, overrides_json: {}, valid_from: "2020-01-01" }); // ★教訓46（2026-10-01 便 M2）: valid_from 既定＝今日は月替わりで P=2026-09 の期末を超え 'plan 未設定' になる＝固定日
  // p4 は plan 無し（no_plan blocker）。p1/p2 のみ tax 登録（p3=no_tax）。
  for (const cid of [p1, p2]) await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
  await mkCheck(storeA1Id, seatId, "2026-09-10T22:00:00+09:00", p1, [{ kind: "set", unit: 10000, qty: 1 }, { kind: "champ", unit: 4000, qty: 2 }]);
  await mkCheck(storeA1Id, seatId, "2026-09-12T22:00:00+09:00", p2, [{ kind: "set", unit: 10000, qty: 1 }]);
  await mkPunchDay(p1, "2026-09-10", "2026-09-11");
  await mkPunchDay(p3, "2026-10-05", "2026-10-06"); // no_tax（P2 期間）
  await mkPunchDay(p4, "2026-10-06", "2026-10-07"); // no_plan（P2 期間・plan 無し）

  // store A2: owner×他店 確認用（castA2 完備・sales 11000）
  const a2 = await mkCast(CAST_NAMES[5], true, storeA2Id);
  const seat2 = await mkSeat(SEATS[1], storeA2Id);
  const plan2 = await mkPlan(PLANS[1], storeA2Id);
  await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA2Id, cast_id: a2, plan_id: plan2, overrides_json: {}, valid_from: "2020-01-01" }); // ★教訓46（2026-10-01）: 同上
  await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA2Id, cast_id: a2, mode: "委託" });
  await mkCheck(storeA2Id, seat2, "2026-09-14T22:00:00+09:00", a2, [{ kind: "set", unit: 10000, qty: 1 }]);

  // ── ★mig0114（C1-1）: set_cast_plan が期間化後も現行同値であることの実セッション検証 ──
  //   段内で fixture を作り段内で即消し（payroll 本体の run 集計に混ぜない）。teardown は保険。
  {
    const cp1 = await mkCast(CAST_NAMES[22], true);            // A1
    const cp2 = await mkCast(CAST_NAMES[23], true, storeA2Id); // A2（manager 他店 forbidden 用）
    const planCP = await mkPlan(PLANS[2], storeA1Id);
    try {
      // 新規割当（owner）: 現在行1・valid_to null・valid_from=今日（default）
      const { data: r1, error: e1 } = await owner.rpc("set_cast_plan", { p_cast_id: cp1, p_plan_id: planCP, p_overrides: {} });
      const { data: rows1 } = await admin.from("cast_plan").select("id, plan_id, valid_from, valid_to, overrides_json").eq("cast_id", cp1);
      check("mig0114 set_cast_plan 新規割当＝現在行1・valid_to null", !e1 && r1 === cp1
        && (rows1 ?? []).length === 1 && rows1![0].valid_to === null && rows1![0].plan_id === planCP,
        e1?.message ?? JSON.stringify(rows1));
      const rowId1 = rows1![0].id as string;
      // 上書き（owner・overrides 変更）: 行数1のまま・id 不変＝「現在行の上書き」の同値意味論
      const { error: e2 } = await owner.rpc("set_cast_plan", { p_cast_id: cp1, p_plan_id: planCP, p_overrides: { base: 6000 } });
      const { data: rows2 } = await admin.from("cast_plan").select("id, valid_to, overrides_json").eq("cast_id", cp1);
      check("mig0114 上書き＝行1のまま・id 不変・overrides 反映（履歴を作らない現行意味論）",
        !e2 && (rows2 ?? []).length === 1 && rows2![0].id === rowId1
        && (rows2![0].overrides_json as Record<string, unknown>).base === 6000,
        e2?.message ?? JSON.stringify(rows2));
      // manager 自店成功
      const { error: e3 } = await manager.rpc("set_cast_plan", { p_cast_id: cp1, p_plan_id: planCP, p_overrides: {} });
      check("mig0114 manager 自店成功", !e3, e3?.message);
      // manager 他店 forbidden
      const { error: e4 } = await manager.rpc("set_cast_plan", { p_cast_id: cp2, p_plan_id: plan2, p_overrides: {} });
      check("mig0114 manager 他店 forbidden", !!e4 && e4.message.includes("forbidden"), e4?.message ?? "通ってしまった");
      // plan inactive 拒否
      await admin.from("comp_plans").update({ is_active: false }).eq("id", planCP);
      const { error: e5 } = await owner.rpc("set_cast_plan", { p_cast_id: cp1, p_plan_id: planCP, p_overrides: {} });
      check("mig0114 plan inactive 拒否", !!e5 && e5.message.includes("plan inactive"), e5?.message ?? "通ってしまった");
      await admin.from("comp_plans").update({ is_active: true }).eq("id", planCP);
      // audit 形: 最新 set_cast_plan の after に期間列が載る（before/after=to_jsonb(現在行)）
      const { data: aud } = await admin.from("audit_logs").select("before_json, after_json")
        .eq("action", "set_cast_plan").eq("target", `cast_plan:${cp1}`)
        .order("at", { ascending: false }).limit(1);
      const aAfter = (aud ?? [])[0]?.after_json as Record<string, unknown> | undefined;
      check("mig0114 audit 形＝after に valid_from/valid_to（null）を含む現在行 jsonb",
        !!aAfter && "valid_from" in aAfter && aAfter.valid_to === null && aAfter.plan_id === planCP,
        JSON.stringify(aud));
      // ★逆張り（データ）: 現在行の2本目を admin 直 insert → 部分 unique が弾く
      const { error: eDup } = await admin.from("cast_plan").insert({
        cast_id: cp1, org_id: orgAId, store_id: storeA1Id, plan_id: planCP,
        overrides_json: {}, valid_from: "2020-01-01",
      });
      check("mig0114 ★現在行の2本目は部分 unique が拒否（cast_plan_current_uidx）",
        !!eDup && (eDup.message.includes("cast_plan_current_uidx") || eDup.message.includes("duplicate key")),
        eDup?.message ?? "通ってしまった");
      // 履歴行（valid_to 非 null）は許容＝部分 unique が現在行だけを縛ることの対
      const { error: eHist } = await admin.from("cast_plan").insert({
        cast_id: cp1, org_id: orgAId, store_id: storeA1Id, plan_id: planCP,
        overrides_json: {}, valid_from: "2020-01-01", valid_to: "2020-12-31",
      });
      const { data: rows3 } = await admin.from("cast_plan").select("id").eq("cast_id", cp1);
      check("mig0114 履歴行（valid_to あり）は共存できる＝計2行", !eHist && (rows3 ?? []).length === 2,
        eHist?.message ?? JSON.stringify(rows3));
    } finally {
      await admin.from("cast_plan").delete().in("cast_id", [cp1, cp2]);
      await admin.from("casts").delete().in("id", [cp1, cp2]);
      await admin.from("comp_plans").delete().eq("id", planCP);
    }
  }

  // ── ★mig0115（C1 §6-3）: set_comp_plan 16引数化＋set_comp_component の実セッション検証 ──
  {
    const staffS = await signIn("staffA1");
    let planV2: string | null = null;
    let compId: string | null = null;
    try {
      // 14引数相当（dohan 省略）＝従来同値: 成功し dohan は default per_count/null
      const { data: pv, error: eP14 } = await owner.rpc("set_comp_plan", {
        p_id: null, p_store_id: storeA1Id, p_name: PLANS[3], p_base: 5000,
        p_hon_back: 4000, p_jonai_back: 1500, p_dohan_back: 4000,
        p_sales_slide: [], p_point_slide: [], p_is_active: true,
        p_hon_back_mode: "per_count", p_hon_back_rate: null,
        p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
      });
      planV2 = (pv as string) ?? null;
      const { data: prow } = await admin.from("comp_plans")
        .select("dohan_back_mode, dohan_back_rate").eq("id", planV2 ?? "").single();
      check("mig0115 ★14引数相当（dohan 省略）は従来同値＝成功・dohan は per_count/null",
        !eP14 && !!planV2 && prow?.dohan_back_mode === "per_count" && prow?.dohan_back_rate === null,
        eP14?.message ?? JSON.stringify(prow));
      // 16引数 per_count 明示（update 経路）
      const { error: eP16 } = await owner.rpc("set_comp_plan", {
        p_id: planV2, p_store_id: storeA1Id, p_name: PLANS[3], p_base: 5100,
        p_hon_back: 4000, p_jonai_back: 1500, p_dohan_back: 4000,
        p_sales_slide: [], p_point_slide: [], p_is_active: true,
        p_hon_back_mode: "per_count", p_hon_back_rate: null,
        p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
        p_dohan_back_mode: "per_count", p_dohan_back_rate: null,
      });
      check("mig0115 16引数 per_count 明示の update 成功", !eP16, eP16?.message);
      // dohan rate は R-2b まで封印（裁定86-②）
      const { error: eR2b } = await owner.rpc("set_comp_plan", {
        p_id: planV2, p_store_id: storeA1Id, p_name: PLANS[3], p_base: 5100,
        p_hon_back: 4000, p_jonai_back: 1500, p_dohan_back: 4000,
        p_sales_slide: [], p_point_slide: [], p_is_active: true,
        p_hon_back_mode: "per_count", p_hon_back_rate: null,
        p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
        p_dohan_back_mode: "rate", p_dohan_back_rate: 50,
      });
      check("mig0115 ★dohan rate の封印（'dohan rate requires R-2b'）は 0175 v2 ★12 で解錠＝rate 50 が通る（便 ON-1・2026-10-26 pin 張替え）", !eR2b, eR2b?.message);
      { // 解錠後は per_count に戻して以降の段の前提（mode per_count）を保つ
        const { error: eBack } = await owner.rpc("set_comp_plan", {
          p_id: planV2, p_store_id: storeA1Id, p_name: PLANS[3], p_base: 5100,
          p_hon_back: 4000, p_jonai_back: 1500, p_dohan_back: 4000,
          p_sales_slide: [], p_point_slide: [], p_is_active: true,
          p_hon_back_mode: "per_count", p_hon_back_rate: null,
          p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
          p_dohan_back_mode: "per_count", p_dohan_back_rate: null,
        });
        check("mig0115 解錠後に per_count へ戻す（以降の段の前提）", !eBack, eBack?.message);
      }
      // set_comp_component: owner 成功（guarantee_min/amount）＋audit 形
      const { data: cid, error: eC1 } = await owner.rpc("set_comp_component", {
        p_id: null, p_plan_id: planV2, p_kind: "guarantee_min", p_mode: "amount",
        p_amount: 12000, p_rate: null, p_params: { unit: "month" } /* ★0202f（2026-11-22）: 前は意味の無い unit "day"（読まれていなかった）＝月の床の意図のまま "month" に */, p_priority: 100, p_is_active: true,
      });
      compId = (cid as string) ?? null;
      const { data: crow } = await admin.from("comp_plan_components")
        .select("kind, mode, amount, rate, params").eq("id", compId ?? "").single();
      check("mig0115 ★set_comp_component owner 成功＝行実在（guarantee_min/amount 12000）",
        !eC1 && !!compId && crow?.kind === "guarantee_min" && crow?.amount === 12000 && crow?.rate === null,
        eC1?.message ?? JSON.stringify(crow));
      const { data: audC } = await admin.from("audit_logs").select("before_json, after_json")
        .eq("action", "set_comp_component").eq("target", `comp_plan_components:${compId}`)
        .order("at", { ascending: false }).limit(1);
      const aC = (audC ?? [])[0];
      check("mig0115 audit 形＝before null / after に kind・amount を含む行 jsonb",
        !!aC && aC.before_json === null && (aC.after_json as Record<string, unknown>)?.kind === "guarantee_min",
        JSON.stringify(audC));
      // update 経路（rate 方式へ）
      const { error: eC2 } = await owner.rpc("set_comp_component", {
        p_id: compId, p_plan_id: planV2, p_kind: "achievement_bonus", p_mode: "rate",
        p_amount: null, p_rate: 30, p_params: { target_kind: "sales" }, p_priority: 90, p_is_active: true,
      });
      const { data: crow2 } = await admin.from("comp_plan_components")
        .select("kind, mode, rate, amount").eq("id", compId ?? "").single();
      check("mig0115 update 経路＝rate 方式へ置換（amount null/rate 30）",
        !eC2 && crow2?.mode === "rate" && crow2?.rate === 30 && crow2?.amount === null,
        eC2?.message ?? JSON.stringify(crow2));
      // 権限: manager / staff forbidden（owner のみ＝D3a）
      const { error: eCm } = await manager.rpc("set_comp_component", {
        p_id: null, p_plan_id: planV2, p_kind: "guarantee_min", p_mode: "amount",
        p_amount: 1000, p_rate: null, p_params: {}, p_priority: 100, p_is_active: true,
      });
      check("mig0115 manager forbidden（owner のみ）", !!eCm && eCm.message.includes("forbidden"), eCm?.message ?? "通ってしまった");
      const { error: eCs } = await staffS.rpc("set_comp_component", {
        p_id: null, p_plan_id: planV2, p_kind: "guarantee_min", p_mode: "amount",
        p_amount: 1000, p_rate: null, p_params: {}, p_priority: 100, p_is_active: true,
      });
      check("mig0115 staff forbidden", !!eCs && eCs.message.includes("forbidden"), eCs?.message ?? "通ってしまった");
      // raise 網羅: bad kind / pair 違反（amount 欠落・rate 同時）/ bad params / 不明 plan forbidden
      const base9 = { p_id: null, p_plan_id: planV2, p_kind: "guarantee_min", p_mode: "amount",
        p_amount: 1000, p_rate: null, p_params: {}, p_priority: 100, p_is_active: true };
      const { error: eK } = await owner.rpc("set_comp_component", { ...base9, p_kind: "point_rate" });
      const { error: eA } = await owner.rpc("set_comp_component", { ...base9, p_amount: null });
      const { error: eRt } = await owner.rpc("set_comp_component", { ...base9, p_rate: 40 });
      const { error: ePm } = await owner.rpc("set_comp_component", { ...base9, p_params: null });
      const { error: ePl } = await owner.rpc("set_comp_component", { ...base9, p_plan_id: randomUUID() });
      check("mig0115 raise 網羅＝bad kind／pair2種／bad params／不明 plan forbidden",
        !!eK && eK.message.includes("bad kind") && !!eA && eA.message.includes("bad amount")
        && !!eRt && eRt.message.includes("bad rate") && !!ePm && ePm.message.includes("bad params")
        && !!ePl && ePl.message.includes("forbidden"),
        JSON.stringify([eK?.message, eA?.message, eRt?.message, ePm?.message, ePl?.message]));
    } finally {
      if (compId) await admin.from("comp_plan_components").delete().eq("id", compId);
      if (planV2) await admin.from("comp_plans").delete().eq("id", planV2);
    }
  }

  // ── ★mig0116（裁定96-④）: set_cast_plan 4引数＝履歴生成と適用行選択の実セッション検証 ──
  //   fixture は mig0114 段と同型（段内で作り段内で消す・teardown は保険）。
  {
    const cph = await mkCast("NOX-VERIFY-payCP1", true); // 名は CAST_NAMES[22]＝teardown 対象
    const planH1 = await mkPlan(PLANS[2], storeA1Id);    // NOX-VERIFY-payPlanCP（0114 段は既に自消済み）
    try {
      // null 経路＝0114 と同値（現在行の上書き・行1・id 不変）
      const { error: eN0 } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH1, p_overrides: {}, p_valid_from: null });
      const { data: r0 } = await admin.from("cast_plan").select("id, valid_from, valid_to").eq("cast_id", cph);
      const rowId0 = r0?.[0]?.id as string;
      const { error: eN1 } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH1, p_overrides: { base: 6000 }, p_valid_from: null });
      const { data: r1 } = await admin.from("cast_plan").select("id, overrides_json").eq("cast_id", cph);
      check("mig0116 ★null 経路＝0114 同値（上書き・行1・id 不変）",
        !eN0 && !eN1 && (r1 ?? []).length === 1 && r1![0].id === rowId0
        && (r1![0].overrides_json as Record<string, unknown>).base === 6000,
        eN0?.message ?? eN1?.message ?? JSON.stringify(r1));
      // 過去日拒否
      const { error: ePast } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH1, p_overrides: {}, p_valid_from: "2020-01-01" });
      check("mig0116 ★過去日は断る（'bad valid_from'＝開いた行の開始日以前・0205 版 2 は確定済みの期なら 'period finalized'）", !!ePast && /bad valid_from|period finalized/.test(ePast.message), ePast?.message ?? "通ってしまった");
      // ★12/13・0316・Agoora の決め 12/12 22:58 で改めた（前＝「現在行 valid_from 以前（同日含む）は 'bad valid_from'」）:
      //   開いた行と同じ月（1 日でも途中の日でも）＝その場で上書き（行の数は増えない・開始日は変えない＝月の入口から作った行は月の 1 日・中身は新しい値）／開いた行より前の月は断る（'bad valid_from'・その月が確定済みなら 'period finalized'）。
      //   確定した月の 'period finalized' は 0316 の試走（trial_0316_1213・2027-05）と上の過去日の検査で見る。検査は 1 つのまま（件数 240 は変わらない）。
      const curFrom = (r0?.[0]?.valid_from as string);
      const { error: eSame } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH1, p_overrides: { base: 6500 }, p_valid_from: curFrom });
      const { data: rSame } = await admin.from("cast_plan").select("id, valid_from, valid_to, overrides_json").eq("cast_id", cph);
      const prevM = new Date(curFrom + "T00:00:00Z"); prevM.setUTCMonth(prevM.getUTCMonth() - 1, 1);
      const { error: ePrev } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH1, p_overrides: {}, p_valid_from: prevM.toISOString().slice(0, 10) });
      check("mig0116 ★0316: 開いた行と同じ月は上書き（行 1・開始日は変わらない・中身は新しい値）／開いた行より前の月は 'bad valid_from'（確定済みなら 'period finalized'）",
        !eSame && (rSame ?? []).length === 1 && rSame![0].valid_from === curFrom && rSame![0].valid_to === null && (rSame![0].overrides_json as Record<string, unknown>).base === 6500
        && !!ePrev && /bad valid_from|period finalized/.test(ePrev.message), eSame?.message ?? JSON.stringify({ rSame, prev: ePrev?.message ?? "通ってしまった" }));
      // 履歴生成: 翌月1日で切替 → 旧行 valid_to=前日・新行 open・計2行
      const nextMonth = new Date();
      nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 2, 1); // 確実に未来の月初（今日が月初でも安全側）
      const nm = nextMonth.toISOString().slice(0, 10);
      const planH2 = await mkPlan("NOX-VERIFY-payPlanCP2b", storeA1Id);
      const { error: eHist } = await owner.rpc("set_cast_plan", { p_cast_id: cph, p_plan_id: planH2, p_overrides: {}, p_valid_from: nm });
      const { data: r2 } = await admin.from("cast_plan").select("plan_id, valid_from, valid_to").eq("cast_id", cph).order("valid_from");
      const prevDay = new Date(nextMonth.getTime() - 86400_000).toISOString().slice(0, 10);
      check("mig0116 ★履歴生成＝旧行を valid_from-1 で閉じ新行を開く（計2行）",
        !eHist && (r2 ?? []).length === 2
        && r2![0].plan_id === planH1 && r2![0].valid_to === prevDay
        && r2![1].plan_id === planH2 && r2![1].valid_from === nm && r2![1].valid_to === null,
        eHist?.message ?? JSON.stringify(r2));
      // ★適用行選択（collect.ts と同一 filter の直接実測）: 当期（今日を含む期）は旧 plan・翌々月は新 plan
      const pick = async (periodStart: string) => {
        const { data } = await admin.from("cast_plan").select("plan_id").eq("cast_id", cph)
          .lte("valid_from", periodStart).or(`valid_to.is.null,valid_to.gte.${periodStart}`);
        return (data ?? []).map((x) => x.plan_id as string);
      };
      const today = new Date().toISOString().slice(0, 10);
      const cur = await pick(today);        // 当期＝旧行（期中変更は当期に効かない）
      const next = await pick(nm);          // 切替日以降の期＝新行
      check("mig0116 ★期中変更は当期に効かず（当期選択=旧 plan のみ）翌期に効く（=新 plan のみ）",
        cur.length === 1 && cur[0] === planH1 && next.length === 1 && next[0] === planH2,
        JSON.stringify({ cur, next }));
      await admin.from("comp_plans").delete().eq("id", planH2);
    } finally {
      await admin.from("cast_plan").delete().eq("cast_id", cph);
      await admin.from("casts").delete().eq("id", cph);
      await admin.from("comp_plans").delete().in("name", ["NOX-VERIFY-payPlanCP", "NOX-VERIFY-payPlanCP2b"]);
    }
  }

  // ── ★裁定97: collect 適用行の3段フォールバック（期首行→期間内最早→no_plan）の実測 ──
  //   fixture は set_cast_plan（4引数・実 owner セッション）で作る＝履歴生成経路そのもの。
  //   period は動的（今日+3年・同月）＝固定 period 群（2026/2027/2029-01）と衝突せず時限装置化もしない。
  //   段内で作り段内で消す（teardown は保険）。
  {
    const nowD = new Date();
    const y97 = nowD.getUTCFullYear() + 3;
    const mIdx = nowD.getUTCMonth(); // 0-11
    const P97 = `${y97}-${String(mIdx + 1).padStart(2, "0")}`;
    const P97nextStart = mIdx === 11 ? `${y97 + 1}-01-01` : `${y97}-${String(mIdx + 2).padStart(2, "0")}-01`;
    let cA: string | null = null, cB: string | null = null, cC: string | null = null, cD: string | null = null;
    let planA1: string | null = null, planA2: string | null = null, planB97: string | null = null, planC97: string | null = null, planD97: string | null = null;
    let chkB: string | null = null;
    try {
      cA = await mkCast("NOX-VERIFY-pay97A", true);
      cB = await mkCast("NOX-VERIFY-pay97B", true);
      cC = await mkCast("NOX-VERIFY-pay97C", true);
      cD = await mkCast("NOX-VERIFY-pay97D", true);
      planA1 = await mkPlan("NOX-VERIFY-payPlan97A1", storeA1Id);
      planA2 = await mkPlan("NOX-VERIFY-payPlan97A2", storeA1Id);
      planB97 = await mkPlan("NOX-VERIFY-payPlan97B", storeA1Id);
      planC97 = await mkPlan("NOX-VERIFY-payPlan97C", storeA1Id);
      planD97 = await mkPlan("NOX-VERIFY-payPlan97D", storeA1Id);
      for (const cid of [cA, cB, cC, cD]) {
        await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
      }
      // A: 期首行（今日〜）＋期中行（P97-15〜）＝set_cast_plan の履歴生成で作る
      const { error: eA1 } = await owner.rpc("set_cast_plan", { p_cast_id: cA, p_plan_id: planA1, p_overrides: {}, p_valid_from: null });
      const { error: eA2 } = await owner.rpc("set_cast_plan", { p_cast_id: cA, p_plan_id: planA2, p_overrides: {}, p_valid_from: `${P97}-15` });
      check("裁定97 fixture A: 履歴生成2回が成功（期首行＋期中行）", !eA1 && !eA2, eA1?.message ?? eA2?.message);
      // B: 期首行なし・期中割当のみ（現在行なし→新行のみの経路）＋components（guarantee/achievement）
      const { error: eB1 } = await owner.rpc("set_cast_plan", { p_cast_id: cB, p_plan_id: planB97, p_overrides: {}, p_valid_from: `${P97}-10` });
      const { error: eB2 } = await owner.rpc("set_comp_component", {
        p_id: null, p_plan_id: planB97, p_kind: "achievement_bonus", p_mode: "amount",
        p_amount: 3333, p_rate: null, p_params: { thresholds: [{ pct: 100, amount: 3333 }] } /* ★便 P173 T-2: {pct, amount} */, p_priority: 90, p_is_active: true,
      });
      const { error: eB3 } = await owner.rpc("set_comp_component", {
        p_id: null, p_plan_id: planB97, p_kind: "guarantee_min", p_mode: "amount",
        p_amount: 88888, p_rate: null, p_params: { unit: "month" } /* ★0202f（2026-11-22）: 同上（unit "day" は日給 × 出勤日数になった） */, p_priority: 100, p_is_active: true,
      });
      check("裁定97 fixture B: 期中割当＋components 2本が成功", !eB1 && !eB2 && !eB3,
        eB1?.message ?? eB2?.message ?? eB3?.message);
      await admin.from("cast_norms").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cB, period: P97, days_target: 0, dohan_target: 0, sales_target: 10000 });
      // C: backfill 型（期首より後の現在行のみ・valid_to null）
      const { error: eC97 } = await owner.rpc("set_cast_plan", { p_cast_id: cC, p_plan_id: planC97, p_overrides: {}, p_valid_from: `${P97}-05` });
      // D: 翌期行のみ（期間内に行なし）
      const { error: eD97 } = await owner.rpc("set_cast_plan", { p_cast_id: cD, p_plan_id: planD97, p_overrides: {}, p_valid_from: P97nextStart });
      check("裁定97 fixture C/D: backfill 行・翌期行が成功", !eC97 && !eD97, eC97?.message ?? eD97?.message);
      // 稼働（対象 cast 列挙に乗せる）: A/C/D=punch・B=sales（伝票）
      await mkPunchDay(cA, `${P97}-05`, `${P97}-06`);
      await mkPunchDay(cC, `${P97}-06`, `${P97}-07`);
      await mkPunchDay(cD, `${P97}-07`, `${P97}-08`);
      chkB = await mkCheck(storeA1Id, seatId, `${P97}-10T22:00:00+09:00`, cB, [{ kind: "set", unit: 10000, qty: 1 }]);

      const win97 = await resolvePayrollWindow(admin, storeA1Id, P97);
      const col97 = await collectPeriod(admin, manager, storeA1Id, win97);
      check("裁定97 zero-result ガード: 対象 cast は A/B/C/D の4人ちょうど", col97.casts.length === 4,
        JSON.stringify(col97.casts.map((c) => c.castName)));
      const rawA = col97.casts.find((c) => c.castId === cA);
      const rawB = col97.casts.find((c) => c.castId === cB);
      const rawC = col97.casts.find((c) => c.castId === cC);
      const rawD = col97.casts.find((c) => c.castId === cD);
      // A) 期首行あり＋期中行あり → 期首行（96-④ 不変の回帰）
      check("裁定97-A ★期首行＋期中行→期首行が適用（96-④ 不変）", !!rawA && rawA.plan?.id === planA1 && rawA.plan?.id !== planA2,
        JSON.stringify({ got: rawA?.plan?.id, wantA1: planA1, notA2: planA2 }));
      // B) 期首行なし・期中割当のみ → 期中行が適用＋components が計算に出る
      check("裁定97-B ★期首行なし→期間内最早の期中行が適用", !!rawB && rawB.plan?.id === planB97,
        JSON.stringify({ got: rawB?.plan?.id, want: planB97 }));
      const draft97 = await computePayrollDraft(admin, manager, storeA1Id, P97, { previewDefaults: true });
      const dB = draft97.rows.find((r) => r.castId === cB);
      check("裁定97-B ★期中行の components が計算に出る（achievement 3333・guarantee 床=gross 88888）",
        !!dB && dB.pay.achievementBonus === 3333 && dB.pay.guaranteeAdd > 0 && dB.pay.gross === 88888,
        JSON.stringify({ achv: dB?.pay.achievementBonus, guar: dB?.pay.guaranteeAdd, gross: dB?.pay.gross }));
      // C) backfill 型 → その行が適用＝現在行計算と同値（本番 0116 適用月の救済＝手貼りリスト注記の根拠）
      const { data: curC } = await admin.from("cast_plan").select("plan_id").eq("cast_id", cC).is("valid_to", null).single();
      check("裁定97-C ★backfill 型（期首後の現在行のみ）→その行が適用＝現在行と同値", !!rawC && rawC.plan?.id === planC97 && curC?.plan_id === planC97,
        JSON.stringify({ got: rawC?.plan?.id, want: planC97, cur: curC?.plan_id }));
      // D) 期首なし・期間内なし（翌期行のみ）→ no_plan blocker
      const blkD = draft97.blockers.find((b) => b.castId === cD && b.reason === "no_plan");
      check("裁定97-D ★翌期行のみ→plan null＋no_plan blocker・行は出ない",
        !!rawD && rawD.plan === null && !!blkD && !draft97.rows.find((r) => r.castId === cD),
        JSON.stringify({ plan: rawD?.plan, blockers: draft97.blockers }));
      check("裁定97 A/B/C は blocker にならない（no_plan は D のみ）",
        !draft97.blockers.some((b) => [cA, cB, cC].includes(b.castId)), JSON.stringify(draft97.blockers));
      // ★逆張り（データ）: 期首時点の有効行を admin 直 insert で2本にする → collect が throw（黙って片方を採らない）
      await admin.from("cast_plan").insert({
        cast_id: cA, org_id: orgAId, store_id: storeA1Id, plan_id: planA2,
        overrides_json: {}, valid_from: "2020-01-01", valid_to: `${P97}-20`,
      });
      let thrown97: string | null = null;
      try {
        await collectPeriod(admin, manager, storeA1Id, win97);
      } catch (e) {
        thrown97 = (e as Error).message;
      }
      check("裁定97 ★期首有効行が2本（不正データ）なら throw", !!thrown97 && thrown97.includes("期首時点の有効行が複数"),
        thrown97 ?? "通ってしまった");
      await admin.from("cast_plan").delete().eq("cast_id", cA).eq("valid_from", "2020-01-01");
    } finally {
      if (chkB) {
        for (const t of ["check_cast_backs", "check_nominations", "check_lines"]) await admin.from(t).delete().eq("check_id", chkB);
        await admin.from("checks").delete().eq("id", chkB);
      }
      const ids97 = [cA, cB, cC, cD].filter((x): x is string => !!x);
      if (ids97.length) {
        for (const t of ["punches", "shifts", "cast_plan", "cast_tax_profiles", "cast_norms"]) await admin.from(t).delete().in("cast_id", ids97);
        await admin.from("casts").delete().in("id", ids97);
      }
      const pl97 = [planA1, planA2, planB97, planC97, planD97].filter((x): x is string => !!x);
      if (pl97.length) {
        await admin.from("comp_plan_components").delete().in("plan_id", pl97);
        await admin.from("comp_plans").delete().in("id", pl97);
      }
    }
  }

  // ── ★裁定113 給与側（mig0132/0133・設計書 v1.1 §4）: collect の凍結Σ→payOf の grossBase 加算の実測 ──
  //   fixture は admin 直 insert（check_cast_backs の新3列を含む＝close の凍結結果を模す。close 実走は pb スイートが担う）。
  //   period は動的（今日+4年・同月＝裁定97 の +3年と衝突しない）。段内で作り段内で消す。
  //   (r) plan_rate: calculatedΣ が gross に乗る・商品バック3種 0
  //   (f) plan_fixed: ★裁定123＝calculatedΣ（close が Σ按分数量×固定額を凍結）が乗る・期間加算なし・商品バック3種 0
  //   (p) product_rule: 従来どおり（drink_back がそのまま・calculated 0）
  //   (o) 旧行（source_mode null）: 現行どおり（フォールバック＝drink_back のみ・calc 0）
  {
    const nowD = new Date();
    const y113 = nowD.getUTCFullYear() + 4;
    const mIdx = nowD.getUTCMonth();
    const P113 = `${y113}-${String(mIdx + 1).padStart(2, "0")}`;
    const cs113: string[] = []; const pl113: string[] = []; const ck113: string[] = [];
    try {
      const cR = await mkCast("NOX-VERIFY-pay113R", true); cs113.push(cR);
      const cF = await mkCast("NOX-VERIFY-pay113F", true); cs113.push(cF);
      const cP = await mkCast("NOX-VERIFY-pay113P", true); cs113.push(cP);
      const cO = await mkCast("NOX-VERIFY-pay113O", true); cs113.push(cO);
      const plR = await mkPlan("NOX-VERIFY-payPlan113R", storeA1Id); pl113.push(plR);
      const plF = await mkPlan("NOX-VERIFY-payPlan113F", storeA1Id); pl113.push(plF);
      const plP = await mkPlan("NOX-VERIFY-payPlan113P", storeA1Id); pl113.push(plP);
      const { error: eR } = await admin.from("comp_plans").update({ product_back_mode: "plan_rate", product_back_rate: 15 }).eq("id", plR);
      const { error: eF } = await admin.from("comp_plans").update({ product_back_mode: "plan_fixed", product_back_fixed: 30000 }).eq("id", plF);
      check("裁定113 fixture: plan_rate/plan_fixed の plan 更新が pair CHECK を通る", !eR && !eF, eR?.message ?? eF?.message);
      for (const [cid, pid] of [[cR, plR], [cF, plF], [cP, plP], [cO, plP]] as const) {
        await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: pid, overrides_json: {}, valid_from: "2020-01-01" });
        await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
      }
      await mkPunchDay(cR, `${P113}-05`, `${P113}-06`);
      await mkPunchDay(cF, `${P113}-05`, `${P113}-06`);
      await mkPunchDay(cP, `${P113}-06`, `${P113}-07`);
      await mkPunchDay(cO, `${P113}-06`, `${P113}-07`);
      // 伝票（closed・hon 名簿）＋確定スナップ（新3列込み）: R は2伝票で Σ を作る
      const mkBack = async (cid: string, castId: string, row: Record<string, unknown>) => {
        const { error } = await admin.from("check_cast_backs").insert({ org_id: orgAId, store_id: storeA1Id, check_id: cid, cast_id: castId, ...row });
        if (error) throw new Error(`check_cast_backs fixture: ${error.message}`);
      };
      const kR1 = await mkCheck(storeA1Id, seatId, `${P113}-10T22:00:00+09:00`, cR, [{ kind: "set", unit: 10000, qty: 1 }]); ck113.push(kR1);
      const kR2 = await mkCheck(storeA1Id, seatId, `${P113}-11T22:00:00+09:00`, cR, [{ kind: "set", unit: 10000, qty: 1 }]); ck113.push(kR2);
      const kF = await mkCheck(storeA1Id, seatId, `${P113}-10T22:00:00+09:00`, cF, [{ kind: "set", unit: 10000, qty: 1 }]); ck113.push(kF);
      const kP = await mkCheck(storeA1Id, seatId, `${P113}-10T22:00:00+09:00`, cP, [{ kind: "set", unit: 10000, qty: 1 }]); ck113.push(kP);
      const kO = await mkCheck(storeA1Id, seatId, `${P113}-10T22:00:00+09:00`, cO, [{ kind: "set", unit: 10000, qty: 1 }]); ck113.push(kO);
      await mkBack(kR1, cR, { drink_back: 0, champ_back: 0, bottle_back: 0, hon_pt_alloc: 2, source_mode: "plan_rate", product_sales_base: 20000, calculated_back_amount: 3000 });
      await mkBack(kR2, cR, { drink_back: 0, champ_back: 0, bottle_back: 0, hon_pt_alloc: 0, source_mode: "plan_rate", product_sales_base: 10000, calculated_back_amount: 1500 });
      // ★裁定123: plan_fixed の凍結形＝base（同腕売上Σ・監査用）＋calc（Σ按分数量×固定額＝2×30000）
      await mkBack(kF, cF, { drink_back: 0, champ_back: 0, bottle_back: 0, hon_pt_alloc: 1, source_mode: "plan_fixed", product_sales_base: 20000, calculated_back_amount: 60000 });
      await mkBack(kP, cP, { drink_back: 400, champ_back: 0, bottle_back: 0, hon_pt_alloc: 0, source_mode: "product_rule", product_sales_base: null, calculated_back_amount: null });
      await mkBack(kO, cO, { drink_back: 300, champ_back: 0, bottle_back: 0, hon_pt_alloc: 0, source_mode: null, product_sales_base: null, calculated_back_amount: null });

      const win113 = await resolvePayrollWindow(admin, storeA1Id, P113);
      const col113 = await collectPeriod(admin, manager, storeA1Id, win113);
      const rawR = col113.casts.find((c) => c.castId === cR);
      const rawF = col113.casts.find((c) => c.castId === cF);
      const rawP = col113.casts.find((c) => c.castId === cP);
      const rawO = col113.casts.find((c) => c.castId === cO);
      const expCalc = BREAK ? 4501 : 4500; // ★破壊1点: PR_BREAK=1 で期待値を裏書き→本 assert のみ赤
      check(`裁定113(r1) collect: plan_rate cast の calculatedBack=Σ凍結値 ${expCalc}（3000+1500）・商品バック3種 0`,
        !!rawR && rawR.calculatedBack === expCalc && rawR.productBack.drink === 0 && rawR.productBack.champ === 0 && rawR.productBack.bottle === 0,
        JSON.stringify({ calc: rawR?.calculatedBack, pb: rawR?.productBack }));
      check("裁定113(r2) collect: plan 3項が読める（plan_rate/15/null）",
        !!rawR?.plan && rawR.plan.productBackMode === "plan_rate" && rawR.plan.productBackRate === 15 && rawR.plan.productBackFixed === null,
        JSON.stringify({ mode: rawR?.plan?.productBackMode, rate: rawR?.plan?.productBackRate, fixed: rawR?.plan?.productBackFixed }));
      check("裁定113(f1) collect: plan_fixed cast も calculatedBack=凍結Σ 60000（裁定123）・商品バック3種 0・plan 3項＝plan_fixed/null/30000（円／販売数1点）",
        !!rawF && rawF.calculatedBack === 60000 && rawF.productBack.drink === 0 && rawF.plan?.productBackMode === "plan_fixed" && rawF.plan?.productBackRate === null && rawF.plan?.productBackFixed === 30000,
        JSON.stringify({ calc: rawF?.calculatedBack, pb: rawF?.productBack, plan: rawF?.plan?.productBackFixed }));
      check("裁定113(p1) collect: product_rule cast は drink_back 400 がそのまま・calculatedBack 0",
        !!rawP && rawP.productBack.drink === 400 && rawP.calculatedBack === 0, JSON.stringify({ calc: rawP?.calculatedBack, pb: rawP?.productBack }));
      check("裁定113(o1) collect: 旧行（source_mode null）は drink_back 300・calculatedBack 0＝フォールバック",
        !!rawO && rawO.productBack.drink === 300 && rawO.calculatedBack === 0, JSON.stringify({ calc: rawO?.calculatedBack, pb: rawO?.productBack }));

      const draft113 = await computePayrollDraft(admin, manager, storeA1Id, P113, { previewDefaults: true });
      const rowOf = (cid: string) => draft113.rows.find((r) => r.castId === cid);
      const composed = (p: { timePay: number; honBack: number; jonaiBack: number; dohanBack: number; drinkBack: number; champBack: number; bottleBack: number; salesBack: number; customTotal: number; calculatedBack: number; achievementBonus: number; guaranteeAdd: number }) =>
        p.timePay + p.honBack + p.jonaiBack + p.dohanBack + p.drinkBack + p.champBack + p.bottleBack + p.salesBack + p.customTotal + p.calculatedBack + p.achievementBonus + p.guaranteeAdd;
      const dR = rowOf(cR); const dF = rowOf(cF); const dP = rowOf(cP); const dO = rowOf(cO);
      check("裁定113(r3) payOf: plan_rate 行は calculatedBack=Σ が gross に乗る（構成式一致・extras 0）・drink/champ/bottle 0",
        !!dR && dR.pay.calculatedBack === 4500 && dR.pay.drinkBack === 0 && dR.pay.gross === composed(dR.pay),
        JSON.stringify({ calc: dR?.pay.calculatedBack, gross: dR?.pay.gross, composed: dR ? composed(dR.pay) : null }));
      check("裁定113(f2) payOf: plan_fixed 行も calculatedBack=凍結Σ 60000 が gross に乗る（構成式一致・裁定123）・商品3種 0",
        !!dF && dF.pay.calculatedBack === 60000 && dF.pay.drinkBack === 0 && dF.pay.gross === composed(dF.pay),
        JSON.stringify({ calc: dF?.pay.calculatedBack, gross: dF?.pay.gross, composed: dF ? composed(dF.pay) : null }));
      check("裁定113(p2) payOf: product_rule 行は drinkBack 400・calculatedBack 0（従来同値・構成式一致）",
        !!dP && dP.pay.drinkBack === 400 && dP.pay.calculatedBack === 0 && dP.pay.gross === composed(dP.pay),
        JSON.stringify({ drink: dP?.pay.drinkBack, calc: dP?.pay.calculatedBack }));
      check("裁定113(o2) payOf: 旧行 cast は drinkBack 300・calculatedBack 0（フォールバック）",
        !!dO && dO.pay.drinkBack === 300 && dO.pay.calculatedBack === 0,
        JSON.stringify({ drink: dO?.pay.drinkBack, calc: dO?.pay.calculatedBack }));
      check("裁定113(f3) payOf: 給与側に plan_fixed の期間加算は存在しない（PayResult に productBackFixed なし＝裁定123 で payOf 例外消滅）",
        !!dF && !("productBackFixed" in (dF.pay as unknown as Record<string, unknown>)) && dF.pay.gross - composed(dF.pay) === 0,
        JSON.stringify({ keys: dF ? Object.keys(dF.pay).filter((k) => /product|calculated/i.test(k)) : null }));
      check("裁定113 4行とも blocker にならない", !draft113.blockers.some((b) => cs113.includes(b.castId)), JSON.stringify(draft113.blockers));
    } finally {
      if (ck113.length) {
        for (const t of ["check_cast_backs", "check_nominations", "check_lines"]) await admin.from(t).delete().in("check_id", ck113);
        await admin.from("checks").delete().in("id", ck113);
      }
      if (cs113.length) {
        for (const t of ["punches", "shifts", "cast_plan", "cast_tax_profiles", "cast_norms"]) await admin.from(t).delete().in("cast_id", cs113);
        await admin.from("casts").delete().in("id", cs113);
      }
      if (pl113.length) await admin.from("comp_plans").delete().in("id", pl113);
    }
  }

  // ── #32 出勤インセンティブ 係留用 seed（store A1・period 2026-11 隔離）──
  const i1 = await mkCast(CAST_NAMES[6], true);
  const i2 = await mkCast(CAST_NAMES[7], true);
  const i3 = await mkCast(CAST_NAMES[8], true);
  const i4 = await mkCast(CAST_NAMES[9], true);
  const i5 = await mkCast(CAST_NAMES[10], true);
  for (const cid of [i1, i2, i3, i4, i5]) {
    await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: planId, overrides_json: {}, valid_from: "2020-01-01" }); // ★教訓46（2026-10-01 便 M2）: valid_from 既定＝今日は月替わりで P=2026-09 の期末を超え 'plan 未設定' になる＝固定日
    await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
  }
  // 打刻: I1（11-10,11-20 ok）・I2（11-20 ok・11-10 は shift+absent＝受給対象外）・I3（11-20 ok）・I4（11-30 cutoff跨ぎ ok）
  await mkPunchDay(i1, "2026-11-10", "2026-11-11");
  await mkPunchDay(i1, "2026-11-20", "2026-11-21");
  await mkPunchDay(i2, "2026-11-20", "2026-11-21");
  await admin.from("shifts").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: i2, date: "2026-11-10", start_hm: "20:00", end_hm: "25:00", status: "confirmed", created_by: actorId });
  await admin.from("attendance").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: i2, date: "2026-11-10", status: "absent", source: "manager" });
  await mkPunchDay(i3, "2026-11-20", "2026-11-21");
  await mkPunchDay(i1, "2026-11-22", "2026-11-23"); // 日ごと独立按分の2日目（I1,I3 の2人）
  await mkPunchDay(i3, "2026-11-22", "2026-11-23");
  await mkPunchDay(i4, "2026-11-30", "2026-12-01"); // in 20:00 / out 翌01:00＝biz 11-30（cutoff 跨ぎ・確認2）
  await mkCheck(storeA1Id, seatId, "2026-11-12T22:00:00+09:00", i5, [{ kind: "set", unit: 10000, qty: 1 }]); // I5 sales-only（punch 無し）
  const mkInc = async (bizDate: string, mode: "per_head" | "pooled", amount: number) => {
    const { data } = await admin.from("attendance_incentives").insert({
      org_id: orgAId, store_id: storeA1Id, biz_date: bizDate, kind: "bonus", amount_mode: mode, amount, status: "published", created_by: actorId,
    }).select("id").single();
    return data!.id as string;
  };
  const inc10 = await mkInc("2026-11-10", "per_head", 3000);
  const inc12 = await mkInc("2026-11-12", "per_head", 5000);
  const inc20 = await mkInc("2026-11-20", "pooled", 1000);
  const inc22 = await mkInc("2026-11-22", "pooled", 1000); // 2人（I1,I3）→ 500/500（11-20 の3人按分と独立）
  const inc25 = await mkInc("2026-11-25", "pooled", 800);
  const inc30 = await mkInc("2026-11-30", "per_head", 2000);

  // ── 1 窓解決（period_bounds 単一ソース）──
  const win = await resolvePayrollWindow(admin, storeA1Id, P);
  check("F2c-2 窓解決: 2026-09 → [09-01, 09-30]", win.periodStart === "2026-09-01" && win.periodEnd === "2026-09-30", JSON.stringify(win));

  // ── 1/2 PayInput 組み立て＋champCnt ゴールデン（collect→buildPayInput）──
  const collected = await collectPeriod(admin, manager, storeA1Id, win);
  const rawP1 = collected.casts.find((c) => c.castId === p1);
  check("F2c-2 対象列挙: P1 が収集される", !!rawP1, "P1 raw 無し");
  if (rawP1) {
    check("F2c-2 cast.sales=19800（set10000+champ8000→×1.1→丸め100）", rawP1.sales === 19_800, `got ${rawP1.sales}`);
    check("F2c-2 cast.hon=1（伝票単位・hon 帰属）", rawP1.hon === 1, `got ${rawP1.hon}`);
    check("F2c-2 cast.days=1（punch final ok）", rawP1.days === 1, `got ${rawP1.days}`);
    check("F2c-2 champCnt ゴールデン=2（check_lines kind='champ' の qty）", rawP1.champCnt === 2, `got ${rawP1.champCnt}`);
    check("F2c-2 daily: 1日・hours=5・sales=19800", rawP1.daily.length === 1 && rawP1.daily[0].hours === 5 && rawP1.daily[0].sales === 19_800, JSON.stringify(rawP1.daily));
    check("F2c-2 taxProfileMode=委託（P1 登録済み）", rawP1.taxProfileMode === "委託", `got ${rawP1.taxProfileMode}`);
    const input = buildPayInput(rawP1, rawP1.taxProfileMode ?? "委託", collected.masters, 31, 0);
    check("F2c-2 PayInput: cast.sales/hon/days・metrics.champCnt=2・taxMode・plan.base=5000",
      input.cast.sales === 19_800 && input.cast.hon === 1 && input.cast.days === 1 &&
      input.metrics?.champCnt === 2 && input.taxMode === "委託" && input.plan.base === 5000 && input.plan.honBack === 4000,
      JSON.stringify({ c: input.cast, m: input.metrics, t: input.taxMode, b: input.plan.base }));
    check("F2c-2 PayInput: 天引き3種=0（F2c 暫定）", input.arDeduct === 0 && input.advanceDeduct === 0 && input.okuriDeduct === 0);
  }

  // ── 3 net 恒等（★裁定26: extras は payOf の gross に内在化＝外側加算なし）──
  {
    const anyPay = payOf(buildPayInput(rawP1!, "委託", collected.masters, 31, 0));
    const withEx = payOf(buildPayInput(rawP1!, "委託", collected.masters, 31, 100));
    check("F2c-2 extrasTotal は gross に内在する（+100 で gross も +100・外側加算をしない）",
      withEx.gross - anyPay.gross === 100, JSON.stringify({ g0: anyPay.gross, g100: withEx.gross }));
    check("F2c-2 extras は gross→源泉→net を通る（Δnet = Δextras − Δ源泉）",
      withEx.net - anyPay.net === 100 - (withEx.withholding - anyPay.withholding),
      JSON.stringify({ n0: anyPay.net, n100: withEx.net, w0: anyPay.withholding, w100: withEx.withholding }));
  }

  // ── 5 プレビューが書き込まない（前後で payroll_runs 件数不変）──
  const runCount = async () => {
    const { count } = await admin.from("payroll_runs").select("id", { count: "exact", head: true }).eq("store_id", storeA1Id);
    return count ?? 0;
  };
  const before = await runCount();
  const draft = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
  const after = await runCount();
  check("F2c-2 プレビューが書き込まない（payroll_runs 件数不変）", before === after, `${before}→${after}`);

  const rowP1 = draft.rows.find((r) => r.castId === p1);
  const rowP2 = draft.rows.find((r) => r.castId === p2);
  check("F2c-2 net 恒等（row.net===pay.net・extras 空）", !!rowP1 && rowP1.net === rowP1.pay.net, JSON.stringify({ net: rowP1?.net, p: rowP1?.pay.net }));
  check("F2c-2 退職 cast P2 が対象に入る（is_active=false でも稼働で計上）", !!rowP2, "P2 row 無し");
  check("F2c-2 稼働ゼロ除外: pNo は行に出ない", !draft.rows.find((r) => r.castId === pNo), "pNo が出た");
  check("F2c-2 P（完全期間）は blockers 無し", draft.blockers.length === 0, JSON.stringify(draft.blockers));

  // ── 6 退職者 cast の確定（run_create→finalize で P2 payslip 生成）──
  const { data: rc } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: P });
  const runId = ((rc ?? [])[0] as { id: string }).id;
  const strict = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: false });
  const payslips = strict.rows.map((r) => ({ cast_id: r.castId, net: r.net, breakdown: { pay: r.pay, extras: r.extras } }));
  const { data: cnt, error: eFin } = await endedRuns(admin).rpc("payroll_finalize", {
    p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: payslips,
  });
  check("F2c-2 finalize 成功（P1+P2 の2件）", !eFin && cnt === 2, eFin?.message ?? `got ${cnt}`);
  const { data: ps } = await admin.from("payslips").select("cast_id").eq("run_id", runId);
  check("F2c-2 退職者 P2 の payslip が生成される", (ps ?? []).some((r) => r.cast_id === p2), JSON.stringify(ps));

  // ── (a) 発行時点キャスト名の凍結（app/api/payroll/finalize が breakdown.cast_name を焼く）──
  //   ★ここで検証するのは DB 側の性質2つ:
  //     ① payroll_finalize は breakdown の余分なキーを落とさず保持する（器の検証は pay/extras の存在のみ）
  //     ② 確定後に casts.name を改名しても、凍結された cast_name は変わらない（＝発行時点の名前が残る）
  //   route 経由の注入そのものは型と実装で担保し、ここは「凍結が効く」ことを実 RPC で押さえる。
  {
    const FROZEN = "NOX-VERIFY-凍結名-発行時";
    const RENAMED = "NOX-VERIFY-凍結名-改名後";
    const { data: origRow } = await admin.from("casts").select("name").eq("id", p1).single();
    const origName = (origRow?.name ?? "") as string;
    try {
      // finalize（route と同じ形＝breakdown に cast_name を1キー載せる）
      const psFrozen = strict.rows.map((r) => ({
        cast_id: r.castId, net: r.net,
        breakdown: { pay: r.pay, extras: r.extras, cast_name: r.castId === p1 ? FROZEN : r.castName },
      }));
      const { error: eF2 } = await endedRuns(admin).rpc("payroll_finalize", {
        p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: psFrozen,
      });
      const { data: f1 } = await admin.from("payslips").select("breakdown_json").eq("run_id", runId).eq("cast_id", p1).single();
      const bd1 = f1?.breakdown_json as Record<string, unknown>;
      check("(a) finalize が breakdown.cast_name を落とさず焼く（余分キーを保持）",
        !eF2 && bd1?.cast_name === FROZEN, eF2?.message ?? JSON.stringify(bd1?.cast_name));
      check("(a) 予約キー5つ（pay/extras/ar/adv/okuri）は cast_name 追加後も揃う",
        !!bd1?.pay && Array.isArray(bd1?.extras) && Array.isArray(bd1?.ar) && Array.isArray(bd1?.adv) && Array.isArray(bd1?.okuri),
        JSON.stringify(Object.keys(bd1 ?? {})));

      // ★改名しても凍結名は不変（＝発行済み明細の表示名が遡って変わらない）
      const { error: eRen } = await admin.from("casts").update({ name: RENAMED }).eq("id", p1);
      const { data: f2 } = await admin.from("payslips").select("breakdown_json").eq("run_id", runId).eq("cast_id", p1).single();
      const { data: c2 } = await admin.from("casts").select("name").eq("id", p1).single();
      check("(a) ★改名しても凍結 cast_name は変わらない（casts.name は改名済み）",
        !eRen && (f2?.breakdown_json as Record<string, unknown>)?.cast_name === FROZEN && c2?.name === RENAMED,
        JSON.stringify({ frozen: (f2?.breakdown_json as Record<string, unknown>)?.cast_name, current: c2?.name }));
    } finally {
      await admin.from("casts").update({ name: origName }).eq("id", p1); // 改名を必ず戻す
    }
    const { data: cBack } = await admin.from("casts").select("name").eq("id", p1).single();
    check("(a) 掃除: cast 名を元に戻した", cBack?.name === origName, `got ${cBack?.name}`);
  }

  // ── 8 確定拒否ガード（P2 期間: P3=no_tax・P4=no_plan の両方が cast 名つき blockers）──
  const draft10 = await computePayrollDraft(admin, manager, storeA1Id, P2, { previewDefaults: false });
  const blkP3 = draft10.blockers.find((b) => b.castId === p3 && b.reason === "no_tax");
  const blkP4 = draft10.blockers.find((b) => b.castId === p4 && b.reason === "no_plan");
  check("F2c-2 確定拒否ガード: 税区分未登録 P3 が blockers(no_tax)＋cast 名", !!blkP3 && blkP3.castName === CAST_NAMES[2], JSON.stringify(draft10.blockers));
  check("F2c-2 確定拒否ガード: プラン未設定 P4 が blockers(no_plan)＋cast 名（確認2）", !!blkP4 && blkP4.castName === CAST_NAMES[3], JSON.stringify(draft10.blockers));
  check("F2c-2 確定拒否ガード: strict で P3/P4 の行は作られない", !draft10.rows.find((r) => r.castId === p3 || r.castId === p4), JSON.stringify(draft10.rows.map((r) => r.castId)));
  const draft10p = await computePayrollDraft(admin, manager, storeA1Id, P2, { previewDefaults: true });
  check("F2c-2 プレビューは既定委託で試算（P3 行あり・taxMode 委託）＋blocker 警告",
    !!draft10p.rows.find((r) => r.castId === p3 && r.taxMode === "委託") && draft10p.blockers.some((b) => b.castId === p3),
    JSON.stringify({ rows: draft10p.rows.map((r) => r.castId), blk: draft10p.blockers.map((b) => b.reason) }));
  check("F2c-2 プレビューでも no_plan(P4) は行に出ない（計算不能）", !draft10p.rows.find((r) => r.castId === p4), "P4 行が出た");

  // ── 9 get_cast_sales store スコープ（確認1: owner×他店）──
  {
    // owner（auth_store_id=STORE_A1）が STORE_A2 の売上を引ける（owner 分岐＝org 全店）
    const { data: oSales, error: eO } = await owner.rpc("get_cast_sales", { p_store_id: storeA2Id, p_from: "2026-09-01", p_to: "2026-09-30" });
    const a2Row = ((oSales ?? []) as { cast_id: string; sales: number }[]).find((r) => r.cast_id === a2);
    check("F2c-2 確認1: owner が他店(A2)の get_cast_sales を引ける（sales=11000）", !eO && a2Row?.sales === 11_000, eO?.message ?? JSON.stringify(oSales));
    // manager（A1）は他店 A2 を引けない（自店のみ）
    const { error: eM } = await manager.rpc("get_cast_sales", { p_store_id: storeA2Id, p_from: "2026-09-01", p_to: "2026-09-30" });
    check("F2c-2 確認1: manager は他店(A2) get_cast_sales 拒否（自店のみ）", !!eM?.message?.includes("forbidden"), eM?.message ?? "通ってしまった");
    // owner が他店 A2 を確定ドラフト計算（owner クライアント経路で全 cast 行が出る）
    const draftA2 = await computePayrollDraft(admin, owner, storeA2Id, P, { previewDefaults: false });
    const rowA2 = draftA2.rows.find((r) => r.castId === a2);
    check("F2c-2 確認1: owner×他店 の確定ドラフトに castA2 行（net===pay.net・blocker 無し）",
      !!rowA2 && rowA2.net === rowA2.pay.net && draftA2.blockers.length === 0, JSON.stringify({ row: !!rowA2, blk: draftA2.blockers }));
  }

  // ══════════════════════════════════════════════════════════
  // #32 出勤インセンティブ extras 結線の係留（period 2026-11）
  // ══════════════════════════════════════════════════════════
  {
    type Ext = { kind: string; amount: number; source?: string };
    const dI = await computePayrollDraft(admin, manager, storeA1Id, "2026-11", { previewDefaults: false });
    const rowOf = (cid: string) => dI.rows.find((r) => r.castId === cid);
    const extOf = (cid: string, src: string) => (rowOf(cid)?.extras as Ext[] | undefined)?.find((e) => e.source === src);

    // per_head 配分ゴールデン（I1 に 11-10 の ¥3000・attendance_bonus）
    const ex10 = extOf(i1, inc10);
    check("F2c-3 per_head 配分ゴールデン: I1 に ¥3000（11-10・attendance_bonus）", ex10?.amount === 3000 && ex10?.kind === "attendance_bonus", JSON.stringify(rowOf(i1)?.extras));

    // pooled 最大剰余法ゴールデン（I1/I2/I3 の 11-20 ¥1000 → 334/333/333・+1 は cast_id 最小）
    const shares = [i1, i2, i3].map((cid) => ({ cid, part: extOf(cid, inc20)?.amount ?? -1 }));
    const byCid = [...shares].sort((a, b) => (a.cid < b.cid ? -1 : a.cid > b.cid ? 1 : 0));
    check("F2c-3 pooled Σ保存=1000", shares.reduce((s, x) => s + x.part, 0) === 1000, JSON.stringify(shares));
    check("F2c-3 pooled 最大剰余法: 334/333/333・端数 +1 は cast_id 最小",
      byCid[0].part === 334 && byCid[1].part === 333 && byCid[2].part === 333, JSON.stringify(byCid));

    // pooled 日ごと独立按分（確認）: I1 が 11-20（3人）と 11-22（2人）を各日の人数で独立に受給・期間で混ざらない
    const d20 = extOf(i1, inc20)?.amount ?? -1; // 3人按分＝333 or 334
    const d22 = extOf(i1, inc22)?.amount ?? -1; // 2人均等＝500
    check("F2c-3 pooled 日ごと独立: I1 の 11-22 は 2人均等=500", d22 === 500, `got ${d22}`);
    check("F2c-3 pooled 日ごと独立: I1 の 11-20 は 3人按分∈{333,334}・11-22(500) と別値", (d20 === 333 || d20 === 334) && d20 !== d22, `d20=${d20} d22=${d22}`);
    const sum20 = [i1, i2, i3].reduce((s, cid) => s + (extOf(cid, inc20)?.amount ?? 0), 0);
    const sum22 = [i1, i3].reduce((s, cid) => s + (extOf(cid, inc22)?.amount ?? 0), 0);
    check("F2c-3 pooled 日ごと独立: 11-20 の Σ=1000・11-22 の Σ=1000（各日独立・混ざらない）", sum20 === 1000 && sum22 === 1000, `${sum20}/${sum22}`);
    const i1Bonuses = ((rowOf(i1)?.extras as Ext[] | undefined) ?? []).filter((e) => e.kind === "attendance_bonus");
    check("F2c-3 pooled 独立: I1 は attendance_bonus 3行（11-10:3000＋11-20＋11-22）・net に合算",
      i1Bonuses.length === 3 && i1Bonuses.reduce((s, e) => s + e.amount, 0) === 3000 + d20 + 500, JSON.stringify(i1Bonuses));
    const i3d20 = extOf(i3, inc20)?.amount ?? -1;
    check("F2c-3 pooled 独立: I3 も 11-20∈{333,334} と 11-22=500 を各日独立按分",
      (i3d20 === 333 || i3d20 === 334) && extOf(i3, inc22)?.amount === 500, JSON.stringify({ d20: i3d20, d22: extOf(i3, inc22)?.amount }));

    // 受給者判定: I5 は sales-only（11-12）で受給なし／I2 は 11-10 absent で受給なし・11-20 は受給あり
    check("F2c-3 受給者判定: I5 は sales-only で受給なし（11-12 の inc 無し）", !extOf(i5, inc12), JSON.stringify(rowOf(i5)?.extras));
    check("F2c-3 受給者判定: I2 は 11-10 absent で受給なし・11-20 pooled は受給あり",
      !extOf(i2, inc10) && !!extOf(i2, inc20), JSON.stringify(rowOf(i2)?.extras));

    // extras 経由 net 恒等（★裁定26: extras は gross 内在化＝net===pay.net。外側加算はしない）
    const rI1 = rowOf(i1)!;
    check("F2c-3 extras 経由 net 恒等: I1 net===pay.net（extras 非空でも外側加算なし）",
      rI1.extras.length > 0 && rI1.net === rI1.pay.net,
      JSON.stringify({ net: rI1.net, p: rI1.pay.net, ex: rI1.extras }));

    // 可視化: per_head 総配分=amount×N・受給者0 pooled は警告＋0配分
    const sum10 = dI.incentives.find((s) => s.id === inc10);
    check("F2c-3 可視化: per_head 総配分=amount×N（3000×1）・受給1人", sum10?.distributedTotal === 3000 && sum10?.recipientCount === 1, JSON.stringify(sum10));
    const sum25 = dI.incentives.find((s) => s.id === inc25);
    check("F2c-3 受給者0 の pooled は警告＋0配分（11-25）", sum25?.warnEmptyPool === true && sum25?.recipientCount === 0 && sum25?.distributedTotal === 0, JSON.stringify(sum25));

    // 確認2: cutoff 跨ぎ 11-30 が 2026-11 に入り 2026-12 に入らない
    check("F2c-3 確認2: cutoff 跨ぎ 11-30 incentive が 2026-11 に入る（I4 +2000）", extOf(i4, inc30)?.amount === 2000, JSON.stringify(rowOf(i4)?.extras));
    const dDec = await computePayrollDraft(admin, manager, storeA1Id, "2026-12", { previewDefaults: false });
    check("F2c-3 確認2: 11-30 incentive は 2026-12 に入らない", !dDec.incentives.find((s) => s.id === inc30), JSON.stringify(dDec.incentives.map((s) => s.id)));

    // Y: 再確定で extras 更新＋旧値 audit 退避
    const { data: rcI } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2026-11" });
    const runIId = ((rcI ?? [])[0] as { id: string }).id;
    const psI = dI.rows.map((r) => ({ cast_id: r.castId, net: r.net, breakdown: { pay: r.pay, extras: r.extras } }));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runIId, p_idem_key: randomUUID(), p_payslips: psI });
    const { data: psI1 } = await admin.from("payslips").select("breakdown_json").eq("run_id", runIId).eq("cast_id", i1).single();
    const bj1 = (psI1?.breakdown_json as { extras?: Ext[] }).extras ?? [];
    check("F2c-3 finalize で extras 凍結（I1 に 3000）", bj1.some((e) => e.amount === 3000 && e.source === inc10), JSON.stringify(bj1));
    // inc10 を cancel → 11-10 ¥1000 再発行 → 再確定
    await admin.from("attendance_incentives").update({ status: "cancelled" }).eq("id", inc10);
    const inc10b = await mkInc("2026-11-10", "per_head", 1000);
    const dI2 = await computePayrollDraft(admin, manager, storeA1Id, "2026-11", { previewDefaults: false });
    const psI2 = dI2.rows.map((r) => ({ cast_id: r.castId, net: r.net, breakdown: { pay: r.pay, extras: r.extras } }));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runIId, p_idem_key: randomUUID(), p_payslips: psI2 });
    const { data: psI1b } = await admin.from("payslips").select("breakdown_json").eq("run_id", runIId).eq("cast_id", i1).single();
    const bj1b = (psI1b?.breakdown_json as { extras?: Ext[] }).extras ?? [];
    check("F2c-3 再確定で extras 更新（I1 が 1000 へ・旧 3000 は消える）",
      bj1b.some((e) => e.amount === 1000 && e.source === inc10b) && !bj1b.some((e) => e.source === inc10), JSON.stringify(bj1b));
    const { data: audI } = await admin.from("audit_logs").select("before_json")
      .eq("action", "payroll_finalize").eq("target", "payroll_runs:" + runIId).order("at", { ascending: false }).limit(1);
    const retiredI = (audI?.[0]?.before_json as { retired_payslips?: unknown[] })?.retired_payslips ?? [];
    check("F2c-3 再確定 Y: audit retired に旧 extras（3000）を退避", retiredI.length > 0 && JSON.stringify(retiredI).includes("3000"), JSON.stringify(retiredI).slice(0, 160));

    // paid 期間ガード: run を paid にして publish/cancel を拒否
    await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runIId, p_idem_key: randomUUID() });
    const { error: ePaidPub } = await manager.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: "2026-11-05", p_kind: "bonus", p_amount_mode: "per_head", p_amount: 1000 });
    check("F2c-3 paid 期間 publish 拒否（paid period）", !!ePaidPub?.message?.includes("paid period"), ePaidPub?.message ?? "通ってしまった");
    const { error: ePaidCan } = await manager.rpc("incentive_cancel", { p_incentive_id: inc20 });
    check("F2c-3 paid 期間 cancel 拒否（paid period）", !!ePaidCan?.message?.includes("paid period"), ePaidCan?.message ?? "通ってしまった");

    // 掃除（payroll_runs/payslips の 2026-11 分）
    await admin.from("payslips").delete().eq("run_id", runIId);
    await admin.from("payroll_runs").delete().eq("id", runIId);
  }

  // ══════════════════════════════════════════════════════════
  // F2e-1 売掛天引き（partial）の係留（隔離 period 2027-01/03/05）
  // ══════════════════════════════════════════════════════════
  {
    type RecvState = { deducted_amount: number; status: string; deduct_period: string | null };
    const recvState = async (id: string): Promise<RecvState> =>
      (await admin.from("receivables").select("deducted_amount, status, deduct_period").eq("id", id).single()).data as RecvState;
    const mkRecv = async (castId: string, amount: number, opts: { deductPeriod?: string; checkStartedAt?: string; checkId?: string; deductedAmount?: number; status?: string }) => {
      let checkId = opts.checkId ?? null;
      if (!checkId && opts.checkStartedAt) {
        const { data: c } = await admin.from("checks").insert({
          org_id: orgAId, store_id: storeA1Id, seat_id: seatId, status: "closed",
          started_at: opts.checkStartedAt, closed_at: opts.checkStartedAt, nom_type: "hon", service_rate: 10, round_unit: 100, round_mode: "down", created_by: actorId,
        }).select("id").single();
        checkId = c!.id as string;
      }
      const { data } = await admin.from("receivables").insert({
        org_id: orgAId, store_id: storeA1Id, check_id: checkId, cast_id: castId, amount,
        deduct_from_cast: true, status: opts.status ?? "open", deduct_period: opts.deductPeriod ?? null, deducted_amount: opts.deductedAmount ?? 0,
      }).select("id").single();
      return data!.id as string;
    };
    const addCast = async (name: string) => {
      const cid = await mkCast(name, true);
      await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: planId, overrides_json: {}, valid_from: "2020-01-01" }); // ★教訓46（2026-10-01 便 M2）: valid_from 既定＝今日は月替わりで P=2026-09 の期末を超え 'plan 未設定' になる＝固定日
      await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
      return cid;
    };

    // ── Group1: 確約A（3回 finalize 段階遷移）＋原子性＋paid（direct craft・cast FED・R=10000・2027-01）──
    const fed = await addCast(CAST_NAMES[11]);
    const R = await mkRecv(fed, 10000, {});
    const { data: rcF } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-01" });
    const runF = ((rcF ?? [])[0] as { id: string }).id;
    const psFED = (amt: number) => [{ cast_id: fed, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [{ receivable_id: R, amount: amt }], ar_carried: [] }];
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID(), p_payslips: psFED(3000) });
    let rs = await recvState(R);
    check("F2e-1 確約A r1: deducted=3000/open/翌月2027-02", rs.deducted_amount === 3000 && rs.status === "open" && rs.deduct_period === "2027-02", JSON.stringify(rs));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID(), p_payslips: psFED(5000) });
    rs = await recvState(R);
    check("F2e-1 確約A r2: deducted=5000（累積でなく巻き戻し後 再マーク）/open/翌月", rs.deducted_amount === 5000 && rs.status === "open" && rs.deduct_period === "2027-02", JSON.stringify(rs));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID(), p_payslips: psFED(10000) });
    rs = await recvState(R);
    check("F2e-1 確約A r3: deducted=10000/deducted/period=null（全額・二重巻き戻し/戻し漏れなし）", rs.deducted_amount === 10000 && rs.status === "deducted" && rs.deduct_period === null, JSON.stringify(rs));
    // 原子性: 不存在 receivable → bad receivable・全ロールバック（R は r3 のまま・payslip 1件維持）
    const { error: eBad } = await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: fed, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [{ receivable_id: randomUUID(), amount: 1000 }], ar_carried: [] }],
    });
    check("F2e-1 原子性: 不存在 receivable で 'bad receivable'", !!eBad?.message?.includes("bad receivable"), eBad?.message ?? "通ってしまった");
    rs = await recvState(R);
    const { count: psF } = await admin.from("payslips").select("id", { count: "exact", head: true }).eq("run_id", runF);
    check("F2e-1 原子性: 全ロールバック（R は r3 の deducted 維持・payslip 1件）", rs.deducted_amount === 10000 && rs.status === "deducted" && psF === 1, JSON.stringify({ rs, psF }));
    // paid 巻き戻し拒否
    await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID() });
    const { error: ePaidF } = await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runF, p_idem_key: randomUUID(), p_payslips: psFED(1) });
    check("F2e-1 paid 巻き戻し拒否: run paid", !!ePaidF?.message?.includes("run paid"), ePaidF?.message ?? "通ってしまった");

    // ── Group2: core E9（手取り0下限・当月+繰越+古い順・#8・確約B・cutoff）2027-03 ──
    const fe1 = await addCast(CAST_NAMES[12]);
    const fe2 = await addCast(CAST_NAMES[13]);
    const fe3 = await addCast(CAST_NAMES[14]);
    await mkPunchDay(fe1, "2027-03-10", "2027-03-11");
    await mkPunchDay(fe2, "2027-03-12", "2027-03-13");
    await mkPunchDay(fe3, "2027-03-15", "2027-03-16");
    await mkPunchDay(fe3, "2027-04-05", "2027-04-06"); // FE3 は 2027-04 も稼働（cutoff 判定用）
    const d0 = await computePayrollDraft(admin, manager, storeA1Id, "2027-03", { previewDefaults: false });
    const availFe1 = d0.rows.find((r) => r.castId === fe1)!.net; // 売掛前 net = available
    check("F2e-1 手取り0下限 前提: FE1 available>0", availFe1 > 0, `avail=${availFe1}`);
    const rBig = await mkRecv(fe1, availFe1 + 3000, { deductPeriod: "2027-03" }); // 売掛 > 給与
    void rBig;
    const rOld = await mkRecv(fe2, 2000, { deductPeriod: "2027-03" }); // 繰越分（古い）
    const rNew = await mkRecv(fe2, 3000, { checkStartedAt: "2027-03-14T22:00:00+09:00" }); // 当月分（deduct_period null・biz 2027-03）
    const rDone = await mkRecv(fe2, 9999, { deductPeriod: "2027-03", status: "deducted", deductedAmount: 9999 }); // #8: deducted 済み
    const rCut = await mkRecv(fe3, 1000, { checkStartedAt: "2027-03-31T22:00:00+09:00" }); // cutoff 跨ぎ（biz 2027-03-31）

    const d1 = await computePayrollDraft(admin, manager, storeA1Id, "2027-03", { previewDefaults: false });
    const rFe1 = d1.rows.find((r) => r.castId === fe1)!;
    check("F2e-1 手取り0下限: 売掛>給与で net=0", rFe1.net === 0, `avail=${availFe1} net=${rFe1.net}`);
    check("F2e-1 手取り0下限: arDeduct=available・繰越=残3000", rFe1.arDeductTotal === availFe1 && rFe1.arCarriedTotal === 3000, JSON.stringify({ d: rFe1.arDeductTotal, c: rFe1.arCarriedTotal }));
    const rFe2 = d1.rows.find((r) => r.castId === fe2)!;
    check("F2e-1 arDeduct 集計（繰越2000＋当月3000）=5000", rFe2.arDeductTotal === 5000, JSON.stringify(rFe2.arDeducted));
    check("F2e-1 古い順: ar_deducted[0]=繰越(rOld) [1]=当月(rNew)", rFe2.arDeducted[0]?.receivable_id === rOld && rFe2.arDeducted[1]?.receivable_id === rNew, JSON.stringify(rFe2.arDeducted));
    check("F2e-1 #8 二重控除: deducted 済み(rDone)は E9 に入らない", !rFe2.arDeducted.find((a) => a.receivable_id === rDone), JSON.stringify(rFe2.arDeducted));
    const ids2 = rFe2.arDeducted.map((a) => a.receivable_id);
    const carried2 = new Set(rFe2.arCarried.map((a) => a.receivable_id));
    check("F2e-1 確約B: ar_deducted 重複なし・ar_deducted∩ar_carried 空",
      new Set(ids2).size === ids2.length && ids2.every((id) => !carried2.has(id)), JSON.stringify({ d: ids2, c: [...carried2] }));
    const rFe3 = d1.rows.find((r) => r.castId === fe3)!;
    check("F2e-1 cutoff 跨ぎ期間帰属: 3/31 22:00 の売掛が 2027-03 の E9 に入る", !!rFe3.arDeducted.find((a) => a.receivable_id === rCut), JSON.stringify(rFe3.arDeducted));
    const dApr = await computePayrollDraft(admin, manager, storeA1Id, "2027-04", { previewDefaults: false });
    const rFe3Apr = dApr.rows.find((r) => r.castId === fe3);
    // ★売掛の束（238・PLAN_AR_1208 Q2＝A の安全網・Agoora 12/8）: 引く月がその期と同じか前の売掛を読む＝2027-03 の確定前に作った 2027-04 の下書きは、3 月の残りとして拾う（3 月の確定で引かれれば 4 月は読まない）。
    //   biz 基準の確かめは「先の月は読まない」＝2027-02 の E9 に入らないことで見る（暦の 3/31 と営業日の 3/31 の区別は上の 2027-03 の段）。
    check("F2e-1 cutoff 跨ぎ: 同売掛は 2027-04 では前の月（2027-03）の残りとして読む（Q2＝A の安全網）", !!rFe3Apr?.arDeducted.find((a) => a.receivable_id === rCut), JSON.stringify(rFe3Apr?.arDeducted));
    const dFeb = await computePayrollDraft(admin, manager, storeA1Id, "2027-02", { previewDefaults: false });
    const rFe3Feb = dFeb.rows.find((r) => r.castId === fe3);
    check("F2e-1 cutoff 跨ぎ: 同売掛は 2027-02 の E9 に入らない（先の月は読まない・biz 基準）", !rFe3Feb?.arDeducted.find((a) => a.receivable_id === rCut), JSON.stringify(rFe3Feb?.arDeducted));

    // ── Group3: void 連動（部分天引き済み receivable の伝票 void 拒否）2027-05 ──
    const fev = await addCast(CAST_NAMES[15]);
    const chkV = await mkCheck(storeA1Id, seatId, "2027-05-10T22:00:00+09:00", fev, [{ kind: "set", unit: 5000, qty: 1 }]);
    const rV = await mkRecv(fev, 5000, { checkId: chkV });
    const { data: rcV } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-05" });
    const runV = ((rcV ?? [])[0] as { id: string }).id;
    await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runV, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: fev, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [{ receivable_id: rV, amount: 2000 }], ar_carried: [] }],
    });
    const rsV = await recvState(rV);
    check("F2e-1 void 連動 前提: rV 部分天引き済み（deducted_amount=2000・open）", rsV.deducted_amount === 2000 && rsV.status === "open", JSON.stringify(rsV));
    const { error: eVoid } = await manager.rpc("check_void", { p_check_id: chkV, p_reason: "verify partial-deduct void" });
    check("F2e-1 void 連動: 部分天引き済み receivable の伝票 void 拒否（receivable settled）", !!eVoid?.message?.includes("receivable settled"), eVoid?.message ?? "通ってしまった");

    // ── /mine 代替: cast 本人が確定 payslip の breakdown_json.ar（売掛天引き）を可視（RLS 不変・payslip cast 自己可視）──
    const { data: caRow } = await admin.from("casts").select("id").eq("store_id", storeA1Id).eq("name", FIXTURE_USERS.castA1a.name).single();
    const castA1aId = caRow!.id as string;
    const rMine = await mkRecv(castA1aId, 3000, {});
    // 2027-03 の fresh run（core E9 テストは preview で run 未作成）。admin craft で castA1a payslip を ar 付き凍結
    const { data: rcM } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-03" });
    const runM = ((rcM ?? [])[0] as { id: string }).id;
    await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: castA1aId, net: 2000, breakdown: { pay: { net: 5000 }, extras: [] }, ar_deducted: [{ receivable_id: rMine, amount: 3000 }], ar_carried: [] }],
    });
    // ★280（裁定588）: mig payslips_visibility_280 の後は店の payslip_visibility が net_only／detail の時だけ本人が読める＝読みの間だけ A1 を 'detail'（すぐ元に戻す）
    const { data: stA1 } = await admin.from("stores").select("settings_json").eq("id", storeA1Id).single();
    const sjA1 = (stA1?.settings_json ?? {}) as Record<string, unknown>;
    await admin.from("stores").update({ settings_json: { ...sjA1, payslip_visibility: "detail" } }).eq("id", storeA1Id);
    const ca = await signIn("castA1a");
    const { data: myPs } = await ca.from("payslips").select("period, net, breakdown_json").eq("period", "2027-03");
    await admin.from("stores").update({ settings_json: sjA1 }).eq("id", storeA1Id);
    const mine = (myPs ?? [])[0] as { net: number; breakdown_json: { ar?: { action?: string; amount?: number }[] } } | undefined;
    const arSeen = (mine?.breakdown_json?.ar ?? []).filter((e) => e.action === "deducted").reduce((s, e) => s + (e.amount ?? 0), 0);
    check("F2e-1 /mine 代替: cast 本人が確定 payslip の breakdown_json.ar（売掛天引き −3000）を可視", !!mine && mine.net === 2000 && arSeen === 3000, JSON.stringify({ net: mine?.net, arSeen }));
    await ca.auth.signOut();

    // 掃除
    await admin.from("payslips").delete().in("run_id", [runF, runV, runM]);
    await admin.from("payroll_runs").delete().in("id", [runF, runV, runM]);
    await admin.from("receivables").delete().in("cast_id", [fed, fe1, fe2, fe3, fev, castA1aId]);
  }

  // ══════════════════════════════════════════════════════════
  // F2e-2 前借り(advances)/送り実費(transport) 天引きの係留（隔離 period 2027-07/08/09/11/12）
  // ══════════════════════════════════════════════════════════
  {
    type AdvSt = { deducted_amount: number; status: string; deduct_period: string | null };
    const advState = async (id: string): Promise<AdvSt> =>
      (await admin.from("advances").select("deducted_amount, status, deduct_period").eq("id", id).single()).data as AdvSt;
    const trState = async (id: string): Promise<{ deducted_amount: number; status: string }> =>
      (await admin.from("transport").select("deducted_amount, status").eq("id", id).single()).data as { deducted_amount: number; status: string };
    const addC = async (name: string) => {
      const cid = await mkCast(name, true);
      await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: planId, overrides_json: {}, valid_from: "2020-01-01" }); // ★教訓46（2026-10-01 便 M2）: valid_from 既定＝今日は月替わりで P=2026-09 の期末を超え 'plan 未設定' になる＝固定日
      await admin.from("cast_tax_profiles").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, mode: "委託" });
      return cid;
    };
    const mkAdv = async (castId: string, amount: number, opts: { advancedOn?: string; deductPeriod?: string; deductedAmount?: number; status?: string } = {}) => {
      const { data } = await admin.from("advances").insert({
        org_id: orgAId, store_id: storeA1Id, cast_id: castId, amount,
        advanced_on: opts.advancedOn ?? "2027-07-15", deduct_period: opts.deductPeriod ?? null,
        deducted_amount: opts.deductedAmount ?? 0, status: opts.status ?? "open", created_by: actorId,
      }).select("id").single();
      return data!.id as string;
    };
    const mkTr = async (castId: string, amount: number, opts: { bizDate?: string; deductedAmount?: number; status?: string } = {}) => {
      const { data } = await admin.from("transport").insert({
        org_id: orgAId, store_id: storeA1Id, cast_id: castId, amount,
        biz_date: opts.bizDate ?? "2027-07-10", deducted_amount: opts.deductedAmount ?? 0,
        status: opts.status ?? "open", created_by: actorId,
      }).select("id").single();
      return data!.id as string;
    };
    const insRecv = async (castId: string, amount: number, deductPeriod: string) => {
      const { data } = await admin.from("receivables").insert({
        org_id: orgAId, store_id: storeA1Id, cast_id: castId, amount,
        deduct_from_cast: true, status: "open", deduct_period: deductPeriod, deducted_amount: 0,
      }).select("id").single();
      return data!.id as string;
    };

    // ── Block 0: allocateCategory 純関数の判別的テスト（DB 非依存・takeHomeFloor()=0 でも floor/順序を判別）──
    //   セルフレビュー指摘対応: 統合テスト（Block A）は budget 潤沢/floor=0 ゆえ「floor 遵守」「送り先行」を判別できない。
    //   純関数を tight budget で直接叩き、budget cap（L2 の実体）とカテゴリ順序（L4）を判別的に係留する。
    {
      // L2 floor cap: rem=7000（＝available 10000 − floor 3000 相当）で 9999 要求 → 7000 でキャップ・残 2999 は繰越。
      //   floor を無視する実装なら 9999 引けてしまう＝この assert が「budget を超えて引かない＝floor 遵守」を判別する。
      const cap = allocateCategory([{ id: "x", remaining: 9999 }], 7000, true);
      check("F2e-2 L2 floor cap（判別）: budget=7000 で 9999 要求は 7000 でキャップ（残2999 繰越）",
        cap.deduct === 7000 && cap.remAfter === 0 && cap.carriedTotal === 2999 && cap.deducted[0].amount === 7000, JSON.stringify(cap));
      // L4 順序（判別）: tight budget=800 を 送り→前借り の順で消費。送り先行なら okuri=500 全額・adv=300 部分。
      //   逆順（前借り先行）なら adv=700 全額・okuri=100 部分になる＝この2 assert が「送りが前借りより先」を固定する。
      const okFirst = allocateCategory([{ id: "t", remaining: 500 }], 800, false);
      const advSecond = allocateCategory([{ id: "a", remaining: 700 }], okFirst.remAfter, true);
      check("F2e-2 L4 順序（判別）: 送り先行 okuri=500 全額・remAfter=300", okFirst.deduct === 500 && okFirst.remAfter === 300, JSON.stringify(okFirst));
      check("F2e-2 L4 順序（判別）: 前借りは残 budget 300 だけ部分天引き（逆順なら 700＝順序固定の証拠）",
        advSecond.deduct === 300 && advSecond.carriedTotal === 400, JSON.stringify(advSecond));
      // carryable=false（transport＝繰越なし）: rem 切れは carried に入れず据置。carryable=true（advances）は carried へ。
      const noCarry = allocateCategory([{ id: "t1", remaining: 1000 }, { id: "t2", remaining: 1000 }], 500, false);
      check("F2e-2 allocateCategory carryable=false: rem 切れは carried 空（繰越なし・据置）・各 item 1回のみ",
        noCarry.deducted.length === 1 && noCarry.deducted[0].amount === 500 && noCarry.carried.length === 0, JSON.stringify(noCarry));
      const withCarry = allocateCategory([{ id: "a1", remaining: 1000 }, { id: "a2", remaining: 1000 }], 500, true);
      check("F2e-2 allocateCategory carryable=true: rem 切れは carried へ（繰越あり）・deducted∩carried 空",
        withCarry.deducted.length === 1 && withCarry.carried.length === 1 && withCarry.carried[0].id === "a2" && withCarry.deducted[0].id === "a1", JSON.stringify(withCarry));
    }

    // ── Block A: 3カテゴリ順序（送り→前借り→売掛）＋手取り0下限（L2/L4・特に重要）2027-07 ──
    // available より天引き合計を大きくし、共通 budget が 送り→前借り→売掛 の順に消費されることを係留。
    const ord = await addC(CAST_NAMES[16]);
    await mkPunchDay(ord, "2027-07-10", "2027-07-11");
    const dPre = await computePayrollDraft(admin, manager, storeA1Id, "2027-07", { previewDefaults: false });
    const availOrd = dPre.rows.find((r) => r.castId === ord)!.net; // 天引き前 net = available
    check("F2e-2 順序 前提: ORD available>2000（送り500+前借り700 を上回る）", availOrd > 2000, `avail=${availOrd}`);
    await mkTr(ord, 500, { bizDate: "2027-07-10" }); // 送り 500
    await mkAdv(ord, 700, { advancedOn: "2027-07-12" }); // 前借り 700
    await insRecv(ord, availOrd, "2027-07"); // 売掛 availOrd（budget を超過させ partial+繰越を発生）
    const dOrd = await computePayrollDraft(admin, manager, storeA1Id, "2027-07", { previewDefaults: false });
    const rOrd = dOrd.rows.find((r) => r.castId === ord)!;
    check("F2e-2 順序①送り最優先: okuriDeductTotal=500（全額・繰越なし）", rOrd.okuriDeductTotal === 500 && rOrd.okuriDeducted.length === 1, JSON.stringify(rOrd.okuriDeducted));
    check("F2e-2 順序②前借り2番目: advDeductTotal=700（全額）", rOrd.advDeductTotal === 700, JSON.stringify(rOrd.advDeducted));
    check("F2e-2 順序③売掛は残 budget だけ: arDeductTotal=available-1200", rOrd.arDeductTotal === availOrd - 1200, JSON.stringify({ ar: rOrd.arDeductTotal, avail: availOrd }));
    check("F2e-2 売掛繰越=1200（budget 切れの残）", rOrd.arCarriedTotal === 1200, `got ${rOrd.arCarriedTotal}`);
    check("F2e-2 手取り0下限（L2）: net=0（3カテゴリ合算で floor を割らない）", rOrd.net === 0, `net=${rOrd.net}`);
    check("F2e-2 net 恒等: net===pay.net+Σextras（3天引き込み）", rOrd.net === rOrd.pay.net + rOrd.extras.reduce((s, e) => s + e.amount, 0), JSON.stringify({ net: rOrd.net, p: rOrd.pay.net }));

    // ── Block B: adv 段階遷移（繰越あり）＋#8 超過ガード＋原子性（direct-craft finalize・2027-08）──
    const ad1 = await addC(CAST_NAMES[17]);
    const A = await mkAdv(ad1, 10000, { advancedOn: "2027-08-05" });
    const { data: rcA } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-08" });
    const runA = ((rcA ?? [])[0] as { id: string }).id;
    const psAdv = (amt: number) => [{ cast_id: ad1, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [], ar_carried: [], adv_deducted: [{ advance_id: A, amount: amt }], adv_carried: [], okuri_deducted: [] }];
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runA, p_idem_key: randomUUID(), p_payslips: psAdv(3000) });
    let asA = await advState(A);
    check("F2e-2 adv 段階遷移 r1: deducted=3000/open/繰越2027-09（繰越あり）", asA.deducted_amount === 3000 && asA.status === "open" && asA.deduct_period === "2027-09", JSON.stringify(asA));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runA, p_idem_key: randomUUID(), p_payslips: psAdv(10000) });
    asA = await advState(A);
    check("F2e-2 adv 段階遷移 r2: deducted=10000/deducted/period=null（巻き戻し→再マーク・累積でない）", asA.deducted_amount === 10000 && asA.status === "deducted" && asA.deduct_period === null, JSON.stringify(asA));
    // #8 各カテゴリ内 超過ガード＋原子性: 別の advance A8(5000) を 6000 天引き → bad advance・全ロールバック
    const A8 = await mkAdv(ad1, 5000, { advancedOn: "2027-08-06" });
    const { error: eOverA } = await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runA, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: ad1, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [], ar_carried: [], adv_deducted: [{ advance_id: A8, amount: 6000 }], adv_carried: [], okuri_deducted: [] }],
    });
    check("F2e-2 #8 adv 超過ガード: deducted+amount>amount で 'bad advance'", !!eOverA?.message?.includes("bad advance"), eOverA?.message ?? "通ってしまった");
    const a8s = await advState(A8);
    check("F2e-2 adv 原子性: 全ロールバック（A8=0/open 未着手・A=10000/deducted 維持）",
      a8s.deducted_amount === 0 && a8s.status === "open" && (await advState(A)).deducted_amount === 10000, JSON.stringify(a8s));

    // ── Block C: okuri 段階遷移（部分は open 据置・繰越なし）＋#8（direct-craft・2027-09）──
    const ok1 = await addC(CAST_NAMES[18]);
    const T = await mkTr(ok1, 10000, { bizDate: "2027-09-08" });
    const { data: rcB } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-09" });
    const runB = ((rcB ?? [])[0] as { id: string }).id;
    const psOku = (amt: number) => [{ cast_id: ok1, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [], ar_carried: [], adv_deducted: [], adv_carried: [], okuri_deducted: [{ transport_id: T, amount: amt }] }];
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runB, p_idem_key: randomUUID(), p_payslips: psOku(3000) });
    let ts = await trState(T);
    check("F2e-2 okuri 段階遷移 r1: deducted=3000/open 据置（繰越なし＝deduct_period 列なし・部分は再回収されない）", ts.deducted_amount === 3000 && ts.status === "open", JSON.stringify(ts));
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runB, p_idem_key: randomUUID(), p_payslips: psOku(10000) });
    ts = await trState(T);
    check("F2e-2 okuri 段階遷移 r2: deducted=10000/deducted（全額・巻き戻し→再マーク）", ts.deducted_amount === 10000 && ts.status === "deducted", JSON.stringify(ts));
    const T8 = await mkTr(ok1, 4000, { bizDate: "2027-09-09" });
    const { error: eOverT } = await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runB, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: ok1, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [], ar_carried: [], adv_deducted: [], adv_carried: [], okuri_deducted: [{ transport_id: T8, amount: 5000 }] }],
    });
    check("F2e-2 #8 okuri 超過ガード: amount>amount で 'bad transport'・全ロールバック（T=10000/deducted 維持）",
      !!eOverT?.message?.includes("bad transport") && (await trState(T)).deducted_amount === 10000, eOverT?.message ?? "通ってしまった");

    // ── Block D: 3カテゴリ再確定巻き戻し（ar+adv+okuri を同時に巻き戻し→再マーク）2027-11 ──
    const all = await addC(CAST_NAMES[19]);
    const rAll = await insRecv(all, 8000, "2027-11");
    const aAll = await mkAdv(all, 8000, { advancedOn: "2027-11-05" });
    const tAll = await mkTr(all, 8000, { bizDate: "2027-11-06" });
    const { data: rcC } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-11" });
    const runC = ((rcC ?? [])[0] as { id: string }).id;
    const psAll = (ar: number, ad: number, ok: number) => [{
      cast_id: all, net: 0, breakdown: { pay: { net: 0 }, extras: [] },
      ar_deducted: [{ receivable_id: rAll, amount: ar }], ar_carried: [],
      adv_deducted: [{ advance_id: aAll, amount: ad }], adv_carried: [],
      okuri_deducted: [{ transport_id: tAll, amount: ok }],
    }];
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runC, p_idem_key: randomUUID(), p_payslips: psAll(2000, 3000, 4000) });
    check("F2e-2 3カテゴリ確定1: ar=2000/adv=3000/okuri=4000（各 open・部分）",
      (await advState(aAll)).deducted_amount === 3000 && (await trState(tAll)).deducted_amount === 4000 &&
      ((await admin.from("receivables").select("deducted_amount").eq("id", rAll).single()).data as { deducted_amount: number }).deducted_amount === 2000, "初回確定");
    // 再確定（別 idem）: 各カテゴリを巻き戻して新値へ再マーク（累積でなく置き換え）
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runC, p_idem_key: randomUUID(), p_payslips: psAll(5000, 8000, 1000) });
    const rAllS = ((await admin.from("receivables").select("deducted_amount, status, deduct_period").eq("id", rAll).single()).data as AdvSt);
    check("F2e-2 再確定 ar 巻き戻し→再マーク: deducted=5000（累積10000でない）/open/繰越", rAllS.deducted_amount === 5000 && rAllS.status === "open" && rAllS.deduct_period === "2027-12", JSON.stringify(rAllS));
    check("F2e-2 再確定 adv 巻き戻し→再マーク: deducted=8000/deducted/period=null（全額）", (await advState(aAll)).deducted_amount === 8000 && (await advState(aAll)).status === "deducted", JSON.stringify(await advState(aAll)));
    check("F2e-2 再確定 okuri 巻き戻し→再マーク: deducted=1000/open 据置（累積5000でない・繰越なし）",
      (await trState(tAll)).deducted_amount === 1000 && (await trState(tAll)).status === "open", JSON.stringify(await trState(tAll)));

    // ── Block E: 後方互換（adv/okuri キー欠落 payload は skip・既存 open を触らない）2027-12 ──
    const bw = await addC(CAST_NAMES[20]);
    const aBw = await mkAdv(bw, 5000, { advancedOn: "2027-12-03" });
    const { data: rcD } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2027-12" });
    const runD = ((rcD ?? [])[0] as { id: string }).id;
    // adv_deducted/okuri_deducted キーを持たない payslip（F2e-1 形）で確定 → jsonb_typeof guard で skip
    await endedRuns(admin).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runD, p_idem_key: randomUUID(),
      p_payslips: [{ cast_id: bw, net: 5000, breakdown: { pay: { net: 5000 }, extras: [] }, ar_deducted: [], ar_carried: [] }],
    });
    const aBwS = await advState(aBw);
    check("F2e-2 後方互換: adv/okuri キー欠落 payload は skip（open 前借りは未着手 0/open 維持）",
      aBwS.deducted_amount === 0 && aBwS.status === "open", JSON.stringify(aBwS));

    // 掃除
    await admin.from("payslips").delete().in("run_id", [runA, runB, runC, runD]);
    await admin.from("payroll_runs").delete().in("id", [runA, runB, runC, runD]);
    await admin.from("advances").delete().in("cast_id", [ord, ad1, ok1, all, bw]);
    await admin.from("transport").delete().in("cast_id", [ord, ad1, ok1, all, bw]);
    await admin.from("receivables").delete().in("cast_id", [ord, all]);
  }

  // ══════════════════════════════════════════════════════════
  // F2f 報酬シミュレーター（純関数・DB 非依存・sim.simulate/simAddedPay/marginalDayPay を直叩き）
  // ══════════════════════════════════════════════════════════
  {
    const simPlan: CompPlan = { id: "p", name: "sim", base: 5000, honBack: 0, jonaiBack: 0, dohanBack: 0, salesSlide: [], pointSlide: [] };
    const simMasters: StoreMasters = {
      penalty: { fineAbsent: 0, fineLate: 0, hoursPerShift: 5 },
      normConfig: { on: false, daysFlat: 0, daysPer: 0, dohanFlat: 0, dohanPer: 0 },
      deductions: [], customBackDefs: [],
    };
    const baseInp: SimInput = {
      periodDays: 15,
      days: 10, hoursPerDay: 6, sales: 0, hon: 0, jonai: 0, dohan: 0,
      productBack: { drink: 0, champ: 0, bottle: 0 }, pointProducts: 0, champCnt: 0, bottleCnt: 0,
      lateN: 0, absentN: 0, norm: { days: 0, dohan: 0 }, plan: simPlan, masters: simMasters, taxMode: "委託",
    };

    // 観点1: 純経路ゴールデン（base 5000・10日×6h・委託・売上0・控除0）＝timePay 300000・wage 5000・gross 300000
    const r = simulate(baseInp);
    check("F2f 純経路ゴールデン: timePay=300000・wage=5000・gross=300000（時給×時間の合成が正）",
      r.timePay === 300_000 && r.wage === 5000 && r.gross === 300_000, JSON.stringify({ t: r.timePay, w: r.wage, g: r.gross }));
    check("F2f 委託源泉=floor((300000−5000×15日※計算期間)×0.1021)・net=gross−源泉",
      r.withholding === floorYen(Math.max(0, 300_000 - 5_000 * 15) * 0.1021) && r.net === 300_000 - r.withholding, JSON.stringify({ wh: r.withholding, net: r.net }));

    // 観点2: cast の adv/okuri open残 が net に反映・ar は反映しない（(a) 裁定＝receivables パターン2 で読まない）
    const rDed = simulate({ ...baseInp, advanceDeduct: 10_000, okuriDeduct: 5_000 });
    check("F2f 天引き反映: 前借り10000・送り5000 が net に反映（net=ゴールデン−15000）",
      rDed.net === r.net - 15_000 && rDed.advanceDeduct === 10_000 && rDed.okuriDeduct === 5_000, JSON.stringify({ net: rDed.net, adv: rDed.advanceDeduct, ok: rDed.okuriDeduct }));
    check("F2f (a)裁定 ar 非反映: arDeduct は常に 0（cast は売掛を読まない・確定明細参照へ誘導）",
      r.arDeduct === 0 && rDed.arDeduct === 0, JSON.stringify({ ar0: r.arDeduct, ar1: rDed.arDeduct }));

    // 観点3: 店モード任意プラン試算（base 編集が結果に反映）
    const rEdit = simulate({ ...baseInp, plan: { ...simPlan, base: 8000 } });
    check("F2f 店モード任意プラン: base 8000 で wage=8000・gross=480000（編集プランが反映）",
      rEdit.wage === 8000 && rEdit.gross === 480_000, JSON.stringify({ w: rEdit.wage, g: rEdit.gross }));

    // 観点4: 雇用/委託係数の分岐（withholding＋simAddedPay）
    const koyo = simulate({ ...baseInp, taxMode: "雇用" });
    check("F2f 税区分分岐: 雇用は源泉0・委託より net 高い（withholdingOf の taxMode 分岐）",
      koyo.withholding === 0 && koyo.net > r.net, JSON.stringify({ wh: koyo.withholding, net: koyo.net }));
    check("F2f pay.ts #12 雇用係数（S5 ゲート・simAddedPay）: 雇用=round(wage×hoursPerShift×1.0)=25000・委託=×0.8979(=1−0.1021)<雇用",
      simAddedPay(5000, 5, 1, "雇用") === 25_000 && simAddedPay(5000, 5, 1, "委託") === roundYen(5000 * 5 * 0.8979) && simAddedPay(5000, 5, 1, "委託") < 25_000,
      JSON.stringify({ ko: simAddedPay(5000, 5, 1, "雇用"), it: simAddedPay(5000, 5, 1, "委託") }));

    // 観点: days=0 縮退（daily 空・timePay 0・wage=base・0除算なし）
    const rZero = simulate({ ...baseInp, days: 0 });
    check("F2f days=0 縮退: timePay=0・wage=base(5000)・0除算なし", rZero.timePay === 0 && rZero.wage === 5000, JSON.stringify({ t: rZero.timePay, w: rZero.wage }));

    // 観点7（セルフレビュー指摘対応）: 複合ゴールデン＝sales>0・perDaySales slide・deductions・fine・normPenalty・salesBack を全て有効化し手計算 pin。
    //   sales=0 の単純ゴールデンでは未カバーだった sim 経路（総売上÷days の per-day slide 判定等）を判別的に係留。
    const cxPlan: CompPlan = { id: "cx", name: "cx", base: 3000, honBack: 2000, jonaiBack: 1000, dohanBack: 4000,
      salesSlide: [{ at: 100_000, wage: 5000 }, { at: 300_000, wage: 8000 }], pointSlide: [] };
    const cxMasters: StoreMasters = {
      penalty: { fineAbsent: 5000, fineLate: 2000, hoursPerShift: 5 },
      normConfig: { on: true, daysFlat: 5000, daysPer: 2000, dohanFlat: 3000, dohanPer: 1500 },
      deductions: [{ id: "d1", name: "送り代", amount: 2000, per: "day" }], customBackDefs: [],
    };
    const cx = simulate({
      periodDays: 15,
      days: 10, hoursPerDay: 6, sales: 3_000_000, // per-day=300000 → salesSlide 300000 段（wage 8000）
      hon: 10, jonai: 5, dohan: 3,
      productBack: { drink: 1000, champ: 2000, bottle: 500 }, pointProducts: 0, champCnt: 0, bottleCnt: 0,
      lateN: 2, absentN: 1, norm: { days: 12, dohan: 5 }, // 未達（10<12・3<5）→ normPenalty
      plan: cxPlan, masters: cxMasters, taxMode: "委託",
    });
    // 手計算: wage=8000（per-day 300000 が slide 300000 段）/timePay=8000×6×10=480000/salesBack=round(3000000×0.10)=300000（3M≥1.5M 段）
    //   /honBack 20000・jonaiBack 5000・dohanBack 12000・drink1000+champ2000+bottle500/gross=820500
    //   /fixedDed=2000×10=20000・★0154 D3（裁定293-3）: fine＝0（罰金撤去・回数 lateN 2／absentN 1 は検知のみ）・withholding=floor((820500−5000×15日※計算期間)×0.1021)=76115
    //   /normPenalty＝0（撤去）→ net=820500−20000−0−76115−0=724385（旧 700385＝罰金 9000＋ノルマ 15000 を引いていた）
    check("F2f 複合ゴールデン: wage=8000（総売上÷days の per-day slide 判定＝sim 経路の要）・timePay=480000・salesBack=300000",
      cx.wage === 8000 && cx.timePay === 480_000 && cx.salesBack === 300_000, JSON.stringify({ w: cx.wage, t: cx.timePay, sb: cx.salesBack }));
    check("F2f 複合ゴールデン: gross=820500・fixedDed=20000（送り代×days）・fine=0・normPenalty=0（★0154 D3 罰金撤去＝精算調整へ）・withholding=76115",
      cx.gross === 820_500 && cx.fixedDed === 20_000 && cx.fine === 0 && cx.normPenalty === 0 && cx.withholding === 76_115,
      JSON.stringify({ g: cx.gross, fd: cx.fixedDed, fn: cx.fine, np: cx.normPenalty, wh: cx.withholding }));
    check("F2f 複合ゴールデン: net=724385（gross−fixedDed−withholding・★0154 D3 罰金撤去＝旧 700385）", cx.net === 724_385, `got ${cx.net}`);
  }

  // ── 4 権限拒否（decidePayrollAccess 純関数）──
  check("F2c-2 authz: owner=ok", decidePayrollAccess("owner", "s2", "s1") === "ok");
  check("F2c-2 authz: manager 自店=ok", decidePayrollAccess("manager", "s1", "s1") === "ok");
  check("F2c-2 authz: manager 他店=forbidden", decidePayrollAccess("manager", "s1", "s2") === "forbidden");
  check("F2c-2 authz: staff=forbidden", decidePayrollAccess("staff", "s1", "s1") === "forbidden");
  check("F2c-2 authz: cast=forbidden", decidePayrollAccess("cast", "s1", "s1") === "forbidden");
  check("F2c-2 authz: null role=forbidden", decidePayrollAccess(null, null, "s1") === "forbidden");

  // ── F2d 支払調書CSV authz（decideTaxReportAccess 純関数・★owner 限定＝manager も forbidden）──
  check("F2d taxReport authz: owner=ok", decideTaxReportAccess("owner", "s1") === "ok");
  check("F2d taxReport authz: ★manager=forbidden（給与確定より最狭）", decideTaxReportAccess("manager", "s1") === "forbidden");
  check("F2d taxReport authz: staff=forbidden", decideTaxReportAccess("staff", "s1") === "forbidden");
  check("F2d taxReport authz: cast=forbidden", decideTaxReportAccess("cast", "s1") === "forbidden");
  check("F2d taxReport authz: null role=forbidden", decideTaxReportAccess(null, "s1") === "forbidden");
  check("F2d taxReport authz: store 空=forbidden", decideTaxReportAccess("owner", "") === "forbidden");

  // ══════════════════════════════════════════════════════════
  // D1 給与確定解除 payroll_reopen（mig0060）恒久サイクル段
  //   finalize（ar 天引き）→ reopen → receivable prev 復元・payslips 0・run draft 全 NULL＋reopen_idem 記録
  //   → draft 冪等（同 idem→'draft'）／別 idem→'not finalized'／再 finalize 同結果（サイクル冪等）／paid→'run paid'。
  //   ※ step4 単発プローブ 28/28 の恒久固定（drift/audit/anon は grants+anon-guard+プローブで被覆）。掃除は末尾 teardown。
  // ══════════════════════════════════════════════════════════
  {
    const rState = async (id: string) => (await admin.from("receivables").select("deducted_amount, status, deduct_period").eq("id", id).single()).data as { deducted_amount: number; status: string; deduct_period: string | null };
    const rRow = async (id: string) => (await admin.from("payroll_runs").select("status, finalized_at, finalize_idem_key, period_start, period_end, reopen_idem_key").eq("id", id).single()).data as Record<string, unknown>;
    const psN = async (id: string) => (await admin.from("payslips").select("id", { count: "exact", head: true }).eq("run_id", id)).count ?? -1;

    // ★mig0138: payroll_reopen は reopen_flow（org 既定→店舗）が off だと feature_disabled＝fixture で org 既定 ON・段末で delete
    await admin.from("feature_flags").delete().eq("org_id", orgAId).eq("key", "reopen_flow");
    const { error: eFlag } = await admin.from("feature_flags").insert({ org_id: orgAId, store_id: null, key: "reopen_flow", enabled: true });
    check("D1 fixture: reopen_flow を org 既定 ON（mig0138）", !eFlag, eFlag?.message);
    const cRe = await mkCast("NOX-VERIFY-payReopen", true);
    const { data: recIns } = await admin.from("receivables").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cRe, amount: 10000, deduct_from_cast: true, status: "open", deduct_period: null, deducted_amount: 0 }).select("id").single();
    const Rr = recIns!.id as string;
    const { data: rcRe } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2029-01" });
    const runRe = ((rcRe ?? [])[0] as { id: string }).id;
    const psRe = [{ cast_id: cRe, net: 0, breakdown: { pay: { net: 0 }, extras: [] }, ar_deducted: [{ receivable_id: Rr, amount: 3000 }], ar_carried: [], adv_deducted: [], adv_carried: [], okuri_deducted: [] }];
    await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID(), p_payslips: psRe });

    const K_re = randomUUID();
    const { data: reRes } = await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: K_re, p_reason: "NOX-VERIFY reopen" });
    check("D1 reopen → 'reopened'", reRes === "reopened", JSON.stringify(reRes));
    const rr = await rState(Rr);
    check("D1 reopen: receivable prev 復元（0/open/null）", rr.deducted_amount === 0 && rr.status === "open" && rr.deduct_period === null, JSON.stringify(rr));
    check("D1 reopen: payslips 0行", (await psN(runRe)) === 0);
    const rw = await rRow(runRe);
    check("D1 reopen: run draft＋4列 NULL＋reopen_idem 記録",
      rw.status === "draft" && rw.finalized_at === null && rw.finalize_idem_key === null && rw.period_start === null && rw.period_end === null && rw.reopen_idem_key === K_re,
      JSON.stringify(rw));
    const { data: reIdem } = await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: K_re, p_reason: "NOX-VERIFY reopen" });
    check("D1 reopen draft 冪等（同 idem→'draft' 静か返し）", reIdem === "draft", JSON.stringify(reIdem));
    const { error: eNF } = await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID(), p_reason: "NOX-VERIFY reopen" });
    check("D1 reopen draft 別 idem→'not finalized'", !!eNF?.message?.includes("not finalized"), eNF?.message ?? "通ってしまった");

    const { error: eReFin } = await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID(), p_payslips: psRe });
    const rr2 = await rState(Rr);
    check("D1 再 finalize 同結果（R=3000/open/2029-02・payslips 1行・サイクル冪等）",
      !eReFin && rr2.deducted_amount === 3000 && rr2.status === "open" && rr2.deduct_period === "2029-02" && (await psN(runRe)) === 1, JSON.stringify(rr2));

    await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID() });
    const { error: ePaid } = await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID(), p_reason: "NOX-VERIFY reopen" });
    check("D1 reopen: paid → 'run paid'", !!ePaid?.message?.includes("run paid"), ePaid?.message ?? "通ってしまった");
    // ★mig0138: 理由なしは reason_required（route と二重）
    const { error: eNoReason } = await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runRe, p_idem_key: randomUUID(), p_reason: null });
    check("D1 reopen: p_reason null → 'reason_required' か 'run paid'（paid が先＝どちらも拒否）", !!eNoReason, eNoReason?.message ?? "通ってしまった");
    await admin.from("feature_flags").delete().eq("org_id", orgAId).eq("key", "reopen_flow");
  }

  // ── F2g 納付管理（mig0075・裁定28）runtime 検証 ────────────────────────
  //   fixture 3原則: ①動的生成のみ（専用 period / 専用 cast）②固定日付（当日依存なし）
  //   ③拒否系は状態不変ゆえ復元不要。finally は作成行の削除で閉じる。
  {
    const NP = "2027-05";               // ①専用 period（他段と衝突しない）
    const NPAID = "2027-06-05";         // ②固定日付
    const hasT = (e: { message?: string } | null, t: string) => !!e?.message?.includes(t);
    // paid_at は now()＝実行時刻。RPC と同じ JST 月/期限をここでも導出する（リテラル固定にしない＝時限装置化しない）。
    const payMonthJst = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 7);
    const deadlineOf = (m: string) => {
      const [y, mo] = m.split("-").map(Number);
      const d = new Date(Date.UTC(y, mo, 10)); // mo は 0-index ゆえ翌月・10日
      return d.toISOString().slice(0, 10);
    };
    const npCasts: string[] = [];
    let npRunId: string | null = null;
    try {
      // 委託1名＋雇用1名を動的生成（税区分は cast_tax_profiles に登録＝draft 計算の入力）
      const cItaku = await mkCast("NOX-VERIFY-F2g-委託", true);
      const cKoyo = await mkCast("NOX-VERIFY-F2g-雇用", true);
      npCasts.push(cItaku, cKoyo);
      await admin.from("cast_tax_profiles").insert([
        { org_id: orgAId, store_id: storeA1Id, cast_id: cItaku, mode: "委託" },
        { org_id: orgAId, store_id: storeA1Id, cast_id: cKoyo, mode: "雇用" },
      ]);
      for (const cid of npCasts) {
        await admin.from("cast_plan").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: cid, plan_id: planId });
        await mkPunchDay(cid, "2027-05-10", "2027-05-11", storeA1Id);
      }

      // (b) paid になる前は集計 0 行（paid 限定の確認）
      const { data: rcNp } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: NP });
      npRunId = ((rcNp ?? [])[0] as { id: string } | undefined)?.id ?? null; // ★既存流儀＝行配列で返る
      const strictNp = await computePayrollDraft(admin, manager, storeA1Id, NP, { previewDefaults: false });
      const psNp = strictNp.rows.map((r) => ({ cast_id: r.castId, net: r.net, breakdown: { pay: r.pay, extras: r.extras } }));
      await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: npRunId, p_idem_key: randomUUID(), p_payslips: psNp });
      // ★org 合算 RPC ゆえ他段の paid run も混ざる。差分で「paid 限定」を証明する。
      type SumRow0 = { target_month: string; tax_category: string; headcount: number; gross_total: number; withholding_total: number; deadline: string; paid_on: string | null };
      const grossOf = (rows: SumRow0[], m: string) => rows.filter((r) => r.target_month === m).reduce((x, r) => x + Number(r.gross_total), 0);
      const { data: sumFin } = await owner.rpc("withholding_monthly_summary");
      const beforeGross = grossOf((sumFin ?? []) as SumRow0[], payMonthJst());

      // ★凍結の runtime 証明: app 計算経路（computePayrollDraft→payOf）が taxMode を breakdown へ載せる
      const { data: frz } = await admin.from("payslips").select("cast_id, breakdown_json").eq("run_id", npRunId);
      const modeOf = (cid: string) => ((frz ?? []) as { cast_id: string; breakdown_json: { pay?: { taxMode?: string } } }[])
        .find((r) => r.cast_id === cid)?.breakdown_json?.pay?.taxMode;
      check("F2g ★taxMode が breakdown_json.pay に凍結される（委託/雇用の別が payslip 側で確定）",
        modeOf(cItaku) === "委託" && modeOf(cKoyo) === "雇用", JSON.stringify({ i: modeOf(cItaku), k: modeOf(cKoyo) }));

      // (a) paid にすると税区分別に集計される（期限＝翌月10日）
      await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: npRunId, p_idem_key: randomUUID() });
      type SumRow = { target_month: string; tax_category: string; headcount: number; withholding_total: number; deadline: string; paid_on: string | null };
      const { data: sumPaid, error: eSum } = await owner.rpc("withholding_monthly_summary");
      const rowsPaid = ((sumPaid ?? []) as SumRow[]).filter((r) => r.target_month === payMonthJst());
      const itaku = rowsPaid.find((r) => r.tax_category === "委託");
      const koyo = rowsPaid.find((r) => r.tax_category === "雇用");
      const myGross = psNp.reduce((x, r) => x + Number((r.breakdown.pay as { gross?: number }).gross ?? 0), 0);
      check("F2g(a) owner summary: 委託/雇用が区分別に出る・期限=翌月10日・★paid 化で自 run の gross 分だけ増える（paid 限定）",
        !eSum && !!itaku && !!koyo && itaku.deadline === deadlineOf(payMonthJst())
        && grossOf((sumPaid ?? []) as SumRow0[], payMonthJst()) - beforeGross === myGross,
        eSum?.message ?? JSON.stringify({ before: beforeGross, after: grossOf((sumPaid ?? []) as SumRow0[], payMonthJst()), myGross, rowsPaid }));
      check("F2g(a) 自 run の payslips は全件 taxMode 凍結済み（'(未凍結)' に落ちない）",
        // ★件数は固定しない（org 内の他 fixture が同じ窓に入りうる）。「1件以上あり全件が凍結済み」が検証したい不変量。
        ((frz ?? []) as { breakdown_json: { pay?: { taxMode?: string } } }[]).length > 0
        && ((frz ?? []) as { breakdown_json: { pay?: { taxMode?: string } } }[]).every((r) => !!r.breakdown_json?.pay?.taxMode),
        JSON.stringify((frz ?? []).map((r) => (r as { breakdown_json: { pay?: { taxMode?: string } } }).breakdown_json?.pay?.taxMode)));

      // (c) 納付記録 → summary に paid_on が反映
      const { error: eRec } = await owner.rpc("withholding_payment_record",
        { p_target_month: payMonthJst(), p_tax_category: "委託", p_paid_on: NPAID });
      const { data: sum2 } = await owner.rpc("withholding_monthly_summary");
      const after = ((sum2 ?? []) as SumRow[]).find((r) => r.target_month === payMonthJst() && r.tax_category === "委託");
      check("F2g(c) owner payment_record 成功＝summary の paid_on に反映",
        !eRec && after?.paid_on === NPAID, eRec?.message ?? JSON.stringify(after));

      // (d) 同月同区分の再記録は拒否（③状態不変）
      const { error: eDup } = await owner.rpc("withholding_payment_record",
        { p_target_month: payMonthJst(), p_tax_category: "委託", p_paid_on: NPAID });
      check("F2g(d) 同月同区分の再記録 = already recorded", hasT(eDup, "already recorded"), eDup?.message ?? "通ってしまった");

      // (e) 入力検証（③状態不変）
      const { error: eBadM } = await owner.rpc("withholding_payment_record", { p_target_month: "2027-13", p_tax_category: "委託", p_paid_on: NPAID });
      check("F2g(e) bad month 拒否", hasT(eBadM, "bad month"), eBadM?.message ?? "通ってしまった");
      const { error: eBadC } = await owner.rpc("withholding_payment_record", { p_target_month: "2027-07", p_tax_category: "報酬", p_paid_on: NPAID });
      check("F2g(e) bad category 拒否", hasT(eBadC, "bad category"), eBadC?.message ?? "通ってしまった");

      // (f) manager は両 RPC とも forbidden（owner 限定）（③状態不変）
      const { error: eMs } = await manager.rpc("withholding_monthly_summary");
      const { error: eMr } = await manager.rpc("withholding_payment_record", { p_target_month: "2027-08", p_tax_category: "委託", p_paid_on: NPAID });
      check("F2g(f) manager は summary / record とも forbidden（owner 限定）",
        hasT(eMs, "forbidden") && hasT(eMr, "forbidden"), JSON.stringify({ s: eMs?.message, r: eMr?.message }));

      // (h) authenticated 直の SELECT / INSERT は拒否（テーブル権限剥がしの runtime 証明）
      const { error: eSel } = await owner.from("withholding_payments").select("id").limit(1);
      const { error: eIns } = await owner.from("withholding_payments")
        .insert({ org_id: orgAId, target_month: "2027-09", tax_category: "委託", paid_on: NPAID, recorded_by: actorId });
      check("F2g(h) ★authenticated 直の withholding_payments SELECT/INSERT は拒否（RPC 専任テーブル）",
        !!eSel && !!eIns, JSON.stringify({ sel: eSel?.message, ins: eIns?.message }));
    } finally {
      // ①動的生成ゆえ削除で復元（DEMO・固定 fixture には一切触れていない）
      await admin.from("withholding_payments").delete().eq("org_id", orgAId).in("target_month", [payMonthJst(), "2027-05", "2027-06", "2027-07", "2027-08", "2027-09"]);
      if (npRunId) { await admin.from("payslips").delete().eq("run_id", npRunId); await admin.from("payroll_runs").delete().eq("id", npRunId); }
      if (npCasts.length) {
        // ★FK 参照元を全て先に消す（mkPunchDay は shifts も作る＝これを消し忘れると casts の delete が
        //   FK で失敗し、cast が蓄積して他段の固定カウント assert を壊す＝裁定24③ の同型）。
        await admin.from("cast_plan").delete().in("cast_id", npCasts);
        await admin.from("cast_tax_profiles").delete().in("cast_id", npCasts);
        await admin.from("punches").delete().in("cast_id", npCasts);
        await admin.from("attendance").delete().in("cast_id", npCasts);
        await admin.from("shifts").delete().in("cast_id", npCasts);
        const { error: eDelCast } = await admin.from("casts").delete().in("id", npCasts);
        if (eDelCast) fails.push(`F2g 後始末: cast 削除失敗（残骸が他段を壊す）: ${eDelCast.message}`);
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // ★裁定98（mig0117）: sanction 二層ガード（純関数直叩き・:1165 流儀＝DB 非依存）
  //   payOf の cap 計算＋core の純関数（employmentBlockerOf / sanctionWarningsOf）を判別的に係留。
  // ══════════════════════════════════════════════════════════
  {
    const sanPlan: CompPlan = { id: "sp", name: "san", base: 5000, honBack: 0, jonaiBack: 0, dohanBack: 0, salesSlide: [], pointSlide: [] };
    const mkDed = (over: Partial<Deduction>): Deduction => ({ id: "d", name: "罰金", amount: 0, per: "month", ...over });
    // 基準線: 10日×6h×5000 = timePay 300000 = gross 300000（バック/加算なし・effDays=10・periodDays=30）
    const inp98 = (deds: Deduction[], employment: "委託" | "雇用" | null, avgDailyWage: number | null, days = 10): PayInput => ({
      cast: { hon: 0, jonai: 0, dohan: 0, days, sales: 0 },
      daily: Array.from({ length: days }, (_, i) => ({ d: i + 1, hours: 6, sales: 0 })),
      plan: sanPlan, productBack: { drink: 0, champ: 0, bottle: 0 }, pointProducts: 0,
      customBackDefs: [], deductions: deds,
      penalty: { fineAbsent: 0, fineLate: 0, hoursPerShift: 5 },
      normConfig: { on: false, daysFlat: 0, daysPer: 0, dohanFlat: 0, dohanPer: 0 },
      norm: { days: 0, dohan: 0 }, fine: { absentN: 0, lateN: 0 },
      arDeduct: 0, advanceDeduct: 0, okuriDeduct: 0,
      periodDays: 30, extrasTotal: 0, employment, avgDailyWage, taxMode: "委託",
    });
    const cast98 = (employment: "委託" | "雇用" | null) => ({ castId: "c98", castName: "検証98", employment });

    // (p1) 雇用 day sanction が capEach で clamp（avg=4000→capEach=2000・2500/day×10→each 2000×10=20000）
    const p1 = payOf(inp98([mkDed({ per: "day", amount: 2500, kind: "sanction" })], "雇用", 4000));
    check("裁定98 p1 ★雇用 day sanction＝capEach clamp（original 25000→applied 20000・capEach 2000）",
      p1.sanction?.original === 25_000 && p1.sanction?.applied === 20_000 && p1.sanction?.capEach === 2_000
      && p1.sanction?.provisional === false && p1.fixedDed === 20_000,
      JSON.stringify(p1.sanction));
    const w1 = sanctionWarningsOf(cast98("雇用"), p1.sanction);
    check("裁定98 p1 warning＝sanction_capped が出る", w1.some((w) => w.kind === "sanction_capped"), JSON.stringify(w1));

    // (p2) 総額が gross/10 で clamp（month 100000・avg 300000→capEach 150000・each 100000→capTotal 30000）
    const p2 = payOf(inp98([mkDed({ per: "month", amount: 100_000, kind: "sanction" })], "雇用", 300_000));
    check("裁定98 p2 ★総額 clamp＝floor(gross/10)（original 100000→applied 30000・capTotal 30000）",
      p2.sanction?.original === 100_000 && p2.sanction?.applied === 30_000 && p2.sanction?.capTotal === 30_000,
      JSON.stringify(p2.sanction));

    // (p3) 委託は同入力で無 clamp（applied=original・cap は null）＋sanction_contractor warning
    const p3 = payOf(inp98([mkDed({ per: "month", amount: 100_000, kind: "sanction" })], "委託", 300_000));
    const w3 = sanctionWarningsOf(cast98("委託"), p3.sanction);
    check("裁定98 p3 ★委託＝無 clamp（applied 100000・capEach/capTotal null）＋sanction_contractor",
      p3.sanction?.applied === 100_000 && p3.sanction?.capEach === null && p3.sanction?.capTotal === null
      && w3.some((w) => w.kind === "sanction_contractor"),
      JSON.stringify({ s: p3.sanction, w: w3 }));

    // (p4) employment null＋sanction あり → no_employment blocker／sanction なし → blocker なし（core 純関数）
    const b4a = employmentBlockerOf(cast98(null), true);
    const b4b = employmentBlockerOf(cast98(null), false);
    const b4c = employmentBlockerOf(cast98("委託"), true);
    check("裁定98 p4 ★employment null＋sanction→no_employment・sanction なし/委託→blocker なし",
      b4a?.reason === "no_employment" && b4b === null && b4c === null,
      JSON.stringify({ b4a, b4b, b4c }));

    // (p5) avg null → 暫定式（principle 10000 vs 60%式 18000 → 18000）＋provisional warning
    const p5 = payOf(inp98([mkDed({ per: "day", amount: 20_000, kind: "sanction" })], "雇用", null));
    const w5 = sanctionWarningsOf(cast98("雇用"), p5.sanction);
    check("裁定98 p5 ★avg null＝暫定式（avg 18000・provisional）＋avg_wage_provisional warning",
      p5.sanction?.provisional === true && p5.sanction?.avgDailyWage === 18_000
      && p5.sanction?.applied === 30_000 /* each 9000×10=90000→capTotal 30000 */
      && w5.some((w) => w.kind === "avg_wage_provisional"),
      JSON.stringify({ s: p5.sanction, w: w5 }));

    // (p6) 暫定式の max 選択＝effDays 10 は 60% 保障側（18000）・effDays 30 は原則側（floor(gross/periodDays)=10000）
    const p6a = payOf(inp98([mkDed({ per: "month", amount: 1, kind: "sanction" })], "雇用", null, 10));
    const p6b = payOf(inp98([mkDed({ per: "month", amount: 1, kind: "sanction" })], "雇用", null, 30));
    check("裁定98 p6 ★暫定式は max(原則, 60%保障)（effDays10→18000＝60%側 / effDays30→30000＝原則側 floor(900000/30)）",
      p6a.sanction?.avgDailyWage === 18_000 && p6b.sanction?.avgDailyWage === 30_000,
      JSON.stringify({ a: p6a.sanction?.avgDailyWage, b: p6b.sanction?.avgDailyWage, grossB: p6b.gross }));

    // (p7) 非 sanction kind は現行と1バイト同値（kind 明示 vs kind なし＝送り代 2000/day×10=20000 pin 不変）
    const p7a = payOf(inp98([mkDed({ id: "d1", name: "送り代", per: "day", amount: 2_000, kind: "agreed_cost" })], null, null));
    const p7b = payOf(inp98([mkDed({ id: "d1", name: "送り代", per: "day", amount: 2_000 })], null, null));
    check("裁定98 p7 ★非 sanction は現行式と同値（fixedDed 20000 pin・sanction null・kind 有無で不変）",
      p7a.fixedDed === 20_000 && p7b.fixedDed === 20_000 && p7a.net === p7b.net
      && p7a.sanction === null && p7b.sanction === null,
      JSON.stringify({ a: p7a.fixedDed, b: p7b.fixedDed, an: p7a.net, bn: p7b.net }));
  }

  // ══════════════════════════════════════════════════════════
  // ★U-1（裁定99-⑨）: 給与画面の表示層 純関数3本（ui-calc・DB 非依存）
  // ══════════════════════════════════════════════════════════
  {
    // (u1) kpiOfDraftRows＝確定期 sum4（runSummaryOf）と同じ定義（★足し 8: 総支給＝pay.gross／控除7項目／うち源泉／net）＋欠落キー0円
    const kpi = kpiOfDraftRows([
      { net: 90_000, breakdown: { pay: { gross: 100_000, fixedDed: 1_000, fine: 2_000, withholding: 3_000,
        arDeduct: 400, advanceDeduct: 500, okuriDeduct: 600, normPenalty: 700 }, extras: [{ amount: 1_500 }] } },
      { net: 10_000 }, // breakdown 欠落＝全キー0円扱い（2026-07-28 既定）・net だけ合算
    ]);
    check("U1 u1 ★kpiOfDraftRows＝総支給は pay.gross だけ 100000（★決めの足し 8・2026-11-27: extras は gross に内在＝足さない・旧 gross+extras 101500 は二重）・控除7項目 8200・源泉 3000・net 100000・n 2",
      kpi.gross === 100_000 && kpi.ded === 8_200 && kpi.wh === 3_000 && kpi.net === 100_000 && kpi.n === 2,
      JSON.stringify(kpi));
    // (u2) payStatusOf＝未払/一部/支払済（remaining=net−Σpaid・net0 は支払済に落ちる）
    check("U1 u2 ★payStatusOf＝0円払い:未払／半額:一部／全額・超過・net0:支払済",
      payStatusOf(10_000, 0) === "未払" && payStatusOf(10_000, 4_000) === "一部"
      && payStatusOf(10_000, 10_000) === "支払済" && payStatusOf(10_000, 12_000) === "支払済"
      && payStatusOf(0, 0) === "支払済",
      JSON.stringify([payStatusOf(10_000, 0), payStatusOf(10_000, 4_000), payStatusOf(10_000, 10_000), payStatusOf(10_000, 12_000), payStatusOf(0, 0)]));
    // (u3) issuesOfDraft＝blocker 先行・日本語ラベル写像・warning は detail 素通し・未知 reason は素のまま
    const issues = issuesOfDraft(
      [{ castName: "A", reason: "no_tax" }, { castName: "B", reason: "mystery" }],
      [{ castName: "C", kind: "sanction_capped", detail: "D1" }],
    );
    check("U1 u3 ★issuesOfDraft＝blockers 先行（税区分未登録/未知素通し）＋warning ラベル・detail 保持",
      issues.length === 3 && issues[0].label === "税区分未登録" && issues[0].kind === "blocker"
      && issues[1].label === "mystery" && issues[2].kind === "warning"
      && issues[2].label === "制裁控除を法定上限で制限" && issues[2].detail === "D1",
      JSON.stringify(issues));
  }

  // ══════════════════════════════════════════════════════════
  // ★裁定347 追補2 修正（便 N1014 A-4・DB 非依存）: 達成ボーナスの目標＝/mine と同じ純関数（個別＞プラン既定＞なし）で解決し、プラン既定から継承したときだけ core が凍結形に normTarget{source:"plan"} を出す→明細ラベルに「＝プランの既定」。個別（override）／null は従来ラベル＝既存 21 プランは 1 バイト同値
  {
    const coreSrc = readFileSync("lib/nox/payroll/core.ts", "utf8");
    const colSrc = readFileSync("lib/nox/payroll/collect.ts", "utf8");
    type BI = Parameters<typeof breakdownLinesOf>[0];
    const planL = breakdownLinesOf({ pay: { achievementBonus: 10000, normTarget: { sales: 500000, source: "plan" } } } as BI).earn.find((l) => l.key === "achievementBonus");
    const ovL = breakdownLinesOf({ pay: { achievementBonus: 10000, normTarget: { sales: 300000, source: "override" } } } as BI).earn.find((l) => l.key === "achievementBonus");
    const nullL = breakdownLinesOf({ pay: { achievementBonus: 10000 } } as BI).earn.find((l) => l.key === "achievementBonus");
    check("段N1014-1 達成ボーナスの目標の出所: collect が resolveNormTargetsOf（個別＞既定）で解決・core は source plan のときだけ normTarget を凍結・明細ラベル「達成ボーナス（目標 ¥500,000＝プランの既定）」／override・null は「達成ボーナス」",
      colSrc.includes("resolveNormTargetsOf(") && colSrc.includes("salesTargetSource") && coreSrc.includes('if (c.norm.salesTargetSource === "plan" && (c.norm.salesTarget ?? 0) > 0)') && planL?.label === "達成ボーナス（目標 ¥500,000＝プランの既定）" && planL?.amount === 10000 && ovL?.label === "達成ボーナス" && nullL?.label === "達成ボーナス",
      `plan=${planL?.label} ov=${ovL?.label} null=${nullL?.label}`);
  }

  // ★U-2（裁定101）: 待遇画面の表示層 純関数（comp-methods・DB 非依存）
  // ══════════════════════════════════════════════════════════
  {
    // (c1) 採用方式の自動判定＝値の有無で点灯・rate は mode で判定（円/本残存＝裁定v に反応しない）
    const m1 = adoptedMethodsOf(
      { base: 5000, hon_back: 4000, jonai_back: 0, dohan_back: 0, hon_back_mode: "rate", jonai_back_mode: "per_count",
        sales_slide: [{}], point_slide: [] },
      [{ kind: "guarantee_min", is_active: true }, { kind: "achievement_bonus", is_active: false }],
    );
    const on = (k: string) => m1.find((x) => x.key === k)?.on;
    check("U2 c1 ★採用方式の自動判定（時給/保証/指名/歩合=rate 判定・売上段 on・pt段 off・達成 off=無効comp）",
      on("hourly") === true && on("guarantee") === true && on("nomination") === true
      && on("ratio") === true && on("salesSlide") === true && on("pointSlide") === false && on("achievement") === false,
      JSON.stringify(m1));
    const m2 = adoptedMethodsOf({ base: 0, hon_back: 0, jonai_back: 0, dohan_back: 0, sales_slide: [], point_slide: [] }, []);
    check("U2 c1b 全ゼロプランは全消灯", m2.every((x) => !x.on), JSON.stringify(m2));
    // (c2) サマリー整形＝派生表示のみ（率方式は「率方式」・components は有効のみ行になる）
    const s1 = compSummaryOf(
      { base: 3000, hon_back: 2000, jonai_back: 1000, dohan_back: 500, hon_back_mode: "rate", sales_slide: [{}, {}], point_slide: [] },
      [{ kind: "guarantee_min", is_active: true, amount: 120000 }, { kind: "achievement_bonus", is_active: false, amount: 9999 }],
      7,
    );
    const val = (l: string) => s1.find((r) => r.label === l)?.value;
    check("U2 c2 ★サマリー整形（人数/率方式/段数/有効 components のみ）",
      val("適用人数") === "7人" && val("本指名") === "率方式" && val("場内") === "¥1,000/本"
      && val("スライド") === "売上2段・pt0段" && val("最低保証") === "¥120,000/月"
      && !s1.some((r) => r.label === "達成ボーナス"),
      JSON.stringify(s1));
    // (c3) 準備中判定＝C5 リストが正本（既知 key を引ける・未知 key は null・11項目）
    check("U2 c3 ★準備中判定（rounding_axes 実在・unknown は null・PREP_ITEMS=6項目＝N1013b B-3／B-9 で 6 チップ撤去・point_rules／achievement_params は null）",
      prepItemOf("rounding_axes")?.label === "歩合の丸め2軸" && prepItemOf("unknown_key") === null
      && prepItemOf("point_rules") === null && prepItemOf("gross_profit_slide") === null && prepItemOf("slide_ratio_col") === null
      && prepItemOf("penalty_basis_record") === null && prepItemOf("achievement_params") === null && prepItemOf("achievement_metrics") === null
      && PREP_ITEMS.length === 6,
      JSON.stringify({ r: prepItemOf("rounding_axes"), n: PREP_ITEMS.length }));
  }

  // ══ B5 9 段目（設計書 B5 v1 §6 後半・裁定 B5-2／B5-5／B5-6／B5-7）══
  //   A1 一覧 select の RLS スコープ／A2 解除導線は run 単位（静的）／A3 mark_paid（RPC 直・route は HTTP のため対象外）／
  //   A4 decideReopenAccess（純関数 suite と二重）／A5 golden 再確認。fixture＝A2 店の run（owner run_create）・A1 の run（manager）・cast payMark。
  {
    const has = (e: { message?: string } | null | undefined, s: string) => !!e?.message?.includes(s);
    const db = new PgClient({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
    await db.connect();
    try {
      // ── A1 一覧 select: manager は他店（A2）を返さない・owner は全店 ──
      const { data: rcA2, error: eA2 } = await owner.rpc("payroll_run_create", { p_store_id: storeA2Id, p_period: B5_PERIODS[0] });
      const runA2 = ((rcA2 ?? [])[0] as { id: string } | undefined)?.id as string;
      const cM = await mkCast("NOX-VERIFY-payMark", true);
      const { error: ePs } = await admin.from("payslips").insert({ org_id: orgAId, store_id: storeA2Id, run_id: runA2, cast_id: cM, period: B5_PERIODS[0], breakdown_json: { pay: { gross: 0 }, extras: [] }, net: 0 });
      const { error: ePr } = await admin.from("payment_records").insert({ org_id: orgAId, store_id: storeA2Id, run_id: runA2, cast_id: cM, paid_amount: 1, paid_at: "2031-04-25", idem_key: randomUUID(), created_by: actorId });
      check("B5 A1 準備: A2 店の run（owner run_create）＋payslip 1＋payment_record 1（admin）", !eA2 && !!runA2 && !ePs && !ePr, eA2?.message ?? ePs?.message ?? ePr?.message);
      const mR = await manager.from("payroll_runs").select("id").in("id", [runA2]);
      const mP = await manager.from("payslips").select("id").eq("run_id", runA2);
      const mM = await manager.from("payment_records").select("id").eq("run_id", runA2);
      check("B5 A1 ★manager は他店（A2）の payroll_runs／payslips／payment_records を返さない（RLS）",
        (mR.data ?? []).length === 0 && (mP.data ?? []).length === 0 && (mM.data ?? []).length === 0, JSON.stringify([mR.data?.length, mP.data?.length, mM.data?.length]));
      const mAll = await manager.from("payroll_runs").select("store_id");
      check("B5 A1 manager の payroll_runs 一覧は自店のみ（store_id 全件＝A1）", (mAll.data ?? []).length > 0 && (mAll.data ?? []).every((r) => r.store_id === storeA1Id), JSON.stringify(mAll.data?.length));
      const oR = await owner.from("payroll_runs").select("id").in("id", [runA2]);
      const oP = await owner.from("payslips").select("id").eq("run_id", runA2);
      const oM = await owner.from("payment_records").select("id").eq("run_id", runA2);
      check("B5 A1 ★owner は全店＝A2 の run／payslip／payment_record を読める", (oR.data ?? []).length === 1 && (oP.data ?? []).length === 1 && (oM.data ?? []).length === 1, JSON.stringify([oR.data?.length, oP.data?.length, oM.data?.length]));

      // ── A2 解除導線は run 単位（静的・否定確認）──
      const { rows: fn } = await db.query(`select proname, pg_get_function_identity_arguments(oid) as args, pronargs from pg_proc where pronamespace='public'::regnamespace and proname like 'payroll%' order by proname`);
      // ★2026-09-15: 許可列挙（裁定258 の payroll_adjustment_* は run×cast の入力 RPC＝本 assert の対象外。除外リストではなく 3 本に固定する）
      const RUN_RPCS = ["payroll_finalize", "payroll_reopen", "payroll_mark_paid"];
      const runRpcs = fn.filter((r) => RUN_RPCS.includes(String(r.proname)));
      check("B5 A2 ★確定・解除・支払済み化の 3 RPC が live に実在（payroll_finalize／payroll_reopen／payroll_mark_paid）", runRpcs.map((r) => String(r.proname)).sort().join(",") === [...RUN_RPCS].sort().join(","), fn.map((r) => r.proname).join(","));
      const castArg = runRpcs.filter((r) => /p_cast/.test(String(r.args)));
      check("B5 A2 ★確定・解除・支払済み化の 3 RPC は run 単位（cast 引数を取らない）", runRpcs.length === 3 && castArg.length === 0, JSON.stringify(castArg));
      const reopenSig = fn.find((r) => r.proname === "payroll_reopen");
      check("B5 A2 payroll_reopen は run 単位（p_run_id）・5 引数（p_reason）", reopenSig?.args === "p_org_id uuid, p_actor uuid, p_run_id uuid, p_idem_key uuid, p_reason text", String(reopenSig?.args));
      const routes = readdirSync("app/api/payroll");
      check("B5 A2 route 一覧に cast 単位の解除が無い（reopen／mark-paid は run＝store×period）", !routes.some((d) => /cast/i.test(d)) && routes.includes("reopen") && routes.includes("mark-paid"), routes.join(","));

      // ── A3 mark_paid（裁定 B5-6／B5-7）──
      const { data: rcM, error: eRcM } = await manager.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: B5_PERIODS[1] });
      const runM = ((rcM ?? [])[0] as { id: string } | undefined)?.id as string;
      const eDraft = (await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: randomUUID() })).error;
      check("B5 A3 draft の mark_paid は 'not finalized'", !eRcM && has(eDraft, "not finalized"), eRcM?.message ?? eDraft?.message ?? "通ってしまった");
      const psM = [{ cast_id: cM, net: 1000, breakdown: { pay: { net: 1000 }, extras: [] }, ar_deducted: [], ar_carried: [], adv_deducted: [], adv_carried: [], okuri_deducted: [] }];
      const { error: eFinM } = await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: randomUUID(), p_payslips: psM });
      const K = randomUUID();
      const { data: r1, error: e1 } = await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: K });
      const row1 = (await admin.from("payroll_runs").select("status, paid_at, paid_idem_key").eq("id", runM).single()).data as { status: string; paid_at: string | null; paid_idem_key: string | null };
      check("B5 A3 ★finalized→paid（'paid'・paid_at・paid_idem_key=K）", !eFinM && !e1 && r1 === "paid" && row1.status === "paid" && !!row1.paid_at && row1.paid_idem_key === K, eFinM?.message ?? e1?.message ?? JSON.stringify(row1));
      const { data: r2, error: e2 } = await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: K });
      const row2 = (await admin.from("payroll_runs").select("paid_at").eq("id", runM).single()).data as { paid_at: string | null };
      check("B5 A3 ★同一 idem の再送は冪等（'paid'・paid_at 不変）", !e2 && r2 === "paid" && row2.paid_at === row1.paid_at, e2?.message ?? JSON.stringify([row1.paid_at, row2.paid_at]));
      const e3 = (await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: randomUUID() })).error;
      check("B5 A3 paid で別 idem は 'not finalized'（paid→paid は不可＝RPC 文言）", has(e3, "not finalized"), e3?.message ?? "通ってしまった");
      const eAddDraft = (await owner.rpc("payment_record_add", { p_run_id: runA2, p_cast_id: cM, p_amount: 1, p_paid_at: "2031-04-25", p_method: "cash", p_note: null, p_idem_key: randomUUID() })).error;
      check("B5 A3 payment_records の既存判定＝payment_record_add は draft を 'run not finalized' で拒否", has(eAddDraft, "run not finalized"), eAddDraft?.message ?? "通ってしまった");
      const { error: eAddPaid } = await manager.rpc("payment_record_add", { p_run_id: runM, p_cast_id: cM, p_amount: 500, p_paid_at: "2031-05-25", p_method: "cash", p_note: null, p_idem_key: randomUUID() });
      check("B5 A3 paid の run にも payment_record_add は受理（finalized／paid・Σ≤net）＝mark_paid は支払記録の有無を見ない", !eAddPaid, eAddPaid?.message);
      const mp = fn.find((r) => r.proname === "payroll_mark_paid");
      check("B5 A3 payroll_mark_paid は 4 引数＝p_reason 不要（解除型と違い理由なし）", mp?.pronargs === 4 && !/p_reason/.test(String(mp?.args)), String(mp?.args));
      const eReP = (await admin.rpc("payroll_reopen", { p_org_id: orgAId, p_actor: actorId, p_run_id: runM, p_idem_key: randomUUID(), p_reason: "NOX-VERIFY b5" })).error;
      check("B5 A3 paid の run は payroll_reopen が 'run paid'（flag off でも先に paid 判定…ではなく feature_disabled が先）", has(eReP, "run paid") || has(eReP, "feature_disabled"), eReP?.message ?? "通ってしまった");

      // ── A4 decideReopenAccess（裁定 B5-5・純関数 suite と二重）──
      check("B5 A4 ★decideReopenAccess: staff は can_reopen=true 自店でも forbidden・owner ok・manager 自店 ok／他店 forbidden",
        decideReopenAccess("staff", true, storeA1Id, storeA1Id) === "forbidden" && decideReopenAccess("owner", false, null, storeA1Id) === "ok"
          && decideReopenAccess("manager", false, storeA1Id, storeA1Id) === "ok" && decideReopenAccess("manager", false, storeA2Id, storeA1Id) === "forbidden");

      // ── A5 golden 再確認＝本 suite のゴールデン assertion（champCnt=2／per_head 3000／pooled 334/333/333／F2f 300000）に赤なし ──
      check("B5 A5 golden 再確認: 本 suite のゴールデン assertion に赤なし（数値は再計算せず既存 assertion の結果を再掲）", !fails.some((f) => f.includes("ゴールデン")), fails.filter((f) => f.includes("ゴールデン")).join(" / "));
    } finally {
      await db.end();
    }
  }

  // ── ★mig0154（裁定294-8／295-6）: payslips.calc_period_start／end＝埋め戻し欠損 0・payroll_finalize が p_payslips の同名キーを写す・run 期間外／逆転は 'bad calc period'（pg tx → ROLLBACK）──
  //   逆テスト 1 本（手動・1 回）: 段0154-2 の期待 "2098-09-10" を "2098-09-11" に書き換える→赤・戻して緑。
  {
    const pg = new PgClient({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
    await pg.connect();
    const t = pgTx(pg);
    try {
      const nul = await t.one<{ n: number; nul: number; inv: number }>(`select count(*)::int n, (count(*) filter (where ps.calc_period_start is null or ps.calc_period_end is null))::int nul, (count(*) filter (where ps.calc_period_end < ps.calc_period_start))::int inv from public.payslips ps join public.stores s on s.id = ps.store_id where s.name not like 'NOX-VERIFY-%'`); // 本 suite が admin で直 insert する fixture 行（finalize を通らない＝calc_period null）は除く
      check("段0154-1 ★payslips.calc_period_* の欠損 0・逆転 0（verify fixture 店を除く実店舗行＝既存行は run の period で埋め戻し済み・以後の finalize は必ず書く）", nul.nul === 0 && nul.inv === 0, JSON.stringify(nul));
      const st = await t.storeA1();
      const owner = await t.uidOf("ownerA"), castA = await t.uidOf("castA1a"), castB = await t.uidOf("castA1b");
      const castAId = await t.castOf(st.id, castA.id), castBId = await t.castOf(st.id, castB.id);
      await pg.query("begin");
      try {
        const run9 = (await t.one<{ id: string }>(`insert into public.payroll_runs (org_id, store_id, period, status, period_start, period_end, created_by) values ($1,$2,'2098-09','draft','2000-01-01','2000-01-01',$3) returning id`, [st.org_id, st.id, owner.id])).id;
        const psIn = (a: string | null, b: string | null) => JSON.stringify([{ cast_id: castAId, net: 1, breakdown: { pay: { gross: 1 }, extras: [] }, ...(a ? { calc_period_start: a } : {}), ...(b ? { calc_period_end: b } : {}) }, { cast_id: castBId, net: 2, breakdown: { pay: { gross: 2 }, extras: [] } }]);
        const f = [
          await t.call(`select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n`, [st.org_id, owner.id, run9, psIn("2098-08-31", null)]),
          await t.call(`select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n`, [st.org_id, owner.id, run9, psIn("2098-09-20", "2098-09-10")]),
          await t.call(`select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n`, [st.org_id, owner.id, run9, psIn(null, "2098-10-01")]),
        ].map(t.errOf);
        check("段0154-1b ★run 期間外（8/31）／逆転／期末超え（10/1）は 'bad calc period'", f.every((m) => m === "bad calc period"), f.join(" / "));
        const f4 = await t.call(`select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n`, [st.org_id, owner.id, run9, psIn("2098-09-10", null)]);
        const fr = await t.q<{ cast_id: string; s: string; e: string }>(`select cast_id, calc_period_start::text s, calc_period_end::text e from public.payslips where run_id=$1 order by net`, [run9]);
        check("段0154-2 ★finalize 2 名: A1a＝calc 9/10〜9/30（同名キーを写す・end 欠損は run の期末）・A1b＝9/1〜9/30（欠損は run の期間）・run finalized", f4.ok && fr[0]?.cast_id === castAId && fr[0]?.s === "2098-09-10" && fr[0]?.e === "2098-09-30" && fr[1]?.s === "2098-09-01" && fr[1]?.e === "2098-09-30" && (await t.one<{ status: string }>(`select status from public.payroll_runs where id=$1`, [run9])).status === "finalized", `${t.errOf(f4)} ${JSON.stringify(fr)}`);
      } finally {
        await pg.query("rollback");
      }
      check("段0154-3 ROLLBACK 後: 2098-09 run が残らない", (await t.one<{ n: number }>(`select count(*)::int n from public.payroll_runs where store_id=$1 and period='2098-09'`, [st.id])).n === 0);
    } finally {
      await pg.end().catch(() => undefined);
    }
  }

  // ── ★起票255（決め ウ・Agoora 2026-11-30）: payroll_finalize の柵 'work before joined'＝入店日が期の初日より後の人に、その期の中・入店日より前の営業日の in の打刻があれば断る（pg tx → ROLLBACK・2098-09）──
  //   入店日の当日の打刻・期の初日より前の打刻・入店日が期の初日の人は断らない。入店日が期の末日より後でも、期の中の打刻があれば断る（計算期間のキーを送らない形）。
  //   逆テスト 1 本（手動・1 回）: 段255-1 の打刻を 2098-09-10 21:00（入店日の当日）に書き換える→赤・戻して緑。
  {
    const pg = new PgClient({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
    await pg.connect();
    const t = pgTx(pg);
    try {
      const st = await t.storeA1();
      const owner = await t.uidOf("ownerA"), castA = await t.uidOf("castA1a"), castB = await t.uidOf("castA1b");
      const castAId = await t.castOf(st.id, castA.id), castBId = await t.castOf(st.id, castB.id);
      await pg.query("begin");
      try {
        const run9 = (await t.one<{ id: string }>(`insert into public.payroll_runs (org_id, store_id, period, status, period_start, period_end, created_by) values ($1,$2,'2098-09','draft','2000-01-01','2000-01-01',$3) returning id`, [st.org_id, st.id, owner.id])).id;
        const psIn = (a: string | null) => JSON.stringify([{ cast_id: castAId, net: 1, breakdown: { pay: { gross: 1 }, extras: [] }, ...(a ? { calc_period_start: a } : {}) }, { cast_id: castBId, net: 2, breakdown: { pay: { gross: 2 }, extras: [] } }]);
        const fin = (a: string | null) => t.call(`select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n`, [st.org_id, owner.id, run9, psIn(a)]);
        const setJoined = (d: string) => pg.query(`update public.casts set joined_on = $1::date where id = $2`, [d, castAId]);
        const punchIn = async (jst: string) => (await t.one<{ id: string }>(`insert into public.punches (org_id, store_id, cast_id, punched_at, type, source) values ($1,$2,$3,$4::timestamptz,'in','manager') returning id`, [st.org_id, st.id, castAId, jst])).id;
        const dropPunch = (id: string) => pg.query(`delete from public.punches where id = $1`, [id]);
        await setJoined("2098-09-10");
        const p1 = await punchIn("2098-09-05T21:00:00+09:00");
        const f1 = await fin("2098-09-10");
        check("段255-1 ★入店日 9/10・9/5 に in の打刻＝'work before joined'（計算期間のキーは期の中＝'bad calc period' には当たらない）", t.errOf(f1) === "work before joined", t.errOf(f1));
        await dropPunch(p1);
        const p2 = await punchIn("2098-09-10T21:00:00+09:00"), p3 = await punchIn("2098-08-31T21:00:00+09:00");
        const f2 = await fin("2098-09-10");
        check("段255-2 ★入店日の当日（9/10）と期の前（8/31）の打刻だけ＝断らない（確定できる）", f2.ok, t.errOf(f2));
        await dropPunch(p2); await dropPunch(p3);
        await pg.query(`update public.payroll_runs set status = 'draft', finalize_idem_key = null, period_start = '2000-01-01', period_end = '2000-01-01' where id = $1`, [run9]);
        await setJoined("2098-09-01");
        const p4 = await punchIn("2098-09-01T21:00:00+09:00");
        const f3 = await fin(null);
        check("段255-3 ★入店日が期の初日（9/1）＝当たらない（その日の打刻があっても断らない）", f3.ok, t.errOf(f3));
        await dropPunch(p4);
        await pg.query(`update public.payroll_runs set status = 'draft', finalize_idem_key = null, period_start = '2000-01-01', period_end = '2000-01-01' where id = $1`, [run9]);
        await setJoined("2098-10-05");
        const p5 = await punchIn("2098-09-05T21:00:00+09:00");
        const f4 = await fin(null);
        check("段255-4 ★入店日が期の末日より後（10/5）・9/5 に打刻・計算期間のキーなし＝'work before joined'", t.errOf(f4) === "work before joined", t.errOf(f4));
        await dropPunch(p5);
      } finally {
        await pg.query("rollback");
      }
      check("段255-5 ROLLBACK 後: 2098-09 run が残らない", (await t.one<{ n: number }>(`select count(*)::int n from public.payroll_runs where store_id=$1 and period='2098-09'`, [st.id])).n === 0);
    } finally {
      await pg.end().catch(() => undefined);
    }
  }

  // ── ★0156（裁定309-6／309-8・便 V-9）: collect 結線＝daily_pays（日払い済み行＋源泉差引）と payroll_run_deduction_overrides（控除 ON/OFF・金額上書き）──
  //   fixture は自前で消す（deductions 名＝NOX-VERIFY-0156-*・daily_pays idem・override 行）。run は A1×P の既存行（無ければ draft を admin で挿入）。
  {
    const DED_NAME = "NOX-VERIFY-0156-固定控除";
    const { data: runP } = await admin.from("payroll_runs").select("id").eq("store_id", storeA1Id).eq("period", P).maybeSingle();
    let runIdP = runP?.id as string | undefined;
    if (!runIdP) {
      const { data: ins } = await admin.from("payroll_runs").insert({ org_id: orgAId, store_id: storeA1Id, period: P, status: "draft", created_by: actorId }).select("id").single();
      runIdP = ins!.id as string;
    }
    const rowOf = async () => (await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true })).rows.find((r) => r.castId === p1)!;
    const r0 = await rowOf();
    check("段0156-0 前提: p1 行あり・日払い 0 件・上書き 0 件", !!r0 && r0.dailyN === 0 && r0.deductionOverridesApplied.length === 0, JSON.stringify({ n: r0?.dailyN, ov: r0?.deductionOverridesApplied?.length }));
    const { data: ded, error: eD } = await admin.from("deductions").insert({ org_id: orgAId, store_id: storeA1Id, name: DED_NAME, amount: 3000, per: "month", is_active: true }).select("id").single();
    if (eD) throw new Error(`deductions insert: ${eD.message}`);
    const dedId = ded!.id as string;
    const r1 = await rowOf();
    check("段0156-1 固定控除 month 3000 を足すと fixedDed が +3000", r1.pay.fixedDed === r0.pay.fixedDed + 3000, `${r0.pay.fixedDed}→${r1.pay.fixedDed}`);
    // 日払い 1 行（gross 10000・源泉 510＝floor((10000−5000)×0.1021)＝daily_pay_issue と同値・委託）＋上書き enabled=false
    const dpIdem = randomUUID();
    const { error: eDP } = await admin.from("daily_pays").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: p1, biz_date: "2026-09-10", gross: 10000, withholding: 510, withholding_category: "委託", net: 9490, paid_by: actorId, idem_key: dpIdem });
    if (eDP) throw new Error(`daily_pays insert: ${eDP.message}`);
    const { error: eOV } = await admin.from("payroll_run_deduction_overrides").insert({ org_id: orgAId, store_id: storeA1Id, run_id: runIdP, cast_id: p1, deduction_id: dedId, enabled: false, amount_override: null, set_by: actorId });
    if (eOV) throw new Error(`overrides insert: ${eOV.message}`);
    const d2 = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
    const r2 = d2.rows.find((r) => r.castId === p1)!;
    check("段0156-2 日払い済み: dailyPaidGross=10000・dailyWithheld=510・dailyN=1（pay にも同値）", r2.dailyPaidGross === 10000 && r2.dailyWithheld === 510 && r2.dailyN === 1 && r2.pay.dailyPaidGross === 10000 && r2.pay.dailyWithheld === 510, JSON.stringify({ g: r2.dailyPaidGross, w: r2.dailyWithheld, n: r2.dailyN, pg: r2.pay.dailyPaidGross }));
    // ★0172（裁定349・便 P172）: settlement（kind 既定）は期間精算から除外＝課税ベース（gross−adjBefore）から 10000 を引いて源泉を計算・既徴収 510 は相殺しない（dailyWithholdingShort は常に 0・warn なし）
    const pdOf = (r: typeof r1): number => [...Array(32).keys()].slice(1).find((pd) => withholdingOf(Math.max(0, r.pay.gross - r.pay.adjBefore), pd, "委託") === r.pay.withholding) ?? 31;
    const pd1 = pdOf(r1);
    check("段0156-3 源泉＝課税ベースから日次精算 10000 を除外（withholdingOf(gross−adjBefore−10000, periodDays)）・既徴収の相殺なし・dailySettlementGross 10000（0172）", r2.pay.withholding === withholdingOf(Math.max(0, r2.pay.gross - r2.pay.adjBefore - 10000), pd1, "委託") && r2.pay.dailySettlementGross === 10000 && (r2.pay.dailyAdvanceGross ?? 0) === 0 && r2.dailySettlementGross === 10000 && r2.dailyAdvanceGross === 0, JSON.stringify({ pd1, w1: r1.pay.withholding, w2: r2.pay.withholding, g: r2.pay.gross }));
    check("段0156-4 既徴収の超過 warn は出ない（0172＝日次精算は期間精算から除外＝dailyWithholdingShort 0）", !d2.warnings.some((w) => w.castId === p1 && w.kind === "daily_withholding_exceeds") && (r2.pay.dailyWithholdingShort ?? 0) === 0);
    check("段0156-5 控除 OFF の上書き: fixedDed が元（控除なし）に戻る・applied に enabled=false が載る", r2.pay.fixedDed === r0.pay.fixedDed && r2.deductionOverridesApplied.some((o) => o.deductionId === dedId && o.enabled === false), JSON.stringify({ fd: r2.pay.fixedDed, ov: r2.deductionOverridesApplied }));
    check("段0156-6 net 恒等: net = 元 net − 日払い 10000 ＋ 源泉の差引分 ＋ 控除 OFF の 3000", r2.net === r1.net - 10000 + (r1.pay.withholding - r2.pay.withholding) + 3000, `${r1.net}→${r2.net}`);
    // 金額上書き 1000（enabled=true）
    await admin.from("payroll_run_deduction_overrides").update({ enabled: true, amount_override: 1000 }).eq("run_id", runIdP).eq("cast_id", p1).eq("deduction_id", dedId);
    const r3 = await rowOf();
    check("段0156-7 金額上書き 1000: fixedDed = 元 + 1000・applied に amountOverride=1000", r3.pay.fixedDed === r0.pay.fixedDed + 1000 && r3.deductionOverridesApplied.some((o) => o.deductionId === dedId && o.enabled && o.amountOverride === 1000), JSON.stringify({ fd: r3.pay.fixedDed, ov: r3.deductionOverridesApplied }));
    // ★0172（裁定349・便 P172）: kind='advance'（前払・控除なし）は課税ベースを変えず支給後控除だけ（dailyAdvanceGross）
    const advIdem = randomUUID();
    { const { error: eA } = await admin.from("daily_pays").insert({ org_id: orgAId, store_id: storeA1Id, cast_id: p1, biz_date: `${P}-12`, gross: 4000, withholding: 0, withholding_category: "委託", net: 4000, paid_by: actorId, idem_key: advIdem, kind: "advance" }); if (eA) throw new Error(`daily_pays insert（advance）: ${eA.message}`); }
    const rA = await rowOf();
    check("段0172-1 前払 4000（kind advance）: dailyAdvanceGross 4000・dailySettlementGross 10000 のまま・源泉は不変・net −4000・dailyPaidGross 14000", rA.dailyAdvanceGross === 4000 && rA.pay.dailyAdvanceGross === 4000 && rA.dailySettlementGross === 10000 && rA.pay.withholding === r3.pay.withholding && rA.net === r3.net - 4000 && rA.dailyPaidGross === 14000, JSON.stringify({ a: rA.dailyAdvanceGross, s: rA.dailySettlementGross, w: [r3.pay.withholding, rA.pay.withholding], n: [r3.net, rA.net] }));
    await admin.from("daily_pays").delete().eq("idem_key", advIdem);
    // ★0158（裁定312・便 AA-3 (4)）: 属する期＝settle_period（null＝営業日の月）。営業日が P 内でも settle_period＝翌月の行は P に載らない／営業日が前月でも settle_period＝P の行は P に載る
    const nextP = ((): string => { const [y, m] = P.split("-").map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; })();
    const prevDay = ((): string => { const [y, m] = P.split("-").map(Number); return new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10); })();
    const spOut = randomUUID(), spIn = randomUUID();
    const { error: eSP } = await admin.from("daily_pays").insert([
      { org_id: orgAId, store_id: storeA1Id, cast_id: p1, biz_date: `${P}-11`, gross: 7000, withholding: 204, withholding_category: "委託", net: 6796, paid_by: actorId, idem_key: spOut, settle_period: nextP },
      { org_id: orgAId, store_id: storeA1Id, cast_id: p1, biz_date: prevDay, gross: 6000, withholding: 102, withholding_category: "委託", net: 5898, paid_by: actorId, idem_key: spIn, settle_period: P },
    ]);
    if (eSP) throw new Error(`daily_pays insert（settle_period）: ${eSP.message}`);
    const r5 = await rowOf();
    check("段0158-c1 日払いの属する期＝settle_period（null＝営業日の月）: P の run は null の 10000＋前月営業日・settle_period=P の 6000＝16000／源泉 612／3 件ではなく 2 件（営業日が P 内・settle_period=翌月の 7000 は載らない）", r5.dailyPaidGross === 16000 && r5.dailyWithheld === 612 && r5.dailyN === 2, JSON.stringify({ g: r5.dailyPaidGross, w: r5.dailyWithheld, n: r5.dailyN, nextP, prevDay }));
    const rNext = (await computePayrollDraft(admin, manager, storeA1Id, nextP, { previewDefaults: true })).rows.find((r) => r.castId === p1);
    check("段0158-c2 繰り下げ先（翌月）の計算には settle_period=翌月の 7000 が載る（行が無い月は対象外＝行があるときだけ照合）", !rNext || (rNext.dailyPaidGross === 7000 && rNext.dailyWithheld === 204 && rNext.dailyN === 1), JSON.stringify({ has: !!rNext, g: rNext?.dailyPaidGross, n: rNext?.dailyN }));
    await admin.from("daily_pays").delete().in("idem_key", [spOut, spIn]);
    // 自前で消す → 元に戻る
    await admin.from("payroll_run_deduction_overrides").delete().eq("run_id", runIdP).eq("deduction_id", dedId);
    await admin.from("daily_pays").delete().eq("idem_key", dpIdem);
    await admin.from("deductions").delete().eq("id", dedId);
    const r4 = await rowOf();
    // ★裁定324（便 L-2-4）: 店設定 pay_time_basis='shift' で draft に payTimeBasis／shortfall が載り、'punch'（未設定）に戻すとキーが消え net が同値
    {
      const { data: st0 } = await admin.from("stores").select("settings_json").eq("id", storeA1Id).single();
      const sj0 = (st0?.settings_json ?? {}) as Record<string, unknown>;
      const dPunch0 = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
      await admin.from("stores").update({ settings_json: { ...sj0, pay_time_basis: "shift" } }).eq("id", storeA1Id);
      const dShift = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
      await admin.from("stores").update({ settings_json: { ...sj0, pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: "2099-01-01" } }).eq("id", storeA1Id);
      const dNext = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
      await admin.from("stores").update({ settings_json: sj0 }).eq("id", storeA1Id);
      const dPunch1 = await computePayrollDraft(admin, manager, storeA1Id, P, { previewDefaults: true });
      const sfRows = (dShift.shortfall ?? []).flatMap((c) => c.rows);
      check("段0159-c1 pay_time_basis='shift': draft.payTimeBasis='shift'・shortfall は cast ごとの配列（行は {biz_date, target_shift_id, amount>0, basis, reason}）・'punch'／next_from 未到来はキーなし", dShift.payTimeBasis === "shift" && Array.isArray(dShift.shortfall)
        && sfRows.every((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.biz_date) && r.target_shift_id && r.amount > 0 && r.basis.length > 0 && r.reason.startsWith("不就労控除") || r.reason.startsWith("報酬調整"))
        && dPunch0.payTimeBasis === undefined && dPunch0.shortfall === undefined && dNext.payTimeBasis === undefined, JSON.stringify({ b: dShift.payTimeBasis, n: sfRows.length, sample: sfRows[0] }));
      check("段0159-c2 'punch' に戻すと net が同値（settings を戻した後＝golden 不変・'shift' は時給部分が確定シフト時間ベース＝rows の数は同じ）", JSON.stringify(dPunch1.rows.map((r) => [r.castId, r.net])) === JSON.stringify(dPunch0.rows.map((r) => [r.castId, r.net])) && dShift.rows.length === dPunch0.rows.length, JSON.stringify({ n0: dPunch0.rows.length, n1: dPunch1.rows.length }));
      // ★便 P-4（0159 適用済み）: route と同じ p_rows を payroll_shortfall_sync に渡す＝run の shortfall 行が draft.shortfall と一致・空の p_rows で 0 行（冪等 delete）。manager の JWT＝preview と同じ経路
      {
        const { shortfallSyncRowsOf } = await import("../lib/nox/payroll/shortfall-sync");
        const pRows = shortfallSyncRowsOf(dShift.shortfall ?? []);
        const { data: runSt } = await admin.from("payroll_runs").select("status").eq("id", runIdP).single(); // 先行段で finalized になっていることがある＝一時的に draft へ（終わりに戻す）
        await admin.from("payroll_runs").update({ status: "draft" }).eq("id", runIdP);
        const { data: n1, error: e1 } = await manager.rpc("payroll_shortfall_sync", { p_run_id: runIdP, p_rows: pRows });
        const { data: sfRows1 } = await admin.from("payroll_adjustments").select("cast_id, biz_date, amount, target_shift_id, basis, source").eq("run_id", runIdP).eq("source", "shortfall").order("biz_date");
        const { data: n2, error: e2 } = await manager.rpc("payroll_shortfall_sync", { p_run_id: runIdP, p_rows: [] });
        const { count: sfLeft } = await admin.from("payroll_adjustments").select("id", { count: "exact", head: true }).eq("run_id", runIdP).eq("source", "shortfall");
        await admin.from("payroll_runs").update({ status: (runSt?.status as string) ?? "draft" }).eq("id", runIdP);
        const expectN = pRows.filter((r) => r.amount > 0).length;
        check("段0159-c3 ★RPC あり: payroll_shortfall_sync(run, draft.shortfall の p_rows)＝戻り＝amount>0 の行数・run の shortfall 行が同じ集合（cast×biz_date×amount）・空の p_rows で全削除（戻り＝削除数・残 0）",
          !e1 && Number(n1) === expectN && (sfRows1 ?? []).length === expectN && (sfRows1 ?? []).every((r) => pRows.some((p) => p.cast_id === r.cast_id && p.biz_date === r.biz_date && p.amount === r.amount && p.target_shift_id === r.target_shift_id)) && !e2 && Number(n2) === expectN && (sfLeft ?? 0) === 0,
          JSON.stringify({ e1: e1?.message, n1, expectN, rows: (sfRows1 ?? []).length, e2: e2?.message, n2, sfLeft }));
      }
    }
    check("段0156-8 fixture 撤去後は元に戻る（fixedDed・withholding・net・dailyN=0・上書き 0）", r4.pay.fixedDed === r0.pay.fixedDed && r4.pay.withholding === r0.pay.withholding && r4.net === r0.net && r4.dailyN === 0 && r4.deductionOverridesApplied.length === 0, JSON.stringify({ fd: [r0.pay.fixedDed, r4.pay.fixedDed], wh: [r0.pay.withholding, r4.pay.withholding], net: [r0.net, r4.net] }));
  }

  await teardown();

  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-payroll ALL PASS (${pass} assertions)`);
}

main().catch(async (e) => {
  console.error("✗ 異常終了", e);
  // ★起票#35: 異常終了でも fixture を残さない。残すと次 run の anon-guard 段35 を汚染する。
  //   teardown 自体が失敗しても異常終了の事実は握り潰さない（必ず exit 1）。
  if (teardownRef) {
    try {
      await teardownRef();
      console.error("  → 異常終了後の teardown 完了（fixture 残置なし）");
    } catch (e2) {
      console.error("  → 異常終了後の teardown も失敗（残置の可能性あり）", e2);
    }
  }
  process.exit(1);
});
