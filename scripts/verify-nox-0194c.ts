/*
 * verify:nox-0194c — 0194（2026-11-04 Agoora 手貼り・verify 19 行一致）のフラグ true 便の client（裁定444 ④⑤・裁定445 ①②③④・裁定446）。
 *  (1) MIG_0194_APPLIED=true・override／(2) 店長に開く＝mark-paid route（manager 自店）・update-email（decideEmailAccess・自店の staff だけ）・kiosk/provision route（manager 自店＝GET の絞り・発行は自店・reissue は自店）・
 *  master/system の端末・レシートのタブ／(3) 確定額の凍結＝staffLaborRowOf（時給＝timePay＋fixed＝gross・RPC の再計算と同じ式）・staff-work-panel が確定時に p_labor を送り確定後は凍結額・月報は staff_labor_confirmed／
 *  (4) キオスクの在庫タイル＝READY・包み・KioskInventoryView（kiosk_stock_levels）／(5) live（関数 410・表 116・staff_attendance_confirm 4 引数・staff_labor_confirmed 17 列）
 *  使い方: npm run verify:nox-0194c（(5) だけ .env.local・DB は読取）
 */
import fs from "node:fs";
import pg from "pg";
import { MIG_0194_APPLIED, mig0194On, __set0194ForTest } from "../lib/nox/rules-0175/flag";
import { decideEmailAccess, decideEmailTarget, decideOwnerAccess } from "../lib/nox/staff/update-email";
import { markPaidEnabled } from "../lib/nox/payroll/list";
import { KIOSK_FEATURE_READY } from "../lib/nox/rules-0175/kiosk";
import { staffLaborRowOf, STAFF_LABOR_CALC_VERSION } from "../lib/nox/staff/labor";
import { staffPayOf } from "../lib/nox/staff/pay";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const J = JSON.stringify;

// (1)
check("0194c(1-1) MIG_0194_APPLIED=true（2026-11-04 手貼り・verify 19 行一致）・override", (MIG_0194_APPLIED as boolean) === true && mig0194On() === true && (__set0194ForTest(false), !mig0194On()) && (__set0194ForTest(null), mig0194On()));
// (2) 店長に開く
check("0194c(2-1) ④ 給与の支払済み化＝markPaidEnabled は 0194 後は manager も（finalized だけ）・フラグ false は従来・route は mig0194On() && manager を通す（guardPayroll＝自店）",
  markPaidEnabled("manager", "finalized") && !markPaidEnabled("manager", "draft") && !markPaidEnabled("staff", "finalized") && (__set0194ForTest(false), !markPaidEnabled("manager", "finalized")) && (__set0194ForTest(null), true)
  && src("app/api/payroll/mark-paid/route.ts").includes('if (g.role !== "owner" && !(mig0194On() && g.role === "manager")) return NextResponse.json({ error: "forbidden" }, { status: 403 });'));
check("0194c(2-2) ⑤ スタッフのメール変更＝decideEmailAccess（manager は 0194 後だけ）・decideEmailTarget の actor（店長は自店の staff だけ＝店長・他店は 403）・decideOwnerAccess は不変・route が actor を渡す",
  decideEmailAccess("manager", "org", true).ok && !decideEmailAccess("manager", "org", false).ok && decideEmailAccess("owner", "org", false).ok && !decideEmailAccess("staff", "org", true).ok && !decideOwnerAccess("manager", "org").ok
  && decideEmailTarget({ found: true, sameOrg: true, role: "staff", storeId: "s1" }, { role: "manager", storeId: "s1" }).ok
  && !decideEmailTarget({ found: true, sameOrg: true, role: "staff", storeId: "s2" }, { role: "manager", storeId: "s1" }).ok
  && !decideEmailTarget({ found: true, sameOrg: true, role: "manager", storeId: "s1" }, { role: "manager", storeId: "s1" }).ok
  && decideEmailTarget({ found: true, sameOrg: true, role: "manager", storeId: "s9" }, { role: "owner", storeId: null }).ok
  && src("app/api/staff/update-email/route.ts").includes("decideEmailAccess(role, orgId, mig0194On())") && src("app/api/staff/update-email/route.ts").includes("actor: g.actor") && src("lib/nox/staff/update-email.ts").includes('.select("role, store_id")'));
const prov = (src("app/api/kiosk/provision/route.ts") + src("lib/nox/kiosk/device-flow.ts")) /* ★便 B の画面の便（12/21 夕）: 無効化・再発行・有効化の流れは device-flow.ts へ移した */, sys = src("app/(manage)/master/system/page.tsx");
check("0194c(2-3) ① 端末の発行・削除＝provision route は 0194 後に manager（自店）を通す・GET は自店の端末だけ・発行は自店だけ（auth user を作る前に止める）・reissue は自店の端末だけ",
  prov.includes('const isManager = mig0194On() && role === "manager" && !!storeId;') && prov.includes("managerStoreId: isManager ? (storeId as string) : null") && prov.includes("(r.data ?? []).filter((d) => d.store_id === g.managerStoreId)")
  && prov.includes("if (g.managerStoreId && storeId !== g.managerStoreId) return NextResponse.json({ error: \"forbidden\" }, { status: 403 });") && prov.split("dev.store_id !== d.managerStoreId").length === 3 /* reissue（RPC を通らない）と ★便 B の画面の便（12/21 夕）の reactivate（auth を RPC より先に触る）の 2 つ・deactivate／delete は RPC が自店を照合 */ && prov.includes("genPassword, managerStoreId: g.managerStoreId,"));
check("0194c(2-4) ①② master/system＝端末・レシートのタブを店長にも（isOwner0194・店長は自店の 1 店だけ・台数も自店）・InvoiceProfileFields（発行者）は管理者のまま",
  sys.includes('const isOwner0194 = (role: string | null | undefined): boolean => role === "owner" || (mig0194On() && role === "manager");') && sys.includes("const canDevices = isOwner0194(role);") && sys.includes("if (canDevices) {") && sys.includes("if (canDevices && storeId) {")
  && sys.includes("(isOwner ? (allStores ?? []) : (allStores ?? []).filter((s2) => s2.id === storeId))") && sys.includes('.eq("org_id", orgId).eq("store_id", storeId ?? "")') && src("app/(manage)/master/printer-panel.tsx").includes("<InvoiceProfileFields storeId={storeId} isOwner={isOwner} />"));
// (3) 確定額の凍結
const c = { membership_id: "m", contract_kind: "parttime" as const, hourly: 1300, fixed_allowance: 0, tax_class: null, pay_kind: "hourly" };
const pay = staffPayOf(c, [{ bizDate: "2026-11-01", minutes: 301, open: false }, { bizDate: "2026-11-02", minutes: 300, open: false }]);
const row = staffLaborRowOf("m", c, pay);
check("0194c(3-1) ① staffLaborRowOf＝時給 1,300×601 分＝time_pay 13,021（floorYen＝RPC の down と同じ）・amount＝time_pay＋fixed＝gross・days 2・calc_version", pay.timePay === 13021 && row.time_pay === 13021 && row.amount === pay.gross && row.amount === 13021 && row.minutes === 601 && row.days === 2 && row.pay_kind === "hourly" && row.hourly === 1300 && row.calc_version === STAFF_LABOR_CALC_VERSION, row);
const payM = staffPayOf({ ...c, contract_kind: "employee", hourly: 0, fixed_allowance: 300000 }, [{ bizDate: "2026-11-01", minutes: 480, open: false }]);
const rowM = staffLaborRowOf("m", { pay_kind: "monthly", hourly: 0, fixed_allowance: 300000, monthly: 300000 }, payM);
check("0194c(3-2) 月給の行＝pay_kind monthly・amount＝gross（RPC は再計算しない）・hourly 0", rowM.pay_kind === "monthly" && rowM.amount === payM.gross && rowM.hourly === 0 && rowM.monthly === 300000, rowM);
const swp = src("app/(manage)/staff/staff-work-panel.tsx");
check("0194c(3-3) ② staff-work-panel＝確定のときだけ店の全員分の p_labor を同じ RPC で送る（解除は従来）・labor mismatch の文言・確定後は凍結額（staff_labor_confirmed）を支給見込みの列に「確定額」",
  swp.includes("const p_labor = mig0194On() && lock ? rows.filter((x) => x.m.store_id === r.m.store_id && x.contract && x.pay).map((x) => staffLaborRowOf(x.m.id, x.contract!, x.pay!)) : null;")
  && swp.includes('supabase.rpc("staff_attendance_confirm", { p_store_id: r.m.store_id, p_period: month, p_lock: lock === true, ...(p_labor ? { p_labor } : {}) })') && swp.includes('error.message.includes("labor mismatch")')
  && swp.includes('supabase.from("staff_labor_confirmed").select("*").eq("period", month)') /* ★0237（#186）の画面: 源泉と手取りの列も読む＝"*"（0237 の前の DB でも読める）。前の控えは select("membership_id, amount, time_pay") */ && swp.includes("data-staff-frozen={r.m.id}"));
check("0194c(3-4) ④ 月報＝確定済みの月は staff_labor_confirmed の合計（再計算しない）・凍結の行が無ければ見込みの式", src("app/(manage)/report/month-report.tsx").includes('supabase.from("staff_labor_confirmed").select("amount").eq("store_id", storeId).eq("period", period)') && src("app/(manage)/report/month-report.tsx").includes("if (mig0194On() && sl.confirmed) {"));
// (4) 在庫タイル
check("0194c(4-1) ③ 在庫タイル＝READY.inventory（★裁定469（M-128・2026-11-09）: 本店の /master/stock を PIN → 本人セッションで・/kiosk-inventory は /kiosk へ redirect・在庫の読取 view は削除）", KIOSK_FEATURE_READY.inventory === true && fs.readFileSync("app/kiosk-inventory/page.tsx", "utf8").includes('redirect("/kiosk");') && !fs.existsSync("components/nox/kiosk-views.tsx"));
// (5) live（読取）＝async の本体（tsx の cjs 出力は top-level await 不可）
async function main(): Promise<void> {
  let dbUrl = process.env.SUPABASE_DB_URL; if (!dbUrl) { try { process.loadEnvFile(".env.local"); } catch { /* no env */ } dbUrl = process.env.SUPABASE_DB_URL; }
  if (dbUrl) {
    const pc = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
    await pc.connect();
    try {
      const r = (await pc.query(`select (select count(*)::int from pg_proc where pronamespace='public'::regnamespace) f, (select count(*)::int from pg_tables where schemaname='public') t,
        (select count(*)::int from pg_proc where pronamespace='public'::regnamespace and proname='staff_attendance_confirm' and pronargs=4) a4,
        (select count(*)::int from pg_proc where pronamespace='public'::regnamespace and proname='staff_attendance_confirm' and pronargs=3) a3,
        (select count(*)::int from information_schema.columns where table_schema='public' and table_name='staff_labor_confirmed') cols,
        (select count(*)::int from pg_constraint where conname='memberships_role_check' and pg_get_constraintdef(oid) not like '%admin%') chk,
        (select has_function_privilege('anon', 'public.kiosk_stock_levels()', 'execute')) anon_k`)).rows[0];
      check("0194c(5-1) live＝関数・表の数（数は式）・staff_attendance_confirm は 4 引数だけ・staff_labor_confirmed の列（数は式）・memberships_role_check に admin なし・kiosk_stock_levels は anon 不可", r.f === 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・関数 +1＝receivable_unmark_deduct・載せ直しで足した pin）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */ /* ★0201c／h／e（2026-11-12）: 431→440 */ /* ★0201（2026-11-11 手貼り・+4＝punch_self_impl／set_store_manager_punch／staff_pin_self_set／cast_pin_self_set）: 427→431 */ /* ★0200（2026-11-10 手貼り・+6−1＝notice_create_targets 6 引数／staff_labor_mark_paid／unmark_paid／auth_register_access／auth_cast_check_allowed／kiosk_person_active_of／kiosk_person_touch・set_store_cast_register drop）: 422→427 */ /* ★0198（2026-11-09 手貼り・+3＝cast_loan_grant／cast_loan_repay／cast_day_applied_of）: 419→422 */ && r.t === 146 /* ★次の便（0351 表 +1＝staffing_need_overrides・12/18 に CC が適用）: 145→146 */ /* ★便 11（0355 表 +1＝shift_plan_marks・12/17 18:10:23 に CC が適用）: 144→145 */ /* ★便 1（0340 表 +1＝help_events）: 143→144 */ /* ★束 T（0292・表 +4＝shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions）: 137→141 */ /* ★束 E（0278 の check_extensions・check_ext_nominations＋0281 の check_leaves）: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ /* ★0202a: 122→124 */ /* ★0201i: 121→122 */ /* ★0200: 表 120→121＝staff_labor_payments */ /* ★0197（2026-11-06・+1＝register_day_grant_set・作り直し 2 本は ±0）: 418→419 */ /* 表 119→120＝register_day_grants */ /* ★0196（2026-11-06・+2＝kiosk_person_claim／kiosk_person_end・作り直し 9 本は ±0）: 416→418 */  /* ★0195（2026-11-05・+6＝cast_day_deductions_set／deduction_rule_cast_set／deduction_rule_casts_get／line_link_block／line_link_remove／staff_allowances_set・set_deduction は 10 引数に作り直し±0・staff_attendance_confirm ±0）: 410→416 */ && r.a4 === 1 && r.a3 === 0 && r.cols === 21 /* ★0237（2026-11-28 19:05 CC が適用）: +3（withholding_kind／withholding／net＝源泉の凍結）18→21 */ /* ★0200 後も 18 列（0194c 当時は 17＋allowances） */ /* ★0195: +allowances */ && r.chk === 1 && r.anon_k === false, r);
    } finally { await pc.end(); }
  } else console.log("(5) skipped: SUPABASE_DB_URL なし");
  if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-0194c ALL PASS (${pass} assertions)`);
}
void main();
