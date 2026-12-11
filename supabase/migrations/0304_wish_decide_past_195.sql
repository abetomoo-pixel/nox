-- 0304_wish_decide_past_195（番号＝台帳 6478 の予約（相談役 12/9・0304＝R195）・元の仮名 03wp・【重大】195 の DB 側・12/9 起草・当てない＝合図は相談役）
--   元の紙：docs/tmp/plan_1203/S2/r195_db_1209.md（sha256 d31528d4…）。相談役の答え（12/9）：1 柵は甲／2 まとめて追加の画面の直しは下書きの CC／3 新しい小さい束／4 過ぎた日に採用済みの行は直さず件数を残す。
--   中身：shift_wish_decide の採用（p_accept true）だけ、v_wish.date < biz_date_of(v_wish.store_id, now()) なら 'past wish' で断る。見送り（p_accept false）は今のまま。役の例外なし。
--     断りの順（後）：forbidden（org なし）→ billing locked → bad accept → forbidden（org 外）→ forbidden（役）→ already decided → off wish → past wish → closed day → duplicate。
--   翻訳元：supabase/migrations/0183_shift_staff_reservation_guest_norm_intent.sql:284-332（後の mig に定義なし）＝本番の今の本文。
--     12/10 に頭 297a2595 で確かめ直した：shift_wish_decide を定義する mig は 0009／0033／0088／0103／0160／0183 のまま（0290〜0296 に定義なし・0296 が作り直したのは shift_set と shift_bulk_set_daily だけ）。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝dd0c7ea7d78da528b768c48c9e539d4b（0183 の本文と docs/tmp/live_1129/fn/shift_wish_decide.sql の控えが同じ値）。
--     当てた後の md5＝469ec3d23cbcf921675bb76127e96f22。本文に足したのは 0183:303（off wish）の次の 5 行だけ（印 '★食い違い 195'・番号を印に入れない＝番号が決まっても md5 は変わらない）。
--   変えない物：署名 (p_wish_id uuid, p_accept boolean)・戻り uuid・SECURITY DEFINER・search_path public・ACL（0160:679-680＝anon なし・authenticated と service_role に実行）・
--     監査（断った時は raise＝書かない）・数（関数・表・ポリシー）。biz_date_of は authenticated から revoke 済み（0132:101）だが definer の中から呼ぶ＝submit（0277:73）と同じ。
--   事前確認＝同じ置き場の pre_0304.sql（土台の md5 が違えば NG の行）・検証クエリ＝ver_0304.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）。
--   適用後は ver の md5 の行で本文を確かめる（"Success" の表示だけを信用しない）。
begin;
set local lock_timeout = '10s';
select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明

-- ═══ shift_wish_decide（0183:284-332 の本文の上・足したのは '★食い違い 195' の 5 行）═══
CREATE OR REPLACE FUNCTION public.shift_wish_decide(p_wish_id uuid, p_accept boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_wish record; v_actor uuid; v_shift uuid;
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
  -- ★0103 SD-9: accept は同日既存 shift があれば拒否（wish は pending のまま）
  if p_accept and exists (select 1 from public.shifts s
                           where s.cast_id = v_wish.cast_id and s.date = v_wish.date) then
    raise exception 'duplicate';
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  update public.shift_wishes
     set status = case when p_accept then 'accepted' else 'rejected' end,
         decided_by = v_actor, decided_at = now()
   where id = p_wish_id;
  -- 【0008 決定2】accept はシフト案（planned）へ自動取り込み。二重生成は部分ユニークで物理防止。
  if p_accept then
    insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, wish_id, created_by)
    values (v_wish.org_id, v_wish.store_id, v_wish.cast_id, v_wish.date, v_wish.start_hm, v_wish.end_hm,
            'planned', p_wish_id, v_actor)
    returning id into v_shift;
  end if;
  perform public.audit_log_write('shift_wish_decide', 'shift_wishes:' || p_wish_id::text,
    to_jsonb(v_wish),
    jsonb_build_object(
      'wish', (select to_jsonb(w) from public.shift_wishes w where w.id = p_wish_id),
      'generated_shift_id', v_shift),
    v_wish.store_id);
  return v_shift; -- reject 時は null
end $function$;

commit;
