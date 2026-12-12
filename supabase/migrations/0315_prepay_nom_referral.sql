-- 0315_prepay_nom_referral（番号 0315＝相談役 12/12 23:40 の決め・門 10 の 1-a・起草＝当てない・相談役の合図の後に当てる）
--   中身：先払い（途中で帰る方の入金・payments.leave_id あり）を「入金あり」に数えない形を、指名と紹介の 2 関数に広げる（案 Y・0307 の check_group_paid と同じ見方）。
--     check_set_nominations：v_paycnt に and leave_id is null を足す（1 行）＝先払いの後も指名の種別を替えると指名料・同伴料の自動の行が付く。ふつうの入金はどの会計でも今までどおり 'has payments'。
--     check_referral_remove：v_paycnt に and leave_id is null を足す（1 行）。check_referral_set は本番に入金の柵が無い（12/12 に pg_proc を読んだ）＝触らない。
--     check_set_started_at は止めたまま（先払いも数えて 'has payments'）＝触らない。表・ほかの関数・cron・grant の形は変えない（数は 576／143 のまま）。
--     請求が先払いの和より下がる時は今までどおり check_recalc が 'below prepaid' で断る（0307）。
--   翻訳元：本番の pg_get_functiondef（12/12 に読んだ・docs/tmp/plan_1203/G10_1212/live_before/）。生成器 docs/tmp/plan_1203/G10_1212/gen_0315.cjs。
--     check_set_nominations 本文の md5 8aa9412488dc38ecf81fb8856a5a48f3 → feebf8c5aa7c0387ff00316bd6e485a3
--     check_referral_remove 本文の md5 a457e960a48e2ae12c61b509cf03e446 → 5ee92762e711c3f472287c182bd26130
--   検証クエリ（当てた後・取引の文なし）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('check_set_nominations','check_referral_remove') order by 1;  -- 5ee92762e711c3f472287c182bd26130／feebf8c5aa7c0387ff00316bd6e485a3
--     select has_function_privilege('anon', 'public.check_set_nominations(uuid, jsonb)', 'execute') a1, has_function_privilege('authenticated', 'public.check_set_nominations(uuid, jsonb)', 'execute') a2, has_function_privilege('anon', 'public.check_referral_remove(uuid)', 'execute') a3, has_function_privilege('authenticated', 'public.check_referral_remove(uuid)', 'execute') a4;  -- false／true／false／true
--     select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) as fn, (select count(*) from pg_tables where schemaname = 'public') as tbl;  -- 576／143（0313・0314 を先に当てていれば その数のまま）
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.check_set_nominations(p_check_id uuid, p_nominations jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_after jsonb;
  v_elem jsonb; v_cast record; v_w numeric; v_pos int := 0; v_cast_id uuid;
  v_org uuid;  -- ★0057(2)
  v_kind text; v_dohan boolean; v_auto boolean; v_summary text;  -- ★0119 裁定100
  -- ★0124 裁定111
  v_prev jsonb; v_old jsonb; v_old_kind text; v_old_dohan boolean;
  v_old_prev text; v_old_chg timestamptz;  -- ★0169（裁定341）: 場内→本指名の切替記録（旧行から引継ぎ）
  v_ended boolean; v_ended_at timestamptz;
  v_active_cnt int := 0; v_sumw_active numeric := 0;
  v_paycnt int; v_dohan_fee int; v_seat_kind text;
  v_fee_kind text; v_name text; v_price int; r_fee record;
  v_sort int; v_lid uuid; v_dcnt int; v_oldqty int; v_qty int;
  v_line_changed boolean := false; v_derived jsonb := '[]'::jsonb;
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_set_nominations');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_nominations is null or jsonb_typeof(p_nominations) <> 'array' then raise exception 'bad nominations'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;

  v_before := jsonb_build_object('nom_type', v_chk.nom_type, 'nominations',
    (select coalesce(jsonb_agg(jsonb_build_object('cast_id', cast_id, 'weight', ratio_weight, 'nom_kind', nom_kind, 'is_dohan', is_dohan, 'ended_at', ended_at, 'prev_kind', prev_kind, 'kind_changed_at', kind_changed_at) order by position), '[]'::jsonb)
       from public.check_nominations where check_id = p_check_id));

  -- ★0124 判断A'/C: 旧名簿を cast 別に退避(キー欠落=既存値保持・ended_at 引継ぎ・遷移検知の基準)
  select coalesce(jsonb_object_agg(cast_id::text, jsonb_build_object(
           'nom_kind', nom_kind, 'is_dohan', is_dohan, 'ended_at', ended_at, 'prev_kind', prev_kind, 'kind_changed_at', kind_changed_at,
           'created_at', created_at)), '{}'::jsonb)  -- ★0169: 旧行の切替記録も退避・★5 0175（便 S 起票）: 着席の時刻（created_at）も退避
    into v_prev
    from public.check_nominations where check_id = p_check_id;

  select count(*) into v_paycnt from public.payments where check_id = p_check_id and leave_id is null;   -- ★0315（門 10・案 Y）: 途中で帰る方の先払い（leave_id あり）は数えない＝0307 の check_group_paid と同じ見方（会計は絞らない＝ふつうの入金はどの会計でも止める）  -- ★0124: 派生時のみの保守側ガード用
  select st.dohan_auto_hon, st.dohan_fee into v_auto, v_dohan_fee
    from public.stores st where st.id = v_chk.store_id;  -- ★0119/★0124
  select s.kind into v_seat_kind from public.seats s where s.id = v_chk.seat_id;  -- ★0124 判断C: check_shimei_add と同型の席種解決

  delete from public.check_nominations where check_id = p_check_id;
  for v_elem in select * from jsonb_array_elements(p_nominations)
  loop
    if jsonb_typeof(v_elem) <> 'object' then raise exception 'bad nominations'; end if;
    if jsonb_typeof(v_elem -> 'weight') is distinct from 'number' then raise exception 'bad weight'; end if;
    v_w := (v_elem ->> 'weight')::numeric;
    if v_w < 0 or v_w <> trunc(v_w) then raise exception 'bad weight'; end if;  -- ★0123 裁定110: 0 を許可(小数は拒否)

    v_cast_id := (v_elem ->> 'cast_id')::uuid;
    select * into v_cast from public.casts where id = v_cast_id;
    if v_cast.id is null or v_cast.org_id <> v_org
       or v_cast.store_id <> v_chk.store_id or not v_cast.is_active then
      raise exception 'bad cast';
    end if;
    if exists (select 1 from public.check_nominations where check_id = p_check_id and cast_id = v_cast_id) then
      raise exception 'dup cast';  -- 名簿は 1伝票×1キャスト 1行(種別・同伴・ended は行の属性)
    end if;

    v_old := v_prev -> v_cast_id::text;  -- null=新規 cast
    v_old_kind  := coalesce(v_old ->> 'nom_kind', 'free');
    v_old_dohan := coalesce((v_old ->> 'is_dohan')::boolean, false);
    v_old_prev := v_old ->> 'prev_kind'; v_old_chg := (v_old ->> 'kind_changed_at')::timestamptz;  -- ★0169

    -- ★0124 判断A'/C: キー欠落=既存値保持(新規 cast は free/false)。kiosk の free 落ち既存バグ是正
    if v_elem ? 'nom_kind' then
      v_kind := v_elem ->> 'nom_kind';
      if v_kind is null or v_kind not in ('hon','jonai','free') then raise exception 'bad nom_kind'; end if;
    else
      v_kind := v_old_kind;
    end if;
    if v_elem ? 'is_dohan' then
      if jsonb_typeof(v_elem -> 'is_dohan') <> 'boolean' then raise exception 'bad is_dohan'; end if;
      v_dohan := (v_elem ->> 'is_dohan')::boolean;
    else
      v_dohan := v_old_dohan;
    end if;
    if coalesce(v_auto, false) and v_dohan and v_kind = 'free' then v_kind := 'hon'; end if; -- 同伴時の本指名自動付与(jonai 明示は昇格しない)

    -- ★0124 判断A': ended キー欠落=既存値保持・true=旧値引継ぎ(なければ now())・false=解除
    if v_elem ? 'ended' then
      if jsonb_typeof(v_elem -> 'ended') <> 'boolean' then raise exception 'bad ended'; end if;
      v_ended := (v_elem ->> 'ended')::boolean;
      if v_ended then
        v_ended_at := coalesce((v_old ->> 'ended_at')::timestamptz, now());
      else
        v_ended_at := null;
      end if;
    else
      v_ended_at := (v_old ->> 'ended_at')::timestamptz;
    end if;
    if v_ended_at is null then
      v_active_cnt := v_active_cnt + 1;
      v_sumw_active := v_sumw_active + v_w;
    end if;

    -- ★0121 裁定107: 種別と weight(金額按分)は独立(裁定105)
    insert into public.check_nominations (org_id, store_id, check_id, cast_id, ratio_weight, position, nom_kind, is_dohan, ended_at, prev_kind, kind_changed_at, created_at)  -- ★0169・★5 0175: +created_at
    values (v_chk.org_id, v_chk.store_id, p_check_id, v_cast_id, v_w::int, v_pos, v_kind, v_dohan, v_ended_at,
            case when v_old_kind = 'jonai' and v_kind = 'hon' then 'jonai' else v_old_prev end,   -- ★0169（裁定341）: 場内→本指名の切替＝旧区分と時刻を記録（他の遷移は引継ぎ）
            case when v_old_kind = 'jonai' and v_kind = 'hon' then now() else v_old_chg end,
            coalesce((v_old ->> 'created_at')::timestamptz, now()));   -- ★5 0175（便 S 起票）: 全置換でも着席ログの時刻＝旧行の created_at を引き継ぐ（新規 cast は now()）
    v_pos := v_pos + 1;

    -- ★0124 判断C: 種別の遷移ベース派生(reconcile なし=明細側で取消した行は復活しない=裁定111-4)
    if v_kind is distinct from v_old_kind then
      if v_old_kind in ('hon','jonai') then
        if v_paycnt > 0 then raise exception 'has payments'; end if;
        delete from public.check_lines
         where check_id = p_check_id and cast_id = v_cast_id
           and fee_kind = case v_old_kind when 'hon' then 'hon_shimei' else 'jonai_shimei' end;
        if found then
          v_line_changed := true;
          v_derived := v_derived || jsonb_build_object('op', 'remove', 'cast_id', v_cast_id,
            'fee_kind', case v_old_kind when 'hon' then 'hon_shimei' else 'jonai_shimei' end);
        end if;
      end if;
      if v_kind in ('hon','jonai') then
        v_fee_kind := case v_kind when 'hon' then 'hon_shimei' else 'jonai_shimei' end;
        if not exists (select 1 from public.check_lines
                        where check_id = p_check_id and cast_id = v_cast_id and fee_kind = v_fee_kind) then  -- 既存あれば追加しない(裁定111-1)
          if v_paycnt > 0 then raise exception 'has payments'; end if;
          -- 価格解決=check_shimei_add と同一(live・started_at 凍結軸・現在席・rank)
          select * into r_fee from public.pricing_resolve_core(
            v_chk.store_id, v_chk.started_at, v_fee_kind, v_seat_kind, v_cast.rank_id);
          if r_fee.amount is not null then
            v_price := r_fee.amount;
          else
            select case when v_kind = 'hon' then st.hon_fee else st.jonai_fee end
              into v_price from public.stores st where st.id = v_chk.store_id;
          end if;
          v_name := case v_kind when 'hon' then '本指名料' else '場内指名料' end;
          select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, fee_kind, cast_id)
          values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  v_name, v_price, 1, v_price, null, v_sort, v_fee_kind, v_cast_id)
          returning id into v_lid;
          v_line_changed := true;
          v_derived := v_derived || jsonb_build_object('op', 'add', 'cast_id', v_cast_id,
            'fee_kind', v_fee_kind, 'line_id', v_lid);
        end if;
      end if;
    end if;

    -- ★0124 判断C/H: 同伴の遷移ベース派生(裁定111-2)。dohan_count=行内人数ステッパー(既定1)
    v_qty := null;
    if v_elem ? 'dohan_count' then
      if jsonb_typeof(v_elem -> 'dohan_count') <> 'number' then raise exception 'bad count'; end if;
      if (v_elem ->> 'dohan_count')::numeric <> trunc((v_elem ->> 'dohan_count')::numeric)
         or (v_elem ->> 'dohan_count')::numeric <= 0 then raise exception 'bad count'; end if;
      v_qty := (v_elem ->> 'dohan_count')::numeric::int;
    end if;
    if v_dohan and not v_old_dohan then
      if not exists (select 1 from public.check_lines
                      where check_id = p_check_id and cast_id = v_cast_id and fee_kind = 'dohan') then
        if v_paycnt > 0 then raise exception 'has payments'; end if;
        v_price := coalesce(v_chk.dohan_fee, v_dohan_fee);  -- check_dohan_add と同一(snap 優先)
        select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, fee_kind, cast_id)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
                '同伴料', v_price, coalesce(v_qty, 1), v_price * coalesce(v_qty, 1), null, v_sort, 'dohan', v_cast_id)
        returning id into v_lid;
        v_line_changed := true;
        v_derived := v_derived || jsonb_build_object('op', 'add', 'cast_id', v_cast_id,
          'fee_kind', 'dohan', 'line_id', v_lid, 'qty', coalesce(v_qty, 1));
      end if;
    elsif (not v_dohan) and v_old_dohan then
      if v_paycnt > 0 then raise exception 'has payments'; end if;
      delete from public.check_lines
       where check_id = p_check_id and cast_id = v_cast_id and fee_kind = 'dohan';
      if found then
        v_line_changed := true;
        v_derived := v_derived || jsonb_build_object('op', 'remove', 'cast_id', v_cast_id, 'fee_kind', 'dohan');
      end if;
    elsif v_dohan and v_old_dohan and v_qty is not null then
      select count(*) into v_dcnt from public.check_lines
       where check_id = p_check_id and cast_id = v_cast_id and fee_kind = 'dohan';
      if v_dcnt = 1 then  -- ★判断H: ちょうど1本のときのみ qty 同期(取消済み・複数行は no-op)
        select id, qty into v_lid, v_oldqty from public.check_lines
         where check_id = p_check_id and cast_id = v_cast_id and fee_kind = 'dohan';
        if v_oldqty <> v_qty then
          if v_paycnt > 0 then raise exception 'has payments'; end if;
          update public.check_lines set qty = v_qty, line_total = unit_price_snapshot * v_qty where id = v_lid;
          v_line_changed := true;
          v_derived := v_derived || jsonb_build_object('op', 'qty', 'cast_id', v_cast_id,
            'fee_kind', 'dohan', 'line_id', v_lid, 'qty', v_qty);
        end if;
      end if;
    end if;
  end loop;

  -- ★0124 判断B: active(ended 除く)行が有るのに按分合計 0 は拒否(裁定110 の趣旨を active に対して維持)。全員 ended=許可(按分なし)
  if v_active_cnt > 0 and v_sumw_active = 0 then raise exception 'bad weight'; end if;

  if v_line_changed then perform public.check_recalc(p_check_id); end if;  -- ★0124: 派生で明細が動いたときのみ

  v_summary := public.nom_type_summary(p_check_id);  -- ★0119: checks.nom_type は派生サマリ(正本は名簿行)
  update public.checks set nom_type = v_summary where id = p_check_id;

  v_after := jsonb_build_object('nom_type', v_summary, 'nominations', p_nominations, 'derived', v_derived,
    'kind_switch', (select coalesce(jsonb_agg(jsonb_build_object('cast_id', cast_id, 'prev_kind', prev_kind, 'kind_changed_at', kind_changed_at) order by position), '[]'::jsonb)
                      from public.check_nominations where check_id = p_check_id and kind_changed_at is not null));  -- ★0169: 監査 after に切替記録（場内→本指名）
  perform public.audit_log_write('check_set_nominations', 'checks:' || p_check_id::text,
    v_before, v_after, v_chk.store_id);
end $function$;
revoke execute on function public.check_set_nominations(uuid, jsonb) from public, anon;
grant execute on function public.check_set_nominations(uuid, jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.check_referral_remove(p_check_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_row record; v_chk record; v_paycnt int;   -- ★7 v_line→v_row
  v_org uuid;  -- ★0057(2)
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_referral_remove');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_row from public.check_referrals where check_id = p_check_id;                                    -- ★7 行＝伝票の紹介（1 伝票 1 紹介）
  if v_row.id is null or v_row.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_row.check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id()
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（誤入力訂正は remove_line＝確定① の代替経路）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select count(*) into v_paycnt from public.payments where check_id = v_chk.id and leave_id is null;   -- ★0315（門 10・案 Y）: 先払い（leave_id あり）は数えない（check_set_nominations と同じ）
  if v_paycnt > 0 then raise exception 'has payments'; end if;
  if v_row.frozen_at is not null then raise exception 'frozen'; end if;   -- ★7: 会計確定後は外せない
  delete from public.check_referrals where id = v_row.id;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_referral_remove', 'check_referrals:' || v_row.id::text,
    to_jsonb(v_row), null, v_chk.store_id);
end $function$;
revoke execute on function public.check_referral_remove(uuid) from public, anon;
grant execute on function public.check_referral_remove(uuid) to authenticated;

commit;
