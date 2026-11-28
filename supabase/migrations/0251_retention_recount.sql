-- 0251_retention_recount（仮の番号・Agoora の決め 10・#313・相談役 11/28 11:50・起草だけ・当てない）
--   決め：保持年数を変えたら、今の年数で数え直す。候補を出す関数の側で「最終来店＋今の年数」で数える形（行は書き換えない）。
--   当たり：customers.retention_until（保持期限）を書くのは会計の締め check_close だけ＝そのときの店の保持年数で (now() + 年数)::date を入れる。
--     店の保持年数（stores.settings_json.customer_retention_years・1〜10・既定 5）を後から変えても、set_store_profile は行を引き直さない。
--     候補の関数（0230 の後）は、行の保持期限に値がある人（会計した人）はその値をそのまま使う＝年数を変えても候補が変わらない。会計していない人だけ今の年数で数える。
--   中身（作り直し 1 本・同じ署名・同じ戻りの列・STABLE・CREATE OR REPLACE・ACL は今と同じ文で言い直す）：
--     ★1 customer_anonymize_candidates：全員の期限を「最終来店（customers.last_visit_at・無ければ登録 created_at）の JST の日付 ＋ 今の店の保持年数」で数える。
--         行の保持期限（customers.retention_until）は読まない。式は 0230 が会計していない人に使っている式と 1 字も同じ＝会計した人・していない人が同じ式にそろう。
--         戻りの retention_until の列にその期限を返す（画面の「保持期限」が今の年数の期限になる）。
--   行は書かない：customers.retention_until は 1 行も書き換えない（check_close は今までどおり書き続ける＝この関数が読まなくなるだけ）。年数を元に戻せば候補も元に戻る。
--   匿名化を実行する側（customer_anonymize・0229 の後も）は期限を見ない（オーナーが 1 人ずつ・理由つきで実行＝候補の一覧は入口）＝候補と実行の対象の式がずれる所は無い。
--   同じ年数のままでも変わる所（1 日）：check_close は (now() + 年数)::date を接続の時間帯（Supabase の既定は UTC）で入れている。新しい式は JST の日付。
--     JST 0:00〜8:59 に締めた会計は、行の保持期限より 1 日おそい日になる（早くなることは無い）。0205（暦の JST）と 0230 の式に合わせた。
--   変えないもの：表・列・索引・ポリシー・ほかの関数（関数・表・ポリシーの数は変わらない）。check_close・customer_register・customer_anonymize・set_store_profile は触らない。
--   翻訳元（底本）：supabase/migrations/0230_retention_candidates.sql の 21〜46 行（md5(prosrc)・CR を除いて 4c5a3f8348c4da802cdb2ea3cc4ace58）。
--     12 本（0231・0246・0228・0229・0243（e）・0221・0247・0248・0249・0237・0238・0239c）はこの関数を作り直さない。
--     底本との差分：docs/tmp/bundle_1128/migs/0251/diff_base.md（足す 4 行・消す 1 行・変える 1 行）。
--   事前確認：docs/tmp/bundle_1128/migs/0251/0251_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。
--   検証クエリ（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs）：docs/tmp/bundle_1128/migs/0251/0251_verify.sql。
--   順番：12 本と 0250 の後（0250 とは関数が重ならない＝どちらが先でもよい）。画面の直しは無い（候補の一覧の説明の文は 0230 の便でもう「最終来店（来店が無ければ登録）から店設定の保持年数を過ぎた顧客」）。
begin;
set local lock_timeout = '10s';

-- ★柵: 作り直す前の本文が 0230 の後の本文（CR を除いた md5）でなければ止める（2 回当てない・ほかの直しを消さない）。
do $guard$ begin
  if coalesce((select md5(replace(p.prosrc, E'\r', '')) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'customer_anonymize_candidates'), '') <> '4c5a3f8348c4da802cdb2ea3cc4ace58' then
    raise exception '0251: customer_anonymize_candidates is not the 0230 body (run 0251_precheck.sql)';
  end if;
end $guard$;

-- ═══ ★1 customer_anonymize_candidates（作り直し・同じ署名・同じ戻りの列） ═══
CREATE OR REPLACE FUNCTION public.customer_anonymize_candidates(p_store_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(customer_id uuid, store_id uuid, name text, last_visit_at timestamp with time zone, retention_until date, is_active boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;
  -- ★0230（#206）: retention_until が null（会計していない人）は「最終来店（無ければ登録）＋ 店の保持年数（既定 5）」を期限として数える＝check_close と同じ年数の読み方
  -- ★0251（Agoora の決め 10・#313・相談役 11/28 11:50）: 会計したお客様も「最終来店 ＋ 今の保持年数」で数える（行の保持期限の列は読まない・書き換えない）。
  --   旧：会計した人は、会計のときの年数で書いた行の保持期限をそのまま使う＝後から店の保持年数を変えても期限が動かなかった。
  --   新：全員を同じ 1 つの式（★0230 が会計していない人に使っている式）で数える＝年数を短くすれば早く・長くすれば遅く、今の年数のとおりに候補へ出る。
  --   最終来店＝customers.last_visit_at（会計の締め check_close が now() を入れる列・来店が無ければ登録の created_at）。日付は JST。戻りの保持期限の列にもこの期限を返す。
  return query
    select x.id, x.store_id, x.name, x.last_visit_at, x.ru, x.is_active
      from (
        select cu.id, cu.store_id, cu.name, cu.last_visit_at, cu.is_active,
                        ((coalesce(cu.last_visit_at, cu.created_at) at time zone 'Asia/Tokyo')
                          + make_interval(years => coalesce(nullif(s.settings_json->>'customer_retention_years', '')::int, 5)))::date ru   -- ★0251: 外側の coalesce（行の保持期限を先に読む）を外した・式は 0230 のまま
          from public.customers cu
          join public.stores s on s.id = cu.store_id
         where cu.org_id = public.auth_org_id()
           and (p_store_id is null or cu.store_id = p_store_id)
           and cu.anonymized_at is null
      ) x
     where x.ru <= (now() at time zone 'Asia/Tokyo')::date
     order by x.ru, x.name;
end $function$;

-- ═══ ACL（今と同じ・言い直し） ═══
revoke execute on function public.customer_anonymize_candidates(uuid) from public, anon;
grant execute on function public.customer_anonymize_candidates(uuid) to authenticated;

commit;
