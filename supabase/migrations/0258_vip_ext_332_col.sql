-- vip_ext_332_col（332 の 1 本目＝列を足す文だけ・相談役 2026-11-29 14:40「mig を 2 本に分ける案（列を足す文だけ先に短い取引で）でよい」・起草まで＝当てない・番号は未定＝開発の CC が付ける）
--   決め：Agoora 2026-11-29「VIP の『延長 1 回あたり』：VIP 用の延長パターンがある店では重ねない。無い店だけ足す。」・裁定408 追補1。分ける前の 1 本＝docs/tmp/vip_ext_332_1129/vip_ext_332.sql（指紋 ac3ca2bc179f4da4f54161ef4c861728ce744fc12a2187cf0bf89e348f934eb8）の ★0 だけを切り出した物。
--   翻訳元：凍結の列の先例＝0130（checks.vip_charge_fee／vip_charge_unit）・0182（checks.service_pre）・0098（checks.ext_menu_snap）。
--   中身：public.checks に列 vip_ext_snap（jsonb・null 可・既定なし）を 1 つ足す＋列の注。今ある行は null（書き換えない＝表の作り直しは起こらない）。関数・ポリシー・権限・RLS には触らない。
--   この 1 本だけが当たっている間：今の関数はどれもこの列を読まない・書かない（本番の関数の本文に vip_ext_snap の語は 0 本＝事前確認で見る）＝請求の動きは今までどおり。
--     変わるのは、伝票の行を丸ごと写す所（監査の before／after の to_jsonb(伝票)・画面の select("*")）に鍵 vip_ext_snap（値 null）が 1 つ増える事だけ。
--   錠：列を足す文は public.checks に排他の錠を取る（取れるまでの待ちは 3 秒で切れる＝切れたら何も変わらずに止まる）。取った後は列の定義を書くだけ＝すぐ commit して外れる。
--   数：関数・表・ポリシーの数は変わらない（533・134・152）。表は列が 1 つ増える。
--   2 本目＝vip_ext_332_fn（154 が先に当たっていれば vip_ext_332_fn_after154）＝関数 4 本の作り直し。この 1 本目の後に当てる。
--   検証クエリ：vip_ext_332_col_verify.sql（先頭は貼り先証明 select 'nox-project-proof' …・各行 k, v, ok）。事前確認：vip_ext_332_col_precheck.sql（返りが貼り先証明の 1 行だけなら当ててよい）。
begin;
set local lock_timeout = '3s';

alter table public.checks add column vip_ext_snap jsonb;
comment on column public.checks.vip_ext_snap is '332（裁定408 追補1・Agoora 2026-11-29）: VIP 料金の「延長 1 回あたり」の凍結。{amount, unit(table|person), rule_id, from(null＝入店から／VIP へ移した時刻)}・null＝足さない（VIP 用の延長パターンがある店・VIP 料金の無い店・入店時に 1 回だけ・VIP でない席）';

commit;
