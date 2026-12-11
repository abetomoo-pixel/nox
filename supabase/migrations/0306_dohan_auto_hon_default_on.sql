-- 0306_dohan_auto_hon_default_on（番号＝台帳 6478 の予約 0306・同伴の本指名自動付与の初めの値を ON に・Agoora 12/9「推奨でよいよ」・裁定75 への足し・起草＝当てない・★番号は仮＝台帳に予約を書いてから取る）
--   決め：stores.dohan_auto_hon（同伴の本指名自動付与）の初めの値を ON にする。これから作る店だけ。今ある店の値は変えない。設定は残す（店が OFF にもできる＝料金の画面のトグルはそのまま）。
--     前の紙＝docs/tmp/plan_1203/N/v1_1208/D3_dohan_back_add1_1209.md（sha256 5ed6a4da…）の a。
--   中身：列の既定値を false → true に変える 1 文だけ（行は 1 つも書かない＝ALTER COLUMN SET DEFAULT はカタログだけを変え、表を書き直さない）。
--     関数・表・ポリシーは作らない・変えない（数 575／143／162 のまま＝門 7 で今の値に）。列の型・NOT NULL・列の注は変えない。
--   翻訳元：supabase/migrations/0118_r2b_schema.sql 33 行（add column if not exists dohan_auto_hon boolean not null default false）・
--     台帳 docs/NOX_裁定台帳.md 1919〜1922 行（裁定75「器＝stores の実列 boolean NOT NULL default false」）。
--   効く道（README の表 3）：既定値を使うのは列を指定しない insert だけ＝ops_org_create（0202a）・ops_store_add（0222・ops_inquiry_store_add も中で呼ぶ）・
--     seed:f0・seed:demo・scripts/admin/create-org.mjs。2 店目の写し store_copy_settings（0279）は「料金」を写すと写し元の値で上書き（今のまま）。
--     デモの入れ直し demo_org_reset は payload の値（7 店とも true）を列指定で入れる＝既定値を使わない。
--   事前確認＝同じ置き場の pre_dohan_on.sql（NG の行が 0 なら貼ってよい）。
--   検証クエリ＝同じ置き場の ver_dohan_on.sql（当てた後・先頭に貼り先証明 select 'nox-project-proof', count(*) from public.orgs;・番号の行の ok が全部 true・i の行は pre と目で比べる）。
--     手で見る時の最小：select 'nox-project-proof', count(*) from public.orgs;
--                       select pg_get_expr(d.adbin, d.adrelid) from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where d.adrelid = 'public.stores'::regclass and a.attname = 'dohan_auto_hon';  -- true
--   lock_timeout の 1 行は ALTER が stores の排他ロックを待ち続けないための柵（0289 と同じ形）。中身の文は下の alter の 1 文だけ。
begin;
set local lock_timeout = '10s';

alter table public.stores alter column dohan_auto_hon set default true;

commit;
