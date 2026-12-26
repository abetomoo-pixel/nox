-- 0369_kiosk_cast_pin_max_fail_draft（店の端末のキャストの打刻と休憩にも、店の設定の「連続失敗でロック」の回数を効かせる・12/25・開発の CC・番号は仮・当てない＝合図は相談役・試走もしない）
--   翻訳元：kiosk_punch（0201r）・kiosk_break（0214）。どちらも仮 0367 を当てた後の形が土台＝0367 の後に当てる。
--   訳：Agoora の決め（12/25 17:05）。今は、この 2 本のキャストの分だけ 5 回で決まっていて、店の設定（3〜10 回）が効かない。
--   変える所：
--     1. kiosk_punch：回数を stores.settings_json の pin_lock_max_fail から読む（5 と書いた 3 か所を v_max に）
--     2. kiosk_break：キャストだけ 5 だった式を、スタッフと同じ店の設定に
--   変えない所：止まる時間（もう設定が効いている）・設定が無い店は 5 回のまま・スタッフの分・PIN の照合・今の失敗の数（cast_pin.fail_count）・grant・給与とお金の式。
--   数：関数・表・ポリシーは増えない（作り直しだけ）。
-- 検証クエリ（読むだけ）：S2/検証_0369_kiosk_cast_pin_max_fail_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0369_kiosk_cast_pin_max_fail_draft_役.sql
begin;
set local lock_timeout = '10s';

do $pre$ declare r record; begin
  for r in select * from (values ('kiosk_punch', '1c24f2e178a8ed0b02af1e2a0f1d4c94'), ('kiosk_break', '1a9bc0dade8540f8333f4ce001c3e696')) v(n, h) loop
    if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) <> 1
       or (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) is distinct from r.h then raise exception '0369: % の中身が土台（0367 の後の形）と違う', r.n; end if;
  end loop;
end $pre$;

-- kiosk_punch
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
  v_max      integer;  -- ★0369: 続けて間違えてよい回数＝店の設定 pin_lock_max_fail（無い店は 5 回＝今のまま）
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
  v_max  := coalesce(nullif(trim(coalesce((select s.settings_json from public.stores s where s.id = v_device.store_id), '{}'::jsonb)->>'pin_lock_max_fail'), '')::int, 5);   -- ★0369: kiosk_login・staff_punch と同じ読み方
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
    if v_newfail >= v_max then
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
                          'locked', v_newfail >= v_max),
       v_ip);
    if v_newfail >= v_max then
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

-- kiosk_break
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
  v_max  := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'pin_lock_max_fail'), '')::int, 5);   -- ★0369: キャストもスタッフも店の設定（無い店は 5 回）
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

do $post$ declare r record; begin
  for r in select * from (values ('kiosk_punch', '863adbcc4b2cef6814a0e0f32962d928'), ('kiosk_break', '4a9e9ec91414c8a49b5742458a64005d')) v(n, h) loop
    if (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) is distinct from r.h then raise exception '0369: % の当てた後の形が違う', r.n; end if;
    if (select not prosecdef or not has_function_privilege('authenticated', oid, 'execute') or has_function_privilege('anon', oid, 'execute') from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) then raise exception '0369: % の grant が変わった', r.n; end if;
  end loop;
end $post$;

commit;
