-- 0352_role_words_cleanup（12/16 夜・開発の CC・下書き＝当てない・当てるのは相談役が全文を読んで合図した後・番号は仮＝当てる便で振り直す）
--   中身（相談役 12/16 の 2・夜便 N5「owner_transfer と役割の字の片づけ（黄 17 関数・0194:178）」）：
--     ★1 owner_transfer(uuid) を消す（drop function）。画面から呼ぶ道は便 5（3a8b59f5・本番）で 0（verify:nox-role-words の「知っている赤」・g17(319-2)）。
--     ★2 set_membership_role（同じ署名・create or replace＝ACL 不変）から、通らない admin の行を 1 行消す（本番の定義の 28 行目＝0194 の 178 行目と同じ字）。
--   黄 17 関数の残り 16 本は、この下書きでは触らない（比べの字に 'admin' が残るだけで動きは変わらない＝1 本ずつ作り直すと差が大きい）。一覧は 当てる形_シフトの数の便_1217.md の 6 節。
--   翻訳元：本番の pg_get_functiondef（12/16 19:4x に読んだ・set_membership_role md5(prosrc) 16fcc87e5ab92176302ae4b6a730abb7・owner_transfer 2353cde93c5650cbb413dc52e0465d30）。
--   数：関数 584 → 583（−1）・表 144・ポリシー（public）156＝変わらない。
--   二重防御：set_membership_role は冒頭の null guard・forbidden の判定とも元のまま。ACL は create or replace で変わらない（念のため revoke／grant を書き直す＝元と同じ）。
--   古い画面で壊れる所：無い。owner_transfer は便 5 で画面から外れた（本番 3a8b59f5）。set_membership_role の動きは変わらない（消すのは通らない行）。
--   柵の検査：verify:nox-role-words の KNOWN_RED（owner_transfer）は当てた後に「関数が無い」で緑になる形に直す（当てた後の pin の洗い）。verify:nox-grants の関数の数の pin 584→583。
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：S2/検証_0352_role_words_cleanup.sql
begin;
set local lock_timeout = '10s';
-- ═══ ★1 owner_transfer を消す ═══
drop function public.owner_transfer(uuid);
-- ═══ ★2 set_membership_role（通らない admin の行を消す）═══
CREATE OR REPLACE FUNCTION public.set_membership_role(p_membership_id uuid, p_new_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★28 0175 v2（裁定425 候補・R-8）: 役割の変更＝staff／manager／admin。管理者の付与・解除はオーナー本人（auth_role_raw）だけ・staff↔manager はオーナーか管理者（auth_role()='owner'）。
--   owner／cast は対象外（オーナーの変更は owner_transfer・キャストは cast_*）。自分の役割は変えない。audit 'set_membership_role'（by_role＝本来の役割）。既存 staff_change_role（staff↔manager）は不変
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_raw  text := public.auth_role_raw();
  v_row  public.memberships;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if v_role <> 'owner' then raise exception 'forbidden'; end if;                                       -- owner か admin（auth_role は admin→owner）
  if p_new_role not in ('staff','manager','owner') then raise exception 'bad role'; end if;   -- ★0193: 管理者（owner）への変更／管理者からの変更も ★0194: admin は受けない（CHECK からも外した）
  select m.* into v_row
  from public.memberships m
  join public.stores s on s.id = m.store_id
  where m.id = p_membership_id and s.org_id = v_org;
  if not found then raise exception 'not found'; end if;
  if v_row.role not in ('staff','manager','owner') then raise exception 'bad target'; end if;   -- ★0193: owner も対象（cast は対象外） ★0194: admin の行は無い（本番 0 行・CHECK から外した）
  if (p_new_role = 'owner' or v_row.role = 'owner') and v_raw <> 'owner' then raise exception 'forbidden'; end if;   -- ★0193: 管理者の任命・解除は管理者（owner）だけ
  perform pg_advisory_xact_lock(hashtext('nox-owner:' || v_org::text));   -- ★0193: 2 人が互いを同時に下げる抜けを防ぐ（org 単位）
  if v_row.role = 'owner' and p_new_role <> 'owner' and not exists (select 1 from public.memberships m join public.stores s on s.id = m.store_id where s.org_id = v_org and m.role = 'owner' and m.is_active and m.id <> v_row.id) then raise exception 'last owner'; end if;
  -- ★0352（12/16 夜・下書き）: ここに在った「admin への任命・解除はオーナーだけ」の 1 行を消した＝0194 で admin は CHECK から外れ、p_new_role も対象も admin を受けない（上の 'bad role'・'bad target'）ので通らない行だった（役割の字の柵 verify:nox-role-words の黄）
  if v_row.id = public.auth_membership_id() then raise exception 'self'; end if;
  if v_row.role = p_new_role then raise exception 'no change'; end if;
  update public.memberships set role = p_new_role where id = p_membership_id;
  if p_new_role = 'owner' or v_row.role = 'owner' then   -- ★0193: 管理者の増減は既存の管理者全員に知らせる
  -- 既存の管理者全員へ（管理者がいる店ごとに 1 件・宛先 'owners'＝管理者だけが読む）
  insert into public.notices (org_id, store_id, title, body, audience, pinned, created_by)
  select v_org, x.store_id, '管理者の変更', (select coalesce(u.name, '') from public.users u where u.id = v_row.user_id) || ' さんの役割が ' || case v_row.role when 'owner' then '管理者' when 'manager' then '店長' when 'staff' then 'スタッフ' else v_row.role end || ' から ' || case p_new_role when 'owner' then '管理者' when 'manager' then '店長' when 'staff' then 'スタッフ' else p_new_role end || ' に変わりました', 'owners', false, (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active)
    from (select distinct m.store_id from public.memberships m join public.stores s on s.id = m.store_id where s.org_id = v_org and m.role = 'owner' and m.is_active) x;
  end if;
  perform public.audit_log_write('set_membership_role', 'memberships:' || p_membership_id::text,
    jsonb_build_object('role', v_row.role), jsonb_build_object('role', p_new_role, 'by_role', v_raw), v_row.store_id);
end $function$;
revoke execute on function public.set_membership_role(uuid, text) from public, anon;
grant execute on function public.set_membership_role(uuid, text) to authenticated, service_role;
commit;
