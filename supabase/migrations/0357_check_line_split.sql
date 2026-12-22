-- 0357_check_line_split（便 B の作り直し：セット・延長・VIP の人数の行を、人数で会計ごとの行に分ける＝Agoora の決め ア・相談役 12/19 15:38 の 3・17:39 の 3・12/21・開発の CC・下書き＝★当てない・相談役が全部読んで sha256 つきで合図してから）
-- 決め：
--   分けるのは人数の行（セット・延長・VIP）だけ。商品・自由入力は分けない（'bad line'）＝商品バックと本指名の pt の配りは動かない。
--   ア：キャストの売上（会計ごとの小計を指名の重みで按分）は、重みで割り切れない時に 1 円が人の間で動く事を許す。小計の和は変わらない（税・サ料・丸めは小計に入らない）＝窓に「キャストの売上も変わります」の行は出さない。
--   問い 1（丸めで合計が変わる時）：②＝変わる額を窓に先に赤で出して［決める］で通す（v_allow_change を false にすると ①＝断る）。
--   問い 2：人数を減らして分けた数より少なくなる（会計 A に 1 名も残らない）時は断る＝'split exceeds people'。
--   問い 3：自動の延長と VIP 料金（延長）は、新しく付いたブロックを分けた割合で各会計に付ける（check_split_follow）。
--   問い 5：行の名前はそのまま。
-- 柵（分けた行・分けた元の行を消す・動かす道）：
--   'split line'：check_line_set_group・check_line_set_qty・check_move_seat・check_remove_line（分けた子の行と反映の行）。
--   'split copied'：check_time_charge_apply・check_ext_cancel・check_ext_correct・check_set_started_at。
--   'split exceeds people'：check_set_people・check_time_charge_apply・check_leave_share（版 3・手動の店でも同じ結果）。
--   check_remove_line は手の行（分けた元）なら分けた行ごと消す（分けた先の会計に入金があれば 'group paid'）。
-- 足した所の形：「-- ★0357 ここから（訳）」〜「-- ★0357 ここまで」。替えた元の行は塊の中に「--★元 」をつけて残す。
--   印を取ると翻訳元と 1 字も違わない事は gen_0357_check_line_split_1221.mjs が確かめてから書いた（下の md5 は翻訳元の本文）。
-- 翻訳元：
--   check_time_charge_apply：0287_leave_same_minute_ext_sum.sql（本文の md5 61d3c4483408cfc1f4b4cf30079637ec・長さ 27850・塊 8）
--   check_line_set_group：0281_leave_early_583.sql（本文の md5 e1ac21940510e62c2c63f349fe201f36・長さ 2728・塊 1）
--   check_remove_line：0281_leave_early_583.sql（本文の md5 230daa29a1e1a9caf81be68df72aa261・長さ 4162・塊 4）
--   check_set_people：0283_started_at_people_583.sql（本文の md5 eaa84fd2d73cadb501de1203b7ff0f37・長さ 3724・塊 2）
--   check_line_set_qty：0290_line_qty_ext_round.sql（本文の md5 54f7726b62cfb3bfe37b38d4bf84d432・長さ 5187・塊 1）
--   check_move_seat：0307_leave_prepay_y.sql（本文の md5 f55558ed04b2b25bf713d8b45953f5a7・長さ 26989・塊 1）
--   check_ext_cancel：0281_leave_early_583.sql（本文の md5 3e2213e6bce36752cff5941b14b4c015・長さ 4636・塊 1）
--   check_ext_correct：0281_leave_early_583.sql（本文の md5 de40cce73fb63b30f0f4ec48d10241ab・長さ 6796・塊 1）
--   check_set_started_at：0283_started_at_people_583.sql（本文の md5 fc3c0019c8d32998dfa84c43d10d87b9・長さ 5299・塊 1）
--   check_leave_share：0287_leave_same_minute_ext_sum.sql（本文の md5 48b5d0209471f3dcfedc8aa29ec0e21d・長さ 13249・塊 2）
-- 数：前＝関数 587・表 146・ポリシー 164（当てる前に本番を読み直す）。後＝関数 589（check_line_split・check_split_follow）・表 146・ポリシー 164（列を 1 つ足すだけ）。
-- ACL：作り直し 10 本は create or replace＝今のまま。check_line_split＝public と anon から revoke・authenticated に grant／check_split_follow＝内部専用（4 ロール revoke・grant なし）。
-- 監査：check_line_split と check_split_follow は本体の後に audit_log_write。
-- お金の芯（check_group_due・check_recalc・check_close・check_group_subtotal・cast_sales_aggregate*・lib の pay と check-calc）は触らない。
begin;
set local lock_timeout = '10s';

do $$
declare v_f int; v_t int; v_p int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 587 or v_t <> 146 or v_p <> 164 then raise exception '0357: 前提の数と違う（関数 % 表 % ポリシー %）＝数え直してから', v_f, v_t, v_p; end if;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'check_lines' and column_name = 'split_src_line_id') then raise exception '0357: 列 split_src_line_id がもうある'; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('check_line_split', 'check_split_follow')) then raise exception '0357: 新しい関数の名がもうある'; end if;
  -- 翻訳元の照らし：本番の 10 本の本文の md5 が翻訳元の mig と同じか
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_time_charge_apply' and md5(replace(p.prosrc, chr(13), '')) = '61d3c4483408cfc1f4b4cf30079637ec') then raise exception '0357: 本番の check_time_charge_apply が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_line_set_group' and md5(replace(p.prosrc, chr(13), '')) = 'e1ac21940510e62c2c63f349fe201f36') then raise exception '0357: 本番の check_line_set_group が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_remove_line' and md5(replace(p.prosrc, chr(13), '')) = '230daa29a1e1a9caf81be68df72aa261') then raise exception '0357: 本番の check_remove_line が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_set_people' and md5(replace(p.prosrc, chr(13), '')) = 'eaa84fd2d73cadb501de1203b7ff0f37') then raise exception '0357: 本番の check_set_people が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_line_set_qty' and md5(replace(p.prosrc, chr(13), '')) = '54f7726b62cfb3bfe37b38d4bf84d432') then raise exception '0357: 本番の check_line_set_qty が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_move_seat' and md5(replace(p.prosrc, chr(13), '')) = 'f55558ed04b2b25bf713d8b45953f5a7') then raise exception '0357: 本番の check_move_seat が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_ext_cancel' and md5(replace(p.prosrc, chr(13), '')) = '3e2213e6bce36752cff5941b14b4c015') then raise exception '0357: 本番の check_ext_cancel が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_ext_correct' and md5(replace(p.prosrc, chr(13), '')) = 'de40cce73fb63b30f0f4ec48d10241ab') then raise exception '0357: 本番の check_ext_correct が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_set_started_at' and md5(replace(p.prosrc, chr(13), '')) = 'fc3c0019c8d32998dfa84c43d10d87b9') then raise exception '0357: 本番の check_set_started_at が翻訳元と違う'; end if;
  if not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'check_leave_share' and md5(replace(p.prosrc, chr(13), '')) = '48b5d0209471f3dcfedc8aa29ec0e21d') then raise exception '0357: 本番の check_leave_share が翻訳元と違う'; end if;
end $$;

-- ═══ 0 列 ═══
alter table public.check_lines add column split_src_line_id uuid references public.check_lines(id);
create index check_lines_split_src_idx on public.check_lines (split_src_line_id) where split_src_line_id is not null;
comment on column public.check_lines.split_src_line_id is '★0357（便 B）: 会計で分けた行の元の行（人数の行＝セット・延長・VIP を人数で分けた手の行だけ・途中で帰る写し leave_src_line_id とは別）';

-- ═══ 1 check_split_follow（新・内部専用） ═══
CREATE OR REPLACE FUNCTION public.check_split_follow(p_line_id uuid, p_set_src uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0357（便 B・問い 3）: 反映（check_time_charge_apply）が新しく作った延長の行（自動の延長・VIP 料金（延長））を、会計で分けたセットの行（p_set_src）の会計ごとの人数で分ける。
--   分けた会計ごとに同じ単価の手の行（split_src_line_id＝この行・idem_key＝md5('split:' 行 ':' 会計)）を作り、この行（会計 A）を残りの人数にする。
--   単位が人数でない行・会計 A に 1 名も残らない（この行の人数 ≦ 分けた人数）時は分けない（会計 A にまとめる）。呼ぶのは反映だけ（4 ロール revoke・grant なし）。
declare
  v_line record; v_chk record; v_sum int; v_sort int; r record; v_unit text; v_org uuid;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or p_set_src is null then return; end if;
  if v_line.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id;
  v_unit := case when v_line.fee_kind = 'extension' then coalesce(v_chk.ext_unit, v_chk.time_per)
                 when v_line.fee_kind = 'vip_charge' then v_chk.vip_ext_snap->>'unit' end;
  if v_unit is distinct from 'person' then return; end if;
  v_sum := coalesce((select sum(c.qty) from public.check_lines c where c.split_src_line_id = p_set_src), 0)::int;
  if v_sum < 1 or v_line.qty - v_sum < 1 then return; end if;
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = v_line.check_id;
  for r in select c.pay_group, sum(c.qty)::int n from public.check_lines c where c.split_src_line_id = p_set_src group by c.pay_group order by c.pay_group loop
    v_sort := v_sort + 1;
    insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                    back_snapshot, sort_order, time_auto, fee_kind, cast_id, block_no, tax_category, idem_key, customer_id, fee_rate, all_in, split_src_line_id)
    values (v_line.org_id, v_line.store_id, v_line.check_id, v_line.product_id, v_line.kind, r.pay_group, v_line.name_snapshot, v_line.unit_price_snapshot, r.n, v_line.unit_price_snapshot * r.n,
            v_line.back_snapshot, v_sort, false, v_line.fee_kind, v_line.cast_id, null, v_line.tax_category, md5('split:' || v_line.id::text || ':' || r.pay_group)::uuid, v_line.customer_id, v_line.fee_rate, v_line.all_in, v_line.id);
  end loop;
  update public.check_lines set qty = qty - v_sum, line_total = unit_price_snapshot * (qty - v_sum) where id = p_line_id;
  perform public.audit_log_write('check_split_follow', 'check_lines:' || p_line_id::text, to_jsonb(v_line),
    jsonb_build_object('line', (select to_jsonb(l) from public.check_lines l where l.id = p_line_id),
                       'splits', (select coalesce(jsonb_agg(to_jsonb(l) order by l.pay_group), '[]'::jsonb) from public.check_lines l where l.split_src_line_id = p_line_id)), v_line.store_id);
end
$function$;
revoke all on function public.check_split_follow(uuid, uuid) from public, anon, authenticated, service_role;


-- ═══ 2 check_line_split（新・RPC） ═══
CREATE OR REPLACE FUNCTION public.check_line_split(p_line_id uuid, p_parts jsonb, p_accept_change boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0357（便 B・相談役 12/19 15:38 の 3・案ア・12/21 の作り直し＝分けるのは人数の行だけ）: p_parts＝分けた後の会計ごとの数（例 {"A":1,"B":1}）。元の行（p_line_id か、その分けた元）と分けた行の数の和に等しいこと。
--   元の行の会計は 1 以上残す（'split keep one'）。数が 0 の会計の分けた行は消す。戻す＝元の会計に全部。
--   分けられる行：人数単位のセット・延長・VIP の行だけ（check_line_set_qty と同じ見方）。商品・自由入力は 'bad line'（商品バックの配りが動くため・相談役 12/19 17:39 の 3）。途中で帰った方へ写した行と割引の行は 'bad line'。
--   入金のある会計（元の行の会計・数が変わる会計）は 'group paid'。分けると伝票の合計が変わる時（会計ごとの丸め）は p_accept_change が true の時だけ通す（v_allow_change が false なら必ず断る＝問い 1 の ①）。
declare
  v_line record; v_src record; v_chk record; v_org uuid; v_mode text; v_unit text;
  v_allow_change constant boolean := true;   -- ★問い 1：②（変わる額を窓に出して［決める］で通す）＝true・①（断る）＝false
  v_fam int; v_sum int := 0; v_tb int; v_ta int; v_before jsonb; v_res jsonb; v_sort int;
  k text; v text; n int; v_cur int; v_child record; v_srcg text;
begin
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_line_split');
  select * into v_line from public.check_lines where id = p_line_id;
  if v_line.id is null or v_line.org_id <> v_org then raise exception 'forbidden'; end if;
  select * into v_chk from public.checks where id = v_line.check_id for update;   -- 入金（check_pay）・反映と同時に走らない
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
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
  perform public.assert_cast_register_level2();
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  -- 自動の店は先に反映（セットの行の今の数にそろえてから数える）
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if v_mode = 'auto' and not public.check_group_paid(v_chk.id, 'A') then perform public.check_time_charge_apply(v_chk.id); end if;
  select * into v_src from public.check_lines where id = coalesce((select l.split_src_line_id from public.check_lines l where l.id = p_line_id), p_line_id);
  if v_src.id is null or v_src.check_id <> v_chk.id then raise exception 'bad line'; end if;
  if v_src.leave_src_line_id is not null then raise exception 'bad line'; end if;   -- 途中で帰った方へ写した行は分けない
  v_unit := case when v_src.fee_kind = 'set' then coalesce(v_chk.set_unit, v_chk.time_per)
                 when v_src.fee_kind = 'extension' then coalesce(v_chk.ext_unit, v_chk.time_per)
                 when v_src.fee_kind = 'vip_charge' and coalesce(v_src.time_auto, false) then v_chk.vip_charge_unit
                 when v_src.fee_kind = 'vip_charge' then v_chk.vip_ext_snap->>'unit' end;   -- ★12/21: 商品・自由入力（料金の種類なし）は人数の行ではない＝'bad line'
  if v_unit is distinct from 'person' then raise exception 'bad line'; end if;
  v_srcg := coalesce(v_src.pay_group, 'A');
  v_fam := v_src.qty + coalesce((select sum(c.qty) from public.check_lines c where c.split_src_line_id = v_src.id), 0)::int;
  if v_fam < 2 then raise exception 'bad split'; end if;   -- 数量 1 の物は分けない（金額で割る形は作らない＝Agoora 12/19 14:39 の 1）
  -- p_parts の形：{"A".."F": 0 以上の整数}・和＝v_fam・元の会計は 1 以上
  if p_parts is null or jsonb_typeof(p_parts) <> 'object' then raise exception 'bad split'; end if;
  for k, v in select e.key, e.value::text from jsonb_each(p_parts) e loop
    if k !~ '^[A-F]$' or v !~ '^[0-9]+$' then raise exception 'bad split'; end if;
    v_sum := v_sum + v::int;
  end loop;
  if v_sum <> v_fam then raise exception 'bad split'; end if;
  if coalesce((p_parts->>v_srcg)::int, 0) < 1 then raise exception 'split keep one'; end if;
  -- 入金のある会計：元の会計と、数が変わる会計
  if public.check_group_paid(v_chk.id, v_srcg) then raise exception 'group paid'; end if;
  for k in select g from unnest(array['A', 'B', 'C', 'D', 'E', 'F']) g loop
    continue when k = v_srcg;
    v_cur := coalesce((select sum(c.qty) from public.check_lines c where c.split_src_line_id = v_src.id and c.pay_group = k), 0)::int;
    if v_cur <> coalesce((p_parts->>k)::int, 0) and public.check_group_paid(v_chk.id, k) then raise exception 'group paid'; end if;
  end loop;
  perform public.check_recalc(v_chk.id);
  select c.total into v_tb from public.checks c where c.id = v_chk.id;
  v_before := jsonb_build_object('src', to_jsonb(v_src), 'splits', (select coalesce(jsonb_agg(to_jsonb(l) order by l.pay_group), '[]'::jsonb) from public.check_lines l where l.split_src_line_id = v_src.id), 'total', v_tb);
  select coalesce(max(sort_order), 0) into v_sort from public.check_lines where check_id = v_chk.id;
  for k in select g from unnest(array['A', 'B', 'C', 'D', 'E', 'F']) g loop
    continue when k = v_srcg;
    n := coalesce((p_parts->>k)::int, 0);
    select * into v_child from public.check_lines c where c.split_src_line_id = v_src.id and c.pay_group = k order by c.created_at limit 1;
    if n = 0 then
      delete from public.check_lines c where c.split_src_line_id = v_src.id and c.pay_group = k;
    elsif v_child.id is null then
      v_sort := v_sort + 1;
      insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                      back_snapshot, sort_order, time_auto, fee_kind, cast_id, block_no, tax_category, idem_key, customer_id, fee_rate, all_in, split_src_line_id)
      values (v_src.org_id, v_src.store_id, v_src.check_id, v_src.product_id, v_src.kind, k, v_src.name_snapshot, v_src.unit_price_snapshot, n, v_src.unit_price_snapshot * n,
              v_src.back_snapshot, v_sort, false, v_src.fee_kind, v_src.cast_id, null, v_src.tax_category, md5('split:' || v_src.id::text || ':' || k)::uuid, v_src.customer_id, v_src.fee_rate, v_src.all_in, v_src.id);
    elsif v_child.qty <> n then
      update public.check_lines set qty = n, line_total = unit_price_snapshot * n where id = v_child.id;
    end if;
  end loop;
  update public.check_lines set qty = (p_parts->>v_srcg)::int, line_total = unit_price_snapshot * (p_parts->>v_srcg)::int where id = v_src.id;
  if v_src.fee_kind = 'set' and coalesce(v_src.time_auto, false) and v_mode = 'auto' and not public.check_group_paid(v_chk.id, 'A') then
    perform public.check_time_charge_apply(v_chk.id);   -- 反映が「人数 − 分けた人数」で数え直しても同じ数になる（ここで確かめる形）
  end if;
  perform public.check_recalc(v_chk.id);
  select c.total into v_ta from public.checks c where c.id = v_chk.id;
  if v_ta <> v_tb and (not v_allow_change or not coalesce(p_accept_change, false)) then
    raise exception 'total changes:%:%', v_tb, v_ta;   -- 画面は前と後の額を読んで窓に赤で出す（この文で全部が戻る）
  end if;
  v_res := jsonb_build_object('src_line_id', v_src.id, 'parts', p_parts, 'total_before', v_tb, 'total_after', v_ta, 'changed', v_ta <> v_tb,
                              'lines', (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'group', l.pay_group, 'qty', l.qty, 'total', l.line_total) order by l.pay_group), '[]'::jsonb)
                                          from public.check_lines l where l.id = v_src.id or l.split_src_line_id = v_src.id));
  perform public.audit_log_write('check_line_split', 'check_lines:' || v_src.id::text, v_before, v_res, v_chk.store_id);
  return v_res;
end
$function$;
revoke execute on function public.check_line_split(uuid, jsonb, boolean) from public, anon;
grant execute on function public.check_line_split(uuid, jsonb, boolean) to authenticated;


-- ═══ 3 check_time_charge_apply（翻訳元 0287_leave_same_minute_ext_sum.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B・変数）
  v_split_set uuid; v_split_n int := 0; v_new uuid; v_ins boolean;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B: 会計 A のセットの人数は「人数 − 分けた人数」）
  select l.id into v_split_set from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'set' and l.block_no = 0;
  v_split_n := coalesce((select sum(c.qty) from public.check_lines c where v_split_set is not null and c.split_src_line_id = v_split_set), 0)::int;
  if v_split_n > 0 and coalesce(v_chk.set_unit, v_chk.time_per) = 'person' then
    if v_units - v_split_n < 1 then raise exception 'split exceeds people'; end if;
    v_units := v_units - v_split_n;
  end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B: 会計で分けた行の元の行を消す形は先に断る（外部キーの英字にしない））
  if exists (select 1 from public.check_lines cp join public.check_lines s on s.id = cp.split_src_line_id
              where s.check_id = p_check_id and s.block_no is not null and s.block_no > v_blocks
                and ((s.time_auto and s.fee_kind = 'extension') or (not s.time_auto and s.fee_kind in ('vip_charge', 'ext_shimei')))) then
    raise exception 'split copied';
  end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B: 分けた行のあるセットの行は消さない）
    if v_split_n > 0 then raise exception 'split copied'; end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B: 同じ所の会計で分けた行）
          if exists (select 1 from public.check_lines cp join public.check_lines s on s.id = cp.split_src_line_id
                      where s.check_id = p_check_id and s.time_auto and s.fee_kind = 'extension' and s.block_no = v_k) then
            raise exception 'split copied';
          end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B・問い 3: 新しく付いたブロックは分けた割合で各会計へ）
--★元         on conflict (check_id, fee_kind, block_no) where time_auto do nothing;
        on conflict (check_id, fee_kind, block_no) where time_auto do nothing
        returning id into v_new;
        if v_new is not null and v_split_n > 0 then perform public.check_split_follow(v_new, v_split_set); end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B・問い 3: 行が無くて今作った時だけ分ける（もう付いた行は動かさない＝0283））
--★元                name_snapshot       = excluded.name_snapshot;
               name_snapshot       = excluded.name_snapshot
        returning id, (xmax = 0) into v_new, v_ins;
        if v_ins and v_split_n > 0 then perform public.check_split_follow(v_new, v_split_set); end if;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B・問い 3: VIP 料金（延長）も分けた割合で）
      if v_vx_id is not null and v_split_n > 0 then perform public.check_split_follow(v_vx_id, v_split_set); end if;
-- ★0357 ここまで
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
  -- ★0287（束 E-2 版 2 の b・相談役 12/8 夜）: 返りの延長の額＝この伝票の fee_kind='extension' の行の line_total の和（全部の会計＝会計 A の自動の行・途中でお帰りの方の会計へ写した行・先払いの行・居続けた分の行）。
  --   セットの額（0286）と同じ形＝レジの 1 行「セット ¥X ＋ 延長 ¥Y ＝ 合計 ¥Z」が時間の行の全部の和になる。行を作る・消す所は変えない。
  select coalesce(sum(l.line_total), 0)::int into v_ext_c from public.check_lines l
   where l.check_id = p_check_id and l.fee_kind = 'extension';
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

-- ═══ 4 check_line_set_group（翻訳元 0281_leave_early_583.sql・本文は写し・足した所は ★0357 の塊） ═══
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

-- ★0357 ここから（便 B: 会計で分けた行は分ける窓で動かす）
  if v_line.split_src_line_id is not null or exists (select 1 from public.check_lines c where c.split_src_line_id = p_line_id) then raise exception 'split line'; end if;
-- ★0357 ここまで
  v_before := to_jsonb(v_line);
  update public.check_lines set pay_group = p_group where id = p_line_id;
  perform public.check_recalc(v_line.check_id);
  perform public.audit_log_write('check_line_set_group', 'check_lines:' || p_line_id::text,
    v_before, (select to_jsonb(l) from public.check_lines l where l.id = p_line_id),
    v_chk.store_id);
end $function$;

-- ═══ 5 check_remove_line（翻訳元 0281_leave_early_583.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B・変数（この行から会計で分けた行））
  v_splits jsonb;
-- ★0357 ここまで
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
-- ★0357 ここから（便 B: 分けた行（子）は分ける窓で戻す・分けた先の会計に入金があれば断る・反映が作る行は断る・無ければ分けた行ごと消す）
  if v_line.split_src_line_id is not null then raise exception 'split line'; end if;
  if exists (select 1 from public.check_lines l where l.split_src_line_id = p_line_id and public.check_group_paid(v_chk.id, coalesce(l.pay_group, 'A'))) then
    raise exception 'group paid';
  end if;
  if (coalesce(v_line.time_auto, false) or v_line.block_no is not null) and exists (select 1 from public.check_lines l where l.split_src_line_id = p_line_id) then
    raise exception 'split line';
  end if;
  select coalesce(jsonb_agg(to_jsonb(l) order by l.sort_order), '[]'::jsonb) into v_splits from public.check_lines l where l.split_src_line_id = p_line_id;
-- ★0357 ここまで
  select coalesce(jsonb_agg(to_jsonb(l) order by l.sort_order), '[]'::jsonb) into v_copies from public.check_lines l where l.leave_src_line_id = p_line_id;
  delete from public.bottle_keeps where check_line_id = p_line_id and status = 'pending';   -- ★0191（M-30）: 行を消すと pending のキープも消す（active は残す＝開栓済み）
-- ★0357 ここから（便 B: 分けた行も同じ文で消す）
--★元   delete from public.check_lines where id = p_line_id or leave_src_line_id = p_line_id;   -- ★0281（裁定596）: 写した行も同じ文で（参照の NO ACTION は文の終わりで見る）
  delete from public.check_lines where id = p_line_id or leave_src_line_id = p_line_id or split_src_line_id = p_line_id;
-- ★0357 ここまで
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_remove_line', 'check_lines:' || p_line_id::text,
-- ★0357 ここから（便 B: 監査に分けた行（split_copies）を足す（無い時は今と同じ形））
--★元     to_jsonb(v_line) || case when jsonb_array_length(v_copies) > 0 then jsonb_build_object('leave_copies', v_copies) else '{}'::jsonb end, null, v_chk.store_id);   -- ★0281（裁定596）: 写した行が無い時は今と同じ監査
    to_jsonb(v_line) || case when jsonb_array_length(v_copies) > 0 then jsonb_build_object('leave_copies', v_copies) else '{}'::jsonb end
      || case when jsonb_array_length(v_splits) > 0 then jsonb_build_object('split_copies', v_splits) else '{}'::jsonb end, null, v_chk.store_id);   -- ★0281（裁定596）: 写した行が無い時は今と同じ監査
-- ★0357 ここまで
end $function$;

-- ═══ 6 check_set_people（翻訳元 0283_started_at_people_583.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B・変数）
  v_split_n int := 0;
-- ★0357 ここまで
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

-- ★0357 ここから（便 B・問い 2: 人数を、会計で分けたセットの人数より少なく（会計 A に 1 名も残らない形に）はしない）
  v_split_n := coalesce((select sum(c.qty) from public.check_lines c join public.check_lines s on s.id = c.split_src_line_id
                          where s.check_id = p_check_id and s.time_auto and s.fee_kind = 'set' and s.block_no = 0), 0)::int;
  if v_split_n > 0 and coalesce(p_people, 1) - v_split_n < 1 then raise exception 'split exceeds people'; end if;
-- ★0357 ここまで
  v_before := to_jsonb(v_chk);
  v_rleft := coalesce((select sum(lv.n) from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'record'), 0)::int;   -- ★0281（束 E・裁定583）（E-Q3・決まった事）: 打ち間違いの直しでも、帰った人のセットと入店の VIP チャージは残す（帰った人が無い伝票は 0＝今のまま）

  -- ★0283（束 E-2・12/8 の人数の決め＝相談役の夜便の 1）: 卓の −＋ は今居る人数だけを変える。もう付いた行（セット・合流セット・入店の VIP チャージ・延長・VIP 料金（延長））は動かさない＝この後に付く延長に効く。
  --   前の作り（0097 R2-7b・0173 裁定386・0130）：セットの時間の中はセットの行を今の人数で引き直し（自動の店は反映・手動の店はここ）・セットの後の＋は合流セット（join_mode）・VIP チャージも追随。
  --   今の作り：① 自動の店は前の人数で反映（終わったブロックと進んでいるブロックの行を前の人数で付ける）② 人数を書く ③ 人数が変わればセットを凍結（set_frozen＝反映がセットの行を引き直さない）。
  --   合流でセットを足すのは check_people_join（画面の「＋」の窓「セットを足しますか」）。行ごとの人数の打ち間違いは check_line_set_qty（セットの行と延長の行）。
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if v_mode = 'auto' then
    perform public.check_time_charge_apply(p_check_id);
  end if;
  update public.checks set people = p_people,
                           set_frozen = case when p_people is distinct from v_chk.people then true else set_frozen end
   where id = p_check_id;
  if v_mode = 'auto' then
    perform public.check_time_charge_apply(p_check_id);
  end if;
  perform public.check_recalc(p_check_id);

  perform public.audit_log_write('check_set_people', 'checks:' || p_check_id::text,
    v_before, (select to_jsonb(c) from public.checks c where c.id = p_check_id),
    v_chk.store_id);
end $function$;

-- ═══ 7 check_line_set_qty（翻訳元 0290_line_qty_ext_round.sql・本文は写し・足した所は ★0357 の塊） ═══
CREATE OR REPLACE FUNCTION public.check_line_set_qty(p_line_id uuid, p_qty integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0290（束 E-3 版 2・相談役 12/8 夜「束 E-3 の前に入れる物」＝案 2）: 新しい版の伝票（ext_rule_ver=2）で延長の回に結ばれた行（回の延長料金の行・VIP 料金（延長）の行・その行から途中でお帰りの方の会計へ写した行）の人数を直した時は、
--   回の記録（check_extensions）の revision を 1 つ上げ、監査の前後に回の行を入れる（回の単価・割合・延長指名料の行は人数に依らない＝動かさない）。前の版の伝票と、回に結ばれていない行は今のまま（返りも今のまま）。
-- ★0286: 対象に人数単位の VIP の行（入店の VIP チャージ・VIP 料金（延長））を足した。
-- ★0283（束 E-2・12/8 の人数の決め）: セットの行と延長の行の「人数を直す」＝その行だけ（ほかの行と伝票の人数は動かさない）。
--   対象：fee_kind が set（セット・合流セット）か extension（延長）の行で、伝票の単位が人数単位（セット＝set_unit・延長＝ext_unit）の物。ほかは 'bad line'。
--   断り：行の会計に入金がある＝'group paid'（会計ごと・0281 と同じ）／open でない＝'not open'／1〜50 名の外＝'bad qty'。
--   自動の行（time_auto）：セットの行は伝票のセットを凍結（set_frozen＝反映が引き直さない）・延長の行は反映がもう付いた行の人数を動かさない（0283 の反映）＝直した人数が残る。監査に前後。
declare
  v_line record; v_chk record; v_org uuid; v_before jsonb; v_unit text;
  v_ext_id uuid; v_ext_before jsonb;   -- ★0290: 結ばれた延長の回（新しい版の伝票だけ）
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
-- ★0357 ここから（便 B: 分けた行（元の行も）は分ける窓で直す）
  if v_line.split_src_line_id is not null or exists (select 1 from public.check_lines c where c.split_src_line_id = p_line_id) then raise exception 'split line'; end if;
-- ★0357 ここまで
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
  -- ★0290（案 2）: 新しい版の伝票で、この行（か、この行の写す元の行）が active の延長の回に結ばれていれば、その回をつかむ（取消の済んだ回の行は取消の時に消えている）
  if coalesce(v_chk.ext_rule_ver, 1) = 2 then
    select e.id, to_jsonb(e) into v_ext_id, v_ext_before from public.check_extensions e
     where e.check_id = v_chk.id and e.status = 'active'
       and (e.line_id = p_line_id or e.vip_line_id = p_line_id
            or (v_line.leave_src_line_id is not null and (e.line_id = v_line.leave_src_line_id or e.vip_line_id = v_line.leave_src_line_id)))
     order by e.mode, e.seq limit 1 for update;
  end if;
  update public.check_lines set qty = p_qty, line_total = unit_price_snapshot * p_qty where id = p_line_id;
  if v_ext_id is not null then
    update public.check_extensions set revision = revision + 1 where id = v_ext_id;   -- ★0290: 訂正（check_ext_correct）と同じく版を 1 つ上げる＝回の履歴に人数の直しが残る
  end if;
  if v_line.fee_kind = 'set' and coalesce(v_line.time_auto, false) then
    update public.checks set set_frozen = true where id = v_chk.id;
  end if;
  perform public.check_recalc(v_chk.id);
  perform public.audit_log_write('check_line_set_qty', 'check_lines:' || p_line_id::text,
    case when v_ext_id is null then v_before else v_before || jsonb_build_object('extension', v_ext_before) end,   -- ★0290: 回に結ばれた行は回の前後も（結ばれていない行は今と同じ形）
    (select to_jsonb(l) from public.check_lines l where l.id = p_line_id)
      || case when v_ext_id is null then '{}'::jsonb else jsonb_build_object('extension', (select to_jsonb(e) from public.check_extensions e where e.id = v_ext_id)) end, v_chk.store_id);
  return jsonb_build_object('line_id', p_line_id, 'qty', p_qty, 'qty_before', v_line.qty, 'changed', true);
end
$function$;

-- ═══ 8 check_move_seat（翻訳元 0307_leave_prepay_y.sql・本文は写し・足した所は ★0357 の塊） ═══
CREATE OR REPLACE FUNCTION public.check_move_seat(p_check_id uuid, p_to_seat_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_chk record; v_seat record; v_before jsonb;
  v_org uuid;  -- ★0057(2)
  -- ★0182（裁定427）: 席種が変わる移動の料金
  v_from record; v_st record; v_paid int; v_ext_n int; r_set record; r_vip record; v_sline record; v_delta int := 0;
  v_rate_old int; v_rate_new int; v_pre jsonb; v_g record; v_bx int; v_disc int; v_base int; v_moved boolean := false;
  v_ext_menu jsonb; v_dow2 int; v_bm2 int; v_settings2 jsonb; v_cutoff2 text; v_cut2 int; v_rule_name text; v_vname text; v_vid uuid; v_vunits int;
  v_from_kind text; v_to_kind text; v_snap_before jsonb; v_eline record; v_vip_ext int;
  v_pick jsonb;  -- ★0187（便 EXT）: 再凍結したメニューから今の時刻の行
  v_xrec jsonb; v_xn int; v_xm int;   -- ★0280（裁定568-9・514-4）: 回の記録の直し
  v_d2 int; v_blk int; v_keep_len boolean; v_new_rule uuid; v_new_fee int; v_new_min int; v_new_unit text; v_kfee int; v_keu int;  -- ★0242（裁定511-19・514-4）: 下へ移すとき
  v_vx_timing text; v_vx_amount int; v_vx_units int; v_vx_id uuid; v_vx_d int;  -- ★332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  perform public.assert_on_duty('check_move_seat');   -- ★0190（裁定436 ①a）: 打刻ゲート＝当日の出勤打刻（店長以上は免除＝audit 'off_duty_exempt'・店設定 duty_gate=false は不問）
  if p_to_seat_id is null then raise exception 'bad seat'; end if;
  select * into v_chk from public.checks where id = p_check_id;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.id is null or v_chk.org_id <> v_org then raise exception 'forbidden'; end if;
  if (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_chk.store_id = public.auth_store_id())
          or (public.auth_role() = 'staff' and v_chk.store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (public.auth_role() = 'cast' and v_chk.store_id = public.auth_store_id() and public.auth_cast_check_allowed(p_check_id)   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（B1/B2 を kiosk に出す＝確定⑦）
          or (v_chk.store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
-- ★0357 ここから（便 B: 席を移すと元の行の単価だけが変わる＝分けた行を戻してから移す）
  if exists (select 1 from public.check_lines c where c.check_id = p_check_id and c.split_src_line_id is not null) then raise exception 'split line'; end if;
-- ★0357 ここまで
  -- ★裁定(c): 移動先 seats 行ロック（占有取得の直列化・一次防御）
  select s.id, s.org_id, s.store_id, s.is_active, s.kind into v_seat  -- ★0182: +kind
    from public.seats s where s.id = p_to_seat_id
    for update;
  if v_seat.id is null or v_seat.org_id <> v_org then raise exception 'forbidden'; end if;
  if v_seat.store_id <> v_chk.store_id then raise exception 'bad seat'; end if;
  if not v_seat.is_active then raise exception 'inactive seat'; end if;
  if p_to_seat_id = v_chk.seat_id then raise exception 'same seat'; end if;
  -- 占有チェック（ロック下＝コミット済み状態が確定）: 主席 open ∪ 追加席（自伝票の追加席も含めて拒否＝
  -- 主席との入替は「解除→移動」の2手・org 非限定＝物理占有はより厳しく見る）
  if exists (select 1 from public.checks where seat_id = p_to_seat_id and status = 'open') then
    raise exception 'seat occupied';
  end if;
  if exists (select 1 from public.check_seats where seat_id = p_to_seat_id) then
    raise exception 'seat occupied';
  end if;
  select s.kind into v_from from public.seats s where s.id = v_chk.seat_id;  -- ★0182: 移動元の席種
  -- ★#154（裁定427 ②③・Agoora 確定 10/26 ①）: 自動延長の店は、席種が変わる移動（入金なし）の前に、移す時点までの時間料金を行にする（check_set_people と同じ呼び方）。
  --   自動延長の店の延長の行は「時間の反映」（会計タブを開いた時）にだけ出来る＝行が無いまま VIP へ移すと、下の ① が延長中なのにセットの行を VIP の額に差し替え、後の反映が過ぎたブロックまで VIP の単価・VIP のサ率で作っていた（多く請求）。
  --   先に反映すれば：終わったブロックの行は移す前の席の額で凍結・③ の旧率の母数に入る・延長指名料（自動）も移す前の席種の額・② は延長の行があるのでセットの行を変えない（移した時に進行中の行から移動先の額）。
  --   席を書き換える前に呼ぶ（反映は伝票の今の席の席種で延長指名料を引く）。入金のある卓は呼ばない（反映は 'has payments' で止まる＝⑤ 不変・移動は今までどおり通す）。手動の店は呼ばない（延長は手で足した行だけ）。
  if coalesce(v_from.kind, '卓') is distinct from coalesce(v_seat.kind, '卓')
     and not public.check_group_paid(p_check_id, 'A')   -- ★0280（案ウ・427 ⑤ の読み替え）: 会計 A に入金のある卓だけ反映を呼ばない
     and (select s.time_mode from public.stores s where s.id = v_chk.store_id) = 'auto' then
    perform public.check_time_charge_apply(p_check_id);
    select * into v_chk from public.checks where id = p_check_id;   -- 読み直す（反映で合計が動く＝下の監査の before と料金の計算は反映の後の値）
  end if;
  v_before := to_jsonb(v_chk);
  begin
    update public.checks set seat_id = p_to_seat_id where id = p_check_id;
  exception when unique_violation then
    -- backstop（checks_one_open_per_seat）＝ロック迂回経路が万一あっても二重主席は構造不能
    raise exception 'seat occupied';
  end;
  perform public.audit_log_write('check_move_seat', 'checks:' || p_check_id::text, v_before,
    (select to_jsonb(ch) from public.checks ch where ch.id = p_check_id), v_chk.store_id);

  -- ═══ ★0182（裁定427・C2-23）: 席種が変わるときの料金 ═══
  --   ⑤ 入金済みの卓は不変（裁定424 と同じ）／同種間＝不変／④ 下位へ＝VIP 料金の行は残す（返金しない）＝サ率だけ移動時点から新しい率。
  --   ③ サ率＝stores.service_rate_by_seat（0175 ★11・seats.kind がキー・小文字も可・無ければ店の率）を移動時点から。移動前に確定した行は旧率のまま
  --      ＝pay_group ごとに「移動時点の母数（割引後・手数料行を除く）」と「その母数×旧率」を checks.service_pre に凍結し、check_group_due が凍結額＋増分×新率で計算する。
  --   ① 上位へ（セット中＝延長行なし）＝通常セット行を VIP セット料金（pricing_resolve_core 'set'・seat_kind VIP・入店時刻で解決）の行に差し替える（置換・qty 据え置き）。
  --   ② 上位へ（延長中）＝入店時のセット行は変えない。移動した延長行（最後の延長行）から VIP 料金＝VIP 用の延長パターン（seat_kind VIP）があればそれ・無ければ 通常延長額＋（VIP セット−通常セット）（Agoora 確定 10/26 ①）。延長パターンも移動時点で再凍結＝以後の延長（check_extension_add）も VIP 額。
  --      VIP チャージ（vip_charge・入店 1 回）がまだ無ければ check_open と同じ形で 1 行（額>0 のみ）。
  v_from_kind := coalesce(v_from.kind, '卓'); v_to_kind := coalesce(v_seat.kind, '卓');
  select count(*) into v_paid from public.payments where check_id = p_check_id and pay_group = 'A' and leave_id is null;   -- ★Y（案 Y・12/9）: 先払い（leave_id あり）は数えない（上の check_group_paid と同じ）   -- ★0280（案ウ・427 ⑤ の読み替え）: 会計 A の入金だけを見る（B〜F の入金＝途中で帰るお客様の分は席の料金を止めない）
  if v_from_kind is distinct from v_to_kind and v_paid = 0 then
    select * into v_st from public.stores where id = v_chk.store_id;
    v_rate_old := v_chk.service_rate;
    v_rate_new := coalesce(nullif(trim(v_st.service_rate_by_seat->>v_to_kind), '')::int,
                           nullif(trim(v_st.service_rate_by_seat->>lower(v_to_kind)), '')::int,
                           v_st.service_rate);
    if v_rate_new < 0 or v_rate_new > 100 then v_rate_new := v_st.service_rate; end if;
    -- ③ 旧率の凍結（pay_group ごと・2 回目以降の移動は前回の凍結分に増分だけ足す）
    if v_rate_new is distinct from v_rate_old then
      v_pre := coalesce(v_chk.service_pre, '{}'::jsonb);
      for v_g in select distinct pay_group from public.check_lines where check_id = p_check_id loop
        select coalesce(sum(line_total) filter (where kind <> 'discount' and fee_kind is distinct from 'pay_fee' and not all_in), 0)::int,   -- ★0210: 込みの行はサ料の母数に入れない（check_group_due と同じ）
               coalesce(sum(line_total) filter (where kind = 'discount' and fee_kind is distinct from 'pay_discount_total'), 0)::int   -- ★0187（便 CASH）: 「合計から」の割引はサ料の母数に入れない
          into v_bx, v_disc
          from public.check_lines where check_id = p_check_id and pay_group = v_g.pay_group;
        if v_g.pay_group = 'A' then
          v_bx := v_bx + coalesce((select sum(r.amount) from public.check_referrals r where r.check_id = p_check_id and r.burden = 'customer'), 0)::int;
        end if;
        v_base := greatest(0, v_bx - v_disc);
        v_pre := v_pre || jsonb_build_object(v_g.pay_group, jsonb_build_object(
          'amount', coalesce((v_pre->v_g.pay_group->>'amount')::int, 0)
                    + round(greatest(0, v_base - coalesce((v_pre->v_g.pay_group->>'base')::int, 0)) * v_rate_old / 100.0)::int,
          'base', v_base));
      end loop;
      update public.checks set service_rate = v_rate_new, service_pre = v_pre where id = p_check_id;
      v_moved := true;
    end if;
    -- ①② 上位へ（VIP）
    if v_to_kind = 'VIP' then
      select * into r_set from public.pricing_resolve_core(v_chk.store_id, v_chk.started_at, 'set', 'VIP', null, v_chk.category_id);
      select count(*) into v_ext_n from public.check_lines where check_id = p_check_id and fee_kind = 'extension';
      if r_set.rule_id is not null and r_set.amount is not null then
        v_delta := case when coalesce(v_chk.first_visit, false) then 0 else greatest(0, r_set.amount - coalesce(v_chk.set_fee, 0)) end;   -- ★0210（相談役 11/25）: 初回の卓は差額を延長に足さない
        if v_ext_n = 0 and not coalesce(v_chk.first_visit, false) then   -- ★0210: 初回の卓はセットを VIP のセットに差し替えない（初回の約束の額を守る）
          select * into v_sline from public.check_lines
           where check_id = p_check_id and time_auto and fee_kind = 'set' and block_no = 0 limit 1;
          if v_sline.id is not null then
            select r.name into v_rule_name from public.pricing_rules r where r.id = r_set.rule_id;
            v_snap_before := to_jsonb(v_sline);
            update public.check_lines
               set unit_price_snapshot = r_set.amount, line_total = r_set.amount * qty,
                   name_snapshot = 'セット料金(' || coalesce(r_set.duration_min, v_chk.set_min) || '分)'
             where id = v_sline.id;
            update public.checks set set_fee = r_set.amount, set_rule_id = r_set.rule_id, set_rule_name = v_rule_name where id = p_check_id;
            perform public.audit_log_write('check_move_seat_set_line', 'check_lines:' || v_sline.id::text, v_snap_before,
              (select to_jsonb(l) from public.check_lines l where l.id = v_sline.id), v_chk.store_id);
            v_moved := true;
          end if;
        end if;
      end if;
      -- ② 延長パターンの再凍結（check_open の ext_menu_snap と鏡像・seat_kind VIP・区分＝伝票の凍結値・時刻＝今）
      select b.biz_dow, b.biz_min into v_dow2, v_bm2 from public.biz_minutes_of(v_chk.store_id, now()) b;
      v_settings2 := coalesce(v_st.settings_json, '{}'::jsonb);
      v_cutoff2 := coalesce(nullif(trim(v_settings2->>'biz_cutoff_hm'), ''), '06:00');
      v_cut2 := split_part(v_cutoff2, ':', 1)::int * 60 + split_part(v_cutoff2, ':', 2)::int;
      -- ★0187（便 EXT）: VIP 用の延長パターンを時間帯を問わず全行（band つき）＝check_open と同じ部品（ext_menu_build・p_vip_only）
      v_ext_menu := public.ext_menu_build(v_chk.store_id, 'VIP', v_chk.category_id, now(), v_chk.ext_min, v_chk.time_per, true);
      v_pick := coalesce(public.ext_menu_pick(v_ext_menu, v_bm2, null, null), v_ext_menu->0);   -- ★0187: 既定＝今の時刻の時間帯に合う行（無ければ先頭＝従来）
      if jsonb_array_length(v_ext_menu) > 0 then
        update public.checks
           set ext_menu_snap = v_ext_menu,
               ext_rule_id = (v_pick->>'rule_id')::uuid,   -- ★0187: 今の時刻の行（従来＝先頭）
               ext_fee = (v_pick->>'amount')::int,
               ext_min = coalesce((v_pick->>'duration_min')::int, ext_min)
         where id = p_check_id;
        v_moved := true;
        v_vip_ext := (v_pick->>'amount')::int;   -- ★0187
      elsif v_delta > 0 then
        v_vip_ext := coalesce(v_chk.ext_fee, 0) + v_delta;
        update public.checks
           set ext_fee = ext_fee + v_delta,
               ext_menu_snap = (select coalesce(jsonb_agg(m.value || jsonb_build_object(
                                  'amount', (m.value->>'amount')::int + v_delta,
                                  'label', '延長 ' || (m.value->>'duration_min') || '分 ¥' || ((m.value->>'amount')::int + v_delta))), '[]'::jsonb)
                                 from jsonb_array_elements(coalesce(ext_menu_snap, '[]'::jsonb)) m)
         where id = p_check_id;
        v_moved := true;
      end if;
      -- ★Agoora 確定 10/26 ①: 延長中の移動＝移動した時点の延長行（最後の延長行）を VIP 額に置き換える（セット行は不変・それより前の延長行も不変）
      if v_ext_n > 0 and v_vip_ext is not null then
        select * into v_eline from public.check_lines
         where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
        -- ★#154: 自動延長のブロックの行は、進行中のブロックだけ VIP 額にする。終わったブロックの行（区切りちょうどの 1 分に移すと「最後の延長行」がこれになる）は移す前の席の額のまま
        --   ＝② 移動した延長行から VIP（下へ移す枝＝0242 の「今のブロックの行だけ」と同じ見方・経過の数え方は check_time_charge_apply と同じ）。手で足した延長の行（block_no が空）は前と同じ
        if v_eline.id is not null and v_eline.unit_price_snapshot < v_vip_ext
           and not (coalesce(v_eline.time_auto, false) and v_eline.block_no is not null
                    and greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int) >= v_chk.set_min + v_eline.block_no * v_chk.ext_min) then
          v_snap_before := to_jsonb(v_eline);
          update public.check_lines set unit_price_snapshot = v_vip_ext, line_total = v_vip_ext * qty, name_snapshot = name_snapshot || '（VIP）' where id = v_eline.id;
          perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
            (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
          v_moved := true;
        end if;
      end if;
      -- VIP チャージ（入店 1 回の行）＝無ければ 1 行（check_open と同じ形）
      select * into r_vip from public.pricing_resolve_core(v_chk.store_id, now(), 'vip_charge', 'VIP', null, v_chk.category_id);
      if r_vip.rule_id is not null and r_vip.amount is not null
         and not exists (select 1 from public.check_lines where check_id = p_check_id and fee_kind = 'vip_charge') then
        v_vunits := case when coalesce(r_vip.billing_unit, v_chk.time_per) = 'person' then coalesce(v_chk.people, 1) else 1 end;
        if r_vip.amount * v_vunits > 0 then
          select r.name into v_vname from public.pricing_rules r where r.id = r_vip.rule_id;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, block_no)
          values (v_org, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  coalesce(v_vname, 'VIPチャージ'), r_vip.amount, v_vunits, r_vip.amount * v_vunits,
                  null, 2, true, 'vip_charge', 0)
          returning id into v_vid;
          update public.checks set vip_charge_fee = r_vip.amount, vip_charge_unit = coalesce(r_vip.billing_unit, v_chk.time_per) where id = p_check_id;
          perform public.audit_log_write('check_move_seat_vip_line', 'check_lines:' || v_vid::text, null,
            (select to_jsonb(l) from public.check_lines l where l.id = v_vid), v_chk.store_id);
          v_moved := true;
        end if;
      end if;
      -- ★332（裁定408 追補1・裁定427 ②・Agoora 2026-11-29）: VIP へ移した伝票の VIP 料金の「延長 1 回あたり」を、移した時点で凍結（checks.vip_ext_snap・from＝今＝移した時点の延長から）。
      --   足すのは次の全部がそろうときだけ：VIP 料金のルールが当たる・「セットごと」・延長 1 回あたりの額が 0 より大きい・VIP 用の延長パターンが無い（上の v_ext_menu が空）・
      --   上で延長の額に差額（VIP のセット − 通常のセット）を乗せていない（v_delta = 0）。
      --   VIP 用の延長パターンがある＝延長の額がもう VIP の額＝重ねない。差額を乗せた伝票＝延長の額にもう VIP の上乗せが入っている＝重ねない（★READY の決めの問い 1：重ねる読みなら下の「and v_delta = 0」の 1 行を外す）。
      --   そろわないときは null にする（VIP → 下 → VIP と移した伝票に前の凍結を残さない）。入金のある卓・同じ席種の間はこの枝に来ない＝今のまま（⑤）。
      v_vx_amount := null;
      if r_vip.rule_id is not null then
        select r.vip_timing, r.vip_ext_amount into v_vx_timing, v_vx_amount from public.pricing_rules r where r.id = r_vip.rule_id;
        if (v_vx_timing = 'per_set' and coalesce(v_vx_amount, 0) > 0
            and jsonb_array_length(v_ext_menu) = 0
            and v_delta = 0
           ) is not true then
          v_vx_amount := null;
        end if;
      end if;
      if v_vx_amount is not null or v_chk.vip_ext_snap is not null then
        update public.checks
           set vip_ext_snap = case when v_vx_amount is null then null
                                   else jsonb_build_object('amount', v_vx_amount, 'unit', coalesce(r_vip.billing_unit, v_chk.time_per), 'rule_id', r_vip.rule_id, 'from', now()) end
         where id = p_check_id;
        v_moved := true;
      end if;
      -- 手動の店：移した時に進行中の延長（最後の延長の行・買った延長の時間の中）に 1 行（裁定427 ②＝移動した延長行から VIP）。同じ延長の行に 2 度は付けない（idem_key）。
      --   自動延長の店は、時間の反映（check_time_charge_apply）が from を見て、移した時に進行中のブロックから作る。
      if v_vx_amount is not null and coalesce(v_st.time_mode, '') <> 'auto' and v_ext_n > 0 then
        v_vx_d := greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int);
        select * into v_eline from public.check_lines
         where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
        if v_eline.id is not null and not coalesce(v_eline.time_auto, false) and v_vx_d < v_chk.set_min + v_ext_n * v_chk.ext_min then
          v_vx_units := case when coalesce(r_vip.billing_unit, v_chk.time_per) = 'person' then coalesce(v_chk.people, 1) else 1 end;
          v_vx_id := null;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group,
                                          name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, idem_key)
          values (v_org, v_chk.store_id, p_check_id, null, 'charge', 'A',
                  'VIP 料金（延長）', v_vx_amount, v_vx_units, v_vx_amount * v_vx_units, null,
                  (select coalesce(max(l.sort_order), 0) + 1 from public.check_lines l where l.check_id = p_check_id), false, 'vip_charge',
                  md5('vip_ext_move:' || v_eline.id::text)::uuid)
          on conflict (idem_key) where idem_key is not null do nothing
          returning id into v_vx_id;
          if v_vx_id is not null then
            perform public.audit_log_write('check_move_seat_vip_ext_line', 'check_lines:' || v_vx_id::text, null,
              (select to_jsonb(l) from public.check_lines l where l.id = v_vx_id), v_chk.store_id);
          end if;
        end if;
      end if;
    end if;
    -- ★0242（裁定511-19・514-4）: VIP から下の席へ（入金の無い卓だけ＝⑤）＝この先の延長と、移した時に進行中の延長の行を、移動先の席種の額にする（上へ移すときの ② の鏡）。
    --   移す前に終わった行（VIP のセット・終わった VIP の延長行・VIP チャージ）は変えない＝④ 返金しない。サ率は上の ③ のとおり移動時点から移動先の率。
    --   移動先の席種の延長パターンを今の時刻で再凍結（check_open と同じ部品 ext_menu_build）。パターンが無ければ店の基本の延長（stores.ext_fee・ext_rule_id は空・メニュー []）。
    --   延長の長さ（ext_min）：自動延長の店で延長に入った後（延長の行がある・セットの時間を過ぎた）は変えない＝ブロックの区切りを動かさない
    --     （区切りが変わると check_time_charge_apply がブロックを数え直し、終わったブロックの行を消す・引き直す）。額は移動先の同じ長さの行・無ければ移動先の今の行の額（1 ブロックの額）。
    --     セットの時間の中（延長の行が無い）と手動の店は移動先の長さにする（前の版と同じ）。延長の単位（ext_unit）は移動先の行に合わせる。
    if v_from_kind = 'VIP' and v_to_kind <> 'VIP' then
      select b.biz_min into v_bm2 from public.biz_minutes_of(v_chk.store_id, now()) b;
      v_d2 := greatest(0, floor(extract(epoch from (now() - v_chk.started_at)) / 60)::int);   -- 経過（完了分）＝check_time_charge_apply と同じ数え方
      select count(*) into v_ext_n from public.check_lines where check_id = p_check_id and fee_kind = 'extension';
      v_keep_len := coalesce(v_st.time_mode, '') = 'auto' and (v_ext_n > 0 or v_d2 >= v_chk.set_min);
      v_ext_menu := public.ext_menu_build(v_chk.store_id, v_to_kind, v_chk.category_id, now(), v_st.ext_min, v_chk.time_per, false);
      if jsonb_array_length(v_ext_menu) > 0 then
        v_pick := coalesce(case when v_keep_len then public.ext_menu_pick(v_ext_menu, v_bm2, null, v_chk.ext_min) end,
                           public.ext_menu_pick(v_ext_menu, v_bm2, null, null), v_ext_menu->0);
        v_new_rule := (v_pick->>'rule_id')::uuid;
        v_new_fee  := (v_pick->>'amount')::int;
        v_new_min  := case when v_keep_len then v_chk.ext_min else coalesce((v_pick->>'duration_min')::int, v_st.ext_min) end;
        v_new_unit := coalesce(v_pick->>'unit', v_chk.time_per);
      else
        v_ext_menu := '[]'::jsonb; v_new_rule := null; v_new_fee := v_st.ext_fee;
        v_new_min  := case when v_keep_len then v_chk.ext_min else v_st.ext_min end;
        v_new_unit := v_chk.time_per;
      end if;
      update public.checks
         set ext_menu_snap = v_ext_menu, ext_rule_id = v_new_rule, ext_fee = v_new_fee, ext_min = v_new_min, ext_unit = v_new_unit,
             vip_ext_snap = null   -- ★332: 下の席へ移した後の延長には VIP 料金の「延長 1 回あたり」を足さない（もう出た行は消さない＝④ 返金しない）
       where id = p_check_id;
      v_moved := true;
      -- 514-4: 移した時に進行中の延長の行も移動先の額（上へ移すときに最後の延長行を VIP 額にする 10/26 ① の鏡）。額 0 なら行を消す（額>0 のみ実体化）。
      if v_ext_n > 0 then
        v_keu := case when v_new_unit = 'person' then coalesce(v_chk.people, 1) else 1 end;
        if coalesce(v_st.time_mode, '') = 'auto' then
          -- 自動延長：今のブロック（check_time_charge_apply と同じ数え方・区切りは上で変えていない）の行だけ。終わったブロックの行は凍結のまま。
          --   額は check_time_charge_apply が進行中のブロックに付ける額と同じ（ブロックの始まりの時刻の時間帯・選んだ行・長さ＝区切り）
          v_blk := case when v_d2 <= v_chk.set_min then 0 else (v_d2 - v_chk.set_min + v_chk.ext_min - 1) / v_chk.ext_min end;
          if v_blk > 0 and v_d2 < v_chk.set_min + v_blk * v_chk.ext_min then
            select * into v_eline from public.check_lines
             where check_id = p_check_id and time_auto and fee_kind = 'extension' and block_no = v_blk;
            if v_eline.id is not null then
              v_kfee := coalesce((public.ext_menu_pick(v_ext_menu,
                          (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_chk.started_at + make_interval(mins => v_chk.set_min + (v_blk - 1) * v_chk.ext_min)) b),
                          v_new_rule, v_new_min)->>'amount')::int, v_new_fee);
              if v_new_fee = 0 then v_kfee := 0; end if;   -- check_time_charge_apply（0242 ★2）と同じ：単価 0 の伝票は 0
              v_snap_before := to_jsonb(v_eline);
              if v_kfee * v_keu > 0 then
                update public.check_lines
                   set unit_price_snapshot = v_kfee, qty = v_keu, line_total = v_kfee * v_keu, name_snapshot = regexp_replace(name_snapshot, '（VIP）$', '')
                 where id = v_eline.id;
                perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
                  (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
              else
                if exists (select 1 from public.check_lines cp where cp.leave_src_line_id = v_eline.id) then raise exception 'leave copied'; end if;   -- ★0283（束 E-2・頼み 2-b）: 写した行のある延長の行は消さない（前は外部キーの英字で断られた）
                delete from public.check_lines where id = v_eline.id;
                perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before, null, v_chk.store_id);
              end if;
            end if;
          end if;
        else
          -- 手動の店：最後の延長行（上へ移すときと同じ選び方）を、買った延長の時間の中（入店＋セット＋延長の行の数×長さ が今より後）で、移動先の額より高いときだけ
          select * into v_eline from public.check_lines
           where check_id = p_check_id and fee_kind = 'extension' order by sort_order desc, created_at desc limit 1;
          if v_eline.id is not null and not v_eline.time_auto and v_d2 < v_chk.set_min + v_ext_n * v_chk.ext_min and v_eline.unit_price_snapshot > v_new_fee then
            v_snap_before := to_jsonb(v_eline);
            if v_new_fee > 0 then
              update public.check_lines
                 set unit_price_snapshot = v_new_fee, line_total = v_new_fee * qty, name_snapshot = regexp_replace(name_snapshot, '（VIP）$', '')
               where id = v_eline.id;
              perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before,
                (select to_jsonb(l) from public.check_lines l where l.id = v_eline.id), v_chk.store_id);
            else
              if exists (select 1 from public.check_lines cp where cp.leave_src_line_id = v_eline.id) then raise exception 'leave copied'; end if;   -- ★0283（束 E-2・頼み 2-b）: 写した行のある延長の行は消さない（前は外部キーの英字で断られた）
                delete from public.check_lines where id = v_eline.id;
              perform public.audit_log_write('check_move_seat_ext_line', 'check_lines:' || v_eline.id::text, v_snap_before, null, v_chk.store_id);
            end if;
          end if;
        end if;
      end if;
    end if;
    -- ★0280（裁定568-9「514-4 を残す」・裁定525-5）: 新しい版の伝票＝回の記録の単価は check_time_charge_apply が行を作る・直す時の正。
    --   席の移動が直した延長の行（上へ＝VIP の額・下へ＝進行中の回だけ移動先の額・単価 0 なら行を消す）に、回の記録の単価を合わせる（消えた行＝line_id は外部キーで null＝単価 0）。
    --   手動の店で移した時に付けた VIP 料金（延長）の行（idem_key＝md5('vip_ext_move:' 延長の行)）は、その回の vip_line_id に結ぶ（③の取消がまとめて消す）。変わった時だけ監査。
    if coalesce(v_chk.ext_rule_ver, 1) = 2 then
      select coalesce(jsonb_agg(to_jsonb(e) order by e.mode, e.seq), '[]'::jsonb) into v_xrec from public.check_extensions e where e.check_id = p_check_id and e.status = 'active';
      update public.check_extensions e set unit_price = l.unit_price_snapshot
        from public.check_lines l
       where e.check_id = p_check_id and e.status = 'active' and l.id = e.line_id and e.unit_price is distinct from l.unit_price_snapshot;
      get diagnostics v_xn = row_count;
      update public.check_extensions e set unit_price = 0 where e.check_id = p_check_id and e.status = 'active' and e.line_id is null and e.unit_price <> 0;
      get diagnostics v_xm = row_count; v_xn := v_xn + v_xm;
      update public.check_extensions e set vip_line_id = l.id
        from public.check_lines l
       where e.check_id = p_check_id and e.status = 'active' and e.mode = 'manual' and e.vip_line_id is null and e.line_id is not null
         and l.check_id = p_check_id and l.idem_key = md5('vip_ext_move:' || e.line_id::text)::uuid;
      get diagnostics v_xm = row_count; v_xn := v_xn + v_xm;
      if v_xn > 0 then
        perform public.audit_log_write('check_move_seat_ext_record', 'checks:' || p_check_id::text, jsonb_build_object('extensions', v_xrec),
          (select jsonb_build_object('extensions', coalesce(jsonb_agg(to_jsonb(e) order by e.mode, e.seq), '[]'::jsonb)) from public.check_extensions e where e.check_id = p_check_id and e.status = 'active'), v_chk.store_id);
      end if;
    end if;
    if v_moved then
      perform public.check_recalc(p_check_id);
      perform public.audit_log_write('check_move_seat_pricing', 'checks:' || p_check_id::text,
        jsonb_build_object('from_kind', v_from_kind, 'to_kind', v_to_kind, 'service_rate', v_rate_old, 'set_fee', v_chk.set_fee, 'ext_fee', v_chk.ext_fee, 'ext_rule_id', v_chk.ext_rule_id),
        (select jsonb_build_object('service_rate', ch.service_rate, 'service_pre', ch.service_pre, 'set_fee', ch.set_fee, 'set_rule_id', ch.set_rule_id, 'ext_fee', ch.ext_fee, 'ext_rule_id', ch.ext_rule_id, 'total', ch.total,
                                   'ext_min', ch.ext_min, 'ext_unit', ch.ext_unit,   -- ★0242: 下へ移した後の延長の単価の確かめ用
                                   'vip_ext_snap', ch.vip_ext_snap)   -- ★332
           from public.checks ch where ch.id = p_check_id),
        v_chk.store_id);
    end if;
  end if;
end $function$;

-- ═══ 9 check_ext_cancel（翻訳元 0281_leave_early_583.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B: 会計で分けた延長・VIP の行のある回は、先に分ける窓で戻す（外部キーの英字にしない））
  if exists (select 1 from public.check_lines c where c.split_src_line_id in (v_ext.line_id, v_ext.vip_line_id)) then raise exception 'split copied'; end if;
-- ★0357 ここまで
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

-- ═══ 10 check_ext_correct（翻訳元 0281_leave_early_583.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B: 会計で分けた延長・VIP の行のある回は、先に分ける窓で戻す（分けた行と単価・時間がずれる））
  if exists (select 1 from public.check_lines c where c.split_src_line_id in (v_ext.line_id, v_ext.vip_line_id)) then raise exception 'split copied'; end if;
-- ★0357 ここまで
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

-- ═══ 11 check_set_started_at（翻訳元 0283_started_at_people_583.sql・本文は写し・足した所は ★0357 の塊） ═══
create or replace function public.check_set_started_at(p_check_id uuid, p_started_at timestamptz, p_idem_key uuid)
returns jsonb language plpgsql security definer set search_path = public as $function$
-- ★0283（束 E-2・裁定583 追記 1・594-c T-1〜T-4・E2-Q1／Q2／Q6／Q7＝推奨 A）: セットの始まりの時刻（checks.started_at）を直す。
--   店長以上（owner・自店の manager）だけ＝端末の腕と staff・cast は 'forbidden'（T-1・E2-Q7）。open で、伝票のどの会計にも入金が無い時だけ（'has payments'）。
--   今より先・営業日が変わる・「記録だけ」で帰った時刻より後 は 'bad started_at'（T-4）。「記録して入金」の記録がある伝票は 'has leave share'（E2-Q2）。
--   新しい版の伝票（ext_rule_ver=2）で取り消した回がある伝票は 'has ext cancel'（E2-Q1）。
--   時刻を書く → 自動の時間の行（延長・自動の延長指名料・VIP 料金（延長））と新しい版の自動の回の記録（とその回の延長指名料の行）を消す → 自動の店は反映で今の人数と check_leaves から数え直す（T-3）。
--   開卓で凍結した額は引き直さない（T-2）・手で足した行（手動の店の延長・合流セット・注文）は触らない（T-3）・セットの行は今のまま。
--   冪等（E2-Q6）：監査（action check_set_started_at）の after に idem_key と戻り。同じキーの再送は前の戻り（org と伝票の照合の後＝原則 9）。
declare
  v_org uuid := public.auth_org_id(); v_role text := public.auth_role(); v_chk public.checks; v_prev record; v_mode text;
  v_res jsonb; v_old_total int; v_old_blocks int; v_new_blocks int; v_old_ext jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  select * into v_chk from public.checks where id = p_check_id and org_id = v_org for update;
  if v_chk.id is null then raise exception 'forbidden'; end if;
  if (v_role = 'owner' or (v_role = 'manager' and v_chk.store_id = public.auth_store_id())) is not true then raise exception 'forbidden'; end if;
  if p_idem_key is null then raise exception 'bad idem key'; end if;
  select a.target, a.after_json into v_prev from public.audit_logs a
   where a.org_id = v_org and a.action = 'check_set_started_at' and a.after_json->>'idem_key' = p_idem_key::text limit 1;
  if v_prev.target is not null then
    if v_prev.target <> 'checks:' || p_check_id::text then raise exception 'bad idem key'; end if;
    return v_prev.after_json->'result';
  end if;
  perform public.assert_day_open(v_chk.store_id, public.biz_date_of(v_chk.store_id, v_chk.started_at));
  if v_chk.status <> 'open' then raise exception 'not open'; end if;
  if exists (select 1 from public.payments p where p.check_id = p_check_id) then raise exception 'has payments'; end if;
  if exists (select 1 from public.check_leaves lv where lv.check_id = p_check_id and lv.mode = 'share') then raise exception 'has leave share'; end if;
  if v_chk.ext_rule_ver = 2 and exists (select 1 from public.check_extensions e where e.check_id = p_check_id and e.status = 'cancelled') then raise exception 'has ext cancel'; end if;
-- ★0357 ここから（便 B: 時間の行を作り直す前に、会計で分けた延長・VIP・延長指名料の行があれば断る（先に分ける窓で戻す））
  if exists (select 1 from public.check_lines c join public.check_lines s on s.id = c.split_src_line_id
              where s.check_id = p_check_id and s.block_no is not null and s.fee_kind in ('extension', 'vip_charge', 'ext_shimei')) then
    raise exception 'split copied';
  end if;
-- ★0357 ここまで
  if p_started_at is null or p_started_at > now()
     or public.biz_date_of(v_chk.store_id, p_started_at) <> public.biz_date_of(v_chk.store_id, v_chk.started_at)
     or exists (select 1 from public.check_leaves lv where lv.check_id = p_check_id and lv.left_at < p_started_at) then
    raise exception 'bad started_at';
  end if;
  if p_started_at = v_chk.started_at then return jsonb_build_object('started_at_before', v_chk.started_at, 'started_at', p_started_at, 'changed', false); end if;
  v_old_total := v_chk.total;
  select count(*)::int, coalesce(jsonb_agg(jsonb_build_object('block', l.block_no, 'qty', l.qty, 'total', l.line_total) order by l.block_no), '[]'::jsonb)
    into v_old_blocks, v_old_ext from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  update public.checks set started_at = p_started_at where id = p_check_id;
  -- 自動の時間の行を消す（新しい版の回の延長指名料の行→回の記録→延長の行・自動の延長指名料・VIP 料金（延長））
  delete from public.check_lines l where l.id in (select n.line_id from public.check_ext_nominations n join public.check_extensions e on e.id = n.extension_id
                                                   where e.check_id = p_check_id and e.mode = 'auto' and n.line_id is not null);
  delete from public.check_extensions e where e.check_id = p_check_id and e.mode = 'auto';
  delete from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  delete from public.check_lines l where l.check_id = p_check_id and not l.time_auto and l.fee_kind = 'ext_shimei' and l.block_no is not null;
  delete from public.check_lines l where l.check_id = p_check_id and not l.time_auto and l.fee_kind = 'vip_charge' and l.block_no is not null
     and l.idem_key = md5('vip_ext_auto:' || p_check_id::text || ':' || l.block_no::text)::uuid;
  select s.time_mode into v_mode from public.stores s where s.id = v_chk.store_id;
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  perform public.check_recalc(p_check_id);
  select count(*)::int into v_new_blocks from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
  v_res := jsonb_build_object('started_at_before', v_chk.started_at, 'started_at', p_started_at, 'changed', true,
                              'ext_blocks_before', v_old_blocks, 'ext_blocks', v_new_blocks, 'ext_before', v_old_ext,
                              'total_before', v_old_total, 'total', (select c.total from public.checks c where c.id = p_check_id));
  perform public.audit_log_write('check_set_started_at', 'checks:' || p_check_id::text,
    jsonb_build_object('started_at', v_chk.started_at, 'total', v_old_total, 'ext', v_old_ext),
    jsonb_build_object('idem_key', p_idem_key, 'started_at', p_started_at, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;

-- ═══ 12 check_leave_share（翻訳元 0287_leave_same_minute_ext_sum.sql・本文は写し・足した所は ★0357 の塊） ═══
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
-- ★0357 ここから（便 B・変数）
  v_split_n int := 0;
-- ★0357 ここまで
  v_set_done boolean := false; v_vip_done boolean := false; v_actor uuid; v_id uuid;
  v_clamped boolean := false; v_k int; v_nb int; v_have int; v_fee int; v_pick jsonb; v_vx int; v_future jsonb := '[]'::jsonb; v_future_sum int := 0; v_vx_from timestamptz;   -- ★0284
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
-- ★0357 ここから（便 B・版 3: 帰った後の人数が、会計で分けたセットの人数以下（会計 A に 1 名も残らない）なら断る＝手動の店でも自動の店（反映が断る）と同じ結果）
  v_split_n := coalesce((select sum(c.qty) from public.check_lines c join public.check_lines s on s.id = c.split_src_line_id
                          where s.check_id = p_check_id and s.fee_kind = 'set'), 0)::int;
  if v_split_n > 0 and v_ppl - p_n - v_split_n < 1 then raise exception 'split exceeds people'; end if;
-- ★0357 ここまで
  -- ★0284（束 E-2・追記 2・T-5・E2-Q8・相談役 12/8 17:45 の件＝案 A）: 帰る時刻は今より先も通す（24 時間まで）。入店が今より先の伝票（デモの朝の入れ直しの卓＝gen-demo.mjs:664）で、帰る時刻が入店より前なら入店の時刻で記録する（v_clamped）。
  v_left := coalesce(p_left_at, now());
  if v_left < v_chk.started_at and (v_chk.started_at > now() or date_trunc('minute', v_left) = date_trunc('minute', v_chk.started_at)) then v_left := v_chk.started_at; v_clamped := true; end if;   -- ★0287（束 E-2 版 2 の a・本番の写し 12/8 21:34）: 帰る時刻が入店と同じ分（画面の時刻は分まで＝入店 21:33:40 の卓で 21:33）も入店の時刻で記録（384 の案 A と同じ考え）
  if v_left < v_chk.started_at or v_left > v_chk.started_at + interval '24 hours' or v_left > now() + interval '24 hours' then raise exception 'bad left_at'; end if;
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
  -- ★0284（束 E-2・追記 2・T-5・T-6・E2-Q3）: 帰る時刻が今より先＝帰る時刻より前に始まる延長のうち、まだ行の無いブロックの分を会計 p_group に先に作る（先払い）。
  --   自動の店：ブロック k の始まり（入店＋セット＋(k−1)×延長）＜帰る時刻で、会計 A にまだ行が無い物。額は反映と同じ（その時間帯の ext_menu_pick・新しい版の手で選んだ印は伝票の額）。後で A の行ができたら反映が結ぶ。
  --   手動の店（E2-Q3 A）：帰る時刻までに要るブロックの数（セットの終わりから延長の分ごと）− 会計 A の延長の行の数 を、伝票の今の延長の額で。
  --   VIP 料金（延長）（vip_ext_snap が人数単位で額のある伝票・自動の店）も同じブロックに。人数単位の延長の伝票だけ（卓単位は写さない＝今の作りと同じ）。
  if v_left > now() + interval '1 minute' and coalesce(v_chk.ext_unit, v_chk.time_per) = 'person' and coalesce(v_chk.time_end, 'extend') = 'extend' and v_chk.ext_fee > 0 then
    v_nb := case when extract(epoch from (v_left - v_chk.started_at)) / 60 <= v_chk.set_min then 0
                 else ceil((extract(epoch from (v_left - v_chk.started_at)) / 60 - v_chk.set_min) / v_chk.ext_min)::int end;
    if v_mode = 'auto' then
      select coalesce(max(l.block_no), 0) into v_have from public.check_lines l where l.check_id = p_check_id and l.time_auto and l.fee_kind = 'extension';
      v_vx := (v_chk.vip_ext_snap->>'amount')::int; v_vx_from := nullif(v_chk.vip_ext_snap->>'from', '')::timestamptz;
      for v_k in (v_have + 1)..v_nb loop
        v_pick := public.ext_menu_pick(v_chk.ext_menu_snap, (select b.biz_min from public.biz_minutes_of(v_chk.store_id, v_chk.started_at + make_interval(mins => v_chk.set_min + (v_k - 1) * v_chk.ext_min)) b), v_chk.ext_rule_id, v_chk.ext_min);
        v_fee := coalesce((v_pick->>'amount')::int, v_chk.ext_fee);
        if v_chk.ext_rule_ver = 2 and coalesce(v_chk.ext_rule_manual, false) then v_fee := v_chk.ext_fee; end if;
        continue when v_fee <= 0;
        v_sort := v_sort + 1;
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, idem_key)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', p_group, '延長料金(' || v_chk.ext_min || '分) #' || v_k || '（途中でお帰り ' || p_n || '名・先払い）', v_fee, p_n, v_fee * p_n,
                null, v_sort, false, 'extension', md5('leave_future:' || p_idem_key::text || ':' || v_k::text)::uuid);
        v_future := v_future || jsonb_build_object('block', v_k, 'fee_kind', 'extension', 'qty', p_n, 'total', v_fee * p_n); v_future_sum := v_future_sum + v_fee * p_n;
        if coalesce(v_vx, 0) > 0 and v_chk.vip_ext_snap->>'unit' = 'person'
           and (v_vx_from is null or v_chk.started_at + make_interval(mins => v_chk.set_min + v_k * v_chk.ext_min) > v_vx_from) then
          v_sort := v_sort + 1;
          insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                          back_snapshot, sort_order, time_auto, fee_kind, idem_key)
          values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'charge', p_group, 'VIP 料金（延長） #' || v_k || '（途中でお帰り ' || p_n || '名・先払い）', v_vx, p_n, v_vx * p_n,
                  null, v_sort, false, 'vip_charge', md5('leave_future_vip:' || p_idem_key::text || ':' || v_k::text)::uuid);
          v_future := v_future || jsonb_build_object('block', v_k, 'fee_kind', 'vip_charge', 'qty', p_n, 'total', v_vx * p_n); v_future_sum := v_future_sum + v_vx * p_n;
        end if;
      end loop;
    else
      select count(*)::int into v_have from public.check_lines l where l.check_id = p_check_id and coalesce(l.pay_group, 'A') = 'A' and l.fee_kind = 'extension' and l.leave_src_line_id is null;
      for v_k in 1..greatest(0, v_nb - v_have) loop
        v_sort := v_sort + 1;
        insert into public.check_lines (org_id, store_id, check_id, product_id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total,
                                        back_snapshot, sort_order, time_auto, fee_kind, idem_key)
        values (v_chk.org_id, v_chk.store_id, p_check_id, null, 'time', p_group, '延長料金(' || v_chk.ext_min || '分)（途中でお帰り ' || p_n || '名・先払い）', v_chk.ext_fee, p_n, v_chk.ext_fee * p_n,
                null, v_sort, false, 'extension', md5('leave_future:' || p_idem_key::text || ':m' || v_k::text)::uuid);
        v_future := v_future || jsonb_build_object('block', v_have + v_k, 'fee_kind', 'extension', 'qty', p_n, 'total', v_chk.ext_fee * p_n); v_future_sum := v_future_sum + v_chk.ext_fee * p_n;
      end loop;
    end if;
  end if;
  update public.checks set people = v_ppl - p_n where id = p_check_id;   -- set_frozen には触らない
  insert into public.check_leaves (org_id, store_id, check_id, mode, n, left_at, pay_group, people_before, people_after, idem_key, created_by, created_by_membership, paid_until, prepaid)
  values (v_chk.org_id, v_chk.store_id, p_check_id, 'share', p_n, v_left, p_group, v_ppl, v_ppl - p_n, p_idem_key, v_actor, public.auth_membership_id(), v_left, v_left > now() + interval '1 minute')   -- ★0284: 先払いの所まで・先払いの印
  returning id into v_id;
  if v_mode = 'auto' then perform public.check_time_charge_apply(p_check_id); end if;
  perform public.check_recalc(p_check_id);
  v_res := jsonb_build_object('leave_id', v_id, 'mode', 'share', 'group', p_group, 'n', p_n, 'left_at', v_left, 'people_before', v_ppl, 'people_after', v_ppl - p_n,
                              'moved_lines', v_moved, 'moved_subtotal', v_moved_sum, 'cut_lines', v_cut, 'cut_subtotal', v_cut_sum, 'future_lines', v_future, 'future_subtotal', v_future_sum, 'clamped', v_clamped, 'prepaid', v_left > now() + interval '1 minute',
                              'due_a', public.check_group_due(p_check_id, 'A'), 'due_g', public.check_group_due(p_check_id, p_group));
  update public.check_leaves set result = v_res where id = v_id;
  perform public.audit_log_write('check_leave_share', 'checks:' || p_check_id::text, v_before,
    jsonb_build_object('idem_key', p_idem_key, 'result', v_res), v_chk.store_id);
  return v_res;
end
$function$;

do $$
declare v_f int; v_t int; v_p int;
begin
  select count(*) into v_f from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into v_t from pg_tables where schemaname = 'public';
  select count(*) into v_p from pg_policy;
  if v_f <> 589 or v_t <> 146 or v_p <> 164 then raise exception '0357: 後の数と違う（関数 % 表 % ポリシー %）', v_f, v_t, v_p; end if;
  if has_function_privilege('anon', 'public.check_line_split(uuid, jsonb, boolean)', 'execute')
     or has_function_privilege('authenticated', 'public.check_split_follow(uuid, uuid)', 'execute')
     or has_function_privilege('anon', 'public.check_split_follow(uuid, uuid)', 'execute') then raise exception '0357: ACL が違う'; end if;
end $$;

commit;
