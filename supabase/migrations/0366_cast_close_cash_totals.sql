-- 0366_cast_close_cash_totals_draft（キャストが締める時の現金支出の合計・12/25・開発の CC・番号は仮・当てない＝合図は相談役・試走もしない）
--   翻訳元：なし（NOX 固有）。呼べる人の確かめは register_cast_roster（0201n）と daily_report_close のキャストの枝（0201e・0223）と同じ式。
--   訳：日報の締めの欄は 4 つの表（日払い・前借り・現金の給与・送り）を画面が読んで足す。キャストは自分の行しか読めない（RLS）ので、ほかの人の分が抜け、日報に誤った「不足」が残る。
--   足す所：関数 1 本だけ。返すのは 2 つの数だけ＝誰に幾ら・何の内訳・件数は返さない。
--     cash_payout   ＝今日の現金支出の合計（日払い＋前借り＋現金の給与＋送り立替）。締めた後の日報の cash_payout のうち「その他」を除いた分
--     okuri_expense ＝今日の送迎費（店負担）の合計。締めの欄の諸経費に自動で入る分
--   足し方は画面（report-board.tsx の締めの欄の読み）と同じ：
--     送り＝取り消し以外で mode が actual（空も actual）→ cash_payout・store → okuri_expense・flat はどちらにも入れない。送りの方式が none の店は両方 0
--     前借り＝取り消し以外／給与＝払い方が cash だけ
--     日払い＝取り消し以外の net。月 2 回払いの店（pay_split='twice'）だけ、払い方が cash か空の行だけ
--   変えない所：表・RLS・grant・daily_report_close・ほかの関数・行。読むだけの関数なので監査は書かない（register_cast_roster と同じ）。
--   数：関数 +1（今日の本番 590 → 591。0363 などと重なる時は当てる日の数で読み替える）・表 146・ポリシー 164 のまま。
-- 検証クエリ（読むだけ）：S2/検証_0366_cast_close_cash_totals_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0366_cast_close_cash_totals_draft_役.sql
begin;
set local lock_timeout = '10s';

do $pre$ begin
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'cast_close_cash_totals') then raise exception '0366: 同じ名の関数がもう在る'; end if;
  if (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'auth_cast_close_ok') is distinct from '81ae359dad9b4cd2d29c30d609f96004' then raise exception '0366: auth_cast_close_ok の中身が 12/25 に読んだ物と違う'; end if;
end $pre$;

create function public.cast_close_cash_totals(p_store_id uuid, p_biz_date date)
returns table (cash_payout bigint, okuri_expense bigint)
language plpgsql stable security definer set search_path = public
as $function$
declare v_settings jsonb; v_okuri boolean; v_twice boolean;
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if p_store_id is null or p_biz_date is null then raise exception 'bad args'; end if;
  if public.auth_role() is distinct from 'cast' then raise exception 'forbidden'; end if;                       -- 経営者・店長・スタッフ・店の端末は今までどおり表を読む
  if p_store_id is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;               -- 自分の店
  if not coalesce(public.auth_cast_close_ok(p_store_id), false) then raise exception 'forbidden'; end if;       -- 締めの許可・レジの段階 2 以上・出勤中
  if p_biz_date is distinct from public.biz_date_of(p_store_id, now()) then raise exception 'biz date passed'; end if;  -- 今日の営業日（daily_report_close と同じ）

  select s.settings_json into v_settings from public.stores s where s.id = p_store_id and s.org_id = public.auth_org_id();
  if not found then raise exception 'forbidden'; end if;
  v_okuri := coalesce(v_settings->>'okuri_mode', 'flat') <> 'none';
  v_twice := coalesce(v_settings->>'pay_split', 'once') = 'twice';

  return query
  with t as (
    select coalesce(sum(x.amount) filter (where coalesce(x.mode, 'actual') = 'actual'), 0)::bigint a,
           coalesce(sum(x.amount) filter (where x.mode = 'store'), 0)::bigint s
      from public.transport x
     where v_okuri and x.org_id = public.auth_org_id() and x.store_id = p_store_id and x.biz_date = p_biz_date and x.status <> 'cancelled'
  )
  select t.a
       + (select coalesce(sum(a.amount), 0)::bigint from public.advances a
           where a.org_id = public.auth_org_id() and a.store_id = p_store_id and a.advanced_on = p_biz_date and a.status <> 'cancelled')
       + (select coalesce(sum(d.net), 0)::bigint from public.daily_pays d
           where d.org_id = public.auth_org_id() and d.store_id = p_store_id and d.biz_date = p_biz_date and d.cancelled_at is null
             and (not v_twice or d.method is null or d.method = 'cash'))
       + (select coalesce(sum(r.paid_amount), 0)::bigint from public.payment_records r
           where r.org_id = public.auth_org_id() and r.store_id = p_store_id and r.paid_at = p_biz_date and r.method = 'cash'),
         t.s
    from t;
end
$function$;
revoke execute on function public.cast_close_cash_totals(uuid, date) from public, anon;
grant execute on function public.cast_close_cash_totals(uuid, date) to authenticated;

do $post$ declare r record; begin
  select prosecdef, provolatile, proconfig, has_function_privilege('anon', oid, 'execute') an, has_function_privilege('authenticated', oid, 'execute') au into r
    from pg_proc where oid = 'public.cast_close_cash_totals(uuid, date)'::regprocedure;
  if not r.prosecdef or r.provolatile <> 's' or r.an or not r.au or not ('search_path=public' = any(r.proconfig)) then raise exception '0366: 当てた後の形が違う'; end if;
end $post$;

commit;
