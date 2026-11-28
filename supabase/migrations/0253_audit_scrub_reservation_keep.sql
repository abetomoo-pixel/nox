-- 0253_audit_scrub_reservation_keep（仮 0253・食い違い 205 の残り・根 R31・裁定511-5／519-h・11/28 15:25 の決め 1〜10（相談役の確定と開発の CC の細部）と 16:35 の直し 1・3・5＝作り直し v2・起草まで＝当てていない）
--   名前：0253_audit_scrub_reservation_keep。0229_anonymize_scrub（11/28 12:36 本番）の続き＝同じ形（行まるごとから個人の鍵を引き、欄の名前だけ fields に残す）。
--   当たり（docs/tmp/read_205_1128.md のア-2・開発の CC が 11/28 13:25 に本番で数えた）：予約 7 本とキープ 2 本が今も監査（audit_logs の before_json／after_json／reason）に
--     呼び名・メモ・却下の理由・タグ名・ボトル名を書く（デモでない会社に 43 行）。匿名化が伏せる鍵は guest_name・memo／tag_label・note の 4 つだけ＝却下の理由とボトル名が残る。
--   中身（作り直し 10 本・同じ署名・CREATE OR REPLACE・SECURITY DEFINER と search_path は今のまま・ACL は今と同じ文で言い直す）：
--     ★1 予約 7 本（reservation_create・reservation_request・reservation_request_guest・reservation_update・reservation_decide・reservation_set_status・reservation_to_check）：
--         監査の before／after に渡す行まるごと（to_jsonb）から guest_name・memo・rejected_reason の鍵を引く。行まるごとを after に書く 5 本は、入れた欄（null でない欄）・変わった欄の名前だけを
--         'fields'（文字の配列）に足す。ほかの鍵と値は変えない。reservation_set_status と reservation_to_check の after（status ほか＝個人の値なし）は今のまま。
--         reservation_decide：監査の reason 列に却下の理由の文を渡さない（fields の rejected_reason で分かる）。行の rejected_reason には今までどおり入る。
--         reservation_to_check の中の 'reservation_guest_to_customer'：after から 'name' を外し、'fields' に欄の名前（name）だけ。
--     ★2 キープ 2 本（bottle_keep_register＝0231 の後の本文の上に・bottle_keep_update）：同じ形で tag_label・note・bottle_name の鍵を引き、'fields' を足す。
--     ★3 匿名化済みのお客様への書き戻しを断る（0229 の customer_update・customer_note_add と同じ例外の文 'anonymized'）：
--         reservation_create＝p_customer_id が匿名化済み（'invalid customer' の確かめの直後）／bottle_keep_register＝p_customer_id が匿名化済み（お客様の照らしの直後）／
--         reservation_update（直し 1）＝匿名化済みのお客様を新しく付ける変更と、匿名化済みのお客様が付いたまま呼び名かメモを今と違う値にする変更だけ（日時・卓・人数・指名の種類・担当の変更と、お客様を外す変更は通す）／
--         bottle_keep_update＝そのキープのお客様が匿名化済みで、タグ名・メモ・ボトル名を今の行と違う値にする呼び出しだけ（状態・残量・期限・棚は通す）。
--         reservation_request は今も cu.is_active で断る＝この柵は変えない。
--     ★4 customer_anonymize（0229 の後の本文の上に）：伏せる鍵に予約の rejected_reason・キープの bottle_name を足す。予約の行の rejected_reason も null に。
--         この人の予約を target にした監査の行の reason 列に値があれば同じ伏せ字「（匿名化で伏せた）」に。匿名化の監査の after の形は変えない。
--         直し 3＝キープの行の bottle_name を null にし（商品名に戻る）、タグ名を「削除済み顧客 {商品名}」（60 字）に組み直す。
--         直し 5＝付け替えた後の前の人の値：今はこの人の物でない予約・キープを target にした監査の行でも、before か after に写っている customer_id がこの人である側の鍵
--         （予約＝guest_name・memo・rejected_reason／キープ＝tag_label・note・bottle_name）を伏せる（もう片方の側は触らない）。その行の reason 列は、どちらかの側がこの人なら伏せる。同じ会社の行だけ。
--         伏せる物が残っているかは側ごとに見る（0229 の式は before と after を重ねて見るので、before に値・after が null の鍵を見落とす＝その行も伏せるようになる）。
--     ★5 1 回だけの追い付き（0229 の ★6 と同じ作り・デモでない会社・もう匿名化した人だけ）：★4 で足した物を同じ式で＝予約の行の rejected_reason を null・キープの行の bottle_name を null にして
--         タグ名を組み直す（直し 3）・今の持ち主の監査の行の rejected_reason／bottle_name の鍵と予約の監査の reason 列・付け替えた後の前の人の側の鍵（直し 5）。
--         伏せた人ごとに監査 1 行（mig0253.mask_anonymized・system）。動く行が無ければ何も書かない。もう 1 回流しても何もしない。
--         本番の今（11/28 13:25 に数えた）：匿名化済み 1 人・その人の予約の却下の理由 0・キープのボトル名 0＝動く行 0 の見込み（付け替えた後の行は数えていない）。
--   変えないもの：表・列・索引・ポリシー・ほかの関数（関数 528・表 133・ポリシー 152 のまま）。柵・行の書込・戻り値・署名。匿名化していないお客様の側の監査の値は 1 つも書き換えない。
--     入れていないもの：領収書の宛名（receipt_issue）・キープ出しの印字名（bottle_keep_out）＝11/28 15:25 の決め 5。
--   翻訳元：本番の今の定義（2026-11-28 15:17 の pg_get_functiondef＝docs/tmp/audit_scrub2_1128/live/）。md5(replace(prosrc, E'\r', ''))：
--     reservation_create 1d45f0f124c1ed5a39ba5a60d7d65134
--     reservation_request f0c51a0af5e409166b02ffbcc666f236
--     reservation_request_guest 7b524da58dac47546ed28f266cb4798a
--     reservation_update 3542fea6177d5c1f9a96b144883f5dc0
--     reservation_decide a0088416fc0a462947f07662fe506a69
--     reservation_set_status 4c3123db1c932214383fdd887e013de2
--     reservation_to_check 70d9158cdc18d66f624b2f67dab5c759
--     bottle_keep_register da32bac7bb36ce08846d182a5b48f402
--     bottle_keep_update 90c8f85987e6ef19d7740a04577c3510
--     customer_anonymize efde6ea8a2a9d31ef8da4e348b8d566c
--   本番の今の定義との差分：docs/tmp/audit_scrub2_1128/v2/diff_live.md。
--   事前確認：docs/tmp/audit_scrub2_1128/v2/0253_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/audit_scrub2_1128/v2/0253_verify.sql。
begin;
set local lock_timeout = '10s';

-- ═══ ★1・★3 reservation_create（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_create(p_store_id uuid, p_reserved_at timestamp with time zone, p_customer_id uuid DEFAULT NULL::uuid, p_cast_id uuid DEFAULT NULL::uuid, p_guest_name text DEFAULT NULL::text, p_party_size integer DEFAULT NULL::integer, p_nom_type text DEFAULT NULL::text, p_memo text DEFAULT NULL::text, p_seat_id uuid DEFAULT NULL::uuid, p_stay_minutes integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org         uuid := public.auth_org_id();
  v_role        text := public.auth_role();
  v_store_org   uuid;
  v_guest       text;
  v_actor       uuid;
  v_id          uuid;
  v_seat_store  uuid;
  v_seat_active boolean;
  v_stay        tstzrange;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  if p_reserved_at is null then raise exception 'bad reserved_at'; end if;
  if p_party_size is not null and p_party_size <= 0 then raise exception 'bad people'; end if;
  if p_nom_type is not null and p_nom_type not in ('hon','jonai','dohan','free') then raise exception 'bad nom_type'; end if;
  if p_guest_name is not null and length(p_guest_name) > 80 then raise exception 'bad name'; end if;
  v_guest := nullif(trim(coalesce(p_guest_name, '')), '');

  select org_id into v_store_org from public.stores where id = p_store_id;
  if v_store_org is null or v_store_org <> v_org then raise exception 'invalid store'; end if;

  -- ★B-5①: 定休日ハード拒否（時間外は拒否しない=UI 警告・未設定は通す）
  if public.reservation_is_closed_day(p_store_id, p_reserved_at) then
    raise exception 'closed day';
  end if;

  if not (v_role = 'owner'
          or (v_role = 'manager' and p_store_id = public.auth_store_id())
          or (v_role = 'staff' and p_store_id = public.auth_store_id()
              and public.auth_staff_can_crm())) then
    raise exception 'forbidden';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers cu
    where cu.id = p_customer_id and cu.org_id = v_org and cu.store_id = p_store_id
  ) then
    raise exception 'invalid customer';
  end if;
  -- ★0253（11/28 15:25 の決め 7）: 匿名化済みのお客様には予約を書き戻さない（customer_update・customer_note_add と同じ例外の文）
  if p_customer_id is not null and exists (select 1 from public.customers cu where cu.id = p_customer_id and cu.anonymized_at is not null) then raise exception 'anonymized'; end if;

  if p_cast_id is not null and not exists (
    select 1 from public.casts c
    where c.id = p_cast_id and c.org_id = v_org and c.store_id = p_store_id and c.is_active
  ) then
    raise exception 'bad cast';
  end if;

  if (p_seat_id is null) <> (p_stay_minutes is null) then raise exception 'bad stay'; end if;
  if p_seat_id is not null then
    if p_stay_minutes not in (60, 90, 120, 180) then raise exception 'bad stay'; end if;
    select s.store_id, s.is_active into v_seat_store, v_seat_active
    from public.seats s where s.id = p_seat_id and s.org_id = v_org;
    if v_seat_store is null or v_seat_store <> p_store_id then raise exception 'invalid store'; end if;
    if not v_seat_active then raise exception 'bad seat'; end if;
    v_stay := tstzrange(p_reserved_at, p_reserved_at + make_interval(mins => p_stay_minutes), '[)');
    if exists (
      select 1 from public.reservations r
      where r.org_id = v_org and r.seat_id = p_seat_id and r.status = 'booked'
        and r.stay && v_stay
    ) then
      raise exception 'seat time conflict';
    end if;
  end if;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;

  insert into public.reservations
    (org_id, store_id, customer_id, cast_id, guest_name, reserved_at, party_size, nom_type,
     status, memo, created_by, seat_id, stay)
  values
    (v_org, p_store_id, p_customer_id, p_cast_id, v_guest, p_reserved_at, p_party_size, p_nom_type,
     'booked', p_memo, v_actor, p_seat_id, v_stay)
  returning id into v_id;

  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査に呼び名・メモ・却下の理由の値を書かない＝行から個人の鍵を引き、入れた欄の名前だけ fields に
  perform public.audit_log_write('reservation_create', 'reservations:' || v_id::text,
    null, (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
                  || jsonb_build_object('fields', to_jsonb(array_remove(array[
                       case when r.guest_name is not null then 'guest_name' end,
                       case when r.memo is not null then 'memo' end,
                       case when r.rejected_reason is not null then 'rejected_reason' end], null)))
             from public.reservations r where r.id = v_id), p_store_id);
  return v_id;
end $function$;

-- ═══ ★1 reservation_request（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_request(p_store_id uuid, p_customer_id uuid, p_at timestamp with time zone, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid;
  v_cast  uuid := public.auth_cast_id();
  v_row   record;
  v_id    uuid;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if v_cast is null then raise exception 'no cast for caller'; end if;                      -- ★3 cast セルフ専用
  select c.org_id, c.store_id, c.user_id, c.is_active into v_row from public.casts c where c.id = v_cast;
  if v_row.org_id is null or v_row.org_id <> public.auth_org_id() or v_row.store_id <> p_store_id or not v_row.is_active then raise exception 'forbidden'; end if;
  v_org := v_row.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;   -- ★3 reservation_create と同区分（A3）
  if p_at is null then raise exception 'bad reserved_at'; end if;
  if p_kind is null or p_kind not in ('hon','dohan') then raise exception 'bad kind'; end if;
  if public.reservation_is_closed_day(p_store_id, p_at) then raise exception 'closed day'; end if;
  -- ★3 追補1-5: 自分の担当客だけ（customer_list_summary の cast 分岐＝cu.cast_id = v_cast と同じ判定）
  if p_customer_id is null or not exists (
    select 1 from public.customers cu where cu.id = p_customer_id and cu.org_id = v_org and cu.store_id = p_store_id and cu.cast_id = v_cast and cu.is_active
  ) then
    raise exception 'bad customer';
  end if;
  insert into public.reservations (org_id, store_id, customer_id, cast_id, reserved_at, nom_type, status, requested_by_cast, created_by)
  values (v_org, p_store_id, p_customer_id, v_cast, p_at, p_kind, 'pending', v_cast, v_row.user_id)
  returning id into v_id;
  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査の形をほかの予約の関数にそろえる＝行から個人の鍵を引き、入れた欄の名前だけ fields に（この関数は呼び名・メモを入れない＝fields は空）
  perform public.audit_log_write('reservation_request', 'reservations:' || v_id::text, null,
    (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when r.guest_name is not null then 'guest_name' end,
                 case when r.memo is not null then 'memo' end,
                 case when r.rejected_reason is not null then 'rejected_reason' end], null)))
       from public.reservations r where r.id = v_id), p_store_id);
  return v_id;
end $function$;

-- ═══ ★1 reservation_request_guest（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_request_guest(p_store_id uuid, p_guest_name text, p_party_size integer, p_at timestamp with time zone, p_kind text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0183（M-4・Agoora 確定 10/26 ⑤）: キャスト本人の予約申請（新規のお客様）＝仮の呼び名＋人数（customer_id なし）。reservation_request（担当客）と同じ柵・同じ 'pending'。
--   来店時（reservation_to_check）に顧客カルテを作って紐づけ＝申請したキャストの担当客。呼び名 1〜40 字・人数 1〜20。
declare
  v_org   uuid;
  v_cast  uuid := public.auth_cast_id();
  v_row   record;
  v_id    uuid;
  v_name  text := trim(coalesce(p_guest_name, ''));
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if v_cast is null then raise exception 'no cast for caller'; end if;
  select c.org_id, c.store_id, c.user_id, c.is_active into v_row from public.casts c where c.id = v_cast;
  if v_row.org_id is null or v_row.org_id <> public.auth_org_id() or v_row.store_id <> p_store_id or not v_row.is_active then raise exception 'forbidden'; end if;
  v_org := v_row.org_id;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_at is null then raise exception 'bad reserved_at'; end if;
  if p_kind is null or p_kind not in ('hon','dohan') then raise exception 'bad kind'; end if;
  if length(v_name) < 1 or length(v_name) > 40 then raise exception 'bad guest name'; end if;
  if p_party_size is null or p_party_size < 1 or p_party_size > 20 then raise exception 'bad party size'; end if;
  if public.reservation_is_closed_day(p_store_id, p_at) then raise exception 'closed day'; end if;
  insert into public.reservations (org_id, store_id, customer_id, cast_id, guest_name, party_size, reserved_at, nom_type, status, requested_by_cast, created_by)
  values (v_org, p_store_id, null, v_cast, v_name, p_party_size, p_at, p_kind, 'pending', v_cast, v_row.user_id)
  returning id into v_id;
  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査に呼び名の値を書かない＝行から個人の鍵を引き、入れた欄の名前だけ fields に
  perform public.audit_log_write('reservation_request_guest', 'reservations:' || v_id::text, null,
    (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when r.guest_name is not null then 'guest_name' end,
                 case when r.memo is not null then 'memo' end,
                 case when r.rejected_reason is not null then 'rejected_reason' end], null)))
       from public.reservations r where r.id = v_id), p_store_id);
  return v_id;
end $function$;

-- ═══ ★1・★3 reservation_update（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_update(p_reservation_id uuid, p_reserved_at timestamp with time zone, p_customer_id uuid, p_cast_id uuid, p_guest_name text, p_party_size integer, p_nom_type text, p_memo text, p_seat_id uuid DEFAULT NULL::uuid, p_stay_minutes integer DEFAULT NULL::integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org         uuid := public.auth_org_id();
  v_role        text := public.auth_role();
  v_res         public.reservations;
  v_guest       text;
  v_before      jsonb;
  v_seat_store  uuid;
  v_seat_active boolean;
  v_stay        tstzrange;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  if p_reserved_at is null then raise exception 'bad reserved_at'; end if;
  if p_party_size is not null and p_party_size <= 0 then raise exception 'bad people'; end if;
  if p_nom_type is not null and p_nom_type not in ('hon','jonai','dohan','free') then raise exception 'bad nom_type'; end if;
  if p_guest_name is not null and length(p_guest_name) > 80 then raise exception 'bad name'; end if;
  v_guest := nullif(trim(coalesce(p_guest_name, '')), '');

  select * into v_res from public.reservations
  where id = p_reservation_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  if not (v_role = 'owner'
          or (v_role = 'manager' and v_res.store_id = public.auth_store_id())
          or (v_role = 'staff' and v_res.store_id = public.auth_store_id()
              and public.auth_staff_can_crm())) then
    raise exception 'forbidden';
  end if;

  if v_res.status <> 'booked' then raise exception 'not editable'; end if;

  -- ★B-5①: 定休日ハード拒否（店は既存行の store_id・時間外は UI 警告・未設定は通す）
  if public.reservation_is_closed_day(v_res.store_id, p_reserved_at) then
    raise exception 'closed day';
  end if;

  if p_customer_id is not null and not exists (
    select 1 from public.customers cu
    where cu.id = p_customer_id and cu.org_id = v_org and cu.store_id = v_res.store_id
  ) then
    raise exception 'invalid customer';
  end if;
  -- ★0253（11/28 15:25 の決め 7・16:35 の直し 1）: 匿名化済みのお客様には書き戻さない。断るのは 2 つだけ（日時・卓・人数・指名の種類・担当の変更と、お客様を外す・ほかの人に替える変更は通す）：
  --   (a) 匿名化済みのお客様を新しく付ける（今の行の customer_id と違う）／(b) 匿名化済みのお客様が付いたまま、呼び名かメモを今と違う値にする（書いた後の値＝v_guest・p_memo が今の行と is distinct from。呼び名は「書く値がある」ときだけ＝画面はお客様を選ぶと呼び名を送らない＝空にするだけの変更は通す＝16:35 の直し 1 の続き・18:35 の 2）
  if p_customer_id is not null and exists (select 1 from public.customers cu where cu.id = p_customer_id and cu.anonymized_at is not null)
     and (p_customer_id is distinct from v_res.customer_id or (v_guest is not null and v_guest is distinct from v_res.guest_name) or p_memo is distinct from v_res.memo) then
    raise exception 'anonymized';
  end if;
  if p_cast_id is not null and not exists (
    select 1 from public.casts c
    where c.id = p_cast_id and c.org_id = v_org and c.store_id = v_res.store_id and c.is_active
  ) then
    raise exception 'bad cast';
  end if;

  if (p_seat_id is null) <> (p_stay_minutes is null) then raise exception 'bad stay'; end if;
  if p_seat_id is not null then
    if p_stay_minutes not in (60, 90, 120, 180) then raise exception 'bad stay'; end if;
    select s.store_id, s.is_active into v_seat_store, v_seat_active
    from public.seats s where s.id = p_seat_id and s.org_id = v_org;
    if v_seat_store is null or v_seat_store <> v_res.store_id then raise exception 'invalid store'; end if;
    if not v_seat_active then raise exception 'bad seat'; end if;
    v_stay := tstzrange(p_reserved_at, p_reserved_at + make_interval(mins => p_stay_minutes), '[)');
    if exists (
      select 1 from public.reservations r
      where r.org_id = v_org and r.seat_id = p_seat_id and r.status = 'booked'
        and r.id <> p_reservation_id
        and r.stay && v_stay
    ) then
      raise exception 'seat time conflict';
    end if;
  end if;

  v_before := to_jsonb(v_res) - array['guest_name','memo','rejected_reason'];   -- ★0253（#205 の残り）: 監査の before から個人の鍵を引く
  update public.reservations
     set reserved_at = p_reserved_at,
         customer_id = p_customer_id,
         cast_id     = p_cast_id,
         guest_name  = v_guest,
         party_size  = p_party_size,
         nom_type    = p_nom_type,
         memo        = p_memo,
         seat_id     = p_seat_id,
         stay        = v_stay,
         updated_at  = now()
   where id = p_reservation_id;

  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査に呼び名・メモ・却下の理由の値を書かない＝行から個人の鍵を引き、変わった欄の名前だけ fields に
  perform public.audit_log_write('reservation_update', 'reservations:' || p_reservation_id::text,
    v_before, (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
                      || jsonb_build_object('fields', to_jsonb(array_remove(array[
                           case when r.guest_name is distinct from v_res.guest_name then 'guest_name' end,
                           case when r.memo is distinct from v_res.memo then 'memo' end,
                           case when r.rejected_reason is distinct from v_res.rejected_reason then 'rejected_reason' end], null)))
                 from public.reservations r where r.id = p_reservation_id),
    v_res.store_id);
end $function$;

-- ═══ ★1 reservation_decide（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_decide(p_reservation_id uuid, p_decision text, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_r      record;
  v_actor  uuid;
  v_before jsonb;
  v_reason text;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_decision is null or p_decision not in ('approve','reject') then raise exception 'bad decision'; end if;
  v_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_reason is not null and length(v_reason) > 200 then raise exception 'bad reason'; end if;
  select r.id, r.org_id, r.store_id, r.status into v_r from public.reservations r where r.id = p_reservation_id;
  if v_r.id is null or v_r.org_id <> v_org then raise exception 'forbidden'; end if;
  -- ★3 追補1-1: 承認者＝reservation_create と同じゲート（owner／manager 自店／staff can_crm・can_register は含めない）
  if not (v_role = 'owner'
          or (v_role = 'manager' and v_r.store_id = public.auth_store_id())
          or (v_role = 'staff' and v_r.store_id = public.auth_store_id()
              and public.auth_staff_can_crm())) then
    raise exception 'forbidden';
  end if;
  if v_r.status <> 'pending' then raise exception 'not pending'; end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  select to_jsonb(r) into v_before from public.reservations r where r.id = p_reservation_id;
  update public.reservations
     set status = case when p_decision = 'approve' then 'booked' else 'rejected' end,
         rejected_reason = case when p_decision = 'reject' then v_reason else null end,
         decided_by = v_actor, decided_at = now(), updated_at = now()
   where id = p_reservation_id;
  -- ★0253（#205 の残り・裁定511-5／519-h・11/28 15:25 の決め 2）: 監査に呼び名・メモ・却下の理由の値を書かない＝行から個人の鍵を引き、変わった欄の名前だけ fields に。
  --   監査の reason 列にも却下の理由の文を渡さない（理由を入れた却下は fields の rejected_reason で分かる）。行の rejected_reason には今までどおり入る
  perform public.audit_log_write('reservation_decide', 'reservations:' || p_reservation_id::text, v_before - array['guest_name','memo','rejected_reason'],
    (select (to_jsonb(r) - array['guest_name','memo','rejected_reason'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when r.guest_name is distinct from (v_before->>'guest_name') then 'guest_name' end,
                 case when r.memo is distinct from (v_before->>'memo') then 'memo' end,
                 case when r.rejected_reason is distinct from (v_before->>'rejected_reason') then 'rejected_reason' end], null)))
       from public.reservations r where r.id = p_reservation_id), v_r.store_id);
  return p_reservation_id;
end $function$;

-- ═══ ★1 reservation_set_status（作り直し） ═══
CREATE OR REPLACE FUNCTION public.reservation_set_status(p_reservation_id uuid, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org    uuid := public.auth_org_id();
  v_role   text := public.auth_role();
  v_res    public.reservations;
  v_before jsonb;
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  -- 受け付ける値は cancelled/no_show のみ（visited への手動遷移・booked への復帰を封じる）
  if p_status is null or p_status not in ('cancelled','no_show') then raise exception 'bad status'; end if;

  -- 対象予約（org 照合）
  select * into v_res from public.reservations
  where id = p_reservation_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  -- 権限差（create と同型）
  if not (v_role = 'owner'
          or (v_role = 'manager' and v_res.store_id = public.auth_store_id())
          or (v_role = 'staff' and v_res.store_id = public.auth_store_id()
              and public.auth_staff_can_crm())) then
    raise exception 'forbidden';
  end if;

  -- 遷移制約: booked → cancelled/no_show のみ（visited/cancelled/no_show からの遷移は不可）
  if v_res.status <> 'booked' then raise exception 'bad transition'; end if;

  v_before := to_jsonb(v_res) - array['guest_name','memo','rejected_reason'];   -- ★0253（#205 の残り・裁定511-5／519-h）: 監査の before から個人の鍵（呼び名・メモ・却下の理由）を引く
  update public.reservations
     set status = p_status, updated_at = now()
   where id = p_reservation_id;

  perform public.audit_log_write('reservation_set_status', 'reservations:' || p_reservation_id::text,
    v_before, jsonb_build_object('status', p_status), v_res.store_id);
end $function$;

-- ═══ ★1 reservation_to_check（作り直し） ═══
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
  v_check_id := public.check_open(v_seat, v_res.party_size, v_nom_type, v_res.customer_id);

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

-- ═══ ★2・★3 bottle_keep_register（作り直し） ═══
CREATE OR REPLACE FUNCTION public.bottle_keep_register(p_store_id uuid, p_customer_id uuid, p_product_id uuid, p_note text DEFAULT NULL::text, p_remaining_pct integer DEFAULT NULL::integer, p_expires_on date DEFAULT NULL::date, p_shelf_no text DEFAULT NULL::text, p_bottle_name text DEFAULT NULL::text, p_check_line_id uuid DEFAULT NULL::uuid, p_status text DEFAULT 'active'::text, p_tag_label text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org       uuid;  -- ★0057(2): 初期化は null guard 後の coalesce 代入へ
  v_role      text := public.auth_role();
  v_store_org uuid;
  v_prod      record;
  v_id        uuid;
  v_line      record;  -- ★16 0153: 購入行（p_check_line_id）
  v_tag       text;    -- ★22 0175 v2（裁定419）: タグ名（空＝「{顧客名} {ボトル名}」を自動生成）
begin
  -- ★0057(1)
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  v_org := coalesce(public.auth_org_id(), public.auth_kiosk_org_id());  -- ★0057(2)
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_status is null or p_status not in ('active','pending') then raise exception 'bad status'; end if;   -- ★5 0173（裁定392）

  -- store の org 照合（クロステナント遮断・set_product 型）
  select org_id into v_store_org from public.stores where id = p_store_id;
  if v_store_org is null or v_store_org <> v_org then raise exception 'forbidden'; end if;

  perform public.assert_on_duty('bottle_keep_register');   -- ★0200（裁定472）: 出勤中だけ（店長以上は免除）
  -- ゲート（check_open 同型・can_register 準拠＝会計オペ）
  if (v_role = 'owner'
          or (v_role = 'manager' and p_store_id = public.auth_store_id())
          or (v_role = 'staff' and p_store_id = public.auth_store_id()
              and public.auth_staff_can_register())
          or (v_role = 'cast' and p_store_id = public.auth_store_id()
              and (p_check_line_id is null or public.auth_cast_check_allowed((select l.check_id from public.check_lines l where l.id = p_check_line_id and l.org_id = v_org)))   -- ★0231（相談役 11/27 12:10）: 自分の卓だけの店（cast_register_scope='own'）の柵＝check_add_line と同じ（購入行のある登録だけ＝伝票の無い登録は卓が無い）
              and public.auth_cast_can_register())
          -- ★0057(3): kiosk 腕（bottle_keep_register 足す＝確定②）
          or (p_store_id = public.auth_kiosk_register_store_id()
              and public.auth_kiosk_operator() is not null)) is not true then
    raise exception 'forbidden';
  end if;
  perform public.assert_cast_register_level2();   -- ★0231（相談役 11/27 12:10）: 段階 2（会計まで）の操作＝「注文のみ」（段階 1）の cast は 'forbidden'（check_close・check_pay・receipt_issue と同じ判定を内部の関数 1 本に・cast 以外と店の端末の腕には効かない）

  -- 顧客は同 org・同店（越境封鎖・null も不成立で raise）
  if not exists (
    select 1 from public.customers cu
    where cu.id = p_customer_id and cu.org_id = v_org and cu.store_id = p_store_id
  ) then
    raise exception 'invalid customer';
  end if;
  -- ★0253（11/28 15:25 の決め 7）: 匿名化済みのお客様にはキープを書き戻さない（customer_update・customer_note_add と同じ例外の文）
  if exists (select 1 from public.customers cu where cu.id = p_customer_id and cu.anonymized_at is not null) then raise exception 'anonymized'; end if;

  -- product 検証（check_add_line 同型: 同 org・同店・is_active）
  select * into v_prod from public.products where id = p_product_id;
  if v_prod.id is null or v_prod.org_id <> v_org
     or v_prod.store_id <> p_store_id then raise exception 'bad item'; end if;
  if not v_prod.is_active then raise exception 'inactive item'; end if;

  -- ★mig0094: 追加3列の入力検証（CHECK と同値・エラー文言を関数側で統一）
  if p_remaining_pct is not null and (p_remaining_pct < 0 or p_remaining_pct > 100) then
    raise exception 'bad remaining';
  end if;

  -- ★16 0153（305-6）: ボトル名（≤60・空→null）
  if p_bottle_name is not null and length(p_bottle_name) > 60 then raise exception 'bad bottle_name'; end if;
  -- ★16 0153: 購入行との紐づけ＝同店・同商品の行で、その行の伝票に紐づく顧客に限る（'bad line'／'not on check'）→ 行の注文者を持ち主にする（要裁定 (2)）
  if p_check_line_id is not null then
    select l.id, l.check_id, l.store_id, l.product_id into v_line from public.check_lines l where l.id = p_check_line_id and l.org_id = v_org;
    if v_line.id is null or v_line.store_id <> p_store_id or v_line.product_id is distinct from p_product_id then raise exception 'bad line'; end if;
    if not exists (select 1 from public.check_customers cc where cc.check_id = v_line.check_id and cc.customer_id = p_customer_id) then raise exception 'not on check'; end if;
    update public.check_lines set customer_id = p_customer_id where id = p_check_line_id;
  end if;
  -- ★22 0175 v2（裁定419）: タグ名＝入力（≤60）か既定「{顧客名} {ボトル名}」（ボトル名は p_bottle_name→商品名）
  if p_tag_label is not null and length(p_tag_label) > 60 then raise exception 'bad tag_label'; end if;
  v_tag := nullif(trim(coalesce(p_tag_label, '')), '');
  if v_tag is null then
    select left(cu.name || ' ' || coalesce(nullif(trim(coalesce(p_bottle_name, '')), ''), v_prod.name), 60) into v_tag from public.customers cu where cu.id = p_customer_id;
  end if;
  -- ★5 0173（裁定392）: status＝p_status（'active'／'pending'）
  insert into public.bottle_keeps (org_id, store_id, customer_id, product_id, status, opened_at, note, remaining_pct, expires_on, shelf_no, bottle_name, check_line_id, tag_label)   -- ★16: 末尾 ')' → ', bottle_name)'（0158 ★7: +check_line_id）
  values (v_org, p_store_id, p_customer_id, p_product_id, p_status, now(), p_note, p_remaining_pct, p_expires_on, p_shelf_no, nullif(trim(coalesce(p_bottle_name, '')), ''), p_check_line_id, v_tag)   -- ★16（0158 ★7: 購入行との紐づけ＝裁定314）
  returning id into v_id;

  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査にタグ名・メモ・ボトル名の値を書かない＝行から個人の鍵を引き、入れた欄の名前だけ fields に
  perform public.audit_log_write('bottle_keep_register', 'bottle_keeps:' || v_id::text, null,
    (select (to_jsonb(b) - array['tag_label','note','bottle_name'])
            || jsonb_build_object('fields', to_jsonb(array_remove(array[
                 case when b.tag_label is not null then 'tag_label' end,
                 case when b.note is not null then 'note' end,
                 case when b.bottle_name is not null then 'bottle_name' end], null)))
       from public.bottle_keeps b where b.id = v_id), p_store_id);
  return v_id;
end $function$;

-- ═══ ★2・★3 bottle_keep_update（作り直し） ═══
CREATE OR REPLACE FUNCTION public.bottle_keep_update(p_id uuid, p_remaining_pct integer, p_expires_on date, p_shelf_no text, p_status text, p_note text, p_bottle_name text DEFAULT NULL::text, p_tag_label text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org  uuid := public.auth_org_id();
  v_role text := public.auth_role();
  v_row  public.bottle_keeps;
  v_fields text[];   -- ★0253: 変わる個人の欄（タグ名・メモ・ボトル名）の名前
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if p_status is null or p_status not in ('active','empty','removed') then raise exception 'bad status'; end if;
  if p_remaining_pct is not null and (p_remaining_pct < 0 or p_remaining_pct > 100) then
    raise exception 'bad remaining';
  end if;
  if p_bottle_name is not null and length(p_bottle_name) > 60 then raise exception 'bad bottle_name'; end if;   -- ★17 0153（305-6）
  if p_tag_label is not null and length(p_tag_label) > 60 then raise exception 'bad tag_label'; end if;   -- ★22 0175 v2（裁定419）: null＝変えない（旧 client の互換）・空＝消す

  select * into v_row from public.bottle_keeps where id = p_id and org_id = v_org;
  if not found then raise exception 'not found'; end if;

  if not (v_role = 'owner'
          or (v_role = 'manager' and v_row.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;

  -- ★0253（#205 の残り）: 変わる個人の欄の名前（書いた後の値＝下の update と同じ式・今の行と is distinct from の物だけ）
  v_fields := array_remove(array[
    case when (case when p_tag_label is null then v_row.tag_label else nullif(trim(p_tag_label), '') end) is distinct from v_row.tag_label then 'tag_label' end,
    case when p_note is distinct from v_row.note then 'note' end,
    case when nullif(trim(coalesce(p_bottle_name, '')), '') is distinct from v_row.bottle_name then 'bottle_name' end], null);
  -- ★0253（11/28 15:25 の決め 7）: 匿名化済みのお客様のキープは、タグ名・メモ・ボトル名を今と違う値にする呼び出しだけ断る（状態・残量・期限・棚は通す＝棚の実物の処分は続けられる）
  if cardinality(v_fields) > 0 and exists (select 1 from public.customers cu where cu.id = v_row.customer_id and cu.anonymized_at is not null) then raise exception 'anonymized'; end if;

  update public.bottle_keeps
     set remaining_pct = p_remaining_pct, expires_on = p_expires_on,
         shelf_no = p_shelf_no, status = p_status, note = p_note,
         bottle_name = nullif(trim(coalesce(p_bottle_name, '')), ''),   -- ★17 0153: 末尾 ',' を足して 1 列
         tag_label = case when p_tag_label is null then tag_label else nullif(trim(p_tag_label), '') end   -- ★22 v2: タグ名（null＝据え置き）
   where id = p_id;

  -- ★0253（#205 の残り・裁定511-5／519-h）: 監査にタグ名・メモ・ボトル名の値を書かない＝行から個人の鍵を引き、変わった欄の名前だけ fields に
  perform public.audit_log_write('bottle_keep_update', 'bottle_keeps:' || p_id::text, to_jsonb(v_row) - array['tag_label','note','bottle_name'],
    (select (to_jsonb(b) - array['tag_label','note','bottle_name']) || jsonb_build_object('fields', to_jsonb(v_fields)) from public.bottle_keeps b where b.id = p_id), v_row.store_id);
end $function$;

-- ═══ ★4 customer_anonymize（作り直し） ═══
CREATE OR REPLACE FUNCTION public.customer_anonymize(p_customer_id uuid, p_reason text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cu     record;
  v_reason text;
  v_notes  int;   -- 309 追補1 (d): 同時削除した customer_notes の件数
  v_note_ids uuid[];   -- ★0229: 消すメモの id（前の監査の記録を伏せるため・消す前に取る）
  v_keeps  int := 0;   -- ★0229（#204）: タグ名を組み直したキープの数
  v_resv   int := 0;   -- ★0229（#204）: 呼び名・メモを伏せた予約の数
  v_masked int := 0;   -- ★0229（#205・裁定511-5）: 個人の値を伏せた監査の行の数
  v_actions text[];    -- ★0229: 伏せた監査の行の action
  c_mask constant jsonb := to_jsonb('（匿名化で伏せた）'::text);
  c_mask_text constant text := '（匿名化で伏せた）';   -- ★0253: 監査の reason 列を伏せる字（c_mask と同じ字）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;                              -- 起草判断 (c)
  v_reason := nullif(trim(coalesce(p_reason, '')), '');
  if v_reason is null or char_length(v_reason) > 200 then raise exception 'bad reason'; end if;
  select id, org_id, store_id, anonymized_at into v_cu from public.customers where id = p_customer_id for update;
  if v_cu.id is null or v_cu.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if v_cu.anonymized_at is not null then raise exception 'already anonymized'; end if;
  select coalesce(array_agg(n.id), '{}') into v_note_ids from public.customer_notes n where n.customer_id = p_customer_id;   -- ★0229
  delete from public.customer_notes where customer_id = p_customer_id;                                   -- 309 追補1 (d): 本文は audit に残さない
  get diagnostics v_notes = row_count;
  update public.customers
     set name          = '削除済み顧客',
         furigana      = null,
         tel           = null,
         birthday      = null,
         prefs         = null,
         memo          = null,
         is_active     = false,
         anonymized_at = now(),
         updated_at    = now()
   where id = p_customer_id;
  -- ★0229（#204）: キープのタグ名を組み直す（bottle_keep_register の既定と同じ式・顧客名は「削除済み顧客」）・メモを消す。人が付けたタグ名も名前を含みうるので全部組み直す
  update public.bottle_keeps b
     set tag_label = left('削除済み顧客 ' || coalesce((select p.name from public.products p where p.id = b.product_id), ''), 60),   -- ★0253（11/28 16:35 の直し 3）: ボトル名を商品名に戻した名前で組み直す
         note = null,
         bottle_name = null   -- ★0253（直し 3）: 手で入れたボトル名は名前を含みうる＝消す（商品名に戻る＝product_id は NOT NULL・画面はボトル名が無ければ商品名を出す）
   where b.customer_id = p_customer_id and b.org_id = v_cu.org_id;
  get diagnostics v_keeps = row_count;
  -- ★0229（#204）: 予約の呼び名とメモ（customer_id がこの人）
  update public.reservations r
     set guest_name = case when nullif(trim(coalesce(r.guest_name, '')), '') is null then r.guest_name else '削除済み顧客' end,
         memo = null,
         rejected_reason = null   -- ★0253（11/28 15:25 の決め 6）: 却下の理由も消す
   where r.customer_id = p_customer_id and r.org_id = v_cu.org_id;
  get diagnostics v_resv = row_count;
  -- ★0229（#205・裁定511-5）: 前の監査の記録の個人の値を伏せる（行・キー・ほかの値は残す・値が null のキーと伏せ済みは触らない）
  -- ★0253（裁定519-h・11/28 15:25 の決め 6）: 伏せる鍵に予約の rejected_reason・キープの bottle_name を足す。この人の予約を target にした監査の行の reason 列
  --   （reservation_decide が前に書いた却下の理由）も同じ字で伏せる（mreason＝reason 列も見る target）。
  -- ★0253（11/28 16:35 の直し 5）: 付け替えた後の「前の人」の値も伏せる＝今はこの人の物でない予約・キープを target にした監査の行のうち、before か after に写っている customer_id が
  --   この人である側の鍵だけ（もう片方の側＝ほかの人の値は触らない）。その行の reason 列は、どちらかの側がこの人なら伏せる。同じ会社の行だけ。
  --   x＝伏せる監査の行（mb／ma＝before／after の側を伏せるか）。伏せる物が残っているかは側ごとに見る（before と after を 1 つに重ねて見ると、before に値・after が null の鍵を見落とす）
  with t(target, keys, mreason) as (
    select 'customers:' || p_customer_id::text, array['name','furigana','tel','birthday','prefs','memo'], false
    union all select 'customer_notes:' || x::text, array['body'], false from unnest(v_note_ids) x
    union all select 'reservations:' || r.id::text, array['guest_name','memo','rejected_reason'], true from public.reservations r where r.customer_id = p_customer_id and r.org_id = v_cu.org_id
    union all select 'bottle_keeps:' || b.id::text, array['tag_label','note','bottle_name'], false from public.bottle_keeps b where b.customer_id = p_customer_id and b.org_id = v_cu.org_id
  ), x(id, keys, mb, ma, mreason) as (
    select a2.id, t.keys, true, true, t.mreason from public.audit_logs a2 join t on t.target = a2.target where a2.org_id = v_cu.org_id   -- 今の持ち主の行＝before と after の両方の側
    union all
    select a2.id, case when a2.target like 'reservations:%' then array['guest_name','memo','rejected_reason'] else array['tag_label','note','bottle_name'] end,   -- 直し 5: 付け替えた後の前の人＝customer_id がこの人である側だけ
           coalesce(a2.before_json->>'customer_id' = p_customer_id::text, false), coalesce(a2.after_json->>'customer_id' = p_customer_id::text, false), a2.target like 'reservations:%'
      from public.audit_logs a2
     where a2.org_id = v_cu.org_id and (a2.target like 'reservations:%' or a2.target like 'bottle_keeps:%')
       and (a2.before_json->>'customer_id' = p_customer_id::text or a2.after_json->>'customer_id' = p_customer_id::text)
       and not exists (select 1 from t where t.target = a2.target)
  ), m as (
    update public.audit_logs a
       set before_json = case when x.mb and jsonb_typeof(a.before_json) = 'object' then coalesce((select jsonb_object_agg(e.key, case when e.key = any(x.keys) and e.value <> 'null'::jsonb then c_mask else e.value end) from jsonb_each(a.before_json) e), a.before_json) else a.before_json end,
           after_json  = case when x.ma and jsonb_typeof(a.after_json) = 'object' then coalesce((select jsonb_object_agg(e.key, case when e.key = any(x.keys) and e.value <> 'null'::jsonb then c_mask else e.value end) from jsonb_each(a.after_json) e), a.after_json) else a.after_json end,
           reason = case when x.mreason and a.reason is not null then c_mask_text else a.reason end
      from x
     where a.id = x.id
       and ((x.mb and exists (select 1 from jsonb_each(case when jsonb_typeof(a.before_json) = 'object' then a.before_json else '{}'::jsonb end) e where e.key = any(x.keys) and e.value <> 'null'::jsonb and e.value <> c_mask))
            or (x.ma and exists (select 1 from jsonb_each(case when jsonb_typeof(a.after_json) = 'object' then a.after_json else '{}'::jsonb end) e where e.key = any(x.keys) and e.value <> 'null'::jsonb and e.value <> c_mask))
            or (x.mreason and a.reason is not null and a.reason <> c_mask_text))
    returning a.action
  )
  select count(*)::int, coalesce(array_agg(distinct m.action order by m.action), '{}') into v_masked, v_actions from m;
  -- 監査（個人情報の値は before にも残さない・消したフィールド名のみ・reason 列に理由）。★0229: キープ・予約・伏せた監査の行の数を足す（伏せたこと自体の記録＝裁定511-5）
  perform public.audit_log_write('customer_anonymize', 'customers:' || p_customer_id::text,
    null,
    jsonb_build_object('anonymized_at', now(),
                       'fields', to_jsonb(array['name','furigana','tel','birthday','prefs','memo','is_active']),
                       'notes_deleted', v_notes,
                       'keeps_relabelled', v_keeps,
                       'reservations_cleared', v_resv,
                       'audit_rows_masked', v_masked,
                       'audit_masked_actions', to_jsonb(v_actions)),
    v_cu.store_id, v_reason);
  return p_customer_id;
end $function$;

-- ═══ ACL（今と同じ・言い直し） ═══
revoke execute on function public.reservation_create(uuid, timestamp with time zone, uuid, uuid, text, integer, text, text, uuid, integer) from public, anon;
grant execute on function public.reservation_create(uuid, timestamp with time zone, uuid, uuid, text, integer, text, text, uuid, integer) to authenticated;
revoke execute on function public.reservation_request(uuid, uuid, timestamp with time zone, text) from public, anon;
grant execute on function public.reservation_request(uuid, uuid, timestamp with time zone, text) to authenticated;
revoke execute on function public.reservation_request_guest(uuid, text, integer, timestamp with time zone, text) from public, anon;
grant execute on function public.reservation_request_guest(uuid, text, integer, timestamp with time zone, text) to authenticated;
revoke execute on function public.reservation_update(uuid, timestamp with time zone, uuid, uuid, text, integer, text, text, uuid, integer) from public, anon;
grant execute on function public.reservation_update(uuid, timestamp with time zone, uuid, uuid, text, integer, text, text, uuid, integer) to authenticated;
revoke execute on function public.reservation_decide(uuid, text, text) from public, anon;
grant execute on function public.reservation_decide(uuid, text, text) to authenticated;
revoke execute on function public.reservation_set_status(uuid, text) from public, anon;
grant execute on function public.reservation_set_status(uuid, text) to authenticated;
revoke execute on function public.reservation_to_check(uuid, uuid, text) from public, anon;
grant execute on function public.reservation_to_check(uuid, uuid, text) to authenticated;
revoke execute on function public.bottle_keep_register(uuid, uuid, uuid, text, integer, date, text, text, uuid, text, text) from public, anon;
grant execute on function public.bottle_keep_register(uuid, uuid, uuid, text, integer, date, text, text, uuid, text, text) to authenticated;
revoke execute on function public.bottle_keep_update(uuid, integer, date, text, text, text, text, text) from public, anon;
grant execute on function public.bottle_keep_update(uuid, integer, date, text, text, text, text, text) to authenticated;
revoke execute on function public.customer_anonymize(uuid, text) from public, anon;
grant execute on function public.customer_anonymize(uuid, text) to authenticated;

-- ═══ ★5 1 回だけの追い付き（もう匿名化した人＝★4 で足した物を同じ式で・デモでない会社だけ・無ければ何もしない） ═══
--   伏せるのは、匿名化済みのお客様（customers.anonymized_at is not null）に今結び付いている予約とキープと、監査の行のうち customer_id がその人である側だけ。匿名化していないお客様の行・その人の側の監査の値には触らない。
--   変えたお客様ごとに監査 1 行（action 'mig0253.mask_anonymized'・actor_kind 'system'・actor_ref 'mig0253'・after は 0229 と同じ 4 つの鍵＝keeps_relabelled はボトル名を戻したキープの数）。
do $mig0253$
declare
  r record;
  v_keeps int; v_resv int; v_masked int; v_actions text[];
  c_mask constant jsonb := to_jsonb('（匿名化で伏せた）'::text);
  c_mask_text constant text := '（匿名化で伏せた）';
begin
  for r in
    select cu.id, cu.org_id, cu.store_id
      from public.customers cu join public.orgs o on o.id = cu.org_id
     where not o.is_demo and cu.anonymized_at is not null
     order by cu.org_id, cu.id
  loop
    -- 直し 3: キープの行のボトル名を商品名に戻し、タグ名を組み直す（customer_anonymize と同じ式・ボトル名の残っている行だけ）
    update public.bottle_keeps b
       set tag_label = left('削除済み顧客 ' || coalesce((select p.name from public.products p where p.id = b.product_id), ''), 60),
           bottle_name = null
     where b.customer_id = r.id and b.org_id = r.org_id and b.bottle_name is not null;
    get diagnostics v_keeps = row_count;
    update public.reservations x
       set rejected_reason = null
     where x.customer_id = r.id and x.org_id = r.org_id and x.rejected_reason is not null;
    get diagnostics v_resv = row_count;
    -- 監査の行：今の持ち主の行は 0229 が伏せていない鍵（rejected_reason・bottle_name）と予約の reason 列・付け替えた後の前の人の側は 3 つの鍵とも（直し 5＝0229 は 1 つも伏せていない）
    with t(target, keys, mreason) as (
      select 'reservations:' || x.id::text, array['rejected_reason'], true from public.reservations x where x.customer_id = r.id and x.org_id = r.org_id
      union all select 'bottle_keeps:' || b.id::text, array['bottle_name'], false from public.bottle_keeps b where b.customer_id = r.id and b.org_id = r.org_id
    ), x(id, keys, mb, ma, mreason) as (
      select a2.id, t.keys, true, true, t.mreason from public.audit_logs a2 join t on t.target = a2.target where a2.org_id = r.org_id   -- 今の持ち主の行＝before と after の両方の側
      union all
      select a2.id, case when a2.target like 'reservations:%' then array['guest_name','memo','rejected_reason'] else array['tag_label','note','bottle_name'] end,   -- 直し 5: 付け替えた後の前の人＝customer_id がこの人である側だけ
             coalesce(a2.before_json->>'customer_id' = r.id::text, false), coalesce(a2.after_json->>'customer_id' = r.id::text, false), a2.target like 'reservations:%'
        from public.audit_logs a2
       where a2.org_id = r.org_id and (a2.target like 'reservations:%' or a2.target like 'bottle_keeps:%')
         and (a2.before_json->>'customer_id' = r.id::text or a2.after_json->>'customer_id' = r.id::text)
         and not exists (select 1 from t where t.target = a2.target)
    ), m as (
      update public.audit_logs a
         set before_json = case when x.mb and jsonb_typeof(a.before_json) = 'object' then coalesce((select jsonb_object_agg(e.key, case when e.key = any(x.keys) and e.value <> 'null'::jsonb then c_mask else e.value end) from jsonb_each(a.before_json) e), a.before_json) else a.before_json end,
             after_json  = case when x.ma and jsonb_typeof(a.after_json) = 'object' then coalesce((select jsonb_object_agg(e.key, case when e.key = any(x.keys) and e.value <> 'null'::jsonb then c_mask else e.value end) from jsonb_each(a.after_json) e), a.after_json) else a.after_json end,
             reason = case when x.mreason and a.reason is not null then c_mask_text else a.reason end
        from x
       where a.id = x.id
         and ((x.mb and exists (select 1 from jsonb_each(case when jsonb_typeof(a.before_json) = 'object' then a.before_json else '{}'::jsonb end) e where e.key = any(x.keys) and e.value <> 'null'::jsonb and e.value <> c_mask))
              or (x.ma and exists (select 1 from jsonb_each(case when jsonb_typeof(a.after_json) = 'object' then a.after_json else '{}'::jsonb end) e where e.key = any(x.keys) and e.value <> 'null'::jsonb and e.value <> c_mask))
              or (x.mreason and a.reason is not null and a.reason <> c_mask_text))
      returning a.action
    )
    select count(*)::int, coalesce(array_agg(distinct m.action order by m.action), '{}') into v_masked, v_actions from m;
    if v_keeps + v_resv + v_masked > 0 then
      insert into public.audit_logs (org_id, store_id, actor_user_id, action, target, before_json, after_json, reason, actor_kind, actor_ref)
      values (r.org_id, r.store_id, null, 'mig0253.mask_anonymized', 'customers:' || r.id::text, null,
              jsonb_build_object('keeps_relabelled', v_keeps, 'reservations_cleared', v_resv, 'audit_rows_masked', v_masked, 'audit_masked_actions', to_jsonb(v_actions)),
              '0253: 匿名化済みのお客様の残りを伏せる（#205 の残り・裁定511-5・519-h）', 'system', 'mig0253');
    end if;
  end loop;
end $mig0253$;

commit;
