-- vip_ext_332_fn_after154（332 の 2 本目＝関数 4 本の作り直しだけ・相談役 2026-11-29 14:40「mig を 2 本に分ける案」・起草まで＝当てない・番号は未定＝開発の CC が付ける）
--   ★この形は、154 の起草（move_seat_auto_ext_154）が先に本番に当たっているとき用（check_move_seat の土台だけ 154 の後の形・ほかの 3 本は同じ）。
--   決め：Agoora 2026-11-29「VIP の『延長 1 回あたり』：VIP 用の延長パターンがある店では重ねない。無い店だけ足す。」・裁定408 追補1・裁定427 ②④⑤。
--   翻訳元：分ける前の 1 本 docs/tmp/vip_ext_332_1129/vip_ext_332_after154.sql の関数 4 本（create or replace＋revoke／grant）を 1 字も変えずに写した物。土台＝本番の今の 4 本
--           （md5(prosrc の CR 抜き)：check_open 857d925df71447cb6a6b0651a57a031c／check_extension_add 09a0f37629a6192d4fac23c88b080110／check_time_charge_apply facc8d8cc2b54c7e1dd546fd7b633070／check_move_seat 5cbdd6ac6cbf9f6124ab27ec9712a8e7）。
--   前提：1 本目 vip_ext_332_col が先に当たっている（checks.vip_ext_snap がある）。無いときは、下の頭の 1 文が「checks.vip_ext_snap が無い…」の字を整数に直せずに止まる＝何も変わらない。
--   中身：check_open（開卓で凍結）・check_extension_add（手動＝延長 1 押しにつき 1 行）・check_time_charge_apply（自動＝ブロック 1 つにつき 1 行）・check_move_seat（VIP へ移した時に凍結・下へ移した時に外す）。
--     4 本とも署名・返り・SECURITY DEFINER・search_path・役の柵・二重防御・入金の止め・監査の形は今のまま。ACL は今と同じ文で言い直す。細かい中身は分ける前の READY と body.diff。
--   錠：表に触る文は無い（頭の 1 文はカタログ pg_attribute を読むだけ・あとは create or replace function と revoke／grant だけ）＝public.checks の錠は取らない。関数の入れ替えは、流れている呼び出しを待たない（次の呼び出しから新しい本文）。
--   数：関数・表・ポリシーの数は変わらない（533・134・152）。
--   当てた後の本文の md5(prosrc の CR 抜き)：check_open 23cf3849f3dd3553b1002fed146d1137／check_extension_add 63d213dee2cee6dd2449021d455d8384／check_time_charge_apply a12fd7dd6a83a9c87241b73dda78d351／check_move_seat 5cfe81be0db473442e02f0f0f9a2d69e（分ける前の 1 本を当てた後と同じ）。
--   検証クエリ：vip_ext_332_fn_after154_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：vip_ext_332_fn_after154_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

-- 柵：1 本目（列）が先に当たっている事（無ければ、この字を整数に直せずにここで止まる）。カタログを読むだけ＝checks の錠は取らない
select (select 'checks.vip_ext_snap が無い＝1 本目（vip_ext_332_col）を先に当てる' where not exists (select 1 from pg_attribute a where a.attrelid = 'public.checks'::regclass and a.attname = 'vip_ext_snap' and not a.attisdropped and a.atttypid = 'jsonb'::regtype))::int as col_guard;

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
                             vip_ext_snap)  -- ★332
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
          v_vx)  -- ★332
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
grant execute on function public.check_open(uuid, integer, text, uuid, uuid, uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.check_extension_add(p_check_id uuid, p_rule_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_mode text; v_units int; v_sort int; v_paycnt int; v_id uuid;
  v_emin int; v_efee int;  -- ★mig0098 R2-1: 選択メニュー(null=既定スナップ)
  v_org uuid;
  v_seat_kind text; r_fee record; v_nom record; v_sort2 int; v_id2 uuid;  -- ★0124 裁定111-7
  v_eunit text; v_eunit_menu text;  -- ★mig0130: 実効単位(メニュー unit キー/ext_unit/time_per)
  v_pick jsonb;  -- ★0187（便 EXT）: 時間帯に合う行
  v_label text;  -- ★23 0175 v2（裁定408 系）: パターン名（延長行に併記・既定＝選択中 ext_rule_id の label）
  v_vx_fee int; v_vx_units int; v_vx_id uuid;  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」
begin
  -- ★0057(1)型
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)型
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_extension_add');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0200（裁定473）: 会計できる卓（all／own）
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select count(*) into v_paycnt from public.payments where check_id = v_chk.id;
  if v_paycnt > 0 then raise exception 'has payments'; end if;
  if coalesce(v_chk.time_end, 'extend') <> 'extend' then raise exception 'no extension'; end if;   -- ★0210（起票140）: 時間で終わり／時間無制限の初回の卓（店長以上が check_set_time_end で切り替えた後は通る）
  if v_chk.ext_min < 1 or v_chk.ext_fee < 0 or v_chk.time_per not in ('table','person') then
    raise exception 'bad time settings';
  end if;
  -- ★manual 専用(auto 店は check_time_charge_apply が権威=二重計上封じ)
  select time_mode into v_mode from public.stores where id = v_chk.store_id;
  if v_mode is distinct from 'manual' then raise exception 'auto mode'; end if;

  -- ★mig0098 R2-1: p_rule_id null=既定(checks スナップ ext_min/ext_fee=現行完全互換)。
  --   指定時は ext_menu_snap(開栓時凍結)から解決=live pricing_rules は読まない(凍結原則 R2-4)。
  --   snap に無い id・旧伝票(snap null)への指定は 'bad rule'
  --   ★mig0130: 単位も凍結値から=既定は checks.ext_unit・メニュー指定は項目の unit キー。
  --     旧 snap(unit キーなし)・旧伝票(ext_unit null)は time_per フォールバック=現行同値
  v_emin := v_chk.ext_min;
  v_efee := v_chk.ext_fee;
  v_eunit := coalesce(v_chk.ext_unit, v_chk.time_per);  -- ★mig0130
  if p_rule_id is not null then
    select (m.value->>'duration_min')::int, (m.value->>'amount')::int,
           nullif(m.value->>'unit', ''), m.value->>'label' into v_emin, v_efee, v_eunit_menu, v_label   -- ★23 v2: +label
      from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m
     where (m.value->>'rule_id')::uuid = p_rule_id;
    if v_emin is null or v_efee is null or v_emin < 1 or v_efee < 0 then
      raise exception 'bad rule';
    end if;
    v_eunit := coalesce(v_eunit_menu, v_chk.ext_unit, v_chk.time_per);  -- ★mig0130
  end if;
  -- ★23 0175 v2（裁定408 系）: 既定（p_rule_id null）は選択中のパターン（checks.ext_rule_id）の label を併記（旧伝票＝null）
  if p_rule_id is null and v_chk.ext_rule_id is not null then
    select m.value->>'label' into v_label from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = v_chk.ext_rule_id;
  end if;
  -- ★0187（便 EXT・Agoora 確定 10/27（2））: 既定（p_rule_id null）＝この延長の開始時刻（＝今）の時間帯に合う行を凍結メニューから選ぶ（時間帯つき→選択中のパターン→既定）。
  --   0187 前に開いた伝票（band キーなしの凍結）・合う行なし＝v_pick null＝従来どおり（checks の ext_min／ext_fee／ext_rule_id の label）
  if p_rule_id is null then
    v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, now()) b), v_chk.ext_rule_id, null);
    if v_pick is not null and (v_pick->>'duration_min')::int >= 1 and (v_pick->>'amount')::int >= 0 then
      v_emin := (v_pick->>'duration_min')::int; v_efee := (v_pick->>'amount')::int;
      v_eunit := coalesce(nullif(v_pick->>'unit', ''), v_chk.ext_unit, v_chk.time_per); v_label := v_pick->>'label';
    end if;
  end if;
  -- ★mig0130: 防御深度(凍結値の妥当性)
  if v_eunit not in ('person','table') then raise exception 'bad time settings'; end if;
  v_units := case when v_eunit = 'person' then coalesce(v_chk.people, 1) else 1 end;  -- ★mig0130: ext_unit 起点
  select coalesce(max(sort_order), 0) + 1 into v_sort
    from public.check_lines where check_id = p_check_id;
  -- 1押し=1行(time_auto=false=部分ユニーク非対象・客確認の記録が行数で残る・取消は remove_line)
  insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                  name_snapshot, unit_price_snapshot, qty, line_total,
                                  back_snapshot, sort_order, time_auto, fee_kind)
  values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
          case when v_label is null then '延長料金(' || v_emin || '分)' else '延長料金（' || v_label || '）' end, v_efee, v_units,   -- ★23 v2: パターン名を併記
          v_efee * v_units, null, v_sort, false, 'extension')
  returning id into v_id;

  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」＝延長 1 押しにつき 1 行（延長の行とは別の行・種類は入店の VIP 料金の行と同じ kind 'charge'／fee_kind 'vip_charge'）。
  --   額と単位は伝票の凍結値（checks.vip_ext_snap＝開卓か VIP への席の移動で決まる）。null＝足さない（VIP 用の延長パターンがある店・VIP 料金の無い店・「入店時に 1 回だけ」・VIP でない席）。
  --   人ごとは押した時点の人数（延長の行と同じ）。time_auto は false＝取消は延長の行と同じく行ごと（check_remove_line）。
  v_vx_fee := (v_chk.vip_ext_snap->>'amount')::int;
  if coalesce(v_vx_fee, 0) > 0 then
    v_vx_units := case when v_chk.vip_ext_snap->>'unit' = 'person' then coalesce(v_chk.people, 1) else 1 end;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind)
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
            'VIP 料金（延長）', v_vx_fee, v_vx_units, v_vx_fee * v_vx_units, null, v_sort + 1, false, 'vip_charge')
    returning id into v_vx_id;
    perform public.audit_log_write('check_extension_add', 'check_lines:' || v_vx_id::text, null,
      (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
  end if;

  -- ★0124 裁定111-7 判断D/E/G: 延長指名料。ext_shimei は指名料の性質=延長人数(v_units)非連動・qty=1/cast
  if (select st.ext_shimei_enabled from public.stores st where st.id = v_chk.store_id) then
    select s.kind into v_seat_kind from public.seats s where s.id = v_chk.seat_id;
    select * into r_fee from public.pricing_resolve_core(
      v_chk.store_id, v_chk.started_at, 'ext_shimei', v_seat_kind, null);  -- rank 非対応(判断D)
    if r_fee.amount is not null then  -- ルールヒットなし=課金しない(skip)
      for v_nom in select cast_id from public.check_nominations
                    where check_id = p_check_id and nom_kind = 'hon' and ended_at is null
                    order by position
      loop
        select coalesce(max(sort_order), 0) + 1 into v_sort2
          from public.check_lines where check_id = p_check_id;
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, fee_kind, cast_id)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
                '延長指名料', r_fee.amount, 1, r_fee.amount, null, v_sort2, 'ext_shimei', v_nom.cast_id)
        returning id into v_id2;
        perform public.audit_log_write('check_extension_add', 'check_lines:' || v_id2::text, null,
          (select to_jsonb(l) from public.check_lines l where l.id = v_id2), v_chk.store_id);
      end loop;
    end if;
  end if;

  perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_extension_add', 'check_lines:' || v_id::text, null,
    (select to_jsonb(l) from public.check_lines l where l.id = v_id), v_chk.store_id);
  return v_id;
end $function$;
revoke execute on function public.check_extension_add(uuid, uuid) from public, anon;
grant execute on function public.check_extension_add(uuid, uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.check_time_charge_apply(p_check_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_sort int; v_paycnt int;
  v_d int; v_units int; v_blocks int; v_set_c int; v_ext_c int; v_total int;
  v_set_id uuid; v_ext_id uuid; v_k int;  -- ★mig0097: block ループ用
  v_org uuid;  -- ★0057(2)
  v_eunits int;  -- ★mig0130: ext 実効単位の units
  v_pick jsonb; v_fee_k int;  -- ★0187（便 EXT）: ブロックごとの額
  v_es_on boolean; v_es_seat text; r_es record; v_nom record; v_bstart timestamptz; v_es_id uuid;  -- ★0218（台帳の残 #47）: 自動延長の店の延長指名料
  v_vx_fee int; v_vx_units int; v_vx_from timestamptz; v_vx_id uuid; v_vx_key uuid; v_vx_before jsonb;  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_time_charge_apply');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0200（裁定473）: 会計できる卓（all／own）
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- 裁定(c): 入金後に合計が動く経路を塞ぐ（check_remove_line と同じ保守側。
  -- check_add_line の非対称は裁定台帳に既知事項として記録済み＝今回は触らない）
  select count(*) into v_paycnt from public.payments where check_id = v_chk.id;
  if v_paycnt > 0 then raise exception 'has payments'; end if;
  -- 防御深度: スナップ5値の妥当性（checks 列 CHECK が正・型/列事故の検知用＝E1【決定1】流儀）
  -- ★mig0130: 実効単位2値も防御対象へ(null は time_per へ収束=旧伝票互換)
  if v_chk.set_min < 1 or v_chk.ext_min < 1 or v_chk.set_fee < 0 or v_chk.ext_fee < 0
     or v_chk.time_per not in ('table','person')
     or coalesce(v_chk.set_unit, v_chk.time_per) not in ('table','person')
     or coalesce(v_chk.ext_unit, v_chk.time_per) not in ('table','person') then
    raise exception 'bad time settings';
  end if;

  -- サーバ計算（モック Lp 写し・経過は「完了分」＝floor・浮動小数を金額に持ち込まない）
  -- ★mig0089: 式は改稿前と逐語同一＝金額不変（行の持ち方だけ分離）
  v_d := floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int;
  if v_d < 0 then v_d := 0; end if; -- 時計逆行の防御（blocks 負値化の芽を摘む）
  -- people CHECK 現物 = (people is null or people > 0) ＝下限あり → coalesce で十分（相談役指示1）
  -- ★mig0130: units 2系統化(set=set_unit・ext=ext_unit・null→time_per=現行同値)
  v_units  := case when coalesce(v_chk.set_unit, v_chk.time_per) = 'person'
                   then coalesce(v_chk.people, 1) else 1 end;
  v_eunits := case when coalesce(v_chk.ext_unit, v_chk.time_per) = 'person'
                   then coalesce(v_chk.people, 1) else 1 end;
  v_blocks := case when v_d <= v_chk.set_min then 0
                   else (v_d - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
  if coalesce(v_chk.time_end, 'extend') <> 'extend' then v_blocks := 0; end if;   -- ★0210（起票140）: 時間で終わり（end）・時間無制限（unlimited）の初回の卓は延長しない（下で自動の延長の行も消える）。店長以上が check_set_time_end で extend に切り替えた後は今と同じ
  v_set_c := v_chk.set_fee * v_units;
  -- ★mig0097: v_ext_c は式では出せない（凍結ブロックの units は現況と異なり得る）＝
  --   行生成の後に Σline_total で実測確定し、v_total もそこで算出する

  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) into v_before
    from public.check_lines l where l.check_id = p_check_id and l.time_auto;

  -- ★mig0089: legacy 合算1行（fee_kind null）の移行吸収＝apply 自身が delete。
  --   closed 伝票は本 RPC が触れない（not open ガード）＝歴史は不変
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind is null;

  -- ★mig0097: 旧形式の合算 extension 行（block_no null）の移行吸収（0089 の fee_kind null 吸収と
  --   同型）。closed 伝票は本 RPC が触れない＝歴史不変
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no is null;

  -- ★mig0097b: check_open 由来の block_no null な set 行の移行吸収（extension null 吸収と対称）。
  --   3列ユニークは NULL distinct のため null set 行には効かず、放置すると block_no=0 行との
  --   二重化（set 額の過大計上）が起きる＝実バグの封鎖。null しか無い初回 apply でも、
  --   null+0 の二重化が既に起きた伝票でも、この delete→直後の 0 行 upsert で単一行へ収束する。
  --   check_open 側の block_no=0 化（再生産の停止）は 0098（R2-a・check_open 改稿）で実施。
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'set' and block_no is null;

  -- set 行（額>0 のみ実体化・0 なら既存 auto set 行を削除＝総額保存則）
  -- ★mig0097: block_no=0 固定（R2-7 改訂）・conflict 推論は3列。set=全遡及（現況 units）の意味論不変
  if coalesce(v_chk.set_frozen, false) then
    null;   -- ★2 0173（裁定386）: セット終了後に人数が変わった伝票＝セット行は凍結（引き直さない・削除もしない）
  elsif v_set_c > 0 then
    select coalesce(max(sort_order), 0) + 1 into v_sort
      from public.check_lines where check_id = p_check_id;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, block_no, all_in)   -- ★0210: +all_in
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
            case when v_chk.set_price_mode = 'all_in' then '初回料金(' || v_chk.set_min || '分) 税・サ込' else 'セット料金(' || v_chk.set_min || '分)' end, v_chk.set_fee, v_units, v_set_c,   -- ★0210: check_open と同じ名前
            null, v_sort, true, 'set', 0, coalesce(v_chk.set_price_mode, 'base') = 'all_in')
    on conflict (check_id, fee_kind, block_no) where time_auto do update
       set unit_price_snapshot = excluded.unit_price_snapshot,
           qty                 = excluded.qty,
           line_total          = excluded.line_total,
           name_snapshot       = excluded.name_snapshot,
           all_in              = excluded.all_in   -- ★0210
    returning id into v_set_id;
  else
    delete from public.check_lines
     where check_id = p_check_id and time_auto and fee_kind = 'set';
  end if;

  -- extension 行（★mig0097 R2-7/R2-7b: ブロック単位＝終了済みは凍結・進行中のみ現況 units）
  --   時計逆行等で v_blocks を超えた行が残った場合は削除（決定性の維持）
  --   ★mig0130: ext の units は v_eunits(ext_unit 起点)
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'extension'
     and block_no is not null and block_no > v_blocks;

  if v_blocks = 0 then
    -- ブロックなし＝額>0 のみ実体化原則（0089 の else 分岐と同義）
    -- ★0242（裁定514-4）: 単価 0（ext_fee = 0）は下のループの中へ移した＝終わったブロックの行は残す（前は全部消した）
    delete from public.check_lines
     where check_id = p_check_id and time_auto and fee_kind = 'extension';
  else
    for v_k in 1..v_blocks loop
      -- ★0242（裁定514-4）: 単価 0 の伝票＝新しい行は作らない（額>0 のみ実体化）・進行中のブロックの行は消す・終わったブロックの行は凍結のまま残す
      --   （VIP から下の席へ移し、移動先にパターンが無く店の基本の延長額が 0 の店で、もう出た VIP の延長行を消さない＝④ 返金しない）。前と同じくメニューの時間帯の行は見ない
      if v_chk.ext_fee = 0 then
        if v_d < v_chk.set_min + v_k * v_chk.ext_min then
          delete from public.check_lines
           where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no = v_k;
        end if;
        continue;
      end if;
      -- ★0187（便 EXT・Agoora 確定 10/27（2））: このブロックの開始時刻（入店＋セット＋前のブロック）の時間帯に合う行の額（長さ＝ext_min の行だけ・時間帯つき→選択中のパターン→既定）。
      --   0187 前に開いた伝票（band キーなし）・合う行なし＝従来の ext_fee
      v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min)) b), v_chk.ext_rule_id, v_chk.ext_min);
      v_fee_k := coalesce((v_pick->>'amount')::int, v_chk.ext_fee);
      select coalesce(max(sort_order), 0) + 1 into v_sort
        from public.check_lines where check_id = p_check_id;
      if v_d >= v_chk.set_min + v_k * v_chk.ext_min then
        -- 終了済みブロック＝凍結（既存行 do nothing 不触・無ければ現況 units で初回生成＝R2-7b）
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, block_no)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
                '延長料金(' || v_chk.ext_min || '分) #' || v_k, v_fee_k, v_eunits,   -- ★0187: ブロックごとの額
                v_fee_k * v_eunits, null, v_sort, true, 'extension', v_k)
        on conflict (check_id, fee_kind, block_no) where time_auto do nothing;
      else
        -- 進行中ブロック（k=v_blocks のみ到達）＝現況 units で upsert
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, block_no)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
                '延長料金(' || v_chk.ext_min || '分) #' || v_k, v_fee_k, v_eunits,   -- ★0187: ブロックごとの額
                v_fee_k * v_eunits, null, v_sort, true, 'extension', v_k)
        on conflict (check_id, fee_kind, block_no) where time_auto do update
           set unit_price_snapshot = excluded.unit_price_snapshot,
               qty                 = excluded.qty,
               line_total          = excluded.line_total,
               name_snapshot       = excluded.name_snapshot;
      end if;
    end loop;
    select l.id into v_ext_id from public.check_lines l
     where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension'
     order by l.block_no desc limit 1;
  end if;

  -- ★0218（起票167 の続き・台帳の残 #47・相談役 11/26 の便 L5 の決め 1〜3 ＝ア）: 自動延長の店の延長指名料。
  --   延長のブロック 1 つごとに、そのブロックの始まりの時刻にいた本指名 1 人につき 1 行（額＝手動の店と同じ pricing_resolve_core(ext_shimei)＝伝票の開始の時刻・卓の席種）。
  --   始まりの時刻にいた本指名＝着席（created_at）がその時刻以前・終わり（ended_at）が無いかその時刻より後・その時刻の種類が hon（kind_changed_at より前は prev_kind）。
  --   行は 1 度作ったら変えない（終わったブロックも進んでいるブロックも凍結＝idem_key＝md5('ext_shimei_auto:' 伝票:ブロック:キャスト)・on conflict do nothing）。
  --   time_auto は false（一意の決まり check_lines_one_time_auto＝伝票×種類×ブロックに 2 人目が当たる）＝block_no で自動の行と分かる（手動の延長指名料は block_no が空）。
  --   動くのは time_mode='auto' かつ延長指名 ON かつ額のある店だけ（OFF・額なし・手動の店は読むだけで何も書かない）。時間で終わり・時間無制限の初回の卓は v_blocks=0＝付かない（延長に切り替えた後に数える）。
  select (st.time_mode = 'auto' and st.ext_shimei_enabled) into v_es_on from public.stores st where st.id = v_chk.store_id;
  if coalesce(v_es_on, false) and v_blocks > 0 then
    select s.kind into v_es_seat from public.seats s where s.id = v_chk.seat_id;
    select * into r_es from public.pricing_resolve_core(v_chk.store_id, v_chk.started_at, 'ext_shimei', v_es_seat, null);
    if r_es.amount is not null then
      -- 時計の逆行などで v_blocks を超えた自動の行は消す（延長の行と同じ決定性）
      delete from public.check_lines
       where check_id = p_check_id and not time_auto and fee_kind = 'ext_shimei' and block_no is not null and block_no > v_blocks;
      for v_k in 1..v_blocks loop
        v_bstart := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
        for v_nom in select n.cast_id from public.check_nominations n
                      where n.check_id = p_check_id and n.created_at <= v_bstart
                        and (n.ended_at is null or n.ended_at > v_bstart)
                        and (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) = 'hon'
                      order by n.position, n.cast_id
        loop
          v_es_id := null;
          select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, block_no, cast_id, idem_key)
          values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  '延長指名料 #' || v_k, r_es.amount, 1, r_es.amount, null, v_sort, false, 'ext_shimei', v_k, v_nom.cast_id,
                  md5('ext_shimei_auto:' || p_check_id::text || ':' || v_k::text || ':' || v_nom.cast_id::text)::uuid)
          on conflict (idem_key) where idem_key is not null do nothing
          returning id into v_es_id;
          if v_es_id is not null then
            perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_es_id::text, null,
              (select to_jsonb(l) from public.check_lines l where l.id = v_es_id), v_chk.store_id);
          end if;
        end loop;
      end loop;
    end if;
  end if;

  -- ★332（裁定408 追補1・Agoora 2026-11-29）: 自動延長の店の VIP 料金の「延長 1 回あたり」＝延長のブロック 1 つにつき 1 行（延長の行とは別の行・種類は入店の VIP 料金の行と同じ kind 'charge'／fee_kind 'vip_charge'）。
  --   額と単位は伝票の凍結値（checks.vip_ext_snap・null＝足さない）。from があれば（途中で VIP へ移した伝票）、移した時点までに終わったブロックには付けない（裁定427 ②＝移した時点の延長から VIP）。
  --   数え方は延長の行と同じ：終わったブロックの行は凍結（無ければその時の人数で 1 度だけ作る）・進行中のブロックは今の人数に合わせる・v_blocks を超えた行は消す（時計の逆行・時間で終わりへの切替）。
  --   延長の単価が 0 の伝票には新しく付けない（延長の行を作らないのと同じ）。
  --   time_auto は false（一意の決まり check_lines_one_time_auto と check_set_people の人数の追随は、入店の VIP 料金の行＝time_auto の行だけの物）＝行の一意は idem_key（md5('vip_ext_auto:' 伝票:ブロック)・0218 の延長指名料と同じ作り）。
  --   消す・直すのはこの伝票の鍵の行だけ（合流で来たほかの伝票の行には触らない）。
  delete from public.check_lines l
   where l.check_id = p_check_id and not l.time_auto and l.fee_kind = 'vip_charge' and l.block_no is not null and l.block_no > v_blocks
     and l.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || l.block_no::text)::uuid;
  v_vx_fee := (v_chk.vip_ext_snap->>'amount')::int;
  if v_blocks > 0 and coalesce(v_vx_fee, 0) > 0 and v_chk.ext_fee > 0 then
    v_vx_units := case when v_chk.vip_ext_snap->>'unit' = 'person' then coalesce(v_chk.people, 1) else 1 end;
    v_vx_from := nullif(v_chk.vip_ext_snap->>'from', '')::timestamptz;
    for v_k in 1..v_blocks loop
      continue when v_vx_from is not null
                and v_chk.started_at + make_interval(mins => v_chk.set_min + v_k * v_chk.ext_min) <= v_vx_from;
      v_vx_key := md5('vip_ext_auto:' || p_check_id::text || ':' || v_k::text)::uuid;
      v_vx_id := null;
      select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                      name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, block_no, idem_key)
      values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
              'VIP 料金（延長） #' || v_k, v_vx_fee, v_vx_units, v_vx_fee * v_vx_units, null, v_sort, false, 'vip_charge', v_k, v_vx_key)
      on conflict (idem_key) where idem_key is not null do nothing
      returning id into v_vx_id;
      if v_vx_id is not null then
        perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_vx_id::text, null,
          (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
      elsif v_d < v_chk.set_min + v_k * v_chk.ext_min then
        -- 進行中のブロック＝今の人数に合わせる（人数が変わったときだけ書く・単価は作った時のまま）
        select l.id, to_jsonb(l) into v_vx_id, v_vx_before from public.check_lines l
         where l.idem_key = v_vx_key and l.check_id = p_check_id and l.qty is distinct from v_vx_units;
        if v_vx_id is not null then
          update public.check_lines set qty = v_vx_units, line_total = unit_price_snapshot * v_vx_units where id = v_vx_id;
          perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_vx_id::text, v_vx_before,
            (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
        end if;
      end if;
    end loop;
  end if;

  -- ★mig0097: ext は行実測で確定（凍結行の units 混在を正しく合算）
  select coalesce(sum(l.line_total), 0)::int into v_ext_c from public.check_lines l
   where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  v_total := v_set_c + v_ext_c;

    perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_time_charge_apply', 'checks:' || p_check_id::text,
    v_before,
    (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
       from public.check_lines l where l.check_id = p_check_id and l.time_auto),
    v_chk.store_id);

  return jsonb_build_object('elapsed_min', v_d, 'units', v_units, 'blocks', v_blocks,
                            'set_c', v_set_c, 'ext_c', v_ext_c, 'total', v_total,
                            'set_line_id', v_set_id, 'ext_line_id', v_ext_id,
                            'ext_units', v_eunits);  -- ★mig0130: 追加キー('units' は set 側で据え置き)
end $function$;
revoke execute on function public.check_time_charge_apply(uuid) from public, anon;
grant execute on function public.check_time_charge_apply(uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.check_move_seat(p_check_id uuid, p_to_seat_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_seat record; v_before jsonb;
  v_org uuid;  -- ★0057(2)
  -- ★0182（裁定427）: 席種が変わる移動の料金
  v_from record; v_st record; v_paid int; v_ext_n int; r_set record; r_vip record; v_sline record; v_delta int := 0;
  v_rate_old int; v_rate_new int; v_pre jsonb; v_g record; v_bx int; v_disc int; v_base int; v_moved boolean := false;
  v_ext_menu jsonb; v_dow2 int; v_bm2 int; v_settings2 jsonb; v_cutoff2 text; v_cut2 int; v_rule_name text; v_vname text; v_vid uuid; v_vunits int;
  v_from_kind text; v_to_kind text; v_snap_before jsonb; v_eline record; v_vip_ext int;
  v_pick jsonb;  -- ★0187（便 EXT）: 再凍結したメニューから今の時刻の行
  v_d2 int; v_blk int; v_keep_len boolean; v_new_rule uuid; v_new_fee int; v_new_min int; v_new_unit text; v_kfee int; v_keu int;  -- ★0242（裁定511-19・514-4）: 下へ移すとき
  v_vx_timing text; v_vx_amount int; v_vx_units int; v_vx_id uuid; v_vx_d int;  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_move_seat');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_to_seat_id is null then raise exception 'bad seat'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（B1/B2 を kiosk に出す＝確定⑦）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- ★裁定(c): 移動先 seats 行ロック（占有取得の直列化・一次防御）
  select s.id, s.org_id, s.store_id, s.is_active, s.kind into v_seat  -- ★0182: +kind
    from public.seats s where s.id = p_to_seat_id
    for update;
  if v_seat.id is null or v_seat.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_seat.store_id <> v_chk.store_id then raise exception 'bad seat'; end if;
  if not v_seat.is_active then raise exception 'inactive seat'; end if;
  if p_to_seat_id = v_chk.seat_id then raise exception 'same seat'; end if;
  -- 占有チェック（ロック下＝コミット済み状態が確定）: 主席 open ∪ 追加席（自伝票の追加席も含めて拒否＝
  -- 主席との入替は「解除→移動」の2手・org 非限定＝物理占有はより厳しく見る）
  if exists (select 1 from public.checks where seat_id = p_to_seat_id and status = 'open') then
    raise exception 'seat occupied';
  end if;
  if exists (select 1 from public.check_seats where seat_id = p_to_seat_id) then
    raise exception 'seat occupied';
  end if;
  select s.kind into v_from from public.seats s where s.id = v_chk.seat_id;  -- ★0182: 移動元の席種
  -- ★#154（裁定427 ②③・Agoora 確定 10/26 ①）: 自動延長の店は、席種が変わる移動（入金なし）の前に、移す時点までの時間料金を行にする（check_set_people と同じ呼び方）。
  --   自動延長の店の延長の行は「時間の反映」（会計タブを開いた時）にだけ出来る＝行が無いまま VIP へ移すと、下の ① が延長中なのにセットの行を VIP の額に差し替え、後の反映が過ぎたブロックまで VIP の単価・VIP のサ率で作っていた（多く請求）。
  --   先に反映すれば：終わったブロックの行は移す前の席の額で凍結・③ の旧率の母数に入る・延長指名料（自動）も移す前の席種の額・② は延長の行があるのでセットの行を変えない（移した時に進行中の行から移動先の額）。
  --   席を書き換える前に呼ぶ（反映は伝票の今の席の席種で延長指名料を引く）。入金のある卓は呼ばない（反映は 'has payments' で止まる＝⑤ 不変・移動は今までどおり通す）。手動の店は呼ばない（延長は手で足した行だけ）。
  if coalesce(v_from.kind, '卓') is distinct from coalesce(v_seat.kind, '卓')
     and not exists (select 1 from public.payments where check_id = p_check_id)
     and (select s.time_mode from public.stores s where s.id = v_chk.store_id) = 'auto' then
    perform public.check_time_charge_apply(p_check_id);
    select * into v_chk from public.checks where id = p_check_id;   -- 読み直す（反映で合計が動く＝下の監査の before と料金の計算は反映の後の値）
  end if;
  v_before := to_jsonb(v_chk);
  begin
    update public.checks set seat_id = p_to_seat_id where id = p_check_id;
  exception when unique_violation then
    -- backstop（checks_one_open_per_seat）＝ロック迂回経路が万一あっても二重主席は構造不能
    raise exception 'seat occupied';
  end;
  perform public.audit_log_write('check_move_seat', 'checks:' || p_check_id::text, v_before,
    (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);

  -- ═══ ★0182（裁定427・C2-23）: 席種が変わるときの料金 ═══
  --   ⑤ 入金済みの卓は不変（裁定424 と同じ）／同種間＝不変／④ 下位へ＝VIP 料金の行は残す（返金しない）＝サ率だけ移動時点から新しい率。
  --   ③ サ率＝stores.service_rate_by_seat（0175 ★11・seats.kind がキー・小文字も可・無ければ店の率）を移動時点から。移動前に確定した行は旧率のまま
  --      ＝pay_group ごとに「移動時点の母数（割引後・手数料行を除く）」と「その母数×旧率」を checks.service_pre に凍結し、check_group_due が凍結額＋増分×新率で計算する。
  --   ① 上位へ（セット中＝延長行なし）＝通常セット行を VIP セット料金（pricing_resolve_core 'set'・seat_kind VIP・入店時刻で解決）の行に差し替える（置換・qty 据え置き）。
  --   ② 上位へ（延長中）＝入店時のセット行は変えない。移動した延長行（最後の延長行）から VIP 料金＝VIP 用の延長パターン（seat_kind VIP）があればそれ・無ければ 通常延長額＋（VIP セット−通常セット）（Agoora 確定 10/26 ①）。延長パターンも移動時点で再凍結＝以後の延長（check_extension_add）も VIP 額。
  --      VIP チャージ（vip_charge・入店 1 回）がまだ無ければ check_open と同じ形で 1 行（額>0 のみ）。
  v_from_kind := coalesce(v_from.kind, '卓'); v_to_kind := coalesce(v_seat.kind, '卓');
  select count(*) into v_paid from public.payments where check_id = p_check_id;
  if v_from_kind is distinct from v_to_kind and v_paid = 0 then
    select * into v_st from public.stores where id = v_chk.store_id;
    v_rate_old := v_chk.service_rate;
    v_rate_new := coalesce(nullif(trim(v_st.service_rate_by_seat->>v_to_kind), '')::int,
                           nullif(trim(v_st.service_rate_by_seat->>lower(v_to_kind)), '')::int,
                           v_st.service_rate);
    if v_rate_new < 0 or v_rate_new > 100 then v_rate_new := v_st.service_rate; end if;
    -- ③ 旧率の凍結（pay_group ごと・2 回目以降の移動は前回の凍結分に増分だけ足す）
    if v_rate_new is distinct from v_rate_old then
      v_pre := coalesce(v_chk.service_pre, '{}'::jsonb);
      for v_g in select distinct pay_group from public.check_lines where check_id = p_check_id loop
        select coalesce(sum(line_total) filter (where kind <> 'discount' and fee_kind is distinct from 'pay_fee' and not all_in), 0)::int,   -- ★0210: 込みの行はサ料の母数に入れない（check_group_due と同じ）
               coalesce(sum(line_total) filter (where kind = 'discount' and fee_kind is distinct from 'pay_discount_total'), 0)::int   -- ★0187（便 CASH）: 「合計から」の割引はサ料の母数に入れない
          into v_bx, v_disc
          from public.check_lines where check_id = p_check_id and pay_group = v_g.pay_group;
        if v_g.pay_group = 'A' then
          v_bx := v_bx + coalesce((select sum(r.amount) from public.check_referrals r where r.check_id = p_check_id and r.burden = 'customer'), 0)::int;
        end if;
        v_base := greatest(0, v_bx - v_disc);
        v_pre := v_pre || jsonb_build_object(v_g.pay_group, jsonb_build_object(
          'amount', coalesce((v_pre->v_g.pay_group->>'amount')::int, 0)
                    + round(greatest(0, v_base - coalesce((v_pre->v_g.pay_group->>'base')::int, 0)) * v_rate_old / 100.0)::int,
          'base', v_base));
      end loop;
      update public.checks set service_rate = v_rate_new, service_pre = v_pre where id = p_check_id;
      v_moved := true;
    end if;
    -- ①② 上位へ（VIP）
    if v_to_kind = 'VIP' then
      select * into r_set from public.pricing_resolve_core(v_chk.store_id, v_chk.started_at, 'set', 'VIP', null, v_chk.category_id);
      select count(*) into v_ext_n from public.check_lines where check_id = p_check_id and fee_kind = 'extension';
      if r_set.rule_id is not null and r_set.amount is not null then
        v_delta := case when coalesce(v_chk.first_visit, false) then 0 else greatest(0, r_set.amount - coalesce(v_chk.set_fee, 0)) end;   -- ★0210（相談役 11/25）: 初回の卓は差額を延長に足さない
        if v_ext_n = 0 and not coalesce(v_chk.first_visit, false) then   -- ★0210: 初回の卓はセットを VIP のセットに差し替えない（初回の約束の額を守る）
          select * into v_sline from public.check_lines
           where check_id = p_check_id and time_auto and fee_kind = 'set' and block_no = 0 limit 1;
          if v_sline.id is not null then
            select r.name into v_rule_name from public.pricing_rules r where r.id = r_set.rule_id;
            v_snap_before := to_jsonb(v_sline);
            update public.check_lines
               set unit_price_snapshot = r_set.amount, line_total = r_set.amount * qty,
                   name_snapshot = 'セット料金(' || coalesce(r_set.duration_min, v_chk.set_min) || '分)'
             where id = v_sline.id;
            update public.checks set set_fee = r_set.amount, set_rule_id = r_set.rule_id, set_rule_name = v_rule_name where id = p_check_id;
            perform public.audit_log_write('check_move_seat_set_line', 'check_lines:' || v_sline.id::text, v_snap_before,
              (select to_jsonb(l) from public.check_lines l where l.id = v_sline.id), v_chk.store_id);
            v_moved := true;
          end if;
        end if;
      end if;
      -- ② 延長パターンの再凍結（check_open の ext_menu_snap と鏡像・seat_kind VIP・区分＝伝票の凍結値・時刻＝今）
      select b.biz_dow, b.biz_min into v_dow2, v_bm2 from public.biz_minutes_of(v_chk.store_id, now()) b;
      v_settings2 := coalesce(v_st.settings_json, '{}'::jsonb);
      v_cutoff2 := coalesce(nullif(trim(v_settings2->>'biz_cutoff_hm'), ''), '06:00');
      v_cut2 := split_part(v_cutoff2, ':', 1)::int * 60 + split_part(v_cutoff2, ':', 2)::int;
      -- ★0187（便 EXT）: VIP 用の延長パターンを時間帯を問わず全行（band つき）＝check_open と同じ部品（ext_menu_build・p_vip_only）
      v_ext_menu := public.ext_menu_build(v_chk.store_id, 'VIP', v_chk.category_id, now(), v_chk.ext_min, v_chk.time_per, true);
      v_pick := coalesce(public.ext_menu_pick(v_ext_menu, v_bm2, null, null), v_ext_menu->0);   -- ★0187: 既定＝今の時刻の時間帯に合う行（無ければ先頭＝従来）
      if jsonb_array_length(v_ext_menu) > 0 then
        update public.checks
           set ext_menu_snap = v_ext_menu,
               ext_rule_id = (v_pick->>'rule_id')::uuid,   -- ★0187: 今の時刻の行（従来＝先頭）
               ext_fee = (v_pick->>'amount')::int,
               ext_min = coalesce((v_pick->>'duration_min')::int, ext_min)
         where id = p_check_id;
        v_moved := true;
        v_vip_ext := (v_pick->>'amount')::int;   -- ★0187
      elsif v_delta > 0 then
        v_vip_ext := coalesce(v_chk.ext_fee, 0) + v_delta;
        update public.checks
           set ext_fee = ext_fee + v_delta,
               ext_menu_snap = (select coalesce(jsonb_agg(m.value || jsonb_build_object(
                                  'amount', (m.value->>'amount')::int + v_delta,
                                  'label', '延長 ' || (m.value->>'duration_min') || '分 ¥' || ((m.value->>'amount')::int + v_delta))), '[]'::jsonb)
                                 from jsonb_array_elements(coalesce(ext_menu_snap, '[]'::jsonb)) m)
         where id = p_check_id;
        v_moved := true;
      end if;
      -- ★Agoora 確定 10/26 ①: 延長中の移動＝移動した時点の延長行（最後の延長行）を VIP 額に置き換える（セット行は不変・それより前の延長行も不変）
      if v_ext_n > 0 and v_vip_ext is not null then
        select * into v_eline from public.check_lines
         where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
        -- ★#154: 自動延長のブロックの行は、進行中のブロックだけ VIP 額にする。終わったブロックの行（区切りちょうどの 1 分に移すと「最後の延長行」がこれになる）は移す前の席の額のまま
        --   ＝② 移動した延長行から VIP（下へ移す枝＝0242 の「今のブロックの行だけ」と同じ見方・経過の数え方は check_time_charge_apply と同じ）。手で足した延長の行（block_no が空）は前と同じ
        if v_eline.id is not null and v_eline.unit_price_snapshot < v_vip_ext
           and not (coalesce(v_eline.time_auto, false) and v_eline.block_no is not null
                    and greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int) >= v_chk.set_min + v_eline.block_no * v_chk.ext_min) then
          v_snap_before := to_jsonb(v_eline);
          update public.check_lines set unit_price_snapshot = v_vip_ext, line_total = v_vip_ext * qty, name_snapshot = name_snapshot || '（VIP）' where id = v_eline.id;
          perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
            (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
          v_moved := true;
        end if;
      end if;
      -- VIP チャージ（入店 1 回の行）＝無ければ 1 行（check_open と同じ形）
      select * into r_vip from public.pricing_resolve_core(v_chk.store_id, now(), 'vip_charge', 'VIP', null, v_chk.category_id);
      if r_vip.rule_id is not null and r_vip.amount is not null
         and not exists (select 1 from public.check_lines where check_id = p_check_id and fee_kind = 'vip_charge') then
        v_vunits := case when coalesce(r_vip.billing_unit, v_chk.time_per) = 'person' then coalesce(v_chk.people, 1) else 1 end;
        if r_vip.amount * v_vunits > 0 then
          select r.name into v_vname from public.pricing_rules r where r.id = r_vip.rule_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, block_no)
          values (v_org, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  coalesce(v_vname, 'VIPチャージ'), r_vip.amount, v_vunits, r_vip.amount * v_vunits,
                  null, 2, true, 'vip_charge', 0)
          returning id into v_vid;
          update public.checks set vip_charge_fee = r_vip.amount, vip_charge_unit = coalesce(r_vip.billing_unit, v_chk.time_per) where id = p_check_id;
          perform public.audit_log_write('check_move_seat_vip_line', 'check_lines:' || v_vid::text, null,
            (select to_jsonb(l) from public.check_lines l where l.id = v_vid), v_chk.store_id);
          v_moved := true;
        end if;
      end if;
      -- ★332（裁定408 追補1・裁定427 ②・Agoora 2026-11-29）: VIP へ移した伝票の VIP 料金の「延長 1 回あたり」を、移した時点で凍結（checks.vip_ext_snap・from＝今＝移した時点の延長から）。
      --   足すのは次の全部がそろうときだけ：VIP 料金のルールが当たる・「セットごと」・延長 1 回あたりの額が 0 より大きい・VIP 用の延長パターンが無い（上の v_ext_menu が空）・
      --   上で延長の額に差額（VIP のセット − 通常のセット）を乗せていない（v_delta = 0）。
      --   VIP 用の延長パターンがある＝延長の額がもう VIP の額＝重ねない。差額を乗せた伝票＝延長の額にもう VIP の上乗せが入っている＝重ねない（★READY の決めの問い 1：重ねる読みなら下の「and v_delta = 0」の 1 行を外す）。
      --   そろわないときは null にする（VIP → 下 → VIP と移した伝票に前の凍結を残さない）。入金のある卓・同じ席種の間はこの枝に来ない＝今のまま（⑤）。
      v_vx_amount := null;
      if r_vip.rule_id is not null then
        select r.vip_timing, r.vip_ext_amount into v_vx_timing, v_vx_amount from public.pricing_rules r where r.id = r_vip.rule_id;
        if (v_vx_timing = 'per_set' and coalesce(v_vx_amount, 0) > 0
            and jsonb_array_length(v_ext_menu) = 0
            and v_delta = 0
           ) is not true then
          v_vx_amount := null;
        end if;
      end if;
      if v_vx_amount is not null or v_chk.vip_ext_snap is not null then
        update public.checks
           set vip_ext_snap = case when v_vx_amount is null then null
                                   else jsonb_build_object('amount', v_vx_amount, 'unit', coalesce(r_vip.billing_unit, v_chk.time_per), 'rule_id', r_vip.rule_id, 'from', now()) end
         where id = p_check_id;
        v_moved := true;
      end if;
      -- 手動の店：移した時に進行中の延長（最後の延長の行・買った延長の時間の中）に 1 行（裁定427 ②＝移動した延長行から VIP）。同じ延長の行に 2 度は付けない（idem_key）。
      --   自動延長の店は、時間の反映（check_time_charge_apply）が from を見て、移した時に進行中のブロックから作る。
      if v_vx_amount is not null and coalesce(v_st.time_mode, '') <> 'auto' and v_ext_n > 0 then
        v_vx_d := greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int);
        select * into v_eline from public.check_lines
         where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
        if v_eline.id is not null and not coalesce(v_eline.time_auto, false) and v_vx_d < v_chk.set_min + v_ext_n * v_chk.ext_min then
          v_vx_units := case when coalesce(r_vip.billing_unit, v_chk.time_per) = 'person' then coalesce(v_chk.people, 1) else 1 end;
          v_vx_id := null;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, idem_key)
          values (v_org, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  'VIP 料金（延長）', v_vx_amount, v_vx_units, v_vx_amount * v_vx_units, null,
                  (select coalesce(max(l.sort_order), 0) + 1 from public.check_lines l where l.check_id = p_check_id), false, 'vip_charge',
                  md5('vip_ext_move:' || v_eline.id::text)::uuid)
          on conflict (idem_key) where idem_key is not null do nothing
          returning id into v_vx_id;
          if v_vx_id is not null then
            perform public.audit_log_write('check_move_seat_vip_ext_line', 'check_lines:' || v_vx_id::text, null,
              (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
          end if;
        end if;
      end if;
    end if;
    -- ★0242（裁定511-19・514-4）: VIP から下の席へ（入金の無い卓だけ＝⑤）＝この先の延長と、移した時に進行中の延長の行を、移動先の席種の額にする（上へ移すときの ② の鏡）。
    --   移す前に終わった行（VIP のセット・終わった VIP の延長行・VIP チャージ）は変えない＝④ 返金しない。サ率は上の ③ のとおり移動時点から移動先の率。
    --   移動先の席種の延長パターンを今の時刻で再凍結（check_open と同じ部品 ext_menu_build）。パターンが無ければ店の基本の延長（stores.ext_fee・ext_rule_id は空・メニュー []）。
    --   延長の長さ（ext_min）：自動延長の店で延長に入った後（延長の行がある・セットの時間を過ぎた）は変えない＝ブロックの区切りを動かさない
    --     （区切りが変わると check_time_charge_apply がブロックを数え直し、終わったブロックの行を消す・引き直す）。額は移動先の同じ長さの行・無ければ移動先の今の行の額（1 ブロックの額）。
    --     セットの時間の中（延長の行が無い）と手動の店は移動先の長さにする（前の版と同じ）。延長の単位（ext_unit）は移動先の行に合わせる。
    if v_from_kind = 'VIP' and v_to_kind <> 'VIP' then
      select b.biz_min into v_bm2 from public.biz_minutes_of(v_chk.store_id, now()) b;
      v_d2 := greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int);   -- 経過（完了分）＝check_time_charge_apply と同じ数え方
      select count(*) into v_ext_n from public.check_lines where check_id = p_check_id and fee_kind = 'extension';
      v_keep_len := coalesce(v_st.time_mode, '') = 'auto' and (v_ext_n > 0 or v_d2 >= v_chk.set_min);
      v_ext_menu := public.ext_menu_build(v_chk.store_id, v_to_kind, v_chk.category_id, now(), v_st.ext_min, v_chk.time_per, false);
      if jsonb_array_length(v_ext_menu) > 0 then
        v_pick := coalesce(case when v_keep_len then public.ext_menu_pick(v_ext_menu, v_bm2, null, v_chk.ext_min) end,
                           public.ext_menu_pick(v_ext_menu, v_bm2, null, null), v_ext_menu->0);
        v_new_rule := (v_pick->>'rule_id')::uuid;
        v_new_fee  := (v_pick->>'amount')::int;
        v_new_min  := case when v_keep_len then v_chk.ext_min else coalesce((v_pick->>'duration_min')::int, v_st.ext_min) end;
        v_new_unit := coalesce(v_pick->>'unit', v_chk.time_per);
      else
        v_ext_menu := '[]'::jsonb; v_new_rule := null; v_new_fee := v_st.ext_fee;
        v_new_min  := case when v_keep_len then v_chk.ext_min else v_st.ext_min end;
        v_new_unit := v_chk.time_per;
      end if;
      update public.checks
         set ext_menu_snap = v_ext_menu, ext_rule_id = v_new_rule, ext_fee = v_new_fee, ext_min = v_new_min, ext_unit = v_new_unit,
             vip_ext_snap = null   -- ★332: 下の席へ移した後の延長には VIP 料金の「延長 1 回あたり」を足さない（もう出た行は消さない＝④ 返金しない）
       where id = p_check_id;
      v_moved := true;
      -- 514-4: 移した時に進行中の延長の行も移動先の額（上へ移すときに最後の延長行を VIP 額にする 10/26 ① の鏡）。額 0 なら行を消す（額>0 のみ実体化）。
      if v_ext_n > 0 then
        v_keu := case when v_new_unit = 'person' then coalesce(v_chk.people, 1) else 1 end;
        if coalesce(v_st.time_mode, '') = 'auto' then
          -- 自動延長：今のブロック（check_time_charge_apply と同じ数え方・区切りは上で変えていない）の行だけ。終わったブロックの行は凍結のまま。
          --   額は check_time_charge_apply が進行中のブロックに付ける額と同じ（ブロックの始まりの時刻の時間帯・選んだ行・長さ＝区切り）
          v_blk := case when v_d2 <= v_chk.set_min then 0 else (v_d2 - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
          if v_blk > 0 and v_d2 < v_chk.set_min + v_blk * v_chk.ext_min then
            select * into v_eline from public.check_lines
             where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no = v_blk;
            if v_eline.id is not null then
              v_kfee := coalesce((public.ext_menu_pick(v_ext_menu,
                          (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_chk.started_at + make_interval(mins => v_chk.set_min + (v_blk - 1) * v_chk.ext_min)) b),
                          v_new_rule, v_new_min)->>'amount')::int, v_new_fee);
              if v_new_fee = 0 then v_kfee := 0; end if;   -- check_time_charge_apply（0242 ★2）と同じ：単価 0 の伝票は 0
              v_snap_before := to_jsonb(v_eline);
              if v_kfee * v_keu > 0 then
                update public.check_lines
                   set unit_price_snapshot = v_kfee, qty = v_keu, line_total = v_kfee * v_keu, name_snapshot = regexp_replace(name_snapshot, '（VIP）$', '')
                 where id = v_eline.id;
                perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
                  (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
              else
                delete from public.check_lines where id = v_eline.id;
                perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before, null, v_chk.store_id);
              end if;
            end if;
          end if;
        else
          -- 手動の店：最後の延長行（上へ移すときと同じ選び方）を、買った延長の時間の中（入店＋セット＋延長の行の数×長さ が今より後）で、移動先の額より高いときだけ
          select * into v_eline from public.check_lines
           where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
          if v_eline.id is not null and not v_eline.time_auto and v_d2 < v_chk.set_min + v_ext_n * v_chk.ext_min and v_eline.unit_price_snapshot > v_new_fee then
            v_snap_before := to_jsonb(v_eline);
            if v_new_fee > 0 then
              update public.check_lines
                 set unit_price_snapshot = v_new_fee, line_total = v_new_fee * qty, name_snapshot = regexp_replace(name_snapshot, '（VIP）$', '')
               where id = v_eline.id;
              perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
                (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
            else
              delete from public.check_lines where id = v_eline.id;
              perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before, null, v_chk.store_id);
            end if;
          end if;
        end if;
      end if;
    end if;
    if v_moved then
      perform public.check_recalc(p_check_id);
      perform public.audit_log_write('check_move_seat_pricing', 'checks:' || p_check_id::text,
        jsonb_build_object('from_kind', v_from_kind, 'to_kind', v_to_kind, 'service_rate', v_rate_old, 'set_fee', v_chk.set_fee, 'ext_fee', v_chk.ext_fee, 'ext_rule_id', v_chk.ext_rule_id),
        (select jsonb_build_object('service_rate', ch.service_rate, 'service_pre', ch.service_pre, 'set_fee', ch.set_fee, 'set_rule_id', ch.set_rule_id, 'ext_fee', ch.ext_fee, 'ext_rule_id', ch.ext_rule_id, 'total', ch.total,
                                   'ext_min', ch.ext_min, 'ext_unit', ch.ext_unit,   -- ★0242: 下へ移した後の延長の単価の確かめ用
                                   'vip_ext_snap', ch.vip_ext_snap)   -- ★332
           from public.checks ch where ch.id = p_check_id),
        v_chk.store_id);
    end if;
  end if;
end $function$;
revoke execute on function public.check_move_seat(uuid, uuid) from public, anon;
grant execute on function public.check_move_seat(uuid, uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

commit;
