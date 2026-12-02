-- staff_auth_unban_111（食い違い 111「再雇用でログインの止めを外せなかったとき、直す道が無い」・起草まで＝当てない・番号 0266 は仮＝開発の CC が付ける）
--   翻訳元：本番の今の staff_password_reissue_note（写し docs/tmp/live_1129/fn/staff_password_reissue_note.sql）の柵の形（役・デモ・店で会社を見る・店長は自店）と、
--           staff_reactivate（写し docs/tmp/live_1129/fn/staff_reactivate.sql）の幅（オーナーは全員・店長は自店のスタッフだけ＝0226・#113）。
--   中身：新しい関数 1 本（staff_auth_unban_note(p_membership_id uuid) returns uuid・SECURITY DEFINER・search_path=public）。
--         ① 柵（null・役・デモ・自分の会社・幅・対象はスタッフか店長・在籍中）② 監査 1 行（staff_auth_unban）③ 返り＝その人の auth の ID（auth の無い人は null＝監査を書かない）。
--         ログインの止めを外す本体（auth の表）は route（/api/auth/retire の unban）が admin で行う＝この関数は auth に触らない。表・列・ポリシー・今ある関数は 1 つも変えない。
--   なぜ：今の route の unban は、押した人が店長でも他店の在籍中の人を外せる（route は会社と在籍しか見ない）・監査が残らない（audit_log_write は内部専用で route から呼べない）。
--         画面に「ログインの止めを外し直す」を足す（patch 111_client）ので、外す前に DB で柵と監査を通す（パスワードの出し直しと同じ形＝先に記録）。
--   二重防御：頭の null の柵・revoke は public と anon・grant は authenticated（スタッフの関数と同じ ACL）・本体の後に audit_log_write。課金の柵は置かない（下の問い 111-3）。
--   数：関数 +1（534→535 の見込み）・表とポリシーは同じ（134・152）。前に別の mig が入れば、事前確認と検証の数だけ取り直す（本体は変わらない）。
--   検証クエリ：staff_auth_unban_111_verify.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs …・各行 k, v, ok）。
--   事前確認：staff_auth_unban_111_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
--   当てる順：この mig が先・route の patch（111_route）の push が後（逆だと再雇用の unban が「関数が無い」で 409 になり、ログインの止めが外れない）。画面の patch（111_client）は mig と関係なく積める。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.staff_auth_unban_note(p_membership_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★食い違い 111（2026-12-01 起草）: ログインの止め（auth の ban）を外す前の柵と監査。route（/api/auth/retire の unban・kind staff）が押した人のログインで呼び、返った auth の ID だけを外す。
--   幅＝staff_reactivate と同じ（オーナーと管理者＝auth_role が owner は会社の全員・店長は自店のスタッフだけ）。在籍中の人だけ（在籍していない人の止めは外さない＝route の 'still inactive' と同じ）。
--   何度呼んでも同じ（監査は呼んだ回数だけ残る）。auth の無い人（招待前など）は null を返し、監査を書かない（外す物が無い）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_demo boolean;
  v_m    public.memberships;
  v_u    public.users;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select o.is_demo into v_demo from public.orgs o where o.id = v_org;
  if coalesce(v_demo, false) then raise exception 'forbidden'; end if;   -- デモの会社は外させない（route の demoGuardErr と同じ）
  select m.* into v_m from public.memberships m join public.stores s on s.id = m.store_id
    where m.id = p_membership_id and s.org_id = v_org;   -- memberships に org_id は無い＝店で会社を見る
  if v_m.id is null then raise exception 'not found'; end if;
  if not (v_role = 'owner' or (v_role = 'manager' and v_m.store_id = public.auth_store_id() and v_m.role = 'staff')) then raise exception 'forbidden'; end if;   -- 0226（#113）と同じ幅
  if v_m.role not in ('staff','manager') then raise exception 'bad target'; end if;
  if not v_m.is_active then raise exception 'still inactive'; end if;   -- 先に再雇用（staff_reactivate）
  select u.* into v_u from public.users u where u.id = v_m.user_id and u.org_id = v_org;
  if v_u.id is null then raise exception 'not found'; end if;
  if v_u.auth_user_id is null then return null; end if;

  perform public.audit_log_write('staff_auth_unban', 'memberships:' || v_m.id::text, null,
    jsonb_build_object('user_id', v_u.id),
    v_m.store_id);
  return v_u.auth_user_id;
end $function$;
revoke execute on function public.staff_auth_unban_note(uuid) from public, anon;
grant execute on function public.staff_auth_unban_note(uuid) to authenticated;

commit;
