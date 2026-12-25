"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react"; // ★0224: Fragment＝延長パターンの一覧の見出し
import { offDutyPhoneText } from "@/lib/nox/punch/self-only"; // ★0367
import { OFF_DUTY_TEXT_STORE, offDutyActionTextOf, storeDecidesPunchOf } from "@/lib/nox/shift/punch-mode"; // ★便 E（0197 用）
import MoneyInput from "@/components/ui/money-input"; // ★便 X-11-6: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import SegSelect from "@/components/ui/seg-select";
import { createClient } from "@/lib/supabase/client";
import { opsProfileOf } from "@/lib/nox/store/ops-profile"; // ★0164（便 W5-2b）: 支払い方法の出し分け
import { groupDueFull, timeStatusOf } from "@/lib/nox/check-calc";
import { bizDateOf, bizDateRange } from "@/lib/nox/biz-date"; // ★B3 裁定209: attendance の営業日判定（純関数）
import { checkCustHeadOf } from "@/lib/nox/register/line-groups"; // ★便 X13-G W-3
import { isVipSeatOf, seatGroupsOf, seatTabsOf, seatTabRestoreOf, seatTabStorageKeyOf, SEAT_TAB_ALL } from "@/lib/nox/register/seat-tabs";
import { REG_FLOOR_HINT, regTabsOf, type RegTab } from "@/lib/nox/register/history"; // ★レジの便 5
import { keepEditLevelOf } from "@/lib/nox/rules-0175/keeps"; // ★便 5（F-9）
// ★席種のタブ（Agoora 12/1 19:21・v2 19:26＝見出しの群・VIP の線）
import SeatKindTag from "@/components/nox/seat-kind-tag"; // ★v2（Agoora 12/1 19:26）: 席種の札（床・席を選ぶ窓・伝票の上の帯で使い回す）
import { bizClockOf, openEstimateOf, taxMarkOf, type EstimateRule, type EstimateStore } from "@/lib/nox/register/open-estimate"; // ★便 X13-G W-14／W-15
import { dueBreakdownOf } from "@/lib/nox/check-calc"; // ★便 X13-G W-15: 合計の内訳（表示だけ）
import OpenEstimateBox from "@/components/nox/open-estimate-box"; // ★束 N の 1 節 版 2（開卓の窓の金額・決め D-1／D-2）: 合計を先に・内訳を 1 行ずつ・狭い幅は畳む
import { openCheckArgsOf, openEstimateArgsOf, openEstimateNgTextOf, openEstimateViewOf, openPeopleOf, type OpenEstResult } from "@/lib/nox/register/open-estimate-db"; // ★束 N の 1 節 版 2: 見込み＝開卓の直後の伝票の合計（check_open_estimate）
import { migOpenEstOn } from "@/lib/nox/rules-0175/flag"; // ★束 N の 1 節 版 2: mig 03xx（番号は未予約＝仮）の旗
import { payBreakdownRowsOf } from "@/lib/nox/register/pay-breakdown"; // ★入金の窓の内訳（12/9 頼み 1・760）: 明細の集計と同じ段・足すと請求
import { discountArgsOf, discountRateTextOf, payDiscountBaseOf, payDiscountKeyOf, payDiscountModesFor, payDiscountPreviewOf, payDiscountRatesOf, payDiscountRowTextOf, payReceiveOf, PAY_DISCOUNT_BASE_SHORT } from "@/lib/nox/rules-0175/pay-discount"; // ★0187（便 CASH・M-17・2026-10-27 夜）: 入金ごとの割引と受け取る額（フラグ配下）
import { extGuideLabelOf, extGuidePriceOf, extGuideRowsOf, type ExtSnapItem } from "@/lib/nox/register/ext-guide";
import ExtEstimateTable from "@/components/nox/ext-estimate-table"; // ★便 B M-70（2026-11-04）: 延長シミュレーション（表）
import { vipExtStateOf, vipExtPerExtensionOf, vipLineLabelOf, type VipExtSnap } from "@/lib/nox/register/vip-ext"; // ★332: VIP 料金の「延長 1 回あたり」（見積と明細の語）
import { EXT_ESTIMATE_TITLE, extAddedBlocksOf, extEstimatePatternsOf } from "@/lib/nox/register/ext-estimate"; // ★便 B M-70: 延長 1〜3 回後の合計（会計と同じ関数） // ★0187（便 EXT）: 延長のご案内（お客様向け全画面・フラグ配下）
import Fold from "@/components/ui/fold"; // ★M-136: 折りたたみの共通部品（カスタム明細・割引・無料）
import ReceiptPrintSheet from "@/components/nox/receipt-print"; // ★便 GV-C C-13: 領収書の印字実体（共用）
import GroupedNumberInput from "@/components/ui/grouped-number-input"; // ★便 X13-G W-12 ④: 3 桁区切りの入力欄
import { renderSVG } from "uqr"; // R2-c: 領収書公開 URL の QR（依存ゼロの軽量ライブラリ・裁定 R2-13）
import { taxOf } from "@/lib/nox/receipt";
import Modal from "@/components/ui/modal";
import { lateIdsOf } from "@/lib/nox/register/cast-picker-order"; // ★便 M2 M-18
import { headCastRowsOf, headCastPartsOf, headCastMaxUnitsOf } from "@/lib/nox/register/head-casts"; // ★門 7（相談役 12/11 19:55）: 伝票の頭のキャストの行
import CastPicker, { pickerDefaultChipOf, nomKindBadgesOf } from "@/components/nox/cast-picker"; // ★裁定384（GV-B W-14）: 既定チップ
import Picker from "@/components/nox/picker"; // ★裁定272-2 追補（紹介料の紹介者＝裁定259 の picker）
import { useTapBatch } from "@/lib/nox/ui/use-tap-batch";
import { dueUnpaidOf } from "@/lib/nox/register/due-tone"; // ★便 4 の 4: 支払いがない伝票の額は赤
import { groupProducts } from "@/lib/nox/ui/product-groups";
import * as t from "@/lib/nox/ui/theme";
import { defaultWeights, redistribute, renormalizeKeepZeros, weightsAfterRemovalOf, removeShareConfirmTextOf, NOM_X_CLOSED_REASON, NOM_X_DAY_CLOSED_REASON, weightKindsOf, dohanShareOf } from "@/lib/nox/nom-shares"; // ★裁定462（M-121）★b1（12/9・決め D3）: weightKindsOf＝既定分配でフリー＋同伴の人を本指名の側で数える（等分の店は今のまま）
import { activeIdsOf, endedPayloadOf, moveConfirmTextOf, SEAT_FREE_NOTE, seatRowsOf, seatTimeTextOf, servingMarkOf, servingSeatMapOf, shareCardIdsOf } from "@/lib/nox/register/seat-roster";
import NomConflictDialog from "@/components/nox/nom-conflict-dialog"; // ★裁定415（S-7）: 指名かぶり＝指名は必ず入れ、席だけ聞く // ★便 S（S-6）: 一覧常時表示・フリーの席の節・他卓からの付け回し
import CastAvatar from "@/components/ui/cast-avatar";
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
import { fetchStockTotals } from "@/lib/nox/master/queries";
import ReservationPanel from "./reservation-panel";
import DrinkClaimQueue from "./drink-claim-queue";
import BottleKeepPanel from "./bottle-keep-panel";
import { mdJa } from "@/lib/nox/register/closed-void"; // ★食い違い 39: 前の営業日の伝票の窓の見出し
import { extSwitchDoneV2Of, EXT_SWITCH_BAD_RULE_V2 } from "@/lib/nox/register/e2-time"; // ★EXT2 版 2（V2・U2＝版で出し分け・案）: 別の行（ほかの束が触る 69〜76 行の import の塊に当てない）
import ClosedChecksPanel from "./closed-checks-panel"; // ★裁定514-2（#63／#39）: 会計を完了した伝票の取消（店長以上・★裁定526・527＝締めた日も画面では止めない／領収書を先に取り消してから伝票）と、領収書を後から出す入口
import { keptLineIdsOf } from "@/lib/nox/register/kept-lines"; // ★裁定314（便 AB-7）: キープ済みの行の判定（check_line_id の一致）
import LineKeepButton from "@/components/nox/line-keep-button";
import CustomerPickModal, { customerChipLabelOf, customerChipLineOf, type CustomerPickTarget, type PickedCustomer } from "@/components/nox/customer-pick-modal";
import { PEOPLE_PAID_NOTE, peoplePaidNoteShownOf } from "@/lib/nox/register/people-note"; // ★門 8（相談役 12/12 19:20 の 1）
import { FLOOR_ALL_LABEL, floorGroupHeadShownOf } from "@/lib/nox/register/floor-head"; // ★便 E（相談役 12/21 夜の 13 の 2）
import { GROUP_ADD_LABEL, GROUP_REMOVE_LABEL, GROUP_MAX, GROUP_MAX_NOTE, groupRemovableOf, groupRemoveOf, groupOnCheckChangeOf } from "@/lib/nox/register/pay-groups"; // ★便 E（相談役 12/21 夜の 7 の 1）
import { MERGE_SPLIT_JA, SPLIT_DECIDE_LABEL, SPLIT_EVEN_LABEL, SPLIT_LABEL, SPLIT_TITLE, SPLIT_TOTAL_NOTE, mergeHasSplitOf, splitCountsOf, splitErrJaOf, splitEvenOf, splitFamilyOf, splitGuardJaOf, splitPartsOf, splitRestOf, splitShownOf, splitStepOf, splitTotalChangeOf, splitTotalOf } from "@/lib/nox/register/line-split"; // ★便 B の画面の便（相談役 12/21 夕・0357）: 人数の行を会計で分ける窓
import OpenNominateStep from "@/components/nox/open-nominate-step"; // ★裁定591（N-3）: 開卓のお客様の窓の 2 段目＝指名のキャスト
import { OPEN_NOM_FAIL_NOTE, OPEN_NOM_ADD_LABEL, OPEN_NOM_KIND_LABEL, OPEN_NOM_REMOVE_LABEL, OPEN_NOM_TITLE, initialOpenNomsOf, openNomPayloadOf, openNomRowShownOf, openNomSendOf, openNominateShownOf, tantouOf, toggleOpenNom, type OpenNom } from "@/lib/nox/register/open-nominate"; // ★裁定591（N-3）
import { customerChipVisibleOf, groupLines, recentProductIdsOf } from "@/lib/nox/register/line-groups"; // ★便 GV-C C-4（370 追補1） // ★裁定368／370（GV-19・21・便 GV-A）: お客様を選ぶ共通モーダル・商品行の「お客様」チップ // ★裁定314（便 X-8-10）: ボトル明細の「キープ」
import CheckCustomersCard from "@/components/nox/check-customers-card"; // ★裁定305（mig0153・D1）: 伝票の顧客・誰の注文・キープ出し
import { BILLING_LOCKED_MSG, isBillingLocked } from "@/lib/billing/messages";
import { orderLines, twoClassSumsOf, payFeeRatesOf, payFeeNoteOf, payFeeKeyOf, setFrozenNoteOf, cardGrossSplitOf, cardGrossDefaultOf, joinModeOf, joinSetOnPlusOf, joinSetPlusConfirmOf, type JoinMode, type PayFeeKey } from "@/lib/nox/register/p173"; // ★便 P173（0173 の client＝裁定385／386／389／391／393）
import { payFeeOf } from "@/lib/nox/register/p173"; // ★連続便 3 追補 P-8
import { dueSettingsOf } from "@/lib/nox/rules-0175/rounding"; // ★便 SH-UI-c2 C2-16（裁定424 候補）: 丸めは凍結しない（フラグ true）
import { mig0187On, mig0224On, rules0175On, seatMovePricingOn } from "@/lib/nox/rules-0175/flag"; // ★連続便 3 追補 P-8／P-10 // ★便 ON-4（裁定427・0182）: 席移動の料金はフラグ
import { seatKindChangeOf, seatMoveConfirmTextOf, seatMoveInExtensionOf } from "@/lib/nox/register/seat-move"; // ★便 ON-4（裁定427＝C2-23）: 席種が変わる移動の確認文
import { drinkCountBackOn } from "@/lib/nox/rules-0175/settings"; // ★便 ON-2（CANON ⑨）: ドリンクバック（本数）OFF の店
import { PAY_FEE_MODE_LABEL, feeAmountArgOf, feeRateEffectiveOf, feeRateInputOf, feeRateStepOf, feeRateTextOf, payFeeModeButtonLabelOf, noteModeOf, payFeeModesFor, payFeeNoteWithModeOf, payFeeRowTextOf, type PayFeeMode } from "@/lib/nox/rules-0175/pay-fee"; // ★連続便 3 追補 P-8（裁定393 追補4）
import StepBtn from "@/components/ui/step-button"; // ★便 2 M-17 追補: 率の −／＋（長押しで連続＝C2-8 と同じ部品）
import { extCurrentOf, extPickerRowsOf, EXT_PICKER_BOX_STYLE, type ExtPickItem } from "@/lib/nox/rules-0175/ext-pattern"; // ★連続便 3 追補 P-10（裁定408 系） ★0224: 多いときの一覧
import { discountActionOf, feeModesForRoleOf, staffDiscountCapOf, staffDiscountLevelOf } from "@/lib/nox/rules-0175/staff-discount"; // ★追補 2（裁定421 候補・0175 v2 ★24）
import { receiptDescDefaultOf, printedRegNoOf, regNoForCheckOf, checkBizDateOf, receiptCutoffOf } from "@/lib/nox/rules-0175/invoice-receipt"; // ★追補 2 同乗 R-6（裁定422 候補） ★119（決めの問い 119-1）: 登録日の 1 条件

import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err"; // ★N2-2（2026-09-18）: 生の RPC 語の日本語化（写像に無い語は「処理できませんでした（コード: …）」）
import TimeInput from "@/components/ui/time-input"; // ★束 E: 「途中で帰る」の帰る時刻
import Toast, { Message } from "@/components/ui/toast"; // ★裁定281（便 U／AB）: メッセージ表示の共通部品
import { errJa } from "@/lib/nox/errors";
import { useLiveReload } from "@/lib/nox/ui/use-live-reload"; // ★329（12/8）: 卓の一覧の読み直し
import { mig0201dOn } from "@/lib/nox/rules-0175/flag"; // ★0201d（裁定478）: 定休日の開卓＝臨時営業の問い
import { mig0210On } from "@/lib/nox/rules-0175/flag";
import { mig0359On, mig0360On } from "@/lib/nox/rules-0175/flag"; // ★便 E（0359・取消の理由）
import { VOID_PAID_NOTE, VOID_REASON_CHIPS, type VoidReasonChip, voidCanSubmitOf, voidReasonLabelOf, voidReasonTextOf } from "@/lib/nox/register/void-reason"; // ★便 E（相談役 12/21 夜の 13 の 1・夜の 14）
import { mig0279On, mig0281On, mig0282On, mig0283On, mig0284On, mig0285On, mig0286On, mig0287On } from "@/lib/nox/rules-0175/flag"; // ★束 E（裁定583・0281）・★0282（32／145／149）・★束 E-2（0283〜0285）
import { STARTED_AT_FIX_LABEL, STARTED_AT_PREPAY_NOTE, STARTED_AT_FIX_TITLE, JOIN_ASK_TITLE, JOIN_ASK_ADD, JOIN_ASK_ONLY, LINE_QTY_LABEL, OVERSTAY_STAYED, OVERSTAY_LEFT, LEAVE_COPIED_JA, startedAtFixOf, extBlocksOf, leaveTimeOf, leaveClampNoteOf, leaveFutureNoteOf, leaveFutureExtOf, overstayDueOf, overstayBannerOf, overstayWhoOf, CLOSE_BLOCK_OVERSTAY_JA, extLineOfV2, EXT_V2_REMOVE_JA, joinAskOf, lineQtyFixableOf, removeBlockedByCopyOf, e2ErrJa, type LeaveRow } from "@/lib/nox/register/e2-time"; // ★束 E-2（裁定583 追記 1〜3・12/8 の人数の決め・頼み 2-b〜2-d・17:45 の件）
import { prepayBadgeOf, stayEndAtOf, stayUntilInitOf, STAY_UNPAID_STATE, STAY_UNPAID_DROP, STAY_UNPAID_DROP_MANUAL, STAY_UNPAID_NEED_TIME, STAY_UNPAID_SAVE, type PrepayBadge } from "@/lib/nox/register/e2-time"; // ★P（12/9・先払いの札・案 甲）
import { migLeaveYOn, mig0315On } from "@/lib/nox/rules-0175/flag"; // ★案 Y（12/9）（旗の import は別の行＝下書きの CC の 03_レジ_v6 の塊の外）
import { type OpenCust, OPEN_CUST_ADD_LABEL, OPEN_CUST_REMOVE_LABEL, OPEN_HON_SPLIT_NOTE, addOpenCustOf, replaceFirstOpenCustOf, removeOpenCustOf, openCustAddFailNoteOf, openHonSplitNoteShownOf } from "@/lib/nox/register/open-customers"; // ★お客様 2 人以上（12/12 20:25）
import { LEAVE_Y_EST_LABEL_A, LEAVE_Y_EXCLUDE_NOTE, LEAVE_Y_RECORD_NOTE, LEAVE_Y_AMOUNT_LABEL, LEAVE_Y_EXACT_LABEL, LEAVE_Y_RECEIVE_LABEL, LEAVE_Y_ZERO_NOTE, leaveYOverNoteOf, leaveYStateOf, LEAVE_Y_FIXED_SHORT, leaveYEstimateOf, leaveYPresetsOf, leaveYDiscPaidOf, leaveYErrJa, type LeaveYLine, type LeaveYCheck } from "@/lib/nox/register/leave-y"; // ★案 Y（12/9）
import { SET_GROUP_PAID_JA, LEAVE_REMOVE_COPY_PAID_JA, LEAVE_REMOVE_COPY_TIME_JA, LEAVE_BTN_LABEL, LEAVE_TITLE, LEAVE_SHARE_LABEL, LEAVE_RECORD_LABEL, LEAVE_EXCLUDE_NOTE, LEAVE_RECORD_NOTE, LEAVE_REMOVE_PAID_JA, leaveShareZeroNoteOf, leaveRemoveErrJa, leaveEstimateOf, leaveGroupOf, leftAtOf, hhmmOf, leaveErrJa, leavePayLineOf, type LeaveLine, type LeaveCheck } from "@/lib/nox/register/leave-early"; // ★束 E（裁定583・0281）: 卓の「途中で帰る」 // ★0210（起票140）: 初回料金（区分を全員が選ぶ・札・延長の柵と切り替え）
import { canExtendOf, canSwitchToExtendOf, extButtonsOf, timeEndOf, defaultOpenCategoryOf, firstVisitBadgeOf, firstVisitErrJa, overdueTablesOf, visitNoteOf, type FirstVisitTone } from "@/lib/nox/register/first-visit"; // ★0210
import { OPEN_LOCKED_LINE, OPEN_VISITED_STATE } from "@/lib/nox/register/open-text"; // ★字の便 2
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 2
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2
import { specialOpenStepOf, priceDowChoicesOf, DOW_JA, SPECIAL_OPEN_ASK, SPECIAL_OPEN_DOW_ASK, SPECIAL_CLOSED_NOTE } from "@/lib/nox/business-hours-special"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
type Seat = { id: string; name: string; kind: string | null; store_id: string };
// 純増⑦（mig0063）: category_id でタイルをカテゴリ別に束ねる（未登録店は type 別へフォールバック）
// 段R2: reorder_point＝低在庫「残N」のしきい（null=しきい無し＝表示しない）
// mig0081: sort_order＝カテゴリ内の並び順（groupProducts が sort_order→name で並べる）。
type Product = { track_stock?: boolean; /* ★0166（X-13-8）: false＝在庫「—」（手貼り前は列が無い＝undefined） */ id: string; name: string; type: string; price: number; category_id: string | null; reorder_point: number | null; sort_order: number; back_exempt_from_split: boolean | null };
type Category = { id: string; name: string; sort_order: number };
type Cast = { id: string; name: string; photo_updated_at: string | null; rank_id?: string | null };
// ★B3 裁定209（#64）: 「出勤中」＝営業日の attendance で出勤扱いの status（出勤板／casts-board と同じ PRESENT 集合）
const ATTEND_PRESENT = ["shukkin", "dohan", "late"];
// B1/B2（mig0053）: 追加席の占有行（伝票の追加席一覧・フロアの「同一会計」表示に使う）
type CheckSeatRow = { id: string; seat_id: string; check_id: string };

type CheckRow = {
  id: string;
  store_id: string;
  seat_id: string;
  status: string;
  people: number | null;
  nom_type: string;
  total: number;
  service_rate: number;
  round_unit: number;
  round_mode: string;
  // ★116-UI（mig0128）: 区分の開栓時凍結名（旧伝票・区分なし開栓は null＝非表示）
  category_name?: string | null;
  // ★0210（起票140）: 初回料金の開卓で凍結した 3 値（列の無い本番＝undefined＝今と同じ）
  first_visit?: boolean | null;
  set_price_mode?: string | null;
  time_end?: string | null;
  // ★mig0129（裁定119）: 適用セットルール名の開栓時凍結（name null ルール/フォールバック/旧伝票=null＝非表示）
  set_rule_name?: string | null;
  // C4（mig0113）: 税設定の開栓時凍結3値（旧伝票キャッシュ対策で optional・欠落=既定と同値）
  business_tax_status?: string;
  price_display?: string;
  tax_rounding?: string;
  started_at: string;
  // B4（mig0052）: 時間料金の open 時スナップ5値（非遡及＝time_mode は非スナップ・stores live 判定）
  set_min: number;
  set_fee: number;
  ext_min: number;
  ext_fee: number;
  time_per: string;
  // R2-a（mig0098）: 開栓時凍結の延長メニュー（null=旧伝票＝既定のみ・2件以上でボタン群表示）
  ext_menu_snap: { rule_id: string; duration_min: number; amount: number; label: string; is_default?: boolean }[] | null; // ★0173（裁定385）: is_default＝既定パターン
  set_frozen?: boolean; // ★0173（裁定386）: セット終了後に人数が変わった伝票＝セット料金は引き直さない
  opened_by_membership?: string | null; // ★0173（裁定389）: 操作者の membership（cast 含む）
  end_at?: string | null; end_settled_at?: string | null; // ★束 E-2（0284）: 卓の終わりの予定・答えの印
  ext_rule_ver?: number | null; // ★束 E-3（U1・0279）: 2＝新しい版の伝票（延長の回の記録・取消と訂正）
  vip_ext_snap?: VipExtSnap | null; // ★332: VIP 料金の「延長 1 回あたり」の凍結（null＝足さない・mig の前は列が無い＝undefined）
};
// check_time_charge_apply の返値 jsonb（サーバ再計算の内訳・表示専用）
// mig0089 行分離: 返り値は line_id → set_line_id/ext_line_id（額0/blocks0 の側は null）
type TimeCalc = { elapsed_min: number; units: number; blocks: number; set_c: number; ext_c: number; total: number; set_line_id: string | null; ext_line_id: string | null };
// R-1a（裁定61）: 完了メッセージは**宛先を構造で持つ**。
//   to＝描画点の識別子（描画点は to の一致だけで描画する）・kind＝色（ok/bad）。
//   ★文字列の内容（includes 等）で描画先を決める実装は作らない
//     ＝旧 `feeMsg.includes("同伴")` が指名カードと同伴料カードの二重表示を生んだ原因。
type Notice = { to: string; text: string; kind: "ok" | "bad"; parts?: true }; // ★h25 の小さい直し（食い違い 410・相談役 12/10）: parts＝描く所で文と区切りで分けて並べる（字は 1 本のまま）
// msg の描画点（4つ）。floor＝フロア一覧・detail＝伝票詳細ビュー・pay＝入金モーダル・
//   time＝時間料金（手動）カード＝延長の完了文言（R-1a 段2。エラーは従来どおり timeMsg）。
const MSG_FLOOR = "floor";
const MSG_DETAIL = "detail";
// ★C層③（設計書 v1 §4 面 b・相談役ブロック 2026-09-10）: 関所（assert_day_open＝0140／0141）と check_merge（0138／0139）の raise 文言写像。
//   'day closed' は 16 本の書込 RPC が返す＝どの経路（tb／pay／void／席／時間／人数）でも同じ文言にする（UI で隠さない）。
const C3_ERR_JA: [string, string][] = [
  ["feature_disabled:reopen_flow", "締め解除フローが無効です（店舗設定 › シフトと打刻 の「機能の公開」で ON にしてください）"],
  ["day closed", "この営業日は締め済みです（伝票の操作はできません。訂正するには日報画面で締めを解除してください）"],
  ["merge_conflict:status", "どちらかの伝票が open ではないため合算できません"],
  ["merge_conflict:money", "入金・売掛のある伝票は合算できません"],
  ["merge_conflict:cast", "同じキャストの指名が両方の伝票にあるため合算できません（先に片方の指名を外してください）"],
  ["merge_conflict:pay_group", "会計 A 以外の明細があるため合算できません（先に会計を A に戻してください）"] /* ★便 D（相談役 12/21 夜）: 会計グループ→会計 */,
  ["reason_required", "理由は 1〜200 字で入力してください"],
  ["off duty", "出勤してからレジを開けます（店の端末で出勤の打刻をしてください）"], // ★0190（裁定436 ①a）: 打刻ゲート＝25 本の check_*／approval_* が返す（tb.flush の生文も含め全経路が c3ErrJa を通る）
];
let OFF_DUTY_STORE = false; // ★便 E（0197 用＝裁定455 の 5）: 打刻しない店（settings_json.punch_mode='store'）＝'off duty' の文言を窓の案内に（店設定の読取で更新・この画面だけ）
const offDutyJa = (): string => (OFF_DUTY_STORE ? OFF_DUTY_TEXT_STORE : offDutyPhoneText("レジを開けます") /* ★0367: スマホだけの店 */ ?? "出勤してからレジを開けます（店の端末で出勤の打刻をしてください）");
/** ★束 E-2 版 2 の c（食い違い 159 の残り）: レジの書込の断りの字の部品 1 つ＝'off duty' は打刻しない店で窓の案内（offDutyJa）・ほかは共通の写像 */
const registerErrJa = (m: string): string => (m.includes("off duty") ? offDutyJa() : rpcErrJaCommon(m));
const c3ErrJa = (m: string) => (m.includes("off duty") ? offDutyJa() : (C3_ERR_JA.find(([k]) => m.includes(k))?.[1] ?? errJa(m))); // ★167（12/8）: 写しに無い語は共通の辞書（errJa＝和文はそのまま・知らない語は「処理できませんでした（語）」）
const MSG_PAY = "pay";
const MSG_TIME = "time";
// feeMsg の描画点（1つ）＝指名カード。★0124: 同伴料カード撤去で FEE_DOHAN は廃止。
const FEE_SHIMEI = "shimei";
const FEE_REFERRAL = "referral"; // ★0152（裁定298）: 紹介カードの通知の宛先
// ★0152（裁定280／298／299・2026-09-25）: 紹介＝1 伝票 1 紹介（check_referrals）。紹介者は referrers（マスタ「紹介者」）から選ぶ。
//   method 4 値（率は bp＝1%=100・固定は円）・burden 2 値（客負担は請求に乗る＝表示 due は groupDueFull の第 3 引数で鏡像）。
type Referrer = { id: string; name: string; kind: string; withholding_category: string; is_active: boolean };
type CheckReferral = { id: string; referrer_id: string; method: string; value: number; burden: string; amount: number; frozen_at: string | null; memo: string | null };
const REF_METHODS: ReadonlyArray<readonly [string, string]> = [["set_rate", "セット料金の%"], ["account_rate", "会計の%"], ["fixed_per_person", "1人あたり固定"], ["fixed_per_group", "1組固定"]];
const REF_BURDENS: ReadonlyArray<readonly [string, string]> = [["store", "店負担"], ["customer", "客負担"]];
const isRateMethod = (m: string) => m === "set_rate" || m === "account_rate";
const refMethodLabel = (m: string) => REF_METHODS.find(([k]) => k === m)?.[1] ?? m;
const refValueLabel = (m: string, v: number) => (isRateMethod(m) ? `${(v / 100).toLocaleString("ja-JP", { maximumFractionDigits: 2 })}%` : `${v.toLocaleString("en-US")}円`);
// 領収書カードの成功文言（色分けの唯一の分岐点＝入金モーダル :msg と同じ既存の流儀）
const RCPT_COPIED = "確認用 URL をコピーしました";
type Line = {
  id: string;
  kind: string;
  pay_group: string;
  name_snapshot: string;
  unit_price_snapshot: number;
  qty: number;
  line_total: number;
  // E8-1b F5（mig0091）: グループ付け替えの可否判定（time_auto 行は 'A' 固定＝RPC 'time line' 拒否）
  time_auto: boolean;
  // E8-1d: 指名種別バッジの判定材料（mig0084 の凍結列＝hon_shimei/jonai_shimei/dohan の課金行）
  fee_kind: string | null;
  cast_id: string | null;
  // C3（mig0111）: 税区分スナップ（外税店の due 鏡像＝groupDueFull が読む）
  tax_category?: string | null;
  // R-2a-2（mig0097）: auto 時間行の回次。set=0・extension=1..n・legacy 合算行と手動行は null。
  //   時間帯分解の表示にだけ使う（金額は line_total の凍結値＝再計算しない）。
  block_no: number | null;
  // ★0153（裁定305-2）: 注文者（check_line_set_customer で後付け・null＝未指定＝均等割り）
  customer_id?: string | null;
  // ★裁定314（便 X-8-10）: ボトル明細の「キープ」が bottle_keep_register へ渡す商品（同じ取得に同乗）
  product_id?: string | null;
  // ★0169（裁定341・便 P169）: 行の作成時刻＝名簿の kind_changed_at より前の行は「場内の率（切替前）」の印（check_close と同じ判定）
  created_at?: string | null;
  // キャストドリンク（mig0070）: 按分除外の判定は back_snapshot の凍結値で行う。
  //   ★products.back_exempt_from_split（現価）では判定しない＝行を打った後にマスタのフラグを
  //     切り替えても伝票の帰属経路は変わらない、が 0070 の設計（check_close と
  //     drink_claim_submit_proxy が同一の凍結値を見る）。UI もその凍結値に従う＝
  //     「ボタンは出るのに RPC が not exempt product で弾く」ズレを構造的に作らない。
  //   ★キー無し（0070 以前に打たれた行）は false 相当＝按分経路（DB 側の coalesce と同じ）。
  back_snapshot: { back_exempt?: boolean } | null;
  // ★便 B の画面の便（0357）: 分けた元の行（null＝元の行か分けていない行）・途中で帰った方へ写した元（写した行は分けない）
  split_src_line_id?: string | null;
  leave_src_line_id?: string | null;
};
// キャストドリンク（mig0066/0067）: 明細行に紐づく確定済み claim（status='approved' のみ引く）
type ExtRow = { id: string; mode: string; seq: number; status: string; unit_price: number; rule_id: string | null; ext_min: number; started_at: string; line_id: string | null; vip_line_id: string | null }; // ★束 E-3（U1）
type DrinkClaim = { id: string; check_line_id: string | null; cast_id: string; back_amount: number };
type Payment = { id: string; pay_group: string; method: string; amount: number; tendered: number | null; method_detail: string | null; leave_id?: string | null /* ★案 Y（12/9）: 途中で帰る方の先払い（旗 true の時だけ読む） */ };
// ★R-2b（裁定100・mig0118/0119）: 種別と同伴はキャスト別の行属性（checks.nom_type は派生サマリ）。
// ★0169（裁定341・便 P169）: prev_kind／kind_changed_at＝場内→本指名に切り替えた記録（非 null＝切替前に出た行は場内の率のまま＝非遡及）。
//   check_nomination_rate_apply で消える（＝全行が本指名の率）。
type Nom = { cast_id: string; ratio_weight: number; nom_kind: "hon" | "jonai" | "free"; is_dohan: boolean; prev_kind: string | null; kind_changed_at: string | null; created_at?: string | null; ended_at?: string | null }; // ★便 S（S-6 ②）: 着席ログ＝created_at（着席）／ended_at（離席）
// F3c 二重承認（approvals・mig0035/0036）
type Approval = {
  id: string; pay_group: string; type: string; amount: number; status: string;
  reason: string | null; requested_by: string; created_at: string;
};

const yen = (n: number) => "¥" + n.toLocaleString();
// 段B: 商品タイルの type 別見出し（products.type＝drink/champ/bottle・既存カラム）。滞在経過は started_at から算出。
// 純増⑦: type 別の見出し/順序は lib/nox/ui/product-groups へ移設（カテゴリ未登録時のフォールバックとして同居）
const elapsedMin = (started: string, now: number) => Math.max(0, Math.floor((now - new Date(started).getTime()) / 60000));
// ★台帳 #36（F4c 裁定 2026-07-17）: 決済手段の語彙は4値で確定（端末カード=card・QR/電子マネー=other に収容し、
//   手段の内訳は payments.method_detail の自由記述で drill-down する＝mig0046）。
//   語彙を増やす場合は5点セットの同時改修が必須:
//     ① payments_method_check（CHECK 値域） ② check_pay のハードコード検証（not in (...)）
//     ③ daily_report_aggregate の名指し集計 ④ daily_reports の凍結列 ⑤ report-board.tsx の再集計
//   ★最大の罠＝③は cash/card/ar/other を名指しで集計しているため、新語彙は other にも落ちず
//     日次サマリからサイレント欠落する（一方 ⑤ は else other に落ちるため、プレビューと確定値がズレる）。
//   表示語彙は3箇所（本 METHOD_LABEL / receipt.ts の METHOD_JA / receipt.ts の型コメント）。
const METHOD_LABEL: Record<string, string> = { cash: "現金", card: "カード", ar: "売掛", other: "その他" };
// 内訳メモを出す手段（cash/ar は出さない＝現金は内訳不要・売掛は receivables が台帳）
const DETAIL_METHODS = new Set(["card", "other"]);
// ★0164（便 W5-2b）: 店設定 payment_methods（cash／card／emoney／qr）でレジの入金ボタンを出し分ける。電子マネー・QR は payments.method 'other'＋method_detail（固定語）で記録＝RPC・CHECK 不変。
const OPS_METHOD_LABEL: Record<"emoney" | "qr", string> = { emoney: "電子マネー", qr: "QR 決済" };
const rpcMethodOf = (m: string): string => (m === "emoney" || m === "qr" ? "other" : m);
/** ★便 P173（裁定393）: 手数料キーの和名（入金モーダル・完了文言） */
const payFeeLabelJa = (k: PayFeeKey): string => (k === "card" ? "カード手数料" : k === "emoney" ? "電子マネー手数料" : "決済手数料");
const NOM_LABEL: Record<string, string> = { hon: "本指名", jonai: "場内", dohan: "同伴", free: "フリー" };
// R-2a: 指名料の課金行（mig0084・cast_id を持つ2種）。同伴料行（fee_kind='dohan'）は cast_id=null＝ここに含めない。
const SHIMEI_FEE_KINDS = new Set(["hon_shimei", "jonai_shimei"]);
const isShimeiLine = (l: { fee_kind: string | null }) => SHIMEI_FEE_KINDS.has(l.fee_kind ?? "");
// ★裁定110 A2: 名簿＝キーの存在（weight 0 も名簿の一員＝按分なし）。既定分配・自動補完・
//   0温存正規化の3純関数は lib/nox/nom-shares.ts（kiosk と共用）。旧 normalizeShares（w>0 のみの
//   Σ=100 正規化）は renormalizeKeepZeros へ置換＝丸め作法（floor＋端数を先頭から +1）は同一。
const AP_STATUS_LABEL: Record<string, string> = { pending: "承認待ち", approved: "承認済", rejected: "却下" };
const AP_STATUS_COLOR: Record<string, string> = { pending: "var(--gold2)", approved: "var(--ok)", rejected: "var(--sub)" };

// キャストドリンク（mig0067）代理起票・取消のエラー日本語化（握り潰さない＝seatErrJa と同流儀）
function claimErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("not exempt product")) return "この商品はキャストドリンク指定ではありません（「設定」の画面で指定してください）";
  if (msg.includes("already claimed")) return "この行にはすでにキャストが付いています";
  if (msg.includes("already declared")) return "このキャストは同じ伝票で同じ商品をドリンク申告しています（同じ杯に 2 回付けないため断りました。申告の承認で杯数を直してください）"; // ★0243（裁定511-21b）
  if (msg.includes("not approved")) return "この付与はすでに取り消されています";
  if (msg.includes("not open")) return "この伝票は締められています";
  if (msg.includes("bad cast")) return "そのキャストは選べません（在籍・自店を確認してください）";
  if (msg.includes("bad line")) return "この明細行にはキャストを付けられません";
  if (msg.includes("off duty")) return offDutyActionTextOf(OFF_DUTY_STORE); // ★裁定472（0268）: drink_claim_submit_proxy／drink_claim_void の打刻の柵（打刻しない店は窓の案内） ★束 N1（12/3）: 代行・取消はレジを開く話でない＝「出勤してから操作できます」の向き
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}

// ★0152（裁定298／299）: 紹介 RPC（check_referral_set／remove）の語の日本語化（握り潰さない・共通写像 rpcErrJaCommon へ委譲）
function referralErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("no people")) return "人数を先に入力してください";
  if (msg.includes("exists")) return "この伝票には既に紹介が付いています（外してから付け直してください）";
  if (msg.includes("inactive referrer")) return "その紹介者は無効化されています";
  if (msg.includes("bad referrer")) return "その紹介者は選べません（自店の紹介者か確認してください）";
  if (msg.includes("frozen")) return "会計確定後は変更できません";
  if (msg.includes("has payments")) return "入金後は紹介を変更できません（訂正は伝票取消で）";
  if (msg.includes("not open")) return "この伝票は締められています";
  return rpcErrJaCommon(msg);
}

// approval RPC エラーの日本語化（F3c）
// ★束 E-3（U1）: 延長の回の取消（check_ext_cancel）・訂正（check_ext_correct）の断り
function extErrJa(msg: string | undefined): string {
  const m = msg ?? "";
  { const s = splitGuardJaOf(m); if (s) return s; } // ★便 B の画面の便（0357）: split copied
  if (m.includes("group paid")) return "この回は、途中でお帰りの方が支払い済みの分があるため直せません";
  if (m.includes("has payments")) return "入金のあった会計の回は直せません（訂正は取消から）";
  if (m.includes("already cancelled")) return "この回はもう取り消されています";
  if (m.includes("old rule check")) return "前の版の伝票は回の取消ができません（行の削除で直します）";
  if (m.includes("bad rule")) return "同じ長さのパターンだけに訂正できます";
  if (m.includes("bad reason")) return "理由は 200 字以内で入れてください";
  if (m.includes("not open")) return "この伝票は締められています";
  if (m.includes("day closed")) return "この営業日は締め済みです";
  if (isBillingLocked(m)) return BILLING_LOCKED_MSG;
  if (m.includes("off duty")) return offDutyJa();
  if (m.includes("forbidden")) return "権限がありません";
  return m || "直せませんでした";
}
/** ★束 E-3（U1）: 新しい版の伝票で回に結ばれた行（延長・延長指名料・VIP 料金（延長））＝「削除」でなく回の取消（m0280 の 'use ext cancel' の先回り） */
const extLinkedOf = (l: { id: string; fee_kind: string | null }, xs: readonly { line_id: string | null; vip_line_id: string | null }[]): boolean => l.fee_kind === "ext_hon_shimei" || l.fee_kind === "ext_jonai_shimei" || xs.some((e) => e.line_id === l.id || e.vip_line_id === l.id); // ★束 E-3 版 3: 名前を extLinkedOf に（main の e2-time の extLineOfV2＝束 E-2 版 2 の f と並べる）
function apErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("amount exceeds group total")) return "割引額が対象伝票の小計を超えています";
  if (msg.includes("no group total")) return "対象伝票に割引できる金額がありません";
  if (msg.includes("no such group")) return "対象の会計が存在しません"; // ★便 A（相談役 12/19 14:41 の 2）: 字だけ「伝票グループ」→「会計」
  if (msg.includes("group paid")) return "入金のあった会計には値引きできません"; // ★束 E（裁定583・0281）（E-Q6）
  if (msg.includes("not applicable")) return "承認前に伝票が締められたため適用できません";
  if (msg.includes("not open")) return "この伝票は締められています（申請できません）";
  if (msg.includes("already decided")) return "この申請は処理済みです";
  if (msg.includes("below prepaid")) return leaveYErrJa(msg)!; // ★案 Y（12/9）（値引きの承認）
  if (msg.includes("bad type")) return "種別が不正です";
  if (msg.includes("bad amount")) return "割引額の指定が不正です";
  if (msg.includes("bad reason")) return "理由は200字以内で入力してください";
  if (msg.includes("off duty")) return OFF_DUTY_STORE ? OFF_DUTY_TEXT_STORE : "出勤してからレジを開けます"; // ★0190（裁定436 ①a）: approval_request／approval_direct の打刻ゲート ★便 E（0197）: 打刻しない店は窓の案内
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}

// B4（mig0052）check_time_charge_apply エラーの日本語化（握り潰さない＝裁定準拠）
function timeErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  { const s = splitGuardJaOf(msg); if (s) return s; } // ★便 B の画面の便（0357）: split exceeds people・split copied
  if (msg.includes("has payments")) return "入金後は時間料金を反映できません（訂正は取消から）";
  { const y = leaveYErrJa(msg); if (y && !msg.includes("has payments")) return y; } // ★案 Y（12/9）: 'below prepaid'
  if (msg.includes("leave copied")) return LEAVE_COPIED_JA; // ★束 E-2（0283・頼み 2-b）
  if (msg.includes("not open")) return "この伝票は締められています（反映できません）";
  if (msg.includes("bad time settings")) return "店の時間料金が正しくありません（設定 › 料金・会計 で確認してください）";
  if (msg.includes("auto mode")) return "自動計算の店です（時間料金は会計タブで自動反映されます）"; // R-A3: check_extension_add の manual 専用ガード
  { const fv = firstVisitErrJa(msg); if (fv) return fv; } // ★0210（起票140）: no extension・not end
  if (isBillingLocked(msg)) return BILLING_LOCKED_MSG;
  if (msg.includes("off duty")) return OFF_DUTY_STORE ? OFF_DUTY_TEXT_STORE : "出勤してからレジを開けます"; // ★0190（裁定436 ①a）: check_time_charge_apply／check_extension_add の打刻ゲート ★便 E（0197）
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}

// B1/B2（mig0053）席操作エラーの日本語化（握り潰さない）
function seatErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  { const s = splitGuardJaOf(msg); if (s) return s; } // ★便 B の画面の便（0357）: split line
  if (msg.includes("seat occupied")) return "その席は使用中です";
  if (msg.includes("home seat")) return "主席は解除できません（席移動を使ってください）";
  if (msg.includes("not open")) return "締められています";
  if (msg.includes("same seat")) return "同じ席です";
  if (msg.includes("below prepaid")) return leaveYErrJa(msg)!; // ★案 Y（12/9）
  if (msg.includes("inactive seat")) return "無効な席です";
  if (msg.includes("bad seat")) return "席の指定が不正です";
  if (msg.includes("off duty")) return offDutyJa(); // ★0190（裁定436 ①a）: check_add_seat／remove_seat／move_seat の打刻ゲート ★束 E-2（食い違い 159）: 打刻しない店は窓の案内
  if (msg.includes("leave copied")) return LEAVE_COPIED_JA; // ★束 E-2（0283・頼み 2-b）
  if (msg.includes("not found")) return "その席は見つかりません（画面を開き直してください）"; // ★束 E-2（食い違い 159）
  if (isBillingLocked(msg)) return BILLING_LOCKED_MSG; // ★束 E-2（食い違い 159）
  if (msg.includes("forbidden")) return "権限がありません";
  return msg;
}

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto" };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
// ★裁定360（GV-8・便 GV-A）: セグメントのアイコン（注文＝リスト／指名・席＝人／会計＝カード）
const DTAB_ICON: Record<"order" | "nom" | "pay", React.ReactNode> = {
  order: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>,
  nom: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" /></svg>,
  pay: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18" /></svg>,
};

/** ★C-2（2026-11-13 通しの確かめ）: 入金の後、伝票を読み直す間に入金済み・残額の場所へ出す文 */
export const PAY_REFRESHING_JA = "反映中…";

/** ★2026-11-13（相談役 A）: 会計の残額が 0 のあいだ、延長の表など毎回は使わない節を畳む（開けば使える）。残額があるあいだは今のまま */
const PAY_DONE_NOTE = "入金は済んでいます。会計を完了してください。";
const PAY_DONE_WAIT_NOTE = "入金は済んでいます。先払いの答え（上の帯）の後に会計を完了できます。"; // ★h25 の小さい直し（食い違い 409・案 1）: 答えの無い先払いで「会計を完了」が押せない間の案内の字（字とボタンを合わせる）
/** ★h25 の小さい直し（食い違い 409・410・相談役 12/10）: 字を「。」「、」の後と、渡した文節の切れ目（cuts）の後で分け、1 つずつ inline-block で並べ、1 つの span で包む（包む要素が flex でも 1 つの塊のまま）＝段は区切りでだけ折れる（390・375・360 で見本）。字は 1 本の定数のまま・1 字も変えない（決まり：docs/tmp/draft_1208/night_1209/分け方の決まり_1210.md） */
function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] }) {
  const parts: string[] = []; let cur = "";
  for (const ch of text) { cur += ch; if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; } }
  if (cur) parts.push(cur);
  return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;
}
function PayDoneFold({ done, name, title, children }: { done: boolean; name: string; title: import("react").ReactNode; children: import("react").ReactNode }) {
  if (!done) return <>{children}</>;
  return <Fold name={name} title={title} summary="入金が済んだので畳んでいます（開けば使えます）">{children}</Fold>;
}

export default function RegisterBoard({
  seats, products, categories, casts, isManagerUp, showReserve, storeId, kioskNoms, castLevel = null, keepsAll = true,
}: {
  seats: Seat[]; products: Product[]; categories: Category[]; casts: Cast[]; isManagerUp: boolean;
  showReserve: boolean; storeId: string;
  /** ★裁定473（M-131・2026-11-10）: キャスト本人のセッションの段階（1＝注文のみ／2＝会計まで・キャスト以外は null）＝注文のみなら会計タブを出さない（RPC も check_pay／check_close で拒否） */
  castLevel?: 1 | 2 | null;
  /** ★裁定543-5（キープの行を読める人）: 自店のキープを全部読める人（オーナー・店長・顧客の権限のあるスタッフ）＝true。false＝レジの線の人（開いている伝票のお客様のキープだけ）＝床の一覧に注記を出す */
  keepsAll?: boolean;
  /** ★便 E（0196 用＝裁定448 §6-4）: 端末セッションのレジ＝kiosk_register_state の checks[].nominations（checkId → cast_id[]）。RLS で check_nominations が読めない端末でも顔チップを出す */
  kioskNoms?: Record<string, string[]>;
}) {
  const supabase = createClient();
  // ★0231（相談役 11/27 12:10）: 「注文のみ」（段階 1）のキャストには段階 2 の操作（人数・延長・延長パターン・席の移動・相席・削除・クリア・会計の分け・指名の名簿・外す・キープの登録）を出さない（関数も 0231 の assert_cast_register_level2 が断る）
  const orderOnly = castLevel === 1;
  // ★0231（相談役 11/27 12:10）: キャスト本人（段階を問わず）には「キャストに付ける」（drink_claim_submit_proxy）と申告の「取消」（drink_claim_void）を出さない＝関数にキャストの枝が無い・キャストの申告はマイページ
  const castSelf = castLevel !== null;
  // タブ（canonical の register セグメント。顧客・ボトルタブは顧客 UI 実装時に追加）
  const [tab, setTab] = useState<RegTab>("floor"); // ★便 5: レジの頭の切り替え
  // ★見やすさ 1 の後半（10:02 の C）: 題の横の［予約 N］＝今日の営業日の予約（予約・承認待ち）の数（読み 1 本・head の数だけ）。?tab=reserve（ホームの予約のリンク・端末のナビ）で予約を開く（前は読まれずに卓席が開いていた）
  const [rsvToday, setRsvToday] = useState<number | null>(null);
  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("tab") === "reserve" && showReserve) setTab("reserve");
  }, []);
  const [openMap, setOpenMap] = useState<Record<string, string>>({});
  // 段R2: 伝票詳細の3タブ（注文／指名・席／会計）＝現行カード縦積みの収容先を切り替えるだけ。
  //   ★どのカードも中身・RPC・引数は1文字も変えていない（表示位置だけの再配置）。
  const [dtab, setDtab] = useState<"order" | "nom" | "pay">("order");
  const [againOpenId, setAgainOpenId] = useState<string | null>(null); // ★見やすさ 2 の R（相談役 12/18 13:26）: 「↻ もう一度」を開いている伝票の id（始めは閉じる・別の伝票や頁を移ると閉じる）
  const [headVw, setHeadVw] = useState(1280); // ★門 7: 頭のキャストの行の幅（1 行に入らない時は「ほか N」）
  useEffect(() => { const f = () => setHeadVw(window.innerWidth); f(); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  // ★0152（裁定298／299）: 紹介の入口（紹介者 picker・method・率／額・負担・メモ）。p_idem_key は client で uuid を生成（規約 9 と同列）
  const [referrers, setReferrers] = useState<Referrer[]>([]);
  const [referral, setReferral] = useState<CheckReferral | null>(null);
  const [refPick, setRefPick] = useState<string | null>(null);
  const [refMethod, setRefMethod] = useState("set_rate");
  const [refValue, setRefValue] = useState("");
  const [refBurden, setRefBurden] = useState("store");
  const [refMemo, setRefMemo] = useState("");
  // 段R2: 席タイルの会計金額・着卓キャスト・低在庫（いずれも既存テーブルの読取＝presentation）
  const [openTotal, setOpenTotal] = useState<Record<string, number>>({});
  const [openPaidKnown, setOpenPaidKnown] = useState(false); // ★便 4 の 4: openPaid を読めたか（読めない時は額を赤にしない）
  const [openPaid, setOpenPaid] = useState<Record<string, number>>({}); // ★見やすさ 1（4・一部入金）: checkId → 入金の和（読めない時は空＝今の合計のまま）
  const [openNoms, setOpenNoms] = useState<Record<string, string[]>>({});
  const [openCusts, setOpenCusts] = useState<Record<string, string[]>>({}); // ★便 S（S-5）: checkId → お客様名[]（position 順・卓タイルの 1 行）
  const [nomConflict, setNomConflict] = useState<string | null>(null); // ★裁定415（S-7）: 他卓に着卓中のキャストをタップ→ダイアログ（cast id）
  const [stockOf, setStockOf] = useState<Record<string, number>>({});
  // ★下書き 12/8（食い違い 310 案 A）: 裁定217 の端末ローカルの「最近使った」（recentIds／noteRecent・localStorage nox.register.recent.*）は外した。
  //   表示は便 GV-C C-6（GV-44）の「この伝票の注文履歴」だけ（記録しても読む所が無かった）。
  // ★席種のタブ（Agoora 12/1 19:21）: 床の卓を席種で絞る（表示だけ・空席も出す）。選んだタブはこの端末に店ごとに覚える（無い席種を覚えていたら「すべて」）
  const seatTabKey = seatTabStorageKeyOf(storeId);
  const [seatTab, setSeatTab] = useState<string>(SEAT_TAB_ALL);
  useEffect(() => {
    try { const v = window.localStorage.getItem(seatTabKey); if (v) setSeatTab(v); }
    catch { /* 保存領域が使えない環境＝「すべて」のまま（表示だけの補助） */ }
  }, [seatTabKey]);
  const pickSeatTab = (k: string) => {
    setSeatTab(k);
    try { window.localStorage.setItem(seatTabKey, k); } catch { /* 同上 */ }
  };
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  // ★裁定368／370（便 GV-A）: お客様モーダルの対象行・伝票のお客様名（check_customer_names＝1 クエリ）・ボトル投入直後の自動オープン（この伝票を開いてから増えたボトル行だけ）
  const [custPick, setCustPick] = useState<CustomerPickTarget | null>(null);
  const [custNames, setCustNames] = useState<Map<string, string>>(new Map());
  const seenLineIds = useRef<{ checkId: string; ids: Set<string> } | null>(null);
  const loadCustNames = useCallback(async (checkId: string) => {
    const { data } = await supabase.rpc("check_customer_names", { p_check_id: checkId });
    const rows = ((data ?? []) as { customer_id: string; name: string; pos?: number }[]).slice().sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0)); // ★便 X13-G W-3: 並び＝pos（最初の 1 人＝来店のお客様）
    setCustNames(new Map(rows.map((r) => [r.customer_id, r.name])));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // B1/B2: 追加席（相席）の占有マップ seat_id→ホスト伝票 id（フロアの「同一会計」表示・タップで
  //   union consult がホスト伝票を返す）。primaryOf は checkId→主席 seat_id（ホスト名の解決用）。
  const [addMap, setAddMap] = useState<Record<string, string>>({});
  const [primaryOf, setPrimaryOf] = useState<Record<string, string>>({});
  const [openStarted, setOpenStarted] = useState<Record<string, string>>({}); // 段B: 主席 seat_id→started_at（floor 滞在）
  // レジ時間UX R2: 主席 seat_id→時間スナップ（卓タイルの時間ステータス用）。checks 直 SELECT の列追加のみ
  //   （RLS は行スコープ＝列追加は素通り・段B started_at 追加と同じ presentation 扱い）。
  //   ★R-A4（0089）: 表示は両モード共通（スナップは manual 店も凍結済み）＝store の time_mode 取得は不要になった。
  const [openTime, setOpenTime] = useState<Record<string, { setMin: number; extMin: number; timePer: string; people: number | null; firstVisit?: boolean; timeEnd?: string }>>({}); // ★0210: 初回の 2 値（旗の後ろで読む）
  const [openPrepay, setOpenPrepay] = useState<Record<string, { endAt: string; endSettledAt: string | null; paidA: boolean }>>({}); // ★P（12/9）: 主席 seat_id→先払い（end_at があって入金の読めた卓だけ・旗 0285 の後ろ）
  // レジ時間UX R1: 開卓モーダル（フリー卓タップ→即 open を廃止・人数は任意＝空欄なら null 送信）
  const [openSeatTarget, setOpenSeatTarget] = useState<Seat | null>(null);
  const [pickSeatId, setPickSeatId] = useState<string | null>(null); // ★見やすさ 1 の後半（見-4・相談役 12/18 09:53 の 4）: 卓を押して伝票を読み込む間だけ、その卓に「選んでいる」の印（開卓の窓の間は openSeatTarget で見る）
  const [openPeople, setOpenPeople] = useState("");
  // ★便 GV-C C-2（352 追補1）: 開卓時のお客様（任意）＝377 の共通顧客選択（select＝選ぶだけ）→開卓直後に check_customer_add で来店名義へ
  // ★お客様 2 人以上（相談役 12/12 20:25・案 A）: 並び＝[1 人目（来店の名義）, 2 人目, …]・openCust＝1 人目（指名と見込みは今のまま 1 人目に付く）
  const [openCustList, setOpenCustList] = useState<OpenCust[]>([]);
  const openCust: OpenCust | null = openCustList[0] ?? null;
  const [openCustPick, setOpenCustPick] = useState(false);
  const [openCustAddMode, setOpenCustAddMode] = useState(false); // true＝「＋お客様を足す」から開いた（2 段目の指名を出さない・並びの後ろへ足す）
  // ★裁定591（N-3）: 開卓の指名（2 段目で決めた名簿・担当の並び＝customers.cast_id 由来の配列）。openNomAt＝お客様の窓を 2 段目から開く（「指名 … 変更」）
  const [openSeatNoms, setOpenSeatNoms] = useState<OpenNom[]>([]);
  const [openCustTantou, setOpenCustTantou] = useState<string[]>([]);
  const [openNomAt, setOpenNomAt] = useState<PickedCustomer | null>(null);
  const [openNomPick, setOpenNomPick] = useState(false); // ★便 D（相談役 12/21 夜）: 開卓の窓の［＋ 指名を追加する］の窓
  const [openBusy, setOpenBusy] = useState(false);
  // R2-a（mig0098 R2-5）: 開卓時ルール手動選択。""=自動（優先順位で決定）＝p_set_rule_id 省略。
  //   候補は当該店の有効 set ルール（pricing_rules 直読・owner/manager のみ取得＝staff/cast は既定固定）。
  //   0〜1件の店はセレクタ非表示（現行と同じ見た目）。
  const [setRules, setSetRules] = useState<{ id: string; amount: number; duration_min: number | null; seat_kind: string | null; time_from_min: number | null; time_to_min: number | null }[]>([]);
  const [openRuleSel, setOpenRuleSel] = useState("");
  // ★便 X13-G W-14: 開卓の見込み用＝店の料金設定と set／vip_charge のルール（表示だけ・権威は check_open）
  const [estRules, setEstRules] = useState<EstimateRule[]>([]);
  const [estStore, setEstStore] = useState<(EstimateStore & { cutoff: string }) | null>(null);
  // ★0201d（裁定478）: 定休日の開卓＝店長以上に「臨時営業にしますか？」→「料金は何曜日と同じ？」→ register_special_open → 開卓をやり直す。キャスト・スタッフは案内だけ
  const [spAsk, setSpAsk] = useState<{ closed: boolean; step: "ask" | "dow" } | null>(null);
  const [spNote, setSpNote] = useState<string | null>(null);
  const [spDows, setSpDows] = useState<number[]>([]);
  const [todayPriceDow, setTodayPriceDow] = useState<number | null>(null); // 今日の営業日の臨時営業の料金の曜日（見込みの曜日）
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const [{ data: rs }, { data: st }] = await Promise.all([
        supabase.from("pricing_rules").select("id, fee_kind, amount, duration_min, seat_kind, dow_mask, time_from_min, time_to_min, category_id, billing_unit, priority, created_at, name, tax_category")
          .eq("store_id", storeId).in("fee_kind", ["set", "vip_charge"]).eq("is_active", true),
        supabase.from("stores").select("set_fee, set_min, time_per, service_rate, round_unit, round_mode, business_tax_status, price_display, tax_rounding, settings_json").eq("id", storeId).maybeSingle(),
      ]);
      if (!alive) return;
      setEstRules((rs ?? []) as EstimateRule[]);
      if (st) { const sj = (st.settings_json ?? {}) as Record<string, unknown>; OFF_DUTY_STORE = storeDecidesPunchOf(sj); /* ★便 E（0197） */ setEstStore({ ...(st as unknown as EstimateStore), cutoff: typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? (sj.biz_cutoff_hm as string) : "06:00" }); }
      if (mig0201dOn()) { // ★0201d: 料金の曜日の候補（定休でない曜日）と今日の営業日の臨時営業
        const cut = st && typeof (st.settings_json as Record<string, unknown> | null)?.biz_cutoff_hm === "string" ? String((st.settings_json as Record<string, unknown>).biz_cutoff_hm) : "06:00";
        const j = new Date(Date.now() + 9 * 3600_000); const [ch, cm] = cut.split(":").map(Number);
        if (j.getUTCHours() * 60 + j.getUTCMinutes() < (ch || 0) * 60 + (cm || 0)) j.setUTCDate(j.getUTCDate() - 1);
        const bizd = j.toISOString().slice(0, 10);
        const [{ data: bh }, { data: sd }] = await Promise.all([
          supabase.from("store_business_hours").select("dow, is_closed").eq("store_id", storeId),
          supabase.from("store_special_days").select("kind, price_dow").eq("store_id", storeId).eq("day", bizd).maybeSingle(),
        ]);
        if (!alive) return;
        setSpDows(priceDowChoicesOf((bh ?? []) as { dow: number; is_closed: boolean }[]));
        const r = sd as { kind: string; price_dow: number | null } | null;
        setTodayPriceDow(r && r.kind === "open" ? r.price_dow : null);
      }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  useEffect(() => {
    if (!isManagerUp) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("pricing_rules")
        .select("id, amount, duration_min, seat_kind, time_from_min, time_to_min")
        .eq("store_id", storeId).eq("fee_kind", "set").eq("is_active", true)
        .order("priority").order("created_at");
      if (alive) setSetRules((data ?? []) as typeof setRules);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, isManagerUp]);
  // ルールの表示ラベル: 「¥額/分」＋条件の要約（席種・時間帯）。pricing_rules に名前列は無い。
  const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const setRuleLabel = (r: (typeof setRules)[number]) =>
    `¥${r.amount.toLocaleString()}/${r.duration_min ?? "店既定"}分` +
    (r.seat_kind ? `・${r.seat_kind}` : "") +
    (r.time_from_min != null && r.time_to_min != null ? `・${hm(r.time_from_min)}-${hm(r.time_to_min)}` : "");
  // ★116-UI（D2・設計ロック §2）: 開卓時の料金区分セレクタ。active 区分 0件=非表示・無送信=現行同値。
  //   1件以上=表示（sort 順）・既定=sort 最小・「指定なし」は置かない（「通常」を区分として作る運用）。
  //   取得は setRules と同型の owner/manager 直読（RLS select policy も owner/manager のみ＝
  //   staff/cast は 0行→セレクタ非表示→区分なし開栓＝現行同値・kiosk は本レーン対象外）。
  const [openCats, setOpenCats] = useState<{ id: string; name: string; first_visit?: boolean | null }[]>([]);
  const [openCatSel, setOpenCatSel] = useState("");
  useEffect(() => {
    if (mig0210On()) {
      // ★0210（起票140・相談役 11/25）: 開卓できる人は全員が区分（初回料金）を選べる＝register_open_categories（スタッフ・キャスト・端末も・RLS は変えない）
      let alive0210 = true;
      void (async () => {
        const { data } = await supabase.rpc("register_open_categories", { p_store_id: storeId });
        if (alive0210) setOpenCats(((data ?? []) as { id: string; name: string; first_visit: boolean }[]).map((c) => ({ id: c.id, name: c.name, first_visit: c.first_visit })));
      })();
      return () => { alive0210 = false; };
    }
    if (!isManagerUp) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("pricing_categories")
        .select("id, name")
        .eq("store_id", storeId).eq("is_active", true)
        .order("sort").order("name");
      if (alive) setOpenCats((data ?? []) as typeof openCats);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, isManagerUp]);
  // ★0210（起票140・相談役 11/25）: 来店の記録がある客で初回の区分を選んだら注意だけ（止めない）＝customers.last_visit_at（読めない役割は注意なし）
  const [openCustLastVisit, setOpenCustLastVisit] = useState<string | null>(null);
  useEffect(() => {
    setOpenCustLastVisit(null);
    if (!mig0210On() || !openCust) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("customers").select("last_visit_at").eq("id", openCust.id).maybeSingle();
      if (alive) setOpenCustLastVisit(((data as { last_visit_at?: string | null } | null)?.last_visit_at) ?? null);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openCust?.id]);
  // ★0210: 札の色（黄＝あと 10 分・赤＝時間）
  const fvToneStyle = (tone: FirstVisitTone): React.CSSProperties => tone === "bad" ? { color: "var(--bad)", fontWeight: 700 } : tone === "warn" ? { color: "var(--warn, #e0b341)", fontWeight: 700 } : { color: "var(--v2-text)", fontWeight: 600 };
  // ★P（12/9・Agoora「居続けは目立つ色で」）: 先払いの札の色（居続け＝赤の字に薄い赤の地と枠・ほか＝初回の札のふつうと同じ）
  const prepayToneStyle = (tone: PrepayBadge["tone"]): React.CSSProperties => tone === "bad" ? { color: "var(--bad)", fontWeight: 800, background: "var(--danger-soft)", border: "1px solid var(--danger-bd)", borderRadius: 6, padding: "0 6px", display: "inline-block" } : { color: "var(--v2-text)", fontWeight: 600 };
  // E8-1 ⑤: 「本日出勤」＝最終打刻が 'in' のキャスト（直近20h の punches・表示順とバッジのみの近似）。
  //   RLS は自店スコープ＝直 SELECT 可。金額・按分・RPC には一切関与しない。
  const [todayIds, setTodayIds] = useState<Set<string>>(new Set());
  // ★B3 裁定209（#64）: 営業日の attendance にあるキャスト＝「出勤中」（読取 1・表示専用）
  const [attendIds, setAttendIds] = useState<Set<string>>(new Set());
  // ★裁定322（便 X-11-5）: 当日の確定シフトがある cast（③未出勤（シフトあり）の判定）。attendance と同じ effect で読む（読取 +1・表示専用）
  const [shiftIds, setShiftIds] = useState<Set<string>>(new Set());
  const [outIds, setOutIds] = useState<Set<string>>(new Set()); // ★便 M2 M-18: 当日の最終打刻が out（退勤）
  const [lateEta, setLateEta] = useState<Map<string, string>>(new Map()); // ★便 M2 M-18（補遺）: 遅刻連絡（attendance late＋eta）＝「遅刻連絡 見込み HH:MM」
  const [todayShifts, setTodayShifts] = useState<{ cast_id: string; start_hm: string }[]>([]); // ★便 M2 M-18: 遅刻の判定（開始を過ぎて打刻なし）
  // ★B3 裁定210（#64）: cast_ranks（読取 1）→ cast id → ランク名。RLS で 0 行のロール（staff）は空 Map＝要素非表示
  const [rankNames, setRankNames] = useState<Map<string, string>>(new Map());
  // 営業日切替（settings_json.biz_cutoff_hm・既存の stores 読取から拾う＝新規クエリ 0）
  const [cutoffHm, setCutoffHm] = useState("06:00");
  useEffect(() => { // ★見やすさ 1 の後半（10:02 の C）: 今日の営業日の予約の数（予約・承認待ち）。読めない役は数を出さない（［予約］だけ）
    if (!showReserve || !storeId) return;
    let alive = true;
    const r = bizDateRange(bizDateOf(new Date().toISOString(), cutoffHm), cutoffHm);
    void supabase.from("reservations").select("id", { count: "exact", head: true }).eq("store_id", storeId).in("status", ["booked", "pending"])
      .gte("reserved_at", r.startIso).lt("reserved_at", r.endIso)
      .then(({ count, error }) => { if (alive) setRsvToday(error ? null : (count ?? 0)); });
    return () => { alive = false; };
  }, [showReserve, storeId, cutoffHm, tab]);
  // E8-1 #8/⑤: キャストドリンクの対象指定モーダル（product=タップ時・line=明細行の後付け）
  const [drinkPick, setDrinkPick] = useState<{ mode: "line"; lineId: string } | { mode: "product"; product: Product } | null>(null);
  // E8-1 ④: 入金モーダル（BANZEN register-table.tsx:360-483 写経・NOX 4値）
  const [payModal, setPayModal] = useState(false);
  // ★#173（相談役 11/26 22:10 の段ウ・0234 と組）: 入金の二度押し止め＝送っている間はボタンを止める（ref は同じ描画の中の 2 回目も止める）・冪等キーは窓を開いたときに作り直し、成功するまで同じキーを使う（再送は前の入金を返す）
  const [payBusy, setPayBusy] = useState(false);
  const payBusyRef = useRef(false);
  const payIdemRef = useRef<string | null>(null);
  // E8-1 #9: 人数±（check_set_people・mig0090）
  const [peopleBusy, setPeopleBusy] = useState(false);
  // ★束 E（裁定583・0281）: 卓の「途中で帰る」の窓（人数・帰る時刻・目安・ボタン 2 つ）と、この伝票の途中で帰った記録（check_leaves）
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveN, setLeaveN] = useState(1);
  const [leaveTime, setLeaveTime] = useState("");
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveMsg, setLeaveMsg] = useState<string | null>(null);
  const [leaves, setLeaves] = useState<LeaveRow[]>([]);
  // ★束 E-2（0283〜0285）: 写した行（頼み 2-c）・着席の直し（S1）・「＋」の窓・人数を直す・終わりの予定（S3）・時刻を過ぎた後の答え（S4）
  const [exts, setExts] = useState<ExtRow[]>([]); // ★束 E-3（U1）: 延長の回（新しい版の伝票）
  const [extAct, setExtAct] = useState<{ ext: ExtRow; kind: "cancel" | "correct"; reason: string; ruleId: string; busy: boolean; msg: string | null } | null>(null);
  const [copies, setCopies] = useState<{ id: string; leave_src_line_id: string | null; pay_group: string }[]>([]);
  const [startFix, setStartFix] = useState<{ time: string; busy: boolean; msg: string | null } | null>(null);
  const [joinAsk, setJoinAsk] = useState<number | null>(null);
  const [qtyFix, setQtyFix] = useState<{ id: string; name: string; qty: number; busy: boolean; msg: string | null } | null>(null);
  // ★便 B の画面の便（相談役 12/21 夕・0357）: 人数の行を会計で分ける窓（id＝元の行・want＝合わせて N 名・counts＝会計ごとの人数・change＝合計が変わる時の前と後）
  const [splitWin, setSplitWin] = useState<{ id: string; name: string; src: string; want: number; counts: Record<string, number>; busy: boolean; msg: string | null; change: { before: number; after: number } | null } | null>(null);
  const [endEdit, setEndEdit] = useState<{ time: string; busy: boolean; msg: string | null } | null>(null);
  const [stay, setStay] = useState<{ leaveId: string | null; hm: string; n: number; max: number; until: string; busy: boolean; msg: string | null } | null>(null);
  const [peopleMsg, setPeopleMsgRaw] = useState<string | null>(null);
  const setPeopleMsg = useCallback((m: string | null) => setPeopleMsgRaw(m == null ? m : c3ErrJa(m)), []); // ★C層③ 写像
  // E8-1 ⑦: 「＋会計を分ける」で作った未使用グループ（明細に載れば knownGroups へ自然合流）
  const [extraGroups, setExtraGroups] = useState<string[]>([]);
  // E8-1 ⑥: 卓起点予約（開卓モーダル→「予約を入れる」→予約タブへ卓プリフィル）
  const [reservePrefillSeat, setReservePrefillSeat] = useState<string | null>(null);
  // E8-1b F2: 指名カード内のローカルメッセージ（旧 setMsg はフロアでしか描画されない＝エラー非表示バグの是正）
  const [feeMsg, setFeeMsgRaw] = useState<Notice | null>(null);
  const setFeeMsg = useCallback((n: Notice | null) => setFeeMsgRaw(n && n.kind === "bad" ? { ...n, text: c3ErrJa(n.text) } : n), []); // ★C層③ 写像
  // E8-1b F3: 席操作の視覚選択モーダル（相席追加 / 席移動）
  const [seatPick, setSeatPick] = useState<"add" | "move" | null>(null);
  // E8-1b F5（mig0091）: 明細グループ付け替えモーダル（対象行 id）
  const [groupPick, setGroupPick] = useState<string | null>(null);
  // E8-1b F6: close 後モーダル（合計・お釣り・再印刷・簡易領収書）
  const [closeInfo, setCloseInfo] = useState<{ checkId: string; total: number; change: number | null; groups: string[]; later?: boolean; day?: string } | null>(null); // ★裁定514-2: later＝会計済みの伝票を後から開いた（領収書を後から出す）
  // ★DP1 P2 b#16: 伝票取消をモーダル化（モック billhead の danger ボタン→確認ダイアログ）。
  //   旧実装は window.prompt で理由を取っていた＝ブラウザ既定 UI で、取消対象・金額を確認できなかった。
  // ★DP1 P2 b#22: 商品をクリア（モック cart の clearItems）。確認モーダルを挟む。
  const [clearModal, setClearModal] = useState(false);
  const [clearBusy, setClearBusy] = useState(false);
  const [voidModal, setVoidModal] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [voidChip, setVoidChip] = useState<VoidReasonChip | null>(null); // ★便 E: 選んだ理由の札（送るのは「札：書き足し」）
  // R2-c（mig0099）: 正式領収書の発行（E8-1c の揮発分割 UI を receipt_issue 結線へ置換）。
  //   複数枚は「複数回発行」で表現（1枚=台帳1行・Σamount ≤ 伝票総額はサーバがガード）。
  //   採番 R-連番・QR（公開 URL /r/{token}）・印刷は発行済み一覧から。
  type RcptIssued = { id: string; serial: number; token: string; amount: number;
    expires_on: string; biz_date: string; store_name: string; name: string; note: string };
  const [rcptForm, setRcptForm] = useState<{ amount: string; name: string; note: string }>({ amount: "", name: "", note: "" });
  const [rcptDefaultDesc, setRcptDefaultDesc] = useState(""); // ★追補 2 同乗 R-6（裁定422 候補）: 但し書きの既定（stores.receipt_default_desc・フラグ true のときだけ読む）
  const [rcptIssued, setRcptIssued] = useState<RcptIssued[]>([]);
  const [rcptBusy, setRcptBusy] = useState(false);
  const [rcptMsg, setRcptMsg] = useState<string | null>(null);
  // ★便 X-8-8: 領収書 QR の全画面表示（白背景・閉じる）＝公開 URL を持つ
  const [qrFull, setQrFull] = useState<string | null>(null);
  // ★便 X-8-9: 残額 ¥0 のときの「取消して分け直す」＝確認（理由任意）→ 既存 receipt_issue_void を発行済みの枚数ぶん → 金額欄が再表示（番号は再利用しない＝RPC の採番は max+1）
  const [resplit, setResplit] = useState<{ open: boolean; reason: string; busy: boolean }>({ open: false, reason: "", busy: false });
  // ★裁定320（便 X-10-2）: 領収書の分割発行 UI。行（金額・宛名・但し書き）・最後の行は自動残額（残額 − 他の行の合計）・「行を追加」・合計＝残額で「n 枚を発行」
  //   → 既存 receipt_issue を 1 枚ずつ順に・失敗はその行で停止（発行済みは残す）。「取消して分け直す」の後はこの UI を既定で開く
  type SplitRow = { amount: string; name: string; note: string };
  const SPLIT_BLANK: SplitRow = { amount: "", name: "", note: "" };
  const [split, setSplit] = useState<{ open: boolean; rows: SplitRow[]; busy: boolean }>({ open: false, rows: [], busy: false });
  const openSplit = () => setSplit({ open: true, rows: [{ ...SPLIT_BLANK }, { ...SPLIT_BLANK }], busy: false });
  // ★裁定314（0158・便 AB-7）: 「キープ済み」の行＝bottle_keeps.check_line_id がその明細行を指す（厳密）。旧: 注文者×商品×開栓日時の近似（便 X-8-10）は撤去
  const [keptLineIds, setKeptLineIds] = useState<Set<string>>(new Set());
  const [storeName, setStoreName] = useState("");
  const [invoiceRegNo, setInvoiceRegNo] = useState(""); // 適格請求書の登録番号（★裁定536＝料金・会計の列 stores.invoice_reg_no・「登録済み」のときだけ・空=行を出さない）
  const [invoiceRegOn, setInvoiceRegOn] = useState<string | null>(null); // ★119: 店のインボイス登録日（stores.invoice_registered_on・空＝比べない）
  const [rcptCutoff, setRcptCutoff] = useState<string | null>("06:00"); // ★119: 会計の営業日の切替時刻（receipt_issue と同じ読み）
  const [closeBizDay, setCloseBizDay] = useState<string | null>(null); // ★119: 会計完了の窓の伝票の会計の営業日（閉じた時刻から）
  const [payMethodsOn, setPayMethodsOn] = useState<{ card: boolean; emoney: boolean; qr: boolean }>({ card: true, emoney: false, qr: false }); // ★0164（便 W5-2b）: 入金ボタンの出し分け（現金は常に）
  const [taxInclusive, setTaxInclusive] = useState(false); // ★0164（便 W5-2b）: 内税表示の店＝金額表記の印（計算は不変）
  const [arEnabled, setArEnabled] = useState(false); // ★0155（裁定309-1・便 S-2）: settings_json.ar_enabled＝false の店は支払方法「売掛」を出さない（サーバの 'ar disabled' が本体＝二重防御）
  const [checkSeats, setCheckSeats] = useState<CheckSeatRow[]>([]);
  const [seatMsg, setSeatMsgRaw] = useState<string | null>(null);
  const setSeatMsg = useCallback((m: string | null) => setSeatMsgRaw(m == null ? m : c3ErrJa(m)), []); // ★C層③ 写像
  const [check, setCheck] = useState<CheckRow | null>(null);
  // ★C層③（設計書 v1 §4 面 b）: reopen_flow（flag_enabled＝店舗行→org 行→false）。flag off＝関所の先回りも合算も導線不在。新規読取 1。
  const [reopenFlag, setReopenFlag] = useState(false);
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void supabase.rpc("flag_enabled", { p_key: "reopen_flow", p_store_id: storeId })
      .then(({ data }) => { if (alive) setReopenFlag(data === true); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  // ★C層③（C③-2／C③-15）: 表示中の伝票の営業日（biz_date_of と同じ純関数 bizDateOf・cutoff は既存の stores 読取）に
  //   daily_reports 行があり解除中でなければ「締め済み」＝UI で先回り無効化（RPC の 'day closed' が本体＝二重）。
  //   伝票 id ごとに 1 回読む（新規読取 1・cast は RLS で 0 行＝false＝RPC 側の raise が写像される）。
  const [dayClosed, setDayClosed] = useState(false);
  useEffect(() => {
    if (!check || !reopenFlag) { setDayClosed(false); return; }
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("daily_reports").select("reopened_at, reclosed_at")
        .eq("store_id", check.store_id).eq("biz_date", bizDateOf(check.started_at, cutoffHm)).maybeSingle();
      if (!alive) return;
      const d = data as { reopened_at: string | null; reclosed_at: string | null } | null;
      setDayClosed(!!d && !(d.reopened_at && !d.reclosed_at));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check?.id, reopenFlag, cutoffHm]);
  // ★C層③（C③-6〜8）: 合算モーダル（into＝同店の open 伝票・理由必須・idem uuid・check_merge）
  const [mergeModal, setMergeModal] = useState(false);
  const [mergeInto, setMergeInto] = useState("");
  const [mergeReason, setMergeReason] = useState("");
  const [mergeBusy, setMergeBusy] = useState(false);
  const [mergeErr, setMergeErr] = useState<string | null>(null); // ★169（12/8）: 合算の失敗は窓の中に出す（前は伝票の画面＝窓の裏）
  const [lines, setLines] = useState<Line[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [payRefreshing, setPayRefreshing] = useState(false); // ★C-2（2026-11-13）: 入金の後、伝票を読み直す間は入金済み・残額を「反映中…」（古い額を見せない）
  // キャストドリンク（mig0066/0067）: この伝票の確定済み claim（line_id → claim）と、
  //   キャスト選択を開いている行（null=閉）。どちらも表示状態のみ＝money 導線は RPC が権威。
  const [claims, setClaims] = useState<DrinkClaim[]>([]);
  // E8-1 ⑤: 行内 select（旧 claimPick）は CastPicker モーダル（drinkPick）へ置換＝state 撤去
  const [claimMsg, setClaimMsg] = useState<string | null>(null);
  // ★0124（裁定111）: 課金は名簿保存からの派生＝check_set_nominations 1本（旧 check_shimei_add /
  //   check_dohan_add のボタン経路と feeCast/idem_key state は撤去）。額のプレビューは出さない
  //   （解決はサーバ＝行の「自動加算」表示は伝票に書かれた凍結値だけを読む＝裁定61-2 と同じ規律）。
  const [feeBusy, setFeeBusy] = useState(false);
  // ★#48b: backbar 延長の分割型＝「▾」で ext_menu_snap（開栓時凍結）の一覧から選択。snap 2件以上のみ表示。
  const [extBarMenu, setExtBarMenu] = useState(false);
  const [claimBusy, setClaimBusy] = useState(false);

  // F4b レシート印刷: printer_enabled は route 経由（printer_config は deny-all）＝false/取得失敗ならボタン非表示（fail-closed）
  const [printerEnabled, setPrinterEnabled] = useState(false);
  // クローズ成功時に立つ印刷カード（closeCheck は伝票画面を閉じるため、印刷はこのカードから）
  const [printCard, setPrintCard] = useState<{ checkId: string; groups: string[] } | null>(null);
  const [printMsg, setPrintMsg] = useState<Record<string, string>>({}); // pay_group → 状態表示
  useEffect(() => {
    let alive = true;
    fetch("/api/print/jobs")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (alive && j) setPrinterEnabled(j.printer_enabled === true); })
      .catch(() => undefined);
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function enqueuePrint(checkId: string, g: string) {
    const { data, error } = await supabase.rpc("print_enqueue", { p_check_id: checkId, p_pay_group: g });
    if (error) {
      setPrintMsg((m) => ({ ...m, [g]: error.message.includes("printer disabled") ? "プリンタが無効です" : error.message.includes("off duty") ? offDutyActionTextOf(OFF_DUTY_STORE) /* ★裁定472（0268）: print_enqueue の打刻の柵 ★束 N1 門の前（12/3 決め 8-2）: 印刷はレジを開く話でない＝ドリンクの申告と同じ「出勤してから操作できます」の部品（打刻しない店は窓の案内） */ : `失敗: ${error.message}` }));
      return;
    }
    const r = data as { is_reprint: boolean; already_queued: boolean };
    setPrintMsg((m) => ({
      ...m,
      [g]: r.already_queued ? "印刷待ちに追加済みです" : r.is_reprint ? "印刷します（再発行）" : "印刷します",
    }));
  }
  const [noms, setNoms] = useState<Nom[]>([]);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [msg, setMsgRaw] = useState<Notice | null>(null);
  // ★C層③: bad 文言は c3ErrJa で写像してから置く（呼出側の setMsg(error.message) は不変＝RPC 文言を隠さず翻訳するだけ）
  const setMsg = useCallback((n: Notice | null) => setMsgRaw(n && n.kind === "bad" ? { ...n, text: c3ErrJa(n.text) } : n), []);
  // B4（mig0052）時間料金: time_mode は非スナップ＝伝票の store の live 値で判定（裁定(g)）。
  //   timeCalc は check_time_charge_apply の返値内訳（表示専用）。timeMsg はカード内エラー。
  const [timeMode, setTimeMode] = useState("manual");
  const [timeCalc, setTimeCalc] = useState<TimeCalc | null>(null);
  const [timeMsg, setTimeMsgRaw] = useState<string | null>(null);
  const setTimeMsg = useCallback((m: string | null) => setTimeMsgRaw(m == null ? m : c3ErrJa(m)), []); // ★C層③ 写像
  // 経過時間の分表示用の時刻 tick（open 伝票がある間だけ 30 秒ごと更新＝分単位で十分）
  // 経過時間の分表示用の時刻 tick（open 伝票 or 占有卓がある間だけ 30 秒ごと更新＝分単位で十分・段B floor 滞在にも使う）
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const hasLive = (check && check.status === "open") || Object.keys(openMap).length > 0;
    if (!hasLive) return;
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [check, openMap]);

  // フォーム状態
  // ★R-2b（裁定100）: 卓1値の nomType を廃止＝キャスト別の 種別（本/場内/フリー）＋同伴（別軸）。
  const [nomKinds, setNomKinds] = useState<Record<string, "hon" | "jonai" | "free">>({});
  const [nomDohan, setNomDohan] = useState<Record<string, boolean>>({});
  const [nomWeights, setNomWeights] = useState<Record<string, number>>({});
  // ★0124（裁定111-2）: 行内の同伴人数ステッパー（既定1）。保存時に dohan_count で送る＝
  //   RPC が同伴料行ちょうど1本のときだけ qty を同期（手動取消・複数行は no-op＝判断H）。
  const [nomDohanN, setNomDohanN] = useState<Record<string, number>>({});
  // ★0169（裁定341・X-13-29・便 P169）: 場内→本指名の切替ダイアログ（店長以上）。チェック「既出のドリンクも本指名の率にする」は既定オフ＝非遡及。
  //   確定＝名簿保存（check_set_nominations）→ オンなら check_nomination_rate_apply（監査「指名切替に伴う率変更」）。
  const [rateDlg, setRateDlg] = useState<{ castId: string; name: string; kinds: Record<string, "hon" | "jonai" | "free">; weights: Record<string, number>; apply: boolean } | null>(null);
  const [rateBusy, setRateBusy] = useState(false);
  // ★0124（裁定111-3）: %・人数の連続入力は blur で1回保存＝キーストロークごとの RPC を避ける。
  //   トグル系（種別/同伴/名簿タップ/均等）は即時保存。dirty は入力系の未保存編集の有無。
  const [nomDirty, setNomDirty] = useState(false);
  const [prodGroup, setProdGroup] = useState("A"); // 段B: タイル追加先の伝票グループ（既定 A）
  // 段0R 第1陣: カテゴリチップの絞り込み（""=すべて）。表示のみ・取得も RPC も不変。
  const [catFilter, setCatFilter] = useState("");
  const [cName, setCName] = useState("");
  const [cPrice, setCPrice] = useState(0);
  const [cKind, setCKind] = useState("charge"); // R-A2: 既定から set を外す（セットは 0089 で自動化＝手打ち封じ）
  const [cGroup, setCGroup] = useState("A");
  const [payGroup, setPayGroup] = useState("A");
  // ★便 E（相談役 12/21 夜の 7 の 1）: 伝票（卓）が替わったら、画面だけの空の会計（extraGroups）は持って行かない。前の伝票の空の会計を選んでいたら A に戻す。
  const extraOnCheckRef = useRef<string[]>([]); extraOnCheckRef.current = extraGroups;
  useEffect(() => {
    const ex = extraOnCheckRef.current; if (!ex.length) return;
    setPayGroup((pg) => groupOnCheckChangeOf(ex, pg).selected); setExtraGroups([]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check?.id]);
  const [prepay, setPrepay] = useState<{ leaveId: string; n: number; leftAt: string; est: number; future: boolean } | null>(null); // ★案 Y（12/9）: 途中で帰る方の先払いの窓（会計 A・額の既定＝目安・p_leave_id）
  const [payMethod, setPayMethod] = useState("cash");
  useEffect(() => { if (payModal && payMethod === "ar" && ((mig0281On() && leaves.some((x) => x.mode === "share" && x.pay_group === (payGroup || "A"))) || (migLeaveYOn() && prepay))) setPayMethod("cash"); }, [payModal, payMethod, payGroup, leaves, prepay]); // ★案 Y（12/9）: 先払いの窓も売掛を出さない（12/3） // ★12/9（相談役・画面だけ）: 途中で帰る方の会計の入金の窓に売掛は出さない（12/3 の決め）＝前の窓で売掛を選んだままでも現金へ戻す（DB の柵は別の束）
  // ── ★C3 §6-6（裁定90-⑤・v2.0 規則＝台帳収載）: card_surcharge＝通常の課税 charge 行 ──
  //   行の形: check_add_line カスタム経路 kind='charge'・fee_kind=null・name='カード手数料(N%)'
  //   tax_category は RPC 未指定＝列 default 'taxable_10' スナップ（T6）。専用 kind は作らない。
  //   基底=挿入時点の対象 group の due（サ料・税・店設定丸め適用後）× rate/100 を round 1回。
  //   挿入後は通常行として再計算に参加（外税店では手数料行にも税が乗る・サ料の母集合にも入る）。
  //   二重取り防止=1 pay_group 1行まで（UI ガード＝下の hasSurcharge）。支払方法との自動連動なし。
  const [surchargeRate, setSurchargeRate] = useState<number | null>(null);
  // ★便 P173（裁定393）: 店設定 pay_fee_rates（card／emoney／other・欠損＝0）。率＞0 の方法は 0173 の check_pay が手数料行を立てる＝旧 card_surcharge_rate の導線はその方法では出さない
  const [payFeeRates, setPayFeeRates] = useState<Record<PayFeeKey, number>>({ card: 0, emoney: 0, other: 0 });
  const payFeeRatesStore = payFeeRates; // ★0282: 入金の窓の中で伝票に固めた率に差し替える元
  const [joinMode, setJoinMode] = useState<JoinMode | null>(null); // ★決め 7（#166）: 店の途中合流の方式（settings_json.join_mode・読む前は null＝確かめの文を出さない）
  // ★便 P173（裁定389）: 開卓した操作者（checks.opened_by_membership→memberships.role／users.name・RLS で読めないときは null）
  const [openedBy, setOpenedBy] = useState<{ name: string; role: string } | null>(null);
  const [extRuleBusy, setExtRuleBusy] = useState(false); // ★便 P173（裁定385 追補）: 自動延長後の切替
  const [extAutoMenu, setExtAutoMenu] = useState(false);
  const SURCHARGE_PREFIX = "カード手数料(";
  const hasSurchargeIn = (g: string) =>
    lines.some((l) => l.pay_group === g && l.kind === "charge" && l.name_snapshot.startsWith(SURCHARGE_PREFIX));
  async function addCardSurcharge(g: string, baseDue: number) {
    if (!check || surchargeRate === null) return;
    if (hasSurchargeIn(g)) { setMsg({ to: MSG_PAY, kind: "bad", text: "この会計にはカード手数料が追加済みです" }); return; }
    const amount = Math.round((baseDue * surchargeRate) / 100);
    if (amount <= 0) { setMsg({ to: MSG_PAY, kind: "bad", text: "請求額が 0 のため手数料を追加できません" }); return; }
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留タップを先に確定（基底 due が動くため）
    const { error } = await supabase.rpc("check_add_line", {
      p_check_id: check.id, p_product_id: null, p_qty: 1, p_kind: "charge",
      p_name: `${SURCHARGE_PREFIX}${surchargeRate}%)`, p_pay_group: g, p_unit_price: amount,
    });
    setMsg(error ? { to: MSG_PAY, kind: "bad", text: `カード手数料の追加に失敗: ${error.message.includes("off duty") ? offDutyJa() : errJa(error.message)}` } // ★束 E-2 版 2 の c
      : { to: MSG_PAY, kind: "ok", text: `カード手数料 ${yen(amount)}（${surchargeRate}%）を追加しました` });
    await loadCheck(check.id);
  }
  const [payAmount, setPayAmount] = useState(0);
  const [payCardGross, setPayCardGross] = useState<number | null>(null);
  const [paySplitN, setPaySplitN] = useState<number | null>(null); // ★便 X13-H H-14: 押した均等割りの人数（入金額がその 1 人分のときだけ「1 人分」を出す） // ★便 X13-G W-25 ①: カード（加算あり）の手数料込み入金額・null＝既定（残額＋手数料）
  const [payTendered, setPayTendered] = useState("");
  // ★連続便 3 追補 P-8（裁定393 追補4・0175 v2 ★21）: 手数料の方式（店の率／なし／額を指定）＝RULES_0175_APPLIED=false では常に "auto" 扱い・引数も送らない
  const [feeMode, setFeeMode] = useState<PayFeeMode>("auto");
  const [discMode, setDiscMode] = useState<PayFeeMode>("auto"); // ★0187（便 CASH・事後承認 ④）: 入金ごとの割引の方式（店の率／率を指定／額を指定／なし＝なし・指定は店長以上）
  const [discManual, setDiscManual] = useState(""); const [discRateIn, setDiscRateIn] = useState("");
  const [extGuide, setExtGuide] = useState(false); // ★0187（便 EXT）: 延長のご案内（お客様向け全画面）
  const [extGuideConfirm, setExtGuideConfirm] = useState<{ item: ExtSnapItem; duration: number; price: number } | null>(null);
  const [extEstimateOpen, setExtEstimateOpen] = useState(false); // ★便 B M-70: 操作バー「見積」のポップオーバー（注文・指名・席タブからも）
  const [storeSj, setStoreSj] = useState<Record<string, unknown>>({}); // ★追補 2: 店設定（割引・手数料カットの段階）
  const payDiscountRates = payDiscountRatesOf(storeSj); const payDiscountBase = payDiscountBaseOf(storeSj); // ★0187（便 CASH）: 店設定の割引率と基準（フラグ true のときだけ UI と引数に使う）
  const roleKey = castSelf ? "cast" : isManagerUp ? "manager" : "staff"; // ★追補 2: レジの操作者（★37（12/8）: cast 本人のセッションは "cast"＝割引は none・手数料は店の率だけ＝RPC が cast を断るのと同じ）
  const [feeManual, setFeeManual] = useState("");
  const [feeRateIn, setFeeRateIn] = useState(""); // ★便 M-6: 率を指定の入力（% 小数 1 桁）
  const [payDetail, setPayDetail] = useState(""); // F4c: 手段内訳メモ（card/other のみ・50字・空は null 送信）
  // F3c: 割引/無料 申請・適用フォーム
  const [apType, setApType] = useState<"discount" | "free">("discount");
  const [apGroup, setApGroup] = useState("A");
  const [apAmount, setApAmount] = useState(0);
  const [apReason, setApReason] = useState("");

  const loadOpenMap = useCallback(async () => {
    // 段B 滞在タイマー: started_at を追加取得（クライアント直 SELECT の列追加＝presentation 扱い・RPC 非改変）。
    // 段R2: total も追加（席タイルの会計金額）。★列を1つ増やしただけで RPC も RLS も触っていない。
    // レジ時間UX R2: set_min/ext_min/time_per/people を列追加（卓タイルの超過バッジ用スナップ4値）
    const { data } = await supabase.from("checks").select((mig0210On() ? "id, seat_id, started_at, total, set_min, ext_min, time_per, people, first_visit, time_end" : "id, seat_id, started_at, total, set_min, ext_min, time_per, people") + (mig0285On() ? ", end_at, end_settled_at" : "") as "id, seat_id, started_at, total, set_min, ext_min, time_per, people").eq("status", "open"); // ★0210: 初回の札の 2 値（旗の後ろ） ★P（12/9）: 先払いの札の 2 値（旗 0285 の後ろ）
    const m: Record<string, string> = {};      // 主席 seat_id → checkId
    const pm: Record<string, string> = {};      // checkId → 主席 seat_id（ホスト名解決）
    const st: Record<string, string> = {};      // 主席 seat_id → started_at（席タイルの経過表示）
    const tt: Record<string, number> = {};      // checkId → total（席タイルの会計金額）
    const ot: Record<string, { setMin: number; extMin: number; timePer: string; people: number | null; firstVisit?: boolean; timeEnd?: string }> = {};
    const pe: Record<string, { endAt: string; endSettledAt: string | null }> = {}; // ★P: checkId → 先払いの時刻と答えの印
    for (const r of data ?? []) {
      m[r.seat_id as string] = r.id as string; pm[r.id as string] = r.seat_id as string;
      st[r.seat_id as string] = r.started_at as string; tt[r.id as string] = (r.total as number) ?? 0;
      const r0210 = r as unknown as { first_visit?: boolean; time_end?: string };
      ot[r.seat_id as string] = { setMin: r.set_min as number, extMin: r.ext_min as number, timePer: r.time_per as string, people: (r.people as number | null) ?? null, firstVisit: r0210.first_visit === true, timeEnd: r0210.time_end ?? "extend" };
      const r0285 = r as unknown as { end_at?: string | null; end_settled_at?: string | null };
      if (r0285.end_at) pe[r.id as string] = { endAt: r0285.end_at, endSettledAt: r0285.end_settled_at ?? null };
    }
    setOpenTime(ot);
    // ★P（12/9・Agoora「卓一覧に先払い済み・◯時まで あと◯分」）: end_at のある卓だけ、入金（payments の pay_group）を 1 クエリで読む＝会計 A に 1 件でもあれば「先払い済み」（画面の aGate と同じ判定・相談役の答え 1）。
    //   payments の RLS は伝票の詳細の読みと同じ役（payments_select・payments_select_kiosk）。読めない時は札を出さない（今の札のまま＝「未入金」と誤って出さない）
    const pp: Record<string, { endAt: string; endSettledAt: string | null; paidA: boolean }> = {};
    const endIds = Object.keys(pe);
    if (mig0285On() && endIds.length > 0) {
      const { data: pays, error: payErr } = await supabase.from("payments").select(("check_id, pay_group" + (migLeaveYOn() ? ", leave_id" : "")) as "check_id, pay_group").in("check_id", endIds);
      if (!payErr) {
        const paidA = new Set(((pays ?? []) as unknown as { check_id: string; pay_group: string | null; leave_id?: string | null }[]).filter((p) => (!mig0281On() || (p.pay_group || "A") === "A") && !(migLeaveYOn() && p.leave_id)).map((p) => p.check_id)); // ★案 Y（12/9）: 途中で帰る方の先払いは「先払い済み」に数えない（aGate と同じ）
        for (const id of endIds) if (pm[id]) pp[pm[id]] = { ...pe[id], paidA: paidA.has(id) };
      }
    }
    setOpenPrepay(pp);
    // 段R2: 着卓キャスト（open 伝票の指名）＝席タイルの顔チップ。check_nominations の RLS は
    //   register を使えるロールと同じゲート＝ここでロール判定を書かない（真の防御は RLS）。
    const openIds = Object.values(m);
    const nm: Record<string, string[]> = {};    // checkId → cast_id[]（position 順）
    if (openIds.length > 0) {
      const { data: noms } = await supabase
        .from("check_nominations").select("check_id, cast_id, ended_at").in("check_id", openIds).order("position");
      for (const r of noms ?? []) {
        if (r.ended_at) continue; // ★便 S（S-6）: 離席済みは他卓の「着卓中」に数えない
        const k = r.check_id as string;
        (nm[k] ??= []).push(r.cast_id as string);
      }
    }
    // ★見やすさ 1（4・一部入金）: 開いた伝票の入金の和（payments の RLS は伝票の詳細の読みと同じ役・読めない時は札を出さない）
    const pd: Record<string, number> = {}; let pdKnown = true; // ★便 4 の 4: 入金を読めた時だけ、支払いがない伝票の額を赤にする
    if (openIds.length > 0) {
      const { data: pays2, error: payErr2 } = await supabase.from("payments").select("check_id, amount").in("check_id", openIds);
      pdKnown = !payErr2;
      if (!payErr2) for (const p of (pays2 ?? []) as { check_id: string; amount: number }[]) pd[p.check_id] = (pd[p.check_id] ?? 0) + (p.amount ?? 0);
    }
    setOpenPaid(pd); setOpenPaidKnown(pdKnown);
    setOpenTotal(tt); setOpenNoms({ ...(kioskNoms ?? {}), ...nm }); // ★便 E: 端末は kiosk_register_state の指名を下敷きに（本店の RLS の行があればそちら）
    // ★便 S（S-5）: 卓タイルのお客様＝open 伝票の check_customers（RLS owner／manager／register の staff・cast 0 行）＋customers.name の埋め込み（1 クエリ・N+1 なし）。
    //   名前が読めない行（customers の RLS で null）は飛ばす＝出さない
    const cm: Record<string, string[]> = {};
    if (openIds.length > 0) {
      const { data: ccs } = await supabase.from("check_customers").select("check_id, position, customers(name)").in("check_id", openIds).order("position");
      for (const r of (ccs ?? []) as unknown as { check_id: string; customers: { name: string } | { name: string }[] | null }[]) {
        const c = Array.isArray(r.customers) ? r.customers[0] : r.customers;
        if (c?.name) (cm[r.check_id] ??= []).push(c.name);
      }
    }
    setOpenCusts(cm);
    // B1/B2: 追加席の占有（check_seats は transient＝open 伝票分のみ・RLS で自店/自 org 可視＝G27 検証済み）
    const { data: cs } = await supabase.from("check_seats").select("seat_id, check_id");
    const am: Record<string, string> = {};
    for (const r of cs ?? []) am[r.seat_id as string] = r.check_id as string;
    setOpenMap(m); setPrimaryOf(pm); setAddMap(am); setOpenStarted(st);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ★0152: 紹介者（自店・有効のみ）＝伝票の店が決まったら読む（RLS owner∨manager 自店・cast 0 行）
  useEffect(() => {
    const sid = check?.store_id;
    if (!sid) { setReferrers([]); return; }
    void (async () => {
      const { data } = await supabase.from("referrers").select("id, name, kind, withholding_category, is_active").eq("store_id", sid).eq("is_active", true).order("name");
      setReferrers((data ?? []) as Referrer[]);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check?.store_id]);

  useEffect(() => {
    const targets = lines.filter((l) => l.kind === "bottle");
    if (!check || targets.length === 0) { setKeptLineIds((prev) => (prev.size === 0 ? prev : new Set())); return; }
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("bottle_keeps").select("check_line_id").in("check_line_id", targets.map((l) => l.id));
      if (!alive) return;
      setKeptLineIds(keptLineIdsOf(targets.map((l) => l.id), (data ?? []) as { check_line_id: string | null }[]));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, check?.id]);

  const loadCheck = useCallback(async (checkId: string) => {
    // ★C-2（2026-11-13 通しの確かめ）: 伝票と関係する 8 本は互いに依存しない＝同時に投げる（順番に 1 本ずつ待つと入金の後の「入金済み」が 0.5〜3 秒古いまま見えた）。中身と並べ方は変えない
    const [{ data: c }, { data: ls }, { data: dcs }, { data: ps }, { data: ns }, { data: aps }, { data: cs }, { data: cr }] = await Promise.all([
    supabase.from("checks").select("*").eq("id", checkId).single(),
    /* ls */ supabase
      // back_snapshot＝キャストドリンク判定の凍結値（mig0070）。中身は back_exempt だけを見る。
      .from("check_lines").select((mig0210On() ? "id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, time_auto, fee_kind, cast_id, block_no, tax_category, customer_id, product_id, created_at, all_in, split_src_line_id, leave_src_line_id" : "id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, time_auto, fee_kind, cast_id, block_no, tax_category, customer_id, product_id, created_at") as "id, kind, pay_group, name_snapshot, unit_price_snapshot, qty, line_total, back_snapshot, time_auto, fee_kind, cast_id, block_no, tax_category, customer_id, product_id, created_at") // ★0153: 注文者（同じ取得に同乗）・★0210: 税・サ込みの行（請求の鏡に渡す）
      .eq("check_id", checkId).order("sort_order"),
    // キャストドリンク: 確定済み（approved）の claim だけを引く。void/rejected は行に紐づけない。
    /* dcs */ supabase
      .from("drink_claims").select("id, check_line_id, cast_id, back_amount")
      .eq("check_id", checkId).eq("status", "approved"),
    /* ps */ supabase
      .from("payments").select(("id, pay_group, method, amount, tendered, method_detail" + (migLeaveYOn() ? ", leave_id" : "")) as "id, pay_group, method, amount, tendered, method_detail").eq("check_id", checkId).order("paid_at"), // ★案 Y（12/9）: 先払いの印
    /* ns */ supabase
      .from("check_nominations").select("cast_id, ratio_weight, nom_kind, is_dohan, prev_kind, kind_changed_at, created_at, ended_at").eq("check_id", checkId).order("position"), // ★便 S（S-6 ②）: 着席ログの 2 列 // ★0169（裁定341）: 切替記録の 2 列
    /* aps */ supabase
      .from("approvals").select("id, pay_group, type, amount, status, reason, requested_by, created_at")
      .eq("check_id", checkId).order("created_at", { ascending: false }),
    // B1/B2: この伝票の追加席一覧（席セクションの表示＋解除ボタン）
    /* cs */ supabase.from("check_seats").select("id, seat_id, check_id").eq("check_id", checkId),
    // ★0152: この伝票の紹介（1 伝票 1 紹介・無ければ null）
    /* cr */ supabase.from("check_referrals").select("id, referrer_id, method, value, burden, amount, frozen_at, memo").eq("check_id", checkId).maybeSingle(),
    ]);
    // B4: 伝票の store の time_mode を live 取得（非スナップ＝裁定(g)。RLS で自店/自 org のみ可視）
    if (c) {
      const { data: st } = await supabase.from("stores").select("time_mode").eq("id", (c as CheckRow).store_id).single();
      setTimeMode((st?.time_mode as string | undefined) ?? "manual");
      // ★便 P173（裁定389）: 操作者の表示（owner／manager は memberships→users を RLS で読める・cast は本人行だけ＝読めなければ出さない）
      const obm = (c as CheckRow).opened_by_membership ?? null;
      if (obm) {
        const { data: m } = await supabase.from("memberships").select("role, users(name)").eq("id", obm).maybeSingle();
        const mm = m as { role?: string; users?: { name?: string } | { name?: string }[] | null } | null;
        const un = Array.isArray(mm?.users) ? mm?.users[0]?.name : mm?.users?.name;
        setOpenedBy(mm && un ? { name: un, role: mm.role ?? "" } : null);
      } else setOpenedBy(null);
    }
    setTimeCalc(null);
    setTimeMsg(null);
    // B1/B2: seatMsg（席操作の成功/予約警告）は loadCheck ではクリアしない＝loadCheck は
    //   リロードユーティリティでメッセージ生存期間を持たない（順序入替案だと将来の loadCheck 呼び足しで
    //   再発する）。クリアは席切替（openSeat）でのみ行う。
    setCheckSeats((cs ?? []) as CheckSeatRow[]);
    setReferral((cr as CheckReferral | null) ?? null); // ★0152
    setCheck(c as CheckRow);
    setLines((ls ?? []) as Line[]);
    setClaims((dcs ?? []) as DrinkClaim[]);
    setDrinkPick(null); // E8-1 ⑤: 伝票再読込時はモーダルを閉じる（旧 claimPick と同じ生存期間）
    setPayments((ps ?? []) as Payment[]);
    if (mig0281On()) { const { data: lv } = await supabase.from("check_leaves").select(mig0284On() ? "id, mode, n, left_at, pay_group, paid_until, prepaid, settled_at" : "id, mode, n, left_at, pay_group").eq("check_id", checkId).order("left_at"); setLeaves((lv ?? []) as unknown as LeaveRow[]);
      if (mig0279On()) { const { data: xs } = await supabase.from("check_extensions").select("id, mode, seq, status, unit_price, rule_id, ext_min, started_at, line_id, vip_line_id").eq("check_id", checkId).order("mode").order("seq"); setExts((xs ?? []) as ExtRow[]); } else setExts([]); // ★束 E-3（U1）
      const { data: cps } = await supabase.from("check_lines").select("id, leave_src_line_id, pay_group").eq("check_id", checkId).not("leave_src_line_id", "is", null); setCopies((cps ?? []) as { id: string; leave_src_line_id: string | null; pay_group: string }[]); // ★束 E-2（頼み 2-c）: 写した行（削除のボタンを先に止める）
    } else { setLeaves([]); setCopies([]); } // ★束 E（裁定583・0281）
    setNoms((ns ?? []) as Nom[]);
    setApprovals((aps ?? []) as Approval[]);
    if (c) {
      // ★R-2b: キャスト別の種別・同伴を DB 行から積む（checks.nom_type は派生サマリ＝state に持たない）。
      {
        const kinds: Record<string, "hon" | "jonai" | "free"> = {};
        const dohans: Record<string, boolean> = {};
        for (const n of (ns ?? []) as Nom[]) { kinds[n.cast_id] = n.nom_kind; dohans[n.cast_id] = n.is_dohan; }
        setNomKinds(kinds); setNomDohan(dohans);
      }
      // ★0124（裁定111-2）: 行内ステッパーの初期値＝伝票の同伴料行 qty（凍結値・無ければ既定1）。
      {
        const dn: Record<string, number> = {};
        for (const l of (ls ?? []) as Line[]) {
          if (l.fee_kind === "dohan" && l.cast_id) dn[l.cast_id] = l.qty;
        }
        setNomDohanN(dn);
      }
      // R-2a-3: DB の相対重み（例 1,1,1,1）をそのまま % 欄に入れると合計4%で開幕から赤くなる＝
      //   Σ=100 へ正規化してから入れる（1,1,1,1→25×4・相対比は保存）。**表示のためだけ**の変換で、
      //   ユーザーが保存操作をするまで DB へは書き込まない（ns の順＝position 順＝端数の先頭優遇も決定的）。
      // ★裁定110: w=0（按分なし）行も名簿の一員＝キーを温存し、>0 群だけ Σ=100 へ正規化。
      setNomWeights(renormalizeKeepZeros(Object.fromEntries(((ns ?? []) as Nom[]).map((n) => [n.cast_id, n.ratio_weight]))));
      // 割引申請の既定 group＝この伝票に存在する最初の pay_group（分割会計対応）
      setApGroup(Array.from(new Set(((ls ?? []) as Line[]).map((l) => l.pay_group))).sort()[0] ?? "A");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void loadOpenMap(); }, [loadOpenMap]);
  // ★329（12/8）: ほかの端末で開いた卓・閉じた卓を拾う＝共通の useLiveReload（画面に戻った時・タブが見えた時・見えている間は 60 秒ごと・重複は抑止）で卓の一覧を読み直す（読むだけ・前は開いた時と自分の操作の後だけ）
  useLiveReload(loadOpenMap);

  // 段R2: 在庫（Σdelta）＝低在庫「残N」の材料。④d-1: 独自集計を撤去し fetchStockTotals
  //   （mig0078/0079 の product_stock_totals RPC・p_store_id=null）へ一本化。
  //   ★スコープは RLS（stock_logs_select）と完全一致＝owner=org全体／manager・staff=自店。
  //     cast は RPC が0行を返す（mig0079）＝「残N」は出ない（エラーではなく非表示＝fail-closed・従来同一）。
  //   ★キオスク（kiosk_register_state・0059）は在庫を返さないので低在庫は register 側だけ＝0059 非改変。
  const loadStock = useCallback(async () => {
    setStockOf(await fetchStockTotals(supabase));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void loadStock(); }, [loadStock]);

  // E8-1b F4: サイドバー「レジ」再クリック＝フロアへ戻る（side-nav の nox:nav-reclick を受ける）
  useEffect(() => {
    const h = (e: Event) => {
      if ((e as CustomEvent).detail !== "/register") return;
      setTab("floor");
      void closeDetail();
    };
    window.addEventListener("nox:nav-reclick", h);
    return () => window.removeEventListener("nox:nav-reclick", h);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ★119（決めの問い 119-1＝はい・119-2a・119-2b）: 会計完了の窓の伝票の会計の営業日（閉じた時刻＝無ければ開いた時刻を、店の切替時刻で営業日にした日＝receipt_issue と同じ式）＝紙の領収書の登録番号の判定に使う
  const closeCheckId = closeInfo?.checkId ?? null;
  useEffect(() => {
    setCloseBizDay(null);
    if (!closeCheckId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("checks").select("closed_at, started_at").eq("id", closeCheckId).maybeSingle();
      if (alive) setCloseBizDay(checkBizDateOf(data, rcptCutoff));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closeCheckId, rcptCutoff]);

  // E8-1b F6→R2-c: 領収書の店名＋適格請求書 登録番号（★裁定536（118）＝列 invoice_reg_no と invoice_status・表示専用・1回取得）
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("stores").select("name, settings_json, card_surcharge_rate, payment_methods, price_display, invoice_status, invoice_reg_no, invoice_registered_on").eq("id", storeId).single(); // ★0164（便 W5-2b）: 支払い方法・内税表示 ★119: インボイス登録日
      if (alive) {
        setStoreName((data?.name as string | undefined) ?? "");
        setInvoiceRegNo(printedRegNoOf(data as Record<string, unknown> | null)); // ★裁定536（118）: 「登録済み」の店だけ列の番号（settings_json.invoice_reg_no は読まない）
        setInvoiceRegOn(typeof data?.invoice_registered_on === "string" ? data.invoice_registered_on : null); // ★119
        setRcptCutoff(receiptCutoffOf(data?.settings_json)); // ★119
        // ★0155（裁定309-1）: 売掛の店設定（キー無し＝false＝新規店の既定「不可」・ar_policy_ok と同じ読み）
        const ar = (data?.settings_json as Record<string, unknown> | null)?.ar_enabled === true;
        setArEnabled(ar);
        if (!ar) setPayMethod((m) => (m === "ar" ? "cash" : m));
        // ★0164（便 W5-2b）: 支払い方法（列 payment_methods・既定 {cash,card}）と内税表示（列 tax_inclusive_display）。OFF の方法が選択中なら現金へ戻す
        const pm = opsProfileOf(data as Record<string, unknown> | null).payment_methods;
        setPayMethodsOn({ card: pm.card, emoney: pm.emoney, qr: pm.qr });
        setTaxInclusive((data as Record<string, unknown> | null)?.price_display === "tax_included"); // ★0201b の前提（2026-11-11）: 正本は price_display
        setPayMethod((m) => ((m === "card" && !pm.card) || (m === "emoney" && !pm.emoney) || (m === "qr" && !pm.qr) ? "cash" : m));
        // ★B3: 営業日の判定に使う cutoff（report と同じ既定 06:00）
        const bc = (data?.settings_json as Record<string, unknown> | null)?.biz_cutoff_hm;
        setCutoffHm(typeof bc === "string" && bc ? bc : "06:00");
        // ★C3 §6-6（裁定90-⑤）: null=無効（既定）＝導線非表示
        setSurchargeRate((data?.card_surcharge_rate as number | null) ?? null);
        setPayFeeRates(payFeeRatesOf(data?.settings_json)); // ★便 P173（裁定393）
        setJoinMode(joinModeOf(data?.settings_json)); // ★決め 7（#166）
        setStoreSj((data?.settings_json as Record<string, unknown> | null) ?? {}); // ★追補 2（裁定421 候補）: sys_staff_discount／staff_discount_cap（フラグ true のときだけ読む）
        if (rules0175On()) { const { data: d2 } = await supabase.from("stores").select("receipt_default_desc").eq("id", storeId).maybeSingle(); if (alive) setRcptDefaultDesc(receiptDescDefaultOf(((d2 ?? null) as unknown as { receipt_default_desc?: string | null } | null)?.receipt_default_desc)); } // ★追補 2 同乗 R-6
      }
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);

  // ★便 M2 M-18: 遅刻＝今日の確定シフトの開始を過ぎて in／out 打刻が無い人（営業日の分＝締めの時刻より前は +1440）。表示専用
  const lateIds = useMemo(() => {
    const jst = new Date(Date.now() + 9 * 3600_000); const [ch, cm] = (cutoffHm || "06:00").split(":").map(Number);
    let nowMin = jst.getUTCHours() * 60 + jst.getUTCMinutes(); if (nowMin < ch * 60 + cm) nowMin += 1440;
    const late = lateIdsOf(todayShifts, nowMin, todayIds, outIds);
    for (const id of lateEta.keys()) if (!todayIds.has(id) && !outIds.has(id)) late.add(id); // ★便 M2 M-18（補遺）: 遅刻連絡は打刻まで遅刻（赤）
    return late;
  }, [todayShifts, todayIds, outIds, cutoffHm, lateEta]);

  // E8-1 ⑤: 本日出勤の近似（最終打刻 'in'）。読取1本・表示専用。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const since = new Date(Date.now() - 20 * 3600_000).toISOString();
      const { data } = await supabase.from("punches")
        .select("cast_id, type, punched_at").gte("punched_at", since).order("punched_at");
      const last = new Map<string, string>();
      for (const p of data ?? []) last.set(p.cast_id as string, p.type as string);
      if (alive) setTodayIds(new Set([...last].filter(([, ty]) => ty === "in").map(([id]) => id)));
      if (alive) setOutIds(new Set([...last].filter(([, ty]) => ty === "out").map(([id]) => id))); // ★便 M2 M-18
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ★B3 裁定209（#64）: 営業日の attendance（自店・PRESENT）＝「出勤中」。読取 1・金額／RPC に関与しない。
  useEffect(() => {
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const d = bizDateOf(new Date().toISOString(), cutoffHm);
      const { data } = await supabase.from("attendance").select("cast_id, status, eta")
        .eq("store_id", storeId).eq("date", d).in("status", ATTEND_PRESENT);
      if (alive) setAttendIds(new Set((data ?? []).map((r) => r.cast_id as string)));
      if (alive) setLateEta(new Map(((data ?? []) as { cast_id: string; status: string; eta: string | null }[]).filter((r) => r.status === "late").map((r) => [r.cast_id, r.eta ?? ""]))); // ★便 M2 M-18（補遺）
      const { data: sh } = await supabase.from("shifts").select("cast_id, start_hm").eq("store_id", storeId).eq("date", d).eq("status", "confirmed");
      if (alive) setShiftIds(new Set((sh ?? []).map((r) => r.cast_id as string)));
      if (alive) setTodayShifts(((sh ?? []) as { cast_id: string; start_hm: string }[])); // ★便 M2 M-18
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, cutoffHm]);
  // ★B3 裁定210（#64）: cast_ranks（RLS＝owner ∨ manager 自店・staff は 0 行＝空 Map）→ casts.rank_id で結線。読取 1。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("cast_ranks").select("id, name");
      const byRank = new Map((data ?? []).map((r) => [r.id as string, r.name as string]));
      const m = new Map<string, string>();
      for (const ca of casts) { const nm = ca.rank_id ? byRank.get(ca.rank_id) : undefined; if (nm) m.set(ca.id, nm); }
      if (alive) setRankNames(m);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casts]);

  // 段P: キャスト写真の署名 URL（写真ありの行だけ 1 リクエスト・失敗時は頭文字に落ちるだけ）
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

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";

  /** ★B3 裁定213（R29）: 在庫の常時表示。在庫行が無い商品は null（＝表示しない）。
   *  reorder_point 未設定＝数のみ（low=false）・設定あり＝しきい以下で low=true（現行「残N」の色）。 */
  const stockLabelOf = (p: Product): { n: number; low: boolean } | null => {
    const n = stockOf[p.id];
    if (n == null || p.track_stock === false) return null; // ★X-13-8: 在庫を管理しない商品は残数を出さない
    return { n, low: p.reorder_point != null && n <= p.reorder_point };
  };

  // 段B タップ注文: 商品タイル連打を束ねて check_add_line(p_qty=N) を1回（直列 flush・単一 pending・権威はサーバ）。
  const commitLine = useCallback(
    async (pid: string, qty: number): Promise<{ error: { message?: string } | null }> => {
      if (!check) return { error: { message: "伝票がありません" } };
      if (dayClosed) return { error: { message: "day closed" } }; // ★C層③: 締め済み日は RPC を呼ばず同文言（RPC 側も同じ raise）
      const { error } = await supabase.rpc("check_add_line", {
        p_check_id: check.id, p_product_id: pid, p_qty: qty, p_kind: null,
        p_pay_group: prodGroup || "A", p_name: null, p_unit_price: null,
      });
      return { error };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [check, prodGroup, dayClosed],
  );
  const reloadCurrent = useCallback(async () => { if (check) await loadCheck(check.id); void loadStock(); /* ★167（12/8）: 注文の後に在庫（「在庫N」「残N」）も読み直す */ }, [check, loadCheck, loadStock]);
  const tb = useTapBatch(commitLine, reloadCurrent, (m) => setMsg({ to: MSG_DETAIL, text: m, kind: "bad" }));
  // ★裁定368（GV-19）: ボトル（キープ対象の商品）を明細に入れた直後にお客様モーダル＝この伝票を開いてから増えたボトル行（お客様未指定）だけ。顧客セクションへは飛ばない
  useEffect(() => {
    if (!check) { seenLineIds.current = null; return; }
    const ids = new Set(lines.map((l) => l.id));
    if (!seenLineIds.current || seenLineIds.current.checkId !== check.id) { seenLineIds.current = { checkId: check.id, ids }; void loadCustNames(check.id); return; }
    const fresh = lines.find((l) => !seenLineIds.current!.ids.has(l.id) && l.kind === "bottle" && !l.customer_id && customerChipLineOf(l));
    seenLineIds.current = { checkId: check.id, ids };
    if (fresh && check.status === "open" && !custPick) setCustPick({ lineId: fresh.id, lineName: fresh.name_snapshot, isBottle: true, currentCustomerId: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [check?.id, check?.status, lines]);
  // ★C層③: 締め済み日の先回り（true＝中止・文言は c3ErrJa の 'day closed' と同一）。flag off は常に false（従来どおり）。
  const dayBlocked = (): boolean => {
    if (!dayClosed) return false;
    setMsg({ to: MSG_DETAIL, text: "day closed", kind: "bad" });
    return true;
  };
  // ★C層③（C③-6〜8・C③-14）: 合算＝check_merge(p_from＝この伝票, p_into, p_reason, p_idem_key)。
  //   成功後は from が open 一覧から消え（status merged＝loadOpenMap の status='open' 述語で自然に除外）into を再取得して表示。
  //   拒否は RPC の raise（merge_conflict:status／money／cast／pay_group・forbidden＝同一 id／別店／権限）を写像。
  async function mergeCheck() {
    if (!check || !mergeInto || mergeBusy) return;
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    const reason = mergeReason.trim();
    if (reason.length < 1 || reason.length > 200) { setMergeErr(c3ErrJa("reason_required")); return; } // ★169（12/8）: 窓の中に出す
    setMergeBusy(true); setMergeErr(null);
    const { error } = await supabase.rpc("check_merge", {
      p_from_check_id: check.id, p_into_check_id: mergeInto, p_reason: reason, p_idem_key: crypto.randomUUID(),
    });
    setMergeBusy(false);
    if (error) {
      if (error.message.includes("merge_conflict:pay_group") && mergeHasSplitOf(lines)) { setMergeErr(MERGE_SPLIT_JA); return; } // ★便 B の画面の便（相談役 12/21 13:55 のイ）: 分けた行のある伝票＝窓で戻す字
      setMergeErr(c3ErrJa( // ★169（12/8）: 失敗は合算の窓の中に出す（字の写しは前と同じ c3ErrJa を通す）
        // ★C③-20 追随: 写像にない想定外エラー（unique 違反等の生文言）は汎用文言で包む＝生文言は残す（隠さない）
        error.message.includes("off duty") ? offDutyJa() // ★0190（裁定436 ①a）: check_merge の打刻ゲート ★束 E-2（食い違い 159）
          : error.message.includes("forbidden") ? "合算できません（同じ伝票・別の店の伝票・権限のいずれか）"
          : error.message.includes("referral on from") ? "この伝票に紹介が付いているため合算できません（先に紹介を外してください）" // ★169（12/8）: check_merge の 'referral on from'（0152）
          : C3_ERR_JA.some(([k]) => error.message.includes(k)) ? error.message
          : `合算できませんでした: ${errJa(error.message)}`)); // ★裁定467（M-126）
      return;
    }
    setMergeModal(false); setMergeInto(""); setMergeReason(""); setMergeErr(null);
    setFeeMsg(null);
    await loadOpenMap();
    await loadCheck(mergeInto);
    setMsg({ to: MSG_DETAIL, text: "合算しました（合算先の伝票を表示しています。元の伝票は合算済みとして一覧から消えます）", kind: "ok" });
  }

  async function openSeat(seat: Seat) {
    if (!(await tb.flush())) return; // 別 check へ切替前に保留を現 check へ確定（失敗＝中止）
    // R-1a 段2-2: 伝票詳細へ**入る時**のクリア（既存の setMsg(null) に feeMsg を寄せて1本にした）。
    //   ★描画されないまま state に残った文言が、次に伝票を開いた瞬間に再表示される事故を潰す。
    setMsg(null);
    setFeeMsg(null);
    setSeatMsg(null); // B1/B2: 席操作メッセージのクリアは席切替のここでのみ（loadCheck では消さない）
    // B1/B2: 主席 ∪ 追加席の占有ならその伝票を開く（追加席は union consult でホスト伝票＝addMap で直接解決）
    const existing = openMap[seat.id] ?? addMap[seat.id];
    if (existing) { setPickSeatId(seat.id); try { await loadCheck(existing); } finally { setPickSeatId(null); } return; }
    // レジ時間UX R1（裁定29）: フリー卓は即 open せず開卓モーダルへ（誤タップ開栓の防止・
    //   「何が始まるか」の明示）。nom_type は従来どおり 'free'＝指名は開栓後の指名タブで。
    setOpenPeople("");
    setOpenRuleSel(""); // R2-a: 卓を替えたら常に「自動」へ戻す（前回選択の持ち越し事故防止）
    setOpenCatSel(mig0210On() ? defaultOpenCategoryOf(openCats) : (openCats[0]?.id ?? "")); // ★116-UI（D2）: 既定=sort 最小の active 区分（0件は ""=無送信）・★0210: 初回でない区分の一番上（初回しか無い店は区分なし）
    setOpenPeople("1"); // ★裁定352: ステッパーの既定 1
    setOpenCustList([]); setOpenCustAddMode(false); // ★便 GV-C C-2: 卓を替えたらお客様も空へ
    setOpenSeatNoms([]); setOpenCustTantou([]); setOpenNomAt(null); setOpenNomPick(false); // ★裁定591（N-3）・★便 D: 卓を替えたら指名も空へ
    setSpAsk(null); setSpNote(null); // ★0201d
    setOpenSeatTarget(seat);
  }

  // ★束 N の 1 節 版 2（相談役 12/9 の決め D-1）: 開卓の窓の見込み＝check_open_estimate（本物の check_open → check_set_nominations →（時間が自動の店）check_time_charge_apply を DB の保存点の中で通して戻す）。
  //   見込みの式を画面に持たない＝開卓の直後の伝票の合計（check_group_due）と 1 円も違わない（同じ時刻なら）。送る物＝開卓の確定と同じ（openCheckArgsOf）＋開卓で送る指名の名簿（下の confirmOpenSeat の check_set_nominations と同じ条件・同じ openNomPayloadOf）。
  //   変わるたびに 250ms 待って 1 回・窓を開いている間は 30 秒ごと（料金の時間帯の境を越えた時に見込みが古くならないように）。旗が false の間は呼ばない（今の 3 行の見込みのまま）。
  const [openEst, setOpenEst] = useState<OpenEstResult | null>(null);
  const [openEstLoading, setOpenEstLoading] = useState(false);
  const openNomSendKey = JSON.stringify(openNomSendOf({ orderOnly, noms: openSeatNoms }) ? openNomPayloadOf(openSeatNoms) : []); // ★便 D（相談役 12/21 夜・決めの点 A）: お客様 0 人でも指名を送る＝開卓の確定と同じ openNomSendOf
  useEffect(() => {
    if (!migOpenEstOn() || !openSeatTarget) { setOpenEst(null); return; }
    const people = openPeopleOf(openPeople);
    if (people === "bad") { setOpenEst(null); return; }
    let alive = true;
    const args = openEstimateArgsOf(openCheckArgsOf({ seatId: openSeatTarget.id, people, ruleSel: openRuleSel, catSel: openCatSel, orderOnly }), JSON.parse(openNomSendKey) as unknown[]);
    const run = async () => {
      setOpenEstLoading(true);
      const { data, error } = await supabase.rpc("check_open_estimate", args);
      if (!alive) return;
      setOpenEstLoading(false);
      setOpenEst(error ? { ok: false, reason: error.message } : (data as OpenEstResult));
    };
    const t0 = setTimeout(() => void run(), 250);
    const iv = setInterval(() => void run(), 30_000);
    return () => { alive = false; clearTimeout(t0); clearInterval(iv); };
  }, [openSeatTarget, openPeople, openRuleSel, openCatSel, orderOnly, openNomSendKey]);

  // レジ時間UX R1: 開卓の確定（check_open は既存 RPC・p_people は空欄なら null＝従来と同値）。
  //   R2-a（mig0098 R2-5）: ルール選択時のみ p_set_rule_id を送る（省略＝自動一致＝現行同値）。
  async function confirmOpenSeat() {
    const seat = openSeatTarget;
    if (!seat || openBusy) return;
    const raw = openPeople.trim();
    const n = raw === "" ? null : Number(raw);
    if (n !== null && (!Number.isInteger(n) || n <= 0)) { setMsg({ to: MSG_FLOOR, text: "人数は正の整数で入力してください（空欄可）", kind: "bad" }); return; }
    setOpenBusy(true);
    const { data, error } = await supabase.rpc("check_open", openCheckArgsOf({ seatId: seat.id, people: n, ruleSel: openRuleSel, catSel: openCatSel, orderOnly }));
    // ★束 N の 1 節 版 2: 引数は見込み（check_open_estimate）と同じ 1 つの関数から（中身は前の 4 行と同じ＝段階 1 はルールと区分を送らない（★0231）・区分 0 件の店は区分を送らない（★116-UI）・p_nom_type は free）
    setOpenBusy(false);
    if (error && mig0201dOn()) { // ★0201d（裁定478）: 定休日・臨時休業＝モーダルの中で問う（店長以上）／案内（キャスト・スタッフ）
      const sp = specialOpenStepOf(error.message, isManagerUp);
      if (sp?.kind === "ask") { setSpNote(null); setSpAsk({ closed: sp.closed, step: "ask" }); return; }
      if (sp?.kind === "note") { setSpAsk(null); setSpNote(sp.text); return; }
    }
    if (error) {
      setMsg({ to: MSG_FLOOR, kind: "bad", text: error.message.includes("bad rule")
        ? "選択した料金ルールが使えません（無効化された可能性があります・自動で開卓し直してください）"
        : error.message.includes("off duty") ? offDutyJa() // ★0190（裁定436 ①a）: check_open の打刻ゲート（店長以上は免除・店設定 duty_gate=false は不問） ★12/02（相談役）: 直書きで打刻しない店にも「打刻してください」が出た＝offDutyJa()（打刻しない店は窓の案内・ほかは前と同じ字）
        : errJa(error.message) }); // ★裁定467（M-126）
      return;
    }
    // ★便 GV-C C-2（352 追補1）: 選んだお客様を伝票の来店名義に（失敗しても開卓は残す＝伝票の顧客欄から付け直せる）
    let custNote: string | null = null;
    const custNotes: string[] = [];
    for (let i = 0; i < openCustList.length; i++) { // ★お客様 2 人以上（12/12 20:25）: 並びの順に 1 本ずつ（1 人目＝来店の名義）。失敗しても開卓は巻き戻さない
      const c = openCustList[i];
      const { error: eC } = await supabase.rpc("check_customer_add", { p_check_id: data as string, p_customer_id: c.id });
      if (eC && !eC.message.includes("exists")) custNotes.push(i === 0 ? `お客様（${c.name}）を伝票に付けられませんでした。伝票のお客様欄から付けてください` : openCustAddFailNoteOf(i + 1));
    }
    if (custNotes.length) custNote = custNotes.join("／");
    // ★裁定591（N-3）: 2 段目で決めた指名＝check_set_nominations（全置換・関数は作り直さない＝S2）。断られても開卓は残す（赤の 1 行＝Q6）
    let nomNote: string | null = null;
    if (openNomSendOf({ orderOnly, noms: openSeatNoms })) { // ★便 D: 見込み（openNomSendKey）と同じ条件・同じ openNomPayloadOf＝1 円の決まり
      const { error: eN } = await supabase.rpc("check_set_nominations", { p_check_id: data as string, p_nominations: openNomPayloadOf(openSeatNoms) });
      if (eN) nomNote = OPEN_NOM_FAIL_NOTE;
    }
    setOpenSeatTarget(null);
    setOpenCustList([]); setOpenCustAddMode(false);
    setOpenSeatNoms([]); setOpenCustTantou([]); setOpenNomAt(null); setOpenNomPick(false); // ★裁定591（N-3）・★便 D
    // R-1a 段2-2: 開卓から詳細へ**入る時**のクリア（前の伝票の floor 文言・fee 文言を持ち越さない）
    // ★裁定591（N-3）: 開卓の後は伝票の詳細が開く（フロアは描かない）＝付け損ねの赤の 1 行は詳細の描画点へ（前の MSG_FLOOR はこの後に画面へ出なかった＝決め D5）
    setMsg(custNote || nomNote ? { to: MSG_DETAIL, kind: "bad", text: [custNote, nomNote].filter(Boolean).join("／") } : null);
    setFeeMsg(null);
    await loadOpenMap();
    await loadCheck(data as string);
  }

  // ★0201d（裁定478）: 臨時営業の登録（今日の営業日・料金の曜日）→ そのまま開卓をやり直す
  async function confirmSpecialOpen(dow: number) {
    if (openBusy) return;
    setOpenBusy(true);
    const { error } = await supabase.rpc("register_special_open", { p_store_id: storeId, p_price_dow: dow });
    setOpenBusy(false);
    if (error) { setSpNote(errJa(error.message)); return; }
    setTodayPriceDow(dow); setSpAsk(null); setSpNote(null);
    await confirmOpenSeat();
  }

  // ★裁定110 A2-(4): w=0 の行も送る（0＝按分なしの名簿の一員・名簿から落とさない）。
  //   分母ゼロ（全 0）は RPC が 'bad weight' で拒否＝UI 側の自動補完が常に Σ=100 を保つので通常は到達しない。
  // ★0124（裁定111-3）: 名簿は変更のたび自動保存＝「分配を保存」ボタンは廃止。レジは現在値を
  //   読めている（loadCheck）ので nom_kind/is_dohan を常に明示送信（キー欠落=保持は kiosk 用の意味論）。
  //   dohan_count は同伴 ON の行にだけ載せる（RPC 側は行1本時のみ qty 同期＝判断H）。
  function buildNomList(
    weights: Record<string, number>,
    kinds: Record<string, "hon" | "jonai" | "free">,
    dohans: Record<string, boolean>,
    dohanNs: Record<string, number>,
  ) {
    return Object.entries(weights).map(([cast_id, weight]) => ({
      cast_id, weight, nom_kind: kinds[cast_id] ?? "free", is_dohan: dohans[cast_id] ?? false,
      ...(dohans[cast_id] ? { dohan_count: Math.max(1, dohanNs[cast_id] ?? 1) } : {}),
    }));
  }
  // 自動保存の単一経路。state 反映を待たず**引数の値で**送る（同一 tick の切替→保存の空振り＝教訓19 の予防）。
  //   成功は静かに反映（明細の自動加算行は loadCheck で出る）・失敗は赤文言＋DB の姿へ巻き戻し。
  async function autoSaveNoms(
    weights: Record<string, number>,
    kinds: Record<string, "hon" | "jonai" | "free">,
    dohans: Record<string, boolean>,
    dohanNs: Record<string, number>,
  ) {
    if (!check || feeBusy) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留タップを先に確定（失敗＝中止）
    setFeeBusy(true);
    setMsg(null);
    const { error } = await supabase.rpc("check_set_nominations", {
      p_check_id: check.id, p_nominations: buildNomList(weights, kinds, dohans, dohanNs), // ★0119: 2引数
    });
    setFeeBusy(false);
    if (error) setMsg({ to: MSG_DETAIL, text: chargeErrJa(error.message), kind: "bad" });
    await loadCheck(check.id); // 失敗時も DB の姿へ巻き戻す（派生は RPC 内で原子＝中途半端は残らない）
    await loadOpenMap(); // ★便 S（S-6）: 名簿の保存＝他卓から見た「着卓中（卓名）」とフロアの顔チップも更新
    return !error; // ★0169（裁定341）: 切替ダイアログが「保存成功のときだけ率変更を続ける」ために返す
  }

  // ★0169（裁定341・X-13-29・便 P169）: 「この伝票の既出ドリンクも本指名の率にする」＝check_nomination_rate_apply(p_check_id, p_cast_id)
  //   店長以上・open のみ・切替記録（prev_kind／kind_changed_at）を消す＝会計時に全行が本指名の率。監査 'check_nomination_rate_apply'（note「指名切替に伴う率変更」）。
  //   記録なしは RPC 側で no-op（監査も書かない）。失敗は和訳して赤（握り潰さない）。
  async function rateApply(castId: string, castNameJa: string): Promise<boolean> {
    if (!check || rateBusy) return false;
    setRateBusy(true);
    const { error } = await supabase.rpc("check_nomination_rate_apply", { p_check_id: check.id, p_cast_id: castId });
    setRateBusy(false);
    if (error) {
      const m = error.message;
      const ja = m.includes("forbidden") ? "権限がありません（店長以上）" : m.includes("billing locked") ? "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「課金が停止中のため変更できません」＝辞書 lib/nox/errors の字へ */
        : m.includes("not open") ? "会計済みの伝票は変更できません" : m.includes("not found") ? "名簿にいないキャストです" : m;
      setMsg({ to: MSG_DETAIL, text: `率変更に失敗: ${ja}`, kind: "bad" });
      await loadCheck(check.id);
      return false;
    }
    setMsg({ to: MSG_DETAIL, text: `${castNameJa} の既出ドリンクも本指名の率にしました（監査: 指名切替に伴う率変更）`, kind: "ok" });
    await loadCheck(check.id);
    return true;
  }
  // 切替ダイアログの確定＝名簿を保存（場内→本指名）→ チェックがオンなら率変更
  async function confirmRateDlg() {
    if (!rateDlg) return;
    const d = rateDlg;
    setRateDlg(null);
    const saved = await autoSaveNoms(d.weights, d.kinds, nomDohan, nomDohanN);
    if (saved && d.apply) await rateApply(d.castId, d.name);
  }

  // R-1a 段2（裁定61-2）: 追加した行の**実額**を1回の select で読む共通経路。
  //   ★マスタ価格からのクライアント再計算は禁止＝伝票に実際に書かれた行（凍結値）だけを出す。
  //   ★select が落ちても RPC 自体は成功している＝**エラーにしない**。null を返して呼び出し側は
  //     「額を省いた文言」で続行する（握り潰さず console へ残す）。
  //   指名料・同伴料・延長の3経路すべてがこれを使う（同じクエリを別々に書かない）。
  async function lineAmountOf(lineId: unknown): Promise<{ unit: number | null; qty: number | null; total: number | null }> {
    if (typeof lineId !== "string") {
      console.warn("[R-1a] 行 id が取得できないため金額表示を省略します", lineId);
      return { unit: null, qty: null, total: null };
    }
    const { data, error } = await supabase.from("check_lines")
      .select("unit_price_snapshot, qty, line_total").eq("id", lineId).single();
    if (error || !data) {
      console.warn("[R-1a] 追加した行の金額を取得できませんでした（操作自体は成功）", lineId, error?.message);
      return { unit: null, qty: null, total: null };
    }
    return {
      unit: (data.unit_price_snapshot as number | undefined) ?? null,
      qty: (data.qty as number | undefined) ?? null,
      total: (data.line_total as number | undefined) ?? null,
    };
  }

  // ★0124（裁定111）: 名簿の自動保存（check_set_nominations）が返すエラーの和訳。
  //   額はサーバが解決（同伴＝開栓時凍結の checks.dohan_fee／指名＝pricing_resolve_core の live 解決）。
  //   入金後の派生・close 後は RPC 側でも拒否されるが、操作 UI も disabled にして意図を明示する。
  const chargeErrJa = (m: string | undefined): string => {
    if (!m) return "不明なエラー";
    if (m.includes("bad nom_kind") || m.includes("bad kind")) return "指名種別が不正です";
    if (m.includes("bad count")) return "同伴人数は1以上で入力してください";
    if (m.includes("bad weight")) return "分配率が不正です（名簿に人が居る場合は合計を 0 にできません）";
    if (m.includes("inactive cast")) return "在籍していないキャストです";
    if (m.includes("bad cast")) return "このお店のキャストを選んでください";
    if (m.includes("not open")) return "この伝票は会計済みまたは取消済みです";
    if (m.includes("has payments")) return "入金のあった伝票は指名料・同伴料を変えられません（伝票の取消からやり直します）";
    if (m.includes("off duty")) return offDutyJa(); // ★0190（裁定436 ①a）: check_set_nominations の打刻ゲート ★束 E-2（食い違い 159）
    if (m.includes("forbidden")) return "権限がありません";
    return m;
  };

  // E8-1b F5（mig0091）: 明細行のグループ付け替え（time_auto 行は RPC が 'time line' で拒否＝UI も出さない）
  async function setLineGroup(lineId: string, g: string) {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setClaimMsg(null);
    const { error } = await supabase.rpc("check_line_set_group", { p_line_id: lineId, p_group: g });
    if (error) {
      const m = error.message ?? "";
      setClaimMsg(
        splitGuardJaOf(m) ?? (m.includes("bad group") ? "会計グループは A〜F です"
          : m.includes("time line") ? "時間料金の行は会計Aから動かせません"
          : m.includes("group paid") ? SET_GROUP_PAID_JA // ★0281（相談役 12/8）: 入金のあった会計との間の付け替えの断り（英字のまま出さない）
          : m.includes("has payments") ? "入金後は付け替えできません（訂正は取消から）"
          : m.includes("not open") ? "この伝票は締められています"
          : isBillingLocked(m) ? BILLING_LOCKED_MSG
          : m.includes("off duty") ? offDutyJa() // ★0190（裁定436 ①a）: check_line_set_group の打刻ゲート ★束 E-2（食い違い 159）
          : m.includes("forbidden") ? "権限がありません" : m));
      return;
    }
    await loadCheck(check.id);
  }

  // （段B: 商品プルダウンの addProductLine は廃止＝タイル tap→tb.flush の check_add_line に置換）

  async function addCustomLine() {
    if (!check || !cName) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setMsg(null);
    const { error } = await supabase.rpc("check_add_line", {
      p_check_id: check.id, p_product_id: null, p_qty: 1, p_kind: cKind,
      p_pay_group: cGroup || "A", p_name: cName, p_unit_price: cPrice,
    });
    setMsg(error ? { to: MSG_DETAIL, text: registerErrJa(error.message), kind: "bad" } : null); // ★束 E-2 版 2 の c
    setCName(""); setCPrice(0);
    await loadCheck(check.id);
  }

  // R-2a-2: check_set_nominations の**全置換1本道**（delete→insert）。名簿から外す2経路
  //   （指名料行の削除追随＝dropNomAfterShimeiRemoval／分配率カードの × ボタン）はどちらも
  //   必ずここを通る＝新しい経路を作らない。p_nom_type は **checks.nom_type（DB 値）** を
  //   そのまま渡し、ここで種別は変えない（タブ state の nomType は使わない）。
  //   渡す重みも **DB の ratio_weight**＝未保存のローカル編集を巻き込まない。
  async function replaceNomsFromDb(excludeCastId: string, chk: CheckRow): Promise<string | null> {
    // ★R-2b: 種別・同伴も **DB 行の値**をそのまま渡す（未保存のローカル編集を巻き込まない・従来の重み方針と同じ）。
    const next = noms.filter((n) => n.cast_id !== excludeCastId)
      .map((n) => ({ cast_id: n.cast_id, weight: n.ratio_weight, nom_kind: n.nom_kind, is_dohan: n.is_dohan }));
    const { error } = await supabase.rpc("check_set_nominations", {
      p_check_id: chk.id, p_nominations: next, // ★0119: 2引数（p_nom_type 撤去＝サマリは RPC が導出）
    });
    return error ? (error.message ?? "unknown") : null;
  }

  // ★0121（裁定107 段1-(3)）: 当該キャストに紐づく課金行（指名料・同伴料＝check_lines.cast_id 保持行）。
  //   dropNomAfterShimeiRemoval の stillHasFee を一般化＝行削除の名簿追随と、除外拒否（× / 名簿再タップ）の
  //   両方がこれを使う（同伴料行も対象に含める＝会計行と名簿の不一致を作らない）。
  const castFeeLines = (castId: string, excludeLineId?: string) =>
    lines.filter((l) => l.id !== excludeLineId && l.cast_id === castId
      && (isShimeiLine(l) || l.fee_kind === "dohan"));

  // R-2a-3（B の是正）: 指名料行を消したら、そのキャストを按分の名簿からも外す。
  //   ★check_remove_line（money RPC）は check_nominations に一切触れない＝行を消しても名簿に残る。
  //     RPC は変更禁止なので、削除の**成功後**に UI から check_set_nominations を呼び直して名簿を組み直す。
  //   ★同じキャストに指名料行がまだ残っているなら外さない（2本入っている状態の1本消しでは名簿を維持）。
  //   返り値 true = 名簿の更新に失敗（削除自体は成功している＝エラーにはしない）。
  async function dropNomAfterShimeiRemoval(removed: Line | undefined, chk: CheckRow): Promise<boolean> {
    // 指名料行でなければ名簿は触らない（同伴料・商品・時間料金・カスタムはすべてここで抜ける）
    if (!removed || !removed.cast_id || !isShimeiLine(removed)) return false;
    const castId = removed.cast_id;
    // 削除前の lines から「消した1本以外」に同じキャストの課金行（指名料・同伴料）が残っているかを見る（★0121 共通化）
    if (castFeeLines(castId, removed.id).length > 0) return false;
    if (!noms.some((n) => n.cast_id === castId)) return false; // そもそも名簿に居ない
    const em = await replaceNomsFromDb(castId, chk);
    if (em) {
      console.warn("[R-2a] 指名料行の削除後に按分の名簿を更新できませんでした（削除自体は成功）", castId, em);
      return true;
    }
    return false;
  }

  // ★便 S（S-6 ①）: 名簿へ追加＝既定分配を適用（本 100% 等分→場内→フリー・手動値はここでリセット＝裁定110 A2-(1)(3)）→即時保存。★裁定415: kind を渡せば本指名で入れる（指名かぶり）
  function addToRoster(id: string, kind?: "hon" | "jonai" | "free") {
    const members = [...Object.keys(nomWeights), id];
    const kinds = { ...nomKinds, [id]: kind ?? nomKinds[id] ?? ("free" as const) };
    const weights = defaultWeights(members, weightKindsOf(kinds, nomDohan, storeSj)); // ★b1（決め D3）
    setNomKinds(kinds);
    setNomWeights(weights);
    return autoSaveNoms(weights, kinds, nomDohan, nomDohanN);
  }
  // ★便 S（S-6 ②）: フリーの離席／再着席＝着席ログ（ended_at）だけ動かす。payload は DB 行（noms）からの全置換（weight そのまま・当該 cast だけ ended 明示＝他は既存値保持）
  async function setSeatEnded(castId: string, ended: boolean) {
    if (!check || feeBusy) return;
    if (dayBlocked()) return;
    if (!(await tb.flush())) return;
    setFeeBusy(true); setMsg(null);
    const { error } = await supabase.rpc("check_set_nominations", { p_check_id: check.id, p_nominations: endedPayloadOf(noms, castId, ended) });
    setFeeBusy(false);
    if (error) setMsg({ to: MSG_DETAIL, text: `${ended ? "離席" : "再着席"}に失敗: ${chargeErrJa(error.message)}`, kind: "bad" });
    await loadCheck(check.id);
    await loadOpenMap();
  }
  // ★便 S（S-6 ①）: 他卓に着いている人を押す＝確認 1 回→その卓の名簿で当該 cast だけ ended（着席ログは残る・他の行は既存値保持）→この卓の名簿へ追加
  async function moveFromOtherSeat(castId: string, kind?: "hon" | "jonai" | "free") {
    if (!check || feeBusy) return;
    const fromSeat = servingSeat.get(castId) ?? null;
    const toSeat = seats.find((s) => s.id === check.seat_id)?.name ?? null;
    if (!kind && !window.confirm(moveConfirmTextOf(castName(castId), fromSeat, toSeat))) return; // ★裁定415: ダイアログ経由（kind あり）は確認済み
    if (dayBlocked()) return;
    const otherId = Object.entries(openNoms).find(([cid, ids]) => cid !== check.id && ids.includes(castId))?.[0];
    if (otherId) {
      const { data: rows, error: eR } = await supabase.from("check_nominations").select("cast_id, ratio_weight").eq("check_id", otherId).order("position");
      if (eR) { setMsg({ to: MSG_DETAIL, text: `${fromSeat ?? "他卓"} の名簿を読めませんでした: ${eR.message}`, kind: "bad" }); return; }
      setFeeBusy(true);
      const { error } = await supabase.rpc("check_set_nominations", { p_check_id: otherId, p_nominations: endedPayloadOf((rows ?? []) as { cast_id: string; ratio_weight: number }[], castId, true) });
      setFeeBusy(false);
      if (error) { setMsg({ to: MSG_DETAIL, text: `${fromSeat ?? "他卓"} からの離席に失敗: ${chargeErrJa(error.message)}`, kind: "bad" }); return; }
    }
    await addToRoster(castId, kind); // 保存を待ってから他卓の名簿を読み直す（待たないと「着卓中（A3）」が古いまま＝live で発覚）
    await loadOpenMap();
  }
  // ★裁定415（S-7）: 指名かぶり＝①指名だけ入れる（本指名・席は他卓のまま＝他卓の名簿は触らない）②指名して付け回す（本指名＋S-6 の付け回し＝他卓で ended）。どちらも他卓の指名料・分配率は不変
  async function nomConflictOnly(castId: string) { setNomConflict(null); await addToRoster(castId, "hon"); await loadOpenMap(); }
  async function nomConflictMove(castId: string) { setNomConflict(null); await moveFromOtherSeat(castId, "hon"); }

  // R-2a-2（分配率カードの × ボタン）: 名簿からキャストを1人外す。
  //   ★裁定462（M-121・2026-11-09）: 着卓中でも押せる＝確認 1 回のうえ **離卓（ended）＋分配からの除外（weight 0・フリーへ＝指名料／同伴料の行も取り消す）** を同時に
  //   （誤着卓の訂正・既存の check_set_nominations の全置換＝DDL なし・着席ログは離席済みとして残る＝席の節に出る）。不可は締め済みの伝票だけ（ボタン側で disabled＋理由）。
  //   外したあと残りの合計が 100% でなければ残りで均等に分配（weightsAfterRemovalOf）。旧「先に指名料を取り消してください」の柵は撤去（0121 裁定107 段1-(3) は 462 で上書き）。
  //   DB に居ない（＝選択しただけの未保存）キャストはローカル state を畳むだけで RPC は呼ばない。
  async function removeShareCast(castId: string) {
    if (!check || feeBusy) return;
    if (check.status !== "open") { setMsg({ to: MSG_DETAIL, kind: "bad", text: NOM_X_CLOSED_REASON }); return; }
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り
    const inDb = noms.some((n) => n.cast_id === castId);
    if (inDb && !window.confirm(removeShareConfirmTextOf(castName(castId), castFeeLines(castId).length > 0, servingSeat.get(castId)))) return;
    if (!(await tb.flush())) return; // autoSaveNoms と同じ前置き（保留タップを先に確定）
    // 残り＝この伝票で着卓中かつフリー以外（分配の対象）。合計 100 でなければ均等に
    const remainIds = nomSelected.map((ca) => ca.id).filter((id) => id !== castId);
    const nextW = weightsAfterRemovalOf(nomWeights, castId, remainIds);
    setNomWeights((prev) => { const next = { ...prev }; delete next[castId]; for (const id of Object.keys(nextW)) next[id] = nextW[id]; return next; });
    if (feeMsg?.to === FEE_SHIMEI) setFeeMsg(null); // 対象名入りの文言は対象が消えたら捨てる（R-1a 追補と同じ理由）
    if (!inDb) return;
    setFeeBusy(true);
    const payload = noms.map((n) => n.cast_id === castId
      ? { cast_id: n.cast_id, weight: 0, nom_kind: "free" as const, is_dohan: false, ended: true }
      : { cast_id: n.cast_id, weight: nextW[n.cast_id] ?? n.ratio_weight, nom_kind: n.nom_kind, is_dohan: n.is_dohan });
    const { error } = await supabase.rpc("check_set_nominations", { p_check_id: check.id, p_nominations: payload });
    setFeeBusy(false);
    if (error) {
      console.warn("離卓と分配からの除外に失敗しました", castId, error.message);
      setMsg({ to: MSG_DETAIL, kind: "bad", text: `分配から外せませんでした: ${chargeErrJa(error.message)}` });
      await loadCheck(check.id);
      return;
    }
    setMsg({ to: MSG_DETAIL, kind: "ok", text: `${castName(castId)} を離卓し、分配から外しました` });
    await loadCheck(check.id);
    await loadOpenMap();
  }

  // ★0152（裁定298-3／299-1）: 紹介を付ける＝check_referral_set（1 伝票 1 紹介・'exists' は外してから）。率は % 入力→bp・固定は円。
  //   owner／manager のレジのみ（kiosk-register には出さない＝DB の kiosk 腕は現状維持）。
  async function setReferralOn() {
    if (!check || !isManagerUp) return;
    if (check.status !== "open") { setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: "この伝票は締められています" }); return; }
    if (!refPick) { setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: "紹介者を選んでください" }); return; }
    const raw = Number(refValue.replace(/[,，¥￥%％\s]/g, ""));
    const rate = isRateMethod(refMethod);
    const value = rate ? Math.round(raw * 100) : raw; // 率は bp（1% = 100・DB は 0〜10000）
    if (!Number.isFinite(raw) || raw < 0 || !Number.isInteger(value) || (rate && value > 10000)) {
      setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: rate ? "率は 0〜100 の数値で入力してください" : "金額は 0 円以上の整数で入力してください" }); return;
    }
    if (refMethod === "fixed_per_person" && check.people == null) { setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: "人数を先に入力してください" }); return; } // 先回り（RPC の 'no people' が本体・裁定299-1）
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    const { error } = await supabase.rpc("check_referral_set", {
      p_check_id: check.id, p_referrer_id: refPick, p_method: refMethod, p_value: value, p_burden: refBurden,
      p_idem_key: crypto.randomUUID(), p_memo: refMemo.trim() === "" ? null : refMemo.trim(),
    });
    if (error) { setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: referralErrJa(error.message) }); return; }
    setRefValue(""); setRefMemo("");
    setFeeMsg({ to: FEE_REFERRAL, kind: "ok", text: refBurden === "customer" ? "紹介を付けました（客負担＝お会計に含まれます）" : "紹介を付けました（店負担＝お会計には含まれません）" });
    await loadCheck(check.id);
  }
  // ★0152（裁定298-3／299-4）: 紹介を外す＝check_referral_remove（入金後は 'has payments'・確定後は 'frozen'）
  async function removeReferral() {
    if (!check || !isManagerUp || !referral) return;
    if (dayBlocked()) return;
    const { error } = await supabase.rpc("check_referral_remove", { p_check_id: check.id });
    if (error) { setFeeMsg({ to: FEE_REFERRAL, kind: "bad", text: referralErrJa(error.message) }); return; }
    setFeeMsg({ to: FEE_REFERRAL, kind: "ok", text: "紹介を外しました" });
    await loadCheck(check.id);
  }

  async function removeLine(lineId: string) {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setMsg(null);
    const target = lines.find((l) => l.id === lineId); // 削除後は lines から消えるので先に控える
    // ★便 5（F-12）: 会計前のキープを先に removed にする送りは外した（0360 の後は 'keep pending' で断られる）。会計前の行は check_remove_line が消す（0191 ★5）
    const { error } = await supabase.rpc("check_remove_line", { p_line_id: lineId });
    if (error) {
      setMsg({ to: MSG_DETAIL, text: (mig0281On() ? leaveRemoveErrJa(error.message ?? "") : null) ?? rpcErrJaCommon(error.message), kind: "bad" }); // ★束 E（裁定583・0281）（E-Q5）・★0281（裁定596）: 途中でお帰りの方の会計へ写した分がある行の断り 2 つ（'group paid'・'time line'）
      await loadCheck(check.id);
      return;
    }
    const nomFailed = await dropNomAfterShimeiRemoval(target, check);
    setMsg(nomFailed
      ? { to: MSG_DETAIL, kind: "bad", text: "指名料の行は削除しました。按分は変更できませんでした（「指名・席」タブでご確認ください）" }
      : null);
    await loadCheck(check.id);
  }

  // ★DP1 P2 b#22: 商品をクリア（モック cart の `clearItems`）。
  //   ★対象は**商品行だけ**（kind ∈ drink/champ/bottle＝商品タップで入る行）。
  //     set / time / charge / custom / discount は**触らない**＝セット料金・延長・承認割引を
  //     「クリア」で消せてしまうと金額の意味が変わるため（モックの clearItems もカート＝商品の一括削除）。
  //   ★送る RPC は既存の check_remove_line のみ＝1行ずつ・引数も同一（新 RPC は作らない）。
  //   ★入金後は各行の削除ボタンと同じく不可（payments.length > 0 でボタンを出さない＝サーバ側も拒否）。
  //   ★原子性は無い（1行ずつ＝途中失敗なら部分削除で止まる）ので、失敗した時点で中断して
  //     残りを消さずに再読込する＝「どこまで消えたか」が画面と一致する。
  const CLEARABLE_KINDS = new Set(["drink", "champ", "bottle"]);
  async function clearItems() {
    if (!check || clearBusy) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    const targets = lines.filter((l) => CLEARABLE_KINDS.has(l.kind));
    if (targets.length === 0) { setClearModal(false); return; }
    setClearBusy(true);
    setMsg(null);
    for (const l of targets) {
      const { error } = await supabase.rpc("check_remove_line", { p_line_id: l.id });
      if (error) { setMsg({ to: MSG_DETAIL, text: registerErrJa(error.message), kind: "bad" }); break; } // 途中失敗は中断（残りは消さない） ★束 E-2 版 2 の c
    }
    setClearBusy(false);
    setClearModal(false);
    await loadCheck(check.id);
  }

  // キャストドリンク（mig0067）: 明細行にキャストを付ける／取り消す。
  //   ★バック額はサーバが行の凍結値（back_snapshot）から焼き付ける＝金額は一切送らない。
  //   ★連打束ねの保留を先に確定してから呼ぶ（起票対象の行が確定していないと紐付け先がぶれる）。
  async function claimAssign(lineId: string, castId: string) {
    if (!check || claimBusy) return;
    setClaimBusy(true);
    if (!(await tb.flush())) { setClaimBusy(false); return; }
    setClaimMsg(null);
    const { error } = await supabase.rpc("drink_claim_submit_proxy", { p_line_id: lineId, p_cast_id: castId });
    setClaimMsg(error ? claimErrJa(error.message) : null);
    setClaimBusy(false);
    await loadCheck(check.id);
  }
  async function claimVoid(claimId: string) {
    if (!check || claimBusy) return;
    setClaimBusy(true);
    if (!(await tb.flush())) { setClaimBusy(false); return; }
    setClaimMsg(null);
    const { error } = await supabase.rpc("drink_claim_void", { p_claim_id: claimId });
    setClaimMsg(error ? claimErrJa(error.message) : null);
    setClaimBusy(false);
    await loadCheck(check.id);
  }

  // B4（mig0052）: 時間料金を明細へ反映/更新（サーバ再計算・自然冪等 upsert＝1本を更新）。
  //   金額はクライアントから送らない（引数は check_id のみ）。返値 jsonb の内訳を表示。
  //   ★レジ時間UX R3（裁定29）: 旧裁定(f)「ボタン起点のみ」を更新し、会計タブ遷移時の自動反映へ
  //     （手動ボタンは廃止。契機＝押し忘れたまま close できる構造の是正・UI 経路で塞ぐ）。
  async function applyTimeCharge() {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setTimeMsg(null);
    const { data, error } = await supabase.rpc("check_time_charge_apply", { p_check_id: check.id });
    if (error) { setTimeMsg(timeErrJa(error.message)); return; }
    setTimeCalc(data as TimeCalc);
    await loadCheck(check.id); // 明細・合計を再読込（timeCalc は loadCheck でクリアされるため下で再設定）
    setTimeCalc(data as TimeCalc);
  }

  // R-A3（0089）: manual 店の延長ボタン＝check_extension_add（1押し=1行・auto 店は RPC 側でも拒否）。
  //   取消は既存の行削除（remove_line）。エラーは時間カードの timeMsg へ（timeErrJa 共用）。
  //   R2-a（mig0098 R2-1）: ruleId 指定＝ext_menu_snap（開栓時凍結）から解決・省略＝既定スナップ。
  //   ★起票#48（裁定112 同乗）: backbar（テーブル情報行）にも複製＝from="bar" は文言を
  //     MSG_DETAIL（詳細共通の描画点）へ出す（会計タブに居なくても押下結果が見える）。
  // ★0210（起票140・相談役 11/25）: 時間で終わりの初回の卓を「ふつうの料金で延長」に切り替える（店長以上・check_set_time_end）。切り替えた後の延長は開卓で凍結した延長の額
  // ★起票166（相談役 11/25 の便 I【I1】）: 時間で終わり・時間無制限の卓は延長のボタンを出さない（店長以上は「延長に切り替える」だけ）＝店の端末（同じ /register）も同じ
  const extBtn = check ? extButtonsOf(check.time_end, isManagerUp, mig0210On()) : { extend: true, switchToExtend: false };
  async function switchToExtend() {
    if (!check || !mig0210On()) return;
    if (!window.confirm("この卓を「ふつうの料金で延長」に切り替えます。セットの時間を過ぎた分から延長料金がかかります。よろしいですか？")) return;
    const { error } = await supabase.rpc("check_set_time_end", { p_check_id: check.id });
    if (error) { setMsg({ to: MSG_DETAIL, kind: "bad", text: timeErrJa(error.message) }); return; }
    await loadCheck(check.id);
    void loadOpenMap();
    setMsg({ to: MSG_DETAIL, kind: "ok", text: "延長に切り替えました" });
  }
  async function addExtension(ruleId?: string, from: "time" | "bar" = "time") {
    if (!check) return;
    if (mig0210On() && !canExtendOf(check.time_end)) { // ★0210（起票140）: 時間で終わり・時間無制限の初回の卓は延長しない（権威は check_extension_add の no extension）
      const text = timeErrJa("no extension");
      if (from === "bar") setMsg({ to: MSG_DETAIL, kind: "bad", text }); else setTimeMsg(text);
      return;
    }
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setTimeMsg(null);
    setMsg(null); // 前回の延長の完了文言を消す（エラー文言と成功文言が並ばないように）
    // R-1a 段2: 戻り uuid＝追加した行 id（mig0098）。同伴料と同一経路で実額を読む。
    const { data: lineId, error } = await supabase.rpc("check_extension_add", {
      p_check_id: check.id, ...(ruleId ? { p_rule_id: ruleId } : {}),
    });
    if (error) {
      const text = error.message.includes("bad rule")
        ? "この延長メニューはこの伝票では使えません（開卓時点のメニューのみ選べます）"
        : timeErrJa(error.message);
      // ★#48: bar 発は MSG_DETAIL へ（時間カードは非表示の画面があるため）。time 発は従来どおり timeMsg。
      if (from === "bar") setMsg({ to: MSG_DETAIL, kind: "bad", text });
      else setTimeMsg(text);
      return;
    }
    const { unit, qty, total } = await lineAmountOf(lineId);
    setMsg({ to: from === "bar" ? MSG_DETAIL : MSG_TIME, kind: "ok",
      // 額が取れなかったときは額を省いて続行（RPC は成功済み＝エラーにしない）
      text: total == null
        ? "延長を追加しました（金額は明細でご確認ください）"
        : unit != null && qty != null && qty > 1
          ? `延長 ${yen(unit)}×${qty}名 を追加しました（計 ${yen(total)}）`
          : `延長 ${yen(total)} を追加しました` });
    await loadCheck(check.id);
  }

  // レジ時間UX R3（裁定29）: 会計タブへの遷移時に1回だけ自動反映。
  //   前置き＝open ∧ 入金0 ∧ time_mode='auto'（RPC の has payments/not open ガードの前置き）。
  //   発火は「check.id × pay タブ入場」につき1回＝apply→loadCheck の state 更新（check の参照替え・
  //   payments 再セット）で再発火しないよう ref キーで抑止。タブを離れて戻る／伝票を替えると
  //   キーが変わり再反映（＝その時点の経過分へ更新）。タイマーからは呼ばない（操作起点のみ）。
  const autoTimeKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!check || dtab !== "pay") { autoTimeKeyRef.current = null; return; }
    if (autoTimeKeyRef.current === check.id) return;
    autoTimeKeyRef.current = check.id;
    if (check.status === "open" && timeMode === "auto" && !aGate) void applyTimeCharge(); // ★束 E（裁定583・0281）: 会計 A に入金が無ければ反映
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dtab, check, timeMode, payments]);

  // E8-1 #9（mig0090）: 開卓後の人数修正。person 制は set 行をサーバが即時追随・
  //   auto 店の延長側は次回 apply が再計算＝autoTimeKeyRef をリセットして会計タブ再入場で再反映させる。
  // ★便 P173（裁定385 追補・0173 check_set_ext_rule）: 自動延長後の延長パターン切替＝checks の ext_min／ext_fee を snap の別パターンへ・確定済みブロックは新単価で引き直し（RPC）。
  async function setExtRule(ruleId: string) {
    if (!check || extRuleBusy) return;
    if (dayBlocked()) return;
    if (!(await tb.flush())) return;
    setExtRuleBusy(true); setMsg(null);
    const { error } = await supabase.rpc("check_set_ext_rule", { p_check_id: check.id, p_rule_id: ruleId });
    setExtRuleBusy(false);
    if (error) {
      const m = error.message ?? "";
      setMsg({ to: MSG_DETAIL, kind: "bad", text: m.includes("bad rule") ? (check.ext_rule_ver === 2 ? EXT_SWITCH_BAD_RULE_V2 /* ★EXT2 版 2（V2・案）: 新しい版の伝票＝延長が始まった後の長さ違い（0280）。前の版は今の字 */ : "この延長パターンはこの伝票では使えません（開卓時点のメニューのみ）") : m.includes("has payments") ? "入金の後は延長パターンを変えられません（訂正は伝票の取消から）" : m.includes("not open") ? "この伝票は締められています" : isBillingLocked(m) ? BILLING_LOCKED_MSG : rpcErrJaCommon(m) });
      return;
    }
    const label = check.ext_menu_snap?.find((x) => x.rule_id === ruleId)?.label ?? "延長パターン";
    setMsg({ to: MSG_DETAIL, kind: "ok", text: check.ext_rule_ver === 2 ? extSwitchDoneV2Of(label) /* ★EXT2 版 2（V2・U2＝版で出し分け・案）: 新しい版は付いた回を引き直さない（0280 check_set_ext_rule） */ : `延長パターンを「${label}」に切り替えました（確定済みの延長は新しい単価で引き直し）` });
    autoTimeKeyRef.current = null;
    await loadCheck(check.id);
  }

  async function setPeopleN(next: number | null) {
    if (!check || peopleBusy) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (mig0283On() && next != null && check.people != null && next > check.people && joinAskOf(check as unknown as { set_unit?: string | null; time_per: string; set_fee: number })) { setJoinAsk(next - check.people); return; } // ★束 E-2（12/8 の人数の決め）: 「＋」は「セットを足しますか」の窓
    // ★決め 7（#166・Agoora 2026-11-28）: 動きは今のまま。セットの時間を過ぎた後の「＋」で合流セットの行がもう 1 行付く店は、押す前に確かめる（− と、行が付かない「＋」は今までどおり確かめない）
    if (!mig0283On() && next != null && check.people != null && next > check.people
      && joinSetOnPlusOf({ joinMode, people: check.people, setFrozen: check.set_frozen, timeEnd: check.time_end, setMin: check.set_min, setFee: check.set_fee, setUnit: (check as { set_unit?: string | null }).set_unit, timePer: check.time_per, startedAtMs: new Date(check.started_at).getTime(), nowMs: Date.now() })
      && !window.confirm(joinSetPlusConfirmOf({ setMin: check.set_min, setFee: check.set_fee, allIn: check.set_price_mode === "all_in" }))) return;
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setPeopleMsg(null);
    setPeopleBusy(true);
    const { error } = await supabase.rpc("check_set_people", { p_check_id: check.id, p_people: next });
    setPeopleBusy(false);
    if (error) {
      const m = error.message ?? "";
      setPeopleMsg(
        splitGuardJaOf(m) ?? (m.includes("bad people") ? "人数は1以上で指定してください"
          : m.includes("has payments") ? PEOPLE_PAID_NOTE /* ★門 8: 押せない時の訳と同じ字 */
          : m.includes("not open") ? "この伝票は締められています"
          : isBillingLocked(m) ? BILLING_LOCKED_MSG
          : m.includes("off duty") ? offDutyJa() // ★0190（裁定436 ①a）: check_set_people の打刻ゲート ★束 E-2（食い違い 159）: 打刻しない店は窓の案内
          : m.includes("forbidden") ? "権限がありません" : m));
      return;
    }
    autoTimeKeyRef.current = null; // 会計タブ再入場で時間料金を現人数へ再反映（0090 設計の app 側前提）
    await loadCheck(check.id);
    await loadOpenMap();
  }

  // E8-1 #8: キャストドリンク対象商品のタップ時指定＝1杯1行で追加→直後に claim を紐付け。
  //   「指定しないで追加」は従来の連打束ね経路（tb.tap）＝未指定のまま会計も現行どおり可（ブロックしない）。
  async function addExemptWithCast(p: Product, castId: string) {
    if (!check || claimBusy) return;
    setClaimBusy(true);
    if (!(await tb.flush())) { setClaimBusy(false); return; }
    setClaimMsg(null);
    const { error } = await supabase.rpc("check_add_line", {
      p_check_id: check.id, p_product_id: p.id, p_qty: 1, p_kind: null,
      p_pay_group: prodGroup || "A", p_name: null, p_unit_price: null,
    });
    if (error) { setMsg({ to: MSG_DETAIL, text: registerErrJa(error.message), kind: "bad" }); setClaimBusy(false); return; } // ★束 E-2 版 2 の c
    // 直近に追加した当該商品の行へ紐付け（claims の無い最新行＝1杯1行なので一意に決まる）
    const { data: ls } = await supabase.from("check_lines").select("id")
      .eq("check_id", check.id).eq("product_id", p.id)
      .order("created_at", { ascending: false }).limit(3);
    const claimed = new Set(claims.map((c) => c.check_line_id));
    const lineId = (ls ?? []).map((l) => l.id as string).find((id) => !claimed.has(id));
    if (lineId) {
      const { error: e2 } = await supabase.rpc("drink_claim_submit_proxy", { p_line_id: lineId, p_cast_id: castId });
      if (e2) setClaimMsg(claimErrJa(e2.message));
    }
    setClaimBusy(false);
    await loadCheck(check.id);
  }

  // B1/B2（mig0053）: 予約 soft 警告（裁定 d・拒否しない）。当日・booked・seat 一致の最小クエリ。
  //   RLS で reservations が読めない role（staff/cast）は data=null→警告なしで続行（エラーにしない）。
  async function reservedNote(seatId: string): Promise<string> {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).toISOString();
    const { data } = await supabase.from("reservations").select("id")
      .eq("seat_id", seatId).eq("status", "booked")
      .gte("reserved_at", start).lt("reserved_at", end);
    return (data ?? []).length > 0 ? "この席には本日の予約があります。" : "";
  }

  // B1 相席追加（check_add_seat）。予約 soft 警告を添えて続行。
  async function addSeat(seatId: string) {
    if (!check || !seatId) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setSeatMsg(null);
    const warn = await reservedNote(seatId);
    const { error } = await supabase.rpc("check_add_seat", { p_check_id: check.id, p_seat_id: seatId });
    if (error) { setSeatMsg(seatErrJa(error.message)); return; }
    setSeatMsg((warn ? warn + " " : "") + "相席（同一会計）に追加しました。");
    await loadOpenMap();
    await loadCheck(check.id);
  }

  // B1 相席解除（check_remove_seat・追加席のみ・主席は home seat 拒否）
  async function removeSeat(seatId: string) {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setSeatMsg(null);
    const { error } = await supabase.rpc("check_remove_seat", { p_check_id: check.id, p_seat_id: seatId });
    if (error) { setSeatMsg(seatErrJa(error.message)); return; }
    setSeatMsg("相席を解除しました。");
    await loadOpenMap();
    await loadCheck(check.id);
  }

  // B2 席移動（check_move_seat）。予約 soft 警告を添えて続行。成功文言はモック Ix 準拠。
  async function moveSeat(seatId: string) {
    if (!check || !seatId) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setSeatMsg(null);
    // ★便 ON-4（裁定427・0182）: 席種が変わる移動＝料金が変わる（①セット行の差し替え／②延長パターンの再凍結／③サ率は移動時点から・④下位は残す・⑤入金済みは不変）＝フラグ true のときだけ確認を挟む
    if (seatMovePricingOn()) {
      const fromKind = seats.find((s) => s.id === check.seat_id)?.kind ?? null, toKind = seats.find((s) => s.id === seatId)?.kind ?? null;
      const text = seatMoveConfirmTextOf({ change: seatKindChangeOf(fromKind, toKind), hasExtension: seatMoveInExtensionOf({ hasExtensionLine: lines.some((l) => l.fee_kind === "extension"), timeMode, timeEnd: check.time_end, extFee: check.ext_fee, startedAtMs: new Date(check.started_at).getTime(), nowMs: Date.now(), setMin: check.set_min }), paid: payments.length > 0, toKind, serviceRateTo: null, firstVisit: check.first_visit === true, timeMode }); // ★#154: 自動延長の店でセットの時間を過ぎていれば、延長の行がまだ無くても「延長中」の文 // ★#155・#156: 初回料金の区分で開いた卓（セットを差し替えない）と、延長中の文の言い分け（自動延長＝進行中の延長・手動＝最後に足した延長）
      if (text && !confirm(text)) return;
    }
    const warn = await reservedNote(seatId);
    const { error } = await supabase.rpc("check_move_seat", { p_check_id: check.id, p_to_seat_id: seatId });
    if (error) { setSeatMsg(seatErrJa(error.message)); return; }
    setSeatMsg((warn ? warn + " " : "") + "席を移動しました。");
    await loadOpenMap();
    await loadCheck(check.id);
  }

  // E8-1 ④: モーダルから呼ぶため成功可否を返す（送る引数は不変・失敗時はモーダルを閉じない）
  async function pay(over?: { amount: number; tendered: number | null; balance?: number; balance0?: number }): Promise<boolean> { // ★便 GV-C C-1（裁定387）: 1 欄の入金（額は残額まで・現金はお預かり）
    if (!check || payBusyRef.current) return false; // ★#173: 送っている間の 2 回目は送らない
    if (dayBlocked()) return false; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    payBusyRef.current = true; setPayBusy(true);
    try {
    if (!(await tb.flush())) return false; // money 系: 保留を先に確定（失敗＝中止・入金前提）
    setMsg(null);
    if (!payIdemRef.current) payIdemRef.current = crypto.randomUUID(); // ★#173: この窓の入金 1 回に 1 つ（成功で作り直す・失敗は同じキーで送り直す＝届いていた入金は 2 件にならない）
    // F4c: detail は card/other のときだけ送る（空/空白のみは null＝RPC 側も nullif(trim()) で二重に守る）
    // ★0164（便 W5-2b）: 電子マネー／QR は 'other'＋固定の method_detail（店設定の出し分け・記録の語彙は不変）
    const detail = payMethod === "emoney" || payMethod === "qr" ? OPS_METHOD_LABEL[payMethod] : (DETAIL_METHODS.has(payMethod) && payDetail.trim() ? payDetail.trim() : null);
    const { error } = await supabase.rpc("check_pay", {
      p_check_id: check.id, p_method: rpcMethodOf(payMethod), p_amount: over ? over.amount : payAmount,
      p_pay_group: payGroup || "A",
      ...(migLeaveYOn() && prepay && (payGroup || "A") === "A" ? { p_leave_id: prepay.leaveId } : {}), // ★案 Y（12/9）: 途中で帰る方の先払い（ほかは送らない＝null）
      p_tendered: over ? over.tendered : (payMethod === "cash" && payTendered ? Number(payTendered) : null),
      p_idem_key: payIdemRef.current,
      p_method_detail: detail,
      p_fee_key: payFeeKeyOf(payMethod), // ★便 P173（裁定393）: 手数料率のキー（cash／ar は null＝対象外・率 0 の店は RPC が 0）
      ...(rules0175On() ? { p_fee_amount: feeAmountArgOf(feeMode, /^\d+$/.test(feeManual) ? Number(feeManual) : null, over?.balance ?? (over ? over.amount : payAmount), { rate: feeRateEffectiveOf(feeRateInputOf(feeRateIn), payFeeRates[payFeeKeyOf(payMethod) ?? "other"]), amount: over ? over.amount : payAmount }) } : {}), // ★便 M-6: 率を指定＝額に換算・★M-17 追補 ①: 空欄＝店の率 // ★連続便 3 追補 P-8: 0175 v2 の 11 引数目（フラグ false＝従来の 8 引数のまま）
      ...(mig0187On() && payDiscountKeyOf(payMethod) && payDiscountRates[payDiscountKeyOf(payMethod)!] > 0 ? discountArgsOf(discMode, /^\d+$/.test(discManual) ? Number(discManual) : null, feeRateInputOf(discRateIn), over?.balance0 ?? over?.balance ?? (over ? over.amount : payAmount)) : {}), // ★0187（便 CASH）: 入金ごとの割引の上書き＝p_disc_rate／p_disc_amount（割引の率がある方法だけ＝欄が出ている方法だけ・店の率＝送らない・額の上限は割引前の残額・フラグ false＝11 引数のまま）
    });
    const paidAmt = over ? over.amount : payAmount;
    const feeN = rules0175On() && feeMode !== "auto" ? payFeeNoteWithModeOf(payMethod, paidAmt, payFeeRates, feeMode, /^\d+$/.test(feeManual) ? Number(feeManual) : null, over?.balance ?? paidAmt, feeRateEffectiveOf(feeRateInputOf(feeRateIn), payFeeRates[payFeeKeyOf(payMethod) ?? "other"])) : payFeeNoteOf(payMethod, paidAmt, payFeeRates); // ★便 P173: 表示用（権威は RPC＝due の増分）・★P-8: 方式を反映
    // R-1a 段2（裁定61）: 入力額をそのまま出す（サーバへ送った額そのもの＝再計算なし・select 不要）
    setMsg(error
      ? { to: MSG_PAY, text: registerErrJa(error.message), kind: "bad" } // ★束 E-2 版 2 の c（入金）
      : { to: MSG_PAY, text: `${yen(paidAmt)} を入金しました${feeN ? `（${payFeeLabelJa(feeN.key)} ${noteModeOf(feeN) !== "auto" ? PAY_FEE_MODE_LABEL[noteModeOf(feeN)] : `${feeN.rate}%`}＝${yen(feeN.fee)} を伝票に追加・お客様から ${yen(feeN.receive)}）` : ""}`, kind: "ok" });
    if (!error) { setPayTendered(""); setPayDetail(""); setFeeMode("auto"); setFeeManual(""); setDiscMode("auto"); setDiscManual(""); setDiscRateIn(""); }
    if (!error) payIdemRef.current = null; // ★#173: 次の入金は新しいキー
    if (!error) setPayRefreshing(true); // ★C-2
    try { await loadCheck(check.id); } finally { setPayRefreshing(false); }
    return !error;
    } finally { payBusyRef.current = false; setPayBusy(false); }
  }

  async function closeCheck() {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止・締め前提）
    setMsg(null);
    const { error } = await supabase.rpc("check_close", { p_check_id: check.id, p_idem_key: crypto.randomUUID() });
    // 失敗時は伝票が残る＝詳細ビューへ／成功時は setCheck(null) でフロアへ戻る＝フロアへ（現状の動きを変えない）
    if (error) { setMsg({ to: MSG_DETAIL, text: (mig0285On() ? e2ErrJa(error.message) : null) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)), kind: "bad" }); return; } // ★束 E-2（S5・食い違い 159）
    setMsg({ to: MSG_FLOOR, text: `会計完了 ${yen(check.total)}`, kind: "ok" });
    setFeeMsg(null); // R-1a 段2-2: 詳細から出る＝fee カードの文言は持ち越さない（msg は floor 宛で残す）
    const gs = Array.from(new Set(lines.map((l) => l.pay_group))).sort();
    // E8-1b F6: close 後モーダル（合計・お釣り＝最後の現金入金の預り−充当・再印刷・簡易領収書）
    const lastCash = [...payments].reverse().find((p) => p.method === "cash" && p.tendered != null);
    setCloseInfo({
      checkId: check.id, total: check.total,
      change: lastCash ? (lastCash.tendered as number) - lastCash.amount : null,
      groups: gs,
    });
    setRcptIssued([]);
    setRcptForm({ amount: "", name: "", note: rules0175On() ? rcptDefaultDesc : "" }); // ★追補 2 同乗 R-6: 但し書きの既定（編集可）
    setRcptMsg(null);
    // F4b: クローズ後のレシート印刷カード（printer_enabled の店のみ・pay_group ごと・フロア残置用）
    if (printerEnabled) {
      setPrintCard({ checkId: check.id, groups: gs });
      setPrintMsg({});
    }
    setCheck(null);
    await loadOpenMap();
  }

  // ★DP1 P2 b#16: モーダルの「取消する」から呼ぶ。
  //   ★送る RPC と引数は不変＝check_void(p_check_id, p_reason)。理由の取得元が
  //     window.prompt からモーダルの input に変わっただけ（空なら押せない＝旧 `if (!reason) return` と同義）。
  //   ★flush → rpc の順序も不変（保留を先に確定してから取消＝失敗なら中止）。
  async function voidCheck() {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    const reason = voidReasonTextOf(voidChip, voidReason); // ★便 E: 札と書き足し
    if (!voidCanSubmitOf(voidChip, voidReason, payments.length > 0, mig0359On())) return; // ★便 E: 入金の無い伝票は空でもよい（0359 の後）・入金済みは札が要る
    const { error } = await supabase.rpc("check_void", { p_check_id: check.id, p_reason: reason });
    // close と同型＝失敗は伝票が残るので詳細ビュー・成功は setCheck(null) でフロアへ
    if (error) { setMsg({ to: MSG_DETAIL, text: registerErrJa(error.message), kind: "bad" }); return; } // ★束 E-2 版 2 の c（伝票の取消）
    setMsg({ to: MSG_FLOOR, text: "伝票を取消しました", kind: "ok" });
    setFeeMsg(null); // R-1a 段2-2: 同上（close と同型）
    setVoidModal(false); setVoidReason(""); setVoidChip(null);
    setCheck(null);
    await loadOpenMap();
  }

  // ★裁定514-2（#39）: 会計を完了した後（「会計完了」の窓を閉じた後）に領収書を出す＝同じ窓をその伝票で開き直す。
  //   発行済み（取消していない）の領収書を読み込む＝残額は「合計 − 発行済み」（窓の式のまま）。発行は receipt_issue（会計済みの伝票ならいつでも・作り直さない）。
  //   ★食い違い 39: day＝前の営業日の伝票のときだけ渡る（窓の見出しに「◯月◯日の営業日」）。取引日は関数の既定（伝票の会計の時刻の営業日）のまま＝日付は送らない。
  async function reopenReceipt(checkId: string, total: number, day?: string) {
    const [{ data: ls }, { data: rs }] = await Promise.all([
      supabase.from("check_lines").select("pay_group").eq("check_id", checkId),
      supabase.from("receipt_issues").select("id, serial, token, amount, expires_on, biz_date, store_name_snap, recipient, proviso").eq("check_id", checkId).eq("voided", false).order("serial"),
    ]);
    const gs = Array.from(new Set(((ls ?? []) as { pay_group: string }[]).map((l) => l.pay_group))).sort();
    type RcptRow = { id: string; serial: number; token: string; amount: number; expires_on: string; biz_date: string; store_name_snap: string; recipient: string | null; proviso: string | null };
    setCloseInfo({ checkId, total, change: null, groups: gs.length > 0 ? gs : ["A"], later: true, day });
    setRcptIssued(((rs ?? []) as RcptRow[]).map((r) => ({ id: r.id, serial: r.serial, token: r.token, amount: r.amount, expires_on: r.expires_on, biz_date: r.biz_date, store_name: r.store_name_snap, name: r.recipient ?? "", note: r.proviso ?? "" })));
    setRcptForm({ amount: "", name: "", note: rules0175On() ? rcptDefaultDesc : "" });
    setRcptMsg(null);
    setSplit({ open: false, rows: [], busy: false });
  }

  // ★便 5（A-7）: 頭の切り替え＝開いた伝票は残したまま。押したばかりの注文を先に送り終える（送れなかったら切り替えない＝伝票に断りの字が出る）
  async function goTab(k: RegTab) {
    if (k === tab) return;
    if (check && tab === "floor" && !(await tb.flush())) return;
    if (tab === "reserve") setReservePrefillSeat(null);
    setTab(k);
    if (k === "floor") void loadOpenMap(); // 前の［‹ 卓席へ戻る］と同じ読み直し
  }

  // 段B: 伝票詳細シート（≤900）の背景タップで閉じる＝保留を確定してから閉じる（失敗＝中止・シート維持）
  async function closeDetail() {
    if (!(await tb.flush())) return;
    // R-1a 段2-2: 伝票詳細から**出る時**のクリア（detail 宛の文言はフロアでは描画されない＝
    //   残したままだと次に同じ伝票を開いたときに古い文言が出る）
    setMsg(null);
    setFeeMsg(null);
    setCheck(null);
    if (mig0285On()) void loadOpenMap(); // ★P（12/9）: フロアへ戻る時に読み直す＝卓の中でした入金・先払い・帯の答えを卓一覧の札に出す（前は戻っても前の読みのまま）
  }

  // F3c: 割引/無料 申請（スタッフ can_register）・適用（owner/manager 直接）
  async function requestOrApply() {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（割引は総額に依存・失敗＝中止）
    setMsg(null);
    // ★追補 2（裁定421 候補・0175 v2 ★24）: フラグ true＝店設定の段階と上限で direct／request を決める（上限超え・確定後は申請・2＝不可はボタン自体が無い）。フラグ false＝従来
    const action = rules0175On() ? discountActionOf({ role: roleKey, level: staffDiscountLevelOf(storeSj), amount: apType === "discount" ? apAmount : apGroupBx, cap: staffDiscountCapOf(storeSj) }) : (isManagerUp ? "direct" : "request");
    if (action === "none") return;
    if (rules0175On() && action === "direct" && !isManagerUp && !apReason.trim()) { setMsg({ to: MSG_DETAIL, text: "即時適用には理由が必要です", kind: "bad" }); return; }
    const rpc = action === "direct" ? "approval_direct" : "approval_request";
    const { error } = await supabase.rpc(rpc, {
      p_check_id: check.id, p_pay_group: apGroup, p_type: apType,
      p_amount: apType === "discount" ? apAmount : null,
      p_reason: apReason.trim() || null,
    });
    if (error) { setMsg({ to: MSG_DETAIL, text: `${isManagerUp ? "適用" : "申請"}に失敗: ${apErrJa(error.message)}`, kind: "bad" }); return; }
    setMsg({ to: MSG_DETAIL, kind: "ok",
      text: rpc === "approval_direct" ? (isManagerUp ? "割引/無料を適用しました" : "割引/無料を適用しました（上限内の即時適用・記録あり）") : "割引/無料を申請しました（承認待ち）" });
    setApAmount(0); setApReason("");
    await loadCheck(check.id);
  }

  // F3c: 承認/却下（owner/manager のみ）
  async function decide(approvalId: string, approve: boolean) {
    if (!check) return;
    if (dayBlocked()) return; // ★C層③: 締め済み日の先回り（RPC の関所が本体）
    if (!(await tb.flush())) return; // money 系: 保留を先に確定（失敗＝中止）
    setMsg(null);
    const { error } = await supabase.rpc("approval_decide", { p_approval_id: approvalId, p_approve: approve });
    if (error) { setMsg({ to: MSG_DETAIL, text: `${approve ? "承認" : "却下"}に失敗: ${apErrJa(error.message)}`, kind: "bad" }); return; }
    setMsg({ to: MSG_DETAIL, kind: "ok", text: approve ? "承認しました（伝票に反映）" : "却下しました" });
    await loadCheck(check.id);
  }

  // group 集計（表示用・権威はサーバ＝check_pay/close が最終判定）
  // ★F3c: discount line（kind='discount'・正の値）を小計から減算＝改修 check_group_due と同一規則。
  const groups = Array.from(new Set(lines.map((l) => l.pay_group))).sort();
  const closeOverstayBlock = mig0285On() && !!check && check.status === "open" && (() => { const od = overstayDueOf(leaves, check.end_at, check.end_settled_at, nowMs); return od.leaves.length > 0 || od.table; })(); // ★束 E-2 版 2 の e：答えの無い先払い（時刻を過ぎた）がある間は確定を先に止める（サーバ 0285 の 'overstay unanswered' の鏡）
  const isPrepayRow = (p: Payment) => migLeaveYOn() && !!p.leave_id; // ★案 Y（12/9）: 途中で帰る方の先払いは「会計に入金がある」に数えない（DB の check_group_paid と同じ）
  const paidGroupSet = new Set(payments.filter((p) => !isPrepayRow(p)).map((p) => p.pay_group || "A")); // ★束 E-2（頼み 2-c）
  const aGate = mig0281On() ? payments.some((p) => !isPrepayRow(p) && (p.pay_group || "A") === "A") : payments.length > 0; // ★束 E（裁定583・0281）（9 (c)・427 ⑤ の読み替え）: 人数・延長・席の移動は会計 A に入金がある時だけ止める（B〜F の入金＝途中で帰った方の分は止めない）
  const lineGate = (g: string) => (mig0281On() ? payments.some((p) => !isPrepayRow(p) && (p.pay_group || "A") === (g || "A")) : payments.length > 0); // ★束 E（裁定583・0281）（E-Q5）: 行の削除・付け替えはその行の会計に入金がある時だけ止める
  const nomPaidGate = mig0315On() ? payments.some((p) => !isPrepayRow(p)) : payments.length > 0; // ★0315（門 10・相談役 12/12 23:40 の 1-a）: 指名の種別・同伴と紹介の止め＝先払い（leave_id あり）は数えない・ふつうの入金はどの会計でも止める（DB の check_set_nominations／check_referral_remove の v_paycnt と同じ）
  const prepayOnly = migLeaveYOn() && payments.length > 0 && payments.every((p) => isPrepayRow(p)); // ★門 10（1-a）: 入金が先払いだけ（開始の時刻の直しの断りの字）
  const paidFrozen = mig0282On() && payments.length > 0; // ★0282（32／145／149 案 A）: 入金が 1 回でもあった伝票は伝票の丸め（DB check_group_due と同じ）
  const groupInfo = groups.map((g) => {
    const gl = lines.filter((l) => l.pay_group === g);
    const refCustomer = g === "A" && referral?.burden === "customer" ? referral.amount : 0; // ★0152（裁定298-9）: 客負担の紹介料は A の小計に乗る（check_group_due と同式）
    const bx = gl.filter((l) => l.kind !== "discount").reduce((a, l) => a + l.line_total, 0) + refCustomer;
    const disc = gl.filter((l) => l.kind === "discount").reduce((a, l) => a + l.line_total, 0);
    const net = Math.max(0, bx - disc);
    // ★C4 §6-6: 外税店でも表示 due が DB check_group_due と一致するよう完全鏡像へ
    //   （内税/exempt は groupDueFull 内で従来式 groupDue へ委譲＝1バイト同値・権威はサーバ）。
    const due = check ? groupDueFull(gl, dueSettingsOf(check, estStore, rules0175On(), paidFrozen), refCustomer) : 0; // ★0152: 第 3 引数＝客負担の紹介料（A のみ）。★便 SH-UI-c2 C2-16（裁定424 候補）: 丸めは店設定の現在値（開いている伝票・フラグ true）
    const paid = payments.filter((p) => p.pay_group === g).reduce((a, p) => a + p.amount, 0);
    return { g, bx, disc, net, due, paid, remaining: Math.max(0, due - paid) };
  });
  const allCovered = groups.length > 0 && groupInfo.every((gi) => gi.paid >= gi.due);
  // ★便 A の l（相談役 12/19 15:38・Agoora 14:39 の 2）: 伝票のタブ（注文｜指名・席｜会計）を押して切り替えた時は、タブの中身の一番上を貼りつく帯のすぐ下に出す（3 つとも同じ・前の位置は覚えない）。
  //   帯が貼りつく前（中身の頭が帯の下に見えている）なら送らない。頁ごと一番上（卓の名前と合計）へは戻さない。会計の段（data-pay-steps）が段が進んだ時に帯に隠れていれば、帯のすぐ下へ出す。
  //   見た目だけ＝送る物・金の式・state の値は変えない（dtabTopRef は押した印だけ）。
  const dtabTopRef = useRef(false);
  // ★便 A の j（相談役 12/19 14:38）: 表の頭の「（税・サ込）」の出し分けは消さずに ⓘ 集計方法の中へ（頭は「会計｜請求｜入金済み｜残り」の 1 行）
  const dueHeadTip = `この伝票の表の「請求」は${check?.price_display === "tax_excluded" && (check?.business_tax_status ?? "taxable") === "taxable" ? "（税・サ込）" : "（サ込・内税）"}の額です。`;
  const payStepNow = !allCovered && payments.length === 0 ? 1 : !allCovered ? 2 : 3;
  useEffect(() => {
    const press = dtabTopRef.current; dtabTopRef.current = false;
    const sticky = document.querySelector<HTMLElement>("[data-regsticky]");
    if (!sticky) return;
    const barBottom = sticky.getBoundingClientRect().bottom;
    const toBelowBar = (el: HTMLElement | null) => { if (!el) return; el.style.scrollMarginTop = `${Math.ceil(sticky.getBoundingClientRect().height)}px`; el.scrollIntoView({ block: "start", behavior: "auto" }); };
    if (press) { const top = document.querySelector<HTMLElement>("[data-dtab-top]"); if (top && top.getBoundingClientRect().top < barBottom - 0.5) toBelowBar(top); return; }
    const steps = document.querySelector<HTMLElement>("[data-pay-steps]");
    if (steps && steps.getBoundingClientRect().top < barBottom - 0.5) toBelowBar(steps);
  }, [dtab, payStepNow, check?.id]);
  // ★0187（便 EXT・Agoora 確定 10/27（2））: 延長のご案内の行＝今の時間帯に合う延長時間（長さごとに 1 行・時間帯つき→選択中→既定）。旧い凍結（band なし）・フラグ false＝[]（ボタンを出さない）
  const extGuideRows = check && mig0187On() ? extGuideRowsOf((check.ext_menu_snap ?? []) as ExtSnapItem[], bizClockOf(new Date(nowMs), cutoffHm).min, (check as { ext_rule_id?: string | null }).ext_rule_id ?? null) : [];
  // ★便 B M-70（2026-11-04）: 延長シミュレーション＝延長 1〜3 回後の合計（会計と同じ関数 groupDueFull・伝票の凍結値 ext_fee／ext_min・人数制は人数倍）。
  //   自動店は実時計の回数（timeStatusOf）から・手動店は追加済みの延長の行数から続ける。表示だけ（権威はサーバ）。
  //   ★Agoora 指摘（20:59）: 延長パターンごと（平日通常／週末通常／VIP 延長＝ext_menu_snap の全行）に表を出す。snap が無い旧伝票は既定 1 つ
  const vipExtPerExt = check ? vipExtPerExtensionOf(check.vip_ext_snap, check.people) : 0; // ★332: 延長 1 回につき足される VIP 料金の行の額（凍結が無い伝票は 0＝今までどおり）
  const extEstimatePatterns = check && check.status === "open" ? extEstimatePatternsOf(check.ext_menu_snap, { extMin: check.ext_min, extAmount: check.ext_fee, ruleId: (check as { ext_rule_id?: string | null }).ext_rule_id ?? null }, {
    lines: lines.filter((l) => l.pay_group === "A"), settings: dueSettingsOf(check, estStore, rules0175On(), paidFrozen), referralCustomer: referral?.burden === "customer" ? referral.amount : 0,
    units: check.time_per === "person" ? (check.people ?? 1) : 1, people: check.people, perPerson: check.time_per === "person",
    baseBlocks: timeMode === "auto" ? timeStatusOf(new Date(check.started_at).getTime(), nowMs, check.set_min, check.ext_min).blocks : extAddedBlocksOf(lines),
    startedAtMs: new Date(check.started_at).getTime(), setMin: check.set_min,
    vipExt: vipExtPerExt, // ★332
  }) : [];
  // 段0R 第1陣: planA .sumrow（注文タブの伝票サマリ）用の伝票全体合計。
  // ★会計タブ「会計（伝票グループ別）」が描いている groupInfo を group 横断で足すだけ＝
  //   小計 bx / 割引 disc / 請求（サ料込）due はテーブルの各列と同一値。新しい計算はしていない。
  // ★便 X13-G W-15: 伝票の外税／内税（開卓時の凍結値）と内訳（groupDueFull と同じ式を分解＝表示だけ）
  const exclTax = check?.price_display === "tax_excluded" && (check?.business_tax_status ?? "taxable") === "taxable";
  const taxMk = check ? taxMarkOf(exclTax) : "";
  const breakdownOfGroup = (g: string) => { const gl = lines.filter((l) => l.pay_group === g); const ref = g === "A" && referral?.burden === "customer" ? referral.amount : 0; return check ? dueBreakdownOf(gl, dueSettingsOf(check, estStore, rules0175On(), paidFrozen), ref) : null; };
  const sumBd = groups.map(breakdownOfGroup).reduce((a, b) => (b ? { net: a.net + b.net, service: a.service + b.service, tax: a.tax + b.tax, rounding: a.rounding + b.rounding, due: a.due + b.due, payFee: a.payFee + b.payFee, allIn: a.allIn + (b.allIn ?? 0) } : a), { net: 0, service: 0, tax: 0, rounding: 0, due: 0, payFee: 0, allIn: 0 }); // ★0210 v2（【F5】の確かめ 2）: 税・サ込みの額（allIn）も足す＝内訳の段の和が合計に合う
  const sumBx = groupInfo.reduce((a, gi) => a + gi.bx, 0);
  const sumDisc = groupInfo.reduce((a, gi) => a + gi.disc, 0);
  const sumDue = groupInfo.reduce((a, gi) => a + gi.due, 0);
  // ★見やすさ 1（4・一部入金・Agoora OK 案 a）: 頭・会計のタブ・注文のタブで出す「入金済み」と「残り」＝groupInfo と同じ値（計算は変えない・出す所を足すだけ）
  const headPaid = groupInfo.reduce((a, gi) => a + gi.paid, 0);
  const headUnpaid = check?.status === "open" && dueUnpaidOf(sumDue, headPaid, !payRefreshing); // ★便 4 の 4: 支払いがない＝伝票の頭の「合計」と明細の下の「合計（税込）」を赤（入金を読み直している間は今のまま）
  const headRem = groupInfo.reduce((a, gi) => a + Math.max(0, gi.remaining), 0);
  // 割引申請フォームの上限＝選択 group の割引前小計（既存 discount を除いた bx）
  const apGroupBx = groupInfo.find((gi) => gi.g === apGroup)?.bx ?? 0;

  // ── E8-1 ⑦「会計分け」: 3箇所に散っていた英字テキスト入力をセグメント統一 ──
  //   既知グループ＝明細の実在 group ∪ A ∪ 「＋会計を分ける」で作った未使用グループ。
  //   ★pay_group の意味・送る引数は不変＝入力 UI の置換のみ（分割会計の実体は従来どおり行単位）。
  const groupChoices = Array.from(new Set(["A", ...groups, ...extraGroups])).sort();
  const splitOn = groupChoices.length > 1;
  // E8-1b F5: 上限は A〜F（mig0091 check_line_set_group の '^[A-F]$' に整合＝6分割まで）
  function addSplitGroup(apply: (g: string) => void) {
    for (let i = 0; i < 6; i++) {
      const g = String.fromCharCode(65 + i);
      if (!groupChoices.includes(g)) { setExtraGroups((xs) => [...xs, g]); apply(g); return; }
    }
  }
  // ★便 E（相談役 12/21 夜の 7 の 1）: 空の会計（明細 0・入金 0）だけ「✕」で消す＝extraGroups から外すだけ（DB は書かない・お金の式は触らない）。A は消せない。選んでいたら A に戻す。
  function removeSplitGroup(g: string) {
    if (!groupRemovableOf(g, lines, payments)) return;
    const r = groupRemoveOf(extraGroups, g, payGroup);
    setExtraGroups(r.extra); setPayGroup(r.selected);
  }
  const groupSeg = (value: string, onChange: (g: string) => void) => (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
      {splitOn && (
        <span className="nox-seg" style={{ display: "inline-flex" }}>
          {groupChoices.map((g) => (
            <button key={g} type="button" className={value === g ? "on" : ""}
              style={{ fontWeight: 800, fontSize: 14, padding: "6px 12px" }}
              onClick={() => onChange(g)}>
              <span className="nox-grpdot" aria-hidden="true" style={{ background: t.payGroupColorOf(g) }} />{/* ★S（12/18 13:58）: 会計の色の丸（分けた伝票だけ＝splitOn の時だけ描く切り替え） */}
              会計{g}
            </button>
          ))}
        </span>
      )}
      <button type="button" style={{ ...btnLight, minHeight: 44, fontSize: 16 }} /* ★便 E の直し 1（12/22 昼の 2）: 入口 4 つとも青の枠・字 16・高さ 44 以上 */
        disabled={groupChoices.length >= GROUP_MAX} data-grp-add="seg"
        onClick={() => addSplitGroup(onChange)}>
        {GROUP_ADD_LABEL}
      </button>
      {groupChoices.length >= GROUP_MAX && <span className="nox-grp-max" data-grp-max="seg">{GROUP_MAX_NOTE}</span>}
    </span>
  );

  // E8-1 ⑤: 着卓中（この伝票の按分重み>0）＝CastPicker の先頭グループ＋バッジ
  // ★裁定110: 名簿＝キーの存在（w=0 も在籍＝按分なし）。★便 S（S-6 ②）: 離席済み（ended_at）は着卓中に数えない（名簿の行＝着席ログとして残る）
  const activeNomIds = activeIdsOf(noms);
  const seatedIds = new Set(Object.keys(nomWeights).filter((id) => activeNomIds.has(id) || !noms.some((n) => n.cast_id === id)));
  // ★B3 裁定211（#64）: 「接客中」＝他卓の open 伝票の名簿（loadOpenMap の openNoms を再利用＝新規クエリ 0）。自伝票は着卓中が優先。
  const servingIds = new Set(
    Object.entries(openNoms).filter(([cid]) => cid !== check?.id).flatMap(([, ids]) => ids),
  );
  // ★便 S（S-6 ①）: 他卓に着いている人の卓名（「着卓中（B2）」・移す確認文）
  const servingSeat = servingSeatMapOf(openNoms, primaryOf, (sid) => seats.find((s) => s.id === sid)?.name ?? null, check?.id ?? null);
  // E8-1d: 指名種別の判定（表示専用・金額に一切関与しない）。
  //   課金行の凍結 fee_kind のみを見る（hon_shimei > jonai_shimei > dohan・mig0084 の cast_id 付き行）。
  //   ★R-2a-2: 旧「優先2＝伝票の nom_type へフォールバック」は廃止（下の nomKindOf を参照）。
  const castNomKind = (() => {
    const pri: Record<string, number> = { hon: 3, jonai: 2, dohan: 1 };
    const m = new Map<string, "hon" | "jonai" | "dohan">();
    for (const l of lines) {
      if (!l.cast_id) continue;
      const k = l.fee_kind === "hon_shimei" ? "hon" : l.fee_kind === "jonai_shimei" ? "jonai" : l.fee_kind === "dohan" ? "dohan" : null;
      if (!k) continue;
      const cur = m.get(l.cast_id);
      if (!cur || pri[k] > pri[cur]) m.set(l.cast_id, k);
    }
    return m;
  })();
  // ★R-2a-2（D の是正）: 旧実装は課金行の無いキャストへ **UI state の nomType をフォールバック**していた。
  //   その結果 setNomType（タブ切替）だけで、DB を1バイトも変えていないのに選択済みキャスト全員の
  //   バッジが一斉に別種別へ化けた。種別バッジの出所は **check_lines の凍結 fee_kind だけ** とする。
  //   ＝バッジ無し は「まだ何も付いていない」の正しい表示。選択されていること自体は
  //     CastPicker 既存の選択枠（--goldface2 地／--gold 枠／--champ 文字）と「着卓中」チップが表す。
  const nomKindOf = (id: string): "hon" | "jonai" | "dohan" | null => castNomKind.get(id) ?? null;
  // CastPicker へ渡す種別バッジ（本指名=gold／場内=gold2／同伴=muted）
  const nomBadges = (() => {
    const tone = (k: string) => (k === "hon" ? "gold" as const : k === "jonai" ? "gold2" as const : "muted" as const);
    const m = new Map<string, { label: string; tone: "gold" | "gold2" | "muted" }>();
    for (const ca of casts) {
      const k = nomKindOf(ca.id);
      if (k) m.set(ca.id, { label: NOM_LABEL[k], tone: tone(k) });
    }
    return m;
  })();
  // E8-1 #14: 分配プレビュー（表示計算のみ・按分の権威は check_set_nominations→payOf 側で不変）
  // ★便 S（S-6 ②）: 分配率の節＝着席中かつフリー以外（フリーは席の節へ）。名簿（nomWeights）にはフリーも残る＝保存は全置換のまま
  const dohanShare = dohanShareOf(nomDohan, storeSj); // ★b1（12/9）: フリー＋同伴の人は分配率の節に出す（等分の店は {}＝今のまま）
  const shareIds = new Set(shareCardIdsOf(Object.keys(nomWeights), nomKinds, seatedIds, dohanShare));
  const nomSelected = casts.filter((ca) => shareIds.has(ca.id)); // ★裁定110: w=0 も名簿
  const nomTotalW = nomSelected.reduce((a, ca) => a + (nomWeights[ca.id] ?? 0), 0);
  const seatRowsNow = seatRowsOf(noms, nomKinds, castName, dohanShare); // ★2026-11-17（N1）: フリーの行（「この卓のキャスト」の一覧の中・分配率の欄なし）

  // タブセグメント（E5a: inline 再発明 segBtn を共通部品 .nox-seg へ。POS のタップ標的維持で
  // flex:1 / fontSize 13 / padding 9px 10px のみローカル上書き＝旧リテラル #1F1B12/#14120C を廃止）
  const segLocal: React.CSSProperties = { flex: 1, fontWeight: 800, fontSize: 14, padding: "9px 10px" };
  // ★席種のタブ（Agoora 12/1 19:21）: タブ（席種が 1 つの店は []）・今のタブ（無い席種は「すべて」）・床に並べる席（並びは今のまま）
  const seatTabs = seatTabsOf(seats, openMap);
  const seatTabNow = seatTabRestoreOf(seatTab, seatTabs);
  const regTabs = regTabsOf({ showReserve, showHistory: castLevel === null, showKeep: !orderOnly }); // ★便 5（A-9）: キャストに会計履歴は出さない・注文までのキャストにボトルキープは出さない
  const seatGroups = seatGroupsOf(seats, seatTabNow, seatTabs); // ★v2: 「すべて」は席種ごとの見出しの群・席種のタブとタブの無い店は見出し無しの 1 群

  return (
    // E8-1b F6: nox-printpage＝簡易領収書の印刷隔離（.nox-print 以外は印刷時に落ちる・E5b 機構の流用）
    <div className="nox-printpage nox-mv1">
      {/* ★見やすさ 1（相談役 12/18 04:15 の 1・見-5）: レジの題「レジ・卓席管理」（予約のタブの時も同じ題）。横にヘルプのボタン（便 11 の形・前は卓の段の右の末に置いていた物を題の横へ） */}
      <div className="nox-pagehead" data-register-title="1"><div><div className="nox-pagehead-titlerow" data-title-long="1"><h1>レジ・卓席管理</h1><span data-help-floor="1"><HelpScreenBtn /></span></div></div></div>
      {/* ★レジの便 5（相談役 12/22・見本 v11 の A-1）: 2 行目＝切り替え［フロア N / M｜予約 N｜会計履歴｜ボトルキープ］。席種の絞り込みはフロアの箱の右上へ。役ごとに出す物は今の柵のまま（regTabsOf） */}
      {regTabs.length > 0 && (
        <div className="nox-regtabs" role="tablist" aria-label="レジの画面" data-head-row2="1" style={{ "--n": regTabs.length } as React.CSSProperties}>
          {regTabs.map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? "on" : undefined} data-reg-tab={k} data-rsv-btn={k === "reserve" ? rsvToday ?? 0 : undefined} onClick={() => void goTab(k)}>
              {k === "floor" ? <>フロア <span className="num">{seats.filter((x) => !!openMap[x.id]).length} / {seats.length}</span></>
                : k === "reserve" ? <>予約{rsvToday ? <span className="num"> {rsvToday}</span> : null}</>
                : k === "history" ? "会計履歴" : "ボトルキープ"}
            </button>
          ))}
        </div>
      )}

      {tab === "reserve" && showReserve ? (
        <ReservationPanel
          storeId={storeId} seats={seats} casts={casts}
          photoUrls={photoUrls} todayIds={todayIds}
          prefillSeatId={reservePrefillSeat}
          onPrefillConsumed={() => setReservePrefillSeat(null)}
          isManagerUp={isManagerUp} spDows={spDows} onSpecialOpened={(d) => setTodayPriceDow(d)}
        />
      ) : (
    /* 動線改修v3（案B・選択駆動ビュー切替）: 正本 nox-register-mock-planB-viewswitch.html。
       ★state は既存の check 1本のみ＝URL 遷移なし・伝票 state も連打束ね 700ms も会計 RPC も不変。
       未選択＝フロア全幅／選択＝伝票全面（フロアは描画しない）＝2列を常時確保しない（v2R の grid 教訓）。 */
    <div className="nox-regmain">
      {/* レジ時間UX R1（裁定29）: 開卓モーダル。フリー卓タップ→即 open を廃し「開卓（セット開始）」を
          明示確定にする（誤タップ開栓の防止）。人数は任意＝空欄なら従来どおり null 送信
          （time_per='person' の店は人数倍に効くため入力を促す注記を出す）。 */}
      {openSeatTarget && (
        <Modal onClose={() => { if (!openBusy) setOpenSeatTarget(null); }} maxWidth={560}>{/* ★裁定352 改訂（便 N1014 A-1）: BANZEN 形＝中央寄せ・幅 80%（上限 560px・globals.css :has）・文字と余白 1.5 倍 */}
          <div data-open-seat-modal="1" style={{ padding: "6px 4px 2px" }}>
          <h3 style={{ ...t.cardTitle, fontSize: 21, margin: "0 0 10px" }}><SeatKindTag kind={openSeatTarget.kind} />{" "}{openSeatTarget.name} を開卓<HelpQ spot="open.head" /></h3>{/* ★裁定352: 見出し「<卓名> を開卓」・★v2（相談役 12/2 10:35 の 3）: 見出しにだけ席種の札（席名の前＝「<卓名> を開卓」の字は今のまま） */}
          {/* ★字の便 2（#1）: 説明の字は消して見出しの［？］（NX-0111）へ */}
          <div style={{ height: 10 }} />
          {/* ★裁定352: 人数＝−／＋ステッパー（既定 1・下限 1・上限＝卓の定員があればそれ・無ければ 20）・直接入力なし。送る RPC（check_open・p_people）は不変 */}
          {(() => { const cap = (openSeatTarget as { capacity?: number | null }).capacity; const max = typeof cap === "number" && cap > 0 ? cap : 20; const n = Math.max(1, Number(openPeople) || 1); return (
          <div style={{ marginBottom: 22 }} data-people-stepper="1" data-people-max={max}>
            <span style={{ ...t.fieldLabel, fontSize: 15, display: "block", marginBottom: 10 }}>人数<HelpQ spot="open.people" /></span>{/* ★字の便 2（#2）: 「延長は追加時点の人数で確定」は［？］（NX-0421）へ */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 18 }}>
              <button type="button" aria-label="人数を減らす" disabled={openBusy || n <= 1} onClick={() => setOpenPeople(String(Math.max(1, n - 1)))}
                style={{ ...btnLight, width: 72, height: 60, fontSize: 30, fontWeight: 800, padding: 0, opacity: n <= 1 ? 0.4 : 1 }}>−</button>
              <span className="num" aria-live="polite" style={{ minWidth: 96, textAlign: "center", fontSize: 40, fontWeight: 800 }}>{n}<span style={{ fontSize: 18, fontWeight: 600, marginLeft: 6 }}>名</span></span>
              <button type="button" aria-label="人数を増やす" disabled={openBusy || n >= max} onClick={() => setOpenPeople(String(Math.min(max, n + 1)))}
                style={{ ...btnLight, width: 72, height: 60, fontSize: 30, fontWeight: 800, padding: 0, opacity: n >= max ? 0.4 : 1 }}>＋</button>
            </div>
          </div>
          ); })()}
          {/* ★便 GV-C C-2（352 追補1）: お客様（任意）＝既存客優先・新規登録可・検索（377 の共通モーダル）。352 の既定（人数ステッパー・ルールの横並び・中央の開卓ボタン）は不変 */}
          <div style={{ marginBottom: 20 }} data-open-cust="1">
            <span style={{ ...t.fieldLabel, fontSize: 15, display: "block", marginBottom: 10 }}>お客様{orderOnly && <HelpQ spot="open.nom_stage1" />}</span>{/* ★字の便 2（#6・#7）: （任意）を消す・段階 1 の指名の案内は［？］（NX-0424） */}
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {openCust ? (
                <>
                  {openCustList.map((c, i) => ( /* ★お客様 2 人以上（12/12 20:25）: 札で並べ 1 人ずつ外す・1 人目を外すと 2 人目が繰り上がる */
                    <span key={c.id} data-open-cust-chip={i + 1} className="nox-ochip">{/* ★見やすさ 2 の B（12/18）: 札＝名前と ✕（外す）を 1 つの枠に・1 人目の「変更」は札の中の小さい字 */}
                      <span className="nm">{c.name}</span>
                      {i === 0 && <button type="button" className="nox-ochip-chg" disabled={openBusy} onClick={() => { setOpenCustAddMode(false); setOpenCustPick(true); }}>変更</button>}
                      <button type="button" className="nox-ochip-x" aria-label={`${c.name} を${OPEN_CUST_REMOVE_LABEL}`} disabled={openBusy} data-open-cust-remove={i + 1} onClick={() => { const next = removeOpenCustOf(openCustList, c.id); setOpenCustList(next); if (next.length === 0) { setOpenCustTantou([]); } /* ★便 D: 指名はお客様と別＝お客様を全部外しても選んだ指名は残す */ }}>{OPEN_CUST_REMOVE_LABEL}</button>
                    </span>
                  ))}
                  <button type="button" className="nox-ochip-add" disabled={openBusy} data-open-cust-add="1" onClick={() => { setOpenCustAddMode(true); setOpenNomAt(null); setOpenCustPick(true); }}>{OPEN_CUST_ADD_LABEL}</button>
                </>
              ) : (
                <button type="button" className="nox-ochip-add" disabled={openBusy} onClick={() => { setOpenCustAddMode(false); setOpenCustPick(true); }}>{OPEN_CUST_ADD_LABEL}{/* ★便 D の直し 1: 「＋ お客様を選ぶ」→ 足す時と同じ字 */}</button>
              )}
            </div>
            {/* ★裁定591（N-3）: お客様の下に「指名：あかり（本指名）」と「変更」（2 段目へ戻る）。段階 1（注文のみ）は 2 段目を出さず案内の 1 行（Q5） */}
            {openNomRowShownOf({ orderOnly }) && (
              <div data-open-nom-summary={openSeatNoms.length} className="nox-opennom">{/* ★便 D（相談役 12/21 夜）: 指名は札（名前・区分・✕）と［＋ 指名を追加する］＝お客様の段と同じ形・お客様 0 人でも出す（決めの点 A） */}
                <span className="lb">指名キャスト</span>
                <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {openSeatNoms.map((n, i) => {
                    const nm = casts.find((c) => c.id === n.castId)?.name ?? "";
                    return (
                      <span key={n.castId} data-open-nom-chip={i + 1} data-open-nom-chip-kind={n.kind} className="nox-ochip">
                        <button type="button" className="nm nox-ochip-open" disabled={openBusy} data-open-nom-chip-open={i + 1} aria-label={`${nm}（${OPEN_NOM_KIND_LABEL[n.kind]}）を選び直す`} onClick={() => setOpenNomPick(true)}>{nm}<small style={{ fontSize: 14, color: "var(--sub)", marginLeft: 6, fontWeight: 700 }}>{OPEN_NOM_KIND_LABEL[n.kind]}</small></button>{/* ★便 D の直し 4・5（相談役 12/21 夜の 3）: 区分の字 14・札を押すと足す窓で選び直す */}
                        <button type="button" className="nox-ochip-x" aria-label={`${nm} を${OPEN_NOM_REMOVE_LABEL}`} disabled={openBusy} data-open-nom-remove={i + 1} onClick={() => setOpenSeatNoms((v) => toggleOpenNom(v, n.castId, tantouOf(openCustTantou, casts)))}>{OPEN_NOM_REMOVE_LABEL}</button>
                      </span>
                    );
                  })}
                  <button type="button" className="nox-ochip-add" disabled={openBusy} data-open-nom-add="1" onClick={() => setOpenNomPick(true)}>{OPEN_NOM_ADD_LABEL}</button>
                </span>
              </div>
            )}
            {openNomRowShownOf({ orderOnly }) && openHonSplitNoteShownOf(openSeatNoms) && <p data-open-hon-split="1" style={{ fontSize: 14, color: "var(--sub)", margin: "6px 0 0", lineHeight: 1.6 }}>{OPEN_HON_SPLIT_NOTE}</p>}
          </div>
          {/* ★見やすさ 2 の B（12/18）: 区分の段はお客様・指名の後（見本の ④）へ移した・中身と出す条件は同じ */}
          {/* ★116-UI（D2・設計ロック §2）: 料金区分セレクタ。active 1件以上の店のみ表示・既定=sort 最小・
              「指定なし」なし。区分は開栓時に凍結（mig0128）＝あとから変更不可。 */}
          {openCats.length >= 1 && orderOnly && (/* ★0231（相談役 11/27 12:10）（12:35 の 2）: 段階 1 は選ばせない＝サーバがレジの初めの区分（defaultOpenCategoryOf と同じ）を選ぶ・案内だけ */
            <p data-order-only-cat="1" style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 20px" }}>料金区分: {openCats.find((c) => c.id === defaultOpenCategoryOf(openCats))?.name ?? "区分なし（ふつうの料金）"}</p>
          )}
          {openCats.length >= 1 && !orderOnly && (/* ★0231（相談役 11/27 12:10）: 段階 1 の子に料金区分を選ばせない */
            <div style={{ ...t.fieldLabel, fontSize: 15, display: "block", marginBottom: 20 }} data-open-cat="1">
              料金区分<HelpQ spot="open.category" />{/* ★字の便 2（#4）: NX-0422 */}
              {(() => { /* ★見やすさ 2 の B（相談役 12/18 13:32・見本_構成_1218 §3 ④）: 区分が 4 つまでは横並びの札（選んでいる物は青の地）・5 つ以上は今のプルダウン。選べる物と送る値（openCatSel）は同じ */
                const opts = [...(mig0210On() && openCats.some((c) => c.first_visit) && !openCats.some((c) => !c.first_visit) ? [{ id: "", label: "区分なし（ふつうの料金）" }] : []), ...openCats.map((c) => ({ id: c.id, label: `${c.name}${mig0210On() && c.first_visit ? "（初回料金）" : ""}` }))];
                return opts.length <= 4 ? (
                  <span className="nox-seg nox-opencat-seg" role="radiogroup" aria-label="料金区分" data-open-cat-seg={opts.length}>
                    {opts.map((o) => <button key={o.id || "none"} type="button" role="radio" aria-checked={openCatSel === o.id} className={openCatSel === o.id ? "on" : undefined} disabled={openBusy} onClick={() => setOpenCatSel(o.id)}>{o.label}</button>)}
                  </span>
                ) : (
                <select
                  value={openCatSel} onChange={(e) => setOpenCatSel(e.target.value)}
                  style={{ ...t.input, fontSize: 15, width: "100%", maxWidth: 360, display: "block", marginTop: 8 }}
                >
                  {mig0210On() && openCats.some((c) => c.first_visit) && !openCats.some((c) => !c.first_visit) && <option value="">区分なし（ふつうの料金）</option>}
                  {openCats.map((c) => <option key={c.id} value={c.id}>{c.name}{mig0210On() && c.first_visit ? "（初回料金）" : ""}</option>)}
                </select>
                );
              })()}
              {mig0210On() && (() => { // ★0210: 来店の記録がある客で初回＝注意 1 行（止めない）
                const note = visitNoteOf({ categoryFirstVisit: !!openCats.find((c) => c.id === openCatSel)?.first_visit, lastVisitAt: openCustLastVisit });
                return note ? <span data-first-visit-note="1" title={note} style={{ fontSize: 14, color: "var(--ink)", fontWeight: 800, display: "block", marginTop: 6 }}>{OPEN_VISITED_STATE}</span> : null; /* ★字の便 2（#4）: 注意の文を状態「来店の記録あり」に縮める（濃く） */
              })()}
            </div>
          )}
          {/* R2-a（mig0098 R2-5）: 開卓時ルール選択（owner/manager・有効 set ルール2件以上の店のみ表示＝0〜1件は非表示）。選び直しは不可（void→再開卓）＝RPC 側の裁定どおり。
              ★裁定352 改訂: プルダウン廃止→横並びのセグメント（自動／各ルール名・選択中は金塗り・既定は自動） */}
          {isManagerUp && setRules.length >= 2 && (
            <div style={{ marginBottom: 20 }} data-rule-seg="1">
              <span style={{ ...t.fieldLabel, fontSize: 15, display: "block", marginBottom: 10 }}>セット料金ルール</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {[{ id: "", label: "自動" }, ...setRules.map((r) => ({ id: r.id, label: setRuleLabel(r) }))].map((o) => (
                  <button key={o.id || "auto"} type="button" disabled={openBusy} onClick={() => setOpenRuleSel(o.id)} aria-pressed={openRuleSel === o.id}
                    style={{ ...(openRuleSel === o.id ? t.btnGold : btnLight), minHeight: 44, padding: "8px 16px", fontSize: 15, fontWeight: 800 }}>{o.label}</button>
                ))}
              </div>
            </div>
          )}
          {/* ★字の便 2（#5・Agoora 12/14 の絵の受け）: 区分とセットの戻せない事を 1 行に（赤く太く）＋［？］（NX-0423） */}
          {((openCats.length >= 1 && !orderOnly) || (isManagerUp && setRules.length >= 2)) && (
            <p data-open-locked="1" style={{ fontSize: 14, color: "var(--bad)", fontWeight: 800, margin: "-8px 0 18px" }}>{OPEN_LOCKED_LINE}<HelpQ spot="open.locked" /></p>
          )}
          {/* ★便 X13-G W-14: VIP 料金の行（VIP 席でルールがあるときだけ）と開卓時の見込み（人数・ルールの選択で即時に変わる・「自動」は今の時刻で当たるルール） */}
          {/* ★束 N の 1 節 版 2（決め D-1・D-2）: 旗が true＝見込み＝check_open_estimate の返り（開卓の直後の伝票の合計・明細の名前のまま・指名料も額つき）。false＝下の今の 3 行のまま */}
          {migOpenEstOn() ? (
            <OpenEstimateBox view={openEst && openEst.ok ? openEstimateViewOf(openEst, (id) => casts.find((c) => c.id === id)?.name) : null} loading={openEstLoading} ngText={openEst && !openEst.ok ? openEstimateNgTextOf(openEst.reason) : null} />
          ) : estStore && (() => {
            const est = openEstimateOf({ store: estStore, rules: estRules, seatKind: openSeatTarget.kind ?? null, categoryId: openCatSel || null, people: Number(openPeople) || 1, ruleId: openRuleSel || null, now: new Date(), cutoffHm: estStore.cutoff, priceDow: mig0201dOn() ? todayPriceDow : null });
            const b = est.breakdown; const mark = taxMarkOf(b.excluded);
            const setPart = `セット ${yen(est.setUnit)}${est.setQty > 1 || est.setLabel === "人ごと" ? `×${est.setQty} 名` : ""}`;
            const vipPart = est.vip ? `VIP ${yen(est.vip.amount)}${est.vip.per === "person" ? `×${est.vip.qty} 名` : ""}` : null;
            return (
              <div className="nox-inset" data-open-estimate="1" style={{ padding: "10px 14px", marginBottom: 18, fontSize: 14, lineHeight: 1.8 }}>
                {est.vip && (
                  <div data-open-vip="1" style={{ fontWeight: 700 }}>VIP 料金（1 回） {yen(est.vip.amount)}{mark}{est.vip.per === "person" ? `（1 人 ${yen(est.vip.amount)} × ${est.vip.qty} 人）` : ""}{/* ★字の便 2（#10）: （卓ごと）を行の字から外す */}</div>
                )}
                <div className="num" data-open-est-sub="1">{setPart}{vipPart ? `＋${vipPart}` : ""}＝{yen(b.net)}{mark}</div>
                {b.excluded ? (
                  <div className="num" data-open-est-total="1" style={{ color: "var(--ink)" }}>サービス料 {yen(b.service)}・消費税 {yen(b.tax)}{b.rounding ? `・端数 ${b.rounding > 0 ? "+" : "−"}${yen(Math.abs(b.rounding))}` : ""}・<b style={{ color: "var(--ink)" }}>合計見込み {yen(b.due)}（税込）</b></div>
                ) : (
                  <div className="num" data-open-est-total="1" style={{ color: "var(--ink)" }}>サービス料 {yen(b.service)}・<b style={{ color: "var(--ink)" }}>合計見込み {yen(b.due)}（税込）</b>{b.tax ? `・うち消費税 ${yen(b.tax)}` : ""}</div>
                )}
              </div>
            );
          })()}
          {/* ★裁定352 改訂: 主ボタン「開卓（セット開始）」を中央に大きく 1 つ（幅 100%・高さ 56px）。「予約を入れる」「やめる」はその下に小さく横並び（相席・予約の導線は不変） */}
          <div className="nox-openfoot" data-open-foot="1">{/* ★見やすさ 2 の B（12/18・見本 ⑥）: 開卓のボタンとやめるは窓の下に固定（中を送っても見える） */}
          {spNote && <div className="nox-inset" role="alert" data-special-open-note="1" style={{ padding: "10px 14px", marginBottom: 12, fontSize: 14, fontWeight: 700, color: "var(--bad, #e55)" }}>{spNote}</div>}
          {spAsk ? (/* ★0201d（裁定478・文は相談役の固定）: 店長以上の問い＝臨時営業にするか → 料金の曜日 */
            <div className="nox-inset" data-special-open-ask={spAsk.step} style={{ padding: "12px 14px", marginBottom: 12, fontSize: 14, lineHeight: 1.7 }}>
              {spAsk.closed && <div style={{ fontWeight: 700 }}>{SPECIAL_CLOSED_NOTE}</div>}
              {spAsk.step === "ask" ? (
                <>
                  <div style={{ fontWeight: 700, marginBottom: 10 }}>{spAsk.closed ? "臨時営業にしますか？" : SPECIAL_OPEN_ASK}</div>
                  <div style={{ display: "flex", gap: 10 }}>
                    <button type="button" style={{ ...t.btnGold, flex: 1 }} disabled={openBusy} onClick={() => setSpAsk({ ...spAsk, step: "dow" })} data-special-open-yes="1">臨時営業にする</button>
                    <button type="button" style={{ ...t.btnGhost, flex: 1 }} disabled={openBusy} onClick={() => setSpAsk(null)}>しない</button>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ fontWeight: 700, marginBottom: 10 }}>{SPECIAL_OPEN_DOW_ASK}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {spDows.map((d) => <button key={d} type="button" style={{ ...t.btnGhost, minWidth: 56 }} disabled={openBusy} onClick={() => void confirmSpecialOpen(d)} data-special-open-dow={d}>{DOW_JA[d]}曜</button>)}
                  </div>
                  {spDows.length === 0 && <div style={{ color: "var(--sub)" }}>営業する曜日がありません（設定 › 営業時間・定休日 を確かめてください）</div>}
                  <button type="button" style={{ ...t.btnCancel44, display: "block", margin: "12px auto 0" }} disabled={openBusy} onClick={() => setSpAsk({ ...spAsk, step: "ask" })}>もどる</button>
                </>
              )}
            </div>
          ) : (
          <button style={t.btnPrimary56} disabled={openBusy} onClick={() => void confirmOpenSeat()} data-open-seat="1">
            開卓（セット開始）
          </button>
          )}
          <div className="nox-actions" style={{ display: "flex", gap: 18, justifyContent: "center", alignItems: "center", marginTop: 12 }}>
            {/* ★見やすさ 1 の後半（10:05 の決め）: 開卓の窓の「予約を入れる」は外した（予約は題の横の［予約］から） */}
            <button type="button" style={t.btnCancel44} disabled={openBusy}
              onClick={() => setOpenSeatTarget(null)} data-open-cancel="1">やめる</button>
          </div>
          </div>
          </div>
        </Modal>
      )}
      {/* ★裁定368／370（便 GV-A）: お客様を選ぶ共通モーダル（ボトル投入直後・お客様チップ・キープ登録の未付与） */}
      {openCustPick && openSeatTarget && (/* ★便 GV-C C-2: 開卓前＝伝票なし＝select（選ぶだけ・新規登録はこのモーダルで customer_register）。伝票 id はまだ無い＝空の uuid（この伝票のお客様＝0 件） */
        <CustomerPickModal storeId={storeId} checkId="00000000-0000-0000-0000-000000000000" mode="select" onClose={() => { setOpenCustPick(false); setOpenNomAt(null); setOpenCustAddMode(false); }} noNew={castSelf} /* ★340（12/8）: キャスト本人には「新規登録して選ぶ」を出さない */
          onPicked={(name, customerId) => { if (customerId && name) setOpenCustList((l) => openCustAddMode ? addOpenCustOf(l, { id: customerId, name }) : replaceFirstOpenCustOf(l, { id: customerId, name })); setOpenCustPick(false); setOpenCustAddMode(false); }}
          /* ★裁定591（N-3）: お客様を押すと同じ窓が「指名のキャスト」へ（段階 1 は出さない＝Q5）。決めると開卓の窓へ戻る */
          step2={!openCustAddMode && openNominateShownOf({ orderOnly, hasCustomer: true }) ? (pc, back) => {
            const tantou = tantouOf(pc.castIds, casts);
            const same = openCust?.id === pc.id;
            return (
              <OpenNominateStep key={pc.id} customerName={pc.name} casts={casts} photoUrls={photoUrls} tantou={tantou} servingSeat={servingSeat}
                sets={{ seatedIds: new Set<string>(), servingIds, punchedInIds: todayIds, shiftIds, lateIds, outIds }}
                initial={same || openSeatNoms.length > 0 ? openSeatNoms : initialOpenNomsOf(tantou)} busy={openBusy} /* ★便 D: 先に［＋ 指名を追加する］で選んだ指名があれば、それを初めの選びに（担当で置き換えない） */
                onBack={() => { setOpenNomAt(null); back(); }}
                onDecide={(noms) => { setOpenCustList((l) => replaceFirstOpenCustOf(l, { id: pc.id, name: pc.name })); setOpenCustTantou(pc.castIds); setOpenSeatNoms(noms); setOpenNomAt(null); setOpenCustPick(false); }} />
            );
          } : undefined}
          step2Start={openNomAt} />
      )}
      {openNomPick && openSeatTarget && (/* ★便 D（相談役 12/21 夜）: 開卓の窓の［＋ 指名を追加する］＝お客様の窓の 2 段目と同じ部品（選ぶだけ・RPC は呼ばない）・決める＝今の選びを置き換える */
        <Modal onClose={() => { if (!openBusy) setOpenNomPick(false); }} maxWidth={560} scroll>
          <h3 style={{ margin: "0 0 10px", fontSize: 18 }} data-open-nom-pick="1">{OPEN_NOM_TITLE}</h3>
          <OpenNominateStep casts={casts} photoUrls={photoUrls} tantou={tantouOf(openCustTantou, casts)} servingSeat={servingSeat}
            sets={{ seatedIds: new Set<string>(), servingIds, punchedInIds: todayIds, shiftIds, lateIds, outIds }}
            initial={openSeatNoms} busy={openBusy}
            onDecide={(noms) => { setOpenSeatNoms(noms); setOpenNomPick(false); }} />
        </Modal>
      )}
      {custPick && check && (
        <CustomerPickModal storeId={check.store_id} checkId={check.id} target={custPick} castIds={nomSelected.map((c) => c.id)} noKeep={orderOnly} /* ★0231（相談役 11/27 12:10）（12:35 の 1）: 段階 1 はキープを作らない */ noNew={castSelf} /* ★340（12/8） */
          onClose={() => setCustPick(null)}
          onPicked={async (name) => {
            const ln = custPick.lineName; setCustPick(null);
            setMsg({ to: MSG_DETAIL, kind: "ok", text: name ? `${ln} のお客様を ${name} にしました` : `${ln} のお客様を外しました` });
            await loadCheck(check.id); await loadCustNames(check.id);
          }} />
      )}
      {/* ── E8-1 ⑤/#8: キャストドリンクの対象指定モーダル（タップ時＝product／行の後付け＝line）── */}
      {drinkPick && (
        <Modal onClose={() => { if (!claimBusy) setDrinkPick(null); }} scroll>
          <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>
            {drinkPick.mode === "product" ? `${drinkPick.product.name} を付けるキャスト` : "この明細を付けるキャスト"}
          </h3>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
            キャストドリンクの帰属先を選びます（バック額は行の凍結値からサーバが計算）。
          </p>
          {/* ★B3 裁定209〜212（#64・R34 帰属モーダル）: 出勤中／接客中／打刻・ランク名＋［出勤中］［担当中］チップ（絞込のみ・名前順固定） */}
          {/* ★裁定384（GV-B W-14）: 既定タブ＝担当中→出勤中→すべて・担当中が 1 人だけなら選択済みにして「追加」1 タップ */}
          <CastPicker
            casts={casts} photoUrls={photoUrls} seatedIds={seatedIds} todayIds={todayIds}
            attendIds={attendIds} servingIds={servingIds} rankNames={rankNames} chips grouped shiftIds={shiftIds} lateIds={lateIds} outIds={outIds} lateEta={lateEta}
            defaultChip={pickerDefaultChipOf({ seated: seatedIds.size, working: attendIds.size + todayIds.size })}
            selectedIds={seatedIds.size === 1 ? seatedIds : undefined}
            seatedBadges={nomKindBadgesOf(nomKinds, seatedIds)} /* ★便 X13-G W-4: 担当中タブ＝この伝票での区分 */
            onPick={(id) => {
              const dp = drinkPick;
              setDrinkPick(null);
              if (dp.mode === "product") void addExemptWithCast(dp.product, id);
              else void claimAssign(dp.lineId, id);
            }}
          />
          {seatedIds.size === 1 && (/* ★裁定384: 担当中 1 人＝選択済み・「追加」1 タップ */
            <button type="button" style={{ ...t.btnPrimary56, marginTop: 10 }} disabled={claimBusy} data-pick-single="1"
              onClick={() => { const id = [...seatedIds][0]; const dp = drinkPick; setDrinkPick(null); if (dp.mode === "product") void addExemptWithCast(dp.product, id); else void claimAssign(dp.lineId, id); }}>
              {castName([...seatedIds][0])} に追加
            </button>
          )}
          <div className="nox-actions" style={{ display: "flex", gap: 8, marginTop: 12 }}>
            {drinkPick.mode === "product" && (
              <button style={btnLight} disabled={claimBusy}
                onClick={() => { const p = drinkPick.product; setDrinkPick(null); tb.tap(p.id); }}>
                指定しないで追加
              </button>
            )}
            <button style={btnLight} disabled={claimBusy} onClick={() => setDrinkPick(null)}>閉じる</button>
          </div>
        </Modal>
      )}
      {/* ── ★DP1 P2 b#22: 商品クリアの確認モーダル（消える範囲を明示してから実行）── */}
      {clearModal && check && (() => {
        const targets = lines.filter((l) => CLEARABLE_KINDS.has(l.kind));
        const sum = targets.reduce((a2, l) => a2 + l.line_total, 0);
        return (
          <Modal onClose={() => { if (!clearBusy) setClearModal(false); }}>
            <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>商品をクリアします</h3>
            <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
                <span>対象</span><span className="num">{targets.length}行</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontWeight: 800 }}>減る金額</span>
                <span style={{ ...t.num, fontSize: 20, fontWeight: 900, color: "var(--bad)" }}>−{yen(sum)}</span>
              </div>
            </div>
            <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
              消えるのは<b style={{ color: "var(--v2-text)" }}>商品の行だけ</b>です。
              セット料金・延長・承認済みの割引は残ります。1行ずつ削除するため、途中で失敗した場合は
              そこで止まります（消えた分だけが反映されます）。
            </p>
            <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
              <button style={btnLight} disabled={clearBusy} onClick={() => setClearModal(false)}>やめる</button>
              <button style={{ ...btnLight, color: "var(--danger)", border: "1px solid var(--danger-bd)" }}
                disabled={clearBusy} onClick={() => void clearItems()}>
                {clearBusy ? "削除中…" : `${targets.length}行を削除`}
              </button>
            </div>
          </Modal>
        );
      })()}
      {/* ── ★C層③: 合算モーダル（from＝この伝票 → into＝同店の open 伝票・理由必須・check_merge）── */}
      {mergeModal && check && (() => {
        const cands = Object.entries(openMap)
          .filter(([sid, cid]) => cid !== check.id && seats.find((x) => x.id === sid)?.store_id === check.store_id)
          .map(([sid, cid]) => ({ cid, name: seats.find((x) => x.id === sid)?.name ?? "—", total: openTotal[cid] ?? 0 }));
        return (
          <Modal onClose={() => { if (!mergeBusy) setMergeModal(false); }}>
            <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>伝票を合算します</h3>
            <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
                <span>この伝票（移す側）</span><span>{seats.find((x) => x.id === check.seat_id)?.name ?? "—"}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
                <span style={{ fontWeight: 800 }}>合計</span>
                <span style={{ ...t.num, fontSize: 20, fontWeight: 900 }}>{yen(check.total)}</span>
              </div>
            </div>
            <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
              この伝票の明細・指名・席を、選んだ伝票へ移します。この伝票は「合算済み」になり一覧から消えます（元に戻せません）。
              入金・売掛のある伝票、同じキャストの指名が両方にある伝票、会計 A 以外の明細がある伝票は合算できません。
              この伝票に紹介が付いているときは、先に紹介を外してください。{/* ★169（12/8）: check_merge の 'referral on from' */}
            </p>
            <label style={{ ...t.fieldLabel, display: "block", marginBottom: 10 }}>
              合算先（同じ店の open 伝票）
              <select value={mergeInto} onChange={(e) => setMergeInto(e.target.value)} style={{ ...t.input, display: "block", marginTop: 5 }}>
                <option value="">選択してください</option>
                {cands.map((c) => <option key={c.cid} value={c.cid}>{c.name}・{yen(c.total)}</option>)}
              </select>
            </label>
            {cands.length === 0 && (
              <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 10px" }}>同じ店に他の open 伝票がありません。</p>
            )}
            <label style={{ ...t.fieldLabel, display: "block", marginBottom: 12 }}>
              理由（必須・200 字まで）
              <input value={mergeReason} onChange={(e) => setMergeReason(e.target.value)} maxLength={200}
                placeholder="例: 2 卓を 1 伝票にまとめる" style={{ ...t.input, display: "block", marginTop: 5 }} />
            </label>
            {mergeErr && <div data-merge-err="1"><Message kind="error" style={{ margin: "0 0 10px" }}>{mergeErr}</Message></div>}{/* ★169（12/8）: 合算の失敗は窓の中（共通の Message の error） */}
            <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
              <button style={btnLight} disabled={mergeBusy} onClick={() => setMergeModal(false)}>やめる</button>
              <button style={{ ...btnLight, opacity: mergeInto && mergeReason.trim() ? 1 : 0.4 }}
                disabled={mergeBusy || !mergeInto || !mergeReason.trim()} onClick={() => void mergeCheck()}>
                {mergeBusy ? "合算中…" : "合算する"}
              </button>
            </div>
          </Modal>
        );
      })()}
      {/* ── ★DP1 P2 b#16: 伝票取消モーダル（モック billhead の「伝票取消」danger→確認）── */}
      {voidModal && check && (
        <Modal onClose={() => setVoidModal(false)}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 6px", color: "var(--danger)" }}>伝票を取消します</h3>
          <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
              <span>卓</span><span>{seats.find((x) => x.id === check.seat_id)?.name ?? "—"}</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontWeight: 800 }}>合計</span>
              <span style={{ ...t.num, fontSize: 20, fontWeight: 900 }}>{yen(check.total)}</span>
            </div>
          </div>
          <p style={{ ...t.alert, marginBottom: 12 }}>
            取消は元に戻せません。入金済みの場合は端末側の返金も併せて行ってください
            （取消した伝票は日次集計から外れます）。
          </p>
          {(() => { /* ★便 E（相談役 12/21 夜の 13 の 1・夜の 14＝決め ア）: 理由の札（どちらの窓にも）・入金の無い伝票は任意・入金済みは札を 1 つ選ぶまで押せない。0359 の前（旗 off）は今のまま必須 */
            const on = mig0359On(); const paid = payments.length > 0; const can = voidCanSubmitOf(voidChip, voidReason, paid, on);
            return (<>
          <div style={{ ...t.fieldLabel, display: "block", marginBottom: 6 }} data-void-label={paid ? "paid" : "free"}>{voidReasonLabelOf(paid, on)}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }} data-void-chips="1" role="group" aria-label="取消の理由">
            {VOID_REASON_CHIPS.map((c) => (
              <button key={c} type="button" aria-pressed={voidChip === c} data-void-chip={c}
                style={voidChip === c ? { ...t.btnGold, minHeight: 44, fontSize: 16, padding: "0 14px" } : { ...btnLight, minHeight: 44, fontSize: 16, padding: "0 14px" }}
                onClick={() => setVoidChip(voidChip === c ? null : c)}>{c}</button>
            ))}
          </div>
          <label style={{ ...t.fieldLabel, display: "block", marginBottom: 12 }}>
            {voidChip ? "書き足す（任意）" : "理由を書く（任意）"}
            <input value={voidReason} onChange={(e) => setVoidReason(e.target.value)}
              placeholder={voidChip ? "例: 席を間違えた" : "例: 誤って開卓した"} maxLength={200}
              style={{ ...t.input, display: "block", marginTop: 5 }} data-void-extra="1" />
          </label>
          {on && paid && !voidChip && <p style={{ margin: "0 0 12px", fontSize: 14.5, fontWeight: 700, color: "var(--bad)" }} data-void-paid-note="1">{VOID_PAID_NOTE}</p>}
          <div className="nox-actions" style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button style={btnLight} onClick={() => setVoidModal(false)}>やめる</button>
            <button
              style={{ ...btnLight, color: "var(--danger)", border: "1px solid var(--danger-bd)", opacity: can ? 1 : 0.4 }}
              disabled={!can} data-void-go="1"
              onClick={() => void voidCheck()}>
              取消する
            </button>
          </div>
            </>);
          })()}
        </Modal>
      )}
      {check && extAct && (() => { /* ★束 E-3（U1）: 延長の回の取消・訂正の窓 */
        const opts = (check.ext_menu_snap ?? []).filter((m) => m.duration_min === extAct.ext.ext_min && m.rule_id !== extAct.ext.rule_id);
        async function go() {
          if (!check || !extAct || extAct.busy) return;
          if (extAct.kind === "correct" && !extAct.ruleId) { setExtAct({ ...extAct, msg: "訂正するパターンを選んでください" }); return; }
          setExtAct({ ...extAct, busy: true, msg: null });
          const reason = extAct.reason.trim() === "" ? null : extAct.reason.trim();
          const { error } = extAct.kind === "cancel"
            ? await supabase.rpc("check_ext_cancel", { p_ext_id: extAct.ext.id, p_reason: reason })
            : await supabase.rpc("check_ext_correct", { p_ext_id: extAct.ext.id, p_rule_id: extAct.ruleId, p_reason: reason });
          if (error) { setExtAct({ ...extAct, busy: false, msg: extErrJa(error.message) }); return; }
          setExtAct(null); autoTimeKeyRef.current = null; await loadCheck(check.id);
          setMsg({ to: MSG_DETAIL, kind: "ok", text: `延長 #${extAct.ext.seq} を${extAct.kind === "cancel" ? "取り消しました" : "訂正しました"}` });
        }
        return (
          <Modal onClose={() => { if (!extAct.busy) setExtAct(null); }} maxWidth={440}>
            <div data-ext-act-modal={extAct.kind}>
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>延長 #{extAct.ext.seq} を{extAct.kind === "cancel" ? "取り消す" : "訂正する"}{extAct.kind === "correct" && <HelpQ spot="ext.correct" />}</h3>{/* ★字の便 2（延長の窓）: 訂正の説明は［？］NX-0446 へ */}
              {extAct.kind === "cancel" && <p style={{ fontSize: 14.5, color: "var(--sub)" }}>この回の延長料金と、この回の延長指名料・VIP 料金（延長）をまとめて消します。次の回の始まりは動きません。</p>}
              {extAct.kind === "correct" && (
                <select value={extAct.ruleId} onChange={(e) => setExtAct({ ...extAct, ruleId: e.target.value, msg: null })} data-ext-correct-rule="1" style={{ width: "100%", marginBottom: 8 }}>
                  <option value="">パターンを選ぶ</option>
                  {opts.map((m) => <option key={m.rule_id} value={m.rule_id}>{m.label}</option>)}
                </select>
              )}
              <input type="text" value={extAct.reason} maxLength={200} placeholder="理由" onChange={(e) => setExtAct({ ...extAct, reason: e.target.value })} style={{ width: "100%" }} data-ext-reason="1" />
              {extAct.msg && <div data-ext-act-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{extAct.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
                <button type="button" data-ext-act-go="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={extAct.busy} onClick={() => void go()}>{extAct.kind === "cancel" ? "取り消す" : "訂正する"}</button>
                <button type="button" style={{ ...t.btnSecondary48 }} disabled={extAct.busy} onClick={() => setExtAct(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && mig0283On() && startFix && (() => { /* ★束 E-2（0283・S1）: 着席の時刻を直す窓 */
        const nowMs0 = Date.now(); const startMs = new Date(check.started_at).getTime();
        const r = startedAtFixOf(startFix.time, startMs, nowMs0);
        const b0 = timeMode === "auto" ? extBlocksOf(startMs, nowMs0, check.set_min, check.ext_min) : null;
        const b1 = timeMode === "auto" && r.ms != null ? extBlocksOf(r.ms, nowMs0, check.set_min, check.ext_min) : null;
        async function save() {
          if (!check || !startFix || r.ms == null || startFix.busy) return;
          setStartFix({ ...startFix, busy: true, msg: null });
          const { error } = await supabase.rpc("check_set_started_at", { p_check_id: check.id, p_started_at: new Date(r.ms).toISOString(), p_idem_key: crypto.randomUUID() });
          if (error) { setStartFix({ ...startFix, busy: false, msg: e2ErrJa(error.message) ?? rpcErrJaCommon(error.message) }); return; }
          setStartFix(null); autoTimeKeyRef.current = null; await loadCheck(check.id); await loadOpenMap();
          setMsg({ to: MSG_DETAIL, kind: "ok", text: `着席の時刻を ${startFix.time} に直しました` });
        }
        return (
          <Modal onClose={() => { if (!startFix.busy) setStartFix(null); }} maxWidth={440}>
            <div data-started-fix-modal="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>{STARTED_AT_FIX_TITLE}<HelpQ spot="ext.started_fix" /></h3>{/* ★字の便 2: 説明は［？］NX-0447 へ */}
              <TimeInput value={startFix.time} onChange={(v) => setStartFix({ ...startFix, time: v, msg: null })} maxHour={23} nextDayMark={false} disabled={startFix.busy} ariaLabel="着席の時刻" />
              {r.err && <div data-started-fix-bad="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{r.err}</Message></div>}
              {b0 != null && b1 != null && <p data-started-fix-blocks={`${b0}-${b1}`} style={{ fontSize: 14 }}>延長 {b0}回 → {b1}回</p>}
              {startFix.msg && <div data-started-fix-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{startFix.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
                <button type="button" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={startFix.busy || r.ms == null} onClick={() => void save()} data-started-fix-save="1">保存</button>
                <button type="button" style={{ ...t.btnSecondary48 }} disabled={startFix.busy} onClick={() => setStartFix(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && mig0283On() && joinAsk != null && (() => { /* ★束 E-2（0283・12/8 の人数の決め）: 「＋」の窓「セットを足しますか」 */
        async function run(add: boolean) {
          if (!check || joinAsk == null) return;
          setPeopleBusy(true);
          const { error } = add
            ? await supabase.rpc("check_people_join", { p_check_id: check.id, p_n: joinAsk, p_idem_key: crypto.randomUUID() })
            : await supabase.rpc("check_set_people", { p_check_id: check.id, p_people: (check.people ?? 0) + joinAsk });
          setPeopleBusy(false); setJoinAsk(null);
          if (error) { setPeopleMsg(e2ErrJa(error.message) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message))); return; }
          autoTimeKeyRef.current = null; await loadCheck(check.id); await loadOpenMap();
        }
        return (
          <Modal onClose={() => { if (!peopleBusy) setJoinAsk(null); }} maxWidth={420}>
            <div data-join-ask="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>{JOIN_ASK_TITLE}</h3>
              <p style={{ fontSize: 14 }}>{joinAsk}名 増えます。セット（{check.set_min}分 {yen(check.set_fee)}／人）を足しますか。</p>
              <div style={{ display: "flex", justifyContent: "center", gap: 8, flexWrap: "wrap" }}>
                <button type="button" data-join-add="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 16px" }} disabled={peopleBusy} onClick={() => void run(true)}>{JOIN_ASK_ADD}（{yen(check.set_fee * joinAsk)}）</button>
                <button type="button" data-join-only="1" style={{ ...t.btnSecondary48 }} disabled={peopleBusy} onClick={() => void run(false)}>{JOIN_ASK_ONLY}</button>
                <button type="button" style={{ ...btnLight }} disabled={peopleBusy} onClick={() => setJoinAsk(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && splitWin && (() => { /* ★便 B の画面の便（相談役 12/21 夕・0357）: 人数の行を会計で分ける窓＝会計ごとに［−］［＋］・合わせて N 名・残り 0 の時だけ［決める］・合計が変わる時は前と後の額を赤で先に出す */
        const groups = Array.from(new Set([...groupChoices, ...Object.keys(splitWin.counts)])).sort();
        const rest = splitRestOf(splitWin.want, splitWin.counts);
        async function decide() {
          if (!check || !splitWin || splitWin.busy || rest !== 0) return;
          if (dayBlocked()) return;
          if (!(await tb.flush())) return;
          const accept = !!splitWin.change;
          setSplitWin({ ...splitWin, busy: true, msg: null });
          const { error } = await supabase.rpc("check_line_split", { p_line_id: splitWin.id, p_parts: splitPartsOf(splitWin.counts), p_accept_change: accept });
          if (error) {
            const ch = splitTotalChangeOf(error.message);
            if (ch && !accept) { setSplitWin({ ...splitWin, busy: false, msg: null, change: ch }); return; } // 合計が変わる＝前と後を赤で出してから［決める］
            setSplitWin({ ...splitWin, busy: false, change: null, msg: splitErrJaOf(error.message) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)) });
            return;
          }
          setSplitWin(null); autoTimeKeyRef.current = null; await loadCheck(check.id);
        }
        const set = (counts: Record<string, number>) => setSplitWin({ ...splitWin, counts, change: null, msg: null }); // 数を変えたら前の額の確かめは消す（もう一度［決める］で読み直す）
        return (
          <Modal onClose={() => { if (!splitWin.busy) setSplitWin(null); }} maxWidth={440}>
            <div data-split-modal="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>{SPLIT_TITLE}</h3>
              <p style={{ fontSize: 14, margin: "0 0 4px" }}>{splitWin.name}</p>
              <p style={{ fontSize: 16, fontWeight: 800, margin: "0 0 10px" }} data-split-want={splitWin.want}>合わせて {splitWin.want} 名</p>
              <div style={{ display: "grid", gap: 8 }} data-split-rows="1">
                {groups.map((g) => { const n = splitWin.counts[g] ?? 0; return (
                  <div key={g} style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }} data-split-row={g}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 16, fontWeight: 700 }}><span className="nox-grpdot" aria-hidden="true" style={{ background: t.payGroupColorOf(g) }} />会計{g}{g === splitWin.src ? <span style={{ fontSize: 14, color: "var(--sub)", fontWeight: 400 }}>（元）</span> : null}</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <button type="button" style={{ ...btnLight, minWidth: 44, minHeight: 44, fontWeight: 800, justifyContent: "center" }} disabled={splitWin.busy || n <= (g === splitWin.src ? 1 : 0)} onClick={() => set(splitStepOf(splitWin.counts, g, -1, splitWin.src))} aria-label={`会計${g}を 1 名減らす`} data-split-minus={g}>−</button>
                      <span className="num" style={{ fontSize: 18, fontWeight: 800, minWidth: 40, textAlign: "center" }} data-split-n={g}>{n}名</span>
                      <button type="button" style={{ ...btnLight, minWidth: 44, minHeight: 44, fontWeight: 800, justifyContent: "center" }} disabled={splitWin.busy || rest <= 0} onClick={() => set(splitStepOf(splitWin.counts, g, 1, splitWin.src))} aria-label={`会計${g}を 1 名増やす`} data-split-plus={g}>＋</button>
                    </span>
                  </div>
                ); })}
              </div>
              <button type="button" style={{ ...btnLight, width: "100%", minHeight: 44, fontSize: 16, marginTop: 8, justifyContent: "center" }} disabled={splitWin.busy || groups.length >= GROUP_MAX} data-split-addgroup="1"
                onClick={() => addSplitGroup((g) => setSplitWin((w) => (w ? { ...w, counts: { ...w.counts, [g]: w.counts[g] ?? 0 }, change: null } : w)))}>{GROUP_ADD_LABEL}</button>
              {groups.length >= GROUP_MAX && <p className="nox-grp-max" data-grp-max="split">{GROUP_MAX_NOTE}</p>}
              <p style={{ fontSize: 16, fontWeight: 800, margin: "10px 0 0", color: rest === 0 ? "var(--ok)" : "var(--bad)" }} data-split-rest={rest}>{rest === 0 ? "残り 0 名（決められます）" : rest > 0 ? `残り ${rest} 名（どこかの会計に入れてください）` : `${-rest} 名多すぎます`}</p>
              <button type="button" style={{ ...btnLight, width: "100%", minHeight: 44, fontSize: 16, marginTop: 8, justifyContent: "center" }} disabled={splitWin.busy} data-split-even="1"
                onClick={() => set(splitEvenOf(splitWin.want, groups, splitWin.src))}>{SPLIT_EVEN_LABEL}</button>
              {splitWin.change && (
                <div data-split-change="1" style={{ border: "1.5px solid var(--bad)", borderRadius: 10, padding: "10px 12px", marginTop: 10, color: "var(--bad)" }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{SPLIT_TOTAL_NOTE}</p>
                  <p style={{ margin: "6px 0 0", fontSize: 16 }} className="num">前 <b data-split-before={splitWin.change.before}>{yen(splitWin.change.before)}</b> → 後 <b data-split-after={splitWin.change.after}>{yen(splitWin.change.after)}</b></p>
                </div>
              )}
              {splitWin.msg && <div data-split-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{splitWin.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
                <button type="button" data-split-decide="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={splitWin.busy || rest !== 0} onClick={() => void decide()}>{SPLIT_DECIDE_LABEL}</button>
                <button type="button" style={{ ...t.btnSecondary48 }} disabled={splitWin.busy} onClick={() => setSplitWin(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && mig0283On() && qtyFix && (() => { /* ★束 E-2（0283）: セットの行と延長の行の「人数を直す」 */
        async function save(q: number) {
          if (!check || !qtyFix || qtyFix.busy) return;
          setQtyFix({ ...qtyFix, busy: true, msg: null });
          const { error } = await supabase.rpc("check_line_set_qty", { p_line_id: qtyFix.id, p_qty: q });
          if (error) { setQtyFix({ ...qtyFix, busy: false, msg: e2ErrJa(error.message) ?? (error.message.includes("group paid") ? LEAVE_REMOVE_PAID_JA : error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)) }); return; }
          setQtyFix(null); await loadCheck(check.id);
        }
        return (
          <Modal onClose={() => { if (!qtyFix.busy) setQtyFix(null); }} maxWidth={400}>
            <div data-line-qty-modal="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>{LINE_QTY_LABEL}</h3>
              <p style={{ fontSize: 14 }}>{qtyFix.name}（この行だけ直します）</p>
              <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10 }}>
                <button type="button" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800 }} disabled={qtyFix.busy || qtyFix.qty <= 1} onClick={() => setQtyFix({ ...qtyFix, qty: qtyFix.qty - 1 })} aria-label="減らす">−</button>
                <span className="num" data-line-qty-n={qtyFix.qty} style={{ fontSize: 20, fontWeight: 800 }}>{qtyFix.qty}名</span>
                <button type="button" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800 }} disabled={qtyFix.busy || qtyFix.qty >= 50} onClick={() => setQtyFix({ ...qtyFix, qty: qtyFix.qty + 1 })} aria-label="増やす">＋</button>
              </div>
              {qtyFix.msg && <div data-line-qty-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{qtyFix.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
                <button type="button" data-line-qty-save="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={qtyFix.busy} onClick={() => void save(qtyFix.qty)}>保存</button>
                <button type="button" style={{ ...t.btnSecondary48 }} disabled={qtyFix.busy} onClick={() => setQtyFix(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && mig0285On() && endEdit && (() => { /* ★束 E-2（0284・0285・S3）: 卓の全員の「◯時で終わり」 */
        const nowMs0 = Date.now(); const startMs = new Date(check.started_at).getTime();
        const lt = leaveTimeOf(endEdit.time, startMs, nowMs0, { allowFuture: true, clampFutureStart: false });
        const ok0 = lt.ms != null && lt.ms > nowMs0;
        const b = ok0 && timeMode === "auto" ? extBlocksOf(startMs, lt.ms!, check.set_min, check.ext_min) : null;
        async function save(clear: boolean) {
          if (!check || !endEdit || endEdit.busy || (!clear && !ok0)) return;
          setEndEdit({ ...endEdit, busy: true, msg: null });
          const { error } = await supabase.rpc("check_set_end_at", { p_check_id: check.id, p_end_at: clear ? null : new Date(lt.ms!).toISOString(), p_idem_key: crypto.randomUUID() });
          if (error) { setEndEdit({ ...endEdit, busy: false, msg: e2ErrJa(error.message) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)) }); return; }
          setEndEdit(null); autoTimeKeyRef.current = null; await loadCheck(check.id);
        }
        return (
          <Modal onClose={() => { if (!endEdit.busy) setEndEdit(null); }} maxWidth={420}>
            <div data-end-modal="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>何時までの分を先払いしますか<HelpQ spot="ext.prepay_end" /></h3>{/* ★字の便 2: 括弧と手動の店の注は［？］NX-0448 へ */}{/* ★12/9（Agoora「先払いでいい」）: ボタンの名前を「先払い」に・窓の題も同じ向き */}
              <TimeInput value={endEdit.time} onChange={(v) => setEndEdit({ ...endEdit, time: v, msg: null })} maxHour={23} nextDayMark={false} disabled={endEdit.busy} ariaLabel="終わりの時刻" />
              {!ok0 && <p data-end-bad="1" style={{ fontSize: 14, color: "var(--bad)" }}>今より先の時刻にしてください</p>}
              {b != null && <p data-end-blocks={b} style={{ fontSize: 14 }}>延長 {b}回分をいただきます</p>}
              {endEdit.msg && <div data-end-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{endEdit.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                <button type="button" data-end-save="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={endEdit.busy || !ok0} onClick={() => void save(false)}>保存</button>
                {check.end_at && <button type="button" data-end-clear="1" style={{ ...t.btnSecondary48 }} disabled={endEdit.busy} onClick={() => void save(true)}>取り消す</button>}
                <button type="button" style={{ ...btnLight }} disabled={endEdit.busy} onClick={() => setEndEdit(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {check && mig0285On() && stay && (() => { /* ★束 E-2（0285・S4）: 時刻を過ぎた後の「まだいらっしゃる」＝追加の分 */
        const nowMs0 = Date.now(); const startMs = new Date(check.started_at).getTime();
        const lt = leaveTimeOf(stay.until, startMs, nowMs0, { allowFuture: true, clampFutureStart: false });
        const viaEnd = stay.leaveId == null && !aGate; // ★P 案 甲（相談役の答え 3）: 卓の全員で会計 A に入金が無い＝先払いではない＝check_set_end_at に回す（check_overstay_add は 'use end_at' で断る道）
        async function saveEnd() {
          if (!check || !stay || stay.busy || lt.ms == null) return;
          setStay({ ...stay, busy: true, msg: null });
          const { error } = await supabase.rpc("check_set_end_at", { p_check_id: check.id, p_end_at: stayEndAtOf(lt.ms, Date.now()), p_idem_key: crypto.randomUUID() });
          if (error) { setStay({ ...stay, busy: false, msg: e2ErrJa(error.message) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)) }); return; }
          setStay(null); autoTimeKeyRef.current = null; await loadCheck(check.id);
        }
        async function add() {
          if (!check || !stay || stay.busy || lt.ms == null) return;
          if (viaEnd) { await saveEnd(); return; }
          setStay({ ...stay, busy: true, msg: null });
          const dueA0 = groupInfo.find((x) => x.g === "A")?.due ?? 0; // ★案 Y（12/9）: 居続けの前の会計 A の請求
          const { data, error } = await supabase.rpc("check_overstay_add", { p_check_id: check.id, p_leave_id: stay.leaveId, p_until: new Date(lt.ms).toISOString(), p_n: stay.n, p_idem_key: crypto.randomUUID() });
          if (error) { setStay({ ...stay, busy: false, msg: e2ErrJa(error.message) ?? (error.message.includes("off duty") ? offDutyJa() : rpcErrJaCommon(error.message)) }); return; }
          const r = data as { group?: string; rest?: number; mode?: string; due?: number } | null;
          setStay(null); autoTimeKeyRef.current = null; await loadCheck(check.id);
          const lvY = migLeaveYOn() && r?.mode === "record" && stay.leaveId ? leaves.find((x) => x.id === stay.leaveId) : undefined;
          if (lvY) { // ★案 Y（12/9）: 「記録だけ」の方の居続け＝足した分（帰る時刻を動かして増えた会計 A の請求）は、その方の分＝目安にして先払いの窓（会計 A・p_leave_id）
            const add = Math.min(Math.max(0, (r?.due ?? 0) - dueA0), Math.max(0, r?.rest ?? 0));
            if (add > 0) { setPayGroup("A"); setPayMethod("cash"); setPayAmount(add); setPayCardGross(null); setPaySplitN(null); setPayTendered(""); setPayDetail(""); payIdemRef.current = null; setPrepay({ leaveId: lvY.id, n: lvY.n, leftAt: new Date(lt.ms!).toISOString(), est: add, future: lt.ms! > Date.now() + 60_000 }); setPayModal(true); }
          } else if (r?.group && (r.rest ?? 0) > 0) { setPrepay(null); setPayGroup(r.group); setPayAmount(r.rest!); setPayCardGross(null); setPaySplitN(null); setPayTendered(""); setPayDetail(""); payIdemRef.current = null; setPayModal(true); }
        }
        return (
          <Modal onClose={() => { if (!stay.busy) setStay(null); }} maxWidth={440}>
            <div data-stay-modal="1">
              <h3 style={{ ...t.cardTitle, marginTop: 0 }}>{OVERSTAY_STAYED}（{stay.hm} の後）</h3>
              {viaEnd
                ? <p data-stay-unpaid="1" style={{ fontSize: 14, color: "var(--ink)", fontWeight: 800 }}>{STAY_UNPAID_STATE}<HelpQ spot="ext.stay" /></p>/* ★P 版 2（相談役の答え 3）: 手動の店は推奨の 1 本 */
                : <p style={{ fontSize: 14.5, color: "var(--sub)" }}>何時までの分をいただきますか。<HelpQ spot="ext.stay" /></p>}{/* ★字の便 2: 説明は［？］NX-0449 へ */}
              <TimeInput value={stay.until} onChange={(v) => setStay({ ...stay, until: v, msg: null })} maxHour={23} nextDayMark={false} disabled={stay.busy} ariaLabel="何時まで" />
              {viaEnd && lt.ms != null && stayEndAtOf(lt.ms, nowMs0) == null && <p data-stay-drop="1" style={{ fontSize: 14.5, color: "var(--warn, #e0b341)", fontWeight: 700, margin: "8px 0 0" }}>{timeMode === "auto" ? STAY_UNPAID_DROP : STAY_UNPAID_DROP_MANUAL}</p>}
              {viaEnd && lt.ms == null && <p data-stay-need-time="1" style={{ fontSize: 14.5, color: "var(--sub)", margin: "8px 0 0" }}>{STAY_UNPAID_NEED_TIME}</p>}{/* ★P 版 3: 時刻が空（か読めない）の間は「時刻を保存」は押せない（disabled は lt.ms == null のまま） */}{/* ★P 版 2（相談役の答え 2・3）: 何時までが今の時刻か前＝先払いの時刻を外す道は残し、保存の前に 1 行を出す（手動の店の 1 行は窓の字の 1 本にまとめた） */}
              {!viaEnd && <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 10, marginTop: 8 }}>
                <button type="button" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800 }} disabled={stay.busy || stay.n <= 1} onClick={() => setStay({ ...stay, n: stay.n - 1 })} aria-label="人数を減らす">−</button>
                <span className="num" data-stay-n={stay.n} style={{ fontSize: 18, fontWeight: 800 }}>{stay.n}名</span>
                <button type="button" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800 }} disabled={stay.busy || stay.n >= stay.max} onClick={() => setStay({ ...stay, n: stay.n + 1 })} aria-label="人数を増やす">＋</button>
              </div>}
              {stay.msg && <div data-stay-msg="1"><Message kind="error" style={{ margin: "8px 0 0" }}>{stay.msg}</Message></div>}
              <div style={{ display: "flex", justifyContent: "center", gap: 8, marginTop: 12 }}>
                {viaEnd
                  ? <button type="button" data-stay-end-save="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={stay.busy || lt.ms == null} onClick={() => void saveEnd()}>{STAY_UNPAID_SAVE}</button>
                  : <button type="button" data-stay-add="1" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px" }} disabled={stay.busy || lt.ms == null} onClick={() => void add()}>追加の額を出して入金へ</button>}
                <button type="button" style={{ ...t.btnSecondary48 }} disabled={stay.busy} onClick={() => setStay(null)}>やめる</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {leaveOpen && check && mig0281On() && (() => { /* ★束 E（裁定583・0281）: 「途中で帰る」の窓（中央・字は 1 行・ボタン 2 つ） */
        const ppl = check.people ?? 1; const nowMs0 = Date.now();
        const startMs = new Date(check.started_at).getTime();
        const lt = mig0284On() ? leaveTimeOf(leaveTime, startMs, nowMs0, { allowFuture: mig0285On(), clampFutureStart: true, sameMinute: mig0287On() /* ★0287（束 E-2 版 2 の a） */ }) : null; // ★束 E-2（0284・0285）: 先の時刻（先払い）・入店が先の卓は入店の時刻で記録（17:45 の件の案 A）
        const leftMs = lt ? lt.ms : leftAtOf(leaveTime, nowMs0);
        const timeOk = lt ? lt.ms != null : (leftMs != null && leftMs >= startMs && leftMs <= nowMs0 + 60_000);
        const ds0 = dueSettingsOf(check, estStore, rules0175On(), paidFrozen); // ★案 Y（12/9）: 今の目安と案 Y の目安で同じ設定（呼ぶのは 1 回＝ls(4-1) の数は今のまま）
        const est0 = timeOk ? leaveEstimateOf(lines as unknown as LeaveLine[], check as unknown as LeaveCheck, ds0, leaveN, leftMs!) : null;
        const fut = timeOk && mig0285On() ? leaveFutureExtOf({ startMs, leftMs: leftMs!, nowMs: nowMs0, setMin: check.set_min, extMin: check.ext_min, extFee: check.ext_fee, n: leaveN, auto: timeMode === "auto", haveAutoBlocks: Math.max(0, ...lines.filter((l) => l.time_auto && l.fee_kind === "extension").map((l) => l.block_no ?? 0)), haveManualLines: lines.filter((l) => (l.pay_group || "A") === "A" && l.fee_kind === "extension").length, personUnit: ((check as { ext_unit?: string | null }).ext_unit ?? check.time_per) === "person", extend: (check.time_end ?? "extend") === "extend" }) : null;
        const est = est0 && fut && fut.blocks > 0 ? { ...est0, due: est0.due + Math.round(fut.subtotal * (1 + (check.service_rate ?? 0) / 100)) } : est0; // 目安（権威はサーバの due_g）
        const g = leaveGroupOf(groupChoices);
        const yOn = migLeaveYOn(); // ★案 Y（12/9）
        const giA = groupInfo.find((x) => x.g === "A");
        const futY = yOn && timeOk && mig0285On() ? leaveFutureExtOf({ startMs, leftMs: leftMs!, nowMs: nowMs0, setMin: check.set_min, extMin: check.ext_min, extFee: check.ext_fee, n: ppl, auto: timeMode === "auto", haveAutoBlocks: Math.max(0, ...lines.filter((l) => l.time_auto && l.fee_kind === "extension").map((l) => l.block_no ?? 0)), haveManualLines: lines.filter((l) => (l.pay_group || "A") === "A" && l.fee_kind === "extension").length, personUnit: ((check as { ext_unit?: string | null }).ext_unit ?? check.time_per) === "person", extend: (check.time_end ?? "extend") === "extend" }) : null; // 先の時刻（先払い）＝まだ行の無い先のブロック（今の人数分）
        const estY = yOn && timeOk ? leaveYEstimateOf({ lines: lines as unknown as LeaveYLine[], check: check as unknown as LeaveYCheck, settings: ds0, referralCustomer: referral?.burden === "customer" ? referral.amount : 0, leftAtMs: leftMs!, n: leaveN, people: ppl, paidA: giA?.paid ?? 0, restA: giA?.remaining ?? 0, futureExtSubtotal: futY?.subtotal ?? 0 }) : null; // 目安（権威はサーバの残額の柵）
        const estShown = yOn ? estY?.est ?? null : est?.due ?? null;
        const nowrap = { whiteSpace: "nowrap" as const };
        async function run(mode: "share" | "record") {
          if (!check || leaveBusy || !timeOk) return;
          if (dayBlocked()) return;
          if (!(await tb.flush())) return;
          setLeaveBusy(true); setLeaveMsg(null);
          const key = crypto.randomUUID();
          const leftIso = new Date(leftMs!).toISOString();
          const { data, error } = mode === "share" && !yOn
            ? await supabase.rpc("check_leave_share", { p_check_id: check.id, p_group: g, p_n: leaveN, p_left_at: leftIso, p_idem_key: key })
            : await supabase.rpc("check_leave_record", { p_check_id: check.id, p_n: leaveN, p_left_at: leftIso, p_idem_key: key });
          setLeaveBusy(false);
          if (error) { setLeaveMsg(e2ErrJa(error.message) ?? (yOn ? leaveYErrJa(error.message) : null) ?? leaveErrJa(error.message)); return; }
          setLeaveOpen(false);
          autoTimeKeyRef.current = null;
          await loadCheck(check.id); await loadOpenMap();
          if (mode === "share" && yOn) { // ★案 Y（12/9）: 記録の後に会計 A の先払いの窓（初めから現金・欄は「いただいた額」・額の既定＝目安）
            const rv = data as { leave_id?: string; left_at?: string } | null;
            if (rv?.leave_id) { setPayGroup("A"); setPayMethod("cash"); setPayAmount(estY?.est ?? 0); setPayCardGross(null); setPaySplitN(null); setPayTendered(""); setPayDetail(""); payIdemRef.current = null; setPrepay({ leaveId: rv.leave_id, n: leaveN, leftAt: rv.left_at ?? leftIso, est: estY?.est ?? 0, future: leftMs! > Date.now() + 60_000 }); setPayModal(true); }
          } else if (mode === "share" && g) {
            setPrepay(null);
            const dueG = Number((data as { due_g?: number } | null)?.due_g ?? 0);
            if (dueG > 0) { setPayGroup(g); setPayAmount(dueG); setPayCardGross(null); setPaySplitN(null); setPayTendered(""); setPayDetail(""); payIdemRef.current = null; setPayModal(true); }
            else setMsg({ to: MSG_DETAIL, kind: "ok", text: leaveShareZeroNoteOf(leaveN, leaveTime), parts: true }); // ★h25 の小さい直し（食い違い 410）: ¥0 は窓を開かない（窓では ¥0 を入金できず閉じるしか無かった）
          } else setMsg({ to: MSG_DETAIL, kind: "ok", text: `途中でお帰り ${leaveN}名（${leaveTime}）を記録しました` });
        }
        return (
          <Modal onClose={() => { if (!leaveBusy) setLeaveOpen(false); }} maxWidth={520}>
            <div data-leave-modal="1" style={{ textAlign: "center" }}>
              <h3 style={{ ...t.cardTitle, margin: "0 0 16px", ...nowrap }}>{LEAVE_TITLE}</h3>
              <div style={{ marginBottom: 16 }}>
                <span style={{ ...t.fieldLabel, display: "block", marginBottom: 8 }}>帰る人数</span>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 14 }}>
                  <button type="button" aria-label="帰る人数を減らす" data-leave-minus="1" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800, fontSize: 18 }} disabled={leaveBusy || leaveN <= 1} onClick={() => setLeaveN((x) => Math.max(1, x - 1))}>−</button>
                  <span className="num" data-leave-n={leaveN} style={{ fontSize: 22, fontWeight: 800, minWidth: 56, ...nowrap }}>{leaveN}名</span>
                  <button type="button" aria-label="帰る人数を増やす" data-leave-plus="1" style={{ ...btnLight, padding: "6px 16px", fontWeight: 800, fontSize: 18 }} disabled={leaveBusy || leaveN >= ppl - 1} onClick={() => setLeaveN((x) => Math.min(ppl - 1, x + 1))}>＋</button>
                </div>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "6px 0 0", ...nowrap }}>今 {ppl}名 → 残る方 {ppl - leaveN}名</p>
              </div>
              <label style={{ display: "block", marginBottom: 16 }}>
                <span style={{ ...t.fieldLabel, display: "block", marginBottom: 8 }}>帰る時刻</span>
                <span data-leave-time={leaveTime} style={{ display: "inline-block" }}><TimeInput value={leaveTime} onChange={setLeaveTime} maxHour={23} nextDayMark={false} disabled={leaveBusy} ariaLabel="帰る時刻" /></span>{/* ★束 E: 時刻の欄は共通部品 TimeInput（m5b） */}
                {!timeOk && <span style={{ display: "block", fontSize: 14, color: "var(--bad)", marginTop: 6 }} data-leave-time-bad="1">{mig0285On() ? `入店（${hhmmOf(startMs)}）より後の時刻にしてください` : `入店（${hhmmOf(startMs)}）から今までの時刻にしてください`}</span>}
                {lt?.clamped && <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 6 }} data-leave-time-clamp="1">{leaveClampNoteOf(hhmmOf(startMs))}</span>}{/* ★束 E-2（0284・17:45 の件の案 A） */}
                {timeOk && mig0285On() && leftMs! > nowMs0 + 60_000 && !lt?.clamped && <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 6 }} data-leave-time-future="1">{leaveFutureNoteOf(hhmmOf(leftMs!))}</span>}{/* ★束 E-2（0285・S2） */}
              </label>
              <div className="nox-inset" style={{ padding: "12px 14px", marginBottom: 12 }} data-leave-estimate={estShown ?? ""} data-leave-y={yOn ? "1" : undefined}>
                <div style={{ fontSize: 14, color: "var(--sub)", ...nowrap }}>{yOn && groups.some((x) => x !== "A") ? LEAVE_Y_EST_LABEL_A : "この方の分の目安"}</div>
                <div className="num" style={{ fontSize: 26, fontWeight: 800, ...nowrap }}>{estShown != null ? yen(estShown) : "—"}</div>
                <div style={{ fontSize: 14.5, color: "var(--sub)", lineHeight: 1.6 }}>{yOn ? LEAVE_Y_EXCLUDE_NOTE : LEAVE_EXCLUDE_NOTE}</div>
              </div>
              <p style={{ fontSize: 14.5, color: "var(--sub)", lineHeight: 1.6, margin: "0 0 12px" }}>{yOn ? LEAVE_Y_RECORD_NOTE : LEAVE_RECORD_NOTE}</p>
              {leaveMsg && <div data-leave-msg="1"><Message kind="error" style={{ margin: "0 0 10px" }}>{leaveMsg}</Message></div>}
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10 }}>
                <button type="button" style={{ ...t.btnGold, minHeight: 48, padding: "0 18px", fontWeight: 800, ...nowrap }} data-leave-share="1" disabled={leaveBusy || !timeOk || (!yOn && !g)} title={!yOn && !g ? "会計分けは F までです" : ""} onClick={() => void run("share")}>{LEAVE_SHARE_LABEL}</button>
                <button type="button" style={{ ...t.btnSecondary48, ...nowrap }} data-leave-record="1" disabled={leaveBusy || !timeOk} onClick={() => void run("record")}>{LEAVE_RECORD_LABEL}</button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {/* ── E8-1 ④: 入金モーダル（BANZEN register-table.tsx:360-483 写経・NOX 4値＋detail・
             均等割り2〜6＝ceil(残額÷N) をセットするだけ・お預かりプリセット・お釣り・不足ガード）── */}
      {payModal && check && (() => {
        const g = payGroup || "A";
        const yPre = migLeaveYOn() && prepay && g === "A" ? prepay : null; // ★案 Y（12/9）: 途中で帰る方の先払いの窓
        const gi = groupInfo.find((x) => x.g === g);
        const due = gi?.due ?? 0;
        const payFeeRates = mig0282On() && (check as { pay_fee_rates_snap?: unknown }).pay_fee_rates_snap ? payFeeRatesOf({ pay_fee_rates: (check as { pay_fee_rates_snap?: unknown }).pay_fee_rates_snap }) : payFeeRatesStore; // ★0282（32／145／149 案 A）: 入金のあった伝票は伝票に固めた率
        const paid = gi?.paid ?? 0;
        const balance0 = gi?.remaining ?? 0; // ★0187（便 CASH）: 割引前の残額
        // ★0187（便 CASH・事後承認 ①〜④）: 割引の率がある方法（店設定 pay_discount_rates）＝割引欄を出し、残額は割引後（check_pay の割引額＋check_group_due の鏡＝権威は RPC）。フラグ false＝従来（RPC が自動で割引行を立てる・欄なし・残額は割引前）
        const discKey = payDiscountKeyOf(payMethod); const discRate0 = discKey ? payDiscountRates[discKey] : 0;
        const discOn = mig0187On() && discKey !== null && discRate0 > 0;
        const discMode0: PayFeeMode = discOn ? discMode : "auto";
        const discManualN = /^\d+$/.test(discManual) ? Number(discManual) : null; const discRateN = feeRateInputOf(discRateIn);
        const discPrev = discOn ? payDiscountPreviewOf({ method: payMethod, mode: discMode0, storeRate: discRate0, rateIn: discRateN, manual: discManualN, base: payDiscountBase, due, paid: yPre ? leaveYDiscPaidOf(due, payAmount) : paid /* ★案 Y（12/9）（決め 10 の ①）: 割引の母数＝この入金の額 */, lines: lines.filter((l) => l.pay_group === g), settings: dueSettingsOf(check, estStore, rules0175On(), paidFrozen), referralCustomer: g === "A" && referral?.burden === "customer" ? referral.amount : 0 }) : null;
        const balance = discPrev ? discPrev.newBalance : balance0; // 割引後の残額＝入金額の上限・既定値・お釣り・均等割りの基準
        const capY = yPre ? Math.max(0, (discPrev ? discPrev.newDue : due) - paid) : balance; // ★案 Y（12/9）: 先払いの窓の上限＝（割引の後の）会計 A の残り
        // ★便 GV-C C-1（裁定387）: 入金は 1 欄＝現金は「お預かり」（入金額は残額まで自動・差額はお釣り）／現金以外は「入金額」（既定＝残額・超えた分は入金しない）。
        //   送る p_amount は常に残額まで（check_pay の 'exceeds balance' に当てない＝超過エラーを出さない）・p_tendered は現金のお預かり。手数料（393）は入金額に掛かる。
        const isCash = payMethod === "cash" && !yPre; // ★案 Y（12/9）: 先払いの窓は現金でも「いただいた額」1 欄（お預かり・お釣りの段は出さない＝足し 1 の 1-4 案 a・p_tendered は送らない）
        const yCash = !!yPre && payMethod === "cash"; // ★案 Y（12/9）: 先払いの窓の現金（早見のボタンだけ出す）
        // ★便 X13-G W-25 ①: お客様へ加算が有効の店でカード＝入金額は手数料込み（受取額）。送る p_amount は残額への充当（計算・RPC は不変）
        const feeMode0: PayFeeMode = rules0175On() ? feeMode : "auto"; // ★連続便 3 追補 P-8: フラグ false＝常に店の率
        const feeManualN = /^\d+$/.test(feeManual) ? Number(feeManual) : null;
        const feeRateN = feeRateInputOf(feeRateIn); // ★便 M-6
        const feeRateEff = payFeeKeyOf(payMethod) ? feeRateEffectiveOf(feeRateN, payFeeRates[payFeeKeyOf(payMethod)!]) : 0; // ★M-17 追補 ①: 率を指定の実効値＝空欄／不正は店の率（入力・±はその場で反映）
        const cardRate = payMethod === "card" && feeMode0 === "auto" ? payFeeRates.card : payMethod === "card" && feeMode0 === "rate" ? feeRateEff : 0; // ★便 M-6: 率を指定も入金額の既定（残額＋手数料）に連動
        const grossMode = cardRate > 0 && !yPre; // ★案 Y（12/9）: 先払いの窓は打った額を入金（カード手数料はサーバが上に足す）
        const grossDefault = grossMode ? cardGrossDefaultOf(balance, cardRate) : 0;
        const grossN = grossMode ? Math.max(0, Math.min(payCardGross ?? grossDefault, grossDefault)) : 0;
        const grossSplit = grossMode ? cardGrossSplitOf(grossN, balance, cardRate) : null;
        const entered = isCash ? (payTendered.trim() === "" ? balance : Number(payTendered)) : payAmount;
        const enteredN = Number.isFinite(entered) ? Math.max(0, Math.trunc(entered)) : 0;
        const effAmount = grossSplit ? grossSplit.applied : yPre ? enteredN : Math.min(enteredN, balance); // ★案 Y（12/9）: 先払いは打った額そのもの（残りを超える額は下で押せない）
        const amtValid = Number.isInteger(effAmount) && effAmount > 0 && (!yPre || effAmount <= capY);
        const change = isCash ? Math.max(0, enteredN - balance) : 0;
        const feeNote = feeMode0 === "auto" ? payFeeNoteOf(payMethod, amtValid ? effAmount : 0, payFeeRates) : payFeeNoteWithModeOf(payMethod, amtValid ? effAmount : 0, payFeeRates, feeMode0, feeManualN, balance, feeRateEff); // ★便 P173（裁定393）: 1 行表示（率 0 は null）・★P-8: なし／指定・★M-17 追補 ①: 率は実効値
        const presets = yPre ? leaveYPresetsOf(yPre.est, capY) : Array.from(new Set([balance, Math.ceil(balance / 1000) * 1000, Math.ceil(balance / 5000) * 5000, Math.ceil(balance / 10000) * 10000]))
          .filter((v) => v >= balance && v > 0).sort((a, b) => a - b).slice(0, 4); // ★案 Y（12/9）: 先払いは「ちょうど（目安）」と目安の切り上げ（目安以上・残り以下）
        const setEntered = (n: number) => (isCash ? setPayTendered(n > 0 ? String(n) : "") : grossMode ? setPayCardGross(n) : setPayAmount(n));
        return (
          <Modal onClose={() => { setPayModal(false); setPrepay(null); }} scroll>
            <h3 style={{ ...t.cardTitle, margin: "0 0 10px" }}>入金{splitOn ? `（会計${g}）` : ""}</h3>
            {yPre && <p data-pay-leave-line="1" data-pay-prepay="1" style={{ fontSize: 14.5, color: "var(--ink)", fontWeight: 800, margin: "-4px 0 10px" }}>{leaveYStateOf(yPre.n, yPre.leftAt, yPre.future)}<HelpQ spot="pay.prepay" /></p>}{/* ★字の便 2（入金の窓）: 先払いの案内を状態に縮め、残りの説明は［？］NX-0450 へ */}{/* ★案 Y（12/9） */}
            {!yPre && mig0281On() && (() => { const lv = leaves.find((x) => x.mode === "share" && x.pay_group === g); return lv ? <p data-pay-leave-line="1" style={{ fontSize: 14.5, color: "var(--sub)", margin: "-4px 0 10px" }}>{leavePayLineOf(lv.n, lv.left_at)}{mig0285On() && lv.prepaid && lv.paid_until ? (hhmmOf(new Date(lv.paid_until).getTime()) === hhmmOf(new Date(lv.left_at).getTime()) ? "（先払い）" : `（先払い ${hhmmOf(new Date(lv.paid_until).getTime())}まで）`) : ""}</p> : null; })()}{/* ★束 E（裁定583・0281）: 入金の窓の 1 行 ★12/9 頼み 1 の c: 先払いの時刻が帰る時刻と同じ分なら時刻を重ねて出さない */}
            {/* 合計／既入金／残額 */}
            <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
                <span>請求（税込）</span><span style={t.num}>{yen(due)}</span>
              </div>
              {(() => { const bd = breakdownOfGroup(g); if (!bd) return null; const rows = payBreakdownRowsOf(bd, check.service_rate ?? 0); return bd.excluded ? (
                <div data-pay-breakdown="1" data-pay-bd-sum={rows.reduce((a, r) => a + r.amount, 0)} style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 5px", padding: "1px 0 1px 10px", borderLeft: "2px solid var(--line)" }}>
                  {rows.map((r, i) => (
                    <div key={r.key} data-pay-bd={r.key} style={{ display: "flex", justifyContent: "space-between", gap: 8, lineHeight: 1.7 }}>
                      <span>{i === 0 ? "" : r.amount < 0 ? "− " : "＋ "}{r.label}{r.key === "net" && bd.payFee > 0 ? `（うちカード手数料 ${yen(bd.payFee)}）` : ""}</span><span className="num">{yen(Math.abs(r.amount))}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div data-pay-breakdown="1" style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 14, color: "var(--sub)", marginBottom: 3, flexWrap: "wrap" }}>
                  <span className="num">うち消費税 {yen(bd.tax)}（内税）</span>
                </div>
              ); })()}{/* ★便 X13-G W-15 ②: 請求の内訳 ★12/9 頼み 1 の a・b: 外税は明細の集計と同じ段（小計・サ料・消費税・端数調整・込みの料金・合計からの割引）を縦に並べ、足すと上の「請求（税込）」＝請求は 1 回だけ */}
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}>
                <span>既入金</span><span style={t.num}>{yen(paid)}</span>
              </div>
              {(() => { /* ★M-17 追補 ②④（Agoora 2026-10-29）: 方法を選んだら集計に「カード手数料 ¥b（n%）」／「割引 ¥c（n%・合計から）」の行＝残額はその分を足し引き（なし＝行を消して元の残額へ）。率の入力・±にその場で追随 */
                const feeK = payFeeKeyOf(payMethod);
                const feeRow = rules0175On() && feeK && payFeeRates[feeK] > 0 ? { amt: grossMode ? grossDefault - balance : (feeNote?.fee ?? 0), text: feeMode0 === "auto" ? `${payFeeRates[feeK]}%` : feeMode0 === "rate" ? `指定 ${feeRateTextOf(feeRateEff)}%` : feeMode0 === "none" ? "なし" : "指定" } : null;
                const discRow = discPrev ? { amt: discPrev.disc, text: `${discMode0 === "manual" ? "指定" : discMode0 === "none" ? "なし" : `${discountRateTextOf(discPrev.rate)}%`}・${PAY_DISCOUNT_BASE_SHORT[payDiscountBase]}` } : null;
                return (<>
                  {feeRow && <div data-pay-summary-fee="1" style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}><span>{payFeeLabelJa(feeK!)}（{feeRow.text}）</span><span className="num" style={t.num}>{yen(feeRow.amt)}</span></div>}
                  {discRow && <div data-pay-summary-disc="1" style={{ display: "flex", justifyContent: "space-between", fontSize: 14.5, color: "var(--sub)", marginBottom: 3 }}><span>割引（{discRow.text}）</span><span className="num" style={t.num}>−{yen(discRow.amt)}</span></div>}
                </>); })()}
              {(() => { /* ★M-17（Agoora 確定 10/27＋補遺）: 大きな赤字＝選んだ方法で受け取る額（カード＝残額＋手数料／現金＝残額−現金割引／その他＝残額）・ラベルは方法ごと・下に小さく内訳（手数料・割引の欄に即時追随・丸め直しの差も出す）。従来の「残額」行・旧の手数料の内訳・長い説明行はここに統合（1,280／390 とも 1 つの枠） */
                const fm = feeNote ? noteModeOf(feeNote) : "auto";
                const feeAmt = grossMode ? grossDefault - balance : (feeNote ? feeNote.fee : 0);
                const feeText = feeNote && (feeNote.fee > 0 || fm !== "auto") ? (fm === "auto" ? `${feeNote.rate}%` : fm === "rate" ? `指定 ${feeNote.rate}%` : fm === "none" ? "なし" : "指定") : null;
                const discText = discPrev && (discPrev.disc > 0 || discMode0 !== "auto") ? `割引 ¥${discPrev.disc.toLocaleString()}（${discMode0 === "manual" ? "指定" : discMode0 === "none" ? "なし" : `${discountRateTextOf(discPrev.rate)}%`}・${PAY_DISCOUNT_BASE_SHORT[payDiscountBase]}）` : null; // ★M-17 追補 ④: 「残額 ¥a−割引 ¥c（n%・合計から／小計から）」
                const rc = payReceiveOf({ method: payMethod, balance: balance0, newBalance: balance, fee: feeAmt, feeText, disc: discPrev?.disc ?? 0, discText, base: payDiscountBase });
                const oneOf = paySplitN && grossMode && grossN === Math.ceil(grossDefault / paySplitN) ? grossN : null; // ★便 X13-H H-14: 均等割りの 1 人分（手数料込み）
                return (
                  <div data-pay-receive="1" data-pay-card-total={grossMode ? "1" : undefined} data-pay-receive-method={payMethod} style={{ marginTop: 4 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                      <span style={{ fontWeight: 800 }}>{oneOf !== null ? "1 人分（手数料込み）" : rc.label}</span>
                      <span className="num" style={{ ...t.num, fontSize: 26, fontWeight: 900, color: rc.amount > 0 ? "var(--bad)" : "var(--ok)" }}>{yen(oneOf ?? (yPre ? (amtValid ? effAmount + (feeNote ? feeNote.fee : 0) : 0) : rc.amount))}</span>
                    </div>
                    {rc.note && !yPre && <div data-pay-receive-note="1" className="num" style={{ fontSize: 14.5, color: "var(--sub)", textAlign: "right", overflowWrap: "anywhere", lineHeight: 1.5 }}>{rc.note}</div>}
                  </div>
                ); })()}
            </div>
            {/* 支払方法（NOX 4値・台帳#36）
                ★DP1 P2 b#39（裁定 DP1-⑧）: モックは「現金／カード／併用」の3択だが、
                  **NOX の 4値（cash/card/ar/other）は減らせない**＝`payments_method_check`（CHECK 値域）・
                  `check_pay` のハードコード検証・`daily_report_aggregate` の名指し集計の3経路に直結しており、
                  語彙を削ると日次サマリからサイレント欠落する（本ファイル冒頭 :91-97 の注記どおり）。
                ★モックの「併用」は**方法の3つ目ではなく「分けて払う」操作**＝NOX では
                  payments を複数行にすることで既に実現できている（機構は実装済み）。
                  そこで **4値は維持したまま、併用の導線を言葉で見えるようにする**（下の注記＋既存の均等割り）。 */}
            {/* ★C3 §6-6: カード手数料の導線（rate=null は非表示・1 group 1行・card 選択時は強調） */}
            {surchargeRate !== null && payFeeRates.card === 0 && ( /* ★便 P173: 393 の率がある店は旧導線を出さない（二重課金の封じ） */
              <div style={{ marginBottom: 8 }}>
                <button type="button"
                  disabled={hasSurchargeIn(g) || due <= 0}
                  style={payMethod === "card" && !hasSurchargeIn(g)
                    ? { ...t.btnGold, ...t.btnSm }
                    : { ...t.btnGhost, ...t.btnSm }}
                  onClick={() => void addCardSurcharge(g, due)}>
                  カード手数料を追加（{surchargeRate}%・{yen(Math.round((due * surchargeRate) / 100))}）
                </button>
                {hasSurchargeIn(g) && (
                  <span style={{ fontSize: 14.5, color: "var(--sub)", marginLeft: 8 }}>追加済み</span>
                )}
              </div>
            )}
            <div style={{ fontSize: 14, fontWeight: 700, color: "var(--sub)", marginBottom: 6, display: "flex", gap: 8, alignItems: "center" }}>支払方法{!yPre && <HelpQ spot="pay.mix" />}{/* ★字の便 2: 併用の説明は［？］NX-0115 へ */}
              {/* ★0164（便 W5-2b）: 内税表示の店＝金額表記の印（計算・行の凍結値は不変） */}
              {taxInclusive && <><span className="nox-stpill">金額表記: 内税</span><HelpQ spot="pay.tax_view" /></>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
              {/* ★0155（裁定309-1・便 S-2）: ar_enabled=false の店は「売掛」を描画しない（4 値の語彙は不変・payments_method_check も不変） */}
              {/* ★0164（便 W5-2b）: 店設定 payment_methods で カード／電子マネー／QR 決済 を出し分け（現金は常に・その他は残す）。電子マネー／QR＝'other'＋固定 detail */}
              {([["cash", METHOD_LABEL.cash], ...(payMethodsOn.card ? [["card", METHOD_LABEL.card]] : []), ...(arEnabled && !yPre && !(mig0281On() && leaves.some((x) => x.mode === "share" && x.pay_group === g)) ? [["ar", METHOD_LABEL.ar]] : []) /* ★12/9（相談役・画面だけ）: 途中で帰る方の会計（記録して入金の会計）では売掛を出さない（12/3 の決め「帰る人への売掛は作らない」）・ふつうの入金の窓は今のまま */,
                ...(payMethodsOn.emoney ? [["emoney", OPS_METHOD_LABEL.emoney]] : []), ...(payMethodsOn.qr ? [["qr", OPS_METHOD_LABEL.qr]] : []), ["other", METHOD_LABEL.other]] as [string, string][]).map(([v, l]) => (
                <button key={v} type="button"
                  style={payMethod === v ? { ...t.btnGold, justifyContent: "center", padding: "12px" } : { ...t.btnGhost, justifyContent: "center", padding: "12px" }}
                  onClick={() => { setPayMethod(v); setPayCardGross(null); setPaySplitN(null); if (!DETAIL_METHODS.has(v)) setPayDetail(""); setDiscMode("auto"); setDiscManual(""); setDiscRateIn(""); /* ★0187: 方法を替えたら割引の方式は既定へ（前の方法の指定を持ち越さない） */ }}>
                  {l}
                </button>
              ))}
            </div>
            {/* ★便 M-6（裁定393 追補5 候補）: 手数料欄は「カード」等の方法ボタンの直下（現金・売掛・率 0 の方法では出さない）・上段の入金額の既定はこの欄に連動 */}
              {rules0175On() && payFeeKeyOf(payMethod) && payFeeRates[payFeeKeyOf(payMethod)!] > 0 && (() => { /* ★連続便 3 追補 P-8（裁定393 追補4）: 残額の下に手数料の行＋3 択（店の率／なし／額を指定）。既定＝店の率。「なし」「指定」は店長・オーナーのみ */
                const k = payFeeKeyOf(payMethod)!; const rate = payFeeRates[k]; const autoFee = payFeeOf(amtValid ? effAmount : 0, rate);
                return (
                  <div className="nox-inset" data-pay-fee-mode={feeMode0} data-pay-fee-under-card="1" style={{ padding: "8px 12px", marginTop: 0, marginBottom: 10, fontSize: 14.5, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span className="num" style={{ flex: "1 1 150px", fontWeight: 700 }}>{feeNote ? payFeeRowTextOf({ fee: feeNote.fee, rate: feeNote.rate, mode: noteModeOf(feeNote) }) : `手数料 ¥${autoFee.toLocaleString()}（${rate}%）`}</span>
                    <span role="radiogroup" aria-label="手数料の方式" style={{ display: "inline-flex", gap: 4 }}>
                      {(rules0175On() ? feeModesForRoleOf(roleKey, staffDiscountLevelOf(storeSj)) : payFeeModesFor(isManagerUp)).map((m) => (/* ★追補 2（裁定421 候補）: スタッフは「上限内は即時」のときだけ なし／指定（上限は RPC） */
                        <button key={m} type="button" data-fee-mode-opt={m} style={{ ...btnLight, padding: "4px 10px", ...(feeMode0 === m ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface)" } : {}) }}
                          onClick={() => { setFeeMode(m); setPayCardGross(null); if (m === "rate") setFeeRateIn(feeRateTextOf(rate)); /* ★M-17 追補 ①: 率を指定の既定＝店の率 */ }}>{payFeeModeButtonLabelOf(m, rate)}</button>
                      ))}
                    </span>
                    {feeMode0 === "rate" && <span data-fee-rate-stepper="1" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>{/* ★M-17 追補 ①: −／＋＝0.5% 刻み・0〜20%・長押しで連続（C2-8 と同じ部品）・直接入力も残す・入力はその場で手数料に反映 */}
                      <StepBtn label="−" ariaLabel="手数料の率を 0.5% 下げる" testId="dec" dataAttr="data-fee-rate-step" className="nox-step-btn" onStep={() => { setFeeRateIn(feeRateTextOf(feeRateStepOf(feeRateInputOf(feeRateIn), -1, rate))); setPayCardGross(null); }} />
                      <input inputMode="decimal" value={feeRateIn} onChange={(e) => { setFeeRateIn(e.target.value.replace(/[^0-9.]/g, "").slice(0, 5)); setPayCardGross(null); }} aria-label="手数料の率" placeholder={String(rate)} data-fee-rate-input="1" style={{ ...t.input, width: 64, textAlign: "center" }} />%
                      <StepBtn label="＋" ariaLabel="手数料の率を 0.5% 上げる" testId="inc" dataAttr="data-fee-rate-step" className="nox-step-btn" onStep={() => { setFeeRateIn(feeRateTextOf(feeRateStepOf(feeRateInputOf(feeRateIn), 1, rate))); setPayCardGross(null); }} />
                    </span>}{/* ★便 M-6: 率を指定＝入金額×率を額に換算（p_fee_amount） */}
                    {feeMode0 === "manual" && <MoneyInput value={feeManual} onChange={(d) => setFeeManual(d.slice(0, 7))} ariaLabel="手数料の額" placeholder={`上限 ${balance.toLocaleString()}`} width={140} />}{/* ★M-155 ①: 金額は MoneyInput */}
                    <span data-pay-fee-notes="1"><HelpQ spot="pay.fee_discount" /></span>{/* ★M-17 追補 ③: 末尾の枠の注記 2 行をここへ */}
                  </div>
                ); })()}
            {discOn && discPrev && (() => { /* ★0187（便 CASH・Agoora 確定 10/27 補遺）: 「現金」など割引の率がある方法を選んだ直下に割引欄＝M-6 のカード手数料と同じ部品（店の率／率を指定／額を指定／なし）。なし・指定は店長以上（事後承認 ④）。権威は RPC（check_pay の p_disc_rate／p_disc_amount） */
              return (
                <div className="nox-inset" data-pay-disc-mode={discMode0} data-pay-disc-row="1" style={{ padding: "8px 12px", marginTop: 0, marginBottom: 10, fontSize: 14.5, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span className="num" style={{ flex: "1 1 150px", fontWeight: 700 }}>{payDiscountRowTextOf(discPrev)}</span>
                  <span role="radiogroup" aria-label="割引の方式" style={{ display: "inline-flex", gap: 4 }}>
                    {payDiscountModesFor(isManagerUp).map((m) => (
                      <button key={m} type="button" data-disc-mode-opt={m} style={{ ...btnLight, padding: "4px 10px", ...(discMode0 === m ? { border: "1px solid var(--gold)", color: "var(--champ)", background: "var(--goldface)" } : {}) }}
                        onClick={() => { setDiscMode(m); setPayCardGross(null); }}>{payFeeModeButtonLabelOf(m, discRate0)}</button>
                    ))}
                  </span>
                  {discMode0 === "rate" && <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><input inputMode="decimal" value={discRateIn} onChange={(e) => setDiscRateIn(e.target.value.replace(/[^0-9.]/g, "").slice(0, 5))} aria-label="割引の率" placeholder={String(discRate0)} data-disc-rate-input="1" style={{ ...t.input, width: 80 }} />%</span>}
                  {discMode0 === "manual" && <span data-disc-manual-input="1" style={{ display: "inline-flex" }}><MoneyInput value={discManual} onChange={(d) => setDiscManual(d.slice(0, 7))} ariaLabel="割引の額" placeholder={`上限 ${balance0.toLocaleString()}`} width={140} /></span>}{/* ★M-155 ①: 金額は MoneyInput */}
                  <span data-pay-disc-notes="1" style={{ fontSize: 14, color: "var(--ink)" }}>割引対象：{PAY_DISCOUNT_BASE_SHORT[payDiscountBase]}<HelpQ spot="pay.fee_discount" /></span>{/* ★字の便 2: 説明は［？］NX-0124 へ・割引対象は状態で残す */}
                </div>
              ); })()}
            {/* ★DP1 P2 b#39: 併用の導線（表示のみ・新しい state も RPC も無い）。 */}
            {!yPre && <>
            {/* 均等割り（案イ）: 押すと入金額に ceil(残額÷N) をセットするだけ。先払いが ceil 額・
                最後の人は残額既定で少なく払う＝Σpayments ≥ due を必ず満たす（切り上げで不足しない） */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <span style={{ fontSize: 14, color: "var(--sub)", fontWeight: 700 }}>均等割り<HelpQ spot="pay.split" /></span>
              {[2, 3, 4, 5, 6].map((n) => (
                <button key={n} type="button" style={{ ...btnLight }} disabled={balance <= 0}
                  onClick={() => { setEntered(Math.ceil((grossMode ? grossDefault : balance) / n)); setPaySplitN(n); }}>
                  {n}分割
                </button>
              ))}
            </div></>}{/* ★案 Y（12/9）: 先払いの窓では併用の注と均等割りを出さない（目安がもう割り勘） */}
            {/* ★便 GV-C C-1（裁定387）: 入金は 1 欄（現金＝お預かり・現金以外＝入金額）＋数字キーパッド。送る額は残額まで・お釣りは大きく */}
            <label style={{ ...t.fieldLabel, display: "block", marginBottom: 10 }} data-pay-one="1">
              {yPre ? LEAVE_Y_AMOUNT_LABEL : isCash ? "お預かり" : "入金額"}
              <GroupedNumberInput value={isCash ? payTendered : grossMode ? grossN : payAmount} placeholder={isCash ? balance.toLocaleString("ja-JP") : undefined} ariaLabel={yPre ? LEAVE_Y_AMOUNT_LABEL : isCash ? "お預かり" : "入金額"}
                onChange={(v) => (isCash ? setPayTendered(v) : grossMode ? setPayCardGross(Number(v || 0)) : setPayAmount(Number(v || 0)))}
                style={{ display: "block", marginTop: 5, fontSize: 18, width: "100%" }} />
              {/* ★裁定375（GV-B W-5）: 数字キーパッド（0〜9・00・⌫・C）＝この 1 欄だけを編集 */}
              <div data-pay-keypad="1" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginTop: 8 }}>
                {(["7", "8", "9", "4", "5", "6", "1", "2", "3", "00", "0", "⌫"] as const).map((k) => (
                  <button key={k} type="button" style={{ ...btnLight, minHeight: 44, fontSize: 18, fontWeight: 800, justifyContent: "center" }}
                    onClick={() => { const cur = isCash ? payTendered : grossMode ? String(grossN > 0 ? grossN : "") : String(payAmount > 0 ? payAmount : ""); const next = k === "⌫" ? cur.slice(0, -1) : (cur + k).slice(0, 8); setEntered(Number(next || 0)); }}>{k}</button>
                ))}
                <button type="button" style={{ ...btnLight, minHeight: 44, fontWeight: 800, justifyContent: "center", gridColumn: "1 / -1" }} onClick={() => (grossMode ? setPayCardGross(null) : setEntered(yPre ? yPre.est : balance))}>{yPre ? "C（目安に戻す）" : "C（残額に戻す）"}</button>
              </div>
              {(isCash || yCash) && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }} data-pay-presets={yPre ? "prepay" : undefined}>
                  {presets.map((v) => (
                    <button key={v} type="button" style={btnLight} onClick={() => setEntered(v)}>{yPre ? (v === yPre.est ? LEAVE_Y_EXACT_LABEL : yen(v)) : v === balance ? "ちょうど" : yen(v)}</button>
                  ))}
                </div>
              )}
              {/* ★M-17: 従来の長い説明行（入金額は残額まで自動…・既定は残額＋カード手数料…）は上の「受け取る額」の内訳に統合して撤去 */}
              {grossSplit && (
                <span data-pay-gross-split="1" className="num" style={{ fontSize: 14, fontWeight: 700, marginTop: 4, display: "block" }}>
                  うち 残額への充当 {yen(grossSplit.applied)}／カード手数料 {yen(grossSplit.fee)}
                </span>
              )}
              {/* ★便 P173（裁定393）: 支払方法別の手数料（お客様負担）＝入金額×率（1 円未満四捨五入）・伝票に行「カード手数料 n%」・お客様からもらう額＝入金額＋手数料（均等割りも手数料込み）。権威は RPC（due の増分） */}
              {/* ★M-17: 旧の手数料の内訳（お客様からもらう額の 3 行）は上の「受け取る額」に統合して撤去 */}
            </label>
            {isCash && (
              <div className="nox-inset" data-pay-change="1" style={{ padding: "12px 14px", marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 14 }}>
                  <span style={{ color: "var(--sub)" }}>入金額</span><span className="num" style={{ fontWeight: 800 }}>{yen(effAmount)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
                  <span style={{ fontSize: 14, color: "var(--sub)" }}>お釣り</span>
                  <span style={{ ...t.num, fontSize: 30, fontWeight: 900, color: "var(--ok)" }}>{yen(change)}</span>
                </div>
              </div>
            )}
            {/* F4c: 手段内訳（card/other のみ・突合用メモ＝金額・集計には一切影響しない） */}
            {DETAIL_METHODS.has(payMethod) && (
              <input placeholder="内訳（任意）例: stera端末 / PayPay" value={payDetail} maxLength={50}
                onChange={(e) => setPayDetail(e.target.value)}
                style={{ ...t.input, marginBottom: 12 }} />
            )}
            {/* R-1a: 描画点＝入金モーダル。to の一致だけで描画する（文言の内容は見ない） */}
            {msg?.to === MSG_PAY && (
              <Message kind={msg.kind === "ok" ? "success" : "error"} style={{ margin: "0 0 10px" }}>{msg.text}</Message>
            )}{/* ★裁定281（便 AB）: routed msg も共通部品（kind は既存の ok／bad に従う） */}
            {yPre && <div data-pay-prepay-notes="1" style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.6 }}>
              {effAmount <= 0 && <div data-pay-prepay-zero="1" style={{ color: "var(--bad)" }}>{LEAVE_Y_ZERO_NOTE}</div>}
              {effAmount > capY && <div data-pay-prepay-over="1" style={{ color: "var(--bad)" }}>{leaveYOverNoteOf(capY)}</div>}
              <div style={{ color: "var(--ink)", fontWeight: 700 }}>{LEAVE_Y_FIXED_SHORT}</div>{/* ★字の便 2: 「違った時は…」は［？］NX-0450 へ */}
            </div>}{/* ★案 Y（12/9）: 止めるのは 0 と残りを超える額だけ（目安と違う額は止めない） */}
            <button
              style={t.btnPrimary56} data-pay-submit="1"
              disabled={!amtValid || payBusy} /* ★#173: 送っている間は押せない */
              onClick={async () => { const ok = await pay({ amount: effAmount, tendered: isCash ? enteredN : null, balance, balance0 }); if (ok) { setPayModal(false); setPrepay(null); } }}>
              {payBusy ? "送信中…" : "入金する"}（{amtValid ? yen(grossMode ? grossN : (feeNote && noteModeOf(feeNote) !== "auto" ? feeNote.receive : effAmount)) : "—"}）{/* ★P-8: なし／指定はお客様からもらう額 */}
            </button>
          </Modal>
        );
      })()}
      {/* ── E8-1b F3: 席の視覚選択モーダル（相席追加 / 席移動・空席タイルをタップ）── */}
      {seatPick && check && (() => {
        const emptySeats = seats.filter((s) => s.store_id === check.store_id && !openMap[s.id] && !addMap[s.id]);
        return (
          <Modal onClose={() => setSeatPick(null)} scroll>
            <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>
              {seatPick === "add" ? "相席にする卓を選択（同一会計）" : "移動先の卓を選択"}
            </h3>
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>空いている卓だけ表示しています。</p>
            <div className="nox-seatgrid">
              {emptySeats.map((s) => (
                <button key={s.id} type="button" className={isVipSeatOf(s.kind) ? "nox-seat vip" : "nox-seat"}
                  onClick={() => {
                    setSeatPick(null);
                    if (seatPick === "add") void addSeat(s.id); else void moveSeat(s.id);
                  }}>
                  <div className="nm">{s.name}</div>
                  <div className="kind"><SeatKindTag kind={s.kind} /></div>{/* ★v2（Agoora 12/1 19:26）: 席を選ぶ窓（相席・席移動）も床と同じ札・VIP は上の縁に金の線 */}
                  <div className="empty">空席</div>
                </button>
              ))}
              {emptySeats.length === 0 && <p style={{ fontSize: 14, color: "var(--sub)" }}>空席がありません</p>}
            </div>
            <div className="nox-actions" style={{ display: "flex", marginTop: 12 }}>
              <button style={btnLight} onClick={() => setSeatPick(null)}>閉じる</button>
            </div>
          </Modal>
        );
      })()}
      {/* ★裁定415（S-7）: 指名かぶりのダイアログ＝指名は必ず入れ、席だけ聞く */}
      {nomConflict && check && (
        <NomConflictDialog castName={castName(nomConflict)} fromSeat={servingSeat.get(nomConflict) ?? null} toSeat={seats.find((s) => s.id === check.seat_id)?.name ?? null} busy={feeBusy}
          onNomOnly={() => void nomConflictOnly(nomConflict)} onNomAndMove={() => void nomConflictMove(nomConflict)} onClose={() => setNomConflict(null)} />
      )}
      {/* ── E8-1b F5（mig0091）: 明細グループ付け替えモーダル ── */}
      {groupPick && check && (
        <Modal onClose={() => setGroupPick(null)}>
          <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>この明細をどの会計へ？</h3>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
            {lines.find((l) => l.id === groupPick)?.name_snapshot ?? ""}
          </p>
          {/* ★会計を選ぶ窓（相談役 12/19 12:27・14:02 の h）: 会計は幅いっぱいに等分（5 つ以上は次の行へ）・会計の色の丸・今ある会計は青の塗りと白の太字・［＋ 会計を分けてそこへ］はその下に幅いっぱい（見た目だけ＝押した時の動きと送る物は前のまま） */}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(groupChoices.length, 4)}, minmax(0, 1fr))`, gap: 8 }} data-grp-pick="1">
            {groupChoices.map((g) => { const on = lines.find((l) => l.id === groupPick)?.pay_group === g; return (
              <button key={g} type="button" aria-pressed={on}
                style={on ? { ...t.btnGold, width: "100%", minHeight: 48, fontSize: 16, fontWeight: 800, justifyContent: "center", padding: "0 6px" } : { ...t.btnGhost, width: "100%", minHeight: 48, fontSize: 16, fontWeight: 700, justifyContent: "center", padding: "0 6px" }}
                data-grp-pick-btn={g} data-grp-pick-on={on ? "1" : undefined}
                onClick={() => { const id = groupPick; setGroupPick(null); void setLineGroup(id, g); }}>
                <span className="nox-grpdot" aria-hidden="true" style={{ background: t.payGroupColorOf(g) }} />
                会計{g}
              </button>
            ); })}
          </div>
          <button type="button" style={{ ...btnLight, width: "100%", minHeight: 48, fontSize: 16, marginTop: 8, justifyContent: "center" }}
            disabled={groupChoices.length >= GROUP_MAX}
            data-grp-pick-split="1"
            onClick={() => addSplitGroup((g) => { const id = groupPick; setGroupPick(null); void setLineGroup(id, g); })}>
            {GROUP_ADD_LABEL}
          </button>
          {groupChoices.length >= GROUP_MAX && <p className="nox-grp-max" data-grp-max="pick">{GROUP_MAX_NOTE}</p>}
          <div className="nox-actions" style={{ display: "flex", marginTop: 12 }}>
            <button style={btnLight} onClick={() => setGroupPick(null)}>閉じる</button>
          </div>
        </Modal>
      )}
      {/* ── E8-1b F6: close 後モーダル（合計・お釣り・レシート再印刷・簡易領収書）── */}
      {closeInfo && (
        <Modal onClose={() => setCloseInfo(null)} scroll>
          <h3 style={{ ...t.cardTitle, margin: "0 0 10px" }}>{closeInfo.later ? `領収書（会計済みの伝票${closeInfo.day ? `・${mdJa(closeInfo.day)}の営業日` : ""}）` : "会計完了"}</h3>
          <div className="nox-inset" style={{ padding: "12px 14px", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <span style={{ fontWeight: 800 }}>合計</span>
              <span style={{ ...t.num, fontSize: 24, fontWeight: 900, color: "var(--champ)" }}>{yen(closeInfo.total)}</span>
            </div>
            {closeInfo.change != null && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
                <span style={{ fontSize: 14, color: "var(--sub)" }}>お釣り（最後の現金入金）</span>
                <span style={{ ...t.num, fontSize: 18, fontWeight: 800, color: "var(--ok)" }}>{yen(closeInfo.change)}</span>
              </div>
            )}
          </div>
          {printerEnabled && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 12 }}>
              {closeInfo.groups.map((g) => (
                <span key={g} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <button style={btnDark} onClick={() => void enqueuePrint(closeInfo.checkId, g)}>
                    {closeInfo.groups.length > 1 ? `会計${g} のレシート印刷` : "レシート印刷"}
                  </button>
                  {printMsg[g] && <span style={{ fontSize: 14, color: "var(--sub)" }}>{printMsg[g]}</span>}
                </span>
              ))}
            </div>
          )}
          {/* R2-c（mig0099）: 正式領収書の発行＝receipt_issue 結線（E8-1c の揮発分割 UI を置換）。
              1枚=台帳1行・複数枚は複数回発行・Σamount ≤ 伝票総額はサーバがガード（FOR UPDATE 直列化）。
              発行結果に R-連番＋公開 URL の QR。印刷は下の .nox-print-only（発行済み全枚・1枚=1ページ）。 */}
          {(() => {
            const issuedSum = rcptIssued.reduce((a, r) => a + r.amount, 0);
            const remain = closeInfo.total - issuedSum;
            const rcptErrJa = (m: string) => (m.includes("bad amount") ? `発行できる残額を超えています（残額 ${yen(remain)}）`
              : m.includes("not closed") ? "会計済みの伝票のみ発行できます"
              : m.includes("bad recipient") ? "宛名は100文字以内で入力してください"
              : m.includes("bad proviso") ? "但し書きは100文字以内で入力してください"
              : isBillingLocked(m) ? BILLING_LOCKED_MSG
              : m.includes("busy") ? "発行が混み合っています。もう一度お試しください"
              : m.includes("off duty") ? offDutyActionTextOf(OFF_DUTY_STORE) // ★束 E-2（食い違い 159）: 領収書の発行の打刻の柵（前は英字のまま）
              : m.includes("forbidden") ? "権限がありません" : m);
            // ★裁定320: 分割行。最後の行の金額は自動残額（残額 − 他の行の合計）
            const splitHead = split.rows.slice(0, -1);
            const splitHeadAmts = splitHead.map((r) => (/^\d+$/.test(r.amount.trim()) ? Number(r.amount.trim()) : NaN));
            const splitHeadOk = splitHeadAmts.every((a) => Number.isInteger(a) && a > 0);
            const splitAuto = remain - splitHeadAmts.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0);
            const splitOk = split.rows.length >= 2 && splitHeadOk && splitAuto > 0;
            const doSplitIssue = async () => {
              if (split.busy || !splitOk) return;
              setSplit((v) => ({ ...v, busy: true })); setRcptMsg(null);
              const plan = split.rows.map((r, i) => ({ ...r, amt: i === split.rows.length - 1 ? splitAuto : splitHeadAmts[i] }));
              let done = 0; let failed: string | null = null;
              for (const r of plan) {
                const { data, error } = await supabase.rpc("receipt_issue", {
                  p_check_id: closeInfo.checkId, p_amount: r.amt,
                  p_recipient: r.name.trim() === "" ? null : r.name.trim(),
                  p_proviso: r.note.trim() === "" ? null : r.note.trim(),
                });
                if (error) { failed = rcptErrJa(error.message); break; }
                const x = data as { id: string; serial: number; token: string; amount: number; expires_on: string; biz_date: string; store_name: string };
                setRcptIssued((xs) => [...xs, { ...x, name: r.name.trim(), note: r.note.trim() }]);
                done += 1;
              }
              if (failed) {
                // 失敗した行で停止＝発行済みは残し、未発行の行だけ分割欄に残す（最後の行は自動残額に戻る）
                const rest = split.rows.slice(done);
                setSplit(rest.length >= 2 ? { open: true, rows: rest, busy: false } : { open: false, rows: [], busy: false }); // 残り 1 枚なら通常の発行欄（空欄＝残額）で出せる
                setRcptMsg(`${done} 枚を発行しました。${done + 1} 枚目の発行に失敗したため中止しました: ${failed}`);
                return;
              }
              setSplit({ open: false, rows: [], busy: false });
              setRcptMsg(`領収書を ${done} 枚発行しました`);
            };
            const doIssue = async () => {
              if (rcptBusy) return;
              const raw = rcptForm.amount.trim();
              const amt = raw === "" ? null : Number(raw);
              if (amt !== null && (!Number.isInteger(amt) || amt <= 0)) { setRcptMsg("金額は正の整数で入力してください（空欄=残額）"); return; }
              setRcptBusy(true);
              setRcptMsg(null);
              const { data, error } = await supabase.rpc("receipt_issue", {
                p_check_id: closeInfo.checkId, p_amount: amt,
                p_recipient: rcptForm.name.trim() === "" ? null : rcptForm.name.trim(),
                p_proviso: rcptForm.note.trim() === "" ? null : rcptForm.note.trim(),
              });
              setRcptBusy(false);
              if (error) {
                setRcptMsg(rcptErrJa(error.message)); // ★裁定320: 文言の写像は分割発行と共用
                return;
              }
              const r = data as { id: string; serial: number; token: string; amount: number; expires_on: string; biz_date: string; store_name: string };
              setRcptIssued((xs) => [...xs, { ...r, name: rcptForm.name.trim(), note: rcptForm.note.trim() }]);
              setRcptForm({ amount: "", name: "", note: rules0175On() ? rcptDefaultDesc : "" }); // ★追補 2 同乗 R-6: 但し書きの既定（編集可）
            };
            return (
              <Fold name="close-receipt" defaultOpen={rcptIssued.length > 0} title="領収書を発行する" summary="必要なときだけ（台帳に記録・発行番号つき）">{/* ★M-136: 領収書は完了画面の任意の操作＝押したときだけ開く */}
              <div className="nox-inset" style={{ padding: "12px 14px", marginBottom: 12 }}>
                <p style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 4px", color: "var(--champ)" }}>領収書発行（台帳記録・発行番号つき）</p>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", lineHeight: 1.6 }}>
                  発行ごとに台帳へ記録され、発行番号と確認用 QR がつきます（残額 <span style={{ ...t.num, fontWeight: 700 }}>{yen(remain)}</span>）。{/* ★裁定376: 説明は 1 文 */}
                </p>
                {/* ★裁定320（便 X-10-2）: 分割して発行＝行（金額・宛名・但し書き）・最後の行は自動残額・「行を追加」・合計＝残額で「n 枚を発行」 */}
                {remain > 0 && split.open && (
                  <div className="nox-inset" style={{ padding: "10px 12px", marginBottom: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                      <b style={{ fontSize: 14.5 }}>分割して発行（{split.rows.length} 枚）</b>
                      <span style={{ fontSize: 14.5, color: "var(--sub)" }}>合計 <span className="num" style={{ fontWeight: 700, color: splitOk ? "var(--ok)" : "var(--bad)" }}>{yen(splitOk ? remain : splitHeadAmts.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0))}</span>／残額 <span className="num">{yen(remain)}</span></span>
                    </div>
                    <div style={{ display: "grid", gap: 6 }}>
                      {split.rows.map((r, i) => {
                        const last = i === split.rows.length - 1;
                        return (
                          <div key={i} className="nox-splitrow">
                            <span className="num" style={{ fontSize: 14, color: "var(--sub)", width: 18 }}>{i + 1}</span>
                            {last ? (
                              <span className="num amt" aria-label={`${i + 1} 枚目の金額（自動残額）`} title="残額から自動で入ります"
                                style={{ ...t.input, textAlign: "right", color: splitAuto > 0 ? "var(--ink)" : "var(--bad)", display: "inline-flex", alignItems: "center", justifyContent: "flex-end" }}>
                                {splitHeadOk ? yen(splitAuto) : "—"}
                              </span>
                            ) : (
                              <MoneyInput value={r.amount} placeholder="金額" disabled={split.busy} ariaLabel={`${i + 1} 枚目の金額`} width="100%"
                                onChange={(v) => setSplit((s2) => ({ ...s2, rows: s2.rows.map((x, k) => (k === i ? { ...x, amount: v } : x)) }))} />
                            )}
                            <input placeholder="宛名（空欄は上様）" value={r.name} maxLength={100} disabled={split.busy} aria-label={`${i + 1} 枚目の宛名`}
                              onChange={(e) => setSplit((v) => ({ ...v, rows: v.rows.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)) }))} className="nm" style={t.input} />
                            <input placeholder="但し書き（空欄はご飲食代として）" value={r.note} maxLength={100} disabled={split.busy} aria-label={`${i + 1} 枚目の但し書き`}
                              onChange={(e) => setSplit((v) => ({ ...v, rows: v.rows.map((x, k) => (k === i ? { ...x, note: e.target.value } : x)) }))} className="nt" style={t.input} />
                            {!last && split.rows.length > 2 ? (
                              <button type="button" style={{ ...btnLight, padding: "2px 8px" }} disabled={split.busy} aria-label={`${i + 1} 枚目の行を外す`}
                                onClick={() => setSplit((v) => ({ ...v, rows: v.rows.filter((_, k) => k !== i) }))}>×</button>
                            ) : <span style={{ width: 28 }} />}
                          </div>
                        );
                      })}
                    </div>
                    {!splitOk && splitHeadOk && splitAuto <= 0 && (
                      <p style={{ fontSize: 14.5, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }}>金額の合計が残額（{yen(remain)}）以上です。最後の 1 枚に残る額がありません</p>
                    )}
                    <div className="nox-actions" style={{ marginTop: 8, justifyContent: "space-between" }}>
                      <button type="button" style={btnLight} disabled={split.busy}
                        onClick={() => setSplit((v) => ({ ...v, rows: [...v.rows.slice(0, -1), { ...SPLIT_BLANK }, v.rows[v.rows.length - 1]] }))}>行を追加</button>
                      <span style={{ display: "inline-flex", gap: 8 }}>
                        <button type="button" style={btnLight} disabled={split.busy} onClick={() => setSplit({ open: false, rows: [], busy: false })}>分割をやめる</button>
                        <button type="button" style={{ ...btnDark, opacity: splitOk && !split.busy ? 1 : 0.45 }} disabled={!splitOk || split.busy}
                          onClick={() => void doSplitIssue()}>{split.busy ? "発行中…" : `${split.rows.length} 枚を発行`}</button>
                      </span>
                    </div>
                  </div>
                )}
                {remain > 0 && !split.open && (
                  <div data-rcpt-form="1" style={{ display: "grid", gap: 8 }}>{/* ★裁定376（GV-B W-6）: 入力 1 行 1 項目・「発行」主 中央 100% 56px・「分割して発行」「閉じる」副 */}
                    <GroupedNumberInput value={rcptForm.amount} placeholder={`金額（空欄=残額 ${remain.toLocaleString("ja-JP")}）`} ariaLabel="領収書の金額"
                      onChange={(v) => setRcptForm((f) => ({ ...f, amount: v }))} style={{ width: "100%" }} />
                    <input placeholder="宛名（空欄は上様）" value={rcptForm.name} maxLength={100}
                      onChange={(e) => setRcptForm((f) => ({ ...f, name: e.target.value }))}
                      style={{ ...t.input, width: "100%" }} />
                    <input placeholder="但し書き（空欄はご飲食代として）" value={rcptForm.note} maxLength={100}
                      onChange={(e) => setRcptForm((f) => ({ ...f, note: e.target.value }))}
                      style={{ ...t.input, width: "100%" }} />
                    <button type="button" style={t.btnPrimary56} disabled={rcptBusy} onClick={() => void doIssue()} data-rcpt-issue="1">発行</button>
                    <div style={t.btnRow48}>
                      <button type="button" style={t.btnSecondary48} disabled={rcptBusy} onClick={openSplit}>分割して発行</button>{/* ★裁定320。「閉じる」はシート末尾の 1 つ（副 48）＝重複させない */}
                    </div>
                  </div>
                )}
                {/* R-1a-4: 成功文言まで --bad（赤）で出ていたのを是正＝成功/失敗で色を分ける（state 構造は不変） */}
                {rcptMsg && <Toast msg={rcptMsg} style={{ margin: "0 0 8px" }} />}
                {/* ★便 X-8-8: 1 枚＝「R-番号／金額／宛名」1 行 → QR（独立段・中央・240px・タップで全画面）→「URL コピー」「印刷/PDF」2 分割 */}
                {rcptIssued.map((r) => {
                  const url = `${window.location.origin}/r/${r.token}`;
                  return (
                    <div key={r.id} className="nox-rcpt">
                      <div className="nox-rcpt-h">
                        <span className="num" style={{ fontWeight: 800 }}>R-{String(r.serial).padStart(6, "0")}</span>
                        <span className="num">{yen(r.amount)}</span>
                        <span style={{ fontSize: 14, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name || "上様"}</span>
                      </div>
                      {/* QR＝公開 URL（/r/{token}）。印刷面にも同じ QR が載る */}
                      <button type="button" className="nox-rcpt-qr" aria-label="QR を全画面で表示" title="タップで全画面表示"
                        onClick={() => setQrFull(url)}
                        dangerouslySetInnerHTML={{ __html: renderSVG(url, { border: 0 }) }} />
                      <div className="nox-rcpt-acts">
                        <button style={btnLight} onClick={() => { void navigator.clipboard?.writeText(url); setRcptMsg(RCPT_COPIED); }}>URL コピー</button>
                        <button style={btnLight} onClick={() => window.print()}>印刷 / PDF{rcptIssued.length > 1 ? `（${rcptIssued.length}枚）` : ""}</button>
                      </div>
                    </div>
                  );
                })}
                {rcptIssued.length > 0 && (
                  <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "8px 0 0" }}>
                    発行済み {rcptIssued.length}枚・計 {yen(issuedSum)}<span data-receipt-void-q="1"><HelpQ spot="check.receipt_void" /></span>{/* ★12/15（マニュアル用 CC の気づき 2）: 括弧は［？］NX-0451 へ */}
                  </p>
                )}
                {/* ★便 X-8-9: 残額 ¥0＝分割をやり直したいとき。発行済みを取消（既存 receipt_issue_void・owner／manager）→ 金額欄が再表示。番号は再利用しない */}
                {isManagerUp && remain === 0 && rcptIssued.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    {!resplit.open ? (
                      <div className="nox-actions" style={{ justifyContent: "flex-start" }}>
                        <button style={{ ...btnLight, color: "var(--bad)", border: "1px solid var(--bad)" }}
                          onClick={() => setResplit({ open: true, reason: "", busy: false })}>取消して分け直す</button>
                      </div>
                    ) : (
                      <div className="nox-inset" style={{ padding: "10px 12px" }}>
                        <p style={{ fontSize: 14.5, fontWeight: 800, margin: "0 0 4px" }}>発行済み {rcptIssued.length}枚（計 {yen(issuedSum)}）を取り消して、分け直しますか？</p>
                        <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 8px", lineHeight: 1.7 }}>取り消した領収書は台帳に「取消」として残り、番号は再利用されません。お渡し済みの領収書は回収してください。</p>
                        <input value={resplit.reason} maxLength={200} placeholder="理由（任意）" disabled={resplit.busy}
                          onChange={(e) => setResplit((v) => ({ ...v, reason: e.target.value }))} style={{ ...t.input, width: "100%" }} />
                        <div className="nox-actions" style={{ marginTop: 8 }}>
                          <button style={{ ...btnDark, opacity: resplit.busy ? 0.6 : 1 }} disabled={resplit.busy}
                            onClick={async () => {
                              setResplit((v) => ({ ...v, busy: true })); setRcptMsg(null);
                              const left: typeof rcptIssued = [];
                              let failed: string | null = null;
                              for (const r of rcptIssued) {
                                if (failed) { left.push(r); continue; }
                                const { error } = await supabase.rpc("receipt_issue_void", { p_issue_id: r.id, p_note: resplit.reason.trim() === "" ? null : resplit.reason.trim() });
                                if (error) { failed = error.message; left.push(r); }
                              }
                              setRcptIssued(left);
                              setResplit({ open: false, reason: "", busy: false });
                              if (!failed) openSplit(); // ★裁定320: 取消して分け直す の後は分割発行 UI を既定で開く
                              setRcptMsg(failed
                                ? `領収書の取消に失敗しました: ${isBillingLocked(failed) ? BILLING_LOCKED_MSG : failed.includes("forbidden") ? "権限がありません（店長以上）" : failed}`
                                : "領収書を取り消しました。金額を入れて発行し直せます");
                            }}>{resplit.busy ? "取消中…" : "取り消して分け直す"}</button>
                          <button style={btnLight} disabled={resplit.busy} onClick={() => setResplit({ open: false, reason: "", busy: false })}>やめる</button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
              </Fold>
            );
          })()}
          <button type="button" style={{ ...t.btnSecondary48, width: "100%" }} data-close-sheet="1"
            onClick={() => setCloseInfo(null)}>{/* ★裁定376: 副 48・シートに 1 つ */}
            閉じる
          </button>
        </Modal>
      )}
      {/* ★便 X-8-8: 領収書 QR の全画面表示（白背景・閉じる）。読み取り機／お客様のスマホに見せる用 */}
      {qrFull && (
        <div className="nox-qrfull" role="dialog" aria-modal="true" aria-label="領収書の確認用 QR" onClick={() => setQrFull(null)}>
          <div className="nox-qrfull-qr" dangerouslySetInnerHTML={{ __html: renderSVG(qrFull, { border: 2 }) }} />
          <button type="button" className="nox-qrfull-x" onClick={() => setQrFull(null)}>閉じる</button>
        </div>
      )}
      {/* ★0187（便 EXT・Agoora 確定 10/27 補遺）: 延長のご案内＝お客様に見せる全画面（大きな文字・税・サービス料・人数・丸め込み＝会計と同じ関数・内部情報なし・閉じるで戻る）。行をタップ→確認 1 回→check_extension_add(p_rule_id)。自動延長の店は表示だけ */}
      {extEstimateOpen && check && (/* ★便 B M-70: 見積のポップオーバー＝時間料金の枠と同じ部品 */
        <Modal onClose={() => setExtEstimateOpen(false)} maxWidth={520}>
          <h3 style={{ margin: "0 0 10px" }}>{EXT_ESTIMATE_TITLE}（セット {check.set_min}分・{timeMode === "auto" ? "自動延長" : "手動延長"}）</h3>
          <ExtEstimateTable cutoffHm={cutoffHm} patterns={extEstimatePatterns} startedAtMs={new Date(check.started_at).getTime()} units={check.time_per === "person" ? (check.people ?? 1) : 1} />
          {vipExtPerExt > 0 && <p style={{ ...t.sub, margin: "6px 0 0" }} data-vip-ext-note="popover">{vipExtStateOf(vipExtPerExt)}<HelpQ spot="check.vip_ext" /></p>}{/* ★332 */}
          <div className="nox-actions" style={{ marginTop: 10 }}><button type="button" style={btnLight} onClick={() => setExtEstimateOpen(false)}>閉じる</button></div>
        </Modal>
      )}
      {extGuide && check && (() => {
        const units = check.time_per === "person" ? (check.people ?? 1) : 1;
        const glA = lines.filter((l) => l.pay_group === "A"); const refA = referral?.burden === "customer" ? referral.amount : 0;
        const sA = dueSettingsOf(check, estStore, rules0175On(), paidFrozen);
        const canAdd = timeMode === "manual" && check.status === "open" && !aGate; // ★束 E（裁定583・0281）
        return (
          <div className="nox-extguide" role="dialog" aria-modal="true" aria-label="延長のご案内" data-ext-guide="1">
            <h2 className="nox-extguide-h">延長のご案内</h2>
            <p className="nox-extguide-sub">{units > 1 ? `${units}名さま・` : ""}税・サービス料込みの金額です{vipExtPerExt > 0 ? "（VIP 料金を含みます）" : ""}</p>{/* ★332 */}
            <div className="nox-extguide-rows">
              {extGuideRows.map(({ item, duration }) => { const price = extGuidePriceOf(glA, sA, refA, item.amount, units, vipExtPerExt /* ★332 */); return (
                <button key={item.rule_id} type="button" className="nox-extguide-row" data-ext-guide-row={duration} disabled={!canAdd} onClick={() => setExtGuideConfirm({ item, duration, price })}>
                  <span className="d">{extGuideLabelOf(duration)}</span><span className="p">{yen(price)}</span>
                </button>); })}
            </div>
            {!canAdd && <p className="nox-extguide-sub">{timeMode !== "manual" ? "延長は自動で加算されます" : "入金後は延長を追加できません"}</p>}
            {extGuideConfirm && (
              <div className="nox-extguide-confirm" role="alertdialog" aria-label="延長の確認">
                <p>{extGuideLabelOf(extGuideConfirm.duration)} {yen(extGuideConfirm.price)} を追加しますか？</p>
                <div className="nox-actions">
                  <button type="button" className="nox-extguide-x" onClick={() => setExtGuideConfirm(null)}>やめる</button>
                  <button type="button" className="nox-extguide-ok" data-ext-guide-ok="1" onClick={() => { const id = extGuideConfirm.item.rule_id; setExtGuideConfirm(null); setExtGuide(false); void addExtension(id, "time"); }}>追加する</button>
                </div>
              </div>
            )}
            <div className="nox-actions"><button type="button" className="nox-extguide-x" data-ext-guide-close="1" onClick={() => { setExtGuideConfirm(null); setExtGuide(false); }}>閉じる</button></div>
          </div>
        ); })()}
      {/* R2-c: 正式領収書の印字実体（画面非表示・印刷時のみ＝.nox-print-only。白地黒字は帳票専用）。
          発行済み（rcptIssued）を1枚=1ページで印字。R-番号・発行日＋取引日併記（R2-12）・
          適格請求書事項（登録番号・内税10%＝ePOS 既在項目と同型）・公開 URL の QR。 */}
      {/* ★便 GV-C C-13: 印字実体は共用部品（/receipts の行ごとの印刷と同じ） */}
      {closeInfo && rcptIssued.length > 0 && <ReceiptPrintSheet items={rcptIssued} storeName={storeName} invoiceRegNo={regNoForCheckOf(invoiceRegNo, invoiceRegOn, closeBizDay)} />}{/* ★119（決めの問い 119-1＝はい）: 会計の営業日が店のインボイス登録日より前なら番号を出さない（receipt_issue と同じ判定） */}
      {tab === "history" && castLevel === null ? (
        /* ★便 5（A-6）: 前はフロアの下にあった箱。領収書の窓（closeInfo）はこの外＝ここから押しても出る（A-8） */
        <ClosedChecksPanel storeId={storeId} seats={seats} casts={casts} isManagerUp={isManagerUp} refreshKey={closeInfo ? 1 : 0} /* ★過去の伝票: キャストで絞る・指名の名前（casts は今の読みのまま＝在籍中の人だけ） */
          onReceipt={(id, total, day) => void reopenReceipt(id, total, day)}
          onVoided={() => void loadOpenMap()} />
      ) : tab === "keep" && !orderOnly ? (
        /* A2（裁定8）: ボトルキープ。★0231（相談役 11/27 12:10）: 段階 1 はキープを登録しない＝出さない */
        <BottleKeepPanel storeId={storeId} products={products} limited={!keepsAll} edit={keepEditLevelOf({ isManagerUp, canRegister: castLevel === null, canCrm: keepsAll, on: mig0360On() })} />
      ) : check ? (
      /* ── 伝票ビュー（全面）── */
      <div className="nox-checkview">
        {/* backbar（sticky）＝「← フロア」は既存 closeDetail の再利用（新規ロジックなし）＋卓名・滞在・合計 */}
        <div className="nox-regsticky" data-regsticky="1">{/* ★裁定367（GV-15〜18・便 GV-A）: 伝票の操作バー（卓名・人数・延長・合計・伝票取消・合算）＋セグメントの 2 段を sticky（上部ヘッダーが流れた後は最上部に張り付く・背景は不透明） */}
        <div className="nox-backbar nox-backbar--head">{/* ★tabs_1209 案 A: 上に残す 1 段目＝← フロア・卓名・お客様・席種・税・区分・指名・開卓した人・合計（合計は 2 段目から移した） */}
          <button type="button" className="nox-backbtn" onClick={() => void closeDetail()}>← フロア</button>
          <span className="t">{seats.find((s) => s.id === check.seat_id)?.name}</span>
          {/* ★便 S（S-5）: 卓名の直後＝伝票の最初のお客様（併存）を太字「やまだ様」・2 人目以降「やまだ様 ＋1」・未登録は出さない（「フリー」は指名の有無の印＝別物）。
              押すと「指名・席」の顧客の節へ（付け替えはそこ）。390px では卓名の次の行に落ちる（globals.css .nox-backbar .cust） */}
          {custNames.size > 0 && (
            <button type="button" className="cust" data-check-cust-head="1" title="お客様（指名・席の顧客の節へ）"
              onClick={() => { setDtab("nom"); window.setTimeout(() => document.getElementById("check-customers")?.scrollIntoView({ behavior: "smooth", block: "start" }), 60); }}>
              {checkCustHeadOf([...custNames.values()])}
            </button>
          )}
          {/* E8-1 #11: 席種バッジ（モック seatbadge・seats.kind は取得済み） */}
          {(() => {
            const seat = seats.find((s) => s.id === check.seat_id);
            return seat ? <SeatKindTag kind={seat.kind} /> : null; /* ★v2（Agoora 12/1 19:26）: 伝票の上の帯の席種も同じ札（前は t.tag の灰色の札）・席種 null は床と同じく「卓」・床に無い席は出さない */
          })()}
          {/* ★116-UI（O2）: 開栓時凍結の料金区分名（checks.category_name・区分なし開栓は null＝非表示） */}
          {check && <span style={{ ...t.tag, color: "var(--sub)", borderColor: "var(--line2)" }} data-tax-mode={exclTax ? "excluded" : "included"}>{exclTax ? "外税" : "内税"}</span>}{/* ★便 X13-G W-15 ⑤: どちらの店か常に出す */}
          {check.category_name && (
            <span style={{ ...t.tag, color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" }}>
              {check.category_name}
            </span>
          )}
          {/* ★便 P173（裁定389）: 操作者（開卓した membership）＝キャストのレジ運用の記録 */}
          {openedBy && <span style={{ fontSize: 14, color: "var(--sub)" }} data-opened-by="1">開卓: {openedBy.name}{openedBy.role === "cast" ? "（キャスト）" : ""}</span>}
          {headPaid > 0 && !payRefreshing
            ? <span className="total num rest" data-head-rest={headRem}><small>残り</small>{yen(headRem)}<em className="sub">合計 {yen(sumDue)}・入金済み {yen(headPaid)}</em></span>
            : <span className={`total num${headUnpaid ? " unpaid" : ""}`} data-head-total="1"><small>合計</small>{yen(check.total)}</span>}{/* ★見やすさ 1（4）: 入金がある伝票は「残り」を特大（赤）・下に合計と入金済み（先払いの時も「残り」＝見-12）。入金 0 は今のまま合計 */}
        </div>
        {/* 段R2: 3タブ（planA .dtabs）。★キー・ラベル・切替ハンドラは不変＝収容先だけを変えた。
            ★裁定360（GV-8・便 GV-A）: 3 分割セグメント（等幅・高さ 1.5 倍・アイコン・選択中 金塗り・会計は右端で主ボタン色）＝伝票上部に sticky（裁定367 の器） */}
        {(() => { /* ★門 7（相談役 12/11 19:55・20:10）: 頭の段の下に、本指名 → 場内 → 着卓の行（名簿＝「指名・席」のタブと同じ読み・同伴の行は作らない・人のいない行は出さない・押すと「指名・席」のタブ） */
          const rows = headCastRowsOf(Object.keys(nomWeights).filter((id) => seatedIds.has(id)), nomKinds, castName);
          if (rows.length === 0) return null;
          const max = headCastMaxUnitsOf(headVw);
          return (
            <div className="nox-headcasts" data-head-casts="1">
              {rows.map((r) => (
                <button key={r.kind} type="button" className="nox-headcasts-row" data-head-cast-row={r.kind} title="指名・席のタブを開く" onClick={() => setDtab("nom")}>{(() => { const pt = headCastPartsOf(r, max); return (<><span className="nox-headcasts-kind" data-head-cast-kind={r.kind}>{pt.label}</span><span className="nox-headcasts-names">{pt.names}</span></>); })() /* ★門 8（相談役 12/12 19:10・19:20 の 4）: 種類の字は札・名前と間を空ける・ほか N の数え方は headCastLineOf のまま */}</button>
              ))}
            </div>
          );
        })()}
        <div className="nox-dtabs nox-dtabs--seg" data-dtabs-seg="1">
          {([["order", "注文"], ["nom", "指名・席"], ["pay", "会計"]] as const).filter(([k]) => !(k === "pay" && castLevel === 1)).map(([k, label]) => (/* ★裁定473: 注文のみのキャストに会計タブは出さない */
            <button key={k} type="button" className={`${dtab === k ? "on" : ""}${k === "pay" ? " pay" : ""}`} onClick={() => { dtabTopRef.current = true; setDtab(k); }}>{DTAB_ICON[k]}{label}</button>
          ))}
        </div>
        {/* ★見やすさ 1（4・見-11 案 a＝Agoora 12/17「無くしていいよ」）: 会計のタブの上に貼りついていた「請求／入金済み／残額」の 1 行は無くした（同じ数は伝票の頭の 2 行で見る） */}
        </div>{/* /nox-regsticky */}
        <div data-dtab-top="1" aria-hidden="true" style={{ height: 0 }} />{/* ★便 A の l（相談役 12/19 15:38）: タブを押して切り替えた時に、帯のすぐ下へ出す所（帯の後ろ＝タブの中身の一番上） */}
        <div className="nox-backbar nox-backbar--ops">{/* ★tabs_1209 案 A: タブの下＝人数・時間の札・先払いの帯・延長・その他の操作（流れる・字と条件は前のまま） */}
          {/* E8-1 #9（mig0090）: 人数±カウンタ。入金後はサーバ拒否＝ボタンも無効化して意図を明示 */}
          {check.status === "open" && orderOnly && (/* ★0231（相談役 11/27 12:10）: 段階 1 は人数を見せるだけ */
            <span className="num" data-order-only-people="1" style={{ fontSize: 14, fontWeight: 700 }}>{check.people != null ? `${check.people}名` : "—名"}</span>
          )}
          {check.status === "open" && !orderOnly && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <button type="button" style={{ ...btnLight, padding: "2px 9px", fontWeight: 800 }}
                disabled={peopleBusy || aGate || (check.people ?? 0) <= 1}
                onClick={() => void setPeopleN(Math.max(1, (check.people ?? 1) - 1))}
                aria-label="人数を減らす">−</button>
              <span className="num" style={{ fontSize: 14, fontWeight: 700, minWidth: 34, textAlign: "center" }}>
                {check.people != null ? `${check.people}名` : "—名"}
              </span>
              <button type="button" style={{ ...btnLight, padding: "2px 9px", fontWeight: 800 }}
                disabled={peopleBusy || aGate}
                onClick={() => void setPeopleN((check.people ?? 0) + 1)}
                aria-label="人数を増やす">＋</button>
            </span>
          )}
          {peoplePaidNoteShownOf({ open: check.status === "open", orderOnly, aGate }) && (/* ★門 8（相談役 12/12 19:20 の 1）: 入金の後で「＋」「−」が押せない時だけ、訳を小さく */
            <span data-people-paid-note="1" style={{ flexBasis: "100%", fontSize: 14, color: "var(--sub)", lineHeight: 1.5 }}>{PEOPLE_PAID_NOTE}</span>
          )}
          {mig0285On() && check.status === "open" && (() => { /* ★束 E-2（0285・S4）: 時刻を過ぎた先払いの帯（記録ごと・卓の全員） */
            const od = overstayDueOf(leaves, check.end_at, check.end_settled_at, nowMs);
            const rows: { key: string; leaveId: string | null; hm: string; n: number; group: string | null; table: boolean }[] = [
              ...od.leaves.map((l) => ({ key: l.id, leaveId: l.id, hm: hhmmOf(new Date(l.paid_until!).getTime()), n: l.n, group: l.pay_group, table: false })),
              ...(od.table ? [{ key: "table", leaveId: null, hm: hhmmOf(new Date(check.end_at!).getTime()), n: check.people ?? 1, group: "A", table: true }] : [])];
            if (!rows.length) return null;
            return (
              <div data-overstay-banner="1" style={{ flexBasis: "100%", display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                {rows.map((r) => (
                  <div key={r.key} className="nox-inset" style={{ padding: "8px 10px", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", borderColor: "var(--warn)" }}>
                    <span style={{ fontWeight: 800 }}>{overstayBannerOf(r.hm)}</span>
                    {rows.length >= 2 && <span data-overstay-who={r.key} style={{ fontSize: 14, color: "var(--sub)" }}>{overstayWhoOf(r)}</span>}{/* ★束 E-2 版 2 の d */}
                    <button type="button" data-overstay-left={r.key} style={{ ...btnLight, padding: "2px 10px" }} onClick={async () => {
                      const { error } = await supabase.rpc("check_overstay_settle", { p_check_id: check.id, p_leave_id: r.leaveId });
                      if (error) { setMsg({ to: MSG_DETAIL, kind: "bad", text: e2ErrJa(error.message) ?? rpcErrJaCommon(error.message) }); return; }
                      await loadCheck(check.id);
                    }}>{OVERSTAY_LEFT}</button>
                    <button type="button" data-overstay-stayed={r.key} style={{ ...btnLight, padding: "2px 10px" }} onClick={() => setStay({ leaveId: r.leaveId, hm: r.hm, n: r.n, max: r.leaveId ? r.n : 50, until: ((u) => (u == null ? "" : hhmmOf(u)))(stayUntilInitOf({ table: r.leaveId == null, paidA: aGate, endAt: check.end_at, extMin: check.ext_min, startedAt: check.started_at, nowMs: Date.now() })), busy: false, msg: null })}>{OVERSTAY_STAYED}</button>{/* ★P 版 3（相談役の問い 2・3 の答え）: 入金の無い卓の全員は、初めの値＝先払いの時刻＋延長 n 回分のうち今より後の最初の時刻・延長の分が 0 か空／24 時間を超える時は空（ほかは今のまま「今」） */}
                  </div>
                ))}
              </div>
            );
          })()}
          {mig0281On() && leaves.length > 0 && <span className="nox-stpill" data-leave-count={leaves.reduce((a, x) => a + x.n, 0)} title={leaves.map((x) => `${hhmmOf(new Date(x.left_at).getTime())} ${x.n}名${x.mode === "share" ? "（会計" + x.pay_group + "）" : "（記録だけ）"}`).join("・")}>途中でお帰り {leaves.reduce((a, x) => a + x.n, 0)}名</span>}
          {/* ★便 P173（裁定386・0173）: セット終了後の人数変更＝セット料金は引き直さない（＋は店設定 join_mode＝合流セット行／延長のみ・−は不変） */}
          {check.set_frozen && <span className="nox-stpill" data-set-frozen="1">セット確定</span>}
          {check.status === "open" && (
            // ★裁定183（v12.1 R13）: 表記をモック「滞在92分」形式へ（値・計算は不変）
            <span className="stay">滞在<span className="num">{elapsedMin(check.started_at, nowMs)}</span>分</span>
          )}
          {/* レジ時間UX R2→R-A4（0089）: 時間ステータス常時表示＝両モード共通（凍結スナップは manual 店も
              保持済み）。凍結スナップ＋nowMs tick のクライアント計算＝表示専用・権威はサーバ。超過は --bad。 */}
          {check.status === "open" && (() => {
            const fvb = mig0210On() ? firstVisitBadgeOf({ firstVisit: check.first_visit, timeEnd: check.time_end, startedAtMs: new Date(check.started_at).getTime(), nowMs, setMin: check.set_min }) : null;
            if (fvb) return ( // ★0210（起票140）: 伝票の中も同じ札・時間で終わりの卓は店長以上が「延長に切り替える」
              <span className="stay" data-first-visit-badge={fvb.tone} style={fvToneStyle(fvb.tone)}>
                {fvb.label}
                {canSwitchToExtendOf(check.time_end, isManagerUp) && (
                  <button type="button" style={{ ...btnLight, marginLeft: 8, fontSize: 14.5 }} data-first-visit-switch="1" onClick={() => void switchToExtend()}>延長に切り替える</button>
                )}
              </span>
            );
            const pb = mig0285On() ? prepayBadgeOf({ endAt: check.end_at, endSettledAt: check.end_settled_at, paidA: aGate, nowMs }) : null;
            if (pb) return <span className="stay" data-prepay-badge={pb.kind} style={prepayToneStyle(pb.tone)}>{pb.label}</span>; // ★P（12/9）: 先払いの卓は卓一覧と同じ札（「延長 N 回目（次 HH:MM）」を出さない＝先払いの時刻で自動延長は止まる・入金の後も時刻が見える）
            const ts = timeStatusOf(new Date(check.started_at).getTime(), nowMs, check.set_min, check.ext_min);
            const next = new Date(ts.nextAtMs).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
            return ts.inSet ? (
              <span className="stay">セット中 残り <span className="num">{ts.remainMin}</span> 分</span>
            ) : (
              <span className="stay" style={{ color: "var(--bad)", fontWeight: 700 }}>
                延長 <span className="num">{ts.blocks}</span> 回目（次 {next}）
              </span>
            );
          })()}
          {/* ★便 X-8-7 (a)（裁定306 の型）: 2 段目＝延長／合計／伝票取消（／合算）。PC は display: contents＝従来の 1 行の並びのまま・≤899px は 100% 幅の 1 段（横はみ出し 0） */}
          <div className="nox-backbar-row2">
          {/* ★便 P173（裁定385 追補・0173）: 自動延長の店＝既定パターンを自動適用（選択は出さない）・切替は「延長パターン ▾」（snap 2 件以上）＝check_set_ext_rule（確定ブロックの差額引き直し） */}
          {extBtn.extend && !orderOnly && timeMode === "auto" && check.status === "open" && !aGate /* ★束 E（裁定583・0281） ★#41（0234 と組）: 入金の後は出さない＝関数も 'has payments' で断る（手動の店の延長ボタン・時間料金の反映と同じ） */ && (check.ext_menu_snap?.length ?? 0) >= 2 && (() => { /* ★0231（相談役 11/27 12:10）: 段階 1 は延長パターンを出さない */
            const menu = check.ext_menu_snap ?? [];
            const cur = rules0175On() ? extCurrentOf(menu, (check as { ext_rule_id?: string | null }).ext_rule_id ?? null, check.ext_min, check.ext_fee) : menu.find((m) => m.duration_min === check.ext_min && m.amount === check.ext_fee); // ★連続便 3 追補 P-10: 選択中＝checks.ext_rule_id（0175 v2 ★23）
            return (
              <span style={{ position: "relative", display: "inline-flex" }} data-ext-pattern="1">
                <button type="button" style={{ ...btnLight, opacity: extRuleBusy ? 0.45 : 1 }} disabled={extRuleBusy} aria-expanded={extAutoMenu}
                  aria-label="延長パターン" /* ★字の便 2（伝票の画面）: title の説明は［？］NX-0452 へ */ /* ★EXT2 版 2（V2・U2・案） */
                  onClick={() => setExtAutoMenu((v) => !v)}>
                  延長パターン: {cur?.label ?? `${check.ext_min}分 ${yen(check.ext_fee)}`} ▾
                </button><HelpQ spot="check.ext_pattern" />
                {extAutoMenu && mig0224On() && (/* ★0224（裁定508（提案））: 延長パターンの数の上限なし＝8〜12 本でも選べる形（今の時間帯に合うもの→時間帯なし→ほかの時間帯・見出し・時間帯の表記・高さを抑えてスクロール） */
                  <span style={{ position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 30, display: "flex", flexDirection: "column", gap: 2, padding: 6,
                    background: "var(--card)", border: "1px solid var(--line2)", borderRadius: 9, boxShadow: "0 10px 30px rgba(0,0,0,.4)", minWidth: 220, ...EXT_PICKER_BOX_STYLE }} data-ext-picker="auto">
                    {extPickerRowsOf(menu as ExtPickItem[], bizClockOf(new Date(nowMs), cutoffHm).min, cur?.rule_id ?? null).map((row) => (
                      <Fragment key={row.item.rule_id}>
                        {row.heading && <span style={{ fontSize: 14, color: "var(--sub)", padding: "4px 6px 0" }} data-ext-group={row.group}>{row.heading}</span>}
                        <button type="button" style={{ ...btnLight, justifyContent: "flex-start", whiteSpace: "nowrap", fontWeight: row.current ? 900 : 600, opacity: row.group === "other" ? 0.7 : 1 }}
                          disabled={extRuleBusy || row.current}
                          onClick={() => { setExtAutoMenu(false); void setExtRule(row.item.rule_id); }}>
                          {row.item.label}{row.bandText ? `（${row.bandText}）` : ""}{row.item.is_default ? "（既定）" : ""}{row.current ? " ✓" : ""}
                        </button>
                      </Fragment>
                    ))}
                  </span>
                )}
                {extAutoMenu && !mig0224On() && (
                  <span style={{ position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 30, display: "flex", flexDirection: "column", gap: 2, padding: 6,
                    background: "var(--card)", border: "1px solid var(--line2)", borderRadius: 9, boxShadow: "0 10px 30px rgba(0,0,0,.4)", minWidth: 200 }}>
                    {menu.map((m) => (
                      <button key={m.rule_id} type="button" style={{ ...btnLight, justifyContent: "flex-start", whiteSpace: "nowrap", fontWeight: cur?.rule_id === m.rule_id ? 900 : 600 }}
                        disabled={extRuleBusy || cur?.rule_id === m.rule_id}
                        onClick={() => { setExtAutoMenu(false); void setExtRule(m.rule_id); }}>
                        {m.label}{m.is_default ? "（既定）" : ""}{cur?.rule_id === m.rule_id ? " ✓" : ""}
                      </button>
                    ))}
                  </span>
                )}
              </span>
            );
          })()}
          {/* ★起票#48（裁定112 同乗）: manual 店の延長ボタンを backbar へ複製＝checks スナップ額の表示・
              check_extension_add 呼び（会計タブと同一経路）・入金後 disabled。会計タブ側カードは残置。
              ★#48b: 分割型＝本体は既定延長（現行）・「▾」は ext_menu_snap（開栓時凍結）の一覧から選択
              →check_extension_add(p_rule_id)。snap null または1種のみは▾非表示。disabled は両方に適用。 */}
          {extBtn.extend && !orderOnly && timeMode === "manual" && check.status === "open" && (() => { /* ★0231（相談役 11/27 12:10）: 段階 1 は延長を出さない */
            const extDisabled = aGate; // ★束 E（裁定583・0281）
            const menu = check.ext_menu_snap ?? [];
            const curExt = rules0175On() ? extCurrentOf(menu, (check as { ext_rule_id?: string | null }).ext_rule_id ?? null, check.ext_min, check.ext_fee) : null; // ★連続便 3 追補 P-10: パターン名の併記
            return (
              <span className={`nox-extsplit${menu.length >= 2 ? " two" : ""}`} style={{ position: "relative" }} data-ext-split="1">{/* ★見やすさ 1 の後半（10:36 の E）: 390 では ▾ の一覧を伝票の頭の幅いっぱいに（CSS）
                  ★見やすさ 2 の G（相談役 12/18 10:36・13:32＝見本_延長と保存_1218 の 延長_案）: 左＝1 行「延長 N 分 ¥…」＋下に小さく区分の名前（14）・右＝幅 64 の「変更 ▾」。押した時の動き（addExtension）と額の式は同じ */}
                <button type="button" className="nox-extsplit-main"
                  style={{ opacity: extDisabled ? 0.45 : 1 }}
                  disabled={extDisabled}
                  title={extDisabled ? "入金後は追加できません" : "延長料金を1回ぶん追加します"}
                  onClick={() => { setExtBarMenu(false); void addExtension(undefined, "bar"); }}>
                  <b className="num">延長 {check.ext_min} 分 {yen(check.ext_fee * (check.time_per === "person" ? (check.people ?? 1) : 1))}</b>
                  {curExt && menu.length >= 2 && <small>{curExt.label}</small>}
                </button>
                {menu.length >= 2 && (
                  <>
                    <button type="button" className="nox-extsplit-chg" aria-label="延長メニューから選ぶ" aria-expanded={extBarMenu}
                      style={{ opacity: extDisabled ? 0.45 : 1 }}
                      disabled={extDisabled}
                      onClick={() => setExtBarMenu((v) => !v)}>変更<span aria-hidden="true">▾</span></button>
                    {extBarMenu && mig0224On() && (/* ★0224（裁定508（提案））: 手動の店の ▾ も同じ並び（今の時間帯→時間帯なし→ほか）・見出し・時間帯・スクロール */
                      <span style={{ position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 30,
                        display: "flex", flexDirection: "column", gap: 2, padding: 6,
                        background: "var(--card)", border: "1px solid var(--line2)", borderRadius: 9,
                        boxShadow: "0 10px 30px rgba(0,0,0,.4)", minWidth: 200, ...EXT_PICKER_BOX_STYLE }} data-ext-picker="bar">
                        {extPickerRowsOf(menu as ExtPickItem[], bizClockOf(new Date(nowMs), cutoffHm).min, curExt?.rule_id ?? null).map((row) => (
                          <Fragment key={row.item.rule_id}>
                            {row.heading && <span style={{ fontSize: 14, color: "var(--sub)", padding: "4px 6px 0" }} data-ext-group={row.group}>{row.heading}</span>}
                            <button type="button" style={{ ...btnLight, justifyContent: "flex-start", whiteSpace: "nowrap", opacity: row.group === "other" ? 0.7 : 1 }}
                              onClick={() => { setExtBarMenu(false); void addExtension(row.item.rule_id, "bar"); }}>
                              {row.item.label}{row.bandText ? `（${row.bandText}）` : ""}{row.item.is_default ? "（既定）" : ""}
                            </button>
                          </Fragment>
                        ))}
                      </span>
                    )}
                    {extBarMenu && !mig0224On() && (
                      <span style={{ position: "absolute", top: "100%", right: 0, marginTop: 4, zIndex: 30,
                        display: "flex", flexDirection: "column", gap: 2, padding: 6,
                        background: "var(--card)", border: "1px solid var(--line2)", borderRadius: 9,
                        boxShadow: "0 10px 30px rgba(0,0,0,.4)", minWidth: 180 }}>
                        {menu.map((m) => (
                          <button key={m.rule_id} type="button" style={{ ...btnLight, justifyContent: "flex-start", whiteSpace: "nowrap" }}
                            onClick={() => { setExtBarMenu(false); void addExtension(m.rule_id, "bar"); }}>
                            {m.label}{m.is_default ? "（既定）" : ""}{/* ★便 P173（裁定385） */}
                          </button>
                        ))}
                      </span>
                    )}
                  </>
                )}
              </span>
            );
          })()}
          <details key={`more-${check.id}-${dtab}`} className="nox-moreops" data-more-ops="1">{/* ★tabs_1209 案 A（Agoora 12/9「推奨で」）: その他の操作＝先払い（◯時で終わり）・途中で帰る・見積・延長のご案内・合算・伝票取消（赤は一番下）。中の字・条件・押した時の動きは前のまま＝器だけ。中のボタンを押すと閉じる（窓が開く前に畳む）・タブを替える／別の伝票を開くと閉じた形で出直す（key） */}
            <summary>その他の操作 ▾</summary>
            <div className="nox-moreops-list" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); }}>
          {mig0285On() && check.status === "open" && !orderOnly && !aGate && (/* ★束 E-2（0284・0285・S3）: 卓の全員の「◯時で終わり」（会計 A に入金の前だけ） */
            <button type="button" style={{ ...btnLight, padding: "2px 10px", fontWeight: 700, whiteSpace: "nowrap" }} data-end-open="1"
              onClick={() => setEndEdit({ time: check.end_at ? hhmmOf(new Date(check.end_at).getTime()) : hhmmOf(Date.now() + 60 * 60_000), busy: false, msg: null })}>{check.end_at ? `先払い ${hhmmOf(new Date(check.end_at).getTime())}まで` : "先払い"}{/* ★12/9（Agoora「先払いでいい」）: 「◯時で終わり」→「先払い」・時刻を決めた後は「先払い HH:MMまで」 */}</button>
          )}
          {mig0281On() && check.status === "open" && !orderOnly && (check.people ?? 0) >= 2 && !aGate && (/* ★束 E（裁定583・0281）: 卓の「途中で帰る」の入口 */
            <button type="button" style={{ ...btnLight, padding: "2px 10px", fontWeight: 700, whiteSpace: "nowrap" }} data-leave-open="1"
              disabled={leaveBusy} onClick={() => { setLeaveN(1); setLeaveTime(hhmmOf(mig0284On() ? Math.max(Date.now(), new Date(check.started_at).getTime()) : Date.now())); setLeaveMsg(null); setLeaveOpen(true); }}>{LEAVE_BTN_LABEL}</button>
          )}
          {extBtn.extend && extEstimatePatterns.length > 0 && (/* ★便 B M-70: 見積＝延長 1〜3 回後の合計（注文・指名・席タブからも同じ表をポップオーバー） */
            <button type="button" style={btnLight} data-ext-estimate-open="1" onClick={() => setExtEstimateOpen(true)}>見積</button>
          )}
          {extBtn.extend && !orderOnly && mig0187On() && check.status === "open" && extGuideRows.length > 0 && (/* ★0187（便 EXT）: 延長のご案内（お客様向け全画面）＝延長パターンがある店だけ・★0231（相談役 11/27 12:10）: 段階 1 は出さない */
            <button type="button" style={btnLight} data-ext-guide-open="1" onClick={() => { setExtGuideConfirm(null); setExtGuide(true); }}>延長のご案内</button>
          )}
          {/* ★C層③（設計書 v1 §4 面 b）: 合算＝open 伝票同士（into を同店の open 伝票から選ぶ・理由必須）。flag off＝導線不在。
              owner∨manager のみ（RPC も同じ判定＝二重）。締め済み日は関所で拒否されるためボタンも出さない */}
          {reopenFlag && isManagerUp && check.status === "open" && !dayClosed && (
            <button onClick={() => { setMergeInto(""); setMergeReason(""); setMergeErr(null); setMergeModal(true); }} style={btnLight}>合算</button>
          )}
          {/* void は manager 以上のみ表示（RPC 側でも owner/manager を強制＝二重） */}
          {isManagerUp && (
            <button onClick={() => { setVoidReason(""); setVoidChip(null); setVoidModal(true); }} data-void-open="1" /* ★見やすさ 1 の後半（10:37 の F）: いちばん下に少し離す・赤い枠（CSS） */
              style={{ ...btnLight, color: "var(--bad)", border: "1px solid var(--bad)" }}>
              伝票取消
            </button>
          )}
            </div>
          </details>
          </div>
        </div>
        {/* ★便 S（S-5）: 旧 W-3 の「K様 ほか n 名」の行は上段（卓名の直後）へ統合＝ここには出さない */}
        {peopleMsg && <Toast msg={peopleMsg} style={{ margin: "6px 0 0" }} />}
        {/* E8-1c: 人数±の注記（person 制のみ＝table 制は人数が料金に効かないため出さない・嘘をつかない）。
            ★R2-b（mig0097/0097b・裁定 R2-6/R2-7b）: auto 店も時点起算になった＝確定済み延長ブロックは
              変更時点の人数で凍結・進行中ブロックとセット料金のみ現人数で再計算＝文言を実装に追随。
            manual 店=set 行のみ即時追随・押下済み延長行は凍結（0089/0090 設計）＝従来文言のまま。 */}
        {/* ★裁定367: 人数変更の注記 2 本（person 制の auto／manual 文言）は削除＝開卓モーダルの人数脇に「延長は追加時点の人数で確定」1 行だけ */}

        {/* R-1a（裁定61）: 描画点＝伝票詳細ビュー。旧実装は msg の描画点が入金モーダルとフロアにしか無く、
            指名の保存・割引/無料の適用と申請・承認/却下の文言が state に入るだけで**画面に出なかった**。
            3タブの外（backbar 直下）に置く＝どのタブから出た文言でも必ず見える。 */}
        {/* ★C層③: 締め済み営業日＝操作を先回りで止める表示（各ボタンは dayBlocked／commitLine で中止・RPC の関所が本体） */}
        {dayClosed && (
          <p style={{ ...t.alert, margin: "8px 0 0" }}>
            この営業日は締め済みです。伝票の操作（明細・入金・取消・席・時間・人数）はできません。
            訂正するには日報画面で締めを解除してください（解除中は操作できます・再締めで再集計）。
          </p>
        )}
        {msg?.to === MSG_DETAIL && (
          <Message kind={msg.kind === "ok" ? "success" : "error"}>{msg.parts ? <NoteParts text={msg.text} /> : msg.text}</Message>
        )}{/* ★裁定281（便 AB） */}


        {/* planB .checkcols＝左 1.4fr（操作）／右 1fr（明細・会計）。★各カードの dtab 条件は 1文字も変えていない。
            指名・席タブは右カラムに出るカードが無いため split を付けない＝空列を作らない（v2R の grid 教訓）。 */}
        {/* ★M-136（2026-11-10 Agoora 指摘）: 会計タブの先頭＝請求額・入金済み・残額＋「入金へ進む」（主）・「会計を分ける」（副）。明細の調整（カスタム明細・割引）は下の折りたたみ */}
        {dtab === "pay" && (() => {
          const paidSum = groupInfo.reduce((a, gi) => a + gi.paid, 0);
          const remSum = groupInfo.reduce((a, gi) => a + Math.max(0, gi.remaining), 0);
          return (
          <div className="nox-cardtop nox-payhead" style={card} data-pay-head="1">
            {paidSum > 0 && !payRefreshing ? (<>{/* ★見やすさ 1（4）: 入金がある時＝上の 2 行が請求額と入金済み・いちばん大きい数は「残り」（赤）。会計を分けた伝票は頭の数が和・ボタンは選んでいる会計の残り */}
              <div className="nox-payhead-amt part"><span className="l">請求額</span><span className="num v" data-pay-head-due={sumDue}>{yen(sumDue)}</span></div>
              <div className="nox-payhead-amt part"><span className="l">入金済み</span><span className="num v" data-pay-head-paid={paidSum}>{yen(paidSum)}</span></div>
              <div className={`nox-payhead-amt rest${remSum > 0 ? "" : " zero"}`}><span className="l">残り</span><span className="num v" data-pay-head-rest={remSum}>{yen(remSum)}</span></div>
            </>) : (
            <div className="nox-payhead-amt"><span className="l">請求額</span><span className="num v" data-pay-head-due={sumDue}>{yen(sumDue)}</span></div>
            )}
            {!(paidSum > 0 && !payRefreshing) && <div className="nox-payhead-sub num">入金済み {payRefreshing ? PAY_REFRESHING_JA : yen(paidSum)}<span aria-hidden="true">・</span>残額 <b style={{ color: payRefreshing ? "var(--sub)" : remSum > 0 ? "var(--bad)" : "var(--ok)" }} data-pay-head-rem={remSum}>{payRefreshing ? PAY_REFRESHING_JA : yen(remSum)}</b></div>}{/* ★見やすさ 1（4）: 入金がある時は上の 3 行で出す＝同じ数を 2 回出さない */}
          {!allCovered && (
            <div data-pay-step="1" style={{ display: "grid", gap: 8, margin: "10px 0 8px" }}>
              {(() => {
                /* ★U（相談役 12/18 13:48・13:58＝案ア）: 会計を分けた伝票は、会計ごとの行（左に会計の色・済み＝緑の字だけ・残り＝赤の 18 の太字と［残り ¥N を入金（会計X）］）。
                   選ぶ会計＝今の payGroup に残りがあればそれ・無ければ残りがある会計の先頭（開いた時・1 つ入金し終えた時）。押せない「残り ¥0 を入金」は出さない。
                   分けていない伝票は今のまま（1 つのボタン・入金が無ければ「入金へ進む」）。数は groupInfo の due・paid・remaining のまま（式は触らない） */
                const curG = payGroup || "A";
                const firstRestG = groupChoices.find((g) => (groupInfo.find((x) => x.g === g)?.remaining ?? 0) > 0) ?? null;
                const selG = splitOn && (groupInfo.find((x) => x.g === curG)?.remaining ?? 0) <= 0 && firstRestG ? firstRestG : curG;
                const rowsG = splitOn ? groupChoices : [selG];
                return rowsG.map((g) => {
                const gi = groupInfo.find((x) => x.g === g);
                const remaining = gi?.remaining ?? 0;
                const btn = (!splitOn || remaining > 0) && (
                  <button type="button" style={splitOn ? undefined : t.btnPrimary56} className={splitOn ? "nox-paygrp-pay num" : undefined} data-pay-next="1" disabled={check.status !== "open" || remaining <= 0}
                    onClick={() => { setPayGroup(g); setPrepay(null); setPayAmount(remaining); setPayCardGross(null); setPaySplitN(null); setPayTendered(""); setPayDetail(""); payIdemRef.current = null; /* ★#173: 窓を開くたびに新しいキー */ setPayModal(true); }}>
                    {splitOn ? `残り ${yen(remaining)} を入金（会計${g}）` : (gi?.paid ?? 0) > 0 ? `残り ${yen(remaining)} を入金` : "入金へ進む"}{/* ★見やすさ 1（4）: 入金がある会計は「残り ¥ を入金」・★U: 分けた伝票はどの会計も「残り ¥N を入金（会計X）」 */}
                  </button>
                );
                if (!splitOn) return <Fragment key={g}>{btn}</Fragment>;
                const lineless = !gi; // 「会計を分ける」で作った明細の無い会計
                return (
                  <div key={g} className={`nox-paygrp${g === selG ? " sel" : ""}`} data-pay-grp={g} data-pay-grp-rest={remaining} style={{ ["--grp" as string]: t.payGroupColorOf(g) }}
                    role="button" tabIndex={0} aria-pressed={g === selG} onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; setPayGroup(g); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPayGroup(g); } }}>
                    <span className="nm">会計{g}{gi && <small className="num">請求 {yen(gi.due)}{gi.paid > 0 && remaining > 0 ? `・入金済み ${yen(gi.paid)}` : ""}</small>}</span>
                    {lineless ? <span className="st none">明細がまだありません</span>
                      : remaining > 0 ? <span className="st rest num">残り {yen(remaining)}</span>
                      : <span className="st ok num">{yen(gi.due)}　入金済み ✓</span>}
                    {btn}
                    {lineless && groupRemovableOf(g, lines, payments) && <button type="button" className="nox-paygrp-x" data-pay-grp-x={g} aria-label={`会計${g}を消す`} title={`会計${g}を消す`} disabled={check.status !== "open"} onClick={() => removeSplitGroup(g)}>{GROUP_REMOVE_LABEL}</button>}{/* ★便 E（夜の 7 の 1）: 空の会計だけ */}
                  </div>
                );
                });
              })()}
              <div style={t.btnRow48}>
                <button type="button" style={splitOn ? undefined : t.btnSecondary48} className={splitOn ? "nox-paygrp-split" : undefined} data-pay-split="1" disabled={groupChoices.length >= GROUP_MAX}
                  onClick={() => addSplitGroup(setPayGroup)}>{GROUP_ADD_LABEL}</button>{groupChoices.length >= GROUP_MAX && <p className="nox-grp-max" data-grp-max="pay">{GROUP_MAX_NOTE}</p>}{/* ★便 E（夜の 7 の 1）: 字は 4 つの入口で「＋ 会計を増やす」 */}{/* ★U（案ア）: 会計を分けるは 1 つ（前は上の切り替えの横にも「＋会計を分ける」があった） */}
              </div>
            </div>
          )}
            {allCovered && <p className={closeOverstayBlock ? "nox-payhead-done nox-payhead-done--wait" : "nox-payhead-done"} data-pay-head-done="1" data-pay-head-wait={closeOverstayBlock ? "1" : undefined}>{closeOverstayBlock ? <NoteParts text={PAY_DONE_WAIT_NOTE} /> : PAY_DONE_NOTE}<button type="button" onClick={closeCheck} disabled={!allCovered || closeOverstayBlock} title={closeOverstayBlock ? CLOSE_BLOCK_OVERSTAY_JA : undefined} style={{ ...t.btnGold, marginLeft: 10, padding: "6px 14px", minHeight: 40 }} data-pay-close-head="1">会計を完了</button></p>/* ★2026-11-13（相談役 A）: 案内の所にも同じボタン・文は「入金は済んでいます。会計を完了してください。」 */}
          </div>
          );
        })()}
        <div className={dtab === "nom" ? "nox-checkcols" : "nox-checkcols split"}>
          <div>
        {dtab === "nom" && (<>
        {orderOnly && (/* ★0231（相談役 11/27 12:10）: 段階 1 は指名の名簿・席の操作を出さない（お客様とキープ出しは残す） */
          <div className="nox-cardtop" style={card} data-order-only-nom="1">
            <h3 style={t.cardTitle}>指名・席<HelpQ spot="open.nom_stage1" /></h3>{/* ★字の便 2: 段階 1 の案内は［？］NX-0424 へ */}
          </div>
        )}
        {!orderOnly && (<div className="nox-cardtop" style={card}>
          {/* ★0124（裁定111-4）: 「本指名料を付ける/場内指名料を付ける」ボタン行と対象選択（feeCast）を撤去＝
              課金は下の行の種別トグルからの派生1本。モック autocharge v1 の cardhead 文言に追随。 */}
          <h3 style={{ ...t.cardTitle, marginBottom: 10 }}>指名<HelpQ spot="check.nom_kind" /></h3>{/* ★字の便 2: 説明は［？］NX-0454 へ */}
          {/* ★B3 裁定209〜211（#64・R43）: 候補一覧に出勤中／接客中／打刻・ランク名（cast_ranks が読めたロールのみ） */}
          <CastPicker
            casts={casts} photoUrls={photoUrls} seatedIds={seatedIds} todayIds={todayIds}
            attendIds={attendIds} servingIds={servingIds} rankNames={rankNames} grouped shiftIds={shiftIds} lateIds={lateIds} outIds={outIds} lateEta={lateEta}
            selectedIds={seatedIds} badges={nomKindBadgesOf(nomKinds, seatedIds)} dense /* ★便 S（S-6 ①）: 名簿の人＝本／場内／フリーの印（名簿の種別・課金行に依らない） */
            chips chipSet="two" defaultChip="working" servingSeat={servingSeat} /* ★便 S（S-6 ①）: 一覧は常に出す・チップ＝出勤中（既定）／全員・他卓＝「着卓中（B2）」。旧 pickerDefaultChipOf は R34 帰属モーダル側に残す */
            onPick={(id) => {
              const on = nomWeights[id] !== undefined; // ★裁定110: 名簿＝キー存在
              // ★便 S（S-6 ②）: 離席済み（着席ログが閉じている）人を押す＝再着席（ended false）
              if (on && noms.some((n) => n.cast_id === id && n.ended_at)) { void setSeatEnded(id, false); return; }
              // ★裁定415（S-7）: 他卓に着いている人を押す＝指名かぶりのダイアログ（指名は必ず本指名で入れ・席だけ聞く）
              if (!on && servingIds.has(id)) { setNomConflict(id); return; }
              // ★0121（裁定107 段1-(3)）: 再タップ（選択解除）も課金行が残るキャストは拒否＝× と同じ関所
              if (on && castFeeLines(id).length > 0) {
                setFeeMsg({ to: FEE_SHIMEI, kind: "bad", text: "先に指名料を取り消してください" });
                return;
              }
              // ★0124（裁定111-3）: タップ＝名簿の増減も自動保存。
              //   解除＝× と同じ RPC 経路（removeShareCast＝0121 の関所込み）。
              if (on) { void removeShareCast(id); return; }
              addToRoster(id);
            }}
          />
          {nomPaidGate && check.status === "open" && (/* ★0315（門 10）: 先払いだけの時は出さない */
            <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "8px 0 0" }}>
              入金後は指名料・同伴料の変更はできません（％の調整のみ可能です）。
            </p>
          )}
          {/* R-1a: 描画点＝指名カード。to の一致だけで描画（旧: feeMsg を無条件描画していたため
              同伴料の文言までここに出ていた＝二重表示の片側） */}
          {feeMsg?.to === FEE_SHIMEI && (
            <p style={{ fontSize: 14, fontWeight: 700, margin: "8px 0 0", lineHeight: 1.7,
              color: feeMsg.kind === "ok" ? "var(--ok)" : "var(--danger-ink)" }}>
              {feeMsg.text}
            </p>
          )}
        </div>)}

        {/* ★X-13-1（便 X-13a）: 並び＝指名 → 席（フリー） → 指名の分配率 → 顧客 → 紹介 → 席 */}
        {/* R-2a-2（モック nox-register-pos `assignmentView` / renderShares）: 指名の分配率カード。
            旧 <details>「按分の重みを微調整」を独立カードへ。入力は **%**（1〜100 の整数）＝
            ratio_weight は integer の相対重みで分母は Σ なので、合計100 の % はそのまま重みとして
            check_set_nominations に渡せる（RPC・スキーマ非改変）。
            ★0121（裁定107）: 旧「free は weight=1 固定」は撤去＝全行に％入力。 */}
        {/* ★2026-11-17（N1・見せ方だけ）: 「席」と「指名の分配率」の 2 つの枠をやめ「この卓のキャスト」の 1 つの一覧に。本指名・場内・フリーを同じ形の行で出す。
            フリーの行＝分配率の欄なし・「分配に入りません」・着卓の時刻と「離席」をその行に。合計と「均等に分配」は一覧の下。計算・保存する値・RPC は不変（分配の対象＝nomSelected のまま）。 */}
        {!orderOnly && (<>{/* ★0231（相談役 11/27 12:10）: 段階 1 は「この卓のキャスト」（種別・同伴・分配・×・離席）を出さない */}
        {(nomSelected.length > 0 || seatRowsNow.length > 0) && (
          <div className="nox-cardtop" style={{ ...card, overflow: "visible" }} data-nom-cards="1" data-table-casts="1">{/* ★裁定359（GV-7・便 GV-A）: キャスト 1 人＝1 カード（写真・名前・ランク 左／区分の切替 右）・選択中は金塗り・左帯＝区分色（本＝金／場内＝青／フリー＝灰）・常時表示は合計バーと「均等に分配」だけ・3 注記は ⓘ に畳む・自動加算は区分ボタン下に「¥3,000」のみ・341 の切替確認は行内のまま見出し「<名前> → 本指名」・同伴チップと % は右端・行の高さは従来の半分以下 */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
              <h3 style={{ ...t.cardTitle, margin: 0 }}>この卓のキャスト</h3>
              <span data-nom-info="1"><HelpQ spot="check.nom_share" /></span>{/* ★字の便 2: ⓘ の 4 段落は［？］NX-0455 へ */}
              {/* モック seatbadge 相当＝合計バッジ（total===100 ? ok : bad）・分配の人が居るときだけ */}
              {nomSelected.length > 0 && <span style={{ ...t.tag, whiteSpace: "nowrap", marginLeft: "auto",
                color: nomTotalW === 100 ? "var(--ok)" : "var(--bad)",
                borderColor: "var(--line2)" }}>
                合計{nomTotalW}%
              </span>}
            </div>
            {nomSelected.length === 1 && <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 8px" }} data-nom-fixed="1">100%（固定）</p>}
            {/* ★0121（裁定107）: 旧「free は weight=1 固定」は RPC ごと撤去＝全行に％入力（種別と％は独立）。 */}
            {nomSelected.map((ca) => {
              // ★R-2b: 種別・同伴はキャスト行の属性（裁定100・同時成立可＝裁定86-④）。
              // ★0121（裁定107）: free の weight=1 固定を撤去＝全行に％入力（「均等」表示なし）。
              const kind = nomKinds[ca.id] ?? "free";
              const dohan = nomDohan[ca.id] ?? false;
              // ★0124（裁定111）: 種別・同伴の変更＝課金が動く操作＝入金後・close 後は不可（％編集は可）。
              const lockDerive = feeBusy || check.status !== "open" || nomPaidGate; // ★0315（門 10）: 先払い（leave_id あり）は数えない
              // ★0124（裁定111-4）: 「¥N 自動加算」補助表示＝伝票に実際に書かれた行の凍結値のみ
              //   （マスタからのクライアント再計算はしない＝裁定61-2）。手動取消済みなら出ない＝復活もしない。
              const shimeiLine = lines.find((l) => l.cast_id === ca.id
                && l.fee_kind === (kind === "hon" ? "hon_shimei" : "jonai_shimei"));
              const dohanLine = lines.find((l) => l.cast_id === ca.id && l.fee_kind === "dohan");
              const nomRow = noms.find((n) => n.cast_id === ca.id);
              const preN = nomRow?.kind_changed_at
                ? lines.filter((l) => l.product_id && (l.kind === "drink" || l.kind === "champ" || l.kind === "bottle") && !!l.created_at && l.created_at < nomRow.kind_changed_at!).length
                : 0;
              return (
              <div key={ca.id} className="nox-nomcard" data-kind={kind} data-dohan={dohan ? "1" : undefined}>
                <CastAvatar name={ca.name} url={photoUrls.get(ca.id)} variant="flat" size={36} />
                <div className="nm">
                  <b>{ca.name}</b>
                  {/* ★B3 裁定210（#64 指名カード）: ランク名＝読めた id だけ（モック 163 行「あべ｜エース」） */}
                  {rankNames.get(ca.id) && <span className="rk">{rankNames.get(ca.id)}</span>}
                  {/* ★裁定415（S-7）: 他卓に着卓中の小さな印（指名かぶり＝着卓情報は消さない） */}
                  {servingMarkOf(servingSeat.get(ca.id)) && <span className="rk" data-nom-serving={ca.id} title={servingMarkOf(servingSeat.get(ca.id)) ?? undefined} style={{ color: "var(--gold2)", display: "block", maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{servingMarkOf(servingSeat.get(ca.id))}</span>}{/* ★便 M5 M-48: 長い卓名は省略記号＋title */}
                  {/* ★裁定110 A2-(5): 0% 行＝按分なし（本数は種別どおり計上・金額の取り分だけ 0） */}
                  {(nomWeights[ca.id] ?? 0) === 0 && <span className="rk">按分なし</span>}
                </div>
                <div className="kind">
                  <span className="nox-seg gold" style={{ display: "inline-flex" }}>
                    {([["hon", "本"], ["jonai", "場内"], ["free", "フリー"]] as const).map(([v, l]) => (
                      <button key={v} type="button" className={kind === v ? "on" : ""} disabled={lockDerive}
                        style={{ fontWeight: 700, fontSize: 14, padding: "5px 9px" }}
                        onClick={() => {
                          if (v === kind) return;
                          // ★0124（裁定111-1）: 本/場内→フリーは課金行の取消を伴う＝確認してから保存
                          if (v === "free" && kind !== "free"
                              && !window.confirm(`${ca.name} をフリーに戻します。付いている${NOM_LABEL[kind]}料の明細行を取り消します。よろしいですか？`)) {
                            return;
                          }
                          // ★裁定110 A2-(1)(3): 種別変更＝既定分配を再適用（手動値はここでリセット）→即時自動保存（裁定111-3）
                          const kinds = { ...nomKinds, [ca.id]: v };
                          const weights = defaultWeights(Object.keys(nomWeights), weightKindsOf(kinds, nomDohan, storeSj)); // ★b1（決め D3）
                          // ★0169（裁定341・X-13-29）: 場内→本指名は店長以上に切替ダイアログ（チェック既定オフ＝非遡及）。確定はダイアログ側
                          if (v === "hon" && kind === "jonai" && isManagerUp) { setRateDlg({ castId: ca.id, name: ca.name, kinds, weights, apply: false }); return; }
                          setNomKinds(kinds);
                          setNomWeights(weights);
                          void autoSaveNoms(weights, kinds, nomDohan, nomDohanN);
                        }}>
                        {l}
                      </button>
                    ))}
                  </span>
                  {/* ★0124（裁定111-4）→★裁定359: 自動加算は「¥3,000」のみ（伝票に実際に書かれた行の凍結値・取消済みなら出ない） */}
                  {kind !== "free" && shimeiLine && <span className="fee num" data-nom-fee="1">{yen(shimeiLine.line_total)}</span>}
                </div>
                <div className="right">
                  <label className={`chip${dohan ? " on" : ""}`} data-dohan-chip="1">
                    <input type="checkbox" checked={dohan} disabled={lockDerive}
                      onChange={(e) => {
                        const on = e.target.checked;
                        // ★0124（裁定111-2）: OFF は同伴料行の取消を伴う＝確認してから保存。ON は即時保存（既定1名）。
                        if (!on && !window.confirm(`${ca.name} の同伴を解除します。同伴料の明細行を取り消します。よろしいですか？`)) return;
                        const dohans = { ...nomDohan, [ca.id]: on };
                        const dohanNs = { ...nomDohanN, [ca.id]: on ? Math.max(1, nomDohanN[ca.id] ?? 1) : 1 };
                        setNomDohan(dohans);
                        setNomDohanN(dohanNs);
                        // ★b1（12/9）: フリー＋同伴の行で同伴を外す＝組が変わる（本指名の側→フリー）＝既定分配を当て直す（本・場内の行は組が変わらない＝今のまま％を保つ）
                        if (kind === "free") { const weights = defaultWeights(Object.keys(nomWeights), weightKindsOf(nomKinds, dohans, storeSj)); setNomWeights(weights); void autoSaveNoms(weights, nomKinds, dohans, dohanNs); return; }
                        void autoSaveNoms(nomWeights, nomKinds, dohans, dohanNs);
                      }} />
                    同伴{dohan && dohanLine ? <span className="num" style={{ marginLeft: 3, color: "var(--ok)" }}>{yen(dohanLine.line_total)}</span> : null}
                  </label>
                  {dohan && (
                    <label style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 14.5 }}>
                      <input
                        type="number" min={1} max={30} value={nomDohanN[ca.id] ?? 1} disabled={lockDerive}
                        aria-label={`${ca.name} の同伴人数`}
                        onChange={(e) => {
                          const n = Math.min(30, Math.max(1, Math.trunc(Number(e.target.value) || 1)));
                          setNomDohanN((prev) => ({ ...prev, [ca.id]: n }));
                          setNomDirty(true);
                        }}
                        onBlur={() => {
                          if (!nomDirty) return;
                          setNomDirty(false);
                          void autoSaveNoms(nomWeights, nomKinds, nomDohan, nomDohanN);
                        }}
                        className="num" style={{ ...input, width: 48, padding: "4px 6px", textAlign: "right" }}
                      />
                      <span style={{ fontSize: 14, color: "var(--sub)" }}>名</span>
                    </label>
                  )}
                  {nomSelected.length === 1 ? (<b className="num" style={{ fontSize: 14 }}>100%</b>) : (
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <input
                      type="number" min={0} max={100} value={nomWeights[ca.id] ?? 0} aria-label={`${ca.name} の分配率`}
                      onChange={(e) => {
                        // ★裁定110 A2-(2)(4): 0〜100 clamp・編集行を確定し残りを 0 でない他行へ現在比で自動補完（Σ=100 恒等）
                        setNomWeights((prev) => redistribute(prev, ca.id, Number(e.target.value)));
                        setNomDirty(true);
                      }}
                      onBlur={() => {
                        // ★0124（裁定111-3）: %の確定（blur）で自動保存＝キーストロークごとの RPC を避ける
                        if (!nomDirty) return;
                        setNomDirty(false);
                        void autoSaveNoms(nomWeights, nomKinds, nomDohan, nomDohanN);
                      }}
                      className="num" style={{ ...input, width: 60, padding: "4px 6px", textAlign: "right" }}
                    />
                    <span style={{ fontSize: 14, color: "var(--sub)" }}>%</span>
                  </label>
                  )}
                  {/* ★裁定462（M-121）: ✕ は着卓中でも押せる（確認 1 回で離卓＋除外）。不可＝締め済みの伝票（day closed 含む）だけ＝灰＋理由 1 行。タップ領域 44px 以上 */}
                  <button type="button" aria-label={`${ca.name}を分配から外す`} data-nom-x={ca.id} data-nom-x-disabled={check.status !== "open" || dayClosed ? "1" : undefined}
                    disabled={feeBusy || check.status !== "open" || dayClosed}
                    title={check.status !== "open" ? NOM_X_CLOSED_REASON : dayClosed ? NOM_X_DAY_CLOSED_REASON : `${ca.name} を離卓し、分配から外す`}
                    onClick={() => void removeShareCast(ca.id)}
                    style={{ ...btnLight, minWidth: 44, minHeight: 44, padding: "0 12px", fontWeight: 800, fontSize: 18, lineHeight: 1,
                      ...(check.status !== "open" || dayClosed ? { color: "var(--sub)", border: "1px solid var(--line2)", opacity: 0.6 } : { color: "var(--bad)", border: "1px solid var(--bad)" }) }}>
                    ×
                  </button>
                </div>
                {(check.status !== "open" || dayClosed) && (
                  <p className="rateapply" data-nom-x-reason={ca.id} style={{ fontSize: 14.5, color: "var(--sub)", margin: 0 }}>{check.status !== "open" ? NOM_X_CLOSED_REASON : NOM_X_DAY_CLOSED_REASON}</p>
                )}
                {/* ★裁定341（0169・便 P169＝X-13-29）: 場内→本指名の切替は非遡及が既定（切替前に出たドリンクは場内の率のまま）。切替記録がある本指名キャスト（店長以上）には既出ドリンクの率を本指名にするチェック。
                    ★裁定359: 切替確認は行内のまま・見出しは「<名前> → 本指名」・ボタンは副 48px 横並び（裁定369） */}
                {kind === "hon" && nomRow?.kind_changed_at && isManagerUp && check.status === "open" ? (
                  <label className="rateapply" style={{ display: "block", fontSize: 14.5, color: "var(--v2-muted)" }}>{/* ★字の便 2: title の説明は［？］NX-0456 へ */}
                    <input type="checkbox" checked={false} disabled={rateBusy || feeBusy} aria-label="この伝票の既出ドリンクも本指名の率にする"
                      onChange={(e) => { if (e.target.checked) void rateApply(ca.id, ca.name); }} />
                    {" "}この伝票の既出ドリンクも本指名の率にする（切替前の {preN} 行は場内の率）<HelpQ spot="check.nom_rate_switch" />
                  </label>
                ) : null}
                {rateDlg && rateDlg.castId === ca.id && (
                  <div className="nox-inset" role="dialog" aria-label="場内から本指名への切替" style={{ padding: "9px 12px", margin: "4px 0 0" }}>
                    <b style={{ fontSize: 14 }}>{ca.name} → 本指名</b>
                    <p style={{ fontSize: 14, color: "var(--ink)", fontWeight: 700, margin: "4px 0 6px" }}>切替前のドリンク：場内の率<HelpQ spot="check.nom_rate_switch" /></p>
                    <label style={{ display: "block", fontSize: 14.5, margin: "0 0 8px" }}>
                      <input type="checkbox" checked={rateDlg.apply} aria-label="この伝票の既出ドリンクも本指名の率にする"
                        onChange={(e) => setRateDlg({ ...rateDlg, apply: e.target.checked })} />
                      {" "}この伝票の既出ドリンクも本指名の率にする
                    </label>
                    <div style={t.btnRow48}>
                      <button type="button" style={{ ...t.btnSecondary48, ...t.btnGold, minHeight: 48 }} disabled={feeBusy || rateBusy} onClick={() => void confirmRateDlg()}>本指名に切り替える</button>
                      <button type="button" style={t.btnSecondary48} onClick={() => setRateDlg(null)}>やめる</button>
                    </div>
                  </div>
                )}
              </div>
              );
            })}
            {/* ★2026-11-17（N1）: フリーの行＝同じ形の行（左帯は灰）。分配率の欄は無く「分配に入りません」・着卓の時刻と「離席」／「再着席」をその行に（旧「席」の枠の中身＝ハンドラは不変） */}
            {seatRowsNow.length > 0 && (() => { const lockSeat = feeBusy || check.status !== "open" || aGate; /* ★束 E（裁定583・0281）: 席の移動は会計 A の入金で止める（③ check_move_seat） */ return (
            <div data-seat-rows="1">
            {seatRowsNow.map((r) => (
              <div key={r.castId} className="nox-nomcard" data-kind="free" data-seat-free={r.castId} data-active={r.active ? "1" : undefined}>
                <CastAvatar name={r.name} url={photoUrls.get(r.castId)} variant="flat" size={36} />
                <div className="nm">
                  <b>{r.name}</b>
                  <span className="rk" data-seat-free-note="1">{SEAT_FREE_NOTE}</span>
                </div>
                <div className="kind">
                  {r.active && (
                  <span className="nox-seg gold" style={{ display: "inline-flex" }}>
                    {([["hon", "本"], ["jonai", "場内"], ["free", "フリー"]] as const).map(([v, l]) => (
                      <button key={v} type="button" className={v === "free" ? "on" : ""} disabled={lockSeat || v === "free"} style={{ fontWeight: 700, fontSize: 14, padding: "5px 9px" }}
                        onClick={() => { const kinds = { ...nomKinds, [r.castId]: v }; const weights = defaultWeights(Object.keys(nomWeights), weightKindsOf(kinds, nomDohan, storeSj)); setNomKinds(kinds); setNomWeights(weights); void autoSaveNoms(weights, kinds, nomDohan, nomDohanN); }}>
                        {l}
                      </button>
                    ))}
                  </span>
                  )}
                </div>
                <div className="right">
                  <span className="num" data-seat-time="1" style={{ fontSize: 14, color: r.active ? "var(--ink)" : "var(--sub)", whiteSpace: "nowrap" }}>{seatTimeTextOf(r)}</span>
                  {r.active
                    ? <button type="button" style={{ ...btnLight, minHeight: 44, padding: "0 12px" }} disabled={feeBusy || check.status !== "open"} data-seat-leave="1" onClick={() => void setSeatEnded(r.castId, true)}>離席</button>
                    : <button type="button" style={{ ...btnLight, minHeight: 44, padding: "0 12px" }} disabled={feeBusy || check.status !== "open"} data-seat-reseat="1" onClick={() => void setSeatEnded(r.castId, false)}>再着席</button>}
                </div>
              </div>
            ))}
            </div>
            ); })()}
            {/* ★X-13-1（便 X-13a）: キャスト 1 人のときは分配率を 1 行（名前・100%）に畳む＝合計バー・均等は出さない */}
            {nomSelected.length > 1 && (<>
            <div style={{ marginTop: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 14.5 }}>
                <span style={{ color: "var(--sub)" }}>分配率の合計</span>
                <b className="num" style={{ color: nomTotalW === 100 ? "var(--ok)" : "var(--bad)" }}>{nomTotalW}%</b>
              </div>
              <div style={{ height: 6, background: "var(--line)", borderRadius: 3, marginTop: 4, overflow: "hidden" }}>
                <i style={{ display: "block", height: "100%", width: `${Math.min(100, nomTotalW)}%`,
                  background: nomTotalW === 100 ? "var(--ok)" : "var(--bad)" }} />
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 10 }}>
              {/* ★0124（裁定111-3）: 「分配を保存」は廃止＝変更のたび自動保存。均等も押下で即保存。 */}
              <button type="button" style={btnLight}
                onClick={() => {
                  // %版の均等＝100 を整数で山分け（端数は先頭から +1）。Σ=100 を常に満たす。
                  const next = { ...nomWeights };
                  const n = nomSelected.length;
                  const base = Math.floor(100 / n), rem = 100 - base * n;
                  nomSelected.forEach((ca, i) => { next[ca.id] = base + (i < rem ? 1 : 0); });
                  setNomWeights(next);
                  void autoSaveNoms(next, nomKinds, nomDohan, nomDohanN);
                }}>
                均等に分配
              </button>
            </div>
            </>)}
          </div>
        )}
        </>)}

        {/* ★裁定305（mig0153・2026-09-25・D1）: 伝票の顧客（複数）・追加／外す・注文行の「誰の注文」・キープ出し＝共通部品（RPC が二重防御・fetch +1＝3 クエリ並列） */}
        <CheckCustomersCard checkId={check.id} storeId={storeId} cutoffHm={cutoffHm} /* ★12/01: キープ呼び出しの月日は店の営業日 */ isOpen={check.status === "open"} lines={lines} products={products} onChanged={async () => { await loadCheck(check.id); await loadCustNames(check.id); /* ★便 X13-G W-3: 上部のお客様名も即反映 */ }} castIds={Object.keys(nomWeights)} noRemove={orderOnly} noNew={castSelf} /* ★340（12/8） */ offDutyStore={OFF_DUTY_STORE} /* ★束 N1 門の前（決め 8-2）: キープ出しの 'off duty' の字を打刻しない店で窓の案内に */ />{/* ★0231（相談役 11/27 12:10）: 段階 1 は「外す」を出さない */}

        {/* ★0152（裁定280／298／299・2026-09-25）: 紹介の入口＝owner／manager のレジのみ。1 伝票 1 紹介（check_referrals）＝付与 check_referral_set・取消 check_referral_remove。
            紹介者はマスタ「紹介者」（referrers）から選ぶ。客負担（burden='customer'）は請求（A）に乗る＝表示 due は groupDueFull の第 3 引数で鏡像・印字は初回セット行に合算（298-4）。 */}
        {isManagerUp && (
          <div className="nox-cardtop" style={card}>
            <h3 style={t.cardTitle}>紹介</h3>
            {referral ? (
              <div style={{ fontSize: 14, lineHeight: 1.8 }}>
                <div>
                  <b>{referrers.find((r) => r.id === referral.referrer_id)?.name ?? "（紹介者）"}</b>
                  <span style={{ marginLeft: 8, color: "var(--sub)", fontSize: 14.5 }}>
                    {refMethodLabel(referral.method)}・{refValueLabel(referral.method, referral.value)}・{referral.burden === "customer" ? "客負担（お会計に含む）" : "店負担"}
                  </span>
                </div>
                <div>紹介料 <span className="num">{yen(referral.amount)}</span>
                  {referral.frozen_at && <span style={{ marginLeft: 8, color: "var(--sub)", fontSize: 14.5 }}>確定済み</span>}
                </div>
                {referral.memo && <div style={{ color: "var(--sub)", fontSize: 14.5 }}>{referral.memo}</div>}
                {check.status === "open" && !referral.frozen_at && !nomPaidGate && (/* ★0315（門 10）: 先払いの後も紹介を付ける・外す */
                  <div className="nox-actions" style={{ marginTop: 6 }}>
                    <button type="button" onClick={() => void removeReferral()}
                      style={{ ...btnLight, color: "var(--bad)", border: "1px solid var(--bad)" }}>紹介を外す</button>
                  </div>
                )}{/* Danger＝red 枠（裁定242）。入金後は RPC が 'has payments'（裁定299-4）＝出さない */}
              </div>
            ) : check.status === "open" ? (
              <div style={{ display: "grid", gap: 8 }}>
                {referrers.length === 0 && (
                  <p style={{ fontSize: 14.5, color: "var(--sub)", margin: 0 }}>紹介者が未登録です（設定 › 紹介者・紹介料 で登録してください）</p>
                )}
                <Picker dense items={referrers.map((r) => ({ id: r.id, label: r.kind === "staff" ? `${r.name}（スタッフ）` : r.name }))} value={refPick}
                  onPick={setRefPick} onClear={() => setRefPick(null)} placeholder="紹介者を検索" />
                <SegSelect value={refMethod} onChange={setRefMethod} options={REF_METHODS} ariaLabel="紹介料の計算方法" wrap />
                <label style={{ fontSize: 14, display: "flex", alignItems: "center", gap: 8 }}>
                  {isRateMethod(refMethod) ? "率" : "金額"}
                  <input value={refValue} inputMode="decimal" placeholder={isRateMethod(refMethod) ? "例: 10" : "例: 3000"} onChange={(e) => setRefValue(e.target.value)}
                    style={{ ...t.input, width: 120, padding: "6px 8px" }} />
                  <span style={{ fontSize: 14, color: "var(--sub)" }}>{isRateMethod(refMethod) ? "%" : "円"}</span>
                </label>
                <SegSelect value={refBurden} onChange={setRefBurden} options={REF_BURDENS} ariaLabel="紹介料の負担" />
                <input value={refMemo} placeholder="メモ（任意・200 字まで）" onChange={(e) => setRefMemo(e.target.value)} style={{ ...t.input, padding: "6px 8px" }} />
                <div className="nox-actions">
                  <button type="button" className="nox-btn" onClick={() => void setReferralOn()}>紹介を付ける</button>{/* 実行＝青塗り（裁定242） */}
                </div>
              </div>
            ) : (
              <p style={{ fontSize: 14.5, color: "var(--sub)", margin: 0 }}>紹介なし</p>
            )}
            {feeMsg?.to === FEE_REFERRAL && (
              <Message kind={feeMsg.kind === "ok" ? "success" : "error"} onDismiss={() => setFeeMsg(null)}>{feeMsg.text}</Message>
            )}{/* ★裁定281: 共通部品・操作の近く・残留なし（×で消す） */}
          </div>
        )}

        {/* ★0124（裁定111-2）: 下部「同伴料（課金）」カードは撤去＝同伴は名簿行のチェック＋人数ステッパーから派生。 */}

        {/* B1/B2: 席（相席・席移動）＝open 伝票のみ。候補は同店の空席（主open/追加占有を除外）。
            予約 soft 警告つき（裁定 d・拒否しない）。エラーは seatErrJa で日本語表示（握り潰さない）。 */}
        {check.status === "open" && !orderOnly && (() => { /* ★0231（相談役 11/27 12:10）: 段階 1 は席の移動・相席を出さない */
          const emptySeats = seats.filter((s) => s.store_id === check.store_id && !openMap[s.id] && !addMap[s.id]);
          return (
            <div className="nox-cardtop" style={card}>
              <h3 style={t.cardTitle}>席</h3>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 }}>
                <span style={{ fontSize: 14, color: "var(--sub)" }}>現在</span>
                <span style={{ fontSize: 14, fontWeight: 700, color: "var(--v2-text)" }}>
                  {seats.find((s) => s.id === check.seat_id)?.name ?? "—"}
                  <span style={{ fontSize: 14, color: "var(--sub)", fontWeight: 400 }}> （主席）</span>
                </span>
                {checkSeats.map((cs) => (
                  <span key={cs.id} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 14, color: "var(--ink)" }}>
                    ＋{seats.find((s) => s.id === cs.seat_id)?.name ?? "他卓"}（同一会計）
                    <button onClick={() => removeSeat(cs.seat_id)} title="相席を解除"
                      style={{ ...btnLight, padding: "1px 7px", fontSize: 14, color: "var(--danger)", border: "1px solid var(--danger-bd)" }}>×</button>
                  </span>
                ))}
              </div>
              {/* E8-1b F3: プルダウン2本 → ボタン2つ＋席タイルの視覚選択モーダル */}
              <div className="nox-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                {/* ★裁定244: 補助 左・実行 右（席を移動→相席を追加の順へ入替）・行は中央 */}
                <button style={btnLight} disabled={emptySeats.length === 0} onClick={() => setSeatPick("move")}>
                  席を移動
                </button>
                <button style={btnDark} disabled={emptySeats.length === 0} onClick={() => setSeatPick("add")}>
                  相席を追加（同一会計）
                </button>
                {emptySeats.length === 0 && <span style={{ fontSize: 14.5, color: "var(--sub)" }}>空席がありません</span>}
              </div>
              {seatMsg && <Toast msg={seatMsg} style={{ margin: "8px 0 0" }} />}
            </div>
          );
        })()}
        </>)}

        {/* ── 会計タブ（段R2）＝時間料金・カスタム明細・割引/承認・会計を集約 ── */}
        {/* B4: 時間制（自動）カード＝stores.time_mode='auto' かつ open 伝票のときのみ。
            ★レジ時間UX R3（裁定29）: 旧裁定(f)ボタン起点を更新＝会計タブを開いた時点で自動反映
            （手動ボタン廃止）。内訳は checks スナップ5列＋返値 jsonb。 */}
        {dtab === "pay" && check.ext_rule_ver === 2 && exts.length > 0 && (/* ★束 E-3（U1・裁定525-9・568-9）: 新しい版の伝票の延長の回＝取消（③）と訂正（同じ長さのパターン＝N9）。延長の行の「削除」は 'use ext cancel' で断られる＝ここから */
          <div className="nox-cardtop" style={card} data-ext-rounds="1">
            <h3 style={{ ...t.cardTitle, margin: "0 0 6px" }}>延長の回<HelpQ spot="check.ext_rounds" /></h3>{/* ★字の便 2: 説明は［？］NX-0151 へ */}
            <table style={{ width: "100%", fontSize: 14 }}><tbody>
              {exts.map((e) => (
                <tr key={e.id} data-ext-round={e.seq} data-ext-status={e.status}>
                  <td>#{e.seq}{e.mode === "auto" ? "（自動）" : ""}</td>
                  <td className="num">{new Date(e.started_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })}〜 {e.ext_min}分</td>
                  <td className="num" style={{ textAlign: "right" }}>{yen(e.unit_price)}／人</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {e.status === "cancelled" ? <span style={{ color: "var(--sub)" }}>取消済み</span> : check.status === "open" && !orderOnly ? (<>
                      <button type="button" data-ext-cancel={e.seq} style={{ ...btnLight, padding: "2px 8px", fontSize: 14 }} onClick={() => setExtAct({ ext: e, kind: "cancel", reason: "", ruleId: "", busy: false, msg: null })}>取り消す</button>
                      {(check.ext_menu_snap ?? []).some((m) => m.duration_min === e.ext_min && m.rule_id !== e.rule_id) && <button type="button" data-ext-correct={e.seq} style={{ ...btnLight, padding: "2px 8px", fontSize: 14, marginLeft: 4 }} onClick={() => setExtAct({ ext: e, kind: "correct", reason: "", ruleId: "", busy: false, msg: null })}>訂正</button>}
                    </>) : null}
                  </td>
                </tr>
              ))}
            </tbody></table>
          </div>
        )}
        {dtab === "pay" && timeMode === "auto" && check.status === "open" && (
          <PayDoneFold done={allCovered} name="pay-time-auto" title="時間料金（自動）・延長">
          <div className="nox-cardtop" style={card}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ ...t.cardTitle, margin: 0 }}>時間料金（自動）</h3>
              <span style={{ fontSize: 14, color: "var(--sub)" }}>
                経過 <span style={t.num}>{Math.max(0, Math.floor((nowMs - new Date(check.started_at).getTime()) / 60000))}</span> 分
                （着席 {new Date(check.started_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })}）

                {mig0283On() && isManagerUp && !kioskNoms && payments.length === 0 && (
                  <button type="button" data-started-fix="1" style={{ ...btnLight, padding: "0 6px", fontSize: 14, marginLeft: 4 }} onClick={() => setStartFix({ time: hhmmOf(new Date(check.started_at).getTime()), busy: false, msg: null })}>{STARTED_AT_FIX_LABEL}</button>
                )}{/* ★束 E-2（0283・S1）: 店長以上・入金が 1 件も無い時だけ（端末の腕は出さない＝E2-Q7） */}
                {mig0283On() && isManagerUp && !kioskNoms && prepayOnly && <span data-started-fix-prepay="1" style={{ fontSize: 14, color: "var(--sub)", marginLeft: 4 }}>{STARTED_AT_PREPAY_NOTE}</span>}{/* ★門 10（1-a・相談役 12/12 23:40）: 開始の時刻の直しは先払いの後も止めたまま（DB check_set_started_at も先払いを数える）＝断りの字だけ出す */}
              </span>
            </div>
            <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "8px 0", lineHeight: 1.7 }}>
              セット <span style={t.num}>{yen(check.set_fee)}</span> / {check.set_min}分・
              延長 <span style={t.num}>{yen(check.ext_fee)}</span> / {check.ext_min}分・
              単位 {check.time_per === "person" ? "名（人数倍）" : "卓"}
              <HelpQ spot="check.price_frozen" />{/* ★字の便 2: 料金表の説明は［？］NX-0462 へ */}
              <span style={{ display: "block", marginTop: 2 }}>
                {aGate /* ★門 10（1-a・相談役 12/12 23:40）: 先払い（leave_id あり）だけの時は出さない＝時間料金は先払いの後も反映される（check_time_charge_apply は先払いを数えない） */
                  ? "入金済みのため時間料金は凍結されています（訂正は取消から）。"
                  : null}{!aGate && <HelpQ spot="check.time_auto" />}{/* ★字の便 2: 自動反映の説明は［？］NX-0152 へ・入金済みの断りは残す */}
              </span>
            </p>
            {timeCalc && (
              <p style={{ fontSize: 14, color: "var(--ink)", margin: "10px 0 0" }}>
                経過 <span style={t.num}>{timeCalc.elapsed_min}</span> 分・単位 <span style={t.num}>{timeCalc.units}</span>・
                延長 <span style={t.num}>{timeCalc.blocks}</span> 回 → セット <span style={t.num}>{yen(timeCalc.set_c)}</span>＋
                延長 <span style={t.num}>{yen(timeCalc.ext_c)}</span> ＝ 合計 <span style={{ ...t.num, fontWeight: 700, color: "var(--v2-text)" }}>{yen(timeCalc.total)}</span>
              </p>
            )}
            {!extBtn.extend && (/* ★起票166: 時間で終わり・時間無制限の卓＝延長のボタンは出さない・店長以上は時間で終わりの卓に「延長に切り替える」だけ */
              <div className="nox-actions" data-ext-none="auto" style={{ flexDirection: "column", alignItems: "center", gap: 6, marginTop: 8 }}>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>{timeEndOf(check.time_end) === "unlimited" ? "初回料金（時間無制限）の卓です＝延長はありません" : "初回料金（時間で終わり）の卓です＝延長しません"}</p>
                {extBtn.switchToExtend && <button type="button" style={btnDark} data-first-visit-switch="auto" onClick={() => void switchToExtend()}>延長に切り替える</button>}
              </div>
            )}
            {extBtn.extend && extEstimatePatterns.length > 0 && (/* ★便 B M-70: 延長シミュレーション（自動店＝実時計の回数から・パターンごと） */
              <div style={{ marginTop: 10 }} data-ext-estimate-card="auto"><ExtEstimateTable cutoffHm={cutoffHm} patterns={extEstimatePatterns} startedAtMs={new Date(check.started_at).getTime()} units={check.time_per === "person" ? (check.people ?? 1) : 1} />{vipExtPerExt > 0 && <p style={{ ...t.sub, margin: "6px 0 0" }} data-vip-ext-note="auto">{vipExtStateOf(vipExtPerExt)}<HelpQ spot="check.vip_ext" /></p>}{/* ★332 */}</div>
            )}
            {timeMsg && <Toast msg={timeMsg} style={{ margin: "8px 0 0" }} />}
          </div>
          </PayDoneFold>
        )}

        {/* R-A3（0089）: manual 店の時間料金カード＝延長を1押し=1行で追加（check_extension_add）。
            auto 店では非表示（RPC 側 'auto mode' 拒否と二重防御）。取消は注文タブの行削除。 */}
        {dtab === "pay" && timeMode === "manual" && check.status === "open" && (
          <PayDoneFold done={allCovered} name="pay-time-manual" title="時間料金（手動）・延長">
          <div className="nox-cardtop" style={card}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ ...t.cardTitle, margin: 0 }}>時間料金（手動）</h3>
              <span style={{ fontSize: 14, color: "var(--sub)" }}>
                経過 <span style={t.num}>{Math.max(0, Math.floor((nowMs - new Date(check.started_at).getTime()) / 60000))}</span> 分
                （着席 {new Date(check.started_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" })}）

                {mig0283On() && isManagerUp && !kioskNoms && payments.length === 0 && (
                  <button type="button" data-started-fix="1" style={{ ...btnLight, padding: "0 6px", fontSize: 14, marginLeft: 4 }} onClick={() => setStartFix({ time: hhmmOf(new Date(check.started_at).getTime()), busy: false, msg: null })}>{STARTED_AT_FIX_LABEL}</button>
                )}{/* ★束 E-2（0283・S1）: 店長以上・入金が 1 件も無い時だけ（端末の腕は出さない＝E2-Q7） */}
                {mig0283On() && isManagerUp && !kioskNoms && prepayOnly && <span data-started-fix-prepay="1" style={{ fontSize: 14, color: "var(--sub)", marginLeft: 4 }}>{STARTED_AT_PREPAY_NOTE}</span>}{/* ★門 10（1-a・相談役 12/12 23:40）: 開始の時刻の直しは先払いの後も止めたまま（DB check_set_started_at も先払いを数える）＝断りの字だけ出す */}
              </span>
            </div>
            <p style={{ margin: "8px 0" }} data-time-manual-q="1"><HelpQ spot="check.time_manual" /></p>{/* ★字の便 2: 説明は［？］NX-0148 へ */}
            {/* R2-a（mig0098 R2-1）: ext_menu_snap が2件以上ならメニューボタン群（開栓時凍結の label・
                p_rule_id 結線）・1件以下は現行の単一ボタン（p_rule_id なし＝既定スナップ）。
                units（person 制の人数倍）はサーバが掛ける＝表示も同倍で合わせる。 */}
            {!extBtn.extend ? (/* ★起票166: 時間で終わり・時間無制限の卓＝延長のボタンは出さない・店長以上は時間で終わりの卓に「延長に切り替える」だけ */
              <div className="nox-actions" data-ext-none="manual" style={{ flexDirection: "column", alignItems: "center", gap: 6, marginTop: 8 }}>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>{timeEndOf(check.time_end) === "unlimited" ? "初回料金（時間無制限）の卓です＝延長はありません" : "初回料金（時間で終わり）の卓です＝延長しません"}</p>
                {extBtn.switchToExtend && <button type="button" style={btnDark} data-first-visit-switch="manual" onClick={() => void switchToExtend()}>延長に切り替える</button>}
              </div>
            ) : (check.ext_menu_snap?.length ?? 0) >= 2 && mig0224On() ? (/* ★0224（裁定508（提案））: 手動の店の延長パターンのボタン群＝今の時間帯→時間帯なし→ほかの時間帯の段に分けて折り返す（8〜12 本でも並びが読める） */
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }} data-ext-picker="manual">
                {(() => {
                  const units = check.time_per === "person" ? (check.people ?? 1) : 1;
                  const rows = extPickerRowsOf(check.ext_menu_snap as ExtPickItem[], bizClockOf(new Date(nowMs), cutoffHm).min, null);
                  const groups = [...new Set(rows.map((r) => r.group))];
                  return groups.map((g) => (
                    <div key={g}>
                      {rows.find((r) => r.group === g)?.heading && <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 4px" }} data-ext-group={g}>{rows.find((r) => r.group === g)!.heading}</p>}
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {rows.filter((r) => r.group === g).map(({ item: m, bandText }) => (
                          <button key={m.rule_id} onClick={() => void addExtension(m.rule_id)} style={{ ...btnDark, opacity: g === "other" ? 0.75 : 1 }}
                            disabled={aGate}
                            title={aGate ? "入金後は追加できません" : ""}>
                            {m.label}{bandText ? `（${bandText}）` : ""}{m.is_default ? "（既定）" : ""}{units > 1 ? `（×${units}名 ${yen(m.amount * units)}）` : ""}
                          </button>
                        ))}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            ) : (check.ext_menu_snap?.length ?? 0) >= 2 ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {check.ext_menu_snap!.map((m) => {
                  const units = check.time_per === "person" ? (check.people ?? 1) : 1;
                  return (
                    <button key={m.rule_id} onClick={() => void addExtension(m.rule_id)} style={btnDark}
                      disabled={aGate}
                      title={aGate ? "入金後は追加できません" : ""}>
                      {m.label}{m.is_default ? "（既定）" : ""}{units > 1 ? `（×${units}名 ${yen(m.amount * units)}）` : ""}{/* ★便 P173（裁定385）: 手動延長はパターン選択（既定に印） */}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="nox-actions">{/* ★裁定244: 節直下の実行＝中央 */}
                <button onClick={() => void addExtension()} style={btnDark} disabled={aGate}
                  title={aGate ? "入金後は追加できません" : ""}>
                  延長を追加（{yen(check.ext_fee * (check.time_per === "person" ? (check.people ?? 1) : 1))} / {check.ext_min}分{(() => { const c = rules0175On() ? extCurrentOf(check.ext_menu_snap, (check as { ext_rule_id?: string | null }).ext_rule_id ?? null, check.ext_min, check.ext_fee) : null; return c && (check.ext_menu_snap?.length ?? 0) >= 2 ? `・${c.label}` : ""; })()}）{/* ★連続便 3 追補 P-10 */}
                </button>
              </div>
            )}
            {extBtn.extend && extEstimatePatterns.length > 0 && (/* ★便 B M-70: 延長シミュレーション（手動店＝追加済みの回数からの続き・パターンごと） */
              <div style={{ marginTop: 10 }} data-ext-estimate-card="manual"><ExtEstimateTable cutoffHm={cutoffHm} patterns={extEstimatePatterns} startedAtMs={new Date(check.started_at).getTime()} units={check.time_per === "person" ? (check.people ?? 1) : 1} />{vipExtPerExt > 0 && <p style={{ ...t.sub, margin: "6px 0 0" }} data-vip-ext-note="manual">{vipExtStateOf(vipExtPerExt)}<HelpQ spot="check.vip_ext" /></p>}{/* ★332 */}</div>
            )}
            {extBtn.extend && mig0187On() && extGuideRows.length > 0 && (/* ★0187（便 EXT）: お客様に見せる全画面＝今の時間帯の延長時間を全部・タップで追加（確認 1 回）・主ボタン中央 */
              <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={btnLight} data-ext-guide-open="1" onClick={() => { setExtGuideConfirm(null); setExtGuide(true); }}>延長のご案内（お客様向け）</button></div>
            )}
            {/* R-1a 段2: 描画点＝時間料金（手動）カード。延長の**完了文言**（金額つき）。
                エラーは従来どおり下の timeMsg＝役割を混ぜない。 */}
            {msg?.to === MSG_TIME && (
              <Message kind={msg.kind === "ok" ? "success" : "error"}>{msg.text}</Message>
            )}{/* ★裁定281（便 AB） */}
            {timeMsg && <Toast msg={timeMsg} style={{ margin: "8px 0 0" }} />}
          </div>
          </PayDoneFold>
        )}

        {/* 明細追加（段R2: 注文タブ。カスタム明細フォームだけは会計タブへ移設） */}
        {dtab === "order" && (
        <div className="nox-cardtop" style={card}>
          {/* ★DP1 P2 b#18: モック `.sectionhead`＝見出し＋説明文の2段組（左）＋操作（右）。
              旧は h3 単独で、何をする面なのかの説明が無かった。文言は実装の挙動どおり（発明しない）。 */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <div>
              <h3 style={{ ...t.cardTitle, margin: 0 }}>注文・セット料金<HelpQ spot="check.order" /></h3>{/* ★字の便 2: 説明は［？］NX-0126 へ */}
            </div>
            {/* E8-1 ⑦: 英字テキスト入力 → 会計分けセグメント（A のみ時は「＋会計を分ける」だけを出す） */}
            {!orderOnly && <span style={{ marginLeft: "auto" }}>{groupSeg(prodGroup || "A", setProdGroup)}</span>}{/* ★0231（相談役 11/27 12:10）: 段階 1 は会計を分けない（会計 A に入る） */}
          </div>
          {/* 純増⑦: カテゴリ別タイル（sort_order 順＋末尾に未分類）。カテゴリ未登録なら type 別へフォールバック。
              タップ＝連打束ね（700ms・p_qty=N の1行）。バッジ=pre-commit。 */}
          {/* 段0R 第1陣: planA .cats＝カテゴリチップ。★表示の絞り込みだけで、
              タップ注文（連打束ね・check_add_line）の挙動と送る引数は1文字も変えていない。
              「すべて」で全群を出す＝従来の見え方（全カテゴリ縦並び）も残す。 */}
          {(() => {
            const gs = groupProducts(products, categories);
            return gs.length > 1 ? (
              <div className="nox-cats">
                <button type="button" className={`nox-cat${catFilter === "" ? " on" : ""}`}
                  onClick={() => setCatFilter("")}>すべて</button>
                {gs.map((g) => (
                  <button key={g.key} type="button" className={`nox-cat${catFilter === g.key ? " on" : ""}`}
                    onClick={() => setCatFilter(g.key)}>{g.label}</button>
                ))}
              </div>
            ) : null;
          })()}
          {/* ★B3 裁定217（R28）: 「最近使った」列＝端末ローカルの商品 id を products で解決（無い id は捨てる）。
              タップ経路は下のタイルと同一（キャストドリンク指定／連打束ね）＝送る引数は 1 文字も変えない。 */}
          {(() => {
            // ★便 GV-C C-6（GV-44）: この伝票の注文履歴（新しい順・重複除去・最大 8・セット等の料金行を除く・0 件なら節を出さない）。端末ローカルの履歴（recentIds）は使わない
            const recent = recentProductIdsOf(lines).map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p);
            if (recent.length === 0) return null;
            const againOpen = !!check && againOpenId === check.id;
            return (
              <div className="nox-again" data-order-again="1" data-again-open={againOpen ? "1" : "0"}>{/* ★見やすさ 1（★見-10・紙の勧め）: 分類の並びから外し、点線の枠の帯「↻ もう一度」。中身と押した時の動きは今のまま（この伝票の注文の新しい順・8 つまで）
                  ★見やすさ 2 の R（相談役 12/18 13:26）: 折りたたみ＝閉じた時は 1 行（左に「↻ もう一度」と灰の丸の品の数・右の端に［開く］）・開くと品を折り返して全部出す（390 は 2 列の同じ幅・品名の下に額）・始めは閉じる */}
                <div className="nox-again-h"><span className="t">↻ もう一度<span className="nox-again-n num" data-again-n={recent.length}>{recent.length}</span>{againOpen && <small>（この伝票で頼んだ物）</small>}</span>
                  <button type="button" className="nox-again-tg" aria-expanded={againOpen} data-again-toggle="1" onClick={() => setAgainOpenId(againOpen ? null : (check?.id ?? null))}>{againOpen ? "閉じる" : "開く"}</button></div>
                {againOpen && <div className="nox-again-row">
                  {recent.map((p) => {
                    const n = tb.badgeOf(p.id);
                    return (
                      <button key={`recent-${p.id}`} type="button" className="nox-again-chip"
                        onClick={() => { /* ★下書き 12/8（食い違い 310）: noteRecent を外した */ if (p.back_exempt_from_split === true && drinkCountBackOn(storeSj) && !castSelf) setDrinkPick({ mode: "product", product: p }); else tb.tap(p.id); }}>{/* ★便 ON-2（CANON ⑨）: ドリンクバック OFF の店は「誰のドリンクか」を聞かない */}
                        <span className="plus">＋</span><span className="nm">{p.name}</span><span className="pr num">{yen(p.price)}</span>{n > 0 && <span className="nox-tile-badge">+{n}</span>}
                      </button>
                    );
                  })}
                </div>}
              </div>
            );
          })()}
          {groupProducts(products, categories).filter((g) => catFilter === "" || g.key === catFilter).map((g) => {
            const items = g.items;
            return (
              <div key={g.key} style={{ marginBottom: 10 }}>
                <div style={{ fontSize: 14.5, fontWeight: 800, color: "var(--sub)", margin: "0 0 6px" }}>{g.label}</div>
                <div className="nox-tilegrid">
                  {items.map((p) => {
                    const n = tb.badgeOf(p.id);
                    const stock = stockLabelOf(p);
                    return (
                      <button key={p.id} type="button" className="nox-tile"
                        onClick={() => { // ★下書き 12/8（食い違い 310）: 裁定217 の noteRecent（端末ローカルの記録）を外した＝送る引数は不変
                          if (p.back_exempt_from_split === true && drinkCountBackOn(storeSj) && !castSelf) // ★便 ON-2（CANON ⑨）: OFF の店は聞かない・★0231（相談役 11/27 12:10）: キャスト本人は聞かない（キャストに付けるはキャストに無い）
                            // E8-1 #8: キャストドリンク対象＝タップ時にキャスト指定モーダル（指定しない追加も可）
                            setDrinkPick({ mode: "product", product: p });
                          else tb.tap(p.id); }}>
                        {n > 0 && <span className="nox-tile-badge">+{n}</span>}
                        <span className="nox-tile-name">{p.name}</span>
                        <span className="nox-tile-price">{yen(p.price)}{taxMk && <small className="nox-taxmark">{exclTax ? "税抜" : "税込"}</small>}</span>
                        {/* 段R2→★B3 裁定213: 在庫を常時表示（在庫行なし＝非表示・しきい以下だけ現行の低在庫色「残N」）。
                            ★タップの挙動には一切関与しない（在庫切れでも売れる＝現物の運用を変えない）。 */}
                        {stock && (
                          <span className="nox-tile-low num" data-stock-neg={stock.n < 0 ? "1" : undefined} style={stock.n < 0 ? { color: "var(--bad)", fontWeight: 800 } : stock.low ? undefined : { color: "var(--v2-muted)" }}>
                            {stock.n < 0 ? `在庫 −${Math.abs(stock.n)}` : stock.low ? `残${stock.n}` : `在庫${stock.n}`}{/* ★便 X13-G W-18 ⑥: マイナスは「在庫 −n」・注意色（開始在庫が無い商品を売るとマイナスになる） */}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
          {products.length === 0 && <p style={{ fontSize: 14.5, color: "var(--sub)", margin: "0 0 8px" }}>商品が未登録です（「設定」の画面で登録してください）。</p>}
        </div>
        )}

        {/* カスタム明細（kind/名称/価格）＝段R2 で会計タブへ移設（フォームの中身・送る引数は不変） */}
        {dtab === "pay" && (
        <Fold key={allCovered ? "pay-custom-done" : "pay-custom"} name="pay-custom" title="カスタム明細を追加" summary="一覧に無い料金を 1 行足す">{/* ★M-136: 折りたたみ（毎回は使わない） */}
        <div>
          <div style={{ margin: "0 0 6px" }} data-custom-q="1"><HelpQ spot="check.custom_line" /></div>{/* ★字の便 2: 値引きの括弧は［？］NX-0138 へ */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {/* R-A2（0089）: 種別から「セット」を除去＝開卓時の自動行と手打ちの二重計上を封じる */}
            <SegSelect value={cKind} onChange={(v) => setCKind(v)}
            options={[["charge", "料金"], ["time", "延長"], ["custom", "その他"]] as const} />
            <input placeholder="名称" value={cName} onChange={(e) => setCName(e.target.value)} style={{ ...input, width: 170 }} />
            {/* ★裁定253 R10: 金額欄に ¥／円 を添える（plan-editor の Unit と同形・値の扱いは不変） */}
            <UnitBox pre="¥" width={130}>{/* ★便 M5b M-50: ¥ は入力欄と一体の箱（円は付けない） */}
              <GroupedNumberInput value={cPrice} onChange={(v) => setCPrice(Number(v || 0))} style={{ ...input, width: "100%" }} ariaLabel="金額" />
            </UnitBox>
            {/* E8-1 ⑦: 英字テキスト入力 → 会計分けセグメント */}
            {groupSeg(cGroup || "A", setCGroup)}
            <button onClick={addCustomLine} style={btnDark}>追加</button>
          </div>
        </div>
        </Fold>
        )}

        {/* 割引・無料（承認ワークフロー・F3c）＝段R2 で会計タブへ */}
        {dtab === "pay" && !castSelf && !(rules0175On() && !isManagerUp && staffDiscountLevelOf(storeSj) === 2) && (/* ★追補 2（裁定421 候補）: 2＝不可のスタッフにはカードごと出さない・★37（12/8）: キャスト本人にも出さない（キャストは常に不可＝裁定420） */
        <Fold key={allCovered ? "pay-discount-done" : "pay-discount"} name="pay-discount" defaultOpen={!allCovered && approvals.some((a) => a.status === "pending")} /* ★2026-11-13（相談役 A）: 残額 0 なら畳む（開けば使える） */ /* ★M-136: 承認待ちがあれば開いておく */
          title={<>割引・無料<span data-discount-q="1"><HelpQ spot="check.discount" /></span></>} /* ★字の便 2: 括弧（適用・承認／申請・上限）は［？］NX-0459 へ・★12/15（マニュアル用 CC の気づき 1）: 見出しの横に置いた */
          summary={approvals.length === 0 ? "申請なし" : `申請 ${approvals.length} 件（承認待ち ${approvals.filter((a) => a.status === "pending").length}）`}>
        <div data-staff-discount-level={rules0175On() ? staffDiscountLevelOf(storeSj) : undefined}>
          {/* 申請（スタッフ can_register）／適用（owner/manager 直接）フォーム */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
            <SegSelect value={apType} onChange={(v) => setApType(v as "discount" | "free")}
            options={[["discount", "割引"], ["free", "無料"]] as const} />
            <span style={{ fontSize: 14, color: "var(--sub)" }}>伝票</span>
            <select value={apGroup} onChange={(e) => setApGroup(e.target.value)} style={{ ...input, width: 60 }}>
              {(groups.length ? groups : ["A"]).map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            {apType === "discount" && (
              <>
                {/* ★裁定253 R10: 割引額にも ¥／円 */}
                <UnitBox pre="¥" width={130}>{/* ★便 M5b M-50 */}
                  <input
                    type="number" min={1} max={apGroupBx || undefined} value={apAmount}
                    onChange={(e) => setApAmount(Number(e.target.value))} placeholder="割引額"
                    style={{ ...input, width: "100%" }}
                  />
                </UnitBox>
                <span style={{ fontSize: 14, color: "var(--sub)" }}>上限 {yen(apGroupBx)}</span>
              </>
            )}
            <input
              value={apReason} onChange={(e) => setApReason(e.target.value)}
              placeholder={rules0175On() && !isManagerUp && staffDiscountLevelOf(storeSj) === 1 ? "理由（即時適用は必須）" : "理由（任意）"} maxLength={200} style={{ ...input, width: 160 }}
            />
            <button
              onClick={requestOrApply}
              disabled={apType === "discount" && (apAmount <= 0 || apAmount > apGroupBx)}
              style={{ ...btnDark, opacity: apType === "discount" && (apAmount <= 0 || apAmount > apGroupBx) ? 0.4 : 1 }}
            >
              {isManagerUp ? "適用" : rules0175On() && discountActionOf({ role: roleKey, level: staffDiscountLevelOf(storeSj), amount: apType === "discount" ? apAmount : apGroupBx, cap: staffDiscountCapOf(storeSj) }) === "direct" ? "即時適用" : "申請"}
            </button>
          </div>
          {/* この伝票の申請一覧（pending は owner/manager が承認/却下・staff は閲覧のみ） */}
          {approvals.length === 0
            ? <p style={{ fontSize: 14.5, color: "var(--sub)", margin: 0 }}>申請はありません。</p>
            : approvals.map((a) => (
                <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid var(--line)", fontSize: 14.5 }}>
                  <span style={{ color: "var(--sub)" }}>[{a.pay_group}]</span>
                  <span style={{ color: "var(--ink)" }}>{a.type === "free" ? "無料" : "割引"} <span style={t.num}>{yen(a.amount)}</span></span>
                  {a.reason && <span style={{ color: "var(--sub)" }}>（{a.reason}）</span>}
                  <span style={{ marginLeft: "auto", fontWeight: 700, color: AP_STATUS_COLOR[a.status] ?? "var(--sub)" }}>
                    {AP_STATUS_LABEL[a.status] ?? a.status}
                  </span>
                  {a.status === "pending" && isManagerUp && (
                    <span style={{ display: "flex", gap: 6 }}>
                      <button style={btnDark} onClick={() => decide(a.id, true)}>承認</button>
                      <button style={btnLight} onClick={() => decide(a.id, false)}>却下</button>
                    </span>
                  )}
                </div>
              ))}
        </div>
        </Fold>
        )}

          </div>
          <div>
        {/* 明細（段R2: 注文タブ＝タップの結果をその場で確認する） */}
        {dtab === "order" && (
        <div className="nox-cardtop" style={card}>
          {/* ★DP1 P2 b#18/#22: 明細も sectionhead 2段組へ。右端に「商品をクリア」（モック cart の clearItems）。
              ★対象は商品行だけ＝セット料金・延長・承認割引は消えない（下の確認モーダルにも明記）。 */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <div>
              <h3 style={{ ...t.cardTitle, margin: 0 }}>明細<HelpQ spot="check.lines" /></h3>{/* ★字の便 2: 説明は［？］NX-0135 へ */}
            </div>
            {(() => {
              const n = lines.filter((l) => CLEARABLE_KINDS.has(l.kind)).length;
              return n > 0 && payments.length === 0 && check?.status === "open" && !orderOnly ? ( /* ★0231（相談役 11/27 12:10）: 段階 1 はクリアを出さない */
                <button type="button" style={{ ...btnLight, marginLeft: "auto" }}
                  onClick={() => setClearModal(true)}>商品をクリア（{n}行）</button>
              ) : null;
            })()}
          </div>
          {/* R-2a-2（モック renderCharges＝`#autoCharges`）: セット料金（自動）の時間帯分解。
              ★auto 店のみ（timeMode='auto'）。manual 店は check_extension_add が block_no を書かず
                （time_auto=false）行から回次を復元できないため従来表示のまま据え置く。
              1ラウンド1行＝mig0097 の per-block 行（set=block 0・extension=block 1..n）をそのまま描く。
              金額・人数は行の凍結値（unit_price_snapshot / qty / line_total）＝クライアント再計算しない。
              時間帯だけが表示計算（started_at + set_min + (b-1)*ext_min）。legacy 合算行（block_no null）は
              時間帯を出さず金額のみ（嘘の帯を描かない）。 */}
          {timeMode === "auto" && check && (() => {
            const t0 = new Date(check.started_at).getTime();
            const fmtHM = (ms: number) => new Date(ms).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
            const setLines = lines.filter((l) => l.time_auto && l.fee_kind === "set");
            const extLines = lines.filter((l) => l.time_auto && l.fee_kind === "extension")
              .slice().sort((a, b) => (a.block_no ?? 1e9) - (b.block_no ?? 1e9));
            if (setLines.length === 0 && extLines.length === 0) return null;
            const rows: { key: string; label: string; band: string | null; unit: number; qty: number; total: number; dur: number }[] = [];
            for (const l of setLines) {
              rows.push({ key: l.id, label: "基本セット", band: `${fmtHM(t0)}〜${fmtHM(t0 + check.set_min * 60000)}`,
                unit: l.unit_price_snapshot, qty: l.qty, total: l.line_total, dur: check.set_min });
            }
            for (const l of extLines) {
              const band = l.block_no != null
                ? (() => { const from = t0 + (check.set_min + (l.block_no! - 1) * check.ext_min) * 60000; return `${fmtHM(from)}〜${fmtHM(from + check.ext_min * 60000)}`; })()
                : null;
              rows.push({ key: l.id, label: "延長セット", band, unit: l.unit_price_snapshot, qty: l.qty, total: l.line_total, dur: check.ext_min });
            }
            return (
              <div className="nox-inset" style={{ padding: 0, overflow: "hidden", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 12px", borderBottom: "1px solid var(--line)" }}>
                  <b style={{ fontSize: 14 }}>セット料金（自動）</b>
                  <span style={{ ...t.tag, fontSize: 14, color: "var(--sub)", borderColor: "var(--line2)" }}>削除不可</span>
                </div>
                {rows.map((r) => (
                  <div key={r.key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 9, padding: "7px 12px", borderBottom: "1px solid var(--line)", fontSize: 14.5 }}>
                    <span style={{ minWidth: 0 }}>
                      <b>{r.label}{check.time_per === "person" ? ` × ${r.qty}名` : ""}</b>
                      <span style={{ display: "block", fontSize: 14.5, color: "var(--sub)" }}>
                        {r.band ? `${r.band}・` : ""}{yen(r.unit)} / {r.dur}分
                      </span>
                    </span>
                    <strong className="num" style={{ whiteSpace: "nowrap" }}>{yen(r.total)}</strong>
                  </div>
                ))}
              </div>
            );
          })()}
          <table className="nox-olines" style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>{/* ★便 X-8-7 (b): ≤899px は 1 行を 2 段に（.nox-olines） */}
            <tbody>
              {groupLines(orderLines(lines)).map((grp) => { /* ★便 P173（裁定391）: セット→延長→指名群→手数料→商品（注文順）→割引・★便 GV-C C-4（370 追補1）: 同一商品の連続行は ×N（代表＝最後の行＝削除は 1 ずつ） */
                const l = grp.rep;
                const isDisc = l.kind === "discount"; // ★F3c: 承認割引（正の値・表示は −・削除不可＝承認経由のみ）
                // キャストドリンク（mig0070）: 凍結値で判定＝DB（check_close / proxy）と同じ真実を見る。
                const isExempt = l.back_snapshot?.back_exempt === true;
                const claim = claims.find((c) => c.check_line_id === l.id);
                return (
                  <tr key={l.id} className={splitOn ? "nox-grpline" : undefined} data-pay-group={splitOn ? l.pay_group : undefined} style={{ borderBottom: "1px solid var(--line)", ...(splitOn ? { ["--grp" as string]: t.payGroupColorOf(l.pay_group) } : {}) }}>{/* ★S（12/18 13:58）: 分けた伝票だけ、行の左の端に会計の色の線（CSS .nox-grpline） */}
                    {/* E8-1 ⑦ → E8-1b F5: バッジタップで付け替え（mig0091・time_auto/discount/入金後は非活性） */}
                    <td className="g" style={{ padding: 6 }}>
                      {splitOn && (
                        l.time_auto || isDisc || lineGate(l.pay_group) || !!l.split_src_line_id /* ★0357: 分けた行は窓で直す（split line） */ || check?.status !== "open" || orderOnly ? ( /* ★0231（相談役 11/27 12:10）: 段階 1 は付け替えない（印だけ） */
                          <span className="nox-grptag" style={{ ...t.tag, fontSize: 14, ...t.payGroupTagStyleOf(l.pay_group), fontWeight: 800 }}
                            title={l.time_auto ? "時間料金は会計Aから動かせません" : ""}>
                            {l.pay_group}{/* ★S: 動かせない行は色の札に字だけ（▾ なし） */}
                          </span>
                        ) : (
                          <button type="button" className="nox-grptag"
                            style={{ ...t.tag, fontSize: 14, ...t.payGroupTagStyleOf(l.pay_group), fontWeight: 800,
                              cursor: "pointer", fontFamily: "inherit", minHeight: 32 }}
                            title="タップで会計を付け替え" aria-label={`会計${l.pay_group}（押すと付け替え）`}
                            onClick={() => setGroupPick(l.id)}>
                            {l.pay_group} ▾{/* ★S（12/18 13:58）: 押せる事が分かる形「A ▾」・色の札（押した時の動きは今のまま） */}
                          </button>
                        )
                      )}
                    </td>
                    <td className="nm" style={{ padding: 6, color: isDisc ? "var(--bad)" : "var(--ink)" }}>
                      {l.fee_kind === "vip_charge" ? vipLineLabelOf(l.name_snapshot) : l.name_snapshot}
                      {mig0283On() && check.status === "open" && !orderOnly && !lineGate(l.pay_group) && lineQtyFixableOf(l, check as unknown as { set_unit?: string | null; ext_unit?: string | null; time_per: string; vip_charge_unit?: string | null; vip_ext_snap?: { unit?: string | null } | null }, mig0286On() /* ★0286: VIP の行も */) && splitFamilyOf(l.id, lines).members.length <= 1 /* ★便 B の画面の便（0357）: 分けた家族の行は人数を直さない（分ける窓で直す＝split line） */ && (
                        <button type="button" data-line-qty={l.id} style={{ ...btnLight, padding: "0 6px", fontSize: 14, marginLeft: 6 }} onClick={() => setQtyFix({ id: l.id, name: l.name_snapshot, qty: l.qty, busy: false, msg: null })}>{LINE_QTY_LABEL}</button>
                      )}
                      {check.status === "open" && !orderOnly && !lineGate(l.pay_group) && (() => { const fam = splitFamilyOf(l.id, lines); const root = fam.root; if (!root || !splitShownOf(l, lineQtyFixableOf(root, check as unknown as { set_unit?: string | null; ext_unit?: string | null; time_per: string; vip_charge_unit?: string | null; vip_ext_snap?: { unit?: string | null } | null }, mig0286On()), fam.members)) return null; return (
                        <button type="button" data-line-split={l.id} style={{ ...btnLight, padding: "0 6px", fontSize: 14, marginLeft: 6 }} onClick={() => setSplitWin({ id: root.id, name: root.name_snapshot, src: root.pay_group || "A", want: splitTotalOf(splitCountsOf(fam.members)), counts: splitCountsOf(fam.members), busy: false, msg: null, change: null })}>{SPLIT_LABEL}</button>
                      ); })()}{/* ★便 B の画面の便（相談役 12/21 夕・0357）: 人数の行（元の行と分けた行）から開く */}{/* ★束 E-2（0283・12/8 の人数の決め）: セットの行と延長の行の「人数を直す」 */}{/* ★便 X13-G W-14 ④: 明細の語＝VIP 料金 ★332: 延長 1 回あたりの行は「VIP 料金（延長）」（自動延長は #n つき） */}
                      {/* R-2a-1: 指名料行は**対象キャスト名を併記**＝同じキャストに2行あるのか、
                          別々のキャストに1行ずつなのかを明細だけで判別できるようにする（表示のみ）。
                          ★同伴料行（fee_kind='dohan'）は cast_id=null で名前を出せない＝R-2b で紐づける。 */}
                      {isShimeiLine(l) && l.cast_id && (
                        <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--champ)", marginLeft: 6 }}>
                          {castName(l.cast_id)}
                        </span>
                      )}
                      {/* ★0169（裁定341・便 P169）: 行の区分表示＝本指名に切り替えた記録（kind_changed_at）より前に出たドリンク行は
                          「場内の率（切替前）」の印（check_close と同じ判定＝行の created_at < kind_changed_at）。率変更（apply）で記録が消えると印も消える。 */}
                      {l.product_id && (l.kind === "drink" || l.kind === "champ" || l.kind === "bottle") && !!l.created_at
                        && noms.filter((n) => n.nom_kind === "hon" && n.kind_changed_at && l.created_at! < n.kind_changed_at).map((n) => (
                          <span key={n.cast_id} style={{ ...t.tag, fontSize: 14, padding: "1px 6px", marginLeft: 6, color: "var(--sub)", borderColor: "var(--line2)" }}
                            title="本指名への切替より前に出た行＝場内の率で計算（非遡及）">
                            {castName(n.cast_id)} {NOM_LABEL[n.prev_kind ?? "jonai"]}の率（切替前）
                          </span>
                        ))}
                      {/* ★mig0129（裁定119）: セット行に凍結の適用ルール名を併記（not null のときのみ・
                          区分バッジと同系の控えめ表示。name null ルール/フォールバック/旧伝票は非表示） */}
                      {l.time_auto && l.fee_kind === "set" && check?.set_rule_name && (
                        <span style={{ display: "block", fontSize: 14.5, color: "var(--sub)", marginTop: 2 }}>
                          適用: {check.set_rule_name}
                        </span>
                      )}
                      {/* ★便 P173（裁定386）: セット料金の行に「確定」（checks.set_frozen）・（裁定393）手数料行に「お客様負担」 */}
                      {l.fee_kind === "set" && check?.set_frozen && (
                        <span style={{ display: "block", fontSize: 14, color: "var(--ink)", fontWeight: 700, marginTop: 2 }} data-set-frozen-line="1">確定<HelpQ spot="check.set_frozen" /></span>
                      )}
                      {l.fee_kind === "pay_fee" && (
                        <span style={{ display: "block", fontSize: 14.5, color: "var(--sub)", marginTop: 2 }}>お客様負担<HelpQ spot="check.fee_line" /></span>
                      )}
                    </td>
                    {/* E8-1b F1: person 制の時間行は「×N名」（qty=units=人数の意味を明示） */}
                    <td className="up" style={{ ...t.num, padding: 6, textAlign: "right", color: "var(--sub)" }}>
                      {isDisc ? "" : <span className="nox-nb">{`${yen(l.unit_price_snapshot)} × ${grp.qty}${l.kind === "time" && check?.time_per === "person" ? "名" : ""}`}</span>}{/* ★便 4 の 4-2: 単価と数は 1 つの塊（途中で折らない） */}
                    </td>
                    <td className="am" style={{ ...t.num, padding: 6, textAlign: "right", color: isDisc ? "var(--bad)" : "var(--ink)" }}>
                      <span className="nox-nb">{isDisc ? `−${yen(grp.total)}` : yen(grp.total)}{taxMk && <small className="nox-taxmark">{exclTax ? "税抜" : "税込"}</small>}</span>{/* ★便 X13-G W-15 */}
                    </td>
                    {/* キャストドリンク列＝除外指定の行だけに出す（非除外は空セル＝既存行の見え方は不変） */}
                    <td className="cd" style={{ padding: 6 }}>
                      {/* ★裁定370（GV-21・便 GV-A）: 商品行の「お客様」チップ（未指定＝灰／指定済み＝金枠）→タップで 368 と同じモーダル。料金行（セット・延長・指名料・サービス料）には出さない。保存先＝注文行の customer_id（不変） */}
                      {check && check.status === "open" && !(orderOnly && keptLineIds.has(l.id)) /* ★0231（相談役 11/27 12:10）（13:20 の 3）: キープの付いた行の付け替えは段階 2 */ && customerChipLineOf(l) && customerChipVisibleOf(l, { checkCustomers: custNames.size, splitOn }) && ( /* ★便 GV-C C-4（370 追補1）: ボトル・複数のお客様・会計分割のときだけ */
                        <button type="button" className={`nox-custchip${l.customer_id ? " on" : ""}`} data-cust-chip={l.customer_id ? "1" : "0"} disabled={claimBusy}
                          onClick={() => setCustPick({ lineId: l.id, lineName: l.name_snapshot, isBottle: l.kind === "bottle", currentCustomerId: l.customer_id ?? null })}>
                          {customerChipLabelOf(l.customer_id ? custNames.get(l.customer_id) ?? "お客様" : null)}
                        </button>
                      )}
                      {/* ★裁定368（便 GV-A）: キープ登録で伝票にお客様が居ないときも顧客セクションへ飛ばず同じモーダル（onNeedCustomer）。★裁定314（便 X-8-10）: ボトル種商品の行に「キープ」→伝票の顧客から選択→bottle_keep_register→「キープ済み」。顧客未付与なら指名・席タブへ */}
                      {l.kind === "bottle" && check && (orderOnly /* ★0231（相談役 11/27 12:10）: 段階 1 はキープを登録しない */ || (check.status !== "open" && !keptLineIds.has(l.id) && !isManagerUp) /* ★裁定543-5（キープの行を読める人）・Agoora 11/29 の決め 3（B）: 開いていない伝票の「キープ」は店長以上にだけ残す（印は出す）＝レジの線の人は開いている伝票のキープだけ読める＝印が読めない行に 2 本目を登録させない。店長以上は自店のキープを全部読める＝印が出る */ ? null :
                        <LineKeepButton storeId={check.store_id} checkId={check.id} lineId={l.id} productId={l.product_id} lineName={l.name_snapshot}
                          lineCustomerId={l.customer_id} kept={keptLineIds.has(l.id)} noNew={castSelf} /* ★340（12/8） */
                          onDone={async (text) => { setMsg({ to: MSG_DETAIL, kind: "ok", text }); await loadCheck(check.id); }}
                          onNeedCustomer={() => setCustPick({ lineId: l.id, lineName: l.name_snapshot, isBottle: true, currentCustomerId: l.customer_id ?? null })} />
                      )}
                      {isExempt && (claim ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
                          <span style={{ fontSize: 14.5, fontWeight: 700, color: "var(--champ)" }}>
                            {castName(claim.cast_id)}
                          </span>
                          <span style={{ ...t.num, fontSize: 14, color: "var(--sub)" }}>{yen(claim.back_amount)}</span>
                          {/* 取消は open のときだけ描画＝close 後は導線ごと消す（押せるのに弾かれる形にしない） */}
                          {check?.status === "open" && !castSelf && (/* ★0231（相談役 11/27 12:10）: キャスト本人には出さない（申告の取消はマイページ） */
                            <button onClick={() => void claimVoid(claim.id)} disabled={claimBusy}
                              style={{ ...btnLight, padding: "1px 7px", fontSize: 14 }}>取消</button>
                          )}
                        </span>
                      ) : check?.status === "open" && drinkCountBackOn(storeSj) ? ( /* ★便 ON-2（CANON ⑨）: OFF の店は行の「誰のドリンクか」ボタンを出さない */
                        /* E8-1 ⑤: 行内 select → CastPicker モーダル（#8 のタップ時モーダルと共用）。
                           選択自体は制限しない＝指名外のキャストが運んだケースも実務では起きるため。 */
                        castSelf ? null /* ★0231（相談役 11/27 12:10）: キャスト本人には「キャストに付ける」を出さない（申告はマイページ） */ : <button onClick={() => { setClaimMsg(null); setDrinkPick({ mode: "line", lineId: l.id }); }}
                          disabled={claimBusy}
                          style={{ ...btnLight, padding: "2px 8px", fontSize: 14.5, whiteSpace: "nowrap" }}>
                          キャストに付ける
                        </button>
                      ) : null)}
                    </td>
                    <td className="op" style={{ padding: 6 }}>
                      {isDisc ? (
                        <span style={{ fontSize: 14, color: "var(--sub)" }}>承認割引</span>
                      ) : l.time_auto ? (
                        /* R-2a-2（モック autohead の locked）: 自動管理の時間行は削除ボタンを出さない。
                           判定は行の凍結 time_auto（auto 店の set/延長ブロック＋manual 店の開卓 set 行）。
                           他の行の削除条件は不変。 */
                        <span style={{ ...t.tag, fontSize: 14, color: "var(--sub)", borderColor: "var(--line2)" }}
                          title="自動計算の時間料金行です（時間の訂正は会計タブ・伝票の訂正は取消から）">
                          削除不可
                        </span>
                      ) : orderOnly ? null /* ★0231（相談役 11/27 12:10）: 段階 1 は行を消さない（自分が入れた行だけ消せる形は後の mig＝ADDED_BY.md） */ : (
                        <button
                          onClick={() => removeLine(l.id) /* ★便 GV-C C-4: 集約行は最後の 1 行を消す（×N→×N−1） */}
                          disabled={lineGate(l.pay_group) || (mig0283On() && removeBlockedByCopyOf(l, copies, paidGroupSet) != null) || (mig0283On() && (check as { ext_rule_ver?: number | null }).ext_rule_ver === 2 && extLineOfV2(l)) || (check.ext_rule_ver === 2 && extLinkedOf(l, exts)) /* ★束 E-3 版 3（U1）: 回に結ばれた行（自動の行も）＝サーバの exists の鏡 */ /* ★束 E-2 版 2 の f：'use ext cancel' の先回り */}
                          data-remove-ext-v2={(mig0283On() && (check as { ext_rule_ver?: number | null }).ext_rule_ver === 2 && extLineOfV2(l)) || (check.ext_rule_ver === 2 && extLinkedOf(l, exts)) ? "1" : undefined}
                          data-remove-blocked={mig0283On() ? (removeBlockedByCopyOf(l, copies, paidGroupSet) ?? "") : undefined}
                          title={lineGate(l.pay_group) ? (mig0281On() ? LEAVE_REMOVE_PAID_JA : "入金後の訂正は取消（void）で") : mig0283On() ? ({ "group paid": LEAVE_REMOVE_COPY_PAID_JA, "time line": LEAVE_REMOVE_COPY_TIME_JA } as Record<string, string>)[removeBlockedByCopyOf(l, copies, paidGroupSet) ?? ""] ?? (((check as { ext_rule_ver?: number | null }).ext_rule_ver === 2 && extLineOfV2(l)) || (check.ext_rule_ver === 2 && extLinkedOf(l, exts)) ? EXT_V2_REMOVE_JA : "") : ""}
                          style={{ ...btnLight, padding: "2px 8px", fontSize: 14, color: "var(--danger)", border: "1.5px solid var(--danger)", fontWeight: 800, whiteSpace: "nowrap" }} data-line-del="1" /* ★見やすさ 1（色の決まり）: 削除は赤い枠＋赤い字 */
                        >
                          削除
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {/* キャストドリンクの起票/取消エラー（握り潰さない＝seatMsg と同流儀で行の直下に出す） */}
          {claimMsg && <Toast msg={claimMsg} style={{ margin: "8px 0 0" }} />}
          {/* 段0R 第1陣: planA .sumrow＝明細の下に伝票サマリ。★表示のみ。
              値は会計タブの「会計（伝票グループ別）」と同一の groupInfo（小計 bx・割引 disc・
              請求 due＝groupDue）を group 横断で合計しただけで、新しい計算ロジックは作っていない。
              合計行（.total）は白太 22px＝planA の見出し扱い。会計タブのテーブルは従来どおり残置。 */}
          {/* E8-1 #7: モック totals の6行構成へ（セット・延長／商品・指名ほか／小計／割引／サ料・端数調整／
              合計＋内消費税）。サ料は due−net の逆算＝丸め・端数調整込みで会計タブの請求と必ず一致。
              内税は receipt.ts の taxOf（印刷レシートと同式）＝新しい計算は作らない。 */}
          {(() => {
            const twoCls = twoClassSumsOf(lines); // ★便 P173（裁定391）: 小計 2 行＝「セット・延長・指名」「商品」（日報・分析と同じ分類）
            return (
              <>
                <div className="nox-sumrow" data-sum-upper="1"><span>セット・延長・指名</span><span className="num">{yen(twoCls.upper)}</span></div>
                <div className="nox-sumrow" data-sum-products="1"><span>商品</span><span className="num">{yen(twoCls.products)}</span></div>
                <div className="nox-sumrow">
                  <span>割引</span>
                  <span className="num" style={sumDisc > 0 ? { color: "var(--bad)" } : undefined}>
                    {sumDisc > 0 ? `−${yen(sumDisc)}` : "—"}
                  </span>
                </div>
                {/* ★便 X13-G W-15: 外税＝小計（税抜）→サービス料（税抜）→消費税（外税 10%）→合計（税込）／内税＝サービス料→合計（税込）→うち消費税。値は dueBreakdownOf（groupDueFull の分解＝合計は従来と同じ） */}
                {sumBd.payFee > 0 && <div className="nox-sumrow" data-sum-payfee="1"><span>うちカード手数料（伝票に加算）</span><span className="num">{yen(sumBd.payFee)}</span></div>}
                <div className="nox-sumrow" data-sum-net="1"><span>小計{taxMk}</span><span className="num">{yen(sumBd.net)}</span></div>
                <div className="nox-sumrow" data-sum-service="1">
                  <span>サービス料（{check.service_rate}%）{exclTax ? "（税抜）" : ""}</span>
                  <span className="num">{yen(sumBd.service)}</span>
                </div>
                {exclTax && <div className="nox-sumrow" data-sum-tax="1"><span>消費税（外税 10%）</span><span className="num">{yen(sumBd.tax)}</span></div>}
                {sumBd.rounding !== 0 && <div className="nox-sumrow"><span>端数調整</span><span className="num">{sumBd.rounding > 0 ? "" : "−"}{yen(Math.abs(sumBd.rounding))}</span></div>}
                {sumBd.allIn > 0 && <div className="nox-sumrow" data-sum-allin="1"><span>料金（税・サービス料込）</span><span className="num">{yen(sumBd.allIn)}</span></div> /* ★0210 v2: 込みの額（サ料・税・丸めを足さない）＝DB check_group_due と同じ段 */}
                <div className={`nox-sumrow total${headUnpaid ? " unpaid" : ""}`} data-sum-total="1"><span>合計（税込）</span><span className="num">{yen(sumDue)}</span></div>
                {headPaid > 0 && (<>{/* ★見やすさ 1（4）: 入金がある時は「入金済み −¥」と「残り ¥」（赤・合計と同じ大きさ） */}
                  <div className="nox-sumrow paid" data-sum-paid={headPaid}><span>入金済み</span><span className="num">−{yen(headPaid)}</span></div>
                  <div className="nox-sumrow total rest" data-sum-rest={headRem}><span>残り</span><span className="num">{yen(headRem)}</span></div>
                </>)}
                {!exclTax && sumBd.tax > 0 && (
                <div className="nox-sumrow" style={{ borderTop: 0 }}>
                  <span style={{ color: "var(--sub)", fontSize: 14.5 }}>うち消費税（内税 10%）</span>
                  <span className="num" style={{ color: "var(--sub)", fontSize: 14.5 }}>{yen(sumBd.tax)}</span>
                </div>
                )}
              </>
            );
          })()}
        </div>
        )}

        {/* 会計（段R2: 会計タブ） */}
        {dtab === "pay" && (
        <div className="nox-cardtop" style={card}>
          {/* ★DP1 P2 b#38（裁定 DP1-⑧）: モックの会計3段（会計へ進む → 支払方法 → 会計を完了）へ
              **表示だけ**を寄せる。★check_pay / check_close の呼び出し・引数・金額計算・呼び出し順序は
              1文字も変えていない＝下の段見出しは「今どの段か」を **既存 state から導出して描くだけ**
              （payments.length と allCovered のみを読む・新しい state も分岐も作らない）。 */}
          {(() => {
            const step = payStepNow; // ★便 A の l: 段の求め方は上の payStepNow 1 か所（式は前と同じ）
            const STEPS = [[1, "請求を確認", "請求"], [2, "入金", "入金"], [3, "会計を完了", "完了"]] as const; // ★便 A の j（相談役 12/19 14:38）: 3 つ目＝狭い幅（〜640）の字
            return (
              <div className="nox-paysteps" data-pay-steps={step} style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6, marginBottom: 12 }}>
                {STEPS.map(([n, label, short]) => (
                  <div key={n} data-pay-stepchip={n} data-pay-step-on={n === step ? "1" : undefined} style={{
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 7, padding: "7px 6px", minWidth: 0, whiteSpace: "nowrap",
                    borderRadius: 7, fontSize: 14, fontWeight: n === step ? 800 : 700,
                    border: `1px solid ${n === step ? "var(--primary-fill)" : "var(--line)"}`,
                    background: n === step ? "var(--primary-fill)" : "transparent",
                    color: n === step ? "#fff" : n < step ? "var(--v2-text)" : "var(--sub)",
                  }}>{/* ★便 A の j（相談役 12/19 14:41 の 3）: 今いる段＝青の塗りと白の太字（金の塗りはやめた＝金は題だけ）。済んだ段（✓・ふつうの字）と先の段（番号・薄い字）は今の形のまま */}
                    <span className="num" style={{ fontWeight: 900 }}>{n < step ? "✓" : n}</span><span className="nox-paystep-long">{label}</span><span className="nox-paystep-short">{short}</span>
                  </div>
                ))}
              </div>
            );
          })()}
          <h3 style={{ ...t.cardTitle, margin: "0 0 8px", display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6 }}>① 請求を確認（会計ごと）<HelpQ spot="check.groups" note={dueHeadTip} /></h3>{/* ★便 A の j（相談役 12/19 14:38）: 題は「会計ごと」・「（税・サ込）」の字は消さずに ⓘ 集計方法の中へ移した */}{/* ★字の便 2: 説明は［？］NX-0160 へ */}
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table style={{ borderCollapse: "collapse", fontSize: 14, marginBottom: 10 }}>
            <thead>
              <tr>
                <th style={{ ...t.th, whiteSpace: "nowrap" }}>会計</th>
                <th style={{ ...t.th, whiteSpace: "nowrap" }} data-due-head="1" title={dueHeadTip}>請求</th>{/* ★裁定375（GV-B W-5）: 4 列＝伝票／請求／入金済／残額。★便 SH-UI-c2 C2-12: 見出し＝外税の店「税・サ込」・内税の店「サ込・内税」（値は明細の「合計（税込）」と同じ due） */}
                <th style={{ ...t.th, whiteSpace: "nowrap" }}>入金済み</th>
                <th style={{ ...t.th, whiteSpace: "nowrap" }}>残り</th>
              </tr>
            </thead>
            <tbody>
              {groupInfo.map((gi) => (
                <tr key={gi.g}>
                  <td style={{ ...t.td, whiteSpace: "nowrap" }} data-due-grp={gi.g}><span className="nox-grpdot" aria-hidden="true" style={{ background: t.payGroupColorOf(gi.g) }} />{gi.g}</td>
                  <td style={{ ...t.td, ...t.num, fontWeight: 700, color: "var(--v2-text)" }}>{yen(gi.due)}</td>
                  <td style={{ ...t.td, ...t.num }}>{yen(gi.paid)}</td>
                  <td style={{ ...t.td, ...t.num, color: gi.remaining > 0 ? "var(--bad)" : "var(--ok)" }}>{yen(gi.remaining)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {/* E8-1 ④/⑦: 1行フォーム → 会計分けセグメント（現行位置）＋入金モーダル（BANZEN 型）。
              送る引数（check_pay の7引数）は不変＝入力 UI の置換のみ。 */}
          {/* ★裁定375（GV-B W-5）: 1 画面 1 ステップ＝①請求表→「入金へ進む」主（入金モーダル＝支払方法セグメント→金額（既定残額・数字キーパッド）→「入金する」主）・「会計を分ける」副。残額 0 で両ボタン非表示＝履歴だけ残し③へ */}
          {/* ★M-136（2026-11-10）: 「入金へ進む」と「会計を分ける」は会計タブの先頭（data-pay-head）へ移した */}
          {/* ★台帳 #37（裁定 2026-07-17）: void 伝票の payments は無印（status 列を持たない）＝
              日次集計は checks.status='closed' の join で自動除外・端末側の返金で端末日計も減るため突合は成立する。 */}
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            {payments.map((p) => (
              <span key={p.id} style={{ ...t.num, fontSize: 14, color: "var(--sub)" }}>
                [{p.pay_group}] {METHOD_LABEL[p.method]}{p.method_detail ? `（${p.method_detail}）` : ""}{isPrepayRow(p) ? "（途中でお帰りの方の先払い）" : ""} {yen(p.amount)}
                {p.tendered != null ? `（預 ${yen(p.tendered)}・釣 ${yen(p.tendered - p.amount)}）` : ""}
              </span>
            ))}
          </div>
          {/* B4 裁定(f): close フローの促し注記のみ（自動実行しない）。auto かつ open のときだけ表示。 */}
          {timeMode === "auto" && check.status === "open" && (
            <p style={{ fontSize: 14, color: "var(--gold2)", fontWeight: 800, margin: "10px 0 0" }} data-time-stale="1">時間料金が古い<HelpQ spot="check.time_stale" /></p>
          )}
          {/* 動線改修v3: モック .payrow＝主ボタン＋戻るの2列（≤641 で下部 sticky・safe-area 対応）。
              ★会計完了はハンドラも充足判定による disabled も文言も1文字も変えていない。
                「← フロア」は backbar と同じ既存 closeDetail の再利用（新規ロジックなし）。 */}
          {allCovered && (/* ★裁定375: ③＝「会計を完了」主・「← フロア」副（残額があるうちは非表示＝①②で案内） */
          <div data-pay-step="3">
          <h3 style={{ ...t.cardTitle, margin: "14px 0 4px" }}>③ 会計を完了</h3>
          <p style={{ margin: "0 0 8px", fontSize: 14.5, color: "var(--sub)", lineHeight: 1.6 }}>すべての伝票の残額が 0 になりました。完了すると伝票が締まります。</p>
          {closeOverstayBlock && <div data-pay-close-block="1"><Message kind="error" style={{ margin: "0 0 8px" }}>{CLOSE_BLOCK_OVERSTAY_JA}</Message></div>}{/* ★束 E-2 版 2 の e */}
          <button type="button" onClick={closeCheck} disabled={!allCovered || closeOverstayBlock} style={t.btnPrimary56} data-pay-close="1">会計を完了</button>
          <div style={t.btnRow48}><button type="button" style={t.btnSecondary48} onClick={() => void closeDetail()}>← フロア</button></div>
          </div>
          )}
          {allCovered && (/* ★2026-11-13（相談役 A）: 残額 0 のあいだ「会計を完了」を画面の下に固定（下のナビのすぐ上・.nox-st-bar と同じ型）＋最後の行と重ならない余白 */
          <><div className="nox-paydone-spacer" aria-hidden="true" /><div className="nox-paydone-bar" data-pay-close-bar="1"><button type="button" onClick={closeCheck} disabled={!allCovered || closeOverstayBlock} title={closeOverstayBlock ? CLOSE_BLOCK_OVERSTAY_JA : undefined} style={t.btnPrimary56} data-pay-close-fixed="1">会計を完了</button></div></>
          )}
        </div>
        )}
          </div>
        </div>
      </div>
      ) : (
      /* ── フロアビュー（全幅）＝承認キュー・レシート印刷・卓・ボトルキープはこちらに残置 ── */
      <>
      {/* F3f: ドリンク申告の承認キュー（pending 0 件 or 権限なしなら自身で非表示＝RLS 任せ） */}
      {!castSelf && <DrinkClaimQueue storeId={storeId} />}{/* ★161（12/8）: キャスト本人のセッションには出さない（承認・却下は drink_claim_decide がキャストを断る・キャストの申告はマイページ） */}
      {/* F4b: 会計クローズ後のレシート印刷カード（printer_enabled の店のみ表示＝fail-closed） */}
      {printCard && (
        <section className="nox-cardtop" style={{ ...card, width: "100%" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            {/* 段R2 可読性: 見出しは白（金は選択・主ボタン・バッジの3役のみ） */}
            <h2 style={{ fontSize: 14.5, fontWeight: 800, color: "var(--v2-text)", margin: 0 }}>
              レシート印刷（伝票 {printCard.checkId.replace(/-/g, "").slice(0, 8)}）
            </h2>
            {printCard.groups.map((g) => (
              <span key={g} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <button style={btnDark} onClick={() => void enqueuePrint(printCard.checkId, g)}>
                  {printCard.groups.length > 1 ? `グループ${g} を印刷` : "レシート印刷"}
                </button>
                {printMsg[g] && (
                  <span style={{
                    fontSize: 14, fontWeight: 700, borderRadius: 999, padding: "2px 9px",
                    color: printMsg[g].startsWith("失敗") || printMsg[g].includes("無効") ? "var(--danger-ink)" : "var(--gold)",
                    background: "var(--card2)", border: "1px solid var(--line2)", whiteSpace: "nowrap",
                  }}>{printMsg[g]}</span>
                )}
              </span>
            ))}
          </div>
          <div className="nox-actions" data-print-card-actions="1" style={{ marginTop: 8 }}>{/* ★便 A M-66: 閉じるは中央（教訓133） */}
            <button style={btnLight} onClick={() => setPrintCard(null)}>閉じる</button>
          </div>
        </section>
      )}
      {/* 卓一覧（段R2: 縦積みリスト → タイルグリッド。正本 planA の .seats/.seat）。
          ★onClick は openSeat のまま＝押したときの挙動は1文字も変えていない。
          追加表示は 会計金額（checks.total）と 着卓キャスト顔（check_nominations）＝どちらも既存可視面。 */}
      {/* nox-regfloor＝2カラム時に1列目を受け持つマーカー。旧 flex 時代の flex/minWidth 指定は
          grid では死んでいる（幅は列が決める）ので撤去＝段0R その5「幅は親が決める」と同型。 */}
      <section className="nox-cardtop nox-regfloor" style={card}>
        <div className="nox-floorhead">{/* ★便 5（A-3・A-4）: 左＝全体 使用中 N / M 卓・右＝丸い札の絞り込み（働きと選びを覚えるのは前の席種のタブのまま） */}
        <h2 style={{ ...t.cardTitle, display: "flex", alignItems: "center", gap: 8, margin: 0, color: "var(--v2-text)" }} data-floor-head="1">{/* ★便 E（相談役 12/21 夜の 13 の 2）: 1 行目は店ぜんぶ＝「全体 使用中 3 / 6 卓」・金の「卓」の字は外した */}
          {FLOOR_ALL_LABEL}
          <span style={{ fontSize: 16, fontWeight: 700, color: "var(--v2-muted)" }}>
            使用中 <span className="num" data-floor-used="1" style={{ color: "var(--v2-text)", fontSize: 22, fontWeight: 900 }}>{seats.filter((x) => !!openMap[x.id]).length}</span> / {seats.length} 卓{/* ★見やすさ 1: 数は 22px の白い太字。数えるのは今の店の卓だけ（前は Object.keys(openMap)＝オーナーが 2 号店を見ると他店の開いた伝票も数えた・12/18 の写しで 6 / 6 と出た） */}
          </span>
        </h2>
        {seatTabs.length > 0 && (
          <div className="nox-seatpills" role="tablist" aria-label="席種" data-seat-tabs="1">
            {seatTabs.map((tb) => (
              <button key={tb.key} type="button" role="tab" aria-selected={seatTabNow === tb.key} data-seat-tab={tb.key} className={seatTabNow === tb.key ? "on" : undefined} onClick={() => pickSeatTab(tb.key)}>
                {tb.label} <span className="num">{tb.used} / {tb.total}</span>
              </button>
            ))}
          </div>
        )}
        </div>
        {mig0210On() && (() => { // ★0210（起票140）: 時間の卓（時間で終わりの初回の卓で時間を過ぎた卓）＝押すとその卓
          const od = overdueTablesOf(seats.filter((s) => openStarted[s.id] && openTime[s.id]).map((s) => ({ seat: s, firstVisit: openTime[s.id].firstVisit, timeEnd: openTime[s.id].timeEnd, startedAtMs: new Date(openStarted[s.id]).getTime(), setMin: openTime[s.id].setMin })), nowMs);
          return od.length > 0 ? (
            <div data-first-visit-overdue="1" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, margin: "0 0 10px", color: "var(--bad)", fontWeight: 700, fontSize: 14.5 }}>
              時間の卓 <span className="num">{od.length}</span>
              {od.map((x) => <button key={x.seat.id} type="button" style={{ ...btnLight, fontSize: 14.5 }} onClick={() => void openSeat(x.seat)}>{x.seat.name}</button>)}
            </div>
          ) : null;
        })()}
        {/* ★DP1 P2 b#9: フロアの卓グリッドはモック `.tables` の列数規約（8/4/2）へ＝`.floor` 修飾子。
            席選択モーダル（:1259）は素の .nox-seatgrid のまま＝狭い器に 8列を出さない。 */}
        {/* ★席種のタブ（Agoora 12/1 19:21）: 「すべて」＋その店にある席種・各タブに 使用中／全部（見出しと同じ数え方）。中央・「卓席・会計｜予約」と同じ .nox-seg・幅が足りなければ横に送る */}
        {/* ★見やすさ 2 の O: 席種のタブは頭の 2 行目へ移した（data-head-row2） */}
        {/* ★v2（Agoora 12/1 19:26）: 「すべて」のタブ＝席種ごとの見出し（席種の名前＋使用中 n / m）で区切る・無い席種の見出しは出さない・タブの無い店と席種のタブは見出し無しの 1 群（今のまま）。
            ★タイルの中身は字下げを変えずに残した（明日の束との当たりを小さくする） */}
        {seatGroups.map((g, gi) => (
        <Fragment key={g.key}>
        {g.head && floorGroupHeadShownOf(seatGroups) && (/* ★便 E（夜の 13 の 2）: 区分が 1 つだけの店は 1 行目と同じ数＝区分の見出しは出さない */
          <div data-seat-group-head={g.key} style={{ display: "flex", alignItems: "baseline", gap: 8, margin: `${gi === 0 ? 0 : 14}px 0 6px`, fontSize: 14.5, fontWeight: 800, color: "var(--v2-text)" }}>
            {g.head.label}
            <span style={{ fontSize: 14.5, fontWeight: 400, color: "var(--v2-muted)" }}>使用中 <span className="num" style={{ color: "var(--v2-text)" }}>{g.head.used}</span> / {g.head.total}</span>
          </div>
        )}
        <div className="nox-seatgrid floor" data-seat-group={g.key}>
          {g.seats.map((s) => {
            const cid = openMap[s.id];
            const busy = !!(cid || addMap[s.id]);
            const heads = cid ? (openNoms[cid] ?? []) : [];
            // 動線改修v3: 選択中ハイライト sel は撤去＝伝票を開くとフロア自体を描画しないため
            //   構造的に true になり得ない（TS も check を null に絞る）。モックも .seat:hover のみ。
            return (
              <button
                key={s.id}
                onClick={() => openSeat(s)}
                className={["nox-seat", busy ? "busy" : "", isVipSeatOf(s.kind) ? "vip" : "", openSeatTarget?.id === s.id || pickSeatId === s.id ? "sel" : ""].filter(Boolean).join(" ")} data-seat-sel={openSeatTarget?.id === s.id || pickSeatId === s.id ? "1" : undefined}
              >
                {/* ★見やすさ 1（相談役 12/18 04:15 の 2・紙 当てる形_見やすさ_1217.md 3 節の卓のカード）: 今ある物は全部残し、強弱だけ付けた。
                    頭の行＝卓の名前（24px）と席種の札・右に金額（24px）。一部入金の伝票は「残り ¥」（赤）と「入金済み ¥」（14px）・全額入金は緑の札「入金済み」（4 の案 a・見-12）。
                    「残り」は checks.total − 入金の和＝伝票の中の残り（会計ごとの max(0, 請求 − 入金) の和）と同じ（verify:nox-seat-remaining の 6 場面で確かめた）。入金が読めない時は今の合計のまま。 */}
                <div className="top">
                  <div className="nmrow"><span className="nm">{s.name}</span><span className="kind"><SeatKindTag kind={s.kind} /></span></div>
                  {cid && (() => {
                    const total = openTotal[cid] ?? 0; const paid = openPaid[cid] ?? 0;
                    if (paid > 0 && total - paid <= 0) return <div className="amtbox"><div className="amt num">{yen(total)}</div><span className="okpill" data-seat-paid="all">入金済み</span></div>;
                    if (paid > 0) return <div className="amtbox"><div className="amt rest num" data-seat-rest="1">残り {yen(Math.max(0, total - paid))}</div><div className="paidnote num">入金済み {yen(paid)}</div></div>;
                    return <div className="amtbox"><div className={`amt num${dueUnpaidOf(total, paid, openPaidKnown) ? " unpaid" : ""}`} data-seat-total="1">{yen(total)}</div></div>;{/* ★便 4 の 4: 支払いがない＝赤 */}
                  })()}
                </div>
                {/* ★便 S（S-5）: 伝票の最初のお客様を 1 行（長い名前は省略記号・未登録は出さない） */}
                {cid && (openCusts[cid]?.length ?? 0) > 0 && <div className="cust" data-seat-cust="1">{checkCustHeadOf(openCusts[cid])}</div>}
                {cid ? (
                  <>
                    {/* E8-1 #10: 人数（モック occupants・people は loadOpenMap で取得済み）。★見やすさ 1: 数は 18px 太・「名」「滞在」「分」は 14px の添え書き */}
                    <div className="stay num">
                      {openTime[s.id]?.people != null ? <><b>{openTime[s.id].people}</b>名　</> : ""}
                      {openStarted[s.id] ? <>滞在 <b>{elapsedMin(openStarted[s.id], nowMs)}</b> 分</> : "使用中"}
                    </div>
                    {/* R-A4（0089）: 常時カウントダウン。★見やすさ 1: もうすぐ（10 分より少ない）＝赤い地の札「あと N 分」＋「で延長」・延長中＝白い枠の札「延長 N 回目」＋「次まで N 分」・
                        過ぎた（初回の時間切れ・居続け）＝赤い地に ⚠ と白い枠。字は今のまま（初回・先払いの札の字は lib の関数のまま）。黄の札は使わない。 */}
                    {openStarted[s.id] && openTime[s.id] && (() => {
                      const fvb = mig0210On() ? firstVisitBadgeOf({ firstVisit: openTime[s.id].firstVisit, timeEnd: openTime[s.id].timeEnd, startedAtMs: new Date(openStarted[s.id]).getTime(), nowMs, setMin: openTime[s.id].setMin }) : null;
                      if (fvb) return <div className="tline num"><span data-first-visit-badge={fvb.tone} className={fvb.tone === "bad" ? "rpill over" : fvb.tone === "warn" ? "rpill" : "tword"}>{fvb.tone === "bad" ? "⚠ " : ""}{fvb.label}</span></div>; // ★0210（起票140）: 初回の卓の札
                      const pb = mig0285On() && openPrepay[s.id] ? prepayBadgeOf({ ...openPrepay[s.id], nowMs }) : null;
                      if (pb) return <div className="tline num"><span data-prepay-badge={pb.kind} className={pb.tone === "bad" ? "rpill over" : "tword"}>{pb.tone === "bad" ? "⚠ " : ""}{pb.label}</span></div>; // ★P（12/9）: 先払いの卓
                      const ts = timeStatusOf(new Date(openStarted[s.id]).getTime(), nowMs, openTime[s.id].setMin, openTime[s.id].extMin);
                      const toNext = Math.max(0, Math.ceil((ts.nextAtMs - nowMs) / 60_000));
                      return ts.inSet ? (
                        ts.remainMin < 10
                          ? <div className="tline num" data-seat-time="soon"><span className="rpill">あと {ts.remainMin} 分</span><span className="tword">で延長</span></div>
                          : <div className="tline num" data-seat-time="in"><span className="tword">あと <b>{ts.remainMin}</b> 分で延長</span></div>
                      ) : (
                        <div className="tline num" data-seat-time="ext"><span className="wpill">延長 {ts.blocks} 回目</span><span className="tword">次まで <b>{toNext}</b> 分</span></div>
                      );
                    })()}
                    {heads.length > 0 && (
                      <div className="heads">
                        {heads.slice(0, 4).map((cid2) => (
                          <CastAvatar key={cid2} name={castName(cid2)} url={photoUrls.get(cid2)} variant="flat" size={30} />
                        ))}
                      </div>
                    )}
                  </>
                ) : addMap[s.id] ? (
                  <div className="same">
                    {seats.find((h) => h.id === primaryOf[addMap[s.id]])?.name ?? "他卓"} と同一会計
                  </div>
                ) : (
                  <>
                    <div><span className="empty">空席</span></div>
                    <span className="enter" aria-hidden="true">入店を登録</span>{/* ★見やすさ 1（相談役 18:53 の 3）: カード全体が押せるのは今のまま・押せる事をボタンの形でも見せる（button の中なので span） */}
                  </>
                )}
              </button>
            );
          })}
        </div>
        </Fragment>
        ))}
        {/* R-1a: 描画点＝フロア。会計完了・伝票取消・開卓の失敗がここに出る。
            段2-1: 他4点と同じ基準へ＝色は kind から決める（muted 据置を解除）。 */}
        {msg?.to === MSG_FLOOR && (
          <Message kind={msg.kind === "ok" ? "success" : "error"} style={{ margin: "10px 0 0" }}>{msg.text}</Message>
        )}{/* ★裁定281（便 AB） */}
      </section>
      <p className="nox-reghint" data-reg-hint="1">{REG_FLOOR_HINT}</p>
      </>
      )}
    </div>
      )}
    </div>
  );
}
