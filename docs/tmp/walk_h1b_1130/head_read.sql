-- head_read.sql（補助 walkh1b・2026-11-30 昼）束 H-1b の「本番の画面」の写しの台本（walk_h1b.mts）の、頭の読み。
--   SELECT だけ（書く文なし）。台本を流す前に、開発の CC が 1 回流して、場面が撮れる形かを先に見る（台本も同じ読みを頭でする）。
--   ★補助は流していない（DB に繋がない決まり）＝書いただけ。構文も流して確かめていない（1 行が落ちたら、その行を外して流し直す）。
--   出る名前は検査用の会社・店（NOX-VERIFY…）と検査用の人のメール（example.com）と検査の相談の名前（【検査】NOX 相談役…）だけ。本物の会社・人の名前は出さない。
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
union all select '0 関数／表／ポリシー（0261・0262 の後＝533／134／152 のまま）',
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) || '／' || (select count(*) from pg_tables where schemaname = 'public') || '／' || (select count(*) from pg_policy)
union all select '0 今日の営業日（店 A1）・JST の今日・切替時刻', (select biz::text || '・' || today::text || '・' || cut from cal)
union all select '0 A1 設定の md5（控え 0d8804a82a7eafaf39e59b2395030e66）', coalesce((select md5(sj::text) from a1), '店が無い')
union all select '0 A1 伝票｜キャスト｜打刻｜シフト｜領収書（控え 13｜2｜218｜1｜0）',
  (select count(*) from public.checks where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.casts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.punches where store_id = (select store_id from a1)) || '｜' || (select count(*) from public.shifts where store_id = (select store_id from a1)) || '｜' ||
  (select count(*) from public.receipt_issues where store_id = (select store_id from a1))
union all select '0 名前「写し1130H」の残り（キャスト｜席｜ユーザー｜予約｜シフトの型｜料金の行）＝全部 0 のはず',
  (select count(*) from public.casts where name like '写し1130H%') || '｜' || (select count(*) from public.seats where name like '写し1130H%') || '｜' || (select count(*) from public.users where name like '写し1130H%') || '｜' ||
  (select count(*) from public.reservations where guest_name like '写し1130H%') || '｜' || (select count(*) from public.staff_shift_patterns where name like '写し1130H%') || '｜' || (select count(*) from public.pricing_rules where name like '写し1130H%')
union all select '★今日の営業日の日報（無い／締め済み／解除中）',
  coalesce((select case when d.reopened_at is not null and d.reclosed_at is null then '解除中' else '締め済み' end from public.daily_reports d, cal where d.store_id = (select store_id from a1) and d.biz_date = cal.biz), '無い')
union all select '★旗 reopen_flow（店の行｜会社の行）＝154・155 が飛ぶのは「締め済み」かつ効く値が ON の時だけ',
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id = (select store_id from a1) and f.key = 'reopen_flow' limit 1), '無い') || '｜' ||
  coalesce((select f.enabled::text from public.feature_flags f where f.org_id = (select org_id from a) and f.store_id is null and f.key = 'reopen_flow' limit 1), '無い')
union all select '★check_move_seat の本文に assert_day_open（154）',
  coalesce((select bool_or(prosrc like '%assert_day_open%')::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_move_seat'), '関数が無い')
union all select '1 A1 の time_mode｜use_vip｜punch_mode｜ranking｜ranking_show_others（場面が一時に変える列と鍵）',
  (select s.time_mode || '｜' || s.use_vip::text from public.stores s where s.id = (select store_id from a1)) || '｜' || coalesce((select sj ->> 'punch_mode' from a1), '（鍵なし＝打刻する店）') || '｜' ||
  coalesce((select sj ->> 'ranking' from a1), '（鍵なし）') || '｜' || coalesce((select sj ->> 'ranking_show_others' from a1), '（鍵なし）')
union all select '2 ops 検査の相談の行（番号の頭 1d09f62e・20196e3f・372156ee）＝3 行のはず（読むだけ）',
  (select count(*)::text || ' 行（' || coalesce(string_agg(left(l.id::text, 8) || ' ' || l.name, '・' order by l.created_at), '') || '）' from public.lp_inquiries l where left(l.id::text, 8) in ('1d09f62e', '20196e3f', '372156ee'))
union all select '3 259 A1 のキャスト（在籍｜退店）',
  (select count(*) filter (where is_active) || '｜' || count(*) filter (where not is_active) from public.casts where store_id = (select store_id from a1))
union all select '4 144 A1 の有効な VIP 席｜service_rate｜service_rate_by_seat',
  (select count(*)::text from public.seats where store_id = (select store_id from a1) and kind = 'VIP' and is_active) || '｜' || (select s.service_rate::text || '｜' || coalesce(s.service_rate_by_seat::text, 'null') from public.stores s where s.id = (select store_id from a1))
union all select '5 323 A1 の同伴の本指名自動付与（列｜設定の鍵）・これからの予約済みの同伴',
  coalesce((select to_jsonb(s) ->> 'dohan_auto_hon' from public.stores s where s.id = (select store_id from a1)), '（列なし）') || '｜' || coalesce((select sj ->> 'dohan_auto_hon' from a1), '（鍵なし）') || '・' ||
  (select count(*)::text from public.reservations r where r.store_id = (select store_id from a1) and r.status = 'booked' and r.nom_type = 'dohan' and r.reserved_at >= now())
union all select '6 324 A1 の体入の時給｜バック｜日数（店の既定）',
  coalesce((select sj ->> 'trial_wage' from a1), '未設定') || '｜' || coalesce((select sj ->> 'trial_back' from a1), '既定') || '｜' || coalesce((select sj ->> 'trial_guarantee_days' from a1), '既定')
union all select '7 137 A1 の未回収の前借り（件｜残りの合計｜うち年を越した件）',
  (select count(*) || '｜' || coalesce(sum(amount - deducted_amount), 0) || '｜' || count(*) filter (where extract(year from advanced_on) < extract(year from (select biz from cal))) from public.advances where store_id = (select store_id from a1) and status = 'open')
union all select '8 279 A1 の在籍キャスト（「N 人中」の N の見込み）', (select count(*)::text from public.casts where store_id = (select store_id from a1) and is_active)
union all select '9 273 スタッフ nox-verify-staff-a1 の所属（在籍・店 A1）｜契約（種類・時給）',
  coalesce((select left(mid::text, 8) from staff), '★居ない') || '｜' || coalesce((select c.contract_kind || '・' || c.hourly from public.staff_contracts c where c.membership_id = (select mid from staff)), '契約なし')
union all select '9 273 今月のその人の打刻の日｜確定シフトの日｜区分の日（空いた日が 1 つ以上要る）',
  (select count(distinct biz_date)::text from public.staff_punches, cal where membership_id = (select mid from staff) and biz_date between date_trunc('month', cal.biz)::date and cal.biz) || '｜' ||
  (select count(distinct biz_date)::text from public.staff_shifts, cal where staff_id = (select mid from staff) and status = 'confirmed' and biz_date between date_trunc('month', cal.biz)::date and cal.biz) || '｜' ||
  (select count(distinct biz_date)::text from public.staff_attendance_days, cal where membership_id = (select mid from staff) and biz_date between date_trunc('month', cal.biz)::date and cal.biz)
union all select '10 109 A1 の解除済みのスタッフ・店長の所属（材料の前から在る数）',
  (select count(*)::text from public.memberships where store_id = (select store_id from a1) and role in ('staff', 'manager') and not is_active)
union all select '11 154 A1 に、VIP 席に当たる有効な料金の行（材料のほか・在れば 154 は飛ぶ）',
  (select count(*)::text from public.pricing_rules where store_id = (select store_id from a1) and is_active and category_id is null and rank_id is null and not (coalesce(name, '') like '写し1130H%')
     and ((fee_kind in ('set', 'vip_charge') and (seat_kind is null or seat_kind = 'VIP')) or (fee_kind = 'extension' and seat_kind = 'VIP')))
union all select '11 154 今日の営業日の頭から 102 分たっているか', (select ((now() - interval '102 minutes') >= ((cal.biz::timestamp + (cal.cut || ':00')::interval) at time zone 'Asia/Tokyo'))::text from cal)
union all select '12 A1 の開いている伝票（材料の前）', (select count(*)::text from public.checks where store_id = (select store_id from a1) and status = 'open')
union all select '13 NOX-VERIFY-A の監査の行（全部）・いちばん新しい時刻', (select count(*)::text || '・' || coalesce(max(at)::text, 'なし') from public.audit_logs where org_id = (select org_id from a));
