-- ★門 5（12/11・開発の CC）：元＝AIQ/night_1210/v1e_1210/m0308/0308_help_ai.sql。替えたのは数だけ（569→571・573→575＝門 5 の当てる順 R195（±0）→ 0310（+1）→ 0312（+1）→ 0308 の最後）。
-- 0308_help_ai（AI の質問箱・★AIQ 版 1e（相談役 12/10 19:20 の決め＝柵は「1 店ごとに月 100 問」と「続けて送りすぎ」の 2 つだけ・1 人 1 日（user_day）と 1 店 1 日（store_day）を外した・返りは月の残り month_left・month_max・日本の日付 today）・版 1c（12/10・本文は版 1b と 1 字も同じ＝冒頭の注と置き場の道だけ替えた）・版 1b（返りの欄 left を remaining に＝見本の部品の prop の名・相談役 12/9）・Agoora 12/9「ローンチ前につくる」「作り始めて」・相談役 12/9・起草と試走まで・適用はしない）
--   決め（docs/tmp/plan_1203/AIQ/AIQ_plan_1209.md の Q1〜Q11 の推奨の側）：ログインした人だけ・オーナー／店長／スタッフ／キャスト（デモの会社と店の端末は断る）・
--     回数＝★版 1e：1 店 1 月 100（月は日本の時刻の 1 日の 0:00 で替わる）・同じ人は 10 秒あける（続けて送りすぎ）の 2 つ。全体 1 月 3,000 は運営の側の止め（店に数は出さない・決めの 2 つの柵とは別）。エラーでも回数は戻さない（Q7）・個人の情報で断った問いは take の前に route が断る＝数えない・
--     記録は案 A＝問いと答えを 30 日・運営だけが読む・人の id を持たない（Q5）。
--   中身：表 2（help_ai_usage＝回数の柵・help_ai_logs＝問いと答えの記録）・関数 4（help_ai_status／help_ai_take／help_ai_finish＝店の側 authenticated・二重防御／help_ai_purge＝内部専用）・cron 1（nox-help-ai-purge）。
--     help_ai_logs は**人の id を持たない**（user_id・auth_user_id・membership_id・email・名前の列が無い＝検証の行 7 で列の名を見る）。
--     help_ai_usage は 1 人 1 日の数のために user_id を持つ（字は持たない）＝90 日で消す。
--     どちらの表も RLS を入れて**ポリシーを作らない**＝店の人はだれも読めない（オーナーも）。grant は service_role の SELECT だけ（運営の画面が admin で読む）＝書くのは関数だけ。
--   監査（原則 6）：take と finish は audit_log_write に 1 行。**問いと答えの字は入れない**（数と結果の種類だけ）・target は 'help_ai'（記録の行の id を入れない＝記録の行から人へ辿らせない）。
--     purge は行を消す内部関数＝会社に付かない cron の仕事（0245 lp_inquiry_purge と同じ扱い＝冒頭で店の JWT を断る・監査なし）。
--   翻訳元：0245_lp_intake（service_role だけが読む表・内部専用の purge・cron の型・冒頭の数の柵）・0212_inquiry_desk（inquiry_create＝二重防御・デモの断り・advisory lock・監査に本文を入れない）・
--     0202a_ops_v1（ops_audit_logs の grants）・0003（テーブル追加の標準型）・0001（auth_org_id／auth_role／auth_store_id）・0043（kiosk_devices.auth_user_id＝店の端末）。
--   前提：★版 1e（門 5 で数だけ替えた）：関数 571・表 141・ポリシー 162（12/10 夜の本番の読み・0301〜0303 は ±0）。**当てる直前に本番から数え直す**（ほかの束が先に当たれば、下の do の数と pre／ver の数をその後の数に張り替える）。
--     後：関数 575（+4）・表 143（+2）・ポリシー 162（±0）。既存の関数・表・ポリシーは触らない。
--   事前確認：docs/tmp/plan_1203/AIQ/night_1210/v1e_1210/m0308/0308_precheck.sql（ok が全部 true）。
--   検証クエリ（当てた後・各行の ok が全部 true・先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）：docs/tmp/plan_1203/AIQ/night_1210/v1e_1210/m0308/0308_verify.sql。
--   当てた後は select prosrc from pg_proc where proname in ('help_ai_status','help_ai_take','help_ai_finish','help_ai_purge') で中身を見る（"Success" だけを信用しない）。
begin;
set local lock_timeout = '10s';

-- 当てる前の柵（事前確認の要点）：数と名前が前提のままでなければ止める（全部ロールバック）
do $$
declare v_f int; v_t int; v_p int; v_n int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 571 or v_t <> 141 or v_p <> 162 then raise exception '0308: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  select count(*) into v_n from pg_proc where pronamespace = 'public'::regnamespace and proname like 'help\_ai\_%';
  if v_n <> 0 or to_regclass('public.help_ai_usage') is not null or to_regclass('public.help_ai_logs') is not null then raise exception '0308: help_ai_ の名前がもうある'; end if;
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then raise exception '0308: pg_cron が無い'; end if;
  if exists (select 1 from cron.job where jobname = 'nox-help-ai-purge') then raise exception '0308: cron の名前がもうある'; end if;
end $$;

-- ═══ ★1 表 help_ai_usage（回数の柵＝1 人 1 日 1 行・字は持たない・90 日で消す・★版 1e：数えるのは店の月の数と、同じ人の連打の last_at だけ） ═══
create table public.help_ai_usage (
  user_id  uuid not null references public.users(id) on delete cascade,     -- 同じ人の連打（10 秒）の柵のため（記録の表には人の id を置かない）
  day_jst  date not null,                                                     -- 日本の時刻の日（月の数は日本の 1 日の 0:00 で替わる）
  org_id   uuid not null references public.orgs(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,     -- 聞いた人の店（auth_store_id）＝1 店 1 月 100 の数
  n        integer not null default 0 check (n >= 0),
  last_at  timestamptz not null default now(),                                -- 同じ人の連打（10 秒）の柵
  primary key (user_id, day_jst)
);
comment on table public.help_ai_usage is '★0308（AI の質問箱）: 回数の柵（1 人 1 日 1 行・問いの字は持たない）。書き手＝help_ai_take だけ。閲覧 policy なし（店の人は読めない）・service_role に SELECT だけ。90 日より古い行は help_ai_purge（cron nox-help-ai-purge）が消す。';
create index help_ai_usage_store_idx on public.help_ai_usage (store_id, day_jst);   -- 店の月の数
create index help_ai_usage_day_idx on public.help_ai_usage (day_jst);
alter table public.help_ai_usage enable row level security;   -- ポリシーは作らない（anon も authenticated も 0 行）
revoke all on table public.help_ai_usage from public, anon, authenticated, service_role;
grant select on table public.help_ai_usage to service_role;     -- 運営の画面は admin で読む・書くのは関数だけ（TRUNCATE／DELETE／UPDATE も渡さない）

-- ═══ ★2 表 help_ai_logs（問いと答えの記録・30 日・人の id を持たない・運営だけが読む） ═══
create table public.help_ai_logs (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  store_id    uuid not null references public.stores(id) on delete cascade,
  role        text not null check (role in ('owner', 'manager', 'staff', 'cast')),   -- 聞いた人の役（1 語・人は分からない）
  status      text not null default 'pending' check (status in ('pending', 'answered', 'unknown', 'out_of_scope', 'error')),
  question    text null check (question is null or char_length(question) between 1 and 200),   -- 個人の情報の形（メール・〒・7 桁以上の数字・電話）に当たれば null で残す
  answer      text null check (answer is null or char_length(answer) <= 1200),
  sent_ids    integer[] not null default '{}'::integer[] check (cardinality(sent_ids) <= 10),   -- 送った記事の番号
  used_ids    integer[] not null default '{}'::integer[] check (cardinality(used_ids) <= 10),   -- 答えが使った記事の番号（送った番号の中だけ）
  tokens_in   integer null check (tokens_in is null or tokens_in >= 0),
  tokens_out  integer null check (tokens_out is null or tokens_out >= 0),
  geo         text null check (geo is null or geo in ('us', 'global')),                -- 実際に動いた地域（答えに付く字）
  ms          integer null check (ms is null or ms between 0 and 600000),
  err         text null check (err is null or err ~ '^[a-z_]{1,32}$'),                 -- エラーの種類だけ（中身は入れない）
  finished_at timestamptz null
);
comment on table public.help_ai_logs is '★0308（AI の質問箱）: 問いと答えの記録（人の id を持たない＝user／member／email／名前の列なし）。書き手＝help_ai_take（pending の行）と help_ai_finish（1 回だけ）。閲覧 policy なし（店の人は読めない・オーナーも）・service_role に SELECT だけ＝運営だけが admin で読む。30 日より古い行は help_ai_purge（cron nox-help-ai-purge）が消す。';
create index help_ai_logs_created_idx on public.help_ai_logs (created_at desc);
create index help_ai_logs_status_created_idx on public.help_ai_logs (status, created_at desc);
alter table public.help_ai_logs enable row level security;   -- ポリシーは作らない（運営だけが読む＝service_role は RLS を通らない）
revoke all on table public.help_ai_logs from public, anon, authenticated, service_role;
grant select on table public.help_ai_logs to service_role;     -- 運営の画面は admin で読む・書くのは関数だけ

-- ═══ ★3 help_ai_status（店の側・読むだけ・二重防御）：使えるか・この店の今月あと何問か ═══
CREATE OR REPLACE FUNCTION public.help_ai_status()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c_store_mon constant integer := 100;    -- 1 店 1 月（★版 1e：店の柵はこの 1 つ）
  c_all_mon   constant integer := 3000;   -- 全体 1 月（店に数は出さない）
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_user  uuid;
  v_day   date := (now() at time zone 'Asia/Tokyo')::date;
  v_mon   date := date_trunc('month', now() at time zone 'Asia/Tokyo')::date;
  v_sm integer; v_am integer;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner', 'manager', 'staff', 'cast') then raise exception 'forbidden'; end if;
  if v_store is null then raise exception 'forbidden'; end if;
  if exists (select 1 from public.kiosk_devices k where k.auth_user_id = auth.uid()) then raise exception 'forbidden'; end if;   -- 店の端末は出さない
  if exists (select 1 from public.orgs o where o.id = v_org and o.is_demo) then raise exception 'forbidden (demo)'; end if;   -- デモの会社は出さない
  select u.id into v_user from public.users u where u.auth_user_id = auth.uid() and u.is_active;
  if v_user is null then raise exception 'forbidden'; end if;
  select coalesce(sum(n) filter (where store_id = v_store), 0)::int,
         coalesce(sum(n), 0)::int
    into v_sm, v_am
    from public.help_ai_usage where day_jst >= v_mon;
  return jsonb_build_object(
    'ok', true,
    'role', v_role,
    'month_left', greatest(0, c_store_mon - v_sm),
    'month_max', c_store_mon,
    'today', to_char(v_day, 'YYYY-MM-DD'),
    'full', case when v_sm >= c_store_mon then 'store_month' when v_am >= c_all_mon then 'all_month' else null end);
end $function$;
revoke execute on function public.help_ai_status() from public, anon;
grant execute on function public.help_ai_status() to authenticated;

-- ═══ ★4 help_ai_take（店の側・二重防御）：回数を数えて 1 つ取る → 札（記録の行の id）を返す。超えていれば数えずに理由を返す ═══
CREATE OR REPLACE FUNCTION public.help_ai_take()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  c_store_mon constant integer := 100;
  c_all_mon   constant integer := 3000;
  c_gap       constant interval := interval '10 seconds';   -- 同じ人の連打
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_user  uuid;
  v_day   date := (now() at time zone 'Asia/Tokyo')::date;
  v_mon   date := date_trunc('month', now() at time zone 'Asia/Tokyo')::date;
  v_sm integer; v_am integer;
  v_last  timestamptz;
  v_id    uuid;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner', 'manager', 'staff', 'cast') then raise exception 'forbidden'; end if;
  if v_store is null then raise exception 'forbidden'; end if;
  if exists (select 1 from public.kiosk_devices k where k.auth_user_id = auth.uid()) then raise exception 'forbidden'; end if;
  if exists (select 1 from public.orgs o where o.id = v_org and o.is_demo) then raise exception 'forbidden (demo)'; end if;
  select u.id into v_user from public.users u where u.auth_user_id = auth.uid() and u.is_active;
  if v_user is null then raise exception 'forbidden'; end if;
  perform pg_advisory_xact_lock(hashtext('help_ai_take'));   -- 全体の月の数まで数えるので 1 つずつ（件数は少ない）
  select coalesce(sum(n) filter (where store_id = v_store), 0)::int,
         coalesce(sum(n), 0)::int
    into v_sm, v_am
    from public.help_ai_usage where day_jst >= v_mon;
  if v_sm >= c_store_mon then return jsonb_build_object('ok', false, 'reason', 'store_month', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  if v_am >= c_all_mon then return jsonb_build_object('ok', false, 'reason', 'all_month', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  select last_at into v_last from public.help_ai_usage where user_id = v_user and day_jst = v_day;
  if v_last is not null and v_last > now() - c_gap then return jsonb_build_object('ok', false, 'reason', 'too_fast', 'today', to_char(v_day, 'YYYY-MM-DD')); end if;
  insert into public.help_ai_usage (user_id, day_jst, org_id, store_id, n, last_at)
  values (v_user, v_day, v_org, v_store, 1, now())
  on conflict (user_id, day_jst) do update set n = public.help_ai_usage.n + 1, last_at = now();
  insert into public.help_ai_logs (org_id, store_id, role, status) values (v_org, v_store, v_role, 'pending') returning id into v_id;
  perform public.audit_log_write('help_ai_take', 'help_ai', null,
    jsonb_build_object('n_store_month', v_sm + 1), v_store);   -- 字も記録の行の id も入れない
  return jsonb_build_object('ok', true, 'ticket', v_id,
    'month_left', greatest(0, c_store_mon - v_sm - 1));
end $function$;
revoke execute on function public.help_ai_take() from public, anon;
grant execute on function public.help_ai_take() to authenticated;

-- ═══ ★5 help_ai_finish（店の側・二重防御）：札 1 つに 1 回だけ、結果と字を書く（10 分まで・同じ会社だけ） ═══
CREATE OR REPLACE FUNCTION public.help_ai_finish(p_ticket uuid, p_status text, p_question text, p_answer text, p_sent integer[], p_used integer[],
  p_tokens_in integer, p_tokens_out integer, p_geo text, p_ms integer, p_err text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_log  public.help_ai_logs;
  v_q    text := btrim(coalesce(p_question, ''));
  v_a    text := btrim(coalesce(p_answer, ''));
  v_sent integer[];
  v_used integer[];
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if v_role not in ('owner', 'manager', 'staff', 'cast') then raise exception 'forbidden'; end if;
  if p_status is null or p_status not in ('answered', 'unknown', 'out_of_scope', 'error') then raise exception 'bad status'; end if;
  select * into v_log from public.help_ai_logs l where l.id = p_ticket for update;
  if v_log.id is null or v_log.org_id <> v_org then raise exception 'bad ticket'; end if;   -- 照合は org の後（原則 9）
  if v_log.status <> 'pending' or v_log.created_at < now() - interval '10 minutes' then raise exception 'bad ticket'; end if;
  -- 問いの字：空・長すぎ・個人の情報の形（メール・〒・7 桁以上の数字・電話）は字を残さない（route の柵の 2 重目）
  if char_length(v_q) not between 1 and 200
     or v_q ~ '[^[:space:]@＠]+[@＠][^[:space:]@＠]+\.[^[:space:]@＠]+' or v_q ~ '〒'
     or translate(v_q, '０１２３４５６７８９', '0123456789') ~ '[0-9]{7,}'
     or translate(v_q, '０１２３４５６７８９－', '0123456789-') ~ '0[0-9]{1,4}[- ー‐][0-9]{1,4}[- ー‐][0-9]{3,4}' then
    v_q := null;
  end if;
  if v_a = '' then v_a := null; else v_a := left(v_a, 1200); end if;
  select coalesce(array_agg(distinct x order by x), '{}'::integer[]) into v_sent from unnest(coalesce(p_sent, '{}'::integer[])) x where x between 1 and 9999;
  if cardinality(v_sent) > 10 then v_sent := v_sent[1:10]; end if;
  select coalesce(array_agg(distinct x order by x), '{}'::integer[]) into v_used from unnest(coalesce(p_used, '{}'::integer[])) x where x = any(v_sent);   -- 送った番号の中だけ
  update public.help_ai_logs set
    status = p_status, question = v_q, answer = v_a, sent_ids = v_sent, used_ids = v_used,
    tokens_in = case when p_tokens_in >= 0 then p_tokens_in end, tokens_out = case when p_tokens_out >= 0 then p_tokens_out end,
    geo = case when p_geo in ('us', 'global') then p_geo end, ms = case when p_ms between 0 and 600000 then p_ms end,
    err = case when p_err ~ '^[a-z_]{1,32}$' then p_err end, finished_at = now()
  where id = v_log.id;
  perform public.audit_log_write('help_ai_finish', 'help_ai', null,
    jsonb_build_object('status', p_status, 'q_chars', coalesce(char_length(v_q), 0), 'a_chars', coalesce(char_length(v_a), 0), 'sent', cardinality(v_sent)), v_log.store_id);   -- 字は入れず字数だけ
end $function$;
revoke execute on function public.help_ai_finish(uuid, text, text, text, integer[], integer[], integer, integer, text, integer, text) from public, anon;
grant execute on function public.help_ai_finish(uuid, text, text, text, integer[], integer[], integer, integer, text, integer, text) to authenticated;

-- ═══ ★6 help_ai_purge（内部専用・cron だけが呼ぶ）：記録は 30 日・回数は 90 日より古い行を消す・1 時間より古い pending は error に ═══
CREATE OR REPLACE FUNCTION public.help_ai_purge()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_logs  integer;
  v_usage integer;
  v_stale integer;
begin
  if auth.uid() is not null then raise exception 'forbidden'; end if;   -- 行を書く内部関数＝冒頭の柵（原則 8・0245 lp_inquiry_purge と同じ型＝店の JWT を断る）
  delete from public.help_ai_logs where created_at < now() - interval '30 days';   -- ★記録は 30 日で消す（Q5）
  get diagnostics v_logs = row_count;
  delete from public.help_ai_usage where day_jst < (now() at time zone 'Asia/Tokyo')::date - 90;
  get diagnostics v_usage = row_count;
  update public.help_ai_logs set status = 'error', err = 'abandoned', finished_at = now()
    where status = 'pending' and created_at < now() - interval '1 hour';
  get diagnostics v_stale = row_count;
  return jsonb_build_object('logs_deleted', v_logs, 'usage_deleted', v_usage, 'stale', v_stale);
end $function$;
revoke all on function public.help_ai_purge() from public, anon, authenticated, service_role;

-- ═══ ★7 cron（JST 04:45＝UTC 19:45・ほかの purge（JST 05:15／05:25）とデモの入れ直し（JST 06:05〜）より前） ═══
select cron.schedule('nox-help-ai-purge', '45 19 * * *', 'select public.help_ai_purge()');

commit;
