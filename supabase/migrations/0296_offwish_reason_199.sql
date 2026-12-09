-- 0296_offwish_reason_199（小さい物 版 2・食い違い 199・12/8 夜の決め「休みの希望の日は、選ぶ時に理由を求める形に直す」・載せ直しの担当の下書き＝当てない・合図は相談役）
--   画面（app/(manage)/shift/shift-add-form.tsx）が休みの希望の日を押しても選ばず、理由（「それでも登録」）を求めて override_reason で送る。今の 2 関数は理由を出勤不可と定休日の日にしか残さない＝休みの希望の日の理由が消える。
--   中身：shift_set と shift_bulk_set_daily が、休みの希望（shift_wishes の pending・kind 'off' か時刻なし）のある日にも override_reason を残す。断りは足さない（自動の配置・写し・希望の取り込みの道は今のまま）。
--   翻訳元：本番の今（shift_set md5 727ff2c94d44d444ab2e5498391bb6f5＝0183・shift_bulk_set_daily md5 03cd1647651c43bf7763d24f52d92a8b＝0183）＝docs/tmp/plan_1203/SM/v2_1208/live/fn。
--   数：関数 567・表 141・ポリシー 162 のまま（CREATE OR REPLACE 2 本・ACL は今のまま・増える名前は無い）。前提＝E-3 版 2・F 版 2・T 版 2・小さい物の 0294・0295 の後。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ 1 shift_set（0183 の本文の上）═══
CREATE OR REPLACE FUNCTION public.shift_set(p_id uuid, p_cast_id uuid, p_date date, p_start_hm text, p_end_hm text, p_status text, p_override_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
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

-- ═══ 2 shift_bulk_set_daily（0183 の本文の上）═══
CREATE OR REPLACE FUNCTION public.shift_bulk_set_daily(p_cast_id uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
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

commit;
