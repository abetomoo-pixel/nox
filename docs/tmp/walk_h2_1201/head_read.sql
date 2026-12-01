-- head_read.sql（補助・2026-12-01）束 H-2 の「本番の画面」の写しの台本（walk_h2.mts）の、頭の読み。
--   SELECT だけ（書く文なし）。台本を流す前に、開発の CC が 1 回流して、場面が撮れる形かを先に見る（台本も同じ読みを頭でする）。
--   ★補助は流していない（DB に繋がない決まり）＝書いただけ。構文も流して確かめていない（1 行が落ちたら、その行を外して流し直す）。
--   出る名前は検査用の会社・店（NOX-VERIFY…）と検査用の人のメール（example.com）だけ。本物の会社・人の名前は出さない。端末の番号・領収書の token は出さない。
--   先頭の行が貼り先証明（会社の数）。各行は k（何の読みか）・v（値）。
with a as (
  select o.id org_id from public.orgs o where o.name = 'NOX-VERIFY-A' and not o.is_demo
), a1 as (
  select s.id store_id, s.org_id, coalesce(s.settings_json, '{}'::jsonb) sj
    from public.stores s join a on a.org_id = s.org_id where s.name = 'NOX-VERIFY-A1'
), cal as (
  select public.biz_date_of((select store_id from a1), now()) biz, (now() at time zone 'Asia/Tokyo')::date today,
         coalesce(nullif(trim((select sj ->> 'biz_cutoff_hm' from a1)), ''), '06:00') cut
), staff as (
  select m.id mid from public.memberships m join public.users u on u.id = m.user_id
   where u.email = 'nox-verify-staff-a1@example.com' and m.role = 'staff' and m.is_active and m.store_id = (select store_id from a1)
)
select 'nox-project-proof' k, (select count(*) from public.orgs)::text v
union all select '0 関数／表／ポリシー（0263・0264 の後＝534／134／152 の見込み）',
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || '／' || (select count(*) from pg_tables where schemaname = 'public') || '／' || (select count(*) from pg_policy)
union all select '0 今日の営業日（店 A1）・JST の今日・切替時刻', (select biz::text || '・' || today::text || '・' || cut from cal)
union all select '0 A1 設定の md5（控え 0d8804a82a7eafaf39e59b2395030e66＝11/30 19:14）', coalesce((select md5(sj::text) from a1), '店が無い')
union all select '0 A1 伝票｜キャスト｜打刻｜シフト｜領収書（控え 13｜2｜218｜1｜0）',
  (select count(*) from public.checks where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.casts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.punches where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.shifts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.receipt_issues where store_id = (select store_id from a1))
union all select '0 名前「写し1201H」の残り（キャスト｜席｜シフトの型｜料金の行｜プラン｜端末）＝全部 0 のはず',
  (select count(*) from public.casts where name like '写し1201H%') || '｜' || (select count(*) from public.seats where name like '写し1201H%') || '｜' || (select count(*) from public.staff_shift_patterns where name like '写し1201H%') || '｜' ||
  (select count(*) from public.pricing_rules where name like '写し1201H%') || '｜' || (select count(*) from public.comp_plans where name like '写し1201H%') || '｜' || (select count(*) from public.kiosk_devices where label like '写し1201H%')
union all select '★今日の営業日の日報（無い／締め済み／解除中）',
  coalesce((select case when d.reopened_at is not null and d.reclosed_at is null then '解除中' else '締め済み' end from public.daily_reports d, cal where d.store_id = (select store_id from a1) and d.biz_date = cal.biz), '無い')
union all select '★旗 reopen_flow（店の行｜会社の行）＝155 が飛ぶのは「締め済み」かつ効く値が ON の時だけ',
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id = (select store_id from a1) and f.key = 'reopen_flow' limit 1), '無い') || '｜' ||
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id is null and f.key = 'reopen_flow' limit 1), '無い')
union all select '★旗 staff_shift（店の行｜会社の行）＝273b は場面の間だけ店の行を ON にして戻す（会社の行は触らない）',
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id = (select store_id from a1) and f.key = 'staff_shift' limit 1), '無い') || '｜' ||
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id is null and f.key = 'staff_shift' limit 1), '無い')
union all select '1 A1 の time_mode｜punch_mode｜invoice_status｜invoice_reg_no の有無｜invoice_registered_on（場面が一時に変える列と鍵）',
  (select s.time_mode from public.stores s where s.id = (select store_id from a1)) || '｜' || coalesce((select sj ->> 'punch_mode' from a1), '（鍵なし＝打刻する店）') || '｜' ||
  coalesce((select s.invoice_status from public.stores s where s.id = (select store_id from a1)), 'null') || '｜' ||
  (select case when nullif(trim(coalesce(s.invoice_reg_no, '')), '') is null then '無い' else '在る' end from public.stores s where s.id = (select store_id from a1)) || '｜' ||
  coalesce((select s.invoice_registered_on::text from public.stores s where s.id = (select store_id from a1)), '空')
union all select '2 119 receipt_issue の本文の md5（0263 の後＝34506ebafd3c9a67c070f2f4b6c66497）',
  coalesce((select md5(replace(p.prosrc, chr(13), '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'receipt_issue'), '関数が無い')
union all select '2 119 今日の営業日の頭から 16 分たっているか（今日の会計済みの伝票 Q を置ける）・切替が 20:00 以前か（前の日の 21:00 の伝票 P）',
  (select ((now() - interval '16 minutes') >= ((cal.biz::timestamp + (cal.cut || ':00')::interval) at time zone 'Asia/Tokyo'))::text || '・' || (cal.cut <= '20:00')::text from cal)
union all select '2 119 A1 の今日と前の営業日の会計済みの伝票（材料の前）',
  (select count(*)::text from public.checks c, cal where c.store_id = (select store_id from a1) and c.status = 'closed' and public.biz_date_of(c.store_id, c.started_at) in (cal.biz, cal.biz - 1))
union all select '3 121 A1 の有効な端末の数（3 なら発行できない＝飛ぶ）・印つき（写し1201H 121）の端末の残り（0 のはず）・kiosk_reissue_revoke の監査の行（NOX-VERIFY-A）',
  (select count(*)::text from public.kiosk_devices where store_id = (select store_id from a1) and is_active) || '・' ||
  (select count(*)::text from public.kiosk_devices where store_id = (select store_id from a1) and label like '写し1201H 121%') || '・' ||
  (select count(*)::text from public.audit_logs where org_id = (select org_id from a) and action = 'kiosk_reissue_revoke')
union all select '3 121 NOX-VERIFY-A の端末アカウント（auth.users・合成メール k-…@o-<会社の頭 8 字>.nox.local）の数｜そのセッションの数（読むだけ）',
  (select count(*)::text from auth.users where email like 'k-%@o-' || left(replace((select org_id::text from a), '-', ''), 8) || '.nox.local') || '｜' ||
  (select count(*)::text from auth.sessions s join auth.users u on u.id = s.user_id where u.email like 'k-%@o-' || left(replace((select org_id::text from a), '-', ''), 8) || '.nox.local')
union all select '3 121 店長に端末の発行の口を開く旗（0194）は env の旗＝SQL では読めない（下稽古の「端末アカウントを発行」のカードの数で見る）', '—'
union all select '★273b 旗 staff_shift の店 A1 の店の行（id の頭・enabled・updated_at）＝台本が一時に ON にして戻す控え',
  coalesce((select left(f.id::text, 8) || '・' || f.enabled::text || '・' || f.updated_at::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id = (select store_id from a1) and f.key = 'staff_shift'), '行が無い')
union all select '3 121 kiosk_reissue_revoke 関数が在る（0264）', (select count(*)::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'kiosk_reissue_revoke')
union all select '4 263 A1 の報酬率のプラン（reward_axis＝pay_rate・材料の前）', (select count(*)::text from public.comp_plans where store_id = (select store_id from a1) and reward_axis = 'pay_rate')
union all select '5 40 A1 の未払の紹介料', (select count(*)::text from public.referral_payouts where store_id = (select store_id from a1) and status = 'unpaid')
union all select '6 137 何も無い終わった月が 1 つ以上要る（台本が頭で数える）・A1 の未回収の前借り（件）',
  (select count(*)::text from public.advances where store_id = (select store_id from a1) and status = 'open')
union all select '7 273a／273b スタッフ nox-verify-staff-a1 の所属（在籍・店 A1）', coalesce((select left(mid::text, 8) from staff), '★居ない')
union all select '7 273a 今月（今日の営業日まで）の空いた日の数（打刻・シフト・区分・希望なし）',
  (select count(*)::text from cal, generate_series(date_trunc('month', cal.biz)::date, cal.biz, interval '1 day') d
    where not exists (select 1 from public.staff_punches x where x.membership_id = (select mid from staff) and x.biz_date = d::date)
      and not exists (select 1 from public.staff_shifts x where x.staff_id = (select mid from staff) and x.biz_date = d::date)
      and not exists (select 1 from public.staff_attendance_days x where x.membership_id = (select mid from staff) and x.biz_date = d::date)
      and not exists (select 1 from public.staff_shift_wishes x where x.staff_id = (select mid from staff) and x.biz_date = d::date))
union all select '7 273b 今月の残り（明日の営業日から）の空いた日の数',
  (select count(*)::text from cal, generate_series(cal.biz + 1, (date_trunc('month', cal.biz) + interval '1 month' - interval '1 day')::date, interval '1 day') d
    where not exists (select 1 from public.staff_shifts x where x.staff_id = (select mid from staff) and x.biz_date = d::date)
      and not exists (select 1 from public.staff_shift_wishes x where x.staff_id = (select mid from staff) and x.biz_date = d::date))
union all select '8 155 A1 の開いている伝票（材料の前）', (select count(*)::text from public.checks where store_id = (select store_id from a1) and status = 'open')
union all select '9 NOX-VERIFY-A の監査の行（全部）・いちばん新しい時刻', (select count(*)::text || '・' || coalesce(max(at)::text, 'なし') from public.audit_logs where org_id = (select org_id from a));
