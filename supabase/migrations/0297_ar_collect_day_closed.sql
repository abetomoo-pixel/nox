-- 0297_ar_collect_day_closed.sql（2026-12-08 起草・開発の CC・売掛の束 v1・番号は仮＝当てる便で振り直す・貼らない＝合図は相談役）
-- ★載せ直し（12/8 夜・載せ直しの担当）：番号を 0300 → 0297 に取り直した（本文の注の番号も替えた）。積む順＝E-3 版 2（0290）・F 版 2（0291）・T 版 2（0292・0293）・小さい物 版 2（0294〜0296）の後。数の前提＝567・141・162。
-- 決め：食い違い 237（Agoora 12/8「締めた日には売掛の回収を入れられない」）・PLAN_AR_1208.md の Q6＝A（旗 reopen_flow に関係なく断る）・Q7＝A（先の日付は断る）。
-- ★1 receivable_collect（同じ署名・create or replace＝ACL 不変）に柵を 2 段：先の営業日は 'bad date'・締めた営業日（解除中でない）は 'day closed'。
--    位置＝冪等の 2 回目の照合（ロックの中）の後・'not open' の前（冪等の再送は締めた後でも前の id を返す＝規約 9 の並び）。
-- 数：関数・表・列・ポリシー・grant は変わらない。
-- 翻訳元：本番の pg_get_functiondef（2026-12-08 18:04:26・md5 eaaeb82f1e2d1ad3af838109f72ef280＝0092 の定義）＋生成器 docs/tmp/plan_1203/AR/v1_1208/gen/gen.cjs（アンカー置換 1 か所）。
-- 事前確認：m0297/0297_precheck.sql・検証クエリ：m0297/0297_verify.sql（どちらも先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）
begin;
set local lock_timeout = '10s';
-- ═══ ★1 receivable_collect ═══
CREATE OR REPLACE FUNCTION public.receivable_collect(p_receivable_id uuid, p_biz_date date, p_method text DEFAULT 'cash'::text, p_note text DEFAULT NULL::text, p_idem_key uuid DEFAULT NULL::uuid, p_amount integer DEFAULT NULL::integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_recv      record;
  v_method    text;
  v_actor     uuid;
  v_id        uuid;
  v_remaining int;      -- ★mig0092: 残高 = amount − deducted_amount − collected_amount
  v_amt       int;      -- ★mig0092: 今回回収額（p_amount null＝残額全額）
  v_full      boolean;  -- ★mig0092: 完済か
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_biz_date is null then raise exception 'bad date'; end if;
  if p_idem_key is null then raise exception 'idem required'; end if;
  v_method := coalesce(nullif(trim(coalesce(p_method,'')),''), 'cash');
  if v_method not in ('cash','card','other') then raise exception 'bad method'; end if;

  -- gate（org 照合 → owner/manager 自店）＝現行どおり
  select * into v_recv from public.receivables where id = p_receivable_id;
  if v_recv.id is null or v_recv.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_recv.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;

  -- ★冪等・並行リプレイ解決は payment_record_add の live prosrc と同型（前段 idem チェック →
  --   FOR UPDATE 直列化点 → INSERT on conflict do nothing → fallback SELECT）。相違は直列化点のみ＝
  --   payment_record_add は payslip(run,cast) を、本 RPC は receivable 行をロックする。
  -- 冪等（前段・org/ロール照合の後＝org 外ユーザーのキー存在確認悪用を防ぐ）: 既存回収は返す
  select id into v_id from public.ar_collections where idem_key = p_idem_key;
  if v_id is not null then return v_id; end if;

  -- 直列化点: receivable を FOR UPDATE（同一 receivable の並行呼びをコミット順へ一列化）
  select * into v_recv from public.receivables where id = p_receivable_id for update;
  -- ★冪等（後段・ロック内再チェック）: ロック取得＝先行 Tx はコミット済ゆえ、同一 idem の
  --   コミット済回収がここで必ず可視になる（READ COMMITTED での戻り値欠落＝並行リプレイの穴を封鎖）。
  select id into v_id from public.ar_collections where idem_key = p_idem_key;
  if v_id is not null then return v_id; end if;

  -- ★0297（食い違い 237・Agoora 12/8 Q6＝A・Q7＝A）: 回収の営業日の柵（冪等の返しの後＝再送は締めた後でも前の id を返す）
  --   ① 今の営業日より先の日付は断る（'bad date'）
  --   ② その店のその営業日の日報が締め済み（行があり、解除中＝reopened_at あり ∧ reclosed_at なし、でない）なら断る（'day closed'）＝旗 reopen_flow に関係なく
  if p_biz_date > public.biz_date_of(v_recv.store_id, now()) then raise exception 'bad date'; end if;
  if exists (select 1 from public.daily_reports d
              where d.store_id = v_recv.store_id and d.biz_date = p_biz_date
                and not (d.reopened_at is not null and d.reclosed_at is null)) then
    raise exception 'day closed';
  end if;

  -- 消込は open のみ（回収済/天引き済/void は不可＝別 idem の二重回収を拒否）
  if v_recv.status <> 'open' then raise exception 'not open'; end if;

  -- ★mig0092: 部分回収。p_amount null＝残額全額（残高 = amount − deducted_amount − collected_amount）
  --   従前は v_recv.amount ハードコード＝部分天引き済み行でも全額を ar_collections に積む過回収の潜在バグ
  --   があり、本改稿の残高基準で同時解消。
  v_remaining := v_recv.amount - v_recv.deducted_amount - v_recv.collected_amount;
  if v_remaining <= 0 then raise exception 'not open'; end if;  -- belt-and-suspenders（open で残0は不変量違反）
  v_amt := coalesce(p_amount, v_remaining);
  if v_amt <= 0 or v_amt > v_remaining then raise exception 'bad amount'; end if;
  v_full := (v_amt = v_remaining);

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.ar_collections
    (org_id, store_id, receivable_id, cast_id, customer_id, biz_date, amount, method, note, idem_key, created_by)
  values
    (v_recv.org_id, v_recv.store_id, p_receivable_id, v_recv.cast_id, v_recv.customer_id,
     p_biz_date, v_amt, v_method, nullif(trim(coalesce(p_note,'')),''), p_idem_key, v_actor)
  on conflict (idem_key) do nothing
  returning id into v_id;
  if v_id is null then
    -- ロック内再チェック済ゆえ通常不到達・belt-and-suspenders（payment_record_add 同型）
    select id into v_id from public.ar_collections where idem_key = p_idem_key; return v_id;
  end if;

  -- ★mig0092: 完済のみ 'collected'・部分は open 維持（天引き完済は payroll_finalize 側で 'deducted'）
  update public.receivables
     set collected_amount = collected_amount + v_amt,
         status = case when v_full then 'collected' else status end
   where id = p_receivable_id and status = 'open';

  perform public.audit_log_write('receivable_collect', 'receivables:' || p_receivable_id::text,
    jsonb_build_object('status', 'open', 'deducted_amount', v_recv.deducted_amount,
                       'collected_amount', v_recv.collected_amount),
    jsonb_build_object('status', case when v_full then 'collected' else 'open' end,
                       'collection_id', v_id, 'biz_date', p_biz_date,
                       'amount', v_amt, 'method', v_method,
                       'collected_amount', v_recv.collected_amount + v_amt,
                       'remaining', v_remaining - v_amt),
    v_recv.store_id);
  return v_id;
end $function$;
commit;
