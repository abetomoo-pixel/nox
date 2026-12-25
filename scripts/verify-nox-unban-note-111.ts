/*
 * verify:nox-unban-note-111 — 0266_staff_auth_unban_111（食い違い 111・2026-12-02 16:38 本番適用）の staff_auth_unban_note(p_membership_id uuid) returns uuid の本番の定義での挙動。
 *  翻訳元＝docs/tmp/r58_1201/READY.md の 111 の節「当てた後に足す物」（verify-nox-duty-guard-472.ts／verify-nox-0190.ts と同じ形）。mig 本体は流さない。DB 恒久変更 0。
 *  NOX-VERIFY の fixture（ownerA／managerA1／staffA1／managerB1）で 1 本の BEGIN…ROLLBACK の中だけを動かす:
 *   1. 定義：1 定義・returns uuid・SECURITY DEFINER・本文に断りの字（forbidden／not found／still inactive）と audit_log_write('staff_auth_unban' が各 1 か所。
 *   2. ACL：anon と PUBLIC は実行できない・authenticated はできる・anon で呼ぶと permission denied。
 *   3. 他店の店長（同じ会社の A2 のスタッフを managerA1 が）＝'forbidden'。他の会社の店長（managerB1 が A1 のスタッフを）＝'not found'（店で会社を見る＝mig 38〜39 行）。
 *   4. 在籍していない人（staffA1 の在籍を落とす＝ROLLBACK で戻る）＝owner も manager も 'still inactive'。
 *   5. デモの会社（is_demo の会社の owner／manager・無ければ A の is_demo を tx の中で立てる）＝'forbidden'。
 *   6. 自店の在籍中のスタッフ：managerA1 と ownerA で通る・返りは staffA1 の auth の ID（uuid）・監査 'staff_auth_unban'（target memberships:<id>）が 1 回に 1 行増える。
 *   7. ROLLBACK の後：監査の件数・staffA1 の在籍・A の is_demo が前と同じ。教訓128＝関数数は前後で不変（535＝0266 の後）。
 *  使い方: npm run verify:nox-unban-note-111（env: SUPABASE_DB_URL・無ければ FAIL）
 */
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import { STORE_A2 } from "./fixtures-f0";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const FN_PIN = 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★門 5（0310 +1・0312 +1・0308 +4＝12/11 12:26 に CC が適用）: 569→575 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk・載せ直しで足した pin）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */; /* ★0266（111・2026-12-02 適用）: 534→535 */
const FN_COUNT_SQL = `select count(*)::int n from pg_proc where pronamespace='public'::regnamespace`;
const AUDIT_ALL_SQL = `select count(*)::int n from public.audit_logs where action = 'staff_auth_unban'`;
const CALL = `select public.staff_auth_unban_note($1::uuid) r`;
const Z = "00000000-0000-0000-0000-000000000000";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error("verify:nox-unban-note-111 FAIL: SUPABASE_DB_URL が無い"); process.exit(1); }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  const fnBefore = (await c.query(FN_COUNT_SQL)).rows[0].n as number;
  console.log(`[教訓128] pg_proc(public) before = ${fnBefore}`);
  const auditBefore = (await c.query(AUDIT_ALL_SQL)).rows[0].n as number;
  const SNAP_SQL = `select (select m.is_active from public.memberships m join public.users u on u.id = m.user_id join public.stores s on s.id = m.store_id where u.email = 'nox-verify-staff-a1@example.com' and s.name = 'NOX-VERIFY-A1' order by m.is_active desc limit 1) staff_active,
    (select o.is_demo from public.orgs o join public.stores s on s.org_id = o.id where s.name = 'NOX-VERIFY-A1') a_demo`;
  const snapBefore = (await c.query(SNAP_SQL)).rows[0];
  let fnAfter = -1;
  try {
    await c.query("begin");
    // ── 1. 定義 ──
    const defs = await tx.q<{ rt: string; sd: boolean; s: string }>(`select pg_get_function_result(p.oid) rt, p.prosecdef sd, replace(p.prosrc, chr(13), '') s from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = 'staff_auth_unban_note'`);
    const s = defs[0]?.s ?? "";
    const cnt = (needle: string) => s.split(needle).length - 1;
    expect("(1-1) staff_auth_unban_note＝1 定義・returns uuid・SECURITY DEFINER", defs.length === 1 && defs[0].rt === "uuid" && defs[0].sd, defs.map((d) => ({ rt: d.rt, sd: d.sd })));
    expect("(1-2) 本文の断り（'still inactive' 1・'not found' 2）と audit_log_write('staff_auth_unban' 1 か所", cnt("raise exception 'still inactive'") === 1 && cnt("raise exception 'not found'") === 2 && cnt("audit_log_write('staff_auth_unban'") === 1,
      { si: cnt("raise exception 'still inactive'"), nf: cnt("raise exception 'not found'"), au: cnt("audit_log_write('staff_auth_unban'") });
    // ── 2. ACL ──
    const acl = await tx.one<{ an: boolean; pu: boolean; au: boolean }>(`select has_function_privilege('anon', p.oid, 'execute') an, has_function_privilege('public', p.oid, 'execute') pu, has_function_privilege('authenticated', p.oid, 'execute') au from pg_proc p where p.pronamespace='public'::regnamespace and p.proname = 'staff_auth_unban_note'`);
    expect("(2-1) anon と PUBLIC は実行できない・authenticated はできる", !!acl && !acl.an && !acl.pu && acl.au, acl);
    const an = await tx.as("anon", CALL, [Z]);
    expect("(2-2) anon で呼ぶと permission denied for function", !an.ok && /permission denied for function/.test(tx.errOf(an)), tx.errOf(an));

    const A1 = (await tx.storeA1())!;
    const A2 = (await tx.one<{ id: string }>(`select id from public.stores where name = $1`, [STORE_A2]))!;
    const owner = (await tx.uidOf("ownerA"))!; const mgr = (await tx.uidOf("managerA1"))!; const staffU = (await tx.uidOf("staffA1"))!; const mgrB = (await tx.uidOf("managerB1"))!;
    const staffM = (await tx.one<{ id: string }>(`select m.id from public.memberships m where m.user_id = $1 and m.store_id = $2 and m.is_active`, [staffU.id, A1.id]))!.id;
    const auditOf = async (mid: string) => (await tx.one<{ n: number }>(`select count(*)::int n from public.audit_logs where action = 'staff_auth_unban' and target = 'memberships:' || $1`, [mid]))!.n;

    // ── 3. 他店の店長＝'forbidden'・他の会社の店長＝'not found' ──
    let otherM = (await tx.one<{ id: string }>(`select m.id from public.memberships m where m.store_id = $1 and m.role = 'staff' and m.is_active limit 1`, [A2.id]))?.id;
    let moved = false;
    if (!otherM) {
      // A2 に在籍中のスタッフが無い＝staffA1 の在籍を tx の中で A2 へ移す（ROLLBACK で戻る）
      const mv = await tx.call(`update public.memberships set store_id = $1 where id = $2`, [A2.id, staffM]);
      expect("(3-0) A2 のスタッフを tx の中で用意（staffA1 を A2 へ移す）", mv.ok, tx.errOf(mv));
      otherM = staffM; moved = true;
    }
    const fOther = await tx.as(mgr, CALL, [otherM]);
    expect("(3-1) 他店（同じ会社の A2）のスタッフを managerA1 が＝'forbidden'", !fOther.ok && /forbidden/.test(tx.errOf(fOther)), tx.errOf(fOther));
    if (moved) await c.query(`update public.memberships set store_id = $1 where id = $2`, [A1.id, staffM]);
    const fB = await tx.as(mgrB, CALL, [staffM]);
    expect("(3-2) 他の会社の店長（managerB1 が A1 のスタッフを）＝'not found'", !fB.ok && /not found/.test(tx.errOf(fB)), tx.errOf(fB));

    // ── 4. 在籍していない人＝'still inactive' ──
    const da = await tx.call(`update public.memberships set is_active = false where id = $1`, [staffM]);
    expect("(4-0) staffA1 の在籍を tx の中で落とす", da.ok, tx.errOf(da));
    const iO = await tx.as(owner, CALL, [staffM]);
    const iM = await tx.as(mgr, CALL, [staffM]);
    expect("(4-1) 在籍していない人＝owner も manager も 'still inactive'", !iO.ok && /still inactive/.test(tx.errOf(iO)) && !iM.ok && /still inactive/.test(tx.errOf(iM)), { owner: tx.errOf(iO), mgr: tx.errOf(iM) });
    await c.query(`update public.memberships set is_active = true where id = $1`, [staffM]);

    // ── 5. デモの会社＝'forbidden' ──
    const demoU = await tx.one<{ auth_user_id: string }>(`select u.auth_user_id from public.memberships m join public.users u on u.id = m.user_id join public.stores s on s.id = m.store_id join public.orgs o on o.id = s.org_id
      where o.is_demo and m.is_active and m.role in ('owner','manager') and u.is_active and u.auth_user_id is not null order by m.role desc limit 1`);
    let dR;
    if (demoU) {
      dR = await tx.as(demoU, CALL, [Z]);
    } else {
      const fl = await tx.call(`update public.orgs set is_demo = true where id = $1`, [A1.org_id]);
      expect("(5-0) デモの会社が無い＝A の is_demo を tx の中で立てる", fl.ok, tx.errOf(fl));
      dR = await tx.as(owner, CALL, [staffM]);
      await c.query(`update public.orgs set is_demo = false where id = $1`, [A1.org_id]);
    }
    expect(`(5-1) デモの会社（${demoU ? "既存のデモの会社の owner／manager" : "A を tx の中でデモに"}）＝'forbidden'`, !dR.ok && /forbidden/.test(tx.errOf(dR)), tx.errOf(dR));

    // ── 6. 自店の在籍中のスタッフ＝通る・返りは uuid・監査 +1 ──
    const a0 = await auditOf(staffM);
    const okM = await tx.as(mgr, CALL, [staffM]);
    const a1 = await auditOf(staffM);
    const rM = okM.ok ? String(okM.rows[0].r) : null;
    expect("(6-1) managerA1 が自店の在籍中のスタッフで通る・返りは staffA1 の auth の ID（uuid）", okM.ok && !!rM && UUID_RE.test(rM) && rM === staffU.auth_user_id, { err: tx.errOf(okM), r: rM });
    expect("(6-2) 監査 'staff_auth_unban'（target memberships:<id>）が 1 行増える（manager）", a1 === a0 + 1, { a0, a1 });
    const okO = await tx.as(owner, CALL, [staffM]);
    const a2 = await auditOf(staffM);
    expect("(6-3) ownerA でも通る・返りは同じ uuid・監査はさらに 1 行（呼んだ回数だけ）", okO.ok && String(okO.rows[0].r) === staffU.auth_user_id && a2 === a1 + 1, { err: tx.errOf(okO), a2 });
    const row = await tx.one<{ store_id: string; uid: string; actor: string }>(`select store_id::text, (after_json->>'user_id') uid, actor_user_id::text actor from public.audit_logs where action = 'staff_auth_unban' and target = 'memberships:' || $1 order by at desc, id limit 1`, [staffM]);
    expect("(6-4) 監査の行＝store_id は A1・after_json の user_id は staffA1", !!row && row.store_id === A1.id && row.uid === staffU.id, row);
  } catch (e) {
    expect("例外なし", false, (e as Error).message);
  } finally {
    await c.query("rollback").catch(() => undefined);
    const auditAfter = (await c.query(AUDIT_ALL_SQL).catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n as number;
    const snapAfter = (await c.query(SNAP_SQL).catch(() => ({ rows: [{}] }))).rows[0];
    expect("(7-1) ROLLBACK の後：監査 'staff_auth_unban' の件数が前と同じ", auditAfter === auditBefore, { auditBefore, auditAfter });
    expect("(7-2) ROLLBACK の後：staffA1 の在籍と A の is_demo が前と同じ", JSON.stringify(snapAfter) === JSON.stringify(snapBefore), { snapBefore, snapAfter });
    fnAfter = (await c.query(FN_COUNT_SQL).catch(() => ({ rows: [{ n: -1 }] }))).rows[0].n as number;
    console.log(`[教訓128] pg_proc(public) after  = ${fnAfter}`);
    await c.end().catch(() => undefined);
  }
  expect(`教訓128: 関数数は前後で不変（${FN_PIN}＝0266 の後）`, fnBefore === fnAfter && fnBefore === FN_PIN, { fnBefore, fnAfter });
  if (fails.length) { console.error(`verify:nox-unban-note-111 FAIL ${fails.length}（pass ${ok}）`); for (const f of fails) console.error(" - " + f.slice(0, 1500)); process.exit(1); }
  console.log(`verify:nox-unban-note-111 ALL PASS (${ok} assertions)`);
}
void main();
