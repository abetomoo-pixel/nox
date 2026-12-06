-- shift_publish_569（裁定569＝Agoora 2026-12-02 11:50「シフトの公開の作り替えの問い 1〜10 の答え」・起草だけ＝当てない・番号は仮 0275＝本番の最後 0268・税の束が 0269／0270 を使う予定の後＝夜便 C-7 で 0270 から付け直した）
--   名前：shift_publish_569（番号 0275＝ORDER.md の束 D・12/4 に 0271 から付け直し）。決め：docs/NOX_裁定台帳.md の裁定569（7-c は推奨から変えた・足す 2 つ）。設計と問い：docs/tmp/shift_publish_1202/QUESTIONS.md・docs/tmp/READ_shift_publish_1201.md・台帳「記録 12/01 16:51」の決め 1〜3。
--   翻訳元（今の定義＝supabase/migrations で最後に作った mig＝0266〜0268 はこの 3 本とポリシーに触れていない・本番の写し docs/tmp/live_1129 と同じ本文を md5 で確かめた・12/02 夜は F0 の印で本番を読めていない＝pre.sql の NG で当てる前に照らす）：
--     shift_period_set(uuid, uuid, date, date, date, text)        ＝0183:207   md5(prosrc の CR 抜き) 14d16c281ecf3e4a4474e727fbc10d10
--     shift_wish_submit(date, text, text, text)                   ＝0160:205   4afdf603a1c8a3c26593eab3de449ec7
--     shift_open_periods_mine()                                   ＝0151:65    12f764c3c0ba51392eb9dc30ab377f3d（0151 は $$ で書いた・本番の本文と同じ md5）
--     ポリシー shifts_select（public.shifts）                     ＝0008:182（その後の作り直しなし・0190 の shifts_select_kiosk は別のポリシーで触れない）
--     表 shift_periods                                            ＝0101:56（grant は authenticated に SELECT だけ・書込のポリシーなし＝変えない）
--   中身：
--     1) shift_periods.first_published_at timestamptz（一度公開した日時・null＝一度も公開していない）を足す。書くのは shift_period_publish だけ（表の grant は SELECT だけのまま）。
--     2) 今ある期間の埋め（裁定569-9）：監査（audit_logs の action 'shift_period_set' で after の status が published）の最初の時刻、無ければ今 published の期間だけ updated_at。
--        updated_at を動かさないため、埋めの間だけ shift_periods_touch_updated_at を止める（同じトランザクションで戻す）。埋めた後に published で日時が null の期間が 1 つでもあれば止める。
--     3) shift_period_publish(p_id uuid)＝新設・公開の唯一の道（裁定569-10）：2 度目（published）は 'already published'・日時は coalesce で一度だけ・公開できる人と課金の止めは shift_period_set と同じ。
--     4) shift_period_set：published へ変えるのは断る（'use publish'・新しく作る時も）・published から戻すのは断る（'published is final'）・published のまま他の欄（開始・終了・締切）を直すのは通す（④ の締切の延長）。
--        締切は期間の終了日まで（'bad deadline'・裁定569-2・早めるのは通す）。ほかの行は 1 字も変えない。
--     5) shift_wish_submit／shift_open_periods_mine：受付の式＝status 'open'、または 'published' で締切が今日（JST の暦の日＝shift_periods_auto_close と同じ）以後（締切なしの published は受け付けない・裁定569-3）。
--     6) shift_day_visible_to_cast(p_store_id uuid, p_date date)＝新設・RLS から呼ぶ見せる判定：その日を含む自 org・その店の期間が一度も公開していない（first_published_at null）なら、
--        今日（店の営業日＝biz_date_of・店の締め時刻 biz_cutoff_hm で数える＝画面の bizDateOf と同じ）より前の日だけ true（裁定569-7-c）。期間の無い日は true。auth_org_id が null は false（RLS の中で raise しない＝fail-closed）。
--     7) ポリシー shifts_select の作り直し：cast の枝を「自分の行 かつ（確認待ち proposed か、見せる日）」に（裁定569-7＝確定 confirmed と店の仮 planned を隠す・proposed は見せる）。cast 以外の枝は今のまま。
--   変えないもの：shift_periods_auto_close（cron・open→closed だけ）・shift_periods の RLS と grant・shift_wishes の RLS（本人の希望は今のまま全部見える）・打刻（admin で読む）・給与（admin で読む）・送り・レジ（auth_register_access は SECURITY DEFINER）。
--   数：関数 535 → 537（本番の今＝0268 の後 535）（shift_period_publish・shift_day_visible_to_cast）・表 134 のまま・ポリシー 152 のまま（drop＋create 同じ名前）・shift_periods の列 +1。
--   検証クエリ：docs/tmp/night_1202/c7_shift_publish/ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs; の形・各行 k, v, ok）。
--   事前確認：docs/tmp/night_1202/c7_shift_publish/pre.sql（NG の行が無く、info の「本人から消える行」を相談役が読んでから当てる）。
--   当てた後の読み：select proname, md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('shift_period_set','shift_period_publish','shift_wish_submit','shift_open_periods_mine','shift_day_visible_to_cast') order by 1;
--   当てる順（推測を含む）：mig と画面とデモの payload（gen-demo を回し直した docs/demo/payload）を同じ日に。画面が先だと first_published_at の列を読めず ④ と給与の勤怠表が空振り、mig が先だと今の画面の ④「キャストに公開する」が shift_period_set の 'use publish' で断られる（公開できない時間ができる）。
begin;
set local lock_timeout = '10s';

-- ══ 1) 列 ══════════════════════════════════════════════════════
alter table public.shift_periods add column if not exists first_published_at timestamptz;
comment on column public.shift_periods.first_published_at is '★0275（裁定569）: 一度公開した日時（null＝一度も公開していない）。書くのは shift_period_publish だけ（一度だけ）。本人に確定と店の仮を見せるかはこの列（shift_day_visible_to_cast）';

-- ══ 2) 今ある期間の埋め（裁定569-9）══════════════════════════════
alter table public.shift_periods disable trigger shift_periods_touch_updated_at;
with first_pub as (
  select a.org_id, a.target, min(a.at) as at
    from public.audit_logs a
   where a.action = 'shift_period_set'
     and a.target like 'shift_periods:%'
     and (a.after_json ->> 'status') = 'published'
   group by a.org_id, a.target
)
update public.shift_periods p
   set first_published_at = coalesce(
         (select f.at from first_pub f where f.org_id = p.org_id and f.target = 'shift_periods:' || p.id::text),
         case when p.status = 'published' then p.updated_at end)
 where p.first_published_at is null
   and (p.status = 'published'
        or exists (select 1 from first_pub f where f.org_id = p.org_id and f.target = 'shift_periods:' || p.id::text));
alter table public.shift_periods enable trigger shift_periods_touch_updated_at;
do $$
begin
  if exists (select 1 from public.shift_periods where status = 'published' and first_published_at is null) then
    raise exception 'backfill incomplete: published period without first_published_at';
  end if;
end $$;

-- ══ 3) shift_period_publish（新設・公開の唯一の道）══════════════════
CREATE OR REPLACE FUNCTION public.shift_period_publish(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0275（裁定569-10・12/01 決め 1 の案ア）: 公開の唯一の道。status を published にし、一度公開した日時（first_published_at）を一度だけ書く（この関数だけが書く）。
--   published の期間にもう一度は 'already published'（公開し直しの一括の知らせは作らない＝裁定569-5）。published から戻すのは shift_period_set が断る。
--   公開できる人と課金の止めは shift_period_set と同じ（owner・自店の manager・シフト ON のスタッフ＝0183）。知らせ（LINE）は画面が送るまま（裁定569-6）。
declare
  v_p public.shift_periods%rowtype; v_before jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_id is null then raise exception 'not found'; end if;
  select * into v_p from public.shift_periods p
   where p.id = p_id and p.org_id = public.auth_org_id()
   for update;
  if v_p.id is null then raise exception 'not found'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_p.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_p.status = 'published' then raise exception 'already published'; end if;
  v_before := to_jsonb(v_p);
  update public.shift_periods
     set status = 'published', first_published_at = coalesce(first_published_at, now())
   where id = p_id and org_id = public.auth_org_id();
  perform public.audit_log_write('shift_period_publish', 'shift_periods:' || p_id::text, v_before,
    (select to_jsonb(p) from public.shift_periods p where p.id = p_id), v_p.store_id);
  return p_id;
end
$function$;
revoke all on function public.shift_period_publish(uuid) from public, anon;
grant execute on function public.shift_period_publish(uuid) to authenticated, service_role;

-- ══ 4) shift_period_set（公開へ変えるのを断る・公開から戻すのを断る・締切は終了日まで）══
CREATE OR REPLACE FUNCTION public.shift_period_set(p_id uuid, p_store_id uuid, p_start_date date, p_end_date date, p_wish_deadline date, p_status text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store record; v_actor uuid; v_id uuid; v_before jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_start_date is null or p_end_date is null then raise exception 'bad date'; end if;
  if p_start_date > p_end_date then raise exception 'bad range'; end if;
  if p_status is null or p_status not in ('draft','open','closed','published') then raise exception 'bad status'; end if;
  if p_wish_deadline is not null and p_wish_deadline > p_end_date then raise exception 'bad deadline'; end if;  /* ★0275（裁定569-2）: 締切は期間の終了日まで（早めるのは通す） */
  select * into v_store from public.stores where id = p_store_id;
  if v_store.id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and p_store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if p_id is null then
    if p_status = 'published' then raise exception 'use publish'; end if;  /* ★0275（裁定569-10）: 公開は shift_period_publish だけ */
    begin
      insert into public.shift_periods (org_id, store_id, start_date, end_date, wish_deadline, status, created_by)
      values (v_store.org_id, p_store_id, p_start_date, p_end_date, p_wish_deadline, p_status, v_actor)
      returning id into v_id;
    exception when exclusion_violation then
      raise exception 'overlap';
    end;
    v_before := null;
  else
    select to_jsonb(p) into v_before from public.shift_periods p
      where p.id = p_id and p.org_id = public.auth_org_id() and p.store_id = p_store_id;
    if v_before is null then raise exception 'not found'; end if;
    if (v_before ->> 'status') = 'published' and p_status <> 'published' then raise exception 'published is final'; end if;  /* ★0275（裁定569-1／10）: 公開済みから戻さない */
    if (v_before ->> 'status') <> 'published' and p_status = 'published' then raise exception 'use publish'; end if;     /* ★0275（裁定569-10）: 公開は shift_period_publish だけ */
    begin
      update public.shift_periods
         set start_date = p_start_date, end_date = p_end_date,
             wish_deadline = p_wish_deadline, status = p_status
       where id = p_id and org_id = public.auth_org_id();
    exception when exclusion_violation then
      raise exception 'overlap';
    end;
    v_id := p_id;
  end if;
  perform public.audit_log_write('shift_period_set', 'shift_periods:' || v_id::text, v_before,
    (select to_jsonb(p) from public.shift_periods p where p.id = v_id), p_store_id);
  return v_id;
end
$function$;
revoke all on function public.shift_period_set(uuid, uuid, date, date, date, text) from public, anon;
grant execute on function public.shift_period_set(uuid, uuid, date, date, date, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role＝live_1129）

-- ══ 5) 受付の式（shift_wish_submit・shift_open_periods_mine）══════════
CREATE OR REPLACE FUNCTION public.shift_wish_submit(p_date date, p_start_hm text, p_end_hm text, p_kind text DEFAULT 'work'::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast uuid; v_row record; v_id uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  v_cast := public.auth_cast_id();
  if v_cast is null then raise exception 'no cast for caller'; end if; -- cast セルフ専用
  if p_date is null then raise exception 'bad date'; end if;
  if p_kind is null or p_kind not in ('work','off') then raise exception 'bad kind'; end if;   -- ★4 0160（326-7）
  if p_kind = 'work' then
    if p_start_hm is null or p_start_hm !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'bad time'; end if;
    if p_end_hm   is null or p_end_hm   !~ '^([0-3][0-9]|4[0-7]):[0-5][0-9]$' then raise exception 'bad time'; end if;
  elsif p_start_hm is not null or p_end_hm is not null then
    raise exception 'bad time';                                                              -- ★4 'off' は時刻なし
  end if;
  select org_id, store_id into v_row from public.casts where id = v_cast;
  -- ★B-5②: 定休日ハード拒否（date=営業日そのもの・時間外は拒否しない=経営側 UI 警告・未設定は通す）
  if public.shift_is_closed_day(v_row.store_id, p_date) then
    raise exception 'closed day';
  end if;
  -- ★0103 裁定43: 提出可能日 = 自店の受付中の期間内のみ（無ければ fail-closed）。open の締切は表示のみ（SD-6・翌朝の cron が closed へ）
  -- ★0275（裁定569-3）: 受付中＝open、または published で締切が今日（JST）以後（締切なしの published は受け付けない＝公開したまま追加の希望を受ける）
  if not exists (select 1 from public.shift_periods p
                  where p.store_id = v_row.store_id
                    and p_date between p.start_date and p.end_date
                    and (p.status = 'open'
                         or (p.status = 'published' and p.wish_deadline is not null
                             and p.wish_deadline >= (now() at time zone 'Asia/Tokyo')::date))) then
    raise exception 'period_not_open';
  end if;
  -- ★0103: 同一 cast・同一 date の live wish（pending/accepted）は1件。index shift_wishes_cast_date_live_uidx が最終防衛
  if exists (select 1 from public.shift_wishes w
              where w.cast_id = v_cast and w.date = p_date and w.status in ('pending','accepted')) then
    raise exception 'duplicate wish';
  end if;
  insert into public.shift_wishes (org_id, store_id, cast_id, date, start_hm, end_hm, kind)
  values (v_row.org_id, v_row.store_id, v_cast, p_date, p_start_hm, p_end_hm, p_kind)
  returning id into v_id;
  perform public.audit_log_write('shift_wish_submit', 'shift_wishes:' || v_id::text, null,
    (select to_jsonb(w) from public.shift_wishes w where w.id = v_id), v_row.store_id);
  return v_id;
end $function$;
revoke all on function public.shift_wish_submit(date, text, text, text) from public, anon;
grant execute on function public.shift_wish_submit(date, text, text, text) to authenticated, service_role;   -- 今の ACL と同じ（0160:677-678）

CREATE OR REPLACE FUNCTION public.shift_open_periods_mine()
 RETURNS TABLE(start_date date, end_date date, wish_deadline date)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast uuid; v_row record;
begin
  if public.auth_org_id() is null then return; end if;                                          -- ★2: cast 以外・未認証は 0 行（raise しない）
  v_cast := public.auth_cast_id();
  if v_cast is null then return; end if;                                                        -- ★2: 'no cast for caller' の代わりに 0 行
  select org_id, store_id into v_row from public.casts where id = v_cast;
  return query
    select p.start_date, p.end_date, p.wish_deadline
      from public.shift_periods p
     where p.store_id = v_row.store_id
       and (p.status = 'open'
            or (p.status = 'published' and p.wish_deadline is not null
                and p.wish_deadline >= (now() at time zone 'Asia/Tokyo')::date))          -- ★0275（裁定569-3）: shift_wish_submit と同じ受付の式
     order by p.start_date;
end $function$;
revoke all on function public.shift_open_periods_mine() from public, anon;
grant execute on function public.shift_open_periods_mine() to authenticated, service_role;   -- 今の ACL と同じ（0151:84-85）

-- ══ 6) 見せる判定（RLS から呼ぶ）══════════════════════════════════
CREATE OR REPLACE FUNCTION public.shift_day_visible_to_cast(p_store_id uuid, p_date date)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0275（裁定569-7／7-c）: キャスト本人にその日の確定（confirmed）と店の仮（planned）を見せるか（確認待ち proposed は呼び出し側＝shifts_select が先に通す）。
--   その日を含む自 org・その店の期間が一度も公開していない（first_published_at null）なら、今日（店の営業日＝biz_date_of・締め時刻 biz_cutoff_hm）より前の日だけ見せる。
--   期間の無い日は見せる。auth_org_id が null は false（RLS の中なので raise しない＝fail-closed）。org の条件を自ら含める（規約 8・再利用されうる判定）。
  select case
    when public.auth_org_id() is null then false
    when not exists (select 1 from public.shift_periods p
                      where p.org_id = public.auth_org_id()
                        and p.store_id = p_store_id
                        and p_date between p.start_date and p.end_date
                        and p.first_published_at is null) then true
    else p_date < public.biz_date_of(p_store_id, now())
  end
$function$;
revoke all on function public.shift_day_visible_to_cast(uuid, date) from public, anon;
grant execute on function public.shift_day_visible_to_cast(uuid, date) to authenticated, service_role;   -- RLS（authenticated の問い合わせ）から呼ぶ＝authenticated に要る

-- ══ 7) ポリシー shifts_select の作り直し ══════════════════════════
drop policy if exists shifts_select on public.shifts;
create policy shifts_select on public.shifts
  for select to authenticated
  using (
    org_id = public.auth_org_id()
    and (public.auth_role() = 'owner' or store_id = public.auth_store_id())
    and (public.auth_role() <> 'cast'
         or (cast_id = public.auth_cast_id()
             and (status = 'proposed' or public.shift_day_visible_to_cast(store_id, date))))   -- ★0275（裁定569-7）: 一度も公開していない期間の今日以後の確定と店の仮は本人に見せない
  );

commit;
