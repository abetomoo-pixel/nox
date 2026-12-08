-- 0280_ext_nom_fix_567（延長指名の作り替え ③切替・訂正・取消＝裁定525-5・525-9・568-9・起草だけ＝当てない・番号は0280＝② 0279 の後）
--   ★①②③は同じ便で続けて当てる（② だけを先に当てる形は採らない＝相談役 12/2 17:36）。② の check_extension_add・check_time_charge_apply は「手で選んだ印」と「回の単価の凍結」を持った最後の形（③ では作り直さない）。
--   生成：docs/tmp/night_1202/c8_ext_nom/gen/gen_mig3.cjs。翻訳元（本番の今）：check_set_ext_rule・check_remove_line＝0231_kiosk_cast_stage.sql（md5 b5b9506e…／56aaa0e4…）・
--     check_move_seat＝0259_vip_ext_332_fn_after154.sql（5cfe81be…）＝12/02 17:31 の本番と同じ（live_now.out.txt）。
--   中身：A check_ext_cancel（新しい）・B check_ext_correct（新しい）・C check_set_ext_rule（新しい版の伝票は次の延長から＝付いた行に触らない・手で選んだ印を書く・自動の店で延長に入った後は長さの違うパターンへ切り替えない）・
--     D check_remove_line（新しい版の伝票の延長に結ばれた行は 'use ext cancel'）・E check_move_seat（新しい版の伝票は、席の移動で直した延長の行に回の記録の単価を合わせる・移した時の VIP 料金（延長）を回に結ぶ）。
--   柵（A・B）：null の柵・org・課金・打刻・締めた日（assert_day_open＋旗 reopen_flow に依らない日報の締め＝裁定568-9 ウ）・役（check_extension_add と同じ腕）・段階 2・open・入金なし・新しい版の伝票だけ（前の版＝'old rule check'）。
--   数：関数 541 → 543（+2＝check_ext_cancel・check_ext_correct）・表とポリシーは ±0。単一トランザクション。
--   事前確認：pre.sql（NG で始まる行が無ければ当ててよい）。検証クエリ：ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・番号の行の ok が全部 true）。

begin;
set local lock_timeout = '10s';

-- ═══ 柵：②（0279）が先に当たっている事 ═══
select (select '② 0279 ext_nom_bill_567 が無い（ext_nom_attach）＝② を先に当てる' where to_regprocedure('public.ext_nom_attach(uuid, uuid, text, integer)') is null)::int as bill_guard;

-- ═══ A 延長の取消（新しい・公開） ═══
CREATE OR REPLACE FUNCTION public.check_ext_cancel(p_ext_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0280（裁定525-9・568-9 イ＝案 1・ウ）: 誤って付けた延長の回を、その回の延長料金・VIP 料金（延長）・延長指名料の行とまとめて取り消す（回の記録は status='cancelled' で残す＝回数とバックの支給対象から外れる）。
--   自動の店は区切りを動かさない（次の回の始まりは元のまま・check_time_charge_apply が取り消した回を入れ直さない＝② の continue）。新しい版の伝票（ext_rule_ver=2）・open・入金なし・締めていない日だけ。
declare
  v_ext record; v_chk record; v_org uuid; v_before jsonb; v_lines jsonb;
begin
  select * into v_ext from public.check_extensions where id = p_ext_id;
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_ext_cancel');
  select * into v_chk from public.checks where id = v_ext.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  -- 裁定568-9 ウ「締めていない日だけ」: assert_day_open は旗 reopen_flow が off の店（と、flag_enabled が auth_org_id を読む＝店の端末の腕）では断らない＝新しい 2 本は旗に依らず締めた日（解除中でない日報がある日）を断る
  if exists (select 1 from public.daily_reports d where d.store_id = v_chk.store_id and d.biz_date = public.biz_date_of(v_chk.store_id, v_chk.started_at)
             and not (d.reopened_at is not null and d.reclosed_at is null)) then
    raise exception 'day closed';
  end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- 裁定516-2・522: 段階 2（会計まで）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;   -- 追補 2 の 3-4＝会計済みは「伝票取消 → 入れ直し」の道だけ
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0280（案ウ・9 (c) の読み替え）: 延長の行は全部会計 A＝A の入金だけで断る（B〜F の入金＝途中で帰るお客様の分は止めない）
  if coalesce(v_chk.ext_rule_ver, 1) <> 2 then raise exception 'old rule check'; end if;   -- 裁定525-4・568-9 ア＝前の版の伝票は今の動き（訂正と取消は無い）
  if v_ext.id is null or v_ext.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_ext.status <> 'active' then raise exception 'already cancelled'; end if;
  if p_reason is not null and length(btrim(p_reason)) > 200 then raise exception 'bad reason'; end if;
  v_before := to_jsonb(v_ext);
  select coalesce(jsonb_agg(to_jsonb(l) order by l.sort_order), '[]'::jsonb) into v_lines from public.check_lines l
   where l.check_id = v_chk.id and (l.id in (v_ext.line_id, v_ext.vip_line_id) or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id));
  delete from public.check_lines l
   where l.check_id = v_chk.id and (l.id in (v_ext.line_id, v_ext.vip_line_id) or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id));
  update public.check_extensions set status = 'cancelled', cancelled_at = now(), line_id = null, vip_line_id = null where id = p_ext_id;
  update public.check_ext_nominations set line_id = null, back_eligible = false where extension_id = p_ext_id;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_ext_cancel', 'check_extensions:' || p_ext_id::text,
    v_before || jsonb_build_object('lines', v_lines, 'nominations', (select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) from public.check_ext_nominations n where n.extension_id = p_ext_id)),
    (select to_jsonb(e) || jsonb_build_object('reason', nullif(btrim(p_reason), '')) from public.check_extensions e where e.id = p_ext_id), v_chk.store_id);
end $function$;
revoke execute on function public.check_ext_cancel(uuid, text) from public, anon;
grant execute on function public.check_ext_cancel(uuid, text) to authenticated, service_role;

-- ═══ B 延長の訂正（新しい・公開） ═══
CREATE OR REPLACE FUNCTION public.check_ext_correct(p_ext_id uuid, p_rule_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0280（裁定525-5）: 登録済みの延長の回を、伝票の凍結メニューの別のパターンで計算し直す＝その回の延長料金・延長指名料・バックの支給対象を一緒に直し、revision を 1 つ上げる（前の値は監査に残す）。
--   パターンは伝票に保存された凍結メニュー（ext_menu_snap）からだけ選ぶ（今の料金マスタは読まない＝裁定525-5「その伝票に保存された…決まりを使う」）。
--   自動の店はブロックの長さを変えない＝選べるのは長さが伝票の ext_min と同じパターンだけ（'bad rule'）。手動の店は長さも変わる（その回の延長の行の名前と額）。
--   人数は今の延長の行の qty のまま（訂正は単価と割合だけ）。延長指名料はその回のキャストを同じ顔ぶれで ext_nom_attach し直す（基の指名料は引き直す）。
declare
  v_ext record; v_chk record; v_org uuid; v_item jsonb; v_emin int; v_efee int; v_fp smallint; v_bp smallint;
  v_before jsonb; v_lines jsonb; v_noms jsonb; v_n record; v_qty int;
begin
  select * into v_ext from public.check_extensions where id = p_ext_id;
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_ext_correct');
  select * into v_chk from public.checks where id = v_ext.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  -- 裁定568-9 ウ「締めていない日だけ」: assert_day_open は旗 reopen_flow が off の店（と、flag_enabled が auth_org_id を読む＝店の端末の腕）では断らない＝新しい 2 本は旗に依らず締めた日（解除中でない日報がある日）を断る
  if exists (select 1 from public.daily_reports d where d.store_id = v_chk.store_id and d.biz_date = public.biz_date_of(v_chk.store_id, v_chk.started_at)
             and not (d.reopened_at is not null and d.reclosed_at is null)) then
    raise exception 'day closed';
  end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- 裁定516-2・522: 段階 2（会計まで）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;   -- 追補 2 の 3-4＝会計済みは「伝票取消 → 入れ直し」の道だけ
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0280（案ウ・9 (c) の読み替え）: 延長の行は全部会計 A＝A の入金だけで断る（B〜F の入金＝途中で帰るお客様の分は止めない）
  if coalesce(v_chk.ext_rule_ver, 1) <> 2 then raise exception 'old rule check'; end if;   -- 裁定525-4・568-9 ア＝前の版の伝票は今の動き（訂正と取消は無い）
  if v_ext.id is null or v_ext.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_ext.status <> 'active' then raise exception 'already cancelled'; end if;
  if p_reason is not null and length(btrim(p_reason)) > 200 then raise exception 'bad reason'; end if;
  select m.value into v_item from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = p_rule_id;
  if v_item is null then raise exception 'bad rule'; end if;
  v_emin := (v_item->>'duration_min')::int; v_efee := (v_item->>'amount')::int;
  v_fp := coalesce((v_item->>'fee_pct')::smallint, 100); v_bp := coalesce((v_item->>'back_pct')::smallint, 100);
  if v_emin is null or v_efee is null or v_emin < 1 or v_efee < 0 then raise exception 'bad rule'; end if;
  if v_ext.mode = 'auto' and v_emin <> v_chk.ext_min then raise exception 'bad rule'; end if;
  if v_fp not in (0, 50, 100) or v_bp not in (0, 50, 100) or (v_fp = 0 and v_bp <> 0) then raise exception 'bad time settings'; end if;
  v_before := to_jsonb(v_ext);
  select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) into v_noms from public.check_ext_nominations n where n.extension_id = p_ext_id;
  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) into v_lines from public.check_lines l
   where l.id = v_ext.line_id or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id);
  -- 延長の行（単価・名前・額＝qty はそのまま）
  if v_ext.line_id is not null then
    select l.qty into v_qty from public.check_lines l where l.id = v_ext.line_id;
    update public.check_lines
       set unit_price_snapshot = v_efee, line_total = v_efee * qty,
           name_snapshot = case when v_ext.mode = 'auto' then '延長料金(' || v_emin || '分) #' || v_ext.seq else '延長料金（' || coalesce(v_item->>'label', v_emin || '分') || '）' end
     where id = v_ext.line_id;
  end if;
  -- 延長指名料の行とキャストの行を作り直す（同じ顔ぶれ・新しい割合）
  delete from public.check_lines where id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id and n.line_id is not null);
  update public.check_extensions
     set rule_id = (select r.id from public.pricing_rules r where r.id = p_rule_id), ext_min = v_emin, unit_price = v_efee, fee_pct = v_fp, back_pct = v_bp, revision = revision + 1
   where id = p_ext_id;
  for v_n in select n.cast_id, n.nom_kind from public.check_ext_nominations n where n.extension_id = p_ext_id order by n.created_at, n.cast_id loop
    delete from public.check_ext_nominations where extension_id = p_ext_id and cast_id = v_n.cast_id;
    perform public.ext_nom_attach(p_ext_id, v_n.cast_id, v_n.nom_kind, case when v_ext.mode = 'auto' then v_ext.seq end);
  end loop;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_ext_correct', 'check_extensions:' || p_ext_id::text,
    v_before || jsonb_build_object('lines', v_lines, 'nominations', v_noms),
    (select to_jsonb(e) || jsonb_build_object('reason', nullif(btrim(p_reason), '')) from public.check_extensions e where e.id = p_ext_id), v_chk.store_id);
end $function$;
revoke execute on function public.check_ext_correct(uuid, uuid, text) from public, anon;
grant execute on function public.check_ext_correct(uuid, uuid, text) to authenticated, service_role;

-- ═══ C 延長パターンの切替（check_set_ext_rule・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_set_ext_rule(p_check_id uuid, p_rule_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★1 0173（裁定385 追補）: 自動延長後の延長パターン切替＝checks.ext_min／ext_fee／ext_unit を ext_menu_snap の別パターンへ・
--   確定済み（time_auto）の延長ブロックは新単価で引き直す（qty＝人数／卓はそのまま・分数が違うパターンへの切替は単価だけ引き直し＝ブロック数は不変・仮決め）。
--   ゲート＝check_set_people と同型（owner／manager／staff can_register／cast can_register／kiosk 腕）。
declare
  v_chk record; v_org uuid; v_emin int; v_efee int; v_eunit text; v_before jsonb; v_n int;
  v_label text;  -- ★23 0175 v2（裁定408 系）: パターン名（延長行に併記）
  v_paycnt int;  -- ★0234（#41）: 入金の数
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_set_ext_rule');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_rule_id is null then raise exception 'bad rule'; end if;
  select * into v_chk from public.checks where id = p_check_id for update;   -- ★0234（#41）: 入金（check_pay も行を押さえる）と順に
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id()
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- ★0234（#41）: 入金の後は延長パターンを変えない＝伝票の額が動くほかの 9 本（check_time_charge_apply・check_set_people ほか）と同じ止め
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0280（案ウ・9 (c) の読み替え）: 会計 A に入金がある時だけ断る
  select (m.value->>'duration_min')::int, (m.value->>'amount')::int, m.value->>'unit', m.value->>'label'
    into v_emin, v_efee, v_eunit, v_label   -- ★23 v2: +label
    from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m
   where (m.value->>'rule_id')::uuid = p_rule_id;
  if v_emin is null or v_efee is null or v_emin < 1 or v_efee < 0 then raise exception 'bad rule'; end if;
  if v_eunit is not null and v_eunit not in ('person','table') then raise exception 'bad time settings'; end if;
  v_before := to_jsonb(v_chk);
  -- ★0280（裁定525-5・追補 2 の 1 節 1・2・7）: 新しい版の伝票（ext_rule_ver=2）＝「次の延長から変更」。選択中のパターンと手で選んだ印（ext_rule_manual）だけを書き、付いた延長の行と回の記録には触らない（付いた回を変えるのは check_ext_correct だけ）。
  --   前の版の伝票は今の動き（付いた自動の延長の行を全部引き直す＝裁定385 の追補）のまま会計まで（裁定525-4）。
  if v_chk.ext_rule_ver = 2 then
    -- 自動の店で延長の回が 1 つでもある伝票は、長さ（ext_min）の違うパターンへ切り替えない＝ブロックの区切りを動かさない（裁定568-9 イ・追補 2 の 3-3）
    if v_emin <> v_chk.ext_min and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto') then raise exception 'bad rule'; end if;
    update public.checks
       set ext_min = v_emin, ext_fee = v_efee, ext_unit = coalesce(v_eunit, ext_unit), ext_rule_id = p_rule_id, ext_rule_manual = true
     where id = p_check_id;
    perform public.check_recalc(p_check_id);
    perform public.audit_log_write('check_set_ext_rule', 'checks:' || p_check_id::text,
      v_before || jsonb_build_object('repriced_blocks', 0),
      (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);
    return;
  end if;
  update public.checks
     set ext_min = v_emin, ext_fee = v_efee, ext_unit = coalesce(v_eunit, ext_unit), ext_rule_id = p_rule_id   -- ★23 v2: 選択中のパターン
   where id = p_check_id;
  update public.check_lines
     set unit_price_snapshot = v_efee, line_total = v_efee * qty, name_snapshot = '延長料金（' || coalesce(v_label, v_emin || '分') || '）'   -- ★23 v2: パターン名を併記
   where check_id = p_check_id and time_auto and fee_kind = 'extension';
  get diagnostics v_n = row_count;
  perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_set_ext_rule', 'checks:' || p_check_id::text,
    v_before || jsonb_build_object('repriced_blocks', v_n),
    (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);
end $function$;

-- ═══ D 明細の削除（check_remove_line・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_remove_line(p_line_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_line record; v_chk record; v_paycnt int;
  v_org uuid;  -- ★0057(2)
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_remove_line');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or v_line.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（誤入力訂正は remove_line＝確定① の代替経路）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select count(*) into v_paycnt from public.payments where check_id = v_chk.id;
  if v_paycnt > 0 then raise exception 'has payments'; end if;
  -- ★0280（裁定525-9・追補 2 の 1 節 5・6）: 新しい版の伝票では、延長の回に結ばれた行（延長料金・VIP 料金（延長）・延長本指名料・延長場内指名料）は明細の削除で消さない＝check_ext_cancel（回ごと取消）へ。
  --   前の版の伝票は今のまま（延長の行も 0217／0218 の延長指名料の行も消せる＝裁定525-4）。
  if coalesce(v_chk.ext_rule_ver, 1) = 2
     and (v_line.fee_kind in ('ext_hon_shimei', 'ext_jonai_shimei')
          or exists (select 1 from public.check_extensions e where e.check_id = v_chk.id and (e.line_id = p_line_id or e.vip_line_id = p_line_id))) then
    raise exception 'use ext cancel';
  end if;
  delete from public.bottle_keeps where check_line_id = p_line_id and status = 'pending';   -- ★0191（M-30）: 行を消すと pending のキープも消す（active は残す＝開栓済み）
  delete from public.check_lines where id = p_line_id;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_remove_line', 'check_lines:' || p_line_id::text,
    to_jsonb(v_line), null, v_chk.store_id);
end $function$;

-- ═══ E 席の移動（check_move_seat・ACL は今のまま） ═══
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
  select count(*) into v_paid from public.payments where check_id = p_check_id and pay_group = 'A';   -- ★0280（案ウ・427 ⑤ の読み替え）: 会計 A の入金だけを見る（B〜F の入金＝途中で帰るお客様の分は席の料金を止めない）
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

commit;
