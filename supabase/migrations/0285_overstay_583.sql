-- 0285_overstay_583（束 E-2・裁定583 追記 2・3・594-c T-5・T-6＝案 X・T-8・T-9・T-10・E2-Q4＝A・起草＝当てない・合図は相談役）
--   翻訳元：check_close＝0247（本番 d1d099b3…・E-1 は触っていない）。
--   中身：1 check_overstay_add（新・F6＝居続けた分を先に払った同じ会計に足す）／2 check_overstay_settle（新・F7＝答え「帰りました」）／3 check_close（F8＝先払いの時刻を過ぎて答えの無い物は 'overstay unanswered'・時刻の前の確定は答えの印を付けて通す）。
--   数：0284 の後 549／137／158 → 関数 551（+2）・表 ±0・ポリシー ±0。旗：MIG_0285_APPLIED で画面 S2〜S6 を出す。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ 1 check_overstay_add（新・F6）═══
create or replace function public.check_overstay_add(p_check_id uuid, p_leave_id uuid, p_until timestamptz, p_n integer, p_idem_key uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
-- ★0285（束 E-2・追記 2・3・594-c T-6＝案 X・T-9・T-10）: 先払いの時刻を過ぎても居た分の延長を、先に払った同じ会計に足す（「請求 − 入金」が追加でもらう額）。
--   p_leave_id あり＝「記録して入金」の記録（mode share）：会計＝その記録の会計・人数 p_n ≦ その記録の人数・paid_until から p_until までのブロック。
--     「記録だけ」（mode record）の記録：帰る時刻（left_at）を p_until へ動かして反映（会計 A に入金があれば 'has payments'）＝行は反映が今の数え方で作る。
--   p_leave_id null＝卓の全員（checks.end_at）：会計 A に入金がある時だけ（入金の前は check_set_end_at で動かす＝'use end_at'）・人数 p_n＝足す時の今の人数（T-10）・end_at から p_until まで。
--   ブロック k の始まり（入店＋セット＋(k−1)×延長）が [先払いの所, p_until) の物を 1 行ずつ（額は反映と同じ選び方＝伝票の凍結値・人数単位でない延長は 1）。VIP 料金（延長）の伝票はその行も。
--   入金の柵は置かない（check_add_line と同じ＝先に払った会計にも足す）。冪等（行の idem_key＝md5('overstay:' 冪等キー ':' ブロック)・同じキーの再送は前の戻り）。監査。
declare
  v_chk record; v_org uuid; v_lv record; v_group text; v_from timestamptz; v_k int; v_bs timestamptz; v_fee int; v_pick jsonb; v_units int;
  v_sort int; v_added jsonb := '[]'::jsonb; v_sum int := 0; v_vx int; v_vx_from timestamptz; v_res jsonb; v_mode text; v_src uuid;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_overstay_add');
  select * into v_chk from public.checks where id = p_check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  if p_idem_key is null then raise exception 'bad idem key'; end if;
  select a.after_json into v_res from public.audit_logs a where a.org_id = v_org and a.action = 'check_overstay_add' and a.target = 'checks:' || p_check_id::text and a.after_json->>'idem_key' = p_idem_key::text limit 1;
  if v_res is not null then return v_res->'result'; end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if p_leave_id is not null then
    select * into v_lv from public.check_leaves lv where lv.id = p_leave_id and lv.check_id = p_check_id for update;
    if v_lv.id is null then raise exception 'not found'; end if;
    if p_until is null or p_until <= v_lv.paid_until or p_until > v_chk.started_at + interval '24 hours' then raise exception 'bad until'; end if;
    if v_lv.mode = 'record' then
      if public.check_group_paid(p_check_id, 'A') then raise exception 'has payments'; end if;
      update public.check_leaves set left_at = p_until, paid_until = p_until, settled_at = null where id = v_lv.id;
      if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
      perform public.check_recalc(p_check_id);
      v_res := jsonb_build_object('leave_id', v_lv.id, 'mode', 'record', 'until', p_until, 'group', 'A', 'due', public.check_group_due(p_check_id, 'A'),
                                  'paid', (select coalesce(sum(p.amount), 0)::int from public.payments p where p.check_id = p_check_id and p.pay_group = 'A'));
      perform public.audit_log_write('check_overstay_add', 'checks:' || p_check_id::text, jsonb_build_object('left_at', v_lv.left_at), jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
      return v_res;
    end if;
    if p_n is null or p_n < 1 or p_n > v_lv.n then raise exception 'bad people'; end if;
    v_group := v_lv.pay_group; v_from := v_lv.paid_until;
  else
    if v_chk.end_at is null then raise exception 'no end_at'; end if;
    if not public.check_group_paid(p_check_id, 'A') then raise exception 'use end_at'; end if;
    if p_until is null or p_until <= v_chk.end_at or p_until > v_chk.started_at + interval '24 hours' then raise exception 'bad until'; end if;
    if p_n is null or p_n < 1 or p_n > 50 then raise exception 'bad people'; end if;
    v_group := 'A'; v_from := v_chk.end_at;
  end if;
  if coalesce(v_chk.time_end, 'extend') <> 'extend' then raise exception 'no extension'; end if;
  v_units := case when coalesce(v_chk.ext_unit, v_chk.time_per) = 'person' then p_n else 1 end;
  v_vx := (v_chk.vip_ext_snap->>'amount')::int; v_vx_from := nullif(v_chk.vip_ext_snap->>'from', '')::timestamptz;
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = p_check_id;
  for v_k in 1..200 loop
    v_bs := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
    exit when v_bs >= p_until;
    continue when v_bs < v_from;
    v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_bs) b), v_chk.ext_rule_id, v_chk.ext_min);
    v_fee := coalesce((v_pick->>'amount')::int, v_chk.ext_fee);
    if v_chk.ext_rule_ver = 2 and coalesce(v_chk.ext_rule_manual, false) then v_fee := v_chk.ext_fee; end if;
    if v_mode <> 'auto' then v_fee := v_chk.ext_fee; end if;
    continue when v_fee <= 0;
    v_src := null;
    if v_group <> 'A' then
      select l.id into v_src from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension' and l.block_no = v_k;   -- 会計 A のそのブロックの行（あれば写す元の行として結ぶ）
    end if;
    v_sort := v_sort + 1;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, idem_key, leave_src_line_id)
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', v_group, '延長料金(' || v_chk.ext_min || '分) #' || v_k || '（追加の分 ' || p_n || '名）', v_fee, v_units, v_fee * v_units,
            null, v_sort, false, 'extension', md5('overstay:' || p_idem_key::text || ':' || v_k::text)::uuid, v_src);
    v_added := v_added || jsonb_build_object('block', v_k, 'fee_kind', 'extension', 'qty', v_units, 'total', v_fee * v_units); v_sum := v_sum + v_fee * v_units;
    if v_mode = 'auto' and coalesce(v_vx, 0) > 0 and (v_vx_from is null or v_bs + make_interval(mins => v_chk.ext_min) > v_vx_from) then
      v_sort := v_sort + 1;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, idem_key)
      values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', v_group, 'VIP 料金（延長） #' || v_k || '（追加の分 ' || p_n || '名）', v_vx,
              case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end, v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end,
              null, v_sort, false, 'vip_charge', md5('overstay_vip:' || p_idem_key::text || ':' || v_k::text)::uuid);
      v_added := v_added || jsonb_build_object('block', v_k, 'fee_kind', 'vip_charge', 'total', v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end);
      v_sum := v_sum + v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end;
    end if;
  end loop;
  if p_leave_id is not null then
    update public.check_leaves set paid_until = p_until, settled_at = case when p_until <= now() then now() end where id = p_leave_id;   -- 今までの分を足した＝その時刻で帰った答えも兼ねる・先の時刻までなら先払い（時刻を過ぎたらまた答える）
  else
    update public.checks set end_at = p_until, end_settled_at = case when p_until <= now() then now() end where id = p_check_id;
  end if;
  perform public.check_recalc(p_check_id);
  v_res := jsonb_build_object('leave_id', p_leave_id, 'group', v_group, 'from', v_from, 'until', p_until, 'n', p_n, 'added_lines', v_added, 'added_subtotal', v_sum,
                              'due', public.check_group_due(p_check_id, v_group),
                              'paid', (select coalesce(sum(p.amount), 0)::int from public.payments p where p.check_id = p_check_id and p.pay_group = v_group));
  v_res := v_res || jsonb_build_object('rest', (v_res->>'due')::int - (v_res->>'paid')::int);
  perform public.audit_log_write('check_overstay_add', 'checks:' || p_check_id::text,
    jsonb_build_object('from', v_from), jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;

revoke execute on function public.check_overstay_add(uuid, uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.check_overstay_add(uuid, uuid, timestamptz, integer, uuid) to authenticated;

-- ═══ 2 check_overstay_settle（新・F7）═══
create or replace function public.check_overstay_settle(p_check_id uuid, p_leave_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
-- ★0285（束 E-2・追記 2・3・T-5・T-8）: 先払いの時刻を過ぎた後の答え「時刻どおりに帰った（か、早く帰った）」を残す。額は動かさない（早く帰っても返さない＝T-8）。
--   p_leave_id あり＝その記録（check_leaves.settled_at・settled_by）／null＝卓の全員（checks.end_settled_at）。もう答えた物は前の値のまま（冪等）。役の柵は check_set_people と同じ。監査。
declare
  v_chk record; v_org uuid; v_lv record; v_actor uuid; v_res jsonb;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_overstay_settle');
  select * into v_chk from public.checks where id = p_check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select coalesce(public.auth_kiosk_operator(), (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active)) into v_actor;
  if p_leave_id is not null then
    select * into v_lv from public.check_leaves lv where lv.id = p_leave_id and lv.check_id = p_check_id for update;
    if v_lv.id is null then raise exception 'not found'; end if;
    if v_lv.settled_at is null then update public.check_leaves set settled_at = now(), settled_by = v_actor where id = p_leave_id; end if;
    v_res := jsonb_build_object('leave_id', p_leave_id, 'settled_at', coalesce(v_lv.settled_at, now()), 'paid_until', v_lv.paid_until);
  else
    if v_chk.end_at is null then raise exception 'no end_at'; end if;
    if v_chk.end_settled_at is null then update public.checks set end_settled_at = now() where id = p_check_id; end if;
    v_res := jsonb_build_object('leave_id', null, 'settled_at', coalesce(v_chk.end_settled_at, now()), 'end_at', v_chk.end_at);
  end if;
  perform public.audit_log_write('check_overstay_settle', 'checks:' || p_check_id::text, null, v_res, v_chk.store_id);
  return v_res;
end
$function$;

revoke execute on function public.check_overstay_settle(uuid, uuid) from public, anon;
grant execute on function public.check_overstay_settle(uuid, uuid) to authenticated;

-- ═══ 3 check_close（0247 の本文の上・F8）═══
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

commit;
