-- 0368_kiosk_device_signout_draft（店の端末のログアウトを店長か経営者の PIN で許し、監査に残す・12/25・開発の CC・番号は仮・当てない＝合図は相談役・試走もしない）
--   翻訳元：なし。PIN の照合・失敗の数え・ロックは kiosk_unlock（0201r）を、操作担当を閉じる所は kiosk_lock（0196）をそのまま呼ぶ。
--   訳：Agoora の決め（12/25 15:24 の 2）。裁定511-3 を改める。
--   足す所：関数 1 本だけ。店の端末の本人（端末の ID）が、PIN を添えて呼ぶ。店長・管理者・オーナーの PIN なら ok と監査 'kiosk_device_signout'。ほかの人の PIN は、開いた操作担当を閉じて reason 'role'。
--   ログインを切るのは画面（この端末だけ）。固定の印・端末の台数・有効／無効は変えない。
--   変えない所：kiosk_unlock・kiosk_lock・ほかの関数・表・RLS・grant・行。
--   数：関数 +1（0367 の後なら 594 → 595）・表 146・ポリシー 164 のまま。
-- 検証クエリ（読むだけ）：S2/検証_0368_kiosk_device_signout_draft_台本.sql（先頭に select 'nox-project-proof', count(*) from public.orgs;）。役：S2/検証_0368_kiosk_device_signout_draft_役.sql
begin;
set local lock_timeout = '10s';

do $pre$ declare r record; begin
  if exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 'kiosk_device_signout') then raise exception '0368: 同じ名の関数がもう在る'; end if;
  for r in select * from (values ('kiosk_unlock', '7d30d96acf4f178ad7f04e5c3d7809e7'), ('kiosk_lock', 'aded8933dbca457fecc49069fb263c86'), ('kiosk_login', '59ea8c38aa7893372c166231b7cf2217')) v(n, h) loop
    if (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.n) is distinct from r.h then raise exception '0368: % の中身が土台と違う', r.n; end if;
  end loop;
end $pre$;

create function public.kiosk_device_signout(p_pin text, p_membership_id uuid default null, p_device_fp text default null)
returns jsonb language plpgsql security definer set search_path = public
as $function$
declare v_device record; v_res jsonb; v_sid uuid; v_op uuid;
begin
  select k.id, k.org_id, k.store_id into v_device from public.kiosk_devices k where k.auth_user_id = auth.uid() and k.is_active;
  if not found then raise exception 'forbidden'; end if;                                        -- 端末の ID だけ（人のログインでは呼べない）
  v_res := public.kiosk_unlock(p_pin, p_membership_id, p_device_fp);                             -- PIN・ロック・固定の確かめは今の関数のまま
  if not coalesce((v_res->>'ok')::boolean, false) then return v_res; end if;                     -- 返すだけ＝失敗の数えが残る
  v_sid := (v_res->>'session_id')::uuid;
  select ks.operator_user_id into v_op from public.kiosk_sessions ks where ks.id = v_sid;
  perform public.kiosk_lock('manual');                                                          -- 今開いた操作担当は、通っても断っても閉じる
  if coalesce(v_res->>'role', '') not in ('owner', 'admin', 'manager') then return jsonb_build_object('ok', false, 'reason', 'role'); end if;
  perform public.audit_log_write_service(v_device.org_id, v_op, 'kiosk_device_signout', 'kiosk_devices:' || v_device.id::text, null, jsonb_build_object('kiosk_device_id', v_device.id, 'session_id', v_sid), v_device.store_id);
  return jsonb_build_object('ok', true);
end
$function$;
revoke execute on function public.kiosk_device_signout(text, uuid, text) from public, anon;
grant execute on function public.kiosk_device_signout(text, uuid, text) to authenticated;

do $post$ declare r record; begin
  select prosecdef, has_function_privilege('anon', oid, 'execute') an, has_function_privilege('authenticated', oid, 'execute') au into r from pg_proc where oid = 'public.kiosk_device_signout(text, uuid, text)'::regprocedure;
  if not r.prosecdef or r.an or not r.au then raise exception '0368: 当てた後の形が違う'; end if;
end $post$;

commit;
