-- 0321_cast_pay_period_lock.sql（案 2・Agoora 12/15「作る」・相談役 12/15 の決め・門 17 と一緒に出す＝当てる順 0317→0318→0319→0320→0321）
-- ★仕上げ（12/15 夕・相談役 12/15 の合図の 2）：(A) 断りの語 2 つ（cast pay finalized／cast pay paid）・内部の関数 cast_pay_lock_of・(イ)＝断る行は旗 reopen_flow を見ない（OFF の店にも鍵・旗が OFF の時の解除のカードは画面の側）。相談役が読んでから当てる合図。
--   紙：docs/tmp/plan_1203/S2/当てる形_確定した月の鍵_案2_1215.md の 7・8・10・11 節。
--   中身：給与を確定・支払い済みにした期の窓に入る日は、キャストの勤怠とシフトを直さない（確定を解除してから）。
--     内部の関数 cast_pay_lock_of を 1 本足し、10 本の頭に断る行を足す（本体はほかを変えない・打刻の修正は断らない＝11 本目）。打刻の修正（裁定315）は今のまま通し、要対応に出勤の有無の前後を足す。
--   断りの語（★(A)・相談役 12/15 の決め・紙 13 節）：確定の月は 'cast pay finalized'・支払い済みの月は 'cast pay paid'（窓が重なる時・何日もを見る時は paid を先＝text の max）。'period finalized' はほかの 8 本の mig が別の字で使う＝分けた。
--     画面の字：「給与を確定した月です。直す時は、給与で確定を解除してください」／「支払い済みの月です。直せるのは打刻の修正だけです」。
--   翻訳元（repo の最後の定義＝0320 まで。当てる前の guard が本番の本体の md5 と照らす）：
--   attendance_set ← 0175_rules_bundle.sql
--   shift_set ← 0296_offwish_reason_199.sql
--   shift_bulk_set ← 0103_shift_constraints_rpc.sql
--   shift_bulk_set_daily ← 0296_offwish_reason_199.sql
--   shift_remove ← 0183_shift_staff_reservation_guest_norm_intent.sql
--   shift_confirm_bulk ← 0183_shift_staff_reservation_guest_norm_intent.sql
--   shift_cast_confirm ← 0102_shift_deep_rpc.sql
--   shift_cast_decline ← 0176_people_line.sql
--   punch_correction_apply ← 0320_open_break.sql
--   shift_auto_apply ← 0160_mine_settings.sql
--   shift_auto_clear ← 0102_shift_deep_rpc.sql
--   二重防御：cast_pay_lock_of は内部ヘルパー（公開 RPC が本人・店を照合した後に呼ぶ）＝guard 不要・4 ロール revoke（CLAUDE.md 二重防御 8）。
--     11 本は create or replace＝ACL はそのまま（下の検証で前と同じかを見る）。
--   前：関数 583（0340 と 0317〜0320 を当てた後）・表 144・ポリシー 162。後：関数 584（+1）・表 144・ポリシー 162。
--   検証クエリ（当てた後・先頭は貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select (select count(*) from pg_proc where pronamespace='public'::regnamespace) f, (select count(*) from pg_tables where schemaname='public') t, (select count(*) from pg_policy) p;   -- 584／144／162
--     select array_to_string(proacl, ',') from pg_proc where pronamespace='public'::regnamespace and proname = 'cast_pay_lock_of';   -- postgres だけ（anon・authenticated・service_role なし）
--     select proname, array_to_string(proacl, ',') from pg_proc where pronamespace='public'::regnamespace and proname in ('attendance_set','shift_set','shift_bulk_set','shift_bulk_set_daily','shift_remove','shift_confirm_bulk','shift_cast_confirm','shift_cast_decline','punch_correction_apply','shift_auto_apply','shift_auto_clear') order by 1;   -- 当てる前と同じ
--     select proname, (prosrc like '%cast_pay_lock_of%') from pg_proc where pronamespace='public'::regnamespace and proname in ('attendance_set','shift_set','shift_bulk_set','shift_bulk_set_daily','shift_remove','shift_confirm_bulk','shift_cast_confirm','shift_cast_decline','punch_correction_apply','shift_auto_apply','shift_auto_clear') order by 1;   -- 11 行とも t
--   当てた後は select prosrc from pg_proc where proname = 'cast_pay_lock_of' で中身を見る（"Success" だけを信用しない）。
begin;
set local lock_timeout = '10s';

do $$
declare v_f int; v_t int; v_p int; v_bad text;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 583 or v_t <> 144 or v_p <> 162 then raise exception '0321: 前提の数と違う（関数 % 表 % ポリシー %）＝0340 と 0317〜0320 の後か数え直してから', v_f, v_t, v_p; end if;
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cast_pay_lock_of') then raise exception '0321: cast_pay_lock_of がもうある'; end if;
  -- 翻訳元の照らし：本番の本体の md5（頭 8 字）が repo の最後の定義と同じか（1 本に 1 行・違えば止まる）
  select string_agg(x.n, ',') into v_bad
    from (values ('attendance_set','031e9e21'),
                 ('shift_set','78695181'),
                 ('shift_bulk_set','d73707fa'),
                 ('shift_bulk_set_daily','19c02821'),
                 ('shift_remove','a25450e7'),
                 ('shift_confirm_bulk','2fb071c0'),
                 ('shift_cast_confirm','e1b6bbed'),
                 ('shift_cast_decline','30321af5'),
                 ('punch_correction_apply','6f541e4a'),
                 ('shift_auto_apply','55cbb0e8'),
                 ('shift_auto_clear','21dac42b')) as x(n, m)
   where (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.n) <> 1
      or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x.n and left(md5(replace(p.prosrc, chr(13), '')), 8) = x.m);
  if v_bad is not null then raise exception '0321: 本番の本体が翻訳元と違う（%）', v_bad; end if;
end $$;

-- ═══ (0) 内部：その店のその日が、確定・支払い済みの給与の期の窓に入るか（期の窓で引く＝punch_correction_apply の 0158 の読みと同じ） ═══
-- ★(A)（相談役 12/15）: 返り＝'paid'／'finalized'／null（窓が重なれば paid を先＝status は text の check で max('finalized','paid')='paid'）
create or replace function public.cast_pay_lock_of(p_store_id uuid, p_date date)
 returns text
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  select case when p_store_id is null or p_date is null then null else (
    select max(pr.status) from public.payroll_runs pr, lateral public.period_bounds(pr.period) pb
     where pr.store_id = p_store_id and pr.status in ('finalized', 'paid')
       and p_date between coalesce(pr.period_start, pb.period_start) and coalesce(pr.period_end, pb.period_end)) end
$function$;
revoke execute on function public.cast_pay_lock_of(uuid, date) from public, anon, authenticated, service_role;

-- ═══ (1) attendance_set（翻訳元 0175_rules_bundle.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.attendance_set(p_cast_id uuid, p_date date, p_status text, p_eta text DEFAULT NULL::text, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_cast record; v_before jsonb; v_id uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_date is null then raise exception 'bad date'; end if;
  if p_status is null or p_status not in ('shukkin','late','off','absent','help','duty_absent') then raise exception 'bad status'; end if;   -- ★17 0175 v2: 'dohan' を撤去（同伴の正本＝伝票 check_nominations.is_dohan・裁定417／PR-1 R-4）・+help（ヘルプ出勤）／duty_absent（従事欠勤）＝日数に数えない（CN-R ⑧）
  if p_eta is not null and p_eta !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad eta'; end if;
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  -- 台帳 #24 確定: staff（黒服）に開放（出勤板の日次操作＝フロア実務。punch_proxy は manager 維持）
  if not (public.auth_role() = 'owner'
          or (public.auth_role() in ('manager','staff') and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_cast.store_id, p_date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  select to_jsonb(a) into v_before from public.attendance a where a.cast_id = p_cast_id and a.date = p_date;
  insert into public.attendance (org_id, store_id, cast_id, date, status, eta, reason, source)
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_date, p_status, p_eta, p_reason, 'staff')
  on conflict (cast_id, date) do update
    set status = excluded.status, eta = excluded.eta, reason = excluded.reason, source = 'staff'
  returning id into v_id;
  perform public.audit_log_write('attendance_set', 'attendance:' || v_id::text, v_before,
    (select to_jsonb(a) from public.attendance a where a.id = v_id), v_cast.store_id);
  return v_id;
end $function$;

-- ═══ (2) shift_set（翻訳元 0296_offwish_reason_199.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_set(p_id uuid, p_cast_id uuid, p_date date, p_start_hm text, p_end_hm text, p_status text, p_override_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_cast record; v_actor uuid; v_id uuid; v_before jsonb;
  v_unavail boolean; v_reason text;  -- ★0125 裁定112 判断F
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_date is null then raise exception 'bad date'; end if;
  if p_start_hm is null or p_start_hm !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  if p_end_hm   is null or p_end_hm   !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  if p_status is null or p_status not in ('planned','proposed','confirmed') then raise exception 'bad status'; end if;
  if p_override_reason is not null and length(p_override_reason) > 200 then raise exception 'bad reason'; end if;  -- ★0125
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_cast.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  -- ★B-5②: 定休日ハード拒否(create/update 共通・ロール照合の後=他店曜日の probing 防止)
  if public.shift_is_closed_day(v_cast.store_id, p_date)
     and not (p_override_reason is not null and btrim(p_override_reason) <> '' and p_date <= public.biz_date_of(v_cast.store_id, now())) then   -- ★0183 ★5（M-14）: 定休日の実出勤（過去日・理由つき）は可
    raise exception 'closed day';
  end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_cast.store_id, p_date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  if p_id is not null then v_pay_lock := (select public.cast_pay_lock_of(s.store_id, s.date) from public.shifts s where s.id = p_id and s.org_id = public.auth_org_id()); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if; end if;   -- 直す前の日も見る（取り下げ＝status の再送もここで断る）
  -- ★0125 裁定112 判断F: 出勤不可はソフト拒否(定休日=ハードとの非対称)。理由付きで押し切り可・理由は不可日のみ保存
  v_unavail := exists (select 1 from public.cast_unavailable_days u
                        where u.cast_id = p_cast_id and u.date = p_date);
  if v_unavail and (p_override_reason is null or btrim(p_override_reason) = '') then
    raise exception 'unavailable';
  end if;
  v_reason := case when v_unavail or public.shift_is_closed_day(v_cast.store_id, p_date)
                       or exists (select 1 from public.shift_wishes w where w.cast_id = p_cast_id and w.date = p_date and w.status = 'pending' and (w.kind = 'off' or w.start_hm is null or w.end_hm is null))   -- ★0296（食い違い 199・12/8 夜の決め）: 休みの希望の日も、画面が求めた理由を残す（断りはしない＝ほかの道は今のまま）
                  then p_override_reason else null end;   -- ★0183 ★5: 定休日の実出勤も理由を残す
  -- ★0103 SD-9: 1日1枠(同一 cast・同一 date)。制約 shifts_cast_date_key が最終防衛
  if exists (select 1 from public.shifts s
              where s.cast_id = p_cast_id and s.date = p_date
                and (p_id is null or s.id <> p_id)) then
    raise exception 'duplicate';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if p_id is null then
    insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, created_by, override_reason)
    values (v_cast.org_id, v_cast.store_id, p_cast_id, p_date, p_start_hm, p_end_hm, p_status, v_actor, v_reason)
    returning id into v_id;
    v_before := null;
  else
    select to_jsonb(s) into v_before from public.shifts s
      where s.id = p_id and s.org_id = public.auth_org_id() and s.cast_id = p_cast_id;
    if v_before is null then raise exception 'not found'; end if;
    update public.shifts
       set date = p_date, start_hm = p_start_hm, end_hm = p_end_hm, status = p_status,
           override_reason = v_reason  -- ★0125: 日付変更で不可でなくなれば null へ
     where id = p_id and org_id = public.auth_org_id();
    v_id := p_id;
  end if;
  perform public.audit_log_write('shift_set', 'shifts:' || v_id::text, v_before,
    (select to_jsonb(s) from public.shifts s where s.id = v_id), v_cast.store_id);
  return v_id;
end
$function$;

-- ═══ (3) shift_bulk_set（翻訳元 0103_shift_constraints_rpc.sql・本体は写し・★0321 の行だけ足した） ═══
create or replace function public.shift_bulk_set(p_cast_id uuid, p_dates date[], p_start_hm text, p_end_hm text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_cast record; v_actor uuid; v_dates date[]; v_d date; v_id uuid;
  v_ins int := 0; v_ids uuid[] := '{}'; v_skip date[] := '{}';
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_dates is null then raise exception 'bad dates'; end if;
  if p_start_hm is null or p_start_hm !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  if p_end_hm   is null or p_end_hm   !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  select array_agg(distinct t.d order by t.d) into v_dates
    from unnest(p_dates) as t(d) where t.d is not null;
  if coalesce(array_length(v_dates,1),0) = 0 then
    return jsonb_build_object('inserted', 0, 'skipped', '[]'::jsonb);   -- ★完全 no-op
  end if;
  if array_length(v_dates,1) > 62 then raise exception 'too many dates'; end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := (select max(public.cast_pay_lock_of(v_cast.store_id, d)) from unnest(v_dates) d); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;   -- 1 日でも入れば全部を断る
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  foreach v_d in array v_dates loop
    -- 定休日・同日既存はスキップ（raise しない＝一括の性質）
    if public.shift_is_closed_day(v_cast.store_id, v_d)
       or exists (select 1 from public.shifts s where s.cast_id = p_cast_id and s.date = v_d) then
      v_skip := v_skip || v_d;
      continue;
    end if;
    insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, source, created_by)
    values (v_cast.org_id, v_cast.store_id, p_cast_id, v_d, p_start_hm, p_end_hm, 'planned', 'manual', v_actor)
    returning id into v_id;
    v_ids := v_ids || v_id;
    v_ins := v_ins + 1;
  end loop;

  perform public.audit_log_write('shift_bulk_set', 'casts:' || p_cast_id::text, null,
    jsonb_build_object('inserted', v_ins, 'shift_ids', to_jsonb(v_ids), 'skipped', to_jsonb(v_skip),
                       'start_hm', p_start_hm, 'end_hm', p_end_hm),
    v_cast.store_id);
  return jsonb_build_object('inserted', v_ins, 'skipped', to_jsonb(v_skip));
end
$function$;

-- ═══ (4) shift_bulk_set_daily（翻訳元 0296_offwish_reason_199.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_bulk_set_daily(p_cast_id uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_cast record; v_actor uuid; v_elem jsonb; v_d date; v_s text; v_e text; v_r text;
  v_id uuid; v_ins int := 0; v_ids uuid[] := '{}';
  v_skip jsonb := '[]'::jsonb; v_seen date[] := '{}';
  v_unavail boolean;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'bad items'; end if;
  if jsonb_array_length(p_items) = 0 then
    return jsonb_build_object('inserted', 0, 'skipped', '[]'::jsonb);  -- ★完全 no-op(bulk_set 同型)
  end if;
  if jsonb_array_length(p_items) > 62 then raise exception 'too many dates'; end if;
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_cast.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := (select max(public.cast_pay_lock_of(v_cast.store_id, (e ->> 'date')::date)) from jsonb_array_elements(p_items) e where jsonb_typeof(e) = 'object' and (e ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$'); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;   -- 1 日でも入れば全部を断る（形の悪い日付は下の検査が 'bad date'）
  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_elem) <> 'object' then raise exception 'bad items'; end if;
    begin
      v_d := (v_elem ->> 'date')::date;
    exception when others then
      raise exception 'bad date';
    end;
    if v_d is null then raise exception 'bad date'; end if;
    if v_d = any (v_seen) then raise exception 'dup date'; end if;  -- 同一 items 内の重複は入力不正
    v_seen := v_seen || v_d;
    v_s := v_elem ->> 'start_hm';
    v_e := v_elem ->> 'end_hm';
    if v_s is null or v_s !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    if v_e is null or v_e !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    v_r := v_elem ->> 'override_reason';
    if v_r is not null and length(v_r) > 200 then raise exception 'bad reason'; end if;

    if public.shift_is_closed_day(v_cast.store_id, v_d) then
      v_skip := v_skip || jsonb_build_object('date', v_d, 'reason', 'closed');
      continue;
    end if;
    if exists (select 1 from public.shifts s where s.cast_id = p_cast_id and s.date = v_d) then
      v_skip := v_skip || jsonb_build_object('date', v_d, 'reason', 'duplicate');
      continue;
    end if;
    v_unavail := exists (select 1 from public.cast_unavailable_days u
                          where u.cast_id = p_cast_id and u.date = v_d);
    if v_unavail and (v_r is null or btrim(v_r) = '') then
      v_skip := v_skip || jsonb_build_object('date', v_d, 'reason', 'unavailable');
      continue;
    end if;
    insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, source, created_by, override_reason)
    values (v_cast.org_id, v_cast.store_id, p_cast_id, v_d, v_s, v_e, 'planned', 'manual', v_actor,
            case when v_unavail or exists (select 1 from public.shift_wishes w where w.cast_id = p_cast_id and w.date = v_d and w.status = 'pending' and (w.kind = 'off' or w.start_hm is null or w.end_hm is null)) then v_r else null end)   -- ★0296（食い違い 199）: 休みの希望の日も理由を残す
    returning id into v_id;
    v_ids := v_ids || v_id;
    v_ins := v_ins + 1;
  end loop;

  perform public.audit_log_write('shift_bulk_set_daily', 'casts:' || p_cast_id::text, null,
    jsonb_build_object('inserted', v_ins, 'shift_ids', to_jsonb(v_ids), 'skipped', v_skip),
    v_cast.store_id);
  return jsonb_build_object('inserted', v_ins, 'skipped', v_skip);
end $function$;

-- ═══ (5) shift_remove（翻訳元 0183_shift_staff_reservation_guest_norm_intent.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_remove(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_s record; v_before jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_id is null then raise exception 'bad id'; end if;
  select * into v_s from public.shifts where id = p_id;
  if v_s.id is null or v_s.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_s.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_s.store_id, v_s.date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  if v_s.status = 'confirmed'
     and exists (select 1 from public.attendance a where a.cast_id = v_s.cast_id and a.date = v_s.date) then
    raise exception 'has attendance';
  end if;
  select to_jsonb(s) into v_before from public.shifts s where s.id = p_id;
  -- wish 復元は delete の前（shift_auto_clear と同型）
  update public.shift_wishes w
     set status = 'pending', decided_by = null, decided_at = null
   where w.id = v_s.wish_id and v_s.wish_id is not null and w.org_id = public.auth_org_id();
  delete from public.shifts where id = p_id and org_id = public.auth_org_id();
  perform public.audit_log_write('shift_remove', 'shifts:' || p_id::text, v_before, null, v_s.store_id);
  return p_id;
end
$function$;

-- ═══ (6) shift_confirm_bulk（翻訳元 0183_shift_staff_reservation_guest_norm_intent.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_confirm_bulk(p_shift_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_ids uuid[]; v_bad int; v_cnt int; v_store uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_shift_ids is null or coalesce(array_length(p_shift_ids,1),0) = 0 then
    raise exception 'bad ids';
  end if;
  select array_agg(distinct x) into v_ids from unnest(p_shift_ids) as x;  -- 重複除去
  if array_length(v_ids,1) > 62 then raise exception 'too many'; end if;
  select count(*) into v_bad
    from unnest(v_ids) as t(id)
    left join public.shifts s on s.id = t.id
   where s.id is null
      or s.org_id <> public.auth_org_id()
      or s.status not in ('planned','proposed')
      or not (public.auth_role() = 'owner'
              or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and s.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */);
  if v_bad > 0 then raise exception 'bad rows: %', v_bad; end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := (select max(public.cast_pay_lock_of(s.store_id, s.date)) from public.shifts s where s.id = any(v_ids)); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  select s.store_id into v_store from public.shifts s where s.id = v_ids[1];
  update public.shifts
     set status = 'confirmed'
   where id = any(v_ids) and org_id = public.auth_org_id()
     and status in ('planned','proposed');
  get diagnostics v_cnt = row_count;
  if v_cnt <> array_length(v_ids,1) then raise exception 'concurrent change'; end if;
  perform public.audit_log_write('shift_confirm_bulk', 'shifts:bulk', null,
    jsonb_build_object('ids', to_jsonb(v_ids), 'count', v_cnt), v_store);
  return v_cnt;
end
$function$;

-- ═══ (7) shift_cast_confirm（翻訳元 0102_shift_deep_rpc.sql・本体は写し・★0321 の行だけ足した） ═══
create or replace function public.shift_cast_confirm(p_shift_id uuid) returns uuid
language plpgsql security definer set search_path = public
as $fn$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_row record;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if public.auth_cast_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  select * into v_row from public.shifts where id = p_shift_id;
  if v_row.id is null or v_row.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if v_row.cast_id <> public.auth_cast_id() then raise exception 'forbidden'; end if;
  if v_row.status <> 'proposed' then raise exception 'bad status'; end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_row.store_id, v_row.date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  update public.shifts set status = 'confirmed'
   where id = p_shift_id and org_id = public.auth_org_id();
  perform public.audit_log_write('shift_cast_confirm', 'shifts:' || p_shift_id::text,
    to_jsonb(v_row),
    (select to_jsonb(s) from public.shifts s where s.id = p_shift_id),
    v_row.store_id);
  return p_shift_id;
end
$fn$;

-- ═══ (8) shift_cast_decline（翻訳元 0176_people_line.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_cast_decline(p_shift_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★5 0176（SH-UI-b 0176 行き (c)・裁定406「辞退で戻る」）: 本人（cast）が送り返し（proposed）を辞退＝planned に戻し declined_at／decline_reason を残す（承認リストに戻る）。shift_cast_confirm（proposed→confirmed）と対。audit
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_cast uuid := public.auth_cast_id();
  v_s record;
begin
  if public.auth_org_id() is null or v_cast is null then raise exception 'forbidden'; end if;
  if p_reason is not null and length(p_reason) > 200 then raise exception 'bad reason'; end if;
  select * into v_s from public.shifts where id = p_shift_id for update;
  if v_s.id is null or v_s.cast_id <> v_cast then raise exception 'forbidden'; end if;
  if v_s.status <> 'proposed' then raise exception 'not proposed'; end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_s.store_id, v_s.date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  update public.shifts set status = 'planned', declined_at = now(), decline_reason = nullif(trim(coalesce(p_reason, '')), ''), updated_at = now() where id = p_shift_id;
  perform public.audit_log_write('shift_cast_decline', 'shifts:' || p_shift_id::text, jsonb_build_object('status', 'proposed'), jsonb_build_object('status', 'planned', 'reason', p_reason), v_s.store_id);
end $function$;

-- ═══ (9) punch_correction_apply（翻訳元 0320_open_break.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.punch_correction_apply(p_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r        public.punch_corrections%rowtype;
  v_before jsonb;
  v_after  jsonb;
  v_pid    uuid;
  v_run    record;   -- ★2 0158（裁定315）: その営業日を含む確定済み／支払済みの run
  v_att_before boolean;   -- ★0321（案 2・決め 5）: その営業日に出勤の打刻があるか（直す前／後）＝要対応に出勤日数の差の目安
  v_att_after  boolean;
begin
  select * into r from public.punch_corrections where id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  if r.decision <> 'approved' then raise exception 'not approved'; end if;
  -- ★0320（門 17・問い 7＝キャストの直しも同じ形・問い 9＝申請の時は断らない＝承認の時に断る）: 当てた後が退勤（kind 'out' で時刻あり）で、
  --   その人のその営業日に終わっていない休憩があれば断る。店の直接の入力（request → apply）と承認（decide → apply）の両方がここを通る（どちらも 1 トランザクション＝断ると行も承認も残らない）。
  if r.kind = 'out' and r.after_at is not null
     and exists (select 1 from public.punch_breaks b where b.cast_id = r.cast_id and b.biz_date = r.biz_date and b.ended_at is null) then
    raise exception 'open break';
  end if;
  v_att_before := exists (select 1 from public.punches p where p.cast_id = r.cast_id and p.type = 'in' and public.biz_date_of(p.store_id, p.punched_at) = r.biz_date);   -- ★0321
  if r.punch_id is not null then
    select to_jsonb(p) into v_before from public.punches p where p.id = r.punch_id;
    if v_before is null then raise exception 'punch not found'; end if;
    if r.after_at is null then
      delete from public.punches where id = r.punch_id;                                                -- ★2: 削除（FK on delete set null → punch_corrections.punch_id は null・before_at で追跡）
      v_after := null;
    else
      update public.punches set punched_at = r.after_at, note = 'punch_correction:' || r.id::text
       where id = r.punch_id;                                                                          -- ★2: 元行を update（punches が唯一の読み口＝294-1）
      select to_jsonb(p) into v_after from public.punches p where p.id = r.punch_id;
    end if;
    v_pid := r.punch_id;
  else
    insert into public.punches (org_id, store_id, cast_id, punched_at, type, source, note)
    values (r.org_id, r.store_id, r.cast_id, r.after_at, r.kind, 'manager', 'punch_correction:' || r.id::text)   -- ★2: 新規＝insert（source CHECK 3 値は不変・要裁定(4)）
    returning id into v_pid;
    select to_jsonb(p) into v_after from public.punches p where p.id = v_pid;
    update public.punch_corrections set punch_id = v_pid where id = r.id;                                -- ★2: 確定後は insert した行を指す
  end if;
  v_att_after := exists (select 1 from public.punches p where p.cast_id = r.cast_id and p.type = 'in' and public.biz_date_of(p.store_id, p.punched_at) = r.biz_date);   -- ★0321
  -- ★2 0158（裁定315）: 確定後の打刻修正＝凍結給与は変えず、給与画面の要対応に積む（run が finalized／paid のときだけ）
  for v_run in
    select pr.id from public.payroll_runs pr, lateral public.period_bounds(pr.period) pb
     where pr.store_id = r.store_id and pr.status in ('finalized','paid')
       and r.biz_date between coalesce(pr.period_start, pb.period_start) and coalesce(pr.period_end, pb.period_end)
  loop
    insert into public.payroll_attentions (org_id, store_id, cast_id, run_id, kind, detail)
    values (r.org_id, r.store_id, r.cast_id, v_run.id, 'post_finalize_punch',
            jsonb_build_object('before', v_before->>'punched_at', 'after', v_after->>'punched_at', 'punch_id', v_pid,
                               'correction_id', r.id, 'biz_date', r.biz_date, 'punch_kind', r.kind,
                               'attend_before', v_att_before, 'attend_after', v_att_after));   -- ★0321: 日数の差の目安＝after−before（打刻の出勤の有無だけ・記録と当欠は読まない）
  end loop;
  perform public.audit_log_write('punch_correction_apply', 'punches:' || v_pid::text,
    v_before, v_after, r.store_id, coalesce(p_reason, r.reason));                                     -- ★2: staff_shift_cancel と同じ 6 引数形
  return v_pid;
end $function$
;

-- ═══ (10) shift_auto_apply（翻訳元 0160_mine_settings.sql・本体は写し・★0321 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_auto_apply(p_period_id uuid, p_wish_ids uuid[])
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_period record; v_actor uuid; v_ids uuid[]; v_wid uuid; v_wish record; v_cast record;
  v_cnt int := 0;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  select * into v_period from public.shift_periods where id = p_period_id;
  if v_period.id is null or v_period.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_period.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_period.status = 'published' then raise exception 'period published'; end if;
  if p_wish_ids is null then raise exception 'bad ids'; end if;
  if coalesce(array_length(p_wish_ids,1),0) = 0 then return 0; end if;  -- ★完全 no-op
  select array_agg(distinct x) into v_ids from unnest(p_wish_ids) as x;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := greatest((select max(public.cast_pay_lock_of(s.store_id, s.date)) from public.shifts s where s.period_id = p_period_id and s.source = 'auto' and s.status = 'planned' and s.org_id = public.auth_org_id()),
                         (select max(public.cast_pay_lock_of(w.store_id, w.date)) from public.shift_wishes w where w.id = any(v_ids) and w.org_id = public.auth_org_id()));   -- 消す行と入れる日の両方（greatest は null を飛ばす）
  if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;   -- 消す行と入れる日の両方
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  -- ① 入替: 旧 auto（planned のみ）を削除し wish を pending へ戻す
  update public.shift_wishes w
     set status = 'pending', decided_by = null, decided_at = null
   where w.id in (select s.wish_id from public.shifts s
                   where s.period_id = p_period_id and s.source = 'auto'
                     and s.status = 'planned' and s.wish_id is not null
                     and s.org_id = public.auth_org_id());
  delete from public.shifts
   where period_id = p_period_id and source = 'auto' and status = 'planned'
     and org_id = public.auth_org_id();

  -- ② 各 wish を検証→accept→insert
  foreach v_wid in array v_ids loop
    select * into v_wish from public.shift_wishes where id = v_wid;
    if v_wish.id is null or v_wish.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
    if v_wish.store_id <> v_period.store_id then raise exception 'store mismatch: %', v_wid; end if;
    if v_wish.status <> 'pending' then raise exception 'already decided: %', v_wid; end if;
    if v_wish.kind = 'off' then raise exception 'off wish: %', v_wid; end if;   -- ★4 0160（326-7）: 休み希望は候補にならない
    if v_wish.date < v_period.start_date or v_wish.date > v_period.end_date then
      raise exception 'out of period: %', v_wid;
    end if;
    if public.shift_is_closed_day(v_wish.store_id, v_wish.date) then
      raise exception 'closed day: %', v_wid;
    end if;
    select * into v_cast from public.casts where id = v_wish.cast_id;
    if v_cast.id is null or not v_cast.is_active then raise exception 'inactive cast: %', v_wid; end if;
    -- ★0103 SD-9: 手動行・他 period 行との同日重複は全体を落とす（原子）
    if exists (select 1 from public.shifts s
                where s.cast_id = v_wish.cast_id and s.date = v_wish.date) then
      raise exception 'duplicate: %', v_wid;
    end if;
    update public.shift_wishes
       set status = 'accepted', decided_by = v_actor, decided_at = now()
     where id = v_wid;
    insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm,
                               status, source, period_id, wish_id, created_by)
    values (v_wish.org_id, v_wish.store_id, v_wish.cast_id, v_wish.date,
            v_wish.start_hm, v_wish.end_hm, 'planned', 'auto', p_period_id, v_wid, v_actor);
    v_cnt := v_cnt + 1;
  end loop;

  perform public.audit_log_write('shift_auto_apply', 'shift_periods:' || p_period_id::text, null,
    jsonb_build_object('inserted', v_cnt, 'wish_ids', to_jsonb(v_ids)), v_period.store_id);
  return v_cnt;
end
$function$;

-- ═══ (11) shift_auto_clear（翻訳元 0102_shift_deep_rpc.sql・本体は写し・★0321 の行だけ足した） ═══
create or replace function public.shift_auto_clear(p_period_id uuid) returns integer
language plpgsql security definer set search_path = public
as $fn$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_period record; v_cnt int;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  select * into v_period from public.shift_periods where id = p_period_id;
  if v_period.id is null or v_period.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_period.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := (select max(public.cast_pay_lock_of(s.store_id, s.date)) from public.shifts s where s.period_id = p_period_id and s.source = 'auto' and s.status = 'planned' and s.org_id = public.auth_org_id()); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  update public.shift_wishes w
     set status = 'pending', decided_by = null, decided_at = null
   where w.id in (select s.wish_id from public.shifts s
                   where s.period_id = p_period_id and s.source = 'auto'
                     and s.status = 'planned' and s.wish_id is not null
                     and s.org_id = public.auth_org_id());
  delete from public.shifts
   where period_id = p_period_id and source = 'auto' and status = 'planned'
     and org_id = public.auth_org_id();
  get diagnostics v_cnt = row_count;
  perform public.audit_log_write('shift_auto_clear', 'shift_periods:' || p_period_id::text, null,
    jsonb_build_object('deleted', v_cnt), v_period.store_id);
  return v_cnt;
end
$fn$;

commit;
