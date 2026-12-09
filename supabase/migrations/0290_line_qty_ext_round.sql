-- 0290_line_qty_ext_round（束 E-3 版 2・12/8 夜の載せ直しの担当・起草＝当てない・合図は相談役）
--   起きた事（docs/tmp/plan_1203/E3/v1_1208/ADD_before_E3_1208.md）：check_line_set_qty（0283・0286）は、新しい版の伝票（ext_rule_ver=2）で延長の回に結ばれた行も人数を直せる。
--     check_remove_line は 'use ext cancel' で断る＝行の人数を直しても回の記録（check_extensions）には何も残らない。
--   決め：案 2（回の記録も一緒に直す）を推奨の側で下書き＝回の revision を 1 つ上げ、監査の前後に回の行を入れる。訳＝自動の店は取り消した回を反映が入れ直さない（0280）＝案 1（断って取消へ送る）だと人数の打ち間違いを直す道が「回ごと消す」だけになる。
--     回の単価・割合（fee_pct・back_pct）・延長指名料の行は人数に依らない（ext_nom_attach は 1 回 1 本）＝動かさない。柵（入金・open・1〜50・人数単位の行だけ）は今のまま。返りの形も今のまま。
--   翻訳元：本番の今の check_line_set_qty（0286・md5 01ae4283…＝docs/tmp/plan_1203/E3/v2_1208/live/fn/check_line_set_qty.sql）。
--   数：関数 551・表 137・ポリシー 158 のまま（CREATE OR REPLACE 1 本・ACL は今のまま・増える名前は無い）。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ check_line_set_qty（0286 の後の本文の上・新しい版の伝票の延長の回に結ばれた行は回の revision と監査）═══
CREATE OR REPLACE FUNCTION public.check_line_set_qty(p_line_id uuid, p_qty integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0290（束 E-3 版 2・相談役 12/8 夜「束 E-3 の前に入れる物」＝案 2）: 新しい版の伝票（ext_rule_ver=2）で延長の回に結ばれた行（回の延長料金の行・VIP 料金（延長）の行・その行から途中でお帰りの方の会計へ写した行）の人数を直した時は、
--   回の記録（check_extensions）の revision を 1 つ上げ、監査の前後に回の行を入れる（回の単価・割合・延長指名料の行は人数に依らない＝動かさない）。前の版の伝票と、回に結ばれていない行は今のまま（返りも今のまま）。
-- ★0286: 対象に人数単位の VIP の行（入店の VIP チャージ・VIP 料金（延長））を足した。
-- ★0283（束 E-2・12/8 の人数の決め）: セットの行と延長の行の「人数を直す」＝その行だけ（ほかの行と伝票の人数は動かさない）。
--   対象：fee_kind が set（セット・合流セット）か extension（延長）の行で、伝票の単位が人数単位（セット＝set_unit・延長＝ext_unit）の物。ほかは 'bad line'。
--   断り：行の会計に入金がある＝'group paid'（会計ごと・0281 と同じ）／open でない＝'not open'／1〜50 名の外＝'bad qty'。
--   自動の行（time_auto）：セットの行は伝票のセットを凍結（set_frozen＝反映が引き直さない）・延長の行は反映がもう付いた行の人数を動かさない（0283 の反映）＝直した人数が残る。監査に前後。
declare
  v_line record; v_chk record; v_org uuid; v_before jsonb; v_unit text;
  v_ext_id uuid; v_ext_before jsonb;   -- ★0290: 結ばれた延長の回（新しい版の伝票だけ）
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_line_set_qty');
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) then raise exception 'group paid'; end if;
  v_unit := case when v_line.fee_kind = 'set' then coalesce(v_chk.set_unit, v_chk.time_per)
                 when v_line.fee_kind = 'extension' then coalesce(v_chk.ext_unit, v_chk.time_per)
                 -- ★0286（束 E-2 の続き）: 人数単位の VIP の行も（入店の VIP チャージ＝自動の行・vip_charge_unit／VIP 料金（延長）＝手の行・vip_ext_snap の unit）。
                 --   反映はどちらの行の人数も戻さない（入店の VIP チャージは反映が触らない＝裁定7・VIP 料金（延長）はもう付いた行を動かさない＝0283）＝試走で確かめた。
                 when v_line.fee_kind = 'vip_charge' and coalesce(v_line.time_auto, false) then v_chk.vip_charge_unit
                 when v_line.fee_kind = 'vip_charge' then v_chk.vip_ext_snap->>'unit' end;
  if v_unit is distinct from 'person' then raise exception 'bad line'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 50 then raise exception 'bad qty'; end if;
  if p_qty = v_line.qty then return jsonb_build_object('line_id', p_line_id, 'qty', p_qty, 'changed', false); end if;
  v_before := to_jsonb(v_line);
  -- ★0290（案 2）: 新しい版の伝票で、この行（か、この行の写す元の行）が active の延長の回に結ばれていれば、その回をつかむ（取消の済んだ回の行は取消の時に消えている）
  if coalesce(v_chk.ext_rule_ver, 1) = 2 then
    select e.id, to_jsonb(e) into v_ext_id, v_ext_before from public.check_extensions e
     where e.check_id = v_chk.id and e.status = 'active'
       and (e.line_id = p_line_id or e.vip_line_id = p_line_id
            or (v_line.leave_src_line_id is not null and (e.line_id = v_line.leave_src_line_id or e.vip_line_id = v_line.leave_src_line_id)))
     order by e.mode, e.seq limit 1 for update;
  end if;
  update public.check_lines set qty = p_qty, line_total = unit_price_snapshot * p_qty where id = p_line_id;
  if v_ext_id is not null then
    update public.check_extensions set revision = revision + 1 where id = v_ext_id;   -- ★0290: 訂正（check_ext_correct）と同じく版を 1 つ上げる＝回の履歴に人数の直しが残る
  end if;
  if v_line.fee_kind = 'set' and coalesce(v_line.time_auto, false) then
    update public.checks set set_frozen = true where id = v_chk.id;
  end if;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_line_set_qty', 'check_lines:' || p_line_id::text,
    case when v_ext_id is null then v_before else v_before || jsonb_build_object('extension', v_ext_before) end,   -- ★0290: 回に結ばれた行は回の前後も（結ばれていない行は今と同じ形）
    (select to_jsonb(l) from public.check_lines l where l.id = p_line_id)
      || case when v_ext_id is null then '{}'::jsonb else jsonb_build_object('extension', (select to_jsonb(e) from public.check_extensions e where e.id = v_ext_id)) end, v_chk.store_id);
  return jsonb_build_object('line_id', p_line_id, 'qty', p_qty, 'qty_before', v_line.qty, 'changed', true);
end
$function$;

commit;
