-- 0273_auth_sessions_revoke_114（束 L・食い違い 114・裁定573-6＝退店・在籍解除でセッションを消す〔裁定436 ①c〕。起草まで＝当てない）
--   翻訳元：形は 0266_staff_auth_unban_111.sql の staff_auth_unban_note（柵＝null・役・デモ・自分の会社・幅・監査 1 行・押した人のログインで route が呼ぶ）。
--   中身：新しい関数 1 本（auth_sessions_revoke(p_kind text, p_id uuid) returns integer・SECURITY DEFINER・search_path=public）。
--         ① 柵（null・役＝owner／manager・デモ不可・自分の会社・店長は自店だけ・在籍していない人だけ・ほかに有効な役が無い人だけ）
--         ② その人の auth のセッション（auth.sessions）を消す（auth.refresh_tokens と auth.mfa_amr_claims は外部キーの on delete cascade で一緒に消える＝本番 12/3 18:12 に読んだ）
--         ③ 監査 1 行（auth_sessions_revoke・消した数）。返り＝消したセッションの数（auth の無い人は 0・監査なし）。
--   route（/api/auth/retire の ban）が ban の後に押した人のログインで呼ぶ（patch L_client）。出し済みのアクセストークン（JWT・本番の期限は 1,440 分＝24 時間＝台帳 6820）は期限まで PostgREST に通る＝中の操作は auth_org_id・auth_role が在籍中の所属を見るので止まる（0005:63-69・0175:3979・退店／解除は所属を外す＝0228:73・200）。版 2（12/4）＝この注の字だけ直した（関数の本文は版 1 と同じ）。
--   二重防御：頭の null の柵・revoke は public と anon・grant は authenticated（0266 と同じ ACL）・本体の後に audit_log_write。課金の柵は置かない（退店は課金の状態に依らず通す）。
--   数：関数 +1（535→536）・表とポリシーは同じ（134・152）。postgres は auth.sessions に DELETE の権限がある（has_table_privilege＝true・本番 12/3 18:12）。
--   検証クエリ：0273_auth_sessions_revoke_114_ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・各行 k, v, ok）。
--   事前確認：0273_auth_sessions_revoke_114_pre.sql（返りが貼り先証明の 1 行と info の行だけなら当ててよい）。
--   当てる順：この mig が先・画面と route の patch の push が後（逆だと route の呼び出しが「関数が無い」で警告になり、セッションは消えない＝ban は今のまま効く）。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.auth_sessions_revoke(p_kind text, p_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0273（食い違い 114・裁定573-6）: 退店（cast）・在籍解除（staff）の後に、その人の auth のセッションを消す。route（/api/auth/retire の ban）が押した人のログインで呼ぶ。
--   幅＝cast_leave／staff_deactivate と同じ（オーナーと管理者＝会社の全員・店長は自店だけ）。在籍していない人・ほかに有効な役（兼務）が無い人だけ。何度呼んでも同じ（監査は消した時だけ）。
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_demo   boolean;
  v_user   uuid;
  v_store  uuid;
  v_active boolean;
  v_auth   uuid;
  v_n      integer := 0;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select o.is_demo into v_demo from public.orgs o where o.id = v_org;
  if coalesce(v_demo, false) then raise exception 'forbidden'; end if;   -- デモの会社は失効操作をしない（route の demoGuardErr と同じ）
  if p_kind = 'cast' then
    select c.user_id, c.store_id, c.is_active into v_user, v_store, v_active
      from public.casts c where c.id = p_id and c.org_id = v_org;
  elsif p_kind = 'staff' then
    select m.user_id, m.store_id, m.is_active into v_user, v_store, v_active
      from public.memberships m join public.stores s on s.id = m.store_id
     where m.id = p_id and s.org_id = v_org;   -- memberships に org_id は無い＝店で会社を見る（0266 と同じ）
  else
    raise exception 'bad kind';
  end if;
  if v_store is null then raise exception 'not found'; end if;
  if v_role = 'manager' and v_store is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;
  if v_active then raise exception 'still active'; end if;   -- 退店・在籍解除の前に呼ばれた＝逆順の誤用（route の ban と同じ）
  if v_user is null then return 0; end if;   -- ログインしない源氏名だけの行
  if exists (select 1 from public.memberships m where m.user_id = v_user and m.is_active)
     or exists (select 1 from public.casts c where c.user_id = v_user and c.is_active) then
    raise exception 'other active role';   -- 兼務の片方だけ（もう片方のログインは続く＝消さない）
  end if;
  select u.auth_user_id into v_auth from public.users u where u.id = v_user and u.org_id = v_org;
  if v_auth is null then return 0; end if;   -- 招待前・LINE だけの人
  delete from auth.sessions s where s.user_id = v_auth;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    perform public.audit_log_write('auth_sessions_revoke', p_kind || ':' || p_id::text, null,
      jsonb_build_object('kind', p_kind, 'sessions_deleted', v_n), v_store, null);
  end if;
  return v_n;
end $function$;
revoke execute on function public.auth_sessions_revoke(text, uuid) from public, anon;
grant execute on function public.auth_sessions_revoke(text, uuid) to authenticated;

commit;
