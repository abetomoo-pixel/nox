-- 0292_shift_tiers（束 T・起票168＝旧 0221 の載せ直し・裁定579／584・裁定590 Q13・12/8 夜便の下書き・試走まで・適用はしない）
--   名前: 0292 出勤の時刻の段（前の期の売上で、期が替わる営業日に段を自動で付け替える）。番号は 12/8 夜便の割り当て（0292〜0294）＝積む順は E-2 → E-3 → F → T。
--   元の本体: docs/tmp/shift_tier_1126/0221_shift_tiers.sql（675b154a…・11/26）。この版の違いは 3 つだけ：
--     (1) 見出しと注の番号（0221 → 0292）・数の注。
--     (2) shift_tier_realign の更新の輪で、行を for update で取った後に shift_day_visible_to_cast(店, 日, planned) を見て、本人に見えていれば動かさない（裁定584 の 3）。
--         0277（束 R・裁定589-a）の後は「今日以後の店の仮（planned）は本人に見えない」＝対象（明日以降の planned）はいつも見えない側＝今は効かない柵（裁定590 Q13＝今日以後の店の仮だけでよい）。
--         見える・見えないの正本が後で変わっても、本人に見えている行の時刻を勝手に動かさないための柵。cron（apply_all）は realign を呼ばない（auth の無い所で呼ぶと見えない側に倒れるため・呼ばない事をここに書く）。
--     (3) 当てる前の数の注（下）。本文の式・表・柵・ACL は 0221 と同じ。
--   決め（READY.md §7 の推し D1〜D15 ＋ D16＝docs/tmp/shift_tier_1126/READY.md）：段はランク（cast_ranks＝指名料）とは別の物・変わるのは出勤の時刻だけ。基準は前の期の売上（給与と同じ数え方＝店の sales_basis）・
--     期は店の給与の期間（half は半月・ほかは月＝D5/D6）。境目は店の表（2〜5 段・同じ額は断る・最下段は 0 円＝D1/D2）。実績なしは最下段（D3）・手の直しは上書きしない（次の期は自動に戻る＝D4）・
--     自動の対象から外す人は飛ばす（前の段を引き継ぐ＝画面の側）・退店（is_active=false）は判定しない（D11）・判定のときの基準で前の期全体を数えて runs に凍結（D12）。
--     判定の時刻（D13）＝前の期の最終営業日の日報が締まった後の最初の回・締まらなければ期の初日の JST 15:00 以降の最初の回（定時は別ファイル 0292_cron.sql の毎時 25 分）。
--     D16＝作成済みのシフトは自動では書き換えない。店長／オーナーが押したときだけ、その期の明日以降のシフトのうち「時刻が前の段の初期値のまま」かつ「未送信（planned）」の行を新しい段の時刻にそろえる。
--       押す前に件数を出す（shift_tier_realign_preview）・押すときはその件数を渡し、違えば 'count changed'。確認待ち（proposed）と確定（confirmed）は動かさず件数だけ出す（D16 の推し (a)）。
--   中身：表 4（shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions＝標準型）・書く関数 6＋読む関数 1（SECURITY DEFINER・冒頭 null guard・課金ゲート・owner／自店 manager・audit）・
--     内部専用 6（4 ロール明示 revoke・grant なし）。既存の関数は作り直さない。demo_org_reset は触らない
--     （新しい表は stores／casts に on delete cascade＝デモの wipe で一緒に消える・デモの見本に段を入れるのは後の便＝load の一覧に足す）。
--   数：本番の今（12/8 17:43 の読み＝0282 の後）関数 545・表 137・ポリシー 158 → この本体の後 558・141・162（E-2・E-3・F が足す数は分からない＝当てる直前にその時の本番の数で事前確認と検証を書き直す）。
--   翻訳元：0208 set_cast_rank_shift_time（柵・時刻の CHECK）・0158 payroll_attentions（policy）・0176 shift_periods_auto_close（定時の関数と audit_log_write_service）・
--     0014/0201s/0241 cast_sales_aggregate／_subtotal（給与と同じ売上）・0138 日報の解除（締まっている＝行があり、解除中でない）・0277 shift_day_visible_to_cast（本人に見えるか）。
--   貼る前: docs/tmp/plan_1203/T/v1_1208/m0292/pre.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（貼った後）: docs/tmp/plan_1203/T/v1_1208/m0292/ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs と同じ数を返す行・各行の ok が全部 true）。
--   定時の登録は別ファイル m0292/cron.sql（この本体の後・Agoora の手貼り）。
begin;
set local lock_timeout = '10s';

-- ===== 表 1：段の表（店ごと・2〜5 段・最下段は 0 円） =====
create table public.shift_tiers (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.orgs(id),
  store_id        uuid not null references public.stores(id) on delete cascade,
  name            text not null check (length(btrim(name)) between 1 and 20),
  min_sales       integer not null check (min_sales between 0 and 100000000),
  shift_start_min integer not null check (shift_start_min between 0 and 1439),
  shift_end_min   integer not null check (shift_end_min between 1 and 2879),
  sort_order      integer not null default 0,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint shift_tiers_time_check check (shift_end_min > shift_start_min)
);
create index shift_tiers_store_idx on public.shift_tiers (store_id);
create unique index shift_tiers_store_min_uq on public.shift_tiers (store_id, min_sales) where is_active;         -- D2：同じ額の段は持てない
create unique index shift_tiers_store_name_uq on public.shift_tiers (store_id, lower(btrim(name))) where is_active;
alter table public.shift_tiers enable row level security;
create policy shift_tiers_select on public.shift_tiers for select using (
  org_id = public.auth_org_id() and (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and store_id = public.auth_store_id()))
);
revoke all on table public.shift_tiers from public, anon, authenticated;
grant select on table public.shift_tiers to authenticated;
comment on table public.shift_tiers is '★0292（旧 0221）（起票168）: 出勤の時刻の段（店ごと）。min_sales 以上の前の期の売上でこの段。最下段は 0 円。ランク（cast_ranks）とは別の物';

-- ===== 表 2：店 × 期の判定の記録（お知らせの元） =====
create table public.shift_tier_runs (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id),
  store_id    uuid not null references public.stores(id) on delete cascade,
  period_key  text not null check (period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])(-H[12])?$'),
  source_from date not null,
  source_to   date not null,
  sales_basis text not null check (sales_basis in ('due', 'subtotal')),
  detail      jsonb not null default '{}'::jsonb,
  ran_at      timestamptz not null default now(),
  ran_by      uuid null references public.users(id),   -- null＝定時の処理
  constraint shift_tier_runs_range_check check (source_from <= source_to),
  constraint shift_tier_runs_store_period_uq unique (store_id, period_key)
);
create index shift_tier_runs_org_idx on public.shift_tier_runs (org_id);
alter table public.shift_tier_runs enable row level security;
create policy shift_tier_runs_select on public.shift_tier_runs for select using (
  org_id = public.auth_org_id() and (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and store_id = public.auth_store_id()))
);
revoke all on table public.shift_tier_runs from public, anon, authenticated;
grant select on table public.shift_tier_runs to authenticated;
comment on table public.shift_tier_runs is '★0292（旧 0221）（起票168）: 店 × 期の段の判定（1 回だけ）。detail に境目の表の写し・人数（上がった／下がった／同じ／初めて／実績なし／対象外／手の直しを残した）';

-- ===== 表 3：人 × 期の段 =====
create table public.shift_tier_assignments (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs(id),
  store_id     uuid not null references public.stores(id) on delete cascade,
  cast_id      uuid not null references public.casts(id) on delete cascade,
  period_key   text not null check (period_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])(-H[12])?$'),
  tier_id      uuid not null references public.shift_tiers(id),
  prev_tier_id uuid null references public.shift_tiers(id),
  sales        bigint null,                                  -- 前の期の売上（実績なし・手の直しは null のことがある）
  source       text not null check (source in ('auto', 'no_record', 'manual')),
  run_id       uuid null references public.shift_tier_runs(id) on delete set null,
  decided_by   uuid null references public.users(id),
  reason       text null check (reason is null or length(reason) <= 200),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint shift_tier_assignments_uq unique (store_id, cast_id, period_key)
);
create index shift_tier_assignments_period_idx on public.shift_tier_assignments (store_id, period_key);
create index shift_tier_assignments_cast_idx on public.shift_tier_assignments (cast_id);
create index shift_tier_assignments_org_idx on public.shift_tier_assignments (org_id);
alter table public.shift_tier_assignments enable row level security;
create policy shift_tier_assignments_select on public.shift_tier_assignments for select using (
  org_id = public.auth_org_id() and (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and store_id = public.auth_store_id()))
);
revoke all on table public.shift_tier_assignments from public, anon, authenticated;
grant select on table public.shift_tier_assignments to authenticated;
comment on table public.shift_tier_assignments is '★0292（旧 0221）（起票168）: 人 × 期の段。auto＝前の期の売上で決めた・no_record＝前の期に売上の行が無い（最下段）・manual＝店長／オーナーが直した（判定は上書きしない）';

-- ===== 表 4：自動の対象から外す人 =====
create table public.shift_tier_exclusions (
  cast_id    uuid primary key references public.casts(id) on delete cascade,
  org_id     uuid not null references public.orgs(id),
  store_id   uuid not null references public.stores(id) on delete cascade,
  reason     text null check (reason is null or length(reason) <= 200),
  created_by uuid null references public.users(id),
  created_at timestamptz not null default now()
);
create index shift_tier_exclusions_store_idx on public.shift_tier_exclusions (store_id);
create index shift_tier_exclusions_org_idx on public.shift_tier_exclusions (org_id);
alter table public.shift_tier_exclusions enable row level security;
create policy shift_tier_exclusions_select on public.shift_tier_exclusions for select using (
  org_id = public.auth_org_id() and (public.auth_role() = 'owner' or (public.auth_role() = 'manager' and store_id = public.auth_store_id()))
);
revoke all on table public.shift_tier_exclusions from public, anon, authenticated;
grant select on table public.shift_tier_exclusions to authenticated;
comment on table public.shift_tier_exclusions is '★0292（旧 0221）（起票168）: 段の自動の付け替えから外す人（判定で飛ばす＝前の段を引き継ぐ）。休職の印の代わりにも使う（D11）';

-- ===== 内部専用 1：期のキー（店の settlement_cycle：half は半月・ほかは月＝D5） =====
CREATE OR REPLACE FUNCTION public.shift_tier_period_key_of(p_store_id uuid, p_date date)
 RETURNS text
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select case when coalesce(s.settings_json->>'settlement_cycle', '') = 'half'
              then to_char(p_date, 'YYYY-MM') || case when extract(day from p_date) <= 15 then '-H1' else '-H2' end
              else to_char(p_date, 'YYYY-MM') end
    from public.stores s where s.id = p_store_id and p_date is not null;
$function$;
revoke all on function public.shift_tier_period_key_of(uuid, date) from public, anon, authenticated, service_role;

-- ===== 内部専用 2：期のキー → 暦日の範囲（[初日, 末日+1)） =====
CREATE OR REPLACE FUNCTION public.shift_tier_period_range_of(p_key text)
 RETURNS daterange
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare
  v_m date;
begin
  if p_key is null or p_key !~ '^[0-9]{4}-(0[1-9]|1[0-2])(-H[12])?$' then raise exception 'bad period'; end if;
  v_m := (substr(p_key, 1, 7) || '-01')::date;
  if length(p_key) = 7 then return daterange(v_m, (v_m + interval '1 month')::date, '[)'); end if;
  if right(p_key, 2) = 'H1' then return daterange(v_m, v_m + 15, '[)'); end if;
  return daterange(v_m + 15, (v_m + interval '1 month')::date, '[)');
end $function$;
revoke all on function public.shift_tier_period_range_of(text) from public, anon, authenticated, service_role;

-- ===== 内部専用 3：前の期の売上（給与と同じ式＝店の sales_basis で cast_sales_aggregate か _subtotal・org 条件を自ら含める＝原則 8 の再利用型） =====
CREATE OR REPLACE FUNCTION public.shift_tier_sales_of(p_store_id uuid, p_from date, p_to date)
 RETURNS TABLE(cast_id uuid, sales bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid;
  v_basis text;
begin
  select s.org_id, coalesce(s.settings_json->>'sales_basis', '') into v_org, v_basis from public.stores s where s.id = p_store_id;
  if v_org is null then raise exception 'not found'; end if;
  if v_basis = 'subtotal' then
    return query
      select a.cast_id, sum(a.sales)::bigint
        from public.cast_sales_aggregate_subtotal(p_store_id, p_from, p_to) a
        join public.casts c on c.id = a.cast_id and c.org_id = v_org and c.store_id = p_store_id
       group by a.cast_id;
  else
    return query
      select a.cast_id, sum(a.sales)::bigint
        from public.cast_sales_aggregate(p_store_id, p_from, p_to) a
        join public.casts c on c.id = a.cast_id and c.org_id = v_org and c.store_id = p_store_id
       group by a.cast_id;
  end if;
end $function$;
revoke all on function public.shift_tier_sales_of(uuid, date, date) from public, anon, authenticated, service_role;

-- ===== 内部専用 4：店 × 期の判定（1 回だけ・2 回目以降は 0 で戻る・手の直しは上書きしない） =====
CREATE OR REPLACE FUNCTION public.shift_tier_apply(p_store_id uuid, p_period_key text, p_actor uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid;
  v_settings jsonb;
  v_range    daterange;
  v_prev_key text;
  v_prange   daterange;
  v_from     date;
  v_to       date;
  v_basis    text;
  v_base     uuid;
  v_tiers    jsonb;
  v_run      uuid;
  v_report   boolean;
  v_detail   jsonb;
  r          record;
  v_tier     uuid;
  v_ins      uuid;
  v_n        int := 0;
  c_up int := 0; c_down int := 0; c_same int := 0; c_first int := 0; c_norec int := 0; c_excl int := 0; c_kept int := 0;
  v_new_min  int;
  v_prev_min int;
begin
  select s.org_id, s.settings_json into v_org, v_settings from public.stores s where s.id = p_store_id;
  if v_org is null then raise exception 'not found'; end if;
  v_range := public.shift_tier_period_range_of(p_period_key);
  if p_period_key is distinct from public.shift_tier_period_key_of(p_store_id, lower(v_range)) then raise exception 'bad period'; end if;   -- 店の期の形と合わないキー
  select t.id into v_base from public.shift_tiers t where t.store_id = p_store_id and t.is_active order by t.min_sales, t.sort_order limit 1;
  if v_base is null then return 0; end if;   -- 段の無い店は何もしない（runs も書かない＝後で段を作れば判定できる）
  perform pg_advisory_xact_lock(hashtext('shift_tier:' || p_store_id::text || ':' || p_period_key));
  v_prev_key := public.shift_tier_period_key_of(p_store_id, lower(v_range) - 1);
  v_prange := public.shift_tier_period_range_of(v_prev_key);
  v_from := lower(v_prange);
  v_to := upper(v_prange) - 1;
  v_basis := case when coalesce(v_settings->>'sales_basis', '') = 'subtotal' then 'subtotal' else 'due' end;   -- D12：判定のときの基準で前の期全体
  v_report := exists (select 1 from public.daily_reports d where d.store_id = p_store_id and d.biz_date = v_to and not (d.reopened_at is not null and d.reclosed_at is null));
  select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'min_sales', t.min_sales, 'start_min', t.shift_start_min, 'end_min', t.shift_end_min) order by t.min_sales)
    into v_tiers from public.shift_tiers t where t.store_id = p_store_id and t.is_active;
  insert into public.shift_tier_runs (org_id, store_id, period_key, source_from, source_to, sales_basis, ran_by, detail)
  values (v_org, p_store_id, p_period_key, v_from, v_to, v_basis, p_actor, jsonb_build_object('tiers', v_tiers))
  on conflict (store_id, period_key) do nothing
  returning id into v_run;
  if v_run is null then return 0; end if;   -- 判定済み（cron と「今すぐ判定」が重なっても片方だけ）

  for r in
    select c.id as cast_id,
           (x.cast_id is not null) as excluded,
           sa.sales,
           (sa.cast_id is not null) as has_rec,
           pa.tier_id as prev_tier
      from public.casts c
      left join public.shift_tier_exclusions x on x.cast_id = c.id
      left join public.shift_tier_sales_of(p_store_id, v_from, v_to) sa on sa.cast_id = c.id
      left join public.shift_tier_assignments pa on pa.store_id = p_store_id and pa.cast_id = c.id and pa.period_key = v_prev_key
     where c.store_id = p_store_id and c.org_id = v_org and c.is_active   -- D11：退店（is_active=false・left_on あり）は判定しない
     order by c.id
  loop
    if r.excluded then c_excl := c_excl + 1; continue; end if;
    v_tier := null;
    if r.has_rec then
      select t.id into v_tier from public.shift_tiers t
       where t.store_id = p_store_id and t.is_active and t.min_sales <= r.sales
       order by t.min_sales desc limit 1;
    end if;
    v_tier := coalesce(v_tier, v_base);   -- D3：前の期に売上の行が無い人は最下段
    v_ins := null;
    insert into public.shift_tier_assignments (org_id, store_id, cast_id, period_key, tier_id, prev_tier_id, sales, source, run_id)
    values (v_org, p_store_id, r.cast_id, p_period_key, v_tier, r.prev_tier, case when r.has_rec then r.sales end, case when r.has_rec then 'auto' else 'no_record' end, v_run)
    on conflict (store_id, cast_id, period_key) do nothing
    returning id into v_ins;
    if v_ins is null then c_kept := c_kept + 1; continue; end if;   -- 手の直し（先に入れた行）は上書きしない
    v_n := v_n + 1;
    if not r.has_rec then
      c_norec := c_norec + 1;
    elsif r.prev_tier is null then
      c_first := c_first + 1;
    else
      select t.min_sales into v_new_min from public.shift_tiers t where t.id = v_tier;
      select t.min_sales into v_prev_min from public.shift_tiers t where t.id = r.prev_tier;
      if v_new_min > v_prev_min then c_up := c_up + 1;
      elsif v_new_min < v_prev_min then c_down := c_down + 1;
      else c_same := c_same + 1; end if;
    end if;
  end loop;

  v_detail := jsonb_build_object(
    'tiers', v_tiers, 'prev_key', v_prev_key, 'sales_basis', v_basis, 'report_closed', v_report,
    'counts', jsonb_build_object('assigned', v_n, 'up', c_up, 'down', c_down, 'same', c_same, 'first', c_first, 'no_record', c_norec, 'excluded', c_excl, 'kept', c_kept));
  update public.shift_tier_runs set detail = v_detail where id = v_run;
  if p_actor is null then   -- 定時の処理（行い手なし）の記録。「今すぐ判定」は呼び出し元の shift_tier_run_now が audit_log_write で残す
    perform public.audit_log_write_service(v_org, null, 'shift_tier_apply', 'shift_tier_runs:' || v_run::text, null, v_detail, p_store_id);
  end if;
  return v_n;
end $function$;
revoke all on function public.shift_tier_apply(uuid, text, uuid) from public, anon, authenticated, service_role;

-- ===== 内部専用 5：定時の処理（pg_cron から直に呼ぶ＝0292_cron.sql）。戻り＝判定した店の数 =====
CREATE OR REPLACE FUNCTION public.shift_tier_apply_all()
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  r       record;
  v_today date;
  v_key   text;
  v_range daterange;
  v_ok    boolean;
  v_n     int := 0;
begin
  for r in select s.id from public.stores s where exists (select 1 from public.shift_tiers t where t.store_id = s.id and t.is_active) order by s.id loop
    begin
      v_today := public.biz_date_of(r.id, now());
      v_key := public.shift_tier_period_key_of(r.id, v_today);
      continue when exists (select 1 from public.shift_tier_runs x where x.store_id = r.id and x.period_key = v_key);
      v_range := public.shift_tier_period_range_of(v_key);
      -- D13：前の期の最終営業日の日報が締まっていれば今の回・締まっていなければ期の初日の JST 15:00 以降の最初の回
      v_ok := exists (select 1 from public.daily_reports d where d.store_id = r.id and d.biz_date = lower(v_range) - 1 and not (d.reopened_at is not null and d.reclosed_at is null))
           or (now() at time zone 'Asia/Tokyo') >= (lower(v_range) + time '15:00');
      if v_ok then
        perform public.shift_tier_apply(r.id, v_key, null);
        if exists (select 1 from public.shift_tier_runs x where x.store_id = r.id and x.period_key = v_key) then v_n := v_n + 1; end if;
      end if;
    exception when others then
      raise warning 'shift_tier_apply_all store % : %', r.id, sqlerrm;   -- 1 店の失敗で他の店を止めない
    end;
  end loop;
  return v_n;
end $function$;
revoke all on function public.shift_tier_apply_all() from public, anon, authenticated, service_role;

-- ===== 内部専用 6：D16 のそろえる対象（その期の明日以降のシフト × 段が変わった人） =====
--   kind：target＝未送信（planned）で時刻が前の段の初期値のまま（そろえる）／held＝確認待ち・確定で前の段の初期値のまま（動かさない）／
--         edited＝前の段の初期値と違う（手で直した・希望から作った＝動かさない）／aligned＝もう新しい段の時刻
CREATE OR REPLACE FUNCTION public.shift_tier_realign_rows(p_store_id uuid, p_period_key text)
 RETURNS TABLE(shift_id uuid, cast_id uuid, shift_date date, status text, kind text, new_start_hm text, new_end_hm text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with st as (select s.id, s.org_id from public.stores s where s.id = p_store_id),
  rg as (select public.shift_tier_period_range_of(p_period_key) as r, public.biz_date_of(p_store_id, now()) as today),
  x as (
    select sh.id, sh.cast_id, sh.date, sh.status, sh.start_hm, sh.end_hm,
           lpad((pt.shift_start_min / 60)::text, 2, '0') || ':' || lpad((pt.shift_start_min % 60)::text, 2, '0') as p_s,
           lpad((pt.shift_end_min / 60)::text, 2, '0') || ':' || lpad((pt.shift_end_min % 60)::text, 2, '0') as p_e,
           lpad((nt.shift_start_min / 60)::text, 2, '0') || ':' || lpad((nt.shift_start_min % 60)::text, 2, '0') as n_s,
           lpad((nt.shift_end_min / 60)::text, 2, '0') || ':' || lpad((nt.shift_end_min % 60)::text, 2, '0') as n_e
      from st cross join rg
      join public.shifts sh on sh.store_id = st.id and sh.org_id = st.org_id and sh.date >= lower(rg.r) and sh.date < upper(rg.r) and sh.date > rg.today
      join public.casts c on c.id = sh.cast_id and c.is_active
      join public.shift_tier_assignments a on a.store_id = st.id and a.org_id = st.org_id and a.cast_id = sh.cast_id and a.period_key = p_period_key
      join public.shift_tiers pt on pt.id = a.prev_tier_id
      join public.shift_tiers nt on nt.id = a.tier_id
     where a.tier_id <> a.prev_tier_id
       and (pt.shift_start_min, pt.shift_end_min) is distinct from (nt.shift_start_min, nt.shift_end_min)
  )
  select x.id, x.cast_id, x.date, x.status,
         case when x.start_hm = x.n_s and x.end_hm = x.n_e then 'aligned'
              when not (x.start_hm = x.p_s and x.end_hm = x.p_e) then 'edited'
              when x.status = 'planned' then 'target'
              else 'held' end,
         x.n_s, x.n_e
    from x;
$function$;
revoke all on function public.shift_tier_realign_rows(uuid, text) from public, anon, authenticated, service_role;

-- ===== 書く関数 1：段を作る・直す（owner／自店 manager＝D15） =====
CREATE OR REPLACE FUNCTION public.shift_tier_set(p_id uuid, p_store_id uuid, p_name text, p_min_sales integer, p_start_min integer, p_end_min integer, p_sort integer, p_is_active boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_st     uuid := public.auth_store_id();
  v_store  uuid;
  v_sorg   uuid;
  v_row    public.shift_tiers;
  v_before jsonb;
  v_id     uuid;
  v_name   text := btrim(coalesce(p_name, ''));
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_id is null then
    v_store := p_store_id;
  else
    select * into v_row from public.shift_tiers where id = p_id and org_id = v_org;
    if v_row.id is null then raise exception 'not found'; end if;
    v_store := v_row.store_id;
    if p_store_id is not null and p_store_id <> v_store then raise exception 'bad args'; end if;
  end if;
  select s.org_id into v_sorg from public.stores s where s.id = v_store;
  if v_sorg is null or v_sorg <> v_org then raise exception 'forbidden'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> v_store then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if p_is_active is null then raise exception 'bad args'; end if;   -- 原則 7：UI から常に明示値
  if length(v_name) < 1 or length(v_name) > 20 then raise exception 'bad name'; end if;
  if p_min_sales is null or p_min_sales < 0 or p_min_sales > 100000000 then raise exception 'bad amount'; end if;
  if p_start_min is null or p_end_min is null or p_start_min < 0 or p_start_min > 1439 or p_end_min <= p_start_min or p_end_min > 2879 then raise exception 'bad time'; end if;   -- 0208 と同じ線
  if p_is_active then
    if exists (select 1 from public.shift_tiers t where t.store_id = v_store and t.is_active and t.min_sales = p_min_sales and t.id is distinct from p_id) then raise exception 'duplicate threshold'; end if;   -- D2
    if exists (select 1 from public.shift_tiers t where t.store_id = v_store and t.is_active and lower(btrim(t.name)) = lower(v_name) and t.id is distinct from p_id) then raise exception 'duplicate name'; end if;
    if (select count(*) from public.shift_tiers t where t.store_id = v_store and t.is_active and t.id is distinct from p_id) >= 5 then raise exception 'too many tiers'; end if;   -- D1：5 段まで
  end if;
  if p_id is null then
    v_before := null;
    insert into public.shift_tiers (org_id, store_id, name, min_sales, shift_start_min, shift_end_min, sort_order, is_active)
    values (v_org, v_store, v_name, p_min_sales, p_start_min, p_end_min, coalesce(p_sort, 0), p_is_active)
    returning id into v_id;
  else
    v_before := to_jsonb(v_row);
    update public.shift_tiers
       set name = v_name, min_sales = p_min_sales, shift_start_min = p_start_min, shift_end_min = p_end_min,
           sort_order = coalesce(p_sort, sort_order), is_active = p_is_active, updated_at = now()
     where id = p_id;
    v_id := p_id;
  end if;
  -- 最下段（0 円）が無くなる操作は断る（有効な段が 1 つでもあるとき）
  if exists (select 1 from public.shift_tiers t where t.store_id = v_store and t.is_active)
     and not exists (select 1 from public.shift_tiers t where t.store_id = v_store and t.is_active and t.min_sales = 0) then
    raise exception 'need base tier';
  end if;
  perform public.audit_log_write(p_action => 'shift_tier_set', p_target => 'shift_tiers:' || v_id::text, p_before => v_before,
    p_after => (select to_jsonb(t) from public.shift_tiers t where t.id = v_id), p_store_id => v_store);
  return v_id;
end $function$;
revoke execute on function public.shift_tier_set(uuid, uuid, text, integer, integer, integer, integer, boolean) from public, anon;
grant execute on function public.shift_tier_set(uuid, uuid, text, integer, integer, integer, integer, boolean) to authenticated;

-- ===== 書く関数 2：段を外す（無効にする・行は残す＝過去の期の行が指す。最下段はほかの段があるうちは外せない） =====
CREATE OR REPLACE FUNCTION public.shift_tier_remove(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_st   uuid := public.auth_store_id();
  v_row  public.shift_tiers;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select * into v_row from public.shift_tiers where id = p_id and org_id = v_org;
  if v_row.id is null then raise exception 'not found'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> v_row.store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if not v_row.is_active then return p_id; end if;
  update public.shift_tiers set is_active = false, updated_at = now() where id = p_id;
  if exists (select 1 from public.shift_tiers t where t.store_id = v_row.store_id and t.is_active)
     and not exists (select 1 from public.shift_tiers t where t.store_id = v_row.store_id and t.is_active and t.min_sales = 0) then
    raise exception 'need base tier';
  end if;
  perform public.audit_log_write(p_action => 'shift_tier_remove', p_target => 'shift_tiers:' || p_id::text, p_before => to_jsonb(v_row),
    p_after => (select to_jsonb(t) from public.shift_tiers t where t.id = p_id), p_store_id => v_row.store_id);
  return p_id;
end $function$;
revoke execute on function public.shift_tier_remove(uuid) from public, anon;
grant execute on function public.shift_tier_remove(uuid) to authenticated;

-- ===== 書く関数 3：店長が手で直す（今の期と次の期だけ・判定は上書きしない＝D4 次の期は自動に戻る） =====
CREATE OR REPLACE FUNCTION public.shift_tier_assign(p_cast_id uuid, p_period_key text, p_tier_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_st     uuid := public.auth_store_id();
  v_cast   public.casts;
  v_tier   public.shift_tiers;
  v_actor  uuid;
  v_cur    text;
  v_next   text;
  v_before jsonb;
  v_prev   uuid;
  v_id     uuid;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select * into v_cast from public.casts where id = p_cast_id and org_id = v_org;
  if v_cast.id is null then raise exception 'not found'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> v_cast.store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  select * into v_tier from public.shift_tiers where id = p_tier_id and store_id = v_cast.store_id and is_active;
  if v_tier.id is null then raise exception 'not found'; end if;
  if p_reason is not null and length(p_reason) > 200 then raise exception 'bad reason'; end if;
  v_cur := public.shift_tier_period_key_of(v_cast.store_id, public.biz_date_of(v_cast.store_id, now()));
  v_next := public.shift_tier_period_key_of(v_cast.store_id, upper(public.shift_tier_period_range_of(v_cur)));
  if p_period_key is null or p_period_key not in (v_cur, v_next) then raise exception 'closed period'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  select to_jsonb(a) into v_before from public.shift_tier_assignments a where a.store_id = v_cast.store_id and a.cast_id = p_cast_id and a.period_key = p_period_key;
  if v_before is null then
    select a.tier_id into v_prev from public.shift_tier_assignments a
     where a.store_id = v_cast.store_id and a.cast_id = p_cast_id
       and a.period_key = public.shift_tier_period_key_of(v_cast.store_id, lower(public.shift_tier_period_range_of(p_period_key)) - 1);
  end if;
  insert into public.shift_tier_assignments (org_id, store_id, cast_id, period_key, tier_id, prev_tier_id, sales, source, decided_by, reason)
  values (v_org, v_cast.store_id, p_cast_id, p_period_key, p_tier_id, v_prev, null, 'manual', v_actor, nullif(btrim(coalesce(p_reason, '')), ''))
  on conflict (store_id, cast_id, period_key) do update
     set tier_id = excluded.tier_id, source = 'manual', decided_by = excluded.decided_by, reason = excluded.reason, updated_at = now()
  returning id into v_id;
  perform public.audit_log_write(p_action => 'shift_tier_assign', p_target => 'shift_tier_assignments:' || v_id::text, p_before => v_before,
    p_after => (select to_jsonb(a) from public.shift_tier_assignments a where a.id = v_id), p_store_id => v_cast.store_id, p_reason => p_reason);
  return v_id;
end $function$;
revoke execute on function public.shift_tier_assign(uuid, text, uuid, text) from public, anon;
grant execute on function public.shift_tier_assign(uuid, text, uuid, text) to authenticated;

-- ===== 書く関数 4：自動の対象から外す／戻す（p_excluded は明示値） =====
CREATE OR REPLACE FUNCTION public.shift_tier_exclude_set(p_cast_id uuid, p_excluded boolean, p_reason text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_st     uuid := public.auth_store_id();
  v_cast   public.casts;
  v_actor  uuid;
  v_before jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select * into v_cast from public.casts where id = p_cast_id and org_id = v_org;
  if v_cast.id is null then raise exception 'not found'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> v_cast.store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if p_excluded is null then raise exception 'bad args'; end if;
  if p_reason is not null and length(p_reason) > 200 then raise exception 'bad reason'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  select to_jsonb(x) into v_before from public.shift_tier_exclusions x where x.cast_id = p_cast_id;
  if p_excluded then
    insert into public.shift_tier_exclusions (cast_id, org_id, store_id, reason, created_by)
    values (p_cast_id, v_org, v_cast.store_id, nullif(btrim(coalesce(p_reason, '')), ''), v_actor)
    on conflict (cast_id) do update set reason = excluded.reason;
  else
    delete from public.shift_tier_exclusions where cast_id = p_cast_id;
  end if;
  perform public.audit_log_write(p_action => 'shift_tier_exclude_set', p_target => 'casts:' || p_cast_id::text, p_before => v_before,
    p_after => (select to_jsonb(x) from public.shift_tier_exclusions x where x.cast_id = p_cast_id), p_store_id => v_cast.store_id, p_reason => p_reason);
  return p_excluded;
end $function$;
revoke execute on function public.shift_tier_exclude_set(uuid, boolean, text) from public, anon;
grant execute on function public.shift_tier_exclude_set(uuid, boolean, text) to authenticated;

-- ===== 書く関数 5：今すぐ判定（今の期のキー・判定済みなら 0＝冪等） =====
CREATE OR REPLACE FUNCTION public.shift_tier_run_now(p_store_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid := public.auth_org_id();
  v_role  text := public.auth_role();
  v_st    uuid := public.auth_store_id();
  v_sorg  uuid;
  v_actor uuid;
  v_key   text;
  v_n     int;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select s.org_id into v_sorg from public.stores s where s.id = p_store_id;
  if v_sorg is null or v_sorg <> v_org then raise exception 'forbidden'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> p_store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if not exists (select 1 from public.shift_tiers t where t.store_id = p_store_id and t.is_active) then raise exception 'no tiers'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  v_key := public.shift_tier_period_key_of(p_store_id, public.biz_date_of(p_store_id, now()));
  v_n := public.shift_tier_apply(p_store_id, v_key, v_actor);
  perform public.audit_log_write(p_action => 'shift_tier_run_now', p_target => 'stores:' || p_store_id::text, p_before => null,
    p_after => jsonb_build_object('period_key', v_key, 'assigned', v_n,
      'detail', (select x.detail from public.shift_tier_runs x where x.store_id = p_store_id and x.period_key = v_key)), p_store_id => p_store_id);
  return v_n;
end $function$;
revoke execute on function public.shift_tier_run_now(uuid) from public, anon;
grant execute on function public.shift_tier_run_now(uuid) to authenticated;

-- ===== 読む関数：D16 の押す前の件数（書かない＝課金ゲートと audit なし） =====
CREATE OR REPLACE FUNCTION public.shift_tier_realign_preview(p_store_id uuid, p_period_key text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_st   uuid := public.auth_store_id();
  v_sorg uuid;
  v_cur  text;
  v_next text;
  v_out  jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  select s.org_id into v_sorg from public.stores s where s.id = p_store_id;
  if v_sorg is null or v_sorg <> v_org then raise exception 'forbidden'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> p_store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  v_cur := public.shift_tier_period_key_of(p_store_id, public.biz_date_of(p_store_id, now()));
  v_next := public.shift_tier_period_key_of(p_store_id, upper(public.shift_tier_period_range_of(v_cur)));
  if p_period_key is null or p_period_key not in (v_cur, v_next) then raise exception 'closed period'; end if;
  select jsonb_build_object(
           'target',  count(*) filter (where x.kind = 'target'),
           'held',    count(*) filter (where x.kind = 'held'),
           'edited',  count(*) filter (where x.kind = 'edited'),
           'aligned', count(*) filter (where x.kind = 'aligned'),
           'casts',   count(distinct x.cast_id) filter (where x.kind = 'target'))
    into v_out
    from public.shift_tier_realign_rows(p_store_id, p_period_key) x;
  return v_out;
end $function$;
revoke execute on function public.shift_tier_realign_preview(uuid, text) from public, anon;
grant execute on function public.shift_tier_realign_preview(uuid, text) to authenticated;

-- ===== 書く関数 6：D16 そろえる（押したときだけ・件数が押す前と違えば 'count changed'・未送信の行だけ） =====
CREATE OR REPLACE FUNCTION public.shift_tier_realign(p_store_id uuid, p_period_key text, p_expected integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_st     uuid := public.auth_store_id();
  v_sorg   uuid;
  v_cur    text;
  v_next   text;
  v_cnt    int;
  v_n      int := 0;
  v_before jsonb;
  r        record;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select s.org_id into v_sorg from public.stores s where s.id = p_store_id;
  if v_sorg is null or v_sorg <> v_org then raise exception 'forbidden'; end if;
  if v_role = 'owner' then null;
  elsif v_role = 'manager' then if v_st is null or v_st <> p_store_id then raise exception 'forbidden'; end if;
  else raise exception 'forbidden'; end if;
  if p_expected is null or p_expected < 0 then raise exception 'bad args'; end if;
  v_cur := public.shift_tier_period_key_of(p_store_id, public.biz_date_of(p_store_id, now()));
  v_next := public.shift_tier_period_key_of(p_store_id, upper(public.shift_tier_period_range_of(v_cur)));
  if p_period_key is null or p_period_key not in (v_cur, v_next) then raise exception 'closed period'; end if;
  perform pg_advisory_xact_lock(hashtext('shift_tier_realign:' || p_store_id::text || ':' || p_period_key));
  select count(*) into v_cnt from public.shift_tier_realign_rows(p_store_id, p_period_key) x where x.kind = 'target';
  if v_cnt <> p_expected then raise exception 'count changed'; end if;
  for r in select x.shift_id, x.new_start_hm, x.new_end_hm from public.shift_tier_realign_rows(p_store_id, p_period_key) x where x.kind = 'target' order by x.shift_date, x.shift_id loop
    select to_jsonb(s) into v_before from public.shifts s where s.id = r.shift_id and s.org_id = v_org and s.status = 'planned' for update;
    if v_before is null then continue; end if;
    -- ★0292（裁定584 の 3）: 本人に見えている行は動かさない（0277 の後は明日以降の planned はいつも見えない＝今は効かない柵・見える／見えないの正本が変わった時のため）
    if public.shift_day_visible_to_cast(p_store_id, (v_before->>'date')::date, 'planned') then continue; end if;
    update public.shifts set start_hm = r.new_start_hm, end_hm = r.new_end_hm where id = r.shift_id and org_id = v_org;
    v_n := v_n + 1;
    perform public.audit_log_write(p_action => 'shift_tier_realign', p_target => 'shifts:' || r.shift_id::text, p_before => v_before,
      p_after => (select to_jsonb(s) from public.shifts s where s.id = r.shift_id), p_store_id => p_store_id);
  end loop;
  return v_n;
end $function$;
revoke execute on function public.shift_tier_realign(uuid, text, integer) from public, anon;
grant execute on function public.shift_tier_realign(uuid, text, integer) to authenticated;

commit;
