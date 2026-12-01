-- kiosk_reissue_revoke_121（食い違い 121 の h2＝決めの問い 121-1・121-1b・121-2・121-3 の答え〔相談役 11/29 23:45・Agoora の承認〕で作り直した形・起草まで＝当てない・番号は未定＝開発の CC が付ける）
--   決め：docs/tmp/bundle_h_1129/RULES_k.md の「決めの問い 63 問の答え」（121-1＝はい＝残る窓は閉じない・121-1b＝要らない・121-2＝はい＝絞 2・121-3＝はい）・台帳 M-29 ②「監査ログに『端末の認証情報を再発行』」。
--   翻訳元：前の起草 docs/tmp/bundle_g_1129/g4_121/kiosk_reissue_revoke_after.sql（md5 6f0519d03783b5192dc3001dee6b458b）から、auth のセッションとリフレッシュトークンを消す 2 文とその件数を外した（＝docs/tmp/bundle_g_1129/g4_121/QUESTIONS_v2.md の A-2 の「絞 2」）。
--           役の柵の式＝本番の今の kiosk_deactivate（写し docs/tmp/live_1129/fn/kiosk_deactivate.sql・md5(prosrc の CR 抜き) bbf16e96a035e8cda95030fea8e0a5c4）と同じ形（前の起草と 1 字も同じ）。
--   中身：新しい関数 1 本（kiosk_reissue_revoke(p_device_id uuid) returns jsonb・SECURITY DEFINER・search_path=public）。① 端末の開いている解除（kiosk_sessions）を終える ② 監査 1 行。返り＝{kiosk_sessions_ended}。
--         auth の表（ログインの仕組み）には触らない。表・列・ポリシー・今ある関数は 1 つも変えない。二重防御＝頭の null の柵・revoke は public と anon・grant は authenticated（と service_role＝今の kiosk_deactivate と同じ ACL）・書く関数＝本体の後に audit_log_write。
--   数：関数 +1・表とポリシーは同じ（前提の数は事前確認と検証に書く＝当てる順で前に別の mig が入れば、その 2 つの数だけ取り直す。この本体は変わらない）。
--   当てた後の本文の md5(prosrc の CR 抜き)＝ac53141aea5b03155e173994c9ad93d2。ACL＝{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}。
--   検証クエリ：kiosk_reissue_revoke_121_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：kiosk_reissue_revoke_121_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
--   当てる順：この mig が先・画面（route と確かめの文）の push が後（逆だと、route が無い関数を呼んで赤い帯が出る＝新しいパスワードは出る）。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.kiosk_reissue_revoke(p_device_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★食い違い 121（decisions_1127「#121 端末の再発行で切る」・台帳 M-29 ②「旧い認証情報は即時無効・監査ログに『端末の認証情報を再発行』」）:
--   決めの問いの答え（相談役 11/29 23:45・Agoora の承認）＝121-1 はい（残る窓は閉じない・確かめの文で「無くした・盗まれた端末は先に『無効化』」と知らせる）・121-2 はい（この関数＝PIN で開いたままの操作担当を閉じる・監査に 1 行・ログインの仕組みの中身には触らない）。
--   「認証情報を再発行」の route（/api/kiosk/provision の reissue）が、端末アカウントのパスワードを替えた直後に、押した人のログインで呼ぶ。
--   ① この端末の開いている解除（kiosk_sessions＝PIN で開いた操作担当・本人セッションの印つきも）を終える ② 監査（だれが・どの端末・終えた件数）＝一覧の語は「端末の認証情報を再発行」。
--   auth（ログインの仕組み）の表には触らない。端末アカウントのログインは、パスワードを替えた時に GoTrue が切る（本番の読み 11/29 19:22）＝発行済みのアクセストークンは期限まで残る（すぐ全部を止めるのは「無効化」）。
--   柵は route の reissue と同じ幅＝オーナー（管理者を含む＝auth_role が owner）と自店の店長・自分の会社の端末だけ・デモの会社は不可。役の式は kiosk_deactivate と同じ形。
--   課金の柵は置かない（kiosk_deactivate と同じ＝支払いが止まった店でも端末を切れる）。端末の行（kiosk_devices）は 1 字も変えない（有効・固定・ロックはそのまま）。
--   2 回目の呼び出しは 0 件で成功（何も壊さない・監査は呼んだ回数だけ残る）。
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_demo boolean;
  v_dev  public.kiosk_devices;
  v_k    integer := 0;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;
  select o.is_demo into v_demo from public.orgs o where o.id = v_org;
  if coalesce(v_demo, false) then raise exception 'forbidden'; end if;   -- デモの会社の端末は共用＝切らせない（route の demoGuardErr と同じ）
  select k.* into v_dev from public.kiosk_devices k
    where k.id = p_device_id and k.org_id = v_org;
  if not found then raise exception 'not found'; end if;
  if v_role = 'manager' and v_dev.store_id is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;   -- 店長は自店の端末だけ

  -- ① 開いている解除を終える（end_reason の CHECK に専用の語は無い＝案と同じ 'relogin'。理由は監査の行で読める）
  update public.kiosk_sessions set ended_at = now(), end_reason = 'relogin'
   where device_id = v_dev.id and ended_at is null;
  get diagnostics v_k = row_count;

  -- ② 監査（行い手＝押した人・audit_log_write が auth.uid() から読む）
  perform public.audit_log_write('kiosk_reissue_revoke', 'kiosk_devices:' || v_dev.id::text, null,
    jsonb_build_object('kiosk_sessions_ended', v_k),
    v_dev.store_id);
  return jsonb_build_object('kiosk_sessions_ended', v_k);
end $function$;
revoke execute on function public.kiosk_reissue_revoke(uuid) from public, anon;
grant execute on function public.kiosk_reissue_revoke(uuid) to authenticated, service_role;   -- kiosk_deactivate と同じ ACL（postgres／authenticated／service_role）。service_role で呼んでも auth_org_id() が null＝'forbidden'

commit;
