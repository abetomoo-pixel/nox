-- after_check.sql（補助・2026-12-01）束 H-2 の「本番の画面」の写し（walk_h2.mts）の後の、別の SELECT（戻しの確かめ）。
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
union all select '0 関数／表／ポリシー＝head_read と同じはず（534／134／152 の見込み）',
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || '／' || (select count(*) from pg_tables where schemaname = 'public') || '／' || (select count(*) from pg_policy)
union all select '0 A1 設定の md5＝head_read と同じはず', coalesce((select md5(sj::text) from a1), '店が無い')
union all select '0 A1 の time_mode｜punch_mode｜invoice_status｜invoice_reg_no の有無｜invoice_registered_on＝head_read と同じ字のはず（273a・155・119 が一時に変える）',
  (select s.time_mode from public.stores s where s.id = (select store_id from a1)) || '｜' || coalesce((select sj ->> 'punch_mode' from a1), '（鍵なし＝打刻する店）') || '｜' ||
  coalesce((select s.invoice_status from public.stores s where s.id = (select store_id from a1)), 'null') || '｜' ||
  (select case when nullif(trim(coalesce(s.invoice_reg_no, '')), '') is null then '無い' else '在る' end from public.stores s where s.id = (select store_id from a1)) || '｜' ||
  coalesce((select s.invoice_registered_on::text from public.stores s where s.id = (select store_id from a1)), '空')
union all select '0 A1 伝票｜キャスト｜打刻｜シフト｜領収書＝head_read と同じはず',
  (select count(*) from public.checks where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.casts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.punches where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.shifts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.receipt_issues where store_id = (select store_id from a1))
union all select '1 名前「写し1201H」の残り（キャスト｜席｜シフトの型｜料金の行｜プラン｜端末）＝0｜0｜0｜0｜0｜0 のはず',
  (select count(*) from public.casts where name like '写し1201H%') || '｜' || (select count(*) from public.seats where name like '写し1201H%') || '｜' || (select count(*) from public.staff_shift_patterns where name like '写し1201H%') || '｜' ||
  (select count(*) from public.pricing_rules where name like '写し1201H%') || '｜' || (select count(*) from public.comp_plans where name like '写し1201H%') || '｜' || (select count(*) from public.kiosk_devices where label like '写し1201H%')
union all select '1 137 材料の前借り（note が 写し1201H）＝0 のはず', (select count(*)::text from public.advances where note like '写し1201H%')
union all select '1 119 検査用の番号 T9990000001190 の店・領収書の写し＝0｜0 のはず',
  (select count(*)::text from public.stores where invoice_reg_no = 'T9990000001190') || '｜' || (select count(*)::text from public.receipt_issues where issuer_snapshot ->> 'reg_no' = 'T9990000001190')
union all select '1 121 印つき（写し1201H 121）の端末の行｜端末アカウント（auth.users・NOX-VERIFY-A の合成メール）の数｜そのセッション（auth.sessions）｜A1 の端末の kiosk_sessions＝0｜head_read と同じ数｜head_read と同じ数｜head_read と同じ数 のはず（auth は読むだけ）',
  (select count(*)::text from public.kiosk_devices where label like '写し1201H 121%') || '｜' ||
  (select count(*)::text from auth.users where email like 'k-%@o-' || left(replace((select org_id::text from a), '-', ''), 8) || '.nox.local') || '｜' ||
  (select count(*)::text from auth.sessions s join auth.users u on u.id = s.user_id where u.email like 'k-%@o-' || left(replace((select org_id::text from a), '-', ''), 8) || '.nox.local') || '｜' ||
  (select count(*)::text from public.kiosk_sessions s join public.kiosk_devices k on k.id = s.device_id where k.store_id = (select store_id from a1))
union all select '1 121 台本の log の端末の番号（made.txt の kiosk_devices・auth_uid）で数える行＝下の 2 つの番号を入れて流す（既定は空＝0）',
  (select count(*)::text from public.kiosk_devices where id = nullif('', '')::uuid) || '｜' || (select count(*)::text from auth.users where id = nullif('', '')::uuid) || '｜' || (select count(*)::text from auth.sessions where user_id = nullif('', '')::uuid)
union all select '1 273b 旗 staff_shift の店 A1 の店の行＝head_read の★273b と同じ字のはず',
  coalesce((select left(f.id::text, 8) || '・' || f.enabled::text || '・' || f.updated_at::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id = (select store_id from a1) and f.key = 'staff_shift'), '行が無い')
union all select '1 A1 の開いている伝票＝head_read の 8 と同じはず', (select count(*)::text from public.checks where store_id = (select store_id from a1) and status = 'open')
union all select '1 A1 の前借り｜スタッフの確定シフト｜スタッフの打刻｜所属｜端末｜プラン＝台本の before.txt の *_a1_all と同じはず',
  (select count(*) from public.advances where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.staff_shifts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.staff_punches where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.memberships where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.kiosk_devices where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.comp_plans where store_id = (select store_id from a1))
union all select '2 日報：今日の営業日の行（触っていない＝head_read と同じ形のはず）',
  coalesce((select case when d.reopened_at is not null and d.reclosed_at is null then '解除中' else '締め済み' end from public.daily_reports d where d.store_id = (select store_id from a1) and d.biz_date = public.biz_date_of((select store_id from a1), now())), '無い')
union all select '3 since からの NOX-VERIFY-A の監査の行（操作ごと）＝121 の kiosk_provision・kiosk_reissue_revoke・kiosk_deactivate・kiosk_delete 各 1／--119-issue の時だけ receipt_issue 2（＋off_duty_exempt 0〜2）・ほかは無いはず',
  coalesce((select string_agg(x.action || ' ' || x.n, '・' order by x.action) from (select action, count(*) n from public.audit_logs, since where org_id = (select org_id from a) and at >= since.t group by 1) x), 'なし');
