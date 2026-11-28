-- 0250_mid_pay_none_guard（仮の番号・Agoora の決め 6・#130・相談役 11/28 11:50・起草だけ・当てない）
--   決め：「途中払い：なし」を効かせる。なしの店は、日払いの窓で前払いを出さず、daily_pay_issue も断る。mig は 0239c の後に積む。画面の側は mig と同じ束で出す。
--   当たり：店の設定「途中払い」（stores.settings_json.mid_pay・'none'＝なし／'advance'＝前払（仮払・控除なし））を読むのは設定の画面・店の複製・set_store_profile の検証だけ。
--     日払いの発行（daily_pay_issue）は読まない＝「なし」の店でも前払（仮払・kind 'advance'）を発行できる。額は期の精算で引かれるので合っている（設定が効かないだけ）。
--   中身（作り直し 1 本・同じ署名・CREATE OR REPLACE・ACL は今と同じ文で言い直す）：
--     ★1 daily_pay_issue：店の settings_json.mid_pay が 'none' のとき、kind 'advance'（前払・仮払）の新しい発行を 'advance not allowed' で断る。
--        ・鍵が無い店（一度も「途中払い」を保存していない店）と 'advance' の店は今までどおり（null = 'none' は真にならない）。
--        ・日次精算（kind 'settlement'）はこの設定を見ない（0188 の柵＝精算方式 daily の店だけ のまま）。
--        ・置き場所は権限・店の照合と冪等リプレイの後＝発行済みの行の再送は今の行を返す。断るのは新しく行を作る道だけ。断ったときは行も監査も書かない（raise で戻る）。
--   変えないもの：表・列・索引・ポリシー・ほかの関数（関数・表・ポリシーの数は変わらない）。daily_pays の今ある行は 1 行も書き換えない（「なし」の店の前払の行もそのまま＝期の精算で引く）。
--     前借り（貸付＝adv_issue・adv_issue_bulk・cast_loan_grant）・送り・日払いの取消（daily_pay_cancel）は触らない。源泉の式・控除する期（0239c）・監査の中身は 1 字も変えない。
--   日払い・前払を発行する入口はこの 1 本だけ（daily_pays に insert する関数＝daily_pay_issue だけ・呼べるのは owner と自店の manager）。キャストのセルフ・店の端末の入口は無い（事前確認が見る）。
--   翻訳元（底本）：0239c を当てた後の本文＝docs/tmp/late_records_1126/0239c_late_records_daily_pay_on0236d.sql の 618〜704 行
--     （md5(prosrc)・CR を除いて d847d92f9abc415bdb5408a07081f690＝0239c の検証が全桁で見る値）。収蔵の最後の定義は 0188・12 本のうち作り直すのは 0239c だけ。
--     底本との差分：docs/tmp/bundle_1128/migs/0250/diff_base.md（足した 6 行だけ・底本の行は 1 字も変えていない）。
--   事前確認：docs/tmp/bundle_1128/migs/0250/0250_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/bundle_1128/migs/0250/0250_verify.sql。
--   順番：0239c の後（下の柵が 0239c の後の本文でなければ止める）。画面（p130_client.patch）は同じ束。
begin;
set local lock_timeout = '10s';

-- ★柵: 作り直す前の daily_pay_issue が 0239c の後の本文（CR を除いた md5）でなければ止める（0239c の繰り下げを消さない・2 回当てない）。
do $guard$ begin
  if coalesce((select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'daily_pay_issue'), '') <> 'd847d92f9abc415bdb5408a07081f690' then
    raise exception '0250: daily_pay_issue is not the 0239c body (apply 0239c first, run 0250_precheck.sql)';
  end if;
end $guard$;

-- ═══ ★1 daily_pay_issue（作り直し・同じ署名）＝「途中払い：なし」の店は前払（仮払）の新しい発行を断る ═══
CREATE OR REPLACE FUNCTION public.daily_pay_issue(p_cast_id uuid, p_biz_date date, p_gross integer, p_idem_key uuid, p_kind text DEFAULT 'settlement'::text, p_worked_hours numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_cast    record;
  v_actor   uuid;
  v_mode    text;
  v_wh      integer;
  v_warn    text;
  v_row     public.daily_pays;
  v_settle  text;   -- ★1 0158（裁定312）→ ★0239c（裁定511-8a・決め c）: 控除する期（既定＝biz_date の月・その月が確定済み・支払済みなら次の確定していない月）
  v_carry   text;   -- ★1 0158: 繰り下げ先（繰り下げたときだけ）
  v_kind    text;    -- ★0188（裁定434）: 源泉区分（withholding_kind・null＝既定＝委託 hostess／雇用 manual）
  v_cycle   text;    -- ★0188（裁定434 ④）: 店の精算方式（settlement_cycle・欠損＝monthly）
  v_cap     integer; -- ★20 0175 v2（CN-R ⑳ LunaNox）: 勤務時間で変わる日払いの上限（店設定 daily_pay_cap_tiers・p_worked_hours で読む）
  v_mid     text;    -- ★0250（Agoora の決め 6・#130）: 店の設定「途中払い」（settings_json.mid_pay・'none'＝なし／'advance'＝前払・鍵が無い店＝null＝今までどおり）
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;
  if p_idem_key is null then raise exception 'idem required'; end if;
  if p_biz_date is null then raise exception 'bad date'; end if;
  if p_gross is null or p_gross <= 0 then raise exception 'bad amount'; end if;
  if p_kind is null or p_kind not in ('settlement','advance') then raise exception 'bad kind'; end if;   -- ★1 0172
  select id, org_id, store_id, is_active into v_cast from public.casts where id = p_cast_id;
  if v_cast.id is null or v_cast.org_id <> public.auth_org_id() then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and v_cast.store_id = public.auth_store_id())) then
    raise exception 'forbidden';
  end if;
  if not v_cast.is_active then raise exception 'inactive cast'; end if;
  -- ★0188（裁定434 ④・Agoora 確定 10/27（2））: kind 'settlement'（日次精算＝計算期間 1 日・5,000 円×1 日を控除）は settlement_cycle＝'daily' の店だけ。それ以外の店の日払いは 'advance'（前払・仮払＝その場で源泉なし・期の精算で源泉）だけ＝二重控除を DB でも防ぐ
  select coalesce(nullif(s.settings_json->>'settlement_cycle', ''), 'monthly') into v_cycle from public.stores s where s.id = v_cast.store_id;
  if p_kind = 'settlement' and v_cycle <> 'daily' then raise exception 'settlement not allowed'; end if;
  -- ★20 0175 v2（CN-R ⑳）: 上限の表（[{hours_min, cap}]・hours_min 昇順）があり p_worked_hours が渡されたら、hours_min ≤ 勤務時間 の最大段の cap を超える gross は 'over cap'。表が空／hours null＝上限なし（従来）
  if p_kind = 'settlement' then
    select (t->>'cap')::int into v_cap
      from public.stores s, jsonb_array_elements(coalesce(s.settings_json->'daily_pay_cap_tiers', '[]'::jsonb)) t
     where s.id = v_cast.store_id and p_worked_hours is not null and (t->>'hours_min')::numeric <= p_worked_hours
     order by (t->>'hours_min')::numeric desc limit 1;
    if v_cap is not null and p_gross > v_cap then raise exception 'over cap'; end if;
  end if;
  -- 冪等（org／ロール照合の後）: 同キー再送は既存行を返す（別 cast のキー再利用は拒否）
  select * into v_row from public.daily_pays where idem_key = p_idem_key;
  if v_row.id is not null then
    if v_row.cast_id <> p_cast_id then raise exception 'bad idem key'; end if;
    return jsonb_build_object('id', v_row.id, 'cast_id', v_row.cast_id, 'biz_date', v_row.biz_date, 'gross', v_row.gross,
      'withholding', v_row.withholding, 'withholding_category', v_row.withholding_category, 'net', v_row.net, 'warn', null, 'replay', true, 'kind', v_row.kind,   -- ★1 0172
      'settle_period', coalesce(v_row.settle_period, to_char(v_row.biz_date, 'YYYY-MM')),                                           -- ★1 0158
      'carried_to', case when v_row.settle_period is not null and v_row.settle_period <> to_char(v_row.biz_date, 'YYYY-MM') then v_row.settle_period end);   -- ★1 0158
  end if;
  -- ★0250（Agoora の決め 6・#130・相談役 11/28 11:50）: 店の設定「途中払い」が「なし」（settings_json.mid_pay = 'none'）の店は、前払（仮払・kind 'advance'）の新しい発行を断る。
  --   鍵が無い店（一度も保存していない既定）と 'advance' の店は今までどおり（null = 'none' は真にならない）。日次精算（kind 'settlement'）はこの設定を見ない（0188 の柵＝精算方式 daily の店だけ のまま）。
  --   置き場所＝権限・店の照合と冪等リプレイの後：発行済みの行の再送は、後から「なし」に変えても今の行を返す（発行済みの行は変えない）。止めるのは新しく行を作る道だけ＝断ったときは行も監査も書かない。
  select s.settings_json->>'mid_pay' into v_mid from public.stores s where s.id = v_cast.store_id;   -- ★0250
  if p_kind = 'advance' and v_mid = 'none' then raise exception 'advance not allowed'; end if;         -- ★0250
  -- ★0239c（裁定511-8a・#70・決め c＝相談役の推し）: 営業日の月の給与が確定済み（finalized）か支払済み（paid）なら、控除する期（settle_period）を次の「確定していない月」へ
  --   （断らない・確定済みが続けば飛ばす）。送り・前借りと同じ 1 か所の決め（payroll_carry_period_of）。営業日の月が確定していなければ null＝今までどおり営業日の月。
  --   旧（0158・裁定312）: paid のときだけ翌月へ・翌月も paid なら 'paid period'・finalized は素通り＝確定した月に残り、どの月の給与からも引かれなかった（#70 と同じ根）。
  --   源泉（withholding_calc の日付＝biz_date）・日払いの月（営業日の月＝源泉の納付の月）は変えない。
  v_carry := public.payroll_carry_period_of(v_cast.store_id, to_char(p_biz_date, 'YYYY-MM'));
  v_settle := coalesce(v_carry, to_char(p_biz_date, 'YYYY-MM'));
  -- 源泉区分＝cast_tax_profiles.mode（無ければ '委託'）。委託＝月次 run と同式（lib/nox/pay.ts withholdingOf）を日数 1 で写経＝
  --   floor(max(0, gross − 5,000 × 1) × 1021 ÷ 10000)・整数（★0184 裁定431 ②・旧＝double precision の小数式）・1 円未満切捨て（309 追補2 (c)）。雇用＝0（T10 回答まで）＋warn
  -- ★0188（裁定434・裁定433）: 区分＝cast_tax_profiles.withholding_kind（null＝既定＝委託 hostess／雇用 manual）。税額＝withholding_calc（税率表の支払日＝biz_date の行・日数 1・直書きなし）
  select coalesce(t.mode, '委託'), coalesce(t.withholding_kind, case when t.mode = '雇用' then 'manual' else 'hostess' end)
    into v_mode, v_kind from (select 1) x left join public.cast_tax_profiles t on t.cast_id = p_cast_id;
  if p_kind = 'advance' then
    v_wh := 0; v_warn := null;   -- ★1 0172（裁定349）: 前払・仮払＝控除なし（期の精算で控除）
  elsif v_kind = 'manual' then
    v_wh := 0; v_warn := case when v_mode = '雇用' then 'T10 pending' else 'manual' end;   -- 給与＝NOX は税額を計算しない（従来の雇用と同じ warn）
  elsif v_kind = 'none' then
    v_wh := 0; v_warn := null;   -- 対象外
  else
    v_wh := public.withholding_calc(v_kind, p_gross, 1, p_biz_date); v_warn := null;   -- hostess＝floor((gross − 5,000×1)×1021÷10000)（従来と同値）・other_204＝1 回の支払金額の段階
  end if;
  select id into v_actor from public.users where auth_user_id = auth.uid() and is_active;
  insert into public.daily_pays (org_id, store_id, cast_id, biz_date, gross, withholding, withholding_category, net, paid_by, idem_key, settle_period, kind)   -- ★1 0158: +settle_period・★1 0172: +kind
  values (v_cast.org_id, v_cast.store_id, p_cast_id, p_biz_date, p_gross, v_wh, v_mode, p_gross - v_wh, v_actor, p_idem_key, v_settle, p_kind)   -- ★1 0172
  returning * into v_row;
  perform public.audit_log_write('daily_pay_issue', 'daily_pays:' || v_row.id::text, null,
    jsonb_build_object('cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross, 'withholding', v_wh,
                       'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn,
                       'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind, 'settlement_cycle', v_cycle), v_cast.store_id);   -- ★1 0158・★1 0172: +kind・★0188: +区分・精算方式
  return jsonb_build_object('id', v_row.id, 'cast_id', p_cast_id, 'biz_date', p_biz_date, 'gross', p_gross,
    'withholding', v_wh, 'withholding_category', v_mode, 'net', p_gross - v_wh, 'warn', v_warn, 'replay', false,
    'settle_period', v_settle, 'carried_to', v_carry, 'kind', p_kind, 'withholding_kind', v_kind);   -- ★1 0158・★1 0172: +kind・★0188: +区分
end $function$
;
revoke all on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) from public, anon;
grant execute on function public.daily_pay_issue(uuid, date, integer, uuid, text, numeric) to authenticated, service_role;
commit;
