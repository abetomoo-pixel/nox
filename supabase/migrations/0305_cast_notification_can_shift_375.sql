-- 0305_cast_notification_can_shift_375（番号＝台帳 6478 の予約（相談役 12/9・0305＝375 の DB 側）・12/10 に begin〜commit で包んだ（本文と md5 は版 1 と同じ）・【重大】375 の DB 側・12/9 起草・当てない＝合図は相談役・R195 の束に同乗）
--   元の紙：docs/tmp/plan_1203/SM/v4_1209/remain_3_1209.md の 3 節（375 の残り＝DB の 1 か所）。決め＝SM 版 1 の「決めてほしい 3」（cast_notification_create にも can_shift の柵・推奨＝入れる）が台帳 597 で推奨の側（SM/v2_1208/README_SM_v2_1208.md:44）。
--   中身：cast_notification_create を、スタッフ（auth_role()='staff'）はシフトの許可（memberships.can_shift＝auth_staff_can_shift()）がある人だけにする。許可の無いスタッフは 'forbidden'。
--     owner・自店 manager・can_shift のスタッフは今のまま（6 種の kind とも）。cast・org 外・他の店は今のまま 'forbidden'。
--     断りの順（後）：forbidden（org なし・役）→ forbidden（許可の無いスタッフ）→ bad kind → bad body → forbidden（org 外のキャスト）→ forbidden（他の店）。
--   翻訳元：supabase/migrations/0176_people_line.sql:899-922（後の mig に定義なし＝grep `cast_notification_create` は 0176 だけ・0198:657 は表の FK だけ）＝本番の今の本文。
--     12/10 に頭 297a2595 で確かめ直した：0290〜0296 に定義なし（auth_staff_can_shift＝0022・memberships.can_shift も 0290〜0296 で触れていない）。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝5c453f0eaad808112e97230fe45f1e38（0176 の本文と 11/29 の本番の控え docs/tmp/live_1129/fn/cast_notification_create.sql・functions_index.txt:73 が同じ値）。
--     当てた後の md5＝md5.json の after（この置き場のファイルから本文を切り出して数えた値）。本文に足したのは 0176:910 の次の 3 行だけ（印 '★食い違い 375'・番号を印に入れない＝番号が替わっても md5 は変わらない）。
--   変えない物：署名 (p_cast_id uuid, p_kind text, p_body text, p_ref text DEFAULT NULL)・戻り uuid・SECURITY DEFINER・search_path public・kind の 6 種・body の 500 字・ref の 120 字・
--     insert の列と値・created_by の式・ACL（0176:921-922＝revoke public, anon／grant authenticated・下に同じ 2 行を書き直す＝結果は同じ・service_role の既定 grant も残る）・数（関数・表・ポリシー）。
--     監査：元の関数は audit_log_write を呼ばない（0176 のまま）＝この mig でも足さない（直す所以外を変えない・規約 6 との差は README の「確かめていない事」に書いた）。
--   取引の文：begin〜commit の 1 組（CLAUDE.md の単一トランザクション・12/10 に足した＝版 1 は台本が包む形だった）。begin の直後に set local lock_timeout = '10s'（0304 と同じ値）。
--     試走の台本（night_1210/trial_0305_1210.mjs）は begin と commit の間だけを切り出して自分の取引で流す（0304 と同じ形）。
--   事前確認＝m0305_375_1209/pre_0305.sql・検証クエリ＝m0305_375_1209/ver_0305.sql（12/10 も同じ物を使う）（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）。
--   適用後は ver の md5 の行で本文を確かめる（"Success" の表示だけを信用しない）。
begin;
set local lock_timeout = '10s';
select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明

-- ═══ cast_notification_create（0176:899-922 の本文の上・足したのは '★食い違い 375' の 3 行）═══
CREATE OR REPLACE FUNCTION public.cast_notification_create(p_cast_id uuid, p_kind text, p_body text, p_ref text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★5 0176（SH-UI-b 0176 行き (d)・裁定413 の相手への通知）: キャスト 1 人あての通知（確定シフトの追加／外し・基本の働き方の変更・差し戻し）。owner／自店 manager／staff（can_shift）。/mine が読む（read_at）。LINE push は route（P176）
declare
  v_org uuid := public.auth_org_id();
  v_cast record; v_id uuid;
begin
  if v_org is null or public.auth_role() not in ('owner','manager','staff') then raise exception 'forbidden'; end if;
  -- ★食い違い 375（12/9・台帳 597＝推奨の側）: スタッフはシフトの許可（memberships.can_shift＝auth_staff_can_shift()）がある人だけ。許可の無いスタッフは forbidden（kind を問わない）。
  --   シフトの画面の柵（/shift＝staff は can_shift の時だけ）と LINE の route の柵（SM）と同じ向き。owner／manager は今のまま。
  if public.auth_role() = 'staff' and public.auth_staff_can_shift() is not true then raise exception 'forbidden'; end if;
  if p_kind is null or p_kind not in ('shift_added','shift_removed','shift_changed','shift_proposed','availability_changed','other') then raise exception 'bad kind'; end if;
  if p_body is null or length(trim(p_body)) = 0 or length(p_body) > 500 then raise exception 'bad body'; end if;
  select id, org_id, store_id into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> v_org then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner' or v_cast.store_id = public.auth_store_id()) then raise exception 'forbidden'; end if;
  insert into public.cast_notifications (org_id, store_id, cast_id, kind, body, ref, created_by)
  values (v_org, v_cast.store_id, p_cast_id, p_kind, trim(p_body), left(p_ref, 120), (select id from public.users where auth_user_id = auth.uid() and is_active))
  returning id into v_id;
  return v_id;
end $function$;
revoke execute on function public.cast_notification_create(uuid, text, text, text) from public, anon;
grant execute on function public.cast_notification_create(uuid, text, text, text) to authenticated;

commit;
