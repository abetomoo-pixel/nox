-- 0270_loan_daily_store_guard_135（税の束・番号は相談役 12/2 17:07 の A-1 で付け直した＝本番の最後 0268（12/2 16:39）の次・当てない）（起草係 2026-12-02・相談役 16:20 の決め 2-B）
-- 翻訳元：supabase/migrations/0239_late_records_daily_pay.sql の adv_issue（md5 c21b0a8ca122c670e775e60e61db5898）・adv_issue_bulk（md5 88bfdc250b02309178e0571f76232443）＝最後の定義・docs/tmp/live_1129/fn/ の写しと同じ（CR 抜き）。
-- 何をするか：#135 の【重大】＝日次精算の店（settings_json.settlement_cycle = 'daily'）でも、マスタ「控除・送り」の一括の窓から前借り（貸付）を出せる件を、関数でも止める（窓は client の patch で隠す）。
--   裁定458 ⑤「日払いの店では前借りを出さない」。1 人の窓（advance-okuri-form）は前から隠している・その関数 cast_loan_grant は adv_issue を呼ぶ＝この柵で同じく断る（cast_loan_grant は作り直さない）。
--   断りの語＝'loan daily store'（client の issueErrJa が和文に写す）。置き場：adv_issue＝店・役の照合の後／adv_issue_bulk＝件ごとの冪等の照合の後（発行済みの再送は返す）。
-- 変えない物：署名・戻り・ACL（authenticated・service_role）・繰り下げ（payroll_carry_period_of）・監査の中身・既存の行（日次の店の前借り＝本番 0 行・12/2 16:10 の読み）。
--   前借りの取消（adv_cancel）・現金の返済（cast_loan_repay）・天引き（payroll_finalize）は止めない（前に出した行を閉じる道は残す）。お金の式に触れない。
-- 関数の数・表の数・ポリシーの数は変わらない（作り直し 2 本）。当てた後の md5：adv_issue 8113ba8e1951b27df76f159a90c75642・adv_issue_bulk 301cf3a25058cd40f1c5d858382fce34。
-- 事前確認：pre.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。検証：ver.sql（1 文目＝select 'nox-project-proof', count(*) from public.orgs;）。
begin;
set local lock_timeout = '5s';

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
  -- ★0270（#135【重大】・裁定458 ⑤・決め 2-B 相談役 12/2 16:20）: 精算方式が日次（stores.settings_json.settlement_cycle = 'daily'）の店は、前借り（貸付）の新しい発行を断る。
  --   読み方は daily_pay_issue（0188 の柵）と同じ（鍵が無い・空＝'monthly'）。cast_loan_grant（1 人の窓・PIN）もこの関数を通る＝同じく断る。断ったときは行も監査も書かない。
  if coalesce(nullif((select s.settings_json->>'settlement_cycle' from public.stores s where s.id = p_store_id), ''), 'monthly') = 'daily' then raise exception 'loan daily store'; end if;   -- ★0270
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
      -- ★0270（#135【重大】・裁定458 ⑤・決め 2-B）: 精算方式が日次の店は新しい行を作らない（同じキーの再送＝発行済みの行は今までどおり返す＝0250 と同じ置き場の考え）。1 件でも断れば全件が戻る（1 まとまり）。
      if coalesce(nullif((select s.settings_json->>'settlement_cycle' from public.stores s where s.id = p_store_id), ''), 'monthly') = 'daily' then raise exception 'loan daily store'; end if;   -- ★0270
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

commit;
