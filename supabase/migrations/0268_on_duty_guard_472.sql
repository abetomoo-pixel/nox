-- 0268_on_duty_guard_472（番号は仮＝0266（111）・0267（102）の後。順が変われば番号だけ替える＝本文と md5 は番号に依らない）
--   決め：裁定472（レジは出勤中だけ・キャスト・スタッフ共通・/register の直打ちも client と RPC の両方で止める・店長以上は常時）に、
--         相談役 12/2 16:15（Agoora 承認）の 1・2＝柵の無い書込 5 本に打刻の柵を足す。読み＝docs/tmp/walk_h3_1202/KIOSK_OFFDUTY_1202.md の 2-2。
--   中身：★1〜★5＝5 本の関数に `perform public.assert_on_duty('<関数名>');` を 1 行ずつ足すだけ（同じ署名・CREATE OR REPLACE・ほかの字は 1 字も変えない）。
--         置き場所＝冒頭の二重防御（null の柵と課金の柵）の直後＝0259 の check_open／check_move_seat と同じ。print_enqueue は課金の柵を持たないので v_org の代入の直後。
--         店長以上の免除・キャストとスタッフの解決は assert_on_duty（0200_notice_targets_staff_pay.sql:432・本番 md5 cd245f16b8329c888901b0b3e3858c60）の今の作りのまま。
--         ★6 check_customer_names（相談役 12/2 16:20・Agoora 承認の 2）：cast の枝の 1 行だけを伝票の読み（checks_select の cast の枝・0201e3_policy_initplan.sql:57-58）と同じ式
--         `auth_cast_register_active() and auth_cast_check_allowed(p_check_id)` に替える（店長・オーナー・スタッフの枝は変えない・断りの語は 'forbidden' のまま・assert_on_duty は呼ばない）。
--         customer_register・予約の関数は触らない。
--   翻訳元（最後の定義・本番 11/29 の写し docs/tmp/live_1129/functions_index.txt と md5(prosrc の CR 抜き) が同じ・その後の mig 0256〜0265 はこの 5 本を作り直していない）：
--     bottle_keep_out＝0231_kiosk_cast_stage.sql:2050-2101（前 ec9161ddde11c4d344319b56b5f388e4 → 後 162f650b702a2909f222695d042e921a）・ACL の 2 行＝0231_kiosk_cast_stage.sql:2102-2103
--     print_enqueue＝0231_kiosk_cast_stage.sql:1341-1423（前 1655ed232a236ce317669a6a2c4a61a0 → 後 46f03296867e22bb24a9e373e5ed2897）・ACL の 2 行＝0231_kiosk_cast_stage.sql:1424-1425
--     drink_claim_submit_proxy＝0243_cast_drink_back.sql:325-413（前 62b62e1c79950919a4db5c0715c9e247 → 後 320966b7a2c430d335e3f52e7c36cca7）・ACL の 2 行＝0243_cast_drink_back.sql:414-415
--     drink_claim_void＝0088_billing_gate.sql:3622-3650（前 7aaa8b60afa51e63672c90c48c1deee9 → 後 1932b3486c96d09ddde1c3e9c0a771ee）・ACL の 2 行＝0067_cast_drink_attribution_b.sql:109・111（0088 は本文だけで grant を書いていない）
--     drink_claim_decide＝0243_cast_drink_back.sql:418-491（前 f513564da9f94e4a868ada199726bcba → 後 077b613fbfc0f315d5b006b25c799aa4）・ACL の 2 行＝0243_cast_drink_back.sql:492-493
--     check_customer_names＝0153_customers_keep.sql:1428-1454（前 70a81e916519dbddaf2c73853ea13277 → 後 1665d668d662086b102fe06b1586e7b1）・ACL の 2 行＝0153_customers_keep.sql:1806-1807（その後の mig は作り直していない）
--   ACL：6 本とも前と同じ {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}（CREATE OR REPLACE は ACL を保つ・revoke／grant は最後の定義の文をそのまま戻す）。
--   数：関数の数は変わらない（作り直しだけ）・表とポリシーは触らない。assert_on_duty を呼ぶ関数は 27 → 32（★6 は呼ばない）。
--   事前確認：pre.sql（返りが貼り先証明の 1 行だけなら当ててよい）。検証クエリ：ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・各行 k, v, ok が全部 true）。
--   単一トランザクション（begin から最後の 1 行まで）。
begin;
set local lock_timeout = '10s';

-- ═══ ★1 bottle_keep_out（柵の 1 行を足す・同じ署名・ACL 不変） ═══
CREATE OR REPLACE FUNCTION public.bottle_keep_out(p_keep_id uuid, p_check_id uuid, p_idem_key uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_keep record; v_pname text; v_id uuid; v_sort int;
  v_org uuid;  -- ★0057(2)
begin
  -- ★0057(1): null guard 二重化（認証者でも register kiosk でもない→遮断）
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('bottle_keep_out');   -- ★裁定472（相談役 12/2 16:15・Agoora 承認）: 出勤中だけ（キャストもスタッフも・店長以上は免除＝audit 'off_duty_exempt'）
  if p_keep_id is null or p_check_id is null or p_idem_key is null then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（305-7）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  -- 冪等: 同一キーの行があればその id を返す（check_lines.idem_key＝0119 の器）
  select id into v_id from public.check_lines where check_id = p_check_id and idem_key = p_idem_key;
  if v_id is not null then return v_id; end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select b.*, p.name as product_name into v_keep from public.bottle_keeps b join public.products p on p.id = b.product_id
   where b.id = p_keep_id and b.org_id = v_org;
  if v_keep.id is null or v_keep.store_id <> v_chk.store_id then raise exception 'forbidden'; end if;
  if v_keep.status <> 'active' then raise exception 'keep not active'; end if;
  v_pname := coalesce(v_keep.bottle_name, v_keep.product_name);
  select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
  -- kind 'keep_out'・qty 1・unit_price 0・line_total 0・back_snapshot null（バック 0）・product_id null（在庫は販売時に減算済み＝トリガ非発火）・印字名「キープ出し」
  insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                  name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, sort_order, customer_id, idem_key)
  values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'keep_out', 'A',
          'キープ出し ' || v_pname, 0, 1, 0, null, v_sort, v_keep.customer_id, p_idem_key)
  returning id into v_id;
  update public.bottle_keeps set last_used_at = now(), updated_at = now() where id = p_keep_id;   -- 305-5
  perform public.check_recalc(p_check_id);
  perform public.audit_log_write('bottle_keep_out', 'check_lines:' || v_id::text, null,
    (select to_jsonb(l) from public.check_lines l where l.id = v_id) || jsonb_build_object('keep_id', p_keep_id), v_chk.store_id);
  return v_id;
end $function$;
revoke execute on function public.bottle_keep_out(p_keep_id uuid, p_check_id uuid, p_idem_key uuid) from public, anon;
grant execute on function public.bottle_keep_out(p_keep_id uuid, p_check_id uuid, p_idem_key uuid) to authenticated;

-- ═══ ★2 print_enqueue（柵の 1 行を足す・同じ署名・ACL 不変） ═══
CREATE OR REPLACE FUNCTION public.print_enqueue(p_check_id uuid, p_pay_group text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  v_chk    record;
  v_cfg    public.printer_config;
  v_exists public.print_jobs;
  v_actor  uuid;
  v_reprint boolean;
  v_token  text;
  v_id     uuid;
  v_org    uuid;  -- ★0057(2)
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  perform public.assert_on_duty('print_enqueue');   -- ★裁定472（相談役 12/2 16:15・Agoora 承認）: 出勤中だけ（キャストもスタッフも・店長以上は免除＝audit 'off_duty_exempt'）
  select * into v_chk from public.checks where id = p_check_id;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  -- check_close 4枝の逐語（live 0039 改修後の姿）
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id()
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（print_enqueue 足す＝確定②）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'closed' then raise exception 'not closed'; end if;
  if p_pay_group is null or not exists (
    select 1 from public.check_lines
     where check_id = p_check_id and pay_group = p_pay_group
  ) then raise exception 'bad pay_group'; end if;

  select c.* into v_cfg from public.printer_config c where c.store_id = v_chk.store_id;
  if not found or not v_cfg.printer_enabled then raise exception 'printer disabled'; end if;

  -- 二度押しガード: 既存 queued/printing はそのまま返す（二重印刷封じ）
  select j.* into v_exists from public.print_jobs j
   where j.check_id = p_check_id and j.pay_group = p_pay_group
     and j.status in ('queued','printing')
   order by j.created_at limit 1;
  if found then
    return jsonb_build_object('job_id', v_exists.id,
                              'is_reprint', v_exists.is_reprint,
                              'already_queued', true);
  end if;

  -- 再発行判定（failed/canceled は除外＝刷り直しに「再発行」を出さない）
  v_reprint := exists (
    select 1 from public.print_jobs j
     where j.check_id = p_check_id and j.pay_group = p_pay_group
       and j.status in ('printed','queued','printing')
  );

  -- ★0057(4): actor＝operator 優先
  select coalesce(public.auth_kiosk_operator(),
                  (select id from public.users where auth_user_id = auth.uid() and is_active))
    into v_actor;
  v_token := encode(gen_random_bytes(12), 'hex');  -- 24hex（unique が物理 backstop）

  insert into public.print_jobs
    (org_id, store_id, check_id, pay_group, status, is_reprint, print_token, created_by)
  values
    (v_chk.org_id, v_chk.store_id, p_check_id, p_pay_group, 'queued', v_reprint, v_token, v_actor)
  returning id into v_id;

  perform public.audit_log_write('print_enqueue', 'print_jobs:' || v_id::text,
    null,
    jsonb_build_object('check_id', p_check_id, 'pay_group', p_pay_group,
                       'is_reprint', v_reprint),
    v_chk.store_id);

  return jsonb_build_object('job_id', v_id, 'is_reprint', v_reprint, 'already_queued', false);
end $function$;
revoke execute on function public.print_enqueue(p_check_id uuid, p_pay_group text) from public, anon;
grant execute on function public.print_enqueue(p_check_id uuid, p_pay_group text) to authenticated;

-- ═══ ★3 drink_claim_submit_proxy（柵の 1 行を足す・同じ署名・ACL 不変） ═══
CREATE OR REPLACE FUNCTION public.drink_claim_submit_proxy(p_line_id uuid, p_cast_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_line record; v_chk record; v_cast record;
  v_actor uuid; v_unit int; v_back int; v_id uuid; v_key text;  -- ★0119
begin
  -- 冒頭 null ガード。kiosk 腕を意図的に持たない＝0059 非開示原則
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('drink_claim_submit_proxy');   -- ★裁定472（相談役 12/2 16:15・Agoora 承認）: 出勤中だけ（キャストもスタッフも・店長以上は免除＝audit 'off_duty_exempt'）

  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or v_line.org_id <> public.auth_org_id() then
    raise exception 'forbidden';  -- 存在オラクル封じ
  end if;

  select * into v_chk from public.checks where id = v_line.check_id;
  if v_chk.id is null or v_chk.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;

  -- 黒服 can_register 以上（cast 腕なし＝代理起票は店側の行為）
  if (public.auth_role() = 'owner'
      or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
      or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
          and public.auth_staff_can_register())) is not true then
    raise exception 'forbidden';
  end if;

  if v_chk.status <> 'open' then raise exception 'not open'; end if;

  if v_line.product_id is null or v_line.back_snapshot is null
     or v_line.kind not in ('drink','champ','bottle') then
    raise exception 'bad line';
  end if;

  -- ★mig0070: 経路排他の判定を凍結値へ（products の現価は読まない）
  if coalesce((v_line.back_snapshot ->> 'back_exempt')::boolean, false) is not true then
    raise exception 'not exempt product';
  end if;

  if exists (select 1 from public.drink_claims d
              where d.check_line_id = v_line.id and d.status = 'approved') then
    raise exception 'already claimed';
  end if;

  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id()
     or v_cast.store_id <> v_chk.store_id or not v_cast.is_active then
    raise exception 'bad cast';
  end if;

  -- ★0243（裁定511-21b）: 同じ伝票・同じキャスト・同じ商品の申告（行に結び付かない・承認待ちか承認済み）が先にあれば、後からの「キャストに付ける」を断る（同じ杯にバックを 2 回付けない）。
  --   2 杯目からも同じ道で付ける（申告なら承認のときの杯数を直す・「キャストに付ける」なら行ごとに付ける）。伝票ごとの advisory lock（drink_claim_submit と同じ鍵）
  perform pg_advisory_xact_lock(hashtext('nox.drink_claim:' || v_chk.id::text));
  if exists (select 1 from public.drink_claims d
              where d.check_id = v_chk.id and d.cast_id = p_cast_id and d.product_id = v_line.product_id
                and d.check_line_id is null and d.status in ('pending','approved')) then
    raise exception 'already declared';
  end if;

  -- ★焼付け＝伝票凍結値（check_close と同一の真実。マスタ現価では読まない）
  -- ★0119 裁定100: 代理起票キャスト自身の名簿行のキー（名簿に無ければ伝票の派生サマリ）
  select public.nom_unit4_key(n.nom_kind, n.is_dohan) into v_key
    from public.check_nominations n where n.check_id = v_chk.id and n.cast_id = p_cast_id;
  v_key := coalesce(v_key, v_chk.nom_type);
  if v_line.back_snapshot ->> 'back_mode' = 'unit4' then
    v_unit := coalesce((v_line.back_snapshot -> 'unit4' ->> v_key)::int, 0);
  else
    v_unit := round(v_line.unit_price_snapshot
                    * coalesce((v_line.back_snapshot ->> 'back_value')::numeric, 0) / 100.0)::int;
  end if;
  v_back := v_unit * v_line.qty;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  insert into public.drink_claims
    (org_id, store_id, check_id, check_line_id, cast_id, product_id, qty, back_amount,
     status, requested_by, decided_by, decided_at)
  values
    (v_chk.org_id, v_chk.store_id, v_chk.id, v_line.id, p_cast_id, v_line.product_id,
     v_line.qty, v_back, 'approved', v_actor, v_actor, now())
  returning id into v_id;

  perform public.audit_log_write('drink_claim_submit_proxy', 'drink_claims:' || v_id::text, null,
    (select to_jsonb(d) from public.drink_claims d where d.id = v_id), v_chk.store_id);
  return v_id;
end $function$;
revoke execute on function public.drink_claim_submit_proxy(uuid, uuid) from public, anon;
grant execute on function public.drink_claim_submit_proxy(uuid, uuid) to authenticated;

-- ═══ ★4 drink_claim_void（柵の 1 行を足す・同じ署名・ACL 不変） ═══
CREATE OR REPLACE FUNCTION public.drink_claim_void(p_claim_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_cl record; v_chk_status text; v_actor uuid; v_before jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('drink_claim_void');   -- ★裁定472（相談役 12/2 16:15・Agoora 承認）: 出勤中だけ（キャストもスタッフも・店長以上は免除＝audit 'off_duty_exempt'）
  select * into v_cl from public.drink_claims where id = p_claim_id;
  if v_cl.id is null or v_cl.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
      or (public.auth_role() = 'manager' and v_cl.store_id = public.auth_store_id())
      or (public.auth_role() = 'staff' and v_cl.store_id = public.auth_store_id()
          and public.auth_staff_can_register())) is not true then
    raise exception 'forbidden';
  end if;
  if v_cl.status <> 'approved' then raise exception 'not approved'; end if;
  select status into v_chk_status from public.checks where id = v_cl.check_id;
  if v_chk_status <> 'open' then raise exception 'not open'; end if;
  v_before := to_jsonb(v_cl);
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  update public.drink_claims
     set status = 'void', voided_by = v_actor, voided_at = now()
   where id = p_claim_id;
  perform public.audit_log_write('drink_claim_void', 'drink_claims:' || p_claim_id::text, v_before,
    (select to_jsonb(d) from public.drink_claims d where d.id = p_claim_id), v_cl.store_id);
end $function$;
revoke all on function public.drink_claim_void(uuid) from public, anon;
grant execute on function public.drink_claim_void(uuid) to authenticated;

-- ═══ ★5 drink_claim_decide（柵の 1 行を足す・同じ署名・ACL 不変） ═══
CREATE OR REPLACE FUNCTION public.drink_claim_decide(p_claim_id uuid, p_approve boolean, p_qty_override integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cl record; v_actor uuid; v_before jsonb; v_qty int; v_nom text; v_prod record; v_unit int; v_back int;
  v_chk_status text;  -- 【F3f】
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('drink_claim_decide');   -- ★裁定472（相談役 12/2 16:15・Agoora 承認）: 出勤中だけ（キャストもスタッフも・店長以上は免除＝audit 'off_duty_exempt'）
  if p_approve is null then raise exception 'bad approve'; end if;
  select * into v_cl from public.drink_claims where id = p_claim_id;
  if v_cl.id is null or v_cl.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if; -- 存在オラクル封じ
  -- 承認は黒服 can_register 以上・自店（代理型＝auth_cast_id チェックなし）
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cl.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_cl.store_id = public.auth_store_id()
              and public.auth_staff_can_register())) then
    raise exception 'forbidden';
  end if;
  if v_cl.status <> 'pending' then raise exception 'already decided'; end if;
  -- 【F3f】void 伝票への事後承認/却下を封じる（open/closed は従来どおり＝close 非依存思想は不変。
  --        check_void が pending を自動 reject するため本ガードは主にレース/残置行の backstop）
  select status into v_chk_status from public.checks where id = v_cl.check_id;
  if v_chk_status = 'void' then raise exception 'check voided'; end if;
  v_before := to_jsonb(v_cl);
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if p_approve then
    -- ★0243（裁定511-21b）: 申告（行に結び付かない）を承認する前に、同じ伝票・同じキャスト・同じ商品の「キャストに付ける」（承認済み）があれば断る＝同じ杯に 2 回付けない。
    --   0243 の後は申告と「付ける」が同時に生きることは無い（後からのほうを申告・付けるの時に断る）＝ここは backstop（0243 の前にできた行）。時刻では比べない（同じトランザクションの行は同じ時刻）。却下はいつでもできる
    if v_cl.check_line_id is null and exists (select 1 from public.drink_claims d
              where d.check_id = v_cl.check_id and d.cast_id = v_cl.cast_id and d.product_id = v_cl.product_id
                and d.check_line_id is not null and d.status = 'approved') then
      raise exception 'already attributed';
    end if;
    -- 杯数修正（承認時訂正・null は申告 qty のまま）
    if p_qty_override is not null then
      if p_qty_override <= 0 then raise exception 'bad qty'; end if;
      v_qty := p_qty_override;
    else
      v_qty := v_cl.qty;
    end if;
    -- ★バック額焼付け（check_close の unit 計算と同一規則・products を承認時点で直読み）
    -- ★0119 裁定100: 申請キャスト自身の名簿行のキー（名簿に無ければ伝票の派生サマリ）
    select public.nom_unit4_key(n.nom_kind, n.is_dohan) into v_nom
      from public.check_nominations n where n.check_id = v_cl.check_id and n.cast_id = v_cl.cast_id;
    if v_nom is null then select nom_type into v_nom from public.checks where id = v_cl.check_id; end if;
    select * into v_prod from public.products where id = v_cl.product_id;
    -- ★0243 決め e（11/27）: backstop＝承認の時に店がドリンクバック OFF でキャストドリンクなら断る（OFF にする前の申告・決め e の前の申告）＝按分と 2 回付けない。却下はいつでもできる
    if coalesce(v_prod.back_exempt_from_split, false) and exists (select 1 from public.stores s where s.id = v_cl.store_id
                   and jsonb_typeof(s.settings_json->'sys_drink_count_back') = 'boolean' and (s.settings_json->>'sys_drink_count_back') = 'false') then
      raise exception 'drink back off';
    end if;
    if v_prod.back_mode = 'unit4' then
      v_unit := coalesce((v_prod.unit4_json ->> v_nom)::int, 0);                             -- unit4[キャスト別キー]（check_close 同一）
    else
      v_unit := round(v_prod.price * coalesce(v_prod.back_value, 0)::numeric / 100.0)::int;  -- rate（check_close 同一）
    end if;
    v_back := v_unit * v_qty;
    update public.drink_claims
       set status = 'approved', qty = v_qty, back_amount = v_back, decided_by = v_actor, decided_at = now()
     where id = p_claim_id;
    perform public.audit_log_write('drink_claim_approve', 'drink_claims:' || p_claim_id::text, v_before,
      (select to_jsonb(d) from public.drink_claims d where d.id = p_claim_id), v_cl.store_id);
  else
    update public.drink_claims
       set status = 'rejected', decided_by = v_actor, decided_at = now()
     where id = p_claim_id;
    perform public.audit_log_write('drink_claim_reject', 'drink_claims:' || p_claim_id::text, v_before,
      (select to_jsonb(d) from public.drink_claims d where d.id = p_claim_id), v_cl.store_id);
  end if;
end $function$;
revoke execute on function public.drink_claim_decide(uuid, boolean, integer) from public, anon;
grant execute on function public.drink_claim_decide(uuid, boolean, integer) to authenticated;

-- ═══ ★6 check_customer_names（cast の枝の 1 行を伝票の読みと同じ式に替える・同じ署名・ACL 不変・断りの語は 'forbidden' のまま） ═══
create or replace function public.check_customer_names(p_check_id uuid)
returns table(customer_id uuid, pos integer, name text, bottle_names text[])   -- pos＝check_customers.position（RETURNS TABLE の列名に予約語 position は使えない）
language plpgsql security definer set search_path = public as $$
declare
  v_chk record; v_org uuid := public.auth_org_id();
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if p_check_id is null then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id()
              and public.auth_cast_register_active() and public.auth_cast_check_allowed(p_check_id))) is not true then   -- ★裁定472（相談役 12/2 16:20・Agoora 承認）: 伝票の読み（checks_select の cast の枝）と同じ式＝出勤中だけ・自分の卓だけの店は自分の卓だけ
    raise exception 'forbidden';
  end if;
  return query
    select cc.customer_id, cc.position, cu.name,
           coalesce((select array_agg(coalesce(b.bottle_name, p.name) order by b.opened_at)
                       from public.bottle_keeps b join public.products p on p.id = b.product_id
                      where b.customer_id = cc.customer_id and b.status = 'active'), '{}'::text[])
      from public.check_customers cc join public.customers cu on cu.id = cc.customer_id
     where cc.check_id = p_check_id
     order by cc.position;
end $$;
revoke all on function public.check_customer_names(uuid) from public, anon;
grant execute on function public.check_customer_names(uuid) to authenticated, service_role;

commit;
