/*
 * verify:nox-billing — 課金ゲート（mig0087 org_billing/述語2本 ＋ mig0088 ゲート挿入87本）の係留＝段47。
 *   npm run verify:nox-billing（事前に seed:f0 済み・env: URL/PUBLISHABLE/SECRET/SEED_PASSWORD/SUPABASE_DB_URL）
 *
 * 正本: docs/NOX_課金設計_v1.md v1.2（§3 述語・§4 read-only 失効）／
 *       docs/NOX_課金ゲート対象_v1.md（対象87・除外83＝本スイートの照合正本）
 *
 * 係留（7観点）:
 *  1 ★集合完全一致: 正本の対象87名 ⟷ live の「prosrc に 'billing locked'」実列挙が双方向一致・
 *    除外83名は不含・zero-arg ラッパ auth_org_billing_writable() を呼ぶ RPC = 0（BANZEN 0139_r2/0145 型の prosrc 機械検証）
 *  2 述語真理値表: 5 status × trialing 期限（未来/過去）× 行なし/null ＝ fail-closed
 *  3 locked org runtime: fixture org を inactive へ倒し、対象代表（規則A/B/C/D 各2本以上）が
 *    'billing locked' 拒否・除外代表（打刻/payroll/receivable/daily_report/shift_wish）は通る・
 *    SELECT/一覧は読める・kiosk 腕（check_open の kiosk 経路）も locked 拒否
 *  4 auth 順序: 未認証（anon）は 'billing locked' より先に 'forbidden'（anon-guard の面を変えない）
 *  5 trialing 境界: trial_ends_at 過去→false・未来→true（★データ生成で作る＝時計モック不使用）
 *  6 fixture 復元は finally（org_billing を active へ戻す）＋掃除 assert
 *  7 ※verify:f0 全走（既存17本・golden 不変）は本スイートの外＝verify:f0 連鎖末尾で担保
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client } from "pg";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { FIXTURE_USERS, STORE_A1, ORG_A, loadEnvOrExit, verifyOrgIdsOrThrow } from "./fixtures-f0";

const env = loadEnvOrExit([
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SEED_PASSWORD",
  "SUPABASE_DB_URL",
]);

const GATE_DOC = "docs/NOX_課金ゲート対象_v1.md";
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
const has = (e: { message?: string } | null, s: string) => !!e?.message?.includes(s);
const locked = (e: { message?: string } | null) => has(e, "billing locked");

/** 正本 md から対象/除外の関数名集合を読む（v1.2 の全数照合と同一規則＝注記行・見出しを除外） */
function docNames(sec: string, live: Set<string>): Set<string> {
  const out = new Set<string>();
  for (const l of sec.split(/\r?\n/)) {
    const s = l.trim();
    if (s.startsWith("（") || s.startsWith("※") || s.startsWith("＋") || s.startsWith("#")) continue;
    const body = s.startsWith("|") ? s.replace(/^\|/, "").split("|")[0] : s;
    for (const t of body.replace(/\*\*/g, "").match(/[a-z_][a-z_0-9]{3,}/g) ?? []) if (live.has(t)) out.add(t);
  }
  return out;
}

async function main() {
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const anon = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const signIn = async (key: keyof typeof FIXTURE_USERS) => {
    const c = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await c.auth.signInWithPassword({ email: FIXTURE_USERS[key].email, password: env.SEED_PASSWORD });
    if (error) { console.error(`✗ ${key} サインイン失敗（seed:f0 実行済みか）: ${error.message}`); process.exit(1); }
    return c;
  };
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();

  // ══════════════════════════════════════════════════════════
  // 1 集合完全一致（prosrc 機械検証）
  // ══════════════════════════════════════════════════════════
  {
    const { rows: allFn } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public'`);
    const liveNames = new Set(allFn.map((r) => r.proname as string));
    const md = readFileSync(GATE_DOC, "utf8");
    const docTargets = docNames(md.slice(md.indexOf("## A. 対象"), md.indexOf("## B. 除外")), liveNames);
    const docExcluded = docNames(md.slice(md.indexOf("## B. 除外"), md.indexOf("## C. kiosk")), liveNames);
    // ★mig0089/0090/0091/0095/0096（段48/49/52/53 張り替え）: extension_add・set_people・line_set_group・
    //   staffing_need_remove・store_sales_target_set・receipt_issue/receipt_issue_void 追加で対象 87→94（正本ヘッダ参照）
    // ★mig0101/0102（SD シフト深部・2026-08-21）: 新 RPC 7本（period_set/period_remove/propose/
    //   cast_confirm/auto_apply/auto_clear/rules_set）を A5 へ収載＝対象 94→101・全数 188→195。
    //   設計書 §6 は「新6」だが実測は新7（period_remove 含む）＝実測 pin。
    // ★mig0103（SC シフト作成 v3・2026-08-24）: shift_bulk_set／shift_remove を A5 へ収載＝
    //   対象 101→103・全数 195→197（改修5本は既収載 or B(i) 据え置き＝wish_submit は事実記録のまま）。
    // ★mig0106（M-9 A1・2026-08-27）: set_store_biz_cutoff を A8 へ収載＝対象 103→104・全数 197→198。
    // ★mig0108（M-11b・2026-08-27）: set_store_pin_policy を A8（ゲート済み）へ・staff_pin_status を
    //   B(f) 読取へ収載＝対象 104→105・除外 94→95・全数 198→200。
    // ★mig0112（C3/C4 §6-3・2026-08-28）: set_store_tax_config を A8（ゲート済み）へ収載＝
    //   対象 105→106・全数 200→201（裁定90 予告どおり billing golden が名簿本数として動く）。
    //   set_pricing_rule は 13→14引数化＝名前不変で本数不動（旧署名 DROP は f0 の別 assert で担保）。
    // ★mig0115（C1 §6-3・2026-08-28）: set_comp_component を A7（ゲート済み）へ収載＝
    //   対象 106→107・全数 202→203（set_comp_plan は 16引数化＝名前不変で本数不動）。
    // ★mig0122（裁定109・2026-09-01）: set_cast_profile（ゲート内蔵）を A10 へ収載＝対象 107→108・全数 205→206。
    // ★mig0125（裁定112・2026-09-02）: cast_unavailable_set/remove・shift_bulk_set_daily（ゲート内蔵）を
    //   A5 へ・cast_unavailable_list（STABLE 読取・非ゲート）を B(f) へ収載＝対象 108→111・全数 206→210。
    //   shift_set は 6→7引数化（名前不変＝本数不動・旧署名 DROP 済み）。
    //   この +4 も f0 実走の教訓21 assert（live 全数=A∪B）が名簿漏れとして検知→収載した実例（4例目）。
    // ★mig0126（裁定114・2026-09-02）: shift_confirm_bulk（ゲート内蔵）を A5 へ収載＝対象 111→112・
    //   全数 210→211。この +1 も教訓21 assert が検知→収載した実例（5例目）。
    // ★mig0127（裁定116-1・2026-09-02）: set_pricing_category（ゲート内蔵）を A6 へ収載＝対象 112→113・
    //   全数 211→212。教訓21 の先回り収載（f0 実走検知を待たず名簿と pin を同時更新した初例）。
    // ★mig0135（C層①・2026-09-09）: flag_set（ゲート内蔵・owner 限定）を A8 へ・flag_enabled（STABLE 読取・非ゲート）を B(f) へ収載＝
    //   対象 113→114・除外 101→102・全数 214→216。監査書込 2 本は p_reason 末尾追加＝名前不変で本数不動（旧 signature DROP 済み）。
    // ★mig0137（C層② 補正・2026-09-09・裁定233）: 書込 6 本（staff_pattern_set/delete・staff_shift_propose/override/confirm・
    //   staff_deadline_set）に課金ゲート逐語行（auth_org_id() 版）を挿入し A8 へ収載＝対象 114→120・除外 115→109・全数 229 不変。
    //   staff_wish_set は B(i)（黒服本人の事実記録＝cast の shift_wish_submit 同型）。
    // ★mig0138（C層③・2026-09-10・裁定 C③-9/C③-11）: check_merge を A1・report_reopen／cash_diff_approve を A8 へ収載（ゲート内蔵 3 本）＝
    //   対象 120→123・除外 109→114（auth_staff_can_close／can_reopen・report_can_close／can_reopen・assert_day_open）・全数 229→237。
    //   payroll_reopen（5 引数）・set_staff_perms（7 引数）・daily_report_reclose（8 引数）は名前不変＝本数不動。0140（関所 16 本）はゲート行不変＝不動。
    // ★mig0148（裁定272・2026-09-18）: check_add_referral（A1）・set_cast_norm_self（A7）・set_store_receivable_policy（A8）＝ゲート内蔵 3 本を A へ、
    //   payroll_carryover_sync（非ゲート＝給与の清算）を B(e) へ収載＝対象 125→128・除外 116→117・全数 241→245。
    //   set_product／product_bulk_insert／check_group_due は CREATE OR REPLACE のみ＝名前不変で本数不動。
    // ★mig0151（裁定287／289・2026-09-24）: set_cast_guarantee（A7）・staff_shift_cancel（A8）＝ゲート内蔵 2 本を A へ、shift_open_periods_mine（読取）を B(f) へ収載＝
    //   対象 128→130・除外 118→119・全数 246→249。set_store_profile は CREATE OR REPLACE のみ＝本数不動。
    // ★mig0154（裁定294／295・2026-09-24）: punch_correction_request／decide／ack（A5）・set_cast_employment（A10）＝ゲート内蔵 4 本を A へ・
    //   punch_correction_apply（内部・4 ロール revoke）を B(a) へ＝対象 130→134・除外 119→120・全数 249→254。改稿 4 本は名前不変で本数不動（adjustment_add の旧 8 引数は DROP）。
    // ★mig0152（裁定298／299・2026-09-25）: check_referral_set／remove（A1）・set_referrer（A8）・referral_payout_pay／pay_bulk／unpaid（A4）＝ゲート内蔵 6 本を A へ・
    //   referral_recalc（内部・4 ロール revoke）を B(a) へ・check_add_referral（0148）は drop＝対象 134→139・除外 120→121・全数 254→260。改稿 7 本は名前不変で本数不動。
    // ★mig0155（裁定309／309 追補1・2026-09-28）: referral_payouts_unpaid のゲート行を除去＝A4→B(f)（307-1／309-5）・新設 6 本は全て非ゲート＝
    //   audit_purge（service 専用）を B(a)・候補一覧 2 本＋kiosk_check_keeps（読取）を B(f)・cast_mynumber_discard／customer_anonymize を新区分 B(m)「非ゲート書込・法定履行」へ＝
    //   対象 145→144・除外 123→130・全数 268→274（live 実測 2026-09-28 13:38＝総数 274・'billing locked' 144）。
    // ★mig0156（裁定309-6〜9／309 追補2・2026-09-28）: daily_pay_issue（ゲート内蔵）を A4 へ・override_set／clear を B(e)・読取 5 本を B(f)・okuri_default_of を B(a)＝
    //   対象 144→145・除外 130→138・全数 274→283（live 実測 2026-09-28 15:54＝総数 283・'billing locked' 145）。punch 3 本＋kiosk_register_state は名前不変で本数不動。
    // ★mig0158（裁定312／315／316／317／319＋追補1・2026-09-29）: transport_issue_self／kiosk_transport_issue（ゲート内蔵）を A4・payroll_attention_resolve（同）を A8・読取 2 本（payroll_attentions_of／kiosk_punch_state）を B(f)＝
    //   対象 145→148・除外 138→140・全数 283→288（live 実測 2026-09-29＝総数 288・'billing locked' 148）。改稿 11 本は名前不変で本数不動。
    // ★mig0159（裁定324＋追補1〜3・起票89／91／92・2026-09-30）: set_store_pay_time_basis（ゲート内蔵）を A8・payroll_shortfall_sync（非ゲート＝給与の清算）を B(e)＝
    //   対象 148→149・除外 140→141・全数 288→290（live 実測 2026-09-30＝総数 290・'billing locked' 149）。kiosk_transport_issue のゲート行が v_org 形に（起票91 解消）＝挿入行の形 147→149。
    // ★mig0160（裁定326＋追補1・2・起票95／96・2026-09-30）: A3 +2（reservation_request／decide）・A8 +4（set_cast_quota／set_store_mine_settings／staff_pattern_disable／enable）・A7 −1（set_cast_norm_self drop）・B(f) +1（notice_mark_read）＝
    //   対象 149→154・除外 141→142・全数 290→296（live 実測 2026-09-30＝総数 296・'billing locked' 154・形 154・述語参照 155）。改稿 5 本は名前不変で本数不動。
    // ★mig0161（裁定327＋追補1・2026-09-30）: B(a) +1（punch_seq_check＝内部専用・4 ロール revoke）＝対象 154 不変・除外 142→143・全数 296→297（'billing locked' 154・形 154・述語参照 155 不変）。改稿 4 本は名前不変で本数不動。
    check("段47-1 正本の対象201名を読めた", docTargets.size === 250 /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46 に収載 */ /* ★次の便（0351 の set_staffing_need_day を A45 に収載＝ゲートつき +1・12/18 に CC が適用）: 248→249 */ /* ★便 11（0355 の shift_plan_marks_set・shift_plan_confirm を A44 に収載＝ゲートつき +2・12/17 18:10:23 に CC が適用）: 246→248 */ /* ★便 8（0352 で owner_transfer を消した・12/17 10:00:14・0350 で daily_report_repeat_ids を足した・10:00:26）: 247→246 */ /* ★門 7（0314 help_ai_take に課金の柵＝12/12 15:20:47 に CC が適用・B(bf) から A43 へ）: 246→247 */ /* ★束 T（A41 0292 の 6 本・A42 0293 の 1 本）: 239→246 */ /* ★束 F（A40 0291 first_half_pay_issue_bulk 1 本）: 238→239 */ /* ★束 E-2（A37〜A39 の 6 本）: 232→238 */ /* ★束 E（A35 0280 の 2 本・A36 0281 の 2 本）: 228→232 */ /* ★0275（A34 shift_period_publish 1 本・束 D） */ /* ★0274（A33 comp_plan_duplicate 1 本・束 P） */ /* ★0217（2026-11-26 14:42・A32 set_ext_shimei_fee 1 本） */ /* ★0210 版 3（2026-11-25 22:39・A31 3 本） */ /* ★0214 版 2（2026-11-25・A30 2 本） */ /* ★0213（2026-11-25・A29 set_punch_round） */ /* ★0211（2026-11-25・A28 2 本） */ /* ★0208（2026-11-25・A27 set_cast_rank_shift_time） */ /* ★0203 版 4（2026-11-24・A26 4 本） */ /* ★0201q（2026-11-18・A25 set_store_line_extra） */ /* ★0201d（2026-11-13 夜・A24 register_special_open） */ /* ★0201i（2026-11-13・A23 notice_set_rsvp） */, /* ★0201c／e（2026-11-12・A22） */ /* ★0201（2026-11-11・A21 set_store_manager_punch） */  /* ★0200（2026-11-10・A20 staff_labor_mark_paid／unmark_paid・A8 の店のレジ使用 setter は drop） */ /* ★0198（2026-11-09・A19）: cast_loan_repay＝202→203（cast_loan_grant は adv_issue 経由＝B(x)） */ /* ★0197（2026-11-06・A18）: register_day_grant_set＝201→202 */ // ★0195（2026-11-05・A17）: 198→201 // ★0193（2026-11-04・A16）: 195→198 // ★0192（2026-11-02・A15）: 188→195 // ★0190（2026-10-30・A14）: kiosk_reactivate／kiosk_delete＝186→188 // ★0187（2026-10-29 手貼り・便 2）: A13 +1（remove_store_special_day＝B(p) から移動）＝185→186 // ★0180／0183／0186（2026-10-27 手貼り）: A12 +4＝181→185 // ★0175 v2／0176（2026-10-26 本番適用・便 ON-1）: A11 +21＝160→181 // ★0173（2026-10-16 本番適用・便 P173）: A1 +1（check_set_ext_rule）＝159→160 // ★0172（2026-10-16 本番適用・便 P172）: A10 +1（set_cast_dependents_form）＝158→159 // ★0171（2026-10-14 本番適用・便 DM-1 で収載）: A8 +1（set_store_norm_axes）＝157→158 // ★0169（裁定341・便 P169）: A1 +1（check_nomination_rate_apply＝ゲート内蔵）★0167（裁定337・便 P167）: A10 +1（set_cast_shift_request_mode＝ゲート内蔵）★0166（X-13-8・便 P166）: A6 +1（set_product_track_stock＝ゲート内蔵）
       `got ${docTargets.size}`); // ★0157: A4 +2＝139→141・★0153（裁定305／307）: A1 +4＝141→145・★0155: A4 −1＝145→144
    // ★E8-6c: B 名簿追補（教訓20 の是正）＝83→93（B(f) 39本化＋B(k) 5本）
    // ★mig0113: check_tax_round（内部ヘルパー・非ゲート）を B へ収載＝除外 95→96・全数 201→202。
    // ★mig0119（R-2b・2026-09-01）: 補助2本 nom_unit4_key / nom_type_summary を B(a) へ収載＝除外 96→98・
    //   全数 203→205。★名簿対象外（A に載せない）の根拠＝両方とも純ヘルパー（IMMUTABLE/STABLE・書込なし）で
    //   4者 revoke 済み＝authenticated から直接実行できず、課金ゲートは呼び出し元の公開 RPC
    //   （check_set_nominations / check_close / drink_claim_*）が既に担う（check_round_amount / check_tax_round と同型）。
    //   この +1 は f0 実走で教訓21 assert が名簿漏れとして検知→収載した実例（2026-08-28）。
    // ★mig0131（#54/#55・2026-09-03）: pricing_categories_for_register（STABLE 読取・非ゲート）を B(f) へ収載＝
    //   除外 99→100・全数 212→213（教訓21 assert の実走検知 6例目・gated 本数は不変）。
    // ★mig0132（裁定113・2026-09-04）: biz_date_of（営業日 date ヘルパー・クライアント grant なし・非ゲート）を B(f) へ収載＝
    //   除外 100→101・全数 213→214（教訓21 assert の実走検知 7例目＝「grant なしの内部関数は対象外」の想定が誤りだった実例）。
    // ★mig0136（C層② 黒服シフト・2026-09-09）: 公開 RPC 7 本（staff_pattern_set/delete・staff_wish_set・staff_shift_propose/override/confirm・
    //   staff_deadline_set）は **課金ゲート未内蔵**（prosrc に 'billing locked' なし）＝A に載せると「対象→live」assert が赤になるため
    //   内部ヘルパー 6 本（auth_membership_id・staff_shift_can_manage/biz_today/gate・staff_pattern_effective・staff_shift_deadline_at）と
    //   ともに B(l) へ収載＝除外 102→115・全数 216→229・対象 114 不変。ゲート内蔵へ寄せる（0136 改訂）か B 据え置きかは裁定待ち。
    // ★mig0146（裁定258・2026-09-15）: payroll_adjustment_add／_delete（非ゲート＝給与の清算）を B(e) へ収載＝除外 114→116・全数 239→241・対象 125 不変。
    // ★mig0148（裁定272・2026-09-18）: payroll_carryover_sync（非ゲート＝繰越消費）を B(e) へ収載＝除外 116→117・全数 241→245。
    // ★mig0149（裁定273／276〜279・2026-09-18）: demo_org_reset（service_role 専用・authenticated 実行不可＝構造除外）を B(a) へ収載＝除外 117→118・全数 245→246・対象 128 不変。
    // ★mig0162（裁定329／326 追補7-6・329 追補1・2026-10-01）: 公開 5 本＝全て非ゲート＝B(a) +5（set_user_photo_updated_at／clear_cast_photo／clear_user_photo＝写真は課金ゲート外・cast_contract_ack_needed／cast_contract_ack_self＝cast セルフ）
    //   ＝対象 154 不変・除外 143→148・全数 297→302（live 実測 2026-10-01＝総数 302・'billing locked' 154・形 154・述語参照 155 不変）。改稿 2 本（set_store_mine_settings＝contract_ack_rev・demo_org_reset＝配列 +1）は名前不変で本数不動。
    // ★mig0163（裁定328 追補1・2026-10-08 本番適用）: demo_entries_purge（service_role 専用・入場ログ 30 日 purge・非ゲート）を B(a) へ収載＝対象 154 不変・除外 148→149・全数 302→303
    //   （live 実測 2026-10-08＝総数 303・'billing locked' 154・形 154・述語参照 155）。★mig0164（裁定331 C 5 項目＋334）: set_store_profile 改稿（白名単 +7 列側・md5 4f2e9f82→2e7b4963）は名前不変で本数不動。
    check("段47-1 正本の除外215名を読めた", docExcluded.size === 345 /* ★スマホだけの便（0367 の 3 本を B(bo) に収載＝ゲートなし・12/26 05:38:02 に CC が適用）: 342→345 */ /* ★店の端末のログアウト（0368 の kiosk_device_signout を B(bn) に収載＝ゲートなし・12/25 17:56:09 に CC が適用）: 341→342 */ /* ★締めの内訳（0366 の cast_close_cash_totals を B(bm) に収載＝読むだけ・ゲートなし・12/25 10:30:45 に CC が適用）: 340→341 */ /* ★便 6（0362 の month_report_new_repeat を B(bl) に収載＝読むだけ・ゲートなし・12/23 11:55:44 に CC が適用）: 339→340 */ /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46（ゲートつき +1）・check_split_follow を B(bk)（+1） */ /* ★便 8（0352 で owner_transfer を消した・12/17 10:00:14・0350 で daily_report_repeat_ids を足した・10:00:26）: 337→338（B(bj)） */ /* ★便 2（B(bi) 0317〜0321 の新設 6 本＝ゲートを持たない）: 331→337 */ /* ★便 1（B(bh) 0340 help_event_log・help_event_purge +2＝ゲートを持たない）: 329→331 */ /* ★門 7（help_ai_take を A43 へ −1・0313 check_open_estimate を B(bg) へ +1＝読むだけ・ゲートを持たない）: 329 のまま */ /* ★門 5（B(bf) 0310・0312・0308 の 6 本＝ゲートを持たない）: 323→329 */ /* ★0311（B(be) ops_org_set_tester 1 本・束 OPSTESTER）: 322→323 */ /* ★売掛の束（B(i) receivable_unmark_deduct 1 本）: 321→322 */ /* ★束 T（B(bd) 0292 の内部 6 本＋読むだけ 1 本）: 314→321 */ /* ★束 F（B(a) 0291 advance_withholding_step 1 本）: 313→314 */ /* ★束 E（B(bc) 0279 の内部 2 本）: 311→313 */ /* ★0275（B(bb) shift_day_visible_to_cast 1 本・束 D） */ /* ★0273（B(ba) 1 本・114・束 L） */ /* ★0266（B(az) 1 本・111・2026-12-02） */ /* ★0264（B(ay) 1 本・121） */ /* ★0255（B(ax) 2 本・キープ A） */ /* ★0245（B(aw) 2 本・#93） */ /* ★0239c（B(av) 1 本＝payroll_carry_period_of・2026-11-28 21:34 CC が適用・後の 7 本） */ /* ★0231・0247（B(au) 2 本＝assert_cast_register_level2・auth_cast_order_only・2026-11-28 12:36 CC 適用・先の 8 本） */ /* ★0235（B(at) 1 本＝daily_report_referral_cash・2026-11-27 19:35） */ /* ★0216（B(as) 2 本・2026-11-26 12:48） */ /* ★0210 版 3（B(ar) 1 本・2026-11-25 22:39） */ /* ★0214 版 2（B(aq) 5 本・2026-11-25 19:48） */ /* ★0212（B(ao) 9 本）・0215（B(ap) 1 本）（2026-11-25 17:05） */ /* ★0213（B(an) 1 本）・0209（B(am) 9 本）（2026-11-25） */ /* ★0211（2026-11-25・B(h) staff_invite_revoke） */ /* ★0207（2026-11-25・B(al) 3 本） */ /* ★0203 版 4（2026-11-24・B(ak) ops_store_add） */ /* ★0202b（2026-11-21 21:57・B(aj) 15 本） */ /* ★0202a（2026-11-21・B(ai) ops_* 8 本） */ /* ★0201s（2026-11-19・B(ah) check_group_subtotal） */ /* ★0201q（2026-11-18・B(ag) get_cast_sales_subtotal／cast_sales_aggregate_subtotal） */ /* ★0201n（2026-11-18・B(af) register_cast_roster） */ /* ★0201m（2026-11-16・B(ae) kiosk_unlock_people） */ /* ★0201d（2026-11-13 夜・B(ad) store_day_has_checks） */ /* ★0201i（2026-11-13・B(ac) notice_ack／notice_rsvp／notice_response_status／notice_audience_has） */ /* ★0201g（2026-11-13・B(ab) pin_guessable／pin_taken_in_store） */, /* ★0201c／e（2026-11-12・B(aa)） */ /* ★0201（2026-11-11・B(z) punch_self_impl／staff_pin_self_set／cast_pin_self_set） */ /* ★0200（2026-11-10・B(y)）: auth_register_access／auth_cast_check_allowed／kiosk_person_active_of／kiosk_person_touch＝219→223 */ /* ★0198（2026-11-09・B(x)）: cast_day_applied_of／cast_loan_grant＝217→219 */ /* ★0196（2026-11-06・B(x)）: kiosk_person_claim／kiosk_person_end＝215→217 */ /* ★0195（2026-11-05・B(w)）: deduction_rule_casts_get／line_link_block／line_link_remove＝212→215 */ /* ★0194（2026-11-04・B(v)）: kiosk_stock_levels＝211→212 */ /* ★0193（2026-11-04・B(u)）: 208→211 */ /* ★0192（2026-11-02・B(t)）: cast_pin_status／demo_reset_mark_failed＝206→208 */ /* ★0190／0191（2026-10-30・B(s)）: duty_gate_of／on_duty_of／assert_on_duty／kiosk_device_bind／kiosk_device_unbind／setup_draft_set＝200→206 */ /* ★0188（2026-10-29 手貼り）: B(r) +2（withholding_rate_of／withholding_calc）＝198→200 */ /* ★0187（2026-10-29）: B(q) +2（ext_menu_build／ext_menu_pick）−1（remove_store_special_day→A13）＝197→198 */ /* ★0183／0185／0186（2026-10-27）: B(p) +11＝186→197 */ /* ★0175 v2／0176／0177（便 ON-1）: B(o) +32＝154→186 */ /* ★0174（便 P173）: B(c) +1（staff_punch）・B(d) +1（kiosk_staff_list）＝152→154 */ /* ★0172: B(f) +1（terms_accepted_version_ok）・B(m) +1（terms_accept）＝150→152 */ `got ${docExcluded.size}`); // ★0171: B(f) +1（get_cast_sales_rank）＝149→150 // ★0163: B(a) +1（demo_entries_purge）・ // ★0153: B(f) +2（names／sales_summary＝裁定307-1）・★0155: +7（B(a) 1・B(f) 4・B(m) 2）・★0161: B(a) +1（punch_seq_check）・★0162: B(a) +5

    // ★E8-6c（裁定 E8-6-9・教訓21）: 名簿の全数同期を機械で強制＝live pg_proc 全数 = 正本 A∪B。
    //   ゲート入り新設は pin 波及で赤になるが、非ゲート新設はどの pin も赤にしないまま名簿から漏れる
    //   （0093/0094 で実証＝教訓20）。この assert が silent drift を恒久的に赤にする。
    const docAll = new Set([...docTargets, ...docExcluded]);
    const liveOnly = [...liveNames].filter((n) => !docAll.has(n));
    check("段47-1 ★live 全数 = 正本 A∪B（非ゲート新設の名簿漏れゼロ・教訓21）",
      liveOnly.length === 0 && docAll.size === liveNames.size,
      `liveOnly=[${liveOnly.join(",")}] docAll=${docAll.size} live=${liveNames.size}`);

    const { rows: gated } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and p.prosrc like '%billing locked%' order by p.proname`);
    const liveGated = new Set(gated.map((r) => r.proname as string));
    check("段47-1 live のゲート済み関数の本数（数は式）", liveGated.size === 250 /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46（ゲートつき +1）・check_split_follow を B(bk)（+1） */ /* ★次の便（0351 の set_staffing_need_day を A45 に収載＝ゲートつき +1・12/18 に CC が適用）: 248→249 */ /* ★便 11（0355 の shift_plan_marks_set・shift_plan_confirm を A44 に収載＝ゲートつき +2・12/17 18:10:23 に CC が適用）: 246→248 */ /* ★便 8（0352 で owner_transfer を消した・12/17 10:00:14・0350 で daily_report_repeat_ids を足した・10:00:26）: 247→246 */ /* ★門 7（0314 help_ai_take に課金の柵＝12/12 15:20:47 に CC が適用・B(bf) から A43 へ）: 246→247 */ /* ★束 T（0292 の 6 本・0293 の 1 本＝ゲート内蔵・載せ直しで足した pin）: 239→246 */ /* ★束 F: 238→239 */ /* ★束 E-2: 232→238 */ /* ★束 E: 228→232 */ /* ★0275（A34 1 本・束 D） */ /* ★0274（A33 1 本・束 P） */ /* ★0217（2026-11-26 14:42・A32 set_ext_shimei_fee 1 本） */ /* ★0210 版 3（A31 3 本） */ /* ★0214 版 2（A30 2 本） */ /* ★0213（2026-11-25・A29 set_punch_round） */ /* ★0211（2026-11-25・A28 2 本） */ /* ★0208（2026-11-25・A27 set_cast_rank_shift_time） */ /* ★0203 版 4（A26 4 本） */ /* ★0201q */ /* ★0201d */ /* ★0201i */, /* ★0201c／e（2026-11-12・A22 4 本） */ /* ★0201（2026-11-11・A21 set_store_manager_punch） */  /* ★0200（2026-11-10・A20 staff_labor_mark_paid／unmark_paid・A8 の店のレジ使用 setter は drop） */ /* ★0198（2026-11-09・A19 cast_loan_repay） */ /* ★0197（2026-11-06・A18 register_day_grant_set） */ // ★0195: 198→201 // ★0193: 195→198 // ★0192（2026-11-02）: 188→195（A15） // ★0190（2026-10-30）: 186→188（kiosk_reactivate／kiosk_delete） // ★0187（2026-10-29）: 185→186（remove_store_special_day） // ★2026-10-27 手貼り: 181→185 // ★0175 v2／0176（便 ON-1）: 160→181 // ★0173: 159→160（check_set_ext_rule） // ★0172: 158→159（set_cast_dependents_form） // ★0171: 157→158（set_store_norm_axes） // ★0169: 156→157・★0167: 155→156・★0166: 154→155
       `got ${liveGated.size}`);

    const missing = [...docTargets].filter((n) => !liveGated.has(n));
    const extra = [...liveGated].filter((n) => !docTargets.has(n));
    check("段47-1 ★対象→live: 正本の123本すべてにゲートが入っている", missing.length === 0, missing.join(","));
    check("段47-1 ★live→対象: ゲート済みに正本外の関数が混ざらない", extra.length === 0, extra.join(","));
    const leaked = [...docExcluded].filter((n) => liveGated.has(n));
    check("段47-1 ★除外83本にゲートが入っていない", leaked.length === 0, leaked.join(","));

    // zero-arg ラッパを呼ぶ RPC = 0（設計 §3・service 文脈の silently false 罠を構造で封じる）
    const { rows: wrap } = await db.query(`
      select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and p.proname <> 'auth_org_billing_writable'
         and p.prosrc like '%auth_org_billing_writable%'`);
    check("段47-1 ★zero-arg ラッパを呼ぶ RPC = 0（引数版のみ使用）", wrap.length === 0, wrap.map((r) => r.proname).join(","));
    // 述語参照の総数（92 ＋ ラッパ自身の本文1本）
    const { rows: refs } = await db.query(`
      select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public' and p.prosrc like '%billing_writable_of%'`);
    check("段47-1 述語を参照する関数の本数（数は式）（ゲート済み＋ラッパ自身）", refs[0].n === 252 /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46（ゲートつき +1）・check_split_follow を B(bk)（+1） */ /* ★次の便（0351 の set_staffing_need_day を A45 に収載＝ゲートつき +1・12/18 に CC が適用）: 250→251 */ /* ★便 11（0355 の shift_plan_marks_set・shift_plan_confirm を A44 に収載＝ゲートつき +2・12/17 18:10:23 に CC が適用）: 248→250 */ /* ★便 8（0352 で owner_transfer を消した・12/17 10:00:14・0350 で daily_report_repeat_ids を足した・10:00:26）: 249→248 */ /* ★門 7（0314 help_ai_take に課金の柵＝12/12 15:20:47 に CC が適用・B(bf) から A43 へ）: 248→249 */ /* ★0311（束 OPSTESTER・門 3 2026-12-10）: 247→248＝ops_org_set_tester の本文の注に billing_writable_of の字が 1 か所（呼んではいない・billing locked も持たない＝除外の名簿 B(be) のまま）・束の数の pin に入っていなかった */ /* ★束 T（0292 の 6 本・0293 の 1 本＝ゲート内蔵・載せ直しで足した pin）: 240→247 */ /* ★束 F: 239→240 */ /* ★束 E-2（0283〜0285・2026-12-08 18:52 CC が適用・GRANTS_DIFF_E2_1208 の新しい 6 本＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 233→239 */ /* ★束 E: 229→233 */ /* ★0275（A34 1 本・束 D） */ /* ★0274（A33 1 本・束 P） */ /* ★0217（A32 1 本） */ /* ★0210 版 3（A31 3 本） */ /* ★0214 版 2（A30 2 本） */ /* ★0213（2026-11-25・A29 set_punch_round） */ /* ★0211（2026-11-25・A28 2 本） */ /* ★0208（2026-11-25・A27 set_cast_rank_shift_time） */ /* ★0203 版 4（A26 4 本） */ /* ★0201q */ /* ★0201d */ /* ★0201i */, /* ★0201c／e（2026-11-12） */ /* ★0201（2026-11-11・A21 set_store_manager_punch） */  /* ★0200（2026-11-10・A20 staff_labor_mark_paid／unmark_paid・A8 の店のレジ使用 setter は drop） */ /* ★0198（2026-11-09・A19） */ /* ★0197（2026-11-06・A18 register_day_grant_set） */ // ★0195: 199→202 // ★0193: 196→199 // ★0192: 189→196 // ★0190（2026-10-30）: 187→189 // ★0187（2026-10-29）: 186→187 // ★2026-10-27 手貼り: 182→186 // ★便 ON-1: 161→182 // ★0173: 160→161 // ★0172: 159→160 // ★0171: 158→159 // ★0169: 157→158・★0167: 156→157・★0166: 155→156
       `got ${refs[0].n}`);
    // 挿入行の形が全92本で同一（引数2種のみ）
    const { rows: shapes } = await db.query(`
      select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
       where n.nspname='public'
         and (p.prosrc like '%if not public.billing_writable_of(v_org) then raise exception ''billing locked''; end if;%'
           or p.prosrc like '%if not public.billing_writable_of(public.auth_org_id()) then raise exception ''billing locked''; end if;%')`);
    // ★起票91 解消（0159）: kiosk_transport_issue のゲート行を v_org 形へ＝規約外 0 本・形 149＝ゲート済み 149 と一致
    check("段47-1 挿入行の形が全201本で規約どおり（引数は v_org / auth_org_id() の2種のみ）", shapes[0].n === 250 /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46（ゲートつき +1）・check_split_follow を B(bk)（+1） */ /* ★次の便（0351 の set_staffing_need_day を A45 に収載＝ゲートつき +1・12/18 に CC が適用）: 248→249 */ /* ★便 11（0355 の shift_plan_marks_set・shift_plan_confirm を A44 に収載＝ゲートつき +2・12/17 18:10:23 に CC が適用）: 246→248 */ /* ★便 8（0352 で owner_transfer を消した・12/17 10:00:14・0350 で daily_report_repeat_ids を足した・10:00:26）: 247→246 */ /* ★門 7（0314 help_ai_take に課金の柵＝12/12 15:20:47 に CC が適用・B(bf) から A43 へ）: 246→247 */ /* ★束 T（0292 の 6 本・0293 の 1 本＝ゲート内蔵・載せ直しで足した pin）: 239→246 */ /* ★束 F: 238→239 */ /* ★束 E-2（0283〜0285・2026-12-08 18:52 CC が適用・GRANTS_DIFF_E2_1208 の新しい 6 本＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 232→238 */ /* ★束 E: 228→232 */ /* ★0275（A34 1 本・束 D） */ /* ★0274（A33 1 本・束 P） */ /* ★0217（2026-11-26 14:42・A32 set_ext_shimei_fee 1 本） */ /* ★0210 版 3（A31 3 本） */ /* ★0214 版 2（A30 2 本） */ /* ★0213（2026-11-25・A29 set_punch_round） */ /* ★0211（2026-11-25・A28 2 本） */ /* ★0208（2026-11-25・A27 set_cast_rank_shift_time） */ /* ★0203 版 4（A26 4 本） */ /* ★0201q */ /* ★0201d */ /* ★0201i */, /* ★0201c／e（2026-11-12） */ /* ★0201（2026-11-11・A21 set_store_manager_punch） */  /* ★0200（2026-11-10・A20） */ /* ★0198（2026-11-09・A19） */ /* ★0197（2026-11-06・A18 register_day_grant_set） */ // ★0195: 198→201 // ★0193: 195→198 // ★0192: 188→195 // ★0190（2026-10-30）: 186→188 // ★0187（2026-10-29）: 185→186 // ★2026-10-27 手貼り: 181→185 // ★便 ON-1: 160→181 // ★0173: 159→160 // ★0172: 158→159 // ★0171: 157→158 // ★0169: 156→157（check_nomination_rate_apply は v_org 形）★0167: 155→156（set_cast_shift_request_mode は v_org 形）★0166: 154→155（set_product_track_stock は v_org 形）
       `got ${shapes[0].n}`);
  }

  // ══════════════════════════════════════════════════════════
  // 2 述語真理値表（5 status × trialing 期限 × 行なし/null）
  // ══════════════════════════════════════════════════════════
  const { data: orgRow } = await admin.from("orgs").select("id").eq("name", ORG_A).single();
  const orgAId = orgRow!.id as string;
  const { data: storeRow } = await admin.from("stores").select("id").eq("name", STORE_A1).single();
  const storeA1 = storeRow!.id as string;

  // 元値の退避（finally 復元用）
  const { data: origBilling } = await admin.from("org_billing").select("*").eq("org_id", orgAId).maybeSingle();
  const setBilling = async (patch: Record<string, unknown>) => {
    const { error } = await admin.from("org_billing").update(patch).eq("org_id", orgAId);
    if (error) throw new Error(`org_billing 更新: ${error.message}`);
  };
  const writable = async (): Promise<boolean> =>
    (await db.query(`select public.billing_writable_of($1) as w`, [orgAId])).rows[0].w as boolean;

  // ★除外側テストで実生成される行の id を捕捉して finally で id 指定削除する
  //   （時間窓や日付での一括 delete は他段の fixture を巻き込みうるため使わない）
  const created = { punches: [] as string[], wishes: [] as string[] };

  try {
    const future = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const pastTs = new Date(Date.now() - 7 * 86_400_000).toISOString();
    // 5 status × trial 未来（trialing 以外は trial 期限に依存しない）
    const table: Array<[string, string, boolean]> = [
      ["trialing", future, true], ["active", future, true], ["past_due", future, true],
      ["canceled", future, false], ["inactive", future, false],
    ];
    for (const [st, te, expect] of table) {
      await setBilling({ status: st, trial_ends_at: te });
      check(`段47-2 述語: status=${st}・trial 未来 → ${expect}`, (await writable()) === expect, `got ${await writable()}`);
    }
    // ★trialing の期限境界（データ生成のみ・時計モック不使用）
    await setBilling({ status: "trialing", trial_ends_at: pastTs });
    check("段47-5 ★trialing かつ trial_ends_at 過去 → false（期限切れは述語内で倒れる）", (await writable()) === false);
    await setBilling({ status: "trialing", trial_ends_at: future });
    check("段47-5 ★trialing かつ trial_ends_at 未来 → true", (await writable()) === true);
    // active は trial 期限が過去でも true（期限判定は trialing のみに効く）
    await setBilling({ status: "active", trial_ends_at: pastTs });
    check("段47-5 active は trial 期限 過去でも true（期限判定は trialing 限定）", (await writable()) === true);
    // 行なし / null（fail-closed）
    const ghost = randomUUID();
    check("段47-2 ★行なし org → false（fail-closed）",
      ((await db.query(`select public.billing_writable_of($1) as w`, [ghost])).rows[0].w) === false);
    check("段47-2 ★null 引数 → false（fail-closed）",
      ((await db.query(`select public.billing_writable_of(null) as w`)).rows[0].w) === false);

    // ══════════════════════════════════════════════════════════
    // 3 locked org runtime（inactive へ倒して対象/除外の実挙動を確認）
    // ══════════════════════════════════════════════════════════
    const owner = await signIn("ownerA");
    const mgr = await signIn("managerA1");
    const castA = await signIn("castA1a");

    // 事前に「通る」ことを確認するための準備（active 状態で伝票を1枚開けておく）
    await setBilling({ status: "active", trial_ends_at: future });
    const { data: seatRow } = await admin.from("seats").insert({
      org_id: orgAId, store_id: storeA1, name: "NOX-VERIFY-段47卓", kind: "卓", sort_order: 9947, is_active: true,
    }).select("id").single();
    const seatId = seatRow!.id as string;
    const { data: preOpen, error: ePre } = await mgr.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
    check("段47-3（準備）active 状態では check_open が通る", !ePre && typeof preOpen === "string", ePre?.message);
    const openCheckId = preOpen as string;

    // ★locked へ
    await setBilling({ status: "inactive" });
    check("段47-3（前提）述語が false になった", (await writable()) === false);

    // 対象代表: 規則A（kiosk 腕）2本
    const { error: eOpen } = await mgr.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
    check("段47-3 規則A check_open が 'billing locked'", locked(eOpen), eOpen?.message ?? "通ってしまった");
    const { error: ePay } = await mgr.rpc("check_pay", {
      p_check_id: openCheckId, p_method: "cash", p_amount: 1000, p_pay_group: "A", p_tendered: 1000, p_idem_key: randomUUID(),
    });
    check("段47-3 規則A check_pay が 'billing locked'", locked(ePay), ePay?.message ?? "通ってしまった");
    // 規則B 2本
    const { error: eSeat } = await owner.rpc("set_seat", {
      p_id: null, p_store_id: storeA1, p_name: "NOX-VERIFY-段47-locked卓", p_kind: "卓", p_sort_order: 9948, p_is_active: true,
    });
    check("段47-3 規則C set_seat が 'billing locked'", locked(eSeat), eSeat?.message ?? "通ってしまった");
    const { error: ePin } = await owner.rpc("set_staff_pin", { p_membership_id: randomUUID(), p_pin: "1234" });
    check("段47-3 規則B set_staff_pin が 'billing locked'（auth より後・入力検証より前）",
      locked(ePin), ePin?.message ?? "通ってしまった");
    // 規則C 2本
    const { error: eComp } = await owner.rpc("set_comp_plan", {
      p_id: null, p_store_id: storeA1, p_name: "NOX-VERIFY-段47プラン", p_base: 5000,
      p_hon_back: 4000, p_jonai_back: 1500, p_dohan_back: 4000,
      p_sales_slide: [], p_point_slide: [], p_is_active: true,
      p_hon_back_mode: "per_count", p_hon_back_rate: null, p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
    });
    check("段47-3 規則C set_comp_plan が 'billing locked'", locked(eComp), eComp?.message ?? "通ってしまった");
    const { error: eNotice } = await mgr.rpc("notice_create", {
      p_title: "NOX-VERIFY-段47", p_body: "locked test", p_audience: "all", p_pinned: false, p_until: null,
    });
    check("段47-3 規則C notice_create が 'billing locked'", locked(eNotice), eNotice?.message ?? "通ってしまった");
    // 規則D 2本
    const { error: ePrice } = await owner.rpc("set_pricing_rule", {
      p_id: null, p_store_id: storeA1, p_fee_kind: "set", p_seat_kind: null, p_dow_mask: 127,
      p_time_from_min: 1200, p_time_to_min: 1260, p_rank_id: null, p_amount: 5000,
      p_duration_min: 60, p_priority: 1, p_is_active: true,
    });
    check("段47-3 規則D set_pricing_rule が 'billing locked'", locked(ePrice), ePrice?.message ?? "通ってしまった");
    // ★mig0112: 新設 set_store_tax_config も locked 中は拒否（A8 追補の runtime 代表＝名簿+1 と対）
    const { error: eTaxCfg } = await owner.rpc("set_store_tax_config", {
      p_store_id: storeA1, p_business_tax_status: "taxable", p_price_display: "tax_included",
      p_invoice_status: "unregistered", p_invoice_reg_no: null, p_tax_rounding: "floor",
      p_card_surcharge_rate: null,
    });
    check("段47-3 規則B set_store_tax_config が 'billing locked'（mig0112 追補）",
      locked(eTaxCfg), eTaxCfg?.message ?? "通ってしまった");
    // ★mig0115: set_comp_component も locked 中は拒否（A7 追補の runtime 代表＝名簿+1 と対）
    const { error: eComp2 } = await owner.rpc("set_comp_component", {
      p_id: null, p_plan_id: randomUUID(), p_kind: "guarantee_min", p_mode: "amount",
      p_amount: 1000, p_rate: null, p_params: {}, p_priority: 100, p_is_active: true,
    });
    check("段47-3 規則B set_comp_component が 'billing locked'（mig0115 追補）",
      locked(eComp2), eComp2?.message ?? "通ってしまった");
    const { error: eStaff } = await owner.rpc("staff_create", {
      p_auth_user_id: randomUUID(), p_email: "nox-verify-dan47@example.com", p_name: "段47", p_store_id: storeA1, p_role: "staff",
    });
    check("段47-3 規則D staff_create が 'billing locked'", locked(eStaff), eStaff?.message ?? "通ってしまった");

    // ★kiosk 腕: kiosk セッションでも locked になることの構造的担保。
    //   kiosk 経路は device token セッションを要するが、ゲートは v_org（= coalesce(auth_org_id, auth_kiosk_org_id)）
    //   を引数に取る**同一の1行**であり、kiosk 経路では v_org が auth_kiosk_org_id() 由来になるだけ。
    //   ＝「認証経路が違っても同じ述語・同じ org に落ちる」ことを prosrc で機械確認する（設計 §3/§4）。
    {
      const { rows: kioskArm } = await db.query(`
        select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
         where n.nspname='public' and p.proname = 'check_open'
           and p.prosrc like '%coalesce(public.auth_org_id(), public.auth_kiosk_org_id())%'
           and p.prosrc like '%billing_writable_of(v_org)%'`);
      check("段47-3 ★kiosk 腕: check_open は v_org（auth_org_id ∨ auth_kiosk_org_id）を引数にゲートしている",
        kioskArm[0].n === 1, `got ${kioskArm[0].n}`);
      check("段47-3 ★kiosk 腕: その check_open が runtime で locked 拒否（org 単位で倒れる＝経路非依存）", locked(eOpen));
      const { rows: armAll } = await db.query(`
        select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
         where n.nspname='public'
           and p.prosrc like '%coalesce(public.auth_org_id(), public.auth_kiosk_org_id())%'
           and p.prosrc like '%billing_writable_of(v_org)%'`);
      check("段47-3 ★kiosk 腕を持つ対象19本すべてが v_org 引数でゲート済み（0089 extension・0090 set_people・0091 line_set_group・★0152 check_referral_set／remove 込み・0148 check_add_referral は drop）", armAll[0].n === 31 /* ★便 B の画面の便（0357・12/21 16:22:56 に CC が適用）: check_line_split を A46（ゲートつき +1）・check_split_follow を B(bk)（+1） */ /* ★束 E-2（5 腕の 5 本＝check_set_started_at は端末の腕なし）: 25→30 */ /* ★束 E（0278〜0282・2026-12-08 CC が適用）: check_ext_cancel・check_ext_correct（0280）・check_leave_share・check_leave_record（0281）＝同じ 5 腕の fail-closed（GRANTS_DIFF_1208 の 4 本）: 21→25 */, `got ${armAll[0].n}`); // ★0201d（2026-11-13 夜）: register_special_open（kiosk 腕＝coalesce(auth_org_id, auth_kiosk_org_id)＋billing_writable_of(v_org)）で 20→21 // ★0173（裁定385 追補・便 P173）: check_set_ext_rule（kiosk 腕）で 19→20 // ★0153: bottle_keep_out（kiosk 腕）+1＝19
    }

    // 除外代表: ★実際に成功する（read-only 失効の要＝止めない側。「locked が出ない」だけでは弱い）
    const { data: punchId, error: ePunch } = await castA.rpc("punch_self", { p_type: "in" });
    // ★0161（裁定327）: 打刻は順序検査つき＝castA の当日の状態次第で 'already in'／'already out' が返る。それも「ゲート（locked）を通過して本体に到達した」証拠＝通過扱い・locked は不可。
    const seqWord = /already in|already out|no open punch/.test(ePunch?.message ?? "");
    check("段47-3 ★除外 punch_self は locked 中でも成功する（打刻＝事実記録・止めない・★0161: 順序検査の拒否語は通過扱い）",
      ((!ePunch && typeof punchId === "string") || seqWord) && !locked(ePunch), ePunch?.message ?? `got ${JSON.stringify(punchId)}`);
    if (typeof punchId === "string") created.punches.push(punchId);
    const { data: runRows, error: eRun } = await mgr.rpc("payroll_run_create", { p_store_id: storeA1, p_period: "2029-07" });
    check("段47-3 ★除外 payroll_run_create は locked 中でも成功する（給与＝清算・止めない）",
      !eRun && Array.isArray(runRows) && runRows.length === 1, eRun?.message ?? JSON.stringify(runRows));
    // ★0103 追随: 提出可能日は「自店の open 期間内」のみ＝seed:f0 の常設 open 期間（2026-07-01〜31）
    //   内の 07-22 を使う（rls F1d の 07-15 と別日＝duplicate wish 回避）。前 run 残骸は下の掃除で除去済み。
    // ★0277（裁定589-d・590 Q4・12/8 R2-V の張り替え＝verify_after_0277.patch）: 受付は期間を見ず「今日（営業日）〜来月の末日」（2026-07-22 は 'past date'）＝来月の 22 日
    //   （rls F1d の来月 5／6 日・anon-guard 段26 の来月 15／17／18 日と別日）。locked 中でも成功する（事実記録）事を見るのは同じ
    const wish47 = (() => { const b = new Date(Date.now() + 3 * 3600_000); return new Date(Date.UTC(b.getUTCFullYear(), b.getUTCMonth() + 1, 22)).toISOString().slice(0, 10); })();
    await admin.from("shift_wishes").delete().eq("store_id", storeA1).eq("date", wish47); // 裁定E: 前 run 残骸の掃除（失敗中断に備えた冪等化）
    const { data: wishId, error: eWish } = await castA.rpc("shift_wish_submit", { p_date: wish47, p_start_hm: "20:00", p_end_hm: "24:00" });
    check("段47-3 ★除外 shift_wish_submit は locked 中でも成功する（希望提出＝事実記録）",
      !eWish && typeof wishId === "string", eWish?.message ?? `got ${JSON.stringify(wishId)}`);
    if (typeof wishId === "string") created.wishes.push(wishId);
    const { error: eRecv } = await mgr.rpc("receivable_collect", {
      p_receivable_id: randomUUID(), p_biz_date: "2029-07-15", p_method: "cash", p_note: null, p_idem_key: randomUUID(),
    });
    check("段47-3 ★除外 receivable_collect は locked を出さない（清算・不在 id ゆえ別エラー）",
      !locked(eRecv), eRecv?.message ?? "ok");
    const { error: eDaily } = await mgr.rpc("daily_report_close", {
      p_store_id: storeA1, p_biz_date: "2029-07-15", p_expense: 0, p_cash_payout: 0, p_cash_float: 0,
      p_counted_cash: null, p_note: null, p_force: false, p_idem_key: randomUUID(),
    });
    check("段47-3 ★除外 daily_report_close は locked を出さない（清算・事実記録）",
      !locked(eDaily), eDaily?.message ?? "ok");

    // ★SELECT / 一覧は読める（「見える・出せる」原則）
    const { data: selSeats, error: eSelSeat } = await mgr.from("seats").select("id").eq("store_id", storeA1);
    check("段47-3 ★locked でも seats を SELECT できる", !eSelSeat && (selSeats ?? []).length > 0, eSelSeat?.message);
    const { data: selChecks, error: eSelChk } = await mgr.from("checks").select("id").limit(5);
    check("段47-3 ★locked でも checks を SELECT できる", !eSelChk, eSelChk?.message);
    const { data: selProd, error: eSelProd } = await mgr.from("products").select("id").limit(5);
    check("段47-3 ★locked でも products を SELECT できる（エクスポート源は不触）", !eSelProd, eSelProd?.message);
    const { data: salesRows, error: eSales } = await mgr.rpc("get_cast_sales", {
      p_store_id: storeA1, p_from: "2029-07-01", p_to: "2029-07-31",
    });
    check("段47-3 ★locked でも読取 RPC（get_cast_sales）が通る", !eSales && Array.isArray(salesRows), eSales?.message);

    // ══════════════════════════════════════════════════════════
    // 4 auth 順序（未認証は billing より先に forbidden）
    // ══════════════════════════════════════════════════════════
    const { error: eAnonOpen } = await anon.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
    check("段47-4 ★anon check_open は 'billing locked' ではなく BLOCKED/forbidden（anon-guard の面不変）",
      !locked(eAnonOpen) && !!eAnonOpen, eAnonOpen?.message ?? "通ってしまった");
    const { error: eAnonComp } = await anon.rpc("set_comp_plan", {
      p_id: null, p_store_id: storeA1, p_name: "x", p_base: 1, p_hon_back: 0, p_jonai_back: 0, p_dohan_back: 0,
      p_sales_slide: [], p_point_slide: [], p_is_active: true,
    });
    check("段47-4 ★anon set_comp_plan も billing より先に遮断",
      !locked(eAnonComp) && !!eAnonComp, eAnonComp?.message ?? "通ってしまった");

    // 復帰確認: active に戻すと対象 RPC が再び通る
    await setBilling({ status: "active", trial_ends_at: future });
    const { data: reopen, error: eReopen } = await mgr.rpc("check_open", { p_seat_id: seatId, p_people: 1, p_nom_type: "free" });
    check("段47-3 ★active へ復帰すると check_open が再び通る（可逆）", !eReopen && typeof reopen === "string", eReopen?.message);
    if (typeof reopen === "string") {
      await admin.from("check_lines").delete().eq("check_id", reopen);
      await admin.from("checks").delete().eq("id", reopen);
    }
  } finally {
    // ══════════════════════════════════════════════════════════
    // 6 fixture 復元（org_billing を元値へ・段47 生成物の掃除）
    // ══════════════════════════════════════════════════════════
    if (origBilling) {
      await admin.from("org_billing").update({
        status: origBilling.status, trial_ends_at: origBilling.trial_ends_at,
        interval: origBilling.interval, collection_method: origBilling.collection_method,
        quantity: origBilling.quantity, current_period_end: origBilling.current_period_end,
      }).eq("org_id", orgAId);
    }
    const { data: seats47 } = await admin.from("seats").select("id").like("name", "NOX-VERIFY-段47%").in("org_id", await verifyOrgIdsOrThrow(admin)); // ★門 13（案 A）: 消す席を会社でも絞る
    const seatIds = (seats47 ?? []).map((r) => r.id as string);
    if (seatIds.length) {
      const { data: chks } = await admin.from("checks").select("id").in("seat_id", seatIds);
      const ids = (chks ?? []).map((r) => r.id as string);
      if (ids.length) {
        for (const t of ["check_cast_backs", "payments", "check_lines", "check_nominations", "receivables"]) {
          await admin.from(t).delete().in("check_id", ids);
        }
        await admin.from("checks").delete().in("id", ids);
      }
      await admin.from("seats").delete().in("id", seatIds);
    }
    await admin.from("comp_plans").delete().like("name", "NOX-VERIFY-段47%").in("org_id", await verifyOrgIdsOrThrow(admin)); // ★門 13（案 A）: 会社でも絞る
    await admin.from("payroll_runs").delete().eq("store_id", storeA1).eq("period", "2029-07");
    // ★除外側テストの生成物は id 指定で消す（他段の fixture を巻き込まない）
    if (created.wishes.length) await admin.from("shift_wishes").delete().in("id", created.wishes);
    if (created.punches.length) await admin.from("punches").delete().in("id", created.punches);
    await admin.from("daily_reports").delete().eq("store_id", storeA1).eq("biz_date", "2029-07-15");
  }

  // 掃除 assert（復元の実測）
  {
    const { data: after } = await admin.from("org_billing").select("status, trial_ends_at").eq("org_id", orgAId).single();
    check("段47-6 ★fixture 復元: org_billing.status が元値へ戻った",
      after?.status === (origBilling?.status ?? "active"), `got ${after?.status}`);
    const { rows: w } = await db.query(`select public.billing_writable_of($1) as w`, [orgAId]);
    check("段47-6 ★復元後は writable=true（後続スイートの前提を壊さない）", w[0].w === true, `got ${w[0].w}`);
    const { data: seatsLeft } = await admin.from("seats").select("id").like("name", "NOX-VERIFY-段47%");
    check("段47-6 掃除確認: 段47 の専用卓 0行", (seatsLeft ?? []).length === 0, `got ${(seatsLeft ?? []).length}`);
    const { data: plansLeft } = await admin.from("comp_plans").select("id").like("name", "NOX-VERIFY-段47%");
    check("段47-6 掃除確認: 段47 のプラン 0行", (plansLeft ?? []).length === 0, `got ${(plansLeft ?? []).length}`);
    const { data: runLeft } = await admin.from("payroll_runs").select("id").eq("store_id", storeA1).eq("period", "2029-07");
    check("段47-6 掃除確認: 段47 の payroll_run 0行", (runLeft ?? []).length === 0, `got ${(runLeft ?? []).length}`);
    // ★除外側の生成物（打刻・希望）が残っていない＝anon-guard/rls の固定カウントを汚さない
    const { data: pLeft } = created.punches.length
      ? await admin.from("punches").select("id").in("id", created.punches) : { data: [] };
    const { data: wLeft } = created.wishes.length
      ? await admin.from("shift_wishes").select("id").in("id", created.wishes) : { data: [] };
    check("段47-6 ★掃除確認: 除外側で生成した打刻・シフト希望 0行（後続スイートの固定カウント非汚染）",
      (pLeft ?? []).length === 0 && (wLeft ?? []).length === 0,
      `punch=${(pLeft ?? []).length} wish=${(wLeft ?? []).length}`);
  }

  await db.end();
  for (const f of fails) console.error("  FAIL:", f);
  if (fails.length) { console.error(`verify:nox-billing FAIL ${fails.length} / pass ${pass}`); process.exit(1); }
  console.log(`verify:nox-billing ALL PASS (${pass} assertions)`);
}

main().catch((e) => {
  console.error("verify:nox-billing 実行エラー:", e?.message ?? e);
  process.exit(1);
});
