-- 0245_lp_intake（#93・裁定515-1・11/27 09:50 Agoora の決め・起草と試走まで・適用はしない）
--   決め：今の /lp の相談のフォームが届くようにする（送る先・記録・運営へのメール）。/lp-next も同じ送り先。見た目と文は変えない（文の案 A／B は READY の決め）。
--   中身：表 1（lp_inquiries＝LP の相談 1 件）・関数 2（lp_inquiry_submit＝service_role 専用／lp_inquiry_purge＝内部専用）・cron 1（nox-lp-inquiry-purge）。
--     書くのは route（app/api/lp/inquiry・ログインなし）が admin（service_role）で lp_inquiry_submit を呼ぶだけ。店のだれにも見せない（SELECT の policy なし・authenticated の grant 0）。
--     運営の画面（/ops/leads）は admin で読む＝service_role に SELECT だけ。運営へのメールの結果は route が ops_audit_logs（org_id null・運営者ごとに 1 行）に書く＝mig は要らない（service_role は INSERT を持つ）。
--   柵：lp_inquiry_submit は 4 ロール revoke → service_role だけ grant ＋ 冒頭で auth.uid() が null でなければ 'forbidden'（店の JWT を断る＝demo_entries_purge と同じ型）。
--     入力の検査をここでもう一度（route を信用しない）・冪等（同じ idem_key は前の id）・同じメールと同じ本文の 24 時間以内の重ねは前の id（2 通目を出さない）・
--     回数の上限（同じ ip_hash で 1 時間 3 件・1 日 10 件・全体で 1 時間 30 件＝決め・超えたら 'too many'）＝pg_advisory_xact_lock で ip_hash ごとに順に数える。
--   監査：原則 6（audit_log_write）は使えない（訪問者に会社が無い＝audit_logs.org_id は not null・auth_org_id() は null）＝行そのものが記録（demo_entries と同じ扱い・決め）。
--   IP：生の IP は持たない（route が sha256 の先頭 16 桁）。30 日で ip_hash と user_agent を null にする（lp_inquiry_purge・裁定293-7 と同じ日数）。相談の行は消さない（保持の期間は決め）。
--   翻訳元：0163 demo_entries（表の型・IP のハッシュ・30 日・service_role 専用の柵 auth.uid()）・0212 ops_inquiries（状態の 4 つ・idem_key）・0202a（ops_audit_logs）。
--   前提：関数 529・表 133（11/27 09:49 の 0218・0223・0225・0232・0233 の後）・lp_ の名前の関数と表は 0。後：関数 531（+2）・表 134（+1）。既存の関数・表は触らない。
--   事前確認：docs/tmp/lp_intake_1127b/0245_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・各行の ok が全部 true・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/lp_intake_1127b/0245_verify.sql。
begin;
set local lock_timeout = '10s';

-- 当てる前の柵（事前確認の要点）：数と名前が前提のままでなければ止める（全部ロールバック）
do $$
declare v_f int; v_t int; v_lp int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_lp from pg_proc where pronamespace = 'public'::regnamespace and proname like 'lp\_%';
  if v_f <> 529 or v_t <> 133 then raise exception '0245: 前提の数と違う（関数 % 表 %）＝数え直してから', v_f, v_t; end if;
  if v_lp <> 0 or to_regclass('public.lp_inquiries') is not null then raise exception '0245: lp_ の名前がもうある'; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise exception '0245: pg_cron が無い'; end if;
  if exists (select 1 from cron.job where jobname = 'nox-lp-inquiry-purge') then raise exception '0245: cron の名前がもうある'; end if;
end $$;

-- ═══ ★1 表 lp_inquiries（LP の相談 1 件・会社に付かない） ═══
create table public.lp_inquiries (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  page        text not null check (page in ('/lp', '/lp-next')),                                   -- どのページのフォームか
  name        text not null check (char_length(name) between 1 and 100),
  email       text not null check (char_length(email) between 3 and 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  store_name  text null check (store_name is null or char_length(store_name) between 1 and 120),
  topic       text not null check (topic in ('導入について', '料金・年払い割引について', '店舗の運用・機能について', 'その他')),   -- フォームの TOPICS と同じ 4 つ
  message     text not null check (char_length(message) between 1 and 3000),
  ip_hash     text null check (ip_hash is null or ip_hash ~ '^[0-9a-f]{16}$'),                    -- sha256 の先頭 16 桁（30 日で null）
  user_agent  text null check (user_agent is null or char_length(user_agent) <= 200),               -- 30 日で null
  idem_key    uuid not null,
  status      text not null default 'received' check (status in ('received', 'checking', 'done', 'declined')),   -- 受付／確認中／対応済み／見送り（0212 と同じ 4 つ・切替は次の段）
  status_at   timestamptz not null default now(),
  constraint lp_inquiries_idem_key unique (idem_key)
);
comment on table public.lp_inquiries is '★0245（#93・裁定515-1）: LP（/lp・/lp-next）の相談のフォーム。書き手＝lp_inquiry_submit（service_role 専用・route app/api/lp/inquiry）。閲覧 policy なし（運営の画面は service_role で読む）。ip_hash と user_agent は 30 日で null（lp_inquiry_purge）。';
create index lp_inquiries_created_idx on public.lp_inquiries (created_at desc);
create index lp_inquiries_ip_created_idx on public.lp_inquiries (ip_hash, created_at desc);
create index lp_inquiries_email_created_idx on public.lp_inquiries (email, created_at desc);
alter table public.lp_inquiries enable row level security;   -- ポリシーは作らない（anon も authenticated も 0 行）
revoke all on table public.lp_inquiries from public, anon, authenticated, service_role;
grant select on table public.lp_inquiries to service_role;     -- 運営の画面は admin で読む・書くのは関数だけ（TRUNCATE／DELETE／UPDATE も渡さない）

-- ═══ ★2 lp_inquiry_submit（service_role 専用・route だけが呼ぶ） ═══
CREATE OR REPLACE FUNCTION public.lp_inquiry_submit(p_page text, p_name text, p_email text, p_store text, p_topic text, p_message text, p_ip_hash text, p_ua text, p_idem_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c_ip_hour  constant int := 3;    -- 同じ ip_hash で 1 時間に（決め）
  c_ip_day   constant int := 10;   -- 同じ ip_hash で 24 時間に（決め）
  c_all_hour constant int := 30;   -- 全体で 1 時間に（決め）
  v_name    text := btrim(coalesce(p_name, ''));
  v_email   text := btrim(coalesce(p_email, ''));
  v_store   text := nullif(btrim(coalesce(p_store, '')), '');
  v_message text := btrim(coalesce(p_message, ''));
  v_ua      text := nullif(left(coalesce(p_ua, ''), 200), '');
  v_id      uuid;
  v_n       int;
begin
  -- 二重防御：grant は service_role だけ＋店の JWT（auth.uid() が null でない）からの呼出は断る（demo_entries_purge と同じ型・会社が無いので auth_org_id の柵は使えない）
  if auth.uid() is not null then raise exception 'forbidden'; end if;
  if p_idem_key is null then raise exception 'bad input'; end if;
  if p_page is null or p_page not in ('/lp', '/lp-next') then raise exception 'bad input'; end if;
  if char_length(v_name) not between 1 and 100 then raise exception 'bad input'; end if;
  if char_length(v_email) not between 3 and 254 or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'bad input'; end if;
  if v_store is not null and char_length(v_store) > 120 then raise exception 'bad input'; end if;
  if p_topic is null or p_topic not in ('導入について', '料金・年払い割引について', '店舗の運用・機能について', 'その他') then raise exception 'bad input'; end if;
  if char_length(v_message) not between 1 and 3000 then raise exception 'bad input'; end if;
  if p_ip_hash is not null and p_ip_hash !~ '^[0-9a-f]{16}$' then raise exception 'bad input'; end if;

  -- 冪等：同じ鍵は前の id（再送で 2 件にしない・メールも route が出さない）
  select id into v_id from public.lp_inquiries where idem_key = p_idem_key;
  if v_id is not null then return jsonb_build_object('id', v_id, 'replay', true); end if;

  -- 同じ ip_hash（null は null どうし）の数えを 1 本ずつに（並んだ送信で上限を抜けない）
  perform pg_advisory_xact_lock(hashtext('lp_inquiry:' || coalesce(p_ip_hash, '-')));

  -- 同じメールと同じ本文の 24 時間以内の重ね＝前の id（受け付け済み・2 通目のメールを出さない）
  select id into v_id from public.lp_inquiries
    where email = v_email and message = v_message and created_at > now() - interval '24 hours' order by created_at desc limit 1;
  if v_id is not null then return jsonb_build_object('id', v_id, 'replay', true); end if;

  -- 回数の上限
  select count(*) into v_n from public.lp_inquiries where ip_hash is not distinct from p_ip_hash and created_at > now() - interval '1 hour';
  if v_n >= c_ip_hour then raise exception 'too many'; end if;
  select count(*) into v_n from public.lp_inquiries where ip_hash is not distinct from p_ip_hash and created_at > now() - interval '24 hours';
  if v_n >= c_ip_day then raise exception 'too many'; end if;
  select count(*) into v_n from public.lp_inquiries where created_at > now() - interval '1 hour';
  if v_n >= c_all_hour then raise exception 'too many'; end if;

  insert into public.lp_inquiries (page, name, email, store_name, topic, message, ip_hash, user_agent, idem_key)
    values (p_page, v_name, v_email, v_store, p_topic, v_message, p_ip_hash, v_ua, p_idem_key)
    on conflict (idem_key) do nothing
    returning id into v_id;
  if v_id is null then   -- 同じ鍵が並んで来た（先の 1 件が入った）
    select id into v_id from public.lp_inquiries where idem_key = p_idem_key;
    return jsonb_build_object('id', v_id, 'replay', true);
  end if;
  -- 監査：audit_log_write は使えない（会社が無い）＝この行が記録（原則 6 の例外・READY の決め）
  return jsonb_build_object('id', v_id, 'replay', false);
end $function$;
revoke all on function public.lp_inquiry_submit(text, text, text, text, text, text, text, text, uuid) from public, anon, authenticated, service_role;
grant execute on function public.lp_inquiry_submit(text, text, text, text, text, text, text, text, uuid) to service_role;

-- ═══ ★3 lp_inquiry_purge（内部専用・cron だけが呼ぶ）：30 日より前の行の ip_hash と user_agent を null に（行は残す） ═══
CREATE OR REPLACE FUNCTION public.lp_inquiry_purge()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cutoff timestamptz := now() - interval '30 days';
  v_n      int;
begin
  if auth.uid() is not null then raise exception 'forbidden'; end if;   -- 行を書く内部関数＝冒頭の柵（原則 8・会社に付かないので auth_org_id ではなく店の JWT を断る）
  update public.lp_inquiries set ip_hash = null, user_agent = null
    where created_at < v_cutoff and (ip_hash is not null or user_agent is not null);
  get diagnostics v_n = row_count;
  return jsonb_build_object('cleared', v_n, 'before', v_cutoff);
end $function$;
revoke all on function public.lp_inquiry_purge() from public, anon, authenticated, service_role;

-- ═══ ★4 cron（JST 05:25＝UTC 20:25・nox-demo-entries-purge の 10 分後） ═══
select cron.schedule('nox-lp-inquiry-purge', '25 20 * * *', 'select public.lp_inquiry_purge()');

commit;
