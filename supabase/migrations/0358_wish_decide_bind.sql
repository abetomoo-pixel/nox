-- 0358_wish_decide_bind_draft（シフトの便 3 の 4-e・12/21 夜・開発の CC・版 3＝相談役 12/21 夜の 4 の直しと決め 2（行の無い日も印で断る）・当てない＝合図は相談役・当てるのは便 3 の f0 の直前）
--   相談役 12/21 夕の答え 2（4-e）：mig でする（1 回の手続き）。その日の行が下書きで希望に結ばれていなければ、希望の時間にして希望に結ぶ。
--     確定の行の日と、相談の印の日は、今のまま断る（字は日本語）。給与を締めた期間は断る。監査に前と後の行。
--   翻訳元：本番の今の本文（supabase/migrations/0304_wish_decide_past_195.sql の本文と同じ・pg_get_functiondef で 12/21 夜に読んだ）。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝469ec3d23cbcf921675bb76127e96f22（0304 を当てた後の値と同じ）。
--   足した塊（印 ★4-e。番号を印に入れない＝番号が決まっても md5 が変わらないように）：
--     (a) 宣言に v_old record・v_old_j jsonb・v_pay_lock text（v_old は採用の時だけ読む＝見送りの監査で読まれていない record を見ないように v_old_j を使う）。
--     (b) closed day の次に、採用だけ給与の締めの柵（0321 の 10 本と同じ形：cast_pay_lock_of → 'cast pay finalized'／'cast pay paid'）。見送りは今のまま通す。
--     (c) duplicate の行の作り直し：その日の行を for update で読み、次のどれかなら今のまま 'duplicate'。
--           ・行が planned でない（proposed・confirmed）
--           ・行が別の希望に結ばれている（wish_id がある）
--         ★版 2：その日に excluded か ask の印があれば 'marked day'（画面の字は「この日は『外した』か『相談』の印があります。シフト作成の表で直してから採用してください」＝字は client の写しで出す）。
--         ask_in の印だけの日は、ふつうの下書きとして通す。
--         どれでもなければ、下の (d) でその行を直す。
--     (d) 採用の時：行があれば update（時刻は希望の時刻・希望に時刻が無ければ今の時刻のまま・wish_id を結ぶ・状態は planned のまま）。行が無ければ今のまま insert。
--     (e) 監査の after に shift_before（直す前の行・無ければ null）と shift_after（後の行）を足す。generated_shift_id は今のまま（直した時は直した行の id）。
--   断りの順（後）：forbidden（org なし）→ billing locked → bad accept → forbidden（org 外）→ forbidden（役）→ already decided → off wish → past wish → closed day
--     → ★cast pay finalized／cast pay paid（採用だけ）→ duplicate（上の 2 つ）→ ★marked day。
--   変えない物：署名 (p_wish_id uuid, p_accept boolean)・戻り uuid（見送りは null）・SECURITY DEFINER・search_path public・ACL（postgres・authenticated・service_role に実行＝今のまま）・
--     見送りの動き・数（関数 589・表・ポリシー）・shifts の部分ユニーク（wish_id）と (cast_id, date) のユニーク。
--   解釈して決めた所（相談役に見てもらう所）：
--     ・「確定に結ぶ」は「希望に結ぶ（wish を accepted・行の wish_id を結ぶ）」と読んだ。行の状態は planned のまま（今の採用が作る行と同じ）。確定にはしない。
--     ・proposed の行の日も断る（4-b で口を外すので、作らない形に寄せた）。
--     ・★版 3（決め 2）：印は行の有無に関わらず見る（行の無い日でも excluded か ask の印があれば marked day）。
--   検証：同じ置き場の 検証_0358_wish_decide_bind_draft_台本.sql（前の md5・後の md5・ACL・数）と 検証_0358_wish_decide_bind_draft_役.sql（begin … rollback の役・流し台本の柵を通る形）。
--   張り替える検査：verify-nox-shift-deep の 段59-13・59-14（同じ日に下書きがある時の採用＝duplicate → 直して結ぶ）。shift-board の採用の字（WISH_DUP_JA）は確定・印・別の希望の日の字へ。
begin;
set local lock_timeout = '10s';
select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明
do $pre$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'shift_wish_decide') <> '469ec3d23cbcf921675bb76127e96f22' then
    raise exception '0358: shift_wish_decide の土台が違う（md5）';
  end if;
end $pre$;

-- ═══ shift_wish_decide（0304 の本文の上・★4-e の塊だけ足した）═══
CREATE OR REPLACE FUNCTION public.shift_wish_decide(p_wish_id uuid, p_accept boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_wish record; v_actor uuid; v_shift uuid;
  v_old record; v_old_j jsonb; v_pay_lock text;   -- ★4-e (a)（v_old は採用の時だけ読む＝監査は v_old_j を見る）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_accept is null then raise exception 'bad accept'; end if;
  select * into v_wish from public.shift_wishes where id = p_wish_id;
  if v_wish.id is null or v_wish.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_wish.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  if v_wish.status <> 'pending' then raise exception 'already decided'; end if;
  if p_accept and v_wish.kind = 'off' then raise exception 'off wish'; end if;   -- ★4 0160（326-7）: 休み希望はシフト案にならない（reject は可）
  -- ★食い違い 195（12/9 相談役の答え 1＝甲）: 採用は、今日（店の営業日＝biz_date_of・締め時刻）より前の日の希望を断る。見送りは今のまま可・wish は pending のまま（raise＝丸ごと戻る）・役の例外なし。
  --   式は shift_wish_submit の 'past date'（0277:73-74）と同じ＝今日は通る。役と org の照合の後に置く（他の店の希望の日付を確かめる道にしない）。
  if p_accept and v_wish.date < public.biz_date_of(v_wish.store_id, now()) then
    raise exception 'past wish';
  end if;
  -- ★B-5②: accept のみ定休日ハード拒否（提出後に定休日設定された競合の防波堤・reject は定休日でも可・wish は pending のまま）
  if p_accept and public.shift_is_closed_day(v_wish.store_id, v_wish.date) then
    raise exception 'closed day';
  end if;
  -- ★4-e (b): 採用だけ、給与を確定・支払いにした期間の日を断る（0321 の 10 本と同じ形・見送りは希望の行だけ＝通す）
  if p_accept then
    v_pay_lock := public.cast_pay_lock_of(v_wish.store_id, v_wish.date);
    if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  end if;
  -- ★0103 SD-9: accept は同日既存 shift があれば拒否（wish は pending のまま）
  -- ★4-e (c): ただし、その日の行が下書き（planned）で、希望に結ばれておらず、印の無い日は断らない（下の (d) でその行を希望の時間にして結ぶ）
  if p_accept then
    select * into v_old from public.shifts s
     where s.cast_id = v_wish.cast_id and s.date = v_wish.date
     for update;
    if v_old.id is not null and (v_old.status <> 'planned' or v_old.wish_id is not null) then
      raise exception 'duplicate';
    end if;
    if exists (select 1 from public.shift_plan_marks k where k.cast_id = v_wish.cast_id and k.date = v_wish.date and k.mark in ('excluded', 'ask')) then
      raise exception 'marked day';
    end if;
    if v_old.id is not null then v_old_j := to_jsonb(v_old); end if;
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  update public.shift_wishes
     set status = case when p_accept then 'accepted' else 'rejected' end,
         decided_by = v_actor, decided_at = now()
   where id = p_wish_id;
  -- 【0008 決定2】accept はシフト案（planned）へ自動取り込み。二重生成は部分ユニークで物理防止。
  if p_accept then
    if v_old_j is not null then
      -- ★4-e (d): 結ばれていない下書きの行を、希望の時間にして希望に結ぶ（状態は planned のまま・希望に時刻が無ければ今の時刻のまま）
      update public.shifts
         set start_hm = coalesce(v_wish.start_hm, v_old.start_hm),
             end_hm = coalesce(v_wish.end_hm, v_old.end_hm),
             wish_id = p_wish_id, updated_at = now()
       where id = v_old.id
       returning id into v_shift;
    else
      insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, wish_id, created_by)
      values (v_wish.org_id, v_wish.store_id, v_wish.cast_id, v_wish.date, v_wish.start_hm, v_wish.end_hm,
              'planned', p_wish_id, v_actor)
      returning id into v_shift;
    end if;
  end if;
  perform public.audit_log_write('shift_wish_decide', 'shift_wishes:' || p_wish_id::text,
    to_jsonb(v_wish),
    jsonb_build_object(
      'wish', (select to_jsonb(w) from public.shift_wishes w where w.id = p_wish_id),
      'generated_shift_id', v_shift,
      'shift_before', v_old_j,   -- ★4-e (e)
      'shift_after', (select to_jsonb(s) from public.shifts s where s.id = v_shift)),   -- ★4-e (e)
    v_wish.store_id);
  return v_shift; -- reject 時は null
end $function$;

-- ACL は CREATE OR REPLACE で変わらない（今のまま：postgres・authenticated・service_role）。念のため同じ形を書き直す。
revoke execute on function public.shift_wish_decide(uuid, boolean) from public, anon;
grant execute on function public.shift_wish_decide(uuid, boolean) to authenticated;
commit;
