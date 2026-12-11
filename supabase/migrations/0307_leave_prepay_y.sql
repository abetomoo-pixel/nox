-- 0307_leave_prepay_y（番号＝台帳 6478 の予約 0307・本文は起草 03yy と同じ（門 7 の頭で gen_03yy.mjs を流し直して 1 バイト同じ）・案 Y＝途中で帰る方の払い方を「割り勘の目安・同じ伝票（会計 A）への先払い」にする・Agoora 12/9「始めていい」・起草＝当てない・合図は相談役・★番号は仮＝台帳に予約を書いてから取る）
--   元の紙：docs/tmp/plan_1203/S/leave_split_y_1209.md（30927548…）・足し 1（leave_split_y_1209_add1.md 5a3d6499…）。決まっている事（12/9）は README_Y_v1_1209.md の 0 節。
--   中身（DB）：
--     1 表 payments に列 leave_id（check_leaves への参照・先払いの入金だけ値あり・会計 A だけ＝制約 payments_leave_group_check）と索引 1。
--     2 check_pay：引数 p_leave_id（既定 null）を足す＝13 引数の版を drop して 14 引数で作る（grants G22＝check_pay は 1 本だけ）。p_leave_id がある時だけ
--       その記録（この伝票・mode 'record'）・会計 A・売掛でない事を確かめ、payments.leave_id に入れる・支払方法の割引の母数を「この入金の額」にする（決め 10 の ①）。0288 の柵（上書き 5 つ・役ごと）と入口の役の柵は 1 字も変えない（gen が assert）。
--     3 check_group_paid：先払いの入金を「会計に入金がある」に数えない（呼ぶ 18 か所＝反映・人数・延長・行の削除・付け替え・居続けの 'use end_at'（0289:66 の読み替え）ほか）。
--     4 check_recalc：先払いのある開いた伝票で、会計 A の請求が会計 A の入金の和より下がったら 'below prepaid'（決め 11）。
--     5 check_close：先払いのある会計 A で入金 > 請求なら 'below prepaid'（4 の後ろの守り）。
--     6 check_move_seat：席種の料金の付け替えの「A に入金があるか」（0283:452 の数え）も先払いを数えない（3 と同じ）。
--     check_leave_record・check_leave_share（今の会計 B の道＝画面からは外すが DB は残す）・反映 check_time_charge_apply・check_overstay_add（0289）・check_set_end_at・check_void は作り直さない（md5 を pre と ver で確かめる）。
--   翻訳元（本番の今＝supabase/migrations の名前ごとの最後の定義・md5(prosrc の CR 抜き)）：
--     check_pay＝0288_pay_override_guard.sql:19（4db448b0c4be43702b9639641cd5cee4）
--     check_group_paid＝0279_ext_nom_bill_567.sql:513（6428d195dab6e66e6b49c360f3ffe319）
--     check_recalc＝0152_referral.sql:585（d90a398838ec86746d87926fb873ce17）
--     check_close＝0285_overstay_583.sql:174（c93f6fb4362efaea7f035e70e8e14b91）
--     check_move_seat＝0283_started_at_people_583.sql:364（5b40aa98df0434bfcb1de54ed99dc8f1）
--   生成器 gen_03yy.mjs（目印は 1 つだけ・足した字を抜く／替えた字を戻すと元と 1 字も違わない事を assert）。
--   数：関数 ±0（check_pay は drop と作り直しで 1 本のまま・ほか 4 本は作り直し）・表 ±0・ポリシー ±0＝575／143／162 のまま（門 7 で今の値に・当てる順で先の 0306 の後）。列 +1（payments.leave_id）・制約 +1・索引 +1。
--   ACL：check_pay は drop した後に今と同じ形を明示（revoke public, anon・grant authenticated）＝今と同じ文字列 {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres} の見込み（ver の 2 で確かめる）。ほかは create or replace＝ACL は動かない（同じ revoke／grant を書き直す）。
--   断りの語：新しい語は 2 つ＝'below prepaid'（4・5）・'bad leave'（2）。'bad group'・'bad method' は今ある語。
--   当てた後の md5：check_pay d1c44c164bc06050a68bdfb9a5f60691・check_group_paid cb8c9cf628148faeeb8e8f34f8c95cc0・check_recalc da8b33509aa86ebca1607a26b2d1a5e2・check_close 1f6a7fafcc20e6439dddd2bfc2a6c188・check_move_seat f55558ed04b2b25bf713d8b45953f5a7。
--   事前確認＝同じ置き場の 03yy_precheck.sql（先頭に貼り先証明・NG の行が 0 なら当ててよい）。検証クエリ＝03yy_verify.sql（先頭に貼り先証明・番号の行の ok が全部 true）。要点：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select md5(replace(prosrc, chr(13), '')) = 'd1c44c164bc06050a68bdfb9a5f60691' from pg_proc where oid = to_regprocedure('public.check_pay(uuid, text, integer, text, integer, uuid, text, text, numeric, boolean, integer, numeric, integer, uuid)');
--     select count(*) = 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_pay';
--     select count(*) = 1 from information_schema.columns where table_schema = 'public' and table_name = 'payments' and column_name = 'leave_id';
begin;
set local lock_timeout = '10s';

-- ═══ 1 表 payments の列 leave_id（先払いの入金の印）═══
alter table public.payments add column leave_id uuid references public.check_leaves(id);
alter table public.payments add constraint payments_leave_group_check check (leave_id is null or pay_group = 'A');
create index payments_leave_idx on public.payments (leave_id) where leave_id is not null;
comment on column public.payments.leave_id is '途中で帰る方の先払い（案 Y・mig 03yy）＝check_leaves の「記録だけ」の記録の id。先払いは会計 A への入金（制約 payments_leave_group_check）。check_group_paid は数えない・check_recalc は会計 A の請求がこの伝票の会計 A の入金の和より下がる操作を断る';

-- ═══ 2 check_pay（13 引数 → 14 引数・drop して作る＝1 本のまま） ═══
drop function public.check_pay(uuid, text, integer, text, integer, uuid, text, text, numeric, boolean, integer, numeric, integer);
CREATE OR REPLACE FUNCTION public.check_pay(p_check_id uuid, p_method text, p_amount integer, p_pay_group text DEFAULT 'A'::text, p_tendered integer DEFAULT NULL::integer, p_idem_key uuid DEFAULT NULL::uuid, p_method_detail text DEFAULT NULL::text, p_fee_key text DEFAULT NULL::text, p_fee_rate numeric DEFAULT NULL::numeric, p_fee_on boolean DEFAULT true, p_fee_amount integer DEFAULT NULL::integer, p_disc_rate numeric DEFAULT NULL::numeric, p_disc_amount integer DEFAULT NULL::integer, p_leave_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_grp text; v_due int; v_paid int; v_id uuid; v_actor uuid;
  v_recv uuid; v_first_cast uuid;
  v_detail text;  -- 【F4c】
  v_org uuid;  -- ★0057(2)
  v_fkey text; v_rate numeric := 0; v_fee int := 0; v_fee_eff int := 0; v_due2 int; v_sort int; v_fid uuid; v_settings jsonb;  -- ★6 0173（裁定393）・★1 0175: v_rate は numeric（小数 1 桁）
  v_store_rate numeric := 0; v_override boolean := false;  -- ★1 0175（裁定393 追補2）: 店設定の率・店設定と異なる率／OFF
  v_dkey text; v_drate numeric := 0; v_disc int := 0; v_did uuid;
  v_dbase text := 'total'; v_dnet int := 0; v_dman boolean := false;  -- ★0187（便 CASH）: 割引の基準（total＝合計から・subtotal＝小計から）・小計・指定額  -- ★11 0175 v2（CN-R ③）: 支払方法による割引（393 の裏返し＝別キー pay_discount_rates）
  v_fee_source text := 'auto';  -- ★21 0175 v2（裁定393 追補4）: auto（店の率）／none／manual（この入金だけの額）
  v_mem uuid;  -- ★3 0173（裁定389）: 操作者の membership
  v_aeff int := 0;  -- ★0210（起票140）: 税・サ込みの額（割引を引いた後）＝支払方法の割引の母数から除く
  v_feesnap jsonb;  -- ★0282（32／145／149・案 A）: 伝票に固めたカード手数料の率（pay_fee_rates の写し）
  v_prole text; v_psj jsonb;  -- ★0288（PAYGUARD）: 上書きの柵で見る役（本人のログイン＝auth_role・店の端末の腕＝操作する人の所属の役）と店設定
  v_lv record; v_dbal int;  -- ★Y（案 Y・12/9）: 途中で帰る方の先払いの記録（check_leaves）・支払方法の割引の母数（ふつうは会計の残り・先払いはこの入金の額）
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_pay');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_method is null or p_method not in ('cash','card','ar','other') then raise exception 'bad method'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
  -- 【F4c】detail は全 method で受理（card/other のみ表示は UI 責務）・空→null・50字
  v_detail := nullif(trim(coalesce(p_method_detail, '')), '');
  if v_detail is not null and char_length(v_detail) > 50 then raise exception 'bad detail'; end if;
  -- tendered は cash のみ・お預かり ≥ 充当額（レビュー指摘: 未満は矛盾）
  if p_tendered is not null then
    if p_method <> 'cash' or p_tendered < p_amount then raise exception 'bad tendered'; end if;
  end if;
  v_grp := coalesce(nullif(trim(coalesce(p_pay_group, 'A')), ''), 'A');
  if length(v_grp) > 20 then raise exception 'bad group'; end if;

  -- ★0234（#173・入金の二度押し）: 伝票の行を押さえてから残額を見る＝同じ伝票への入金は 1 本ずつ（後の 1 本は前の入金を数えてから残額を見る・同じ冪等キーの再送は前の id を返す）
  select * into v_chk from public.checks where id = p_check_id for update;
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

  if public.auth_cast_order_only() then raise exception 'forbidden'; end if;   -- ★0247（相談役 11/27 18:05・Agoora の決め）: 店の端末の腕で操作中の人が段階 2 未満の cast のときも入金不可（前＝auth の cast だけ）   -- ★25 0175 v2（裁定420）: 「注文のみ」の cast は入金不可
  -- ★0288（PAYGUARD・相談役 12/9 未明の 1）: 入金ごとの上書き 5 つ（手数料を切る p_fee_on・率 p_fee_rate・額 p_fee_amount・支払方法の割引の率 p_disc_rate・額 p_disc_amount）に役の柵。
  --   前＝役を見ていたのは p_fee_amount だけ（下の ★24・auth の cast／staff だけ＝店の端末の腕は素通り）。画面の線（staff-discount.ts feeModesForRoleOf・pay-discount.ts payDiscountModesFor）にそろえる：
  --   店長以上＝今のまま／staff＝手数料の 3 つは店設定 sys_staff_discount=1 のときだけ（カット額の上限 staff_discount_cap は下の 柵 B）・割引の 2 つと「割引を止める p_fee_on=false」は不可（画面は店長以上だけ）／cast・役の分からない操作者＝不可。
  --   店の端末の腕（auth_role() が空）は操作する人（auth_kiosk_operator）のこの店の所属の役で見る（assert_on_duty と同じ読み・admin は auth_role と同じく owner）。p_fee_on が null は false と同じに扱う（下の割引は null でも止まる）。
  v_prole := public.auth_role();
  if v_prole is null then
    select case when m.role = 'admin' then 'owner' else m.role end into v_prole
      from public.memberships m where m.user_id = public.auth_kiosk_operator() and m.store_id = v_chk.store_id and m.is_active limit 1;
  end if;
  if (p_fee_on is not true or p_fee_rate is not null or p_fee_amount is not null or p_disc_rate is not null or p_disc_amount is not null)
     and v_prole is distinct from 'owner' and v_prole is distinct from 'manager' then
    if v_prole is distinct from 'staff' then raise exception 'forbidden'; end if;
    if p_disc_rate is not null or p_disc_amount is not null then raise exception 'forbidden'; end if;
    select s.settings_json into v_psj from public.stores s where s.id = v_chk.store_id;
    if coalesce((coalesce(v_psj, '{}'::jsonb)->>'sys_staff_discount')::int, 0) <> 1 then raise exception 'forbidden'; end if;
    if p_fee_on is not true and coalesce(nullif(coalesce(v_psj, '{}'::jsonb)->'pay_discount_rates'->>(case when p_method = 'cash' then 'cash' when p_method = 'card' then 'card' when p_method = 'other' then coalesce(p_fee_key, 'other') else null end), '')::numeric, 0) > 0 then
      raise exception 'forbidden';
    end if;
  end if;
  -- 冪等: 同一キー再送は既存 payment を返す（別伝票のキー再利用は拒否）。
  -- org/ロール照合の後に置く（照合前だと org 外ユーザーがキーの存在確認に使えてしまう＝レビュー指摘）。
  -- status 判定より前に置く（close 後に届いた正当な再送にも既存 id を返す）。
  if p_idem_key is not null then
    select id, check_id into v_id, v_recv from public.payments where idem_key = p_idem_key;
    if v_id is not null then
      if v_recv <> p_check_id then raise exception 'bad idem key'; end if;
      return v_id;
    end if;
  end if;

  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- ★Y（案 Y・12/9）（決め：会計を分けず、同じ伝票の会計 A への先払い・12/3「帰る人への売掛は作らない」）: p_leave_id＝この伝票の「記録だけ」の記録（check_leave_record・mode 'record'）。
  --   先払いは会計 A のふつうの入金と同じ 1 行（payments.leave_id に記録の id）。残額の柵（下の 'exceeds balance'）・丸めと手数料を固める所（0282）・上書き 5 つの役の柵（0288 の柵 A・柵 B）は今のまま。
  --   違うのは 2 つだけ＝この記録・会計 A・売掛でない事を確かめる／支払方法の割引の母数が「この入金の額」（下の v_dbal・決め 10 の ①）。新しい役の柵は足さない（額も払う先も変えない引数）。
  if p_leave_id is not null then
    select lv.id, lv.mode into v_lv from public.check_leaves lv where lv.id = p_leave_id and lv.check_id = p_check_id;
    if v_lv.id is null or v_lv.mode <> 'record' then raise exception 'bad leave'; end if;
    if v_grp <> 'A' then raise exception 'bad group'; end if;
    if p_method = 'ar' then raise exception 'bad method'; end if;
  end if;

  -- ★0282（32／145／149・案 A）（裁定427 ⑤・424 を確定）: 伝票の最初の入金の前に、丸め（単位・方法）とカード手数料の率（店設定 pay_fee_rates）を伝票に固める。
  --   最初の入金の額は今と同じ（固める値＝店の今の値）。2 回目からの入金・残額・確定は固めた値（店の設定を後で変えても動かない）。指名料・同伴料は今のまま（足した時の額）。
  if not exists (select 1 from public.payments p where p.check_id = p_check_id) then
    update public.checks c set round_unit = s.round_unit, round_mode = s.round_mode, pay_fee_rates_snap = coalesce(s.settings_json->'pay_fee_rates', '{}'::jsonb)
      from public.stores s where c.id = p_check_id and s.id = c.store_id;
  end if;
  select c.pay_fee_rates_snap into v_feesnap from public.checks c where c.id = p_check_id;

  -- 【決定3】残額検証は group 単位（過入金なし＝超過は明示拒否）
  v_due := public.check_group_due(p_check_id, v_grp);
  select coalesce(sum(amount), 0)::int into v_paid
    from public.payments where check_id = p_check_id and pay_group = v_grp;
  if v_due - v_paid <= 0 then raise exception 'no balance'; end if;
  v_dbal := case when p_leave_id is not null then p_amount else v_due - v_paid end;   -- ★Y（案 Y・12/9）（決め 10 の ①）: 支払方法の割引の母数＝先払いはお客様が置いた額そのもの・ほかは今のまま（会計の残り）
  -- ★11 0175 v2（CN-R ③）: 支払方法による割引（例 現金計 10% OFF）＝店設定 pay_discount_rates の率>0 なら、この方法で払う残額に対する割引行を立てて due を下げる（p_fee_on=false は割引も止める＝「上乗せ／割引を適用しない」）
  if p_fee_on then
    v_dkey := case when p_method = 'cash' then 'cash' when p_method = 'card' then 'card' when p_method = 'other' then coalesce(p_fee_key, 'other') else null end;
    if v_dkey is not null then
      if v_settings is null then select s.settings_json into v_settings from public.stores s where s.id = v_chk.store_id; end if;
      v_drate := coalesce(nullif(coalesce(v_settings, '{}'::jsonb)->'pay_discount_rates'->>v_dkey, '')::numeric, 0);
      -- ★0187（便 CASH・Agoora 確定 10/27＋補遺）: 入金ごとの割引の上書き＝率を指定（p_disc_rate）／額を指定（p_disc_amount・0＝なし）＝M-6 のカード手数料と同じ形
      if p_disc_rate is not null and (p_disc_rate < 0 or p_disc_rate > 100) then raise exception 'bad disc_rate'; end if;
      if p_disc_amount is not null and (p_disc_amount < 0 or p_disc_amount > v_due - v_paid) then raise exception 'bad disc_amount'; end if;
      if p_disc_rate is not null then v_drate := p_disc_rate; end if;
      v_dbase := case when coalesce(v_settings, '{}'::jsonb)->>'pay_discount_base' = 'subtotal' then 'subtotal' else 'total' end;   -- ★0187: 既定＝合計から（T15 の回答待ちの仮置き）
      if p_disc_amount is not null then
        v_dman := true; v_disc := p_disc_amount;   -- 額を指定（0＝なし）
      elsif v_drate > 0 then
        if v_dbase = 'subtotal' then
          -- 小計から＝税・サの前の小計（未入金分の比で按分）× 率＝割引行はサ・税の前に効く（従来の行の扱い）
          select coalesce(sum(line_total) filter (where kind <> 'discount' and fee_kind is distinct from 'pay_fee' and not all_in), 0)::int   -- ★0210: 込みの行は小計からの割引の母数に入れない
               - coalesce(sum(line_total) filter (where kind = 'discount' and fee_kind is distinct from 'pay_discount_total'), 0)::int
            into v_dnet from public.check_lines where check_id = p_check_id and pay_group = v_grp;
          v_disc := round(greatest(0, v_dnet)::numeric * v_dbal / greatest(v_due, 1) * v_drate / 100.0)::int;   -- ★Y: (v_due − v_paid) → v_dbal
        else
          -- 合計から＝税・サ込みの残額 × 率＝最後に引く（check_group_due が丸めた合計から引いてから店の丸め規則でもう一度丸める＝事後承認 ②）
          -- ★0210（相談役 11/25）: 支払方法の割引は込みの額に掛けない＝込みの額（割引を引いた後）を除いた分の比で残額に掛ける。込みの行が無い伝票は今と同じ式
          select greatest(0, coalesce(sum(line_total) filter (where kind <> 'discount' and all_in), 0)::int
                 - greatest(0, coalesce(sum(line_total) filter (where kind = 'discount' and fee_kind is distinct from 'pay_discount_total'), 0)::int
                             - coalesce(sum(line_total) filter (where kind <> 'discount' and not all_in), 0)::int
                             - case when v_grp = 'A' then coalesce((select sum(r.amount) from public.check_referrals r where r.check_id = p_check_id and r.burden = 'customer'), 0)::int else 0 end))
            into v_aeff from public.check_lines where check_id = p_check_id and pay_group = v_grp;
          if v_aeff > 0 then
            v_disc := round(greatest(0, v_due - v_aeff)::numeric * v_dbal / greatest(v_due, 1) * v_drate / 100.0)::int;   -- ★Y: (v_due − v_paid) → v_dbal
          else
            v_disc := round(v_dbal * v_drate / 100.0)::int;   -- ★Y: (v_due − v_paid) → v_dbal
          end if;
        end if;
      end if;
      if v_disc > 0 then
          select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, time_auto, fee_kind, tax_category, fee_rate)
          values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'discount', v_grp,
                  (case v_dkey when 'cash' then '現金割引' when 'card' then 'カード割引' when 'emoney' then '電子マネー割引' else '決済割引' end)
                  || case when v_dman then '（指定）' else ' ' || rtrim(rtrim(to_char(v_drate, 'FM990.0'), '0'), '.') || '%' end
                  || case when v_dbase = 'subtotal' then '（小計から）' else '' end,
                  v_disc, 1, v_disc, null, v_sort, false, case when v_dbase = 'subtotal' then 'pay_discount' else 'pay_discount_total' end, 'taxable_10', case when v_dman then null else v_drate end)
          returning id into v_did;
          perform public.check_recalc(p_check_id);
          v_due := public.check_group_due(p_check_id, v_grp);
      end if;
    end if;
  end if;
  if p_amount > v_due - v_paid then raise exception 'exceeds balance'; end if;

  -- ★6 0173（裁定393）: 支払方法別の手数料＝店設定 pay_fee_rates（card／emoney／other・cash／ar は対象外・欠損＝0）。
  --   手数料＝round(p_amount×率/100)（1 円未満四捨五入・併用時はその方法で入金する分だけ）→ 伝票行（kind 'charge'・fee_kind 'pay_fee'・同じ pay_group・内税対象）
  --   → check_recalc → 受取額（payments.amount）＝p_amount＋due の増分（丸め単位に従う）。キャスト売上（cast_sales_aggregate）は除外・日報は pay_fee_total。
  if p_method in ('card','other') then
    v_fkey := coalesce(p_fee_key, case when p_method = 'card' then 'card' else 'other' end);
    if v_fkey not in ('card','emoney','other') then raise exception 'bad fee_key'; end if;
    if (p_method = 'card') <> (v_fkey = 'card') then raise exception 'bad fee_key'; end if;
    select s.settings_json into v_settings from public.stores s where s.id = v_chk.store_id;
    v_store_rate := coalesce(nullif(coalesce(v_feesnap, coalesce(v_settings, '{}'::jsonb)->'pay_fee_rates')->>v_fkey, '')::numeric, 0);   -- ★0282（32／145／149・案 A）: 伝票に固めた率（上で固めた＝ここでは非 null）
    -- ★1 0175（裁定393 追補2）: 入金モーダルの「手数料を上乗せ ON／OFF」と率（0〜100・小数 1 桁）。null＝店設定。OFF／0% なら手数料行なし。店設定と異なる率／OFF は audit（操作者付き）
    if p_fee_on is null then raise exception 'bad fee_on'; end if;
    if p_fee_rate is not null and (p_fee_rate < 0 or p_fee_rate > 100 or p_fee_rate <> round(p_fee_rate, 1)) then raise exception 'bad fee_rate'; end if;
    v_rate := case when not p_fee_on then 0 else coalesce(p_fee_rate, v_store_rate) end;
    -- ★21 0175 v2（裁定393 追補4）: 入金ごとの上書き＝p_fee_amount（null＝自動／0＝なし／正＝指定額・残額まで）。p_fee_on=false は 0 と同じ
    if p_fee_amount is not null and (p_fee_amount < 0 or p_fee_amount > v_due - v_paid) then raise exception 'bad fee_amount'; end if;
    -- ★24 0175 v2（裁定421 候補）: 手数料の「なし／指定」＝cast は不可・staff は sys_staff_discount=1 かつ カット額（店の率の手数料 − 指定額）が staff_discount_cap 以内
    if p_fee_amount is not null and public.auth_role() = 'cast' then raise exception 'forbidden'; end if;
    if p_fee_amount is not null and public.auth_role() = 'staff' then
      if coalesce((coalesce(v_settings, '{}'::jsonb)->>'sys_staff_discount')::int, 0) <> 1 then raise exception 'forbidden'; end if;
      if round(p_amount * v_store_rate / 100.0)::int - p_fee_amount > coalesce((coalesce(v_settings, '{}'::jsonb)->>'staff_discount_cap')::int, 0) then raise exception 'over cap'; end if;
    end if;
    -- ★0288（PAYGUARD）柵 B: staff（本人のログイン・店の端末の操作する人）が手数料を切る／率を替える／額を指定する＝カット額（店の率の手数料 − この入金の手数料）が staff_discount_cap 以内（上の ★24 と同じ式を 3 つにそろえる）
    if v_prole = 'staff' and (p_fee_on is not true or p_fee_rate is not null or p_fee_amount is not null) then
      if round(p_amount * v_store_rate / 100.0)::int
         - (case when p_fee_on is not true then 0 when p_fee_amount is not null then p_fee_amount else round(p_amount * p_fee_rate / 100.0)::int end)
         > coalesce((coalesce(v_settings, '{}'::jsonb)->>'staff_discount_cap')::int, 0) then raise exception 'over cap'; end if;
    end if;
    v_fee_source := case when (p_fee_amount is not null and p_fee_amount = 0) or not p_fee_on then 'none'
                         when p_fee_amount is not null then 'manual' else 'auto' end;
    if v_fee_source <> 'auto' then v_rate := 0; end if;
    v_override := (not p_fee_on and v_store_rate > 0) or (p_fee_rate is not null and p_fee_rate <> v_store_rate)
                  or v_fee_source = 'manual' or (v_fee_source = 'none' and p_fee_amount is not null and v_store_rate > 0);
    if v_rate > 0 or v_fee_source = 'manual' then
      v_fee := case when v_fee_source = 'manual' then p_fee_amount else round(p_amount * v_rate / 100.0)::int end;
      if v_fee > 0 then
        select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, tax_category, fee_rate)   -- ★1 0175: +fee_rate（適用率の記録）
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', v_grp,
                (case v_fkey when 'card' then 'カード手数料 ' when 'emoney' then '電子マネー手数料 ' else '決済手数料 ' end) || (case when v_fee_source = 'manual' then '（指定）' else rtrim(rtrim(to_char(v_rate, 'FM990.0'), '0'), '.') || '%' end),   -- ★1 0175: 小数 1 桁（10 → '10%'・3.5 → '3.5%'）
                v_fee, 1, v_fee, null, v_sort, false, 'pay_fee', 'taxable_10', case when v_fee_source = 'manual' then null else v_rate end)   -- ★21 v2: 指定額は率なし
        returning id into v_fid;
        perform public.check_recalc(p_check_id);
        v_due2 := public.check_group_due(p_check_id, v_grp);
        v_fee_eff := greatest(0, v_due2 - v_due);
      end if;
    end if;
  end if;

  -- ★0057(4): actor＝operator 優先（payments.by_user_id NOT NULL を kiosk でも充足）
  select coalesce(public.auth_kiosk_operator(),
                  (select id from public.users where auth_user_id = auth.uid() and is_active))
    into v_actor;
  v_mem := public.auth_membership_id();   -- ★3 0173（裁定389）: kiosk は null
  insert into public.payments (org_id, store_id, check_id, pay_group, method, amount, tendered, idem_key, by_user_id, method_detail, by_membership, fee_amount, fee_source, leave_id)   -- ★Y: +leave_id   -- ★3 0173: +by_membership・★21 v2: +fee_amount／fee_source
  values (v_chk.org_id, v_chk.store_id, p_check_id, v_grp, p_method, p_amount + v_fee_eff, p_tendered, p_idem_key, v_actor, v_detail, v_mem, v_fee, v_fee_source, p_leave_id)   -- ★6 0173: 受取額＝入金額＋手数料（due の増分）
  returning id into v_id;
  perform public.audit_log_write('check_pay', 'payments:' || v_id::text, null,
    (select to_jsonb(p) from public.payments p where p.id = v_id) || jsonb_build_object('pay_fee', v_fee, 'pay_fee_eff', v_fee_eff, 'pay_fee_rate', v_rate, 'pay_fee_line_id', v_fid,
      'pay_fee_on', p_fee_on, 'pay_fee_store_rate', v_store_rate, 'pay_fee_override', v_override,
      'pay_fee_amount', v_fee, 'pay_fee_source', v_fee_source,   -- ★21 v2
      'pay_discount', v_disc, 'pay_discount_rate', v_drate, 'pay_discount_line_id', v_did, 'pay_discount_base', v_dbase, 'pay_discount_manual', v_dman), v_chk.store_id);   -- ★6 0173: 手数料の痕跡・★1 0175: ON／OFF・店設定の率・上書きの有無・★11 v2: 割引
  if v_override then   -- ★1 0175（裁定393 追補2）: 店設定と異なる率／OFF は別の audit 行（操作者＝by_membership・kiosk は null）
    perform public.audit_log_write('pay_fee_override', 'payments:' || v_id::text,
      jsonb_build_object('store_rate', v_store_rate), jsonb_build_object('fee_on', p_fee_on, 'fee_rate', v_rate, 'fee_amount', v_fee, 'fee_source', v_fee_source, 'by_membership', v_mem), v_chk.store_id);   -- ★21 v2: 実額と source
  end if;

  -- 売掛: receivables を生成（cast は先頭指名・customer は伝票から＝サーバ導出）
  if p_method = 'ar' then
    select cast_id into v_first_cast from public.check_nominations
      where check_id = p_check_id order by position, created_at, id limit 1;
    if not public.ar_policy_ok(v_chk.store_id, p_amount) then raise exception 'ar disabled'; end if;   -- ★3 0155（裁定309-1）: 0055:165 の 1 行＝店設定 ar_enabled=false なら売掛不可
    insert into public.receivables (org_id, store_id, check_id, customer_id, cast_id, amount)
    values (v_chk.org_id, v_chk.store_id, p_check_id, v_chk.customer_id, v_first_cast, p_amount)
    returning id into v_recv;
    perform public.audit_log_write('receivable_open', 'receivables:' || v_recv::text, null,
      (select to_jsonb(r) from public.receivables r where r.id = v_recv), v_chk.store_id);
  end if;
  return v_id;
end $function$;

revoke execute on function public.check_pay(uuid, text, integer, text, integer, uuid, text, text, numeric, boolean, integer, numeric, integer, uuid) from public, anon;
grant execute on function public.check_pay(uuid, text, integer, text, integer, uuid, text, text, numeric, boolean, integer, numeric, integer, uuid) to authenticated;

-- ═══ 3 check_group_paid（先払いを数えない） ═══
CREATE OR REPLACE FUNCTION public.check_group_paid(p_check_id uuid, p_group text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from public.payments p where p.check_id = p_check_id and p.pay_group = p_group and p.leave_id is null)   -- ★Y（案 Y・12/9）: 途中で帰る方の先払い（payments.leave_id あり）は「会計に入金がある」に数えない（呼ぶ 18 か所の柵・反映・居続けの 'use end_at' が、先払いだけの伝票を入金の前と同じに扱う）
$function$;
revoke execute on function public.check_group_paid(uuid, text) from public, anon, authenticated, service_role;

-- ═══ 4 check_recalc（先払いより下がる操作を断る） ═══
CREATE OR REPLACE FUNCTION public.check_recalc(p_check_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total int := 0; v_g record;
begin
  perform public.referral_recalc(p_check_id);   -- ★13 0152（裁定286・298-1）: 冒頭 1 箇所で紹介料の現在値を再計算（frozen は触らない・再帰なし）
  for v_g in
    select distinct pay_group from public.check_lines where check_id = p_check_id
  loop
    v_total := v_total + public.check_group_due(p_check_id, v_g.pay_group);
  end loop;
  -- ★Y（案 Y・12/9）（決め 11）: 途中で帰る方の先払い（会計 A・payments.leave_id あり）がある開いた伝票で、会計 A の請求が会計 A の入金の和より下がる操作は断る（'below prepaid'）。
  --   行の削除・人数・値引き・延長の取消と訂正・席の移動・紹介料など、合計を動かす操作はここを通る（呼ぶ所の表＝README 2 節）。先払いの無い伝票・締めた／取り消した伝票は今のまま（ここで何もしない）。
  if exists (select 1 from public.payments p where p.check_id = p_check_id and p.pay_group = 'A' and p.leave_id is not null)
     and exists (select 1 from public.checks c where c.id = p_check_id and c.status = 'open')
     and public.check_group_due(p_check_id, 'A') < (select coalesce(sum(p.amount), 0)::int from public.payments p where p.check_id = p_check_id and p.pay_group = 'A') then
    raise exception 'below prepaid';
  end if;
  update public.checks set total = v_total where id = p_check_id;
end $function$;
revoke all on function public.check_recalc(uuid) from public, anon, authenticated, service_role;

-- ═══ 5 check_close（払い過ぎのまま確定しない） ═══
CREATE OR REPLACE FUNCTION public.check_close(p_check_id uuid, p_idem_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_g record; v_due int; v_paid int; v_lines int;
  v_cast_ids uuid[]; v_weights int[]; v_n int; v_sumw int := 0;
  v_drink int[]; v_champ int[]; v_bottle int[]; v_pt int[];
  v_alloc int[]; v_rem int[]; v_used boolean[];
  v_line record; v_unit int; v_rest int; v_best int; i int; c int;
  v_org uuid;  -- ★0057(2)
  v_kinds text[]; v_dohans boolean[];  -- ★0119 裁定100: キャスト別種別/同伴
  v_prev_kinds text[]; v_kind_chg timestamptz[]; v_k text;  -- ★0169（裁定341）: 場内→本指名の切替前に出た行は旧区分で計算（非遡及）
  v_bizdate date;                       -- ★0132 裁定113: 伝票営業日(started_at 起点)
  v_modes text[]; v_rates int[];        -- ★0132: cast 別の商品バック方式/率
  v_salesbase int[];                    -- ★0132: 同腕の按分売上母数(plan_rate/plan_fixed 監査用)
  v_units int[]; v_fixeds int[];        -- ★0133 裁定123: 同腕の按分本数Σ / cast 別の円/本固定額
  v_mode text; v_rate int; v_fixed int; -- ★0132/0133: 解決作業用
  v_ov jsonb[]; v_pf_hon int[]; v_pf_jonai int[]; v_pf_free int[]; v_fixedamt int[];   -- ★9 0153（305-12）: cast 別の overrides／プラン区分別／plan_fixed の凍結額
  v_ovj jsonb; v_pfh int; v_pfj int; v_pff int; v_reg text; v_funit int;               -- ★9 0153: 解決作業用
  v_years int;                                                                          -- ★9 0153（305-11）: customer_retention_years（既定 5）
  v_dcb_off boolean := false;                                                           -- ★0243（裁定511-21a）: ドリンクバック（本数で払う）が OFF の店
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_close');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if public.auth_cast_order_only() then raise exception 'forbidden'; end if;   -- ★0247（相談役 11/27 18:05・Agoora の決め）: 店の端末の腕で操作中の人が段階 2 未満の cast のときも会計の確定不可（前＝auth の cast だけ）   -- ★0200（裁定473）: 「注文のみ」の cast は締め不可（check_pay と同型）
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
  -- 冪等: 同一キーで closed 済みなら成功を返す
  if v_chk.status = 'closed' then
    if p_idem_key is not null and v_chk.close_idem_key = p_idem_key then return p_check_id; end if;
    raise exception 'not open';
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select count(*) into v_lines from public.check_lines where check_id = p_check_id;
  if v_lines = 0 then raise exception 'empty check'; end if;
  -- ★0285（束 E-2・追記 2・3・T-5・E2-Q4＝A）: 先払いの時刻を過ぎて答え（帰った／まだ居る）の無い物があれば断る＝取りはぐれを 0 に。時刻の前の確定は通す（答え＝帰ったとみなして印を付ける・額は同じ＝T-8）。
  if exists (select 1 from public.check_leaves lv where lv.check_id = p_check_id and lv.prepaid and lv.settled_at is null and lv.paid_until <= now())
     or (v_chk.end_at is not null and v_chk.end_settled_at is null and v_chk.end_at <= now()) then
    raise exception 'overstay unanswered';
  end if;
  update public.check_leaves set settled_at = now() where check_id = p_check_id and prepaid and settled_at is null;
  update public.checks set end_settled_at = now() where id = p_check_id and end_at is not null and end_settled_at is null;

  -- 全 group 充足(∀g: paid(g) ≥ due(g))＋ total 確定
  perform public.check_recalc(p_check_id);
  for v_g in select distinct pay_group from public.check_lines where check_id = p_check_id
  loop
    v_due := public.check_group_due(p_check_id, v_g.pay_group);
    select coalesce(sum(amount), 0)::int into v_paid
      from public.payments where check_id = p_check_id and pay_group = v_g.pay_group;
    if v_paid < v_due then raise exception 'balance remaining'; end if;
    if v_g.pay_group = 'A' and v_paid > v_due and exists (select 1 from public.payments p where p.check_id = p_check_id and p.pay_group = 'A' and p.leave_id is not null) then raise exception 'below prepaid'; end if;   -- ★Y（案 Y・12/9）（決め 11）: 先払いのある会計 A を払い過ぎのまま確定しない（check_recalc の柵の後ろの守り）
  end loop;
  v_before := to_jsonb(v_chk);

  -- 分配(最大剰余法・精密仕様 §2.2.1・back_snapshot 凍結値・pt は nom_kind='hon' の行のみ=裁定100)
  select array_agg(cast_id order by position, created_at, id),
         array_agg(ratio_weight order by position, created_at, id),
         array_agg(nom_kind order by position, created_at, id),
         array_agg(is_dohan order by position, created_at, id),
         array_agg(prev_kind order by position, created_at, id),       -- ★0169
         array_agg(kind_changed_at order by position, created_at, id)  -- ★0169
    into v_cast_ids, v_weights, v_kinds, v_dohans, v_prev_kinds, v_kind_chg
    from public.check_nominations where check_id = p_check_id;
  if v_cast_ids is not null then
    v_n := array_length(v_cast_ids, 1);
    for i in 1..v_n loop v_sumw := v_sumw + v_weights[i]; end loop;
    if v_sumw > 0 then  -- ★0124 判断B: 全 weight 0(全員 ended 等)=按分なし(整数除算ガード)
    v_drink := array_fill(0, array[v_n]); v_champ := array_fill(0, array[v_n]);
    v_bottle := array_fill(0, array[v_n]); v_pt := array_fill(0, array[v_n]);
    v_salesbase := array_fill(0, array[v_n]);  -- ★0132
    v_units := array_fill(0, array[v_n]);      -- ★0133
    -- ★0132 裁定113: 伝票営業日(started_at)時点の cast_plan から商品バック方式を cast 別に解決。
    --   解決不能(割当なし)=既定 product_rule。重複有効行は valid_from 降順の先頭(決定的・close は止めない)。
    v_bizdate := public.biz_date_of(v_chk.store_id, v_chk.started_at);
    -- ★0243（裁定511-21a）: 店の「ドリンクバック（本数で払う）」＝settings_json.sys_drink_count_back が JSON の false のときだけ OFF（画面の drinkCountBackOn と同じ判定・鍵なし＝ON）
    select coalesce(jsonb_typeof(s.settings_json->'sys_drink_count_back') = 'boolean' and (s.settings_json->>'sys_drink_count_back') = 'false', false)
      into v_dcb_off from public.stores s where s.id = v_chk.store_id;
    v_modes := array_fill('product_rule'::text, array[v_n]);
    v_rates := array_fill(0, array[v_n]);
    v_fixeds := array_fill(0, array[v_n]);     -- ★0133
    v_ov := array_fill('{}'::jsonb, array[v_n]); v_pf_hon := array_fill(null::int, array[v_n]); v_pf_jonai := array_fill(null::int, array[v_n]);   -- ★9 0153
    v_pf_free := array_fill(null::int, array[v_n]); v_fixedamt := array_fill(0, array[v_n]);                                                        -- ★9 0153
    for i in 1..v_n loop
      select p.product_back_mode, coalesce(p.product_back_rate, 0), coalesce(p.product_back_fixed, 0),
             coalesce(cp.overrides_json, '{}'::jsonb), p.product_back_fixed_hon, p.product_back_fixed_jonai, p.product_back_fixed_free   -- ★9 0153: 区分別の器を併読
        into v_mode, v_rate, v_fixed, v_ovj, v_pfh, v_pfj, v_pff
        from public.cast_plan cp
        join public.comp_plans p on p.id = cp.plan_id
       where cp.cast_id = v_cast_ids[i]
         and cp.org_id = v_chk.org_id
         and cp.valid_from <= v_bizdate
         and (cp.valid_to is null or cp.valid_to >= v_bizdate)
       order by cp.valid_from desc
       limit 1;
      if found then v_modes[i] := v_mode; v_rates[i] := v_rate; v_fixeds[i] := v_fixed;
        v_ov[i] := v_ovj; v_pf_hon[i] := v_pfh; v_pf_jonai[i] := v_pfj; v_pf_free[i] := v_pff;   -- ★9 0153
      end if;
    end loop;
    for v_line in
      select * from public.check_lines
       where check_id = p_check_id and product_id is not null
         and kind in ('drink','champ','bottle') and back_snapshot is not null
         -- ★mig0070: キャストドリンクは按分から除外(凍結値で判定・キー無し=false=按分対象)
         -- ★0243（裁定511-21a）: ドリンクバック OFF の店は、キャストドリンクも普通のドリンクと同じく按分する（OFF の店は「誰のドリンクか」を出さない＝前はどのキャストにも付かなかった）。
         --   「キャストに付ける」で付いた行（行に結び付いた承認済みの drink_claims）は除く＝同じ杯に 2 回付けない
         and (coalesce((check_lines.back_snapshot ->> 'back_exempt')::boolean, false) = false
              or (v_dcb_off and not exists (select 1 from public.drink_claims d
                                             where d.check_line_id = check_lines.id and d.status = 'approved')))
    loop
      -- 分配単価(productBackOf と同一規則・凍結値)。★0119: unit4 はキャスト別キーで集計ループ内に解決
      if (v_line.back_snapshot ->> 'back_mode') is distinct from 'unit4' then
        v_unit := round(v_line.unit_price_snapshot
                        * coalesce((v_line.back_snapshot ->> 'back_value')::numeric, 0) / 100.0)::int;
      end if;
      -- 数量の最大剰余法分配(床=整数除算・剰余降順→position 昇順)
      v_alloc := array_fill(0, array[v_n]); v_rem := array_fill(0, array[v_n]);
      v_used := array_fill(false, array[v_n]);
      v_rest := v_line.qty;
      for i in 1..v_n loop
        v_alloc[i] := (v_line.qty * v_weights[i]) / v_sumw;
        v_rem[i]   := (v_line.qty * v_weights[i]) % v_sumw;
        v_rest := v_rest - v_alloc[i];
      end loop;
      for c in 1..v_rest loop
        v_best := 0;
        for i in 1..v_n loop
          if not v_used[i] and (v_best = 0 or v_rem[i] > v_rem[v_best]) then v_best := i; end if;
        end loop;
        v_used[v_best] := true;
        v_alloc[v_best] := v_alloc[v_best] + 1;
      end loop;
      -- 集計(★0132: cast 別 mode で分岐。同一行集合・同一 v_alloc=同腕)
      for i in 1..v_n loop
        if v_alloc[i] > 0 then
          v_k := case when v_kind_chg[i] is not null and v_line.created_at < v_kind_chg[i] then coalesce(v_prev_kinds[i], v_kinds[i]) else v_kinds[i] end;  -- ★0169: 行の作成が切替より前＝旧区分（既出のドリンクは注文時点の率）
          if v_modes[i] = 'plan_rate' then
            -- ★0132: 売上按分のみ凍結(商品3列は加算しない)
            v_salesbase[i] := v_salesbase[i] + v_line.unit_price_snapshot * v_alloc[i];
          elsif v_modes[i] = 'plan_fixed' then
            -- ★0133: 売上按分(監査用)+按分本数を凍結(商品3列は加算しない)
            v_salesbase[i] := v_salesbase[i] + v_line.unit_price_snapshot * v_alloc[i];
            v_units[i] := v_units[i] + v_alloc[i];
            -- ★9 0153（305-12／296 追補2）: 1 本あたり固定額の解決順＝商品 unit4（back_mode='unit4'）→ cast_plan 区分別 → comp_plans 区分別 → 一律。同伴＝本指名（unit4 は自分の dohan キー）
            v_reg := public.nom_unit4_key(v_k, v_dohans[i]);
            v_funit := null;
            if v_line.back_snapshot ->> 'back_mode' = 'unit4' then
              v_funit := (v_line.back_snapshot -> 'unit4' ->> v_reg)::int;
            end if;
            if v_reg = 'dohan' then v_reg := 'hon'; end if;
            if v_funit is null then v_funit := (v_ov[i] ->> ('productBackFixed' || initcap(v_reg)))::int; end if;
            if v_funit is null then v_funit := case v_reg when 'hon' then v_pf_hon[i] when 'jonai' then v_pf_jonai[i] else v_pf_free[i] end; end if;
            if v_funit is null then v_funit := v_fixeds[i]; end if;
            v_fixedamt[i] := v_fixedamt[i] + v_funit * v_alloc[i];
          elsif v_modes[i] = 'product_rule' then
            if v_line.back_snapshot ->> 'back_mode' = 'unit4' then
              v_unit := coalesce((v_line.back_snapshot -> 'unit4' ->> public.nom_unit4_key(v_k, v_dohans[i]))::int, 0);
            end if;
            if v_line.kind = 'drink'  then v_drink[i]  := v_drink[i]  + v_unit * v_alloc[i]; end if;
            if v_line.kind = 'champ'  then v_champ[i]  := v_champ[i]  + v_unit * v_alloc[i]; end if;
            if v_line.kind = 'bottle' then v_bottle[i] := v_bottle[i] + v_unit * v_alloc[i]; end if;
          end if;
          -- pt は3択の射程外=全 mode 共通(裁定113)
          if v_k = 'hon' then  -- ★0119: pt は本指名キャストの行のみ（★0169: 行時点の区分）
            v_pt[i] := v_pt[i] + coalesce((v_line.back_snapshot ->> 'hon_pt')::int, 0) * v_alloc[i];
          end if;
        end if;
      end loop;
    end loop;
    -- ★0132/0133: mode 別の凍結書込(ゼロ専用行は作らない)
    for i in 1..v_n loop
      if v_modes[i] = 'plan_rate' then
        if v_pt[i] > 0 or v_salesbase[i] > 0 then
          insert into public.check_cast_backs
            (org_id, store_id, check_id, cast_id, drink_back, champ_back, bottle_back, hon_pt_alloc,
             source_mode, product_sales_base, calculated_back_amount)
          values (v_chk.org_id, v_chk.store_id, p_check_id, v_cast_ids[i],
                  0, 0, 0, v_pt[i],
                  'plan_rate', v_salesbase[i],
                  round((v_salesbase[i]::numeric * v_rates[i]) / 100.0)::int);
        end if;
      elsif v_modes[i] = 'plan_fixed' then
        -- ★0133: 1本あたり固定額=按分本数Σ×固定額を凍結(plan_rate と同型・payOf 例外を廃止)
        if v_pt[i] > 0 or v_salesbase[i] > 0 or v_units[i] > 0 then
          insert into public.check_cast_backs
            (org_id, store_id, check_id, cast_id, drink_back, champ_back, bottle_back, hon_pt_alloc,
             source_mode, product_sales_base, calculated_back_amount)
          values (v_chk.org_id, v_chk.store_id, p_check_id, v_cast_ids[i],
                  0, 0, 0, v_pt[i],
                  'plan_fixed', v_salesbase[i], v_fixedamt[i]);   -- ★9 0153: 区分別の解決額Σ（全部 null なら v_units×一律と同値＝従来）
        end if;
      else
        if v_drink[i] + v_champ[i] + v_bottle[i] + v_pt[i] > 0 then
          insert into public.check_cast_backs
            (org_id, store_id, check_id, cast_id, drink_back, champ_back, bottle_back, hon_pt_alloc,
             source_mode, product_sales_base, calculated_back_amount)
          values (v_chk.org_id, v_chk.store_id, p_check_id, v_cast_ids[i],
                  v_drink[i], v_champ[i], v_bottle[i], v_pt[i],
                  'product_rule', null, null);
        end if;
      end if;
    end loop;
    end if;  -- ★0124 判断B ガード終端
  end if;

  -- ★14 0152（裁定298-10）: 紹介の凍結（frozen_at）＋ 未払 1 件（amount>0 のみ＝298-6 D11・unpaid・withholding 0・営業日＝started_at 起点）。二重 insert は not exists と unique(check_id) の二重化
  update public.check_referrals set frozen_at = now() where check_id = p_check_id and frozen_at is null;
  insert into public.referral_payouts (org_id, store_id, referrer_id, check_id, biz_date, amount, withholding, status)
  select r.org_id, r.store_id, r.referrer_id, r.check_id, public.biz_date_of(v_chk.store_id, v_chk.started_at), r.amount, 0, 'unpaid'
    from public.check_referrals r
   where r.check_id = p_check_id and r.amount > 0
     and not exists (select 1 from public.referral_payouts p where p.check_id = p_check_id);
  -- ★9 0153（305-11／293-4）: 伝票に紐づく顧客の last_visit_at＝now()・retention_until＝＋店設定 customer_retention_years（既定 5）
  select coalesce(nullif(s.settings_json->>'customer_retention_years', '')::int, 5) into v_years from public.stores s where s.id = v_chk.store_id;
  update public.customers cu
     set last_visit_at = now(), retention_until = (now() + make_interval(years => coalesce(v_years, 5)))::date, updated_at = now()
   where cu.id in (select cc.customer_id from public.check_customers cc where cc.check_id = p_check_id)
      or cu.id = v_chk.customer_id;
  -- ★5 0173（裁定392）: 会計でキープ確定＝この伝票の購入行に紐づく pending → active
  update public.bottle_keeps b
     set status = 'active', opened_at = now(), updated_at = now()
   where b.status = 'pending'
     and b.check_line_id in (select l.id from public.check_lines l where l.check_id = p_check_id);
  update public.checks
     set status = 'closed', closed_at = now(), close_idem_key = p_idem_key
   where id = p_check_id;
  -- ★mig0053(B1 相席・transient): 追加席の占有を解放(解放経路=ロック不要・money 非干渉)
  delete from public.check_seats where check_id = p_check_id;
  perform public.audit_log_write('check_close', 'checks:' || p_check_id::text, v_before,
    (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);
  return p_check_id;
end $function$;
revoke execute on function public.check_close(uuid, uuid) from public, anon;
grant execute on function public.check_close(uuid, uuid) to authenticated;

-- ═══ 6 check_move_seat（席種の料金の付け替えも先払いを数えない） ═══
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
  v_xrec jsonb; v_xn int; v_xm int;   -- ★0280（裁定568-9・514-4）: 回の記録の直し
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
     and not public.check_group_paid(p_check_id, 'A')   -- ★0280（案ウ・427 ⑤ の読み替え）: 会計 A に入金のある卓だけ反映を呼ばない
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
  select count(*) into v_paid from public.payments where check_id = p_check_id and pay_group = 'A' and leave_id is null;   -- ★Y（案 Y・12/9）: 先払い（leave_id あり）は数えない（上の check_group_paid と同じ）   -- ★0280（案ウ・427 ⑤ の読み替え）: 会計 A の入金だけを見る（B〜F の入金＝途中で帰るお客様の分は席の料金を止めない）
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
                if exists (select 1 from public.check_lines cp where cp.leave_src_line_id = v_eline.id) then raise exception 'leave copied'; end if;   -- ★0283（束 E-2・頼み 2-b）: 写した行のある延長の行は消さない（前は外部キーの英字で断られた）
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
              if exists (select 1 from public.check_lines cp where cp.leave_src_line_id = v_eline.id) then raise exception 'leave copied'; end if;   -- ★0283（束 E-2・頼み 2-b）: 写した行のある延長の行は消さない（前は外部キーの英字で断られた）
                delete from public.check_lines where id = v_eline.id;
              perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before, null, v_chk.store_id);
            end if;
          end if;
        end if;
      end if;
    end if;
    -- ★0280（裁定568-9「514-4 を残す」・裁定525-5）: 新しい版の伝票＝回の記録の単価は check_time_charge_apply が行を作る・直す時の正。
    --   席の移動が直した延長の行（上へ＝VIP の額・下へ＝進行中の回だけ移動先の額・単価 0 なら行を消す）に、回の記録の単価を合わせる（消えた行＝line_id は外部キーで null＝単価 0）。
    --   手動の店で移した時に付けた VIP 料金（延長）の行（idem_key＝md5('vip_ext_move:' 延長の行)）は、その回の vip_line_id に結ぶ（③の取消がまとめて消す）。変わった時だけ監査。
    if coalesce(v_chk.ext_rule_ver, 1) = 2 then
      select coalesce(jsonb_agg(to_jsonb(e) order by e.mode, e.seq), '[]'::jsonb) into v_xrec from public.check_extensions e where e.check_id = p_check_id and e.status = 'active';
      update public.check_extensions e set unit_price = l.unit_price_snapshot
        from public.check_lines l
       where e.check_id = p_check_id and e.status = 'active' and l.id = e.line_id and e.unit_price is distinct from l.unit_price_snapshot;
      get diagnostics v_xn = row_count;
      update public.check_extensions e set unit_price = 0 where e.check_id = p_check_id and e.status = 'active' and e.line_id is null and e.unit_price <> 0;
      get diagnostics v_xm = row_count; v_xn := v_xn + v_xm;
      update public.check_extensions e set vip_line_id = l.id
        from public.check_lines l
       where e.check_id = p_check_id and e.status = 'active' and e.mode = 'manual' and e.vip_line_id is null and e.line_id is not null
         and l.check_id = p_check_id and l.idem_key = md5('vip_ext_move:' || e.line_id::text)::uuid;
      get diagnostics v_xm = row_count; v_xn := v_xn + v_xm;
      if v_xn > 0 then
        perform public.audit_log_write('check_move_seat_ext_record', 'checks:' || p_check_id::text, jsonb_build_object('extensions', v_xrec),
          (select jsonb_build_object('extensions', coalesce(jsonb_agg(to_jsonb(e) order by e.mode, e.seq), '[]'::jsonb)) from public.check_extensions e where e.check_id = p_check_id and e.status = 'active'), v_chk.store_id);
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
grant execute on function public.check_move_seat(uuid, uuid) to authenticated, service_role;

commit;
