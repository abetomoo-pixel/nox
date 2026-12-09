-- 0289_overstay_seam_q（Q＝居続けの分の継ぎ目・相談役 12/9「Q は載せる」・prepay_table_v2_1209.md の 2 節 (b)・起草＝当てない・合図は相談役・★番号は仮＝台帳に予約を書いてから取る）
--   穴：反映 check_time_charge_apply（0287）は経過を「完了分」floor((end_at − 入店)/60 秒) で数える＝ブロック k が付くのは end_at ≧ 始まり＋60 秒の時。
--     居続けの分 check_overstay_add（0285）は「始まりが [end_at, p_until) のブロック」を足す。入店に秒があり end_at は分ちょうど（画面 leaveTimeOf）なので、
--     始まりが end_at の 1 分前の内（end_at − 60 秒 < 始まり < end_at）のブロックがどちらにも付かない（例：入店 21:33:40・先払い 23:04 → 延長 #2＝23:03:40〜が抜ける）。
--   中身：check_overstay_add だけを作り直す（変えるのは 3 か所＝本文の頭の注 1 行・変数 1 行・ブロックを選ぶループの頭）。卓の全員（p_leave_id null）の自動の店は、反映と同じ数え方で
--     blocks(先払いの所) の次から blocks(p_until) までを足す。途中で帰る方（p_leave_id あり）・「記録だけ」の記録・手動の店・額の選び方・VIP 料金（延長）・人数・冪等・柵・監査・返りの形は 1 字も変えない。
--     入店が分ちょうど（秒 0）の伝票は前と同じ結果（表 Q/v1_1209/table_q_1209.md の s＝0 の行）。p_until が「あるブロックの始まりの次の分」の時は、そのブロックを次の答えへ回す（前は先に足した＝反映と違った）。
--   翻訳元：supabase/migrations/0285_overstay_583.sql の check_overstay_add（10〜119 行の定義＋121〜122 行の revoke／grant・本番の今と md5 が同じ adfb22b532df35e2b23ff6ade8dc4305＝E2/v1_1208/m0285/ver.sql の期待）。
--     0286〜0288 は check_overstay_add に触っていない。生成器 Q/v1_1209/gen_q.mjs（変えた字を戻すと 0285 と同じ事を assert）。
--   数：関数 551・表 137・ポリシー 158 のまま（作り直し 1 本・名前も引数も同じ・ACL は revoke／grant を同じ形で書き直す＝今と同じ文字列 {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}）。旗は要らない（画面の字は変わらない）。
--   検証クエリ＝同じ置き場の ver_q.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）・事前確認＝pre_q.sql。どちらも取引の文を入れていない。
begin;
set local lock_timeout = '10s';

-- ═══ check_overstay_add（0285 の後・継ぎ目）═══
create or replace function public.check_overstay_add(p_check_id uuid, p_leave_id uuid, p_until timestamptz, p_n integer, p_idem_key uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
-- ★0285（束 E-2・追記 2・3・594-c T-6＝案 X・T-9・T-10）: 先払いの時刻を過ぎても居た分の延長を、先に払った同じ会計に足す（「請求 − 入金」が追加でもらう額）。
--   p_leave_id あり＝「記録して入金」の記録（mode share）：会計＝その記録の会計・人数 p_n ≦ その記録の人数・paid_until から p_until までのブロック。
--     「記録だけ」（mode record）の記録：帰る時刻（left_at）を p_until へ動かして反映（会計 A に入金があれば 'has payments'）＝行は反映が今の数え方で作る。
--   p_leave_id null＝卓の全員（checks.end_at）：会計 A に入金がある時だけ（入金の前は check_set_end_at で動かす＝'use end_at'）・人数 p_n＝足す時の今の人数（T-10）・end_at から p_until まで。
--   ブロック k の始まり（入店＋セット＋(k−1)×延長）が [先払いの所, p_until) の物を 1 行ずつ（額は反映と同じ選び方＝伝票の凍結値・人数単位でない延長は 1）。VIP 料金（延長）の伝票はその行も。
--     ★Q（継ぎ目・12/9）: 卓の全員（p_leave_id null）の自動の店は、上の「始まりが [先払いの所, p_until)」でなく反映と同じ数え方（下の ★Q の塊）。
--   入金の柵は置かない（check_add_line と同じ＝先に払った会計にも足す）。冪等（行の idem_key＝md5('overstay:' 冪等キー ':' ブロック)・同じキーの再送は前の戻り）。監査。
declare
  v_chk record; v_org uuid; v_lv record; v_group text; v_from timestamptz; v_k int; v_bs timestamptz; v_fee int; v_pick jsonb; v_units int;
  v_sort int; v_added jsonb := '[]'::jsonb; v_sum int := 0; v_vx int; v_vx_from timestamptz; v_res jsonb; v_mode text; v_src uuid;
  v_d0 int; v_d1 int; v_k0 int; v_k1 int;   -- ★Q（継ぎ目・12/9）: 卓の全員の自動の店で、反映と同じ数え方の「先払いの所まで」と「p_until まで」の延長の回数
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_overstay_add');
  select * into v_chk from public.checks where id = p_check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  if p_idem_key is null then raise exception 'bad idem key'; end if;
  select a.after_json into v_res from public.audit_logs a where a.org_id = v_org and a.action = 'check_overstay_add' and a.target = 'checks:' || p_check_id::text and a.after_json->>'idem_key' = p_idem_key::text limit 1;
  if v_res is not null then return v_res->'result'; end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if p_leave_id is not null then
    select * into v_lv from public.check_leaves lv where lv.id = p_leave_id and lv.check_id = p_check_id for update;
    if v_lv.id is null then raise exception 'not found'; end if;
    if p_until is null or p_until <= v_lv.paid_until or p_until > v_chk.started_at + interval '24 hours' then raise exception 'bad until'; end if;
    if v_lv.mode = 'record' then
      if public.check_group_paid(p_check_id, 'A') then raise exception 'has payments'; end if;
      update public.check_leaves set left_at = p_until, paid_until = p_until, settled_at = null where id = v_lv.id;
      if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
      perform public.check_recalc(p_check_id);
      v_res := jsonb_build_object('leave_id', v_lv.id, 'mode', 'record', 'until', p_until, 'group', 'A', 'due', public.check_group_due(p_check_id, 'A'),
                                  'paid', (select coalesce(sum(p.amount), 0)::int from public.payments p where p.check_id = p_check_id and p.pay_group = 'A'));
      perform public.audit_log_write('check_overstay_add', 'checks:' || p_check_id::text, jsonb_build_object('left_at', v_lv.left_at), jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
      return v_res;
    end if;
    if p_n is null or p_n < 1 or p_n > v_lv.n then raise exception 'bad people'; end if;
    v_group := v_lv.pay_group; v_from := v_lv.paid_until;
  else
    if v_chk.end_at is null then raise exception 'no end_at'; end if;
    if not public.check_group_paid(p_check_id, 'A') then raise exception 'use end_at'; end if;
    if p_until is null or p_until <= v_chk.end_at or p_until > v_chk.started_at + interval '24 hours' then raise exception 'bad until'; end if;
    if p_n is null or p_n < 1 or p_n > 50 then raise exception 'bad people'; end if;
    v_group := 'A'; v_from := v_chk.end_at;
  end if;
  if coalesce(v_chk.time_end, 'extend') <> 'extend' then raise exception 'no extension'; end if;
  v_units := case when coalesce(v_chk.ext_unit, v_chk.time_per) = 'person' then p_n else 1 end;
  v_vx := (v_chk.vip_ext_snap->>'amount')::int; v_vx_from := nullif(v_chk.vip_ext_snap->>'from', '')::timestamptz;
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = p_check_id;
  -- ★Q（継ぎ目・12/9・prepay_table_v2_1209 の 2 節 (b)）: 卓の全員（p_leave_id null）の自動の店は、反映（check_time_charge_apply）と同じ「完了分」の数え方でブロックを選ぶ。
  --   blocks(t)＝v_d（floor((t − 入店)/60 秒) 分）がセット以下なら 0・ほかは (v_d − セット + 延長 − 1) / 延長。足すのは blocks(先払いの所) の次から blocks(p_until) まで。
  --   前は「始まりが [先払いの所, p_until)」＝入店に秒があると、始まりが先払いの所の 1 分前の内のブロックが反映（floor）にも居続けにも付かなかった（入店 21:33:40・先払い 23:04 の #2）。
  --   続けて答えた時も、前の答えが足した所（blocks(前の p_until)）の次からなので二重にならない。途中で帰る方（p_leave_id あり）と手動の店は今のまま（帰る方は check_leave_share が「始まり < 帰る時刻」で先に取った所の続き）。
  if p_leave_id is null and v_mode = 'auto' then
    v_d0 := greatest(0, floor(extract(epoch from (v_from - v_chk.started_at)) / 60)::int);
    v_d1 := greatest(0, floor(extract(epoch from (p_until - v_chk.started_at)) / 60)::int);
    v_k0 := case when v_d0 <= v_chk.set_min then 0 else (v_d0 - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
    v_k1 := case when v_d1 <= v_chk.set_min then 0 else (v_d1 - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
  end if;
  for v_k in 1..200 loop
    v_bs := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
    if v_k1 is not null then
      exit when v_k > v_k1;
      continue when v_k <= v_k0;
    else
      exit when v_bs >= p_until;
      continue when v_bs < v_from;
    end if;
    v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_bs) b), v_chk.ext_rule_id, v_chk.ext_min);
    v_fee := coalesce((v_pick->>'amount')::int, v_chk.ext_fee);
    if v_chk.ext_rule_ver = 2 and coalesce(v_chk.ext_rule_manual, false) then v_fee := v_chk.ext_fee; end if;
    if v_mode <> 'auto' then v_fee := v_chk.ext_fee; end if;
    continue when v_fee <= 0;
    v_src := null;
    if v_group <> 'A' then
      select l.id into v_src from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension' and l.block_no = v_k;   -- 会計 A のそのブロックの行（あれば写す元の行として結ぶ）
    end if;
    v_sort := v_sort + 1;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, idem_key, leave_src_line_id)
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', v_group, '延長料金(' || v_chk.ext_min || '分) #' || v_k || '（追加の分 ' || p_n || '名）', v_fee, v_units, v_fee * v_units,
            null, v_sort, false, 'extension', md5('overstay:' || p_idem_key::text || ':' || v_k::text)::uuid, v_src);
    v_added := v_added || jsonb_build_object('block', v_k, 'fee_kind', 'extension', 'qty', v_units, 'total', v_fee * v_units); v_sum := v_sum + v_fee * v_units;
    if v_mode = 'auto' and coalesce(v_vx, 0) > 0 and (v_vx_from is null or v_bs + make_interval(mins => v_chk.ext_min) > v_vx_from) then
      v_sort := v_sort + 1;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, idem_key)
      values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', v_group, 'VIP 料金（延長） #' || v_k || '（追加の分 ' || p_n || '名）', v_vx,
              case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end, v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end,
              null, v_sort, false, 'vip_charge', md5('overstay_vip:' || p_idem_key::text || ':' || v_k::text)::uuid);
      v_added := v_added || jsonb_build_object('block', v_k, 'fee_kind', 'vip_charge', 'total', v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end);
      v_sum := v_sum + v_vx * case when v_chk.vip_ext_snap->>'unit' = 'person' then p_n else 1 end;
    end if;
  end loop;
  if p_leave_id is not null then
    update public.check_leaves set paid_until = p_until, settled_at = case when p_until <= now() then now() end where id = p_leave_id;   -- 今までの分を足した＝その時刻で帰った答えも兼ねる・先の時刻までなら先払い（時刻を過ぎたらまた答える）
  else
    update public.checks set end_at = p_until, end_settled_at = case when p_until <= now() then now() end where id = p_check_id;
  end if;
  perform public.check_recalc(p_check_id);
  v_res := jsonb_build_object('leave_id', p_leave_id, 'group', v_group, 'from', v_from, 'until', p_until, 'n', p_n, 'added_lines', v_added, 'added_subtotal', v_sum,
                              'due', public.check_group_due(p_check_id, v_group),
                              'paid', (select coalesce(sum(p.amount), 0)::int from public.payments p where p.check_id = p_check_id and p.pay_group = v_group));
  v_res := v_res || jsonb_build_object('rest', (v_res->>'due')::int - (v_res->>'paid')::int);
  perform public.audit_log_write('check_overstay_add', 'checks:' || p_check_id::text,
    jsonb_build_object('from', v_from), jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;

revoke execute on function public.check_overstay_add(uuid, uuid, timestamptz, integer, uuid) from public, anon;
grant execute on function public.check_overstay_add(uuid, uuid, timestamptz, integer, uuid) to authenticated;

commit;
