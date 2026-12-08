-- 0278_ext_nom_vessel_567（延長指名の作り替え ①器＝裁定567・568・525・起草だけ＝当てない・番号は0278＝束 R（0277・シフトの流れの作り替え・本番 12/8 10:03）の後。順が変われば番号だけ替える＝本文は番号に依らない）
--   名前：ext_nom_vessel_567（番号 0278）。決め：台帳 docs/NOX_裁定台帳.md の裁定567（11/27 の 11 点）・裁定568（問い 1〜9 の答え・12/02 11:50）・裁定525（11/27 18:34）。
--   設計：docs/tmp/ext_nom_1202/PLAN.md の 3 節 案 1・docs/tmp/ext_shimei_design_1127.md の 6-2・7-2・docs/tmp/ext_shimei_design_1127_add2.md の 3-1（CC の案 6 件）・3-2。
--   起草の決めの問い 6 つ（docs/tmp/ext_nom_1202/mig1/README.md の 8 節）は推奨の側で入れた：①fee_kind を pricing_rules に足さない／②回ごとのキャストの見え方は check_lines と同じ伝票系の形／
--     ③ext_rule_manual を ① に入れる／④① と ② の間に作られた延長の行（割合 null）は ② が埋め直す／⑤client の 1 行（STORE_COLUMNS に free_nom_back・① では写さない印）は patches/ の patch／⑥「だれが」は表に置かず監査で持つ。
--   ★12/02 夜便 C-8 で足した 1 列：check_extensions.vip_line_id（その回の VIP 料金（延長）の行＝0259 の後は延長 1 回で行が 3 種類になる＝③の取消が「その回の料金をまとめて」消すのに要る）。
--   翻訳元（今の定義＝repo の最後の版・本番の今と同じ）：
--     pricing_rules＝0083_pricing_foundation.sql（表）・fee_kind の CHECK＝0201r_kiosk_cast_pin_lock5.sql:707-708（変えない）
--     check_lines の fee_kind の CHECK＝0201r_kiosk_cast_pin_lock5.sql:709-710（11 値）→ 2 値を足して 13 値
--     checks の伝票系ポリシーの形＝0201e3_policy_initplan.sql（check_lines_select の (select f()) の形）・端末の形＝同（check_lines_select_kiosk）
--     stores.ext_min＝0052・stores.ext_shimei_enabled＝0124・comp_plans.hon_back／jonai_back＝0012・touch_updated_at＝0001
--   中身（器だけ＝列・表・制約・RLS・grant・既存の延長パターンの行への初期値 1 回）：
--     A pricing_rules に ext_fee_pct／ext_back_pct（延長パターンの行ごとの割合 100／50／0・null＝まだ決めていない）＋CHECK（値・両方そろう・指名料 0 ならバック 0＝裁定567-8）
--       今ある fee_kind='extension' の行だけに初期値（裁定567-5：行の分 coalesce(duration_min, 店の ext_min) ＜ 店の ext_min → 両方 50／それ以外 → 両方 100）。ほかの列は触らない（updated_at も）。
--     B comp_plans に hon_ext_back／jonai_ext_back（延長時のバック額・null＝空欄＝その種別の指名バックと同額・0＝付けない・数字＝別額＝裁定567-3）
--     C stores に free_nom_back（無料＝0 円の指名をバックの支給対象に数えるか・not null default true＝初めの値「付ける」＝裁定568-2・568-4＝裁定75 の例外の 1 行）
--     D checks に ext_rule_ver（決まりの版・not null default 1＝前の版・2＝新しい版＝裁定525-4／568-9 ア）・ext_rule_manual（手で選んだパターンの印・not null default false＝追補 2 の 3-2 の 4）・
--       free_nom_back（開卓の時に店の値を刻む所・null＝刻む前の伝票＝今の動き（付く）＝裁定568-3）
--     E check_lines の fee_kind に 'ext_hon_shimei'・'ext_jonai_shimei'（追補 2 の 3-1 の 6・今の 'ext_shimei' は前の版の伝票の行として残す）
--     F 新しい表 check_extensions（延長の回）・check_ext_nominations（回ごとのキャスト＝回数と支給対象を別に持つ＝裁定525-3・567-9）＝標準型（RLS・SELECT ポリシー・revoke all → grant select）
--   当てても 1 円も動かない訳：どの関数も新しい列・表を読まない（請求と給与の式の作り直しは ②・③）。新しい列は null か「今の動き」と同じ意味の既定値。
--     pricing_rules は延長の行の新しい 2 列だけを埋める（読む所が無い）。check_lines の CHECK は値を足すだけ（今の行は全部通る）。
--   ②③ に回した物：関数の作り直し全部（check_open・check_extension_add・check_time_charge_apply・check_set_ext_rule・check_remove_line・check_move_seat・ext_menu_build・
--     set_pricing_rule・comp_plan_ext_set・store_copy_settings・新しい訂正と取消）・pricing_rules の「延長の行だけ非 null」の CHECK（set_pricing_rule の update が fee_kind を変えられるため＝②で関数と一緒に）。
--   数：関数 ±0・表 +2・ポリシー +4（各表に一般と端末の 2 本）・トリガー +2（touch_updated_at＝既存の関数）。本番の今（0277 の後・12/8 に読んだ）539／134／152 → 539／136／156。
--     間に別の mig が当たれば数が動く＝pre.sql の NG の最後の行が出る→ver.sql の 9 の期待を「関数 ±0・表 +2・ポリシー +4」に読み替えてから当てる。
--   検証クエリ：ver.sql（先頭は貼り先証明 select 'nox-project-proof', count(*) from public.orgs; の形・各行 k, v, ok）。事前確認：pre.sql（NG で始まる行が無ければ当ててよい・i の行は控え）。
--   当てた後の読み：select count(*) from pg_tables where schemaname = 'public' and tablename in ('check_extensions','check_ext_nominations');  → 2
begin;
set local lock_timeout = '10s';

-- ═══ A 延長パターンの行ごとの割合（指名料／バック）＝pricing_rules ═══
alter table public.pricing_rules add column ext_fee_pct smallint;
alter table public.pricing_rules add column ext_back_pct smallint;
alter table public.pricing_rules add constraint pricing_rules_ext_pct_check check (
  (ext_fee_pct is null) = (ext_back_pct is null)
  and (ext_fee_pct is null
       or (ext_fee_pct in (0, 50, 100) and ext_back_pct in (0, 50, 100) and (ext_fee_pct <> 0 or ext_back_pct = 0)))
);
comment on column public.pricing_rules.ext_fee_pct is '延長パターンの行の指名料の割合（100 満額／50 半額／0 なし）。null＝未設定（裁定567-5 の初期値の決まりで読む）。fee_kind=extension の行だけが使う（裁定567-4・mig ①）';
comment on column public.pricing_rules.ext_back_pct is '延長パターンの行のバックの割合（100／50／0）。指名料が 0 ならバックも 0（裁定567-8）。割合バックのプランは >0 を「付ける」と読む（裁定567-7）。null＝未設定（mig ①）';

-- 今ある延長パターンの行に初期値を 1 回（裁定567-5）。延長の行だけ・新しい 2 列だけ（updated_at を含むほかの列は触らない・pricing_rules にトリガーは無い）
update public.pricing_rules r
   set ext_fee_pct  = case when coalesce(r.duration_min, s.ext_min) < s.ext_min then 50 else 100 end,
       ext_back_pct = case when coalesce(r.duration_min, s.ext_min) < s.ext_min then 50 else 100 end
  from public.stores s
 where s.id = r.store_id
   and r.fee_kind = 'extension'
   and r.ext_fee_pct is null;

-- ═══ B 待遇プランの延長時のバック額（本指名・場内）＝comp_plans ═══
alter table public.comp_plans add column hon_ext_back integer;
alter table public.comp_plans add column jonai_ext_back integer;
alter table public.comp_plans add constraint comp_plans_ext_back_check check (
  (hon_ext_back is null or hon_ext_back >= 0) and (jonai_ext_back is null or jonai_ext_back >= 0)
);
comment on column public.comp_plans.hon_ext_back is '延長時の本指名バック額（円/回）。null＝空欄＝hon_back と同額・0＝付けない・数字＝別額。定額（per_count）のプランだけが使う（裁定567-3・mig ①）';
comment on column public.comp_plans.jonai_ext_back is '延長時の場内指名バック額（円/回）。null＝空欄＝jonai_back と同額・0＝付けない・数字＝別額（裁定567-3・mig ①）';

-- ═══ C 店の決まり：無料（0 円）の指名をバックの支給対象に数えるか＝stores の実列 1 つ（裁定568-2・568-4） ═══
alter table public.stores add column free_nom_back boolean not null default true;
comment on column public.stores.free_nom_back is '無料（0 円）の指名をバックの支給対象に数えるか（true＝付ける＝初めの値・今の動き／false＝付けない）。定額のバックだけに効く（割合は 0 円×率＝0）。開卓の時に checks.free_nom_back へ刻む（裁定568-2〜4・裁定75 の例外・mig ①）';

-- ═══ D 伝票に刻む所（決まりの版・手で選んだ印・無料の指名のバック） ═══
alter table public.checks add column ext_rule_ver smallint not null default 1;
alter table public.checks add constraint checks_ext_rule_ver_check check (ext_rule_ver in (1, 2));
alter table public.checks add column ext_rule_manual boolean not null default false;
alter table public.checks add column free_nom_back boolean;
comment on column public.checks.ext_rule_ver is '延長指名の決まりの版（1＝前の版＝今の動き／2＝裁定567 の新しい版）。開卓の時に刻む。前の版の伝票は会計まで前の動き（裁定525-4・568-9 ア・mig ①）';
comment on column public.checks.ext_rule_manual is '延長パターンを手で選んだ印（true なら時間帯つきの行より手で選んだ行が次の回に効く）。追補 2 の 3-2 の 4・mig ①（書くのは ③）';
comment on column public.checks.free_nom_back is '開卓の時に刻んだ stores.free_nom_back。null＝刻む前の伝票＝今の動き（付く）（裁定568-3・mig ①）';

-- ═══ E 請求の行の種類に延長の本指名・場内を足す（今の 'ext_shimei' は前の版の伝票の行として残す） ═══
alter table public.check_lines drop constraint check_lines_fee_kind_check;
alter table public.check_lines add constraint check_lines_fee_kind_check check (fee_kind is null or fee_kind = any (array['set', 'extension', 'dohan', 'hon_shimei', 'jonai_shimei', 'ext_shimei', 'vip_charge', 'pay_fee', 'pay_discount', 'pay_discount_total', 'table_charge', 'ext_hon_shimei', 'ext_jonai_shimei']));

-- ═══ F1 延長の回＝check_extensions（1 回の延長＝1 行・取り消しても消さず状態で持つ） ═══
create table public.check_extensions (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references public.orgs(id),
  store_id     uuid not null references public.stores(id),
  check_id     uuid not null references public.checks(id) on delete cascade,
  mode         text not null constraint check_extensions_mode_check check (mode in ('manual', 'auto')),
  seq          integer not null constraint check_extensions_seq_check check (seq >= 1),   -- 手動＝伝票の中の通し番号・自動＝block_no
  started_at   timestamptz not null,                                                     -- その回の始まり（自動＝ブロックの始まり）
  rule_id      uuid references public.pricing_rules(id) on delete set null,             -- その回に使った延長パターン（凍結の写しは下の列）
  ext_min      integer not null constraint check_extensions_ext_min_check check (ext_min >= 1),
  unit_price   integer not null constraint check_extensions_unit_price_check check (unit_price >= 0),   -- その回の延長料金の単価（行の写し）
  fee_pct      smallint not null,
  back_pct     smallint not null,
  line_id      uuid references public.check_lines(id) on delete set null,               -- その回の延長料金の行
  vip_line_id  uuid references public.check_lines(id) on delete set null,               -- その回の VIP 料金（延長）の行（0259 の vip_ext_snap がある伝票だけ・無ければ null）＝③の取消がまとめて消す
  status       text not null default 'active' constraint check_extensions_status_check check (status in ('active', 'cancelled')),
  revision     integer not null default 0 constraint check_extensions_revision_check check (revision >= 0),   -- 訂正の版（訂正のたびに +1・履歴は監査）
  cancelled_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint check_extensions_pct_check check (fee_pct in (0, 50, 100) and back_pct in (0, 50, 100) and (fee_pct <> 0 or back_pct = 0)),
  constraint check_extensions_cancel_check check ((status = 'cancelled') = (cancelled_at is not null)),
  constraint check_extensions_check_mode_seq_key unique (check_id, mode, seq)
);
create index check_extensions_org_idx on public.check_extensions (org_id);
create index check_extensions_store_idx on public.check_extensions (store_id, started_at);
create trigger check_extensions_touch_updated_at before update on public.check_extensions for each row execute function public.touch_updated_at();
comment on table public.check_extensions is '延長の回（裁定525・567・568 の器・mig ①）。回数＝status=active の行の数。取消は status=cancelled（自動の店は区切りを動かさない＝裁定568-9 イ）';

-- ═══ F2 回ごとのキャスト＝check_ext_nominations（指名料なしの回も 1 行＝回数と支給対象を別に持つ） ═══
create table public.check_ext_nominations (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references public.orgs(id),
  store_id      uuid not null references public.stores(id),
  check_id      uuid not null references public.checks(id) on delete cascade,
  extension_id  uuid not null references public.check_extensions(id) on delete cascade,
  cast_id       uuid not null references public.casts(id),
  nom_kind      text not null constraint check_ext_nominations_nom_kind_check check (nom_kind in ('hon', 'jonai')),
  base_fee      integer not null constraint check_ext_nominations_base_fee_check check (base_fee >= 0),   -- その回に引いた基の指名料（0＝無料の指名）
  fee_amount    integer not null constraint check_ext_nominations_fee_amount_check check (fee_amount >= 0),   -- 請求した額（基×割合・切り捨て・0 なら行なし）
  line_id       uuid references public.check_lines(id) on delete set null,              -- 延長指名料の行（無ければ null）
  back_eligible boolean not null,                                                       -- バックの支給対象か
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint check_ext_nominations_fee_le_base_check check (fee_amount <= base_fee),
  constraint check_ext_nominations_extension_cast_key unique (extension_id, cast_id)
);
create index check_ext_nominations_check_idx on public.check_ext_nominations (check_id);
create index check_ext_nominations_cast_idx on public.check_ext_nominations (cast_id, created_at);
create index check_ext_nominations_org_idx on public.check_ext_nominations (org_id);
create trigger check_ext_nominations_touch_updated_at before update on public.check_ext_nominations for each row execute function public.touch_updated_at();
comment on table public.check_ext_nominations is '延長の回ごとのキャスト（裁定525-3・567-9・568-1〜3 の器・mig ①）。本数は増やさない（本数は名簿から）。バックの額は給与の計算で出す（プランの延長時のバック額×回の back_pct）';

-- ═══ F3 RLS（SELECT ポリシーだけ・書込ポリシーは作らない）＝check_lines と同じ伝票系の形（一般＋端末） ═══
alter table public.check_extensions enable row level security;
alter table public.check_ext_nominations enable row level security;

create policy check_extensions_select on public.check_extensions for select to authenticated
  using (((org_id = (select public.auth_org_id())) AND (((select public.auth_role()) = 'owner'::text) OR (store_id = (select public.auth_store_id()))) AND (((select public.auth_role()) = ANY (ARRAY['owner'::text, 'manager'::text])) OR (((select public.auth_role()) = 'staff'::text) AND (select public.auth_staff_can_register())) OR (((select public.auth_role()) = 'cast'::text) AND (select public.auth_cast_register_active()) AND auth_cast_check_allowed(check_id)))));
create policy check_extensions_select_kiosk on public.check_extensions for select to authenticated
  using (((store_id = (select public.auth_kiosk_register_store_id())) AND ((select public.auth_kiosk_operator()) IS NOT NULL)));

create policy check_ext_nominations_select on public.check_ext_nominations for select to authenticated
  using (((org_id = (select public.auth_org_id())) AND (((select public.auth_role()) = 'owner'::text) OR (store_id = (select public.auth_store_id()))) AND (((select public.auth_role()) = ANY (ARRAY['owner'::text, 'manager'::text])) OR (((select public.auth_role()) = 'staff'::text) AND (select public.auth_staff_can_register())) OR (((select public.auth_role()) = 'cast'::text) AND (select public.auth_cast_register_active()) AND auth_cast_check_allowed(check_id)))));
create policy check_ext_nominations_select_kiosk on public.check_ext_nominations for select to authenticated
  using (((store_id = (select public.auth_kiosk_register_store_id())) AND ((select public.auth_kiosk_operator()) IS NOT NULL)));

-- ═══ F4 grant（Supabase の既定の ALL を外す＝TRUNCATE は RLS が効かない・SELECT だけ戻す） ═══
revoke all on table public.check_extensions from public, anon, authenticated;
revoke all on table public.check_ext_nominations from public, anon, authenticated;
grant select on table public.check_extensions to authenticated;
grant select on table public.check_ext_nominations to authenticated;

commit;
