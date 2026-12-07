-- 0276_publish_remind_577（裁定577 B＝Agoora 2026-12-07 15:28 の決め「公開していなくても、明日と今日の確定シフトは本人に見える」・束 H＝公開の押し忘れの 1 段目・起草だけ＝当てない）
--   番号：0276（相談役 12/7「束 H を 0276 にする・束 E は 0277 から 1 つずつ送る」）。決め：docs/NOX_裁定台帳.md の裁定577（B）。
--   翻訳元（今の定義＝本番の今と同じ本文を md5 で確かめた・12/07 17:42 の読み docs/tmp/plan_1203/H/read_live_h.out.txt）：
--     shift_day_visible_to_cast(uuid, date)＝0275_shift_publish_569.sql:229   md5(prosrc の CR 抜き) 7a816bdd23dad4cb02beff0ef05af5a5
--     ポリシー shifts_select（public.shifts）＝0275:253（この関数を使うポリシーはこの 1 本だけ）
--   中身：
--     1) shift_day_visible_to_cast を 3 引数（p_store_id, p_date, p_status）に作り直す：
--        一度も公開していない期間の日は、今日（店の営業日＝biz_date_of）より前の日に加えて、確定（confirmed）の行だけ今日と明日も見せる。
--        店の仮（planned）は今のまま今日以後を見せない。確認待ち（proposed）は今のまま shifts_select が先に通す（この関数に来ない）。期間の無い日・一度公開した期間は今のまま見せる。
--     2) ポリシー shifts_select を作り直す（関数の呼び方を 3 引数に・ほかの条件は 0275 と 1 字も変えない）。
--     3) 2 引数の版を消す（使う所がポリシーの 1 本だけ＝2 の後に消せる）。
--   数：関数 539 → 539（3 引数を作り 2 引数を消す）・表 134・ポリシー 152 のまま（作り直し）。書込の RPC は無い＝監査の行は書かない（判定だけ）。
--   二重防御：RLS の中の判定＝auth_org_id が null は false（raise しない＝fail-closed・0275 と同じ）。revoke は public と anon・grant は authenticated と service_role（0275 と同じ ACL）。
--   画面（client）は docs/tmp/plan_1203/H/client.patch（lib/nox/shift/period-stage.ts の isUnpublishedDay に同じ式＝status 'confirmed' は今日と明日を見せる）。
--   当てた後の読み：select oid::regprocedure, md5(replace(prosrc, chr(13), '')) from pg_proc where pronamespace = 'public'::regnamespace and proname = 'shift_day_visible_to_cast';
--   検証：docs/tmp/plan_1203/H/0276_verify.sql（先頭は貼り先証明・各行の ok が全部 true）。事前確認：docs/tmp/plan_1203/H/0276_precheck.sql（返りが貼り先証明の 1 行だけなら貼ってよい）。

begin;
set local lock_timeout = '10s';

-- ══ 1) 見せる判定（3 引数・RLS から呼ぶ）══════════════════════════
CREATE OR REPLACE FUNCTION public.shift_day_visible_to_cast(p_store_id uuid, p_date date, p_status text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
-- ★0276（裁定577 B）: キャスト本人にその日の行を見せるか（確認待ち proposed は呼び出し側＝shifts_select が先に通す）。
--   その日を含む自 org・その店の期間が一度も公開していない（first_published_at null）なら、今日（店の営業日＝biz_date_of・締め時刻 biz_cutoff_hm）より前の日は見せる・
--   確定（confirmed）は今日と明日も見せる（公開の押し忘れでも出勤の前日と当日は本人に届く）・店の仮（planned）は今日以後を見せない。
--   期間の無い日・一度公開した期間は見せる。auth_org_id が null は false（RLS の中なので raise しない＝fail-closed）。org の条件を自ら含める（規約 8）。
  select case
    when public.auth_org_id() is null then false
    when not exists (select 1 from public.shift_periods p
                      where p.org_id = public.auth_org_id()
                        and p.store_id = p_store_id
                        and p_date between p.start_date and p.end_date
                        and p.first_published_at is null) then true
    when p_date < public.biz_date_of(p_store_id, now()) then true
    when p_status = 'confirmed' and p_date <= public.biz_date_of(p_store_id, now()) + 1 then true
    else false
  end
$function$;
revoke all on function public.shift_day_visible_to_cast(uuid, date, text) from public, anon;
grant execute on function public.shift_day_visible_to_cast(uuid, date, text) to authenticated, service_role;   -- RLS（authenticated の問い合わせ）から呼ぶ＝authenticated に要る（0275 と同じ）

-- ══ 2) ポリシー shifts_select の作り直し（関数の呼び方だけ 3 引数に）══════
drop policy if exists shifts_select on public.shifts;
create policy shifts_select on public.shifts
  for select to authenticated
  using (
    org_id = public.auth_org_id()
    and (public.auth_role() = 'owner' or store_id = public.auth_store_id())
    and (public.auth_role() <> 'cast'
         or (cast_id = public.auth_cast_id()
             and (status = 'proposed' or public.shift_day_visible_to_cast(store_id, date, status))))   -- ★0276（裁定577 B）: 一度も公開していない期間でも、確定は今日と明日を本人に見せる
  );

-- ══ 3) 2 引数の版を消す（使うのはポリシーの 1 本だけだった＝2 で 3 引数に替えた）══════
drop function public.shift_day_visible_to_cast(uuid, date);

-- ══ 4) 止め：数と形（違えば raise＝取引ごと戻る）══════════════════
do $chk$
declare n_fn int; n_tbl int; n_pol int; n2 int; q text;
begin
  select count(*) into n_fn from pg_proc where pronamespace = 'public'::regnamespace;
  select count(*) into n_tbl from pg_tables where schemaname = 'public';
  select count(*) into n_pol from pg_policy;
  select count(*) into n2 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'shift_day_visible_to_cast';
  select qual into q from pg_policies where schemaname = 'public' and tablename = 'shifts' and policyname = 'shifts_select';
  if n_fn <> 539 or n_tbl <> 134 or n_pol <> 152 then raise exception '0276: 数が違う fn % tbl % pol %', n_fn, n_tbl, n_pol; end if;
  if n2 <> 1 then raise exception '0276: shift_day_visible_to_cast が % 本（1 本でない）', n2; end if;
  if q is null or position('shift_day_visible_to_cast(store_id, date, status)' in q) = 0 then raise exception '0276: shifts_select が 3 引数の呼び方でない'; end if;
end
$chk$;

commit;
