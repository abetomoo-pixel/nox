-- 0272_bundle_s（束 S＝束 N2 の mig・0271 の次）。積まない・当てない（下書き 12/3 束 N2 の起草の CC）
--   版 2（12/3 14:30 相談役）：reservation_request_guest に 280 の柵・事前確認の info を店の種類の別に。版 1＝0272_bundle_s_v1.sql。
--   決め：裁定573（2026-12-03 09:07）の 573-4（61）・573-5（177）・B13 の 280・250・Agoora 12/3 の 249 の残り（記録の時の額）・裁定511-20 の DB 側（333 の柵＝相談役 12/3 14:05）。
--   読み：docs/tmp/b13_1202/B13.md（束 S の節）・docs/tmp/plan_1203/ORDER.md 7 節・docs/tmp/q_1203/fix_rest/README.md 3 節・docs/tmp/plan_1203/N2/README.md。
--   中身：関数 8 本の作り直し（版 2＝reservation_request_guest を足した）（同じ署名・CREATE OR REPLACE）＋表 withholding_payments に列 1（recorded_withholding bigint・null 可＝前の行は null）。
--         新しい関数・表・ポリシーは無い。RLS・auth_*・grant は変えない（ACL は最後の文をそのまま戻す）。
--   翻訳元（最後の定義・md5 は md5(prosrc の CR 抜き)）：
--     pricing_resolve_core＝本番の pg_get_functiondef（live/）（前 4779acc3dd306e60adb8ece6c52c4089 → 後 94f00fb5388335b57051b9c2ec9def72）
--     punch_self_impl＝本番の pg_get_functiondef（live/）（前 45fd25f98193d8c692700c5168e67e22 → 後 c7413c7dd7be48da34391ea4677d6d2f）
--     drink_claim_submit＝本番の pg_get_functiondef（live/）（前 43d95cf8d277a71be59019b8b32b651c → 後 40bd109daccff10245383c15e8ac7962）
--     punch_correction_request＝本番の pg_get_functiondef（live/）（前 2588fd86584f64549e1345c2026622db → 後 5e2d0b10609564d3b539b047e315a591）
--     reservation_request＝本番の pg_get_functiondef（live/）（前 dcadd306c224eac6ab06a64ba892d8a5 → 後 88bf8a680af6098ff5242b918fe6dc92）
--     reservation_request_guest＝本番の pg_get_functiondef（live/）（前 f34ff4bbde3c6af3a0555020d601cffd → 後 850e15a27f0ed6bde5b402d7ac7fc561）
--     withholding_payment_record＝本番の pg_get_functiondef（live/）（前 79ab34611cffbadd57b94f9252c908e9 → 後 f9e9c775de8fef0fed32be07f7b20b33）
--     set_pricing_rule＝本番の pg_get_functiondef（live/）（前 784aad8facfd0ceb936624b68f0a59fd → 後 7c81c037cc142127c633886ce13af71f）
--     ★本番の pg_get_functiondef との照らし＝README 4 節（門の印で読めなかった時は「未」・当てる前に read_live_defs_0272.sql で読み、live/ に置いて gen を流し直す）。
--   お金の式に触れる：★1（料金の解決）。権限の判定に触れる：★2・★3・★4・★5・★5b・★7（断る向きだけ・緩める所は無い）。
--   61 の鏡像（教訓52）：ランクの条件の写しは無い＝ランクを渡すのは check_set_nominations（0231:967-968）・check_shimei_add（0231:1177-1178）・pricing_resolve（0130:173-174＝画面の見込み）で全部この関数を通る。開卓・延長・席の移動は rank null で呼ぶ（0259:147-150・478-479・688・899・965）。延長のメニュー ext_menu_build（0187:52）は r.rank_id is null だけ（延長にランクの行は作れない＝0224:83-86）。
--   事前確認：0272_bundle_s_pre.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
--   検証クエリ：0272_bundle_s_ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・続く各行 k, v, ok が全部 true）。
--   当てる順：この mig が先・画面と検査の patch（n2_all.patch）の push が後（逆だと 177 の画面の断りの字が出る前に関数が断る＝害は無いが字が英語のまま）。
--   単一トランザクション（begin から最後の 1 行まで・確定の文は最後の 1 行の 1 つだけ）。
begin;
set local lock_timeout = '10s';

-- ═══ ★6 の表：withholding_payments に記録の時の額（列 1 本・null 可・既定なし） ═══
alter table public.withholding_payments add column recorded_withholding bigint;
comment on column public.withholding_payments.recorded_withholding is '★0272（249）: 納付を記録した時の源泉の額（withholding_monthly_summary の同じ月・区分）。0272 より前の行は null';

-- ═══ ★1 pricing_resolve_core（61・無効のランクの行を外す・1 行） ═══
CREATE OR REPLACE FUNCTION public.pricing_resolve_core(p_store_id uuid, p_at timestamp with time zone, p_fee_kind text, p_seat_kind text DEFAULT NULL::text, p_rank_id uuid DEFAULT NULL::uuid, p_category_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(amount integer, duration_min smallint, rule_id uuid, billing_unit text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dow  smallint;
  v_bm   integer;
  v_cut  integer;
  v_seat text;
  v_settings jsonb;
  v_cutoff   text;
begin
  if p_fee_kind is null
     or p_fee_kind not in ('set','extension','dohan','hon_shimei','jonai_shimei','ext_shimei','vip_charge') then  -- ★0124b: ext_shimei / ★mig0130(裁定118): vip_charge 追加
    raise exception 'bad fee kind';
  end if;
  select b.biz_dow, b.biz_min into v_dow, v_bm
    from public.biz_minutes_of(p_store_id, coalesce(p_at, now())) b;
  -- cutoff 分(帯の営業日拡張に使用・ヘルパーと同じイディオム)
  select s.settings_json into v_settings
    from public.stores s where s.id = p_store_id;
  v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  v_cut := split_part(v_cutoff, ':', 1)::int * 60 + split_part(v_cutoff, ':', 2)::int;
  v_seat := coalesce(p_seat_kind, '卓');
  return query
  select r.amount, r.duration_min, r.id, r.billing_unit  -- ★mig0130: billing_unit 追加(RETURNS 拡張)
    from public.pricing_rules r
   where r.store_id = p_store_id
     and r.is_active
     and r.fee_kind = p_fee_kind
     and (r.seat_kind is null or r.seat_kind = v_seat)
     and (r.rank_id  is null or r.rank_id  = p_rank_id)
     and (r.rank_id  is null or exists (select 1 from public.cast_ranks cr where cr.id = r.rank_id and cr.is_active))   -- ★0272（61・裁定573-4）: 無効のランクの行は外す＝基本の指名料（ランクの無い行）に戻す
     and (r.category_id is null or r.category_id = p_category_id)  -- ★mig0128(裁定116-2)。★教訓52 鏡像: check_open 内 ext_menu_snap の where と同時改修必須
     and (r.dow_mask is null or ((r.dow_mask >> v_dow) & 1) = 1)
     and (r.time_from_min is null
          or ( (case when r.time_from_min <  v_cut then r.time_from_min + 1440 else r.time_from_min::int end) <= v_bm
           and v_bm < (case when r.time_to_min <= v_cut then r.time_to_min + 1440 else r.time_to_min::int end) ))
   order by (p_fee_kind = 'extension' and r.is_default_ext) desc,  -- ★1 0173（裁定385）: 延長は既定パターン優先（is_default_ext が無い店は順序不変）
            r.priority asc,
            (r.category_id is not null) desc,  -- ★mig0128: 同 priority 内は区分一致 > null(全区分)。既存全 null=順序不変
            r.created_at asc, r.id asc
   limit 1;
end $function$;
revoke execute on function public.pricing_resolve_core(uuid, timestamp with time zone, text, text, uuid, uuid) from public, anon, authenticated, service_role;   -- 内部専用（0173:164-165 のまま）
grant execute on function public.pricing_resolve_core(uuid, timestamp with time zone, text, text, uuid, uuid) to service_role;

-- ═══ ★2 punch_self_impl（177・端末のみはソフトでも断る・1 行を外へ） ═══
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
  if v_term or v_mode = 'tablet' then raise exception 'terminal_only'; end if;   -- 店の端末のみ＝理由でも通さない。★0272（177・裁定573-5）: ソフトでも断る（ハードの中から外へ出した 1 行・ほかの判定は変えない）
  if coalesce(v_st.punch_enforce, false) then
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
revoke execute on function public.punch_self_impl(uuid, text, jsonb, boolean) from public, anon, authenticated;   -- 0252:165-166 のまま（route が service_role で呼ぶ）
grant execute on function public.punch_self_impl(uuid, text, jsonb, boolean) to service_role;

-- ═══ ★3 drink_claim_submit（280・店の設定 drink_claim・2 行） ═══
CREATE OR REPLACE FUNCTION public.drink_claim_submit(p_check_id uuid, p_product_id uuid, p_qty integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast uuid; v_crow record; v_chk record; v_prod record; v_actor uuid; v_id uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  v_cast := public.auth_cast_id();
  if v_cast is null then raise exception 'no cast for caller'; end if;   -- cast セルフ専用
  if p_qty is null or p_qty <= 0 then raise exception 'bad qty'; end if;
  select org_id, store_id into v_crow from public.casts where id = v_cast;
  -- ★0272（280・裁定573）: 店の設定「ドリンク申告」が ON（settings_json.drink_claim = 'on'）の店だけ＝キーの無い店は OFF（lib/nox/store/mine-settings.ts の既定と同じ）
  if (select s.settings_json->>'drink_claim' from public.stores s where s.id = v_crow.store_id) is distinct from 'on' then raise exception 'drink claim disabled'; end if;
  -- 対象 check（自店・open・cast は指名有無問わず申告可）
  select * into v_chk from public.checks where id = p_check_id;
  if v_chk.id is null or v_chk.org_id <> public.auth_org_id() or v_chk.store_id <> v_crow.store_id then
    raise exception 'forbidden';
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- 対象 product（自 org・自店・drink/champ）
  select * into v_prod from public.products where id = p_product_id;
  if v_prod.id is null or v_prod.org_id <> public.auth_org_id() or v_prod.store_id <> v_crow.store_id
     or v_prod.type not in ('drink','champ') then
    raise exception 'bad product';
  end if;
  -- ★0243 決め e（11/27・相談役の推し）: ドリンクバック OFF の店（settings_json.sys_drink_count_back が JSON の false）のキャストドリンク（products.back_exempt_from_split）は、
  --   締めで指名の分配率どおりに按分する（0243 ★1＝裁定511-21a）＝本人の申告は断る（同じ杯にバックを 2 回付けない・按分のほうを残す）。普通のドリンクと ON の店は今のまま
  if coalesce(v_prod.back_exempt_from_split, false) and exists (select 1 from public.stores s where s.id = v_crow.store_id
                   and jsonb_typeof(s.settings_json->'sys_drink_count_back') = 'boolean' and (s.settings_json->>'sys_drink_count_back') = 'false') then
    raise exception 'drink back off';
  end if;
  -- ★0243（裁定511-21b）: 同じ伝票・同じキャスト・同じ商品に「キャストに付ける」（行に結び付いた承認済み）が先にあれば、後からの申告を断る（同じ杯にバックを 2 回付けない）。
  --   同じ伝票の申告と「キャストに付ける」は伝票ごとの advisory lock で一列にする（drink_claim_submit_proxy と同じ鍵）
  perform pg_advisory_xact_lock(hashtext('nox.drink_claim:' || p_check_id::text));
  if exists (select 1 from public.drink_claims d
              where d.check_id = p_check_id and d.cast_id = v_cast and d.product_id = p_product_id
                and d.check_line_id is not null and d.status = 'approved') then
    raise exception 'already attributed';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.drink_claims (org_id, store_id, check_id, cast_id, product_id, qty, back_amount, status, requested_by)
  values (v_crow.org_id, v_crow.store_id, p_check_id, v_cast, p_product_id, p_qty, 0, 'pending', v_actor)
  returning id into v_id;
  perform public.audit_log_write('drink_claim_submit', 'drink_claims:' || v_id::text, null,
    (select to_jsonb(d) from public.drink_claims d where d.id = v_id), v_crow.store_id);
  return v_id;
end $function$;
revoke execute on function public.drink_claim_submit(uuid, uuid, integer) from public, anon;   -- 0243:321-322 のまま
grant execute on function public.drink_claim_submit(uuid, uuid, integer) to authenticated;

-- ═══ ★4 punch_correction_request（280・店の設定 punch_correction_request・2 行） ═══
CREATE OR REPLACE FUNCTION public.punch_correction_request(p_cast_id uuid, p_punch_id uuid, p_biz_date date, p_kind text, p_after_at timestamp with time zone, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast      record;
  v_punch     record;
  v_actor     uuid;
  v_self      boolean;
  v_mgr       boolean;
  v_id        uuid;
  v_before_at timestamp with time zone;
  v_kind      text;
  v_row       jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_cast_id is null or p_biz_date is null then raise exception 'invalid_input'; end if;
  if p_punch_id is null and p_after_at is null then raise exception 'invalid_input'; end if;           -- ★2: 新規申請で削除は無い（shape_ck と同じ）
  if length(trim(coalesce(p_reason, ''))) not between 1 and 200 then raise exception 'reason required'; end if;   -- ★2（294-2＝staff_shift_cancel の形・上限は reason_ck）
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  v_self := coalesce(public.auth_cast_id() = p_cast_id, false);                                        -- ★2: cast 本人・staff 本人（要裁定(11)）
  v_mgr  := (public.auth_role() = 'owner'
             or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id()));         -- ★2: punch_proxy と同じ判定
  if not (v_self or v_mgr) then raise exception 'forbidden'; end if;
  -- ★0272（280・裁定573）: 本人の申請は店の設定「打刻の修正申請」が ON（'on'）の店だけ＝キーの無い店は OFF（mine-settings.ts の既定と同じ）。オーナー・店長の入力（v_mgr）は今のまま
  if not v_mgr and (select s.settings_json->>'punch_correction_request' from public.stores s where s.id = v_cast.store_id) is distinct from 'on' then raise exception 'punch correction disabled'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'forbidden'; end if;
  if p_punch_id is not null then
    select * into v_punch from public.punches where id = p_punch_id;
    if v_punch.id is null or v_punch.cast_id <> p_cast_id then raise exception 'punch not found'; end if;
    v_before_at := v_punch.punched_at;
    v_kind      := v_punch.type;
    if p_kind is not null and p_kind <> v_kind then raise exception 'bad type'; end if;
    if public.biz_date_of(v_cast.store_id, v_before_at) <> p_biz_date then raise exception 'out of biz window'; end if;   -- ★2: 営業日窓（要裁定(10)）
  else
    if p_kind is null or p_kind not in ('in','out') then raise exception 'bad type'; end if;
    v_kind := p_kind;
  end if;
  if p_after_at is not null and public.biz_date_of(v_cast.store_id, p_after_at) <> p_biz_date then
    raise exception 'out of biz window';                                                                -- ★2: 営業日窓（294-2）
  end if;
  -- ★2 0158（裁定315）: 確定済み・支払済み期の打刻修正を許可（旧: 'period finalized' で拒否）。凍結給与は不変＝punch_correction_apply が payroll_attentions に積む
  insert into public.punch_corrections (org_id, store_id, cast_id, punch_id, biz_date, kind, before_at, after_at, reason, requested_by,
                                        decided_by, decided_at, decision)
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_punch_id, p_biz_date, v_kind, v_before_at, p_after_at, trim(p_reason), v_actor,
          case when v_mgr then v_actor end, case when v_mgr then now() end, case when v_mgr then 'approved' else 'pending' end)   -- ★2: owner／manager＝申請＝確定・1 行
  returning id into v_id;
  if v_mgr then perform public.punch_correction_apply(v_id, p_reason); end if;                           -- ★2: 同 tx で punches へ
  select to_jsonb(pc) into v_row from public.punch_corrections pc where pc.id = v_id;
  perform public.audit_log_write('punch_correction_request', 'punch_corrections:' || v_id::text,
    null, v_row, v_cast.store_id, p_reason);                                                            -- ★2: 6 引数形
  return v_id;
end $function$;
revoke all on function public.punch_correction_request(uuid, uuid, date, text, timestamp with time zone, text) from public, anon;   -- 0158:1456-1457 のまま
grant execute on function public.punch_correction_request(uuid, uuid, date, text, timestamp with time zone, text) to authenticated, service_role;

-- ═══ ★5 reservation_request（280・店の設定 reservation_request・2 行） ═══
CREATE OR REPLACE FUNCTION public.reservation_request(p_store_id uuid, p_customer_id uuid, p_at timestamp with time zone, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid;
  v_cast  uuid := public.auth_cast_id();
  v_row   record;
  v_id    uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if v_cast is null then raise exception 'no cast for caller'; end if;                      -- ★3 cast セルフ専用
  select c.org_id, c.store_id, c.user_id, c.is_active into v_row from public.casts c where c.id = v_cast;
  if v_row.org_id is null or v_row.org_id <> public.auth_org_id() or v_row.store_id <> p_store_id or not v_row.is_active then raise exception 'forbidden'; end if;
  v_org := v_row.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;   -- ★3 reservation_create と同区分（A3）
  -- ★0272（280・裁定573）: 店の設定「予約の申請」が OFF（'off'）の店は断る＝キーの無い店は ON（mine-settings.ts の既定と同じ）
  if (select s.settings_json->>'reservation_request' from public.stores s where s.id = p_store_id) = 'off' then raise exception 'reservation request disabled'; end if;
  if p_at is null then raise exception 'bad reserved_at'; end if;
  if p_kind is null or p_kind not in ('hon','dohan') then raise exception 'bad kind'; end if;
  if public.reservation_is_closed_day(p_store_id, p_at) then raise exception 'closed day'; end if;
  -- ★3 追補1-5: 自分の担当客だけ（customer_list_summary の cast 分岐＝cu.cast_id = v_cast と同じ判定）
  if p_customer_id is null or not exists (
    select 1 from public.customers cu where cu.id = p_customer_id and cu.org_id = v_org and cu.store_id = p_store_id and cu.cast_id = v_cast and cu.is_active
  ) then
    raise exception 'bad customer';
  end if;
  insert into public.reservations (org_id, store_id, customer_id, cast_id, reserved_at, nom_type, status, requested_by_cast, created_by)
  values (v_org, p_store_id, p_customer_id, v_cast, p_at, p_kind, 'pending', v_cast, v_row.user_id)
  returning id into v_id;
  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査の形をほかの予約の関数にそろえる＝行から個人の鍵を引き、入れた欄の名前だけ fields に（この関数は呼び名・メモを入れない＝fields は空）
  perform public.audit_log_write('reservation_request', 'reservations:' || v_id::text, null,
    (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when r.guest_name is not null then 'guest_name' end,
                 case when r.memo is not null then 'memo' end,
                 case when r.rejected_reason is not null then 'rejected_reason' end], null)))
       from public.reservations r where r.id = v_id), p_store_id);
  return v_id;
end $function$;
revoke execute on function public.reservation_request(uuid, uuid, timestamp with time zone, text) from public, anon;   -- 0253:786-787 のまま
grant execute on function public.reservation_request(uuid, uuid, timestamp with time zone, text) to authenticated;

-- ═══ ★5b reservation_request_guest（280・版 2・新規のお客様の予約の申請も同じ柵・2 行） ═══
CREATE OR REPLACE FUNCTION public.reservation_request_guest(p_store_id uuid, p_guest_name text, p_party_size integer, p_at timestamp with time zone, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0183（M-4・Agoora 確定 10/26 ⑤）: キャスト本人の予約申請（新規のお客様）＝仮の呼び名＋人数（customer_id なし）。reservation_request（担当客）と同じ柵・同じ 'pending'。
--   来店時（reservation_to_check）に顧客カルテを作って紐づけ＝申請したキャストの担当客。呼び名 1〜40 字・人数 1〜20。
declare
  v_org   uuid;
  v_cast  uuid := public.auth_cast_id();
  v_row   record;
  v_id    uuid;
  v_name  text := trim(coalesce(p_guest_name, ''));
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if v_cast is null then raise exception 'no cast for caller'; end if;
  select c.org_id, c.store_id, c.user_id, c.is_active into v_row from public.casts c where c.id = v_cast;
  if v_row.org_id is null or v_row.org_id <> public.auth_org_id() or v_row.store_id <> p_store_id or not v_row.is_active then raise exception 'forbidden'; end if;
  v_org := v_row.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  -- ★0272 版 2（280・相談役 12/3 14:30）: 新規のお客様の予約の申請も、店の設定「予約の申請」が OFF（'off'）の店は断る＝reservation_request と同じ（キーの無い店は ON）
  if (select s.settings_json->>'reservation_request' from public.stores s where s.id = p_store_id) = 'off' then raise exception 'reservation request disabled'; end if;
  if p_at is null then raise exception 'bad reserved_at'; end if;
  if p_kind is null or p_kind not in ('hon','dohan') then raise exception 'bad kind'; end if;
  if length(v_name) < 1 or length(v_name) > 40 then raise exception 'bad guest name'; end if;
  if p_party_size is null or p_party_size < 1 or p_party_size > 20 then raise exception 'bad party size'; end if;
  if public.reservation_is_closed_day(p_store_id, p_at) then raise exception 'closed day'; end if;
  insert into public.reservations (org_id, store_id, customer_id, cast_id, guest_name, party_size, reserved_at, nom_type, status, requested_by_cast, created_by)
  values (v_org, p_store_id, null, v_cast, v_name, p_party_size, p_at, p_kind, 'pending', v_cast, v_row.user_id)
  returning id into v_id;
  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査に呼び名の値を書かない＝行から個人の鍵を引き、入れた欄の名前だけ fields に
  perform public.audit_log_write('reservation_request_guest', 'reservations:' || v_id::text, null,
    (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when r.guest_name is not null then 'guest_name' end,
                 case when r.memo is not null then 'memo' end,
                 case when r.rejected_reason is not null then 'rejected_reason' end], null)))
       from public.reservations r where r.id = v_id), p_store_id);
  return v_id;
end $function$;
revoke execute on function public.reservation_request_guest(uuid, text, integer, timestamp with time zone, text) from public, anon;   -- 0253:788-789 のまま
grant execute on function public.reservation_request_guest(uuid, text, integer, timestamp with time zone, text) to authenticated;

-- ═══ ★6 withholding_payment_record（250 監査・249 記録の時の額）＋表 withholding_payments の列 1 ═══
CREATE OR REPLACE FUNCTION public.withholding_payment_record(p_target_month text, p_tax_category text, p_paid_on date DEFAULT NULL::date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0272（250・249 の残り・Agoora 12/3）: 納付の記録に監査（audit_log_write）を足し、記録の時の源泉の額（withholding_monthly_summary の同じ月・区分の withholding_total）を
--   withholding_payments.recorded_withholding に残す（後で同じ月の源泉が増えた時に比べる元）。柵・入力の検査・重複の断り・owner 限定は 0075 のまま。
--   課金の柵は入れない＝正本 docs/NOX_課金ゲート対象_v1.md の B(e)「給与の清算はゲートなし」（取消 withholding_payment_cancel も持たない）＝決め（README 7 節）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_uid  uuid := auth.uid();
  v_paid date;
  v_amt  bigint;
  v_id   uuid;
begin
  if v_org is null or v_role is null or v_uid is null then raise exception 'forbidden'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;

  if p_target_month is null or p_target_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then
    raise exception 'bad month';
  end if;
  if p_tax_category is null or p_tax_category not in ('委託','雇用') then
    raise exception 'bad category';
  end if;

  v_paid := coalesce(p_paid_on, (now() at time zone 'Asia/Tokyo')::date);

  -- 既に記録済みなら明示拒否
  if exists (
    select 1 from public.withholding_payments w
    where w.org_id = v_org
      and w.target_month = p_target_month
      and w.tax_category = p_tax_category
  ) then
    raise exception 'already recorded';
  end if;

  -- ★0272（249）: 記録の時の額＝画面（payment-tax-panel.tsx）が出している集計と同じ関数の同じ月・区分（行が無い月は 0）
  select coalesce(sum(s.withholding_total), 0)::bigint into v_amt
    from public.withholding_monthly_summary() s
   where s.target_month = p_target_month and s.tax_category = p_tax_category;

  insert into public.withholding_payments (org_id, target_month, tax_category, paid_on, recorded_by, recorded_withholding)
  values (v_org, p_target_month, p_tax_category, v_paid, v_uid, v_amt)
  returning id into v_id;

  -- ★0272（250）: 全書込 RPC は監査を書く（開発規約の二重防御 6・取消 0186:182 と同じ形）
  perform public.audit_log_write('withholding_payment_record', 'withholding_payments:' || v_id::text, null,
    (select to_jsonb(w) from public.withholding_payments w where w.id = v_id), null);
end $function$;
revoke execute on function public.withholding_payment_record(text, text, date) from public, anon;   -- 0075:73-74 のまま
grant execute on function public.withholding_payment_record(text, text, date) to authenticated;

-- ═══ ★7 set_pricing_rule（333・VIP チャージの有効な行は席種 VIP だけ・2 行） ═══
CREATE OR REPLACE FUNCTION public.set_pricing_rule(p_id uuid, p_store_id uuid, p_fee_kind text, p_seat_kind text, p_dow_mask integer, p_time_from_min integer, p_time_to_min integer, p_rank_id uuid, p_amount integer, p_duration_min integer, p_priority integer, p_is_active boolean, p_name text DEFAULT NULL::text, p_tax_category text DEFAULT 'taxable_10'::text, p_category_id uuid DEFAULT NULL::uuid, p_billing_unit text DEFAULT NULL::text, p_is_default_ext boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_st   uuid := public.auth_store_id();
  v_settings jsonb;
  v_cutoff   text;
  v_cut  integer;
  v_ef   integer;
  v_et   integer;
  v_id   uuid;
  v_before jsonb;
  v_after  jsonb;
  v_name   text;
  v_sh0    uuid[];   -- ★0216（起票165）: 保存の前に覆われていた初回の行
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if v_role = 'owner' then
    null;
  elsif v_role = 'manager' then
    if v_st is null or p_store_id is distinct from v_st then
      raise exception 'forbidden';
    end if;
  else
    raise exception 'forbidden';
  end if;
  if not exists (select 1 from public.stores s
                  where s.id = p_store_id and s.org_id = v_org) then
    raise exception 'forbidden';
  end if;

  -- 検証（テーブル CHECK と同値＋cutoff 跨ぎ禁止＝RPC 権威）
  -- ★mig0130(裁定118): vip_charge 追加=6種。ext_shimei は引き続き除外
  --   (0124 直 insert 設計=UI から作らせない fail-closed の維持)
  if p_fee_kind is null
     or p_fee_kind not in ('set','extension','dohan','hon_shimei','jonai_shimei','vip_charge') then
    raise exception 'bad fee kind';
  end if;
  if p_seat_kind is not null and p_seat_kind not in ('卓','カウンター','VIP') then
    raise exception 'bad seat kind';
  end if;
  -- ★0272（333・裁定511-20 の DB 側）: VIP チャージの有効な行は席種「VIP」だけ＝画面の止め（pricing-board.tsx の VIP_SEAT_REQUIRED_ERR）と同じ線。無効の行の保存は通す。開卓の関数（check_open）・料金の解決は変えない
  if p_fee_kind = 'vip_charge' and p_is_active and p_seat_kind is distinct from 'VIP' then raise exception 'vip seat required'; end if;
  if p_dow_mask is not null and (p_dow_mask < 1 or p_dow_mask > 127) then
    raise exception 'bad dow';
  end if;
  if (p_time_from_min is null) <> (p_time_to_min is null) then
    raise exception 'bad time';
  end if;
  if p_time_from_min is not null then
    if p_time_from_min < 0 or p_time_from_min > 1439
       or p_time_to_min < 0 or p_time_to_min > 1439 then
      raise exception 'bad time';
    end if;
    select s.settings_json into v_settings
      from public.stores s where s.id = p_store_id;
    v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
    v_cut := split_part(v_cutoff, ':', 1)::int * 60 + split_part(v_cutoff, ':', 2)::int;
    v_ef := case when p_time_from_min <  v_cut then p_time_from_min + 1440 else p_time_from_min end;
    v_et := case when p_time_to_min   <= v_cut then p_time_to_min   + 1440 else p_time_to_min   end;
    if v_ef >= v_et then raise exception 'bad time'; end if;   -- 空帯・cutoff 跨ぎを一括拒否
  end if;
  if p_rank_id is not null then
    if p_fee_kind not in ('hon_shimei','jonai_shimei') then
      raise exception 'bad rank';
    end if;
    if not exists (select 1 from public.cast_ranks cr
                    where cr.id = p_rank_id and cr.store_id = p_store_id) then
      raise exception 'bad rank';
    end if;
    -- ★mig0104（裁定77）: 停止中ランクの新規参照を拒否。既存行の rank_id と同じ値の再送は据え置き
    if not exists (select 1 from public.cast_ranks cr
                    where cr.id = p_rank_id and cr.store_id = p_store_id and cr.is_active)
       and (p_id is null
            or p_rank_id is distinct from (select r.rank_id from public.pricing_rules r where r.id = p_id)) then
      raise exception 'inactive rank';
    end if;
  end if;
  if p_amount is null or p_amount < 0 then raise exception 'bad amount'; end if;
  if p_duration_min is not null then
    if p_fee_kind not in ('set','extension') then raise exception 'bad duration'; end if;
    if p_duration_min < 1 then raise exception 'bad duration'; end if;
    -- ★mig0131(#56): 上限 1440 分(24時間)。実データ逆転1件(¥30/5000分)が起票根拠。
    --   UI 側の事前警告は別途 UI レーン
    if p_duration_min > 1440 then raise exception 'bad duration'; end if;
  end if;
  if p_priority is null then raise exception 'bad priority'; end if;
  if p_is_active is null then raise exception 'bad active'; end if;
  -- ★1 0173（裁定385）: 既定（is_default_ext）は extension だけ・既定は 1 本（他を false に）
  --   ★0224（裁定508・Agoora 11/26）: 延長パターンの数の上限（0173 の 1 店 3 本・'too many extension'）は撤去＝数は問わない
  --     （半分の延長 30 分が多い・平日／週末 × 60／30 で既に 4・試しの店で 8 ほど要る）。伝票は凍結メニュー（checks.ext_menu_snap＝jsonb 配列）で持つ＝枠の数は無い
  if p_is_default_ext is null then raise exception 'bad default_ext'; end if;
  if p_is_default_ext and p_fee_kind <> 'extension' then raise exception 'bad default_ext'; end if;
  if p_is_default_ext and p_is_active then
    update public.pricing_rules set is_default_ext = false, updated_at = now()
     where store_id = p_store_id and fee_kind = 'extension' and is_default_ext and id is distinct from p_id;   -- 部分ユニーク index と二段
  end if;
  -- ★mig0107（P-1）: 表示名（任意・trim・1〜40 文字・空は null）
  v_name := nullif(btrim(p_name), '');
  if v_name is not null and length(v_name) > 40 then raise exception 'bad name'; end if;
  -- ★mig0112（C3）: 税区分（enum 4値・裁定90-②＝DB は4値受理・UI 露出3値）
  if p_tax_category is null
     or p_tax_category not in ('taxable_10','taxable_8','exempt','out_of_scope') then
    raise exception 'bad tax category';
  end if;
  -- ★mig0128（裁定116-2）: 区分は set/extension/dohan のみ受理。
  --   shimei 系は resolve 呼び出し元が未区分対応＝死蔵設定の予防（fail-closed・将来レーンで解除）
  --   ★mig0130(裁定118-4): vip_charge へ区分を許可(4種へ)
  if p_category_id is not null then
    if p_fee_kind not in ('set','extension','dohan','vip_charge') then
      raise exception 'bad category kind';
    end if;
    if not exists (select 1 from public.pricing_categories pc
                    where pc.id = p_category_id and pc.org_id = v_org and pc.store_id = p_store_id) then
      raise exception 'bad category';
    end if;
    -- ★mig0104 rank 型の踏襲: 停止中区分の新規参照を拒否。既存行と同値の再送は据え置き
    if not exists (select 1 from public.pricing_categories pc
                    where pc.id = p_category_id and pc.org_id = v_org and pc.store_id = p_store_id and pc.is_active)
       and (p_id is null
            or p_category_id is distinct from (select r.category_id from public.pricing_rules r where r.id = p_id)) then
      raise exception 'inactive category';
    end if;
  end if;
  -- ★mig0130(裁定118-2): 課金単位は set/extension/vip_charge のみ受理(dohan/shimei は
  --   'bad unit kind'=fail-closed)。値は2値('bad unit')。null=店既定 time_per フォールバック
  if p_billing_unit is not null then
    if p_fee_kind not in ('set','extension','vip_charge') then
      raise exception 'bad unit kind';
    end if;
    if p_billing_unit not in ('person','table') then
      raise exception 'bad unit';
    end if;
  end if;

  v_sh0 := public.pricing_first_visit_shadowed_ids(p_store_id);   -- ★0216（起票165・相談役 11/25 の便 I【I2】）
  if p_id is null then
    insert into public.pricing_rules
      (org_id, store_id, fee_kind, seat_kind, dow_mask,
       time_from_min, time_to_min, rank_id, amount, duration_min,
       priority, is_active, name, tax_category, category_id, billing_unit, is_default_ext)   -- ★1 0173
    values
      (v_org, p_store_id, p_fee_kind, p_seat_kind, p_dow_mask,
       p_time_from_min, p_time_to_min, p_rank_id, p_amount, p_duration_min,
       p_priority, p_is_active, v_name, p_tax_category, p_category_id, p_billing_unit, p_is_default_ext)   -- ★1 0173
    returning id into v_id;
    v_before := null;
  else
    select to_jsonb(r) into v_before
      from public.pricing_rules r
     where r.id = p_id and r.org_id = v_org and r.store_id = p_store_id;
    if v_before is null then raise exception 'not found'; end if;
    update public.pricing_rules
       set fee_kind      = p_fee_kind,
           seat_kind     = p_seat_kind,
           dow_mask      = p_dow_mask,
           time_from_min = p_time_from_min,
           time_to_min   = p_time_to_min,
           rank_id       = p_rank_id,
           amount        = p_amount,
           duration_min  = p_duration_min,
           priority      = p_priority,
           is_active     = p_is_active,
           name          = v_name,
           tax_category  = p_tax_category,
           category_id   = p_category_id,  -- ★mig0128
           billing_unit  = p_billing_unit,  -- ★mig0130
           is_default_ext = p_is_default_ext,  -- ★1 0173（裁定385）
           updated_at    = now()
     where id = p_id;
    v_id := p_id;
  end if;

  select to_jsonb(r) into v_after
    from public.pricing_rules r where r.id = v_id;
  -- ★0216: 初回の区分のセットの行が、この保存で新しく区分なしの行に覆われる（並び・条件・有効・区分を変えて）なら断る。判定は set_pricing_rule_first と同じ（pricing_first_visit_cover_of）。
  --   前から覆われていた行は断らない（今ある店の別の行の保存を止めない）。
  if exists (select 1 from unnest(public.pricing_first_visit_shadowed_ids(p_store_id)) x where not (x = any(v_sh0))) then
    raise exception 'first visit shadowed';
  end if;

  perform public.audit_log_write(
    p_action   => 'set_pricing_rule',
    p_target   => 'pricing_rules:' || v_id::text,
    p_before   => v_before,
    p_after    => v_after,
    p_store_id => p_store_id
  );
  return v_id;
end $function$;
revoke execute on function public.set_pricing_rule(uuid, uuid, text, text, integer, integer, integer, uuid, integer, integer, integer, boolean, text, text, uuid, text, boolean) from public, anon;   -- 0173:357-358 のまま（0216・0224 は ACL の文なし＝CREATE OR REPLACE が保つ）
grant execute on function public.set_pricing_rule(uuid, uuid, text, text, integer, integer, integer, uuid, integer, integer, integer, boolean, text, text, uuid, text, boolean) to authenticated;

commit;
