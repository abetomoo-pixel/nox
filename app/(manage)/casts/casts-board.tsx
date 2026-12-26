"use client";

// キャスト管理ボード（F3d 体入採用 UI・モック「体入・採用管理」＋「新規キャスト登録」準拠）。
// 操作は全て RPC 経由＝trial_register/trial_update/trial_hire/trial_reject／cast_create。
// 真の防御は trials RLS（owner/manager 限定）＋各 RPC ゲート（UI は操作面）。
import HelpQ from "@/components/nox/help/help-q"; // ★見やすさ 1 の後半: 長い説明は「ⓘ 説明」（番号なしの HelpQ＝店の画面で InfoTip を直に使わない e(7c)）
import { jstToday, jstThisMonth, bizToday, cutoffHmOf } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import MonthStep from "@/components/ui/month-step"; // ★0274 の画面（裁定573-2・8／9）: 切替は月で選ぶ
import { planMonthDefaultOf, planMonthFromOf, planMonthRangeOf, planMonthLabelOf } from "@/lib/nox/cast/plan-switch"; // ★0274 の画面（8／9）
import { BAN_REDO_CONFIRM, BAN_REDO_DONE, RETIRE_OTHER_ROLE_NOTE_CAST, RETIRE_SESSIONS_WARN_NOTE, retireWarnOf } from "@/lib/nox/staff/retire-auth"; // ★束 L（12/3）: 食い違い 26・112
import { mig0201fOn } from "@/lib/nox/rules-0175/flag"; // ★0201f
import { MYNUMBER_DISCARD_NOTE_0201F, MYNUMBER_DUE_LABEL, MYNUMBER_IN_SERVICE_LABEL, MYNUMBER_LAST_PAY_YEAR_LABEL } from "@/lib/nox/mynumber/discard-text";
import { LoadMoreBar, useLoadMore } from "@/components/ui/load-more"; // ★便 M5b M-60
import { PIN_DIGITS_LABEL, PIN_MAX, PIN_SHAPE_RE } from "@/components/nox/pin-pad"; // ★M-179: 桁数は 1 か所の定数から
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import { UnitBox } from "@/components/ui/unit-input"; // ★0201c: 体入の条件の欄
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import AddButton from "@/components/ui/add-button"; // ★便 M5b M-55
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import { useCallback, useEffect, useState } from "react";
import { useLiveReload } from "@/lib/nox/ui/use-live-reload"; // ★便 GV-C C-12: focus／visibility／60 秒で再読込
import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import Toast, { Message, type MessageKind } from "@/components/ui/toast";
import { rpcErrJa, isRpcMissingError } from "@/lib/nox/ui/rpc-err";
import SegSelect from "@/components/ui/seg-select"; // ★0154 D6: 契約区分
import { dedAmountLabelOf, dedUnitLabelOf } from "@/lib/nox/payroll/deduction-labels"; // ★0195（裁定447 ④）: キャスト別の控除
import { WITHHOLDING_KIND_LABEL, WITHHOLDING_KIND_SELECT_NOTE, WITHHOLDING_KIND_SHORT, castTaxDiffNoteOf, defaultWithholdingKindOf, withholdingKindChoices, withholdingKindOf } from "@/lib/nox/payroll/withholding-kind"; // ★便 M3 M-21
import { mig0183On, mig0188On, mig0190On, mig0191On, mig0195On } from "@/lib/nox/rules-0175/flag"; // ★便 M3 M-21 // ★0190（裁定436 ①c）: 退店の失効（route）
import { NOTE_EMPLOYMENT, NOTE_LABOR, amountKeyOf, laborNoteNeeded, nextPeriodStartOf, overridesWithRule, payRuleLabelOf, payRuleOptionsOf, ruleOfOverrides, type Employment, planSwitchOverridesOf, planSwitchFromOf } from "@/lib/nox/cast/pay-rule"; // ★0154 D2／D6
import type { PayRule } from "@/lib/nox/pay";
// ★夜間便 N4（裁定282-2／282-3／287-3・0151 ★3）: 保証時給の表示用純関数（DB を知らない）
import { guaranteeStateOf, guaranteeBadgeOf, guaranteeEndNoteOf, addDays, mdOf, type PlanRowLike } from "@/lib/nox/cast/guarantee"; // ★便 L-3-1: 終了の注記
import { useIsDemo } from "@/lib/nox/demo/context"; // ★N7-2 ③: デモでは写真アップロード・招待・PW 再発行の導線を隠す
import Modal from "@/components/ui/modal";
import CastAvatar from "@/components/ui/cast-avatar";
import PhotoEdit from "@/components/ui/photo-edit"; // ★X-13-5: 写真の現在・変更・削除（スタッフ編集と同じ部品）
import { resolveOrgId, signCastPhotos, uploadCastPhoto } from "@/lib/nox/cast-photo";
import { removeCastPhoto } from "@/lib/nox/staff-photo"; // ★0162（裁定329／329 追補1・便 M5-1）: 削除＝storage.remove → clear_cast_photo
import type { Trial, CastLogin } from "./page";
import AdvanceOkuriForm from "@/components/nox/advance-okuri-form"; // ★裁定300-2: 前借り／送り実費の入口（cast 固定・共通部品・既存 RPC）
import DailyPayForm from "@/components/nox/daily-pay-form"; // ★0156（裁定309-6・便 V-4）: 日払いの発行（cast 固定・daily_pay_issue・源泉プレビュー）
import { issueDateDefaultOf } from "@/lib/nox/payroll/advance-okuri";
import { okuriModeOf, okuriFlatTiersOf, okuriTierLabelOf } from "@/lib/nox/shift/okuri-mode"; // ★裁定414（S-4）・追補（0180）: 送り区分
import { okuriTiersOn } from "@/lib/nox/rules-0175/flag"; // ★裁定414 追補（0180）
import { mig0201cOn } from "@/lib/nox/rules-0175/flag"; // ★0201c（裁定480・484）: 体入の条件・本採用／見送り
import { SET_CAST_TRIAL_RPC, TRIAL_DECIDE_RPC, TRIAL_HIRE_NEXT_PERIOD_NOTE, TRIAL_HIRE_NO_PLAN_NOTE, TRIAL_STORE_WAGE_MISSING_NOTE, trialCastArgsOf, trialCastColsOf, trialDecideArgsOf, trialStoreTermsOf } from "@/lib/nox/cast/trial-terms";
const CAST_RELOAD_COLS: string = okuriTiersOn() ? "id, name, user_id, photo_updated_at, is_active, store_id, left_on, rank_id, joined_on, kind, employment, employment_valid_from, shift_request_mode, okuri_tier" : "id, name, user_id, photo_updated_at, is_active, store_id, left_on, rank_id, joined_on, kind, employment, employment_valid_from, shift_request_mode";
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★便 P175-prep P-4
import AvailabilityEditor from "@/components/nox/availability-editor"; // ★便 P175-prep P-4（裁定397＋413）: 基本の働き方
import ContactChangesPanel from "@/components/nox/contact-changes-panel"; // ★便 ON-3（0176 ★4 400）: 連絡先の変更（未確認）
import { liffBindUrlOf, siteOriginOf } from "@/lib/nox/line/liff-endpoint";
import LineBindLink from "@/components/nox/line-bind-link"; // ★2026-11-16 夜（N6）: 招待リンクの QR
import ContractChip from "@/components/nox/contract-chip"; // ★便 D M-99 // ★便 ON-3（0176 ★1 401）: LINE 連携のリンク
import Picker from "@/components/nox/picker"; // ★裁定306-13: 待遇プランの候補（件数可変＝picker）
import { isSystemOn } from "@/lib/nox/store-systems";
import { firstInLastOut, isTodayWorking, todayStateOf, type TodayState } from "@/lib/nox/shift/today-row"; // ★裁定353（便 N1014 A-2）: 今日の状態＝今日タブと同じ純関数
import { bizDateOf } from "@/lib/nox/biz-date";
import { NORM_STATUS_COLOR, NORM_STATUS_LABEL, castNormStatusOf, currentWageOf, monthElapsedOf, normAxisOnPaceOf, normPacePctOf, normRateOf, wageTiersOf, type CurrentWage, type NormStatus } from "@/lib/nox/cast/current-wage"; // ★裁定374（GV-B W-4）: 今期の時給（プレビューと同じ純関数）・達成状況
import { SALES_SUBTOTAL_AXIS_LABEL, salesRpcOfSettings } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 達成状況の売上＝給与の判定と同じ売上（小計の店は小計）
import { mig0201qOn } from "@/lib/nox/rules-0175/flag"; // ★287: 売上の基準（0201q の鍵）
import { sumCastSales, type CastSalesRow } from "@/lib/nox/payroll/cast-sales"; // ★裁定374: 実績＝/mine と同じ合算（get_cast_sales 月レンジ）
import { CAST_NORM_READONLY_NOTE, CAST_NORM_SETTINGS_HREF, NORM_AXES, NORM_AXIS_LABEL, NORM_AXIS_UNIT, normAxesOf, normTargetsOf, planDefaultQuotaOf, resolveQuotaOf, shimeiScopeOf, resolveNormTargetsOf } from "@/lib/nox/store/norm-axes"; // ★裁定347／GV-2（0171・便 P171）: 継承・上書き・採用軸 // ★GV-3（便 N1013b B-8）: sys_norms OFF＝今月のノルマの入力口を出さない
import { TRIAL_KIND, TRIAL_PLAN_NAME, isTrialCastOf, trialDaysLeftChipOf, trialGuaranteeRangeOf, trialPlanWarnOf, trialSettingsOf } from "@/lib/nox/cast/trial-flow"; // ★便 GV-C C-14f（GV-65・裁定396）: 体入の一括操作
import { SHIFT_REQUEST_MODE_LABEL, mineSettingsOf } from "@/lib/nox/store/mine-settings"; // ★裁定337（0167）: シフト希望の方式のラベルと店の既定
import { NOTE_PLAN_SWITCH, planSwitchErrJa, planSwitchValidate, planSwitchMinOf, dateLessLabelOf, planEntryMonthOf, planEntryBumpedJaOf, planLockedMinMonthOf, storeFromYmOf, planMonthRangeForCastOf, PLAN_MONTH_RANGE_NOTE_JA, ofStoreRows } from "@/lib/nox/cast/plan-switch";
import { mig0316On } from "@/lib/nox/rules-0175/flag"; // ★0316（食い違い 9）
import { mig0205On } from "@/lib/nox/rules-0175/flag"; // ★0205 v2 // ★裁定306-13（適用開始日の既定＝pay-rule の nextPeriodStartOf）
import { quotaMonthOptionsOf, type Quota, cardAxesOf, cardFmt, type CardAxis } from "@/lib/nox/mine/quota"; // ★0160（裁定326-3・便 M2-2）: 今月のノルマ・★裁定511-9a: 入力口（set_cast_quota）は外した＝月の選択と一覧の達成状況だけ
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { loadAttendedDatesByCast } from "@/lib/nox/payroll/attend-days-load"; // ★門 17（484）: 出勤日数＝給与と同じ数え方
import LegalNotice from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）

type Store = { id: string; name: string; settings_json?: Record<string, unknown> | null }; // ★裁定300-2: 送り方式（okuri_mode）・ベース額（okuri_base_amount）

type InviteResult = { login_email: string; initial_password: string | null };

// 書類4種の正本キー（mig0040 の documents jsonb と共有）。
const DOC_KEYS = [
  { key: "id_doc", label: "身分証（年齢確認・風営法）" },
  { key: "contract", label: "雇用契約書" },
  { key: "pledge", label: "誓約書" },
  { key: "bank", label: "振込口座" },
] as const;
const TIERS = ["エース", "人気", "レギュラー"] as const; // ★裁定511-14（#324・裁定480）: 直接登録の区分から体入を外す（体入は「体入」の窓の「体入を追加」から＝開始日と体入の時給を一度に入れる）
// 段C2: 「出勤した日」の集合＝出勤板（shift-board）/ホームと同一定義（新しい判定を作らない）。

const card: React.CSSProperties = t.card;
const h2: React.CSSProperties = { ...t.pheadH1, fontSize: 16 };
const h3: React.CSSProperties = { fontSize: 14, fontWeight: 800, color: "var(--champ)", marginTop: 0, marginBottom: 8 };
const secTitle: React.CSSProperties = t.cardTitle;
const btnGold: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const btnGhost: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };
const lbl: React.CSSProperties = { fontSize: 14, color: "var(--sub)" };
// 招待モーダル（staff-board の追加モーダル雛形）

function ageOf(birthday: string | null): string {
  if (!birthday) return "—";
  const b = new Date(birthday + "T00:00:00");
  const now = new Date();
  let a = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) a--;
  return `${a}歳`;
}

export default function CastsBoard({
  isOwner, stores, myStoreId, initialTrials, initialLoginCasts, ranks, emailByUser = {},
}: {
  isOwner: boolean; stores: Store[]; myStoreId: string; initialTrials: Trial[]; initialLoginCasts: CastLogin[];
  ranks: { id: string; name: string; is_active: boolean; store_id: string }[];
  /** ★裁定193（B1・K7）: users.id → email（null=未登録）。KPI 判定専用・画面には出さない */
  emailByUser?: Record<string, string | null>;
}) {
  const supabase = createClient();
  const isDemo = useIsDemo(); // ★N7-2 ③
  // ★便 ON-3（0176 ★1 401）: LINE 連携（line_links subject 'cast'）＝連携済みの集合・発行したリンク（1 回だけ表示）
  const [lineLinked, setLineLinked] = useState<Set<string>>(new Set());
  const [bindUrl, setBindUrl] = useState<string | null>(null);
  const [bindCopied, setBindCopied] = useState(false);
  const [lineBlocked, setLineBlocked] = useState<Set<string>>(new Set()); // ★0195（M-77 ②）: unfollow でブロック中（blocked_at）
  const [lineTick, setLineTick] = useState(0);
  useEffect(() => { void (async () => { const { data } = await supabase.from("line_links").select(mig0195On() ? "subject_id, blocked_at" : "subject_id").eq("subject_kind", "cast"); const rows = (data ?? []) as unknown as { subject_id: string; blocked_at?: string | null }[]; setLineLinked(new Set(rows.map((x) => x.subject_id))); setLineBlocked(new Set(rows.filter((x) => !!x.blocked_at).map((x) => x.subject_id))); })(); }, [supabase, lineTick]);
  // ★0195（M-77 ③）: 「LINE の紐付けを解除」＝line_link_remove（管理者・自店の店長・audit）。再紐付けは招待リンク（bind_line＝blocked_at も戻る）
  async function unlinkLine(c: CastLogin) {
    if (busy || !window.confirm(`${c.name} の LINE の紐付けを解除しますか？（通知は届かなくなります。もう一度つなぐには連携のリンクを発行します）`)) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("line_link_remove", { p_subject_kind: "cast", p_subject_id: c.id });
    setBusy(false);
    if (error) { setMsg(`LINE の紐付けを解除できませんでした: ${rpcErrJa(error.message)}`); return; }
    setBindUrl(null); setLineTick((n) => n + 1); setMsg("LINE の紐付けを解除しました");
  }
  async function issueBind(c: CastLogin) {
    setBindUrl(null); setBindCopied(false);
    const { data, error } = await supabase.rpc("line_bind_token_create", { p_subject_kind: "cast", p_subject_id: c.id, p_purpose: "bind" });
    if (error || typeof data !== "string") { setMsg(`LINE 連携のリンクを発行できませんでした: ${rpcErrJa(error?.message ?? "")}`); return; }
    setBindUrl(liffBindUrlOf(siteOriginOf(window.location.origin), c.store_id, data)); // ★便 D M-102: site 固定
  }
  const [trials, setTrials] = useState<Trial[]>(initialTrials);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // F3g' castログイン招待（mig0041）: 招待/PW再発行モーダル
  const [loginCasts, setLoginCasts] = useState<CastLogin[]>(initialLoginCasts);
  const [invTarget, setInvTarget] = useState<CastLogin | null>(null);
  const [invMode, setInvMode] = useState<"invite" | "reset">("invite");
  const [invEmail, setInvEmail] = useState("");
  const [invIdemKey, setInvIdemKey] = useState("");
  const [invErr, setInvErr] = useState<string | null>(null);
  const [invResult, setInvResult] = useState<InviteResult | null>(null);
  const [invCopied, setInvCopied] = useState(false);

  // F4a キオスク打刻 PIN（mig0043 set_cast_pin・owner/manager 自店・4桁）
  const [pinTarget, setPinTarget] = useState<CastLogin | null>(null);
  const [pinVal, setPinVal] = useState("");
  const [pinConfirm, setPinConfirm] = useState(""); // ★N5 b（#11）: 確認の欄
  const [pinErr, setPinErr] = useState<string | null>(null);
  const [pinDone, setPinDone] = useState(false);

  // ── 段P キャスト写真（mig0064/0065＋Storage ポリシー3本）──
  //   実体は private バケット cast-photos の {org_id}/{cast_id}.jpg 固定（1キャスト1ファイル・上書き運用）。
  //   ここは操作面。真の防御は Storage ポリシー（owner ∨ manager∧自店 ∨ 本人）と
  //   set_cast_photo_updated_at の同一 authz＝UI を通さない直叩きでも他店の子は差し替えられない。
  const [orgId, setOrgId] = useState<string | null>(null);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());

  // ── 段C2（キャスト刷新・正本 nox-casts-redesign-mock-v1.html）──
  //   テーブル→カードグリッド＋詳細3タブ。フィルタ/検索/月次2数値はすべて既存データの client 再形。
  //   ★機微情報（本名・生年月日・マイナンバー等）はこの画面に持ち込まない＝現行の分離設計を維持。
  const [filter, setFilter] = useState<"active" | "trial" | "left" | "today">("active"); // ★裁定353: 「今日出勤」フィルタ
  const [todayOf, setTodayOf] = useState<Record<string, TodayState>>({}); // ★裁定353: cast → 今日の状態
  const [liveTick, setLiveTick] = useState(0); // ★便 GV-C C-12: 今日の状態を再読込する合図
  useLiveReload(() => setLiveTick((n) => n + 1));
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<{ kind: "cast" | "trial"; id: string } | null>(null);
  const [dtab, setDtab] = useState<"basic" | "comp" | "account">("basic");
  // ★裁定109（mig0122）: 源氏名・入店日の編集 draft（開くとき現在値で初期化・保存成功で閉じる）
  const [profEdit, setProfEdit] = useState(false);
  const [profName, setProfName] = useState("");
  const [profJoined, setProfJoined] = useState("");
  // ★X-13-6（便 X-13a）: 別キャストを開いたとき前回の編集 draft（源氏名・入店日）が残らないように＝sel が変わったら編集を閉じ draft を空に
  useEffect(() => { setProfEdit(false); setProfName(""); setProfJoined(""); }, [sel]);
  const [showAdd, setShowAdd] = useState(false);
  // ★裁定490（12 点の 1・6・8＝B2-1・2026-11-16）: 「体入を追加」の開始日（既定＝今日・必須）と、店の既定のプランが無い店で選ぶプラン
  // ★起票145 の訂正（相談役 11/24 2:20）: 勤務と給与期の「今日」＝営業日（店の締めの時刻で切り替わる日・既定 06:00）
  const bizCutoff = cutoffHmOf(stores.find((st) => st.id === (myStoreId || stores[0]?.id))?.settings_json);
  const [trialAdd, setTrialAdd] = useState<{ start: string; planId: string | null }>(() => ({ start: bizToday(bizCutoff), planId: null }));
  // 月次2数値（相談役メモ②）＝現物確認の結果★どちらも新規 RPC なしで取れる:
  //   今月指名＝既存 get_cast_ranking（cast_id 付きで hon/jonai/dohan を返す・dashboard と同じ呼び方）
  //   今月出勤＝attendance を月範囲で引いて cast_id 別に数える（(cast_id,date) UNIQUE ゆえ行数＝日数）
  const [rankOf, setRankOf] = useState<Record<string, { hon: number; jonai: number; dohan: number }>>({});
  const [attDaysOf, setAttDaysOf] = useState<Record<string, number>>({});
  const month = jstThisMonth();
  // E8-5 casts#2: ランク絞り込み（T2）。プルダウン新設禁止＝チップ（ボタン）で行う。
  //   "" = 全ランク／"none" = ランクなし／それ以外 = rank_id。
  const [rankFilter, setRankFilter] = useState<string>("");
  // E8-5 casts#3/#5: プラン割当（cast_plan）とプラン実値（comp_plans）＝owner/manager は RLS で読める。
  //   表示専用（編集経路はマスタのまま＝機能不変）。overrides_json は mig0086 の8キー。
  const [castPlanOf, setCastPlanOf] = useState<Record<string, { planId: string; ov: Record<string, number | string> }>>({});
  // ★0154 D2／D6（裁定291 追補1 B・294-5／294-9）: 報酬型（cast_plan.overrides_json の pay_rule／額）と契約区分（set_cast_employment）の編集状態
  const [ruleForm, setRuleForm] = useState<{ rule: PayRule; amount: string } | null>(null);
  const [ruleMsg, setRuleMsg] = useState<{ kind: "error" | "success" | "warn" | "info"; text: string } | null>(null);
  const [empForm, setEmpForm] = useState<{ employment: Employment; from: string } | null>(null);
  const [castWhKind, setCastWhKind] = useState<Record<string, string | null>>({}); // ★便 M3 M-21: 源泉区分（cast_tax_profiles.withholding_kind・null＝既定）
  useEffect(() => { if (!mig0183On()) return; let alive = true; void supabase.from("cast_tax_profiles").select("cast_id, withholding_kind").then(({ data }) => { if (alive) setCastWhKind(Object.fromEntries(((data ?? []) as { cast_id: string; withholding_kind: string | null }[]).map((r) => [r.cast_id, r.withholding_kind]))); }); return () => { alive = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // ★裁定511-17（#185）: 契約区分（casts.employment）と税務の雇用区分（cast_tax_profiles.mode＝給与の計算と源泉の既定が読む）は別々のまま＝詳細に両方を出す（読むだけ・未登録は行なし）
  const [castTaxMode, setCastTaxMode] = useState<Record<string, string>>({});
  useEffect(() => { let alive = true; void supabase.from("cast_tax_profiles").select("cast_id, mode").then(({ data }) => { if (alive) setCastTaxMode(Object.fromEntries(((data ?? []) as { cast_id: string; mode: string | null }[]).filter((r) => !!r.mode).map((r) => [r.cast_id, r.mode as string]))); }); return () => { alive = false; }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function saveCastKind(castId: string, v: string) {
    const { error } = await supabase.rpc("set_withholding_kind", { p_subject_kind: "cast", p_subject_id: castId, p_kind: v === "" ? null : v });
    setEmpMsg(error ? { kind: "error", text: `源泉区分の保存エラー: ${rpcErrJa(error.message)}` } : { kind: "success", text: "源泉区分を保存しました" });
    if (!error) setCastWhKind((m) => ({ ...m, [castId]: v === "" ? null : v }));
  }
  const [empMsg, setEmpMsg] = useState<{ kind: "error" | "success" | "warn" | "info"; text: string } | null>(null);
  // ★裁定306-13: 待遇プランの切替（候補＝店の有効な comp_plans・適用開始日＝次の給与期の初日が既定・過去日不可・確定済みの期は不可・既存 RPC set_cast_plan＝上書きは維持）
  const [activePlans, setActivePlans] = useState<{ id: string; name: string; store_id: string }[]>([]); // 名前を引くのは会社の全部・選ばせる候補は ofStoreRows でその店だけ（プランの読み直しの便・相談役 12/26 14:10）
  const [planForm, setPlanForm] = useState<{ planId: string | null; from: string } | null>(null);
  const [planStoreFrom, setPlanStoreFrom] = useState<string | null>(null); // ★門 11（相談役 12/13 11:45）: 店を作った月＝確定 0 件の店の選べる月の下限（マスタの割り当てと同じ）
  const planRangeRead = (storeId: string) => { // ★門 11: 「割り当てる」と「変更」の両方で、確定した回と店を作った月を読む（2 つの入口とマスタで同じ端）
    setPlanMin(null); setPlanStoreFrom(null);
    void supabase.from("payroll_runs").select("period, period_end").eq("store_id", storeId).in("status", ["finalized", "paid"]).then(({ data }) => setPlanMin(planSwitchMinOf((data ?? []) as { period: string; period_end: string | null }[])));
    void supabase.from("stores").select("created_at").eq("id", storeId).maybeSingle().then(({ data }) => setPlanStoreFrom(storeFromYmOf((data as { created_at?: string } | null)?.created_at ?? null)));
  };
  const [planMin, setPlanMin] = useState<string | null>(null); // ★0205 v2（旗 mig0205On）: 切替の日付の下限＝最後に確定した期の翌日（無ければ null＝下限なし）・「変更」を開くときに確定した回を 1 回読む
  const [planMsg, setPlanMsg] = useState<{ kind: "error" | "success" | "warn" | "info"; text: string } | null>(null);
  const [plansById, setPlansById] = useState<Record<string, {
    name: string; base: number; hon_back: number; jonai_back: number; dohan_back: number;
    hon_back_mode: string; hon_back_rate: number | null; jonai_back_mode: string; jonai_back_rate: number | null;
    norm_days_target?: number | null; norm_dohan_target?: number | null; norm_sales_target?: number | null; norm_shimei_target?: number | null; // ★裁定347（0171）: プラン既定の目標
  }>>({});
  // E8-5 casts#6（縮小）: 選択キャストの次回シフト（shifts 1行 select・表示専用）
  const [nextShift, setNextShift] = useState<{ date: string; start_hm: string; end_hm: string; status: string } | null>(null);
  // ★夜間便 N4-1（裁定282-2／287-3）: 保証時給＝cast_plan の履歴行（valid_from／valid_to・overrides_json.guarantee=true）を全件持ち、
  //   現在行＝今日を含む行（旧: 順不同の最後の行が勝っていた＝履歴行があると現在行を取り違える）。
  //   guaRpc: set_cast_guarantee の有無。★食い違い 415（12/10 下書き）: 開くたびの探り（引数 null で呼び 400・'bad amount'）を外した＝0151 は本番に入って久しい。
  //     初めは "ok"。保存の時に「関数が無い」が返った時だけ 'missing'＝節ごと非表示（保存の側の分岐はそのまま）。
  const [planRowsOf, setPlanRowsOf] = useState<Record<string, PlanRowLike[]>>({});
  const [guaRpc, setGuaRpc] = useState<"unknown" | "ok" | "missing">("ok");
  const [guaForm, setGuaForm] = useState<{ mode: "new" | "extend"; amount: string; start: string; end: string } | null>(null);
  const [guaMsg, setGuaMsg] = useState<{ kind: MessageKind; text: string } | null>(null);
  const today = bizToday(bizCutoff); // ★起票145 の訂正: 営業日の今日＝待遇プラン・契約区分の既定の開始日・本採用・本入店日・保証・日付の下限・プランの今の行・前借りと日払いの発行日（暦の今日は次回シフト・カレンダーなどの表示だけ）
  // ★0160（裁定326-3・便 M2-2）: 今月のノルマ＝cast_quotas（店×cast×月初 date・4 項目・NULL＝目標なし）。月は今月／翌月（month と同じ取り方）・保存は set_cast_quota（owner／manager 自店）
  //   ★裁定511-9a（#262・2026-11-26 Agoora）: 目標の置き場は店の「ノルマ設定」の「キャスト別の目標」（cast_norms）に 1 つ＝キャスト詳細は見るだけ（set_cast_quota の入力口は外した）。
  //     見せる値＝給与（達成ボーナスの目標・未達の提案）と同じ解決＝resolveNormTargetsOf（cast_norms の非 0＞プランの既定 norm_*_target＞なし・採用軸だけ）
  const [quotaMonth, setQuotaMonth] = useState<string>(`${month}-01`);
  const [normRow, setNormRow] = useState<{ days_target: number; dohan_target: number; sales_target: number; shimei_target: number } | null>(null); // ★裁定511-9a: cast_norms（null＝行なし＝プランの既定）
  // ★裁定374（GV-B W-4）: 今期の時給（給与プレビュー 1 リクエスト）とノルマ達成状況（get_cast_sales 1 本＋cast_quotas／cast_norms／in 打刻 各 1 本＝N+1 なし）。表示専用・計算は純関数
  const [w4, setW4] = useState<{ pay: Record<string, { pay: Record<string, unknown>; planName: string }>; sales: CastSalesRow[]; quotas: Record<string, Partial<Quota>>; norms: Record<string, { days_target: number }>; inDays: Record<string, number> }>({ pay: {}, sales: [], quotas: {}, norms: {}, inDays: {} });
  const [planFilter, setPlanFilter] = useState<string>("");
  const [normFilter, setNormFilter] = useState<"" | NormStatus>("");
  const [wageFilter, setWageFilter] = useState<string>("");
  const [sortKey, setSortKey] = useState<"name" | "wage" | "rate">("name");
  const selCastId = sel?.kind === "cast" ? sel.id : null;
  // ★184（2026-11-29）: 選んだキャストに税務の行（cast_tax_profiles）があるか。行が無い人は set_withholding_kind が 'not found' で断る＝
  //   源泉区分のボタンの代わりに案内を出す（0183 の (b)＝区分は「税務情報を保存」で行を作った後）。読めるまで・読めなかったとき（null）は今までどおりボタン
  const [taxRowOf, setTaxRowOf] = useState<{ castId: string; has: boolean } | null>(null);
  useEffect(() => {
    if (!mig0183On() || !selCastId) { setTaxRowOf(null); return; }
    let alive = true;
    void supabase.from("cast_tax_profiles").select("cast_id").eq("cast_id", selCastId).maybeSingle().then(({ data, error }) => {
      if (alive) setTaxRowOf(error ? null : { castId: selCastId, has: !!data });
    });
    return () => { alive = false; };
  }, [supabase, selCastId]);
  // ★0195（裁定447 ④）: キャスト詳細「待遇・バック」の「控除」の節＝店のルールを一覧・使う／使わない・額の上書き（空＝店の額）＝deduction_rule_cast_set／deduction_rule_casts_get
  const [dedRules, setDedRules] = useState<{ id: string; name: string; amount: number; per: string; day_rule: string | null }[]>([]);
  const [dedRuleCasts, setDedRuleCasts] = useState<{ rule_id: string; cast_id: string; enabled: boolean; amount_override: number | null }[]>([]);
  const [dedOv, setDedOv] = useState<Record<string, string>>({});
  const [dedTick, setDedTick] = useState(0);
  useEffect(() => {
    if (!mig0195On() || !selCastId || dtab !== "comp") return;
    let alive = true;
    void (async () => {
      const { data: cst } = await supabase.from("casts").select("store_id").eq("id", selCastId).maybeSingle();
      const sid = (cst as { store_id?: string } | null)?.store_id; if (!sid) return;
      const [dR, rcR] = await Promise.all([
        supabase.from("deductions").select("id, name, amount, per, day_rule").eq("store_id", sid).eq("is_active", true).order("name"),
        supabase.rpc("deduction_rule_casts_get", { p_store_id: sid }),
      ]);
      if (!alive) return;
      setDedRules((dR.data ?? []) as typeof dedRules); setDedRuleCasts((rcR.data ?? []) as typeof dedRuleCasts); setDedOv({});
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selCastId, dtab, dedTick]);
  async function setDedRuleCast(ruleId: string, castId: string, enabled: boolean, override: number | null) {
    if (busy) return; setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("deduction_rule_cast_set", { p_rule_id: ruleId, p_cast_id: castId, p_enabled: enabled, p_amount_override: override });
    setBusy(false);
    if (error) { setMsg(`控除の適用を保存できませんでした: ${rpcErrJa(error.message)}`); return; }
    setDedTick((n) => n + 1); setMsg("控除の適用を保存しました");
  }
  useEffect(() => {
    let alive = true;
    if (!selCastId) { setNormRow(null); return; }
    // ★裁定511-9a（#262）: 読むのは店のノルマ設定の「キャスト別の目標」（cast_norms・period＝YYYY-MM）＝給与と同じ置き場。書かない
    void supabase.from("cast_norms").select("days_target, dohan_target, sales_target, shimei_target").eq("cast_id", selCastId).eq("period", quotaMonth.slice(0, 7)).maybeSingle().then(({ data }) => {
      if (alive) setNormRow((data ?? null) as { days_target: number; dohan_target: number; sales_target: number; shimei_target: number } | null);
    });
    return () => { alive = false; };
  }, [supabase, selCastId, quotaMonth]);
  /** ★裁定511-9a: 選択キャストの目標＝cast_norms の非 0＞プランの既定（cast_plan 現在行→comp_plans.norm_*）＞なし・採用軸だけ（給与の collect.ts と同じ resolveNormTargetsOf） */
  const normResolvedOf = (c: CastLogin) => {
    const sj = stores.find((st) => st.id === c.store_id)?.settings_json ?? null;
    const axes = normAxesOf(sj);
    const a = castPlanOf[c.id]; const pl = a ? plansById[a.planId] : null;
    const cast = normRow ? { days: normRow.days_target, dohan: normRow.dohan_target, sales: Number(normRow.sales_target ?? 0), shimei: Number(normRow.shimei_target ?? 0) } : null;
    return { axes, res: resolveNormTargetsOf(normTargetsOf(pl ?? null), cast, axes) };
  };

  useEffect(() => { void resolveOrgId(supabase).then(setOrgId); }, [supabase]);
  // ★裁定374（GV-B W-4）: 今期の時給＝/api/payroll/preview（当月・給与と同じ純関数）／実績＝get_cast_sales（当月）／個別目標＝cast_norms（当月・★裁定511-9a（#262）: 前の置き場 cast_quotas は読まない）／出勤日数＝in 打刻の営業日
  useEffect(() => {
    const storeId = myStoreId || stores[0]?.id || "";
    if (!storeId) return;
    let alive = true;
    void (async () => {
      const sj = (stores.find((st) => st.id === storeId)?.settings_json ?? {}) as Record<string, unknown>;
      const mEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
      const [pv, sr, nr, pr] = await Promise.all([
        fetch("/api/payroll/preview", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ storeId, period: month, sync: false }) /* ★門 17（414）: 一覧は同期しない */ }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        supabase.rpc(salesRpcOfSettings(sj, mig0201qOn()), { p_store_id: storeId, p_from: `${month}-01`, p_to: mEnd }), /* ★287: 小計の店は get_cast_sales_subtotal（給与の collect と同じ選び方）・鍵の無い店は get_cast_sales のまま */
        supabase.from("cast_norms").select("cast_id, days_target, dohan_target, sales_target, shimei_target").eq("period", month), // ★裁定511-9a（#262）: 一覧の達成状況の個別の目標も、店のノルマ設定の「キャスト別の目標」（cast_norms）から読む＝給与・マイページ・キャスト詳細と同じ置き場（前の置き場 cast_quotas は読まない）
        loadAttendedDatesByCast(supabase, { storeId, month, settings: sj }).catch(() => new Map<string, string[]>()), // ★門 17（484）: ノルマの出勤日数＝給与と同じ数え方（前＝出勤の打刻の営業日の数）
      ]);
      if (!alive) return;
      const pay: Record<string, { pay: Record<string, unknown>; planName: string }> = {};
      for (const r of ((pv as { rows?: { castId: string; breakdown?: { pay?: Record<string, unknown> } }[] } | null)?.rows ?? [])) pay[r.castId] = { pay: r.breakdown?.pay ?? {}, planName: String((r.breakdown?.pay as { plan?: { name?: string } } | undefined)?.plan?.name ?? "") };
      // ★裁定511-9a（#262）: マイページ（app/api/mine/norm-progress）と同じ写し＝cast_norms の非 0 だけを個別の目標に（指名 → 本指名・場内は個別なし・0／行なし＝個別なし＝プランの既定）
      const pos = (v: number | string | null | undefined): number | null => { const n = Number(v ?? 0); return Number.isFinite(n) && n > 0 ? n : null; };
      const quotas: Record<string, Partial<Quota>> = {};
      const norms: Record<string, { days_target: number }> = {};
      for (const r of (nr.data ?? []) as { cast_id: string; days_target: number; dohan_target: number | null; sales_target: number | string | null; shimei_target: number | string | null }[]) {
        norms[r.cast_id] = { days_target: r.days_target };
        quotas[r.cast_id] = { hon: pos(r.shimei_target), jonai: null, dohan: pos(r.dohan_target), sales: pos(r.sales_target) };
      }
      const inDays: Record<string, number> = {};
      for (const [cid, ds] of pr) inDays[cid] = ds.length; // ★門 17（484）
      setW4({ pay, sales: (sr.data ?? []) as CastSalesRow[], quotas, norms, inDays });
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myStoreId, stores, month]);

  const loadStats = useCallback(async () => {
    const storeId = myStoreId || stores[0]?.id || "";
    if (storeId) {
      const { data: rk } = await supabase.rpc("get_cast_ranking", { p_store_id: storeId, p_period: month });
      const m: Record<string, { hon: number; jonai: number; dohan: number }> = {};
      for (const r of (rk ?? []) as Record<string, unknown>[]) {
        m[r.cast_id as string] = { hon: (r.hon_count as number) ?? 0, jonai: (r.jonai_count as number) ?? 0, dohan: (r.dohan_count as number) ?? 0 };
      }
      setRankOf(m);
    }
    // ★門 17（484・9-3）: 出勤日数＝給与と同じ数え方（attendedDatesOf＝打刻の出勤日・予定の無い日を含む・記録を優先・当欠は数えない）。前＝勤怠の記録（出勤・同伴・遅刻）の数
    //   店ごとに読む（オーナーは見える店の全部＝前の勤怠の直読みと同じ範囲）。読めない店は 0 のまま
    const d: Record<string, number> = {};
    for (const st of stores) {
      try {
        const by = await loadAttendedDatesByCast(supabase, { storeId: st.id, month, settings: (st.settings_json ?? null) as Record<string, unknown> | null });
        for (const [cid, ds] of by) d[cid] = (d[cid] ?? 0) + ds.length;
      } catch { /* 読めない店は数えない */ }
    }
    setAttDaysOf(d);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, myStoreId, stores]);
  useEffect(() => { void loadStats(); }, [loadStats]);
  // E8-5 casts#3/#5: プラン割当＋実値の一括取得（表示専用・2 select のみ）
  //   ★N4-1: valid_from／valid_to を足して履歴行を全件持ち、表示する割当は「今日を含む行」（無ければ valid_to null の行）。保証の保存後に再読込。
  const loadPlans = useCallback(async () => {
      const [{ data: cp }, { data: pl }] = await Promise.all([
        supabase.from("cast_plan").select("cast_id, plan_id, overrides_json, valid_from, valid_to"),
        supabase.from("comp_plans").select("id, store_id, name, base, hon_back, jonai_back, dohan_back, hon_back_mode, hon_back_rate, jonai_back_mode, jonai_back_rate, is_active, norm_days_target, norm_dohan_target, norm_sales_target, norm_shimei_target, slide_period, slide_apply") /* ★裁定374: 判定期間・★便 X13-H H-8: 判定タイミング */, // ★裁定347（0171）: 既定目標 4 列 // ★306-13: is_active（同じ取得に同乗）
      ]);
      const m: Record<string, { planId: string; ov: Record<string, number | string> }> = {};
      const rowsOf: Record<string, PlanRowLike[]> = {};
      for (const r of (cp ?? []) as Record<string, unknown>[]) {
        const cid = r.cast_id as string;
        const vf = (r.valid_from as string) ?? "0000-01-01"; const vt = (r.valid_to as string | null) ?? null;
        (rowsOf[cid] ??= []).push({ valid_from: vf, valid_to: vt, overrides_json: r.overrides_json });
        const isCurrent = vf <= today && (vt === null || today <= vt);
        if (isCurrent || (!m[cid] && vt === null)) m[cid] = { planId: r.plan_id as string, ov: (r.overrides_json ?? {}) as Record<string, number | string> };
      }
      const p: typeof plansById = {};
      for (const r of (pl ?? []) as Record<string, unknown>[]) {
        p[r.id as string] = {
          name: r.name as string, base: r.base as number,
          hon_back: r.hon_back as number, jonai_back: r.jonai_back as number, dohan_back: r.dohan_back as number,
          hon_back_mode: (r.hon_back_mode as string) ?? "per_count", hon_back_rate: r.hon_back_rate as number | null,
          jonai_back_mode: (r.jonai_back_mode as string) ?? "per_count", jonai_back_rate: r.jonai_back_rate as number | null,
          norm_days_target: r.norm_days_target as number | null, norm_dohan_target: r.norm_dohan_target as number | null, norm_sales_target: r.norm_sales_target as number | null, norm_shimei_target: r.norm_shimei_target as number | null, // ★裁定347
          ...({ slide_period: r.slide_period ?? null, slide_apply: r.slide_apply ?? null } as object), // ★便 X13-H live ②: 判定期間とタイミングを写す（select はしていたが詰めていなかった＝裁定374 の文言が常に「日次」だった）
        };
      }
      setActivePlans(((pl ?? []) as Record<string, unknown>[]).filter((r) => r.is_active !== false).map((r) => ({ id: r.id as string, name: r.name as string, store_id: r.store_id as string }))); // ★306-13: 候補＝有効プランのみ
      setCastPlanOf(m); setPlansById(p); setPlanRowsOf(rowsOf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);
  useEffect(() => { void loadPlans(); }, [loadPlans]);
  // ★裁定353（便 N1014 A-2）: 今日（営業日＝店の cutoff）の確定シフト／出勤区分／打刻＝各 1 クエリ→todayStateOf（今日タブと同じ材料・別計算なし）
  useEffect(() => {
    let alive = true;
    void (async () => {
      const sj = (stores[0]?.settings_json ?? {}) as Record<string, unknown>;
      const cutoff = typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? (sj.biz_cutoff_hm as string) : "06:00";
      const bizToday = bizDateOf(new Date().toISOString(), cutoff);
      const next = new Date(`${bizToday}T${cutoff}:00+09:00`); next.setDate(next.getDate() + 1);
      const [sh, at, pu] = await Promise.all([
        supabase.from("shifts").select("cast_id, start_hm, end_hm, status").eq("date", bizToday),
        supabase.from("attendance").select("cast_id, status").eq("date", bizToday),
        supabase.from("punches").select("cast_id, type, punched_at").gte("punched_at", `${bizToday}T${cutoff}:00+09:00`).lt("punched_at", next.toISOString()),
      ]);
      if (!alive) return;
      const io = firstInLastOut(((pu.data ?? []) as { cast_id: string; type: "in" | "out"; punched_at: string }[]));
      const attBy = new Map(((at.data ?? []) as { cast_id: string; status: string }[]).map((r) => [r.cast_id, r.status]));
      const shBy = new Map<string, { start_hm: string; end_hm: string; status: string }>();
      for (const r of ((sh.data ?? []) as { cast_id: string; start_hm: string; end_hm: string; status: string }[])) { const cur = shBy.get(r.cast_id); if (!cur || r.status === "confirmed") shBy.set(r.cast_id, r); }
      const m: Record<string, TodayState> = {};
      for (const cid of new Set([...shBy.keys(), ...attBy.keys(), ...io.keys()])) m[cid] = todayStateOf({ shift: shBy.get(cid) ?? null, attStatus: attBy.get(cid) ?? null, inHm: io.get(cid)?.inHm ?? null, outHm: io.get(cid)?.outHm ?? null });
      setTodayOf(m);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stores, liveTick]);
  const todayStateOfCast = (cid: string): TodayState => todayOf[cid] ?? { key: "none", label: "予定なし" };
  useEffect(() => { setGuaForm(null); setGuaMsg(null); }, [sel, dtab]); // 281-4: 選択・タブが変わったら節内のフォームと成否を消す
  // ★0155（裁定309-3・便 S-3）: マイナンバーの廃棄候補（cast_mynumber_discard_candidates＝owner のみ・★裁定576 で最後に報酬の支払いがあった年の翌年 2/1 から＋登録あり・全店）。owner 以外は取得も描画もしない（S-6）
  const [discardOpen, setDiscardOpen] = useState(false); // ★見やすさ 1 の後半（10:38 の H）: 帯を押すと一覧が開く
  const [discardCands, setDiscardCands] = useState<{ cast_id: string; store_id: string; name: string; left_on: string | null; due_on: string; in_service?: boolean; last_tax_year?: number | null; registered_on?: string | null; retention_years?: number }[] | null>(null); // ★0201f（裁定483）: フラグ true で在籍中の印・最後に報酬の支払いがあった年・登録日・年数
  useEffect(() => {
    if (!isOwner) return;
    let alive = true;
    void supabase.rpc("cast_mynumber_discard_candidates", { p_store_id: null })
      .then(({ data }) => { if (alive) setDiscardCands((data ?? []) as { cast_id: string; store_id: string; name: string; left_on: string | null; due_on: string; in_service?: boolean; last_tax_year?: number | null; registered_on?: string | null; retention_years?: number }[]); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOwner]);
  // E8-5 casts#6（縮小）: 選択キャストの次回シフト（今日以降の最初の1行）
  useEffect(() => {
    setNextShift(null);
    const castId = sel?.kind === "cast" ? sel.id : null;
    if (!castId) return;
    let alive = true;
    void supabase.from("shifts").select("date, start_hm, end_hm, status")
      .eq("cast_id", castId).gte("date", today) // ★相談役 11/24 4:10 の判断 1: 次のシフト＝営業日の今日から（0:00〜締めの時刻も今夜のシフトを出す）
      .order("date").limit(1)
      .then(({ data }) => { if (alive) setNextShift(((data ?? [])[0] as typeof nextShift) ?? null); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel]);
  useEffect(() => {
    if (!orgId) return;
    let alive = true;
    void signCastPhotos(supabase, orgId, loginCasts).then((m) => { if (alive) setPhotoUrls(m); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orgId, loginCasts]);

  /** ★0162（裁定329／329 追補1・便 M5-1）: 写真の削除＝Storage の実体 → clear_cast_photo。成功で一覧の photo_updated_at を取り直す（署名 URL が消える） */
  async function deletePhoto(c: CastLogin) {
    if (!orgId) return;
    if (!confirm(`${c.name} の写真を削除しますか？`)) return;
    setBusy(true);
    try {
      await removeCastPhoto(supabase, orgId, c.id);
      await reloadLoginCasts();
      setMsg("写真を削除しました");
    } catch (e) {
      setMsg(rpcErrJa(e instanceof Error ? e.message : "削除に失敗しました"));
    } finally {
      setBusy(false);
    }
  }
  /** ★X-13-5（便 X-13a）: 写真の登録／差替え＝直接 pick（PhotoEdit）→ uploadCastPhoto（縮小・Storage・打刻は lib）。旧プレビュー付きモーダル経路は撤去 */
  async function uploadPhotoDirect(c: CastLogin, f: File) {
    if (!orgId) return;
    setBusy(true);
    try {
      await uploadCastPhoto(supabase, orgId, c.id, f);
      await reloadLoginCasts(); // photo_updated_at を取り直す＝署名 URL も新しい v= で張り直る
      setMsg("写真を保存しました");
    } catch (e) {
      setMsg(rpcErrJa(e instanceof Error ? e.message : "保存に失敗しました"));
    } finally {
      setBusy(false);
    }
  }

  async function submitPin() {
    if (!pinTarget) return;
    if (!PIN_SHAPE_RE.test(pinVal)) { setPinErr(`PIN は数字 ${PIN_DIGITS_LABEL}で入力してください`); return; } /* ★M-179: 桁数は部品の定数（サーバは 4〜6 桁＝0191） */   // ★0191 ★3
    if (pinVal !== pinConfirm) { setPinErr("確認用の PIN が一致しません"); return; } // ★相談役 11/26 夜便 N の N5 b（#11）: 操作担当 PIN の窓と同じく確認の欄
    setBusy(true); setPinErr(null);
    const { error } = await supabase.rpc("set_cast_pin", { p_cast_id: pinTarget.id, p_pin: pinVal });
    setBusy(false);
    if (error) setPinErr(/bad pin/.test(error.message) ? `PIN は数字 ${PIN_DIGITS_LABEL}で入力してください` : rpcErrJa(error.message)); // ★N5 b（#2）: 'pin weak'／'pin taken' を和文の表（rpc-err）で
    else setPinDone(true); // PIN 自体は再表示しない（DB は bcrypt のみ・audit にも非搭載）
  }

  const load = useCallback(async () => {
    const { data } = await supabase
      .from("trials")
      .select("id, store_id, name, real_name, birthday, tier, rating, documents, memo, status, trial_date")
      .eq("status", "trial")
      .order("created_at", { ascending: false });
    setTrials((data ?? []) as Trial[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { setTrials(initialTrials); }, [initialTrials]);

  async function rpc(label: string, fn: string, args: Record<string, unknown>) {
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc(fn, args);
    setBusy(false);
    if (!error) await load(); // ★M-135: 一覧を先に更新してから文言
    setMsg(error ? `${label}に失敗: ${errJa(error.message)}` : `${label}しました`);
    return !error;
  }

  // ★裁定490（12 点の 1・6・8＝B2-1・2026-11-16 相談役）: 「体入を追加」＝cast_create（区分 体入）→ set_cast_plan（**店の既定のプラン**・開始日から）→ set_cast_trial（開始日＝必ず入れる）。
  //   体験入店プランは割り当てない（体入の間は店の既定のプランを持つ＝体入の時給で置き換え）・保証の行は自動で作らない（既にある行は残す）。既定のプランが無い店はプランを選ばせる（選べるプランが無い店は「先にプランを作ってください」）。
  //   新 RPC なし・非原子＝途中で失敗したら、どこまで済んだかを出して止める（キャストは登録済み＝詳細から続きを設定できる）。
  const trialPlanOf = (sid: string) => { const dp = trialSettingsOf(stores.find((st) => st.id === sid)?.settings_json ?? null).defaultPlanId; return dp && ofStoreRows(activePlans, sid).some((p) => p.id === dp) ? dp : null; };
  async function addTrialCast(args: Record<string, unknown>): Promise<boolean> {
    const sid = (args.p_store_id as string) || myStoreId || stores[0]?.id || "";
    const planId = trialPlanOf(sid) ?? trialAdd.planId;
    if (!planId) { setMsg(ofStoreRows(activePlans, sid).some((p) => p.name !== TRIAL_PLAN_NAME) ? "体入の間のプランを選んでください（店の既定のプランが未設定です）" : TRIAL_HIRE_NO_PLAN_NOTE); return false; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trialAdd.start)) { setMsg("体入の開始日を入れてください"); return false; }
    const planName = activePlans.find((p) => p.id === planId)?.name ?? "";
    setBusy(true); setMsg(null);
    const done: string[] = [];
    const stop = async (step: string, m: string) => { setMsg(`体入の追加を途中で止めました（${done.length ? `済み: ${done.join("・")}／` : ""}失敗: ${step}＝${rpcErrJa(m)}）`); setBusy(false); await reloadLoginCasts(); await loadPlans(); return false; };
    const c = await supabase.rpc("cast_create", { ...args, p_kind: TRIAL_KIND });
    if (c.error || !c.data) return stop("キャスト登録", c.error?.message ?? "no id");
    const castId = c.data as string; done.push("キャスト登録（在籍区分 体入）");
    const te = mig0316On() ? planEntryMonthOf(trialAdd.start.slice(0, 7), await planMinRead(sid)) : null; // ★0316（食い違い 9）: 体入の入口も月の 1 日（確定済みなら次の未確定の月）
    const p = await supabase.rpc("set_cast_plan", { p_cast_id: castId, p_plan_id: planId, p_overrides: {}, p_valid_from: te ? te.from : trialAdd.start });
    if (p.error) return stop(`プラン「${planName}」`, p.error.message);
    done.push(te ? `プラン「${planName}」（${planMonthLabelOf(te.ym)}${te.bumped ? `・${planEntryBumpedJaOf(trialAdd.start.slice(0, 7), te.ym)}` : ""}）` : `プラン「${planName}」（${mdOf(trialAdd.start)}から）`);
    const tr = await supabase.rpc(SET_CAST_TRIAL_RPC, { p_cast_id: castId, p_wage: null, p_days: null, p_started_on: trialAdd.start });
    if (tr.error) return stop("体入の開始日", tr.error.message);
    done.push(`体入の開始日 ${mdOf(trialAdd.start)}`);
    setMsg(`体入を追加しました（${done.join("・")}）`);
    setBusy(false);
    await reloadLoginCasts(); await loadPlans();
    return true;
  }
  // 本採用＝店の既定プランへ切替（確認なし・今日から・上書きは引き継がない）。★在籍区分の更新は RPC が無い＝0175
  async function hireTrialCast(c: CastLogin, planId: string) {
    setBusy(true); setPlanMsg(null);
    // ★0201c（裁定480・484）: 本採用＝cast_trial_decide 1 本（在籍区分をキャストへ＋待遇プラン・保証時給の期間中は保証の翌日から＝RPC が決める）
    const { error } = mig0201cOn()
      ? await supabase.rpc(TRIAL_DECIDE_RPC, trialDecideArgsOf(c.id, "hire", planId, today))
      : await supabase.rpc("set_cast_plan", { p_cast_id: c.id, p_plan_id: planId, p_overrides: {}, p_valid_from: today });
    if (error) { setBusy(false); setPlanMsg({ kind: "error", text: mig0201cOn() ? rpcErrJa(error.message) : planSwitchErrJa(error.message) }); return; }
    // ★便 X13-H H-11 ③: 本入店日が空なら当日（体入開始日は別の値のまま）
    if (!c.joined_on) {
      const pf = await supabase.rpc("set_cast_profile", { p_cast_id: c.id, p_name: c.name, p_joined_on: today });
      if (pf.error) { setBusy(false); setPlanMsg({ kind: "error", text: `本採用しました。本入店日の設定に失敗しました（詳細の「編集」から入れてください）: ${rpcErrJa(pf.error.message)}` }); await loadPlans(); await reloadLoginCasts(); return; }
      await reloadLoginCasts();
    }
    setBusy(false);
    const he = mig0316On() && mig0201cOn() ? planEntryMonthOf(today.slice(0, 7), await planMinRead(c.store_id)) : null; // ★0316（食い違い 9）: 本採用のプランは月の 1 日から（cast_trial_decide が決める・同じ式で字だけ出す）
    setPlanMsg({ kind: "success", text: mig0201cOn()
      ? `本採用しました（在籍区分はキャスト・待遇プラン「${activePlans.find((p) => p.id === planId)?.name ?? ""}」${he ? `・${he.bumped ? planEntryBumpedJaOf(today.slice(0, 7), he.ym) : planMonthLabelOf(he.ym)}` : ""}。保証時給の期間中は、保証の最終日の翌日から切り替わります）`
      : `本採用しました（待遇プラン「${activePlans.find((p) => p.id === planId)?.name ?? ""}」・${today} から・詳細から変更できます）` });
    await loadPlans();
    if (mig0201cOn()) await reloadLoginCasts();
  }
  const [hirePick, setHirePick] = useState<string | null>(null);
  // ★0201c（裁定480）: 見送り＝cast_trial_decide（在籍を外す・データは残す）
  async function declineTrialCast(c: CastLogin) {
    if (!confirm(`${c.name} さんの体験入店を見送りにします。よろしいですか？（在籍から外れます。記録は残ります）`)) return;
    setBusy(true); setPlanMsg(null);
    const { error } = await supabase.rpc(TRIAL_DECIDE_RPC, trialDecideArgsOf(c.id, "decline", null, today));
    setBusy(false);
    if (error) { setPlanMsg({ kind: "error", text: rpcErrJa(error.message) }); return; }
    setPlanMsg({ kind: "success", text: `${c.name} さんを見送りにしました（在籍から外れました）` });
    await reloadLoginCasts();
  }
  // ★0201c（裁定480）: 体入の条件の個人の上書き（set_cast_trial・空欄＝店の既定）
  const [trialForm, setTrialForm] = useState<{ castId: string; wage: string; days: string; startedOn: string } | null>(null);
  const [trialMsg, setTrialMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  async function saveTrialTerms() {
    if (!trialForm) return;
    const a = trialCastArgsOf(trialForm.castId, trialForm);
    if (!a.ok) { setTrialMsg({ kind: "error", text: a.err }); return; }
    setBusy(true); setTrialMsg(null);
    const { error } = await supabase.rpc(SET_CAST_TRIAL_RPC, a.args);
    setBusy(false);
    if (error) { setTrialMsg({ kind: "error", text: rpcErrJa(error.message) }); return; }
    setTrialMsg({ kind: "success", text: "体入の条件を保存しました" });
    setTrialForm(null);
    await reloadLoginCasts();
  }

  // ── mig0074 入退店（cast_leave / cast_rejoin・owner∨manager自店＝RPC 側が最終防御）──
  //   本ページは page.tsx が owner/manager 以外を redirect 済み＝ボタンの出し分けは role ではなく状態で行う。
  const LEAVE_MSG: Record<string, string> = {
    "already inactive": "このキャストはすでに退店済みです。",
    "already active": "このキャストはすでに在籍中です。",
    "already active elsewhere": "同じユーザーの在籍キャストが既に存在します。",
    "not found": "対象のキャストが見つかりません。",
    forbidden: "この操作を行う権限がありません。",
  };
  async function castLeaveRejoin(c: CastLogin, kind: "leave" | "rejoin") {
    const label = kind === "leave" ? "退店" : "復活";
    if (!confirm(kind === "leave"
      ? `${c.name} を退店にします。よろしいですか？（本人のログイン・LINE の連携・店の端末での打刻ができなくなります）`
      : `${c.name} を復活（在籍に戻す）します。よろしいですか？`)) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc(kind === "leave" ? "cast_leave" : "cast_rejoin",
      kind === "leave" ? { p_cast_id: c.id, p_left_on: null } : { p_cast_id: c.id });
    const key = Object.keys(LEAVE_MSG).find((k) => (error?.message ?? "").includes(k));
    // ★0190（裁定436 ①c）: RPC 成功の後に auth の失効（退店＝ban・復活＝unban）を route に頼む。RPC 側は staff_pin の削除と kiosk_sessions の終了を済ませている。
    //   route の失敗は退店を止めない（is_active=false が真の防御・再実行で ban し直せる）＝注記を足すだけ
    let retireNote = "";
    if (!error && mig0190On()) {
      try {
        const res = await fetch("/api/auth/retire", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "cast", id: c.id, mode: kind === "leave" ? "ban" : "unban" }) });
        if (!res.ok) retireNote = "（ログインの失効は後で再実行できます。退店したキャストを開いて「ログインの止めをやり直す」から）"; // ★食い違い 26（束 L）: やり直す場所を言う
        else if (kind === "leave") { const j = (await res.json().catch(() => ({}))) as { banned?: boolean; reason?: string; warn?: string }; if (j.banned === false && j.reason === "other active role") retireNote = RETIRE_OTHER_ROLE_NOTE_CAST; else if (retireWarnOf(j)) retireNote = RETIRE_SESSIONS_WARN_NOTE; /* ★r3 377 */ } // ★食い違い 112（束 L）: 兼務
      } catch { retireNote = "（ログインの失効は後で再実行できます。退店したキャストを開いて「ログインの止めをやり直す」から）"; }
    }
    setMsg(error ? (key ? LEAVE_MSG[key] : `${label}に失敗: ${errJa(error.message)}`) : `${label}しました${retireNote}`);
    setBusy(false);
    await reloadLoginCasts();
  }

  // ★食い違い 26（束 L・12/3）: 退店したキャストの「ログインの止めをやり直す」＝route の ban をもう一度（セッションも消す・関数の柵は在籍していない人だけ）
  async function castBanRedo(c: CastLogin) {
    if (!confirm(BAN_REDO_CONFIRM(c.name))) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch("/api/auth/retire", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "cast", id: c.id, mode: "ban" }) });
      const j = (await res.json().catch(() => ({}))) as { banned?: boolean; reason?: string; warn?: string };
      setMsg(!res.ok ? "ログインの止めをやり直せませんでした（もう一度押してください）" : j.banned === false && j.reason === "other active role" ? `ログインの止めはしていません${RETIRE_OTHER_ROLE_NOTE_CAST}` : retireWarnOf(j) ? `ログインの止めをやり直しました${RETIRE_SESSIONS_WARN_NOTE}` /* ★r3 377 */ : BAN_REDO_DONE);
    } catch { setMsg("ログインの止めをやり直せませんでした（もう一度押してください）"); }
    setBusy(false);
  }

  // ★夜間便 N4-1（裁定287-3・0151 ★3）: 保証時給の設定／延長＝set_cast_guarantee(p_cast_id, p_amount, p_start, p_end)。
  //   延長＝現在の保証の終了日の翌日を開始日にして同じ金額で送る（RPC (b) 経路＝戻し行を保証行に書き換える）。成否は節内の Message。
  async function saveGuarantee(c: CastLogin) {
    if (!guaForm) return;
    const amount = Number(guaForm.amount);
    const start = guaForm.start; const end = guaForm.end;
    if (!Number.isInteger(amount) || amount <= 0) { setGuaMsg({ kind: "error", text: "金額は 1 円以上の整数で入力してください" }); return; }
    if (!start || !end || end < start) { setGuaMsg({ kind: "error", text: "終了日は開始日以降にしてください" }); return; }
    setBusy(true); setGuaMsg(null);
    const { error } = await supabase.rpc("set_cast_guarantee", { p_cast_id: c.id, p_amount: amount, p_start: start, p_end: end });
    setBusy(false);
    if (error) {
      if (isRpcMissingError(error.message)) setGuaRpc("missing");
      setGuaMsg({ kind: "error", text: rpcErrJa(error.message) });
      return;
    }
    setGuaMsg({ kind: "success", text: guaForm.mode === "extend" ? `保証時給を ${mdOf(end)} まで延長しました` : `保証時給を設定しました（${mdOf(start)}〜${mdOf(end)}）` });
    setGuaForm(null);
    await loadPlans();
  }

  // ★0154 D2（裁定294-5）: 報酬型の保存＝set_cast_plan（現在行の上書き・今の上書きの報酬型 3 キーだけを入れ替える・guarantee は含めない）
  async function saveRule(c: CastLogin) {
    if (!ruleForm) return;
    const a = castPlanOf[c.id];
    if (!a) { setRuleMsg({ kind: "error", text: "先に待遇プランを割り当ててください（設定 ▸ 待遇プラン）" }); return; }
    if ((a.ov as Record<string, unknown>).guarantee === true) { setRuleMsg({ kind: "warn", text: "保証時給の期間中は報酬型を変更できません（保証の終了後に設定してください）" }); return; }
    const amount = amountKeyOf(ruleForm.rule) ? Number(ruleForm.amount.replace(/[,，¥￥\s]/g, "")) : null;
    const ov = overridesWithRule(a.ov, ruleForm.rule, amountKeyOf(ruleForm.rule) ? (Number.isFinite(amount as number) ? (amount as number) : null) : null);
    if (!ov.ok) { setRuleMsg({ kind: "error", text: ov.err }); return; }
    const ruleFromLabel = ruleEffectLabelOf(c.id); // ★0205 v2: 保存の前に効く月を決める（保存で行が変わる前）
    setBusy(true); setRuleMsg(null);
    const re = mig0316On() ? planEntryMonthOf(today.slice(0, 7), await planMinRead(c.store_id)) : null; // ★0316（食い違い 9）: 報酬型の保存も月の 1 日（確定済みなら次の未確定の月・同じ月はサーバが上書き）
    const { error } = await supabase.rpc("set_cast_plan", { p_cast_id: c.id, p_plan_id: a.planId, p_overrides: ov.overrides, p_valid_from: re ? re.from : null });
    if (error) { setBusy(false); setRuleMsg({ kind: "error", text: error.message.includes("period finalized") ? "今月の給与はもう確定済みのため、報酬型を変えられません" : rpcErrJa(error.message) }); return; } // ★0205 v2: 日付なしで今月が確定済み＝period finalized（今の DB は出さない）
    setRuleMsg({ kind: "success", text: re ? `報酬型を「${payRuleLabelOf(ruleForm.rule, c.employment ?? null)}」にしました（${re.bumped ? planEntryBumpedJaOf(today.slice(0, 7), re.ym) : planMonthLabelOf(re.ym)}）` : `報酬型を「${payRuleLabelOf(ruleForm.rule, c.employment ?? null)}」にしました${ruleFromLabel ? `（${ruleFromLabel}）` : ""}` }); /* ★0316 */ // ★0205 v2: 日付なし＝営業日の月の 1 日から（前の月の下書きは変わらない）・予約してある人はその月
    setRuleForm(null);
    await loadPlans();
    setBusy(false); // 読み直しが終わるまで押せない（savePlan と同じ・相談役 12/26 15:25）
  }
  // ★0316（食い違い 9）: 入口の月の境＝店の確定した回（finalized・paid）を 1 回読む（planSwitchMinOf＝マスタの割り当てと同じ式・set_cast_plan の 'period finalized' と同じ線）
  async function planMinRead(storeId: string): Promise<string | null> {
    const { data } = await supabase.from("payroll_runs").select("period, period_end").eq("store_id", storeId).in("status", ["finalized", "paid"]);
    return planSwitchMinOf((data ?? []) as { period: string; period_end: string | null }[]);
  }
  // ★裁定306-13: 待遇プランの切替＝既存 RPC set_cast_plan（p_overrides は現在の上書きをそのまま＝維持）。確定済みの期は payroll_runs を 1 回読んで止める（保存時のみ・+1）
  async function savePlan(c: { id: string; store_id: string }) {
    if (!planForm) return;
    setPlanMsg(null);
    const { data: run } = await supabase.from("payroll_runs").select("status").eq("store_id", c.store_id).eq("period", planForm.from.slice(0, 7)).maybeSingle();
    const err = planSwitchValidate({ planId: planForm.planId, from: planForm.from, today, runStatus: (run?.status as string | undefined) ?? null, ...(mig0205On() ? { minFrom: planMin } : {}) }); // ★0205 v2: 旗のときは下限＝最後に確定した期の翌日（今日より前でも、確定していない期なら選べる）
    if (err) { setPlanMsg({ kind: "error", text: err }); return; }
    setBusy(true);
    const { error } = await supabase.rpc("set_cast_plan", { p_cast_id: c.id, p_plan_id: planForm.planId, p_overrides: planSwitchOverridesOf(planRowsOf[c.id]), p_valid_from: planForm.from }); // ★M-153: 開いた行の上書きを白名単で絞る（保証行の guarantee・保証の base を持ち込まない）
    if (error) { setBusy(false); setPlanMsg({ kind: "error", text: planSwitchErrJa(error.message) }); return; }
    setPlanMsg({ kind: "success", text: `待遇プランを「${activePlans.find((p) => p.id === planForm.planId)?.name ?? ""}」にしました（${planForm.from} から）。${NOTE_PLAN_SWITCH}` });
    setPlanForm(null);
    await loadPlans(); // ★プランの読み直しの便: 前は load()（体入の台帳）だけ＝画面が前のプランを持ったままで、続けて報酬型を保存するとプランが前に戻った
    setBusy(false); // 読み直しが終わるまで押せない（相談役 12/26 15:10）
  }
  // ★0154 D6（裁定294-9）: 契約区分の変更＝set_cast_employment（owner のみ・給与期の初日のみ・確定済み期には遡れない）
  async function saveEmployment(c: CastLogin) {
    if (!empForm) return;
    setBusy(true); setEmpMsg(null);
    const { error } = await supabase.rpc("set_cast_employment", { p_cast_id: c.id, p_employment: empForm.employment, p_valid_from: empForm.from });
    setBusy(false);
    if (error) {
      const m = error.message;
      setEmpMsg({ kind: "error", text: m === "bad valid_from" ? "契約区分の変更は給与期の初日（月初）からのみです" : m === "period finalized" ? "確定済みの給与期には遡れません（次の期の初日以降を指定してください）" : rpcErrJa(m) });
      return;
    }
    setEmpMsg({ kind: "success", text: `契約区分を「${empForm.employment}」にしました（${empForm.from} から）` });
    setEmpForm(null);
    await reloadLoginCasts();
  }

  const docs = (tr: Trial) => tr.documents ?? {};
  const allDocs = (tr: Trial) => DOC_KEYS.every((d) => docs(tr)[d.key] === true);

  // ── F3g' castログイン招待（招待=未結線 / PW再発行=結線済み・POST /api/cast/invite） ──
  const reloadLoginCasts = useCallback(async () => {
    // mig0074: left_on を含め、page.tsx と同一の取得にする（.eq(is_active,true) を外す＝段C2 の在籍/退店タブ前提）。
    const { data } = await supabase.from("casts").select(CAST_RELOAD_COLS + trialCastColsOf()) /* ★裁定414 追補（0180）: okuri_tier はフラグ true のときだけ */.order("name"); // ★0154 D2／D6・★GV-C C-14f: 在籍区分
    setLoginCasts((data ?? []) as unknown as CastLogin[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // D2-4: 指名ランクの割当（set_cast_rank_of）。null=解除。失敗トークンは日本語化。
  // ★裁定337（0167・便 X-13d-2b）: シフト希望の方式＝キャスト個別の上書き（null＝店の既定に従う）。保存は set_cast_shift_request_mode（owner ∨ manager 自店・課金ゲート・監査）。
  // ★裁定414 追補（0180）: 送り区分＝set_cast_okuri_tier（owner ∨ manager 自店・店の区分にある code だけ・null＝区分なし＝ベース額）
  async function setOkuriTier(c: CastLogin, tier: string | null) {
    setMsg(null); setBusy(true);
    const { error } = await supabase.rpc("set_cast_okuri_tier", { p_cast_id: c.id, p_tier: tier });
    setBusy(false);
    if (error) { setMsg(error.message.includes("forbidden") ? "権限がありません" : error.message.includes("billing locked") ? "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の状態により変更できません」＝辞書 lib/nox/errors の字へ */ : error.message.includes("bad tier") ? "区分の値が正しくありません（店設定の区分から選びます）" : errJa(error.message)); return; }
    setLoginCasts((rows) => rows.map((r) => (r.id === c.id ? { ...r, okuri_tier: tier } : r)));
    setMsg(tier === null ? "送り区分を「区分なし（ベース額）」にしました" : `送り区分を「${okuriTiersOf(c.store_id).find((t) => t.code === tier)?.name ?? tier}」にしました`);
  }
  async function setShiftMode(c: CastLogin, mode: "shift" | "off_only" | null) {
    setMsg(null);
    setBusy(true);
    const { error } = await supabase.rpc("set_cast_shift_request_mode", { p_cast_id: c.id, p_mode: mode });
    setBusy(false);
    if (error) {
      setMsg(error.message.includes("forbidden") ? "権限がありません" : error.message.includes("billing locked") ? "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の状態により変更できません」＝辞書 lib/nox/errors の字へ */ : error.message.includes("bad mode") ? "方式の値が正しくありません" : errJa(error.message));
      return;
    }
    setLoginCasts((rows) => rows.map((r) => (r.id === c.id ? { ...r, shift_request_mode: mode } : r)));
    setMsg(mode === null ? "シフト希望の方式を店の既定に戻しました" : `シフト希望の方式を「${SHIFT_REQUEST_MODE_LABEL[mode]}」にしました`);
  }
  async function assignRank(c: CastLogin, rankId: string | null) {
    setMsg(null);
    setBusy(true);
    const { error } = await supabase.rpc("set_cast_rank_of", { p_cast_id: c.id, p_rank_id: rankId });
    setBusy(false);
    setMsg(error
      ? (error.message.includes("inactive rank") ? "停止中のランクは指定できません"
        : error.message.includes("bad rank") ? "このお店のランクではありません"
        : error.message.includes("not found") ? "キャストが見つかりません（再読込してください）"
        : error.message.includes("forbidden") ? "権限がありません"
        : error.message)
      : rankId ? "指名ランクを割り当てました" : "指名ランクを解除しました");
    await reloadLoginCasts();
  }

  function openInvite(c: CastLogin, mode: "invite" | "reset") {
    setInvTarget(c); setInvMode(mode); setInvEmail(""); setInvErr(null); setInvResult(null); setInvCopied(false);
    setInvIdemKey(crypto.randomUUID()); // 送信意図ごとに1つ＝リトライは同キー（route が二重作成を止める）
  }

  async function submitInvite() {
    if (!invTarget) return;
    setBusy(true); setInvErr(null);
    try {
      const res = await fetch("/api/cast/invite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          castId: invTarget.id,
          action: invMode,
          email: invMode === "invite" && invEmail.trim() ? invEmail.trim() : undefined, // 空なら送らない＝合成 email を route が自動発行
          idemKey: invMode === "invite" ? invIdemKey : undefined,
        }),
      });
      const body = (await res.json()) as InviteResult & { error?: string };
      if (!res.ok) setInvErr(body.error ?? `失敗しました（${res.status}）`);
      else {
        setInvResult(body);
        if (body.initial_password) setMsg(invMode === "invite" ? `${invTarget.name} を招待しました。初期パスワードは、招待の直後の窓にだけ表示されます。閉じた後は、もう表示されません` : `${invTarget.name} のパスワードを再発行しました。新しいパスワードは、再発行の直後の窓にだけ表示されます。閉じた後は、もう表示されません`); // ★12/02 夜便 C-9（13 と同じ形）: 窓を閉じた後の緑の 1 行（Toast は文言で色を決める＝ERROR_WORDS の語を入れない）
        await reloadLoginCasts();
      }
    } catch (e) {
      setInvErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // ★12/02 夜便 C-9（13 と同じ形）: パスワードを出した窓は「閉じる」だけで閉じる（外・Esc では閉じない）。閉じる前に確かめる＝閉じた後は出し直せない
  function closeInvite() {
    if (invResult?.initial_password && !confirm("閉じると、このパスワードは二度と表示できません。控えましたか？")) return;
    setInvTarget(null);
  }

  async function copyInvite() {
    if (!invResult?.initial_password) return;
    await navigator.clipboard.writeText(`${invResult.login_email}\n${invResult.initial_password}`);
    setInvCopied(true);
  }

  async function toggleDoc(tr: Trial, key: string) {
    const next = { id_doc: false, contract: false, pledge: false, bank: false, ...docs(tr), [key]: !docs(tr)[key] };
    await rpc("書類を更新", "trial_update", { p_trial_id: tr.id, p_documents: next });
  }
  async function setRating(tr: Trial, r: number) {
    await rpc("評価を更新", "trial_update", { p_trial_id: tr.id, p_rating: r });
  }

  // ── 段C2 派生値（すべて既存データの client 再形＝新規取得なし）──
  const hit = (name: string) => !q.trim() || name.toLowerCase().includes(q.trim().toLowerCase());
  // E8-5 casts#2: ランク絞り込み（"none"=ランクなし）を検索に AND 合成
  const rankHit = (c: CastLogin) =>
    rankFilter === "" || (rankFilter === "none" ? !c.rank_id : c.rank_id === rankFilter);
  // ★裁定374（GV-B W-4）: 今期の時給＝プレビューの PayResult から（currentWageOf）・達成状況＝/mine と同じ cardAxesOf（個別＞プラン既定＞なし・採用軸だけ）
  const calToday = jstToday();
  const salesByCast = sumCastSales(w4.sales);
  // ★287: 小計の店は達成状況の売上の軸を「売上（小計）」と出す（上の読みと同じ店の鍵）。請求額の店は今までの呼び名のまま
  const w4SalesSubtotal = salesRpcOfSettings((stores.find((st) => st.id === (myStoreId || stores[0]?.id))?.settings_json ?? null) as Record<string, unknown> | null, mig0201qOn()) === "get_cast_sales_subtotal";
  const w4AxisLabelOf = (a: CardAxis): string => (a.key === "sales" && w4SalesSubtotal ? SALES_SUBTOTAL_AXIS_LABEL : a.label);
  const w4StoreId = myStoreId || stores[0]?.id || ""; // ★門 16（328）: 今期の時給・ノルマを読んだ店（上の w4 の読みと同じ選び方）
  const wageOf = (c: CastLogin): CurrentWage | null => { const pv = w4.pay[c.id]; if (!pv) return null; const a = castPlanOf[c.id]; const pl = a ? (plansById[a.planId] as unknown as { slide_period?: unknown; slide_apply?: unknown } | undefined) : undefined; return currentWageOf(pv.pay as never, { planName: pv.planName || (a ? plansById[a.planId]?.name : null) || null, slidePeriod: pl?.slide_period, slideApply: pl?.slide_apply ?? null, today: calToday, planBase: a ? plansById[a.planId]?.base ?? null : null, rows: planRowsOf[c.id] ?? [] /* ★便 P174 T-5（GV-55／56）: wageNowOf で時給・接尾・保証を 1 本に */ }); };
  const normAxesOfCast = (c: CastLogin): CardAxis[] => {
    const sj = stores.find((st) => st.id === c.store_id)?.settings_json ?? null;
    const axes = normAxesOf(sj); const scope = shimeiScopeOf(sj);
    const a = castPlanOf[c.id]; const pl = a ? plansById[a.planId] : null;
    const resolved = resolveQuotaOf(planDefaultQuotaOf(normTargetsOf(pl ?? null), axes), w4.quotas[c.id] ?? null, axes, scope);
    const daysT = resolveNormTargetsOf(normTargetsOf(pl ?? null), { days: w4.norms[c.id]?.days_target ?? 0 }, axes);
    const act = salesByCast.get(c.id) ?? { hon: 0, jonai: 0, dohan: 0, sales: 0 };
    return cardAxesOf({ days: axes.days ? daysT.value.days : null, ...resolved.quota }, { days: w4.inDays[c.id] ?? 0, hon: act.hon, jonai: act.jonai, dohan: act.dohan, sales: act.sales });
  };
  const normPace = normPacePctOf(monthElapsedOf(calToday)); // ★便 4 の 5-3: 今日の目安（%）
  const normBarOf = (a: CardAxis): string => (normAxisOnPaceOf(a, monthElapsedOf(calToday)) ? "var(--ok)" : "var(--bad)"); // ★便 4 の 5-3: 目安以上＝緑・目安より下＝赤
  const normStatusOf = (c: CastLogin): NormStatus => castNormStatusOf(normAxesOfCast(c), monthElapsedOf(calToday));
  const wageTiers = wageTiersOf(loginCasts.filter((c) => c.is_active).map((c) => wageOf(c)?.hourly ?? 0));
  const planNames = [...new Set(loginCasts.filter((c) => c.is_active).map((c) => { const a = castPlanOf[c.id]; return a ? plansById[a.planId]?.name ?? "" : ""; }).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ja"));
  const w4Hit = (c: CastLogin) => (planFilter === "" || (castPlanOf[c.id] ? plansById[castPlanOf[c.id].planId]?.name === planFilter : false))
    && (normFilter === "" || normStatusOf(c) === normFilter)
    && (wageFilter === "" || String(wageOf(c)?.hourly ?? 0) === wageFilter);
  const isTrialCast = (c: CastLogin) => isTrialCastOf(c, castPlanOf[c.id] ? plansById[castPlanOf[c.id].planId]?.name ?? null : null); // ★GV-C C-14f（裁定396）: 体入タブ＝在籍区分で絞る
  const shownCasts = loginCasts.filter((c) => (filter === "trial" ? isTrialCast(c) : filter === "today" ? c.is_active && isTodayWorking(todayStateOfCast(c.id)) : c.is_active === (filter === "active")) && hit(c.name) && (filter === "trial" || (rankHit(c) && w4Hit(c))))
    .sort((a, b) => sortKey === "wage" ? (wageOf(b)?.hourly ?? 0) - (wageOf(a)?.hourly ?? 0) || a.name.localeCompare(b.name, "ja")
      : sortKey === "rate" ? normRateOf(normAxesOfCast(b)) - normRateOf(normAxesOfCast(a)) || a.name.localeCompare(b.name, "ja")
      : a.name.localeCompare(b.name, "ja")); // ★裁定374: 並び替え＝名前・時給・達成率 // ★裁定353: 今日出勤＝確定シフトあり／出勤中／退勤
  const shownTrials = trials.filter((tr) => hit(tr.name));
  const pageCasts = useLoadMore(shownCasts, 24, `${filter}|${q}|${rankFilter}|${planFilter}|${normFilter}|${wageFilter}|${sortKey}`) /* ★328（12/8 の下書き）: ノルマ・時給の絞り込みも鍵に（旧＝変えても最初の 24 枚に戻らなかった） */; // ★便 M5b M-60: キャストのカードは 24 枚ずつ・絞り込みは全件に掛けてから・条件が変われば最初の 24 枚に戻す
  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? "—";
  const nomTotal = (id: string) => { const r = rankOf[id]; return r ? r.hon + r.jonai + r.dohan : 0; };
  // E8-5 casts#1: KPI 4枚（在籍/体入/未招待/今月出勤者）＝既存 state の再形のみ
  const kpiActive = loginCasts.filter((c) => c.is_active).length;
  const kpiUninvited = loginCasts.filter((c) => c.is_active && !c.user_id).length;
  const kpiWorked = loginCasts.filter((c) => c.is_active && (attDaysOf[c.id] ?? 0) > 0).length;
  // ★裁定193（B1・K7）: メール未登録＝在籍かつ（未招待 or users.email が null）。既存 KPI 4 枚は据え置き＝5 枚目
  const kpiNoEmail = loginCasts.filter((c) => c.is_active && (!c.user_id || !emailByUser[c.user_id])).length;
  // E8-5 casts#3: 副次情報のラベル（ランク名・プラン名）
  const rankNameOf = (c: CastLogin) => (c.rank_id ? ranks.find((r) => r.id === c.rank_id)?.name ?? null : null);
  const planNameOf = (id: string) => { const a = castPlanOf[id]; return a ? plansById[a.planId]?.name ?? null : null; };
  // ★N4-2（裁定282-3）: 保証時給の残りが 7 日以内なら印（純関数・0151 未適用でも cast_plan に保証行が無ければ null）
  // ★0205 v2（相談役 11/24 4:10 の ■3）: 報酬型の保存（日付なし）で効き始める月の文＝開いた行の開始日と営業日の今日（set_cast_plan 版 2 と同じ決まり）・旗 false は null
  const ruleEffectLabelOf = (id: string): string | null => mig0205On() ? dateLessLabelOf(today, (planRowsOf[id] ?? []).find((r) => r.valid_to === null)?.valid_from ?? null, (planRowsOf[id] ?? []).reduce<string | null>((m, r) => (r.valid_to && (!m || r.valid_to > m) ? r.valid_to : m), null)) : null;
  const guaBadgeOf = (id: string) => guaranteeBadgeOf(guaranteeStateOf(planRowsOf[id] ?? [], today));
  const selCast = sel?.kind === "cast" ? loginCasts.find((c) => c.id === sel.id) ?? null : null;
  // ★GV-3（便 N1013b B-8）: 店の制度「ノルマ」の ON/OFF（sys_norms・欠損＝ON）＝今月のノルマの入力口の出し分け
  const normsOnOf = (sid: string) => isSystemOn(stores.find((st) => st.id === sid)?.settings_json ?? null, "sys_norms");
  // ★裁定300-2: 店の送り方式・ベース額（stores.settings_json＝page が同じクエリで渡す）
  const okuriTiersOf = (sid: string) => okuriFlatTiersOf((stores.find((st) => st.id === sid)?.settings_json ?? null) as Record<string, unknown> | null); // ★裁定414 追補（0180）
  const okuriOf = (sid: string) => { const sj = stores.find((st) => st.id === sid)?.settings_json ?? null; return { mode: okuriModeOf(sj as Record<string, unknown> | null) /* ★裁定414: 4 方式 */, base: typeof sj?.okuri_base_amount === "number" ? (sj.okuri_base_amount as number) : 0 }; };
  const selTrial = sel?.kind === "trial" ? trials.find((tr) => tr.id === sel.id) ?? null : null;

  return (
    <div className="nox-mv1">
      {/* 段0R 第1陣: モック .head を新シェルの nox-hero へ（/master・/home と同基準） */}
      {/* ★裁定141（v3.1 K2）: lead はモック語彙のうち器のある語だけで寄せる（「勤務条件・連絡先」は器なし＝書かない） */}
      <PageHead helpBtn title="キャスト管理"
        />
      <Toast msg={msg} />
      <ContactChangesPanel canConfirm={isOwner || !!myStoreId} />{/* ★便 ON-3（0176 ★4）: 連絡先の変更（未確認）＝0 件なら出ない */}

      {/* E8-5 casts#1（T1）: KPI 帯4枚＝既存 state の再形のみ（新規取得ゼロ）→ ★便 M5b M-56: 5 枚＝1 段（five）・狭い幅は 3＋2 にきれいに折り返す */}
      <div className="nox-repsum five">
        <div className="nox-rs"><div className="l">在籍</div><div className="v num">{kpiActive}名</div></div>
        <div className="nox-rs"><div className="l">体入中</div><div className="v num">{trials.length + loginCasts.filter(isTrialCast).length}名</div></div>{/* ★GV-C C-14f: 在籍区分 体入を足す */}
        <div className="nox-rs"><div className="l">未招待</div><div className="v num">{kpiUninvited}名</div></div>
        <div className="nox-rs"><div className="l">今月出勤者</div><div className="v num">{kpiWorked}名</div></div>
        {/* ★裁定193（B1・K7）: モック KPI「メール未登録」（在籍のうち未招待 or email 未登録） */}
        <div className="nox-rs"><div className="l">メール未登録</div><div className="v num">{kpiNoEmail}名</div></div>
      </div>

      {/* ★0155（裁定309-3・便 S-3）: 廃棄候補（owner のみ描画）。行の「詳細」で既存の詳細モーダルを開く。廃棄の操作はマスタ ▸ システム（機密・税務情報）で行う */}
      {/* ★見やすさ 1 の後半（相談役 12/18 10:38 の H）: 該当 0 人なら箱ごと出さない。1 人以上の時だけ赤い 1 行の帯「⚠ マイナンバーの廃棄候補 N 人 ›」（押すと今の一覧）＋「ⓘ 説明」（長い文は 1 字も変えずに中へ・機密情報へのリンクも中に残す）。出る人の条件・見える役（owner）・読み（今の 1 本）は変えない */}
      {isOwner && discardCands !== null && discardCands.length > 0 && (
        <section className="nox-alertband" style={{ marginBottom: 12 }} data-discard-band={discardCands.length}>
          {/* ★言葉の便: 説明は帯の行の下に（帯のボタンと［説明］は動かさない） */}
          <HelpQ word="説明" row={{ left: (
            <button type="button" className="nox-alertband-btn" aria-expanded={discardOpen} onClick={() => setDiscardOpen((v) => !v)} data-discard-open="1">⚠ マイナンバーの廃棄候補 <span className="num">{discardCands.length}</span> 人 {discardOpen ? "▾" : "›"}</button>
          ) }}>
            <span style={{ display: "block", lineHeight: 1.7 }}>
              {/* ★裁定483（2026-11-11）: 「法定保存期間満了」「7 年を過ぎ」の言い切りを外す（年数は店の運用の目安・判断はオーナー） */}
              {mig0201fOn()
                ? MYNUMBER_DISCARD_NOTE_0201F /* ★0201f（裁定483・499-3）: 言葉は「最後に報酬の支払いがあった年」 */
                : "退店日の翌年 1 月 1 日から一定の年数（いまは 7 年＝お店の運用の目安）が過ぎ、マイナンバーの登録が残っているキャスト。廃棄するかはオーナーが判断します。"}廃棄は
              <Link href="/master/system#secrets" className="nox-link" data-cast-link-secrets-discard="1">権限・情報管理 › 機密情報</Link>{/* ★便 12（相談役 12/17 23:06 の 3）: 字はナビの呼び名・行き先は機密情報のタブ（#secrets） */}
              でキャストを選んで行います（理由必須・元に戻せません）。
            </span>
            </HelpQ>
          {discardOpen && (
              <div style={{ display: "grid", gap: 6 }}>
                {discardCands.map((c) => (
                  <div key={c.cast_id} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 14, borderBottom: "1px solid var(--line)", padding: "4px 0" }}>
                    <span style={{ fontWeight: 700 }}>{c.name}</span>
                    <span style={lbl}>{storeName(c.store_id)}</span>
                    {mig0201fOn() && c.in_service && <span style={{ ...lbl, color: "var(--warning)" }} data-discard-in-service="1">{MYNUMBER_IN_SERVICE_LABEL}</span>}
                    {mig0201fOn() ? (c.last_tax_year != null ? <span style={lbl}>{MYNUMBER_LAST_PAY_YEAR_LABEL} <span className="num">{c.last_tax_year}</span></span> : c.registered_on ? <span style={lbl}>登録 <span className="num">{c.registered_on}</span></span> : null) : null}
                    {(!mig0201fOn() || !c.in_service) && c.left_on && <span style={lbl}>退店日 <span className="num">{c.left_on}</span></span>}
                    <span style={lbl} data-discard-due="1">{MYNUMBER_DUE_LABEL} <span className="num">{c.due_on}</span></span>{/* ★裁定576: 「期限」の赤をやめ「目安」の字に（色は他の項目と同じ） */}
                    <button type="button" style={{ ...btnGhost, marginLeft: "auto" }}
                      onClick={() => { setSel({ kind: "cast", id: c.cast_id }); setDtab("basic"); }}>詳細</button>
                  </div>
                ))}
              </div>
          )}
        </section>
      )}

      {/* ツールバー＝検索＋在籍/体入/退店済み（既存 is_active と trials の再形・新規取得なし） */}
      <div className="nox-ctoolbar">
        <input
          value={q} onChange={(e) => setQ(e.target.value)} placeholder="名前で検索"
          style={{ ...input, width: 200 }} aria-label="名前で検索"
        />
        <div className="nox-seg">
          {([["active", "在籍"], ["today", "今日出勤"], ["trial", "体入"], ["left", "退店済み"]] as const).map(([k, label]) => (/* ★裁定353: 「今日出勤」 */
            <button key={k} className={filter === k ? "on" : ""}
              onClick={() => { setFilter(k); setSel(null); }}>{label}</button>
          ))}
        </div>
      </div>
      <AddButton testId="cast-add" onClick={() => { if (!showAdd) setTrialAdd((x) => ({ ...x, start: bizToday(bizCutoff) })); setShowAdd((v) => !v); }}>＋ {filter === "trial" ? "体入を追加" : "キャスト登録"}</AddButton>{/* ★便 M5b M-55: 一覧の上・中央・主ボタン（大） */}
      {/* ★裁定374（GV-B W-4）: 絞り込みチップ＝待遇プラン／ノルマ（達成・進行中・未達）／時給の段・並び替え＝名前・時給・達成率（既存 state の再形＋当月の実績 1 本） */}
      {filter !== "trial" && (
        <div className="nox-ctoolbar" data-w4-filters="1" style={{ gap: 8, flexWrap: "wrap", margin: "0 0 10px" }}>
          <span style={{ fontSize: 14, color: "var(--sub)" }}>並び替え</span>
          <SegSelect value={sortKey} onChange={(v) => setSortKey(v as "name" | "wage" | "rate")} options={[["name", "名前"], ["wage", "時給"], ["rate", "達成率"]] as const} ariaLabel="並び替え" />
          {planNames.length > 0 && (
            <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
              {["", ...planNames].map((n) => <button key={n || "all"} type="button" className={`nox-chip${planFilter === n ? " on" : ""}`} style={{ ...btnGhost, ...t.btnSm, ...(planFilter === n ? CHIP_ON : {}) }} onClick={() => setPlanFilter(n)}>{n || "全プラン"}</button>)}
            </span>
          )}
          <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
            {([["", "ノルマ: 全員"], ["done", "達成"], ["progress", NORM_STATUS_LABEL.progress], ["behind", NORM_STATUS_LABEL.behind]] as const).map(([k, l]) => <button key={k || "all"} type="button" className={`nox-chip${normFilter === k ? " on" : ""}`} style={{ ...btnGhost, ...t.btnSm, minHeight: 44, ...(normFilter === k ? CHIP_ON : {}) }} onClick={() => setNormFilter(k)}>{l}</button>)}
          </span>
          {wageTiers.length > 1 && (
            <span style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>
              {["", ...wageTiers.map(String)].map((w) => <button key={w || "all"} type="button" className={`nox-chip${wageFilter === w ? " on" : ""}`} style={{ ...btnGhost, ...t.btnSm, ...(wageFilter === w ? CHIP_ON : {}) }} onClick={() => setWageFilter(w)}>{w ? `¥${Number(w).toLocaleString()}` : "時給: 全段"}</button>)}
            </span>
          )}
        </div>
      )}
      {/* E8-5 casts#2（T2）: ランク絞り込み＝チップ（プルダウン新設禁止の規律）。ranks が無い店は出さない */}
      {filter !== "trial" && ranks.filter((r) => r.is_active).length > 0 && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", margin: "0 0 12px" }}>
          {[["", "全ランク"], ["none", "ランクなし"] as const,
            ...ranks.filter((r) => r.is_active).map((r) => [r.id, r.name] as const)].map(([v, label]) => (
            <button key={v || "all"} type="button"
              className="nox-chip"
              style={{
                ...btnGhost, padding: "4px 12px", fontSize: 14,
                ...(rankFilter === v ? CHIP_ON : {}), /* ★#80 */
              }}
              onClick={() => setRankFilter(v as string)}>
              {label}
            </button>
          ))}
        </div>
      )}

      {/* ★DP1 P3（裁定 DP1-⑨・E8 casts#9）: 登録フローをモック `castDialog` 準拠の**モーダルへ集約**した。
          旧＝一覧の上にインラインの section をトグル表示（横1列の flex フォーム）。
          新＝モーダル（modalhead＋modalbody＋formgrid＋actions）＋**登録後にやることを同じ面に集約**。
          ★送る RPC も引数も現行のまま（体入=trial_register／本登録=cast_create）＝器を変えただけ。
          ★写真・待遇プラン・ログイン招待は**登録の送信には含めない**（＝機能不変）。
            モックは1フォームに畳んでいるが、NOX では
              - 写真   … Storage（段P）へのアップロード＝別 authz（storage.objects ポリシー3本）
              - プラン … /master/cast-comp/plan の cast_plan 割当
              - 招待   … POST /api/cast/invite（PW 一度だけ表示）
            と**それぞれ authz と経路が違う**うえ、同じフォームを trial_hire 経路も共有している
            （E8-5 が casts#9 を「誤操作リスク＞見た目の利得」でスキップした理由がここ）。
            そこで**集約は「1つの面に順序として見せる」ところまで**とし、実行は既存の操作のまま残す。 */}
      {showAdd && (
        <Modal onClose={() => { if (!busy) setShowAdd(false); }} maxWidth={560} scroll>
          <div className="nox-modalhead">
            <h3 style={{ ...secTitle, margin: 0 }}>{filter === "trial" ? "体入を追加" : "キャストを登録"}</h3>
            <button type="button" style={{ ...btnGhost, padding: "2px 10px" }}
              disabled={busy} onClick={() => setShowAdd(false)}>×</button>
          </div>
          <div className="nox-modalbody">
            <p style={{ ...t.sub, margin: "0 0 14px", lineHeight: 1.7 }}>
              {filter === "trial"
                ? "在籍区分「体入」で登録し、店の既定のプランと体入の開始日を一度に設定します（体入の間は体入の時給で計算します）。保証時給は自動では付けません（要るときは詳細から）。本採用・見送りは詳細から。"
                : "体入を経ずに直接登録します（実績はゼロから）。体入で始める人は「体入」の一覧の「体入を追加」から登録します。"}
            </p>
            {filter === "trial" && (() => { /* ★裁定490（B2-1）: 開始日（必須・既定は今日）と、既定のプランが無い店のプランの選択 */
              const sid = myStoreId || stores[0]?.id || "";
              const dp = trialPlanOf(sid);
              const cands = ofStoreRows(activePlans, sid).filter((p) => p.name !== TRIAL_PLAN_NAME);
              return (
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end", margin: "0 0 12px" }} data-trial-add-terms="1">
                  <label style={{ display: "grid", gap: 2, fontSize: 14 }}>体入の開始日（必須）
                    <DatePicker value={trialAdd.start} disabled={busy} onChange={(v) => setTrialAdd((x) => ({ ...x, start: v }))} width={150} ariaLabel="体入の開始日" />
                  </label>
                  {dp ? <span style={{ fontSize: 14, color: "var(--v2-muted)" }} data-trial-add-plan="default">体入の間のプラン：{activePlans.find((p) => p.id === dp)?.name}（店の既定）</span>
                    : cands.length === 0 ? <span style={{ fontSize: 14, color: "var(--warning)" }} data-trial-add-plan="none">{TRIAL_HIRE_NO_PLAN_NOTE}</span>
                    : <label style={{ display: "grid", gap: 2, fontSize: 14 }}>体入の間のプラン（店の既定が未設定）
                        <select value={trialAdd.planId ?? ""} onChange={(e) => setTrialAdd((x) => ({ ...x, planId: e.target.value || null }))} disabled={busy} style={{ ...input, width: "auto" }} aria-label="体入の間のプラン" data-trial-add-plan="pick">
                          <option value="">選んでください…</option>
                          {cands.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </label>}
                  {mig0201cOn() && trialStoreTermsOf(stores.find((s) => s.id === sid)?.settings_json ?? null).wage === null && <p style={{ flexBasis: "100%", margin: 0, fontSize: 14, color: "var(--bad)", lineHeight: 1.6 }} data-trial-add-wage-missing="1">{TRIAL_STORE_WAGE_MISSING_NOTE}</p>}{/* ★c12（決めの問い 3）: 店の体入の時給が無い時だけ 1 行（読むのは持っている settings_json だけ・登録と式は変えない） */}
                </div>
              );
            })()}
            <RegisterForm
              key={filter} stores={stores} isOwner={isOwner} myStoreId={myStoreId} busy={busy}
              fixedKind={filter === "trial" ? TRIAL_KIND : undefined}
              onSubmit={async (a) => {
                if (filter === "trial") return addTrialCast(a); // ★GV-C C-14f（裁定396）: 一括設定
                // ★便 X13-H H-11: cast_create は本入店日を持たない＝登録の直後に set_cast_profile（源氏名＋本入店日・audit あり）を続けて呼ぶ
                const { _joined_on: jo, ...ca } = a as Record<string, unknown> & { _joined_on?: string };
                setBusy(true); setMsg(null);
                const c = await supabase.rpc("cast_create", ca);
                if (c.error || !c.data) { setBusy(false); setMsg(`キャストを登録に失敗: ${rpcErrJa(c.error?.message ?? "no id")}`); return false; }
                if (jo) {
                  const pf = await supabase.rpc("set_cast_profile", { p_cast_id: c.data as string, p_name: String(ca.p_name ?? ""), p_joined_on: jo });
                  if (pf.error) { setBusy(false); setMsg(`キャストは登録しました。本入店日の設定に失敗しました（詳細の「編集」から入れてください）: ${rpcErrJa(pf.error.message)}`); await reloadLoginCasts(); return true; }
                }
                setBusy(false); setMsg(`キャストを登録しました${jo ? `（本入店日 ${jo}）` : ""}`);
                await reloadLoginCasts();
                return true;
              }}
            />
            {/* ★登録後にやること＝モックが同じフォームに置いている3項目の「行き先」を同じ面に集約する。
                ここでは**何も送らない**（案内のみ）。実行は登録後に一覧からそのキャストを選んで行う。 */}
            <div className="nox-inset" style={{ padding: "12px 14px", marginTop: 18 }}>
              <p style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)", margin: "0 0 8px" }}>
                登録した後に設定する項目
              </p>
              <ol style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--sub)", lineHeight: 1.9 }}>
                <li><b style={{ color: "var(--v2-text)" }}>プロフィール写真</b>：一覧でそのキャストを選び「写真を登録」から設定します（任意）。</li>
                <li><b style={{ color: "var(--v2-text)" }}>指名料ランク</b>：詳細の「待遇・バック」の「指名料ランク」で設定します（指名料に反映されます）。</li>
                {filter === "trial" ? (/* ★相談役 11/26 夜便 N の N5 b（#25）: 体入の追加は店の既定のプランを開始日から自動で付ける（addTrialCast＝裁定490）＝割り当ての案内は出さない */
                  <li><b style={{ color: "var(--v2-text)" }}>待遇プラン</b>：体入の追加で店の既定のプランを開始日から自動で割り当てます（変えるときは詳細の「待遇・バック」から）。</li>
                ) : (
                  <li>
                    <b style={{ color: "var(--v2-text)" }}>待遇プラン</b>：
                    <Link href="/master/cast-comp/plan" className="nox-link">設定 ▸ 待遇プラン</Link>
                    で割り当てます。
                  </li>
                )}
                {/* ★N5 b（#10）: 「招待」は一覧ではなく詳細の「アカウント」タブにある */}
                <li><b style={{ color: "var(--v2-text)" }}>ログイン招待</b>：一覧でそのキャストを選び、詳細の「アカウント」タブの「招待」からアカウントを発行します（初期パスワードは一度だけ表示）。</li>
              </ol>
            </div>
          </div>
        </Modal>
      )}

      {/* カードグリッド（モック .cards）＝写真・名前・状態・月次2数値だけ。機微情報は出さない。 */}
      {filter === "trial" && shownTrials.length > 0 && (
        <div className="nox-cardgrid" data-legacy-trials="1" style={{ marginBottom: 12 }}>{/* ★GV-C C-14f: 旧・体入台帳（trials）は残っている間だけ出す */}
          {shownTrials.map((tr) => (
            <button key={tr.id} className={`nox-ccard ${sel?.kind === "trial" && sel.id === tr.id ? "sel" : ""}`}
              onClick={() => { setSel({ kind: "trial", id: tr.id }); setDtab("basic"); }}>
              <span className="nox-ctag">体入</span>
              <div className="chead">
                {/* ★体入は写真なし固定＝trials に casts 行がまだ無い（写真パスは cast_id 由来）。 */}
                <CastAvatar name={tr.name} size={44} />
                <div>
                  <div className="cname">{tr.name}</div>
                  <div className="csub">体入 {tr.trial_date ?? "—"}</div>
                </div>
              </div>
              <div className="cstats">
                <div className="cstat"><div className="l">書類</div><div className="v">{allDocs(tr) ? "完了" : "未完了"}</div></div>
                <div className="cstat"><div className="l">評価</div><div className="v num">{tr.rating ? `★${tr.rating}` : "—"}</div></div>
              </div>
            </button>
          ))}
        </div>
      )}
      {(
        <div className="nox-cardgrid">
          {shownCasts.length === 0 && (
            <p style={{ ...t.sub, margin: 0 }}>
              {loginCasts.some((c) => (filter === "trial" ? isTrialCast(c) : filter === "today" ? c.is_active && isTodayWorking(todayStateOfCast(c.id)) : c.is_active === (filter === "active"))) ? "この条件に合うキャストはいません" /* ★便 4 の 5-3-6: 絞り込みで 0 人の時 */ : filter === "trial" ? "体入中のキャストはいません。" : filter === "active" ? "在籍キャストがいません。" : filter === "today" ? "今日の出勤（確定シフト・出勤中・退勤）はいません。" : "退店済みのキャストはいません。"}
            </p>
          )}
          {pageCasts.shown.map((c) => (
            <button key={c.id} className={`nox-ccard ${sel?.kind === "cast" && sel.id === c.id ? "sel" : ""}`}
              onClick={() => { setSel({ kind: "cast", id: c.id }); setDtab("basic"); }}>
              {!c.is_active && <span className="nox-ctag off">{c.left_on ? `退店 ${c.left_on}` : "退店"}</span>}
              {c.is_active && isTrialCast(c) && <span className="nox-ctag">体入</span>}
              <div className="chead">
                <CastAvatar name={c.name} url={photoUrls.get(c.id)} size={44} />
                <div>
                  <div className="cname">{c.name}</div>
                  <div className="csub">{c.is_active ? "在籍" : "退店"} / {c.user_id ? "招待済み" : "未招待"}{/* ★468（門 6・相談役 12/11 15:55）: user_id があるのは招待した事だけ＝「ログイン済み」ではない・アカウントの行と同じ「招待済み」 */}</div>
                  {c.is_active && <div className="csub" data-today-state={todayStateOfCast(c.id).key} style={{ color: todayStateOfCast(c.id).key === "working" ? "var(--ok)" : todayStateOfCast(c.id).key === "absent" ? "var(--bad)" : undefined }}>今日: <TodayNw text={todayStateOfCast(c.id).label} /></div>}{/* ★裁定353: 今日の状態 1 行 */}
                  {/* E8-5 casts#3: 副次情報（ランク・プラン名）。LINE 連携は T3 後送り＝出さない */}
                  {/* ★裁定196'（B1・K16）: ランク名／プラン名をモックのバッジ形（nox-stpill）へ＝表示スタイルのみ・値は不変・意味名トークン */}
                  {(rankNameOf(c) || planNameOf(c.id) || guaBadgeOf(c.id) || isTrialCast(c)) && (
                    <div className="csub" style={{ display: "flex", gap: 4, flexWrap: "wrap", marginTop: 2 }}>
                      {rankNameOf(c) && <span className="nox-stpill" style={{ color: "var(--v2-text)" }}>{rankNameOf(c)}</span>}
                      {planNameOf(c.id) && <ContractChip text={planNameOf(c.id)!} dataKey="data-cast-plan-chip" />}{/* ★便 D M-99: 待遇（プラン名）も共通の契約チップ */}
                      {/* ★夜間便 N4-2（裁定282-3）: 保証時給の期限が 7 日以内＝「保証 あと n 日」（warn 色・期限切れ当日以降は出さない） */}
                      {guaBadgeOf(c.id) && !isTrialCast(c) && <span className="nox-stpill warn">保証 あと{guaBadgeOf(c.id)!.daysLeft}日</span>}
                      {isTrialCast(c) && trialDaysLeftChipOf(guaranteeStateOf(planRowsOf[c.id] ?? [], today).daysLeft) && <span className="nox-stpill warn" data-trial-days="1">{trialDaysLeftChipOf(guaranteeStateOf(planRowsOf[c.id] ?? [], today).daysLeft)}</span>}{/* ★GV-C C-14f（裁定396）: 体入カードは保証の残日数を常に */}
                    </div>
                  )}
                </div>
              </div>
              <div className="cstats">
                <div className="cstat"><div className="l">今月指名</div><div className="v num">{nomTotal(c.id)}件</div></div>
                <div className="cstat"><div className="l">今月出勤</div><div className="v num">{attDaysOf[c.id] ?? 0}日</div></div>
                {(() => { const w = wageOf(c); return w ? (/* ★裁定374（GV-B W-4）: 今期の時給＝給与プレビューと同じ純関数・判定期間併記・保証中／体験入店の印 */
                  <div className="cstat wide" data-w4-wage={w.hourly}><div className="l">今期の時給</div><div className="v num">¥{w.hourly.toLocaleString()}<small style={{ fontWeight: 400, fontSize: 14, marginLeft: 3 }}>{w.basis}</small></div>
                    <div style={{ fontSize: 14, color: "var(--v2-muted)" }}>{w.periodLabel}{w.guarantee && !w.now ? <span className="nox-stpill warn" style={{ marginLeft: 4 }}>保証中</span> : null}{w.trial ? <span className="nox-stpill" style={{ marginLeft: 4 }}>体験入店</span> : null}</div>
                    {w.forecast ? <div data-wage-forecast="1" style={{ fontSize: 14, color: "var(--v2-muted)" }}>{w.forecast.label}：<b style={{ color: "var(--v2-text)" }}><NowrapArrow text={w.forecast.main} /></b>{w.forecast.next && <span style={{ display: "block" }} data-wage-forecast-next="1"><span className="nox-nw">{w.forecast.next}</span></span>}</div>
                      : w.basisLine && <div data-wage-basis="1" style={{ fontSize: 14, color: "var(--v2-muted)" }}>{w.basisLine}</div>}{/* ★便 X13-H H-8: 根拠 1 行・★裁定501-7: 見込みがあれば額を主に */}</div>
                ) : (w4StoreId && c.store_id !== w4StoreId ? <div className="cstat wide" data-w4-other-store="1"><div className="l">今期の時給</div><div style={{ fontSize: 14, color: "var(--v2-muted)" }}>時給・ノルマは店を選ぶと出ます</div></div> : null); })()}{/* ★門 16（328）: 読んだ店と違う店のキャストは黙って空にしない */}
              </div>
              {(() => { const axes = normAxesOfCast(c); return axes.length > 0 ? (/* ★裁定374: ノルマ達成状況＝採用軸ごとの 実績／目標＋進捗バー（/mine と同値） */
                <div className="nox-w4norm" data-w4-norm={normStatusOf(c)} style={{ marginTop: 8, display: "grid", gap: 4 }}>
                  <div style={{ fontSize: 14, color: "var(--sub)" }}>ノルマ <b style={{ color: NORM_STATUS_COLOR[normStatusOf(c)] }}>{NORM_STATUS_LABEL[normStatusOf(c)]}</b><span className="nox-nb num" data-norm-pace={normPace} style={{ marginLeft: 8 }}>今日の目安 {normPace}%</span></div>
                  {axes.map((a) => (
                    <div key={a.key} style={{ display: "grid", gridTemplateColumns: "auto 1fr", columnGap: 6, rowGap: 3, alignItems: "center", fontSize: 14 }}>{/* ★便 4: 1 段目＝名と額・2 段目＝棒を幅いっぱい（1280 は額の字が長く、同じ段だと棒が 10px になっていた） */}
                      <span style={{ color: "var(--sub)" }}>{w4AxisLabelOf(a)}</span>
                      <span className="num nox-nb" style={{ textAlign: "right" }}>{cardFmt(a.key, a.actual)} / {cardFmt(a.key, a.target)}</span>
                      <span data-norm-bar={a.key} style={{ gridColumn: "1 / -1", height: 5, background: "var(--line)", borderRadius: 3, overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${a.pct}%`, background: normBarOf(a) }} /></span>
                    </div>
                  ))}
                </div>
              ) : null; })()}
            </button>
          ))}
        </div>
      )}
      <LoadMoreBar {...pageCasts} unit="名" testId="casts" />{/* ★便 M5b M-60 */}

      {/* ── 詳細（カード選択で開く）＝現行の編集・招待・PW再発行・体入採否を3タブへ再配置 ──
          ★裁定253 R4（2026-09-14）: インラインの section をやめ共通 Modal へ（タブ構成・中身・RPC は不変＝器のみ・広め 640）。
            閉じる＝×・背景タップ・Esc。「写真を変更」「機密・税務情報へ」はモーダル内に残す。 */}
      {selCast && (
        <Modal onClose={() => !busy && setSel(null)} maxWidth={640} scroll>
          <div className="nox-cdrawer">
            <div style={{ textAlign: "center" }}>
              {/* ★X-13-5（便 X-13a）: ヘッダー写真の下に「写真を変更」を常時表示＝共通部品 PhotoEdit（スタッフ編集 X-13-4 と同じ）。
                  デモ org は表示するが無効（裁定328 ④＝storage policy が真の防御・useIsDemo で理由を出す） */}
              <PhotoEdit name={selCast.name} url={photoUrls.get(selCast.id)} hasPhoto={photoUrls.has(selCast.id)} busy={busy || !orgId} size={64} layout="col"
                disabled={isDemo} disabledReason="デモ環境では写真を変更できません"
                onPick={(f) => void uploadPhotoDirect(selCast, f)} onRemove={() => void deletePhoto(selCast)} />
            </div>
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--v2-text)" }}>{selCast.name}</div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)", whiteSpace: "nowrap" }}>{/* ★便 X13-G W-10: 「在籍 / 未招待」を語の途中で折らない */}
                {selCast.is_active ? (isTrialCast(selCast) ? "体入" : "在籍") : "退店"} / {selCast.user_id ? "招待済み" : "未招待"}
              </div>
              {isTrialCast(selCast) && (() => { /* ★GV-C C-14f（裁定396）: 本採用＝店の既定プランへ切替（確認なし）。既定が未設定なら候補から選ぶ */
                const dp = trialSettingsOf(stores.find((st) => st.id === selCast.store_id)?.settings_json ?? null).defaultPlanId;
                const dpOk = !!dp && ofStoreRows(activePlans, selCast.store_id).some((p) => p.id === dp);
                const cands = ofStoreRows(activePlans, selCast.store_id).filter((p) => p.name !== TRIAL_PLAN_NAME);
                return (
                  <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 6 }} data-trial-hire="1">
                    {dpOk ? (
                      <button type="button" style={btnGold} disabled={busy} onClick={() => void hireTrialCast(selCast, dp!)}>本採用（{activePlans.find((p) => p.id === dp)?.name}）</button>
                    ) : cands.length === 0 ? (
                      <span style={{ fontSize: 14, color: "var(--warning)" }} data-trial-hire-no-plan="1">{TRIAL_HIRE_NO_PLAN_NOTE}</span>
                    ) : (
                      <>
                        <select value={hirePick ?? ""} onChange={(e) => setHirePick(e.target.value || null)} disabled={busy} style={{ ...input, width: "auto" }} aria-label="本採用後のプラン">
                          <option value="">本採用後のプラン…</option>
                          {cands.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <button type="button" style={btnGold} disabled={busy || !hirePick} onClick={() => hirePick && void hireTrialCast(selCast, hirePick)}>本採用</button>
                        <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>店の既定プランが未設定です</span>
                      </>
                    )}
                    {mig0201cOn() && <button type="button" style={btnGhost} disabled={busy} data-trial-decline="1" onClick={() => void declineTrialCast(selCast)}>見送り</button>}{/* ★0201c（裁定480）: 在籍を外す・記録は残る */}
                    {(dpOk || cands.length > 0) && <span style={{ flexBasis: "100%", fontSize: 14, color: "var(--v2-muted)" }} data-trial-hire-next="1">{TRIAL_HIRE_NEXT_PERIOD_NOTE}</span>}{/* ★裁定490（12 点の 9）: 月の途中の本採用でも、その月のプランは月初のもの（裁定97） */}
                  </div>
                );
              })()}
              {mig0201cOn() && isTrialCast(selCast) && (() => { /* ★0201c（裁定480）: 体入の条件＝店の既定（店舗設定 › 店舗情報）と、この人だけの上書き（空欄＝店の既定） */
                const st = trialStoreTermsOf(stores.find((s) => s.id === selCast.store_id)?.settings_json ?? null);
                const f = trialForm && trialForm.castId === selCast.id ? trialForm : null;
                const wageLabel = selCast.trial_wage ?? null;
                return (
                  <div style={{ marginTop: 8, fontSize: 14, color: "var(--v2-muted)", lineHeight: 1.7 }} data-trial-terms="1">
                    <div>
                      体入の条件：時給 {wageLabel !== null ? `¥${wageLabel.toLocaleString()}（この人だけ）` : st.wage !== null ? `¥${st.wage.toLocaleString()}（店の既定）` : "未設定"}
                      ・日数 {selCast.trial_days ?? st.days}日{selCast.trial_days != null ? "（この人だけ）" : ""}
                      {selCast.trial_started_on ? `・開始 ${selCast.trial_started_on}` : ""}
                      {!f && <button type="button" style={{ ...btnGhost, marginLeft: 8 }} disabled={busy} data-trial-terms-edit="1"
                        onClick={() => { setTrialMsg(null); setTrialForm({ castId: selCast.id, wage: selCast.trial_wage != null ? String(selCast.trial_wage) : "", days: selCast.trial_days != null ? String(selCast.trial_days) : "", startedOn: selCast.trial_started_on ?? "" }); }}>条件を変える</button>}
                    </div>
                    {f && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 6 }}>
                        <label style={{ display: "grid", gap: 2 }}>時給（空欄＝店の既定）
                          <UnitBox pre="¥" width={140}><input type="number" inputMode="numeric" min={0} max={100000} value={f.wage} disabled={busy} onChange={(e) => setTrialForm({ ...f, wage: e.target.value })} style={input} aria-label="体入の時給" placeholder={st.wage !== null ? String(st.wage) : ""} /></UnitBox>
                        </label>
                        <label style={{ display: "grid", gap: 2 }}>日数（空欄＝店の既定）
                          <UnitBox post="日" width={110}><input type="number" inputMode="numeric" min={1} max={90} value={f.days} disabled={busy} onChange={(e) => setTrialForm({ ...f, days: e.target.value })} style={input} aria-label="体入の日数" placeholder={String(st.days)} /></UnitBox>
                        </label>
                        <label style={{ display: "grid", gap: 2 }}>開始日（任意）
                          <DatePicker value={f.startedOn} disabled={busy} onChange={(v) => setTrialForm({ ...f, startedOn: v })} width={150} ariaLabel="体入の開始日" />
                        </label>
                        <button type="button" style={btnGold} disabled={busy} data-trial-terms-save="1" onClick={() => void saveTrialTerms()}>保存</button>
                        <button type="button" style={btnGhost} disabled={busy} onClick={() => setTrialForm(null)}>やめる</button>
                      </div>
                    )}
                    {trialMsg && <Message kind={trialMsg.kind} onDismiss={() => setTrialMsg(null)}>{trialMsg.text}</Message>}
                  </div>
                );
              })()}
            </div>
            <span style={{ marginLeft: "auto" }}><button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => !busy && setSel(null)}>×</button></span>
          </div>

          <div className="nox-dtabs">
            {([["basic", "基本"], ["comp", "待遇・バック"], ["account", "アカウント"]] as const).map(([k, label]) => (
              <button key={k} className={dtab === k ? "on" : ""} onClick={() => setDtab(k)}>{label}</button>
            ))}
          </div>

          {dtab === "basic" && (
            <>
              {/* ★裁定109（mig0122）: 源氏名・入店日の編集＝set_cast_profile（owner=org 全店/manager=自店・
                  店内 active の源氏名重複と joined_on<=left_on は RPC が最終防御・変更なし再送は no-op） */}
              {!profEdit ? (
                <>
                  <div className="nox-frow"><span className="k">源氏名</span>
                    <span className="v" style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      {selCast.name}
                      <button style={btnGhost} disabled={busy} onClick={() => {
                        setProfName(selCast.name); setProfJoined(selCast.joined_on ?? ""); setProfEdit(true);
                      }}>編集</button>
                    </span>
                  </div>
                  {/* ★裁定142（v3.1 K27）: 「入店日」→「本入店日」（体験入店との対比語・値は joined_on のまま） */}
                  <div className="nox-frow" data-joined-row="1"><span className="k">本入店日</span><span className="v num" style={{ display: "flex", gap: 8, alignItems: "center" }}>{selCast.joined_on ?? "—"}
                    <button style={btnGhost} disabled={busy} onClick={() => { setProfName(selCast.name); setProfJoined(selCast.joined_on ?? today); setProfEdit(true); }}>編集</button>{/* ★便 X13-H H-11 ②: 源氏名と同じ編集（set_cast_profile・audit） */}</span></div>
                </>
              ) : (
                <div className="nox-frow"><span className="k">源氏名・本入店日</span>
                  <span className="v" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <input value={profName} placeholder="源氏名" disabled={busy}
                      onChange={(e) => setProfName(e.target.value)} style={{ ...input, width: 160 }} />
                    <DatePicker value={profJoined} disabled={busy} onChange={setProfJoined} width={150} ariaLabel="入店日" />{/* ★M-82 */}
                    <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !profName.trim() || !profJoined}
                      onClick={async () => {
                        const ok = await rpc("プロフィールを更新", "set_cast_profile",
                          { p_cast_id: selCast.id, p_name: profName.trim(), p_joined_on: profJoined });
                        if (ok) setProfEdit(false);
                      }}>保存</button>
                    <button style={btnGhost} disabled={busy} onClick={() => setProfEdit(false)}>やめる</button>
                  </span>
                </div>
              )}
              <div className="nox-frow"><span className="k">所属店</span><span className="v">{storeName(selCast.store_id)}</span></div>
              {rules0175On() && (/* ★便 P175-prep P-4（裁定397＋413・0175 v2 ★9）: 基本の働き方＝曜日 可／不可／相談＋時間帯・週の目安・適用開始日（雇用の時間帯は店が決める）。フラグ false＝DOM 差分 0 */
                <div className="nox-frow" data-availability-row="1"><span className="k">働き方</span><span className="v" style={{ flex: 1 }}>
                  <AvailabilityEditor castId={selCast.id} storeId={selCast.store_id} employment={((selCast as { employment?: string | null }).employment ?? null)} bySelf={false} />
                </span></div>
              )}
              <div className="nox-frow">
                <span className="k">状態</span>
                <span className="v" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <span>{selCast.is_active ? "在籍" : selCast.left_on ? `退店（${selCast.left_on}）` : "退店"}</span>
                  {selCast.is_active
                    ? <button style={btnGhost} disabled={busy} onClick={() => void castLeaveRejoin(selCast, "leave")}>退店</button>
                    : <button style={btnGhost} disabled={busy} onClick={() => void castLeaveRejoin(selCast, "rejoin")}>復活</button>}
                </span>
              </div>
              {!selCast.is_active && mig0190On() && (/* ★食い違い 26（束 L・12/3）・★12/4 相談役 14:02 の 3c: 折り返すと左に落ちる＝自分の行で中央（.nox-actions） */
                <div className="nox-actions" style={{ marginTop: 6 }} data-cast-ban-redo-row="1"><button style={btnGhost} disabled={busy} data-cast-ban-redo={selCast.id} onClick={() => void castBanRedo(selCast)}>ログインの止めをやり直す</button></div>
              )}
              {(() => { const w = wageOf(selCast); const axes = normAxesOfCast(selCast); return (<>{/* ★裁定374（GV-B W-4）: 詳細にも今期の時給とノルマ達成状況 */}
                {w && (
                  <div className="nox-frow" data-w4-detail="wage">
                    <span className="k">今期の時給</span>
                    <span className="v"><b className="num">¥{w.hourly.toLocaleString()}</b> <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>{w.basis}・{w.periodLabel}</span>{w.guarantee && !w.now ? <span className="nox-stpill warn" style={{ marginLeft: 6 }}>保証中</span> : null}{w.trial ? <span className="nox-stpill" style={{ marginLeft: 6 }}>体験入店</span> : null}
                      {w.forecast ? <span data-wage-forecast="1" style={{ display: "block", fontSize: 14, color: "var(--v2-muted)" }}>{w.forecast.label}：<b style={{ color: "var(--v2-text)" }}><NowrapArrow text={w.forecast.main} /></b>{w.forecast.next && <span style={{ display: "block" }} data-wage-forecast-next="1"><span className="nox-nw">{w.forecast.next}</span></span>}</span>
                        : w.basisLine && <span data-wage-basis="1" style={{ display: "block", fontSize: 14, color: "var(--v2-muted)" }}>{w.basisLine}</span>}{/* ★裁定501-7 */}{/* ★便 X13-H H-8: 根拠 1 行 */}</span>
                  </div>
                )}
                {w?.now && (/* ★便 P174 T-5（GV-56）: 「基本時給 ¥2,200／保証中 ¥3,200（10/18 まで）」＝基本は非保証行の値・保証は今日を含む保証行 */
                  <div className="nox-frow" data-wage-now="1">
                    <span className="k">基本時給／保証</span>
                    <span className="v num">基本時給 ¥{w.now.base.toLocaleString()}{w.now.guarantee ? `／保証中 ¥${w.now.guarantee.amount.toLocaleString()}${w.now.guarantee.to ? `（${mdOf(w.now.guarantee.to)} まで）` : ""}` : ""}</span>
                  </div>
                )}
                {axes.length > 0 && (
                  <div className="nox-frow" data-w4-detail="norm">
                    <span className="k">ノルマ達成状況</span>
                    <span className="v" style={{ display: "grid", gap: 4 }}>
                      <span style={{ fontSize: 14 }}><b style={{ color: NORM_STATUS_COLOR[normStatusOf(selCast)] }}>{NORM_STATUS_LABEL[normStatusOf(selCast)]}</b><span className="nox-nb num" style={{ marginLeft: 8, color: "var(--sub)" }}>今日の目安 {normPace}%</span></span>
                      {axes.map((a) => (
                        <span key={a.key} style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 6, alignItems: "center", fontSize: 14 }}>
                          <span style={{ color: "var(--sub)" }}>{w4AxisLabelOf(a)}</span>
                          <span style={{ height: 6, background: "var(--line)", borderRadius: 3, overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${a.pct}%`, background: normBarOf(a) }} /></span>
                          <span className="num">{cardFmt(a.key, a.actual)} / {cardFmt(a.key, a.target)}（{a.pct}%）</span>
                        </span>
                      ))}
                    </span>
                  </div>
                )}
              </>); })()}
              <div className="nox-frow">
                <span className="k">今月指名</span>
                <span className="v num">
                  {nomTotal(selCast.id)}件
                  <span style={{ fontSize: 14, color: "var(--v2-muted)", marginLeft: 6 }}>
                    本{rankOf[selCast.id]?.hon ?? 0}・場内{rankOf[selCast.id]?.jonai ?? 0}・同伴{rankOf[selCast.id]?.dohan ?? 0}
                  </span>
                </span>
              </div>
              <div className="nox-frow"><span className="k">今月出勤</span><span className="v num">{attDaysOf[selCast.id] ?? 0}日</span></div>
              {/* E8-5 casts#6（縮小）: 次回シフト（今日以降の最初の1行・表示専用） */}
              <div className="nox-frow">
                <span className="k">次回シフト</span>
                <span className="v">
                  {nextShift
                    ? `${nextShift.date} ${hmLabelOf(nextShift.start_hm)}〜${hmLabelOf(nextShift.end_hm)}（${nextShift.status === "confirmed" ? "確定" : "予定"}）`
                    : "予定なし"}
                </span>
              </div>
              {/* ★裁定300-2／306-12（2026-09-25）: 前借り／送り実費の入口（このキャストに固定・共通部品・既存 RPC）＝「基本」タブ（次回シフトの下・機微情報注記の上）。
                  owner／manager のみ（page.tsx が他ロールを redirect 済み）。残高管理は 0156（300-4）。 */}
              {/* ★裁定414 追補（0180）: 送り区分＝定額徴収の店で区分があるとき（フラグ true）。退勤の送りの既定額がこの区分の額になる */}
              {okuriTiersOn() && okuriOf(selCast.store_id).mode === "flat" && okuriTiersOf(selCast.store_id).length > 0 && (
                <div style={{ marginTop: 12, marginBottom: 12 }} data-cast-okuri-tier="1">
                  <h3 style={{ ...secTitle, margin: "0 0 6px" }}>送り区分（定額徴収）</h3>
                  <label style={{ fontSize: 14 }}>区分{" "}
                    <SegSelect value={selCast.okuri_tier ?? ""} disabled={busy} ariaLabel="送り区分" onChange={(v) => void setOkuriTier(selCast, v || null)}
                      options={[["", `区分なし（ベース額 ¥${okuriOf(selCast.store_id).base.toLocaleString()}）`] as const, ...okuriTiersOf(selCast.store_id).map((tr) => [tr.code, okuriTierLabelOf(tr)] as const)]} wrap />{/* ★M-82: 送り区分（≤3＋なし）＝ボタン群 */}
                  </label>
                  <p style={{ fontSize: 14, color: "var(--sub)", margin: "4px 0 0" }}>退勤時の送りはこの区分の額が既定（当日だけ変更可）。区分は店設定「控除・送り」で作ります。</p>
                </div>
              )}
              <div style={{ marginTop: 12, marginBottom: 12 }}>
                <h3 style={{ ...secTitle, margin: "0 0 6px" }}>前借り（貸付）／送り実費</h3>
                <AdvanceOkuriForm storeId={selCast.store_id} casts={[]} castId={selCast.id} castName={selCast.name}
                  dateDefault={issueDateDefaultOf(today)}
                  okuriMode={okuriOf(selCast.store_id).mode} okuriBase={okuriOf(selCast.store_id).base} />
              </div>
              {/* ★0156（裁定309-6／309 追補2・便 V-4）: 日払いの発行（このキャストに固定・owner／manager＝page が他ロールを redirect 済み）。源泉は月次と同式（日数 1）でプレビュー・雇用は 0＋注記 */}
              <div style={{ marginTop: 12, marginBottom: 12 }}>
                <h3 style={{ ...secTitle, margin: "0 0 6px" }}>日払いの発行</h3>
                <DailyPayForm castId={selCast.id} castName={selCast.name} storeId={selCast.store_id} dateDefault={issueDateDefaultOf(today)} />{/* ★便 L-3-2: storeId＝過徴収 warn の当期プレビュー */}
              </div>
              {/* ★0160（裁定326-3・便 M2-2）の「今月のノルマ」の入力口（set_cast_quota）は ★裁定511-9a（#262・2026-11-26 Agoora）で外した＝目標の置き場は店の「ノルマ設定」の「キャスト別の目標」（cast_norms）に 1 つ。
                  ここは見るだけ（給与の達成ボーナスの目標・未達の提案と同じ値）。直すときはノルマ設定へ。owner／manager のみ（page.tsx が他ロールを redirect 済み）。 */}
              {/* ★GV-3（便 N1013b B-8）: 店の制度「ノルマ」（sys_norms）が OFF の店は節を出さない（/mine のノルマカード・報酬設定のノルマタブと同じ鍵） */}
              <div style={{ marginTop: 12, marginBottom: 12, display: normsOnOf(selCast.store_id) ? undefined : "none" }}
                data-norms-off={normsOnOf(selCast.store_id) ? undefined : "1"} aria-hidden={!normsOnOf(selCast.store_id)} data-cast-norm-readonly="1">
                <h3 style={{ ...secTitle, margin: "0 0 6px" }}>今月のノルマ</h3>
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 8 }}>
                  <SegSelect value={quotaMonth} onChange={(v) => setQuotaMonth(v)} options={quotaMonthOptionsOf(month)} ariaLabel="ノルマの月" />
                  <span style={lbl}>{CAST_NORM_READONLY_NOTE}</span>
                </div>
                {(() => { const q = normResolvedOf(selCast); const keys = NORM_AXES.filter((k) => q.axes[k]); return keys.length === 0
                  ? <p style={{ ...lbl, margin: 0 }}>この店はノルマの軸を採用していません（ノルマ設定の「軸と減額」で選びます）。</p>
                  : (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }} data-norm-source={JSON.stringify(q.res.source)}>
                  {keys.map((k) => (
                    <div key={k} style={{ minWidth: 0 }} data-norm-key={k} data-source={q.res.source[k] ?? "none"}>
                      <span style={{ ...lbl, display: "block", marginBottom: 3 }}>{NORM_AXIS_LABEL[k]}{q.res.source[k] === "override" ? <span className="nox-stpill ok" style={{ marginLeft: 6 }}>個別</span> : q.res.source[k] === "plan" ? <span style={{ color: "var(--sub)", marginLeft: 6 }}>プランの既定</span> : null}</span>
                      <span className="num" style={{ fontSize: 14, fontWeight: 700 }}>{q.res.value[k] == null ? <span style={{ color: "var(--sub)", fontWeight: 400 }}>目標なし</span> : k === "sales" ? `¥${(q.res.value[k] ?? 0).toLocaleString()}` : `${q.res.value[k]} ${NORM_AXIS_UNIT[k]}`}</span>
                    </div>
                  ))}
                </div>
                ); })()}
                <div className="nox-actions" style={{ marginTop: 8 }}>
                  <Link href={CAST_NORM_SETTINGS_HREF} style={{ ...btnGhost, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-cast-norm-link="1">ノルマ設定（キャスト別の目標）を開く</Link>
                </div>
              </div>
              {/* ★機微情報の分離を明示（モックの .lockrow 逐語）＝この画面には出さない */}
              <div className="nox-lockrow">
                本名・生年月日・マイナンバー等の機微情報は「権限・情報管理 › 機密情報」（owner/manager 限定・閲覧ログ記録）でのみ扱います。この画面には表示しません。
              </div>
              {/* ★裁定109: 機密・税務情報パネル（/master/system 搭載）への導線（閲覧は owner 限定＝パネル側で出し分け） */}
              <div className="nox-actions" style={{ marginTop: 8 }}>{/* ★便 M3 M-24: 末尾の遷移＝中央の副ボタン（文字リンクをやめる） */}
                <Link href="/master/system#secrets" style={{ ...btnGhost, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-cast-link-secrets="1">権限・情報管理 › 機密情報</Link>
              </div>
            </>
          )}

          {dtab === "comp" && (
            <>
              {/* ★裁定337（0167・便 X-13d-2b）: シフト希望の方式＝3 択（店の既定に従う／シフト希望／休み希望のみ）・既定＝店の既定に従う（null）。/mine と自動配置の候補は「キャスト個別→店の既定」で解決 */}
              <div className="nox-frow">
                <span className="k">シフト希望の方式</span>
                <span className="v">
                  <SegSelect value={selCast.shift_request_mode ?? ""} disabled={busy} ariaLabel="シフト希望の方式"
                    onChange={(v) => void setShiftMode(selCast, v === "" ? null : (v as "shift" | "off_only"))}
                    options={[["", `店の既定に従う（${SHIFT_REQUEST_MODE_LABEL[mineSettingsOf(stores.find((st) => st.id === selCast.store_id)?.settings_json).shift_request_mode]}）`], ["shift", SHIFT_REQUEST_MODE_LABEL.shift], ["off_only", SHIFT_REQUEST_MODE_LABEL.off_only]] as const} wrap />{/* ★M-82: 3 択＝ボタン群 */}
                  <span style={{ fontSize: 14, color: "var(--v2-muted)", marginLeft: 8 }}>キャストのスマホ（シフト希望／休み希望）に効きます</span>
                </span>
              </div>
              {/* D2-4（mig0083/0085）: 指名ランクの割当（set_cast_rank_of・null=ランクなし）。
                  ランク別指名料（pricing_rules）の解決軸＝行追加時のキャストの現在ランクで決まる。 */}
              <div className="nox-frow">
                {/* ★裁定109: ラベルを「指名料ランク」へ（料金軸であることを明示・DB 呼び形 set_cast_rank_of 不変） */}
                <span className="k">指名料ランク</span>
                <span className="v">
                  <select
                    value={selCast.rank_id ?? ""}
                    disabled={busy}
                    aria-label="指名料ランク"
                    onChange={(e) => void assignRank(selCast, e.target.value === "" ? null : e.target.value)}
                    style={{ ...t.input, width: "auto", padding: "6px 9px", fontSize: 14 }}
                  >
                    <option value="">標準（店の既定指名料）</option>
                    {ranks.filter((r) => (r.is_active && r.store_id === selCast.store_id) || r.id === selCast.rank_id).map((r) => (
                      <option key={r.id} value={r.id}>{r.name}{r.is_active ? "" : "（無効）"}</option>
                    ))}
                  </select>
                  <span style={{ fontSize: 14, color: "var(--v2-muted)", marginLeft: 8 }}>
                    ランク別の指名料は<Link href="/master/pricing" className="nox-link">料金設定</Link>で管理
                  </span>
                </span>
              </div>
              {/* E8-5 casts#5: 割当済みプランの実値表示（mig0086 データ・overrides 適用後の実効値・表示専用）。
                  編集経路は現行どおりマスタ側＝この画面からは変更できない（機能不変）。 */}
              {(() => {
                const a = castPlanOf[selCast.id];
                const p = a ? plansById[a.planId] : null;
                if (!p) {
                  return (
                    <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "0 0 10px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      待遇プランは未割当です（既定条件で計算されます）。
                      {!planForm && <button style={btnGhost} disabled={busy} onClick={() => { setPlanMsg(null); setPlanForm({ planId: ofStoreRows(activePlans, selCast.store_id)[0]?.id ?? null, from: nextPeriodStartOf(today) }); if (mig0205On()) planRangeRead(selCast.store_id); /* ★門 11 */ }}>割り当てる</button>}{/* ★306-13 */}
                    </p>
                  );
                }
                const ov = a!.ov;
                const num = (k: string, fallback: number) => (typeof ov[k] === "number" ? (ov[k] as number) : fallback);
                const str = (k: string, fallback: string) => (typeof ov[k] === "string" ? (ov[k] as string) : fallback);
                const honMode = str("honBackMode", p.hon_back_mode);
                const jonaiMode = str("jonaiBackMode", p.jonai_back_mode);
                const honLabel = honMode === "rate"
                  ? `${num("honBackRate", p.hon_back_rate ?? 0)}%（率）`
                  : `¥${num("honBack", p.hon_back).toLocaleString()}/本`;
                const jonaiLabel = jonaiMode === "rate"
                  ? `${num("jonaiBackRate", p.jonai_back_rate ?? 0)}%（率）`
                  : `¥${num("jonaiBack", p.jonai_back).toLocaleString()}/本`;
                const nowW = wageOf(selCast)?.now ?? null; // ★便 P174 T-5（GV-56）: 保証行の base を「基本時給（個別上書き）」と見せない
                const ovCount = nowW ? (nowW.overridden ? 1 : 0) : Object.keys(ov).filter((k) => k !== "guarantee").length;
                return (
                  <>
                    <div className="nox-frow"><span className="k">待遇プラン</span><span className="v" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{p.name}{ovCount > 0 && <span style={{ fontSize: 14, color: "var(--gold2)" }}>個別上書きあり</span>}
                      {!planForm && <button style={btnGhost} disabled={busy} onClick={() => { setPlanMsg(null); setPlanForm({ planId: a!.planId, from: planMonthFromOf(planMonthDefaultOf(today, (planRowsOf[selCast.id] ?? []).find((r) => r.valid_to === null)?.valid_from ?? null, planMonthRangeForCastOf(planMonthRangeOf(today, mig0205On() ? planMin : null, mig0205On() ? planStoreFrom : null), (planRowsOf[selCast.id] ?? []).find((r) => r.valid_to === null)?.valid_from ?? null))) }); /* ★門 12: キャストごとの下の端 */ /* ★0274 の画面（8／9）: 2 つの入口の既定を翌月の 1 日にそろえる（予約してある人はその次の月） */ /* ★M-153: 開いた行（保証の後の戻し行）の開始以前だと bad valid_from＝その翌日以降を既定に */
                        if (mig0205On()) planRangeRead(selCast.store_id); /* ★0205 v2: 下限＝最後に確定した期の翌日・★門 11: 確定 0 件の店は店を作った月 */ }}>変更</button>}{/* ★306-13 */}
                    </span></div>
                    {/* ★裁定143（v3.1 K35）: 「保証時給」→「通常時給（プラン基本）」＝comp_plans.base（＋overrides.base）を指す語へ。
                        モックの「入店時給保証」（K33・第2期）と語を衝突させない。値・経路は不変。 */}
                    <div className="nox-frow"><span className="k">基本時給</span><span className="v num">¥{(nowW ? nowW.base : num("base", p.base)).toLocaleString()}</span></div>
                    <div className="nox-frow"><span className="k">本指名バック</span><span className="v num">{honLabel}</span></div>
                    <div className="nox-frow"><span className="k">場内バック</span><span className="v num">{jonaiLabel}</span></div>
                    <div className="nox-frow"><span className="k">同伴バック</span><span className="v num">¥{num("dohanBack", p.dohan_back).toLocaleString()}/本</span></div>
                  </>
                );
              })()}
              {/* ★裁定306-13: 待遇プランの切替フォーム（候補＝店の有効プラン・適用開始日の既定＝次の給与期の初日・上書きは維持） */}
              {planForm && (
                <div className="nox-inset" style={{ padding: "10px 14px", margin: "6px 0 10px" }}>
                  <div style={{ fontSize: 14, color: "var(--sub)", marginBottom: 6 }}>待遇プラン</div>
                  <Picker dense items={ofStoreRows(activePlans, selCast.store_id).map((p) => ({ id: p.id, label: p.name }))} value={planForm.planId} onPick={(id) => setPlanForm({ ...planForm, planId: id })} disabled={busy} placeholder="プランを検索" empty="（有効なプランがありません）" />
                  {(() => { const w = trialPlanWarnOf(selCast.kind, activePlans.find((p) => p.id === planForm.planId)?.name); return w ? <Message kind="warn" style={{ margin: "8px 0 0" }}>{w}</Message> : null; })()}{/* ★GV-C C-14f（裁定396）: 在籍キャストへの体験入店は警告 */}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 12 }}>
                    <label style={lbl}>適用する月（既定＝翌月）<br /><MonthStep value={planForm.from.slice(0, 7)} {...planMonthRangeForCastOf(planMonthRangeOf(today, mig0205On() ? planMin : null, mig0205On() ? planStoreFrom : null), (planRowsOf[selCast.id] ?? []).find((r) => r.valid_to === null)?.valid_from ?? null)} /* ★門 12: キャストごとの下の端（今の割当の始まりの月より前は選べない・同じ月は上書き） */ lockedMin={mig0316On() ? planLockedMinMonthOf(planMin) : null} disabled={busy} onChange={(ym) => setPlanForm({ ...planForm, from: planMonthFromOf(ym) })} ariaLabel="適用する月" /></label>{/* ★0274 の画面（裁定573-2＝裁定510 の月の形・8／9）: 日付でなく月で選ぶ（月の途中から始めない＝日付の按分にしない） */}{/* ★M-82 */}
                  </div>
                  <div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 10 }} data-plan-switch-actions="1">{/* ★版 4（相談役 12/5 04:40 の 2）: 「切り替える／やめる」は左寄せ → 自分の行で中央（ボタンは中央の決め） */}
                    <button style={btnGold} disabled={busy} onClick={() => void savePlan(selCast)}>切り替える</button>
                    <button style={btnGhost} disabled={busy} onClick={() => { setPlanForm(null); setPlanMsg(null); }}>やめる</button>
                  </div>
                  <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "8px 0 0" }}>{NOTE_PLAN_SWITCH} {mig0205On() ? PLAN_MONTH_RANGE_NOTE_JA /* ★門 12（相談役 12/13 13:10）: 前の 1 文（確定済みの給与期の注）を決めの字に替えた */ : "過去の日付と確定済みの給与期には適用できません。"}</p>
                </div>
              )}
              {planMsg && <Message kind={planMsg.kind} onDismiss={() => setPlanMsg(null)}>{planMsg.text}</Message>}
              {/* ★0154 D2／D6（裁定291 追補1 B・294-5／294-9）: 報酬型（雇用＝実働時間払い／シフト時間保証／固定給・委託＝時間報酬／1 稼働固定）と契約区分。
                  報酬型＝set_cast_plan の overrides（pay_rule／per_shift_amount／fixed_amount・'bad pay_rule for employment' は和文）。区分＝set_cast_employment（owner・期初のみ）。 */}
              {(() => {
                const a = castPlanOf[selCast.id];
                const emp = (selCast.employment ?? null) as Employment | null;
                const cur = ruleOfOverrides(a?.ov ?? null);
                const opts = payRuleOptionsOf(emp);
                const curLabel = payRuleLabelOf(cur.rule, emp);
                return (
                  <div className="nox-inset" style={{ padding: "10px 14px", margin: "6px 0 10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)" }}>報酬型・契約区分</span>
                      {!ruleForm && <button style={btnGhost} disabled={busy || !a} title={a ? "" : "先に待遇プランを割り当ててください"}
                        onClick={() => { setRuleMsg(null); setRuleForm({ rule: cur.rule, amount: cur.amount === null ? "" : String(cur.amount) }); }}>報酬型を変更</button>}
                      {isOwner && !empForm && <button style={btnGhost} disabled={busy}
                        onClick={() => { setEmpMsg(null); setEmpForm({ employment: emp ?? "委託", from: nextPeriodStartOf(today) }); }}>契約区分を変更</button>}
                    </div>
                    <div className="nox-frow" data-cast-withholding-kind="1"><span className="k">源泉区分</span><span className="v">{WITHHOLDING_KIND_SHORT[withholdingKindOf(castWhKind[selCast.id] ?? null, defaultWithholdingKindOf({ subject: "cast", taxMode: castTaxMode[selCast.id] ?? emp ?? "委託" }))]}{(castWhKind[selCast.id] ?? null) === null ? "（既定）" : ""}
                      {mig0183On() && (taxRowOf?.castId === selCast.id && !taxRowOf.has
                        ? <span data-cast-withholding-norow="1" style={{ display: "block", fontSize: 14, color: "var(--v2-muted)" }}>先に 権限・情報管理 › 機密情報 で税務情報を保存してください（保存すると区分を選べます）</span>/* ★184: 税務の行が無い人＝ボタンの代わりに案内（押してから「対象が見つかりません」で断るのをやめる） */
                        : <span style={{ display: "inline-block", marginLeft: 8 }}><SegSelect value={castWhKind[selCast.id] ?? ""} onChange={(v) => void saveCastKind(selCast.id, v)} disabled={busy} options={[["", "既定"] as const, ...withholdingKindChoices().map((k) => [k, WITHHOLDING_KIND_LABEL[k]] as const)]} ariaLabel="源泉区分（キャスト）" wrap /></span>)}</span></div>{/* ★M-82: 源泉区分＝ボタン群 ／ ★便 M3 M-21: 働き方＝契約区分＋源泉区分（人ごと・set_withholding_kind） */}
                    {mig0188On() && <p style={{ ...t.sub, margin: "0 0 4px" }} data-cast-withholding-note="1">{WITHHOLDING_KIND_SELECT_NOTE}</p>}
                    <div className="nox-frow"><span className="k">契約区分</span><span className="v">{emp ?? "未設定（委託として計算）"}{selCast.employment_valid_from ? <span style={{ fontSize: 14, color: "var(--v2-muted)", marginLeft: 6 }}>（{selCast.employment_valid_from} から）</span> : null}</span></div>
                    <div className="nox-frow" data-cast-tax-mode={castTaxMode[selCast.id] ?? "none"}><span className="k">税務の区分</span><span className="v">{castTaxMode[selCast.id] ?? "未登録"}
                      <span style={{ display: "block", fontSize: 14, color: (castTaxMode[selCast.id] ?? null) === null || castTaxMode[selCast.id] !== (emp ?? "委託") ? "var(--bad)" : "var(--v2-muted)" }}>{castTaxDiffNoteOf(castTaxMode[selCast.id] ?? null, emp)}</span></span></div>{/* ★裁定511-17（#185）: 契約区分と税務の区分は別々のまま・両方を出す */}
                    <div className="nox-frow"><span className="k">報酬型</span><span className="v">{curLabel}{cur.amount !== null ? <span className="num" style={{ marginLeft: 6 }}>¥{cur.amount.toLocaleString()}{cur.rule === "per_shift" ? "／稼働" : "／期"}</span> : null}</span></div>
                    {ruleForm && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
                        <label style={lbl}>報酬型<br />
                          <SegSelect value={ruleForm.rule} disabled={busy} onChange={(v) => setRuleForm({ ...ruleForm, rule: v as PayRule })} options={opts.map((o) => [o.value, o.label] as const)} ariaLabel="報酬型" wrap /></label>{/* ★M-82: 報酬型＝ボタン群 */}
                        {amountKeyOf(ruleForm.rule) && (
                          <label style={lbl}>{ruleForm.rule === "per_shift" ? "1 稼働の額" : "期の定額"}<br />
                            <MoneyInput value={ruleForm.amount} disabled={busy} onChange={(v) => setRuleForm({ ...ruleForm, amount: v })} style={input} width={140} ariaLabel="報酬型の額" /></label>
                        )}
                        <button style={btnGold} disabled={busy} onClick={() => void saveRule(selCast)}>保存する</button>
                        {ruleEffectLabelOf(selCast.id) && <span style={{ fontSize: 14, color: "var(--sub)" }} data-rule-effect="1">{ruleEffectLabelOf(selCast.id)}効きます</span>}{/* ★0205 v2（相談役 11/24 4:10 の ■3）: 効く月の名前 */}
                        <button style={btnGhost} disabled={busy} onClick={() => { setRuleForm(null); setRuleMsg(null); }}>やめる</button>
                      </div>
                    )}
                    {ruleMsg && <Message kind={ruleMsg.kind} onDismiss={() => setRuleMsg(null)}>{ruleMsg.text}</Message>}
                    {empForm && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
                        <SegSelect value={empForm.employment} onChange={(v) => setEmpForm({ ...empForm, employment: v as Employment })} options={[["委託", "委託"], ["雇用", "雇用"]]} ariaLabel="契約区分" />
                        <label style={lbl}>適用開始（給与期の初日）<br /><DatePicker value={empForm.from} disabled={busy} onChange={(v) => setEmpForm({ ...empForm, from: v })} width={150} ariaLabel="適用開始" /></label>{/* ★M-82 */}
                        <button style={btnGold} disabled={busy} onClick={() => void saveEmployment(selCast)}>変更する</button>
                        <button style={btnGhost} disabled={busy} onClick={() => { setEmpForm(null); setEmpMsg(null); }}>やめる</button>
                        <p style={{ flexBasis: "100%", fontSize: 14, color: "var(--champ)", margin: "2px 0 0" }} data-emp-tax-note="1">税の設定（源泉の区分）も見直してください。</p>{/* ★相談役 11/24 2:20 の判断 7: 契約区分を変える画面に 1 行だけ */}
                      </div>
                    )}
                    {empMsg && <Message kind={empMsg.kind} onDismiss={() => setEmpMsg(null)}>{empMsg.text}</Message>}
                    <LegalNotice k="d" style={{ margin: "6px 0 0" }} />
                    <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0", lineHeight: 1.7 }}>
                      <HelpQ word="説明">{NOTE_EMPLOYMENT}</HelpQ>{/* ★W の二重（相談役 12/18 18:00 の 4）: NOTE_EMPLOYMENT を「ⓘ 説明」の中へ（字はそのまま） */} 区分の変更は給与期の初日からのみ・確定済みの期には遡りません。
                      {laborNoteNeeded(emp, cur.rule, false) && <><br />{NOTE_LABOR}</>}
                    </p>
                  </div>
                );
              })()}
              {/* ★夜間便 N4-1（裁定282-2／287-3・0151 ★3 set_cast_guarantee）: 保証時給＝期限つきの個別時給（cast_plan の保証行）。
                  owner／manager のみ（page.tsx が他ロールを redirect 済み）。RPC 未適用（0151 手貼り前）は節ごと非表示。
                  延長＝終了日だけ変更（開始日＝現在の終了日の翌日・金額は同じ）。成否は節内の Message（281-3）。 */}
              {guaRpc !== "missing" && (() => {
                const st = guaranteeStateOf(planRowsOf[selCast.id] ?? [], today);
                const cur = st.current;
                const span = (g: { from: string; to: string | null }) => `${mdOf(g.from)}〜${g.to ? mdOf(g.to) : "期限なし"}`;
                return (
                  <div className="nox-inset" style={{ padding: "10px 14px", margin: "6px 0 10px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)" }}>保証時給</span>
                      {cur
                        ? <button style={btnGhost} disabled={busy || guaRpc !== "ok" || !cur.to}
                            onClick={() => { setGuaMsg(null); setGuaForm({ mode: "extend", amount: String(cur.base), start: addDays(cur.to ?? today, 1), end: addDays(cur.to ?? today, 30) }); }}>延長</button>
                        : <button style={btnGhost} disabled={busy || guaRpc !== "ok" || !!st.upcoming}
                            onClick={() => { setGuaMsg(null); setGuaForm({ mode: "new", amount: "", start: today, end: addDays(today, 29) }); }}>保証を設定</button>}
                    </div>
                    <div className="nox-frow"><span className="k">現在</span>
                      <span className="v num">{cur ? `¥${cur.base.toLocaleString()}　${span(cur)}${st.daysLeft !== null ? `（あと ${st.daysLeft} 日）` : ""}` : "なし"}</span></div>
                    {(() => { const note = guaranteeEndNoteOf(st, castPlanOf[selCast.id] ? plansById[castPlanOf[selCast.id].planId]?.base ?? null : null); return note ? <div className="nox-frow"><span className="k">注記</span><span className="v" style={{ color: "var(--warning)", fontWeight: 700 }}>{note}</span></div> : null; })()}{/* ★便 L-3-1: 7 日以内に終了 */}
                    {st.upcoming && <div className="nox-frow"><span className="k">予定</span><span className="v num">¥{st.upcoming.base.toLocaleString()}　{span(st.upcoming)}</span></div>}
                    {st.history.length > 0 && (
                      <div className="nox-frow"><span className="k">履歴</span>
                        <span className="v" style={{ fontSize: 14, color: "var(--v2-muted)" }}>
                          {st.history.slice(0, 5).map((g) => `${g.from.slice(0, 4)}年 ${span(g)} ¥${g.base.toLocaleString()}`).join("、")}{st.history.length > 5 ? ` ほか${st.history.length - 5}件` : ""}
                        </span></div>
                    )}
                    {guaForm && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 8 }}>
                        {guaForm.mode === "new"
                          ? <>
                              <label style={lbl}>金額<br /><MoneyInput value={guaForm.amount} disabled={busy}
                                onChange={(v) => setGuaForm({ ...guaForm, amount: v })} style={input} width={130} ariaLabel="保証時給の金額" /></label>
                              <label style={lbl}>開始日<br /><DatePicker min={today} value={guaForm.start} disabled={busy} onChange={(v) => setGuaForm({ ...guaForm, start: v, end: guaForm.end < v ? addDays(v, 29) : guaForm.end })} width={150} ariaLabel="開始日" /></label>{/* ★M-82 */}
                            </>
                          : <span style={{ fontSize: 14, color: "var(--sub)", paddingBottom: 8 }}>¥{Number(guaForm.amount).toLocaleString()}・{mdOf(guaForm.start)} から続けて</span>}
                        <label style={lbl}>終了日<br /><DatePicker min={guaForm.start} value={guaForm.end} disabled={busy} onChange={(v) => setGuaForm({ ...guaForm, end: v })} width={150} ariaLabel="終了日" /></label>{/* ★M-82 */}
                        <button style={btnGold} disabled={busy} onClick={() => void saveGuarantee(selCast)}>{guaForm.mode === "extend" ? "延長する" : "設定する"}</button>
                        <button style={btnGhost} disabled={busy} onClick={() => { setGuaForm(null); setGuaMsg(null); }}>やめる</button>
                      </div>
                    )}
                    {guaMsg && <Message kind={guaMsg.kind} onDismiss={() => setGuaMsg(null)}>{guaMsg.text}</Message>}
                    <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0", lineHeight: 1.7 }}>
                      期間中は基本時給の代わりにこの金額で計算し、終了の翌日から元の待遇に戻ります。
                    </p>
                  </div>
                );
              })()}
              {mig0195On() && (/* ★0195（裁定447 ④）: 控除＝店のルールの一覧・使う／使わない・額の上書き（空＝店の額）。行が無い＝店の額で全員に適用。確定済みの月には遡らない */
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: "1px solid var(--line2)" }} data-cast-ded-rules={String(dedRules.length)}>
                  <div style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)", marginBottom: 4 }}>控除（店のルールの適用）</div>
                  {dedRules.length === 0 ? <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: 0 }}>この店に有効な控除ルールはありません（設定 › 控除）</p> : dedRules.map((d) => {
                    const rc = dedRuleCasts.find((x) => x.rule_id === d.id && x.cast_id === selCast.id) ?? null;
                    const on = rc ? rc.enabled : true; const ov = rc?.amount_override ?? null; const canEditDed = isOwner || selCast.store_id === myStoreId;
                    return (
                      <div key={d.id} className="nox-frow" data-cast-ded-rule={d.id} data-cast-ded-on={on ? "1" : "0"}>
                        <span className="k" style={{ opacity: on ? 1 : 0.6 }}>{d.name}<span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>{dedUnitLabelOf(d.per, d.day_rule)}・店の額 {dedAmountLabelOf(d.per, d.amount)}</span></span>
                        <span className="v" style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                          <span className="num" style={{ fontWeight: 700 }}>{on ? dedAmountLabelOf(d.per, ov ?? d.amount) : "使わない"}{on && ov != null && <span className="nox-stpill" style={{ marginLeft: 6 }}>上書き</span>}</span>
                          {canEditDed && (
                            <>
                              <div className="nox-seg" role="group" aria-label={`${d.name} を使う／使わない`}>
                                <button type="button" className={on ? "on" : ""} disabled={busy} onClick={() => void setDedRuleCast(d.id, selCast.id, true, ov)}>使う</button>
                                <button type="button" className={!on ? "on" : ""} disabled={busy} onClick={() => void setDedRuleCast(d.id, selCast.id, false, null)}>使わない</button>
                              </div>
                              {on && (
                                <>
                                  <MoneyInput value={dedOv[d.id] ?? ""} onChange={(v) => setDedOv((m) => ({ ...m, [d.id]: v }))} placeholder={`上書き（空＝店の額 ${dedAmountLabelOf(d.per, d.amount)}）`} width={170} ariaLabel={`${d.name} の上書き`} disabled={busy} />
                                  <button type="button" style={btnGhost} disabled={busy || !/^\d+$/.test(dedOv[d.id] ?? "")} onClick={() => void setDedRuleCast(d.id, selCast.id, true, Number(dedOv[d.id]))}>額を上書き</button>
                                  {ov != null && <button type="button" style={btnGhost} disabled={busy} onClick={() => void setDedRuleCast(d.id, selCast.id, true, null)}>店の額に戻す</button>}
                                </>
                              )}
                            </>
                          )}
                        </span>
                      </div>
                    );
                  })}
                  <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0", lineHeight: 1.7 }}>日ごとのルールは「使う」にした人だけが出勤ごとの対象です。確定済みの月には遡りません。</p>
                </div>
              )}
              {/* ★待遇プランの編集経路は現行この画面に存在しない（マスタ側）。
                  新規 RPC も新規フォームも作らず、管理場所への案内だけを置く＝機能不変。 */}
              <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "0 0 10px", lineHeight: 1.8 }}>
                待遇プランの中身（基本時給・スライド・指名バック単価）は<strong style={{ color: "var(--v2-text)" }}>「設定」の画面</strong>で管理します。キャストへの割当（切替）は上の「変更」から（306-13）。
              </p>
              <div className="nox-actions">{/* ★便 M3 M-24 */}
                <Link href="/master/cast-comp/plan" style={{ ...btnGhost, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-cast-link-plan="1">待遇プラン・報酬シミュレーター</Link>
              </div>
            </>
          )}

          {dtab === "account" && (
            <div className="nox-acct" data-cast-account-rows="1">{/* ★2026-11-18 夜（相談役 ⑥ C-6）: 見出しの列の幅を固定・中身は左寄せ・ログインと LINE を別の行に（「招待済み」が縦に折れる・説明が右寄せ・QR とボタンがばらばら） */}
              <div className="nox-frow">
                <span className="k">ログイン（マイページ）</span>
                <span className="v" style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ color: selCast.user_id ? "var(--ok)" : "var(--v2-muted)", whiteSpace: "nowrap" }}>
                    {selCast.user_id ? "招待済み" : "未招待"}
                  </span>
                  {isDemo ? <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>デモでは招待できません</span>
                    : selCast.user_id
                    ? <button style={btnGhost} disabled={busy} onClick={() => openInvite(selCast, "reset")}>PW再発行</button>
                    : <button style={btnGold} disabled={busy} onClick={() => openInvite(selCast, "invite")}>招待</button>}{/* ★N7-2 ③ */}
                </span>
              </div>
              <div className="nox-frow">
                {/* ★便 ON-3（0176 ★1 401）: LINE 連携＝紐付けのリンク（line_bind_token_create 'cast'・7 日・1 回だけ）。ログイン未招待（user_id なし）でも紐付けは可＝LINE ログインは招待後 */}
                <span className="k">LINE 連携</span>
                <span className="v" style={{ display: "grid", gap: 4 }} data-cast-line-bind={lineLinked.has(selCast.id) ? "linked" : "none"}>
                  <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ color: lineLinked.has(selCast.id) ? "var(--ok)" : "var(--v2-muted)" }}>{lineLinked.has(selCast.id) ? "連携済み（LINE に通知が届きます）" : "未連携"}</span>
                    {lineBlocked.has(selCast.id) && <span className="nox-stpill" style={{ color: "var(--bad)" }} data-cast-line-blocked="1">LINE ブロック中（通知は止まっています・本人が連携のリンクを開き直すと復帰）</span>}{/* ★0195 M-77 ② */}
                    {mig0195On() && lineLinked.has(selCast.id) && !isDemo && <button style={btnGhost} disabled={busy} data-cast-line-unlink="1" onClick={() => void unlinkLine(selCast)}>紐付けを解除</button>}{/* ★0195 M-77 ③ */}
                    {isDemo ? <span style={{ fontSize: 14, color: "var(--v2-muted)" }}>デモでは連携できません</span>
                      : <button style={btnGhost} disabled={busy} onClick={() => void issueBind(selCast)}>{lineLinked.has(selCast.id) ? "付け替えのリンク" : "連携のリンクを発行"}</button>}
                  </span>
                  {bindUrl && (/* ★2026-11-16 夜（N6）: リンクの横に QR（左に QR・右にリンクとコピー）・閉じたら消える */
                    <LineBindLink url={bindUrl} copied={bindCopied} buttonStyle={btnGhost} dataAttr="data-cast-line-bind-url"
                      onCopy={() => { void navigator.clipboard?.writeText(bindUrl).then(() => setBindCopied(true)).catch(() => undefined); }} />
                  )}
                </span>
              </div>
              <div className="nox-frow">
                <span className="k">店の端末の PIN</span>{/* ★便 M5 M-45: 名称＝操作担当 PIN（スタッフ）と並ぶ「キオスク PIN」（キャスト＝打刻・レジの本人確認） */}
                <span className="v">
                  {/* F4a: 打刻 PIN（ログイン結線と独立＝招待していない子も打刻できる） */}
                  <button style={btnGhost} disabled={busy} data-cast-kiosk-pin="set"
                    onClick={() => { setPinTarget(selCast); setPinVal(""); setPinConfirm(""); setPinErr(null); setPinDone(false); }}>
                    店の端末の PIN を設定
                  </button>
                  <span style={{ display: "block", fontSize: 14, color: "var(--v2-muted)", marginTop: 4 }}>設定済み／失敗回数は 設定 › 店の端末 › 操作担当PIN で見られます</span>
                </span>
              </div>
              <div className="nox-frow">
                <span className="k">レジの許可</span>{/* ★便 M5 M-44: 本人の許可の置き場＝マスタ › キャスト待遇 › レジ会計（店 ON＋本人・set_cast_register）＝ここは案内だけ（二重の編集口を作らない） */}
                <span className="v" data-cast-register-pointer="1">
                  <Link href="/master/cast-comp/register" style={{ color: "var(--champ)", fontSize: 14 }}>設定 › キャストの会計許可 で許可</Link>
                  <span style={{ display: "block", fontSize: 14, color: "var(--v2-muted)", marginTop: 4 }}>店の「キャストのレジ使用」ON ＋ 本人の許可 ＋ 出勤中 で使えます（本人のマイページのナビに「レジ」が出るのは、操作端末が「自分のスマホからも」のときだけ）</span>
                </span>
              </div>
              {/* ★v3.1 K36（C1）: 説明文をモックの2カード語彙「本人レコード／NOXログインアカウント」へ寄せる（構造は現行の行形式のまま） */}
              <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "10px 0 0", lineHeight: 1.7 }}>
                <strong style={{ color: "var(--v2-text)" }}>本人レコード</strong>（源氏名・所属・待遇・写真など店舗で管理する人物情報）と
                <strong style={{ color: "var(--v2-text)" }}>NOXログインアカウント</strong>（本人がマイページで出勤・報酬を確認するためのログイン）は別管理です。
                ログインは必要な人だけ発行します。招待するとマイページが使えます。PIN は店の端末（タブレット）での打刻に使い、画面にも記録にも残りません。
              </p>
            </div>
          )}
        </Modal>
      )}

      {/* 体入の詳細＝評価・書類・メモ・採否（現行 UI をそのまま移設＝送る RPC も引数も不変）。★裁定253 R4: 同じく Modal（560）へ */}
      {selTrial && (
        <Modal onClose={() => !busy && setSel(null)} maxWidth={560} scroll>
          <div className="nox-cdrawer">
            <CastAvatar name={selTrial.name} size={64} />
            <div>
              <div style={{ fontSize: 18, fontWeight: 700, color: "var(--v2-text)" }}>{selTrial.name}</div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)" }}>
                体入 {selTrial.trial_date ?? "—"}・{selTrial.tier ?? "—"}・{ageOf(selTrial.birthday)}
              </div>
            </div>
            <span style={{ marginLeft: "auto" }}><button type="button" className="nox-formmodal-x" aria-label="閉じる" onClick={() => !busy && setSel(null)}>×</button></span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={lbl}>評価</span>
            {[1, 2, 3, 4, 5].map((r) => (
              <button key={r} disabled={busy} onClick={() => void setRating(selTrial, r)}
                style={{ ...btnGhost, padding: "2px 8px", color: (selTrial.rating ?? 0) >= r ? "var(--gold)" : "var(--v2-muted)" }}>
                ★
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 10 }}>
            {DOC_KEYS.map((d) => (
              <label key={d.key} style={{ ...lbl, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                <input type="checkbox" checked={docs(selTrial)[d.key] === true} disabled={busy}
                  onChange={() => void toggleDoc(selTrial, d.key)} style={{ accentColor: "var(--gold)", cursor: "pointer" }} />
                {d.label}
              </label>
            ))}
          </div>

          <MemoField tr={selTrial} busy={busy} onSave={(m) => rpc("メモを更新", "trial_update", { p_trial_id: selTrial.id, p_memo: m })} />

          <div className="nox-formmodal-foot">
            {/* ★裁定244: Danger 左端・実行 右端（見送り→本採用の順へ入替）・行は中央。★裁定253 R4: モーダル脚（.nox-formmodal-foot） */}
            {/* ★裁定146（裁定120 適用）: 取り消し困難な操作＝Danger 系トークン（--bad 系は警告面用・値は同系） */}
            <button style={{ ...btnGhost, color: "var(--danger)", border: "1px solid var(--danger-bd)" }} disabled={busy} onClick={async () => {
              if (!confirm(`${selTrial.name} を見送りますか？`)) return;
              if (await rpc("見送り", "trial_reject", { p_trial_id: selTrial.id })) setSel(null);
            }}>見送り</button>
            <button style={btnGold} disabled={busy || !allDocs(selTrial)} onClick={async () => {
              if (!confirm(`${selTrial.name} を本採用しますか？（キャストに登録され、実績ゼロから開始します）`)) return;
              if (await rpc("本採用", "trial_hire", { p_trial_id: selTrial.id })) { setSel(null); await reloadLoginCasts(); }
            }}>本採用</button>
            {!allDocs(selTrial) && <span style={{ ...t.sub }}>本採用には全書類のチェックが必要です。</span>}
          </div>
        </Modal>
      )}

      {/* 招待/PW再発行モーダル（staff-board の追加モーダル雛形・PW は一度だけ表示） */}
      {invTarget && (
        <Modal onClose={() => !busy && !invResult && setInvTarget(null)} dismissible={!invResult?.initial_password} portal>{/* ★12/02 夜便 C-9（13 と同じ形）: パスワードを出している間は外・Esc で閉じない／body へ出す */}
            {!invResult ? (
              <>
                <h2 style={secTitle}>{invMode === "invite" ? `${invTarget.name} を招待` : `${invTarget.name} のパスワード再発行`}</h2>
                {invMode === "invite" ? (
                  <div style={{ display: "grid", gap: 10 }}>
                    <label style={{ display: "grid", gap: 4 }}>
                      <span style={t.fieldLabel}>メールアドレス（任意）</span>
                      <input value={invEmail} onChange={(e) => setInvEmail(e.target.value)} style={t.input}
                        placeholder="未入力なら自動でログインIDを発行" type="email" />
                    </label>
                    <p style={{ ...t.sub, margin: 0 }}>発行した初期パスワードは次の画面で一度だけ表示されます。</p>
                  </div>
                ) : (
                  <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
                    新しいパスワードを発行します（現在のパスワードは使えなくなります）。新パスワードは次の画面で一度だけ表示されます。
                  </p>
                )}
                {invErr && <Message kind="error" style={{ margin: "8px 0 0" }}>{invErr}</Message>}
                <div className="nox-actions" style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button style={btnGhost} disabled={busy} onClick={() => setInvTarget(null)}>キャンセル</button>
                  <button style={btnGold} disabled={busy} onClick={() => void submitInvite()}>
                    {busy ? "処理中…" : invMode === "invite" ? "招待する" : "再発行する"}
                  </button>
                </div>
              </>
            ) : invResult.initial_password ? (
              <>
                <h2 style={secTitle}>{invMode === "invite" ? "招待しました" : "パスワードを再発行しました"}</h2>
                <div style={{ display: "grid", gap: 6, marginBottom: 10 }}>
                  <div style={t.bdRow}><span style={t.bdKey}>ログインID</span><span style={{ ...t.bdVal, wordBreak: "break-all" }}>{invResult.login_email}</span></div>
                  <div style={t.bdRow}><span style={t.bdKey}>{invMode === "invite" ? "初期パスワード" : "新パスワード"}</span><span style={{ ...t.bdVal, color: "var(--champ)", letterSpacing: 1 }}>{invResult.initial_password}</span></div>
                </div>
                <p style={{ ...t.alert, marginBottom: 10 }}>このパスワードは再表示できません。キャストに安全に渡してください。</p>
                <div className="nox-actions" style={{ display: "flex", gap: 8 }}>
                  <button style={btnGhost} onClick={() => void copyInvite()}>{invCopied ? "コピーしました ✓" : "ID とパスワードをコピー"}</button>
                  <button style={btnGold} onClick={closeInvite} data-cast-invite-close="1">閉じる</button>
                </div>
              </>
            ) : (
              <>
                <h2 style={secTitle}>既存アカウントに結線しました</h2>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
                  {invResult.login_email} は登録済みのため、既存のログイン情報のまま結線しました（パスワードの再発行はありません）。
                </p>
                <div className="nox-actions" style={{ display: "flex" }}>
                  <button style={btnGold} onClick={() => setInvTarget(null)}>閉じる</button>
                </div>
              </>
            )}
        </Modal>
      )}

      {/* F4a 打刻PIN 設定モーダル（set_cast_pin＝owner/manager 自店・4桁・上書きでロック解除） */}
      {pinTarget && (
        <Modal onClose={() => !busy && setPinTarget(null)}>
            {!pinDone ? (
              <>
                <h2 style={secTitle}>{pinTarget.name} の店の端末の PIN</h2>{/* ★便 M5 M-45 */}
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
                  店の端末（タブレット）で打刻するときの数字（{PIN_DIGITS_LABEL}）です。{/* ★M-179 */}
                  設定し直すと失敗カウント・ロックもリセットされます。
                </p>
                <label style={{ display: "grid", gap: 4 }}>
                  <span style={t.fieldLabel}>PIN（数字 {PIN_DIGITS_LABEL}）</span>
                  <input value={pinVal} onChange={(e) => setPinVal(e.target.value.replace(/[^0-9]/g, "").slice(0, PIN_MAX)) /* ★M-179: 4 文字で切らない */}
                    inputMode="numeric" autoComplete="off" placeholder="0000"
                    style={{ ...t.input, width: 120, letterSpacing: 6, fontSize: 18, textAlign: "center" }} />
                </label>
                {/* ★相談役 11/26 夜便 N の N5 b（#11）: 確認の欄＝操作担当 PIN の窓（kiosk-pin-panel）と同じ形 */}
                <label style={{ display: "grid", gap: 4, marginTop: 8 }}>
                  <span style={t.fieldLabel}>確認のためもう一度</span>
                  <input value={pinConfirm} onChange={(e) => setPinConfirm(e.target.value.replace(/[^0-9]/g, "").slice(0, PIN_MAX))}
                    inputMode="numeric" autoComplete="off" placeholder="0000" aria-label="確認のためもう一度"
                    style={{ ...t.input, width: 120, letterSpacing: 6, fontSize: 18, textAlign: "center" }} />
                </label>
                {pinVal.length >= 4 && pinConfirm.length >= 4 && pinVal !== pinConfirm && (
                  <p style={{ fontSize: 14, color: "var(--bad)", margin: "6px 0 0" }}>確認用の PIN が一致しません</p>
                )}
                {pinErr && <Message kind="error" style={{ margin: "8px 0 0" }}>{pinErr}</Message>}
                <div className="nox-actions" style={{ display: "flex", gap: 8, marginTop: 10 }}>
                  <button style={btnGhost} disabled={busy} onClick={() => setPinTarget(null)}>キャンセル</button>
                  <button style={btnGold} disabled={busy || !(mig0191On() ? pinVal.length >= 4 && pinVal.length <= 6 : pinVal.length === 4) || pinVal !== pinConfirm} onClick={() => void submitPin()}>
                    {busy ? "処理中…" : "設定する"}
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2 style={secTitle}>PIN を設定しました</h2>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }}>
                  {pinTarget.name} さんに PIN を口頭で伝えてください（画面・記録には残りません）。
                </p>
                <div className="nox-actions" style={{ display: "flex" }}>
                  <button style={btnGold} onClick={() => setPinTarget(null)}>閉じる</button>
                </div>
              </>
            )}
        </Modal>
      )}

      {/* 段P: 写真アップロードモーダル（現在の写真→ファイル選択→プレビュー→保存。削除経路は持たない＝差し替えは上書き） */}
    </div>
  );
}

function MemoField({ tr, busy, onSave }: { tr: Trial; busy: boolean; onSave: (m: string) => Promise<boolean> }) {
  const [memo, setMemo] = useState(tr.memo ?? "");
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
      <span style={lbl}>メモ</span>
      <input value={memo} onChange={(e) => setMemo(e.target.value)} disabled={busy}
        placeholder="評価・引き継ぎ等" style={{ ...input, width: 260 }} maxLength={500} />
      <button style={btnGhost} disabled={busy} onClick={() => void onSave(memo)}>保存</button>
    </div>
  );
}

// 体入登録（withTrialFields=true）と直接キャスト登録の共用フォーム。
function RegisterForm({
  stores, isOwner, myStoreId, busy, withTrialFields, fixedKind, onSubmit,
}: {
  stores: Store[]; isOwner: boolean; myStoreId: string; busy: boolean;
  withTrialFields?: boolean;
  /** ★GV-C C-14f: 区分を固定（体入の追加＝「体入」）＝区分の選択を出さない */
  fixedKind?: string;
  onSubmit: (args: Record<string, unknown>) => Promise<boolean>;
}) {
  const [storeId, setStoreId] = useState(myStoreId || stores[0]?.id || "");
  const [name, setName] = useState("");
  const [realName, setRealName] = useState("");
  const [birthday, setBirthday] = useState("");
  const [tier, setTier] = useState<string>(fixedKind ?? "レギュラー"); // ★GV-C C-14f: 直接登録の既定は「レギュラー」（体入は体入タブから＝在籍区分で絞るため）
  const [trialDate, setTrialDate] = useState("");
  const todayJst = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const [joinedOn, setJoinedOn] = useState(todayJst); // ★便 X13-H H-11: 入店日（直接登録だけ・必須・既定＝今日）＝登録後に set_cast_profile で本入店日へ
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    if (!name.trim()) { setErr("源氏名を入力してください"); return; }
    if (!birthday) { setErr("生年月日を入力してください"); return; }
    if (!fixedKind && !withTrialFields && !joinedOn) { setErr("入店日を入力してください"); return; }
    setErr(null);
    const base: Record<string, unknown> = {
      p_store_id: isOwner ? storeId : myStoreId,
      p_name: name.trim(),
      p_birthday: birthday,
      p_real_name: realName.trim() || null,
    };
    const args = withTrialFields
      ? { ...base, p_tier: tier, p_trial_date: trialDate || null }
      : { ...base, p_kind: fixedKind ?? tier, ...(!fixedKind ? { _joined_on: joinedOn } : {}) };
    const ok = await onSubmit(args);
    if (ok) { setName(""); setRealName(""); setBirthday(""); setTrialDate(""); setTier(fixedKind ?? "レギュラー"); setJoinedOn(todayJst); }
  }

  // ★DP1 P3（裁定 DP1-⑨）: モック castDialog の `.formgrid`（2カラム・`.field` / `.field.full`）へ。
  //   ★フィールドの集合・検証・送る RPC と引数は**1文字も変えていない**（上の submit() は不触）。
  //     変えたのは並べ方だけ＝横1列の flex → 2カラムの格子（既存部品 .nox-field2 / .nox-field）。
  return (
    <div>
      <div className="nox-field2">
        {isOwner && stores.length > 1 && (
          <div className="nox-field full">
            <span className="lab">配属店</span>
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} style={{ ...input, width: "100%" }}>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div className="nox-field">
          <span className="lab">源氏名<span className="req">*</span></span>
          <input value={name} onChange={(e) => setName(e.target.value)} style={{ ...input, width: "100%" }} maxLength={80} />
          <span className="hint">一覧・レジ・シフトに出る表示名です。</span>
        </div>
        <div className="nox-field">
          <span className="lab">本名</span>
          <input value={realName} onChange={(e) => setRealName(e.target.value)} style={{ ...input, width: "100%" }} maxLength={80} />
          <span className="hint">画面には出しません（機密情報の扱い）。</span>
        </div>
        <div className="nox-field">
          <span className="lab">生年月日<span className="req">*</span></span>
          <DatePicker value={birthday} onChange={setBirthday} width="100%" ariaLabel="生年月日" yearSelect />{/* ★M-82 */}
        </div>
        {!fixedKind && !withTrialFields && (/* ★便 X13-H H-11 ①: 入店日（必須・既定＝今日）＝本入店日 */
          <div className="nox-field" data-joined-on="1">
            <span className="lab">入店日<span className="req">*</span></span>
            <DatePicker value={joinedOn} onChange={setJoinedOn} width="100%" ariaLabel="入店日" />{/* ★M-82 */}
          </div>
        )}
        {!fixedKind && <div className="nox-field">
          <span className="lab">区分</span>
          <SegSelect value={tier} onChange={setTier} options={TIERS.map((x) => [x, x] as const)} ariaLabel="区分" wrap />{/* ★M-82: ボタン群・★裁定511-14: 3 択（体入は外した） */}
        </div>}
        {withTrialFields && (
          <div className="nox-field">
            <span className="lab">体入日</span>
            <DatePicker value={trialDate} onChange={setTrialDate} width="100%" ariaLabel="体入日" />{/* ★M-82 */}
          </div>
        )}
      </div>
      {err && <Message kind="error" style={{ margin: "0 0 10px" }}>{err}</Message>}
      {/* モック `.actions`＝右寄せのフッタ（主ボタン1つ） */}
      <div className="nox-actions" style={{ display: "flex", gap: 9, marginTop: 17 }}>
        <button style={btnGold} disabled={busy} onClick={() => void submit()}>{withTrialFields ? "追加" : "登録する"}</button>
      </div>
    </div>
  );
}

/** ★見やすさ 2 の T（相談役 12/18 13:33）: 見込みの字「売上 ¥… → 時給 ¥…（N 段）」を、言葉と金額の途中で折らない（かたまりごとに nowrap・折るのは「→」の前だけ）。字は 1 字も変えない */
function NowrapArrow({ text }: { text: string }) {
  const parts = text.split(" → ");
  return <>{parts.map((p, i) => <span key={i}>{i > 0 && " "}<span className="nox-nw">{i > 0 ? "→ " : ""}{p}</span></span>)}</>;
}

/** ★見やすさ 2 の T（相談役 12/18 13:33）: 絞り込みの札（プラン・ノルマ・時給の段・ランク）の選んでいる物＝青の塗り＋白の太字（前は金の枠・選んでいない物は今の青い枠のまま） */
const CHIP_ON = { border: "1px solid var(--primary-fill)", color: "#fff", background: "var(--primary-fill)", fontWeight: 800 } as const; // ★M-139: 白い字の青い地は --primary-fill

/** ★見やすさ 2 の T（相談役 12/18 14:25）: 「今日:」の行は、状態の語（出勤予定 など）の後の時刻と括弧（20:00〜25:00（確認待ち））を 1 かたまりにする＝入らない幅では状態の語の後で折る。字は変えない */
function TodayNw({ text }: { text: string }) {
  const i = text.indexOf(" ");
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)} <span className="nox-nw">{text.slice(i + 1)}</span></>;
}
