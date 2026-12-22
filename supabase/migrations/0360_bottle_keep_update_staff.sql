-- 0360_bottle_keep_update_staff_draft（ボトルキープを直せる人・便 5・12/22・開発の CC・当てない＝合図は相談役・試走もしない）
--   Agoora の決め（相談役 12/22）案 2：レジ＋顧客の権限のあるスタッフも、自店の残量・棚・タグ名を直せる。状態・期限・メモ・ボトル名は店長以上のまま。会計前の行はだれも直せない。キャストとレジだけのスタッフには広げない。
--   翻訳元：本番の今の本文（最後に作ったのは supabase/migrations/0253_audit_scrub_reservation_keep.sql:634〜・pg_get_functiondef で 12/22 に読んだ・0253 と 1 字も同じ）。BANZEN からの翻訳は無い。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝984cd9c1185c93ac72eb768fdea13c6a・当てた後＝f7de851b816be5ae308cb4483a0466b6。
--   足した行（どの行にも ★0360・6 行・今の行は変えていない＝印のある行を取ると、関数の頭も本文も土台と 1 字も違わない）：
--     (a) 宣言 v_staff。 (b) v_staff＝役が staff・自店の行・auth_staff_can_register・auth_staff_can_crm の全部。 (c) 権限の if に「or v_staff」。
--     (d) 会計前の行は 'keep pending'（役の照らしの後＝権限の無い人には今までどおり 'forbidden'）。
--     (e) スタッフが状態を替えると 'keep status manager only'。 (f) スタッフが期限・メモ・ボトル名を今の値と違う値で送ると 'keep fields manager only'。
--   変えない所：引数・返す形・匿名化の断り・監査の書き方・null のタグ名は据え置き・課金の柵と出勤の柵（この関数には今も無い）。
--   当てた後に変わる動き：伝票の［明細を消す］（register-board の removeLine）は、消す前に会計前のキープをこの関数で removed にしている。店長以上でもこの送りは 'keep pending' になる（画面は断りを無視する）。
--     続けて呼ぶ check_remove_line が会計前の行を消すので、明細は今までどおり消せる。違いは、店長以上の時に「返却」の行が残らず、行ごと消える事（スタッフは今もこの形）。便 5 で、この送りを画面から外す。
--   関数・表・ポリシーの数は変わらない（589／146／164）。ACL も変わらない（anon なし）。
-- 検証クエリ（当てた後・読むだけ）：S2/検証_0360_bottle_keep_update_staff_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0360_bottle_keep_update_staff_draft_役.sql。
begin;

do $pre$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'bottle_keep_update') is distinct from '984cd9c1185c93ac72eb768fdea13c6a' then
    raise exception '0360: bottle_keep_update の土台が違う（md5）';
  end if;
end $pre$;

-- ═══ bottle_keep_update（0253 の本文の上・★0360 の行だけ足した）═══
CREATE OR REPLACE FUNCTION public.bottle_keep_update(p_id uuid, p_remaining_pct integer, p_expires_on date, p_shelf_no text, p_status text, p_note text, p_bottle_name text DEFAULT NULL::text, p_tag_label text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_row  public.bottle_keeps;
  v_fields text[];   -- ★0253: 変わる個人の欄（タグ名・メモ・ボトル名）の名前
  v_staff  boolean;   -- ★0360: レジと顧客の両方の権限があるスタッフで、自店の行か
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if p_status is null or p_status not in ('active','empty','removed') then raise exception 'bad status'; end if;
  if p_remaining_pct is not null and (p_remaining_pct < 0 or p_remaining_pct > 100) then
    raise exception 'bad remaining';
  end if;
  if p_bottle_name is not null and length(p_bottle_name) > 60 then raise exception 'bad bottle_name'; end if;   -- ★17 0153（305-6）
  if p_tag_label is not null and length(p_tag_label) > 60 then raise exception 'bad tag_label'; end if;   -- ★22 0175 v2（裁定419）: null＝変えない（旧 client の互換）・空＝消す

  select * into v_row from public.bottle_keeps where id = p_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;
  v_staff := coalesce(v_role = 'staff' and v_row.store_id = public.auth_store_id() and public.auth_staff_can_register() and public.auth_staff_can_crm(), false);   -- ★0360（Agoora の決め 案 2・12/22）: 残量・棚・タグ名を直せるスタッフ（読める範囲 0255 と同じ自店だけ）

  if not (v_role = 'owner'
          or v_staff   -- ★0360
          or (v_role = 'manager' and v_row.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_row.status = 'pending' then raise exception 'keep pending'; end if;   -- ★0360: 会計前の行は、だれも直せない（会計で保管中になる・明細や伝票の取消で消える）
  if v_staff and p_status is distinct from v_row.status then raise exception 'keep status manager only'; end if;   -- ★0360: 状態（飲み切り・処分）は店長以上
  if v_staff and (p_expires_on is distinct from v_row.expires_on or p_note is distinct from v_row.note or nullif(trim(coalesce(p_bottle_name, '')), '') is distinct from v_row.bottle_name) then raise exception 'keep fields manager only'; end if;   -- ★0360: 期限・メモ・ボトル名は店長以上（今の値と同じなら通す＝ボトル名は下の update と同じ式で比べる）

  -- ★0253（#205 の残り）: 変わる個人の欄の名前（書いた後の値＝下の update と同じ式・今の行と is distinct from の物だけ）
  v_fields := array_remove(array[
    case when (case when p_tag_label is null then v_row.tag_label else nullif(trim(p_tag_label), '') end) is distinct from v_row.tag_label then 'tag_label' end,
    case when p_note is distinct from v_row.note then 'note' end,
    case when nullif(trim(coalesce(p_bottle_name, '')), '') is distinct from v_row.bottle_name then 'bottle_name' end], null);
  -- ★0253（11/28 15:25 の決め 7）: 匿名化済みのお客様のキープは、タグ名・メモ・ボトル名を今と違う値にする呼び出しだけ断る（状態・残量・期限・棚は通す＝棚の実物の処分は続けられる）
  if cardinality(v_fields) > 0 and exists (select 1 from public.customers cu where cu.id = v_row.customer_id and cu.anonymized_at is not null) then raise exception 'anonymized'; end if;

  update public.bottle_keeps
     set remaining_pct = p_remaining_pct, expires_on = p_expires_on,
         shelf_no = p_shelf_no, status = p_status, note = p_note,
         bottle_name = nullif(trim(coalesce(p_bottle_name, '')), ''),   -- ★17 0153: 末尾 ',' を足して 1 列
         tag_label = case when p_tag_label is null then tag_label else nullif(trim(p_tag_label), '') end   -- ★22 v2: タグ名（null＝据え置き）
   where id = p_id;

  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査にタグ名・メモ・ボトル名の値を書かない＝行から個人の鍵を引き、変わった欄の名前だけ fields に
  perform public.audit_log_write('bottle_keep_update', 'bottle_keeps:' || p_id::text, to_jsonb(v_row) - array['tag_label','note','bottle_name'],
    (select (to_jsonb(b) - array['tag_label','note','bottle_name']) || jsonb_build_object('fields', to_jsonb(v_fields)) from public.bottle_keeps b where b.id = p_id), v_row.store_id);
end $function$;

-- ACL は CREATE OR REPLACE で変わらない（今のまま：postgres・authenticated・service_role）。念のため同じ形を書き直す。
revoke execute on function public.bottle_keep_update(uuid, integer, date, text, text, text, text, text) from public, anon;
grant execute on function public.bottle_keep_update(uuid, integer, date, text, text, text, text, text) to authenticated;
commit;
