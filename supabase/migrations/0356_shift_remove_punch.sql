-- 0356_shift_remove_punch（確定の行は、出勤の打刻がある日は外さない・相談役 12/18 15:22 の 1・開発の CC・下書き＝★当てない・相談役が読んでから合図）
-- 翻訳元：supabase/migrations/0321_cast_pay_period_lock.sql の (5) shift_remove（本番の本文 md5 5f5e5715d5b3db0fe5b0ba8f07f1d4db・長さ 1720＝0321 と同じ事を 12/18 15:3x に読んで確かめた）。
--   変えたのは ★0356 の 1 か所だけ（'has attendance' の柵の後に 'has punch' の柵を足した）。ほかの行は 0321 の写しで 1 字も変えない。
--   断る字：'has punch'。画面の字（確定シフトの［削除］と V の窓）：「出勤の打刻があるので外せません。終わりの時刻は直せます。」
--   柵は確定の行だけ（今の 'has attendance' と同じ）＝下書き・確認待ちの行は今のまま外せる。打刻しない店（punch_mode＝store）は打刻が無いので今のまま。
--   断る順：forbidden → billing locked → bad id → forbidden（役）→ cast pay（給与の締め）→ has attendance → ★has punch。
--   create or replace＝ACL はそのまま（authenticated・service_role・postgres＝前と同じ・anon と public なし）。監査は今のまま（本体の後の audit_log_write）。
--   前：関数 586・表 145・ポリシー 163（12/18 15:3x の本番の読み）。後：同じ（作り替えだけ）。
--   検証クエリ：検証_0356_shift_remove_punch_台本.sql（読むだけ・先頭は貼り先証明）・検証_0356_shift_remove_punch_役.sql（begin … rollback）。当てた後は prosrc を目で見る（"Success" だけを信用しない）。
begin;
set local lock_timeout = '10s';

do $$
declare v_f int; v_t int; v_p int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 586 or v_t <> 145 or v_p <> 163 then raise exception '0356: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  -- 翻訳元の照らし：本番の shift_remove が 1 本で、本体の md5 が 0321 と同じか
  if (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'shift_remove') <> 1
     or not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'shift_remove' and md5(replace(p.prosrc, chr(13), '')) = '5f5e5715d5b3db0fe5b0ba8f07f1d4db') then
    raise exception '0356: 本番の shift_remove が 0321 と違う';
  end if;
end $$;

-- ═══ shift_remove（翻訳元 0321_cast_pay_period_lock.sql の (5)・本体は写し・★0356 の行だけ足した） ═══
CREATE OR REPLACE FUNCTION public.shift_remove(p_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pay_lock text;   -- ★0321（(A)）: 'paid'／'finalized'／null
  v_s record; v_before jsonb;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_id is null then raise exception 'bad id'; end if;
  select * into v_s from public.shifts where id = p_id;
  if v_s.id is null or v_s.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or ((public.auth_role() = 'manager' or (public.auth_role() = 'staff' and public.auth_staff_can_shift())) and v_s.store_id = public.auth_store_id())  /* ★0183（裁定429）: シフト ON のスタッフは店長と同じ */) then
    raise exception 'forbidden';
  end if;
  -- ★0321（案 2・Agoora 12/15）: 給与を確定した月（期の窓）は直さない＝確定を解除してから
  v_pay_lock := public.cast_pay_lock_of(v_s.store_id, v_s.date); if v_pay_lock is not null then raise exception 'cast pay %', v_pay_lock; end if;
  if v_s.status = 'confirmed'
     and exists (select 1 from public.attendance a where a.cast_id = v_s.cast_id and a.date = v_s.date) then
    raise exception 'has attendance';
  end if;
  -- ★0356（相談役 12/18 15:22 の 1）: 確定の行は、その日（営業日）に出勤の打刻（in）があれば外さない＝外すとその日が「シフト無し出勤」に変わり給与の数えが変わるため。終わりの時刻は shift_set で直せる（shift_set は変えない）。
  --   営業日は打刻の時刻から biz_date_of（店の締め）で出す＝画面と給与の数え（collect.ts の bizDateOf）と同じ。前後 1 日の窓で cast_id・punched_at の索引を使う。
  if v_s.status = 'confirmed'
     and exists (select 1 from public.punches p
                  where p.cast_id = v_s.cast_id and p.type = 'in'
                    and p.punched_at >= (v_s.date - 1)::timestamp at time zone 'Asia/Tokyo'
                    and p.punched_at <  (v_s.date + 2)::timestamp at time zone 'Asia/Tokyo'
                    and public.biz_date_of(v_s.store_id, p.punched_at) = v_s.date) then
    raise exception 'has punch';
  end if;
  select to_jsonb(s) into v_before from public.shifts s where s.id = p_id;
  -- wish 復元は delete の前（shift_auto_clear と同型）
  update public.shift_wishes w
     set status = 'pending', decided_by = null, decided_at = null
   where w.id = v_s.wish_id and v_s.wish_id is not null and w.org_id = public.auth_org_id();
  delete from public.shifts where id = p_id and org_id = public.auth_org_id();
  perform public.audit_log_write('shift_remove', 'shifts:' || p_id::text, v_before, null, v_s.store_id);
  return p_id;
end
$function$;

commit;
