-- 0282_pay_freeze_round_fee（束 E・32／145／149＝入金のあった伝票は丸めとカード手数料を固める・案 A＝b13_1202/AGOORA_3.md 2 節・裁定583 E-Q7＝同じ束で番号を分ける・起草＝当てない・合図は相談役）
--   決め：裁定427 ⑤「入金済みの卓は①〜③とも不変（裁定424 と同じ）」に合わせて 424（候補）を確定する形。指名料・同伴料（#32）は今のまま（足した時の額）＝変えない。
--   翻訳元（本番の今と md5 が同じ本文）：check_group_due＝0210（b4177c4d…）・check_pay＝0247（b5724328…）。
--   中身：1 checks に pay_fee_rates_snap（jsonb・null＝まだ入金が無い伝票）／2 check_pay：最初の入金の前に丸め（checks.round_unit・round_mode）と pay_fee_rates を伝票に固める・手数料の率は固めた値を読む／
--     3 check_group_due：開いている伝票で店の丸めを読むのは入金が 1 回も無い時だけ（入金があれば伝票の値＝固めた値）。
--   当てても今の伝票の額は動かない訳：入金のある開いた伝票は、当てた後の最初の入金で固まる（当てる時に固めない＝当てた時点の店の値と同じ）。※当てる前に入金があり、当てた後に店の丸めを変えた伝票は、
--     次の入金の前に伝票の丸め（開卓の時の値）を読む＝pre.sql の i の行（入金のある開いた伝票で伝票と店の丸めが違う数）が 0 なら起きない。
--   数：関数 ±0（作り直し 2）・表 ±0・ポリシー ±0＝0281 の後 545／137／158 のまま。画面：lib/nox/rules-0175/rounding.ts の dueSettingsOf（入金があれば伝票の値）・レジの手数料の率（固めた値）＝旗 MIG_0282_APPLIED。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ 1 伝票に固めるカード手数料の率 ═══
alter table public.checks add column pay_fee_rates_snap jsonb;
comment on column public.checks.pay_fee_rates_snap is '最初の入金の前に固めた店設定 pay_fee_rates の写し（null＝まだ入金が無い）。2 回目からの入金の手数料の率はこれを読む（mig 0282・32／145／149 案 A）';

-- ═══ 2 check_pay（ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_pay(p_check_id uuid, p_method text, p_amount integer, p_pay_group text DEFAULT 'A'::text, p_tendered integer DEFAULT NULL::integer, p_idem_key uuid DEFAULT NULL::uuid, p_method_detail text DEFAULT NULL::text, p_fee_key text DEFAULT NULL::text, p_fee_rate numeric DEFAULT NULL::numeric, p_fee_on boolean DEFAULT true, p_fee_amount integer DEFAULT NULL::integer, p_disc_rate numeric DEFAULT NULL::numeric, p_disc_amount integer DEFAULT NULL::integer)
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
          v_disc := round(greatest(0, v_dnet)::numeric * (v_due - v_paid) / greatest(v_due, 1) * v_drate / 100.0)::int;
        else
          -- 合計から＝税・サ込みの残額 × 率＝最後に引く（check_group_due が丸めた合計から引いてから店の丸め規則でもう一度丸める＝事後承認 ②）
          -- ★0210（相談役 11/25）: 支払方法の割引は込みの額に掛けない＝込みの額（割引を引いた後）を除いた分の比で残額に掛ける。込みの行が無い伝票は今と同じ式
          select greatest(0, coalesce(sum(line_total) filter (where kind <> 'discount' and all_in), 0)::int
                 - greatest(0, coalesce(sum(line_total) filter (where kind = 'discount' and fee_kind is distinct from 'pay_discount_total'), 0)::int
                             - coalesce(sum(line_total) filter (where kind <> 'discount' and not all_in), 0)::int
                             - case when v_grp = 'A' then coalesce((select sum(r.amount) from public.check_referrals r where r.check_id = p_check_id and r.burden = 'customer'), 0)::int else 0 end))
            into v_aeff from public.check_lines where check_id = p_check_id and pay_group = v_grp;
          if v_aeff > 0 then
            v_disc := round(greatest(0, v_due - v_aeff)::numeric * (v_due - v_paid) / greatest(v_due, 1) * v_drate / 100.0)::int;
          else
            v_disc := round((v_due - v_paid) * v_drate / 100.0)::int;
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
  insert into public.payments (org_id, store_id, check_id, pay_group, method, amount, tendered, idem_key, by_user_id, method_detail, by_membership, fee_amount, fee_source)   -- ★3 0173: +by_membership・★21 v2: +fee_amount／fee_source
  values (v_chk.org_id, v_chk.store_id, p_check_id, v_grp, p_method, p_amount + v_fee_eff, p_tendered, p_idem_key, v_actor, v_detail, v_mem, v_fee, v_fee_source)   -- ★6 0173: 受取額＝入金額＋手数料（due の増分）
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

-- ═══ 3 check_group_due（ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_group_due(p_check_id uuid, p_pay_group text, p_exclude_pay_fee boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rate int; v_unit int; v_mode text; v_bx int; v_disc int; v_net int;
  v_unit2 int; v_mode2 text;  -- ★0178: open のときだけ上書きする作業変数
  v_bts text; v_pd text; v_trnd text;  -- ★mig0113: 凍結税設定
  v_bx10 int; v_bx8 int; v_sv int; v_base10 int; v_tax int;  -- ★mig0113: 外税分岐
  v_ref int := 0;  -- ★12 0152（裁定298-9）: burden='customer' の紹介料（pay_group 'A'・taxable_10 の母数に加算）
  v_post int := 0;  -- ★0187（便 CASH）: 「合計から」の割引（fee_kind 'pay_discount_total'）＝最後に引く
  v_a int := 0; v_aeff int := 0; v_fvs boolean := true;   -- ★0210（起票140）: 税・サ込みの行（check_lines.all_in）の合計・割引を引いた後の額・店設定 first_visit_in_sales（報酬の売上に数えるか）
  v_pf int := 0;   -- ★6 0173（裁定393）: 手数料行の合計（サ料の母数から除く・税の母数には乗る＝内税対象）
  v_pre_amt int := 0; v_pre_base int := 0;  -- ★0182（裁定427 ③）: 席移動前に凍結したサ料（pay_group ごと＝checks.service_pre）
begin
  select service_rate, round_unit, round_mode,
         business_tax_status, price_display, tax_rounding  -- ★mig0113
    into v_rate, v_unit, v_mode, v_bts, v_pd, v_trnd
    from public.checks where id = p_check_id;
  if not found then raise exception 'not found'; end if;
  -- ★0182（裁定427 ③）: 席移動で率が変わった伝票＝移動前の母数（base）までは旧率で確定した額（amount）・それより先の増分だけ現在の率
  select coalesce((c.service_pre->p_pay_group->>'amount')::int, 0), coalesce((c.service_pre->p_pay_group->>'base')::int, 0)
    into v_pre_amt, v_pre_base
    from public.checks c where c.id = p_check_id;
  -- ★29 0175 v2（裁定424 候補・便 SH-UI-c2 C2-16）: 端数調整（丸め単位・丸め方）は凍結しない＝開いている伝票は店設定の現在値を読む（税率・サ料・外税／内税は凍結値のまま）。確定済み（closed）は凍結値＝確定時の額のまま
  -- ★0178（便 ON-1・2026-10-26）: 0175 ★29 の欠陥＝closed（該当行なし）のとき select … into が v_unit／v_mode を NULL にし、確定済み伝票の due が NULL（cast_sales_aggregate の g.due > 0 で売上 0・demo 6 店 5,176 件で実測）→ 行があるときだけ上書き
  select s.round_unit, s.round_mode into v_unit2, v_mode2
    from public.checks c join public.stores s on s.id = c.store_id
   where c.id = p_check_id and c.status = 'open'
     and not exists (select 1 from public.payments p where p.check_id = c.id);   -- ★0282（32／145／149・案 A）: 入金が 1 回でもあった伝票は伝票の丸め（最初の入金の前に check_pay が店の今の値を固めた）＝店の丸めを後で変えても残額が動かない
  if found then v_unit := v_unit2; v_mode := v_mode2; end if;
  -- ★0210（起票140）: 税・サ込みの行（all_in＝初回料金のセット行）の合計 A。サ料・外税・店の丸めを掛けない＝下の「通常小計」から除く。A が 0 の伝票は今と同じ式（新しい分岐を通らない）
  select coalesce(sum(line_total), 0)::int into v_a
    from public.check_lines
   where check_id = p_check_id and pay_group = p_pay_group and kind <> 'discount' and all_in;
  if v_a > 0 and p_exclude_pay_fee then   -- ★0210（Agoora の決め）: 報酬の売上（cast_sales_aggregate＝手数料を除く版）に数えるかは店設定（既定＝数える）。数えない店は A を 0 として通常分だけ
    select coalesce((s.settings_json->>'first_visit_in_sales')::boolean, true) into v_fvs
      from public.checks c join public.stores s on s.id = c.store_id where c.id = p_check_id;
    if not coalesce(v_fvs, true) then v_a := 0; end if;
  end if;
  -- 通常小計（割引前・discount line を除外）
  select coalesce(sum(line_total), 0)::int into v_bx
    from public.check_lines
   where check_id = p_check_id and pay_group = p_pay_group and kind <> 'discount' and not all_in   -- ★0210: 税・サ込みの行は除く
     and (not p_exclude_pay_fee or fee_kind is distinct from 'pay_fee');   -- ★12 0152（裁定298-8）: 0148 ★10 の referral 除外を削除（kind 'referral' は CHECK から撤去）・★6 0173: 除外指定
  if not p_exclude_pay_fee then
    select coalesce(sum(line_total), 0)::int into v_pf
      from public.check_lines
     where check_id = p_check_id and pay_group = p_pay_group and fee_kind = 'pay_fee';   -- ★6 0173
  end if;
  -- ★12 0152（裁定298-9）: burden='customer' の紹介料は pay_group 'A' の小計（サ料・税の母数）に加算（burden='store' は乗らない）
  if p_pay_group = 'A' then
    select coalesce(sum(amount), 0)::int into v_ref
      from public.check_referrals
     where check_id = p_check_id and burden = 'customer';
    v_bx := v_bx + v_ref;
  end if;
  -- 割引合計（正の値で格納された discount line の合計）
  select coalesce(sum(line_total), 0)::int into v_disc
    from public.check_lines
   where check_id = p_check_id and pay_group = p_pay_group and kind = 'discount'
     and fee_kind is distinct from 'pay_discount_total';   -- ★0187: 「合計から」の割引は小計から引かない（下で最後に引く）
  select coalesce(sum(line_total), 0)::int into v_post
    from public.check_lines
   where check_id = p_check_id and pay_group = p_pay_group and kind = 'discount' and fee_kind = 'pay_discount_total';   -- ★0187
  v_net := greatest(0, v_bx - v_disc);   -- 過剰割引でも負にしない（0 clamp）
  v_aeff := greatest(0, v_a - greatest(0, v_disc - v_bx));   -- ★0210（相談役 11/25）: 割引は通常の分から引き、超えた分だけ税・サ込みの額から引く
  if v_net = 0 then return greatest(0, v_aeff - v_post); end if;     -- 旧 v_bx=0 と等価（discount 無しなら v_net=v_bx）・★0210: A が 0 なら greatest(0, 0 − v_post)＝0＝今と同じ
  -- ★mig0113: 外税（tax_excluded × taxable のみ）。内税/exempt は下の従来行＝1バイト不変。
  --   規則（設計書 v1 §3 細則）: 税率別に check_tax_round を1回ずつ（伝票×税率×1回＝T5）。
  --   discount は taxable_10 基底へ適用（clamp・8% への按分は F5）。サ料は taxable_10 基底（T6）。
  --   exempt/out_of_scope 行は税 0。TS 鏡像: receipt.ts / check-calc.ts（三面鏡・同時改修）。
  if v_pd = 'tax_excluded' and v_bts = 'taxable' then
    select coalesce(sum(line_total) filter (where tax_category = 'taxable_10'), 0)::int,
           coalesce(sum(line_total) filter (where tax_category = 'taxable_8'),  0)::int
      into v_bx10, v_bx8
      from public.check_lines
     where check_id = p_check_id and pay_group = p_pay_group and kind <> 'discount' and not all_in   -- ★0210: 税・サ込みの行は外税の母数にも入れない
       and (not p_exclude_pay_fee or fee_kind is distinct from 'pay_fee');   -- ★12 0152（裁定298-8）: 同上・★6 0173: 除外指定
    v_bx10 := v_bx10 + v_ref;                                              -- ★12 0152（裁定298-9）: taxable_10 の母数にも加算
    v_sv     := v_pre_amt + round(greatest(0, v_net - v_pf - v_pre_base) * v_rate / 100.0)::int;   -- サ料（★0182: 凍結額＋増分×現在率・service_pre が空なら従来と同式）
    v_base10 := greatest(0, v_bx10 - v_disc) + v_sv;
    v_tax    := public.check_tax_round(v_base10 * 10 / 100.0, v_trnd)
              + public.check_tax_round(v_bx8   *  8 / 100.0, v_trnd);
    if v_a > 0 then   -- ★0210（相談役 11/25）: 税・サ込みの額は丸めた通常分に足すだけ・「合計から」の割引はその後に引き、もう一度丸めない（1,500 が崩れない）
      if v_bx - v_pf <= 0 then return greatest(0, v_net + v_sv + v_tax + v_aeff - v_post); end if;   -- ★0210 版 2（相談役 11/25 の便 F【F5】の直し）: 通常分が手数料の行だけなら手数料に店の丸めを掛けない（例 1,000 円単位の店で 150 円の手数料→1,000 円にしない）
      return greatest(0, public.check_round_amount(v_net + v_sv + v_tax, v_unit, v_mode) + v_aeff - v_post);
    end if;
    return public.check_round_amount(greatest(0, public.check_round_amount(v_net + v_sv + v_tax, v_unit, v_mode) - v_post), v_unit, v_mode);   -- ★0187（事後承認 ②・Agoora 10/27）: 丸めた合計から「合計から」の割引を引き、店の丸め規則でもう一度丸める＝お支払額が丸め単位の倍数
  end if;
  if v_a > 0 then   -- ★0210: 同上（内税）
    if v_bx - v_pf <= 0 then return greatest(0, v_net + v_pre_amt + round(greatest(0, v_net - v_pf - v_pre_base) * v_rate / 100.0)::int + v_aeff - v_post); end if;   -- ★0210 版 2: 同上（通常分が手数料だけ＝丸めない）
    return greatest(0, public.check_round_amount(v_net + v_pre_amt + round(greatest(0, v_net - v_pf - v_pre_base) * v_rate / 100.0), v_unit, v_mode) + v_aeff - v_post);
  end if;
  return public.check_round_amount(greatest(0, public.check_round_amount(v_net + v_pre_amt + round(greatest(0, v_net - v_pf - v_pre_base) * v_rate / 100.0), v_unit, v_mode) - v_post), v_unit, v_mode);   -- ★0187: 同上（内税）   -- ★0182: 同上（内税）
end $function$;

commit;
