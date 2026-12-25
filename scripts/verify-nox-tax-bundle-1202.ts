/*
 * verify:nox-tax-bundle-1202 — 税の束（0269 #249・0270 #135【重大】・相談役 12/2 20:52 の合図・Agoora 承認・2026-12-02 20:54 適用）の本番の定義での挙動と画面の字。
 *  mig 本体は流さない（適用済み＝本番の定義で試す）。DB 恒久変更 0（1 本の BEGIN…ROLLBACK の中だけ）。
 *   1. 本文の pin：withholding_monthly_summary（0269 の後 ab09f902…）・adv_issue（0270 の後 8113ba8e…）・adv_issue_bulk（301cf3a2…）の md5（CR 抜き）。
 *      0269＝日次精算の源泉を created_at の JST の月で数える式があり、営業日の月の式（select to_char(d.biz_date, …)）が残っていない。0270＝'loan daily store' が 2 本に各 1 か所。
 *   2. ACL：3 本とも anon と PUBLIC は実行できない・authenticated はできる。
 *   3. 0270 の柵：NOX-VERIFY-A1 を取引の中だけ日次（settlement_cycle='daily'）にし、managerA1 の adv_issue・adv_issue_bulk が 'loan daily store'・advances は増えない。
 *      月次に戻すと adv_issue は柵を越える（行が 1 増える＝ROLLBACK で消える）。
 *   4. 画面の字（静的）：断りの和文 LOAN_DAILY_STORE_ERR と写し・137 の 2 つの注・234 (イ) の注・前払の窓の 1 行・249 の説明の字。
 *   ・教訓128＝関数数は前後で不変（535）。
 *  使い方: npm run verify:nox-tax-bundle-1202（env: SUPABASE_DB_URL・無ければ FAIL）
 */
import fs from "node:fs";
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const FN_PIN = 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★門 5（0310 +1・0312 +1・0308 +4＝12/11 12:26 に CC が適用）: 569→575 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk・載せ直しで足した pin）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */; /* ★0269／0270 は作り直しだけ＝数は変わらない */
const FN_COUNT_SQL = `select count(*)::int n from pg_proc where pronamespace='public'::regnamespace`;
const MD5: Record<string, string> = {
  withholding_monthly_summary: "5c6eee8c754ec9210b54888222736338", /* ★束 F（0291）: 前払・前半分の源泉を集計に＝ab09f902…→5c6eee8c… */
  adv_issue: "8113ba8e1951b27df76f159a90c75642",
  adv_issue_bulk: "301cf3a25058cd40f1c5d858382fce34",
};
const read = (p: string) => fs.readFileSync(p, "utf8");

async function main() {
  // ── 4. 画面の字（静的） ──
  const okuri = read("lib/nox/payroll/advance-okuri.ts");
  expect("(4-1) 断りの和文 LOAN_DAILY_STORE_ERR と 'loan daily store' の写し", okuri.includes('export const LOAN_DAILY_STORE_ERR = "日払いの店では前借り（貸付）は発行できません') && /m\.includes\("loan daily store"\)\) return LOAN_DAILY_STORE_ERR/.test(okuri));
  const ledger = read("lib/nox/payroll/loan-ledger.ts");
  expect("(4-2) 137 の注 2 つ（貸倒・免除の扱い／取消は免除に当たることがある）", ledger.includes("export const LOAN_WRITEOFF_TAX_NOTE") && ledger.includes("export const LOAN_CANCEL_TAX_NOTE"));
  expect("(4-3) 137 の赤の 1 行が貸付の一覧に出る（data-loan-writeoff-tax-note）", read("app/(manage)/payroll/loan-repay-list.tsx").includes("data-loan-writeoff-tax-note"));
  expect("(4-4) 234 (イ) の注 WH_EMPLOYEE_NOTE（給与側で源泉）", read("lib/nox/master/referrer-wh.ts").includes('export const WH_EMPLOYEE_NOTE = "給与側で源泉'));
  expect("(4-5) 前払の窓の 1 行（ADVANCE_PREPAY_TAX_PENDING_NOTE・data-advance-tax-pending）", read("lib/nox/payroll/settlement-cycle.ts").includes("export const ADVANCE_PREPAY_TAX_PENDING_NOTE") && read("components/nox/daily-pay-form.tsx").includes("data-advance-tax-pending"));
  expect("(4-7) 234 (イ) の注意 2 つは赤の形（金の注意を使わない・相談役 12/2 21:10）＝紹介者の窓の WH_EMPLOYEE_NOTE と給与 › スタッフの月の紹介料の 1 行が Message kind=\"error\"", read("app/(manage)/master/referrers/referrers-board.tsx").includes('<Message kind="error">{WH_EMPLOYEE_NOTE}</Message>') && read("app/(manage)/staff/staff-work-panel.tsx").includes('<div data-staff-referral-month={r.m.id}><Message kind="error"') && !read("app/(manage)/master/referrers/referrers-board.tsx").includes('<Message kind="warn">{WH_EMPLOYEE_NOTE}'));
  const ptp = read("app/(manage)/payroll/payment-tax-panel.tsx");
  expect("(4-6) 249 の説明の字＝日払いは営業日の月でない（「その営業日の月」が残っていない）", !ptp.includes("日払いはその営業日の月"), { has: ptp.includes("日払いはその営業日の月") });

  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error("verify:nox-tax-bundle-1202 FAIL: SUPABASE_DB_URL が無い"); process.exit(1); }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  const fnBefore = (await c.query(FN_COUNT_SQL)).rows[0].n as number;
  console.log(`[教訓128] pg_proc(public) before = ${fnBefore}`);
  let fnAfter = -1;
  try {
    await c.query("begin");
    // ── 1. 本文の pin ──
    const src = Object.fromEntries((await tx.q<{ proname: string; s: string; m: string }>(`select proname, replace(prosrc, chr(13), '') s, md5(replace(prosrc, chr(13), '')) m from pg_proc where pronamespace='public'::regnamespace and proname = any($1::text[])`, [Object.keys(MD5)])).map((r) => [r.proname, r]));
    const md5Got = Object.fromEntries(Object.keys(MD5).map((k) => [k, src[k]?.m ?? null]));
    expect("(1-1) 3 本の本文の md5（CR 抜き）が 0269／0270 の後の値", Object.keys(MD5).every((k) => md5Got[k] === MD5[k]), md5Got);
    const wms = src.withholding_monthly_summary?.s ?? "";
    expect("(1-2) 0269：日次精算を created_at の JST の月で数える・営業日の月の式が無い", wms.includes("to_char(d.created_at at time zone 'Asia/Tokyo', 'YYYY-MM')") && !wms.includes("select to_char(d.biz_date, "));
    const g = Object.fromEntries(["adv_issue", "adv_issue_bulk"].map((k) => [k, (src[k]?.s.match(/raise exception 'loan daily store'/g) || []).length]));
    expect("(1-3) 0270：'loan daily store' が adv_issue・adv_issue_bulk に各 1 か所", g.adv_issue === 1 && g.adv_issue_bulk === 1, g);
    // ── 2. ACL ──
    const acl = await tx.q<{ proname: string; an: boolean; pu: boolean; au: boolean }>(`select p.proname, has_function_privilege('anon', p.oid, 'execute') an, has_function_privilege('public', p.oid, 'execute') pu, has_function_privilege('authenticated', p.oid, 'execute') au from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = any($1::text[])`, [Object.keys(MD5)]);
    expect("(2-1) 3 本＝anon と PUBLIC は実行できない・authenticated はできる（各 1 定義）", acl.length === 3 && acl.every((r) => !r.an && !r.pu && r.au), acl);
    // ── 3. 0270 の柵 ──
    const A1 = await tx.storeA1(); const mgr = await tx.uidOf("managerA1"); const castA = await tx.uidOf("castA1a");
    const castId = (await tx.castOf(A1.id, castA.id))!;
    const advN = async () => (await tx.one<{ n: number }>(`select count(*)::int n from public.advances where store_id = $1`, [A1.id]))!.n;
    await c.query(`update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || '{"settlement_cycle":"daily"}'::jsonb where id = $1`, [A1.id]);
    const n0 = await advN();
    const r1 = await tx.as(mgr, `select public.adv_issue($1, $2, 1000, current_date, 'verify tax bundle') r`, [A1.id, castId]);
    const r2 = await tx.as(mgr, `select public.adv_issue_bulk($1, $2::jsonb, gen_random_uuid()) r`, [A1.id, JSON.stringify([{ cast_id: castId, amount: 1000, date: new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) }])]);
    expect("(3-1) 日次の店：adv_issue と adv_issue_bulk が 'loan daily store'", !r1.ok && /loan daily store/.test(tx.errOf(r1)) && !r2.ok && /loan daily store/.test(tx.errOf(r2)), { one: tx.errOf(r1), bulk: tx.errOf(r2) });
    expect("(3-2) 日次の店：advances は増えない", (await advN()) === n0);
    await c.query(`update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || '{"settlement_cycle":"monthly"}'::jsonb where id = $1`, [A1.id]);
    const r3 = await tx.as(mgr, `select public.adv_issue($1, $2, 1000, current_date, 'verify tax bundle') r`, [A1.id, castId]);
    expect("(3-3) 月次の店：adv_issue は柵を越えて行が 1 増える（ROLLBACK で消える）", r3.ok && (await advN()) === n0 + 1, { err: tx.errOf(r3) });
  } catch (e) {
    expect("例外なし", false, (e as Error).message);
  } finally {
    await c.query("rollback").catch(() => undefined);
    fnAfter = (await c.query(FN_COUNT_SQL).catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n as number;
    console.log(`[教訓128] pg_proc(public) after  = ${fnAfter}`);
    await c.end().catch(() => undefined);
  }
  expect(`教訓128: 関数数は前後で不変（${FN_PIN}）`, fnBefore === fnAfter && fnBefore === FN_PIN, { fnBefore, fnAfter });
  if (fails.length) { console.error(`verify:nox-tax-bundle-1202 FAIL ${fails.length}（pass ${ok}）`); for (const f of fails) console.error(" - " + f.slice(0, 1500)); process.exit(1); }
  console.log(`verify:nox-tax-bundle-1202 ALL PASS (${ok} assertions)`);
}
void main();
