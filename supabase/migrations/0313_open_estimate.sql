-- 0313_open_estimate（番号 0313＝相談役 12/11 20:10 の決め・束 N の 1 節 版 2・相談役 12/9 の決め D-1「開卓の窓の見込み＝開卓の直後の伝票の合計（1 円も違わない）・見込みの式を別に持たない」・起草＝当てない・合図は相談役）
--   中身：読みだけの見込みの RPC public.check_open_estimate を 1 本足す。
--     本物の check_open →（指名があれば）check_set_nominations →（時間が自動の店）check_time_charge_apply を plpgsql の begin … exception の中（保存点）で呼び、
--     check_group_due(伝票, 'A')・入った明細の行・凍結の値を変数に読んでから、わざと例外を上げて保存点まで戻す＝表・監査・ロックの行は何も残らない（変数だけが残る）。
--     見込みの式を持たない＝開卓の関数・指名の関数・時間の自動料金・請求の式が変わっても、見込みは何も直さずに追随する。
--   翻訳元：新しい関数（作り直し 0）。呼ぶ関数＝check_open（0303＝門 4 の作り直し・本番 md5 cc1ef48a・0279 からの違いは延長指名の版を 2 に固めた 3 行だけで開卓の額の計算は同じ）・check_set_nominations（0231）・check_time_charge_apply（0287）・check_group_due（0282）＝1 字も変えない。
--   数：関数 +1・表 ±0・ポリシー ±0＝当てる順で 575／143／162 → 576／143／162（verify の関数の数の pin 18 本 23 行を +1＝その時の数＋1）。
--   二重防御：冒頭の null guard（check_open と同じ入口＝端末の腕も通す）・revoke public, anon／grant authenticated, service_role（check_open と同じ ACL）・ロールの判定は中の check_open と check_set_nominations がする。
--   監査：表に何も残らない読みの RPC＝audit_log_write は呼ばない（中の関数の監査の行も保存点で消える）。原則 6（全書込 RPC は監査）の外＝読みの RPC として扱う（相談役の決め D-3）。
--   約束しない事：同じ時刻なら同じ（now() は取引の時刻）。見込みを読んでから開卓を押すまでに料金の時間帯の境（例 22:00）を越えると額は変わる（画面は 30 秒ごとに読み直す）。
--   検証クエリ（Run の前に URL の ref を目視・先頭に貼り先証明）：
--     select 'nox-project-proof', count(*) from public.orgs;
--     select proname, pronargs, provolatile, prosecdef, proacl::text from pg_proc where pronamespace = 'public'::regnamespace and proname = 'check_open_estimate';
--       -- 期待：1 行・5・v・t・{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}（anon なし）
--     select proname, left(md5(replace(prosrc, chr(13), '')), 8) from pg_proc where pronamespace = 'public'::regnamespace
--        and proname in ('check_open','check_set_nominations','check_time_charge_apply','check_group_due') order by 1;
--       -- 期待：当てる前（pre）と同じ 4 行（作り直していない）
--     select count(*) from pg_proc where pronamespace = 'public'::regnamespace;   -- 期待：当てる前＋1
--     select count(*) from public.checks where created_at > now() - interval '10 minutes' and status = 'open';   -- 当てた後に見込みを何度読んでも増えない（試しの開卓が残らない）

begin;

create or replace function public.check_open_estimate(
  p_seat_id uuid,
  p_people integer default null,
  p_set_rule_id uuid default null,
  p_category_id uuid default null,
  p_nominations jsonb default '[]'::jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_id uuid; v_new boolean := false; v_store uuid; v_mode text;
  v_due int; v_lines jsonb; v_snap jsonb; v_err text;
begin
  -- 二重防御 1：null 比較の素通り防止（check_open と同じ入口＝認証者か、店の端末の腕）
  if public.auth_org_id() is null and public.auth_kiosk_register_store_id() is null then
    raise exception 'forbidden';
  end if;
  if p_nominations is null or jsonb_typeof(p_nominations) <> 'array' then raise exception 'bad nominations'; end if;
  -- 開いている伝票がある卓は見込みを出さない（check_open は今ある伝票を返す＝その伝票の額を見込みと取り違えない）。
  --   check_open（0279 の 176〜185 行）と同じ 2 つ（主の席・相席の席）。org の照合は下の check_open がする（ここは有無だけ＝額を返さない）。
  if exists (select 1 from public.checks c where c.seat_id = p_seat_id and c.status = 'open')
     or exists (select 1 from public.check_seats cs join public.checks c on c.id = cs.check_id
                 where cs.seat_id = p_seat_id and c.status = 'open') then
    return jsonb_build_object('ok', false, 'reason', 'seat busy');
  end if;

  begin   -- 保存点：この中の書き込みは下の raise で全部戻る
    v_id := public.check_open(p_seat_id, p_people, 'free', null, p_set_rule_id, p_category_id);
    -- 新しく開いた伝票か（上の確かめと check_open の行ロックの間に、ほかの人が開いた伝票を返された時は見込みにしない）。started_at の既定＝now()＝この取引の時刻
    select coalesce(c.started_at = now(), false), c.store_id into v_new, v_store from public.checks c where c.id = v_id;
    if v_new then
      if jsonb_array_length(p_nominations) > 0 then
        perform public.check_set_nominations(v_id, p_nominations);   -- 開卓の窓の確定と同じ名簿（画面の openNomPayloadOf）
      end if;
      select st.time_mode into v_mode from public.stores st where st.id = v_store;
      if v_mode = 'auto' then
        perform public.check_time_charge_apply(v_id);   -- 開卓の直後に画面が呼ぶ自動料金（入店の直後＝足す延長は 0 の見込み・呼んで同じ形にする）
      end if;
      v_due := public.check_group_due(v_id, 'A');   -- 開卓の直後は全部の行が会計 A
      select coalesce(jsonb_agg(jsonb_build_object(
               'name', l.name_snapshot, 'kind', l.kind, 'fee_kind', l.fee_kind, 'qty', l.qty, 'unit', l.unit_price_snapshot,
               'total', l.line_total, 'all_in', l.all_in, 'tax_category', l.tax_category, 'cast_id', l.cast_id, 'pay_group', l.pay_group)
               order by l.sort_order, l.created_at, l.id), '[]'::jsonb)
        into v_lines
        from public.check_lines l where l.check_id = v_id;
      -- 凍結の値（税・サ率＝伝票）と丸め（入金の無い開いた伝票＝店の今の値＝check_group_due 0282 と同じ読み）
      select jsonb_build_object('service_rate', c.service_rate, 'round_unit', st.round_unit, 'round_mode', st.round_mode,
               'business_tax_status', c.business_tax_status, 'price_display', c.price_display, 'tax_rounding', c.tax_rounding,
               'started_at', c.started_at)
        into v_snap
        from public.checks c join public.stores st on st.id = c.store_id where c.id = v_id;
    end if;
    raise exception 'nox_open_estimate_rollback';
  exception when others then
    if sqlerrm <> 'nox_open_estimate_rollback' then v_err := sqlerrm; end if;
  end;

  if v_err is not null then return jsonb_build_object('ok', false, 'reason', v_err); end if;
  if not coalesce(v_new, false) then return jsonb_build_object('ok', false, 'reason', 'seat busy'); end if;
  return jsonb_build_object('ok', true, 'due', v_due, 'lines', v_lines, 'snap', v_snap);
end $function$;

revoke execute on function public.check_open_estimate(uuid, integer, uuid, uuid, jsonb) from public, anon;
grant execute on function public.check_open_estimate(uuid, integer, uuid, uuid, jsonb) to authenticated, service_role;

commit;
