-- keepA_keep_read_scope（仮の名前・番号は開発の CC が決める・起草だけ＝当てていない・門に掛けていない）
--   決め：裁定543-5（2026-11-28 18:35・キープの行を読める人・A の案 2＝行を絞る）の 4 つ
--     1 顧客の権限のあるスタッフにも読ませる
--     2 店の端末の線は今のまま
--     3 日報の「ボトル開栓」の数は関数で数えて、だれが見ても正しい数を出す
--     4 お客様を伝票から外した後も、その伝票で登録したキープは読めるままにする
--   当たり：bottle_keeps_select（今の式＝本番 11/29 00:13 の写し docs/tmp/live_1129/policies.txt:34-35）は、レジ権限のスタッフとレジ中のキャストに
--     「自店のキープの行まるごと（タグ名・メモ・ボトル名）」を読ませている＝裁定305-4・309-10（その伝票のお客様の名前とボトル名だけ）より広い。読み＝docs/tmp/read_keepA_1128.md。
--   中身（新しい関数 2 本・ポリシーの作り直し 1 本・今ある関数は 1 本も作り直さない）：
--     (1) auth_keep_register_visible(p_customer_id, p_check_line_id, p_store_id)（新しい・ポリシーの中から呼ぶ補助・STABLE・SECURITY DEFINER）
--         レジの線の人（自店のレジ権限のスタッフ・自店のレジ中のキャスト）に、そのキープの行が見えるかを返す。見える行＝
--           ア 持ち主が、自店の開いている伝票に付いている（check_customers）
--           イ 自店の開いている伝票の行で登録したキープ（check_line_id）＝持ち主を伝票から外した後も（決め 4）
--         キャストは、どちらも「その伝票を扱える」（auth_cast_check_allowed＝自分の卓だけの店の柵）ときだけ。断らずに false を返す（ポリシーの中で例外にすると表の読みごと落ちる）。
--     (2) bottle_keeps_select（alter policy の using だけ・ロール authenticated・コマンド SELECT は同じ）
--         オーナー・店長＝今のまま／顧客の権限のあるスタッフ＝自店の全部（決め 1・customers_select のスタッフの枝と同じ線）／
--         レジ権限のスタッフ・レジ中のキャスト＝(1) が true の行だけ。auth_* の引数なしの呼び出しは (select …) で包む（0201e3 の形・検査 G44）。
--     (3) daily_report_bottles_opened(p_store_id, p_biz_date)（新しい・読むだけ・STABLE・SECURITY DEFINER）
--         その店・その営業日に開栓したキープの本数だけを返す（決め 3）。数え方は今の画面と同じ（状態を見ない・営業日は店の今の切替時刻＝biz_date_of）。
--         読める人＝日報の画面に入れる人（オーナー／自店の店長／自店のスタッフ／自店のレジ中のキャスト）。行・タグ名・メモ・お客様は返さない。読むだけ＝監査なし。
--   変えないもの：bottle_keeps_select_kiosk（決め 2）・表・列・索引・表の権限・本文で bottle_keeps を読む今ある関数 13 本（13 本とも SECURITY DEFINER＝ポリシーを通らない）。
--   数：関数 531 → 533・表 134 のまま・ポリシー 152 のまま（前提＝0245 の後。間に別の mig を当てたら、事前確認と検証の数を数え直す）。
--   翻訳元：本番の定義（docs/tmp/live_1129/）＝ポリシー bottle_keeps_select（qual の md5 7d8b34b95fbe9be56fd490bef772514c）・auth_cast_check_allowed（0200）・auth_cast_register_active（0201e2）・
--     customers_select のスタッフの枝（0023）・daily_report_referral_cash（0235＝日報の「合計だけ返す関数」の形）。BANZEN からの翻訳は無い（NOX だけの表）。
--   当てた後の md5（prosrc・CR を除いて）：auth_keep_register_visible 20b8758ad7da094d17c5ece120812f12／daily_report_bottles_opened 2aee0ceeebf9b28df681307c0f5482fe。
--   事前確認：docs/tmp/keepA_1129/keepA_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/keepA_1129/keepA_verify.sql（各行 k, v, ok・ok が全部 true なら合う）。
begin;
set local lock_timeout = '10s';

-- ═══ (1) 補助：レジの線の人に、このキープの行が見えるか（新しい） ═══
create function public.auth_keep_register_visible(p_customer_id uuid, p_check_line_id uuid, p_store_id uuid)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
-- ★裁定543-5（キープの行を読める人・案 2＝行を絞る）: キープの表の SELECT ポリシーの中から呼ぶ補助。レジの線の人（自店のレジ権限のスタッフ・自店のレジ中のキャスト）に、その行が見えるかを返す。
--   見える行＝ア 持ち主が自店の開いている伝票に付いている／イ 自店の開いている伝票の行で登録したキープ（決め 4＝持ち主を伝票から外した後も）。キャストは、その伝票を扱えるときだけ（auth_cast_check_allowed＝自分の卓だけの店の柵）。
--   断らずに false を返す（ポリシーの中で例外にすると表の読みごと落ちる＝auth_cast_register_active（0201e2）と同じ考え）。直に呼ばれても、会社・店・役を自分で確かめる（呼び出し元に頼らない）。
--   check_customers はキャストに読ませていない（0153）ので、ポリシーの中の副問い合わせではなく、この補助（SECURITY DEFINER）で見る。
declare
  v_org  uuid := public.auth_org_id();
  v_role text;
begin
  if v_org is null or p_store_id is null then return false; end if;
  if p_customer_id is null and p_check_line_id is null then return false; end if;
  if p_store_id is distinct from public.auth_store_id() then return false; end if;
  -- 先に行の側を見る（当たらない行はここで終わる＝役の判定を行ごとに繰り返さない）
  if not (
       (p_customer_id is not null and exists (
          select 1 from public.check_customers cc join public.checks c on c.id = cc.check_id
           where cc.customer_id = p_customer_id and c.org_id = v_org and c.store_id = p_store_id and c.status = 'open'
             and public.auth_cast_check_allowed(c.id)))
    or (p_check_line_id is not null and exists (
          select 1 from public.check_lines l join public.checks c on c.id = l.check_id
           where l.id = p_check_line_id and c.org_id = v_org and c.store_id = p_store_id and c.status = 'open'
             and public.auth_cast_check_allowed(c.id)))) then
    return false;
  end if;
  v_role := public.auth_role();
  return coalesce((v_role = 'staff' and public.auth_staff_can_register())
               or (v_role = 'cast' and public.auth_cast_register_active()), false);
end $function$;
revoke execute on function public.auth_keep_register_visible(uuid, uuid, uuid) from public, anon;
grant execute on function public.auth_keep_register_visible(uuid, uuid, uuid) to authenticated;

-- ═══ (2) bottle_keeps_select（using だけ作り直す・ロールとコマンドは同じ） ═══
--   前の 3 つ目の括弧＝オーナー・店長／レジ権限のスタッフ／レジ中のキャスト（どれも自店の全部）
--   後の 3 つ目の括弧＝オーナー・店長（今のまま）／顧客の権限のあるスタッフ（自店の全部）／レジ権限のスタッフ・レジ中のキャスト（補助が true の行だけ）
alter policy bottle_keeps_select on public.bottle_keeps
  using (
    (org_id = (select public.auth_org_id()))
    and (((select public.auth_role()) = 'owner') or (store_id = (select public.auth_store_id())))
    and (
         ((select public.auth_role()) = any (array['owner', 'manager']))
      or (((select public.auth_role()) = 'staff') and (select public.auth_staff_can_crm()))
      or (((select public.auth_role()) = 'staff') and (select public.auth_staff_can_register())
          and public.auth_keep_register_visible(customer_id, check_line_id, store_id))
      or (((select public.auth_role()) = 'cast') and (select public.auth_cast_register_active())
          and public.auth_keep_register_visible(customer_id, check_line_id, store_id))
    )
  );

-- ═══ (3) 日報の「ボトル開栓」の本数（新しい・読むだけ） ═══
create function public.daily_report_bottles_opened(p_store_id uuid, p_biz_date date)
 returns integer
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
-- ★裁定543-5 の 3（日報の「ボトル開栓」の数は関数で数えて、だれが見ても正しい数を出す）: その店・その営業日に開栓したキープの本数だけを返す。行・タグ名・メモ・お客様は返さない。読むだけ＝監査なし。
--   読める人＝日報の画面に入れる人（オーナー（管理者を含む）／自店の店長／自店のスタッフ／自店のレジ中のキャスト）。ほかは forbidden。
--   数え方は前の画面と同じ（状態を見ない＝会計前・空・撤去済みも 1 本）。営業日は店の今の切替時刻（biz_date_of）＝画面の範囲（bizDateRange）と同じ。
declare
  v_org   uuid := public.auth_org_id();
  v_store record;
  v_role  text;
  v_n     integer;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if p_store_id is null or p_biz_date is null then raise exception 'bad input'; end if;
  select s.id, s.org_id into v_store from public.stores s where s.id = p_store_id;
  if v_store.id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;
  v_role := public.auth_role();
  if (v_role = 'owner'
          or (v_role in ('manager', 'staff') and p_store_id = public.auth_store_id())
          or (v_role = 'cast' and p_store_id = public.auth_store_id() and public.auth_cast_register_active())) is not true then
    raise exception 'forbidden';
  end if;
  -- 粗い窓（営業日 d は、切替時刻が何時でも JST の d 0:00 〜 d+2 0:00 の中）で絞ってから、営業日を店の切替時刻で決める
  select count(*)::int into v_n from public.bottle_keeps b
   where b.org_id = v_org and b.store_id = p_store_id
     and b.opened_at >= (p_biz_date::timestamp at time zone 'Asia/Tokyo')
     and b.opened_at <  ((p_biz_date + 2)::timestamp at time zone 'Asia/Tokyo')
     and public.biz_date_of(p_store_id, b.opened_at) = p_biz_date;
  return v_n;
end $function$;
revoke execute on function public.daily_report_bottles_opened(uuid, date) from public, anon;
grant execute on function public.daily_report_bottles_opened(uuid, date) to authenticated;

commit;
