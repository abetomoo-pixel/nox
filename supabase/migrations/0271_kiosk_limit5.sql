-- 0271_kiosk_limit5（税の束 0269・0270 の次。本文と md5 は番号に依らない）
--   決め：Agoora 12/2 18:07「店の端末（キオスク）の上限は全店 最大 5 台」（今は 3 台）。替えるのは数だけ＝発行できる人・柵・監査・ACL・無効を数えない作りは変えない。
--   読み：docs/tmp/night_1202/c13_kiosk_limit/READ.md（全部の場所）。
--   中身：★1 kiosk_provision・★2 kiosk_reactivate の `>= 3` を `>= 5` にする 2 行と、本文の中の注で今の上限を「3 台」と書く所を 5 台に（相談役 12/2 18:18）。
--         同じ署名・CREATE OR REPLACE・ほかの字は 1 字も変えない。変わる行＝kiosk_provision 3 行（注 2・数 1）・kiosk_reactivate 2 行（注 1・数と注が同じ 1 行）。
--   翻訳元（最後の定義＝本番 12/2 18:12 の pg_get_functiondef と 1 字も同じことを確かめた・その後の mig 0195〜0268 はこの 2 本を作り直していない）：
--     kiosk_provision＝0194_manager_open5.sql:11-45（前 54135aa247df796a717dcc8b0365358d → 後 db7b403404f78921ad509b8492e5b957）・ACL の 2 行＝0056_k_kiosk_register_base.sql:238-239
--     kiosk_reactivate＝0193_roles_privacy.sql:123-143（前 bdf8670ab2b38880189e05c55d0fd399 → 後 0e0064c88ec566c995f096399cd765c6）・ACL の 2 行＝0190_duty_gate_device_bind.sql:3911-3912
--     （md5 は md5(prosrc の CR 抜き)）
--   ACL：2 本とも前と同じ {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}（CREATE OR REPLACE は ACL を保つ・revoke／grant は最後の文をそのまま戻す）。
--   数：関数の数は変わらない（作り直しだけ・本番 535）・表とポリシーは触らない・課金の柵（billing_writable_of）と役の柵はそのまま。
--   事前確認：0271_kiosk_limit5_pre.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
--   検証クエリ：0271_kiosk_limit5_ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・続く各行 k, v, ok が全部 true）。
--   当てる順：この mig が先・画面の字と検査の張り替え（patch）の push が後（逆だと画面が「上限（5 台）」と言うのに 4 台目で断られる）。
--   単一トランザクション（begin から最後の 1 行まで・確定の文は最後の 1 行の 1 つだけ）。
begin;
set local lock_timeout = '10s';

-- ═══ ★1 kiosk_provision（0194 の写し・数 1 行＋注 2 か所） ═══
CREATE OR REPLACE FUNCTION public.kiosk_provision(p_auth_user_id uuid, p_store_id uuid, p_label text, p_purpose text DEFAULT 'punch'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org       uuid := public.auth_org_id();
  v_store_org uuid;
  v_id        uuid;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if not (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then raise exception 'forbidden'; end if;   -- ★0194（裁定444 ①）: 店長は自店の端末を発行（上限は店ごと 5 台＝★0271）
  if p_auth_user_id is null then raise exception 'bad auth user'; end if;
  -- ★0192 M-47: p_purpose は受けて無視（列 purpose は既定 'punch' のまま書く＝CHECK は残す）
  select org_id into v_store_org from public.stores where id = p_store_id;
  if v_store_org is null or v_store_org <> v_org then raise exception 'forbidden'; end if;
  -- 実在人物の auth uid の kiosk 化を封じる（役職二重化封じの鏡像）
  if exists (select 1 from public.users u where u.auth_user_id = p_auth_user_id) then
    raise exception 'bad target';
  end if;
  -- ★0190 M-29: 上限 3 台（無効は数えない）→ ★0192 M-47: 用途を数えない＝店ごと 3 台 → ★0271（Agoora 12/2 18:07）: 店ごと 5 台
  if (select count(*) from public.kiosk_devices k where k.store_id = p_store_id and k.is_active) >= 5 then
    raise exception 'device limit';
  end if;

  insert into public.kiosk_devices (org_id, store_id, auth_user_id, label, purpose)
  values (v_org, p_store_id, p_auth_user_id, nullif(trim(coalesce(p_label,'')), ''), 'punch')
  returning id into v_id;

  perform public.audit_log_write('kiosk_provision', 'kiosk_devices:' || v_id::text,
    null, (select to_jsonb(k) from public.kiosk_devices k where k.id = v_id), p_store_id);
  return v_id;
end $function$;
revoke execute on function public.kiosk_provision(uuid, uuid, text, text) from public, anon;
grant  execute on function public.kiosk_provision(uuid, uuid, text, text) to authenticated;

-- ═══ ★2 kiosk_reactivate（0193 の写し・数 1 行＋注 2 か所＝1 か所は数と同じ行） ═══
CREATE OR REPLACE FUNCTION public.kiosk_reactivate(p_device_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0190 M-29 ⑤: 無効化した端末を「認証情報を再発行して有効化」（新しい PW は route が発行＝ここは is_active だけ・上限は店ごと 5 台＝★0271・audit）
declare
  v_org uuid := public.auth_org_id(); v_dev record;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if public.auth_role() not in ('owner','manager') then raise exception 'forbidden'; end if;   -- ★0193: 店長は自店の端末を再開できる
  select * into v_dev from public.kiosk_devices where id = p_device_id and org_id = v_org;
  if v_dev.id is null then raise exception 'not found'; end if;
  if public.auth_role() = 'manager' and v_dev.store_id is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;   -- ★0193
  if v_dev.is_active then raise exception 'already active'; end if;
  if (select count(*) from public.kiosk_devices k where k.store_id = v_dev.store_id and k.is_active) >= 5 then raise exception 'device limit'; end if;   -- ★0192 M-47: 店ごと（用途を数えない）→ ★0271（Agoora 12/2 18:07）: 店ごと 5 台
  update public.kiosk_devices set is_active = true, updated_at = now() where id = p_device_id;
  perform public.audit_log_write('kiosk_reactivate', 'kiosk_devices:' || p_device_id::text, to_jsonb(v_dev), (select to_jsonb(k) from public.kiosk_devices k where k.id = p_device_id), v_dev.store_id);
end $function$;
revoke execute on function public.kiosk_reactivate(uuid) from public, anon;
grant execute on function public.kiosk_reactivate(uuid) to authenticated;

commit;
