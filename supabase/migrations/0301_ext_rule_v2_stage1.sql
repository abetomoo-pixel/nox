-- 0301_ext_rule_v2_stage1（延長指名の新しい版・段 1＝デモの 1 店＋写し専用の会社）
--   EXT2 版 3（v3_1210・12/10 夕に今の頭へ載せ直し・★当てない・合図は相談役）。収蔵の名＝supabase/migrations/0301_ext_rule_v2_stage1.sql（台帳の予約 0301〜0303＝6478 行・番号は付け直さない）。
--   決め：Agoora 12/9「よい」（v1_1209 README の記録・相談役の推奨 (c)）＝段を踏んで全部の店を新しい版（checks.ext_rule_ver=2）にする・ローンチの前。段＝1 デモの 1 店 → 2 デモの全店 → 3 全部の店。
--     ★台帳に決めの本文はまだ無い（予約の行だけ）＝当てる前に教訓70 のとおり台帳へ。
--   翻訳元：supabase/migrations/0279_ext_nom_bill_567.sql:90-444 の check_open（md5 f1fed9f7aff008c3a3070a7757167b3d＝本番の今・0280〜0311 に check_open の作り直しは 0 本＝頭 8f6f959c で grep）。
--     変えたのは「版を決める 1 文」（0279:343-345）だけ（生成＝docs/tmp/plan_1203/EXT2/v3_1210/gen_ext2_v3_1210.cjs）。
--   中身：旗の読みは残し、会社の名・is_demo で選んだ会社を 2 にする（(o.is_demo and o.name = 'NOX-DEMO-MUSE') or o.name = 'NOX-CHECK-写し'）。ACL・署名・ほかの行は今のまま（CREATE OR REPLACE 1 本・revoke public, anon／grant authenticated, service_role）。
--   監査：段の印を audit_logs に会社ごと 1 行（audit_log_write_service・action 'ext_rule.stage'・after {stage, mig, md5_before, md5_after}・actor null＝0135 の本文は org だけを柵にする）。
--   数：関数・表・ポリシーは ±0（今の頭で 569／141／162）。checks・check_lines は 0 行（過去と開いている伝票の版は変わらない）。営業の外で当てる。
--   事前確認＝同じ置き場の pre.sql（k が NG で始まる行が 0）・検証＝ver.sql（ok が全部 true）。どちらも 1 行目は貼り先証明・取引の文なし。
--   検証クエリ（短い形）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select md5(replace(prosrc, chr(13), '')) = '42a1cabbfdbdd81d114ded8fba5a43e8' from pg_proc where oid = 'public.check_open(uuid,integer,text,uuid,uuid,uuid)'::regprocedure;
--     select count(*) from public.audit_logs where action = 'ext_rule.stage' and after_json->>'mig' = '0301';
begin;
set local lock_timeout = '10s';

-- ═══ check_open（版を決める 1 文だけ）═══
CREATE OR REPLACE FUNCTION public.check_open(p_seat_id uuid, p_people integer DEFAULT NULL::integer, p_nom_type text DEFAULT 'free'::text, p_customer_id uuid DEFAULT NULL::uuid, p_set_rule_id uuid DEFAULT NULL::uuid, p_category_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_seat record; v_id uuid; v_actor uuid;
  v_rate int; v_unit int; v_mode text;
  v_smin int; v_sfee int; v_emin int; v_efee int; v_tper text;
  v_org uuid;  -- ★0057(2)
  r_set record; r_ext record; r_doh record; v_dfee int;  -- ★0084
  v_units int;  -- ★0089
  v_dow2 smallint; v_bm2 int; v_cut2 int; v_settings2 jsonb; v_cutoff2 text; v_seatk text;  -- ★mig0098
  v_ext_menu jsonb;  -- ★mig0098 R2-1: 延長メニュー凍結
  v_bts text; v_pd text; v_trnd text;  -- ★mig0113: 税設定の凍結
  v_cat_name text;  -- ★mig0128(裁定116-2): 区分名の凍結用
  v_rule_name text;  -- ★mig0129(裁定119): 適用ルール名の凍結用
  r_vip record; v_vfee int; v_vunit text; v_vname text; v_vunits int; v_vid uuid;  -- ★mig0130(裁定118): vip_charge
  v_sunit text; v_eunit text;  -- ★mig0130: set/ext の実効課金単位(rule.billing_unit ?? time_per)
  -- ★0201d（裁定478）: 開卓の門の営業日
  v_bizd date;
  v_fv boolean := false; v_pmode text; v_tend text;   -- ★0210（起票140）: 初回・額の持ち方（base／all_in）・時間の終わり方（extend／end／unlimited）
  v_vx_timing text; v_vx_amount int; v_vx jsonb;   -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」の凍結
  v_xver smallint; v_fnb boolean;   -- ★0279（裁定525-4・568-3）: 延長指名の決まりの版・無料の指名のバック
begin
  -- ★0057(1): null guard 二重化（認証者でも register kiosk でもない→遮断）
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_open');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_people is not null and p_people <= 0 then raise exception 'bad people'; end if;
  if p_nom_type not in ('hon','jonai','dohan','free') then raise exception 'bad nom_type'; end if;
  -- ★mig0053（裁定(c)）: seats 行ロック＝同一卓への占有変更（open/相席追加/移動/予約来店）を直列化。
  --   for update of s＝seats 行のみ（stores を巻き込まない）。org 不一致等は直後の raise で
  --   即 rollback＝ロックは解放される。
  select s.id, s.org_id, s.store_id, s.is_active, s.kind,
         st.service_rate, st.round_unit, st.round_mode,
         st.service_rate_by_seat,   -- ★1 0181（CANON ②）: 卓種別のサービス率（0175 ★11 の列・{"VIP": 35} の形＝seats.kind がキー）
         st.set_min, st.set_fee, st.ext_min, st.ext_fee, st.time_per,
         st.dohan_fee,
         st.business_tax_status, st.price_display, st.tax_rounding  -- ★mig0113
    into v_seat
    from public.seats s join public.stores st on st.id = s.store_id
    where s.id = p_seat_id
    for update of s;
  if v_seat.id is null or v_seat.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_seat.store_id, public.biz_date_of(v_seat.store_id, now()));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_seat.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_seat.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_seat.store_id = public.auth_store_id() and public.auth_cast_check_allowed(null)   -- ★0200（裁定473）: 会計できる卓＝own の店では cast は開卓不可（開卓時は指名が無い）
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（register device × 有効 operator セッション＝裁定11 単一判定点）
          or (v_seat.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  -- ★0231（相談役 11/27 12:10・12:35 の 2）: 「注文のみ」（段階 1）の cast の開卓は、料金区分とルールを本人の指定から受けない（区分・ルールの指定は段階 2）。
  --   区分はサーバが、レジの画面が初めに選ぶ区分と同じ物を選ぶ（register-board の defaultOpenCategoryOf＝register_open_categories の並び（sort・name）で初回料金でない有効な区分の先頭・無ければ区分なし）。ルールは自動（優先順位）。
  if public.auth_cast_order_only() then   -- ★0247（相談役 11/27 18:05・Agoora の決め）: 店の端末の腕で操作中の人が段階 2 未満の cast のときも、区分とルールを指定から受けない（前＝auth の cast だけ）
    p_set_rule_id := null;
    p_category_id := (select pc.id from public.pricing_categories pc
                       where pc.org_id = v_org and pc.store_id = v_seat.store_id and pc.is_active and not coalesce(pc.first_visit, false)
                       order by pc.sort, pc.name limit 1);
  end if;
  if not v_seat.is_active then raise exception 'inactive seat'; end if;

  -- 顧客紐付け（束2）: 同 org・卓の店と同店のみ許可（越境封鎖）
  if p_customer_id is not null then
    if not exists (
      select 1 from public.customers cu
      where cu.id = p_customer_id
        and cu.org_id = v_org
        and cu.store_id = v_seat.store_id
    ) then
      raise exception 'invalid customer';
    end if;
  end if;

  -- 既存 open を再利用（0038/0040 型・自然冪等）
  -- ★mig0053（B1 相席）: 主席 ∪ 追加席の union＝追加席タップでもホスト伝票を返す（同一会計挙動）。
  --   追加席腕は open の check に限定（transient の防御深度）＋org 限定（返す伝票は org 内のみ）。
  select x.check_id into v_id from (
    select id as check_id from public.checks
      where seat_id = p_seat_id and status = 'open' and org_id = v_org
    union
    select cs.check_id from public.check_seats cs
      join public.checks c on c.id = cs.check_id
      where cs.seat_id = p_seat_id and c.status = 'open' and c.org_id = v_org
  ) x
  limit 1;
  if v_id is not null then return v_id; end if;

  -- ★0201d（裁定478）: 定休日・臨時休業の営業日は新しく開卓できない（既存の open の再利用は上で返す＝門は新しく開くときだけ）。
  --   臨時休業（store_special_days.kind closed）＝'closed day'・定休日で臨時営業の登録が無い＝'needs special open'（店長以上は register_special_open で登録して開き直す・キャストとスタッフは止まる＝役割に依らず同じ例外・出し分けは client）
  v_bizd := public.biz_date_of(v_seat.store_id, now());
  if public.shift_is_closed_day(v_seat.store_id, v_bizd) then
    if exists (select 1 from public.store_special_days sd where sd.store_id = v_seat.store_id and sd.day = v_bizd and sd.kind = 'closed') then
      raise exception 'closed day';
    end if;
    raise exception 'needs special open';
  end if;

  -- ★mig0128(裁定116-2): 区分検証(同 org・同店・active のみ)。null=全区分=現行同値。
  --   配置は既存 open 再利用の後=区分は「新規開栓の凍結時」にのみ意味を持つ
  --   (再利用返却の冪等挙動は不変)。名称も同時取得=checks へ凍結(マスタ改名は非遡及)
  if p_category_id is not null then
    select pc.name into v_cat_name
      from public.pricing_categories pc
     where pc.id = p_category_id
       and pc.org_id = v_org
       and pc.store_id = v_seat.store_id
       and pc.is_active;
    if v_cat_name is null then raise exception 'bad category'; end if;
  end if;

  -- ★mig0084: 料金ルール解決（設計書 v1.2・凍結=開栓時）。
  --   now() はトランザクション内不変＝下の insert の started_at (default now()) と
  --   同一時刻＝解決時刻と凍結時刻が厳密に一致（帯境界の競合なし）。
  --   0行＝各変数 null → 下の coalesce で stores フォールバック＝ルール0件の店は
  --   改稿前と完全同値（golden 構造保証）。dohan のみ nullable スナップ
  --   （ルール0件は null 凍結・check_dohan_add 時に stores 現在値へフォールバック）。
  --   ルール一致だが duration_min null の場合は額のみルール・分数は stores 既定。
  --   ★mig0128: 区分を3呼びすべてへ引渡し(裁定116-2・区分も開栓凍結=裁定117)
  --   ★mig0130(裁定118): 4呼び目=vip_charge(VIP 限定は seat_kind 条件で表現=特殊分岐なし)
  select * into r_set from public.pricing_resolve_core(v_seat.store_id, now(), 'set',        v_seat.kind, null, p_category_id);
  select * into r_ext from public.pricing_resolve_core(v_seat.store_id, now(), 'extension',  v_seat.kind, null, p_category_id);
  select * into r_doh from public.pricing_resolve_core(v_seat.store_id, now(), 'dohan',      v_seat.kind, null, p_category_id);
  select * into r_vip from public.pricing_resolve_core(v_seat.store_id, now(), 'vip_charge', v_seat.kind, null, p_category_id);  -- ★mig0130

  -- ★mig0098 R2-5: 開卓時ルール手動選択（override）。null=自動一致（現行完全互換）。
  --   検証: 同店・fee_kind='set'・is_active（他店/他種/無効は 'bad rule'）。選び直し不可＝
  --   開卓やり直し（void→再開卓）の現行運用（設計書 R2-5）
  --   ★mig0128: override は明示選択につき区分フィルタ不適用（区分違いのルールも指名可）
  --   ★mig0130: billing_unit も指名ルールから取得(select へ追加)
  if p_set_rule_id is not null then
    select r.amount as amount, r.duration_min as duration_min, r.id as rule_id,
           r.billing_unit as billing_unit into r_set
      from public.pricing_rules r
     where r.id = p_set_rule_id and r.store_id = v_seat.store_id
       and r.fee_kind = 'set' and r.is_active;
    if r_set.rule_id is null then raise exception 'bad rule'; end if;
  end if;

  -- ★mig0129(裁定119): 適用セットルールの凍結。r_set.rule_id は自動解決 or override 確定値。
  --   name null ルールは null 凍結(UI 非表示規則)・フォールバック(rule_id null)は両列 null
  --   =0129 以前の既存伝票と同表現(区別しない・「基本料金」誤表示経路を作らない)
  if r_set.rule_id is not null then
    select r.name into v_rule_name
      from public.pricing_rules r
     where r.id = r_set.rule_id;
  end if;

  -- ★0210（起票140・相談役 11/25）: 初回料金＝初回の区分（pricing_categories.first_visit）のセットの行が持つ 2 つの選択を開卓で凍結（非遡及）。
  --   区分が初回なら first_visit。セットの行（自動 or 手で選んだ行）が有効な初回の区分の行なら price_mode／time_end を写す（それ以外＝base／extend＝今と同じ）
  if p_category_id is not null then
    select coalesce(pc.first_visit, false) into v_fv from public.pricing_categories pc where pc.id = p_category_id;
  end if;
  if r_set.rule_id is not null then
    select r.price_mode, r.time_end into v_pmode, v_tend
      from public.pricing_rules r join public.pricing_categories pc on pc.id = r.category_id
     where r.id = r_set.rule_id and r.fee_kind = 'set' and pc.first_visit and pc.is_active;
    if found then v_fv := true; end if;
  end if;
  v_fv := coalesce(v_fv, false); v_pmode := coalesce(v_pmode, 'base'); v_tend := coalesce(v_tend, 'extend');

  -- ★mig0098 R2-1/R2-2/R2-4: 延長メニュー全件を開栓時に凍結（priority 順・limit なし）。
  --   ★鏡像規律: 下の where は pricing_resolve_core（extension・rank null 呼び）と同一式。
  --     core は limit 1・こちらは全件列挙という差のみ。条件を変えるときは必ず同時改修
  --     （core 側は pin 保全のため不触＝相互参照は本コメントと R2 設計書 v1.1 が正）
  --   ★mig0128(教訓52): 区分条件・区分優先順を core と同時挿入(鏡像2点セット)。
  --     以後 resolve 条件を変えるときは core+本 where の同時改修が必須
  --   ★mig0130: 各項目へ unit キー(実効単位=rule.billing_unit ?? time_per)を凍結追加
  select b.biz_dow, b.biz_min into v_dow2, v_bm2
    from public.biz_minutes_of(v_seat.store_id, now()) b;
  select s.settings_json into v_settings2 from public.stores s where s.id = v_seat.store_id;
  v_cutoff2 := coalesce(nullif(trim(coalesce(v_settings2, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  v_cut2 := split_part(v_cutoff2, ':', 1)::int * 60 + split_part(v_cutoff2, ':', 2)::int;
  v_seatk := coalesce(v_seat.kind, '卓');
  -- ★0187（便 EXT・Agoora 確定 10/27（2））: 凍結メニュー＝その営業日の曜日・席種の延長パターンを時間帯を問わず全行（band つき）＝ext_menu_build（check_move_seat と同じ部品）。
  --   開卓時の既定（ext_fee／ext_min／ext_rule_id＝r_ext）は従来どおり今の時刻で解決＝開卓後に店の設定を変えてもこの卓の料金は動かない（凍結）
  v_ext_menu := public.ext_menu_build(v_seat.store_id, v_seatk, p_category_id, now(), v_seat.ext_min, v_seat.time_per, false);
  -- ★332（裁定408 追補1・Agoora 2026-11-29「VIP 用の延長パターンがある店では重ねない。無い店だけ足す。」）: VIP 料金の「延長 1 回あたり」を開卓で凍結（checks.vip_ext_snap・null＝足さない）。
  --   足すのは次の全部がそろうときだけ：VIP 席・VIP 料金のルールが当たる・そのルールが「セットごと」（vip_timing = 'per_set'）・延長 1 回あたりの額が 0 より大きい・
  --   この伝票に当たる VIP 用の延長パターン（席種 VIP の延長の行＝check_move_seat と同じ部品 ext_menu_build の p_vip_only）が 1 本も無い。
  --   VIP 用の延長パターンがある店は延長の額そのものが VIP の額＝重ねない。単位（卓ごと／人ごと）は VIP 料金のルールと同じ。
  --   開卓の後に店がパターンや額を足しても消しても、この伝票は動かない（すぐ上の延長メニューの凍結と同じ時点）。from＝null＝入店から。
  if r_vip.rule_id is not null and v_seatk = 'VIP' then
    select r.vip_timing, r.vip_ext_amount into v_vx_timing, v_vx_amount from public.pricing_rules r where r.id = r_vip.rule_id;
    if v_vx_timing = 'per_set' and coalesce(v_vx_amount, 0) > 0
       and jsonb_array_length(public.ext_menu_build(v_seat.store_id, 'VIP', p_category_id, now(), v_seat.ext_min, v_seat.time_per, true)) = 0 then
      v_vx := jsonb_build_object('amount', v_vx_amount, 'unit', coalesce(r_vip.billing_unit, v_seat.time_per), 'rule_id', r_vip.rule_id, 'from', null);
    end if;
  end if;

  -- 【決定1】店設定のスナップショット（E1 mig0051: 読み元を settings_json から stores 列へ。
  --   既定 10/100/down は列 default と同値＝挙動不変。列 CHECK が正・下の raise は防御深度
  --   ＝列の型変更/削除事故の検知用に残置）
  --   B4 mig0052: 時間制5値（set_min/set_fee/ext_min/ext_fee/time_per）を同スナップへ追補
  --   （非遡及＝open 中伝票は旧料金表・time_mode は運用トグルゆえ非スナップ＝裁定(g)）
  --   ★mig0084: set/extension は pricing_rules 解決値を優先・0行は stores（＝「基本料金」）
  --   ★mig0113: 税設定3値を同スナップへ追補（非遡及＝open 中伝票は旧税設定）
  --   ★mig0128: 区分2値（category_id/category_name）を同スナップへ追補（非遡及・開栓凍結）
  --   ★mig0129: 適用ルール2値（set_rule_id/set_rule_name）を同スナップへ追補（非遡及・開栓凍結）
  --   ★mig0130: 単位系4値（set_unit/ext_unit/vip_charge_fee/vip_charge_unit）を同スナップへ追補
  --     (実効単位=rule.billing_unit ?? time_per・vip はルール0件=両値 null=dohan_fee 同型)
  v_rate := v_seat.service_rate;
  -- ★1 0181（裁定418 ②・便 ON-2・2026-10-26）: 卓種別のサービス率＝stores.service_rate_by_seat（jsonb・キーは seats.kind そのまま／小文字も可）があればそれを凍結（無ければ店の率＝従来）
  if v_seat.service_rate_by_seat is not null and jsonb_typeof(v_seat.service_rate_by_seat) = 'object' then
    v_rate := coalesce(nullif(trim(v_seat.service_rate_by_seat->>v_seat.kind), '')::int,
                       nullif(trim(v_seat.service_rate_by_seat->>lower(v_seat.kind)), '')::int,
                       v_seat.service_rate);
    if v_rate < 0 or v_rate > 100 then v_rate := v_seat.service_rate; end if;
  end if;
  v_unit := v_seat.round_unit;
  v_mode := v_seat.round_mode;
  v_smin := coalesce(r_set.duration_min, v_seat.set_min);
  v_sfee := coalesce(r_set.amount,       v_seat.set_fee);
  v_emin := coalesce(r_ext.duration_min, v_seat.ext_min);
  v_efee := coalesce(r_ext.amount,       v_seat.ext_fee);
  v_tper := v_seat.time_per;
  v_dfee := r_doh.amount;  -- ★0行= null（裁定②）
  v_bts  := v_seat.business_tax_status;  -- ★mig0113
  v_pd   := v_seat.price_display;        -- ★mig0113
  v_trnd := v_seat.tax_rounding;         -- ★mig0113
  v_sunit := coalesce(r_set.billing_unit, v_tper);  -- ★mig0130
  v_eunit := coalesce(r_ext.billing_unit, v_tper);  -- ★mig0130
  v_vfee  := r_vip.amount;  -- ★mig0130: 0行=null(dohan 同型)
  v_vunit := case when r_vip.rule_id is not null
                  then coalesce(r_vip.billing_unit, v_tper) end;  -- ★mig0130
  if v_rate < 0 or v_unit < 1 or v_mode not in ('up','down','round') then
    raise exception 'bad store settings';
  end if;
  if v_smin < 1 or v_emin < 1 or v_sfee < 0 or v_efee < 0 or v_tper not in ('table','person') then
    raise exception 'bad store settings';
  end if;
  -- ★mig0113: 防御深度（列 CHECK が正・型変更/削除事故の検知用）
  if v_bts not in ('taxable','exempt') or v_pd not in ('tax_included','tax_excluded')
     or v_trnd not in ('floor','round','ceil') then
    raise exception 'bad store settings';
  end if;
  -- ★mig0130: 防御深度(単位2値)
  if v_sunit not in ('person','table') or v_eunit not in ('person','table') then
    raise exception 'bad store settings';
  end if;

  -- ★0279（裁定525-4・568-3・568-9 ア）: 延長指名の決まりの版と、無料（0 円）の指名のバックの店の決まりを開卓で刻む（開いた後に旗や店の決まりを変えても、この伝票は動かない）。
  --   版＝旗 feature_flags の 'ext_nom_v2'（店の行が先・無ければ会社の行・どちらも無ければ false）が true なら 2（新しい版）・ほかは 1（前の版＝今の動き）。
  --   flag_enabled は auth_org_id を読む＝店の端末の腕では null＝false になる＝ここは v_org で直に読む（並びは flag_enabled と同じ）。
  -- ★EXT2 段 1（0301・台帳の予約 6478 行＝相談役 12/9・決めの本文は台帳にまだ無い）: デモの 1 店（NOX-DEMO-MUSE）と写し専用の会社（NOX-CHECK-写し）は新しい版で開く。
  --   旗の行（店の行 → 会社の行）は読みを残す（今の本番は行 0＝効かない）。会社の名で選ぶ＝デモの入れ直し（feature_flags を消して種から入れ直す）で消えない・戻らない（orgs は c_keep）。
  --   NOX-DEMO%・NOX-VERIFY% は ops_org_create が 'reserved name' で断る名（0202a:185）＝本物の会社が当たらない。段 3（0303）でこの読みごと外す。
  v_xver := case when coalesce((select f.enabled from public.feature_flags f where f.org_id = v_org and f.store_id = v_seat.store_id and f.key = 'ext_nom_v2'),
                               (select f.enabled from public.feature_flags f where f.org_id = v_org and f.store_id is null and f.key = 'ext_nom_v2'),
                               false)
                   or exists (select 1 from public.orgs o where o.id = v_org and ((o.is_demo and o.name = 'NOX-DEMO-MUSE') or o.name = 'NOX-CHECK-写し'))
                 then 2 else 1 end;
  select st.free_nom_back into v_fnb from public.stores st where st.id = v_seat.store_id;
  -- ★0057(4): actor＝operator 優先（checks.created_by NOT NULL を kiosk でも充足）
  select coalesce(public.auth_kiosk_operator(),
                  (select id from public.users where auth_user_id = auth.uid() and is_active))
    into v_actor;
  insert into public.checks (org_id, store_id, seat_id, people, nom_type,
                             service_rate, round_unit, round_mode,
                             set_min, set_fee, ext_min, ext_fee, time_per,
                             dohan_fee,
                             created_by, customer_id, ext_menu_snap, opened_by_membership,   -- ★3 0173（裁定389）: 操作者の membership（cast 含む・kiosk は null）
                             ext_rule_id,   -- ★23 0175 v2（裁定408 系）: 開卓時の既定パターン（凍結メニューの既定＝r_ext.rule_id・無ければ null）
                             business_tax_status, price_display, tax_rounding,  -- ★mig0113
                             category_id, category_name,  -- ★mig0128
                             set_rule_id, set_rule_name,  -- ★mig0129
                             set_unit, ext_unit, vip_charge_fee, vip_charge_unit,  -- ★mig0130
                             first_visit, set_price_mode, time_end,  -- ★0210
                             vip_ext_snap,  -- ★332
                             ext_rule_ver, free_nom_back)  -- ★0279
  values (v_org, v_seat.store_id, p_seat_id, p_people, p_nom_type,
          v_rate, v_unit, v_mode,
          v_smin, v_sfee, v_emin, v_efee, v_tper,
          v_dfee,
          v_actor, p_customer_id, v_ext_menu, public.auth_membership_id(),   -- ★3 0173
          r_ext.rule_id,   -- ★23 v2
          v_bts, v_pd, v_trnd,  -- ★mig0113
          p_category_id, v_cat_name,  -- ★mig0128
          r_set.rule_id, v_rule_name,  -- ★mig0129
          v_sunit, v_eunit, v_vfee, v_vunit,  -- ★mig0130
          v_fv, v_pmode, v_tend,  -- ★0210
          v_vx,  -- ★332
          v_xver, v_fnb)  -- ★0279
  on conflict (seat_id) where status = 'open' do nothing
  returning id into v_id;
  if v_id is null then
    -- 競合＝先着の open を返す（0038 申し送り）
    select id into v_id from public.checks
      where seat_id = p_seat_id and status = 'open' and org_id = v_org
      limit 1;
    return v_id;
  end if;
  -- ★10 0153（裁定305-1）: 開栓時の顧客＝check_customers の position 0（checks.customer_id と併存＝同値）
  if p_customer_id is not null then
    insert into public.check_customers (org_id, store_id, check_id, customer_id, position, created_by)
    values (v_org, v_seat.store_id, v_id, p_customer_id, 0, v_actor);
  end if;
  -- ★mig0089: 開卓時に set 行を自動挿入（両モード共通・額>0 のみ＝時間課金を使わない
  --   店は現行同値）。auto 店は以後 check_time_charge_apply が同行を upsert 再計算。
  --   ★mig0130: units は set 実効単位(v_sunit)起点(既存店=billing_unit null→time_per=現行同値)
  v_units := case when v_sunit = 'person' then coalesce(p_people, 1) else 1 end;
  if v_sfee * v_units > 0 then
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, block_no, all_in)   -- ★0210: +all_in
    values (v_org, v_seat.store_id, v_id, null, 'time', 'A',
            case when v_pmode = 'all_in' then '初回料金(' || v_smin || '分) 税・サ込' else 'セット料金(' || v_smin || '分)' end, v_sfee, v_units, v_sfee * v_units,   -- ★0210: 行の名前（相談役 11/25）
            null, 1, true, 'set', 0, v_pmode = 'all_in');  -- ★mig0098 R2-7c: null 再生産の停止（0097b 吸収の本命側）
    perform public.check_recalc(v_id);
    -- ★_r2: 行単位 audit（原則6）。manual 店は apply が来ない＝ここが唯一の書込記録
    perform public.audit_log_write('check_open_set_line',
      'check_lines:' || (select l.id::text from public.check_lines l
                          where l.check_id = v_id and l.time_auto and l.fee_kind = 'set'),
      null,
      (select to_jsonb(l) from public.check_lines l
        where l.check_id = v_id and l.time_auto and l.fee_kind = 'set'),
      v_seat.store_id);
  end if;
  -- ★mig0130(裁定118): vip_charge 行の開栓時1回生成(額>0 のみ実体化・apply 非対象=裁定7)。
  --   kind='charge'・time_auto=true・block_no=0(0097b 教訓: null block_no の再生産禁止・
  --   部分ユニーク3列 (check_id,fee_kind,block_no) where time_auto と整合)・
  --   名称=coalesce(ルール名,'VIPチャージ')。back_snapshot=null=給与不干渉
  if r_vip.rule_id is not null then
    v_vunits := case when v_vunit = 'person' then coalesce(p_people, 1) else 1 end;
    if v_vfee * v_vunits > 0 then
      select r.name into v_vname from public.pricing_rules r where r.id = r_vip.rule_id;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                      name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, block_no)
      values (v_org, v_seat.store_id, v_id, null, 'charge', 'A',
              coalesce(v_vname, 'VIPチャージ'), v_vfee, v_vunits, v_vfee * v_vunits,
              null, 2, true, 'vip_charge', 0)
      returning id into v_vid;
      perform public.check_recalc(v_id);
      -- 行単位 audit(原則6・set 行と同型=apply が来ない行につき唯一の書込記録)
      perform public.audit_log_write('check_open_vip_line',
        'check_lines:' || v_vid::text, null,
        (select to_jsonb(l) from public.check_lines l where l.id = v_vid),
        v_seat.store_id);
    end if;
  end if;
  perform public.audit_log_write('check_open', 'checks:' || v_id::text, null,
    (select to_jsonb(c) from public.checks c where c.id = v_id)
      || case when p_set_rule_id is not null
              then jsonb_build_object('override_rule_id', p_set_rule_id)
              else '{}'::jsonb end,
    v_seat.store_id);
  return v_id;
end $function$;
revoke execute on function public.check_open(uuid, integer, text, uuid, uuid, uuid) from public, anon;
grant execute on function public.check_open(uuid, integer, text, uuid, uuid, uuid) to authenticated, service_role;   -- 今の ACL と同じ

-- ═══ 段の印（会社ごと 1 行・関数の本文は変えない）═══
select public.audit_log_write_service(o.id, null, 'ext_rule.stage', 'check_open:ext_rule_ver', null,
         jsonb_build_object('stage', 1, 'mig', '0301', 'md5_before', 'f1fed9f7aff008c3a3070a7757167b3d', 'md5_after', '42a1cabbfdbdd81d114ded8fba5a43e8'), null, 'EXT2 段 1')
  from public.orgs o where (o.is_demo and o.name = 'NOX-DEMO-MUSE') or o.name = 'NOX-CHECK-写し';

commit;
