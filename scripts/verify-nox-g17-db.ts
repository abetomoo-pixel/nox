// verify:nox-g17-db（門 17・0317〜0321 を当てた後に流す（★0321＝案 2 の鍵の L-0〜L-9 を足した 12/15）・f0 に入れない＝当てる前は関数が無く赤）: DB に BEGIN … ROLLBACK だけ（commit しない）。
//   検証の会社 NOX-VERIFY-A／B の行だけで確かめる。中身は試走（docs/tmp/plan_1203/G17_1214/trial_g17_1215.mjs）から mig を当てる段と md5 の照らしを外した物。
// @ts-nocheck
import pg from 'pg';
import fs from 'fs';
import crypto from 'crypto';
const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
const res = []; let pass = 0, fail = 0;
const ck = (label, ok, detail) => { res.push(`${ok ? 'OK ' : 'NG '} ${label}${ok ? '' : ' :: ' + JSON.stringify(detail).slice(0, 400)}`); ok ? pass++ : fail++; };
const q = (s, p) => c.query(s, p);
const tryq = async (s, p) => { await q('savepoint sp'); try { const r = await q(s, p); await q('release savepoint sp'); return { ok: true, rows: r.rows }; } catch (e) { await q('rollback to savepoint sp'); return { ok: false, err: e.message }; } };
const EM = { ownerA: 'nox-verify-owner-a@example.com', managerA1: 'nox-verify-manager-a1@example.com', staffA1: 'nox-verify-staff-a1@example.com', staffRegOnA1: 'nox-verify-staff-regon-a1@example.com', staffRegOffA1: 'nox-verify-staff-regoff-a1@example.com', staffCrmOnA1: 'nox-verify-staff-crmon-a1@example.com', castA1a: 'nox-verify-cast-a1a@example.com', managerB1: 'nox-verify-manager-b1@example.com' };
let auth = {};
const as = async (k) => { await q('reset role'); const sub = auth[k]; await q("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub, role: 'authenticated' }), sub]); await q('set local role authenticated'); };
const asAnon = async () => { await q('reset role'); await q("select set_config('request.jwt.claims', '{\"role\":\"anon\"}', true), set_config('request.jwt.claim.sub', '', true)"); await q('set local role anon'); };
const adm = async () => { await q('reset role'); await q("select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true)"); };
// ★便 2（12/15・相談役の判定）: 期待の md5 は頭の注でなく、ファイルの本文（$tag$ と $tag$ の間＝prosrc と同じ字）から取る（0319 の注の md5 は古い値だった＝2da3ad94…・本文は 0a9f32b4…）
const migMd5 = (f, name) => { const s = fs.readFileSync('supabase/migrations/' + f, 'utf8').replace(/\r/g, ''); const i = s.search(new RegExp('function public\\.' + name + '\\(', 'i')); if (i < 0) return null; const r = s.slice(i); const d = /\bas\s+(\$[a-z_]*\$)/i.exec(r); if (!d) return null; const st = d.index + d[0].length; return crypto.createHash('md5').update(r.slice(st, r.indexOf(d[1], st))).digest('hex'); };
async function main() { // ★便 2（12/15 の洗い）: tsx は cjs で top-level await を通さない＝main で包む（中身は変えない）
await c.connect();
await q('begin');
try {
  const proof = (await q("select 'nox-project-proof' p, count(*)::int n from public.orgs")).rows[0];
  ck('貼り先の証明（nox-project-proof・orgs の数）', proof.n > 0, proof); res.push(`   orgs=${proof.n}`);
  const fn0 = (await q("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace")).rows[0].n;
  const tb0 = (await q("select count(*)::int n from pg_tables where schemaname='public'")).rows[0].n;
  const po0 = (await q("select count(*)::int n from pg_policies where schemaname='public'")).rows[0].n;
  const oldMd5 = async (ns) => Object.fromEntries((await q("select proname, md5(replace(prosrc, chr(13), '')) m from pg_proc where pronamespace='public'::regnamespace and proname = any($1)", [ns])).rows.map((r) => [r.proname, r.m]));
  const keep = ['withholding_monthly_summary', 'get_cast_ranking', 'store_category_aggregate', 'store_hourly_aggregate', 'punch_correction_request', 'punch_correction_decide'];
  const before = await oldMd5(keep);
  const fn1 = fn0;
  const want = { analytics_cast_ranking: migMd5('0319_analytics_closed_only.sql', 'analytics_cast_ranking') };
  const nm = await oldMd5(['withholding_recorded_amounts', 'customer_names_for_register', 'analytics_cast_ranking', 'analytics_category_aggregate', 'analytics_hourly_aggregate']);
  ck('0317〜0319 の関数 5 本が在る', Object.keys(nm).length === 5, nm);
  ck('analytics_cast_ranking の本文が 0319 のファイルの本文と同じ', nm.analytics_cast_ranking === want.analytics_cast_ranking, { nm, want });
  void before; void tb0; void po0; void fn1;
  // ── 人と店 ──
  for (const [k, e] of Object.entries(EM)) auth[k] = (await q('select auth_user_id from users where email=$1', [e])).rows[0]?.auth_user_id;
  ck('検証の人 8 人の auth がそろう', Object.values(auth).every(Boolean), auth);
  const orgA = (await q("select id from orgs where name='NOX-VERIFY-A'")).rows[0].id;
  const A1 = (await q("select id from stores where name='NOX-VERIFY-A1'")).rows[0].id, A2 = (await q("select id from stores where name='NOX-VERIFY-A2'")).rows[0].id;
  // ── 249 ──
  await as('ownerA'); let r = await tryq('select * from public.withholding_recorded_amounts()');
  ck('249-1 owner は読める（検証の会社 A は記録 0 行）', r.ok && r.rows.length === 0, r);
  await adm(); const ownU = (await q('select id from users where email=$1', [EM.ownerA])).rows[0].id; await q("insert into withholding_payments (org_id, target_month, tax_category, paid_on, recorded_by, recorded_withholding) values ($1, '2099-01', '委託', '2099-02-10', $2, 1000), ($1, '2099-02', '雇用', '2099-03-10', $2, null)", [orgA, ownU]);
  await as('ownerA'); r = await tryq('select * from public.withholding_recorded_amounts()');
  ck('249-2 記録の時の額が返る（1000・null の 2 行・月の降順）', r.ok && r.rows.length === 2 && r.rows[0].target_month === '2099-02' && r.rows[0].recorded_withholding === null && String(r.rows[1].recorded_withholding) === '1000', r);
  await as('managerA1'); r = await tryq('select * from public.withholding_recorded_amounts()'); ck('249-3 店長は forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('castA1a'); r = await tryq('select * from public.withholding_recorded_amounts()'); ck('249-4 キャストは forbidden', !r.ok && /forbidden/.test(r.err), r);
  await asAnon(); r = await tryq('select * from public.withholding_recorded_amounts()'); ck('249-5 anon は permission denied', !r.ok && /permission denied/.test(r.err), r);
  // ── 201 ──
  await as('staffRegOnA1'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]);
  const nA1 = (await (async () => { await adm(); return (await q('select count(*)::int n from customers where store_id=$1 and is_active and deleted_at is null', [A1])).rows[0].n; })());
  await as('staffRegOnA1'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]);
  ck(`201-1 会計だけのスタッフ：A1 のお客様が ${nA1} 人返る・列は id・name・furigana だけ`, r.ok && r.rows.length === nA1 && nA1 > 0 && r.rows.every((x) => Object.keys(x).join(',') === 'id,name,furigana'), r);
  const direct = await tryq('select count(*)::int n from customers');
  ck('201-2 同じ人の customers の直読みは 0 行（RLS は変えていない＝関数が要る訳）', direct.ok && direct.rows[0].n === 0, direct);
  const nm1 = r.ok && r.rows[0] ? r.rows[0].name.slice(0, 1) : 'x';
  const rq = await tryq('select * from public.customer_names_for_register($1, $2)', [A1, nm1]);
  ck('201-3 p_q（名前の頭の 1 字）で絞れる', rq.ok && rq.rows.length >= 1 && rq.rows.every((x) => x.name.includes(nm1) || (x.furigana ?? '').includes(nm1)), rq);
  const rx = await tryq('select * from public.customer_names_for_register($1, $2)', [A1, '%']);
  ck('201-4 p_q の % はそのままの字（全部にならない）', rx.ok && rx.rows.length === 0, rx);
  r = await tryq('select * from public.customer_names_for_register($1, null)', [A2]); ck('201-5 会計だけのスタッフが他店（A2）→ forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('staffRegOffA1'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]); ck('201-6 会計の権限の無いスタッフ → forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('castA1a'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]); ck('201-7 キャスト → forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('managerB1'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]); ck('201-8 他の会社の店長（B1）→ forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('managerA1'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A2]); ck('201-9 店長 A1 が他店（A2）→ forbidden', !r.ok && /forbidden/.test(r.err), r);
  await as('ownerA'); r = await tryq('select * from public.customer_names_for_register($1, null)', [A2]); ck('201-10 オーナーは A2 も読める（1 人）', r.ok && r.rows.length === 1, r);
  await asAnon(); r = await tryq('select * from public.customer_names_for_register($1, null)', [A1]); ck('201-11 anon は permission denied', !r.ok && /permission denied/.test(r.err), r);
  // ── 288 ──
  await adm();
  const P = '2026-12', from = '2026-12-01', to = '2026-12-31';
  const days = (await q("select distinct to_char((timezone('Asia/Tokyo', c.started_at) - interval '6 hours')::date, 'YYYY-MM-DD') d from checks c where c.store_id=$1 and c.status='closed' and (timezone('Asia/Tokyo', c.started_at) - interval '6 hours')::date between $2 and $3 order by 1", [A1, from, to])).rows.map((x) => x.d);
  res.push(`   288: A1 の ${P} の会計済みの伝票の営業日 ${days.length} 日（締めた日 0）`);
  const sumRank = (rows) => rows.reduce((a, x) => a + x.hon_count + x.jonai_count + x.dohan_count, 0);
  const sumCat = (rows) => rows.reduce((a, x) => a + Number(x.amount), 0);
  const sumHr = (rows) => rows.reduce((a, x) => a + x.check_count, 0);
  const call3 = async () => ({
    oldR: (await q('select * from public.get_cast_ranking($1,$2)', [A1, P])).rows, newR: (await q('select * from public.analytics_cast_ranking($1,$2)', [A1, P])).rows,
    oldC: (await q('select * from public.store_category_aggregate($1,$2,$3)', [A1, from, to])).rows, newC: (await q('select * from public.analytics_category_aggregate($1,$2,$3)', [A1, from, to])).rows,
    oldH: (await q('select * from public.store_hourly_aggregate($1,$2,$3,null)', [A1, from, to])).rows, newH: (await q('select * from public.analytics_hourly_aggregate($1,$2,$3)', [A1, from, to])).rows,
  });
  await as('managerA1'); const s0 = await call3();
  ck(`288-1 締めた日 0：今の 3 本は伝票を数える（ランキング ${sumRank(s0.oldR)}・カテゴリ ¥${sumCat(s0.oldC)}・時間帯 ${sumHr(s0.oldH)} 枚）・分析用は 0`, sumHr(s0.oldH) > 0 && sumRank(s0.newR) === 0 && sumCat(s0.newC) === 0 && sumHr(s0.newH) === 0 && s0.newR.length === s0.oldR.length, { o: [sumRank(s0.oldR), sumCat(s0.oldC), sumHr(s0.oldH)], n: [sumRank(s0.newR), sumCat(s0.newC), sumHr(s0.newH)] });
  await adm();
  const mgrUser = (await q('select id from users where email=$1', [EM.managerA1])).rows[0].id;
  const D1 = days[0];
  await q("insert into daily_reports (org_id, store_id, biz_date, biz_cutoff_hm, card_tax_rate, closed_by) values ($1,$2,$3::date,'06:00',0,$4)", [orgA, A1, D1, mgrUser]);
  const exp = (await q(`select count(*)::int n, coalesce((select sum(cl.line_total) from check_lines cl join checks c2 on c2.id=cl.check_id where c2.store_id=$1 and c2.status='closed' and (timezone('Asia/Tokyo', c2.started_at) - interval '6 hours')::date=$2),0)::bigint amt from checks c where c.store_id=$1 and c.status='closed' and (timezone('Asia/Tokyo', c.started_at) - interval '6 hours')::date=$2`, [A1, D1])).rows[0];
  await as('managerA1'); const s1 = await call3();
  ck(`288-2 ${D1} だけ締めた形（伝票 ${exp.n} 枚が 0 より多い）：分析用の時間帯＝その日の伝票 ${exp.n} 枚・カテゴリ＝その日の明細の和 ¥${exp.amt}・今の 3 本は前と同じ`, exp.n > 0 && sumHr(s1.newH) === exp.n && sumCat(s1.newC) === Number(exp.amt) && JSON.stringify(s1.oldR) === JSON.stringify(s0.oldR) && JSON.stringify(s1.oldC) === JSON.stringify(s0.oldC) && JSON.stringify(s1.oldH) === JSON.stringify(s0.oldH), { newH: sumHr(s1.newH), newC: sumCat(s1.newC), exp });
  ck('288-3 分析用の時間帯の行は締めた日だけ', s1.newH.length > 0 && s1.newH.every((x) => { const d = x.biz_date; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === D1; }), s1.newH.map((x) => x.biz_date));
  await as('ownerA'); const sAll = await tryq('select * from public.analytics_hourly_aggregate(null,$1,$2)', [from, to]);
  ck('288-4 全店（null・オーナー）も店ごとに締めた日だけ', sAll.ok && sumHr(sAll.rows) === exp.n, sAll);
  for (const k of ['castA1a', 'staffA1']) { await as(k); const x = await tryq('select * from public.analytics_cast_ranking($1,$2)', [A1, P]); const y = await tryq('select * from public.analytics_category_aggregate($1,$2,$3)', [A1, from, to]); ck(`288-5 ${k} は分析用の関数で forbidden`, !x.ok && /forbidden/.test(x.err) && !y.ok && /forbidden/.test(y.err), { x, y }); }
  await as('managerB1'); r = await tryq('select * from public.analytics_hourly_aggregate($1,$2,$3)', [A1, from, to]); ck('288-6 他の会社の店長 → forbidden', !r.ok && /forbidden/.test(r.err), r);
  await asAnon(); r = await tryq('select * from public.analytics_cast_ranking($1,$2)', [A1, P]); ck('288-7 anon は permission denied', !r.ok && /permission denied/.test(r.err), r);
  // ── open break：スタッフ ──
  await adm();
  const today = (await q("select to_char((timezone('Asia/Tokyo', now()) - interval '6 hours')::date, 'YYYY-MM-DD') d")).rows[0].d;
  const addD = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + n)).toISOString().slice(0, 10);
  const D = addD(today, -3), Dc = addD(today, -4);
  const staffMem = (await q("select m.id from memberships m join users u on u.id=m.user_id where u.email=$1 and m.is_active", [EM.staffA1])).rows[0].id;
  const locked = (await q("select count(*)::int n from staff_attendance_locks where store_id=$1 and period=$2", [A1, D.slice(0, 7)])).rows[0].n;
  res.push(`   open break: D=${D}（スタッフ）・Dc=${Dc}（キャスト）・その月の勤怠の確定 ${locked}`);
  const brk = (await q("insert into punch_breaks (org_id, store_id, membership_id, biz_date, started_at, source) values ($1,$2,$3,$4::date,($4::text||' 21:00')::timestamp at time zone 'Asia/Tokyo','manager') returning id", [orgA, A1, staffMem, D])).rows[0].id;
  const tIn = `${D} 20:00+09`, tOut = `${D} 23:00+09`;
  await as('managerA1');
  r = await tryq('select public.staff_attendance_set($1,$2,true,$3,$4,null,null)', [staffMem, D, tIn, tOut]); ck('OB-1 スタッフの日の直し：閉じていない休憩の日に退勤を入れる → open break', !r.ok && /open break/.test(r.err), r);
  r = await tryq('select public.staff_attendance_set($1,$2,true,$3,null,null,null)', [staffMem, D, tIn]); ck('OB-2 出勤だけを直す（p_out null）は通る', r.ok, r);
  r = await tryq("select public.staff_attendance_set($1,$2,false,null,null,'present',null)", [staffMem, D]); ck('OB-3 打刻を触らない（区分だけ）は通る', r.ok, r);
  await adm(); await q("update punch_breaks set ended_at = ($1::text||' 21:30')::timestamp at time zone 'Asia/Tokyo' where id=$2", [D, brk]);
  await as('managerA1'); r = await tryq('select public.staff_attendance_set($1,$2,true,$3,$4,null,null)', [staffMem, D, tIn, tOut]); ck('OB-4 休憩を閉じた後は退勤を入れられる', r.ok, r);
  // ── open break：キャスト ──
  await adm();
  const cast = (await q("select c.id from casts c join users u on u.id=c.user_id where u.email=$1", [EM.castA1a])).rows[0].id;
  const cb = (await q("insert into punch_breaks (org_id, store_id, cast_id, biz_date, started_at, source) values ($1,$2,$3,$4::date,($4::text||' 21:00')::timestamp at time zone 'Asia/Tokyo','manager') returning id", [orgA, A1, cast, Dc])).rows[0].id;
  const pc0 = (await q('select count(*)::int n from punch_corrections where cast_id=$1', [cast])).rows[0].n;
  const p0 = (await q('select count(*)::int n from punches where cast_id=$1', [cast])).rows[0].n;
  await as('managerA1');
  r = await tryq("select public.punch_correction_request($1,null,$2,'out',$3,'門17 試走')", [cast, Dc, `${Dc} 23:30+09`]);
  await adm(); const pc1 = (await q('select count(*)::int n from punch_corrections where cast_id=$1', [cast])).rows[0].n;
  ck('OB-5 店長の直接の入力（退勤）→ open break・申請の行は増えない', !r.ok && /open break/.test(r.err) && pc1 === pc0, { r, pc0, pc1 });
  await as('managerA1'); r = await tryq("select public.punch_correction_request($1,null,$2,'in',$3,'門17 試走')", [cast, Dc, `${Dc} 20:00+09`]);
  ck('OB-6 退勤でない直し（出勤）は休憩があっても通る', r.ok, r);
  await adm(); await q("update stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"punch_correction_request\":\"on\"}'::jsonb where id=$1", [A1]); // 取引の中だけ（ROLLBACK で戻る）＝本人の申請を開いた店の形
  await as('castA1a'); const req = await tryq("select public.punch_correction_request($1,null,$2,'out',$3,'門17 試走 本人')", [cast, Dc, `${Dc} 23:45+09`]);
  ck('OB-7 本人の申請（退勤）は断らない＝pending の行ができる（問い 9）', req.ok, req);
  if (req.ok) {
    await adm(); const pid = (await q("select id from punch_corrections where cast_id=$1 and decision='pending' and reason='門17 試走 本人'", [cast])).rows[0]?.id;
    const pn0 = (await q('select count(*)::int n from punches where cast_id=$1', [cast])).rows[0].n;
    await as('managerA1'); r = await tryq("select public.punch_correction_decide($1,true,null)", [pid]);
    await adm(); const st = (await q('select decision from punch_corrections where id=$1', [pid])).rows[0]?.decision; const pn1 = (await q('select count(*)::int n from punches where cast_id=$1', [cast])).rows[0].n;
    ck('OB-8 承認 → open break・申請は pending のまま・打刻は増えない', !r.ok && /open break/.test(r.err) && st === 'pending' && pn1 === pn0, { r, st, pn0, pn1 });
    await q("update punch_breaks set ended_at = ($1::text||' 21:30')::timestamp at time zone 'Asia/Tokyo' where id=$2", [Dc, cb]);
    await as('managerA1'); r = await tryq("select public.punch_correction_decide($1,true,null)", [pid]);
    await adm(); const st2 = (await q('select decision from punch_corrections where id=$1', [pid])).rows[0]?.decision; const pn2 = (await q("select count(*)::int n from punches where cast_id=$1 and type='out'", [cast])).rows[0].n;
    ck('OB-9 休憩を閉じた後の承認は通る（approved・退勤の打刻ができる）', r.ok && st2 === 'approved' && pn2 >= 1, { r, st2, pn2 });
  }
  // ── 0321（案 2・Agoora 12/15）：給与を確定した月の鍵（0321 を当てた後だけ・無ければ赤＝当てる順を見直す） ──
  {
    await adm();
    const has = (await q("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace and proname='cast_pay_lock_of'")).rows[0].n;
    ck('L-0 0321 の cast_pay_lock_of が在る（★(A)）', has === 1, has);
    // ★門 18a の頭（相談役 12/15）：鍵の土台＝期が終わる前の確定は断られる（今日を含む月の run は payroll_finalize が 'period not ended'・run は draft のまま・今日に鍵は無い）
    {
      const curP = (await q("select to_char(public.biz_date_of($1, now()), 'YYYY-MM') p, public.biz_date_of($1, now())::text d", [A1])).rows[0];
      const ex = (await q('select id, status from payroll_runs where store_id=$1 and period=$2', [A1, curP.p])).rows[0];
      const oUid = (await q('select id from users where email=$1', [EM.ownerA])).rows[0]?.id;
      const rid = ex?.id ?? (await q("insert into payroll_runs (org_id, store_id, period, status, created_by) values ($1,$2,$3,'draft',$4) returning id", [orgA, A1, curP.p, oUid])).rows[0].id;
      const ps = JSON.stringify([{ cast_id: cast, net: 1000, breakdown: { pay: { gross: 1000 }, extras: [] } }]);
      const rf = await tryq('select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n', [orgA, oUid, rid, ps]);
      const stF = (await q('select status from payroll_runs where id=$1', [rid])).rows[0]?.status;
      const lk = (await q('select public.cast_pay_lock_of($1, $2::date) k', [A1, curP.d])).rows[0]?.k;
      ck('L-0b 期が終わる前の確定は断られる（今日を含む月の payroll_finalize は period not ended・run は draft のまま・今日に鍵は無い）', (!ex || ex.status === 'draft') && !rf.ok && /period not ended/.test(rf.err) && stF === 'draft' && lk === null, { ex, rf, stF, lk });
    }
    // 鍵の月＝A1 に run の無い過去の月（取引の中で finalized の run を作る＝ROLLBACK で消える）
    const LP = (await q("select to_char(m, 'YYYY-MM') p from generate_series(date_trunc('month', now()) - interval '24 months', date_trunc('month', now()) - interval '2 months', interval '1 month') m where not exists (select 1 from payroll_runs r where r.store_id = $1 and r.period = to_char(m, 'YYYY-MM')) order by m desc limit 1", [A1])).rows[0]?.p;
    const LD = `${LP}-10`, LD2 = `${LP}-11`;
    const ownerUid = (await q('select id from users where email=$1', [EM.ownerA])).rows[0]?.id;
    const runId = (await q("insert into payroll_runs (org_id, store_id, period, status, finalized_at, created_by) values ($1,$2,$3,'finalized',now(),$4) returning id", [orgA, A1, LP, ownerUid])).rows[0].id;
    const shId = (await q("insert into shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, source, created_by) values ($1,$2,$3,$4,'20:00','25:00','planned','manual',$5) returning id", [orgA, A1, cast, LD2, ownerUid])).rows[0].id;
    await as('managerA1'); r = await tryq('select public.cast_pay_lock_of($1,$2)', [A1, LD]);
    ck('L-1 cast_pay_lock_of は authenticated から呼べない（内部専用）', !r.ok && /permission denied/.test(r.err), r);
    r = await tryq("select public.attendance_set($1,$2,'shukkin',null,'門17 0321 試走')", [cast, LD]);
    ck('L-2 attendance_set：確定した月の日は cast pay finalized', !r.ok && /cast pay finalized/.test(r.err), r);
    r = await tryq("select public.shift_set(null,$1,$2,'20:00','25:00','confirmed',null)", [cast, LD]);
    ck('L-3 shift_set（足す）：確定した月の日は断る', !r.ok && /cast pay finalized/.test(r.err), r);
    r = await tryq('select public.shift_remove($1)', [shId]);
    ck('L-4 shift_remove：確定した月の日のシフトは消せない', !r.ok && /cast pay finalized/.test(r.err), r);
    r = await tryq('select public.shift_confirm_bulk($1::uuid[])', [[shId]]);
    ck('L-5 shift_confirm_bulk：確定した月の日は確定できない', !r.ok && /cast pay finalized/.test(r.err), r);
    r = await tryq("select public.shift_bulk_set_daily($1, $2::jsonb)", [cast, JSON.stringify([{ date: LD, start_hm: '20:00', end_hm: '25:00' }])]);
    ck('L-6 shift_bulk_set_daily：1 日でも入れば全部を断る', !r.ok && /cast pay finalized/.test(r.err), r);
    // 打刻の修正は今のまま通る（裁定315）＋要対応に出勤の有無の前後（決め 5）
    await adm(); const at0 = (await q('select count(*)::int n from payroll_attentions where run_id=$1', [runId])).rows[0].n;
    await as('managerA1'); r = await tryq("select public.punch_correction_request($1,null,$2,'in',$3,'門17 0321 試走')", [cast, LD, `${LD} 20:00+09`]);
    await adm(); const atn = (await q("select detail from payroll_attentions where run_id=$1 order by created_at desc limit 1", [runId])).rows[0]?.detail;
    const at1 = (await q('select count(*)::int n from payroll_attentions where run_id=$1', [runId])).rows[0].n;
    ck('L-7 打刻の修正は通る・要対応に attend_before=false／attend_after=true', r.ok && at1 === at0 + 1 && atn?.attend_before === false && atn?.attend_after === true, { r, at0, at1, atn });
    // 確定を解除した後は直せる（payroll_reopen＝service の道・旗 reopen_flow を取引の中で ON）
    await q("insert into feature_flags (org_id, store_id, key, enabled) values ($1,$2,'reopen_flow',true) on conflict do nothing", [orgA, A1]);
    r = await tryq("select public.payroll_reopen($1,$2,$3,gen_random_uuid(),'門17 0321 試走')", [orgA, ownerUid, runId]);
    const st = (await q('select status from payroll_runs where id=$1', [runId])).rows[0]?.status;
    const ps = (await q('select count(*)::int n from payslips where run_id=$1', [runId])).rows[0].n;
    ck('L-8 確定を解除すると run は draft・凍結の明細は 0 行（確定し直しの attend_dates は新しい数で作り直す＝案 1 の凍結は残らない）', r.ok && st === 'draft' && ps === 0, { r, st, ps });
    await as('managerA1'); r = await tryq("select public.attendance_set($1,$2,'shukkin',null,'門17 0321 試走')", [cast, LD]);
    const r2 = await tryq('select public.shift_remove($1)', [shId]);
    ck('L-9 解除の後は勤怠もシフトも直せる', r.ok && r2.ok, { r, r2 });
    // ★(A)（相談役 12/15）: 支払い済み（paid）の月＝断りの語は 'cast pay paid'（解除の道は無い）・打刻の修正は通り要対応に出る
    await adm(); await q("update payroll_runs set status='paid' where id=$1", [runId]);
    await as('managerA1'); r = await tryq("select public.attendance_set($1,$2,'shukkin',null,'門17 0321 試走')", [cast, LD]);
    ck('L-2b 支払い済みの月の日は cast pay paid（cast pay finalized ではない）', !r.ok && /cast pay paid/.test(r.err) && !/cast pay finalized/.test(r.err), r);
    r = await tryq("select public.shift_set(null,$1,$2,'20:00','25:00','confirmed',null)", [cast, LD2]);
    ck('L-3b shift_set（足す）：支払い済みの月の日は cast pay paid', !r.ok && /cast pay paid/.test(r.err), r);
    await adm(); const ap0 = (await q('select count(*)::int n from payroll_attentions where run_id=$1', [runId])).rows[0].n;
    await as('managerA1'); r = await tryq("select public.punch_correction_request($1,null,$2,'out',$3,'門17 0321 試走')", [cast, LD, `${LD} 23:00+09`]);
    await adm(); const ap1 = (await q('select count(*)::int n from payroll_attentions where run_id=$1', [runId])).rows[0].n;
    ck('L-7b 支払い済みの月でも打刻の修正は通る・要対応に出る（裁定315）', r.ok && ap1 === ap0 + 1, { r, ap0, ap1 });
  }
  res.push(`   キャストの打刻の数（試走の前）${p0}`);
} catch (e) { ck('試走の途中で止まった', false, e.message); }
finally { await q('rollback'); await c.end(); }
console.log(res.join('\n')); console.log(`verify:nox-g17-db 緑 ${pass}・赤 ${fail}`); if (fail) process.exit(1);

}
void main();