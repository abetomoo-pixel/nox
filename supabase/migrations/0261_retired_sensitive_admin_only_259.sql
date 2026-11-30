-- retired_sensitive_admin_only_259（259 の h2＝決めの問い 259-1・259-2・259-4 の答え〔相談役 11/29 23:45・Agoora の承認〕で作り直した形・裁定559-1＝Agoora 2026-11-29 16:58「退店した人の機密を開けるのは管理者だけ」・起草だけ＝当てない・番号は未定＝開発の CC が付ける）
--   名前：retired_sensitive_admin_only_259。決め：docs/NOX_裁定台帳.md の裁定559-1・docs/tmp/bundle_h_1129/RULES_k.md の「決めの問い 63 問の答え」。画面の側＝docs/tmp/bundle_g_1129/g3/patches/v2_259/259_retired_admin_only.patch（選びに退店した人が入るのは管理者だけ）＋docs/tmp/bundle_h_1129/h2/259/259-3_access_row.patch（アクセス権限の表の 1 行）。
--   翻訳元：本番の今の 5 本（写し docs/tmp/live_1129/fn/＝11/29 00:13・その後の 0254〜0260 はこの 5 本に触れていない）。
--           get_cast_sensitive_ext(uuid)：md5(prosrc の CR 抜き) 438c26de0587247b8cd3db10ca4e5c9b → 当てた後 0ab07d7f7b52944cbbd3cca40c3fdc5b（読む）
--           get_cast_sensitive(uuid)：md5(prosrc の CR 抜き) 0e3a7ac0c45ab9bea465deda849174e9 → 当てた後 4c29f747941f36069db3c2055c1aadff（読む）
--           get_cast_mynumber_masked(uuid, uuid, uuid)：md5(prosrc の CR 抜き) b9804c2647ec76666219e8351541ef58 → 当てた後 9911708efc132d0c20ef352fd5f8aeda（読む）
--           set_cast_sensitive(uuid, text, date, text)：md5(prosrc の CR 抜き) 71fdfaac4e972ecbf90491ee47320476 → 当てた後 30437c8ae537a25f705b260fcf95f43d（書く）
--           set_cast_sensitive_ext(uuid, jsonb)：md5(prosrc の CR 抜き) da4c8f1948ee95ea8140168c93bc3951 → 当てた後 0d06f5116ada847a116eb61c9d225302（書く）
--   中身：5 本とも、役の柵（管理者・自店の店長・本人）の後に 2 行（説明 1 行＋断りの 1 行）を足すだけ。読む 3 本は閲覧の監査の前・書く 2 本は行を書く文の前。
--         店長（auth_role が manager・自店）で、相手の casts.is_active が false（退店・体入の見送り）のとき 'forbidden'。管理者（auth_role が owner＝生の admin も owner に写る）と本人の道は 1 字も変えない。
--         読む 3 本の足す 2 行は前の起草（g3 の v2）と 1 字も同じ。書く 2 本（259-2）は h2 で足した。
--         署名・返り・SECURITY DEFINER・search_path・今ある柵（会社・請求・役・自店・本人・18 歳・暗号文の形）・監査の形・返す列は 1 字も変えない。ACL は今と同じ文で言い直す。行も列も書き換えない（関数の作り直しだけ）。
--         変えない物：全桁（get_cast_mynumber＝service だけ・route が管理者だけ）・廃棄（cast_mynumber_discard＝管理者だけ）・廃棄の状態（cast_mynumber_discard_status）・廃棄の候補・税務（cast_tax_profiles の RLS）。
--   数：関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その 2 つの数だけ取り直す＝この本体は変わらない）。
--   検証クエリ：retired_sensitive_admin_only_259_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：retired_sensitive_admin_only_259_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.get_cast_sensitive_ext(p_cast_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0193: キャストの機密（本名・生年月日・住所・電話・振込先・マイナンバーの有無）を 1 つの jsonb で。管理者・自店の店長・本人。閲覧は audit 'read_cast_sensitive'。マイナンバーの値は返さない
declare
  v_org uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_cast record;
  v_out jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  select c.id, c.org_id, c.store_id into v_cast from public.casts c where c.id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> v_org then raise exception 'forbidden'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and v_cast.store_id = public.auth_store_id()) or (v_role = 'cast' and public.auth_cast_id() = p_cast_id)) then raise exception 'forbidden'; end if;
  -- ★259（裁定559-1・Agoora 2026-11-29 16:58「退店した人の機密を開けるのは管理者だけ」）: 店長（自店）でも、退店した人（casts.is_active が false）の機密は読めない。管理者と本人の道は今のまま
  if v_role = 'manager' and not coalesce((select c.is_active from public.casts c where c.id = p_cast_id), false) then raise exception 'forbidden'; end if;
  perform public.audit_log_write('read_cast_sensitive', 'cast_sensitive:' || p_cast_id::text, null, null, v_cast.store_id);
  select jsonb_build_object('real_name', cs.real_name, 'birthday', cs.birthday, 'address', cs.address, 'phone', cs.phone, 'bank_name', cs.bank_name, 'bank_branch', cs.bank_branch,
           'bank_account_type', cs.bank_account_type, 'bank_account_no', cs.bank_account_no, 'bank_account_holder_kana', cs.bank_account_holder_kana, 'mynumber_set', cs.mynumber_enc is not null)
    into v_out from public.cast_sensitive cs where cs.cast_id = p_cast_id;
  return coalesce(v_out, jsonb_build_object('mynumber_set', false));
end $function$;
revoke execute on function public.get_cast_sensitive_ext(uuid) from public, anon;
grant execute on function public.get_cast_sensitive_ext(uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.get_cast_sensitive(p_cast_id uuid)
 RETURNS TABLE(cast_id uuid, real_name text, birthday date, mynumber_set boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast_org   uuid;
  v_cast_store uuid;
  v_role       text;
  v_self       uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  select org_id, store_id into v_cast_org, v_cast_store from public.casts where id = p_cast_id;
  if v_cast_org is null or v_cast_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  v_role := public.auth_role();
  if v_role = 'owner' then
    null;
  elsif v_role = 'manager' then   -- ★0193: 店長は自店のキャストの本名・生年月日を読める（閲覧は記録）
    if v_cast_store is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;
    -- ★259（裁定559-1・Agoora 2026-11-29 16:58「退店した人の機密を開けるのは管理者だけ」）: 店長（自店）でも、退店した人（casts.is_active が false）の機密は読めない。管理者と本人の道は今のまま
    if not coalesce((select c.is_active from public.casts c where c.id = p_cast_id), false) then raise exception 'forbidden'; end if;
  elsif v_role = 'cast' then
    v_self := public.auth_cast_id();
    if v_self is null then raise exception 'forbidden'; end if;
    if v_self <> p_cast_id then raise exception 'forbidden'; end if;
  else
    raise exception 'forbidden';
  end if;

  perform public.audit_log_write('read_cast_sensitive', 'cast_sensitive:' || p_cast_id::text,
    null, null, v_cast_store);

  return query
    select cs.cast_id, cs.real_name, cs.birthday, (cs.mynumber_enc is not null) as mynumber_set
    from public.cast_sensitive cs
    where cs.cast_id = p_cast_id;
end $function$;
revoke execute on function public.get_cast_sensitive(uuid) from public, anon;
grant execute on function public.get_cast_sensitive(uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.get_cast_mynumber_masked(p_org_id uuid, p_actor uuid, p_cast_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_role        text;
  v_actor_store uuid;
  v_actor_cast  uuid;
  v_cast_org    uuid;
  v_cast_store  uuid;
  v_enc         text;
begin
  -- ★0201f（2026-11-13・案 1）: 末尾 4 桁の口＝service_role だけ（route が呼ぶ・復号して末尾 4 桁だけを返すのは route）。DB は権限を確かめて暗号文を返す
  --   呼ぶ人＝p_actor（users.id・get_cast_mynumber と同じ形）・org＝p_org_id（route が auth_org_id から渡す）。誰が見られるかは 0193 のまま＝管理者（admin を含む）・自店の店長・本人
  if p_org_id is null or p_actor is null or p_cast_id is null then raise exception 'forbidden'; end if;
  select case when m.role = 'admin' then 'owner' else m.role end, m.store_id
    into v_role, v_actor_store
    from public.users u join public.memberships m on m.user_id = u.id and m.is_active
   where u.id = p_actor and u.is_active and u.org_id = p_org_id;
  if v_role is null then raise exception 'forbidden'; end if;
  select c.org_id, c.store_id, cs.mynumber_enc into v_cast_org, v_cast_store, v_enc
    from public.casts c left join public.cast_sensitive cs on cs.cast_id = c.id
   where c.id = p_cast_id;
  if v_cast_org is null or v_cast_org <> p_org_id then raise exception 'forbidden'; end if;
  if v_role = 'owner' then
    null;
  elsif v_role = 'manager' then
    if v_cast_store is distinct from v_actor_store then raise exception 'forbidden'; end if;
    -- ★259（裁定559-1・Agoora 2026-11-29 16:58「退店した人の機密を開けるのは管理者だけ」）: 店長（自店）でも、退店した人（casts.is_active が false）の機密は読めない。管理者と本人の道は今のまま（末尾 4 桁の口＝route の last4 が 403 で返す）
    if not coalesce((select c.is_active from public.casts c where c.id = p_cast_id), false) then raise exception 'forbidden'; end if;
  elsif v_role = 'cast' then
    select c.id into v_actor_cast from public.casts c where c.user_id = p_actor and c.is_active;
    if v_actor_cast is null or v_actor_cast <> p_cast_id then raise exception 'forbidden'; end if;
  else
    raise exception 'forbidden';
  end if;

  perform public.audit_log_write_service(p_org_id, p_actor, 'read_cast_mynumber_masked',
    'cast_sensitive:' || p_cast_id::text, null, null, v_cast_store);

  return v_enc;
end $function$;
revoke all on function public.get_cast_mynumber_masked(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.get_cast_mynumber_masked(uuid, uuid, uuid) to service_role;   -- 今の ACL と同じ（postgres／service_role）

CREATE OR REPLACE FUNCTION public.set_cast_sensitive(p_cast_id uuid, p_real_name text, p_birthday date, p_mynumber text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast_org      uuid;
  v_cast_store    uuid;
  v_fields        text[] := array[]::text[];
  v_old_real_name text;
  v_old_birthday  date;
  -- ★0201f（2026-11-13・案 1）: 暗号文は text（nox1:<版>:<base64>）・鍵は DB に無い（Vault を読まない）
  v_enc           text;
  v_b64           text;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  select org_id, store_id into v_cast_org, v_cast_store from public.casts where id = p_cast_id;
  if v_cast_org is null or v_cast_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast_store = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- ★259（裁定559-1・決めの問い 259-2＝はい・2026-11-29 23:45）: 店長（自店）でも、退店した人（casts.is_active が false）の機密は上書きできない（読めない人が上書きだけできる形を残さない）。管理者の道は今のまま（本名・生年月日・マイナンバーの登録＝画面と route register の道）
  if public.auth_role() = 'manager' and not coalesce((select c.is_active from public.casts c where c.id = p_cast_id), false) then raise exception 'forbidden'; end if;

  -- ★0201b ★2（2026-11-10）: 18 歳未満は登録しない（cast_create の 'under 18' と同じ＝JST の今日から 18 年前より後の生年月日は拒否）・未来の日付も拒否
  if p_birthday is not null and p_birthday > ((now() at time zone 'Asia/Tokyo')::date - interval '18 years')::date then raise exception 'under 18'; end if;
  select cs.real_name, cs.birthday into v_old_real_name, v_old_birthday
    from public.cast_sensitive cs where cs.cast_id = p_cast_id;

  -- ★0201f（2026-11-13・案 1）: p_mynumber はアプリ側（route のサーバー）で暗号化した暗号文だけを受ける（AES-256-GCM・鍵は Vercel の env）
  --   平文 12 桁（空白・ハイフン入りも）＝'plaintext rejected'／形が違う（接頭辞 nox1:・版・base64・復号した長さ 29〜128 バイト）＝'bad ciphertext'／null＝変更なし（今のまま）
  --   条件は 1 つずつの if で評価する（OR の評価の順番に頼らない＝教訓148・decode は形を確かめた後だけ）
  if p_mynumber is not null then
    if regexp_replace(p_mynumber, '[[:space:]-]', '', 'g') ~ '^[0-9]{12}$' then raise exception 'plaintext rejected'; end if;
    if length(p_mynumber) > 256 then raise exception 'bad ciphertext'; end if;
    if p_mynumber !~ '^nox1:[a-z0-9]{1,16}:[A-Za-z0-9+/]+={0,2}$' then raise exception 'bad ciphertext'; end if;
    v_b64 := split_part(p_mynumber, ':', 3);
    if length(v_b64) % 4 <> 0 then raise exception 'bad ciphertext'; end if;
    if octet_length(decode(v_b64, 'base64')) not between 29 and 128 then raise exception 'bad ciphertext'; end if;
    v_enc := p_mynumber;
  else
    v_enc := null;
  end if;

  -- ★0201f（裁定483）: 番号を登録した日（JST）＝支払いが一度も無い人の廃棄の候補の数え始め・null（変更なし）のときは今の値のまま
  insert into public.cast_sensitive (cast_id, org_id, store_id, real_name, birthday, mynumber_enc, mynumber_registered_on)
  values (p_cast_id, v_cast_org, v_cast_store, p_real_name, p_birthday, v_enc, case when p_mynumber is not null then (now() at time zone 'Asia/Tokyo')::date end)
  on conflict (cast_id) do update
    set real_name = excluded.real_name, birthday = excluded.birthday,
        mynumber_enc = case when p_mynumber is not null then excluded.mynumber_enc else public.cast_sensitive.mynumber_enc end,
        mynumber_registered_on = case when p_mynumber is not null then excluded.mynumber_registered_on else public.cast_sensitive.mynumber_registered_on end,
        store_id = excluded.store_id;

  if p_real_name is distinct from v_old_real_name then v_fields := array_append(v_fields, 'real_name'); end if;
  if p_birthday  is distinct from v_old_birthday  then v_fields := array_append(v_fields, 'birthday');  end if;
  if p_mynumber is not null then v_fields := array_append(v_fields, 'mynumber'); end if;
  perform public.audit_log_write('set_cast_sensitive', 'cast_sensitive:' || p_cast_id::text,
    null, jsonb_build_object('fields_changed', to_jsonb(v_fields)), v_cast_store);
  return p_cast_id;
end $function$;
revoke execute on function public.set_cast_sensitive(uuid, text, date, text) from public, anon;
grant execute on function public.set_cast_sensitive(uuid, text, date, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

CREATE OR REPLACE FUNCTION public.set_cast_sensitive_ext(p_cast_id uuid, p_patch jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0193: キャストの住所・電話・振込先（patch＝来たキーだけ更新・null で消す）。管理者・自店の店長。本名・生年月日・マイナンバーは従来の set_cast_sensitive。audit 'set_cast_sensitive'（項目名だけ）
declare
  v_org uuid := public.auth_org_id();
  v_cast record;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select c.id, c.org_id, c.store_id into v_cast from public.casts c where c.id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> v_org then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id())) then raise exception 'forbidden'; end if;
  -- ★259（裁定559-1・決めの問い 259-2＝はい・2026-11-29 23:45）: 店長（自店）でも、退店した人（casts.is_active が false）の機密は上書きできない（読めない人が上書きだけできる形を残さない）。管理者の道は今のまま（住所・電話・振込先）
  if public.auth_role() = 'manager' and not coalesce((select c.is_active from public.casts c where c.id = p_cast_id), false) then raise exception 'forbidden'; end if;
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then raise exception 'bad patch'; end if;
  if exists (select 1 from jsonb_object_keys(p_patch) k where k <> all (array['address','phone','bank_name','bank_branch','bank_account_type','bank_account_no','bank_account_holder_kana'])) then raise exception 'bad key'; end if;
  if exists (select 1 from jsonb_each(p_patch) e where jsonb_typeof(e.value) not in ('string','null')) then raise exception 'bad type'; end if;
  if p_patch ? 'bank_account_type' and coalesce(p_patch->>'bank_account_type', 'ordinary') not in ('ordinary','checking','savings') then raise exception 'bad bank_account_type'; end if;
  if p_patch ? 'bank_account_no' and p_patch->>'bank_account_no' is not null and p_patch->>'bank_account_no' !~ '^[0-9]{1,8}$' then raise exception 'bad bank_account_no'; end if;
  if exists (select 1 from jsonb_each_text(p_patch) e where length(coalesce(e.value, '')) > 200) then raise exception 'too long'; end if;
  insert into public.cast_sensitive (cast_id, org_id, store_id) values (p_cast_id, v_org, v_cast.store_id) on conflict (cast_id) do nothing;
  update public.cast_sensitive t set
    address = case when p_patch ? 'address' then nullif(trim(p_patch->>'address'), '') else t.address end,
    phone = case when p_patch ? 'phone' then nullif(trim(p_patch->>'phone'), '') else t.phone end,
    bank_name = case when p_patch ? 'bank_name' then nullif(trim(p_patch->>'bank_name'), '') else t.bank_name end,
    bank_branch = case when p_patch ? 'bank_branch' then nullif(trim(p_patch->>'bank_branch'), '') else t.bank_branch end,
    bank_account_type = case when p_patch ? 'bank_account_type' then nullif(trim(p_patch->>'bank_account_type'), '') else t.bank_account_type end,
    bank_account_no = case when p_patch ? 'bank_account_no' then nullif(trim(p_patch->>'bank_account_no'), '') else t.bank_account_no end,
    bank_account_holder_kana = case when p_patch ? 'bank_account_holder_kana' then nullif(trim(p_patch->>'bank_account_holder_kana'), '') else t.bank_account_holder_kana end,
    updated_at = now()
  where t.cast_id = p_cast_id;
  -- 値は監査に残さない（項目名だけ＝set_cast_sensitive と同じ流儀）
  perform public.audit_log_write('set_cast_sensitive', 'cast_sensitive:' || p_cast_id::text, null, jsonb_build_object('fields_changed', (select to_jsonb(array_agg(k order by k)) from jsonb_object_keys(p_patch) k)), v_cast.store_id);
end $function$;
revoke execute on function public.set_cast_sensitive_ext(uuid, jsonb) from public, anon;
grant execute on function public.set_cast_sensitive_ext(uuid, jsonb) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

commit;
