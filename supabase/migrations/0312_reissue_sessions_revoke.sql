-- 0312_reissue_sessions_revoke（束 SETUPPW 版 3・12/10 起草・当てない＝合図は相談役・番号 0312 は予約どおり）
--   食い違い 408（スタッフ・キャストの初期パスワードを出し直しても、その人の開いていたログインを終える呼び出しが無い）。
--   今の見込み（SETUPPW night_1210 README 2 節・台帳「121 の本番の読み」11/29）：管理の API でパスワードを替えると、ログインの仕組みがその人のセッションと更新の鍵を消す
--     ＝この関数が消す行は 0 の見込み。それでも、出し直した後に「終えた」事を DB で確かめて監査に残す形にする（見込みに頼らない・0273 と同じ消し方）。
--   中身：新しい関数 1 本（auth_sessions_revoke_reissue(p_kind text, p_id uuid) returns integer・SECURITY DEFINER・search_path=public）。
--     ① 柵（null・役＝owner／manager・デモ不可・自分の会社・店長は自店だけ・相手は在籍中〔0273 は在籍していない人だけ＝逆〕）
--        staff＝役 'staff' の在籍（0215 の出し直しと同じ幅。店長・管理者は 0310 の関数の中で消す）／cast＝在籍中のキャスト（PW再発行と同じ幅）。
--     ② その人の auth のセッションを消す（auth.sessions・refresh_tokens と mfa_amr_claims は on delete cascade）。
--     ③ 消した行が 1 以上の時だけ監査 1 行（'auth_sessions_revoke'・after に kind・消した数・reason 'reissue'）＝0273 と同じ語（監査の画面の辞書 action-label.ts には 0273 の時から無い＝足すかは問い）。
--     ④ 返り＝消したセッションの数（auth の無い人は 0）。
--   呼ぶ所：/api/staff/password-reissue（スタッフ）と /api/cast/invite の reset（キャスト）が updateUserById の後に、押した人のログインで呼ぶ（旗 MIG_0312_APPLIED の後ろ・失敗は出し直しを戻さず warn で返す＝retire と同じ）。
--   翻訳元：0273_auth_sessions_revoke_114.sql（auth_sessions_revoke の柵と消し方）。0273 の関数は 1 字も変えない。
--   二重防御（規約）：1 冒頭の forbidden／2 revoke public, anon・grant authenticated／3 役は auth_role() の直書き／4 お金は動かない／5 cast セルフではない／6 本体の後に audit_log_write。
--   数：関数 +1（0310 の後なら 552→553）・表とポリシーは同じ。検証：ver_0312.sql・事前確認：pre_0312.sql。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.auth_sessions_revoke_reissue(p_kind text, p_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0312（束 SETUPPW 版 3・食い違い 408）: 初期パスワードの出し直しの後に、その人の auth のセッションを消す（在籍中の人だけ・0273 の逆）。
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_demo   boolean;
  v_user   uuid;
  v_store  uuid;
  v_active boolean;
  v_mrole  text;
  v_auth   uuid;
  v_n      integer := 0;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select o.is_demo into v_demo from public.orgs o where o.id = v_org;
  if coalesce(v_demo, false) then raise exception 'forbidden'; end if;
  if p_kind = 'cast' then
    select c.user_id, c.store_id, c.is_active into v_user, v_store, v_active
      from public.casts c where c.id = p_id and c.org_id = v_org;
  elsif p_kind = 'staff' then
    select m.user_id, m.store_id, m.is_active, m.role into v_user, v_store, v_active, v_mrole
      from public.memberships m join public.stores s on s.id = m.store_id
     where m.id = p_id and s.org_id = v_org;
    if v_store is not null and v_mrole is distinct from 'staff' then raise exception 'not staff'; end if;   -- 店長・管理者は 0310 の関数の中で消す
  else
    raise exception 'bad kind';
  end if;
  if v_store is null then raise exception 'not found'; end if;
  if v_role = 'manager' and v_store is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;
  if not v_active then raise exception 'not active'; end if;   -- 在籍していない人は 0273（退店・在籍解除の道）
  if v_user is null then return 0; end if;
  select u.auth_user_id into v_auth from public.users u where u.id = v_user and u.org_id = v_org;
  if v_auth is null then return 0; end if;
  if v_auth = auth.uid() then raise exception 'self'; end if;   -- 自分のセッションは消さない（出し直しの route も自分を出し直さない）
  delete from auth.sessions s where s.user_id = v_auth;
  get diagnostics v_n = row_count;
  if v_n > 0 then
    perform public.audit_log_write('auth_sessions_revoke', p_kind || ':' || p_id::text, null,
      jsonb_build_object('kind', p_kind, 'sessions_deleted', v_n, 'reason', 'reissue'), v_store, null);
  end if;
  return v_n;
end $function$;
revoke execute on function public.auth_sessions_revoke_reissue(text, uuid) from public, anon;
grant execute on function public.auth_sessions_revoke_reissue(text, uuid) to authenticated;

commit;
