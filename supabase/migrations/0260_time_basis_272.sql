-- time_basis_272（起票272＝勤務時間の計算基準を「次の期から」で 2 回目に予約すると、もう切り替わっていた未確定の月が前の基準に戻る・相談役 2026-11-29 12:10「決めなしで起草してよい 3 件」・起草まで＝当てない・番号は未定＝開発の CC が付ける）
--   決め：裁定324-2「切替は次の給与期の初日から」（台帳 docs/NOX_裁定台帳.md の裁定324・追補2-1・追補3-3）。2 回目の予約の扱いの決めは無い＝324-2 の意図どおりに直す。
--   翻訳元：本番の今の set_store_pay_time_basis（写し docs/tmp/live_1129/fn/set_store_pay_time_basis.sql＝11/29 00:13・md5(prosrc の CR 抜き) 7b8e7fb10069b846f81868bd90a26e70・収蔵の定義は 0159）。
--   中身：'next'（次の期から）の枝で、今ある予約の切替日が今回の切替日より前（＝もう切り替わった予約）なら、上書きする前に {from, value} を settings_json.pay_time_basis_hist（配列・古い順）へ残す。
--         読む側（lib/nox/payroll/time-basis.ts の patch）が、期の初日以前で一番新しい切替（履歴と予約）を引く。今の値 pay_time_basis は書き換えない（追補2-1 の「昇格は pay.ts の比較で吸収」のまま＝昇格で今の値を書き換えない）。
--         監査の前と後に履歴の鍵を足す。'now' の枝・役の柵（owner／manager 自店）・課金の錠・値の検査・署名・返り・SECURITY DEFINER・search_path は 1 字も変えない。ACL は今と同じ文で言い直す。
--   表・列・ポリシーは足さない（settings_json の鍵 1 つ）。関数・表・ポリシーの数は変わらない（create or replace・同じ署名）。store_copy_settings は変えない（履歴は 2 店目に写さない）。
--   前提の数は事前確認と検証に書く（当てる順で前に別の mig が入れば、その 2 つの数だけ取り直す＝この本体は変わらない）。
--   当てた後の本文の md5(prosrc の CR 抜き)＝c93d84d3d202112f051570b719708ab3。
--   検証クエリ：time_basis_272_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：time_basis_272_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '10s';

CREATE OR REPLACE FUNCTION public.set_store_pay_time_basis(p_store_id uuid, p_value text, p_apply text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org   uuid := public.auth_org_id();
  v_store record;
  v_prev  jsonb;
  v_next  jsonb;
  v_from  date;
begin
  if v_org is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;
  if p_value is null or p_value not in ('punch','shift') then raise exception 'bad pay_time_basis'; end if;   -- ★3 slide_apply 型（'bad slide_apply'）
  if p_apply is null or p_apply not in ('next','now') then raise exception 'bad apply'; end if;
  select id, org_id, settings_json into v_store from public.stores where id = p_store_id;
  if v_store.org_id is null or v_store.org_id <> v_org then raise exception 'forbidden'; end if;
  if not (public.auth_role() = 'owner'
          or (public.auth_role() = 'manager' and p_store_id = public.auth_store_id())) then
    raise exception 'forbidden';   -- ★3 324-5: owner／manager 自店（okuri_mode の owner 限定より広い）
  end if;

  v_prev := jsonb_build_object(
    'pay_time_basis',           coalesce(nullif(trim(v_store.settings_json->>'pay_time_basis'), ''), 'punch'),
    'pay_time_basis_next',      v_store.settings_json->>'pay_time_basis_next',
    'pay_time_basis_next_from', v_store.settings_json->>'pay_time_basis_next_from',
    'pay_time_basis_hist',      v_store.settings_json->'pay_time_basis_hist');   -- ★起票272: 切替の履歴（無い店は null）

  if p_apply = 'now' then
    -- ★3 'now'＝給与 run が 1 行も無い店だけ（ウィザード STEP 3）。1 行以上あれば次期からの切替（'next'）を使う
    if exists (select 1 from public.payroll_runs r where r.store_id = p_store_id) then raise exception 'runs exist'; end if;
    update public.stores
       set settings_json = jsonb_set(coalesce(settings_json, '{}'::jsonb), '{pay_time_basis}', to_jsonb(p_value), true)
     where id = p_store_id;
  else
    -- ★3 'next'＝次の暦月の 1 日（JST）から。pay.ts が run の calc_period_start >= next_from で next を採用する（324-2）＝ここでは昇格しない
    v_from := (date_trunc('month', (now() at time zone 'Asia/Tokyo')) + interval '1 month')::date;
    -- ★起票272（裁定324-2「切替は次の給与期の初日から」の意図どおり・2026-11-29）: 今ある予約の切替日が今回の切替日（v_from）より前＝もう切り替わった予約。
    --   下の上書きで消える前に「いつから・どの基準」を履歴 pay_time_basis_hist（[{from, value}]・from の古い順）へ残す。
    --   lib/nox/payroll/time-basis.ts が、期の初日以前で一番新しい切替（履歴と予約）を引く＝切り替わっていた未確定の月が前の基準に戻らない。
    --   今の値 pay_time_basis は書き換えない（＝履歴より前の月の基準・ここでは昇格しないのは今までどおり）。同じ切替日の予約し直し（同じ月の中）は履歴に残さず、今までどおり上書きだけ。
    --   日付の比べは文字の並び（collate "C"）＝lib の文字列の比べと同じ答え。形の違う履歴の行（配列でない・値や日付が不正）は lib も読まない＝ここで落とす
    update public.stores s
       set settings_json = jsonb_set(s.settings_json, '{pay_time_basis_hist}',
             coalesce((select jsonb_agg(e.v order by (e.v->>'from') collate "C")
                         from jsonb_array_elements(case when jsonb_typeof(s.settings_json->'pay_time_basis_hist') = 'array'
                                                        then s.settings_json->'pay_time_basis_hist' else '[]'::jsonb end) e(v)
                        where jsonb_typeof(e.v) = 'object' and e.v->>'value' in ('punch','shift')
                          and (e.v->>'from') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
                          and (e.v->>'from') collate "C" < (s.settings_json->>'pay_time_basis_next_from') collate "C"), '[]'::jsonb)
             || jsonb_build_array(jsonb_build_object('from', s.settings_json->>'pay_time_basis_next_from', 'value', s.settings_json->>'pay_time_basis_next')), true)
     where s.id = p_store_id
       and s.settings_json->>'pay_time_basis_next' in ('punch','shift')
       and (s.settings_json->>'pay_time_basis_next_from') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       and (s.settings_json->>'pay_time_basis_next_from') collate "C" < to_char(v_from, 'YYYY-MM-DD') collate "C";
    update public.stores
       set settings_json = jsonb_set(jsonb_set(coalesce(settings_json, '{}'::jsonb), '{pay_time_basis_next}', to_jsonb(p_value), true),
                                     '{pay_time_basis_next_from}', to_jsonb(to_char(v_from, 'YYYY-MM-DD')), true)
     where id = p_store_id;
  end if;

  select jsonb_build_object(
    'pay_time_basis',           coalesce(nullif(trim(s.settings_json->>'pay_time_basis'), ''), 'punch'),
    'pay_time_basis_next',      s.settings_json->>'pay_time_basis_next',
    'pay_time_basis_next_from', s.settings_json->>'pay_time_basis_next_from',
    'pay_time_basis_hist',      s.settings_json->'pay_time_basis_hist') into v_next   -- ★起票272
    from public.stores s where s.id = p_store_id;

  perform public.audit_log_write('set_store_pay_time_basis', 'stores:' || p_store_id::text,
    v_prev, v_next || jsonb_build_object('apply', p_apply), p_store_id);
end $function$;
revoke execute on function public.set_store_pay_time_basis(uuid, text, text) from public, anon;
grant execute on function public.set_store_pay_time_basis(uuid, text, text) to authenticated, service_role;   -- 今の ACL と同じ（postgres／authenticated／service_role）

commit;
