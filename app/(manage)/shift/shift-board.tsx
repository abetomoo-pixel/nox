"use client";

// B-5 スライスB（mig0033）: 定休日=UI 一次ブロック＋RPC 二層目 'closed day'（段26 実測）／
//   営業時間外=黄警告のみで登録可（非対称・段26-2/26-5）／未設定 dow=判定なし（後方互換）。
//   ★シフトの営業日判定は shiftHoursStatus（date 直＝cutoff 変換なし・mig0008 決定3）。
//   予約用 businessHoursStatus（cutoff 変換）をシフトに使うと深夜帯で1日ズレるため使用禁止。
//   希望の採否は「採用のみ定休日ブロック・見送りは定休日でも可」の非対称を UI に出す（裁定B-3）。
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（Agoora 12/16 の (c)）: 時間帯が未設定の 1 行の［？］
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import { REGISTER_DAY_GRANT_LABEL, REGISTER_DAY_GRANT_NOTE, storeDecidesPunchOf } from "@/lib/nox/shift/punch-mode"; // ★便 E（0197 用）
import { shiftTimeChangeNoteOf } from "@/lib/nox/shift/time-change-note"; // ★#189（R05）: 時刻変更の注記を店の設定で出し分け
import { payTimeBasisOf } from "@/lib/nox/payroll/time-basis"; // ★#189: 確定シフトどおりの店か（シフトの月の 1 日で判定）
import { mig0196On, mig0197On, mig0198On, mig0201On, mig0201dOn, mig0201uOn, mig0208On } from "@/lib/nox/rules-0175/flag";
import { mig0214On } from "@/lib/nox/rules-0175/flag"; // ★起票170（便 M の M2-8）: 今日タブの「休憩中」
import { ON_BREAK_BADGE, onBreakCastIdsOf } from "@/lib/nox/punch/break-view"; // ★起票170
import { punchMarksOf, type PunchMarkRow } from "@/lib/nox/punch/marks"; // ★0201（裁定474）: 勤怠の印
import DayDedAfterPunch from "@/components/nox/day-ded-after-punch"; // ★0198（裁定461 ①・M-120）: 代行の出勤の直後の「今日の控除」 // ★便 E（0196 用）: staff の代行 ★0197: 今日だけ許可
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import DowChips, { DowMark } from "@/components/ui/dow-chips"; // ★M-144 ④: 必要人数の曜日も定休日は赤＋「定休」・選べない
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import { dayStateLabelOf } from "@/lib/nox/mine/day-state"; // ★便 GV-C C-14（GV-60）: 日の状態の語と色（/mine と同じ）
import { SHIFT_REQUEST_MODE_LABEL } from "@/lib/nox/store/mine-settings"; // ★裁定337（0167）: 配置ビューの印
import { PROXY_CONFIRM_LABEL, WISH_STATE_LABEL, wishStateTextOf } from "@/lib/nox/shift/wish-state"; // ★裁定345: 4 段の語・「代行確定」
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLiveReload } from "@/lib/nox/ui/use-live-reload"; // ★便 GV-C C-12: focus／visibility／60 秒で再読込
import { ResponsiveTable } from "@/components/ui/responsive-kit"; // ★裁定382（GV-B W-1）
import CastPicker from "@/components/nox/cast-picker";
import ShiftAddForm from "./shift-add-form";
// ★裁定245-3: 一括確定の 62 件分割（純関数 chunkOf・shift_confirm_bulk の上限 0126）
import { chunkOf } from "@/lib/nox/shift/gap";
import PlanBoard from "./plan-board"; // ★まとめて入れて外す（相談役 12/17 18:11 の 3）: ○×の反映の段（mark-board）の置き換え＝「シフト配置」の帯の中の 1 週の表
import PageHead from "@/components/ui/page-head";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf, bizDateRange, addDays } from "@/lib/nox/biz-date";
import { fmtWin, fmtBand30, hm2min, min2hm, spanMinutes } from "@/lib/nox/shift-time";
import { lateForPayOf, lateMinutesOf } from "@/lib/nox/shift/late"; // ★裁定268: 遅刻分数（KPI 未着判定と行表示の単一式）
import { searchOfTab, shiftViewsOf, tabFromSearch, tabOfView, viewOfTab, type ShiftTab } from "@/lib/nox/shift/tabs"; // ★シフトの便 3: 1 列の 4 タブ（店が決める店は 3 タブ） // ★裁定406（便 SH-UI-b）: 上段 3 タブ＋手順 4 段・URL（?tab=make&step=3&period=） // ★裁定274（R15）: 3 タブの写像
import { matchPunches, LATE_GRACE_MIN_DEFAULT } from "@/lib/nox/punch-match"; // ★裁定257 R20-a: 遅刻判定は給与側と同じ純関数
import { buildMatchInput, type PunchRow } from "@/lib/nox/punch-io";
// ★便 AT2（2026-09-24）: 今日タブの出退勤表示＝純関数（退勤ボタンの出し分け・時刻文字列・最初の in／最後の out）
import { firstInLastOut, okuriButtonOf, okuriRoleOk, outButtonOf, outDialogNeeded, punchTimeLabel, punchInAfterAtt, attRowModeOf, arrivedChipOf, todayRowViewOf } from "@/lib/nox/shift/today-row";
import { dohanSeatsOf, dohanMarkTextOf, lateExemptByDohanOf } from "@/lib/nox/shift/dohan-mark"; // ★便 PR-1 R-4（裁定417）: 同伴の正本＝伝票（今日タブの同伴ボタンは撤去） // ★裁定357（GV-5・便 N1014 A-6）: 送りは退勤後も営業日内は可・退勤ダイアログ 2 択
import { opsProfileOf } from "@/lib/nox/store/ops-profile"; // ★0164（便 W5-2b）: punch_methods.proxy
import { PunchCorrectionForm } from "@/components/nox/punch-correction-modal"; // ★0154 D1: 出退勤の修正（owner／manager＝申請＝確定）・★裁定310: 「調整」モーダルのタブ①に埋め込む（本体のみ）
import PunchDecideModal from "@/components/nox/punch-decide-modal"; // ★裁定297-1: cast の申請（pending）の承認／却下（理由必須）
import SettlementModal from "@/components/nox/settlement-modal"; // ★0154 D4: 精算調整（委託・裁定293 追補1）
import { detectTargetOf, type SettlementTarget } from "@/lib/nox/payroll/settlement";
import { KIND_LABEL, correctionSummaryOf, disputedOf, pendingOf, requestedLabelOf, termOf, type CorrectionRow, type PunchKind } from "@/lib/nox/shift/punch-correction";
import { mdDowOf } from "@/lib/nox/shift/staff-place";
// ★便 AU3（2026-09-24・週末バックログ 3）: 月セルの名前合成（純関数）
// ★裁定589（12/7 夜・R2a）: 期間と公開の段を外した＝期間の段（period-stage）・締切の延長（deadline-extend・裁定574 を 590 Q8 で読み替え）・束 H（publish-remind）・期間の地色（period-cell の段）の import は無い
import ShiftFlow from "@/components/nox/shift-flow"; // ★M-149: シフトの手順図（★裁定589: 希望の受付 → 確認 → 確定 の 3 段）
// ★便 C の q（12/19 17:45）: Fold（シフトの流れの帯）は外した
import { shiftFlowStageOf, FLOW_LABEL } from "@/lib/nox/shift/flow"; // ★M-149
import { unprocessedWishIdsOf, wishRowsOf } from "@/lib/nox/shift/period-cell"; // ★便 SH-UI-b2 B2-3: 提出一覧の行（★裁定589: 範囲は表示の月）
import { CalCell, CalLegend, PlanMonthCell, PlanMonthLegend } from "@/components/nox/shift-cal-cell"; // ★シフトの便 3: シフト作成の月カレンダーの新しいセル // ★裁定589: 390 の進行の色帯の 1 行（CalLegendLine）は外した
import ShiftSpecialDay from "@/components/nox/shift-special-day"; // ★2026-11-22（相談役 14:10 の 3）: 臨時営業・臨時休業を日のモーダルで
import { bhRowsForDayOf, closedEffOf, type ShiftSpecialDay as ShiftSpecialDayRow } from "@/lib/nox/shift/special-day";
import { mondayCalCellsOf, queueHeadTextOf, queueTotalTextOf, shortDaysAheadOf, SHORT_DAYS_AHEAD, SHORT_DAYS_MONTH_LABEL } from "@/lib/nox/shift/cal-cell"; // ★便 SH-UI-c2 C2-17／C2-19: 日セルの地色（充足）・承認待ちの見出し ★裁定590 Q9: これから 14 日の不足日
import { attendNormOf, needsUniformOf, rosterDaysOf, rosterStepOf, rosterSumOf } from "@/lib/nox/shift/board-cell"; // ★便 4
import { planDayLabelOf, planTimeOf } from "@/lib/nox/shift/plan"; // ★便 4: 夜中を過ぎる時刻は「25:00」の形
import { planDayHeadOf, planTimeLinesOf, planWeekRangeShortDowTextOf } from "@/lib/nox/shift/plan-v6";
import { ymLabelOf, ymShift } from "@/lib/nox/ui/month-nav";
import AttendNormText from "@/components/nox/attend-norm-text";
import { loadNormDays } from "./plan-data";
// ★0125（裁定112-A）: 自動配置 UI は撤去（autoAssign import ごと）。RPC/器（shift_auto_apply 等）は残置。
import { shiftHoursStatus, hoursOutsideTextOf, shiftWindowRowsOf, type BusinessHourRow } from "@/lib/nox/business-hours"; // ★0293: シフトの時間
import { mig0293On } from "@/lib/nox/rules-0175/flag"; // ★0293（裁定579）
import * as t from "@/lib/nox/ui/theme";
import Toast, { Message } from "@/components/ui/toast";
import MonthNav, { useYmQuery } from "@/components/nox/month-nav"; // ★裁定306-1／306-6: 年月見出し＋前月／翌月／今月（確定タブの部品を切り出して共用）・?ym 同期
import Modal from "@/components/ui/modal";
import { lineFailedNoteOf, notifyCast, notifyConfirmed } from "@/lib/nox/people/notify"; // ★裁定589-c・590 Q7（12/7 夜・R2a）: 確定は 1 回の操作で人ごとに 1 通（notifyConfirmed）
import { reservationBookedChipOf, reservationTodayLineOf, type PendingReservation } from "@/lib/nox/home/pending"; // ★M-117
import { pendingReservationsOf } from "@/lib/nox/home/pending-reservations"; // ★M-117: ホームと同じ取得
import ReservationDecide from "@/components/nox/reservation-decide"; // ★M-117: ホームと同じ承認部品 // ★便 ON-3（0176 ★5 (d)・裁定413）: 確定シフトの追加／外し・送り返し・催促の通知（cast_notifications＋LINE）
import { notifRefOf, shiftChangedBody, shiftProposedBody, shiftRemovedBody } from "@/lib/nox/people/notify-text"; // ★便 ON-3 ★裁定589: 公開の一括の知らせ・催促の字は外した
// ★裁定590 Q9（12/7 夜・R2a）: 期間だけの必要人数（shift_period_needs の入力と読み）は外した＝必要人数は店の曜日・時間帯（staffing_needs）と特別営業日だけ
import { declineTextOf } from "@/lib/nox/shift/decline"; // ★便 ON-3（0176 ★5 (c)・裁定406）: 辞退の印
import { bandHmLabelOf, bandMinLabelOf, bandOptionsOf } from "@/lib/nox/shift/half-hour"; // ★便 M2 M-16: 必要人数の時間帯＝30 分刻みの選択肢
import type { Avail } from "@/lib/nox/rules-0175/availability"; // ★便 A M-65: 基本の働き方（不可・相談）
import { HM_FORMAT_ERR, hmRangeErrorOf, normalizeHHMM } from "@/lib/nox/time/hhmm";
import OkuriOutDialog from "@/components/nox/okuri-out-dialog";
import PenaltyDialog, { type PenaltyTarget } from "@/components/nox/penalty-dialog";
import { ACK_BUTTON, ackLineOf, castReportOf, castReportLineOf, contactHistoryHeadOf, contactHistoryLineOf, keepReportArgsOf, reportAckStateOf, reportChipTextOf, type ContactLike } from "@/lib/nox/shift/cast-report"; // ★便 ON-3（0176 ★3 I-4）: 確認済み・履歴 // ★便 X13-H H-17: 本人の遅刻・当欠の連絡 // ★便 X13-H H-16（裁定410）: 遅刻・当欠の罰金（委託のみ） // ★裁定317（便 X-9-3）: 退勤の「送り」金額ダイアログ
import { okuriDefaultForCastOf, type OkuriDefault } from "@/lib/nox/shift/okuri-default"; // ★0236（#64）: 区分の額を先に
import { okuriTiersInEffectOf, type OkuriFlatTier } from "@/lib/nox/shift/okuri-mode"; // ★0236（#64）: 送りの距離区分
import { okuriTiersOn } from "@/lib/nox/rules-0175/flag"; // ★0236（#64）: casts.okuri_tier は 0180 後だけ読む
import { okuriAsks, okuriModeOf, okuriOutTextOf, okuriRecordedTextOf, type OkuriMode } from "@/lib/nox/shift/okuri-mode"; // ★裁定414（S-4）: 送りの 4 方式
import StaffShiftBoard from "./staff-shift-board"; // ★C層② 面 b/c（スタッフ）
import CastAvatar from "@/components/ui/cast-avatar";
import DayAddPanel from "./day-add-panel";
import DayNeedPanel from "./day-need-panel"; // ★シフトの便 3 の 5 の c: 日ごとの必要人数（0351 の set_staffing_need_day）
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
import { forecastDay, type ForecastComp, type DayForecast } from "@/lib/nox/labor-forecast";
import type { CompPlan } from "@/lib/nox/pay";
import IncentivePanel from "./incentive-panel";
import { BILLING_LOCKED_MSG, isBillingLocked } from "@/lib/billing/messages";

import { payLockOf, payLockStateOf, payLockWindowsOf, payLockedOn, type PayLockWindow, type PayRunWindowRow } from "@/lib/nox/payroll/pay-lock"; // ★0321（案 2・Agoora 12/15）: 確定した月の日の窓で追加・削除を出さない
import { WISH_DUP_JA, WISH_MARKED_JA } from "@/lib/nox/shift/plan-v6"; // ★便 B の画面の便（12/21 夕の a）
import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
import { resolveWishMode } from "@/lib/nox/mine/wish-mode"; // ★下書き 12/10（食い違い 200・決め (A)）: 提出一覧の「未提出」は希望の方式で分ける
import { attendedDayOf } from "@/lib/nox/payroll/attend-days"; // ★門 17（夜便 3 決め 5・214）
import { daysInMonthOf, monthLastDayOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import { needRowsForDayOf, type NeedOverrideRow } from "@/lib/nox/shift/need-day"; // ★シフトの便 1
import { fitWordOf } from "@/lib/nox/shift/fit-word"; // ★シフトの便 3: 人数の足り具合の言葉
type Cast = { id: string; name: string; photo_updated_at: string | null; employment?: string | null; shift_request_mode?: "shift" | "off_only" | null }; // ★0154 D1: employment（用語の出し分け）・★裁定337（0167）: 個別の方式（null＝店の既定）
type Wish = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; kind?: string; created_at?: string }; // ★裁定406: 提出一覧＝種別（出勤／休み）と提出日
// ★SD V2-2（mig0101）: status 3値（planned→proposed→confirmed）＋wish_id（原型対比）＋source/period_id（自動配置）
type Shift = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; created_by: string; wish_id: string | null; source: string; period_id: string | null; declined_at?: string | null; decline_reason?: string | null }; // ★便 ON-3: 辞退（0176）
// ★裁定589（12/7 夜・R2a）: 期間の型（Period）は外した＝画面は期間を読まない
// ★0125（裁定112-A）: Rules 型は配置ルールカード撤去に伴い削除（shift_rules 器は残置）。
// ★SC-8 ⑥: date を持つ（面4 が7日ぶんを読むため）。今日タブ本体は date === bizToday で絞って使う。
type Att = { id?: string; cast_id: string; date: string; status: string; eta: string | null; reason?: string | null; source?: string | null; updated_at?: string | null; ack_at?: string | null }; // ★便 ON-3（I-4）: id・ack_at // ★便 X13-H H-17: 連絡の理由・送り元・時刻
// E8-4（mig0095）: staffing_needs は時間帯バンド化＝(store_id, dow, from_min) UNIQUE。
//   from_min/to_min は 0..1440（分）・0/1440=終日（既存行は mig0095 backfill で終日バンド化済み）。
type Need = { id: string; dow: number; required: number; from_min: number; to_min: number };

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
// ★シフトの便 3（相談役 12/21 夜）: 「配置を組む」（月カレンダー・［確定（N件）］・数 4 つ）・「これから 14 日の不足日」・確定シフトのタブの［確定（N件）］は画面に出さない。
//   Agoora の決めが出るまで消さない（相談役 12/21 夜）＝コードはこの旗の後ろに置く
const SHOW_PLACE_BUILD = false;
// ★シフトの便 3（相談役 12/21 夜の 5 の b）: 本人の確認待ち（proposed）の口は画面から外す（コードは消さない・DB と RPC と cron は前のまま・本人の頁の［確認する］［辞退］は残す）
const SHOW_PROPOSE = false;
// ★下書き 12/10（分け方の決まり_1210・食い違い 197）: 決めの字は 1 本の定数のまま、描く所だけで「。」「、」と名指しの切れ目の後に分ける（狭い幅で言葉の途中で折れない）
function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] }) {
  const parts: string[] = []; let cur = "";
  for (const ch of text) { cur += ch; if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; } }
  if (cur) parts.push(cur);
  return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;
}

// ── UI刷新v2 段S-1 ヘルパー（表示専用・DB 非改変）────────────────────────────
const pad2 = (n: number) => String(n).padStart(2, "0");
const ymdOf = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
/** 'YYYY-MM-DD' → その暦日の曜日（0=日）。ローカル TZ 依存を避け UTC で解く。 */
const dowOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
/** 充足判定（ガイド §1-4 の3色のみ）: required 0=未設定 / >=必要=充足 / 1人不足=やや不足 / 2人以上不足=不足 */
type Fill = "none" | "ok" | "warn" | "ng";
const fillOf = (assigned: number, required: number): Fill =>
  required <= 0 ? "none" : assigned >= required ? "ok" : required - assigned === 1 ? "warn" : "ng";
const FILL_LABEL: Record<Fill, string> = { none: "未設定", ok: "OK", warn: "不足", ng: "不足" }; /* ★便 3 の残り（相談役 12/21 夜）: やや不足→不足 */ // ★シフトの便 3（Agoora の決め＝BANZEN にそろえる）: 「充足」→「OK」
/** ★シフトの便 3: 時間帯の札と日の窓の札の字＝fit-word.ts（未定・不足 あと N・OK・多い +N）。必要を決めていない帯は「未設定」 */
const fitTextOf = (assigned: number, required: number): string => (required <= 0 ? "未設定" : fitWordOf(assigned, required).text);
// E8-4 #2: 日の状態＝バンドの最悪値（ng > warn > ok > none）。日単位の必要人数はピーク（max required）。
const worstFill = (fills: Fill[]): Fill =>
  fills.includes("ng") ? "ng" : fills.includes("warn") ? "warn" : fills.includes("ok") ? "ok" : "none";
const FILL_COLOR: Record<Fill, string> = { ok: "var(--ok)", warn: "var(--gold2)", ng: "var(--bad)", none: "var(--line2)" };
// ★SD V2-2: status 3値の表示語彙（planned=予定・proposed=確認待ち・confirmed=確定）。
//   4段フロー（設計書 §5）: 希望=shift_wishes(pending) → 管理者確認=planned → キャスト確認=proposed → 確定=confirmed。
// ★裁定345（便 N1013b）: 語は lib/nox/shift/wish-state.ts の 4 段（planned／proposed＝採用・確認待ち・confirmed＝採用・確定）＝/mine と同じ純関数
const SHIFT_ST_LABEL: Record<string, string> = { planned: WISH_STATE_LABEL.accepted_wait, proposed: WISH_STATE_LABEL.accepted_wait, confirmed: WISH_STATE_LABEL.accepted_fixed };
// ★M-149: 状態の札の title＝手順図の段（★裁定589: 確認／確定の 2 つ＝「本人へ公開」の段は無い）
const shiftFlowTitleOf = (status: string): string => `手順：${FLOW_LABEL[shiftFlowStageOf(status)]}`;
const shiftStColor = (st: string) =>
  st === "confirmed" ? "var(--ok)" : st === "proposed" ? "var(--gold2)" : "var(--champ)";
// ★裁定589（12/7 夜・R2a）: 期間の状態の語（PERIOD_ST_LABEL）と ① の状態の選択肢は外した＝期間を作る段が無い

const bandLabel = (n: { from_min: number; to_min: number }) =>
  n.from_min === 0 && n.to_min === 1440 ? "終日" : `${bandMinLabelOf(n.from_min)}〜${bandMinLabelOf(n.to_min)}`; // ★0189: 24:00 超は「翌02:00」
type BandStat = Need & { assigned: number; fill: Fill };
// E8-4 #2: 時間帯別充足バー（今日タブ・日詳細で共用）。バー幅は assigned/required の頭打ち100%。
function BandBars({ stats }: { stats: BandStat[] }) {
  return (
    <div>
      {stats.map((b) => {
        const pct = b.required > 0 ? Math.min(100, Math.round((b.assigned / b.required) * 100)) : 0;
        return (
          <div key={b.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "4px 0", fontSize: 12.5 }}>
            <span className="num" style={{ width: 96, flexShrink: 0, color: "var(--sub)" }}>{bandLabel(b)}</span>
            <div style={{ flex: 1, height: 8, borderRadius: 4, background: "var(--line2)", overflow: "hidden" }}>
              <div style={{ width: `${pct}%`, height: "100%", background: FILL_COLOR[b.fill] }} />
            </div>
            <span className="num" style={{ width: 52, textAlign: "right", flexShrink: 0 }}>{b.assigned}/{b.required}</span>
            <span className={`nox-stpill ${b.fill === "none" ? "" : b.fill}`} data-band-fit="1">{fitTextOf(b.assigned, b.required)}</span>
          </div>
        );
      })}
    </div>
  );
}
// ★R1（2026-08-21・Agoora 裁定）: 出勤記録はプルダウンを廃止し**ボタン群**にする（R2 恒久規約＝
//   選択肢7以下の入力はボタン群）。並びは裁定の「出勤／遅刻／当欠」を先頭に、
//   ★同伴・休みも残す＝現行 attendance_set の値域は5つで、落とすと**記録できなくなる**
//     （同伴は売上の同伴カウントに使う実データ）。値域・RPC・引数は1文字も変えていない。
//   ★「未記録に戻す（解除）」は現行 RPC の仕様内では不可＝attendance_set は p_status が
//     null／5値以外なら 'bad status' で弾く（mig0009 行287 実測）＝**選択替えのみ**にする。
const ATT_OPTIONS = [
  ["shukkin", "出勤"], ["late", "遅刻"], ["absent", "当欠"], ["off", "休み"],   // ★便 PR-1 R-4（裁定417）: 「同伴」を撤去＝同伴は伝票（check_nominations.is_dohan）が正本・0175 v2 で attendance の値域からも外す
] as const;

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", borderRadius: 9 };
const btnDark: React.CSSProperties = { ...t.btnGold, padding: "8px 16px" };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const secTitle: React.CSSProperties = t.cardTitle;

// RPC エラーの日本語化（シフト系・B-5②）
function rpcErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("closed day")) return "選択された日は定休日です";
  if (msg.includes("bad time")) return "時刻は 開始 00:00〜23:59・終了 00:00〜47:59 で入力してください";
  if (msg.includes("already decided")) return "この希望は処理済みです";
  if (msg === "duplicate" || msg.includes(": duplicate") || /^duplicate$/m.test(msg)) return WISH_DUP_JA; // ★便 B の画面の便（相談役 12/21 夕の a）: 採用（shift_wish_decide）と時間の直し（shift_set）の 1 日 1 枠の断り＝前は英字のまま
  if (msg.includes("marked day")) return WISH_MARKED_JA; // ★0358（相談役 12/21 夜の 2）: 印のある日の採用の断り
  if (msg.includes("past wish")) return "過ぎた日の希望は採用できません（見送りはできます）"; // ★r3 195（12/9 夜）: shift_wish_decide の採用が過ぎた日の希望を断る語（mig の前は来ない＝害なし）
  if (msg.includes("inactive cast")) return "このキャストは退店済みです";
  if (msg.includes("forbidden")) return "権限がありません";
  // E8-4（mig0095）: 時間帯バンド系（set_staffing_need / staffing_need_remove）
  if (isBillingLocked(msg)) return BILLING_LOCKED_MSG;
  if (msg.includes("bad band")) return "時間帯の指定が不正です（開始＜終了・翌日の 24:00 まで）"; // ★下書き 12/8（食い違い 225）: 関数 set_staffing_need の上限は 2880 分（翌 24:00・0189）＝旧「00:00〜24:00」は 0189 の前の字
  if (msg.includes("overlap")) return "他の時間帯と重複しています（同じ開始時刻の場合は上書きされます）";
  if (msg.includes("bad required")) return "必要人数は 0 以上で入力してください";
  if (msg.includes("bad dow")) return "曜日の指定が不正です";
  if (msg.includes("not found")) return "対象の時間帯が見つかりません";
  // ★SD V2-2（mig0102）: 提案系（★裁定589（12/7 夜・R2a）: 期間・公開の関数の断りの字は外した＝画面から期間の関数を呼ばない）
  if (msg.includes("bad status")) return "状態の指定が不正です";
  if (msg.includes("bad rows")) return "対象にできない行が含まれています（予定のみ送れます）";
  if (msg.includes("concurrent change")) return "他の操作と競合しました（再読み込みしてやり直してください）";
  if (msg.includes("store mismatch")) return "別の店舗の希望が含まれています";
  if (msg.includes("out of period")) return "期間の外の希望が含まれています";
  if (msg.includes("bad consec")) return "連勤上限は 1 以上で入力してください";
  if (msg.includes("bad monthmin")) return "最低月間時間は 1 以上で入力してください";
  if (msg.includes("bad ids")) return "対象が選ばれていません";
  return rpcErrJaCommon(msg); // ★便 B の画面の便（12/21 夕の a）: 知らない語も英字のまま出さない（共通の写し＝日本語の字はそのまま返す）
}

// ★B4-c 裁定224（H39）: 変更履歴の行（audit_logs・owner 限定 RLS＝manager 以下は描かない）
type AuditRow = { id: string; action: string; target: string | null; actor_user_id: string | null; at: string; after_json: Record<string, unknown> | null };
const SHIFT_ACTION_LABEL: Record<string, string> = {
  shift_set: "時間変更・追加", shift_remove: "取消", shift_confirm_bulk: "確定", shift_cast_confirm: "キャスト確認",
  shift_propose: "確認依頼", shift_wish_decide: "希望の採否", shift_bulk_set_daily: "一括配置", shift_bulk_set: "一括配置",
  shift_auto_apply: "自動配置", shift_auto_clear: "自動配置の解除", shift_period_set: "期間設定", shift_period_publish: "キャストに公開", shift_period_remove: "期間削除",
  shift_wish_submit: "希望提出", shift_wish_withdraw: "希望取下げ",
  shift_cast_decline: "キャストが見送り", shift_rules_set: "シフトの決まりを設定", shift_period_needs_set: "期間の必要人数を設定", // ★r3 版 2（相談役 12/9 の 9 節の 1）: 和文の無かった 3 つ（期間の必要人数は束 R で期間が無くなった後は古い記録だけに出る）
  "shift.auto_confirm": "自動確定", // ★r3 224（12/9）: 送り返しの自動確定（cron app/api/cron/shift-auto-confirm）の記録＝英字のまま出ていた。和文の無いほかの名前（shift_cast_decline・shift_period_needs_set・shift_rules_set）は問いに回した
};

export default function ShiftBoard({ storeId, casts, isManagerUp, isOwner = false, role = "", cutoff, castConfirm: castConfirmLegacy = false, bonusOn = true, penaltiesOn = true }: { storeId: string; casts: Cast[]; isManagerUp: boolean; isOwner?: boolean; role?: string; cutoff: string; castConfirm?: boolean; bonusOn?: boolean; penaltiesOn?: boolean }) { // ★GV-3（便 N1013b B-8）: penaltiesOn＝店の制度「精算調整・控除」（sys_penalties）＝OFF の店は今日タブの「減額」を出さない
  void castConfirmLegacy; // ★裁定380（GV-B W-9）: 店設定 shift_cast_confirm は UI から廃止＝値は読んでも使わない（自動確定時間は 0172 の店設定キーへ）
  const castConfirm = true; // ★裁定380: 3 本道（希望どおり採用＝即確定／調整して確定／調整して送り返す＝キャスト確認待ち）。送り返し（proposed）の語は常に「キャスト確認待ち」
  const supabase = createClient();
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const [wishes, setWishes] = useState<Wish[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [needOverrides, setNeedOverrides] = useState<NeedOverrideRow[]>([]); // ★シフトの便 1: 0351（読めない時は空＝今と同じ）
  // ★便 ON-3（0176）: 連絡の履歴（attendance_contacts）。★裁定589・590（12/7 夜・R2a）: 期間ごとの必要人数・期間フォームの必要人数 7 欄・催促／一括お知らせは外した
  const [contacts, setContacts] = useState<(ContactLike & { cast_id: string; biz_date: string })[]>([]);
  // ★SD V2-2: 表示月の wishes 全 status（原型対比・4段フロー）／配置ルール
  const [wishAll, setWishAll] = useState<Wish[]>([]);
  const [waitShifts, setWaitShifts] = useState<Shift[]>([]); // ★下書き 12/8（食い違い 195）: 確認待ち（調整中＋送り返し）は日を区切らず読む（旧＝表示月と今日+13 日の範囲の行だけを数えていた）
  const [availByCast, setAvailByCast] = useState<Record<string, Partial<Record<number, Avail>>>>({});
  const [availTimeByCast, setAvailTimeByCast] = useState<Record<string, Partial<Record<number, { from: number; to: number }>>>>({});
  const [rankTimeByCast, setRankTimeByCast] = useState<Record<string, { from: number; to: number }>>({}); // ★0208: cast_id → ランクの既定の出勤の時刻（旗の後ろ） // ★M-91: cast_id → 曜日 → 時刻の制限（from_min／to_min） // ★便 A M-65: cast_id → 曜日 → 可／不可／相談（availability＝membership か cast_id）
  const [specialDays, setSpecialDays] = useState<ShiftSpecialDayRow[]>([]); // ★便 A M-75: 特別営業日／臨時休業（定休日の判定）★2026-11-22（相談役 14:10 の 3）: 料金と必要人数の曜日（price_dow）と時刻も読む
  // ★0125（裁定112-A）: 配置ルールカード撤去に伴い rules state も撤去（shift_rules 器は残置）。
  // ★裁定589（12/7 夜・R2a）: 期間の行（periods／periodsAll）と ① の計画フォームの state は外した＝期間を作る段が無い（表 shift_periods は記録として残る・画面は読まない）
  // ★DP-R S9: 配置ビューの表示切替（モック .plan-tools > .seg = 月カレンダー / スタッフ別）
  const [planView, setPlanView] = useState<"cal" | "staff">("cal");
  // ★R4（Agoora 裁定）: 確定シフトタブ＝**人ベースの月カレンダー**を既定にし、
  //   現行の一覧は「表で見る」トグルで残置する（表示のみ・RPC 非改変）。
  const [rosterAnchor, setRosterAnchor] = useState(""); // ★便 4 の 3-5: 人ごとの表の頭の日（空＝今日か月の初め）
  const [rosterNarrow, setRosterNarrow] = useState(false); // 390・430 は 3 日ずつ
  useEffect(() => { const q = window.matchMedia("(max-width: 767px)"); const f = () => setRosterNarrow(q.matches); f(); q.addEventListener("change", f); return () => q.removeEventListener("change", f); }, []);
  const [rosterNorm, setRosterNorm] = useState<Record<string, number | null> | null>(null); // ★便 4 の 2: 人ごとの出勤ノルマ（オーナーと店長だけ・シフト作成と同じ読み）
  const [rosterView, setRosterView] = useState<"cal" | "table" | "staff">("cal"); // ★シフトの便 3: 「人ごと」＝人ごとの表（staffMatrixJsx・確定だけ）をシフト作成から動かした
  // ★裁定253 R9（2026-09-14）: 確定シフト下部の変更履歴＝初期は閉じる（見出しクリックで開閉・件数は閉じていても見出しに出す）
  const [histOpen, setHistOpen] = useState(false);
  // ★C層② H3（設計書 v1 §4・横断 §4）: 対象切替「キャスト／スタッフ」＝flag_enabled('staff_shift', 自店) が true のときだけ出す。
  //   off＝切替そのものが無い（現行のまま）。B4 で入れた cast の面は不触。読取 1（RPC・STABLE）。
  const [staffFlag, setStaffFlag] = useState(false);
  const [target, setTarget] = useState<"cast" | "staff">("cast");
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.rpc("flag_enabled", { p_key: "staff_shift", p_store_id: storeId });
      if (alive) setStaffFlag(data === true);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★B4-c 裁定224（H39）: 表示月のシフト系 audit_logs（owner のみ読取 1・RLS は owner 限定のまま）
  const [auditRows, setAuditRows] = useState<AuditRow[]>([]);
  // ★B4-b 裁定219（H20）: 承認待ち表の並び＝日付順（既定・現行）／人ごと（モック 119-127 行）
  const [queueGroup, setQueueGroup] = useState<"date" | "cast">("cast"); // ★裁定380: 既定＝キャスト別
  // ★便 SH-UI-c2 C2-17 ①: 「承認待ちシフト」は既定で畳む（1 行の見出し）。開閉は端末に記憶（localStorage nox.shift.queueOpen）
  const [queueOpen, setQueueOpen] = useState(false);
  useEffect(() => { try { setQueueOpen(localStorage.getItem("nox.shift.queueOpen") === "1"); } catch { /* 記憶なし＝畳む */ } }, []);
  const toggleQueue = () => setQueueOpen((v) => { const nv = !v; try { localStorage.setItem("nox.shift.queueOpen", nv ? "1" : "0"); } catch { /* 記憶できない端末 */ } return nv; });
  const [qClosed, setQClosed] = useState<Set<string>>(new Set()); // ★裁定380: 折りたたんだキャスト
  // ★裁定380: 希望の調整モーダル（採用→shift_set で時間→確定 or 送り返し＝shift_propose。RPC は既存 3 本・新設 0）
  const [adjWish, setAdjWish] = useState<Wish | null>(null);
  const [wStart, setWStart] = useState("");
  const [wEnd, setWEnd] = useState("");
  const [wBusy, setWBusy] = useState(false);
  // ★SC-7（裁定52'）: 確定シフトタブの日詳細をモーダルへ。
  //   ★selDate はそのまま使う（カレンダーの選択状態＝sel ハイライトと日詳細の対象は同じ日でよい）。
  //     モーダル用に持つのは「どの面のを開いているか」の1本だけ＝日付を二重管理しない。
  //   ★二重モーダル対策（C-12）: 「時間を調整」を押したら**日詳細を閉じてから**調整モーダルを開く。
  //     z-index は増やさない（重ねないので増やす必要がない）。
  //   ★SC-8 ③-0（教訓33）: boolean ではなく**面識別子**を持つ。boolean だと「どの面のモーダルか」を
  //     tab 判定で外から補うことになり、条件を1つ落とすと2面ぶんが同時に描画される（実装中に実測）。
  //     state が1値しか取れない形にすれば、排他は型で保証される（"" = 閉じている）。
  //   ★SC-8 ⑦: "today" を union から落とした＝今日タブの日詳細モーダル（面4）を撤去し、
  //     7日ストリップを本体の日付セレクタにしたため、開く口が無くなった（死に値を残さない）。
  const [dayModal, setDayModal] = useState<"" | "roster" | "calendar" | "build">("");
  // ★裁定121: 日詳細モーダル内の追加バッファ（DayAddPanel）が未保存なら、閉じる操作は破棄確認を挟む。
  //   割当／配置の2面共通。閉じる口（×・overlay・他モーダルへの遷移）はすべて closeDay を通す。
  const [dayDirty, setDayDirty] = useState(false);
  const [needsOpen, setNeedsOpen] = useState(false); // ★シフトの便 3（相談役 12/21 夜の 3）: 必要人数（曜日・時間帯別）の窓
  const [payLockWins, setPayLockWins] = useState<PayLockWindow[]>([]); // ★0321（案 2・Agoora 12/15）: 確定・支払い済みの給与の期の窓（payroll_runs の RLS＝owner と自店の manager だけ読める＝ほかは空＝RPC が断る）
  const closeDay = (): boolean => {
    if (dayDirty && !window.confirm("追加中のキャストがあります。保存せずに閉じますか？（入力内容は破棄されます）")) return false;
    setDayModal(""); setDayDirty(false);
    return true;
  };
  // ★0125（裁定112-A）: preview/autoBusy/rConsec/rMonthH（自動配置・配置ルール入力）は UI 撤去に伴い削除。
  // ★SC-8 ⑦: 今日タブが向いている日。7日ストリップ（今日〜今日+6）で選び直せる。
  //   ★selDate とは**別 state**＝面1〜面3（仮シフト／確定シフト／配置ビュー）の月カレンダーと
  //     混ぜない（あちらの月移動でこの面の対象日が動くのを防ぐ）。
  const [todayDate, setTodayDate] = useState(bizToday);
  // ★R1 の裁定を SC-8 ⑦ で更新。出勤記録まわりの日付は3点に分かれる:
  //   1) 読み取り＝**今日〜今日+6日の7日**（ストリップで選んだ日の状態を出すため）。
  //   2) 書き込み＝**今日のみ**（attendance_set は RPC 側に未来日ガードが無く、明日以降の
  //      「出勤」を記録できてしまうため UI で止める＝canRecord）。
  //   3) 過去日の修正＝**別途裁定**（ストリップは過去日を出さない・旧「出勤板」の日付ピッカーは
  //      戻していない。必要になったら勝手に別画面を作らず裁定を取る）。
  const attDate = bizToday;
  const [atts, setAtts] = useState<Att[]>([]);
  const [dohanSeats, setDohanSeats] = useState<Map<string, string[]>>(new Map()); // ★便 PR-1 R-4（裁定417）: 表示日の営業日に同伴の名簿行がある伝票（cast → 席名）
  // ★B4-a 裁定222（H32）: 表示日の punches（自店・営業日範囲）→ cast ごとの最終 'in' 時刻（HH:MM）。読取 1・表示専用。
  const [punchIn, setPunchIn] = useState<Map<string, string>>(new Map());
  // ★裁定257 R20-a: 表示日の打刻行（in／out とも）＝matchPunches の入力。R20-b: 退勤（punch_proxy）後の再読込トリガ
  const [punchRows, setPunchRows] = useState<(PunchRow & { cast_id: string })[]>([]);
  // ★AT2: cast ごとの最初の in／最後の out（punch-match S1 と同じ採用規則・表示専用）
  const [punchMarks, setPunchMarks] = useState<Map<string, string[]>>(new Map()); // ★0201（裁定474）: 勤怠の印（範囲外／予定外）
  const [onBreakIds, setOnBreakIds] = useState<Set<string>>(new Set()); // ★起票170（便 M の M2-8）: その営業日の閉じていない休憩がある cast（退勤のある人は除く）＝「休憩中」
  const [punchIO, setPunchIO] = useState<Map<string, { inHm: string | null; outHm: string | null }>>(new Map());
  const [punchTick, setPunchTick] = useState(0);
  // ★0154 D1: 修正モーダルの対象（cast・区分・直す打刻）と、店側 warn 用の「異議あり」行（approved ∧ disputed・RLS＝自店 owner/manager）
  // ★裁定310（2026-09-28・便 X-2）: 旧 corr（行の「出勤を修正／退勤を修正」→別モーダル）は廃止＝「調整」モーダルのタブ①に一本化（adjTab／adjCorrKind）
  const [punchRef, setPunchRef] = useState<Map<string, { inId: string | null; inIso: string | null; outId: string | null; outIso: string | null }>>(new Map());
  const [disputed, setDisputed] = useState<(CorrectionRow & { id: string })[]>([]);
  // ★裁定297-1: 未決裁（pending）の一覧と決裁モーダルの対象（承認／却下）
  const [pending, setPending] = useState<(CorrectionRow & { id: string })[]>([]);
  const [decideRow, setDecideRow] = useState<{ row: CorrectionRow & { id: string }; approve: boolean } | null>(null);
  // ★0154 D4: 精算調整モーダルの対象（委託の遅刻／当欠／早退が検知された行）
  const [settle, setSettle] = useState<{ castId: string; shiftId: string; target: SettlementTarget } | null>(null);
  // ★裁定257 R20-a: penalty_config.late_grace_min（client は SELECT のみ・comp-sections と同じ経路・取れなければ既定 10）
  const [lateGraceMin, setLateGraceMin] = useState<number>(LATE_GRACE_MIN_DEFAULT);
  const [msg, setMsg] = useState<string | null>(null);
  // ── UI刷新v2 段S-1: サブナビ（今日/カレンダー/シフト作成）・表示月・選択日 ──
  //   すべて presentation（どの範囲を読むか・どこを見せるか）＝RPC/RLS/mig 非改変。
  // 段0R その3: タブ5本（モック .subnav 逐語）。収容は S-1 指示どおり＝
  //   today=出勤板 / calendar=月カレンダー+日詳細 / build=確定シフト登録+必要人数 /
   // queue=希望の審査（承認待ち・件数バッジ） / roster=確定シフト一覧
  const [tab, setTab] = useState<ShiftTab>("today"); // ★裁定406→★裁定589: 5 キー（build／publish は外した）。初期値は URL（?tab=make&step=n）から mount 後に
  const pendingAddCast = useRef<string | null>(null); // ★便 M-10: ?cast＝casts の読込後に追加モーダルのキャストへ
  // ★まとめて入れて外す（足し4 の 2・足し5 の 1-2）: ② の中は 2 つの帯＝「シフト配置」（開いた時は開く＝1 週の表）と「確定シフト」（開いた時は閉じる＝今までの希望の処理・不足日・月の配置）。閉じた状態は覚えない
  const [placeOpen, setPlaceOpen] = useState(true);
  const [fixOpen, setFixOpen] = useState(true); // ★便 12（相談役 12/17 23:06 の 1）: 確定シフトの帯も開いて始める（閉じると承認待ち・不足日・月の配置が 1 回深くなった）＝閉じるのは人が押した時だけ
  const pendingAt = useRef<"wait" | "short" | null>(null); // ★便 12: ?at=wait（承認待ち）／?at=short（不足日）で直に来た時は、その段まで送る
  const urlTabPending = useRef<ShiftTab | null>(null); // URL から読んだキーが state に反映されるまで URL に書かない（dev StrictMode の二重 effect で ?tab=today に戻る事故の防止）
  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get("tab")) { const mk = sp.get("tab") === "make" && sp.get("step") === "mark"; const t0 = mk ? "queue" : tabFromSearch(window.location.search); urlTabPending.current = t0; setTab(t0); if (mk) setPlaceOpen(true); const at0 = sp.get("at"); if (at0 === "wait" || at0 === "short") { pendingAt.current = at0; setFixOpen(true); } } // ★シフトの組み方の便: step=mark＝② の中の○×の反映 → ★まとめて入れて外す: 前の道（step=mark）は「シフト配置」の帯へ
    // ★便 M-10（Agoora 確定 10/26 ⑧）: 勤怠／給与の「シフト無し出勤 → 当日追加配置」＝その日を今日タブで開き、追加モーダルを確定（confirmed）で開く（キャストは casts 読込後に選ぶ）
    const d0 = sp.get("date");
    if (d0 && /^\d{4}-\d{2}-\d{2}$/.test(d0)) { setTodayDate(d0); if (sp.get("add") === "1") { setAddDate(d0); setAddStatus("confirmed"); pendingAddCast.current = sp.get("cast"); setAddModal(true); } }
  }, []);
  useEffect(() => { // URL に写す（他のクエリは保持・GV-63 と同じ方針＝history.replaceState）
    if (typeof window === "undefined") return;
    if (urlTabPending.current && tab !== urlTabPending.current) return;
    urlTabPending.current = null;
    let next = searchOfTab(window.location.search, tab);
    { const q = new URLSearchParams(next.startsWith("?") ? next.slice(1) : next); if (q.get("step") === "mark") q.delete("step"); q.delete("from"); q.delete("to"); q.delete("at"); /* ★便 12: 送った後は URL から外す */ /* ★まとめて入れて外す: 期間は帯の中の週の送り＝URL に書かない */ const t1 = q.toString(); next = t1 ? `?${t1}` : ""; } // ★シフトの組み方の便: 反映の段は step=mark（期間 from／to は段の中だけ）
    if (next !== window.location.search) window.history.replaceState(null, "", `${window.location.pathname}${next}`);
  }, [tab]);
  // ★便 T-3（裁定281-4）: タブ切替で共有メッセージを消す（残留の解消＝1 箇所）
  useEffect(() => { setMsg(null); }, [tab]);
  useEffect(() => { // ★便 12: ?at= の段が描かれるのを待って送る（読み込みの後に出るので、最大 8 秒まで 200ms ごとに見る）
    if (!pendingAt.current || tab !== (pendingAt.current === "wait" ? "submit" : "queue")) return; // ★シフトの便 3: 承認待ちは提出一覧のタブ・不足日はシフト作成の下の数
    const sel = pendingAt.current === "wait" ? "[data-shift-wait=\"1\"]" : "[data-plan-short=\"1\"]";
    let n = 0;
    const id = window.setInterval(() => { const el = document.querySelector(sel); n += 1; if (el) { el.scrollIntoView({ block: "start" }); pendingAt.current = null; window.clearInterval(id); } else if (n >= 40) { pendingAt.current = null; window.clearInterval(id); } }, 200);
    return () => window.clearInterval(id);
  }, [tab]);
  const [month, setMonth] = useState(bizToday.slice(0, 7)); // 'YYYY-MM'
  const [selDate, setSelDate] = useState(bizToday);
  // B-5②: 営業時間マスタ（行なし=未設定・判定なし。cast 0行だが本画面は staff 以上のみ到達）
  const [bhRows, setBhRows] = useState<BusinessHourRow[]>([]);
  // ★便 NR-1 B（裁定428 候補・2026-10-26）: 定休日（store_business_hours.is_closed）の曜日集合。カレンダー＝地色グレー「定休日」・必要人数 0 固定・不足日と予想人件費から除外・
  //   新規配置／希望は従来どおり UI＋RPC 'closed day' でブロック・既にある行は赤バッジ「定休日」（店長が消す／残すを選ぶ＝自動削除なし）
  const closedDows = new Set(bhRows.filter((r) => r.is_closed).map((r) => r.dow));
  const isClosedDowDay = (ymd: string) => closedDows.has(dowOf(ymd)); // 曜日の定休だけ（臨時の日を見ない）
  // ★2026-11-22（相談役 14:10 の 3・裁定478）: その日の休み＝臨時休業が先・臨時営業なら営業・無ければ曜日の定休（shift_is_closed_day と同じ順）。カレンダー・必要人数・追加の口が同じ判定を使う
  const isClosedDay = (ymd: string) => closedEffOf(ymd, closedDows, specialDays);
  // ★便 A M-75: 日タブの追加配置の定休日＝定休の曜日（必要人数 0）で特別営業日でない・または臨時休業
  const specialOf = (ymd: string) => specialDays.find((x) => x.day === ymd)?.kind ?? null;
  const isClosedForAdd = (ymd: string) => specialOf(ymd) === "closed" || (isClosedDowDay(ymd) && specialOf(ymd) !== "open");
  // ★裁定590 Q9（12/7 夜・R2a）: 店の曜日別の既定（storeNeedOf＝期間だけの必要人数の欄の初期値）は欄と一緒に外した
  // 新規シフトフォーム（manager）
  // ★SC-1（裁定42）: 手動追加フォームは ShiftAddForm へ切り出した。
  //   親が持つのは「どの面から・どの日付・どの状態で開くか」だけ（フォームの6 state は子の内部）。
  const [addDate, setAddDate] = useState(bizToday);
  const [addStatus, setAddStatus] = useState("confirmed"); // ★便 M-11／M-12 ④（Agoora 10/26）: 夜の店は店が決める＝新規の配置の既定は採用・確定
  // ★DP3 P2（2026-08-21・裁定 DP3-②）: 手動シフト追加をモーダルへ（モック `planShiftDialog`）。
  const [addModal, setAddModal] = useState(false);
  const [todayAdd, setTodayAdd] = useState(false); // ★便 M5b M-58: 当日追加配置（今日の営業日固定）
  // ★裁定108: 手動追加は2段＝①CastPicker（addPicker）→②キャスト固定フォーム（addCast を確定して addModal）。
  //   表の行「＋」は①を飛ばして直開き（その行のキャストで固定）。RPC 呼び形は不変（shift_set 6引数）。
  // ★0125（裁定112）: addPicker（2段ピッカー）は廃止＝モーダル左ペインの CastPicker へ統合。
  const [addCast, setAddCast] = useState<Cast | null>(null);
  // ★DP3 P2（裁定 DP3-③）: 勤務時間の調整モーダル（モック `adjustDialog`）。
  //   ★「元の希望との対比」はこのモーダルには**入れない**（裁定 DP3-③ のスコープ判断＝
  //     対比は d＝シフト深部レーンで消化）。
  //     ★理由の訂正（2026-08-28 実測）: 以前ここには「`shifts` が wish_id を保持していないため
  //       出せない」と書いていたが**誤り**。mig0101 で `shifts.wish_id` ＋
  //       `shifts_wish_id_fkey → shift_wishes(id)` が入っており、本ファイル自身が一覧側で
  //       `s.wish_id → wishAll` を引いて「申請時間」を出している。
  //       ＝**出せるが、このモーダルには置かない**が正しい（docs/dp/survey_6-4.md）。
  //   ★メモ欄（モック `adjustNote`）は**そもそも出せない**＝`shifts` にも `shift_wishes` にも
  //     メモ列が無い（実測: shifts 14列 / shift_wishes 12列）。こちらの理由は従来どおり有効。
  const [adjTarget, setAdjTarget] = useState<Shift | null>(null);
  // ★裁定310（2026-09-28・便 X-2）: 「調整」モーダルはタブ 2 つ＝①出退勤（打刻・既定）②確定シフトの時間。①は表示日（todayDate）の打刻が読めている行だけ
  //   （他ビューから開いた別日の行は②のみ）。①の修正＝既存 punch_correction_request（PunchCorrectionForm・理由必須・承認導線は現行）。
  const [adjTab, setAdjTab] = useState<"punch" | "shift">("punch");
  const [adjCorrKind, setAdjCorrKind] = useState<PunchKind | null>(null);
  useEffect(() => {
    if (adjTarget) { setAdjTab(adjTarget.date === todayDate ? "punch" : "shift"); setAdjCorrKind(null); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adjTarget]);
  const [aStart, setAStart] = useState("");
  const [aEnd, setAEnd] = useState("");
  // E8-4 #10: shifts.created_by → users.name（確定シフト一覧の登録者列・CSV）
  const [userNames, setUserNames] = useState<Map<string, string>>(new Map());
  // E8-4 #3: バンド追加フォーム（時間帯は HH:MM テキスト＝24:00 を許すため type=time にしない）
  const [nDow, setNDow] = useState(0);
  useEffect(() => { if (closedDows.has(nDow)) { const d = [0, 1, 2, 3, 4, 5, 6].find((x) => !closedDows.has(x)); if (d !== undefined) setNDow(d); } }, [bhRows]); // eslint-disable-line react-hooks/exhaustive-deps -- ★M-144 ④: 既定の曜日が定休日なら最初の営業日へ
  const [nAllDay, setNAllDay] = useState(false);
  const [nFrom, setNFrom] = useState("20:00");
  const [nTo, setNTo] = useState("24:00");
  // ★便 M2 M-16（補遺）: 曜日を変えたら開始／終了をその曜日の営業時間の範囲に寄せる（選択肢に無い値を持たない）
  useEffect(() => {
    const o = bandOptionsOf(bhRows, nDow);
    if (!o.from.includes(nFrom)) setNFrom(o.from[0]);
    if (!o.to.includes(nTo)) setNTo(o.to[o.to.length - 1]);
  }, [bhRows, nDow]); // eslint-disable-line react-hooks/exhaustive-deps -- 値の補正だけ（nFrom／nTo の変化では動かさない）
  const [nReq, setNReq] = useState(3);

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";

  // 段P: キャスト写真の署名 URL（private バケット＝毎回発行・1時間）。写真ありの行だけまとめて 1 リクエスト。
  //   失敗しても Map が空のままで頭文字表示に落ちるだけ＝シフト画面の機能には影響しない。
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let alive = true;
    void (async () => {
      const orgId = await resolveOrgId(supabase);
      if (!orgId) return;
      const m = await signCastPhotos(supabase, orgId, casts);
      if (alive) setPhotoUrls(m);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casts]);

  // ── UI刷新v2 段S-2: 予想人件費（設計正本 §1〜§2・計算の正は lib/nox/labor-forecast.ts）──
  //   ★表示は manager 以上のみ。理由は2つで、どちらも現物由来:
  //     (1) cast_plan の SELECT RLS は「owner/manager ∨ cast_id=auth_cast_id()」＝
  //         staff（スタッフ）は 0行になる。出しても必ず「¥0・時給未設定 N人」になり誤情報にしかならない。
  //     (2) cast は (manage)/layout が /mine へ戻すため本画面に到達しないが、
  //         到達しても isManagerUp=false ゆえ3箇所とも出ない（設計§3 の「cast に見せない」を構造で担保）。
  //   ★真の防御は RLS（cast は自分の cast_plan/comp_plans しか引けない）＝ここは表示ゲート。
  // ★M-172（2026-11-11 夜・外部レビュー 3）: 予想人件費は owner／manager だけ＝シフト権限のスタッフ（isManagerUp に含まれる）は時給を RLS で読めない（0 行）＝「¥0・時給未設定 N 人」の誤り → 取得も表示もしない
  const canSeeLabor = role === "owner" || role === "manager";
  const rosterCastKey = casts.map((c) => c.id).join(",");
  useEffect(() => { // ★便 4 の 2: 確定シフトの「人ごと」を開いた時だけ、その月の出勤ノルマを読む（読むだけ）
    if (!canSeeLabor || tab !== "roster" || rosterView !== "staff" || !rosterCastKey) return;
    let live = true; setRosterNorm(null);
    void loadNormDays(storeId, rosterCastKey.split(","), month, bizToday).then((r) => { if (live) setRosterNorm(r); });
    return () => { live = false; };
  }, [canSeeLabor, tab, rosterView, rosterCastKey, storeId, month, bizToday]);
  const [comps, setComps] = useState<Record<string, ForecastComp>>({});
  const loadComps = useCallback(async () => {
    if (!canSeeLabor) return; // staff/cast は取得もしない（0行になるが呼ばない方が意図が明確）・★M-172: シフト権限のスタッフも
    // ★月内 comps は「日×cast のループ」ではなく2クエリで一括取得し、全日の forecastDay で使い回す。
    //   待遇は日付に依存しないので月が変わっても取り直す必要はない（依存は isManagerUp のみ）。
    const [cpR, planR] = await Promise.all([
      supabase.from("cast_plan").select("cast_id, plan_id, overrides_json"),
      supabase.from("comp_plans").select("id, name, base, hon_back, jonai_back, dohan_back, sales_slide, point_slide"),
    ]);
    const planById = new Map<string, CompPlan>();
    for (const p of (planR.data ?? []) as Record<string, unknown>[]) {
      planById.set(p.id as string, {
        id: p.id as string, name: p.name as string, base: p.base as number,
        honBack: p.hon_back as number, jonaiBack: p.jonai_back as number, dohanBack: p.dohan_back as number,
        salesSlide: (p.sales_slide ?? []) as CompPlan["salesSlide"],
        pointSlide: (p.point_slide ?? []) as CompPlan["pointSlide"],
      });
    }
    const next: Record<string, ForecastComp> = {};
    for (const cp of (cpR.data ?? []) as Record<string, unknown>[]) {
      const plan = planById.get(cp.plan_id as string);
      // プラン未割当／プランが引けない cast は載せない＝forecastDay 側で unknownComp に数えられる
      if (plan) next[cp.cast_id as string] = { plan, override: (cp.overrides_json ?? undefined) as ForecastComp["override"] };
    }
    setComps(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSeeLabor]);
  useEffect(() => { void loadComps(); }, [loadComps]);

  const loadSeq = useRef(0); // ★シフトの便 3（5）: 読み直しの番号＝後から来た古い答えを使わない（月を続けて送った時など）
  const [loadBusy, setLoadBusy] = useState(false); // ★シフトの便 3（5）: 読み込み中は月の送りを押せない
  const load = useCallback(async () => {
    const my = ++loadSeq.current;
    const stale = () => my !== loadSeq.current;
    setLoadBusy(true);
    try {
    const { data: ws } = await supabase
      .from("shift_wishes").select("id, cast_id, date, start_hm, end_hm, status, kind, created_at")
      .eq("store_id", storeId).eq("status", "pending").order("date"); // ★193（12/8）: 今の店だけ（オーナーは全店を読める＝よその店の行が混ざらないように）
    // 段S-1: 月カレンダー化に伴い取得範囲を「今日から30件」→「表示月の全日」へ変更。
    //   ★client 直 SELECT の範囲変更のみ（shifts の SELECT RLS はそのまま＝店スコープ）。
    //   今日を含む月以外を見ているときも「今日」タブの KPI が出せるよう、当月と表示月の和を取る。
    const monthFrom = `${month}-01`;
    const monthTo = monthLastDayOf(month); // 当月末日（★便 X13-H H-9）
    // ★SC-7（裁定54）: to を「今日+6日」まで伸ばす。
    //   直近7日ストリップ（裁定50'）が月末を跨ぐと、翌月分の shifts が範囲外になり
    //   assigned=0 のまま「不足」と誤表示するため（required は曜日ベースで範囲に依らない）。
    //   ★from は現状維持＝過去方向には広げない（要らないデータを取らない）。
    //   ★確定シフトタブの表に翌月分が数行混ざるのは**意図した変化**＝見出し「確定シフト（今後）」と整合する
    //     （従来は月末に「今後」を名乗りながら翌月が見えなかった）。
    // ★裁定590 Q9（12/7 夜・R2a）: 「これから 14 日の不足日」のため今日+13 日まで読む（7 日ストリップの +6 を含む）
    const stripEnd = addDays(bizToday, SHORT_DAYS_AHEAD - 1);
    const from = monthFrom < bizToday ? monthFrom : bizToday;
    const toBase = monthTo > bizToday ? monthTo : bizToday;
    const to = toBase > stripEnd ? toBase : stripEnd;
    // E8-4 #10: created_by を追加取得（確定シフト一覧の「登録者」列・下で users 名を1クエリ解決）
    const { data: ss } = await supabase
      .from("shifts").select("id, cast_id, date, start_hm, end_hm, status, created_by, wish_id, source, period_id, declined_at, decline_reason")
      .eq("store_id", storeId).gte("date", from).lte("date", to).order("date").limit(2000); // ★193（12/8）: 今の店だけ
    // ★SD V2-2: 表示月の wishes 全 status（原型対比 wish_id→shift_wishes ＋ 4段フローの希望件数）。
    //   queue 用の pending 全期間クエリとは別物（範囲・status とも異なる）。RLS は同じ店スコープ。
    const { data: wAll } = await supabase
      .from("shift_wishes").select("id, cast_id, date, start_hm, end_hm, status, kind, created_at")
      .eq("store_id", storeId).gte("date", from).lte("date", to).limit(2000); // ★193（12/8）: 今の店だけ
    // ★裁定589（12/7 夜・R2a）: shift_periods（表示月の期間・店の全期間）の読みは外した＝画面は期間を使わない
    // ★0125（裁定112-A）: shift_rules の読取は撤去（配置ルールカード撤去・器は残置）。
    // E8-4（mig0095）: 時間帯バンド列を取得（dow → from_min の昇順＝バンド表示順）
    const { data: ns } = await supabase.from("staffing_needs")
      .select("id, dow, required, from_min, to_min").eq("store_id", storeId).order("dow").order("from_min"); // ★193（12/8）: 今の店だけ
    // B-5②: 営業時間（シフトは date 直判定＝cutoff 不要なので stores.settings_json は読まない）
    // ★裁定590 Q9（12/7 夜・R2a）: 期間ごとの必要人数（shift_period_needs）の読みは外した（本番 0 行）
    const { data: bh } = await supabase.from("store_business_hours")
      .select(mig0293On() ? "dow, is_closed, open_hm, close_hm, shift_start_hm, shift_end_hm" : "dow, is_closed, open_hm, close_hm").eq("store_id", storeId); // ★0293: 旗 false の間は列を読まない
    if (stale()) return;
    setWishes((ws ?? []) as Wish[]);
    setShifts((ss ?? []) as Shift[]);
    { const { data: prs } = await supabase.from("payroll_runs").select("period, period_start, period_end, status").eq("store_id", storeId).in("status", ["finalized", "paid"]); if (stale()) return; setPayLockWins(payLockWindowsOf((prs ?? []) as PayRunWindowRow[])); } // ★0321（案 2・Agoora 12/15）
    setNeeds((ns ?? []) as Need[]);
    { const { data: ovs, error: ovErr } = await supabase.from("staffing_need_overrides").select("date, from_min, to_min, required").eq("store_id", storeId).gte("date", from).lte("date", to).limit(2000); if (stale()) return; setNeedOverrides(ovErr ? [] : ((ovs ?? []) as NeedOverrideRow[])); } // ★シフトの便 1
    setWishAll((wAll ?? []) as Wish[]);
    {
      // ★下書き 12/8（食い違い 195）: 承認待ちの確認待ち＝planned／proposed を日の範囲なしで別に読む（数と一覧と「この N 件を確定」を同じ範囲に）
      const { data: wsh } = await supabase
        .from("shifts").select("id, cast_id, date, start_hm, end_hm, status, created_by, wish_id, source, period_id, declined_at, decline_reason")
        .eq("store_id", storeId).in("status", ["planned", "proposed"]).order("date").limit(2000);
      if (stale()) return;
      setWaitShifts((wsh ?? []) as Shift[]);
    }
    setBhRows(mig0293On() ? shiftWindowRowsOf((bh ?? []) as unknown as BusinessHourRow[]) : ((bh ?? []) as unknown as BusinessHourRow[])); // ★0293（裁定579）: シフトの物差し＝シフトの時間（無ければ営業時間）
    // ★便 A M-65: 基本の働き方＝availability（membership_id か cast_id・RLS＝店スコープ）→ cast_id に写す（memberships.user_id＝casts.user_id）
    {
      const [{ data: av }, { data: cu }, { data: mu }] = await Promise.all([
        supabase.from("availability").select("membership_id, cast_id, dow, avail, from_min, to_min").eq("store_id", storeId), // ★M-91: +時刻
        supabase.from("casts").select("id, user_id").eq("store_id", storeId),
        supabase.from("memberships").select("id, user_id").eq("store_id", storeId),
      ]);
      if (stale()) return;
      const castByUser = new Map(((cu ?? []) as { id: string; user_id: string | null }[]).filter((c) => !!c.user_id).map((c) => [c.user_id as string, c.id]));
      const castByMem = new Map(((mu ?? []) as { id: string; user_id: string }[]).map((m) => [m.id, castByUser.get(m.user_id) ?? null]));
      const out: Record<string, Partial<Record<number, Avail>>> = {};
      const outT: Record<string, Partial<Record<number, { from: number; to: number }>>> = {}; // ★M-91
      for (const r of (av ?? []) as { membership_id: string | null; cast_id: string | null; dow: number; avail: Avail; from_min: number | null; to_min: number | null }[]) {
        const cid = r.cast_id ?? (r.membership_id ? castByMem.get(r.membership_id) ?? null : null);
        if (!cid) continue;
        (out[cid] ??= {})[r.dow] = r.avail;
        if (r.avail !== "ng" && r.from_min !== null && r.to_min !== null) (outT[cid] ??= {})[r.dow] = { from: r.from_min, to: r.to_min };
      }
      setAvailByCast(out); setAvailTimeByCast(outT);
      if (mig0208On()) { // ★0208（旗の後ろ）: ランクの既定の出勤の時刻＝casts.rank_id → cast_ranks の 2 列（無いランクはキーなし）
        const [{ data: cr }, { data: rk }] = await Promise.all([supabase.from("casts").select("id, rank_id").eq("store_id", storeId), supabase.from("cast_ranks").select("id, shift_start_min, shift_end_min").eq("store_id", storeId)]);
        const timeOf = new Map(((rk ?? []) as { id: string; shift_start_min: number | null; shift_end_min: number | null }[]).filter((r) => r.shift_start_min !== null && r.shift_end_min !== null).map((r) => [r.id, { from: r.shift_start_min as number, to: r.shift_end_min as number }]));
        const rt: Record<string, { from: number; to: number }> = {};
        for (const c of (cr ?? []) as { id: string; rank_id: string | null }[]) { const t0 = c.rank_id ? timeOf.get(c.rank_id) : undefined; if (t0) rt[c.id] = t0; }
        if (stale()) return;
        setRankTimeByCast(rt);
      }
      const { data: sd } = await supabase.from("store_special_days").select(mig0201dOn() ? "day, kind, price_dow, open_hm, close_hm" : "day, kind, open_hm, close_hm").eq("store_id", storeId).gte("day", addDays(bizToday, -7)).lte("day", addDays(bizToday, 62));
      if (stale()) return;
      setSpecialDays((sd ?? []) as unknown as ShiftSpecialDayRow[]);
    }
    // E8-4 #10: 登録者名の解決（E8-2 #8 の closed_by→users.name と同じ1クエリ流儀・失敗時は「—」に落ちるだけ）
    const uids = Array.from(new Set(((ss ?? []) as Shift[]).map((s) => s.created_by).filter(Boolean)));
    // ★B4-c 裁定224（H39）: owner のときだけ表示月のシフト系 action を読む（manager 以下は 0 行にすらしない＝要素非描画）。
    //   actor は下の users 1 クエリへ相乗り（新規クエリは audit_logs の 1 本だけ）。
    let audits: AuditRow[] = [];
    if (isOwner) {
      const { data: al } = await supabase.from("audit_logs")
        .select("id, action, target, actor_user_id, at, after_json")
        .eq("store_id", storeId).like("action", "shift%")
        .gte("at", `${monthFrom}T00:00:00+09:00`).lt("at", `${addDays(monthTo, 1)}T00:00:00+09:00`)
        .order("at", { ascending: false }).limit(60);
      audits = (al ?? []) as AuditRow[];
      for (const a of audits) if (a.actor_user_id && !uids.includes(a.actor_user_id)) uids.push(a.actor_user_id);
    }
    if (stale()) return;
    setAuditRows(audits);
    if (uids.length > 0) {
      const { data: us } = await supabase.from("users").select("id, name").in("id", uids);
      if (stale()) return;
      setUserNames(new Map(((us ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name])));
    } else {
      setUserNames(new Map());
    }
    } finally { if (!stale()) setLoadBusy(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizToday, month, storeId]);

  // ★SC-8 ⑥: 単日 eq から範囲 gte/lte へ（引数 d を起点に7日＝裁定54 の stripEnd と同式）。
  //   date を select に足したので、今日タブ本体は date === bizToday で絞って従来どおり使う。
  const loadAtt = useCallback(async (d: string) => {
    const { data } = await supabase.from("attendance").select("id, cast_id, date, status, eta, reason, source, updated_at, ack_at") // ★便 ON-3（I-4）: +id／ack_at
      .eq("store_id", storeId).gte("date", d).lte("date", addDays(d, 6)); // ★193（12/8）: 今の店だけ
    setAtts((data ?? []) as Att[]);
    // ★便 ON-3（0176 ★3 I-4）: 同日の複数連絡の履歴（本人／店）
    const { data: cs } = await supabase.from("attendance_contacts").select("cast_id, biz_date, kind, eta, reason, source, created_at")
      .eq("store_id", storeId).gte("biz_date", d).lte("biz_date", addDays(d, 6)).order("created_at"); // ★193（12/8）: 今の店だけ
    setContacts((cs ?? []) as (ContactLike & { cast_id: string; biz_date: string })[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  useEffect(() => { void load(); }, [load]);
  useLiveReload(load); // ★便 GV-C C-12
  useEffect(() => { void loadAtt(attDate); }, [attDate, loadAtt]);
  useEffect(() => { const id = pendingAddCast.current; if (!id) return; const c = casts.find((x) => x.id === id); if (c) { setAddCast(c); pendingAddCast.current = null; } }, [casts]); // ★便 M-10
  // ★便 PR-1 R-4（裁定417）: 同伴の正本＝伝票。表示日の営業日 [cutoff, 翌 cutoff) に同伴（is_dohan）の名簿行がある伝票（void 除く）→ cast → 席名。伝票で外せば印も消える
  const loadDohan = useCallback(async (d: string) => {
    const startIso = new Date(`${d}T${cutoff}:00+09:00`).toISOString(), endIso = new Date(`${addDays(d, 1)}T${cutoff}:00+09:00`).toISOString();
    const { data } = await supabase.from("check_nominations").select("cast_id, ended_at, checks!inner(started_at, status, store_id, seats(name))")
      .eq("is_dohan", true).eq("checks.store_id", storeId).neq("checks.status", "void").gte("checks.started_at", startIso).lt("checks.started_at", endIso);
    type Row = { cast_id: string; ended_at: string | null; checks: { status: string; seats: { name: string } | { name: string }[] | null } | { status: string; seats: { name: string } | { name: string }[] | null }[] | null };
    setDohanSeats(dohanSeatsOf(((data ?? []) as Row[]).map((r) => { const ck = Array.isArray(r.checks) ? r.checks[0] : r.checks; const st = ck ? (Array.isArray(ck.seats) ? ck.seats[0] : ck.seats) : null; return { cast_id: r.cast_id, seat_name: st?.name ?? null, ended_at: r.ended_at, check_status: ck?.status ?? null }; })));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cutoff, storeId]);
  useEffect(() => { void loadDohan(attDate); }, [attDate, loadDohan]);
  useLiveReload(() => { void loadDohan(attDate); }); // 伝票側の変更（同伴 ON／OFF）に追随

  // ★裁定589-c・590 Q6／Q7（12/7 夜・R2a）: 確定はいつの分でも本人に見える（0277）＝知らせの柵（castSeesDay・isUnpublishedDay）と、確定の時に聞く窓（束 H）と、赤い帯は外した。
  //   確定＝1 回の操作（ボタン 1 回）で確定した行を人ごとに 1 通（notifyConfirmed・日を並べる・LINE の種類は「シフトの確定」）。外し・時刻の変更は確定の行ならいつも（店の仮を外した時は送らない）。
  async function decide(wishId: string, accept: boolean) {
    setMsg(null);
    const { data: sid, error } = await supabase.rpc("shift_wish_decide", { p_wish_id: wishId, p_accept: accept });
    // ★裁定345: shift_cast_confirm OFF の店は「採用＝確定」＝採用で生成された shift（planned）をその場で shift_confirm_bulk（1 件）。RPC 不触・audit は既存 2 本
    let fixErr: string | null = null;
    if (!error && accept && typeof sid === "string") { // ★裁定380: 希望どおり採用＝即確定（店設定に依らない）
      const { error: e2 } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: [sid] });
      if (e2) fixErr = bulkErrJa(e2.message);
      else { const w = wishes.find((x) => x.id === wishId); if (w) void notifyConfirmed(supabase, [{ id: sid, cast_id: w.cast_id, date: w.date, start_hm: w.start_hm, end_hm: w.end_hm }]); } // ★便 ON-3 ★裁定589-c: 確定＝本人へ 1 通
    }
    // B-5②: 採用は RPC 二層目でも closed day 拒否（raise=ロールバックで wish は pending 維持・見送りは可＝非対称）
    setMsg(error
      ? (accept && error.message.includes("closed day")
          ? "この希望日は定休日に設定されています。採用できません（見送りは可能です）"
          : rpcErrJa(error.message))
      : accept ? (fixErr ? `採用しましたが確定に失敗: ${fixErr}` : "希望どおり採用し確定しました（本人に通知）") : "見送りました");
    await load();
  }
  // ★N4（対応表 H19・B層＝器あり UI なし）: 希望の一括承認＝**新 RPC は作らない**。表示中の pending 希望を
  //   1件ずつ shift_wish_decide(accept) で順に発行するループ（定休日の希望は RPC が 'closed day' で拒否するため
  //   事前に除外＝行の「希望通り承認」と同じ disabled 規則）。途中失敗は件数で報告し、残りは続行する。
  async function approveAllWishes(ids: string[]) {
    if (ids.length === 0) return;
    if (!confirm(`表示中の希望 ${ids.length}件を希望どおり一括採用（即確定）しますか？`)) return; // ★裁定380
    setMsg(null);
    let ok = 0; const errs: string[] = []; const sidOf = new Map<string, string>(); // wish id → 採用でできた shift id
    for (const id of ids) {
      const { data: sid, error } = await supabase.rpc("shift_wish_decide", { p_wish_id: id, p_accept: true });
      if (error) errs.push(rpcErrJa(error.message)); else { ok++; if (typeof sid === "string") sidOf.set(id, sid); }
    }
    let fixed = 0; let fixErr: string | null = null; const fixedSids = new Set<string>();
    for (const chunk of chunkOf([...sidOf.values()], 62)) {
      const { data: n, error } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: chunk });
      if (error) { fixErr = bulkErrJa(error.message); break; }
      fixed += Number(n ?? chunk.length); for (const s of chunk) fixedSids.add(s);
    }
    // ★裁定589-c・590 Q7: 確定できた分を人ごとに 1 通（旧＝1 行 1 通・確定に失敗した塊があると 1 通も送らなかった）
    const done = wishes.filter((w) => fixedSids.has(sidOf.get(w.id) ?? "")).map((w) => ({ id: sidOf.get(w.id) ?? null, cast_id: w.cast_id, date: w.date, start_hm: w.start_hm, end_hm: w.end_hm }));
    const r = done.length > 0 ? await notifyConfirmed(supabase, done) : { sent: 0, failed: [] as string[], lineFailed: 0 };
    const lineNote = lineFailedNoteOf(r.lineFailed); // ★門 17（300）: LINE が送れなかった人がいる時だけ 1 行
    setMsg(errs.length === 0 && !fixErr ? `${ok}件を希望どおり採用し確定しました（${r.sent} 人に通知${r.failed.length ? `・失敗 ${r.failed.length}` : ""}）${lineNote ? `・${lineNote}` : ""}`
      : `${ok}件を採用（確定 ${fixed}件）${errs.length > 0 ? `・${errs.length}件は失敗（${errs[0]}）` : ""}${fixErr ? `・確定に失敗: ${fixErr}` : ""}`); // ★裁定380
    await load();
  }
  // ★便 ON-3（0176 ★3 I-4）: 連絡を確認済みに（attendance_ack＝owner／自店 manager／staff・二重は no-op）
  async function ackReport(attId: string) {
    setMsg(null);
    const { error } = await supabase.rpc("attendance_ack", { p_attendance_id: attId });
    if (error) setMsg(rpcErrJaCommon(error.message));
    await loadAtt(attDate);
  }
  const contactsOf = (castId: string, date: string) => contacts.filter((c) => c.cast_id === castId && c.biz_date === date);
  // ★裁定590 Q14（12/7 夜・R2a）: 催促（remindOne・sendRemindAll＝未提出の人へのお願い）は外した＝期間が無いと「何の分を出していないか」が決まらない

  // ★N4（対応表 H30・B層）: shift_remove（0103 裁定D）の UI 結線＝計画中／確認待ちの行を個別削除。
  //   confirmed で出勤記録がある日は RPC が 'has attendance' で拒否。wish 由来の行は wish が pending に戻る（RPC 側）。
  // ★2026-11-22（相談役 19:40 の 1-b）: 臨時休業にするときにその日のシフトを外す＝今ある shift_remove を 1 人ずつ・確定を外した人には今の shift_removed の知らせ（removeShift と同じ決まり）
  async function removeShiftsOn(ymd: string): Promise<{ removed: number; failed: number }> {
    let removed = 0, failed = 0;
    for (const s of shiftsOn(ymd)) {
      const { error } = await supabase.rpc("shift_remove", { p_id: s.id });
      if (error) { failed++; continue; }
      removed++;
      if (s.status === "confirmed") void notifyCast(supabase, { castId: s.cast_id, kind: "shift_removed", body: shiftRemovedBody(s.date, s.start_hm, s.end_hm), ref: notifRefOf("shifts", s.id) }); // ★裁定590 Q6: 確定の行ならいつも
    }
    return { removed, failed };
  }
  async function removeShift(s: Shift) {
    // ★裁定569（足す 2）→★裁定589-a: 本人に見えている行（確定・確認待ち・今日より前の店の仮）を外すときは「本人の画面からも消えます」
    const seen = s.status === "proposed" || s.status === "confirmed" || s.date < bizToday;
    if (!confirm(`${castName(s.cast_id)} ${s.date} ${fmtWin(s.start_hm, s.end_hm)} のシフトを削除しますか？${s.wish_id ? "（元の希望は「キャスト希望」に戻ります）" : ""}${seen ? "本人の画面からも消えます。" : ""}`)) return;
    setMsg(null);
    const { error } = await supabase.rpc("shift_remove", { p_id: s.id });
    if (!error && s.status === "confirmed") void notifyCast(supabase, { castId: s.cast_id, kind: "shift_removed", body: shiftRemovedBody(s.date, s.start_hm, s.end_hm), ref: notifRefOf("shifts", s.id) }); // ★便 ON-3（0176 ★5 (d)）: 確定シフトの外し＝本人へ通知 ★裁定590 Q6: いつも
    setMsg(error
      ? (error.message.includes("has punch") ? "出勤の打刻があるので外せません。終わりの時刻は直せます。" /* ★V（相談役 12/18 15:22 の 1）: 0356 の断り＝打刻の後は外せない */ : error.message.includes("has attendance") ? "出勤・当欠・遅刻の記録がある日のシフトは外せません" /* ★r3 351（12/8 の決め）: 本人が当欠・遅刻を連絡した日も勤怠の行ができて断られる＝字を今の動きに */ : `削除に失敗: ${rpcErrJa(error.message)}`)
      : s.wish_id ? "シフトを削除し、希望をキャスト希望へ戻しました" : "シフトを削除しました");
    await load();
  }


  async function confirmShift(s: Shift) {
    setMsg(null);
    // B-5②: update 経路（date 不変でも RPC が p_date を再検証＝作成後に定休日化された場合はここで拒否される）
    const { error } = await supabase.rpc("shift_set", {
      p_id: s.id, p_cast_id: s.cast_id, p_date: s.date, p_start_hm: s.start_hm, p_end_hm: s.end_hm, p_status: "confirmed",
    });
    const nr = error ? null : await notifyConfirmed(supabase, [s]); // ★便 ON-3: 確定＝本人へ通知 ★裁定589-c: いつも ★門 17（300）: 送れたかを待って字に出す
    const lineNote = lineFailedNoteOf(nr?.lineFailed ?? 0);
    setMsg(error ? `${PROXY_CONFIRM_LABEL}に失敗: ${rpcErrJa(error.message)}` : `${PROXY_CONFIRM_LABEL}しました${lineNote ? `・${lineNote}` : ""}`); // ★裁定345: 「承認」→「代行確定」
    await load();
  }

  // ★DP3 P2（裁定 DP3-③）: 勤務時間の調整。**新しい RPC は作らない**＝既存 `shift_set` の update 経路
  //   （`confirmShift` と同じ6引数・同じ順序）に、開始/終了だけ差し替えた値を渡す。
  //   ★status は**現在値を据え置く**（調整で予定→確定へ勝手に昇格させない）。
  //   ★定休日の事前ブロックも `addShift` と同じ規則（二層目は RPC 'closed day'）。
  async function adjustShift(next: "keep" | "confirm" | "sendback" = "keep") { // ★裁定380: keep＝確定済みの時間だけ／confirm＝調整して確定／sendback＝調整して送り返す（planned→shift_propose）
    if (!adjTarget) return;
    setMsg(null);
    // ★裁定318（便 X-9-2）: 検証は正規化後（開始 0〜23 時・終了 0〜47 時）
    const st = normalizeHHMM(aStart, 23), en = normalizeHHMM(aEnd);
    if (!st || !en) { setMsg(HM_FORMAT_ERR); return; }
    if (shiftHoursStatus(adjTarget.date, st, en, bhRows).status === "closed") { setMsg("選択された日は定休日です"); return; }
    const { error } = await supabase.rpc("shift_set", {
      p_id: adjTarget.id, p_cast_id: adjTarget.cast_id, p_date: adjTarget.date, p_start_hm: st, p_end_hm: en,
      p_status: next === "confirm" ? "confirmed" : next === "sendback" ? "planned" : adjTarget.status,
    });
    let e3: string | null = null;
    if (!error && next === "sendback") { const { error: eP } = await supabase.rpc("shift_propose", { p_shift_ids: [adjTarget.id] }); if (eP) e3 = rpcErrJa(eP.message); }
    if (!error && !e3) { // ★便 ON-3（0176 ★5 (d)）: 確定＝確定の知らせ・送り返し＝確認のお願い・確定済みの時間変更＝変更（★裁定590 Q6: 確定の行ならいつも）
      if (next === "confirm") void notifyConfirmed(supabase, [{ id: adjTarget.id, cast_id: adjTarget.cast_id, date: adjTarget.date, start_hm: st, end_hm: en }]);
      else if (next === "sendback") void notifyCast(supabase, { castId: adjTarget.cast_id, kind: "shift_proposed", body: shiftProposedBody(adjTarget.date, st, en), ref: notifRefOf("shifts", adjTarget.id) });
      else if (adjTarget.status === "confirmed" && (adjTarget.start_hm !== st || adjTarget.end_hm !== en)) void notifyCast(supabase, { castId: adjTarget.cast_id, kind: "shift_changed", body: shiftChangedBody(adjTarget.date, { start: adjTarget.start_hm, end: adjTarget.end_hm }, { start: st, end: en }), ref: notifRefOf("shifts", adjTarget.id) });
    }
    setMsg(error ? `勤務時間の調整に失敗: ${rpcErrJa(error.message)}` : e3 ? `調整しましたが送り返しに失敗: ${e3}`
      : next === "confirm" ? "調整して確定しました（本人に通知）" : next === "sendback" ? "調整してキャストへ送り返しました（確認待ち）" : "勤務時間を調整しました");
    if (!error && !e3) setAdjTarget(null);
    await load();
  }
  // ★裁定380（GV-B W-9）: 希望の調整＝採用（shift_wish_decide）→生成 shift の時間を shift_set →「調整して確定」は confirmed／「調整して送り返す」は planned→shift_propose（キャスト確認待ち）
  async function adjustWish(sendBack: boolean) {
    if (!adjWish || wBusy) return;
    setMsg(null);
    const st = normalizeHHMM(wStart, 23), en = normalizeHHMM(wEnd);
    if (!st || !en) { setMsg(HM_FORMAT_ERR); return; }
    if (shiftHoursStatus(adjWish.date, st, en, bhRows).status === "closed") { setMsg("選択された日は定休日です"); return; }
    setWBusy(true);
    const { data: sid, error } = await supabase.rpc("shift_wish_decide", { p_wish_id: adjWish.id, p_accept: true });
    if (error || typeof sid !== "string") {
      setWBusy(false);
      setMsg(error ? (error.message.includes("closed day") ? "この希望日は定休日に設定されています。採用できません（見送りは可能です）" : rpcErrJa(error.message)) : "採用に失敗しました");
      await load(); return;
    }
    const { error: e2 } = await supabase.rpc("shift_set", { p_id: sid, p_cast_id: adjWish.cast_id, p_date: adjWish.date, p_start_hm: st, p_end_hm: en, p_status: sendBack ? "planned" : "confirmed" });
    let e3: string | null = null;
    if (!e2 && sendBack) { const { error: eP } = await supabase.rpc("shift_propose", { p_shift_ids: [sid] }); if (eP) e3 = rpcErrJa(eP.message); }
    if (!e2 && !e3) { // ★便 ON-3 ★裁定589-c: 確定＝確定の知らせ（いつも）・送り返し＝確認のお願い
      if (sendBack) void notifyCast(supabase, { castId: adjWish.cast_id, kind: "shift_proposed", body: shiftProposedBody(adjWish.date, st, en), ref: notifRefOf("shifts", sid) });
      else void notifyConfirmed(supabase, [{ id: sid, cast_id: adjWish.cast_id, date: adjWish.date, start_hm: st, end_hm: en }]);
    }
    setWBusy(false);
    setMsg(e2 ? `採用しましたが時間の調整に失敗: ${rpcErrJa(e2.message)}` : e3 ? `調整しましたが送り返しに失敗: ${e3}` : sendBack ? "調整してキャストへ送り返しました（確認待ち）" : "調整して確定しました（本人に通知）");
    if (!e2 && !e3) setAdjWish(null);
    await load();
  }

  // ★0125（裁定112-A）: isClosedDate（autoAssign へ渡していた定休日判定）は自動配置 UI 撤去で削除。
  // ★裁定589・590 Q8（12/7 夜・R2a）: 期間の作成・削除・状態の変更（savePeriod／removePeriod／setPeriodStatus）・公開（publishPeriod）・公開済みの締切の延長（savePublishedDeadline＝裁定574）は外した

  // ★0125（裁定112-A）: 自動配置（runPreview/applyAuto/clearAuto）と配置ルール保存（saveRules）は
  //   UI ごと撤去。RPC（shift_auto_apply/shift_auto_clear/shift_rules_set）と純関数 autoAssign・
  //   shift_rules 器は残置＝器の削除可否は launch 後の別起票で再評価（設計書 §5）。

  // ★SD V2-2: 一括/行単位の「キャスト確認へ」＝shift_propose（V1 検証済みの引数形と一字一致）。
  async function proposeShifts(ids: string[]) {
    if (ids.length === 0) return;
    setMsg(null);
    const { data: n, error } = await supabase.rpc("shift_propose", { p_shift_ids: ids });
    if (!error) for (const s of shifts.filter((x) => ids.includes(x.id))) await notifyCast(supabase, { castId: s.cast_id, kind: "shift_proposed", body: shiftProposedBody(s.date, s.start_hm, s.end_hm), ref: notifRefOf("shifts", s.id) }); // ★便 ON-3（0176 ★5 (d)）: 送り返し＝確認のお願い
    setMsg(error ? `確認依頼に失敗: ${rpcErrJa(error.message)}` : `${n}件をキャスト確認へ送りました`);
    await load();
  }

  // ★0126（裁定114）: 承認待ちタブの一括確定＝shift_confirm_bulk（planned/proposed→confirmed・RPC 上限62）。
  //   ★裁定245-3（2026-09-11）: client で 62 件ずつ分割して順に呼ぶ（事前の 62 件超ブロックは撤去）。途中失敗は
  //   「n／m 件確定・残りは再試行」で停止し、確定済み分は戻さない（RPC は塊ごとに原子的＝失敗した塊は無変更）。
  const bulkErrJa = (m: string) => (m.includes("bad rows") || m.includes("concurrent change") ? "他の操作と競合しました。最新状態を確認してください" : rpcErrJa(m));
  async function confirmBulkShifts(ids: string[]) {
    if (ids.length === 0) return;
    if (!confirm(`確認待ちの ${ids.length}件をまとめて採用・確定しますか？`)) return; // ★便 M-12 ②（裁定345／380 の文言を統一）
    setMsg(null);
    let done = 0; const fixedIds = new Set<string>();
    let failMsg: string | null = null;
    for (const chunk of chunkOf(ids, 62)) {
      const { data: n, error } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: chunk });
      if (error) { failMsg = bulkErrJa(error.message); break; }
      done += Number(n ?? chunk.length); for (const id of chunk) fixedIds.add(id);
    }
    // ★裁定589-c・590 Q7（12/7 夜・R2a）: 確定できた塊の分を人ごとに 1 通（旧＝1 行 1 通・途中で止まった時は 1 通も送らなかった）
    const r = fixedIds.size > 0 ? await notifyConfirmed(supabase, shifts.filter((x) => fixedIds.has(x.id) && x.status !== "confirmed")) : { sent: 0, failed: [] as string[], lineFailed: 0 };
    const sentText = `（${r.sent} 人に通知${r.failed.length ? `・失敗 ${r.failed.length}` : ""}）${lineFailedNoteOf(r.lineFailed) ? `・${lineFailedNoteOf(r.lineFailed)}` : ""}`; // ★門 17（300）
    setMsg(failMsg ? `${done}／${ids.length}件${PROXY_CONFIRM_LABEL}${sentText}・残りは再試行してください（${failMsg}）` : `${done}件を${PROXY_CONFIRM_LABEL}しました${sentText}`); // ★裁定345
    await load();
  }
  // ★裁定245-2: 承認待ちの行「確定」＝shift_confirm_bulk を 1 件で（planned／proposed とも・キャスト確認の有無に依らない）
  async function confirmOne(id: string) {
    setMsg(null);
    const { error } = await supabase.rpc("shift_confirm_bulk", { p_shift_ids: [id] });
    if (!error) { const s = shifts.find((x) => x.id === id); if (s) void notifyConfirmed(supabase, [s]); } // ★便 ON-3 ★裁定589-c: 確定＝本人へ 1 通（いつも）
    setMsg(error ? `${PROXY_CONFIRM_LABEL}に失敗: ${bulkErrJa(error.message)}` : `${PROXY_CONFIRM_LABEL}しました（本人に通知）`); // ★裁定345
    await load();
  }

  // ★SD V2-2: 差し戻し（proposed→planned）＝設計書 §3「shift_set の status 再送で可（新 RPC 不要）」。
  //   時刻・日付は現在値を据え置き、status だけ planned で再送する。
  async function demoteShift(s: Shift) {
    setMsg(null);
    const { error } = await supabase.rpc("shift_set", {
      p_id: s.id, p_cast_id: s.cast_id, p_date: s.date, p_start_hm: s.start_hm, p_end_hm: s.end_hm, p_status: "planned",
    });
    setMsg(error ? `差し戻しに失敗: ${rpcErrJa(error.message)}` : "予定に差し戻しました");
    await load();
  }

  async function setAtt(castId: string, status: string) {
    if (!status) return;
    setMsg(null);
    const keep = keepReportArgsOf(attOf(castId, attDate), status);
    const { error } = await supabase.rpc("attendance_set", {
      p_cast_id: castId, p_date: attDate, p_status: status, ...keep, // ★便 X13-H H-17: 本人の連絡（見込み・理由）を残して記録
    });
    // ★便 ON-3（0176 ★3 I-4）: 店が遅刻／当欠を記録＝履歴に 1 行（source 'store'・失敗しても記録は止めない）
    if (!error && (status === "late" || status === "absent")) { const { error: eC } = await supabase.rpc("attendance_contact_log", { p_cast_id: castId, p_biz_date: attDate, p_kind: status, p_eta: keep.p_eta, p_reason: keep.p_reason }); if (eC) console.error(`attendance_contact_log: ${eC.message}`); }
    setMsg(error ? rpcErrJaCommon(error.message) : null);
    await loadAtt(attDate);
    // ★便 X13-H H-16（裁定410）: 遅刻／当欠を記録したら、委託キャストにだけ罰金ダイアログ（雇用・早退・キオスク・/mine には出さない・精算調整 OFF の店は出さない）
    if (!error && (status === "late" || status === "absent") && penaltiesOn && attDate === todayDate && casts.find((c) => c.id === castId)?.employment !== "雇用") {
      const sh = shifts.find((x) => x.cast_id === castId && x.date === attDate) ?? null;
      setPenaltyDlg({ castId, target: status, shiftId: sh ? sh.id : null });
    }
    // ★便 AY1（2026-09-24・裁定291 追補1 A-3）: 出勤区分（出勤・遅刻・同伴）を記録できたら in 打刻も残す（punch_proxy 'in'＝時刻は RPC の now()）。
    //   同営業日に in が既にあれば呼ばない（punch_proxy は盲目記録＝in-in を拒まないため UI で止める）・休み／当欠は呼ばない・区分の変更で増やさない。
    //   失敗しても attendance は戻さない（区分の記録は成立・打刻だけ失敗＝裁定281 の型で同じ枠に警告）。
    if (!error && proxyPunchOn && punchInAfterAtt({ status, hasIn: !!punchIO.get(castId)?.inHm })) { // ★0164（便 W5-2b）: 代行 OFF の店は in 打刻を残さない（区分の記録だけ）
      const { error: pe } = await supabase.rpc("punch_proxy", { p_cast_id: castId, p_type: "in", p_note: null });
      if (pe) setMsg(`出勤区分は記録しました。出勤の打刻に失敗: ${rpcErrJa(pe.message)}`);
      if (!pe && mig0198On() && attDate === todayDate) setDayDedAfter({ castId }); // ★0198（裁定461 ①・M-120）: 代行の出勤の直後＝今日の控除のチェック群（店の人が本人に聞いて付ける・省略可）
      setPunchTick((v) => v + 1);
    }
  }

  // E8-4 #3（mig0095）: 5引数＝時間帯バンドの upsert（同 store/dow/from_min は置換・交差は RPC 'overlap' 拒否）
  async function saveNeed(dow: number, required: number, fromMin: number, toMin: number, okMsg?: string) {
    setMsg(null);
    if (closedDows.has(dow) && required > 0) { setMsg("定休日の曜日は必要人数を 0 のままにします（営業時間の設定で定休日を外すと入力できます）"); return false; } // ★便 NR-1 B②
    const { error } = await supabase.rpc("set_staffing_need", {
      p_store_id: storeId, p_dow: dow, p_required: required, p_from_min: fromMin, p_to_min: toMin,
    });
    setMsg(error ? rpcErrJa(error.message) : okMsg ?? null);
    await load();
    return !error;
  }

  // E8-4 #3（mig0095）: バンド削除（staffing_need_remove・(store_id, dow, from_min) で特定）
  async function removeNeed(dow: number, fromMin: number, label: string) {
    if (!confirm(`${DOW[dow]}曜の「${label}」の必要人数設定を削除しますか？`)) return;
    setMsg(null);
    const { error } = await supabase.rpc("staffing_need_remove", { p_store_id: storeId, p_dow: dow, p_from_min: fromMin });
    setMsg(error ? rpcErrJa(error.message) : "時間帯を削除しました");
    await load();
  }

  // E8-4 #3: バンド追加（終日=0〜1440・時刻は HH:MM。検証の正は RPC＝ここは NaN の素通り防止のみ）
  async function addNeed() {
    // ★裁定318（便 X-9-2）: 検証は正規化後（HHMM／HH:MM／H:MM／HH）
    const nf = nAllDay ? "00:00" : normalizeHHMM(nFrom), nt = nAllDay ? "24:00" : normalizeHHMM(nTo);
    if (!nf || !nt) { setMsg(HM_FORMAT_ERR); return; }
    const from = nAllDay ? 0 : hm2min(nf);
    const to = nAllDay ? 1440 : hm2min(nt);
    const ok = await saveNeed(nDow, nReq, from, to, "時間帯を追加しました");
    if (ok) setNAllDay(false);
  }

  // E8-4 #10: 表示中の確定シフト一覧を CSV 出力（client 生成・BOM 付き UTF-8＝Excel 文字化け対策）。
  //   列は画面と同じ＋登録者（created_by→users.name）。金額列なし＝閲覧できる人がそのまま持ち出せる範囲のみ。
  // ★191（12/8）: 確定シフトの「表で見る」と CSV はカレンダーと同じ＝確定だけ・表示月の中だけ（読みは今日〜今日+13 日も含むので、ここで絞る）
  const rosterRows = shifts.filter((s) => s.status === "confirmed" && s.date.slice(0, 7) === month);
  function exportShiftsCsv() {
    const head = ["日付", "曜日", "キャスト", "開始", "終了", "状態", "登録者"];
    const lines = rosterRows.map((s) => [
      s.date, DOW[dowOf(s.date)], castName(s.cast_id), s.start_hm, s.end_hm,
      SHIFT_ST_LABEL[s.status] ?? s.status, userNames.get(s.created_by) ?? "", // ★SD V2-2: 3値化
    ]);
    const csv = [head, ...lines]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `nox_shifts_${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // B-5②: 新規シフトフォームの営業時間判定（date 直＝cutoff 変換なし・予約用とは別関数）
  const closedOf = (date: string, startHm: string, endHm: string) =>
    shiftHoursStatus(date, startHm, endHm, bhRows).status === "closed";

  // ── 段S-1 派生値（すべて既存 shifts / staffing_needs の client 再形＝新規取得なし）──
  //   E8-4 #2（mig0095）: 必要人数は曜日×時間帯バンド。バンド充足＝「当該時間帯に交差するシフト数 ÷ required」。
  //   交差は半開区間 [hm2min(start), hm2min(end)) × [from_min, to_min)＝RPC の overlap 判定と同式。
  //   シフト終了は 47:59 まで（30時間制）だがバンド上限 1440 との交差はそのまま成立する。
  // ★SC-7（裁定53'）: 過去日（営業日の今日より前）。日セルを減光して未来日の赤を前に出す。
  //   ★色は「消さない」＝過ぎた日の不足も履歴として読める（彩度だけ落とす＝CSS 側 .nox-cald.past）。
  const isPast = (ymd: string) => ymd < bizToday;
  // ★D-15（不具合修正）: 月移動で選択日が表示月の外に出たら、日詳細は空状態に戻す。
  //   （従来は selDate が前月のまま残り、見えているカレンダーと中身が食い違っていた）
  //   ★SC-8 ③: 3面とも日詳細がモーダルになり、表示条件に selInMonth を入れて「月外なら開かない」
  //     形へ揃った。月外用の空状態の文言は出す場所が無くなったので定数ごと削除した。
  const selInMonth = selDate.startsWith(month);

  // ★SC-7（裁定51'）: 帯が「終日1本のみ」＝時間帯別の粒度が元データに無い状態。
  //   このとき帯グラフは常に「終日 N/M」の1行しか出せず、**何時が足りないかは分からない**
  //   （表示を厚くしても解決しない＝案2 不採用の理由）。正直に「未設定」と言って設定面へ送る。
  const onlyAllDay = (bs: BandStat[]) => bs.length === 1 && bs[0].from_min === 0 && bs[0].to_min === 1440;
  // 必要人数セクションへ移動（タブを切り替えてから同 id 要素へスクロール）。
  //   ★products-board の highlightId と同じ流儀（scrollIntoView・smooth/center）。
  //   タブ切替は state 更新＝描画後にしかスクロールできないため、次フレームで実行する。
  const gotoNeeds = () => {
    // ★SC-8 ③-0: タブを跨ぐ前に日詳細を閉じる（開いたまま別の面へ行く経路を構造的に潰す）。
    setDayModal("");
    // ★シフトの便 3（相談役 12/21 夜の 3）: 必要人数のカードはシフトの中の窓（/master へは動かさない）＝タブは変えずに窓を開く
    setNeedsOpen(true);
  };

  const shiftsOn = (ymd: string) => shifts.filter((s) => s.date === ymd);
  const bandStatsOf = (ymd: string): BandStat[] => {
    if (isClosedDay(ymd)) return []; // ★2026-11-22（相談役 14:10 の 3）: 休みの日（定休・臨時休業）は時間帯の帯を出さない（臨時休業の日に「0/3 不足」が残っていた）
    const list = shiftsOn(ymd);
    // ★裁定590 Q9（12/7 夜・R2a）: 期間だけの必要人数（shift_period_needs）の優先は外した＝店の曜日・時間帯（staffing_needs）と特別営業日だけ
    return needRowsForDayOf(ymd, needs, needOverrides, specialDays).map((n) => { // ★シフトの便 1: 0351 の日ごとの上書き（行が無い日は今と同じ曜日の行） // ★2026-11-22（裁定478）: 臨時営業の日は選んだ曜日の必要人数
      const assigned = list.filter((s) => hm2min(s.start_hm) < n.to_min && n.from_min < hm2min(s.end_hm)).length;
      return { ...n, assigned, fill: fillOf(assigned, n.required) };
    });
  };
  // 日単位の状態＝バンドの最悪値。required はピーク（max）・shortage は最悪バンドの不足数（合算だと
  // 同じキャストの跨ぎ勤務を二重計上するため合算しない）。
  //
  // ★SC-2（裁定44）: **充足の母数は全 status**（planned/proposed/confirmed を数える）＝`assigned` は
  //   list.length のまま（bandStatsOf も status で絞っていない）＝ここは元から満たしており不変。
  //   変えたのは**内訳**で、旧 `planned = 全件 − confirmed`（proposed を planned に合算していた）を
  //   **confirmed / proposed / planned の3値**に割った（合計だけ見せて中身を隠さない）。
  // ★`over` = 余剰コマ数（assigned − required の正の分）。required が 0（未設定）の日は余剰にしない
  //   ＝必要人数を決めていない日に「余っている」と言えないため。
  // ★`fill`（fillOf/worstFill の4値 none/ok/warn/ng）は**1文字も変えていない**＝既存の色分けと
  //   「人員不足日」の集計はそのまま動く。余剰は fill とは別の軸として持つ（裁定B＝灰で示す）。
  // ★裁定245-6: シフト追加モーダルへ渡す日別配置数（全 status・本体 shifts の再形＝新規取得なし）
  const assignedByDate: Record<string, number> = {};
  for (const s of shifts) assignedByDate[s.date] = (assignedByDate[s.date] ?? 0) + 1;
  const dayStat = (ymd: string) => {
    const list = shiftsOn(ymd);
    const confirmed = list.filter((s) => s.status === "confirmed").length;
    const proposed = list.filter((s) => s.status === "proposed").length;
    if (isClosedDay(ymd)) return { assigned: list.length, confirmed, proposed, planned: list.length - confirmed - proposed, required: 0, shortage: 0, over: 0, fill: "none" as const }; // ★便 NR-1 B①: 定休日＝必要 0・不足なし
    const bs = bandStatsOf(ymd);
    const required = bs.reduce((m, b) => Math.max(m, b.required), 0);
    const shortage = bs.reduce((m, b) => Math.max(m, Math.max(0, b.required - b.assigned)), 0);
    const over = required > 0 ? Math.max(0, list.length - required) : 0;
    return {
      assigned: list.length, confirmed, proposed, planned: list.length - confirmed - proposed,
      required, shortage, over, fill: worstFill(bs.map((b) => b.fill)),
    };
  };

  // 月グリッド（前後の空白セル込み・7列）
  const [my, mm] = month.split("-").map(Number);
  const monthDays = daysInMonthOf(month);
  const leadBlanks = new Date(Date.UTC(my, mm - 1, 1)).getUTCDay();
  const calCells: (string | null)[] = [
    ...Array.from({ length: leadBlanks }, () => null),
    ...Array.from({ length: monthDays }, (_, i) => `${month}-${pad2(i + 1)}`),
  ];
  // ★306-1／306-2: 月 state は URL クエリ ?ym=YYYY-MM と同期（前月／翌月／今月は MonthNav・shiftMonth は撤去）
  useYmQuery(month, setMonth);

  // 段S-2: 日→予想人件費。★日ごとに1回だけ計算して KPI・カレンダー・日詳細で使い回す
  //   （表示のたびに再計算しない・SELECT は loadComps の2本きり）。manager 未満は空 Map＝どこにも出ない。
  const fcByDate = useMemo(() => {
    const m = new Map<string, DayForecast>();
    if (!canSeeLabor) return m; // ★M-172
    const byDate = new Map<string, Shift[]>();
    for (const s of shifts) {
      const list = byDate.get(s.date);
      if (list) list.push(s); else byDate.set(s.date, [s]);
    }
    for (const [date, list] of byDate) {
      if (closedDows.has(dowOf(date))) continue; // ★便 NR-1 B①: 定休日の行は予想人件費に入れない
      // status（confirmed/planned）は金額に影響しない＝両方渡す（設計§2）
      m.set(date, forecastDay(list.map((x) => ({ castId: x.cast_id, startHm: x.start_hm, endHm: x.end_hm })), comps));
    }
    return m;
  }, [shifts, comps, canSeeLabor, bhRows]); // eslint-disable-line react-hooks/exhaustive-deps -- closedDows は bhRows から毎描画で作る（★便 NR-1）
  const fcOf = (ymd: string) => fcByDate.get(ymd);
  const yen = (n: number) => "¥" + n.toLocaleString();

  // 「今日」の KPI（段S-2 で予想人件費を5枚目に追加）
  // ★SC-7（裁定50'）: 今日タブ上部の直近7日ストリップ。**今日を含む未来7日**（過去日は出さない）。
  //   ★データは既存の dayStat / fcOf で足りる（裁定54 で load() の to を今日+6日まで伸ばしたため、
  //     月末を跨いでも assigned が欠けない）。新しい取得は増やしていない。
  const stripDays = Array.from({ length: 7 }, (_, i) => addDays(bizToday, i));

  // ★SC-8 ⑦: 以下4本の基準日は bizToday ではなく **todayDate**（ストリップの選択日）。
  //   名前は据え置き（今日タブ専用の派生値という意味で today 接頭辞を残す）。
  //   ★「未承認」だけは wishes.length＝全期間の pending 件数で、日付軸を持たないため追従させない。
  const todayStat = dayStat(todayDate);
  const todayFc = fcOf(todayDate);
  const fillRate = todayStat.required > 0 ? Math.round((todayStat.assigned / todayStat.required) * 100) : null;
  const shortage = todayStat.shortage; // E8-4 #2: 最悪バンドの不足数（バンド化に追随）
  const todayBands = bandStatsOf(todayDate);
  // ★SC-8 ⑦: タブ名は選択日に追従（key "today" は据え置き＝裁定44）。
  // ★裁定589（12/7 夜・R2a）: 期間の進行の帯・期間の地色・期間ごとの段の切替（②③④・確定シフト）・期間の札は外した＝期間が無い。
  const [openSubmitCast, setOpenSubmitCast] = useState<string | null>(null); // ★B2-3: 提出一覧で開いているキャスト
  // ★裁定589（12/7 夜・R2a）: 提出一覧の範囲＝表示の月（月の初日〜末日）。旧＝募集中の期間ごと
  const monthRange = { start_date: `${month}-01`, end_date: monthLastDayOf(month) };
  const submissionOf = (p: { start_date: string; end_date: string }) => {
    const ws = wishAll.filter((w) => w.date >= p.start_date && w.date <= p.end_date && w.status !== "withdrawn");
    const by = new Map<string, Wish[]>(); for (const w of ws) (by.get(w.cast_id) ?? by.set(w.cast_id, []).get(w.cast_id)!).push(w);
    const ids = casts.map((c) => c.id);
    // ★下書き 12/10（食い違い 200・相談役 12/10 の決め (A)）: 休み希望だけの人（本人の方式か店の既定で off_only）は、希望が無くても「未提出」に数えない＝「休みの希望なし」の欄へ。出勤の希望を出す人の数え方は今のまま（画面の中だけ）
    const sm = storeSj?.shift_request_mode; const storeMode = sm === "off_only" || sm === "store" ? sm : "shift";
    const offOnly = (id: string) => resolveWishMode(casts.find((c) => c.id === id)?.shift_request_mode, storeMode) === "off_only";
    return {
      done: ids.filter((id) => by.has(id)).map((id) => { const list = by.get(id) ?? []; return { id, name: castName(id), work: list.filter((w) => (w.kind ?? "work") === "work").length, off: list.filter((w) => w.kind === "off").length, last: list.map((w) => w.created_at ?? "").sort().pop() ?? "" }; }),
      not: ids.filter((id) => !by.has(id) && !offOnly(id)).map((id) => ({ id, name: castName(id) })),
      noOff: ids.filter((id) => !by.has(id) && offOnly(id)).map((id) => ({ id, name: castName(id) })),
      pending: ws.filter((w) => w.status === "pending").length,
    };
  };
  // ★裁定590 Q9（12/7 夜・R2a）: これから 14 日（今日から）の不足日＝旧 ④ の「不足日」（期間ごと）を配置の上へ。数え方は月カレンダーの地色と同じ dayStat（定休日・臨時休業は必要 0＝数えない）
  const shortAhead = shortDaysAheadOf(bizToday, dayStat);
  const goPlaceDay = (ymd: string) => { setFixOpen(true); setSelDate(ymd); setMonth(ymd.slice(0, 7)); setTab("queue"); setDayModal("calendar"); };
  const tdLabel = todayDate === bizToday ? "今日"
    : todayDate === addDays(bizToday, 1) ? "明日"
    : todayDate === addDays(bizToday, 2) ? "明後日"
    : `${Number(todayDate.slice(8))}日`;

  // E8-4 #4: 予想人件費の月次ロールアップ＝fcByDate（既算出）の表示月合算のみ。
  //   labor-forecast の計算・golden には非干渉（forecastDay の出力を足すだけ）。
  const monthFcTotal = Array.from(fcByDate.entries())
    .filter(([d]) => d.startsWith(month)).reduce((a, [, f]) => a + f.total, 0);
  const monthFcHasUnknown = Array.from(fcByDate.entries())
    .some(([d, f]) => d.startsWith(month) && f.unknownComp > 0);

  // 日詳細＝選択日のシフトを「時間帯」でグルーピング（表示のみ・fmtBand30 で 30時間制表記）
  const selShifts = shiftsOn(selDate);
  const bandKey = (s: Shift) => `${hmLabelOf(s.start_hm)}|${hmLabelOf(s.end_hm)}`;
  const bands = Array.from(new Set(selShifts.map(bandKey)))
    .map((key) => {
      const [start, end] = key.split("|");
      const items = selShifts.filter((s) => bandKey(s) === key);
      return { key, start, end, items, confirmed: items.filter((s) => s.status === "confirmed").length };
    })
    .sort((a, b) => hm2min(a.start) - hm2min(b.start));
  const selStat = dayStat(selDate);
  const selFc = fcOf(selDate);
  const selBands = bandStatsOf(selDate); // E8-4 #2: 日詳細にも時間帯別充足バー
  // ★SC-8 ⑥: atts が7日ぶんになったので (cast, 日) で引く。今日タブ本体は ymd=bizToday 固定で呼ぶ＝従来と同値。
  const attOf = (castId: string, ymd: string) => atts.find((x) => x.cast_id === castId && x.date === ymd);
  // ★B4-a 裁定222: 表示日の打刻（最終 'in'）。書込なし・book は attendance のまま。
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { startIso, endIso } = bizDateRange(todayDate, cutoff);
      const { data } = await supabase.from("punches").select(mig0201On() ? "id, cast_id, type, punched_at, within_geofence, geo_override, within_schedule" : "id, cast_id, type, punched_at") // ★0201（裁定474）: 勤怠の印（範囲外／予定外）
        .eq("store_id", storeId).gte("punched_at", startIso).lt("punched_at", endIso).order("punched_at");
      const m = new Map<string, string>();
      const rows = (data ?? []) as unknown as { id: string; cast_id: string; type: "in" | "out"; punched_at: string }[];
      setPunchIO(firstInLastOut(rows)); // ★AT2
      // ★0154 D1: 修正モーダルに渡す打刻の id／時刻（最初の in・最後の out＝punch-match S1 と同じ採用規則）
      const ref = new Map<string, { inId: string | null; inIso: string | null; outId: string | null; outIso: string | null }>();
      for (const p of rows) {
        const e = ref.get(p.cast_id) ?? { inId: null, inIso: null, outId: null, outIso: null };
        if (p.type === "in") { if (e.inId === null) { e.inId = p.id; e.inIso = p.punched_at; } } else { e.outId = p.id; e.outIso = p.punched_at; }
        ref.set(p.cast_id, e);
      }
      setPunchRef(ref);
      // ★0154 D1: 異議あり（approved ∧ disputed）＝店側 warn。表が無い環境（手貼り前）は空のまま
      if (isManagerUp) {
        // ★裁定297-1: 未決裁（pending）も同じ 1 クエリで取る（or フィルタ＝fetch +0）。分岐は純関数 disputedOf／pendingOf
        const { data: dr, error: de } = await supabase.from("punch_corrections").select("id, cast_id, punch_id, biz_date, kind, before_at, after_at, reason, decision, decide_reason, ack, ack_at, requested_at, decided_at")
          .eq("store_id", storeId).or("decision.eq.pending,and(decision.eq.approved,ack.eq.disputed)").order("biz_date", { ascending: false }).limit(100);
        const crows = de ? [] : ((dr ?? []) as (CorrectionRow & { id: string })[]);
        if (alive) { setDisputed(disputedOf(crows)); setPending(pendingOf(crows)); }
      }
      for (const p of rows) {
        if (p.type === "in") m.set(p.cast_id, new Date(p.punched_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }));
        else m.delete(p.cast_id); // 'out' が後なら「打刻中」ではない＝表示しない
      }
      if (alive) { setPunchIn(m); setPunchRows(rows); setPunchMarks(punchMarksOf(rows as PunchMarkRow[])); }
      // ★起票170: 休憩中＝punch_breaks のその営業日の閉じていない行（RLS＝オーナー全店・店長は自店・他の役は 0 行＝出ない）。旗 false は読まない
      if (mig0214On()) {
        const { data: br } = await supabase.from("punch_breaks").select("cast_id, ended_at").eq("store_id", storeId).eq("biz_date", todayDate).is("ended_at", null).not("cast_id", "is", null);
        const outIds = new Set([...firstInLastOut(rows).entries()].filter(([, io]) => !!io.outHm).map(([cid]) => cid));
        if (alive) setOnBreakIds(onBreakCastIdsOf((br ?? []) as { cast_id: string | null; ended_at: string | null }[], outIds));
      } else if (alive) setOnBreakIds(new Set());
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, todayDate, cutoff, punchTick]);
  // ★裁定257 R20-a: late_grace_min を店から読む（RLS 越しの SELECT のみ・行なし／失敗は既定 10 分）
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("penalty_config").select("late_grace_min").eq("store_id", storeId).maybeSingle();
      const v = data?.late_grace_min;
      if (alive) setLateGraceMin(typeof v === "number" && v >= 0 ? v : LATE_GRACE_MIN_DEFAULT);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★0156（裁定309-9・便 V-5）: 店の送り方式（settings_json.okuri_mode）＝'actual' の店だけ退勤に「送り」チェックを出す（+1・RLS 越しの stores 読取）
  const [okuriActual, setOkuriActual] = useState(false); // ★裁定414: 名前は従来のまま＝意味は「送りの導線を出す店」（'none' 以外）
  const [okuriMode, setOkuriMode] = useState<OkuriMode>("flat");
  // ★2026-11-20（相談役 ①）: 送りの欄（「送り」と退勤の 2 択）は送りを記録できる役だけ＝オーナー・店長（0201u の後はシフトの許可があるスタッフも）。スタッフには退勤だけ（p_okuri=false＝送りの印を残さない）
  const okuriShow = okuriActual && okuriRoleOk({ role, staffCanShift: role === "staff" && isManagerUp, mig0201u: mig0201uOn() });
  const [storeDecides, setStoreDecides] = useState(false);
  useEffect(() => { if (storeDecides && tab === "submit") setTab("queue"); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeDecides, tab]); // ★便 D M-96（2026-11-05）: 店設定 shift_request_mode='store'（店が決めて本人に通知）＝提出一覧を出さない ★裁定589: シフト作成はシフト配置の 1 段だけ
  const [proxyPunchOn, setProxyPunchOn] = useState(true);
  // ★M-117（2026-11-06・便 F）: 今日タブ＝担当キャストの予約の申請（pending）と承認済み（booked）＝ホームと同じ取得（pendingReservationsOf）。決裁は nox:reservation-decided で取り直す
  const [todayRsv, setTodayRsv] = useState<{ pending: PendingReservation[]; booked: PendingReservation[] }>({ pending: [], booked: [] });
  const loadTodayRsv = useCallback(async () => {
    if (!storeId || !todayDate) { setTodayRsv({ pending: [], booked: [] }); return; }
    try { setTodayRsv(await pendingReservationsOf(supabase, storeId, { bizDate: todayDate, cutoffHm: cutoff })); } catch { setTodayRsv({ pending: [], booked: [] }); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, todayDate, cutoff]);
  useEffect(() => { void loadTodayRsv(); const on = () => void loadTodayRsv(); window.addEventListener("nox:reservation-decided", on); return () => window.removeEventListener("nox:reservation-decided", on); }, [loadTodayRsv]);
  const [punchStore, setPunchStore] = useState(false); // ★便 E（0197 用＝裁定455）: 打刻しない店＝今日タブに「今日だけ許可」
  const [storeSj, setStoreSj] = useState<Record<string, unknown> | null>(null); // ★#189: 時刻変更の注記（勤務時間の計算基準）に使う店の設定
  const [dayGrants, setDayGrants] = useState<Set<string>>(new Set()); // 当日の register_day_grants（cast）
  useEffect(() => {
    if (!storeId || !punchStore || !mig0197On()) { setDayGrants(new Set()); return; }
    let alive = true;
    void (async () => { const { data } = await supabase.from("register_day_grants").select("subject_id").eq("store_id", storeId).eq("biz_date", todayDate).eq("subject_kind", "cast"); if (alive) setDayGrants(new Set(((data ?? []) as { subject_id: string }[]).map((r) => r.subject_id))); })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, punchStore, todayDate, punchTick]);
  async function toggleDayGrant(castId: string) {
    const on = !dayGrants.has(castId);
    const { error } = await supabase.rpc("register_day_grant_set", { p_subject_kind: "cast", p_subject_id: castId, p_biz_date: todayDate, p_on: on, p_reason: null });
    setMsg(error ? `今日だけ許可の記録に失敗: ${rpcErrJa(error.message)}` : on ? `${castName(castId)} に今日だけスマホのレジを許可しました` : `${castName(castId)} の今日だけ許可を取り消しました`);
    setPunchTick((v) => v + 1);
  } // ★0164（便 W5-2b）: 店設定 punch_methods.proxy（代行の退勤ボタン・出勤区分後の in 打刻の出し分け）
  // ★裁定317（便 X-9-3）: 「送り」→金額ダイアログ→確定で退勤打刻（p_okuri=true）＋transport_issue_bulk 1 件（idem＝punch id）。旧チェックボックス（okuriMark）は廃止
  const [okuriBase, setOkuriBase] = useState<unknown>(null);
  const [okuriTiers, setOkuriTiers] = useState<OkuriFlatTier[]>([]); // ★0236（#64）: 店の距離区分（既定の額に使う）
  const [okuriDlg, setOkuriDlg] = useState<{ castId: string; def: OkuriDefault; mode: "outAndIssue" | "issueOnly"; fromOut: boolean } | null>(null); // ★裁定357: mode＝退勤＋送り／送りのみ・fromOut＝「退勤」から開いた（2 択）
  const [okuriIssued, setOkuriIssued] = useState<Set<string>>(new Set()); // ★裁定357: 当日発行済みの cast（transport・cancelled 以外）＝1 クエリ
  const [okuriBusy, setOkuriBusy] = useState(false);
  const [openOps, setOpenOps] = useState<Set<string>>(() => new Set()); // ★今日のシフトの詰め（相談役 12/21 11:54）: ［詳細 ⌄］で開いた人（複数可）
  const [reportsOnly, setReportsOnly] = useState(false); // ★便 X13-H H-17 ②: 連絡のある行だけ
  const [penaltyDlg, setPenaltyDlg] = useState<{ castId: string; target: PenaltyTarget; shiftId: string | null } | null>(null); // ★便 X13-H H-16
  const [dayDedAfter, setDayDedAfter] = useState<{ castId: string } | null>(null); // ★0198（裁定461 ①・M-120）: 代行の出勤の直後に「今日の控除」（省略可）
  const [okuriErr, setOkuriErr] = useState<string | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("stores").select("settings_json, punch_methods").eq("id", storeId).maybeSingle(); // ★0164（便 W5-2b）: punch_methods（代行の出し分け）
      const sj = (data?.settings_json ?? {}) as Record<string, unknown>;
      if (alive) { const om = okuriModeOf(sj); setOkuriMode(om); setOkuriActual(okuriAsks(om)); setOkuriBase(sj.okuri_base_amount ?? null); setOkuriTiers(okuriTiersOn() ? okuriTiersInEffectOf(sj) : []); /* ★0236 決め d: 定額の店だけ */ /* ★0236（#64） */ setProxyPunchOn(opsProfileOf(data as Record<string, unknown> | null).punch_methods.proxy); setStoreDecides(sj.shift_request_mode === "store"); /* ★M-96 */ setPunchStore(storeDecidesPunchOf(sj)); /* ★便 E（0197） */ setStoreSj(sj); /* ★#189 */ }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★裁定357（便 N1014 A-6）: 当日の送り発行済み（transport.date＝今日・cancelled 以外）＝cast の集合（1 クエリ・N+1 なし）。punchTick で再読込
  useEffect(() => {
    if (!storeId || !okuriActual) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("transport").select("cast_id").eq("store_id", storeId).eq("biz_date", todayDate).neq("status", "cancelled"); // ★便 N1014 live 修正: 列は biz_date（date は無い＝クエリが黙って空→「送り済」が出なかった）
      if (alive) setOkuriIssued(new Set(((data ?? []) as { cast_id: string }[]).map((r) => r.cast_id)));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, okuriActual, todayDate, punchTick]);
  // ★裁定257 R20-b: 退勤＝punch_proxy(source='manager'・owner 全店／manager 自店・inactive cast 拒否・audit は RPC 側)。in 側は出さない（attendance の 5 択が入口）
  async function proxyOut(castId: string) {
    setMsg(null);
    // ★0156（裁定309-9）→★裁定317: 「退勤」＝送りなし。okuri_mode='actual' の店は p_okuri=false を明示・'flat' の店は 3 引数のまま（RPC の既定＝null）
    const { error } = await supabase.rpc("punch_proxy", okuriActual
      ? { p_cast_id: castId, p_type: "out", p_note: null, p_okuri: false }
      : { p_cast_id: castId, p_type: "out", p_note: null });
    setMsg(error ? `退勤の記録に失敗: ${rpcErrJa(error.message)}` : `${castName(castId)} の退勤を記録しました`);
    setPunchTick((v) => v + 1);
  }
  // ★裁定357: 「退勤」押下＝実費の店で当日の送りが未発行ならダイアログ（送りを発行して退勤（既定）／退勤のみ）。実費以外の店はダイアログなし＝そのまま退勤
  async function outPressed(castId: string) {
    if (outDialogNeeded({ okuriActual: okuriShow, issuedToday: okuriIssued.has(castId) })) { await openOkuri(castId, "outAndIssue", true); return; }
    await proxyOut(castId);
  }
  // ★裁定317（便 X-9-3）: 「送り」押下＝金額ダイアログ。既定＝店設定 okuri_base_amount → 同 cast の直近 transport 額 → 空欄（必須）
  async function openOkuri(castId: string, mode: "outAndIssue" | "issueOnly" = "outAndIssue", fromOut = false) {
    setOkuriErr(null);
    let last: number | null = null;
    // ★0236（#64・重大 R15）: キャストの送り区分の額を既定に（本人の退勤・端末の記録と同じ）＝区分のある店だけ 1 行読む
    let tier: string | null = null;
    if (okuriTiers.length) { const { data: c } = await supabase.from("casts").select("okuri_tier").eq("id", castId).maybeSingle(); tier = ((c ?? null) as { okuri_tier?: string | null } | null)?.okuri_tier ?? null; }
    if (okuriDefaultForCastOf(okuriBase, okuriTiers, tier, null).amount === null) {
      const { data } = await supabase.from("transport").select("amount").eq("cast_id", castId).neq("status", "cancelled").order("created_at", { ascending: false }).limit(1);
      last = ((data ?? []) as { amount: number }[])[0]?.amount ?? null;
    }
    setOkuriDlg({ castId, def: okuriDefaultForCastOf(okuriBase, okuriTiers, tier, last), mode, fromOut });
  }
  // 確定＝退勤打刻（p_okuri=true）→ 戻りの punch id を冪等キーにして transport_issue_bulk（1 件）。打刻成功・発行失敗は「送りは未発行」＝締め前モーダルに残る
  async function confirmOkuri(amount: number) {
    if (!okuriDlg || okuriBusy) return;
    const castId = okuriDlg.castId;
    setOkuriBusy(true); setOkuriErr(null); setMsg(null);
    // ★裁定357: 退勤後（issueOnly）＝打刻せず送りだけ発行。冪等キー＝その cast の最後の out 打刻 id（punchRows）
    if (okuriDlg.mode === "issueOnly") {
      const outRow = punchRows.filter((r) => r.cast_id === castId && r.type === "out").sort((a, b) => (a.punched_at < b.punched_at ? 1 : -1))[0];
      const { error: eI } = await supabase.rpc("transport_issue_bulk", { p_store_id: storeId, p_items: [{ cast_id: castId, amount, date: todayDate }], p_idem_key: (outRow as { id?: string } | undefined)?.id ?? crypto.randomUUID() });
      setOkuriBusy(false);
      if (eI) { setOkuriErr(`送りの記録に失敗: ${rpcErrJa(eI.message)}`); return; }
      setOkuriDlg(null);
      setMsg(`${castName(castId)}：${okuriRecordedTextOf(okuriMode, amount)}（退勤は記録済み）`); // ★裁定414: 「記録」＋方式の 1 文
      setPunchTick((v) => v + 1);
      return;
    }
    const { data: punchId, error } = await supabase.rpc("punch_proxy", { p_cast_id: castId, p_type: "out", p_note: null, p_okuri: true });
    if (error || !punchId) {
      setOkuriBusy(false);
      setOkuriErr(`退勤の記録に失敗: ${rpcErrJa(error?.message ?? "no punch id")}`);
      return;
    }
    const { error: eT } = await supabase.rpc("transport_issue_bulk", {
      p_store_id: storeId, p_items: [{ cast_id: castId, amount, date: todayDate }], p_idem_key: punchId as string,
    });
    setOkuriBusy(false);
    setOkuriDlg(null);
    setMsg(eT
      ? `${castName(castId)} の退勤は記録しました。送りの記録に失敗したため、送りは未記録です（${rpcErrJa(eT.message)}）。日報の締めの前に記録できます`
      : `${castName(castId)} の退勤を記録しました。${okuriRecordedTextOf(okuriMode, amount)}`); // ★裁定414: 「記録」＋方式の 1 文
    setPunchTick((v) => v + 1);
  }
  // ★B4-a 裁定221（H31）: カウンタ＝二重計上なし。休み（off）はどれにも数えない。
  // ★裁定257 R20-a（2026-09-15）: 「遅刻・未着」を 2 つに分け、判定を給与側と同じ punch-match.ts（matchPunches）に揃える。
  //   遅刻＝in 打刻あり ∧ in − start > late_grace_min（final.type 'late'）または attendance.status='late'／
  //   未着＝打刻なし ∧ now ≥ start + late_grace_min／出勤済み＝shukkin・dohan または final 'ok'／欠勤＝absent。
  //   閾値は penalty_config.late_grace_min（既定 10）。開始時刻＝表示日の暦日 00:00 JST＋start_hm（30 時間制のまま）。
  const todayCounts = (() => {
    const list = shiftsOn(todayDate);
    const nowMs = Date.now();
    const base = Date.parse(`${todayDate}T00:00:00+09:00`);
    let arrived = 0, late = 0, missing = 0, absent = 0;
    for (const s of list) {
      const st = attOf(s.cast_id, todayDate)?.status;
      if (st === "shukkin" || st === "dohan" || dohanSeats.get(s.cast_id)) { arrived += 1; continue; } // ★M-134: 伝票の同伴も遅刻を打ち消す（給与と同じ）
      if (st === "absent") { absent += 1; continue; }
      if (st === "off") continue; // 休み＝数えない
      const mine = punchRows.filter((p) => p.cast_id === s.cast_id).map((p) => ({ punched_at: p.punched_at, type: p.type }));
      const r = matchPunches({
        ...buildMatchInput({ punches: mine, shifts: [{ date: todayDate, start_hm: s.start_hm, end_hm: s.end_hm }],
          attendance: st === "late" ? [{ date: todayDate, status: "late" }] : [], cutoffHm: cutoff }),
        config: { lateGraceMin, close: s.end_hm },
      });
      const fin = r.days.find((d) => d.bizDate === todayDate)?.final;
      if (fin?.type === "late" && s.status !== "confirmed") { arrived += 1; continue; } // ★M-134（2026-11-11）: 給与は確定シフトだけ遅刻に数える＝未確定のシフトの遅れは「出勤済み」（行も遅刻を出さない＝lateForPayOf）
      if (fin?.type === "late") {
        late += 1;
        // ★門 17（夜便 3 決め 5・214）: 遅刻で出勤した人も「出勤済み」に数える＝484 の出勤した日（給与と同じ関数）。遅刻の欄は内数（打刻しない店は今のまま）
        if (!punchStore && attendedDayOf({ bizDate: todayDate, hasShift: true, hasIn: mine.some((x) => x.type === "in"), attStatus: st ?? null, finalType: fin.type }, "punch", todayDate)) arrived += 1;
      }
      else if (fin?.type === "ok") arrived += 1;
      else if (lateMinutesOf(s.start_hm, min2hm(Math.max(0, Math.floor((nowMs - base) / 60_000))), lateGraceMin) !== null) missing += 1; // 打刻なし ∧ 猶予経過（★裁定268: 行の「(+N 分)」と同じ関数・同じ閾値＝式を 2 箇所に持たない。now は表示日 00:00 起点の 30 時間制 HH:MM）
    }
    return { planned: list.length, arrived, late, missing, absent };
  })();

  // ★裁定253 R12（2026-09-14）: 「未確定 n 件 → 確定する」導線。n＝表示月の proposed（castConfirm=false）または planned＋proposed（true）。
  //   押すと承認待ちタブへ切り替えるだけ（直接の一括確定はしない＝確認の場を経由させる）。0 件なら出さない。manager 以上のみ。
  const unconfirmedIds = shifts.filter((x) => x.date.slice(0, 7) === month && (x.status === "proposed" || x.status === "planned")).map((x) => x.id); // ★便 M-12 ②: 確認待ち（管理者確認／キャスト確認）の両方
  const unconfirmedN = unconfirmedIds.length;
  // ★便 SH-UI-c2 C2-18 ⑤／C2-19 ④: スタッフ別マトリクス（① から ③ へ移設）。セル＝開始時刻（状態の色）・記号と出所（自動／手）の表示は出さない
  const staffMatrixJsx = (() => { // ★便 4: 「配置を組む」と、確定シフトの「人ごと」の印刷だけが使う（画面の「人ごと」は下の rosterStaffJsx）
    const days = calCells.filter((d): d is string => d !== null);
    // ★シフトの便 3（相談役 12/21 夜の 3）: 確定シフトのタブへ動かした＝確定だけを出す
    const rows = casts.filter((c) => shifts.some((x) => x.cast_id === c.id && x.date.startsWith(month) && x.status === "confirmed"));
    if (rows.length === 0) return <p style={{ fontSize: 13, color: "var(--sub)" }}>この月の確定はありません</p>;
    const cellTd: React.CSSProperties = { border: "1px solid var(--line)", padding: "3px 4px", textAlign: "center", minWidth: 22 };
    return (
      <div style={{ overflowX: "auto" }} data-shift-staff-matrix="1">
        <table style={{ borderCollapse: "collapse", fontSize: 11 }}>
          <thead>
            <tr>
              <th style={{ ...cellTd, textAlign: "left", minWidth: 90, color: "var(--sub)" }}>キャスト</th>
              {days.map((d) => <th key={d} className="num" title={isClosedDay(d) ? "定休日" : undefined} data-staff-closed={isClosedDay(d) ? "1" : undefined} style={{ ...cellTd, ...(isClosedDay(d) ? { background: "var(--cal-closed-bg)" } : {}), color: dowOf(d) === 0 ? "var(--bad)" : dowOf(d) === 6 ? "var(--champ)" : "var(--sub)" }}>{Number(d.slice(8))}</th>)}{/* ★便 NR-1 B①: 定休日の列はグレー */}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id}>
                <td style={{ ...cellTd, textAlign: "left", whiteSpace: "nowrap" }}>{c.name}
                  {c.shift_request_mode && <span className="nox-stpill" style={{ marginLeft: 6, fontSize: 10, padding: "0 6px" }} title="このキャストだけの方式（キャスト詳細で設定）">{SHIFT_REQUEST_MODE_LABEL[c.shift_request_mode]}</span>}
                </td>
                {days.map((d) => {
                  const mine = shifts.filter((x) => x.cast_id === c.id && x.date === d && x.status === "confirmed"); // ★シフトの便 3: 確定だけ
                  const top = mine.some((x) => x.status === "confirmed") ? "confirmed" : mine.some((x) => x.status === "proposed") ? "proposed" : mine.length > 0 ? "planned" : null;
                  const first = mine.slice().sort((a, b) => a.start_hm.localeCompare(b.start_hm))[0];
                  return (
                    <td key={d} className="num" data-staff-closed={isClosedDay(d) ? "1" : undefined} style={{ ...cellTd, ...(isClosedDay(d) ? { background: "var(--cal-closed-bg)" } : {}), color: isClosedDay(d) && first ? "var(--bad)" : top ? shiftStColor(top) : undefined, fontWeight: top === "confirmed" ? 800 : 500 }}
                      title={mine.length > 0 ? `${d} ${mine.map((x) => `${fmtWin(x.start_hm, x.end_hm)}（${SHIFT_ST_LABEL[x.status]}）`).join("・")}` : undefined}>
                      {first ? first.start_hm : ""}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "8px 0 0" }}>セルは確定の開始時刻です（確定だけを出しています）。カーソルを合わせると時間帯が出ます。</p>
      </div>
    );
  })();
  // ═══ ★便 4 の 3（相談役 12/22・見本 v10／v9）: 確定シフトのタブ ═══
  const rosterBtn: React.CSSProperties = { ...t.btnGhost, fontSize: 14, fontWeight: 700, minHeight: 44, padding: "0 12px", whiteSpace: "nowrap" };
  const rosterSum = rosterSumOf(rosterRows, spanMinutes); // 3-4: この月の確定 N 枠・N 時間（便 E の 1 行と同じ計算）
  const needsUniform = needsUniformOf(needs, closedDows); // 1-7: 全部の曜日と時間帯が同じ時だけ「1 日あたり N 人」
  const rosterDays = rosterDaysOf(rosterAnchor.startsWith(month) ? rosterAnchor : month === bizToday.slice(0, 7) ? bizToday : `${month}-01`, rosterNarrow ? 3 : 7);
  const goRoster = (d: string) => { setRosterAnchor(d); if (d.slice(0, 7) !== month) setMonth(d.slice(0, 7)); };
  const rosterNavJsx = (
    <div className="nox-rst-nav nox-noprint" data-roster-nav={rosterView === "staff" ? "week" : "month"}>
      {rosterView === "staff" ? (<>
        <button type="button" style={{ ...rosterBtn, minWidth: 44 }} disabled={loadBusy} onClick={() => goRoster(rosterStepOf(rosterDays, -1))} aria-label={rosterNarrow ? "前の 3 日" : "前の週"} data-roster-prev="1">‹</button>
        <b className="t num">{rosterNarrow ? planWeekRangeShortDowTextOf(rosterDays).replace(/（.）/g, "") /* 390: 曜日は表の頭にある */ : planWeekRangeShortDowTextOf(rosterDays)}</b>
        <button type="button" style={{ ...rosterBtn, minWidth: 44 }} disabled={loadBusy} onClick={() => goRoster(rosterStepOf(rosterDays, 1))} aria-label={rosterNarrow ? "次の 3 日" : "次の週"} data-roster-next="1">›</button>
        <button type="button" style={rosterBtn} disabled={loadBusy} onClick={() => goRoster(bizToday)}>{rosterNarrow ? "今日" : "今週"}</button>
      </>) : (<>
        <button type="button" style={{ ...rosterBtn, minWidth: 44 }} disabled={loadBusy} onClick={() => setMonth(ymShift(month, -1))} aria-label="前の月">‹</button>
        <b className="t num">{ymLabelOf(month)}</b>
        <button type="button" style={{ ...rosterBtn, minWidth: 44 }} disabled={loadBusy} onClick={() => setMonth(ymShift(month, 1))} aria-label="次の月">›</button>
        <button type="button" style={rosterBtn} disabled={loadBusy} onClick={() => { setMonth(bizToday.slice(0, 7)); setSelDate(bizToday); }}>今月</button>
      </>)}
      <span className="nox-rst-sum" data-roster-sum="1">この月の確定　<b className="num">{rosterSum.n}</b> 枠・<b className="num">{rosterSum.hours}</b> 時間</span>
    </div>
  );
  /** ［＋ 別の日を足す］と、人ごとの名前を押した時の同じ窓（裁定108＝このキャストで固定して開く） */
  const openAddFor = (castId: string) => { const c = casts.find((x) => x.id === castId); if (!c) return; setAddCast(c); setAddStatus("confirmed"); setAddModal(true); };
  const rosterStaffJsx = (() => {
    const rows = casts.filter((c) => rosterRows.some((x) => x.cast_id === c.id));
    if (rows.length === 0) return <p style={{ fontSize: 16, margin: 0 }}>この月の確定はありません</p>;
    const lastDay = rosterDays[rosterDays.length - 1];
    return (<>
      <div className="nox-rst-tb"><div className="nox-rst-gr" style={{ ["--rst-n" as string]: rosterDays.length } as React.CSSProperties} data-roster-person="1">
        <div className="hd k">キャスト<span>出勤{canSeeLabor && rosterNorm ? "／ノルマ" : ""}</span></div>
        {rosterDays.map((d) => <div key={d} className={`hd num${isClosedDay(d) ? " hol" : ""}${d === bizToday ? " today" : ""}${d === lastDay ? " last" : ""}`} data-roster-day={d}>{planDayHeadOf(d)}</div>)}
        {rows.map((c, ri) => { const end = ri === rows.length - 1 ? " end" : "";
          const mine = rosterRows.filter((x) => x.cast_id === c.id);
          const an = attendNormOf(new Set(mine.map((x) => x.date)).size, canSeeLabor && rosterNorm ? rosterNorm[c.id] ?? null : null);
          return (
            <Fragment key={c.id}>
              <div className={`nm${end}`} data-roster-person-row={c.id}>
                {isManagerUp ? <button type="button" onClick={() => openAddFor(c.id)} aria-label={`${c.name} の別の日を足す`} data-roster-person-open={c.id} style={{ display: "flex", alignItems: "center", gap: 4, width: "100%", minHeight: 44, padding: 0, border: 0, background: "transparent", color: "var(--ink)", font: "inherit", fontSize: 16, fontWeight: 800, textAlign: "left", cursor: "pointer" }}><span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{c.name}</span><span aria-hidden="true">›</span></button> : <b style={{ fontSize: 16, overflowWrap: "anywhere" }}>{c.name}</b>}
                <AttendNormText v={an} id={c.id} />
                {c.shift_request_mode && <span className="nox-stpill" style={{ marginTop: 2, fontSize: 14, padding: "0 6px", alignSelf: "flex-start" }} title="このキャストだけの方式（キャスト詳細で設定）">{SHIFT_REQUEST_MODE_LABEL[c.shift_request_mode]}</span>}
              </div>
              {rosterDays.map((d) => { const xs = mine.filter((x) => x.date === d).sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm)); const cls = `${d === lastDay ? " last" : ""}${end}`; const hol = isClosedDay(d);
                if (!xs.length) return hol ? <div key={d} className={`hol${cls}`} aria-label="定休日" /> : <div key={d} className={`off${cls}`}>—</div>;
                return <div key={d} className={`on${cls}`} data-roster-on={d}><span className="nox-okst">✓ 確定</span>{xs.map((x) => { const [a, b] = planTimeLinesOf(planTimeOf(x.start_hm, x.end_hm)); return <b key={x.id} className="num"><span className="nox-nb">{a}</span><wbr /><span className="nox-nb">{b}</span></b>; })}{hol && <span style={{ fontSize: 14, fontWeight: 800, color: "#ff9297" }}>定休日</span>}</div>;
              })}
            </Fragment>
          ); })}
      </div></div>
      <div className="nox-pmc-legend"><span className="it"><i className="sw sw-fixed" />確定</span><span className="it"><i className="sw sw-closed" />定休日</span><span className="it">名前の下は、この月に確定した出勤の日数{canSeeLabor && rosterNorm ? "とノルマ" : ""}。{isManagerUp ? "名前を押すと、その人に別の日を足す窓が開きます" : ""}</span></div>
    </>);
  })();
  const rosterDaysJsx = (() => {
    const days = [...new Set(rosterRows.map((s) => s.date))].sort();
    if (days.length === 0) return <p style={{ fontSize: 16, margin: 0 }}>この月の確定はありません</p>;
    return (<>
      {rosterRows.some((s) => isClosedDay(s.date)) && <p data-closed-shift-note="1" style={{ fontSize: 14, color: "#ff9297", margin: "0 0 8px", lineHeight: 1.7 }}>定休日に入っているシフトがあります（時刻の横に赤い「定休日」）。外すか残すかは店長が選びます＝自動では外しません。</p>}
      {days.map((d) => { const list = rosterRows.filter((s) => s.date === d).slice().sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm)); return (
        <div key={d} className="nox-rst-day" data-roster-daybox={d}>
          <div className="nox-rst-dh"><b className="num">{planDayLabelOf(d)}</b><em className="num">確定 {list.length} 人</em>{d === bizToday && <span style={{ color: "#9cc9ff", fontSize: 14, fontWeight: 700 }}>今日</span>}</div>
          {list.map((s) => {
            const sClosed = closedOf(s.date, s.start_hm, s.end_hm); // B-5②: 作成後に定休日化された日のシフト＝更新経路を事前に止める（二層目は RPC）
            const w = s.wish_id ? wishAll.find((x) => x.id === s.wish_id) : undefined;
            return (
              <div key={s.id} className="nox-rst-r" data-roster-row={s.id}>
                <span className="n">{castName(s.cast_id)}</span>
                <span className="tm num">{planTimeOf(s.start_hm, s.end_hm)}{sClosed && <b style={{ marginLeft: 8, fontSize: 14, color: "#ff9297" }}>定休日</b>}
                  {w && (w.start_hm !== s.start_hm || w.end_hm !== s.end_hm) && <span style={{ display: "block", fontSize: 14, color: "#b9c3d0" }} title="キャストの希望から時間を調整済み">希望 {planTimeOf(w.start_hm, w.end_hm)}</span>}</span>
                <span className="nox-okst">✓ 確定</span>
                <span className="by">確定：{userNames.get(s.created_by) ?? "—"}</span>
                {isManagerUp && (
                  <span className="ac">
                    <button type="button" style={{ ...rosterBtn, opacity: sClosed ? 0.45 : 1 }} disabled={sClosed} title={sClosed ? "この日は定休日に設定されています" : undefined} onClick={() => { setAdjTarget(s); setAStart(s.start_hm); setAEnd(s.end_hm); }}>時間を直す</button>
                    <button type="button" style={rosterBtn} title={`${castName(s.cast_id)} に別日のシフトを追加`} onClick={() => openAddFor(s.cast_id)}>＋ 別の日を足す</button>
                    <button type="button" style={{ ...rosterBtn, borderColor: "#b9474c", color: "#ff9297" }} title="このシフトを外します（出勤・当欠・遅刻の記録がある日は外せません）" onClick={() => void removeShift(s)}>外す</button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      ); })}
    </>);
  })();
  const confirmCta = isManagerUp && unconfirmedN > 0 ? (
    <div className="nox-actions nox-noprint" style={{ marginTop: 10, marginBottom: 10 }}>
      <button type="button" style={btnDark} title="この月の確認待ち（管理者確認／キャスト確認）をまとめて採用・確定します（62 件ずつ順に送ります）" data-confirm-all={unconfirmedN}
        onClick={() => { setDayModal(""); void confirmBulkShifts(unconfirmedIds); }}>{PROXY_CONFIRM_LABEL}（{unconfirmedN} 件）</button>{/* ★便 M-12 ②: 切り替えるだけ→その場で確定（確認ダイアログ 1 回） */}
    </div>
  ) : null;

  /** ★便 C の r（相談役 12/19 17:45・Agoora の決め）: 「配置を組む」の月カレンダー（日のセルを押すとその日の割当）。確定シフトの帯とシフト作成の切り替えの 2 か所で同じ物を出す */
  const placeCalJsx = (<>
            <CalLegend style={{ margin: "8px 0" }} />
            <div className="nox-calgrid">
              {DOW.map((d) => <div key={d} className="nox-calh">{d}</div>)}
              {calCells.map((ymd, i) => {
                if (!ymd) return <div key={`b${i}`} />;
                const st = dayStat(ymd);
                const fc = fcOf(ymd);
                return (
                  <CalCell key={ymd} ymd={ymd} stat={st} past={isPast(ymd)} sel={ymd === selDate} today={ymd === bizToday} closed={isClosedDay(ymd)} holiday={specialOf(ymd) === "closed"} /* ★便 NR-1 B① ★2026-11-22: 臨時休業は「休業」 */
                    onClick={() => { setSelDate(ymd); setDayModal("calendar"); }} /* ★便 D M-95（2026-11-05・Agoora 実機）: どの日も割当モーダル（shifts.period_id は null） */
                    title={`${ymd}・${FILL_LABEL[st.fill]}（確定${st.confirmed}/確認待ち${st.proposed}/予定${st.planned}）${st.over > 0 ? `・余剰${st.over}` : ""}`}
                    yen={isManagerUp && fc && fc.total > 0 ? yen(fc.total) : null}
                    extra={st.over > 0 ? <span className="num" style={{ fontSize: 8.5, opacity: 0.8 }}>余剰+{st.over}</span> : null} /* ★裁定589-g: 束 H の本人に未公開の印・点滅は外した */ />
                );
              })}
            </div>
            </>);

  /** ★シフトの便 3（相談役 12/21 夜の 2）: シフト作成の切り替えの月カレンダー＝新しいセル（PlanMonthCell）。月曜はじまり・人数は下書きも入れた数・押すと今の「（日付）の割当」の窓。
   *  「配置を組む」（出さない旗の後ろ）は前の placeCalJsx のまま */
  const placeMonthJsx = (<>
            <div className="nox-pmc-grid" data-pmc-grid="1">
              {["月", "火", "水", "木", "金", "土", "日"].map((d) => <div key={d} className="nox-pmc-h">{d}</div>)}
              {mondayCalCellsOf(month, monthDays).map((ymd, i) => {
                if (!ymd) return <div key={`pb${i}`} />;
                const st = dayStat(ymd);
                const fc = fcOf(ymd);
                return (
                  <PlanMonthCell key={ymd} ymd={ymd} have={st.assigned} confirmed={st.confirmed} required={st.required} past={isPast(ymd)} today={ymd === bizToday}
                    closed={isClosedDay(ymd)} closedLabel={specialOf(ymd) === "closed" ? "休業" : "定休"}
                    yen={canSeeLabor && fc && fc.total > 0 ? yen(fc.total) : null}
                    onClick={() => { setSelDate(ymd); setDayModal("calendar"); }} />
                );
              })}
            </div>
            <PlanMonthLegend />{/* ★便 4: 凡例は表の下（見本 v8） */}
            </>);

  return (
    // ★R3 第1弾: タイポ・余白のモック実値写し（globals.css の .nox-mv1 ブロック）。
    //   この画面と /notices だけに効く＝共有クラスの素の定義は変えていない。
    <div className={tab === "roster" ? "nox-mv1 nox-printpage" : "nox-mv1"}>{/* ★B4-c 裁定223（H37）: 確定シフトタブだけ印刷隔離（.nox-print 以外は印刷時に落ちる） */}
      <PageHead eyebrow="SHIFT MANAGEMENT" title="シフト管理" helpBtn />{/* ★ヘルプの窓 段 1（相談役 12/14 夜）: 見出しの横に窓の入口・説明の字は消した */}
      <Toast msg={msg} />
      {/* ★裁定590 Q14（12/7 夜・R2a）: 未提出の人へのお知らせ（催促）の窓は外した */}
      {/* ★0154 D4: 精算調整モーダル（委託のみ・成功＝同じ枠に success） */}
      {settle && (
        <SettlementModal storeId={storeId} castId={settle.castId} castName={castName(settle.castId)} biz={todayDate} shiftId={settle.shiftId} target={settle.target}
          onClose={() => setSettle(null)} onDone={(text) => setMsg(text)} />
      )}
      {dayDedAfter && (/* ★0198（裁定461 ①・M-120）: 代行の出勤の直後＝今日の控除（小さく・省略可・staff の本人セッションも同じページ） */
        <DayDedAfterPunch storeId={storeId} castId={dayDedAfter.castId} castName={castName(dayDedAfter.castId)} biz={todayDate} onClose={() => setDayDedAfter(null)} onDone={(text) => setMsg(text)} />
      )}
      {/* ★便 X13-H H-16（裁定410）: 遅刻・当欠の罰金（委託のみ・送りと同じ形） */}
      {penaltyDlg && (
        <PenaltyDialog storeId={storeId} castId={penaltyDlg.castId} castName={castName(penaltyDlg.castId)} biz={todayDate} shiftId={penaltyDlg.shiftId} target={penaltyDlg.target}
          onClose={() => setPenaltyDlg(null)} onDone={(text) => setMsg(text)} />
      )}
      {/* ★裁定317（便 X-9-3）: 退勤の「送り」金額ダイアログ */}
      {okuriDlg && (
        <OkuriOutDialog castName={castName(okuriDlg.castId)} def={okuriDlg.def} busy={okuriBusy} error={okuriErr} mode={okuriDlg.mode} okuriMode={okuriMode} /* ★裁定414: 説明文＝方式の 1 文 */
          onOutOnly={okuriDlg.fromOut ? () => { const cid = okuriDlg.castId; setOkuriDlg(null); void proxyOut(cid); } : undefined} /* ★裁定357: 2 択の「退勤のみ」 */
          onConfirm={(amount) => void confirmOkuri(amount)} onClose={() => setOkuriDlg(null)} />
      )}
      {/* ★裁定297-1: 決裁モーダル（成功＝punches／申請一覧の再読込＋同じ枠に success） */}
      {decideRow && (
        <PunchDecideModal row={decideRow.row} castName={castName(decideRow.row.cast_id)} approve={decideRow.approve}
          onClose={() => setDecideRow(null)} onDone={(text) => { setMsg(text); setPunchTick((v) => v + 1); }} />
      )}

      {/* 段S-1 サブナビ＝ページ内の収容先を切り替えるだけ。ルート・URL・権限ゲートは不変。
          ★SC-2（裁定44）: 並びを「今日 → 承認待ち → シフト作成 → 仮シフト → 確定シフト」へ。
            仕事の順（今日を見る → 希望を捌く → 組む → 過不足を見る → 誰がいつかを見る）に合わせた。
            ★tab の key（today/queue/build/calendar/roster）は**変えていない**＝分岐はキー文字列で
              行っており、配列の並び順に依存する参照はゼロ（前セッションで実測）。
          ★「カレンダー」→「仮シフト」に改名（充足管理の面という位置づけを名前で示す）。
            内部識別子 "calendar" は据え置き。 */}
      {/* ★C層② H3: 対象切替（モック v4.1 73-79 行「確定シフト｜スタッフ」）。flag off では描かない。 */}
      {staffFlag && target === "staff" ? (
        <><div className="nox-headrow2" data-head-row2="1">{staffFlag && (/* ★見やすさ 2 の O（相談役 12/18 12:04・13:01）: 対象の切り替え（キャスト／スタッフ）はタブの行の左の「キャスト ▾」（前は上の 2 つの切り替え）。選んだ時の動きは同じ（setDayModal("")・setTarget） */
        <label className="nox-target-pick" data-shift-target={target}><span className="sr">対象</span>
          <select value={target} aria-label="対象（キャスト／スタッフ）" onChange={(e) => { setDayModal(""); setTarget(e.target.value as "cast" | "staff"); }}>
            {([["cast", "キャスト"], ["staff", "スタッフ"]] as const).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      )}</div>
        <StaffShiftBoard storeId={storeId} role={role} cutoff={cutoff} /></>
      ) : (<>
      {/* ★裁定274（R15・2026-09-18）: 5 タブ→3 タブ（今日／作る＝[作成|仮シフト]／確定＝[承認待ち|確定シフト]）。
          旧 5 キー（today／queue／build／calendar／roster）は state・setTab・各パネルの分岐とも据え置き＝lib/nox/shift/tabs.ts で写像
          （他所からの setTab("queue") 等の深リンクは不変）。語は 3 語固定（公開／承認／確定）。 */}
      <div className="nox-headrow2 nox-shift-row2" data-head-row2="1">
      {staffFlag && (/* ★見やすさ 2 の O（相談役 12/18 12:04・13:01）: 対象の切り替え（キャスト／スタッフ）はタブの行の左の「キャスト ▾」（前は上の 2 つの切り替え）。選んだ時の動きは同じ（setDayModal("")・setTarget） */
        <label className="nox-target-pick" data-shift-target={target}><span className="sr">対象</span>
          <select value={target} aria-label="対象（キャスト／スタッフ）" onChange={(e) => { setDayModal(""); setTarget(e.target.value as "cast" | "staff"); }}>
            {([["cast", "キャスト"], ["staff", "スタッフ"]] as const).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      )}
      <nav className="nox-subnav nox-subnav--eq" style={{ ["--subnav-n" as string]: shiftViewsOf(storeDecides).length } as React.CSSProperties} data-shift-tabs="1">
        {shiftViewsOf(storeDecides).map(([v, label]) => (
          <button key={v} className={viewOfTab(tab) === v ? "on" : ""} onClick={() => { setDayModal(""); setTab(tabOfView(v, tab)); }}>
            {/* ★SC-8 ⑦: today だけラベルを選択日に追従させる（key は "today" のまま＝裁定44）。 */}
            {v === "today" ? tdLabel : label}
            {/* ★見やすさ 2 の Q（12/18 12:06）: 丸数字をやめ、ふつうの数字を赤い丸に（元＝★v4.1 H2 の丸数字）。承認待ちは「確定」タブの中＝バッジはそこに */}
            {(v === "submit" || (storeDecides && v === "make")) && wishes.length > 0 && (/* ★シフトの便 3: 未処理の希望の数は提出一覧のタブに（店が決める店はシフト作成） */
              <span className="nox-tabcnt num">{wishes.length}</span>
            )}
          </button>
        ))}
      </nav>
      </div>
      {/* ★裁定589-g（12/7 夜・R2a）: 束 H の赤い帯（全タブの上）と、確定の時に聞く窓は外した＝公開の段が無い */}
      {/* ★裁定406（便 SH-UI-b）→★裁定589（12/7 夜・R2a）: 「シフト作成」＝手順 2 段（①提出一覧 ②シフト配置）。旧 calendar（仮シフト）は ② の中。今日・確定シフトは手順を出さない。店が決める店は ② だけ＝手順の列を出さない */}
      {/* ★シフトの便 3（相談役 12/21 夜の 3）: 金の「① 提出一覧／② シフト配置」の段は外した＝タブが 1 列の 4 つ */}
      {/* ★便 C の q（相談役 12/19 17:45）: 「シフトの流れ」の帯は頁から外した＝中身（ShiftFlow）は字を変えずにシフト作成の手順の中（PlanBoard の howtoExtra） */}
      {/* ── タブ「今日」＝当日運用 ──
          ★DP-R S1/S2/S3（教訓26＝構造照合）でモック nox-shift-management の today パネルへ追随:
            S1 KPI 帯は**この面の中**（モックは .kpis を today パネル内に持つ）＝他タブへ引きずらない。
            S2 並びは「本日のシフト（左）／時間帯別の充足＋出勤ボーナス（右 stack）」の2カラム（モック .grid
                = minmax(560px,1.25fr) minmax(330px,.75fr) ≒ 既存 .nox-2col。新クラスは作らない）。
            S3 本日のシフトは**表**（スタッフ／申請時間／確定時間／状態／操作 の5列＝モック .shifthead 逐語）。
          ★「申請時間」は shifts.wish_id → shift_wishes の希望時刻（SD-1 の原型対比）。
            wish 由来でない手動登録行は実体が無いので「—」＝空欄で嘘をつかない。 */}
      {tab === "today" && (
      <>
      {/* ★SC-7（裁定50'）: 直近7日ストリップ。今日タブの中身は**切り替えない**＝
          カードを押したら「仮シフト」タブの該当日へ飛ばす（充足を見る面はあちらと決めたため）。
          ★attDate・KPI帯・出勤記録・出勤ボーナス・予想人件費の計算経路には一切触っていない。 */}
      <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4, marginBottom: 13 }}>
        {stripDays.map((ymd) => {
          const st = dayStat(ymd);
          const fc = fcOf(ymd);
          const isToday = ymd === bizToday;
          const isSel = ymd === todayDate;
          const short = st.required > 0 && st.assigned < st.required;
          const d = new Date(`${ymd}T00:00:00Z`);
          return (
            <button
              key={ymd}
              onClick={() => {
                // ★SC-8 ⑦: モーダルを開かず、**今日タブ本体の対象日を切り替える**日付セレクタにした。
                //   setTab / setMonth / setSelDate は呼ばない＝面1〜面3 とは state を分けている。
                setTodayDate(ymd);
              }}
              title={`${ymd}・確定${st.confirmed}/確認待ち${st.proposed}/予定${st.planned}`}
              style={{
                flex: "0 0 auto", minWidth: 86, textAlign: "left", cursor: "pointer",
                fontFamily: "inherit", padding: "8px 10px", borderRadius: 9,
                // ★SC-8 ⑦: 金は**選択中**に割り当てる（globals.css「金の3役①＝選択状態」）。
                //   今日であることはラベル文字「今日」で示す＝2軸を色で奪い合わせない。
                border: isSel ? "1px solid var(--gold)" : "1px solid var(--line)",
                background: isSel ? "var(--goldface2)" : "var(--card2)",
                color: "var(--ink)",
              }}
            >
              <span style={{ display: "block", fontSize: 10, color: "var(--v2-muted)" }}>
                {isToday ? "今日" : `${DOW[d.getUTCDay()]}`}
              </span>
              <span className="num" style={{ display: "block", fontSize: 15, fontWeight: 700 }}>
                {Number(ymd.slice(8))}
                <small style={{ fontSize: 10, fontWeight: 400, marginLeft: 2, color: "var(--v2-muted)" }}>日</small>
              </span>
              <span className="num" style={{ display: "block", fontSize: 11, color: "var(--v2-muted)" }}>
                {st.required > 0 ? `${st.assigned}/${st.required}` : `${st.assigned}人`}
              </span>
              {short && (
                <span className="num" style={{ display: "block", fontSize: 10, color: "var(--bad)", fontWeight: 700 }}>
                  あと{st.required - st.assigned}人
                </span>
              )}
              {isManagerUp && fc && fc.total > 0 && (
                <span className="num" style={{ display: "block", fontSize: 9.5, color: "var(--v2-muted)" }}>{yen(fc.total)}</span>
              )}
            </button>
          );
        })}
      </div>

      {/* 段S-1 KPI 帯（当日）。★予想人件費は S-2（Fable 5・money 慎重域）。 */}
<div className="nox-kpirow">
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">出勤予定</div>
          <div className="nox-kpi2-v num">{todayStat.assigned}<small>人</small></div>
          <div className="nox-kpi2-s">必要 {todayStat.required}人</div>
        </div>
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">確定</div>
          <div className="nox-kpi2-v num">{todayStat.confirmed}<small>人</small></div>
          <div className="nox-kpi2-s">{fillRate === null ? "必要人数 未設定" : `配置 ${fillRate}%`}</div>
        </div>
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">{WISH_STATE_LABEL.pending}</div>{/* ★裁定345: 旧「未承認」 */}
          <div className="nox-kpi2-v num">{wishes.length}<small>件</small></div>
          <div className="nox-kpi2-s">承認待ち</div>
        </div>
        <div className="nox-kpi2">
          <div className="nox-kpi2-l">不足</div>
          <div className="nox-kpi2-v num">{shortage}<small>人</small></div>
          <div className="nox-kpi2-s">{shortage > 0 ? `あと${shortage}人必要` : "OK"}</div>
        </div>
        {/* 段S-2: 予想人件費（今日）＝5枚目。manager 以上のみ（staff は cast_plan が 0行・cast は本画面に来ない）。
            時給未設定の cast が居たら人数を出す＝0円で混ざっていることを隠さない（設計§2）。 */}
        {canSeeLabor && todayFc && (
          <div className="nox-kpi2 money">
            <div className="nox-kpi2-l">予想人件費（{tdLabel}）</div>
            <div className="nox-kpi2-v num">{yen(todayFc.total)}</div>
            <div className="nox-kpi2-s">
              {todayFc.unknownComp > 0 ? `時給未設定 ${todayFc.unknownComp}人` : "シフト×時給ベースの概算"}
            </div>
          </div>
        )}
      </div>

      <div className="nox-2col nox-2col--today">{/* ★裁定358（GV-6・便 GV-A）: 右カラムは ≥1280 だけ横並び・900〜1279 は表の下 */}
        <section className="nox-cardtop" style={card}>
          <div className="nox-today2-head" data-today-head="1">{/* ★今日のシフトの詰め（相談役 12/21 11:54）: 題（金）と日付を 1 行目・薄い説明は題の横の「？ 説明」の中へ（字は変えない） */}
            <div className="nox-today2-title">
              <h2 style={{ ...secTitle, margin: 0 }}>{tdLabel}のシフト</h2><span className="num nox-today2-date" data-today-date="1">{mdDowOf(todayDate)}</span>{/* ★AT2-3: M/D(曜) */}
              <HelpQ word="説明">申請時間・確定時間・出勤記録をこの表で確認します。シフトに無い飛び入り出勤は「＋ 当日追加配置」から先にシフトを足してください。<br />「詳細」を押すと、その人のすぐ下に「時刻修正」「減額」「確認へ」「確定」のボタンが開きます。</HelpQ>
            </div>
            {/* ★SC-1（裁定42）: タブ遷移をやめ、この面でフォームを開く。
                ★既定 status は confirmed＝当日その場で足すのは「もう入る人」（予定ではない）。
                  shift_set は insert 経路で p_status をそのまま格納する（planned 固定ではない）と live 実測済み。 */}
            {isManagerUp && (
              isClosedForAdd(todayDate)
                ? <span className="nox-today2-add" style={{ fontSize: 12, color: "var(--sub)" }} data-today-add-closed={todayDate}>定休日（臨時営業にすると配置できます）</span>
                : <button className="nox-addc nox-today2-add"
                  data-today-add="1" onClick={() => setTodayAdd(true) /* ★便 M5b M-58 → ★便 A M-75: 対象＝選択中の日（todayDate）・ラベル＝今日なら「当日」・それ以外は「11/8 に」 */}>{todayDate === bizToday ? "＋ 当日追加配置" : `＋ ${Number(todayDate.slice(5, 7))}/${Number(todayDate.slice(8, 10))} に追加配置`}</button>
            )}
          </div>
          {/* ★裁定297-1（2026-09-25・裁定295-1）: cast の修正申請（pending）＝店の決裁。承認／却下とも理由必須（decide_reason）・RPC は既存 punch_correction_decide（新 RPC 0）・cast には出ない（isManagerUp） */}
          {isManagerUp && pending.length > 0 && (
            <Message kind="warn" style={{ marginBottom: 10 }}>
              出退勤の修正申請に未決裁が {pending.length} 件あります。
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5 }}>
                {pending.map((r) => (
                  <li key={r.id} style={{ marginBottom: 4 }}>
                    {castName(r.cast_id)}: {correctionSummaryOf(r)}（{r.reason}・申請 {requestedLabelOf(r.requested_at)}）
                    <span style={{ marginLeft: 8, whiteSpace: "nowrap" }}>
                      <button type="button" className="nox-btn" style={{ padding: "2px 8px", fontSize: 11.5 }} onClick={() => setDecideRow({ row: r, approve: true })}>承認</button>
                      <button type="button" style={{ ...t.btnGhost, ...t.btnSm, marginLeft: 4, color: "var(--bad)", border: "1px solid var(--bad)" }} onClick={() => setDecideRow({ row: r, approve: false })}>却下</button>
                    </span>{/* 実行＝青塗り／Danger＝red 枠（裁定242） */}
                  </li>
                ))}
              </ul>
            </Message>
          )}
          {/* ★0154 D1（裁定294-4）: 本人が「異議あり」にした修正＝店側 warn（一覧つき・裁定281 の型） */}
          {isManagerUp && disputed.length > 0 && (
            <Message kind="warn" style={{ marginBottom: 10 }}>
              出退勤の修正に「異議あり」が {disputed.length} 件あります。
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 12.5 }}>
                {disputed.map((r) => <li key={r.id}>{castName(r.cast_id)}: {correctionSummaryOf(r)}（{r.reason}）</li>)}
              </ul>
            </Message>
          )}
          {/* ★B4-a 裁定220/221（H31）: モック v4.1 171 行「出勤予定／出勤済み／遅刻・未着／欠勤」＝上の KPI 帯は残し、ここに 4 カウンタを足す。 */}
          {shiftsOn(todayDate).length > 0 && (
            <div className="nox-inset" style={{ padding: "8px 12px", marginBottom: 10, display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: "6px 12px" }}>
              {([
                ["出勤予定", todayCounts.planned, undefined],
                ["出勤済み", todayCounts.arrived, "var(--ok)"],
                ["遅刻", todayCounts.late, todayCounts.late > 0 ? "var(--bad)" : undefined], // ★裁定257 R20-a: 遅刻／未着を分けて表示（閾値＝penalty_config）
                ["未着", todayCounts.missing, todayCounts.missing > 0 ? "var(--bad)" : undefined],
                ["欠勤", todayCounts.absent, todayCounts.absent > 0 ? "var(--bad)" : undefined],
              ] as const).map(([l, v, color]) => (
                <span key={l} style={{ fontSize: 14, minWidth: 0 }} data-today-count={l}>{/* ★相談役 12/21 午後の 7: 添え書き 14・数 18 太 */}
                  <span style={{ color: "var(--sub)", fontSize: 14, display: "block", lineHeight: 1.3, wordBreak: "keep-all" }}>{l.length === 4 ? <>{l.slice(0, 2)}<wbr />{l.slice(2)}</> : l}</span>
                  <b className="num" style={{ fontSize: 18, fontWeight: 800, color: color ?? "var(--ink)" }}>{v}<small style={{ fontWeight: 700, fontSize: 14, marginLeft: 2 }}>人</small></b>
                </span>
              ))}
            </div>
          )}
          {(() => { const n = shiftsOn(todayDate).filter((s) => castReportOf(attOf(s.cast_id, todayDate))).length; const un = shiftsOn(todayDate).filter((s) => reportAckStateOf(attOf(s.cast_id, todayDate)) === "unacked").length; return n > 0 || reportsOnly ? (/* ★便 X13-H H-17 ②: 連絡 n 件（確認済みの列は 0176＝本人の連絡は全部「未確認」） */
            <div style={{ margin: "0 0 8px" }}>
              <button type="button" className={`nox-chip${reportsOnly ? " on" : ""}`} data-report-chip={n} aria-pressed={reportsOnly} style={{ minHeight: 40, padding: "0 14px", fontWeight: 800, color: un > 0 ? "var(--bad)" : undefined }} data-report-unacked={un}
                onClick={() => setReportsOnly((v) => !v)}>{reportChipTextOf(n, un)}{reportsOnly ? "・絞り込み中" : ""}</button>{/* ★便 ON-3（I-4）: 未確認＝ack_at の無い本人連絡 */}
            </div>
          ) : null; })()}
          {shiftsOn(todayDate).length === 0 ? (
            <p style={{ fontSize: 13, color: "var(--sub)" }}>{tdLabel}のシフトはありません</p>
          ) : (
            <div className="nox-todaywrap nox-today2" data-today-list="1">{/* ★裁定371（GV-22・便 GV-A）: <1280 は 3 段カード（globals.css .nox-todaywrap）。★AT2-3: 名前列を左固定（横スクロールしても行の見出しが残る＝M18 と同じ修飾子） */}
              <table className="nox-table nox-today2-t">{/* ★X-13-17（便 X-13d-1）: ≤899 は 1 人 1 カード（氏名／申請・確定／出勤記録／状態／操作を縦積み・横スクロール廃止）・PC は表のまま */}
                <thead>
                  <tr><th>キャスト</th><th>申請時間</th><th>確定時間</th><th>出勤記録</th><th>状態</th>{isManagerUp && <th>操作</th>}</tr>{/* ★裁定313／X-8-3: 操作列は owner／manager だけ（staff は列ごと未描画） */}
                </thead>
                <tbody>
                  {shiftsOn(todayDate).filter((s) => !reportsOnly || !!castReportOf(attOf(s.cast_id, todayDate))).slice().sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm)).map((s) => {
                    const w = s.wish_id ? wishAll.find((x) => x.id === s.wish_id) : undefined;
                    const sClosed = closedOf(s.date, s.start_hm, s.end_hm);
                    // ★SC-8 ⑦（未来日ガード）: 出勤記録の書き込みは todayDate === bizToday のときだけ。
                    const canRecord = (isManagerUp || (mig0196On() && role === "staff")) && todayDate === bizToday; // ★便 E（0196 用＝裁定448 §3）: staff も「代わりに打刻」（punch_proxy＝自店の staff・actor は本人）
                    const opsOpen = openOps.has(s.id);
                    return (
                      <Fragment key={s.id}>
                      <tr data-today-row={s.id} data-open={opsOpen ? "1" : undefined}>
                        <td className="c-name" style={{ whiteSpace: "nowrap" }}>{/* ★AT2-3: sticky 列は折り返さない */}
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                            <CastAvatar name={castName(s.cast_id)} url={photoUrls.get(s.cast_id)} variant="flat" />
                            <span className="nox-today2-nm">{castName(s.cast_id)}</span>
                          </span>
                        
                          {(() => { /* ★M-117（2026-11-06・便 F）: 担当キャストの予約の申請＝名前の下に「同伴の申請 20:00 R様 2名」＋承認／却下（遅刻の連絡と同じ位置・ホームと同じ取得と部品）・承認済みは緑のチップ・却下／取消は消える */
                            const pend = todayRsv.pending.filter((r) => r.castId === s.cast_id), booked = todayRsv.booked.filter((r) => r.castId === s.cast_id);
                            if (pend.length === 0 && booked.length === 0) return null;
                            return (
                              <div data-today-rsv={s.cast_id} style={{ marginTop: 4, fontSize: 12, lineHeight: 1.5, whiteSpace: "normal", maxWidth: 260, display: "grid", gap: 3 }}>
                                {pend.map((r) => (
                                  <span key={r.id} data-today-rsv-pending={r.id} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontWeight: 700, color: "var(--bad)" }}>
                                    {reservationTodayLineOf(r)}
                                    {isManagerUp && <ReservationDecide r={r} compact onDone={() => void loadTodayRsv()} onError={(m) => setMsg(`予約の申請を処理できませんでした: ${m}`)} />}
                                  </span>
                                ))}
                                {booked.map((r) => <span key={r.id} className="nox-stpill" data-today-rsv-booked={r.id} style={{ color: "var(--ok)", borderColor: "var(--ok)", justifySelf: "start" }}>{reservationBookedChipOf(r)}</span>)}
                              </div>
                            );
                          })()}
                          {(() => { const rp = castReportOf(attOf(s.cast_id, todayDate)); return rp ? (/* ★便 X13-H H-17 ①: 本人の連絡（未確認＝目立つ色）＋記録の 2 ボタン（既存の記録→委託は罰金ダイアログ） */
                            <div data-cast-report={rp.kind} style={{ marginTop: 4, fontSize: 12, fontWeight: 700, color: "var(--bad)", lineHeight: 1.5, whiteSpace: "normal", maxWidth: 260 }}>
                              {castReportLineOf(rp)}
                              {(() => { /* ★便 ON-3（0176 ★3 I-4）: 確認済み（attendance_ack）・同日の複数連絡の履歴（attendance_contacts） */
                                const a = attOf(s.cast_id, todayDate); const ack = ackLineOf(a?.ack_at); const hist = contactsOf(s.cast_id, todayDate); const hh = contactHistoryHeadOf(hist.length);
                                return (<>
                                  {ack && <span data-report-ack="1" style={{ display: "block", color: "var(--ok)", fontWeight: 600 }}>{ack}</span>}
                                  {hh && <details style={{ fontWeight: 400, color: "var(--sub)" }} data-report-history={hist.length}><summary style={{ cursor: "pointer" }}>{hh}</summary>{hist.map((c, i) => <span key={i} style={{ display: "block" }}>{contactHistoryLineOf(c)}</span>)}</details>}
                                  {isManagerUp && !a?.ack_at && a?.id && <button type="button" className="nox-rowbtn" data-report-ack-btn="1" style={{ marginTop: 4 }} onClick={() => void ackReport(a.id!)}>{ACK_BUTTON}</button>}
                                </>);
                              })()}
                              {canRecord && (
                                <span style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                                  <button type="button" className="nox-rowbtn" data-report-rec="late" onClick={() => void setAtt(s.cast_id, "late")}>遅刻として記録</button>
                                  <button type="button" className="nox-rowbtn" data-report-rec="absent" onClick={() => void setAtt(s.cast_id, "absent")}>当欠として記録</button>
                                </span>
                              )}
                            </div>
                          ) : null; })()}</td>
                        <td className="num c-req" data-label="申請" data-empty={w ? undefined : "1"} style={{ color: "var(--v2-muted)" }}>{/* ★371: カードでは値がある時だけ */}
                          {w ? fmtWin(w.start_hm, w.end_hm) : "—"}
                        </td>
                        <td className="num c-conf" data-label="確定">{fmtWin(s.start_hm, s.end_hm)}</td>
                        {/* ★R1: 出勤記録＝旧「出勤板」の統合先。プルダウンではなくボタン群
                            （既存 .nox-seg の文法＝選択中は金枠）。押すと attendance_set をそのまま呼ぶ。
                            ★SC-8 ⑦: 書き込みは**今日だけ**＝attendance_set は RPC 側に未来日ガードが
                            無く（検証は null / 値域5値 / eta 形式 / org・ロールのみ）、明日以降の
                            「出勤」を記録できてしまうため UI で止める。先の日はラベル表示のみ。 */}
                        <td className="wide">
                          {/* ★裁定313（2026-09-29・便 X-8-2）: 1 段構成＝セグメント＋打刻時刻（小字）＋送り（actual 店）＋「退勤」を同段（.nox-attrow・≤899px は 2 行折り返し）。
                              行内のテキストリンクは 0（「精算調整を登録」は操作列「減額」へ・「出勤を修正／退勤を修正」は裁定310 で「時刻修正」へ）。
                              ★便 AT2-2: 出退勤時刻＝punches だけから作る（偽の時刻を作らない）・裁定268 の「(+N 分)」は最初の in。
                              ★便 AT2-1: 退勤（punch_proxy 'out'）は出勤区分の行で in 打刻ありのときだけ押せる（orphan_out を作らない＝裁定257 R20-b）＝判定は outButtonOf のまま。
                              ★0156（裁定309-9）: actual 店のみ「送り」チェック（既定なし）→ punch_proxy の p_okuri */}
                          {(() => {
                            const io = punchIO.get(s.cast_id);
                            const att = attOf(s.cast_id, todayDate);
                            const label = punchTimeLabel(io?.inHm, io?.outHm);
                            const nRaw = io?.inHm ? lateMinutesOf(s.start_hm, io.inHm, lateGraceMin) : null; // 打刻の素の遅れ（同伴の注記用）
                            const n = lateForPayOf({ shiftStatus: s.status, attStatus: att?.status, hasDohanSlip: !!dohanSeats.get(s.cast_id), startHm: s.start_hm, inHm: io?.inHm, graceMin: lateGraceMin }); // ★M-134（2026-11-11）: 給与と同じ規則（KPI と同じ関数）
                            const ob0 = outButtonOf({ canRecord, attStatus: att?.status, hasIn: !!io?.inHm, hasOut: !!io?.outHm });
                            const ob = proxyPunchOn ? ob0 : { ...ob0, show: false }; // ★0164（便 W5-2b）: 店設定 punch_methods.proxy が OFF なら代行の退勤ボタンを出さない（RPC は拒否しない）
                            const outOn = ob.show && ob.enabled;
                            const view = todayRowViewOf({ attStatus: att?.status, hasIn: !!io?.inHm, hasOut: !!io?.outHm }); // ★便 X13-G W-11
                            return (
                              <div className="nox-attrow" data-att-mode={attRowModeOf({ hasIn: !!io?.inHm, hasOut: !!io?.outHm })} data-att-view={view}>
                                {/* ★裁定383（GV-B W-13）→★便 X13-G W-11: 出勤前＝「出勤」（主ボタン）＋遅刻／当欠／同伴／休み（送り・退勤なし）／出勤後＝チップ＋同伴＋送り・退勤／当欠・休み＝チップのみ／退勤後＝チップ＋送り（退勤なし） */}
                                {(view === "arrived" || view === "done") && (() => {
                                  const mode = attRowModeOf({ hasIn: !!io?.inHm, hasOut: !!io?.outHm });
                                  const dseats = dohanSeats.get(s.cast_id); // ★便 PR-1 R-4（裁定417）: 同伴＝伝票が正本（今日タブの同伴ボタンは撤去・伝票で外せば印も消える）
                                  const ex = lateExemptByDohanOf(dseats ? nRaw : n, !!dseats);   // 同伴の営業日は遅刻扱いなし（出勤記録は実時刻のまま）
                                  const chip = arrivedChipOf({ inHm: io?.inHm, outHm: io?.outHm, late: n !== null }); // ★214（12/8）: 遅刻かどうかは分と分けて渡す＝給与と同じ lateForPayOf が null でない（店が「遅刻」と記録した猶予内の遅れ＝分 0 も遅刻・伝票の同伴の日は lateForPayOf が null）
                                  return (
                                    <span className="nox-attchips" style={{ display: "inline-flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                                      <span className={`nox-stpill ${chip.late ? "ng" : "ok"}`} data-att-chip={mode}>{/* ★相談役 12/21 午後: 遅刻は金をやめて赤（警告） */}{chip.label}</span>
                                      {onBreakIds.has(s.cast_id) && !io?.outHm && <span className="nox-stpill warn" data-on-break={s.cast_id}>{ON_BREAK_BADGE}</span>}{/* ★起票170（便 M の M2-8）: 休憩中（端末・本人・店の代理で始めた閉じていない休憩） */}
                                      {(punchMarks.get(s.cast_id) ?? []).map((mk) => <span key={mk} className="nox-stpill warn" data-punch-mark={mk}>{mk}</span>)}{/* ★0201（裁定474）: 本人のスマホ打刻の判定（ソフトは記録して通す＝店に見せる） */}
                                      {dseats && <span className="nox-stpill" data-dohan-chip="1" title={ex.note ?? "伝票の同伴（伝票で外すと消えます）"}>{dohanMarkTextOf(dseats)}</span>}
                                      {ex.note && <span className="sub" data-dohan-exempt="1" style={{ fontSize: 11 }}>{ex.note}</span>}
                                      {att?.eta ? <span className="num sub">見込み {hmLabelOf(att.eta)}</span> : null}
                                    </span>
                                  );
                                })()}
                                {view === "absent" && (
                                  <span className="nox-stpill ng" data-att-chip="absent">{ATT_OPTIONS.find(([v]) => v === att?.status)?.[1] ?? "—"}</span>
                                )}
                                {view === "pre" && (canRecord ? (
                                  <div className="nox-attpre" data-att-seg="1">
                                    {(() => { const on = att?.status === "shukkin"; return (
                                      <button type="button" className={`nox-attpre-main${on ? " on" : ""}`} aria-pressed={on} data-att-main="1"
                                        title={on ? "記録済み（店の端末の打刻待ち）" : "出勤として記録"} onClick={() => { if (!on) void setAtt(s.cast_id, "shukkin"); }}>{on ? "✓ 出勤" : "出勤"}</button>
                                    ); })()}
                                    <div className="nox-attpre-sub">
                                      {ATT_OPTIONS.filter(([v]) => v !== "shukkin").map(([v, l]) => {
                                        const on = (att?.status ?? "") === v;
                                        return (
                                          <button key={v} type="button" className={on ? "on" : ""} aria-pressed={on}
                                            title={on ? "記録済み（取り消しはできません・選び直してください）" : `${l}として記録`}
                                            onClick={() => { if (!on) void setAtt(s.cast_id, v); }}>{l}</button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                ) : (
                                  <span style={{ color: "var(--v2-muted)" }}>
                                    {ATT_OPTIONS.find(([v]) => v === (att?.status ?? ""))?.[1] ?? "—"}
                                  </span>
                                ))}
                                {view === "pre" && (label || att?.eta) && (
                                  <span className="num sub">
                                    {label}{label && n !== null ? <span style={{ marginLeft: 4, opacity: 0.75 }}>(+{n} 分)</span> : null}
                                    {att?.eta ? <span style={{ marginLeft: label ? 6 : 0 }}>見込み {hmLabelOf(att.eta)}</span> : null}
                                  </span>
                                )}
                                {canRecord && (view === "arrived" || view === "done") && (
                                  <span className="out">
                                    {mig0197On() && punchStore && isManagerUp && (/* ★便 E（0197 用＝裁定455 の 5）: 打刻しない店＝スマホのレジの「今日だけ許可」（register_day_grant_set・取消も同じボタン） */
                                      <button type="button" data-day-grant={dayGrants.has(s.cast_id) ? "1" : "0"} style={{ ...btnLight, padding: "4px 12px", fontSize: 12, borderColor: dayGrants.has(s.cast_id) ? "var(--gold)" : undefined }} title={REGISTER_DAY_GRANT_NOTE}
                                        onClick={() => void toggleDayGrant(s.cast_id)}>{REGISTER_DAY_GRANT_LABEL}{dayGrants.has(s.cast_id) ? " 済" : ""}</button>
                                    )}
                                    {/* ★裁定317／357: 「送り」＝okuriButtonOf（退勤後も営業日内は発行可＝退勤後は送りだけ）。退勤前＝退勤＋送り／退勤後＝送りだけ発行 */}
                                    {(() => { const okb = okuriButtonOf({ canRecord, okuriActual: okuriShow, attStatus: att?.status, hasIn: !!io?.inHm, issuedToday: okuriIssued.has(s.cast_id) }); return okb.show ? (
                                      <button type="button" style={{ ...btnLight, padding: "4px 12px", fontSize: 12, opacity: okb.enabled ? 1 : 0.5 }} data-okuri-issued={okuriIssued.has(s.cast_id) ? "1" : undefined}
                                        disabled={!okb.enabled} title={okb.title}
                                        onClick={() => void openOkuri(s.cast_id, io?.outHm ? "issueOnly" : "outAndIssue")}>送り{okuriIssued.has(s.cast_id) ? "済" : ""}</button>
                                    ) : null; })()}
                                    {view === "arrived" && (
                                    <button type="button" data-gvd-out="1" style={{ ...btnDark, padding: "4px 12px", fontSize: 12, minHeight: 40, opacity: outOn ? 1 : 0.5 }}
                                      disabled={!outOn} title={ob.show ? ob.title : "出勤（出勤・遅刻・同伴）を記録すると押せます"}
                                      onClick={() => void outPressed(s.cast_id)}>退勤</button>
                                    )}
                                  </span>
                                )}
                                {isManagerUp && (
                                  <button type="button" className="nox-today2-tog" data-today-ops-toggle={s.id} aria-expanded={opsOpen}
                                    onClick={() => setOpenOps((p) => { const n = new Set(p); if (n.has(s.id)) n.delete(s.id); else n.add(s.id); return n; })}>{opsOpen ? "閉じる" : "詳細 ⌄"}</button>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="c-state" data-label="状態" style={{ whiteSpace: "nowrap" }}>{/* ★AT2-3: 「確定」の印を折り返し・見切れさせない */}
                          <span className={`nox-stpill ${s.status === "confirmed" ? "ok" : ""}`} title={shiftFlowTitleOf(s.status)} data-flow-stage={shiftFlowStageOf(s.status)}
                            style={s.status === "proposed" ? { color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" } : undefined}>
                            {SHIFT_ST_LABEL[s.status] ?? s.status}
                          </span>
                        </td>
                        {/* ★裁定313（便 X-8-2／X-8-3）: 操作列＝「時刻修正」（裁定310 のモーダル）「減額」（精算調整の登録＝SettlementModal）。owner／manager だけ列ごと描画。
                            減額は委託キャストで遅刻／当欠／早退が検知された行だけ活性（0154 D4 の条件のまま・理由は title）。未確定の行だけ「確認へ」「承認」を足す */}
                      </tr>
                        {isManagerUp && opsOpen && (
                        <tr className="nox-today2-ops" data-today-ops={s.id}>
                        <td className="ops" colSpan={6}>
                          <span className="nox-today2-info" data-today-ops-info="1">
                            <b>{castName(s.cast_id)}</b><span className="num">{fmtWin(s.start_hm, s.end_hm)}</span>
                            {w && <span className="num sub">申請 {fmtWin(w.start_hm, w.end_hm)}</span>}
                          </span>
                          {(() => {
                            const io = punchIO.get(s.cast_id);
                            const isItaku = casts.find((c) => c.id === s.cast_id)?.employment !== "雇用";
                            const tgt = canRecord && isItaku
                              ? detectTargetOf({ attStatus: attOf(s.cast_id, todayDate)?.status, lateMin: io?.inHm ? lateMinutesOf(s.start_hm, io.inHm, lateGraceMin) : 0, outHm: io?.outHm, endHm: s.end_hm })
                              : null;
                            const why = !canRecord ? "減額の登録は当日の分だけできます"
                              : !isItaku ? "雇用キャストの減給は給与画面から登録します"
                              : !tgt ? "遅刻・当欠・早退が検知された行だけ登録できます" : undefined;
                            return (
                              <span className="nox-rowops" data-att-done={io?.outHm ? "1" : undefined}>
                                <button type="button" className="nox-rowbtn" data-adj-btn="1" style={{ opacity: sClosed ? 0.45 : 1 }} disabled={sClosed} /* ★便 X13-G W-11 ⑥: 枠ボタン 44px */
                                  onClick={() => { setAdjTarget(s); setAStart(s.start_hm); setAEnd(s.end_hm); }}>時刻修正</button>
                                {!io?.outHm && penaltiesOn && (/* ★GV-3: sys_penalties OFF の店は減額の口を出さない。★裁定383: 退勤後は「時刻修正」だけ */
                                <button style={{ ...btnLight, opacity: tgt ? 1 : 0.45 }} disabled={!tgt} title={why}
                                  onClick={() => { if (tgt) setSettle({ castId: s.cast_id, shiftId: s.id, target: tgt }); }}>減額</button>
                                )}
                                {SHOW_PROPOSE && !io?.outHm && castConfirm && s.status === "planned" && (
                                  <button style={{ ...btnLight, opacity: sClosed ? 0.45 : 1 }} disabled={sClosed}
                                    onClick={() => void proposeShifts([s.id])}>確認へ</button>
                                )}
                                {!io?.outHm && s.status !== "confirmed" && (
                                  <button style={{ ...btnDark, opacity: sClosed ? 0.45 : 1 }} disabled={sClosed}
                                    onClick={() => confirmShift(s)}>{PROXY_CONFIRM_LABEL}</button>
                                )}
                              </span>
                            );
                          })()}
                        </td>
                        </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* 右カラム（モック .stack）＝時間帯別の充足 ＋ 出勤ボーナス */}
        <div style={{ display: "grid", gap: 14 }}>
          {/* E8-4 #2: 時間帯別充足バー（バンド未設定の日は案内のみ） */}
          <section className="nox-cardtop" style={card}>
            <h2 style={secTitle}>時間帯別の人数</h2>
            {todayBands.length === 0 ? (
              <p style={{ fontSize: 12.5, color: "var(--v2-muted)" }}>
                この曜日の必要人数が未設定です。シフト作成 の「必要人数を設定 ›」から設定できます。
              </p>
            ) : (
              <>
                <BandBars stats={todayBands} />
                {/* ★SC-7（裁定51'）: 終日1本しか無いなら「何時が足りないか」は出せない。
                    出せないことを言い、設定できる面へ送る（教訓25＝分からないものを分かったように見せない）。 */}
                {onlyAllDay(todayBands) && (
                  <div className="nox-inset" style={{ padding: "9px 12px", marginTop: 10 }}>
                    <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: 0, lineHeight: 1.7 }}>
                      <b>時間帯別の内訳は未設定です。</b>
                      いまは1日ぶんの人数だけを見ています（何時が足りないかは分かりません）。
                      時間帯ごとに必要人数を登録すると、この欄が時間帯別に分かれます。
                    </p>
                    <div className="nox-actions" style={{ marginTop: 8 }}><button style={btnLight} onClick={gotoNeeds}>時間帯を設定する</button></div>{/* ★便 M2 M-16: 中央 */}
                  </div>
                )}
              </>
            )}
          </section>
          {/* ★SC-8 ⑦: ストリップの選択日を初期値として渡す（一方向＝パネル内ピッカーは残す）。 */}
          {isManagerUp && bonusOn && <IncentivePanel storeId={storeId} casts={casts} initialDate={todayDate} cutoff={cutoff} />}{/* ★便 GV-C C-5（R-5）: sys_bonus */}
        </div>
      </div>
      </>
      )}

      {/* ── タブ「カレンダー」＝月カレンダー＋日詳細 ── */}
      {/* 段0R その3: >900 はカレンダーと日詳細を横並び（モックの2カラム）・≤900 は縦積み。 */}
      {/* ★裁定406（便 SH-UI-b）① 提出一覧 ★裁定589（12/7 夜・R2a）: 範囲は表示の月（期間の切替・締切まで・今すぐ締め切る・催促は外した）。提出済み／未提出・未提出の名前・提出済みの表（行から希望を処理） */}
      {tab === "submit" && isManagerUp && (() => { const p = monthRange; const sub = submissionOf(p); return (
        <section className="nox-cardtop" style={card} data-shift-submit="1">
          <h2 style={{ ...secTitle, margin: "0 0 4px" }}>提出一覧</h2>
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 10px" }}>表示している月の、キャストの希望の提出状況を見ます。届いた希望はここからでも、下の承認待ちの一覧からでも処理できます。</p>
          <MonthNav disabled={loadBusy} ym={month} today={bizToday} heading="h3" onChange={setMonth} onToday={() => { setMonth(bizToday.slice(0, 7)); setSelDate(bizToday); }} />
          <>
            <div className="nox-kpis3" style={{ marginTop: 10 }}>
              <div className="nox-rs"><div className="l">提出済み</div><div className="v num">{sub.done.length}<small>人</small></div></div>
              <div className="nox-rs"><div className="l">未提出</div><div className="v num" style={{ color: sub.not.length ? "var(--bad)" : undefined }}>{sub.not.length}<small>人</small></div></div>
              <div className="nox-rs"><div className="l">未処理の希望</div><div className="v num">{sub.pending}<small>件</small></div></div>
            </div>
            <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>未提出</h3>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }} data-shift-not-submitted="1">{sub.not.length === 0 ? <span style={{ fontSize: 12.5, color: "var(--sub)" }}>全員提出済みです。</span> : sub.not.map((c) => <span key={c.id} className="nox-stpill" style={{ whiteSpace: "nowrap" }}>{c.name}</span>)}</div>{/* ★裁定590 Q14: 催促のボタンは外した */}
            {sub.noOff.length > 0 && (<>{/* ★下書き 12/10（食い違い 200・決め (A)）: 休み希望だけの人で、この月に休みの希望が無い人（未提出には数えない・赤にしない） */}
              <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>休みの希望なし</h3>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }} data-shift-no-off-wish="1">{sub.noOff.map((c) => <span key={c.id} className="nox-stpill" style={{ whiteSpace: "nowrap" }}>{c.name}</span>)}</div>
            </>)}
            <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>提出済み</h3>
            <div style={{ overflowX: "auto" }}>
              <table className="nox-table" style={{ width: "100%" }}><thead><tr><th style={t.th}>キャスト</th><th style={t.th}>提出内容</th><th style={t.th}>最終提出</th></tr></thead>
                <tbody>{sub.done.map((c) => { const open = openSubmitCast === c.id; const rows = open ? wishRowsOf(wishAll, shifts, c.id, p) : []; const todo = unprocessedWishIdsOf(rows).filter((id) => { const w = rows.find((r) => r.wish.id === id)!.wish; return w.date >= bizToday && !closedOf(w.date, w.start_hm, w.end_hm); }); /* ★下書き 12/8（食い違い 195・案 A）: 過ぎた日の希望は一括採用の対象から外す */ return (
                  <Fragment key={c.id}>
                    <tr data-shift-submitted={c.id} className={open ? "on" : ""} style={{ cursor: "pointer" }} onClick={() => setOpenSubmitCast(open ? null : c.id)} aria-expanded={open}>
                      <td style={t.td}><span className="nox-link" style={{ fontWeight: 700 }}>{open ? "▾ " : "▸ "}{c.name}</span></td>
                      <td style={t.td}>{c.work ? `出勤希望 ${c.work} 日` : ""}{c.work && c.off ? "・" : ""}{c.off ? `休み ${c.off} 日` : ""}</td>
                      <td className="num" style={t.td}>{c.last ? c.last.slice(5, 10).replace("-", "/") : "—"}</td>
                    </tr>
                    {open && (
                      <tr data-shift-submit-detail={c.id}><td colSpan={3} style={{ ...t.td, padding: "8px 6px 12px" }}>{/* ★便 SH-UI-b2 B2-3: そのキャスト・その期間の希望一覧＝③シフト配置と同じ RPC・同じ 4 状態（裁定380／345／406）。締切前でも処理できる */}
                        <div className="nox-cta" style={{ marginBottom: 8 }}>
                          <button type="button" style={{ ...btnDark, opacity: todo.length ? 1 : 0.45 }} disabled={!isManagerUp || todo.length === 0} data-submit-bulk={c.id}
                            onClick={() => { void approveAllWishes(todo); }}>希望どおり一括採用（{todo.length} 件）</button>
                        </div>
                        <div className="nox-wishrows" data-submit-rows={c.id}>
                          {rows.length === 0 && <p style={{ fontSize: 12.5, color: "var(--sub)", margin: 0 }}>この月の希望はありません。</p>}
                          {rows.map((r) => (
                            <div key={r.wish.id} className="nox-wishrow" data-wish-state={r.state}>
                              <span className="num">{mdDowOf(r.wish.date)}</span>
                              <span className="num">{(r.wish.kind ?? "work") === "off" ? "休み希望" : `${hmLabelOf(r.wish.start_hm)}–${hmLabelOf(r.wish.end_hm)}`}</span>
                              <span className={`nox-stpill ${r.state === "確定" ? "ok" : r.state === "見送り" ? "ng" : r.state === "調整中" ? "warn" : ""}`}>{r.state}</span>
                              <span className="nox-wishrow-acts">
                                {r.state === "未処理" && isManagerUp && (r.wish.kind ?? "work") === "work" && r.wish.date >= bizToday && (<>
                                  <button type="button" style={{ ...btnDark, ...t.btnSm }} disabled={closedOf(r.wish.date, r.wish.start_hm, r.wish.end_hm)} title={closedOf(r.wish.date, r.wish.start_hm, r.wish.end_hm) ? "定休日のため採用できません（見送りは可）" : "希望どおり採用して確定"} onClick={() => void decide(r.wish.id, true)}>希望どおり採用</button>
                                  <button type="button" style={{ ...btnLight, ...t.btnSm }} onClick={() => { setAdjWish(r.wish); setWStart(r.wish.start_hm); setWEnd(r.wish.end_hm); }}>調整</button>
                                  <button type="button" style={{ ...btnLight, ...t.btnSm }} onClick={() => void decide(r.wish.id, false)}>見送り</button>
                                </>)}
                                {r.state === "未処理" && isManagerUp && ((r.wish.kind ?? "work") === "off" || r.wish.date < bizToday) && (/* ★下書き 12/8（食い違い 195・案 A）: 過ぎた日の希望も「見送り」だけ */
                                  <button type="button" style={{ ...btnLight, ...t.btnSm }} onClick={() => void decide(r.wish.id, false)}>見送り</button>
                                )}
                                {r.state === "調整中" && r.shift && isManagerUp && (
                                  <button type="button" style={{ ...btnLight, ...t.btnSm }} onClick={() => { setAdjTarget(r.shift!); setAStart(r.shift!.start_hm); setAEnd(r.shift!.end_hm); }}>再調整</button>
                                )}
                              </span>
                            </div>
                          ))}
                        </div>
                      </td></tr>
                    )}
                  </Fragment>
                ); })}{sub.done.length === 0 && <tr><td colSpan={3} style={{ ...t.td, color: "var(--sub)" }}>まだ提出はありません。</td></tr>}</tbody></table>
            </div>
          </>
        </section>
      ); })()}
      {/* ★裁定406 配置の頭 ★裁定589・590 Q9（12/7 夜・R2a）: 期間の切替と「④ 公開シフトへ」は外した。代わりに「これから 14 日の不足日」（旧 ④ の不足日＝期間ごと）を置く。承認リストと月カレンダーは従来の queue／calendar パネル */}
      {(tab === "queue" || tab === "calendar") && isManagerUp && (<>{/* ★シフトの便 3（相談役 12/21 夜の 3）: シフト作成＝期間・切り替え・全部入れる・表・数・確定だけ。「② シフト配置／希望を見ながら…／閉じる ▴」と「確定シフト」の帯の見出しは外した（いつも開く）。必要人数は 1 行「必要人数を設定 ›」から窓で */}
        <button type="button" onClick={() => setNeedsOpen(true)} data-shift-needs-open="1" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", minHeight: 48, padding: "8px 16px", margin: "0 0 10px", background: "transparent", border: "1px solid var(--line2)", borderRadius: 10, color: "var(--ink)", fontSize: 16, fontWeight: 800, textAlign: "left", cursor: "pointer" }}>
          <span>必要人数を設定</span><span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>{needsUniform !== null && <span className="num" style={{ fontSize: 14, fontWeight: 400, color: "#b9c3d0" }} data-shift-needs-uniform={needsUniform}>1 日あたり <b style={{ fontSize: 16, color: "var(--ink)" }}>{needsUniform}</b> 人</span>}<span aria-hidden="true">›</span></span>
        </button>
        <section className="nox-cardtop" style={{ ...card, marginBottom: 12, overflow: "clip" /* ★便 C の直し s（相談役 12/21）: card の overflow hidden は送りの箱になり、確定の帯の sticky が画面でなくこの箱の下を基準にしていた＝clip は送りの箱を作らない */ }} data-shift-place-plan="1"><PlanBoard storeId={storeId} cutoff={cutoff} casts={casts} canEdit={isManagerUp} onDone={() => void load()} offOnlyIds={casts.filter((c) => resolveWishMode(c.shift_request_mode, storeSj?.shift_request_mode === "off_only" || storeSj?.shift_request_mode === "store" ? storeSj.shift_request_mode : "shift") === "off_only").map((c) => c.id)} comps={comps} canSeeLabor={canSeeLabor}
          wishList={storeDecides ? null : { n: wishes.length, open: () => setTab("submit") }} /* ★便 4 の 1-2: 件数は提出一覧のタブの札と同じ */
          howtoExtra={<ShiftFlow storeDecides={storeDecides} />}
          altViews={{
            cal: <><div className="nox-shift-mnav"><MonthNav disabled={loadBusy} ym={month} today={bizToday} heading="h3" onChange={setMonth} onToday={() => { setMonth(bizToday.slice(0, 7)); setSelDate(bizToday); }} /></div>{placeMonthJsx}</>, /* ★シフトの便 3: 新しいセル（前は placeCalJsx） */
          }}
          onPickCast={(id) => { setAddDate(month === bizToday.slice(0, 7) ? bizToday : `${month}-01`); setAddStatus("confirmed"); setAddCast(casts.find((c) => c.id === id) ?? null); setAddModal(true); }} /* ★便 C の r の直し（相談役 12/21）: 表の名前＝前の「名前から複数日」の窓（＋ キャスト別にまとめて追加と同じ開き方・その人を選んだ形） */ /* ★便 C の q・r（相談役 12/19 17:45・Agoora の決め）: シフトの流れは手順の中へ（字はそのまま）・前の入れ方 2 つ（月カレンダー＝日を押すとその日の割当／人から組む＝スタッフ別と名前から複数日）を同じ部品で切り替えから出す */ /* ★シフトの便 2: 未提出の赤（休みのみの人は数えない）・予想人件費（今ある計算を読むだけ）・右端のノルマ（owner／manager だけ） */ /></section>
      </>)}
      {(tab === "queue" || tab === "calendar") && !isManagerUp && (/* ★シフトの便 3: 直せない人（シフトの許可の無いスタッフ）は月カレンダーを見るだけ（前は「配置を組む」の月カレンダー＝出さない旗の後ろ） */
        <section className="nox-cardtop" style={card} data-shift-month-view="1">
          <MonthNav disabled={loadBusy} ym={month} today={bizToday} heading="h3" onChange={setMonth} onToday={() => { setMonth(bizToday.slice(0, 7)); setSelDate(bizToday); }} />
          {placeMonthJsx}
        </section>
      )}
      {SHOW_PLACE_BUILD /* ★シフトの便 3: Agoora の決めが出るまで消さない（相談役 12/21 夜）＝これから 14 日の不足日 */ && (tab === "queue" || tab === "calendar") && isManagerUp && fixOpen && (
        <section className="nox-cardtop" style={card} data-shift-place-head="1">
          <h3 style={{ fontSize: 13, margin: "4px 0 6px" }} data-shift-short-ahead-head="1">これから {SHORT_DAYS_AHEAD} 日の不足日 <span className="num" style={{ color: shortAhead.length ? "var(--bad)" : "var(--sub)" }}>{shortAhead.length} 日</span></h3>
          <div style={{ display: "grid", gap: 6 }} data-shift-short-days="1">
            {shortAhead.map((ymd) => { const st = dayStat(ymd); return (
              <div key={ymd} className="nox-shortday" data-shift-short-day={ymd}><span className="num" style={{ whiteSpace: "nowrap" }}>{ymd.slice(5).replace("-", "/")}（{DOW[dowOf(ymd)]}）　{st.assigned}/{st.required}　<b style={{ color: "var(--bad)" }}>あと {st.required - st.assigned}</b></span>
                <button type="button" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap" }} onClick={() => goPlaceDay(ymd)}>この日に配置する</button></div>
            ); })}
            {shortAhead.length === 0 && <p style={{ fontSize: 12.5, color: "var(--sub)", margin: 0 }}>これから {SHORT_DAYS_AHEAD} 日に不足の日はありません（必要人数を決めていない日は数えません）。</p>}
          </div>
        </section>
      )}
      {(tab === "submit" || (storeDecides && tab === "queue")) && (/* ★シフトの便 3（相談役 12/21 夜の 3）: 承認待ちの一覧は提出一覧のタブへ（店が決める店は提出一覧が無い＝シフト作成の下） */
      <section className="nox-cardtop" style={{ ...card, marginTop: tab === "submit" ? 14 : undefined }} data-shift-wait="1">
        {(() => {
          const planned = waitShifts.filter((x) => x.status === "planned"); // ★下書き 12/8（食い違い 195）: 日を区切らず読んだ確認待ち
          const proposed = waitShifts.filter((x) => x.status === "proposed");
          // ★便 SH-UI-c2 C2-17 ④（相談役案）: 集計の「希望どおり」＝未処理の希望のうち定休日でない件数（＝一括採用の対象＝N が同じ数になる）・「要調整」＝定休日の希望（そのままでは採用できない）。
          //   旧＝planned／proposed の時刻一致（採用後の調整の有無）を数えていたため、一括採用の N（未処理の希望）と食い違っていた（8≠7）。
          // ★2026-11-20（相談役 ②・Agoora の返事）: 休みの希望は一括採用の数と対象から外す（採用できない＝見送りだけ）。要調整にも数えない（定休日の出勤希望だけ）
          // ★下書き 12/8（食い違い 195・案 A）: 過ぎた日（今日の営業日より前）の未処理の希望も一括採用の数と対象から外す（行は「見送り」だけ＝休みの希望と同じ扱い）。要調整にも数えない
          const isOffWish = (w: { kind?: string | null; date: string }) => (w.kind ?? "work") === "off" || w.date < bizToday;
          const ids = wishes.filter((w) => !isOffWish(w) && !closedOf(w.date, w.start_hm, w.end_hm)).map((w) => w.id);
          const adjustN = wishes.filter((w) => !isOffWish(w) && closedOf(w.date, w.start_hm, w.end_hm)).length;
          const applicants = new Set(wishes.map((w) => w.cast_id)).size;
          const waiting = planned.length + proposed.length; // 確認待ち（調整中＋送り返し）
          const head = queueHeadTextOf({ pending: wishes.length, asIs: ids.length, adjust: adjustN, waiting });
          const any = wishes.length + waiting > 0;
          // ★裁定345／380: 3 段＝審査中（キャスト希望）→採用・確認待ち（調整中＝planned／送り返し＝proposed）→採用・確定
          const steps: Array<[string, string, number]> = [
            ["1", `${WISH_STATE_LABEL.pending}（キャスト希望）`, wishes.length],
            ["2", SHOW_PROPOSE ? `${WISH_STATE_LABEL.accepted_wait}（調整中 ${planned.length}・送り返し ${proposed.length}）` : `${WISH_STATE_LABEL.accepted_wait}（調整中 ${waiting}）`, waiting],
            ["3", WISH_STATE_LABEL.accepted_fixed, shifts.filter((x) => x.status === "confirmed").length],
          ];
          return (
            <>
              {/* ★便 SH-UI-c2 C2-17 ①②④: 1 行の見出し（押すと開く・端末に記憶）・説明は「？」・右端は合計 */}
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <button type="button" data-queue-toggle="1" aria-expanded={queueOpen && any} disabled={!any} onClick={toggleQueue}
                  style={{ all: "unset", cursor: any ? "pointer" : "default", display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 800, color: "var(--ink)" }}>
                  <span data-queue-head-text="1">{head}</span>{any && <span aria-hidden style={{ color: "var(--sub)" }}>{queueOpen ? "▾" : "▸"}</span>}
                </button>
                <details className="nox-help" style={{ fontSize: 11, color: "var(--sub)" }} data-queue-help="1">
                  <summary style={{ cursor: "pointer", display: "inline-block", width: 20, height: 20, lineHeight: "20px", textAlign: "center", borderRadius: 999, border: "1px solid var(--line2)", fontWeight: 800 }} aria-label="承認待ちの説明">？</summary>
                  <p style={{ margin: "6px 0 0", lineHeight: 1.7 }}>{SHOW_PROPOSE ? "" : <>希望どおり採用＝即確定。時間を変えるときは「調整」から確定します（調整中の行は、行の「{PROXY_CONFIRM_LABEL}」か「この N 件を{PROXY_CONFIRM_LABEL}」で確定できます）。</>}{SHOW_PROPOSE && <>希望どおり採用＝即確定。時間を変えるときは「調整」から、確定するか、キャストへ送り返して確認を待つかを選びます（調整中の行と送り返した行は、行の「{PROXY_CONFIRM_LABEL}」か「この N 件を{PROXY_CONFIRM_LABEL}」で確定できます）。</>}</p>{/* ★下書き 12/8（食い違い 223）: 行の「確定」は調整中（planned）と送り返し（proposed）の両方の行に出る・「この N 件を確定」も両方を含む＝旧「送り返したまま放置された分だけ」は合わない */}
                </details>
                {any && <span className="nox-stpill" style={{ marginLeft: "auto" }} data-queue-total="1">{queueTotalTextOf(wishes.length, waiting)}</span>}
              </div>
              {queueOpen && any && (
                <>
                  {/* ★便 SH-UI-c2 C2-17 ③: 開いたときの並び＝集計 4 つ → 主ボタン（中央・1 本）→ 副ボタン（0 件は非表示）→ 3 段 → 日付順／人ごと → 一覧 */}
                  <div className="nox-inset" style={{ padding: "8px 12px", margin: "10px 0", display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "6px 12px" }} data-queue-kpi="1">
                    {([["未処理", wishes.length, "件"], ["申請者", applicants, "人"], ["希望どおり", ids.length, "件"], ["要調整", adjustN, "件"]] as const).map(([l, v, u]) => (
                      <span key={l} style={{ fontSize: 12 }} data-queue-kpi-item={l}>
                        <span style={{ color: "var(--sub)", fontSize: 11 }}>{l}</span><br />
                        <b className="num" style={{ fontSize: 14, color: l === "要調整" && v > 0 ? "var(--gold2)" : "var(--ink)" }} data-queue-kpi-value={v}>{v}<small style={{ fontWeight: 400, fontSize: 10, marginLeft: 2 }}>{u}</small></b>
                      </span>
                    ))}
                  </div>
                  {isManagerUp && ids.length > 0 && (
                    <div className="nox-cta" style={{ margin: "0 0 8px" }}>
                      <button type="button" style={t.btnPrimary56} title="表示中の希望（定休日と過ぎた日を除く）をまとめて希望どおり採用し、その場で確定します" data-wish-bulk="1" onClick={() => void approveAllWishes(ids)}>
                        希望どおり一括採用（{ids.length}件）
                      </button>
                    </div>
                  )}
                  {isManagerUp && (planned.length > 0 || proposed.length > 0) && (
                    <div className="nox-actions" style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }} data-queue-sub="1">
                      {SHOW_PROPOSE && planned.length > 0 && <button style={btnLight} title="調整中（planned）の全件をキャストへ送り返します（確認待ち）" data-queue-sendback={planned.length} onClick={() => void proposeShifts(planned.map((x) => x.id))}>調整中を送り返す（{planned.length}）</button>}
                      {(planned.length + proposed.length) > 0 && <button style={btnDark} title="確認待ち（管理者確認／キャスト確認）をまとめて採用・確定します（62件ずつ順に送ります）" data-queue-proxy={planned.length + proposed.length} onClick={() => void confirmBulkShifts([...planned, ...proposed].map((x) => x.id))}>この {planned.length + proposed.length} 件を確定</button>}
                    </div>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 7, overflowX: "auto", flexWrap: "wrap", marginBottom: 12 }}>
                    {steps.map(([n, label, cnt], idx) => (
                      <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 7 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", fontSize: 10.5, color: cnt > 0 ? "var(--v2-text)" : "var(--v2-muted)" }}>
                          <i style={{ width: 20, height: 20, borderRadius: "50%", display: "grid", placeItems: "center", fontStyle: "normal", fontSize: 9, border: "1px solid var(--line)", color: cnt > 0 ? "var(--champ)" : "var(--v2-muted)" }}>{n}</i>
                          {label}
                          <span className="num" style={{ fontWeight: 800 }}>{cnt}</span>
                        </span>
                        {idx < steps.length - 1 && <span style={{ color: "var(--v2-muted)" }}>→</span>}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </>
          );
        })()}
        {queueOpen && (() => {
          type Row = { key: string; castId: string; date: string; wishHm: string | null; nowHm: string | null;
            stage: string; kind: "wish" | "planned" | "proposed"; wish?: Wish; shift?: Shift };
          const rows: Row[] = [
            ...wishes.map((w) => ({ key: `w${w.id}`, castId: w.cast_id, date: w.date,
              wishHm: fmtWin(w.start_hm, w.end_hm), nowHm: null, stage: `${WISH_STATE_LABEL.pending}（キャスト希望）`, kind: "wish" as const, wish: w })), // ★裁定345
            ...waitShifts.map((x) => { // ★下書き 12/8（食い違い 195）: 確認待ちは日を区切らず読んだ行（見出しの数と同じ範囲）
              const w = x.wish_id ? wishAll.find((y) => y.id === x.wish_id) : undefined;
              return { key: `s${x.id}`, castId: x.cast_id, date: x.date,
                wishHm: w ? fmtWin(w.start_hm, w.end_hm) : null, nowHm: fmtWin(x.start_hm, x.end_hm),
                stage: wishStateTextOf("accepted", x.status as "planned" | "proposed", castConfirm), // ★裁定345: 「採用・確認待ち（管理者確認／キャスト確認待ち／店の確定待ち）」＝/mine と同じ純関数（旧 245-1 の語は廃止）
                kind: x.status as "planned" | "proposed", shift: x };
            }),
          ].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
          // ★B4-b 裁定219（H20）: 人ごと＝名前順→日付順（既定は現行の日付順・値と操作は不変）
          if (queueGroup === "cast") rows.sort((a, b) => castName(a.castId).localeCompare(castName(b.castId), "ja") || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
          const countOf = (castId: string) => rows.filter((r) => r.castId === castId).length;
          if (rows.length === 0) return <p style={{ fontSize: 13, color: "var(--sub)" }}>未処理のシフト希望はありません。</p>;
          return (
            <div className="nox-tablewrap">
              <div className="nox-seg" style={{ display: "inline-flex", marginBottom: 8 }}>
                {([["date", "日付順"], ["cast", "人ごと"]] as const).map(([k, label]) => (
                  <button key={k} type="button" className={queueGroup === k ? "on" : ""} onClick={() => setQueueGroup(k)}>{label}</button>
                ))}
              </div>
              <ResponsiveTable>{/* ★裁定382（GV-B W-1）: 承認待ち＝<600 は 1 行 1 カード */}
              <table className="nox-table cardrows nox-rtable">
                <thead>
                  <tr><th>スタッフ</th><th>勤務日</th><th>希望／提案時間</th><th>現在の段階</th><th>操作</th></tr>{/* ★X-8-11: ≤899px は行をカード化（.nox-table.cardrows・1 段目 名前・日・時間・段階／2 段目 操作を 2 分割全幅） */}
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const closed = r.wish
                      ? closedOf(r.wish.date, r.wish.start_hm, r.wish.end_hm)
                      : closedOf(r.shift!.date, r.shift!.start_hm, r.shift!.end_hm);
                    // ★B4-b 裁定219: 人ごと表示ではキャストの先頭行に見出し行（名前・件数）を差す
                    const head = queueGroup === "cast" && (i === 0 || rows[i - 1].castId !== r.castId);
                    const collapsed = queueGroup === "cast" && qClosed.has(r.castId); // ★裁定380: キャスト別折りたたみ
                    return (
                      <Fragment key={r.key}>
                      {head && (
                        <tr>
                          <td colSpan={5} className="grp" style={{ fontSize: 12, fontWeight: 800, color: "var(--champ)", background: "var(--card2)", padding: 0 }}>
                            <button type="button" data-queue-cast={r.castId} aria-expanded={!collapsed} style={{ all: "unset", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, width: "100%", minHeight: 44, padding: "0 10px", boxSizing: "border-box" }}
                              onClick={() => setQClosed((prev) => { const n = new Set(prev); if (n.has(r.castId)) n.delete(r.castId); else n.add(r.castId); return n; })}>
                              <span aria-hidden style={{ color: "var(--sub)" }}>{collapsed ? "▸" : "▾"}</span>
                              {castName(r.castId)} <span className="num" style={{ fontWeight: 400, color: "var(--sub)" }}>（{countOf(r.castId)}件）</span>
                            </button>
                          </td>
                        </tr>
                      )}
                      {!collapsed && (<tr>
                        <td>{castName(r.castId)}</td>
                        <td className="num">{r.date}</td>
                        <td>
                          {/* ★裁定137（v4.1 H21）: 差分はモック逐語「本人希望 → 管理側」の横並び（値と出所は不変） */}
                          {r.wish?.kind === "off" && <span data-queue-off="1">休み希望</span>}{/* ★2026-11-19 夜（相談役 ② の C・通しの場面 13）: 人ごとの並びで休みの希望の行は時間の欄が空だった＝日付順の並びと同じ語を出す（ボタンの出し分けは変えない＝報告に残す） */}
                          {r.wishHm && <span className="num" style={{ color: r.nowHm ? "var(--v2-muted)" : undefined }}>本人希望 {r.wishHm}</span>}
                          {r.nowHm && (
                            <span className="num" style={{ marginLeft: r.wishHm ? 6 : 0 }}>
                              {r.wishHm ? <><span style={{ color: "var(--v2-muted)" }}>→</span> 管理側 </> : ""}{r.nowHm}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="nox-stpill" style={r.kind === "proposed" ? { color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" } : undefined}>
                            {r.stage}
                          </span>
                          {closed && <span style={{ display: "block", fontSize: 10.5, color: "var(--bad)", fontWeight: 700, marginTop: 2 }}>定休日</span>}
                          {r.shift && declineTextOf(r.shift) && <span data-queue-declined="1" style={{ display: "block", fontSize: 10.5, color: "var(--gold2)", fontWeight: 700, marginTop: 2 }}>{declineTextOf(r.shift)}</span>}{/* ★便 ON-3（0176 ★5 (c)・裁定406）: 本人が辞退＝planned に戻っている */}
                        </td>
                        <td className="ops">
                          {isManagerUp && r.kind === "wish" && ((r.wish!.kind ?? "work") === "off" || r.wish!.date < bizToday) && (/* ★下書き 12/8（食い違い 195・案 A）: 過ぎた日の希望も「見送り」だけ *//* ★2026-11-20（相談役 ②・Agoora の返事）: 休みの希望の行は「見送り」だけ（日付順の並びと同じ＝採用は shift_wish_decide が off wish で拒む） */
                            <span className="nox-rowops" data-queue-off-ops="1">
                              <button style={btnLight} onClick={() => decide(r.wish!.id, false)}>見送り</button>
                            </span>
                          )}
                          {isManagerUp && r.kind === "wish" && (r.wish!.kind ?? "work") !== "off" && r.wish!.date >= bizToday && (
                            <span className="nox-rowops">
                              <button style={{ ...btnDark, opacity: closed ? 0.45 : 1 }} disabled={closed}
                                title={closed ? "この希望日は定休日に設定されています（見送りは可能）" : undefined}
                                onClick={() => decide(r.wish!.id, true)}>希望どおり採用</button>
                              <button style={{ ...btnLight, opacity: closed ? 0.45 : 1 }} disabled={closed} data-wish-adjust-btn="1"
                                onClick={() => { setAdjWish(r.wish!); setWStart(r.wish!.start_hm); setWEnd(r.wish!.end_hm); }}>調整</button>{/* ★裁定380: 調整して確定／送り返す */}
                              <button style={btnLight} onClick={() => decide(r.wish!.id, false)}>見送り</button>
                            </span>
                          )}
                          {isManagerUp && r.kind === "planned" && (
                            <span className="nox-rowops">
                              <button style={{ ...btnDark, opacity: closed ? 0.45 : 1 }} disabled={closed} data-queue-confirm-one={r.shift!.id}
                                onClick={() => void confirmOne(r.shift!.id)}>{PROXY_CONFIRM_LABEL}</button>{/* ★便 M-12 ③: 管理者確認の行にも「確定」（調整・送り返す・削除の左） */}
                              <button style={{ ...btnLight, opacity: closed ? 0.45 : 1 }} disabled={closed}
                                onClick={() => { setAdjTarget(r.shift!); setAStart(r.shift!.start_hm); setAEnd(r.shift!.end_hm); }}>調整</button>{/* ★裁定380: 調整して確定／送り返す（代行確定は送り返し放置分のみ＝planned には出さない） */}
                              {SHOW_PROPOSE && <button style={{ ...btnLight, opacity: closed ? 0.45 : 1 }} disabled={closed}
                                onClick={() => void proposeShifts([r.shift!.id])}>送り返す</button>}
                              {/* ★N4（H30）: shift_remove の UI 結線（計画中の行を削除・wish 由来は希望へ戻る） */}
                              <button style={{ ...btnLight, color: "var(--bad)" }} onClick={() => void removeShift(r.shift!)}>削除</button>
                            </span>
                          )}
                          {isManagerUp && r.kind === "proposed" && (
                            <span className="nox-rowops">
                              <button style={{ ...btnLight, opacity: closed ? 0.45 : 1 }} disabled={closed}
                                onClick={() => { setAdjTarget(r.shift!); setAStart(r.shift!.start_hm); setAEnd(r.shift!.end_hm); }}>再調整</button>
                              <button style={btnLight} onClick={() => void demoteShift(r.shift!)}>差し戻す</button>
                              {/* ★裁定245-2: 行の確定（実行＝青塗り）＝shift_confirm_bulk を 1 件で */}
                              <button style={{ ...btnDark, opacity: closed ? 0.45 : 1 }} disabled={closed}
                                onClick={() => void confirmOne(r.shift!.id)}>{PROXY_CONFIRM_LABEL}</button>
                              <button style={{ ...btnLight, color: "var(--bad)" }} onClick={() => void removeShift(r.shift!)}>削除</button>
                            </span>
                          )}
                        </td>
                      </tr>)}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
              </ResponsiveTable>
            </div>
          );
        })()}
      </section>
      )}

      {/* ── タブ「確定シフト」＝登録フォーム＋今後の一覧（段0R その3 でタブを独立させた・中身と RPC は不変）── */}
      {/* ── ★SD V2-2（設計書 §5）: 計画バー＋4段フロー＋自動配置＋配置ルール（build タブ・manager 以上）──
          教訓25＝表示と状態は同コミット: 4段の中2段（proposed）は mig0101 の status 3値化で実体を持った。 */}
      {/* ── タブ「シフト作成」＝計画・配置 ──
          ★DP-R S7/S8/S9/S13（教訓26）でモックの create パネルへ追随:
            S7 計画バー（planbar = 見出し＋計画期間/希望締切＋状態バッジ＋「下書き保存」「スタッフに公開して確定」）
               ＋ warnbanner（未処理希望の告知＋承認待ちへの導線）＋ plan-kpis 4枚
               （配置済み／予定勤務時間／予想人件費／人員不足日＝モック逐語の4項目）。
            S8 レイアウトは**2カラム**（モック .planner-grid = minmax(570px,1.25fr) minmax(300px,.75fr)
               ≒ 既存 .nox-2col）。左=配置を組む／右=必要人数＋配置ルール。
            S9 「配置を組む」に**月カレンダー ⇄ スタッフ別**の表示切替（モック .plan-tools > .seg）。
               （旧）出所（auto／manual）の色分けは ★便 SH-UI-c2 C2-19 ④ で撤去。
            S13 必要人数は右カラム（従来はタブ最下部）。
          ★モックに在るが実体が無いものは描かない（教訓25）: ポジション軸（裁定③・SD-6）／
            配置ルールの「優先順位」seg（shift_rules は max_consec_days・min_month_min の2列のみ）／
            「AI最適化」の語（実体は説明可能な貪欲法＝裁定④の2鍵）。 */}
      {/* ★裁定589-b・590 Q8（12/7 夜・R2a）: ④ 公開シフト（期間の切替・キャストに公開する・赤の「まだ公開していません」・作成中に戻す・締切を延ばす＝裁定574・不足日）は外した＝公開の段が無い。不足日は配置の頭の「これから 14 日」へ */}
      {SHOW_PLACE_BUILD /* ★シフトの便 3: 「配置を組む」は出さない＝Agoora の決めが出るまで消さない（相談役 12/21 夜） */ && (tab === "calendar" || tab === "queue") && (!isManagerUp || fixOpen) && (
        <div>
          <section className="nox-cardtop" style={card} data-shift-place-cal="1">
            {/* ★便 SH-UI-c2 C2-18 ⑤: 「配置を組む」（月カレンダー ⇄ スタッフ別・＋ キャスト別にまとめて追加）は ① から ③ へ */}
            {isManagerUp && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }} data-shift-plantools="1">
                <div>
                  <h3 style={{ ...secTitle, margin: 0, fontSize: 14 }}>配置を組む</h3>
                  <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "2px 0 0" }}>日のセルを押すとその日の配置。キャストからまとめて足すときは「＋ キャスト別にまとめて追加」。</p>
                </div>
                <span className="nox-plantools">
                  <div className="nox-seg">
                    <button className={planView === "cal" ? "on" : ""} onClick={() => setPlanView("cal")}>月カレンダー</button>
                    <button className={planView === "staff" ? "on" : ""} onClick={() => setPlanView("staff")}>スタッフ別</button>
                  </div>
                  <button style={btnDark} onClick={() => { setAddDate(month === bizToday.slice(0, 7) ? bizToday : `${month}-01`); setAddStatus("confirmed"); setAddCast(null); setAddModal(true); }}>＋ キャスト別にまとめて追加</button>
                </span>
              </div>
            )}
            {/* ★306-6: 年月見出し・‹ ›・今月＝共用部品 MonthNav（見出しは sticky＝306-1） */}
            <MonthNav disabled={loadBusy} ym={month} today={bizToday} heading="h2" sticky onChange={setMonth} onToday={() => { setMonth(bizToday.slice(0, 7)); setSelDate(bizToday); }} />{/* ★裁定589: 募集期間の注記は外した（期間が無い） */}
            {/* ★DP-R S5: モックの month-summary 帯（確定人時／予想人件費／人員不足日／未処理希望）。
                すべて**取得済み state の再形**＝新規クエリなし。予想人件費は既存 fcByDate の月合算
                （E8-4 #4 と同値）で manager 以上のみ。時給未設定が混じる月は「概算」と併記する。 */}
            {(() => {
              const inMonth = shifts.filter((x) => x.date.slice(0, 7) === month);
              const confMin = inMonth.filter((x) => x.status === "confirmed")
                .reduce((acc, x) => acc + spanMinutes(x.start_hm, x.end_hm), 0);
              // ★SC-7（裁定53'）: 今日以降だけを数える（過ぎた日の不足は手遅れ＝打つ手がない）。
              //   ラベルも「人員不足日（今後）」に変え、何を数えた数字なのかを名前で示す。
              // ★裁定589（12/7 夜・R2a）: 「期間のある日だけ」の絞りは外した＝表示月の今日以後の日すべて（必要人数があり足りない日）
              const shortDays = calCells.filter((ymd): ymd is string => !!ymd).filter((ymd) => !isPast(ymd)).filter((ymd) => { const st = dayStat(ymd); return st.required > 0 && st.assigned < st.required; }).length;
              const pend = wishAll.filter((w) => w.status === "pending").length;
              return (
                <div className="nox-repsum" style={{ marginTop: 10 }}>
                  <div className="nox-rs"><div className="l">確定人時</div><div className="v num">{Math.round(confMin / 60)}<small>h</small></div></div>
                  <div className="nox-rs">
                    <div className="l">予想人件費</div>
                    <div className="v num">{canSeeLabor ? yen(monthFcTotal) : "—"}</div>
                  </div>
                  <div className="nox-rs" data-shift-short-days-kpi={shortDays}><div className="l"><NoteParts text={SHORT_DAYS_MONTH_LABEL} cuts={["不足日"]} /></div>{/* ★下書き 12/10（食い違い 197・決め (B)）: 字だけ＝範囲を札の名で示す（数え方は今のまま） */}<div className="v num">{shortDays}<small>日</small></div></div>
                  <div className="nox-rs"><div className="l">未処理希望</div><div className="v num">{pend}<small>件</small></div></div>
                </div>
              );
            })()}
            {SHOW_PLACE_BUILD && confirmCta}{/* ★裁定253 R12: 仮シフト＝KPI 4 枚の下 */}
            {/* ★便 SH-UI-c2 C2-19（B2-1 を上書き）: 凡例＝カレンダー上部に 2 列（進行状況 5／充足状況 4・390px は 2 段）・セル＝地色は充足・右上バッジは進行・中央「確定/必要」「あと N 名」（CalCell） */}
            {planView === "cal" ? placeCalJsx : staffMatrixJsx}{/* ★便 C の r（12/19 17:45）: 月カレンダーは placeCalJsx に出した（シフト作成の切り替えからも同じ物を出す・中身は 1 字も変えていない） */}
            <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "8px 0 0" }}>
              セル＝地色は必要人数の充足・中央は確定/必要人数（時間帯バンドのピーク値）。必要人数は下の「必要人数（曜日・時間帯別）」設定を参照します。
              {/* ★SC-8（裁定57）: 日詳細をモーダルへ統一＝押したその場で開く。 */}
              <b>日を押すとその日の割当が開きます。</b>
            </p>
            {/* ★下書き 12/8（食い違い 225）: 下の色の点の凡例（段0R その3・充足／やや不足／不足／未設定）は外した＝上の CalLegend と同じ 4 色の 2 回目 */}
            {/* ★裁定577（束 H・見た目の崩れ 2）: 上の説明（セル＝地色は必要人数の充足・右上は期間の進行…）とほぼ同じ文の 2 回目（旧の 2 回目の段落）を外した */}
            {/* E8-4 #4: 予想人件費の月次ロールアップ（fcByDate の表示月合算＝新規計算なし・manager 以上） */}
            {canSeeLabor && monthFcTotal > 0 && (
              <>
                <div className="nox-moneyrow" style={{ marginTop: 10 }}>
                  <span>予想人件費（{my}年{mm}月合計{monthFcHasUnknown ? "・時給未設定の日あり" : ""}）</span>
                  <b className="num">{yen(monthFcTotal)}</b>
                </div>
                <p className="nox-moneynote">
                  表示月の全日のシフト時間×基本時給の概算合計です（時間帯の時給とスタッフの分は入りません）。バック・控除は含みません。実際の給与とは異なります。
                </p>
              </>
            )}
          </section>

        {/* ★0125（裁定112-A）: 必要人数カードを build タブ右カラムからここ（仮シフト）へ移設＝
            セル状態色・ピーク表示と同居（見る場所と設定する場所の一致）。中身は移設前の逐語。 */}
        {/* ★シフトの便 3（相談役 12/21 夜の 3）: 必要人数（曜日・時間帯別）のカードはシフトの中の窓へ動かした（needsOpen・中身は前のまま・直せる人も前のまま） */}

        </div>
      )}

      {/* ── タブ「承認待ち」＝希望の審査（段0R その3 でタブを独立させた・中身と RPC は不変）── */}
      {/* ── タブ「承認待ち」＝希望の審査 ──
          ★DP-R S10/S11（教訓26）でモックの pendingPanel へ追随:
            S10 4段フロー（.workflow）は**この面**に置く（V2-2 でシフト作成タブに置いたのを移設）。
                モックの4段 = 1キャスト希望 → 2管理者確認・時間調整 → 3キャスト確認 → 4シフト確定。
            S11 一覧は**表**（スタッフ／勤務日／希望・提案時間／現在の段階／操作 の5列＝モック逐語）。
          ★「未処理」の実体は3段ぶん = pending の希望 ＋ planned のシフト（管理者の確認待ち）
            ＋ proposed のシフト（キャストの確認待ち）。段4（確定）はここには出ない＝確定シフトタブ。
          ★モックの「時間調整」は**希望の段では出さない**（教訓25）: NOX は採用して shifts 行が
            できて初めて shift_set で時刻を直せる＝希望のままでは調整先の行が無い。 */}
      {/* ★裁定589-d・590 Q9（12/7 夜・R2a）: ① 期間を作る（期間の一覧・新規／編集のフォーム・期間だけの必要人数・状態の選択・締切の翌朝の注）は外した＝期間を作る段が無い。必要人数は配置の下の「必要人数（曜日・時間帯別）」 */}

      {/* ── タブ「確定シフト」＝今後の一覧 ──
          ★DP-R S12（教訓26）でモックの confirmedPanel へ追随: **表**（スタッフ／勤務日／確定時間／
            確定者／状態 の5列＝モック逐語）＋CSV出力。build タブからは外した（モックの create パネルに
            確定一覧は無い）。★スタッフ別マトリクスは S9 によりシフト作成タブの「配置を組む」へ移設。
          ★操作列はモックに無いが「時間を調整」だけ残す＝時刻の訂正は**確定後にも起きる**
            （裁定 DP3-③・status は据え置きなので昇格しない）。予定/確認待ちの操作は承認待ちタブ側。 */}
      {/* ★裁定589（12/7 夜・R2a）: 確定シフトの上の「公開済みの期間」（期間の切替）は外した＝月で見る（下の月の切替） */}
      {tab === "roster" && (
      <section className="nox-cardtop nox-print" style={card}>
        {/* ★便 4 の 3-1（見本 v10）: 上の段＝［カレンダー｜表で見る｜人ごと］・右に CSV と印刷（390 は 2 段）。見出しは印刷の時だけ（画面は上のタブと同じ字の繰り返しになる） */}
        <h2 className="nox-print-only" style={{ ...secTitle, margin: 0 }}>確定シフト（{my}年{mm}月）</h2>
        <div className="nox-noprint nox-rst-bar">
          <div className="nox-rst-seg" role="tablist" aria-label="確定シフトの見方">
            {([["cal", "カレンダー"], ["table", "表で見る"], ["staff", "人ごと"]] as const).map(([k, w]) => (
              <button key={k} type="button" role="tab" aria-selected={rosterView === k} onClick={() => setRosterView(k)} data-roster-view={k} style={{ ...(rosterView === k ? t.btnGold : t.btnGhost), fontSize: 16, minHeight: 44, padding: "0 10px", whiteSpace: "nowrap" }}>{w}</button>
            ))}
          </div>
          <span className="nox-rst-out">
            {rosterRows.length > 0 && <button type="button" style={rosterBtn} onClick={exportShiftsCsv}>CSV 出力</button>}
            {/* ★B4-c 裁定223（H37）: 印刷＝ブラウザ印刷（PDF 保存もここから）・印刷隔離で確定一覧だけ出す。CSV は残す。 */}
            {shifts.length > 0 && <button type="button" style={rosterBtn} onClick={() => window.print()}>印刷</button>}
          </span>
        </div>
        {rosterNavJsx}

        {SHOW_PLACE_BUILD && confirmCta}{/* ★裁定253 R12: 確定シフト＝カレンダーの上（未確定分の行き先を示す） ★シフトの便 3: 出さない旗の後ろ（Agoora の決めが出るまで消さない・相談役 12/21 夜） */}
        {/* ★R4: 人ベース月カレンダー。★confirmed だけを描く＝「確定シフト」の名に嘘をつかせない
            （予定・確認待ちはこの面に混ぜない＝教訓25）。まだ確定していない分は
            「承認待ち」タブに件数つきで出ているので、取りこぼしにはならない。 */}
        {/* ★便 4 の 3-2・3-3（見本 v10）: シフト作成の月カレンダーと同じマス。数は確定した人数だけ・過ぎた日も同じ色 */}
        {rosterView === "cal" && (<>
          <div className="nox-pmc-grid" data-roster-cal="1">
            {["月", "火", "水", "木", "金", "土", "日"].map((d) => <div key={d} className="nox-pmc-h">{d}</div>)}
            {mondayCalCellsOf(month, monthDays).map((ymd, i) => {
              if (!ymd) return <div key={`rb${i}`} />;
              const list = shifts.filter((x) => x.date === ymd && x.status === "confirmed").slice().sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm));
              const st = dayStat(ymd);
              return (
                <PlanMonthCell key={ymd} mode="roster" ymd={ymd} have={list.length} confirmed={list.length} required={st.required} past={isPast(ymd)} today={ymd === bizToday}
                  closed={isClosedDay(ymd)} closedLabel={specialOf(ymd) === "closed" ? "休業" : "定休"}
                  people={list.map((x) => ({ id: x.id, name: castName(x.cast_id), time: planTimeOf(x.start_hm, x.end_hm) }))}
                  onClick={() => { setSelDate(ymd); setDayModal("roster"); }} />
              );
            })}
          </div>
          <PlanMonthLegend mode="roster" />
        </>)}

        {rosterView === "staff" && <><div className="nox-noprint" data-roster-staff="1">{rosterStaffJsx}</div><div className="nox-print-only" data-roster-staff-print="1">{staffMatrixJsx}</div></>}{/* 印刷は前のまま＝その月ぜんぶの表 */}
        {/* ★便 4 の 3-8（見本 v9）: 表で見る＝日ごとの箱（確定が 0 人の日は出さない） */}
        {rosterView === "table" && <div className="nox-noprint" data-roster-days="1">{rosterDaysJsx}</div>}
        {/* 印刷の中身は前のまま＝表で見るの時は、前と同じ表を印刷の時だけ出す */}
        {rosterView === "table" && (rosterRows.length === 0 ? null : (
          <div className="nox-tablewrap nox-print-only">
            <p data-roster-table-note="1" style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "0 0 8px", lineHeight: 1.7 }}>この表と CSV には<b>{month.slice(0, 4)}年{Number(month.slice(5, 7))}月の確定だけ</b>を出しています（月はカレンダーで切り替えます）。</p>{/* ★191（12/8） */}
            {rosterRows.some((s) => isClosedDay(s.date)) && <p data-closed-shift-note="1" style={{ fontSize: 12, color: "var(--bad)", margin: "0 0 8px", lineHeight: 1.7 }}>定休日に入っているシフトがあります（状態に赤い「定休日」）。消す（削除）か残すかは店長が選びます＝自動では消しません。</p>}{/* ★便 NR-1 B④ */}
            <table className="nox-table cardrows">
              <thead>
                <tr><th>キャスト</th><th>勤務日</th><th>確定時間</th><th>確定者</th><th>状態</th><th className="nox-noprint">操作</th></tr>
              </thead>
              <tbody>
                {rosterRows.map((s) => {
                  // B-5②: 作成後に定休日化された日のシフト＝更新経路を事前ブロック（二層目は RPC・段26-5 実測）
                  const sClosed = closedOf(s.date, s.start_hm, s.end_hm);
                  const w = s.wish_id ? wishAll.find((x) => x.id === s.wish_id) : undefined;
                  return (
                    <tr key={s.id}>
                      <td>{castName(s.cast_id)}</td>
                      <td className="num">{s.date}</td>
                      <td>
                        <span className="num">{fmtWin(s.start_hm, s.end_hm)}</span>
                        {/* ★SD-1 原型対比: 希望から時刻を変えた行だけ「希望 …」を小さく併記 */}
                        {w && (w.start_hm !== s.start_hm || w.end_hm !== s.end_hm) && (
                          <span className="num" style={{ display: "block", fontSize: 10.5, color: "var(--v2-muted)" }}
                            title="キャストの希望から時間を調整済み">希望 {fmtWin(w.start_hm, w.end_hm)}</span>
                        )}
                      </td>
                      <td style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>{userNames.get(s.created_by) ?? "—"}</td>
                      <td>
                        <span className={`nox-stpill ${s.status === "confirmed" ? "ok" : ""}`} title={shiftFlowTitleOf(s.status)} data-flow-stage={shiftFlowStageOf(s.status)}
                          style={s.status === "proposed" ? { color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" } : undefined}>
                          {SHIFT_ST_LABEL[s.status] ?? s.status}
                        </span>
                        {sClosed && <span style={{ display: "block", fontSize: 10.5, color: "var(--bad)", fontWeight: 700, marginTop: 2 }}>定休日</span>}
                      </td>
                      <td className="nox-noprint ops">
                        {isManagerUp && (
                          <span className="nox-rowops">
                            <button style={{ ...btnLight, opacity: sClosed ? 0.45 : 1 }} disabled={sClosed}
                              title={sClosed ? "この日は定休日に設定されています" : undefined}
                              onClick={() => { setAdjTarget(s); setAStart(s.start_hm); setAEnd(s.end_hm); }}>時間を調整</button>
                            {/* ★裁定108: 行の＋＝このキャストで固定してフォーム直開き（Picker を飛ばす） */}
                            <button style={btnLight} title={`${castName(s.cast_id)} に別日のシフトを追加`}
                              onClick={() => {
                                const c = casts.find((x) => x.id === s.cast_id);
                                if (!c) return;
                                setAddCast(c); setAddStatus("confirmed"); setAddModal(true); // ★便 M-11
                              }}>＋</button>
                            {/* ★N4（H30）: 確定行の削除＝shift_remove（出勤記録がある日は RPC が拒否） */}
                            <button style={{ ...btnLight, color: "var(--bad)" }} title="このシフトを削除します（出勤・当欠・遅刻の記録がある日は削除できません）"
                              onClick={() => void removeShift(s)}>削除</button>
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

        {/* ★裁定253 R14（2026-09-14）: castConfirm（settings_json.shift_cast_confirm）が false の店では proposed は「キャスト未確認」ではなく「未確定」＝ラベルを切り替える（数え方は不変）
            ★B4-c 裁定226（H27）: スタッフ確認状況＝表示月の shifts.status の再形（未確認＝proposed／確認済み＝confirmed・変更希望・辞退希望・催促は器なし＝出さない）。新規読取 0。 */}
        {(() => {
          const inMonth = shifts.filter((x) => x.date.slice(0, 7) === month && (x.status === "proposed" || x.status === "confirmed"));
          if (inMonth.length === 0) return null;
          const byCast = new Map<string, { proposed: number; confirmed: number }>();
          for (const x of inMonth) {
            const e = byCast.get(x.cast_id) ?? { proposed: 0, confirmed: 0 };
            if (x.status === "proposed") e.proposed += 1; else e.confirmed += 1;
            byCast.set(x.cast_id, e);
          }
          const people = [...byCast.entries()].sort((a, b) => castName(a[0]).localeCompare(castName(b[0]), "ja"));
          const unconfirmed = people.filter(([, e]) => e.proposed > 0).length;
          return (
            <div className="nox-noprint" style={{ marginTop: 14 }}>
              <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>本人の確認（{my}年{mm}月）</h3>
              <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "0 0 8px" }}>
                確認済み <b className="num" style={{ color: "#5fd896" }}>{people.length - unconfirmed}</b> 人・{castConfirm ? "未確認" : "未確定"} <b className="num" style={unconfirmed > 0 ? { color: "#ff9297" } : undefined}>{unconfirmed}</b> 人（未確認＝キャスト確認待ちの行が残っている人）
              </p>
              <div className="nox-rst-chips" data-roster-confirm="1">
                {people.map(([cid, e]) => (
                  <span key={cid} className={`nox-rst-chip${e.proposed === 0 ? "" : " w"}`}>{castName(cid)} {e.proposed === 0 ? "確認済み" : `${castConfirm ? "未確認" : "未確定"} ${e.proposed} 件`}</span>
                ))}
              </div>
            </div>
          );
        })()}

        {/* ★B4-c 裁定224（H39）: 確定後の変更履歴＝owner のみ（audit_logs の owner 限定 RLS＝裁定190 同型）。「管理者変更を追加」は器なし＝出さない。 */}
        {isOwner && (
          <div className="nox-noprint" style={{ marginTop: 14 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 16 }}>
              <button type="button" onClick={() => setHistOpen((v) => !v)} aria-expanded={histOpen}
                style={{ background: "none", border: 0, padding: 0, minHeight: 44, font: "inherit", color: "inherit", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span aria-hidden="true" style={{ fontSize: 14, color: "var(--v2-muted)" }}>{histOpen ? "▼" : "▶"}</span>
                変更履歴（{my}年{mm}月・最新 {auditRows.length} 件）
              </button>
            </h3>
            {!histOpen ? null : auditRows.length === 0 ? (
              <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>この月のシフト操作の記録はありません。</p>
            ) : (
              <div style={{ display: "grid", gap: 3 }}>
                {auditRows.map((a) => {
                  const sid = a.target && a.target.startsWith("shifts:") ? a.target.slice(7) : null;
                  const sh = sid ? shifts.find((x) => x.id === sid) : undefined;
                  const who = sh ? castName(sh.cast_id) : (typeof a.after_json?.cast_id === "string" ? castName(a.after_json.cast_id as string) : null);
                  return (
                    <span key={a.id} style={{ fontSize: 14, display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <span className="num" style={{ color: "var(--v2-muted)" }}>{new Date(a.at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</span>
                      <span>{SHIFT_ACTION_LABEL[a.action] ?? a.action}</span>
                      {who && <span>{who}{sh ? ` ${sh.date.slice(5).replace("-", "/")} ${fmtWin(sh.start_hm, sh.end_hm)}` : ""}</span>}
                      <span style={{ color: "var(--v2-muted)" }}>{a.actor_user_id ? userNames.get(a.actor_user_id) ?? "—" : "—"}</span>
                    </span>
                  );
                })}
              </div>
            )}
            {histOpen && <p style={{ fontSize: 10.5, color: "var(--v2-muted)", margin: "6px 0 0" }}>全操作の詳細は<a href="/audit" className="nox-link">操作履歴</a>で確認できます。</p>}
          </div>
        )}
      </section>
      )}



      {/* ── 手動シフト追加（モック `planShiftDialog`）。DP3 P2 でモーダル化し、SC-1 で部品へ切り出した。
             ★フィールド集合・検証・送る RPC と引数は DP3 当時の逐語のまま（子で保持）。 ── */}
      {/* ★SC-1（裁定42）: 手動追加は ShiftAddForm（部品）。開閉と初期値だけ親が渡す。
          ★送る RPC・引数6本は子へ逐語移送（sha 152dd248…fb41 で照合）＝ここには残っていない。
          保存されたら onSaved で親の load() を回す（子は DB の再取得を知らない）。 */}
      {/* ★0125（裁定112）: 2段ピッカーは廃止＝v6 モーダルの左ペイン（CastPicker）へ統合。
          行の「＋」直開きは initialCast で従来どおりキャスト固定で開く（裁定108 の Picker 維持）。 */}
      {isManagerUp && todayAdd && (/* ★便 M5b M-58 → ★便 A M-75: 対象＝選択中の日（todayDate）。題名・説明も選択日で（今日以外は「保存すると確定のシフトになり、その日のタブに出ます」）。保存＝採用・確定（DayAddPanel＝shift_set）→ 選択日の表に即反映 */
        <Modal onClose={() => setTodayAdd(false)} maxWidth={560}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }} data-today-add-head={todayDate}>{Number(todayDate.slice(5, 7))}/{Number(todayDate.slice(8, 10))}（{DOW[dowOf(todayDate)]}）に追加配置</h3>
          <p style={{ ...t.sub, margin: "0 0 8px" }}>{todayDate === bizToday ? "今日のシフトに入っている人は出ません。出勤不可の人は理由を入れると登録できます。保存すると確定のシフトになり、今日のタブの行で「出勤」を押せます。" : "この日のシフトに入っている人は出ません。出勤不可の人は理由を入れると登録できます。保存すると確定のシフトになり、その日のタブに出ます。"}</p>
          <DayAddPanel date={todayDate} casts={casts} photoUrls={photoUrls} bhRows={bhRows} wishes={wishAll} closed={isClosedForAdd(todayDate)} availByCast={availByCast} availTimeByCast={availTimeByCast} rankTimeByCast={rankTimeByCast} /* ★M-91 */
            assignedCastIds={shiftsOn(todayDate).map((s) => s.cast_id)}
            onSaved={async () => { setMsg(`${Number(todayDate.slice(5, 7))}/${Number(todayDate.slice(8, 10))} に追加配置しました（確定）`); setTodayAdd(false); await load(); }} /* ★裁定589（R2a）: 確定の時に聞く窓は外した（今日タブの追加配置） */ onDirtyChange={() => {}} />
        </Modal>
      )}
      {isManagerUp && (
        <ShiftAddForm
          casts={casts} photoUrls={photoUrls} initialCast={addCast} bhRows={bhRows}
          initialDate={addDate} initialStatus={addStatus} availByCast={availByCast} /* ★便 A M-65 (b) */ availTimeByCast={availTimeByCast} rankTimeByCast={rankTimeByCast} /* ★M-91 */
          needs={needs} assignedByDate={assignedByDate} /* ★裁定245-6: 不足 n の材料（staffing_needs と日別配置数） */
          bizToday={bizToday} /* ★r3 195（12/9 夜）: 過ぎた日（今日の営業日より前）の希望は採用に回さない＝承認待ちのタブ（1 回目）と同じ判定 */
          open={addModal} onClose={() => setAddModal(false)}
          onSaved={() => { setMsg("シフトを保存しました"); void load(); }} /* ★裁定589（R2a）: 確定の時に聞く窓は外した（キャスト別にまとめて追加） */
        />
      )}

      {/* ★SC-8（裁定57）: 仮シフトタブの日詳細をモーダルへ（右ペイン 380px 固定から移設）。
          ★900px 未満では右ペインが下へ落ちて、日を押しても下スクロールしないと見えなかった（C-11 実測）。
          ★中身は移設前の逐語（充足ピル／内訳3値／余剰／予想人件費＋注記／帯グラフ＋51' 注記／
            実時刻グループの割当リスト／＋キャストを追加）。項目も順序も語彙も変えていない。
          ★表示条件に selInMonth を入れる＝月外なら開かない（52' と同じ方式・空状態の文言は不要になった）。
          ★モーダルから他のモーダル／遷移へ行くものは**先に閉じる**（52' と同じ排他・z-index は増やさない）。 */}
      {isManagerUp && needsOpen && (
        <Modal onClose={() => setNeedsOpen(false)} maxWidth={620} scroll>
        <section id="shift-needs" className="nox-cardtop" style={{ ...card, margin: 0, boxShadow: "none" }} data-shift-needs-win="1">
          <div className="nox-modalhead" style={{ marginBottom: 6 }}><span /><button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => setNeedsOpen(false)} aria-label="閉じる">×</button></div>
          <h2 style={secTitle}>必要人数（曜日・時間帯別）</h2>
          {/* ★SC-7（裁定51'）: 終日だと何が見られないかを1行で言う。
              ★下書き 12/8（食い違い 225）: 「終日」の既定は外れている（nAllDay＝false）＝「チェックを外して」は言わない */}
          <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "-6px 0 10px", lineHeight: 1.7 }}>
            「終日」で登録すると時間帯別の人数（不足・OK）は見られません。
            20:00〜24:00 のように時間帯で登録すると、時間帯ごとの過不足が出ます。
          </p>
          {DOW.map((label, dow) => {
            const bs = needs.filter((n) => n.dow === dow);
            const closedDow = closedDows.has(dow); // ★便 NR-1 B②: 定休日の曜日＝0 固定・入力不可
            return (
              <div key={dow} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "5px 0", borderBottom: "1px solid var(--line)", fontSize: 12.5 }}>
                <span style={{ width: 28, color: closedDow ? undefined : dow === 0 ? "var(--bad)" : dow === 6 ? "var(--champ)" : "var(--sub)", fontWeight: 700 }}><DowMark label={label} closed={closedDow} /></span>{/* ★M-144 ④ */}
                {closedDow && <span data-need-closed={dow} style={{ color: "var(--sub)" }}>定休日（必要人数 0・入力不可）</span>}
                {!closedDow && bs.length === 0 && <span style={{ color: "var(--v2-muted)" }}>未設定</span>}
                {!closedDow && bs.map((n) => (
                  <span key={`${n.id}:${n.required}:${n.to_min}`} style={{ display: "inline-flex", alignItems: "center", gap: 6, border: "1px solid var(--line)", borderRadius: 8, padding: "3px 8px", flexWrap: "wrap", maxWidth: "100%", boxSizing: "border-box" }} data-need-band="1">{/* ★便 D M-97: 375 幅で枠からはみ出さない（折り返し） */}
                    <span className="num" style={{ color: "var(--sub)" }}>{bandLabel(n)}</span>
                    <input
                      type="number" min={0} defaultValue={n.required}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== n.required) void saveNeed(dow, v, n.from_min, n.to_min);
                      }}
                      style={{ ...input, width: 52, padding: "4px 6px" }}
                    />
                    <span style={{ color: "var(--sub)" }}>名</span>
                    <button
                      style={{ ...btnLight, padding: "2px 8px" }} aria-label={`${label}曜 ${bandLabel(n)} を削除`}
                      onClick={() => removeNeed(dow, n.from_min, bandLabel(n))}
                    >×</button>
                  </span>
                ))}
              </div>
            );
          })}
          {/* バンド追加フォーム（検証の正は RPC＝bad band / overlap を日本語で返す） */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <DowChips mode="single" name="need-band" ariaLabel="曜日" labels={DOW} selected={(d) => d === nDow} closed={(d) => closedDows.has(d)} onToggle={(d) => setNDow(d)} />{/* ★M-144 ④: 定休日は灰色＋「定休」で選べない */}{/* ★便 A M-76: 曜日はボタン群（教訓133） */}
            <label style={{ fontSize: 12.5, color: "var(--sub)", display: "flex", alignItems: "center", gap: 4 }}>
              <input type="checkbox" checked={nAllDay} onChange={(e) => setNAllDay(e.target.checked)} />終日
            </label>
            <span className="nox-bandform-br" aria-hidden="true" />{/* ★便 M2 M-16（補遺）: 390 は「曜日／終日」と「開始〜終了・人数・追加」の 2 段 */}
            {!nAllDay && (
              <>
                <TimeInput value={nFrom} onChange={setNFrom} step={30} maxHour={47} startAt={bandOptionsOf(bhRows, nDow).from[0] ?? "20:00"} ariaLabel="開始" width={120} />{/* ★便 A M-76: TimePicker（30 分刻み・範囲の正は RPC＝bad band） */}
                <span style={{ fontSize: 13, color: "var(--sub)" }}>〜</span>
                <TimeInput value={nTo} onChange={setNTo} step={30} maxHour={47} after={nFrom} startAt={bandOptionsOf(bhRows, nDow).to.slice(-1)[0] ?? "24:00"} ariaLabel="終了" width={120} />
              </>
            )}
            <span style={{ fontSize: 12.5, color: "var(--sub)" }}>必要</span>
            <UnitBox post="名"><input type="number" min={0} value={nReq} onChange={(e) => setNReq(Number.parseInt(e.target.value || "0", 10))} style={{ ...input, width: 52 }} /></UnitBox>{/* ★便 M5b M-50 */}
            <button style={{ ...btnDark, opacity: !nAllDay && (hmRangeErrorOf(nFrom) !== null || hmRangeErrorOf(nTo) !== null) ? 0.45 : 1 }}
              disabled={!nAllDay && (hmRangeErrorOf(nFrom) !== null || hmRangeErrorOf(nTo) !== null)} onClick={addNeed}>追加</button>{/* ★318 追補: 範囲外は非活性 */}
          </div>
          <p style={{ fontSize: 11, color: "var(--sub)", margin: "8px 0 0" }}>
            人数の変更はフォーカスアウトで保存。時間は 00:00 から翌日の 23:59 まで（例 20:00〜翌02:00）。{/* ★下書き 12/8（食い違い 225）: 欄は TimeInput maxHour 47（翌 23 時台まで）・小窓の分は 15 分刻み・打てば 1 分単位も入る＝旧「30 分刻みで 00:00〜24:00」は合わない */}
            同じ曜日で時間帯が重なる設定はできません（同じ開始時刻は上書き）。
          </p>
        </section>
        </Modal>
      )}
      {dayModal === "calendar" && selInMonth && (
        <Modal onClose={() => { closeDay(); }} maxWidth={520} scroll>
          <div className="nox-modalhead">
            <h3 style={{ ...secTitle, margin: 0 }} data-day-win-title="1"><span className="num">{Number(selDate.slice(5, 7))}/{Number(selDate.slice(8, 10))}（{DOW[new Date(selDate + "T00:00:00Z").getUTCDay()]}）</span>の配置</h3>{/* ★便 3 の書込の絵の直し 2（相談役 12/21 夜の 4）: 「2026-12-21 の割当」→「12/21（月）の配置」 */}
            <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => { closeDay(); }}>×</button>
          </div>
          <div className="nox-modalbody">
            {/* ★2026-11-22（相談役 14:10 の 3・裁定478）: 臨時営業・臨時休業をこの日のモーダルで登録／取消（店長以上・過去の日は出さない・既存の set_store_special_day／remove_store_special_day） */}
            <ShiftSpecialDay storeId={storeId} ymd={selDate} bizToday={bizToday} isManagerUp={isManagerUp} weekdayClosed={isClosedDowDay(selDate)} special={specialDays.find((x) => x.day === selDate) ?? null} bhRows={bhRows} shiftCount={shiftsOn(selDate).length}
              onChanged={async (text) => { setMsg(text); await load(); }} onRemoveShifts={() => removeShiftsOn(selDate)} />
            {isManagerUp && selDate >= bizToday && !isClosedDay(selDate) && (/* ★シフトの便 3 の 5 の c（相談役 12/21 夜）: 日ごとの必要人数は日の窓に置く（過ぎた日・休みの日は出さない） */
              <DayNeedPanel storeId={storeId} date={selDate} bands={needRowsForDayOf(selDate, needs, needOverrides, specialDays).map((n) => ({ from_min: n.from_min, to_min: n.to_min, required: n.required }))}
                overridden={needOverrides.some((o) => o.date === selDate)} onSaved={async (text) => { setMsg(text); await load(); }} />
            )}
            {/* 充足ピル／内訳3値／余剰＝移設前の逐語（順序も語彙も不変） */}
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 9 }}>
              <span className={`nox-stpill ${selStat.fill === "none" ? "" : selStat.fill}`}>
                {fitTextOf(selStat.assigned, selStat.required)}{selStat.required > 0 ? ` ${selStat.assigned}/${selStat.required}` : ""}
              </span>
              {/* ★SC-2（裁定44）: 内訳は3値で出す（合計だけ見せて中身を隠さない）。
                  余剰は裁定B のとおり灰＝「困っていない状態」を注意色で主張しない。 */}
              <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>
                <span data-day-win-counts="1">確定 {selStat.confirmed}・下書き {selStat.planned}{selStat.proposed > 0 && <>・確認待ち {selStat.proposed}</>}</span>{/* ★便 3 の書込の絵の直し 3: 「予定」→「下書き」・確認待ちは 0 の時は出さない */}
                {selStat.over > 0 && <span style={{ marginLeft: 6 }}>・余剰 {selStat.over}</span>}
              </span>
            </div>
            {/* ★字の便 3（Agoora 12/16 の (c)・相談役 12/16 の 1）: 主ボタン「＋ キャストを追加」（青い塗り・中央）は「不足 N/M」の札のすぐ下へ移した（前は時間帯の箱の下）。
                ★裁定121: 日付起点の追加はこの面で完結（DayAddPanel＝配置面と共通）。
                ShiftAddForm へ送る旧導線（裁定44-4）は撤去＝キャスト起点はウィザード「＋ キャスト別にまとめて追加」へ。
                ★status は planned（仮シフトの面＝これから組む段）＝今日タブの confirmed とは意図が違う。 */}
            {isManagerUp && (
              <DayAddPanel date={selDate} casts={casts} photoUrls={photoUrls} bhRows={bhRowsForDayOf(selDate, bhRows, specialDays)} wishes={wishAll} closed={isClosedDay(selDate)} availByCast={availByCast} availTimeByCast={availTimeByCast} rankTimeByCast={rankTimeByCast} /* ★2026-11-16（A-6）: 日のセルの割当にも基本の働き方（相談・不可・時刻）＝今日の追加配置と同じ */
                assignedCastIds={shiftsOn(selDate).map((s) => s.cast_id)}
                onSaved={async () => { setMsg("配置を保存しました"); await load(); }} /* ★裁定589（R2a）: 確定の時に聞く窓は外した（日の割当の追加） */
                onDirtyChange={setDayDirty} primary />
            )}
            {/* 段S-2: 選択日の予想人件費（モック .moneyrow）＋★必須注記（設計§1・常時表示）。
                注記は moneyrow 直下に固定＝金額だけが独り歩きしない（BANZEN W1 §3.1 と同思想）。
                ★D-15: 月外選択のときは以降を描かない（selInMonth を全ブロックの条件に足す）。 */}
            {isManagerUp && selFc && (
              <>
                <div className="nox-moneyrow">
                  <span>予想人件費{selFc.unknownComp > 0 ? `（時給未設定 ${selFc.unknownComp}人を除く）` : ""}</span>
                  <b className="num">{yen(selFc.total)}</b>
                </div>
                <p className="nox-moneynote">
                  シフト時間×基本時給の概算です（時間帯の時給とスタッフの分は入りません）。バック・控除は含みません。実際の給与とは異なります。
                </p>
              </>
            )}
            {/* E8-4 #2: 選択日の時間帯別充足バー（バンド設定のある曜日のみ） */}
            {selBands.length > 0 && (
              <div style={{ margin: "6px 0 8px" }}>
                <BandBars stats={selBands} />
                {/* ★SC-7（裁定51'）: 今日タブと同じ注記＋導線（同じ理由・同じ文言）。 */}
                {onlyAllDay(selBands) && (/* ★字の便 3（Agoora 12/16 の (c)）: 箱をやめて主ボタンの下の小さい 1 行に（長い字は［？］へ・時間帯を設定するは小さい字のボタン） */
                  <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "6px 0 0", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }} data-day-band-unset="1">
                    時間帯別の内訳は未設定<HelpQ spot="shift.band_unset">いまは1日ぶんの人数だけを見ています（何時が足りないかは分かりません）。</HelpQ>
                    <button type="button" style={{ ...btnLight, fontSize: 11.5 }} onClick={() => { if (closeDay()) gotoNeeds(); }}>時間帯を設定する</button>
                  </p>
                )}
              </div>
            )}
            {/* ★字の便 3（Agoora 12/16 の (c)）: 「この日の割当はありません。下の…」は消した（主ボタンが札のすぐ下に在る） */}
            {bands.map((b) => (
              <div key={b.key} className="nox-band">
                <div className="nox-bandh">
                  <span className="t num">{fmtBand30(b.start, b.end)}</span>
                  <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>確定 {b.confirmed} / 予定 {b.items.length - b.confirmed}</span>
                </div>
                {b.items.map((s) => (
                  <div key={s.id} className="nox-crow">
                    <CastAvatar name={castName(s.cast_id)} url={photoUrls.get(s.cast_id)} variant="flat" />
                    <span style={{ flex: 1, minWidth: 0 }}>{castName(s.cast_id)}</span>
                    <span className="num" style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>{fmtWin(s.start_hm, s.end_hm)}</span>
                    <span className={`nox-stpill ${s.status === "confirmed" ? "ok" : ""}`} style={s.status === "proposed" ? { color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" } : undefined}>{SHIFT_ST_LABEL[s.status] ?? s.status}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ★SC-7（裁定52'）: 確定シフトタブの日詳細モーダル。
          ★カレンダーの下に置いていた頃は、狭い画面で日を押しても下スクロールしないと見えなかった
            （900px 未満は右ペインが下へ落ちる＝C-11 実測）。押した場所で開くようにする。
          ★中身は移設前の逐語（希望との対比・登録者・時間を調整）。送る RPC は無い（表示のみ）。
          ★D-15 の空状態はここでは出さない＝**月移動でモーダルが開いたままになる経路が無い**
            （開くのはセルの onClick だけで、月移動ボタンはモーダルの背後＝オーバーレイが遮断する）。
            それでも保険として selInMonth を条件に入れ、月外なら開かない。 */}
      {/* ★SC-8 ③-0: dayModal は**開いている面の識別子**（"" = 閉）。面ごとに真偽が排他になるため
          tab 判定を条件に足す必要がない（boolean 時代は tab で補っており、落とすと2面が同時に出た）。
          rosterView === "cal" は残す＝これはタブ判定ではなく同じ面の中のビュー切替（表で見る側では開かない）。 */}
      {dayModal === "roster" && rosterView === "cal" && selInMonth && (() => {
        const sel = shifts.filter((x) => x.date === selDate && x.status === "confirmed")
          .slice().sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm));
        const payLocked = payLockedOn(selDate, payLockWins);
        const payLockState = payLockStateOf(payLockOf(selDate, payLockWins)); // ★0321（(A)・相談役 12/15）: 確定済みの月／支払い済みの月 // ★0321（案 2・Agoora 12/15）: 給与を確定した月の日＝追加・時刻変更・削除を出さない（状態だけ）
        return (
          <Modal onClose={() => { closeDay(); }} maxWidth={520} scroll>{/* ★219（12/8）: 閉じる口は closeDay を通す＝人を選んだまま閉じる時は確かめる（配置の窓と同じ・裁定121） */}
            <div className="nox-modalhead">
              <h3 style={{ ...secTitle, margin: 0 }}>
                <span className="num">{selDate}</span> の確定
                <span className="num" style={{ marginLeft: 8, fontWeight: 400, color: "var(--v2-muted)" }}>{sel.length}名</span>
                {payLocked && <span className="nox-stpill" style={{ marginLeft: 8 }} data-roster-pay-locked={selDate}>{payLockState}</span>}
              </h3>
              <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => { closeDay(); }}>×</button>
            </div>
            <div className="nox-modalbody">
              {sel.length === 0 ? (
                <p style={{ fontSize: 16, margin: 0 }}>この日の確定シフトはありません。</p>
              ) : sel.map((x) => {
                const xClosed = closedOf(x.date, x.start_hm, x.end_hm);
                const w = x.wish_id ? wishAll.find((y) => y.id === x.wish_id) : undefined;
                return (
                  <div key={x.id} className="nox-listrow" style={{ fontSize: 16, flexWrap: "wrap" }}>
                    <span style={{ flex: "1 1 90px", minWidth: 0, fontWeight: 800 }}>
                      {castName(x.cast_id)}
                      {w && (w.start_hm !== x.start_hm || w.end_hm !== x.end_hm) && (
                        <span className="num" style={{ display: "block", fontSize: 14, fontWeight: 400, color: "var(--v2-muted)" }}>
                          希望 {planTimeOf(w.start_hm, w.end_hm)}
                        </span>
                      )}
                    </span>
                    <span className="num">{planTimeOf(x.start_hm, x.end_hm)}</span>
                    <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>{userNames.get(x.created_by) ?? "—"}</span>
                    {isManagerUp && !payLocked && (<>
                      <button style={{ ...btnLight, opacity: xClosed ? 0.45 : 1 }} disabled={xClosed}
                        title={xClosed ? "この日は定休日に設定されています" : undefined}
                        onClick={() => {
                          // ★C-12: 重ねない＝日詳細を閉じてから調整モーダルを開く（排他）。★219（12/8）: 閉じるのは closeDay（追加中の人がいれば確かめる）
                          if (!closeDay()) return;
                          setAdjTarget(x); setAStart(x.start_hm); setAEnd(x.end_hm);
                        }}>時刻変更</button>{/* ★便 M-13: 公開済みのまま変更＝本人へ通知（adjustShift の shift_changed） */}
                      <button style={{ ...btnLight, color: "var(--bad)" }} data-roster-remove={x.id} onClick={() => { if (!closeDay()) return; void removeShift(x); }}>削除</button>{/* ★便 M-13: 公開を戻さない・本人へ通知（shift_removed） */}
                    </>)}
                  </div>
                );
              })}
              {isManagerUp && !payLocked && (/* ★便 M-13（Agoora 10/26）: 確定シフトから追加＝公開済みのまま・既定は採用・確定＋本人へ通知（confirmShift／shift_set confirmed の通知）・定休日はブロック */
                <div style={{ marginTop: 10 }} data-roster-add={selDate}>{/* ★便 M2 M-19（Agoora 確定 10/27）: その日専用のシート＝DayAddPanel（キャスト選択→店の営業時間の時刻→既定 採用・確定→本人へ通知）・月全体のまとめて追加は開かない */}
                  {isClosedDay(selDate) ? (
                    <button type="button" className="nox-addc" disabled style={{ opacity: 0.45 }} title="この日は定休日です">＋ キャストを追加（定休日）</button>
                  ) : (
                    <DayAddPanel date={selDate} casts={casts} photoUrls={photoUrls} bhRows={bhRowsForDayOf(selDate, bhRows, specialDays)} wishes={wishAll} closed={isClosedDay(selDate)} availByCast={availByCast} availTimeByCast={availTimeByCast} rankTimeByCast={rankTimeByCast} /* ★2026-11-16（A-6）: 日のセルの割当にも基本の働き方（相談・不可・時刻）＝今日の追加配置と同じ */
                      assignedCastIds={shiftsOn(selDate).map((s) => s.cast_id)}
                      onSaved={async () => { setMsg("確定シフトに追加しました"); await load(); }} /* ★裁定589（R2a）: 確定の時に聞く窓は外した（日の割当の追加（確定シフト）） */
                      onDirtyChange={setDayDirty} />
                  )}
                </div>
              )}
              <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "10px 0 0", lineHeight: 1.7 }}>
                ここには<b>確定だけ</b>を出しています（採用・確認待ちは 提出一覧 の承認待ち）。追加・時刻変更・削除ができ、本人に通知が届きます。
              </p>
            </div>
          </Modal>
        );
      })()}

      {/* ★SC-8 ③: 配置ビュー（シフト作成タブ）の日詳細モーダル＝面3。
          ★「配置を組む」カードの中（カレンダー直下・borderTop 区切り）に置いていたものを移設した。
            中身は移設前の逐語（キャスト名／時刻／状態ピル／調整）。出所（自動・手）の表示は ★便 SH-UI-c2 C2-19 ④ で撤去。
          ★見出し「<日付> の配置」は面1・面2 と同じく nox-modalhead の h3 へ移した（器を揃えるため）。
          ★月外の空状態は出さない＝表示条件の selInMonth が月外を弾く（面1・面2 と同じ方式）。
          ★SC-8 ③-1: planView === "cal" を条件に持つ（面1 の rosterView === "cal" と同じ形）。
            スタッフ別ビューには開く口が無いので到達しないが、**到達性ではなく条件で守る**
            ＝開く口が将来増えても、この面がビュー外で開くことはない。 */}
      {dayModal === "build" && planView === "cal" && selInMonth && (
        <Modal onClose={() => { closeDay(); }} maxWidth={520} scroll>
          <div className="nox-modalhead">
            <h3 style={{ ...secTitle, margin: 0 }}><span className="num">{selDate}</span> の配置</h3>
            <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => { closeDay(); }}>×</button>
          </div>
          <div className="nox-modalbody">
            {/* ★SC-8 ⑤: 空状態・追加ボタン・一覧の3ブロック構成へ（面2 と同じ並び＝
                空状態 → ＋キャストを追加 → 一覧）。文言も面4 と揃えて1文のみにする。 */}
            {shiftsOn(selDate).length === 0 && (
              <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>この日の配置はありません。</p>
            )}
            {/* ★SC-8 ⑤: status は planned＝配置ビューは「これから組む」段で面2 と同じ意図。
                裁定42 の confirmed は「当日その場で足すのは もう入る人」が根拠＝今日タブ限定なので
                ここには当たらない。★裁定121: 追加はこの面で完結（DayAddPanel＝割当面と共通・ShiftAddForm へ送らない）。 */}
            {isManagerUp && (
              <DayAddPanel date={selDate} casts={casts} photoUrls={photoUrls} bhRows={bhRowsForDayOf(selDate, bhRows, specialDays)} wishes={wishAll} closed={isClosedDay(selDate)} availByCast={availByCast} availTimeByCast={availTimeByCast} rankTimeByCast={rankTimeByCast} /* ★2026-11-16（A-6）: 日のセルの割当にも基本の働き方（相談・不可・時刻）＝今日の追加配置と同じ */
                assignedCastIds={shiftsOn(selDate).map((s) => s.cast_id)}
                onSaved={async () => { setMsg("配置を保存しました"); await load(); }} /* ★裁定589（R2a）: 確定の時に聞く窓は外した（日の割当の追加） */
                onDirtyChange={setDayDirty} />
            )}
            {shiftsOn(selDate).slice().sort((a, b) => hm2min(a.start_hm) - hm2min(b.start_hm)).map((x) => (
              <div key={x.id} className="nox-listrow" style={{ fontSize: 12.5 }}>
                <span style={{ flex: 1, minWidth: 0 }}>{castName(x.cast_id)}</span>
                <span className="num">{fmtWin(x.start_hm, x.end_hm)}</span>
                <span className={`nox-stpill ${x.status === "confirmed" ? "ok" : ""}`} title={shiftFlowTitleOf(x.status)} data-flow-stage={shiftFlowStageOf(x.status)}
                  style={x.status === "proposed" ? { color: "var(--gold2)", borderColor: "var(--gold-bd)" } : undefined}>
                  {SHIFT_ST_LABEL[x.status] ?? x.status}
                </span>
                <button style={btnLight}
                  onClick={() => {
                    // ★C-12 と同じ排他: 日詳細を閉じてから調整モーダルを開く（重ねない）。★裁定121: 未保存なら破棄確認。
                    if (!closeDay()) return;
                    setAdjTarget(x); setAStart(x.start_hm); setAEnd(x.end_hm);
                  }}>調整</button>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {/* ── ★裁定380（GV-B W-9）: 希望の調整モーダル＝「調整して確定」主／「調整して送り返す」副（採用→時間→確定 or 送り返し。RPC は既存 3 本） ── */}
      {adjWish && isManagerUp && (() => {
        const wh = shiftHoursStatus(adjWish.date, wStart, wEnd, bhRows);
        const bad = wh.status === "closed" || hmRangeErrorOf(wStart, 23) !== null || hmRangeErrorOf(wEnd) !== null;
        return (
          <Modal onClose={() => !wBusy && setAdjWish(null)} maxWidth={460}>
            <div className="nox-modalhead">
              <h3 style={{ ...secTitle, margin: 0 }}>希望を調整</h3>
              <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => setAdjWish(null)}>×</button>
            </div>
            <div className="nox-modalbody" data-wish-adjust="1">
              <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)", marginBottom: 3 }}>
                  <span>キャスト</span><span style={{ color: "var(--v2-text)", fontWeight: 700 }}>{castName(adjWish.cast_id)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)", marginBottom: 3 }}>
                  <span>日付</span><span className="num">{adjWish.date}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)" }}>
                  <span>本人希望</span><span className="num">{fmtWin(adjWish.start_hm, adjWish.end_hm)}</span>
                </div>
              </div>
              <div className="nox-field2">
                <div className="nox-field">
                  <span className="lab">開始</span>
                  <TimeInput value={wStart} onChange={setWStart} maxHour={23} ariaLabel="開始" style={{ ...input, width: "100%" }} />
                </div>
                <div className="nox-field">
                  <span className="lab">終了</span>
                  <TimeInput value={wEnd} onChange={setWEnd} ariaLabel="終了" style={{ ...input, width: "100%" }} />
                  <span className="hint">2000・20:00 のどちらでも入力できます。24時以降は 25:00（2500）のように書けます。</span>
                </div>
              </div>
              {wh.status === "closed" && <p style={{ fontSize: 11.5, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }}>この日は定休日です（採用できません）</p>}
              {wh.status === "outside" && wh.row && <p style={{ fontSize: 11.5, color: "var(--gold2)", fontWeight: 700, margin: "6px 0 0" }}>{hoursOutsideTextOf(wh.row)}</p>}
              <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>確定すると本人に「採用・確定」で出ます。{SHOW_PROPOSE && "送り返すと本人が確認するまで「採用・確認待ち」です。"}</p>
              <div style={{ display: "grid", gap: 8, marginTop: 17 }}>
                <button type="button" style={t.btnPrimary56} disabled={wBusy || bad} data-wish-confirm="1" onClick={() => void adjustWish(false)}>調整して確定</button>
                <div style={t.btnRow48}>
                  {SHOW_PROPOSE && <button type="button" style={t.btnSecondary48} disabled={wBusy || bad} data-wish-sendback="1" onClick={() => void adjustWish(true)}>調整して送り返す</button>}
                  <button type="button" style={t.btnSecondary48} disabled={wBusy} onClick={() => setAdjWish(null)}>やめる</button>
                </div>
              </div>
            </div>
          </Modal>
        );
      })()}
      {/* ── ★DP3 P2（裁定 DP3-③）: 勤務時間の調整モーダル（モック `adjustDialog`）。
             ★「元の希望との対比」はこのモーダルには入れない＝スコープ判断（d＝シフト深部レーンで消化）。
               **`shifts` は wish_id を持っている**（mig0101・一覧側で結線済み）＝出せないのではない。
             ★「メモ」は列が無いため出せない（shifts 14列 / shift_wishes 12列に該当列なし）。
             理由の別は宣言部の同趣旨の注記と対。ここは既存 `shift_set` の update 経路を呼ぶだけ。 ── */}
      {adjTarget && isManagerUp && (() => {
        const aHours = shiftHoursStatus(adjTarget.date, aStart, aEnd, bhRows);
        const hasPunchTab = adjTarget.date === todayDate; // ★裁定310: 打刻（punchIO／punchRef）は表示日の分だけ読んでいる
        const io = punchIO.get(adjTarget.cast_id);
        const pr = punchRef.get(adjTarget.cast_id);
        const canFix = isManagerUp && adjTarget.date === bizToday; // 打刻の書込は当日のみ（SC-8 ⑦ と同じ）
        const showPunch = hasPunchTab && adjTab === "punch";
        return (
          <Modal onClose={() => setAdjTarget(null)} maxWidth={460}>
            <div className="nox-modalhead">
              <h3 style={{ ...secTitle, margin: 0 }}>{showPunch ? "出退勤を調整" : adjTarget.status === "confirmed" ? "確定シフトの時間を調整" : "時間を調整"}</h3>
              <button type="button" style={{ ...btnLight, padding: "2px 10px" }} onClick={() => setAdjTarget(null)}>×</button>
            </div>
            <div className="nox-modalbody">
              {/* ★裁定310: タブ＝①出退勤（既定）②確定シフトの時間。①は表示日の行だけ */}
              <div className="nox-seg" role="tablist" aria-label="調整の対象" style={{ marginBottom: 12, width: "fit-content" }}>
                {hasPunchTab && (
                  <button type="button" role="tab" aria-selected={adjTab === "punch"} className={adjTab === "punch" ? "on" : ""} onClick={() => setAdjTab("punch")}>出退勤</button>
                )}
                <button type="button" role="tab" aria-selected={!showPunch} className={!showPunch ? "on" : ""} onClick={() => setAdjTab("shift")}>確定シフトの時間</button>
              </div>
              <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)", marginBottom: 3 }}>
                  <span>キャスト</span><span style={{ color: "var(--v2-text)", fontWeight: 700 }}>{castName(adjTarget.cast_id)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)", marginBottom: 3 }}>
                  <span>日付</span><span className="num">{adjTarget.date}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: "var(--sub)" }}>
                  <span>{showPunch ? "確定シフト" : "現在"}</span><span className="num">{fmtWin(adjTarget.start_hm, adjTarget.end_hm)}</span>
                </div>
                {showPunch && (["in", "out"] as const).map((k) => {
                  const hm = k === "in" ? io?.inHm : io?.outHm;
                  return (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: "var(--sub)", marginTop: 3 }}>
                      <span>{KIND_LABEL[k]}（実績）</span>
                      <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                        <span className="num" style={{ color: hm ? "var(--v2-text)" : "var(--sub)", fontWeight: 700 }}>{hm ?? "—"}</span>
                        <button type="button" className="nox-link" style={{ fontSize: 11.5, opacity: canFix ? 1 : 0.5 }} disabled={!canFix}
                          title={canFix ? undefined : "打刻の修正は当日の分だけできます"} onClick={() => setAdjCorrKind(k)}>{hm ? "修正" : "記録する"}</button>
                      </span>
                    </div>
                  );
                })}
              </div>
              {showPunch ? (<>
                <p style={{ fontSize: 11.5, color: "var(--sub)", margin: 0, lineHeight: 1.7 }}>
                  打刻の修正は理由が必須で記録に残り、給与に反映されます（承認の流れは現行どおり）。未打刻は「—」。
                </p>
                {adjCorrKind && (
                  <div className="nox-inset" style={{ padding: "10px 14px", marginTop: 10 }}>
                    <p style={{ fontSize: 12.5, fontWeight: 800, margin: "0 0 6px" }}>{KIND_LABEL[adjCorrKind]}の時刻を修正</p>
                    <PunchCorrectionForm key={adjCorrKind} showHead={false} castId={adjTarget.cast_id} castName={castName(adjTarget.cast_id)} biz={todayDate} kind={adjCorrKind}
                      punchId={adjCorrKind === "in" ? pr?.inId ?? null : pr?.outId ?? null} punchAtIso={adjCorrKind === "in" ? pr?.inIso ?? null : pr?.outIso ?? null}
                      shiftStartHm={adjTarget.start_hm} shiftEndHm={adjTarget.end_hm} term={termOf(casts.find((c) => c.id === adjTarget.cast_id)?.employment)}
                      onClose={() => setAdjCorrKind(null)} onDone={(text) => { setMsg(text); setPunchTick((v) => v + 1); }} />
                  </div>
                )}
                {!adjCorrKind && (
                  <div className="nox-actions" style={{ display: "flex", gap: 9, marginTop: 17 }}>
                    <button style={btnLight} onClick={() => setAdjTarget(null)}>閉じる</button>
                  </div>
                )}
              </>) : (<>
              <div className="nox-field2">
                <div className="nox-field">
                  <span className="lab">開始</span>
                  <TimeInput value={aStart} onChange={setAStart} maxHour={23} ariaLabel="開始" style={{ ...input, width: "100%" }} />
                </div>
                <div className="nox-field">
                  <span className="lab">終了</span>
                  <TimeInput value={aEnd} onChange={setAEnd} ariaLabel="終了" style={{ ...input, width: "100%" }} />
                  <span className="hint">2000・20:00 のどちらでも入力できます。24時以降は 25:00（2500）のように書けます。</span>
                </div>
              </div>
              <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>
                {shiftTimeChangeNoteOf({ confirmed: adjTarget.status === "confirmed", statusLabel: SHIFT_ST_LABEL[adjTarget.status] ?? adjTarget.status, punchStore, payTimeShift: payTimeBasisOf(storeSj, `${adjTarget.date.slice(0, 7)}-01`) === "shift" })}{/* ★裁定380 ★#189: 店の設定で出し分け（打刻しない店・確定シフトどおりの店は給与が動く） */}
              </p>
              {aHours.status === "closed" && (
                <p style={{ fontSize: 11.5, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }}>
                  この日は定休日です（調整できません）
                </p>
              )}
              {aHours.status === "outside" && aHours.row && (
                <p style={{ fontSize: 11.5, color: "var(--gold2)", fontWeight: 700, margin: "6px 0 0" }}>
                  {hoursOutsideTextOf(aHours.row)}
                </p>
              )}
              {adjTarget.status === "confirmed" ? (
              <div className="nox-actions" style={{ display: "flex", gap: 9, marginTop: 17 }}>
                <button style={btnLight} onClick={() => setAdjTarget(null)}>やめる</button>
                <button style={{ ...btnDark, opacity: aHours.status === "closed" || hmRangeErrorOf(aStart, 23) !== null || hmRangeErrorOf(aEnd) !== null ? 0.45 : 1 }}
                  disabled={aHours.status === "closed" || hmRangeErrorOf(aStart, 23) !== null || hmRangeErrorOf(aEnd) !== null} onClick={() => void adjustShift()}>保存</button>{/* ★318 追補: 範囲外は非活性 */}
              </div>
              ) : (
              <div style={{ display: "grid", gap: 8, marginTop: 17 }} data-adj-paths="1">{/* ★裁定380（GV-B W-9）: 調整して確定（主）／調整して送り返す（副） */}
                <button type="button" style={t.btnPrimary56} data-adj-confirm="1"
                  disabled={aHours.status === "closed" || hmRangeErrorOf(aStart, 23) !== null || hmRangeErrorOf(aEnd) !== null} onClick={() => void adjustShift("confirm")}>調整して確定</button>
                <div style={t.btnRow48}>
                  {SHOW_PROPOSE && <button type="button" style={t.btnSecondary48} data-adj-sendback="1"
                    disabled={aHours.status === "closed" || hmRangeErrorOf(aStart, 23) !== null || hmRangeErrorOf(aEnd) !== null} onClick={() => void adjustShift("sendback")}>調整して送り返す</button>}
                  <button type="button" style={t.btnSecondary48} onClick={() => setAdjTarget(null)}>やめる</button>
                </div>
              </div>
              )}
              </>)}
            </div>
          </Modal>
        );
      })()}
      </>)}
    </div>
  );
}
