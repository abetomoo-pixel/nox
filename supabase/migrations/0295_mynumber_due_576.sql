-- 0295_mynumber_due_576（番号＝小さい物の 0295〜0299 の 2 番目・前の下書き＝S/b_mynumber の kari と本体は同じ・数だけ 12/8 に取り直した）＝元の見出し：仮番号_mynumber_due_576（裁定576＝Agoora 2026-12-07 の決め「マイナンバーは年数の設定を使わない・支払調書を出し終えたら『消してよい目安』として出す・候補の日＝最後に報酬を払った年の翌年 2/1（仮の線）」・起草だけ＝当てない・合図は相談役）
--   ★載せ直し（12/8 夜・載せ直しの担当）：番号を 0296 → 0295 に取り直した（0294＝280 の後）。数の前提は 567・141・162（E-3・F・T の後）に取り直した（下の「12/8 17:57・E-1 の後」の字は元の版の物）。関数の本文は 1 字も変えていない（検証の md5 は元の版と同じ）。
--   番号：仮（束 H＝0276・束 E＝0277〜 の後。裁定580 の作る順では「小さい物」＝最後。当てる順の時に番号を決め、ファイル名と注の「仮」を差し替える）。
--   決め：docs/NOX_裁定台帳.md の裁定575-3・裁定576（中身は docs/tmp/tax_1202/PLAN.md 4-2 の案 1）。ポリシーの字は裁定585（別の patch＝docs/tmp/plan_1203/S/b_mynumber/policy.patch・本番に出すのはこの mig と同じ時）。
--   翻訳元（今の定義＝本番の今と同じ本文を md5 で確かめた・2026-12-07 18:15 の読み docs/tmp/plan_1203/S/b_mynumber/read_live_b.out.txt）：
--     cast_mynumber_discard_candidates(uuid)＝0201f_mynumber_key.sql:176   md5(prosrc の CR 抜き) 760820bce88e491483aaec930b0885d1
--   中身：
--     1) cast_mynumber_discard_candidates を同じ署名・同じ戻りの列で作り直す（CREATE OR REPLACE・drop しない＝ACL はそのまま）：
--        候補の日（due_on）＝最後に報酬の支払いがあった年（無ければ番号を登録した年）の翌年 2 月 1 日（今は翌年 1/1 ＋ 店の年数 N）。
--        店の設定 mynumber_retention_years は読まない（鍵は消さない＝set_store_profile の白名単も 1〜20 の検査もそのまま）。戻りの列 retention_years は null を返す（列は残す＝戻りの形を変えない）。
--        候補に出る人（退店した人・在籍中の人に印）・最後の年の数え方（確定／支払済みの run の period の年で gross > 0）・owner だけ・org の条件は 0201f のまま。
--   数：関数 567 → 567・表 141・ポリシー 162 のまま（12/8 17:57 の本番＝E-1 の後）（作り直し 1 本）。書込の RPC は無い＝監査の行は書かない（読むだけ）。
--   二重防御：auth_org_id が null は 'forbidden'・owner 以外は 'forbidden'（0201f のまま）。revoke は public と anon・grant は authenticated と service_role（0201f と同じ ACL を書き直すだけ）。
--   本番の今：番号が登録されている人 0・年数の鍵を持つ店 0（12/07 18:15）＝当てても今候補に出る人・消える人はいない。
--   画面（client）は docs/tmp/plan_1203/S/b_mynumber/client.patch（字 3 か所・店舗設定の年数の欄を外す）・当てた後の検査の張り替えは verify_after.patch（compliance の cp(4-0)・cp(4-1)）。
--   当てた後の読み：select md5(replace(prosrc, chr(13), '')) from pg_proc where oid = to_regprocedure('public.cast_mynumber_discard_candidates(uuid)');
--   検証：docs/tmp/plan_1203/SM/v1_1208/money6/m259/mig/0295_mynumber_due_576_verify.sql（先頭は貼り先証明・各行の ok が全部 true）。
--   事前確認：docs/tmp/plan_1203/SM/v1_1208/money6/m259/mig/0295_mynumber_due_576_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。

begin;
set local lock_timeout = '10s';
set local statement_timeout = '60s';

-- ══ 0) 本文が 0201f のままである事を本文の中でも確かめる（事前確認の二重）══
do $chk$
begin
  if (select md5(replace(prosrc, chr(13), '')) from pg_proc where oid = to_regprocedure('public.cast_mynumber_discard_candidates(uuid)'))
     is distinct from '760820bce88e491483aaec930b0885d1' then
    raise exception 'mynumber_due_576: cast_mynumber_discard_candidates が 0201f の本文でない（または無い）';
  end if;
end
$chk$;

-- ══ 1) 候補の関数（同じ署名・同じ戻り）══════════════════════════
CREATE OR REPLACE FUNCTION public.cast_mynumber_discard_candidates(p_store_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(cast_id uuid, store_id uuid, name text, left_on date, in_service boolean, last_tax_year integer, registered_on date, retention_years integer, due_on date)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if public.auth_org_id() is null then raise exception 'forbidden'; end if;
  if public.auth_role() <> 'owner' then raise exception 'forbidden'; end if;
  -- ★仮番号_mynumber_due_576（裁定576）: 候補＝退店した人、または在籍中で支払いが途絶えた人のうち、
  --   最後に支払調書の対象になった年（無ければ番号を登録した日の年）の翌年 2/1 ≦ 今日（JST）＝支払調書の提出期限（翌年 1/31）の次の日（仮の線）。
  --   店の設定 mynumber_retention_years は読まない（年数の設定は使わない）。戻りの retention_years は null（列は残す）
  --   支払調書の対象になった年＝確定（finalized／paid）した給与の run の period の年で、その人の明細の支払金額（breakdown_json.pay.gross）が 0 より大きい年
  --   （tax-report-csv と同じ年分の数え方＝payroll_runs.period の年・lib/nox/payroll/tax-report.ts）。年 50 万円と委託の絞りは掛けない（候補が遅く出る側＝早く消しすぎない）
  --   在籍中＝退店日が無く有効な人（印を付けて出す・廃棄するかはオーナーが判断・自動では消さない）。年も登録日も無い人は出さない
  return query
    with base as (
      select c.id cid, c.store_id sid, c.name nm, c.left_on lo,
             (c.left_on is null and c.is_active) ins,
             (select max(left(pr.period, 4)::int)
                from public.payslips ps
                join public.payroll_runs pr on pr.id = ps.run_id
               where ps.cast_id = c.id
                 and ps.org_id = c.org_id
                 and pr.status in ('finalized','paid')
                 and (case when jsonb_typeof(ps.breakdown_json->'pay'->'gross') = 'number' then (ps.breakdown_json->'pay'->>'gross')::numeric else 0 end) > 0) lty,
             cs.mynumber_registered_on reg
        from public.casts c
        join public.cast_sensitive cs on cs.cast_id = c.id
       where c.org_id = public.auth_org_id()
         and (p_store_id is null or c.store_id = p_store_id)
         and cs.mynumber_enc is not null
    ), d as (
      select b.cid, b.sid, b.nm, b.lo, b.ins, b.lty, b.reg,
             make_date(coalesce(b.lty, extract(year from b.reg)::int) + 1, 2, 1) due
        from base b
    )
    select d.cid, d.sid, d.nm, d.lo, d.ins, d.lty, d.reg, null::int, d.due
      from d
     where d.due is not null
       and d.due <= (now() at time zone 'Asia/Tokyo')::date
     order by d.due, d.nm;
end $function$;
revoke all on function public.cast_mynumber_discard_candidates(uuid) from public, anon;
grant execute on function public.cast_mynumber_discard_candidates(uuid) to authenticated, service_role;

commit;
