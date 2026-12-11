-- 0310_manager_password_reissue（束 SETUPPW 版 3・12/10 起草・当てない＝合図は相談役・番号 0310 は予約どおり）
--   食い違い 90／407（裁定597・台帳 :6535・Agoora 12/8「メールの無い店長・管理者の初期パスワードを、オーナーと管理者が出し直せる（自分は不可）」）。
--   元：SETUPPW 版 1 の取り置き（v1_1209/hold_90_not_in_SETUPPW/0310_manager_password_reissue.sql）を 90 の決めに合わせて直した。
--   中身：新しい関数 1 本（staff_password_reissue_manager_note(p_membership_id uuid) returns uuid・SECURITY DEFINER・search_path=public）。
--     ① 柵（null・役＝owner〔auth_role は管理者も owner を返す＝オーナーと管理者〕・デモ不可・自分の会社・相手は在籍中の店長か管理者・メール無し・自分は不可）
--     ② その人の auth のセッション（auth.sessions）を消す（refresh_tokens・mfa_amr_claims は on delete cascade＝0273:5 と同じ）＝408 と同じ扱いを店長・管理者にも
--     ③ 監査 1 行（action は 0215 と同じ 'staff_password_reissue'・after に相手の役と消したセッションの数）
--     ④ 返り＝その人の auth の id（route が同じ人のパスワードを変え、app_metadata.must_change_password=true を立てる＝0215 と同じ「先に記録」）。
--   取り置きとの差：相手の役 'manager' だけ → 'manager'・'admin'（断りの語は 'not manager' のまま）／自分を断る行を足した（'self'）／監査の role は相手の役。
--   翻訳元：0215_staff_password_reissue.sql:12-41（staff_password_reissue_note）＋0273_auth_sessions_revoke_114.sql:58-64（セッションの消し方）＋0266:40（users を自社で引く）。
--   変えない物：0215 の関数・表・列・ポリシー・ほかの関数は 1 つも変えない。課金の柵は置かない（0215 と同じ＝ログインの回復）。
--   二重防御（規約）：1 冒頭の forbidden／2 revoke public, anon・grant authenticated／3 役は auth_role() の直書き（owner）／4 お金は動かない／5 cast セルフではない／6 本体の後に audit_log_write 1 回。
--   数：関数 +1（551→552）・表 137・ポリシー 158 は同じ（前に別の mig が入れば pre と ver の数の行だけ取り直す）。
--   検証クエリ：ver_0310.sql（1 行目は貼り先証明 select 'nox-project-proof', count(*) from public.orgs）。事前確認：pre_0310.sql（NG の行が 0 なら当ててよい）。
--   当てる順：この mig が先 → client（旗 MIG_0310_APPLIED false のまま）→ 検証の全行 ok の後に旗を true にする便。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.staff_password_reissue_manager_note(p_membership_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0310（束 SETUPPW 版 3・食い違い 90／407）: route（/api/staff/password-reissue の target manager）が押した人のログインで呼び、返った auth の ID のパスワードだけを変える。
--   幅＝オーナーと管理者（auth_role が owner）だけ・自社の在籍中の店長か管理者・メール無し（合成の @o-….nox.local）だけ・自分は不可。セッションを消してから監査（呼んだ回数だけ残る）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_demo boolean;
  v_m    public.memberships;
  v_u    public.users;
  v_n    integer := 0;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;   -- 店長・スタッフ・キャストは断る（店長が店長を出し直す道は作らない）
  select o.is_demo into v_demo from public.orgs o where o.id = v_org;
  if coalesce(v_demo, false) then raise exception 'forbidden'; end if;   -- デモの会社は断る（route の demoGuardErr と同じ）
  select m.* into v_m from public.memberships m join public.stores s on s.id = m.store_id
    where m.id = p_membership_id and s.org_id = v_org;   -- memberships に org_id は無い＝店で会社を見る（0215 と同じ）
  if v_m.id is null then raise exception 'not found'; end if;
  if v_m.role not in ('manager', 'admin') or not v_m.is_active then raise exception 'not manager'; end if;
  select u.* into v_u from public.users u where u.id = v_m.user_id and u.org_id = v_org;
  if v_u.id is null or not v_u.is_active or v_u.auth_user_id is null then raise exception 'not found'; end if;
  if v_u.auth_user_id = auth.uid() then raise exception 'self'; end if;   -- 自分は不可（自分は「パスワードを変える」から）
  if lower(coalesce(v_u.email, '')) !~ '@o-[0-9a-f]{8}\.nox\.local$' then raise exception 'has email'; end if;   -- メールのある人は本人が「パスワードをお忘れの方」から
  delete from auth.sessions s where s.user_id = v_u.auth_user_id;   -- 出し直した後に古いセッションを残さない（0273 と同じ消し方）
  get diagnostics v_n = row_count;
  perform public.audit_log_write('staff_password_reissue', 'memberships:' || v_m.id::text, null,
    jsonb_build_object('user_id', v_u.id, 'must_change', true, 'role', v_m.role, 'sessions_deleted', v_n), v_m.store_id);
  return v_u.auth_user_id;
end $function$;
revoke execute on function public.staff_password_reissue_manager_note(uuid) from public, anon;
grant execute on function public.staff_password_reissue_manager_note(uuid) to authenticated;

commit;
