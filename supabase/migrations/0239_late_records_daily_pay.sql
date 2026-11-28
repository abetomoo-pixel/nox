-- 0239c_late_records_daily_pay_on0236d（裁定511-8a・511-8b・#70・#245・相談役 11/26 夜の便・起草と試走まで・適用はしない）
--   ★8a（#70）確定した月の日付で後から記録した送り・前借りが、どの月の給与にも入らずに残る。
--     今：記録の関数は status 'paid' だけを見る（送りは断る・前借りは翌月へ）。'finalized' は素通り＝その月の行として残り、
--       給与の下書き（lib/nox/payroll/collect.ts）は送り＝乗車日の月・前借り＝deduct_period か貸付日の月でしか拾わない＝確定を解除しない限り引かれない。
--     直し：記録の日の月の給与が確定済み（finalized）か支払済み（paid）なら、控除先を次の「確定していない月」に入れて記録する（断らない・確定済みが続けば飛ばす）。
--       決めは内部専用の payroll_carry_period_of の 1 か所。送りは advances と同じ deduct_period の列を transport に足す（null＝乗車日の月＝今までどおり）。
--       記録の関数 6 本（transport_issue・transport_issue_bulk・transport_issue_self・kiosk_transport_issue・adv_issue・adv_issue_bulk）を作り直す
--       （'paid period' で断る道は無くなる。前借りの「翌月も paid なら断る」も無くなる＝次の確定していない月へ）。監査の after に carried_to（前借りは前から）。
--       明細の「前の月の分」の行（送り（10月分）・貸付返済（前借り・10月分））はクライアント（patches/）で出す。
--   ★8b（#245）確定後の打刻修正で時間が増えた払い漏れを、翌月の給与に「加算」で足す道が無い（調整は定額・率とも控除だけ）。
--     直し：payroll_adjustments の mode に 'add'（加算・定額 1 円以上・手入力だけ）を足す（check 2 本の作り直し）・payroll_adjustment_add を作り直す。
--       計算はクライアント（patches/）：加算の行は控除（adjustOf）に入れず、出勤ボーナスと同じ extras（総支給に入る＝源泉の対象）へ。lib/nox/pay.ts は変えない。
--   変えないもの：ほかの表・列・関数（payroll_finalize・payroll_reopen は deduct_period を見ない・触らない）。既存の行（送り 1・前借り 6・調整 1）は 1 行も書き換えない。
--   数：関数 +1（payroll_carry_period_of を足す・ほかは作り直し 8 本）・表 133 のまま。11/27 の本番（525）なら 526・0235 が先なら 527。
--   ★11/27 積み直し（相談役 11:15 の 3）: transport_issue_self・kiosk_transport_issue は 0236d（決め d 版） を当てた後の本文の上に積んだ（順は 0236 → 0239）。
--     0236 の直し（区分の額 v_amt・額 0 は行を作らない）を残し、'paid period' の断りを外して控除先の月（v_carry）を足した。0236 が当たっていなければ下の柵（DO）で止まる。
--   ★決め c（相談役の推し）: 確定した月の日付の日払い（daily_pay_issue）も、送り・前借りと同じく次の確定していない月で引く（settle_period・payroll_carry_period_of）。
--     旧: 支払済みだけ翌月へ（翌月も支払済みなら 'paid period'）・確定済みは素通り＝どの月の給与からも引かれなかった（#70 と同じ根）。源泉の日付・日払いの月は変えない。
--   翻訳元：11/27 の本番の関数の本文（docs/tmp/late_records_1126/live_1127/）と 0236d の後の 2 本（docs/tmp/okuri_tier_1126/new_d/）・md5 は 0239c_precheck_on0236d.sql。本番との差分：docs/tmp/late_records_1126/diff_live.md。
--   事前確認：docs/tmp/late_records_1126/0239c_precheck_on0236d.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/late_records_1126/0239c_verify_on0236d.sql。
--   順番：この mig を先に当て、クライアント（patches/）は後（collect.ts は select("*") で transport を読む＝列が無い間も通る・加算の行は mig の後にしか作れない）。
begin;
set local lock_timeout = '10s';

-- ★11/27 積み直しの柵: 作り直す前の transport_issue_self・kiosk_transport_issue が 0236d の後の本文（CR を除いた md5）でなければ止める（0236 の直しを消さない）。
do $guard$ begin
  if coalesce((select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'transport_issue_self'), '') <> '63a966ab0e79c4135d372e10e7b5985d'
     or coalesce((select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'kiosk_transport_issue'), '') <> '458862230ddb4620362113a5f7478362' then
    raise exception '0239: transport_issue_self / kiosk_transport_issue are not the 0236d bodies (apply 0236d first, run 0239c_precheck_on0236d.sql)';
  end if;
end $guard$;

-- ═══ ★1 transport.deduct_period（送りの控除先の月・null＝乗車日の月＝今までどおり） ═══
--   advances.deduct_period と同じ形（'YYYY-MM' の check）。既存の行は null のまま（本番の今、確定済み・支払済みの月に残る未控除の送りは 0 件）。
--   表の grant は変えない（列を足すだけ＝authenticated は今までどおり SELECT だけ・RLS も今のまま）。
alter table public.transport add column deduct_period text
  constraint transport_deduct_period_check check (deduct_period is null or deduct_period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
comment on column public.transport.deduct_period is '0239（裁定511-8a）: 控除先の給与の月。null＝乗車日（biz_date）の月。記録の日の月が確定済み・支払済みのとき、記録の関数が次の確定していない月を入れる';

-- ═══ ★2 控除先の月を決める 1 か所（内部専用） ═══
CREATE OR REPLACE FUNCTION public.payroll_carry_period_of(p_store_id uuid, p_period text)
 RETURNS text
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
-- ★0239（裁定511-8a・#70）: 送り・前借りの控除先の月を決める 1 か所（内部専用・記録の関数 6 本が呼ぶ）。
--   p_period（記録の日の月 'YYYY-MM'）の店の給与が確定済み（finalized）か支払済み（paid）なら、次の月へ進み、確定済み・支払済みでない最初の月を返す
--   （下書き（draft）か、まだ給与を作っていない月）。p_period が確定していなければ null（＝列は null のまま・今までどおり記録の日の月で引く）。
--   公開 RPC が店の org・役割を照合してから渡す id で引くだけ＝auth_* を読まない（CLAUDE.md 二重防御 8）。直に呼ぶ道は 4 ロールの revoke で無い。
declare
  v_p text := p_period;
  v_i integer := 0;
begin
  if p_store_id is null or p_period is null or p_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' then return null; end if;
  while exists (select 1 from public.payroll_runs r
                 where r.store_id = p_store_id and r.period = v_p and r.status in ('finalized','paid')) loop
    v_i := v_i + 1;
    if v_i > 120 then raise exception 'carry period not found'; end if;   -- 10 年続けて確定済み＝ありえない（止める）
    v_p := to_char(to_date(v_p || '-01', 'YYYY-MM-DD') + interval '1 month', 'YYYY-MM');
  end loop;
  return nullif(v_p, p_period);
end $function$
;
revoke all on function public.payroll_carry_period_of(uuid, text) from public, anon, authenticated, service_role;

-- ═══ ★3 記録の関数 6 本（作り直し・同じ署名・CREATE OR REPLACE） ═══

-- ── transport_issue ──
CREATE OR REPLACE FUNCTION public.transport_issue(p_store_id uuid, p_cast_id uuid, p_amount integer, p_biz_date date, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store record;
  v_cast  record;
  v_mode  text;
  v_actor uuid;
  v_id    uuid;
  v_carry  text;   -- ★0239（裁定511-8a・#70）: 控除先の月（記録の日の月の給与が確定済み・支払済みのときだけ・それ以外 null＝今までどおり）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
  if p_biz_date is null then raise exception 'bad date'; end if;
  select id, org_id, settings_json into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- L3' 構造的排他: okuri_mode='actual' の店でのみ実費入力を受理（fail-closed＝flat/未設定/不正は拒否）
  v_mode := coalesce(nullif(trim(v_store.settings_json->>'okuri_mode'), ''), 'flat');
  if v_mode = 'none' then raise exception 'okuri none'; end if;                                  -- ★0177（裁定414）: なし＝拒否
  if v_mode not in ('actual','flat','store') then raise exception 'bad okuri mode'; end if;                   -- ★0177: 不正値は拒否（fail-closed）
  -- ★0239（裁定511-8a・#70）: 乗車日の月の給与が確定済み・支払済みなら、控除先を次の「確定していない月」へ（transport.deduct_period・断らない）。
  --   旧: paid だけ 'paid period' で断り・finalized は素通り＝確定した月に残って引かれなかった
  v_carry := public.payroll_carry_period_of(p_store_id, to_char(p_biz_date, 'YYYY-MM'));
  select id into v_cast from public.casts
    where id = p_cast_id and org_id = public.auth_org_id() and store_id = p_store_id;
  if v_cast.id is null then raise exception 'bad cast'; end if;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.transport (org_id, store_id, cast_id, amount, biz_date, note, created_by, mode, deduct_period)   -- ★0177: 記録時の店の方式を刻む ★0239: +deduct_period
  values (v_store.org_id, p_store_id, p_cast_id, p_amount, p_biz_date, nullif(trim(coalesce(p_note,'')), ''), v_actor, v_mode, v_carry)
  returning id into v_id;

  perform public.audit_log_write('transport_issue', 'transport:' || v_id::text,
    null, jsonb_build_object('cast_id', p_cast_id, 'amount', p_amount, 'biz_date', p_biz_date, 'mode', v_mode, 'carried_to', v_carry), p_store_id);   -- ★0239: +carried_to
  return v_id;
end $function$
;
revoke all on function public.transport_issue(uuid, uuid, integer, date, text) from public, anon;
grant execute on function public.transport_issue(uuid, uuid, integer, date, text) to authenticated, service_role;

-- ── transport_issue_bulk ──
CREATE OR REPLACE FUNCTION public.transport_issue_bulk(p_store_id uuid, p_items jsonb, p_idem_key uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store  record;
  v_cast   record;
  v_mode   text;
  v_actor  uuid;
  v_id     uuid;
  v_ids    uuid[] := '{}';
  v_item   jsonb;
  v_castid uuid;
  v_amount int;
  v_date   date;
  v_note   text;
  v_idem   uuid;
  v_carry  text;   -- ★0239（裁定511-8a・#70）: 控除先の月（記録の日の月の給与が確定済み・支払済みのときだけ・それ以外 null＝今までどおり）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_idem_key is null then raise exception 'bad idem'; end if;                                                                  -- ★3
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'bad items'; end if;   -- ★3
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  select id, org_id, settings_json into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and p_store_id = public.auth_store_id() and public.auth_staff_can_shift())) then   -- ★0201u（2026-11-20・相談役 ①）: シフトの許可（can_shift）があるスタッフも自店だけ記録できる（代行の退勤と同じ人）。許可の無いスタッフ・キャストは今までどおり拒否
    raise exception 'forbidden';
  end if;
  -- L3' 構造的排他: okuri_mode='actual' の店でのみ実費入力を受理（fail-closed＝flat/未設定/不正は拒否）
  v_mode := coalesce(nullif(trim(v_store.settings_json->>'okuri_mode'), ''), 'flat');
  if v_mode = 'none' then raise exception 'okuri none'; end if;                                  -- ★0177（裁定414）: なし＝拒否
  if v_mode not in ('actual','flat','store') then raise exception 'bad okuri mode'; end if;                   -- ★0177: 不正値は拒否（fail-closed）

  if (select count(*) <> count(distinct e->>'cast_id') from jsonb_array_elements(p_items) e) then raise exception 'duplicate cast'; end if;   -- 裁定304-1 同 cast 2 回以上＝全件失敗
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  for v_item in select * from jsonb_array_elements(p_items) loop                                                                    -- ★3 件ごと
    v_castid := (v_item->>'cast_id')::uuid;
    v_amount := (v_item->>'amount')::int;
    v_date   := (v_item->>'date')::date;
    v_note   := v_item->>'note';
    v_cast   := null;
    if v_amount is null or v_amount <= 0 then raise exception 'bad amount'; end if;
    if v_date is null then raise exception 'bad date'; end if;
    -- ★0239（裁定511-8a・#70）: 件ごとに、乗車日の月の給与が確定済み・支払済みなら次の「確定していない月」へ（断らない）
    v_carry := public.payroll_carry_period_of(p_store_id, to_char(v_date, 'YYYY-MM'));
    select id into v_cast from public.casts
      where id = v_castid and org_id = public.auth_org_id() and store_id = p_store_id;
    if v_cast.id is null then raise exception 'bad cast'; end if;
    v_idem := md5(p_idem_key::text || ':' || v_castid::text)::uuid;                                                              -- ★3 各件の idem（302-2）
    select id into v_id from public.transport where store_id = p_store_id and idem_key = v_idem;                                  -- ★3 同キー再送＝既存 id
    if v_id is null then
      insert into public.transport (org_id, store_id, cast_id, amount, biz_date, note, created_by, idem_key, mode, deduct_period)   -- ★0177: 記録時の店の方式を刻む ★0239: +deduct_period
      values (v_store.org_id, p_store_id, v_castid, v_amount, v_date, nullif(trim(coalesce(v_note,'')), ''), v_actor, v_idem, v_mode, v_carry)
      returning id into v_id;
      perform public.audit_log_write('transport_issue_bulk', 'transport:' || v_id::text,
        null, jsonb_build_object('cast_id', v_castid, 'amount', v_amount, 'biz_date', v_date, 'bulk_idem', p_idem_key, 'mode', v_mode, 'carried_to', v_carry), p_store_id);   -- ★0239: +carried_to
    end if;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $function$
;
revoke all on function public.transport_issue_bulk(uuid, jsonb, uuid) from public, anon;
grant execute on function public.transport_issue_bulk(uuid, jsonb, uuid) to authenticated, service_role;

-- ── transport_issue_self ──
CREATE OR REPLACE FUNCTION public.transport_issue_self(p_punch_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast  uuid;
  v_p     record;
  v_store record;
  v_base  integer;
  v_amt   integer;   -- ★0236: 記録する額（区分の額 → ベース額）
  v_mode  text;    -- ★0177（裁定414）: 店の送り方式（記録に刻む）
  v_date  date;
  v_idem  uuid;
  v_actor uuid;
  v_id    uuid;
  v_carry  text;   -- ★0239（裁定511-8a・#70）: 控除先の月（記録の日の月の給与が確定済み・支払済みのときだけ・それ以外 null＝今までどおり）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_punch_id is null then raise exception 'invalid_input'; end if;
  v_cast := public.auth_cast_id();
  if v_cast is null then raise exception 'forbidden'; end if;
  select p.id, p.org_id, p.store_id, p.cast_id, p.type, p.okuri, p.punched_at into v_p from public.punches p where p.id = p_punch_id;
  -- 他人の打刻・他 org・存在しない id は同じ 'forbidden'（存在の手掛かりを出さない）
  if v_p.id is null or v_p.org_id <> public.auth_org_id() or v_p.cast_id <> v_cast then raise exception 'forbidden'; end if;
  if v_p.type <> 'out' or v_p.okuri is not true then raise exception 'not okuri punch'; end if;
  select s.id, s.org_id, s.settings_json into v_store from public.stores s where s.id = v_p.store_id;
  v_mode := coalesce(nullif(trim(v_store.settings_json->>'okuri_mode'), ''), 'flat');
  if v_mode = 'none' then raise exception 'okuri none'; end if;                                  -- ★0177（裁定414）: なし＝拒否
  if v_mode not in ('actual','flat','store') then raise exception 'bad okuri mode'; end if;                   -- ★0177: 不正値は拒否（fail-closed）
  v_base := nullif(trim(v_store.settings_json->>'okuri_base_amount'), '')::integer;
  if v_base is null or v_base <= 0 then raise exception 'no base amount'; end if;
  -- ★0236（#64・起票 R15）＋決め d（11/27・Agoora に確認中・相談役の推し）: 送りの方式が定額（flat）の店だけ、記録の額＝キャストの送り区分の額（okuri_flat_tiers の code が casts.okuri_tier と一致・額 0 も含む）→ 無ければ送りベース額。
  --   実費（actual）・店負担（store）の店はベース額（区分の画面は定額の店だけに出る＝定額で区分を付けた後に方式を替えた店で、画面に出ない区分が額を決めない）。
  --   ★Agoora の決め（相談役 11/26 22:50）: 額 0 の区分は transport の行を作らない（窓の 0 にそろえる）＝冪等の照合の後で null を返す（定額の店だけ＝実費・店負担の店の額 0 の区分はベース額で記録する）
  v_amt := case when v_mode = 'flat' then coalesce((select nullif(trim(e->>'amount'), '')::int
                       from public.casts c, jsonb_array_elements(coalesce(v_store.settings_json->'okuri_flat_tiers', '[]'::jsonb)) e
                      where c.id = v_p.cast_id and c.okuri_tier is not null and e->>'code' = c.okuri_tier
                      limit 1), v_base) else v_base end;
  v_date := public.biz_date_of(v_p.store_id, v_p.punched_at);
  -- 冪等（org／本人照合の後）: 同じ打刻の再送＝既存 id（transport_issue_bulk(p_idem_key＝punch_id) と同じキー＝二重発行しない）
  v_idem := md5(v_p.id::text || ':' || v_p.cast_id::text)::uuid;
  select t.id into v_id from public.transport t where t.store_id = v_p.store_id and t.idem_key = v_idem;
  if v_id is not null then return v_id; end if;
  if v_amt <= 0 then return null; end if;   -- ★0236（Agoora の決め 11/26 22:50）: 額 0 の区分＝送りの行を作らない・監査も無し（何も書いていない）
  -- ★0239（裁定511-8a・#70）: 乗車日の月の給与が確定済み・支払済みなら次の「確定していない月」へ（旧: paid だけ 'paid period'）
  v_carry := public.payroll_carry_period_of(v_p.store_id, to_char(v_date, 'YYYY-MM'));
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if not found then raise exception 'forbidden'; end if;
  insert into public.transport (org_id, store_id, cast_id, amount, biz_date, note, created_by, idem_key, mode, deduct_period)   -- ★0177: 記録時の店の方式を刻む ★0239: +deduct_period
  values (v_p.org_id, v_p.store_id, v_p.cast_id, v_amt, v_date, null, v_actor, v_idem, v_mode, v_carry)   -- ★0236: v_base → v_amt ★0239: +v_carry
  returning id into v_id;
  perform public.audit_log_write('transport_issue_self', 'transport:' || v_id::text,
    null, jsonb_build_object('cast_id', v_p.cast_id, 'amount', v_amt, 'biz_date', v_date, 'punch_id', v_p.id, 'mode', v_mode, 'carried_to', v_carry), v_p.store_id);   -- ★0239: +carried_to
  return v_id;
end $function$;
;
revoke all on function public.transport_issue_self(uuid) from public, anon;
grant execute on function public.transport_issue_self(uuid) to authenticated, service_role;

-- ── kiosk_transport_issue ──
CREATE OR REPLACE FUNCTION public.kiosk_transport_issue(p_punch_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_device public.kiosk_devices;
  v_org    uuid;   -- ★5 0159（起票91）: 端末の org を受けてゲート行を規約形（billing_writable_of(v_org)）に
  v_p      record;
  v_store  record;
  v_base   integer;
  v_amt    integer;   -- ★0236: 記録する額（区分の額 → ベース額）
  v_mode   text;   -- ★0177（裁定414）: 店の送り方式（記録に刻む）
  v_date   date;
  v_idem   uuid;
  v_actor  uuid;
  v_id     uuid;
  v_ip     text;
  v_carry  text;   -- ★0239（裁定511-8a・#70）: 控除先の月（記録の日の月の給与が確定済み・支払済みのときだけ・それ以外 null＝今までどおり）
begin
  select k.* into v_device from public.kiosk_devices k
    where k.auth_user_id = auth.uid() and k.is_active /* ★0192 M-47: 用途を見ない（1 台で全タイル） */;
  if not found then raise exception 'forbidden'; end if;
  v_org := v_device.org_id;   -- ★5 0159
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;   -- ★5 0159: 規約形（billing 段47-1「挿入行の形」）
  if p_punch_id is null then raise exception 'invalid_input'; end if;
  select p.id, p.org_id, p.store_id, p.cast_id, p.type, p.okuri, p.punched_at, p.source into v_p from public.punches p where p.id = p_punch_id;
  -- 他店・他 org・存在しない id・kiosk 以外の打刻は同じ 'forbidden'
  if v_p.id is null or v_p.org_id <> v_device.org_id or v_p.store_id <> v_device.store_id or v_p.source <> 'kiosk' then raise exception 'forbidden'; end if;
  if v_p.type <> 'out' or v_p.okuri is not true then raise exception 'not okuri punch'; end if;
  select s.id, s.org_id, s.settings_json into v_store from public.stores s where s.id = v_p.store_id;
  v_mode := coalesce(nullif(trim(v_store.settings_json->>'okuri_mode'), ''), 'flat');
  if v_mode = 'none' then raise exception 'okuri none'; end if;                                  -- ★0177（裁定414）: なし＝拒否
  if v_mode not in ('actual','flat','store') then raise exception 'bad okuri mode'; end if;                   -- ★0177: 不正値は拒否（fail-closed）
  v_base := nullif(trim(v_store.settings_json->>'okuri_base_amount'), '')::integer;
  if v_base is null or v_base <= 0 then raise exception 'no base amount'; end if;
  -- ★0236（#64・起票 R15）＋決め d（11/27・Agoora に確認中・相談役の推し）: 送りの方式が定額（flat）の店だけ、記録の額＝キャストの送り区分の額（okuri_flat_tiers の code が casts.okuri_tier と一致・額 0 も含む）→ 無ければ送りベース額。
  --   実費（actual）・店負担（store）の店はベース額（区分の画面は定額の店だけに出る＝定額で区分を付けた後に方式を替えた店で、画面に出ない区分が額を決めない）。
  --   ★Agoora の決め（相談役 11/26 22:50）: 額 0 の区分は transport の行を作らない（窓の 0 にそろえる）＝冪等の照合の後で null を返す（定額の店だけ＝実費・店負担の店の額 0 の区分はベース額で記録する）
  v_amt := case when v_mode = 'flat' then coalesce((select nullif(trim(e->>'amount'), '')::int
                       from public.casts c, jsonb_array_elements(coalesce(v_store.settings_json->'okuri_flat_tiers', '[]'::jsonb)) e
                      where c.id = v_p.cast_id and c.okuri_tier is not null and e->>'code' = c.okuri_tier
                      limit 1), v_base) else v_base end;
  v_date := public.biz_date_of(v_p.store_id, v_p.punched_at);
  v_idem := md5(v_p.id::text || ':' || v_p.cast_id::text)::uuid;
  select t.id into v_id from public.transport t where t.store_id = v_p.store_id and t.idem_key = v_idem;
  if v_id is not null then return v_id; end if;
  if v_amt <= 0 then return null; end if;   -- ★0236（Agoora の決め 11/26 22:50）: 額 0 の区分＝送りの行を作らない・監査も無し（何も書いていない）
  if v_p.punched_at < now() - interval '10 minutes' then raise exception 'punch expired'; end if;   -- 端末は cast を識別しない＝打刻直後だけ（起草判断 (h)）
  -- ★0239（裁定511-8a・#70）: 乗車日の月の給与が確定済み・支払済みなら次の「確定していない月」へ（旧: paid だけ 'paid period'）
  v_carry := public.payroll_carry_period_of(v_p.store_id, to_char(v_date, 'YYYY-MM'));
  select c.user_id into v_actor from public.casts c where c.id = v_p.cast_id;   -- 操作者なし＝cast の user（無ければ null）
  begin
    v_ip := nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for';
  exception when others then
    v_ip := null;
  end;
  insert into public.transport (org_id, store_id, cast_id, amount, biz_date, note, created_by, idem_key, mode, deduct_period)   -- ★0177: 記録時の店の方式を刻む ★0239: +deduct_period
  values (v_p.org_id, v_p.store_id, v_p.cast_id, v_amt, v_date, null, v_actor, v_idem, v_mode, v_carry)   -- ★0236: v_base → v_amt ★0239: +v_carry
  returning id into v_id;
  insert into public.audit_logs
    (org_id, store_id, actor_user_id, action, target, before_json, after_json, ip)
  values
    (v_device.org_id, v_device.store_id, null, 'kiosk_transport_issue',
     'transport:' || v_id::text, null,
     jsonb_build_object('kiosk_device_id', v_device.id, 'cast_id', v_p.cast_id, 'amount', v_amt,
                        'biz_date', v_date, 'punch_id', v_p.id, 'mode', v_mode, 'carried_to', v_carry),   -- ★0239: +carried_to
     v_ip);
  return v_id;
end $function$;
;
revoke all on function public.kiosk_transport_issue(uuid) from public, anon;
grant execute on function public.kiosk_transport_issue(uuid) to authenticated, service_role;

-- ── adv_issue ──
CREATE OR REPLACE FUNCTION public.adv_issue(p_store_id uuid, p_cast_id uuid, p_amount integer, p_advanced_on date, p_note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store record;
  v_cast  record;
  v_actor uuid;
  v_id    uuid;
  v_carry text;   -- ★1 0158（裁定312）→ ★0239（裁定511-8a）: 繰り下げ先の期（貸付日の月が確定済み・支払済みのときだけ・それ以外 null）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
  if p_advanced_on is null then raise exception 'bad date'; end if;
  select id, org_id into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- ★0239（裁定511-8a・#70）: 貸付日の月の給与が確定済み（finalized）か支払済み（paid）なら、控除先を次の「確定していない月」へ繰り下げて記録する
  --   （確定済みの月が続けば飛ばす・断らない）。決めは payroll_carry_period_of の 1 か所（送りの 4 本と同じ）。貸付日の月が確定していなければ null＝今までどおり。
  --   旧（0158・裁定312）: paid のときだけ翌月へ・翌月も paid なら 'paid period'・finalized は素通り＝確定した月に残って引かれなかった（#70）。
  v_carry := public.payroll_carry_period_of(p_store_id, to_char(p_advanced_on, 'YYYY-MM'));
  -- cast は org+store 一致を server 照合（1 advance=1 cast）
  select id into v_cast from public.casts
    where id = p_cast_id and org_id = public.auth_org_id() and store_id = p_store_id;
  if v_cast.id is null then raise exception 'bad cast'; end if;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.advances (org_id, store_id, cast_id, amount, advanced_on, note, created_by, deduct_period)   -- ★1 0158: +deduct_period（繰り下げ先・通常は null）
  values (v_store.org_id, p_store_id, p_cast_id, p_amount, p_advanced_on, nullif(trim(coalesce(p_note,'')), ''), v_actor, v_carry)
  returning id into v_id;

  perform public.audit_log_write('adv_issue', 'advances:' || v_id::text,
    null, jsonb_build_object('cast_id', p_cast_id, 'amount', p_amount, 'advanced_on', p_advanced_on, 'carried_to', v_carry), p_store_id);   -- ★1 0158: +carried_to
  return v_id;
end $function$
;
revoke all on function public.adv_issue(uuid, uuid, integer, date, text) from public, anon;
grant execute on function public.adv_issue(uuid, uuid, integer, date, text) to authenticated, service_role;

-- ── adv_issue_bulk ──
CREATE OR REPLACE FUNCTION public.adv_issue_bulk(p_store_id uuid, p_items jsonb, p_idem_key uuid)
 RETURNS uuid[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store  record;
  v_cast   record;
  v_actor  uuid;
  v_id     uuid;
  v_ids    uuid[] := '{}';
  v_item   jsonb;
  v_castid uuid;
  v_amount int;
  v_date   date;
  v_note   text;
  v_idem   uuid;
  v_carry  text;   -- ★1 0158（裁定312）→ ★0239（裁定511-8a）: 件ごとの繰り下げ先（貸付日の月が確定済み・支払済みのときだけ）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_idem_key is null then raise exception 'bad idem'; end if;                                                                  -- ★2
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'bad items'; end if;   -- ★2
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  select id, org_id into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;

  if (select count(*) <> count(distinct e->>'cast_id') from jsonb_array_elements(p_items) e) then raise exception 'duplicate cast'; end if;   -- 裁定304-1 同 cast 2 回以上＝全件失敗
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  for v_item in select * from jsonb_array_elements(p_items) loop                                                                    -- ★2 件ごと
    v_castid := (v_item->>'cast_id')::uuid;
    v_amount := (v_item->>'amount')::int;
    v_date   := (v_item->>'date')::date;
    v_note   := v_item->>'note';
    v_cast   := null;
    if v_amount is null or v_amount <= 0 then raise exception 'bad amount'; end if;
    if v_date is null then raise exception 'bad date'; end if;
    -- ★0239（裁定511-8a・#70）: 件ごとに、貸付日の月の給与が確定済み・支払済みなら次の「確定していない月」へ繰り下げ（断らない・adv_issue と同じ 1 か所の決め）
    v_carry := public.payroll_carry_period_of(p_store_id, to_char(v_date, 'YYYY-MM'));
    -- cast は org+store 一致を server 照合（1 advance=1 cast）
    select id into v_cast from public.casts
      where id = v_castid and org_id = public.auth_org_id() and store_id = p_store_id;
    if v_cast.id is null then raise exception 'bad cast'; end if;
    v_idem := md5(p_idem_key::text || ':' || v_castid::text)::uuid;                                                              -- ★2 各件の idem（302-2）
    select id into v_id from public.advances where store_id = p_store_id and idem_key = v_idem;                                   -- ★2 同キー再送＝既存 id
    if v_id is null then
      insert into public.advances (org_id, store_id, cast_id, amount, advanced_on, note, created_by, idem_key, deduct_period)   -- ★1 0158: +deduct_period
      values (v_store.org_id, p_store_id, v_castid, v_amount, v_date, nullif(trim(coalesce(v_note,'')), ''), v_actor, v_idem, v_carry)
      returning id into v_id;
      perform public.audit_log_write('adv_issue_bulk', 'advances:' || v_id::text,
        null, jsonb_build_object('cast_id', v_castid, 'amount', v_amount, 'advanced_on', v_date, 'bulk_idem', p_idem_key, 'carried_to', v_carry), p_store_id);   -- ★1 0158: +carried_to
    end if;
    v_ids := v_ids || v_id;
  end loop;
  return v_ids;
end $function$
;
revoke all on function public.adv_issue_bulk(uuid, jsonb, uuid) from public, anon;
grant execute on function public.adv_issue_bulk(uuid, jsonb, uuid) to authenticated, service_role;

-- ═══ ★4 payroll_adjustments の加算（mode 'add'・裁定511-8b・#245） ═══
--   加算＝定額 1 円以上・率なし・手入力（source manual）だけ。控除の行（fixed／rate）の決まりは 1 文字も変えない。
alter table public.payroll_adjustments drop constraint payroll_adjustments_mode_ck;
alter table public.payroll_adjustments add constraint payroll_adjustments_mode_ck check (mode = any (array['fixed'::text, 'rate'::text, 'add'::text]));
alter table public.payroll_adjustments drop constraint payroll_adjustments_amount_ck;
alter table public.payroll_adjustments add constraint payroll_adjustments_amount_ck check (
     ((mode = 'fixed'::text) and (amount is not null) and (amount >= 0) and (rate_bp is null))
  or ((mode = 'rate'::text) and (rate_bp is not null) and ((rate_bp >= 0) and (rate_bp <= 10000)) and (amount is null))
  or ((mode = 'add'::text) and (amount is not null) and (amount > 0) and (rate_bp is null) and (source = 'manual'::text)));
comment on column public.payroll_adjustments.mode is '0239（裁定511-8b）: fixed＝定額の控除／rate＝率の控除／add＝加算（総支給に足す・源泉の対象・定額 1 円以上・手入力だけ）';

-- ── payroll_adjustment_add（作り直し・同じ署名） ──
CREATE OR REPLACE FUNCTION public.payroll_adjustment_add(p_run_id uuid, p_cast_id uuid, p_mode text, p_amount integer, p_rate_bp integer, p_before_withholding boolean, p_show_detail boolean, p_reason text, p_source text DEFAULT 'manual'::text, p_basis text DEFAULT NULL::text, p_target_shift_id uuid DEFAULT NULL::uuid, p_kind text DEFAULT NULL::text, p_source_table text DEFAULT NULL::text, p_source_id uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org     uuid := auth_org_id();
  v_role    text := auth_role();
  v_actor   uuid;
  v_store   uuid;
  v_status  text;
  v_cast_st uuid;
  v_id      uuid;
  v_period  text;   -- ★6 0154: run の period（直近 3 期の境界）
  v_emp     text;   -- ★6 0154: casts.employment
  v_gross   bigint; -- ★6 0154: gross 合計（平均賃金の分子）→ 当期 gross
  v_days    int;    -- ★6 0154: 暦日数（平均賃金の分母）
  v_avg     int;    -- ★6 0154: 平均賃金（floor）
  v_sum     int;    -- ★6 0154: 当期の sanction 合計
  v_ps      date;   -- ★0206 v2: 給与期の初日（期首の区分）
  v_pe      date;   -- ★0206 v2: 給与期の末日
begin
  if v_org is null then
    raise exception 'forbidden';
  end if;
  if v_role is null or v_role not in ('owner','manager') then
    raise exception 'forbidden';
  end if;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if not found then
    raise exception 'forbidden';
  end if;

  if p_reason is null or length(trim(p_reason)) not between 1 and 200 then
    raise exception 'reason required';
  end if;
  if p_mode is null or p_mode not in ('fixed','rate','add') then   -- ★0239（裁定511-8b・#245）: +add（加算＝支給に足す・定額 1 円以上）
    raise exception 'bad mode';
  end if;
  -- ★0239（裁定511-8b）: 加算は手入力（source manual）だけ・定額で 1 円以上・率は持たない。種別（kind）は無しか other だけ（遅刻・当欠・ノルマ未達は控除の種別）
  if p_mode = 'add' and (p_amount is null or p_amount <= 0 or p_rate_bp is not null) then
    raise exception 'bad amount';
  end if;
  if p_mode = 'add' and (p_source is distinct from 'manual' or (p_kind is not null and p_kind <> 'other')) then
    raise exception 'bad mode';
  end if;
  if p_mode = 'fixed' and (p_amount is null or p_amount < 0 or p_rate_bp is not null) then
    raise exception 'bad amount';
  end if;
  if p_mode = 'rate' and (p_rate_bp is null or p_rate_bp < 0 or p_rate_bp > 10000 or p_amount is not null) then
    raise exception 'bad amount';
  end if;
  if p_source is null or p_source not in ('manual','settlement','sanction') then                       -- ★6 0154（裁定294-6）: carryover は payroll_carryover_sync 専用
    raise exception 'bad source';                                                                       -- ★6
  end if;                                                                                               -- ★6
  if p_source in ('settlement','sanction') and (p_basis is null or length(trim(p_basis)) not between 1 and 200) then   -- ★6: basis 必須
    raise exception 'basis required';                                                                   -- ★6
  end if;                                                                                               -- ★6
  if p_target_shift_id is not null and not exists (select 1 from public.shifts s where s.id = p_target_shift_id and s.cast_id = p_cast_id) then   -- ★6
    raise exception 'shift not found';                                                                  -- ★6
  end if;                                                                                               -- ★6
  -- ★4 0175（裁定410・X13-I I-3）: 種別＝late／absent／norm_shortfall／other（null＝未分類）・元記録の参照＝source_table（shifts／attendance／punches）＋source_id（target_shift_id は shifts 固定のまま残す）
  if p_kind is not null and p_kind not in ('late','absent','norm_shortfall','other') then raise exception 'bad kind'; end if;
  if p_source_table is not null and p_source_table not in ('shifts','attendance','punches') then raise exception 'bad source_table'; end if;
  if (p_source_table is null) <> (p_source_id is null) then raise exception 'bad source_ref'; end if;

  select store_id, status, period into v_store, v_status, v_period                                     -- ★6 0154: period を併読
    from payroll_runs where id = p_run_id and org_id = v_org;
  if not found then
    raise exception 'run not found';
  end if;
  if v_role = 'manager' and v_store is distinct from auth_store_id() then
    raise exception 'forbidden';
  end if;
  if v_status <> 'draft' then
    raise exception 'run not draft';
  end if;

  select store_id, employment into v_cast_st, v_emp                                                    -- ★6 0154: employment を併読
    from casts where id = p_cast_id and org_id = v_org;
  if not found then
    raise exception 'cast not found';
  end if;
  if v_cast_st is distinct from v_store then
    raise exception 'cast store mismatch';
  end if;
  -- ★0206 v2（起票146・相談役 11/24 2:20 の判断 5）: 区分＝その給与期の期首に有効な区分（cast_employment の行・無ければ期の中で最も早い行・
  --   履歴が無い人は casts.employment＝今と同じ）＝給与の下書き（collect）と同じ決まり（lib/nox/payroll/employment-at.ts）。
  select coalesce(r.period_start, pb.period_start), coalesce(r.period_end, pb.period_end) into v_ps, v_pe
    from public.payroll_runs r, lateral public.period_bounds(r.period) pb where r.id = p_run_id;
  v_emp := coalesce(
    (select e.employment from public.cast_employment e
      where e.cast_id = p_cast_id and e.valid_from <= v_ps and (e.valid_to is null or e.valid_to >= v_ps)
      order by e.valid_from desc limit 1),
    (select e.employment from public.cast_employment e
      where e.cast_id = p_cast_id and e.valid_from > v_ps and e.valid_from <= v_pe
      order by e.valid_from limit 1),
    v_emp);
  -- ★6 0154（裁定294-6）: settlement＝委託のみ・sanction＝雇用のみ＋労基法 91 条検査
  if p_source = 'settlement' and v_emp is distinct from '委託' then raise exception 'bad source for employment'; end if;   -- ★6
  if p_source = 'sanction' then                                                                         -- ★6
    if v_emp is distinct from '雇用' then raise exception 'bad source for employment'; end if;           -- ★6
    if p_mode <> 'fixed' then raise exception 'bad mode'; end if;                                       -- ★6: 1 件上限は額で比べる（要裁定(3)）
    -- ★6: 平均賃金＝直近 3 期（当期より前）の確定 payslip（finalized|paid）の gross 合計 ÷ 暦日数（calc_period_start／end・欠損は period_bounds）
    select coalesce(sum((ps.breakdown_json->'pay'->>'gross')::bigint), 0),                             -- ★6
           coalesce(sum(coalesce(ps.calc_period_end, pb.period_end) - coalesce(ps.calc_period_start, pb.period_start) + 1), 0)   -- ★6
      into v_gross, v_days                                                                              -- ★6
      from (select ps0.* from public.payslips ps0                                                       -- ★6
              join public.payroll_runs r0 on r0.id = ps0.run_id                                         -- ★6
             where ps0.cast_id = p_cast_id and r0.status in ('finalized','paid') and ps0.period < v_period   -- ★6
             order by ps0.period desc limit 3) ps,                                                      -- ★6
           lateral public.period_bounds(ps.period) pb;                                                  -- ★6
    if v_days = 0 then raise exception 'no basis for average wage'; end if;                             -- ★6（294-6）
    v_avg := floor(v_gross::numeric / v_days);                                                          -- ★6: 平均賃金（円未満切捨）
    if p_amount > v_avg / 2 then raise exception 'sanction cap'; end if;                                -- ★6: 1 件 ≦ floor(平均賃金/2)
    -- ★6: 当期 gross＝当 run の payslip（再確定前の凍結値）があればその pay.gross・無ければ平均賃金×当期暦日数（推計・要裁定(2)）
    select (ps.breakdown_json->'pay'->>'gross')::bigint into v_gross                                   -- ★6
      from public.payslips ps where ps.run_id = p_run_id and ps.cast_id = p_cast_id;                    -- ★6
    if v_gross is null then                                                                             -- ★6
      select v_avg::bigint * (coalesce(r.period_end, pb.period_end) - coalesce(r.period_start, pb.period_start) + 1) into v_gross   -- ★6
        from public.payroll_runs r, lateral public.period_bounds(r.period) pb where r.id = p_run_id;   -- ★6
    end if;                                                                                             -- ★6
    select coalesce(sum(a.amount), 0) into v_sum from public.payroll_adjustments a                      -- ★6
     where a.run_id = p_run_id and a.cast_id = p_cast_id and a.source = 'sanction';                     -- ★6
    if v_sum + p_amount > v_gross / 10 then raise exception 'sanction cap'; end if;                     -- ★6: 当期合計 ≦ floor(当期 gross/10)
  end if;                                                                                               -- ★6

  insert into payroll_adjustments(
    org_id, store_id, run_id, cast_id, mode, amount, rate_bp,
    before_withholding, show_detail, reason, created_by,                                              -- ★6 0154: 末尾 ')' → ','
    source, basis, target_shift_id,                                                                   -- ★6 0154: 列 +3（0175 ★4: 末尾 ')' → ','）
    kind, source_table, source_id)                                                                    -- ★4 0175: 列 +3
  values (
    v_org, v_store, p_run_id, p_cast_id, p_mode,
    case when p_mode in ('fixed','add') then p_amount else null end,   -- ★0239: add も定額
    case when p_mode = 'rate'  then p_rate_bp else null end,
    case when p_mode = 'add' then true else coalesce(p_before_withholding, true) end,   -- ★0239: 加算は総支給に入る（源泉の対象）＝列は true に固定（計算は before／after を見ない）
    case when p_mode = 'add' then true else coalesce(p_show_detail, true) end,          -- ★0239: 加算は支給の 1 行として必ず明細に出す
    p_reason, v_actor,                                                                                 -- ★6 0154: 末尾 ')' → ','
    p_source, nullif(trim(p_basis), ''), p_target_shift_id,                                            -- ★6 0154（0175 ★4: 末尾 ')' → ','）
    p_kind, p_source_table, p_source_id)                                                               -- ★4 0175
  returning id into v_id;

  perform audit_log_write(
    'payroll_adjustment_add',
    'payroll_adjustments:' || v_id::text,
    null,
    jsonb_build_object('run_id', p_run_id, 'cast_id', p_cast_id,
      'mode', p_mode, 'amount', p_amount, 'rate_bp', p_rate_bp,
      'before_withholding', case when p_mode = 'add' then true else coalesce(p_before_withholding, true) end,   -- ★0239: 入れた値と同じ
      'show_detail', case when p_mode = 'add' then true else coalesce(p_show_detail, true) end,                                                   -- ★6 0154: 末尾 '),' → ','
      'source', p_source, 'basis', p_basis, 'target_shift_id', p_target_shift_id,                      -- ★6 0154（0175 ★4: 末尾 '),' → ','）
      'kind', p_kind, 'source_table', p_source_table, 'source_id', p_source_id),                        -- ★4 0175
    v_store,
    p_reason);

  return v_id;
end $function$
;
revoke all on function public.payroll_adjustment_add(uuid, uuid, text, integer, integer, boolean, boolean, text, text, text, uuid, text, text, uuid) from public, anon;
grant execute on function public.payroll_adjustment_add(uuid, uuid, text, integer, integer, boolean, boolean, text, text, text, uuid, text, text, uuid) to authenticated, service_role;

-- ═══ ★5 daily_pay_issue（決め c・作り直し・同じ署名）＝確定した月の日付の日払いも次の確定していない月で引く ═══
CREATE OR REPLACE FUNCTION public.daily_pay_issue(p_cast_id uuid, p_biz_date date, p_gross integer, p_idem_key uuid, p_kind text DEFAULT 'settlement'::text, p_worked_hours numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast    record;
  v_actor   uuid;
  v_mode    text;
  v_wh      integer;
  v_warn    text;
  v_row     public.daily_pays;
  v_settle  text;   -- ★1 0158（裁定312）→ ★0239c（裁定511-8a・決め c）: 控除する期（既定＝biz_date の月・その月が確定済み・支払済みなら次の確定していない月）
  v_carry   text;   -- ★1 0158: 繰り下げ先（繰り下げたときだけ）
  v_kind    text;    -- ★0188（裁定434）: 源泉区分（withholding_kind・null＝既定＝委託 hostess／雇用 manual）
  v_cycle   text;    -- ★0188（裁定434 ④）: 店の精算方式（settlement_cycle・欠損＝monthly）
  v_cap     integer; -- ★20 0175 v2（CN-R ⑳ LunaNox）: 勤務時間で変わる日払いの上限（店設定 daily_pay_cap_tiers・p_worked_hours で読む）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_idem_key is null then raise exception 'idem required'; end if;
  if p_biz_date is null then raise exception 'bad date'; end if;
  if p_gross is null or p_gross <= 0 then raise exception 'bad amount'; end if;
  if p_kind is null or p_kind not in ('settlement','advance') then raise exception 'bad kind'; end if;   -- ★1 0172
  select id, org_id, store_id, is_active into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  -- ★0188（裁定434 ④・Agoora 確定 10/27（2））: kind 'settlement'（日次精算＝計算期間 1 日・5,000 円×1 日を控除）は settlement_cycle＝'daily' の店だけ。それ以外の店の日払いは 'advance'（前払・仮払＝その場で源泉なし・期の精算で源泉）だけ＝二重控除を DB でも防ぐ
  select coalesce(nullif(s.settings_json->>'settlement_cycle', ''), 'monthly') into v_cycle from public.stores s where s.id = v_cast.store_id;
  if p_kind = 'settlement' and v_cycle <> 'daily' then raise exception 'settlement not allowed'; end if;
  -- ★20 0175 v2（CN-R ⑳）: 上限の表（[{hours_min, cap}]・hours_min 昇順）があり p_worked_hours が渡されたら、hours_min ≤ 勤務時間 の最大段の cap を超える gross は 'over cap'。表が空／hours null＝上限なし（従来）
  if p_kind = 'settlement' then
    select (t->>'cap')::int into v_cap
      from public.stores s, jsonb_array_elements(coalesce(s.settings_json->'daily_pay_cap_tiers', '[]'::jsonb)) t
     where s.id = v_cast.store_id and p_worked_hours is not null and (t->>'hours_min')::numeric <= p_worked_hours
     order by (t->>'hours_min')::numeric desc limit 1;
    if v_cap is not null and p_gross > v_cap then raise exception 'over cap'; end if;
  end if;
  -- 冪等（org／ロール照合の後）: 同キー再送は既存行を返す（別 cast のキー再利用は拒否）
  select * into v_row from public.daily_pays where idem_key = p_idem_key;
  if v_row.id is not null then
    if v_row.cast_id <> p_cast_id then raise exception 'bad idem key'; end if;
    return jsonb_build_object('id', v_row.id, 'cast_id', v_row.cast_id, 'biz_date', v_row.biz_date, 'gross', v_row.gross,
      'withholding', v_row.withholding, 'withholding_category', v_row.withholding_category, 'net', v_row.net, 'warn', null, 'replay', true, 'kind', v_row.kind,   -- ★1 0172
      'settle_period', coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')),                                           -- ★1 0158
      'carried_to', case when v_row.settle_period is not null and v_row.settle_period <> to_char(v_row.biz_date, 'YYYY-MM') then v_row.settle_period end);   -- ★1 0158
  end if;
  -- ★0239c（裁定511-8a・#70・決め c＝相談役の推し）: 営業日の月の給与が確定済み（finalized）か支払済み（paid）なら、控除する期（settle_period）を次の「確定していない月」へ
  --   （断らない・確定済みが続けば飛ばす）。送り・前借りと同じ 1 か所の決め（payroll_carry_period_of）。営業日の月が確定していなければ null＝今までどおり営業日の月。
  --   旧（0158・裁定312）: paid のときだけ翌月へ・翌月も paid なら 'paid period'・finalized は素通り＝確定した月に残り、どの月の給与からも引かれなかった（#70 と同じ根）。
  --   源泉（withholding_calc の日付＝biz_date）・日払いの月（営業日の月＝源泉の納付の月）は変えない。
  v_carry := public.payroll_carry_period_of(v_cast.store_id, to_char(p_biz_date, 'YYYY-MM'));
  v_settle := coalesce(v_carry, to_char(p_biz_date, 'YYYY-MM'));
  -- 源泉区分＝cast_tax_profiles.mode（無ければ '委託'）。委託＝月次 run と同式（lib/nox/pay.ts withholdingOf）を日数 1 で写経＝
  --   floor(max(0, gross − 5,000 × 1) × 1021 ÷ 10000)・整数（★0184 裁定431 ②・旧＝double precision の小数式）・1 円未満切捨て（309 追補2 (c)）。雇用＝0（T10 回答まで）＋warn
  -- ★0188（裁定434・裁定433）: 区分＝cast_tax_profiles.withholding_kind（null＝既定＝委託 hostess／雇用 manual）。税額＝withholding_calc（税率表の支払日＝biz_date の行・日数 1・直書きなし）
  select coalesce(t.mode, '委託'), coalesce(t.withholding_kind, case when t.mode = '雇用' then 'manual' else 'hostess' end)
    into v_mode, v_kind from (select 1) x left join public.cast_tax_profiles t on t.cast_id = p_cast_id;
  if p_kind = 'advance' then
    v_wh := 0; v_warn := null;   -- ★1 0172（裁定349）: 前払・仮払＝控除なし（期の精算で控除）
  elsif v_kind = 'manual' then
    v_wh := 0; v_warn := case when v_mode = '雇用' then 'T10 pending' else 'manual' end;   -- 給与＝NOX は税額を計算しない（従来の雇用と同じ warn）
  elsif v_kind = 'none' then
    v_wh := 0; v_warn := null;   -- 対象外
  else
    v_wh := public.withholding_calc(v_kind, p_gross, 1, p_biz_date); v_warn := null;   -- hostess＝floor((gross − 5,000×1)×1021÷10000)（従来と同値）・other_204＝1 回の支払金額の段階
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.daily_pays (org_id, store_id, cast_id, biz_date, gross, withholding, withholding_category, net, paid_by, idem_key, settle_period, kind)   -- ★1 0158: +settle_period・★1 0172: +kind
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_biz_date, p_gross, v_wh, v_mode, p_gross - v_wh, v_actor, p_idem_key, v_settle, p_kind)   -- ★1 0172
  returning * into v_row;
  perform public.audit_log_write('daily_pay_issue', 'daily_pays:' || v_row.id::text, null,
    jsonb_build_object('cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross, 'withholding', v_wh,
                       'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn,
                       'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind, 'settlement_cycle', v_cycle), v_cast.store_id);   -- ★1 0158・★1 0172: +kind・★0188: +区分・精算方式
  return jsonb_build_object('id', v_row.id, 'cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross,
    'withholding', v_wh, 'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn, 'replay', false,
    'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind);   -- ★1 0158・★1 0172: +kind・★0188: +区分
end $function$
;
revoke all on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) from public, anon;
grant execute on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) to authenticated, service_role;
commit;
