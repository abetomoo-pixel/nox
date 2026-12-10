-- 0311_ops_org_set_tester（束 OPSTESTER v1・12/9 起草・当てない＝合図は相談役・番号 0311 は頼みの指定（予約済み）＝台帳の本文は開発の CC が門の後に〔教訓70〕）
--   中身：新しい関数 1 本（ops_org_set_tester(p_ops uuid, p_org uuid, p_tester boolean) returns void・SECURITY DEFINER・search_path=public・service_role 専用）。
--     運営の管理者が、作った後の会社にテスターの印を付ける／外す。印の正は org_billing（status 'active' かつ stripe_subscription_id が null＝テスター＝0202a:134-135 の ops_org_list の分け方）。
--     付ける＝status を 'active' に（trial_ends_at は触らない）。外す＝status を 'trialing'・trial_ends_at を 今＋1 か月（0202a:197 の ops_org_create と同じ式 now() + interval '1 month'）。
--   翻訳元：supabase/migrations/0202a_ops_v1.sql:166-211（ops_org_create の p_tester・'bad tester'・org_billing の 2 つの値）・:213-235（ops_org_set_agency_code の型＝demo・変わらなければ書かない・運営の監査だけ）
--           ＋ supabase/migrations/0209_ops_operator_admin.sql:31-39（ops_admin_ok＝管理者だけ）・:144-178（ops_operator_set_active の型＝原則 7・行をロックしてから見る・同じ値は return）。
--           後の mig に ops_admin_ok・ops_audit_write・ops_org_create の定義なし（grep `FUNCTION public.ops_admin_ok` は 0209 だけ・ops_audit_write／ops_org_create は 0202a だけ）。
--   柵（上から順）：
--     1 運営の管理者だけ（ops_admin_ok・担当 ops_support・止めた人・null・店の人は 'forbidden'）
--     2 p_tester null は 'bad tester'（原則 7・0202a:183 と同じ語）
--     3 会社が無い（p_org null を含む）＝'not found'・デモ＝'demo'（0202a:224-225 と同じ語）・名前が NOX-VERIFY で始まる＝'tester verify org'（f0 の常設の会社の課金を変えない）。NOX-CHECK- は通す（確かめ用に運営が作る会社）。
--     4 org_billing の行をロック（for update）。行が無い＝'tester no billing'。
--     5 付ける：既にテスター＝何もしない（監査も書かない）／定期の契約がある＝'tester has subscription'／'trialing'（期限切れを含む）・'inactive' だけ通す・'past_due'／'canceled'＝'tester billing state'
--       外す：定期の契約がある＝'tester has subscription'／既に 'trialing'＝何もしない／テスターでない（inactive・past_due・canceled）＝'tester not tester'
--     6 書いた時だけ監査 1 回（ops_audit_write・action 'ops.org.tester'・前と後に tester・status・trial_ends_at・運営の監査だけ＝p_store_side false）
--   断りの語は 'tester …' で始める（lib/nox/ops/labels.ts の opsErrJa は部分一致・長い順＝今ある 'demo'・'not found'・'accepted'・'forbidden' を含まない形）。
--   変えない物：0202a の ops_org_create・ops_org_list（一覧の札の分け方）・0087 の billing_writable_of・org_billing の列・制約・トリガ・ポリシー・ほかの関数の ACL。
--   二重防御（ops_* の前例にそろえた・違える所）：
--     1 冒頭の柵は auth_org_id() ではなく ops_admin_ok(p_ops)（route が admin＝service_role で呼ぶ＝auth_org_id() は常に null・運営者は店の会社に属さない＝0202a の ops_* と同じ）
--     2 revoke all from public, anon, authenticated, service_role → grant execute to service_role（0202a:210-211・0209 の 7 本と同じ。authenticated に grant しない＝店のオーナーは呼べない）
--     3 役は ops_operators.role の直書き（ops_admin_ok の中）・4 お金の額は動かない（課金の状態だけ＝冪等キーは要らない・同じ値は何もしない）・5 cast セルフではない・6 本体の後に ops_audit_write 1 回
--   数：関数 +1（551→552）・表 137・ポリシー 158 は同じ。前に別の mig が入れば pre と ver の数の行だけ取り直す（本体は変わらない）。
--   取引の文は入れない（試走の台本 trial_0311_1209.mjs が 1 つの取引で包んで ROLLBACK・当てる時も包む側が begin／commit を持つ）。
--   検証クエリ：ver_0311.sql（1 行目は貼り先証明 select 'nox-project-proof', count(*) from public.orgs）。事前確認：pre_0311.sql（NG の行が 0 なら当ててよい）。
--   当てる順：この mig が先・client の patch（client_opstester.patch＝旗 MIG_0311_APPLIED false のまま）・検証の全行 ok の後に旗を true にする便。
-- ★G3_1210（収蔵・手貼りの版）：CLAUDE.md の「マイグレーションは単一トランザクション」に合わせて begin; と commit; で包んだ（本文・ACL は元のファイルと 1 バイト同じ＝md5 1720cc79… は同じ）。試走（trial_0311_g3.mjs）は元の取引の文の無いファイルを読む。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.ops_org_set_tester(p_ops uuid, p_org uuid, p_tester boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★テスターの印を付ける／外す（束 OPSTESTER）: route（/api/ops/orgs/[id]/tester）が requireOperatorApi と管理者の判定を済ませてから admin で呼ぶ。関数の中でも管理者を確かめる。
declare
  v_org     record;
  v_b       record;
  v_was     boolean;
  v_status  text;
  v_end     timestamptz;
begin
  if not public.ops_admin_ok(p_ops) then raise exception 'forbidden'; end if;   -- 運営の管理者だけ（担当・止めた人・店の人・null は断る）
  if p_tester is null then raise exception 'bad tester'; end if;                -- 原則 7＝boolean は常に明示
  select o.id, o.is_demo, o.name into v_org from public.orgs o where o.id = p_org;
  if v_org.id is null then raise exception 'not found'; end if;
  if v_org.is_demo then raise exception 'demo'; end if;
  if v_org.name like 'NOX-VERIFY%' then raise exception 'tester verify org'; end if;   -- f0 の常設の会社の課金を変えない（NOX-CHECK- は通す）
  select b.status, b.trial_ends_at, b.stripe_subscription_id into v_b from public.org_billing b where b.org_id = p_org for update;
  if not found then raise exception 'tester no billing'; end if;
  v_was := (v_b.status = 'active' and v_b.stripe_subscription_id is null);
  if v_b.stripe_subscription_id is not null then raise exception 'tester has subscription'; end if;   -- 定期の契約がある会社は Stripe が状態を決める＝運営は触らない
  if p_tester then
    if v_was then return; end if;                                                -- 既にテスター＝書かない（監査も書かない）
    if v_b.status not in ('trialing', 'inactive') then raise exception 'tester billing state'; end if;   -- past_due／canceled は Stripe 側の状態
    v_status := 'active';
    v_end    := v_b.trial_ends_at;                                               -- 期限は触らない（active は期限を見ない＝billing_writable_of）
    update public.org_billing set status = v_status where org_id = p_org;
  else
    if v_b.status = 'trialing' then return; end if;                              -- 既にテスターでない（お試し）＝書かない（期限も延ばさない）
    if not v_was then raise exception 'tester not tester'; end if;               -- inactive・past_due・canceled は外す物が無い
    v_status := 'trialing';
    v_end    := now() + interval '1 month';                                      -- 0202a の ops_org_create と同じ式（お試し 1 か月＝裁定475）
    update public.org_billing set status = v_status, trial_ends_at = v_end where org_id = p_org;
  end if;
  perform public.ops_audit_write(p_ops, p_org, 'ops.org.tester', 'orgs:' || p_org::text,
    jsonb_build_object('tester', v_was, 'status', v_b.status, 'trial_ends_at', v_b.trial_ends_at),
    jsonb_build_object('tester', p_tester, 'status', v_status, 'trial_ends_at', v_end), null, null, false);   -- 運営の監査だけ（店の側の監査に出さない＝0202a:205 の相談役 11/20 18:05 ② と同じ）
end $function$;
revoke all on function public.ops_org_set_tester(uuid, uuid, boolean) from public, anon, authenticated, service_role;
grant execute on function public.ops_org_set_tester(uuid, uuid, boolean) to service_role;
commit;
