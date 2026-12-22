-- 0355_shift_plan_marks（まとめて入れて外す：外した跡と相談の印の表・印を書く関数・確定の時に希望を採用にする確定の関数）★起草だけ・当てていない（12/17・開発の CC・相談役 12/17 17:07 の 1）
--   紙：docs/tmp/plan_1203/S2/当てる形_まとめて入れて外す_1217.md と、その足し（当てる形_まとめて入れて外す_足し_1217.md）。
--   決め（相談役 12/17 17:07）：1-c と 2 節＝入れる時も外す時も希望は決めない・確定の時に採用／見送りにする。2-a＝印は確定の後も期間の終わりまで残す。
--   中身：表 1（shift_plan_marks）・関数 2（shift_plan_marks_set／shift_plan_confirm＝どちらも店の側 authenticated・二重防御・監査あり）。今ある関数は替えない。
--   翻訳元：
--     表＝0003（テーブル追加の標準型）・0186 store_special_days（店×日の小さい表）。
--     shift_plan_marks_set＝0321 の shift_bulk_set_daily（役の判定・items の読み方・62 件・時刻の式は写し）。
--     shift_plan_confirm＝0321 の shift_confirm_bulk（本体は写し）に、★0355 の 2 つ（印の行は確定しない・同じ人と日の出勤の希望を採用にして結ぶ）を足した。
--       採用の形は 0304 の shift_wish_decide（status accepted・decided_by・decided_at）と同じ。結ぶ先の shifts.wish_id は 0008 の shifts_wish_id_uidx（1 つの希望に 1 行）で守られる。
--   なぜ mig が要るか：今の shift_wish_decide(true) は同じ日に shifts があると 'duplicate' で断り、採用すると希望の時刻で下書きを作り直す。
--     今の関数だけで「確定の時に採用」をすると、下書きを消す → 採用 →［直す］で替えた時刻を戻す → 確定、の 3〜4 回になり、1 つの手続きにならない。
--   ロールの照合は今の shifts の関数と同じ（owner／manager／シフト ON の staff・店のスコープ）。cast は書けない・読めない（表は店の側だけ）。
--   0351 との順：0354 の後に当てる。0351（日ごとの必要人数・当てない）とは表も関数も重ならない＝どちらが先でも動く。0351 を先に当てた時は、下の柵の数を当てる直前に数え直して替える。
--   前提（12/17 17:1x の本番の読み）：関数 584・表 144・ポリシー 162（0354 を当てても変わらない＝関数を 1 つ消して 1 つ作る）。
--     後：関数 586（+2）・表 145（+1）・ポリシー 163（+1）。
--   検証クエリ：検証_0355_shift_plan_marks.sql（1 本ずつ・先頭は貼り先証明）。当てた後は prosrc を目で見る（"Success" だけを信用しない）。
begin;
set local lock_timeout = '10s';

do $$
declare v_f int; v_t int; v_p int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 584 or v_t <> 144 or v_p <> 162 then raise exception '0355: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  if to_regclass('public.shift_plan_marks') is not null
     or exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname in ('shift_plan_marks_set', 'shift_plan_confirm')) then
    raise exception '0355: shift_plan_marks の表か関数がもうある';
  end if;
end $$;

-- ═══ ★1 表 shift_plan_marks（外した跡と相談の印・1 人 1 日 1 行・店の側だけが読む） ═══
create table public.shift_plan_marks (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.orgs(id) on delete cascade,
  store_id    uuid not null references public.stores(id) on delete cascade,
  cast_id     uuid not null references public.casts(id) on delete cascade,
  date        date not null,
  mark        text not null check (mark in ('excluded', 'ask', 'ask_in')),   -- 外した／相談のまま／相談を「入れる」にした
  origin      text not null check (origin in ('off_based', 'wish_based', 'pattern')),   -- 入れた元：休み希望の対象／出勤の希望／基本の働き方
  start_hm    text,   -- 戻す時に入れ直す時刻（外した時の下書きの時刻）
  end_hm      text,
  created_by  uuid references public.users(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint shift_plan_marks_hm_pair check ((start_hm is null) = (end_hm is null)),
  constraint shift_plan_marks_cast_date_key unique (cast_id, date)
);
comment on table public.shift_plan_marks is '★0355（まとめて入れて外す）: 外した跡（excluded）と相談の印（ask／ask_in）。1 人 1 日 1 行。下書きそのものは shifts（外した下書きは消して、ここに時刻を残す）。確定の後も期間の終わりまで残す（決め 2-a）。書き手＝shift_plan_marks_set だけ。cast は読めない。';
create index shift_plan_marks_store_date_idx on public.shift_plan_marks (store_id, date);
alter table public.shift_plan_marks enable row level security;
create policy shift_plan_marks_select on public.shift_plan_marks
  for select to authenticated
  using (org_id = public.auth_org_id()
         and public.auth_role() <> 'cast'
         and (public.auth_role() = 'owner' or store_id = public.auth_store_id()));
revoke all on table public.shift_plan_marks from public, anon, authenticated;
grant select on table public.shift_plan_marks to authenticated;

-- ═══ ★2 shift_plan_marks_set（1 人分の印を日ごとに書く・mark が null の日は消す） ═══
--   p_items＝[{date, mark: 'excluded'|'ask'|'ask_in'|null, origin, start_hm, end_hm}]・最大 62 件。返りは書いた行と消した行の数の和。
create or replace function public.shift_plan_marks_set(p_cast_id uuid, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_cast record; v_actor uuid; v_elem jsonb; v_d date; v_m text; v_o text; v_s text; v_e text;
  v_seen date[] := '{}'; v_n int := 0; v_k int;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' then raise exception 'bad items'; end if;
  if jsonb_array_length(p_items) = 0 then return 0; end if;
  if jsonb_array_length(p_items) > 62 then raise exception 'too many dates'; end if;
  select * into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  for v_elem in select * from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_elem) <> 'object' then raise exception 'bad items'; end if;
    begin
      v_d := (v_elem ->> 'date')::date;
    exception when others then
      raise exception 'bad date';
    end;
    if v_d is null then raise exception 'bad date'; end if;
    if v_d = any (v_seen) then raise exception 'dup date'; end if;
    v_seen := v_seen || v_d;
    v_m := v_elem ->> 'mark';   -- JSON の null と、キーが無い時は null＝消す

    if v_m is null then
      delete from public.shift_plan_marks where cast_id = p_cast_id and date = v_d;
      get diagnostics v_k = row_count; v_n := v_n + v_k;
      continue;
    end if;

    if v_m not in ('excluded', 'ask', 'ask_in') then raise exception 'bad mark'; end if;
    v_o := v_elem ->> 'origin';
    if v_o is null or v_o not in ('off_based', 'wish_based', 'pattern') then raise exception 'bad origin'; end if;
    v_s := v_elem ->> 'start_hm';
    v_e := v_elem ->> 'end_hm';
    if (v_s is null) <> (v_e is null) then raise exception 'bad time'; end if;
    if v_s is not null and v_s !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    if v_e is not null and v_e !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    -- 確定した人は外れない（決まった形）：その日に確定があれば外した印は書かない
    if v_m = 'excluded' and exists (select 1 from public.shifts s where s.cast_id = p_cast_id and s.date = v_d and s.status = 'confirmed') then
      raise exception 'confirmed day';
    end if;

    insert into public.shift_plan_marks (org_id, store_id, cast_id, date, mark, origin, start_hm, end_hm, created_by)
    values (v_cast.org_id, v_cast.store_id, p_cast_id, v_d, v_m, v_o, v_s, v_e, v_actor)
    on conflict (cast_id, date) do update
      set mark = excluded.mark, origin = excluded.origin, start_hm = excluded.start_hm, end_hm = excluded.end_hm,
          created_by = excluded.created_by, updated_at = now();
    v_n := v_n + 1;
  end loop;

  perform public.audit_log_write('shift_plan_marks_set', 'casts:' || p_cast_id::text, null,
    jsonb_build_object('items', p_items, 'count', v_n), v_cast.store_id);
  return v_n;
end
$function$;
revoke execute on function public.shift_plan_marks_set(uuid, jsonb) from public, anon;
grant execute on function public.shift_plan_marks_set(uuid, jsonb) to authenticated;

-- ═══ ★3 shift_plan_confirm（shift_confirm_bulk の写し＋★0355 の 2 つ） ═══
--   返り：{confirmed: 確定した行の数, wishes_accepted: 採用にして結んだ希望の数}。
--   見送り（外した日の出勤の希望）は今の shift_wish_decide(false) を画面から呼ぶ（その日に shifts が無いので今の関数で足りる）。
create or replace function public.shift_plan_confirm(p_shift_ids uuid[])
returns jsonb
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_pay_lock text;
  v_ids uuid[]; v_bad int; v_cnt int; v_store uuid; v_marked int; v_actor uuid; v_acc int := 0; v_wids uuid[];
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_shift_ids is null or coalesce(array_length(p_shift_ids,1),0) = 0 then
    raise exception 'bad ids';
  end if;
  select array_agg(distinct x) into v_ids from unnest(p_shift_ids) as x;
  if array_length(v_ids,1) > 62 then raise exception 'too many'; end if;
  select count(*) into v_bad
    from unnest(v_ids) as t(id)
    left join public.shifts s on s.id = t.id
   where s.id is null
      or s.org_id <> public.auth_org_id()
      or s.status not in ('planned','proposed')
      or not (public.auth_role() = 'owner'
              or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and s.store_id = public.auth_store_id()));
  if v_bad > 0 then raise exception 'bad rows: %', v_bad; end if;
  -- ★0355: 相談のまま（ask）と外した（excluded）の印がある日の行は確定しない（「入れる」にした ask_in と印の無い行だけ）
  select count(*) into v_marked
    from public.shifts s
    join public.shift_plan_marks m on m.cast_id = s.cast_id and m.date = s.date
   where s.id = any(v_ids) and m.mark in ('ask', 'excluded');
  if v_marked > 0 then raise exception 'marked rows: %', v_marked; end if;
  v_pay_lock := (select max(public.cast_pay_lock_of(s.store_id, s.date)) from public.shifts s where s.id = any(v_ids)); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  select s.store_id into v_store from public.shifts s where s.id = v_ids[1];
  update public.shifts
     set status = 'confirmed'
   where id = any(v_ids) and org_id = public.auth_org_id()
     and status in ('planned','proposed');
  get diagnostics v_cnt = row_count;
  if v_cnt <> array_length(v_ids,1) then raise exception 'concurrent change'; end if;
  -- ★0355: 同じ人と日に出ている出勤の希望（pending）を採用にして、確定した行に結ぶ（希望を持たない行だけ）
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  with acc as (
    update public.shift_wishes w
       set status = 'accepted', decided_by = v_actor, decided_at = now()
      from public.shifts s
     where s.id = any(v_ids) and s.wish_id is null
       and w.org_id = s.org_id and w.cast_id = s.cast_id and w.date = s.date
       and w.status = 'pending' and w.kind = 'work'
    returning w.id as wid, s.id as sid
  ), lnk as (
    update public.shifts s2 set wish_id = acc.wid from acc where s2.id = acc.sid
    returning acc.wid
  )
  select count(*), array_agg(wid) into v_acc, v_wids from lnk;
  perform public.audit_log_write('shift_plan_confirm', 'shifts:bulk', null,
    jsonb_build_object('ids', to_jsonb(v_ids), 'count', v_cnt, 'wishes_accepted', to_jsonb(coalesce(v_wids, '{}'::uuid[]))), v_store);
  return jsonb_build_object('confirmed', v_cnt, 'wishes_accepted', v_acc);
end
$function$;
revoke execute on function public.shift_plan_confirm(uuid[]) from public, anon;
grant execute on function public.shift_plan_confirm(uuid[]) to authenticated;

commit;
