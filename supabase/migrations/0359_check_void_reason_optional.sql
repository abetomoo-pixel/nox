-- 0359_check_void_reason_optional_draft（便 E の取消の理由・版 2＝12/22 0 時台・開発の CC・当てない＝合図は相談役）
--   版 2（相談役 12/22 0 時台）：頭の注の翻訳元を 0190 に直した・begin の次に土台の md5 の確かめ（do $pre$）を足した。関数の本文は版 1 と 1 字も同じ（当てた後の md5 145e5e7980d4e4d1042ed51e2d694bc5）。
--   Agoora の決め ア（相談役 12/21 夜の 14）：入金の無い伝票は取消の理由が任意（空でも取り消せる）。入金が 1 件でもある伝票は理由が要る（DB の側でも同じ見分け＝payments の行が 1 件以上）。
--   翻訳元：本番の今の本文（check_void を最後に作ったのは supabase/migrations/0190_duty_gate_device_bind.sql・pg_get_functiondef で 12/21 夜に読んだ）。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝402b0fa8f3358365fb2f15a30fdbc729。
--   変えた所（印 ★便 E 取消の理由）：
--     (a) 宣言に v_pays jsonb。
--     (b) 頭の「理由が空なら必ず 'bad reason'」を外し、'not voidable' の次に「入金の行が 1 件以上で理由が空なら 'bad reason'」。会社と役の照らしの後＝他の会社の伝票の入金の有無は分からない。
--     (c) 監査の前（before）に payments（行）・payments_n・payments_sum を足す（理由は後の void_reason・だれは voided_by と監査の actor）。
--     (d) void_reason は空なら null（nullif(trim(p_reason), '')）。列は null を許す（is_nullable YES・check の制約なし）。
--   変えない所：入金の行（payments）は消さない・直さない（今のまま＝返金は端末の側で手動）・日報は status='closed' だけを数える（取消した伝票は売上にも入金にも入らない・今のまま）・お金の式・ほかの柵（締めた日・回収済みの売掛・役）。
--   関数・表・ポリシーの数は変わらない（関数 589）。
-- 検証クエリ（当てた後・読むだけ）：S2/検証_0359_check_void_reason_optional_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0359_check_void_reason_optional_draft_役.sql。
begin;

do $pre$ begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_void') <> '402b0fa8f3358365fb2f15a30fdbc729' then
    raise exception '0359: check_void の土台が違う（md5）';
  end if;
end $pre$;

-- ═══ check_void（0190 の本文の上・★便 E 取消の理由の塊だけ）═══
CREATE OR REPLACE FUNCTION public.check_void(p_check_id uuid, p_reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_backs jsonb; v_actor uuid; v_settled int;
  v_pending_claims jsonb;  -- 【F3f】
  v_refp jsonb;  -- ★15 0152（裁定298-10）: 紹介料の支払行（監査痕跡）
  v_pays jsonb;  -- ★便 E 取消の理由: この伝票の入金の行（監査痕跡・入金の有無の見分け）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_void');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_chk.status not in ('open','closed') then raise exception 'not voidable'; end if;
  -- ★便 E 取消の理由（Agoora の決め ア・相談役 12/21 夜の 14）: 入金の無い伝票は理由が空でも取り消せる。入金が 1 件でもある伝票は理由が要る（画面と同じ見分け＝payments の行が 1 件以上）。
  select coalesce(jsonb_agg(to_jsonb(p) order by p.paid_at), '[]'::jsonb) into v_pays
    from public.payments p where p.check_id = p_check_id and p.org_id = v_chk.org_id;
  if jsonb_array_length(v_pays) > 0 and (p_reason is null or length(trim(p_reason)) = 0) then raise exception 'bad reason'; end if;

  -- 回収済み・一部でも給与天引き済み（deducted_amount>0）・一部でも現金回収済み（collected_amount>0）の売掛があれば
  -- void 拒否（宙吊り/幻影防止＝条件3＋partial。★mig0092: collected_amount>0 を追加＝ar_collections 幻影の封鎖）
  select count(*) into v_settled from public.receivables
    where check_id = p_check_id and (status in ('collected','deducted') or deducted_amount > 0 or collected_amount > 0);
  if v_settled > 0 then raise exception 'receivable settled'; end if;

  -- 監査痕跡: 削除する check_cast_backs を before に含める
  select coalesce(jsonb_agg(to_jsonb(b)), '[]'::jsonb) into v_backs
    from public.check_cast_backs b where b.check_id = p_check_id;
  -- 【F3f】監査痕跡: 自動 reject する pending claims も before に含める（cast_backs と同型・per-claim audit は書かない）
  select coalesce(jsonb_agg(to_jsonb(d)), '[]'::jsonb) into v_pending_claims
    from public.drink_claims d where d.check_id = p_check_id and d.status = 'pending';
  v_before := to_jsonb(v_chk) || jsonb_build_object('cast_backs', v_backs)
                              || jsonb_build_object('pending_claims', v_pending_claims);

  -- ★15 0152（裁定298-10）: 支払行を before に含め、unpaid は 'voided'（paid は据え置き＝返金は手動・要裁定(8)）
  select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) into v_refp
    from public.referral_payouts p where p.check_id = p_check_id;
  v_before := v_before || jsonb_build_object('referral_payouts', v_refp);
  v_before := v_before || jsonb_build_object('payments', v_pays, 'payments_n', jsonb_array_length(v_pays), 'payments_sum', (select coalesce(sum((x->>'amount')::int), 0) from jsonb_array_elements(v_pays) x));  -- ★便 E 取消の理由: 入金の有無と額（入金の行は今のまま残す＝返金は手動）
  update public.referral_payouts set status = 'voided'
    where check_id = p_check_id and status = 'unpaid';
  update public.receivables set status = 'voided'
    where check_id = p_check_id and status = 'open';
  delete from public.check_cast_backs where check_id = p_check_id;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  -- 【F3f】void 時 pending claim 自動 reject（宙吊り防止＝receivables 'voided' と同型思想・approved は残置＝
  --        給与除外は collect.ts の void フィルタが単一責任点）
  update public.drink_claims
     set status = 'rejected', decided_by = v_actor, decided_at = now()
   where check_id = p_check_id and status = 'pending';
  -- ★5 0173（裁定392）: 伝票取消＝会計前キープ（pending）を削除
  delete from public.bottle_keeps b
   where b.status = 'pending'
     and b.check_line_id in (select l.id from public.check_lines l where l.check_id = p_check_id);
  update public.checks
     set status = 'void', voided_at = now(), voided_by = v_actor, void_reason = nullif(trim(p_reason), '')
   where id = p_check_id;
  -- ★mig0053（B1 相席・transient）: 追加席の占有を解放（解放経路＝ロック不要・money 非干渉）
  delete from public.check_seats where check_id = p_check_id;
  perform public.audit_log_write('check_void', 'checks:' || p_check_id::text, v_before,
    (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);
end $function$;

-- ACL は CREATE OR REPLACE で変わらない（今のまま：postgres・authenticated・service_role）。念のため同じ形を書き直す。
revoke execute on function public.check_void(uuid, text) from public, anon;
grant execute on function public.check_void(uuid, text) to authenticated;
commit;
