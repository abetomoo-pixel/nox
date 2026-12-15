// verify:nox-g17（門 17）: 249・201・85・288・300・414・open break（0320）・本人の申請の状態（案 1）・482・485 の純関数と字の pin（DB なし）。
//   DB の形（0317〜0320）は試走（BEGIN … ROLLBACK）で見た＝報告_門17_作り_1215.md。当てた後の DB の検査は verify:nox-g17-db（f0 に入れない）。
import fs from "node:fs";
import { recordedIncreaseOf, recordedIncreaseTextOf, recordedMapOf, recordedKeyOf } from "../lib/nox/payroll/withholding-recorded";
import { needNamesFallbackOf, namesAsCustomersOf } from "../lib/nox/register/customer-names";
import { analyticsCategoryRpcOf, analyticsHourlyRpcOf, analyticsRankingRpcOf } from "../lib/nox/analytics/closed-only";
import { lineStateOfPush, lineFailedNoteOf, LINE_FAILED_NOTE } from "../lib/nox/people/notify";
import { previewSyncOf } from "../lib/nox/payroll/preview-sync";
import { auditExpectedCashOf } from "../lib/nox/audit/expected-cash";
import { correctionHeldOf, heldCheckDatesOf, isOpenBreakErr, OPEN_BREAK_JA, OPEN_BREAK_DECIDE_JA, CORRECTION_HELD_JA } from "../lib/nox/shift/open-break";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { kintaiErrJa } from "../components/nox/kintai-edit";
import { frozenAttendDatesOf, frozenDaysOf } from "../lib/nox/payroll/frozen-days"; // ★相談役 12/15・案 1
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean) => { if (ok) pass++; else fails.push(label); };
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");

// 249
check("g17(249-1) 記録の後に増えた時だけ差", recordedIncreaseOf(1500, 1000) === 500 && recordedIncreaseOf("1000", 1000) === null && recordedIncreaseOf(900, 1000) === null && recordedIncreaseOf(1500, null) === null && recordedIncreaseOf(1500, undefined) === null);
check("g17(249-2) 字は状態だけ「記録の後 +N 円」", recordedIncreaseTextOf(12345) === "記録の後 +12,345 円");
const rm = recordedMapOf([{ target_month: "2026-11", tax_category: "委託", recorded_withholding: "1000" }, { target_month: "2026-10", tax_category: "雇用", recorded_withholding: null }]);
check("g17(249-3) 月・区分で引ける（文字の額は数に・null は null）", rm.get(recordedKeyOf("2026-11", "委託")) === 1000 && rm.get(recordedKeyOf("2026-10", "雇用")) === null);
const ptp = src("app/(manage)/payroll/payment-tax-panel.tsx");
check("g17(249-4) 納付管理が withholding_recorded_amounts を読み、失敗の時は出さない", ptp.includes('supabase.rpc("withholding_recorded_amounts")') && ptp.includes("setRecorded(eRec ? new Map() : recordedMapOf("));
check("g17(249-5) 0317 は owner 限定・withholding_monthly_summary を作り直さない", /if v_role <> 'owner' then raise exception 'forbidden'/.test(src("supabase/migrations/0317_withholding_recorded_amounts.sql")) && !/function public\.withholding_monthly_summary/i.test(src("supabase/migrations/0317_withholding_recorded_amounts.sql")));
// 201
check("g17(201-1) 直読みが 0 行（失敗でない）の時だけ関数に聞く", needNamesFallbackOf([], null) && !needNamesFallbackOf([{}], null) && !needNamesFallbackOf([], { message: "x" }) && needNamesFallbackOf(null, null));
check("g17(201-2) 関数の返りは電話なし（tel null）", JSON.stringify(namesAsCustomersOf([{ id: "a", name: "A", furigana: null }])) === JSON.stringify([{ id: "a", name: "A", furigana: null, tel: null }]));
check("g17(201-3) レジの 2 か所が registerCustomersOf を通る", src("components/nox/customer-pick-modal.tsx").includes("registerCustomersOf(supabase, storeId)") && src("components/nox/check-customers-card.tsx").includes("registerCustomersOf(supabase, storeId)"));
check("g17(201-4) 0318 の返りは id・名前・ふりがなだけ", src("supabase/migrations/0318_customer_names_for_register.sql").includes("RETURNS TABLE(id uuid, name text, furigana text)"));
// 85
check("g17(85) 招待の受け入れで最初のパスワードの印を消す", src("app/api/auth/invite-accept/route.ts").includes("updateUserById(user.id, { password, app_metadata: MUST_CHANGE_CLEAR })"));
// 288
check("g17(288-1) 旗 off＝今の関数（時間帯は p_customer_id null 付き）", analyticsRankingRpcOf(false, "s", "2026-12").fn === "get_cast_ranking" && analyticsCategoryRpcOf(false, null, "a", "b").fn === "store_category_aggregate" && "p_customer_id" in analyticsHourlyRpcOf(false, "s", "a", "b").args);
check("g17(288-2) 旗 on＝分析用の関数（時間帯は p_customer_id なし）", analyticsRankingRpcOf(true, "s", "2026-12").fn === "analytics_cast_ranking" && analyticsCategoryRpcOf(true, null, "a", "b").fn === "analytics_category_aggregate" && analyticsHourlyRpcOf(true, "s", "a", "b").fn === "analytics_hourly_aggregate" && !("p_customer_id" in analyticsHourlyRpcOf(true, "s", "a", "b").args));
check("g17(288-3) 旗 MIG_0319_APPLIED は true（便 2＝0319 を本番に当てた後）", /export const MIG_0319_APPLIED = true;/.test(src("lib/nox/rules-0175/flag.ts")));
const ab = src("app/(manage)/analytics/analytics-board.tsx");
check("g17(288-4) 分析の画面だけが分析用の関数を通る（ホーム・キャスト一覧・/mine・顧客は今のまま）", ab.includes("analyticsRankingRpcOf(mig0319On()") && ab.includes("analyticsHourlyRpcOf(mig0319On()") && ab.includes("analyticsCategoryRpcOf(mig0319On()") && src("app/(manage)/dashboard/dashboard-board.tsx").includes('supabase.rpc("get_cast_ranking"') && src("app/mine/page.tsx").includes('supabase.rpc("get_cast_ranking"') && src("app/(manage)/customers/customers-board.tsx").includes('supabase.rpc("store_hourly_aggregate"'));
check("g17(288-5) 0319 の締めた日の 1 行が 4 か所", src("supabase/migrations/0319_analytics_closed_only.sql").split("-- ★0319（288）: 締めた日").length - 1 === 4);
// 300
check("g17(300-1) LINE の push の返り：204＝送らない・2xx＝送った・他＝失敗", lineStateOfPush(204) === "skipped" && lineStateOfPush(200) === "sent" && lineStateOfPush(500) === "failed" && lineStateOfPush(429) === "failed");
check("g17(300-2) 失敗の字は 1 件でもあれば 1 つ", lineFailedNoteOf(0) === "" && lineFailedNoteOf(2).includes(LINE_FAILED_NOTE));
check("g17(300-3) 店の設定を送るたびに読む（Map の控えを持たない）", !src("lib/nox/people/notify.ts").includes("storeSettingsByCast"));
// 414
check("g17(414-1) 見るだけの呼び（sync false）は書かない・他は今のまま", previewSyncOf({ sync: false }) === false && previewSyncOf({}) === true && previewSyncOf(null) === true && previewSyncOf({ sync: "false" }) === true);
check("g17(414-2) キャスト一覧と日払いの見込みは sync false", src("app/(manage)/casts/casts-board.tsx").includes("sync: false") && src("components/nox/daily-pay-form.tsx").includes("sync: false"));
// 485
check("g17(485) 予定現金＝釣り銭＋現金＋売掛の回収−経費−現金払い−紹介の現金払い（日報の締めと同じ）", auditExpectedCashOf({ cash_float: 30000, cash: 100000, ar_collected: 20000, expense: 3000, cash_payout: 10000, referral_cash_payout: 5000 }) === 132000);
// 482
const seed = src("lib/nox/demo/seed.ts");
check("g17(482) デモの入れ直しの後に開いた伝票を新しい延長の決まり（ver 2）に", seed.includes("demoOpenChecksVer2For(admin, orgId)") && seed.includes("ext_rule_ver: 2"));
// open break（0320）と本人の状態（案 1）
check("g17(ob-1) 辞書：open break の字", rpcErrJa("open break") === OPEN_BREAK_JA && kintaiErrJa("open break") === OPEN_BREAK_JA && isOpenBreakErr("open break"));
check("g17(ob-2) 承認の窓は承認か却下の字", src("components/nox/punch-decide-modal.tsx").includes("isOpenBreakErr(error.message) ? OPEN_BREAK_DECIDE_JA") && OPEN_BREAK_DECIDE_JA.includes("却下"));
check("g17(ob-3) スタッフの日の直しも同じ字", src("app/(manage)/staff/staff-work-panel.tsx").includes("isOpenBreakErr(m) ? OPEN_BREAK_JA"));
const open = new Set(["2026-12-10"]);
const R = (o: Partial<{ decision: string; kind: string; after_at: string | null; biz_date: string }>) => ({ decision: "pending", kind: "out", after_at: "2026-12-10T15:00:00Z", biz_date: "2026-12-10", ...o });
check("g17(ob-4) 本人の状態：審査中の退勤で休憩が開いている日だけ", correctionHeldOf(R({}), open) && !correctionHeldOf(R({ decision: "approved" }), open) && !correctionHeldOf(R({ kind: "in" }), open) && !correctionHeldOf(R({ after_at: null }), open) && !correctionHeldOf(R({ biz_date: "2026-12-11" }), open));
check("g17(ob-5) 読む日は審査中の退勤の日だけ（重なりなし）", JSON.stringify(heldCheckDatesOf([R({}), R({}), R({ kind: "in", biz_date: "2026-12-09" }), R({ decision: "rejected", biz_date: "2026-12-08" })])) === JSON.stringify(["2026-12-10"]));
check("g17(ob-6) 本人の一覧に「休憩の終わりが未入力」", src("app/mine/punch-correction-list.tsx").includes("{CORRECTION_HELD_JA}") && src("app/mine/page.tsx").includes("heldIds={corrHeldIds}") && CORRECTION_HELD_JA === "休憩の終わりが未入力");
const m20 = src("supabase/migrations/0320_open_break.sql");
check("g17(ob-7) 0320 は 2 本だけ作り直す（申請の関数は作り直さない）", (m20.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length === 2 && !/FUNCTION public\.punch_correction_request/.test(m20));
// mig の共通の形
for (const f of ["0317_withholding_recorded_amounts.sql", "0318_customer_names_for_register.sql", "0319_analytics_closed_only.sql", "0320_open_break.sql"]) {
  const s = src("supabase/migrations/" + f);
  check(`g17(mig) ${f}：単一の取引・貼り先の証明・anon を revoke`, (s.match(/^begin;$/gm) ?? []).length === 1 && (s.match(/^commit;$/gm) ?? []).length === 1 && s.includes("select 'nox-project-proof', count(*) from public.orgs;") && /from public, anon/.test(s));
}
// ★夜便 3（相談役 12/14 夜）: 決め 3（319）・決め 4（解除中の日・一括の日払いの候補）・決め 5（214）
{
  const { transferTargetOkOf, OWNER_TRANSFER_TEXT } = require("../lib/nox/staff/owner-transfer") as typeof import("../lib/nox/staff/owner-transfer");
  check("g17(319-1) 相手の絞り：旗 0193 true は管理者だけ・false は管理者／店長", transferTargetOkOf("admin", true) && !transferTargetOkOf("manager", true) && !transferTargetOkOf("staff", true) && !transferTargetOkOf("owner", true) && transferTargetOkOf("manager", false) && transferTargetOkOf("admin", false) && !transferTargetOkOf("staff", false));
  const sb = src("app/(manage)/staff/staff-board.tsx");
  check("g17(319-2) ボタンは !mig0193On() を見ない（本番で出る）", sb.includes("transferTargetOkOf(sel.role, mig0193On())") && !/!mig0193On\(\) && \(sel\.role/.test(sb));
  check("g17(319-3) 窓の字＝見出し・相手を選ぶ欄・戻せない事の 1 行（太字）・ボタン・請求先は［？］の題（説明の文なし）", OWNER_TRANSFER_TEXT.title === "オーナーを譲渡" && OWNER_TRANSFER_TEXT.warn === "譲渡すると、自分では元に戻せません。" && OWNER_TRANSFER_TEXT.go === "譲渡する"
    && OWNER_TRANSFER_TEXT.warn2 === "あなたは管理者になり、契約と請求を扱えなくなります。" && sb.includes("{OWNER_TRANSFER_TEXT.warn}<br />{OWNER_TRANSFER_TEXT.warn2}") && sb.includes('<HelpQ spot="staff.owner_transfer_billing" onlyIfReady>') && src("components/nox/help/help-q.tsx").includes("if (!ready) return null;") && sb.includes("fontWeight: 800") && !sb.includes("譲渡するとすぐに相手がオーナーになり") && src("lib/nox/help/spots.ts").includes('"staff.owner_transfer_billing": "NX-0638"'));
  check("g17(319-4) 役割の変更の確かめの字は「移譲」を管理者にできない事に挙げる＝移譲はオーナーだけ（動きと合う）", sb.includes("管理者はオーナーと同じ権限です。契約と請求・解約・譲渡・管理者の任命はできません。") && !sb.includes("管理者は管理者と同じ") /* 507 */ && sb.includes('roleRaw === "owner" && sel.is_active'));
  const m19 = src("supabase/migrations/0319_analytics_closed_only.sql");
  check("g17(288-6) 0319 の締めた日は解除中の日を入れない（4 か所）", m19.split("and not (dr.reopened_at is not null and dr.reclosed_at is null))").length - 1 === 4);
}

// ★相談役 12/15・案 1（当てる形_484 の 11 節）: 確定の時の出勤日数を明細に止め、勤怠の表は確定した月はそれを読む
{
  const fp = src("lib/nox/payroll/finalize-payslips.ts"), ks = src("lib/nox/payroll/kintai-sheet.ts");
  check("g17(f1) 確定の明細に attend_dates を足す（attendedDates のある行だけ）", fp.includes("...(r.attendedDates ? { attend_dates: r.attendedDates } : {}),"));
  check("g17(f2) 勤怠の表の出勤日数は確定した月は止めた数（frozenDaysOf が先・無ければ下書き）", ks.includes("days: frozenDaysOf(frozen) ?? (d.attendedDates ? d.attendedDates.length") && ks.includes("attendDates: frozenAttendDatesOf(s.breakdown_json)"));
  check("g17(f3) 止めた日数がある明細はその数", frozenDaysOf({ pay: { wdays: [1, 2, 3] }, attendDates: ["2026-11-01", "2026-11-02"] }) === 2);
  check("g17(f4) 門 17 の前に確定した明細（attend_dates なし）は凍結の wdays の数", frozenDaysOf({ pay: { wdays: [1, 2, 3] }, attendDates: null }) === 3);
  check("g17(f5) どちらも無い・確定の前の月は null（下書きから数える）", frozenDaysOf({ pay: {}, attendDates: null }) === null && frozenDaysOf(null) === null);
  check("g17(f6) attend_dates の読み（並びの字だけ・形が違えば null）", JSON.stringify(frozenAttendDatesOf({ attend_dates: ["2026-11-01"] })) === "[\"2026-11-01\"]" && frozenAttendDatesOf({ attend_dates: [1] }) === null && frozenAttendDatesOf({}) === null && frozenAttendDatesOf(null) === null);
}

if (fails.length) { console.error("NG:\n- " + fails.join("\n- ")); process.exit(1); }
console.log(`verify:nox-g17 緑 ${pass} 件`);
