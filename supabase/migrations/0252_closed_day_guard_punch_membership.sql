-- 0252_closed_day_guard_punch_membership（食い違い 62 の★2・★3・相談役 11/28 15:25 の決め＝起草と試走の台本まで・適用はしない・番号は仮）
--   翻訳元：本番の今（2026-11-28 15:17 の pg_get_functiondef＝docs/tmp/closed_day_punch_1128/live/）の shift_is_closed_day・reservation_is_closed_day（0186 が元）と punch_self_impl（0201 が元）。
--     前の md5(prosrc の CR 抜き)＝shift_is_closed_day 8c2434a2b03b5f1079dd31ae4c1de8a1／reservation_is_closed_day 54e0bb33ae89d29cec54dfd9048eb091／punch_self_impl 6c7e4d3a1cbc22ceabcfc2dc6e51f680。
--   中身：
--     ★2 休業日の関数 2 本の begin の最初に「自分の会社の店だけに返す柵」を足す（人＝auth_org_id()・店の端末＝auth_kiosk_org_id()）。
--        ほかの会社の人・有効な所属の無い人・JWT の無い呼び方（service_role・postgres の直呼び）・無い店の id は 'forbidden'。自分の会社の店（オーナー・店長・スタッフ・キャスト・店の端末）には前と同じ真偽。
--        この 2 本を本文で呼ぶ 12 本は、どれも呼ぶ行より前に同じ会社の照合を済ませている（callers.md）＝本物の道（人・端末）で止まる呼び手は無い。
--     ★3 punch_self_impl に「p_actor の人に有効な所属が 1 つも無ければ 'forbidden'」を 1 つ足す（本人のキャストを引いた直後）。条件は auth_org_id() と同じ（users.is_active かつ memberships.is_active）。
--        打刻の式・順序の検査（punch_seq_check）・位置の判定・記録の列・監査は 1 字も変えない。
--   足すのは 3 本に 5 行ずつ（注記 1 行＋文 4 行）だけ。署名・STABLE・SECURITY DEFINER・search_path は今と同じ。ACL は今と同じ文で言い直す
--     （2 本＝postgres・authenticated・service_role／punch_self_impl＝postgres・service_role だけ）。
--   表・列・ポリシー・ほかの関数は変えない。関数 528 → 528・表 133・ポリシー 152・会社 14（2026-11-28 15:17 に読んだ数＝当てる順で前に別の mig が入れば、事前確認と検証の数を取り直す）。
--   検証クエリ：0252_verify.sql（先頭は貼り先証明）。事前確認：0252_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

-- ═══ ★2-1 shift_is_closed_day（本番の今の本文＋柵の 5 行） ═══
CREATE OR REPLACE FUNCTION public.shift_is_closed_day(p_store_id uuid, p_date date)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_closed boolean; v_sp text;
begin
  -- ★0252（62 の★2）: 自分の会社の店だけに返す（人＝auth_org_id()・店の端末＝auth_kiosk_org_id()）
  if not exists (select 1 from public.stores s where s.id = p_store_id
                  and s.org_id = coalesce(public.auth_org_id(), public.auth_kiosk_org_id())) then
    raise exception 'forbidden';
  end if;
  -- ★0186 ★1（W-10 #10）: 特別日（臨時休業＝closed／特別営業＝open）を曜日の設定より先に見る
  select sd.kind into v_sp from public.store_special_days sd where sd.store_id = p_store_id and sd.day = p_date;
  if v_sp is not null then return v_sp = 'closed'; end if;
  select bh.is_closed into v_closed
  from public.store_business_hours bh
  where bh.store_id = p_store_id and bh.dow = extract(dow from p_date)::int;
  return coalesce(v_closed, false);
end $function$;
revoke execute on function public.shift_is_closed_day(uuid, date) from public, anon;
grant execute on function public.shift_is_closed_day(uuid, date) to authenticated;

-- ═══ ★2-2 reservation_is_closed_day（本番の今の本文＋柵の 5 行） ═══
CREATE OR REPLACE FUNCTION public.reservation_is_closed_day(p_store_id uuid, p_reserved_at timestamp with time zone)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_settings jsonb;
  v_cutoff   text;
  v_dow      int;
  v_closed   boolean;
  v_sp       text;
begin
  -- ★0252（62 の★2）: 自分の会社の店だけに返す（人＝auth_org_id()・店の端末＝auth_kiosk_org_id()）
  if not exists (select 1 from public.stores s where s.id = p_store_id
                  and s.org_id = coalesce(public.auth_org_id(), public.auth_kiosk_org_id())) then
    raise exception 'forbidden';
  end if;
  select s.settings_json into v_settings from public.stores s where s.id = p_store_id;
  v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  if v_cutoff !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then v_cutoff := '06:00'; end if;
  v_dow := extract(dow from (timezone('Asia/Tokyo', p_reserved_at) - (v_cutoff || ':00')::interval)::date)::int;
  -- ★0186 ★1（W-10 #10）: 特別日（その営業日）を曜日の設定より先に見る
  select sd.kind into v_sp from public.store_special_days sd
   where sd.store_id = p_store_id and sd.day = (timezone('Asia/Tokyo', p_reserved_at) - (v_cutoff || ':00')::interval)::date;
  if v_sp is not null then return v_sp = 'closed'; end if;
  select bh.is_closed into v_closed
  from public.store_business_hours bh
  where bh.store_id = p_store_id and bh.dow = v_dow;
  return coalesce(v_closed, false);
end $function$;
revoke execute on function public.reservation_is_closed_day(uuid, timestamp with time zone) from public, anon;
grant execute on function public.reservation_is_closed_day(uuid, timestamp with time zone) to authenticated;

-- ═══ ★3 punch_self_impl（本番の今の本文＋有効な所属の確かめの 5 行・service_role だけのまま） ═══
CREATE OR REPLACE FUNCTION public.punch_self_impl(p_actor uuid, p_type text, p_geo jsonb, p_okuri boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0201（裁定474）: p_actor＝route が確かめた本人の auth.uid・p_geo＝route の判定（within・evaluable・accuracy_pending・terminal_only・override_reason・within_schedule・ip・distance_m・gps_ok・ip_ok・reason・accuracy_m）。
--   柵＝本人のキャスト（有効）・本人のスマホ打刻 ON・打刻する店・順序（punch_seq_check）・ハード＝店の端末のみは 'terminal_only'・範囲外で理由なしは 'geofence_blocked'（理由ありは通して geo_override）・予定外 block の出勤は 'no shift'。
--   記録＝生の座標は残さない（BANZEN 0109）・IP は route がサーバーで取った値・判定当時の店の値は stores から写す。
declare
  v_cast record; v_st record; v_id uuid; v_okuri boolean;
  v_within boolean := coalesce((p_geo->>'within')::boolean, false);
  v_eval   boolean := coalesce((p_geo->>'evaluable')::boolean, false);
  v_pend   boolean := coalesce((p_geo->>'accuracy_pending')::boolean, false);
  v_term   boolean := coalesce((p_geo->>'terminal_only')::boolean, false);
  v_reason text := btrim(coalesce(p_geo->>'override_reason', ''));
  v_sched  boolean := (p_geo->>'within_schedule')::boolean;
  v_located boolean := coalesce((p_geo->>'located')::boolean, false);   -- 位置が取れた（緯度経度あり ∧ 誤差 ≤ 200m）＝route の判定
  v_gpsok  boolean := coalesce((p_geo->>'gps_ok')::boolean, false);
  v_ip     text := nullif(p_geo->>'ip', '');                             -- route がサーバーで取った IP（x-forwarded-for の先頭）
  v_ipok   boolean; v_mode text; v_code text;
  v_over   boolean := false;
begin
  if p_actor is null or p_geo is null or jsonb_typeof(p_geo) <> 'object' then raise exception 'bad args'; end if;
  if p_type is null or p_type not in ('in','out') then raise exception 'bad type'; end if;
  select c.id, c.org_id, c.store_id into v_cast
    from public.casts c join public.users u on u.id = c.user_id
   where u.auth_user_id = p_actor and u.is_active and c.is_active
   limit 1;
  if v_cast.id is null then raise exception 'forbidden'; end if;
  -- ★0252（62 の★3）: 有効な所属が 1 つも無い人は断る（auth_org_id() と同じ条件＝users.is_active かつ memberships.is_active を p_actor で見る）
  if not exists (select 1 from public.users u join public.memberships m on m.user_id = u.id and m.is_active
                  where u.auth_user_id = p_actor and u.is_active) then
    raise exception 'forbidden';
  end if;
  select s.punch_enforce, s.punch_require_shift, s.punch_restrict_mode, s.punch_lat, s.punch_lng, s.punch_radius_m, s.punch_allow_ip,
         coalesce((s.punch_methods->>'self')::boolean, true) self_on, coalesce(s.settings_json->>'punch_mode', 'punch') pm
    into v_st from public.stores s where s.id = v_cast.store_id;
  if v_st.pm = 'store' or not v_st.self_on then raise exception 'self disabled'; end if;
  -- ★相談役 11/10 作り直し②: 判定は lib/nox/punch/geofence.ts の decidePunch と同じ決まり。店の範囲（evaluable）と IP の一致はサーバーの値で再計算（route の申告に頼らない）
  v_mode := coalesce(v_st.punch_restrict_mode, 'gps');
  v_ipok := v_ip is not null and v_ip = any(coalesce(v_st.punch_allow_ip, '{}'::text[]));
  v_eval := case v_mode
              when 'gps'    then v_st.punch_lat is not null and v_st.punch_lng is not null and coalesce(v_st.punch_radius_m, 0) > 0
              when 'ip'     then coalesce(cardinality(v_st.punch_allow_ip), 0) > 0
              when 'both'   then v_st.punch_lat is not null and v_st.punch_lng is not null and coalesce(v_st.punch_radius_m, 0) > 0 and coalesce(cardinality(v_st.punch_allow_ip), 0) > 0
              when 'either' then (v_st.punch_lat is not null and v_st.punch_lng is not null and coalesce(v_st.punch_radius_m, 0) > 0) or coalesce(cardinality(v_st.punch_allow_ip), 0) > 0
              else false end;
  v_within := case v_mode when 'gps' then v_gpsok when 'ip' then v_ipok when 'both' then v_gpsok and v_ipok when 'either' then v_gpsok or v_ipok else false end;
  if coalesce(v_st.punch_enforce, false) then
    if v_term or v_mode = 'tablet' then raise exception 'terminal_only'; end if;   -- 店の端末のみ＝理由でも通さない
    if v_eval then
      if v_mode = 'gps' then
        if not v_located then v_code := 'geofence_unavailable';   -- 位置情報の許可拒否・取得失敗・精度不足＝範囲外と同じ
        elsif not v_within then v_code := 'geofence_blocked'; end if;
      elsif v_mode = 'ip' then
        if not v_within then v_code := 'geofence_blocked'; end if;   -- IP はサーバーで取る＝常に判定できる
      elsif v_mode = 'both' then
        -- ★相談役 11/11 作り直し⑤（裁定474 追補・Agoora 確定＝BANZEN と違える）: 両方＝IP は常に必須・位置は精度不足なら判定保留で通す（IP の不一致を保留で通さない）
        if not (v_ipok and (v_gpsok or v_pend)) then v_code := 'geofence_blocked'; end if;
      elsif not (v_within or v_pend) then
        v_code := 'geofence_blocked';   -- either＝BANZEN の decidePunch（精度不足は判定保留で通す）
      end if;
      if v_code is not null then
        if v_reason = '' then raise exception '%', v_code; end if;
        v_over := true;   -- 理由を書いて通す（記録に残す）
      end if;
    end if;
  end if;
  -- 予定外の打刻（出勤だけ・block は記録しない）
  -- ★相談役 11/11 作り直し④: block の出勤は within_schedule が true のときだけ通す（null＝route の渡し忘れも閉じる）
  if p_type = 'in' and coalesce(v_st.punch_require_shift, 'off') = 'block' and v_sched is not true then raise exception 'no shift'; end if;
  v_okuri := public.okuri_default_of(v_cast.store_id, p_type, p_okuri);
  perform public.punch_seq_check(v_cast.store_id, v_cast.id, p_type, now());
  insert into public.punches (org_id, store_id, cast_id, type, lat, lng, ip, source, okuri, within_geofence, geo_override, note,
                              within_schedule, geo_distance_m, geo_gps_ok, geo_ip_ok, geo_reason, geo_store_lat, geo_store_lng, geo_radius_m, geo_mode, geo_accuracy_m)
  values (v_cast.org_id, v_cast.store_id, v_cast.id, p_type, null, null, v_ip, 'self', v_okuri, case when v_eval then v_within end, v_over, case when v_over then left(v_reason, 200) else null end,
          case when coalesce(v_st.punch_require_shift, 'off') = 'off' or p_type <> 'in' then null else v_sched end,
          round((p_geo->>'distance_m')::numeric)::int, v_gpsok, v_ipok, left(coalesce(nullif(p_geo->>'reason', ''), v_code), 200),
          v_st.punch_lat, v_st.punch_lng, v_st.punch_radius_m, coalesce(v_st.punch_restrict_mode, 'gps'), round((p_geo->>'accuracy_m')::numeric)::int)
  returning id into v_id;
  perform public.audit_log_write_service(v_cast.org_id, (select u.id from public.users u where u.auth_user_id = p_actor), 'punch_self', 'punches:' || v_id::text, null,
    (select to_jsonb(p) - 'lat' - 'lng' from public.punches p where p.id = v_id), v_cast.store_id);
  -- ★相談役 11/11 作り直し③: 店の範囲が判定できない（v_eval false）ときは within_geofence を null（未判定）で記録・返す＝punch_self と揃える
  return jsonb_build_object('ok', true, 'punch_id', v_id, 'within_geofence', case when v_eval then v_within end, 'override', v_over);
end $function$;
revoke execute on function public.punch_self_impl(uuid, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.punch_self_impl(uuid, text, jsonb, boolean) to service_role;

commit;
