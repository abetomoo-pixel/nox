/*
 * verify:nox-rls — 実ユーザーでサインインして RLS を実測（BANZEN verify-rls の構造を翻訳）。
 *   npm run verify:nox-rls（事前に seed:f0）
 *
 * 観点（認可設計 §6 の F0 分）:
 *  - 店スコープ: 他店 0行・owner は org 全店。
 *  - cast プライバシー パターン1土台: cast は casts で自分の行のみ。
 *  - memberships: owner=org 全店分 / manager=自店分 / cast=0行。
 *  - users: manager=自店 membership 保持者のみ / cast=自分のみ。
 *  - audit_logs: owner のみ（manager/cast 0行）＝認可設計 §1.2。
 *  - 書込遮断: authenticated の insert/update/delete が permission denied（0003 grant 面）。
 *  - ヘルパー正常系: auth_role/auth_cast_id が期待値。
 *
 * F1a 追加（mig0005）:
 *  - RPC 実行＋audit assert 3本: set_product 新規=before_json null／set_seat 更新=before_json 非null／
 *    product_stock_add=target が stock_logs:<id>（audit_log_write 内部 perform 経路の実機検証）。
 *  - unit4 異常系4ケース（キー欠落・文字列・負数・小数）が 'bad unit4' で拒否。
 *  - cast 可視性: products=パターン3（cast も見える）／seats・stock_logs・bottle_keeps=パターン2（cast 0行）。
 *  - 退職回帰（方式A・capture-and-restore）: アクティブ membership の id 集合をキャプチャ→全行 false→
 *    orgs/users/stores/products 0行→キャプチャ集合のみ復元→再可視。
 *    部分ユニーク（1ユーザー1アクティブ）と干渉せず、F4 の複数 membership 時代でも壊れない書き方。
 *  - seat 蓄積対策: 末尾で旧 run の「卓1/卓1改」を参照ゼロ限定で service 削除（seats は3行で定常・累積しない）。
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "node:crypto";
import { decryptMynumber, encryptMynumber, mynumberMaskedOf } from "../lib/nox/mynumber/cipher"; // ★0201f
import {
  ORG_A, ORG_B, STORE_A1, STORE_A2, STORE_B1, FIXTURE_USERS, FIXTURE_CUSTOMERS, loadEnvOrExit,
  type FixtureUserKey, endedRuns, punchInForVerify, fenceVerifyStoresOrThrow, verifyOrgIdsOrThrow } from "./fixtures-f0"; // ★起票88: 確定の直前に run を「終了済み」にする（0158 ★3 の確定ガード）
import { allocateQty, productBackOf, type Product, type NomType } from "../lib/nox/pay";
import { addDays, bizDateOf } from "../lib/nox/biz-date";
import { groupDue } from "../lib/nox/check-calc";
import { allocDue, allocCastSales, type AllocCheck } from "../lib/nox/sales-alloc";
import { buildMatchInput, type PunchRow, type ShiftRow, type AttendanceRow } from "../lib/nox/punch-io";
import { matchPunches } from "../lib/nox/punch-match";
import { loadCastSimData, loadStoreSimData } from "../lib/nox/payroll/sim-data";

const env = loadEnvOrExit([
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY", // 退職回帰の capture-and-restore 専用（service キー）
  "SEED_PASSWORD",
]);

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
function sameSet(actual: string[], expected: string[]): boolean {
  const a = [...actual].sort();
  const b = [...expected].sort();
  return JSON.stringify(a) === JSON.stringify(b);
}

// ── 純増① 在庫台帳 v1（mig0061）: fixture 由来の stock_logs 掃除（append-only 肥大対策）──────────
// check_lines の INSERT/DELETE トリガと checks→void トリガが 'sale'/'sale_remove'/'void_recredit' を積む。
// ★stock_logs に check_id 列は無いため「verify 店スコープ × トリガ3 reason」で絞る
//   （手動入出庫 reason='入荷' 等は保護・seed は stock_logs を作らない）。
// 現行 assert は行数非依存（castA1a 0行は RLS 由来・他は id 絞り）＝本掃除は肥大対策であって assert 保護ではない。
const STOCK_TRIG_REASONS = ["sale", "sale_remove", "void_recredit"];
let stockWipeStoreIds: string[] | null = null;
async function wipeStockTrig(admin: SupabaseClient): Promise<void> {
  if (!stockWipeStoreIds) {
    const { data } = await admin.from("stores").select("id").in("name", [STORE_A1, STORE_A2, STORE_B1]);
    stockWipeStoreIds = (data ?? []).map((r) => r.id as string);
  }
  if (!stockWipeStoreIds.length) return;
  await admin.from("stock_logs").delete().in("store_id", stockWipeStoreIds).in("reason", STOCK_TRIG_REASONS);
}

// セッションをユーザーごとにキャッシュ＝1 run 1認証（Supabase auth のレート制限回避）。
// 各セクションの signOut() は衛生目的でしか呼ばれず、共有セッションを殺すとキャッシュが無効化して
// 再認証→レート制限→process.exit で退職回帰テストの finally が飛び membership が壊れる事故の温床
// （2026-07-06 に発生）。そこで signOut を no-op 化してキャッシュを生かす。RLS は毎クエリで
// auth_org_id() 等を live 評価するため、キャッシュしても退職回帰（membership flip→0行）は正しく動く。
const sessionCache = new Map<FixtureUserKey, SupabaseClient>();
async function signIn(key: FixtureUserKey): Promise<SupabaseClient> {
  const cached = sessionCache.get(key);
  if (cached) return cached;
  const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await c.auth.signInWithPassword({
    email: FIXTURE_USERS[key].email,
    password: env.SEED_PASSWORD,
  });
  if (error) {
    console.error(`✗ ${key} サインイン失敗（seed:f0 実行済みか確認）: ${error.message}`);
    process.exit(1);
  }
  // 共有セッションを保つ（signOut を無害化）＝以後 signIn(key) はキャッシュを返す
  c.auth.signOut = (async () => ({ error: null })) as typeof c.auth.signOut;
  sessionCache.set(key, c);
  return c;
}

async function names(c: SupabaseClient, table: string, col = "name"): Promise<string[]> {
  const { data, error } = await c.from(table).select(col);
  if (error) {
    fails.push(`${table} select がエラー: ${error.message}`);
    return [];
  }
  return (data as unknown as Array<Record<string, string>>).map((r) => r[col]);
}

async function main() {
  await fenceVerifyStoresOrThrow(env, "verify:nox-rls"); // ★門 14（相談役 12/13 18:25）: 書く前の柵（書く先の店が NOX-VERIFY- の会社か・読むだけ）
  // ── ownerA: org A 全店・org B 不可視・audit 閲覧可 ──
  {
    const c = await signIn("ownerA");
    check("ownerA orgs = A のみ", sameSet(await names(c, "orgs"), [ORG_A]));
    check("ownerA stores = A1+A2（B1 不可視）", sameSet(await names(c, "stores"), [STORE_A1, STORE_A2]));
    const { data: mems } = await c.from("memberships").select("id");
    check("ownerA memberships = org A の8行", (mems ?? []).length === 8, `got ${(mems ?? []).length}`);
    const { data: audits } = await c.from("audit_logs").select("id, action").eq("action", "seed_marker");
    check("ownerA audit_logs ≥1行（seed_marker）", (audits ?? []).some((a) => a.action === "seed_marker"), `got ${(audits ?? []).length}行`);
    const { data: role } = await c.rpc("auth_role");
    check("ownerA auth_role = owner", role === "owner", `got ${JSON.stringify(role)}`);
    await c.auth.signOut();
  }

  // ── managerA1: 自店のみ・org B 0行・audit 0行 ──
  {
    const c = await signIn("managerA1");
    check("managerA1 orgs = A のみ", sameSet(await names(c, "orgs"), [ORG_A]));
    check("managerA1 stores = A1 のみ（A2/B1 不可視）", sameSet(await names(c, "stores"), [STORE_A1]));
    check(
      "managerA1 casts = A1 の2人",
      sameSet(await names(c, "casts"), [FIXTURE_USERS.castA1a.name, FIXTURE_USERS.castA1b.name]),
    );
    check(
      "managerA1 users = A1 membership 保持者8人（managerB1 不可視）",
      sameSet(await names(c, "users", "email"), [
        FIXTURE_USERS.ownerA.email,
        FIXTURE_USERS.managerA1.email,
        FIXTURE_USERS.staffA1.email,
        FIXTURE_USERS.staffRegOnA1.email,
        FIXTURE_USERS.staffRegOffA1.email,
        FIXTURE_USERS.staffCrmOnA1.email,
        FIXTURE_USERS.castA1a.email,
        FIXTURE_USERS.castA1b.email,
      ]),
    );
    const { data: mems } = await c.from("memberships").select("id");
    check("managerA1 memberships = 自店8行", (mems ?? []).length === 8, `got ${(mems ?? []).length}`);
    // ★裁定139（#58 対処(c)）: 全件 select → count head（意味不変＝0 行 assert・転送ゼロ）。
    //   ※RLS 越しの per-row 評価（auth_org_id/auth_role）コストは残る＝掃除 gate（verify:nox-audit-sweep）で母数を抑える。
    const { count: auditN, error: eAudN } = await c.from("audit_logs").select("id", { count: "exact", head: true });
    check("managerA1 audit_logs = 0行（§1.2 owner 限定）", !eAudN && auditN === 0, eAudN?.message ?? `got ${auditN}`);
    const { data: castId } = await c.rpc("auth_cast_id");
    check("managerA1 auth_cast_id = null", castId === null, `got ${JSON.stringify(castId)}`);
    await c.auth.signOut();
  }

  // ── castA1a: 自分の行のみ（パターン1土台）・memberships/audit 0行 ──
  {
    const c = await signIn("castA1a");
    check("castA1a orgs = A のみ", sameSet(await names(c, "orgs"), [ORG_A]));
    check("castA1a stores = A1 のみ", sameSet(await names(c, "stores"), [STORE_A1]));
    check(
      "castA1a casts = 自分の1行のみ（castA1b 不可視＝パターン1）",
      sameSet(await names(c, "casts"), [FIXTURE_USERS.castA1a.name]),
    );
    check("castA1a users = 自分のみ", sameSet(await names(c, "users", "email"), [FIXTURE_USERS.castA1a.email]));
    const { data: mems } = await c.from("memberships").select("id");
    check("castA1a memberships = 0行", (mems ?? []).length === 0, `got ${(mems ?? []).length}`);
    // ★裁定139（#58 対処(c)）: 全件 select → count head（意味不変・転送ゼロ・RLS 評価コストは残る）
    const { count: auditN, error: eAudN } = await c.from("audit_logs").select("id", { count: "exact", head: true });
    check("castA1a audit_logs = 0行（パターン2包含）", !eAudN && auditN === 0, eAudN?.message ?? `got ${auditN}`);
    const { data: role } = await c.rpc("auth_role");
    check("castA1a auth_role = cast", role === "cast", `got ${JSON.stringify(role)}`);
    const { data: castId } = await c.rpc("auth_cast_id");
    check("castA1a auth_cast_id 非null", typeof castId === "string" && castId.length > 0, `got ${JSON.stringify(castId)}`);

    // 書込遮断（0003 grant 面・RLS 以前に permission denied for table）
    const { error: eIns } = await c.from("casts").insert({ org_id: "00000000-0000-0000-0000-000000000000", store_id: "00000000-0000-0000-0000-000000000000", name: "侵入" });
    check("castA1a casts INSERT 遮断", !!eIns?.message?.includes("permission denied"), eIns?.message ?? "実行できてしまった");
    const { error: eUpd } = await c.from("casts").update({ name: "改ざん" }).eq("name", FIXTURE_USERS.castA1a.name);
    check("castA1a casts UPDATE 遮断", !!eUpd?.message?.includes("permission denied"), eUpd?.message ?? "実行できてしまった");
    const { error: eDel } = await c.from("casts").delete().eq("name", FIXTURE_USERS.castA1a.name);
    check("castA1a casts DELETE 遮断", !!eDel?.message?.includes("permission denied"), eDel?.message ?? "実行できてしまった");
    const { error: eAud } = await c.from("audit_logs").insert({ org_id: "00000000-0000-0000-0000-000000000000", action: "偽装" });
    check("castA1a audit_logs INSERT 遮断", !!eAud?.message?.includes("permission denied"), eAud?.message ?? "実行できてしまった");
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F1a: RPC 実行＋audit assert＋unit4 異常系（managerA1 で操作・ownerA で監査閲覧）
  // ══════════════════════════════════════════════════════════
  let productId = "";
  let seatId = "";
  let stockLogId = "";
  // F1e の日報 id（reclose audit を名指しで引くため・daily_reports は 1881 で毎回消して作り直す＝per-run）
  let f1eReportId = "";
let f1eNextReportId = ""; // ★f（束 H-2・12/01）: F1e が締めた翌営業日の日報の id＝F1e の 2 つ目の塊の終わりで、f1eReportId と一緒に名指しで消す
  {
    const c = await signIn("managerA1");
    const { data: stores } = await c.from("stores").select("id, name").eq("name", STORE_A1);
    const storeA1 = stores?.[0]?.id as string;

    // set_product 新規（rate モード）
    const { data: pid, error: eP } = await c.rpc("set_product", {
      p_id: null, p_store_id: storeA1, p_type: "drink", p_category: "ドリンク",
      p_name: "NOX-VERIFY-指名ドリンク", p_price: 1500, p_cost: 300,
      p_back_mode: "rate", p_back_value: 50, p_unit4: null, p_hon_pt: 2, p_is_active: true,
    });
    check("F1a set_product 新規 成功", !eP && typeof pid === "string", eP?.message);
    productId = pid as string;

    // set_seat 新規 → 更新（before 非null の audit を作る）
    const { data: sid, error: eS } = await c.rpc("set_seat", {
      p_id: null, p_store_id: storeA1, p_name: "NOX-VERIFY-卓1", p_kind: "卓",
      p_sort_order: 0, p_is_active: true,
    });
    check("F1a set_seat 新規 成功", !eS && typeof sid === "string", eS?.message);
    seatId = sid as string;
    const { error: eS2 } = await c.rpc("set_seat", {
      p_id: seatId, p_store_id: storeA1, p_name: "NOX-VERIFY-卓1改", p_kind: "VIP",
      p_sort_order: 1, p_is_active: true,
    });
    check("F1a set_seat 更新 成功", !eS2, eS2?.message);

    // product_stock_add
    const { data: lid, error: eL } = await c.rpc("product_stock_add", {
      p_product_id: productId, p_delta: 5, p_reason: "入荷",
    });
    check("F1a product_stock_add 成功", !eL && typeof lid === "string", eL?.message);
    stockLogId = lid as string;
    const { data: slog } = await c.from("stock_logs").select("id, delta").eq("id", stockLogId);
    check("F1a manager が stock_logs を閲覧可（パターン2の manager 枝）", (slog ?? []).length === 1 && slog?.[0]?.delta === 5);

    // unit4 異常系4ケース（すべて 'bad unit4' で拒否）
    const unit4Cases: Array<[string, unknown]> = [
      ["キー欠落", { hon: 500, jonai: 500, dohan: 500 }],
      ["文字列値", { hon: "500", jonai: 500, dohan: 500, free: 400 }],
      ["負数", { hon: -1, jonai: 500, dohan: 500, free: 400 }],
      ["小数", { hon: 500.5, jonai: 500, dohan: 500, free: 400 }],
    ];
    for (const [label, unit4] of unit4Cases) {
      const { error } = await c.rpc("set_product", {
        p_id: null, p_store_id: storeA1, p_type: "drink", p_category: null,
        p_name: "NOX-VERIFY-不正unit4", p_price: 1000, p_cost: null,
        p_back_mode: "unit4", p_back_value: null, p_unit4: unit4, p_hon_pt: 0, p_is_active: true,
      });
      check(`F1a unit4 異常系（${label}）= bad unit4`, !!error?.message?.includes("bad unit4"), error?.message ?? "通ってしまった");
    }
    await c.auth.signOut();
  }
  {
    const c = await signIn("ownerA");
    // audit assert 3本（audit_log_write 内部 perform 経路の実機検証）
    const { data: aP } = await c
      .from("audit_logs")
      .select("before_json, after_json")
      .eq("action", "set_product")
      .eq("target", `products:${productId}`);
    check("F1a audit: set_product 新規が1行", (aP ?? []).length === 1, `got ${(aP ?? []).length}`);
    check("F1a audit: set_product before_json=null（新規）", aP?.[0]?.before_json === null);
    check(
      "F1a audit: set_product after_json に商品名",
      (aP?.[0]?.after_json as { name?: string } | null)?.name === "NOX-VERIFY-指名ドリンク",
    );
    const { data: aS } = await c
      .from("audit_logs")
      .select("before_json, after_json")
      .eq("action", "set_seat")
      .eq("target", `seats:${seatId}`)
      .not("before_json", "is", null);
    check("F1a audit: set_seat 更新（before_json 非null）が1行", (aS ?? []).length === 1, `got ${(aS ?? []).length}`);
    check(
      "F1a audit: set_seat 更新の before に旧名・after に新名",
      (aS?.[0]?.before_json as { name?: string } | null)?.name === "NOX-VERIFY-卓1" &&
        (aS?.[0]?.after_json as { name?: string } | null)?.name === "NOX-VERIFY-卓1改",
    );
    const { data: aL } = await c
      .from("audit_logs")
      .select("id")
      .eq("action", "product_stock_add")
      .eq("target", `stock_logs:${stockLogId}`);
    check("F1a audit: product_stock_add（target=stock_logs:<id>）が1行", (aL ?? []).length === 1, `got ${(aL ?? []).length}`);
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F1a: cast 可視性（パターン3=products 見える／パターン2=0行）
  // ══════════════════════════════════════════════════════════
  {
    const c = await signIn("castA1a");
    const { data: prods } = await c.from("products").select("name").eq("id", productId);
    check("F1a castA1a products 見える（パターン3・価格表）", (prods ?? []).length === 1);
    const { data: seats } = await c.from("seats").select("id");
    check("F1a castA1a seats = 0行（パターン2）", (seats ?? []).length === 0, `got ${(seats ?? []).length}`);
    const { data: slogs } = await c.from("stock_logs").select("id");
    check("F1a castA1a stock_logs = 0行（パターン2）", (slogs ?? []).length === 0, `got ${(slogs ?? []).length}`);
    const { data: bks } = await c.from("bottle_keeps").select("id");
    check("F1a castA1a bottle_keeps = 0行（パターン2）", (bks ?? []).length === 0, `got ${(bks ?? []).length}`);
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // 台帳#40: 原価分離（product_costs・mig0049/0050）
  //   products.cost を drop し product_costs へ退避＝cast/staff には列そのものが無い（構造的非開示）。
  //   set_product は12引数据置（p_cost を受け続け書き先だけ product_costs へ）＝呼び側は無改修。
  //   ★絶対件数で assert しない: products は 1 run で A1 に2件積み上がる（＝product_costs も増える）。
  //   必ず product_id 指定の filter で見る。他店対照は A2 に商品が無いためここで作る。
  // ══════════════════════════════════════════════════════════
  let productA2Id = "";
  {
    const c = await signIn("ownerA");
    const { data: stores } = await c.from("stores").select("id, name").eq("name", STORE_A2);
    const storeA2 = stores?.[0]?.id as string;
    const { data: pid, error } = await c.rpc("set_product", {
      p_id: null, p_store_id: storeA2, p_type: "drink", p_category: null,
      p_name: "NOX-VERIFY-原価A2", p_price: 2000, p_cost: 500,
      p_back_mode: "rate", p_back_value: 50, p_unit4: null, p_hon_pt: 0, p_is_active: true,
    });
    check("#40 owner が他店(A2)に原価つき商品を作成（manager 店スコープの対照）", !error && typeof pid === "string", error?.message);
    productA2Id = pid as string;
    const { data: both } = await c.from("product_costs").select("product_id, cost").in("product_id", [productId, productA2Id]);
    check("#40 ownerA product_costs = org 内全店が見える（A1+A2 の2行）", (both ?? []).length === 2, `got ${(both ?? []).length}`);
    await c.auth.signOut();
  }
  {
    const c = await signIn("managerA1");
    const { data: mine } = await c.from("product_costs").select("product_id, cost").eq("product_id", productId);
    check("#40 managerA1 自店(A1)の原価 = 1行・cost 充填", (mine ?? []).length === 1 && mine?.[0]?.cost === 300, JSON.stringify(mine));
    const { data: other } = await c.from("product_costs").select("product_id").eq("product_id", productA2Id);
    check("#40 managerA1 他店(A2)の原価 = 0行（店スコープ）", (other ?? []).length === 0, `got ${(other ?? []).length}`);
    await c.auth.signOut();
  }
  {
    const c = await signIn("castA1a");
    // error も見る: data=null（クエリ自体の失敗）でも「0行」判定は通ってしまうため、
    // 「RLS が空を返した」ことと「クエリが壊れた」ことを区別する（空の理由を固定する）。
    const { data: pc, error: ePc } = await c.from("product_costs").select("product_id");
    check("#40 castA1a product_costs = 0行（#40 の本丸＝原価は cast に構造的非開示）",
      !ePc && (pc ?? []).length === 0, ePc?.message ?? `got ${(pc ?? []).length}`);
    const { data: prods } = await c.from("products").select("id").eq("id", productId);
    check("#40 castA1a products は従来どおり可視（案C は cast の3経路を壊さない）", (prods ?? []).length === 1);
    await c.auth.signOut();
  }
  {
    const c = await signIn("staffA1");
    const { data: pc, error: ePc } = await c.from("product_costs").select("product_id");
    check("#40 staffA1 product_costs = 0行（/master 直打ちでも原価はネットワークに乗らない）",
      !ePc && (pc ?? []).length === 0, ePc?.message ?? `got ${(pc ?? []).length}`);
    await c.auth.signOut();
  }
  {
    // 原価ライフサイクルの実呼び（prosrc 緑 ≠ runtime success＝行を作る RPC は必ず実呼びで見る）
    const c = await signIn("ownerA");
    const { data: stores } = await c.from("stores").select("id, name").eq("name", STORE_A2);
    const storeA2 = stores?.[0]?.id as string;
    const setCost = (cost: number | null) => c.rpc("set_product", {
      p_id: productA2Id, p_store_id: storeA2, p_type: "drink", p_category: null,
      p_name: "NOX-VERIFY-原価A2", p_price: 2000, p_cost: cost,
      p_back_mode: "rate", p_back_value: 50, p_unit4: null, p_hon_pt: 0, p_is_active: true,
    });

    const { error: e1 } = await setCost(900);
    check("#40 set_product 更新（p_cost=900）成功", !e1, e1?.message);
    const { data: c900 } = await c.from("product_costs").select("cost").eq("product_id", productA2Id);
    check("#40 p_cost 指定 → product_costs 行が cost=900 で充填（upsert）", (c900 ?? []).length === 1 && c900?.[0]?.cost === 900, JSON.stringify(c900));

    const { error: e2 } = await setCost(null);
    check("#40 set_product 更新（p_cost=null）成功", !e2, e2?.message);
    const { data: cNull } = await c.from("product_costs").select("cost").eq("product_id", productA2Id);
    check("#40 p_cost=null → product_costs 行が消える（旧 products.cost の null と同義）", (cNull ?? []).length === 0, `got ${(cNull ?? []).length}`);

    // 監査の形（設計ロック3）: before/after に cost キーを合成＝過去 audit 行と形が揃う。
    // null でも「キーが存在して値が null」であること（キー欠落ではない）を見る。
    const { data: aNew } = await c.from("audit_logs").select("after_json")
      .eq("action", "set_product").eq("target", `products:${productId}`);
    check("#40 audit 新規の after_json.cost = 300（形の互換）",
      (aNew?.[0]?.after_json as { cost?: number } | null)?.cost === 300, JSON.stringify(aNew?.[0]?.after_json));
    const { data: aUpd } = await c.from("audit_logs").select("before_json, after_json")
      .eq("action", "set_product").eq("target", `products:${productA2Id}`)
      .not("before_json", "is", null).order("at", { ascending: false }).limit(1);
    const b = aUpd?.[0]?.before_json as Record<string, unknown> | null;
    const a = aUpd?.[0]?.after_json as Record<string, unknown> | null;
    check("#40 audit 更新の before_json に cost キー（=900）", !!b && "cost" in b && b.cost === 900, JSON.stringify(b));
    check("#40 audit 更新の after_json に cost キー（=null・キー欠落ではない）", !!a && "cost" in a && a.cost === null, JSON.stringify(a));
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F1b: 会計ゴールデン（固定シナリオ）＋冪等3種＋TS/DB 一致（mig0006/0007）
  // シナリオ: 卓 open（3名・hon）→ 指名 A:B=6:4 → 指名ドリンク(rate50%,1500)×3 ＋
  //           シャンパン(unit4 hon7000,30000)×1（group A）＋ セット15000（group B）
  //           → total 54400（A: 34500+3450→37900 / B: 15000+1500→16500）
  //           → cash 20000 ＋ card 17900（A）・ar 16500（B）→ close
  //           → backs: A={drink1500,champ7000,pt14} B={drink750,pt2}
  // ══════════════════════════════════════════════════════════
  let castIdA = "";
  let castIdB = "";
  let goldenCheckId = "";
  let check2Id = "";
  let check3Id = "";
  let check4Id = "";
  let storeA1Id = "";
  // 末尾の products 恒久掃除で「当 run の生成物」を除外するために外へ出す（assert には未使用）
  let champProductId = "";
  {
    const c = await signIn("managerA1");
    const { data: castRows } = await c.from("casts").select("id, name");
    castIdA = (castRows ?? []).find((r) => r.name === FIXTURE_USERS.castA1a.name)?.id as string;
    castIdB = (castRows ?? []).find((r) => r.name === FIXTURE_USERS.castA1b.name)?.id as string;

    // 再実行耐性: 残置 open 伝票を void
    const { data: leftovers } = await c.from("checks").select("id").eq("seat_id", seatId).eq("status", "open");
    for (const lo of leftovers ?? []) {
      await c.rpc("check_void", { p_check_id: lo.id, p_reason: "verify cleanup" });
    }

    // シャンパン（unit4）商品を用意
    const { data: stores } = await c.from("stores").select("id, name").eq("name", STORE_A1);
    const storeA1 = stores?.[0]?.id as string;
    storeA1Id = storeA1;
    const { data: champId, error: eCh } = await c.rpc("set_product", {
      p_id: null, p_store_id: storeA1, p_type: "champ", p_category: "シャンパン",
      p_name: "NOX-VERIFY-シャンパン", p_price: 30_000, p_cost: 9000,
      p_back_mode: "unit4", p_back_value: null,
      p_unit4: { hon: 7000, jonai: 6000, dohan: 6000, free: 5000 }, p_hon_pt: 10, p_is_active: true,
    });
    check("F1b シャンパン商品 作成", !eCh && typeof champId === "string", eCh?.message);
    champProductId = champId as string;

    // open ＋ 二重 open（冪等①）
    const { data: checkId, error: eO } = await c.rpc("check_open", { p_seat_id: seatId, p_people: 3, p_nom_type: "hon" });
    check("F1b check_open 成功", !eO && typeof checkId === "string", eO?.message);
    goldenCheckId = checkId as string;
    const { data: checkId2 } = await c.rpc("check_open", { p_seat_id: seatId, p_people: 3, p_nom_type: "hon" });
    check("F1b open 二重実行＝同一 id（冪等）", checkId === checkId2, `got ${checkId2}`);

    const { error: eN } = await c.rpc("check_set_nominations", {
      p_check_id: checkId,
      p_nominations: [{ cast_id: castIdA, weight: 6, nom_kind: "hon", is_dohan: false }, { cast_id: castIdB, weight: 4, nom_kind: "hon", is_dohan: false }],
    });
    check("F1b set_nominations 成功", !eN, eN?.message);

    const { error: eL1 } = await c.rpc("check_add_line", { p_check_id: checkId, p_product_id: productId, p_qty: 3, p_kind: null, p_pay_group: "A", p_name: null, p_unit_price: null });
    const { error: eL2 } = await c.rpc("check_add_line", { p_check_id: checkId, p_product_id: champId, p_qty: 1, p_kind: null, p_pay_group: "A", p_name: null, p_unit_price: null });
    const { error: eL3 } = await c.rpc("check_add_line", { p_check_id: checkId, p_product_id: null, p_qty: 1, p_kind: "set", p_pay_group: "B", p_name: "セット", p_unit_price: 15_000 });
    check("F1b 明細3行 追加", !eL1 && !eL2 && !eL3, [eL1, eL2, eL3].map((e) => e?.message).join(" / "));

    const { data: chk1 } = await c
      .from("checks")
      .select("total, status, service_rate, round_unit, round_mode")
      .eq("id", checkId)
      .single();
    check("F1b ゴールデン total=54400（サ料10%・100円切捨・group 単位）", chk1?.total === 54_400, `got ${chk1?.total}`);

    // 入金不足 close 拒否
    const { error: eC0 } = await c.rpc("check_close", { p_check_id: checkId, p_idem_key: randomUUID() });
    check("F1b 入金不足 close 拒否", !!eC0?.message?.includes("balance remaining"), eC0?.message ?? "通ってしまった");

    // 冪等②: pay 同一キー再送
    const k1 = randomUUID();
    const { data: pay1 } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "cash", p_amount: 20_000, p_pay_group: "A", p_tendered: 20_000, p_idem_key: k1 });
    const { data: pay1b } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "cash", p_amount: 20_000, p_pay_group: "A", p_tendered: 20_000, p_idem_key: k1 });
    check("F1b pay 同一キー再送＝同一 id", typeof pay1 === "string" && pay1 === pay1b, `${pay1} vs ${pay1b}`);
    const { data: pcnt } = await c.from("payments").select("id").eq("check_id", checkId);
    check("F1b 再送で payments が増えない（1行）", (pcnt ?? []).length === 1, `got ${(pcnt ?? []).length}`);

    // tendered 検証・残額超過
    const { error: eT } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "cash", p_amount: 1000, p_pay_group: "A", p_tendered: 500, p_idem_key: null });
    check("F1b tendered < amount 拒否", !!eT?.message?.includes("bad tendered"), eT?.message ?? "通ってしまった");
    const { error: eEx } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "card", p_amount: 18_000, p_pay_group: "A", p_tendered: null, p_idem_key: null });
    check("F1b group 残額超過 拒否", !!eEx?.message?.includes("exceeds balance"), eEx?.message ?? "通ってしまった");

    const { error: eP2 } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "card", p_amount: 17_900, p_pay_group: "A", p_tendered: null, p_idem_key: randomUUID() });
    const { error: eP3 } = await c.rpc("check_pay", { p_check_id: checkId, p_method: "ar", p_amount: 16_500, p_pay_group: "B", p_tendered: null, p_idem_key: randomUUID() });
    check("F1b card/ar 入金 成功", !eP2 && !eP3, [eP2, eP3].map((e) => e?.message).join(" / "));
    const { data: recv1 } = await c.from("receivables").select("status, cast_id, amount").eq("check_id", checkId);
    check(
      "F1b 売掛 receivable 生成（open・先頭指名・16500）",
      (recv1 ?? []).length === 1 && recv1?.[0]?.status === "open" && recv1?.[0]?.cast_id === castIdA && recv1?.[0]?.amount === 16_500,
      JSON.stringify(recv1),
    );

    // close ＋ 冪等③（同一キー再送=成功・別キー=not open）
    const kc = randomUUID();
    const { data: cl1, error: eC1 } = await c.rpc("check_close", { p_check_id: checkId, p_idem_key: kc });
    check("F1b close 成功", !eC1 && cl1 === checkId, eC1?.message);
    const { data: cl2, error: eC2 } = await c.rpc("check_close", { p_check_id: checkId, p_idem_key: kc });
    check("F1b close 同一キー再送＝成功", !eC2 && cl2 === checkId, eC2?.message);
    const { error: eC3 } = await c.rpc("check_close", { p_check_id: checkId, p_idem_key: randomUUID() });
    check("F1b close 別キー＝not open", !!eC3?.message?.includes("not open"), eC3?.message ?? "通ってしまった");

    // ゴールデン: Σpayments・cast 別バック
    const { data: pays } = await c.from("payments").select("amount").eq("check_id", checkId);
    check("F1b Σpayments=54400", (pays ?? []).reduce((a, p) => a + p.amount, 0) === 54_400);
    const { data: backs } = await c.from("check_cast_backs").select("cast_id, drink_back, champ_back, bottle_back, hon_pt_alloc").eq("check_id", checkId);
    const bA = (backs ?? []).find((b) => b.cast_id === castIdA);
    const bB = (backs ?? []).find((b) => b.cast_id === castIdB);
    check("F1b ゴールデン backs A={1500,7000,0,pt14}",
      bA?.drink_back === 1500 && bA?.champ_back === 7000 && bA?.bottle_back === 0 && bA?.hon_pt_alloc === 14,
      JSON.stringify(bA));
    check("F1b ゴールデン backs B={750,0,0,pt2}",
      bB?.drink_back === 750 && bB?.champ_back === 0 && bB?.bottle_back === 0 && bB?.hon_pt_alloc === 2,
      JSON.stringify(bB));

    // TS/DB 一致: allocateQty＋productBackOf で同一入力から再計算し DB と照合（F1c 同値保証）
    {
      const { data: lines } = await c
        .from("check_lines")
        .select("kind, qty, unit_price_snapshot, back_snapshot, pay_group, line_total")
        .eq("check_id", checkId);

      // check-calc（UI 表示用 due・register 画面の鏡像）と DB check_group_due の同値保証。
      // 内部関数は直接呼べないため、①group ごとの固定ゴールデン ②Σdue = checks.total
      // （DB 側 check_recalc = Σ check_group_due のサーバ計算値）の両面で縛る。
      const dueOf = (g: string) =>
        groupDue(
          (lines ?? []).filter((l) => l.pay_group === g).reduce((a, l) => a + l.line_total, 0),
          { service_rate: chk1!.service_rate, round_unit: chk1!.round_unit, round_mode: chk1!.round_mode },
        );
      check("F1f check-calc 同値: group A due=37900", dueOf("A") === 37_900, `got ${dueOf("A")}`);
      check("F1f check-calc 同値: group B due=16500", dueOf("B") === 16_500, `got ${dueOf("B")}`);
      check(
        "F1f check-calc 同値: Σdue = checks.total（DB サーバ計算との鏡像縛り）",
        dueOf("A") + dueOf("B") === chk1?.total,
        `${dueOf("A") + dueOf("B")} vs ${chk1?.total}`,
      );
      const weights = [6, 4];
      const castIds = [castIdA, castIdB];
      const nomType: NomType = "hon";
      const expected: Record<string, { drink: number; champ: number; bottle: number; pt: number }> = {
        [castIdA]: { drink: 0, champ: 0, bottle: 0, pt: 0 },
        [castIdB]: { drink: 0, champ: 0, bottle: 0, pt: 0 },
      };
      let sumOk = true;
      for (const line of lines ?? []) {
        const bs = line.back_snapshot as { back_mode: "rate" | "unit4"; back_value: number | null; unit4: Record<NomType, number> | null; hon_pt: number } | null;
        if (!bs || !["drink", "champ", "bottle"].includes(line.kind)) continue;
        const prod = {
          id: "x", name: "x", price: line.unit_price_snapshot, rate: bs.back_value ?? 0,
          backMode: bs.back_mode, unit4: bs.unit4 ?? { hon: 0, jonai: 0, dohan: 0, free: 0 }, type: line.kind,
        } as Product;
        const unit = productBackOf(prod, nomType, 1);
        const alloc = allocateQty(line.qty, weights);
        // Σ整合（条件2）: Σ分配額 = 単価×qty
        if (alloc.reduce((a, k) => a + unit * k, 0) !== unit * line.qty) sumOk = false;
        alloc.forEach((k, i) => {
          const e = expected[castIds[i]];
          e[line.kind as "drink" | "champ" | "bottle"] += unit * k;
          e.pt += bs.hon_pt * k; // nomType='hon' のシナリオ
        });
      }
      check("F1b Σ分配額=単価×qty（恒等・全行）", sumOk, "line 単位の分配合計が総額と不一致");
      check("F1b TS/DB 一致（castA1a）",
        expected[castIdA].drink === bA?.drink_back && expected[castIdA].champ === bA?.champ_back && expected[castIdA].pt === bA?.hon_pt_alloc,
        JSON.stringify(expected[castIdA]));
      check("F1b TS/DB 一致（castA1b）",
        expected[castIdB].drink === bB?.drink_back && expected[castIdB].champ === bB?.champ_back && expected[castIdB].pt === bB?.hon_pt_alloc,
        JSON.stringify(expected[castIdB]));
    }
    await c.auth.signOut();
  }

  // F1b: cast プライバシー（パターン2=0行・パターン1=自分の行のみ）
  {
    const c = await signIn("castA1a");
    for (const table of ["checks", "check_lines", "payments", "check_nominations", "receivables"]) {
      const { data, error } = await c.from(table).select("id");
      check(`F1b castA1a ${table} = 0行（パターン2）`, !error && (data ?? []).length === 0, error?.message ?? `got ${(data ?? []).length}`);
    }
    // ★教訓35: 「自分の行が1件以上ある」も「他 cast の行が無い」も、クエリ側で名指しして引く。
    //   every(...) は無制限 select の窓に載った分しか見ないため、他 cast 行を .neq で直接数える形に置換
    //   （論理的には every(b => b.cast_id === castIdA) ≡ 他 cast の可視行が 0）。
    const { data: myBacks } = await c.from("check_cast_backs").select("cast_id, drink_back, champ_back, hon_pt_alloc").eq("cast_id", castIdA);
    const { data: otherBacks } = await c.from("check_cast_backs").select("cast_id").neq("cast_id", castIdA);
    check("F1b castA1a check_cast_backs = 自分の行のみ（パターン1）",
      (myBacks ?? []).length >= 1 && (otherBacks ?? []).length === 0,
      JSON.stringify({ mine: myBacks, other: otherBacks }));
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F3a-1: staff 機能別フラグ（mig0022・can_register）— RLS 可視の系統 assert
  // golden 伝票が生きている位置で実測: OFF staff=7表0行 / ON staff=会計6表可視（backfill 相当）/
  // ★check_cast_backs のみ mig0038 で can_register→can_view_backs へ分離＝ON staff（can_view_backs=false）
  //   は backs 0行（分離の物理確認は anon-guard 段30 が担う・ここは回帰固定）/
  // owner 無条件 / manager は自分の行の can_register=false でも可視（role 固定＝フラグ無視の positive）。
  // cast 不変（checks系0行・check_cast_backs 自己行のみ）は直前の F1b 節が担保。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    // bottle_keeps は書込 RPC 未実装（束2）＝可視テスト用マーカーを service で投入→末尾で除去
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const { data: bkRow, error: eBk } = await admin.from("bottle_keeps").insert({
      org_id: orgRow!.org_id, store_id: storeA1Id, product_id: productId, note: "NOX-VERIFY-PERM-BOTTLE",
    }).select("id").single();
    check("F3a-1（準備）bottle_keeps マーカー投入", !eBk && !!bkRow?.id, eBk?.message);

    const PERM_TABLES = ["checks", "check_lines", "check_nominations", "payments", "receivables", "check_cast_backs", "bottle_keeps"];

    // OFF: 7表すべて0行（会計世界が丸ごと閉じる）
    const off = await signIn("staffRegOffA1");
    for (const table of PERM_TABLES) {
      const { data, error } = await off.from(table).select("id");
      check(`F3a-1 can_register=false staff ${table} = 0行`, !error && (data ?? []).length === 0, error?.message ?? `got ${(data ?? []).length}`);
    }
    // ヘルパー実測: OFF は3フラグとも false
    for (const [fn, exp] of [["auth_staff_can_register", false], ["auth_staff_can_crm", false], ["auth_staff_can_shift", false]] as const) {
      const { data, error } = await off.rpc(fn);
      check(`F3a-1 staffRegOffA1 ${fn}()=${exp}`, !error && data === exp, error?.message ?? `got ${JSON.stringify(data)}`);
    }
    await off.auth.signOut();

    // ON: golden の実データが見える（従来 staff と同じ可視＝backfill 相当の保存確認）
    const on = await signIn("staffRegOnA1");
    const cnt = async (table: string) => {
      const { data, error } = await on.from(table).select("id");
      if (error) fails.push(`F3a-1 ON ${table} select エラー: ${error.message}`);
      return (data ?? []).length;
    };
    check("F3a-1 can_register=true staff checks 可視（golden ≥1）", (await cnt("checks")) >= 1);
    check("F3a-1 can_register=true staff check_lines 可視（golden ≥3）", (await cnt("check_lines")) >= 3);
    check("F3a-1 can_register=true staff payments 可視（golden ≥3）", (await cnt("payments")) >= 3);
    check("F3a-1 can_register=true staff check_nominations 可視（golden ≥2）", (await cnt("check_nominations")) >= 2);
    check("F3a-1 can_register=true/can_view_backs=false staff check_cast_backs 0行（mig0038 バック分離）", (await cnt("check_cast_backs")) === 0);
    check("F3a-1 can_register=true staff receivables 可視（golden ar ≥1）", (await cnt("receivables")) >= 1);
    // ★裁定543-5（キープの行を読める人・案 2＝行を絞る）: レジ権限だけのスタッフが読めるのは、開いている伝票のお客様のキープ（と、開いている伝票の行で登録したキープ）だけ
    //   ＝お客様も購入行も無いマーカーは、名指しで引いて 0 行（教訓35）。前は「マーカー ≥1」（自店の全部が読めた）
    {
      const { data: bkOn, error: eBkOn } = await on.from("bottle_keeps").select("id").eq("id", bkRow!.id as string);
      check("F3a-1 can_register=true（顧客の権限なし）staff は、お客様も伝票も無い bottle_keeps マーカーを読めない（名指しで 0 行）", !eBkOn && (bkOn ?? []).length === 0, eBkOn?.message ?? `got ${(bkOn ?? []).length}`);
    }
    const { data: onReg } = await on.rpc("auth_staff_can_register");
    check("F3a-1 staffRegOnA1 auth_staff_can_register()=true", onReg === true, `got ${JSON.stringify(onReg)}`);
    const { data: onCrm } = await on.rpc("auth_staff_can_crm");
    check("F3a-1 staffRegOnA1 auth_staff_can_crm()=false（opt-in 据置）", onCrm === false, `got ${JSON.stringify(onCrm)}`);
    await on.auth.signOut();

    // owner/manager 無条件（不変・role 固定）
    const o = await signIn("ownerA");
    const { data: oChecks } = await o.from("checks").select("id");
    check("F3a-1 owner checks 無条件可視（不変）", (oChecks ?? []).length >= 1, `got ${(oChecks ?? []).length}`);
    await o.auth.signOut();
    const m = await signIn("managerA1");
    const { data: mReg } = await m.rpc("auth_staff_can_register");
    const { data: mChecks } = await m.from("checks").select("id");
    check("F3a-1 manager 自分の行の can_register=false でも checks 可視（role 固定＝フラグ無視）",
      mReg === false && (mChecks ?? []).length >= 1, `flag=${JSON.stringify(mReg)} rows=${(mChecks ?? []).length}`);
    await m.auth.signOut();

    // ★裁定543-5 の 1: 顧客の権限のあるスタッフ（can_crm=true・can_register=false）は自店のキープを読める／店長は前と同じ（どちらも名指しで 1 行）
    {
      const crmK = await signIn("staffCrmOnA1");
      const { data: bkCrm, error: eBkCrm } = await crmK.from("bottle_keeps").select("id").eq("id", bkRow!.id as string);
      check("F3a-1 can_crm=true staff は bottle_keeps マーカーを読める（名指しで 1 行）", !eBkCrm && (bkCrm ?? []).length === 1, eBkCrm?.message ?? `got ${(bkCrm ?? []).length}`);
      await crmK.auth.signOut();
      const mK = await signIn("managerA1");
      const { data: bkMgr, error: eBkMgr } = await mK.from("bottle_keeps").select("id").eq("id", bkRow!.id as string);
      check("F3a-1 manager は bottle_keeps マーカーを読める（不変・名指しで 1 行）", !eBkMgr && (bkMgr ?? []).length === 1, eBkMgr?.message ?? `got ${(bkMgr ?? []).length}`);
      await mK.auth.signOut();
    }

    // 後片付け（マーカー除去＝以降の節・F1a cast 0行 assert と非干渉）
    await admin.from("bottle_keeps").delete().eq("id", bkRow!.id as string);
  }

  // ══════════════════════════════════════════════════════════
  // F3a-2: customers SELECT RLS（mig0023・束2）— 可視マトリクスの系統 assert
  // owner=org 全店全客 / manager=自店全客 / staff can_crm=true=自店全客 / can_crm=false=0行 /
  // cast=自分の指名客のみ（他 cast 客・フリー客 0行）/ 店スコープ（他店客不可視の positive）。
  // RLS は is_active を絞らない＝休眠客も SELECT では見える（一覧除外は list_summary の責務）。
  // ＋2軸独立性: can_crm=true∧can_register=false は「顧客可視・会計0行」（最も厳しい独立 assert）。
  // ══════════════════════════════════════════════════════════
  {
    const CU = FIXTURE_CUSTOMERS;
    const A1_ALL = [CU.custCastA.name, CU.custCastB.name, CU.custFree.name, CU.custDormant.name];

    // owner: org A 全店（A1×4＋A2）・org B 客は不可視
    const o = await signIn("ownerA");
    check("F3a-2 ownerA customers = org A 全5客（B1 客不可視）",
      sameSet(await names(o, "customers"), [...A1_ALL, CU.custA2.name]));
    await o.auth.signOut();

    // managerA1: 自店 A1 の4客のみ（A2/B1 不可視＝店スコープ positive・休眠含む）
    const m = await signIn("managerA1");
    check("F3a-2 managerA1 customers = 自店4客（A2 客不可視＝店スコープ）",
      sameSet(await names(m, "customers"), A1_ALL));
    await m.auth.signOut();

    // staffCrmOnA1: can_crm=true → 自店全客。かつ can_register=false → 会計0行（2軸独立）
    const crm = await signIn("staffCrmOnA1");
    check("F3a-2 staffCrmOnA1 customers = 自店4客（can_crm=true）",
      sameSet(await names(crm, "customers"), A1_ALL));
    const { data: crmChecks } = await crm.from("checks").select("id");
    check("F3a-2 staffCrmOnA1 checks = 0行（can_register=false＝顧客可視でも会計0行・2軸独立）",
      (crmChecks ?? []).length === 0, `got ${(crmChecks ?? []).length}`);
    const { data: hCrm } = await crm.rpc("auth_staff_can_crm");
    const { data: hReg } = await crm.rpc("auth_staff_can_register");
    check("F3a-2 staffCrmOnA1 helpers: can_crm=true / can_register=false",
      hCrm === true && hReg === false, `crm=${JSON.stringify(hCrm)} reg=${JSON.stringify(hReg)}`);
    await crm.auth.signOut();

    // staffRegOnA1: can_register=true でも can_crm=false → customers 0行（独立の逆方向）
    const regOn = await signIn("staffRegOnA1");
    const { data: regOnCust } = await regOn.from("customers").select("id");
    check("F3a-2 staffRegOnA1 customers = 0行（can_register=true でも can_crm=false＝逆方向の独立）",
      (regOnCust ?? []).length === 0, `got ${(regOnCust ?? []).length}`);
    await regOn.auth.signOut();

    // staffRegOffA1: 全フラグ false → customers 0行（会計0行は F3a-1 で担保済み）
    const off = await signIn("staffRegOffA1");
    const { data: offCust } = await off.from("customers").select("id");
    check("F3a-2 staffRegOffA1 customers = 0行（can_crm=false）",
      (offCust ?? []).length === 0, `got ${(offCust ?? []).length}`);
    await off.auth.signOut();

    // castA1a: 自分の指名客のみ（指名A＋休眠＝cast_id 列1本・is_active は絞らない）。
    // 他 cast 客（指名B）・フリー客は不可視。
    const ca = await signIn("castA1a");
    check("F3a-2 castA1a customers = 自分の指名客2行のみ（指名B/フリー不可視）",
      sameSet(await names(ca, "customers"), [CU.custCastA.name, CU.custDormant.name]));
    // ★0160（裁定326-4／追補1-1・5）: reservations 21 列（+requested_by_cast／rejected_reason／decided_by／decided_at）・cast の pending 申請は
    //   本人（cast_id＝自分）に見え・他 cast には見えない・manager 自店には見える（reservations_select は不変＝status を絞らない）。admin で作って finally で消す。
    {
      const adm = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
      const { data: stA1 } = await adm.from("stores").select("id, org_id").eq("name", STORE_A1).single();
      const { data: cu } = await adm.from("customers").select("id").eq("store_id", stA1!.id).eq("name", CU.custCastA.name).single();
      const { data: rs, error: eRs } = await adm.from("reservations").insert({ org_id: stA1!.org_id, store_id: stA1!.id, customer_id: cu!.id, cast_id: castIdA, reserved_at: "2097-01-01T12:00:00Z", nom_type: "hon", status: "pending", requested_by_cast: castIdA, guest_name: "NOX-VERIFY-0160-pending" }).select("*").single();
      try {
        check("F3a-2 ★0160 reservations は 21 列（insert … select * の列数）・pending 行が作れる（status_chk）", !eRs && !!rs && Object.keys(rs).length === 21 && rs.status === "pending", eRs?.message ?? String(Object.keys(rs ?? {}).length));
        const { data: mine } = await ca.from("reservations").select("id, status, requested_by_cast, rejected_reason, decided_by, decided_at").eq("id", rs!.id);
        check("F3a-2 ★0160 castA1a は自分の pending 申請が見える（4 列とも読める・decided は null）", (mine ?? []).length === 1 && mine![0].status === "pending" && mine![0].requested_by_cast === castIdA && mine![0].decided_at === null, JSON.stringify(mine));
        const cb0 = await signIn("castA1b");
        const { data: other } = await cb0.from("reservations").select("id").eq("id", rs!.id);
        check("F3a-2 ★0160 castA1b には他 cast の pending 申請が見えない（0 行）", (other ?? []).length === 0, `got ${(other ?? []).length}`);
        await cb0.auth.signOut();
        const m0 = await signIn("managerA1");
        const { data: mg } = await m0.from("reservations").select("id, status").eq("id", rs!.id);
        check("F3a-2 ★0160 managerA1（自店）には pending が見える（決裁側）", (mg ?? []).length === 1 && mg![0].status === "pending", JSON.stringify(mg));
        await m0.auth.signOut();
      } finally {
        if (rs?.id) await adm.from("reservations").delete().eq("id", rs.id);
      }
    }
    await ca.auth.signOut();

    // castA1b: 指名B の1行のみ
    const cb = await signIn("castA1b");
    check("F3a-2 castA1b customers = 指名B の1行のみ",
      sameSet(await names(cb, "customers"), [CU.custCastB.name]));
    await cb.auth.signOut();

    // managerB1: org B の B1 客のみ（org A 客が一切見えない＝org 遮断 positive）
    const mb = await signIn("managerB1");
    check("F3a-2 managerB1 customers = B1 客のみ（org A 客不可視）",
      sameSet(await names(mb, "customers"), [CU.custB1.name]));
    await mb.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // B6 売掛回収（mig0055）— cast プライバシー是正（案4-A）の能動 assert。
  //   receivables_select の cast 腕除去＝cast は receivables/ar_collections 0行（pattern2 復帰）。
  //   manager 対照＝可視（≥1）。段内で receivable→回収を生成し finally で依存順全消し（固定カウント非汚染）。
  //   ※旧 cast 可視前提の assert は harness に存在しない（cast 腕は runtime 未テストだった）＝純追加。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const m = await signIn("managerA1");
    let b6Check = "";
    let b6Recv = "";
    try {
      const { data: co } = await m.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
      b6Check = co as string;
      await m.rpc("check_add_line", { p_check_id: b6Check, p_product_id: null, p_qty: 1, p_kind: "set", p_pay_group: "A", p_name: "NOX-B6-RLS", p_unit_price: 5_000 });
      const { data: chk } = await m.from("checks").select("total").eq("id", b6Check).single();
      await m.rpc("check_pay", { p_check_id: b6Check, p_method: "ar", p_amount: chk!.total, p_pay_group: "A", p_tendered: null, p_idem_key: randomUUID() });
      await m.rpc("check_close", { p_check_id: b6Check, p_idem_key: randomUUID() });
      const { data: rv } = await m.from("receivables").select("id").eq("check_id", b6Check).single();
      b6Recv = rv!.id as string;
      const { data: acId, error: eCol } = await m.rpc("receivable_collect", { p_receivable_id: b6Recv, p_biz_date: "2020-03-16", p_method: "cash", p_note: null, p_idem_key: randomUUID() });
      check("B6（準備）manager receivable_collect 成功（ar_collections 生成）", !eCol && typeof acId === "string", eCol?.message);

      // manager 対照＝可視（≥1）
      const { data: mRecv } = await m.from("receivables").select("id").eq("id", b6Recv);
      check("B6 manager receivables 可視（対照・≥1）", (mRecv ?? []).length >= 1, `got ${(mRecv ?? []).length}`);
      const { data: mAc } = await m.from("ar_collections").select("id").eq("id", acId as string);
      check("B6 manager ar_collections 可視（対照・≥1）", (mAc ?? []).length >= 1, `got ${(mAc ?? []).length}`);

      // ★cast=0行（案4-A 是正・pattern2 復帰）
      const ca = await signIn("castA1a");
      const { data: cRecv, error: eCR } = await ca.from("receivables").select("id");
      check("B6 ★cast receivables SELECT = 0行（案4-A・pattern2 復帰）", !eCR && (cRecv ?? []).length === 0, eCR?.message ?? `got ${(cRecv ?? []).length}`);
      const { data: cAc, error: eCA } = await ca.from("ar_collections").select("id");
      check("B6 cast ar_collections SELECT = 0行", !eCA && (cAc ?? []).length === 0, eCA?.message ?? `got ${(cAc ?? []).length}`);
      await ca.auth.signOut();
    } finally {
      if (b6Recv) await admin.from("ar_collections").delete().eq("receivable_id", b6Recv);
      if (b6Check) {
        await admin.from("receivables").delete().eq("check_id", b6Check);
        for (const tbl of ["check_cast_backs", "check_nominations", "payments", "check_lines", "check_seats"]) {
          await admin.from(tbl).delete().eq("check_id", b6Check);
        }
        await wipeStockTrig(admin); // mig0061: 自 fixture の sale/sale_remove/void_recredit を掃く
        await admin.from("checks").delete().eq("id", b6Check);
      }
    }
  }

  // F1b: void 連動（open 売掛→voided・幻影バック消滅・settled 拒否・open→void）
  {
    const c = await signIn("managerA1");
    // check2: ar 込みで close → void → 連動確認
    const { data: check2 } = await c.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "jonai" });
    check2Id = check2 as string;
    await c.rpc("check_set_nominations", { p_check_id: check2, p_nominations: [{ cast_id: castIdA, weight: 1, nom_kind: "jonai", is_dohan: false }] });
    await c.rpc("check_add_line", { p_check_id: check2, p_product_id: productId, p_qty: 2, p_kind: null, p_pay_group: "A", p_name: null, p_unit_price: null });
    await c.rpc("check_pay", { p_check_id: check2, p_method: "ar", p_amount: 3300, p_pay_group: "A", p_tendered: null, p_idem_key: randomUUID() });
    await c.rpc("check_close", { p_check_id: check2, p_idem_key: randomUUID() });
    const { data: b2 } = await c.from("check_cast_backs").select("id").eq("check_id", check2);
    check("F1b check2 close で backs 生成", (b2 ?? []).length === 1, `got ${(b2 ?? []).length}`);
    const { error: eV2 } = await c.rpc("check_void", { p_check_id: check2, p_reason: "検証取消" });
    check("F1b closed→void 成功", !eV2, eV2?.message);
    const { data: chk2 } = await c.from("checks").select("status").eq("id", check2).single();
    const { data: recv2 } = await c.from("receivables").select("status").eq("check_id", check2);
    const { data: b2after } = await c.from("check_cast_backs").select("id").eq("check_id", check2);
    check("F1b void で status=void", chk2?.status === "void");
    check("F1b void 連動: 売掛 open→voided", (recv2 ?? []).length === 1 && recv2?.[0]?.status === "voided", JSON.stringify(recv2));
    check("F1b void で幻影バック消滅（0行）", (b2after ?? []).length === 0, `got ${(b2after ?? []).length}`);

    // check3: 回収済み売掛は void 拒否
    const { data: check3 } = await c.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
    check3Id = check3 as string;
    await c.rpc("check_add_line", { p_check_id: check3, p_product_id: productId, p_qty: 1, p_kind: null, p_pay_group: "A", p_name: null, p_unit_price: null });
    await c.rpc("check_pay", { p_check_id: check3, p_method: "ar", p_amount: 1600, p_pay_group: "A", p_tendered: null, p_idem_key: randomUUID() });
    await c.rpc("check_close", { p_check_id: check3, p_idem_key: randomUUID() });
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error: eCol } = await admin.from("receivables").update({ status: "collected" }).eq("check_id", check3);
    check("F1b（準備）売掛を collected に", !eCol, eCol?.message);
    const { error: eV3 } = await c.rpc("check_void", { p_check_id: check3, p_reason: "検証" });
    check("F1b 回収済み売掛あり＝void 拒否", !!eV3?.message?.includes("receivable settled"), eV3?.message ?? "通ってしまった");

    // check4: 空 open → void（誤開卓の解放）
    const { data: check4 } = await c.rpc("check_open", { p_seat_id: seatId, p_people: null, p_nom_type: "free" });
    check4Id = check4 as string;
    const { error: eV4 } = await c.rpc("check_void", { p_check_id: check4, p_reason: "誤って開けた" });
    const { data: chk4 } = await c.from("checks").select("status").eq("id", check4).single();
    check("F1b 空 open→void 成功（卓解放）", !eV4 && chk4?.status === "void", eV4?.message ?? chk4?.status);
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F1d: 勤怠・シフト（cast セルフ／盲目記録／decide 自動生成／パターン1・2）（mig0008/0009）
  // ══════════════════════════════════════════════════════════
  let wishId = "";
  // ★0277（裁定589-d・590 Q1〜Q4・12/8 R2-V の張り替え＝verify_after_0277.patch）: shift_wish_submit は「今日（営業日）より前は 'past date'・来月の末日より後は 'too far ahead'・
  //   休みは締切（既定 3 日前 21:00）を過ぎたら 'off deadline passed'」＝固定の 2026-07-15／07-16（今は過去）では希望が出せない。希望の 2 件は来月の 5 日（出勤）と 6 日（休み）で出す
  //   （A1 の締め 06:00 の営業日の来月＝来月の 5／6 日は今日から 5 日以上先＝休みの締切の前）。打刻・連絡（attendance）・shift_set の拒否は今のまま 07-15。生成物は段の終わりに消す（来月に残さない）。
  const F1D_BIZ = new Date(Date.now() + 3 * 3600_000);
  const F1D_YMD = (d: number) => new Date(Date.UTC(F1D_BIZ.getUTCFullYear(), F1D_BIZ.getUTCMonth() + 1, d)).toISOString().slice(0, 10);
  const F1D_W = F1D_YMD(5), F1D_OFF = F1D_YMD(6);
  {
    // ★0103 追随（裁定E）: 本段は castA1a の 07-15 に wish→decide→shift を作る。0103 の
    //   duplicate wish／shifts_cast_date_key により前 run の残骸があると2回目が赤になるため、
    //   実行前に対象日付の生成物を admin で掃除する（07-15=F1d・07-16=F1d-SD の専用日）。
    {
      const adm = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: stA1 } = await adm.from("stores").select("id").eq("name", STORE_A1).single();
      await adm.from("shifts").delete().eq("store_id", stA1!.id).in("date", ["2026-07-15", "2026-07-16", F1D_W, F1D_OFF]);
      await adm.from("shift_wishes").delete().eq("store_id", stA1!.id).in("date", ["2026-07-15", "2026-07-16", F1D_W, F1D_OFF]);
      // ★教訓125（2026-10-29）の前提（fixture の 7 月の期間を open に戻す＝期間の柵 period_not_open の対策）は ★0277（12/8 R2-V）で外した＝受付が期間を見ない。
      //   代わりの前提＝出す日が受付の範囲（今日〜来月の末日）の中にある（来月の 5 日・6 日）
      const today1 = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
      check("F1d 前提＝希望の日（来月の 5 日・6 日）は今日（営業日）より後で来月の中（受付の範囲・休みは締切の前）", F1D_W > today1 && F1D_OFF > F1D_W && F1D_OFF.slice(0, 7) === F1D_W.slice(0, 7), `${today1}・${F1D_W}・${F1D_OFF}`);
    }
    // ── castA1a: セルフ経路 ──
    const c = await signIn("castA1a");
    // 希望提出（自分のみ・26:00 の 24h 超表記）
    const { data: w1, error: eW } = await c.rpc("shift_wish_submit", { p_date: F1D_W, p_start_hm: "20:00", p_end_hm: "26:00" }); /* ★0277: 来月の 5 日 */ // ★0160: 4 引数（p_kind default 'work'）＝3 引数呼出は同値
    check("F1d wish_submit 成功", !eW && typeof w1 === "string", eW?.message);
    wishId = w1 as string;
    // ★0160（裁定326-7／追補2-4）: p_kind 省略＝'work'・時刻はそのまま・off 希望は時刻 null（rls 面は cast 自身の行が読める）
    const { data: wk } = await c.from("shift_wishes").select("kind, start_hm, end_hm").eq("id", wishId).maybeSingle();
    check("F1d ★0160 shift_wishes.kind＝'work'（p_kind 省略の既定）・時刻不変", wk?.kind === "work" && wk?.start_hm === "20:00" && wk?.end_hm === "26:00", JSON.stringify(wk));
    const { data: wOff, error: eOff } = await c.rpc("shift_wish_submit", { p_date: F1D_OFF, p_start_hm: null, p_end_hm: null, p_kind: "off" }); /* ★0277: 来月の 6 日（締切の前） */
    const { data: wkOff } = await c.from("shift_wishes").select("kind, start_hm, end_hm").eq("id", wOff as string).maybeSingle();
    check("F1d ★0160 off 希望（p_kind 'off'・時刻 null）が提出でき kind='off'・時刻 null で読める", !eOff && wkOff?.kind === "off" && wkOff?.start_hm === null && wkOff?.end_hm === null, eOff?.message ?? JSON.stringify(wkOff));
    if (typeof wOff === "string") { // off 希望は 07-16（F1d-SD 専用日）に残さない＝即消す（後段の shift_set／attendance_set と無関係にする）
      const adm2 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
      await adm2.from("shift_wishes").delete().eq("id", wOff);
    }
    // 管理系 RPC は cast から forbidden（punch_proxy / attendance_set / shift_set / wish_decide）
    const { error: eD } = await c.rpc("shift_wish_decide", { p_wish_id: wishId, p_accept: true });
    check("F1d cast から wish_decide 拒否", !!eD?.message?.includes("forbidden"), eD?.message ?? "通ってしまった");
    const { error: ePr } = await c.rpc("punch_proxy", { p_cast_id: castIdB, p_type: "in", p_note: null });
    check("F1d cast から punch_proxy 拒否", !!ePr?.message?.includes("forbidden"), ePr?.message ?? "通ってしまった");
    const { error: eAs } = await c.rpc("attendance_set", { p_cast_id: castIdB, p_date: "2026-07-15", p_status: "shukkin", p_eta: null, p_reason: null });
    check("F1d cast から attendance_set 拒否", !!eAs?.message?.includes("forbidden"), eAs?.message ?? "通ってしまった");
    const { error: eSs } = await c.rpc("shift_set", { p_id: null, p_cast_id: castIdA, p_date: "2026-07-15", p_start_hm: "20:00", p_end_hm: "26:00", p_status: "planned" });
    check("F1d cast から shift_set 拒否", !!eSs?.message?.includes("forbidden"), eSs?.message ?? "通ってしまった");

    // ★0161（裁定327）: 順序検査＝in-in は 2 度目が 'already in'（0008 決定1「盲目記録」は退役・拒否は行を残さない）
    const { data: p1 } = await c.rpc("punch_self", { p_type: "in", p_lat: null, p_lng: null });
    const { data: p2, error: eP2 } = await c.rpc("punch_self", { p_type: "in", p_lat: 35.66, p_lng: 139.7 });
    check("F1d punch_self in→in: 1 回目成功・2 回目 'already in'（裁定327）", typeof p1 === "string" && p2 == null && !!eP2?.message?.includes("already in"), eP2?.message ?? "通ってしまった");
    const { data: myPunches } = await c.from("punches").select("id, type, cast_id").in("id", [p1]);
    check("F1d in は 1 行だけ記録（拒否は残さない）", (myPunches ?? []).length === 1 && (myPunches ?? []).every((r) => r.type === "in"));
    // ★掃除（教訓30 の一般則・2026-09-01 実測）: punch_self の当日打刻を残すと、暦が9月に入った時点で
    //   payroll スイートの P=2026-09 窓に入り「F2c-2 P（完全期間）は blockers 無し」を no_tax で汚染する
    //   （8月中は無症状の時限装置）。作った2行はその場で消す（billing 段47-3 は created.punches で掃除済みの前例）。
    {
      const adminP = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      await adminP.from("punches").delete().in("id", [p1 as string]);
    }

    // attendance_set_self: late+eta OK・shukkin は拒否（連絡は late/absent のみ）
    const { error: eL } = await c.rpc("attendance_set_self", { p_date: "2026-07-15", p_status: "late", p_eta: "25:30", p_reason: "電車遅延" });
    check("F1d attendance_set_self late+eta 成功", !eL, eL?.message);
    const { error: eSh } = await c.rpc("attendance_set_self", { p_date: "2026-07-15", p_status: "shukkin", p_eta: null, p_reason: null });
    check("F1d attendance_set_self shukkin 拒否", !!eSh?.message?.includes("bad status"), eSh?.message ?? "通ってしまった");

    // punches の authenticated 直 INSERT 遮断（grant 面）
    const { error: eIns } = await c.from("punches").insert({ org_id: "00000000-0000-0000-0000-000000000000", store_id: "00000000-0000-0000-0000-000000000000", cast_id: castIdA, type: "in" });
    check("F1d punches 直 INSERT 遮断", !!eIns?.message?.includes("permission denied"), eIns?.message ?? "実行できてしまった");

    // staffing_needs は cast 0行（パターン2）
    const { data: needs } = await c.from("staffing_needs").select("id");
    check("F1d castA1a staffing_needs = 0行（パターン2）", (needs ?? []).length === 0, `got ${(needs ?? []).length}`);
    await c.auth.signOut();
  }
  {
    // ── castA1b: 他 cast の行は見えない・触れない ──
    const c = await signIn("castA1b");
    const { data: wishes } = await c.from("shift_wishes").select("id");
    check("F1d castA1b から castA1a の wish 不可視（0行）", (wishes ?? []).every((w) => w.id !== wishId) && (wishes ?? []).length === 0, `got ${(wishes ?? []).length}`);
    const { data: punches } = await c.from("punches").select("id");
    check("F1d castA1b から castA1a の punches 不可視（0行）", (punches ?? []).length === 0, `got ${(punches ?? []).length}`);
    const { error: eWd } = await c.rpc("shift_wish_withdraw", { p_wish_id: wishId });
    check("F1d 他 cast の wish 取り下げ拒否", !!eWd?.message?.includes("forbidden"), eWd?.message ?? "通ってしまった");
    await c.auth.signOut();
  }
  {
    // ── managerA1: decide 自動生成・二重生成防止・staffing ──
    const c = await signIn("managerA1");
    const { data: shiftId, error: eDec } = await c.rpc("shift_wish_decide", { p_wish_id: wishId, p_accept: true });
    check("F1d wish_decide(accept) が shifts を自動生成", !eDec && typeof shiftId === "string", eDec?.message);
    if (!shiftId) throw new Error(`F1d: shift が作れなかった＝以降の段は検査できない（wish_submit: ${wishId ? "ok" : "失敗"}・decide: ${eDec?.message ?? "null"}）`); // ★教訓125: null で TypeError に落とさず原因を出して止める
    const { data: sRow } = await c.from("shifts").select("status, wish_id, cast_id, start_hm, end_hm").eq("id", shiftId).single();
    check("F1d 生成 shift = planned・wish_id 来歴・内容一致",
      sRow?.status === "planned" && sRow?.wish_id === wishId && sRow?.cast_id === castIdA && sRow?.start_hm === "20:00" && sRow?.end_hm === "26:00",
      JSON.stringify(sRow));
    const { error: eDec2 } = await c.rpc("shift_wish_decide", { p_wish_id: wishId, p_accept: true });
    check("F1d 二重 decide = already decided", !!eDec2?.message?.includes("already decided"), eDec2?.message ?? "通ってしまった");
    // 部分ユニークの物理防止（service キーで直 INSERT を試みても弾かれる）
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: sFull } = await admin.from("shifts").select("org_id, store_id").eq("id", shiftId).single();
    const { error: eDup } = await admin.from("shifts").insert({
      org_id: sFull!.org_id, store_id: sFull!.store_id, cast_id: castIdA,
      date: F1D_W /* ★0277: 希望の日（来月の 5 日） */, start_hm: "20:00", end_hm: "26:00", status: "planned",
      wish_id: wishId, created_by: (await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single()).data!.id,
    });
    // ★0103 後は (cast_id,date) UNIQUE（shifts_cast_date_key）が先に当たることもある＝
    //   どちらの制約でも「物理で二重生成が不可能」という主旨は同じ（メッセージは duplicate/unique を含む）。
    check("F1d wish_id 部分ユニーク（or cast_date UNIQUE）で二重生成を物理防止", !!eDup?.message?.includes("duplicate") || !!eDup?.message?.includes("unique"), eDup?.message ?? "重複が通ってしまった");

    // staffing_needs upsert・manager 可視
    const { error: eN } = await c.rpc("set_staffing_need", { p_store_id: (await c.from("stores").select("id").eq("name", STORE_A1).single()).data!.id, p_dow: 5, p_required: 4 });
    check("F1d set_staffing_need 成功", !eN, eN?.message);
    const { data: needs } = await c.from("staffing_needs").select("dow, required");
    check("F1d manager が staffing_needs 可視", (needs ?? []).some((n) => n.dow === 5 && n.required === 4), JSON.stringify(needs));
    await c.auth.signOut();
    // ★0277（12/8 R2-V）: 希望と採用でできた店の仮は来月の日＝ほかの検査の来月に残さない（07-15 の時は過去の日なので残していた）。shifts→shift_wishes の FK 順
    await admin.from("shifts").delete().eq("wish_id", wishId);
    await admin.from("shift_wishes").delete().eq("id", wishId);
  }

  // ══════════════════════════════════════════════════════════
  // F1d-SD: シフト深部（mig0101/0102）＝shift_periods/shift_rules の cast 0行・proposed の可視性
  //   日付は F1d と同じ 2026-07-15（営業日実証済み）。生成物は admin で id 限定削除＝固定カウント非汚染。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    let sdPeriodId = ""; let sdShiftId = "";
    try {
      // managerA1: period 作成＋planned shift 作成→propose（proposed 行を用意）
      const c = await signIn("managerA1");
      // ★0103 追随: 常設 fixture（open 2026-07-01〜31）と重ねない＝本段の period は 2026-06 月
      //   （shift_periods_no_overlap＝EXCLUDE gist が同店の重複範囲を弾くため）。
      const { data: pid, error: eP } = await c.rpc("shift_period_set", {
        p_id: null, p_store_id: storeA1Id, p_start_date: "2026-06-01", p_end_date: "2026-06-30",
        p_wish_deadline: "2026-06-05", p_status: "draft",
      });
      check("F1d-SD shift_period_set(draft) 成功", !eP && typeof pid === "string", eP?.message);
      sdPeriodId = (pid as string) ?? "";
      // ★0103 追随: castIdA は F1d で 07-15 の shift（decide 生成）を保持＝同日は 'duplicate'。
      //   本段の専用日は 07-16（bh 未設定 org＝定休日判定は通す・冒頭掃除の対象に含めてある）。
      const { data: sid, error: eS } = await c.rpc("shift_set", {
        p_id: null, p_cast_id: castIdA, p_date: "2026-07-16", p_start_hm: "21:00", p_end_hm: "25:00", p_status: "planned",
      });
      check("F1d-SD shift_set(planned) 成功", !eS && typeof sid === "string", eS?.message);
      sdShiftId = (sid as string) ?? "";
      const { data: nProp, error: ePr } = await c.rpc("shift_propose", { p_shift_ids: [sdShiftId] });
      check("F1d-SD shift_propose 1件成功（planned→proposed）", !ePr && nProp === 1, ePr?.message ?? `got ${nProp}`);
      const { data: sRow } = await c.from("shifts").select("status").eq("id", sdShiftId).single();
      check("F1d-SD 行が proposed", sRow?.status === "proposed", sRow?.status);
      await c.auth.signOut();
    } finally { /* 掃除は下の finally 相当ブロックで（castA 検証後） */ }
    {
      // castA1a: 自分の proposed 行は見える（パターン1）・period/rules は 0行（パターン2）・管理 RPC は forbidden
      const c = await signIn("castA1a");
      const { data: mine } = await c.from("shifts").select("id, status").eq("id", sdShiftId);
      check("F1d-SD castA1a 自分の proposed 行が見える（パターン1）",
        (mine ?? []).length === 1 && mine![0].status === "proposed", JSON.stringify(mine));
      const { data: pRows } = await c.from("shift_periods").select("id");
      check("F1d-SD castA1a shift_periods = 0行（パターン2・行は実在する）", (pRows ?? []).length === 0, `got ${(pRows ?? []).length}`);
      const { data: rRows } = await c.from("shift_rules").select("id");
      check("F1d-SD castA1a shift_rules = 0行（パターン2）", (rRows ?? []).length === 0, `got ${(rRows ?? []).length}`);
      for (const [fn, args] of [
        ["shift_period_set", { p_id: null, p_store_id: storeA1Id, p_start_date: "2026-06-01", p_end_date: "2026-06-30", p_wish_deadline: null, p_status: "draft" }],
        ["shift_period_remove", { p_id: sdPeriodId }],
        ["shift_auto_apply", { p_period_id: sdPeriodId, p_wish_ids: [] }],
        ["shift_auto_clear", { p_period_id: sdPeriodId }],
        ["shift_rules_set", { p_store_id: storeA1Id, p_max_consec_days: 5, p_min_month_min: null }],
      ] as const) {
        const { error } = await c.rpc(fn, args as Record<string, unknown>);
        check(`F1d-SD cast から ${fn} 拒否`, !!error?.message?.includes("forbidden"), error?.message ?? "通ってしまった");
      }
      // ★shift_propose は行単位の集計検証＝ロール不成立を 'bad rows' に落とす設計（prosrc 実測）。
      //   'forbidden' ではなく件数のみ返す＝行の内容を明かさない拒否。実挙動どおりを assert。
      {
        const { error } = await c.rpc("shift_propose", { p_shift_ids: [sdShiftId] });
        check("F1d-SD cast から shift_propose 拒否（bad rows＝集計拒否・内容非開示）",
          !!error?.message?.includes("bad rows"), error?.message ?? "通ってしまった");
      }
      await c.auth.signOut();
    }
    {
      // castA1b: 他人の proposed 行は不可視＋shift_cast_confirm は forbidden（他人の行）
      const c = await signIn("castA1b");
      const { data: other } = await c.from("shifts").select("id").eq("id", sdShiftId);
      check("F1d-SD castA1b 他人の proposed 行 不可視（0行）", (other ?? []).length === 0, `got ${(other ?? []).length}`);
      const { error: eCf } = await c.rpc("shift_cast_confirm", { p_shift_id: sdShiftId });
      check("F1d-SD 他人の行へ shift_cast_confirm 拒否", !!eCf?.message?.includes("forbidden"), eCf?.message ?? "通ってしまった");
      await c.auth.signOut();
    }
    // 掃除（id 限定＝F1d 既存生成物・固定カウントに触れない）
    if (sdShiftId) await admin.from("shifts").delete().eq("id", sdShiftId);
    if (sdPeriodId) await admin.from("shift_periods").delete().eq("id", sdPeriodId);
  }

  // ══════════════════════════════════════════════════════════
  // F1f: ランキング RPC（順位/件数のみ・金額キー不在）＋ staff 開放（mig0011）
  // ※ F1e より前に置く（golden 伝票が void される前の closed 状態で件数ゴールデンを固定）
  // ══════════════════════════════════════════════════════════
  {
    const period = bizDateOf(new Date().toISOString(), "06:00").slice(0, 7);
    const RANK_KEYS = ["rank", "cast_id", "cast_name", "hon_count", "jonai_count", "dohan_count", "is_self"].sort();
    // ★279（mig cast_ranking_scope_279 の後・裁定559-6）: get_cast_ranking はキャストのログインに、店の設定どおりの行だけを返す（出さない＝0 行／自分の順位のみ＝自分の 1 行／上位も出す＝全員）。
    //   下のゴールデン（キャストに 2 行）は「上位も出す」の設定で見る。店 A1 の設定はこの段の中だけ書き換え、終わりに読んだ時の値へ戻す（finally）。書き換えるのは settings_json の 2 つの鍵だけ（ほかの鍵は読んだ値のまま）。
    const admin279 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: st279, error: eSt279 } = await admin279.from("stores").select("settings_json").eq("id", storeA1Id).single();
    if (eSt279 || !st279) throw new Error(`F1f 279: A1 の設定が読めない ${eSt279?.message ?? ""}`);
    const setRank279 = async (patch: Record<string, unknown>) => {
      const rest = Object.fromEntries(Object.entries((st279.settings_json ?? {}) as Record<string, unknown>).filter(([k]) => k !== "ranking" && k !== "ranking_show_others"));
      const { error } = await admin279.from("stores").update({ settings_json: { ...rest, ...patch } }).eq("id", storeA1Id);
      if (error) throw new Error(`F1f 279: 店の設定の書き換え ${error.message}`);
    };
    await setRank279({ ranking: "on", ranking_show_others: "on" });
    try {
    {
      const c = await signIn("castA1a");
      const { data: rows, error } = await c.rpc("get_cast_ranking", { p_store_id: storeA1Id, p_period: period });
      check("F1f ranking castA1a 呼び出し成功（2行）", !error && Array.isArray(rows) && rows.length === 2, error?.message ?? `got ${(rows ?? []).length}`);
      const rA = (rows ?? []).find((r: Record<string, unknown>) => r.cast_id === castIdA) as Record<string, unknown> | undefined;
      const rB = (rows ?? []).find((r: Record<string, unknown>) => r.cast_id === castIdB) as Record<string, unknown> | undefined;
      check("F1f ゴールデン castA1a: rank=1・hon=1・jonai=0・dohan=0",
        rA?.rank === 1 && rA?.hon_count === 1 && rA?.jonai_count === 0 && rA?.dohan_count === 0, JSON.stringify(rA));
      check("F1f ゴールデン castA1b: rank=2・hon=1", rB?.rank === 2 && rB?.hon_count === 1, JSON.stringify(rB));
      check("F1f is_self: 自分の行のみ true", rA?.is_self === true && rB?.is_self === false,
        JSON.stringify({ a: rA?.is_self, b: rB?.is_self }));
      // 金額キー不在の能動 assert（Object.keys 検査＋金額系パターン）
      const keys = Object.keys(rA ?? {}).sort();
      check("F1f 返却キー完全一致（7列のみ）", JSON.stringify(keys) === JSON.stringify(RANK_KEYS), keys.join(","));
      check("F1f 金額系キー不在", keys.every((k) => !/back|sales|amount|price|total|yen/i.test(k)), keys.join(","));
      // cast の他店 p_store_id は forbidden
      const admin2 = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data: stB } = await admin2.from("stores").select("id").eq("name", STORE_B1).single();
      const { error: eX } = await c.rpc("get_cast_ranking", { p_store_id: stB!.id, p_period: period });
      check("F1f cast の他店 ranking = forbidden", !!eX?.message?.includes("forbidden"), eX?.message ?? "通ってしまった");
      await c.auth.signOut();
    }
    {
      const b = await signIn("castA1b");
      const { data: rows } = await b.rpc("get_cast_ranking", { p_store_id: storeA1Id, p_period: period });
      const rA = (rows ?? []).find((r: Record<string, unknown>) => r.cast_id === castIdA) as Record<string, unknown> | undefined;
      const rB = (rows ?? []).find((r: Record<string, unknown>) => r.cast_id === castIdB) as Record<string, unknown> | undefined;
      check("F1f castA1b 視点: 自分 true・castA1a 行 false", rB?.is_self === true && rA?.is_self === false,
        JSON.stringify({ a: rA?.is_self, b: rB?.is_self }));
      await b.auth.signOut();
    }
    {
      const s = await signIn("staffA1");
      const { data: aid, error: eA } = await s.rpc("attendance_set", {
        p_cast_id: castIdA, p_date: "2026-07-16", p_status: "shukkin", p_eta: null, p_reason: null,
      });
      check("F1f staffA1 attendance_set 成功（台帳 #24 開放）", !eA && typeof aid === "string", eA?.message);
      // ★0196（2026-11-06 手貼り・裁定448 追加5／456 の 9）: punch_proxy は自店の staff にも開いた＝forbidden ではない（成功＝uuid・または順序検査 'already in' 等＝役割の柵は通っている）。作った行はその場で消す（教訓123）。
      const { data: pidP, error: eP } = await s.rpc("punch_proxy", { p_cast_id: castIdA, p_type: "in", p_note: null });
      check("F1f staffA1 punch_proxy＝自店の staff は forbidden ではない（★0196＝代わりに打刻）", (!eP && typeof pidP === "string") || (!!eP && !eP.message.includes("forbidden")), eP?.message ?? "ok");
      if (typeof pidP === "string") {
        const adminQ = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
        await adminQ.from("punches").delete().eq("id", pidP);
      }
      const { data: rows, error: eR } = await s.rpc("get_cast_ranking", { p_store_id: storeA1Id, p_period: period });
      check("F1f staffA1 ranking 自店成功", !eR && (rows ?? []).length === 2, eR?.message ?? `got ${(rows ?? []).length}`);
      await s.auth.signOut();
    }
    // ★279: 店の設定ごとの返り（キャストだけが絞られる・スタッフと店長は今までどおり全員）
    {
      type R279 = Record<string, unknown>;
      const a = await signIn("castA1a"), b = await signIn("castA1b"), st = await signIn("staffA1"), mg = await signIn("managerA1");
      const rank = async (c: typeof a, per = period) => { const { data, error } = await c.rpc("get_cast_ranking", { p_store_id: storeA1Id, p_period: per }); return { rows: (data ?? []) as R279[], err: error?.message ?? null }; };
      // ★279 h2（決めの問い 279-2＝はい・同じ mig）: 売上の順位 get_cast_sales_rank も、出さない店のキャストには 0 行（自分の順位のみ・上位も出す店は自分の 1 行・店長は全員・スタッフは forbidden＝今のまま）
      const sales = async (c: typeof a, per = period) => { const { data, error } = await c.rpc("get_cast_sales_rank", { p_store_id: storeA1Id, p_period: per }); return { rows: (data ?? []) as R279[], err: error?.message ?? null }; };
      // 自分の順位のみ（ranking on・ranking_show_others off）
      await setRank279({ ranking: "on", ranking_show_others: "off" });
      const sa = await rank(a), sb = await rank(b), ss = await rank(st), sm = await rank(mg);
      check("F1f 279 自分の順位のみ: castA1a は自分の 1 行だけ（rank=1・is_self・7 列のまま）", !sa.err && sa.rows.length === 1 && sa.rows[0].cast_id === castIdA && sa.rows[0].rank === 1 && sa.rows[0].is_self === true && JSON.stringify(Object.keys(sa.rows[0]).sort()) === JSON.stringify(RANK_KEYS), sa.err ?? JSON.stringify(sa.rows));
      check("F1f 279 自分の順位のみ: castA1b は自分の 1 行だけ・順位は全員の中の 2 位のまま（絞ってから付け直さない）・件数も同じ（hon=1）", !sb.err && sb.rows.length === 1 && sb.rows[0].cast_id === castIdB && sb.rows[0].rank === 2 && sb.rows[0].hon_count === 1 && sb.rows[0].is_self === true, sb.err ?? JSON.stringify(sb.rows));
      check("F1f 279 自分の順位のみ: スタッフと店長は今までどおり全員（2 行・is_self は全部 false）", !ss.err && ss.rows.length === 2 && !sm.err && sm.rows.length === 2 && [...ss.rows, ...sm.rows].every((r) => r.is_self === false), ss.err ?? sm.err ?? `got ${ss.rows.length}/${sm.rows.length}`);
      const ya = await sales(a), yb = await sales(b), ys = await sales(st), ym = await sales(mg);
      check("F1f 279-2 自分の順位のみ: 売上の順位＝キャスト a・b は自分の 1 行（is_self）・店長は全員（2 行）・スタッフは forbidden（今のまま）", !ya.err && ya.rows.length === 1 && ya.rows[0].cast_id === castIdA && ya.rows[0].is_self === true && !yb.err && yb.rows.length === 1 && yb.rows[0].cast_id === castIdB && !ym.err && ym.rows.length === 2 && !!ys.err?.includes("forbidden"), ya.err ?? yb.err ?? ym.err ?? `got ${ya.rows.length}/${yb.rows.length}/${ym.rows.length} staff=${ys.err}`);
      // 出さない（字の 'off'／鍵が無い／字の 'on' でない値＝真偽値の true）
      const offs: [string, Record<string, unknown>][] = [["ranking が字の off（ranking_show_others は on）", { ranking: "off", ranking_show_others: "on" }], ["鍵が無い（既定）", {}], ["真偽値の true（字の on でない）", { ranking: true, ranking_show_others: true }]];
      for (const [nm, patch] of offs) {
        await setRank279(patch);
        const oa = await rank(a), ob = await rank(b), os = await rank(st), om = await rank(mg);
        check(`F1f 279 出さない（${nm}）: キャストは 0 行（エラーにはしない）`, !oa.err && oa.rows.length === 0 && !ob.err && ob.rows.length === 0, oa.err ?? ob.err ?? `got ${oa.rows.length}/${ob.rows.length}`);
        check(`F1f 279 出さない（${nm}）: スタッフと店長は今までどおり全員（2 行）`, !os.err && os.rows.length === 2 && !om.err && om.rows.length === 2, os.err ?? om.err ?? `got ${os.rows.length}/${om.rows.length}`);
        const za = await sales(a), zb = await sales(b), zm = await sales(mg);
        check(`F1f 279-2 出さない（${nm}）: 売上の順位＝キャストは 0 行（エラーにしない）・店長は今までどおり全員（2 行）`, !za.err && za.rows.length === 0 && !zb.err && zb.rows.length === 0 && !zm.err && zm.rows.length === 2, za.err ?? zb.err ?? zm.err ?? `got ${za.rows.length}/${zb.rows.length}/${zm.rows.length}`);
      }
      // 出さない店でも、今ある柵の順は同じ（期の形が先）
      const bp = await rank(a, "2026-13");
      check("F1f 279 出さない店でも 'bad period' は前と同じ（柵の順は変えていない）", !!bp.err?.includes("bad period"), bp.err ?? "通ってしまった");
      const bq = await sales(a, "2026-13");
      check("F1f 279-2 出さない店でも売上の順位の 'bad period' は前と同じ（柵の順は変えていない）", !!bq.err?.includes("bad period"), bq.err ?? "通ってしまった");
      await a.auth.signOut(); await b.auth.signOut(); await st.auth.signOut(); await mg.auth.signOut();
    }
    } finally {
      // ★279: 店 A1 の設定を読んだ時の値に戻す（残さない＝教訓123）
      const { error: eBack } = await admin279.from("stores").update({ settings_json: st279.settings_json }).eq("id", storeA1Id);
      const { data: now279 } = await admin279.from("stores").select("settings_json").eq("id", storeA1Id).single();
      check("F1f 279 店 A1 の設定を元に戻した", !eBack && JSON.stringify(now279?.settings_json) === JSON.stringify(st279.settings_json), eBack?.message ?? JSON.stringify(now279?.settings_json));
    }
  }

  // ══════════════════════════════════════════════════════════
  // F2a-2: cast 日次売上集計（mig0014・cast_sales_aggregate/get_cast_sales）
  // ★F1e より前に配置（F1e 末尾で golden を void するため・golden は closed 非 void が前提）。
  // §7-1: golden A:B=6:4 → A{37900×.6＋16500×.6=32640} B{21760}・Σ=54400=checks.total 恒等。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const cutoff = "06:00";
    const bizDate = bizDateOf(new Date().toISOString(), cutoff);
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgAId = orgRow!.org_id as string;

    // 再実行冪等: 本節の遺物（3-way check とその子行・castC）を admin で除去
    const cleanup3way = async () => {
      // 3-way check は castC 参加で識別（誤削除防止・golden 等は castC を含まない）
      const { data: cc } = await admin.from("casts").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-castC");
      const ccId = cc?.[0]?.id as string | undefined;
      if (ccId) {
        const { data: twNoms } = await admin.from("check_nominations").select("check_id").eq("cast_id", ccId);
        const twIds = (twNoms ?? []).map((r) => r.check_id as string);
        for (const id of twIds) {
          for (const tbl of ["check_cast_backs", "check_nominations", "payments", "check_lines"]) {
            await admin.from(tbl).delete().eq("check_id", id);
          }
          await wipeStockTrig(admin); // mig0061: 自 fixture の sale/sale_remove/void_recredit を掃く
          await admin.from("checks").delete().eq("id", id);
        }
        await admin.from("casts").delete().eq("id", ccId);
      }
    };
    await cleanup3way();

    // ── ① golden ゴールデン（manager で get_cast_sales）──
    const m = await signIn("managerA1");
    const { data: gRows, error: eG } = await m.rpc("get_cast_sales", {
      p_store_id: storeA1Id, p_from: bizDate, p_to: bizDate,
    });
    check("F2a-2 get_cast_sales 成功（manager）", !eG && Array.isArray(gRows), eG?.message);
    type SalesRow = { cast_id: string; biz_date: string; sales: number; hon: number; jonai: number; dohan: number };
    const rows = (gRows ?? []) as SalesRow[];
    const rA = rows.find((r) => r.cast_id === castIdA);
    const rB = rows.find((r) => r.cast_id === castIdB);
    check("F2a-2 ゴールデン castA1a sales=32,640（37900×.6＋16500×.6）", rA?.sales === 32_640, `got ${rA?.sales}`);
    check("F2a-2 ゴールデン castA1b sales=21,760（37900×.4＋16500×.4）", rB?.sales === 21_760, `got ${rB?.sales}`);
    const sigmaSales = rows.reduce((s, r) => s + r.sales, 0);
    check("F2a-2 Σ cast 売上=54,400＝checks.total 恒等", sigmaSales === 54_400, `got ${sigmaSales}`);
    // void 除外: check2（jonai・castA1a・due 3,300・voided）が castA1a に不算入
    //   （含まれていれば 32,640+3,300=35,940 になる）
    check("F2a-2 void 除外（check2 の 3,300 が castA1a に不算入）", rA?.sales === 32_640, `got ${rA?.sales}`);
    // フリー卓非帰属: check3（free・due 1,600・closed）が誰にも帰属しない
    //   → Σ cast 売上 54,400 に 1,600 は含まれない（含まれれば 56,000）
    check("F2a-2 フリー卓非帰属（check3 の 1,600 が Σ に不算入）", sigmaSales === 54_400, `got ${sigmaSales}`);
    // D9a カウント列（golden は hon・伝票単位で A/B とも hon=1）
    check("F2a-2 D9a カウント: castA1a hon=1/jonai=0/dohan=0", rA?.hon === 1 && rA?.jonai === 0 && rA?.dohan === 0, JSON.stringify(rA));
    check("F2a-2 D9a カウント: castA1b hon=1", rB?.hon === 1, JSON.stringify(rB));

    // ── TS/DB 同値（golden 単独・sales-alloc 鏡像）──
    // ★0119/裁定105: 鏡像の種別はキャスト行 nomKind/isDohan（nomType 撤去＝DB counts_by_day と同じ行起点）
    const goldenMirror: AllocCheck = {
      checkId: goldenCheckId, bizDate,
      groupDues: [{ payGroup: "A", due: 37_900 }, { payGroup: "B", due: 16_500 }],
      noms: [{ castId: castIdA, weight: 6, position: 0, nomKind: "hon", isDohan: false },
             { castId: castIdB, weight: 4, position: 1, nomKind: "hon", isDohan: false }],
    };
    const mir = allocCastSales([goldenMirror]);
    const mA = mir.find((r) => r.castId === castIdA);
    const mB = mir.find((r) => r.castId === castIdB);
    check("F2a-2 TS/DB 同値: 鏡像 castA1a（32,640/hon1）", mA?.sales === rA?.sales && mA?.hon === rA?.hon, JSON.stringify(mA));
    check("F2a-2 TS/DB 同値: 鏡像 castA1b（21,760/hon1）", mB?.sales === rB?.sales && mB?.hon === rB?.hon, JSON.stringify(mB));

    // ── ★裁定105: 混在 fixture の鏡像カウント（hon+jonai／dohan+jonai）＝行 nom_kind/is_dohan 起点・
    //    weight（％）非依存・dohan は別軸。DB 側の混在同値は verify-nox-r2b (2)(6) が実 RPC で係留済み。──
    const mixHJ = allocCastSales([{ checkId: "mix-hj", bizDate,
      groupDues: [{ payGroup: "A", due: 1_000 }],
      noms: [{ castId: "cH", weight: 3, position: 0, nomKind: "hon", isDohan: false },
             { castId: "cJ", weight: 1, position: 1, nomKind: "jonai", isDohan: false }] }]);
    const hjH = mixHJ.find((r) => r.castId === "cH"), hjJ = mixHJ.find((r) => r.castId === "cJ");
    check("F2a-2 ★鏡像混在 hon+jonai: 各自の種別で1件（weight 3:1 は本数に影響しない）",
      hjH?.hon === 1 && hjH?.jonai === 0 && hjH?.dohan === 0
      && hjJ?.jonai === 1 && hjJ?.hon === 0 && hjJ?.dohan === 0, JSON.stringify(mixHJ));
    check("F2a-2 ★鏡像混在 hon+jonai: 金額按分の分母は伝票内全行（750/250）",
      hjH?.sales === 750 && hjJ?.sales === 250, JSON.stringify(mixHJ));
    const mixDJ = allocCastSales([{ checkId: "mix-dj", bizDate,
      groupDues: [{ payGroup: "A", due: 1_000 }],
      noms: [{ castId: "cD", weight: 1, position: 0, nomKind: "free", isDohan: true },
             { castId: "cJ2", weight: 1, position: 1, nomKind: "jonai", isDohan: true }] }]);
    const djD = mixDJ.find((r) => r.castId === "cD"), djJ = mixDJ.find((r) => r.castId === "cJ2");
    check("F2a-2 ★鏡像混在 dohan+jonai: dohan は別軸（jonai∧同伴＝両方1件・free∧同伴＝dohan のみ1件）",
      djD?.dohan === 1 && djD?.hon === 0 && djD?.jonai === 0
      && djJ?.jonai === 1 && djJ?.dohan === 1 && djJ?.hon === 0, JSON.stringify(mixDJ));

    // ── allocDue の Σ保存恒等（単体）──
    const twoWay = allocDue(37_900, goldenMirror.noms);
    check("F2a-2 allocDue Σ保存（37,900）", twoWay.reduce((s, x) => s + x.part, 0) === 37_900);
    const three = allocDue(1_600, [
      { castId: "c1", weight: 1, position: 0 },
      { castId: "c2", weight: 1, position: 1 },
      { castId: "c3", weight: 1, position: 2 },
    ]);
    check("F2a-2 allocDue 3-way 剰余（534/533/533・+1 は position 最小）",
      three[0].part === 534 && three[1].part === 533 && three[2].part === 533, JSON.stringify(three));
    check("F2a-2 allocDue 3-way Σ保存（1,600）", three.reduce((s, x) => s + x.part, 0) === 1_600);

    // ── ② 3-way 剰余の DB 実測（castC を admin 作成 → 1:1:1・due 1,600）──
    const { data: ccIns } = await admin.from("casts").insert({
      org_id: orgAId, store_id: storeA1Id, name: "NOX-VERIFY-castC", is_active: true,
    }).select("id").single();
    const castIdC = ccIns!.id as string;
    const { data: twId } = await m.rpc("check_open", { p_seat_id: seatId, p_people: 3, p_nom_type: "hon" });
    // seat 上に既存 open があると同一 id が返る恐れ→ golden 等は closed 済みなので新規 open される
    await m.rpc("check_set_nominations", {
      p_check_id: twId,
      p_nominations: [{ cast_id: castIdA, weight: 1, nom_kind: "hon", is_dohan: false }, { cast_id: castIdB, weight: 1, nom_kind: "hon", is_dohan: false }, { cast_id: castIdC, weight: 1, nom_kind: "hon", is_dohan: false }],
    });
    // group due=1,600 ← bx=1,500・サ料10%→1,650・round_unit100 down→1,600
    await m.rpc("check_add_line", { p_check_id: twId, p_product_id: null, p_qty: 1, p_kind: "set", p_pay_group: "A", p_name: "3way", p_unit_price: 1_500 });
    await m.rpc("check_pay", { p_check_id: twId, p_method: "cash", p_amount: 1_600, p_pay_group: "A", p_tendered: 1_600, p_idem_key: randomUUID() });
    await m.rpc("check_close", { p_check_id: twId, p_idem_key: randomUUID() });

    const { data: gRows2 } = await m.rpc("get_cast_sales", { p_store_id: storeA1Id, p_from: bizDate, p_to: bizDate });
    const rows2 = (gRows2 ?? []) as SalesRow[];
    const r2A = rows2.find((r) => r.cast_id === castIdA);
    const r2B = rows2.find((r) => r.cast_id === castIdB);
    const r2C = rows2.find((r) => r.cast_id === castIdC);
    // +1 が position 最小（castA1a）に付く＝ A は golden 32,640 + 534、B は 21,760 + 533、C は 533
    check("F2a-2 3-way 剰余 DB: castA1a += 534（+1 は position 最小）", (r2A?.sales ?? 0) === 32_640 + 534, `got ${r2A?.sales}`);
    check("F2a-2 3-way 剰余 DB: castA1b += 533", (r2B?.sales ?? 0) === 21_760 + 533, `got ${r2B?.sales}`);
    check("F2a-2 3-way 剰余 DB: castC = 533", (r2C?.sales ?? 0) === 533, `got ${r2C?.sales}`);
    check("F2a-2 3-way Σ保存（534+533+533=1,600 が全体に加算）",
      rows2.reduce((s, r) => s + r.sales, 0) === 54_400 + 1_600, `got ${rows2.reduce((s, r) => s + r.sales, 0)}`);

    // ── ③ 期間ガード負アンカー（93日超 → 'bad range'）──
    const { error: eRange } = await m.rpc("get_cast_sales", {
      p_store_id: storeA1Id, p_from: bizDate, p_to: addDays(bizDate, 93),
    });
    check("F2a-2 期間ガード（93日超＝bad range）", !!eRange?.message?.includes("bad range"), eRange?.message ?? "通ってしまった");
    await m.auth.signOut();

    // ── ④ D6a ロール分岐 ──
    const s = await signIn("staffA1");
    const { error: eStaff } = await s.rpc("get_cast_sales", { p_store_id: storeA1Id, p_from: bizDate, p_to: bizDate });
    check("F2a-2 D6a: staff get_cast_sales 拒否", !!eStaff?.message?.includes("forbidden"), eStaff?.message ?? "通ってしまった");
    await s.auth.signOut();

    const ca = await signIn("castA1a");
    const { data: caRows, error: eCa } = await ca.rpc("get_cast_sales", { p_store_id: storeA1Id, p_from: bizDate, p_to: bizDate });
    const caR = (caRows ?? []) as SalesRow[];
    check("F2a-2 D6a: cast は本人行のみ（1 cast・castA1a）",
      !eCa && caR.length >= 1 && caR.every((r) => r.cast_id === castIdA), eCa?.message ?? JSON.stringify(caR.map((r) => r.cast_id)));
    await ca.auth.signOut();

    const b = await signIn("managerB1");
    const { error: eB } = await b.rpc("get_cast_sales", { p_store_id: storeA1Id, p_from: bizDate, p_to: bizDate });
    check("F2a-2 D6a: 他 org manager 拒否", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
    await b.auth.signOut();

    // ── 後片付け（3-way check とその子行・castC を除去＝F1e cleanup とも二重で安全）──
    await cleanup3way();
  }

  // ══════════════════════════════════════════════════════════
  // F2a-3: 打刻突合の DB 結線（punch-io → matchPunches・mig 不要）
  // DB の生 punches/shifts/attendance（admin で punched_at 制御）→ 持ち上げ → lateN/absentN。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const cutoff = "06:00";
    const D = "2026-07-20"; // 固定営業日（seed と衝突しない未来日）
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgAId = orgRow!.org_id as string;
    const { data: mgrRow } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
    const mgrId = mgrRow!.id as string;

    // 再実行冪等: 当日の shifts/punches/attendance を admin 除去
    const wipe = async () => {
      await admin.from("shifts").delete().eq("store_id", storeA1Id).eq("date", D);
      await admin.from("attendance").delete().eq("store_id", storeA1Id).eq("date", D);
      // punches は当日の biz 窓（D 06:00 〜 D+1 06:00 JST）
      await admin.from("punches").delete().eq("store_id", storeA1Id)
        .gte("punched_at", `${D}T06:00:00+09:00`).lt("punched_at", `2026-07-21T06:00:00+09:00`);
    };
    await wipe();

    // 確定シフト2本（A=遅刻シナリオ・B=当欠シナリオ）
    for (const cid of [castIdA, castIdB]) {
      const { error: eSh } = await admin.from("shifts").insert({
        org_id: orgAId, store_id: storeA1Id, cast_id: cid, date: D,
        start_hm: "20:00", end_hm: "25:00", status: "confirmed", created_by: mgrId,
      });
      check(`F2a-3 shift 投入（${cid === castIdA ? "A" : "B"}）`, !eSh, eSh?.message);
    }
    // A の punch（in 20:30＝遅刻30・out 翌01:00）を punched_at 制御で投入。B は punch 無し＝当欠。
    const { error: ePin } = await admin.from("punches").insert([
      { org_id: orgAId, store_id: storeA1Id, cast_id: castIdA, punched_at: `${D}T20:30:00+09:00`, type: "in", source: "manager" },
      { org_id: orgAId, store_id: storeA1Id, cast_id: castIdA, punched_at: `2026-07-21T01:00:00+09:00`, type: "out", source: "manager" },
    ]);
    check("F2a-3 punch 投入（A: in 20:30 / out 翌01:00）", !ePin, ePin?.message);

    // DB から生行を読み、punch-io → matchPunches に通す（cast ごと）
    const runCast = async (cid: string) => {
      const { data: sh } = await admin.from("shifts").select("date, start_hm, end_hm").eq("store_id", storeA1Id).eq("cast_id", cid).eq("date", D);
      const { data: at } = await admin.from("attendance").select("date, status").eq("store_id", storeA1Id).eq("cast_id", cid).eq("date", D);
      const { data: pu } = await admin.from("punches").select("punched_at, type").eq("store_id", storeA1Id).eq("cast_id", cid)
        .gte("punched_at", `${D}T06:00:00+09:00`).lt("punched_at", `2026-07-21T06:00:00+09:00`).order("punched_at");
      const built = buildMatchInput({
        cutoffHm: cutoff,
        shifts: (sh ?? []) as ShiftRow[],
        attendance: (at ?? []) as AttendanceRow[],
        punches: (pu ?? []) as PunchRow[],
      });
      return matchPunches({ ...built, config: { close: "25:00" } });
    };

    const rA = await runCast(castIdA);
    check("F2a-3 DB 結線 A: 帰属 biz_date=D・in 20:30→late30", rA.days[0]?.bizDate === D && JSON.stringify(rA.days[0]?.raw.in) === JSON.stringify({ type: "late", min: 30, act: "20:30" }), JSON.stringify(rA.days[0]));
    check("F2a-3 DB 結線 A: lateN=1/absentN=0", rA.lateN === 1 && rA.absentN === 0, JSON.stringify([rA.lateN, rA.absentN]));

    const rB = await runCast(castIdB);
    check("F2a-3 DB 結線 B: shift 有り punch 無し→absent（absentN=1）", rB.absentN === 1 && rB.lateN === 0, JSON.stringify([rB.lateN, rB.absentN]));

    // attendance 適用（B に shukkin を入れると final ok に昇格＝S3 対応表の DB 結線）
    const { error: eAt } = await admin.from("attendance").insert({
      org_id: orgAId, store_id: storeA1Id, cast_id: castIdB, date: D, status: "shukkin", source: "staff",
    });
    check("F2a-3 attendance 投入（B: shukkin）", !eAt, eAt?.message);
    const rB2 = await runCast(castIdB);
    check("F2a-3 DB 結線 B: attendance shukkin で final ok・absentN=0", rB2.absentN === 0 && rB2.days[0]?.final.type === "ok", JSON.stringify(rB2.days[0]));

    await wipe();
  }

  // ══════════════════════════════════════════════════════════
  // F2b: 機密分離（cast_sensitive）＋税務（cast_tax_profiles）（mig0015）
  // T1a 物理封鎖（grant0）・T6a 権限分岐・全閲覧ログ・平文非リーク・null 消去検出・パターン2。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const auditCount = async (action: string, target: string): Promise<number> => {
      const { count } = await admin.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", action).eq("target", target);
      return count ?? 0;
    };
    const tgt = "cast_sensitive:" + castIdA;
    const denied = (e: { message?: string } | null) => !!e?.message?.includes("permission denied");
    const forbidden = (e: { message?: string } | null) => !!e?.message?.includes("forbidden");

    // ── manager: set 成功（採用時登録）・get 拒否（T6a）・直 SELECT 遮断・tax は可視 ──
    {
      const m = await signIn("managerA1");
      const { error: eSet } = await m.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: "田中玲奈", p_birthday: "1998-04-15", p_mynumber: null });
      check("F2b manager set_cast_sensitive 成功", !eSet, eSet?.message);
      const { error: eTax } = await m.rpc("set_cast_tax_profile", { p_cast_id: castIdA, p_mode: "委託", p_invoice: "免税", p_reg_no: null, p_reg_valid_from: null, p_reg_valid_to: null, p_reg_notified_on: null });
      check("F2b manager set_cast_tax_profile 成功", !eTax, eTax?.message);
      const { error: eGet } = await m.rpc("get_cast_sensitive", { p_cast_id: castIdA });
      check("F2b T6a: manager 自店 get_cast_sensitive 成功（★0193 ★2＝店長は自店の本名を読める）", !eGet, eGet?.message);
      const { error: eSel } = await m.from("cast_sensitive").select("cast_id").limit(1);
      check("F2b 物理封鎖: manager 直 SELECT permission denied（grant0）", denied(eSel), eSel?.message ?? "読めてしまった");
      const { data: tax } = await m.from("cast_tax_profiles").select("cast_id, mode").eq("cast_id", castIdA);
      check("F2b cast_tax_profiles: manager 可視（パターン2）", (tax ?? []).length === 1 && tax?.[0]?.mode === "委託", JSON.stringify(tax));
      await m.auth.signOut();
    }

    // ── owner: get 成功＋ログ+1・直 SELECT 遮断・平文非リーク・null 消去検出 ──
    {
      const o = await signIn("ownerA");
      const readBefore = await auditCount("read_cast_sensitive", tgt);
      const { data: g, error: eGet } = await o.rpc("get_cast_sensitive", { p_cast_id: castIdA });
      const grow = (g ?? [])[0] as { real_name?: string } | undefined;
      check("F2b T6a: owner get_cast_sensitive 成功（real_name 復元）", !eGet && grow?.real_name === "田中玲奈", eGet?.message ?? JSON.stringify(g));
      // ★起票#34: 判定は「+1 以上」。get_cast_sensitive は audit_log_write を return query の前で
      //   無条件に1回呼ぶ（同一トランザクション）ため、直前行で成功を assert した以上 delta=0 は
      //   「読んだのに残っていない」＝非計上バグであり、赤のまま残す（ここを握り潰さない）。
      //   delta=2 は POST の二重到達（dev 実測 64ラン中2回・0ms/1ms 間隔＝正常間隔 600-900ms の3桁外）で、
      //   read が2回起きて2行残った形＝「読むたび必ず残る」という本 assert の主旨は満たすため緑にする。
      //   ★実 delta を detail に出す（旧実装は第3引数が無く、赤になっても値が読めなかった）。
      const readDelta = (await auditCount("read_cast_sensitive", tgt)) - readBefore;
      check("F2b 全閲覧ログ: owner get で read_cast_sensitive +1以上", readDelta >= 1, `delta=${readDelta}`);
      const { error: eSel } = await o.from("cast_sensitive").select("cast_id").limit(1);
      check("F2b 物理封鎖: owner 直 SELECT permission denied（grant0）", denied(eSel), eSel?.message ?? "読めてしまった");
      // 平文非リーク: set の audit after_json は fields_changed のみ・実値を含まない
      const { data: aud } = await o.from("audit_logs").select("after_json").eq("action", "set_cast_sensitive").eq("target", tgt).order("at", { ascending: false }).limit(1);
      const after0 = aud?.[0]?.after_json as { fields_changed?: string[] } | null;
      check("F2b 平文非リーク: after_json に fields_changed のみ", Array.isArray(after0?.fields_changed) && !JSON.stringify(after0).includes("田中玲奈"), JSON.stringify(after0));
      // null 消去アンカー: 実値ありの行を null 上書き → fields_changed に real_name/birthday が載る
      await o.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: null, p_birthday: null, p_mynumber: null });
      const { data: audE } = await o.from("audit_logs").select("after_json").eq("action", "set_cast_sensitive").eq("target", tgt).order("at", { ascending: false }).limit(1);
      const erased = (audE?.[0]?.after_json as { fields_changed?: string[] } | null)?.fields_changed ?? [];
      check("F2b null 消去検出: fields_changed に real_name・birthday", erased.includes("real_name") && erased.includes("birthday"), JSON.stringify(erased));
      // 同値 upsert（既に null）→ fields_changed 空
      await o.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: null, p_birthday: null, p_mynumber: null });
      const { data: audS } = await o.from("audit_logs").select("after_json").eq("action", "set_cast_sensitive").eq("target", tgt).order("at", { ascending: false }).limit(1);
      const same = (audS?.[0]?.after_json as { fields_changed?: string[] } | null)?.fields_changed ?? ["x"];
      check("F2b 同値 upsert: fields_changed 空", same.length === 0, JSON.stringify(same));
      await o.auth.signOut();
    }

    // ── staff: get 拒否・直 SELECT 遮断 ──
    {
      const s = await signIn("staffA1");
      const { error: eGet } = await s.rpc("get_cast_sensitive", { p_cast_id: castIdA });
      check("F2b T6a: staff get_cast_sensitive 拒否", forbidden(eGet), eGet?.message ?? "通ってしまった");
      const { error: eSel } = await s.from("cast_sensitive").select("cast_id").limit(1);
      check("F2b 物理封鎖: staff 直 SELECT permission denied", denied(eSel), eSel?.message ?? "読めてしまった");
      await s.auth.signOut();
    }

    // ── cast: 本人のみ get 成功（自己閲覧もログ+1）・他人拒否・直 SELECT 遮断・tax 0行 ──
    {
      const ca = await signIn("castA1a");
      const readBefore = await auditCount("read_cast_sensitive", tgt);
      const { data: g, error: eSelf } = await ca.rpc("get_cast_sensitive", { p_cast_id: castIdA });
      check("F2b T6a: cast 本人 get 成功", !eSelf && (g ?? []).length === 1, eSelf?.message ?? JSON.stringify(g));
      // ★起票#34: owner 側と同じ判定（delta>=1・0 は赤・二重到達の 2 は緑）。根拠は上の owner ブロックの注記。
      const selfDelta = (await auditCount("read_cast_sensitive", tgt)) - readBefore;
      check("F2b 全閲覧ログ: cast 本人自己閲覧でも +1以上（例外なし）", selfDelta >= 1, `delta=${selfDelta}`);
      const { error: eOther } = await ca.rpc("get_cast_sensitive", { p_cast_id: castIdB });
      check("F2b T6a: cast 他人 get 拒否", forbidden(eOther), eOther?.message ?? "通ってしまった");
      const { error: eSel } = await ca.from("cast_sensitive").select("cast_id").limit(1);
      check("F2b 物理封鎖: cast 直 SELECT permission denied", denied(eSel), eSel?.message ?? "読めてしまった");
      const { data: tax } = await ca.from("cast_tax_profiles").select("cast_id").limit(1);
      check("F2b cast_tax_profiles: cast 0行（パターン2）", (tax ?? []).length === 0, `got ${(tax ?? []).length}`);
      await ca.auth.signOut();
    }

    // ── クロス org: managerB1 は org A の cast へ set/get 拒否・tax 0行 ──
    {
      const b = await signIn("managerB1");
      const { error: eG } = await b.rpc("get_cast_sensitive", { p_cast_id: castIdA });
      check("F2b クロス org: managerB1 get 拒否", forbidden(eG), eG?.message ?? "通ってしまった");
      const { error: eS } = await b.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: "x", p_birthday: null, p_mynumber: null });
      check("F2b クロス org: managerB1 set 拒否", forbidden(eS), eS?.message ?? "通ってしまった");
      const { error: eT } = await b.rpc("set_cast_tax_profile", { p_cast_id: castIdA, p_mode: "委託", p_invoice: null, p_reg_no: null, p_reg_valid_from: null, p_reg_valid_to: null, p_reg_notified_on: null });
      check("F2b クロス org: managerB1 tax set 拒否", forbidden(eT), eT?.message ?? "通ってしまった");
      const { data: tax } = await b.from("cast_tax_profiles").select("cast_id").eq("cast_id", castIdA);
      check("F2b クロス org: managerB1 tax 0行", (tax ?? []).length === 0, `got ${(tax ?? []).length}`);
      await b.auth.signOut();
    }
  }

  // ══════════════════════════════════════════════════════════
  // F2d: mynumber 暗号化往復・末尾4桁マスク・支払調書 service 復号・reg_no・payment_records（mig0021）
  // Vault 対称鍵 pgp_sym で set(平文)→enc→get_cast_mynumber(service)=平文一致を RPC 往復で係留。
  // masked は cast 本人のみ末尾4桁・full 平文は service_role 限定・封印(grant0)は暗号化後も不変。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgAId = orgRow!.org_id as string;
    const { data: mgrRow } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
    const actorId = mgrRow!.id as string;
    const forbidden = (e: { message?: string } | null) => !!e?.message?.includes("forbidden");
    const blocked = (e: { message?: string } | null) => !!e?.message?.includes("permission denied for function");

    const m = await signIn("managerA1");
    const owner = await signIn("ownerA");
    const ca = await signIn("castA1a");

    // ── ★0201f（2026-11-13・案 1）: 暗号文の往復＝アプリで暗号化（試験の鍵＝ここで作る・本番の鍵は使わない）→ set_cast_sensitive は暗号文だけを受ける → get_cast_mynumber(service) は暗号文を返す → アプリで復号 ──
    const MY = "123456789012"; // 仮マイナンバー（12桁・verify 専用）
    const KEYS = { keys: { test1: randomBytes(32).toString("base64") }, current: "test1" };
    const ENC = encryptMynumber(MY, castIdA, KEYS);
    const { error: ePlain } = await m.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: "田中玲奈", p_birthday: "1998-04-15", p_mynumber: MY });
    check("F2d ★0201f 平文 12 桁を RPC に直に渡す＝plaintext rejected", !!ePlain?.message?.includes("plaintext rejected"), ePlain?.message ?? "通ってしまった");
    const { error: eSet } = await m.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: "田中玲奈", p_birthday: "1998-04-15", p_mynumber: ENC });
    check("F2d set_cast_sensitive(暗号文＝アプリで暗号化) 成功（★0201f）", !eSet, eSet?.message);
    // get_cast_sensitive は mynumber_set boolean のみ（平文/enc は返さない）
    const { data: gs } = await owner.rpc("get_cast_sensitive", { p_cast_id: castIdA });
    const gsRow = ((gs ?? [])[0] ?? {}) as Record<string, unknown>;
    check("F2d get_cast_sensitive: mynumber_set=true・real_name 復元・平文/enc は非返却",
      gsRow.mynumber_set === true && gsRow.real_name === "田中玲奈" && !("mynumber_enc" in gsRow) && !("mynumber" in gsRow), JSON.stringify(gsRow));
    // service_role（admin）は暗号文を返す＝DB の中では平文に戻らない → アプリの鍵で戻る
    const { data: full, error: eFull } = await admin.rpc("get_cast_mynumber", { p_org_id: orgAId, p_actor: actorId, p_cast_id: castIdA });
    check("F2d 往復（★0201f）: get_cast_mynumber(service) は暗号文（nox1:test1:・12 桁の数字を含まない）→ アプリの鍵で平文一致",
      !eFull && full === ENC && !/\d{12}/.test(String(full)) && decryptMynumber(String(full), castIdA, KEYS) === MY, eFull?.message ?? `got ${String(full).slice(0, 12)}…`);
    // full は service_role 限定＝authenticated（manager）は BLOCKED
    const { error: eFullM } = await m.rpc("get_cast_mynumber", { p_org_id: orgAId, p_actor: actorId, p_cast_id: castIdA });
    check("F2d get_cast_mynumber(full) は service_role のみ＝manager BLOCKED", blocked(eFullM), eFullM?.message ?? "通ってしまった");
    // masked（★0201f＝service だけ・(p_org_id, p_actor, p_cast_id)）: 本人・自店の店長・管理者は暗号文（route が末尾 4 桁にする）・他のキャストは forbidden・authenticated は BLOCKED
    const uid = async (email: string) => ((await admin.from("users").select("id").eq("email", email).single()).data as { id: string }).id;
    const castAUser = await uid(FIXTURE_USERS.castA1a.email), castBUser = await uid(FIXTURE_USERS.castA1b.email), ownerUser = await uid(FIXTURE_USERS.ownerA.email);
    const masked = (actor: string, cast: string) => admin.rpc("get_cast_mynumber_masked", { p_org_id: orgAId, p_actor: actor, p_cast_id: cast });
    const mk1 = await masked(castAUser, castIdA), mk2 = await masked(actorId, castIdA), mk3 = await masked(ownerUser, castIdA), mk4 = await masked(castBUser, castIdA);
    check("F2d masked（★0201f・service）: 本人・自店の店長・管理者は暗号文 → 末尾 4 桁だけを出せる",
      [mk1, mk2, mk3].every((x) => !x.error && x.data === ENC) && mynumberMaskedOf(decryptMynumber(String(mk1.data), castIdA, KEYS)) === "********" + MY.slice(-4), JSON.stringify([mk1.error?.message, mk2.error?.message, mk3.error?.message]));
    check("F2d masked: 他のキャストは forbidden（本人 cast_id 限定）", forbidden(mk4.error), mk4.error?.message ?? "通ってしまった");
    const { error: eMaskAuth } = await ca.rpc("get_cast_mynumber_masked", { p_org_id: orgAId, p_actor: castAUser, p_cast_id: castIdA });
    check("F2d masked（★0201f）: authenticated（本人）からは呼べない＝BLOCKED（route だけ）", blocked(eMaskAuth), eMaskAuth?.message ?? "通ってしまった");
    // 他人の行に写した暗号文は戻らない（AAD＝cast_id）
    let aadNg = false; try { decryptMynumber(ENC, castIdB, KEYS); } catch { aadNg = true; }
    check("F2d ★0201f 他人の行に写した暗号文は戻らない（AAD）", aadNg);
    // ★封印不変: 暗号化後も cast_sensitive 直 SELECT は permission denied（grant0 維持）
    const { error: eSel } = await ca.from("cast_sensitive").select("cast_id").limit(1);
    check("F2d 封印不変: 暗号化後も cast 直 SELECT permission denied（grant0 維持）", !!eSel?.message?.includes("permission denied"), eSel?.message ?? "読めてしまった");

    // ── null=保持: real_name のみ更新（p_mynumber=null）で mynumber が消えない（誤消去防止）──
    const { error: eKeep } = await m.rpc("set_cast_sensitive", { p_cast_id: castIdA, p_real_name: "田中改名", p_birthday: "1998-04-15", p_mynumber: null });
    check("F2d null=保持 set 成功", !eKeep, eKeep?.message);
    const { data: full2 } = await admin.rpc("get_cast_mynumber", { p_org_id: orgAId, p_actor: actorId, p_cast_id: castIdA });
    check("F2d null=保持: p_mynumber=null の更新で mynumber は消えない（暗号文を温存）", full2 === ENC, `got ${String(full2).slice(0, 12)}…`);

    // ── ★get_cast_mynumber は呼ぶ度に read_cast_mynumber 監査（F2d 支払調書CSV が cast 人数分 audit する根拠）──
    const mynAuditCount = async (): Promise<number> => {
      const { count } = await admin.from("audit_logs")
        .select("id", { count: "exact", head: true })
        .eq("action", "read_cast_mynumber").eq("target", `cast_sensitive:${castIdA}`);
      return count ?? 0;
    };
    const beforeAudit = await mynAuditCount();
    await admin.rpc("get_cast_mynumber", { p_org_id: orgAId, p_actor: actorId, p_cast_id: castIdA });
    await admin.rpc("get_cast_mynumber", { p_org_id: orgAId, p_actor: actorId, p_cast_id: castIdA });
    const afterAudit = await mynAuditCount();
    check("F2d ★get_cast_mynumber は呼ぶ度に read_cast_mynumber 監査（+2＝支払調書CSV の人数分 audit 根拠）",
      afterAudit - beforeAudit === 2, `Δ${afterAudit - beforeAudit}`);

    // ── reg_no 形式チェック（^T[0-9]{13}$）──
    const { error: eBadReg } = await m.rpc("set_cast_tax_profile", { p_cast_id: castIdA, p_mode: "委託", p_invoice: "課税", p_reg_no: "T123", p_reg_valid_from: null, p_reg_valid_to: null, p_reg_notified_on: null });
    check("F2d reg_no 形式拒否（T+13桁でない → bad reg_no）", !!eBadReg?.message?.includes("bad reg_no"), eBadReg?.message ?? "通ってしまった");
    const { error: eOkReg } = await m.rpc("set_cast_tax_profile", { p_cast_id: castIdA, p_mode: "委託", p_invoice: "課税", p_reg_no: "T1234567890123", p_reg_valid_from: null, p_reg_valid_to: null, p_reg_notified_on: null });
    check("F2d reg_no 形式 OK（T+13桁 受理）", !eOkReg, eOkReg?.message);

    // ── payment_records: 部分支払い（Σ≤net）＋idem 冪等＋パターン1 cast 本人可視 ──
    {
      const { data: rcP } = await m.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2029-12" });
      const runP = ((rcP ?? [])[0] as { id: string }).id;
      const { error: eFinP } = await endedRuns(admin).rpc("payroll_finalize", {
        p_org_id: orgAId, p_actor: actorId, p_run_id: runP, p_idem_key: randomUUID(),
        p_payslips: [{ cast_id: castIdA, net: 10_000, breakdown: { pay: { net: 10_000 }, extras: [] } }],
      });
      check("F2d payment: 前提 run finalize（castIdA net=10000）", !eFinP, eFinP?.message);
      const idemP = randomUUID();
      const { data: pr1, error: ePr1 } = await m.rpc("payment_record_add", { p_run_id: runP, p_cast_id: castIdA, p_amount: 6_000, p_paid_at: "2030-01-10", p_method: "振込", p_note: null, p_idem_key: idemP });
      check("F2d payment: 部分支払い 6000 成功", !ePr1 && typeof pr1 === "string", ePr1?.message);
      const { data: pr1b } = await m.rpc("payment_record_add", { p_run_id: runP, p_cast_id: castIdA, p_amount: 6_000, p_paid_at: "2030-01-10", p_method: "振込", p_note: null, p_idem_key: idemP });
      check("F2d payment idem: 同一 idem_key は既存 id を返す（二重挿入なし）", pr1b === pr1, `${pr1b} vs ${pr1}`);
      const { error: eOver } = await m.rpc("payment_record_add", { p_run_id: runP, p_cast_id: castIdA, p_amount: 5_000, p_paid_at: "2030-01-11", p_method: null, p_note: null, p_idem_key: randomUUID() });
      check("F2d payment Σ≤net: 6000+5000>net(10000) で exceeds net 拒否", !!eOver?.message?.includes("exceeds net"), eOver?.message ?? "通ってしまった");
      const { error: eOk2 } = await m.rpc("payment_record_add", { p_run_id: runP, p_cast_id: castIdA, p_amount: 4_000, p_paid_at: "2030-01-11", p_method: null, p_note: null, p_idem_key: randomUUID() });
      check("F2d payment Σ≤net: 残額 4000 は成功（Σ=10000=net）", !eOk2, eOk2?.message);
      const { data: prSeen } = await ca.from("payment_records").select("paid_amount").eq("run_id", runP).order("paid_amount");
      check("F2d payment パターン1: cast 本人が自分の支払記録を可視（2件=4000+6000）",
        (prSeen ?? []).length === 2 && (prSeen ?? [])[0]?.paid_amount === 4_000 && (prSeen ?? [])[1]?.paid_amount === 6_000, JSON.stringify(prSeen));
      // 同店の別 cast（castA1b）は castIdA の支払記録を 0行（パターン1: cast_id=本人のみ）
      const cb = await signIn("castA1b");
      const { data: prX } = await cb.from("payment_records").select("id").eq("run_id", runP);
      check("F2d payment パターン1: 同店の別 cast は他人の支払記録 0行", (prX ?? []).length === 0, `got ${(prX ?? []).length}`);
      await cb.auth.signOut();
      // 掃除（FK 順: payment_records → payslips → payroll_runs）
      await admin.from("payment_records").delete().eq("run_id", runP);
      await admin.from("payslips").delete().eq("run_id", runP);
      await admin.from("payroll_runs").delete().eq("id", runP);
    }

    await m.auth.signOut();
    await owner.auth.signOut();
    await ca.auth.signOut();
    // 掃除（castIdA の cast_sensitive/tax を初期状態へ・後続ブロック非依存）
    await admin.from("cast_sensitive").delete().eq("cast_id", castIdA);
    await admin.from("cast_tax_profiles").delete().eq("cast_id", castIdA);
  }

  // ══════════════════════════════════════════════════════════
  // F2c-1: 給与確定（mig0016・payroll_runs/payslips/finalize/mark_paid/period_bounds）
  // service キーで finalize 動作アンカー＋実ユーザーで payroll_runs/payslips の RLS 物理保証。
  // 写像ゴールデン（period_bounds）＋get_cast_ranking 回帰は F1f 順位ゴールデン（上記）で係留。
  // ══════════════════════════════════════════════════════════
  {
    const svc = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: orgRow } = await svc.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgAId = orgRow!.org_id as string;
    const { data: mgrRow } = await svc.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
    const actorId = mgrRow!.id as string;
    const period = "2026-07";
    type RunRow = { id: string; status: string };
    const ps = (castId: string, net: number) => ({ cast_id: castId, net, breakdown: { pay: { net }, extras: [] } });

    // 再実行冪等: 当店の既存 run/payslips を admin 除去（FK 順: payslips → payroll_runs）
    const { data: exRuns } = await svc.from("payroll_runs").select("id").eq("store_id", storeA1Id);
    const exRunIds = (exRuns ?? []).map((r) => r.id as string);
    if (exRunIds.length) {
      await svc.from("payslips").delete().in("run_id", exRunIds);
      await svc.from("payroll_runs").delete().in("id", exRunIds);
    }

    // ── ① run_create（managerA1・戻り値 (id,status)・自然冪等）──
    const m = await signIn("managerA1");
    const { data: rc1, error: eRc1 } = await m.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: period });
    const run1 = (rc1 ?? [])[0] as RunRow | undefined;
    check("F2c run_create 成功・status=draft", !eRc1 && run1?.status === "draft" && typeof run1?.id === "string", eRc1?.message ?? JSON.stringify(rc1));
    const runId = run1!.id;
    const { data: rc2 } = await m.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: period });
    const run2 = (rc2 ?? [])[0] as RunRow | undefined;
    check("F2c run_create 冪等（同一 id・status draft を返す）", run2?.id === runId && run2?.status === "draft", JSON.stringify(run2));
    await m.auth.signOut();

    // ── ② クロス org finalize 拒否（p_org_id 不一致＝org 照合が先）──
    const { error: eXorg } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: randomUUID(), p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: [ps(castIdA, 1)],
    });
    check("F2c finalize クロス org 拒否（p_org_id 不一致→forbidden）", !!eXorg?.message?.includes("forbidden"), eXorg?.message ?? "通ってしまった");

    // ── ③ 正常 finalize（2件・原子的 insert・net 凍結・窓凍結）──
    const idem1 = randomUUID();
    const { data: fc1, error: eF1 } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: idem1, p_payslips: [ps(castIdA, 100_000), ps(castIdB, 80_000)],
    });
    check("F2c finalize 成功（cast_count=2）", !eF1 && fc1 === 2, eF1?.message ?? `got ${fc1}`);
    const { data: rRow } = await svc.from("payroll_runs").select("status, period_start, period_end").eq("id", runId).single();
    check("F2c finalize 後 status=finalized・窓凍結（2026-07-01〜2026-07-31）",
      rRow?.status === "finalized" && rRow?.period_start === "2026-07-01" && rRow?.period_end === "2026-07-31", JSON.stringify(rRow));
    const { data: psRows } = await svc.from("payslips").select("cast_id, net, breakdown_json, paid, period").eq("run_id", runId);
    const psA = (psRows ?? []).find((p) => p.cast_id === castIdA);
    const psB = (psRows ?? []).find((p) => p.cast_id === castIdB);
    check("F2c payslips 2件・net 凍結（A=100000/B=80000）・paid=false・period 非正規化",
      (psRows ?? []).length === 2 && psA?.net === 100_000 && psB?.net === 80_000 &&
      (psRows ?? []).every((p) => p.paid === false && p.period === period), JSON.stringify(psRows));
    const bjA = psA?.breakdown_json as { pay?: { net?: number }; extras?: unknown[] } | null;
    check("F2c breakdown_json 器 = {pay, extras[]}・extras 空・net=pay.net",
      bjA?.pay?.net === 100_000 && Array.isArray(bjA?.extras) && bjA?.extras.length === 0, JSON.stringify(bjA));

    // ── ④ 冪等（同一 idem_key・finalized 済み → 既存件数を返す）──
    const { data: fRep, error: eRep } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: idem1, p_payslips: [ps(castIdA, 100_000), ps(castIdB, 80_000)],
    });
    check("F2c finalize 冪等（同一キー・finalized → 既存件数 2）", !eRep && fRep === 2, eRep?.message ?? `got ${fRep}`);

    // ── ⑤ 空配列拒否（delete が走らない＝既存明細温存）──
    const { error: eEmpty } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: [],
    });
    check("F2c 空配列拒否（empty payslips）", !!eEmpty?.message?.includes("empty payslips"), eEmpty?.message ?? "通ってしまった");
    const { data: psKeep } = await svc.from("payslips").select("id").eq("run_id", runId);
    check("F2c 空拒否で既存明細温存（2件維持）", (psKeep ?? []).length === 2, `got ${(psKeep ?? []).length}`);

    // ── ⑥ 混入除去（他店/不存在 cast_id は casts join で除去）──
    const bogus = randomUUID();
    const { data: fInj, error: eInj } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: [ps(castIdA, 100_000), ps(bogus, 999_999)],
    });
    check("F2c 混入除去: 不存在 cast は casts join で除去（cast_count=1）", !eInj && fInj === 1, eInj?.message ?? `got ${fInj}`);
    const { data: psInj } = await svc.from("payslips").select("cast_id").eq("run_id", runId);
    check("F2c 混入除去: bogus cast_id 不在（castA1a のみ）", (psInj ?? []).length === 1 && psInj?.[0]?.cast_id === castIdA, JSON.stringify(psInj));

    // ── ⑦ 再確定（未paid・別キー）→ 差し替え＋旧 breakdown が audit に退避（実値一致・p_actor 記録）──
    // 差し替え前 payslips を実値キャプチャ（退避の実値一致検証用＝「行が増えた」でなく中身の一致を assert）
    type RetSlip = { cast_id: string; net: number; breakdown: unknown };
    const { data: preSwap } = await svc.from("payslips").select("cast_id, net, breakdown_json").eq("run_id", runId);
    const preNorm: RetSlip[] = (preSwap ?? []).map((p) => ({ cast_id: p.cast_id as string, net: p.net as number, breakdown: p.breakdown_json }));
    const normSlips = (arr: RetSlip[]) =>
      [...arr].sort((a, b) => a.cast_id.localeCompare(b.cast_id)).map((r) => `${r.cast_id}|${r.net}|${JSON.stringify(r.breakdown)}`).join(";");

    const idem2 = randomUUID();
    const { data: fRe, error: eRe } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: idem2, p_payslips: [ps(castIdA, 111_000), ps(castIdB, 82_000)],
    });
    check("F2c 再確定（未paid・別キー）成功（cast_count=2 差し替え）", !eRe && fRe === 2, eRe?.message);
    const { data: psRe } = await svc.from("payslips").select("cast_id, net").eq("run_id", runId);
    check("F2c 再確定で net 差し替え（A=111000/B=82000）",
      psRe?.find((p) => p.cast_id === castIdA)?.net === 111_000 && psRe?.find((p) => p.cast_id === castIdB)?.net === 82_000, JSON.stringify(psRe));
    const { data: audRe } = await svc.from("audit_logs").select("before_json, actor_user_id")
      .eq("action", "payroll_finalize").eq("target", "payroll_runs:" + runId).order("at", { ascending: false }).limit(1);
    const beforeRe = audRe?.[0]?.before_json as { retired_payslips?: RetSlip[] } | null;
    const retired = (beforeRe?.retired_payslips ?? []) as RetSlip[];
    // 実値一致: retired_payslips が差し替え前 payslips（cast_id/net/breakdown_json）と完全一致
    check("F2c 再確定 audit: retired_payslips が差し替え前 payslips と実値一致（cast_id/net/breakdown 完全）",
      retired.length >= 1 && retired.length === preNorm.length && normSlips(retired) === normSlips(preNorm),
      `retired=${JSON.stringify(retired)} / pre=${JSON.stringify(preNorm)}`);
    check("F2c 再確定 audit: actor=managerA1（p_actor が渡した値で記録・null 固定でない）", audRe?.[0]?.actor_user_id === actorId, JSON.stringify(audRe?.[0]?.actor_user_id));

    // ── ⑧ RLS 物理保証（payroll_runs=owner/manager のみ・payslips=金額系＋staff 遮断）──
    {
      const o = await signIn("ownerA");
      const { data: oRuns } = await o.from("payroll_runs").select("id").eq("id", runId);
      check("F2c RLS payroll_runs: owner 自店可視", (oRuns ?? []).length === 1, `got ${(oRuns ?? []).length}`);
      const { data: oPs } = await o.from("payslips").select("cast_id").eq("run_id", runId);
      check("F2c RLS payslips: owner 自店全（2件）", (oPs ?? []).length === 2, `got ${(oPs ?? []).length}`);
      await o.auth.signOut();

      const mm = await signIn("managerA1");
      const { data: mRuns } = await mm.from("payroll_runs").select("id").eq("id", runId);
      check("F2c RLS payroll_runs: manager 自店可視", (mRuns ?? []).length === 1, `got ${(mRuns ?? []).length}`);
      const { data: mPs } = await mm.from("payslips").select("cast_id").eq("run_id", runId);
      check("F2c RLS payslips: manager 自店全（2件）", (mPs ?? []).length === 2, `got ${(mPs ?? []).length}`);
      await mm.auth.signOut();

      // ★280（裁定588）: mig payslips_visibility_280 の後は、店の給与明細の表示（payslip_visibility）が net_only／detail の時だけ本人が読める
      //   ＝NOX-VERIFY-A1（キーなし＝'off'）は本人の読みの間だけ 'detail' にして、finally で元の settings_json に戻す（mig の前でも後でも同じ返り）
      const { data: stA1 } = await svc.from("stores").select("settings_json").eq("id", storeA1Id).single();
      const sjA1 = (stA1?.settings_json ?? {}) as Record<string, unknown>;
      await svc.from("stores").update({ settings_json: { ...sjA1, payslip_visibility: "detail" } }).eq("id", storeA1Id);
      try {
      const ca = await signIn("castA1a");
      const { data: caRuns } = await ca.from("payroll_runs").select("id");
      check("F2c RLS payroll_runs: cast 0行", (caRuns ?? []).length === 0, `got ${(caRuns ?? []).length}`);
      const { data: caPs } = await ca.from("payslips").select("cast_id").eq("run_id", runId);
      check("F2c RLS payslips: cast 本人のみ（1件・castA1a）", (caPs ?? []).length === 1 && caPs?.[0]?.cast_id === castIdA, JSON.stringify(caPs));
      await ca.auth.signOut();

      const cb = await signIn("castA1b");
      const { data: cbPs } = await cb.from("payslips").select("cast_id").eq("run_id", runId);
      check("F2c RLS payslips: castA1b 本人のみ（1件・castA1b）", (cbPs ?? []).length === 1 && cbPs?.[0]?.cast_id === castIdB, JSON.stringify(cbPs));
      await cb.auth.signOut();
      } finally {
        await svc.from("stores").update({ settings_json: sjA1 }).eq("id", storeA1Id);
      }

      const s = await signIn("staffA1");
      const { data: sRuns } = await s.from("payroll_runs").select("id");
      check("F2c RLS payroll_runs: staff 0行", (sRuns ?? []).length === 0, `got ${(sRuns ?? []).length}`);
      const { data: sPs } = await s.from("payslips").select("cast_id").eq("run_id", runId);
      check("F2c RLS payslips: staff 0行（金額系＋staff 遮断の positive assert）", (sPs ?? []).length === 0, `got ${(sPs ?? []).length}`);
      await s.auth.signOut();

      const b = await signIn("managerB1");
      const { data: bRuns } = await b.from("payroll_runs").select("id");
      check("F2c RLS payroll_runs: 他 org 0行（クロス org 拒否）", (bRuns ?? []).length === 0, `got ${(bRuns ?? []).length}`);
      const { data: bPs } = await b.from("payslips").select("cast_id");
      check("F2c RLS payslips: 他 org 0行（クロス org 拒否）", (bPs ?? []).length === 0, `got ${(bPs ?? []).length}`);
      await b.auth.signOut();
    }

    // ── ⑨ mark_paid（finalized→paid のみ・draft/paid から拒否・payslips.paid 一括）──
    // draft→paid 拒否: 別 period の draft run を用意
    const mk = await signIn("managerA1");
    const { data: rcD } = await mk.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2026-08" });
    const runDraftId = ((rcD ?? [])[0] as RunRow | undefined)!.id;
    await mk.auth.signOut();
    const { error: eMkDraft } = await svc.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runDraftId, p_idem_key: randomUUID() });
    check("F2c mark_paid: draft から拒否（not finalized）", !!eMkDraft?.message?.includes("not finalized"), eMkDraft?.message ?? "通ってしまった");

    const idemPaid = randomUUID();
    const { data: mkOk, error: eMk } = await svc.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: idemPaid });
    check("F2c mark_paid: finalized→paid 成功", !eMk && mkOk === "paid", eMk?.message ?? `got ${mkOk}`);
    const { data: paidRun } = await svc.from("payroll_runs").select("status").eq("id", runId).single();
    check("F2c mark_paid 後 run.status=paid", paidRun?.status === "paid", JSON.stringify(paidRun));
    const { data: paidPs } = await svc.from("payslips").select("paid").eq("run_id", runId);
    check("F2c mark_paid 後 payslips.paid 一括 true", (paidPs ?? []).length === 2 && (paidPs ?? []).every((p) => p.paid === true), JSON.stringify(paidPs));
    // 冪等: 同一キー再送 → 'paid'
    const { data: mkRep } = await svc.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: idemPaid });
    check("F2c mark_paid 冪等（同一キー→paid）", mkRep === "paid", `got ${mkRep}`);
    // paid 済み再確定拒否
    const { error: ePaidF } = await endedRuns(svc).rpc("payroll_finalize", {
      p_org_id: orgAId, p_actor: actorId, p_run_id: runId, p_idem_key: randomUUID(), p_payslips: [ps(castIdA, 1)],
    });
    check("F2c paid 済み再確定拒否（run paid）", !!ePaidF?.message?.includes("run paid"), ePaidF?.message ?? "通ってしまった");

    // ── ⑩ 写像ゴールデン（period_bounds・cutoff 非依存の暦月境界・不正 period 例外）──
    const { data: pb1, error: ePb1 } = await svc.rpc("period_bounds", { p_period: "2026-07" });
    const pbr1 = (pb1 ?? [])[0] as { period_start?: string; period_end?: string } | undefined;
    check("F2c period_bounds('2026-07')=(2026-07-01,2026-07-31)", !ePb1 && pbr1?.period_start === "2026-07-01" && pbr1?.period_end === "2026-07-31", JSON.stringify(pb1));
    const { data: pb2 } = await svc.rpc("period_bounds", { p_period: "2024-02" });
    const pbr2 = (pb2 ?? [])[0] as { period_start?: string; period_end?: string } | undefined;
    check("F2c period_bounds('2024-02')=(2024-02-01,2024-02-29 閏)", pbr2?.period_start === "2024-02-01" && pbr2?.period_end === "2024-02-29", JSON.stringify(pb2));
    const { error: ePbBad } = await svc.rpc("period_bounds", { p_period: "2026-13" });
    check("F2c period_bounds 不正 period 例外（bad period）", !!ePbBad?.message?.includes("bad period"), ePbBad?.message ?? "通ってしまった");

    // 後片付け（再実行耐性は冒頭 wipe が担保・ここでも掃除して他節と非干渉に）
    await svc.from("payslips").delete().in("run_id", [runId, runDraftId]);
    await svc.from("payroll_runs").delete().in("id", [runId, runDraftId]);
  }

  // ══════════════════════════════════════════════════════════
  // F2c-3: 出勤インセンティブ（mig0017・パターン3可視・発行/cancel 権限・部分ユニーク・kind 予約）
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const wipeInc = () => admin.from("attendance_incentives").delete().eq("store_id", storeA1Id).gte("biz_date", "2026-11-01").lte("biz_date", "2026-11-30");
    await wipeInc();
    const bizD = "2026-11-15";

    // manager 発行 成功・二重発行拒否・drink_boost 予約拒否
    const m = await signIn("managerA1");
    const { data: pid, error: ePub } = await m.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: bizD, p_kind: "bonus", p_amount_mode: "per_head", p_amount: 3000 });
    check("F2c-3 manager incentive_publish 成功", !ePub && typeof pid === "string", ePub?.message);
    const { error: eDup } = await m.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: bizD, p_kind: "bonus", p_amount_mode: "pooled", p_amount: 1000 });
    check("F2c-3 同日二重発行拒否（already published＝TOCTOU 修正）", !!eDup?.message?.includes("already published"), eDup?.message ?? "通ってしまった");
    const { error: eKind } = await m.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: "2026-11-16", p_kind: "drink_boost", p_amount_mode: "per_head", p_amount: 1000 });
    check("F2c-3 kind='drink_boost' 拒否（予約値・kind reserved）", !!eKind?.message?.includes("kind reserved"), eKind?.message ?? "通ってしまった");
    await m.auth.signOut();

    // パターン3 可視性: 全ロールが store の published を可視
    for (const key of ["ownerA", "managerA1", "staffA1", "castA1a"] as const) {
      const c = await signIn(key);
      const { data } = await c.from("attendance_incentives").select("id").eq("id", pid as string);
      check(`F2c-3 パターン3 可視: ${key} が published を可視`, (data ?? []).length === 1, `got ${(data ?? []).length}`);
      await c.auth.signOut();
    }

    // staff/cast は発行/cancel 不可
    const s = await signIn("staffA1");
    const { error: eS } = await s.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: "2026-11-17", p_kind: "bonus", p_amount_mode: "per_head", p_amount: 1000 });
    check("F2c-3 staff incentive_publish 拒否", !!eS?.message?.includes("forbidden"), eS?.message ?? "通ってしまった");
    const { error: eSc } = await s.rpc("incentive_cancel", { p_incentive_id: pid as string });
    check("F2c-3 staff incentive_cancel 拒否", !!eSc?.message?.includes("forbidden"), eSc?.message ?? "通ってしまった");
    await s.auth.signOut();
    const ca = await signIn("castA1a");
    const { error: eCa } = await ca.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: "2026-11-17", p_kind: "bonus", p_amount_mode: "per_head", p_amount: 1000 });
    check("F2c-3 cast incentive_publish 拒否", !!eCa?.message?.includes("forbidden"), eCa?.message ?? "通ってしまった");
    await ca.auth.signOut();

    // クロス org: managerB1 は org A store へ発行不可
    const b = await signIn("managerB1");
    const { error: eB } = await b.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: "2026-11-18", p_kind: "bonus", p_amount_mode: "per_head", p_amount: 1000 });
    check("F2c-3 クロス org: managerB1 が org A へ発行拒否", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
    await b.auth.signOut();

    // cancel → 同日再発行可（部分ユニーク解放）
    const m2 = await signIn("managerA1");
    const { error: eCan } = await m2.rpc("incentive_cancel", { p_incentive_id: pid as string });
    check("F2c-3 manager incentive_cancel 成功", !eCan, eCan?.message);
    const { data: pid2, error: eRe } = await m2.rpc("incentive_publish", { p_store_id: storeA1Id, p_biz_date: bizD, p_kind: "bonus", p_amount_mode: "per_head", p_amount: 2000 });
    check("F2c-3 cancel 後 同日再発行可（部分ユニーク解放）", !eRe && typeof pid2 === "string", eRe?.message);
    await m2.auth.signOut();

    await wipeInc();
  }

  // ══════════════════════════════════════════════════════════
  // F2e-2: 前借り(advances)/送り(transport)（mig0019・パターン1・発行/取消権限・okuri_mode 排他・paid ガード・
  //         set_store_okuri_mode owner 限定）
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const forbidden = (e: { message?: string } | null) => !!e?.message?.includes("forbidden");
    const { data: sA1 } = await admin.from("stores").select("org_id").eq("name", STORE_A1).single();
    const orgAId = sA1!.org_id as string;
    const { data: mgrU } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
    const actorId = mgrU!.id as string;
    const wipe = async () => {
      await admin.from("advances").delete().in("cast_id", [castIdA, castIdB]);
      await admin.from("transport").delete().in("cast_id", [castIdA, castIdB]);
    };
    await wipe();

    const owner = await signIn("ownerA");
    const m = await signIn("managerA1");
    const s = await signIn("staffA1");
    const ca = await signIn("castA1a");

    // set_store_okuri_mode: manager 拒否（owner 限定 D3a）・不正 mode 拒否
    const { error: eModeM } = await m.rpc("set_store_okuri_mode", { p_store_id: storeA1Id, p_mode: "actual" });
    check("F2e-2 set_store_okuri_mode manager 拒否（owner 限定）", forbidden(eModeM), eModeM?.message ?? "通ってしまった");
    const { error: eBadMode } = await owner.rpc("set_store_okuri_mode", { p_store_id: storeA1Id, p_mode: "bogus" });
    check("F2e-2 set_store_okuri_mode 不正 mode 拒否（bad mode）", !!eBadMode?.message?.includes("bad mode"), eBadMode?.message ?? "通ってしまった");

    // 前借り発行: manager 成功・staff/cast 拒否
    const { data: advA, error: eAdvM } = await m.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 5000, p_advanced_on: "2028-01-05", p_note: null });
    check("F2e-2 manager adv_issue 成功", !eAdvM && typeof advA === "string", eAdvM?.message);
    const { data: advB } = await m.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdB, p_amount: 5000, p_advanced_on: "2028-01-05", p_note: null });
    const { error: eAdvS } = await s.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 1000, p_advanced_on: "2028-01-05", p_note: null });
    check("F2e-2 staff adv_issue 拒否", forbidden(eAdvS), eAdvS?.message ?? "通ってしまった");
    const { error: eAdvC } = await ca.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 1000, p_advanced_on: "2028-01-05", p_note: null });
    check("F2e-2 cast adv_issue 拒否", forbidden(eAdvC), eAdvC?.message ?? "通ってしまった");

    // 送り実費: ★0177（裁定414・便 ON-1 で張替え）＝flat の店も transport_issue を受理（行に mode='flat'＝控除のみ）・'none' の店だけ 'okuri none' で拒否→ owner が actual 切替で成功（以降の行数の前提＝castA1a 1 行）
    const { error: eModeN } = await owner.rpc("set_store_okuri_mode", { p_store_id: storeA1Id, p_mode: "none" });
    check("F2e-2 owner set_store_okuri_mode='none' 成功（★0177 の 4 値）", !eModeN, eModeN?.message);
    const { error: eTrNone } = await m.rpc("transport_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 3000, p_biz_date: "2028-01-05", p_note: null });
    check("F2e-2 transport_issue okuri none 拒否（okuri none・★0177）", !!eTrNone?.message?.includes("okuri none"), eTrNone?.message ?? "通ってしまった");
    const { error: eModeO } = await owner.rpc("set_store_okuri_mode", { p_store_id: storeA1Id, p_mode: "actual" });
    check("F2e-2 owner set_store_okuri_mode='actual' 成功", !eModeO, eModeO?.message);
    const { data: trA, error: eTrM } = await m.rpc("transport_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 3000, p_biz_date: "2028-01-05", p_note: null });
    check("F2e-2 manager transport_issue 成功（actual 店）", !eTrM && typeof trA === "string", eTrM?.message);
    await m.rpc("transport_issue", { p_store_id: storeA1Id, p_cast_id: castIdB, p_amount: 3000, p_biz_date: "2028-01-05", p_note: null });

    // パターン1: castA1a は自分の advance/transport のみ可視（castB 不可視）
    const { data: advSeen } = await ca.from("advances").select("id, cast_id");
    check("F2e-2 パターン1: castA1a advances=自分の行のみ（castB 不可視）",
      (advSeen ?? []).length === 1 && (advSeen ?? [])[0].cast_id === castIdA, JSON.stringify(advSeen));
    const { data: trSeen } = await ca.from("transport").select("id, cast_id");
    check("F2e-2 パターン1: castA1a transport=自分の行のみ",
      (trSeen ?? []).length === 1 && (trSeen ?? [])[0].cast_id === castIdA, JSON.stringify(trSeen));

    // F2f: シミュレーターの実データ経路を本番関数（loadCastSimData/loadStoreSimData）で実検証＝inline 再実装でなく経路そのものを叩く。
    //   cast: open 前借り5000/送り3000 を pattern1 で読み（新規 RLS 不要・mig ゼロ）・masters が throw されず完走。
    const caSim = await loadCastSimData(ca);
    check("F2f loadCastSimData: castA1a の open 前借り残=5000（pattern1・sim と同一経路）", caSim.openAdv === 5000, `got ${caSim.openAdv}`);
    check("F2f loadCastSimData: castA1a の open 送り残=3000", caSim.openOkuri === 3000, `got ${caSim.openOkuri}`);
    check("F2f loadCastSimData: masters が単一店解決で完走（penalty.hoursPerShift が number）", typeof caSim.masters.penalty.hoursPerShift === "number", JSON.stringify(caSim.masters.penalty));
    // owner の store モード: store_id 明示スコープ（owner は org 全店 RLS ゆえ他店混入・maybeSingle 破綻を防ぐ）。
    //   A2 に判別用プランを admin で作り、owner の loadStoreSimData(A1) に混入しない＋throw なし完走を確認。
    const { data: sA2p } = await admin.from("stores").select("id").eq("name", STORE_A2).single();
    const { data: a2plan } = await admin.from("comp_plans").insert({
      org_id: orgAId, store_id: sA2p!.id as string, name: "NOX-VERIFY-rlsA2plan", base: 9999,
      hon_back: 0, jonai_back: 0, dohan_back: 0, sales_slide: [], point_slide: [], is_active: true,
    }).select("id").single();
    const owSim = await loadStoreSimData(owner, storeA1Id);
    check("F2f loadStoreSimData(owner, A1): 他店(A2)プランが混入しない（store_id 明示スコープ・owner org全店RLS 対策）",
      !owSim.plans.some((p) => p.name === "NOX-VERIFY-rlsA2plan") && typeof owSim.masters.penalty.hoursPerShift === "number",
      JSON.stringify(owSim.plans.map((p) => p.name)));
    await admin.from("comp_plans").delete().eq("id", a2plan!.id as string);

    // クロス org: managerB1 は org A の advance/transport 0行＋発行拒否
    const b = await signIn("managerB1");
    const { data: advB1 } = await b.from("advances").select("id");
    const { data: trB1 } = await b.from("transport").select("id");
    check("F2e-2 クロス org: managerB1 advances/transport=0行（org A 不可視）",
      (advB1 ?? []).length === 0 && (trB1 ?? []).length === 0, JSON.stringify({ a: (advB1 ?? []).length, t: (trB1 ?? []).length }));
    const { error: eAdvB } = await b.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 1000, p_advanced_on: "2028-01-05", p_note: null });
    check("F2e-2 クロス org: managerB1 adv_issue 拒否", forbidden(eAdvB), eAdvB?.message ?? "通ってしまった");

    // パターン1 他店次元（同 org・別店 A2・非 owner）: storeA2 の advance/transport を storeA1 の manager/cast は不可視。
    //   store_id=auth_store_id() 述語の回帰（他店漏洩の検出）。A2 に一時 cast＋行を admin で作り検証後に掃除。
    {
      const { data: sA2 } = await admin.from("stores").select("id").eq("name", STORE_A2).single();
      const storeA2Id = sA2!.id as string;
      const { data: a2c } = await admin.from("casts").insert({ org_id: orgAId, store_id: storeA2Id, name: "NOX-VERIFY-rlsA2ded", is_active: true }).select("id").single();
      const a2CastId = a2c!.id as string;
      const { data: a2adv } = await admin.from("advances").insert({ org_id: orgAId, store_id: storeA2Id, cast_id: a2CastId, amount: 5000, advanced_on: "2028-01-05", status: "open", created_by: actorId }).select("id").single();
      const a2AdvId = a2adv!.id as string;
      await admin.from("transport").insert({ org_id: orgAId, store_id: storeA2Id, cast_id: a2CastId, amount: 3000, biz_date: "2028-01-05", status: "open", created_by: actorId });
      // ★教訓35: 「見えてはいけない行」を名指しで引いて 0行を assert する（無制限 select だと
      //   1000行窓から対象行が落ちただけで、漏洩していても pass してしまう＝偽陽性）。
      const { data: mAdv } = await m.from("advances").select("id").eq("id", a2AdvId);
      check("F2e-2 パターン1 他店: managerA1(非owner) は storeA2 の advance 不可視（他店漏洩なし）", (mAdv ?? []).length === 0, JSON.stringify((mAdv ?? []).map((r) => r.id)));
      const { data: mTr } = await m.from("transport").select("store_id").eq("store_id", storeA2Id);
      check("F2e-2 パターン1 他店: managerA1 は storeA2 の transport 0行", (mTr ?? []).length === 0, `got ${(mTr ?? []).length}`);
      const { data: caAdv2 } = await ca.from("advances").select("store_id").eq("store_id", storeA2Id);
      check("F2e-2 パターン1 他店: castA1a は storeA2 の advance 0行（cast＋他店の二重遮断）", (caAdv2 ?? []).length === 0, `got ${(caAdv2 ?? []).length}`);
      await admin.from("advances").delete().eq("cast_id", a2CastId);
      await admin.from("transport").delete().eq("cast_id", a2CastId);
      await admin.from("casts").delete().eq("id", a2CastId);
    }

    // cancel の settled 拒否（部分天引き済み）＋未天引きは成功
    await admin.from("advances").update({ deducted_amount: 1000 }).eq("id", advA as string);
    const { error: eCanSettled } = await m.rpc("adv_cancel", { p_advance_id: advA as string });
    check("F2e-2 adv_cancel settled 拒否（deducted_amount>0）", !!eCanSettled?.message?.includes("advance settled"), eCanSettled?.message ?? "通ってしまった");
    const { error: eCanOk } = await m.rpc("adv_cancel", { p_advance_id: advB as string });
    check("F2e-2 adv_cancel 未天引きは成功", !eCanOk, eCanOk?.message);

    // transport_issue paid 期間ガード（paid run を作り、その period の biz_date で拒否）
    {
      const { data: rcP } = await m.rpc("payroll_run_create", { p_store_id: storeA1Id, p_period: "2028-03" });
      const runP = ((rcP ?? [])[0] as { id: string }).id;
      await endedRuns(admin).rpc("payroll_finalize", { p_org_id: orgAId, p_actor: actorId, p_run_id: runP, p_idem_key: randomUUID(),
        p_payslips: [{ cast_id: castIdA, net: 0, breakdown: { pay: { net: 0 }, extras: [] } }] });
      await admin.rpc("payroll_mark_paid", { p_org_id: orgAId, p_actor: actorId, p_run_id: runP, p_idem_key: randomUUID() });
      // ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 送りも支払済み期で断らない＝控除先を次の「確定していない月」へ（transport.deduct_period＝2028-04・前は 'paid period'）。できた行は下の wipe() が消す
      const { data: trPaidId, error: eTrPaid } = await m.rpc("transport_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 1000, p_biz_date: "2028-03-15", p_note: null });
      const { data: trPaidRow } = await admin.from("transport").select("deduct_period, biz_date, status").eq("id", (trPaidId as string | null) ?? "00000000-0000-0000-0000-000000000000").maybeSingle();
      check("F2e-2 ★0239c: transport_issue は paid 期でも記録可・deduct_period＝次の確定していない月 2028-04（前は paid period で拒否）", !eTrPaid && trPaidRow?.deduct_period === "2028-04" && trPaidRow?.biz_date === "2028-03-15" && trPaidRow?.status === "open", eTrPaid?.message ?? JSON.stringify(trPaidRow));
      // ★0158 ★1（裁定312）: 前借りは支払済み期でも発行できる＝控除先を翌月へ繰り下げ（deduct_period＝2028-04）。送り（transport）は繰越の列が無いため拒否のまま
      const { data: advPaidId, error: eAdvPaid } = await m.rpc("adv_issue", { p_store_id: storeA1Id, p_cast_id: castIdA, p_amount: 1000, p_advanced_on: "2028-03-15", p_note: null });
      const { data: advPaidRow } = await admin.from("advances").select("deduct_period, advanced_on, status").eq("id", (advPaidId as string | null) ?? "00000000-0000-0000-0000-000000000000").maybeSingle();
      check("F2e-2 ★0158: adv_issue は paid 期でも発行可・deduct_period＝翌月 2028-04（★0239c: transport も同じ月へ）", !eAdvPaid && advPaidRow?.deduct_period === "2028-04" && advPaidRow?.advanced_on === "2028-03-15" && advPaidRow?.status === "open", eAdvPaid?.message ?? JSON.stringify(advPaidRow));
      if (advPaidId) await admin.from("advances").delete().eq("id", advPaidId as string);
      await admin.from("payslips").delete().eq("run_id", runP);
      await admin.from("payroll_runs").delete().eq("id", runP);
    }

    // okuri_mode を既定 flat に戻す（共有 state リセット）＋掃除
    await owner.rpc("set_store_okuri_mode", { p_store_id: storeA1Id, p_mode: "flat" });
    await wipe();
  }

  // ══════════════════════════════════════════════════════════
  // F1e: 日報（ゴールデン・境界帰属 TS/DB 一致・p_force・冪等・reclose 追随）（mig0010）
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const cutoff = "06:00";
    const bizDate = bizDateOf(new Date().toISOString(), cutoff);
    const nextDay = addDays(bizDate, 1);

    // 決定性確保: 今回 run の伝票以外と既存日報を admin で除去（再実行耐性）。
    // ★F3a-2（束2）: CRM卓の churn 用 closed checks（seed:f0 固定・過去日付）は保持＝
    //   日報は biz_date 単位の集計なので当日/翌日ゴールデンに非干渉。消すと anon-guard 段15 の
    //   customer_summary/churn ゴールデンが seed 再実行まで壊れる（2026-07-09 に発生）。
    const keep = [goldenCheckId, check2Id, check3Id, check4Id].filter(Boolean);
    const { data: crmSeatRow } = await admin.from("seats").select("id")
      .eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-CRM卓").limit(1);
    const crmSeatId = crmSeatRow?.[0]?.id as string | undefined;
    const { data: allChecks } = await admin.from("checks").select("id, seat_id").eq("store_id", storeA1Id);
    const extras = (allChecks ?? [])
      .filter((r) => !keep.includes(r.id as string) && (r.seat_id as string) !== crmSeatId)
      .map((r) => r.id as string);
    if (extras.length) {
      for (const tbl of ["check_cast_backs", "check_nominations", "payments", "receivables", "check_lines"]) {
        await admin.from(tbl).delete().in("check_id", extras);
      }
      await wipeStockTrig(admin); // mig0061: 自 fixture の sale/sale_remove/void_recredit を掃く
      await admin.from("checks").delete().in("id", extras);
    }
    await admin.from("daily_reports").delete().eq("store_id", storeA1Id);

    // 境界2伝票（admin 直 INSERT で started_at を制御・空 closed 伝票）
    const inIso = `${nextDay}T05:59:00+09:00`;   // 当営業日に帰属すべき
    const outIso = `${nextDay}T06:00:00+09:00`;  // 翌営業日に帰属すべき
    check("F1e TS 帰属: D+1 05:59 → D", bizDateOf(inIso, cutoff) === bizDate, bizDateOf(inIso, cutoff));
    check("F1e TS 帰属: D+1 06:00 → D+1", bizDateOf(outIso, cutoff) === nextDay, bizDateOf(outIso, cutoff));
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const { data: mgrRow } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.managerA1.email).single();
    for (const iso of [inIso, outIso]) {
      const { error: eB } = await admin.from("checks").insert({
        org_id: orgRow!.org_id, store_id: storeA1Id, seat_id: seatId, status: "closed",
        started_at: iso, closed_at: iso, nom_type: "free",
        service_rate: 10, round_unit: 100, round_mode: "down", created_by: mgrRow!.id,
      });
      check(`F1e 境界伝票 INSERT（${iso}）`, !eB, eB?.message);
    }

    const c = await signIn("managerA1");
    // p_force: open 伝票（check5）を残すと既定拒否 → 強行で open_checks_count 記録
    const { data: check5 } = await c.rpc("check_open", { p_seat_id: seatId, p_people: null, p_nom_type: "free" });
    const closeArgs = {
      p_store_id: storeA1Id, p_biz_date: bizDate,
      p_expense: 3000, p_cash_payout: 3500, p_cash_float: 50_000,
      p_counted_cash: 64_000, p_note: "verify 締め",
    };
    const kClose = randomUUID();
    const { error: eNF } = await c.rpc("daily_report_close", { ...closeArgs, p_force: false, p_idem_key: kClose });
    check("F1e open 残置＝既定拒否", !!eNF?.message?.includes("open checks remain"), eNF?.message ?? "通ってしまった");
    const { data: reportId, error: eCl } = await c.rpc("daily_report_close", { ...closeArgs, p_force: true, p_idem_key: kClose });
    check("F1e p_force 強行 close 成功", !eCl && typeof reportId === "string", eCl?.message);
    f1eReportId = reportId as string;

    // 日報ゴールデン（F1b シナリオ伝票＋境界内伝票の固定集計値）
    const { data: rep } = await c.from("daily_reports").select("*").eq("id", reportId).single();
    check("F1e ゴールデン slips=3（golden+check3+境界内）", rep?.slips === 3, `got ${rep?.slips}`);
    check("F1e ゴールデン guests=4", rep?.guests === 4, `got ${rep?.guests}`);
    check("F1e ゴールデン cash=20000", rep?.cash === 20_000, `got ${rep?.cash}`);
    check("F1e ゴールデン card_gross=17900", rep?.card_gross === 17_900, `got ${rep?.card_gross}`);
    check("F1e ゴールデン card_tax=895（5%凍結）", rep?.card_tax === 895 && rep?.card_tax_rate === 5, `got ${rep?.card_tax}/${rep?.card_tax_rate}`);
    check("F1e ゴールデン uri=18100（16500+1600）", rep?.uri === 18_100, `got ${rep?.uri}`);
    check("F1e ゴールデン drink_sales=36000", rep?.drink_sales === 36_000, `got ${rep?.drink_sales}`);
    check("F1e ゴールデン dohan_checks=0・other=0", rep?.dohan_checks === 0 && rep?.other === 0);
    check("F1e open_checks_count=1 記録（強行痕跡）", rep?.open_checks_count === 1, `got ${rep?.open_checks_count}`);
    check("F1e diff=500（counted64000−(50000+20000−3000−3500)）", rep?.diff === 500, `got ${rep?.diff}`);
    check("F1e cutoff スナップショット", rep?.biz_cutoff_hm === "06:00", rep?.biz_cutoff_hm);

    // close 冪等: 同一キー→既存 id・別キー→already closed
    const { data: replay } = await c.rpc("daily_report_close", { ...closeArgs, p_force: true, p_idem_key: kClose });
    check("F1e close 同一キー再送＝同一 id", replay === reportId, `${replay}`);
    const { error: eDup } = await c.rpc("daily_report_close", { ...closeArgs, p_force: true, p_idem_key: randomUUID() });
    check("F1e close 別キー＝already closed", !!eDup?.message?.includes("already closed"), eDup?.message ?? "通ってしまった");

    // DB 帰属: 境界外伝票は翌営業日の日報に入る（slips=1）
    const { data: repNext, error: eNx } = await c.rpc("daily_report_close", {
      p_store_id: storeA1Id, p_biz_date: nextDay, p_expense: 0, p_cash_payout: 0, p_cash_float: 0,
      p_counted_cash: null, p_note: null, p_force: false, p_idem_key: randomUUID(),
    });
    check("F1e 翌営業日 close 成功", !eNx && typeof repNext === "string", eNx?.message);
    if (typeof repNext === "string") f1eNextReportId = repNext; // ★f（束 H-2）
    const { data: repN } = await c.from("daily_reports").select("slips, cash").eq("id", repNext).single();
    check("F1e DB 帰属: 境界外（06:00）は翌営業日 slips=1", repN?.slips === 1 && repN?.cash === 0, JSON.stringify(repN));

    // reclose: void 追随（check5 と golden を void → 凍結 cutoff/rate で再集計）
    // ★起票#33: check5 の void も戻りを見る。ここを捨てると void 失敗時に check5 が open のまま残り、
    //   直後の reclose が 'open checks remain' で落ちて後続の凍結値 assert が連鎖赤になる（原因が2本先に化ける）。
    const { error: eV5 } = await c.rpc("check_void", { p_check_id: check5, p_reason: "verify 解放" });
    check("F1e check5 void 成功（open 残置→reclose 連鎖赤の防止）", !eV5, eV5?.message);
    const { error: eVg } = await c.rpc("check_void", { p_check_id: goldenCheckId, p_reason: "verify 取消" });
    check("F1e golden void 成功（open 売掛→voided 連動）", !eVg, eVg?.message);
    const { data: reclosed, error: eRc } = await c.rpc("daily_report_reclose", { p_report_id: reportId });
    check("F1e reclose 成功", !eRc && reclosed === reportId, eRc?.message);
    const { data: rep2 } = await c.from("daily_reports").select("*").eq("id", reportId).single();
    check("F1e reclose 後 slips=2・cash=0・card=0", rep2?.slips === 2 && rep2?.cash === 0 && rep2?.card_gross === 0, JSON.stringify({ s: rep2?.slips, c: rep2?.cash }));
    check("F1e reclose 後 uri=1600・drink_sales=1500", rep2?.uri === 1600 && rep2?.drink_sales === 1500, `${rep2?.uri}/${rep2?.drink_sales}`);
    check("F1e reclose 後 open_checks_count=0・reclosed_count=1", rep2?.open_checks_count === 0 && rep2?.reclosed_count === 1);
    check("F1e reclose diff 再計算=20500", rep2?.diff === 20_500, `got ${rep2?.diff}`);
    check("F1e reclose 凍結値維持（cutoff/rate 不変）", rep2?.biz_cutoff_hm === "06:00" && rep2?.card_tax_rate === 5);
    await c.auth.signOut();
  }
  {
    // F1e 権限: owner で audit・staff 可視・cast 0行
    const c = await signIn("ownerA");
    // ★教訓35: action だけの絞りだと reclose の audit は実行のたびに増え、しかも順序指定が無いまま
    //   配列の最後尾を取っていた（返却順に依存）。target（daily_reports:<per-run id>）で名指しし、
    //   at 降順の最新1行に絞る（mig0010 の audit_log_write が 'daily_reports:'||p_report_id を書く）。
    const { data: aud } = await c
      .from("audit_logs")
      .select("before_json, after_json")
      .eq("action", "daily_report_reclose")
      .eq("target", `daily_reports:${f1eReportId}`)
      .order("at", { ascending: false }).limit(1);
    const a0 = aud?.[0];
    check("F1e reclose audit（before slips=3 → after slips=2）",
      (a0?.before_json as { slips?: number } | null)?.slips === 3 &&
        (a0?.after_json as { slips?: number } | null)?.slips === 2,
      JSON.stringify(a0));
    await c.auth.signOut();
    const s = await signIn("staffA1");
    const { data: repsS } = await s.from("daily_reports").select("id");
    check("F1e staff 日報 可視（§1.2 report ✓）", (repsS ?? []).length >= 1, `got ${(repsS ?? []).length}`);
    const { error: eSc } = await s.rpc("daily_report_close", {
      p_store_id: storeA1Id, p_biz_date: addDays(bizDateOf(new Date().toISOString(), "06:00"), 2),
      p_expense: 0, p_cash_payout: 0, p_cash_float: 0, p_counted_cash: null, p_note: null,
      p_force: false, p_idem_key: randomUUID(),
    });
    check("F1e staff から close 拒否（manager 以上）", !!eSc?.message?.includes("forbidden"), eSc?.message ?? "通ってしまった");
    await s.auth.signOut();
    const cc = await signIn("castA1a");
    const { data: repsC } = await cc.from("daily_reports").select("id");
    check("F1e castA1a daily_reports = 0行（パターン2）", (repsC ?? []).length === 0, `got ${(repsC ?? []).length}`);
    await cc.auth.signOut();
    // ★起票186 の続き（裁定565-2 の f）: F1e が締めた店 A1 の今日と翌営業日の日報の 2 行を、id で名指しして消す（自分が作った行だけ）。
    //   残すと、門の後も A1 の今日の営業日が締まった形のまま残る（11/29・11/30 に本番で見えた形）。f1eReportId の読み（reclose の監査）は上で済んでいる。
    //   ★束 H-2（12/01・開発の CC）: 起草の行は 1 つ目の塊の名前（admin・repNext）を使っていて型が通らない＝翌営業日の id は外の f1eNextReportId に控え、ここで service の client を作る。
    const svcF = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const f1eIds = [f1eReportId, f1eNextReportId].filter((x) => x !== "");
    const { error: eF1eDel } = await svcF.from("daily_reports").delete().in("id", f1eIds);
    check("F1e 後片付け：自分が締めた今日と翌営業日の日報 2 行を id で消す（店 A1 を締まった形で残さない）", !eF1eDel && f1eIds.length === 2, eF1eDel?.message ?? JSON.stringify(f1eIds));
  }

  // ══════════════════════════════════════════════════════════
  // F2a-1: 報酬マスタ（mig0012/0013）
  // 成功経路（audit 行増加込み）・D3a・D1a・staff/クロス org/退職/inactive
  // シードは本節内で RPC により投入（NOX-VERIFY-* 命名・再実行冪等・dev 専用の建付け維持）
  // ══════════════════════════════════════════════════════════
  let planAId = "";
  let planXId = ""; // 廃止プラン（inactive 負アンカー用）
  {
    const o = await signIn("ownerA");
    const auditCount = async (action: string): Promise<number> => {
      const { count } = await o.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", action);
      return count ?? 0;
    };
    const SALES_SLIDE = [{ at: 80_000, wage: 4000 }, { at: 150_000, wage: 5500 }, { at: 250_000, wage: 7000 }];
    const POINT_SLIDE = [{ at: 5, wage: 4000 }, { at: 10, wage: 5500 }, { at: 16, wage: 7000 }];

    // ① set_comp_plan 成功経路（owner・insert or update → 上書き反映 → audit +2）
    const { data: exA } = await o.from("comp_plans").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-プランA");
    const cp0 = await auditCount("set_comp_plan");
    const planArgs = {
      p_store_id: storeA1Id, p_name: "NOX-VERIFY-プランA", p_hon_back: 4000, p_jonai_back: 1500,
      p_dohan_back: 4000, p_sales_slide: SALES_SLIDE, p_point_slide: POINT_SLIDE, p_is_active: true,
    };
    const { data: pid1, error: eCp1 } = await o.rpc("set_comp_plan", { ...planArgs, p_id: exA?.[0]?.id ?? null, p_base: 5100 });
    check("F2a set_comp_plan 成功（owner）", !eCp1 && typeof pid1 === "string", eCp1?.message);
    planAId = pid1 as string;
    const { data: prow1 } = await o.from("comp_plans").select("base, name").eq("id", planAId).single();
    check("F2a comp_plans 行実在（base=5100）", prow1?.base === 5100 && prow1?.name === "NOX-VERIFY-プランA", JSON.stringify(prow1));
    const { data: pid2, error: eCp2 } = await o.rpc("set_comp_plan", { ...planArgs, p_id: planAId, p_base: 5000 });
    check("F2a set_comp_plan upsert 上書き（同一 id）", !eCp2 && pid2 === planAId, eCp2?.message);
    const { data: prow2 } = await o.from("comp_plans").select("base").eq("id", planAId).single();
    check("F2a upsert 上書き反映（base=5000）", prow2?.base === 5000, `got ${prow2?.base}`);
    check("F2a set_comp_plan audit +2", (await auditCount("set_comp_plan")) === cp0 + 2);

    // 廃止プラン（inactive）を用意
    const { data: exX } = await o.from("comp_plans").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-廃止プラン");
    const { data: pidX, error: eCpX } = await o.rpc("set_comp_plan", {
      ...planArgs, p_id: exX?.[0]?.id ?? null, p_name: "NOX-VERIFY-廃止プラン", p_base: 3000, p_is_active: false,
    });
    check("F2a 廃止プラン作成（is_active=false）", !eCpX && typeof pidX === "string", eCpX?.message);
    planXId = pidX as string;

    // ★mig0104（裁定77）: comp_plans の店内名前一意（大小無視）。
    //   (e) 既存名を大小違いで「新規」作成 → 'duplicate name'／(f) 自分自身の更新は自名のまま通る。
    const { data: pidDup, error: eDup } = await o.rpc("set_comp_plan", {
      ...planArgs, p_id: null, p_name: "nox-verify-プランa", p_base: 4200,
    });
    check("F2a★0104(e) 既存名の大小違いを新規作成＝'duplicate name'",
      !!eDup?.message?.includes("duplicate name"), eDup?.message ?? `通ってしまった id=${pidDup}`);
    const { count: dupLeft } = await o.from("comp_plans")
      .select("id", { count: "exact", head: true }).eq("store_id", storeA1Id).ilike("name", "nox-verify-プランa");
    check("F2a★0104(e) 拒否された行は作られていない", (dupLeft ?? 0) === 1, `got ${dupLeft}`);
    const { data: pidSelf, error: eSelf } = await o.rpc("set_comp_plan", {
      ...planArgs, p_id: planAId, p_base: 5000,
    });
    check("F2a★0104(f) 自身の更新は自分の名前のまま通る（c.id is distinct from p_id）",
      !eSelf && pidSelf === planAId, eSelf?.message);

    // ★mig0134（裁定113/123）: set_comp_plan 19引数化＝product_back_mode/rate/fixed の書き手。
    //   成功2経路（plan_rate 作成・plan_fixed 更新・列反映）＋拒否5種＋列不動＋16引数相当の後方互換（末尾3省略→product_rule/null/null）＋audit +3＝13 assert。
    //   逆張り: RLS_INVERT_0134=1 で13本全反転／RLS_BREAK_0134=1 で列反映1点のみ赤（r2b INVERT/BREAK の局所版）。
    //   fixture は NOX-VERIFY-プラン0134（inactive・再実行冪等・最終状態は product_rule＝後方互換試験の結果そのもの）。
    {
      const INV0134 = process.env.RLS_INVERT_0134 === "1";
      const BRK0134 = process.env.RLS_BREAK_0134 === "1";
      const chk = (label: string, ok: boolean, detail?: string) => check(label, INV0134 ? !ok : ok, detail);
      const has = (e: { message: string } | null, tok: string) => !!e && e.message.includes(tok);
      const full19 = {
        ...planArgs, p_name: "NOX-VERIFY-プラン0134", p_base: 4000, p_is_active: false,
        p_hon_back_mode: "per_count", p_hon_back_rate: null, p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
        p_dohan_back_mode: "per_count", p_dohan_back_rate: null,
      };
      const readPb = async (id: string) =>
        (await o.from("comp_plans").select("product_back_mode, product_back_rate, product_back_fixed").eq("id", id).single()).data;
      const { data: ex34 } = await o.from("comp_plans").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-プラン0134");
      const a0 = await auditCount("set_comp_plan");
      const { data: pidR, error: eR } = await o.rpc("set_comp_plan", {
        ...full19, p_id: ex34?.[0]?.id ?? null, p_product_back_mode: "plan_rate", p_product_back_rate: 20, p_product_back_fixed: null,
      });
      chk("F2a★0134 plan_rate 作成（19引数全明示・rate=20）", !eR && typeof pidR === "string", eR?.message);
      const plan34 = pidR as string;
      const r1 = await readPb(plan34);
      chk("F2a★0134 列反映（plan_rate/20/null）",
        r1?.product_back_mode === "plan_rate" && r1?.product_back_rate === (BRK0134 ? 21 : 20) && r1?.product_back_fixed === null, JSON.stringify(r1));
      const { data: pidF, error: eF } = await o.rpc("set_comp_plan", {
        ...full19, p_id: plan34, p_product_back_mode: "plan_fixed", p_product_back_rate: null, p_product_back_fixed: 500,
      });
      chk("F2a★0134 plan_fixed 更新（fixed=500）", !eF && pidF === plan34, eF?.message);
      const r2 = await readPb(plan34);
      chk("F2a★0134 列反映（plan_fixed/null/500）",
        r2?.product_back_mode === "plan_fixed" && r2?.product_back_rate === null && r2?.product_back_fixed === 500, JSON.stringify(r2));
      // 拒否5種（RPC 権威＝列 CHECK と二段・raise は audit 前）
      const rej = async (over: Record<string, unknown>) =>
        (await o.rpc("set_comp_plan", { ...full19, p_id: plan34, p_product_back_rate: null, p_product_back_fixed: null, ...over })).error;
      chk("F2a★0134 拒否: mode 不正＝'bad product_back_mode'",
        has(await rej({ p_product_back_mode: "per_count" }), "bad product_back_mode"));
      chk("F2a★0134 拒否: plan_rate で rate null＝'bad product_back_rate'",
        has(await rej({ p_product_back_mode: "plan_rate" }), "bad product_back_rate"));
      chk("F2a★0134 拒否: product_rule で rate 非null＝'bad product_back_rate'",
        has(await rej({ p_product_back_mode: "product_rule", p_product_back_rate: 10 }), "bad product_back_rate"));
      chk("F2a★0134 拒否: plan_fixed で fixed 負＝'bad product_back_fixed'",
        has(await rej({ p_product_back_mode: "plan_fixed", p_product_back_fixed: -1 }), "bad product_back_fixed"));
      chk("F2a★0134 拒否: plan_fixed で fixed null＝'bad product_back_fixed'",
        has(await rej({ p_product_back_mode: "plan_fixed" }), "bad product_back_fixed"));
      const r3 = await readPb(plan34);
      chk("F2a★0134 拒否5種は列を動かさない（plan_fixed/null/500 のまま）",
        r3?.product_back_mode === "plan_fixed" && r3?.product_back_rate === null && r3?.product_back_fixed === 500, JSON.stringify(r3));
      // 16引数相当（末尾3省略）＝既定 product_rule/null/null で通る＝後方互換（旧 UI 呼び出し元3箇所の経路）
      const { data: pid16, error: e16 } = await o.rpc("set_comp_plan", { ...full19, p_id: plan34 });
      chk("F2a★0134 16引数相当（末尾3省略）が通る＝後方互換", !e16 && pid16 === plan34, e16?.message);
      const r4 = await readPb(plan34);
      chk("F2a★0134 省略時の既定＝product_rule/null/null",
        r4?.product_back_mode === "product_rule" && r4?.product_back_rate === null && r4?.product_back_fixed === null, JSON.stringify(r4));
      chk("F2a★0134 audit +3（成功3・拒否5は audit 前 raise）", (await auditCount("set_comp_plan")) === a0 + 3);
    }

    // ② set_penalty_config 成功経路（owner・全引数明示・grace 3列反映・audit +1）
    const pc0 = await auditCount("set_penalty_config");
    const { error: ePc } = await o.rpc("set_penalty_config", {
      p_store_id: storeA1Id, p_fine_absent: 10_000, p_fine_late: 3000, p_hours_per_shift: 5.0,
      p_norm_on: true, p_norm_days_flat: 5000, p_norm_days_per: 2000, p_norm_dohan_flat: 3000,
      p_norm_dohan_per: 1500, p_late_grace_min: 10, p_early_grace_min: 30, p_over_grace_min: 90,
    });
    check("F2a set_penalty_config 成功（owner）", !ePc, ePc?.message);
    const { data: pcRow } = await o.from("penalty_config").select("fine_absent, late_grace_min, early_grace_min, over_grace_min").eq("store_id", storeA1Id).single();
    check("F2a penalty_config 行実在（10000/10/30/90）",
      pcRow?.fine_absent === 10_000 && pcRow?.late_grace_min === 10 && pcRow?.early_grace_min === 30 && pcRow?.over_grace_min === 90,
      JSON.stringify(pcRow));
    check("F2a set_penalty_config audit +1", (await auditCount("set_penalty_config")) === pc0 + 1);
    await o.auth.signOut();
  }
  {
    const m = await signIn("managerA1");
    // audit カウント用に owner セッションを1本だけ張って使い回す（サインイン連打はレート制限に当たる）
    const o2 = await signIn("ownerA");
    const oAudit = async (action: string): Promise<number> => {
      const { count } = await o2.from("audit_logs").select("id", { count: "exact", head: true }).eq("action", action);
      return count ?? 0;
    };

    // ③ D3a 分岐: manager から賃金原本2本は forbidden
    const { error: eD3a } = await m.rpc("set_comp_plan", {
      p_id: null, p_store_id: storeA1Id, p_name: "不正", p_base: 1, p_hon_back: 0, p_jonai_back: 0,
      p_dohan_back: 0, p_sales_slide: [], p_point_slide: [], p_is_active: true,
    });
    check("F2a D3a: manager set_comp_plan 拒否", !!eD3a?.message?.includes("forbidden"), eD3a?.message ?? "通ってしまった");
    const { error: eD3b } = await m.rpc("set_penalty_config", {
      p_store_id: storeA1Id, p_fine_absent: 0, p_fine_late: 0, p_hours_per_shift: 5,
      p_norm_on: false, p_norm_days_flat: 0, p_norm_days_per: 0, p_norm_dohan_flat: 0,
      p_norm_dohan_per: 0, p_late_grace_min: 0, p_early_grace_min: 0, p_over_grace_min: 0,
    });
    check("F2a D3a: manager set_penalty_config 拒否", !!eD3b?.message?.includes("forbidden"), eD3b?.message ?? "通ってしまった");

    // ④ set_cast_plan 成功経路（manager・castA1a→プランA・overrides 反映・audit +1）
    const scp0 = await oAudit("set_cast_plan");
    const { data: cpid, error: eScp } = await m.rpc("set_cast_plan", {
      p_cast_id: castIdA, p_plan_id: planAId, p_overrides: { honBack: 4500 },
    });
    check("F2a set_cast_plan 成功（manager）", !eScp && cpid === castIdA, eScp?.message);
    const { data: cpRow } = await m.from("cast_plan").select("plan_id, overrides_json").eq("cast_id", castIdA).is("valid_to", null).single(); // ★0205 版 2: 自分の行は 1 つとは限らない＝開いた行（今月の 1 日から）を見る
    check("F2a cast_plan 行実在（plan_id・overrides 反映）",
      cpRow?.plan_id === planAId && JSON.stringify(cpRow?.overrides_json) === JSON.stringify({ honBack: 4500 }),
      JSON.stringify(cpRow));
    check("F2a set_cast_plan audit +1", (await oAudit("set_cast_plan")) === scp0 + 1);

    // ⑤ inactive プランへの割当 → 'plan inactive' 拒否
    const { error: eInact } = await m.rpc("set_cast_plan", { p_cast_id: castIdA, p_plan_id: planXId, p_overrides: {} });
    check("F2a inactive プラン割当拒否（plan inactive）", !!eInact?.message?.includes("plan inactive"), eInact?.message ?? "通ってしまった");

    // ⑥ set_cast_norm 成功経路（upsert・値反映・audit +1）
    //    mig0042 で 6引数へ置換（4引数版 drop 済）。新2軸（sales/shimei）は表示のみ＝payOf 非接続。
    const scn0 = await oAudit("set_cast_norm");
    const { data: nid, error: eNorm } = await m.rpc("set_cast_norm", {
      p_cast_id: castIdA, p_period: "2026-07", p_days_target: 24, p_dohan_target: 15,
      p_sales_target: 1_000_000, p_shimei_target: 10,
    });
    check("F2a set_cast_norm 成功（manager・6引数）", !eNorm && typeof nid === "string", eNorm?.message);
    const { data: nRow } = await m.from("cast_norms").select("days_target, dohan_target, sales_target, shimei_target").eq("id", nid).single();
    check("F2a cast_norms 行実在（4軸 24/15/1000000/10）",
      nRow?.days_target === 24 && nRow?.dohan_target === 15
      && nRow?.sales_target === 1_000_000 && nRow?.shimei_target === 10, JSON.stringify(nRow));
    check("F2a set_cast_norm audit +1", (await oAudit("set_cast_norm")) === scn0 + 1);

    // ⑦ set_deduction 成功経路（audit +1）★mig0117: 9引数化（非 sanction は 'agreed_cost', false, null）
    const { data: exD } = await m.from("deductions").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-送り代");
    const sd0 = await oAudit("set_deduction");
    const { data: did, error: eDed } = await m.rpc("set_deduction", {
      p_id: exD?.[0]?.id ?? null, p_store_id: storeA1Id, p_name: "NOX-VERIFY-送り代",
      p_amount: 2000, p_per: "day", p_is_active: true,
      p_kind: "agreed_cost", p_basis_confirmed: false, p_basis_note: null,
    });
    check("F2a set_deduction 成功（manager）", !eDed && typeof did === "string", eDed?.message);
    const { data: dRow } = await m.from("deductions").select("amount, per, kind").eq("id", did).single();
    check("F2a deductions 行実在（2000/day・kind=agreed_cost）",
      dRow?.amount === 2000 && dRow?.per === "day" && dRow?.kind === "agreed_cost", JSON.stringify(dRow));
    check("F2a set_deduction audit +1", (await oAudit("set_deduction")) === sd0 + 1);

    // ── ★裁定98（mig0117）: sanction の根拠確認ガード（r1〜r4・fixture は段内で作り段内で消す）──
    {
      const adminD = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const SAN_NAME = "NOX-VERIFY-罰金98";
      await adminD.from("deductions").delete().eq("store_id", storeA1Id).eq("name", SAN_NAME); // 前回残骸の自浄
      const args9 = {
        p_id: null as string | null, p_store_id: storeA1Id, p_name: SAN_NAME,
        p_amount: 5000, p_per: "month", p_is_active: true,
        p_kind: "sanction" as string | null, p_basis_confirmed: false, p_basis_note: null as string | null,
      };
      // (r1) sanction・confirmed=false → 'basis required'（note があっても確認チェックなしは拒否）
      const { error: eR1 } = await m.rpc("set_deduction", { ...args9, p_basis_note: "就業規則第10条" });
      check("裁定98 r1 ★sanction・確認なしは 'basis required'",
        !!eR1 && eR1.message.includes("basis required"), eR1?.message ?? "通ってしまった");
      // (r2) sanction・confirmed=true・note あり → basis_* 3列充填・by=セッション uid
      const { data: uRes } = await m.auth.getUser();
      const mUid = uRes?.user?.id ?? "(uid 取得失敗)";
      const { data: sanId, error: eR2 } = await m.rpc("set_deduction", {
        ...args9, p_basis_confirmed: true, p_basis_note: "就業規則第10条（制裁規定）を確認",
      });
      const { data: sRow } = await adminD.from("deductions")
        .select("kind, basis_confirmed_at, basis_confirmed_by, basis_note").eq("id", sanId ?? "").single();
      check("裁定98 r2 ★sanction 保存＝basis 3列充填＋by=セッション uid",
        !eR2 && sRow?.kind === "sanction" && !!sRow?.basis_confirmed_at
        && sRow?.basis_confirmed_by === mUid && sRow?.basis_note === "就業規則第10条（制裁規定）を確認",
        eR2?.message ?? JSON.stringify({ sRow, mUid }));
      // (r3) update で p_kind=null → kind 不変（教訓43＝null は「不変」・黙戻りで潰さない）
      const { error: eR3 } = await m.rpc("set_deduction", {
        ...args9, p_id: sanId as string, p_kind: null, p_basis_confirmed: true, p_basis_note: "再確認（r3）",
      });
      const { data: s3Row } = await adminD.from("deductions").select("kind, basis_note").eq("id", sanId ?? "").single();
      check("裁定98 r3 ★update p_kind=null は kind 不変（sanction のまま）",
        !eR3 && s3Row?.kind === "sanction" && s3Row?.basis_note === "再確認（r3）",
        eR3?.message ?? JSON.stringify(s3Row));
      // (r4) sanction→agreed_cost へ変更 → basis 3列 null（非 sanction は確認記録を持たない）
      const { error: eR4 } = await m.rpc("set_deduction", {
        ...args9, p_id: sanId as string, p_kind: "agreed_cost", p_basis_confirmed: false, p_basis_note: null,
      });
      const { data: s4Row } = await adminD.from("deductions")
        .select("kind, basis_confirmed_at, basis_confirmed_by, basis_note").eq("id", sanId ?? "").single();
      check("裁定98 r4 ★agreed_cost へ変更＝basis 3列 null",
        !eR4 && s4Row?.kind === "agreed_cost" && s4Row?.basis_confirmed_at === null
        && s4Row?.basis_confirmed_by === null && s4Row?.basis_note === null,
        eR4?.message ?? JSON.stringify(s4Row));
      await adminD.from("deductions").delete().eq("store_id", storeA1Id).eq("name", SAN_NAME); // 段内で消す
    }

    // ⑧ set_custom_back_def 成功経路（cond 深検証の成功系・audit +1）
    const { data: exB } = await m.from("custom_back_defs").select("id").eq("store_id", storeA1Id).eq("name", "NOX-VERIFY-売上2%");
    const sb0 = await oAudit("set_custom_back_def");
    const { data: bid, error: eBk } = await m.rpc("set_custom_back_def", {
      p_id: exB?.[0]?.id ?? null, p_store_id: storeA1Id, p_name: "NOX-VERIFY-売上2%",
      p_basis: "sales", p_value: 2, p_cond: { metric: "sales", min: 1_500_000 }, p_is_active: true,
    });
    check("F2a set_custom_back_def 成功（manager・cond あり）", !eBk && typeof bid === "string", eBk?.message);
    const { data: bRow } = await m.from("custom_back_defs").select("basis, value, cond_json").eq("id", bid).single();
    // jsonb はキー順を正規化する（短いキー順）ため stringify 比較でなくフィールド比較
    const bCond = bRow?.cond_json as { metric?: string; min?: number } | null;
    check("F2a custom_back_defs 行実在（sales/2/cond）",
      bRow?.basis === "sales" && bRow?.value === 2 && bCond?.metric === "sales" && bCond?.min === 1_500_000,
      JSON.stringify(bRow));
    check("F2a set_custom_back_def audit +1", (await oAudit("set_custom_back_def")) === sb0 + 1);

    // D1a: manager は comp_plans 全行（プランA＋廃止プラン）
    const { data: mPlans } = await m.from("comp_plans").select("id");
    check("F2a D1a: manager comp_plans 全行（2本以上・A/廃止 含む）",
      (mPlans ?? []).length >= 2 && !!mPlans?.find((r) => r.id === planAId) && !!mPlans?.find((r) => r.id === planXId),
      `got ${(mPlans ?? []).length}`);
    await o2.auth.signOut();
    await m.auth.signOut();
  }
  {
    // D1a: castA1a＝割当プランのみ可視・cast_plan 自分行のみ・パターン3可視
    const c = await signIn("castA1a");
    const { data: cPlans } = await c.from("comp_plans").select("id");
    check("F2a D1a: castA1a comp_plans = 自プランのみ（1行・廃止プラン不可視）",
      (cPlans ?? []).length === 1 && cPlans?.[0]?.id === planAId, `got ${(cPlans ?? []).length}`);
    const { data: cCp } = await c.from("cast_plan").select("cast_id, valid_to");
    // ★0205 版 2（2026-11-24 04:37 適用）: 日付なしの保存は前の月の末日で閉じて今月の 1 日から新しい行（前の月の下書きを変えない）＝自分の行は 1 つとは限らない。見るのは「自分の行だけ・開いた行は 1 つ」
    check("F2a castA1a cast_plan = 自分の行だけ（開いた行 1）", (cCp ?? []).length >= 1 && (cCp ?? []).every((r) => r.cast_id === castIdA) && (cCp ?? []).filter((r) => r.valid_to === null).length === 1, `got ${JSON.stringify(cCp)}`);
    const { data: cPc } = await c.from("penalty_config").select("id");
    check("F2a castA1a penalty_config 可視（パターン3）", (cPc ?? []).length === 1, `got ${(cPc ?? []).length}`);
    await c.auth.signOut();

    // D1a: castA1b（未割当）＝comp_plans 0行・cast_plan 0行
    const c2 = await signIn("castA1b");
    const { data: c2Plans } = await c2.from("comp_plans").select("id");
    check("F2a D1a: castA1b comp_plans = 0行（未割当）", (c2Plans ?? []).length === 0, `got ${(c2Plans ?? []).length}`);
    const { data: c2Cp } = await c2.from("cast_plan").select("cast_id");
    check("F2a castA1b cast_plan = 0行", (c2Cp ?? []).length === 0, `got ${(c2Cp ?? []).length}`);
    await c2.auth.signOut();

    // staffA1: cast_plan 0行（差し戻し裁定＝賃金条件の原本は staff 遮断）
    const s = await signIn("staffA1");
    const { data: sCp } = await s.from("cast_plan").select("cast_id");
    check("F2a staffA1 cast_plan = 0行（staff 遮断）", (sCp ?? []).length === 0, `got ${(sCp ?? []).length}`);
    // ★mig0105（裁定81）: comp_plans も staff 遮断＝cast_plan_select と同じ裁定へ揃えた。
    //   0105 適用前は staff に自店全行が見えていた（2026-08-27 実測 rows=2）＝この assert が回帰を固定する。
    const { data: sPl, error: eSPl } = await s.from("comp_plans").select("id");
    check("F2a staffA1 comp_plans = 0行（staff 遮断・0105）",
      !eSPl && (sPl ?? []).length === 0, eSPl?.message ?? `got ${(sPl ?? []).length}`);
    await s.auth.signOut();
  }
  {
    // 退職 cast: capture-and-restore で castA1a を失効 → comp_plans/cast_plan 0行 → 復元
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: urow } = await admin.from("users").select("id").eq("email", FIXTURE_USERS.castA1a.email).single();
    const castUserId = urow!.id as string;
    const { data: act } = await admin.from("memberships").select("id").eq("user_id", castUserId).eq("is_active", true);
    const capturedIds = (act ?? []).map((r) => r.id as string);
    check("F2a 退職回帰 capture: アクティブ membership ≥1", capturedIds.length >= 1, `got ${capturedIds.length}`);
    await admin.from("memberships").update({ is_active: false }).eq("user_id", castUserId);
    try {
      const c = await signIn("castA1a");
      const { data: rPlans } = await c.from("comp_plans").select("id");
      const { data: rCp } = await c.from("cast_plan").select("cast_id");
      check("F2a 退職 cast: comp_plans = 0行", (rPlans ?? []).length === 0, `got ${(rPlans ?? []).length}`);
      check("F2a 退職 cast: cast_plan = 0行", (rCp ?? []).length === 0, `got ${(rCp ?? []).length}`);
      await c.auth.signOut();
    } finally {
      if (capturedIds.length) {
        await admin.from("memberships").update({ is_active: true }).in("id", capturedIds);
      }
    }
    const c2 = await signIn("castA1a");
    const { data: rPlans2 } = await c2.from("comp_plans").select("id");
    check("F2a 退職回帰 復元後: comp_plans 再可視（1行）", (rPlans2 ?? []).length === 1, `got ${(rPlans2 ?? []).length}`);
    await c2.auth.signOut();
  }

  // ── managerB1: org B のみ・org A データ 0行 ──
  {
    const c = await signIn("managerB1");
    check("managerB1 orgs = B のみ", sameSet(await names(c, "orgs"), [ORG_B]));
    check("managerB1 stores = B1 のみ", sameSet(await names(c, "stores"), [STORE_B1]));
    const { data: casts } = await c.from("casts").select("id");
    check("managerB1 casts = 0行（org A の cast 不可視）", (casts ?? []).length === 0, `got ${(casts ?? []).length}`);
    const { data: mems } = await c.from("memberships").select("id");
    check("managerB1 memberships = 自店1行", (mems ?? []).length === 1, `got ${(mems ?? []).length}`);
    const { data: prods } = await c.from("products").select("id");
    check("managerB1 products = 0行（org A 商品の不可視）", (prods ?? []).length === 0, `got ${(prods ?? []).length}`);
    // F2a クロス org: org A の cast への set_cast_plan は forbidden（cast org 照合）
    const { error: eX } = await c.rpc("set_cast_plan", { p_cast_id: castIdA, p_plan_id: planAId, p_overrides: {} });
    check("F2a クロス org set_cast_plan 拒否", !!eX?.message?.includes("forbidden"), eX?.message ?? "通ってしまった");
    await c.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // F1a: 退職回帰（方式A・capture-and-restore）
  // 部分ユニーク（1ユーザー1アクティブ）と干渉しない書き方:
  //   アクティブ行の id 集合をキャプチャ → 全行 false → 0行 assert → キャプチャ集合のみ復元。
  //   複数 membership 時代（F4）でも元の状態に正確に戻る。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: urow } = await admin
      .from("users")
      .select("id")
      .eq("email", FIXTURE_USERS.managerA1.email)
      .single();
    const managerUserId = urow!.id as string;

    // capture: 現在アクティブな membership の id 集合
    const { data: act } = await admin
      .from("memberships")
      .select("id")
      .eq("user_id", managerUserId)
      .eq("is_active", true);
    const capturedIds = (act ?? []).map((r) => r.id as string);
    check("退職回帰 capture: アクティブ membership ≥1", capturedIds.length >= 1, `got ${capturedIds.length}`);

    // flip: 全行を失効
    const { error: eFlip } = await admin
      .from("memberships")
      .update({ is_active: false })
      .eq("user_id", managerUserId);
    check("退職回帰 flip 成功", !eFlip, eFlip?.message);

    try {
      // assert: 完全失効（orgs/users/stores/products すべて 0行＝方式A の効果）
      const c = await signIn("managerA1"); // auth 自体は生きている（失効は RLS 層）
      for (const table of ["orgs", "users", "stores", "products"]) {
        const { data, error } = await c.from(table).select("id");
        check(`退職回帰: ${table} = 0行`, !error && (data ?? []).length === 0, error?.message ?? `got ${(data ?? []).length}`);
      }
      const { data: role } = await c.rpc("auth_role");
      check("退職回帰: auth_role = null", role === null, `got ${JSON.stringify(role)}`);
      await c.auth.signOut();
    } finally {
      // restore: キャプチャした id 集合のみ復元（部分ユニークと干渉しない）
      if (capturedIds.length) {
        const { error: eRestore } = await admin
          .from("memberships")
          .update({ is_active: true })
          .in("id", capturedIds);
        check("退職回帰 restore 成功", !eRestore, eRestore?.message);
      }
    }

    // assert: 再可視
    const c2 = await signIn("managerA1");
    check("退職回帰: 復元後 orgs 再可視", sameSet(await names(c2, "orgs"), [ORG_A]));
    await c2.auth.signOut();
  }

  // ══════════════════════════════════════════════════════════
  // E1: 料金設定（mig0051・set_store_pricing/スナップショット非遡及/日報凍結）
  //   ★全ゴールデンの後に配置＝A1 の料金を一時変更して末尾で defaults へ復元する
  //   （途中で落ちても次 run 冒頭の goldens は checks スナップショット参照＝伝票単位で自己完結、
  //    かつ本セクション再走で復元される）。実呼び必須＝prosrc 緑 ≠ runtime success（承認条件2）。
  //   values: 変更セット 100/200/300/15/8/500/up → 復元 0/0/0/10/5/100/down（=列 defaults）。
  // ══════════════════════════════════════════════════════════
  {
    const PRICING_KEYS = ["hon_fee", "jonai_fee", "dohan_fee", "service_rate", "card_tax_rate", "round_unit", "round_mode"];
    const setPricing = (c: SupabaseClient, storeId: string, v: [number, number, number, number, number, number, string]) =>
      c.rpc("set_store_pricing", {
        p_store_id: storeId, p_hon_fee: v[0], p_jonai_fee: v[1], p_dohan_fee: v[2],
        p_service_rate: v[3], p_card_tax_rate: v[4], p_round_unit: v[5], p_round_mode: v[6],
      });
    const DEFAULTS: [number, number, number, number, number, number, string] = [0, 0, 0, 10, 5, 100, "down"];
    const CHANGED: [number, number, number, number, number, number, string] = [100, 200, 300, 15, 8, 500, "up"];

    // ── 拒否系（staff/cast/他org manager/同org 他店 manager）──
    {
      const st = await signIn("staffA1");
      const { error } = await setPricing(st, storeA1Id, CHANGED);
      check("E1 staffA1 set_store_pricing 拒否", !!error?.message?.includes("forbidden"), error?.message ?? "通ってしまった");
      const ca = await signIn("castA1a");
      const { error: eC } = await setPricing(ca, storeA1Id, CHANGED);
      check("E1 castA1a set_store_pricing 拒否", !!eC?.message?.includes("forbidden"), eC?.message ?? "通ってしまった");
      const mb = await signIn("managerB1");
      const { error: eB } = await setPricing(mb, storeA1Id, CHANGED);
      check("E1 managerB1（他org）set_store_pricing 拒否", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
    }
    {
      // 同 org 他店: managerA1 → A2（store id は ownerA で解決＝manager からは stores 不可視でも RPC は id 指定で叩ける）
      const ow = await signIn("ownerA");
      const { data: a2 } = await ow.from("stores").select("id").eq("name", STORE_A2);
      const storeA2Id = a2?.[0]?.id as string;
      const mg = await signIn("managerA1");
      const { error } = await setPricing(mg, storeA2Id, CHANGED);
      check("E1 managerA1（同org 他店）set_store_pricing 拒否", !!error?.message?.includes("forbidden"), error?.message ?? "通ってしまった");
      // owner は org 内他店に設定可（成功→即 defaults 復元）
      const { error: eO } = await setPricing(ow, storeA2Id, CHANGED);
      check("E1 ownerA が A2 に設定可", !eO, eO?.message);
      const { error: eR } = await setPricing(ow, storeA2Id, DEFAULTS);
      check("E1 ownerA A2 復元", !eR, eR?.message);
    }

    // ── 本線（managerA1・A1）: 非遡及 → 変更 → 7列 → audit → 新規スナップショット ──
    {
      const mg = await signIn("managerA1");
      // 変更前に open（既存 open 再利用でも当 run は defaults 期＝10/100/down）
      const { data: chk1, error: eOpen1 } = await mg.rpc("check_open", { p_seat_id: seatId });
      check("E1 変更前 check_open 成功", !eOpen1 && typeof chk1 === "string", eOpen1?.message);
      const { data: s1 } = await mg.from("checks").select("service_rate, round_unit, round_mode").eq("id", chk1 as string);
      check("E1 変更前伝票のスナップショット = 10/100/down",
        s1?.[0]?.service_rate === 10 && s1?.[0]?.round_unit === 100 && s1?.[0]?.round_mode === "down", JSON.stringify(s1));

      const { error: eSet } = await setPricing(mg, storeA1Id, CHANGED);
      check("E1 managerA1（自店）set_store_pricing 成功", !eSet, eSet?.message);

      const { data: st } = await mg.from("stores")
        .select("hon_fee, jonai_fee, dohan_fee, service_rate, card_tax_rate, round_unit, round_mode")
        .eq("id", storeA1Id);
      const r = st?.[0] as Record<string, unknown> | undefined;
      check("E1 stores 7列が送信値に更新",
        r?.hon_fee === 100 && r?.jonai_fee === 200 && r?.dohan_fee === 300 && r?.service_rate === 15
        && r?.card_tax_rate === 8 && r?.round_unit === 500 && r?.round_mode === "up", JSON.stringify(r));

      // audit: action='set_store_pricing'・before/after が7キー合成 jsonb（承認条件2）
      const ow = await signIn("ownerA");
      const { data: al } = await ow.from("audit_logs").select("before_json, after_json")
        .eq("action", "set_store_pricing").eq("target", `stores:${storeA1Id}`)
        .order("at", { ascending: false }).limit(1);
      const bj = al?.[0]?.before_json as Record<string, unknown> | null;
      const aj = al?.[0]?.after_json as Record<string, unknown> | null;
      check("E1 audit 行生成（action=set_store_pricing）", (al ?? []).length === 1, `got ${(al ?? []).length}`);
      check("E1 audit before = 7キー合成 jsonb（settings_json 非混入）",
        !!bj && sameSet(Object.keys(bj), PRICING_KEYS), JSON.stringify(bj && Object.keys(bj)));
      check("E1 audit after = 7キー合成 jsonb・変更後値",
        !!aj && sameSet(Object.keys(aj), PRICING_KEYS) && aj.service_rate === 15 && aj.round_unit === 500,
        JSON.stringify(aj));
      check("E1 audit before に変更前値（service_rate=10）", bj?.service_rate === 10, JSON.stringify(bj));

      // 非遡及: open 中伝票は旧値のまま
      const { data: s2 } = await mg.from("checks").select("service_rate, round_unit, round_mode").eq("id", chk1 as string);
      check("E1 ★非遡及: open 中伝票のスナップショットは旧値のまま（10/100/down）",
        s2?.[0]?.service_rate === 10 && s2?.[0]?.round_unit === 100 && s2?.[0]?.round_mode === "down", JSON.stringify(s2));

      // 新規 open は新値をスナップショット（同一卓は open 再利用のため一旦 void して開け直す）
      const { error: eV1 } = await mg.rpc("check_void", { p_check_id: chk1, p_reason: "E1検証" });
      check("E1 変更前伝票 void", !eV1, eV1?.message);
      const { data: chk2, error: eOpen2 } = await mg.rpc("check_open", { p_seat_id: seatId });
      check("E1 変更後 check_open 成功", !eOpen2 && typeof chk2 === "string" && chk2 !== chk1, eOpen2?.message);
      const { data: s3 } = await mg.from("checks").select("service_rate, round_unit, round_mode").eq("id", chk2 as string);
      check("E1 ★変更後の新規伝票は新値をスナップショット（15/500/up）",
        s3?.[0]?.service_rate === 15 && s3?.[0]?.round_unit === 500 && s3?.[0]?.round_mode === "up", JSON.stringify(s3));
      const { error: eV2 } = await mg.rpc("check_void", { p_check_id: chk2, p_reason: "E1検証" });
      check("E1 変更後伝票 void（掃除）", !eV2, eV2?.message);

      // 復元（列 defaults と同値）
      const { error: eRes } = await setPricing(mg, storeA1Id, DEFAULTS);
      check("E1 A1 復元", !eRes, eRes?.message);
      const { data: st2 } = await mg.from("stores").select("service_rate, round_unit, round_mode").eq("id", storeA1Id);
      check("E1 復元後 = defaults", st2?.[0]?.service_rate === 10 && st2?.[0]?.round_unit === 100 && st2?.[0]?.round_mode === "down", JSON.stringify(st2));
    }

    // ── 日報凍結（B1・org B＝A1 の goldens と完全独立）──
    // 固定 idem key で再走冪等（初回=card_tax 9 で締め→凍結。以後の run は already-closed を
    // 同一キーで成功リプレイ＝行は初回の 9 のまま）。2020-01-01 は伝票ゼロ日＝open_checks 0。
    {
      const mb = await signIn("managerB1");
      const { data: b1 } = await mb.from("stores").select("id").eq("name", STORE_B1);
      const storeB1Id = b1?.[0]?.id as string;
      const { error: eSet } = await setPricing(mb, storeB1Id, [0, 0, 0, 10, 9, 100, "down"]);
      check("E1 managerB1（自店 B1）set_store_pricing 成功", !eSet, eSet?.message);
      const { error: eClose } = await mb.rpc("daily_report_close", {
        p_store_id: storeB1Id, p_biz_date: "2020-01-01",
        p_idem_key: "e1510000-0000-4000-8000-000000000051",
      });
      check("E1 B1 日報締め成功（初回 or 冪等リプレイ）", !eClose, eClose?.message);
      const { data: dr } = await mb.from("daily_reports").select("card_tax_rate").eq("store_id", storeB1Id).eq("biz_date", "2020-01-01");
      check("E1 ★日報は締め時点の税率を凍結（card_tax_rate=9・以後の設定変更に非追随）",
        dr?.[0]?.card_tax_rate === 9, JSON.stringify(dr));
      const { error: eRes } = await setPricing(mb, storeB1Id, DEFAULTS);
      check("E1 B1 復元", !eRes, eRes?.message);
      const { data: st3 } = await mb.from("stores").select("card_tax_rate").eq("id", storeB1Id);
      check("E1 B1 復元後 card_tax_rate=5・凍結行は 9 のまま独立", st3?.[0]?.card_tax_rate === 5, JSON.stringify(st3));
    }
  }

  // ══════════════════════════════════════════════════════════
  // B4: 時間料金自動計算（mig0052・set_store_time_pricing/check_time_charge_apply）
  //   E1 の直後・A1 の pricing は E1 で defaults 復元済み。時間制6設定を一時変更し、finally で
  //   check_lines→checks→設定 defaults の依存順で全消しする（段内動的生成の原則）。
  //   実呼び必須＝prosrc 緑 ≠ runtime success。started_at は service キーで巻き戻し（RPC 経路に
  //   時計操作は無い＝伝票 UPDATE ポリシーは authenticated に無く service のみ）。境界 90/120 を避けた
  //   100分/160分（プローブと同一の決定的値）。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const TIME_KEYS = ["set_min", "set_fee", "ext_min", "ext_fee", "time_mode", "time_per"];
    type TP = [number, number, number, number, string, string];
    const setTP = (c: SupabaseClient, storeId: string, v: TP) =>
      c.rpc("set_store_time_pricing", {
        p_store_id: storeId, p_set_min: v[0], p_set_fee: v[1], p_ext_min: v[2],
        p_ext_fee: v[3], p_time_mode: v[4], p_time_per: v[5],
      });
    const TIME_DEFAULTS: TP = [60, 0, 30, 0, "manual", "table"];
    const rewind = (id: string, min: number) =>
      admin.from("checks").update({ started_at: new Date(Date.now() - min * 60_000).toISOString() }).eq("id", id);
    const wipe = async (id: string) => {
      await admin.from("payments").delete().eq("check_id", id);
      await admin.from("check_lines").delete().eq("check_id", id);
      await wipeStockTrig(admin); // mig0061: 自 fixture の sale/sale_remove/void_recredit を掃く
      await admin.from("checks").delete().eq("id", id);
    };
    const opened: string[] = [];

    try {
      // storeA2Id を owner で解決（manager からは stores 不可視・RPC は id 指定で叩ける＝E1 と同型）
      const ow = await signIn("ownerA");
      const { data: a2 } = await ow.from("stores").select("id").eq("name", STORE_A2);
      const storeA2Id = a2?.[0]?.id as string;

      // ── 認可拒否（staff/cast/他org manager/同org 他店 manager）──
      const CHG: TP = [90, 6000, 20, 3000, "auto", "person"];
      {
        const st = await signIn("staffA1");
        const { error } = await setTP(st, storeA1Id, CHG);
        check("B4 staffA1 set_store_time_pricing 拒否", !!error?.message?.includes("forbidden"), error?.message ?? "通ってしまった");
        const ca = await signIn("castA1a");
        const { error: eC } = await setTP(ca, storeA1Id, CHG);
        check("B4 castA1a set_store_time_pricing 拒否", !!eC?.message?.includes("forbidden"), eC?.message ?? "通ってしまった");
        const mb = await signIn("managerB1");
        const { error: eB } = await setTP(mb, storeA1Id, CHG);
        check("B4 managerB1（他org）set_store_time_pricing 拒否", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
        const mg = await signIn("managerA1");
        const { error: eS } = await setTP(mg, storeA2Id, CHG);
        check("B4 managerA1（同org 他店）set_store_time_pricing 拒否", !!eS?.message?.includes("forbidden"), eS?.message ?? "通ってしまった");
      }

      // ── bad values（列 CHECK と同値の raise 'bad time pricing'）──
      {
        const mg = await signIn("managerA1");
        const bad = async (label: string, v: TP) => {
          const { error } = await setTP(mg, storeA1Id, v);
          check(`B4 bad values 拒否: ${label}`, !!error?.message?.includes("bad time pricing"), error?.message ?? "通ってしまった");
        };
        await bad("ext_min=0（除算ガード）", [60, 0, 0, 0, "manual", "table"]);
        await bad("set_min=2000（>1440）", [2000, 0, 30, 0, "manual", "table"]);
        await bad("time_mode 不正トークン", [60, 0, 30, 0, "xx", "table"]);
        await bad("time_per 不正トークン", [60, 0, 30, 0, "manual", "xx"]);
      }

      // ── manager 自店成功 + 6値読み戻し + audit 6キー合成 ──
      {
        const mg = await signIn("managerA1");
        const READBACK: TP = [90, 6000, 20, 3000, "auto", "person"];
        const { error: eSet } = await setTP(mg, storeA1Id, READBACK);
        check("B4 managerA1（自店）set_store_time_pricing 成功", !eSet, eSet?.message);
        const { data: st } = await mg.from("stores")
          .select("set_min, set_fee, ext_min, ext_fee, time_mode, time_per").eq("id", storeA1Id);
        const r = st?.[0] as Record<string, unknown> | undefined;
        check("B4 stores 時間制6列が送信値に更新",
          r?.set_min === 90 && r?.set_fee === 6000 && r?.ext_min === 20 && r?.ext_fee === 3000
          && r?.time_mode === "auto" && r?.time_per === "person", JSON.stringify(r));
        const { data: al } = await ow.from("audit_logs").select("before_json, after_json")
          .eq("action", "set_store_time_pricing").eq("target", `stores:${storeA1Id}`)
          .order("at", { ascending: false }).limit(1);
        const bj = al?.[0]?.before_json as Record<string, unknown> | null;
        const aj = al?.[0]?.after_json as Record<string, unknown> | null;
        check("B4 audit 行生成（action=set_store_time_pricing）", (al ?? []).length === 1, `got ${(al ?? []).length}`);
        check("B4 audit before = 6キー合成 jsonb（settings_json 非混入）",
          !!bj && sameSet(Object.keys(bj), TIME_KEYS), JSON.stringify(bj && Object.keys(bj)));
        check("B4 audit after = 6キー合成 jsonb・変更後値（set_fee=6000/time_per=person）",
          !!aj && sameSet(Object.keys(aj), TIME_KEYS) && aj.set_fee === 6000 && aj.time_per === "person",
          JSON.stringify(aj));
      }

      // ── 実呼び本丸（table モード・units=1）: open スナップ → apply → 再 apply（重複しない）──
      let cid1 = "";
      {
        const mg = await signIn("managerA1");
        const BILLING: TP = [60, 5000, 30, 2000, "auto", "table"];
        const { error: eB } = await setTP(mg, storeA1Id, BILLING);
        check("B4 本丸 billing 設定成功（60/5000/30/2000/auto/table）", !eB, eB?.message);
        const { data: c1, error: eO } = await mg.rpc("check_open", { p_seat_id: seatId, p_people: 3, p_nom_type: "free" });
        check("B4 本丸 check_open 成功", !eO && typeof c1 === "string", eO?.message);
        cid1 = c1 as string; opened.push(cid1);
        const { data: sn } = await mg.from("checks").select("set_min, set_fee, ext_min, ext_fee, time_per").eq("id", cid1);
        check("B4 open スナップ5値 = 60/5000/30/2000/table",
          sn?.[0]?.set_min === 60 && sn?.[0]?.set_fee === 5000 && sn?.[0]?.ext_min === 30
          && sn?.[0]?.ext_fee === 2000 && sn?.[0]?.time_per === "table", JSON.stringify(sn?.[0]));

        // ★時計スキュー余裕（2026-07-27）: rewind は client 時刻で started_at を置き、elapsed は
        //   サーバ now() で floor される。client が僅かに進んでいると 100分巻戻し→elapsed 99 となり
        //   直下の `>=100` がゼロ余裕で落ちる（実測スキュー ≈215ms）。101 へ +1 して余裕を作る。
        //   ★期待値は不変: blocks=(v_d-set_min+ext_min-1)/ext_min（整数除算・set60/ext30）＝
        //     blocks=2 の区間は v_d∈[91,120] ゆえ 100 も 101 も同区間＝units=1/set_c=5000/ext_c=4000/total=9000 は同値。
        await rewind(cid1, 101);
        const { data: r1, error: eA1 } = await mg.rpc("check_time_charge_apply", { p_check_id: cid1 });
        const j1 = r1 as Record<string, unknown> | null;
        check("B4 apply 1回目: units=1/blocks=2/total=9000（elapsed≈100）",
          !eA1 && j1?.units === 1 && j1?.blocks === 2 && j1?.set_c === 5000 && j1?.ext_c === 4000
          && j1?.total === 9000 && (j1?.elapsed_min as number) >= 100 && (j1?.elapsed_min as number) <= 101,
          eA1?.message ?? JSON.stringify(j1));
        // ★mig0089 行分離→★mig0097 ブロック行化（段54 張り替え）: set 行＋extension ブロック行（#1..#n）。
        //   set=開栓時凍結 5000×qty1（block_no=0）・ext=各ブロック 2000×qty(units)・Σ=返り値 total（総額保存則）
        const { data: l1 } = await admin.from("check_lines").select("*").eq("check_id", cid1).eq("time_auto", true).order("sort_order");
        const Ls = (l1 ?? []) as Record<string, unknown>[];
        const Lset = Ls.find((l) => l.fee_kind === "set");
        const Lexts = Ls.filter((l) => l.fee_kind === "extension");
        check("B4 自動行 = 3本（0097 ブロック行化）: set=5000×1(block0)・ext #1/#2=各2000×qty1・Σ=9000",
          Ls.length === 3
          && Lset?.kind === "time" && Lset?.pay_group === "A" && Lset?.unit_price_snapshot === 5000
          && Lset?.qty === 1 && Lset?.line_total === 5000 && Lset?.name_snapshot === "セット料金(60分)"
          && Lset?.block_no === 0
          && Lexts.length === 2
          && Lexts.every((l, i) => l.kind === "time" && l.pay_group === "A" && l.unit_price_snapshot === 2000
            && l.qty === 1 && l.line_total === 2000 && l.block_no === i + 1
            && l.name_snapshot === `延長料金(30分) #${i + 1}`)
          && Ls.reduce((a, l) => a + (l.line_total as number), 0) === 9000,
          JSON.stringify(Ls));

        await rewind(cid1, 160);
        const { data: r2, error: eA2 } = await mg.rpc("check_time_charge_apply", { p_check_id: cid1 });
        const j2 = r2 as Record<string, unknown> | null;
        check("B4 apply 2回目: blocks=4/total=13000", !eA2 && j2?.blocks === 4 && j2?.total === 13000, eA2?.message ?? JSON.stringify(j2));
        const { data: l2 } = await admin.from("check_lines").select("id, fee_kind, line_total, block_no").eq("check_id", cid1).eq("time_auto", true);
        const L2set = (l2 ?? []).find((l) => l.fee_kind === "set");
        const L2exts = (l2 ?? []).filter((l) => l.fee_kind === "extension");
        // ★mig0097: 確定ブロック #1/#2 は初回 apply の行が同一 id のまま凍結・#3/#4 が増える＝計5本
        check("B4 再呼びで set 同一 id 不変・確定 ext #1/#2 も同一 id で凍結・#3/#4 追加＝ext 4本 8000・Σ=13000",
          (l2 ?? []).length === 5 && L2set?.id === Lset?.id && L2set?.line_total === 5000
          && L2exts.length === 4
          && Lexts.every((old) => L2exts.some((now) => now.id === old.id && now.block_no === old.block_no && now.line_total === 2000))
          && L2exts.reduce((a, l) => a + (l.line_total as number), 0) === 8000, JSON.stringify(l2));
      }

      // ── 非遡及: 店の時間制を変えても open 中伝票はスナップ値で計算し続ける ──
      {
        const mg = await signIn("managerA1");
        await rewind(cid1, 160); // 決定的に 160分へ再アンカー
        const { error: eChg } = await setTP(mg, storeA1Id, [120, 9999, 15, 9999, "auto", "table"]);
        check("B4 非遡及: 店の時間制を変更（120/9999/15/9999）", !eChg, eChg?.message);
        const { data: r3, error: eA3 } = await mg.rpc("check_time_charge_apply", { p_check_id: cid1 });
        const j3 = r3 as Record<string, unknown> | null;
        check("B4 ★非遡及: 変更後 apply も total=13000（open スナップ値で計算・店の新値に非追随）",
          !eA3 && j3?.total === 13000, eA3?.message ?? JSON.stringify(j3));
        const { data: sn } = await mg.from("checks").select("set_fee").eq("id", cid1);
        check("B4 非遡及: 伝票スナップの set_fee は 5000 のまま", sn?.[0]?.set_fee === 5000, JSON.stringify(sn?.[0]));
      }
      await wipe(cid1);

      // ── person モード: units=people ──
      {
        const mg = await signIn("managerA1");
        const { error: eSet } = await setTP(mg, storeA1Id, [60, 5000, 30, 2000, "auto", "person"]);
        check("B4 person モード 設定成功", !eSet, eSet?.message);
        const { data: c2, error: eO } = await mg.rpc("check_open", { p_seat_id: seatId, p_people: 3, p_nom_type: "free" });
        check("B4 person モード check_open（people=3）", !eO && typeof c2 === "string", eO?.message);
        const cid2 = c2 as string; opened.push(cid2);
        await rewind(cid2, 100);
        const { data: r4, error: eA4 } = await mg.rpc("check_time_charge_apply", { p_check_id: cid2 });
        const j4 = r4 as Record<string, unknown> | null;
        // units=3・blocks=2 → set_c=15000・ext_c=12000・total=27000
        check("B4 ★person: units=3/total=27000（5000×3 + 2×2000×3）",
          !eA4 && j4?.units === 3 && j4?.total === 27000 && j4?.set_c === 15000 && j4?.ext_c === 12000,
          eA4?.message ?? JSON.stringify(j4));
        await wipe(cid2);
      }

      // ── closed 拒否（status<>open が先・'not open'）──
      {
        const mg = await signIn("managerA1");
        const { data: c3 } = await mg.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
        const cid3 = c3 as string; opened.push(cid3);
        await admin.from("checks").update({ status: "closed", closed_at: new Date().toISOString() }).eq("id", cid3);
        const { error: eA } = await mg.rpc("check_time_charge_apply", { p_check_id: cid3 });
        check("B4 closed 伝票は apply 拒否（'not open'）", !!eA?.message?.includes("not open"), eA?.message ?? "通ってしまった");
        await wipe(cid3);
      }

      // ── has payments 拒否（入金後は合計を動かさない）──
      {
        const mg = await signIn("managerA1");
        const { data: c4 } = await mg.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
        const cid4 = c4 as string; opened.push(cid4);
        const { data: crow } = await admin.from("checks").select("org_id, store_id, created_by").eq("id", cid4);
        const cr = crow?.[0] as Record<string, unknown>;
        await admin.from("payments").insert({
          org_id: cr.org_id, store_id: cr.store_id, check_id: cid4, pay_group: "A",
          method: "cash", amount: 1000, by_user_id: cr.created_by,
        });
        const { error: eA } = await mg.rpc("check_time_charge_apply", { p_check_id: cid4 });
        check("B4 payments 有りは apply 拒否（'has payments'）", !!eA?.message?.includes("has payments"), eA?.message ?? "通ってしまった");
        await wipe(cid4);
      }

      // ── ★#154（裁定427 ②・Agoora 確定 10/26 ①・mig move_seat_auto_ext_154）: 自動延長の店で、時間の反映（会計タブ）の前に VIP へ移す ──
      //   専用の席 3 つ（卓 1・VIP 2）と VIP のルール 2 本（セット ¥9,000・延長 30 分 ¥6,000）を service で足し、この段の finally で消す（A1 の卓のルールは 0 本＝店の基本 60 分 ¥5,000／30 分 ¥2,000）。
      //   101 分（#1 は済み・#2 が進行中）に、反映を呼ばずに VIP へ：セットの行は ¥5,000 のまま・#1 は卓の ¥2,000・#2 から VIP の ¥6,000（直す前はセット ¥9,000・後の反映で #1 も #2 も ¥6,000）。
      {
        const mg = await signIn("managerA1");
        const { data: so } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
        const org154 = so?.org_id as string;
        const { data: s154 } = await admin.from("seats").insert([
          { org_id: org154, store_id: storeA1Id, name: "NOX-154-RLS-卓", kind: "卓" }, { org_id: org154, store_id: storeA1Id, name: "NOX-154-RLS-VIP1", kind: "VIP" }, { org_id: org154, store_id: storeA1Id, name: "NOX-154-RLS-VIP2", kind: "VIP" },
        ]).select("id, name");
        const seat154 = (n: string) => (s154 ?? []).find((r) => r.name === n)?.id as string;
        const { data: r154 } = await admin.from("pricing_rules").insert([
          { org_id: org154, store_id: storeA1Id, fee_kind: "set", seat_kind: "VIP", amount: 9000, duration_min: 60, priority: 10, is_active: true, name: "NOX-154-RLS セット VIP" },
          { org_id: org154, store_id: storeA1Id, fee_kind: "extension", seat_kind: "VIP", amount: 6000, duration_min: 30, priority: 10, is_active: true, name: "NOX-154-RLS 延長 VIP" },
        ]).select("id");
        const mine154: string[] = [];
        try {
          const { error: eT } = await setTP(mg, storeA1Id, [60, 5000, 30, 2000, "auto", "table"]);
          check("B4 #154 準備: 自動延長 60/5000/30/2000・専用の席 3 つ・VIP のルール 2 本", !eT && (s154 ?? []).length === 3 && (r154 ?? []).length === 2, eT?.message ?? JSON.stringify({ seats: (s154 ?? []).length, rules: (r154 ?? []).length }));
          const autoLines = async (id: string) => {
            const { data } = await admin.from("check_lines").select("fee_kind, block_no, line_total").eq("check_id", id).eq("time_auto", true).order("block_no");
            const L = (data ?? []) as { fee_kind: string; block_no: number | null; line_total: number }[];
            return { set: L.filter((l) => l.fee_kind === "set").map((l) => l.line_total).join(","), ext: L.filter((l) => l.fee_kind === "extension").map((l) => `${l.block_no}:${l.line_total}`).join(",") };
          };
          // (a) 延長中（101 分＝rewind の時計のずれの余裕・#2 の区間は 91〜120 分）に、反映を呼ばずに VIP へ
          const { data: ca, error: eOa } = await mg.rpc("check_open", { p_seat_id: seat154("NOX-154-RLS-卓"), p_people: 1, p_nom_type: "free" });
          const cidA = ca as string; if (cidA) { opened.push(cidA); mine154.push(cidA); }
          await rewind(cidA, 101);
          const { error: eMa } = await mg.rpc("check_move_seat", { p_check_id: cidA, p_to_seat_id: seat154("NOX-154-RLS-VIP1") });
          const la = await autoLines(cidA);
          const { data: cha } = await admin.from("checks").select("set_fee, ext_fee, ext_min").eq("id", cidA);
          check("B4 ★#154 延長中に VIP へ（反映の前）: セットの行は ¥5,000 のまま・#1 は卓の ¥2,000・#2（進行中）から VIP の ¥6,000・この先の延長は ¥6,000",
            !eOa && !eMa && la.set === "5000" && la.ext === "1:2000,2:6000" && cha?.[0]?.set_fee === 5000 && cha?.[0]?.ext_fee === 6000 && cha?.[0]?.ext_min === 30, eOa?.message ?? eMa?.message ?? JSON.stringify({ la, chk: cha?.[0] }));
          const { data: ja, error: eAa } = await mg.rpc("check_time_charge_apply", { p_check_id: cidA });
          const lb = await autoLines(cidA);
          check("B4 ★#154 移した後の反映でも変わらない（#1 ¥2,000・#2 ¥6,000・セット ¥5,000・時間料金の計 ¥13,000）",
            !eAa && lb.set === "5000" && lb.ext === "1:2000,2:6000" && (ja as Record<string, unknown> | null)?.total === 13000, eAa?.message ?? JSON.stringify({ lb, ja }));
          // (b) セットの時間の中（30 分）に VIP へ＝今までどおり セットの行を VIP のセット料金に差し替える（①）
          const { data: cb, error: eOb } = await mg.rpc("check_open", { p_seat_id: seat154("NOX-154-RLS-卓"), p_people: 1, p_nom_type: "free" });
          const cidB = cb as string; if (cidB) { opened.push(cidB); mine154.push(cidB); }
          await rewind(cidB, 30);
          const { error: eMb } = await mg.rpc("check_move_seat", { p_check_id: cidB, p_to_seat_id: seat154("NOX-154-RLS-VIP2") });
          const lc = await autoLines(cidB);
          check("B4 #154 セットの時間の中に VIP へ: セットの行は VIP の ¥9,000 に差し替え・延長の行なし（① は今までどおり）", !eOb && !eMb && lc.set === "9000" && lc.ext === "", eOb?.message ?? eMb?.message ?? JSON.stringify(lc));
        } finally {
          for (const id of mine154) await wipe(id);
          await admin.from("pricing_rules").delete().in("id", (r154 ?? []).map((r) => r.id as string));
          await admin.from("seats").delete().in("id", (s154 ?? []).map((r) => r.id as string));
        }
      }
    } finally {
      // 依存順で全消し（check_lines→checks は wipe が内包）＋設定 defaults へ復元（service 直・確実）
      for (const id of opened) await wipe(id);
      await admin.from("stores").update({
        set_min: TIME_DEFAULTS[0], set_fee: TIME_DEFAULTS[1], ext_min: TIME_DEFAULTS[2],
        ext_fee: TIME_DEFAULTS[3], time_mode: TIME_DEFAULTS[4], time_per: TIME_DEFAULTS[5],
      }).eq("id", storeA1Id);
    }
  }

  // ══════════════════════════════════════════════════════════
  // B1/B2: 相席・席移動（mig0053・check_seats/check_open consult/move/add/remove）
  //   ★専用席4卓を service 生成＝fixture seats（3行定常）と非干渉。started_at は service で
  //   隔離日（2019-01-01）へ巻き戻して get_cast_sales を他区間から隔離。実呼び必須。
  //   finally: check_nominations→payments→check_seats→check_lines→checks→専用席 の依存順全消し。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgId = orgRow?.org_id as string;
    const ca = await signIn("castA1a");
    const { data: castA1aId } = await ca.rpc("auth_cast_id");

    const seatNames = ["NOX-B1B2-RLS-卓1", "NOX-B1B2-RLS-卓2", "NOX-B1B2-RLS-卓3", "NOX-B1B2-RLS-卓4", "NOX-B1B2-RLS-卓5"];
    const { data: seatRows } = await admin.from("seats")
      .insert(seatNames.map((name) => ({ org_id: orgId, store_id: storeA1Id, name, kind: "卓" })))
      .select("id, name");
    const sid = (n: string) => (seatRows ?? []).find((r) => r.name === n)?.id as string;
    const X = sid(seatNames[0]), Y = sid(seatNames[1]), Z = sid(seatNames[2]), W = sid(seatNames[3]), Xc = sid(seatNames[4]);
    const seatIds = [X, Y, Z, W, Xc];
    const made: string[] = [];
    const wipeChk = async (id: string) => {
      await admin.from("check_nominations").delete().eq("check_id", id);
      await admin.from("payments").delete().eq("check_id", id);
      await admin.from("check_seats").delete().eq("check_id", id);
      await admin.from("check_lines").delete().eq("check_id", id);
      await wipeStockTrig(admin); // mig0061: 自 fixture の sale/sale_remove/void_recredit を掃く
      await admin.from("check_cast_backs").delete().eq("check_id", id);
      await admin.from("checks").delete().eq("id", id);
    };

    try {
      const mg = await signIn("managerA1");
      // ── 認可拒否（can_register 無し staff/cast・他 org manager）──
      const { data: c1 } = await mg.rpc("check_open", { p_seat_id: X, p_people: 2, p_nom_type: "free" });
      const chk1 = c1 as string; made.push(chk1);
      {
        const st = await signIn("staffA1"); // can_register=false
        // ★0200（2026-11-10・裁定472）: レジの操作は出勤中だけ＝can_register の柵を見るため 2 人を出勤中にしてから呼ぶ（未出勤だと先に off duty）
        const offB = await punchInForVerify(admin, ["staffA1", "castA1a"]);
        const { error } = await st.rpc("check_add_seat", { p_check_id: chk1, p_seat_id: Y });
        check("B1/B2 staffA1（can_register無）check_add_seat 拒否", !!error?.message?.includes("forbidden"), error?.message ?? "通ってしまった");
        const { error: eC } = await ca.rpc("check_add_seat", { p_check_id: chk1, p_seat_id: Y });
        check("B1/B2 castA1a（can_register無）check_add_seat 拒否", !!eC?.message?.includes("forbidden"), eC?.message ?? "通ってしまった");
        await offB();
        const mb = await signIn("managerB1");
        const { error: eB } = await mb.rpc("check_move_seat", { p_check_id: chk1, p_to_seat_id: Z });
        check("B1/B2 managerB1（他org）check_move_seat 拒否", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
      }

      // ── 相席追加（add_seat）＋ union consult ＋ 占有ガード ──
      const { data: addId, error: eA } = await mg.rpc("check_add_seat", { p_check_id: chk1, p_seat_id: Y });
      check("B1/B2 check_add_seat(Y) 成功・uuid 返却", !eA && typeof addId === "string", eA?.message);
      const { data: cs1 } = await admin.from("check_seats").select("*").eq("check_id", chk1);
      const CS = (cs1 ?? [])[0] as Record<string, unknown> | undefined;
      const NN = ["id", "org_id", "store_id", "check_id", "seat_id", "created_at"];
      check("B1/B2 check_seats = 1本・NOT NULL 全列・seat=Y・返値=行id",
        (cs1 ?? []).length === 1 && NN.every((k) => CS?.[k] != null) && CS?.seat_id === Y && addId === CS?.id, JSON.stringify(CS));
      const { data: cUnion } = await mg.rpc("check_open", { p_seat_id: Y });
      check("B1/B2 check_open(追加席Y) = ホスト伝票 id（union consult）", cUnion === chk1, `got ${cUnion}`);
      const { data: c2 } = await mg.rpc("check_open", { p_seat_id: W, p_people: 1, p_nom_type: "free" });
      const chk2 = c2 as string; made.push(chk2);
      const { error: eOcc } = await mg.rpc("check_add_seat", { p_check_id: chk2, p_seat_id: Y });
      check("B1/B2 別伝票から add_seat(占有済Y) 拒否（'seat occupied'）", !!eOcc?.message?.includes("seat occupied"), eOcc?.message ?? "通ってしまった");

      // ── 席移動（move）＋ start/スナップ据置 ＋ 占有ガード ──
      const { data: b0 } = await admin.from("checks")
        .select("started_at, set_min, set_fee, ext_min, ext_fee, time_per, service_rate, round_unit, round_mode, total").eq("id", chk1);
      const s0 = b0?.[0] as Record<string, unknown>;
      const { error: eM } = await mg.rpc("check_move_seat", { p_check_id: chk1, p_to_seat_id: Z });
      check("B1/B2 check_move_seat(Z) 成功", !eM, eM?.message);
      const { data: b1 } = await admin.from("checks")
        .select("seat_id, started_at, set_min, set_fee, ext_min, ext_fee, time_per, service_rate, round_unit, round_mode, total").eq("id", chk1);
      const s1 = b1?.[0] as Record<string, unknown>;
      check("B1/B2 move: seat_id=Z・started_at 据置・B4スナップ5列 据置・サ料/丸め/total 据置",
        s1?.seat_id === Z && s1?.started_at === s0?.started_at
        && s1?.set_min === s0?.set_min && s1?.set_fee === s0?.set_fee && s1?.ext_min === s0?.ext_min
        && s1?.ext_fee === s0?.ext_fee && s1?.time_per === s0?.time_per
        && s1?.service_rate === s0?.service_rate && s1?.round_unit === s0?.round_unit
        && s1?.round_mode === s0?.round_mode && s1?.total === s0?.total, JSON.stringify({ s0, s1 }));
      const { error: eM2 } = await mg.rpc("check_move_seat", { p_check_id: chk2, p_to_seat_id: Z });
      check("B1/B2 move → 主席占有席 Z 拒否（'seat occupied'）", !!eM2?.message?.includes("seat occupied"), eM2?.message ?? "通ってしまった");
      const { error: eM3 } = await mg.rpc("check_move_seat", { p_check_id: chk1, p_to_seat_id: Y });
      check("B1/B2 move → 自伝票の追加席 Y も拒否（'seat occupied'）", !!eM3?.message?.includes("seat occupied"), eM3?.message ?? "通ってしまった");

      // ── 相席解除（remove）＝主席拒否 / 追加席削除 ──
      const { error: eR1 } = await mg.rpc("check_remove_seat", { p_check_id: chk1, p_seat_id: Z });
      check("B1/B2 主席 Z 指定 → 'home seat'", !!eR1?.message?.includes("home seat"), eR1?.message ?? "通ってしまった");
      const { error: eR2 } = await mg.rpc("check_remove_seat", { p_check_id: chk1, p_seat_id: Y });
      const { data: csA } = await admin.from("check_seats").select("id").eq("check_id", chk1);
      check("B1/B2 追加席 Y 解除成功・0行", !eR2 && (csA ?? []).length === 0, eR2?.message ?? `残 ${(csA ?? []).length}`);

      // ── ★会計無改修: 相席後 check_group_due(=total) 不変 ＋ get_cast_sales 不変 ＋ close cleanup ──
      const { data: cC } = await mg.rpc("check_open", { p_seat_id: Xc, p_people: 2, p_nom_type: "hon" });
      const chkC = cC as string; made.push(chkC);
      await mg.rpc("check_set_nominations", { p_check_id: chkC,
        p_nominations: [{ cast_id: castA1aId, weight: 1, nom_kind: "hon", is_dohan: false }] });
      await mg.rpc("check_add_line", { p_check_id: chkC, p_product_id: null, p_qty: 1, p_kind: "set",
        p_pay_group: "A", p_name: "B1B2会計無改修", p_unit_price: 1000 });
      const { data: t0 } = await admin.from("checks").select("total").eq("id", chkC);
      const totalBefore = t0?.[0]?.total as number; // 1000 + サ料10%（既定・E1 復元後）→ round100down = 1100
      const { error: eAS } = await mg.rpc("check_add_seat", { p_check_id: chkC, p_seat_id: Y });
      check("B1/B2 会計無改修 前提: add_seat 成功", !eAS, eAS?.message);
      const { data: t1 } = await admin.from("checks").select("total").eq("id", chkC);
      check("B1/B2 ★相席後 total（check_group_due）不変・1100",
        totalBefore === 1100 && t1?.[0]?.total === 1100, `before=${totalBefore} after=${t1?.[0]?.total}`);
      // 隔離日へ巻き戻し → 入金 → close（追加席あり伝票の締め）
      await admin.from("checks").update({ started_at: "2019-01-01T12:00:00+09:00" }).eq("id", chkC);
      const { error: eP } = await mg.rpc("check_pay", { p_check_id: chkC, p_method: "cash", p_amount: 1100,
        p_pay_group: "A", p_tendered: null, p_idem_key: randomUUID(), p_method_detail: null });
      check("B1/B2 会計無改修 前提: 入金1100 成功", !eP, eP?.message);
      const { error: eCl } = await mg.rpc("check_close", { p_check_id: chkC, p_idem_key: randomUUID() });
      check("B1/B2 会計無改修 前提: close 成功", !eCl, eCl?.message);
      const { data: csC } = await admin.from("check_seats").select("id").eq("check_id", chkC);
      check("B1/B2 ★close で check_seats 全解放（transient）", (csC ?? []).length === 0, `残 ${(csC ?? []).length}`);
      const { data: gcs, error: eG } = await mg.rpc("get_cast_sales", { p_store_id: storeA1Id, p_from: "2019-01-01", p_to: "2019-01-01" });
      const row = (gcs as Array<Record<string, unknown>> | null)?.find((r) => r.cast_id === castA1aId);
      check("B1/B2 ★相席伝票の get_cast_sales 不変・1100（追加席は按分に非混入）",
        !eG && row?.sales === 1100, eG?.message ?? JSON.stringify(row));
    } finally {
      for (const id of made) await wipeChk(id);
      if ((seatRows ?? []).length) await admin.from("seats").delete().in("id", seatIds);
    }
  }

  // ══════════════════════════════════════════════════════════
  // A4: 月報の指名店合計（mig0054・get_store_nom_counts）
  //   隔離日 2017-04 に closed 伝票を service 投入（相席の複数指名を1本含む）→ 店合計・半期split・
  //   ★get_cast_ranking の店合算と同値（縮退が値を変えない）・cast 自店可（店合計のみ）・他org forbidden・
  //   bad range を実測。finally で check_nominations→checks→専用席 の依存順全消し。既存段の期待値不変。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: orgRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgId = orgRow?.org_id as string;
    const { data: castRows } = await admin.from("casts").select("id").eq("store_id", storeA1Id).eq("is_active", true).limit(2);
    const c1 = castRows?.[0]?.id as string, c2 = castRows?.[1]?.id as string;
    const { data: uRow } = await admin.from("users").select("id").limit(1);
    const actor = uRow?.[0]?.id as string;
    const { data: a4Seats } = await admin.from("seats")
      .insert([1, 2].map((i) => ({ org_id: orgId, store_id: storeA1Id, name: `NOX-A4-RLS-卓${i}`, kind: "卓" }))).select("id, name");
    const seat = (n: number) => (a4Seats ?? []).find((r) => r.name === `NOX-A4-RLS-卓${n}`)?.id as string;
    const made: string[] = [];
    const mk = async (seatId: string, nomType: string, startedAt: string, noms: string[]) => {
      const { data: chk } = await admin.from("checks").insert({
        org_id: orgId, store_id: storeA1Id, seat_id: seatId, status: "closed", nom_type: nomType,
        started_at: startedAt, service_rate: 10, round_unit: 100, round_mode: "down", total: 1000,
        created_by: actor, closed_at: startedAt,
      }).select("id").single();
      const id = chk!.id as string; made.push(id);
      let pos = 1;
      for (const cid of noms) await admin.from("check_nominations").insert({ org_id: orgId, store_id: storeA1Id, check_id: id, cast_id: cid, ratio_weight: 1, position: pos++ });
      return id;
    };
    type NC = { hon_count: number; jonai_count: number; dohan_count: number };
    const call = (c: SupabaseClient, from: string, to: string) => c.rpc("get_store_nom_counts", { p_store_id: storeA1Id, p_from: from, p_to: to });
    try {
      const mg = await signIn("managerA1");
      // 前期(04-10): hon(c1,c2の2指名), jonai(c1) ／ 後期(04-20): dohan(c1), hon(c1)
      await mk(seat(1), "hon", "2017-04-10T12:00:00+09:00", [c1, c2]);
      await mk(seat(2), "jonai", "2017-04-10T13:00:00+09:00", [c1]);
      await mk(seat(1), "dohan", "2017-04-20T12:00:00+09:00", [c1]);
      await mk(seat(2), "hon", "2017-04-20T13:00:00+09:00", [c1]);
      // 期待（指名行数）: 前期 hon2/jonai1/dohan0 ／ 後期 hon1/jonai0/dohan1 ／ 通期 hon3/jonai1/dohan1

      const { data: h1, error: e1 } = await call(mg, "2017-04-01", "2017-04-15");
      const r1 = (h1 as NC[])?.[0];
      check("A4 前期 hon2/jonai1/dohan0（相席の複数指名を指名行数でカウント）",
        !e1 && r1?.hon_count === 2 && r1?.jonai_count === 1 && r1?.dohan_count === 0, e1?.message ?? JSON.stringify(r1));
      check("A4 返り列＝3件数のみ（cast_id/名は漏れない）",
        !!r1 && Object.keys(r1).length === 3 && "hon_count" in r1 && !("cast_id" in r1) && !("cast_name" in r1),
        JSON.stringify(r1 && Object.keys(r1)));
      const { data: h2 } = await call(mg, "2017-04-16", "2017-04-30");
      const { data: h3 } = await call(mg, "2017-04-01", "2017-04-30");
      const r2 = (h2 as NC[])?.[0], r3 = (h3 as NC[])?.[0];
      check("A4 後期 hon1/jonai0/dohan1", r2?.hon_count === 1 && r2?.jonai_count === 0 && r2?.dohan_count === 1, JSON.stringify(r2));
      check("A4 通期 hon3/jonai1/dohan1", r3?.hon_count === 3 && r3?.jonai_count === 1 && r3?.dohan_count === 1, JSON.stringify(r3));
      check("A4 ★前期+後期=通期（半期split 整合）",
        r1.hon_count + r2.hon_count === r3.hon_count && r1.jonai_count + r2.jonai_count === r3.jonai_count
        && r1.dohan_count + r2.dohan_count === r3.dohan_count, JSON.stringify({ r1, r2, r3 }));
      // ★検算: get_cast_ranking の店合算と同値（縮退が値を変えていない）
      const { data: rk } = await mg.rpc("get_cast_ranking", { p_store_id: storeA1Id, p_period: "2017-04" });
      const sh = (rk as NC[]).reduce((a, r) => a + r.hon_count, 0);
      const sj = (rk as NC[]).reduce((a, r) => a + r.jonai_count, 0);
      const sd = (rk as NC[]).reduce((a, r) => a + r.dohan_count, 0);
      check("A4 ★検算 通期 == get_cast_ranking 店合算（縮退が値を変えない）",
        r3.hon_count === sh && r3.jonai_count === sj && r3.dohan_count === sd,
        `nom=${JSON.stringify(r3)} rankSum={hon:${sh},jonai:${sj},dohan:${sd}}`);
      // cast 自店可だが店合計のみ（cast 個別漏洩なし）
      const ca = await signIn("castA1a");
      const { data: hc, error: ec } = await call(ca, "2017-04-01", "2017-04-30");
      const rc = (hc as NC[])?.[0];
      check("A4 castA1a（自店）呼出可・店合計のみ返る（cast 個別なし）",
        !ec && rc?.hon_count === 3 && Object.keys(rc).length === 3, ec?.message ?? JSON.stringify(rc));
      // 他 org forbidden
      const mb = await signIn("managerB1");
      const { error: eB } = await call(mb, "2017-04-01", "2017-04-30");
      check("A4 managerB1（他org）が A1 店指定 → forbidden", !!eB?.message?.includes("forbidden"), eB?.message ?? "通ってしまった");
      // bad range
      const { error: eR1 } = await call(mg, "2017-01-01", "2017-12-31");
      check("A4 92日超 → 'bad range'", !!eR1?.message?.includes("bad range"), eR1?.message ?? "通ってしまった");
      const { error: eR2 } = await call(mg, "2017-04-30", "2017-04-01");
      check("A4 from>to → 'bad range'", !!eR2?.message?.includes("bad range"), eR2?.message ?? "通ってしまった");
    } finally {
      for (const id of made) {
        await admin.from("check_nominations").delete().eq("check_id", id);
        await admin.from("checks").delete().eq("id", id);
      }
      if ((a4Seats ?? []).length) await admin.from("seats").delete().in("id", (a4Seats ?? []).map((r) => r.id));
    }
  }

  // ══════════════════════════════════════════════════════════
  // seat 蓄積の恒久掃除: 旧 run の「NOX-VERIFY-卓1/卓1改」を参照ゼロ限定で削除。
  // F1a は audit assert（target=seats:<id> が「ちょうど1行」）の前提として run 毎に
  // 新規 seat を作る＝query-or-insert 化は seatId 再利用で assert が崩れるため不採用。
  // 当 run の seat は F1e 境界伝票等が参照して残り、次 run の F1e wipe で参照ゼロに
  // なってここで消える＝定常状態は CRM卓/PERM卓/当 run 卓1改 の3行で安定（累積しない）。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: oldSeats } = await admin.from("seats").select("id")
      .eq("store_id", storeA1Id)
      .in("name", ["NOX-VERIFY-卓1", "NOX-VERIFY-卓1改"])
      .neq("id", seatId);
    for (const s of oldSeats ?? []) {
      const { data: refs } = await admin.from("checks").select("id").eq("seat_id", s.id as string).limit(1);
      if ((refs ?? []).length === 0) {
        await admin.from("seats").delete().eq("id", s.id as string);
      }
    }
    /* ★門 14（相談役 12/13 19:25 の案 2）: この回に作った伝票（F1b のゴールデン・check2）の取り消した売掛を、id で絞って消す。
       前は後に流れる verify:nox-payroll の後始末（キャストで消す）に頼っていた＝単独で流すと 2 行残った（12/13 19:11）。
       会社の柵を通す・名前の頭や卓の名前では消さない・消した時のエラーは字に出す。伝票そのものは今までどおり次の回の掃除で消える */
    {
      const mine = [goldenCheckId, check2Id].filter(Boolean);
      if (mine.length) {
        const vIds = await verifyOrgIdsOrThrow(admin);
        const { data: rv, error: eRv } = await admin.from("receivables").select("id").in("check_id", mine).eq("status", "voided").in("org_id", vIds);
        if (eRv) check("後始末 この回の取り消した売掛を読む", false, eRv.message);
        const ids = (rv ?? []).map((r) => r.id as string);
        if (ids.length) { const { error: eDel } = await admin.from("receivables").delete().in("id", ids).in("org_id", vIds); if (eDel) check("後始末 この回の取り消した売掛を消す（" + ids.length + " 行）", false, eDel.message); }
      }
    }
  }

  // ══════════════════════════════════════════════════════════
  // products 蓄積の恒久掃除（裁定a・2026-08-05）: 旧 run の「NOX-VERIFY-*」商品を
  // 参照ゼロ限定で削除。★上の seat 掃除と完全同型の設計＝理由も同じ。
  //
  // F1a/F1b は audit assert（target=products:<id> が「ちょうど1行」）の前提として
  // run 毎に新規商品を作る＝query-or-insert 化は productId 再利用で assert が崩れるため不採用。
  // また productId/champId は F1b 伝票・PERM bottle_keeps・境界伝票が後続段で参照するため
  // 「段内 finally」では消せない（消すと後続段が全滅する）。よって当 run 分は残し、
  // 次 run 以降で参照ゼロになったところでここが消す＝定常状態は数件で安定（累積しない）。
  //
  // 削除の4重ガード（prefix 一致を許す代わりに他 fixture・他 org を巻き込まない）:
  //   ① org A 限定 ② 名前が NOX-VERIFY- prefix ③ 当 run の3 id を除外 ④ 参照ゼロ
  // FK 依存順（pg_constraint 実測・2026-08-05）:
  //   stock_logs / check_lines / bottle_keeps / drink_claims = NO ACTION（残ると削除不可）
  //   product_costs = CASCADE（products 削除で自動追随＝先行削除不要）
  //   → stale な stock_logs（F1a の product_stock_add(+5,'入荷') 由来）だけ先行削除し、
  //     伝票系（check_lines/bottle_keeps/drink_claims）が1行でも残る商品はスキップして次 run に委ねる。
  // ══════════════════════════════════════════════════════════
  {
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: storeRow } = await admin.from("stores").select("org_id").eq("id", storeA1Id).single();
    const orgAId = storeRow?.org_id as string | undefined;
    const keepIds = [productId, champProductId, productA2Id].filter(Boolean);
    if (orgAId) {
      const { data: oldProds } = await admin.from("products").select("id")
        .eq("org_id", orgAId)                       // ① org A 限定
        .like("name", "NOX-VERIFY-%");              // ② prefix 一致
      for (const p of oldProds ?? []) {
        const pid = p.id as string;
        if (keepIds.includes(pid)) continue;        // ③ 当 run の生成物は残す
        // ④ 伝票系の参照が1行でもあれば触らない（次 run の各 wipe 後に参照ゼロで消える）
        const [cl, bk, dc] = await Promise.all([
          admin.from("check_lines").select("id").eq("product_id", pid).limit(1),
          admin.from("bottle_keeps").select("id").eq("product_id", pid).limit(1),
          admin.from("drink_claims").select("id").eq("product_id", pid).limit(1),
        ]);
        if ((cl.data ?? []).length || (bk.data ?? []).length || (dc.data ?? []).length) continue;
        // FK 依存順: stock_logs（NO ACTION）を先に消してから products（product_costs は CASCADE）
        await admin.from("stock_logs").delete().eq("product_id", pid);
        await admin.from("products").delete().eq("id", pid);
      }
    }
  }

  // ── 段SCP: set_cast_profile（mig0122 裁定109）＝認可6＋検証2＋no-op audit の9 assert ──
  //   逆張り: INV9=true で9本全反転＝全赤を実測してから false へ戻す（r2b INVERT の局所版）。
  //   fixture は段内動的生成（NOX-VERIFY-prof*）＋ finally 全消し（教訓30/44/49 型）。
  {
    const INV9 = false;
    const chk9 = (label: string, ok: boolean, detail?: string) => check(label, INV9 ? !ok : ok, detail);
    const has = (e: { message: string } | null, tok: string) => !!e && e.message.includes(tok);
    const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const owner = await signIn("ownerA");
    const mgr = await signIn("managerA1");
    const staff = await signIn("staffA1");
    const castC = await signIn("castA1a");
    const { data: sts } = await admin.from("stores").select("id, org_id, name").in("name", [STORE_A1, STORE_A2]);
    const a1 = (sts ?? []).find((s) => s.name === STORE_A1)!;
    const a2 = (sts ?? []).find((s) => s.name === STORE_A2)!;
    // ★起票186: 監査の掃除と読みは検査用の会社（NOX-VERIFY-A＝A1 の会社）に絞る（店が見つからない時は何にも当たらない id）
    const scpOrg = (a1?.org_id ?? "00000000-0000-0000-0000-000000000000") as string;
    const mk = async (storeId: string, name: string, extra: Record<string, unknown> = {}) => {
      const { data, error } = await admin.from("casts")
        .insert({ org_id: a1.org_id, store_id: storeId, name, is_active: true, joined_on: "2026-01-01", ...extra })
        .select("id").single();
      if (error || !data) throw new Error(`段SCP fixture insert(${name}): ${error?.message ?? "no data"}`);
      return data.id as string;
    };
    // ★教訓30/49: 先頭で自分の prefix を掃除（先行 run のクラッシュ残置が本段と先行段の casts 数 assert を汚染するため）
    await admin.from("casts").delete().like("name", "NOX-VERIFY-prof%");
    // ★casts_active_left_on_chk: active∧left_on は両立禁止 → 重複用 p2=active・left_on 検証用 p4=inactive+left_on
    let p1 = "", p2 = "", p3 = "", p4 = "";
    try {
      p1 = await mk(a1.id, "NOX-VERIFY-prof1");
      p2 = await mk(a1.id, "NOX-VERIFY-prof2");
      p3 = await mk(a2.id, "NOX-VERIFY-prof3");
      p4 = await mk(a1.id, "NOX-VERIFY-prof4", { is_active: false, left_on: "2026-06-30" });
      // 1 owner＝org 全店（他店 A2 の cast を更新できる）
      const { error: e1 } = await owner.rpc("set_cast_profile", { p_cast_id: p3, p_name: "NOX-VERIFY-prof3改", p_joined_on: "2026-02-01" });
      const { data: r3 } = await admin.from("casts").select("name, joined_on").eq("id", p3).single();
      chk9("段SCP-1 owner 他店 ok（name/joined_on が反映）",
        !e1 && r3?.name === "NOX-VERIFY-prof3改" && r3?.joined_on === "2026-02-01", e1?.message ?? JSON.stringify(r3));
      // 2 manager＝自店 ok
      const { error: e2 } = await mgr.rpc("set_cast_profile", { p_cast_id: p1, p_name: "NOX-VERIFY-prof1", p_joined_on: "2026-03-01" });
      chk9("段SCP-2 manager 自店 ok", !e2, e2?.message);
      // 3 manager＝他店 forbidden
      const { error: e3 } = await mgr.rpc("set_cast_profile", { p_cast_id: p3, p_name: "X", p_joined_on: "2026-02-01" });
      chk9("段SCP-3 manager 他店 forbidden", has(e3, "forbidden"), e3?.message ?? "通ってしまった");
      // 4 staff forbidden
      const { error: e4 } = await staff.rpc("set_cast_profile", { p_cast_id: p1, p_name: "X", p_joined_on: "2026-03-01" });
      chk9("段SCP-4 staff forbidden", has(e4, "forbidden"), e4?.message ?? "通ってしまった");
      // 5 cast forbidden
      const { error: e5 } = await castC.rpc("set_cast_profile", { p_cast_id: p1, p_name: "X", p_joined_on: "2026-03-01" });
      chk9("段SCP-5 cast forbidden", has(e5, "forbidden"), e5?.message ?? "通ってしまった");
      // 6 anon BLOCKED（EXECUTE 不在＝permission denied for function）
      const { error: e6 } = await anon.rpc("set_cast_profile", { p_cast_id: p1, p_name: "X", p_joined_on: "2026-03-01" });
      chk9("段SCP-6 anon BLOCKED", has(e6, "permission denied for function"), e6?.message ?? "実行できてしまった");
      // 7 店内 active 重複（lower 一致・大小違いで送る）
      const { error: e7 } = await mgr.rpc("set_cast_profile", { p_cast_id: p1, p_name: "nox-verify-PROF2", p_joined_on: "2026-03-01" });
      chk9("段SCP-7 店内 active 重複＝'duplicate name'（lower 一致）", has(e7, "duplicate name"), e7?.message ?? "通ってしまった");
      // 8 joined_on > left_on＝'bad joined_on'（p4＝inactive・left_on=2026-06-30）
      const { error: e8 } = await mgr.rpc("set_cast_profile", { p_cast_id: p4, p_name: "NOX-VERIFY-prof4", p_joined_on: "2026-07-01" });
      chk9("段SCP-8 joined_on > left_on＝'bad joined_on'", has(e8, "bad joined_on"), e8?.message ?? "通ってしまった");
      // 9 変更なし再送＝no-op（audit_logs が増えない・update もしない）
      const cntOf = async () => (await admin.from("audit_logs").select("id", { count: "exact", head: true })
        .eq("action", "set_cast_profile").eq("org_id", scpOrg)).count ?? 0;
      const n0 = await cntOf();
      const { error: e9 } = await mgr.rpc("set_cast_profile", { p_cast_id: p1, p_name: "NOX-VERIFY-prof1", p_joined_on: "2026-03-01" });
      const n1 = await cntOf();
      chk9("段SCP-9 変更なし再送＝no-op（audit_log 不増）", !e9 && n1 === n0, e9?.message ?? `audit ${n0}→${n1}`);
    } finally {
      await admin.from("audit_logs").delete().eq("action", "set_cast_profile").eq("org_id", scpOrg);
      await admin.from("casts").delete().like("name", "NOX-VERIFY-prof%");
    }
  }

  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-rls ALL PASS (${pass} assertions)`);
}

main().catch((e) => {
  console.error("✗ 異常終了", e);
  process.exit(1);
});
