-- 0309_staff_transfer_cleanup（版 2 の本文＋12/10 に begin〜commit で包んだ（本文・CHECK・md5 は版 2 と同じ）・番号は予約済み＝台帳 6478（相談役 12/9）・決め＝台帳 6486・R195 の束に同乗・12/9 起草・当てない＝合図は相談役）
--   版 2 の差（版 1 の置き場の 0309_staff_transfer_cleanup.sql から）：★1 の CHECK に 'lock' も足す（決め 2）・冒頭の注。関数の本文は版 1 と 1 字も同じ（md5 も同じ）。
--   決め 1（相談役 12/9）：異動-2 は推奨のとおり＝同じログインチャネルの時だけ移し、ほか（違う・片方でも未設定）は消す。判定の式と列＝v2/README_0309_v2_1209.md の 2 節。
--   中身：異動 staff_transfer_store を作り直し、在籍の解除 staff_deactivate（0228:158〜）がする後始末を異動にも入れる。
--     異動-1：前の所属（と、戻った店の古い行）のキオスクのセッションを終える（レジの解除・本人セッションの両方＝同じ表 kiosk_sessions・本人は person_auth_session＝0196:15）。
--             終了理由は新しい値 'transferred'＝今の CHECK（0190:3444＝done／idle／manual／relogin／retired）に無い＝CHECK を作り直して足す（下の ★1・'lock' と同じ作り直し）。
--     異動-2：LINE の連携（line_links・subject_kind 'membership'）を新しい所属へ移す。ただし移すのは「前の店と新しい店のログインチャネル（stores.line_config の login_channel_id）が同じ」時だけ
--             （同じチャネル＝同じプロバイダー＝LINE の userId が同じ）。違う時・どちらかが未設定の時は消す（付け直しは新しい店の連携のリンク＝0228 の解除と同じ形）。
--             移り先（戻った店の古い行）に連携がもう有れば、そちらを残し前の所属の連携は消す（unique (subject_kind, subject_id)＝0176:35 とぶつけない）。
--             前の所属あての使っていない連携のリンク（line_bind_tokens）は期限切れに（0228:213-214 と同じ）。
--     異動-3：前の所属と、戻った店の古い行の PIN（staff_pin＝失敗の回数 fail_count・ロック locked_until も同じ行＝0056:108-116）を消す。新しい店でも戻った店でも付け直す。
--             会社の中で PIN を引き継がない訳：PIN の重なりの柵（pin_taken_in_store＝0201g:40-58）も PIN の行（staff_pin.store_id）も店ごと＝前の店の PIN が新しい店の誰かの PIN とぶつかりうる。
--     監査：元の audit_log_write の 1 回はそのまま（同じ action・target・before・store）。after の後ろに後始末の数を足す（0228 の staff_deactivate と同じ書き方＝to_jsonb(m) || jsonb_build_object(...)）。
--   翻訳元：supabase/migrations/0088_billing_gate.sql:2887-2954（後の mig に定義なし＝grep `FUNCTION public.staff_transfer_store` は 0025／0088 だけ）＝本番の今の本文。
--     12/10 に頭 297a2595 で確かめ直した：0290〜0296 に staff_transfer_store・kiosk_person_end・kiosk_lock の定義なし・CHECK の最後は 0190:3443-3444 のまま・staff_pin／kiosk_sessions／line_links／line_bind_tokens／stores.line_config も触れていない。
--     土台の md5（md5(replace(prosrc, chr(13), ''))）＝cb571599080f52f96afb7ddc11de9b67（0088 の本文・11/29 の本番の控え docs/tmp/live_1129/fn/staff_transfer_store.sql・functions_index.txt:498 が同じ値）。
--     当てた後の md5＝md5.json の after（この置き場のファイルの関数の本文（ドル引用の間）を node で数えた値）。印は番号を入れない '★異動の後始末'＝番号が替わっても md5 は変わらない。
--   後始末の手本：supabase/migrations/0228_retire_login_line.sql:208（PIN）・:209（kiosk_sessions）・:211-214（LINE の連携と連携のリンク）・:218-220（監査の after に数）。
--   変えない物：署名 (p_membership_id uuid, p_new_store_id uuid)・戻り uuid・SECURITY DEFINER・search_path public・断りの語と順（forbidden／billing locked／not found／forbidden／bad target／
--     inactive membership／invalid store／same store）・1 ユーザー 1 アクティブの順（先に旧を false）・出戻りの分岐（既存の行を戻す・役は引き継ぐ・フラグは既存値）・新しい行の既定（フラグ false）・
--     audit_log_write の action／target／before／store・お金（触らない）・ACL（0025:320-321＝revoke public, anon／grant authenticated・下に同じ 2 行を書き直す＝結果は同じ・service_role の既定 grant も残る）。
--   二重防御（規約）：1 冒頭の forbidden（v_org is null or v_role is null）は今のまま／2 ACL は上のとおり（内部専用ではない＝4 ロール revoke にしない）／3 役は auth_role() の直書き（owner だけ）／
--     4 お金は動かない／5 cast セルフではない／6 監査は本体の後に audit_log_write 1 回（今のまま）。
--   数：関数・表・ポリシーは変わらない（作り直しと CHECK の作り直しだけ）＝12/9 の本番（0290 の後）551／137／158 のまま。
--   取引の文：begin〜commit の 1 組（CLAUDE.md の単一トランザクション・12/10 に足した＝版 2 は台本が包む形だった）。begin の直後に set local lock_timeout = '10s'（0304 と同じ値）。
--     試走の台本（night_1210/trial_0309_1210.mjs）は begin と commit の間だけを切り出して自分の取引で流す（0304 と同じ形）。
--     ★1 の CHECK の作り直しは kiosk_sessions に ACCESS EXCLUSIVE の鍵を取り、今の行を全部照らす（行の数は pre の info で読む）。
--   事前確認＝m0309_transfer_1209/v2/pre_0309.sql・検証クエリ＝m0309_transfer_1209/v2/ver_0309.sql（12/10 も同じ物を使う）（先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs;）。
--   適用後は ver の md5 の行で本文を確かめる（"Success" の表示だけを信用しない）。
begin;
set local lock_timeout = '10s';
select 'nox-project-proof', count(*) from public.orgs;   -- 貼り先証明

-- ═══ ★1 kiosk_sessions の終了理由に 'transferred'（異動）と 'lock'（本人セッションのロック）を足す（作り直しは 1 回・0190:3443-3444 の 5 語はそのまま・並びも同じ・後ろに 2 語） ═══
--   'lock'：kiosk_person_end（0196:67）は 'lock' を通し、画面の「ロック」（components/nox/kiosk-person-guard.tsx:57 → lib/nox/kiosk/person-session-client.ts:26-27 → app/api/kiosk/person-end/route.ts:12・17）が送るが、
--     今の CHECK に無い＝その update が CHECK で止まり本人セッションが DB で終わらない（相談役 12/9 の決め 2）。語の全部の突き合わせ＝v2/reasons_table_0309_v2.md。
--   この 7 語は lib/nox/kiosk/end-reasons.ts（client_end_reasons_v2.patch で新設）の KIOSK_END_REASONS と 1 対 1（verify:nox-end-reasons が見張る）。
alter table public.kiosk_sessions drop constraint if exists kiosk_sessions_end_reason_check;
alter table public.kiosk_sessions add constraint kiosk_sessions_end_reason_check check (end_reason is null or end_reason in ('done','idle','manual','relogin','retired','transferred','lock'));   -- ★0309: 異動・本人セッションのロック

-- ═══ ★2 staff_transfer_store（0088:2887-2954 の本文の上・足したのは '★異動の後始末' の行だけ） ═══
CREATE OR REPLACE FUNCTION public.staff_transfer_store(p_membership_id uuid, p_new_store_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_org      uuid := public.auth_org_id();
  v_role     text := public.auth_role();
  v_row      public.memberships;   -- 異動元
  v_new_org  uuid;
  v_existing public.memberships;   -- 新店の既存行（出戻り判定）
  v_result   uuid;
  v_pin      int := 0;    -- ★異動の後始末: 消した PIN の行の数（異動元と、戻った店の古い行）
  v_ks       int := 0;    -- ★異動の後始末: 終えたキオスクのセッションの数（レジの解除・本人セッション）
  v_ch_old   text;        -- ★異動の後始末: 前の店の LINE ログインチャネル
  v_ch_new   text;        -- ★異動の後始末: 新しい店の LINE ログインチャネル
  v_llm      int := 0;    -- ★異動の後始末: 新しい所属へ移した LINE の連携の数
  v_ll       int := 0;    -- ★異動の後始末: 消した LINE の連携の数
  v_tok      int := 0;    -- ★異動の後始末: 期限切れにした連携のリンクの数
begin
  if v_org is null or v_role is null then raise exception 'forbidden'; end if;
  if not public.billing_writable_of(v_org) then raise exception 'billing locked'; end if;

  -- 異動元 membership を org 照合
  select m.* into v_row
  from public.memberships m
  join public.stores s on s.id = m.store_id
  where m.id = p_membership_id and s.org_id = v_org;
  if not found then raise exception 'not found'; end if;

  -- ★異動は owner のみ（店を跨ぐ操作・確定3）。manager は自店しか見えないので不可。
  if v_role <> 'owner' then raise exception 'forbidden'; end if;

  -- 対象は staff/manager（cast は別・owner の異動は想定外）
  if v_row.role not in ('staff','manager') then raise exception 'bad target'; end if;

  -- 異動元は active であること（実装ノート【9】: inactive 行の異動は曖昧経路＝明示拒否。
  -- 復帰は staff_reactivate（同店）・別店への復帰は先に reactivate してから異動）。
  if not v_row.is_active then raise exception 'inactive membership'; end if;

  -- 異動先の店が同一 org であることを検証（org を跨ぐ異動は不可＝別会社）
  select org_id into v_new_org from public.stores where id = p_new_store_id;
  if v_new_org is null or v_new_org <> v_org then raise exception 'invalid store'; end if;

  -- 同店異動（新店 = 現店）は no-op として弾く
  if p_new_store_id = v_row.store_id then raise exception 'same store'; end if;

  -- 1ユーザー1アクティブ: 先に旧を is_active=false（枠を空ける・両方 active の瞬間を作らない）
  update public.memberships set is_active = false where id = p_membership_id;

  -- ★出戻り分岐: 新店に同 user の既存行（UNIQUE(user_id, store_id)）があるか
  select m.* into v_existing
  from public.memberships m
  where m.user_id = v_row.user_id and m.store_id = p_new_store_id;

  if found then
    -- 既存行を reactivate（role は異動元を引き継ぐ・フラグは既存値を維持）
    update public.memberships
       set is_active = true, role = v_row.role
     where id = v_existing.id
     returning id into v_result;
  else
    -- 新規 INSERT（フラグは default false = fail-closed で入る）
    insert into public.memberships (user_id, store_id, role, is_active)
    values (v_row.user_id, p_new_store_id, v_row.role, true)
    returning id into v_result;
  end if;

  -- ★異動の後始末（12/9・相談役＝在籍の解除 staff_deactivate＝0228:208-214 と同じ後始末を異動にも）
  --   異動-3 PIN：異動元と、戻った店の古い行（0309 の前の異動で残った PIN）を消す＝失敗の回数とロックも同じ行で消える。新しい店でも戻った店でも付け直す
  --     （PIN の重なりの柵 pin_taken_in_store も staff_pin.store_id も店ごと＝前の店の PIN を引き継ぐと新しい店の誰かとぶつかりうる）
  delete from public.staff_pin where membership_id in (p_membership_id, v_result);
  get diagnostics v_pin = row_count;
  --   異動-1 キオスク：前の店の端末で開いたままの解除（レジ）と本人セッション（person_auth_session）を終える。戻った店の古い行に開いたままの物が残っていればそれも
  update public.kiosk_sessions set ended_at = now(), end_reason = 'transferred'
   where membership_id in (p_membership_id, v_result) and ended_at is null;
  get diagnostics v_ks = row_count;
  --   異動-2 LINE：移り先に連携がもう有る（戻った店の古い行）＝そちらを残し異動元の連携を消す／前と後の店のログインチャネルが同じ＝新しい所属と店へ移す／ほか（違う・未設定）＝消す
  select nullif(s.line_config->>'login_channel_id', '') into v_ch_old from public.stores s where s.id = v_row.store_id;
  select nullif(s.line_config->>'login_channel_id', '') into v_ch_new from public.stores s where s.id = p_new_store_id;
  if exists (select 1 from public.line_links l where l.org_id = v_org and l.subject_kind = 'membership' and l.subject_id = v_result) then
    delete from public.line_links where org_id = v_org and subject_kind = 'membership' and subject_id = p_membership_id;
    get diagnostics v_ll = row_count;
  elsif v_ch_old is not null and v_ch_old = v_ch_new then
    update public.line_links set subject_id = v_result, store_id = p_new_store_id, updated_at = now()
     where org_id = v_org and subject_kind = 'membership' and subject_id = p_membership_id;
    get diagnostics v_llm = row_count;
  else
    delete from public.line_links where org_id = v_org and subject_kind = 'membership' and subject_id = p_membership_id;
    get diagnostics v_ll = row_count;
  end if;
  update public.line_bind_tokens set expires_at = now() - interval '1 second'
   where org_id = v_org and subject_kind = 'membership' and subject_id = p_membership_id and used_at is null and expires_at > now();
  get diagnostics v_tok = row_count;

  perform public.audit_log_write('staff_transfer_store', 'memberships:' || v_result::text,
    to_jsonb(v_row),
    (select to_jsonb(m) from public.memberships m where m.id = v_result)
      || jsonb_build_object('pin_removed', v_pin, 'kiosk_sessions_ended', v_ks, 'line_links_moved', v_llm, 'line_links_removed', v_ll, 'line_tokens_expired', v_tok),   -- ★異動の後始末
    p_new_store_id);
  return v_result;
end $function$;
revoke execute on function public.staff_transfer_store(uuid, uuid) from public, anon;
grant execute on function public.staff_transfer_store(uuid, uuid) to authenticated;

commit;
