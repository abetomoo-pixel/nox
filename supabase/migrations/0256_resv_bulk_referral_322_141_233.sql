-- resv_bulk_referral_322_141_233（mig 1 本目＝322＋141＋233 を 1 つの取引で・相談役 2026-11-29 16:50「当てる順：K3 の案でよい／mig 1 本目＝322＋141＋233（数は変わらない）」・Agoora の決め 11/29 12:04 と 13:22・起草まで＝当てない・番号は未定＝当てる時に開発の CC が付ける）
--   名前：resv_bulk_referral_322_141_233。中身＝関数 3 本の差し替えだけ（create or replace・同じ署名）。3 本は互いに別の関数で、互いを呼ばない。関数 533・表 134・ポリシー 152 は変わらない。
--   翻訳元：下の 3 本の起草の本体から、begin;／set local lock_timeout／commit; を除いた所を、1 字も変えずに並べた物（gen-mig1.mjs が照らす）。各部の頭の注（決め・翻訳元・中身）は元のまま下に残す。
--     322：docs/tmp/resv_charge_322_1129/resv_charge_322.sql（sha256 39dfec0074ef9b860726b7d947ca67b894536ab643cb1f066096223c39ea1191）・reservation_to_check の当てた後の本文の md5(prosrc の CR 抜き)＝101c1a189fbe4f1fedc4e0829dd83c7e
--     141：docs/tmp/bulk_default_141_1129/bulk_default_141.sql（sha256 aee1d9e5e3635c1d98dc1184801f9d104058af25a20d7b2bdce1e5f4b7301419）・product_bulk_insert の当てた後の本文の md5(prosrc の CR 抜き)＝0bcd6416506f9cd225a42e6caad99510
--     233：docs/tmp/referral_closed_233_1129/referral_closed_233.sql（sha256 981fe08d1e9d9569b89254bd12654b954cdcf09ce43d9482495bff6b5fee54a0）・referral_payout_pay の当てた後の本文の md5(prosrc の CR 抜き)＝56024f0f6ded9b1b890e2f457dffc267
--   検証クエリ：resv_bulk_referral_322_141_233_verify.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs・各行 k, v, ok＝全部 true なら合う）。事前確認：resv_bulk_referral_322_141_233_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

-- ════════ 322 ════════
-- [322] resv_charge_322（322＝予約から開いた伝票に料金の区分が付かない・Agoora 2026-11-29 12:04 の決め「予約から開いた伝票は、サーバが初めの料金の区分を選ぶ（案 A・mig）」・相談役 11/29 12:20「起草してよい・当てない」・番号は未定＝開発の CC が付ける）
-- [322]   名前：resv_charge_322。決め：docs/tmp/e_1129/RULES_money6.md の 322・案の元＝docs/tmp/b11_1129/TABLE.md の「### 322」の A。台帳の裁定516-5（段階 1 の開卓でサーバが選ぶ区分＝0231）が「#322 の直しと食い違わないこと」。
-- [322]   翻訳元：本番の今の reservation_to_check（写し docs/tmp/live_1129/fn/reservation_to_check.sql＝11/29 00:13・md5(prosrc の CR 抜き) d67bb79b4f6dc1d61481311723b97747・収蔵の最後の定義は 0253）。
-- [322]           区分を選ぶ式は check_open の中の 0231 の式（写し docs/tmp/live_1129/fn/check_open.sql の 64〜66 行・md5 857d925df71447cb6a6b0651a57a031c）と同じ形＝レジの画面が初めに選ぶ区分（lib/nox/register/first-visit.ts の defaultOpenCategoryOf を register_open_categories の並びに当てた物）。check_open は変えない。
-- [322]   中身：reservation_to_check の本文に 2 か所。① 変数 v_cat の宣言 1 行。② 開卓の呼びの前で「予約の店の、有効で初回料金でない区分のうち並び（sort・name）の先頭」を v_cat に取り、check_open の 6 番目の引数（p_category_id）に渡す（5 番目＝ルールの指定は null＝自動）。
-- [322]         区分の無い店・初回料金の区分しか無い店は v_cat が null＝今までと同じ呼び。署名・返り・SECURITY DEFINER・search_path・柵（会社と役・課金の錠・状態・卓の店・使用中の卓）・指名の引き継ぎ・予約の更新・監査の形（0253 の後の形）は 1 字も変えない。ACL は今と同じ文で言い直す。
-- [322]         もう開いている伝票（区分なしで開いた物）は直さない（区分と額は開卓のときに伝票へ凍結＝さかのぼらない）。行も列も書き換えない（関数の作り直しだけ）。
-- [322]   数：関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その 2 つの数だけ取り直す＝この本体は変わらない）。
-- [322]   当てた後の本文の md5(prosrc の CR 抜き)＝101c1a189fbe4f1fedc4e0829dd83c7e。
-- [322]   検証クエリ：resv_charge_322_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：resv_charge_322_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。

CREATE OR REPLACE FUNCTION public.reservation_to_check(p_reservation_id uuid, p_seat_id uuid DEFAULT NULL::uuid, p_nom_type text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org        uuid := public.auth_org_id();
  v_role       text := public.auth_role();
  v_res        public.reservations;
  v_seat       uuid;
  v_seat_store uuid;
  v_nom_type   text;
  v_check_id   uuid;
  v_cast_ok    boolean := false;
  v_new_cust   uuid;  -- ★0183（M-4）
  v_cat        uuid;  -- ★322: 予約から開く伝票の料金の区分（レジの画面が初めに選ぶ区分と同じ物）
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  -- 対象予約（org 照合・reservations は org_id 列あり）
  select * into v_res from public.reservations
  where id = p_reservation_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  -- status=booked のみ来店処理可（visited 再処理・cancelled/no_show は不可）
  if v_res.status <> 'booked' then raise exception 'not bookable'; end if;

  -- F3b-B: 卓の解決＝引数 > 予約卓（席予約）。卓なし予約は従来どおり引数必須（両 null は no seat）
  v_seat := coalesce(p_seat_id, v_res.seat_id);
  if v_seat is null then raise exception 'no seat'; end if;

  -- ★【10】卓の店＝予約の店（owner の org 全店権限で他店卓に開く誤接続を封じる。
  --   customer あり予約は内側 check_open の invalid customer でも止まるが、guest_name のみの
  --   フリー予約には関所が無いためここで一致を要求）
  -- ★mig0053（裁定(c)）: seats 行ロック＝占有変更の直列化（主席 open を作る経路として同ガード）
  select store_id into v_seat_store from public.seats where id = v_seat for update;
  if v_seat_store is null or v_seat_store <> v_res.store_id then raise exception 'invalid store'; end if;

  -- ★【5】発見1対策: 解決後の卓に既存 open があれば拒否（使用中の卓に予約客を着けない＝
  --   check_open の「既存 open 再利用」で他人の伝票が返る誤接続の封鎖）。
  --   確認(A): 予約卓が飛び込み客で埋まっている場合もここで 'seat occupied'
  --   → UI は p_seat_id を明示して別卓に通す（実来店が勝つ・audit に予約卓と実卓が両方残る）
  if exists (
    select 1 from public.checks
    where seat_id = v_seat and status = 'open' and org_id = v_org
  ) then
    raise exception 'seat occupied';
  end if;
  -- ★mig0053（B1 相席）: 追加席として占有中の卓も拒否（check_open の再利用が主席∪追加席 union に
  --   なったため、ここで塞がないと予約客が他組の伝票へ着く＝発見1 の相席版）
  if exists (
    select 1 from public.check_seats cs
    join public.checks c on c.id = cs.check_id
    where cs.seat_id = v_seat and c.status = 'open' and c.org_id = v_org
  ) then
    raise exception 'seat occupied';
  end if;

  -- 【8】nom_type 決定: 引数 > 予約の nom_type > 'free'（両対応・来店時上書き可）
  v_nom_type := coalesce(p_nom_type, v_res.nom_type, 'free');
  if v_nom_type not in ('hon','jonai','dohan','free') then raise exception 'bad nom_type'; end if;

  -- ① check_open を内部呼び（customer_id 引き継ぎ・【4】権限=can_register・seat 検証・
  --    invalid customer は check_open が担う＝二重に書かない）
  -- ★0183（M-4・Agoora 確定 10/26 ⑤）: 新規客の予約（customer_id なし・呼び名あり・キャスト申請）＝来店時に顧客カルテを作る（担当＝申請したキャスト＝customers.cast_id）
  if v_res.customer_id is null and v_res.requested_by_cast is not null and nullif(trim(coalesce(v_res.guest_name, '')), '') is not null then
    insert into public.customers (org_id, store_id, name, cast_id, memo)
    values (v_org, v_res.store_id, trim(v_res.guest_name), v_res.requested_by_cast, '予約（新規のお客様）から登録')
    returning id into v_new_cust;
    update public.reservations set customer_id = v_new_cust, updated_at = now() where id = p_reservation_id;
    v_res.customer_id := v_new_cust;
    perform public.audit_log_write('reservation_guest_to_customer', 'customers:' || v_new_cust::text, null,
      jsonb_build_object('reservation_id', p_reservation_id, 'cast_id', v_res.requested_by_cast, 'fields', to_jsonb(array['name'])), v_res.store_id);   -- ★0253（#205 の残り・11/28 15:25 の決め 3）: 監査に名前の値を書かない＝入れた欄の名前だけ
  end if;
  -- ★322（Agoora 2026-11-29 12:04「予約から開いた伝票は、サーバが初めの料金の区分を選ぶ」＝案 A・裁定516-5 と同じ線）: 予約から開く伝票にも、レジの画面が初めに選ぶ区分と同じ物を付ける
  --   （register-board の defaultOpenCategoryOf＝register_open_categories の並び（sort・name）で初回料金でない有効な区分の先頭・無ければ区分なし）。式は check_open の中の 0231 の式と同じ形（店は予約の店＝卓の店・上で一致を確かめている）。
  --   ルールは自動（優先順位）＝5 番目の引数は null。区分の無い店・初回料金の区分しか無い店は null＝今までと同じ。もう開いている伝票は直さない（区分と額は開卓のときに凍結）
  v_cat := (select pc.id from public.pricing_categories pc
             where pc.org_id = v_org and pc.store_id = v_res.store_id and pc.is_active and not coalesce(pc.first_visit, false)
             order by pc.sort, pc.name limit 1);
  v_check_id := public.check_open(v_seat, v_res.party_size, v_nom_type, v_res.customer_id, null, v_cat);

  -- ② 指名引き継ぎ（cast_id あり ∧ ★【6】発見3: cast が is_active のときだけ）
  if v_res.cast_id is not null then
    select true into v_cast_ok from public.casts
    where id = v_res.cast_id and org_id = v_org and is_active
      and store_id = (select store_id from public.checks where id = v_check_id);
    if v_cast_ok then
      -- ★0120 裁定103: 0119 で check_set_nominations は (uuid, jsonb) の2引数。予約の nom_type（伝票単位・dohan 含む）を
      --   0118 backfill と同一写像でキャスト行へ転写＝ nom_kind: hon/jonai はそのまま・それ以外 free／ is_dohan: (nom_type='dohan')
      --   単一指名＝要素1の配列・weight=1・全置換。dohan_auto_hon による free→hon 昇格は店設定に従う（レジ経路と同じ）
      perform public.check_set_nominations(
        v_check_id,
        jsonb_build_array(jsonb_build_object(
          'cast_id',  v_res.cast_id,
          'weight',   1,
          'nom_kind', case v_nom_type when 'hon' then 'hon' when 'jonai' then 'jonai' else 'free' end,
          'is_dohan', (v_nom_type = 'dohan')
        ))
      );
    end if;
    -- cast inactive（v_cast_ok=false）なら指名スキップ・開店は成功（発見3 lock・不在表示は UI）
  end if;

  -- 予約を visited に・check_id を埋める（【7】visited⇔check_id 1:1）
  update public.reservations
     set status = 'visited', check_id = v_check_id, updated_at = now()
   where id = p_reservation_id;

  perform public.audit_log_write('reservation_to_check', 'reservations:' || p_reservation_id::text,
    to_jsonb(v_res) - array['guest_name','memo','rejected_reason'],   -- ★0253（#205 の残り・裁定511-5／519-h）: 監査の before から個人の鍵（呼び名・メモ・却下の理由）を引く
    jsonb_build_object('status','visited','check_id',v_check_id,'seat_id',v_seat,'nom_type',v_nom_type),
    v_res.store_id);

  return v_check_id;
end $function$;
revoke execute on function public.reservation_to_check(uuid, uuid, text) from public, anon;
grant execute on function public.reservation_to_check(uuid, uuid, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

-- ════════ 141 ════════
-- [141] bulk_default_141（141＝商品の一括登録でも、カテゴリの「新しく足す商品の既定」（バック率・在庫の扱い）を当てる・起草まで＝当てない・番号は未定＝開発の CC が付ける）
-- [141]   決め：Agoora 2026-11-29 12:04「一括登録でも、カテゴリの既定（バック率・在庫の扱い）を当てる（mig＋窓の文）」。土台＝台帳 M-146（新しく足した商品の既定＝カテゴリの既定があればそれ・なければ 0%／在庫も同じ考え方）。
-- [141]   翻訳元：本番の今の product_bulk_insert（写し docs/tmp/live_1129/fn/product_bulk_insert.sql＝11/29 00:13・md5(prosrc の CR 抜き) e10233ec74e4f24a2487e71b118d566f・収蔵の最後の定義は 0148）。
-- [141]           当てる式は 1 件ずつ足す窓と同じ（lib/nox/master/category-defaults.ts の productDefaultsOfCategory＋products-board.tsx の pickCategory／saveProduct＝率は既定が null でなければ back_mode 'rate'・back_value＝既定／在庫は既定が true のときだけ登録の後に ON）。
-- [141]   中身：product_bulk_insert の本文に 5 か所（変数 4 つ・今あるカテゴリの既定の 2 列を読む・既定を控える・INSERT の back_value を coalesce(既定, 0) に＋在庫を ON にする update・監査の after に category_defaults の 1 鍵）。
-- [141]         既定の無いカテゴリ・この一括で新しく作るカテゴリ・未分類の行は、今までどおり（率 0%・在庫は列の既定＝管理しない）。CSV の行に率・在庫の列は無い（今も無い）＝行ごとの指定は無い。
-- [141]         署名・返り（products_created／categories_created／by_type）・SECURITY DEFINER・search_path・役の柵・課金の錠・上限・部分成功なし・監査は 1 操作 1 行、は変えない。ACL は今と同じ文で言い直す。
-- [141]   数：関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その 2 つの数だけ取り直す＝この本体は変わらない）。
-- [141]   当てた後の本文の md5(prosrc の CR 抜き)＝0bcd6416506f9cd225a42e6caad99510。
-- [141]   検証クエリ：bulk_default_141_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：bulk_default_141_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。

CREATE OR REPLACE FUNCTION public.product_bulk_insert(p_store_id uuid, p_items jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_store  uuid := public.auth_store_id();
  v_n      int;
  v_item   jsonb;
  v_name   text;
  v_type   text;
  v_num    numeric;
  v_cat    text;
  v_cat_names text[] := '{}';
  v_cat_lc    text[] := '{}';
  v_created   text[] := '{}';
  v_names     text[] := '{}';
  v_map    jsonb := '{}'::jsonb;   -- lower(カテゴリ名) -> id
  v_cat_id uuid;
  v_active boolean;
  v_sort   int;
  v_pid    uuid;
  v_drink  int := 0;
  v_champ  int := 0;
  v_bottle int := 0;
  v_food   int := 0;   -- ★6 新規行（写経元＝上の v_bottle 行）
  v_other  int := 0;   -- ★6 新規行（写経元＝上の v_bottle 行）
  i        int;
  -- ★141（Agoora 2026-11-29「一括登録でも、カテゴリの既定（バック率・在庫の扱い）を当てる」・土台＝台帳 M-146）
  v_defs      jsonb := '{}'::jsonb;   -- lower(カテゴリ名) -> {r: 既定のバック率, t: 既定の在庫の扱い}（今あるカテゴリで既定がある物だけ・この一括で新しく作るカテゴリは載らない）
  v_defcats   jsonb := '[]'::jsonb;   -- 監査に残す「当てたカテゴリの既定」の一覧
  v_def_rate  integer;
  v_def_track boolean;
begin
  -- 二重防御①: 冒頭 null guard
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  -- 認可: owner ∨ manager 自店（set_product と同型・org 照合は両ロールで明示）
  if v_role = 'owner' then
    null;
  elsif v_role = 'manager' then
    if v_store is null or p_store_id is distinct from v_store then
      raise exception 'forbidden';
    end if;
  else
    raise exception 'forbidden';
  end if;
  if not exists (select 1 from public.stores s
                  where s.id = p_store_id and s.org_id = v_org) then
    raise exception 'forbidden';
  end if;

  -- 形と上限
  if p_items is null or jsonb_typeof(p_items) <> 'array' then
    raise exception 'bad items';
  end if;
  v_n := jsonb_array_length(p_items);
  if v_n < 1 then raise exception 'bad items'; end if;
  if v_n > 300 then raise exception 'too many items'; end if;

  -- ===== 検証ループ（DML 一切なし・全件検証し切ってから書く）=====
  for i in 0 .. v_n - 1 loop
    v_item := p_items -> i;

    v_name := trim(coalesce(v_item ->> 'name', ''));
    if length(v_name) < 1 or length(v_name) > 80 then
      raise exception 'bad name';
    end if;

    v_type := v_item ->> 'type';
    if v_type is null or v_type not in ('drink', 'champ', 'bottle', 'food', 'other') then   -- ★6 +food,other
      raise exception 'bad type';
    end if;

    if v_item -> 'price' is null
       or jsonb_typeof(v_item -> 'price') <> 'number' then
      raise exception 'bad price';
    end if;
    v_num := (v_item ->> 'price')::numeric;
    if v_num < 0 or v_num <> trunc(v_num) then
      raise exception 'bad price';
    end if;

    if (v_item ? 'cost') and jsonb_typeof(v_item -> 'cost') <> 'null' then
      if jsonb_typeof(v_item -> 'cost') <> 'number' then
        raise exception 'bad cost';
      end if;
      v_num := (v_item ->> 'cost')::numeric;
      if v_num < 0 or v_num <> trunc(v_num) then
        raise exception 'bad cost';
      end if;
    end if;

    -- カテゴリ: 空/null 可（未分類）。非空は distinct 収集（lower 比較）
    v_cat := nullif(trim(coalesce(v_item ->> 'category', '')), '');
    if v_cat is not null and not (lower(v_cat) = any (v_cat_lc)) then
      v_cat_names := array_append(v_cat_names, v_cat);
      v_cat_lc    := array_append(v_cat_lc, lower(v_cat));
    end if;
  end loop;

  if coalesce(array_length(v_cat_names, 1), 0) > 30 then
    raise exception 'too many categories';
  end if;

  -- ===== カテゴリ解決（unique (store_id, lower(name)) 前提）=====
  foreach v_cat in array v_cat_names loop
    v_cat_id := null;
    select c.id, c.is_active, c.default_back_rate, c.default_track_stock   -- ★141: 既定の 2 列も読む
      into v_cat_id, v_active, v_def_rate, v_def_track
      from public.product_categories c
     where c.store_id = p_store_id
       and lower(c.name) = lower(v_cat);
    if v_cat_id is not null then
      -- ★無効カテゴリと同名: 暗黙の再利用も再有効化もしない（裁定1）
      if not v_active then raise exception 'duplicate name'; end if;
      -- ★141: 今あるカテゴリの「新しく足す商品の既定」を控える。式は 1 件ずつ足す窓（lib/nox/master/category-defaults.ts の productDefaultsOfCategory）と同じ
      --   ＝率は null でなければ当てる（0 も当てる）・在庫は true のときだけ「管理する」
      if v_def_rate is not null or v_def_track is true then
        v_defs := v_defs || jsonb_build_object(lower(v_cat),
                    jsonb_build_object('r', v_def_rate, 't', coalesce(v_def_track, false)));
        v_defcats := v_defcats || jsonb_build_array(
                    jsonb_build_object('category', v_cat, 'back_rate', v_def_rate, 'track_stock', coalesce(v_def_track, false)));
      end if;
    else
      select coalesce(max(c.sort_order), 0) + 1 into v_sort
        from public.product_categories c
       where c.store_id = p_store_id;
      -- _r2: org_id を追加（NOT NULL・default なし）
      insert into public.product_categories (org_id, store_id, name, sort_order)
      values (v_org, p_store_id, v_cat, v_sort)
      returning id into v_cat_id;
      v_created := array_append(v_created, v_cat);
    end if;
    v_map := v_map || jsonb_build_object(lower(v_cat), v_cat_id::text);
  end loop;

  -- ===== INSERT ループ（既定値は裁定4）=====
  for i in 0 .. v_n - 1 loop
    v_item := p_items -> i;
    v_name := trim(v_item ->> 'name');
    v_type := v_item ->> 'type';
    v_cat  := nullif(trim(coalesce(v_item ->> 'category', '')), '');
    v_cat_id := case when v_cat is null then null
                     else (v_map ->> lower(v_cat))::uuid end;

    -- ★141: カテゴリの既定（既定の無いカテゴリ・この一括で新しく作るカテゴリ・未分類は v_defs に無い＝今までどおり 率 0%・在庫は列の既定）
    v_def_rate := null; v_def_track := false;
    if v_cat is not null and v_defs ? lower(v_cat) then
      v_def_rate  := (v_defs -> lower(v_cat) ->> 'r')::integer;
      v_def_track := coalesce((v_defs -> lower(v_cat) ->> 't')::boolean, false);
    end if;

    insert into public.products
      (org_id, store_id, category_id, name, type, price,
       back_mode, back_value, hon_pt, back_exempt_from_split, reorder_point)
    values
      (v_org, p_store_id, v_cat_id, v_name, v_type,
       (v_item ->> 'price')::integer,
       'rate', coalesce(v_def_rate, 0), 0, false, null)   -- ★141: 率＝カテゴリの既定（無ければ 0）
    returning id into v_pid;
    -- ★141: 在庫＝カテゴリの既定が「管理する」のときだけ ON（1 件ずつの窓が登録の直後に set_product_track_stock(…, true) を呼ぶのと同じ結果）
    if v_def_track then
      update public.products set track_stock = true where id = v_pid;
    end if;

    if (v_item ? 'cost') and jsonb_typeof(v_item -> 'cost') = 'number' then
      -- _r2: org_id / store_id を追加（NOT NULL・default なし）
      insert into public.product_costs (org_id, store_id, product_id, cost)
      values (v_org, p_store_id, v_pid, (v_item ->> 'cost')::integer);
    end if;

    v_names := array_append(v_names, v_name);
    if    v_type = 'drink' then v_drink  := v_drink  + 1;
    elsif v_type = 'champ' then v_champ  := v_champ  + 1;
    elsif v_type = 'food'  then v_food   := v_food   + 1;   -- ★6 新規行（写経元＝上の champ 行）
    elsif v_type = 'other' then v_other  := v_other  + 1;   -- ★6 新規行（写経元＝上の champ 行）
    else                        v_bottle := v_bottle + 1;
    end if;
  end loop;

  -- ===== audit: 1操作1行（裁定2・PII なし）=====
  -- _r2: live 署名 (p_action, p_target, p_before, p_after, p_store_id) に整合。
  --      1操作1行のため単一 target は無い＝p_target/p_before は default(null)。
  perform public.audit_log_write(
    p_action   => 'product_bulk_insert',
    p_after    => jsonb_build_object(
                    'product_count',      v_n,
                    'by_type',            jsonb_build_object(
                                            'drink', v_drink, 'champ', v_champ,
                                            'bottle', v_bottle,
                                            'food', v_food, 'other', v_other),   -- ★6 新規行（写経元＝上の 'drink', v_drink 行）
                    'categories_created', to_jsonb(coalesce(v_created, '{}'::text[])),
                    'category_defaults',  v_defcats,   -- ★141: 当てたカテゴリの既定（無ければ空の配列）
                    'products',           to_jsonb(v_names)),
    p_store_id => p_store_id
  );

  return jsonb_build_object(
    'products_created',   v_n,
    'categories_created', to_jsonb(coalesce(v_created, '{}'::text[])),
    'by_type',            jsonb_build_object(
                            'drink', v_drink, 'champ', v_champ,
                            'bottle', v_bottle,
                            'food', v_food, 'other', v_other)   -- ★6 新規行（写経元＝上の 'drink', v_drink 行）
  );
end $function$;
revoke execute on function public.product_bulk_insert(uuid, jsonb) from public, anon;
grant execute on function public.product_bulk_insert(uuid, jsonb) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

-- ════════ 233 ════════
-- [233] referral_closed_233（食い違い 233＝日報を締めた後に紹介料を「当日現金」で払うと、その額がどの日報にも入らない・Agoora の決め 2026-11-29 12:04「締めた日の紹介料の『当日現金』の支払は止める（案 A・mig）。断りの文は『日報の締めを解除してから』の向き」・起草まで＝当てない・番号は未定＝開発の CC が付ける）
-- [233]   翻訳元：本番の今の referral_payout_pay（写し docs/tmp/live_1129/fn/referral_payout_pay.sql＝11/29 00:13・md5(prosrc の CR 抜き) 2be65150c846ebef458064ef708b052d・収蔵の最後の定義は 0188）。
-- [233]           関所は伝票の書込 20 本と同じ assert_day_open（0138・md5 ecf98c89b599a18abd30a47ba0d7f6eb＝変えない）。営業日は biz_date_of（md5 196c453f9870705fd141cd976244fb1d＝変えない）。呼び方の手本＝check_open（伝票の行が無い＝今の営業日で判定＝C③-15）。
-- [233]   中身：referral_payout_pay の本文に 1 段を足すだけ（'voided' の止めの後・発行者を読む前）。ほかは 1 字も変えない（署名・返り・SECURITY DEFINER・search_path・課金の柵・役の柵・冪等・源泉の式・監査）。ACL は今と同じ文で言い直す。
-- [233]     止めるのは「当日現金（cash_daily）」のときだけ。月締め（monthly）は今のまま。一括（referral_payouts_pay_bulk）は変えない＝1 件ずつこの関数を呼ぶ＝1 件でも止まれば全部戻る（今の 'already paid' と同じ）。
-- [233]   数：関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。assert_day_open を呼ぶ関数は 20 → 21 本。前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その数だけ取り直す＝この本体は変わらない）。
-- [233]   当てた後の本文の md5(prosrc の CR 抜き)＝56024f0f6ded9b1b890e2f457dffc267。
-- [233]   検証クエリ：referral_closed_233_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：referral_closed_233_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。

CREATE OR REPLACE FUNCTION public.referral_payout_pay(p_payout_id uuid, p_paid_via text, p_idem_key uuid DEFAULT NULL::uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_p record; v_actor uuid; v_cat text; v_month date;
  v_cum int := 0; v_wh_done int := 0; v_wh_total int := 0; v_wh int := 0;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_paid_via is null or p_paid_via not in ('cash_daily','monthly') then raise exception 'bad paid_via'; end if;   -- ★9 CHECK 2 値逐語
  select * into v_p from public.referral_payouts where id = p_payout_id for update;
  if v_p.id is null or v_p.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_p.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- 冪等: 同一キーで paid 済みなら成功を返す（check_close の形）
  if v_p.status = 'paid' then
    if p_idem_key is not null and v_p.idem_key = p_idem_key then return p_payout_id; end if;
    raise exception 'already paid';
  end if;
  if v_p.status = 'voided' then raise exception 'voided'; end if;
  -- ★食い違い 233（Agoora の決め 2026-11-29・案 A）: 当日現金（cash_daily）の支払は、払う時刻の営業日（daily_report_close が数える日＝biz_date_of(店, paid_at)）の日報が締め済みなら 'day closed' で止める。
  --   関所は伝票の書込 20 本と同じ assert_day_open（締め解除フローの旗が ON の店・その日の日報の行がある・解除中でない＝C③-2）。解除中は通す（再締めが数え直す＝0235）。月締め（monthly）は日報に入らない＝見ない。
  --   位置＝会社と役の照合・冪等の返し・'already paid'・'voided' の後（締める前に払った行の、同じキーの送り直しは、締めた後も成功を返す）。
  if p_paid_via = 'cash_daily' then
    perform public.assert_day_open(v_p.store_id, public.biz_date_of(v_p.store_id, now()));
  end if;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  select withholding_category into v_cat from public.referrers where id = v_p.referrer_id;
  -- ★9（298-7・要裁定(6)）: salesperson＝同月（支払日時の JST 月）の当該紹介者への支払累計で (累計−120,000)×10.21% を floor し、既確定分との差分を本 payout に載せる（負なら 0）
  if v_cat = 'salesperson' then
    v_month := date_trunc('month', (now() at time zone 'Asia/Tokyo'))::date;
    select coalesce(sum(amount), 0)::int, coalesce(sum(withholding), 0)::int into v_cum, v_wh_done
      from public.referral_payouts
     where referrer_id = v_p.referrer_id and status = 'paid' and id <> v_p.id
       and date_trunc('month', (paid_at at time zone 'Asia/Tokyo'))::date = v_month;
    v_wh_total := public.withholding_calc('salesperson', v_cum + v_p.amount, 1, (now() at time zone 'Asia/Tokyo')::date);   -- ★0188（裁定433 ④）: 直書き（120,000・1021）を税率表（salesperson・支払日の行・1 月分の控除）から＝従来と同値
    v_wh := least(v_p.amount, greatest(0, v_wh_total - v_wh_done));
  else
    v_wh := 0;   -- employee＝給与側で源泉／none＝0
  end if;

  update public.referral_payouts
     set status = 'paid', paid_via = p_paid_via, paid_at = now(), paid_by = v_actor, withholding = v_wh, idem_key = p_idem_key
   where id = p_payout_id;
  perform public.audit_log_write('referral_payout_pay', 'referral_payouts:' || p_payout_id::text, to_jsonb(v_p),
    (select to_jsonb(p) from public.referral_payouts p where p.id = p_payout_id), v_p.store_id);
  return p_payout_id;
end $function$;
revoke execute on function public.referral_payout_pay(uuid, text, uuid) from public, anon;
grant execute on function public.referral_payout_pay(uuid, text, uuid) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

commit;
