-- 0281_leave_early_583（束 E・途中で帰るお客様＝裁定583 の E-Q1〜E-Q6・起草＝当てない・合図は相談役）
--   決め：docs/NOX_裁定台帳.md の裁定583（E-Q1 専用の記録 check_leaves・E-Q2 帰った時刻より後の延長を残った人数で数え直す（残った人の会計に入金がある時は断る）・E-Q3 セットは満額・
--     E-Q4 目安は画面・E-Q5 (B) 消す行の会計に入金がある時だけ断る・E-Q6 入金のある会計への承認の値引きは断る）。追記 1〜3 は入れていない（先の時刻の帰る・セットの始まりを動かす・全員で終わり）。
--   翻訳元（本番の今と md5 が同じ本文）：check_set_people・check_line_set_group＝0231（0dc33032…・c76e09ea…）・approval_direct＝0190（7f319b6c…）・approval_decide＝0088（8d43ea78…）／
--     0279 の後の check_time_charge_apply（m0279/new・b5e0872c…）・0280 の後の check_remove_line（m0280/new・5fe50900…）。
--   中身：1 表 check_leaves（標準型・ポリシー 2＝一般と端末）／2 check_time_charge_apply（記録だけで帰った人の分＝セットと帰る前に始まった延長と VIP 料金（延長））／
--     3 check_set_people（入金の柵を会計 A・打ち間違いの直しでも帰った人のセットと VIP チャージを残す）／4 check_line_set_group（'group paid'・block_no の行も 'time line'）／
--     5 check_remove_line（E-Q5）／6 approval_direct・approval_decide（E-Q6 'group paid'）／7 check_leave_share（新・5 引数＝帰る時刻つき・★594-a 写した延長の行に回の id）／8 check_leave_record（新）／
--     ★版 4（裁定594-a）：1b 列 check_lines.leave_src_line_id（写す元の行・＋索引・★版 5＝裁定596 で leave_ext_id を置き換え）／5 check_remove_line（★版 5：元の行から写した行の会計に入金があれば 'group paid'・無ければ一緒に消す）／9 check_ext_cancel（写した行の会計に入金があれば 'group paid'・無ければ一緒に消す）／10 check_ext_correct（同じ柵・無ければ写した行も同じ単価に）。0280 の後の本文の上で作り直す。
--   数：0280 の後＝関数 543・表 136・ポリシー 156 → 関数 545（+2＝取消と訂正は作り直し）・表 137（+1）・ポリシー 158（+2）・列 +1（check_lines.leave_src_line_id）。前提：0279 の check_group_paid（内部）・0278 の check_extensions。
--   書く RPC は全部 監査（audit_log_write）。新しい 2 本は二重防御（null の柵・revoke public, anon・grant authenticated）。お金は整数（qty×単価）。
--   検証クエリ＝同じ置き場の ver.sql（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）・事前確認＝pre.sql。
begin;
set local lock_timeout = '10s';

-- ═══ 1 表 check_leaves（途中で帰るお客様の記録＝E-Q1・CLAUDE.md の標準型：表→索引→RLS→SELECT ポリシー→revoke all→grant select） ═══
create table public.check_leaves (
  id                    uuid primary key default gen_random_uuid(),
  org_id                uuid not null references public.orgs(id),
  store_id              uuid not null references public.stores(id),
  check_id              uuid not null references public.checks(id) on delete cascade,
  mode                  text not null constraint check_leaves_mode_check check (mode in ('record', 'share')),   -- record＝記録だけ／share＝記録して入金（会計 B〜F へ写した）
  n                     integer not null constraint check_leaves_n_check check (n >= 1),                         -- 帰った人数
  left_at               timestamptz not null,                                                                    -- 帰った時刻（窓で直せる・初めの値は今）
  pay_group             text,                                                                                    -- share の時の会計（B〜F）
  people_before         integer not null,
  people_after          integer not null,
  idem_key              uuid not null constraint check_leaves_idem_key_key unique,
  result                jsonb not null default '{}'::jsonb,                                                      -- 関数の戻り（冪等の再送で同じ戻り）
  created_by            uuid,                                                                                    -- users.id（店の端末の腕は操作者）・参照の制約は付けない（監査と同じ）
  created_by_membership uuid,
  created_at            timestamptz not null default now(),
  constraint check_leaves_group_check check ((mode = 'share') = (pay_group is not null) and (pay_group is null or pay_group ~ '^[B-F]$')),
  constraint check_leaves_people_check check (people_after = people_before - n and people_after >= 1)
);
create index check_leaves_check_idx on public.check_leaves (check_id, left_at);
create index check_leaves_org_idx on public.check_leaves (org_id);
create index check_leaves_store_idx on public.check_leaves (store_id, left_at);
comment on table public.check_leaves is '途中で帰るお客様の記録（裁定583 E-Q1・mig 0281）。record＝記録だけ（伝票は分けない）／share＝記録して入金（会計 B〜F へ写した）。帰った人のセットと帰る前に始まった延長は残す（check_time_charge_apply が record を数える）';
alter table public.check_leaves enable row level security;
create policy check_leaves_select on public.check_leaves for select to authenticated
  using (((org_id = (select public.auth_org_id())) AND (((select public.auth_role()) = 'owner'::text) OR (store_id = (select public.auth_store_id()))) AND (((select public.auth_role()) = ANY (ARRAY['owner'::text, 'manager'::text])) OR (((select public.auth_role()) = 'staff'::text) AND (select public.auth_staff_can_register())) OR (((select public.auth_role()) = 'cast'::text) AND (select public.auth_cast_register_active()) AND auth_cast_check_allowed(check_id)))));
create policy check_leaves_select_kiosk on public.check_leaves for select to authenticated
  using (((store_id = (select public.auth_kiosk_register_store_id())) AND ((select public.auth_kiosk_operator()) IS NOT NULL)));
revoke all on table public.check_leaves from public, anon, authenticated;
grant select on table public.check_leaves to authenticated;

-- ═══ 1b ★0281（裁定594-a・596）: 写した行に写す元の行の id（check_lines.leave_src_line_id）＝途中で帰った方の会計（B〜F）へ check_leave_share が写した行（セット・入店の VIP チャージ・延長・VIP 料金（延長））だけが持つ・前の版の伝票も ═══
--   参照は check_lines(id)・on delete は既定（NO ACTION）＝元の行だけを消して写した行が残る消し方は DB が断る（check_remove_line と check_ext_cancel は同じ文で一緒に消す）。
alter table public.check_lines add column leave_src_line_id uuid constraint check_lines_leave_src_line_id_fkey references public.check_lines(id);
comment on column public.check_lines.leave_src_line_id is '途中で帰った方の会計（B〜F）へ写した行の元の行（check_lines.id・裁定594-a・596・mig 0281）。元の行の削除・延長の取消と訂正は、写した行の会計に入金があれば断り、無ければ写した行も一緒に扱う。';
create index check_lines_leave_src_idx on public.check_lines (leave_src_line_id) where leave_src_line_id is not null;

-- ═══ 2 check_time_charge_apply（0279 の後の本文の上・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_time_charge_apply(p_check_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_before jsonb; v_sort int; v_paycnt int;
  v_d int; v_units int; v_blocks int; v_set_c int; v_ext_c int; v_total int;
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
  v_d := floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int;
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
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                        name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, block_no)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', 'A',
                '延長料金(' || v_chk.ext_min || '分) #' || v_k, v_fee_k, v_ek,   -- ★0187: ブロックごとの額・★0281（束 E・裁定583）: ブロックごとの人数
                v_fee_k * v_ek, null, v_sort, true, 'extension', v_k)
        on conflict (check_id, fee_kind, block_no) where time_auto do update
           set unit_price_snapshot = excluded.unit_price_snapshot,
               qty                 = excluded.qty,
               line_total          = excluded.line_total,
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
      elsif v_d < v_chk.set_min + v_k * v_chk.ext_min then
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

  -- ★mig0097: ext は行実測で確定（凍結行の units 混在を正しく合算）
  select coalesce(sum(l.line_total), 0)::int into v_ext_c from public.check_lines l
   where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  v_total := v_set_c + v_ext_c;

    perform public.check_recalc(p_check_id);
  perform public.audit_log_write('check_time_charge_apply', 'checks:' || p_check_id::text,
    v_before,
    (select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb)
       from public.check_lines l where l.check_id = p_check_id and l.time_auto),
    v_chk.store_id);

  return jsonb_build_object('elapsed_min', v_d, 'units', v_units, 'blocks', v_blocks,
                            'set_c', v_set_c, 'ext_c', v_ext_c, 'total', v_total,
                            'set_line_id', v_set_id, 'ext_line_id', v_ext_id,
                            'ext_units', v_eunits);  -- ★mig0130: 追加キー('units' は set 側で据え置き)
end $function$;

-- ═══ 3 check_set_people（ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_set_people(p_check_id uuid, p_people integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_paycnt int; v_units int; v_mode text;  -- ★mig0097
  v_join text; v_added int; v_sort int; v_frozen boolean := false;  -- ★2 0173（裁定386）
  v_before jsonb;
  v_org uuid;
  v_rleft int := 0;   -- ★0281（束 E・裁定583）: 「記録だけ」で帰った人数
begin
  -- ★0057(1)型
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)型
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_set_people');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_people is not null and p_people <= 0 then raise exception 'bad people'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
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
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- person 制の units 変動＝入金後の合計変動を塞ぐ（apply/shimei と同じ保守側）
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0281（束 E・裁定583）（9 (c) の読み替え）: 会計 A に入金がある時だけ断る（B〜F の入金＝途中で帰るお客様の分は止めない）

  v_before := to_jsonb(v_chk);
  v_rleft := coalesce((select sum(lv.n) from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'record'), 0)::int;   -- ★0281（束 E・裁定583）（E-Q3・決まった事）: 打ち間違いの直しでも、帰った人のセットと入店の VIP チャージは残す（帰った人が無い伝票は 0＝今のまま）

  -- ★mig0097 R2-7b: 2段 apply（auto 店のみ）。①旧 units で経過ブロックを生成・凍結→②people 更新→
  --   ③進行中ブロックのみ新 units で upsert。放置伝票（apply 未発生のまま複数ブロック経過）でも
  --   変更前ブロックが旧人数で確定する＝時点起算の厳密化（設計書 v1.1 正本）
  -- ★2 0173（裁定386）: セット終了後（started_at＋set_min 経過）の人数変更＝セット料金を引き直さない（checks.set_frozen＝apply／manual 再計算の対象外）。
  --   ＋は店設定 join_mode＝'join_set'（既定）なら合流セット行（人数単位・増えた人数×セット単価・time_auto=false）／'extend_only' なら延長だけ（apply が人数に追随）。−は不変。
  select coalesce(nullif(s.settings_json->>'join_mode', ''), 'join_set') into v_join from public.stores s where s.id = v_chk.store_id;
  if coalesce(v_chk.set_frozen, false) then
    v_frozen := true;
  elsif coalesce(v_chk.time_end, 'extend') <> 'unlimited'   -- ★0210（相談役 11/25）: 時間無制限は「終わらない」＝セットの凍結に入らない（人数の変更はセットの行に追随）
    and coalesce(v_chk.set_min, 0) > 0 and now() >= v_chk.started_at + make_interval(mins => v_chk.set_min)
     and p_people is distinct from v_chk.people then
    v_frozen := true;
    update public.checks set set_frozen = true where id = p_check_id;
  end if;
  if v_frozen and v_join = 'join_set' and coalesce(p_people, 1) > coalesce(v_chk.people, 1)
     and coalesce(v_chk.set_unit, v_chk.time_per) = 'person' and coalesce(v_chk.set_fee, 0) > 0 then
    v_added := coalesce(p_people, 1) - coalesce(v_chk.people, 1);
    select coalesce(max(sort_order), 0) + 1 into v_sort from public.check_lines where check_id = p_check_id;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                    name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, all_in)   -- ★0210: +all_in
    values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'set', 'A',
            case when v_chk.set_price_mode = 'all_in' then '合流 初回料金(' || v_chk.set_min || '分) 税・サ込' else '合流セット(' || v_chk.set_min || '分)' end, v_chk.set_fee, v_added, v_chk.set_fee * v_added,   -- ★0210: 込みの卓の合流は込みの額
            null, v_sort, false, 'set', coalesce(v_chk.set_price_mode, 'base') = 'all_in');
    perform public.check_recalc(p_check_id);
  end if;
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if v_mode = 'auto' then
    perform public.check_time_charge_apply(p_check_id);
  end if;

  update public.checks set people = p_people where id = p_check_id;

  -- 開卓時 set 行の即時追随（auto 店は次回 apply でも同値に収束＝二重権威にならない。
  --   manual 店はここが唯一の再計算点。行が無い（set額0 等）場合は何もしない）
  --   ★mig0130: 判定は set 実効単位(checks.set_unit・null=time_per フォールバック=現行同値)
  if v_mode = 'auto' then
    -- ③進行中ブロック＋set 行を新 units で再計算（set=全遡及・ext=時点起算は apply が担う）
    perform public.check_time_charge_apply(p_check_id);
  elsif not v_frozen and coalesce(v_chk.set_unit, v_chk.time_per) = 'person' then   -- ★2 0173: 凍結後は引き直さない
    v_units := coalesce(p_people, 1) + v_rleft;   -- ★0281（束 E・裁定583）
    update public.check_lines
       set qty = v_units, line_total = unit_price_snapshot * v_units
     where check_id = p_check_id and time_auto and fee_kind = 'set';
    perform public.check_recalc(p_check_id);
  end if;

  -- ★mig0130(裁定118-8): person 単位 vip_charge 行の人数追随(両モード共通)。
  --   apply は vip 行を触らない(裁定7)ためここが唯一の追随点。table 単位・vip なし伝票は不触。
  --   旧伝票=vip_charge_unit null=不触(現行同値)
  if v_chk.vip_charge_unit = 'person' then
    v_units := coalesce(p_people, 1) + v_rleft;   -- ★0281（束 E・裁定583）
    update public.check_lines
       set qty = v_units, line_total = unit_price_snapshot * v_units
     where check_id = p_check_id and time_auto and fee_kind = 'vip_charge';
    if found then perform public.check_recalc(p_check_id); end if;
  end if;

  perform public.audit_log_write('check_set_people', 'checks:' || p_check_id::text,
    v_before, (select to_jsonb(c) from public.checks c where c.id = p_check_id),
    v_chk.store_id);
end $function$;

-- ═══ 4 check_line_set_group（ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_line_set_group(p_line_id uuid, p_group text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_line record; v_chk record; v_paycnt int; v_before jsonb; v_org uuid;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_line_set_group');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_group is null or p_group !~ '^[A-F]$' then raise exception 'bad group'; end if;
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or v_line.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) or public.check_group_paid(v_chk.id, p_group) then raise exception 'group paid'; end if;   -- ★0281（束 E・裁定583）（案ウ 1-1 の④）: 入金のある会計から抜く・入れるは断る
  -- 時間自動行は A 固定（apply の upsert 構造と衝突するため移動不可）
  if v_line.time_auto or v_line.block_no is not null then raise exception 'time line'; end if;   -- ★0281（束 E・裁定583）（案ウ 1-3）: 自動の延長指名料・VIP 料金（延長）の行（block_no あり）も会計 A 固定

  v_before := to_jsonb(v_line);
  update public.check_lines set pay_group = p_group where id = p_line_id;
  perform public.check_recalc(v_line.check_id);
  perform public.audit_log_write('check_line_set_group', 'check_lines:' || p_line_id::text,
    v_before, (select to_jsonb(l) from public.check_lines l where l.id = p_line_id),
    v_chk.store_id);
end $function$;

-- ═══ 5 check_remove_line（E-Q5・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.check_remove_line(p_line_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_line record; v_chk record; v_paycnt int;
  v_copies jsonb;   -- ★0281（裁定596）: この行から途中で帰った方の会計へ写した行
  v_org uuid;  -- ★0057(2)
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_remove_line');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or v_line.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（誤入力訂正は remove_line＝確定① の代替経路）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(v_chk.id, coalesce(v_line.pay_group, 'A')) then raise exception 'has payments'; end if;   -- ★0281（束 E・裁定583）（E-Q5＝(B)）: 消す行の会計に入金がある時だけ断る（ほかの会計＝途中で帰るお客様の分の入金では止めない・画面の字「入金のあった会計の行は消せません」）
  -- ★0280（裁定525-9・追補 2 の 1 節 5・6）: 新しい版の伝票では、延長の回に結ばれた行（延長料金・VIP 料金（延長）・延長本指名料・延長場内指名料）は明細の削除で消さない＝check_ext_cancel（回ごと取消）へ。
  --   前の版の伝票は今のまま（延長の行も 0217／0218 の延長指名料の行も消せる＝裁定525-4）。
  if coalesce(v_chk.ext_rule_ver, 1) = 2
     and (v_line.fee_kind in ('ext_hon_shimei', 'ext_jonai_shimei')
          or exists (select 1 from public.check_extensions e where e.check_id = v_chk.id and (e.line_id = p_line_id or e.vip_line_id = p_line_id))) then
    raise exception 'use ext cancel';
  end if;
  -- ★0281（裁定596・594-a と同じ考え）: この行から途中で帰った方の会計（B〜F）へ写した行がある時＝その会計に入金があれば断る（'group paid'）・無ければ下で写した行も一緒に消す（前の版の伝票の延長・セット・入店の VIP チャージ・VIP 料金（延長）とも）
  if exists (select 1 from public.check_lines l where l.leave_src_line_id = p_line_id and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then
    raise exception 'group paid';
  end if;
  -- ★0281（裁定596・596b）: 反映が作る行（time_auto・block_no のある行）は写した行がある時は消さない＝一緒に消しても反映が A の分だけを入れ直し、帰った方の分が取りはぐれになる（手で足した行は一緒に消す）
  if (coalesce(v_line.time_auto, false) or v_line.block_no is not null) and exists (select 1 from public.check_lines l where l.leave_src_line_id = p_line_id) then
    raise exception 'time line';
  end if;
  select coalesce(jsonb_agg(to_jsonb(l) order by l.sort_order), '[]'::jsonb) into v_copies from public.check_lines l where l.leave_src_line_id = p_line_id;
  delete from public.bottle_keeps where check_line_id = p_line_id and status = 'pending';   -- ★0191（M-30）: 行を消すと pending のキープも消す（active は残す＝開栓済み）
  delete from public.check_lines where id = p_line_id or leave_src_line_id = p_line_id;   -- ★0281（裁定596）: 写した行も同じ文で（参照の NO ACTION は文の終わりで見る）
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_remove_line', 'check_lines:' || p_line_id::text,
    to_jsonb(v_line) || case when jsonb_array_length(v_copies) > 0 then jsonb_build_object('leave_copies', v_copies) else '{}'::jsonb end, null, v_chk.store_id);   -- ★0281（裁定596）: 写した行が無い時は今と同じ監査
end $function$;

-- ═══ 6 approval_direct・approval_decide（E-Q6・ACL は今のまま） ═══
CREATE OR REPLACE FUNCTION public.approval_direct(p_check_id uuid, p_pay_group text, p_type text, p_amount integer, p_reason text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_actor uuid; v_grp text; v_grp_sum int; v_amount int; v_id uuid; v_line uuid;
  v_staff boolean := false; v_level int := 0; v_cap int := 0;  -- ★24 0175 v2（裁定421 候補）: スタッフの即時適用（上限内）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('approval_direct');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  select * into v_chk from public.checks where id = p_check_id;
  if v_chk.id is null or v_chk.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  -- 直接承認は owner/manager・★24 0175 v2（裁定421 候補）: staff は店設定 sys_staff_discount=1（上限内は即時）のときだけ（自店・can_register・上限と理由は下で）
  if public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id() and public.auth_staff_can_register() then
    select coalesce((s.settings_json->>'sys_staff_discount')::int, 0), coalesce((s.settings_json->>'staff_discount_cap')::int, 0)
      into v_level, v_cap from public.stores s where s.id = v_chk.store_id;
    if v_level = 1 then v_staff := true; end if;
  end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or v_staff) then
    raise exception 'forbidden';
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if p_type is null or p_type not in ('discount','free') then raise exception 'bad type'; end if;
  v_grp := coalesce(nullif(trim(coalesce(p_pay_group, 'A')), ''), 'A');
  if length(v_grp) > 20 then raise exception 'bad group'; end if;
  if not exists (select 1 from public.check_lines where check_id = p_check_id and pay_group = v_grp) then
    raise exception 'no such group';
  end if;
  if public.check_group_paid(p_check_id, v_grp) then raise exception 'group paid'; end if;   -- ★0281（束 E・裁定583）（E-Q6）: 入金のある会計への承認の値引きは断る（入金の後に請求が下がる＝払い過ぎを作らない）
  select coalesce(sum(line_total), 0)::int into v_grp_sum
    from public.check_lines
   where check_id = p_check_id and pay_group = v_grp and kind <> 'discount';
  if v_grp_sum <= 0 then raise exception 'no group total'; end if;
  if p_type = 'free' then
    v_amount := v_grp_sum;
  else
    if p_amount is null or p_amount <= 0 then raise exception 'bad amount'; end if;
    if p_amount > v_grp_sum then raise exception 'amount exceeds group total'; end if;
    v_amount := p_amount;
  end if;
  if p_reason is not null and length(p_reason) > 200 then raise exception 'bad reason'; end if;
  if v_staff then   -- ★24: 上限内だけ即時・理由必須（超過は 'over cap'＝client が申請に回す）
    if v_amount > v_cap then raise exception 'over cap'; end if;
    if nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'reason required'; end if;
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  -- 申請即承認: approved で INSERT → discount line 挿入 → line_id 記録（1トランザクション）
  insert into public.approvals (org_id, store_id, check_id, pay_group, type, amount, status,
                                reason, requested_by, decided_by, decided_at, staff_direct)   -- ★24 v2: +staff_direct
  values (v_chk.org_id, v_chk.store_id, p_check_id, v_grp, p_type, v_amount, 'approved',
          nullif(trim(coalesce(p_reason, '')), ''), v_actor, v_actor, now(), v_staff)
  returning id into v_id;
  v_line := public.approval_apply(v_id);           -- 共通ヘルパー（decide と同一 line 挿入）
  update public.approvals set line_id = v_line where id = v_id;
  perform public.audit_log_write('approval_direct', 'approvals:' || v_id::text, null,
    (select to_jsonb(a) from public.approvals a where a.id = v_id), v_chk.store_id);
  return v_id;
end $function$;

CREATE OR REPLACE FUNCTION public.approval_decide(p_approval_id uuid, p_approve boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_ap record; v_actor uuid; v_before jsonb; v_cstatus text; v_line uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_approve is null then raise exception 'bad approve'; end if;
  select * into v_ap from public.approvals where id = p_approval_id;
  if v_ap.id is null or v_ap.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if; -- 存在オラクル封じ
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_ap.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_ap.status <> 'pending' then raise exception 'already decided'; end if;
  v_before := to_jsonb(v_ap);
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  if p_approve then
    -- 承認までに締められた/void 化された競合の防波堤（承認時点で check が open か再確認）
    select status into v_cstatus from public.checks where id = v_ap.check_id;
    if v_cstatus is null or v_cstatus <> 'open' then raise exception 'not applicable'; end if;
    if public.check_group_paid(v_ap.check_id, coalesce(v_ap.pay_group, 'A')) then raise exception 'group paid'; end if;   -- ★0281（束 E・裁定583）（E-Q6）: 申請の後にその会計へ入金があった時も承認しない（却下は通す）
    v_line := public.approval_apply(p_approval_id);   -- discount line 挿入 + recalc（共通ヘルパー）
    update public.approvals
       set status = 'approved', line_id = v_line, decided_by = v_actor, decided_at = now()
     where id = p_approval_id;
    perform public.audit_log_write('approval_approve', 'approvals:' || p_approval_id::text, v_before,
      (select to_jsonb(a) from public.approvals a where a.id = p_approval_id), v_ap.store_id);
  else
    update public.approvals
       set status = 'rejected', decided_by = v_actor, decided_at = now()
     where id = p_approval_id;
    perform public.audit_log_write('approval_reject', 'approvals:' || p_approval_id::text, v_before,
      (select to_jsonb(a) from public.approvals a where a.id = p_approval_id), v_ap.store_id);
  end if;
end $function$;

-- ═══ 7 check_leave_share（新・公開・authenticated だけ） ═══
CREATE OR REPLACE FUNCTION public.check_leave_share(p_check_id uuid, p_group text, p_n integer, p_left_at timestamp with time zone, p_idem_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0281（束 E・裁定583）: 途中で帰るお客様の「記録して、この額を入金する」＝会計 A の人数で数える行から帰る人数の分を会計 p_group（B〜F）へ手の行（time_auto false・block_no 空）で写し、人数を減らし、記録（check_leaves・mode share）を 1 行。
--   入金は画面がこの後に check_pay で会計 p_group へ（この関数は入金しない）。帰った人の帰るまでの分（セット＝満額 E-Q3・入店の VIP チャージ・帰る前に始まった延長）は会計 p_group に残る。
--   帰る時刻（p_left_at・null＝今）より後に始まった延長（自動＝ブロックの始まり・手動＝行を足した時刻）は写さず、会計 A の数を減らす＝残った人数で数え直す（E-Q2）。
--   セットの行と入店の VIP チャージの行は 1 行だけ写す（合流のセットの行は写さない）。数量が帰る人数以下の行は写さない（だれの分か分からない＝そのまま）。
declare
  v_chk record; v_org uuid; v_mode text; v_before jsonb; r record; v_key uuid; v_sort int; v_first boolean := true;
  v_moved jsonb := '[]'::jsonb; v_cut jsonb := '[]'::jsonb; v_moved_sum int := 0; v_cut_sum int := 0;
  v_prev record; v_ppl int; v_res jsonb; v_left timestamptz; v_bstart timestamptz; v_after boolean;
  v_set_done boolean := false; v_vip_done boolean := false; v_actor uuid; v_id uuid;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_leave_share');
  if p_group is null or p_group !~ '^[B-F]$' then raise exception 'bad group'; end if;
  select * into v_chk from public.checks where id = p_check_id for update;   -- 入金（check_pay）と同時に走らない
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  -- 冪等（照合の後）：同じキーの記録があれば、同じ伝票なら前の戻りを返す・違う伝票なら 'bad idem key'
  if p_idem_key is null then raise exception 'bad idem key'; end if;
  select lv.check_id, lv.result into v_prev from public.check_leaves lv where lv.idem_key = p_idem_key;
  if v_prev.check_id is not null then
    if v_prev.check_id <> p_check_id then raise exception 'bad idem key'; end if;
    return v_prev.result;
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(p_check_id, 'A') then raise exception 'has payments'; end if;   -- E-Q2：残った人の会計（A）に入金がある時は断る
  v_ppl := coalesce(v_chk.people, 1);
  if p_n is null or p_n < 1 or p_n >= v_ppl then raise exception 'bad share'; end if;
  v_left := coalesce(p_left_at, now());
  if v_left < v_chk.started_at or v_left > now() + interval '1 minute' then raise exception 'bad left_at'; end if;   -- 追記 2（先の時刻）は今回は作らない
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  select coalesce(public.auth_kiosk_operator(), (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active)) into v_actor;
  -- a. 自動の店は今の人数で反映してから（終わったブロック・進んでいるブロックを今の数え方で固める）
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = p_check_id;
  if public.check_group_paid(p_check_id, p_group) then raise exception 'group paid'; end if;   -- 行を写してから入金する順にそろえる
  v_before := jsonb_build_object('people', v_ppl, 'due_a', public.check_group_due(p_check_id, 'A'), 'due_g', public.check_group_due(p_check_id, p_group));
  for r in select l.* from public.check_lines l
            where l.check_id = p_check_id and coalesce(l.pay_group, 'A') = 'A' and l.qty > p_n
              and (   (l.fee_kind = 'set'        and coalesce(v_chk.set_unit, v_chk.time_per) = 'person')
                   or (l.fee_kind = 'extension'  and coalesce(v_chk.ext_unit, v_chk.time_per) = 'person')
                   or (l.fee_kind = 'vip_charge' and coalesce(l.time_auto, false) and v_chk.vip_charge_unit = 'person')
                   or (l.fee_kind = 'vip_charge' and not coalesce(l.time_auto, false) and v_chk.vip_ext_snap->>'unit' = 'person'))
            order by l.time_auto desc, l.sort_order, l.created_at
  loop
    if r.fee_kind = 'set' then
      continue when v_set_done; v_set_done := true; v_after := false;          -- セット＝満額（E-Q3）・1 行だけ
    elsif r.fee_kind = 'vip_charge' and coalesce(r.time_auto, false) then
      continue when v_vip_done; v_vip_done := true; v_after := false;          -- 入店の VIP チャージ＝帰るまでの分（決まった事）・1 行だけ
    else
      v_bstart := case when r.block_no is not null then v_chk.started_at + make_interval(mins => v_chk.set_min + (r.block_no - 1) * v_chk.ext_min) else r.created_at end;
      v_after := v_bstart >= v_left;
    end if;
    if v_after then
      update public.check_lines set qty = qty - p_n, line_total = unit_price_snapshot * (qty - p_n) where id = r.id;   -- E-Q2：帰った後に始まった延長＝帰る人の分は払わない
      v_cut := v_cut || jsonb_build_object('line', r.id, 'fee_kind', r.fee_kind, 'qty', p_n, 'total', r.unit_price_snapshot * p_n);
      v_cut_sum := v_cut_sum + r.unit_price_snapshot * p_n;
    else
      v_key := case when v_first then p_idem_key else md5('leave_share:' || p_idem_key::text || ':' || r.id::text)::uuid end; v_first := false;
      v_sort := v_sort + 1;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, cast_id, block_no, tax_category, idem_key, customer_id, fee_rate, all_in, leave_src_line_id)
      values (r.org_id, r.store_id, r.check_id, r.product_id, r.kind, p_group, r.name_snapshot || '（途中でお帰り ' || p_n || '名）', r.unit_price_snapshot, p_n, r.unit_price_snapshot * p_n,
              r.back_snapshot, v_sort, false, r.fee_kind, r.cast_id, null, r.tax_category, v_key, r.customer_id, r.fee_rate, r.all_in, r.id);
      update public.check_lines set qty = qty - p_n, line_total = unit_price_snapshot * (qty - p_n) where id = r.id;
      v_moved := v_moved || jsonb_build_object('from', r.id, 'fee_kind', r.fee_kind, 'qty', p_n, 'total', r.unit_price_snapshot * p_n);
      v_moved_sum := v_moved_sum + r.unit_price_snapshot * p_n;
    end if;
  end loop;
  update public.checks set people = v_ppl - p_n where id = p_check_id;   -- set_frozen には触らない
  insert into public.check_leaves (org_id, store_id, check_id, mode, n, left_at, pay_group, people_before, people_after, idem_key, created_by, created_by_membership)
  values (v_chk.org_id, v_chk.store_id, p_check_id, 'share', p_n, v_left, p_group, v_ppl, v_ppl - p_n, p_idem_key, v_actor, public.auth_membership_id())
  returning id into v_id;
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  perform public.check_recalc(p_check_id);
  v_res := jsonb_build_object('leave_id', v_id, 'mode', 'share', 'group', p_group, 'n', p_n, 'left_at', v_left, 'people_before', v_ppl, 'people_after', v_ppl - p_n,
                              'moved_lines', v_moved, 'moved_subtotal', v_moved_sum, 'cut_lines', v_cut, 'cut_subtotal', v_cut_sum,
                              'due_a', public.check_group_due(p_check_id, 'A'), 'due_g', public.check_group_due(p_check_id, p_group));
  update public.check_leaves set result = v_res where id = v_id;
  perform public.audit_log_write('check_leave_share', 'checks:' || p_check_id::text, v_before,
    jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;
revoke execute on function public.check_leave_share(uuid, text, integer, timestamp with time zone, uuid) from public, anon;
grant execute on function public.check_leave_share(uuid, text, integer, timestamp with time zone, uuid) to authenticated;

-- ═══ 8 check_leave_record（新・公開・authenticated だけ） ═══
CREATE OR REPLACE FUNCTION public.check_leave_record(p_check_id uuid, p_n integer, p_left_at timestamp with time zone, p_idem_key uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0281（束 E・裁定583）: 途中で帰るお客様の「記録だけする」＝その場では入金しない・伝票は分けない・売掛は作らない。帰った人数と時刻を記録（check_leaves・mode record）に残し、人数を減らす。
--   帰った人の帰るまでの分は残す：セット（満額＝E-Q3）・入店の VIP チャージ（決まった事）・帰る時刻より前に始まった延長（check_time_charge_apply が check_leaves を読んで数える）。
--   帰る時刻（p_left_at・null＝今・過去に直せる）より後に始まった延長（自動＝ブロックの始まり・手動＝行を足した時刻）は、もう付いた行も残った人数に数え直す（E-Q2）。
declare
  v_chk record; v_org uuid; v_mode text; v_before jsonb; r record; v_sort int;
  v_cut jsonb := '[]'::jsonb; v_cut_sum int := 0;
  v_prev record; v_ppl int; v_res jsonb; v_left timestamptz; v_bstart timestamptz; v_actor uuid; v_id uuid;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_leave_record');
  select * into v_chk from public.checks where id = p_check_id for update;   -- 入金（check_pay）と同時に走らない
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();
  -- 冪等（照合の後）：同じキーの記録があれば、同じ伝票なら前の戻りを返す・違う伝票なら 'bad idem key'
  if p_idem_key is null then raise exception 'bad idem key'; end if;
  select lv.check_id, lv.result into v_prev from public.check_leaves lv where lv.idem_key = p_idem_key;
  if v_prev.check_id is not null then
    if v_prev.check_id <> p_check_id then raise exception 'bad idem key'; end if;
    return v_prev.result;
  end if;
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if public.check_group_paid(p_check_id, 'A') then raise exception 'has payments'; end if;   -- E-Q2：残った人の会計（A）に入金がある時は断る
  v_ppl := coalesce(v_chk.people, 1);
  if p_n is null or p_n < 1 or p_n >= v_ppl then raise exception 'bad share'; end if;
  v_left := coalesce(p_left_at, now());
  if v_left < v_chk.started_at or v_left > now() + interval '1 minute' then raise exception 'bad left_at'; end if;   -- 追記 2（先の時刻）は今回は作らない
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  select coalesce(public.auth_kiosk_operator(), (select u.id from public.users u where u.auth_user_id = auth.uid() and u.is_active)) into v_actor;
  -- a. 自動の店は今の人数で反映してから（終わったブロック・進んでいるブロックを今の数え方で固める）
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = p_check_id;
  v_before := jsonb_build_object('people', v_ppl, 'due_a', public.check_group_due(p_check_id, 'A'));
  for r in select l.* from public.check_lines l
            where l.check_id = p_check_id and coalesce(l.pay_group, 'A') = 'A' and l.qty > p_n
              and (   (l.fee_kind = 'extension'  and coalesce(v_chk.ext_unit, v_chk.time_per) = 'person')
                   or (l.fee_kind = 'vip_charge' and not coalesce(l.time_auto, false) and v_chk.vip_ext_snap->>'unit' = 'person'))
            order by l.sort_order, l.created_at
  loop
    v_bstart := case when r.block_no is not null then v_chk.started_at + make_interval(mins => v_chk.set_min + (r.block_no - 1) * v_chk.ext_min) else r.created_at end;
    continue when v_bstart < v_left;
    update public.check_lines set qty = qty - p_n, line_total = unit_price_snapshot * (qty - p_n) where id = r.id;   -- E-Q2：帰った後に始まった延長＝残った人数
    v_cut := v_cut || jsonb_build_object('line', r.id, 'fee_kind', r.fee_kind, 'qty', p_n, 'total', r.unit_price_snapshot * p_n);
    v_cut_sum := v_cut_sum + r.unit_price_snapshot * p_n;
  end loop;
  update public.checks set people = v_ppl - p_n where id = p_check_id;   -- set_frozen には触らない
  insert into public.check_leaves (org_id, store_id, check_id, mode, n, left_at, pay_group, people_before, people_after, idem_key, created_by, created_by_membership)
  values (v_chk.org_id, v_chk.store_id, p_check_id, 'record', p_n, v_left, null, v_ppl, v_ppl - p_n, p_idem_key, v_actor, public.auth_membership_id())
  returning id into v_id;
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  perform public.check_recalc(p_check_id);
  v_res := jsonb_build_object('leave_id', v_id, 'mode', 'record', 'n', p_n, 'left_at', v_left, 'people_before', v_ppl, 'people_after', v_ppl - p_n,
                              'cut_lines', v_cut, 'cut_subtotal', v_cut_sum, 'due_a', public.check_group_due(p_check_id, 'A'));
  update public.check_leaves set result = v_res where id = v_id;
  perform public.audit_log_write('check_leave_record', 'checks:' || p_check_id::text, v_before,
    jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;
revoke execute on function public.check_leave_record(uuid, integer, timestamp with time zone, uuid) from public, anon;
grant execute on function public.check_leave_record(uuid, integer, timestamp with time zone, uuid) to authenticated;

-- ═══ 9 ★裁定594-a 延長の取消（check_ext_cancel・0280 の本文の上・写した行の柵と一緒に消す・ACL は 0280 と同じ） ═══
CREATE OR REPLACE FUNCTION public.check_ext_cancel(p_ext_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0280（裁定525-9・568-9 イ＝案 1・ウ）: 誤って付けた延長の回を、その回の延長料金・VIP 料金（延長）・延長指名料の行とまとめて取り消す（回の記録は status='cancelled' で残す＝回数とバックの支給対象から外れる）。
--   自動の店は区切りを動かさない（次の回の始まりは元のまま・check_time_charge_apply が取り消した回を入れ直さない＝② の continue）。新しい版の伝票（ext_rule_ver=2）・open・入金なし・締めていない日だけ。
declare
  v_ext record; v_chk record; v_org uuid; v_before jsonb; v_lines jsonb;
begin
  select * into v_ext from public.check_extensions where id = p_ext_id;
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_ext_cancel');
  select * into v_chk from public.checks where id = v_ext.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  -- 裁定568-9 ウ「締めていない日だけ」: assert_day_open は旗 reopen_flow が off の店（と、flag_enabled が auth_org_id を読む＝店の端末の腕）では断らない＝新しい 2 本は旗に依らず締めた日（解除中でない日報がある日）を断る
  if exists (select 1 from public.daily_reports d where d.store_id = v_chk.store_id and d.biz_date = public.biz_date_of(v_chk.store_id, v_chk.started_at)
             and not (d.reopened_at is not null and d.reclosed_at is null)) then
    raise exception 'day closed';
  end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- 裁定516-2・522: 段階 2（会計まで）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;   -- 追補 2 の 3-4＝会計済みは「伝票取消 → 入れ直し」の道だけ
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0280（案ウ・9 (c) の読み替え）: 延長の行は全部会計 A＝A の入金だけで断る（B〜F の入金＝途中で帰るお客様の分は止めない）
  if coalesce(v_chk.ext_rule_ver, 1) <> 2 then raise exception 'old rule check'; end if;   -- 裁定525-4・568-9 ア＝前の版の伝票は今の動き（訂正と取消は無い）
  if v_ext.id is null or v_ext.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_ext.status <> 'active' then raise exception 'already cancelled'; end if;
  -- ★0281（裁定594-a）: この回から途中で帰った方の会計（B〜F）へ写した行（check_leave_share が写す元の行の id＝leave_src_line_id を残す）の会計に入金があれば断る・無ければ下で写した行も一緒に消す
  if exists (select 1 from public.check_lines l where l.check_id = v_chk.id and l.leave_src_line_id in (v_ext.line_id, v_ext.vip_line_id) and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then
    raise exception 'group paid';
  end if;
  if p_reason is not null and length(btrim(p_reason)) > 200 then raise exception 'bad reason'; end if;
  v_before := to_jsonb(v_ext);
  select coalesce(jsonb_agg(to_jsonb(l) order by l.sort_order), '[]'::jsonb) into v_lines from public.check_lines l
   where l.check_id = v_chk.id and (l.id in (v_ext.line_id, v_ext.vip_line_id) or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id) or l.leave_src_line_id in (v_ext.line_id, v_ext.vip_line_id));
  delete from public.check_lines l
   where l.check_id = v_chk.id and (l.id in (v_ext.line_id, v_ext.vip_line_id) or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id) or l.leave_src_line_id in (v_ext.line_id, v_ext.vip_line_id));
  update public.check_extensions set status = 'cancelled', cancelled_at = now(), line_id = null, vip_line_id = null where id = p_ext_id;
  update public.check_ext_nominations set line_id = null, back_eligible = false where extension_id = p_ext_id;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_ext_cancel', 'check_extensions:' || p_ext_id::text,
    v_before || jsonb_build_object('lines', v_lines, 'nominations', (select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) from public.check_ext_nominations n where n.extension_id = p_ext_id)),
    (select to_jsonb(e) || jsonb_build_object('reason', nullif(btrim(p_reason), '')) from public.check_extensions e where e.id = p_ext_id), v_chk.store_id);
end $function$;
revoke execute on function public.check_ext_cancel(uuid, text) from public, anon;
grant execute on function public.check_ext_cancel(uuid, text) to authenticated, service_role;

-- ═══ 10 ★裁定594-a 延長の訂正（check_ext_correct・0280 の本文の上・写した行の柵と同じ単価に直す・ACL は 0280 と同じ） ═══
CREATE OR REPLACE FUNCTION public.check_ext_correct(p_ext_id uuid, p_rule_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0280（裁定525-5）: 登録済みの延長の回を、伝票の凍結メニューの別のパターンで計算し直す＝その回の延長料金・延長指名料・バックの支給対象を一緒に直し、revision を 1 つ上げる（前の値は監査に残す）。
--   パターンは伝票に保存された凍結メニュー（ext_menu_snap）からだけ選ぶ（今の料金マスタは読まない＝裁定525-5「その伝票に保存された…決まりを使う」）。
--   自動の店はブロックの長さを変えない＝選べるのは長さが伝票の ext_min と同じパターンだけ（'bad rule'）。手動の店は長さも変わる（その回の延長の行の名前と額）。
--   人数は今の延長の行の qty のまま（訂正は単価と割合だけ）。延長指名料はその回のキャストを同じ顔ぶれで ext_nom_attach し直す（基の指名料は引き直す）。
declare
  v_ext record; v_chk record; v_org uuid; v_item jsonb; v_emin int; v_efee int; v_fp smallint; v_bp smallint;
  v_before jsonb; v_lines jsonb; v_noms jsonb; v_n record; v_qty int;
begin
  select * into v_ext from public.check_extensions where id = p_ext_id;
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_ext_correct');
  select * into v_chk from public.checks where id = v_ext.check_id for update;
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  -- 裁定568-9 ウ「締めていない日だけ」: assert_day_open は旗 reopen_flow が off の店（と、flag_enabled が auth_org_id を読む＝店の端末の腕）では断らない＝新しい 2 本は旗に依らず締めた日（解除中でない日報がある日）を断る
  if exists (select 1 from public.daily_reports d where d.store_id = v_chk.store_id and d.biz_date = public.biz_date_of(v_chk.store_id, v_chk.started_at)
             and not (d.reopened_at is not null and d.reclosed_at is null)) then
    raise exception 'day closed';
  end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(v_chk.id)
              and public.auth_cast_can_register())
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- 裁定516-2・522: 段階 2（会計まで）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;   -- 追補 2 の 3-4＝会計済みは「伝票取消 → 入れ直し」の道だけ
  if public.check_group_paid(v_chk.id, 'A') then raise exception 'has payments'; end if;   -- ★0280（案ウ・9 (c) の読み替え）: 延長の行は全部会計 A＝A の入金だけで断る（B〜F の入金＝途中で帰るお客様の分は止めない）
  if coalesce(v_chk.ext_rule_ver, 1) <> 2 then raise exception 'old rule check'; end if;   -- 裁定525-4・568-9 ア＝前の版の伝票は今の動き（訂正と取消は無い）
  if v_ext.id is null or v_ext.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_ext.status <> 'active' then raise exception 'already cancelled'; end if;
  -- ★0281（裁定594-a）: この回の延長の行を途中で帰った方の会計（B〜F）へ写していて、その会計に入金があれば断る（写した行の単価が前のまま残る穴）・無ければ下で写した行も同じ単価に直す
  if exists (select 1 from public.check_lines l where l.check_id = v_chk.id and l.leave_src_line_id = v_ext.line_id and l.fee_kind = 'extension' and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then
    raise exception 'group paid';
  end if;
  if p_reason is not null and length(btrim(p_reason)) > 200 then raise exception 'bad reason'; end if;
  select m.value into v_item from jsonb_array_elements(coalesce(v_chk.ext_menu_snap, '[]'::jsonb)) m where (m.value->>'rule_id')::uuid = p_rule_id;
  if v_item is null then raise exception 'bad rule'; end if;
  v_emin := (v_item->>'duration_min')::int; v_efee := (v_item->>'amount')::int;
  v_fp := coalesce((v_item->>'fee_pct')::smallint, 100); v_bp := coalesce((v_item->>'back_pct')::smallint, 100);
  if v_emin is null or v_efee is null or v_emin < 1 or v_efee < 0 then raise exception 'bad rule'; end if;
  if v_ext.mode = 'auto' and v_emin <> v_chk.ext_min then raise exception 'bad rule'; end if;
  if v_fp not in (0, 50, 100) or v_bp not in (0, 50, 100) or (v_fp = 0 and v_bp <> 0) then raise exception 'bad time settings'; end if;
  v_before := to_jsonb(v_ext);
  select coalesce(jsonb_agg(to_jsonb(n)), '[]'::jsonb) into v_noms from public.check_ext_nominations n where n.extension_id = p_ext_id;
  select coalesce(jsonb_agg(to_jsonb(l)), '[]'::jsonb) into v_lines from public.check_lines l
   where l.id = v_ext.line_id or l.id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id) or (l.check_id = v_chk.id and l.leave_src_line_id = v_ext.line_id);   -- ★0281（裁定594-a）: 写した行も監査の前に
  -- 延長の行（単価・名前・額＝qty はそのまま）
  if v_ext.line_id is not null then
    select l.qty into v_qty from public.check_lines l where l.id = v_ext.line_id;
    update public.check_lines
       set unit_price_snapshot = v_efee, line_total = v_efee * qty,
           name_snapshot = case when v_ext.mode = 'auto' then '延長料金(' || v_emin || '分) #' || v_ext.seq else '延長料金（' || coalesce(v_item->>'label', v_emin || '分') || '）' end
     where id = v_ext.line_id;
  end if;
  -- ★0281（裁定594-a）: 途中で帰った方の会計へ写した延長の行も同じ単価・額・名前に（数量はそのまま＝帰った人数）
  update public.check_lines l
     set unit_price_snapshot = v_efee, line_total = v_efee * l.qty,
         name_snapshot = (case when v_ext.mode = 'auto' then '延長料金(' || v_emin || '分) #' || v_ext.seq else '延長料金（' || coalesce(v_item->>'label', v_emin || '分') || '）' end) || '（途中でお帰り ' || l.qty || '名）'
   where l.check_id = v_chk.id and l.leave_src_line_id = v_ext.line_id and l.fee_kind = 'extension';
  -- 延長指名料の行とキャストの行を作り直す（同じ顔ぶれ・新しい割合）
  delete from public.check_lines where id in (select n.line_id from public.check_ext_nominations n where n.extension_id = p_ext_id and n.line_id is not null);
  update public.check_extensions
     set rule_id = (select r.id from public.pricing_rules r where r.id = p_rule_id), ext_min = v_emin, unit_price = v_efee, fee_pct = v_fp, back_pct = v_bp, revision = revision + 1
   where id = p_ext_id;
  for v_n in select n.cast_id, n.nom_kind from public.check_ext_nominations n where n.extension_id = p_ext_id order by n.created_at, n.cast_id loop
    delete from public.check_ext_nominations where extension_id = p_ext_id and cast_id = v_n.cast_id;
    perform public.ext_nom_attach(p_ext_id, v_n.cast_id, v_n.nom_kind, case when v_ext.mode = 'auto' then v_ext.seq end);
  end loop;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_ext_correct', 'check_extensions:' || p_ext_id::text,
    v_before || jsonb_build_object('lines', v_lines, 'nominations', v_noms),
    (select to_jsonb(e) || jsonb_build_object('reason', nullif(btrim(p_reason), '')) from public.check_extensions e where e.id = p_ext_id), v_chk.store_id);
end $function$;
revoke execute on function public.check_ext_correct(uuid, uuid, text) from public, anon;
grant execute on function public.check_ext_correct(uuid, uuid, text) to authenticated, service_role;

commit;
