-- after_check.sql（補助 walkh1b・2026-11-30 昼）束 H-1b の「本番の画面」の写し（walk_h1b.mts）の後の、別の SELECT（戻しの確かめ）。
--   SELECT だけ（書く文なし）。台本の restore.txt とは別に、開発の CC が台本の外から 1 回流して、戻した値を控え（head_read.sql の同じ行）と照らす。
--   ★補助は流していない（DB に繋がない決まり）＝書いただけ。構文も流して確かめていない。
--   先頭の行が貼り先証明（会社の数）。各行は k（何の読みか）・v（値）。「…のはず」は控え（head_read.sql を流した時の値と同じはず）。
--   監査の行の数え始め＝下の since（台本の log の頭の時刻に直してから流す・既定は 3 時間前）。
with a as (
  select o.id org_id from public.orgs o where o.name = 'NOX-VERIFY-A' and not o.is_demo
), a1 as (
  select s.id store_id, s.org_id, coalesce(s.settings_json, '{}'::jsonb) sj
    from public.stores s join a on a.org_id = s.org_id where s.name = 'NOX-VERIFY-A1'
), since as (
  select now() - interval '3 hours' t
)
select 'nox-project-proof' k, (select count(*) from public.orgs)::text v
union all select '0 関数／表／ポリシー＝533／134／152 のはず',
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || '／' || (select count(*) from pg_tables where schemaname = 'public') || '／' || (select count(*) from pg_policy)
union all select '0 A1 設定の md5＝head_read と同じはず（控え 0d8804a82a7eafaf39e59b2395030e66）', coalesce((select md5(sj::text) from a1), '店が無い')
union all select '0 A1 の time_mode｜use_vip｜punch_mode｜ranking｜ranking_show_others＝head_read と同じ字のはず（279・273・109・155・154 が一時に変える）',
  (select s.time_mode || '｜' || s.use_vip::text from public.stores s where s.id = (select store_id from a1)) || '｜' || coalesce((select sj ->> 'punch_mode' from a1), '（鍵なし＝打刻する店）') || '｜' ||
  coalesce((select sj ->> 'ranking' from a1), '（鍵なし）') || '｜' || coalesce((select sj ->> 'ranking_show_others' from a1), '（鍵なし）')
union all select '0 A1 伝票｜キャスト｜打刻｜シフト｜領収書＝13｜2｜218｜1｜0 のはず（head_read と同じ）',
  (select count(*) from public.checks where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.casts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.punches where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.shifts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.receipt_issues where store_id = (select store_id from a1))
union all select '1 名前「写し1130H」の残り（キャスト｜席｜ユーザー｜予約｜シフトの型｜料金の行）＝0｜0｜0｜0｜0｜0 のはず',
  (select count(*) from public.casts where name like '写し1130H%') || '｜' || (select count(*) from public.seats where name like '写し1130H%') || '｜' || (select count(*) from public.users where name like '写し1130H%') || '｜' ||
  (select count(*) from public.reservations where guest_name like '写し1130H%') || '｜' || (select count(*) from public.staff_shift_patterns where name like '写し1130H%') || '｜' || (select count(*) from public.pricing_rules where name like '写し1130H%')
union all select '1 137 材料の前借り（note が 写し1130H）＝0 のはず', (select count(*)::text from public.advances where note like '写し1130H%')
union all select '1 109 材料の users のメール（walk-1130h-109…@example.invalid）とその所属＝0｜0 のはず',
  (select count(*)::text from public.users where email like 'walk-1130h-109%@example.invalid') || '｜' || (select count(*)::text from public.memberships m join public.users u on u.id = m.user_id where u.email like 'walk-1130h-109%@example.invalid')
union all select '1 A1 の開いている伝票＝head_read の 12 と同じはず', (select count(*)::text from public.checks where store_id = (select store_id from a1) and status = 'open')
union all select '1 A1 の予約｜前借り｜スタッフの確定シフト｜スタッフの打刻｜所属＝head_read の時と同じはず（数は head_read に無い＝台本の before.txt の *_a1_all と照らす）',
  (select count(*) from public.reservations where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.advances where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.staff_shifts where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.staff_punches where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.memberships where store_id = (select store_id from a1))
union all select '2 ops 検査の相談の行＝3 行のまま（消していない・変えていない）', (select count(*)::text from public.lp_inquiries l where left(l.id::text, 8) in ('1d09f62e', '20196e3f', '372156ee'))
union all select '3 日報：今日の営業日の行（触っていない＝head_read と同じ形のはず）',
  coalesce((select case when d.reopened_at is not null and d.reclosed_at is null then '解除中' else '締め済み' end from public.daily_reports d where d.store_id = (select store_id from a1) and d.biz_date = public.biz_date_of((select store_id from a1), now())), '無い')
union all select '4 since からの NOX-VERIFY-A の監査の行（操作ごと）＝154 の check_move_seat・check_time_charge_apply・check_move_seat_ext_line・check_move_seat_pricing（＋off_duty_exempt）だけのはず',
  coalesce((select string_agg(x.action || ' ' || x.n, '・' order by x.action) from (select action, count(*) n from public.audit_logs, since where org_id = (select org_id from a) and at >= since.t group by 1) x), 'なし');
