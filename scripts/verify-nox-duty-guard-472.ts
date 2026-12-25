/*
 * verify:nox-duty-guard-472 — 0268_on_duty_guard_472（裁定472・相談役 12/2 16:15／16:20・Agoora 承認・2026-12-02 適用）の本番の定義での挙動。
 *  翻訳元＝docs/tmp/duty_guard_1202/README.md の 3-1（verify-nox-0190.ts と同じ形）。mig 本体は流さない（適用済み＝本番の定義で試す）。DB 恒久変更 0。
 *  NOX-VERIFY-A1 の fixture（ownerA／managerA1／castA1a／staffA1）で 1 本の BEGIN…ROLLBACK の中だけを動かす＝A1 のデータは触らない:
 *   1. 本文の pin：柵の 5 本（bottle_keep_out／print_enqueue／drink_claim_submit_proxy／drink_claim_void／drink_claim_decide）と ★6 check_customer_names の md5（CR 抜き）・
 *      柵の行が各 1 か所・check_customer_names の cast の枝が伝票の読みと同じ式（auth_cast_can_register() は無い・assert_on_duty は呼ばない）・assert を呼ぶ関数 32。
 *   2. ACL：anon と PUBLIC は実行できない・authenticated はできる（6 本）・anon で呼ぶと permission denied・内部の assert_on_duty は anon も authenticated も BLOCKED。
 *   3. 出勤していない cast／staff＝5 本とも 'off duty'（柵は役の柵と引数の確かめより前＝引数は空の uuid で足りる）。
 *   4. 店長・オーナー＝打刻なしでも 'off duty' にならない（免除）。★免除の audit 'off_duty_exempt' は、呼び出しが後ろの柵で断られると savepoint で消える＝ここでは数えない
 *      （免除と audit +1 は verify:nox-0190 の check_open で見ている）。
 *   5. 出勤中（cast＝punches の in・staff＝staff_punches の in）は 5 本とも 'off duty' にならない（役の柵・引数の確かめは今のまま）。
 *   6. check_customer_names（★6）：A1 の開いた伝票で、出勤していない cast は 'forbidden'・manager は打刻なしでも通る。
 *   ・教訓128＝関数数はトランザクションの外で前後に数えて両方を印字・不変（535＝0266 の後・0267／0268 は数を変えない）。
 *  入れていない段（推測が残る物）：端末の腕（auth_kiosk_operator がキャストで打刻なし）・出勤中の cast の check_customer_names（自分の卓だけの店は指名が要る）。
 *  使い方: npm run verify:nox-duty-guard-472（env: SUPABASE_DB_URL・無ければ FAIL）
 */
import pg from "pg";
import { pgTx, type CallResult } from "./fixtures-pgtx";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const FN_PIN = 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★門 5（0310 +1・0312 +1・0308 +4＝12/11 12:26 に CC が適用）: 569→575 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk・載せ直しで足した pin）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */; /* ★0266（111・2026-12-02 適用）: 534→535・0267／0268 は作り直しだけ */
const FN_COUNT_SQL = `select count(*)::int n from pg_proc where pronamespace='public'::regnamespace`;
// 本文の md5（prosrc の CR 抜き・docs/tmp/duty_guard_1202/README.md の 1 節と 2 節の「後」）
const MD5: Record<string, string> = {
  bottle_keep_out: "162f650b702a2909f222695d042e921a",
  print_enqueue: "46f03296867e22bb24a9e373e5ed2897",
  drink_claim_submit_proxy: "320966b7a2c430d335e3f52e7c36cca7",
  drink_claim_void: "1932b3486c96d09ddde1c3e9c0a771ee",
  drink_claim_decide: "077b613fbfc0f315d5b006b25c799aa4",
  check_customer_names: "1665d668d662086b102fe06b1586e7b1",
};
const GUARDED = ["bottle_keep_out", "print_enqueue", "drink_claim_submit_proxy", "drink_claim_void", "drink_claim_decide"] as const;
const Z = "00000000-0000-0000-0000-000000000000";
// 5 本を空の uuid で呼ぶ（柵は引数の確かめより前＝出勤していない人には 'off duty' が先に返る）
const CALLS: Record<(typeof GUARDED)[number], [string, unknown[]]> = {
  bottle_keep_out: [`select public.bottle_keep_out($1::uuid, $1::uuid, gen_random_uuid()) r`, [Z]],
  print_enqueue: [`select public.print_enqueue($1::uuid, 'all') r`, [Z]],
  drink_claim_submit_proxy: [`select public.drink_claim_submit_proxy($1::uuid, $1::uuid) r`, [Z]],
  drink_claim_void: [`select public.drink_claim_void($1::uuid)`, [Z]],
  drink_claim_decide: [`select public.drink_claim_decide($1::uuid, true)`, [Z]],
};

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error("verify:nox-duty-guard-472 FAIL: SUPABASE_DB_URL が無い"); process.exit(1); }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  const fnBefore = (await c.query(FN_COUNT_SQL)).rows[0].n as number;
  console.log(`[教訓128] pg_proc(public) before = ${fnBefore}`);
  let fnAfter = -1;
  const isOff = (r: CallResult) => !r.ok && /off duty/.test(r.err);
  try {
    await c.query("begin");
    // ── 1. 本文の pin ──
    const src = Object.fromEntries((await tx.q<{ proname: string; s: string; m: string }>(`select proname, replace(prosrc, chr(13), '') s, md5(replace(prosrc, chr(13), '')) m from pg_proc where pronamespace='public'::regnamespace and proname = any($1::text[])`, [Object.keys(MD5)])).map((r) => [r.proname, r]));
    const md5Got = Object.fromEntries(Object.keys(MD5).map((k) => [k, src[k]?.m ?? null]));
    expect("(1-1) 6 本の本文の md5（CR 抜き）が 0268 の後の値", Object.keys(MD5).every((k) => md5Got[k] === MD5[k]), md5Got);
    const guardN = Object.fromEntries(GUARDED.map((k) => [k, (src[k]?.s.match(new RegExp(`assert_on_duty\\('${k}'\\)`, "g")) || []).length]));
    expect("(1-2) 柵の 5 本＝assert_on_duty('<関数名>') が各 1 か所", GUARDED.every((k) => guardN[k] === 1), guardN);
    const ccn = src.check_customer_names?.s ?? "";
    expect("(1-3) ★6 check_customer_names＝cast の枝が auth_cast_register_active() and public.auth_cast_check_allowed(p_check_id)・auth_cast_can_register() は無い・assert_on_duty は呼ばない", ccn.split("auth_cast_register_active() and public.auth_cast_check_allowed(p_check_id)").length === 2 && !ccn.includes("auth_cast_can_register()") && !ccn.includes("assert_on_duty"), { len: ccn.length });
    const gated = (await tx.one<{ n: string }>(`select count(*)::text n from pg_proc where pronamespace='public'::regnamespace and prosrc like '%assert_on_duty(''%' and proname <> 'assert_on_duty'`))!.n;
    expect("(1-4) assert_on_duty を呼ぶ関数＝36（0190 の 27＋0268 の 5＋★束 E の 0280・0281 の 4）", gated === "42" /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split が assert_on_duty を呼ぶ＝41→42 */ /* ★束 E-2: 36→41 */, { gated });
    // ── 2. ACL ──
    const acl = await tx.q<{ proname: string; an: boolean; pu: boolean; au: boolean }>(`select p.proname, has_function_privilege('anon', p.oid, 'execute') an, has_function_privilege('public', p.oid, 'execute') pu, has_function_privilege('authenticated', p.oid, 'execute') au from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = any($1::text[])`, [Object.keys(MD5)]);
    expect("(2-1) 6 本＝anon と PUBLIC は実行できない・authenticated はできる（各 1 定義）", acl.length === 6 && acl.every((r) => !r.an && !r.pu && r.au), acl);
    const anonR: Record<string, string> = {};
    for (const k of GUARDED) { const [sql, ps] = CALLS[k]; anonR[k] = tx.errOf(await tx.as("anon", sql, ps)); }
    expect("(2-2) anon で 5 本とも permission denied", GUARDED.every((k) => /permission denied/.test(String(anonR[k]))), anonR);

    const A1 = await tx.storeA1(); const owner = await tx.uidOf("ownerA"); const mgr = await tx.uidOf("managerA1"); const castA = await tx.uidOf("castA1a"); const staffU = await tx.uidOf("staffA1");
    const castId = (await tx.castOf(A1.id, castA.id))!;
    const staffM = (await tx.one<{ id: string }>(`select m.id from public.memberships m where m.user_id = $1 and m.store_id = $2 and m.is_active`, [staffU.id, A1.id]))!.id;
    const biz = (await tx.one<{ d: string }>(`select public.biz_date_of($1, now())::text d`, [A1.id]))!.d;
    // 当日の打刻を空に（ROLLBACK で戻る）
    await c.query(`delete from public.punches where cast_id = $1 and punched_at > now() - interval '2 days'`, [castId]);
    await c.query(`delete from public.staff_punches where membership_id = $1 and punched_at > now() - interval '2 days'`, [staffM]);
    const an1 = await tx.as("anon", `select public.assert_on_duty('x')`);
    const an2 = await tx.as(castA, `select public.assert_on_duty('x')`);
    expect("(2-3) 内部の assert_on_duty は anon も authenticated も BLOCKED", !an1.ok && /permission denied/.test(tx.errOf(an1)) && !an2.ok && /permission denied/.test(tx.errOf(an2)), { an1: tx.errOf(an1), an2: tx.errOf(an2) });
    const runAll = async (who: { auth_user_id: string }) => {
      const out: Record<string, CallResult> = {};
      for (const k of GUARDED) { const [sql, ps] = CALLS[k]; out[k] = await tx.as(who, sql, ps); }
      return out;
    };
    const errs = (o: Record<string, CallResult>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, tx.errOf(v)]));
    // ── 3. 出勤していない cast／staff ──
    const cOff = await runAll(castA);
    expect("(3-1) 出勤していない cast＝5 本とも 'off duty'（drink_claim_* も役の柵より前で 'off duty'）", GUARDED.every((k) => isOff(cOff[k])), errs(cOff));
    const sOff = await runAll(staffU);
    expect("(3-2) 出勤していない staff＝5 本とも 'off duty'", GUARDED.every((k) => isOff(sOff[k])), errs(sOff));
    // ── 4. 店長・オーナー＝免除 ──
    const mOff = await runAll(mgr);
    const oOff = await runAll(owner);
    expect("(4-1) manager・owner（打刻なし）＝5 本とも 'off duty' にならない（免除＝後ろの柵の断りまで届く）", GUARDED.every((k) => !isOff(mOff[k]) && !isOff(oOff[k])), { mgr: errs(mOff), owner: errs(oOff) });
    // ── 5. 出勤中は通る（柵の先へ届く） ──
    await c.query(`insert into public.punches (org_id, store_id, cast_id, type, source, punched_at) values ($1, $2, $3, 'in', 'manager', now())`, [A1.org_id, A1.id, castId]);
    await c.query(`insert into public.staff_punches (membership_id, org_id, store_id, biz_date, kind, punched_at, source) values ($1, $2, $3, $4::date, 'in', now(), 'kiosk')`, [staffM, A1.org_id, A1.id, biz]);
    const cOn = await runAll(castA);
    const sOn = await runAll(staffU);
    expect("(5-1) 出勤中の cast・staff＝5 本とも 'off duty' にならない（役の柵・引数の確かめは今のまま）", GUARDED.every((k) => !isOff(cOn[k]) && !isOff(sOn[k])), { cast: errs(cOn), staff: errs(sOn) });
    expect("(5-2) 出勤中の cast が drink_claim_*（店側の操作）を呼ぶと今のまま 'forbidden'", (["drink_claim_submit_proxy", "drink_claim_void", "drink_claim_decide"] as const).every((k) => !cOn[k].ok && /forbidden/.test(tx.errOf(cOn[k]))), errs(cOn));
    // ── 6. ★6 check_customer_names（A1 の開いた伝票を manager が開く＝ROLLBACK で消える） ──
    await c.query(`delete from public.punches where cast_id = $1 and punched_at > now() - interval '2 days'`, [castId]);
    const seat = (await tx.one<{ id: string }>(`select s.id from public.seats s where s.store_id = $1 and s.is_active and not exists (select 1 from public.checks k where k.seat_id = s.id and k.status = 'open') order by s.sort_order, s.name limit 1`, [A1.id]))?.id;
    const op = seat ? await tx.as(mgr, `select public.check_open($1, 1) r`, [seat]) : ({ ok: false, err: "空いた席なし" } as CallResult);
    const chk = op.ok ? String(Object.values(op.rows[0])[0]) : null;
    const nCast = chk ? await tx.as(castA, `select * from public.check_customer_names($1::uuid)`, [chk]) : op;
    const nMgr = chk ? await tx.as(mgr, `select * from public.check_customer_names($1::uuid)`, [chk]) : op;
    expect("(6-1) ★6 check_customer_names＝出勤していない cast は 'forbidden'・manager は打刻なしでも通る", !!chk && !nCast.ok && /forbidden/.test(tx.errOf(nCast)) && nMgr.ok, { open: tx.errOf(op), cast: tx.errOf(nCast), mgr: tx.errOf(nMgr) });
  } catch (e) {
    expect("例外なし", false, (e as Error).message);
  } finally {
    await c.query("rollback").catch(() => undefined);
    fnAfter = (await c.query(FN_COUNT_SQL).catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n as number;
    console.log(`[教訓128] pg_proc(public) after  = ${fnAfter}`);
    await c.end().catch(() => undefined);
  }
  expect(`教訓128: 関数数は前後で不変（${FN_PIN}＝0266 の後）`, fnBefore === fnAfter && fnBefore === FN_PIN, { fnBefore, fnAfter });
  if (fails.length) { console.error(`verify:nox-duty-guard-472 FAIL ${fails.length}（pass ${ok}）`); for (const f of fails) console.error(" - " + f.slice(0, 1500)); process.exit(1); }
  console.log(`verify:nox-duty-guard-472 ALL PASS (${ok} assertions)`);
}
void main();
