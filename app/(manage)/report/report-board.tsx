"use client";
import { mig0203On, mig0210On } from "@/lib/nox/rules-0175/flag"; // ★0203・★0210 版 3（【G4】④）: 注記に初回料金の 1 文
import { FIRST_VISIT_ALL_IN_NOTE } from "@/lib/nox/register/first-visit";

import { jstToday, jstThisMonth } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import SegSelect from "@/components/ui/seg-select"; // ★M-82（裁定452・教訓133）: 固定の選択肢はボタン群
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import { useCallback, useEffect, useRef, useState } from "react";
import { upperKindOf } from "@/lib/nox/register/p173"; // ★便 P173（裁定391／393）: 2 分類・手数料
import MoneyInput from "@/components/ui/money-input"; // ★便 X-11-6: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import PageHead from "@/components/ui/page-head";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf, bizDateRange } from "@/lib/nox/biz-date";
import { cashPayoutRowsOf, cashPayoutTotalOf, cashPayoutWithOtherOf, otherPayoutMemoMissing, noteWithOtherPayoutOf, otherPayoutFromNoteOf, manualPayoutDiffLineOf, type CashPayoutParts } from "@/lib/nox/report/cash-payout";
import CashPayoutIssue, { type PayoutIssueKind } from "@/components/nox/cash-payout-issue";
import { OKURI_ROW_LABEL, okuriAsks, okuriCashOf, okuriExpenseOf, okuriModeOf, type OkuriMode } from "@/lib/nox/shift/okuri-mode"; // ★裁定414（S-4）: 送りの 4 方式＝現金支払／諸経費の読み分け // ★便 X13-G W-24 ②: 内訳の ＋発行 // ★裁定311-②／④（便 Y-4）: 現金支払のプレフィル集計と内訳
import { isCashPayMethod, paySplitOf } from "@/lib/nox/payroll/pay-split"; // ★裁定560（月 2 回払い）: 日報の現金支払＝払い方が現金の行だけ（月 2 回の店だけ読む）
import { mig0191On, rules0175On } from "@/lib/nox/rules-0175/flag"; // ★便 P175-prep P-2
import { arCollectErrJa, arDeductLabelOf, arUnmarkErrJa, arUnmarkDoneOf } from "@/lib/nox/report/ar-collect"; // ★売掛の束（237・238・Q4）
import { mig0298On } from "@/lib/nox/rules-0175/flag"; // ★売掛の束（0298）
import { CAST_LIABILITY_CONSENT_NOTE } from "@/lib/nox/store/receivable-switch"; // ★売掛の束（Q8＝A）: 同意の書面の注記
import { AR_COLLECT_ONLY_NOTE, arTabShownOf, canMarkDeductOf, castCloseOf } from "@/lib/nox/report/gates"; // ★0201h（裁定485）: 給与天引きは cast_liability_allowed の店だけ・★0201e（裁定481）: キャストの締め
import { mig0201eOn, mig0201nOn, mig0201uOn, mig0201vOn } from "@/lib/nox/rules-0175/flag"; // ★0201n（相談役 C）
import { staffDirectDiscountOf } from "@/lib/nox/rules-0175/staff-discount"; // ★追補 2（裁定421 候補）
import { castPaymentsOf } from "@/lib/nox/rules-0175/cast-register"; // ★追補 2（裁定420）
import { roundYen } from "@/lib/nox/money";
import { checkMembersOf, reportNewRepeatOf } from "@/lib/nox/report/new-repeat"; // ★門 18a（13-2 の 3・487）: 新規・リピートを人で数える
import * as t from "@/lib/nox/ui/theme";
import Toast, { Message } from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import { closeBlockedLineOf, closeGuardForceConfirmOf, closeGuardReasonsOf, closeGuardTitleOf, okuriCanRecordOf, okuriNoRecordLineOf, okuriWindowModeOf, OKURI_NO_READ_LINE } from "@/lib/nox/report/close-guard"; // ★2026-11-18 夜 2（相談役 ①）: 締められない理由の窓
import MonthReport from "./month-report";

import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
import { monthAfterOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import HelpQ from "@/components/nox/help/help-q"; // ★便 4（相談役 12/16 D）
type Preview = {
  open: number; slips: number; guests: number; dohan: number;
  cash: number; card: number; cardTax: number; uri: number; other: number; drink: number;
  payFee: number; upper: number; products: number; // ★便 P173（裁定393／391）: 手数料（お客様負担）・セット・延長・指名／商品（daily_report_aggregate の pay_fee_total／set_ext_nom／products と同じ分類）
  // E8-2 #1/#2/#6: 追加集計（すべて既存テーブルの client 集計＝権威は締め時のサーバ再集計）
  kindSums: { time: number; drink: number; champ: number; bottle: number; other: number }; // #1 カテゴリ5分類
  discount: number;        // #2 値引き（kind='discount' の合計・正値）
  staffDirect?: number;    // ★追補 2（裁定421 候補）: 割引（スタッフ即時）＝approvals.staff_direct の合計（フラグ true のときだけ）
  castPaid?: number;       // ★追補 2（裁定420）: キャスト入金＝payments.by_membership が cast の合計（締めで店長が確認する印）
  hon: number;             // #2 本指名（nom_type='hon' の組数）
  newCust: number | null;  // ★便 8: null＝関数に断られた（「—」） #2 新規（前の closed の伝票に居ないお客様の人数）★門 18a: 組→人・伝票のお客様の全員
  repeatCust: number | null; // ★便 8: null＝関数に断られた（「—」） #2 リピート（前の closed の伝票に居たお客様の人数）★門 18a: 組→人
  noCustGroups: number;    // ★門 18a（13-3）: お客様を登録していない組（人に入れない）
  avgStayMin: number | null; // #2 平均滞在（closed の closed_at−started_at 平均・分）
  bottlesOpened: number;   // #2 ボトル開栓（bottle_keeps.opened_at が営業日範囲）★裁定543-5 の 3: 本数だけを返す関数 daily_report_bottles_opened で読む
  workedCasts: number;     // #2 出勤キャスト（attendance PRESENT）
  closedTotal: number;     // #6 決済一致の右辺（Σ closed checks.total）
  arCollectedToday: number; // #4 回収現金（当日 ar_collections・締め前のライブ値・★D45: method='cash' のみ＝理論在高加算対象）
  arCollectedCardToday: number;  // ★D45（mig0143）: カード回収（当日 ar_collections method='card'・在高外）
  arCollectedOtherToday: number; // ★D45（mig0143）: その他回収（当日 ar_collections method='other'・在高外）
  refCashToday: number; // ★0235（#29）: 紹介料の当日現金払いの合計（渡した額＝amount−withholding）＝daily_report_referral_cash（0235 で新設・合計だけ・締めの許可のあるスタッフ・キャストも読める）＝締め／再締めの関数と同じ定義
};
type Report = {
  id: string; biz_date: string; cash: number; card_gross: number; card_tax: number; uri: number; other: number;
  drink_sales: number; dohan_checks: number; slips: number; guests: number; open_checks_count: number;
  ar_collected: number; // B6（mig0055）: 回収現金（別掲・理論在高加算対象）
  ar_collected_card: number;  // ★D45（mig0143）: カード回収（凍結・在高外）
  ar_collected_other: number; // ★D45（mig0143）: その他回収（凍結・在高外）
  expense: number; cash_payout: number; cash_float: number; counted_cash: number | null; diff: number | null;
  referral_cash_payout: number; // ★0152（裁定298-10）: 当日現金払いの紹介料（渡した額＝額面−源泉・締めで集計・diff 式に減算）
  set_ext_nom?: number | null; products?: number | null; pay_fee_total?: number | null; // ★0173（裁定391／393）: 締めの凍結値（旧行は null）
  reclosed_count: number;
  closed_by: string | null; // E8-2 #8: 締め担当（users.name へ表示専用 join）
  // ★C層③（mig0138・設計書 v1 §2）: 解除／再締め／差異承認の列（select * で取得済み＝新規読取 0）。
  //   reopened_by／reclosed_by／diff_approved_by は memberships.id（auth_membership_id）＝users.id ではない。
  store_id: string;
  note: string | null; // ★#70: 解除中の日報を選んだとき締め欄へ写す（select * で取得済み）
  reopened_at: string | null; reopened_by: string | null; reopen_reason: string | null;
  reclosed_at: string | null; reclosed_by: string | null;
  diff_reason: string | null; diff_approved_by: string | null; diff_approved_at: string | null;
};
// B6 未回収売掛（open receivables・embedded で伝票日/席・客・cast を同伴）
type Recv = {
  id: string; amount: number; deducted_amount: number; cast_id: string | null; customer_id: string | null; deduct_from_cast: boolean;
  collected_amount: number; due: string | null; // E8-2（mig0092/0093）: 部分回収済み額・支払期日
  deduct_period?: string | null; // ★売掛の束（238・0298 の後）: 引く月＝「◯月の給与で天引き予定」
  created_at: string; // ★B2-b（裁定204・D40）: 「今月発生」フィルタ用（既存 select に列追加のみ）
  checks: { started_at: string; seats: { name: string } | null } | null;
  customers: { name: string } | null;
  casts: { name: string } | null;
};
// E8-2: 残額＝amount − deducted − collected（mig0092 の三者不変量・表示も同式）
const remainOf = (r: Recv) => r.amount - r.deducted_amount - r.collected_amount;
// ★B2-b（裁定207・D47）: 回収履歴行＝ar_collections（読取のみ・列＝入金日／方法／金額／顧客／担当／登録者）
type ArCol = {
  id: string; receivable_id: string; biz_date: string; method: string; amount: number; created_at: string;
  customers: { name: string } | null; casts: { name: string } | null; creator: { name: string } | null;
};
// ★B2-b（D42/D47）: 回収方法の表示語（DB 値は cash/card/other のまま）
const METHOD_LABEL: Record<string, string> = { cash: "現金", card: "カード", other: "その他" };

const yen = (n: number) => "¥" + n.toLocaleString();
// 段0R 第3陣: 器は共通クラス nox-panel・見出しは nox-panel > h3（白）へ統一＝card/secTitle は撤去。
const input: React.CSSProperties = { ...t.input, width: "auto" };
const btnDark: React.CSSProperties = t.btnGold;
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };

// 段L2: 当日ヘッダの曜日表示（表示専用・保存や計算には触れない）
const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const dowOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
// ★297（2026-11-29）: 前の営業日（暦の 1 日前）＝当日サマリの前日比と同じ式。日報を店と日付で読むときに使う
const prevYmdOf = (ymd: string) => { const d = new Date(ymd + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

// ★B2-a（裁定205・D6）: 営業時間の表示用（store_business_hours の close_hm は 24h 超表記＝30:00＝翌06:00・
//   business-hours-panel と同じ規則で 26:00 の形へ（★言葉の便）。open 以下の close も翌日扱い＝表示のみ・保存値は不変）。
const hm2min = (hm: string) => { const [h, m] = hm.split(":").map(Number); return h * 60 + (m || 0); };
const fmtCloseHm = (open: string, close: string) => {
  const mi = hm2min(close);
  const next = mi >= 1440 || mi <= hm2min(open);
  const m2 = next && mi < 1440 ? mi + 1440 : mi; // ★言葉の便: 26:00 の形
  return String(Math.floor(m2 / 60)).padStart(2, "0") + ":" + String(m2 % 60).padStart(2, "0");
};
type BizHour = { dow: number; is_closed: boolean; open_hm: string | null; close_hm: string | null };
// ★#66（2026-09-09）: 月の上限は「翌月 1 日 lt」で切る（`${ym}-31` の lte は 30 日月／2 月で Postgres 22008＝KPI が 0 に落ちる）。
//   受ける ym（YYYY-MM）の決め方＝集計式は不触・境界だけ差し替え。
const monthAfter = monthAfterOf; // ★便 X13-H H-9: lib/nox/month に寄せた
// ★B2-a（裁定202・D12）: 「取消・巻き戻し」系 action＝audit-board の VIEW_DEFS「取消・巻き戻し」と同じ明示リスト
//   （audit-board.tsx:53-58 と同期して保つ・owner のときだけ count する＝RLS は owner 限定のまま）。
const CANCEL_ACTIONS = [
  "check_void", "check_remove_line", "drink_claim_void", "drink_claim_void_by_line_delete",
  "drink_claim_reject", "adv_cancel", "transport_cancel", "incentive_cancel",
  "daily_report_reclose", "payroll_reopen", "shift_wish_withdraw", "trial_reject",
  "approval_approve", "approval_direct", "receipt_issue_void", "report_reopen", "daily_pay_cancel", // ★315（Agoora 2026-11-29 の決め 5）: 監査の名簿（audit-board.tsx の VIEW_DEFS「取消・巻き戻し」）に足した 5 つと同じ字・同じ並び
];
// ★C層③（設計書 v1 §4・相談役ブロック 2026-09-10）: 解除型 RPC（report_reopen／daily_report_reclose／cash_diff_approve）の
//   raise 文言の写像。RPC が本体＝UI は翻訳のみ（隠さない）。先勝ち＝already_reopened／not_reopened は "reopened" より前に置く。
const REOPEN_ERR_JA: [string, string][] = [
  ["feature_disabled:reopen_flow", "締め解除フローが無効です（店舗設定 › シフトと打刻 の「機能の公開」で ON にしてください）"],
  ["already_reopened", "この日報はすでに解除中です"],
  ["not_reopened", "解除中ではないため再締めできません（先に「解除」してください）"],
  ["not_counted", "実査額が未入力のため差異を承認できません"],
  ["no_diff", "実査差異がないため承認は不要です"],
  ["already_approved", "この差異はすでに承認済みです"],
  ["reason_required", "理由は 1〜200 字で入力してください"],
  ["not closed", "この営業日は締められていません"],
  ["day closed", "この営業日は締め済みです"],
  ["reopened", "解除中は差異を承認できません（再締め後に承認してください）"],
  ["forbidden", "この操作の権限がありません"],
];
const reopenErrJa = (m: string) => REOPEN_ERR_JA.find(([k]) => m.includes(k))?.[1] ?? m;

export default function ReportBoard({
  storeId, cutoff, cardTaxRate, isManagerUp, isOwner, stores,
  isCast = false,
}: { storeId: string; cutoff: string; cardTaxRate: number; isManagerUp: boolean; isOwner: boolean; stores: { id: string; name: string; salesSubtotal?: boolean /* ★287: 売上の基準が小計の店だけ true（月報へそのまま渡す） */ }[]; isCast?: boolean }) {
  const supabase = createClient();
  const [tab, setTab] = useState<"day" | "month" | "ar">("day"); // A4: 日報/月報 タブ＋B6: 売掛タブ（案7-A・owner/manager のみ）
  const [arPolicy, setArPolicy] = useState<string | null>(null); // ★0201h（裁定485）: 売掛の方針の列＝「給与天引き」は cast_liability_allowed の店だけ
  const castLiabilityOk = canMarkDeductOf(arPolicy);
  const [arOff, setArOff] = useState(false); // ★便 D M-98（2026-11-05・Agoora 実機）: stores.receivable_policy='disabled'（売掛を使わない店）＝「売掛」タブと「売掛 本日発生」を出さない
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => { const { data } = await supabase.from("stores").select("settings_json, receivable_policy").eq("id", storeId).maybeSingle(); if (!alive) return; setArOff(((data as { settings_json?: Record<string, unknown> } | null)?.settings_json ?? {}).ar_enabled !== true); setArPolicy((data as { receivable_policy?: string | null } | null)?.receivable_policy ?? null); })(); // ★0201h（裁定485）: 給与天引きの出し分けに方針の列も読む // ★0201b の前提（2026-11-11 相談役 ■4）: 日報の売掛タブは売掛の正本 settings_json.ar_enabled を読む（列 receivable_policy ではない）
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★M-148（2026-11-10）: 締めのエラーは操作した場所（締めるボタン）の近くに出し、タブを移ったら消す。未会計の伝票は件数入り＋レジへのリンク
  const [closeErr, setCloseErr] = useState<{ text: string; openN: number | null } | null>(null);
  useEffect(() => { setCloseErr(null); }, [tab]);
  const [bizDate, setBizDate] = useState(bizDateOf(new Date().toISOString(), cutoff));
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  // ★297（2026-11-29）(b): 選んだ営業日とその前の日の日報＝店と日付で別に読んだ行（営業日 → 行）。下の一覧（新しい 14 行）に無い古い日でも、締め済みかが分かる。
  //   一覧にある日は一覧の行をそのまま使う（今までと同じ行）＝ここを見るのは一覧に無い日だけ。旗 false・店なし＝読まない（空のまま＝今までどおり）
  const [dayRows, setDayRows] = useState<Record<string, Report>>({});
  const bizDateRef = useRef(bizDate); // loadReports が「今選んでいる営業日」を知るための控え（書くのは pickBizDate だけ）
  const pickSeq = useRef(0);          // 続けて日を選んだとき、後の日を勝たせるための番号
  const [msg, setMsg] = useState<string | null>(null);
  const [expense, setExpense] = useState(0);
  const [payout, setPayout] = useState(0);
  const [cashFloat, setCashFloat] = useState(50_000);
  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [force, setForce] = useState(false);
  // ★2026-11-18 夜 2（相談役 ①）: 締められない理由の窓（未会計・実査の未入力）。「未会計があっても強行」のチェックは外し、窓の「未会計のまま締める」（店長・オーナー）へ
  const [closeGuard, setCloseGuard] = useState<{ openN: number; countedMissing: boolean; mode: "close" | "reclose"; reportId?: string } | null>(null);
  const [recvs, setRecvs] = useState<Recv[]>([]);                        // B6 未回収売掛（open）
  // ★決め 5（#38・Agoora 2026-11-28）: 「売掛を使う」が OFF の店でも、未回収の売掛が 1 件でもある間は「売掛」タブを出す（回収だけ）。0 件になったらタブは出ない＝タブに居たら日報へ（★便 D M-98 の続き）
  const arTabOn = arTabShownOf(isManagerUp, arOff, recvs.length);
  useEffect(() => { if (!arTabOn && tab === "ar") setTab("day"); }, [arTabOn, tab]);
  const [consent, setConsent] = useState<Record<string, boolean>>({});   // B6 本人同意チェック（行単位）
  // E8-2 #5: 金種カウンタ（9金種・合計→実査へ反映。DB は counted_cash 1列のまま＝モーダルは入力補助）
  const [denomOpen, setDenomOpen] = useState(false);
  const [denoms, setDenoms] = useState<Record<number, string>>({});
  // E8-2 #8: 締め担当（daily_reports.closed_by → users.name の表示専用 map）
  const [closerNames, setCloserNames] = useState<Record<string, string>>({});
  // ★C層③: reopen_flow（flag_enabled＝店舗行→org 行→false）と staff の can_close／can_reopen（authenticated 可のヘルパー）。
  //   owner／manager は RPC 側（report_can_close／report_can_reopen）が常に可＝UI も isManagerUp で可。
  //   新規読取＝flag 1＋staff のみ 2（＋loadReports の memberships 1）＝manager 2／staff 4。flag off＝解除・差異承認の導線は不在（横断 §4）。
  const [reopenFlag, setReopenFlag] = useState(false);
  const [staffPerm, setStaffPerm] = useState({ close: false, reopen: false, shift: false });
  const [reopenPick, setReopenPick] = useState<Report | null>(null);   // 解除モーダルの対象行
  const [approvePick, setApprovePick] = useState<Report | null>(null); // 差異承認モーダルの対象行
  const [reasonVal, setReasonVal] = useState("");
  const [memberNames, setMemberNames] = useState<Record<string, string>>({}); // memberships.id → users.name（解除者／承認者の表示専用）
  // ★#70（2026-09-10）: 表の「再締め」は締め欄へ誘導するだけ＝値を送る経路は締め欄の 1 本
  const closeRef = useRef<HTMLElement | null>(null);
  const expenseRef = useRef<HTMLInputElement | null>(null);
  // E8-2 #12: due 設定モーダル（receivable_set_due・mig0093）＋期日ソート
  const [duePick, setDuePick] = useState<Recv | null>(null);
  const [dueVal, setDueVal] = useState("");
  const [arSort, setArSort] = useState<"created" | "due">("created");
  // E8-2 #13: 部分回収モーダル（receivable_collect p_amount 結線・空欄=全額）
  const [collectPick, setCollectPick] = useState<Recv | null>(null);
  const [collectAmt, setCollectAmt] = useState("");
  const [collectMethod, setCollectMethod] = useState<"cash" | "card" | "other">("cash"); // ★D45: 回収方法（既定 cash・RPC の p_method へ）
  // E8-2 #12: 今月回収 KPI（ar_collections 当月合算・表示専用）
  const [arMonth, setArMonth] = useState(0);
  // ★B2-a（裁定205・D6）: 店の営業時間（dow 7 行・表示専用・1 クエリ）
  const [bizHours, setBizHours] = useState<BizHour[]>([]);
  // ★B2-a（D8）: 「現在 → 営業日」の時計（1 分更新・純関数 bizDateOf のみ）
  const [nowIso, setNowIso] = useState<string | null>(null); // ★r3 418（12/9）: 初めは空＝サーバの描きとブラウザの描きで同じ（時刻は載った後の useEffect で入れる・React #418 の元）
  // ★B2-a（裁定204・D14 / 裁定203・D15 / 裁定202・D12）: 日報タブの追加 KPI（読取のみ・集計は client の件数＋合計）
  const [arNew, setArNew] = useState<{ n: number; sum: number } | null>(null);
  const [pending, setPending] = useState<{ advN: number; advSum: number; trN: number; trSum: number } | null>(null);
  const [cancelCount, setCancelCount] = useState<number | null>(null);
  // ★B2-b（裁定204・D37）: 今月発生 KPI（receivables.created_at を営業日月で数える・件数＋金額）
  const [arNewMonth, setArNewMonth] = useState<{ n: number; sum: number } | null>(null);
  // ★B2-b（D42）: open 行ごとの前回回収（ar_collections の最新 1 件・表示専用）
  const [lastCol, setLastCol] = useState<Record<string, { biz_date: string; method: string; amount: number }>>({});
  // ★B2-b（裁定207・D47）: 回収履歴（当月・自店・最新 30 件）
  const [colHist, setColHist] = useState<ArCol[]>([]);
  // ★B2-b（D40）: client フィルタ（すべて／期限超過／今月発生／一部回収）
  const [arFilter, setArFilter] = useState<"all" | "overdue" | "month" | "partial">("all");

  // プレビュー＝クライアント TS 集計（biz-date 純関数で範囲決定・権威は close 時のサーバ再集計）
  const loadPreview = useCallback(async (d: string) => {
    const { startIso, endIso } = bizDateRange(d, cutoff);
    const { data: checks } = await supabase
      .from("checks").select("id, status, people, nom_type, total, started_at, closed_at, customer_id")
      .eq("store_id", storeId).gte("started_at", startIso).lt("started_at", endIso);
    const closed = (checks ?? []).filter((c) => c.status === "closed");
    const ids = closed.map((c) => c.id as string);
    let cash = 0, cardSum = 0, uri = 0, other = 0, drink = 0, discount = 0, payFee = 0, upper = 0, products = 0; // ★便 P173
    let staffDirect = 0, castPaid = 0; // ★追補 2
    const kindSums = { time: 0, drink: 0, champ: 0, bottle: 0, other: 0 };
    if (ids.length) {
      const { data: pays } = await supabase.from("payments").select(rules0175On() ? "method, amount, check_id, by_membership" : "method, amount, check_id").in("check_id", ids); // ★追補 2: by_membership はフラグ true で
      for (const p of (pays ?? []) as unknown as { method: string; amount: number; check_id: string; by_membership?: string | null }[]) {
        if (p.method === "cash") cash += p.amount;
        else if (p.method === "card") cardSum += p.amount;
        else if (p.method === "ar") uri += p.amount;
        else other += p.amount;
      }
      if (rules0175On()) { // ★追補 2（裁定420／421 候補）: キャスト入金（memberships.role='cast'）と 割引（スタッフ即時）（approvals.staff_direct）
        const mids = [...new Set(((pays ?? []) as unknown as { by_membership?: string | null }[]).map((p) => p.by_membership).filter((x): x is string => !!x))];
        const { data: mems } = mids.length ? await supabase.from("memberships").select("id, role").in("id", mids) : { data: [] as { id: string; role: string }[] };
        const castIds = new Set(((mems ?? []) as { id: string; role: string }[]).filter((m) => m.role === "cast").map((m) => m.id));
        castPaid = castPaymentsOf(((pays ?? []) as unknown as { amount: number; by_membership?: string | null }[]), castIds);
        const { data: aps } = await supabase.from("approvals").select("amount, staff_direct, status").in("check_id", ids).eq("status", "approved");
        staffDirect = staffDirectDiscountOf(((aps ?? []) as unknown as { amount: number; staff_direct?: boolean | null; status?: string | null }[]));
      }
      const { data: lines } = await supabase.from("check_lines").select("kind, fee_kind, line_total, check_id").in("check_id", ids);
      for (const l of lines ?? []) {
        if (l.kind === "drink" || l.kind === "champ") drink += l.line_total;
        if (l.fee_kind === "pay_fee") payFee += l.line_total; // ★便 P173（裁定393）
        if (l.kind !== "discount") { if (upperKindOf(l.kind)) upper += l.line_total; else products += l.line_total; } // ★便 P173（裁定391）
        // E8-2 #1: カテゴリ5分類（set は kind の実値・time=セット/延長・other=charge/custom 等）
        if (l.kind === "time" || l.kind === "set") kindSums.time += l.line_total;
        else if (l.kind === "drink") kindSums.drink += l.line_total;
        else if (l.kind === "champ") kindSums.champ += l.line_total;
        else if (l.kind === "bottle") kindSums.bottle += l.line_total;
        else if (l.kind === "discount") discount += Math.abs(l.line_total);
        else kindSums.other += l.line_total;
      }
    }
    // E8-2 #2: 営業サマリー材料（各1クエリ・表示専用）
    //   ★門 18a（相談役 12/14 夜 13-2 の 3・13-3＝食い違い 487）: 人で数える＝当日 closed の伝票のお客様の全員（check_customers ∪ checks.customer_id）。
    //   リピート＝範囲の始めより前の closed の伝票に居た人（取消・未会計の伝票は数えない・2 人目だった人も入る）。お客様の居ない組は別に数える。
    const ccToday = ids.length ? ((await supabase.from("check_customers").select("check_id, customer_id").in("check_id", ids)).data ?? []) as { check_id: string; customer_id: string }[] : [];
    const dayChecks = closed.map((c) => ({ customerId: (c.customer_id as string | null) ?? null, members: ccToday.filter((x) => x.check_id === c.id).map((x) => x.customer_id) }));
    const custIds = [...new Set(dayChecks.flatMap((d) => checkMembersOf(d.customerId, d.members)))];
    // ★便 8（相談役 12/16 の 4・6・12/17 08:32 の 3）: 前の来店は関数 daily_report_repeat_ids 1 本で読む（mig 0350・その店の closed の伝票だけ・1 行で返す＝1,000 で切れない・役割で数が変わらない）。
    //   今の直読みに戻るのは「関数が無い時」だけ（PGRST202／42883＝mig の前）。forbidden やほかのエラーの時は戻らず、新規・リピートの数を出さない（「—」）＝穴が黙って古い読みに戻らない。
    const repeatSet = new Set<string>();
    let repeatFailed = false;
    if (custIds.length) {
      const { data: rep, error: repErr } = await supabase.rpc("daily_report_repeat_ids", { p_store_id: storeId, p_before: startIso, p_customer_ids: custIds });
      if (!repErr) { for (const id of (rep ?? []) as string[]) repeatSet.add(id); }
      else if (repErr.code === "PGRST202" || repErr.code === "42883") {
        const { data: prevChecks } = await supabase.from("checks").select("customer_id")
          .in("customer_id", custIds).eq("status", "closed").lt("started_at", startIso).limit(1000);
        const { data: prevCc } = await supabase.from("check_customers").select("customer_id, checks!inner(status, started_at)")
          .in("customer_id", custIds).eq("checks.status", "closed").lt("checks.started_at", startIso).limit(1000);
        for (const r of [...(prevChecks ?? []), ...(prevCc ?? [])] as { customer_id: string | null }[]) if (r.customer_id) repeatSet.add(r.customer_id);
      } else { repeatFailed = true; console.error("daily_report_repeat_ids", repErr.code, repErr.message); }
    }
    const nr = reportNewRepeatOf(dayChecks, repeatSet);
    const { noCustGroups } = nr;
    const newCust = repeatFailed ? null : nr.newCust, repeatCust = repeatFailed ? null : nr.repeatCust;
    const stays = closed
      .filter((c) => c.closed_at)
      .map((c) => (new Date(c.closed_at as string).getTime() - new Date(c.started_at as string).getTime()) / 60000)
      .filter((m) => m >= 0);
    const avgStayMin = stays.length ? Math.round(stays.reduce((a, b) => a + b, 0) / stays.length) : null;
    // ★裁定543-5 の 3（キープの行を読める人）: ボトル開栓の本数＝本数だけを返す関数（daily_report_bottles_opened）で読む＝キープの行を読める範囲が狭い人（レジ権限のスタッフ・キャスト）の画面でも、店長と同じ数。
    //   関数が無い（mig の前）・断られたときは今までの直読み（その人が読める行だけの数）
    const { data: btlSum, error: btlErr } = await supabase.rpc("daily_report_bottles_opened", { p_store_id: storeId, p_biz_date: d });
    let bottlesOpened: number | null = btlErr ? null : Number(btlSum ?? 0);
    if (btlErr) {
      const { count: btlCount } = await supabase.from("bottle_keeps")
        .select("id", { count: "exact", head: true })
        .eq("store_id", storeId).gte("opened_at", startIso).lt("opened_at", endIso);
      bottlesOpened = btlCount;
    }
    const { count: workedCasts } = await supabase.from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("store_id", storeId).eq("date", d).in("status", ["shukkin", "dohan", "late"]);
    // #4 回収現金（締め前ライブ）＝当日 biz_date の ar_collections（締め済みは daily_reports.ar_collected が正）
    //   ★D45（mig0143）: method 別に分ける。回収現金＝method='cash' のみ（daily_report_close の v_ar と同じ定義）・
    //   card／other は在高外の別掲（締め済みは daily_reports.ar_collected_card／_other が正）。
    const { data: arRows } = await supabase.from("ar_collections")
      .select("amount, method").eq("store_id", storeId).eq("biz_date", d);
    const arSum = (m: string) => (arRows ?? []).filter((r) => r.method === m).reduce((a, r) => a + (r.amount as number), 0);
    const arCollectedToday = arSum("cash"), arCollectedCardToday = arSum("card"), arCollectedOtherToday = arSum("other");
    // ★0235（#29・相談役 11/26 22:50）: 紹介料の当日現金払い＝締め／再締めの関数と同じ定義で予定額から引く。合計だけを返す関数（daily_report_referral_cash）を読む＝
    //   締めの許可のあるスタッフ・キャストの画面も締めた後の差異と同じ（紹介料の行そのものは読ませない）。関数が無い（0235 の前）・断られたときは今までの直読み（オーナー・店長だけ読める）
    const { data: refSum, error: refErr } = await supabase.rpc("daily_report_referral_cash", { p_store_id: storeId, p_biz_date: d });
    let refCashToday = refErr ? 0 : Number(refSum ?? 0);
    if (refErr) {
      const { data: refRows } = await supabase.from("referral_payouts")
        .select("amount, withholding").eq("store_id", storeId).eq("status", "paid").eq("paid_via", "cash_daily").gte("paid_at", startIso).lt("paid_at", endIso);
      refCashToday = ((refRows ?? []) as { amount: number; withholding: number }[]).reduce((a, r) => a + (r.amount - r.withholding), 0);
    }
    setPreview({
      open: (checks ?? []).filter((c) => c.status === "open").length,
      slips: closed.length,
      guests: closed.reduce((a, c) => a + (c.people ?? 0), 0),
      dohan: closed.filter((c) => c.nom_type === "dohan").length,
      cash, card: cardSum, cardTax: roundYen((cardSum * cardTaxRate) / 100), uri, other, drink,
      payFee, upper, products, // ★便 P173
      kindSums, discount, ...(rules0175On() ? { staffDirect, castPaid } : {}), // ★追補 2
      hon: closed.filter((c) => c.nom_type === "hon").length,
      newCust, repeatCust, noCustGroups, avgStayMin,
      bottlesOpened: bottlesOpened ?? 0, workedCasts: workedCasts ?? 0,
      closedTotal: closed.reduce((a, c) => a + ((c.total as number) ?? 0), 0),
      arCollectedToday, arCollectedCardToday, arCollectedOtherToday, refCashToday,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, cutoff, cardTaxRate]);

  // ★297（2026-11-29）(b): 日報を店と日付で読む（その営業日と前の日＝2 行まで）。旗 false・店なし・読めなかったとき＝空（今までどおり一覧だけで判定）
  const readDayRows = useCallback(async (d: string): Promise<Report[]> => {
    if (!(mig0203On() && storeId)) return [];
    const { data } = await supabase.from("daily_reports").select("*").eq("store_id", storeId).in("biz_date", [d, prevYmdOf(d)]);
    return (data ?? []) as Report[];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const loadReports = useCallback(async () => {
    // ★297（2026-11-29）(a): 店で絞ってから新しい 14 行に切る（前は会社の新しい 14 行に切った後で店を絞った＝店が 2 つ以上ある会社のオーナーは、1 店ぶんが 14 行より少なくなった）。旗 false・店なし＝今のまま（絞らない）
    const listQ = supabase.from("daily_reports").select("*");
    const [{ data }, extra] = await Promise.all([
      (mig0203On() && storeId ? listQ.eq("store_id", storeId) : listQ).order("biz_date", { ascending: false }).limit(14),
      readDayRows(bizDateRef.current), // ★297 (b): 今選んでいる営業日と前の日
    ]);
    const rows = ((data ?? []) as (Report & { closed_by: string | null; store_id?: string })[]).filter((r) => !(mig0203On() && storeId) || r.store_id === storeId); // ★0203（■2-e）: 今見ている店の日報だけ（旗 false＝今のまま）
    setReports(rows as Report[]);
    if (extra.length) setDayRows((m) => ({ ...m, ...Object.fromEntries(extra.map((r) => [r.biz_date, r] as const)) }));
    const nameRows = [...rows, ...extra]; // ★297 (b): 別に読んだ行の締め担当・解除した人の名前も一緒に引く
    // ★C層③: 解除者／再締め者／承認者は memberships.id ＝ memberships → user_id を 1 クエリで引き（表示専用・+1）、
    //   下の users クエリ（E8-2 #8 の締め担当名）へ相乗りして名前にする＝users クエリは従来どおり 1 本。
    const mids = [...new Set(nameRows.flatMap((r) => [r.reopened_by, r.reclosed_by, r.diff_approved_by]).filter(Boolean))] as string[];
    let mrows: { id: string; user_id: string }[] = [];
    if (mids.length) {
      const { data: ms } = await supabase.from("memberships").select("id, user_id").in("id", mids);
      mrows = (ms ?? []) as { id: string; user_id: string }[];
    }
    // E8-2 #8: 締め担当名（closed_by → users.name・表示専用の1クエリ）
    const uids = [...new Set([...nameRows.map((r) => r.closed_by), ...mrows.map((m) => m.user_id)].filter(Boolean))] as string[];
    if (uids.length) {
      const { data: us } = await supabase.from("users").select("id, name").in("id", uids);
      const nameOf = Object.fromEntries(((us ?? []) as { id: string; name: string }[]).map((u) => [u.id, u.name]));
      setCloserNames(nameOf);
      setMemberNames(Object.fromEntries(mrows.map((m) => [m.id, nameOf[m.user_id] ?? "—"])));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // B6 未回収売掛（open）＝receivables 直 SELECT（RLS で owner/manager/staff-can_register・cast 0行）。
  const loadRecvs = useCallback(async () => {
    const { data } = await supabase
      .from("receivables")
      .select("id, amount, deducted_amount, collected_amount, due, cast_id, customer_id, deduct_from_cast, deduct_period, created_at, checks(started_at, seats(name)), customers(name), casts(name)") // ★売掛の束（238）: deduct_period
      .eq("store_id", storeId).eq("status", "open")
      .order("created_at", { ascending: false });
    setRecvs((data ?? []) as unknown as Recv[]);
    // E8-2 #12: 今月回収 KPI（ar_collections 当月 biz_date 合算・表示専用）
    const ym = jstThisMonth();
    const { data: ar } = await supabase.from("ar_collections")
      .select("amount").eq("store_id", storeId)
      .gte("biz_date", `${ym}-01`).lt("biz_date", `${monthAfter(ym)}-01`); // ★#66: 月末 lte -31 → 翌月 1 日 lt
    setArMonth(((ar ?? []) as { amount: number }[]).reduce((a, r) => a + r.amount, 0));
    // ★B2-b（裁定204・D37）: 今月発生＝営業日月（bizDateOf(now)）の初日〜翌月初日の営業日範囲で created_at を数える（1 クエリ）。
    const bizYm = bizDateOf(new Date().toISOString(), cutoff).slice(0, 7);
    const nextYm = monthAfter(bizYm);
    const mStart = bizDateRange(`${bizYm}-01`, cutoff).startIso;
    const mEnd = bizDateRange(`${nextYm}-01`, cutoff).startIso;
    const { data: rvm } = await supabase.from("receivables").select("amount")
      .eq("store_id", storeId).gte("created_at", mStart).lt("created_at", mEnd);
    const rvmRows = (rvm ?? []) as { amount: number }[];
    setArNewMonth({ n: rvmRows.length, sum: rvmRows.reduce((a, r) => a + r.amount, 0) });
    // ★B2-b（D42）: open 行の前回回収＝ar_collections を receivable_id で引き最新 1 件を採る（1 クエリ・表示のみ）。
    const openIds = ((data ?? []) as { id: string }[]).map((r) => r.id);
    if (openIds.length) {
      const { data: lc } = await supabase.from("ar_collections").select("receivable_id, biz_date, method, amount, created_at")
        .in("receivable_id", openIds).order("created_at", { ascending: false });
      const m: Record<string, { biz_date: string; method: string; amount: number }> = {};
      for (const c of (lc ?? []) as { receivable_id: string; biz_date: string; method: string; amount: number }[]) {
        if (!m[c.receivable_id]) m[c.receivable_id] = { biz_date: c.biz_date, method: c.method, amount: c.amount };
      }
      setLastCol(m);
    } else {
      setLastCol({});
    }
    // ★B2-b（裁定207・D47）: 回収履歴＝当月（biz_date）・自店・created_at 降順 30 件（1 クエリ・顧客／担当／登録者は embed）。
    const { data: hist } = await supabase.from("ar_collections")
      .select("id, receivable_id, biz_date, method, amount, created_at, customers(name), casts(name), creator:users!created_by(name)")
      .eq("store_id", storeId).gte("biz_date", `${bizYm}-01`).lt("biz_date", `${nextYm}-01`)
      .order("created_at", { ascending: false }).limit(30);
    setColHist((hist ?? []) as unknown as ArCol[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, cutoff]);

  useEffect(() => { void loadPreview(bizDate); }, [bizDate, loadPreview]);
  useEffect(() => { void loadReports(); }, [loadReports]);
  useEffect(() => { if (isManagerUp) void loadRecvs(); }, [isManagerUp, loadRecvs]);

  // ★B2-a（裁定205・D6）: 営業時間＝store_business_hours（RLS: org＋owner∨自店・cast 不可＝この画面は cast 非到達）。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("store_business_hours")
        .select("dow, is_closed, open_hm, close_hm").eq("store_id", storeId);
      if (alive) setBizHours(((data ?? []) as BizHour[]));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★B2-a（D8）: 1 分ごとに「現在」を更新（表示専用）
  useEffect(() => {
    setNowIso(new Date().toISOString()); // ★r3 418（12/9）: 載った後に 1 回だけ（その後は今のまま 1 分ごと）
    const id = window.setInterval(() => setNowIso(new Date().toISOString()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  // ★C層③: flag（reopen_flow）と staff の perms を storeId ごとに 1 回。fail-closed（取得失敗＝false＝導線なし）。
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data: fl } = await supabase.rpc("flag_enabled", { p_key: "reopen_flow", p_store_id: storeId });
      if (!alive) return;
      setReopenFlag(fl === true);
      if (!isManagerUp) {
        const [c, r, sh] = await Promise.all([supabase.rpc("auth_staff_can_close"), supabase.rpc("auth_staff_can_reopen"), supabase.rpc("auth_staff_can_shift")]);   // ★0201v: シフトの許可＝送りを記録できるスタッフ（0201u）
        if (alive) setStaffPerm({ close: c.data === true, reopen: r.data === true, shift: sh.data === true });
      }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, isManagerUp]);
  // ★0201e（裁定481）: キャストの締め＝店が許可した人だけ（既定 OFF）∧ 出勤中 ∧ 今日の営業日＝report_can_close のキャストの枝と同じ（auth_cast_close_ok＋今日）
  const [castCloseOk, setCastCloseOk] = useState(false);
  useEffect(() => {
    if (!isCast || !storeId || !mig0201eOn()) return;
    let alive = true;
    void (async () => { const { data } = await supabase.rpc("auth_cast_close_ok", { p_store_id: storeId }); if (alive) setCastCloseOk(data === true); })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, isCast]);
  const castClose = castCloseOf({ isCast, closeOk: castCloseOk, bizDate, todayBiz: bizDateOf(new Date().toISOString(), cutoff) });
  const canClose = isManagerUp || staffPerm.close || castClose;   // 再締め・差異承認（report_can_close と同じ判定＝UI は利便・真の防御は RPC）・★便 P173（裁定389）: ON のキャストは通常の締め（再締め・解除・承認は出さない）
  const canReopen = isManagerUp || staffPerm.reopen; // 解除（report_can_reopen と同じ判定）
  // ★M-157（2026-11-11）: 差異の承認と再締め＝cash_diff_approve／daily_report_reclose は cast を拒否（0173 追補2）＝画面もサーバと同じ（店長以上・「締め」権限のスタッフ）。レジ ON のキャストには出さない
  const canApproveDiff = isManagerUp || staffPerm.close;
  const isReopened = (r: Report) => !!r.reopened_at && !r.reclosed_at; // 解除中＝reopened_at not null and reclosed_at null（C③-1）
  // ★B2-a（裁定202/203/204）: 日報タブの追加 KPI。manager 以上のみ（staff の RLS 0 行を「0 件」と見せない）。
  //   D14＝receivables.created_at を営業日範囲 [startIso, endIso) で数える（裁定204＝bizDateOf と同じ cutoff）。
  //   D15＝advances／transport の status='open'（自店・件数＋金額のみ・cast 名は取らない＝裁定203）。
  //   D12＝audit_logs の取消系 action を owner のときだけ count（裁定202＝RLS owner 限定のまま）。
  const loadDayExtras = useCallback(async (d: string) => {
    const { startIso, endIso } = bizDateRange(d, cutoff);
    const { data: rv } = await supabase.from("receivables").select("amount")
      .eq("store_id", storeId).gte("created_at", startIso).lt("created_at", endIso);
    const rvRows = (rv ?? []) as { amount: number }[];
    setArNew({ n: rvRows.length, sum: rvRows.reduce((a, r) => a + r.amount, 0) });
    const { data: adv } = await supabase.from("advances").select("amount").eq("store_id", storeId).eq("status", "open");
    const { data: tr } = await supabase.from("transport").select("amount").eq("store_id", storeId).eq("status", "open");
    const advRows = (adv ?? []) as { amount: number }[];
    const trRows = (tr ?? []) as { amount: number }[];
    setPending({
      advN: advRows.length, advSum: advRows.reduce((a, r) => a + r.amount, 0),
      trN: trRows.length, trSum: trRows.reduce((a, r) => a + r.amount, 0),
    });
    if (isOwner) {
      const { count } = await supabase.from("audit_logs").select("id", { count: "exact", head: true })
        .eq("store_id", storeId).in("action", CANCEL_ACTIONS).gte("at", startIso).lt("at", endIso);
      setCancelCount(count ?? 0);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, cutoff, isOwner]);
  useEffect(() => { if (isManagerUp) void loadDayExtras(bizDate); }, [isManagerUp, bizDate, loadDayExtras]);

  // ★裁定311-②／④（2026-09-28・便 Y-4）: 「現金支払（送り・日払い等）」の client 集計プレフィル＝当日営業日の
  //   送り実費（transport.biz_date・okuri_mode='actual' の店だけ・cancelled 除外）＋前借り（advances.advanced_on・cancelled 除外）
  //   ＋日払い（daily_pays.net）＋給与支払（payment_records.method='cash'・paid_at）。既存 RLS で届く表の直読のみ（4 表とも SELECT ポリシー
  //   ＝org＋自店（owner は全店）・cast は本人分のみ＝締める側の owner／manager／staff は自店全行）。合計＝既定値（再締め＝#70 の日報の値が優先）。
  //   手入力で変えたら「集計 ¥n と差 ¥m」を注記。保存は現行どおり daily_report_close の p_cash_payout（入力値）。
  const [payoutParts, setPayoutParts] = useState<CashPayoutParts | null>(null);
  // ★便 X13-G W-24: 内訳の明細（誰に幾ら）・その他の現金支払（唯一の手入力＝金額＋メモ必須）・＋発行のダイアログ・読み直し
  type PayoutRow = { cast_id: string | null; amount: number };
  const [payoutRows, setPayoutRows] = useState<Record<keyof CashPayoutParts, PayoutRow[]> | null>(null);
  const [payoutCasts, setPayoutCasts] = useState<{ id: string; name: string }[]>([]);
  const [okuriBaseAmt, setOkuriBaseAmt] = useState<unknown>(null);
  const [okuriActualStore, setOkuriActualStore] = useState(false); // ★裁定414: 名前は従来のまま＝意味は「送りの導線がある店」（'none' 以外）
  const [okuriMode, setOkuriMode] = useState<OkuriMode>("flat");
  const [okuriStoreSum, setOkuriStoreSum] = useState(0); // ★裁定414（S-4 ②）: 諸経費の内訳「送迎費（店負担）」＝mode='store' の当日分
  const [payoutTick, setPayoutTick] = useState(0);
  const [otherPay, setOtherPay] = useState(0);
  const [otherMemo, setOtherMemo] = useState("");
  const [issueKind, setIssueKind] = useState<PayoutIssueKind | null>(null);
  const [payoutDetail, setPayoutDetail] = useState<keyof CashPayoutParts | null>(null);
  useEffect(() => {
    if (!storeId || !canClose) { setPayoutParts(null); setPayoutRows(null); return; }
    let alive = true;
    void (async () => {
      const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
      const sj = (st?.settings_json ?? {}) as Record<string, unknown>;
      if (mig0191On() && !recloseTarget && typeof sj.cash_float_default === "number" && sj.cash_float_default > 0) setCashFloat(sj.cash_float_default); // ★0191 ★1: 釣銭準備金の既定（店設定 cash_float_default・再締めは凍結値）
      const om = okuriModeOf(sj); // ★裁定414: 4 方式。'none' 以外は transport を読む（select * ＝0177 前は mode 列が無い→'actual' 扱い）
      const actual = okuriAsks(om);
      const [tr, adv, dp, pr, cs] = await Promise.all([
        actual
          ? supabase.from("transport").select("*").eq("store_id", storeId).eq("biz_date", bizDate).neq("status", "cancelled")
          : Promise.resolve({ data: [] as { cast_id: string; amount: number }[] }),
        supabase.from("advances").select("cast_id, amount").eq("store_id", storeId).eq("advanced_on", bizDate).neq("status", "cancelled"),
        paySplitOf(sj) === "twice"
          ? supabase.from("daily_pays").select("cast_id, net, method").eq("store_id", storeId).eq("biz_date", bizDate).is("cancelled_at", null).then((r) => ({ ...r, data: ((r.data ?? []) as { cast_id: string; net: number; method: string | null }[]).filter((x) => isCashPayMethod(x.method)) })) // ★裁定560（月 2 回払い・決め 9）: 月 2 回の店は払い方（method）を読み、現金（と列が空＝今までの行）だけ現金支払に数える＝振込・その他で払った前半分はレジ内現金から引かない
          : (() => { const q = supabase.from("daily_pays").select("cast_id, net").eq("store_id", storeId).eq("biz_date", bizDate); return rules0175On() ? q.is("cancelled_at", null) : q; })(), // ★便 P175-prep P-2（裁定413 I-3）: 取消済みの日払いは現金支払に数えない（フラグ false＝列を触らない）
        supabase.from("payment_records").select("cast_id, paid_amount").eq("store_id", storeId).eq("paid_at", bizDate).eq("method", "cash"),
        isCast && mig0201nOn() /* ★0201n（相談役 C）: キャストの立場（締めの許可）＝register_cast_roster の 3 列（貼った後は casts の RLS が自分の行だけ） */
          ? supabase.rpc("register_cast_roster", { p_store_id: storeId }).then((r) => ({ ...r, data: ((r.data ?? []) as { id: string; name: string; is_active: boolean }[]).map(({ id, name, is_active }) => ({ id, name, is_active })) }))
          : supabase.from("casts").select("id, name, is_active").eq("store_id", storeId).order("name"),
      ]);
      if (!alive) return;
      const rowsOf = (rows: unknown, k: string): PayoutRow[] => ((rows ?? []) as Record<string, unknown>[]).map((r) => ({ cast_id: (r.cast_id as string | null) ?? null, amount: Number(r[k] ?? 0) }));
      const trRows = (tr.data ?? []) as Record<string, unknown>[];
      // ★裁定414（S-4）: 現金支払＝mode='actual'（送り立替）だけ・諸経費＝mode='store'（送迎費）・定額（flat）はどちらにも載せない（給与控除だけ）
      const rows = { okuri: rowsOf(trRows.filter((r) => okuriCashOf(r.mode as string | null)), "amount"), advance: rowsOf(adv.data, "amount"), daily: rowsOf(dp.data, "net"), salary: rowsOf(pr.data, "paid_amount") };
      const storeRows = rowsOf(trRows.filter((r) => okuriExpenseOf(r.mode as string | null)), "amount");
      const sum = (rs: PayoutRow[]) => rs.reduce((a, r) => a + r.amount, 0);
      const parts: CashPayoutParts = { okuri: sum(rows.okuri), advance: sum(rows.advance), daily: sum(rows.daily), salary: sum(rows.salary) };
      setPayoutRows(rows);
      setPayoutCasts(((cs.data ?? []) as { id: string; name: string; is_active?: boolean }[]).map((c) => ({ id: c.id, name: c.name, active: c.is_active !== false })).filter((c) => c.active).map(({ id, name }) => ({ id, name })));
      setPayoutNames(Object.fromEntries(((cs.data ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name])));
      setOkuriBaseAmt(sj.okuri_base_amount ?? null); setOkuriActualStore(actual); setOkuriMode(om); setOkuriStoreSum(storeRows.reduce((a, r) => a + r.amount, 0));
      setPayoutParts(parts);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, bizDate, canClose, payoutTick]);
  const [payoutNames, setPayoutNames] = useState<Record<string, string>>({});

  // 段L2: 表示中の営業日が締め済みか（既に取得済みの reports から引くだけ＝新規取得なし）
  // ★297（2026-11-29）(b): 一覧（新しい 14 行）に無い日は、店と日付で別に読んだ行（dayRows）で判定する＝15 日以上前の締めた日も「締め済み」と出る。一覧にある日は今までと同じ行
  const closedReport = reports.find((r) => r.biz_date === bizDate) ?? dayRows[bizDate] ?? null;
  // ★297 (b): 営業日の切り替えはここを通す。一覧にある日＝今までどおりすぐ切り替える（前の日の行だけ後から読む）。
  //   一覧に無い日＝その日の日報を読んでから切り替える（切り替えた時点で締め済みかが分かっている＝締めの欄の写し・釣銭準備金の既定の判定は、今までの effect のまま働く）。続けて選んだときは後の日が勝つ
  async function pickBizDate(d: string) {
    const seq = ++pickSeq.current;
    const inList = reports.some((r) => r.biz_date === d);
    if (inList) { bizDateRef.current = d; setBizDate(d); }
    const extra = await readDayRows(d);
    if (extra.length) setDayRows((m) => ({ ...m, ...Object.fromEntries(extra.map((r) => [r.biz_date, r] as const)) }));
    if (seq !== pickSeq.current) return;
    if (!inList) { bizDateRef.current = d; setBizDate(d); }
    if (extra.some((r) => !reports.some((x) => x.id === r.id))) void loadReports(); // 一覧に無い行を読んだとき＝締め担当・解除した人の名前を引き直す
  }
  // ★#70: 再締めできる日（flag on＝解除中／flag off＝締め済み＝現行の上書き再集計）を選んだら、その日報の値を締め欄へ写す。
  //   再締めは締め欄の値で daily_report_reclose に送る（既存値で送る行ボタンの経路は撤去＝#70）。ユーザー編集は日付切替まで保持（切り替えたら下の effect が切り替えた先の日の値にする）。
  const recloseTarget = closedReport && (!reopenFlag || isReopened(closedReport)) ? closedReport : null;
  useEffect(() => {
    if (!recloseTarget) return;
    setExpense(recloseTarget.expense); setPayout(recloseTarget.cash_payout); setCashFloat(recloseTarget.cash_float);
    setCounted(recloseTarget.counted_cash == null ? "" : String(recloseTarget.counted_cash));
    { const o = otherPayoutFromNoteOf(recloseTarget.note); setOtherPay(o.amount); setOtherMemo(o.memo); setNote(o.rest); } // ★便 X13-G W-24: メモ先頭の「その他の現金支払」を欄へ戻す
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recloseTarget?.id, recloseTarget?.reopened_at, recloseTarget?.reclosed_at]);
  // ★起票（2026-11-27・相談役 18:05・【重大】日報の締めの欄）: 営業日（と店）を切り替えたら、締めの欄を「切り替えた先の日」の値にする。
  //   前は欄を戻す所が無く、別の日の日報の値・人が入れた途中の値が残った（気づかずに別の日の諸経費・実査で締める道）。
  //   締め済みの日＝その日報の値（#70 の写しと同じ）・未締めの日＝初めに開いたときと同じ（諸経費 0・釣銭 50,000 → 店の既定があれば上の読取が入れる・実査とメモは空・その他の現金支払 0）。
  //   初めの描画は今までどおり（何もしない）。送る RPC・引数・金額の式は変えない。
  const formDayRef = useRef<string | null>(null);
  useEffect(() => {
    const key = `${storeId}:${bizDate}`;
    if (formDayRef.current === null) { formDayRef.current = key; return; }
    if (formDayRef.current === key) return;
    formDayRef.current = key;
    if (closedReport) {
      setExpense(closedReport.expense); setPayout(closedReport.cash_payout); setCashFloat(closedReport.cash_float);
      setCounted(closedReport.counted_cash == null ? "" : String(closedReport.counted_cash));
      { const o = otherPayoutFromNoteOf(closedReport.note); setOtherPay(o.amount); setOtherMemo(o.memo); setNote(o.rest); }
    } else {
      setExpense(0); setCashFloat(50_000); setCounted(""); setNote(""); setOtherPay(0); setOtherMemo("");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, bizDate]);
  // ★裁定414（S-4 ②）: 諸経費の既定＝送迎費（店負担）の当日分（欄が 0 のときだけ・締め済みの日報と再締めは触らない）
  useEffect(() => {
    if (okuriStoreSum > 0 && expense === 0 && !closedReport && !recloseTarget) setExpense(okuriStoreSum);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [okuriStoreSum]);
  // ★便 X13-G W-24 ①／④: 現金支払＝内訳の合計＋その他（手入力しない）。再締めでも内訳が優先（日報の値は「手入力との差」に 1 行で出す）
  useEffect(() => {
    if (payoutParts) setPayout(cashPayoutWithOtherOf(payoutParts, otherPay));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payoutParts, otherPay, recloseTarget?.id, recloseTarget?.reopened_at, recloseTarget?.reclosed_at]);
  useEffect(() => { setOtherPay(0); setOtherMemo(""); }, [bizDate]);
  // 当日サマリの「売上（暫定）」＝現金＋カード＋売掛＋その他（締め済み日報の売上式と同じ組み立て）
  const previewSales = preview ? preview.cash + preview.card + preview.uri + preview.other : 0;
  // ★下書き 12/8（食い違い 291 案 A）: 締め済みで解除中でない日は、カードの売上を日報の行（一覧と同じ cash＋card_gross＋uri＋other）にする。
  //   伝票から数え直した値（previewSales）と違えば、締めた後の会計・取消の差としてカードの下に 1 行出す（表示だけ・お金の記録は変わらない）
  const closedFixSales = closedReport && !isReopened(closedReport) ? closedReport.cash + closedReport.card_gross + closedReport.uri + closedReport.other : null;
  const cardSales = closedFixSales ?? previewSales;

  // ★0156（裁定309-9・便 V-5）: 締めの直前に「今日の送り n 件」を確認（okuri_mode='actual' の店のみ）。okuri_today_summary（未発行のみ）→ 行ごとに金額（base_amount が null なら必須）
  //   → transport_issue_bulk(p_idem_key＝punch_id・各件 idem＝md5(punch:cast)＝再送 0 件)→ 締め。0 件なら通常どおり締める。'flat' の店は表示なし。
  type OkuriRow = { punch_id: string; cast_id: string; cast_name: string; punched_at: string; idem_key: string; base_amount: number | null };
  const [okuriRows, setOkuriRows] = useState<OkuriRow[] | null>(null);
  const [okuriAmt, setOkuriAmt] = useState<Record<string, string>>({});
  const [okuriBusy, setOkuriBusy] = useState(false);
  const [okuriMsg, setOkuriMsg] = useState<string | null>(null);
  // ★0201v（夜便 N1）: 記録できない人（締めの許可だけのスタッフ）は金額の欄を出さず「記録しないで締める」／一覧を読めない人（締めの許可があるキャスト）は「このまま締める」
  const [okuriCanRecord, setOkuriCanRecord] = useState(true);
  const [okuriNoRead, setOkuriNoRead] = useState(false);
  // ★裁定317（便 X-9-3）: 発行済みの送り（当日営業日の transport・cancelled 除外）＝締め前モーダルで「発行済み n 件・合計 ¥m」を確認
  const [okuriIssued, setOkuriIssued] = useState<{ n: number; sum: number }>({ n: 0, sum: 0 });
  /** ★2026-11-18 夜 2（相談役 ①）: 押した時点の未会計の件数（RPC の判定と同じ open の伝票） */
  async function openCheckCountNow(): Promise<number> {
    const { count } = await supabase.from("checks").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("status", "open");
    return count ?? 0;
  }
  async function closeDay(opts?: { forced?: boolean; countedOk?: boolean }) {
    setMsg(null); setCloseErr(null);
    if (otherPayoutMemoMissing(otherPay, otherMemo)) { setMsg("「その他の現金支払」のメモを入れてください（何に払ったか）"); return; } // ★便 X13-G W-24 ①
    // ★2026-11-18 夜 2（相談役 ①）: 未会計か実査の未入力があれば、締めずに中央の窓で理由を出す（強行は窓の中の「未会計のまま締める」だけ）
    if (!opts?.forced || !opts?.countedOk) {
      const openN = opts?.forced ? 0 : await openCheckCountNow();
      const countedMissing = !opts?.countedOk && counted === "";
      if (openN > 0 || countedMissing) { setCloseGuard({ openN, countedMissing, mode: "close" }); return; }
    }
    setForce(!!opts?.forced);
    // 送り方式が actual なら未発行の送りを確認してから締める（stores 読取 +1・0 件なら即締め）
    const { data: st } = await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle();
    if (okuriAsks(okuriModeOf((st?.settings_json ?? {}) as Record<string, unknown>))) { // ★裁定414: 'none' 以外
      const { data: rows, error: eO } = await supabase.rpc("okuri_today_summary", { p_store_id: storeId, p_biz_date: bizDate });
      const canRec = okuriCanRecordOf({ isManagerUp, staffCanShift: staffPerm.shift, mig0201uOn: mig0201uOn() });
      const mode = okuriWindowModeOf({ flagOn: mig0201vOn(), errMsg: eO ? eO.message : null, canRecord: canRec });
      if (mode === "noRead") { setOkuriNoRead(true); return; }   // ★0201v: 一覧を読めない人＝窓で「このまま締める」か「戻る」
      if (eO) { setMsg(`送りの確認に失敗: ${rpcErrJaCommon(eO.message)}`); return; }   // 通信などほかのエラーは今のまま止める
      setOkuriCanRecord(mode === "record");
      const list = ((rows ?? []) as OkuriRow[]).filter((r) => r.base_amount !== 0);   // ★0236（Agoora の決め 11/26 22:50）: 区分の額 0 円の人は送りの行を作らない＝未記録に数えない
      const { data: tr } = await supabase.from("transport").select("amount").eq("store_id", storeId).eq("biz_date", bizDate).neq("status", "cancelled");
      const issued = ((tr ?? []) as { amount: number }[]);
      setOkuriIssued({ n: issued.length, sum: issued.reduce((a, r) => a + r.amount, 0) });
      if (list.length > 0 || issued.length > 0) { // ★裁定317: 発行済みだけの日も確認してから締める
        setOkuriRows(list);
        setOkuriAmt(Object.fromEntries(list.map((r) => [r.punch_id, r.base_amount != null ? String(r.base_amount) : ""])));
        setOkuriMsg(null);
        return; // モーダルで確認→issueOkuriAndClose へ
      }
    }
    await closeDayNow(!!opts?.forced);
  }
  async function issueOkuriAndClose() {
    if (!okuriRows) return;
    if (okuriRows.some((r) => !/^\d+$/.test(okuriAmt[r.punch_id] ?? "") || Number(okuriAmt[r.punch_id]) <= 0)) { setOkuriMsg("すべての行に送りの金額（1 円以上）を入れてください"); return; }
    setOkuriBusy(true); setOkuriMsg(null);
    for (const r of okuriRows) {
      const { error } = await supabase.rpc("transport_issue_bulk", {
        p_store_id: storeId, p_items: [{ cast_id: r.cast_id, amount: Number(okuriAmt[r.punch_id]), date: bizDate }], p_idem_key: r.punch_id,
      });
      if (error) { setOkuriBusy(false); setOkuriMsg(`${r.cast_name} の送りの記録に失敗: ${rpcErrJaCommon(error.message)}`); return; }
    }
    setOkuriBusy(false);
    setOkuriRows(null);
    await closeDayNow(force);
  }
  async function closeDayNow(forced: boolean = force) {
    const { error } = await supabase.rpc("daily_report_close", {
      p_store_id: storeId, p_biz_date: bizDate,
      p_expense: expense, p_cash_payout: payout, p_cash_float: cashFloat,
      p_counted_cash: counted === "" ? null : Number(counted),
      p_note: noteWithOtherPayoutOf(note, otherPay, otherMemo), p_force: forced, p_idem_key: crypto.randomUUID(), // ★便 X13-G W-24: その他の現金支払はメモの先頭 1 行に残す／★夜 2: 強行は窓から
    });
    setForce(false);
    if (error && error.message.includes("open checks remain")) {
      const { count } = await supabase.from("checks").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("status", "open");
      setCloseErr({ text: `未会計の伝票が ${count ?? "いくつか"}件あるため締められません`, openN: count ?? null });
    } else if (error) setCloseErr({ text: rpcErrJaCommon(error.message), openN: null });
    else setCloseErr(null);
    setMsg(error ? null : "締めを確定しました");
    await loadReports();
  }

  // ★#70: 再締め＝締め欄の値（諸経費／現金支払／釣銭／実査／メモ／強行）を daily_report_reclose へ送る。
  //   mig0138（C③-3）: p_idem_key を必ず送る（再送の冪等リプレイ・原則 9）。flag on の店は解除中のみ通る（not_reopened）。
  //   RPC 側は coalesce(p_x, 既存値)＝ここでは常に明示値を送る（規約 7 と同じ流儀・実査は空欄＝null＝既存値のまま）。
  async function recloseFromForm(reportId: string, forced: boolean = false) {
    setMsg(null);
    if (otherPayoutMemoMissing(otherPay, otherMemo)) { setMsg("「その他の現金支払」のメモを入れてください（何に払ったか）"); return; } // ★便 X13-G W-24 ①
    if (!forced) { const openN = await openCheckCountNow(); if (openN > 0) { setCloseGuard({ openN, countedMissing: false, mode: "reclose", reportId }); return; } } // ★夜 2（相談役 ①）: 再締めも未会計は同じ窓（実査の空欄＝前の値のまま＝聞かない）
    const { error } = await supabase.rpc("daily_report_reclose", {
      p_report_id: reportId,
      p_expense: expense, p_cash_payout: payout, p_cash_float: cashFloat,
      p_counted_cash: counted === "" ? null : Number(counted),
      p_note: noteWithOtherPayoutOf(note, otherPay, otherMemo), p_force: forced, p_idem_key: crypto.randomUUID(),
    });
    setMsg(error ? reopenErrJa(error.message) : "再締めしました（締め欄の値で再集計しました）");
    await loadReports();
  }
  // ★#70: 表の「再締め」は締め欄へ誘導（行の営業日を選び、締め欄へスクロール＋諸経費にフォーカス）。値は送らない
  function scrollToClose(biz: string) {
    void pickBizDate(biz); // ★297 (b)
    window.setTimeout(() => {
      closeRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      // ★便 GV-C C-14b（GV-61）: 値の入った欄へ自動フォーカスしない（スクロールだけ）
    }, 50);
  }

  // ★C層③（C③-1／C③-14）: 締め解除＝report_reopen(p_store_id, p_biz_date, p_reason)。理由必須 1〜200 字（RPC 側も reason_required で二重）。
  //   store は行の store_id（owner は他店の日報も一覧に出るため storeId 固定にしない）。
  async function submitReopen() {
    if (!reopenPick) return;
    const reason = reasonVal.trim();
    if (reason.length < 1 || reason.length > 200) { setMsg(reopenErrJa("reason_required")); return; }
    setMsg(null);
    const { error } = await supabase.rpc("report_reopen", { p_store_id: reopenPick.store_id, p_biz_date: reopenPick.biz_date, p_reason: reason });
    setMsg(error ? reopenErrJa(error.message) : `${reopenPick.biz_date} の締めを解除しました（伝票を訂正したら「再締め」で確定）`);
    setReopenPick(null); setReasonVal("");
    await loadReports();
  }
  // ★C層③（C③-4／C③-18／C③-19）: 現金差異の承認＝cash_diff_approve(p_store_id, p_biz_date, p_reason)。
  //   実査未入力＝not_counted・差異 0＝no_diff・承認済み＝already_approved・解除中＝reopened は RPC の raise を写像して表示。
  async function submitApprove() {
    if (!approvePick) return;
    const reason = reasonVal.trim();
    if (reason.length < 1 || reason.length > 200) { setMsg(reopenErrJa("reason_required")); return; }
    setMsg(null);
    const { error } = await supabase.rpc("cash_diff_approve", { p_store_id: approvePick.store_id, p_biz_date: approvePick.biz_date, p_reason: reason });
    setMsg(error ? reopenErrJa(error.message) : `${approvePick.biz_date} の実査差異を承認しました`);
    setApprovePick(null); setReasonVal("");
    await loadReports();
  }

  // B6→E8-2 #13: 回収＝部分回収モーダル経由（receivable_collect p_amount 結線・空欄=残額全額・
  //   冪等キーは送信ごとに新規 UUID＝意図した複数回の部分回収を別 idem で通す）。回収日日報に別掲加算。
  async function submitCollect() {
    if (!collectPick) return;
    const r = collectPick;
    const remaining = remainOf(r);
    const amt = collectAmt === "" ? null : Number(collectAmt);
    if (amt !== null && (!Number.isInteger(amt) || amt <= 0 || amt > remaining)) {
      setMsg(`回収額は 1〜${remaining.toLocaleString()} 円の整数で入力してください（空欄＝全額）`);
      return;
    }
    setMsg(null);
    const { error } = await supabase.rpc("receivable_collect", {
      p_receivable_id: r.id, p_biz_date: bizDateOf(new Date().toISOString(), cutoff),
      p_method: collectMethod, p_note: null, p_idem_key: crypto.randomUUID(), p_amount: amt,
    });
    // ★D45: cash＝現金へ振替（在高加算）・card／other＝在高外（日報の カード回収／その他回収 に別掲）
    const how = collectMethod === "cash" ? "現金へ振替" : collectMethod === "card" ? "カード回収・現金在高には含めません" : "その他回収・現金在高には含めません";
    setMsg(error
      ? arCollectErrJa(error.message, reopenFlag) // ★売掛の束（237・Q6・Q7）: 締めた日・先の日付は売掛の回収の向きの文（'bad amount' は今の字のまま）
      : `売掛 ${yen(amt ?? remaining)} を回収（${how}・${amt !== null && amt < remaining ? "残額 " + yen(remaining - amt) : "完済"}）。`);
    setCollectPick(null);
    await loadRecvs();
    await loadReports();
    await loadPreview(bizDate);
  }

  // E8-2 #12（mig0093）: 支払期日の設定/クリア（receivable_set_due＝唯一の書込経路）
  async function submitDue() {
    if (!duePick) return;
    setMsg(null);
    const { error } = await supabase.rpc("receivable_set_due", {
      p_receivable_id: duePick.id, p_due: dueVal || null,
    });
    setMsg(error ? rpcErrJaCommon(error.message) : dueVal ? `支払期日を ${dueVal} に設定しました` : "支払期日をクリアしました");
    setDuePick(null);
    await loadRecvs();
  }

  // B6 給与天引き対象化＝receivable_mark_deduct（本人同意必須・実減算は次回 payroll_finalize＝UX 正直性の設計3 注記）。
  async function markDeductRecv(r: Recv) {
    setMsg(null);
    if (!consent[r.id]) { setMsg("本人同意が未取得のため天引きできません（労基法・全額払い）"); return; }
    const { error } = await supabase.rpc("receivable_mark_deduct", {
      p_receivable_id: r.id, p_consent: true, p_note: null,
    });
    setMsg(error ? rpcErrJaCommon(error.message) : `${r.casts?.name ?? "本人"} さんの売掛を次回給与で天引き予定にしました。`);
    await loadRecvs();
  }

  // ★売掛の束（238・0298 の後）: 給与天引きの印を外す（receivable_unmark_deduct・印だけ＝すでに引いた分と引く月は動かさない）
  async function unmarkDeductRecv(r: Recv) {
    setMsg(null);
    const { error } = await supabase.rpc("receivable_unmark_deduct", { p_receivable_id: r.id, p_note: null });
    setMsg(error ? arUnmarkErrJa(error.message) : arUnmarkDoneOf(r.casts?.name));
    await loadRecvs();
  }

  return (
    <div className="nox-mv1 nox-mv1-sm">
      {/* 段0R 第3陣: ヘッダを新シェルの nox-hero へ（他画面と同基準・表示のみ） */}
      {/* ★裁定147（v2.1 D1）: lead をモック逐語へ（月次集計＝月報タブ・売掛回収＝売掛タブは器あり） */}
      {/* ★M-171（2026-11-11 夜）: 締めの権限が無い人＝見出しは「日報」＋「締めは店長が行います」（できない操作の説明を出さない） */}
      <PageHead helpBtn eyebrow="DAILY REPORT" title={canClose ? "日報・締め管理" : "日報"}
        desc={canClose ? undefined : "締めは店長が行います。"} /* ★ヘルプの窓 段 2（12/15）: 説明の字は消し、締めの権限が無い人への断りの 1 文だけ残す（M-171） */ />
      <Toast msg={msg} />
      {/* ★0156（裁定309-9・便 V-5）: 締め前の「今日の送り」確認モーダル（actual 店・未発行 1 件以上のとき） */}
      {okuriRows && (
        <Modal onClose={() => !okuriBusy && setOkuriRows(null)} maxWidth={520} scroll>
          <div className="nox-formmodal-head">
            <strong>今日の送り（記録済み {okuriIssued.n} 件・合計 ¥{okuriIssued.sum.toLocaleString()}／未記録 {okuriRows.length} 件）</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => !okuriBusy && setOkuriRows(null)}>×</button>
          </div>
          <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "4px 0 10px", lineHeight: 1.7 }}>
            記録済みの送りは {okuriIssued.n} 件・合計 ¥{okuriIssued.sum.toLocaleString()} です（退勤時に記録した分を含みます）。
            {!okuriCanRecord && okuriRows.length > 0
              ? <><br /><span data-okuri-norecord="1" style={{ color: "var(--ink)", fontWeight: 700 }}>{okuriNoRecordLineOf(okuriRows.length)}</span></>
              : okuriRows.length > 0
              ? " 下は退勤時に「送り」だった打刻のうち、まだ発行していない残りです。金額を確認して発行し、そのまま締めます（再送は二重になりません）。"
              : " 未記録の送りはありません。確認して締めます。"}
          </p>
          <div style={{ display: "grid", gap: 8 }}>
            {okuriCanRecord && okuriRows.map((r) => (
              <label key={r.punch_id} style={{ display: "grid", gridTemplateColumns: "1fr 140px", gap: 8, alignItems: "center", fontSize: 14 }}>
                <span>{r.cast_name}<span style={{ marginLeft: 8, fontSize: 14.5, color: "var(--sub)" }}>{new Date(r.punched_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })} 退勤</span></span>
                <MoneyInput value={okuriAmt[r.punch_id] ?? ""} disabled={okuriBusy} width="100%"
                  onChange={(v) => setOkuriAmt((m) => ({ ...m, [r.punch_id]: v }))} placeholder={r.base_amount == null ? "金額（必須）" : "金額"} ariaLabel={`${r.cast_name} の送り金額`} />
              </label>
            ))}
          </div>
          {okuriMsg && <Toast msg={okuriMsg} style={{ margin: "8px 0 0" }} />}
          <div className="nox-formmodal-foot">
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={okuriBusy} onClick={() => setOkuriRows(null)}>戻る（締めない）</button>
            {okuriCanRecord || okuriRows.length === 0 ? (
            <button type="button" style={{ ...t.btnGold, opacity: okuriBusy ? 0.6 : 1 }} disabled={okuriBusy} onClick={() => void issueOkuriAndClose()}>
              {okuriBusy ? "処理中…" : okuriRows.length > 0 ? "送りを記録して締める" : "確認して締める"}
            </button>
            ) : (
            <button type="button" data-okuri-skip="1" style={{ ...t.btnGold }} onClick={() => { setOkuriRows(null); void closeDayNow(force); }}>記録しないで締める</button>
            )}
          </div>
        </Modal>
      )}
      {okuriNoRead && (
        <Modal onClose={() => setOkuriNoRead(false)} maxWidth={520}>
          <div className="nox-formmodal-head">
            <strong>今日の送り</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => setOkuriNoRead(false)}>×</button>
          </div>
          <p data-okuri-noread="1" style={{ fontSize: 14, margin: "4px 0 10px", lineHeight: 1.7 }}>{OKURI_NO_READ_LINE}</p>
          <div className="nox-formmodal-foot">
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setOkuriNoRead(false)}>戻る</button>
            <button type="button" data-okuri-noread-close="1" style={{ ...t.btnGold }} onClick={() => { setOkuriNoRead(false); void closeDayNow(force); }}>このまま締める</button>
          </div>
        </Modal>
      )}
      {/* ★C層③: 解除／差異承認の理由モーダル（理由必須 1〜200 字・Modal 共通部品・flag on の導線からのみ開く） */}
      {(reopenPick || approvePick) && (() => {
        const isRe = !!reopenPick;
        const r = (reopenPick ?? approvePick)!;
        const close = () => { setReopenPick(null); setApprovePick(null); };
        return (
          <Modal onClose={close}>
            <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>{isRe ? "締めを解除します" : "実査差異を承認します"}</h3>
            <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
                <span>営業日</span><span className="num">{r.biz_date}（{DOW[dowOf(r.biz_date)]}）</span>
              </div>
              {!isRe && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                  <span style={{ fontWeight: 800 }}>実査差異</span>
                  <span style={{ ...t.num, fontSize: 20, fontWeight: 900, color: (r.diff ?? 0) < 0 ? "var(--bad)" : undefined }}>
                    {r.diff == null ? "—" : yen(r.diff)}
                  </span>
                </div>
              )}
            </div>
            <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
              {isRe
                ? "解除中はこの営業日の伝票を訂正できます。訂正が終わったら「再締め」で再集計して確定します（解除・再締めは監査に記録されます）。"
                : "差異の理由を記録して承認します。再締めで差異の値が変わると承認は無効になり、再承認が必要です。"}
            </p>
            <label style={{ ...t.fieldLabel, display: "block", marginBottom: 12 }}>
              理由（必須・200 字まで）
              <input value={reasonVal} onChange={(e) => setReasonVal(e.target.value)} maxLength={200}
                placeholder={isRe ? "例: 伝票の入力漏れを訂正するため" : "例: 釣銭の渡し間違い"}
                style={{ ...t.input, display: "block", marginTop: 5 }} />
            </label>
            <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
              <button style={btnLight} onClick={close}>やめる</button>
              <button style={{ ...btnDark, opacity: reasonVal.trim() ? 1 : 0.4 }} disabled={!reasonVal.trim()}
                onClick={() => void (isRe ? submitReopen() : submitApprove())}>
                {isRe ? "解除する" : "承認する"}
              </button>
            </div>
          </Modal>
        );
      })()}

      {/* A4: 日報/月報 タブ（モックの segment のうち月報のみ実装・分析=C5/会計連携=C3/本部連結=C2 は A4 の外）。
          段0R 第3陣: カード包みの独自セグメントを canonical の nox-seg（nox-ctoolbar 内）へ載せ替え。
          ★キー・ラベル・isManagerUp の出し分け・setTab は1文字も変えていない。 */}
      <div className="nox-ctoolbar">
        <div className="nox-seg">
          {(arTabOn ? (["day", "month", "ar"] as const) : (["day", "month"] as const)).map((k) => (/* ★便 D M-98: 売掛を使わない店はタブなし → ★決め 5（#38）: 未回収が残る間は出す */
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              {k === "day" ? "日報" : k === "month" ? "月報" : "売掛"}
            </button>
          ))}
        </div>
      </div>

      {tab === "month" && <MonthReport stores={stores} defaultStoreId={storeId} isManagerUp={isManagerUp} cutoff={cutoff} />}

      {/* B6 売掛タブ（案7-A・owner/manager のみ・post-launch で C3 仕訳画面へ移設）。文言はモック現物（教訓D）。 */}
      {tab === "ar" && isManagerUp && (() => {
        // E8-2 #12: KPI＝残高（mig0092 残高式）/今月回収/期限超過/件数。期日ソートは due 昇順（null は末尾）。
        const today = jstToday();
        const balance = recvs.reduce((a, r) => a + remainOf(r), 0);
        const overdue = recvs.filter((r) => r.due && r.due < today).length;
        // ★B2-b（D40）: client フィルタ＝期限超過（due<today）／今月発生（created_at の営業日月＝裁定204）／一部回収（collected>0）。
        const bizYm = bizDateOf(new Date().toISOString(), cutoff).slice(0, 7);
        const filtered = recvs.filter((r) =>
          arFilter === "overdue" ? (!!r.due && r.due < today)
          : arFilter === "month" ? bizDateOf(r.created_at, cutoff).slice(0, 7) === bizYm
          : arFilter === "partial" ? r.collected_amount > 0
          : true);
        const shown = arSort === "due"
          ? [...filtered].sort((a, b) => (a.due ?? "9999-99-99").localeCompare(b.due ?? "9999-99-99"))
          : filtered;
        return (<>
        <section className="nox-panel">
          <h3>売掛（未回収）</h3>
          {arOff && <p style={{ ...t.sub, margin: "0 0 10px", lineHeight: 1.6 }} data-ar-collect-only="1">{AR_COLLECT_ONLY_NOTE}</p>}{/* ★決め 5（#38）: OFF の店は回収だけ */}
          {/* ★B2-b（裁定204・D37）: KPI 5 枚目「今月発生」（カード枚数増は裁定196 で許容済み） */}
          <div className="nox-repsum five">
            <div className="nox-rs"><div className="l">未回収残高</div><div className="v num">{yen(balance)}</div></div>
            <div className="nox-rs"><div className="l">今月回収</div><div className="v num">{yen(arMonth)}</div></div>
            <div className="nox-rs">
              <div className="l">今月発生</div>
              <div className="v num">{arNewMonth ? `${arNewMonth.n}件` : "—"}</div>
              {arNewMonth && <div className="l" style={{ marginTop: 2 }}>{yen(arNewMonth.sum)}</div>}
            </div>
            <div className="nox-rs"><div className="l">期限超過</div><div className="v num" style={overdue > 0 ? { color: "var(--bad)" } : undefined}>{overdue}件</div></div>
            <div className="nox-rs"><div className="l">未回収件数</div><div className="v num">{recvs.length}件</div></div>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <div className="nox-seg" style={{ display: "inline-flex" }}>
              {([["created", "新しい順"], ["due", "期日順"]] as const).map(([k, label]) => (
                <button key={k} className={arSort === k ? "on" : ""} onClick={() => setArSort(k)}>{label}</button>
              ))}
            </div>
            {/* ★B2-b（D40）: フィルタ（表示のみ・KPI は全件のまま） */}
            <div className="nox-seg" style={{ display: "inline-flex" }}>
              {([["all", "すべて"], ["overdue", "期限超過"], ["month", "今月発生"], ["partial", "一部回収"]] as const).map(([k, label]) => (
                <button key={k} className={arFilter === k ? "on" : ""} onClick={() => setArFilter(k)}>{label}</button>
              ))}
            </div>
          </div>
          {recvs.length === 0 ? (
            <p style={{ ...t.sub, margin: 0 }}>未回収の売掛はありません。</p>
          ) : shown.length === 0 ? (
            <p style={{ ...t.sub, margin: 0 }}>この条件に当てはまる売掛はありません。</p>
          ) : (
            <div>
              {shown.map((r) => {
                const remaining = remainOf(r);
                const dt = r.checks?.started_at ? bizDateOf(r.checks.started_at, cutoff) : "—";
                const isOver = !!r.due && r.due < today;
                // E5c: 区切り線flex行の手組みを .nox-listrow（G5 部品）へ。wrap/gap8/padding9 はローカル上書き。
                return (
                  <div key={r.id} className="nox-listrow" style={{ flexWrap: "wrap", gap: 8, padding: "9px 0" }}>
                    <span style={{ fontSize: 14, color: "var(--ink)", flex: "1 1 260px" }}>
                      {dt}
                      {r.checks?.seats?.name ? ` ・ ${r.checks.seats.name}` : ""}
                      {" ・ "}{r.customers?.name ?? "フリー"}
                      {r.casts?.name ? ` ・ 指名 ${r.casts.name}` : ""}
                      <span style={{ ...t.num, color: "var(--champ)", marginLeft: 8 }}>{yen(remaining)}</span>
                      {r.collected_amount > 0 && (
                        <span style={{ ...t.sub, fontSize: 14, marginLeft: 6 }}>（一部回収済 {yen(r.collected_amount)}）</span>
                      )}
                      {/* ★B2-b（D42）: 前回回収＝入金日・方法・金額（ar_collections の最新 1 件・表示のみ） */}
                      {lastCol[r.id] && (
                        <span style={{ ...t.sub, fontSize: 14, marginLeft: 6 }}>
                          前回回収 {lastCol[r.id].biz_date}・{METHOD_LABEL[lastCol[r.id].method] ?? lastCol[r.id].method}・{yen(lastCol[r.id].amount)}
                        </span>
                      )}
                      {/* E8-2 #12: 期日バッジ（超過は bad 色・タップで設定/変更モーダル） */}
                      <button type="button" style={{
                        ...btnLight, marginLeft: 8, padding: "2px 10px", fontSize: 14.5,
                        ...(isOver ? { border: "1px solid var(--bad-bd)", color: "var(--bad)", background: "var(--bad-bg)" } : {}), /* ★#80 */
                      }}
                        onClick={() => { setDuePick(r); setDueVal(r.due ?? ""); }}>
                        {r.due ? `期日 ${r.due}${isOver ? "（超過）" : ""}` : "期日を設定"}
                      </button>
                    </span>
                    {r.deduct_from_cast && mig0298On() ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }} data-ar-marked="1">
                        <span style={{ ...t.sub, fontSize: 14 }}>{arDeductLabelOf(r.deduct_period)}</span>{/* ★売掛の束（238）: 引く月 */}
                        <button style={btnLight} data-ar-unmark="1" onClick={() => unmarkDeductRecv(r)}>印を外す</button>
                        {/* ★売掛の束（Q4＝A）: 印のある売掛にも回収を入れられる（入れた分だけ天引きが減る） */}
                        <button style={btnLight} onClick={() => { setCollectPick(r); setCollectAmt(""); setCollectMethod("cash"); }}>
                          {r.collected_amount > 0 ? "追加回収" : "回収を登録"}
                        </button>
                      </div>
                    ) : r.deduct_from_cast ? (
                      <span style={{ ...t.sub, fontSize: 14 }}>次回給与で天引き予定</span>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {r.cast_id && castLiabilityOk && (
                          <label style={{ ...t.fieldLabel, fontSize: 14, display: "flex", alignItems: "center", gap: 4 }}>
                            <input type="checkbox" checked={!!consent[r.id]}
                              onChange={(e) => setConsent((s) => ({ ...s, [r.id]: e.target.checked }))} />
                            本人同意
                          </label>
                        )}
                        {r.cast_id && castLiabilityOk && (
                          <button style={btnLight} disabled={!consent[r.id]} data-ar-deduct="1"
                            title={!consent[r.id] ? "本人同意が未取得のため天引きできません（労基法・全額払い）" : mig0298On() ? CAST_LIABILITY_CONSENT_NOTE : ""}
                            onClick={() => markDeductRecv(r)}>給与天引き</button>
                        )}
                        {/* E8-2 #13: 回収はモーダル経由（部分回収・空欄=全額） */}
                        {/* ★裁定150（v2.1 D44）: 文言＝未回収は「回収を登録」・一部回収済みは「追加回収」（経路は同じ部分回収モーダル） */}
                        <button style={btnLight} onClick={() => { setCollectPick(r); setCollectAmt(""); setCollectMethod("cash"); }}>
                          {r.collected_amount > 0 ? "追加回収" : "回収を登録"}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p style={{ ...t.sub, fontSize: 14, marginTop: 8 }}>
            掛売は当日現金に計上せず売掛として分離。回収で現金へ振替えます（一部だけの回収も可）。
          </p>
        </section>

        {/* ★B2-b（裁定207・D47）: 回収履歴＝当月・自店・最新 30 件（ar_collections 読取のみ・書込経路なし）。
            顧客名は上の未回収一覧と同粒度（customers.name）。登録者＝created_by→users.name。 */}
        <section className="nox-panel">
          <h3>回収履歴（当月・最新30件）</h3>
          {colHist.length === 0 ? (
            <p style={{ ...t.sub, margin: 0 }}>当月の回収はまだありません。</p>
          ) : (
            <div className="nox-tablewrap plain">{/* ★裁定251（M1）: 横スクロール容器（plain＝panel 内なので枠なし） */}
            <table className="nox-table cardrows" style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 }}>{/* ★X-13-17（便 X-13d-1）: ≤899 はカード化（data-label） */}
              <thead>
                <tr>{["入金日", "方法", "金額", "顧客", "担当", "登録者"].map((h) => <th key={h} style={t.th}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {colHist.map((c) => (
                  <tr key={c.id}>
                    <td style={{ ...t.td, ...t.num }}>{c.biz_date}</td>
                    <td data-label="方法" style={t.td}>{METHOD_LABEL[c.method] ?? c.method}</td>
                    <td data-label="金額" style={{ ...t.td, ...t.num }}>{yen(c.amount)}</td>
                    <td data-label="顧客" style={t.td}>{c.customers?.name ?? "フリー"}</td>
                    <td data-label="担当" style={t.td}>{c.casts?.name ?? "—"}</td>
                    <td data-label="登録者" style={t.td}>{c.creator?.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          )}
          <p style={{ ...t.sub, fontSize: 14, marginTop: 8 }}>
            表示は当月（営業日）・最新 30 件。それ以前は売掛タブの各行「前回回収」と、締め済み日報の「回収現金」で確認できます。
          </p>
        </section>
        </>);
      })()}

      {/* E8-2 #13: 部分回収モーダル（残額表示・金額入力・空欄=全額・現金固定＝現行経路） */}
      {collectPick && (
        <Modal onClose={() => setCollectPick(null)}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>売掛の回収</h3>
          <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 10px" }}>
            {collectPick.customers?.name ?? "フリー"} ・ 残額 <b className="num" style={{ color: "var(--champ)" }}>{yen(remainOf(collectPick))}</b>
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <label style={{ ...t.fieldLabel, fontSize: 14 }}>回収額{" "}
              <MoneyInput value={collectAmt} onChange={(d) => setCollectAmt(d)} placeholder={`空欄＝全額（${remainOf(collectPick).toLocaleString()}）`}
                width={200} ariaLabel="回収額" />{/* ★M-155 ①: 金額は MoneyInput（上限は RPC と保存前の判定のまま） */}
            </label>
            {/* ★D45（mig0143）: 回収方法（receivable_collect の p_method＝既存引数・既定 cash）。card／other は理論在高に入らない */}
            <label style={{ ...t.fieldLabel, fontSize: 14 }}>回収方法{" "}
              <SegSelect value={collectMethod} onChange={(v) => setCollectMethod(v as "cash" | "card" | "other")} options={[["cash", "現金"], ["card", "カード"], ["other", "その他"]] as const} ariaLabel="回収方法" />{/* ★M-82 */}
            </label>
            <button style={btnDark} onClick={() => void submitCollect()}>
              {collectAmt === "" ? "全額を回収" : `${yen(Number(collectAmt) || 0)} を回収`}
            </button>
            <button style={btnLight} onClick={() => setCollectPick(null)}>キャンセル</button>
          </div>
          <p style={{ ...t.sub, fontSize: 14, margin: "8px 0 0" }}>
            一部回収では売掛は未回収のまま残り、残額が減ります。全額に達すると回収済みになります。
          </p>
          <p style={{ ...t.sub, fontSize: 14, margin: "4px 0 0" }}>
            カード・その他での回収は現金在高（ドロワー）に含まれません
          </p>
        </Modal>
      )}

      {/* E8-2 #12: 期日設定モーダル（receivable_set_due・空欄=クリア） */}
      {duePick && (
        <Modal onClose={() => setDuePick(null)}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>支払期日の設定</h3>
          <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 10px" }}>
            {duePick.customers?.name ?? "フリー"} ・ 残額 {yen(remainOf(duePick))}
          </p>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <DatePicker value={dueVal} onChange={setDueVal} ariaLabel="回収予定日" />{/* ★M-82 */}
            <button style={btnDark} onClick={() => void submitDue()}>{dueVal ? "設定する" : "期日をクリア"}</button>
            <button style={btnLight} onClick={() => setDuePick(null)}>キャンセル</button>
          </div>
        </Modal>
      )}

      {tab === "day" && (<>
      <section className="nox-panel">
        {/* 段L2: 当日ヘッダ＝営業日＋状態バッジ＋open 伝票警告＋締めボタン（モック .repstate）。
            ★状態は「その営業日の daily_reports 行があるか」だけで判定（締め RPC も確定値も非改変）。
            締めボタンは下の「締め」節へスクロールさせるのではなく、同じ closeDay をそのまま呼ぶ＝
            送る引数も経路も現行と1文字も変えていない。 */}
        <div className="nox-repstate">
          <span className="num" style={{ fontSize: 15, fontWeight: 700, color: "var(--v2-text)" }}>
            {bizDate}（{DOW[dowOf(bizDate)]}）
          </span>
          {/* ★C層③: flag on で解除中なら「解除中」（色は open 側＝訂正できる状態を示す）。flag off は従来の 2 値のまま */}
          <span className={`nox-stbadge ${closedReport ? (reopenFlag && isReopened(closedReport) ? "open" : "closed") : "open"}`}>
            {closedReport ? (reopenFlag && isReopened(closedReport) ? "解除中" : "締め済み") : "営業中・未締め"}
          </span>
          {reopenFlag && closedReport && isReopened(closedReport) && (
            <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>
              解除理由: {closedReport.reopen_reason ?? "—"}
              {closedReport.reopened_by ? `（${memberNames[closedReport.reopened_by] ?? "—"}）` : ""}
            </span>
          )}
          {/* ★B2-a（D8）: 「現在 HH:MM → 営業日」＝bizDateOf（純関数・cutoff は settings_json の値）の表示のみ */}
          {nowIso && (/* ★r3 418（12/9）: 時刻が入るまで（載る前）は時計の字を描かない */
          <span className="num" style={{ fontSize: 14.5, color: "var(--v2-muted)" }}>
            現在 {new Date(nowIso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })}
            {" → "}{bizDateOf(nowIso, cutoff).slice(5).replace("-", "/")} 営業日
          </span>
          )}
          {!closedReport && (preview?.open ?? 0) > 0 && (
            <div className="nox-repwarn" data-repwarn="1">{/* ★見やすさ 1 の後半（相談役 12/18 09:53 の 1）: 札の行の下に 16px の太字で 1 行（件数だけ）・説明の字は同じまま［？］の中へ（390 で 2 行に折れていた） */}
              <HelpQ label="締めの条件" row={{ left: <span>未会計の伝票 {preview?.open}件</span>, style: { gap: 6 } }}>締めるには全伝票の会計が必要{isManagerUp ? "（店長は強行も可）" : ""}</HelpQ>
            </div>
          )}
          {closedReport && closedReport.reclosed_count > 0 && (
            <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>再締め {closedReport.reclosed_count}回</span>
          )}
        </div>
        {/* ★裁定252（244 追補）: 最も重い実行ボタンは見出し行の左右分割から外し、独立した .nox-actions の行で中央に置く。
            見出し（営業日・状態バッジ・現在時刻・open 伝票警告）は不変・closeDay の経路も不変。 */}
        {isManagerUp && !closedReport && (
          <div className="nox-actions" style={{ marginTop: 8, marginBottom: 12 }}>
            <button style={btnDark} onClick={() => void closeDay()}>日報を締める</button>
            {closeErr && <div className="nox-alert" role="alert" style={{ marginTop: 8, width: "100%" }} data-close-err={closeErr.openN ?? "x"}>{closeErr.text}{closeErr.openN !== null && <>{"　"}<a href="/register" className="nox-link" style={{ fontWeight: 700 }}>未会計の伝票を見る</a></>}</div>}
          </div>
        )}

        {/* 段L2 ★唯一の新設: 当日暫定サマリ4カード。値は既存 preview state の再形だけ＝新規 SELECT ゼロ。
            「暫定」＝画面の集計。締めると売上・現金・組数・人数などはサーバの集計（daily_report_aggregate → daily_reports の列）が残る。
            新規・リピート・本指名・平均滞在などは daily_reports に列が無く、締めた日も開くたびに画面で数える（★便 4・相談役 12/16 3）。 */}
        {preview && (() => {
          // E8-2 #3: 当日 KPI 5枚（E8-5 先行分＝前日比・客単価に単価系カードを追補して完成形へ）。
          //   値はすべて preview / reports（取得済み）の再形＝新規 SELECT ゼロ・権威は締め時のサーバ再集計。
          const d = new Date(bizDate + "T00:00:00Z");
          d.setUTCDate(d.getUTCDate() - 1);
          const prevDate = d.toISOString().slice(0, 10);
          const prev = reports.find((r) => r.biz_date === prevDate) ?? dayRows[prevDate] ?? null; // ★297 (b): 一覧に無い前の日は別に読んだ行
          const prevSales = prev ? prev.cash + prev.card_gross + prev.uri + prev.other : null;
          const delta = prevSales != null && prevSales > 0
            ? Math.round(((cardSales - prevSales) / prevSales) * 100) : null; // ★下書き 12/8（食い違い 291）: 前日比はカードに出す売上で
          const perGuest = preview.guests > 0 ? Math.round(previewSales / preview.guests) : null;
          const perSlip = preview.slips > 0 ? Math.round(previewSales / preview.slips) : null;
          return (
          <div className="nox-repsum five">
            <div className="nox-rs">
              {/* ★下書き 12/8（食い違い 291 案 A）: 締め済みで解除中でない日＝「売上（締めた値）」と日報の行の値。違えば差を 1 行（検査 c201(3-1) は「売上（暫定）」の札から数えるので、締めた値の札を前に置く） */}
              {closedFixSales != null ? <div className="l">売上（締めた値）</div> : <div className="l">売上（暫定）</div>}<div className="v num">{yen(cardSales)}</div>
              {closedFixSales != null && closedFixSales !== previewSales && (
                <div className="l" style={{ marginTop: 2, color: "var(--bad)" }}>締めた後の会計・取消で {yen(Math.abs(previewSales - closedFixSales))} 違います</div>
              )}
              {delta != null && (
                <div className="l" style={{ marginTop: 2, color: delta >= 0 ? "var(--ok)" : "var(--bad)" }}>
                  前日比 {delta >= 0 ? "+" : ""}{delta}%
                </div>
              )}
            </div>
            {/* ★M-139（2026-11-11 相談役）: 主要な数字＝売上・現金・組数・人数・未会計をカードで先頭（客単価・カードほかは下の「内訳」） */}
            <div className="nox-rs"><div className="l">現金</div><div className="v num">{yen(preview.cash)}</div></div>
            <div className="nox-rs"><div className="l">組数</div><div className="v num">{preview.slips}組</div>{perSlip != null && <div className="l" style={{ marginTop: 2 }}>組単価 {yen(perSlip)}</div>}</div>
            <div className="nox-rs"><div className="l">人数</div><div className="v num">{preview.guests}名</div>{perGuest != null && <div className="l" style={{ marginTop: 2 }}>客単価 {yen(perGuest)}</div>}</div>
            <div className="nox-rs" data-rep-open={String(preview.open)}><div className="l">未会計</div><div className="v num" style={preview.open > 0 ? { color: "var(--bad)" } : undefined}>{preview.open}件</div></div>
          </div>
          );
        })()}

        {/* ★B2-a（裁定202/203/204・D12/D14/D15）: 追加 KPI 行＝売掛 本日発生／未処理の入出金（日払い・送り代）／取消・返金（owner）。
            値は loadDayExtras の件数＋合計のみ（締めの集計式・RPC は不触）。立替は器なし＝対象外と注記（裁定203）。 */}
        {isManagerUp && ((arNew && !arOff) || pending) && (
          <div className={`nox-repsum${isOwner ? "" : " three"}`} data-repsum-extra="1">{/* ★便 GV-D #2: 列数は class（390 は 2 列＝見出しが切れない） */}
            {!arOff && (/* ★便 D M-98: 売掛を使わない店は「売掛 本日発生」を出さない */
            <div className="nox-rs">
              <div className="l">売掛 本日発生</div>
              <div className="v num">{arNew ? `${arNew.n}件` : "—"}</div>
              {arNew && <div className="l" style={{ marginTop: 2 }}>{yen(arNew.sum)}</div>}
            </div>)}
            <div className="nox-rs">
              <div className="l">日払い（前借り）未処理</div>
              <div className="v num">{pending ? `${pending.advN}件` : "—"}</div>
              {pending && <div className="l" style={{ marginTop: 2 }}>{yen(pending.advSum)}</div>}
            </div>
            <div className="nox-rs">
              <div className="l">送り代 未処理</div>
              <div className="v num">{pending ? `${pending.trN}件` : "—"}</div>
              {pending && <div className="l" style={{ marginTop: 2 }}>{yen(pending.trSum)}・立替は対象外</div>}
            </div>
            {isOwner && (
              <div className="nox-rs">
                <div className="l">取消・返金（監査ログ）</div>
                <div className="v num">
                  {cancelCount == null ? "—" : `${cancelCount}件`}
                </div>
                <div className="l" style={{ marginTop: 2 }}>
                  <a href="/audit" className="nox-link">操作履歴を見る</a>
                </div>
              </div>
            )}
          </div>
        )}

        {/* E8-2 #1: 売上内訳＝決済ドーナツ＋カテゴリ5バー（preview の再形のみ・表示専用） */}
        {preview && previewSales > 0 && (() => {
          const pays: Array<[string, number, string]> = [
            ["現金", preview.cash, "var(--gold)"], ["カード", preview.card, "var(--gold2)"],
            ["売掛", preview.uri, "var(--ok)"], ["その他", preview.other, "var(--sub)"],
          ];
          const paysTotal = pays.reduce((a, [, v]) => a + v, 0);
          // ドーナツ＝stroke-dasharray の区間塗り（r=15.9155 で円周≒100）
          let acc = 0;
          const segs = pays.filter(([, v]) => v > 0).map(([label, v, color]) => {
            const pct = (v / paysTotal) * 100;
            const seg = { label, v, color, pct, offset: acc };
            acc += pct;
            return seg;
          });
          // ★裁定149（v2.1 D21）: 表示はモックの5分類へ＝「シャンパン・ボトル」は champ＋bottle の**表示合算のみ**
          //   （kindSums の集計式は不変）。「指名・同伴」は kind に同伴の区別が無いため「指名・その他」据え置き。
          const cats: Array<[string, number]> = [
            ["セット・延長", preview.kindSums.time], ["ドリンク", preview.kindSums.drink],
            ["シャンパン・ボトル", preview.kindSums.champ + preview.kindSums.bottle],
            ["指名・その他", preview.kindSums.other],
          ];
          const catMax = Math.max(...cats.map(([, v]) => v), 1);
          return (
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", alignItems: "center", margin: "4px 0 14px" }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <svg width="96" height="96" viewBox="0 0 42 42" role="img" aria-label="決済構成">
                  <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--card2)" strokeWidth="6" />
                  {segs.map((s) => (
                    <circle key={s.label} cx="21" cy="21" r="15.9155" fill="none" stroke={s.color} strokeWidth="6"
                      strokeDasharray={`${s.pct} ${100 - s.pct}`} strokeDashoffset={25 - s.offset} />
                  ))}
                </svg>
                <div style={{ fontSize: 14.5, display: "grid", gap: 2 }}>
                  {segs.map((s) => (
                    <span key={s.label} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <i style={{ width: 8, height: 8, borderRadius: 2, background: s.color, display: "inline-block" }} />
                      <span style={{ color: "var(--sub)" }}>{s.label}</span>
                      <b className="num" style={{ color: "var(--ink)" }}>{Math.round(s.pct)}%</b>
                    </span>
                  ))}
                </div>
              </div>
              <div style={{ flex: "1 1 260px", minWidth: 240 }}>
                {cats.map(([label, v]) => (
                  <div key={label} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: 14, color: "var(--sub)", width: 86 }}>{label}</span>
                    <div style={{ flex: 1, height: 10, background: "var(--card2)", borderRadius: 5, overflow: "hidden" }}>
                      <div style={{ width: `${Math.round((v / catMax) * 100)}%`, height: "100%", background: "var(--gold)" }} />
                    </div>
                    <span className="num" style={{ fontSize: 14.5, width: 84, textAlign: "right", color: "var(--ink)" }}>{yen(v)}</span>
                  </div>
                ))}
                <p style={{ ...t.sub, fontSize: 14.5, margin: "2px 0 0" }}>カテゴリ別は明細（サ料前）・決済構成は入金額の比率です。{mig0210On() ? `${FIRST_VISIT_ALL_IN_NOTE}（サ料前ではありません）。` : ""}</p>
              </div>
            </div>
          );
        })()}

        {/* E8-2 #2: 営業サマリー8指標（新規/リピート/本指名/同伴/ボトル開栓/平均滞在/出勤キャスト/値引き） */}
        {preview && (
          <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 14, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: "6px 14px" }}>
            {([
              ["新規", preview.newCust === null ? "—" : `${preview.newCust}人`],
              ["リピート", preview.repeatCust === null ? "—" : `${preview.repeatCust}人`],
              ...(preview.noCustGroups > 0 ? [["お客様なし", `${preview.noCustGroups}組`]] as [string, string][] : []),
              ["本指名", `${preview.hon}組`],
              ["同伴", `${preview.dohan}組`],
              ["ボトル開栓", `${preview.bottlesOpened}本`],
              ["平均滞在", preview.avgStayMin != null ? `${preview.avgStayMin}分` : "—"],
              ["出勤キャスト", `${preview.workedCasts}名`],
              ["値引き", preview.discount > 0 ? `−${yen(preview.discount)}` : "—"],
              ...(rules0175On() ? [["割引（スタッフ即時）", (preview.staffDirect ?? 0) > 0 ? `−${yen(preview.staffDirect ?? 0)}` : "—"], ["キャスト入金", (preview.castPaid ?? 0) > 0 ? `${yen(preview.castPaid ?? 0)}（締めで確認）` : "—"]] as const : []), // ★追補 2（裁定420／421 候補）: フラグ true のときだけ出る内訳行
            ] as const).map(([l, v]) => (
              <span key={l} style={{ fontSize: 14 }}>
                <span style={{ color: "var(--sub)", fontSize: 14 }}>{l}</span><br />
                <b className="num" style={{ color: "var(--ink)", fontSize: 14 }}>{v}</b>
              </span>
            ))}
            <p style={{ ...t.sub, fontSize: 14.5, gridColumn: "1 / -1", margin: 0 }} data-report-nr-q="1"><HelpQ spot="report.new_repeat" /></p>{/* ★便 4（相談役 12/16 D）: 門 18a の後に古くなった注（組で数える）を消し［？］NX-0538 へ */}
          </div>
        )}

        <h3>
          プレビュー（いまの見込み）{/* ★便 4（相談役 12/16 3）: 「確定値は締めのときに計算し直します」を消した（新規・リピート等は締めで数え直す作りが無い＝開くたびに数える） */}
        </h3>
        <div className="nox-rep-prevhead" style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }} data-report-prevhead="1">{/* ★M-112（2026-11-06・便 F）: 375 幅はラベル（nowrap）＋ピッカー／営業日切替／営業時間を縦積み 3 行に（globals.css） */}
          <span className="lbl" style={{ fontSize: 14, color: "var(--v2-text)", whiteSpace: "nowrap" }}>営業日</span>
          <DatePicker value={bizDate} onChange={(d) => void pickBizDate(d)} ariaLabel="営業日" />{/* ★297 (b) */}{/* ★M-82 */}
          {/* ★裁定150（v2.1 D7）: 「区切り」→モック語「営業日切替 翌HH:MM」（値は settings_json.biz_cutoff_hm のまま） */}
          <span className="sw" style={{ ...t.sub, fontSize: 14 }}>営業日切替 翌{cutoff}（範囲: 当日{cutoff}〜翌日{cutoff}）</span>
          {/* ★B2-a（裁定205・D6）: 表示中営業日の曜日の営業時間（store_business_hours・行が無い店は非表示） */}
          {(() => {
            const bh = bizHours.find((h) => h.dow === dowOf(bizDate));
            if (!bh) return null;
            return (
              <span className="bh" style={{ ...t.sub, fontSize: 14 }}>
                {bh.is_closed || !bh.open_hm || !bh.close_hm
                  ? "定休日"
                  : `営業時間 ${hmLabelOf(bh.open_hm)}〜${fmtCloseHm(bh.open_hm, bh.close_hm)}`}
              </span>
            );
          })()}
        </div>
        {preview && (
          <div className="nox-repdetail" data-report-kpiband="1" data-report-detail="1">{/* ★M-139（2026-11-11）: 内訳＝別のブロック（2 列の行・項目名と数字を近く・数字は右寄せ・横スクロールなし） */}{/* ★裁定251（M1）: 横スクロール容器（plain＝panel 内なので枠なし）・★裁定252（M9）: nw＝th／td nowrap・★M-112: 480px 以下は横スクロールでなく 4 列×段に折る（globals.css） */}
          <h4 className="nox-repdetail-h">内訳</h4>
          <dl className="nox-repdetail-list">
                {([
                  ["伝票", preview.slips], ["組客数", preview.guests], ["同伴", preview.dohan], ["未会計", preview.open],
                  ["現金", yen(preview.cash)], ["カード", yen(preview.card)], ["カード決済手数料（店負担・経費）", yen(preview.cardTax)], ["手数料（お客様負担）", yen(preview.payFee)], /* ★便 P173（裁定393 追補1）: 併存＝ラベルで区別 */
                  ["売掛", yen(preview.uri)], ["その他", yen(preview.other)], ["ドリンク/シャンパン売上", yen(preview.drink)],
                  ["セット・延長・指名", yen(preview.upper)], ["商品", yen(preview.products)], /* ★便 P173（裁定391）: 2 分類 */
                ] as [string, string | number][]).map(([label, v]) => (
                  <div key={label} className="row"><dt>{label}</dt><dd className="num">{v}</dd></div>
                ))}
          </dl>
          </div>
        )}
        {preview && <div style={{ margin: "6px 0 0" }} data-report-note-tip="1"><HelpQ label="手数料の説明" row={{ style: { justifyContent: "flex-end" } }}>カード決済手数料（店負担）は店舗設定の率で算出した経費の見込み。手数料（お客様負担）は入金時に伝票へ立てた行の合計（キャスト売上には含めません）。</HelpQ></div>}{/* ★見やすさ 1（相談役 12/18 04:15 の 5）: 表の下の小さい注は［？］へ（字は同じ） */}{/* ★裁定252（M9）: 短縮したラベルの注記 */}
      </section>

      {/* 締めは manager 以上のみ（RPC 側も owner/manager 強制＝二重）・★便 P173（裁定389）: ON のキャストも通常の締め */}
      {(isManagerUp || staffPerm.close || castClose) && (/* ★夜便 2 2026-11-20（相談役 §8-1）: 締めの許可があるスタッフにも締めの欄（★0223＝2026-11-27 適用で daily_report_close がスタッフを通す・前の「関数は前から通す」は誤りだった）。差異の承認と再締めの出し分けは canClose のまま */
        <>
        {/* ★B4-3（DP-R 監査の欠落解消）: モック nox-daily-report の「営業サマリー」カード。
            ★新規取得はゼロ＝すべて既存 Preview の再形（newCust/repeatCust/hon/dohan/bottlesOpened/
              avgStayMin/workedCasts/discount は E8-2 #2 で既に集計済み）。
            ★モックの「延長率」「新規キープ本数」「場内本数」は**この画面の集計に無い**＝出さない（教訓25）。 */}
        {preview && (
        <section className="nox-panel">
          <h3>営業サマリー</h3>
          <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "-4px 0 10px" }}>店舗運営とキャスト実績（{bizDate}・締め前のライブ集計）</p>
          <div className="nox-repsum" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
            <div className="nox-rs"><div className="l">新規客</div><div className="v num">{preview.newCust === null ? "—" : <>{preview.newCust}<small>人</small></>}</div></div>
            <div className="nox-rs"><div className="l">リピート客</div><div className="v num">{preview.repeatCust === null ? "—" : <>{preview.repeatCust}<small>人</small></>}</div></div>
            <div className="nox-rs"><div className="l">本指名</div><div className="v num">{preview.hon}<small>組</small></div></div>
            <div className="nox-rs"><div className="l">同伴</div><div className="v num">{preview.dohan}<small>組</small></div></div>
            <div className="nox-rs"><div className="l">ボトル開栓</div><div className="v num">{preview.bottlesOpened}<small>本</small></div></div>
            <div className="nox-rs">
              <div className="l">平均滞在</div>
              <div className="v num">{preview.avgStayMin == null ? "—" : `${preview.avgStayMin}`}<small>分</small></div>
            </div>
            <div className="nox-rs"><div className="l">出勤キャスト</div><div className="v num">{preview.workedCasts}<small>名</small></div></div>
            <div className="nox-rs">
              <div className="l">値引き</div>
              <div className="v num" style={preview.discount > 0 ? { color: "var(--bad)" } : undefined}>{yen(preview.discount)}</div>
            </div>
          </div>
          <p style={{ fontSize: 14.5, color: "var(--v2-muted)", margin: "8px 0 0", lineHeight: 1.7 }} data-report-nr-q="2"><HelpQ spot="report.new_repeat" /></p>{/* ★便 4（相談役 12/16 D）: 門 18a の後に古くなった注（組で数える・締めで計算し直す＝その作りは無い）を消し［？］NX-0538 へ */}
        </section>
        )}

        {/* ★B4-3: モックの「現金照合」カード。★下の締めフォームと**同じ値の内訳表示**＝
            state も入力欄も増やさない（レジ内予定額の式は締めチェックと同一の1本）。 */}
        {preview && (
        <section className="nox-panel">
          <h3>現金照合</h3>
          <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "-4px 0 10px" }}>レジ内の現金と帳簿残高を照合（金額は下の「締め」の入力に連動します）</p>
          {(() => {
            const expected = cashFloat + preview.cash + preview.arCollectedToday - expense - payout - preview.refCashToday; // ★0235（#29）: 締めの関数と同じ式
            const diffLive = counted === "" ? null : Number(counted) - expected;
            return (
              <>
                <div className="nox-listrow"><span style={{ flex: 1 }}>釣銭準備金</span><b className="num">{yen(cashFloat)}</b></div>
                <div className="nox-listrow"><span style={{ flex: 1 }}>現金売上</span><b className="num" style={{ color: "var(--ok)" }}>＋ {yen(preview.cash)}</b></div>
                <div className="nox-listrow"><span style={{ flex: 1 }}>売掛の回収（現金）</span><b className="num" style={{ color: "var(--ok)" }}>＋ {yen(preview.arCollectedToday)}</b></div>
                {/* ★D45（mig0143）: カード回収／その他回収は在高外（レジ内予定額に入れない・締め前＝当日 ar_collections の再集計） */}
                <div className="nox-listrow"><span style={{ flex: 1, color: "var(--sub)" }}>カード回収（在高外）</span><b className="num" style={{ color: "var(--sub)" }}>{yen(preview.arCollectedCardToday)}</b></div>
                <div className="nox-listrow"><span style={{ flex: 1, color: "var(--sub)" }}>その他回収（在高外）</span><b className="num" style={{ color: "var(--sub)" }}>{yen(preview.arCollectedOtherToday)}</b></div>
                <div className="nox-listrow"><span style={{ flex: 1 }}>諸経費</span><b className="num" style={{ color: "var(--bad)" }}>− {yen(expense)}</b></div>
                <div className="nox-listrow"><span style={{ flex: 1 }}>現金支払（送り・日払い等）</span><b className="num" style={{ color: "var(--bad)" }}>− {yen(payout)}</b></div>
                {preview.refCashToday > 0 && <div className="nox-listrow" data-ref-cash="1"><span style={{ flex: 1 }}>紹介料（現金払い）</span><b className="num" style={{ color: "var(--bad)" }}>− {yen(preview.refCashToday)}</b></div>}{/* ★0235（#29）: 当日現金で払った紹介料（渡した額） */}
                <div className="nox-listrow" style={{ borderTop: "1px solid var(--line)" }}>
                  <span style={{ flex: 1, fontWeight: 800 }}>レジ内予定額</span><b className="num" style={{ fontSize: 15 }}>{yen(expected)}</b>
                </div>
                <div className="nox-listrow">
                  <span style={{ flex: 1 }}>実査現金（数えた現金）</span>
                  <b className="num">{counted === "" ? "未入力" : yen(Number(counted))}</b>
                </div>
                <div className="nox-listrow">
                  <span style={{ flex: 1, fontWeight: 800 }}>実査差異</span>
                  <b className="num" style={{ fontSize: 15, color: diffLive == null ? "var(--sub)" : diffLive === 0 ? "var(--ok)" : "var(--bad)" }}>
                    {diffLive == null ? "—" : diffLive === 0 ? "±0" : `${diffLive > 0 ? "+" : "−"}${yen(Math.abs(diffLive))}`}
                  </b>
                </div>
              </>
            );
          })()}
        </section>
        )}

        {/* ★B4-3: モックの「売上ランキング（キャスト別）」。★この画面はキャスト別売上を**取得していない**
            （checks / payments / check_lines / bottle_keeps / attendance / ar_collections のみ）。
            器だけ置き、実データのある「分析」画面へ送る＝ここで新しい集計を作らない（教訓25）。 */}
        {isManagerUp && (/* ★食い違い 349: 分析はオーナーと店長だけ＝入れない人には節（分析へのリンク）を出さない */
        <section className="nox-panel">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h3 style={{ margin: 0 }}>売上ランキング（キャスト別）</h3>
          </div>
          <p style={{ fontSize: 14.5, color: "var(--v2-muted)", margin: "8px 0 0", lineHeight: 1.8 }}>
            この画面ではキャスト別の売上を集計していません。
            <a href="/analytics" className="nox-link">分析</a>の「売上貢献ランキング」でご確認ください。
          </p>
        </section>
        )}

        {/* ★裁定196（D49）: 締め確認 3 項目を「締め」直上の独立した節へ寄せる（モーダル化しない・判定式は不変）。 */}
        <section className="nox-panel">
          <h3>締め確認</h3>
          {/* E8-2 #6: 締めチェック縮小版3項目（既存データのみ・新規取得ゼロ・ボトル期限は後送り裁定どおり） */}
          {preview && (() => {
            const paysSum = preview.cash + preview.card + preview.uri + preview.other;
            const payMatch = paysSum === preview.closedTotal;
            const expected = cashFloat + preview.cash + preview.arCollectedToday - expense - payout - preview.refCashToday; // ★0235（#29）: 締めの関数と同じ式
            const diffLive = counted === "" ? null : Number(counted) - expected;
            const items: Array<[boolean | null, string]> = [
              [preview.open === 0, preview.open === 0 ? "未会計 0 件" : `未会計 ${preview.open} 件（全伝票の会計が必要${isManagerUp ? "・店長は強行も可" : ""}）`],
              [payMatch, payMatch ? "決済一致（入金合計＝伝票合計）" : `決済不一致（入金 ${yen(paysSum)} ≠ 伝票 ${yen(preview.closedTotal)}）`],
              [diffLive == null ? null : diffLive === 0,
                diffLive == null ? "実査 未入力（入力すると差をここに表示）"
                  : diffLive === 0 ? "実査差異 ±0" : `実査差異 ${diffLive > 0 ? "+" : "−"}${yen(Math.abs(diffLive))}`],
            ];
            return (
              <div style={{ display: "grid", gap: 4, marginBottom: 10 }}>
                {items.map(([ok, label], i) => (
                  <span key={i} style={{ fontSize: 14.5, display: "inline-flex", alignItems: "center", gap: 7 }}>
                    <span style={{
                      width: 16, height: 16, borderRadius: 8, display: "inline-flex", alignItems: "center", justifyContent: "center",
                      fontSize: 14.5, fontWeight: 800,
                      background: ok === null ? "var(--card2)" : ok ? "rgba(119,186,131,.18)" : "var(--bad-bg)",
                      color: ok === null ? "var(--sub)" : ok ? "var(--ok)" : "var(--bad)",
                    }}>{ok === null ? "—" : ok ? "✓" : "!"}</span>
                    <span style={{ color: ok === false ? "var(--bad)" : "var(--ink)" }}>{label}</span>
                  </span>
                ))}
                {/* ★裁定196（D49）: 不可メッセージ＝未会計が残り「強行」オフのときだけ（判定は close RPC 側と同じ open 件数） */}
                {preview.open > 0 && !closedReport && (
                  <span style={{ fontSize: 14, color: "var(--bad)" }}>
                    未会計が残っているため締められません{isManagerUp ? "（店長・オーナーは「締め確定」の窓から未会計のまま締められます）" : ""}
                  </span>
                )}
              </div>
            );
          })()}
        </section>

        <section className="nox-panel" ref={closeRef}>
          <h3>{recloseTarget ? "再締め" : "締め"}（{bizDate}）</h3>
          {/* ★#70: 解除中（flag on）／締め済み（flag off）の日は「再締め」＝締め欄の値で daily_report_reclose。値は選択時に日報から写してある */}
          {recloseTarget && (
            <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "0 0 8px" }}>
              {reopenFlag ? "解除中の日報です。" : "締め済みの日報です。"}下の値で再締め（再集計）します。値は現在の日報から写しています。
            </p>
          )}
          {closedReport && reopenFlag && !recloseTarget && (
            <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "0 0 8px" }}>
              この営業日は締め済みです。訂正するには下の表の「解除」で締めを解除してください（解除中のみ再締めできます）。
            </p>
          )}
          {/* E8-2 #4: 現金照合パネル＝レジ内予定額の内訳を締め前にライブ表示（式は確定側の実査差異と同じ） */}
          {preview && (() => {
            const expected = cashFloat + preview.cash + preview.arCollectedToday - expense - payout - preview.refCashToday; // ★0235（#29）: 締めの関数と同じ式
            const diffLive = counted === "" ? null : Number(counted) - expected;
            return (
              <div className="nox-inset" data-close-expected="1" style={{ padding: "12px 16px", marginBottom: 12, fontSize: 14 }}>{/* ★便 GV-C C-11（GV-54）: 予定額は見出し級・式は 1 段大きく・差額 ¥± は予定額の横 */}
                <span style={{ fontSize: 14, color: "var(--sub)" }}>レジ内 現金予定額（ライブ）</span>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "baseline", marginTop: 4 }}>
                  <b className="num" style={{ fontSize: 28, color: "var(--ink)" }}>{yen(expected)}</b>
                  {diffLive != null && (
                    <b className="num" data-close-diff="1" style={{ fontSize: 18, color: diffLive === 0 ? "var(--ok)" : "var(--bad)" }}>
                      差額 {diffLive === 0 ? "¥±0" : `${diffLive > 0 ? "+" : "−"}${yen(Math.abs(diffLive))}`}
                    </b>
                  )}
                </div>
                <div style={{ marginTop: 4 }}>
                  <span style={{ color: "var(--sub)", fontSize: 14.5 }}>
                    ＝ 釣銭 {yen(cashFloat)} ＋ 現金売上 {yen(preview.cash)} ＋ 回収現金 {yen(preview.arCollectedToday)}
                    − 諸経費 {yen(expense)} − 現金支払 {yen(payout)}{preview.refCashToday > 0 && <> − 紹介料（現金払い） {yen(preview.refCashToday)}</>}
                  </span>
                </div>
              </div>
            );
          })()}
          {/* ★便 GV-C C-11（GV-54）: 4 欄＝¥ 接頭＋3 桁区切り・ラベル上入力下の 2×2（スマホ 1 列＝.nox-close4）。送る値は従来どおり数値（実査は空＝null） */}
          <div className="nox-close4" data-close-grid="1">
            <YenField label="諸経費" value={String(expense)} onChange={(v) => setExpense(Number(v || 0))} inputRef={expenseRef} />
            <label className="nox-yenfield" data-payout-readonly="1">{/* ★便 X13-G W-24 ①: 手入力しない＝下の内訳の合計＋その他の現金支払 */}
              <span className="l">現金支払（送り・日払い等）</span>
              <span className="f"><span className="pre">¥</span><input value={payout.toLocaleString("ja-JP")} readOnly tabIndex={-1} aria-label="現金支払（送り・日払い等）・内訳の合計" style={{ background: "var(--panel2, transparent)", cursor: "default" }} /></span>
            </label>
            <YenField label="釣銭準備金" value={String(cashFloat)} onChange={(v) => setCashFloat(Number(v || 0))} />
            <YenField label="実査（数えた現金）" value={counted} onChange={(v) => setCounted(v)} placeholder="未入力可" />
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
            {/* E8-2 #5: 金種カウンタ（合計を実査へ反映＝入力補助・DB は counted_cash 1列のまま） */}
            <button type="button" style={btnLight} onClick={() => setDenomOpen(true)}>金種で数える</button>
            <input placeholder="メモ" value={note} onChange={(e) => setNote(e.target.value)} style={{ ...input, width: 180 }} />
          </div>
          {/* ★裁定414（S-4 ②）: 諸経費の内訳＝「送迎費（店負担）」（mode='store' の当日分・W-24 と同じ型・値が無ければ行を出さない）。諸経費の欄が内訳より小さければ 1 行で知らせる（締めは止めない） */}
          {okuriStoreSum > 0 && (
            <div className="nox-inset nox-payoutbd" data-expense-bd="1" style={{ padding: "8px 12px", marginTop: 8, fontSize: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", color: "var(--sub)", marginBottom: 4 }}>
                <span style={{ fontWeight: 800, color: "var(--champ)" }}>諸経費の内訳（{bizDate}）</span>
                <span>送迎費 <b className="num" data-expense-okuri="1" style={{ color: "var(--v2-text)" }}>¥{okuriStoreSum.toLocaleString()}</b></span>
              </div>
              <div className="nox-payoutrow" data-payout-row="okuriStore">
                <span className="nm">{OKURI_ROW_LABEL.expense}</span>
                <span className="num amt">¥{okuriStoreSum.toLocaleString()}</span>
                <span className="nox-payoutrow-sp" />
              </div>
              {expense < okuriStoreSum && <div data-expense-diff="1" style={{ marginTop: 4, fontSize: 14, color: "var(--gold2)", fontWeight: 700 }}>諸経費 ¥{expense.toLocaleString()} に送迎費（店負担）¥{okuriStoreSum.toLocaleString()} が含まれていません</div>}
            </div>
          )}
          {/* ★裁定311-④（便 Y-4）→★便 X13-G W-24: 現金支払の内訳＝送り実費／前借り／日払い／給与支払（現金）＋その他の現金支払（唯一の手入力）。
               各行＝名称｜金額（押すとその日の明細）｜＋ 発行（日払い・前借り＝キャスト詳細と同じ部品／送り実費＝今日タブと同じダイアログ）。締め確定後は発行・入力なし（解除のある店は解除後に可） */}
          {payoutParts && (() => {
            const locked = !!closedReport && !recloseTarget;
            const total = cashPayoutWithOtherOf(payoutParts, otherPay);
            const diffLine = manualPayoutDiffLineOf(closedReport?.cash_payout, total);
            // ★食い違い 76: 「＋ 発行」は押して通る人だけ＝日払い・前借りはオーナーと店長（関数が owner／manager 自店だけを通す）・送りは送りを記録できる人（締めの欄の窓と同じ okuriCanRecordOf）
            const okuriRecOk = okuriCanRecordOf({ isManagerUp, staffCanShift: !isCast && staffPerm.shift, mig0201uOn: mig0201uOn() });
            const issueOf = (k: keyof CashPayoutParts): PayoutIssueKind | null => (k === "daily" ? (isManagerUp ? "daily" : null) : k === "advance" ? (isManagerUp ? "advance" : null) : k === "okuri" && okuriActualStore && okuriRecOk ? "okuri" : null);
            return (
              <div className="nox-inset nox-payoutbd" data-payout-bd="1" style={{ padding: "8px 12px", marginTop: 8, fontSize: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", color: "var(--sub)", marginBottom: 4 }}>
                  <span style={{ fontWeight: 800, color: "var(--champ)" }}>現金支払の内訳（{bizDate}）</span>
                  <span>合計 <b className="num" data-payout-total="1" style={{ color: "var(--v2-text)" }}>¥{total.toLocaleString()}</b></span>
                </div>
                {cashPayoutRowsOf(payoutParts).filter((r) => r.key !== "okuri" || okuriCashOf(okuriMode)).map((r) => { /* ★裁定414 追補: 送りの行は実費立替（タクシー代の立替）の店だけ＝定額徴収・店負担・なしの店には出さない */
                  const ik = issueOf(r.key);
                  return (
                    <div key={r.key} className="nox-payoutrow" data-payout-row={r.key}>
                      <span className="nm">{r.label}</span>
                      <button type="button" className="nox-link num amt" data-payout-amt={r.key} onClick={() => setPayoutDetail(r.key)} style={{ color: r.amount ? undefined : "var(--sub)" }}>¥{r.amount.toLocaleString()}</button>
                      {!locked && ik ? <button type="button" className="nox-rowbtn" data-payout-issue={r.key} onClick={() => setIssueKind(ik)}>{r.key === "okuri" ? "＋ 記録" /* ★裁定414: 送りは「記録」 */ : "＋ 発行"}</button> : <span className="nox-payoutrow-sp" />}
                    </div>
                  );
                })}
                <div className="nox-payoutrow nox-payoutrow--other" data-payout-row="other">
                  <span className="nm">その他の現金支払</span>
                  <span className="amt"><MoneyInput value={otherPay > 0 ? String(otherPay) : ""} onChange={(v) => setOtherPay(Number(String(v).replace(/[^0-9]/g, "") || 0))} disabled={locked} placeholder="0" ariaLabel="その他の現金支払の金額" /></span>
                  <input className="nox-input" value={otherMemo} onChange={(e) => setOtherMemo(e.target.value)} disabled={locked} maxLength={60}
                    placeholder={otherPay > 0 ? "メモ（必須）例: 備品の立替" : "メモ"} aria-label="その他の現金支払のメモ" data-payout-other-memo="1"
                    style={otherPayoutMemoMissing(otherPay, otherMemo) ? { borderColor: "var(--bad)" } : undefined} />
                </div>
                {diffLine && <div data-payout-diff="1" style={{ marginTop: 4, fontSize: 14, color: "var(--gold2)", fontWeight: 700 }}>{diffLine}（内訳の合計で締めます）</div>}
                {locked && <div style={{ marginTop: 4, fontSize: 14.5, color: "var(--sub)" }}>締め確定済みのため、発行と入力はできません{reopenFlag ? "（表の「解除」で解除すると再締めの前に直せます）" : ""}。</div>}
              </div>
            );
          })()}
          {/* ★裁定252（244 追補）: 締め確定／再締め＝入力行から外して独立した .nox-actions の行で中央（入力欄・強行チェックの位置は不変） */}
          {preview && preview.open > 0 && !(closedReport && !recloseTarget) && (/* ★2026-11-18 夜 2（相談役 ①）: 押す前から理由を 1 行 */
            <p data-close-reason="open" style={{ margin: "10px 0 0", textAlign: "center", fontSize: 14.5, fontWeight: 700, color: "var(--bad)" }}>{closeBlockedLineOf(preview.open)}</p>
          )}
          <div className="nox-actions" style={{ marginTop: 10 }}>
            {recloseTarget
              ? <button style={btnDark} onClick={() => void recloseFromForm(recloseTarget.id)}>再締め</button>
              : <button style={t.btnPrimary56} data-close-submit="1" onClick={() => void closeDay()} disabled={!!closedReport && reopenFlag} /* ★便 GV-C C-11（GV-54）: 375 の主ボタン規格 */
                  title={closedReport && reopenFlag ? "締め済み（表の「解除」で解除すると再締めできます）" : undefined}>締め確定</button>}
          </div>
          {!isManagerUp && closeErr && (/* ★相談役 11/26 の夜便 N の N6 b（#28）: 締めの失敗の文は店長以上の段（見出しの下）にしか出ず、スタッフの「締め確定」では黙っていた＝ここにも出す */
            <div data-close-err-staff={closeErr.openN ?? "x"}><Message kind="error" style={{ marginTop: 8 }}>{closeErr.text}</Message></div>
          )}
        </section>
        </>
      )}

      {closeGuard && (/* ★2026-11-18 夜 2（相談役 ①）: 締められない理由の窓（中央）＝未会計の件数・実査の未入力。強行は店長・オーナーだけ */
        <Modal onClose={() => setCloseGuard(null)} maxWidth={440} variant="dialog">
          <div className="nox-modalhead"><h3 style={{ margin: 0, fontSize: 16 }} data-close-guard-title="1">{closeGuardTitleOf(closeGuard, isManagerUp)}</h3></div>
          <div className="nox-modalbody" data-close-guard={closeGuard.openN > 0 ? "open" : "counted"}>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14.5 }}>
              {closeGuardReasonsOf(closeGuard).map((r) => <li key={r} data-close-guard-reason="1">{r}</li>)}
            </ul>
          </div>
          <div className="nox-modalfoot nox-actions" style={{ flexWrap: "wrap" }}>
            {/* ★2026-11-20 夕（相談役 ⑧B）: 主のボタン（青）＝未会計の伝票を見る・「未会計のまま締める」は目立たない形（文字のボタン）＋確かめ 1 回 */}
            {closeGuard.openN > 0 && <a href="/register" style={{ ...btnDark, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-close-guard-see="1">未会計の伝票を見る</a>}
            {closeGuard.openN > 0 && isManagerUp && (
              <button type="button" style={{ ...t.link, fontSize: 14.5, color: "var(--sub)", minHeight: 40 }} data-close-guard-force="1" onClick={() => { const g = closeGuard; if (!window.confirm(closeGuardForceConfirmOf(g.openN))) return; setCloseGuard(null); if (g.mode === "reclose" && g.reportId) void recloseFromForm(g.reportId, true); else void closeDay({ forced: true, countedOk: true }); }}>未会計のまま締める</button>
            )}
            {closeGuard.openN === 0 && closeGuard.countedMissing && (
              <button style={btnDark} data-close-guard-counted="1" onClick={() => { setCloseGuard(null); void closeDay({ forced: false, countedOk: true }); }}>このまま締める</button>
            )}
            <button style={btnLight} onClick={() => setCloseGuard(null)} data-close-guard-close="1">閉じる</button>
          </div>
        </Modal>
      )}
      {/* ★便 X13-G W-24 ②: 内訳の ＋発行（発行の後に内訳を読み直す＝合計と予定額が同時に変わる） */}
      {issueKind && storeId && (
        <CashPayoutIssue kind={issueKind} storeId={storeId} bizDate={bizDate} casts={payoutCasts} okuriBase={okuriBaseAmt} okuriMode={okuriMode} /* ★裁定414 */
          onIssued={(text) => { setPayoutTick((v) => v + 1); if (text) setMsg(text); }} onClose={() => { setIssueKind(null); setPayoutTick((v) => v + 1); }} />
      )}
      {/* ★便 X13-G W-24 ②: 金額を押す＝その日の明細（誰に幾ら） */}
      {payoutDetail && payoutRows && (
        <Modal onClose={() => setPayoutDetail(null)} maxWidth={430}>
          <div className="nox-formmodal-head" data-payout-detail={payoutDetail}>
            <strong>{cashPayoutRowsOf(payoutParts ?? { okuri: 0, advance: 0, daily: 0, salary: 0 }).find((r) => r.key === payoutDetail)?.label}（{bizDate}）</strong>
            <button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => setPayoutDetail(null)}>×</button>
          </div>
          {payoutRows[payoutDetail].length === 0
            ? <p style={{ fontSize: 14, color: "var(--sub)" }}>この日の記録はありません。</p>
            : payoutRows[payoutDetail].map((r, i) => (
              <div key={i} className="nox-listrow"><span style={{ flex: 1 }}>{(r.cast_id && payoutNames[r.cast_id]) || "（キャスト不明）"}</span><b className="num">¥{r.amount.toLocaleString()}</b></div>
            ))}
        </Modal>
      )}
      {/* E8-2 #5: 金種カウンタ・モーダル（9金種＝2千円札は除外・合計→実査欄へ反映） */}
      {denomOpen && (() => {
        const DENOMS = [10000, 5000, 1000, 500, 100, 50, 10, 5, 1];
        const total = DENOMS.reduce((a, d) => a + d * (Number(denoms[d]) || 0), 0);
        return (
          <Modal onClose={() => setDenomOpen(false)} scroll>
            <h3 style={{ ...t.cardTitle, margin: "0 0 8px" }}>金種カウンタ</h3>
            {/* ★便 X13-G W-7: 各行＝金種 ×［−］［枚数］［＋］小計（1 枚ずつ増減・0 で − は無効・数字入力も可・44px・390px で 1 行） */}
            <div className="nox-denoms" data-denoms="1">
              {DENOMS.map((d) => {
                const n = Math.max(0, Math.floor(Number(denoms[d]) || 0));
                const setN = (v: number) => setDenoms((s) => ({ ...s, [d]: String(Math.max(0, v)) }));
                return (
                  <div key={d} className="nox-denomrow" data-denom={d}>
                    <span className="nox-denomrow-k num">{yen(d)}</span>
                    <button type="button" className="nox-denombtn" aria-label={`${yen(d)} を 1 枚減らす`} disabled={n <= 0} onClick={() => setN(n - 1)}>−</button>
                    <input inputMode="numeric" value={denoms[d] ?? ""} placeholder="0" aria-label={`${yen(d)} の枚数`}
                      onChange={(e) => setDenoms((s) => ({ ...s, [d]: e.target.value.replace(/[^0-9]/g, "") }))}
                      className="nox-denomrow-n num" />
                    <button type="button" className="nox-denombtn" aria-label={`${yen(d)} を 1 枚増やす`} onClick={() => setN(n + 1)}>＋</button>
                    <span className="nox-denomrow-s num">{yen(d * n)}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 12 }}>
              <span style={{ fontSize: 14, color: "var(--sub)" }}>合計</span>
              <b className="num" style={{ fontSize: 20, color: "var(--champ)" }}>{yen(total)}</b>
            </div>
            <div className="nox-actions" style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button style={btnLight} onClick={() => setDenoms({})}>クリア</button>
              <button style={btnDark} onClick={() => { setCounted(String(total)); setDenomOpen(false); }}>
                実査へ反映（{yen(total)}）
              </button>
            </div>
          </Modal>
        );
      })()}

      <section className="nox-panel">
        <h3>締め済み日報</h3>
        {/* 段L2: リッチ行（モック .histrow）＝直近7日を「日付・組数・現金/カード・売上」で読みやすく。
            ★下の全列テーブルはそのまま残す（実査差異・再締め等の運用列を落とさない＝情報を減らさない）。 */}
        {/* E8-2 #8: 行クリックでその営業日を上のプレビューに表示＋締め担当を併記 */}
        {reports.slice(0, 7).map((r) => (
          <div key={`h-${r.id}`} className="nox-histrow" style={{ cursor: "pointer" }}
            title="クリックでこの営業日を表示"
            onClick={() => { void pickBizDate(r.biz_date); window.scrollTo({ top: 0, behavior: "smooth" }); }}>{/* ★297 (b) */}
            <span className="d num">{r.biz_date.slice(5).replace("-", "/")}（{DOW[dowOf(r.biz_date)]}）</span>
            <span style={{ color: "var(--v2-muted)", fontSize: 14 }}>
              {r.slips}組・現金 {yen(r.cash)} / カード {yen(r.card_gross)}
              {r.uri > 0 ? ` / 売掛 ${yen(r.uri)}` : ""}
              {r.closed_by && closerNames[r.closed_by] ? ` ・ 締め ${closerNames[r.closed_by]}` : ""}
            </span>
            <span className="a num">{yen(r.cash + r.card_gross + r.uri + r.other)}</span>
          </div>
        ))}
        <p style={{ ...t.sub, fontSize: 14, margin: "10px 0 6px" }}>全列（実査差異・再締め等）は下の表で確認できます。</p>
        <div className="nox-tablewrap plain">{/* ★裁定251（M1）: 横スクロール容器（plain＝panel 内なので枠なし） */}
        <table className="nox-table cardrows" data-close-rows="1" style={{ borderCollapse: "collapse", width: "100%", fontSize: 14 /* ★便 GV-C C-11（GV-54）: 締め済み日報の行も締め欄と同じ文字基準（本文 14） */ }}>{/* ★X-13-17（便 X-13d-1）: ≤899 は 1 日 1 カード（19 列を data-label 付きで縦に）・PC は裁定251 の横スクロールのまま */}
          <thead>
            <tr>
              {["営業日", "伝票", "客数", "現金", "回収現金", "カード回収", "その他回収", "カード", "カード決済手数料（店負担）", "手数料（客負担）", "売掛", "ドリンク売上", "セット・延長・指名", "商品", "未会計", "諸経費", "現金支払", "紹介料(現金)", "実査差異", "再締め回数", "締め担当", ""].map((h) => (
                // ★裁定251（M1）: 潰れ型（19 列）＝nowrap で自然幅にし .nox-tablewrap 内で横スクロール
                <th key={h} style={{ ...t.th, whiteSpace: "nowrap" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {reports.map((r) => (
              <tr key={r.id}>
                <td style={{ ...t.td, ...t.num }}>{r.biz_date}</td>
                <td data-label="伝票" style={{ ...t.td, ...t.num }}>{r.slips}</td>
                <td data-label="客数" style={{ ...t.td, ...t.num }}>{r.guests}</td>
                <td data-label="現金" style={{ ...t.td, ...t.num }}>{yen(r.cash)}</td>
                <td data-label="回収現金" style={{ ...t.td, ...t.num, color: r.ar_collected > 0 ? "var(--champ)" : undefined }}>{yen(r.ar_collected)}</td>
                {/* ★D45（mig0143）: 凍結 2 列（在高外・締め時の値） */}
                <td data-label="カード回収" style={{ ...t.td, ...t.num, color: "var(--sub)" }}>{yen(r.ar_collected_card)}</td>
                <td data-label="その他回収" style={{ ...t.td, ...t.num, color: "var(--sub)" }}>{yen(r.ar_collected_other)}</td>
                <td data-label="カード" style={{ ...t.td, ...t.num }}>{yen(r.card_gross)}</td>
                <td data-label="カード決済手数料（店負担）" style={{ ...t.td, ...t.num }}>{yen(r.card_tax)}</td>
                <td data-label="手数料（客負担）" style={{ ...t.td, ...t.num }}>{r.pay_fee_total == null ? "—" : yen(r.pay_fee_total)}</td>{/* ★便 P173（裁定393）: 0173 以前の行は null */}
                <td data-label="売掛" style={{ ...t.td, ...t.num }}>{yen(r.uri)}</td>
                <td data-label="ドリンク売上" style={{ ...t.td, ...t.num }}>{yen(r.drink_sales)}</td>
                <td data-label="セット・延長・指名" style={{ ...t.td, ...t.num }}>{r.set_ext_nom == null ? "—" : yen(r.set_ext_nom)}</td>{/* ★便 P173（裁定391） */}
                <td data-label="商品" style={{ ...t.td, ...t.num }}>{r.products == null ? "—" : yen(r.products)}</td>
                <td data-label="未会計" style={{ ...t.td, ...t.num }}>{r.open_checks_count}</td>
                <td data-label="諸経費" style={{ ...t.td, ...t.num }}>{yen(r.expense)}</td>
                <td data-label="現金支払" style={{ ...t.td, ...t.num }}>{yen(r.cash_payout)}</td>
                <td data-label="紹介料(現金)" style={{ ...t.td, ...t.num, color: "var(--sub)" }}>{yen(r.referral_cash_payout ?? 0)}</td>{/* ★0152（裁定298-10） */}
                <td data-label="実査差異" style={{ ...t.td, ...t.num, color: (r.diff ?? 0) < 0 ? "var(--bad)" : undefined }}>
                  {r.diff == null ? "—" : yen(r.diff)}
                </td>
                <td data-label="再締め回数" style={{ ...t.td, ...t.num }}>{r.reclosed_count}</td>
                {/* E8-2 #8: 締め担当（closed_by → users.name・表示専用） */}
                <td data-label="締め担当" style={t.td}>{r.closed_by ? closerNames[r.closed_by] ?? "—" : "—"}</td>
                <td className="wide" style={{ ...t.td, whiteSpace: "nowrap" }}>
                  {/* ★C層③（設計書 v1 §4 面 a）: flag on＝締め済み行に「解除」（can_reopen）→ 解除中バッジ＋「再締め」（can_close）。
                      差異あり（実査入力済み・diff≠0・未承認・解除中でない）＝「差異を承認」（can_close）→ 承認済み（理由／承認者／日時）。
                      can_close／can_reopen のない staff にはボタン不在。flag off＝従来どおり manager 以上の「再締め」のみ（導線不在＝横断 §4）。
                      送る RPC＝report_reopen／daily_report_reclose（既存・p_idem_key）／cash_diff_approve の 3 本のみ。 */}
                  {!reopenFlag && isManagerUp && <button style={btnLight} onClick={() => scrollToClose(r.biz_date)}>再締め</button>}
                  {reopenFlag && (isReopened(r) ? (<>
                    <span className="nox-stbadge open" style={{ marginRight: 6 }} title={r.reopen_reason ?? ""}>解除中</span>
                    {canApproveDiff && <button style={btnLight} onClick={() => scrollToClose(r.biz_date)}>再締め</button>}
                  </>) : (
                    canReopen && <button style={btnLight} onClick={() => { setReasonVal(""); setReopenPick(r); }}>解除</button>
                  ))}
                  {reopenFlag && !isReopened(r) && r.counted_cash != null && (r.diff ?? 0) !== 0 && (
                    r.diff_approved_at ? (
                      <span style={{ fontSize: 14, color: "var(--v2-muted)", marginLeft: 6 }}>
                        承認済み「{r.diff_reason ?? "—"}」
                        {r.diff_approved_by ? ` ${memberNames[r.diff_approved_by] ?? "—"}` : ""}
                        ・{new Date(r.diff_approved_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                      </span>
                    ) : (
                      canApproveDiff && <button style={{ ...btnLight, marginLeft: 6 }} data-diff-approve="1" onClick={() => { setReasonVal(""); setApprovePick(r); }}>差異を承認</button>
                    )
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        <p style={{ ...t.sub, fontSize: 14, marginTop: 8 }}>
          実査差異 = 実査 −（釣銭準備金 + 現金売上 + 回収現金 − 諸経費 − 現金支払）。現金売上と回収現金は別掲（混ぜない）。カード回収・その他回収は現金在高に含めません。
        </p>
      </section>
      </>)}
    </div>
  );
}


// ★便 GV-C C-11（GV-54）: 日報の締めの金額欄＝ラベル上・入力下・¥ 接頭＋3 桁区切り（表示だけ・値は数字列のまま親へ）
function YenField({ label, value, onChange, placeholder, inputRef }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; inputRef?: React.Ref<HTMLInputElement> }) {
  const digits = value.replace(/[^0-9]/g, "");
  return (
    <label className="nox-yenfield">
      <span className="l">{label}</span>
      <span className="f"><span className="pre">¥</span>
        <input ref={inputRef} inputMode="numeric" value={digits === "" ? "" : Number(digits).toLocaleString("ja-JP")} placeholder={placeholder}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9]/g, ""))} aria-label={label} />
      </span>
    </label>
  );
}
