/*
 * verify:nox-p175prep — 便 P175-prep（2026-10-23・連続便 3）: 0175 v2（CANON 型ほか）の client を RULES_0175_APPLIED=false で眠らせた先行実装の係留（純関数＋逐語 grep・DB 不触）。
 *   npm run verify:nox-p175prep（env 不要）。
 *  (1) フラグ＝flag.ts と scripts/demo/rules-0175-flag.mjs が同値・本便は両方 false・本番コードは rules0175On()／okuri4wayOn() を通す（眠らせた箇所の一覧＝ファイル数を出力）
 *  (2) false で従来と 1 バイト同値＝payOf（玲奈 golden 5170／5931・源泉 117241／125802）に rules0175 キーが無いと canon が出ない・rateInputOf は履歴なしで guaranteeInputOf と deep-equal・
 *      payload 6 店は gen-demo の CANON 差し替えが null（profiles.canonOf／okuriModeOf が従来値）・collect／UI の gate が rules0175On() で閉じている（逐語）
 *  (3) true の client 段＝fixture（DB 段は SKIP）: P-1 時給の履歴（基本＋段の累積・保証・手動）／P-2 取消済み（除外・ラベル）／P-3 店設定（ドリンクバック OFF・売上小計・支払サイクル・プランの軸）／
 *      P-4 基本の働き方（既定値・固定休の印・雇用の時間帯）／P-5 CANON 40％・75％・120％ の 3 ケース＋連続 2 期の発動／不発動・規定未達は UP だけ止まる・免除は査定を止める／P-6 fixture 6 店／P-7 0177 の送り 4 方式
 *  (12) 追補 3 R-8 役割「管理者」（裁定425 候補・★28）＝序列・任命と解除の候補・文言・配線（auth_role_raw はフラグ true だけ）・v2 の CHECK／auth_role／auth_role_raw／org_billing／terms_accept／set_membership_role／owner_transfer／行を読む 6 本・読取の記録 210／70
 *  (4)(5)(6) 連続便 3 追補＝P-8 手数料の 3 択（店の率／なし／指定 ¥5,000・p_fee_amount・フラグ false は 8 引数）／P-9 キープのタグ名（既定・検索・並び・呼び出し文言・配線）／P-10 延長パターン（選択中・切替で単価・1 パターンは ▾ なし・マスタ n 件（上限 3））＋v2 起草の逐語（起草ファイルがあるときだけ）
 */
import fs from "node:fs";
import { payOf, type PayInput } from "../lib/nox/pay";
import { RULES_0175_APPLIED, OKURI_4WAY_APPLIED, rules0175On, okuri4wayOn, __setRules0175ForTest, __setOkuri4wayForTest, __set0193ForTest } from "../lib/nox/rules-0175/flag";
import { rateHistoryInputOf, baseRateOnDayOf, guaranteeOnDayOf, dayRatesOf, type RateHistoryRow } from "../lib/nox/rules-0175/rate-history";
import { activeRowsOf, cancelledLabelOf, isCancelledOf, activeCountOf, DAILY_PAY_KIND_LABEL } from "../lib/nox/rules-0175/cancelled";
import { drinkCountBackOn, salesSubtotalModeOf, payCycleOf, payCycleTextOf, planRewardAxisOf, planRewardAxisPatchOf, salesSplitOf, bonusTierModeOf } from "../lib/nox/rules-0175/settings";
import { availFormOf, availPatchOf, wishDefaultOf, fixedOffConflictOf, canEditTimeOf, availChipsOf, emptyAvailForm } from "../lib/nox/rules-0175/availability";
import { canonOutcomeOf, canonApplyOf, payRatePctOf, payRateTierOf, directionOf, streakOf, streakMetOf, normTierOf, normRequiredOf, graceOf, dailyPayCapOf, serviceRateOf, payDiscountOf, backOf, hourlyAtOf, type CanonCtx, type PayRateTier } from "../lib/nox/rules-0175/canon";
import { rateInputOf, guaranteeInputOf } from "../lib/nox/payroll/assemble";
import { feeAmountArgOf, noteModeOf, payFeeModesFor, payFeeNoteWithModeOf, payFeeRowTextOf } from "../lib/nox/rules-0175/pay-fee"; // ★連続便 3 追補 P-8
import { keepCallTextOf, keepSearchOf, keepSortOf, keepTagOf, tagLabelDefaultOf } from "../lib/nox/rules-0175/keeps"; // ★連続便 3 追補 P-9
import { extButtonTextOf, extCountTextOf, extCurrentOf, extLineNameOf, extMenuShowOf } from "../lib/nox/rules-0175/ext-pattern"; // ★連続便 3 追補 P-10
import { discountActionOf, feeModesForRoleOf, staffDirectDiscountOf, staffDiscountCapOf, staffDiscountLevelOf } from "../lib/nox/rules-0175/staff-discount"; // ★追補 2（裁定421 候補）
import { castCanPayOf, castPaymentsOf, castRegisterLevelOf, castRegisterNavOf } from "../lib/nox/rules-0175/cast-register"; // ★追補 2（裁定420）
import { issuerLinesOf, paymentMethodOf, printedRegNoOf, receiptDescDefaultOf, regNoValidOf, stampNoticeOf, taxBreakdownOf, taxLineTextOf, printedRegNoAtOf, regNoForCheckOf, checkBizDateOf, receiptCutoffOf } from "../lib/nox/rules-0175/invoice-receipt"; // ★119: 登録日の 1 条件の 4 つ // ★追補 2 同乗 R-6（裁定422 候補）
import { kioskIdleSecOf, kioskTilesOf, operatorBarTextOf, unlockNextOf } from "../lib/nox/rules-0175/kiosk"; // ★追補 2 同乗 R-7（裁定423 候補）
import { counterBytesOf, kioskQrTokenOf, parseKioskQrToken, qrLockOf, tokenWindowOkOf, totpCodeFromHmac, totpCounterOf, totpRemainSecOf } from "../lib/nox/rules-0175/kiosk-qr"; // ★QR 便（裁定423 変更）: 旧向き（noxk・カメラのタブ・replay の鏡）は撤去 // ★追補 2 同乗 R-7 の QR
import { OWNER_ONLY, ROLE_ORDER, effectiveRoleOf, isOwnerRawOf, ownerOnlyNoteOf, roleChangeTargetsOf, roleChangeTextOf, roleLabelOf, rolePillKindOf, roleRpcErrJaOf, staffListRolesOf } from "../lib/nox/rules-0175/roles"; // ★追補 3 R-8（裁定425 候補）
import { createHmac } from "node:crypto";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const J = (x: unknown) => JSON.stringify(x);

// ── (1) フラグ ──
const flagTs = src("lib/nox/rules-0175/flag.ts"), flagMjs = src("scripts/demo/rules-0175-flag.mjs");
const rx = (name: string, s: string) => { const m = new RegExp(`export const ${name} = (true|false);`).exec(s); return m ? m[1] : null; };
check("p175(1-1) RULES_0175_APPLIED＝flag.ts と rules-0175-flag.mjs が同値・便 ON-1（2026-10-26）から true", rx("RULES_0175_APPLIED", flagTs) === String(RULES_0175_APPLIED) && rx("RULES_0175_APPLIED", flagMjs) === String(RULES_0175_APPLIED) && RULES_0175_APPLIED === true);
check("p175(1-2) OKURI_4WAY_APPLIED＝同値・便 ON-1（2026-10-26）から true", rx("OKURI_4WAY_APPLIED", flagTs) === String(OKURI_4WAY_APPLIED) && rx("OKURI_4WAY_APPLIED", flagMjs) === String(OKURI_4WAY_APPLIED) && OKURI_4WAY_APPLIED === true);
check("p175(1-3) 読み口＝rules0175On()／okuri4wayOn() は定数を返し、テスト用の上書きが効く（ON-1 から定数は true）", rules0175On() === true && okuri4wayOn() === true && (__setRules0175ForTest(false), rules0175On() === false) && (__setRules0175ForTest(null), rules0175On() === true));
const GATED_FILES = [
  "lib/nox/payroll/collect.ts", "app/(manage)/master/cast-comp/systems/systems-board.tsx", "app/(manage)/master/cast-comp/plan/plan-editor.tsx", "app/(manage)/casts/casts-board.tsx",
  "app/mine/page.tsx", "app/mine/wishes/wish-form.tsx", "app/(manage)/report/report-board.tsx", "app/(manage)/payroll/payroll-board.tsx", "components/nox/daily-pay-form.tsx", "app/(manage)/master/deduction-panel.tsx",
  "app/(manage)/register/register-board.tsx", "app/(manage)/register/bottle-keep-panel.tsx", "app/(manage)/customers/customers-board.tsx", "app/(manage)/customers/[id]/customer-detail.tsx", "components/nox/check-customers-card.tsx", // ★連続便 3 追補 P-8／P-9／P-10
  "app/(manage)/master/cast-register-panel.tsx", // ★追補 2（裁定420／421 候補）
  "app/r/[token]/page.tsx", "components/nox/receipt-print.tsx", "app/(manage)/receipts/receipts-board.tsx", "app/(manage)/master/printer-panel.tsx", // ★追補 2 同乗 R-6
  "app/kiosk/page.tsx", /* ★裁定469（M-128・2026-11-09）: kiosk-workspace は廃止 */ "app/api/kiosk/punch-methods/route.ts", // ★追補 2 同乗 R-7
  "lib/nox/auth.ts", "app/(manage)/layout.tsx", "app/(manage)/staff/page.tsx", "app/(manage)/staff/staff-board.tsx", "app/(manage)/billing/page.tsx", "app/terms/accept/page.tsx", "app/api/billing/_owner.ts", // ★追補 3 R-8（裁定425 候補）
];
const gateCount = GATED_FILES.map((p) => ({ p, n: (src(p).match(/rules0175On\(\)|okuri4wayOn\(\)/g) ?? []).length }));
check("p175(1-4) 眠らせた箇所＝30 ファイル全部に rules0175On()／okuri4wayOn() がある・直書きの RULES_0175_APPLIED／OKURI_4WAY_APPLIED は flag.ts と鏡だけ", gateCount.every((g) => g.n > 0) && !GATED_FILES.some((p) => /const (RULES_0175_APPLIED|OKURI_4WAY_APPLIED) =/.test(src(p))), J(gateCount));
console.log(`眠らせた箇所: ${gateCount.length} ファイル／${gateCount.reduce((a, g) => a + g.n, 0)} 箇所 = ${gateCount.map((g) => `${g.p.split("/").pop()} ${g.n}`).join("・")}`);

// ── (2) false＝従来と 1 バイト同値 ──
const P_HI = { base: 2000, honBack: 1500, jonaiBack: 500, dohanBack: 1000, salesSlide: [{ at: 80_000, wage: 4000 }, { at: 150_000, wage: 5500 }, { at: 250_000, wage: 7000 }], pointSlide: [{ at: 5, wage: 4000 }, { at: 10, wage: 5500 }, { at: 16, wage: 7000 }] };
const REINA = { hon: 48, jonai: 30, dohan: 12, days: 22, sales: 1_850_000 };
const mockDaily = (c: typeof REINA, h: number) => Array.from({ length: c.days }, (_, i) => ({ d: i + 1, hours: h + (i % 3 === 0 ? 0.5 : 0) - (i % 7 === 6 ? 0.4 : 0), sales: Math.round(c.sales / c.days) }));
const REINA_INPUT: PayInput = {
  periodDays: 31, extrasTotal: 0, cast: REINA, daily: mockDaily(REINA, 5), plan: P_HI as unknown as PayInput["plan"],
  productBack: { drink: 122_500, champ: 68_000, bottle: 0 }, pointProducts: 110,
  customBackDefs: [{ id: "cb_kaikin", name: "皆勤手当", basis: "days", value: 300 }], metrics: { champCnt: 9, bottleCnt: 0 },
  deductions: [{ id: "send", name: "送り代", amount: 2000, per: "day" }], penalty: { fineAbsent: 10_000, fineLate: 3000, hoursPerShift: 5 },
  normConfig: { on: true, daysFlat: 5000, daysPer: 2000, dohanFlat: 3000, dohanPer: 1500 }, norm: { days: 24, dohan: 15 }, fine: { absentN: 0, lateN: 0 },
  arDeduct: 0, advanceDeduct: 0, okuriDeduct: 3500, taxMode: "委託",
} as unknown as PayInput;
const r0 = payOf(REINA_INPUT); const r1 = payOf({ ...REINA_INPUT }); // rules0175 キーなし
check("p175(2-1) payOf＝rules0175 キーが無ければ結果に canon が無く、2 回の結果が同一（1 バイト同値）", !("canon" in r0) && J(r0) === J(r1) && r0.gross > 0);
const canonCtx: CanonCtx = { tiers: [{ at_pct: 0, up_amount: 500 }], streakN: 1, prevLog: null, salesSubtotal: 1_000_000, normTiers: [], weekTarget: null, periodDays: 31, actual: { days: 22, hours: 110 }, joinedOn: null, graceMonths: 0, periodEnd: "2026-10-31", decided: "apply" };
const r2 = payOf({ ...REINA_INPUT, rules0175: canonCtx });
check("p175(2-2) rules0175 を渡したときだけ canon が付く・UP（up_amount は時給履歴側）は gross を変えない（backsDelta 0・bonus 0）", !!r2.canon && r2.canon.direction === "up" && r2.canon.applied && r2.gross === r0.gross && r2.canon.backsDelta === 0);
const daily = [{ bizDate: "2026-10-01", hours: 5, sales: 0 }, { bizDate: "2026-10-16", hours: 5, sales: 0 }];
const g3 = guaranteeInputOf({ daily, guarantees: [{ validFrom: "2026-10-01", validTo: "2026-10-10", base: 2300 }] } as never);
const rI = rateInputOf({ daily, guarantees: [{ validFrom: "2026-10-01", validTo: "2026-10-10", base: 2300 }], plan: { base: 1500 } } as never);
check("p175(2-3) rateInputOf＝履歴が無ければ guaranteeInputOf と deep-equal（従来の保証 3 行形）", J(rI) === J(g3) && J(rateInputOf({ daily, plan: { base: 1500 } } as never)) === J(guaranteeInputOf({ daily } as never)));
const col = src("lib/nox/payroll/collect.ts");
check("p175(2-4) collect＝0175 の表（cast_rate_history／plan_norm_tiers／slide_decisions／availability_terms）は rules-0175-collect に隔離・collect 本体は if (rules0175On()) の中でだけ呼ぶ・cancelled_at は三項で", /if \(rules0175On\(\)\) \{[\s\S]*loadRules0175Store\(admin, storeId\)/.test(col) && (col.match(/rules0175On\(\) \? q0\.is\("cancelled_at", null\) : q0/g) ?? []).length === 2 && !/from\("cast_rate_history"\)/.test(col));
const payS = src("lib/nox/pay.ts");
check("p175(2-5) pay.ts＝if (input.rules0175) の中だけで canonOutcomeOf／canonApplyOf・結果は ...(canon ? { canon } : {})", /if \(input\.rules0175\) \{[\s\S]*canonOutcomeOf\(input\.rules0175, timePayRule\)[\s\S]*canonApplyOf\(/.test(payS) && payS.includes("...(canon ? { canon } : {})"));
check("p175(2-6) UI の gate＝店設定パネル・プランの軸・キャスト詳細・/mine・希望の既定値・日払い取消ボタン・取消済み印は rules0175On() && で包む（false＝DOM 差分 0）",
  src("app/(manage)/master/cast-comp/systems/systems-board.tsx").includes("{rules0175On() && <StoreRules0175Panel") && src("app/(manage)/master/cast-comp/plan/plan-editor.tsx").includes("{rules0175On() && draft.id && (")
  && src("app/(manage)/casts/casts-board.tsx").includes("{rules0175On() && (") && src("app/mine/page.tsx").includes("{rules0175On() && meCast?.id && myStore && (")
  && src("app/mine/wishes/wish-form.tsx").includes("if (!rules0175On()) return;") && src("components/nox/daily-pay-form.tsx").includes("{rules0175On() && !isCancelledOf(p) && <button")
  && src("app/(manage)/payroll/payroll-board.tsx").includes("{rules0175On() && cancelledLabelOf(a as CancellableRow) &&") && src("app/(manage)/report/report-board.tsx").includes('rules0175On() ? q.is("cancelled_at", null) : q'));
check("p175(2-7) 就業規則チェック＝WAGE_CUT_RULE_APPLIED は rules0175On()・deduction-panel の 0177 定数は flag.ts の okuri4wayOn()・給与の送り見出しは okuri4wayOn() で分岐",
  src("app/(manage)/master/cast-comp/systems/systems-board.tsx").includes("const WAGE_CUT_RULE_APPLIED = rules0175On();") && src("app/(manage)/master/deduction-panel.tsx").includes("okuriModeSelectableOf(m, okuri4wayOn())")
  && src("app/(manage)/payroll/payroll-board.tsx").includes('{okuri4wayOn() ? OKURI_HEAD[okuriModeOf(storeSettings)] : "送り"}'));
const prof = src("scripts/demo/profiles.mjs"), gen = src("scripts/demo/gen-demo.mjs");
check("p175(2-8) payload＝profiles.canonOf は RULES_0175_APPLIED=false で null・okuriModeOf は OKURI_4WAY_APPLIED=false で PROFILES の値・gen-demo は CANON ? … : {} で畳む（6 店の payload は不変）",
  prof.includes("if (!RULES_0175_APPLIED || code !== \"muse\") return null;") && prof.includes("if (OKURI_4WAY_APPLIED) { if (code === \"lily\") return \"store\"; if (code === \"noir\") return \"none\"; }")
  && (gen.match(/\.\.\.\(CANON \? \{/g) ?? []).length === 3); // ★便 ON-2: 待遇プランの末尾（本指名 率・場内 500）の spread を足した＝3

// ── (3) true の client 段（fixture） ──
__setRules0175ForTest(true); __setOkuri4wayForTest(true);
check("p175(3-0) DB 段＝verify-nox-0175-0176 の (3)(4)（便 ON-1 から実走・0175／0176／0177 は 10/26 手貼り済み）", rules0175On() && okuri4wayOn());
// P-1 時給の履歴
const hist: RateHistoryRow[] = [
  { kind: "base", rate: 1500, valid_from: "2026-01-01", valid_to: null },
  { kind: "guarantee", rate: 2300, valid_from: "2026-10-01", valid_to: "2026-10-10" },
  { kind: "slide_up", rate: 300, valid_from: "2026-10-16", valid_to: null },
  { kind: "slide_up", rate: 200, valid_from: "2026-11-01", valid_to: null },
  { kind: "manual", rate: 2500, valid_from: "2026-12-01", valid_to: "2026-12-31" },
];
const bu = (ymd: string) => { const b = baseRateOnDayOf(hist, ymd, 0); return b.base + b.up; };
check("p175(3-1a) P-1 baseRateOnDayOf＝基本 1500・10/16 から段 +300＝1800・11/1 から累積 +500＝2000・12 月は手動 2500（＋段 500＝3000）が基本に優先", bu("2026-10-05") === 1500 && bu("2026-10-20") === 1800 && bu("2026-11-05") === 2000 && baseRateOnDayOf(hist, "2026-12-05", 0).base === 2500 && baseRateOnDayOf(hist, "2026-12-05", 0).manual);
check("p175(3-1b) P-1 guaranteeOnDayOf＝10/1〜10/10 は 2300・10/11 は null", guaranteeOnDayOf(hist, "2026-10-10") === 2300 && guaranteeOnDayOf(hist, "2026-10-11") === null);
const dr = dayRatesOf(hist, ["2026-10-05", "2026-10-20"], 1500);
check("p175(3-1c) P-1 dayRatesOf＝10/5 保証 2300（kind 保証）・10/20 段 1800（kind 段）", dr[0].rate === 2300 && dr[0].kind === "保証" && dr[1].rate === 1800 && dr[1].kind === "段", J(dr));
const dayNum = (ymd: string) => Number(ymd.slice(8, 10));
const rh = rateHistoryInputOf(hist, ["2026-10-05", "2026-10-20"], 1500, dayNum);
check("p175(3-1d) P-1 rateHistoryInputOf＝baseByDay {20:1800}（基本と同額の日は書かない）・guaranteeByDay {5:2300}", J(rh.baseByDay) === J({ 20: 1800 }) && J(rh.guaranteeByDay) === J({ 5: 2300 }), J(rh));
const rI2 = rateInputOf({ daily: [{ bizDate: "2026-10-05", hours: 5, sales: 0 }, { bizDate: "2026-10-20", hours: 5, sales: 0 }], rateHistory: hist, plan: { base: 1500 } } as never);
check("p175(3-1e) P-1 rateInputOf（履歴あり）＝guaranteeByDay {5:2300, 20:1800}（基本と同額の日は床を作らない）・guaranteeSpans に履歴の保証行", J(rI2.guaranteeByDay) === J({ 5: 2300, 20: 1800 }) && (rI2.guaranteeSpans ?? []).some((s) => s.base === 2300 && s.from === "2026-10-01"), J(rI2));
// P-2 取消済み
const adj = [{ id: "a", cancelled_at: null, kind: "late" }, { id: "b", cancelled_at: "2026-10-23T00:00:00Z", kind: "late" }, { id: "c", cancelled_at: "2026-10-23T00:00:00Z", kind: "other", cancel_reason: "誤登録" }];
check("p175(3-2a) P-2 activeRowsOf＝取消済みを除く（1 件）・activeCountOf 1・isCancelledOf", activeRowsOf(adj).length === 1 && activeCountOf(adj) === 1 && isCancelledOf(adj[1]) && !isCancelledOf(adj[0]));
check("p175(3-2b) P-2 I-3 表示＝「取消済み（遅刻）」「取消済み（その他）」・未取消は null・日払いは「取消済み（日次精算）」", cancelledLabelOf(adj[1]) === "取消済み（遅刻）" && cancelledLabelOf(adj[2]) === "取消済み（その他）" && cancelledLabelOf(adj[0]) === null && cancelledLabelOf({ cancelled_at: "x", kind: "settlement" }, DAILY_PAY_KIND_LABEL) === "取消済み（日次精算）");
// P-3 店設定
check("p175(3-3a) P-3 ドリンクバック＝未設定 ON・false で OFF／売上小計＝未設定 due・pre_tax_service／sales_split equal／bonus_tier_mode sum", drinkCountBackOn(null) && !drinkCountBackOn({ sys_drink_count_back: false }) && salesSubtotalModeOf(null) === "due" && salesSubtotalModeOf({ sales_subtotal_mode: "pre_tax_service" }) === "pre_tax_service" && salesSplitOf({ sales_split: "equal" }) === "equal" && bonusTierModeOf({ bonus_tier_mode: "sum" }) === "sum");
const wk = payCycleOf({ settlement_cycle: "weekly", settlement_week_close_dow: 0, settlement_pay_days_after: 3 }, null);
check("p175(3-3b) P-3 支払サイクル＝週払い「毎週 日曜締め・3 日後払い」・月払い「毎月 25 日払い」", payCycleTextOf(wk) === "毎週 日曜締め・3 日後払い" && payCycleTextOf(payCycleOf(null, 25)) === "毎月 25 日払い", payCycleTextOf(wk));
check("p175(3-3c) P-3 プランの軸＝reward_axis null は店の軸（pts 店なら pts）・'pt'→pts・'pay_rate'・patch は pts→'pt'／null", planRewardAxisOf({ reward_axis: null }, { sys_points: true, sys_sales_rate: false, sys_backs: true, sys_point_slide: true, sys_sales_slide: false } as never) === "pts" && planRewardAxisOf({ reward_axis: "pt" }, null) === "pts" && planRewardAxisOf({ reward_axis: "pay_rate" }, null) === "pay_rate" && J(planRewardAxisPatchOf("pts")) === J({ reward_axis: "pt" }) && J(planRewardAxisPatchOf(null)) === J({ reward_axis: null }));
// P-4 基本の働き方
const af = availFormOf([{ dow: 1, avail: "ok", from_min: 19 * 60, to_min: 25 * 60 }, { dow: 3, avail: "ask", from_min: null, to_min: null }], { week_days_target: 4, fixed_off_dows: [0], effective_from: "2026-11-01" });
check("p175(3-4a) P-4 availFormOf＝7 行・固定休 日曜は不可・月曜 19:00〜25:00・週 4・適用 11/1", af.rows.length === 7 && af.rows[0].avail === "ng" && af.rows[1].from_min === 1140 && af.terms.week_days_target === 4 && af.terms.effective_from === "2026-11-01");
check("p175(3-4b) P-4 希望の既定値＝月曜は 19:00〜25:00・水曜（相談・時間なし）は一括既定・日曜（不可）は null", J(wishDefaultOf(af, 1, { start: "20:00", end: "26:00" })) === J({ start: "19:00", end: "25:00" }) && J(wishDefaultOf(af, 3, { start: "20:00", end: "26:00" })) === J({ start: "20:00", end: "26:00" }) && wishDefaultOf(af, 0, { start: "20:00", end: "26:00" }) === null);
check("p175(3-4c) P-4 固定休と矛盾する希望の印＝2026-10-25（日）は注意・10/26（月）は null・雇用の時間帯は本人不可／店は可・チップ文", fixedOffConflictOf(af, "2026-10-25") === "日曜は基本の働き方で「不可（固定休）」です" && fixedOffConflictOf(af, "2026-10-26") === null && !canEditTimeOf("雇用", true) && canEditTimeOf("雇用", false) && canEditTimeOf("委託", true) && availChipsOf(af) === "月火木金土 可／水 相談／日 不可", availChipsOf(af));
const patch = availPatchOf(af);
check("p175(3-4d) P-4 availPatchOf＝p_rows 7 行・不可の曜日は時間 null・p_terms.fixed_off_dows は不可の曜日 [0]", patch.p_rows.length === 7 && patch.p_rows[0].from_min === null && J(patch.p_terms.fixed_off_dows) === J([0]) && J(availPatchOf(emptyAvailForm()).p_terms.fixed_off_dows) === "[]");
// P-5 CANON 型（fixture）
const FX = JSON.parse(src("docs/demo/fixtures/canon_stores.json")) as { stores: { code: string; pay_rate_tiers: PayRateTier[]; slide_streak_n: number; norm_tiers?: { week_days_min: number; week_days_max: number; days_required: number; hours_required: number }[]; assess_grace_months?: number }[] };
const CANON = FX.stores.find((s) => s.code === "CANON")!;
check("p175(3-6a) P-6 fixture＝6 店（CANON／CLUB G／CLASS／BELLEZZA／Premier／NECT）・CANON は報酬率表 10 段・連続 N＝2・W 別規定 3 段・免除 3 か月・未確定の注記あり", FX.stores.length === 6 && CANON.pay_rate_tiers.length === 10 && CANON.slide_streak_n === 2 && CANON.norm_tiers?.length === 3 && CANON.assess_grace_months === 3 && FX.stores.filter((s) => s.code !== "CANON").every((s) => J(s).includes("未確定")));
const ctxOf = (pct: number, over: Partial<CanonCtx> = {}): CanonCtx => ({ tiers: CANON.pay_rate_tiers, streakN: CANON.slide_streak_n, prevLog: null, salesSubtotal: 1_000_000, normTiers: CANON.norm_tiers!, weekTarget: 4, periodDays: 31, actual: { days: 14, hours: 70 }, joinedOn: "2026-01-10", graceMonths: CANON.assess_grace_months!, periodEnd: "2026-10-31", decided: "apply", ...over });
// timePay＝報酬率 pct の時給分（売上小計 100 万）
const tp = (pct: number) => pct * 10_000;
check("p175(3-5a) P-5 報酬率＝時給分÷売上小計（40％・75％・120％）・段の当たり（40→idx1 UP・75→idx4 査定・120→idx9 査定）", payRatePctOf(tp(40), 1_000_000) === 40 && payRatePctOf(tp(75), 1_000_000) === 75 && payRatePctOf(tp(120), 1_000_000) === 120 && payRateTierOf(CANON.pay_rate_tiers, 40)?.idx === 1 && payRateTierOf(CANON.pay_rate_tiers, 75)?.idx === 4 && payRateTierOf(CANON.pay_rate_tiers, 120)?.idx === 9 && payRatePctOf(100, 0) === null);
check("p175(3-5b) P-5 方向＝up_amount>0 は up・down/pay_pct の段は assess・up 0 の段は hold", directionOf(CANON.pay_rate_tiers[1]) === "up" && directionOf(CANON.pay_rate_tiers[2]) === "hold" && directionOf(CANON.pay_rate_tiers[4]) === "assess" && directionOf(null) === "hold");
const o40a = canonOutcomeOf(ctxOf(40), tp(40));
const o40b = canonOutcomeOf(ctxOf(40, { prevLog: { direction: "up", streak: 1 } }), tp(40));
check("p175(3-5c) P-5 ⑦ 移動窓 N＝2＝1 期目（prevLog なし）は窓 1 期で不発動（applied false・upAmount 0＝前期の決定時給のまま）・2 期目（前期 up 1）は窓 2 期とも UP 帯で発動（upAmount 300）・3 期目も続けば毎期（窓がずれる）", o40a.direction === "up" && o40a.streak === 1 && !o40a.met && !o40a.applied && o40a.upAmount === 0 && o40b.streak === 2 && o40b.met && o40b.applied && o40b.upAmount === 300, J({ o40a, o40b }));
const o40c = canonOutcomeOf(ctxOf(40, { prevLog: { direction: "hold", streak: 3 } }), tp(40));
check("p175(3-5d) P-5 方向が変わると streak は 1 から（前期 hold 3 → 今期 up 1＝不発動）・streakMetOf(2,2)", o40c.streak === 1 && !o40c.met && streakMetOf(2, 2) && !streakMetOf(1, 2) && streakOf({ direction: "up", streak: 1 }, "up") === 2);
const o75 = canonOutcomeOf(ctxOf(75, { prevLog: { direction: "assess", streak: 1 } }), tp(75));
check("p175(3-5e) P-5 75％＝査定（down 100・支給率 100・減率 0）・連続 2 期で applied", o75.direction === "assess" && o75.applied && o75.downAmount === 100 && o75.payPct === 100 && o75.wageCutPct === 0, J(o75));
const o120 = canonOutcomeOf(ctxOf(120, { prevLog: { direction: "assess", streak: 1 } }), tp(120));
check("p175(3-5f) P-5 120％＝査定（down 500・支給率 70・減率なし＝⑫ 差し替え）・窓 N＝2", o120.direction === "assess" && o120.applied && o120.downAmount === 500 && o120.payPct === 70 && o120.wageCutPct === 0 && o120.windowN === 2, J(o120));
const ap120 = canonApplyOf(o120, { timePay: tp(120), backsTotal: 50_000, gross: 1_250_000, salesSubtotal: 1_000_000 });
check("p175(3-5g) P-5 金額への適用（120％・⑫ 差し替え）＝決定時給は変えない（timeDelta 0）・総報酬 1,250,000×支給率 70％＝875,000・整数", ap120.timeDelta === 0 && ap120.bonus === 0 && ap120.backsDelta === 0 && ap120.gross === 875_000 && ap120.payPctDelta === 875_000 - 1_250_000 && Number.isInteger(ap120.gross), J(ap120));
const ap40 = canonApplyOf(o40b, { timePay: tp(40), backsTotal: 50_000, gross: 450_000, salesSubtotal: 1_000_000 });
check("p175(3-5h) P-5 UP（40％・発動）＝gross 不変（up_amount は時給の履歴に積む＝ここでは 0 差分）・倍率 100", ap40.gross === 450_000 && ap40.backsDelta === 0 && o40b.backMult === 100);
const oNorm = canonOutcomeOf(ctxOf(40, { prevLog: { direction: "up", streak: 1 }, actual: { days: 5, hours: 20 } }), tp(40));
check("p175(3-5i) P-5 ⑪ 規定未達（週 4 目安→12 日／60h・実績 5 日）は UP だけ止まる（upAmount 0・applied は true・normMet false）", oNorm.applied && !oNorm.normMet && oNorm.upAmount === 0 && oNorm.bonusPct === 0, J(oNorm));
const oGrace = canonOutcomeOf(ctxOf(120, { prevLog: { direction: "assess", streak: 1 }, joinedOn: "2026-09-01" }), tp(120));
check("p175(3-5j) P-5 ⑰(c) 免除（入店 3 か月以内）＝査定を止める（down 0・支給率 100・grace true）", oGrace.grace && oGrace.downAmount === 0 && oGrace.payPct === 100 && oGrace.wageCutPct === 0 && graceOf("2026-09-01", 3, "2026-10-31") && !graceOf("2026-01-10", 3, "2026-10-31"), J(oGrace));
const oUndecided = canonOutcomeOf(ctxOf(120, { prevLog: { direction: "assess", streak: 1 }, decided: null }), tp(120));
check("p175(3-5k) P-5 ⑬ 店が未決（提案のまま）＝金額に効かない（applied false・down 0・支給率 100）・除外も同じ", !oUndecided.applied && oUndecided.downAmount === 0 && oUndecided.payPct === 100 && !canonOutcomeOf(ctxOf(120, { prevLog: { direction: "assess", streak: 1 }, decided: "exclude" }), tp(120)).applied);
const nt = normTierOf(CANON.norm_tiers!, 4);
check("p175(3-5l) P-5 W 別規定＝週 4 目安→3〜4 日の段（12 日／60h・31 日の期は ×31/30＝13 日／62h）", nt?.days_required === 12 && J(normRequiredOf(nt!, 31)) === J({ days: 13, hours: 62 }) && J(normRequiredOf(nt!, 30)) === J({ days: 12, hours: 60 }), J(normRequiredOf(nt!, 31)));
check("p175(3-5m) P-5 CANON の器＝サ料 30／VIP 35・現金 10％ OFF（残額 10,000→1,000）・日払い上限（6h 以上 15,000）・時給帯（帯の外は基本）", serviceRateOf({ service_rate: 30, service_rate_by_seat: { vip: 35 } }, "vip") === 35 && serviceRateOf({ service_rate: 30, service_rate_by_seat: { vip: 35 } }, "free") === 30 && payDiscountOf({ cash: 10 }, "cash", 10_000) === 1000 && payDiscountOf({ cash: 10 }, "card", 10_000) === 0 && dailyPayCapOf([{ hours_min: 0, cap: 10_000 }, { hours_min: 6, cap: 15_000 }], 6.5) === 15_000 && hourlyAtOf([{ target: "hourly", from_min: 20 * 60, to_min: 22 * 60, value_amount: 2500, value_rate: null }], 21 * 60, 2000) === 2500 && hourlyAtOf([], 21 * 60, 2000) === 2000);
check("p175(3-5n) P-5 バック単位＝per_check 500×3＝1,500・per_30min 300×（90 分→3）＝900・hourly_add は固定 0（時給加算側）", backOf({ amount: 500, rate: null, unit: "per_check", checks: 3, seatedMinutes: 0, extensions: 0, sets: 0, subtotal: 0 }).total === 1500 && backOf({ amount: 300, rate: null, unit: "per_30min", checks: 0, seatedMinutes: 90, extensions: 0, sets: 0, subtotal: 0 }).total === 900 && backOf({ amount: 300, rate: null, unit: "hourly_add", checks: 0, seatedMinutes: 0, extensions: 0, sets: 0, subtotal: 0 }).total === 0);
// P-7 0177 の送り 4 方式（フラグ true のとき）
check("p175(3-7) P-7 0177 後＝deduction-panel は 'store'／'none' を okuri4wayOn() で選べる・payload は profiles.okuriModeOf（LILY 'store'／NOIR 'none'）＝フラグで眠る", src("lib/nox/shift/okuri-mode.ts").includes("export const okuriModeSelectableOf = (mode: OkuriMode, applied: boolean): boolean => applied || mode === \"actual\" || mode === \"flat\";") && prof.includes("export function okuriModeOf(code)"));
// ── (4) P-8 カード手数料の入金ごとの上書き（裁定393 追補4・0175 v2 ★21） ──
const RATES = { card: 10, emoney: 0, other: 0 } as const;
check("p175(4-1) P-8 店の率／なし／指定 ¥5,000＝手数料と受取額（入金 78,620・残額 78,620）", J(payFeeNoteWithModeOf("card", 78_620, RATES, "auto", null, 78_620)) === J({ key: "card", rate: 10, fee: 7862, receive: 86_482, mode: "auto" })
  && J(payFeeNoteWithModeOf("card", 78_620, RATES, "none", null, 78_620)) === J({ key: "card", rate: 0, fee: 0, receive: 78_620, mode: "none" })
  && J(payFeeNoteWithModeOf("card", 78_620, RATES, "manual", 5000, 78_620)) === J({ key: "card", rate: 0, fee: 5000, receive: 83_620, mode: "manual" })
  && payFeeNoteWithModeOf("cash", 1000, RATES, "manual", 5000, 1000) === null);
check("p175(4-2) P-8 p_fee_amount＝auto null／none 0／manual 指定（上限＝残額）", feeAmountArgOf("auto", 5000, 10_000) === null && feeAmountArgOf("none", 5000, 10_000) === 0 && feeAmountArgOf("manual", 5000, 10_000) === 5000 && feeAmountArgOf("manual", 50_000, 10_000) === 10_000 && feeAmountArgOf("manual", null, 10_000) === 0);
check("p175(4-3) P-8 行の文言と役割＝「手数料 ¥7,862（10%）」「手数料 ¥0（なし）」「手数料 ¥5,000（指定）」・スタッフは店の率だけ・mode なしの従来 note は auto", payFeeRowTextOf({ fee: 7862, rate: 10, mode: "auto" }) === "手数料 ¥7,862（10%）" && payFeeRowTextOf({ fee: 0, rate: 0, mode: "none" }) === "手数料 ¥0（なし）" && payFeeRowTextOf({ fee: 5000, rate: 0, mode: "manual" }) === "手数料 ¥5,000（指定）" && J(payFeeModesFor(false)) === J(["auto"]) && payFeeModesFor(true).length === 4 /* ★便 M-6: 4 択（率を指定を追加） */ && noteModeOf({ key: "card", rate: 10, fee: 1, receive: 2 }) === "auto");
const rb = src("app/(manage)/register/register-board.tsx");
check("p175(4-4) P-8 レジ＝p_fee_amount は rules0175On() のときだけ送る（...(rules0175On() ? { p_fee_amount: … } : {})）・3 択は rules0175On() && で包む・フラグ false は従来の 8 引数", rb.includes("...(rules0175On() ? { p_fee_amount: feeAmountArgOf(feeMode,") && rb.includes('{rules0175On() && payFeeKeyOf(payMethod) && payFeeRates[payFeeKeyOf(payMethod)!] > 0 && (() => {') && rb.includes('const feeMode0: PayFeeMode = rules0175On() ? feeMode : "auto";'));
const v2 = fs.existsSync("docs/tmp/0175_rules_bundle_v2_draft.sql") ? src("docs/tmp/0175_rules_bundle_v2_draft.sql") : "";
check("p175(4-5) P-8 0175 v2＝check_pay 11 引数（p_fee_amount）・payments.fee_amount／fee_source・manual は「（指定）」の行・audit に pay_fee_amount（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("p_fee_on boolean DEFAULT true, p_fee_amount integer DEFAULT NULL::integer)") && v2.includes("alter table public.payments add column if not exists fee_amount integer not null default 0;") && v2.includes("fee_source in ('auto','none','manual')") && v2.includes("'pay_fee_amount', v_fee, 'pay_fee_source', v_fee_source") && v2.includes("check_pay(uuid, text, integer, text, integer, uuid, text, text, numeric, boolean, integer)")));
// ── (5) P-9 キープボトルのタグ名と一覧（裁定419 候補・0175 v2 ★22） ──
check("p175(5-1) P-9 タグ名の既定値＝「{顧客名} {ボトル名}」・tag_label があればそれ・60 字", tagLabelDefaultOf("山田", "山崎") === "山田 山崎" && keepTagOf({ tag_label: "H様 山崎" }, "山田", "山崎") === "H様 山崎" && keepTagOf({ tag_label: null }, "山田", "山崎") === "山田 山崎" && tagLabelDefaultOf("a".repeat(70), "b").length === 60);
const KEEPS = [
  { id: "1", tag: "H様 山崎", customer: "山田", bottle: "山崎", shelf_no: "B-2", last_used_at: "2026-10-20T10:00:00Z" },
  { id: "2", tag: "佐藤様 響", customer: "佐藤", bottle: "響", shelf_no: "A-1", last_used_at: "2026-10-01T10:00:00Z" },
  { id: "3", tag: "鈴木様 白州", customer: "鈴木", bottle: "白州", shelf_no: null, last_used_at: null },
  { id: "4", tag: "田中様 山崎", customer: "田中", bottle: "山崎", shelf_no: "A-1", last_used_at: "2026-10-22T10:00:00Z" },
];
check("p175(5-2) P-9 検索＝タグ名・顧客名・ボトル名の部分一致（「山崎」2 件・「佐藤」1 件・空＝全件）", keepSearchOf(KEEPS, "山崎").length === 2 && keepSearchOf(KEEPS, "佐藤").length === 1 && keepSearchOf(KEEPS, "H様").length === 1 && keepSearchOf(KEEPS, "").length === 4);
check("p175(5-3) P-9 並び＝棚→最終利用日（新しい順）・棚なしは末尾（A-1 10/22→A-1 10/1→B-2→なし）", J(keepSortOf(KEEPS).map((k) => k.id)) === J(["4", "2", "1", "3"]), J(keepSortOf(KEEPS).map((k) => k.id)));
check("p175(5-4) P-9 レジのキープ呼び出し＝「H様 山崎 10/20」・最終利用なしはタグだけ", keepCallTextOf("H様 山崎", "2026-10-20T10:00:00Z") === "H様 山崎 10/20" && keepCallTextOf("H様 山崎", null) === "H様 山崎"
    /* ★12/01 相談役: 月日は店の営業日＝JST 10/21 07:00（UTC 10/20 22:00）は切替 06:00 の店で 10/21・JST 10/21 02:00（UTC 10/20 17:00）は前の営業日 10/20・切替 08:00 の店の JST 10/21 07:00 は 10/20 */
    && keepCallTextOf("H様 山崎", "2026-10-20T22:00:00Z") === "H様 山崎 10/21" && keepCallTextOf("H様 山崎", "2026-10-20T17:00:00Z") === "H様 山崎 10/20" && keepCallTextOf("H様 山崎", "2026-10-20T22:00:00Z", "08:00") === "H様 山崎 10/20");
check("p175(5-5) P-9 配線＝キープ登録は p_tag_label を rules0175On() のときだけ・顧客管理のタブと KPI・顧客詳細の列と行内編集・レジ呼び出しのタグ名は rules0175On() で包む・一覧部品は mount されない",
  src("app/(manage)/register/bottle-keep-panel.tsx").includes("...(rules0175On() ? { p_tag_label: fTag.trim() || null, p_shelf_no: fShelf.trim() || null } : {})")
  && src("app/(manage)/customers/customers-board.tsx").includes('if (rules0175On() && view === "keeps") {') && src("app/(manage)/customers/customers-board.tsx").includes("const viewTabs = rules0175On() ? (")
  && src("app/(manage)/customers/[id]/customer-detail.tsx").includes("{rules0175On() && <th>タグ名</th>}") && src("app/(manage)/customers/[id]/customer-detail.tsx").includes("<KeepEditModal keepId={keepOpen} level={keepEdit}") /* ★レジの便 5: 行の中の編集 → 見る・直す窓 */
  && src("components/nox/check-customers-card.tsx").includes("{rules0175On() && k.tag_label ? keepCallTextOf(k.tag_label, k.last_used_at, cutoffHm) :") /* ★12/01: 月日は店の営業日 */ && fs.existsSync("components/nox/keep-list.tsx"));
check("p175(5-6) P-9 0175 v2＝bottle_keeps.tag_label・bottle_keep_register 11 引数（既定「{顧客名} {ボトル名}」）・update 8 引数（null＝据え置き）・既存行の埋め（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("alter table public.bottle_keeps add column if not exists tag_label text;") && v2.includes("p_status text DEFAULT 'active'::text, p_tag_label text DEFAULT NULL::text)") && v2.includes("p_bottle_name text DEFAULT NULL::text, p_tag_label text DEFAULT NULL::text)") && v2.includes("tag_label = case when p_tag_label is null then tag_label else nullif(trim(p_tag_label), '') end") && v2.includes("where b.tag_label is null;")));
// ── (6) P-10 延長パターンの選択（裁定408 系・0175 v2 ★23） ──
const MENU = [{ rule_id: "r1", duration_min: 30, amount: 7000, label: "平日通常 30分", is_default: true }, { rule_id: "r2", duration_min: 30, amount: 4000, label: "週末通常 30分" }, { rule_id: "r3", duration_min: 60, amount: 13000, label: "平日通常 60分" }];
check("p175(6-1) P-10 選択中＝ext_rule_id が最優先（r2）・無ければ値の一致（r3）・それも無ければ既定（r1）・メニューなしは null", extCurrentOf(MENU, "r2", 30, 7000)?.rule_id === "r2" && extCurrentOf(MENU, null, 60, 13000)?.rule_id === "r3" && extCurrentOf(MENU, null, 45, 1)?.rule_id === "r1" && extCurrentOf(null, "r1", 30, 7000) === null && extCurrentOf([], null, 30, 7000) === null);
check("p175(6-2) P-10 延長ボタン＝「延長を追加（¥7,000 / 30分・平日通常 30分）」・1 パターンの店は名前なし＝▾ なし", extButtonTextOf(7000, 30, MENU, MENU[0]) === "延長を追加（¥7,000 / 30分・平日通常 30分）" && extButtonTextOf(3500, 30, [MENU[0]], MENU[0]) === "延長を追加（¥3,500 / 30分）" && extMenuShowOf(MENU) && !extMenuShowOf([MENU[0]]) && !extMenuShowOf(null));
check("p175(6-3) P-10 切替で単価が変わる＝r2 を選ぶと 4,000（自動延長も check_set_ext_rule が ext_fee を書くので追随）・延長行の名前「延長料金（週末通常 30分）」・旧伝票は「延長料金(30分)」", extCurrentOf(MENU, "r2", 30, 7000)?.amount === 4000 && extLineNameOf("週末通常 30分", 30) === "延長料金（週末通常 30分）" && extLineNameOf(null, 30) === "延長料金(30分)");
check("p175(6-4) P-10 ④ マスタの表記＝「4 件（上限 3・超過）」「3 件（上限 3）」「2 件（上限 3）」・超過と満杯の印", J(extCountTextOf(4)) === J({ text: "4 件（上限 3・超過）", over: true, full: true }) && J(extCountTextOf(3)) === J({ text: "3 件（上限 3）", over: false, full: true }) && extCountTextOf(2).full === false);
const pbS = src("app/(manage)/master/pricing/pricing-board.tsx");
check("p175(6-5) P-10 配線＝レジの cur／ボタン文言は rules0175On() で分岐（false＝従来の値一致）・マスタは実数表記＋超過の警告＋4 件目は送らない（ゲートなし）", rb.includes("const cur = rules0175On() ? extCurrentOf(menu,") && rb.includes("const curExt = rules0175On() ? extCurrentOf(menu,") && pbS.includes("const extCount = mig0224On() ? extCountTextV2Of(exts.length) : extCountTextOf(exts.length);") && pbS.includes("{extCountLabel}") /* ★0224（裁定508（提案））: 旗 false＝extCountTextOf（上限 3）のまま・true＝件数だけ */ && pbS.includes('rules.filter((r) => r.fee_kind === "extension" && r.is_active).length >= 3) { setMErr("延長パターンは 3 件までです'));
check("p175(6-6) P-10 0175 v2＝checks.ext_rule_id・check_set_ext_rule が ext_rule_id と label を書く・check_extension_add は label を併記・check_open は既定の rule_id（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("alter table public.checks add column if not exists ext_rule_id uuid references public.pricing_rules(id) on delete set null;") && v2.includes("ext_unit = coalesce(v_eunit, ext_unit), ext_rule_id = p_rule_id") && v2.includes("name_snapshot = '延長料金（' || coalesce(v_label, v_emin || '分') || '）'") && v2.includes("case when v_label is null then '延長料金(' || v_emin || '分)' else '延長料金（' || v_label || '）' end") && v2.includes("          r_ext.rule_id,   -- ★23 v2")));
// ── (7) 裁定421 候補 スタッフの割引・手数料カット（0175 v2 ★24） ──
check("p175(7-1) 421 段階＝未設定 0（承認制）・1 上限内は即時・2 不可・上限は円（無効値 0）", staffDiscountLevelOf(null) === 0 && staffDiscountLevelOf({ sys_staff_discount: 1 }) === 1 && staffDiscountLevelOf({ sys_staff_discount: 2 }) === 2 && staffDiscountLevelOf({ sys_staff_discount: 9 }) === 0 && staffDiscountCapOf({ staff_discount_cap: 10000 }) === 10000 && staffDiscountCapOf({ staff_discount_cap: -1 }) === 0);
check("p175(7-2) 421 割引ボタンの出方＝店長は direct・スタッフ 0＝request・1 上限内 direct／超過 request・2 none・確定後は request・キャストは常に none",
  discountActionOf({ role: "manager", level: 0, amount: 5000, cap: 0 }) === "direct" && discountActionOf({ role: "staff", level: 0, amount: 5000, cap: 10000 }) === "request"
  && discountActionOf({ role: "staff", level: 1, amount: 5000, cap: 10000 }) === "direct" && discountActionOf({ role: "staff", level: 1, amount: 15000, cap: 10000 }) === "request" && discountActionOf({ role: "staff", level: 1, amount: 5000, cap: 10000, closed: true }) === "request"
  && discountActionOf({ role: "staff", level: 2, amount: 100, cap: 10000 }) === "none" && discountActionOf({ role: "cast", level: 1, amount: 100, cap: 10000 }) === "none");
check("p175(7-3) 421 手数料の 3 択＝店長 3・スタッフは 1 のときだけ 3（0／2 は店の率だけ）・キャストは店の率だけ", feeModesForRoleOf("manager", 0).length === 4 && feeModesForRoleOf("staff", 1).length === 4 /* ★便 M-6: 4 択 */ && J(feeModesForRoleOf("staff", 0)) === J(["auto"]) && J(feeModesForRoleOf("staff", 2)) === J(["auto"]) && J(feeModesForRoleOf("cast", 1)) === J(["auto"]));
check("p175(7-4) 421 日報「割引（スタッフ即時）」＝staff_direct かつ approved の合計", staffDirectDiscountOf([{ amount: 3000, staff_direct: true, status: "approved" }, { amount: 2000, staff_direct: false, status: "approved" }, { amount: 999, staff_direct: true, status: "rejected" }]) === 3000);
check("p175(7-5) 421 配線＝レジは rules0175On() で discountActionOf・2 のスタッフはカードごと出さない・手数料 3 択は feeModesForRoleOf・店設定は set_store_profile の patch（sys_staff_discount／staff_discount_cap）・日報は approvals.staff_direct",
  rb.includes("const action = rules0175On() ? discountActionOf({ role: roleKey") && rb.includes("!(rules0175On() && !isManagerUp && staffDiscountLevelOf(storeSj) === 2)") && rb.includes("(rules0175On() ? feeModesForRoleOf(roleKey, staffDiscountLevelOf(storeSj)) : payFeeModesFor(isManagerUp))")
  && src("app/(manage)/master/cast-register-panel.tsx").includes("void patchStore({ sys_staff_discount: lv }") && src("app/(manage)/report/report-board.tsx").includes("staffDirect = staffDirectDiscountOf("));
check("p175(7-6) 421 0175 v2＝白名単 3 キー・approvals.staff_direct・approval_direct は staff（1）に開く＝上限 'over cap'・理由必須・申請からキャスト撤去・2 は申請も forbidden・check_pay の手数料カットは cast 不可／staff は 1 かつ上限内（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("'sys_staff_discount','staff_discount_cap','sys_cast_register',") && v2.includes("alter table public.approvals add column if not exists staff_direct boolean not null default false;") && v2.includes("if v_amount > v_cap then raise exception 'over cap'; end if;") && v2.includes("if nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'reason required'; end if;") && v2.includes("and public.auth_staff_can_register())) then   -- ★24 0175 v2（裁定420／421）: キャストの申請を撤去") && v2.includes("if p_fee_amount is not null and public.auth_role() = 'cast' then raise exception 'forbidden'; end if;")));
// ── (8) 裁定420 キャストのレジ使用 3 段階（0175 v2 ★25＝DB 側・ナビと卓の絞りは c2） ──
check("p175(8-1) 420 段階＝sys_cast_register 0／1／2・無ければ旧 boolean（true→1・false／無し→0）", castRegisterLevelOf({ sys_cast_register: 2 }) === 2 && castRegisterLevelOf({ cast_register_enabled: true }) === 1 && castRegisterLevelOf({ cast_register_enabled: false }) === 0 && castRegisterLevelOf(null) === 0 && castRegisterLevelOf({ sys_cast_register: 0, cast_register_enabled: true }) === 0);
check("p175(8-2) 420 ナビ「レジ」＝段階 ≥1 ∧ 本人許可 ∧（自分のスマホ ∨ 店端末 0）・OFF／本人不許可／店端末ありは出ない", castRegisterNavOf({ level: 1, canRegister: true, device: "own_phone", registerDevices: 1 }) && castRegisterNavOf({ level: 2, canRegister: true, device: "store_device", registerDevices: 0 }) && !castRegisterNavOf({ level: 0, canRegister: true, device: "own_phone", registerDevices: 0 }) && !castRegisterNavOf({ level: 1, canRegister: false, device: "own_phone", registerDevices: 0 }) && !castRegisterNavOf({ level: 1, canRegister: true, device: "store_device", registerDevices: 1 }));
check("p175(8-3) 420 会計系＝「会計まで」だけ・「注文のみ」は入金不可（RPC は forbidden）・日報「キャスト入金」＝cast の membership の入金の合計", castCanPayOf(2) && !castCanPayOf(1) && !castCanPayOf(0) && castPaymentsOf([{ amount: 5000, by_membership: "m1" }, { amount: 3000, by_membership: "m2" }, { amount: 1000, by_membership: null }], new Set(["m1"])) === 5000);
check("p175(8-4) 420 0175 v2＝sys_cast_register 導出（旧 true→1）・auth_cast_can_register は >0・auth_cast_register_level（内部）・check_pay は cast 2 のときだけ・receipt_issue に cast（2）・set_store_cast_register は両方を書く（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("'{sys_cast_register}', to_jsonb(case when coalesce(settings_json->>'cast_register_enabled', '') = 'true' then 1 else 0 end), true)") && v2.includes("public.auth_cast_register_level()\n RETURNS integer") && v2.includes("if public.auth_role() = 'cast' and public.auth_cast_register_level() < 2 then raise exception 'forbidden'; end if;") && v2.includes("and public.auth_cast_can_register() and public.auth_cast_register_level() >= 2)) then") && v2.includes("revoke execute on function public.auth_cast_register_level() from public, anon, authenticated, service_role;")));
check("p175(8-5) 420 配線＝店設定の 3 段階は rules0175On() のときだけ（set_store_profile patch sys_cast_register）・デモ payload＝ACE 会計まで＋即時 ¥10,000／LILY 注文のみ＋承認制（0175 前は読まれないキー）", src("app/(manage)/master/cast-register-panel.tsx").includes("void patchStore({ sys_cast_register: lv }") && src("scripts/demo/gen-demo.mjs").includes('code === "ace" ? { sys_staff_discount: 1, staff_discount_cap: 10000, sys_cast_register: 2, cast_register_device: "own_phone"'));
// ── (9) R-6 電子領収書＝簡易インボイス（裁定422 候補・0175 v2 ★26） ──
const tb = taxBreakdownOf(11_000, { t10: 10_000, t8: 0, other: 0 }, "floor", "tax_excluded");
check("p175(9-1) R-6 税率別の内訳＝外税の店（税抜 10,000＋税 1,000＝11,000 受領）→ 10% 対象 11,000・内税 1,000（1 税率 1 回丸め）・外税の行「10% 対象（税抜）¥10,000＋消費税 ¥1,000」", J(tb) === J([{ rate: 10, amount_incl: 11_000, tax: 1000, display: "tax_excluded" }]) && taxLineTextOf(tb[0]) === "10% 対象（税抜）¥10,000＋消費税 ¥1,000", J(tb));
const tbi = taxBreakdownOf(11_000, { t10: 11_000, t8: 0, other: 0 }, "floor", "tax_included");
check("p175(9-2) R-6 内税の店＝同じ受領額で同じ内訳（外税／内税で税額が一致＝1,000）・表示は「10% 対象 ¥11,000（内消費税 ¥1,000）」・8% と非課税は行を分ける・按分は構成比", tbi[0].tax === 1000 && taxLineTextOf(tbi[0]) === "10% 対象 ¥11,000（内消費税 ¥1,000）" && J(taxBreakdownOf(10_000, { t10: 6000, t8: 3000, other: 1000 }).map((r) => [r.rate, r.amount_incl, r.tax])) === J([[10, 6000, 545], [8, 3000, 222], [0, 1000, 0]]), J(taxBreakdownOf(10_000, { t10: 6000, t8: 3000, other: 1000 })));
check("p175(9-3) R-6 発行者＝登録番号 null の店は行が出ない・登録事業者は「登録番号 T…」・法人名→店名→住所→TEL", J(issuerLinesOf({ legal_name: "株式会社ノックス", store_name: "CLUB ACE", address: "新宿区 1-1-1", tel: "03-0000-0000", reg_no: null })) === J(["株式会社ノックス", "CLUB ACE", "新宿区 1-1-1", "TEL 03-0000-0000"]) && issuerLinesOf({ store_name: "CLUB ACE", reg_no: "T1234567890123" }).at(-1) === "登録番号 T1234567890123" && issuerLinesOf(null).length === 0);
check("p175(9-4) R-6 印紙の注意＝現金 5 万円以上は注意・4 万円は無し・カード 5 万円は無し（クレジットカード利用の 1 行が根拠）・併用は注意・支払方法の判定", stampNoticeOf("cash", 50_000) !== null && stampNoticeOf("cash", 49_999) === null && stampNoticeOf("card", 120_000) === null && stampNoticeOf("mixed", 50_000) !== null && paymentMethodOf([{ method: "card" }]) === "card" && paymentMethodOf([{ method: "cash" }, { method: "card" }]) === "mixed" && paymentMethodOf([]) === "other");
check("p175(9-5) R-6 登録番号の形式 T＋13 桁・但し書きの既定「ご飲食代として」", regNoValidOf("T1234567890123") && !regNoValidOf("1234567890123") && !regNoValidOf("T12345678901234") && receiptDescDefaultOf(null) === "ご飲食代として" && receiptDescDefaultOf(" 飲食代 ") === "飲食代");
check("p175(9-6) R-6 配線＝公開面は rules0175On() かつ凍結内訳があるときだけ簡易インボイス（紙の注記は出さない）・印刷は印紙の注意・台帳は支払列・店設定は InvoiceProfileFields（set_store_invoice_profile）・レジの但し書きの既定", src("app/r/[token]/page.tsx").includes("const inv = rules0175On() && Array.isArray(row.tax_breakdown) ? row : null;") && src("components/nox/receipt-print.tsx").includes("{rules0175On() && stampNoticeOf(r.payment_method, r.amount) &&") && src("app/(manage)/receipts/receipts-board.tsx").includes("{rules0175On() && <th style={{ width: 90 }}>支払</th>}") && src("app/(manage)/master/printer-panel.tsx").includes("{rules0175On() && <InvoiceProfileFields storeId={storeId} isOwner={isOwner} />}") && rb.includes("note: rules0175On() ? rcptDefaultDesc : \"\"") && src("components/nox/invoice-profile-fields.tsx").includes("supabase.rpc(\"set_store_invoice_profile\""));
// ★裁定536（決め 11・食い違い 118・2026-11-28）: 紙の領収書・レシート・台帳の登録番号は料金・会計の列（stores.invoice_reg_no）と「登録済み」から。プリンタの欄は読むだけ
const REG118 = "T1234567890123";
check("p175(9-8) 裁定536（決め 11）登録番号＝「登録済み」の店だけ列の番号・未登録（列に番号が残っていても）／番号なし／状態なし／null は空＝行を出さない（裁定90）・前後の空白は落とす・settings_json の値は見ない",
  printedRegNoOf({ invoice_status: "registered", invoice_reg_no: REG118 }) === REG118 && printedRegNoOf({ invoice_status: "unregistered", invoice_reg_no: REG118 }) === "" && printedRegNoOf({ invoice_status: "registered", invoice_reg_no: null }) === ""
  && printedRegNoOf({ invoice_status: null, invoice_reg_no: REG118 }) === "" && printedRegNoOf({}) === "" && printedRegNoOf(null) === "" && printedRegNoOf(undefined) === "" && printedRegNoOf({ invoice_status: "registered", invoice_reg_no: ` ${REG118} ` }) === REG118
  && printedRegNoOf({ invoice_status: "unregistered", invoice_reg_no: null, settings_json: { invoice_reg_no: "T9999999999999" } } as { invoice_status?: unknown; invoice_reg_no?: unknown }) === ""
  && issuerLinesOf({ store_name: "CLUB ACE", reg_no: printedRegNoOf({ invoice_status: "unregistered", invoice_reg_no: REG118 }) || null }).every((l) => !l.includes("登録番号")));
{
  const noCom = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
  const pr118 = src("app/api/print/poll/[store_token]/route.ts"), rcb118 = src("app/(manage)/receipts/receipts-board.tsx"), rcp118 = src("app/(manage)/receipts/page.tsx"), pp118 = src("app/(manage)/master/printer-panel.tsx"), sys118 = src("app/(manage)/master/system/page.tsx");
  check("p175(9-9) 裁定536（決め 11）配線＝レシートの route・レジ・台帳は printedRegNoOf で読む（settings_json.invoice_reg_no を印字に使わない）・プリンタの欄は読むだけ（入力なし・保存は読み込んだ値をそのまま送り返す＝今ある値を消さない）",
    pr118.includes('.select("name, settings_json, invoice_status, invoice_reg_no, invoice_registered_on")') && pr118.includes("reg_no: printedRegNoAtOf(store, checkBizDateOf(chk, receiptCutoffOf(store?.settings_json))),") && !noCom(pr118).includes('sjs("invoice_reg_no")') /* ★119（決めの問い 119-1）: printedRegNoOf → printedRegNoAtOf（登録日の 1 条件）・列に invoice_registered_on */
    && rb.includes("setInvoiceRegNo(printedRegNoOf(data as Record<string, unknown> | null));") && !noCom(rb).includes("invoice_reg_no as string")
    && rcp118.includes('select("id, name, invoice_status, invoice_reg_no, invoice_registered_on, settings_json")') && rcb118.includes("setPrintRegNo(printedRegNoAtOf(curStore, checkBizDateOf(chk, curStore?.cutoff_hm ?? null)));") && !noCom(rcb118).includes("settings_json") /* ★119: 台帳は 1 枚ごとに伝票の会計の営業日で決める・settings_json は page で切替時刻だけにして渡す */
    && sys118.includes("printRegNo={printedRegNoOf(store)}") && pp118.includes('data-regno-readonly="1"') && pp118.includes("p_reg_no: initialProfile.regNo, p_footer: profile.footer,") && !pp118.includes("regNo: e.target.value") && pp118.includes("{printRegNo && <div")
    && pp118.includes('<Link href="/master/pricing?tab=checkout"'));
  // ★119（裁定559-7・決めの問い 119-1＝はい・119-2a・119-2b＝推奨のとおり）: 紙の領収書・レシート・台帳の印刷も、receipt_issue（mig receipt_regdate_119 の後）と同じ判定
  const R = { invoice_status: "registered", invoice_reg_no: REG118 };
  check("p175(9-10) ★119 登録日の 1 条件＝登録日が空なら今までどおり・会計の営業日が登録日より前なら空・当日と後は番号・未登録はいつも空・会計の営業日が分からない時は空（登録日がある時だけ）・切替時刻は関数と同じ読み（空白を落とす・空は 06:00・形が違えば null）・会計の営業日は閉じた時刻（無ければ開いた時刻）",
    printedRegNoAtOf({ ...R, invoice_registered_on: null }, "2031-05-10") === REG118 && printedRegNoAtOf({ ...R, invoice_registered_on: "" }, null) === REG118
    && printedRegNoAtOf({ ...R, invoice_registered_on: "2031-05-11" }, "2031-05-10") === "" && printedRegNoAtOf({ ...R, invoice_registered_on: "2031-05-11" }, "2031-05-11") === REG118 && printedRegNoAtOf({ ...R, invoice_registered_on: "2031-05-11" }, "2031-05-12") === REG118
    && printedRegNoAtOf({ invoice_status: "unregistered", invoice_reg_no: REG118, invoice_registered_on: "2031-05-11" }, "2031-05-12") === "" && printedRegNoAtOf({ ...R, invoice_registered_on: "2031-05-11" }, null) === "" && printedRegNoAtOf(null, "2031-05-12") === ""
    && regNoForCheckOf(REG118, "2031-05-11T00:00:00", "2031-05-10") === "" && regNoForCheckOf("", null, "2031-05-12") === ""
    && receiptCutoffOf({ biz_cutoff_hm: " 05:00 " }) === "05:00" && receiptCutoffOf({ biz_cutoff_hm: "" }) === "06:00" && receiptCutoffOf(null) === "06:00" && receiptCutoffOf({}) === "06:00" && receiptCutoffOf({ biz_cutoff_hm: "25:00" }) === null && receiptCutoffOf([]) === "06:00"
    && checkBizDateOf({ closed_at: "2031-05-10T20:30:00Z", started_at: "2031-05-10T10:00:00Z" }, "06:00") === "2031-05-10" /* JST 05-11 05:30＝切替の前＝前の営業日 */);
  check("p175(9-10b) ★119 会計の営業日＝JST にして切替時刻を引いた日（0 時台は前の営業日）・閉じた時刻が無ければ開いた時刻・どちらも無い／切替時刻が null なら null",
    checkBizDateOf({ closed_at: "2031-05-10T15:30:00Z" }, "06:00") === "2031-05-10" && checkBizDateOf({ closed_at: "2031-05-10T21:30:00Z" }, "06:00") === "2031-05-11" && checkBizDateOf({ closed_at: null, started_at: "2031-05-10T12:00:00Z" }, "06:00") === "2031-05-10"
    && checkBizDateOf({}, "06:00") === null && checkBizDateOf({ closed_at: "2031-05-10T15:30:00Z" }, null) === null && checkBizDateOf(null, "06:00") === null
    && printedRegNoAtOf({ ...R, invoice_registered_on: "2031-05-11" }, checkBizDateOf({ closed_at: "2031-05-10T15:30:00Z" }, "06:00")) === "" /* 登録日の当日 0 時台に閉じた会計＝前の営業日＝番号なし（119-2b） */);
  const rbx = src("app/(manage)/register/register-board.tsx");
  check("p175(9-11) ★119 配線＝レジの会計完了の窓は伝票の閉じた時刻から会計の営業日を取り regNoForCheckOf で番号を決める・台帳の印刷は 1 枚ごとに伝票を読む（取引日ではなく会計の営業日）・レシートの route は伝票の closed_at／started_at と店の登録日",
    rbx.includes('.select("name, settings_json, card_surcharge_rate, payment_methods, price_display, invoice_status, invoice_reg_no, invoice_registered_on")') && rbx.includes("setRcptCutoff(receiptCutoffOf(data?.settings_json));")
    && rbx.includes('const { data } = await supabase.from("checks").select("closed_at, started_at").eq("id", closeCheckId).maybeSingle();') && rbx.includes("if (alive) setCloseBizDay(checkBizDateOf(data, rcptCutoff));")
    && rbx.includes("invoiceRegNo={regNoForCheckOf(invoiceRegNo, invoiceRegOn, closeBizDay)} />") && !noCom(rbx).includes("invoiceRegNo={invoiceRegNo}")
    && rcb118.includes('const { data: chk } = await supabase.from("checks").select("closed_at, started_at").eq("id", r.check_id).maybeSingle();') && rcb118.includes("invoiceRegNo={printRegNo} />") && !noCom(rcb118).includes("printRegNo(printedRegNoAtOf(curStore, r.biz_date") && rcb118.includes("onClick={() => void printRow(r)}>")
    && pr118.includes(".select(\"id, store_id, closed_at, started_at, nom_type,") && rcp118.includes(".map(({ settings_json, ...s }) => ({ ...s, cutoff_hm: receiptCutoffOf(settings_json) }));"));
}
check("p175(9-7) R-6 0175 v2＝receipt_issues 4 列・stores 3 列・receipt_issue が内訳／発行者／支払方法／sha256 を凍結・再発行は元行を取消して新番号（既存 ★2）・nox_receipt_public は drop→create で anon の ACL 明示・削除 RPC なし（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("alter table public.receipt_issues add column if not exists issued_hash text;") && v2.includes("alter table public.stores add column if not exists receipt_default_desc text;") && v2.includes("update public.receipt_issues set issued_hash = v_hash where id = v_id;") && v2.includes("set voided = true, void_note = '再発行のため取消', voided_at = now(), voided_by = v_actor") && v2.includes("drop function if exists public.nox_receipt_public(uuid);") && v2.includes("grant execute on function public.nox_receipt_public(uuid) to anon, authenticated;") && !/create or replace function public\.receipt_issue_delete/i.test(v2)));
// ── (10) R-7 キオスク端末の拡張（裁定423 候補・0175 v2 ★27） ──
check("p175(10-1) R-7 タイル＝店設定で ON のものだけ（無いキーは ON・出退勤が先頭）・無操作秒数 60〜900（既定 180）", J(kioskTilesOf(null, false)) === J(["punch", "register", "shift"]) && J(kioskTilesOf({ kiosk_features: { shift: false } }, false)) === J(["punch", "register"]) /* ★0190（裁定435）: フラグ true は 5 タイル＝verify:nox-k */ && kioskIdleSecOf(null) === 180 && kioskIdleSecOf({ kiosk_idle_sec: 300 }) === 300 && kioskIdleSecOf({ kiosk_idle_sec: 5 }) === 180);
check("p175(10-2) R-7 操作中のバー「操作中: 林（スタッフ）・残り 2:40」・解除の結果＝ok→unlocked・ambiguous→名前を選ぶ・locked／wrong_pin→PIN に戻る", operatorBarTextOf("林", "staff", 160) === "操作中: 林（スタッフ）・残り 2:40" && unlockNextOf({ ok: true, membership_id: "m", name: "林", role: "staff" }).phase === "unlocked" && unlockNextOf({ ok: false, reason: "ambiguous", candidates: [{ membership_id: "a", name: "A", role: "staff" }, { membership_id: "b", name: "B", role: "cast" }] }).candidates?.length === 2 && unlockNextOf({ ok: false, reason: "locked" }).phase === "pin" && unlockNextOf({ ok: false, reason: "wrong_pin" }).message === "PIN が違うか、この端末のレジを使えない人です" /* ★469（門 7） */);
check("p175(10-3) R-7 配線＝キオスクのホームのタイル（★裁定469（M-128・2026-11-09）: button → PIN → 本店のページ）・API は tiles／idleSec をフラグ true で返す・/mine に QR ボタン", src("app/kiosk/page.tsx").includes("{rules0175On() && kioskTilesShownOf(kioskTiles) && (") /* ★裁定468（M-127）: 1 つ以上で描く */ && src("app/kiosk/page.tsx").includes("onClick={() => setTileDest(KIOSK_FEATURE_HREF[k])}") && src("app/api/kiosk/punch-methods/route.ts").includes("idleSec: kioskIdleSecOf(sj)") && src("app/mine/page.tsx").includes("{rules0175On() && mig0185On() && (") && src("app/mine/page.tsx").includes("店の端末を開く（QR を読む）"));
check("p175(10-4) R-7 0175 v2＝kiosk_unlock（PIN だけ・2 人なら ambiguous→kiosk_login）・kiosk_lock（done／idle／manual）・auth_kiosk_operator は店設定の秒数・kiosk_sessions.end_reason・白名単 kiosk_features／kiosk_idle_sec（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("return jsonb_build_object('ok', false, 'reason', 'ambiguous', 'candidates', v_cands);") && v2.includes("return public.kiosk_login(v_mid, p_pin) ||") && v2.includes("if p_reason is null or p_reason not in ('done','idle','manual') then raise exception 'bad reason'; end if;") && v2.includes("make_interval(secs => coalesce((select (st.settings_json->>'kiosk_idle_sec')::int from public.stores st where st.id = k.store_id), 900))") && v2.includes("'kiosk_features','kiosk_idle_sec'];")));
// ── (11) R-7 の QR 解除（TOTP・裁定423 候補 ②追加） ──
const RFC_SECRET = Buffer.from("12345678901234567890").toString("hex"); // RFC 6238 Appendix B の秘密鍵（SHA1）
const hmacOf = (secretHex: string, counter: number) => new Uint8Array(createHmac("sha1", Buffer.from(secretHex, "hex")).update(Buffer.from(counterBytesOf(counter))).digest());
check("p175(11-1) QR TOTP＝RFC 6238 の検証値（SHA1・T=59s→counter 1→287082・T=1111111109→counter 37037036→081804）＝切り出しと counter の式が RFC どおり", totpCodeFromHmac(hmacOf(RFC_SECRET, 1)) === "287082" && totpCodeFromHmac(hmacOf(RFC_SECRET, 37037036)) === "081804" && totpCounterOf(59_000) === 1 && totpCounterOf(1_111_111_109_000) === 37037036);
check("p175(11-2) QR トークンは 30 秒で変わる＝counter が変わると値が変わる・残り秒のリング（59 秒→1・60 秒→30）・±1 窓は通る・2 つ前は期限切れで拒否", totpCodeFromHmac(hmacOf(RFC_SECRET, 1)) !== totpCodeFromHmac(hmacOf(RFC_SECRET, 2)) && totpRemainSecOf(59_000) === 1 && totpRemainSecOf(60_000) === 30 && tokenWindowOkOf(10, 11) && tokenWindowOkOf(12, 11) && !tokenWindowOkOf(9, 11));
check("p175(11-3) QR 同一トークンの 2 回目は拒否（5 分以内）・失敗 5 回で 10 分ロック・トークンの形 'noxk:<membership>.<6 桁>'", qrLockOf(5).locked && qrLockOf(5).minutes === 10 && !qrLockOf(4).locked && parseKioskQrToken(kioskQrTokenOf("8e190b83-185a-57e6-84c6-a9e7f1e2caa3", "287082"))?.code === "287082" && parseKioskQrToken("noxq:bad.1234") === null);
check("p175(11-4) ★QR 便（裁定423 変更）: キオスクのカメラで読む旧向きは撤去＝キオスクの解除パッドにカメラが無い（新しい向きは verify-nox-qr）", !src("components/nox/kiosk-unlock-pad.tsx").includes("getUserMedia"));
check("p175(11-5) QR 0175 v2＝memberships.qr_secret／qr_fail_count／qr_locked_until・kiosk_sessions.token_hash／unlock_method・kiosk_unlock_qr（±1 窓・5 回で 10 分・replay）・my_qr_secret・totp_code_of（内部）（起草ファイルがあるときだけ）", v2 === "" || (v2.includes("alter table public.memberships add column if not exists qr_secret text;") && v2.includes("unlock_method text not null default 'pin'") && v2.includes("public.totp_code_of(v_m.qr_secret, v_cnt - 1), public.totp_code_of(v_m.qr_secret, v_cnt + 1)") && v2.includes("qr_locked_until = case when qr_fail_count + 1 >= 5 then now() + interval '10 minutes' else qr_locked_until end") && v2.includes("return jsonb_build_object('ok', false, 'reason', 'replay');") && v2.includes("revoke execute on function public.totp_code_of(text, bigint) from public, anon, authenticated, service_role;")));
// ── (12) R-8 役割「管理者」（裁定425 候補・0175 v2 ★28） ──
__set0193ForTest(false); // ★0193（2026-11-04）: 12-1〜12-3 は 0193 前の R-8 の係留＝0193 後は verify:nox-0193c
check("p175(12-1) R-8 序列 owner→admin→manager→staff→cast・表示名「管理者」・権限判定は admin→owner（DB の auth_role と同じ式）・オーナー本人の判定は admin で false", J(ROLE_ORDER) === J(["owner", "admin", "manager", "staff", "cast"]) && roleLabelOf("admin") === "管理者" && roleLabelOf("owner") === "オーナー" && roleLabelOf("manager") === "店長" && effectiveRoleOf("admin") === "owner" && effectiveRoleOf("manager") === "manager" && effectiveRoleOf(null) === null && isOwnerRawOf("owner") && !isOwnerRawOf("admin"), J([roleLabelOf("admin"), effectiveRoleOf("admin")]));
check("p175(12-2) R-8 任命と解除＝オーナーは staff→店長／管理者・manager→スタッフ／管理者・admin→店長／スタッフ。管理者は staff↔manager だけ・admin には触れない。店長・スタッフは候補なし", J(roleChangeTargetsOf("owner", "staff")) === J(["manager", "admin"]) && J(roleChangeTargetsOf("owner", "manager")) === J(["staff", "admin"]) && J(roleChangeTargetsOf("owner", "admin")) === J(["manager", "staff"]) && J(roleChangeTargetsOf("admin", "staff")) === J(["manager"]) && J(roleChangeTargetsOf("admin", "manager")) === J(["staff"]) && J(roleChangeTargetsOf("admin", "admin")) === J([]) && J(roleChangeTargetsOf("manager", "staff")) === J([]) && J(roleChangeTargetsOf(null, "staff")) === J([]), J([roleChangeTargetsOf("owner", "staff"), roleChangeTargetsOf("admin", "staff")]));
check("p175(12-3) R-8 文言＝「管理者に昇格」「店長に昇格」「スタッフに降格」「店長に降格」（admin→manager）・注記はオーナーのみ（管理者だけに出る）・一覧の役割はフラグ false で staff／manager・true で +admin・ピルは admin／manager／plain・RPC の例外の日本語", roleChangeTextOf("staff", "admin") === "管理者に昇格" && roleChangeTextOf("staff", "manager") === "店長に昇格" && roleChangeTextOf("manager", "staff") === "スタッフに降格" && roleChangeTextOf("admin", "manager") === "店長に降格" && ownerOnlyNoteOf("admin") === "管理者のみ" /* ★0193 フラグ便: 表示 */ && ownerOnlyNoteOf("owner") === null && J(staffListRolesOf(false)) === J(["staff", "manager"]) && J(staffListRolesOf(true)) === J(["staff", "manager", "admin"]) && rolePillKindOf("admin") === "admin" && rolePillKindOf("manager") === "manager" && rolePillKindOf("staff") === "plain" && OWNER_ONLY.length === 4 && roleRpcErrJaOf("forbidden").includes("管理者のみ") && roleRpcErrJaOf("self").includes("自分"), roleChangeTextOf("admin", "manager"));
__set0193ForTest(null);
{
  const auth = src("lib/nox/auth.ts"), lay = src("app/(manage)/layout.tsx"), bil = src("app/(manage)/billing/page.tsx"), trm = src("app/terms/accept/page.tsx"), own = src("app/api/billing/_owner.ts"), sb = src("app/(manage)/staff/staff-board.tsx"), sp = src("app/(manage)/staff/page.tsx");
  check("p175(12-4) R-8 配線＝getSessionRole は rules0175On() のときだけ auth_role_raw を足す（false は auth_role 1 本・roleRaw＝role）・layout の「ご契約」導線と課金バナーは isOwnerRaw・表示名は roleLabelOf(roleRaw)・/billing と規約の同意と api/billing はフラグ true で本来の役割・スタッフ画面は set_membership_role と候補（従来 staff_change_role はフラグ false に残る）・監査（/audit）は触らない（管理者も読める）",
    auth.includes(`rules0175On()`) && auth.includes(`supabase.rpc("auth_role_raw")`) && auth.includes(`roleRaw: (role as string | null) ?? null`)
    && lay.includes(`const isOwnerRaw = rules0175On() ? roleRaw === "owner" : role === "owner";`) && lay.includes(`...(isOwnerRaw && !isDemo ? [{ href: "/billing", label: "ご契約" }] : [])`) && lay.includes(`<BillingBanner isOwner={isOwnerRaw} trialEnded={trialEnded} />`) /* ★裁定475 追補1（2026-11-10）: お試し終了の文言 */ && lay.includes(`roleLabelOf(roleRaw ?? role)`) && lay.includes(`...(role === "owner" ? [{ href: "/audit", label: "監査" }] : [])`)
    && bil.includes(`if ((rules0175On() ? roleRaw : role) !== "owner") redirect("/dashboard");`) && trm.includes(`isOwner={(rules0175On() ? roleRaw : role) === "owner"}`) && own.includes(`supabase.rpc(rules0175On() ? "auth_role_raw" : "auth_role")`)
    && sb.includes(`staffListRolesOf(rules0175On())`) && sb.includes(`"set_membership_role", { p_membership_id: sel.id, p_new_role: to }`) && sb.includes(`roleChangeTargetsOf(roleRaw, sel.role)`) && sb.includes(`!rules0175On() && (`) && sb.includes(`"staff_change_role", { p_membership_id: sel.id, p_new_role: to }`) && sb.includes(`data-owner-only-note="1"`) && sp.includes(`roleRaw={rules0175On() ? (roleRaw ?? role ?? "") : (role ?? "")}`)
    && !src("app/(manage)/audit/page.tsx").includes("rules0175On"));
  const sql = src("docs/tmp/0175_rules_bundle_v2_draft.sql");
  const cnt = (re: RegExp) => (sql.match(re) ?? []).length;
  check("p175(12-5) R-8 0175 v2 ★28＝memberships.role CHECK に 'admin'・auth_role は admin→'owner'（1 本）・auth_role_raw（新設・authenticated）・org_billing_select は auth_role_raw・terms_accept は auth_role_raw・set_membership_role（admin の付与・解除は raw owner・自分は不可）・owner_transfer（raw owner・相手 admin／manager）・行を読む 6 本に ('owner','admin','manager')・audit_logs_select は触らない",
    sql.includes(`check (role = any (array['owner'::text, 'admin'::text, 'manager'::text, 'staff'::text, 'cast'::text]))`) && cnt(/CREATE OR REPLACE FUNCTION public\.auth_role\(\)/g) === 1 && sql.includes(`select case when m.role = 'admin' then 'owner' else m.role end`)
    && sql.includes(`CREATE OR REPLACE FUNCTION public.auth_role_raw()`) && sql.includes(`grant execute on function public.auth_role_raw() to authenticated;`)
    && sql.includes(`create policy org_billing_select on public.org_billing for select to authenticated using (org_id = public.auth_org_id() and public.auth_role_raw() = 'owner');`)
    && sql.includes(`if public.auth_role_raw() <> 'owner' then raise exception 'forbidden'; end if;   -- 同意は owner`)
    && sql.includes(`if (p_new_role = 'admin' or v_row.role = 'admin') and v_raw <> 'owner' then raise exception 'forbidden'; end if;`) && sql.includes(`if v_row.id = public.auth_membership_id() then raise exception 'self'; end if;`) && sql.includes(`grant execute on function public.set_membership_role(uuid, text) to authenticated;`)
    && sql.includes(`CREATE OR REPLACE FUNCTION public.owner_transfer(p_membership_id uuid)`) && sql.includes(`if v_row.role not in ('admin','manager') then raise exception 'bad target'; end if;`) && sql.includes(`grant execute on function public.owner_transfer(uuid) to authenticated;`)
    && cnt(/role in \('owner','admin','manager'\)/g) === 6 && cnt(/role in \('owner','manager'\)/g) === 0 && cnt(/create policy audit_logs_select/g) === 0,
    J({ check: sql.includes("'admin'::text"), authRole: cnt(/CREATE OR REPLACE FUNCTION public\.auth_role\(\)/g), six: cnt(/role in \('owner','admin','manager'\)/g), old: cnt(/role in \('owner','manager'\)/g) }));
  const r8 = JSON.parse(src("docs/tmp/0175_live_r8.json")) as { fnTotal: number | string; fnsOwner: string[]; polsOwner: unknown[]; ownerLiteralCount: number | string };
  check("p175(12-6) R-8 読取の記録＝owner を含む RPC 210／314（literal 226）・RLS 70＝auth_role() の写しで全部に効く（★28 で書き換えた関数は 6 本＋新設 3 本だけ）", r8.fnsOwner.length === 210 && Number(r8.fnTotal) === 314 && r8.polsOwner.length === 70 && Number(r8.ownerLiteralCount) === 226, J([r8.fnsOwner.length, r8.fnTotal, r8.polsOwner.length, r8.ownerLiteralCount]));
}
__setRules0175ForTest(null); __setOkuri4wayForTest(null);
check("p175(3-9) 上書きを戻す＝定数（ON-1 から true）", rules0175On() === RULES_0175_APPLIED && okuri4wayOn() === OKURI_4WAY_APPLIED);

if (fails.length) { console.error(`verify:nox-p175prep FAIL ${fails.length}（pass ${pass}）\n` + fails.map((f) => ` - ${f}`).join("\n")); process.exit(1); }
console.log(`verify:nox-p175prep OK ${pass} checks（フラグ true＝便 ON-1・DB 段は verify-nox-0175-0176）`);
