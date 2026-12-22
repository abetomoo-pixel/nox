"use client";

import { jstThisMonth, bizToday, cutoffHmOf } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { useCallback, useEffect, useRef, useState } from "react";
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import Link from "next/link"; // ★便 SH-UI-c C-2 ③
import HelpQ from "@/components/nox/help/help-q"; // ★0321 (イ)（相談役 12/15・紙 12-2 節）
import MoneyInput from "@/components/ui/money-input"; // ★便 X-11-6: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { buildPayrollCsv, type PayrollCsvRow, type PayrollCsvPay } from "@/lib/nox/payroll/csv";
import PayslipSlip, { SLIP_PROVISIONAL_MARK, type PayslipRow } from "@/components/payslip-slip";
import FirstHalfPanel from "./first-half-panel"; // ★裁定560（月 2 回払い）: 前半分の支払いの窓（月 2 回の店の下書きの月だけ）
import { firstHalfPayDayOf, negativeNetNoticeOf, paySplitOf } from "@/lib/nox/payroll/pay-split"; // ★裁定560
import { slipPdfTitleOf } from "@/lib/nox/payroll/list"; // ★M-132: PDF のファイル名
import CastAvatar from "@/components/ui/cast-avatar";
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
import { kpiOfDraftRows, issuesOfDraft, payStatusCellOf } from "@/lib/nox/payroll/ui-calc"; // ★便 X-7: 状態列は run の status と整合（payStatusCellOf）
import PeriodSelect from "@/components/nox/period-select";
import BottomSheet, { useNarrow } from "@/components/ui/bottom-sheet"; // ★便 M3 M-25（C2-7 の型）: 1,024px 未満は右パネルをシートで
import { OPS_DEFAULT, opsProfileOf, type OpsProfile } from "@/lib/nox/store/ops-profile"; // ★0164（便 W5-2b）: 支払日・内税表示 // ★X-13-28（便 P168）: 期間＝select（当月＋過去 12 か月・確定の印・もっと前…）。旧 picker（便 X-5・テキスト＋▾）は撤去
import { finalizedPeriodsOf } from "@/lib/nox/payroll/list-periods"; // ★X-13-28: 確定済みの月の印
//残す）
import { totalDeductionsOf, dailyPaidOf, frozenAdjustmentKeys, type FrozenAdjustment } from "@/lib/nox/payroll/adjust"; // ★251: 日払い済みは控除計の外（dailyPaidOf）
import { breakdownLinesOf, hoursCellOf , type BreakdownPayLike, type PriorMonthLine } from "@/lib/nox/payroll/breakdown-lines"; // ★裁定303: 支給／控除の行は PayslipSlip と同じ単一関数・一覧の「打刻なし」 // 裁定264-3: 控除計の式は 1 本に集約／264-10: 明細プレビューの凍結形
import Modal from "@/components/ui/modal"; // ★裁定265: 調整行の削除理由はモーダル（window.prompt は使わない）
import { PAYMENT_METHODS, paymentMethodLabelOf, type PaymentMethod } from "@/lib/nox/payroll/payment-method"; // ★裁定340（便 X-13d-2a）: 支払ダイアログの方法
import { bulkPlanOf, bulkSummaryOf, payDialogDefaultsOf, payDialogErrorOf, remainingOf, type BulkResult, type PayDialogDraft, type PayLine } from "@/lib/nox/payroll/pay-record"; // ★裁定340
import { pctToBp, bpToPct } from "@/lib/nox/payroll/adjust-route"; // 裁定264-7: 入力は %・保存は bp（client でも 0..10000 を assert）
import PaymentPanel from "./payment-panel";
import InvoicePanel from "./invoice-panel";
import PaymentTaxPanel from "./payment-tax-panel";
import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { exportPayrollCsvForRun, slipCastName } from "./export-csv"; // ★B5: CSV 出力と凍結名解決は月次一覧と共用
import { missingOutSummaryOf, openBreakSummaryOf, noShiftSummaryOf, frozenRowsOf, runSummaryOf } from "@/lib/nox/payroll/view"; // ★N3（週末バックログ 4）: 表示だけの純関数（警告文・凍結行）
import SettlementModal from "@/components/nox/settlement-modal"; // ★0154 D4: 精算調整（委託・裁定293 追補1）
import SanctionModal from "@/components/nox/sanction-modal";
import { finalizeSanctionCapMsgOf } from "@/lib/nox/payroll/sanction"; // ★裁定512-12（#240・#241）: 確定が減給の上限で止まったときの和文
import NormProposals from "@/components/nox/norm-proposals"; // ★便 X13-I I-5: ノルマ未達の減額の提案
import type { NormProposal } from "@/lib/nox/payroll/norm-proposal"; // ★0154 D5: 懲戒減給（雇用・労基法 91 条）
import AdvanceOkuriForm from "@/components/nox/advance-okuri-form"; // ★裁定300-2: 前借り／送り実費の入口（cast・期固定・確定後は読取のみ）
import { mig0183On, mig0198On, okuri4wayOn, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★0198（M-123）
import { LOAN_BULK_LABEL, LOAN_LEDGER_HEAD, LOAN_NOT_AGREED, LOAN_WRITEOFF_TAX_NOTE, loanAckLabelOf, loanAgreedMapOf, loanAgreedOf, loanStatusLabelOf, type CastPlanRow, type LoanRow } from "@/lib/nox/payroll/loan-ledger"; // ★M-123（裁定464 付帯①）
import Withholding432Panel from "@/components/nox/withholding-432-panel"; // ★裁定432（0183 ★4）
import { missingEmployeeDeductionsOf, type EmployeeDeductionKind, type WithholdingKind } from "@/lib/nox/payroll/withholding-kind"; // ★裁定432
import { normFinalizeNoteOf, type NormIntent } from "@/lib/nox/payroll/norm-intent"; // ★便 M-7（0183） // ★便 P175-prep P-2／P-7
import { cancelledLabelOf, isCancelledOf, type CancellableRow } from "@/lib/nox/rules-0175/cancelled"; // ★便 P175-prep P-2（裁定413 I-3）
import { okuriModeOf, type OkuriMode } from "@/lib/nox/shift/okuri-mode"; // ★便 P175-prep P-7
import { issueDateDefaultOf } from "@/lib/nox/payroll/advance-okuri";
import { beforeJoinedSummaryOf, finalizeGuardOf, notEndedMessageOf, PERIOD_NOT_ENDED } from "@/lib/nox/payroll/finalize-guard"; // ★裁定316（便 X-8-13）: 確定は期間終了の翌営業日から
import { bizDateOf } from "@/lib/nox/biz-date";
import PayrollAttentions from "@/components/nox/payroll-attentions"; // ★裁定315（便 AB-2）: 確定後の打刻修正の要対応
import type { AttentionCarry } from "@/lib/nox/payroll/attention";
import { PAY_TIME_BASIS_SHORT, payTimeBasisOf, type PayTimeBasis } from "@/lib/nox/payroll/time-basis"; // ★裁定324（0159・便 C-3）: 期ヘッダーの「計算基準」
import { rpcErrJa } from "@/lib/nox/ui/rpc-err"; // ★0156（便 V-3）: 控除上書き RPC の raise 語（run not draft／bad deduction／bad enabled）の日本語化
import LoanRepayList from "./loan-repay-list"; // ★裁定512-18b（#137）: 未回収の貸付を現金で返してもらう（cast_loan_repay・貸倒の画面は作らない）
import { monthLastDayOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import { LegalPayCutNotice } from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）

type Store = { id: string; name: string };
// D3: payslips.breakdown_json（finalize が凍結）の CSV が使う部分。back 内訳の生値は CSV に出さず合算のみ。
type BreakdownPay = PayrollCsvPay;
type BreakdownExtra = { amount: number };
// cast_name＝(a) 発行時点の源氏名（finalize route が凍結）。旧データには無いので optional。
type BreakdownJson = { pay: BreakdownPay; extras?: BreakdownExtra[]; cast_name?: string };
// 明細に出す名前の解決（slipCastName）は export-csv.ts へ移設（B5・実装不変＝凍結名 → 現在名 → "(不明)"）。
type Row = {
  normProposal?: NormProposal & { applied?: number }; // ★便 X13-I I-5（preview が返す・提案がある行だけ）
  castId: string; castName: string; net: number; taxMode: string; anomalyCount: number;
  missingOutDates?: string[]; // ★N3 AV-4: 退勤の記録が無い勤務の営業日（preview が返す・表示のみ）
  openBreakDates?: string[]; // ★0214: 閉じていない休憩のまま退勤がある日（休憩開始〜退勤を休憩にした・表示のみ）
  noShiftDates?: string[]; // ★便 M-10: シフト無し出勤（時給なし）
  beforeJoinedDates?: string[]; // ★起票255（決め ウ）: 入店日より前の出勤の日（preview が返す・ある行だけ）＝要対応の赤の 1 行・確定のボタンを止める
  frozen?: true; // ★N3 AV-2: 確定済み run の凍結値（payslips）から作った行＝プレビュー（再計算）ではない
  arDeductTotal?: number; arCarriedTotal?: number;
  advDeductTotal?: number; advCarriedTotal?: number; // F2e-2 前借り（繰越あり）
  okuriDeductTotal?: number; // F2e-2 送り実費（繰越なし）
  adjustmentsShown?: FrozenAdjustment[]; // ★裁定264-10: 明細プレビュー用（finalize と同じ凍結形＝show_detail=true の行のみ）
  adjustmentsHiddenTotal?: number;
  // E8-5 payroll#2: preview API が返している breakdown（route.ts:21）を Row 型が捨てていたのを復元。
  //   ★値はサーバ計算のまま＝画面側での再計算はしない（wHours/gross と控除計の表示にだけ使う）。
  // ★U-1（裁定99-⑤）: preview は PayResult 全キーを返す＝右パネル明細用に保証/達成/制裁も型で受ける。
  breakdown?: {
    pay: PayrollCsvPay & {
      wHours?: number; guaranteeAdd?: number; achievementBonus?: number;
      lateN?: number; absentN?: number; // ★0154 D4: 遅刻・当欠の検知（精算調整の候補）
      wdays?: unknown[]; // ★裁定176（W23・夜間 O3）: PayResult.wdays（日次内訳）＝日数列は length のみ表示（値の再計算なし）
      sanction?: { original?: number; applied?: number } | null;
      plan?: { name?: string }; // ★U-1 是正B: 右パネルのプラン名（PayResult.plan エコー）
      adjBefore?: number; adjAfter?: number; adjustOverflow?: number; // ★裁定258／264: 調整控除（源泉前／後）と net 0 床の超過額
      guarantee?: { spans: { from: string; to: string | null; base: number }[]; baseHours: number; basePay: number; guaHours: number; guaPay: number }; // ★N3
      slideBasis?: { apply: string; provisional?: boolean; months: { month: string; prevMonth: string; sales: number; pts: number; salesWage: number; ptsWage: number }[] }; // ★N3b
    };
    extras?: { kind: string; amount: number; label?: string }[]; // ★裁定303: breakdownLinesOf の BreakdownExtra と同形（kind で行ラベル）
    prior_months?: PriorMonthLine[]; // ★0239（裁定511-8a）: 前の月の分の送り・前借り（preview と凍結の両方・ある行だけ）
  };
  // ★0156（裁定309-6／309-8・便 V-3）: 日払い済み（gross・源泉既徴収・件数）と適用済み控除上書き（preview が返す・凍結は breakdown_json）
  dailyPaidGross?: number; dailyWithheld?: number; dailyN?: number;
  deductionOverridesApplied?: { deductionId: string; enabled: boolean; amountOverride: number | null }[];
};
// ★0156（裁定309-8）: 店の固定控除（deductions・RLS owner／manager）と run 別上書き（payroll_run_deduction_overrides_of）
type DedRow = { id: string; name: string; amount: number; per: string; kind: string };
type OvRow = { cast_id: string; deduction_id: string; enabled: boolean; amount_override: number | null };
// ★裁定264-1: payroll_adjustments の 1 行（直 SELECT・RLS＝owner/manager 自店のみ・手順 2 実測 2026-09-15）
type AdjRow = {
  id: string; cast_id: string; mode: "fixed" | "rate" | "add"; amount: number | null; rate_bp: number | null; // ★0239（裁定511-8b）: add＝加算
  before_withholding: boolean; show_detail: boolean; reason: string; created_at: string;
  source?: "manual" | "carryover" | "settlement" | "sanction" | "shortfall"; // ★裁定272-1（0148）: carryover 行＝削除不可・「前期繰越」バッジ（列は手貼り後に現れる＝欠落は manual 扱い）
};
type Blocker = { castName: string; reason: string };
// ★便 P175-prep P-7（裁定414 S-4）: 送りセルの見出し＝店の方式（okuri4wayOn() のときだけ）
const OKURI_HEAD: Record<OkuriMode, string> = { actual: "送り（実費）", flat: "送り（定額）", store: "送り（店負担）", none: "送り" };
// ★裁定98: sanction 二層ガードの警告（blocker と別枠・確定は止めない）。
//   ラベル写像と要対応の整形は ui-calc（裁定99-④・純関数）へ集約＝ここでは issuesOfDraft を呼ぶだけ。
type Warning = { castName: string; kind: string; detail: string };
type Incentive = { id: string; bizDate: string; amountMode: string; amount: number; recipientCount: number; distributedTotal: number; warnEmptyPool: boolean };

// 3段フロー（期間選択→プレビュー→確定）。プレビューは参考値（確定時点で再計算が正）。
export default function PayrollBoard({ stores, isOwner, canReopen, initialStoreId, initialPeriod }: {
  stores: Store[]; isOwner: boolean; canReopen?: boolean;
  initialStoreId?: string; initialPeriod?: string; // ★B5（§3.2）: 月次一覧「明細へ」からの初期選択（page.tsx が検証済みの値だけ渡す）
}) {
  const supabase = createClient();
  const [storeId, setStoreId] = useState(initialStoreId && stores.some((s) => s.id === initialStoreId) ? initialStoreId : (stores[0]?.id ?? ""));
  const [period, setPeriod] = useState(initialPeriod ?? jstThisMonth());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [blockers, setBlockers] = useState<Blocker[]>([]);
  const [warnings, setWarnings] = useState<Warning[]>([]); // ★裁定98
  // ★U-1（裁定99-②）: 確定済み期の cast 別支払状態（payslips.net×Σpayment_records）。draft は null＝「未確定」。
  const [castPaid, setCastPaid] = useState<Map<string, { net: number; paid: number }> | null>(null);
  const [incentives, setIncentives] = useState<Incentive[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [finalized, setFinalized] = useState<string | null>(null);
  // D3 給与明細CSV: 選択中 store/period の run 状態（finalized/paid のみ CSV 活性）
  // 段Y2: finalized_at＝run バーに確定日時を出すため列を1つ足しただけ（既存列の表示・判定には使わない）。
  const [runInfo, setRunInfo] = useState<{ id: string; status: string; finalized_at: string | null } | null>(null);
  const [csvMsg, setCsvMsg] = useState("");
  // D2 報酬明細（印刷）: finalized/paid run の payslips を per-cast スリップで表示→window.print（A4・1人1枚）。
  const [printRows, setPrintRows] = useState<{ castName: string; slip: PayslipRow }[] | null>(null);
  const [printMsg, setPrintMsg] = useState("");
  // D1 確定解除（owner のみ・finalized のみ）: 支払記録件数（>0 で解除無効化）とメッセージ。
  const [payCount, setPayCount] = useState<number | null>(null);
  const [reopenMsg, setReopenMsg] = useState("");
  const [reopenReason, setReopenReason] = useState(""); // ★C③-14: 確定解除の理由（必須・1〜200 字）
  const [reopenFlow, setReopenFlow] = useState<boolean | null>(null); // ★0321 (イ)（相談役 12/15・紙 12-2 節）: その店の旗 reopen_flow（店の行 → 会社の行 → false＝payroll_reopen と同じ順）・読めない間は null＝ボタンを出さない
  useEffect(() => { // ★0321 (イ): 旗 reopen_flow を店ごとに読む（読めない時は null＝ボタンを出さない）
    if (!storeId) return;
    let alive = true; setReopenFlow(null);
    void supabase.rpc("flag_enabled", { p_key: "reopen_flow", p_store_id: storeId }).then(({ data, error }) => { if (alive) setReopenFlow(error ? null : data === true); });
    return () => { alive = false; };
  }, [storeId]); // eslint-disable-line react-hooks/exhaustive-deps
  // ── 段Y2: 確定済み run の合計サマリ（★凍結値 breakdown_json.pay の Σ のみ）──
  //   ★率計算も丸め直しも net との整合補正も一切しない。各項目の定義は D3 CSV
  //     （lib/nox/payroll/csv.ts payrollCsvCells・verify:nox-payroll-csv 済）と逐語同一:
  //       総支給 = Σpay.gross（★裁定303 追補1: extras は gross 内在＝裁定26・足さない）
  //       控除計 = fixedDed + fine + withholding + arDeduct + advanceDeduct + okuriDeduct + normPenalty
  //       うち源泉 = withholding ／ 差引 = payslips.net（凍結・extras 込み）
  //   プレビュー（未確定）では凍結値が無いので出さない＝従来の net 合計バーのまま。
  const [sum4, setSum4] = useState<{ gross: number; ded: number; wh: number; net: number; n: number; daily: number } | null>(null); // ★251: daily＝日払い済みの和（控除計 ded には入れない）
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  const [castIdOf, setCastIdOf] = useState<Record<string, string>>({});
  // E8-5 payroll#5（T1）: 未支払＝Σnet−Σpaid（PaymentPanel と同じ payment_records 直読）・
  //   前月比＝前月 run（finalized/paid）の Σnet との比較。どちらも表示専用。
  const [unpaid, setUnpaid] = useState<number | null>(null);
  const [prevNet, setPrevNet] = useState<number | null>(null);
  // E8-5 payroll#4（T2）: プレビュー表の名前検索（client フィルタ）
  const [rowQ, setRowQ] = useState("");
  // ★裁定175（W22・夜間 O3）: 税区分チップ（""=全員／雇用／委託）＝取得済み rows の client 絞り込みのみ（並び・数値不変）
  const [rowTax, setRowTax] = useState("");
  // E8-5 payroll#3: 行タップ→個別内訳（preview breakdown の再掲・選択中 castId）
  const [detailCast, setDetailCast] = useState<string | null>(null);
  const narrow = useNarrow(1024); // ★便 M3 M-25
  const under1280 = useNarrow(1280); // ★251: 一覧の「日払い済み」の列は 1,280px 以上だけ表に足す（未満は差引支給の下に小さく）。globals.css の v365 は 1,279px 以下で列を番号（nth-child）で隠す・見出しを付ける＝列を DOM に足すと番号がずれるため、幅で出し分ける
  const [settle, setSettle] = useState<{ castId: string; castName: string } | null>(null); // ★0154 D4
  const [sanct, setSanct] = useState<{ castId: string; castName: string } | null>(null); // ★0154 D5
  // ★U-1 是正B: 右パネルの「明細プレビュー」（PayslipSlip 全体）の開閉
  const [slipPreview, setSlipPreview] = useState(false);
  // ★M-132（2026-11-10）: 明細プレビューの「PDF で保存」＝その 1 人の明細だけを印刷（ブラウザ印刷 → PDF 保存）。印刷中はこの節だけを .nox-print に（他は隔離で落ちる）・ファイル名＝document.title
  const [slipPrint, setSlipPrint] = useState<{ castName: string; slip: PayslipRow; provisional: boolean } | null>(null);
  const slipProvisional = !(runInfo && (runInfo.status === "finalized" || runInfo.status === "paid")); // ★257（Agoora 2026-11-29 の決め 4）: 確定前（run なし／下書き）＝明細に「見込み」の印を出し発行日を出さない。判定は期ヘッダーの「暫定」の札と同じ式
  useEffect(() => {
    if (!slipPrint) return;
    const prevTitle = document.title;
    document.title = slipPdfTitleOf(slipPrint.castName, slipPrint.slip.period, slipStore?.name ?? null) + (slipPrint.provisional ? `_${SLIP_PROVISIONAL_MARK}` : ""); // ★M-183 ★257（選べる足し）: 確定前の PDF は名前の末尾にも印（例：給与明細_2026-11_CLUB ACE_ひなの_見込み）。slipPdfTitleOf と確定済みの名前は変えない
    const done = () => { document.title = prevTitle; setSlipPrint(null); };
    window.addEventListener("afterprint", done, { once: true });
    const tm = window.setTimeout(() => window.print(), 50);
    return () => { window.clearTimeout(tm); window.removeEventListener("afterprint", done); document.title = prevTitle; };
  }, [slipPrint]);
  // ★裁定264-1: 調整控除（run 別・cast 別）。一覧は直 SELECT（RLS）・追加／削除は route（add／delete）。draft 以外は読取のみ（264-9）。
  const [adjRows, setAdjRows] = useState<AdjRow[]>([]);
  // ★0156（裁定309-8・便 V-3）: 右パネル「固定控除」節＝店の deductions（active）と run 別上書き（draft のみ編集・finalized は読取表示）
  const [dedRows, setDedRows] = useState<DedRow[]>([]);
  const [ovRows, setOvRows] = useState<OvRow[]>([]);
  const [ovBusy, setOvBusy] = useState(false);
  const [ovMsg, setOvMsg] = useState<string | null>(null);
  const [ovAmount, setOvAmount] = useState<Record<string, string>>({}); // deduction_id → 入力中の上書き額
  // ★0156（裁定309-7・便 V-6）: 貸付残高一覧（advances_open_balance）
  // ★裁定316（便 X-8-13）: 今日の営業日＝店の biz_cutoff_hm（既定 06:00）で切る。stores の RLS 読取 +1（店が変わったときだけ）
  const [cutoffHm, setCutoffHm] = useState("06:00");
  const [slipStore, setSlipStore] = useState<{ name: string; legalName: string | null; address: string | null } | null>(null); // ★M-132 追補: 明細の見出し（店舗名・会社名・住所）
  const [storeSettings, setStoreSettings] = useState<Record<string, unknown>>({}); // ★裁定324（便 C-3）: pay_time_basis／_next／_next_from（期ヘッダーの「計算基準」＝pay.ts と同じ payTimeBasisOf）
  const [storeOps, setStoreOps] = useState<OpsProfile>(OPS_DEFAULT); // ★0164（便 W5-2b）: 支払日（翌月 N 日・締め日は月末固定）・内税表示＝期ヘッダーの表記（計算は不変）
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("stores").select("name, legal_name, settings_json, pay_day, price_display").eq("id", storeId).maybeSingle();
      { const sj0 = ((data as { settings_json?: Record<string, unknown> } | null)?.settings_json ?? {}) as Record<string, unknown>; const d0 = data as { name?: string; legal_name?: string | null } | null; if (alive && d0?.name) setSlipStore({ name: d0.name, legalName: d0.legal_name ?? null, address: typeof sj0.receipt_address === "string" && sj0.receipt_address.trim() ? sj0.receipt_address : null }); } // ★0164（便 W5-2b）: 支払日・内税表示（期ヘッダーの表記）
      const sj = (data?.settings_json ?? {}) as Record<string, unknown>;
      const v = sj.biz_cutoff_hm;
      if (alive) { setCutoffHm(typeof v === "string" && v ? v : "06:00"); setStoreSettings(sj); setStoreOps(opsProfileOf(data as Record<string, unknown> | null)); }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  const [openBal, setOpenBal] = useState<{ cast_id: string; cast_name: string; open_total: number; n: number; oldest_on: string }[] | null>(null);
  const [loanLedger, setLoanLedger] = useState<LoanRow[] | null>(null); // ★M-123（0198 ★4 view cast_loans）: 貸付台帳（直近）＝返済済（status='deducted'）の表示
  const [loanAgreed, setLoanAgreed] = useState<Record<string, boolean>>({}); // ★M-123: 現在のプランの advance_loan_agreed（false＝「同意未」）
  const [adjMsg, setAdjMsg] = useState("");
  const [adjBusy, setAdjBusy] = useState(false); // 264-8: 送信中の二重発火を止める（add に冪等キーは無い）
  const [adjForm, setAdjForm] = useState<{ kind: "fixed" | "rate" | "add"; amount: string; pct: string; before: boolean; showDetail: boolean; reason: string }>(
    { kind: "fixed", amount: "", pct: "", before: true, showDetail: true, reason: "" },
  );
  // ★裁定431 ①（Agoora 確定 10/26）: 手入力の調整控除の既定＝委託は「源泉の後に引く」・雇用は従来どおり「源泉の前」（キャストを開くたびに既定へ）
  useEffect(() => { const tm = (rows ?? []).find((x) => x.castId === detailCast)?.taxMode; if (detailCast) setAdjForm((f) => ({ ...f, before: tm !== "委託" })); }, [detailCast]); // eslint-disable-line react-hooks/exhaustive-deps
  // ★裁定265: 削除理由のモーダル（対象行と理由・空／空白のみは送信不可）
  const [delTarget, setDelTarget] = useState<{ id: string; label: string } | null>(null);
  const [delReason, setDelReason] = useState("");

  // run 状態を読む（payroll_runs は owner/manager RLS 可視）。store/period 変更・確定完了で再読込。
  //   ★store/period が変わったら印刷プレビュー/解除状態は破棄（別店の明細を刷らない・別 run の payCount を残さない）。
  //   finalized/paid なら支払記録件数も読む（D1 解除の無効化判定＝物理前提と同じく payment_records の有無）。
  const loadRun = useCallback(async () => {
    setPrintRows(null); setPrintMsg(""); setReopenMsg(""); setPayCount(null);
    if (!storeId || !period) { setRunInfo(null); return; }
    const { data } = await supabase.from("payroll_runs").select("id, status, finalized_at").eq("store_id", storeId).eq("period", period).maybeSingle();
    const info = data ? { id: data.id as string, status: data.status as string, finalized_at: (data.finalized_at as string | null) ?? null } : null;
    setRunInfo(info);
    // ★裁定264-1: 当 run の調整控除（run 行が無ければ空）。RLS＝owner 全店／manager 自店（cast・staff・他店は 0 行）。
    if (info) {
      const { data: aj } = await supabase.from("payroll_adjustments")
        .select("*") // ★裁定272-1: source 列（0148）は手貼り後に現れる＝列名を固定せず全列で読む
        .eq("run_id", info.id).order("created_at", { ascending: true }).order("id", { ascending: true });
      setAdjRows((aj ?? []) as AdjRow[]);
      // ★0156（309-8）: 当 run の控除上書き（RPC＝owner∨manager 自店・run 行が無ければ空）
      const { data: ov } = await supabase.rpc("payroll_run_deduction_overrides_of", { p_run_id: info.id });
      setOvRows((ov ?? []) as OvRow[]);
    } else {
      setAdjRows([]);
      setOvRows([]);
    }
    // ★0156（309-8）: 店の固定控除（active・直 SELECT＝RLS owner／manager）と ★0156（309-7）貸付残高一覧（RPC・+2）
    const [{ data: ded }, { data: ob }] = await Promise.all([
      supabase.from("deductions").select("id, name, amount, per, kind").eq("store_id", storeId).eq("is_active", true).order("name"),
      supabase.rpc("advances_open_balance", { p_store_id: storeId }),
    ]);
    setDedRows((ded ?? []) as DedRow[]);
    setOpenBal((ob ?? []) as { cast_id: string; cast_name: string; open_total: number; n: number; oldest_on: string }[]);
    // ★M-123（裁定464 付帯①・0198 のフラグ便）: 貸付台帳（view cast_loans・直近 30 件）と「同意未」（cast_plan → comp_plans.advance_loan_agreed）
    if (mig0198On()) {
      const [{ data: ll }, { data: cp }, { data: stc }] = await Promise.all([
        supabase.from("cast_loans").select("id, cast_id, cast_name, biz_date, amount, repaid, remaining, status, ack_method, note").eq("store_id", storeId).order("biz_date", { ascending: false }).limit(30),
        supabase.from("cast_plan").select("cast_id, plan_id, valid_from, valid_to").eq("store_id", storeId),
        supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle(), // ★起票145 の訂正: 同意の判定は営業日の今日（締めの時刻はここで読む＝店の読み込みの順に依らない）
      ]);
      const plans = (cp ?? []) as CastPlanRow[];
      const planIds = [...new Set(plans.map((p) => p.plan_id))];
      const { data: cps } = planIds.length ? await supabase.from("comp_plans").select("id, advance_loan_agreed").in("id", planIds) : { data: [] };
      const agreedByPlan: Record<string, boolean | null> = Object.fromEntries(((cps ?? []) as { id: string; advance_loan_agreed: boolean | null }[]).map((p) => [p.id, p.advance_loan_agreed]));
      // ★裁定511-18a（#136）: 一括の前借り＝advances.idem_key あり（adv_issue_bulk だけが入れる）＝台帳に「一括」（表示だけ・読むのは台帳の id だけ）
      const llIds = ((ll ?? []) as LoanRow[]).map((l) => l.id);
      const { data: bk } = llIds.length ? await supabase.from("advances").select("id").in("id", llIds).not("idem_key", "is", null) : { data: [] };
      const bulkIds = new Set(((bk ?? []) as { id: string }[]).map((x) => x.id));
      setLoanLedger(((ll ?? []) as LoanRow[]).map((l) => (bulkIds.has(l.id) ? { ...l, bulk: true } : l)));
      setLoanAgreed(loanAgreedMapOf(plans, agreedByPlan, bizToday(cutoffHmOf((stc as { settings_json?: unknown } | null)?.settings_json))));
    } else { setLoanLedger(null); setLoanAgreed({}); }
    setSum4(null);
    setUnpaid(null); setPrevNet(null);
    setCastPaid(null);
    setRows(null); // ★N3 AV-2: run が変わったら旧行（凍結／プレビュー）を捨てる
    if (info && (info.status === "finalized" || info.status === "paid")) {
      // E8-5 payroll#5: 件数だけでなく paid_amount も読む（未支払 KPI＝Σnet−Σpaid）。件数判定は不変。
      // ★U-1（裁定99-②）: cast_id も読み、キャスト別表の支払状態列（payStatusOf）に使う。
      const { data: prRows } = await supabase.from("payment_records").select("cast_id, paid_amount").eq("run_id", info.id);
      const prs = (prRows ?? []) as { cast_id: string; paid_amount: number }[];
      setPayCount(prs.length);
      const paidSum = prs.reduce((a, r) => a + r.paid_amount, 0);
      // 段Y2: 合計サマリ＝確定済み payslips の凍結値をそのまま加算するだけ（D3 CSV と同じ読み取り経路）
      const { data: ps } = await supabase.from("payslips").select("cast_id, net, breakdown_json").eq("run_id", info.id);
      const slips = (ps ?? []) as { cast_id: string; net: number; breakdown_json: BreakdownJson }[];
      {
        const m = new Map<string, { net: number; paid: number }>();
        for (const sl of slips) m.set(sl.cast_id, { net: sl.net, paid: 0 });
        for (const p of prs) {
          const cur = m.get(p.cast_id) ?? { net: 0, paid: 0 };
          cur.paid += p.paid_amount;
          m.set(p.cast_id, cur);
        }
        setCastPaid(m);
      }
      if (slips.length > 0) {
        // ★欠落キーは 0 扱い（裁定 2026-07-28）・控除計は裁定264-3 の 1 本の式・★裁定303 追補1: 総支給＝Σpay.gross（extras は gross 内在＝足さない）
        //   ＝純関数 runSummaryOf（lib/nox/payroll/view.ts・verify:nox-payroll-view pv(6-6) が golden 3 fixture で Σgross を係留）
        const sum = runSummaryOf(slips);
        setSum4(sum);
        // ★N3 AV-2: 確定済み run は凍結値を即表示（fetch 増 0＝上で読んだ payslips を写すだけ・凍結名が欠ける旧 payslip は従来どおりプレビュー）
        const fr = frozenRowsOf(slips as Parameters<typeof frozenRowsOf>[0]);
        if (fr) { setRows(fr as Row[]); setBlockers([]); setWarnings([]); setIncentives([]); }
        // E8-5 payroll#5: 未支払 KPI（Σnet−Σpaid・PaymentPanel と同一定義）
        setUnpaid(sum.net - paidSum);
      }
      // E8-5 payroll#5: 前月比＝前月 run（finalized/paid）の Σnet（無ければ出さない）
      const [y, m] = period.split("-").map(Number);
      const prevPeriod = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`;
      const { data: prevRun } = await supabase.from("payroll_runs").select("id, status")
        .eq("store_id", storeId).eq("period", prevPeriod).maybeSingle();
      if (prevRun && (prevRun.status === "finalized" || prevRun.status === "paid")) {
        const { data: pps } = await supabase.from("payslips").select("net").eq("run_id", prevRun.id as string);
        setPrevNet(((pps ?? []) as { net: number }[]).reduce((a, r) => a + r.net, 0));
      }
    }
    setRunLoadedKey(`${storeId}|${period}`); // ★便 GV-C C-3: 読み終わった印（自動計算はこの後）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, period]);
  const [runLoadedKey, setRunLoadedKey] = useState("");
  useEffect(() => { void loadRun(); }, [loadRun, finalized]);
  // ★便 GV-C C-3（裁定388）: 当期の支払予定を自動表示＝確定前（run なし／draft）は開いた時点で計算（プレビューボタンは廃止）。確定済み・支払済みは凍結値（loadRun）
  const autoKey = useRef("");
  useEffect(() => {
    if (!storeId || !period || busy || runLoadedKey !== `${storeId}|${period}`) return; // run を読み終わってから（確定済みの凍結値を上書きしない）
    const k = `${storeId}|${period}|${runInfo?.status ?? "none"}`;
    if (autoKey.current === k) return;
    if (runInfo && (runInfo.status === "finalized" || runInfo.status === "paid")) { autoKey.current = k; return; }
    autoKey.current = k;
    void preview();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, period, runInfo?.status, runLoadedKey]);

  // ★裁定315（便 AB-2）: 「翌期の調整へ」＝翌期へ切り替え→プレビュー→当該 cast の明細を開き、調整入力に種別（定額）と備考を入れる（金額は人が決める）
  const [carry, setCarry] = useState<AttentionCarry | null>(null);
  useEffect(() => {
    if (!carry || carry.period !== period) return;
    const c = carry;
    setCarry(null);
    void (async () => {
      await loadRun();
      const list = await preview();
      setAdjForm((f) => ({ ...f, kind: c.kind, amount: "", pct: "", reason: c.reason })); // ★0239（裁定511-8b）: 時間が増えた修正は kind 'add'（加算）で開く
      setSlipPreview(false);
      if (list?.some((r) => r.castId === c.castId)) { setDetailCast(c.castId); setAdjMsg(`${c.castName} の調整入力に備考を入れました。金額を入力して追加してください。`); }
      else setMsg(`${c.period} に ${c.castName} の行がありません（在籍・待遇の設定を確認してください）`);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carry, period]);

  // 段P: 明細表のアバターを写真に（写真ありの行だけ 1 リクエスト・失敗時は頭文字へフォールバック）。
  //   ★表示だけ＝金額にも並びにも一切関与しない。
  useEffect(() => {
    if (!rows || rows.length === 0) { setPhotoUrls(new Map()); return; }
    let alive = true;
    void (async () => {
      const ids = rows.map((r) => r.castId);
      const { data } = await supabase.from("casts").select("id, photo_updated_at").in("id", ids);
      const list = (data ?? []) as { id: string; photo_updated_at: string | null }[];
      const orgId = await resolveOrgId(supabase);
      if (!orgId || !alive) return;
      const m = await signCastPhotos(supabase, orgId, list);
      if (alive) { setPhotoUrls(m); setCastIdOf(Object.fromEntries(list.map((c) => [c.id, c.id]))); }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  const storeName = stores.find((s) => s.id === storeId)?.name ?? "店舗";

  // D3: 確定済み run の payslips を owner/manager 直読みして給与明細CSVを生成（client Blob・BOM UTF-8）。
  //   機微（口座/マイナンバー/back 内訳生値）は含めない＝合算のみ。tax-report（支払調書）とは別物。
  async function exportPayrollCsv() {
    if (!runInfo || (runInfo.status !== "finalized" && runInfo.status !== "paid")) return;
    setCsvMsg(""); setBusy(true);
    try { setCsvMsg(await exportPayrollCsvForRun(supabase, runInfo.id, storeName, period)); } // ★B5: 本体は export-csv.ts（月次一覧と同一関数）
    finally { setBusy(false); }
  }

  // D2: 確定済み run の payslips＋cast 名を読み、per-cast スリップを画面表示（印刷は別ボタン＝window.print）。
  //   データ源は D3 CSV と同じ payslips.breakdown_json＝CSV の合算列とスリップ行内訳は同数値。RLS: owner=全店/manager=自店。
  async function loadPayslipsForPrint() {
    if (!runInfo || (runInfo.status !== "finalized" && runInfo.status !== "paid")) return;
    setPrintMsg(""); setPrintRows(null); setBusy(true);
    try {
      const { data: ps } = await supabase
        .from("payslips")
        .select("cast_id, period, net, breakdown_json")
        .eq("run_id", runInfo.id);
      const slips = (ps ?? []) as { cast_id: string; period: string; net: number; breakdown_json: unknown }[];
      if (slips.length === 0) { setPrintRows([]); setPrintMsg("この期間に給与明細がありません（確定済みの run が空です）。"); return; }
      const { data: cs } = await supabase.from("casts").select("id, name").in("id", slips.map((s) => s.cast_id));
      const nameOf = new Map((cs ?? []).map((c) => [c.id as string, c.name as string]));
      const rows = slips
        .map((s) => ({ castName: slipCastName(s.breakdown_json, nameOf.get(s.cast_id)), slip: { period: s.period, net: s.net, breakdown_json: s.breakdown_json } }))
        .sort((a, b) => a.castName.localeCompare(b.castName, "ja"));
      setPrintRows(rows);
      setPrintMsg(`報酬明細を読み込みました（${rows.length} 名分）。印刷は A4・1人1枚で出力されます。`);
    } catch (e) {
      setPrintMsg(`読込に失敗: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  // ★G-1 の直し（12/7・相談役 13:30）: 下書きの読み込みで不就労控除の行が変わった時に、右の「調整控除」の一覧（直 SELECT）だけを読み直す（loadRun と同じ読み・rows や run の状態には触らない）。
  //   読み始めた時の run の id を控え、読み終わった時に今の run の id と同じ時だけ入れる（読み直しの途中で月や店を切り替えた時に前の月の一覧を入れない）
  const runIdRef = useRef<string | null>(null);
  runIdRef.current = runInfo?.id ?? null;
  async function reloadAdjRows(): Promise<void> {
    const rid = runIdRef.current;
    if (!rid) return;
    const { data: aj } = await supabase.from("payroll_adjustments").select("*").eq("run_id", rid).order("created_at", { ascending: true }).order("id", { ascending: true });
    if (runIdRef.current !== rid) return;
    setAdjRows((aj ?? []) as AdjRow[]);
  }

  async function preview(): Promise<Row[] | null> {
    setBusy(true);
    setMsg("");
    setFinalized(null);
    try {
      const res = await fetch("/api/payroll/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, period }),
      });
      const j = await res.json();
      if (!res.ok) {
        setRows(null);
        setBlockers([]);
        setWarnings([]);
        setIncentives([]);
        setMsg(`エラー(${res.status}): ${j.error ?? ""}`);
        return null;
      }
      setRows(j.rows as Row[]);
      setBlockers((j.blockers ?? []) as Blocker[]);
      setWarnings((j.warnings ?? []) as Warning[]); // ★裁定98
      setIncentives((j.incentives ?? []) as Incentive[]);
      if (j.shortfallChanged === true) void reloadAdjRows(); // ★G-1 の直し（12/7・相談役 13:30）: loadRun() は rows を null に戻す（:271）＝返した行が消えて「計算が終わると表示されます」のまま止まった。調整控除の一覧だけを読み直す。★G-1（12/6）: 同期で不就労控除の行の中身が変わった＝右の「調整控除」の一覧（直 SELECT）を読み直す（1 回目に開いた時も一覧と手取りがそろう）
      return j.rows as Row[];
    } catch (e) {
      setMsg(`通信エラー: ${(e as Error).message}`);
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function finalize() {
    // ★便 M-7（0183）: 確定の前の最終確認＝ノルマ未達の「適用」の意思（最新の提案額で精算調整に入る）
    let normNote = "";
    if (mig0183On() && runInfo?.id) { const { data: its } = await supabase.from("norm_shortfall_intents").select("cast_id, action, reason, detail, decided_at").eq("run_id", runInfo.id); const nf = normFinalizeNoteOf(rows ?? [], new Map(((its ?? []) as NormIntent[]).map((x) => [x.cast_id, x]))); if (nf) normNote = `
${nf.text}`; }
    // ★裁定432 ③: 社員（manual）で控除が未入力の人がいれば 1 回だけ知らせる（止めない＝確定は続けられる）
    if (mig0183On()) { const md = missingEmployeeDeductionsOf((rows ?? []).map((x) => { const p = x.breakdown?.pay as { withholdingKind?: WithholdingKind; employeeDeductions?: { amount: number; kind: string; label: string }[] } | undefined; return { kind: (p?.withholdingKind ?? "hostess") as WithholdingKind, rows: (p?.employeeDeductions ?? []).map((e) => ({ kind: e.kind as EmployeeDeductionKind, name: e.label, amount: e.amount })) }; })); if (md.message) normNote += `
${md.message}（入れずに確定すると控除 0 のまま確定します）`; }
    if (!confirm(`${period} の給与を確定します。確定後は、設定を変えても影響を受けません。よろしいですか？${normNote}`)) return;
    setBusy(true);
    setMsg("");
    try {
      const idemKey = crypto.randomUUID();
      const res = await fetch("/api/payroll/finalize", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, period, idemKey }),
      });
      const j = await res.json();
      if (!res.ok) {
        if (res.status === 400 && j.error === PERIOD_NOT_ENDED) {
          setMsg(`確定できません: ${j.message ?? notEndedMessageOf(periodEndOf(period))}`); // ★裁定316（便 AB-9: ボタンの注記と同文）
        } else if (res.status === 422 && Array.isArray(j.blockers)) {
          setMsg(`確定不可（税区分/プラン/雇用区分 未設定）: ${(j.blockers as Blocker[]).map((b) => b.castName).join("、")}`);
        } else {
          setMsg(finalizeSanctionCapMsgOf(j.error, rows ?? []) ?? `エラー(${res.status}): ${j.error ?? ""}`); // ★裁定512-12（#240・#241）: 減給の上限で止まったら「sanction cap」ではなく、だれが・額を和文で（表示だけ）
        }
        return;
      }
      setFinalized(`確定完了: ${j.castCount} 名分（run ${j.runId}）`);
    } catch (e) {
      setMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  // D1 確定解除（owner のみ）: finalized→draft。天引き（売掛/前借り/送り）は取り消し・確定明細は削除。
  //   真の防御は payroll_reopen（service・owner authz は route＝decideTaxReportAccess）。成功後 loadRun 再発火（1c）。
  async function reopen() {
    if (!runInfo || runInfo.status !== "finalized") return;
    if (!confirm(`確定（${period}）を解除して、確定の前に戻します。売掛・前借り・送りの天引きは取り消されます。確定明細は削除されます。よろしいですか？`)) return; // ★便 4（相談役 12/16 の 2）: 「draft」をやめた・カードの字とそろえた
    setReopenMsg("");
    setBusy(true);
    try {
      const idemKey = crypto.randomUUID();
      const res = await fetch("/api/payroll/reopen", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ storeId, period, idemKey, reason: reopenReason.trim() }),
      });
      const j = await res.json();
      if (!res.ok) {
        // ★C層③（面 c・2026-09-10）: route が写す 409 feature_disabled／400 reason_required を日本語へ（RPC・route の判定が本体）
        const em = String(j.error ?? "");
        setReopenMsg(
          res.status === 409 && em.includes("payments exist") ? "支払記録があるため解除できません。"
            : res.status === 409 && em.includes("feature_disabled") ? "締め解除フローが無効です（店舗設定 › シフトと打刻 の「機能の公開」で ON にしてください）。"
            : res.status === 400 && em.includes("reason") ? "理由は 1〜200 字で入力してください。"
            : res.status === 409 ? `解除できません: ${em}`
            : `エラー(${res.status}): ${em}`,
        );
        return;
      }
      setReopenMsg("確定を解除しました（未確定に戻しました）。内容を確かめて、もう一度確定できます。");
      setRows(null); // 旧プレビュー表を消す（再プレビューを促す）
      await loadRun(); // 1c: runInfo 再読込→CSV/印刷/支払/この解除セクションが draft 状態へ反転
    } catch (e) {
      setReopenMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  // ★裁定264-1／264-8／264-12: 調整控除の追加＝route add（保存時に run_create → payroll_adjustment_add）。成功後は run／一覧／プレビューを再取得。
  async function addAdjustment(castId: string) {
    if (adjBusy) return; // 264-8: 送信中の二重発火を止める
    setAdjMsg("");
    const reason = adjForm.reason.trim();
    if (reason.length < 1 || reason.length > 200) { setAdjMsg("理由は 1〜200 字で入力してください。"); return; }
    const body: Record<string, unknown> = { storeId, period, castId, kind: adjForm.kind, beforeWithholding: adjForm.kind === "add" ? true : adjForm.before, showDetail: adjForm.kind === "add" ? true : adjForm.showDetail, reason }; // ★0239（裁定511-8b）: 加算は源泉の対象・明細に必ず出す（原則7＝明示値を送る）
    if (adjForm.kind === "add") {
      const amount = Number(adjForm.amount);
      if (!Number.isInteger(amount) || amount <= 0) { setAdjMsg("加算の金額は 1 以上の整数で入力してください。"); return; }
      body.amount = amount;
    } else if (adjForm.kind === "fixed") {
      const amount = Number(adjForm.amount);
      if (!Number.isInteger(amount) || amount < 0) { setAdjMsg("金額は 0 以上の整数で入力してください。"); return; }
      body.amount = amount;
    } else {
      const pct = Number(adjForm.pct);
      const bp = pctToBp(pct); // 264-7: 保存は Math.round(pct×100) の bp 整数
      if (!Number.isFinite(pct) || bp < 0 || bp > 10000) { setAdjMsg("率は 0〜100 %（小数 2 桁まで）で入力してください。"); return; }
      body.ratePct = pct;
    }
    setAdjBusy(true);
    try {
      const res = await fetch("/api/payroll/adjustment/add", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) {
        const em = String(j.error ?? "");
        setAdjMsg(res.status === 409 ? "この期間は確定済みのため追加できません（解除後に編集）。" : res.status === 403 ? "権限がありません。" : `エラー(${res.status}): ${em}`);
        return;
      }
      setAdjForm((f) => ({ ...f, amount: "", pct: "", reason: "" }));
      setAdjMsg(adjForm.kind === "add" ? "加算を追加しました。プレビューを再計算しています…" : "調整控除を追加しました。プレビューを再計算しています…");
      await loadRun(); // run が新規作成された場合は runInfo が draft になる（264-12・月次一覧にも下書きとして出る）
      await preview(); // 右パネルの内訳と net に反映
      setAdjMsg(adjForm.kind === "add" ? "加算を追加し、プレビューに反映しました。" : "調整控除を追加し、プレビューに反映しました。");
    } catch (e) {
      setAdjMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setAdjBusy(false);
    }
  }
  // 削除（draft のみ・理由必須＝mig0146 ★3・監査に残す）。★裁定265: 理由はモーダル（delTarget／delReason）から受ける。
  async function deleteAdjustment(id: string, reasonRaw: string) {
    if (adjBusy) return;
    const reason = reasonRaw.trim();
    if (reason.length < 1 || reason.length > 200) { setAdjMsg("理由は 1〜200 字で入力してください。"); return; }
    setAdjMsg("");
    setAdjBusy(true);
    try {
      const res = await fetch("/api/payroll/adjustment/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId, period, id, reason }) });
      const j = await res.json();
      if (!res.ok) { setAdjMsg(res.status === 409 ? "確定済みのため削除できません（解除後に編集）。" : `エラー(${res.status}): ${String(j.error ?? "")}`); return; }
      setDelTarget(null); setDelReason("");
      await loadRun();
      await preview();
      setAdjMsg("調整控除を削除し、プレビューに反映しました。");
    } catch (e) {
      setAdjMsg(`通信エラー: ${(e as Error).message}`);
    } finally {
      setAdjBusy(false);
    }
  }
  // 264-9: draft（run なしを含む）だけ追加・削除を出す。確定後は読取表示のみ（編集は reopen 後）。
  const adjEditable = (runInfo?.status ?? "draft") === "draft";
  // ★0156（裁定309-8・便 V-3）: 控除上書きの set／clear → 再プレビュー＋上書き一覧の再読込（RPC は draft のみ受理＝'run not draft' は写像で表示）
  async function setOverride(castId: string, deductionId: string, enabled: boolean, amountOverride: number | null) {
    if (!runInfo) { setOvMsg("この月の給与の記録がまだありません（先に調整控除を 1 件追加すると記録ができます・上書きは記録ごとに保存します）"); return; }
    setOvBusy(true); setOvMsg(null);
    const { error } = await supabase.rpc("payroll_run_deduction_override_set", { p_run_id: runInfo.id, p_cast_id: castId, p_deduction_id: deductionId, p_enabled: enabled, p_amount_override: amountOverride });
    setOvBusy(false);
    if (error) { setOvMsg(`上書きの保存に失敗: ${rpcErrJa(error.message)}`); return; }
    setOvMsg(enabled ? (amountOverride != null ? `金額を ¥${amountOverride.toLocaleString()} に上書きしました` : "この控除を ON にしました") : "この控除を OFF にしました");
    await loadRun(); await preview();
  }
  async function clearOverride(castId: string, deductionId: string) {
    if (!runInfo) return;
    setOvBusy(true); setOvMsg(null);
    const { error } = await supabase.rpc("payroll_run_deduction_override_clear", { p_run_id: runInfo.id, p_cast_id: castId, p_deduction_id: deductionId });
    setOvBusy(false);
    if (error) { setOvMsg(`上書きの解除に失敗: ${rpcErrJa(error.message)}`); return; }
    setOvMsg("上書きを解除しました（店の設定どおり）");
    await loadRun(); await preview();
  }
  // ★裁定300-2: 発行日の既定＝今日を期（YYYY-MM）の範囲に丸める（期固定）
  const periodEndOf = (p: string) => monthLastDayOf(p); // ★便 X13-H H-9

  // 段Y2: 確定日時の表示整形（値は payroll_runs.finalized_at そのまま・判定には使わない）
  const runFinalizedAt = runInfo?.finalized_at
    ? new Date(runInfo.finalized_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;

  const total = rows?.reduce((s, r) => s + r.net, 0) ?? 0;
  const anomalyTotal = rows?.reduce((s, r) => s + r.anomalyCount, 0) ?? 0;
  // ★裁定340（便 X-13d-2a・X-13-24）: 支払ダイアログ（①行の「未払」②内訳の「支払を記録」）と一括記録（③未払カード）。RPC は既存 payment_record_add（/api/payment/record）だけ。
  const [payDlg, setPayDlg] = useState<PayLine | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  // ★X-13-28（便 P168）: 期間 select の「確定」の印＝この店の run（finalized／paid）の月。run の状態が変わったら読み直す
  const [runPeriods, setRunPeriods] = useState<{ period: string; status: string }[]>([]);
  useEffect(() => {
    if (!storeId) { setRunPeriods([]); return; }
    void supabase.from("payroll_runs").select("period, status").eq("store_id", storeId).then(({ data }) => setRunPeriods((data ?? []) as { period: string; status: string }[]));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, runInfo?.status]);
  const recordPayment = async (castId: string, d: PayDialogDraft): Promise<{ ok: boolean; error?: string }> => {
    if (!runInfo) return { ok: false, error: "確定済みの期間だけ記録できます" };
    try {
      const res = await fetch("/api/payment/record", { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ runId: runInfo.id, castId, amount: d.amount, paidAt: d.paidAt, method: d.method, note: d.note || null, idemKey: crypto.randomUUID() }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return { ok: false, error: res.status === 409 ? "支払額の合計が差引支給額を超えます" : `エラー(${res.status}): ${j.error ?? ""}` };
      return { ok: true };
    } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
  };
  const payLinesOf = (): PayLine[] => (rows ?? []).map((r) => { const cp = castPaid?.get(r.castId); return { castId: r.castId, castName: r.castName, net: cp?.net ?? r.net, paid: cp?.paid ?? 0 }; });

  // ★裁定491（2026-11-12）: 売掛（settings_json.ar_enabled）・送り（okuri_mode none）を使わない店は列ごと出さない。値の残る行（設定を切る前の分）があれば出す
  const arColOn = storeSettings.ar_enabled === true || (rows ?? []).some((r) => !!r.arDeductTotal || !!r.arCarriedTotal);
  const okuriColOn = okuriModeOf(storeSettings) !== "none" || (rows ?? []).some((r) => !!r.okuriDeductTotal);
  // ★251（Agoora 2026-11-29・案 B）: 日払い済みは「控除計」に入れず、列を分けて出す（総支給 − 控除計 − 日払い済み ＝ 差引支給）。日払い済みの人が 1 人もいない月は列ごと出さない（裁定491 と同じ考え方）
  const dailyColOn = !under1280 && (rows ?? []).some((r) => dailyPaidOf(r.breakdown?.pay) > 0);
  return (
    <div className="nox-printpage">
      {slipPrint && (/* ★M-132: 1 人分の明細の印刷（画面では隠す＝nox-print-only・印刷時はこれだけが残る） */
        <section className="nox-print nox-print-only" data-slip-print={slipPrint.castName}>
          <PayslipSlip slip={slipPrint.slip} castName={slipPrint.castName} systems={storeSettings} store={slipStore} issuedOn={new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)} provisional={slipPrint.provisional} />{/* ★M-132 追補: 店舗名（大）＋名前 様・対象期間・発行日・会社名と住所 ★257: 確定前は「見込み」の印・発行日なし（押した時点の判定） */}
        </section>
      )}
      {/* 段0R 第2陣: ヘッダを新シェルの nox-hero へ（master/home/casts/customers/analytics と同基準・表示のみ）。
          印刷時は印刷ページ直下の隔離ルールで従来どおり自動的に落ちる（旧ヘッダと同じ扱い）。 */}
      {/* U-1（裁定99-①）: hero はモック逐語「給与管理」。副文は現行フローの説明を維持。 */}
      <div className="nox-hero">
        <div>
          <h1 style={{ fontSize: 28, margin: "0 0 8px", fontWeight: 700 }}>給与管理</h1>
          <p style={{ margin: 0, color: "var(--sub)", fontSize: 14 }}>
            {/* ★裁定172（v2.1 W1・夜間 O3）: 「出勤」→モック語「勤怠」。「明細公開」（W34＝裁定99-⑦ 後送り）は書かない */}
            勤怠・売上・報酬ルールから計算し、確認・確定・支払まで管理します。
          </p>
        </div>
      </div>

      {/* 段1: 期間選択 */}
      <section className="nox-cardtop" style={{ ...t.card, display: "flex", gap: 12, alignItems: "flex-end" }}>
        <label style={t.fieldLabel}>
          店舗
          <br />
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)} style={{ ...t.input, width: "auto", marginTop: 5 }}>
            {stores.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </label>
        <label style={t.fieldLabel}>
          期間（YYYY-MM）
          <br />
          <span style={{ display: "inline-block", marginTop: 5 }}><PeriodSelect value={period} onChange={setPeriod} finalized={finalizedPeriodsOf(runPeriods)} runPeriods={runPeriods.map((r) => r.period)} /></span>{/* ★X-13-28（便 P168） */}
        </label>
        {/* ★0164（便 W5-2b・裁定334）: 締め日は月末固定・支払日は店設定 pay_day（翌月 N 日・表示と案内用）・内税表示の店は金額表記の印（計算は不変） */}
        <span className="nox-tag" data-payroll-headtag="1" style={{ ...t.tag, fontSize: 11, whiteSpace: "nowrap", alignSelf: "flex-end" }} title="締め日（月末固定）と支払日（店舗設定 › 給与）・金額表記">締め 月末・支払日 翌月 {storeOps.pay_day} 日{storeOps.tax_inclusive_display ? "・金額表記 内税" : ""}</span>
        {/* ★裁定324（0159・便 C-3）: 計算基準（実打刻／確定シフト）＝店設定を run の期の初日で解決（pay.ts と同じ payTimeBasisOf） */}
        {(() => { const b: PayTimeBasis = payTimeBasisOf(storeSettings, `${period}-01`); return <span className="nox-tag" data-payroll-headtag="1" style={{ ...t.tag, fontSize: 11, whiteSpace: "nowrap", alignSelf: "flex-end" }} title="勤務時間の計算基準（店舗設定）">計算基準: {PAY_TIME_BASIS_SHORT[b]}</span>; })()}
        {/* ★便 GV-C C-3（裁定388）: プレビューボタンは廃止（確定前は自動で計算）。確定前は「暫定」の帯 */}
        {!(runInfo && (runInfo.status === "finalized" || runInfo.status === "paid")) && (
          <span className="nox-stpill warn" data-payroll-provisional="1" data-payroll-headtag="1" style={{ alignSelf: "flex-end" }}>暫定（確定前の見込み・{busy ? "計算中…" : "開くたびに再計算"}）</span>
        )}
      </section>

      {/* 段Y2: run バー＝期間・確定バッジ・確定日時を1行に集約（モック）。
          ★ボタンの機能・権限出し分け・無効化条件はいずれも各節の現行実装のまま＝ここは状態の可視化だけ。
            D1 解除／D2 印刷／D3 CSV／確定ボタンは従来どおり各セクションに置いたまま動かしていない。 */}
      {/* U-1（裁定99-①③④）: 4ステップ＋KPI 4枚＋要対応。draft 期（run 行なし＝プレビューのみ）でも描画する。
          ★状態の表示だけ＝各操作ボタンは従来どおり各セクション（機能・権限・無効化条件は不変）。
          モックの4段目「公開」（LINE 明細公開）は T3 後送りのため「支払・明細」（裁定99-⑦）。 */}
      {/* U-1 是正A: 枠（ステップ/KPI/要対応）はプレビュー前から常時描画＝値は「—」で待つ。 */}
      {(() => {
        const status = runInfo?.status ?? "draft";
        // KPI: 確定期＝凍結 sum4（現行定義のまま）／draft 期＝プレビュー rows の表示層合算（裁定99-③・純関数）
        const isFrozen = status === "finalized" || status === "paid";
        const kpi = isFrozen ? sum4 : rows ? kpiOfDraftRows(rows) : null;
        const issues = rows ? issuesOfDraft(blockers, warnings) : null;
        // ステップ状態: draft＝①済（rows あり）②現在地／finalized＝③まで済・④現在地／paid＝全て済
        const stage = status === "paid" ? 4 : status === "finalized" ? 3 : rows ? 1 : 0;
        const next = status === "paid" ? "この期間は支払済みです"
          : status === "finalized" ? "次: 行の「未払」を押して支払を記録"
          : rows ? "次: 要対応を確認して「この期間を確定する」"
          : "次: 勤怠・売上は開いたときに自動で取り込みます";
        const STEPS = [
          ["集計", "自動で取込"], ["内容確認", "要対応を解消"],
          ["給与確定", "確定後は金額を固定"], ["支払・明細", "支払記録と出力"],
        ] as const;
        return (
        <section className="nox-cardtop" style={t.card}>
          {runInfo && (
            <div className="nox-runbar">
              <span className="p num">{period}</span>
              <span className={`nox-runbadge ${runInfo.status === "paid" ? "paid" : runInfo.status === "finalized" ? "fin" : ""}`}>
                {runInfo.status === "paid" ? "支払済" : runInfo.status === "finalized" ? "確定済み" : "下書き（未確定）"}
              </span>
              {runFinalizedAt && (
                <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>確定 {runFinalizedAt}</span>
              )}
              {sum4 && <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>{sum4.n} 名</span>}
            </div>
          )}
          {/* U-1 是正D: 4ステップ＝モックの4カード（番号・タイトル・補足1行・現在位置を金枠で強調） */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 8, margin: "8px 0 8px" }}>
            {STEPS.map(([label, sub], i) => {
              const done = i < stage;
              const active = i === stage;
              return (
                <div key={label} style={{
                  padding: "8px 11px", borderRadius: 9,
                  border: `1px solid ${active ? "var(--gold)" : done ? "var(--line)" : "var(--line2)"}`,
                  background: active ? "var(--goldface)" : "var(--card2)",
                  opacity: done || active ? 1 : 0.75,
                }}>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: done || active ? "var(--champ)" : "var(--sub)" }}>
                    {done ? "✓" : i + 1} {label}
                  </div>
                  <div style={{ fontSize: 10.5, color: "var(--sub)", marginTop: 2 }}>{sub}</div>
                </div>
              );
            })}
          </div>
          <p style={{ fontSize: 11.5, color: "var(--v2-muted)", margin: "0 0 10px" }}>{next}</p>

          {/* KPI 4枚（裁定99-③）: 支給総額／控除合計／差引支給額／未支払。
              確定期＝凍結値 Σ（定義は D3 CSV の payrollCsvCells と逐語同一）・draft 期＝rows の表示層合算（参考値）。
              率計算・丸め直し・整合補正は一切しない。 */}
          {/* U-1 是正A: KPI 枠は常時表示＝未プレビューは「—」。是正C: 控除 0 円は符号なし。 */}
          <div className="nox-paysum">
            <div className="nox-paycard">
              <div className="l">支給総額{kpi && !isFrozen ? "（参考値）" : ""}</div>
              <div className="v num">{kpi ? `¥${kpi.gross.toLocaleString()}` : "—"}</div>
              {kpi && isFrozen && prevNet !== null && prevNet > 0 && sum4 ? (
                <div className="l" style={{ marginTop: 2 }}>
                  差引の前月比 <span className="num" style={{ fontWeight: 700, color: sum4.net >= prevNet ? "var(--ok)" : "var(--bad)" }}>
                    {sum4.net >= prevNet ? "+" : ""}{Math.round(((sum4.net - prevNet) / prevNet) * 100)}%
                  </span>
                </div>
              ) : null}
            </div>
            <div className="nox-paycard">
              <div className="l">控除合計（源泉含む）</div>
              <div className="v num">{kpi ? (kpi.ded > 0 ? `−¥${kpi.ded.toLocaleString()}` : "¥0") : "—"}</div>
              <div className="l" style={{ marginTop: 2 }}>うち源泉 <span className="num">{kpi ? `¥${kpi.wh.toLocaleString()}` : "—"}</span></div>
              {/* ★251（Agoora 2026-11-29・案 B）: 日払い済みは控除合計に入れず、別の 1 行で出す（支給総額 − 控除合計 − 日払い済み ＝ 差引支給額）。0 の月は出さない・説明は下の注に 1 文 */}
              {kpi && kpi.daily > 0 && (
                <div className="l" style={{ marginTop: 2 }} data-kpi-daily-paid={kpi.daily}>日払い済み <span className="num">−¥{kpi.daily.toLocaleString()}</span></div>
              )}
            </div>
            <div className="nox-paycard net">
              <div className="l">差引支給額</div>
              <div className="v num">{kpi ? `¥${kpi.net.toLocaleString()}` : "—"}</div>
              <div className="l" style={{ marginTop: 2 }}>{kpi ? `${kpi.n} 名分` : "計算中"}</div>
            </div>
            <div className="nox-paycard">
              <div className="l">未支払</div>
              {kpi && status === "paid" ? (
                /* ★#82: run が paid なら ¥0・通常色（赤にしない）・「支払済み化済み」。Σnet−Σpaid の再計算はしない（表示のみ・B5-1） */
                <>
                  <div className="v num">¥0</div>
                  <div className="l" style={{ marginTop: 2 }}>支払済み化済み</div>
                </>
              ) : kpi && isFrozen && unpaid !== null ? (
                <>
                  <div className="v num" style={{ color: unpaid > 0 ? "var(--bad)" : "var(--ok)" }}>¥{unpaid.toLocaleString()}</div>
                  <div className="l" style={{ marginTop: 2 }}>{unpaid <= 0 ? "全額支払済み" : "行の「未払」を押して支払を記録"}</div>
                  {/* ★裁定340-③: 未払の全員を一括記録（方法と日付を 1 回選ぶ→確認→1 人ずつ既存 RPC） */}
                  {unpaid > 0 && status === "finalized" && (
                    <div className="nox-actions" style={{ marginTop: 6 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setBulkOpen(true)}>未払の全員を一括記録</button></div>
                  )}
                </>
              ) : (
                <>
                  <div className="v num">—</div>
                  <div className="l" style={{ marginTop: 2 }}>確定後に支払を記録</div>
                </>
              )}
            </div>
          </div>
          {kpi && (
            <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: 0 }}>
              {isFrozen
                ? "※確定時に凍結された明細の合計です（画面側での再計算はしていません）。"
                : "※プレビュー（参考値）の合計です。確定時点で再計算した値が正となります。"}
              {kpi.daily > 0 && <span data-kpi-daily-note="1">日払い済みは控除合計に入れていません（差引支給額から別に引いています）。</span>}{/* ★251 */}
            </p>
          )}

          {/* 要対応（裁定99-④）: 「集計」ステップ直下。是正A: 枠は常時＝未プレビューは案内文。 */}
          <div style={{ marginTop: 10, padding: "10px 12px", borderRadius: 8, fontSize: 13,
            border: `1px solid ${issues?.some((x) => x.kind === "blocker") ? "var(--bad)" : "var(--line2)"}` }}>
            <strong style={{ color: issues?.some((x) => x.kind === "blocker") ? "var(--bad)" : "var(--champ)" }}>
              要対応{issues && issues.length > 0 ? `（${issues.length}件）` : ""}
            </strong>
            {!issues ? (
              <span style={{ marginLeft: 10, color: "var(--sub)" }}>計算が終わると表示されます</span>
            ) : issues.length === 0 ? (
              <span style={{ marginLeft: 10, color: "var(--ok)" }}>要対応なし</span>
            ) : (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {issues.map((x, i) => (
                  <li key={i} style={{ color: x.kind === "blocker" ? "var(--bad)" : undefined }}>
                    {x.castName}: {x.label} — <span style={{ color: "var(--sub)" }}>{x.detail}</span>
                    {x.href && <> <a href={x.href} className="nox-link">設定 › キャスト・報酬 ›</a></>}
                  </li>
                ))}
              </ul>
            )}
            {rows && !rows.some((r) => r.frozen) && (/* ★便 X13-I I-5: ノルマ未達の減額の提案（確定前のプレビューだけ） */
              <NormProposals rows={rows.filter((r) => !!r.normProposal).map((r) => ({ castId: r.castId, castName: r.castName, normProposal: r.normProposal! }))}
                runId={runInfo && runInfo.status === "draft" ? runInfo.id : null} period={period} storeId={storeId} midMonth={!finalizeGuardOf(periodEndOf(period), bizDateOf(new Date().toISOString(), cutoffHm)).ok}
                onDone={async (text) => { setMsg(text); await loadRun(); await preview(); }} />
            )}
          </div>
        </section>
        );
      })()}

      {/* ★裁定315（便 AB-2）: 確定後の打刻修正（0 件なら何も出さない）。★0161（裁定327・便 M1-5）: 未閉鎖の出勤（open_punch）は下書きの run にも積まれる＝status で絞らず run があれば描く */}
      {runInfo && (
        <PayrollAttentions runId={runInfo.id} runPeriod={period} onCarry={(c) => { setMsg(""); setCarry(c); setPeriod(c.period); }} />
      )}

      {msg && <Toast msg={msg} />}

      {/* ★裁定340（便 X-13d-2a）: 支払ダイアログ＝①行の「未払」／②内訳の「支払を記録」から。既存 RPC payment_record_add（/api/payment/record）・成功で loadRun（支払状態と未支払 KPI を再読込） */}
      {payDlg && (
        <PayDialog line={payDlg} onClose={() => setPayDlg(null)}
          onSubmit={async (d) => { const r = await recordPayment(payDlg.castId, d); if (r.ok) { setPayDlg(null); setMsg(`${payDlg.castName} の支払を記録しました（${d.amount.toLocaleString()} 円）`); await loadRun(); } return r; }} />
      )}
      {bulkOpen && (
        <BulkPayDialog lines={payLinesOf()} onClose={() => setBulkOpen(false)}
          onRun={async (d, items) => { const out: BulkResult[] = []; for (const it of items) { const r = await recordPayment(it.castId, { ...d, amount: it.amount }); out.push({ ...it, ok: r.ok, error: r.error }); } await loadRun(); return out; }} />
      )}
      {/* ★0154 D4: 精算調整モーダル（明細から＝当期 draft run へ・成功で調整行と run を再読込） */}
      {settle && runInfo && (
        <SettlementModal storeId={storeId} castId={settle.castId} castName={settle.castName} runId={runInfo.id} biz={null}
          onClose={() => setSettle(null)} onDone={(text) => { setMsg(text); void loadRun(); }} />
      )}
      {/* ★0154 D5: 懲戒減給モーダル（雇用・当期 draft run へ・成功で調整行と run を再読込） */}
      {sanct && runInfo && (
        <SanctionModal runId={runInfo.id} castId={sanct.castId} castName={sanct.castName}
          onClose={() => setSanct(null)} onDone={(text) => { setMsg(text); void loadRun(); }} />
      )}
      {finalized && <p style={{ color: "var(--champ)", fontSize: 14, fontWeight: "bold" }}>{finalized}</p>}

      {/* 段2: プレビュー（参考値） */}
      {/* U-1 是正A: キャスト別表の枠はプレビュー前から描画（ヘッダ＋案内の空行） */}
      {!rows && (
        <section className="nox-cardtop" style={t.card}>
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table className="nox-table">
            <thead>
              <tr>
                <th style={t.th}>キャスト</th>
                <th style={{ ...t.th, textAlign: "right" }}>総支給</th>
                <th style={{ ...t.th, textAlign: "right" }}>控除計</th>
                <th style={{ ...t.th, textAlign: "right" }}>差引支給</th>
                <th style={t.th}>状態</th>
              </tr>
            </thead>
            <tbody>
              <tr><td colSpan={5} style={{ ...t.td, color: "var(--sub)", textAlign: "center", padding: "18px 0" }}>計算が終わると表示されます</td></tr>
            </tbody>
          </table>
          </div>
        </section>
      )}
      {/* ★裁定560（Agoora 2026-11-29・月 2 回払い）: 月 2 回の店（settings_json.pay_split = 'twice'）の下書きの月だけ＝前半分の支払いの窓と、差引がマイナスの人の知らせ（止めない）。月 1 回の店（鍵なし）は何も出ない */}
      {rows && paySplitOf(storeSettings) === "twice" && (runInfo?.status ?? "draft") === "draft" && (
        <>
          <FirstHalfPanel storeId={storeId} period={period} payDay={firstHalfPayDayOf(storeSettings)} onChanged={() => void preview()} />
          {(() => { const n = negativeNetNoticeOf(rows.map((r) => ({ castName: r.castName, net: r.net }))); return n ? <p className="nox-alert" style={{ fontSize: 12, margin: "0 0 12px" }} data-negative-net-notice="1">{n}</p> : null; })()}
        </>
      )}
      {rows && (
        <>
          {/* U-1（裁定99-④）: blockers/warnings は「要対応」区画へ統合。是正C: 参考値注記は KPI 下の1回に一本化。 */}
          {incentives.length > 0 && (
            <div className="nox-cardtop" style={{ ...t.card, border: "1px solid var(--line2)", fontSize: 13 }}>
              <strong style={{ color: "var(--champ)" }}>出勤ボーナス（給与へ加算済み）</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {incentives.map((inc) => (
                  <li key={inc.id} style={{ color: inc.warnEmptyPool ? "var(--bad)" : undefined }}>
                    {inc.bizDate} {inc.amountMode === "per_head" ? "定額/人" : "プール按分"} <span style={t.num}>¥{inc.amount.toLocaleString()}</span> →
                    {" "}総配分 <span style={t.num}>¥{inc.distributedTotal.toLocaleString()}</span>・受給 <span style={t.num}>{inc.recipientCount}</span> 人
                    {inc.warnEmptyPool && " ⚠ 受給者0人（プール未配分）"}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {anomalyTotal > 0 && (
            <p style={{ fontSize: 12, color: "var(--bad)" }}>打刻の不整合（退勤の記録が無い等）: 計 <span style={t.num}>{anomalyTotal}</span> 件。確定は止まりませんが内容をご確認ください。</p>
          )}
          {(() => { const bj = beforeJoinedSummaryOf(rows); return bj && (/* ★起票255（決め ウ・Agoora 2026-11-30）: 入店日より前の出勤がある人がいる月＝要対応に警告（赤）の 1 行・確定のボタンも止める（DB は 'work before joined' で断る） */
            <p className="nox-inset" style={{ padding: "8px 12px", marginBottom: 8, fontSize: 12.5, color: "var(--bad)", fontWeight: 700 }} role="alert" data-before-joined={bj.count}>！ {bj.text}</p>); })()}
          {(() => { const ob = openBreakSummaryOf(rows); return ob && (/* ★0214（相談役 11/25 の D5）: 閉じ忘れの休憩＝要対応に 1 行（休憩開始から退勤までを休憩にした） */
            <p className="nox-inset" style={{ padding: "8px 12px", marginBottom: 8, fontSize: 12.5, color: "var(--gold)" }} role="status" data-open-break={ob.count}>△ {ob.text}</p>); })()}
          {/* ★N3 AV-4（2026-09-24）: 退勤の記録が無い勤務＝既存の punches／attendance（preview の missingOutDates）から。一覧は折りたたみ・出勤板へのリンク */}
          {(() => {
            const mo = missingOutSummaryOf(rows);
            return mo && (
              <details className="nox-inset" style={{ padding: "8px 12px", marginBottom: 8, fontSize: 12.5 }} role="status">
                <summary style={{ cursor: "pointer", color: "var(--gold)" }}>△ {mo.text}（一覧を開く）</summary>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {mo.items.map((it) => <li key={`${it.castName}-${it.date}`}>{it.castName}: {it.md}</li>)}
                </ul>
                <a href="/shift" className="nox-link" style={{ display: "inline-block", marginTop: 4 }}>出勤板で退勤を記録する ›</a>
              </details>
            );
          })()}
          {/* ★便 M-10（Agoora 確定 10/26 ⑧）: シフト無し出勤＝時給なしの仕様は維持・要対応として件数と行（当日追加配置へ） */}
          {(() => {
            const ns = noShiftSummaryOf(rows);
            return ns && (
              <details className="nox-inset" style={{ padding: "8px 12px", marginBottom: 8, fontSize: 12.5 }} role="status" data-no-shift={ns.count}>
                <summary style={{ cursor: "pointer", color: "var(--gold)" }}>△ {ns.text}（一覧を開く）</summary>
                <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                  {ns.items.map((it) => <li key={`${it.castId}-${it.date}`}>{it.castName}: {it.md} <a href={it.href} className="nox-link" data-no-shift-add={it.date}>当日追加配置 ›</a></li>)}
                </ul>
              </details>
            );
          })()}
          {/* 段Y2: 明細表＝★列構成・並び・数値は現行と完全に同一。
              変えたのは (a) キャスト名に段P の写真アバターを添える (b) net を白太で強調
              (c) ≤641 で補助列（税区分・売掛・前借り・送り・anomaly）を CSS で畳む
                  ＝列を削除するのではなく狭い画面で隠すだけ（>641 では全列が出る）。 */}
          {/* ★U-1 是正B: 表=左 2/3・明細=右 1/3（sticky）。狭幅は flexWrap で縦積み。 */}
          <div className="nox-paycols" style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>{/* ★裁定365（GV-13・便 GV-A）: 表は全幅＝右パネルは ≥1280 だけ横並び */}
          <div style={{ flex: "2 1 480px", minWidth: 0 }}>
          {/* E8-5 payroll#4（T2）: 名前検索＝client フィルタ（並び・数値は不変） */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
            <input value={rowQ} onChange={(e) => setRowQ(e.target.value)} placeholder="キャスト名で絞り込み"
              aria-label="キャスト名で絞り込み" style={{ ...t.input, width: 220 }} />
            {/* ★裁定175（v2.1 W22・夜間 O3）: 税区分チップ（全員／雇用／委託）＝取得済み rows の client 絞り込みのみ。
                モックの「要確認／キャスト／スタッフ」チップは器なし（要確認の状態保存＝W19・スタッフ給与＝W24）＝置かない */}
            <div className="nox-seg" role="group" aria-label="税区分で絞り込み">
              {([["", "全員"], ["雇用", "雇用"], ["委託", "委託"]] as const).map(([v, l]) => (
                <button key={v || "all"} type="button" className={rowTax === v ? "on" : ""} aria-pressed={rowTax === v}
                  onClick={() => setRowTax(v)}>{l}</button>
              ))}
            </div>
          </div>
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table className="nox-paytable v365" style={{ borderCollapse: "collapse", width: "100%", fontSize: 13, marginBottom: 12 }}>{/* ★裁定365: <1280 は 7 列（税区分＝名前下チップ・売掛＝手取り下・送り／不整合は隠す）・<900 はカード（globals.css） */}
            <thead>
              <tr>
                <th style={t.th}>キャスト</th>
                <th className="fold" style={t.th}>税区分</th>
                {/* E8-5 payroll#2: preview breakdown の復元列（時間・総支給・控除計＝サーバ計算値の再掲のみ） */}
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>時間</th>
                {/* ★裁定176（W23）: 日数＝wdays の件数（表示のみ） */}
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>日数</th>
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>総支給</th>
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>控除計</th>
                {dailyColOn && <th className="fold" style={{ ...t.th, textAlign: "right" }} title="控除計には入れていません（差引支給から別に引いています）" data-daily-paid-head="1">日払い済み</th>}{/* ★251（Agoora 2026-11-29・案 B）: 1,280px 以上・日払い済みの人がいる月だけ */}
                {arColOn && <th className="fold" style={{ ...t.th, textAlign: "right" }}>売掛</th>}{/* ★裁定491: 売掛を使わない店は列ごと出さない（値が残る行があれば出す） */}
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>貸付返済</th>{/* ★裁定458 ①④: 前借り（貸付）の返済 */}
                {okuriColOn && <th className="fold" style={{ ...t.th, textAlign: "right" }}>{okuri4wayOn() ? OKURI_HEAD[okuriModeOf(storeSettings)] : "送り"}</th>}{/* ★便 P175-prep P-7（裁定414）: 0177 後は方式を見出しに（実費／定額／店負担＝控除なし） */}
                <th style={{ ...t.th, textAlign: "right" }}>差引支給</th>
                <th className="fold" style={{ ...t.th, textAlign: "right" }}>不整合</th>
                {/* ★U-1（裁定99-②）: 状態列＝支払状態のみ（未確定/未払/一部/支払済・キャスト単位確定は作らない） */}
                <th style={t.th}>状態</th>
              </tr>
            </thead>
            <tbody>
              {rows.filter((r) => (!rowQ.trim() || r.castName.toLowerCase().includes(rowQ.trim().toLowerCase()))
                && (rowTax === "" || r.taxMode === rowTax)).map((r) => {
                const z = (v: number | undefined) => v ?? 0;
                const pay = r.breakdown?.pay;
                const gross = pay ? z(pay.gross) : null; // ★裁定303 追補1: 総支給＝gross（extras は内在＝裁定26・足さない）
                const ded = pay ? totalDeductionsOf(pay) : null; // 裁定264-3（旧: z(fixedDed)+…+z(normPenalty) の 7 項）
                const daily = dailyPaidOf(pay); // ★251: 日払い済み（控除計 ded には入れない・pay.ts が差引から引いた額＝下書きも凍結も pay.dailyPaidGross）
                return (
                <tr key={r.castId} className={detailCast === r.castId ? "is-sel" : undefined} /* ★束 N1（12/3）: 右に貼った「状態」の列の地を開いた行の色に（globals.css） */ onClick={() => { setSlipPreview(false); setDetailCast((v) => (v === r.castId ? null : r.castId)); }}
                  style={{ cursor: "pointer", background: detailCast === r.castId ? "var(--card2)" : undefined }}>
                  <td className="c-name" style={t.td}>
                    {/* 段0R 第2陣: モック .castcell 逐語（アバター30px・gap9・名前 bold）。表示のみ・値と並びは不変。 */}
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 9 }}>
                      <CastAvatar name={r.castName} url={photoUrls.get(castIdOf[r.castId] ?? r.castId)} variant="flat" size={30} />
                      <span style={{ fontWeight: 700 }}>{r.castName}</span>
                      <span className="nox-paytax">{r.taxMode}</span>{/* ★裁定365: <1280 の税区分チップ */}
                    </span>
                  </td>
                  <td className="fold" style={t.td}>{r.taxMode}</td>
                  {/* ★裁定303-3／303 追補1: 0h かつ日数>0 は「打刻なし／不完全」を薄字で（値は変えない） */}
                  <td className="fold" style={{ ...t.td, ...t.num, textAlign: "right" }}>{(() => { const hc = hoursCellOf(pay?.wHours, Array.isArray(pay?.wdays) ? pay.wdays.length : 0); return <><Link href={`/payroll?tab=attendance&store=${storeId}&period=${period}&cast=${r.castId}`} className="nox-link num" data-kintai-link={r.castId} title="勤怠表を開く">{hc.text}</Link>{hc.note && <span style={{ display: "block", fontSize: 10.5, color: "var(--sub)", fontWeight: 400 }}>{hc.note}</span>}</>; })()}</td>{/* ★便 SH-UI-c C-2 ③: 時間セル→勤怠表 */}
                  {/* ★裁定176（W23）: 日数＝PayResult.wdays の件数（サーバ計算の日次内訳をそのまま数えるだけ） */}
                  <td className="fold c-days" style={{ ...t.td, ...t.num, textAlign: "right" }}>{Array.isArray(pay?.wdays) ? `${pay.wdays.length}日` : "-"}</td>
                  <td className="fold" style={{ ...t.td, ...t.num, textAlign: "right" }}>{gross != null ? gross.toLocaleString() : "-"}</td>
                  <td className="fold" style={{ ...t.td, ...t.num, textAlign: "right", color: ded ? "var(--bad)" : "var(--sub)" }}>{ded ? `−${ded.toLocaleString()}` : "-"}</td>
                  {dailyColOn && <td className="fold" style={{ ...t.td, ...t.num, textAlign: "right", color: daily ? "var(--bad)" : "var(--sub)" }} data-daily-paid={daily}>{daily ? `−${daily.toLocaleString()}` : "-"}</td>}{/* ★251 */}
                  {arColOn && dedCell(r.arDeductTotal, r.arCarriedTotal, "fold")}
                  {advCell(r.advDeductTotal, r.advCarriedTotal, "fold")}
                  {okuriColOn && dedCell(r.okuriDeductTotal, undefined, "fold")}
                  {/* net＝読む情報の最重要値ゆえ白太（値そのものは r.net のまま・書式も toLocaleString で不変） */}
                  <td className="c-net" style={{ ...t.td, ...t.num, textAlign: "right", fontWeight: 700, color: "var(--v2-text)" }}>{r.net.toLocaleString()}{r.arDeductTotal ? <small className="nox-payar">売掛 −{r.arDeductTotal.toLocaleString()}</small> : null}{daily ? <small className="nox-paydaily" data-daily-paid-sub={daily}>日払い済み −{daily.toLocaleString()}</small> : null}{/* ★251: 1,280px 未満は列の代わりに差引支給の下（売掛と同じ置き方） */}</td>
                  <td className="fold" style={{ ...t.td, ...t.num, textAlign: "right", color: r.anomalyCount ? "var(--bad)" : "var(--sub)" }}>{r.anomalyCount || "-"}</td>
                  {(() => {
                    // ★U-1（裁定99-②）→★便 X-7: run の status と整合＝paid なら「支払済」・部分払いは「一部 ¥残」・それ以外「未払」（未支払カードと同じ元＝net − 支払記録合計）。draft/run なし＝未確定
                    const cp = castPaid?.get(r.castId);
                    const cell = payStatusCellOf(runInfo?.status, castPaid && cp ? cp : null);
                    const col = cell.tone === "ok" ? "var(--ok)" : cell.tone === "part" ? "var(--gold)" : cell.tone === "bad" ? "var(--bad)" : "var(--sub)";
                    const payable = runInfo?.status === "finalized" && !!cp && cell.tone !== "ok" && cell.tone !== "mute"; // ★裁定340-①: 未払／一部を押すと支払ダイアログ
                    return <td className="c-ops" style={{ ...t.td, fontWeight: 700, color: col, whiteSpace: "nowrap" }} title={cp ? `支払済 ¥${cp.paid.toLocaleString()}／差引支給 ¥${cp.net.toLocaleString()}` : undefined}>{payable ? <button type="button" className="nox-rowbtn" data-row-pay={r.castId} style={{ fontWeight: 700, color: col, borderColor: col }} /* ★便 X13-G W-5: 枠ボタン 44px */ title="押して支払を記録" onClick={(e) => { e.stopPropagation(); setPayDlg({ castId: r.castId, castName: r.castName, net: cp!.net, paid: cp!.paid }); }}>{cell.label}</button> : cell.label}
                      {/* ★便 GV-C C-3（裁定388）: 行の操作＝「明細 PDF」（右パネルの明細を開く＝そこから印刷／PDF）・「支払済み」は左の状態（確定済みの未払／一部で支払ダイアログ＝裁定340） */}
                      <button type="button" className="nox-rowbtn" data-row-slip={r.castId} style={{ marginLeft: 8 }} /* ★便 X13-G W-5: 枠ボタン 44px */
                        onClick={(e) => { e.stopPropagation(); setDetailCast(r.castId); setSlipPreview(true); }}>明細</button>{/* ★M-132: ボタン名＝「明細」（PDF の保存はプレビュー上部の「PDF で保存」） */}
                    </td>;
                  })()}
                </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          {/* U-1 是正B: 旧・行タップ下展開パネルは右 sticky パネルへ置換（削除） */}
          {/* 複数キャスト表の「締め」＝合計バー。段0R 第3陣: 金ベタ地＋黒文字（t.slipFoot 共用）をやめ、
              panel 地＋白太金額へ＝金は選択・主ボタン・バッジの3役のみの裁定に一致。
              ★合計値と行数の式は不変。t.slipFoot 自体は非改変＝payslip 帳票（ps-foot・
                print CSS が .ps-foot で反転）側の見た目に影響させない（print 側に slipFoot の参照なしを grep 確認済み）。 */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10,
                        background: "var(--card2)", border: "1px solid var(--line)", color: "var(--ink)",
                        borderRadius: 9, padding: "9px 13px", fontWeight: 800 }}>
            <span>合計（{rows.length} 名）</span>
            <b style={{ ...t.slipFootVal, color: "var(--ink)" }}>¥{total.toLocaleString()}</b>
          </div>

          {/* 段3: 確定。★#78: finalized／paid の間は非表示（draft のみ）。★#75: disabled の理由をボタン脇と title に出す（要対応 N 件） */}
          {(runInfo?.status ?? "draft") === "draft" && (() => { /* ★相談役 11/26 の夜便 N の N6 a（#17）: 旧 status は 666 行の囲みの外＝ブラウザの window.status（空の文字）を読み、ボタンが一度も出なかった（2026-09-10 の 5d775032 から）。666 行と同じ式に */
            // ★裁定316（便 X-8-13）: 期間終了の翌営業日から確定できる（API も同じ判定で 400・DB は 0158）。プレビュー・内容確認は途中でも可
            const guard = finalizeGuardOf(periodEndOf(period), bizDateOf(new Date().toISOString(), cutoffHm));
            const bj = beforeJoinedSummaryOf(rows); // ★起票255（決め ウ）: 入店日より前の出勤がある人がいる月は確定のボタンを止める（期間終了の前の止めの次・中央のボタンの隣に赤の 1 行）
            const why = !guard.ok ? guard.message : bj ? bj.short : blockers.length > 0 ? `要対応 ${blockers.length} 件を解消してください` : rows.length === 0 ? "対象キャストがいません" : "";
            return (
              <div className="nox-actions" style={{ gap: 10, marginTop: 10 /* ★2026-11-27（相談役 14:45）: 合計の枠とのすき間（枠の上と同じ 10） */ }}>{/* ★裁定244: 節直下の実行＝中央（why 注記は隣に残す） */}
                <button onClick={finalize} disabled={busy || !guard.ok || !!bj || blockers.length > 0 || rows.length === 0}
                  title={why || undefined} style={blockers.length || bj ? { ...t.btnGhost } : { ...t.btnGold }}>
                  この期間を確定する
                </button>
                {why && <span style={{ fontSize: 12, color: "var(--danger-ink)", fontWeight: 700 }}>{why}</span>}
              </div>
            );
          })()}
          </div>

          {/* ★U-1 是正B: 右パネル明細（sticky・PayslipSlip と同じ順序・0円行は非表示・数値は preview 再掲のみ） */}
          {(() => { const asideNode = (/* ★便 M3 M-25: 同じ中身を 1,024px 以上は右パネル・未満はシート（開いた行ハイライト＝detailCast・閉じると同じ位置） */
          <aside style={{ flex: "1 1 260px", minWidth: 260, position: narrow ? "static" : "sticky", top: 12 }} data-pay-detail-panel={narrow ? "sheet" : "aside"}>
            <section className="nox-cardtop" style={{ ...t.card, marginBottom: 0 }}>
              {(() => {
                const r = detailCast ? rows.find((x) => x.castId === detailCast) : null;
                const pay = r?.breakdown?.pay;
                if (!r || !pay) {
                  return <p style={{ fontSize: 12.5, color: "var(--sub)", margin: 0 }}>行を選択すると内訳を表示</p>;
                }
                const z = (v: number | undefined) => v ?? 0;
                // ★裁定303-1／303-2: 支給／控除の行＝PayslipSlip と同じ単一関数（同じ行・同じ順・同じ値）。残り物の行（旧「その他」系の合算行）は作らない。
                //   preview は凍結前＝調整控除の理由行は breakdown.adjustmentsShown（264-10）・extras は gross に内在（裁定26＝二重加算しない）
                const bd = breakdownLinesOf({ systems: storeSettings as Record<string, unknown> | null, /* ★便 GV-C C-10（GV-53） */ frozen: runInfo?.status === "finalized" || runInfo?.status === "paid", /* ★便 SH-UI-c2 C2-9 ④ */
                  pay: pay as unknown as BreakdownPayLike, extras: r.breakdown?.extras ?? [], period, splitAtD: (pay.slideBasis as { apply?: string } | undefined)?.apply === "half" ? [16] : undefined, // ★便 PR-1 R-2（裁定416）: 区間行の日付・半月判定は 16 日で切る
                  adjustments: { before: (r.adjustmentsShown ?? []).filter((a) => a.before_withholding), after: (r.adjustmentsShown ?? []).filter((a) => !a.before_withholding) }, // 264-10: preview が行に載せる凍結形
                  priorMonths: r.breakdown?.prior_months ?? null, // ★0239（裁定511-8a）: 前の月の分の送り・前借りを「（10月分）」の行に
                });
                const adjMine = adjRows.filter((a) => a.cast_id === r.castId);
                const adjLabel = (a: AdjRow) => a.mode === "add" ? `加算 ¥${(a.amount ?? 0).toLocaleString()}` /* ★0239（裁定511-8b） */ : a.mode === "fixed" ? `定額 ¥${(a.amount ?? 0).toLocaleString()}` : `率 ${bpToPct(a.rate_bp ?? 0)}%`;
                const earnTotal = bd.earnTotal; // ★裁定303-1: 行の Σ＝gross（extras 内在・裁定26）
                const dedTotal = bd.dedTotal;   // 裁定264-3: 集約関数と同値（bd.ded の Σ）
                const line = (l: React.ReactNode, v: number, neg = false, key = typeof l === "string" ? l : "node", muted = false, extra?: { label2?: string; amountText?: string }) => ( // ★便 SH-UI-c C-2 ③: 時給行の「× 74.9h」を勤怠表への link に
                  <div key={key} className={extra?.label2 ? "nox-bd-row has-l2" : undefined} data-sales-basis={key === "sales-basis" ? "subtotal" : undefined} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: key === "sales-basis" ? 11 : 12.5, padding: key === "sales-basis" ? "0 0 2px" : "2px 0", opacity: muted ? 0.75 : 1 }}>{/* ★2026-11-19（相談役 ②）: 売上の基準の行は小さく */}
                    <span style={{ color: "var(--sub)" }}>{l}{extra?.label2 && <span className="nox-bd-l2" data-bd-l2="1">{extra.label2}</span>}</span>{/* ★便 SH-UI-c2 C2-9 ⑤: 結果の行＝390px で 2 行目に */}
                    <span className="num" style={neg ? { color: "var(--bad)" } : undefined}>{extra?.amountText ?? `${neg ? "−" : ""}¥${v.toLocaleString()}`}</span>
                  </div>
                );
                return (
                  <>
                    <p style={{ fontSize: 13, fontWeight: 800, margin: "0 0 2px", color: "var(--champ)" }}>
                      {r.castName}
                      {(r.taxMode === "委託" || r.taxMode === "雇用") && (
                        <span style={{ marginLeft: 8, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "2px 9px",
                          border: "1px solid var(--line2)", color: "var(--champ)" }}>{r.taxMode}</span>
                      )}
                    </p>
                    {pay.plan?.name && <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "0 0 6px" }}>{pay.plan.name}</p>}
                    {/* ★0154 D4（裁定293 追補1-2）: 委託で遅刻／当欠の検知がある行＝「精算調整を登録」（当期 draft のみ・source='settlement'） */}
                    {/* ★0154 D5（裁定293-3／294-6）: 雇用＝懲戒減給（就業規則根拠のチェック必須・上限は RPC 'sanction cap'・常時注記）。draft のみ */}
                    {r.taxMode === "雇用" && runInfo?.status === "draft" && (
                      <p style={{ fontSize: 11.5, margin: "0 0 6px" }}>
                        <button type="button" className="nox-link" onClick={() => setSanct({ castId: r.castId, castName: r.castName })}>懲戒減給を登録</button>
                        <span style={{ marginLeft: 6, color: "var(--sub)" }}>上限内でも適法とは限りません</span>
                      </p>
                    )}
                    {r.taxMode === "委託" && ((pay.lateN ?? 0) > 0 || (pay.absentN ?? 0) > 0) && runInfo?.status === "draft" && (
                      <p style={{ fontSize: 11.5, margin: "0 0 6px" }}>
                        遅刻 {pay.lateN ?? 0} 回・当欠 {pay.absentN ?? 0} 回の検知があります。
                        <button type="button" className="nox-link" style={{ marginLeft: 6 }} onClick={() => setSettle({ castId: r.castId, castName: r.castName })}>精算調整を登録</button>
                      </p>
                    )}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", margin: "4px 0 8px" }}>
                      <span style={{ fontSize: 12, color: "var(--sub)" }}>差引支給額</span>
                      <span className="num" style={{ fontSize: 20, fontWeight: 800, color: "var(--v2-text)" }}>¥{r.net.toLocaleString()}</span>
                      {(() => { const cp = castPaid?.get(r.castId); return runInfo?.status === "finalized" && cp && remainingOf(cp) > 0
                        ? (<button type="button" style={{ ...t.btnGhost, ...t.btnSm, marginLeft: 8 }} onClick={() => setPayDlg({ castId: r.castId, castName: r.castName, net: cp.net, paid: cp.paid })}>支払を記録</button>) /* ★裁定340-② */
                        : null; })()}
                    </div>
                    <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "8px 0 2px" }}>支給</p>
                    {bd.earn.map((ln) => line(ln.key === "timePay" ? <Link href={`/payroll?tab=attendance&store=${storeId}&period=${period}&cast=${r.castId}`} className="nox-link" data-kintai-link-line={r.castId} title="勤怠表を開く">{ln.label}</Link> : ln.label, ln.amount, false, ln.key, !!(ln.sub || ln.info), { label2: ln.label2, amountText: ln.amountText }))}{/* ★303-2: 時間行は 0 でも出る（関数が決める） */}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 800, borderTop: "1px solid var(--line2)", marginTop: 4, paddingTop: 4 }}>
                      <span>支給合計</span><span className="num">¥{earnTotal.toLocaleString()}</span>
                    </div>
                    <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "10px 0 2px" }}>控除</p>
                    {bd.ded.map((ln) => line(ln.label, ln.amount, true, ln.key))}
                    {bd.payTwiceNote && <p style={{ fontSize: 11.5, color: "var(--sub)", margin: "4px 0 0", lineHeight: 1.6 }} data-pay-twice-note="1">{bd.payTwiceNote}</p>}{/* ★裁定571-3: 前半分の支払いがある人だけ＝説明の 1 行（赤にしない） */}
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, fontWeight: 800, borderTop: "1px solid var(--line2)", marginTop: 4, paddingTop: 4 }}>
                      <span>控除合計</span><span className="num" style={{ color: dedTotal > 0 ? "var(--bad)" : undefined }}>{dedTotal > 0 ? `−¥${dedTotal.toLocaleString()}` : "¥0"}</span>
                    </div>
                    {/* ★251（Agoora 2026-11-29・案 B）: 右の「控除合計」は日払い済みの行を含む・一覧の「控除計」と上の「控除合計（源泉含む）」は含まない＝同じ言葉が違う数を指すので、日払い済みの人にだけ注を出す */}
                    {dailyPaidOf(pay) > 0 && (
                      <p style={{ fontSize: 11, color: "var(--sub)", margin: "4px 0 0" }} data-ded-daily-note="1">
                        ※この「控除合計」は日払い済み ¥{dailyPaidOf(pay).toLocaleString()} を含みます。一覧の「控除計」と上の「控除合計（源泉含む）」は日払い済みを含まず、「日払い済み」として分けて出しています。
                      </p>
                    )}
                    {/* ★264-11: net 0 床の超過額（当 run では回収されない・繰越消費は 0147）。明細（(c)）には出さない */}
                    {z(pay.adjustOverflow) > 0 && (
                      <p style={{ fontSize: 12, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }}>
                        超過 ¥{z(pay.adjustOverflow).toLocaleString()} は当 run で回収されません
                      </p>
                    )}

                    {/* ★裁定264-1: 調整控除（run 別・cast 別）。一覧＝直 SELECT（RLS）・追加／削除＝route。draft 以外は一覧のみ（264-9） */}
                    <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "10px 0 2px" }}>調整控除{adjEditable ? "" : "（確定済み・読取のみ）"}</p>
                    {adjMine.length === 0 && <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 4px" }}>この期間の調整はありません</p>}
                    {adjMine.map((a) => (
                      <div key={a.id} style={{ borderTop: "1px solid var(--line2)", padding: "5px 0", fontSize: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                          <span className="num" style={{ fontWeight: 700 }}>{adjLabel(a)}{rules0175On() && cancelledLabelOf(a as CancellableRow) && <span data-adj-cancelled="1" style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, color: "var(--bad)" }}>{cancelledLabelOf(a as CancellableRow)}</span>}{/* ★便 P175-prep P-2（裁定413 I-3）: 取消済みの行は消さず印（フラグ true＝0175 の cancelled_at／kind） */}{a.source === "carryover" && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "1px 8px", border: "1px solid var(--line2)", color: "var(--sub)" }}>前期繰越</span>}{a.source === "shortfall" && <span style={{ marginLeft: 6, fontSize: 10.5, fontWeight: 800, borderRadius: 999, padding: "1px 8px", border: "1px solid var(--line2)", color: "var(--sub)" }}>不就労（自動）</span>}</span>{/* ★裁定324-4（便 C-3）: shortfall 行＝sync が管理 */}
                          <span style={{ color: "var(--sub)", fontSize: 11 }}>{a.mode === "add" ? "総支給に足す（源泉の対象）・本人に理由を表示" /* ★0239（裁定511-8b） */ : <>{a.before_withholding ? "源泉前" : "源泉後"}・{a.show_detail ? "本人に理由を表示" : "控除計に合算"}</>}</span>
                        </div>
                        <div style={{ color: "var(--sub)", marginTop: 2, wordBreak: "break-all" }}>{a.reason}</div>
                        {adjEditable && a.source !== "carryover" && a.source !== "shortfall" && !(rules0175On() && isCancelledOf(a as CancellableRow)) && (/* ★裁定272-1／324-4: carryover・shortfall 行は sync が管理＝削除ボタンを出さない */
                          <div className="nox-actions" style={{ justifyContent: "flex-start", marginTop: 4 }}>{/* 裁定244: Danger は左端 */}
                            <button type="button" onClick={() => { setDelReason(""); setDelTarget({ id: a.id, label: `${adjLabel(a)}（${a.reason}）` }); }} disabled={adjBusy || busy}
                              style={{ ...t.btnGhost, ...t.btnSm, border: "1px solid var(--bad)", color: "var(--bad)" }}>削除</button>
                          </div>
                        )}
                      </div>
                    ))}
                    {adjEditable && (
                      <div style={{ borderTop: "1px solid var(--line2)", paddingTop: 8, marginTop: 4, display: "grid", gap: 6 }}>
                        <LegalPayCutNotice employment={(rows ?? []).find((x) => x.castId === detailCast)?.taxMode ?? null} style={{ margin: 0 }} />
                        <div className="nox-seg nox-adjkind" role="group" aria-label="調整の種類" style={{ width: "fit-content" }}>{/* ★小さい便 b（相談役 12/18 20:55）: 390 は幅いっぱい＝globals.css の .nox-adjkind */}
                          {([["fixed", "定額"], ["rate", "率（%）"], ["add", "加算（支給に足す）"]] as const).map(([v, l]) => ( /* ★0239（裁定511-8b・#245）: 払い漏れを足す */
                            <button key={v} type="button" className={adjForm.kind === v ? "on" : ""} aria-pressed={adjForm.kind === v}
                              onClick={() => setAdjForm((f) => ({ ...f, kind: v }))}>{l}</button>
                          ))}
                        </div>
                        {adjForm.kind !== "rate" ? (
                          <label style={t.fieldLabel}>{adjForm.kind === "add" ? "足す金額（総支給に入り、源泉の対象）" : "金額"}<br />
                            <MoneyInput value={adjForm.amount} onChange={(v) => setAdjForm((f) => ({ ...f, amount: v }))}
                              placeholder="例: 5,000" width={160} style={{ marginTop: 3 }} ariaLabel="調整の金額" />
                          </label>
                        ) : (
                          <label style={t.fieldLabel}>率（% ・小数 2 桁まで・総支給に対して）<br />
                            <input type="number" inputMode="decimal" min={0} max={100} step={0.01} value={adjForm.pct} onChange={(e) => setAdjForm((f) => ({ ...f, pct: e.target.value }))}
                              placeholder="例: 12.5" style={{ ...t.input, width: 140, marginTop: 3 }} />
                          </label>
                        )}
                        {adjForm.kind !== "add" && (<>{/* ★0239: 加算は源泉の前後・明細の表示を選ばない（総支給に入る・必ず明細に出す） */}
                        <div className="nox-seg" role="group" aria-label="源泉の前後" style={{ width: "fit-content" }}>
                          {([[true, "源泉の前に引く"], [false, "源泉の後に引く"]] as const).map(([v, l]) => (
                            <button key={String(v)} type="button" className={adjForm.before === v ? "on" : ""} aria-pressed={adjForm.before === v}
                              onClick={() => setAdjForm((f) => ({ ...f, before: v }))}>{l}</button>
                          ))}
                        </div>
                        <label style={{ ...t.fieldLabel, display: "flex", alignItems: "center", gap: 6 }}>
                          <input type="checkbox" checked={adjForm.showDetail} onChange={(e) => setAdjForm((f) => ({ ...f, showDetail: e.target.checked }))} />
                          本人の明細に理由を表示する
                        </label>
                        </>)}
                        <input value={adjForm.reason} onChange={(e) => setAdjForm((f) => ({ ...f, reason: e.target.value }))} placeholder="理由（必須・200 字まで）" maxLength={200}
                          style={{ ...t.input, width: "100%" }} />
                        <div className="nox-actions">{/* 裁定244: 実行＝青塗り・中央 */}
                          <button type="button" onClick={() => void addAdjustment(r.castId)} disabled={adjBusy || busy} style={{ ...t.btnGold, ...t.btnSm }}>
                            {adjBusy ? "送信中…" : adjForm.kind === "add" ? "加算を追加" : "調整控除を追加"}
                          </button>
                        </div>
                      </div>
                    )}
                    {adjMsg && <Toast msg={adjMsg} style={{ margin: "6px 0 0" }} />}
                    {/* ★0156（裁定309-8＝300 追補1・便 V-3）: 固定控除＝店の deductions を行ごとに ON／OFF＋金額上書き（draft のみ編集・finalized は読取表示）→ override_set／clear */}
                    {adjEditable && <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "10px 0 2px" }} data-ded-rules-head="1">控除ルール（この月だけの上書き）</p>}{/* ★便 D M-104（2026-11-05）: 確定済みの月は live の控除マスタ一覧を出さない（凍結された控除の内訳だけ）＝見出しも未確定の月だけ */}
                    {adjEditable && dedRows.length === 0 && <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 4px" }}>この店に有効な固定控除はありません</p>}
                    {(adjEditable ? dedRows : []).map((d) => {
                      const ov = ovRows.find((o) => o.cast_id === r.castId && o.deduction_id === d.id);
                      const on = ov ? ov.enabled : true;
                      const eff = ov?.amount_override ?? d.amount;
                      return (
                        <div key={d.id} style={{ borderTop: "1px solid var(--line2)", padding: "5px 0", fontSize: 12, display: "grid", gap: 4 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                            <span style={{ fontWeight: 700, opacity: on ? 1 : 0.55 }}>{d.name}<span style={{ marginLeft: 6, fontSize: 10.5, color: "var(--sub)" }}>{d.per === "day" ? "日額" : d.per === "rate" ? "率" : "月額"}</span></span>
                            <span className="num" style={{ color: on ? "var(--v2-text)" : "var(--sub)" }}>{on ? `¥${eff.toLocaleString()}${d.per === "rate" ? "%" : ""}` : "OFF"}{ov && <span className="nox-stpill" style={{ marginLeft: 6 }}>上書き</span>}</span>
                          </div>
                          {adjEditable && (
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                              <div className="nox-seg" role="group" aria-label={`${d.name} の ON／OFF`}>
                                <button type="button" className={!on ? "on" : ""} disabled={ovBusy} onClick={() => void setOverride(r.castId, d.id, false, null)}>OFF</button>
                                <button type="button" className={on ? "on" : ""} disabled={ovBusy} onClick={() => void setOverride(r.castId, d.id, true, ov?.amount_override ?? null)}>ON</button>
                              </div>
                              {d.per !== "rate" && (
                                <>
                                  <MoneyInput value={ovAmount[d.id] ?? ""} onChange={(v) => setOvAmount((m) => ({ ...m, [d.id]: v }))}
                                    placeholder={`上書き額（店の設定 ¥${d.amount.toLocaleString()}）`} width={200} ariaLabel={`${d.name} の上書き額`} disabled={ovBusy} />
                                  <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={ovBusy || !/^\d+$/.test(ovAmount[d.id] ?? "")}
                                    onClick={() => void setOverride(r.castId, d.id, true, Number(ovAmount[d.id]))}>金額を上書き</button>
                                </>
                              )}
                              {ov && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={ovBusy} onClick={() => void clearOverride(r.castId, d.id)}>店の設定に戻す</button>}
                            </div>
                          )}
                        </div>
                      );
                    })}
                    {ovMsg && <Toast msg={ovMsg} style={{ margin: "6px 0 0" }} />}
                    {/* ★0156（裁定309-6・便 V-3）: 日払い済み（期間内 daily_pays の合計＝支給後控除行・源泉は既徴収分を差引） */}
                    {(r.dailyN ?? 0) > 0 && (
                      <p style={{ fontSize: 12, margin: "8px 0 0" }}>
                        <b style={{ color: "var(--champ)" }}>日払い済み</b> <span className="num">¥{(r.dailyPaidGross ?? 0).toLocaleString()}</span>
                        <span style={{ color: "var(--sub)" }}>（源泉既徴収 <span className="num">¥{(r.dailyWithheld ?? 0).toLocaleString()}</span>・<span className="num">{r.dailyN}</span> 件）＝差引支給から引かれます。日次精算で支払済みの額は源泉の基礎から除きます{(() => { const fh = (pay as { firstHalf?: { gross: number; withholding: number; days: number; secondHalfDays: number } } | undefined)?.firstHalf; return fh && fh.gross > 0 ? <span data-first-half-in-daily="1">（うち前半分の支払い 額面 <span className="num">¥{fh.gross.toLocaleString()}</span>・源泉 <span className="num">¥{fh.withholding.toLocaleString()}</span>（1〜15 日の {fh.days} 日）＝額面は後半分の源泉の基礎から除き、後半分の源泉は 16 日〜末日の {fh.secondHalfDays} 日で計算します）</span> : null; })()}</span>{/* ★裁定431 ④: 実装どおりの文言（既徴収の相殺はしない＝T17 待ち） */}
                      </p>
                    )}
                    {/* ★裁定432（0183 ★4・フラグ配下）: 源泉と控除の入れ方＝委託は自動額＋「額を指定」・社員は控除 4 欄（前月と同じ）・注記 */}
                    {mig0183On() && (() => {
                      const p4 = pay as { withholdingKind?: WithholdingKind; withholdingAuto?: number; withholdingOverride?: number; withholding?: number; employeeDeductions?: { label: string; amount: number; kind: string }[] };
                      if (!p4.withholdingKind) return null;
                      return <Withholding432Panel key={`${r.castId}-${period}`} period={period} subjectKind="cast" subjectId={r.castId} kind={p4.withholdingKind}
                        auto={p4.withholdingAuto ?? p4.withholding ?? 0} override={typeof p4.withholdingOverride === "number" ? p4.withholdingOverride : null}
                        deductions={(p4.employeeDeductions ?? []).map((e) => ({ kind: e.kind as EmployeeDeductionKind, name: e.kind === "other" ? e.label : null, amount: e.amount }))}
                        editable={adjEditable} onSaved={async (m) => { setOvMsg(m); await preview(); }} />;
                    })()}
                    {/* ★裁定300-2（2026-09-25）: 前借り／送り実費の入口（このキャスト・この期に固定・確定後は読取のみ）＝共通部品・既存 RPC。発行後はプレビュー再計算（advanceDeduct／okuriDeduct に反映）。残高は 0156 */}
                    <p style={{ fontSize: 11.5, fontWeight: 800, color: "var(--champ)", margin: "10px 0 2px" }}>前借り（貸付）／送り実費{adjEditable ? "" : "（確定済み・読取のみ）"}</p>
                    <AdvanceOkuriForm storeId={storeId} casts={[]} castId={r.castId} castName={r.castName}
                      dateDefault={issueDateDefaultOf(bizToday(cutoffHm), `${period}-01`, periodEndOf(period))}
                      readOnly={!adjEditable} onIssued={() => { void preview(); }} />
                    {/* ★便 X-6: 右寄せ（パネル内の他ボタンと揃える）・≤900px は全幅（.nox-actions.end） */}
                    <div className="nox-actions" style={{ marginTop: 10 }}>{/* ★X-13-25（便 X-13d-2a）: 中央寄せ＝共通 .nox-actions（他画面の閉じる行と同じ） */}
                      <button onClick={() => setSlipPreview((v) => !v)} style={{ ...t.btnGhost, ...t.btnSm }}>
                        {slipPreview ? "明細プレビューを閉じる" : "明細プレビュー"}
                      </button>
                    </div>
                    {slipPreview && (() => { const previewSlip = {
                            period,
                            net: r.net,
                            // preview 行から breakdown_json を合成（pay/extras は素通し・ar/adv/okuri は今期天引き額のみ・
                            //   ★264-10: 調整行は finalize と同じ凍結形＝show_detail=true の行のみ理由付き・false は合算額）
                            breakdown_json: {
                              pay, extras: r.breakdown?.extras ?? [],
                              ar: r.arDeductTotal ? [{ action: "deducted", amount: r.arDeductTotal }] : [],
                              adv: r.advDeductTotal ? [{ action: "deducted", amount: r.advDeductTotal }] : [],
                              okuri: r.okuriDeductTotal ? [{ action: "deducted", amount: r.okuriDeductTotal }] : [],
                              ...frozenAdjustmentKeys(r.adjustmentsShown ?? [], r.adjustmentsHiddenTotal ?? 0),
                            },
                          } as PayslipRow;
                      return (
                      <div style={{ marginTop: 10 }}>
                        {/* ★M-132（2026-11-10）: プレビュー上部に「PDF で保存」＝ブラウザ印刷（この 1 人の明細だけ・ファイル名＝キャスト名_YYYY-MM_明細）・スマホのシートも同じ部品 */}
                        <div className="nox-actions" style={{ marginBottom: 8 }} data-slip-pdf-row="1">
                          <button type="button" style={{ ...t.btnGold, ...t.btnSm }} data-slip-pdf={r.castId} onClick={() => setSlipPrint({ castName: r.castName, slip: previewSlip, provisional: slipProvisional })}>PDF で保存</button>
                        </div>
                        <PayslipSlip systems={storeSettings} /* ★便 GV-C C-10 */
                          castName={r.castName}
                          slip={previewSlip}
                          store={slipStore} issuedOn={new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)} /* ★M-132 追補 6（2026-11-10 Agoora 確定）: 画面の明細も店舗名・名前 様・対象期間・発行日・会社名と住所 */
                          provisional={slipProvisional} /* ★257: 確定前は「見込み」の印・発行日なし（紙と同じ形を画面にも） */
                        />
                      </div>
                      ); })()}
                  </>
                );
              })()}
            </section>
          </aside>); return narrow ? (detailCast ? <BottomSheet onClose={() => setDetailCast(null)} title={rows.find((x) => x.castId === detailCast)?.castName ?? "内訳"} testId="paydetail">{asideNode}</BottomSheet> : null) : asideNode; })()}
          </div>
        </>
      )}

      {/* ★裁定265: 調整行の削除理由モーダル（既存 Modal＝.nox-formmodal-*・空／空白のみは送信 disabled・脚は中央＝244・Danger は左） */}
      {delTarget && (
        <Modal onClose={() => { if (!adjBusy) { setDelTarget(null); setDelReason(""); } }} maxWidth={430}>
          <div className="nox-formmodal-head">
            <strong>調整控除を削除</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" disabled={adjBusy} onClick={() => { setDelTarget(null); setDelReason(""); }}>×</button>
          </div>
          <p style={{ fontSize: 12.5, margin: "0 0 10px" }}>{delTarget.label}</p>
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 6px" }}>削除の理由（必須・200 字まで・監査に残ります）</p>
          <input value={delReason} onChange={(e) => setDelReason(e.target.value)} maxLength={200} placeholder="例: 入力誤り" autoFocus
            style={{ ...t.input, width: "100%" }} />
          <div className="nox-formmodal-foot">
            <button type="button" onClick={() => void deleteAdjustment(delTarget.id, delReason)} disabled={adjBusy || delReason.trim().length === 0}
              style={{ ...t.btnGhost, border: "1px solid var(--bad)", color: "var(--bad)", opacity: adjBusy || delReason.trim().length === 0 ? 0.5 : 1 }}>
              {adjBusy ? "削除中…" : "削除する"}
            </button>
            <button type="button" onClick={() => { setDelTarget(null); setDelReason(""); }} disabled={adjBusy} style={t.btnGhost}>キャンセル</button>
          </div>
        </Modal>
      )}

      {/* D1 確定を解除（★門 16（463）: オーナーと自店の店長（decideReopenAccess）・finalized のみ・支払記録ありは無効化＋理由表示）。draft へ戻し天引きを取り消す。 */}
      {(canReopen ?? isOwner) && runInfo?.status === "finalized" && (
        <section className="nox-cardtop" style={{ ...t.card, borderColor: "var(--bad)" }}>
          {/* E5b: t.cardTitle の再発明（13.5/800）を本定数へ。margin と危険色 bad はローカル上書き＝算出値は不変 */}
          <h3 style={{ ...t.cardTitle, margin: "0 0 4px", color: "var(--bad)" }}>確定を解除</h3>
          {reopenFlow === false && (/* ★0321 (イ)（相談役 12/15・紙 12-2 節）: 旗が OFF＝押せるボタンと理由の欄を出さない・状態の字と入口（オーナー）／「オーナーが ON にすると使えます」（店長）・薄い説明は出さない */
            <div data-reopen-flow-off="1">
              <p style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: "0 0 6px", display: "flex", alignItems: "center", gap: 6 }}>締め解除フローが OFF です<HelpQ spot="payroll.reopen_flow" onlyIfReady /></p>
              {isOwner
                ? <Link href="/master/store-profile?tab=shift#feature-flags" data-reopen-flow-link="1" style={{ fontSize: 13, fontWeight: 700, color: "var(--blue)" }}>店舗設定 › シフトと打刻 › 機能の公開</Link>
                : <p style={{ fontSize: 13, fontWeight: 700, color: "var(--ink)", margin: 0 }} data-reopen-flow-manager="1">オーナーが ON にすると使えます</p>}
            </div>
          )}
          {reopenFlow === true && (<>
          <p style={{ fontSize: 12, color: "var(--ink)", margin: "0 0 10px" }} data-reopen-desc="1">{/* ★便 4（相談役 12/16 の 2）: 濃い字・「draft」をやめた・戻せない事の 1 行は濃く太く・「支払記録がある期間は解除できません」は説明から消した（押せない時の断りの字＝下の data-reopen-paid と route の 409 の字に在る） */}
            確定（{period}）を解除して、確定の前に戻します。売掛・前借り・送りの天引きは取り消されます。
            <b style={{ fontWeight: 700, color: "var(--ink)" }} data-reopen-warn="1">確定明細は削除されます。</b>
          </p>
          {/* ★C③-14（mig0138）: 理由必須＝route と RPC で二重に判定。監査 payroll_reopen の reason へ */}
          <input value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="解除の理由（必須・200 字まで）" maxLength={200}
            style={{ ...t.input, width: "100%", maxWidth: 420, marginBottom: 8 }} />
          <button
            onClick={() => void reopen()}
            disabled={busy || payCount === null || payCount > 0 || reopenReason.trim().length === 0}
            style={payCount === 0 ? { ...t.btnGhost, border: "1px solid var(--bad)", color: "var(--bad)" } : { ...t.btnGhost, opacity: 0.5 }} /* ★#80: border 短縮形で上書き（borderColor と混ぜない） */
            title={payCount && payCount > 0 ? "支払記録があるため解除できません" : ""}
          >
            確定を解除
          </button>
          {payCount !== null && payCount > 0 && (
            <span style={{ marginLeft: 10, fontSize: 12, color: "var(--bad)" }} data-reopen-paid="1">支払記録が {payCount} 件あるため解除できません（先に支払記録をご確認ください）</span>
          )}
          </>)}
          {reopenMsg && <Toast msg={reopenMsg} style={{ marginTop: 8 }} />}
        </section>
      )}

      {/* U-1（裁定99-①⑦⑧）: 下段2枚＝「支払・明細」「税務・出力」。各区画の中身・呼び出し経路・権限・
          無効化条件は現行のまま＝配置とグループ見出しのみの移設。LINE 明細公開は出さない（T3 後送り維持）。 */}
      {/* ── 下段1: 支払・明細（4段目ステップの実体＝支払記録。明細プレビューは右パネル/下の印刷＝PayslipSlip） ── */}
      <h2 style={{ ...t.cardTitle, fontSize: 15, margin: "18px 0 6px" }}>支払・明細</h2>
      {storeId && <PaymentPanel storeId={storeId} period={period} />}

      {/* ★0156（裁定309-7・便 V-6）: 貸付残高一覧＝advances_open_balance（cast 別 open 合計・件数・最古日）。年越しの過払債権は同一行で回収継続（別勘定なし）・貸倒は adv_cancel（理由必須・手動） */}
      {storeId && (
        <section className="nox-cardtop" style={t.card}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 4px" }}>貸付残高一覧（前借り（貸付）の未回収）</h3>
          <p style={{ fontSize: 12, color: "var(--sub)", margin: "0 0 8px", lineHeight: 1.7 }}>
            未回収の前借り（額−天引き済み）の合計。{/* ★束 H-2（12/01・写しの気づき）: DB の状態の値「open」を文に出さない */}年を越しても同じ行で天引きを続けます。現金で返してもらったときは下の「現金で返してもらう」で記録します。{/* ★裁定512-18b（#137）: 当日一覧の取消（理由必須）は 1 円でも天引きした行を断る＝年を越した貸付の道にならない */}{/* ★税の束（#137・決め 3）: 「貸倒にする画面はありません」は下の赤の 1 行に移した */}
          </p>
          <p style={{ fontSize: 12, color: "var(--bad)", margin: "0 0 8px", lineHeight: 1.7 }} data-loan-writeoff-tax-note="balance">{LOAN_WRITEOFF_TAX_NOTE}</p>{/* ★税の束（#137・税理士の答え 12/2・決め 3）: 貸付残高一覧の説明の下＝文だけ */}
          {openBal === null ? (
            <Loading />
          ) : openBal.length === 0 ? (
            <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>未回収の前借り（貸付）はありません。</p>
          ) : (
            <div style={{ display: "grid", gap: 4 }}>
              {openBal.map((b) => (
                <div key={b.cast_id} style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", fontSize: 13, borderBottom: "1px solid var(--line)", padding: "4px 0" }}>
                  <span style={{ fontWeight: 700 }}>{b.cast_name}</span>
                  {mig0198On() && !loanAgreedOf(loanAgreed, b.cast_id) && <span className="nox-stpill" data-loan-agreed="0" title="待遇プランに「前借り（貸付）の取扱いに同意」がありません">{LOAN_NOT_AGREED}</span>}{/* ★M-123 */}
                  <span className="num" style={{ color: "var(--bad)" }}>¥{b.open_total.toLocaleString()}</span>
                  <span style={{ fontSize: 11.5, color: "var(--sub)" }}><span className="num">{b.n}</span> 件・最古 <span className="num">{b.oldest_on}</span></span>
                </div>
              ))}
              <p style={{ fontSize: 11, color: "var(--sub)", margin: "4px 0 0" }}>合計 <span className="num">¥{openBal.reduce((s, b) => s + b.open_total, 0).toLocaleString()}</span></p>
            </div>
          )}
          {mig0198On() && <LoanRepayList storeId={storeId} today={bizToday(cutoffHm)} onDone={() => void loadRun()} />}{/* ★裁定512-18b（#137）: 未回収の貸付（件数の制限なし）＝現金で返してもらう */}
          {mig0198On() && loanLedger !== null && (/* ★M-123（裁定464 付帯①）: 貸付台帳（直近 30 件）＝日付・キャスト（同意未）・額・返済・残・状態（返済済／未回収／取消）・本人確認（PIN／立会い） */
            <div style={{ marginTop: 10 }} data-loan-ledger={String(loanLedger.length)}>
              <h4 style={{ fontSize: 12.5, fontWeight: 800, color: "var(--champ)", margin: "0 0 4px" }}>{LOAN_LEDGER_HEAD}</h4>
              {loanLedger.length === 0 ? <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>貸付の記録はありません。</p> : (
                <div style={{ display: "grid", gap: 2 }}>
                  {loanLedger.map((l) => (
                    <div key={l.id} data-loan-row={l.id} data-loan-status={l.status} style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 12, borderBottom: "1px solid var(--line)", padding: "3px 0" }}>
                      <span className="num" style={{ color: "var(--sub)" }}>{l.biz_date}</span>
                      <span style={{ fontWeight: 700 }}>{l.cast_name}</span>
                      {!loanAgreedOf(loanAgreed, l.cast_id) && <span className="nox-stpill" data-loan-agreed="0">{LOAN_NOT_AGREED}</span>}
                      <span className="num">¥{l.amount.toLocaleString()}</span>
                      <span style={{ color: "var(--sub)" }}>返済 <span className="num">¥{l.repaid.toLocaleString()}</span>・残 <span className="num">¥{l.remaining.toLocaleString()}</span></span>
                      <span className={l.status === "deducted" ? "nox-stpill ok" : "nox-stpill"}>{loanStatusLabelOf(l.status)}</span>
                      {l.bulk && <span className="nox-stpill" data-loan-bulk="1">{LOAN_BULK_LABEL}</span>}{/* ★裁定511-18a（#136） */}
                      <span style={{ fontSize: 11, color: "var(--sub)" }}>本人確認 {loanAckLabelOf(l.ack_method, l.bulk)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          <a href="/master/cast-comp/deduction" className="nox-link nox-wraplink" style={{ display: "inline-block", marginTop: 8, fontSize: 12 }}>控除・送り（前借りの発行・取消）へ ›</a>{/* ★便 PR-1 R-5 ③: 折り返して切れない */}
        </section>
      )}

      {/* ── 下段2: 税務・出力（CSV／一括PDF／インボイス集計／納付管理＝裁定99-⑧） ── */}
      <h2 style={{ ...t.cardTitle, fontSize: 15, margin: "18px 0 6px" }}>税務・出力</h2>
      {/* D3 給与明細CSV（確定済み run のみ活性・全cast の支給/控除/差引・振込フォーマットではない＝口座なし）。
          支払調書CSV（invoice-panel＝源泉/インボイス・委託のみ・暦年）とは別物。 */}
      {storeId && (
        <section className="nox-cardtop nox-taxcard" style={{ ...t.card, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }} data-taxcard="csv">{/* ★便 PR-1 R-5: 390px＝主ボタン中央・幅 100% */}
          <div style={{ flex: 1, minWidth: 220 }}>
            <h3 style={{ ...t.cardTitle, margin: "0 0 4px" }}>給与明細CSV</h3>
            <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>
              確定済み（{period}）の全キャストの支給・控除・差引を CSV 出力します（BOM UTF-8）。
              口座・マイナンバーは含みません。支払調書CSVとは別物です。
            </p>
          </div>
          <button
            onClick={() => void exportPayrollCsv()}
            disabled={busy || !runInfo || (runInfo.status !== "finalized" && runInfo.status !== "paid")}
            style={runInfo && (runInfo.status === "finalized" || runInfo.status === "paid") ? { ...t.btnGhost } : { ...t.btnGhost, opacity: 0.5 }} /* ★裁定242-(3): CSV 出力＝補助（青枠）・青塗りをやめる（一覧の CSV と同形） */
            title={runInfo ? "" : "この期間はまだ確定されていません"}
          >
            給与明細CSVを出力
          </button>
        </section>
      )}
      {csvMsg && <Toast msg={csvMsg} />}

      {/* D2 報酬明細（印刷/PDF）: 確定済み run の per-cast スリップを A4・1人1枚で印刷。
          読込後のみ nox-print（印刷対象）＝未読込時は nox-noprint で印刷経路から外す。数値は D3 CSV と同一 breakdown_json 源。 */}
      {storeId && (
        <section
          className={printRows && printRows.length > 0 && !slipPrint ? "nox-cardtop nox-print" : "nox-cardtop nox-noprint"} /* ★M-132: 1 人分を印刷する間は全員分を印刷経路から外す */
          style={{ ...t.card }}
        >
          <div className="nox-noprint nox-taxcard" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }} data-taxcard="print">{/* ★便 PR-1 R-5 */}
            <div style={{ flex: 1, minWidth: 220 }}>
              <h3 style={{ ...t.cardTitle, margin: "0 0 4px" }}>報酬明細（印刷 / PDF）</h3>
              <p style={{ fontSize: 12, color: "var(--sub)", margin: 0 }}>
                確定済み（{period}）の全キャストの明細を1人1枚の A4 で印刷します（白地・依存なし）。
                「PDFで保存」も可。給与明細CSV（合算）と同じ確定値です。
              </p>
            </div>
            <button
              onClick={() => void loadPayslipsForPrint()}
              disabled={busy || !runInfo || (runInfo.status !== "finalized" && runInfo.status !== "paid")}
              style={runInfo && (runInfo.status === "finalized" || runInfo.status === "paid") ? { ...t.btnGhost } : { ...t.btnGhost, opacity: 0.5 }}
              title={runInfo ? "" : "この期間はまだ確定されていません"}
            >
              報酬明細を読み込む
            </button>
            {printRows && printRows.length > 0 && (
              <button onClick={() => window.print()} style={{ ...t.btnGold }}>印刷 / PDFで保存</button>
            )}
          </div>
          {printMsg && (
            <Toast msg={printMsg} className="nox-noprint" style={{ margin: "8px 0 0" }} />
          )}
          {printRows && printRows.length > 0 && (
            <div style={{ marginTop: 12 }}>
              {printRows.map((r, i) => (
                <div key={i} className="nox-print-page">
                  <PayslipSlip slip={r.slip} castName={r.castName} systems={storeSettings} store={slipStore} issuedOn={new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)} />{/* ★M-132 追補: 全員分の印刷も同じ見出し */}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* F2d インボイス・支払調書（税区分管理＋支払調書CSV・源泉計算には非接触） */}
      {storeId && <InvoicePanel storeId={storeId} period={period} isOwner={isOwner} />}

      {/* 裁定28 納付管理（owner のみ・org 合算＝store/period に依存しない）。
          注意行の判定は既存の runInfo から導出＝新規取得を増やさない。 */}
      {isOwner && <PaymentTaxPanel hasUnpaidFinalized={runInfo?.status === "finalized"} />}
    </div>
  );
}

// 天引きセル（−¥X ＋ 繰越表示）。carried 未指定（送り実費＝繰越なし）は繰越を出さない。
// 段Y2: 第3引数 cls は SP 列畳み（.fold）のためだけ＝セルの中身・数値・色は一切変えていない。
// ★X-13-26（便 X-13d-2a）: 前借り列＝2 行（上段「天引き N」＝今期の天引き額・下段「残 N」＝翌期へ繰り越す残高・0 は「—」）。値は collect/core の advDeductTotal／advCarriedTotal（規則 A＝発行日の期で天引き）。
function advCell(deduct?: number, carried?: number, cls?: string) {
  return (
    <td className={cls} style={{ ...t.td, ...t.num, textAlign: "right", lineHeight: 1.3 }}>
      <div style={{ color: deduct ? "var(--bad)" : "var(--sub)", whiteSpace: "nowrap" }}><span style={{ fontSize: 10.5, color: "var(--sub)" }}>天引き </span>{deduct ? `−${deduct.toLocaleString()}` : "—"}</div>
      <div style={{ color: carried ? "var(--champ)" : "var(--sub)", whiteSpace: "nowrap" }}><span style={{ fontSize: 10.5, color: "var(--sub)" }}>残 </span>{carried ? carried.toLocaleString() : "—"}</div>
    </td>
  );
}
function dedCell(deduct?: number, carried?: number, cls?: string) {
  return (
    <td className={cls} style={{ ...t.td, ...t.num, textAlign: "right", color: deduct ? "var(--bad)" : "var(--sub)" }}>
      {deduct ? `−${deduct.toLocaleString()}` : "-"}
      {carried ? <span style={{ color: "var(--champ)", fontSize: 11 }}>（繰越 {carried.toLocaleString()}）</span> : null}
    </td>
  );
}

// ★裁定340（便 X-13d-2a）: 支払ダイアログ（1 人）＝支払日（既定 今日）・方法（現金／振込／その他）・金額（既定 残額・部分支払可）・メモ。検証は payDialogErrorOf（RPC と同じ輪郭）。
function PayDialog({ line, onClose, onSubmit }: { line: PayLine; onClose: () => void; onSubmit: (d: PayDialogDraft) => Promise<{ ok: boolean; error?: string }> }) {
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const [d, setD] = useState<PayDialogDraft>(() => payDialogDefaultsOf(line, today));
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rem = remainingOf(line);
  return (
    <Modal onClose={() => { if (!busy) onClose(); }} maxWidth={430}>
      <div className="nox-formmodal-head"><h2 style={{ margin: 0, fontSize: 15 }}>支払を記録 — {line.castName}</h2><button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={onClose} disabled={busy}>×</button></div>
      <p style={{ fontSize: 12, color: "var(--sub)", margin: "6px 0 10px" }}>差引支給 <span className="num">{line.net.toLocaleString()} 円</span>・支払済 <span className="num">{line.paid.toLocaleString()} 円</span>・残額 <b className="num" style={{ color: "var(--v2-text)" }}>{rem.toLocaleString()} 円</b></p>
      <div style={{ display: "grid", gap: 10 }}>
        <label style={{ fontSize: 12, display: "grid", gap: 4 }}>支払日<input type="date" value={d.paidAt} onChange={(e) => setD({ ...d, paidAt: e.target.value })} style={{ ...t.input, width: 170 }} disabled={busy} /></label>
        <label style={{ fontSize: 12, display: "grid", gap: 4 }}>方法
          <select value={d.method} onChange={(e) => setD({ ...d, method: e.target.value as PaymentMethod })} style={{ ...t.input, width: 170 }} disabled={busy}>
            {PAYMENT_METHODS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select></label>
        <label style={{ fontSize: 12, display: "grid", gap: 4 }}>金額（部分支払も可）<MoneyInput value={d.amount} onChange={(v) => setD({ ...d, amount: Number(v || 0) })} width={170} ariaLabel="支払額" disabled={busy} invalid={d.amount > rem} /></label>
        <label style={{ fontSize: 12, display: "grid", gap: 4 }}>メモ（任意）<input value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} maxLength={200} style={t.input} disabled={busy} /></label>
        {err && <Toast msg={err} />}
        <div className="nox-actions">
          <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={onClose} disabled={busy}>キャンセル</button>
          <button type="button" style={t.btnGold} disabled={busy || !!payDialogErrorOf(d, line)} title={payDialogErrorOf(d, line) ?? ""}
            onClick={async () => { const e = payDialogErrorOf(d, line); if (e) { setErr(e); return; } setBusy(true); setErr(null); const r = await onSubmit(d); setBusy(false); if (!r.ok) setErr(r.error ?? "記録できませんでした"); }}>
            {d.amount >= rem ? "全額を支払済にする" : "この金額を記録"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ★裁定340-③: 未払の全員を一括記録＝方法と日付を 1 回選ぶ→確認（人数・合計）→1 人ずつ順に既存 RPC。失敗した人は赤で残し成功分はそのまま（裁定333 の流儀）。
function BulkPayDialog({ lines, onClose, onRun }: { lines: PayLine[]; onClose: () => void; onRun: (d: PayDialogDraft, items: { castId: string; castName: string; amount: number }[]) => Promise<BulkResult[]> }) {
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
  const plan = bulkPlanOf(lines);
  const [d, setD] = useState<PayDialogDraft>({ amount: 0, paidAt: today, method: "cash", note: "" });
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const sum = results ? bulkSummaryOf(results) : null;
  return (
    <Modal onClose={() => { if (!busy) onClose(); }} maxWidth={480} scroll>
      <div className="nox-formmodal-head"><h2 style={{ margin: 0, fontSize: 15 }}>未払の全員を一括記録</h2><button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={onClose} disabled={busy}>×</button></div>
      <p style={{ fontSize: 12, color: "var(--sub)", margin: "6px 0 10px" }}>対象 <b className="num">{plan.items.length}</b> 人・合計 <b className="num" style={{ color: "var(--v2-text)" }}>{plan.total.toLocaleString()} 円</b>（各人の残額を全額）</p>
      {step === "form" && (
        <div style={{ display: "grid", gap: 10 }}>
          <label style={{ fontSize: 12, display: "grid", gap: 4 }}>支払日<input type="date" value={d.paidAt} onChange={(e) => setD({ ...d, paidAt: e.target.value })} style={{ ...t.input, width: 170 }} /></label>
          <label style={{ fontSize: 12, display: "grid", gap: 4 }}>方法
            <select value={d.method} onChange={(e) => setD({ ...d, method: e.target.value as PaymentMethod })} style={{ ...t.input, width: 170 }}>
              {PAYMENT_METHODS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
            </select></label>
          <label style={{ fontSize: 12, display: "grid", gap: 4 }}>メモ（任意・全員に同じ）<input value={d.note} onChange={(e) => setD({ ...d, note: e.target.value })} maxLength={200} style={t.input} /></label>
          <div className="nox-actions">
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={onClose}>キャンセル</button>
            <button type="button" style={t.btnGold} disabled={plan.items.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(d.paidAt)} onClick={() => setStep("confirm")}>確認へ</button>
          </div>
        </div>
      )}
      {step === "confirm" && (
        <div style={{ display: "grid", gap: 10 }}>
          <p style={{ fontSize: 12, margin: 0 }}>{d.paidAt}・{paymentMethodLabelOf(d.method)} で、次の {plan.items.length} 人の残額を全額「支払済」にします。1 人ずつ順に記録し、失敗した人は赤で残します。</p>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, maxHeight: 220, overflow: "auto" }}>
            {plan.items.map((it) => <li key={it.castId}>{it.castName} <span className="num">{it.amount.toLocaleString()} 円</span></li>)}
          </ul>
          <div className="nox-actions">
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setStep("form")} disabled={busy}>戻る</button>
            <button type="button" style={t.btnGold} disabled={busy} onClick={async () => { setBusy(true); const out = await onRun(d, plan.items); setResults(out); setBusy(false); setStep("done"); }}>{busy ? "記録中…" : `${plan.items.length} 人を記録する`}</button>
          </div>
        </div>
      )}
      {step === "done" && results && sum && (
        <div style={{ display: "grid", gap: 10 }}>
          <Toast msg={sum.text} kind={sum.ngN ? "error" : "success"} />
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12.5, maxHeight: 220, overflow: "auto" }}>
            {results.map((r) => <li key={r.castId} style={{ color: r.ok ? undefined : "var(--bad)" }}>{r.castName} <span className="num">{r.amount.toLocaleString()} 円</span>{r.ok ? " ✓" : ` ✗ ${r.error ?? ""}`}</li>)}
          </ul>
          <div className="nox-actions"><button type="button" style={t.btnGold} onClick={onClose}>閉じる</button></div>
        </div>
      )}
    </Modal>
  );
}
