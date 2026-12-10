-- 0298_ar_deduct_policy.sql（2026-12-08 起草・開発の CC・売掛の束 v1・番号は仮＝当てる便で振り直す・貼らない＝合図は相談役）
-- ★載せ直し（12/8 夜・載せ直しの担当）：番号を 0301 → 0298 に取り直した（本文の注の番号も替えた）。0297 の後。数の前提＝567 → 568・141・162。
-- 決め：食い違い 238・239（Agoora 12/8「売掛の給与天引きは、方針を選ぶ画面ごとローンチ前に作る」）・PLAN_AR_1208.md の Q2＝A・Q3＝B・Q5＝A（Agoora 12/8「全部推奨で」）。
-- ★1 receivable_mark_deduct（同じ署名・ACL 不変）＝印の時に引く月（deduct_period）を書く（伝票の営業日の月から、その店の run が finalized／paid の月を飛ばした一番古い月・24 回で 'bad period'）。
-- ★2 receivable_unmark_deduct（新設）＝印を外す（印だけ・額と月は動かさない）・owner／自店 manager・open ∧ 印ありだけ（違えば 'not marked'）・監査。
-- ★3 set_store_receivable_policy（署名が変わる＝2 引数を drop して 3 引数 p_cap_quarter boolean default null を作る・ACL を付け直す）
--      ＝キャスト負担から戻す時に印の付いた未回収の売掛が残っていれば 'marked receivables remain'・p_cap_quarter が null でなければ settings_json.ar_deduct_cap_quarter を書く。
-- payroll_finalize・payroll_reopen・consent_ok・表・列・CHECK は変えない。
-- 数：関数 567 → 568（新設 1・drop 1＋create 1・★載せ直しの前提＝E-3・F・T・小さい物の後）・表 141 のまま・列 0・grant＝receivable_unmark_deduct（authenticated・service_role）と set_store_receivable_policy の 3 引数（authenticated・service_role・付け直し）。
-- 翻訳元：本番の pg_get_functiondef（2026-12-08 18:04:26・receivable_mark_deduct md5 cd273ac771f52267713bef5937b204b4＝0201h・set_store_receivable_policy md5 6b70a9a053a54e1db879b1832f3b8970＝0201b）＋生成器 gen/gen.cjs。
-- ★版 4（12/9 下書き・読みと起草の担当）：★3 の監査の before の ar_deduct_cap_quarter を update の前に読む（版 3 は update の後に読み直していた＝before に新しい値が入った）。額・柵・署名・ACL・数は版 3 と同じ。
-- 事前確認：m0298/0298_precheck.sql・検証クエリ：m0298/0298_verify.sql（どちらも先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）
begin;
set local lock_timeout = '10s';
-- ═══ ★1 receivable_mark_deduct ═══
CREATE OR REPLACE FUNCTION public.receivable_mark_deduct(p_receivable_id uuid, p_consent boolean, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_recv  record;
  v_actor uuid;
  v_base  timestamptz;  -- ★0298: 引く月の起点（伝票の開始・伝票の無い売掛は作った時刻）
  v_period text;        -- ★0298: 引く月
  v_n     int := 0;     -- ★0298: 確定済みの月を飛ばした回数
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  select * into v_recv from public.receivables where id = p_receivable_id;
  if v_recv.id is null or v_recv.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_recv.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  -- ★0201h（2026-11-12・裁定485）: 控除に回せるのは店の売掛の方針が cast_liability_allowed の店だけ（customer_only／disabled は断る＝状態冪等の return より前）
  if (select s.receivable_policy from public.stores s where s.id = v_recv.store_id) is distinct from 'cast_liability_allowed' then raise exception 'cast liability not allowed'; end if;
  -- 状態冪等: 既に天引き対象なら return（consent は初回のみ・再呼びで上書きしない）
  if v_recv.deduct_from_cast then return p_receivable_id; end if;
  -- 印付けは open かつ 責任 cast あり のみ（客のみ売掛は cast 天引き不可）
  if v_recv.status <> 'open' then raise exception 'not open'; end if;
  if v_recv.cast_id is null then raise exception 'no cast'; end if;
  -- ★差し替え1箇所（労基法・全額払い・本人同意・撤回）＝consent_ok 単一関数
  if not public.consent_ok(p_receivable_id, p_consent) then raise exception 'consent required'; end if;

  -- ★0298（食い違い 238・Agoora 12/8 Q2＝A）: 引く月を書く＝伝票の営業日の月（すでに月が書いてあればその月）から数えて、
  --   その店の給与の run が確定も支払もしていない一番古い月（どの月にも載らない売掛を作らない）
  select ch.started_at into v_base from public.checks ch where ch.id = v_recv.check_id;
  v_period := coalesce(v_recv.deduct_period, to_char(public.biz_date_of(v_recv.store_id, coalesce(v_base, v_recv.created_at)), 'YYYY-MM'));
  while exists (select 1 from public.payroll_runs pr
                 where pr.store_id = v_recv.store_id and pr.period = v_period and pr.status in ('finalized','paid')) loop
    v_n := v_n + 1;
    if v_n > 24 then raise exception 'bad period'; end if;
    v_period := to_char(to_date(v_period || '-01', 'YYYY-MM-DD') + interval '1 month', 'YYYY-MM');
  end loop;

  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  update public.receivables
     set deduct_from_cast = true, consent_at = now(), consent_by = v_actor, deduct_period = v_period
   where id = p_receivable_id and status = 'open';

  perform public.audit_log_write('receivable_mark_deduct', 'receivables:' || p_receivable_id::text,
    jsonb_build_object('deduct_from_cast', false, 'deduct_period', v_recv.deduct_period),
    jsonb_build_object('deduct_from_cast', true, 'consent_by', v_actor, 'deduct_period', v_period,
                       'note', nullif(trim(coalesce(p_note,'')),'')),
    v_recv.store_id);
  return p_receivable_id;
end $function$;
-- ═══ ★2 receivable_unmark_deduct（新設） ═══
CREATE OR REPLACE FUNCTION public.receivable_unmark_deduct(p_receivable_id uuid, p_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_recv  record;
begin
  -- ★0298（食い違い 238・PLAN_AR_1208 2-4）: 天引きの印を外す（本人の同意の撤回・押し間違い）。柵は receivable_mark_deduct と同じ並び（org → owner／自店 manager）。
  --   外すのは印だけ＝deducted_amount・deduct_period は動かさない（給与の確定の解除 payroll_reopen の巻き戻しの条件＝状態・額・月が確定の時のまま、と食い違わないため）。
  --   方針は見ない（方針を戻した後にも外せる）。課金のゲートは付けない（同意の撤回は止めない＝receivable_mark_deduct と同じ）。
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  select * into v_recv from public.receivables where id = p_receivable_id for update;
  if v_recv.id is null or v_recv.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_recv.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if v_recv.status <> 'open' or not v_recv.deduct_from_cast then raise exception 'not marked'; end if;

  update public.receivables set deduct_from_cast = false where id = p_receivable_id;

  perform public.audit_log_write('receivable_unmark_deduct', 'receivables:' || p_receivable_id::text,
    jsonb_build_object('deduct_from_cast', true, 'consent_at', v_recv.consent_at, 'consent_by', v_recv.consent_by,
                       'deduct_period', v_recv.deduct_period, 'deducted_amount', v_recv.deducted_amount),
    jsonb_build_object('deduct_from_cast', false, 'note', nullif(trim(coalesce(p_note,'')),'')),
    v_recv.store_id);
  return p_receivable_id;
end $function$;
revoke execute on function public.receivable_unmark_deduct(uuid, text) from public, anon;
grant  execute on function public.receivable_unmark_deduct(uuid, text) to authenticated, service_role;
-- ═══ ★3 set_store_receivable_policy（2 引数 → 3 引数） ═══
drop function public.set_store_receivable_policy(uuid, text);
CREATE OR REPLACE FUNCTION public.set_store_receivable_policy(p_store_id uuid, p_policy text, p_cap_quarter boolean DEFAULT NULL::boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_store record;
  v_prev  text;
  v_prev_cap jsonb;   -- ★0298 版 4: 監査の before＝update の前の ar_deduct_cap_quarter（p_cap_quarter が null の時は null のまま）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_policy is null or p_policy not in ('disabled','customer_only','cast_liability_allowed') then raise exception 'bad receivable_policy'; end if;   -- ★8 CHECK 3 値逐語
  select id, org_id, receivable_policy into v_store from public.stores where id = p_store_id;                       -- ★8 settings_json→receivable_policy
  if v_store.org_id is null or v_store.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;  -- 店ポリシー＝owner 限定（D3a）

  v_prev := v_store.receivable_policy;                                                                               -- ★8 実列の現値
  -- ★0298（PLAN_AR_1208 Q5＝A）: キャスト負担（cast_liability_allowed）から別の方針へ戻す時、天引きの印の付いた未回収の売掛が残っていれば断る（先に印を外す）
  if v_prev = 'cast_liability_allowed' and p_policy <> 'cast_liability_allowed'
     and exists (select 1 from public.receivables r where r.store_id = p_store_id and r.status = 'open' and r.deduct_from_cast) then
    raise exception 'marked receivables remain';
  end if;
  -- ★0298 版 4: 監査の before は update の前に読む（版 3 は update の後に読み直していた）
  if p_cap_quarter is not null then
    select s.settings_json->'ar_deduct_cap_quarter' into v_prev_cap from public.stores s where s.id = p_store_id;
  end if;
  -- ★0201b ★1（2026-11-10）: 売掛の正本は settings_json.ar_enabled（ar_policy_ok・レジ・店舗設定が読む）＝列と同時に書く（disabled なら false・それ以外は true）
  update public.stores
     set receivable_policy = p_policy,
         settings_json = case when p_cap_quarter is null   -- ★0298（PLAN_AR_1208 Q3＝B）: 雇用のキャストの売掛の天引きを源泉の後の額の 1/4 までにする欄（null＝変えない・既定は鍵なし＝OFF）
                              then jsonb_set(coalesce(settings_json, '{}'::jsonb), '{ar_enabled}', to_jsonb(p_policy <> 'disabled'), true)
                              else jsonb_set(jsonb_set(coalesce(settings_json, '{}'::jsonb), '{ar_enabled}', to_jsonb(p_policy <> 'disabled'), true), '{ar_deduct_cap_quarter}', to_jsonb(p_cap_quarter), true) end
   where id = p_store_id;

  perform public.audit_log_write('set_store_receivable_policy', 'stores:' || p_store_id::text,   -- ★8 新規行（写経元なし）
    jsonb_build_object('receivable_policy', v_prev, 'ar_deduct_cap_quarter', v_prev_cap),   -- ★0298 版 4: update の前に読んだ値
    jsonb_build_object('receivable_policy', p_policy, 'ar_deduct_cap_quarter', p_cap_quarter), p_store_id);   -- ★8 action 名・キー名
end $function$;
revoke execute on function public.set_store_receivable_policy(uuid, text, boolean) from public, anon;
grant  execute on function public.set_store_receivable_policy(uuid, text, boolean) to authenticated, service_role;
commit;
