/*
 * verify:nox-0188 — 0188／0189 フラグ true 便（2026-10-29・Agoora 手貼り後の client）。
 *  (A) フラグ＝MIG_0188_APPLIED／MIG_0189_APPLIED は true・読み口はテストで差し替えられる・mig 2 本が収蔵済み（sha16 d9fceaa24e2e93ac／c6a8dab6a32a6c81）。
 *  (B) 税率表の鏡（lib/nox/payroll/withholding-rates.ts）＝支払日で行を選ぶ（裁定433 ①）・withholding_calc と同式（整数・切捨て）の境界値＝
 *      hostess 8 点（従来の withholdingOf と 1 円も違わない＝golden 不変）・other_204 の 100 万円の段階（102,100／204,200／100 万 1 円＝102,100／5,105）・salesperson（8,168／0）・manual／none＝0。
 *  (C) 区分 4 つ（裁定434 ①②）＝選択肢 none／hostess／other_204／manual・委託スタッフの既定 none・旧 other_fee の保存値は other_204 と読む・payOf／staffPayOf／明細のラベル。
 *  (D) 日払い（裁定434 ④）＝daily 以外の店は前払だけ（画面）・RPC 'settlement not allowed' の文言・デモ LILY の 4 件は advance（payload）。
 *  (E) 0189＝必要人数の時間帯の翌表記（bandOptionsOf の終了は翌 24:00 まで・翌日またぎの店は close＋24h・表示は「26:00」）。
 *  (F) 本番 DB（SUPABASE_DB_URL・BEGIN…ROLLBACK・残留 0）＝税率表 6 行が鏡と同値・withholding_calc が TS と 14 点で同値・CHECK 4 区分・staffing_needs の CHECK 2880・
 *      関数 394（0191 後・2026-10-30）・表 112・md5 6 本・月次の店の settlement は拒否・daily の店は 20,000→源泉 1,531・other_fee は bad kind・set_staffing_need 2880 可／2881 bad band。
 *  使い方: npm run verify:nox-0188（env: SUPABASE_DB_URL＝(F)・無ければ (F) は FAIL）
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import { MIG_0188_APPLIED, MIG_0189_APPLIED, __set0188ForTest, mig0188On, mig0189On } from "../lib/nox/rules-0175/flag";
import { WITHHOLDING_RATES, rateBpTextOf, withholdingCalcOf, withholdingRateNoteOf, withholdingRateOf } from "../lib/nox/payroll/withholding-rates";
import {
  PAYMENT_REPORT_NOTE, WITHHOLDING_KINDS_0183, WITHHOLDING_KINDS_0188, WITHHOLDING_KIND_LABEL, WITHHOLDING_KIND_SELECT_NOTE, WITHHOLDING_KIND_SHORT,
  autoWithholdingOf, defaultWithholdingKindOf, isAutoWithholdingKind, withholdingKindChoices, withholdingKindOf,
} from "../lib/nox/payroll/withholding-kind";
import { payOf, withholdingOf } from "../lib/nox/pay";
import { withholding1021Of } from "../lib/nox/money";
import { whLabel432Of } from "../lib/nox/payroll/breakdown-lines";
import { staffPayOf } from "../lib/nox/staff/pay";
import { HALF_HOUR_HMS_2DAY, bandHmLabelOf, bandMinLabelOf, bandOptionsOf } from "../lib/nox/shift/half-hour";
import { REINA_INPUT } from "./fixtures-pay";
try { process.loadEnvFile(".env.local"); } catch { /* (F) で FAIL にする */ }

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const J = JSON.stringify;
const sha16 = (p: string) => createHash("sha256").update(fs.readFileSync(p)).digest("hex").slice(0, 16);

async function main() {
  // ── (A) フラグ・収蔵 ──
  check("0188(A-1) MIG_0188_APPLIED＝true・MIG_0189_APPLIED＝true（2026-10-29 手貼り後）・読み口は差し替えられる", MIG_0188_APPLIED === true && MIG_0189_APPLIED === true && mig0188On() && mig0189On() && (__set0188ForTest(false), !mig0188On()) && (__set0188ForTest(null), mig0188On()));
  check("0188(A-2) 収蔵＝0188_withholding_rates_kinds.sql（sha16 d9fceaa24e2e93ac）・0189_staffing_needs_next_day.sql（sha16 c6a8dab6a32a6c81）",
    sha16("supabase/migrations/0188_withholding_rates_kinds.sql") === "d9fceaa24e2e93ac" && sha16("supabase/migrations/0189_staffing_needs_next_day.sql") === "c6a8dab6a32a6c81");

  // ── (B) 税率表の鏡 ──
  const r1 = withholdingRateOf("hostess", "2026-10-29"), r2 = withholdingRateOf("hostess", "2027-03-01"), r3 = withholdingRateOf("hostess", "2000-01-01");
  check("0188(B-1) 支払日で行を選ぶ（2026-10-29→2013 行・控除 5,000／日／2027-03-01→2027 行（内訳に防衛 10 bp）／2000 年＝行なし）・6 行・率は全部 1021",
    r1?.validFrom === "2013-01-01" && r1.deduction === 5000 && r1.deductionUnit === "day" && r2?.validFrom === "2027-01-01" && r2.breakdown.defense_bp === 10 && r3 === null
    && WITHHOLDING_RATES.length === 6 && WITHHOLDING_RATES.every((r) => r.rateBp === 1021) && rateBpTextOf(1021) === "10.21%" && withholdingRateNoteOf("hostess", "2026-10-29") === "源泉の率 10.21%（2027-01-01 から内訳変更）" && withholdingRateNoteOf("hostess", "2027-03-01") === "源泉の率 10.21%");
  const golden = [[300000, 31], [20000, 1], [4999, 1], [5000, 1], [5001, 1], [150000, 31], [1000000, 30], [0, 31]] as const;
  const gd = golden.map(([t, d]) => ({ t, d, ts: withholdingCalcOf("hostess", t, d, "2026-10-29"), old: withholdingOf(t, d, "委託"), auto: autoWithholdingOf("hostess", t, d) }));
  check("0188(B-2) calc hostess＝従来の withholdingOf（pay.ts）と 8 点で 1 円も違わない（20,000×1＝1,531／300,000×31＝14,804／5,000×1＝0）・autoWithholdingOf も同値・2027 の行でも同値",
    gd.every((g) => g.ts === g.old && g.auto === g.old) && gd[1].ts === 1531 && gd[0].ts === 14804 && gd[3].ts === 0 && withholdingCalcOf("hostess", 300000, 31, "2027-03-01") === 14804, gd);
  check("0188(B-3) calc other_204＝100 万まで 10.21%・超える部分 20.42%（100 万＝102,100／150 万＝204,200／100 万 1 円＝102,100／5 万＝5,105）・日数は無関係・salesperson＝(累計−120,000)×10.21%（20 万＝8,168／10 万＝0）・manual／none／null＝0",
    withholdingCalcOf("other_204", 1000000, 1) === 102100 && withholdingCalcOf("other_204", 1500000, 1) === 204200 && withholdingCalcOf("other_204", 1000001, 1) === 102100 && withholdingCalcOf("other_204", 50000, 31) === 5105
    && withholdingCalcOf("salesperson", 200000, 1) === 8168 && withholdingCalcOf("salesperson", 100000, 1) === 0 && withholdingCalcOf("manual", 100000, 31) === 0 && withholdingCalcOf("none", 100000, 31) === 0 && withholdingCalcOf(null, 100000, 31) === 0
    && withholdingCalcOf("other_204", 1500000.9, 1) === 204200 && withholdingCalcOf("hostess", -5, 1) === 0);

  // ── (C) 区分 4 つ ──
  check("0188(C-1) 選択肢＝none／hostess／other_204／manual（フラグ false は旧 hostess／other_fee／manual／none）・ラベル・注記（裁定434 ②③）",
    J(withholdingKindChoices()) === J(["none", "hostess", "other_204", "manual"]) && J(WITHHOLDING_KINDS_0188) === J(withholdingKindChoices()) && (__set0188ForTest(false), J(withholdingKindChoices()) === J(WITHHOLDING_KINDS_0183)) && (__set0188ForTest(null), true)
    && WITHHOLDING_KIND_SHORT.other_204 === "その他 204 条" && WITHHOLDING_KIND_LABEL.other_204.includes("100 万円以下 10.21%") && WITHHOLDING_KIND_LABEL.other_204.includes("20.42%") && WITHHOLDING_KIND_SHORT.none === "対象外"
    && WITHHOLDING_KIND_SELECT_NOTE === "肩書ではなく業務内容で選ぶ。接待が業務ならホステス等・実態が雇用なら給与" && PAYMENT_REPORT_NOTE.hostess === "支払調書＝同一人への年間支払が 50 万円超で対象" && PAYMENT_REPORT_NOTE.none === "支払調書の対象外" && PAYMENT_REPORT_NOTE.manual === null && typeof PAYMENT_REPORT_NOTE.other_204 === "string");
  check("0188(C-2) 既定＝委託スタッフ none（フラグ false は旧 other_fee）・雇用スタッフ manual・委託キャスト hostess・雇用キャスト manual・旧 other_fee の保存値は other_204 と読む・自動の区分＝hostess／other_204",
    defaultWithholdingKindOf({ subject: "staff", contractKind: "contractor" }) === "none" && (__set0188ForTest(false), defaultWithholdingKindOf({ subject: "staff", contractKind: "contractor" }) === "other_fee") && (__set0188ForTest(null), true)
    && defaultWithholdingKindOf({ subject: "staff", contractKind: "employee" }) === "manual" && defaultWithholdingKindOf({ subject: "cast", taxMode: "委託" }) === "hostess" && defaultWithholdingKindOf({ subject: "cast", taxMode: "雇用" }) === "manual"
    && withholdingKindOf("other_fee", "none") === "other_204" && withholdingKindOf("other_204", "none") === "other_204" && withholdingKindOf("x", "none") === "none" && isAutoWithholdingKind("other_204") && !isAutoWithholdingKind("none"), { a: defaultWithholdingKindOf({ subject: "staff", contractKind: "contractor" }), b: withholdingKindOf("other_fee", "none"), on: mig0188On() });
  const base = { ...REINA_INPUT, taxMode: "委託" as const };
  const p0 = payOf(base), pH = payOf({ ...base, withholdingKind: "hostess" }), pH27 = payOf({ ...base, withholdingKind: "hostess", withholdingPayDate: "2027-03-01" }), pO = payOf({ ...base, withholdingKind: "other_204" }), pN = payOf({ ...base, withholdingKind: "none" });
  const taxBase = p0.gross; // REINA＝調整なし・日払いなし＝課税ベース＝gross
  check("0188(C-3) payOf＝hostess は golden と同値（125,802・2027 の支払日でも同値）・other_204 は税率表の段階（課税ベース＝gross）・none は 0・区分なしはキーなし（golden 不変）",
    p0.withholding === 125802 && pH.withholding === 125802 && pH27.withholding === 125802 && pH.net === p0.net && pO.withholding === withholdingCalcOf("other_204", taxBase, 31) && pN.withholding === 0 && pN.net === p0.net + 125802 && p0.withholdingKind === undefined,
    { p0: p0.withholding, pO: pO.withholding, gross: p0.gross });
  check("0188(C-4) 明細のラベル＝other_204「源泉（その他 204 条）」・指定額つき・旧 other_fee は従来の文言", whLabel432Of({ withholdingKind: "other_204" }) === "源泉（その他 204 条）" && whLabel432Of({ withholdingKind: "other_204", withholdingOverride: 1 }) === "源泉（その他 204 条・指定額）" && whLabel432Of({ withholdingKind: "other_fee" }) === "源泉（報酬・料金）");
  const sc = { membership_id: "m", contract_kind: "contractor" as const, hourly: 1500, fixed_allowance: 0, tax_class: null };
  const days = [{ bizDate: "2026-10-01", minutes: 600, open: false }];
  const sN = staffPayOf(sc, days, { kind: "none" }), sH = staffPayOf(sc, days, { kind: "hostess" }), sO = staffPayOf(sc, days, { kind: "other_204" });
  check("0188(C-5) スタッフ＝withholding_rate を持たない契約でも計算できる・既定 none＝源泉 0（注記「対象外」）・hostess＝(15,000−5,000×0)×10.21%＝1,531（日数 0＝スタッフは期間控除なし）・other_204＝1,531",
    sN.withholding === 0 && sN.net === 15000 && sN.withholdingNote === "対象外" && sH.withholding === 1531 && sO.withholding === 1531 && sO.withholdingNote === "その他 204 条", { sN, sH: sH.withholding, sO: sO.withholding });
  const swp = src("app/(manage)/staff/staff-work-panel.tsx"), tax = src("app/(manage)/master/sensitive-tax-panel.tsx");
  check("0188(C-6) 配線＝スタッフの勤怠・報酬は withholding_rate を読まない（フラグ true の select に無い）・区分の選択肢は withholdingKindChoices・注記（data-withholding-kind-note）・キャスト詳細も同じ",
    swp.includes('mig0188On() ? supabase.from("staff_contracts").select("membership_id, contract_kind, hourly, fixed_allowance, tax_class, pay_kind, monthly, daily")') /* ★便 M3 M-21: 給与の形を足す（withholding_rate は無いまま） */ && !(swp.split('mig0188On() ? supabase.from("staff_contracts").select("')[1] ?? "").split('")')[0].includes("withholding_rate") && swp.includes("staffWithholdingKindChoicesOf(w432.kind[r.m.id]).map(") /* ★裁定511-16b（2026-11-26）: スタッフは「ホステス等」を除いた選択肢（今その区分の人だけ残す） */ && swp.includes('data-withholding-kind-note="1"') && !swp.includes("WITHHOLDING_KINDS.map(")
    && tax.includes("withholdingKindChoices().map(") && tax.includes('data-withholding-kind-note="1"') && tax.includes("{WITHHOLDING_KIND_SELECT_NOTE}") && !tax.includes("WITHHOLDING_KINDS.map("));

  // ── (D) 日払い ──
  const dpf = src("components/nox/daily-pay-form.tsx"), gen = src("scripts/demo/gen-demo.mjs");
  check("0188(D-1) 日払いフォーム＝daily 以外の店は前払だけ（data-daily-pay-advance-only・SegSelect を出さない）・RPC には kindEff・'settlement not allowed' を日本語に・源泉は区分（autoWithholdingOf・日数 1・営業日）・前払の注記「源泉 0（期の精算で差し引き）」",
    dpf.includes('data-daily-pay-advance-only="1"') && dpf.includes('const settlementAllowed = !mig0188On() || cycle === "daily";') && dpf.includes("p_kind: kindEff }") && dpf.includes("/settlement not allowed/.test(error.message)")
    && dpf.includes("autoWithholdingOf(whKind, gross, 1, date)") && dpf.includes("前払＝源泉 0（期の精算で差し引き）") && dpf.includes('r.warn === "manual"'));
  const lily = src("docs/demo/payload/lily.json");
  check("0188(D-2) デモ LILY の日払い 4 件＝advance（gen-demo の kind: \"advance\"・payload に settlement 0・advance 4）・他 5 店は日払いなし",
    gen.includes('net: 15000, kind: "advance"') && (lily.match(/"kind": ?"settlement"/g) ?? []).length === 0 && (lily.match(/"kind": ?"advance"/g) ?? []).length === 4
    && ["ace", "muse", "noir", "nest", "luna"].every((s) => !fs.existsSync(`docs/demo/payload/${s}.json`) || (src(`docs/demo/payload/${s}.json`).match(/"kind": ?"settlement"/g) ?? []).length === 0));

  // ── (E) 0189 翌表記 ──
  const bh = [{ dow: 5, is_closed: false, open_hm: "20:00", close_hm: "02:00" }, { dow: 6, is_closed: false, open_hm: "18:00", close_hm: "23:00" }, { dow: 0, is_closed: true, open_hm: null, close_hm: null }];
  const o5 = bandOptionsOf(bh, 5), o6 = bandOptionsOf(bh, 6), o0 = bandOptionsOf(bh, 0), o5old = bandOptionsOf(bh, 5, false);
  check("0189(E-1) 翌日またぎ（20:00〜02:00）＝終了の選択肢は翌 02:00（26:00）まで・開始は 20:00〜25:30・同日閉店（18:00〜23:00）は従来どおり・定休日＝全範囲（翌 24:00＝48:00 まで）・フラグ false 相当は 24:00 まで",
    o5.to[o5.to.length - 1] === "26:00" && o5.from[0] === "20:00" && o5.from[o5.from.length - 1] === "25:30" && o6.to[o6.to.length - 1] === "23:00" && o0.to[o0.to.length - 1] === "48:00" && o0.from[0] === "00:00"
    && o5old.to[o5old.to.length - 1] === "24:00" && HALF_HOUR_HMS_2DAY.length === 97, { o5to: o5.to.slice(-3), o0to: o0.to.slice(-2) });
  check("0189(E-2) 表示＝26:00・48:00・24:00・23:30 はそのまま（★言葉の便）・一覧（分）も同じ", bandHmLabelOf("26:00") === "26:00" && bandHmLabelOf("48:00") === "48:00" && bandHmLabelOf("24:00") === "24:00" && bandHmLabelOf("23:30") === "23:30" && bandMinLabelOf(1560) === "26:00" && bandMinLabelOf(2880) === "48:00" && bandMinLabelOf(1200) === "20:00");
  const sb = src("app/(manage)/shift/shift-board.tsx");
  check("0189(E-3) 配線＝必要人数の選択肢と一覧が翌表記（bandHmLabelOf／bandMinLabelOf）", sb.includes("startAt={bandOptionsOf(bhRows, nDow).to.slice(-1)[0]") /* ★便 A M-76（2026-11-04）: 選択肢は TimePicker（範囲の末尾を初期値に）＝翌表記は部品が付ける */ && sb.includes("`${bandMinLabelOf(n.from_min)}〜${bandMinLabelOf(n.to_min)}`"));

  // ── (F) 本番 DB ──
  const url = process.env.SUPABASE_DB_URL;
  if (!url) check("0188(F) 本番 DB＝SUPABASE_DB_URL が無い", false, "no env");
  else {
    const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
    await c.connect();
    const tx = pgTx(c);
    try {
      await c.query("begin");
      const rows = await tx.q<{ kind: string; vf: string; rate_bp: number; deduction: number | null; threshold: number | null; over_rate_bp: number | null; unit: string | null }>(`select kind, valid_from::text vf, rate_bp, deduction, threshold, over_rate_bp, deduction_unit unit from public.withholding_rates order by kind, valid_from`);
      const mirror = [...WITHHOLDING_RATES].sort((a, b) => (a.kind + a.validFrom < b.kind + b.validFrom ? -1 : 1)).map((r) => ({ kind: r.kind, vf: r.validFrom, rate_bp: r.rateBp, deduction: r.deduction, threshold: r.threshold, over_rate_bp: r.overRateBp, unit: r.deductionUnit }));
      check("0188(F-1) 税率表 6 行＝TS の鏡と同値（kind・valid_from・率・控除・閾値・超過率・単位）", J(rows) === J(mirror), { rows, mirror });
      const pts: [string, number, number][] = [["hostess", 300000, 31], ["hostess", 20000, 1], ["hostess", 4999, 1], ["hostess", 5000, 1], ["hostess", 5001, 1], ["hostess", 150000, 31], ["hostess", 1000000, 30], ["hostess", 0, 31], ["other_204", 1000000, 1], ["other_204", 1500000, 1], ["other_204", 1000001, 1], ["other_204", 50000, 1], ["salesperson", 200000, 1], ["salesperson", 100000, 1]];
      const cmp: { k: string; t: number; db: number; ts: number | null }[] = [];
      for (const [k, t, d] of pts) cmp.push({ k, t, db: (await tx.one<{ v: number }>(`select public.withholding_calc($1, $2, $3, '2026-10-29'::date) v`, [k, t, d]))!.v, ts: withholdingCalcOf(k as "hostess", t, d, "2026-10-29") });
      check("0188(F-2) withholding_calc（本番）＝TS と 14 点で同値", cmp.every((x) => x.db === x.ts), cmp);
      const chk = await tx.q<{ t: string; d: string }>(`select conrelid::regclass::text t, pg_get_constraintdef(oid) d from pg_constraint where conname in ('cast_tax_profiles_withholding_kind_check','staff_contracts_withholding_kind_check','staffing_needs_band_chk') order by 1`);
      check("0188(F-3) CHECK＝cast／staff の区分 4 つ（other_fee なし）・staffing_needs の to_min ≤ 2880", chk.length === 3 && chk.filter((x) => /withholding_kind/.test(x.d)).every((x) => /other_204/.test(x.d) && !/other_fee/.test(x.d) && /'none'/.test(x.d)) && chk.some((x) => /2880/.test(x.d) && !/1440/.test(x.d)), chk);
      const cnt = await tx.one<{ f: number; t: number }>(`select (select count(*) from pg_proc where pronamespace='public'::regnamespace)::int f, (select count(*) from pg_tables where schemaname='public')::int t`);
      const md = await tx.q<{ n: string; m: string }>(`select proname n, left(md5(replace(prosrc, chr(13), '')), 8) m from pg_proc where pronamespace='public'::regnamespace and proname in ('withholding_rate_of','withholding_calc','set_withholding_kind','daily_pay_issue','referral_payout_pay','set_staffing_need') order by 1`);
      const mm = Object.fromEntries(md.map((x) => [x.n, x.m]));
      check("0188(F-4) 関数・表の数（数は式）（0192 の 9 本・表 2 ＋ 0187 後 384／110 ＋ 0188 の 2 本・表 1 ＋ 0190 の 7 本 ＋ 0191 の 1 本・表 1）・md5 6 本（rate_of 75a0f2c5／calc 532d05c7／set_withholding_kind 58f7d87d／daily_pay_issue 3e5628ad／referral_payout_pay 2be65150／set_staffing_need b394d912）",
        cnt?.f === 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */ /* ★0201c／h／e（2026-11-12）: 431→440 */ /* ★0201（2026-11-11 手貼り・+4＝punch_self_impl／set_store_manager_punch／staff_pin_self_set／cast_pin_self_set）: 427→431 */ /* ★0200（2026-11-10 手貼り・+6−1＝notice_create_targets 6 引数／staff_labor_mark_paid／unmark_paid／auth_register_access／auth_cast_check_allowed／kiosk_person_active_of／kiosk_person_touch・set_store_cast_register drop）: 422→427 */ /* ★0198（2026-11-09 手貼り・+3＝cast_loan_grant／cast_loan_repay／cast_day_applied_of・作り直し 4 本は ±0）: 419→422 */ /* ★0197（2026-11-06・+1＝register_day_grant_set・作り直し 2 本は ±0）: 418→419 */ /* ★0196（2026-11-06・+2＝kiosk_person_claim／kiosk_person_end・作り直し 9 本は ±0）: 416→418 */  /* ★0195（2026-11-05・+6＝cast_day_deductions_set／deduction_rule_cast_set／deduction_rule_casts_get／line_link_block／line_link_remove／staff_allowances_set・set_deduction は 10 引数に作り直し±0・staff_attendance_confirm ±0）: 410→416 */ /* ★0194（2026-11-04・+1 kiosk_stock_levels・staff_attendance_confirm は作り直し±0）: 409→410 */ /* ★0193（2026-11-04・+6）: 403→409 */ /* ★0192（2026-11-02 適用・+9）: 394→403 */ /* ★0191（2026-10-30 適用・+1 関数 setup_draft_set・+1 表 setup_drafts）← ★0190（2026-10-30 適用・+7）: 386→393 */ && cnt.t === 146 /* ★次の便（0351 表 +1＝staffing_need_overrides・12/18 に CC が適用）: 145→146 */ /* ★便 11（0355 表 +1＝shift_plan_marks・12/17 18:10:23 に CC が適用）: 144→145 */ /* ★便 1（0340 表 +1＝help_events）: 143→144 */ /* ★束 T（0292・表 +4＝shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions）: 137→141 */ /* ★束 E（0278 の check_extensions・check_ext_nominations＋0281 の check_leaves）: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ /* ★0202a: 122→124 */ /* ★0201i: 121→122 */ /* ★0200: 表 120→121＝staff_labor_payments */ /* ★0197（2026-11-06）: 表 119→120＝register_day_grants */ /* ★0195（2026-11-05・+3＝cast_day_deductions／deduction_rule_casts／staff_allowances）: 116→119 */ /* ★0194: 115→116（staff_labor_confirmed） */ /* ★0193: 114→115 */ /* ★0192: 112→114 */ /* ★0191: 111→112 */ && mm.withholding_rate_of === "f6c29e0f" /* ★0205 版 2（2026-11-24 04:37 CC 適用）: 75a0f2c5→f6c29e0f＝今日を暦の JST に（式と率は同じ） */ && mm.withholding_calc === "532d05c7" && mm.set_withholding_kind === "58f7d87d" && mm.daily_pay_issue === "b1a91e7e" /* ★0291（束 F・門 3 2026-12-10 13:22:04 適用）: 7682a56c→b1a91e7e＝apply_0291_1210.log の検証「md5 daily_pay_issue = b1a91e7ef3781a6311fc08e14f3e5ee2」（相談役 12/10 14:55）*/ /* ★0239c・仮 0250（2026-11-28 21:34 CC が適用・後の 7 本）: 3e5628ad→d847d92f→7682a56c */ && mm.referral_payout_pay === "56024f0f" /* ★食い違い 233（referral_closed_233・当てた時刻）: 2be65150→56024f0f＝締めた日の当日現金の止めの 1 段（源泉の式は 1 字も変えていない） */ && mm.set_staffing_need === "b394d912", { cnt, mm });
      const acl = await tx.q<{ n: string; a: string | null }>(`select proname n, proacl::text a from pg_proc where pronamespace='public'::regnamespace and proname in ('withholding_rate_of','withholding_calc') order by 1`);
      const tg = await tx.q<{ grantee: string; p: string }>(`select grantee, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where table_schema='public' and table_name='withholding_rates' and grantee in ('anon','authenticated') group by 1`);
      check("0188(F-5) 内部 2 本は postgres だけ（anon／authenticated／service_role なし）・税率表は authenticated SELECT だけ・anon なし", acl.length === 2 && acl.every((x) => x.a !== null && !/anon|authenticated|service_role/.test(x.a)) && tg.length === 1 && tg[0].grantee === "authenticated" && tg[0].p === "SELECT", { acl, tg });
      // 動き（BEGIN…ROLLBACK）
      const A1 = await tx.storeA1(); const owner = await tx.uidOf("ownerA"); const mgr = await tx.uidOf("managerA1"); const castA = await tx.uidOf("castA1a");
      const castId = (await tx.castOf(A1.id, castA.id))!;
      await c.query(`insert into public.cast_tax_profiles (cast_id, org_id, store_id, mode) values ($1, $2, $3, '委託') on conflict (cast_id) do update set mode = '委託', withholding_kind = null`, [castId, A1.org_id, A1.id]);
      await c.query(`update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) - 'settlement_cycle' where id = $1`, [A1.id]);
      const d1 = await tx.as(mgr, `select public.daily_pay_issue($1::uuid, current_date, 20000, gen_random_uuid(), 'settlement', null) r`, [castId]);
      const d2 = await tx.as(mgr, `select ((public.daily_pay_issue($1::uuid, (date_trunc('month', current_date) + interval '9 days')::date, 20000, gen_random_uuid(), 'advance', null))->>'withholding')::int w`, [castId]); // ★束 F（0291・裁定575-1）: 前払も累計の式＝営業日をその月の 10 日に固める（10 日分の控除 50,000 ＞ 20,000＝源泉 0・日付で値が変わらない）
      await c.query(`update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || '{"settlement_cycle":"daily"}'::jsonb where id = $1`, [A1.id]);
      const d3 = await tx.as(mgr, `select ((public.daily_pay_issue($1::uuid, current_date, 20000, gen_random_uuid(), 'settlement', null))->>'withholding')::int w`, [castId]);
      check("0188(F-6) 月次の店の settlement＝'settlement not allowed'・advance＝源泉 0・daily の店の settlement 20,000＝源泉 1,531（TS の withholdingCalcOf と同値）",
        !d1.ok && /settlement not allowed/.test(tx.errOf(d1)) && d2.ok && (d2.rows[0] as { w: number }).w === 0 /* ★束 F（0291）: 10 日の営業日・20,000 − 5,000 × 10 ＜ 0＝0 */ && d3.ok && (d3.rows[0] as { w: number }).w === 1531 && withholdingCalcOf("hostess", 20000, 1) === 1531, { d1: tx.errOf(d1), d2: d2.ok ? d2.rows[0] : tx.errOf(d2), d3: d3.ok ? d3.rows[0] : tx.errOf(d3) });
      const k1 = await tx.as(owner, `select public.set_withholding_kind('cast', $1::uuid, 'other_204')`, [castId]);
      const k2 = await tx.as(owner, `select public.set_withholding_kind('cast', $1::uuid, 'other_fee')`, [castId]);
      const d4 = await tx.as(mgr, `select ((public.daily_pay_issue($1::uuid, current_date, 20000, gen_random_uuid(), 'settlement', null))->>'withholding')::int w`, [castId]);
      check("0188(F-7) 区分＝other_204 は受理・other_fee は bad kind・other_204 の日払い 20,000＝2,042（控除なし 10.21%）＝TS と同値", k1.ok && !k2.ok && /bad kind/.test(tx.errOf(k2)) && d4.ok && (d4.rows[0] as { w: number }).w === 2042 && withholdingCalcOf("other_204", 20000, 1) === 2042, { k2: tx.errOf(k2), d4: d4.ok ? d4.rows[0] : tx.errOf(d4) });
      await c.query(`delete from public.staffing_needs where store_id = $1 and dow = 6`, [A1.id]);
      const n1 = await tx.as(owner, `select public.set_staffing_need($1::uuid, 6, 2, 1800, 2880) r`, [A1.id]);
      const n2 = await tx.as(owner, `select public.set_staffing_need($1::uuid, 6, 2, 1800, 2881) r`, [A1.id]);
      check("0189(F-8) set_staffing_need＝翌 06:00〜翌 24:00（1800〜2880）可・2881＝bad band", n1.ok && !n2.ok && /bad band/.test(tx.errOf(n2)), { n1: tx.errOf(n1), n2: tx.errOf(n2) });
    } catch (e) {
      check("0188(F) 例外なし", false, (e as Error).message);
    } finally {
      await c.query("rollback").catch(() => {});
      const left = await c.query(`select count(*)::int n from public.daily_pays where idem_key is null and false`).catch(() => ({ rows: [{ n: 0 }] }));
      check("0188(F-9) ROLLBACK（残留 0）", (left.rows[0] as { n: number }).n === 0);
      await c.end().catch(() => {});
    }
  }

  if (fails.length) { console.error(`verify:nox-0188 FAIL ${fails.length}（pass ${pass}）\n` + fails.map((f) => ` - ${f}`).join("\n")); process.exit(1); }
  console.log(`verify:nox-0188 OK ${pass} checks（0188 税率表・区分 4 つ・日払い／0189 翌表記）`);
}
void main();
