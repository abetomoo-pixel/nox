-- 0279_ext_nom_bill_567（延長指名の作り替え ②請求＝裁定567・568・525・起草だけ＝当てない・番号は0279＝① 0278 の後。順が変われば番号だけ替える）
--   名前：ext_nom_bill_567（番号 0279）。決め：台帳の裁定567（11 点）・裁定568（問い 1〜9）・裁定525（1〜9・同伴の 1 行）。設計：docs/tmp/ext_nom_1202/PLAN.md・docs/tmp/ext_shimei_design_1127.md・_add2.md の 2-2・3-1・3-2。
--   生成：docs/tmp/night_1202/c8_ext_nom/gen/gen_mig2.cjs（関数の本文は本番の今と md5(prosrc の CR 抜き) が同じ mig のファイルから切り出し、置き換えを 1 回ずつ当てた＝当たらなければ止まる）。
--   翻訳元（本番の今）：check_open／check_extension_add／check_time_charge_apply＝0259_vip_ext_332_fn_after154.sql（md5 23cf3849…／63d213de…／a12fd7dd…＝0259 の頭の「当てた後」）・
--     ext_menu_build＝0187_cash_ext_menu.sql（52acaa4a…）・set_pricing_rule＝0224_ext_pattern_uncap.sql（784aad8f…）・comp_plan_ext_set＝0202f_host_core.sql（8d19eba7…）・
--     store_copy_settings＝0277_shift_flow_589.sql（★版 3：0277 の後＝本番 12/8 の今 9f37dcf2…＝0210 版 3 に 0277 の 2 鍵 wish_off_deadline_days・wish_off_deadline_hm を足した本文。この 2 鍵は残す）。md5 の後ろ＝本番 11/29 の写し docs/tmp/live_1129/functions_index.txt（その後の mig 0256〜0268 はこの 4 本を作り直していない）。
--   前提：① 0278（check_extensions・check_ext_nominations・新しい列）が当たっている（下の柵で見る）。
--   中身：
--     A 旗の鍵 'ext_nom_v2'（feature_flags の CHECK に 1 つ）。旗が false の間（既定）は、どの伝票も前の版（ext_rule_ver=1）で開く＝当てた日に請求は 1 円も動かない（追補 2 の 3-1 の 4）。
--     B ① と ② の間の延長の行の割合を埋め直し・延長でない行の割合は null・CHECK pricing_rules_ext_pct_kind_check（延長でない行は割合を持たない・延長の行の null は許して読む側が初期値で読む）。
--     C ext_menu_build：凍結メニューの各項目に fee_pct／back_pct。
--     D check_open：ext_rule_ver（旗で 1 か 2）と free_nom_back（店の値）を刻む。
--     E ext_nom_attach（新しい内部の部品）：回ごとのキャスト 1 人＝基の指名料×割合（切り捨て）・0 なら請求の行なし・支給対象の判定。
--     F check_extension_add：新しい版の伝票だけ、回の記録と本指名・場内の延長指名料・手で選んだ印があれば時間帯つきの行より選択中のパターン。前の版の伝票は 11/26 の段（本指名だけ・ext_shimei の額）のまま。
--     G check_time_charge_apply：新しい版の伝票だけ、ブロックごとの回の記録と本指名・場内の延長指名料・取り消した回（③）を入れ直さない・回の単価の凍結（回の記録が正）・手で選んだ印。前の版は 0218 の段のまま。
--     H set_pricing_rule：延長の行の割合 2 つ（引数 2 つ・初期値の決まり・567-8 の柵）。I comp_plan_ext_set：hon_ext_back／jonai_ext_back。J store_copy_settings：新しい列 5 つを写す。
--   ③（0280）に回した物：check_set_ext_rule（次の延長から・手で選んだ印を書く）・延長の訂正と取消（新しい 2 本）・check_remove_line（延長と延長指名料の行を断る）・check_move_seat（席の移動で直した延長の行に回の記録を合わせる）。
--   ★①②③は同じ便で続けて当てる（② だけを先に当てる形は採らない＝相談役 12/2 17:36）。② の F・G の「手で選んだ印」は ③ の check_set_ext_rule が書くまで false のまま。
--   請求が変わるのは旗を true にした店で、その後に開いた伝票だけ（裁定525-4）。給与は client の lib（collect・pay ほか）が check_ext_nominations を読むまで延長のバックは出ない＝旗は lib が出てから true にする（順＝② → 画面の束 B・C → 旗）。
--   数：関数 539 → 541（+2＝ext_nom_attach・check_group_paid・set_pricing_rule は落として作る＝±0）・表とポリシーは ±0（①の後 136／156）。
--   単一トランザクション（begin から commit; まで・commit; は最後の 1 つ）。lock：pricing_rules（行の更新と CHECK）・feature_flags（CHECK）の錠を取る＝営業の外で当てる。
--   事前確認：pre.sql（NG で始まる行が無ければ当ててよい）。検証クエリ：ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・番号の行の ok が全部 true）。

begin;
set local lock_timeout = '10s';

-- ═══ 柵：①（0278）が先に当たっている事（無ければ、この字を整数に直せずにここで止まる＝何も変わらない） ═══
select (select '① 0278 ext_nom_vessel_567 が無い（check_extensions・checks.ext_rule_ver）＝① を先に当てる' where to_regclass('public.check_extensions') is null or not exists (select 1 from pg_attribute a where a.attrelid = 'public.checks'::regclass and a.attname = 'ext_rule_ver' and not a.attisdropped))::int as vessel_guard;

-- ═══ A 旗の鍵 'ext_nom_v2'（新しい版で開く・店の行が先・会社の行・既定 false）＝feature_flags の鍵の CHECK に 1 つ足す（値を足すだけ・今の行は全部通る）。書くのは開発の側（flag_set の白名単には足さない＝owner の画面から触らせない） ═══
alter table public.feature_flags drop constraint feature_flags_key_check;
alter table public.feature_flags add constraint feature_flags_key_check check (key in ('staff_shift','reopen_flow','qr_order','notify','ext_nom_v2'));

-- ═══ B ① と ② の間に作られた延長の行（割合 null）を初期値の決まりで埋め直す（裁定567-5・①の README 8 節の 4）・延長でない行の割合は null に（set_pricing_rule の update が fee_kind を変えた行） ═══
update public.pricing_rules r
   set ext_fee_pct  = case when coalesce(r.duration_min, s.ext_min) < s.ext_min then 50 else 100 end,
       ext_back_pct = case when coalesce(r.duration_min, s.ext_min) < s.ext_min then 50 else 100 end
  from public.stores s
 where s.id = r.store_id and r.fee_kind = 'extension' and r.ext_fee_pct is null;
update public.pricing_rules set ext_fee_pct = null, ext_back_pct = null where fee_kind <> 'extension' and (ext_fee_pct is not null or ext_back_pct is not null);
-- 延長でない行は割合を持たない（延長の行の null は許す＝デモの入れ直しの種・検査の直の insert・店の写しが列を知らなくても落ちない・読む側 ext_menu_build が初期値の決まりで読む）
alter table public.pricing_rules add constraint pricing_rules_ext_pct_kind_check check (fee_kind = 'extension' or (ext_fee_pct is null and ext_back_pct is null));

-- ═══ C 凍結メニューに割合 2 つ（ext_menu_build・内部・ACL は今のまま＝CREATE OR REPLACE） ═══
CREATE OR REPLACE FUNCTION public.ext_menu_build(p_store_id uuid, p_seat_kind text, p_category_id uuid, p_at timestamp with time zone, p_ext_min integer, p_time_per text, p_vip_only boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0187（便 EXT・Agoora 確定 10/27（2））: 延長パターンの凍結メニュー＝その営業日の曜日・その席種（p_vip_only＝VIP 用だけ）・区分の行を「時間帯を問わず」全部。
--   各項目に band（営業日の分＝締めの時刻より前は +1440・時間帯なし＝null）を持たせる＝ext_menu_pick が延長の開始時刻で行を選ぶ。
--   band キーの有無が「新しい形」の印（0187 前の凍結＝band キーなし＝ext_menu_pick は null＝従来の選び方に戻る）。並びは従来と同じ（既定→priority→区分一致→作成順）。
declare
  v_dow int; v_bm int; v_settings jsonb; v_cutoff text; v_cut int; v_menu jsonb;
  v_sext int;   -- ★0279（裁定567-5）: 店の基本の延長の分（割合が未設定の行の初期値の決まりに使う）
begin
  select b.biz_dow, b.biz_min into v_dow, v_bm from public.biz_minutes_of(p_store_id, p_at) b;
  select s.settings_json into v_settings from public.stores s where s.id = p_store_id;
  v_cutoff := coalesce(nullif(trim(coalesce(v_settings, '{}'::jsonb)->>'biz_cutoff_hm'), ''), '06:00');
  v_cut := split_part(v_cutoff, ':', 1)::int * 60 + split_part(v_cutoff, ':', 2)::int;
  select s.ext_min into v_sext from public.stores s where s.id = p_store_id;   -- ★0279
  select coalesce(jsonb_agg(jsonb_build_object(
           'rule_id', r.id,
           'duration_min', coalesce(r.duration_min, p_ext_min),
           'amount', r.amount,
           'unit', coalesce(r.billing_unit, p_time_per),
           'is_default', r.is_default_ext,
           -- ★0279（裁定567-4・567-5）: 行の割合 2 つ（指名料・バック＝100／50／0）を凍結。未設定（null＝demo の種・検査の直の insert・① と ② の間の写し）は初期値の決まり（行の分 ＜ 店の ext_min → 50・ほか 100）
           'fee_pct', coalesce(r.ext_fee_pct, case when coalesce(r.duration_min, v_sext) < v_sext then 50 else 100 end),
           'back_pct', coalesce(r.ext_back_pct, case when coalesce(r.duration_min, v_sext) < v_sext then 50 else 100 end),
           'label', '延長 ' || coalesce(r.duration_min, p_ext_min) || '分 ¥' || r.amount,
           'band', case when r.time_from_min is null then null else jsonb_build_object(
                     'from', case when r.time_from_min < v_cut then r.time_from_min + 1440 else r.time_from_min::int end,
                     'to',   case when r.time_to_min <= v_cut then r.time_to_min + 1440 else r.time_to_min::int end) end)
         order by r.is_default_ext desc, r.priority asc, (r.category_id is not null) desc, r.created_at asc, r.id asc), '[]'::jsonb)
    into v_menu
    from public.pricing_rules r
   where r.store_id = p_store_id
     and r.is_active
     and r.fee_kind = 'extension'
     and (case when p_vip_only then r.seat_kind = 'VIP' else (r.seat_kind is null or r.seat_kind = coalesce(p_seat_kind, '卓')) end)
     and (r.rank_id is null)
     and (r.category_id is null or r.category_id = p_category_id)
     and (r.dow_mask is null or ((r.dow_mask >> v_dow) & 1) = 1);
  return v_menu;
end $function$;

-- ═══ D 開卓で版と無料の指名のバックを刻む（check_open） ═══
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
  v_xver := case when coalesce((select f.enabled from public.feature_flags f where f.org_id = v_org and f.store_id = v_seat.store_id and f.key = 'ext_nom_v2'),
                               (select f.enabled from public.feature_flags f where f.org_id = v_org and f.store_id is null and f.key = 'ext_nom_v2'),
                               false) then 2 else 1 end;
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

-- ═══ E 内部の部品（新しい）：回ごとのキャスト 1 人分（ext_nom_attach・4 ロール revoke・grant なし） ═══
CREATE OR REPLACE FUNCTION public.ext_nom_attach(p_ext_id uuid, p_cast_id uuid, p_nom_kind text, p_block_no integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0279（裁定567-2・567-3・567-8・568-1〜3・525-1・525-3）: 延長の回 1 つに、キャスト 1 人の行（check_ext_nominations）と、額が 0 より大きければ延長指名料の請求の行（check_lines）を作る。内部の部品（4 ロール revoke・呼ぶのは check_extension_add と check_time_charge_apply）。
--   基の指名料＝その子の本指名料／場内指名料を今の指名料の行と同じ引き方で引く（pricing_resolve_core(店, 伝票の started_at, 種類, 卓の席種, その子のランク)・無ければ店の hon_fee／jonai_fee＝check_set_nominations と同じ）。
--   額＝基 × 回の fee_pct ÷ 100（整数の割り算＝1 円未満の切り捨て＝裁定525-1）。0 なら請求の行は作らない（回には数える＝裁定525-3）。
--   支給対象（back_eligible）＝回の fee_pct > 0 かつ back_pct > 0 かつ（基 > 0 か、伝票の刻み free_nom_back が false でない）。fee_pct 0 の行＝バックなし（裁定567-8）。基 0＝無料の指名（568-1）＝刻みが false なら外す（568-2・568-3・刻み null＝今の動き＝付く）。
--   バックの額はここで持たない（給与の計算＝プランの延長時のバック額×back_pct÷100・行ごと切り捨て＝裁定525-2）。
--   二重防御：行を書く内部の関数＝冒頭で null の柵と org の照合（原則 8）。同じ回の同じ子は 1 行（一意 (extension_id, cast_id)・請求の行は idem_key）＝何度呼んでも同じ。
declare
  v_org uuid; v_ext record; v_chk record; v_rank uuid; v_seat_kind text; r_fee record;
  v_fk text; v_base int; v_fee int; v_lid uuid; v_id uuid; v_elig boolean;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if p_nom_kind is null or p_nom_kind not in ('hon', 'jonai') then raise exception 'bad nom_kind'; end if;
  select * into v_ext from public.check_extensions where id = p_ext_id;
  if v_ext.id is null or v_ext.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_ext.status <> 'active' then return null; end if;   -- 取り消した回には付けない
  select * into v_chk from public.checks where id = v_ext.check_id and org_id = v_org;
  if v_chk.id is null then raise exception 'forbidden'; end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if exists (select 1 from public.check_ext_nominations n where n.extension_id = p_ext_id and n.cast_id = p_cast_id) then return null; end if;
  select c.rank_id into v_rank from public.casts c where c.id = p_cast_id and c.org_id = v_org and c.store_id = v_chk.store_id;
  if not found then raise exception 'forbidden'; end if;
  select s.kind into v_seat_kind from public.seats s where s.id = v_chk.seat_id;
  v_fk := case p_nom_kind when 'hon' then 'hon_shimei' else 'jonai_shimei' end;
  select * into r_fee from public.pricing_resolve_core(v_chk.store_id, v_chk.started_at, v_fk, v_seat_kind, v_rank);
  if r_fee.amount is not null then
    v_base := r_fee.amount;
  else
    select case when p_nom_kind = 'hon' then st.hon_fee else st.jonai_fee end into v_base from public.stores st where st.id = v_chk.store_id;
  end if;
  v_base := greatest(coalesce(v_base, 0), 0);
  v_fee := (v_base * v_ext.fee_pct) / 100;   -- 整数の割り算＝切り捨て（裁定525-1）
  v_elig := v_ext.fee_pct > 0 and v_ext.back_pct > 0 and (v_base > 0 or coalesce(v_chk.free_nom_back, true));
  if v_fee > 0 then
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, block_no, cast_id, idem_key)
    values (v_chk.org_id, v_chk.store_id, v_chk.id, null, 'charge', 'A',
            case p_nom_kind when 'hon' then '延長本指名料' else '延長場内指名料' end || case when p_block_no is null then '' else ' #' || p_block_no end,
            v_fee, 1, v_fee, null, (select coalesce(max(l.sort_order), 0) + 1 from public.check_lines l where l.check_id = v_chk.id), false,
            'ext_' || v_fk, p_block_no, p_cast_id, md5('ext_nom:' || p_ext_id::text || ':' || p_cast_id::text)::uuid)
    on conflict (idem_key) where idem_key is not null do nothing
    returning id into v_lid;
  end if;
  insert into public.check_ext_nominations (org_id, store_id, check_id, extension_id, cast_id, nom_kind, base_fee, fee_amount, line_id, back_eligible)
  values (v_chk.org_id, v_chk.store_id, v_chk.id, p_ext_id, p_cast_id, p_nom_kind, v_base, v_fee, v_lid, v_elig)
  on conflict (extension_id, cast_id) do nothing
  returning id into v_id;
  if v_id is not null then
    perform public.audit_log_write('ext_nom_attach', 'check_ext_nominations:' || v_id::text, null,
      (select to_jsonb(n) || jsonb_build_object('line', (select to_jsonb(l) from public.check_lines l where l.id = v_lid)) from public.check_ext_nominations n where n.id = v_id),
      v_chk.store_id);
  end if;
  return v_id;
end $function$;
revoke execute on function public.ext_nom_attach(uuid, uuid, text, integer) from public, anon, authenticated, service_role;

-- ═══ E2 内部の部品（新しい）：会計に入金があるか（check_group_paid・案ウ 1-2・STABLE・4 ロール revoke・grant なし＝内部専用＝CLAUDE.md 二重防御 2・id で計算するだけ＝null の柵は要らない型＝二重防御 8） ═══
CREATE OR REPLACE FUNCTION public.check_group_paid(p_check_id uuid, p_group text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.payments p where p.check_id = p_check_id and p.pay_group = p_group)
$function$;
revoke execute on function public.check_group_paid(uuid, text) from public, anon, authenticated, service_role;

-- ═══ F 手動の店の延長（check_extension_add） ═══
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
  v_item jsonb; v_xid uuid; v_xseq int; v_xfp smallint; v_xbp smallint; v_xnom record;   -- ★0279（裁定567・568・525）: その回の延長パターンの項目・回の記録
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
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0279（案ウ・9 (c) の読み替え）: 会計 A に入金がある時だけ断る（会計 B〜F の入金＝途中で帰るお客様の分は止めない）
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
           nullif(m.value->>'unit', ''), m.value->>'label', m.value into v_emin, v_efee, v_eunit_menu, v_label, v_item   -- ★23 v2: +label・★0279: +項目（割合 2 つ）
      from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m
     where (m.value->>'rule_id')::uuid = p_rule_id;
    if v_emin is null or v_efee is null or v_emin < 1 or v_efee < 0 then
      raise exception 'bad rule';
    end if;
    v_eunit := coalesce(v_eunit_menu, v_chk.ext_unit, v_chk.time_per);  -- ★mig0130
  end if;
  -- ★23 0175 v2（裁定408 系）: 既定（p_rule_id null）は選択中のパターン（checks.ext_rule_id）の label を併記（旧伝票＝null）
  if p_rule_id is null and v_chk.ext_rule_id is not null then
    select m.value->>'label', m.value into v_label, v_item from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = v_chk.ext_rule_id;   -- ★0279: +項目
  end if;
  -- ★0187（便 EXT・Agoora 確定 10/27（2））: 既定（p_rule_id null）＝この延長の開始時刻（＝今）の時間帯に合う行を凍結メニューから選ぶ（時間帯つき→選択中のパターン→既定）。
  --   0187 前に開いた伝票（band キーなしの凍結）・合う行なし＝v_pick null＝従来どおり（checks の ext_min／ext_fee／ext_rule_id の label）
  -- ★0279（裁定525-5・追補 2 の 1 節 7）: 手で選んだ印（checks.ext_rule_manual＝新しい版の伝票で check_set_ext_rule が書く）があれば、時間帯つきの行より選択中のパターン（checks の ext_min／ext_fee と ext_rule_id の項目）
  if p_rule_id is null and not coalesce(v_chk.ext_rule_manual, false) then
    v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, now()) b), v_chk.ext_rule_id, null);
    if v_pick is not null and (v_pick->>'duration_min')::int >= 1 and (v_pick->>'amount')::int >= 0 then
      v_emin := (v_pick->>'duration_min')::int; v_efee := (v_pick->>'amount')::int;
      v_eunit := coalesce(nullif(v_pick->>'unit', ''), v_chk.ext_unit, v_chk.time_per); v_label := v_pick->>'label';
      v_item := v_pick;   -- ★0279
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
  -- ★0279: この段（11/26 の決め＝本指名だけ・ext_shimei の額）は前の版の伝票（ext_rule_ver=1）だけ。新しい版は下の段
  if coalesce(v_chk.ext_rule_ver, 1) = 1 and (select st.ext_shimei_enabled from public.stores st where st.id = v_chk.store_id) then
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

  -- ★0279（裁定567・568・525）: 新しい版の伝票（ext_rule_ver=2）＝延長の回を 1 行記録（手動＝伝票の中の通し番号）。
  --   割合＝その回に使った延長パターンの項目（凍結メニューの fee_pct／back_pct）。項目が無い（店の基本の延長＝パターンなし）＝100／100。
  --   延長指名 ON の店なら、押した時に着いている本指名と場内（ended_at が空・同伴だけの free は入らない＝裁定525 の同伴の 1 行）の 1 人ずつに ext_nom_attach。
  if v_chk.ext_rule_ver = 2 then
    v_xfp := coalesce((v_item->>'fee_pct')::smallint, 100);
    v_xbp := coalesce((v_item->>'back_pct')::smallint, 100);
    if v_xfp not in (0, 50, 100) or v_xbp not in (0, 50, 100) or (v_xfp = 0 and v_xbp <> 0) then raise exception 'bad time settings'; end if;
    select coalesce(max(e.seq), 0) + 1 into v_xseq from public.check_extensions e where e.check_id = p_check_id and e.mode = 'manual';
    insert into public.check_extensions (org_id, store_id, check_id, mode, seq, started_at, rule_id, ext_min, unit_price, fee_pct, back_pct, line_id, vip_line_id)
    values (v_chk.org_id, v_chk.store_id, p_check_id, 'manual', v_xseq, now(),
            (select r.id from public.pricing_rules r where r.id = nullif(v_item->>'rule_id', '')::uuid),
            v_emin, v_efee, v_xfp, v_xbp, v_id, v_vx_id)
    returning id into v_xid;
    perform public.audit_log_write('check_extension_add', 'check_extensions:' || v_xid::text, null,
      (select to_jsonb(e) from public.check_extensions e where e.id = v_xid), v_chk.store_id);
    if (select st.ext_shimei_enabled from public.stores st where st.id = v_chk.store_id) then
      for v_xnom in select n.cast_id, n.nom_kind from public.check_nominations n
                     where n.check_id = p_check_id and n.nom_kind in ('hon', 'jonai') and n.ended_at is null
                     order by n.position, n.cast_id
      loop
        perform public.ext_nom_attach(v_xid, v_xnom.cast_id, v_xnom.nom_kind, null);
      end loop;
    end if;
  end if;

  perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_extension_add', 'check_lines:' || v_id::text, null,
    (select to_jsonb(l) from public.check_lines l where l.id = v_id), v_chk.store_id);
  return v_id;
end $function$;
revoke execute on function public.check_extension_add(uuid, uuid) from public, anon;
grant execute on function public.check_extension_add(uuid, uuid) to authenticated, service_role;   -- 今の ACL と同じ

-- ═══ G 自動の店の反映（check_time_charge_apply） ═══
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
  v_xid uuid; v_xpick jsonb; v_xfp smallint; v_xbp smallint; v_xline uuid; v_xvip uuid; v_xprice int; v_xbefore jsonb;   -- ★0279（裁定567・568・525）: 延長の回の記録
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
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0279（案ウ・9 (c) の読み替え）: 会計 A に入金がある時だけ断る（会計 B〜F の入金＝途中で帰るお客様の分は止めない）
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
      -- ★0279（裁定525-9・568-9 イ＝案 1）: 新しい版の伝票で取り消した回（③）は延長の行を入れ直さない（区切りは動かさない＝次の回の始まりは元のまま）
      continue when v_chk.ext_rule_ver = 2 and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');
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
      -- ★0279（裁定525-5・追補 2 の 1 節 2・7）: 新しい版の伝票＝①手で選んだ印があれば時間帯つきの行より選択中のパターン（checks.ext_fee＝check_set_ext_rule が書いた額）
      --   ②回の記録がある回はその単価（凍結＝切替の後も付いた回は動かない。席の移動で進行中の回を直すのは check_move_seat が回の記録も直す＝514-4）
      if v_chk.ext_rule_ver = 2 then
        if coalesce(v_chk.ext_rule_manual, false) then v_fee_k := v_chk.ext_fee; end if;
        select e.unit_price into v_xprice from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'active';
        if found then v_fee_k := v_xprice; end if;
      end if;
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
  if coalesce(v_es_on, false) and v_blocks > 0 and coalesce(v_chk.ext_rule_ver, 1) = 1 then   -- ★0279: 0218 の段は前の版の伝票だけ（新しい版は下の段）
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
      continue when v_chk.ext_rule_ver = 2 and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');   -- ★0279: 取り消した回には VIP 料金（延長）も付けない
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

  -- ★0279（裁定567・568・525）: 新しい版の伝票（ext_rule_ver=2）の延長の回（自動＝ブロック 1 つ＝回 1 つ・seq＝block_no）と回ごとのキャスト。
  --   v_blocks を超えた回は消す（時計の逆行・時間で終わりへの切替＝延長の行と同じ決定性・その回のキャストの請求の行も一緒に）。取り消した回（③）は消さない・入れ直さない。
  --   回の行の割合とパターンと単価は作る時に 1 度だけ決める（そのブロックの始まりの時刻の時間帯に合う項目＝延長の行と同じ ext_menu_pick・手で選んだ印があれば選択中のパターン・合わなければ選択中のパターンの項目・無ければ 100／100）。
  --   以後は回の記録の単価が正（切替で付いた回は動かない＝裁定525-5）。行の id だけ延長の行に合わせて写す（変わった時だけ書いて監査）。席の移動の直し（514-4）は check_move_seat が回の記録も直す。
  --   延長指名の店（time_mode auto かつ ext_shimei_enabled＝v_es_on）だけ、ブロックの始まりの時刻にいた本指名と場内（その時刻の種類＝0218 の述語の 'hon' を hon と jonai に）に ext_nom_attach。
  if v_chk.ext_rule_ver = 2 then
    delete from public.check_lines l
     where l.id in (select n.line_id from public.check_ext_nominations n join public.check_extensions e on e.id = n.extension_id
                     where e.check_id = p_check_id and e.mode = 'auto' and e.seq > v_blocks and e.status = 'active' and n.line_id is not null);
    delete from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq > v_blocks and e.status = 'active';
    for v_k in 1..v_blocks loop
      continue when exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');
      v_bstart := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
      v_xline := null; v_xvip := null; v_xprice := null; v_xid := null;
      select l.id, l.unit_price_snapshot into v_xline, v_xprice from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension' and l.block_no = v_k;
      select l.id into v_xvip from public.check_lines l where l.check_id = p_check_id and l.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || v_k::text)::uuid;
      select e.id, to_jsonb(e) into v_xid, v_xbefore from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k;
      if v_xid is null then
        v_xpick := case when coalesce(v_chk.ext_rule_manual, false) then null   -- 手で選んだ印＝選択中のパターンの項目（下）
                        else public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_bstart) b), v_chk.ext_rule_id, v_chk.ext_min) end;
        if v_xpick is null then
          select m.value into v_xpick from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = v_chk.ext_rule_id;
        end if;
        v_xfp := coalesce((v_xpick->>'fee_pct')::smallint, 100);
        v_xbp := coalesce((v_xpick->>'back_pct')::smallint, 100);
        if v_xfp not in (0, 50, 100) or v_xbp not in (0, 50, 100) or (v_xfp = 0 and v_xbp <> 0) then raise exception 'bad time settings'; end if;
        insert into public.check_extensions (org_id, store_id, check_id, mode, seq, started_at, rule_id, ext_min, unit_price, fee_pct, back_pct, line_id, vip_line_id)
        values (v_chk.org_id, v_chk.store_id, p_check_id, 'auto', v_k, v_bstart,
                (select r.id from public.pricing_rules r where r.id = nullif(v_xpick->>'rule_id', '')::uuid),
                v_chk.ext_min, coalesce(v_xprice, 0), v_xfp, v_xbp, v_xline, v_xvip)
        returning id into v_xid;
        perform public.audit_log_write('check_time_charge_apply', 'check_extensions:' || v_xid::text, null,
          (select to_jsonb(e) from public.check_extensions e where e.id = v_xid), v_chk.store_id);
      elsif (v_xbefore->>'line_id') is distinct from v_xline::text or (v_xbefore->>'vip_line_id') is distinct from v_xvip::text then
        update public.check_extensions set line_id = v_xline, vip_line_id = v_xvip where id = v_xid;   -- 単価は回の記録が正（上の延長の行のループが回の記録の単価で行を作る・直す）
        perform public.audit_log_write('check_time_charge_apply', 'check_extensions:' || v_xid::text, v_xbefore,
          (select to_jsonb(e) from public.check_extensions e where e.id = v_xid), v_chk.store_id);
      end if;
      if coalesce(v_es_on, false) then
        for v_nom in select n.cast_id, (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) as k
                       from public.check_nominations n
                      where n.check_id = p_check_id and n.created_at <= v_bstart
                        and (n.ended_at is null or n.ended_at > v_bstart)
                        and (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) in ('hon', 'jonai')
                      order by n.position, n.cast_id
        loop
          perform public.ext_nom_attach(v_xid, v_nom.cast_id, v_nom.k, v_k);
        end loop;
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
grant execute on function public.check_time_charge_apply(uuid) to authenticated, service_role;   -- 今の ACL と同じ

-- ═══ H 料金の行の保存（set_pricing_rule）＝引数 2 つを足す＝前の 17 引数を落として 19 引数で作る（名前つきの呼び出しは既定値で通る・関数の数は ±0） ═══
drop function public.set_pricing_rule(uuid, uuid, text, text, integer, integer, integer, uuid, integer, integer, integer, boolean, text, text, uuid, text, boolean);
CREATE OR REPLACE FUNCTION public.set_pricing_rule(p_id uuid, p_store_id uuid, p_fee_kind text, p_seat_kind text, p_dow_mask integer, p_time_from_min integer, p_time_to_min integer, p_rank_id uuid, p_amount integer, p_duration_min integer, p_priority integer, p_is_active boolean, p_name text DEFAULT NULL::text, p_tax_category text DEFAULT 'taxable_10'::text, p_category_id uuid DEFAULT NULL::uuid, p_billing_unit text DEFAULT NULL::text, p_is_default_ext boolean DEFAULT false, p_ext_fee_pct smallint DEFAULT NULL::smallint, p_ext_back_pct smallint DEFAULT NULL::smallint)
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
  v_xfp    smallint; v_xbp smallint; v_sext integer;   -- ★0279（裁定567-4・567-5・567-8）: 延長の行の割合 2 つ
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

  -- ★0279（裁定567-4・567-5・567-8）: 延長パターンの行の割合 2 つ（指名料・バック）。延長の行だけ（ほかの種類に値を送ったら 'bad ext pct kind'）・両方そろえて送る・値は 100／50／0・指名料 0 ならバック 0（'bad ext pct'）。
  --   送らない（両方 null）＝新しい行と、ほかの種類から延長に変えた行は初期値の決まり（行の分 ＜ 店の ext_min → 50／ほか 100）・延長のままの行は今の値のまま（未設定なら初期値）。延長でない行は null にする。
  if (p_ext_fee_pct is null) <> (p_ext_back_pct is null) then raise exception 'bad ext pct'; end if;
  if p_ext_fee_pct is not null then
    if p_fee_kind <> 'extension' then raise exception 'bad ext pct kind'; end if;
    if p_ext_fee_pct not in (0, 50, 100) or p_ext_back_pct not in (0, 50, 100) or (p_ext_fee_pct = 0 and p_ext_back_pct <> 0) then raise exception 'bad ext pct'; end if;
    v_xfp := p_ext_fee_pct; v_xbp := p_ext_back_pct;
  elsif p_fee_kind = 'extension' then
    if p_id is not null then
      select r.ext_fee_pct, r.ext_back_pct into v_xfp, v_xbp from public.pricing_rules r
       where r.id = p_id and r.org_id = v_org and r.store_id = p_store_id and r.fee_kind = 'extension';
    end if;
    if v_xfp is null or v_xbp is null then
      select s.ext_min into v_sext from public.stores s where s.id = p_store_id;
      v_xfp := case when coalesce(p_duration_min, v_sext) < v_sext then 50 else 100 end;
      v_xbp := v_xfp;
    end if;
  end if;

  v_sh0 := public.pricing_first_visit_shadowed_ids(p_store_id);   -- ★0216（起票165・相談役 11/25 の便 I【I2】）
  if p_id is null then
    insert into public.pricing_rules
      (org_id, store_id, fee_kind, seat_kind, dow_mask,
       time_from_min, time_to_min, rank_id, amount, duration_min,
       priority, is_active, name, tax_category, category_id, billing_unit, is_default_ext,   -- ★1 0173
       ext_fee_pct, ext_back_pct)   -- ★0279
    values
      (v_org, p_store_id, p_fee_kind, p_seat_kind, p_dow_mask,
       p_time_from_min, p_time_to_min, p_rank_id, p_amount, p_duration_min,
       p_priority, p_is_active, v_name, p_tax_category, p_category_id, p_billing_unit, p_is_default_ext,   -- ★1 0173
       v_xfp, v_xbp)   -- ★0279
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
           ext_fee_pct   = v_xfp,  -- ★0279
           ext_back_pct  = v_xbp,  -- ★0279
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
revoke execute on function public.set_pricing_rule(uuid, uuid, text, text, integer, integer, integer, uuid, integer, integer, integer, boolean, text, text, uuid, text, boolean, smallint, smallint) from public, anon;
grant execute on function public.set_pricing_rule(uuid, uuid, text, text, integer, integer, integer, uuid, integer, integer, integer, boolean, text, text, uuid, text, boolean, smallint, smallint) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

-- ═══ I 待遇プランの延長時のバック額（comp_plan_ext_set・ACL は今のまま＝CREATE OR REPLACE） ═══
CREATE OR REPLACE FUNCTION public.comp_plan_ext_set(p_plan_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★12 0175 v2（CN-R ⑥⑦⑬⑭⑮⑰⑱⑳）: CANON 拡張の列を jsonb patch で書く（set_comp_plan の引数は増やさない＝overload 罠を避ける）。owner のみ（set_comp_plan と同格）・鍵が無い列は変えない・audit。
--   鍵＝pay_rate_tiers（comp_plan_pay_rate_check）／slide_streak_n（1〜12・連続 N 期）／reward_axis（sales／pt／pay_rate／null＝店の軸・裁定412 追補）／assess_grace_months（0〜24・入店後 N か月は査定免除）／
--       hon_back_unit／jonai_back_unit／dohan_back_unit（per_check／per_hour／per_30min／per_extension／per_set）／product_back_rate_by_kind（{free,hon,jonai,vip}＝%）／product_back_fixed_vip（円）／product_back_rate_vip（%）／
--       reservation_back_tiers（[{at, rate}]＝小計帯ごとの率・at 昇順・SNACK CITY）
declare
  v_org uuid := public.auth_org_id();
  v_row record; v_k text; v_before jsonb; v_after jsonb; v_e jsonb; v_prev numeric;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' or p_patch = '{}'::jsonb then raise exception 'bad patch'; end if;
  select * into v_row from public.comp_plans where id = p_plan_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;
  for v_k in select jsonb_object_keys(p_patch) loop
    if v_k not in ('pay_rate_tiers','slide_streak_n','reward_axis','assess_grace_months','hon_back_unit','jonai_back_unit','dohan_back_unit','product_back_rate_by_kind','product_back_fixed_vip','product_back_rate_vip','reservation_back_tiers','back_rate_tiers','commission_tiers','hon_ext_back','jonai_ext_back') then raise exception 'bad key'; end if;   -- ★0202f: 歩合の段の表・★0279（裁定567-3）: 延長時のバック額
  end loop;
  if p_patch ? 'pay_rate_tiers' then perform public.comp_plan_pay_rate_check(p_patch->'pay_rate_tiers'); end if;
  if p_patch ? 'slide_streak_n' and (jsonb_typeof(p_patch->'slide_streak_n') <> 'number' or (p_patch->>'slide_streak_n')::numeric not between 1 and 12 or (p_patch->>'slide_streak_n')::numeric <> floor((p_patch->>'slide_streak_n')::numeric)) then raise exception 'bad slide_streak_n'; end if;
  if p_patch ? 'reward_axis' and jsonb_typeof(p_patch->'reward_axis') <> 'null' and (p_patch->>'reward_axis') not in ('sales','pt','pay_rate') then raise exception 'bad reward_axis'; end if;
  if p_patch ? 'assess_grace_months' and (jsonb_typeof(p_patch->'assess_grace_months') <> 'number' or (p_patch->>'assess_grace_months')::numeric not between 0 and 24 or (p_patch->>'assess_grace_months')::numeric <> floor((p_patch->>'assess_grace_months')::numeric)) then raise exception 'bad assess_grace_months'; end if;
  for v_k in select unnest(array['hon_back_unit','jonai_back_unit','dohan_back_unit']) loop
    if p_patch ? v_k and (p_patch->>v_k) not in ('per_check','per_hour','per_30min','per_extension','per_set','hourly_add') then raise exception 'bad back_unit'; end if;   -- ★v2 最終（CSV BELLEZZA）: hourly_add＝額を当日の時給に加算（本指名 1 件で当日時給 +200 円）
  end loop;
  if p_patch ? 'product_back_rate_by_kind' then
    if jsonb_typeof(p_patch->'product_back_rate_by_kind') <> 'object' then raise exception 'bad product_back_rate_by_kind'; end if;
    for v_k in select jsonb_object_keys(p_patch->'product_back_rate_by_kind') loop
      if v_k not in ('free','hon','jonai','vip') or jsonb_typeof(p_patch->'product_back_rate_by_kind'->v_k) <> 'number' or (p_patch->'product_back_rate_by_kind'->>v_k)::numeric not between 0 and 100 then raise exception 'bad product_back_rate_by_kind'; end if;
    end loop;
  end if;
  if p_patch ? 'product_back_fixed_vip' and jsonb_typeof(p_patch->'product_back_fixed_vip') <> 'null' and (jsonb_typeof(p_patch->'product_back_fixed_vip') <> 'number' or (p_patch->>'product_back_fixed_vip')::numeric < 0) then raise exception 'bad product_back_fixed_vip'; end if;
  if p_patch ? 'product_back_rate_vip' and jsonb_typeof(p_patch->'product_back_rate_vip') <> 'null' and (jsonb_typeof(p_patch->'product_back_rate_vip') <> 'number' or (p_patch->>'product_back_rate_vip')::numeric not between 0 and 100) then raise exception 'bad product_back_rate_vip'; end if;
  -- ★v2 最終（CSV SCANDAL）: back_rate_tiers＝{hon:[{at, rate}], jonai:[{at, rate}]}（売上小計帯→バック率・at 昇順・各 10 段まで）
  if p_patch ? 'back_rate_tiers' then
    if jsonb_typeof(p_patch->'back_rate_tiers') <> 'object' then raise exception 'bad back_rate_tiers'; end if;
    for v_k in select jsonb_object_keys(p_patch->'back_rate_tiers') loop
      if v_k not in ('hon','jonai') or jsonb_typeof(p_patch->'back_rate_tiers'->v_k) <> 'array' or jsonb_array_length(p_patch->'back_rate_tiers'->v_k) > 10 then raise exception 'bad back_rate_tiers'; end if;
      v_prev := null;
      for v_e in select * from jsonb_array_elements(p_patch->'back_rate_tiers'->v_k) loop
        if jsonb_typeof(v_e) <> 'object' or jsonb_typeof(v_e->'at') <> 'number' or jsonb_typeof(v_e->'rate') <> 'number' or (select count(*) from jsonb_object_keys(v_e)) <> 2 then raise exception 'bad back_rate_tiers'; end if;
        if (v_e->>'at')::numeric < 0 or (v_e->>'rate')::numeric not between 0 and 100 then raise exception 'bad back_rate_tiers'; end if;
        if v_prev is not null and (v_e->>'at')::numeric <= v_prev then raise exception 'bad back_rate_tiers'; end if;
        v_prev := (v_e->>'at')::numeric;
      end loop;
    end loop;
  end if;
  if p_patch ? 'reservation_back_tiers' then
    if jsonb_typeof(p_patch->'reservation_back_tiers') <> 'array' or jsonb_array_length(p_patch->'reservation_back_tiers') > 10 then raise exception 'bad reservation_back_tiers'; end if;
    v_prev := null;
    for v_e in select * from jsonb_array_elements(p_patch->'reservation_back_tiers') loop
      if jsonb_typeof(v_e) <> 'object' or jsonb_typeof(v_e->'at') <> 'number' or jsonb_typeof(v_e->'rate') <> 'number' or (select count(*) from jsonb_object_keys(v_e)) <> 2 then raise exception 'bad reservation_back_tiers'; end if;
      if (v_e->>'at')::numeric < 0 or (v_e->>'rate')::numeric not between 0 and 100 then raise exception 'bad reservation_back_tiers'; end if;
      if v_prev is not null and (v_e->>'at')::numeric <= v_prev then raise exception 'bad reservation_back_tiers'; end if;
      v_prev := (v_e->>'at')::numeric;
    end loop;
  end if;
  if p_patch ? 'commission_tiers' and jsonb_typeof(p_patch->'commission_tiers') <> 'null' then   -- ★0202f: [{at, rate}]・at は 0 以上の整数の昇順・rate は 0〜100 の整数・10 段まで（null＝外す＝既定の表に戻る）
    if jsonb_typeof(p_patch->'commission_tiers') <> 'array' or jsonb_array_length(p_patch->'commission_tiers') not between 1 and 10 then raise exception 'bad commission_tiers'; end if;
    v_prev := null;
    for v_e in select * from jsonb_array_elements(p_patch->'commission_tiers') loop
      if jsonb_typeof(v_e) <> 'object' or coalesce(jsonb_typeof(v_e->'at'), '') <> 'number' or coalesce(jsonb_typeof(v_e->'rate'), '') <> 'number' or (select count(*) from jsonb_object_keys(v_e)) <> 2 then raise exception 'bad commission_tiers'; end if;
      if (v_e->>'at')::numeric < 0 or (v_e->>'at')::numeric <> floor((v_e->>'at')::numeric) or (v_e->>'rate')::numeric not between 0 and 100 or (v_e->>'rate')::numeric <> floor((v_e->>'rate')::numeric) then raise exception 'bad commission_tiers'; end if;
      if v_prev is not null and (v_e->>'at')::numeric <= v_prev then raise exception 'bad commission_tiers'; end if;
      v_prev := (v_e->>'at')::numeric;
    end loop;
  end if;
  -- ★0279（裁定567-3）: 延長時のバック額（本指名・場内）＝null（空欄＝その種別の指名バックと同額）か 0 以上の整数（0＝付けない・数字＝別額）
  for v_k in select unnest(array['hon_ext_back','jonai_ext_back']) loop
    if p_patch ? v_k and jsonb_typeof(p_patch->v_k) <> 'null'
       and (jsonb_typeof(p_patch->v_k) <> 'number' or (p_patch->>v_k)::numeric < 0 or (p_patch->>v_k)::numeric > 10000000 or (p_patch->>v_k)::numeric <> floor((p_patch->>v_k)::numeric)) then
      raise exception 'bad ext_back';
    end if;
  end loop;
  v_before := to_jsonb(v_row);
  update public.comp_plans set
    pay_rate_tiers           = case when p_patch ? 'pay_rate_tiers'           then p_patch->'pay_rate_tiers' else pay_rate_tiers end,
    slide_streak_n           = case when p_patch ? 'slide_streak_n'           then (p_patch->>'slide_streak_n')::smallint else slide_streak_n end,
    reward_axis              = case when p_patch ? 'reward_axis'              then nullif(p_patch->>'reward_axis', '') else reward_axis end,
    assess_grace_months      = case when p_patch ? 'assess_grace_months'      then (p_patch->>'assess_grace_months')::smallint else assess_grace_months end,
    hon_back_unit            = case when p_patch ? 'hon_back_unit'            then p_patch->>'hon_back_unit' else hon_back_unit end,
    jonai_back_unit          = case when p_patch ? 'jonai_back_unit'          then p_patch->>'jonai_back_unit' else jonai_back_unit end,
    dohan_back_unit          = case when p_patch ? 'dohan_back_unit'          then p_patch->>'dohan_back_unit' else dohan_back_unit end,
    product_back_rate_by_kind = case when p_patch ? 'product_back_rate_by_kind' then p_patch->'product_back_rate_by_kind' else product_back_rate_by_kind end,
    product_back_fixed_vip   = case when p_patch ? 'product_back_fixed_vip'   then nullif(p_patch->>'product_back_fixed_vip', '')::int else product_back_fixed_vip end,
    product_back_rate_vip    = case when p_patch ? 'product_back_rate_vip'    then nullif(p_patch->>'product_back_rate_vip', '')::numeric else product_back_rate_vip end,
    reservation_back_tiers   = case when p_patch ? 'reservation_back_tiers'   then p_patch->'reservation_back_tiers' else reservation_back_tiers end,
    back_rate_tiers          = case when p_patch ? 'back_rate_tiers'          then p_patch->'back_rate_tiers' else back_rate_tiers end,   -- ★v2 最終（SCANDAL）
    commission_tiers         = case when p_patch ? 'commission_tiers'         then (case when jsonb_typeof(p_patch->'commission_tiers') = 'null' then null else p_patch->'commission_tiers' end) else commission_tiers end,   -- ★0202f
    hon_ext_back             = case when p_patch ? 'hon_ext_back'             then (p_patch->>'hon_ext_back')::int else hon_ext_back end,     -- ★0279
    jonai_ext_back           = case when p_patch ? 'jonai_ext_back'           then (p_patch->>'jonai_ext_back')::int else jonai_ext_back end, -- ★0279
    updated_at = now()
  where id = p_plan_id;
  select to_jsonb(c) into v_after from public.comp_plans c where c.id = p_plan_id;
  perform public.audit_log_write('comp_plan_ext_set', 'comp_plans:' || p_plan_id::text, v_before, v_after, v_row.store_id);
end $function$;

-- ═══ J 店の写し（store_copy_settings・0277 の後の本文（0210 版 3＋0277 の 2 鍵）に新しい列 5 つ・0277 の 2 鍵は残す・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.store_copy_settings(p_src uuid, p_dst uuid, p_parts text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org uuid := public.auth_org_id();
  v_s public.stores; v_d public.stores;
  v_parts text[];
  v_n jsonb := '{}'::jsonb;
  v_k int;
  -- ★版 2（相談役 11/23 14:10 の ■2-a）: 写す鍵の名簿（名簿に無い鍵は写さない＝lib/nox/ops/store-copy-keys.ts と同じ・検査 nox-multi-store が突き合わせる）
  v_pricing_keys text[] := array['dohan_auto_hon','ext_shimei_enabled','join_mode','service_rate_by_seat'];
  v_comp_keys text[] := array['bonus_tier_mode','cast_register_enabled','default_plan_id','first_visit_in_sales','kind_back_rate','mid_pay','norm_axes','pay_time_basis','pay_time_basis_next','pay_time_basis_next_from','pt_rules_default','reward_axis','sales_back_default_off','sales_basis','sales_norm_enabled','sales_split','sales_subtotal_includes_shimei','sales_subtotal_mode','shimei_norm_enabled','shimei_norm_scope','slide_apply','staff_discount_cap','sys_backs','sys_bonus','sys_cast_register','sys_drink_count_back','sys_hourly','sys_norms','sys_penalties','sys_point_slide','sys_points','sys_sales_rate','sys_sales_slide','sys_staff_discount','sys_wage_cut_rule','trial_back','trial_guarantee_days','trial_wage','withholding_default_cast','withholding_default_staff'];
  v_settings_keys text[] := array['ar_enabled','billing_mode','break_punch'/* ★0214: 休憩の打刻を使う＝2 店目に写す */,'cash_float_default','cast_register_scope','customer_purpose','customer_retention_years','daily_pay_cap_tiers','drink_claim','duty_gate','invoice_reg_no','invoice_registered_on','mynumber_retention_years','okuri_base_amount','okuri_flat_tiers','okuri_mode','pay_discount_base','pay_discount_rates','pay_fee_rates','payment_methods','payslip_visibility','pin_lock_max_fail','pin_lock_minutes','punch_correction_request','punch_methods','punch_mode','ranking','ranking_show_others','receipt_footer','register_window_after_min','register_window_before_min','reservation_request','settlement_close_day','settlement_cycle','settlement_pay_days_after','settlement_presets','settlement_week_close_dow','shift_auto_confirm_hours','shift_cast_confirm','shift_request_mode','show_open_status','wish_off_deadline_days','wish_off_deadline_hm'/* ★0277: 休みの希望の締切＝2 店目に写す */];   -- ★版 4: シフトの無い打刻・契約の確認を出すも写さない（相談役 11/23 21:20 の ■1）・版 3: 打刻の制限の方式・強制・丸めは写さない
  -- ★0210 版 2（相談役 11/25 の便 F【F5】）: 待遇の鍵の名簿に first_visit_in_sales（初回料金の税・サ込みの額を報酬の売上に数えるか）＝lib/nox/ops/store-copy-keys.ts と同じ
  v_hours_keys text[] := array['biz_cutoff_hm','close_hm'];
  v_sj jsonb;
  v_def text;
  v_plans jsonb := '[]'::jsonb;   -- ★12:00 の ■2-b
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;
  select * into v_s from public.stores where id = p_src;
  select * into v_d from public.stores where id = p_dst;
  if v_s.id is null or v_d.id is null or v_s.org_id <> v_org or v_d.org_id <> v_org or p_src = p_dst then raise exception 'forbidden'; end if;
  if coalesce(v_s.settings_json->>'setup_done', '') <> 'true' then raise exception 'src not ready'; end if;
  if coalesce(v_d.settings_json->>'setup_done', '') = 'true' then raise exception 'dst done'; end if;
  select array_agg(distinct x order by x) into v_parts from unnest(coalesce(p_parts, '{}'::text[])) x;
  if coalesce(cardinality(v_parts), 0) = 0 or exists (select 1 from unnest(v_parts) x where x not in ('pricing', 'products', 'comp', 'settings', 'hours')) then raise exception 'bad parts'; end if;
  -- 写し先のその part は空であること（二重に写さない）
  if 'pricing' = any(v_parts) and (exists (select 1 from public.pricing_rules where store_id = p_dst) or exists (select 1 from public.pricing_categories where store_id = p_dst)) then raise exception 'not empty: pricing'; end if;
  if 'products' = any(v_parts) and (exists (select 1 from public.products where store_id = p_dst) or exists (select 1 from public.product_categories where store_id = p_dst)) then raise exception 'not empty: products'; end if;
  if 'comp' = any(v_parts) and (exists (select 1 from public.comp_plans where store_id = p_dst) or exists (select 1 from public.custom_back_defs where store_id = p_dst) or exists (select 1 from public.penalty_config where store_id = p_dst)) then raise exception 'not empty: comp'; end if;
  if 'hours' = any(v_parts) and exists (select 1 from public.store_business_hours where store_id = p_dst) then raise exception 'not empty: hours'; end if;

  create temp table if not exists _nox_copy_map (old uuid primary key, new uuid not null) on commit drop;
  truncate _nox_copy_map;

  -- ランク（料金の指名料と待遇のスライドが指す）＝pricing か comp を写すとき
  --   ★版 2（■2-b）: 写し先にランクが無ければ写して付け替える。写し先にランクがあれば、名前が同じランクに結ぶ（結べないランクが 1 つでもあれば止める）
  if 'pricing' = any(v_parts) or 'comp' = any(v_parts) then
    if not exists (select 1 from public.cast_ranks where store_id = p_dst) then
      insert into _nox_copy_map select r.id, gen_random_uuid() from public.cast_ranks r where r.store_id = p_src;
      insert into public.cast_ranks (id, org_id, store_id, name, sort_order, is_active)
      select m.new, v_org, p_dst, r.name, r.sort_order, r.is_active from public.cast_ranks r join _nox_copy_map m on m.old = r.id where r.store_id = p_src;
      get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('cast_ranks', v_k);
    else
      if exists (select 1 from public.cast_ranks r where r.store_id = p_src and not exists (select 1 from public.cast_ranks d where d.store_id = p_dst and d.name = r.name)) then
        raise exception 'not empty: ranks';
      end if;
      insert into _nox_copy_map select r.id, (select d.id from public.cast_ranks d where d.store_id = p_dst and d.name = r.name order by d.sort_order, d.id limit 1) from public.cast_ranks r where r.store_id = p_src;
      v_n := v_n || jsonb_build_object('cast_ranks_by_name', (select count(*) from public.cast_ranks r where r.store_id = p_src));
    end if;
  end if;

  if 'pricing' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.pricing_categories c where c.store_id = p_src;
    insert into public.pricing_categories (id, org_id, store_id, name, sort, is_active, first_visit)   -- ★0210 版 2: 初回の印も写す（写さないと 2 店目で初回の区分が通常の区分になる）
    select m.new, v_org, p_dst, c.name, c.sort, c.is_active, c.first_visit from public.pricing_categories c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('pricing_categories', v_k);
    insert into public.pricing_rules (org_id, store_id, fee_kind, seat_kind, dow_mask, time_from_min, time_to_min, rank_id, amount, duration_min, priority, is_active, name, tax_category, category_id, billing_unit, is_default_ext, vip_timing, vip_ext_amount, price_mode, time_end, ext_fee_pct, ext_back_pct)   -- ★0279: 延長の行の割合 2 つも写す・★0210 版 2: 2 つの選択も写す（写さないと 2 店目で同じ行が通常の料金として当たる）
    select v_org, p_dst, r.fee_kind, r.seat_kind, r.dow_mask, r.time_from_min, r.time_to_min, (select m.new from _nox_copy_map m where m.old = r.rank_id), r.amount, r.duration_min, r.priority, r.is_active, r.name, r.tax_category,
           (select m.new from _nox_copy_map m where m.old = r.category_id), r.billing_unit, r.is_default_ext, r.vip_timing, r.vip_ext_amount, r.price_mode, r.time_end, r.ext_fee_pct, r.ext_back_pct
    from public.pricing_rules r where r.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('pricing_rules', v_k);
    update public.stores d set hon_fee = s.hon_fee, jonai_fee = s.jonai_fee, dohan_fee = s.dohan_fee, service_rate = s.service_rate, service_rate_by_seat = s.service_rate_by_seat,
           set_min = s.set_min, set_fee = s.set_fee, ext_min = s.ext_min, ext_fee = s.ext_fee, time_mode = s.time_mode, time_per = s.time_per, round_unit = s.round_unit, round_mode = s.round_mode,
           card_tax_rate = s.card_tax_rate, ext_shimei_enabled = s.ext_shimei_enabled, dohan_auto_hon = s.dohan_auto_hon, free_nom_back = s.free_nom_back,   -- ★0279（裁定568-4）: 無料の指名のバック・★版 2: 席の有無（use_vip・use_counter）は写さない＝席は 2 店目のもの
           settings_json = coalesce(d.settings_json, '{}'::jsonb) || (select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) from jsonb_each(coalesce(s.settings_json, '{}'::jsonb)) e where e.key = any(v_pricing_keys)),
           updated_at = now()
    from public.stores s where s.id = p_src and d.id = p_dst;
  end if;

  if 'products' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.product_categories c where c.store_id = p_src;
    insert into public.product_categories (id, org_id, store_id, name, sort_order, is_active, default_back_rate, default_track_stock)
    select m.new, v_org, p_dst, c.name, c.sort_order, c.is_active, c.default_back_rate, c.default_track_stock from public.product_categories c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('product_categories', v_k);
    insert into public.products (org_id, store_id, type, category, name, price, back_mode, back_value, unit4_json, hon_pt, is_active, reorder_point, category_id, back_exempt_from_split, sort_order, tax_category, track_stock, pt, back_rate_by_kind)
    select v_org, p_dst, p.type, p.category, p.name, p.price, p.back_mode, p.back_value, p.unit4_json, p.hon_pt, p.is_active, p.reorder_point, (select m.new from _nox_copy_map m where m.old = p.category_id),
           p.back_exempt_from_split, p.sort_order, p.tax_category, p.track_stock, p.pt, p.back_rate_by_kind
    from public.products p where p.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('products', v_k);
  end if;

  if 'comp' = any(v_parts) then
    insert into _nox_copy_map select c.id, gen_random_uuid() from public.comp_plans c where c.store_id = p_src;
    insert into public.comp_plans (id, org_id, store_id, name, base, hon_back, jonai_back, dohan_back, sales_slide, point_slide, is_active, hon_back_mode, hon_back_rate, jonai_back_mode, jonai_back_rate, dohan_back_mode, dohan_back_rate,
           product_back_mode, product_back_rate, product_back_fixed, product_back_fixed_hon, product_back_fixed_jonai, product_back_fixed_free, slide_period, slide_basis, slide_rank_ids, norm_days_target, norm_dohan_target,
           norm_sales_target, norm_shimei_target, slide_apply, slide_method, pt_rules, pay_rate_tiers, slide_streak_n, reward_axis, assess_grace_months, hon_back_unit, jonai_back_unit, dohan_back_unit, product_back_rate_by_kind,
           product_back_fixed_vip, product_back_rate_vip, reservation_back_tiers, back_rate_tiers, advance_loan_agreed, advance_loan_agreed_at, commission_tiers, hon_ext_back, jonai_ext_back)   -- ★0279
    select m.new, v_org, p_dst, c.name, c.base, c.hon_back, c.jonai_back, c.dohan_back, c.sales_slide, c.point_slide, c.is_active, c.hon_back_mode, c.hon_back_rate, c.jonai_back_mode, c.jonai_back_rate, c.dohan_back_mode, c.dohan_back_rate,
           c.product_back_mode, c.product_back_rate, c.product_back_fixed, c.product_back_fixed_hon, c.product_back_fixed_jonai, c.product_back_fixed_free, c.slide_period, c.slide_basis,
           coalesce((select array_agg(m2.new order by o) from unnest(c.slide_rank_ids) with ordinality u(x, o) join _nox_copy_map m2 on m2.old = x), '{}'::uuid[]),   -- ランクを付け替え（★版 2: 付け替えられない ID は残さない・空は空の配列＝NOT NULL）
           c.norm_days_target, c.norm_dohan_target, c.norm_sales_target, c.norm_shimei_target, c.slide_apply, c.slide_method, c.pt_rules, c.pay_rate_tiers, c.slide_streak_n, c.reward_axis, c.assess_grace_months,
           c.hon_back_unit, c.jonai_back_unit, c.dohan_back_unit, c.product_back_rate_by_kind, c.product_back_fixed_vip, c.product_back_rate_vip, c.reservation_back_tiers, c.back_rate_tiers,
           false, null, c.commission_tiers, c.hon_ext_back, c.jonai_ext_back   -- 前借りの同意は店ごと（写さない）・★0279: 延長時のバック額
    from public.comp_plans c join _nox_copy_map m on m.old = c.id where c.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('comp_plans', v_k);
    insert into public.comp_plan_components (org_id, store_id, plan_id, kind, mode, amount, rate, params, priority, is_active)
    select v_org, p_dst, m.new, x.kind, x.mode, x.amount, x.rate, x.params, x.priority, x.is_active from public.comp_plan_components x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('comp_plan_components', v_k);
    insert into public.plan_norm_tiers (org_id, store_id, plan_id, week_days_min, week_days_max, days_required, hours_required)
    select v_org, p_dst, m.new, x.week_days_min, x.week_days_max, x.days_required, x.hours_required from public.plan_norm_tiers x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.plan_rate_bands (org_id, store_id, plan_id, target, from_min, to_min, value_amount, value_rate, priority, is_active)
    select v_org, p_dst, m.new, x.target, x.from_min, x.to_min, x.value_amount, x.value_rate, x.priority, x.is_active from public.plan_rate_bands x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.plan_event_bonuses (org_id, store_id, plan_id, kind, day_from, day_to, target, add_rate, add_amount, label, is_active)
    select v_org, p_dst, m.new, x.kind, x.day_from, x.day_to, x.target, x.add_rate, x.add_amount, x.label, x.is_active from public.plan_event_bonuses x join _nox_copy_map m on m.old = x.plan_id where x.store_id = p_src;
    insert into public.custom_back_defs (org_id, store_id, name, basis, value, cond_json, is_active)
    select v_org, p_dst, x.name, x.basis, x.value, x.cond_json, x.is_active from public.custom_back_defs x where x.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('custom_back_defs', v_k);
    insert into public.penalty_config (org_id, store_id, fine_absent, fine_late, hours_per_shift, norm_on, norm_days_flat, norm_days_per, norm_dohan_flat, norm_dohan_per, late_grace_min, early_grace_min, over_grace_min,
           norm_shimei_flat, norm_shimei_per, norm_sales_flat, norm_sales_per, norm_sales_unit)
    select v_org, p_dst, x.fine_absent, x.fine_late, x.hours_per_shift, x.norm_on, x.norm_days_flat, x.norm_days_per, x.norm_dohan_flat, x.norm_dohan_per, x.late_grace_min, x.early_grace_min, x.over_grace_min,
           x.norm_shimei_flat, x.norm_shimei_per, x.norm_sales_flat, x.norm_sales_per, x.norm_sales_unit
    from public.penalty_config x where x.store_id = p_src;
    -- 待遇の鍵（制度の ON／OFF・体入の条件など）＝default_plan_id は付け替え（無ければ外す）
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e where e.key = any(v_comp_keys) and e.key <> 'default_plan_id';
    v_def := v_s.settings_json->>'default_plan_id';
    if v_def is not null and exists (select 1 from _nox_copy_map m where m.old::text = v_def) then
      v_sj := v_sj || jsonb_build_object('default_plan_id', (select m.new from _nox_copy_map m where m.old::text = v_def));
    end if;
    update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || v_sj, updated_at = now() where id = p_dst;
  end if;

  if 'hours' = any(v_parts) then
    insert into public.store_business_hours (org_id, store_id, dow, is_closed, open_hm, close_hm)
    select v_org, p_dst, h.dow, h.is_closed, h.open_hm, h.close_hm from public.store_business_hours h where h.store_id = p_src;
    get diagnostics v_k = row_count; v_n := v_n || jsonb_build_object('store_business_hours', v_k);
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e where e.key = any(v_hours_keys);
    update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || v_sj, open_time = v_s.open_time, updated_at = now() where id = p_dst;
  end if;

  if 'settings' = any(v_parts) then
    select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into v_sj from jsonb_each(coalesce(v_s.settings_json, '{}'::jsonb)) e
    where e.key = any(v_settings_keys);   -- ★版 2: 写す鍵の名簿だけ
    update public.stores d set settings_json = coalesce(d.settings_json, '{}'::jsonb) || v_sj,
           business_tax_status = s.business_tax_status, price_display = s.price_display, invoice_status = s.invoice_status, invoice_reg_no = s.invoice_reg_no, invoice_registered_on = s.invoice_registered_on,
           tax_rounding = s.tax_rounding, card_surcharge_rate = s.card_surcharge_rate, receivable_policy = s.receivable_policy, tax_inclusive_display = s.tax_inclusive_display,
           payment_methods = s.payment_methods, punch_methods = s.punch_methods,   -- ★版 4: シフトの無い打刻も写さない・版 3: 打刻の強制・制限の方式・丸めは写さない
           manager_punch_enabled = s.manager_punch_enabled, legal_name = s.legal_name, trade_name = coalesce(d.trade_name, d.name),   -- ★版 2: 屋号は店ごと（2 店目の店名）
           receipt_default_desc = s.receipt_default_desc, updated_at = now()
    from public.stores s where s.id = p_src and d.id = p_dst;
    v_n := v_n || jsonb_build_object('settings_keys', (select count(*) from jsonb_object_keys(v_sj)));
  end if;

  -- ★12:00 の ■2-b: 待遇のプランの付け替えの対応（作った順＝初期設定の「基本プラン」→「体験入店」の順）と 1 店目の既定のプラン＝画面はこの ID で結ぶ（名前で探さない）
  if 'comp' = any(v_parts) then
    v_plans := (select coalesce(jsonb_agg(jsonb_build_object('src', c.id, 'dst', m.new, 'active', c.is_active) order by c.created_at, c.id), '[]'::jsonb)
                from public.comp_plans c join _nox_copy_map m on m.old = c.id where c.store_id = p_src);
  end if;
  perform public.audit_log_write('store_copy_settings', 'stores:' || p_dst::text, null,
    jsonb_build_object('src', p_src, 'parts', to_jsonb(v_parts), 'counts', v_n), p_dst);
  return jsonb_build_object('parts', to_jsonb(v_parts), 'counts', v_n, 'plans', v_plans,
    'default_src', case when 'comp' = any(v_parts) then coalesce(v_s.settings_json->'default_plan_id', 'null'::jsonb) else 'null'::jsonb end);
end $function$;

commit;
