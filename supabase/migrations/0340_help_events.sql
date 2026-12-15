-- 0340_help_events（ヘルプの窓 段 1 の使われ方の記録）★起草だけ・当てていない（12/14 夜便・開発の CC・相談役の合図の後に当てる・番号は当てる時に詰める）
--   紙：docs/tmp/plan_1203/S2/当てる形_ヘルプの窓_段1_1214.md の 3 節。決め（相談役 12/14 夜）：監査の例外（人の id を持たない・90 日で消す・1 回の窓で 20 行まで・二重防御と null guard）。
--   中身：表 1（help_events）・関数 2（help_event_log＝店の側 authenticated・二重防御／help_event_purge＝内部専用・cron だけ）・cron 1（nox-help-events-purge）。
--   ★監査の例外（CLAUDE.md 二重防御 6「全書込 RPC は本体処理後に audit_log_write」の例外）にした訳：
--     ① 行が多い（窓を開くたびに 2〜5 行）＝audit_logs（オーナーが読む操作の記録）を埋める
--     ② お金・権限・人の情報を動かさない（画面の使われ方の数だけ）
--     ③ 人の id を持たない（user_id・membership_id・名前・メールの列が無い）＝誰の操作かを追う記録ではない
--     ④ 90 日で消える（help_event_purge・cron）
--     条件：1 回の窓（session_key）で 20 行まで・二重防御（冒頭 null guard・anon と public の revoke）・店の端末とデモの会社は書かない。
--   翻訳元：0308_help_ai（人の id を持たない表・RLS ありポリシーなし・service_role の SELECT だけ・内部専用 purge と cron の型）・0003（テーブル追加の標準型）・0001（auth_*）・0043（kiosk_devices.auth_user_id）。
--   前提（12/14 18:1x の本番の読み）：関数 576・表 143・ポリシー 162。**門 17・門 18a の mig を先に当てる時は、当てる直前に本番から数え直して下の柵の数を替える**。
--     後：関数 578（+2）・表 144（+1）・ポリシー 162（±0）・cron +1。
--   検証クエリ（当てた後・先頭は貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select (select count(*) from pg_proc where pronamespace='public'::regnamespace) f, (select count(*) from pg_tables where schemaname='public') t, (select count(*) from pg_policy) p;   -- 578／144／162
--     select column_name from information_schema.columns where table_schema='public' and table_name='help_events' order by ordinal_position;   -- 人の id の列が無い事
--     select grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and table_name='help_events';   -- service_role の SELECT だけ
--     select p.proname, array_to_string(p.proacl, ',') from pg_proc p where p.proname in ('help_event_log','help_event_purge');   -- log＝authenticated（anon と public なし）・purge＝grant なし
--     select jobname, schedule from cron.job where jobname = 'nox-help-events-purge';
--   当てた後は select prosrc from pg_proc where proname in ('help_event_log','help_event_purge') で中身を見る（"Success" だけを信用しない）。
--   当てた後に画面の旗 lib/nox/help/events.ts の MIG_HELP_EVENTS_APPLIED を true にする（それまで画面は送らない）。
begin;
set local lock_timeout = '10s';

do $$
declare v_f int; v_t int; v_p int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 576 or v_t <> 143 or v_p <> 162 then raise exception '0340: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  if to_regclass('public.help_events') is not null or exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('help_event_log', 'help_event_purge')) then raise exception '0340: help_event の名前がもうある'; end if;
  if exists (select 1 from cron.job where jobname = 'nox-help-events-purge') then raise exception '0340: cron の名前がもうある'; end if;
end $$;

-- ═══ ★1 表 help_events（人の id を持たない・90 日・運営だけが読む） ═══
create table public.help_events (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  store_id    uuid references public.stores(id) on delete set null,
  role        text not null check (role in ('owner', 'manager', 'staff', 'cast')),
  screen      text not null check (char_length(screen) <= 120 and screen ~ '^/[A-Za-z0-9_/-]*(\?[A-Za-z0-9_=&-]*)?$'),
  step        text not null check (step in ('open', 'pick', 'answer_ok', 'answer_ng', 'answer_err', 'inquiry_open', 'inquiry_sent', 'close')),
  qa_no       text check (qa_no is null or qa_no ~ '^NX-[0-9]{4}$'),
  session_key uuid not null   -- 窓を 1 回開いてから閉じるまでの乱数（画面が作る・人に結ばない）
);
comment on table public.help_events is '★0340（ヘルプの窓 段 1）: 窓の使われ方（画面・段・選んだ問の番号）。人の id を持たない・90 日で消す（help_event_purge）。書き手＝help_event_log だけ。閲覧 policy なし（運営の画面が service_role で読む）。監査の例外＝mig の頭の注。';
create index help_events_created_idx on public.help_events (created_at);
create index help_events_org_idx on public.help_events (org_id, created_at);
create index help_events_session_idx on public.help_events (session_key);
alter table public.help_events enable row level security;   -- ポリシーは作らない（anon も authenticated も 0 行・オーナーも読めない）
revoke all on table public.help_events from public, anon, authenticated, service_role;
grant select on table public.help_events to service_role;

-- ═══ ★2 help_event_log（店の側・二重防御・監査の例外） ═══
create or replace function public.help_event_log(p_screen text, p_step text, p_qa_no text, p_session_key uuid)
returns void
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_org uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_store uuid := public.auth_store_id();
  v_n int;
begin
  if v_org is null then raise exception 'forbidden'; end if;   -- 二重防御 1（null guard）
  if v_role is null or v_role not in ('owner', 'manager', 'staff', 'cast') then raise exception 'forbidden'; end if;
  if exists (select 1 from public.kiosk_devices k where k.auth_user_id = auth.uid()) then raise exception 'forbidden'; end if;   -- 店の端末は書かない
  if exists (select 1 from public.orgs o where o.id = v_org and o.is_demo) then return; end if;   -- デモの会社は書かない（画面を止めない）
  if p_session_key is null then raise exception 'bad session'; end if;
  if exists (select 1 from public.help_events e where e.session_key = p_session_key and e.org_id <> v_org) then raise exception 'forbidden'; end if;   -- 他社の窓の鍵
  select count(*) into v_n from public.help_events e where e.session_key = p_session_key;
  if v_n >= 20 then return; end if;   -- 1 回の窓で 20 行まで（黙って書かない）
  insert into public.help_events (org_id, store_id, role, screen, step, qa_no, session_key)
  values (v_org, v_store, v_role, p_screen, p_step, nullif(p_qa_no, ''), p_session_key);
  -- ★audit_log_write は呼ばない（監査の例外・mig の頭の注）
end $function$;
revoke execute on function public.help_event_log(text, text, text, uuid) from public, anon;
grant execute on function public.help_event_log(text, text, text, uuid) to authenticated;

-- ═══ ★3 help_event_purge（内部専用・cron だけ・90 日より古い行を消す） ═══
create or replace function public.help_event_purge()
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare v_n integer;
begin
  if auth.uid() is not null then raise exception 'forbidden'; end if;   -- 店の JWT を断る（0308 help_ai_purge と同じ型）
  delete from public.help_events where created_at < now() - interval '90 days';
  get diagnostics v_n = row_count;
  return v_n;
end $function$;
revoke all on function public.help_event_purge() from public, anon, authenticated, service_role;

-- ═══ ★4 cron（JST 04:50＝UTC 19:50・help_ai_purge（04:45）の後・ほかの purge（05:15〜）より前） ═══
select cron.schedule('nox-help-events-purge', '50 19 * * *', 'select public.help_event_purge()');

commit;
