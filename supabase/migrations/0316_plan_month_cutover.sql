-- 0316_plan_month_cutover（番号 0316＝相談役 12/13 00:20 の 2・食い違い 9＝待遇プランの切替日・門 10・起草＝当てない・相談役の合図の後に当てる）
--   中身（2 本・表・grant の形・数は変えない＝576／143 のまま）：
--     set_cast_plan：日付ありで開いた行と同じ月を選んだ時＝その場で上書き（前＝'bad valid_from'）。キャストの詳細の「変更」とマスタの割り当てを同じ動きにする（画面は同じ月でも月の 1 日を送る）。
--       確定した月の柵は今のまま＝自店で最後に確定した期（payroll_runs の finalized・paid・期の末日＝period_end か period_bounds）の末日以前は 'period finalized'（日付なしも日付ありも）。
--       ＝月 2 回払いで前半だけ確定した月は、その月の 1 日が末日（15 日）以前なので断る（その月は選べない側）。
--     cast_trial_decide：本採用のプランの日付＝判断の日の月の 1 日。その月が確定済みなら次の未確定の月の 1 日。体入の終わる日（trial_ends_on）は判断の日の前日のまま（裁定490-7 の字は「新しいプランが始まる日の前日」＝ここだけ前日がそろわない・相談役の決め待ちの所）。
--       保証の後の行の上書き（日付なし）は今のまま。監査の after に plan_from を足す。
--   給与の計算（collect.ts の loadMasters＝期首に有効な 1 行）は変えない。
--   翻訳元：本番の pg_get_functiondef（12/13 に読んだ・docs/tmp/plan_1203/G10_1212/live_before/）。生成器 docs/tmp/plan_1203/G10_1212/gen_0316.cjs。
--     set_cast_plan 本文の md5 fb86079ccff99f47311d7e0096738b29 → e01af1c899330ae69e4f832bd77c2176
--     cast_trial_decide 本文の md5 c79390c87c67423d75070afd471035e5 → 2f73951562942e23f60b8c5ec9f3c04a
--   検証クエリ（当てた後・取引の文なし）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname in ('set_cast_plan','cast_trial_decide') order by 1;  -- 2f73951562942e23f60b8c5ec9f3c04a／e01af1c899330ae69e4f832bd77c2176
--     select has_function_privilege('anon', 'public.set_cast_plan(uuid, uuid, jsonb, date)', 'execute'), has_function_privilege('authenticated', 'public.set_cast_plan(uuid, uuid, jsonb, date)', 'execute'), has_function_privilege('anon', 'public.cast_trial_decide(uuid, text, uuid, date)', 'execute'), has_function_privilege('authenticated', 'public.cast_trial_decide(uuid, text, uuid, date)', 'execute');  -- false／true／false／true
--     select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) as fn, (select count(*) from pg_tables where schemaname = 'public') as tbl;  -- 576／143
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.set_cast_plan(p_cast_id uuid, p_plan_id uuid, p_overrides jsonb, p_valid_from date DEFAULT NULL::date)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast_org    uuid;
  v_cast_store  uuid;
  v_plan_org    uuid;
  v_plan_store  uuid;
  v_plan_active boolean;
  v_before      jsonb;
  v_after       jsonb;
  v_key         text;
  v_num         numeric;
  v_cur_from    date;  -- ★mig0116: 現在行の valid_from
  v_emp         text;  -- ★5 0154: casts.employment（'委託'|'雇用'|null）
  v_rule        text;  -- ★5 0154: pay_rule（欠損＝'actual'）
  v_today       date;  -- ★0205 v2: 営業日の今日（biz_date_of＝店の締めの時刻で切り替わる日）
  v_month1      date;  -- ★0205 v2: 営業日の月の 1 日（日付なしの開始日）
  v_last_end    date;  -- ★0205 v2: 自店で最後に確定した期の末日（set_cast_employment と同じ取り方）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  -- overrides 検証（②: キー制限＋値検証。null は {} と同義に正規化しない＝null 拒否）
  if p_overrides is null or jsonb_typeof(p_overrides) <> 'object' then raise exception 'bad overrides'; end if;
  for v_key in select jsonb_object_keys(p_overrides) loop
    if v_key not in ('base','honBack','jonaiBack','dohanBack',
                     'honBackMode','honBackRate','jonaiBackMode','jonaiBackRate',   -- ★5 0154: 末尾 ') then' → ','（3 キーを続ける）
                     'pay_rule','per_shift_amount','fixed_amount',                    -- ★5 0154: 裁定294-5 の 3 キー（0153 ★8: 末尾 ') then' → ','）
                     'productBackFixedHon','productBackFixedJonai','productBackFixedFree') then   -- ★8 0153: 裁定305-12 の 3 キー（number ≥0 整数＝既存分岐）
      raise exception 'bad overrides';
    end if;
    if v_key in ('honBackMode','jonaiBackMode') then
      -- ★mig0086: 方式キーは文字列2値
      if jsonb_typeof(p_overrides -> v_key) <> 'string'
         or (p_overrides ->> v_key) not in ('per_count','rate') then
        raise exception 'bad overrides';
      end if;
    elsif v_key = 'pay_rule' then                                                     -- ★5 0154: 報酬型キーは文字列 4 値（honBackMode と同型）
      if jsonb_typeof(p_overrides -> v_key) <> 'string'                                -- ★5
         or (p_overrides ->> v_key) not in ('actual','shift_guarantee','fixed','per_shift') then   -- ★5
        raise exception 'bad overrides';                                                -- ★5
      end if;                                                                           -- ★5
    else
      if jsonb_typeof(p_overrides -> v_key) <> 'number' then raise exception 'bad overrides'; end if;
      v_num := (p_overrides ->> v_key)::numeric;
      if v_num < 0 or v_num <> trunc(v_num) then raise exception 'bad overrides'; end if;
      -- ★mig0086: 率キーは 0..100
      if v_key in ('honBackRate','jonaiBackRate') and v_num > 100 then
        raise exception 'bad overrides';
      end if;
    end if;
  end loop;
  -- ★mig0086: 原子性（設計v1）＝mode だけ上書きして値が plan 側から来る合成を拒否。
  --   mode='rate' → rate 必須／mode='per_count' → 円/本値必須／rate 単独（mode なし・mode≠rate）拒否。
  if (p_overrides ? 'honBackMode') then
    if (p_overrides ->> 'honBackMode') = 'rate' and not (p_overrides ? 'honBackRate') then
      raise exception 'bad overrides';
    end if;
    if (p_overrides ->> 'honBackMode') = 'per_count' and not (p_overrides ? 'honBack') then
      raise exception 'bad overrides';
    end if;
  end if;
  if (p_overrides ? 'honBackRate')
     and (not (p_overrides ? 'honBackMode') or (p_overrides ->> 'honBackMode') <> 'rate') then
    raise exception 'bad overrides';
  end if;
  if (p_overrides ? 'jonaiBackMode') then
    if (p_overrides ->> 'jonaiBackMode') = 'rate' and not (p_overrides ? 'jonaiBackRate') then
      raise exception 'bad overrides';
    end if;
    if (p_overrides ->> 'jonaiBackMode') = 'per_count' and not (p_overrides ? 'jonaiBack') then
      raise exception 'bad overrides';
    end if;
  end if;
  if (p_overrides ? 'jonaiBackRate')
     and (not (p_overrides ? 'jonaiBackMode') or (p_overrides ->> 'jonaiBackMode') <> 'rate') then
    raise exception 'bad overrides';
  end if;
  -- cast の org/store 照合＋ロール判定（manager 以上・自店のみ）
  select org_id, store_id, employment into v_cast_org, v_cast_store, v_emp from public.casts where id = p_cast_id;   -- ★5 0154: employment を併読
  if v_cast_org is null or v_cast_org <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast_store = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- plan の org/store 照合＋inactive 遮断（廃止プランへの新規割当は誤操作経路）
  -- 既存の cast_plan 行には触れない＝プラン廃止（is_active=false）で既割当は壊れない設計。
  select org_id, store_id, is_active into v_plan_org, v_plan_store, v_plan_active
    from public.comp_plans where id = p_plan_id;
  if v_plan_org is null or v_plan_org <> public.auth_org_id() or v_plan_store <> v_cast_store then
    raise exception 'forbidden';
  end if;
  if not v_plan_active then raise exception 'plan inactive'; end if;
  -- ★5 0154（裁定294-5）: 報酬型 × 雇用区分（shift_guarantee／fixed＝雇用のみ・per_shift＝委託のみ・欠損＝'actual'＝検査なし）
  v_rule := coalesce(p_overrides ->> 'pay_rule', 'actual');                                                                 -- ★5
  if v_rule in ('shift_guarantee','fixed') and v_emp is distinct from '雇用' then raise exception 'bad pay_rule for employment'; end if;   -- ★5
  if v_rule = 'per_shift' and v_emp is distinct from '委託' then raise exception 'bad pay_rule for employment'; end if;                    -- ★5

  select to_jsonb(cp) into v_before from public.cast_plan cp
   where cp.cast_id = p_cast_id and cp.valid_to is null;

  -- ★0205 v2（起票147 案 A・相談役 11/24 2:20）: 今日＝営業日（biz_date_of）。日付なし＝営業日の月の 1 日から。日付の下限＝最後に確定した期の翌日。
  v_today  := public.biz_date_of(v_cast_store, now());
  v_month1 := date_trunc('month', v_today)::date;
  select max(coalesce(r.period_end, pb.period_end)) into v_last_end
    from public.payroll_runs r, lateral public.period_bounds(r.period) pb
   where r.store_id = v_cast_store and r.status in ('finalized','paid');
  v_cur_from := null;
  select cp.valid_from into v_cur_from from public.cast_plan cp
   where cp.cast_id = p_cast_id and cp.valid_to is null;

  if p_valid_from is null then
    -- ★0205 v2: 日付なし＝今月（営業日の月）の 1 日から。今月の 1 日が確定済みの期に入る（今月がもう確定済み）なら断る
    if v_last_end is not null and v_month1 <= v_last_end then raise exception 'period finalized'; end if;
    if v_cur_from is null then
      -- 行が無い人（初期設定など）＝今月の 1 日から 1 行（閉じた行が今月にかかるときは、その翌日から）
      insert into public.cast_plan (cast_id, org_id, store_id, plan_id, overrides_json, valid_from)
      values (p_cast_id, v_cast_org, v_cast_store, p_plan_id, p_overrides,
              greatest(v_month1, coalesce((select max(cp.valid_to) + 1 from public.cast_plan cp where cp.cast_id = p_cast_id), v_month1)));
    elsif v_cur_from >= v_month1 then
      -- 開いた行が今月の 1 日以降に始まる＝その場で上書き（前の月に掛からない）
      update public.cast_plan
         set plan_id = p_plan_id, overrides_json = p_overrides, store_id = v_cast_store, updated_at = now()
       where cast_id = p_cast_id and valid_to is null;
    else
      -- それより前に始まる＝前の月の末日で閉じて、今月の 1 日から新しい行（確定していない前の月の下書きは変えない）
      update public.cast_plan
         set valid_to = v_month1 - 1, updated_at = now()
       where cast_id = p_cast_id and valid_to is null;
      insert into public.cast_plan (cast_id, org_id, store_id, plan_id, overrides_json, valid_from)
      values (p_cast_id, v_cast_org, v_cast_store, p_plan_id, p_overrides, v_month1);
    end if;
  else
    -- ★mig0116（裁定96-④）: 履歴生成。★0205 v2: 下限＝最後に確定した期の翌日（今日より前でも、確定していない期なら選べる）。開いた行の開始日以前は今までどおり断る
    if v_last_end is not null and p_valid_from <= v_last_end then raise exception 'period finalized'; end if;
    if v_cur_from is not null and date_trunc('month', p_valid_from) = date_trunc('month', v_cur_from) then
      -- ★0316（食い違い 9・相談役 12/13 00:20）: 開いた行と同じ月＝その場で上書き（開始日は変えない・前は 'bad valid_from'）＝キャストの詳細とマスタの割り当てを同じ動きに
      update public.cast_plan
         set plan_id = p_plan_id, overrides_json = p_overrides, store_id = v_cast_store, updated_at = now()
       where cast_id = p_cast_id and valid_to is null;
    else
      if v_cur_from is not null then
        if p_valid_from <= v_cur_from then raise exception 'bad valid_from'; end if;
        update public.cast_plan
           set valid_to = p_valid_from - 1, updated_at = now()
         where cast_id = p_cast_id and valid_to is null;
      end if;
      insert into public.cast_plan (cast_id, org_id, store_id, plan_id, overrides_json, valid_from)
      values (p_cast_id, v_cast_org, v_cast_store, p_plan_id, p_overrides, p_valid_from);
    end if;
  end if;

  select to_jsonb(cp) into v_after from public.cast_plan cp
   where cp.cast_id = p_cast_id and cp.valid_to is null;
  perform public.audit_log_write('set_cast_plan', 'cast_plan:' || p_cast_id::text, v_before, v_after, v_cast_store);
  return p_cast_id;
end $function$;
revoke execute on function public.set_cast_plan(uuid, uuid, jsonb, date) from public, anon;
grant execute on function public.set_cast_plan(uuid, uuid, jsonb, date) to authenticated;

CREATE OR REPLACE FUNCTION public.cast_trial_decide(p_cast_id uuid, p_decision text, p_plan_id uuid, p_from date)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_org uuid := public.auth_org_id(); v_role text := public.auth_role(); v_c public.casts; v_plan uuid; v_from date; v_today date := (now() at time zone 'Asia/Tokyo')::date; v_open_from date; v_after_guarantee boolean := false;
  v_ends date;   -- ★0201l（裁定490-7）: 体入の条件が終わる日
  v_plan_from date; v_last_end date;   -- ★0316（食い違い 9）: 本採用のプランの日付＝月の 1 日・自店で最後に確定した期の末日
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_decision is null or p_decision not in ('hire','decline') then raise exception 'bad decision'; end if;
  select * into v_c from public.casts where id = p_cast_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;
  if (v_role = 'owner' or (v_role = 'manager' and v_c.store_id = public.auth_store_id())) is not true then raise exception 'forbidden'; end if;
  if v_c.kind is distinct from '体入' or not v_c.is_active then raise exception 'not trial'; end if;
  v_from := coalesce(p_from, v_today);
  if p_decision = 'hire' then
    v_plan := coalesce(p_plan_id, (select nullif(s.settings_json->>'default_plan_id', '')::uuid from public.stores s where s.id = v_c.store_id));
    if v_plan is null then raise exception 'no plan'; end if;
    perform public.set_cast_kind(p_cast_id, 'キャスト');
    -- ★裁定484（2026-11-12 Agoora・案 2）: 開いた行が保証時給の後の行（開始日が今日以降・前日まで保証の行がある）なら、その行を新しいプランで上書きする
    --   ＝保証は終了日まで続き、翌日から新しいプラン（日付は選ばせない＝p_from は使わない）。保証の行は残る。給与の式は変えない。
    select cp.valid_from into v_open_from from public.cast_plan cp where cp.cast_id = p_cast_id and cp.valid_to is null;
    if v_open_from is not null and v_open_from >= v_today then
      select exists (select 1 from public.cast_plan g where g.cast_id = p_cast_id and g.valid_to = v_open_from - 1 and (g.overrides_json->>'guarantee') = 'true') into v_after_guarantee;
    end if;
    if v_after_guarantee then
      perform public.set_cast_plan(p_cast_id, v_plan, '{}'::jsonb, null);
      v_from := v_open_from;
    else
      -- ★0316（食い違い 9・相談役 12/13 00:20）: プランは判断の日の月の 1 日から（月の途中の日で書かない）。その月が確定済み（前半だけの確定も含む）なら、次の未確定の月の 1 日
      select max(coalesce(r.period_end, pb.period_end)) into v_last_end
        from public.payroll_runs r, lateral public.period_bounds(r.period) pb
       where r.store_id = v_c.store_id and r.status in ('finalized','paid');
      v_plan_from := date_trunc('month', v_from)::date;
      if v_last_end is not null and v_plan_from <= v_last_end then v_plan_from := (date_trunc('month', v_last_end) + interval '1 month')::date; end if;
      perform public.set_cast_plan(p_cast_id, v_plan, '{}'::jsonb, v_plan_from);
    end if;
    -- ★0201l（裁定490-7・2026-11-13 Agoora 確定）: 本採用＝新しいプランが始まる日の前日（保証の終わりまで待つ本採用＝保証の終わりの日＝v_open_from − 1）
    v_ends := v_from - 1;
  else
    perform public.cast_leave(p_cast_id, v_from);
    -- ★0201l（裁定490-7）: 見送り＝判断の日
    v_ends := v_from;
  end if;
  update public.casts set trial_ends_on = v_ends where id = p_cast_id;
  perform public.audit_log_write('cast_trial_decide', 'casts:' || p_cast_id::text,
    jsonb_build_object('kind', v_c.kind),
    jsonb_build_object('decision', p_decision, 'plan_id', v_plan, 'from', v_from, 'after_guarantee', v_after_guarantee, 'trial_ends_on', v_ends, 'plan_from', coalesce(v_plan_from, v_from)), v_c.store_id);
end $function$;
revoke execute on function public.cast_trial_decide(uuid, text, uuid, date) from public, anon;
grant execute on function public.cast_trial_decide(uuid, text, uuid, date) to authenticated;

commit;
