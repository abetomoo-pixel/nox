/*
 * verify:nox-0158 — mig0158（裁定312／315／316／317／319＋追補1・314 列・起票87・2026-09-29）: 繰り下げ（settle_period／deduct_period）・確定後の打刻修正の要対応・
 *   確定ガード（期間終了の翌営業日から）・送りベース額の白名単・レジ端末／打刻端末の読取・送り実費の本人発行／打刻端末発行・キープの明細行ひも付け。
 *   npm run verify:nox-0158（env: SUPABASE_DB_URL・seed:f0 済み）。f0 80 段目。Postgres 直結の 1 トランザクション内で JWT を emulate（fixtures-pgtx）→ 最後に ROLLBACK＝残留 0
 *   （fixture は自前＝tx 内で作り、ROLLBACK で消す。店設定・payroll_runs・advances・daily_pays・punches・punch_corrections・payroll_attentions・transport・kiosk 端末／セッション・
 *   cast_pin・seats・products・checks・bottle_keeps・audit はすべて tx 内）。
 *   手貼り前の突合（docs/tmp/q0929_ag_0158.mjs・51 段 NG 0・便 Z-3／Z-2b）の 51 段を、適用後の live に対する段として移植（便 AA-3 (3)）。
 *   適用前にしか成り立たない 7 段（s-1〜s-5・r-1・r-2）は同じ番号のまま「適用後の静的確認」「ROLLBACK 後の不変」に読み替えた。
 *
 *  (s) 収蔵 mig の sha256＝貼付版・不触 12 本の md5・新設 5 本／新表の存在・関数 288・単一トランザクション
 *  (m) 改稿 11 本＋新設 5 本の md5・proacl・署名・列・RLS／policy／grant
 *  (1) 裁定312: 支払済み期の前借り・日払いは翌月へ繰り下げ（翌月も支払済みなら 'paid period'）・daily_pays_of_run は settle_period で集計
 *  (2) 裁定315: 確定済み・支払済み期の打刻修正は通り、payroll_attentions に 1 行・一覧／解決の権限と監査
 *  (3) 裁定316: payroll_finalize は期末 < 今日の営業日 のときだけ通る（境界・リプレイ・ACL）
 *  (4) 裁定317: set_store_profile の okuri_base_amount（0〜99999 の整数）
 *  (5) 起票87: kiosk_register_state に okuri_mode／okuri_base_amount
 *  (6) 裁定319: transport_issue_self／kiosk_transport_issue（金額はサーバ側・idem＝打刻・10 分・支払済み期は拒否）
 *  (8) 裁定319 追補1: kiosk_punch_state（打刻端末のみ・2 キー）
 *  (7) 裁定314: bottle_keep_register の p_check_line_id・FK on delete set null
 *  (t) mig 末尾の検証 8 文　(r) ROLLBACK 後の md5／署名／proacl と行数の不変
 *  ★次の mig で関数・表の総数（288／79）や対象 16 本の md5 が変わったら、この suite の控えを同じ便で張り替える（grants／billing の pin と同列）。
 *  逆テスト（手動・1 回）: EXPECTED.adv_issue の先頭 1 文字を変える→0158(m-1) 赤・戻して緑。
 */
import { Client } from "pg";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { loadEnvOrExit } from "./fixtures-f0";
import { pgTx, type CallResult } from "./fixtures-pgtx";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
let pass = 0;
const fails: string[] = [];
function check(id: string, label: string, ok: boolean, detail: unknown = "") {
  if (ok) pass++; else fails.push(`0158(${id}) ${label}: ${(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)}`);
}
/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const MIG = "supabase/migrations/0158_settle_attention_okuri.sql";
const MIG_SHA256 = "7d2901359fd8fb24d075ae31da05e1e634284a48a465229b2cdd325d1fc82c6b"; // 貼付版（Agoora 手貼り 2026-09-29）
// md5（CR 除去・先頭 8 桁）＝0158 適用後の live（台帳 0158 適用欄・docs/NOX_課金ゲート対象_v1.md の控えと同値）
const EXPECTED: Record<string, string> = {
  adv_issue: "8113ba8e" /* ★税の束 0270（#135【重大】・日次の店は前借りを断る）: c21b0a8c→8113ba8e */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 確定済み・支払済みの月は次の確定していない月へ f25d845d→c21b0a8c */, adv_issue_bulk: "301cf3a2" /* ★税の束 0270: 88bfdc25→301cf3a2 */ /* ★0239c: 0e2044cc→88bfdc25 */, daily_pay_issue: "b1a91e7e" /* ★束 F（0291）: daily_pay_issue 7682a56c→b1a91e7e */ /* ★0239c・仮 0250（2026-11-28 21:34 CC が適用・後の 7 本）: 日払いも次の確定していない月へ 3e5628ad→d847d92f・途中払い「なし」の店は前払を断る d847d92f→7682a56c */ /* ★0188（31094062→3e5628ad・2026-10-29 手貼り＝区分・税率表・settlement は daily だけ）← ★0184（df0d58ff→31094062・2026-10-27 手貼り）← ★0172: p_kind（7e9d29d0→94f989f9）→★0175 v2: 6 引数＝上限の表（94f989f9→df0d58ff・便 ON-1） */, daily_pays_of_run: "37ff6ed0" /* ★0172: kind 別 3 列（b81e8659→37ff6ed0） */, punch_correction_request: "5e2d0b10" /* ★0272（束 S・280）: 本人の申請は店の設定 punch_correction_request が ON の店だけ 2588fd86→5e2d0b10 */, punch_correction_decide: "e5dc188e",
  punch_correction_apply: "f91d8764" /* ★便 2（0320 の open break・0321 の要対応の attend_before／after＝12/15 に本番に適用）: 857dd4cf→6f541e4a→f91d8764 */, payroll_finalize: "e123dc86" /* ★0265（起票255 の決め ウ・2026-12-02 10:22 CC が適用・入店日より前の打刻の柵）: e402804d→e123dc86 */, set_store_profile: "c171083f" /* ★0367（12/26 05:38:02 に CC が適用）: set_store_profile 1299f82f→c171083f */ /* ★束 F（0291）: set_store_profile d86db62f→1299f82f */ /* ★0233（2026-11-27 09:49 CC が適用・punch_methods に cast_kiosk）: facdb136→d86db62f */ /* ★0210 版 3（2026-11-25 22:39・first_visit_in_sales）: eced5fb3→facdb136 */ /* ★0201q（2026-11-18 手貼り・sales_basis・sales_back_default_off）: 3c9f035a→eced5fb3 */ /* ★0201o（2026-11-18 手貼り・reward_axis・kiosk_features の inventory／report・biz_type host）: 4b4135d4→3c9f035a */ /* ★0201f（2026-11-13・mynumber_retention_years）: d4f558b6→4b4135d4 */ /* ★0201g: bf90fe8f→d4f558b6 */ /* ★0201b（2026-11-12 手貼り）: 白名単から tax_inclusive_display／ar_enabled を外す f4347735→bf90fe8f */ /* ★0200（2026-11-10 手貼り）: cast_register_scope＋旧キーの削除 287f6800→f4347735 */ /* ★0199（2026-11-10 手貼り）: 白名単 +line_notify 607313c1→287f6800 */ /* ★0197（2026-11-06 手貼り）: 白名単 +3（punch_mode／register_window_before_min／register_window_after_min）b9d361eb→607313c1 */ /* ★0192（2026-11-02 手貼り）: b074a4bf→b9d361eb */ /* ★0191（2026-10-30 手貼り）: 白名単 +5（kind_back_rate／withholding_default_cast／withholding_default_staff／cash_float_default／settlement_close_day）← ★0190: +duty_gate（4cf860c3→e56d9253→b074a4bf） */ /* ★0187: 白名単 +pay_discount_base（ffc76412→4cf860c3・2026-10-29 手貼り）← ★0180: 白名単 +okuri_flat_tiers（23cd5573→ffc76412・2026-10-27 手貼り）← ★0175: 白名単 +26（45012c75→23cd5573・便 ON-1）←★0164: 白名単 +7 列側（4f2e9f82→2e7b4963）→★0172: 3 キー（2e7b4963→67e96c04）→★0173: 5 キー（67e96c04→45012c75・便 P173） */, kiosk_register_state: "5ff4a614" /* ★0196（2026-11-06 手貼り）: a4426533→5ff4a614＝checks に nominations */, bottle_keep_register: "bf199cd9" /* ★0253（2026-11-28 19:05 CC が適用・v3）: 監査に個人の値を書かない・匿名化済みは anonymized da32bac7→bf199cd9 */ /* ★0231（2026-11-28 12:36 CC 適用・先の 8 本）: 段階 2 の柵（assert_cast_register_level2）247b1089→da32bac7 */ /* ★0200（2026-11-10 手貼り）: 出勤中だけ（assert_on_duty）32270812→247b1089 */ /* ★0175 ★22: 11 引数 p_tag_label（6cce7d77→32270812・便 ON-1）←★0173（裁定392）: 10 引数 p_status（e9028559→6cce7d77・便 P173） */,
};
const EXPECTED_NEW: Record<string, string> = { payroll_attentions_of: "3721bf4e", payroll_attention_resolve: "01b27881", transport_issue_self: "b9b96b5d" /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 控除先の月（deduct_period）63a966ab→b9b96b5d */ /* ★0236d（2026-11-27 16:07 CC が適用・区分の額は送りが定額の店だけ）: be4c7cdd→63a966ab */ /* ★0177（便 ON-1） */, kiosk_transport_issue: "9941b919" /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 45886223→9941b919 */ /* ★0236d（2026-11-27 16:07 CC が適用）: 599162b4→45886223 */ /* ★0192（2026-11-02 手貼り）: d63097af→599162b4 */ /* ★0177（便 ON-1） */, kiosk_punch_state: "6e9f8bf1" /* ★0196（2026-11-06 手貼り）: 0ed80625→6e9f8bf1＝p_cast_id・day_rules */ /* ★0192（2026-11-02 手貼り）: 48300293→0ed80625 */ }; // ★0159（起票91）: kiosk_transport_issue のゲート行を v_org 形に＝76412c7e→08c5dbc3・★0161（裁定327）: payroll_attentions_of は run 未作成の open_punch を期間で拾う＝04d88b37→3721bf4e
const UNTOUCHED: Record<string, string> = {
  payroll_mark_paid: "409c9770", payroll_reopen: "80f042e4", transport_issue_bulk: "d5180a53" /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 件ごとに控除先の月 c5bec95a→d5180a53 */ /* ★0201u（2026-11-20 CC が適用・シフトの許可があるスタッフ）: d998fd83→c5bec95a */ /* ★0177 */, transport_issue: "c1b324d3" /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 3a9b8a0d→c1b324d3 */ /* ★0177 */, kiosk_punch: "863adbcc" /* ★0369（12/26 12:59:06 に CC が適用）: kiosk_punch 1c24f2e1→863adbcc */ /* ★0367（12/26 05:38:02 に CC が適用）: kiosk_punch b439f2cd→1c24f2e1 */ /* ★0198（2026-11-09 手貼り・★6 操作担当ゲート＋day_applied）: ad7bd94d→b439f2cd */ /* ★0196（2026-11-06 手貼り）: ffa49ad5→ad7bd94d＝5 引数 p_day_deductions */ /* ★0192（2026-11-02 手貼り）: f8fc23db→ffa49ad5 */ /* ★0191（2026-10-30 手貼り）: PIN 4〜6 桁（5a1d5f10→f8fc23db） */, punch_self: "0d9944f5" /* ★0201（2026-11-11 手貼り・自己申告を受けない・'use route'）: 74a22063→0d9944f5 */ /* ★0175（裁定398 打刻設定・7 引数） */,   // ★0161: 打刻 3 本は順序検査 1 行（kiosk_punch b31ff8fa→5a1d5f10・punch_self f2c9b923→952f18a4）
  punch_proxy: "16d6693b" /* ★0196（2026-11-06 手貼り）: bb59dc9a→16d6693b＝自店の staff も可 */ /* ★0175 */, okuri_today_summary: "8f315de1" /* ★0236d（2026-11-27 16:07 CC が適用・締めの前の窓の額も定額の店だけ区分の額＝記録と同じ式）: fee3087c→8f315de1 */ /* ★0180（e61e5dd9→d1b5ca84・2026-10-27 手貼り）→★0201v（d1b5ca84→fee3087c・2026-11-20 18:20:51 CC が適用＝締めかシフトの許可があるスタッフも読める） */, okuri_default_of: "65ac2719" /* ★0177 ★4 */, biz_date_of: "196c453f", period_bounds: "96e10e9a", audit_log_write: "182eba3a",   // ★0161: punch_proxy 83f2a99f→a760e1a4
};
const TOUCH = Object.keys(EXPECTED), NEW = Object.keys(EXPECTED_NEW), CTRL = Object.keys(UNTOUCHED);

async function main() {
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, statement_timeout: 180000 });
  await db.connect();
  const T = pgTx(db);
  const q = (s: string, p: unknown[] = []) => T.q<Row>(s, p);
  const one = (s: string, p: unknown[] = []) => T.one<Row>(s, p);
  const rowsOf = (r: CallResult): Row[] => (r.ok ? (r.rows as Row[]) : []);
  const err = T.errOf;
  const has = (r: CallResult, w: string) => !r.ok && r.err.includes(w);
  const as = T.as;
  const pg = async (s: string, p: unknown[] = []) => { await T.asPg(); return T.call(s, p); };
  const md5s = (names: string[]) => q("select proname p, left(md5(replace(prosrc, E'\\r', '')), 8) m, pg_get_function_identity_arguments(oid) a, pg_get_function_result(oid) rt, provolatile v, proacl::text acl from pg_proc where pronamespace='public'::regnamespace and proname = any($1) order by proname", [names]);
  try {
    const raw = fs.readFileSync(MIG);
    const sql = raw.toString("utf8").replace(/\r\n/g, "\n");
    const j = sql.lastIndexOf("\ncommit;\n");
    const bodySql = sql.slice(sql.indexOf("\nbegin;\n"), j);
    const tail = sql.slice(j + "\ncommit;\n".length);

    const before = await md5s([...TOUCH, ...NEW, ...CTRL]);
    const live0: Record<string, Row> = Object.fromEntries(before.map((r) => [r.p, r]));
    const A1 = await T.storeA1();
    const owner = await T.uidOf("ownerA"), mgr = await T.uidOf("managerA1"), castU = await T.uidOf("castA1a"), castU2 = await T.uidOf("castA1b"), mgrB = await T.uidOf("managerB1");
    const castA = await T.castOf(A1.id, castU.id), castB = await T.castOf(A1.id, castU2.id);
    const mgrMid = (await one("select id from public.memberships where user_id=$1 and store_id=$2 and is_active", [mgr.id, A1.id]))?.id as string | undefined;
    if (!castA || !castB || !mgrMid || !owner || !mgrB) throw new Error("fixture 解決失敗（seed:f0 を確認）");
    // ★2026-10-27: 件数は NOX-VERIFY の org に絞る（デモ／本番の操作が同時に走ると全体件数が動く＝fixture 残の判定に関係ない差で赤になる）
    const snapSql = `select (select count(*)::int from public.advances where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) adv, (select count(*)::int from public.daily_pays where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) dp, (select count(*)::int from public.transport where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) tr, (select count(*)::int from public.punches where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) pu,
      (select count(*)::int from public.punches where okuri and org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) puo, (select count(*)::int from public.punch_corrections where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) pc, (select count(*)::int from public.payroll_runs where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) runs, (select count(*)::int from public.payslips where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) ps,
      (select count(*)::int from public.payroll_attentions where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) att, (select count(*)::int from public.bottle_keeps where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) bk, (select count(*)::int from public.kiosk_devices where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) kd, (select count(*)::int from public.cast_pin where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) cp,
      (select count(*)::int from public.cast_tax_profiles where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) tp, (select count(*)::int from public.checks where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) ch, (select count(*)::int from public.seats where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) se, (select count(*)::int from public.products where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) pr,
      (select count(*)::int from public.audit_logs where org_id in (select id from public.orgs where name like 'NOX-VERIFY%')) au, (select settings_json::text from public.stores where id=$1) a1`;
    const snapBefore = JSON.stringify(await one(snapSql, [A1.id]));

    // ── (s) 静的（適用後）──
    check("s-1", "収蔵した mig の sha256＝貼付版（手貼りした本文と repo の本文が同じ）", createHash("sha256").update(raw).digest("hex") === MIG_SHA256, createHash("sha256").update(raw).digest("hex"));
    check("s-2", "不触 12 本の live md5＝控え", CTRL.every((n) => live0[n]?.m === UNTOUCHED[n]), CTRL.map((n) => `${n}:${live0[n]?.m}/${UNTOUCHED[n]}`).join(" "));
    // ★0165（裁定336・起票100・便 G2）: cast_sales_aggregate の CTE groups を materialized に（1 語）。本番適用 2026-10-08（時刻不明）＝e232dac8 の 1 値（過渡の 2 値許容は便 P165 で撤去）
    { const m = (await one("select left(md5(replace(prosrc, E'\r', '')), 8) m from pg_proc where proname='cast_sales_aggregate' and pronamespace='public'::regnamespace")).m as string;
      check("s-2b", "★0165 cast_sales_aggregate の md5＝34a0bf1e（groups as materialized・★0173 裁定393: 手数料行を除外（e232dac8→34a0bf1e・便 P173））", m === "3dafda96" /* ★0241g（2026-11-27 16:07 CC が適用・「全員で等分」は本指名と場内）: 8fb314c5→3dafda96 */ /* ★0175 ★3（裁定409 sales_split）: 34a0bf1e→8fb314c5（便 ON-1） */, m); }
    // ★0166（X-13-8・便 P166）: set_product_track_stock の md5 控え（本番適用 2026-10-08・時刻不明）
    { const m = (await one("select left(md5(replace(prosrc, E'\\r', '')), 8) m from pg_proc where proname='set_product_track_stock' and pronamespace='public'::regnamespace")).m as string;
      check("s-2c", "★0166 set_product_track_stock の md5＝594c5e98（ゲート内蔵・監査）", m === "594c5e98", m); }
    // ★0167（裁定337・便 P167）: set_cast_shift_request_mode の md5 控え（本番適用 2026-10-09 18:24 JST）
    { const m = (await one("select left(md5(replace(prosrc, E'\\r', '')), 8) m from pg_proc where proname='set_cast_shift_request_mode' and pronamespace='public'::regnamespace")).m as string;
      check("s-2d", "★0167 set_cast_shift_request_mode の md5＝ee7f7243（ゲート内蔵・監査・null＝店の既定）", m === "ee7f7243", m); }
    // ★0169（裁定341・便 P169）: check_set_nominations／check_close の改稿と check_nomination_rate_apply の md5 控え（本番適用 2026-10-13 11:34 JST）
    { const rows = await q("select proname, left(md5(replace(prosrc, E'\\r', '')), 8) m from pg_proc where pronamespace='public'::regnamespace and proname in ('check_set_nominations','check_close','check_nomination_rate_apply') order by proname");
      const md = Object.fromEntries(rows.map((r) => [r.proname as string, r.m as string]));
      check("s-2e", "★0169 check_set_nominations の md5＝97dd24bb（場内→本指名で prev_kind／kind_changed_at を記録・他の遷移は引継ぎ）", md.check_set_nominations === "feebf8c5" /* ★門 10（0315 が先払いを数えない形に作り直した・2026-12-13 03:04:01 に CC が適用）: 8aa94124→feebf8c5 */ /* ★0231（2026-11-28 12:36 CC 適用・先の 8 本）: 自分の卓の柵と段階 2 の柵 146426ba→8aa94124 */ /* ★0190（2026-10-30 適用）: 冒頭に assert_on_duty（757306ca→146426ba） */ /* ★0175: 97dd24bb→757306ca（便 ON-1） */, JSON.stringify(md));
      check("s-2f", "★0169 check_close の md5＝f94dc8c3（★0173 裁定392: 会計で pending キープ→active（69cf2a19→f94dc8c3・便 P173））", md.check_close === "1f6a7faf" /* ★門 7（0307 が check_close を作り直した＝先払いを数えない・12/12 15:20:17 に CC が適用）: c93f6fb4→1f6a7faf */ /* ★束 E-2（0285 F8・overstay unanswered）: d1d099b3→c93f6fb4 */ /* ★0243（e）・0247（2026-11-28 12:36 CC 適用・先の 8 本）: ドリンクバック OFF の店の按分 9f65552e→bc7c3c3e・段階の判定を auth_cast_order_only に bc7c3c3e→d1d099b3 */ /* ★0200（2026-11-10 手貼り）: 会計できる卓＋段階 2 の柵 982ce1ca→9f65552e */ /* ★0190（2026-10-30 適用）: 冒頭に assert_on_duty（f94dc8c3→982ce1ca） */, JSON.stringify(md));
      check("s-2g", "★0169 check_nomination_rate_apply の md5＝84f6f80e（店長以上・課金ゲート・open のみ・記録を消す・監査 note）", md.check_nomination_rate_apply === "84f6f80e", JSON.stringify(md)); }
    // ★0170（裁定343・便 W5-2b）: set_comp_plan 25 引数の md5 控え（本番適用 2026-10-13）＋comp_plans の列数（26→28＝slide_basis／slide_rank_ids）
    { const m = (await one("select left(md5(replace(prosrc, E'\r', '')), 8) m from pg_proc where proname='set_comp_plan' and pronamespace='public'::regnamespace")).m as string;
      check("s-2h", "★0174 set_comp_plan の md5＝21afb3f5（30 引数・末尾 p_slide_apply・0171 の 4fa34575 から 2026-10-16 本番適用で張替え＝便 P173）", m === "35bd14f3" /* ★0198（2026-11-09）: 33 引数（p_advance_loan_agreed）・agreed の列を書く: e9143f01→35bd14f3 */ /* ★0175 v2: 32 引数（21afb3f5→e9143f01・便 ON-1） */, m);
      const nc = (await one("select count(*)::int n from information_schema.columns where table_schema='public' and table_name='comp_plans'")).n as number;
      check("s-2i", "★0174 comp_plans の列数（数は式）（0171 の後に slide_apply・便 P173）", nc === 52 /* ★束 E（0278〜0282・2026-12-08 CC が適用）: +2（hon_ext_back・jonai_ext_back＝0278）: 50→52 */ /* ★0202f（2026-11-22 03:02）: +1（commission_tiers）: 49→50 */ /* ★0198（2026-11-09）: +2（advance_loan_agreed／advance_loan_agreed_at）: 47→49 */ /* ★0175 v2: +14 列（33→47・便 ON-1） */, String(nc)); }
    const fnCount0 = (await one("select count(*)::int n from pg_proc where pronamespace='public'::regnamespace")).n as number;
    check("s-3", "新設 5 本が存在・payroll_attentions が存在・関数の数（数は式）（★0159 で +2・★0160 で +7−1・★0161 で +1・★0162 で +5・★0163 で +1・★0166 で +1・★0167 で +1・★0169 で +1・★0171 で +2＝set_store_norm_axes／get_cast_sales_rank）", NEW.every((n) => !!live0[n]) && (await one("select to_regclass('public.payroll_attentions')::text r")).r !== null && fnCount0 === 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */ /* ★0201c／h／e（2026-11-12）: 431→440 */ /* ★0201（2026-11-11 手貼り・+4）: 427→431 */ /* ★0200（2026-11-10 手貼り） */ /* ★0198（2026-11-09 手貼り・+3＝cast_loan_grant／cast_loan_repay／cast_day_applied_of・作り直し 4 本は ±0）: 419→422 */ /* ★0197（2026-11-06・+1＝register_day_grant_set・作り直し 2 本は ±0）: 418→419 */ /* ★0196（2026-11-06・+2＝kiosk_person_claim／kiosk_person_end）: 416→418 */ /* ★0195（2026-11-05・+6＝cast_day_deductions_set／deduction_rule_cast_set／deduction_rule_casts_get／line_link_block／line_link_remove／staff_allowances_set・set_deduction は 10 引数に作り直し±0・staff_attendance_confirm ±0）: 410→416 */ /* ★0194（2026-11-04・+1 kiosk_stock_levels・staff_attendance_confirm は作り直し±0）: 409→410 */ /* ★0193（2026-11-04・+6）: 403→409 */ /* ★0192（2026-11-02 適用・+9 関数）: 394→403 */ /* ★0191 +1（2026-10-30 手貼り）: 393→394 ← ★0190 +7（2026-10-30 適用）: 386→393 */ /* ★0188 +2（2026-10-29）: 384→386 */ /* ★0187 +2（ext_menu_build／ext_menu_pick・2026-10-29 手貼り）: 382→384 ← ★0183 +6・0186 +5（2026-10-27 手貼り）: 371→382 ← ★0185 +3・0180 +1（2026-10-27 手貼り）: 367→371 ← ★0175 v2 +30・0176 +23（便 ON-1: 314→367）←★0173／0174（便 P173）: 311→314＝check_set_ext_rule／kiosk_staff_list／staff_punch */, `fn ${fnCount0}`);
    const colsOf = async (): Promise<Record<string, number>> => Object.fromEntries((await q("select table_name t, count(*)::int n from information_schema.columns where table_schema='public' and table_name in ('daily_pays','bottle_keeps','advances','transport','payroll_attentions') group by 1")).map((r) => [r.t, r.n]));
    const c0 = await colsOf();
    check("s-4", "0158 が列を足していない表は不変: advances・transport（列の数は式）", c0.advances === 19 /* ★0198（2026-11-09）: +3（ack_method／ack_at／ack_by）: 16→19 */ && c0.transport === 17 /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: +deduct_period（控除先の月）16→17 */ /* ★0177 +mode（便 ON-1） */, c0);
    check("s-5", "単一トランザクション（begin／commit 各 1）・本体に 'period finalized' の raise なし・'period not ended' あり", (sql.match(/^begin;$/gm) ?? []).length === 1 && (sql.match(/^commit;$/gm) ?? []).length === 1 && !/raise exception 'period finalized'/.test(bodySql) && /raise exception 'period not ended'/.test(bodySql));

    // ── (m) md5／署名／proacl／列 ──
    check("m-1", "改稿 11 本の md5＝控え（各 1 定義）", TOUCH.every((n) => live0[n]?.m === EXPECTED[n]) && before.filter((r) => TOUCH.includes(r.p)).length === 11, TOUCH.map((n) => `${n}:${live0[n]?.m}/${EXPECTED[n]}`).join(" "));
    check("m-2", "新設 5 本の md5＝控え", NEW.every((n) => live0[n]?.m === EXPECTED_NEW[n]), NEW.map((n) => `${n}:${live0[n]?.m}/${EXPECTED_NEW[n]}`).join(" "));
    check("m-3", "対象 28 本（改稿 11＋新設 5＋不触 12）は各 1 定義（同名の多重定義なし）", before.length === 28, String(before.length));
    const AUTHED = "{postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}";
    check("m-4", "proacl: 新設 5 本＋公開 9 本＝authenticated+service_role・punch_correction_apply＝postgres のみ・payroll_finalize＝service_role のみ・anon なし",
      [...NEW, ...TOUCH.filter((n) => !["punch_correction_apply", "payroll_finalize"].includes(n))].every((n) => live0[n]?.acl === AUTHED) && live0.punch_correction_apply?.acl === "{postgres=X/postgres}"
      && live0.payroll_finalize?.acl === "{postgres=X/postgres,service_role=X/postgres}" && before.every((r) => !/anon/.test(r.acl ?? "")), before.filter((r) => [...NEW, ...TOUCH].includes(r.p)).map((r) => `${r.p}:${r.acl}`).join(" "));
    check("m-5", "署名・揮発性: payroll_attentions_of(p_run_id uuid) TABLE 8 列 STABLE／resolve(p_id uuid, p_reason text) uuid／transport_issue_self(p_punch_id uuid) uuid／kiosk_transport_issue(p_punch_id uuid) uuid／kiosk_punch_state(p_cast_id uuid DEFAULT NULL) jsonb STABLE（★0196）",
      live0.payroll_attentions_of.a === "p_run_id uuid" && live0.payroll_attentions_of.v === "s" && (String(live0.payroll_attentions_of.rt).match(/,/g) ?? []).length === 7
      && live0.payroll_attention_resolve.a === "p_id uuid, p_reason text" && live0.payroll_attention_resolve.rt === "uuid" && live0.transport_issue_self.a === "p_punch_id uuid" && live0.transport_issue_self.rt === "uuid"
      && live0.kiosk_transport_issue.a === "p_punch_id uuid" && live0.kiosk_transport_issue.rt === "uuid" && live0.kiosk_punch_state.a === "p_cast_id uuid" /* ★0196（2026-11-06）: 0 引数→p_cast_id default null */ && live0.kiosk_punch_state.rt === "jsonb" && live0.kiosk_punch_state.v === "s",
      NEW.map((n) => [n, live0[n].a, String(live0[n].rt).slice(0, 40), live0[n].v]));
    const nn1 = (await one("select is_nullable n from information_schema.columns where table_schema='public' and table_name='transport' and column_name='created_by'")).n;
    check("m-6", "列・表（数は式）: daily_pays（+settle_period・★0172 +kind）・bottle_keeps（+check_line_id）・payroll_attentions・transport.created_by null 可", c0.daily_pays === 24 /* ★0291（束 F・門 3 2026-12-10 13:22:04 適用）: 17→24＝列 7 つ（0291 の検証の「daily_pays の列 24」と同じ・束の数の pin に入っていなかった） */ /* ★0175 v2: +cancelled 3（便 ON-1） */ && c0.bottle_keeps === 17 /* ★0175 ★22: +tag_label */ && c0.payroll_attentions === 10 && nn1 === "YES", { c0, nn1 });
    const pols = await q("select tablename, policyname, cmd, roles::text r from pg_policies where schemaname='public' and tablename='payroll_attentions'");
    const grants = await q("select grantee, string_agg(privilege_type, ',' order by privilege_type) pr from information_schema.role_table_grants where table_schema='public' and table_name='payroll_attentions' and grantee in ('anon','authenticated','PUBLIC') group by 1");
    const rls = (await one("select relrowsecurity r from pg_class where oid='public.payroll_attentions'::regclass")).r;
    check("m-7", "payroll_attentions: RLS 有効・policy 1（select）・grant authenticated=SELECT のみ・anon なし", rls === true && pols.length === 1 && pols[0].cmd === "SELECT" && grants.length === 1 && grants[0].grantee === "authenticated" && grants[0].pr === "SELECT", { rls, pols, grants });

    await db.query("begin");
    try {
      // ── fixture（postgres・tx 内）──
      const bizToday = (await one("select public.biz_date_of($1, now())::text d", [A1.id])).d as string;
      const curP = bizToday.slice(0, 7);
      // 他 suite・実機の残りに依存しない（tx 内で片付ける＝ROLLBACK で戻る）
      await q("delete from public.payroll_attentions where store_id=$1", [A1.id]);
      await q("update public.punches set okuri = false where store_id=$1 and okuri", [A1.id]);
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"daily\"}'::jsonb where id=$1", [A1.id]); // ★0188（裁定434 ④）: 日次精算（settlement＝既定の p_kind）は daily の店だけ＝A1 を daily に（tx 内＝ROLLBACK で戻る）
      /** 期の run を用意する（あれば status だけ合わせる・無ければ作る） */
      const runOf = async (period: string, status: string): Promise<string> => {
        const ex = await one("select id from public.payroll_runs where store_id=$1 and period=$2", [A1.id, period]);
        if (ex) { await q("update public.payroll_runs set status=$2 where id=$1", [ex.id, status]); return ex.id as string; }
        return (await one("insert into public.payroll_runs (org_id, store_id, period, status, created_by) values ($1,$2,$3,$4,$5) returning id", [A1.org_id, A1.id, period, status, owner.id])).id as string;
      };
      await q("update public.stores set settings_json = jsonb_set(coalesce(settings_json,'{}'::jsonb), '{okuri_mode}', '\"actual\"'::jsonb, true) - 'okuri_base_amount' where id=$1", [A1.id]);
      await q("delete from public.cast_tax_profiles where cast_id=$1", [castA]);
      const R03 = await runOf("2031-03", "paid");    // 支払済み（★1 の当月・★2 の確定後）
      const R04 = await runOf("2031-04", "draft");   // 翌月（draft）

      // ── ★1 裁定312 ──
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"monthly\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270（#135【重大】）: 日次の店は前借り（貸付）を断る＝adv_issue／adv_issue_bulk は月次の店の間に呼び、日払い（daily_pay_issue）の前に日次へ戻す
      const a1 = await as(mgr, "select public.adv_issue($1,$2,5000,'2031-03-15',null) id", [A1.id, castA]);
      const a1id = rowsOf(a1)[0]?.id as string | undefined;
      const a1row = a1id ? await one("select deduct_period, advanced_on::text d, status from public.advances where id=$1", [a1id]) : null;
      const a1au = a1id ? await one("select after_json from public.audit_logs where action='adv_issue' and target=$1", [`advances:${a1id}`]) : null;
      check("1-1", "★paid 期（2031-03）に adv_issue → 発行可・deduct_period＝翌月 2031-04・audit に carried_to・戻りは uuid のまま", a1.ok && a1row?.deduct_period === "2031-04" && a1row?.d === "2031-03-15" && a1row?.status === "open" && a1au?.after_json?.carried_to === "2031-04" && /^[0-9a-f-]{36}$/.test(a1id ?? ""), err(a1) + JSON.stringify(a1row));
      const ab = await as(mgr, "select public.adv_issue_bulk($1,$2::jsonb,gen_random_uuid()) ids", [A1.id, JSON.stringify([{ cast_id: castA, amount: 3000, date: "2031-03-20" }, { cast_id: castB, amount: 2000, date: "2031-04-02" }])]);
      const abRows = ab.ok ? await q("select cast_id, deduct_period, advanced_on::text d from public.advances where id = any($1) order by advanced_on", [rowsOf(ab)[0].ids]) : [];
      check("1-2", "adv_issue_bulk: paid 期の件は deduct_period＝2031-04・draft 期の件は null（件ごとに判定）", ab.ok && abRows.length === 2 && abRows[0].deduct_period === "2031-04" && abRows[1].deduct_period === null, err(ab) + JSON.stringify(abRows));
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"daily\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270: 日払いの段の前に日次へ戻す
      const idem1 = (await one("select gen_random_uuid() u")).u;
      const d1 = await as(mgr, "select public.daily_pay_issue($1,'2031-03-15',10000,$2) r", [castA, idem1]);
      const d1r: Row = rowsOf(d1)[0]?.r ?? {};
      const d1row = d1.ok ? await one("select settle_period, biz_date::text d, withholding, net from public.daily_pays where id=$1", [d1r.id]) : null;
      check("1-3", "★paid 期に daily_pay_issue → settle_period＝2031-04・戻り jsonb に settle_period／carried_to＝2031-04・源泉 510 は不変", d1.ok && d1r.settle_period === "2031-04" && d1r.carried_to === "2031-04" && d1r.replay === false && d1row?.settle_period === "2031-04" && d1row?.withholding === 510 && d1row?.net === 9490, err(d1) + JSON.stringify([d1r, d1row]));
      const d1b = await as(mgr, "select public.daily_pay_issue($1,'2031-03-15',10000,$2) r", [castA, idem1]);
      const d1br: Row = rowsOf(d1b)[0]?.r ?? {};
      check("1-4", "同キー再送: replay true・同じ id・carried_to＝2031-04（行は 1 のまま）", d1b.ok && d1br.replay === true && d1br.id === d1r.id && d1br.carried_to === "2031-04" && (await one("select count(*)::int n from public.daily_pays where idem_key=$1", [idem1])).n === 1, err(d1b) + JSON.stringify(d1br));
      const d2 = await as(mgr, "select public.daily_pay_issue($1,'2031-04-05',8000,gen_random_uuid()) r", [castA]);
      const d2r: Row = rowsOf(d2)[0]?.r ?? {};
      check("1-5", "支払済みでない期（2031-04）の日払い: settle_period＝2031-04・carried_to null", d2.ok && d2r.settle_period === "2031-04" && d2r.carried_to === null, err(d2) + JSON.stringify(d2r));
      const of04 = await as(mgr, "select * from public.daily_pays_of_run($1)", [R04]);
      const of03 = await as(mgr, "select * from public.daily_pays_of_run($1)", [R03]);
      const o4 = rowsOf(of04);
      check("1-6", "★daily_pays_of_run は settle_period で集計: 2031-04 の run＝castA 2 件 18,000・源泉 816／2031-03 の run＝0 行（繰り下げた分は当月に出ない）",
        of04.ok && o4.length === 1 && o4[0].cast_id === castA && o4[0].paid_total === 18000 && o4[0].withholding_total === 510 + 306 && o4[0].n === 2 && of03.ok && rowsOf(of03).length === 0, err(of04) + JSON.stringify([o4, rowsOf(of03)]));
      await q("insert into public.daily_pays (org_id, store_id, cast_id, biz_date, gross, withholding, withholding_category, net, paid_by, idem_key) values ($1,$2,$3,'2031-04-10',5000,0,'委託',5000,$4,gen_random_uuid())", [A1.org_id, A1.id, castB, mgr.id]);
      const of04b = await as(owner, "select * from public.daily_pays_of_run($1) order by paid_total", [R04]);
      check("1-7", "settle_period null の行（直 insert）は biz_date の月に帰属＝2031-04 の run に castB 5,000 が乗る", of04b.ok && rowsOf(of04b).length === 2 && rowsOf(of04b).some((r) => r.cast_id === castB && r.paid_total === 5000), err(of04b) + JSON.stringify(rowsOf(of04b)));
      await q("update public.payroll_runs set status='paid' where id=$1", [R04]);
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"monthly\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270: 前借りは月次の店の間に
      const a2 = await as(mgr, "select public.adv_issue($1,$2,5000,'2031-03-16',null) id", [A1.id, castA]);
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"daily\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270: 日払いの前に日次へ
      const d3 = await as(mgr, "select public.daily_pay_issue($1,'2031-03-16',10000,gen_random_uuid()) r", [castA]);
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"monthly\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270: 一括の前借りは月次の店の間に
      const ab2 = await as(mgr, "select public.adv_issue_bulk($1,$2::jsonb,gen_random_uuid()) ids", [A1.id, JSON.stringify([{ cast_id: castA, amount: 3000, date: "2031-03-21" }])]);
      await q("update public.stores set settings_json = coalesce(settings_json,'{}'::jsonb) || '{\"settlement_cycle\":\"daily\"}'::jsonb where id=$1", [A1.id]); // ★税の束 0270: 後ろの日払いの段のために日次へ戻す
      // ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 翌月も支払済みでも断らない＝次の「確定していない月」（2031-05＝この時点で run なし）へ繰り下げる（前は 3 本とも 'paid period'）
      const a2row = a2.ok ? await one("select deduct_period from public.advances where id=$1", [rowsOf(a2)[0]?.id]) : null;
      const d3r: Row = rowsOf(d3)[0]?.r ?? {};
      const ab2Rows = ab2.ok ? await q("select deduct_period from public.advances where id = any($1)", [rowsOf(ab2)[0].ids]) : [];
      check("1-8", "★0239c: 翌月も paid → 断らずに次の確定していない月（2031-05）へ（adv_issue／adv_issue_bulk の deduct_period・daily_pay_issue の settle_period／carried_to）", a2.ok && a2row?.deduct_period === "2031-05" && d3.ok && d3r.settle_period === "2031-05" && d3r.carried_to === "2031-05" && ab2.ok && ab2Rows.length === 1 && ab2Rows[0].deduct_period === "2031-05", [err(a2), err(d3), err(ab2)].join(" / ") + JSON.stringify([a2row, d3r, ab2Rows]));
      const d4 = await as(castU, "select public.daily_pay_issue($1,'2031-05-01',10000,gen_random_uuid()) r", [castA]);
      const a3 = await as(castU, "select public.adv_issue($1,$2,5000,'2031-05-01',null) id", [A1.id, castA]);
      check("1-9", "権限は不変: cast は adv_issue／daily_pay_issue とも forbidden", has(d4, "forbidden") && has(a3, "forbidden"), [err(d4), err(a3)].join(" / "));
      await q("update public.payroll_runs set status='draft' where id=$1", [R04]);

      // ── ★2 裁定315 ──
      const attN = async () => (await one("select count(*)::int n from public.payroll_attentions where store_id=$1", [A1.id])).n as number;
      const attRows = () => q("select run_id, cast_id, kind, detail, resolved_at from public.payroll_attentions where store_id=$1 order by created_at, id", [A1.id]);
      const at0 = await attN();
      const pc1 = await as(mgr, "select public.punch_correction_request($1,null,'2031-03-10','in','2031-03-10T20:00:00+09:00','確定後の修正') id", [castA]);
      const pc1id = rowsOf(pc1)[0]?.id ?? null;
      const pc1row = pc1id ? await one("select decision, punch_id from public.punch_corrections where id=$1", [pc1id]) : null;
      const at1 = await attRows();
      check("2-1", "★支払済み期（2031-03）の打刻修正（manager＝申請＝確定）: 'period finalized' で拒否されず apply 成功・punches に反映・attentions 1 行（run＝2031-03・kind post_finalize_punch・detail に after／punch_id／correction_id）",
        pc1.ok && pc1row?.decision === "approved" && !!pc1row?.punch_id && at0 === 0 && at1.length === 1 && at1[0].run_id === R03 && at1[0].cast_id === castA && at1[0].kind === "post_finalize_punch"
        && at1[0].detail.before === null && !!at1[0].detail.after && at1[0].detail.punch_id === pc1row.punch_id && at1[0].detail.correction_id === pc1id && at1[0].detail.biz_date === "2031-03-10" && at1[0].detail.punch_kind === "in" && at1[0].resolved_at === null, err(pc1) + JSON.stringify(at1));
      await q("update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || '{\"punch_correction_request\":\"on\"}'::jsonb where id=$1", [A1.id]); // ★0272（280）: 本人の申請は ON の店だけ（取引の中＝ROLLBACK で戻る）
      const pc2 = await as(castU, "select public.punch_correction_request($1,null,'2031-03-11','out','2031-03-12T02:00:00+09:00','打刻忘れ') id", [castA]);
      const pc2id = rowsOf(pc2)[0]?.id ?? null;
      const atMid = await attN();
      const dcd = await as(mgr, "select public.punch_correction_decide($1,true,null) id", [pc2id]);
      const at2 = await attRows();
      check("2-2", "cast 本人の申請（pending）は attentions を増やさない → manager の承認で +1（計 2）・'period finalized' なし", pc2.ok && atMid === 1 && dcd.ok && at2.length === 2 && at2.some((r) => r.detail.correction_id === pc2id && r.detail.punch_kind === "out"), [err(pc2), err(dcd)].join(" / ") + JSON.stringify(at2));
      const pc3 = await as(mgr, "select public.punch_correction_request($1,null,'2031-04-03','in','2031-04-03T20:00:00+09:00','draft 期') id", [castA]);
      const pc4 = await as(mgr, "select public.punch_correction_request($1,null,'2031-06-03','in','2031-06-03T20:00:00+09:00','run なし') id", [castA]);
      check("2-3", "draft の期・run の無い期の打刻修正は attentions を増やさない（計 2 のまま）", pc3.ok && pc4.ok && (await attN()) === 2, [err(pc3), err(pc4)].join(" / "));
      const upd = await as(mgr, "select public.punch_correction_request($1,$2,'2031-03-10','in','2031-03-10T20:30:00+09:00','時刻の訂正') id", [castA, pc1row?.punch_id]);
      const at3 = await attRows();
      check("2-4", "既存打刻の update（確定後）: detail.before／after の両方が入る（計 3）", upd.ok && at3.length === 3 && at3.some((r) => !!r.detail.before && !!r.detail.after && r.detail.punch_id === pc1row?.punch_id), err(upd) + JSON.stringify(at3.map((r) => r.detail)));
      const ofM = await as(mgr, "select id, cast_id, cast_name, kind, resolved_at from public.payroll_attentions_of($1)", [R03]);
      const ofO = await as(owner, "select id from public.payroll_attentions_of($1)", [R03]);
      const ofC = await as(castU, "select id from public.payroll_attentions_of($1)", [R03]);
      const ofB = await as(mgrB, "select id from public.payroll_attentions_of($1)", [R03]);
      check("2-5", "payroll_attentions_of: manager／owner＝3 行（cast_name つき）・cast forbidden・他 org の manager forbidden", ofM.ok && rowsOf(ofM).length === 3 && rowsOf(ofM).every((r) => !!r.cast_name) && ofO.ok && rowsOf(ofO).length === 3 && has(ofC, "forbidden") && has(ofB, "forbidden"), [err(ofM), err(ofC), err(ofB)].join(" / "));
      const selC = await as(castU, "select count(*)::int n from public.payroll_attentions where store_id=$1", [A1.id]);
      const selM = await as(mgr, "select count(*)::int n from public.payroll_attentions where store_id=$1", [A1.id]);
      const insM = await as(mgr, "insert into public.payroll_attentions (org_id, store_id, cast_id, run_id, kind) values ($1,$2,$3,$4,'post_finalize_punch')", [A1.org_id, A1.id, castA, R03]);
      check("2-6", "RLS／grant: cast の直 SELECT＝0 行・manager＝3 行・authenticated の直 INSERT は permission denied", selC.ok && rowsOf(selC)[0].n === 0 && selM.ok && rowsOf(selM)[0].n === 3 && has(insM, "permission denied"), [JSON.stringify(rowsOf(selC)), JSON.stringify(rowsOf(selM)), err(insM)].join(" / "));
      const tgt = rowsOf(ofM)[0]?.id ?? null;
      const auN = async () => (await one("select count(*)::int n from public.audit_logs where action='payroll_attention_resolve' and at >= now()")).n as number;
      const au0 = await auN();
      const rs1 = await as(mgr, "select public.payroll_attention_resolve($1,'翌期の調整で対応') id", [tgt]);
      const rsRow = tgt ? await one("select resolved_at, resolved_by from public.payroll_attentions where id=$1", [tgt]) : null;
      const rsAu = await q("select reason, (before_json->>'resolved_at') b, (after_json->>'resolved_at') a from public.audit_logs where action='payroll_attention_resolve' and target=$1 and at >= now()", [`payroll_attentions:${tgt}`]);
      const rs2 = await as(mgr, "select public.payroll_attention_resolve($1,null) id", [tgt]);
      const au1 = await auN();
      const rsC = await as(castU, "select public.payroll_attention_resolve($1,null) id", [rowsOf(ofM)[1]?.id]);
      const rsB = await as(mgrB, "select public.payroll_attention_resolve($1,null) id", [rowsOf(ofM)[1]?.id]);
      const rsN = await as(mgr, "select public.payroll_attention_resolve(gen_random_uuid(),null) id");
      check("2-7", "resolve: manager＝resolved_at／resolved_by・audit 1（reason つき）・再送は同 id で audit 増えず・cast／他 org forbidden・存在しない id は not_found",
        rs1.ok && !!rsRow?.resolved_at && rsRow?.resolved_by === mgr.id && rsAu.length === 1 && rsAu[0].reason === "翌期の調整で対応" && rsAu[0].b === null && !!rsAu[0].a && rs2.ok && rowsOf(rs2)[0].id === tgt && au1 - au0 === 1
        && has(rsC, "forbidden") && has(rsB, "forbidden") && has(rsN, "not_found"), [err(rs1), err(rs2), err(rsC), err(rsB), err(rsN)].join(" / ") + JSON.stringify(rsAu));

      // ── ★3 裁定316（実在の期と衝突しないよう未来の期の run を使い、終了済みは凍結値 period_start／period_end で表す）──
      const Rfut = await runOf("2031-05", "draft");   // 凍結値なし＝period_bounds（2031-05-31）>= 今日の営業日
      const Rend = await runOf("2031-06", "draft");   // 凍結値＝今日の営業日の前月（終了済み）
      await q("update public.payroll_runs set period_start = (date_trunc('month', $2::date) - interval '1 month')::date, period_end = (date_trunc('month', $2::date) - interval '1 day')::date, finalize_idem_key = null where id=$1", [Rend, bizToday]);
      await q("update public.payroll_runs set period_start = null, period_end = null, finalize_idem_key = null where id=$1", [Rfut]);
      const psOf = (c: string) => JSON.stringify([{ cast_id: c, net: 1000, breakdown: { pay: { gross: 1000 }, extras: [] } }]);
      const f1 = await pg("select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n", [A1.org_id, owner.id, Rfut, psOf(castA)]);
      check("3-1", `★終わっていない期（期末 >= 今日の営業日 ${bizToday}）の payroll_finalize → raise 'period not ended'・run は draft のまま・payslips 0`, has(f1, "period not ended") && (await one("select status from public.payroll_runs where id=$1", [Rfut])).status === "draft" && (await one("select count(*)::int n from public.payslips where run_id=$1", [Rfut])).n === 0, err(f1));
      const idemF = (await one("select gen_random_uuid() u")).u;
      const f2 = await pg("select public.payroll_finalize($1,$2,$3,$4,$5::jsonb) n", [A1.org_id, owner.id, Rend, idemF, psOf(castA)]);
      const f2b = await pg("select public.payroll_finalize($1,$2,$3,$4,$5::jsonb) n", [A1.org_id, owner.id, Rend, idemF, psOf(castA)]);
      check("3-2", "★終了した期（期末＝前月末）の payroll_finalize → 成功（1 名）・同キー再送は 1 を返す（リプレイ）", f2.ok && rowsOf(f2)[0].n === 1 && f2b.ok && rowsOf(f2b)[0].n === 1 && (await one("select status from public.payroll_runs where id=$1", [Rend])).status === "finalized", [err(f2), err(f2b)].join(" / "));
      await q("update public.payroll_runs set period_start = '2000-01-01', period_end = $2::date where id=$1", [Rend, bizToday]); // 確定が通ると凍結値は本来の月初・月末（2031-06）に上書きされる＝period_end >= period_start の CHECK を満たすよう start も置く
      await q("update public.payroll_runs set status='draft', finalize_idem_key=null where id=$1", [Rend]);
      const f3 = await pg("select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n", [A1.org_id, owner.id, Rend, psOf(castA)]);
      await q("update public.payroll_runs set period_start = '2000-01-01', period_end = ($2::date - 1) where id=$1", [Rend, bizToday]);
      const f4 = await pg("select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n", [A1.org_id, owner.id, Rend, psOf(castA)]);
      check("3-3", "境界: 凍結 period_end＝今日の営業日 → 'period not ended'／period_end＝今日−1（終了の翌営業日）→ 成功", has(f3, "period not ended") && f4.ok && rowsOf(f4)[0].n === 1, [err(f3), err(f4)].join(" / "));
      const f5 = await as(mgr, "select public.payroll_finalize($1,$2,$3,gen_random_uuid(),$4::jsonb) n", [A1.org_id, owner.id, Rfut, psOf(castA)]);
      check("3-4", "payroll_finalize は authenticated から permission denied のまま・payroll_mark_paid は不触（409c9770）", has(f5, "permission denied") && live0.payroll_mark_paid?.m === "409c9770", err(f5) + " " + live0.payroll_mark_paid?.m);

      // ── ★4 裁定317 ──
      const s1 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": 1500}'::jsonb)", [A1.id]);
      const s1v = await one("select settings_json->'okuri_base_amount' v, jsonb_typeof(settings_json->'okuri_base_amount') t from public.stores where id=$1", [A1.id]);
      const s1au = await q("select before_json, after_json from public.audit_logs where action='set_store_profile' and at >= now() and after_json ? 'okuri_base_amount'");
      const s2 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": 100000}'::jsonb)", [A1.id]);
      const s3 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": \"1500\"}'::jsonb)", [A1.id]);
      const s4 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": 1500.5}'::jsonb)", [A1.id]);
      const s5 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": -1}'::jsonb)", [A1.id]);
      const s6 = await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": 99999}'::jsonb)", [A1.id]);
      const s7 = await as(owner, "select public.set_store_profile($1, '{\"okuri_bogus\": 1}'::jsonb)", [A1.id]);
      check("4-1", "★白名単 set: okuri_base_amount 1500（number で保存・audit before 0→after 1500）・99999 可・100000／-1／小数は 'bad okuri_base_amount'・文字列は 'bad type'・白名単外のキーは拒否のまま",
        s1.ok && s1v.v === 1500 && s1v.t === "number" && s1au.length === 1 && s1au[0].before_json.okuri_base_amount === 0 && s1au[0].after_json.okuri_base_amount === 1500
        && has(s2, "bad okuri_base_amount") && has(s3, "bad type") && has(s4, "bad okuri_base_amount") && has(s5, "bad okuri_base_amount") && s6.ok && !s7.ok, [err(s1), err(s2), err(s3), err(s4), err(s5), err(s6), err(s7)].join(" / ") + JSON.stringify(s1au));
      const s8 = await as(mgr, "select public.set_store_profile($1, '{\"okuri_base_amount\": 1500}'::jsonb)", [A1.id]);
      await as(owner, "select public.set_store_profile($1, '{\"okuri_base_amount\": 1500}'::jsonb)", [A1.id]);
      check("4-2", "権限は不変: manager の set_store_profile は従来どおりの判定（拒否するなら forbidden）", s8.ok || /forbidden/.test(err(s8)), err(s8));

      // ── ★5 起票87 ──
      const regUid = (await one("select gen_random_uuid() u")).u as string;
      const dev = (await one("insert into public.kiosk_devices (org_id, store_id, auth_user_id, label, is_active, purpose) values ($1,$2,$3,'v0158-register',true,'register') returning id", [A1.org_id, A1.id, regUid])).id;
      await q("insert into public.kiosk_sessions (org_id, store_id, device_id, membership_id, operator_user_id) values ($1,$2,$3,$4,$5)", [A1.org_id, A1.id, dev, mgrMid, mgr.id]);
      const k1 = await as({ auth_user_id: regUid }, "select public.kiosk_register_state() s");
      const k1s: Row = rowsOf(k1)[0]?.s ?? {};
      await q("update public.stores set settings_json = settings_json - 'okuri_mode' - 'okuri_base_amount' where id=$1", [A1.id]);
      const k2 = await as({ auth_user_id: regUid }, "select public.kiosk_register_state() s");
      const k2s: Row = rowsOf(k2)[0]?.s ?? {};
      await q("update public.stores set settings_json = jsonb_set(jsonb_set(settings_json, '{okuri_mode}', '\"actual\"'::jsonb, true), '{okuri_base_amount}', '1500'::jsonb, true) where id=$1", [A1.id]);
      const k3 = await as(mgr, "select public.kiosk_register_state() s");
      check("5-1", "★kiosk_register_state: okuri_mode 'actual'・okuri_base_amount 1500／未設定は 'flat'・null／ar_enabled・seats・products・casts・checks のキーは残る（計 8 キー）・kiosk 以外は forbidden",
        k1.ok && k1s.okuri_mode === "actual" && k1s.okuri_base_amount === 1500 && k2.ok && k2s.okuri_mode === "flat" && k2s.okuri_base_amount === null
        && JSON.stringify(Object.keys(k1s).sort()) === JSON.stringify(["ar_enabled", "casts", "categories", "checks", "okuri_base_amount", "okuri_mode", "products", "seats"]) && Array.isArray(k1s.seats) && has(k3, "forbidden"), [err(k1), err(k3)].join(" / ") + JSON.stringify(Object.keys(k1s)));

      // ── ★6 裁定319 ──
      const Rcur = await runOf(curP, "draft");
      // ★0161（裁定327）: 打刻は順序検査つき＝out は当日営業日に未閉鎖の in が要る・同一営業日の再出勤は RPC では 'already out'。
      //   当日の状態を tx 内で空にし、out の前に in を置く。2 度目以降の out は直 insert の in で開き直す（reopen）。okuri の意味と summary の件数は不変。
      await q("delete from public.punches where cast_id = any($1) and punched_at >= now() - interval '2 days'", [[castA, castB]]);
      // ★教訓98（便 M4 の f0 run2 で赤）: 同一 tx 内は now() が固定＝直 insert の in と RPC の out が同時刻になり「最終打刻」の順序が不定→'no open punch'。reopen は clock_timestamp() で必ず最新にする
      const reopen = async (castId: string) => { await q("insert into public.punches (org_id, store_id, cast_id, type, source, punched_at, created_at) values ($1,$2,$3,'in','self', clock_timestamp(), clock_timestamp())", [A1.org_id, A1.id, castId]); };
      const pin0 = await as(castU, "select public.punch_self('in', null, null) id");
      const p1 = await as(castU, "select public.punch_self('out', null, null, true) id");
      const p1id = rowsOf(p1)[0]?.id ?? null;
      const auSN = async () => (await one("select count(*)::int n from public.audit_logs where action='transport_issue_self' and at >= now()")).n as number;
      const auS0 = await auSN();
      const t1 = await as(castU, "select public.transport_issue_self($1) id", [p1id]);
      const t1id = rowsOf(t1)[0]?.id ?? null;
      const t1row = t1id ? await one("select amount, cast_id, created_by, biz_date::text d, status, idem_key, (select md5($2::text || ':' || $3::text)::uuid) k from public.transport where id=$1", [t1id, p1id, castA]) : null;
      const t1b = await as(castU, "select public.transport_issue_self($1) id", [p1id]);
      const auS1 = await auSN();
      check("6-1", "★cast 本人: 自分の out 打刻（okuri=true）→ 発行 OK・金額＝店の okuri_base_amount 1500・idem＝md5(punch:cast)・biz_date＝打刻の営業日・created_by＝本人・再送は同 id（行 1・audit 1）",
        pin0.ok && p1.ok && t1.ok && t1row?.amount === 1500 && t1row?.cast_id === castA && t1row?.created_by === castU.id && t1row?.d === bizToday && t1row?.status === "open" && t1row?.idem_key === t1row?.k
        && t1b.ok && rowsOf(t1b)[0].id === t1id && auS1 - auS0 === 1 && (await one("select count(*)::int n from public.transport where idem_key=$1", [t1row?.idem_key])).n === 1, [err(p1), err(t1), err(t1b)].join(" / ") + JSON.stringify(t1row));
      const t2 = await as(castU2, "select public.transport_issue_self($1) id", [p1id]);
      const t2m = await as(mgr, "select public.transport_issue_self($1) id", [p1id]);
      const t2n = await as(castU, "select public.transport_issue_self(gen_random_uuid()) id");
      check("6-2", "★他人の打刻は forbidden・manager（cast でない）も forbidden・存在しない id も forbidden（同文言）", has(t2, "forbidden") && has(t2m, "forbidden") && has(t2n, "forbidden"), [err(t2), err(t2m), err(t2n)].join(" / "));
      // ★0161: 閉鎖済みの日に out／in を RPC で足すと 'no open punch'／'already out'＝発行側の検査（not okuri punch）を見る段なので直 insert で行を作る
      const p2 = await T.call("insert into public.punches (org_id, store_id, cast_id, type, source, okuri, punched_at, created_at) values ($1,$2,$3,'out','self',false, clock_timestamp(), clock_timestamp()) returning id /* ★門 18a（12/15・0158(6-9) の訳）: 取引の中の now() は同じ時刻＝p1・p2・p3 が並び、順序の検査の「最後の打刻」が決まらなかった＝reopen と同じ clock_timestamp でずらす */", [A1.org_id, A1.id, castA]);
      const p3 = await T.call("insert into public.punches (org_id, store_id, cast_id, type, source, punched_at, created_at) values ($1,$2,$3,'in','self', clock_timestamp(), clock_timestamp()) returning id /* ★門 18a（0158(6-9)）: p3 の出勤が castA の最後の打刻＝p5 の退勤が通る */", [A1.org_id, A1.id, castA]);
      const t3 = await as(castU, "select public.transport_issue_self($1) id", [rowsOf(p2)[0]?.id]);
      const t4 = await as(castU, "select public.transport_issue_self($1) id", [rowsOf(p3)[0]?.id]);
      check("6-3", "okuri=false の out・in 打刻は 'not okuri punch'", has(t3, "not okuri punch") && has(t4, "not okuri punch"), [err(t3), err(t4)].join(" / "));
      await as(castU2, "select public.punch_self('in', null, null) id");   // ★0161: out の前に in
      const p4 = await as(castU2, "select public.punch_self('out', null, null, true) id");
      const p4id = rowsOf(p4)[0]?.id;
      await q("update public.stores set settings_json = settings_json - 'okuri_base_amount' where id=$1", [A1.id]);
      const t5 = await as(castU2, "select public.transport_issue_self($1) id", [p4id]);
      await q("update public.stores set settings_json = jsonb_set(settings_json, '{okuri_base_amount}', '0'::jsonb, true) where id=$1", [A1.id]);
      const t5z = await as(castU2, "select public.transport_issue_self($1) id", [p4id]);
      await q("update public.stores set settings_json = jsonb_set(jsonb_set(settings_json, '{okuri_base_amount}', '1500'::jsonb, true), '{okuri_mode}', '\"none\"'::jsonb, true) where id=$1", [A1.id]);   // ★0177（裁定414・便 ON-1）: flat は受理するようになった＝拒否の負系は none
      const t6 = await as(castU2, "select public.transport_issue_self($1) id", [p4id]);
      await q("update public.stores set settings_json = jsonb_set(settings_json, '{okuri_mode}', '\"actual\"'::jsonb, true) where id=$1", [A1.id]);
      check("6-4", "★base 未設定・0 は raise 'no base amount'／okuri_mode が none は 'okuri none'（★0177: flat は受理・便 ON-1 張替え）", has(t5, "no base amount") && has(t5z, "no base amount") && has(t6, "okuri none"), [err(t5), err(t5z), err(t6)].join(" / "));
      const tb = await as(mgr, "select public.transport_issue_bulk($1,$2::jsonb,$3) ids", [A1.id, JSON.stringify([{ cast_id: castB, amount: 2200, date: bizToday }]), p4id]);
      const t7 = await as(castU2, "select public.transport_issue_self($1) id", [p4id]);
      const sum = await as(mgr, "select punch_id from public.okuri_today_summary($1,$2::date)", [A1.id, bizToday]);
      check("6-5", "店が先に発行済み（transport_issue_bulk・idem＝punch id・2,200 円）→ 本人の発行は同じ id を返す（二重発行なし・金額は店の入力のまま）・okuri_today_summary は未発行 0",
        tb.ok && t7.ok && rowsOf(t7)[0].id === rowsOf(tb)[0].ids[0] && (await one("select amount from public.transport where id=$1", [rowsOf(t7)[0].id])).amount === 2200 && sum.ok && rowsOf(sum).length === 0, [err(tb), err(t7), err(sum)].join(" / ") + JSON.stringify(rowsOf(sum)));
      // kiosk 腕（打刻端末）
      const kioskUid = (await one("select gen_random_uuid() u")).u as string;
      const kdev = (await one("insert into public.kiosk_devices (org_id, store_id, auth_user_id, label, is_active, purpose) values ($1,$2,$3,'v0158-punch',true,'punch') returning id", [A1.org_id, A1.id, kioskUid])).id;
      await q("delete from public.transport where cast_id = any($1) and biz_date = $2::date", [[castA, castB], bizToday]);
      const pin = await as(mgr, "select public.set_cast_pin($1, '6391') r", [castB]);
      await reopen(castB);   // ★0161
      const kp = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch($1, '6391', 'out', true) r", [castB]);
      const kpid = rowsOf(kp)[0]?.r?.ok ? rowsOf(kp)[0].r.punch_id : null;
      const kt1 = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [kpid]);
      const kt1id = rowsOf(kt1)[0]?.id ?? null;
      const kt1row = kt1id ? await one("select amount, cast_id, created_by, biz_date::text d from public.transport where id=$1", [kt1id]) : null;
      const ktAu = await q("select actor_user_id, after_json from public.audit_logs where action='kiosk_transport_issue' and target=$1", [`transport:${kt1id}`]);
      const kt1b = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [kpid]);
      check("6-6", "★kiosk 腕（打刻端末）: kiosk_punch(out・okuri true) → kiosk_transport_issue OK・1,500 円・created_by＝cast の user・audit 1（actor null・kiosk_device_id・punch_id）・再送は同 id",
        pin.ok && !!kpid && kt1.ok && kt1row?.amount === 1500 && kt1row?.cast_id === castB && kt1row?.created_by === castU2.id && kt1row?.d === bizToday && ktAu.length === 1 && ktAu[0].actor_user_id === null
        && ktAu[0].after_json.kiosk_device_id === kdev && ktAu[0].after_json.punch_id === kpid && kt1b.ok && rowsOf(kt1b)[0].id === kt1id, [err(pin), err(kp), err(kt1), err(kt1b)].join(" / ") + JSON.stringify([kt1row, ktAu]));
      const kt2 = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [p1id]);
      const kt3 = await as(mgr, "select public.kiosk_transport_issue($1) id", [kpid]);
      const kt4 = await as({ auth_user_id: regUid }, "select public.kiosk_transport_issue($1) id", [kpid]);
      const kt5 = await as(castU2, "select public.kiosk_transport_issue($1) id", [kpid]);
      check("6-7", "kiosk: self 打刻（source≠kiosk）は forbidden・manager／cast からは forbidden・★0192 M-47: レジ端末（purpose=register）からも通る（1 台で全タイル）", has(kt2, "forbidden") && has(kt3, "forbidden") && kt4.ok && has(kt5, "forbidden"), [err(kt2), err(kt3), err(kt4), err(kt5)].join(" / "));
      await reopen(castB);   // ★0161
      const kp2 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch($1, '6391', 'out', true) r", [castB]);
      const kp2id = rowsOf(kp2)[0]?.r?.punch_id ?? null;
      await q("update public.punches set punched_at = now() - interval '11 minutes' where id=$1", [kp2id]);
      const kt6 = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [kp2id]);
      await reopen(castB);   // ★0161
      const kp3 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch($1, '6391', 'out', false) r", [castB]);
      const kt7 = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [rowsOf(kp3)[0]?.r?.punch_id]);
      check("6-8", "kiosk: 打刻から 10 分超は 'punch expired'・okuri=false は 'not okuri punch'", has(kt6, "punch expired") && has(kt7, "not okuri punch"), [err(kt6), err(kt7)].join(" / "));
      await q("update public.payroll_runs set status='paid' where id=$1", [Rcur]);
      const p5 = await as(castU, "select public.punch_self('out', null, null, true) id");
      const t8 = await as(castU, "select public.transport_issue_self($1) id", [rowsOf(p5)[0]?.id]);
      await reopen(castB);   // ★0161
      const kp4 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch($1, '6391', 'out', true) r", [castB]);
      const kt8 = await as({ auth_user_id: kioskUid }, "select public.kiosk_transport_issue($1) id", [rowsOf(kp4)[0]?.r?.punch_id]);
      // ★0239c（2026-11-28 21:34 CC が適用・後の 7 本）: 乗車日の月が支払済みでも断らない＝控除先を次の「確定していない月」（翌月）へ（transport.deduct_period・乗車日は当日のまま・前は 'paid period'）
      const nextP = (await one("select to_char(($1::text || '-01')::date + interval '1 month', 'YYYY-MM') p", [curP])).p as string;
      const t8row = t8.ok && rowsOf(t8)[0]?.id ? await one("select deduct_period, biz_date::text d from public.transport where id=$1", [rowsOf(t8)[0].id]) : null;
      const kt8row = kt8.ok && rowsOf(kt8)[0]?.id ? await one("select deduct_period, biz_date::text d from public.transport where id=$1", [rowsOf(kt8)[0].id]) : null;
      check("6-9", "★0239c: その営業日を含む run が paid＝本人・kiosk とも断らずに記録・控除先（transport.deduct_period）は翌月・乗車日は当日のまま（前は 'paid period'）", t8.ok && kt8.ok && t8row?.deduct_period === nextP && t8row?.d === bizToday && kt8row?.deduct_period === nextP && kt8row?.d === bizToday, [err(t8), err(kt8)].join(" / ") + JSON.stringify([nextP, t8row, kt8row]));
      const tbu = await md5s(["transport_issue_bulk", "transport_issue", "kiosk_punch", "punch_self"]);
      check("6-10", "既存 transport_issue_bulk／transport_issue は 0239c の後の値（0158 は不触）・kiosk_punch／punch_self は 0161 後の値（順序検査 1 行）", tbu.length === 4 && tbu.every((r) => r.m === UNTOUCHED[r.p]), tbu.map((r) => [r.p, r.m]));

      // ── ★8 裁定319 追補1: kiosk_punch_state ──
      const ks1 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch_state() s");
      const ks1s: Row = rowsOf(ks1)[0]?.s ?? {};
      const ks2 = await as({ auth_user_id: regUid }, "select public.kiosk_punch_state() s");
      const ks3 = await as(mgr, "select public.kiosk_punch_state() s");
      const ks4 = await as(castU, "select public.kiosk_punch_state() s");
      await q("update public.stores set settings_json = settings_json - 'okuri_mode' - 'okuri_base_amount' where id=$1", [A1.id]);
      const ks5 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch_state() s");
      const ks5s: Row = rowsOf(ks5)[0]?.s ?? {};
      await q("update public.stores set settings_json = jsonb_set(jsonb_set(settings_json, '{okuri_mode}', '\"actual\"'::jsonb, true), '{okuri_base_amount}', '1500'::jsonb, true) where id=$1", [A1.id]);
      await q("update public.kiosk_devices set is_active = false where id=$1", [kdev]);
      const ks6 = await as({ auth_user_id: kioskUid }, "select public.kiosk_punch_state() s");
      await q("update public.kiosk_devices set is_active = true where id=$1", [kdev]);
      check("8-1", "★kiosk_punch_state: 打刻端末 OK（okuri_mode 'actual'・okuri_base_amount 1500・キーは 3 つ＝★0196 day_rules（0 引数は []））・★0192 M-47: レジ端末も OK（用途を見ない）・authenticated（manager／cast）forbidden・okuri 未設定は 'flat'／base null・無効化した端末は forbidden",
        ks1.ok && ks1s.okuri_mode === "actual" && ks1s.okuri_base_amount === 1500 && JSON.stringify(Object.keys(ks1s).sort()) === JSON.stringify(["day_rules", "okuri_base_amount", "okuri_mode"]) /* ★0196: day_rules */
        && ks2.ok && has(ks3, "forbidden") && has(ks4, "forbidden") && ks5.ok && ks5s.okuri_mode === "flat" && ks5s.okuri_base_amount === null && has(ks6, "forbidden"),
        [err(ks1), err(ks2), err(ks3), err(ks4), err(ks5), err(ks6)].join(" / ") + JSON.stringify([ks1s, ks5s]));

      // ── ★7 裁定314 ──
      const custs: Record<string, string> = Object.fromEntries((await q("select id, name from public.customers where store_id=$1 and name in ('NOX-VERIFY-顧客-指名A','NOX-VERIFY-顧客-指名B')", [A1.id])).map((r) => [String(r.name).replace("NOX-VERIFY-顧客-", ""), r.id]));
      const seat = (await one("insert into public.seats (org_id, store_id, name, kind, sort_order, is_active) values ($1,$2,'v0158-一時卓','卓',998,true) returning id", [A1.org_id, A1.id])).id;
      const P1 = (await one("insert into public.products (org_id, store_id, type, name, price, back_mode, unit4_json, hon_pt) values ($1,$2,'bottle','v0158 ボトル',5000,'unit4','{\"hon\":700,\"jonai\":400,\"dohan\":700,\"free\":250}'::jsonb,0) returning id", [A1.org_id, A1.id])).id;
      await q("update public.payroll_runs set status='draft' where id=$1", [Rcur]);
      const o1 = await as(mgr, "select public.check_open($1, 2, 'free', $2, null, null) id", [seat, custs["指名A"]]);
      const ck = rowsOf(o1)[0]?.id ?? null;
      const l1 = await as(mgr, "select public.check_add_line($1,$2,1,null,'A',null,null) id", [ck, P1]);
      const L1 = rowsOf(l1)[0]?.id ?? null;
      const kr = await as(mgr, "select public.bottle_keep_register($1,$2,$3,null,80,null,null,'ボトルX',$4) id", [A1.id, custs["指名A"], P1, L1]);
      const krId = rowsOf(kr)[0]?.id ?? null;
      const krRow = krId ? await one("select check_line_id, bottle_name, customer_id, status from public.bottle_keeps where id=$1", [krId]) : null;
      const kr2 = await as(mgr, "select public.bottle_keep_register($1,$2,$3,null,null,null,null,null,null) id", [A1.id, custs["指名A"], P1]);
      const kr2Row = kr2.ok ? await one("select check_line_id from public.bottle_keeps where id=$1", [rowsOf(kr2)[0].id]) : null;
      const kr3 = await as(mgr, "select public.bottle_keep_register($1,$2,$3,null,null,null,null,null,$4) id", [A1.id, custs["指名B"], P1, L1]);
      check("7-1", "★bottle_keep_register: p_check_line_id を渡すと bottle_keeps.check_line_id に入る・行の注文者＝持ち主（従来どおり）／渡さなければ null／伝票に付いていない顧客は 'not on check' のまま",
        o1.ok && l1.ok && kr.ok && krRow?.check_line_id === L1 && krRow?.bottle_name === "ボトルX" && krRow?.customer_id === custs["指名A"] && krRow?.status === "active"
        && (await one("select customer_id from public.check_lines where id=$1", [L1]))?.customer_id === custs["指名A"] && kr2.ok && kr2Row?.check_line_id === null && has(kr3, "not on check"), [err(o1), err(l1), err(kr), err(kr2), err(kr3)].join(" / ") + JSON.stringify(krRow));
      await pg("delete from public.check_lines where id=$1", [L1]);
      const afterDel = krId ? await one("select check_line_id from public.bottle_keeps where id=$1", [krId]) : null;
      check("7-2", "FK on delete set null: 明細行が消えてもキープは残り check_line_id は null", !!afterDel && afterDel.check_line_id === null, afterDel);

      // ── (t) mig 末尾の検証ブロックを tx 内で流す ──
      await T.asPg();
      const tailStmts = tail.split("\n").filter((l) => l.trim() && !l.trim().startsWith("--")).join("\n");
      const r = (await db.query(tailStmts)) as unknown;
      const rs = (Array.isArray(r) ? r : [r]) as { rowCount: number; rows: Row[] }[];
      const tr = rs.map((x) => x.rows);
      const counts = rs.map((x) => x.rowCount);
      const md5Tail: Record<string, string> = Object.fromEntries((tr[1] ?? []).map((x) => [x.proname, x.md5]));
      const expAll = { ...EXPECTED, ...EXPECTED_NEW };
      const tg = tr[6] ?? [];
      check("t-1", "検証ブロック 8 文: 行数 1／16／3／7／3／1／3／1・md5 16 本＝控え（kiosk_transport_issue は 0159 後の値）・不触 3 本不変・列 3 行とも null 可・RLS t＋policy 1（SELECT）・grant authenticated=SELECT のみ（anon なし）・関数・表の数（数は式）（★0163・★0166・★0167・★0169）",
        JSON.stringify(counts) === JSON.stringify([1, 16, 3, 7, 3, 1, 3, 1]) && Object.keys(expAll).length === 16 && Object.keys(expAll).every((n) => md5Tail[n] === expAll[n])
        && tr[2].every((x) => UNTOUCHED[x.proname] === x.md5) && tr[4].every((x) => x.is_nullable === "YES") && tr[5][0].relrowsecurity === true && tr[5][0].policyname === "payroll_attentions_select" && tr[5][0].cmd === "SELECT"
        && tg.some((g) => g.grantee === "authenticated" && g.string_agg === "SELECT") && !tg.some((g) => g.grantee === "anon") && Number(tr[7][0].functions) === 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */ /* ★0201c／h／e（2026-11-12）: 431→440 */ /* ★0201（2026-11-11 手貼り・+4＝punch_self_impl／set_store_manager_punch／staff_pin_self_set／cast_pin_self_set）: 427→431 */ /* ★0200（2026-11-10 手貼り） */ /* ★0198（2026-11-09 手貼り・+3＝cast_loan_grant／cast_loan_repay／cast_day_applied_of・作り直し 4 本は ±0）: 419→422 */ /* ★0197（2026-11-06・+1＝register_day_grant_set・作り直し 2 本は ±0）: 418→419 */ /* ★0196（2026-11-06・+2＝kiosk_person_claim／kiosk_person_end・作り直し 9 本は ±0）: 416→418 */  /* ★0195（2026-11-05・+6＝cast_day_deductions_set／deduction_rule_cast_set／deduction_rule_casts_get／line_link_block／line_link_remove／staff_allowances_set・set_deduction は 10 引数に作り直し±0・staff_attendance_confirm ±0）: 410→416 */ /* ★0194（2026-11-04・+1 kiosk_stock_levels・staff_attendance_confirm は作り直し±0）: 409→410 */ /* ★0193: 403→409 */ /* ★0192（2026-11-02 適用・+9 関数）: 394→403 */ /* ★0191（2026-10-30 適用・+1 関数 setup_draft_set・+1 表 setup_drafts）← ★0190（2026-10-30 適用・+7）: 386→393 */ && Number(tr[7][0].tables) === 146 /* ★次の便（0351 表 +1＝staffing_need_overrides・12/18 に CC が適用）: 145→146 */ /* ★便 11（0355 表 +1＝shift_plan_marks・12/17 18:10:23 に CC が適用）: 144→145 */ /* ★便 1（0340 表 +1＝help_events）: 143→144 */ /* ★束 T（0292・表 +4＝shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions）: 137→141 */ /* ★束 E（0278 の check_extensions・check_ext_nominations＋0281 の check_leaves）: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ /* ★0202a: 122→124 */ /* ★0201i: 121→122 */ /* ★0200（2026-11-10 手貼り） */ /* ★0197（2026-11-06）: 表 119→120＝register_day_grants */ /* ★0195（2026-11-05・+3＝cast_day_deductions／deduction_rule_casts／staff_allowances）: 116→119 */ /* ★0194: 115→116（staff_labor_confirmed） */ /* ★0193: 114→115（staff_sensitive） */ /* ★0192: 112→114（staff_attendance_days／locks） */ /* ★0191: 111→112 ← ★0188 +2・表 +1（2026-10-29）: 384→386・110→111 ← ★0187 +2（2026-10-29）: 382→384 ← ★0183（表 +3・関数 +6）・0186（表 +1・関数 +5）＝2026-10-27 手貼り: 371→382・106→110 ← ★0185（表 +2・関数 +3）・0180（関数 +1）＝2026-10-27 手貼り: 367→371・104→106 */, /* ★0175 v2／0176／0177（便 ON-1）: 314→367・87→104 */ // ★0173／0174（2026-10-16 15:27／15:30 本番適用）: 関数 311→314（便 P173） // ★0172（2026-10-16 10:25 本番適用）: 関数 308→311・表 83→87（便 P172） // ★0171（2026-10-14 本番適用）: 306→308 // ★0167: 305（便 P167）★0159: 関数 290 → ★0160: 296 → ★0161: 297 → ★0162: 302・表 81 → 82 → ★0163: 303・83（demo_entries_purge／demo_entries）・★0164／0165 は本数不動・★0166: 304（set_product_track_stock）
        JSON.stringify(counts) + JSON.stringify(tr[7]) + JSON.stringify(Object.keys(expAll).filter((n) => md5Tail[n] !== expAll[n])));
    } catch (e) {
      check("x-0", "例外なし", false, (e as Error).message);
    } finally {
      await db.query("rollback");
    }
    // ── (r) ROLLBACK 後 ──
    const after = await md5s([...TOUCH, ...NEW, ...CTRL]);
    const key = (r: Row) => `${r.m}|${r.a}|${r.rt}|${r.v}|${r.acl}`;
    const bmap: Record<string, string> = Object.fromEntries(before.map((r) => [r.p, key(r)]));
    const amap: Record<string, string> = Object.fromEntries(after.map((r) => [r.p, key(r)]));
    check("r-1", "ROLLBACK 後: 対象 28 本の md5／署名／戻り／揮発性／proacl が開始時と一致", JSON.stringify(bmap) === JSON.stringify(amap) && after.length === before.length, Object.keys(amap).filter((k) => amap[k] !== bmap[k]));
    const snapAfter = JSON.stringify(await one(snapSql, [A1.id]));
    check("r-2", "ROLLBACK 後: 行数（advances／daily_pays／transport／punches／corrections／runs／payslips／attentions／keeps／kiosk／pin／tax／checks／seats／products／audit）と A1 の店設定が開始時と一致（fixture 残 0）", snapAfter === snapBefore, `${snapBefore} → ${snapAfter}`.slice(0, 900));
  } finally {
    await db.end().catch(() => undefined);
  }

  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-0158 ALL PASS (${pass} assertions)`);
  console.log("0158（裁定312／315／316／317／319＋追補1・314 列・起票87）: 支払済み期の前借り・日払いは翌月へ繰り下げ / 確定後の打刻修正は通り要対応 1 行 / 確定は期間終了の翌営業日から / 送りベース額（0〜99999）/ 送り実費の本人・打刻端末発行（金額はサーバ側・idem＝打刻）/ キープの明細行ひも付け / ROLLBACK 残 0");
}

main().catch((e) => { console.error(e); process.exit(1); });
