-- 0367_staff_phone_punch_draft（スマホだけの店：スタッフと店長のスマホの打刻と、店の端末の打刻の断り・12/25・開発の CC・番号は仮・当てない＝合図は相談役・試走もしない）
--   翻訳元：staff_punch（0214）・punch_self_impl（0272）・break_self（0214）。
--   訳：Agoora の決め（12/25 15:26＝案「う」）。打刻が「本人のスマホだけ」の店では、スタッフと店長も自分のスマホで打刻し、店の端末から打刻を全部なくす。
--   「本人のスマホだけ」の店＝打刻する店 ∧ 本人のスマホ ON ∧ 打刻端末 OFF（今の stores.punch_methods のまま・新しい鍵は作らない）。
--   足す所：
--     1. staff_punches の source に 'self'（今は kiosk・manual）と、判定の結果の列 14 本（punches と同じ名前と意味・生の座標は残さない）
--     2. punch_self_only_of（内部だけ）＝上の決まりを 1 か所で見る
--     3. staff_punch_self_impl・staff_break_self_impl（service_role だけ＝道 /api/punch/staff が本人を確かめてから呼ぶ）
--     4. kiosk_punch・staff_punch・kiosk_break に 1 行ずつ＝この店の時だけ 'punch self only' で断る
--     5. set_store_profile に文を 1 つ＝「本人のスマホだけ」と判定方法「店の端末のみ」の組になる保存を 'punch method first' で断る（12/25 15:40 の決め）
--   変えない所：キャストのスマホの打刻（punch_self・punch_self_impl・break_self）・assert_on_duty・on_duty_of（スタッフの最後の打刻を見る＝出どころを見ない）・勤怠と給与の式・set_store_profile の白名単とほかの検査・表の RLS と grant・今ある行。
--   送り：スタッフと店長には送りが無い（今の端末の打刻と同じ）。
--   予定外：スタッフシフトを公開していない店は判定しない（しないと、禁止の店でスタッフが 1 人も出勤できない）。公開している店は、関数が自分で確定シフトを見る。
--   数：関数 +3（今日の本番 591 → 594。ほかの mig と重なる時は当てる日の数で読み替える）・表 146・ポリシー 164 のまま。
-- 検証クエリ（読むだけ）：S2/検証_0367_staff_phone_punch_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0367_staff_phone_punch_draft_役.sql
begin;
set local lock_timeout = '10s';

do $pre$ declare r record; begin
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('punch_self_only_of', 'staff_punch_self_impl', 'staff_break_self_impl')) then raise exception '0367: 同じ名の関数がもう在る'; end if;
  -- 土台＝repo の一番新しい mig の本文（f0 の後に本番の値と照らす）
  for r in select * from (values ('kiosk_punch', 'b439f2cdc0b63b9446d6c59589d1d398'), ('staff_punch', '8ef0d7e019c5720853826a885e956c28'), ('kiosk_break', '902a1832590864fcf741a38445cc5716'), ('set_store_profile', '1299f82f6bf099f6ed8721b83363d7bf')) v(n, h) loop
    if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) <> 1
       or (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) is distinct from r.h then raise exception '0367: % の中身が土台と違う', r.n; end if;
  end loop;
  if (select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'public.staff_punches'::regclass and conname = 'staff_punches_source_check') is distinct from 'CHECK ((source = ANY (ARRAY[''kiosk''::text, ''manual''::text])))' then raise exception '0367: staff_punches の source の決まりが土台と違う'; end if;
end $pre$;

-- ── 1. 表（足すだけ。今ある行は変えない） ──
alter table public.staff_punches drop constraint staff_punches_source_check;
alter table public.staff_punches add constraint staff_punches_source_check check (source in ('kiosk', 'manual', 'self'));
alter table public.staff_punches
  add column ip text,
  add column within_geofence boolean,
  add column geo_override boolean not null default false,
  add column note text,
  add column within_schedule boolean,
  add column geo_distance_m integer,
  add column geo_gps_ok boolean,
  add column geo_ip_ok boolean,
  add column geo_reason text,
  add column geo_store_lat double precision,
  add column geo_store_lng double precision,
  add column geo_radius_m integer,
  add column geo_mode text,
  add column geo_accuracy_m integer;

-- ── 2. 「本人のスマホだけ」の店か（内部専用＝4 ロール revoke。店が無い時は false＝今のまま） ──
create function public.punch_self_only_of(p_store_id uuid)
returns boolean language sql stable security definer set search_path = public
as $function$
  select coalesce((select coalesce(s.settings_json->>'punch_mode', 'punch') <> 'store'
                      and coalesce((s.punch_methods->>'self')::boolean, true)
                      and not coalesce((s.punch_methods->>'kiosk')::boolean, true)
                     from public.stores s where s.id = p_store_id), false)
$function$;
revoke execute on function public.punch_self_only_of(uuid) from public, anon, authenticated, service_role;

-- ── 3. スタッフと店長のスマホの出勤・退勤（道だけが呼ぶ） ──
create function public.staff_punch_self_impl(p_actor uuid, p_type text, p_geo jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $function$
-- p_actor＝道が確かめた本人の auth.uid。p_geo＝道の判定（punch_self_impl と同じ形）＋ on_kiosk（店の端末に PIN で入った本人の画面か＝道が cookie で見る）。
--   店の範囲と Wi-Fi の一致は、punch_self_impl と同じく店の値で計算し直す（道の申告に頼らない）。
declare
  v_mem record; v_st record; v_id uuid; v_bd date; v_last text; v_at timestamptz := now();
  v_pend    boolean := coalesce((p_geo->>'accuracy_pending')::boolean, false);
  v_located boolean := coalesce((p_geo->>'located')::boolean, false);
  v_gpsok   boolean := coalesce((p_geo->>'gps_ok')::boolean, false);
  v_ip      text := nullif(p_geo->>'ip', '');
  v_reason  text := btrim(coalesce(p_geo->>'override_reason', ''));
  v_geo_set boolean; v_ip_set boolean; v_eval boolean; v_within boolean; v_ipok boolean; v_mode text; v_code text; v_over boolean := false;
  v_shift_on boolean; v_sched boolean;
begin
  if p_actor is null or p_geo is null or jsonb_typeof(p_geo) <> 'object' then raise exception 'bad args'; end if;
  if p_type is null or p_type not in ('in', 'out') then raise exception 'bad type'; end if;
  if (p_geo->>'on_kiosk')::boolean is distinct from false then raise exception 'on kiosk'; end if;   -- 渡し忘れも断る
  select m.id, m.store_id, m.role, u.id as user_id, s.org_id into v_mem
    from public.users u join public.memberships m on m.user_id = u.id and m.is_active join public.stores s on s.id = m.store_id
   where u.auth_user_id = p_actor and u.is_active and m.role in ('manager', 'staff') limit 1;
  if v_mem.id is null then raise exception 'forbidden'; end if;
  if not public.punch_self_only_of(v_mem.store_id) then raise exception 'self disabled'; end if;   -- 今の形の店（店の端末で打刻）は受けない
  select s.punch_enforce, s.punch_require_shift, s.punch_restrict_mode, s.punch_lat, s.punch_lng, s.punch_radius_m, s.punch_allow_ip, s.manager_punch_enabled
    into v_st from public.stores s where s.id = v_mem.store_id;
  if v_mem.role = 'manager' and not coalesce(v_st.manager_punch_enabled, true) then raise exception 'manager punch off'; end if;   -- 店長の打刻 OFF（staff_punch と同じ）

  -- 位置と Wi-Fi（punch_self_impl＝0272 と同じ決まり）
  v_mode := coalesce(v_st.punch_restrict_mode, 'gps');
  if v_mode = 'tablet' then raise exception 'terminal_only'; end if;
  v_geo_set := v_st.punch_lat is not null and v_st.punch_lng is not null and coalesce(v_st.punch_radius_m, 0) > 0;
  v_ip_set := coalesce(cardinality(v_st.punch_allow_ip), 0) > 0;
  v_ipok := v_ip is not null and v_ip = any(coalesce(v_st.punch_allow_ip, '{}'::text[]));
  v_eval := case v_mode when 'gps' then v_geo_set when 'ip' then v_ip_set when 'both' then v_geo_set and v_ip_set when 'either' then v_geo_set or v_ip_set else false end;
  v_within := case v_mode when 'gps' then v_gpsok when 'ip' then v_ipok when 'both' then v_gpsok and v_ipok when 'either' then v_gpsok or v_ipok else false end;
  if coalesce(v_st.punch_enforce, false) and v_eval then
    if v_mode = 'gps' then
      if not v_located then v_code := 'geofence_unavailable'; elsif not v_within then v_code := 'geofence_blocked'; end if;
    elsif v_mode = 'ip' then
      if not v_within then v_code := 'geofence_blocked'; end if;
    elsif v_mode = 'both' then
      if not (v_ipok and (v_gpsok or v_pend)) then v_code := 'geofence_blocked'; end if;
    elsif not (v_within or v_pend) then v_code := 'geofence_blocked';
    end if;
    if v_code is not null then
      if v_reason = '' then raise exception '%', v_code; end if;
      v_over := true;
    end if;
  end if;

  -- 同じ人の二重押しを順に並べる（端末の打刻は staff_pin の行で並ぶ。スマホには PIN が無い）
  perform 1 from public.memberships m where m.id = v_mem.id for no key update;
  v_bd := public.biz_date_of(v_mem.store_id, v_at);
  if exists (select 1 from public.staff_attendance_locks l where l.store_id = v_mem.store_id and l.period = to_char(v_bd, 'YYYY-MM')) then raise exception 'confirmed'; end if;

  -- 予定外（出勤だけ）。スタッフシフトを公開していない店は判定しない
  if p_type = 'in' and coalesce(v_st.punch_require_shift, 'off') <> 'off' then
    select coalesce((select f.enabled from public.feature_flags f where f.org_id = v_mem.org_id and f.store_id = v_mem.store_id and f.key = 'staff_shift'),
                    (select f.enabled from public.feature_flags f where f.org_id = v_mem.org_id and f.store_id is null and f.key = 'staff_shift'), false) into v_shift_on;
    if v_shift_on then
      v_sched := exists (select 1 from public.staff_shifts x where x.staff_id = v_mem.id and x.store_id = v_mem.store_id and x.biz_date = v_bd and x.status = 'confirmed');
      if v_st.punch_require_shift = 'block' and not v_sched then raise exception 'no shift'; end if;
    end if;
  end if;

  -- 順序と休憩（staff_punch と同じ＝同じ営業日に出直しもできる）
  select sp.kind into v_last from public.staff_punches sp where sp.membership_id = v_mem.id and sp.biz_date = v_bd order by sp.punched_at desc limit 1;
  if p_type = 'in' and v_last = 'in' then raise exception 'already in'; end if;
  if p_type = 'out' and v_last is distinct from 'in' then raise exception 'not in'; end if;
  if p_type = 'out' and exists (select 1 from public.punch_breaks b where b.membership_id = v_mem.id and b.biz_date = v_bd and b.ended_at is null) then raise exception 'on break'; end if;

  insert into public.staff_punches (membership_id, org_id, store_id, biz_date, kind, punched_at, source, created_by, ip, within_geofence, geo_override, note, within_schedule,
                                    geo_distance_m, geo_gps_ok, geo_ip_ok, geo_reason, geo_store_lat, geo_store_lng, geo_radius_m, geo_mode, geo_accuracy_m)
  values (v_mem.id, v_mem.org_id, v_mem.store_id, v_bd, p_type, v_at, 'self', v_mem.user_id, v_ip, case when v_eval then v_within end, v_over, case when v_over then left(v_reason, 200) end, v_sched,
          round((p_geo->>'distance_m')::numeric)::int, v_gpsok, v_ipok, left(coalesce(nullif(p_geo->>'reason', ''), v_code), 200), v_st.punch_lat, v_st.punch_lng, v_st.punch_radius_m, v_mode, round((p_geo->>'accuracy_m')::numeric)::int)
  returning id into v_id;
  perform public.audit_log_write_service(v_mem.org_id, v_mem.user_id, 'staff_punch_self', 'staff_punches:' || v_id::text, null, (select to_jsonb(p) from public.staff_punches p where p.id = v_id), v_mem.store_id);
  return jsonb_build_object('ok', true, 'punch_id', v_id, 'kind', p_type, 'punched_at', v_at, 'biz_date', v_bd, 'within_geofence', case when v_eval then v_within end, 'override', v_over);
end
$function$;
revoke execute on function public.staff_punch_self_impl(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.staff_punch_self_impl(uuid, text, jsonb) to service_role;

-- ── 4. スタッフと店長のスマホの休憩（道だけが呼ぶ・位置は見ない＝キャストの休憩と同じ） ──
create function public.staff_break_self_impl(p_actor uuid, p_action text, p_on_kiosk boolean)
returns jsonb language plpgsql security definer set search_path = public
as $function$
declare v_mem record; v_bd date; v_row public.punch_breaks; v_before jsonb;
begin
  if p_actor is null then raise exception 'bad args'; end if;
  if p_on_kiosk is distinct from false then raise exception 'on kiosk'; end if;
  select m.id, m.store_id, m.role, u.id as user_id, s.org_id, s.manager_punch_enabled into v_mem
    from public.users u join public.memberships m on m.user_id = u.id and m.is_active join public.stores s on s.id = m.store_id
   where u.auth_user_id = p_actor and u.is_active and m.role in ('manager', 'staff') limit 1;
  if v_mem.id is null then raise exception 'forbidden'; end if;
  if not public.punch_self_only_of(v_mem.store_id) then raise exception 'self disabled'; end if;
  if v_mem.role = 'manager' and not coalesce(v_mem.manager_punch_enabled, true) then raise exception 'manager punch off'; end if;
  perform 1 from public.memberships m where m.id = v_mem.id for no key update;
  if exists (select 1 from public.staff_attendance_locks l where l.store_id = v_mem.store_id and l.period = to_char(public.biz_date_of(v_mem.store_id, now()), 'YYYY-MM')) then raise exception 'confirmed'; end if;
  v_bd := public.break_seq_check(v_mem.store_id, null, v_mem.id, p_action, now());
  if p_action = 'start' then
    insert into public.punch_breaks (org_id, store_id, membership_id, biz_date, started_at, source, created_by)
    values (v_mem.org_id, v_mem.store_id, v_mem.id, v_bd, now(), 'self', v_mem.user_id) returning * into v_row;
  else
    select to_jsonb(b) into v_before from public.punch_breaks b where b.membership_id = v_mem.id and b.ended_at is null and b.biz_date = v_bd for update;
    update public.punch_breaks set ended_at = now(), updated_at = now() where membership_id = v_mem.id and ended_at is null and biz_date = v_bd returning * into v_row;
  end if;
  perform public.audit_log_write_service(v_mem.org_id, v_mem.user_id, 'staff_break_self', 'punch_breaks:' || v_row.id::text, v_before, to_jsonb(v_row), v_mem.store_id);
  return jsonb_build_object('ok', true, 'id', v_row.id, 'action', p_action, 'at', now(), 'biz_date', v_bd);
end
$function$;
revoke execute on function public.staff_break_self_impl(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.staff_break_self_impl(uuid, text, boolean) to service_role;

-- ── 5. 店の端末の打刻の 3 本＝土台に 1 行ずつ足しただけ（署名・grant は変わらない） ──
-- kiosk_punch（0201r_kiosk_cast_pin_lock5.sql）
create or replace function public.kiosk_punch(p_cast_id uuid, p_pin text, p_type text, p_okuri boolean DEFAULT NULL::boolean, p_day_deductions jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_device   public.kiosk_devices;
  v_cast     public.casts;
  v_pin      public.cast_pin;
  v_ip       text;
  v_punch_id uuid;
  v_newfail  integer;
  v_okuri    boolean;  -- ★4 0156（裁定309-9）
  v_lock     interval; -- ★0192 M-46: ロック時間＝店設定 pin_lock_minutes（既定 10 分＝kiosk_login と揃える）
  v_d        record;   -- ★0196（§9-2）: 出勤時の「今日の控除」
  v_biz      date;
  v_default  boolean;
  v_dd       record;
begin
  select k.* into v_device from public.kiosk_devices k
    where k.auth_user_id = auth.uid() and k.is_active /* ★0192 M-47: 用途を見ない（1 台で全タイル） */;
  if not found then raise exception 'forbidden'; end if;
  if p_type is null or p_type not in ('in','out') then raise exception 'bad type'; end if;
  if public.punch_self_only_of(v_device.store_id) then raise exception 'punch self only'; end if;   -- ★0367: 打刻が「本人のスマホだけ」の店は、店の端末の打刻を関数でも断る（ほかの店は今のまま）
  if p_day_deductions is not null and (jsonb_typeof(p_day_deductions) <> 'array' or p_type <> 'in') then raise exception 'bad day deductions'; end if;   -- ★0196（§9-2）: 出勤のときだけ受理
  if p_day_deductions is not null and public.auth_kiosk_operator() is null then raise exception 'forbidden'; end if;   -- ★0198（裁定461）: 今日の控除の選択は店側だけ＝端末では操作担当（staff 以上）が解錠中のときだけ受理（cast の PIN だけなら forbidden）
  v_lock := make_interval(mins => coalesce(nullif(trim(coalesce((select s.settings_json from public.stores s where s.id = v_device.store_id), '{}'::jsonb)->>'pin_lock_minutes'), '')::int, 5)   /* ★0201r（相談役 ② b）: 既定 5 分にそろえる（旧 10） */);   -- ★0192 M-46
  begin
    v_ip := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for';
  exception when others then
    v_ip := null;
  end;

  -- 形式不正 PIN は失敗カウント外（UI は4桁パッド前提・総当たりは4桁一致のみ計上）
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$'   /* ★0191（便 OB-2 ⑤）: PIN 4〜6 桁 */ then
    return jsonb_build_object('ok', false, 'reason', 'bad_pin');
  end if;

  -- 対象 cast は自店 active のみ（他店/他 org は not_found＝存在オラクル封じ）
  select c.* into v_cast from public.casts c
    where c.id = p_cast_id and c.store_id = v_device.store_id and c.is_active;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select p.* into v_pin from public.cast_pin p
    where p.cast_id = p_cast_id
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_pin');
  end if;

  if v_pin.locked_until is not null and v_pin.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked',
                              'locked_until', v_pin.locked_until);
  end if;

  if v_pin.pin_hash <> crypt(p_pin, v_pin.pin_hash) then
    v_newfail := v_pin.fail_count + 1;
    if v_newfail >= 5 then
      update public.cast_pin
         set fail_count = 0, locked_until = now() + v_lock, updated_at = now()
       where cast_id = p_cast_id;
    else
      update public.cast_pin
         set fail_count = v_newfail, updated_at = now()
       where cast_id = p_cast_id;
    end if;
    insert into public.audit_logs
      (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
    values
      (v_device.org_id, v_device.store_id, null, 'kiosk_punch',
       'cast_pin:' || p_cast_id::text, null,
       jsonb_build_object('kiosk_device_id', v_device.id, 'cast_id', p_cast_id,
                          'result', 'wrong_pin', 'fail_count', v_newfail,
                          'locked', v_newfail >= 5),
       v_ip);
    if v_newfail >= 5 then
      return jsonb_build_object('ok', false, 'reason', 'locked',
                                'locked_until', now() + v_lock);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'wrong_pin');
  end if;

  -- PIN 一致: カウンタ復元 → 盲目記録 INSERT（punch_self 逐語型・source='kiosk'）
  update public.cast_pin
     set fail_count = 0, locked_until = null, updated_at = now()
   where cast_id = p_cast_id;

  -- 0109: 打刻端末の最終アクセス（成功経路のみ・引き継ぎv18 §3 のとおり）
  update public.kiosk_devices
     set last_seen_at = now(), last_ip = v_ip
   where id = v_device.id;

  v_okuri := public.okuri_default_of(v_cast.store_id, p_type, p_okuri);  -- ★4 0156
  perform public.punch_seq_check(v_cast.store_id, p_cast_id, p_type, now());   -- ★3 0161（裁定327）: 順序検査（raise＝rpc-err 様式・端末の和文は M1）
  insert into public.punches (org_id, store_id, cast_id, type, lat, lng, ip, source, okuri)  -- ★4 0156: +okuri
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_type, null, null, v_ip, 'kiosk', v_okuri)
  returning id into v_punch_id;

  -- ★0196（M-103・§9-2）: 出勤と同時に「今日の控除」（rows＝[{deduction_id, enabled}]・PIN が本人確認＝操作担当は要らない・既定どおりの行は消す＝cast_day_deductions_set と同じ式）
  if p_day_deductions is not null and p_type = 'in' then
    v_biz := public.biz_date_of(v_cast.store_id, now());
    for v_dd in select * from jsonb_to_recordset(p_day_deductions) as x(deduction_id uuid, enabled boolean) loop
      if v_dd.deduction_id is null or v_dd.enabled is null then raise exception 'bad row'; end if;
      select d.id, d.per, d.day_rule, d.is_active into v_d from public.deductions d where d.id = v_dd.deduction_id and d.store_id = v_cast.store_id;
      if v_d.id is null then raise exception 'bad deduction'; end if;
      if v_d.per <> 'day' or not v_d.is_active then raise exception 'not day rule'; end if;
      v_default := (v_d.day_rule = 'always');
      if v_dd.enabled = v_default then
        delete from public.cast_day_deductions where cast_id = p_cast_id and biz_date = v_biz and deduction_id = v_dd.deduction_id;
      else
        insert into public.cast_day_deductions (org_id, store_id, cast_id, biz_date, deduction_id, enabled, set_by)
        values (v_cast.org_id, v_cast.store_id, p_cast_id, v_biz, v_dd.deduction_id, v_dd.enabled, null)
        on conflict (cast_id, biz_date, deduction_id) do update set enabled = excluded.enabled, set_by = null, set_at = now();
      end if;
    end loop;
  end if;

  insert into public.audit_logs
    (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
  values
    (v_device.org_id, v_device.store_id, null, 'kiosk_punch',
     'punches:' || v_punch_id::text, null,
     jsonb_build_object('kiosk_device_id', v_device.id, 'cast_id', p_cast_id,
                        'type', p_type, 'result', 'ok', 'day_deductions', p_day_deductions),   -- ★0196: 送られた行も台帳に
     v_ip);

  return jsonb_build_object('ok', true, 'punch_id', v_punch_id, 'punched_at', now(),
    'day_applied', case when p_type = 'in' then public.cast_day_applied_of(p_cast_id, public.biz_date_of(v_cast.store_id, now())) else '[]'::jsonb end);   -- ★0198（裁定461 ②）: 店が付けた今日の控除（端末の表示だけ）
end $function$;

-- staff_punch（0214_punch_breaks.sql）
create or replace function public.staff_punch(p_membership_id uuid, p_pin text, p_kind text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
-- ★5 0174（P172 Q-4 の積み残し）: 打刻端末からのスタッフ打刻＝kiosk_punch（cast）と kiosk_login（staff_pin の照合・ロック閾値＝店設定）の合成。
--   順序検査＝当営業日の最後の打刻が in なら out だけ・無いか out なら in だけ（'already in'／'not in'）。source 'kiosk'・created_by null。
declare
  v_device   public.kiosk_devices;
  v_mem      record;
  v_pin      public.staff_pin;
  v_ip       text;
  v_id       uuid;
  v_newfail  integer;
  v_settings jsonb;
  v_max      integer;
  v_lock     interval;
  v_bd       date;
  v_last     text;
begin
  select k.* into v_device from public.kiosk_devices k
    where k.auth_user_id = auth.uid() and k.is_active /* ★0192 M-47: 用途を見ない（1 台で全タイル） */;
  if not found then raise exception 'forbidden'; end if;
  if p_kind is null or p_kind not in ('in','out') then raise exception 'bad kind'; end if;
  if public.punch_self_only_of(v_device.store_id) then raise exception 'punch self only'; end if;   -- ★0367: 打刻が「本人のスマホだけ」の店は、店の端末の打刻を関数でも断る（ほかの店は今のまま）
  select s.settings_json into v_settings from public.stores s where s.id = v_device.store_id;
  v_max  := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'pin_lock_max_fail'), '')::int, 5);
  v_lock := make_interval(mins => coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'pin_lock_minutes'), '')::int, 5)   /* ★0201r（相談役 ② b）: 既定 5 分にそろえる（旧 10） */);   -- ★0192 M-46: 既定 15→10 分（kiosk_login と揃える）
  begin
    v_ip := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for';
  exception when others then
    v_ip := null;
  end;

  -- 形式不正 PIN は失敗カウント外（kiosk_login 逐語）
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$'   /* ★0191（便 OB-2 ⑤）: PIN 4〜6 桁 */ then
    return jsonb_build_object('ok', false, 'reason', 'bad_pin');
  end if;

  -- 対象＝自店 active の manager／staff（他店／他 org は not_found＝存在オラクル封じ）
  select m.id, m.user_id, m.role, u.name as user_name into v_mem
    from public.memberships m join public.users u on u.id = m.user_id
   where m.id = p_membership_id and m.store_id = v_device.store_id and m.is_active
     and u.is_active and (m.role = 'staff' or (m.role = 'manager' and coalesce((select st.manager_punch_enabled from public.stores st where st.id = v_device.store_id), true)));   -- ★0201（裁定474）: 店長の打刻の許可（OFF の店は店長の打刻を受けない）
  if v_mem.id is null then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select p.* into v_pin from public.staff_pin p
    where p.membership_id = p_membership_id
    for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_pin');
  end if;

  if v_pin.locked_until is not null and v_pin.locked_until > now() then
    return jsonb_build_object('ok', false, 'reason', 'locked',
                              'locked_until', v_pin.locked_until);
  end if;

  if v_pin.pin_hash <> crypt(p_pin, v_pin.pin_hash) then
    v_newfail := v_pin.fail_count + 1;
    if v_newfail >= v_max then
      update public.staff_pin
         set fail_count = 0, locked_until = now() + v_lock, updated_at = now()
       where membership_id = p_membership_id;
    else
      update public.staff_pin
         set fail_count = v_newfail, updated_at = now()
       where membership_id = p_membership_id;
    end if;
    insert into public.audit_logs
      (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
    values
      (v_device.org_id, v_device.store_id, null, 'staff_punch',
       'staff_pin:' || p_membership_id::text, null,
       jsonb_build_object('kiosk_device_id', v_device.id, 'membership_id', p_membership_id,
                          'result', 'wrong_pin', 'fail_count', v_newfail,
                          'locked', v_newfail >= v_max),
       v_ip);
    if v_newfail >= v_max then
      return jsonb_build_object('ok', false, 'reason', 'locked',
                                'locked_until', now() + v_lock);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'wrong_pin');
  end if;

  -- PIN 一致: カウンタ復元 → 端末の最終アクセス → 順序検査 → 記録
  update public.staff_pin
     set fail_count = 0, locked_until = null, updated_at = now()
   where membership_id = p_membership_id;
  update public.kiosk_devices
     set last_seen_at = now(), last_ip = v_ip
   where id = v_device.id;

  v_bd := public.biz_date_of(v_device.store_id, now());
  if exists (select 1 from public.staff_attendance_locks l where l.store_id = v_device.store_id and l.period = to_char(v_bd, 'YYYY-MM')) then raise exception 'confirmed'; end if;   -- ★0193: 確定済みの月には打てない（調査 1）
  select sp.kind into v_last from public.staff_punches sp
   where sp.membership_id = p_membership_id and sp.biz_date = v_bd
   order by sp.punched_at desc limit 1;
  if p_kind = 'in' and v_last = 'in' then raise exception 'already in'; end if;
  if p_kind = 'out' and (v_last is null or v_last = 'out') then raise exception 'not in'; end if;
  if p_kind = 'out' and exists (select 1 from public.punch_breaks b where b.membership_id = p_membership_id and b.biz_date = v_bd and b.ended_at is null) then raise exception 'on break'; end if;   -- ★0214（起票158 の 2・版 2）: その営業日の休憩中の退勤は断る（前の営業日の閉じ忘れは見ない）

  insert into public.staff_punches (membership_id, org_id, store_id, biz_date, kind, punched_at, source, created_by)
  values (p_membership_id, v_device.org_id, v_device.store_id, v_bd, p_kind, now(), 'kiosk', null)
  returning id into v_id;

  insert into public.audit_logs
    (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
  values
    (v_device.org_id, v_device.store_id, v_mem.user_id, 'staff_punch',
     'staff_punches:' || v_id::text, null,
     jsonb_build_object('kiosk_device_id', v_device.id, 'membership_id', p_membership_id,
                        'kind', p_kind, 'biz_date', v_bd, 'result', 'ok'),
     v_ip);

  return jsonb_build_object('ok', true, 'punch_id', v_id, 'punched_at', now(), 'biz_date', v_bd,
                            'operator_name', v_mem.user_name, 'kind', p_kind);
end $function$;

-- kiosk_break（0214_punch_breaks.sql）
create or replace function public.kiosk_break(p_cast_id uuid, p_membership_id uuid, p_pin text, p_action text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_device   public.kiosk_devices;
  v_ip       text;
  v_settings jsonb;
  v_max      integer;
  v_lock     interval;
  v_hash     text;
  v_fail     integer;
  v_locked   timestamptz;
  v_newfail  integer;
  v_target   text;
  v_bd       date;
  v_row      public.punch_breaks;
  v_mem      record;
  v_uid      uuid;     -- スタッフ・店長の打刻のときだけ（端末の監査の actor）
begin
  select k.* into v_device from public.kiosk_devices k where k.auth_user_id = auth.uid() and k.is_active;
  if not found then raise exception 'forbidden'; end if;
  if num_nonnulls(p_cast_id, p_membership_id) <> 1 or p_action is null or p_action not in ('start','end') then raise exception 'bad action'; end if;
  if public.punch_self_only_of(v_device.store_id) then raise exception 'punch self only'; end if;   -- ★0367: 打刻が「本人のスマホだけ」の店は、店の端末の打刻を関数でも断る（ほかの店は今のまま）
  select s.settings_json into v_settings from public.stores s where s.id = v_device.store_id;
  v_max  := case when p_cast_id is not null then 5 else coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'pin_lock_max_fail'), '')::int, 5) end;   -- キャストは kiosk_punch と同じ 5 回・スタッフは staff_punch と同じ店設定
  v_lock := make_interval(mins => coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'pin_lock_minutes'), '')::int, 5));
  begin
    v_ip := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for';
  exception when others then
    v_ip := null;
  end;
  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then return jsonb_build_object('ok', false, 'reason', 'bad_pin'); end if;   -- 形式不正は失敗の数に入れない

  if p_cast_id is not null then
    if not exists (select 1 from public.casts c where c.id = p_cast_id and c.store_id = v_device.store_id and c.is_active) then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    select p.pin_hash, p.fail_count, p.locked_until into v_hash, v_fail, v_locked from public.cast_pin p where p.cast_id = p_cast_id for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'no_pin'); end if;
    v_target := 'cast_pin:' || p_cast_id::text;
  else
    select m.id, m.user_id into v_mem
      from public.memberships m join public.users u on u.id = m.user_id
     where m.id = p_membership_id and m.store_id = v_device.store_id and m.is_active
       and u.is_active and (m.role = 'staff' or (m.role = 'manager' and coalesce((select st.manager_punch_enabled from public.stores st where st.id = v_device.store_id), true)));
    if v_mem.id is null then return jsonb_build_object('ok', false, 'reason', 'not_found'); end if;
    v_uid := v_mem.user_id;
    select p.pin_hash, p.fail_count, p.locked_until into v_hash, v_fail, v_locked from public.staff_pin p where p.membership_id = p_membership_id for update;
    if not found then return jsonb_build_object('ok', false, 'reason', 'no_pin'); end if;
    v_target := 'staff_pin:' || p_membership_id::text;
  end if;
  if v_locked is not null and v_locked > now() then return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', v_locked); end if;

  if v_hash <> crypt(p_pin, v_hash) then
    v_newfail := v_fail + 1;
    if p_cast_id is not null then
      update public.cast_pin set fail_count = case when v_newfail >= v_max then 0 else v_newfail end, locked_until = case when v_newfail >= v_max then now() + v_lock else locked_until end, updated_at = now() where cast_id = p_cast_id;
    else
      update public.staff_pin set fail_count = case when v_newfail >= v_max then 0 else v_newfail end, locked_until = case when v_newfail >= v_max then now() + v_lock else locked_until end, updated_at = now() where membership_id = p_membership_id;
    end if;
    insert into public.audit_logs (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
    values (v_device.org_id, v_device.store_id, null, 'kiosk_break', v_target, null,
            jsonb_build_object('kiosk_device_id', v_device.id, 'cast_id', p_cast_id, 'membership_id', p_membership_id, 'result', 'wrong_pin', 'fail_count', v_newfail, 'locked', v_newfail >= v_max), v_ip);
    if v_newfail >= v_max then return jsonb_build_object('ok', false, 'reason', 'locked', 'locked_until', now() + v_lock); end if;
    return jsonb_build_object('ok', false, 'reason', 'wrong_pin');
  end if;

  if p_cast_id is not null then update public.cast_pin set fail_count = 0, locked_until = null, updated_at = now() where cast_id = p_cast_id;
  else update public.staff_pin set fail_count = 0, locked_until = null, updated_at = now() where membership_id = p_membership_id; end if;
  update public.kiosk_devices set last_seen_at = now(), last_ip = v_ip where id = v_device.id;
  if p_membership_id is not null and exists (select 1 from public.staff_attendance_locks l where l.store_id = v_device.store_id and l.period = to_char(public.biz_date_of(v_device.store_id, now()), 'YYYY-MM')) then raise exception 'confirmed'; end if;   -- staff_punch と同じ（確定済みの月には打てない）
  v_bd := public.break_seq_check(v_device.store_id, p_cast_id, p_membership_id, p_action, now());
  if p_action = 'start' then
    insert into public.punch_breaks (org_id, store_id, cast_id, membership_id, biz_date, started_at, source, created_by)
    values (v_device.org_id, v_device.store_id, p_cast_id, p_membership_id, v_bd, now(), 'kiosk', null) returning * into v_row;
  else
    update public.punch_breaks set ended_at = now(), updated_at = now()
     where ended_at is null and biz_date = v_bd and (cast_id = p_cast_id or membership_id = p_membership_id) returning * into v_row;   -- ★版 2: その営業日の休憩
  end if;
  insert into public.audit_logs (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
  values (v_device.org_id, v_device.store_id, v_uid, 'kiosk_break', 'punch_breaks:' || v_row.id::text, null,
          jsonb_build_object('kiosk_device_id', v_device.id, 'cast_id', p_cast_id, 'membership_id', p_membership_id, 'action', p_action, 'biz_date', v_bd, 'result', 'ok'), v_ip);
  return jsonb_build_object('ok', true, 'id', v_row.id, 'action', p_action, 'at', now(), 'biz_date', v_bd);
end $$;

-- ── 6. 店の設定の保存＝土台に文を 1 つ足しただけ（署名・白名単・grant は変わらない） ──
-- set_store_profile（0291_pay_twice_advance_wh_f.sql）
create or replace function public.set_store_profile(p_store_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid := public.auth_org_id();
  v_store    record;
  v_keys     text[] := array['name','short','ext_shimei_enabled','dohan_auto_hon',
                             'store_code','display_name','show_open_status','shift_cast_confirm',   -- ★1 0147: 末尾 '];' → ','（12 キーを続ける）
                             'biz_type','billing_mode','setup_done',                                  -- ★1 0147: 裁定269-1 の 12 キー（enum 2・bool 10）
                             'sys_hourly','sys_backs','sys_sales_rate','sys_points','sys_sales_slide',   -- ★1
                             'sys_point_slide','sys_norms','sys_penalties','sys_bonus',                   -- ★1（0151 ★4: 末尾 '];' → ','）
                             'reward_axis',                                                               -- ★0201o（相談役 Y3a）: 店の報酬の軸
                             'sales_basis','sales_back_default_off',                                    -- ★0201q（相談役 ②）: 売上の基準（請求額／小計）・既定の売上歩合を止める
                             'slide_apply',                                                               -- ★4 0151: 裁定287-4 の 1 キー（0154 ★7: 末尾 '];' → ','）
                             'settlement_presets',                                                        -- ★7 0154: 裁定294-7 の 1 キー（0153 ★5: 末尾 '];' → ','）
                             'customer_purpose','customer_retention_years',                               -- ★5 0153: 裁定305-11／293-4 の 2 キー（0155 ★4: 末尾 '];' → ','）
                             -- ★0201b ★4（2026-11-11 相談役）: ar_enabled を白名単から外す（売掛の書き手は set_store_receivable_policy の 1 本＝列と ar_enabled を同時に書く）
                             'okuri_base_amount',                                                         -- ★4 0158: 裁定317 の 1 キー（整数 0〜99999）（0164 ★2: 末尾 '];' → ','）
                             -- ★0201b ★3（2026-11-10）: tax_inclusive_display を白名単から外す（税込の表示は stores.price_display が正本＝計算と凍結の実体）
                             'invoice_registered_on','pay_day','use_vip','use_counter','payment_methods','punch_methods',   -- ★2 0164: 裁定331 C 5 項目＋334 フロア機能（列側 7 キー）（0172 ★3: 末尾 '];' → ','）
                             'settlement_cycle','mid_pay','shift_auto_confirm_hours',   -- ★3 0172: 裁定349 の 2 キー（精算方式・途中払い）＋裁定380 の自動確定時間（0173 ★7: 末尾 '];' → ','）
                             'join_mode','cast_register_device','pay_fee_rates','trial_guarantee_days','default_plan_id',   -- ★7 0173: 裁定386／389／393／396 の 5 キー（0175 ★3: 末尾 '];' → ','）
                             'sys_wage_cut_rule','bonus_tier_mode','sales_split','pt_rules_default',                         -- ★3 0175: X13-I ②（就業規則に減給の定め）・裁定404（達成ボーナスの段）・409（売上の分け方）・405（店の既定 pt ルール）
                             'punch_enforce','punch_restrict_mode','punch_lat','punch_lng','punch_radius_m',                 -- ★8 0175（398 打刻設定・列側）
                             'punch_require_shift','punch_round_unit','punch_round_mode','punch_round_consent_version',       -- ★8 0175（398）: 同意版は列に書かず punch_round_consents に 1 行（v2: 末尾 '];' → ','）
                             'service_rate_by_seat','pay_discount_rates','sys_drink_count_back','sales_subtotal_mode','sales_subtotal_includes_shimei',   -- ★11 0175 v2（CN-R ②③⑨⑩）
                             'settlement_week_close_dow','settlement_pay_days_after',   -- ★0291（食い違い 134・12/8 の決め「日払いの上限は仕組みごと外す」）: 'daily_pay_cap_tiers' を白名単から外した
                             'sys_staff_discount','staff_discount_cap','sys_cast_register',
                             'kiosk_features','kiosk_idle_sec','kiosk_person_idle_minutes',   -- ★0192 M-49
                             'okuri_flat_tiers',
                             'pay_discount_base',
                             'duty_gate',
                             'kind_back_rate','withholding_default_cast','withholding_default_staff','cash_float_default','settlement_close_day',
                             'punch_mode','register_window_before_min','register_window_after_min',
                             'line_notify',
                             'cast_register_scope',
                             -- ★0201f（裁定483）: マイナンバーの廃棄の候補の年数（整数 1〜20・既定 7）
                             'trial_wage','trial_back','mynumber_retention_years','first_visit_in_sales',
                             'pay_split','first_half_pay_day'];   -- ★0210（起票140・Agoora の決め）: 込みの額を報酬の売上に数えるか（boolean・既定 true）   -- ★0200（裁定473）: 会計できる卓＝all（既定）／own   -- ★0199（裁定459・M-114）: LINE 通知の種類ごとの ON／OFF（object）   -- ★0197（裁定455 の 1・5）: 打刻の 3 択目（'punch'／'store'）と確定シフトの前後の窓（分）   -- ★0191（便 OB-2 ⑤）: 初期設定 v5 の器なし 5 項目   -- ★0190（裁定436）: 打刻ゲート（boolean・既定 true＝false の店はレジの check_* で打刻を見ない）   -- ★0187（便 CASH）: 現金割引の基準（total＝合計から・既定／subtotal＝小計から）   -- ★1 0180（裁定414 追補）: 送り 定額の距離区分（配列・最大 3・{code,name,amount}）                                                                -- ★27 0175 v2 追補 2 同乗 R-7（裁定423 候補）                                     -- ★24／★25 0175 v2 追補 2（裁定421 候補・裁定420）                   -- ★11 0175 v2（CN-R ⑳ 週払い・日払いの上限）
  v_k        text;
  v_before   jsonb := '{}'::jsonb;
  v_after    jsonb := '{}'::jsonb;
  v_name     text;
  v_short    text;
  v_code     text;
  v_disp     text;
  v_ext      boolean;
  v_dohan    boolean;
  v_open     boolean;
  v_confirm  boolean;
  v_settings jsonb;
  v_biz      text;      -- ★2 0147: biz_type（enum text 5 値）
  v_bill     text;      -- ★3 0147: billing_mode（enum text 3 値）
  v_setup_done boolean;   -- ★4 0147: setup_done（show_open_status と同型）
  v_s_hourly boolean;   -- ★4 0147: sys_hourly（show_open_status と同型）
  v_s_backs  boolean;   -- ★4 0147: sys_backs（show_open_status と同型）
  v_s_sales_rate boolean;   -- ★4 0147: sys_sales_rate（show_open_status と同型）
  v_s_points boolean;   -- ★4 0147: sys_points（show_open_status と同型）
  v_s_sales_slide boolean;   -- ★4 0147: sys_sales_slide（show_open_status と同型）
  v_s_point_slide boolean;   -- ★4 0147: sys_point_slide（show_open_status と同型）
  v_reward_axis   text;      -- ★0201o: reward_axis（null＝キーを消す）
  v_sales_basis   text;      -- ★0201q: sales_basis（null＝キーを消す）
  v_sb_off        boolean;   -- ★0201q: sales_back_default_off
  v_s_norms  boolean;   -- ★4 0147: sys_norms（show_open_status と同型）
  v_s_penalties boolean;   -- ★4 0147: sys_penalties（show_open_status と同型）
  v_s_bonus  boolean;   -- ★4 0147: sys_bonus（show_open_status と同型）
  v_slide    text;      -- ★4 0151: slide_apply（enum text 2 値・biz_type と同型）
  v_presets  jsonb;     -- ★7 0154: settlement_presets（配列・最大 10）
  v_pe       jsonb;     -- ★7 0154: settlement_presets の要素
  v_purpose  text;      -- ★5 0153: customer_purpose（display_name と同型・≤200）
  v_years    numeric;   -- ★5 0153: customer_retention_years（整数 1〜10）
  v_ar       boolean;   -- ★4 0155: ar_enabled（show_open_status と同型）
  v_okb      numeric;   -- ★4 0158: okuri_base_amount（整数 0〜99999）
  v_inv_on   date;      -- ★2 0164: invoice_registered_on（'YYYY-MM-DD' か null）
  v_pay_day  numeric;   -- ★2 0164: pay_day（整数 1〜31）
  v_tax_inc  boolean;   -- ★2 0164: tax_inclusive_display
  v_use_vip  boolean;   -- ★2 0164: use_vip
  v_use_ctr  boolean;   -- ★2 0164: use_counter
  v_paym     jsonb;     -- ★2 0164: payment_methods（object・cash／card／emoney／qr・boolean・cash は true）
  v_punch    jsonb;     -- ★2 0164: punch_methods（object・self／proxy／kiosk・boolean・1 つ以上 true）
  v_jk       text;      -- ★2 0164: jsonb の検査用キー
  v_cycle    text;      -- ★3 0172: settlement_cycle（enum text 4 値・slide_apply と同型）
  v_midpay   text;      -- ★3 0172: mid_pay（enum text 2 値）
  v_psplit   text;      -- ★560: pay_split（支払いの回数・enum text 2 値）
  v_fhday    numeric;   -- ★560: first_half_pay_day（前半分の支払日・整数 16〜31・null＝鍵を消す）
  v_autoh    numeric;   -- ★3 0172: shift_auto_confirm_hours（整数 0〜168・0＝自動確定しない）
  v_join     text;      -- ★2 0173: join_mode（enum text 2 値）
  v_crdev    text;      -- ★3 0173: cast_register_device（enum text 2 値）
  v_pfr      jsonb;     -- ★6 0173: pay_fee_rates（object・card／emoney／other・整数 0〜100）
  v_pfk      text;      -- ★6 0173: jsonb の検査用キー
  v_pfv      numeric;   -- ★6 0173: 率の検査用
  v_tgd      numeric;   -- ★7 0173: trial_guarantee_days（整数 1〜90）
  v_dpid     uuid;      -- ★7 0173: default_plan_id（自店の有効な comp_plans.id）
  v_wcr      boolean;   -- ★3 0175: sys_wage_cut_rule（show_open_status と同型）
  v_btm      text;      -- ★3 0175: bonus_tier_mode（enum text 2 値 max／sum）
  v_split    text;      -- ★3 0175: sales_split（enum text 2 値 prorate／equal）
  v_ptr      jsonb;     -- ★3 0175: pt_rules_default（object・pt_rules_check）
  v_penf     boolean;   -- ★8 0175: punch_enforce
  v_pmode    text;      -- ★8 0175: punch_restrict_mode（5 値）
  v_plat     double precision;   -- ★8 0175: punch_lat（-90〜90・null 可）
  v_plng     double precision;   -- ★8 0175: punch_lng（-180〜180・null 可）
  v_prad     numeric;   -- ★8 0175: punch_radius_m（整数 10〜100000・null 可）
  -- ★0201g 作り直し（2026-11-12 相談役）: ハードの保存の検査に使う値（patch にキーがあれば patch の値・無ければ店の今の値）
  v_chk_enf  boolean;
  v_chk_mode text;
  v_chk_ip   boolean;
  v_chk_geo  boolean;
  v_preq     text;      -- ★8 0175: punch_require_shift（off／warn／block）
  v_prunit   numeric;   -- ★8 0175: punch_round_unit（1／5／10／15／30）
  v_prmode   text;      -- ★8 0175: punch_round_mode（staff_favor／store_favor／nearest）
  v_pcv      text;      -- ★8 0175: punch_round_consent_version
  v_actor    uuid;      -- ★8 0175: 同意ログの changed_by
  v_srs      jsonb;     -- ★11 v2: service_rate_by_seat
  v_pdr      jsonb;     -- ★11 v2: pay_discount_rates
  v_sdcb     boolean;   -- ★11 v2: sys_drink_count_back
  v_ssm      text;      -- ★11 v2: sales_subtotal_mode
  v_ssis     boolean;   -- ★11 v2: sales_subtotal_includes_shimei
  v_wcd      numeric;   -- ★11 v2: settlement_week_close_dow
  v_pda      numeric;   -- ★11 v2: settlement_pay_days_after
  v_ssd      numeric;   -- ★24 v2 追補 2: sys_staff_discount（0 承認制／1 上限内は即時／2 不可）
  v_sdc      numeric;   -- ★24 v2 追補 2: staff_discount_cap（円・上限内は即時の上限）
  v_scr      numeric;   -- ★25 v2 追補 2: sys_cast_register（0 OFF／1 注文のみ／2 会計まで）
  v_scope    text;
  v_trw      numeric;   -- ★0201c（裁定480）: trial_wage（体入の時給・整数 0〜100000）
  v_trb      text;      -- ★0201c（裁定480）: trial_back（体入中のバック＝same／none）      -- ★0200（裁定473）: cast_register_scope
  -- ★0201f（裁定483）: mynumber_retention_years（整数 1〜20）
  v_myret    numeric;
  v_kf       jsonb;     -- ★27 v2 R-7: kiosk_features {punch, register, shift}
  v_pdb      text;      -- ★0187: pay_discount_base
  v_dg       boolean;   -- ★0190: duty_gate
  v_oft      jsonb;     -- ★1 0180: okuri_flat_tiers（配列・最大 3）
  v_oe       jsonb;     -- ★1 0180: okuri_flat_tiers の要素
  v_ocodes   text[] := '{}';   -- ★1 0180: code の重複検査
  v_kis      numeric;   -- ★27 v2 R-7: kiosk_idle_sec（60〜900・既定 180）
  v_kpi      numeric;   -- ★0192 M-49: kiosk_person_idle_minutes（1〜120・既定 10＝キオスクの本人でログインの無操作で戻す分）
  v_pmd      text;      -- ★0197: punch_mode（'punch'＝既定／'store'＝打刻しない・店が勤怠を付ける）
  v_rwb      numeric;   -- ★0197: register_window_before_min（0〜240・既定 30）
  v_rwa      numeric;   -- ★0197: register_window_after_min（0〜240・既定 60）
  v_kbr      jsonb;     -- ★0191: kind_back_rate {hon, jonai, free}（整数 0〜100）
  v_wdc      text;      -- ★0191: withholding_default_cast（hostess／none）
  v_wds      text;      -- ★0191: withholding_default_staff（none／other_204）
  v_cfd      numeric;   -- ★0191: cash_float_default（整数 0〜9,999,999）
  v_scd      numeric;   -- ★0191: settlement_close_day（15／20／25／31＝末日）
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;   -- 店ポリシー＝owner 限定（cast_register と同格）
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'bad patch'; end if;
  if p_patch = '{}'::jsonb then raise exception 'bad patch'; end if;

  select id, org_id, name, short, ext_shimei_enabled, dohan_auto_hon, settings_json,   -- ★2 0164: 列を 7 つ続ける
         invoice_registered_on, pay_day, tax_inclusive_display, use_vip, use_counter, payment_methods, punch_methods,   -- ★2 0164: before の現値（0175 ★8: 末尾 ','）
         punch_enforce, punch_restrict_mode, punch_lat, punch_lng, punch_radius_m, punch_require_shift, punch_round_unit, punch_round_mode,   -- ★8 0175（398）: 列側 8 の現値（v2: 末尾 ','）
         service_rate_by_seat   -- ★11 0175 v2（CN-R ②）
    into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;

  -- 白名単外のキーは黙って無視せず拒否
  for v_k in select jsonb_object_keys(p_patch) loop
    if not (v_k = any(v_keys)) then raise exception 'bad key'; end if;
  end loop;

  v_settings := coalesce(v_store.settings_json, '{}'::jsonb);

  -- ── 列側 ────────────────────────────────────────────────
  if p_patch ? 'name' then
    if jsonb_typeof(p_patch->'name') <> 'string' then raise exception 'bad type'; end if;
    v_name := trim(p_patch->>'name');
    if length(v_name) < 1 or length(v_name) > 50 then raise exception 'bad name'; end if;
    v_before := v_before || jsonb_build_object('name', v_store.name);
    v_after  := v_after  || jsonb_build_object('name', v_name);
  end if;

  if p_patch ? 'short' then
    if jsonb_typeof(p_patch->'short') <> 'string' then raise exception 'bad type'; end if;
    v_short := trim(p_patch->>'short');
    if length(v_short) > 20 then raise exception 'bad short'; end if;
    if v_short = '' then v_short := null; end if;   -- 空欄は null（列は null 可）
    v_before := v_before || jsonb_build_object('short', v_store.short);
    v_after  := v_after  || jsonb_build_object('short', v_short);
  end if;

  if p_patch ? 'ext_shimei_enabled' then
    if jsonb_typeof(p_patch->'ext_shimei_enabled') <> 'boolean' then raise exception 'bad type'; end if;
    v_ext := (p_patch->>'ext_shimei_enabled')::boolean;
    v_before := v_before || jsonb_build_object('ext_shimei_enabled', v_store.ext_shimei_enabled);
    v_after  := v_after  || jsonb_build_object('ext_shimei_enabled', v_ext);
  end if;

  if p_patch ? 'dohan_auto_hon' then
    if jsonb_typeof(p_patch->'dohan_auto_hon') <> 'boolean' then raise exception 'bad type'; end if;
    v_dohan := (p_patch->>'dohan_auto_hon')::boolean;
    v_before := v_before || jsonb_build_object('dohan_auto_hon', v_store.dohan_auto_hon);
    v_after  := v_after  || jsonb_build_object('dohan_auto_hon', v_dohan);
  end if;

  -- ── settings_json 側 ───────────────────────────────────
  if p_patch ? 'store_code' then
    if jsonb_typeof(p_patch->'store_code') <> 'string' then raise exception 'bad type'; end if;
    v_code := trim(p_patch->>'store_code');
    if length(v_code) > 20 then raise exception 'bad store_code'; end if;
    v_before   := v_before || jsonb_build_object('store_code', coalesce(v_settings->>'store_code', ''));
    v_after    := v_after  || jsonb_build_object('store_code', v_code);
    v_settings := jsonb_set(v_settings, '{store_code}', to_jsonb(v_code), true);
  end if;

  if p_patch ? 'display_name' then
    if jsonb_typeof(p_patch->'display_name') <> 'string' then raise exception 'bad type'; end if;
    v_disp := trim(p_patch->>'display_name');
    if length(v_disp) > 50 then raise exception 'bad display_name'; end if;
    v_before   := v_before || jsonb_build_object('display_name', coalesce(v_settings->>'display_name', ''));
    v_after    := v_after  || jsonb_build_object('display_name', v_disp);
    v_settings := jsonb_set(v_settings, '{display_name}', to_jsonb(v_disp), true);
  end if;

  if p_patch ? 'show_open_status' then
    if jsonb_typeof(p_patch->'show_open_status') <> 'boolean' then raise exception 'bad type'; end if;
    v_open := (p_patch->>'show_open_status')::boolean;
    v_before   := v_before || jsonb_build_object('show_open_status',
                    coalesce(v_settings->>'show_open_status', '') = 'true');
    v_after    := v_after  || jsonb_build_object('show_open_status', v_open);
    v_settings := jsonb_set(v_settings, '{show_open_status}', to_jsonb(v_open), true);
  end if;

  if p_patch ? 'shift_cast_confirm' then
    if jsonb_typeof(p_patch->'shift_cast_confirm') <> 'boolean' then raise exception 'bad type'; end if;
    v_confirm := (p_patch->>'shift_cast_confirm')::boolean;
    v_before   := v_before || jsonb_build_object('shift_cast_confirm',
                    coalesce(v_settings->>'shift_cast_confirm', '') = 'true');
    v_after    := v_after  || jsonb_build_object('shift_cast_confirm', v_confirm);
    v_settings := jsonb_set(v_settings, '{shift_cast_confirm}', to_jsonb(v_confirm), true);
  end if;

  -- ── ★2〜★4 0147 追加キー（裁定269-1／270-3）: enum text 2・boolean 10 ────────
  if p_patch ? 'biz_type' then                                                                             -- ★2 0147
    if jsonb_typeof(p_patch->'biz_type') <> 'string' then raise exception 'bad type'; end if;              -- ★2（text 4 キーの行型を写経）
    v_biz := p_patch->>'biz_type';                                                                         -- ★2
    if v_biz is null or v_biz not in ('cabaret','girlsbar','snack','lounge','bar','host') then raise exception 'bad biz_type'; end if;   -- ★0201o（相談役 D）: host（ホストクラブ）を足す  -- ★2（mig0042:92 set_store_norm_config の not in (...) を写経）
    v_before   := v_before || jsonb_build_object('biz_type', coalesce(v_settings->>'biz_type', ''));       -- ★2
    v_after    := v_after  || jsonb_build_object('biz_type', v_biz);                                       -- ★2
    v_settings := jsonb_set(v_settings, '{biz_type}', to_jsonb(v_biz), true);                              -- ★2
  end if;                                                                                                  -- ★2

  if p_patch ? 'billing_mode' then                                                                         -- ★3 0147
    if jsonb_typeof(p_patch->'billing_mode') <> 'string' then raise exception 'bad type'; end if;          -- ★3（text 4 キーの行型を写経）
    v_bill := p_patch->>'billing_mode';                                                                    -- ★3
    if v_bill is null or v_bill not in ('table','individual','mixed') then raise exception 'bad billing_mode'; end if;  -- ★3（mig0042:92 写経・'bad billing_mode'）
    v_before   := v_before || jsonb_build_object('billing_mode', coalesce(v_settings->>'billing_mode', '')); -- ★3
    v_after    := v_after  || jsonb_build_object('billing_mode', v_bill);                                  -- ★3
    v_settings := jsonb_set(v_settings, '{billing_mode}', to_jsonb(v_bill), true);                         -- ★3
  end if;                                                                                                  -- ★3

  if p_patch ? 'setup_done' then                                                                               -- ★4 0147: setup_done（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'setup_done') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_setup_done := (p_patch->>'setup_done')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('setup_done',                                                  -- ★4
                    coalesce(v_settings->>'setup_done', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('setup_done', v_setup_done);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{setup_done}', to_jsonb(v_setup_done), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_hourly' then                                                                               -- ★4 0147: sys_hourly（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_hourly') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_hourly := (p_patch->>'sys_hourly')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_hourly',                                                  -- ★4
                    coalesce(v_settings->>'sys_hourly', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_hourly', v_s_hourly);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_hourly}', to_jsonb(v_s_hourly), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_backs' then                                                                               -- ★4 0147: sys_backs（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_backs') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_backs := (p_patch->>'sys_backs')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_backs',                                                  -- ★4
                    coalesce(v_settings->>'sys_backs', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_backs', v_s_backs);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_backs}', to_jsonb(v_s_backs), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_sales_rate' then                                                                               -- ★4 0147: sys_sales_rate（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_sales_rate') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_sales_rate := (p_patch->>'sys_sales_rate')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_sales_rate',                                                  -- ★4
                    coalesce(v_settings->>'sys_sales_rate', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_sales_rate', v_s_sales_rate);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_sales_rate}', to_jsonb(v_s_sales_rate), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_points' then                                                                               -- ★4 0147: sys_points（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_points') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_points := (p_patch->>'sys_points')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_points',                                                  -- ★4
                    coalesce(v_settings->>'sys_points', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_points', v_s_points);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_points}', to_jsonb(v_s_points), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_sales_slide' then                                                                               -- ★4 0147: sys_sales_slide（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_sales_slide') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_sales_slide := (p_patch->>'sys_sales_slide')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_sales_slide',                                                  -- ★4
                    coalesce(v_settings->>'sys_sales_slide', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_sales_slide', v_s_sales_slide);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_sales_slide}', to_jsonb(v_s_sales_slide), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_point_slide' then                                                                               -- ★4 0147: sys_point_slide（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_point_slide') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_point_slide := (p_patch->>'sys_point_slide')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_point_slide',                                                  -- ★4
                    coalesce(v_settings->>'sys_point_slide', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_point_slide', v_s_point_slide);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_point_slide}', to_jsonb(v_s_point_slide), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sales_basis' then                                                                   -- ★0201q（相談役 ②）: 歩合・スライドの売上の基準（保存だけ＝計算はコードが読み始めるまで請求額のまま）
    if jsonb_typeof(p_patch->'sales_basis') not in ('string','null') then raise exception 'bad type'; end if;
    v_sales_basis := p_patch->>'sales_basis';
    if v_sales_basis is not null and v_sales_basis not in ('due','subtotal') then raise exception 'bad sales_basis'; end if;
    v_before   := v_before || jsonb_build_object('sales_basis', v_settings->'sales_basis');
    v_after    := v_after  || jsonb_build_object('sales_basis', v_sales_basis);
    v_settings := case when v_sales_basis is null then v_settings - 'sales_basis' else jsonb_set(v_settings, '{sales_basis}', to_jsonb(v_sales_basis), true) end;
  end if;

  if p_patch ? 'sales_back_default_off' then                                                        -- ★0201q（相談役 ②）: 既定の売上歩合（3〜10%）だけを止める（各種バックの OFF とは別・保存だけ）
    if jsonb_typeof(p_patch->'sales_back_default_off') <> 'boolean' then raise exception 'bad type'; end if;
    v_sb_off := (p_patch->>'sales_back_default_off')::boolean;
    v_before   := v_before || jsonb_build_object('sales_back_default_off', coalesce(v_settings->>'sales_back_default_off', '') = 'true');
    v_after    := v_after  || jsonb_build_object('sales_back_default_off', v_sb_off);
    v_settings := jsonb_set(v_settings, '{sales_back_default_off}', to_jsonb(v_sb_off), true);
  end if;
  if p_patch ? 'reward_axis' then                                                                   -- ★0201o（相談役 Y3a）: 店の報酬の軸（売上／ポイント／報酬率）
    if jsonb_typeof(p_patch->'reward_axis') not in ('string','null') then raise exception 'bad type'; end if;
    v_reward_axis := p_patch->>'reward_axis';
    if v_reward_axis is not null and v_reward_axis not in ('sales','pt','pay_rate') then raise exception 'bad reward_axis'; end if;
    v_before   := v_before || jsonb_build_object('reward_axis', v_settings->'reward_axis');
    v_after    := v_after  || jsonb_build_object('reward_axis', v_reward_axis);
    v_settings := case when v_reward_axis is null then v_settings - 'reward_axis' else jsonb_set(v_settings, '{reward_axis}', to_jsonb(v_reward_axis), true) end;
  end if;


  if p_patch ? 'sys_norms' then                                                                               -- ★4 0147: sys_norms（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_norms') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_norms := (p_patch->>'sys_norms')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_norms',                                                  -- ★4
                    coalesce(v_settings->>'sys_norms', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_norms', v_s_norms);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_norms}', to_jsonb(v_s_norms), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_penalties' then                                                                               -- ★4 0147: sys_penalties（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_penalties') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_penalties := (p_patch->>'sys_penalties')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_penalties',                                                  -- ★4
                    coalesce(v_settings->>'sys_penalties', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_penalties', v_s_penalties);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_penalties}', to_jsonb(v_s_penalties), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'sys_bonus' then                                                                               -- ★4 0147: sys_bonus（show_open_status の 4 行型を写経）
    if jsonb_typeof(p_patch->'sys_bonus') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_s_bonus := (p_patch->>'sys_bonus')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('sys_bonus',                                                  -- ★4
                    coalesce(v_settings->>'sys_bonus', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('sys_bonus', v_s_bonus);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{sys_bonus}', to_jsonb(v_s_bonus), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'slide_apply' then                                                                          -- ★4 0151（裁定287-4）: biz_type ブロックと同型
    if jsonb_typeof(p_patch->'slide_apply') <> 'string' then raise exception 'bad type'; end if;           -- ★4
    v_slide := p_patch->>'slide_apply';                                                                    -- ★4
    if v_slide is null or v_slide not in ('next','current') then raise exception 'bad slide_apply'; end if; -- ★4（'bad biz_type' と同型）
    v_before   := v_before || jsonb_build_object('slide_apply', coalesce(v_settings->>'slide_apply', ''));  -- ★4
    v_after    := v_after  || jsonb_build_object('slide_apply', v_slide);                                  -- ★4
    v_settings := jsonb_set(v_settings, '{slide_apply}', to_jsonb(v_slide), true);                         -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'settlement_presets' then                                                                   -- ★7 0154（裁定294-7）: 配列・最大 10・要素 {code,name,amount,basis,target}
    v_presets := p_patch->'settlement_presets';                                                            -- ★7
    if jsonb_typeof(v_presets) <> 'array' or jsonb_array_length(v_presets) > 10 then raise exception 'bad type'; end if;   -- ★7
    for v_pe in select e from jsonb_array_elements(v_presets) e loop                                       -- ★7
      if jsonb_typeof(v_pe) <> 'object'                                                                    -- ★7
         or coalesce(jsonb_typeof(v_pe->'code'), '') <> 'string' or length(trim(v_pe->>'code')) = 0       -- ★7: 欠損（null）も拒否
         or coalesce(jsonb_typeof(v_pe->'name'), '') <> 'string'                                           -- ★7
         or coalesce(jsonb_typeof(v_pe->'amount'), '') <> 'number'                                         -- ★7
         or (v_pe->>'amount')::numeric < 0 or (v_pe->>'amount')::numeric <> trunc((v_pe->>'amount')::numeric)   -- ★7: 整数 ≥0
         or coalesce(jsonb_typeof(v_pe->'basis'), '') <> 'string'                                          -- ★7
         or coalesce(jsonb_typeof(v_pe->'target'), '') <> 'string'                                         -- ★7
         or (v_pe->>'target') not in ('late','absent','early','other') then                                -- ★7
        raise exception 'bad type';                                                                        -- ★7
      end if;                                                                                              -- ★7
    end loop;                                                                                              -- ★7
    v_before   := v_before || jsonb_build_object('settlement_presets', coalesce(v_settings->'settlement_presets', '[]'::jsonb));   -- ★7
    v_after    := v_after  || jsonb_build_object('settlement_presets', v_presets);                         -- ★7
    v_settings := jsonb_set(v_settings, '{settlement_presets}', v_presets, true);                          -- ★7
  end if;                                                                                                  -- ★7

  if p_patch ? 'duty_gate' then   -- ★0190（裁定436・相談役案）: 打刻ゲート＝既定 ON（キオスク端末が 0 台の店は client が注意を出す）
    if jsonb_typeof(p_patch->'duty_gate') <> 'boolean' then raise exception 'bad type'; end if;
    v_dg := (p_patch->>'duty_gate')::boolean;
    v_before   := v_before || jsonb_build_object('duty_gate', coalesce((v_settings->>'duty_gate')::boolean, true));
    v_after    := v_after  || jsonb_build_object('duty_gate', v_dg);
    v_settings := jsonb_set(v_settings, '{duty_gate}', to_jsonb(v_dg), true);
  end if;
  if p_patch ? 'first_visit_in_sales' then   -- ★0210（起票140・Agoora の決め）: 初回料金の税・サ込みの額をホストの報酬の売上に数える（既定 true）／数えない（false）
    if jsonb_typeof(p_patch->'first_visit_in_sales') <> 'boolean' then raise exception 'bad type'; end if;
    v_before   := v_before || jsonb_build_object('first_visit_in_sales', coalesce((v_settings->>'first_visit_in_sales')::boolean, true));
    v_after    := v_after  || jsonb_build_object('first_visit_in_sales', (p_patch->>'first_visit_in_sales')::boolean);
    v_settings := jsonb_set(v_settings, '{first_visit_in_sales}', p_patch->'first_visit_in_sales', true);
  end if;
  if p_patch ? 'pay_discount_base' then   -- ★0187（便 CASH・Agoora 確定 10/27）: 割引対象＝合計から（既定）／小計から（税理士 T15 の回答待ちの仮置き）
    if jsonb_typeof(p_patch->'pay_discount_base') <> 'string' then raise exception 'bad type'; end if;
    v_pdb := p_patch->>'pay_discount_base';
    if v_pdb is null or v_pdb not in ('total','subtotal') then raise exception 'bad pay_discount_base'; end if;
    v_before   := v_before || jsonb_build_object('pay_discount_base', coalesce(v_settings->>'pay_discount_base', 'total'));
    v_after    := v_after  || jsonb_build_object('pay_discount_base', v_pdb);
    v_settings := jsonb_set(v_settings, '{pay_discount_base}', to_jsonb(v_pdb), true);
  end if;

  if p_patch ? 'okuri_flat_tiers' then                                                                   -- ★1 0180（裁定414 追補）: 定額徴収の距離区分＝配列・最大 3・要素 {code,name,amount}（settlement_presets と同型）
    v_oft := p_patch->'okuri_flat_tiers';                                                                -- ★1
    if jsonb_typeof(v_oft) <> 'array' or jsonb_array_length(v_oft) > 3 then raise exception 'bad type'; end if;   -- ★1: 最大 3 段
    v_ocodes := '{}';                                                                                     -- ★1
    for v_oe in select e from jsonb_array_elements(v_oft) e loop                                          -- ★1
      if jsonb_typeof(v_oe) <> 'object'                                                                   -- ★1
         or coalesce(jsonb_typeof(v_oe->'code'), '') <> 'string' or length(trim(v_oe->>'code')) = 0 or length(v_oe->>'code') > 32   -- ★1
         or coalesce(jsonb_typeof(v_oe->'name'), '') <> 'string' or length(trim(v_oe->>'name')) = 0 or length(v_oe->>'name') > 40   -- ★1
         or coalesce(jsonb_typeof(v_oe->'amount'), '') <> 'number'                                        -- ★1
         or (v_oe->>'amount')::numeric < 0 or (v_oe->>'amount')::numeric <> trunc((v_oe->>'amount')::numeric) then   -- ★1: 整数 ≥0
        raise exception 'bad type';                                                                       -- ★1
      end if;                                                                                             -- ★1
      if (v_oe->>'code') = any (v_ocodes) then raise exception 'bad type'; end if;                        -- ★1: code 一意
      v_ocodes := v_ocodes || (v_oe->>'code');                                                            -- ★1
    end loop;                                                                                             -- ★1
    v_before   := v_before || jsonb_build_object('okuri_flat_tiers', coalesce(v_settings->'okuri_flat_tiers', '[]'::jsonb));   -- ★1
    v_after    := v_after  || jsonb_build_object('okuri_flat_tiers', v_oft);                              -- ★1
    v_settings := jsonb_set(v_settings, '{okuri_flat_tiers}', v_oft, true);                               -- ★1
  end if;                                                                                                 -- ★1

  if p_patch ? 'customer_purpose' then                                                                     -- ★5 0153（裁定305-11／293-4）: display_name ブロックと同型
    if jsonb_typeof(p_patch->'customer_purpose') <> 'string' then raise exception 'bad type'; end if;      -- ★5
    v_purpose := trim(p_patch->>'customer_purpose');                                                       -- ★5
    if length(v_purpose) > 200 then raise exception 'bad customer_purpose'; end if;                        -- ★5
    v_before   := v_before || jsonb_build_object('customer_purpose', coalesce(v_settings->>'customer_purpose', ''));   -- ★5
    v_after    := v_after  || jsonb_build_object('customer_purpose', v_purpose);                           -- ★5
    v_settings := jsonb_set(v_settings, '{customer_purpose}', to_jsonb(v_purpose), true);                  -- ★5
  end if;                                                                                                  -- ★5

  if p_patch ? 'customer_retention_years' then                                                             -- ★5 0153（裁定305-11）: 整数 1〜10（settlement_presets の数値検査の型）
    if jsonb_typeof(p_patch->'customer_retention_years') <> 'number' then raise exception 'bad type'; end if;   -- ★5
    v_years := (p_patch->>'customer_retention_years')::numeric;                                            -- ★5
    if v_years < 1 or v_years > 10 or v_years <> trunc(v_years) then raise exception 'bad customer_retention_years'; end if;   -- ★5
    v_before   := v_before || jsonb_build_object('customer_retention_years', coalesce((v_settings->>'customer_retention_years')::int, 5));   -- ★5: 既定 5
    v_after    := v_after  || jsonb_build_object('customer_retention_years', v_years::int);                -- ★5
    v_settings := jsonb_set(v_settings, '{customer_retention_years}', to_jsonb(v_years::int), true);       -- ★5
  end if;                                                                                                  -- ★5

  if p_patch ? 'ar_enabled' then                                                                               -- ★4 0155（裁定309-1）: ar_enabled（show_open_status の 4 行型を写経・owner 限定は関数冒頭で担保）
    if jsonb_typeof(p_patch->'ar_enabled') <> 'boolean' then raise exception 'bad type'; end if;                -- ★4
    v_ar := (p_patch->>'ar_enabled')::boolean;                                                                 -- ★4
    v_before   := v_before || jsonb_build_object('ar_enabled',                                                  -- ★4
                    coalesce(v_settings->>'ar_enabled', '') = 'true');                                          -- ★4
    v_after    := v_after  || jsonb_build_object('ar_enabled', v_ar);                                           -- ★4
    v_settings := jsonb_set(v_settings, '{ar_enabled}', to_jsonb(v_ar), true);                                  -- ★4
  end if;                                                                                                  -- ★4

  if p_patch ? 'okuri_base_amount' then                                                                    -- ★4 0158（裁定317）: 整数 0〜99999（customer_retention_years の数値検査の型）
    if jsonb_typeof(p_patch->'okuri_base_amount') <> 'number' then raise exception 'bad type'; end if;       -- ★4 0158
    v_okb := (p_patch->>'okuri_base_amount')::numeric;                                                       -- ★4 0158
    if v_okb < 0 or v_okb > 99999 or v_okb <> trunc(v_okb) then raise exception 'bad okuri_base_amount'; end if;   -- ★4 0158
    v_before   := v_before || jsonb_build_object('okuri_base_amount', coalesce(nullif(trim(v_settings->>'okuri_base_amount'), '')::int, 0));   -- ★4 0158: 既定 0（未設定）
    v_after    := v_after  || jsonb_build_object('okuri_base_amount', v_okb::int);                           -- ★4 0158
    v_settings := jsonb_set(v_settings, '{okuri_base_amount}', to_jsonb(v_okb::int), true);                  -- ★4 0158
  end if;                                                                                                  -- ★4 0158

  -- ── ★2 0164: 列側 7 キー（裁定331 C 5 項目＋334 フロア機能） ──────────
  if p_patch ? 'invoice_registered_on' then                                                                -- ★2 0164
    if jsonb_typeof(p_patch->'invoice_registered_on') = 'null' then v_inv_on := null;                       -- ★2 0164: null＝未登録／不明
    elsif jsonb_typeof(p_patch->'invoice_registered_on') <> 'string' or (p_patch->>'invoice_registered_on') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad type';   -- ★2 0164
    else v_inv_on := (p_patch->>'invoice_registered_on')::date; end if;                                      -- ★2 0164
    v_before := v_before || jsonb_build_object('invoice_registered_on', v_store.invoice_registered_on);      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('invoice_registered_on', v_inv_on);                           -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'pay_day' then                                                                              -- ★2 0164
    if jsonb_typeof(p_patch->'pay_day') <> 'number' then raise exception 'bad type'; end if;                 -- ★2 0164
    v_pay_day := (p_patch->>'pay_day')::numeric;                                                             -- ★2 0164
    if v_pay_day < 1 or v_pay_day > 31 or v_pay_day <> trunc(v_pay_day) then raise exception 'bad pay_day'; end if;   -- ★2 0164
    v_before := v_before || jsonb_build_object('pay_day', v_store.pay_day);                                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('pay_day', v_pay_day::int);                                   -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'tax_inclusive_display' then                                                                -- ★2 0164
    if jsonb_typeof(p_patch->'tax_inclusive_display') <> 'boolean' then raise exception 'bad type'; end if;  -- ★2 0164
    v_tax_inc := (p_patch->>'tax_inclusive_display')::boolean;                                               -- ★2 0164
    v_before := v_before || jsonb_build_object('tax_inclusive_display', v_store.tax_inclusive_display);      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('tax_inclusive_display', v_tax_inc);                          -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'use_vip' then                                                                              -- ★2 0164
    if jsonb_typeof(p_patch->'use_vip') <> 'boolean' then raise exception 'bad type'; end if;                -- ★2 0164
    v_use_vip := (p_patch->>'use_vip')::boolean;                                                             -- ★2 0164
    v_before := v_before || jsonb_build_object('use_vip', v_store.use_vip);                                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('use_vip', v_use_vip);                                        -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'use_counter' then                                                                          -- ★2 0164
    if jsonb_typeof(p_patch->'use_counter') <> 'boolean' then raise exception 'bad type'; end if;            -- ★2 0164
    v_use_ctr := (p_patch->>'use_counter')::boolean;                                                         -- ★2 0164
    v_before := v_before || jsonb_build_object('use_counter', v_store.use_counter);                          -- ★2 0164
    v_after  := v_after  || jsonb_build_object('use_counter', v_use_ctr);                                    -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'payment_methods' then                                                                      -- ★2 0164
    v_paym := p_patch->'payment_methods';                                                                    -- ★2 0164
    if jsonb_typeof(v_paym) <> 'object' then raise exception 'bad type'; end if;                             -- ★2 0164
    for v_jk in select jsonb_object_keys(v_paym) loop                                                        -- ★2 0164
      if v_jk not in ('cash','card','emoney','qr') or jsonb_typeof(v_paym->v_jk) <> 'boolean' then raise exception 'bad payment_methods'; end if;   -- ★2 0164
    end loop;                                                                                                -- ★2 0164
    if coalesce((v_paym->>'cash')::boolean, true) <> true then raise exception 'bad payment_methods'; end if;   -- ★2 0164: 現金は常に使う
    v_paym := v_store.payment_methods || v_paym;                                                             -- ★2 0164: 無いキーは現値のまま
    v_before := v_before || jsonb_build_object('payment_methods', v_store.payment_methods);                  -- ★2 0164
    v_after  := v_after  || jsonb_build_object('payment_methods', v_paym);                                   -- ★2 0164
  end if;                                                                                                  -- ★2 0164
  if p_patch ? 'punch_methods' then                                                                        -- ★2 0164
    v_punch := p_patch->'punch_methods';                                                                     -- ★2 0164
    if jsonb_typeof(v_punch) <> 'object' then raise exception 'bad type'; end if;                            -- ★2 0164
    for v_jk in select jsonb_object_keys(v_punch) loop                                                       -- ★2 0164
      if v_jk not in ('self','proxy','kiosk','cast_kiosk') or jsonb_typeof(v_punch->v_jk) <> 'boolean' then raise exception 'bad punch_methods'; end if;   -- ★2 0164 ★0233: cast_kiosk を足す
    end loop;                                                                                                -- ★2 0164
    v_punch := v_store.punch_methods || v_punch;                                                             -- ★2 0164: 無いキーは現値のまま
    -- ★0233（裁定511-10・食い違い #174）: punch_methods に cast_kiosk（店の端末でキャストが打刻するか・無いキーは true）を足す。
    --   kiosk＝店の端末の打刻（スタッフ・店長も）・cast_kiosk＝そのうちキャストの分。「キャストの打刻：使わない」は self と cast_kiosk を OFF にし、kiosk は残す（スタッフの端末の打刻は別に残る）。
    --   「1 つ以上 true」の検査は今のまま（self／proxy／kiosk）。打刻の関数（kiosk_punch・staff_punch・punch_self）は punch_methods.kiosk を見ない（前のまま＝出し分けは画面）。
    if not (coalesce((v_punch->>'self')::boolean, false) or coalesce((v_punch->>'proxy')::boolean, false) or coalesce((v_punch->>'kiosk')::boolean, false)) then raise exception 'bad punch_methods'; end if;   -- ★2 0164: 1 つ以上
    v_before := v_before || jsonb_build_object('punch_methods', v_store.punch_methods);                      -- ★2 0164
    v_after  := v_after  || jsonb_build_object('punch_methods', v_punch);                                    -- ★2 0164
  end if;                                                                                                  -- ★2 0164

  -- ★3 0172（裁定349）: 精算方式＝monthly／half／weekly／daily（源泉の暦日数＝lib/nox/pay.ts periodDays が読む・既定 monthly＝欠損時）
  if p_patch ? 'settlement_cycle' then                                                                     -- ★3 0172
    if jsonb_typeof(p_patch->'settlement_cycle') <> 'string' then raise exception 'bad type'; end if;      -- ★3 0172
    v_cycle := p_patch->>'settlement_cycle';                                                               -- ★3 0172
    if v_cycle is null or v_cycle not in ('monthly','half','weekly','daily') then raise exception 'bad settlement_cycle'; end if;   -- ★3 0172
    v_before   := v_before || jsonb_build_object('settlement_cycle', coalesce(v_settings->>'settlement_cycle', ''));   -- ★3 0172
    v_after    := v_after  || jsonb_build_object('settlement_cycle', v_cycle);                             -- ★3 0172
    v_settings := jsonb_set(v_settings, '{settlement_cycle}', to_jsonb(v_cycle), true);                    -- ★3 0172
  end if;                                                                                                  -- ★3 0172
  -- ★3 0172（裁定349）: 途中払い＝none／advance（advance＝前払・仮払の口を出す・既定 none）
  if p_patch ? 'mid_pay' then                                                                              -- ★3 0172
    if jsonb_typeof(p_patch->'mid_pay') <> 'string' then raise exception 'bad type'; end if;               -- ★3 0172
    v_midpay := p_patch->>'mid_pay';                                                                       -- ★3 0172
    if v_midpay is null or v_midpay not in ('none','advance') then raise exception 'bad mid_pay'; end if;  -- ★3 0172
    v_before   := v_before || jsonb_build_object('mid_pay', coalesce(v_settings->>'mid_pay', ''));         -- ★3 0172
    v_after    := v_after  || jsonb_build_object('mid_pay', v_midpay);                                     -- ★3 0172
    v_settings := jsonb_set(v_settings, '{mid_pay}', to_jsonb(v_midpay), true);                            -- ★3 0172
  end if;                                                                                                  -- ★3 0172
  -- ★560（裁定560・Agoora 2026-11-29）: 支払いの回数＝once（月 1 回・鍵が無い店もこれ）／twice（月 2 回＝1〜15 日の分を月の途中に支払う）。
  --   締め（確定）は月 1 回のまま＝給与の計算・源泉・確定はこの鍵を読まない。読むのは画面と first_half_pay_issue_bulk（twice の店だけ発行できる）。「途中払い」（mid_pay）とは別の軸
  if p_patch ? 'pay_split' then                                                                            -- ★560
    if jsonb_typeof(p_patch->'pay_split') <> 'string' then raise exception 'bad type'; end if;             -- ★560
    v_psplit := p_patch->>'pay_split';                                                                     -- ★560
    if v_psplit is null or v_psplit not in ('once','twice') then raise exception 'bad pay_split'; end if;  -- ★560
    v_before   := v_before || jsonb_build_object('pay_split', coalesce(v_settings->>'pay_split', ''));     -- ★560
    v_after    := v_after  || jsonb_build_object('pay_split', v_psplit);                                   -- ★560
    v_settings := jsonb_set(v_settings, '{pay_split}', to_jsonb(v_psplit), true);                          -- ★560
  end if;                                                                                                  -- ★560
  -- ★560: 前半分の支払日＝当月の 16〜31 日（31＝月末）の整数。表示と案内だけに使う（計算に使わない＝pay_day と同じ扱い）。null＝鍵を消す（案内を出さない）
  if p_patch ? 'first_half_pay_day' then                                                                   -- ★560
    if jsonb_typeof(p_patch->'first_half_pay_day') = 'null' then                                           -- ★560
      v_fhday := null;                                                                                     -- ★560
    else                                                                                                   -- ★560
      if jsonb_typeof(p_patch->'first_half_pay_day') <> 'number' then raise exception 'bad type'; end if;  -- ★560
      v_fhday := (p_patch->>'first_half_pay_day')::numeric;                                                -- ★560
      if v_fhday <> floor(v_fhday) or v_fhday < 16 or v_fhday > 31 then raise exception 'bad first_half_pay_day'; end if;   -- ★560
    end if;                                                                                                -- ★560
    v_before   := v_before || jsonb_build_object('first_half_pay_day', v_settings->'first_half_pay_day');  -- ★560
    v_after    := v_after  || jsonb_build_object('first_half_pay_day', v_fhday::int);                      -- ★560
    v_settings := case when v_fhday is null then v_settings - 'first_half_pay_day'                         -- ★560
                       else jsonb_set(v_settings, '{first_half_pay_day}', to_jsonb(v_fhday::int), true) end;   -- ★560
  end if;                                                                                                  -- ★560
  -- ★3 0172（裁定380）: 送り返しの自動確定時間＝整数 0〜168（0＝自動確定しない・既定 0＝欠損時）。実行器（cron／RPC）は別起票＝ここは設定の器だけ
  if p_patch ? 'shift_auto_confirm_hours' then                                                             -- ★3 0172
    if jsonb_typeof(p_patch->'shift_auto_confirm_hours') <> 'number' then raise exception 'bad type'; end if;   -- ★3 0172
    v_autoh := (p_patch->>'shift_auto_confirm_hours')::numeric;                                            -- ★3 0172
    if v_autoh <> floor(v_autoh) or v_autoh < 0 or v_autoh > 168 then raise exception 'bad shift_auto_confirm_hours'; end if;   -- ★3 0172
    v_before   := v_before || jsonb_build_object('shift_auto_confirm_hours', coalesce((v_settings->>'shift_auto_confirm_hours')::numeric, 0));   -- ★3 0172
    v_after    := v_after  || jsonb_build_object('shift_auto_confirm_hours', v_autoh::int);                -- ★3 0172
    v_settings := jsonb_set(v_settings, '{shift_auto_confirm_hours}', to_jsonb(v_autoh::int), true);       -- ★3 0172
  end if;                                                                                                  -- ★3 0172

  -- ★2 0173（裁定386）: 途中合流＝join_set（セット終了後の＋は合流セット行・既定）／extend_only（延長のみ）
  if p_patch ? 'join_mode' then                                                                            -- ★2 0173
    if jsonb_typeof(p_patch->'join_mode') <> 'string' then raise exception 'bad type'; end if;             -- ★2 0173
    v_join := p_patch->>'join_mode';                                                                       -- ★2 0173
    if v_join is null or v_join not in ('join_set','extend_only') then raise exception 'bad join_mode'; end if;   -- ★2 0173
    v_before   := v_before || jsonb_build_object('join_mode', coalesce(v_settings->>'join_mode', ''));     -- ★2 0173
    v_after    := v_after  || jsonb_build_object('join_mode', v_join);                                     -- ★2 0173
    v_settings := jsonb_set(v_settings, '{join_mode}', to_jsonb(v_join), true);                            -- ★2 0173
  end if;                                                                                                  -- ★2 0173
  -- ★3 0173（裁定389）: キャストのレジ端末＝store_device（店端末のみ＝kiosk_devices purpose 'register' の登録を流用・既定）／own_phone（自分のスマホからも）。cast_register_enabled（set_store_cast_register）が ON のときだけ効く
  if p_patch ? 'cast_register_device' then                                                                 -- ★3 0173
    if jsonb_typeof(p_patch->'cast_register_device') <> 'string' then raise exception 'bad type'; end if;  -- ★3 0173
    v_crdev := p_patch->>'cast_register_device';                                                           -- ★3 0173
    if v_crdev is null or v_crdev not in ('store_device','own_phone') then raise exception 'bad cast_register_device'; end if;   -- ★3 0173
    v_before   := v_before || jsonb_build_object('cast_register_device', coalesce(v_settings->>'cast_register_device', ''));   -- ★3 0173
    v_after    := v_after  || jsonb_build_object('cast_register_device', v_crdev);                         -- ★3 0173
    v_settings := jsonb_set(v_settings, '{cast_register_device}', to_jsonb(v_crdev), true);                -- ★3 0173
  end if;                                                                                                  -- ★3 0173
  -- ★6 0173（裁定393）: 支払方法別の手数料率＝object {card, emoney, other}（整数 0〜100・cash／ar は持たない・欠損キー＝0＝手数料なし。UI の新規店の初期値がカード 10）
  if p_patch ? 'pay_fee_rates' then                                                                        -- ★6 0173
    if jsonb_typeof(p_patch->'pay_fee_rates') <> 'object' then raise exception 'bad type'; end if;         -- ★6 0173
    v_pfr := p_patch->'pay_fee_rates';                                                                     -- ★6 0173
    for v_pfk in select jsonb_object_keys(v_pfr) loop                                                      -- ★6 0173
      if v_pfk not in ('card','emoney','other') then raise exception 'bad pay_fee_rates'; end if;          -- ★6 0173
      if jsonb_typeof(v_pfr->v_pfk) <> 'number' then raise exception 'bad pay_fee_rates'; end if;          -- ★6 0173
      v_pfv := (v_pfr->>v_pfk)::numeric;                                                                   -- ★6 0173
      if v_pfv <> floor(v_pfv) or v_pfv < 0 or v_pfv > 100 then raise exception 'bad pay_fee_rates'; end if;   -- ★6 0173
    end loop;                                                                                              -- ★6 0173
    v_before   := v_before || jsonb_build_object('pay_fee_rates', coalesce(v_settings->'pay_fee_rates', '{}'::jsonb));   -- ★6 0173
    v_after    := v_after  || jsonb_build_object('pay_fee_rates', v_pfr);                                  -- ★6 0173
    v_settings := jsonb_set(v_settings, '{pay_fee_rates}', v_pfr, true);                                   -- ★6 0173
  end if;                                                                                                  -- ★6 0173
  -- ★7 0173（裁定396）: 体入の保証日数＝整数 1〜90（既定 3＝欠損時・「体入を追加」の期限付き保証の日数）
  if p_patch ? 'trial_guarantee_days' then                                                                 -- ★7 0173
    if jsonb_typeof(p_patch->'trial_guarantee_days') <> 'number' then raise exception 'bad type'; end if;  -- ★7 0173
    v_tgd := (p_patch->>'trial_guarantee_days')::numeric;                                                  -- ★7 0173
    if v_tgd <> floor(v_tgd) or v_tgd < 1 or v_tgd > 90 then raise exception 'bad trial_guarantee_days'; end if;   -- ★7 0173
    v_before   := v_before || jsonb_build_object('trial_guarantee_days', coalesce((v_settings->>'trial_guarantee_days')::numeric, 3));   -- ★7 0173
    v_after    := v_after  || jsonb_build_object('trial_guarantee_days', v_tgd::int);                      -- ★7 0173
    v_settings := jsonb_set(v_settings, '{trial_guarantee_days}', to_jsonb(v_tgd::int), true);             -- ★7 0173
  end if;                                                                                                  -- ★7 0173
  -- ★7 0173（裁定396）: 本採用（体入→在籍）時の既定プラン＝自店の有効な comp_plans.id（null＝未設定＝UI は切替しない）
  if p_patch ? 'default_plan_id' then                                                                      -- ★7 0173
    if jsonb_typeof(p_patch->'default_plan_id') = 'null' then                                              -- ★7 0173
      v_dpid := null;                                                                                      -- ★7 0173
    else                                                                                                   -- ★7 0173
      if jsonb_typeof(p_patch->'default_plan_id') <> 'string' then raise exception 'bad type'; end if;     -- ★7 0173
      begin v_dpid := (p_patch->>'default_plan_id')::uuid; exception when others then raise exception 'bad default_plan_id'; end;   -- ★7 0173
      if not exists (select 1 from public.comp_plans c where c.id = v_dpid and c.store_id = p_store_id and c.org_id = v_org and c.is_active) then   -- ★7 0173
        raise exception 'bad default_plan_id';                                                             -- ★7 0173
      end if;                                                                                              -- ★7 0173
    end if;                                                                                                -- ★7 0173
    v_before   := v_before || jsonb_build_object('default_plan_id', v_settings->'default_plan_id');        -- ★7 0173
    v_after    := v_after  || jsonb_build_object('default_plan_id', v_dpid);                               -- ★7 0173
    v_settings := jsonb_set(v_settings, '{default_plan_id}', coalesce(to_jsonb(v_dpid), 'null'::jsonb), true);   -- ★7 0173
  end if;                                                                                                  -- ★7 0173

  -- ★3 0175（X13-I ②・便 SH-UI-a A-1）: 就業規則に減給の定めがある（雇用のノルマ未達の懲戒減給の提案を出す）＝boolean・既定 false＝欠損時
  if p_patch ? 'sys_wage_cut_rule' then
    if jsonb_typeof(p_patch->'sys_wage_cut_rule') <> 'boolean' then raise exception 'bad type'; end if;
    v_wcr := (p_patch->>'sys_wage_cut_rule')::boolean;
    v_before   := v_before || jsonb_build_object('sys_wage_cut_rule', coalesce((v_settings->>'sys_wage_cut_rule')::boolean, false));
    v_after    := v_after  || jsonb_build_object('sys_wage_cut_rule', v_wcr);
    v_settings := jsonb_set(v_settings, '{sys_wage_cut_rule}', to_jsonb(v_wcr), true);
  end if;
  -- ★3 0175（裁定404）: 達成ボーナス多段の計算＝max（到達した最上段のみ・既定＝欠損時）／sum（到達した全段の合計）
  if p_patch ? 'bonus_tier_mode' then
    if jsonb_typeof(p_patch->'bonus_tier_mode') <> 'string' then raise exception 'bad type'; end if;
    v_btm := p_patch->>'bonus_tier_mode';
    if v_btm is null or v_btm not in ('max','sum') then raise exception 'bad bonus_tier_mode'; end if;
    v_before   := v_before || jsonb_build_object('bonus_tier_mode', coalesce(v_settings->>'bonus_tier_mode', 'max'));
    v_after    := v_after  || jsonb_build_object('bonus_tier_mode', v_btm);
    v_settings := jsonb_set(v_settings, '{bonus_tier_mode}', to_jsonb(v_btm), true);
  end if;
  -- ★3 0175（裁定409）: 複数指名の卓の売上の分け方＝prorate（伝票ごとの分配率・既定＝欠損時）／equal（指名した全員で等分＝cast_sales_aggregate が ratio_weight>0 を 1 と読む）
  if p_patch ? 'sales_split' then
    if jsonb_typeof(p_patch->'sales_split') <> 'string' then raise exception 'bad type'; end if;
    v_split := p_patch->>'sales_split';
    if v_split is null or v_split not in ('prorate','equal') then raise exception 'bad sales_split'; end if;
    v_before   := v_before || jsonb_build_object('sales_split', coalesce(v_settings->>'sales_split', 'prorate'));
    v_after    := v_after  || jsonb_build_object('sales_split', v_split);
    v_settings := jsonb_set(v_settings, '{sales_split}', to_jsonb(v_split), true);
  end if;
  -- ★3 0175（裁定405）: 店の既定 pt 付与ルール（新規プランがコピーする）＝object（pt_rules_check と同じ形）
  if p_patch ? 'pt_rules_default' then
    if jsonb_typeof(p_patch->'pt_rules_default') <> 'object' then raise exception 'bad type'; end if;
    v_ptr := p_patch->'pt_rules_default';
    perform public.pt_rules_check(v_ptr);
    v_before   := v_before || jsonb_build_object('pt_rules_default', coalesce(v_settings->'pt_rules_default', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('pt_rules_default', v_ptr);
    v_settings := jsonb_set(v_settings, '{pt_rules_default}', v_ptr, true);
  end if;

  -- ★8 0175（398 打刻設定＝BZ-R）: 列側 8 キー。判定は TS（route /api/punch/self）・DB は値の形だけ見る（BANZEN と同じ）
  if p_patch ? 'punch_enforce' then
    if jsonb_typeof(p_patch->'punch_enforce') <> 'boolean' then raise exception 'bad type'; end if;
    v_penf := (p_patch->>'punch_enforce')::boolean;
    v_before := v_before || jsonb_build_object('punch_enforce', v_store.punch_enforce);
    v_after  := v_after  || jsonb_build_object('punch_enforce', v_penf);
  end if;
  if p_patch ? 'punch_restrict_mode' then
    if jsonb_typeof(p_patch->'punch_restrict_mode') <> 'string' then raise exception 'bad type'; end if;
    v_pmode := p_patch->>'punch_restrict_mode';
    if v_pmode is null or v_pmode not in ('gps','ip','either','both','tablet') then raise exception 'bad punch_restrict_mode'; end if;
    v_before := v_before || jsonb_build_object('punch_restrict_mode', v_store.punch_restrict_mode);
    v_after  := v_after  || jsonb_build_object('punch_restrict_mode', v_pmode);
  end if;
  if p_patch ? 'punch_lat' then
    if jsonb_typeof(p_patch->'punch_lat') not in ('number','null') then raise exception 'bad type'; end if;
    v_plat := (p_patch->>'punch_lat')::double precision;
    if v_plat is not null and (v_plat < -90 or v_plat > 90) then raise exception 'bad punch_lat'; end if;
    v_before := v_before || jsonb_build_object('punch_lat', v_store.punch_lat);
    v_after  := v_after  || jsonb_build_object('punch_lat', v_plat);
  end if;
  if p_patch ? 'punch_lng' then
    if jsonb_typeof(p_patch->'punch_lng') not in ('number','null') then raise exception 'bad type'; end if;
    v_plng := (p_patch->>'punch_lng')::double precision;
    if v_plng is not null and (v_plng < -180 or v_plng > 180) then raise exception 'bad punch_lng'; end if;
    v_before := v_before || jsonb_build_object('punch_lng', v_store.punch_lng);
    v_after  := v_after  || jsonb_build_object('punch_lng', v_plng);
  end if;
  if p_patch ? 'punch_radius_m' then
    if jsonb_typeof(p_patch->'punch_radius_m') not in ('number','null') then raise exception 'bad type'; end if;
    v_prad := (p_patch->>'punch_radius_m')::numeric;
    if v_prad is not null and (v_prad <> floor(v_prad) or v_prad < 10 or v_prad > 100000) then raise exception 'bad punch_radius_m'; end if;
    v_before := v_before || jsonb_build_object('punch_radius_m', v_store.punch_radius_m);
    v_after  := v_after  || jsonb_build_object('punch_radius_m', v_prad::int);
  end if;
  if p_patch ? 'punch_require_shift' then
    if jsonb_typeof(p_patch->'punch_require_shift') <> 'string' then raise exception 'bad type'; end if;
    v_preq := p_patch->>'punch_require_shift';
    if v_preq is null or v_preq not in ('off','warn','block') then raise exception 'bad punch_require_shift'; end if;
    v_before := v_before || jsonb_build_object('punch_require_shift', v_store.punch_require_shift);
    v_after  := v_after  || jsonb_build_object('punch_require_shift', v_preq);
  end if;
  -- ★8 0175（398）: 勤務時間の丸め＝単位 1／5／10／15／30 と方向。単位を 1 より大きくする・方向を変える＝同意版（punch_round_consent_version）必須→punch_round_consents に 1 行（append-only）
  if p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then
    v_prunit := coalesce((p_patch->>'punch_round_unit')::numeric, v_store.punch_round_unit);
    v_prmode := coalesce(p_patch->>'punch_round_mode', v_store.punch_round_mode);
    if p_patch ? 'punch_round_unit' and jsonb_typeof(p_patch->'punch_round_unit') <> 'number' then raise exception 'bad type'; end if;
    if p_patch ? 'punch_round_mode' and jsonb_typeof(p_patch->'punch_round_mode') <> 'string' then raise exception 'bad type'; end if;
    if v_prunit is null or v_prunit not in (1,5,10,15,30) then raise exception 'bad punch_round_unit'; end if;
    if v_prmode is null or v_prmode not in ('staff_favor','store_favor','nearest') then raise exception 'bad punch_round_mode'; end if;
    if v_prunit::int <> v_store.punch_round_unit or v_prmode <> v_store.punch_round_mode then
      v_pcv := nullif(trim(coalesce(p_patch->>'punch_round_consent_version', '')), '');
      if v_prunit > 1 and v_pcv is null then raise exception 'consent required'; end if;
      select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
      insert into public.punch_round_consents (org_id, store_id, changed_by, old_unit, old_mode, new_unit, new_mode, consent_version)
      values (v_org, p_store_id, v_actor, v_store.punch_round_unit, v_store.punch_round_mode, v_prunit::int, v_prmode, v_pcv);
      v_before := v_before || jsonb_build_object('punch_round_unit', v_store.punch_round_unit, 'punch_round_mode', v_store.punch_round_mode);
      v_after  := v_after  || jsonb_build_object('punch_round_unit', v_prunit::int, 'punch_round_mode', v_prmode, 'punch_round_consent_version', v_pcv);
    end if;
  end if;
  -- ★8 0175（398）: ハード×位置を使う方法は位置と半径が必須（BANZEN の保存検証を DB にも）。Wi-Fi の必須は UI（store_wifi_add は別 RPC）
  -- ★0201g（相談役 ■3d の訂正・2026-11-11／作り直し 2026-11-12 相談役）: ハードの保存の検査は patch が打刻のキー（punch_enforce・punch_restrict_mode・punch_lat・punch_lng・punch_radius_m）を含む保存だけ
  --   値＝patch にキーがあれば patch の値（明示の null も含む＝null で検査をすり抜けない）・無ければ店の今の値。restrict_mode が null は gps（punch_self_impl と同じ）
  --   方法ごとの必須＝ip：店の IP（punch_allow_ip）1 件以上／gps：位置（lat・lng）と半径／both：両方／either：IP 1 件以上か位置と半径（どちらも無ければ 'ip required'）／tablet：検査しない。ハードでなければ検査しない
  if p_patch ?| array['punch_enforce','punch_restrict_mode','punch_lat','punch_lng','punch_radius_m'] then
    v_chk_enf  := case when p_patch ? 'punch_enforce' then v_penf else v_store.punch_enforce end;
    v_chk_mode := coalesce(case when p_patch ? 'punch_restrict_mode' then v_pmode else v_store.punch_restrict_mode end, 'gps');
    v_chk_geo  := (case when p_patch ? 'punch_lat' then v_plat else v_store.punch_lat end) is not null
              and (case when p_patch ? 'punch_lng' then v_plng else v_store.punch_lng end) is not null
              and (case when p_patch ? 'punch_radius_m' then v_prad else v_store.punch_radius_m end) is not null;
    -- 店の IP は v_store に無い（読んだ列だけの record）＝行から読む（for update＝store_wifi_remove と同じ行の錠で順に並べる）
    select coalesce(cardinality(s2.punch_allow_ip), 0) > 0 into v_chk_ip from public.stores s2 where s2.id = p_store_id for update;
    if coalesce(v_chk_enf, false) then
      if v_chk_mode in ('ip','both') and not v_chk_ip then raise exception 'ip required'; end if;
      if v_chk_mode = 'either' and not v_chk_ip and not v_chk_geo then raise exception 'ip required'; end if;
      if v_chk_mode in ('gps','both') and not v_chk_geo then raise exception 'range required'; end if;
    end if;
  end if;

  -- ★11 0175 v2（CN-R ②）: 卓種別のサービス率＝object {"VIP":35}（席種 卓／カウンター／VIP・0〜100 の整数・無い席種は service_rate）＝列側。checks への凍結は開卓時に席種で選ぶ（check_open＝P175）
  if p_patch ? 'service_rate_by_seat' then
    if jsonb_typeof(p_patch->'service_rate_by_seat') <> 'object' then raise exception 'bad type'; end if;
    v_srs := p_patch->'service_rate_by_seat';
    for v_jk in select jsonb_object_keys(v_srs) loop
      if v_jk not in ('卓','カウンター','VIP') or jsonb_typeof(v_srs->v_jk) <> 'number' then raise exception 'bad service_rate_by_seat'; end if;
      if (v_srs->>v_jk)::numeric < 0 or (v_srs->>v_jk)::numeric > 100 or (v_srs->>v_jk)::numeric <> floor((v_srs->>v_jk)::numeric) then raise exception 'bad service_rate_by_seat'; end if;
    end loop;
    v_before := v_before || jsonb_build_object('service_rate_by_seat', v_store.service_rate_by_seat);
    v_after  := v_after  || jsonb_build_object('service_rate_by_seat', v_srs);
  end if;
  -- ★11 0175 v2（CN-R ③）: 支払方法による割引＝object {cash, card, emoney, other}（%・0〜100・小数 1 桁・393 の pay_fee_rates の裏返し＝別キー）。check_pay が cash 等で割引行（fee_kind 'pay_discount'）を立てる
  if p_patch ? 'pay_discount_rates' then
    if jsonb_typeof(p_patch->'pay_discount_rates') <> 'object' then raise exception 'bad type'; end if;
    v_pdr := p_patch->'pay_discount_rates';
    for v_jk in select jsonb_object_keys(v_pdr) loop
      if v_jk not in ('cash','card','emoney','other') or jsonb_typeof(v_pdr->v_jk) <> 'number' then raise exception 'bad pay_discount_rates'; end if;
      if (v_pdr->>v_jk)::numeric < 0 or (v_pdr->>v_jk)::numeric > 100 or (v_pdr->>v_jk)::numeric <> round((v_pdr->>v_jk)::numeric, 1) then raise exception 'bad pay_discount_rates'; end if;
    end loop;
    v_before   := v_before || jsonb_build_object('pay_discount_rates', coalesce(v_settings->'pay_discount_rates', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('pay_discount_rates', v_pdr);
    v_settings := jsonb_set(v_settings, '{pay_discount_rates}', v_pdr, true);
  end if;
  -- ★11 0175 v2（CN-R ⑨）: ドリンクバック（本数）の店スイッチ＝既定 true。false＝設定項目・レジの「誰のドリンクか」を出さず、ドリンクは小計の一部として指名種別の率で返る
  if p_patch ? 'sys_drink_count_back' then
    if jsonb_typeof(p_patch->'sys_drink_count_back') <> 'boolean' then raise exception 'bad type'; end if;
    v_sdcb := (p_patch->>'sys_drink_count_back')::boolean;
    v_before   := v_before || jsonb_build_object('sys_drink_count_back', coalesce((v_settings->>'sys_drink_count_back')::boolean, true));
    v_after    := v_after  || jsonb_build_object('sys_drink_count_back', v_sdcb);
    v_settings := jsonb_set(v_settings, '{sys_drink_count_back}', to_jsonb(v_sdcb), true);
  end if;
  -- ★11 0175 v2（CN-R ⑩）: 「売上小計」の範囲＝due（今＝サ料込・丸め後・手数料除く）／pre_tax_service（税サ前・割引前・セット含む）＋指名料を含む（既定 true）
  if p_patch ? 'sales_subtotal_mode' then
    if jsonb_typeof(p_patch->'sales_subtotal_mode') <> 'string' then raise exception 'bad type'; end if;
    v_ssm := p_patch->>'sales_subtotal_mode';
    if v_ssm is null or v_ssm not in ('due','pre_tax_service') then raise exception 'bad sales_subtotal_mode'; end if;
    v_before   := v_before || jsonb_build_object('sales_subtotal_mode', coalesce(v_settings->>'sales_subtotal_mode', 'due'));
    v_after    := v_after  || jsonb_build_object('sales_subtotal_mode', v_ssm);
    v_settings := jsonb_set(v_settings, '{sales_subtotal_mode}', to_jsonb(v_ssm), true);
  end if;
  if p_patch ? 'sales_subtotal_includes_shimei' then
    if jsonb_typeof(p_patch->'sales_subtotal_includes_shimei') <> 'boolean' then raise exception 'bad type'; end if;
    v_ssis := (p_patch->>'sales_subtotal_includes_shimei')::boolean;
    v_before   := v_before || jsonb_build_object('sales_subtotal_includes_shimei', coalesce((v_settings->>'sales_subtotal_includes_shimei')::boolean, true));
    v_after    := v_after  || jsonb_build_object('sales_subtotal_includes_shimei', v_ssis);
    v_settings := jsonb_set(v_settings, '{sales_subtotal_includes_shimei}', to_jsonb(v_ssis), true);
  end if;
  -- ★11 0175 v2（CN-R ⑳ 週払い）: settlement_cycle 'weekly' のときの締日（曜日 0〜6）と支払日（締日から n 日後 0〜31）。monthly は pay_day（既存）
  if p_patch ? 'settlement_week_close_dow' then
    if jsonb_typeof(p_patch->'settlement_week_close_dow') <> 'number' then raise exception 'bad type'; end if;
    v_wcd := (p_patch->>'settlement_week_close_dow')::numeric;
    if v_wcd <> floor(v_wcd) or v_wcd < 0 or v_wcd > 6 then raise exception 'bad settlement_week_close_dow'; end if;
    v_before   := v_before || jsonb_build_object('settlement_week_close_dow', v_settings->'settlement_week_close_dow');
    v_after    := v_after  || jsonb_build_object('settlement_week_close_dow', v_wcd::int);
    v_settings := jsonb_set(v_settings, '{settlement_week_close_dow}', to_jsonb(v_wcd::int), true);
  end if;
  if p_patch ? 'settlement_pay_days_after' then
    if jsonb_typeof(p_patch->'settlement_pay_days_after') <> 'number' then raise exception 'bad type'; end if;
    v_pda := (p_patch->>'settlement_pay_days_after')::numeric;
    if v_pda <> floor(v_pda) or v_pda < 0 or v_pda > 31 then raise exception 'bad settlement_pay_days_after'; end if;
    v_before   := v_before || jsonb_build_object('settlement_pay_days_after', v_settings->'settlement_pay_days_after');
    v_after    := v_after  || jsonb_build_object('settlement_pay_days_after', v_pda::int);
    v_settings := jsonb_set(v_settings, '{settlement_pay_days_after}', to_jsonb(v_pda::int), true);
  end if;
  -- ★11 0175 v2（CN-R ⑳ 日払いの上限）: 勤務時間で上限が変わる表＝array [{hours_min, cap}]（hours_min 昇順・cap 円・最大 10 段・空＝上限なし）。daily_pay_issue が p_worked_hours で読む
  -- ★24 0175 v2（裁定421 候補）: スタッフの割引・手数料カット＝0 承認制（既定）／1 上限内は即時／2 不可。上限＝staff_discount_cap（円・整数 ≥0）
  if p_patch ? 'sys_staff_discount' then
    if jsonb_typeof(p_patch->'sys_staff_discount') <> 'number' then raise exception 'bad type'; end if;
    v_ssd := (p_patch->>'sys_staff_discount')::numeric;
    if v_ssd <> floor(v_ssd) or v_ssd < 0 or v_ssd > 2 then raise exception 'bad sys_staff_discount'; end if;
    v_before   := v_before || jsonb_build_object('sys_staff_discount', v_settings->'sys_staff_discount');
    v_after    := v_after  || jsonb_build_object('sys_staff_discount', v_ssd::int);
    v_settings := jsonb_set(v_settings, '{sys_staff_discount}', to_jsonb(v_ssd::int), true);
  end if;
  if p_patch ? 'staff_discount_cap' then
    if jsonb_typeof(p_patch->'staff_discount_cap') <> 'number' then raise exception 'bad type'; end if;
    v_sdc := (p_patch->>'staff_discount_cap')::numeric;
    if v_sdc <> floor(v_sdc) or v_sdc < 0 or v_sdc > 10000000 then raise exception 'bad staff_discount_cap'; end if;
    v_before   := v_before || jsonb_build_object('staff_discount_cap', v_settings->'staff_discount_cap');
    v_after    := v_after  || jsonb_build_object('staff_discount_cap', v_sdc::int);
    v_settings := jsonb_set(v_settings, '{staff_discount_cap}', to_jsonb(v_sdc::int), true);
  end if;
  -- ★25 0175 v2（裁定420）: キャストのレジ使用＝0 OFF／1 注文のみ／2 会計まで（旧 cast_register_enabled は互換で残す＝set_store_cast_register が両方を書く）
  if p_patch ? 'sys_cast_register' then
    if jsonb_typeof(p_patch->'sys_cast_register') <> 'number' then raise exception 'bad type'; end if;
    v_scr := (p_patch->>'sys_cast_register')::numeric;
    if v_scr <> floor(v_scr) or v_scr < 0 or v_scr > 2 then raise exception 'bad sys_cast_register'; end if;
    v_before   := v_before || jsonb_build_object('sys_cast_register', v_settings->'sys_cast_register');   -- ★0200（裁定473）: 旧キー cast_register_enabled は廃止（書かない・消す）
    v_after    := v_after  || jsonb_build_object('sys_cast_register', v_scr::int);
    v_settings := jsonb_set(v_settings, '{sys_cast_register}', to_jsonb(v_scr::int), true) - 'cast_register_enabled';
  end if;
  -- ★27 0175 v2（裁定423 候補）: キオスクで使える機能＝{punch, register, shift}（boolean・無いキーは true）・無操作で自動ロックする秒数（60〜900・既定 180）
  if p_patch ? 'kiosk_features' then
    if jsonb_typeof(p_patch->'kiosk_features') <> 'object' then raise exception 'bad type'; end if;
    v_kf := p_patch->'kiosk_features';
    if exists (select 1 from jsonb_each(v_kf) e where e.key not in ('punch','register','shift','inventory','report') or jsonb_typeof(e.value) <> 'boolean') then raise exception 'bad kiosk_features'; end if;   -- ★0201o（相談役 D）: inventory・report を足す（無い鍵は今までどおり）
    v_before   := v_before || jsonb_build_object('kiosk_features', v_settings->'kiosk_features');
    v_after    := v_after  || jsonb_build_object('kiosk_features', v_kf);
    v_settings := jsonb_set(v_settings, '{kiosk_features}', v_kf, true);
  end if;
  if p_patch ? 'kiosk_idle_sec' then
    if jsonb_typeof(p_patch->'kiosk_idle_sec') <> 'number' then raise exception 'bad type'; end if;
    v_kis := (p_patch->>'kiosk_idle_sec')::numeric;
    if v_kis <> floor(v_kis) or v_kis < 60 or v_kis > 900 then raise exception 'bad kiosk_idle_sec'; end if;
    v_before   := v_before || jsonb_build_object('kiosk_idle_sec', v_settings->'kiosk_idle_sec');
    v_after    := v_after  || jsonb_build_object('kiosk_idle_sec', v_kis::int);
    v_settings := jsonb_set(v_settings, '{kiosk_idle_sec}', to_jsonb(v_kis::int), true);
  end if;
  if p_patch ? 'punch_mode' then   -- ★0197（裁定455 の 1）: 打刻の 3 択目＝'store' のとき punch_methods は無視（白名単は触らない）
    if jsonb_typeof(p_patch->'punch_mode') <> 'string' then raise exception 'bad type'; end if;
    v_pmd := p_patch->>'punch_mode';
    if v_pmd is null or v_pmd not in ('punch','store') then raise exception 'bad punch_mode'; end if;
    v_before   := v_before || jsonb_build_object('punch_mode', coalesce(v_settings->>'punch_mode', 'punch'));
    v_after    := v_after  || jsonb_build_object('punch_mode', v_pmd);
    v_settings := jsonb_set(v_settings, '{punch_mode}', to_jsonb(v_pmd), true);
  end if;
  if p_patch ? 'register_window_before_min' then   -- ★0197（裁定455 の 5）: 確定シフトの開始の何分前からレジを開けるか
    if jsonb_typeof(p_patch->'register_window_before_min') <> 'number' then raise exception 'bad type'; end if;
    v_rwb := (p_patch->>'register_window_before_min')::numeric;
    if v_rwb <> floor(v_rwb) or v_rwb < 0 or v_rwb > 240 then raise exception 'bad register_window_before_min'; end if;
    v_before   := v_before || jsonb_build_object('register_window_before_min', v_settings->'register_window_before_min');
    v_after    := v_after  || jsonb_build_object('register_window_before_min', v_rwb::int);
    v_settings := jsonb_set(v_settings, '{register_window_before_min}', to_jsonb(v_rwb::int), true);
  end if;
  if p_patch ? 'register_window_after_min' then   -- ★0197（裁定455 の 5）: 終了の何分後まで
    if jsonb_typeof(p_patch->'register_window_after_min') <> 'number' then raise exception 'bad type'; end if;
    v_rwa := (p_patch->>'register_window_after_min')::numeric;
    if v_rwa <> floor(v_rwa) or v_rwa < 0 or v_rwa > 240 then raise exception 'bad register_window_after_min'; end if;
    v_before   := v_before || jsonb_build_object('register_window_after_min', v_settings->'register_window_after_min');
    v_after    := v_after  || jsonb_build_object('register_window_after_min', v_rwa::int);
    v_settings := jsonb_set(v_settings, '{register_window_after_min}', to_jsonb(v_rwa::int), true);
  end if;
  if p_patch ? 'kiosk_person_idle_minutes' then   -- ★0192 M-49（kiosk_idle_sec と同型）
    if jsonb_typeof(p_patch->'kiosk_person_idle_minutes') <> 'number' then raise exception 'bad type'; end if;
    v_kpi := (p_patch->>'kiosk_person_idle_minutes')::numeric;
    if v_kpi <> floor(v_kpi) or v_kpi < 1 or v_kpi > 120 then raise exception 'bad kiosk_person_idle_minutes'; end if;
    v_before   := v_before || jsonb_build_object('kiosk_person_idle_minutes', v_settings->'kiosk_person_idle_minutes');
    v_after    := v_after  || jsonb_build_object('kiosk_person_idle_minutes', v_kpi::int);
    v_settings := jsonb_set(v_settings, '{kiosk_person_idle_minutes}', to_jsonb(v_kpi::int), true);
  end if;
  -- ★0291（食い違い 134）: daily_pay_cap_tiers の検証の塊を外した（白名単に無い鍵は上の柵で断る）

  -- ★0191（便 OB-2 ⑤）: 初期設定 v5 の器なし 5 項目（settings_json）
  if p_patch ? 'kind_back_rate' then
    if jsonb_typeof(p_patch->'kind_back_rate') <> 'object' then raise exception 'bad type'; end if;
    v_kbr := p_patch->'kind_back_rate';
    if exists (select 1 from jsonb_each(v_kbr) e where e.key not in ('hon','jonai','free') or jsonb_typeof(e.value) <> 'number' or (e.value::text)::numeric < 0 or (e.value::text)::numeric > 100 or (e.value::text)::numeric <> floor((e.value::text)::numeric)) then raise exception 'bad kind_back_rate'; end if;
    v_before   := v_before || jsonb_build_object('kind_back_rate', coalesce(v_settings->'kind_back_rate', '{}'::jsonb));
    v_after    := v_after  || jsonb_build_object('kind_back_rate', v_kbr);
    v_settings := jsonb_set(v_settings, '{kind_back_rate}', v_kbr, true);
  end if;
  if p_patch ? 'withholding_default_cast' then
    if jsonb_typeof(p_patch->'withholding_default_cast') <> 'string' then raise exception 'bad type'; end if;
    v_wdc := p_patch->>'withholding_default_cast';
    if v_wdc is null or v_wdc not in ('hostess','none') then raise exception 'bad withholding_default_cast'; end if;
    v_before   := v_before || jsonb_build_object('withholding_default_cast', coalesce(v_settings->>'withholding_default_cast', 'hostess'));
    v_after    := v_after  || jsonb_build_object('withholding_default_cast', v_wdc);
    v_settings := jsonb_set(v_settings, '{withholding_default_cast}', to_jsonb(v_wdc), true);
  end if;
  if p_patch ? 'withholding_default_staff' then
    if jsonb_typeof(p_patch->'withholding_default_staff') <> 'string' then raise exception 'bad type'; end if;
    v_wds := p_patch->>'withholding_default_staff';
    if v_wds is null or v_wds not in ('none','other_204') then raise exception 'bad withholding_default_staff'; end if;
    v_before   := v_before || jsonb_build_object('withholding_default_staff', coalesce(v_settings->>'withholding_default_staff', 'none'));
    v_after    := v_after  || jsonb_build_object('withholding_default_staff', v_wds);
    v_settings := jsonb_set(v_settings, '{withholding_default_staff}', to_jsonb(v_wds), true);
  end if;
  if p_patch ? 'cash_float_default' then
    if jsonb_typeof(p_patch->'cash_float_default') <> 'number' then raise exception 'bad type'; end if;
    v_cfd := (p_patch->>'cash_float_default')::numeric;
    if v_cfd <> floor(v_cfd) or v_cfd < 0 or v_cfd > 9999999 then raise exception 'bad cash_float_default'; end if;
    v_before   := v_before || jsonb_build_object('cash_float_default', coalesce(v_settings->'cash_float_default', '0'::jsonb));
    v_after    := v_after  || jsonb_build_object('cash_float_default', v_cfd::int);
    v_settings := jsonb_set(v_settings, '{cash_float_default}', to_jsonb(v_cfd::int), true);
  end if;
  if p_patch ? 'settlement_close_day' then
    if jsonb_typeof(p_patch->'settlement_close_day') <> 'number' then raise exception 'bad type'; end if;
    v_scd := (p_patch->>'settlement_close_day')::numeric;
    if v_scd not in (15, 20, 25, 31) then raise exception 'bad settlement_close_day'; end if;
    v_before   := v_before || jsonb_build_object('settlement_close_day', coalesce(v_settings->'settlement_close_day', '31'::jsonb));
    v_after    := v_after  || jsonb_build_object('settlement_close_day', v_scd::int);
    v_settings := jsonb_set(v_settings, '{settlement_close_day}', to_jsonb(v_scd::int), true);
  end if;

  -- ★0199（裁定459・M-114）: LINE 通知の種類ごとの ON／OFF＝settings_json.line_notify＝{notice, shift_published, shift_changed, remind} の boolean だけ（client の lib/nox/line/notify-kinds.ts と同じ鍵名）。
  --   知らない鍵／boolean 以外／object 以外＝'bad line_notify'。送られた object で置換（鍵の欠けは client の既定＝お知らせだけ ON）。DB 既定値なし。
  if p_patch ? 'line_notify' then
    if jsonb_typeof(p_patch->'line_notify') <> 'object' then raise exception 'bad line_notify'; end if;
    for v_jk in select jsonb_object_keys(p_patch->'line_notify') loop
      if v_jk not in ('notice','shift_published','shift_changed','remind') or jsonb_typeof(p_patch->'line_notify'->v_jk) <> 'boolean' then raise exception 'bad line_notify'; end if;
    end loop;
    v_before   := v_before || jsonb_build_object('line_notify', coalesce(v_settings->'line_notify', 'null'::jsonb));
    v_after    := v_after  || jsonb_build_object('line_notify', p_patch->'line_notify');
    v_settings := jsonb_set(v_settings, '{line_notify}', p_patch->'line_notify', true);
  end if;

  -- ★0200（裁定473・M-131）: 会計できる卓＝cast_register_scope＝'all'（既定＝全卓）／'own'（自分が着卓中／指名されている卓だけ）。キャストの RPC と RLS は auth_cast_check_allowed で判定
  if p_patch ? 'cast_register_scope' then
    if jsonb_typeof(p_patch->'cast_register_scope') <> 'string' then raise exception 'bad type'; end if;
    v_scope := p_patch->>'cast_register_scope';
    if v_scope is null or v_scope not in ('all','own') then raise exception 'bad cast_register_scope'; end if;
    v_before   := v_before || jsonb_build_object('cast_register_scope', coalesce(v_settings->>'cast_register_scope', ''));
    v_after    := v_after  || jsonb_build_object('cast_register_scope', v_scope);
    v_settings := jsonb_set(v_settings, '{cast_register_scope}', to_jsonb(v_scope), true);
  end if;

  -- ── 1 回で書く（patch に無い列は現値のまま） ──────────
  -- ★0201c（裁定480 の 1）: 体験入店の条件＝体入の時給（trial_wage）・体入中のバック（trial_back＝same＝本採用の既定プランと同じ／none＝なし）。日数は既存の trial_guarantee_days（出勤日数として読む＝裁定480 の 4）・本採用時のプランは既存の default_plan_id。
  if p_patch ? 'trial_wage' then
    if jsonb_typeof(p_patch->'trial_wage') <> 'number' then raise exception 'bad type'; end if;
    v_trw := (p_patch->>'trial_wage')::numeric;
    if v_trw <> floor(v_trw) or v_trw < 0 or v_trw > 100000 then raise exception 'bad trial_wage'; end if;
    v_before   := v_before || jsonb_build_object('trial_wage', v_settings->'trial_wage');
    v_after    := v_after  || jsonb_build_object('trial_wage', v_trw::int);
    v_settings := jsonb_set(v_settings, '{trial_wage}', to_jsonb(v_trw::int), true);
  end if;
  if p_patch ? 'trial_back' then
    if jsonb_typeof(p_patch->'trial_back') <> 'string' then raise exception 'bad type'; end if;
    v_trb := p_patch->>'trial_back';
    if v_trb is null or v_trb not in ('same','none') then raise exception 'bad trial_back'; end if;
    v_before   := v_before || jsonb_build_object('trial_back', coalesce(v_settings->>'trial_back', ''));
    v_after    := v_after  || jsonb_build_object('trial_back', v_trb);
    v_settings := jsonb_set(v_settings, '{trial_back}', to_jsonb(v_trb), true);
  end if;
  -- ★0201f（裁定483）: マイナンバーの廃棄の候補の年数＝お店の運用の目安（法律の決まりとしては見せない）・整数 1〜20・既定 7（cast_mynumber_discard_candidates が読む）
  if p_patch ? 'mynumber_retention_years' then
    if jsonb_typeof(p_patch->'mynumber_retention_years') <> 'number' then raise exception 'bad type'; end if;
    v_myret := (p_patch->>'mynumber_retention_years')::numeric;
    if v_myret <> floor(v_myret) or v_myret < 1 or v_myret > 20 then raise exception 'bad mynumber_retention_years'; end if;
    v_before   := v_before || jsonb_build_object('mynumber_retention_years', coalesce(nullif(trim(v_settings->>'mynumber_retention_years'), '')::int, 7));
    v_after    := v_after  || jsonb_build_object('mynumber_retention_years', v_myret::int);
    v_settings := jsonb_set(v_settings, '{mynumber_retention_years}', to_jsonb(v_myret::int), true);
  end if;

  -- ★0367（Agoora 12/25 の決め）: 打刻が「本人のスマホだけ」で判定方法が「店の端末のみ」＝打刻する所が 1 つも無い。この組になる保存を断る（どちらの順でも・打刻の 3 つのキーに触る保存だけ見る＝ほかの設定の保存は止めない）
  if p_patch ?| array['punch_methods','punch_mode','punch_restrict_mode']
     and coalesce(v_settings->>'punch_mode', 'punch') <> 'store'
     and coalesce((coalesce(v_punch, v_store.punch_methods)->>'self')::boolean, true)
     and not coalesce((coalesce(v_punch, v_store.punch_methods)->>'kiosk')::boolean, true)
     and coalesce(v_pmode, v_store.punch_restrict_mode, 'gps') = 'tablet' then raise exception 'punch method first'; end if;

  update public.stores set
    name               = case when p_patch ? 'name'               then v_name  else name end,
    short              = case when p_patch ? 'short'              then v_short else short end,
    ext_shimei_enabled = case when p_patch ? 'ext_shimei_enabled' then v_ext    else ext_shimei_enabled end,
    dohan_auto_hon     = case when p_patch ? 'dohan_auto_hon'     then v_dohan  else dohan_auto_hon end,
    invoice_registered_on = case when p_patch ? 'invoice_registered_on' then v_inv_on  else invoice_registered_on end,   -- ★2 0164
    pay_day            = case when p_patch ? 'pay_day'            then v_pay_day::int else pay_day end,                   -- ★2 0164
    tax_inclusive_display = case when p_patch ? 'tax_inclusive_display' then v_tax_inc else tax_inclusive_display end,   -- ★2 0164
    use_vip            = case when p_patch ? 'use_vip'            then v_use_vip else use_vip end,                        -- ★2 0164
    use_counter        = case when p_patch ? 'use_counter'        then v_use_ctr else use_counter end,                    -- ★2 0164
    payment_methods    = case when p_patch ? 'payment_methods'    then v_paym    else payment_methods end,                -- ★2 0164
    punch_methods      = case when p_patch ? 'punch_methods'      then v_punch   else punch_methods end,                  -- ★2 0164
    punch_enforce       = case when p_patch ? 'punch_enforce'       then v_penf  else punch_enforce end,                     -- ★8 0175（398）
    punch_restrict_mode = case when p_patch ? 'punch_restrict_mode' then v_pmode else punch_restrict_mode end,               -- ★8 0175
    punch_lat           = case when p_patch ? 'punch_lat'           then v_plat  else punch_lat end,                         -- ★8 0175
    punch_lng           = case when p_patch ? 'punch_lng'           then v_plng  else punch_lng end,                         -- ★8 0175
    punch_radius_m      = case when p_patch ? 'punch_radius_m'      then v_prad::int else punch_radius_m end,                -- ★8 0175
    punch_require_shift = case when p_patch ? 'punch_require_shift' then v_preq  else punch_require_shift end,               -- ★8 0175
    punch_round_unit    = case when p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then v_prunit::smallint else punch_round_unit end,   -- ★8 0175
    punch_round_mode    = case when p_patch ? 'punch_round_unit' or p_patch ? 'punch_round_mode' then v_prmode else punch_round_mode end,   -- ★8 0175
    service_rate_by_seat = case when p_patch ? 'service_rate_by_seat' then v_srs else service_rate_by_seat end,                      -- ★11 0175 v2（CN-R ②）
    settings_json      = v_settings
  where id = p_store_id;

  perform public.audit_log_write('set_store_profile', 'stores:' || p_store_id::text,
    v_before, v_after, p_store_id);
end $function$;

do $post$ declare r record; begin
  for r in select * from (values ('kiosk_punch', '1c24f2e178a8ed0b02af1e2a0f1d4c94'), ('staff_punch', 'e4f55f4ac5054a62f77cd478ac7e7e2f'), ('kiosk_break', '1a9bc0dade8540f8333f4ce001c3e696'), ('set_store_profile', 'c171083f974f0eddde55a1d8c805592d')) v(n, h) loop
    if (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) is distinct from r.h then raise exception '0367: % の当てた後の形が違う', r.n; end if;
    if (select not has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute') from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) then raise exception '0367: % の grant が変わった', r.n; end if;
  end loop;
  for r in select oid, proname, prosecdef from pg_proc where pronamespace = 'public'::regnamespace and proname in ('punch_self_only_of', 'staff_punch_self_impl', 'staff_break_self_impl') loop
    if not r.prosecdef or has_function_privilege('anon', r.oid, 'execute') or has_function_privilege('authenticated', r.oid, 'execute')
       or has_function_privilege('service_role', r.oid, 'execute') is distinct from (r.proname <> 'punch_self_only_of') then raise exception '0367: % の grant が違う', r.proname; end if;
  end loop;
  if exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and table_name = 'staff_punches' and grantee in ('anon', 'authenticated') and not (grantee = 'authenticated' and privilege_type = 'SELECT')) then raise exception '0367: staff_punches の grant が違う'; end if;
end $post$;

commit;
