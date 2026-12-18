// ★M-122（2026-11-09）: デモ reset の wipe（demo_org_reset の c_wipe）に入っていない表を、route 側で「子から親へ」先に消す。
//   背景＝11/09 06:11 ACE の wipe が 500＝「update or delete on table "memberships" violates foreign key constraint "availability_terms_updated_by_fkey"」。
//   0175 v2 以降に増えた表（availability／availability_terms／cast_day_deductions／register_day_grants／staff_allowances／kiosk_qr_* …）は c_wipe に無く、
//   no-action の FK（availability_terms.updated_by → memberships・kiosk_qr_claims.* → memberships／kiosk_devices／kiosk_sessions）が親の削除を止める。
//   DB の c_wipe の直し（0198 ★5＝6 表）は手貼り待ち＝それまでも落ちないよう route（service role）が先に消す。DDL なし。
//   表が増えたときは verify:nox-wipe-cover（pg 直結＝org_id を持つ全表が c_wipe∪c_keep∪PREWIPE∪KEEP_EXTRA に入っているか）が赤になる。
import type { SupabaseClient } from "@supabase/supabase-js";
import { mig0213On, mig0214On, mig0292On } from "../rules-0175/flag"; // ★0213／0214（0212 の 3 表は消さない名簿へ＝下の DEMO_KEEP_EXTRA）

/** org_id で消す表＝子から親へ（cast_rate_history → slide_decisions は set null・kiosk_qr_claims → kiosk_sessions／kiosk_devices／memberships は no action＝wipe の前に必ず消す） */
export const DEMO_PREWIPE_TABLES: readonly string[] = [
  "check_ext_nominations", "check_extensions", "check_leaves",   // ★束 E（0278・0281・2026-12-08 本番適用・相談役 12/8「追記 14 への返事」の 2）: 子が先（指名→延長の回→途中で帰るの記録）。checks の削除で連鎖して消えるが、store_id→stores・cast_id→casts・org_id→orgs は no action＝wipe の前に route が先に消す（line_id→check_lines は set null）・DDL なし
  "cast_rate_history", "kiosk_qr_claims",
  "attendance_contacts", "cast_notifications", "contact_changes",   // ★0198 ★5（2026-11-09 手貼り）: availability_terms／availability／cast_day_deductions／deduction_rule_casts／register_day_grants／staff_allowances は c_wipe へ移った＝ここから外す
  "line_bind_tokens", "line_links", "line_push_log", "norm_shortfall_intents", "payroll_employee_deductions", "payroll_withholding_overrides",
  "plan_event_bonuses", "plan_norm_tiers", "plan_rate_bands", "punch_corrections", "punch_round_consents", "setup_drafts",
  "shift_period_needs", "slide_decisions", "staff_attendance_days", "staff_attendance_locks", "staff_invites",   // ★0200 ★8（2026-11-10 手貼り）: staff_labor_confirmed は c_wipe へ（支払い記録 → 確定額の順で DB が消す）＝ここから外す
  "staff_sensitive", "store_special_days",
  "shift_plan_marks",   // ★0355（便 11・2026-12-17 18:10:23 に CC が適用）: 外した跡と相談の印（FK は org／store／cast が cascade・created_by は set null＝wipe を止めないが、名簿に載せる＝wipe-cover・punch_round_rules と同じ扱い・service_role の DELETE は残っている）
  "staffing_need_overrides",   // ★0351（次の便・2026-12-18 18:04:02 に CC が適用）: 日ごとの必要人数の上書き（FK は org が no action・store が cascade＝名簿に載せて先に消す・shift_plan_marks と同じ扱い・service_role の DELETE は残っている）
  "cast_employment",   // ★0206 版 2（2026-11-24 08:05 適用）: 契約区分の履歴（casts の削除で連鎖して消えるが、store_id→stores は no action＝wipe の前に route が先に消す・DDL なし・入れ直しのデモには行が無い＝今の値で計算）
  ...(mig0213On() ? ["punch_round_rules"] : []),   // ★0213（相談役 11/25 の D4）: 丸めの履歴（stores の削除で連鎖して消えるが、名簿に載せる＝wipe-cover・旗 false の間は表が無い＝消さない）
  ...(mig0214On() ? ["punch_breaks"] : []),
  ...(mig0292On() ? ["shift_tier_assignments", "shift_tier_exclusions", "shift_tier_runs", "shift_tiers"] : []),   // ★0292（束 T・起票168）: 子が先（人×期の段 → 対象外 → 判定の記録 → 段の表）。stores／casts の削除で連鎖して消えるが、assignments.tier_id→shift_tiers は no action＝名簿に載せて先に消す（旗 false の間は表が無い＝消さない）        // ★0214（D5）: 休憩（casts・memberships の削除で連鎖して消える・旗 false の間は表が無い）
];
/** org_id が無く、端末（kiosk_devices）経由で消す表 */
export const DEMO_PREWIPE_BY_DEVICE: readonly string[] = ["kiosk_qr_keys"];
/** org_id を持つが消さない表（users と同じく残す＝demo_entries は /demo の入場ログ・member_profiles は users の属性） */
//   ★0202a（2026-11-21 本番適用）: ops_audit_logs は運営の監査（会社をまたぐ・会社を消すと org_id が null で残る）＝デモの wipe では消さない（デモの会社には運営の操作を許さない＝行は出来ない）
export const DEMO_KEEP_EXTRA: readonly string[] = ["demo_entries", "member_profiles", "ops_audit_logs", "ops_support_grants", "cast_provisionals", "ops_support_requests" /* ★0207（2026-11-25）: 運営の頼み＝デモの会社では関数が断る＝行は 0 */,
  // ★2026-11-26（相談役 11/25 の便 I【I3】で見つけた）: 0212 の 3 表は service_role に SELECT しか無い＝route が消すと "permission denied" で reset 全体が止まった（11/26 06:05〜06:35 のデモ 7 店すべて）。
  //   デモの会社では関数が断る＝行は 0・FK は store_id／org_id が cascade・added_store_id／created_by／author_user_id／inquiry_id は set null＝wipe を止めない＝消さない名簿へ移す（ops_support_requests と同じ）。
  "ops_point_entries", "ops_inquiry_messages", "ops_inquiries",
  // ★0308（AI の質問箱・AIQ 版 1・12/9）: help_ai_usage／help_ai_logs はデモの会社では関数が断る（forbidden (demo)）＝行は 0・service_role に SELECT しか無い＝route が消すと止まる（0212 の 3 表と同じ）・FK は org／store が cascade・user は users（c_keep）
  "help_ai_usage", "help_ai_logs",
  // ★0340（便 1・12/15 本番適用）: help_events はデモの会社では関数が書かない（is_demo なら return）＝行は 0・service_role に SELECT しか無い＝route が消すと止まる（help_ai の 2 表と同じ）・org を消せば cascade
  "help_events"]; // ★0202b（2026-11-21 21:57 適用）: デモの会社では作れない（オーナーの窓口は forbidden (demo)・代行は onb_can_write がデモを止める）＝消す名簿に要らない

export type PrewipeResult = { ok: true; deleted: Record<string, number> } | { ok: false; table: string; error: string; deleted: Record<string, number> };

/** wipe の前に demo org の行を子から親へ消す（service role・is_demo の org だけ＝呼び手が確認済み） */
export async function prewipeDemoOrg(admin: SupabaseClient, orgId: string): Promise<PrewipeResult> {
  const deleted: Record<string, number> = {};
  const { data: devs, error: eD } = await admin.from("kiosk_devices").select("id").eq("org_id", orgId);
  if (eD) return { ok: false, table: "kiosk_devices", error: eD.message, deleted };
  const devIds = ((devs ?? []) as { id: string }[]).map((d) => d.id);
  for (const t of DEMO_PREWIPE_BY_DEVICE) {
    if (devIds.length === 0) { deleted[t] = 0; continue; }
    const { data, error } = await admin.from(t).delete().in("device_id", devIds).select("device_id");
    if (error) return { ok: false, table: t, error: error.message, deleted };
    deleted[t] = (data ?? []).length;
  }
  for (const t of DEMO_PREWIPE_TABLES) {
    const { data, error } = await admin.from(t).delete().eq("org_id", orgId).select("org_id");
    if (error) return { ok: false, table: t, error: error.message, deleted };
    deleted[t] = (data ?? []).length;
  }
  return { ok: true, deleted };
}
