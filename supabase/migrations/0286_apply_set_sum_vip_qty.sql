-- 0286_apply_set_sum_vip_qty（束 E-2 の続き・相談役 12/8 夜の決め＝案 1：反映の返りを明細に合わせる・VIP の行の「人数を直す」・起草＝当てない・合図は相談役）
--   起きた事：0283 の後、人数 2→3 で反映の返りが set_c 15,000（3 名分）・total 24,000、明細はセットの行 10,000（凍結）＋延長 9,000＝19,000（set-people 段54(7)）。返りはレジの「延長 N 回 → セット ¥X ＋ 延長 ¥Y ＝ 合計 ¥Z」（register-board.tsx:3991）に出る。
--   翻訳元（本番の今＝0283〜0285 の後・md5 は pre.sql）：check_time_charge_apply＝0284（912da8dc…）・check_line_set_qty＝0283（f8d48854…）。
--   中身：1 check_time_charge_apply＝返りの set_c を「この伝票の fee_kind='set' の行の line_total の和（全部の会計）」・total＝その和＋延長の額（前と同じ実測）。行を作る・消す所と、ほかの返り（ext_c・blocks・units 等）は 1 字も変えない。
--     2 check_line_set_qty＝対象に人数単位の VIP の行（入店の VIP チャージ＝vip_charge_unit 'person'・VIP 料金（延長）＝vip_ext_snap の unit 'person'）。柵は今のまま。
--   数：関数 551・表 137・ポリシー 158 のまま（作り直し 2 本＝CREATE OR REPLACE・ACL は今のまま・増える名前は無い）。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ 1 check_time_charge_apply（0284 の後の本文の上・返りのセットの額と合計だけ）═══
CREATE OR REPLACE FUNCTION public.check_time_charge_apply(p_check_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_sort int; v_paycnt int;
  v_d int; v_units int; v_blocks int; v_set_c int; v_ext_c int; v_total int;
  v_set_sum int;   -- ★0286（束 E-2 の続き・相談役 12/8 夜の案 1）: 返りのセットの額＝この伝票の fee_kind='set' の行の line_total の和（全部の会計）
  v_set_id uuid; v_ext_id uuid; v_k int;  -- ★mig0097: block ループ用
  v_org uuid;  -- ★0057(2)
  v_eunits int;  -- ★mig0130: ext 実効単位の units
  v_pick jsonb; v_fee_k int;  -- ★0187（便 EXT）: ブロックごとの額
  v_es_on boolean; v_es_seat text; r_es record; v_nom record; v_bstart timestamptz; v_es_id uuid;  -- ★0218（台帳の残 #47）: 自動延長の店の延長指名料
  v_vx_fee int; v_vx_units int; v_vx_from timestamptz; v_vx_id uuid; v_vx_key uuid; v_vx_before jsonb;  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」
  v_xid uuid; v_xpick jsonb; v_xfp smallint; v_xbp smallint; v_xline uuid; v_xvip uuid; v_xprice int; v_xbefore jsonb;   -- ★0279（裁定567・568・525）: 延長の回の記録
  v_rleft int := 0; v_ek int;   -- ★0281（束 E・裁定583）: 「記録だけ」で帰った人数（全部）・ブロックごとの人数
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_time_charge_apply');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0200（裁定473）: 会計できる卓（all／own）
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- 裁定(c): 入金後に合計が動く経路を塞ぐ（check_remove_line と同じ保守側。
  -- check_add_line の非対称は裁定台帳に既知事項として記録済み＝今回は触らない）
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0279（案ウ・9 (c) の読み替え）: 会計 A に入金がある時だけ断る（会計 B〜F の入金＝途中で帰るお客様の分は止めない）
  -- 防御深度: スナップ5値の妥当性（checks 列 CHECK が正・型/列事故の検知用＝E1【決定1】流儀）
  -- ★mig0130: 実効単位2値も防御対象へ(null は time_per へ収束=旧伝票互換)
  if v_chk.set_min < 1 or v_chk.ext_min < 1 or v_chk.set_fee < 0 or v_chk.ext_fee < 0
     or v_chk.time_per not in ('table','person')
     or coalesce(v_chk.set_unit, v_chk.time_per) not in ('table','person')
     or coalesce(v_chk.ext_unit, v_chk.time_per) not in ('table','person') then
    raise exception 'bad time settings';
  end if;

  -- サーバ計算（モック Lp 写し・経過は「完了分」＝floor・浮動小数を金額に持ち込まない）
  -- ★mig0089: 式は改稿前と逐語同一＝金額不変（行の持ち方だけ分離）
  v_d := floor(extract(epoch from (coalesce(v_chk.end_at, now()) - v_chk.started_at)) / 60)::int;   -- ★0284（束 E-2・追記 3・T-9）: 卓の終わりの予定の時刻（checks.end_at）があればそこまで（先の時刻のブロックは「進んでいる」と同じ扱い＝人数に追随しない＝0283）
  if v_d < 0 then v_d := 0; end if; -- 時計逆行の防御（blocks 負値化の芽を摘む）
  -- people CHECK 現物 = (people is null or people > 0) ＝下限あり → coalesce で十分（相談役指示1）
  -- ★mig0130: units 2系統化(set=set_unit・ext=ext_unit・null→time_per=現行同値)
  v_rleft := coalesce((select sum(lv.n) from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'record'), 0)::int;   -- ★0281（束 E・裁定583）（E-Q1・E-Q3）: 「記録だけ」で帰った人のセットは満額残す（人数単位のセットは 今の人数＋帰った人数）
  v_units  := case when coalesce(v_chk.set_unit, v_chk.time_per) = 'person'
                   then coalesce(v_chk.people, 1) + v_rleft else 1 end;
  v_eunits := case when coalesce(v_chk.ext_unit, v_chk.time_per) = 'person'
                   then coalesce(v_chk.people, 1) else 1 end;
  v_blocks := case when v_d <= v_chk.set_min then 0
                   else (v_d - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
  if coalesce(v_chk.time_end, 'extend') <> 'extend' then v_blocks := 0; end if;   -- ★0210（起票140）: 時間で終わり（end）・時間無制限（unlimited）の初回の卓は延長しない（下で自動の延長の行も消える）。店長以上が check_set_time_end で extend に切り替えた後は今と同じ
  v_set_c := v_chk.set_fee * v_units;
  -- ★0283（束 E-2・頼み 2-b）: 途中で帰る方の会計（B〜F）へ写した行（check_lines.leave_src_line_id）の元の行を、この関数が消す形（時計の逆行・時間で終わり・始まりの直しでブロックが減る）は、
  --   外部キー check_lines_leave_src_line_id_fkey（NO ACTION）の英字で断られていた（trial_fk_e2.log）＝消す前に 'leave copied' で断る（画面で日本語）。消す行の決まりは下の 3 つの delete と同じ。
  if exists (select 1 from public.check_lines cp join public.check_lines s on s.id = cp.leave_src_line_id
              where s.check_id = p_check_id and s.block_no is not null and s.block_no > v_blocks
                and ((s.time_auto and s.fee_kind = 'extension') or (not s.time_auto and s.fee_kind in ('vip_charge', 'ext_shimei')))) then
    raise exception 'leave copied';
  end if;
  -- ★mig0097: v_ext_c は式では出せない（凍結ブロックの units は現況と異なり得る）＝
  --   行生成の後に Σline_total で実測確定し、v_total もそこで算出する

  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) into v_before
    from public.check_lines l where l.check_id = p_check_id and l.time_auto;

  -- ★mig0089: legacy 合算1行（fee_kind null）の移行吸収＝apply 自身が delete。
  --   closed 伝票は本 RPC が触れない（not open ガード）＝歴史は不変
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind is null;

  -- ★mig0097: 旧形式の合算 extension 行（block_no null）の移行吸収（0089 の fee_kind null 吸収と
  --   同型）。closed 伝票は本 RPC が触れない＝歴史不変
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no is null;

  -- ★mig0097b: check_open 由来の block_no null な set 行の移行吸収（extension null 吸収と対称）。
  --   3列ユニークは NULL distinct のため null set 行には効かず、放置すると block_no=0 行との
  --   二重化（set 額の過大計上）が起きる＝実バグの封鎖。null しか無い初回 apply でも、
  --   null+0 の二重化が既に起きた伝票でも、この delete→直後の 0 行 upsert で単一行へ収束する。
  --   check_open 側の block_no=0 化（再生産の停止）は 0098（R2-a・check_open 改稿）で実施。
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'set' and block_no is null;

  -- set 行（額>0 のみ実体化・0 なら既存 auto set 行を削除＝総額保存則）
  -- ★mig0097: block_no=0 固定（R2-7 改訂）・conflict 推論は3列。set=全遡及（現況 units）の意味論不変
  if coalesce(v_chk.set_frozen, false) then
    null;   -- ★2 0173（裁定386）: セット終了後に人数が変わった伝票＝セット行は凍結（引き直さない・削除もしない）
  elsif v_set_c > 0 then
    select coalesce(max(sort_order), 0) + 1 into v_sort
      from public.check_lines where check_id = p_check_id;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, block_no, all_in)   -- ★0210: +all_in
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
            case when v_chk.set_price_mode = 'all_in' then '初回料金(' || v_chk.set_min || '分) 税・サ込' else 'セット料金(' || v_chk.set_min || '分)' end, v_chk.set_fee, v_units, v_set_c,   -- ★0210: check_open と同じ名前
            null, v_sort, true, 'set', 0, coalesce(v_chk.set_price_mode, 'base') = 'all_in')
    on conflict (check_id, fee_kind, block_no) where time_auto do update
       set unit_price_snapshot = excluded.unit_price_snapshot,
           qty                 = excluded.qty,
           line_total          = excluded.line_total,
           name_snapshot       = excluded.name_snapshot,
           all_in              = excluded.all_in   -- ★0210
    returning id into v_set_id;
  else
    delete from public.check_lines
     where check_id = p_check_id and time_auto and fee_kind = 'set';
  end if;

  -- extension 行（★mig0097 R2-7/R2-7b: ブロック単位＝終了済みは凍結・進行中のみ現況 units）
  --   時計逆行等で v_blocks を超えた行が残った場合は削除（決定性の維持）
  --   ★mig0130: ext の units は v_eunits(ext_unit 起点)
  delete from public.check_lines
   where check_id = p_check_id and time_auto and fee_kind = 'extension'
     and block_no is not null and block_no > v_blocks;

  if v_blocks = 0 then
    -- ブロックなし＝額>0 のみ実体化原則（0089 の else 分岐と同義）
    -- ★0242（裁定514-4）: 単価 0（ext_fee = 0）は下のループの中へ移した＝終わったブロックの行は残す（前は全部消した）
    delete from public.check_lines
     where check_id = p_check_id and time_auto and fee_kind = 'extension';
  else
    for v_k in 1..v_blocks loop
      -- ★0279（裁定525-9・568-9 イ＝案 1）: 新しい版の伝票で取り消した回（③）は延長の行を入れ直さない（区切りは動かさない＝次の回の始まりは元のまま）
      continue when v_chk.ext_rule_ver = 2 and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');
      -- ★0242（裁定514-4）: 単価 0 の伝票＝新しい行は作らない（額>0 のみ実体化）・進行中のブロックの行は消す・終わったブロックの行は凍結のまま残す
      --   （VIP から下の席へ移し、移動先にパターンが無く店の基本の延長額が 0 の店で、もう出た VIP の延長行を消さない＝④ 返金しない）。前と同じくメニューの時間帯の行は見ない
      if v_chk.ext_fee = 0 then
        if v_d < v_chk.set_min + v_k * v_chk.ext_min then
          if exists (select 1 from public.check_lines cp join public.check_lines s on s.id = cp.leave_src_line_id
                      where s.check_id = p_check_id and s.time_auto and s.fee_kind = 'extension' and s.block_no = v_k) then
            raise exception 'leave copied';   -- ★0283（束 E-2・頼み 2-b）: 単価 0 の伝票の進んでいるブロックの行に写した行がある
          end if;
          delete from public.check_lines
           where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no = v_k;
        end if;
        continue;
      end if;
      -- ★0187（便 EXT・Agoora 確定 10/27（2））: このブロックの開始時刻（入店＋セット＋前のブロック）の時間帯に合う行の額（長さ＝ext_min の行だけ・時間帯つき→選択中のパターン→既定）。
      --   0187 前に開いた伝票（band キーなし）・合う行なし＝従来の ext_fee
      v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min)) b), v_chk.ext_rule_id, v_chk.ext_min);
      v_fee_k := coalesce((v_pick->>'amount')::int, v_chk.ext_fee);
      -- ★0279（裁定525-5・追補 2 の 1 節 2・7）: 新しい版の伝票＝①手で選んだ印があれば時間帯つきの行より選択中のパターン（checks.ext_fee＝check_set_ext_rule が書いた額）
      --   ②回の記録がある回はその単価（凍結＝切替の後も付いた回は動かない。席の移動で進行中の回を直すのは check_move_seat が回の記録も直す＝514-4）
      if v_chk.ext_rule_ver = 2 then
        if coalesce(v_chk.ext_rule_manual, false) then v_fee_k := v_chk.ext_fee; end if;
        select e.unit_price into v_xprice from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'active';
        if found then v_fee_k := v_xprice; end if;
      end if;
      -- ★0281（束 E・裁定583）（E-Q2）: このブロックの人数＝今の人数＋このブロックの始まりより後に「記録だけ」で帰った人数（帰る前に始まったブロックは帰った人も数える・後に始まったブロックは残った人数）
      v_ek := case when coalesce(v_chk.ext_unit, v_chk.time_per) = 'person' then coalesce(v_chk.people, 1) + coalesce((select sum(lv.n) from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'record' and lv.left_at > v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min)), 0)::int else 1 end;
      select coalesce(max(sort_order), 0) + 1 into v_sort
        from public.check_lines where check_id = p_check_id;
      if v_d >= v_chk.set_min + v_k * v_chk.ext_min then
        -- 終了済みブロック＝凍結（既存行 do nothing 不触・無ければ現況 units で初回生成＝R2-7b）
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, block_no)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
                '延長料金(' || v_chk.ext_min || '分) #' || v_k, v_fee_k, v_ek,   -- ★0187: ブロックごとの額・★0281（束 E・裁定583）: ブロックごとの人数
                v_fee_k * v_ek, null, v_sort, true, 'extension', v_k)
        on conflict (check_id, fee_kind, block_no) where time_auto do nothing;
      else
        -- 進行中ブロック（k=v_blocks のみ到達）＝現況 units で upsert
        -- ★0283（束 E-2・12/8 の人数の決め）: 行が無い時だけ今の人数で作る。もう付いた行の人数（qty）は動かさない（卓の −＋ は「この後に付く延長」に効く・行の人数は「人数を直す」＝check_line_set_qty で）
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, block_no)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
                '延長料金(' || v_chk.ext_min || '分) #' || v_k, v_fee_k, v_ek,   -- ★0187: ブロックごとの額・★0281（束 E・裁定583）: ブロックごとの人数
                v_fee_k * v_ek, null, v_sort, true, 'extension', v_k)
        on conflict (check_id, fee_kind, block_no) where time_auto do update
           set unit_price_snapshot = excluded.unit_price_snapshot,
               line_total          = excluded.unit_price_snapshot * check_lines.qty,   -- ★0283: 人数は付いた時のまま
               name_snapshot       = excluded.name_snapshot;
      end if;
    end loop;
    select l.id into v_ext_id from public.check_lines l
     where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension'
     order by l.block_no desc limit 1;
  end if;

  -- ★0218（起票167 の続き・台帳の残 #47・相談役 11/26 の便 L5 の決め 1〜3 ＝ア）: 自動延長の店の延長指名料。
  --   延長のブロック 1 つごとに、そのブロックの始まりの時刻にいた本指名 1 人につき 1 行（額＝手動の店と同じ pricing_resolve_core(ext_shimei)＝伝票の開始の時刻・卓の席種）。
  --   始まりの時刻にいた本指名＝着席（created_at）がその時刻以前・終わり（ended_at）が無いかその時刻より後・その時刻の種類が hon（kind_changed_at より前は prev_kind）。
  --   行は 1 度作ったら変えない（終わったブロックも進んでいるブロックも凍結＝idem_key＝md5('ext_shimei_auto:' 伝票:ブロック:キャスト)・on conflict do nothing）。
  --   time_auto は false（一意の決まり check_lines_one_time_auto＝伝票×種類×ブロックに 2 人目が当たる）＝block_no で自動の行と分かる（手動の延長指名料は block_no が空）。
  --   動くのは time_mode='auto' かつ延長指名 ON かつ額のある店だけ（OFF・額なし・手動の店は読むだけで何も書かない）。時間で終わり・時間無制限の初回の卓は v_blocks=0＝付かない（延長に切り替えた後に数える）。
  select (st.time_mode = 'auto' and st.ext_shimei_enabled) into v_es_on from public.stores st where st.id = v_chk.store_id;
  if coalesce(v_es_on, false) and v_blocks > 0 and coalesce(v_chk.ext_rule_ver, 1) = 1 then   -- ★0279: 0218 の段は前の版の伝票だけ（新しい版は下の段）
    select s.kind into v_es_seat from public.seats s where s.id = v_chk.seat_id;
    select * into r_es from public.pricing_resolve_core(v_chk.store_id, v_chk.started_at, 'ext_shimei', v_es_seat, null);
    if r_es.amount is not null then
      -- 時計の逆行などで v_blocks を超えた自動の行は消す（延長の行と同じ決定性）
      delete from public.check_lines
       where check_id = p_check_id and not time_auto and fee_kind = 'ext_shimei' and block_no is not null and block_no > v_blocks;
      for v_k in 1..v_blocks loop
        v_bstart := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
        for v_nom in select n.cast_id from public.check_nominations n
                      where n.check_id = p_check_id and n.created_at <= v_bstart
                        and (n.ended_at is null or n.ended_at > v_bstart)
                        and (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) = 'hon'
                      order by n.position, n.cast_id
        loop
          v_es_id := null;
          select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, block_no, cast_id, idem_key)
          values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  '延長指名料 #' || v_k, r_es.amount, 1, r_es.amount, null, v_sort, false, 'ext_shimei', v_k, v_nom.cast_id,
                  md5('ext_shimei_auto:' || p_check_id::text || ':' || v_k::text || ':' || v_nom.cast_id::text)::uuid)
          on conflict (idem_key) where idem_key is not null do nothing
          returning id into v_es_id;
          if v_es_id is not null then
            perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_es_id::text, null,
              (select to_jsonb(l) from public.check_lines l where l.id = v_es_id), v_chk.store_id);
          end if;
        end loop;
      end loop;
    end if;
  end if;

  -- ★332（裁定408 追補1・Agoora 2026-11-29）: 自動延長の店の VIP 料金の「延長 1 回あたり」＝延長のブロック 1 つにつき 1 行（延長の行とは別の行・種類は入店の VIP 料金の行と同じ kind 'charge'／fee_kind 'vip_charge'）。
  --   額と単位は伝票の凍結値（checks.vip_ext_snap・null＝足さない）。from があれば（途中で VIP へ移した伝票）、移した時点までに終わったブロックには付けない（裁定427 ②＝移した時点の延長から VIP）。
  --   数え方は延長の行と同じ：終わったブロックの行は凍結（無ければその時の人数で 1 度だけ作る）・進行中のブロックは今の人数に合わせる・v_blocks を超えた行は消す（時計の逆行・時間で終わりへの切替）。
  --   延長の単価が 0 の伝票には新しく付けない（延長の行を作らないのと同じ）。
  --   time_auto は false（一意の決まり check_lines_one_time_auto と check_set_people の人数の追随は、入店の VIP 料金の行＝time_auto の行だけの物）＝行の一意は idem_key（md5('vip_ext_auto:' 伝票:ブロック)・0218 の延長指名料と同じ作り）。
  --   消す・直すのはこの伝票の鍵の行だけ（合流で来たほかの伝票の行には触らない）。
  delete from public.check_lines l
   where l.check_id = p_check_id and not l.time_auto and l.fee_kind = 'vip_charge' and l.block_no is not null and l.block_no > v_blocks
     and l.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || l.block_no::text)::uuid;
  v_vx_fee := (v_chk.vip_ext_snap->>'amount')::int;
  if v_blocks > 0 and coalesce(v_vx_fee, 0) > 0 and v_chk.ext_fee > 0 then
    v_vx_units := case when v_chk.vip_ext_snap->>'unit' = 'person' then coalesce(v_chk.people, 1) else 1 end;
    v_vx_from := nullif(v_chk.vip_ext_snap->>'from', '')::timestamptz;
    for v_k in 1..v_blocks loop
      continue when v_chk.ext_rule_ver = 2 and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');   -- ★0279: 取り消した回には VIP 料金（延長）も付けない
      continue when v_vx_from is not null
                and v_chk.started_at + make_interval(mins => v_chk.set_min + v_k * v_chk.ext_min) <= v_vx_from;
      v_vx_key := md5('vip_ext_auto:' || p_check_id::text || ':' || v_k::text)::uuid;
      v_vx_units := case when v_chk.vip_ext_snap->>'unit' = 'person' then coalesce(v_chk.people, 1) + coalesce((select sum(lv.n) from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'record' and lv.left_at > v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min)), 0)::int else 1 end;   -- ★0281（束 E・裁定583）（E-Q2）: 延長の行と同じ数え方
      v_vx_id := null;
      select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                      name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, block_no, idem_key)
      values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', 'A',
              'VIP 料金（延長） #' || v_k, v_vx_fee, v_vx_units, v_vx_fee * v_vx_units, null, v_sort, false, 'vip_charge', v_k, v_vx_key)
      on conflict (idem_key) where idem_key is not null do nothing
      returning id into v_vx_id;
      if v_vx_id is not null then
        perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_vx_id::text, null,
          (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
      elsif false then   -- ★0283（束 E-2・12/8 の人数の決め）: 進んでいるブロックの VIP 料金（延長）の行も、もう付いた行は今の人数に合わせ直さない（下は前の本文の写し・通らない）
        -- 進行中のブロック＝今の人数に合わせる（人数が変わったときだけ書く・単価は作った時のまま）
        select l.id, to_jsonb(l) into v_vx_id, v_vx_before from public.check_lines l
         where l.idem_key = v_vx_key and l.check_id = p_check_id and l.qty is distinct from v_vx_units;
        if v_vx_id is not null then
          update public.check_lines set qty = v_vx_units, line_total = unit_price_snapshot * v_vx_units where id = v_vx_id;
          perform public.audit_log_write('check_time_charge_apply', 'check_lines:' || v_vx_id::text, v_vx_before,
            (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
        end if;
      end if;
    end loop;
  end if;

  -- ★0279（裁定567・568・525）: 新しい版の伝票（ext_rule_ver=2）の延長の回（自動＝ブロック 1 つ＝回 1 つ・seq＝block_no）と回ごとのキャスト。
  --   v_blocks を超えた回は消す（時計の逆行・時間で終わりへの切替＝延長の行と同じ決定性・その回のキャストの請求の行も一緒に）。取り消した回（③）は消さない・入れ直さない。
  --   回の行の割合とパターンと単価は作る時に 1 度だけ決める（そのブロックの始まりの時刻の時間帯に合う項目＝延長の行と同じ ext_menu_pick・手で選んだ印があれば選択中のパターン・合わなければ選択中のパターンの項目・無ければ 100／100）。
  --   以後は回の記録の単価が正（切替で付いた回は動かない＝裁定525-5）。行の id だけ延長の行に合わせて写す（変わった時だけ書いて監査）。席の移動の直し（514-4）は check_move_seat が回の記録も直す。
  --   延長指名の店（time_mode auto かつ ext_shimei_enabled＝v_es_on）だけ、ブロックの始まりの時刻にいた本指名と場内（その時刻の種類＝0218 の述語の 'hon' を hon と jonai に）に ext_nom_attach。
  if v_chk.ext_rule_ver = 2 then
    delete from public.check_lines l
     where l.id in (select n.line_id from public.check_ext_nominations n join public.check_extensions e on e.id = n.extension_id
                     where e.check_id = p_check_id and e.mode = 'auto' and e.seq > v_blocks and e.status = 'active' and n.line_id is not null);
    delete from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq > v_blocks and e.status = 'active';
    for v_k in 1..v_blocks loop
      continue when exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k and e.status = 'cancelled');
      v_bstart := v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min);
      v_xline := null; v_xvip := null; v_xprice := null; v_xid := null;
      select l.id, l.unit_price_snapshot into v_xline, v_xprice from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension' and l.block_no = v_k;
      select l.id into v_xvip from public.check_lines l where l.check_id = p_check_id and l.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || v_k::text)::uuid;
      select e.id, to_jsonb(e) into v_xid, v_xbefore from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto' and e.seq = v_k;
      if v_xid is null then
        v_xpick := case when coalesce(v_chk.ext_rule_manual, false) then null   -- 手で選んだ印＝選択中のパターンの項目（下）
                        else public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_bstart) b), v_chk.ext_rule_id, v_chk.ext_min) end;
        if v_xpick is null then
          select m.value into v_xpick from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = v_chk.ext_rule_id;
        end if;
        v_xfp := coalesce((v_xpick->>'fee_pct')::smallint, 100);
        v_xbp := coalesce((v_xpick->>'back_pct')::smallint, 100);
        if v_xfp not in (0, 50, 100) or v_xbp not in (0, 50, 100) or (v_xfp = 0 and v_xbp <> 0) then raise exception 'bad time settings'; end if;
        insert into public.check_extensions (org_id, store_id, check_id, mode, seq, started_at, rule_id, ext_min, unit_price, fee_pct, back_pct, line_id, vip_line_id)
        values (v_chk.org_id, v_chk.store_id, p_check_id, 'auto', v_k, v_bstart,
                (select r.id from public.pricing_rules r where r.id = nullif(v_xpick->>'rule_id', '')::uuid),
                v_chk.ext_min, coalesce(v_xprice, 0), v_xfp, v_xbp, v_xline, v_xvip)
        returning id into v_xid;
        perform public.audit_log_write('check_time_charge_apply', 'check_extensions:' || v_xid::text, null,
          (select to_jsonb(e) from public.check_extensions e where e.id = v_xid), v_chk.store_id);
      elsif (v_xbefore->>'line_id') is distinct from v_xline::text or (v_xbefore->>'vip_line_id') is distinct from v_xvip::text then
        update public.check_extensions set line_id = v_xline, vip_line_id = v_xvip where id = v_xid;   -- 単価は回の記録が正（上の延長の行のループが回の記録の単価で行を作る・直す）
        perform public.audit_log_write('check_time_charge_apply', 'check_extensions:' || v_xid::text, v_xbefore,
          (select to_jsonb(e) from public.check_extensions e where e.id = v_xid), v_chk.store_id);
      end if;
      if coalesce(v_es_on, false) then
        for v_nom in select n.cast_id, (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) as k
                       from public.check_nominations n
                      where n.check_id = p_check_id and n.created_at <= v_bstart
                        and (n.ended_at is null or n.ended_at > v_bstart)
                        and (case when n.kind_changed_at is not null and n.kind_changed_at > v_bstart then n.prev_kind else n.nom_kind end) in ('hon', 'jonai')
                      order by n.position, n.cast_id
        loop
          perform public.ext_nom_attach(v_xid, v_nom.cast_id, v_nom.k, v_k);
        end loop;
      end if;
    end loop;
  end if;

  -- ★0284（束 E-2・追記 2）: 先の時刻で「記録して入金」した時に会計 B〜F に先に作った延長の行（idem_key＝md5('leave_future:' 記録の冪等キー ':' ブロック)）と VIP 料金（延長）の行（'leave_future_vip:'）に、
  --   ここで作った会計 A のそのブロックの行の id を写す元の行として結ぶ（0281 の取消・訂正・削除の柵と 0283 の 'leave copied' がそのまま効く）。結ぶのは空の物だけ。
  update public.check_lines b set leave_src_line_id = a.id
    from public.check_leaves lv, public.check_lines a
   where lv.check_id = p_check_id and lv.mode = 'share' and b.check_id = p_check_id and b.leave_src_line_id is null
     and a.check_id = p_check_id and a.time_auto and a.fee_kind = 'extension' and a.block_no is not null
     and b.idem_key = md5('leave_future:' || lv.idem_key::text || ':' || a.block_no::text)::uuid;
  update public.check_lines b set leave_src_line_id = a.id
    from public.check_leaves lv, public.check_lines a
   where lv.check_id = p_check_id and lv.mode = 'share' and b.check_id = p_check_id and b.leave_src_line_id is null
     and a.check_id = p_check_id and not a.time_auto and a.fee_kind = 'vip_charge' and a.block_no is not null
     and a.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || a.block_no::text)::uuid
     and b.idem_key = md5('leave_future_vip:' || lv.idem_key::text || ':' || a.block_no::text)::uuid;

  -- ★mig0097: ext は行実測で確定（凍結行の units 混在を正しく合算）
  select coalesce(sum(l.line_total), 0)::int into v_ext_c from public.check_lines l
   where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  -- ★0286（束 E-2 の続き・案 1）: 返りのセットの額と合計を明細に合わせる＝セットの行（会計 A の自動の行・合流セットの行・途中でお帰りの方の会計へ写した行・凍結の有無を問わない）の line_total の和を、
  --   延長の額と同じく行を作った後に実測で決める。v_set_c（今の人数×セット単価）は行を作る所だけに使う（返りには出さない）。凍結していない・写した行の無い伝票は前の値と同じ。
  select coalesce(sum(l.line_total), 0)::int into v_set_sum from public.check_lines l
   where l.check_id = p_check_id and l.fee_kind = 'set';
  v_total := v_set_sum + v_ext_c;

    perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_time_charge_apply', 'checks:' || p_check_id::text,
    v_before,
    (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
       from public.check_lines l where l.check_id = p_check_id and l.time_auto),
    v_chk.store_id);

  return jsonb_build_object('elapsed_min', v_d, 'units', v_units, 'blocks', v_blocks,
                            'set_c', v_set_sum, 'ext_c', v_ext_c, 'total', v_total,   -- ★0286: セットの額は行の和（鍵の名前と形は前のまま）
                           
                            'set_line_id', v_set_id, 'ext_line_id', v_ext_id,
                            'ext_units', v_eunits);  -- ★mig0130: 追加キー('units' は set 側で据え置き)
end $function$;

-- ═══ 2 check_line_set_qty（0283 の後の本文の上・人数単位の VIP の行を対象に）═══
CREATE OR REPLACE FUNCTION public.check_line_set_qty(p_line_id uuid, p_qty integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0286: 対象に人数単位の VIP の行（入店の VIP チャージ・VIP 料金（延長））を足した。
-- ★0283（束 E-2・12/8 の人数の決め）: セットの行と延長の行の「人数を直す」＝その行だけ（ほかの行と伝票の人数は動かさない）。
--   対象：fee_kind が set（セット・合流セット）か extension（延長）の行で、伝票の単位が人数単位（セット＝set_unit・延長＝ext_unit）の物。ほかは 'bad line'。
--   断り：行の会計に入金がある＝'group paid'（会計ごと・0281 と同じ）／open でない＝'not open'／1〜50 名の外＝'bad qty'。
--   自動の行（time_auto）：セットの行は伝票のセットを凍結（set_frozen＝反映が引き直さない）・延長の行は反映がもう付いた行の人数を動かさない（0283 の反映）＝直した人数が残る。監査に前後。
declare
  v_line record; v_chk record; v_org uuid; v_before jsonb; v_unit text;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_line_set_qty');
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3)型: kiosk 腕
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) then raise exception 'group paid'; end if;
  v_unit := case when v_line.fee_kind = 'set' then coalesce(v_chk.set_unit, v_chk.time_per)
                 when v_line.fee_kind = 'extension' then coalesce(v_chk.ext_unit, v_chk.time_per)
                 -- ★0286（束 E-2 の続き）: 人数単位の VIP の行も（入店の VIP チャージ＝自動の行・vip_charge_unit／VIP 料金（延長）＝手の行・vip_ext_snap の unit）。
                 --   反映はどちらの行の人数も戻さない（入店の VIP チャージは反映が触らない＝裁定7・VIP 料金（延長）はもう付いた行を動かさない＝0283）＝試走で確かめた。
                 when v_line.fee_kind = 'vip_charge' and coalesce(v_line.time_auto, false) then v_chk.vip_charge_unit
                 when v_line.fee_kind = 'vip_charge' then v_chk.vip_ext_snap->>'unit' end;
  if v_unit is distinct from 'person' then raise exception 'bad line'; end if;
  if p_qty is null or p_qty < 1 or p_qty > 50 then raise exception 'bad qty'; end if;
  if p_qty = v_line.qty then return jsonb_build_object('line_id', p_line_id, 'qty', p_qty, 'changed', false); end if;
  v_before := to_jsonb(v_line);
  update public.check_lines set qty = p_qty, line_total = unit_price_snapshot * p_qty where id = p_line_id;
  if v_line.fee_kind = 'set' and coalesce(v_line.time_auto, false) then
    update public.checks set set_frozen = true where id = v_chk.id;
  end if;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_line_set_qty', 'check_lines:' || p_line_id::text, v_before,
    (select to_jsonb(l) from public.check_lines l where l.id = p_line_id), v_chk.store_id);
  return jsonb_build_object('line_id', p_line_id, 'qty', p_qty, 'qty_before', v_line.qty, 'changed', true);
end
$function$;

commit;
