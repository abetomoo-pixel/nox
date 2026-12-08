-- cron_shift_periods_close_stop.sql — R3-a（シフトの流れの作り替え＝裁定589・590 の後片づけの 1 段目・相談役 12/8 の D3＝A・D4＝A）
--   中身：期間の自動締めの pg_cron job（jobid 12・nox-shift-periods-close・毎日 JST 06:20）を止めるだけ。
--   番号なし（docs/demo の形）。DB の表・関数・ポリシーの数は変わらない（539／134／152 のまま）。
--   ★下書き（12/8・開発の CC）。当てるのは相談役の合図の後（12/9 の朝の読み＝新しい payload での入れ直しが 7 店とも通った事を相談役が受け取った後）。
--   当て方：本番 ref hiqbfagmkrdpmlqhkmsu を目視で確かめてから、このファイルを 1 回だけ流す（単一トランザクション）。
--   前提（12/8 12:41 の読み・docs/tmp/plan_1203/R3/read_live_r3_1208.out.txt）：jobid 12＝nox-shift-periods-close・'20 21 * * *'・active。
--   戻し方（要る時だけ）：docs/demo/cron_shift_periods_close.sql の schedule の文をもう一度流す。
--   ★止めた後に流す確かめの文は、このファイルの下の「止めた後の確かめ」（読むだけ）。

begin;

select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明（14 の見込み）

do $stop$
declare
  v_n12 int; v_other_before text; v_other_after text; v_n_before int; v_n_after int;
begin
  -- 前提：止める job がちょうど 1 本・名前と時刻が前の読みと同じ
  select count(*) into v_n12 from cron.job where jobid = 12 and jobname = 'nox-shift-periods-close' and schedule = '20 21 * * *';
  if v_n12 <> 1 then
    raise exception 'R3-a: jobid 12（nox-shift-periods-close・20 21 * * *）が 1 本でない（% 本）＝止めない', v_n12;
  end if;
  -- ほかの job の控え（jobid・名前・時刻・本文・有効）
  select count(*), md5(coalesce(string_agg(jobid::text || '|' || coalesce(jobname, '') || '|' || schedule || '|' || command || '|' || active::text, E'\n' order by jobid), ''))
    into v_n_before, v_other_before from cron.job where jobid <> 12;

  perform cron.unschedule(12::bigint);

  if exists (select 1 from cron.job where jobid = 12 or jobname = 'nox-shift-periods-close') then
    raise exception 'R3-a: 止めた後も jobid 12 か nox-shift-periods-close が残っている';
  end if;
  select count(*), md5(coalesce(string_agg(jobid::text || '|' || coalesce(jobname, '') || '|' || schedule || '|' || command || '|' || active::text, E'\n' order by jobid), ''))
    into v_n_after, v_other_after from cron.job;
  if v_n_after <> v_n_before or v_other_after <> v_other_before then
    raise exception 'R3-a: ほかの job が変わった（前 % 本 %・後 % 本 %）', v_n_before, v_other_before, v_n_after, v_other_after;
  end if;
  raise notice 'R3-a: jobid 12 を止めた・ほかの job % 本は同じ（md5 %）', v_n_after, v_other_after;
end
$stop$;

commit;

-- ── 止めた後の確かめ（読むだけ・別に流す）──
-- select 'nox-project-proof', count(*) from public.orgs;
-- select count(*) = 0 as "jobid 12 が無い" from cron.job where jobid = 12 or jobname = 'nox-shift-periods-close';
-- select jobid, jobname, schedule, active from cron.job order by jobid;   -- 止める前の一覧から jobid 12 の 1 行だけが無い事を目で照らす（nox-shift-auto-confirm＝jobid 11 は '*/15 * * * *'・active のまま）
-- select (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) f, (select count(*) from pg_tables where schemaname = 'public') t, (select count(*) from pg_policy) pol;   -- 539・134・152 のまま
