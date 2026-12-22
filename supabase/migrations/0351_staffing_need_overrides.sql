-- 0351_staffing_need_overrides（下書き・12/16 起草・12/18 13:1x 直し・開発の CC・当てるのは相談役の sha256 つきの合図の後だけ）
--   12/18 の直し（相談役 13:01・13:04）：列 updated_by・note・updated_at を外した（updated_at は 13:10＝行を消して入れ直す形なので created_at と同じになる・曜日の表 staffing_needs も updated_by を持たない＝0008:142-151・set_staffing_need も入れない＝0095:85。誰が変えたかは監査 audit_log_write に残る。note は書く道が無い）。元は 下書き_035x_staffing_need_overrides.sql（sha256 9c8038cb…）。
--   日ごとの必要人数（Agoora 12/16 14:26 の 3・相談役 12/16 の 5「紙の案でよい」）。当てる形：S2/当てる形_日ごとの必要人数_1216.md。
--   翻訳元：BANZEN（makanai-shift）0166_req_config_overrides（店×日×帯×職種×min・原本は触らない「この日だけ」の上書き）。NOX は職種を持たない＝position なし。
--   形：表 staffing_need_overrides（店×日×時間帯×required）＋書込の RPC 1 本 set_staffing_need_day（その日の行を全部置き換える・空の配列＝その日の上書きを消して曜日の基本へ戻す）。
--   決まり（当てる形 §2）：その日に上書きの行が 1 つでもあれば、その日は上書きの行だけで数える（曜日の行と混ぜない）・臨時休業が先・過ぎた日（店の営業日で今日より前）は直せない。
--   0003 の標準型：create table → index → RLS → SELECT ポリシー（staffing_needs と同じ）→ revoke all → grant select to authenticated。
--   二重防御：auth_org_id の null guard・revoke public, anon・grant authenticated・役割は auth_role のハードコード（set_staffing_need と同じ：owner／自店の manager／シフト ON のスタッフ）・audit_log_write。
--   検証クエリ：S2/検証_0351_staffing_need_overrides_台本.sql（apply_mig の --verify）と 検証_0351_staffing_need_overrides_役.sql（検証_役を流す.mjs）（先頭に貼り先の証明）。
begin;

create table public.staffing_need_overrides (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.orgs(id),
  store_id uuid not null references public.stores(id) on delete cascade, -- ★店を消す時（デモの入れ直し等）に残らない。demo_org_reset（0200b:81）は会社ごとに表を消した後に店を消す＝この表は店と一緒に消える・入れる中身にも無い＝直しは要らない（12/18 に読んだ）
  date date not null,
  from_min integer not null,
  to_min integer not null,
  required integer not null,
  created_at timestamptz not null default now(),
  constraint staffing_need_overrides_band_chk check (from_min >= 0 and from_min < to_min and to_min <= 2880), -- staffing_needs と同じ（翌の分は +1440）
  constraint staffing_need_overrides_required_chk check (required >= 0 and required <= 99),
  constraint staffing_need_overrides_uq unique (store_id, date, from_min)
);
create index staffing_need_overrides_org_idx on public.staffing_need_overrides (org_id);
create index staffing_need_overrides_store_date_idx on public.staffing_need_overrides (store_id, date);

alter table public.staffing_need_overrides enable row level security;
create policy staffing_need_overrides_select on public.staffing_need_overrides for select
  using (org_id = public.auth_org_id() and (public.auth_role() = 'owner' or store_id = public.auth_store_id()) and public.auth_role() <> 'cast');
revoke all on table public.staffing_need_overrides from public, anon, authenticated;
grant select on table public.staffing_need_overrides to authenticated;

-- その日の上書きを全部置き換える。p_rows＝[{from_min, to_min, required}]（空の配列＝その日の上書きを消す＝曜日の基本へ戻る）
create or replace function public.set_staffing_need_day(p_store_id uuid, p_date date, p_rows jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org uuid := public.auth_org_id();
  v_owner uuid; v_before jsonb; v_after jsonb; v_e jsonb; v_from int; v_to int; v_req int; v_n int := 0;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select org_id into v_owner from public.stores where id = p_store_id;
  if v_owner is null or v_owner <> v_org then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if p_date is null then raise exception 'bad date'; end if;
  if p_date < public.biz_date_of(p_store_id, now()) then raise exception 'past day'; end if; -- 過ぎた日は直せない（店の営業日で今日より前）
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 24 then raise exception 'bad rows'; end if;
  -- 行の形と重なり（同じ日の帯どうしが交わらない＝足りない数の二重の数えを防ぐ・set_staffing_need の 'overlap' と同じ考え）
  for v_e in select * from jsonb_array_elements(p_rows) loop
    v_from := (v_e->>'from_min')::int; v_to := (v_e->>'to_min')::int; v_req := (v_e->>'required')::int;
    if v_from is null or v_to is null or v_from < 0 or v_to > 2880 or v_from >= v_to then raise exception 'bad band'; end if;
    if v_req is null or v_req < 0 or v_req > 99 then raise exception 'bad required'; end if;
  end loop;
  if exists (
    select 1 from jsonb_array_elements(p_rows) a, jsonb_array_elements(p_rows) b
    where (a->>'from_min')::int <> (b->>'from_min')::int
      and (a->>'from_min')::int < (b->>'to_min')::int and (b->>'from_min')::int < (a->>'to_min')::int
  ) or (select count(*) from jsonb_array_elements(p_rows)) <> (select count(distinct (e->>'from_min')::int) from jsonb_array_elements(p_rows) e) then
    raise exception 'overlap';
  end if;
  select coalesce(jsonb_agg(to_jsonb(o) order by o.from_min), '[]'::jsonb) into v_before
    from public.staffing_need_overrides o where o.store_id = p_store_id and o.date = p_date;
  delete from public.staffing_need_overrides where store_id = p_store_id and date = p_date;
  insert into public.staffing_need_overrides (org_id, store_id, date, from_min, to_min, required)
  select v_org, p_store_id, p_date, (e->>'from_min')::int, (e->>'to_min')::int, (e->>'required')::int
    from jsonb_array_elements(p_rows) e;
  get diagnostics v_n = row_count;
  select coalesce(jsonb_agg(to_jsonb(o) order by o.from_min), '[]'::jsonb) into v_after
    from public.staffing_need_overrides o where o.store_id = p_store_id and o.date = p_date;
  perform public.audit_log_write('set_staffing_need_day', 'staffing_need_overrides:' || p_store_id::text || ':' || p_date::text, v_before, v_after, p_store_id);
  return v_n;
end;
$$;
revoke execute on function public.set_staffing_need_day(uuid, date, jsonb) from public, anon;
grant execute on function public.set_staffing_need_day(uuid, date, jsonb) to authenticated;

commit;
