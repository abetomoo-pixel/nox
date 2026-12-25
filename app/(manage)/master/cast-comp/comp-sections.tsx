"use client";
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50: 単位は入力欄の右の箱
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import UnitInput from "@/components/ui/unit-input"; // ★便 M5b M-50
import { OKURI_DEDUCTION_BLOCK_MSG, okuriDeductionBlockedOf, okuriDeductionWarnOf, type OkuriMode } from "@/lib/nox/shift/okuri-mode"; // ★裁定431 ③
import GroupedNumberInput from "@/components/ui/grouped-number-input"; // ★便 X13-G W-12 ④: 3 桁区切りの入力欄

import { NORM_AXES, NORM_AXIS_LABEL, NORM_AXIS_UNIT, normAxesOf, normTargetsOf, resolveNormTargetsOf, type NormTargets } from "@/lib/nox/store/norm-axes"; // ★裁定347（0171・便 P171）: 継承値の薄濃・採用軸の列
import type { StoreSettings } from "@/lib/nox/store-systems";
import { useCallback, useEffect, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import Modal from "@/components/ui/modal"; // ★2026-11-20 夕（相談役 ⑧A）: 自由設計のバックの編集は中央の窓
import { DAY_RULE_NOTE, DAY_RULE_OPTS, DED_KIND_CAST_OPTS, DED_PER_NOTE, DED_PER_OPTS_0195, dedAmountLabelOf, dedKindCastLabelOf, dedTargetLabelOf, dedUnitLabelOf } from "@/lib/nox/payroll/deduction-labels"; // ★0195（M-73）
import { mig0195On, mig0205On } from "@/lib/nox/rules-0175/flag"; // ★0195・★0205 v2
import { bizToday, cutoffHmOf } from "@/lib/nox/jst-today"; // ★0205 v2: 営業日の今日（店の締めの時刻）
import { dateLessLabelOf, planMonthDefaultOf, planMonthFromOf, planMonthLabelOf, planMonthRangeOf, planValidFromArgOf, planSwitchMinOf, planLockedMinMonthOf, storeFromYmOf, planMonthRangeForCastOf, PLAN_MONTH_RANGE_NOTE_JA } from "@/lib/nox/cast/plan-switch";
import { PANEL_OVERRIDE_KEYS, replaceOverrides } from "@/lib/nox/cast/pay-rule"; // ★F（12/24）: 上書きの入れ替え
import { mig0316On } from "@/lib/nox/rules-0175/flag"; // ★0316（食い違い 9） // ★0205 v2 ★0274 の画面（8／9）: 月の形
import MonthStep from "@/components/ui/month-step"; // ★0274 の画面（裁定573-2・8／9）
import { ResponsiveTable, SegmentTabs } from "@/components/ui/responsive-kit"; // ★裁定382（GV-B W-1）・373（W-3）
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { normPenaltyModeOf, type NormPenaltyMode } from "@/lib/nox/pay"; // ★裁定373
import { rpcErrJa } from "@/lib/nox/ui/rpc-err"; // ★裁定339: 一覧読取の error を和文で赤帯へ
import { slideAtLabelOf, type SlidePeriod } from "@/lib/nox/payroll/slide"; // ★裁定338（0168）: 判定期間の単位ラベル
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）

// キャスト・報酬レーン D2-1: 旧 CompMaster（報酬設計マスタ 6タブ）の解体先。
//   ★各タブ子コンポーネントは comp-master.tsx から**逐語移設**（JSX・RPC・引数・権限出し分けとも
//     1文字も変えていない）。タブ切替の殻だけを撤去し、実ページ3枚（plan/norma/deduction）が
//     必要なセクションを import して縦積みする（IA 分割＝裁定1・2）。
//   データ取得は useCompData（旧 CompMaster の load を関数ごと移設）＝各ページで必要分を読む。
// 3層防御の UI 層: layout でロール分岐（cast は到達不能）＋各セクションで D3a 出し分け。
//   最終防衛は DB（set_comp_plan/set_penalty_config は owner のみ・他は manager 以上＝mig0013）。

export type Slide = { at: number; wage: number };
export type BackModeRow = "per_count" | "rate";
// ★裁定113/123（mig0132〜0134）: 商品販売バック3方式。列は select("*") で載る（旧行は default 'product_rule'）。
//   型・ラベル正本は lib/nox/comp-methods.ts（simulator と共有）＝ここは再 export のみ。
import { PRODUCT_BACK_OPTIONS, type ProductBackMode } from "@/lib/nox/comp-methods";
import Picker from "@/components/nox/picker";
import PeriodSelect from "@/components/nox/period-select"; // ★X-13-28（便 P168）: 月の選択＝共通 select
import { bonusParamsOf, bonusTiersLabel, bonusTiersOf } from "@/lib/nox/bonus-tiers"; // ★便 P173 T-2（起票110）: 達成ボーナスの多段
import { SLIDE_ROWS_MAX, slideAddRow, slideErrOf, slideRemoveRow, slideRowsOf, slideToSave, slideWarnOf } from "@/lib/nox/comp/slide-rows"; // ★便 P174 T-1（裁定390）: 段数可変（1〜10）
import { Message } from "@/components/ui/toast"; // ★便 P174 T-1: 段の検査・警告
import { daysInMonthOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import { errJa, requiredNoteOf } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { LegalPayCutNotice } from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）
export { PRODUCT_BACK_OPTIONS, type ProductBackMode };
export type Plan = {
  slide_period?: string | null; // ★裁定338（0168）: 判定期間（monthly／half／daily・旧行は daily）
  slide_apply?: string | null; // ★便 P174 T-4（裁定395・0174 ★4）: 判定タイミング（null＝店設定）
  slide_basis?: string | null; slide_rank_ids?: string[] | null; // ★裁定343（0170）: 判定基準（sales／hon_count／dohan_count）・対象ランク（空＝全員）
  norm_days_target?: number | null; norm_dohan_target?: number | null; norm_sales_target?: number | null; norm_shimei_target?: number | null; // ★裁定347（0171）: プラン既定の目標（null＝継承なし）
  id: string; name: string; base: number; hon_back: number; jonai_back: number; dohan_back: number;
  sales_slide: Slide[]; point_slide: Slide[]; is_active: boolean;
  advance_loan_agreed?: boolean | null; advance_loan_agreed_at?: string | null; // ★0198 ★1（裁定458 ②・夜便レーン 3）: 前借り（貸付）の取扱いに同意（列は 0198 の手貼り後に乗る＝select("*")）
  // mig0086: 率バック方式（hon/jonai 独立・rate 中も円/本値は保持＝裁定v）
  hon_back_mode: BackModeRow; hon_back_rate: number | null;
  jonai_back_mode: BackModeRow; jonai_back_rate: number | null;
  dohan_back_mode?: BackModeRow | null; dohan_back_rate?: number | null; // ★便 W-10 #12（0175 で率を解錠）
  product_back_mode?: ProductBackMode | null; product_back_rate?: number | null; product_back_fixed?: number | null;
  product_back_fixed_hon?: number | null; product_back_fixed_jonai?: number | null; product_back_fixed_free?: number | null; // ★0153（296 追補2／305-12）: 区分別固定額（null＝一律）
};
/** ★0153: 区分別 3 欄の文字列→数値（空欄＝null＝一律） */
export function regionOf(r: { hon: string; jonai: string; free: string }): { hon: number | null; jonai: number | null; free: number | null } {
  const n = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.trunc(Number(v))));
  return { hon: n(r.hon), jonai: n(r.jonai), free: n(r.free) };
}
/** set_comp_plan の product_back 3引数（原則7＝常に全明示・pair は RPC と同条件＝当該 mode のときだけ値、他は null）。 */
export function productBackArgsOf(mode: ProductBackMode | null | undefined, rate: number | null | undefined, fixed: number | null | undefined,
  region?: { hon: number | null; jonai: number | null; free: number | null } | null) {
  const m: ProductBackMode = mode ?? "product_rule";
  return {
    p_product_back_mode: m,
    p_product_back_rate: m === "plan_rate" ? (rate ?? 0) : null,
    p_product_back_fixed: m === "plan_fixed" ? (fixed ?? 0) : null,
    // ★0153（296 追補2）: 区分別 3 欄＝plan_fixed のときだけ（空欄＝null＝一律 product_back_fixed を使う）。他の方式は null（RPC は 'bad product_back_fixed_hon'）
    p_product_back_fixed_hon: m === "plan_fixed" ? (region?.hon ?? null) : null,
    p_product_back_fixed_jonai: m === "plan_fixed" ? (region?.jonai ?? null) : null,
    p_product_back_fixed_free: m === "plan_fixed" ? (region?.free ?? null) : null,
  };
}
/** フロント検証＝RPC の pair/範囲と同条件（rate 0..100 整数・fixed >=0 整数）。null＝OK・文字列＝エラー文。 */
export function productBackErrOf(mode: ProductBackMode, rate: number, fixed: number): string | null {
  if (mode === "plan_rate" && !(Number.isInteger(rate) && rate >= 0 && rate <= 100)) return "売上の割合は 0〜100 の整数（%）で入力してください";
  if (mode === "plan_fixed" && !(Number.isInteger(fixed) && fixed >= 0)) return "固定額は 0 以上の整数（円/点）で入力してください";
  return null;
}
export type CastRow = { id: string; name: string };
// overrides_json: 数値4キー＋方式2キー（string）＋率2キー＝mig0086 の8キー
export type CastPlan = { cast_id: string; plan_id: string; overrides_json: Record<string, number | string>; valid_from?: string | null /* ★0205 v2: 開いた行の開始日（日付なしで効く月の文） */ };
// ★mig0114/0115（C1 §6-4 UI 段）: 追加コンポーネント（書き手は set_comp_component＝owner のみ）
export type CompRow = {
  id: string; kind: string; mode: string; amount: number | null; rate: number | null;
  params: Record<string, unknown>; priority: number; is_active: boolean;
};
const COMP_KIND_LABEL: Record<string, string> = { guarantee_min: "最低保証", achievement_bonus: "達成ボーナス" };
export type Norm = { id: string; cast_id: string; period: string; days_target: number; dohan_target: number; sales_target: number; shimei_target: number };
/** ★便 A M-74（2026-11-04）: 控除ルールの単位の日本語（0195 で 'pay_rate'＝報酬の% を足す） */
export const DED_PER_JA: Record<string, string> = { day: "日ごと", month: "月ごと", rate: "売上の%", pay_rate: "報酬の%" }; // ★0195（M-73）: pay_rate
export type Deduction = { id: string; name: string; amount: number; per: string; is_active: boolean;
  kind: string; basis_confirmed_at: string | null; basis_note: string | null; day_rule?: string | null }; // ★裁定98（mig0117）★0195: day_rule（always／pick）
// ★裁定98: 控除種別6値の表示ラベル（DB 固定語彙と1:1）
export const DED_KIND_JA: Record<string, string> = {
  unworked: "不就労分", sanction: "制裁（懲戒減給）", statutory: "法定控除",
  agreed_cost: "実費・協定（送り代等）", store_receivable: "売掛負担", advance_settlement: "前借り精算",
};
export type BackDef = { id: string; store_id: string /* ★F2（12/25）: 画面でも店で見分ける（読みは 12/25 11:45 から今見ている店の行だけ） */; name: string; basis: string; value: number; cond_json: { metric: string; min: number } | null; is_active: boolean };
export type Penalty = {
  fine_absent: number; fine_late: number; hours_per_shift: number; norm_on: boolean;
  norm_days_flat: number; norm_days_per: number; norm_dohan_flat: number; norm_dohan_per: number;
  late_grace_min: number; early_grace_min: number; over_grace_min: number;
  // ★便 P174 T-3（裁定394・0174 ★3）: 減額 4 軸＝指名・売上（売上は不足 1 単位ごと・単位 既定 10,000 円）
  norm_shimei_flat: number; norm_shimei_per: number; norm_sales_flat: number; norm_sales_per: number; norm_sales_unit: number;
};

export const METRICS = ["hon", "jonai", "dohan", "days", "sales", "pt", "champCnt", "bottleCnt"] as const;

// ── 表示ラベル（★表示テキスト専用）─────────────────────────────────────────
//   ★RPC 引数名・overrides_json のキー・<option value>・basis/cond_json.metric の保存値は
//     一切変えない。ここで置き換えるのは画面に出す文字だけ（送信値は英語のまま）。
//   自由バックの基準（basis）＋達成条件の metric に共用。'flat' は基準側のみ現れる。
//   語の根拠＝mock/nox-cast-reward/plan.html の報酬項目名（本指名/場内指名/同伴/ボトル・シャンパン/
//   売上バック）と mock/pages-2026-08/nox-cast-compensation-all-in-one.html（出勤日数/ボトル/シャンパン）。
//   ★sales は pay.ts の cast.sales＝按分後の総売上（モックの「本指名売上」とは別物）ゆえ「按分後」を明示。
//   ★pt は pay.ts の input.pointProducts＝ポイント対象商品の pt 合計。
const METRIC_LABEL_JA: Record<string, string> = {
  flat: "定額",
  hon: "本指名（本数）",
  jonai: "場内指名（本数）",
  dohan: "同伴（本数）",
  days: "出勤日数",
  sales: "売上（按分後）",
  pt: "ポイント商品pt",
  champCnt: "シャンパン（本数）",
  bottleCnt: "ボトル（本数）",
};
// 未知の保存値（将来 basis が増えた場合）はそのまま出す＝表示が空にならない。
const metricJa = (k: string): string => METRIC_LABEL_JA[k] ?? k;

// 遅刻・当欠の検知（閾値）の表示ラベルと単位（★state キー・RPC 引数名は英語のまま不変）。
//   ★0154 D3（裁定293-3）: 罰金の自動計算は撤去＝fine_absent／fine_late は計算に使われない（列は残す・UI から隠す・保存は現値を送る＝原則7）。
//              h ＝set_penalty_config の検証 `0 < p_hours_per_shift <= 24`＋pay.ts の wage×hoursPerShift。
//              分＝punch-match の late/early/over 判定閾値（閲覧ラベルも「N分」表記）。
const PENALTY_LABEL_JA: Record<keyof Penalty, string> = {
  fine_absent: "（旧）当欠罰金・計算に使いません",
  fine_late: "（旧）遅刻罰金・計算に使いません",
  hours_per_shift: "試算用 1シフト時間",
  norm_on: "ノルマ未達の検知を有効にする（給与の確定前に提案として出し、店が適用を選びます）",
  norm_days_flat: "出勤日数 未達の定額",
  norm_days_per: "出勤日数 不足1日につき",
  norm_dohan_flat: "同伴 未達の定額",
  norm_dohan_per: "同伴 不足1回につき", // ★便 NR-1 ⑥
  late_grace_min: "遅刻猶予",
  early_grace_min: "早退猶予",
  over_grace_min: "残留猶予",
  norm_shimei_flat: "指名 未達の定額", norm_shimei_per: "指名 不足1回につき", norm_sales_flat: "売上 未達の定額", norm_sales_per: "売上 不足1単位につき", norm_sales_unit: "売上の単位", // ★便 P174 T-3
};
const PENALTY_UNIT_JA: Partial<Record<keyof Penalty, string>> = {
  fine_absent: "円/回",
  fine_late: "円/回",
  hours_per_shift: "h",
  norm_days_flat: "円",
  norm_days_per: "円",
  norm_dohan_flat: "円",
  norm_dohan_per: "円",
  late_grace_min: "分",
  early_grace_min: "分",
  over_grace_min: "分",
};

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };
// ★裁定104: 数値入力の共通形＝スピナー非表示（.nox-numfield）＋ホイールで値が変わらない（onWheel blur）＋
//   右寄せ・inputMode numeric。幅は「見える桁数」: 円系＝7桁（1,000,000）・率%/日数/本数＝4桁
//   （input の左右 padding 20px＋境界2px を上乗せ＝クリップなしは DOM 実測で確認済み）。
//   幅は整数 px（`Nch + α` の calc は端数幅になり、scrollWidth 切上げ×clientWidth 切捨てで恒常的に
//   sw=cw+1 の偽クリップ判定になる＝DOM 実測で特定。整数幅なら全サイズ sw==cw を実測確認）。
//   66px＝4桁: 1ch≈8.45px（num=tabular 13px）×4 ＋ padding20 ＋ border2。92px＝7桁: ×7 ＋ 同。
const numFieldStyle = (digits: 7 | 4): React.CSSProperties => {
  const w = digits === 7 ? 92 : 66;
  return { ...input, textAlign: "right", width: w, minWidth: w };
};
const numWheelBlur = (e: React.WheelEvent<HTMLInputElement>) => e.currentTarget.blur();
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
export const secTitle: React.CSSProperties = t.cardTitle;
const note: React.CSSProperties = { fontSize: 14, color: "var(--sub)" };

// RPC エラーの日本語化（待遇マスタ系・他5ファイルの rpcErrJa と同型）。
//   ★mig0104（裁定77）の 'duplicate name'（set_comp_plan）を含む。既定は素の message を返す
//     ＝未知トークンを握り潰さない（rpcErrJa 各実装と同じ振る舞い）。
export function compErrJa(msg: string | undefined): string {
  if (!msg) return "処理できませんでした";
  if (msg.includes("duplicate name")) return "同じ名前のプランがあります";
  if (msg.includes("not found")) return "対象が見つかりません（再読込してください）";
  if (msg.includes("forbidden")) return "権限がありません";
  // ★裁定98（mig0117）: sanction の根拠確認まわり
  if (msg.includes("basis required")) return "制裁（懲戒減給）は根拠の確認チェックと確認内容の入力が必須です";
  if (msg.includes("bad basis note")) return "確認内容は 400 字以内で入力してください";
  if (msg.includes("bad kind")) return "控除種別が不正です";
  // ★#77（mig0116 set_cast_plan）: 'bad valid_from'＝過去日（< 今日）または現在行の適用開始日以前
  if (msg.includes("period finalized")) return "確定済みの給与期には適用できません（確定した期の次の日以降を指定してください）"; // ★0205 v2: set_cast_plan の新しい語（今の DB は出さない）
  if (msg.includes("bad valid_from")) return mig0205On() ? "適用する月は、今の割り当ての月より後の月にしてください" /* ★G-4（12/6・9）: 月で選ぶ形の字（0274 の画面） */ : "適用開始日は今日以降で、現在の適用開始日より後の日付にしてください";
  if (msg.includes("bad overrides")) return "上書き値が不正です（0 以上の整数・方式と値はペア）";
  // ★mig0134（裁定113）: 商品販売バック3方式の pair/範囲
  if (msg.includes("bad product_back_mode")) return "商品販売バックの方式が不正です";
  if (msg.includes("bad product_back_rate")) return "売上の割合は「売上の割合」方式のときだけ 0〜100 で入力してください";
  if (msg.includes("bad product_back_fixed")) return "固定額は「販売数 × 固定額」方式のときだけ 0 以上で入力してください";
  return errJa(msg); // ★裁定467（M-126）: 残りは辞書（不明は「処理できませんでした（bad xxx）」）
}

/** ★270（12/8 小さい物）: 行の無い店の画面の値。norm_on は false（給与は行が無い時 norm_on を false と読む＝collect.ts の ?? false と同じ）。
 *  前は true＝「遅刻・当欠の検知」だけを保存すると、見えていない norm_on=true も入り、給与の画面にノルマ未達の減額の提案が出るようになった。
 *  列の既定（0012 の default true）はそのまま＝画面がいつも明示値を送る（原則7）。 */
export const DEFAULT_PENALTY: Penalty = {
  fine_absent: 10000, fine_late: 3000, hours_per_shift: 5, norm_on: false,
  norm_days_flat: 5000, norm_days_per: 2000, norm_dohan_flat: 3000, norm_dohan_per: 1500,
  late_grace_min: 10, early_grace_min: 30, over_grace_min: 90,
  norm_shimei_flat: 0, norm_shimei_per: 0, norm_sales_flat: 0, norm_sales_per: 0, norm_sales_unit: 10000, // ★便 P174 T-3（0174 の列既定と同値）
};

/** 旧 CompMaster の load を移設した共通データフック（読みは RLS・書きは各セクションの RPC）。 */
export function useCompData(storeId: string, onError?: (m: string) => void) {
  const supabase = createClient();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [casts, setCasts] = useState<CastRow[]>([]);
  const [castPlans, setCastPlans] = useState<CastPlan[]>([]);
  const [norms, setNorms] = useState<Norm[]>([]);
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [backs, setBacks] = useState<BackDef[]>([]);
  const [penalty, setPenalty] = useState<Penalty>(DEFAULT_PENALTY);
  const [penaltyExists, setPenaltyExists] = useState(false);

  const load = useCallback(async () => {
    // ★12/25 11:45: 7 本とも今見ている店で絞る（経営者は会社の全部の店の行が読める＝前は、ほかの店のプラン・キャスト・ノルマ・控除・バックが混ざった）
    const [p, c, cp, n, d, b, pc] = await Promise.all([
      supabase.from("comp_plans").select("*").eq("store_id", storeId).order("name"), // ★裁定339（便 X-13d-1・X-13-23）: from は表名だけ（0153 便で列名が from に混入→PostgREST PGRST205 404→plans が常に空だった）
      supabase.from("casts").select("id, name").eq("store_id", storeId).eq("is_active", true).order("name"),
      // ★mig0114: 期間化後は現在行のみ（valid_to is null）。履歴行が生まれる挙動段の前に必須の追随。
      supabase.from("cast_plan").select("cast_id, plan_id, overrides_json, valid_from").eq("store_id", storeId).is("valid_to", null), // ★0205 v2: valid_from（日付なしで効く月の文）
      supabase.from("cast_norms").select("id, cast_id, period, days_target, dohan_target, sales_target, shimei_target").eq("store_id", storeId).order("period"),
      supabase.from("deductions").select("id, name, amount, per, is_active, kind, basis_confirmed_at, basis_note, day_rule").eq("store_id", storeId).order("name"), // ★裁定98 ★0195: +day_rule
      supabase.from("custom_back_defs").select("id, store_id, name, basis, value, cond_json, is_active").eq("store_id", storeId).order("name"),
      supabase.from("penalty_config").select("*").eq("store_id", storeId).maybeSingle(),
    ]);
    // ★裁定339: error を握りつぶさない＝失敗した読取は直前値を保持（[] に落とさない）・最初の error を赤帯（rpc-err の和文）へ
    const errs = [p, c, cp, n, d, b, pc].map((r) => r.error).filter((e): e is NonNullable<typeof e> => !!e);
    if (errs.length > 0) onError?.(`${rpcErrJa(errs[0].message)}（一覧の読取に失敗・表示は直前の値のままです）`);
    if (!p.error) setPlans((p.data ?? []) as Plan[]);
    if (!c.error) setCasts((c.data ?? []) as CastRow[]);
    if (!cp.error) setCastPlans((cp.data ?? []) as CastPlan[]);
    if (!n.error) setNorms((n.data ?? []) as Norm[]);
    if (!d.error) setDeductions((d.data ?? []) as Deduction[]);
    if (!b.error) setBacks((b.data ?? []) as BackDef[]);
    if (pc.data) { setPenalty(pc.data as unknown as Penalty); setPenaltyExists(true); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  useEffect(() => { void load(); }, [load]);

  return { plans, casts, castPlans, norms, deductions, backs, penalty, setPenalty, penaltyExists, reload: load };
}

// ── プラン（owner のみ編集・D3a）──
// ★N2（報酬プラン v3.1・規約 §6）: 段は固定列の表（段／判定基準／時給）・単位常時表示（basis=yen: `¥ … 以上`／pt: `… pt以上`・時給 `¥ … 円`）。
//   値・保存形（at/wage の3段・at=0 除外は送信時）は不変＝表示だけ。basis 省略時は従来呼び出し（PlanTab）と互換。
/** ★2026-11-16（Agoora 17:50）: 件数の段にこれ以上の値＝売上の額のまま残っている疑い */
export const SLIDE_COUNT_SUSPECT_AT = 1000;
export const SLIDE_COUNT_SUSPECT_NOTE = "段の値が件数としては大きすぎます。判定基準を売上から件数に変えたときは、段の値を件数で入れ直してください。";
export function SlideInput({ label, slide, setSlide, basis = "yen", desc, monthly = false, period, base, readOnly = false }: {
  /** ★効かない設定の便（相談役 12/25 17:05）: 見るだけ（店長）＝打てない・段の追加と削除を出さない */
  readOnly?: boolean;
  label: string; slide: Slide[]; setSlide: (s: Slide[]) => void; basis?: "yen" | "pt" | "count"; desc?: string; // ★裁定343: "count"＝件数基準（本指名／同伴の件数・単位は件）
  /** ★N3b（裁定288-7）: 店の slide_apply='next' なら閾値は「月間」（前月合計）・それ以外は「1 日」（period 未指定のとき） */
  monthly?: boolean;
  /** ★裁定338（0168・便 P168）: プランの判定期間＝閾値の単位ラベル（monthly／half／daily） */
  period?: SlidePeriod;
  /** ★267（12/8 の下書き）: プランの基本時給（渡すと、基本時給より低い段に警告＝計算では基本時給になる）。省略＝従来どおり */
  base?: number;
}) {
  // ★便 P174 T-1（裁定390・0174 ★1）: 段数を可変（1〜10 行・追加／削除）・初期 3 行（保存済みが空のとき）。昇順は保存前に検査（slideErrOf＝RPC と同条件）・時給の単調増加は警告のみ（slideWarnOf）。
  // ★X-13-19（便 X-13d-1）: 1 段 1 行「n段 [判定] 円 以上 → 時給 [時給] 円」。通貨は接尾「円」のみ・≤899 は .nox-sliderow の入力欄が伸縮して折り返さない（globals.css）。保存形 [{at, wage}]（at=0 は送信時に除外）は不変。
  const rows: Slide[] = slideRowsOf(slide);
  const set = (i: number, key: "at" | "wage", v: number) => {
    const next = rows.map((r, j) => (j === i ? { ...r, [key]: v } : r));
    setSlide(next);
  };
  const err = slideErrOf(rows); const warn = err ? null : slideWarnOf(rows, base);
  const atLabel = period ? slideAtLabelOf(period, basis) : basis === "yen" ? (monthly ? "以上（月間売上）" : "以上（1 日の売上）") : (monthly ? "pt 以上（月間）" : "pt 以上（1 日）"); // ★裁定338: period 優先
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ fontSize: 14, fontWeight: 700 }}>{label}</div>
      <div style={{ ...note, margin: "2px 0 6px" }}>{desc ?? `1〜${SLIDE_ROWS_MAX}段・昇順・0 の段は無効として除外`}</div>
      <div style={{ display: "grid", gap: 6 }}>
        {rows.map((r, i) => (
          <div key={i} className="nox-sliderow">
            <span className="n num">{i + 1}段</span>
            {basis === "yen"
              ? <MoneyInput value={r.at} onChange={(v) => set(i, "at", Number(v || 0))} style={input} width={118} disabled={readOnly} ariaLabel={`${i + 1}段の判定基準（売上）`} />
              : <UnitInput value={r.at} type="number" min={0} onChange={(v) => set(i, "at", Number(v))} unit={basis === "count" ? "件" : "pt"} width={118} disabled={readOnly} ariaLabel={`${i + 1}段の判定基準（${basis === "count" ? "件数" : "pt"}）`} />}{/* ★便 M5b M-50／M-53: 件・pt は入力欄の右の箱（売上は MoneyInput の ¥ の箱） */}
            <span className="u">{basis === "yen" ? atLabel : atLabel.replace(/^(pt|件) /, "")}</span>
            <span className="u">→ 時給</span>
            <MoneyInput value={r.wage} onChange={(v) => set(i, "wage", Number(v || 0))} style={input} width={118} disabled={readOnly} ariaLabel={`${i + 1}段の時給`} />
            {!readOnly && rows.length > 1 && <button type="button" style={btnLight} aria-label={`${i + 1}段を削除`} data-slide-del={i} onClick={() => setSlide(slideRemoveRow(rows, i))}>−</button>}
          </div>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
        {!readOnly && rows.length < SLIDE_ROWS_MAX && <button type="button" style={btnLight} data-slide-add="1" onClick={() => setSlide(slideAddRow(rows))}>＋ 段を追加（{rows.length}/{SLIDE_ROWS_MAX}）</button>}
      </div>
      {err && <Message kind="error" style={{ marginTop: 6 }}>{err}</Message>}
      {warn && <Message kind="warn" style={{ marginTop: 6 }}>{warn}</Message>}
      {/* ★2026-11-16（Agoora 17:50）: 判定基準を件数に変えても段の値は売上の額のまま残る＝件数としては大きすぎる値に気づける注意だけ（値は変えない・保存の形も不変） */}
      {basis === "count" && rows.some((r) => r.at >= SLIDE_COUNT_SUSPECT_AT) && <div data-slide-count-suspect="1"><Message kind="warn" style={{ marginTop: 6 }}>{SLIDE_COUNT_SUSPECT_NOTE}</Message></div>}
    </div>
  );
}

export function PlanTab({ plans, isOwner, storeId, setMsg, reload }: { plans: Plan[]; isOwner: boolean; storeId: string; setMsg: (m: string) => void; reload: () => Promise<void> }) {
  const supabase = createClient();
  const [id, setId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [base, setBase] = useState(0);
  const [honBack, setHonBack] = useState(0);
  const [jonaiBack, setJonaiBack] = useState(0);
  const [dohanBack, setDohanBack] = useState(0);
  // mig0086: 方式（円/本｜率）。率は mode='rate' のときだけ送る（排他 CHECK と同輪郭）。
  const [honMode, setHonMode] = useState<BackModeRow>("per_count");
  const [honRate, setHonRate] = useState(0);
  const [jonaiMode, setJonaiMode] = useState<BackModeRow>("per_count");
  const [jonaiRate, setJonaiRate] = useState(0);
  const [dohanMode, setDohanMode] = useState<BackModeRow>("per_count"); // ★便 W-10 #12
  const [dohanRate, setDohanRate] = useState(0);
  const [salesSlide, setSalesSlide] = useState<Slide[]>([]);
  const [pointSlide, setPointSlide] = useState<Slide[]>([]);
  const [active, setActive] = useState(true);
  // ★mig0134: product_back 3項は編集対象外だが、19引数全明示のため編集中プランの値を写して送る（省略＝default で戻る事故の封じ）
  const [pb, setPb] = useState<{ mode: ProductBackMode; rate: number | null; fixed: number | null }>({ mode: "product_rule", rate: null, fixed: null });
  // ★0153（296 追補2／305-12）: 区分別固定額の 3 欄（文字列＝空欄は null＝一律）。plan_fixed のときだけ表示
  const [pbRegion, setPbRegion] = useState<{ hon: string; jonai: string; free: string }>({ hon: "", jonai: "", free: "" });
  // ★C1 §6-4: 選択中プランの追加コンポーネント（RLS=comp_plans と同可視・書き手は owner のみ）
  const [comps, setComps] = useState<CompRow[]>([]);
  const [cKind, setCKind] = useState("guarantee_min");
  const [cAmount, setCAmount] = useState(0);
  const [cPriority, setCPriority] = useState(100);
  const [cActive, setCActive] = useState(true);
  const [cId, setCId] = useState<string | null>(null);

  async function loadComps(planId: string) {
    const { data } = await supabase.from("comp_plan_components")
      .select("id, kind, mode, amount, rate, params, priority, is_active")
      .eq("plan_id", planId).order("priority");
    setComps((data ?? []) as CompRow[]);
  }

  function edit(p: Plan) {
    setId(p.id); setName(p.name); setBase(p.base); setHonBack(p.hon_back);
    setJonaiBack(p.jonai_back); setDohanBack(p.dohan_back);
    setHonMode(p.hon_back_mode ?? "per_count"); setHonRate(p.hon_back_rate ?? 0);
    setJonaiMode(p.jonai_back_mode ?? "per_count"); setJonaiRate(p.jonai_back_rate ?? 0);
    setDohanMode(p.dohan_back_mode ?? "per_count"); setDohanRate(p.dohan_back_rate ?? 0); // ★便 W-10 #12
    setSalesSlide(p.sales_slide ?? []); setPointSlide(p.point_slide ?? []); setActive(p.is_active);
    setPb({ mode: p.product_back_mode ?? "product_rule", rate: p.product_back_rate ?? null, fixed: p.product_back_fixed ?? null });
    setPbRegion({ hon: p.product_back_fixed_hon != null ? String(p.product_back_fixed_hon) : "", jonai: p.product_back_fixed_jonai != null ? String(p.product_back_fixed_jonai) : "", free: p.product_back_fixed_free != null ? String(p.product_back_fixed_free) : "" }); // ★0153
    setCId(null); setCKind("guarantee_min"); setCAmount(0); setCPriority(100); setCActive(true);
    void loadComps(p.id);
  }

  // ★C1 §6-4: set_comp_component へ **9引数全値明示送信**（教訓43 型＝省略で default に戻る事故を封じる）。
  //   params の形（v2.0 UI が書く最小形・台帳へ仮置き記録・挙動段の payOf 実装と同時に確定）:
  //     guarantee_min      → {"period":"month"}（判定単位は月固定＝半月/日は挙動段で解錠）
  //     achievement_bonus  → {"thresholds":[{"pct":100,"amount":N}]}（★便 P173 T-2: {pct, amount} に一本化・多段の編集はプラン編集（plan-editor の BonusRows）。
  //                           ここで既存の多段行を保存するときは段を保ち、1 段目の金額だけを差し替える＝段を潰さない）
  async function saveComp() {
    if (!id) return;
    const cur = cId ? comps.find((c) => c.id === cId) : null;
    const tiers = cur && cur.kind === "achievement_bonus" ? bonusTiersOf(cur.params, cur.amount) : [{ pct: 100, amount: cAmount }];
    const params = cKind === "guarantee_min"
      ? { period: "month" }
      : bonusParamsOf(tiers.map((x, i) => (i === 0 ? { ...x, amount: cAmount } : x))).params;
    const { error } = await supabase.rpc("set_comp_component", {
      p_id: cId, p_plan_id: id, p_kind: cKind, p_mode: "amount",
      p_amount: cAmount, p_rate: null, p_params: params,
      p_priority: cPriority, p_is_active: cActive,
    });
    setMsg(error ? compErrJa(error.message) : cId ? "コンポーネントを更新しました" : "コンポーネントを追加しました");
    if (!error) { setCId(null); setCAmount(0); setCPriority(100); setCActive(true); await loadComps(id); }
  }
  const clean = (s: Slide[]) => s.filter((r) => r.at > 0).map((r) => ({ at: r.at, wage: r.wage }));
  async function save() {
    // ★14引数呼び（mig0086）。旧10引数のまま呼ぶと DEFAULT 'per_count' で rate プランの方式が
    //   黙って戻る既知挙動があるため、方式・率は常に明示送信（原則7 の boolean 明示と同列）。
    const { error } = await supabase.rpc("set_comp_plan", {
      p_id: id, p_store_id: storeId, p_name: name, p_base: base,
      p_hon_back: honBack, p_jonai_back: jonaiBack, p_dohan_back: dohanBack,
      p_sales_slide: clean(salesSlide), p_point_slide: clean(pointSlide),
      p_is_active: active, // 明示 boolean（原則7）
      p_hon_back_mode: honMode, p_hon_back_rate: honMode === "rate" ? honRate : null,
      p_jonai_back_mode: jonaiMode, p_jonai_back_rate: jonaiMode === "rate" ? jonaiRate : null,
      // ★mig0115: dohan も常に明示送信（省略すると DEFAULT 'per_count' が効く＝教訓43 型の必須化）。
      //   UI は per_count 固定＝率は R-2b（同伴 cast_id 必須）後に解錠（RPC も 'dohan rate requires R-2b' で封印中）。
      p_dohan_back_mode: dohanMode, p_dohan_back_rate: dohanMode === "rate" ? dohanRate : null, // ★便 W-10 #12（0175 で解錠＝率は小計の %）
      // ★mig0134: 19引数全明示（新規＝product_rule/null/null・編集＝行の値を写す）
      // ★0153（296 追補2）: 22 引数全明示＝区分別 3 欄（plan_fixed のときだけ値・空欄は null）
      ...productBackArgsOf(id ? pb.mode : "product_rule", id ? pb.rate : null, id ? pb.fixed : null, id ? regionOf(pbRegion) : null),
    });
    setMsg(error ? compErrJa(error.message) : id ? "プランを更新しました" : "プランを登録しました");
    if (!error) { setId(null); setName(""); setBase(0); setPb({ mode: "product_rule", rate: null, fixed: null }); setPbRegion({ hon: "", jonai: "", free: "" }); await reload(); }
  }

  return (
    <div>
      <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
      <table className="nox-table" style={{ marginBottom: 10 }}>
        <thead><tr>{["名称", "保証", "本", "場内", "同伴", "売上段", "pt段", "状態"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {plans.map((p) => (
            <tr key={p.id} onClick={() => edit(p)} style={{ cursor: "pointer" }}>{/* ★§6-4: 非 owner も選択可＝構成プレビューと components 閲覧（read-only） */}
              <td>{p.name}</td>
              <td className="num">{p.base}</td>
              <td className="num">{p.hon_back_mode === "rate" ? `率${p.hon_back_rate}%` : p.hon_back}</td>
              <td className="num">{p.jonai_back_mode === "rate" ? `率${p.jonai_back_rate}%` : p.jonai_back}</td>
              <td className="num">{p.dohan_back}</td>
              <td className="num">{(p.sales_slide ?? []).length}段</td>
              <td className="num">{(p.point_slide ?? []).length}段</td>
              <td style={{ color: p.is_active ? "var(--ok)" : "var(--sub)" }}>{p.is_active ? "有効" : "無効"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {isOwner ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
          <span style={note}>{id ? "編集中" : "新規"}</span>
          <input placeholder="プラン名" value={name} onChange={(e) => setName(e.target.value)} style={{ ...input, width: 150 }} />
          <label style={{ fontSize: 14 }}>基本時給 <MoneyInput value={base} onChange={(v) => setBase(Number(v || 0))} style={input} width={110} ariaLabel="基本時給" /></label>
          {/* mig0086: hon/jonai は方式トグル（円/本｜率）＋方式に応じた値入力。円/本値は率中も保持（裁定v）。 */}
          <label style={{ fontSize: 14 }}>本指名方式 <SegSelect value={honMode} onChange={(v) => setHonMode(v as BackModeRow)}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} /></label>
          {honMode === "rate" ? (
            <label style={{ fontSize: 14 }}>本 率 <UnitBox post="%"><input type="number" min={0} max={100} value={honRate} onChange={(e) => setHonRate(Number(e.target.value))} style={{ ...input, width: 70 }} /></UnitBox></label>
          ) : (
            <label style={{ fontSize: 14 }}>本（1 本あたり） <MoneyInput value={honBack} onChange={(v) => setHonBack(Number(v || 0))} style={input} width={100} ariaLabel="本指名バック" /></label>
          )}
          <label style={{ fontSize: 14 }}>場内方式 <SegSelect value={jonaiMode} onChange={(v) => setJonaiMode(v as BackModeRow)}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} /></label>
          {jonaiMode === "rate" ? (
            <label style={{ fontSize: 14 }}>場内 率 <UnitBox post="%"><input type="number" min={0} max={100} value={jonaiRate} onChange={(e) => setJonaiRate(Number(e.target.value))} style={{ ...input, width: 70 }} /></UnitBox></label>
          ) : (
            <label style={{ fontSize: 14 }}>場内（1 本あたり） <MoneyInput value={jonaiBack} onChange={(v) => setJonaiBack(Number(v || 0))} style={input} width={100} ariaLabel="場内指名バック" /></label>
          )}
          {/* ★便 W-10 #12: 同伴の率方式（0175 で解錠＝R-2b 済み）＝本指名・場内と同じ 2 択 */}
          <label style={{ fontSize: 14 }}>同伴方式 <SegSelect value={dohanMode} onChange={(v) => setDohanMode(v as BackModeRow)}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} /></label>
          {dohanMode === "rate" ? (
            <label style={{ fontSize: 14 }}>同伴 率 <UnitBox post="%"><input type="number" min={0} max={100} value={dohanRate} onChange={(e) => setDohanRate(Number(e.target.value))} style={{ ...input, width: 70 }} aria-label="同伴バックの率" /></UnitBox></label>
          ) : (
            <label style={{ fontSize: 14 }}>同伴（1 本あたり） <MoneyInput value={dohanBack} onChange={(v) => setDohanBack(Number(v || 0))} style={input} width={100} ariaLabel="同伴バック" /></label>
          )}
          {/* ★0153（296 追補2／305-12）: 商品バック「販売数 × 固定額」の区分別 3 欄（空欄＝一律の固定額）。同伴は本指名と同額。商品側の unit4 が最優先 */}
          {id && pb.mode === "plan_fixed" && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", width: "100%" }}>
              <span style={{ fontSize: 14, color: "var(--sub)" }}>商品バック 区分別（円/本・空欄＝一律 {pb.fixed ?? 0} 円）</span>
              {([["hon", "本指名"], ["jonai", "場内"], ["free", "フリー"]] as const).map(([k, label]) => (
                <label key={k} style={{ fontSize: 14 }}>{label} <GroupedNumberInput value={pbRegion[k]} placeholder="一律" onChange={(v) => setPbRegion((r) => ({ ...r, [k]: v }))} style={{ ...input, width: 80 }} ariaLabel={`商品バック ${label}`} /></label>
              ))}
              <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>同伴＝本指名と同額・商品ごとの区分別バックが最優先</span>
            </div>
          )}
          <div style={{ display: "flex", gap: 16, width: "100%" }}>
            <SlideInput label="売上スライド" slide={salesSlide} setSlide={setSalesSlide} />
            <SlideInput label="ポイントスライド" slide={pointSlide} setSlide={setPointSlide} />
          </div>
          <label style={{ fontSize: 14 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> 有効</label>
          <div className="nox-actions" style={{ flexBasis: "100%", width: "100%" }}>{/* ★便 BTN（裁定242）: 主ボタン（＋補助）は行の中央 */}
            <button style={btnDark} onClick={save}>{id ? "更新" : "登録"}</button>
            {id && <button style={btnLight} onClick={() => { setId(null); setName(""); }}>新規に戻す</button>}
          </div>
        </div>
      ) : <p style={note}>プランの編集は管理者のみ可能です（閲覧のみ）。</p>}
      {/* ── ★C1 §6-4（mig0115）: 追加コンポーネント＝選択中プランに付く行型（guarantee_min/achievement_bonus） ── */}
      {id && (
        <div className="nox-inset" style={{ padding: "10px 14px", marginTop: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <b style={{ fontSize: 14 }}>追加コンポーネント</b>
            <span style={note}>プランの基本（保証・バック・スライド）に足す報酬要素（書込は管理者のみ）</span>
          </div>
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table className="nox-table" style={{ marginBottom: 8 }}>
            <thead><tr>{["種類", "方式", "金額/率", "判定", "priority", "状態"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {comps.length === 0 && <tr><td colSpan={6} style={{ color: "var(--sub)" }}>（コンポーネントなし）</td></tr>}
              {comps.map((c) => (
                <tr key={c.id} onClick={() => { if (!isOwner) return; setCId(c.id); setCKind(c.kind); setCAmount(c.amount ?? 0); setCPriority(c.priority); setCActive(c.is_active); }}
                  style={{ cursor: isOwner ? "pointer" : "default" }}>
                  <td>{COMP_KIND_LABEL[c.kind] ?? c.kind}</td>
                  <td>{c.mode === "rate" ? "率" : "金額"}</td>
                  <td className="num">{c.mode === "rate" ? `${c.rate}%` : `¥${(c.amount ?? 0).toLocaleString()}`}</td>
                  <td>{c.kind === "guarantee_min" ? "月" : bonusTiersLabel(bonusTiersOf(c.params, c.amount))}</td>
                  <td className="num">{c.priority}</td>
                  <td style={{ color: c.is_active ? "var(--ok)" : "var(--sub)" }}>{c.is_active ? "有効" : "無効"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {isOwner && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <span style={note}>{cId ? "編集中" : "追加"}</span>
              <SegSelect value={cKind} onChange={(v) => setCKind(v)}
                options={[["guarantee_min", "最低保証"], ["achievement_bonus", "達成ボーナス"]] as const} />
              <label style={{ fontSize: 14 }}>{cKind === "guarantee_min" ? "保証額(円)" : "加算額(円)"}
                <MoneyInput value={cAmount} onChange={(v) => setCAmount(Number(v || 0))} style={input} width={120} ariaLabel="金額" /></label>
              {/* ★判定単位は v2.0 UI では月固定（半月/日は挙動段で解錠・params={"period":"month"} を送信） */}
              <span style={note}>{cKind === "guarantee_min" ? "判定単位: 月（固定）" : "1 段目の加算額（多段の編集はプラン編集の「達成ボーナス」）"}</span>
              <label style={{ fontSize: 14 }}>priority <input type="number" value={cPriority} onChange={(e) => setCPriority(Number(e.target.value))} style={{ ...input, width: 70 }} /></label>
              <label style={{ fontSize: 14 }}><input type="checkbox" checked={cActive} onChange={(e) => setCActive(e.target.checked)} /> 有効</label>
              <div className="nox-actions" style={{ flexBasis: "100%", width: "100%" }}>{/* ★便 BTN（裁定242）: 主ボタン（＋補助）は行の中央 */}
                <button style={btnDark} onClick={() => void saveComp()}>{cId ? "更新" : "追加"}</button>
                {cId && <button style={btnLight} onClick={() => { setCId(null); setCAmount(0); setCPriority(100); setCActive(true); }}>追加に戻す</button>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── ★C1 §6-4: このプランの構成（1枚プレビュー） ── */}
      {id && (
        <div className="nox-inset" style={{ padding: "10px 14px", marginTop: 8 }}>
          <b style={{ fontSize: 14 }}>このプランの構成</b>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 4, fontSize: 14 }}>
            <span>基本時給 <b className="num">¥{base.toLocaleString()}</b></span>
            <span>本指名 <b className="num">{honMode === "rate" ? `率${honRate}%` : `¥${honBack.toLocaleString()}/本`}</b></span>
            <span>場内 <b className="num">{jonaiMode === "rate" ? `率${jonaiRate}%` : `¥${jonaiBack.toLocaleString()}/本`}</b></span>
            <span>同伴 <b className="num">{dohanMode === "rate" ? `率${dohanRate}%` : `¥${dohanBack.toLocaleString()}/本`}</b></span>
            <span>スライド 売上{slideToSave(salesSlide).length}段・pt{slideToSave(pointSlide).length}段</span>
            {comps.filter((c) => c.is_active).map((c) => (
              <span key={c.id}>{COMP_KIND_LABEL[c.kind] ?? c.kind} <b className="num">{c.kind === "guarantee_min" ? `¥${(c.amount ?? 0).toLocaleString()}` : bonusTiersLabel(bonusTiersOf(c.params, c.amount))}</b>{c.kind === "guarantee_min" ? "/月" : "（達成時）"}</span>
            ))}
          </div>
        </div>
      )}

      {/* ★裁定vi: 率方式の帰属系統は check_lines（レジで課金した指名料）＝本数カウントとは別系統。運用注記必須。 */}
      <p style={{ ...note, marginTop: 8 }}>
        ※率方式は、レジの「この卓のキャスト」で本指名・場内指名にした時に伝票に入る指名料の額が対象です（指名料を課金しなかった伝票は率バックに入りません）。
      </p>
    </div>
  );
}

// ── 割当（manager 以上・inactive プランは選択肢に出さない）──
// ── 割当（U-2 補正・裁定104）: 行内編集型 ──
//   表1行＝キャスト（未割当は no_plan 行として並ぶ）。プラン select・適用開始日は行内、
//   個別上書きはセルのボタンで行直下に展開するパネル（縦積み4行＝保証時給・本・場内・同伴）。
//   set_cast_plan 4引数の呼び形は不変（p_cast_id / p_plan_id / p_overrides / p_valid_from）。
//   ★パネル未展開の保存は既存 overrides_json をそのまま同送＝プラン変更が上書きを黙って消さない。
//   ★パネル経由の保存は方式と値を必ずペアで送る（mig0086 の原子性）＝旧「値単独 override」は
//     次回パネル保存時に per_count ペアへ正規化される（保存キー・語彙は不変）。
type OvDraft = {
  useBase: boolean; base: string;
  useHon: boolean; honMode: BackModeRow; honVal: string;
  useJonai: boolean; jonaiMode: BackModeRow; jonaiVal: string;
  useDohan: boolean; dohanVal: string;
  // ★0153（305-12）: 商品バック区分別固定額の上書き（productBackFixedHon／Jonai／Free・空欄＝上書きなし）
  pbHon: string; pbJonai: string; pbFree: string;
};
function ovDraftFrom(json: Record<string, number | string> | null | undefined): OvDraft {
  const j = json ?? {};
  const honRate = j.honBackMode === "rate";
  const jonaiRate = j.jonaiBackMode === "rate";
  return {
    useBase: j.base == null, base: j.base != null ? String(j.base) : "",
    useHon: j.honBack == null && j.honBackRate == null,
    honMode: honRate ? "rate" : "per_count",
    honVal: honRate ? String(j.honBackRate ?? "") : j.honBack != null ? String(j.honBack) : "",
    useJonai: j.jonaiBack == null && j.jonaiBackRate == null,
    jonaiMode: jonaiRate ? "rate" : "per_count",
    jonaiVal: jonaiRate ? String(j.jonaiBackRate ?? "") : j.jonaiBack != null ? String(j.jonaiBack) : "",
    useDohan: j.dohanBack == null, dohanVal: j.dohanBack != null ? String(j.dohanBack) : "",
    pbHon: j.productBackFixedHon != null ? String(j.productBackFixedHon) : "", pbJonai: j.productBackFixedJonai != null ? String(j.productBackFixedJonai) : "", pbFree: j.productBackFixedFree != null ? String(j.productBackFixedFree) : "", // ★0153
  };
}

export function AssignTab({ plans, casts, castPlans, isManagerUp, setMsg, reload, storeId, norms, salesRpc = "get_cast_sales" }: {
  plans: Plan[]; casts: CastRow[]; castPlans: CastPlan[]; isManagerUp: boolean;
  setMsg: (m: string) => void; reload: () => Promise<void>;
  /** ★裁定106 B2: 進捗列（当月 sales_target ÷ get_cast_sales 暦月実績）。両方渡されたときだけ列を出す。 */
  storeId?: string; norms?: Norm[];
  /** ★287（Agoora 11/29・案 B）: 進捗の列の売上を読む RPC＝給与の判定と同じ売上（小計の店は get_cast_sales_subtotal）。渡さない＝get_cast_sales（今まで） */
  salesRpc?: "get_cast_sales" | "get_cast_sales_subtotal";
}) {
  const supabase = createClient();
  // ★裁定106: 当月（暦月）の実績＝get_cast_sales（owner=org 全店/manager=自店・実績なし＝0）。
  //   ※窓は暦月＝cast_norms.period の正規形（給与 period とは別物・cutoff 補正は RPC 側の biz_date）。
  const [progress, setProgress] = useState<Map<string, number> | null>(null);
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  useEffect(() => {
    if (!storeId) return;
    void (async () => {
      const last = daysInMonthOf(ym); // ★便 X13-H H-9: 末日は ym の月で（今月の日数を使っていた）
      const { data: gs } = await supabase.rpc(salesRpc, { /* ★287: 小計の店は get_cast_sales_subtotal（同じ引数・同じ列） */
        p_store_id: storeId, p_from: `${ym}-01`, p_to: `${ym}-${String(last).padStart(2, "0")}`,
      });
      const mp = new Map<string, number>();
      for (const r of (gs ?? []) as { cast_id: string; sales: number }[]) mp.set(r.cast_id, (mp.get(r.cast_id) ?? 0) + r.sales);
      setProgress(mp);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  const showProgress = !!storeId && !!norms;
  // ★0205 v2（旗 mig0205On）: 日付の欄の空＝営業日の月の 1 日から（set_cast_plan 案 A）。店の締めの時刻を 1 回読む（無し・読めない＝06:00）
  const [bizCutoff, setBizCutoff] = useState<string>("06:00");
  useEffect(() => {
    if (!mig0205On() || !storeId) return;
    void supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle().then(({ data }) => setBizCutoff(cutoffHmOf((data as { settings_json?: unknown } | null)?.settings_json)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★0205 v2（相談役 11/24 4:10 の ■3）: 効く月はキャストごと（プランの変更を予約してある人＝その月・月の 1 日の 0:00〜締め＝営業日の月）
  const emptyDateLabelOf = (cid: string): string | null => mig0205On() ? dateLessLabelOf(bizToday(bizCutoff), cpOf(cid)?.valid_from ?? null) : null;
  // ★0274 の画面（裁定573-2・8／9）: 割り当ての月＝既定は翌月（キャストの画面の「変更」と同じ・予約してある人はその次の月）・選べるのは今月〜12 か月先
  // ★0316（食い違い 9・相談役 12/13 00:20）: 選べる月＝キャストの詳細と同じ＝給与をまだ確定していない月から（店の確定した回＝planSwitchMinOf）
  const [planMin, setPlanMin] = useState<string | null>(null);
  const [planStoreFrom, setPlanStoreFrom] = useState<string | null>(null); // ★門 11（相談役 12/13 11:45）: 確定 0 件の店の下限＝店を作った月（キャストの詳細と同じ）
  useEffect(() => {
    if (!mig0316On() || !storeId) return;
    void supabase.from("stores").select("created_at").eq("id", storeId).maybeSingle().then(({ data }) => setPlanStoreFrom(storeFromYmOf((data as { created_at?: string } | null)?.created_at ?? null)));
    void supabase.from("payroll_runs").select("period, period_end").eq("store_id", storeId).in("status", ["finalized", "paid"]).then(({ data }) => setPlanMin(planSwitchMinOf((data ?? []) as { period: string; period_end: string | null }[])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  const monthRange = () => planMonthRangeOf(bizToday(bizCutoff), mig0316On() ? planMin : null, mig0316On() ? planStoreFrom : null);
  const monthRangeOf = (cid: string) => planMonthRangeForCastOf(monthRange(), cpOf(cid)?.valid_from ?? null); // ★門 12（相談役 12/13 13:00）: キャストごとの下の端＝キャストの詳細と同じ式
  const monthDefaultOf = (cid: string): string => planMonthDefaultOf(bizToday(bizCutoff), cpOf(cid)?.valid_from ?? null, monthRangeOf(cid));
  const progressOf = (cid: string) => {
    const sales = progress?.get(cid) ?? 0;
    const target = (norms ?? []).find((n) => n.cast_id === cid && n.period === ym)?.sales_target ?? 0;
    return { sales, target };
  };
  // 行内 draft（キャスト id キー）。プラン未変更の行はキー無し＝現在値を表示。
  const [rowPlan, setRowPlan] = useState<Record<string, string>>({});
  const [rowDate, setRowDate] = useState<Record<string, string>>({});
  // 上書きパネルは同時に1行のみ展開（openOv＝展開中のキャスト id・draft は展開時に保存値から初期化）。
  const [openOv, setOpenOv] = useState<string | null>(null);
  const [ovd, setOvd] = useState<OvDraft>(ovDraftFrom(null));
  const activePlans = plans.filter((p) => p.is_active); // inactive は割当不可（DB も 'plan inactive' で拒否）
  const planName = (pid: string) => plans.find((p) => p.id === pid)?.name ?? "(不明)";
  const cpOf = (cid: string) => castPlans.find((cp) => cp.cast_id === cid);
  const ovCount = (cid: string) => Object.keys(cpOf(cid)?.overrides_json ?? {}).length;

  function toggleOv(cid: string) {
    if (openOv === cid) { setOpenOv(null); return; }
    setOvd(ovDraftFrom(cpOf(cid)?.overrides_json));
    setOpenOv(cid);
  }
  // ★N4（対応表 K34・B層＝器あり UI なし）: cast_plan の適用履歴（mig0114 期間化・valid_from/valid_to）を**読み取りのみ**で展開。
  //   現在行（valid_to null）＋過去行を valid_from 降順。RLS＝cast_plan_select（manager 以上は店スコープ）。書込経路は不変。
  type PlanHist = { plan_id: string; valid_from: string | null; valid_to: string | null; overrides_json: Record<string, unknown> | null };
  const [histOpen, setHistOpen] = useState<string | null>(null);
  const [hist, setHist] = useState<PlanHist[]>([]);
  async function toggleHist(cid: string) {
    if (histOpen === cid) { setHistOpen(null); return; }
    const { data } = await supabase.from("cast_plan").select("plan_id, valid_from, valid_to, overrides_json")
      .eq("cast_id", cid).order("valid_from", { ascending: false, nullsFirst: false });
    setHist((data ?? []) as PlanHist[]);
    setHistOpen(cid);
  }

  // パネル draft → overrides_json（mig0086 の8キー語彙・方式と値はペア）。検証 NG は null＋メッセージ。
  function buildOverrides(d: OvDraft): Record<string, number | string> | null {
    const o: Record<string, number | string> = {};
    if (!d.useBase) {
      if (d.base === "") { setMsg("基本時給の値を入力してください（既定に戻すはチェックを付ける）"); return null; }
      o.base = Number(d.base);
    }
    if (!d.useHon) {
      if (d.honVal === "") { setMsg("本指名の値を入力してください（方式と値はペアで保存）"); return null; }
      if (d.honMode === "rate") { o.honBackMode = "rate"; o.honBackRate = Number(d.honVal); }
      else { o.honBackMode = "per_count"; o.honBack = Number(d.honVal); }
    }
    if (!d.useJonai) {
      if (d.jonaiVal === "") { setMsg("場内指名の値を入力してください（方式と値はペアで保存）"); return null; }
      if (d.jonaiMode === "rate") { o.jonaiBackMode = "rate"; o.jonaiBackRate = Number(d.jonaiVal); }
      else { o.jonaiBackMode = "per_count"; o.jonaiBack = Number(d.jonaiVal); }
    }
    if (!d.useDohan) {
      if (d.dohanVal === "") { setMsg("同伴の値を入力してください（既定に戻すはチェックを付ける）"); return null; }
      o.dohanBack = Number(d.dohanVal); // dohan の率方式は封印のまま（裁定86-②・R-2b 後も別 mig で解錠）
    }
    // ★0153（305-12）: 区分別固定額の上書き（空欄＝キーなし＝プラン側→一律）。負は RPC が 'bad overrides'
    if (d.pbHon.trim() !== "") o.productBackFixedHon = Number(d.pbHon);
    if (d.pbJonai.trim() !== "") o.productBackFixedJonai = Number(d.pbJonai);
    if (d.pbFree.trim() !== "") o.productBackFixedFree = Number(d.pbFree);
    return o;
  }

  async function saveRow(cid: string) {
    const cp = cpOf(cid);
    const pid = rowPlan[cid] ?? cp?.plan_id ?? "";
    if (!pid) { setMsg("プランを選択してください"); return; }
    // ★パネル展開中の行＝draft から構築。それ以外＝既存 overrides_json を無変更で同送（未割当は {}）。
    // ★F（相談役 12/24 19:50）: 欄に在る設定だけを入れ替える＝欄に無い設定（報酬型・1 出勤の額・固定の額）は今のまま残す。前は欄の中身だけを送り、報酬型が消えていた。
    const panel = openOv === cid ? buildOverrides(ovd) : null;
    if (openOv === cid && panel === null) return;
    const overrides = panel ? replaceOverrides(cp?.overrides_json, PANEL_OVERRIDE_KEYS, panel) : (cp?.overrides_json ?? {});
    const validFrom = planMonthFromOf(rowDate[cid] || monthDefaultOf(cid)); // ★0274 の画面（8／9）: いつも月の 1 日を送る（空＝今月 1 日にさかのぼる形はやめた）
    // ★mig0116: p_valid_from＝空なら null 明示（現在行の上書き）・指定日なら履歴生成（裁定101 補正2）。
    const { error } = await supabase.rpc("set_cast_plan", { p_cast_id: cid, p_plan_id: pid, p_overrides: overrides, p_valid_from: mig0316On() ? validFrom : planValidFromArgOf(validFrom, cp?.valid_from) }); /* ★0316: 旗のときは月の 1 日をそのまま送る（同じ月はサーバが上書き＝キャストの詳細と同じ） */ // ★9（裁定588・案）: 今の割り当てと同じ月＝null（その場で上書き）・違う月＝月の 1 日（新しい行）
    setMsg(error ? compErrJa(error.message) : `割当を保存しました（${planMonthLabelOf(validFrom.slice(0, 7))}適用）`);
    if (!error) {
      setRowDate((m) => ({ ...m, [cid]: "" }));
      setOpenOv(null);
      await reload();
    }
  }

  // ── 上書きパネルの1行（縦積み・行頭「既定を使う」＋固定幅ラベル＋方式トグル＋値）──
  //   ★JSX 関数呼び（<OvRow/> にしない）＝レンダーごとに component 型が変わると React が remount して
  //     入力中のフォーカスが毎キーで飛ぶ（DOM 実測で検出＝detached node）。関数呼びなら DOM 連続性が保たれる。
  const ovLabel: React.CSSProperties = { width: "5.5em", flex: "none", fontSize: 14, fontWeight: 700 };
  const ovRow = ({ label, use, onUse, mode, onMode, val, onVal, unit }: {
    label: string; use: boolean; onUse: (v: boolean) => void;
    mode?: BackModeRow; onMode?: (v: BackModeRow) => void;
    val: string; onVal: (v: string) => void; unit: string;
  }) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <label style={{ fontSize: 14, color: "var(--sub)", display: "flex", alignItems: "center", gap: 4, flex: "none" }}>
        <input type="checkbox" checked={use} onChange={(e) => onUse(e.target.checked)} /> 既定を使う
      </label>
      <span style={ovLabel}>{label}</span>
      {mode !== undefined && onMode !== undefined && (
        <span style={{ opacity: use ? 0.5 : 1 }}>
          <SegSelect value={mode} onChange={(v) => onMode(v as BackModeRow)}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} />
        </span>
      )}
      {unit.startsWith("円") /* ★M-155 ①: 金額は MoneyInput（¥）・単位は「／本」だけ残す */
        ? <MoneyInput value={val} disabled={use} placeholder={use ? "既定" : ""} onChange={onVal} width={130} ariaLabel={`${label}（金額）`} />
        : <input type="number" min={0} max={mode === "rate" ? 100 : undefined} value={val} disabled={use}
          className="nox-numfield num" inputMode="numeric" onWheel={numWheelBlur}
          placeholder={use ? "既定" : ""} onChange={(e) => onVal(e.target.value)}
          style={{ ...numFieldStyle(mode === "rate" ? 4 : 7), opacity: use ? 0.5 : 1 }} />}
      {unit.replace("円/", "").replace("円", "") && <span style={note}>{unit.startsWith("円") ? `／${unit.replace("円/", "").replace("円", "")}` : unit}</span>}
    </div>
  );

  return (
    <div className="nox-assignbox" data-assign-box="1">{/* ★門 12（相談役 12/13 14:30 の案 2）: 表の器の幅で札に切り替える（container query・globals.css .nox-assignbox） */}
      {/* ★門 13（相談役 12/13 17:05 の 1）: 横に送る案内の金色の字は外した（表が器に入らない幅は札＝横に送る場面が残らない・W12M／W12E で測った） */}
      <div className="nox-tablewrap plain nox-assignwrap">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 ★門 11: nox-assignwrap＝列の左右の余白を詰める（1280 幅で「変更」まで入る）・送り口の印を見える色に ★門 12（相談役 12/13 14:30 の案 2）: 表が枠に入らない幅は札（globals.css .nox-assignbox の @container） */}
      <table className="nox-table" style={{ marginBottom: 10 }}>
        <thead><tr>{(showProgress
          ? ["キャスト", "プラン", salesRpc === "get_cast_sales_subtotal" ? "進捗（当月売上・小計）" : "進捗（当月売上）" /* ★287 */, "適用する月" /* ★G-4（12/6・9） */, "上書き", ""]
          : ["キャスト", "プラン", "適用する月" /* ★G-4（12/6・9） */, "上書き", ""]).map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
        <tbody>
          {casts.map((c) => {
            const cp = cpOf(c.id);
            const curPid = cp?.plan_id ?? "";
            const selPid = rowPlan[c.id] ?? curPid;
            const curInactive = !!cp && !activePlans.some((p) => p.id === cp.plan_id);
            const n = ovCount(c.id);
            return (
              <FragmentRow key={c.id}>
                <tr>
                  <td>{c.name}{!cp && <span style={{ ...note, marginLeft: 6 }}>（未割当）</span>}</td>
                  <td data-label="プラン">
                    {isManagerUp ? (
                      <select value={selPid} onChange={(e) => setRowPlan((m) => ({ ...m, [c.id]: e.target.value }))} style={input}>
                        <option value="">{cp ? "プラン選択" : "未設定"}</option>{/* ★#76: 割当行の無いキャストは空＝placeholder「未設定」 */}
                        {curInactive && <option value={cp!.plan_id} disabled>{planName(cp!.plan_id)}（無効）</option>}
                        {activePlans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    ) : (cp ? `${planName(curPid)}${curInactive ? "（無効）" : ""}` : "—")}
                  </td>
                  {showProgress && (() => {
                    const { sales, target } = progressOf(c.id);
                    return (
                      <td className="num" style={{ fontSize: 14 }} data-label="進捗">
                        {target > 0
                          ? <>{sales.toLocaleString()} 円 / {target.toLocaleString()} 円{/* ★X-13-19: 通貨は接尾「円」 */}
                              <span style={{ marginLeft: 6, color: sales >= target ? "var(--ok)" : "var(--sub)" }}>
                                {Math.floor((sales * 100) / target)}%
                              </span></>
                          : sales > 0 ? <>{sales.toLocaleString()} 円<span style={{ marginLeft: 6, color: "var(--sub)" }}>目標なし</span></> : "—"}
                      </td>
                    );
                  })()}
                  <td data-label="適用する月">
                    {isManagerUp ? (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <MonthStep value={rowDate[c.id] || monthDefaultOf(c.id)} {...monthRangeOf(c.id)} lockedMin={mig0316On() ? planLockedMinMonthOf(planMin) : null} onChange={(ym) => setRowDate((m) => ({ ...m, [c.id]: ym }))} /* ★0274 の画面（8／9）: 月で選ぶ・既定＝翌月 */ ariaLabel="適用する月" />{/* 前の DatePicker（日付・空＝今月 1 日）は外した */}{/* ★M-82: 空＝今すぐ（いまの設定を上書き）・指定＝その日から適用 */}
                        {cp && (
                          <button type="button" onClick={() => void toggleHist(c.id)} title="適用履歴（期間つき・読み取りのみ）"
                            style={{ ...t.btnGhost, ...t.btnSm, border: histOpen === c.id ? "1px solid var(--gold)" : t.btnGhost.border }}>
                            履歴 {histOpen === c.id ? "▾" : "▸"}
                          </button>
                        )}
                      </span>
                    ) : "—"}
                  </td>
                  <td data-label="上書き">
                    {isManagerUp ? (
                      <button type="button" onClick={() => toggleOv(c.id)}
                        style={{ ...t.btnGhost, ...t.btnSm, border: openOv === c.id ? "1px solid var(--gold)" : t.btnGhost.border }}>
                        {n > 0 ? <span className="num">{n}件</span> : "—"} {openOv === c.id ? "▾" : "▸"}
                      </button>
                    ) : (n > 0 ? <span className="num">{n}件</span> : "—")}
                  </td>
                  <td className="assign-ops">
                    {isManagerUp && (
                      <button style={btnDark} onClick={() => void saveRow(c.id)} disabled={!selPid}>変更</button>
                    )}
                  </td>
                </tr>
                {openOv === c.id && (
                  <tr>
                    <td colSpan={showProgress ? 6 : 5}>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "4px 0" }}>
                        {ovRow({ label: "基本時給", use: ovd.useBase, onUse: (v) => setOvd((d) => ({ ...d, useBase: v })),
                          val: ovd.base, onVal: (v) => setOvd((d) => ({ ...d, base: v })), unit: "円" })}
                        {ovRow({ label: "本指名", use: ovd.useHon, onUse: (v) => setOvd((d) => ({ ...d, useHon: v })),
                          mode: ovd.honMode, onMode: (v) => setOvd((d) => ({ ...d, honMode: v, honVal: "" })),
                          val: ovd.honVal, onVal: (v) => setOvd((d) => ({ ...d, honVal: v })),
                          unit: ovd.honMode === "rate" ? "%" : "円/本" })}
                        {ovRow({ label: "場内指名", use: ovd.useJonai, onUse: (v) => setOvd((d) => ({ ...d, useJonai: v })),
                          mode: ovd.jonaiMode, onMode: (v) => setOvd((d) => ({ ...d, jonaiMode: v, jonaiVal: "" })),
                          val: ovd.jonaiVal, onVal: (v) => setOvd((d) => ({ ...d, jonaiVal: v })),
                          unit: ovd.jonaiMode === "rate" ? "%" : "円/本" })}
                        {ovRow({ label: "同伴", use: ovd.useDohan, onUse: (v) => setOvd((d) => ({ ...d, useDohan: v })),
                          val: ovd.dohanVal, onVal: (v) => setOvd((d) => ({ ...d, dohanVal: v })), unit: "円/本" })}
                        {/* ★0153（305-12）: 商品バック区分別固定額の上書き（plan_fixed のプランで効く・空欄＝上書きなし・同伴＝本指名） */}
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 14 }}>
                          <span style={{ color: "var(--sub)" }}>商品バック 区分別（円/本・空欄＝プランの値）</span>
                          {([["pbHon", "本指名"], ["pbJonai", "場内"], ["pbFree", "フリー"]] as const).map(([k, label]) => (
                            <label key={k}>{label} <GroupedNumberInput value={ovd[k]} placeholder="—" onChange={(v) => setOvd((d) => ({ ...d, [k]: v }))} style={{ ...input, width: 80 }} ariaLabel={`商品バック ${label}`} /></label>
                          ))}
                        </div>
                        <p style={{ ...note, margin: 0 }}>既定を使う＝プランの値のまま。方式と値はペアで保存されます（この行の「変更」で確定）。</p>
                      </div>
                    </td>
                  </tr>
                )}
                {histOpen === c.id && (
                  <tr>
                    <td colSpan={showProgress ? 6 : 5}>
                      <div style={{ padding: "4px 0" }}>
                        <div style={{ ...note, marginBottom: 4 }}>適用履歴（新しい順・今のものは「〜現在」）{/* ★G-4（12/6・9） */}</div>
                        {hist.length === 0 ? <span style={note}>履歴がありません</span> : (
                          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
                          <table className="nox-table" style={{ width: "auto" }}>
                            <thead><tr><th>適用期間</th><th>プラン</th><th>上書き</th></tr></thead>
                            <tbody>
                              {hist.map((h, i) => (
                                <tr key={i} style={{ opacity: h.valid_to ? 0.75 : 1 }}>
                                  <td className="num">{h.valid_from ?? "—"} 〜 {h.valid_to ?? "現在"}</td>
                                  <td>{planName(h.plan_id)}{h.valid_to ? "" : <span className="nox-stpill" style={{ marginLeft: 6, color: "var(--ok)" }}>適用中</span>}</td>
                                  <td className="num">{Object.keys(h.overrides_json ?? {}).length > 0 ? `${Object.keys(h.overrides_json ?? {}).length}件` : "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </FragmentRow>
            );
          })}
          {casts.length === 0 && <tr><td colSpan={showProgress ? 6 : 5} style={note}>キャストがいません</td></tr>}
        </tbody>
      </table>
      </div>
      {isManagerUp && mig0316On() && <p style={{ ...note, margin: "0 0 8px" }} data-plan-month-note="1">{PLAN_MONTH_RANGE_NOTE_JA}</p>}{/* ★門 12（相談役 12/13 13:10）: キャストの詳細と同じ字 */}
      {!isManagerUp && <p style={note}>割当はマネージャー以上のみ可能です。</p>}
    </div>
  );
}
// tbody 直下に <tr> 2本（本体行＋展開パネル行）を返すためのキー付き Fragment。
function FragmentRow({ children }: { children: React.ReactNode }) { return <>{children}</>; }

// ── ノルマ（manager 以上・mig0042 で4軸＝日数/同伴＋売上/指名）──
//   ★便 P174 T-3（裁定394）: 減額は 4 軸（出勤日数・同伴・指名・売上）＝PenaltyTab。payOf の normPenalty は 0 のまま（減額は精算調整＝0154 D3）。
//   ★0154 D3: 未達の罰金は撤去（検知のみ・減額は精算調整）。日数・同伴の検知は「遅刻・当欠の検知」タブの norm_on 配下。
export function NormTab({ casts, norms, isManagerUp, setMsg, reload, plans = [], castPlans = [], settings = null }: { casts: CastRow[]; norms: Norm[]; isManagerUp: boolean; setMsg: (m: string) => void; reload: () => Promise<void>; plans?: Plan[]; castPlans?: CastPlan[]; settings?: StoreSettings }) {
  // ★裁定347（0171・便 P171）: 継承値（プラン既定 comp_plans.norm_*_target）を薄く・上書き（cast_norms の非 0）を濃く。採用 OFF の軸（店設定 norm_axes）は列ごと出さない。一括入力は上書きとして保存（RPC 不変）
  const axes = normAxesOf(settings);
  const axisCols = NORM_AXES.filter((k) => axes[k]);
  const planOfCast = (cid: string): NormTargets => { const cp = castPlans.find((x) => x.cast_id === cid); const p = cp ? plans.find((x) => x.id === cp.plan_id) : null; return normTargetsOf(p ?? null); };
  const resolvedOf = (cid: string, n: Norm | null) => resolveNormTargetsOf(planOfCast(cid), n ? { days: n.days_target, dohan: n.dohan_target, sales: n.sales_target, shimei: n.shimei_target } : null, axes);
  // ★X-13-3（便 X-13a・2026-10-08）: 表形式（1 人＝1 行・列＝期間／日数(日)／同伴(回)／売上(円)／指名(回)・単位は見出しに固定・3 桁区切り）
  //   ＋チェックで複数選択→「選択した N 人にまとめて入力」（空欄の項目は変えない＝その人の現在値を再送・無ければ 0）。期間の初期値＝当月。
  //   RPC は set_cast_norm 6 引数のまま（1 人ずつ順に・失敗は和文で止める）。
  const supabase = createClient();
  const [period, setPeriod] = useState(currentPeriodOf());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<NormBulk>({ days: "", dohan: "", sales: "", shimei: "" });
  const [busy, setBusy] = useState(false);
  const normOf = (cid: string): Norm | null => norms.find((n) => n.cast_id === cid && n.period === period) ?? null;
  const toggle = (cid: string) => setPicked((prev) => { const n = new Set(prev); if (n.has(cid)) n.delete(cid); else n.add(cid); return n; });
  const allOn = casts.length > 0 && casts.every((c) => picked.has(c.id));
  const toggleAll = () => setPicked(allOn ? new Set() : new Set(casts.map((c) => c.id)));
  const anyInput = Object.values(bulk).some((v) => v.trim() !== "");

  async function saveBulk() {
    const ids = casts.map((c) => c.id).filter((id) => picked.has(id));
    if (ids.length === 0 || !period || busy) return;
    setBusy(true);
    let ng: string | null = null;
    for (const cid of ids) {
      const cur = normOf(cid);
      const args = normBulkArgsOf(bulk, cur);
      // 6引数を常に明示送信（mig0042 で4引数版は drop 済・部分省略は関数不一致で失敗する）
      const { error } = await supabase.rpc("set_cast_norm", { p_cast_id: cid, p_period: period, ...args });
      if (error) { ng = compErrJa(error.message); break; }
    }
    setBusy(false);
    setMsg(ng ?? `${ids.length} 人のノルマを保存しました（${period}）`);
    if (!ng) { setBulk({ days: "", dohan: "", sales: "", shimei: "" }); setPicked(new Set()); }
    await reload();
  }
  const fmt = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString());
  // ★M-155 ③: 売上は金額の部品（¥）・ほかは 3 桁区切りの数字欄・4 欄を同じ幅（.nox-normbulk の grid）
  const cell = (k: keyof NormBulk, v: string) => k === "sales"
    ? <MoneyInput placeholder="変えない" value={v} disabled={busy} onChange={(d) => setBulk((b) => ({ ...b, sales: d }))} ariaLabel={NORM_COL_LABEL[k]} width="100%" />
    : <input inputMode="numeric" placeholder="変えない" value={v} disabled={busy} onChange={(e) => setBulk((b) => ({ ...b, [k]: e.target.value.replace(/[^0-9]/g, "") }))} className="nox-numfield num" style={{ ...input, width: "100%", textAlign: "right" }} aria-label={NORM_COL_LABEL[k]} />;
  return (
    <div>
      {isManagerUp && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
          <label style={{ fontSize: 14 }}>期間 <PeriodSelect value={period} onChange={(v) => setPeriod(v)} ariaLabel="ノルマの期間（月）" /></label>{/* ★X-13-28（便 P168）: 月の選択は共通 select */}
          <span style={note}>表はこの期間の目標を表示します（未設定は —）。</span>
        </div>
      )}
      <ResponsiveTable className="plain">{/* ★裁定382（GV-B W-1）: <600 は 1 行 1 カード。★M1 第 2 レーン（裁定251）: 横スクロール容器 */}
      <table className="nox-table nox-normtable nox-rtable" style={{ marginBottom: 10 }}>
        <thead><tr>
          {isManagerUp && <th style={{ width: 34 }}><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="全員を選択" disabled={busy} /></th>}
          <th className="nox-norm-namehead">キャスト</th>{axisCols.map((k) => `${NORM_AXIS_LABEL[k]}(${NORM_AXIS_UNIT[k]})`).map((h) => <th key={h} className="num" data-norm-head={h}>{h}</th>)}{/* ★M-155 ③: 名前の直後に数字（期間は表の上の選択で分かる＝列を出さない） */}{/* ★便 BTN ③: 値（td.num＝右揃え）と見出しを同じ揃えに */}{/* ★裁定347: 採用軸だけ */}
        </tr></thead>
        <tbody>
          {casts.map((c) => { const n = normOf(c.id); const r = resolvedOf(c.id, n); return (
            <tr key={c.id} className={picked.has(c.id) ? "on" : undefined} onClick={isManagerUp ? () => toggle(c.id) : undefined} style={isManagerUp ? { cursor: "pointer" } : undefined}>
              {isManagerUp && <td onClick={(e) => e.stopPropagation()}><input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} aria-label={`${c.name} を選択`} disabled={busy} /></td>}
              <td className="nox-norm-name">{c.name}</td>
              {axisCols.map((k) => (/* ★裁定347: 上書き（cast_norms）＝濃・継承（プラン既定）＝薄＋title・なし＝— */
                <td key={k} className="num" data-short={NORM_AXIS_LABEL[k]} data-source={r.source[k] ?? "none"} title={r.source[k] === "plan" ? "プランの既定（継承）" : r.source[k] === "override" ? "個別の上書き" : undefined}
                  style={r.source[k] === "plan" ? { color: "var(--sub)", opacity: 0.75 } : r.source[k] === "override" ? { fontWeight: 700 } : undefined}>{fmt(r.value[k])}</td>
              ))}
            </tr>
          ); })}
          {casts.length === 0 && <tr><td colSpan={(isManagerUp ? 2 : 1) + axisCols.length} style={note}>在籍キャストがいません</td></tr>}
        </tbody>
      </table>
      </ResponsiveTable>
      {isManagerUp ? (
        <>
          <div className="nox-inset" style={{ padding: "10px 12px" }}>
            <div className="nox-normbulk" style={{ ["--nox-normbulk-n" as string]: String(Math.max(1, axisCols.length)) } as React.CSSProperties}>{/* ★M-155 ③: 項目名を欄の上・採用した軸の数で同じ幅 */}{/* ★便 M2（BTN 追記）: 390 は 2 つ横並び・各 50%（「変えない」が切れない幅） */}
              {axes.days && <label data-norm-bulk="days"><span>日数(日)</span>{cell("days", bulk.days)}</label>}
              {axes.dohan && <label data-norm-bulk="dohan"><span>同伴(回)</span>{cell("dohan", bulk.dohan)}</label>}
              {axes.sales && <label data-norm-bulk="sales"><span>売上</span>{cell("sales", bulk.sales)}</label>}
              {axes.shimei && <label data-norm-bulk="shimei"><span>指名(回)</span>{cell("shimei", bulk.shimei)}</label>}
            </div>
            <div className="nox-actions" style={{ marginTop: 8 }}>{/* ★便 BTN（今回の指摘）: まとめて入力は入力欄の下の中央 */}
              <button style={btnDark} onClick={() => void saveBulk()} disabled={busy || picked.size === 0 || !period || !anyInput} data-norm-bulk-save="1">選択した {picked.size} 人にまとめて入力</button>
            </div>
            <p style={{ ...note, marginTop: 6 }}>空欄の項目は変えません（その人の現在値のまま）。表の行をタップして選択します。</p>
          </div>
        </>
      ) : <p style={note}>ノルマはマネージャー以上のみ可能です。</p>}
    </div>
  );
}

/** ★X-13-3: まとめて入力の下書き（空欄＝変えない） */
export type NormBulk = { days: string; dohan: string; sales: string; shimei: string };
export const NORM_COL_LABEL: Record<keyof NormBulk, string> = { days: "日数(日)", dohan: "同伴(回)", sales: "売上(円)", shimei: "指名(回)" };
/** 当月 'YYYY-MM'（端末のローカル時刻＝JST 運用） */
export function currentPeriodOf(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
/** 空欄は現在値（無ければ 0）を再送＝set_cast_norm は 6 引数を常に明示送信 */
export function normBulkArgsOf(b: NormBulk, cur: Pick<Norm, "days_target" | "dohan_target" | "sales_target" | "shimei_target"> | null): { p_days_target: number; p_dohan_target: number; p_sales_target: number; p_shimei_target: number } {
  const v = (s: string, curv: number | null | undefined) => (s.trim() === "" ? (curv ?? 0) : Number(s));
  return { p_days_target: v(b.days, cur?.days_target), p_dohan_target: v(b.dohan, cur?.dohan_target), p_sales_target: v(b.sales, cur?.sales_target), p_shimei_target: v(b.shimei, cur?.shimei_target) };
}

// ── 控除（manager 以上）──
export function DeductionTab({ deductions, isManagerUp, storeId, setMsg, reload, okuriMode = "none", castCount = 0 }: { deductions: Deduction[]; isManagerUp: boolean; storeId: string; setMsg: (m: string) => void; reload: () => Promise<void>; okuriMode?: OkuriMode; /** ★0195: 「対象」列の分母（店の有効なキャスト数） */ castCount?: number }) {
  const supabase = createClient();
  const [id, setId] = useState<string | null>(null);
  // ★0195（裁定447 差し替え版・M-73・裁定447 ④）: 日ごとの既定（always／pick）・単位 4・種別 2 択・「対象」列（deduction_rule_casts_get）
  const [dayRule, setDayRule] = useState("always");
  const [ruleCasts, setRuleCasts] = useState<{ rule_id: string; cast_id: string; enabled: boolean; amount_override: number | null }[]>([]);
  useEffect(() => {
    if (!mig0195On() || !storeId) return;
    let alive = true;
    void supabase.rpc("deduction_rule_casts_get", { p_store_id: storeId }).then(({ data }) => { if (alive) setRuleCasts((data ?? []) as typeof ruleCasts); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, deductions]);
  const [name, setName] = useState("");
  const [amount, setAmount] = useState(0);
  const [per, setPer] = useState("day");
  const [active, setActive] = useState(true);
  // ★裁定98: 種別＋sanction の根拠確認（RPC が保存のたびに必須化＝チェックは編集時も毎回入れ直す）
  const [kind, setKind] = useState("agreed_cost");
  const [basisConfirmed, setBasisConfirmed] = useState(false);
  const [basisNote, setBasisNote] = useState("");
  function edit(d: Deduction) {
    setId(d.id); setName(d.name); setAmount(d.amount); setPer(d.per); setActive(d.is_active);
    setKind(d.kind ?? "agreed_cost"); setBasisConfirmed(false); setBasisNote(d.basis_note ?? ""); setDayRule(d.day_rule ?? "always"); // ★0195
  }
  function resetForm() { setId(null); setName(""); setAmount(0); setKind("agreed_cost"); setBasisConfirmed(false); setBasisNote(""); setDayRule("always"); }
  async function save() {
    if (okuriDeductionBlockedOf(okuriMode, name)) { setMsg(OKURI_DEDUCTION_BLOCK_MSG); return; } // ★裁定431 ③
    // ★裁定98: 9引数を常に明示送信（kind を省略する経路を作らない＝教訓43 型）。非 sanction は false/null 固定。
    if ((per === "rate" || per === "pay_rate") && (amount < 0 || amount > 100)) { setMsg("率は 0〜100 の範囲で入力してください"); return; } // ★0195: RPC の bad amount と同じ柵
    const { error } = await supabase.rpc("set_deduction", {
      p_id: id, p_store_id: storeId, p_name: name, p_amount: amount, p_per: per, p_is_active: active,
      p_kind: kind,
      p_basis_confirmed: kind === "sanction" ? basisConfirmed : false,
      p_basis_note: kind === "sanction" ? (basisNote.trim() || null) : null,
      ...(mig0195On() ? { p_day_rule: per === "day" ? dayRule : "always" } : {}), // ★0195: 10 引数（day 以外は always＝RPC の既定と同じ値を明示）
    });
    setMsg(error ? compErrJa(error.message) : id ? "控除を更新しました" : "控除を登録しました");
    if (!error) { resetForm(); await reload(); }
  }
  return (
    <div>
      {(() => { const w = okuriDeductionWarnOf(okuriMode, deductions.filter((d) => d.is_active).map((d) => d.name)); return w ? <div data-okuri-ded-warn="1" style={{ margin: "0 0 8px" }}><Message kind="warn">{w}</Message></div> : null; })()}{/* ★裁定431 ③: 既存の送り代は警告（自動で消さない） */}
      <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
      <table className="nox-table" style={{ marginBottom: 10 }}>
        <thead><tr>{["名称", "種別", "額", "単位", ...(mig0195On() ? ["対象"] : []), "根拠確認日", "状態"].map((h) => <th key={h}>{h}</th>)}</tr></thead>{/* ★0195: 「対象」＝全員／◯名 */}
        <tbody>
          {deductions.map((d) => (
            <tr key={d.id} onClick={() => isManagerUp && edit(d)} style={{ cursor: isManagerUp ? "pointer" : "default" }}>
              <td>{d.name}</td>
              <td style={{ color: d.kind === "sanction" ? "var(--bad)" : undefined }} title={DED_KIND_JA[d.kind] ?? d.kind}>{mig0195On() ? dedKindCastLabelOf(d.kind, DED_KIND_JA[d.kind]) : (DED_KIND_JA[d.kind] ?? d.kind)}</td>{/* ★0195 M-73 ③: 表示だけ 実費／その他（値は触らない） */}
              <td className="num">{mig0195On() ? dedAmountLabelOf(d.per, d.amount) : d.per === "rate" ? `${d.amount}%` : `¥${Number(d.amount).toLocaleString("en-US")}`}</td>{/* ★便 A M-74: 額に ¥ と桁区切り */}
              <td data-ded-unit={d.per}>{mig0195On() ? dedUnitLabelOf(d.per, d.day_rule) : (DED_PER_JA[d.per] ?? d.per)}</td>{/* ★便 A M-74: 単位を日本語 ★0195: 日ごとは既定も */}
              {mig0195On() && <td data-ded-target={d.id}>{dedTargetLabelOf(ruleCasts, d.id, castCount)}</td>}
              <td>{d.basis_confirmed_at ? new Date(new Date(d.basis_confirmed_at).getTime() + 9 * 3600_000).toISOString().slice(0, 10) : "—"}</td>{/* ★12/01 相談役: 基準を確かめた日は JST の暦の日（前は DB の時刻の字＝UTC の頭 10 字） */}
              <td style={{ color: d.is_active ? "var(--ok)" : "var(--sub)" }}>{d.is_active ? "有効" : "無効"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {isManagerUp ? (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <span style={note}>{id ? "編集中" : "新規"}</span>
            <span style={{ display: "inline-grid", gap: 4 }}><input placeholder="例: 送り代" value={name} onChange={(e) => setName(e.target.value)} style={{ ...input, width: 150 }} aria-label="控除の名称" />{requiredNoteOf(name, "名称") && <span data-ded-name-required="1" style={{ fontSize: 14, color: "var(--bad)" }}>{requiredNoteOf(name, "名称")}</span>}</span>{/* ★裁定467（M-126）: 入力不足は RPC の前に止める */}
            {mig0195On() ? (/* ★0195 M-73 ②④: 種別＝実費／その他の 2 択（ボタン群）・既存行の従来の種別は「（従来）」の 1 つを足して値を保つ */
              <label style={{ fontSize: 14 }}><LegalPayCutNotice />種別<br />
                <SegSelect value={kind} onChange={(v) => setKind(v)} ariaLabel="種別" wrap
                  options={[...DED_KIND_CAST_OPTS, ...(kind !== "agreed_cost" && kind !== "other" ? [[kind, `${DED_KIND_JA[kind] ?? kind}（従来）`] as const] : [])]} />
              </label>
            ) : (
            <label style={{ fontSize: 14 }}>種別{" "}
              <SegSelect value={kind} onChange={setKind} options={Object.entries(DED_KIND_JA).map(([k, ja]) => [k, ja] as const)} ariaLabel="控除の種別" wrap />{/* ★M-82: 7 択＝ボタン群（折返し） */}
            </label>
            )}
            <label style={{ fontSize: 14 }}>金額 <MoneyInput value={amount} onChange={(v) => setAmount(Number(v || 0))} style={input} width={110} ariaLabel="金額" /></label>
            {mig0195On() ? (/* ★0195 M-73 ①④: 単位 4（ボタン群）＋各単位に 1 行の説明・日ごとは既定（毎出勤に引く／その日に選ぶ） */
              <div style={{ flexBasis: "100%", display: "grid", gap: 4 }} data-ded-per-0195={per}>
                <label style={{ fontSize: 14 }}>単位<br /><SegSelect value={per} onChange={(v) => setPer(v)} options={DED_PER_OPTS_0195} ariaLabel="単位" wrap /></label>
                <span style={note} data-ded-per-note={per}>{DED_PER_NOTE[per] ?? ""}</span>
                {per === "day" && (
                  <label style={{ fontSize: 14 }} data-ded-day-rule={dayRule}>日ごとの既定<br /><SegSelect value={dayRule} onChange={(v) => setDayRule(v)} options={DAY_RULE_OPTS} ariaLabel="日ごとの既定" />
                    <span style={{ ...note, display: "block" }}>{DAY_RULE_NOTE}</span></label>
                )}
              </div>
            ) : (
            <SegSelect value={per} onChange={(v) => setPer(v)}
              options={[["day", DED_PER_JA.day], ["month", DED_PER_JA.month], ["rate", DED_PER_JA.rate]] as const} />
            )}
            <label style={{ fontSize: 14 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> 有効</label>
            <div className="nox-actions" style={{ flexBasis: "100%", width: "100%" }}>{/* ★便 BTN（裁定242）: 主ボタン（＋補助）は行の中央 */}
              <button style={{ ...btnDark, ...(requiredNoteOf(name, "名称") ? { opacity: 0.5, cursor: "not-allowed" } : {}) }} onClick={save} disabled={!!requiredNoteOf(name, "名称")} data-ded-save="1">{id ? "更新" : "登録"}</button>{/* ★裁定467（M-126）: 名称が空なら押せない */}
              {id && <button style={btnLight} onClick={resetForm}>新規に戻す</button>}
            </div>
          </div>
          {kind === "sanction" && (
            <div style={{ marginTop: 10, padding: "10px 12px", border: "1px solid var(--bad)", borderRadius: 8, fontSize: 14 }}>
              <p style={{ margin: "0 0 6px", color: "var(--bad)", fontWeight: 700 }}>制裁（懲戒減給）の二層ガード</p>
              <p style={{ margin: "0 0 4px" }}>・<strong>雇用</strong>キャスト: 労基法91条の上限（1 回は平均賃金の 1 日分の半額まで・総額=一賃金支払期の賃金総額の1/10）を<strong>給与計算で自動適用</strong>します。</p>
              <p style={{ margin: "0 0 8px" }}>・<strong>委託</strong>キャスト: 確定済み報酬からの控除はフリーランス法上の報酬減額等に該当する場合があります。契約上の根拠の確認が必須です（数値上限の自動適用はありません）。</p>
              <label style={{ display: "block", margin: "0 0 6px" }}>
                <input type="checkbox" checked={basisConfirmed} onChange={(e) => setBasisConfirmed(e.target.checked)} />{" "}
                就業規則（雇用）／契約（委託）上の根拠を確認した
              </label>
              <textarea value={basisNote} onChange={(e) => setBasisNote(e.target.value)} maxLength={400} rows={2}
                placeholder="確認内容（何を根拠としたか・必須・400字以内）" style={{ ...input, width: "100%", boxSizing: "border-box" }} />
            </div>
          )}
        </>
      ) : <p style={note}>控除はマネージャー以上のみ可能です。</p>}
    </div>
  );
}

// ── 遅刻・当欠の検知（閾値・owner のみ・D3a・全12引数明示送信＝原則7）。★0154 D3: 罰金額の欄は隠す（値は現値を送る） ──
/** ★便 P174 T-3（裁定394）: 減額 4 軸の欄＝[軸, ラベル, 定額キー, 不足ごとキー, 単位] */
export const PENALTY_AXES = [
  ["days", "出勤日数", "norm_days_flat", "norm_days_per", "日"],
  ["dohan", "同伴", "norm_dohan_flat", "norm_dohan_per", "回"], // ★便 NR-1 ⑥: 同伴は「不足 1 回ごと」（「本」は誤り）
  ["shimei", "指名", "norm_shimei_flat", "norm_shimei_per", "回"],
  ["sales", "売上", "norm_sales_flat", "norm_sales_per", "単位"],
] as const;
/** ★便 P174 T-3（0174 ★3）: set_penalty_config 17 引数（常に全部明示） */
export function penaltyArgsOf(storeId: string, p: Penalty): Record<string, unknown> {
  return {
    p_store_id: storeId,
    p_fine_absent: p.fine_absent, p_fine_late: p.fine_late,
    p_hours_per_shift: p.hours_per_shift, p_norm_on: p.norm_on,
    p_norm_days_flat: p.norm_days_flat, p_norm_days_per: p.norm_days_per,
    p_norm_dohan_flat: p.norm_dohan_flat, p_norm_dohan_per: p.norm_dohan_per,
    p_late_grace_min: p.late_grace_min, p_early_grace_min: p.early_grace_min, p_over_grace_min: p.over_grace_min,
    p_norm_shimei_flat: p.norm_shimei_flat ?? 0, p_norm_shimei_per: p.norm_shimei_per ?? 0,
    p_norm_sales_flat: p.norm_sales_flat ?? 0, p_norm_sales_per: p.norm_sales_per ?? 0, p_norm_sales_unit: p.norm_sales_unit ?? 10000,
  };
}
export function PenaltyTab({ penalty, setPenalty, exists, isOwner, storeId, setMsg, reload, settings = null, part }: { penalty: Penalty; setPenalty: (p: Penalty) => void; exists: boolean; isOwner: boolean; storeId: string; setMsg: (m: string) => void; reload: () => Promise<void>; settings?: StoreSettings | null; /** ★便 X13-I I-5: detect＝遅刻・当欠の検知だけ／norm＝ノルマ未達の減額だけ（保存先と値は同じ set_penalty_config・全引数を送る）・未指定＝両方 */ part?: "detect" | "norm" }) {
  const showDetect = part !== "norm", showNorm = part !== "detect";
  const axesOn = normAxesOf(settings); // ★便 P174 T-3（裁定394）: 採用 OFF の軸は欄ごと出さない（店設定 norm_axes）
  // ★便 X13-G W-19 ②: 金額が両方 0 のとき、選んだ方式を画面で覚える（値から方式を導くと 0 円のまま切り替えても「定額」に戻っていた）
  const [modeSel, setModeSel] = useState<Record<string, NormPenaltyMode>>({});
  const supabase = createClient();
  // ★表示のみ日本語化（k＝state キー／RPC 引数名は英語のまま save() で明示送信）。
  // ★裁定104: 円系（円/回・円）＝7桁・時間(h)/分＝4桁。スピナー非表示・右寄せ・ホイール無効。
  const num = (k: keyof Penalty, labelJa: string = PENALTY_LABEL_JA[k], unit: string | undefined = PENALTY_UNIT_JA[k]) => (
    unit?.startsWith("円") /* ★M-155 ①: 円の欄は MoneyInput（¥）・ラベルの（円）は付けない（「／回」だけ残す） */
      ? <span style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>{labelJa}{unit.replace("円/", "").replace("円", "") ? `（1 ${unit.replace("円/", "").replace("円", "")}）` : ""} <MoneyInput value={penalty[k] as number} width={130} ariaLabel={labelJa} onChange={(d) => setPenalty({ ...penalty, [k]: Number(d || 0) })} /></span>
      : <label style={{ fontSize: 14 }}>{labelJa}{unit ? `（${unit}）` : ""} <input type="number" min={0} value={penalty[k] as number}
      className="nox-numfield num" inputMode="numeric" onWheel={numWheelBlur}
      onChange={(e) => setPenalty({ ...penalty, [k]: Number(e.target.value) })}
      style={numFieldStyle(4)} /></label>
  );
  async function save() {
    // ★便 P174 T-3（0174 ★3）: 全 17 引数を明示送信（新 5 引数は RPC に既定値がある＝省略すると保存のたびに既定へ戻る＝原則7）
    const { error } = await supabase.rpc("set_penalty_config", penaltyArgsOf(storeId, penalty));
    setMsg(error ? compErrJa(error.message) : part === "norm" ? "ノルマ未達の減額を保存しました" : "遅刻・当欠の検知（閾値）を保存しました");
    if (!error) await reload();
  }
  return (
    <div>
      <p style={note}>{exists ? "現在の設定（店1行）" : "未設定（既定値・保存で作成）"}</p>
      {isOwner ? (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          {/* ★便 P174 GV-51: 遅刻・当欠の検知の 3 欄（遅刻猶予／早退猶予／残留猶予）はパネル先頭の独立した 1 行（減額の軸の右に入り込まない） */}
          {showDetect && <div data-grace-row="1" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", width: "100%" }}>
            {num("late_grace_min")}{num("early_grace_min")}{num("over_grace_min")}
          </div>}
          {showDetect && num("hours_per_shift")}{/* ★0154 D3: fine_absent／fine_late は計算に使わない＝欄を隠す（save は現値を送る） */}
          {showNorm && <label style={{ fontSize: 14 }}><input type="checkbox" checked={penalty.norm_on} onChange={(e) => setPenalty({ ...penalty, norm_on: e.target.checked })} /> {PENALTY_LABEL_JA.norm_on}</label>}
          {/* ★裁定373（GV-B W-3）: 軸（出勤日数／同伴）ごとに「定額／不足 1 件ごと」のセグメントで 1 方式・入力は 1 つ・未選択側は 0（RPC が null を拒むため＝0172 で null 許容を同乗・仮決め）。両方入っている既存店は「不足ごと」扱い */}
          {showNorm && PENALTY_AXES.filter(([ax]) => axesOn[ax]).map(([ax, label, fk, pk, unit]) => {
            const flat = penalty[fk] as number, per = penalty[pk] as number;
            const mode: NormPenaltyMode = flat === 0 && per === 0 ? (modeSel[ax] ?? "flat") : normPenaltyModeOf(flat, per);
            const both = flat > 0 && per > 0;
            return (
              <div key={ax} className="nox-fieldstack" data-penalty-axis={ax} data-penalty-mode={mode} style={{ marginBottom: 0 }}>
                <span className="l">{label}ノルマ 未達の減額</span>
                <div className="f">
                  <SegmentTabs value={mode} ariaLabel={`${label}ノルマ 未達の減額の方式`}
                    onChange={(m) => { setModeSel((x) => ({ ...x, [ax]: m })); setPenalty(m === "per" ? { ...penalty, [fk]: 0, [pk]: per > 0 ? per : Math.max(flat, 0) } : { ...penalty, [pk]: 0, [fk]: flat > 0 ? flat : Math.max(per, 0) }); }}
                    options={[["flat", "定額"], ["per", `不足 1 ${unit}ごと`]] as const} />
                  <span style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>{/* ★M-155 ①: 金額は MoneyInput（¥・3 桁区切り）・後ろに「円」を付けない */}
                    <MoneyInput value={mode === "per" ? per : flat} width={130}
                      ariaLabel={`${label}ノルマ 未達の減額（${mode === "per" ? `不足 1 ${unit}ごと` : "定額"}）`}
                      onChange={(d) => { const v = Number(d || 0); setPenalty(mode === "per" ? { ...penalty, [pk]: v, [fk]: 0 } : { ...penalty, [fk]: v, [pk]: 0 }); }} />
                    {mode === "per" ? `／${ax === "sales" ? `¥${(penalty.norm_sales_unit || 10000).toLocaleString()}` : unit}` : ""}
                  </span>
                  {ax === "sales" && mode === "per" && (
                    <span style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>単位
                      <MoneyInput value={penalty.norm_sales_unit} width={130} ariaLabel="売上ノルマ 不足の単位（円）"
                        onChange={(d) => setPenalty({ ...penalty, norm_sales_unit: Math.max(1, Number(d) || 1) })} />ごと
                    </span>
                  )}
                </div>
                {both && <div className="n" data-penalty-both="1">定額 {flat.toLocaleString()} 円と不足ごと {per.toLocaleString()} 円の両方が入っています＝「不足ごと」扱い（保存で定額は 0 になります）</div>}
              </div>
            );
          })}
          <div className="nox-actions" style={{ flexBasis: "100%", width: "100%" }}>{/* ★便 BTN（裁定242）: 主ボタン（＋補助）は行の中央 */}
            <button style={btnDark} onClick={save}>保存</button>
          </div>
        </div>
      ) : (
        <div style={{ fontSize: 14, color: "var(--ink)" }}>
          <p style={note}>遅刻・当欠の検知（閾値）の編集は管理者のみ可能です（閲覧のみ）。</p>
          遅刻猶予 {penalty.late_grace_min}分 / 早退 {penalty.early_grace_min}分 / 残留 {penalty.over_grace_min}分
        </div>
      )}
    </div>
  );
}

// ── 自由バック（manager 以上・cond {metric,min} 任意）──
/** ★2026-11-20 夕（相談役 ⑧A）: 自由設計のバックの一覧の並び＝条件の無い行が先・条件の額の小さい順（同じなら名前） */
export function backDefsSortedOf<T extends Pick<BackDef, "name" | "cond_json">>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => (a.cond_json ? 1 : 0) - (b.cond_json ? 1 : 0) || (a.cond_json?.min ?? 0) - (b.cond_json?.min ?? 0) || a.name.localeCompare(b.name, "ja"));
}
/** 条件の文＝桁の区切りつき（売上 ≥ 1,000,000） */
export const backCondLabelOf = (c: BackDef["cond_json"]): string => (c ? `${metricJa(c.metric)} ≥ ${Number(c.min).toLocaleString("ja-JP")}` : "—");
/** 値の文＝売上×% は %・ほかは桁の区切り */
export const backValueLabelOf = (b: Pick<BackDef, "basis" | "value">): string => (b.basis === "sales" ? `${b.value}%` : Number(b.value).toLocaleString("ja-JP"));
/** 窓の見出し＝そのバックの名前を全部（追加は「バックを追加」） */
export const backEditTitleOf = (name: string | null): string => (name === null ? "バックを追加" : `${name}を編集`);

export function BackTab({ backs, isManagerUp, storeId, setMsg, reload }: { backs: BackDef[]; isManagerUp: boolean; storeId: string; setMsg: (m: string) => void; reload: () => Promise<void> }) {
  const supabase = createClient();
  // ★2026-11-20 夕（相談役 ⑧A）: 一覧の下の欄を切り替える形をやめ、行ごとの「編集」と「＋ バックを追加」から中央の窓で編集する（保存の先＝set_custom_back_def・引数は今のまま）
  const [open, setOpen] = useState<null | { id: string | null; title: string }>(null);
  const [name, setName] = useState("");
  const [basis, setBasis] = useState("flat");
  const [value, setValue] = useState(0);
  const [condOn, setCondOn] = useState(false);
  const [condMetric, setCondMetric] = useState("sales");
  const [condMin, setCondMin] = useState(0);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  function edit(b: BackDef) {
    setName(b.name); setBasis(b.basis); setValue(b.value); setActive(b.is_active); setErr(null);
    if (b.cond_json) { setCondOn(true); setCondMetric(b.cond_json.metric); setCondMin(b.cond_json.min); }
    else { setCondOn(false); setCondMetric("sales"); setCondMin(0); }
    setOpen({ id: b.id, title: backEditTitleOf(b.name) });
  }
  function add() {
    setName(""); setBasis("flat"); setValue(0); setCondOn(false); setCondMetric("sales"); setCondMin(0); setActive(true); setErr(null);
    setOpen({ id: null, title: backEditTitleOf(null) });
  }
  async function save() {
    if (!open) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.rpc("set_custom_back_def", {
      p_id: open.id, p_store_id: storeId, p_name: name, p_basis: basis, p_value: value,
      p_cond: condOn ? { metric: condMetric, min: condMin } : null,
      p_is_active: active,
    });
    setBusy(false);
    if (error) { setErr(compErrJa(error.message)); return; }   // 失敗は窓の中に出す（窓は閉じない）
    setMsg(open.id ? "自由バックを更新しました" : "自由バックを登録しました");
    setOpen(null); await reload();
  }
  const rows = backDefsSortedOf(backs);
  return (
    <div>
      {isManagerUp && <div className="nox-actions" style={{ marginBottom: 8 }}><button type="button" style={btnDark} onClick={add} data-back-add="1">＋ バックを追加</button></div>}
      <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
      <table className="nox-table" style={{ marginBottom: 10 }}>
        <thead><tr>{["名称", "基準", "値", "条件", "状態", ...(isManagerUp ? ["操作"] : [])].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id} data-back-row={b.id}>
              <td style={{ overflowWrap: "anywhere" }}>{b.name}</td>
              <td>{metricJa(b.basis)}</td>
              <td className="num">{backValueLabelOf(b)}</td>
              <td className="num" style={{ whiteSpace: "nowrap" }}>{backCondLabelOf(b.cond_json)}</td>
              <td style={{ color: b.is_active ? "var(--ok)" : "var(--sub)" }}>{b.is_active ? "有効" : "無効"}</td>
              {isManagerUp && <td><button type="button" style={btnLight} onClick={() => edit(b)} data-back-edit={b.id} aria-label={backEditTitleOf(b.name)}>編集</button></td>}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {!isManagerUp && <p style={note}>自由バックはマネージャー以上のみ可能です。</p>}
      {open && isManagerUp && (
        <Modal onClose={() => { if (!busy) setOpen(null); }} maxWidth={560} variant="dialog">
          <div className="nox-modalhead"><h3 style={{ margin: 0, fontSize: 16, overflowWrap: "anywhere" }} data-back-modal-title="1">{open.title}</h3></div>
          <div className="nox-modalbody" style={{ display: "grid", gap: 10 }} data-back-modal="1">
            <label style={{ fontSize: 14, display: "grid", gap: 4 }}>名称<input placeholder="名称" value={name} onChange={(e) => setName(e.target.value)} style={{ ...input, width: "100%" }} /></label>
            {/* ★裁定106 B2: 計算方法3種（本数×円／固定額／売上×%）＝v3 準拠の見せ方。保存語彙 basis/value は不変
                （本数×円＝既存の数量 basis 群・固定額＝flat・売上×%＝sales）。 */}
            <label style={{ fontSize: 14 }}>計算方法{" "}
              <SegSelect value={basis === "flat" ? "flat" : basis === "sales" ? "sales" : "count"}
                onChange={(m) => { if (m === "flat") setBasis("flat"); else if (m === "sales") setBasis("sales"); else if (basis === "flat" || basis === "sales") setBasis("hon"); }}
                options={[["count", "本数×円"], ["flat", "固定額"], ["sales", "売上×%"]] as const} ariaLabel="計算の型" />{/* ★M-82: 3 択＝ボタン群 */}
            </label>
            {basis !== "flat" && basis !== "sales" && (
              <label style={{ fontSize: 14 }}>基準{" "}
                <SegSelect value={basis} onChange={setBasis} options={METRICS.filter((m) => m !== "sales").map((m) => [m, metricJa(m)] as const)} ariaLabel="基準" wrap />{/* ★M-82: 7 択＝ボタン群（折返し） */}
              </label>
            )}
            {basis === "sales" ? <label style={{ fontSize: 14 }}>値(%) <input type="number" min={0} value={value} onChange={(e) => setValue(Number(e.target.value))} className="nox-numfield num" inputMode="numeric" onWheel={numWheelBlur} style={numFieldStyle(4)} /></label>
              : <span style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>金額 <MoneyInput value={value} width={130} ariaLabel="金額" onChange={(d) => setValue(Number(d || 0))} /></span>}{/* ★M-155 ①: 円の欄は MoneyInput */}
            <label style={{ fontSize: 14 }}><input type="checkbox" checked={condOn} onChange={(e) => setCondOn(e.target.checked)} /> 達成条件</label>
            {condOn && (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select value={condMetric} onChange={(e) => setCondMetric(e.target.value)} style={input} aria-label="条件の指標">
                  {METRICS.map((m) => <option key={m} value={m}>{metricJa(m)}</option>)}
                </select>
                <span style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>≥ <GroupedNumberInput value={condMin} onChange={(n) => setCondMin(Number(n || 0))} ariaLabel="条件の額" style={{ ...input, width: 150 }} /></span>{/* ★相談役 ⑧A: 条件の額は桁の区切り */}
              </div>
            )}
            <label style={{ fontSize: 14 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> 有効</label>
            {err && <Message kind="error">{err}</Message>}
          </div>
          <div className="nox-modalfoot nox-actions">
            <button type="button" style={btnDark} disabled={busy} onClick={() => void save()} data-back-save="1">{busy ? "保存中…" : "保存"}</button>
            <button type="button" style={btnLight} disabled={busy} onClick={() => setOpen(null)} data-back-cancel="1">やめる</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
