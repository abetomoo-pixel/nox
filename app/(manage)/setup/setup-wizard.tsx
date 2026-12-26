"use client";

// 初期設定ウィザード v5（★便 OB-2・2026-10-29・裁定438 候補「初期設定 v5＝正本」＝docs/handoff/mock/setup_v5.html の 9 STEP を同じ文言・同じ順・同じ既定値で）。
//   STEP 1 お店（業態 5・店舗情報・営業時間・定休日）／2 席・卓／3 料金（ルール・延長パターン・VIP・指名／同伴・サービス料・税）／4 メニュー／5 キャスト待遇（時給・バック・スライド 3 種・pt・ノルマ・ボーナス・売上の数え方・締め支払・源泉・前払・送り・マイページ）／
//   6 スタッフ／7 シフト・勤怠／8 会計・レジ（使う機能・店の端末・締め・手数料・現金割引・領収書）／9 確認（要確認＝v5 の checks と同じ条件）→「この内容で始める」＝lib/nox/setup/v5.ts buildV5Plan（既存 RPC・route の呼び出し列）を順に実行。
//   完了画面＝キャスト 1 人ずつ／CSV（10 列＝生年月日まで）・PIN 一覧印刷・ホームへ。入力は自動保存（localStorage＝店ごと・途中で離れても再開＝org 単位の表は 0191 setup_drafts の後）。
//   器が無い項目（V5_SAVE_MAP has=false）は画面に出して保存は「後で（マスタから）」の注記。主ボタンは中央（.nox-actions・教訓122）・iPad 横 1,024 と 390 の両方。既存の org（初期設定済み）には page が出さない。
//   UI 規約 238〜244・新トークン 0。書込は既存 RPC（v5.ts の計画）＋route 3 本（/api/staff/create・/api/kiosk/provision・/api/cast/invite）。
import HelpEntry from "@/components/nox/help/help-entry"; // ★ヘルプの入口（2 本目・12/10 夜便・下書き）: 上の帯の「？」（完了画面も同じ帯）
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 1（判定 21）: ⓘ を箇所の［？］へ（問の番号が無い箇所は今の ⓘ のまま）
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2（相談役 12/15）: 初期設定は段の題の行の右（段を進めても同じ所）
import { HelpSetupStepLink } from "@/components/nox/help/help-newtab"; // ★同: STEP 2〜8 の見出しの下の短い記事への入口
import { applyMenuTemplate, menuTemplatesFor, tplStartBlockedOf, type TplConfirm } from "@/lib/nox/setup/menu-template"; // ★便 M6
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import { PUNCH_METHOD_FIRST_TEXT, punchMethodFirstOf } from "@/lib/nox/punch/self-only"; // ★0367
import { PUNCH_CHOICE4_NOTE, PUNCH_CHOICE_NOTE, punchSetupOptionsOf } from "@/lib/nox/shift/punch-mode"; // ★便 E（0197 用）
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import UnitInput from "@/components/ui/unit-input"; // ★便 M5b M-50
import DowChips from "@/components/ui/dow-chips"; // ★M-144: 曜日の選択の共通部品（定休日は赤＋「定休」・料金ルールでは選べない）
import { stripHolidaysFromV5Rules, stripNoticeOf } from "@/lib/nox/pricing/closed-dows"; // ★M-144 ③
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { errJa } from "@/lib/nox/errors"; // ★2026-11-24
import * as t from "@/lib/nox/ui/theme";
import SegSelect from "@/components/ui/seg-select";
import { PUNCH_ROUND_MODE_NOTE, PUNCH_ROUND_MODE_OPTIONS, PUNCH_ROUND_UNIT_OPTIONS, punchRoundLineOf, type PunchRoundMode } from "@/lib/nox/punch/round-form"; // ★0213: 店舗設定と同じ選び方
import { Message } from "@/components/ui/toast";
import { SETUP_ISSUED_AFTER, SETUP_ISSUED_ALERT, SETUP_ISSUED_TITLE, SETUP_LEAVE_CONFIRM, SETUP_SWITCH_NOTE, SETUP_SWITCH_NOTE_DONE, setupLeaveGuardOn } from "@/lib/nox/setup/leave-guard"; // ★SETUPPW（12/9 起草）
import CastProvisionalsPanel from "@/components/nox/cast-provisionals-panel"; // ★枝 night1121-ops-v2
import { assistedMarksOf } from "@/lib/nox/ops/assist";
import {
  CSV_HEADER, PIN_RE, TRIAL_NOT_HERE, V5_STEPS, V5_TYPES, WD, applyType, buildV5Plan, castPlanOf, clone, genPin, kindVal, menuCount, normRule, parseCsv, rebuildBack, seatNames, slideTiersFor, v5CheckSelectorOf, v5Checks, v5DefaultState, v5TypeName, v5ZeroPriceItems,
  PUNCH_ROUND_CONSENT_LABEL, PUNCH_ROUND_CONSENT_REQUIRED, PUNCH_ROUND_CONSENT_TEXT, punchRoundConsentMissingOf, // ★2026-11-24 丸めの同意
  TRIAL_ANS_OPTIONS, TRIAL_LATER_NOTE, TRIAL_NO_NOTE, TRIAL_PLAN_NOTE, TRIAL_REDO_NOTE, TRIAL_WAGE_EMPTY_NOTE, trialAnsOf, trialConfirmOf, trialWagePatchOf, // ★c12: 体験入店はありますか？
  type V5Cast, type V5Check, type V5Ctx, type V5Rule, type V5State, type V5Step, type V5Type, ROUND_MODE_LABEL, TIME_MODE_LABEL, cardFeePctOf, payDayOf, cashRateOf, cashFloatOf, autoConfirmHoursOf, svcVipOf, okuriBaseOf, okuriFlatBaseMissingOf, RATE_SLIDE_TIERS_LATER, PAY_RATE_TIERS_HREF, RATE_SLIDE_BASE_UNTIL_TIERS, OKURI_FLAT_BASE_LABEL, OKURI_FLAT_BASE_NOTE, OKURI_FLAT_BASE_REQUIRED, CAST_REGISTER_SETUP_NOTE, setupPayBasisForKindOf, setupPayBasisMismatchTextOf, setupPayBasisOptsOf } from "@/lib/nox/setup/v5"; // ★#102
import { castStepFailTextOf } from "@/lib/nox/setup/cast-errors"; // ★起票143（■1-c）
import { PAY_RATE_NOT_APPLIED_NOTE } from "@/lib/nox/comp/pay-rate-tiers"; // ★263: 報酬率の段は今は金額に効かない（段の画面と同じ文）
import { mig0190On, mig0191On, mig0197On, mig0202bOn } from "@/lib/nox/rules-0175/flag"; // ★0190／0191 のフラグ true 便: 器が入った項目は「後で（マスタから）」を出さない
import type { ProductRow } from "@/lib/nox/setup/template-plan";
import { mig0203On, mig0291On } from "@/lib/nox/rules-0175/flag"; // ★0203（■2-b）
import { STORE_COPY_LABEL, STORE_COPY_NEVER, STORE_COPY_PARTS, storeCopyErrJa, type StoreCopyPart } from "@/lib/nox/ops/store-add";
import { applyCopyToPlan, copiedPlanIdsOf, copyPartsOf, stripOrgLevelKeys, type CopiedReceipt } from "@/lib/nox/setup/copy-plan";
import StoreSwitcher from "@/components/nox/store-switcher"; // ★2026-11-26（食い違い 283）
import { TRIAL_BACK_OPTIONS } from "@/lib/nox/cast/trial-terms"; // ★c12: 体入中のバック（店舗設定「体験入店の条件」と同じ 2 択と注）
import LegalNotice, { LegalPayCutNotice } from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）

const DRAFT_KEY = (storeId: string) => `nox.setup.v5.draft.${storeId}`;
const card: React.CSSProperties = t.card;
const secTitle: React.CSSProperties = t.cardTitle;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 13, minHeight: 40 };
const lead: React.CSSProperties = { ...t.sub, fontSize: 12, margin: "4px 0 10px" };
const note: React.CSSProperties = { fontSize: 11.5, color: "var(--sub)", margin: "6px 0 0", lineHeight: 1.6 };
const h3: React.CSSProperties = { fontSize: 12, fontWeight: 800, margin: "14px 0 6px" };
const grid = (min: number): React.CSSProperties => ({ display: "grid", gridTemplateColumns: `repeat(auto-fit, minmax(${min}px, 1fr))`, gap: 10 });
const yen = (n: number) => Number(n || 0).toLocaleString("ja-JP");
type RunState = { running: boolean; done: number; total: number; failedAt: number | null; error: string | null; completed: boolean; log: string[] };
type Issued = { kind: "staff" | "device" | "cast"; name: string; login: string; password: string };

/** ★SETUPPW の足し（相談役 12/10・完了画面の注意と閉じた後の 1 行）: 字を「。」「、」の後と、渡した文節の切れ目（cuts）の後で分け、1 つずつ inline-block で並べ、1 つの span で包む（包む要素が flex でも 1 つの塊のまま）＝段は区切りでだけ折れる（390・375・360 で見本）。字は 1 本の定数のまま・1 字も変えない（決まり：docs/tmp/draft_1208/night_1209/分け方の決まり_1210.md） */
function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] }) {
  const parts: string[] = []; let cur = "";
  for (const ch of text) { cur += ch; if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; } }
  if (cur) parts.push(cur);
  return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;
}
function Field({ label, children, span }: { label: React.ReactNode; children: React.ReactNode; span?: boolean }) {
  return <label style={{ display: "block", gridColumn: span ? "1 / -1" : undefined }}><span style={t.fieldLabel}>{label}</span><br />{children}</label>;
}
/** ★便 M5b M-57: ボトルの表だけキープ欄を出す（productTypeOf と同じ判定＝カテゴリ名に「ボトル」・品名に「（ボトル）」・キープ ON の品がある表＝ウイスキー／焼酎のボトル） */
const isBottleCat = (c: { cat: string; items: { n: string; keep: boolean }[] }): boolean => /ボトル/.test(c.cat) || c.items.some((i) => i.keep || /（ボトル）/.test(i.n));
function Money({ value, unit, onChange, pre, width = 120, step = 1, integer = false, decimals, min, max }: { value: number; unit?: string; onChange: (n: number) => void; pre?: boolean; width?: number; step?: number; /** ★2026-11-13（相談役 B）: 小数を受けない（「.」を打っても欄は変わらない） */ integer?: boolean; /** ★2026-11-13 夜（相談役■2 d）: 小数の桁の上限（それより細かい桁は欄が受けない） */ decimals?: number; /** 範囲（外の値は欄の上で端に寄せる＝見せた値をそのまま保存） */ min?: number; max?: number }) {
  // ★便 M5b M-50: 正本 .unit の形（¥ は左の箱・単位は右の箱・一体の枠）。¥ と 円 を同じ欄に両方付けない＝pre のときは「円」を外し「／時」などだけ右に
  const right = pre && unit ? (unit.replace(/^円/, "") || undefined) : unit;
  return <UnitInput value={value} type="number" step={step} onChange={(v) => { const sv = String(v); if (integer && /[.,eE]/.test(sv)) return; if (decimals !== undefined && new RegExp(`\\.\\d{${decimals + 1},}`).test(sv)) return; let n = Number(sv); if (min !== undefined && n < min) n = min; if (max !== undefined && n > max) n = max; onChange(n); }} pre={pre ? "¥" : undefined} unit={right} width={width + (pre ? 34 : 0) + (right ? 44 : 0)} ariaLabel={unit ?? "数値"} />;
}
function Text({ value, onChange, placeholder, width = 200, ariaLabel }: { value: string; onChange: (v: string) => void; placeholder?: string; width?: number | string; ariaLabel?: string }) {
  return <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} style={{ ...input, width }} aria-label={ariaLabel ?? placeholder} />;
}
/** ON／OFF＋状態の 1 行（モック onoff） */
function OnOff({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <div>
      <SegSelect value={on ? "on" : "off"} onChange={(v) => onChange(v === "on")} options={[["on", "ON"], ["off", "OFF"]] as const} ariaLabel={label} />
      <div style={{ fontSize: 11, color: "var(--sub)", marginTop: 2 }}>{on ? "ON・この店で使う" : "OFF・この店では使わない"}</div>
    </div>
  );
}
/** モック .opt＝左に見出しと説明・右に操作 */
function Opt({ title, sub, children, dimmed }: { title: string; sub?: React.ReactNode; children: React.ReactNode; dimmed?: boolean }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid var(--line)", opacity: dimmed ? 0.5 : 1 }}>
      <div style={{ flex: "1 1 240px" }}><b style={{ fontSize: 13 }}>{title}</b>{sub && <div style={{ fontSize: 11.5, color: "var(--sub)", marginTop: 2 }}>{sub}</div>}</div>
      <div>{children}</div>
    </div>
  );
}
const later = (why: string) => <span className="nox-stpill" style={{ marginLeft: 6, fontSize: 10.5 }} data-setup-later="1">後で（設定の画面から）・{why}</span>;

export default function SetupWizard({ store, counts, isOwner, initialStep, initialType, lockedType = null, copy = null, multiStore = false, storePayDay = null, switchStores = null, storeRestrictMode = null }: {
  /** ★2026-11-26（食い違い 283）: 2 店以上のオーナー＝初期設定の画面からほかの店へ戻る切り替え（旗 0203 の後ろ・出すかは page が storeSwitchShownOf で決める） */
  switchStores?: { id: string; name: string; setupDone: boolean }[] | null;
  store: { id: string; name: string; setupDone: boolean; current: V5Ctx["current"] };
  counts: { seats: number; products: number; plans: number; rules: number };
  isOwner: boolean;
  /** 深いリンク（?step=1〜9・?type=cabaret＝業態が未選択ならその初期値を入れる）＝suite・actions-center 用 */
  initialStep?: number; initialType?: V5Type | null;
  /** ★2026-11-21 夜（3）: 業態が入っている初回の店＝STEP 1 はこの値で固定（選び直しのボタンを出さない）・確定で biz_type を書かない */
  lockedType?: V5Type | null;
  /** ★0203（■2-b）: 1 店目から写すもの（確定の最初に store_copy_settings・写した群の段は飛ばす） */
  copy?: { from: string; fromName: string; parts: string[] } | null;
  /** ★相談役 11/26 の夜便 N の N0（裁定507＝支払日は店ごと）: この店の今の支払日（stores.pay_day）。2 店以上の会社は初期設定の支払日をこの値から始める（ひな形の既定 10 で写した値を上書きしない） */
  storePayDay?: number | null;
  /** ★0367: この店の打刻の判定方法（保存済み）＝「店の端末のみ」の店では「本人のスマホだけ」を選ばせない */
  storeRestrictMode?: string | null;
  /** ★0203（■2-c）: 会社の店が 2 つ以上 */
  multiStore?: boolean;
}) {
  const supabase = createClient();
  const today = new Date(); const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [S, setS] = useState<V5State>(() => { const d = v5DefaultState(todayYmd); d.shop.name = store.name; if (multiStore && typeof storePayDay === "number" && storePayDay >= 1 && storePayDay <= 31) d.payroll.payday = storePayDay; return d; }); // ★N0（裁定507）: 2 店目はその店の支払日から
  const [hydrated, setHydrated] = useState(false);
  const [restoredAt, setRestoredAt] = useState<string | null>(null);
  const [saved, setSaved] = useState("入力は自動で保存されます");
  const [run, setRun] = useState<RunState>({ running: false, done: 0, total: 0, failedAt: null, error: null, completed: false, log: [] });
  const [issued, setIssued] = useState<Issued[]>([]);
  const [planIds, setPlanIds] = useState<{ basic: string | null; trial: string | null }>({ basic: null, trial: null });
  const [castMsg, setCastMsg] = useState<string | null>(null);
  const [dowMsg, setDowMsg] = useState<string | null>(null); // ★M-144 ③: 定休日を足したとき料金ルールから外した名前の 1 行
  const [castBusy, setCastBusy] = useState(false);
  const [methodFirst, setMethodFirst] = useState(false); // ★0367
  // ★0367（相談役 12/26 05:50 の 3）: 下書きに「本人のスマホだけ」が残り、店の判定方法が「店の端末のみ」の時も先に知らせる（保存は関数が断る）。別の窓で判定方法を選んで戻ったら読み直して消す（読むだけ）
  const [restrictMode, setRestrictMode] = useState(storeRestrictMode);
  const methodFirstOf = (how: string): boolean => how === "self_only" && punchMethodFirstOf({ punchMode: "punch", pm: { self: true, kiosk: false }, restrictMode });
  const methodFirstLeft = methodFirstOf(S.punch.how);
  const methodFirstShown = methodFirst || methodFirstLeft;
  useEffect(() => {
    if (!methodFirstShown) return;
    const again = () => { void supabase.from("stores").select("punch_restrict_mode").eq("id", store.id).maybeSingle().then(({ data }) => { if (!data) return; const m = (data as { punch_restrict_mode: string | null }).punch_restrict_mode; setRestrictMode(m); if (m !== "tablet") setMethodFirst(false); }); };
    window.addEventListener("focus", again);
    return () => window.removeEventListener("focus", again);
  }, [methodFirstShown, store.id, supabase]);
  // ★起票143（相談役 11/23 16:40 の ■1-d）: 途中で止まった人＝作れた段（キャストの行など）の結果と済んだ段。押し直したら続きから（同じ名前の行を二重に作らない・この画面を開いている間）
  const pendingCastRef = useRef<Map<string, { created: Record<string, unknown>; done: Set<string> }>>(new Map());
  const [newCat, setNewCat] = useState("");
  // ★便 M6 メニューテンプレート（業態×価格帯）＝選んだテンプレート・割りもの無料・全体の価格 ±%
  const [tplPick, setTplPick] = useState("");
  const [tplMixFree, setTplMixFree] = useState(false);
  const [tplAdj, setTplAdj] = useState("0");
  const tplS = S as V5State & { tplKey?: string; tplConfirm?: TplConfirm };
  const tplBlocked = tplStartBlockedOf(tplS);
  const ids = useRef<{ device: string; staff: string[] }>({ device: "", staff: [] });
  const savedT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const copyKeep = useRef<unknown>(copy ? { from: copy.from, parts: copy.parts } : null); // ★SETUPPW 版 2 付記 (1): 運営の写す印（page が読んだ物）＝server の下書きを読む前の保存でも消さない // ★0191 ★6: server 下書きの間引き
  const [draftFrom, setDraftFrom] = useState<"local" | "server">("local"); // ★0191 ★6: 復元元（表示）
  // ★枝 night1121-ops-v2（0202b 版 4・旗 MIG_0202B_APPLIED の後ろ）: 運営の代行の下書きを自動保存で上書きしない（案 (i)＝DB は変えない）。
  //   knownAt＝開いたとき・自分が保存したときの setup_drafts.updated_at。保存の前に読み直し、運営が書いた印（updated_by が null）で新しければ自動保存を止めて知らせる（読み直す）。読んでから書くまでの隙間は残る（案 (ii) は DB の作り直し＝判断待ち）。
  const knownAt = useRef<string | null>(null);
  const [staleBy, setStaleBy] = useState<string | null>(null);
  const [assisted, setAssisted] = useState<unknown>(null);
  const [copyParts, setCopyParts] = useState<StoreCopyPart[]>(() => copyPartsOf(copy?.parts)); // ★0203（■2-b）
  const copiedPlansRef = useRef<{ basic: string | null; trial: string | null } | null>(null); // ★12:00 の ■2-b
  const copiedReceiptRef = useRef<CopiedReceipt | null>(null); // ★0203 版 2（■2-a）: 写した登録番号と領収書の下の文（領収書の段に渡す）
  // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 体験入店のプランを選ぶ欄（0203 版 2 ■3）は外した＝完了画面から体入の人を作らない
  // // ★0203 版 2（■3）: 写したときは体験入店のプランをオーナーが選ぶ

  // ── 自動保存（localStorage・店ごと）: 復元は hydration 後・変更ごとに保存・完了で消す ──
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY(store.id));
      if (raw) { const d = JSON.parse(raw) as { S: V5State; savedAt: string; ids?: { device: string; staff: string[] }; issued?: Issued[] }; if (d.S && d.S.type) { setS(d.S); setRestoredAt(d.savedAt); if (d.ids) ids.current = d.ids; if (d.issued) setIssued(d.issued); } }
    } catch { /* 壊れた下書きは無視 */ }
    if (!ids.current.device) ids.current.device = crypto.randomUUID();
    setHydrated(true);
    // ★0191 ★6（MIG_0191_APPLIED）: org 単位の下書き（setup_drafts＝owner だけ読める）＝別端末で再開。localStorage より新しければ server の下書きを使う（古ければ無視・読めなければ無視）
    if (mig0191On()) {
      let localAt = "";
      try { const raw = window.localStorage.getItem(DRAFT_KEY(store.id)); if (raw) localAt = String((JSON.parse(raw) as { savedAt?: string }).savedAt ?? ""); } catch { /* noop */ }
      void supabase.from("setup_drafts").select((mig0202bOn() ? "data, updated_at, assisted" : "data, updated_at") as "data, updated_at").eq("store_id", store.id).maybeSingle().then(({ data }) => {
        if (data) { knownAt.current = (data as { updated_at?: string }).updated_at ?? null; if (mig0202bOn()) setAssisted((data as { assisted?: unknown }).assisted ?? null); }
        const d = (data?.data ?? null) as { S?: V5State; savedAt?: string; ids?: { device: string; staff: string[] }; issued?: Issued[]; copy?: unknown } | null;
        if (d?.copy) copyKeep.current = d.copy; // ★SETUPPW 版 2 付記 (1): 写す印は読んだまま保つ（中身は見ない）
        if (!d?.S?.type || !d.savedAt || (localAt && d.savedAt <= localAt)) return;
        setS(typeof initialStep === "number" && initialStep >= 0 && initialStep <= 9 ? { ...d.S, step: initialStep } : d.S); setRestoredAt(d.savedAt); if (d.ids) ids.current = d.ids; if (d.issued) setIssued(d.issued); // ★便 M5 M-37b: ?step= の明示は server の下書きの step より優先（撮影・直リンク）
        setDraftFrom("server");
      });
    }
  }, [store.id]);
  useEffect(() => {
    if (!hydrated || initialType == null) return;
    setS((s) => (lockedType ? (s.type === lockedType ? s : applyType(s, lockedType)) : s.type ? s : applyType(s, initialType)));
  }, [hydrated, initialType, lockedType]);
  useEffect(() => { if (hydrated && typeof initialStep === "number" && initialStep >= 0 && initialStep <= 9) setS((s) => ({ ...s, step: initialStep })); }, [hydrated, initialStep]);
  const touched = useRef(false); // ★413 の残り（門 7・相談役 12/11 18:05 の決め 6）: この画面で入力した印＝戻した下書きに dirty が残っていても、開いただけでは書き直さない
  const typePicked = useRef(false); // ★SETUPPW 版 2（案 D）: 業態を自分で選んだ印（applyType は dirty を false にする＝選んだだけでは dirty が立たない）
  useEffect(() => {
    if (!hydrated || !S.type || run.completed) return;
    if (!S.dirty && !typePicked.current) return;
    if (!touched.current && !typePicked.current) return; // ★413 の残り（門 7）: 戻した下書き（端末か DB）の dirty は前の入力の印＝開いただけ・?step= で STEP を替えただけでは保存しない // ★SETUPPW 版 2（案 D）: 自動保存は入力があってから＝開いただけでは下書き（端末にも DB にも）を書かない
    const savedAt = new Date().toISOString();
    try { window.localStorage.setItem(DRAFT_KEY(store.id), JSON.stringify({ S, savedAt, ids: ids.current, issued })); } catch { /* 容量超過などは無視 */ }
    // ★0191 ★6: server の下書き（setup_draft_set＝owner・2 秒の間引き・失敗は無視＝localStorage が主）
    if (mig0191On() && isOwner && !staleBy) { if (draftT.current) clearTimeout(draftT.current); draftT.current = setTimeout(() => { void (async () => {
      if (mig0202bOn()) {   // ★枝 night1121-ops-v2: 保存の前に読み直す＝運営の代行が新しければ上書きしない
        const { data: cur } = await supabase.from("setup_drafts").select("updated_at, updated_by").eq("store_id", store.id).maybeSingle();
        const c = cur as { updated_at?: string; updated_by?: string | null } | null;
        if (c?.updated_at && c.updated_by == null && (!knownAt.current || new Date(c.updated_at).getTime() > new Date(knownAt.current).getTime())) { setStaleBy(c.updated_at); return; }
      }
      await supabase.rpc("setup_draft_set", { p_store_id: store.id, p_data: { S, savedAt, ids: ids.current, issued, ...(copyKeep.current ? { copy: copyKeep.current } : {}) } }) /* ★SETUPPW 版 2 付記 (1): 運営が入れた「1 店目から写す」の印（data.copy）を消さない＝setup_draft_set は data を丸ごと置き換える */.then(() => undefined, () => undefined);
      if (mig0202bOn()) { const { data: after } = await supabase.from("setup_drafts").select("updated_at").eq("store_id", store.id).maybeSingle(); knownAt.current = (after as { updated_at?: string } | null)?.updated_at ?? knownAt.current; }
    })(); }, 2000); }
    setSaved("保存しました"); if (savedT.current) clearTimeout(savedT.current); savedT.current = setTimeout(() => setSaved("入力は自動で保存されます"), 1200);
  }, [hydrated, S, issued, run.completed, store.id, staleBy]);
  function restart() { try { window.localStorage.removeItem(DRAFT_KEY(store.id)); } catch { /* noop */ } if (mig0191On() && isOwner) void supabase.rpc("setup_draft_set", { p_store_id: store.id, p_data: null }).then(() => window.location.reload(), () => window.location.reload()); else window.location.reload(); } // ★0191 ★6: server の下書きも消す

  const up = (f: (s: V5State) => void) => { touched.current = true; setS((prev) => { const n = clone(prev); f(n); n.dirty = true; return n; }); }; // ★413: 入力した印
  const go = (i: number) => { (touched.current = true, setS((s) => ({ ...s, step: i }))) /* ★413 */; window.scrollTo({ top: 0, behavior: "smooth" }); };
  // ★M-141（2026-11-10）: 要確認の「直す」＝鍵の欄へ直接移動して入力にフォーカス（値段 0 円は確認画面のメニューの段の値段欄があればそこ）。従来は go(i - 1)＝1 つ前の STEP に飛び、0 円はメニューでなく料金に出ていた
  const focusField = (el: Element) => { const f = (el.querySelector("input, select, textarea, button") as HTMLElement | null) ?? (el as HTMLElement); f.scrollIntoView({ block: "center", behavior: "smooth" }); f.focus?.({ preventScroll: true }); };
  const fixCheck = (step: number, key: string) => {
    const here = key.startsWith("menu:") && key.endsWith(":p") ? document.querySelector(`[data-setup-field="confirm:${key}"]`) : null;
    if (here) { focusField(here); return; }
    go(step); window.setTimeout(() => { const el = document.querySelector(v5CheckSelectorOf(key)); if (el) focusField(el); }, 150);
  };
  const next = () => { (touched.current = true, setS((s) => ({ ...s, done: { ...s.done, [s.step]: true }, step: s.step + 1 }))) /* ★413: 押して進んだ＝入力のある操作 */; window.scrollTo({ top: 0, behavior: "smooth" }); };
  function pickType(id: V5Type) {
    typePicked.current = true; // ★SETUPPW 版 2（案 D）: 業態を選んだ＝入力があった
    if (lockedType) return; // ★2026-11-21 夜（3）: 業態は固定
    const nm = v5TypeName(id);
    if (S.type && S.type !== id && S.dirty) {
      if (window.confirm(`入力した席・料金・メニュー・待遇を「${nm}」の初期値に入れ替えますか？\nキャンセルすると、入力はそのままで業態だけ「${nm}」になります。`)) setS((s) => applyType(s, id));
      else setS((s) => ({ ...s, type: id }));
    } else setS((s) => applyType(s, id));
  }
  const W = useMemo(() => [...v5Checks(S), ...(methodFirstLeft ? [[6, `${PUNCH_METHOD_FIRST_TEXT}（打刻できる場所が「本人のスマホだけ」です）`, "punch:how"] as V5Check] : [])], [S, methodFirstLeft]); // ★0367: 下書きの残りは確認の頁にも
  const zeroItems = useMemo(() => v5ZeroPriceItems(S), [S]); // ★M-141: 確認画面のメニューの段に出す
  const ctx: V5Ctx = useMemo(() => ({ storeId: store.id, current: store.current, setupDone: store.setupDone /* ★裁定443 1-① */, lockedType /* ★2026-11-21 夜（3） */, deviceIdemKey: ids.current.device, staffIdemKeys: S.staff.map((_, i) => { if (!ids.current.staff[i]) ids.current.staff[i] = crypto.randomUUID(); return ids.current.staff[i]; }) }), [store.id, store.current, store.setupDone, lockedType, S.staff]);
  const planAll = useMemo(() => buildV5Plan(S, ctx), [S, ctx]);
  const trialNoteShown = store.setupDone || trialAnsOf(S) !== "no"; // ★c12（決めの問い 7）: 完了画面の「体入を追加から」の注は、体験入店が「ない」の新しい店では出さない

  // ── 実行（この内容で始める）＝計画を順に・route は fetch・useResult は直前の結果を差す・guard は既存データで skip ──
  async function runSteps(steps: V5Step[], opts: { onIssued?: (x: Issued) => void; created0?: Record<string, unknown>; skipKeys?: ReadonlySet<string> }): Promise<{ ok: boolean; created: Record<string, unknown>; error?: string; at?: number; log: string[] }> {
    const c = { seats: counts.seats, products: counts.products, plans: counts.plans, rules: counts.rules };
    try {
      const [{ count: s }, { count: p }, { count: pl }, { count: ru }] = await Promise.all([
        supabase.from("seats").select("id", { count: "exact", head: true }).eq("store_id", store.id), supabase.from("products").select("id", { count: "exact", head: true }).eq("store_id", store.id),
        supabase.from("comp_plans").select("id", { count: "exact", head: true }).eq("store_id", store.id), supabase.from("pricing_rules").select("id", { count: "exact", head: true }).eq("store_id", store.id)]);
      c.seats = s ?? 0; c.products = p ?? 0; c.plans = pl ?? 0; c.rules = ru ?? 0;
    } catch { /* 件数が読めなければ props の値 */ }
    // ★SETUPPW 版 4（12/10 相談役 13:00 の答え 2）: 席と待遇プランは名前で見る（guardName）。名前が読めなければ今の件数の guard に戻す（二重に足さない側）。
    //   完了の印が立った店（やり直し）は今のまま件数で見る＝店が名前を変えた席・プランの横に雛形を足さない。
    let names: { seats: Set<string>; plans: Set<string> } | null = null;
    if (store.setupDone !== true) try {
      const [{ data: sn, error: se }, { data: pn, error: pe }] = await Promise.all([
        supabase.from("seats").select("name").eq("store_id", store.id), supabase.from("comp_plans").select("name").eq("store_id", store.id)]);
      if (!se && !pe) names = { seats: new Set(((sn ?? []) as { name: string }[]).map((x) => x.name)), plans: new Set(((pn ?? []) as { name: string }[]).map((x) => x.name)) };
    } catch { names = null; }
    const guardOk = (st: V5Step) => st.guardName !== undefined && names && (st.guard === "seats_empty" || st.guard === "plans_empty") ? !(st.guard === "seats_empty" ? names.seats : names.plans).has(st.guardName) : st.guard === "seats_empty" ? c.seats === 0 : st.guard === "products_empty" ? c.products === 0 : st.guard === "plans_empty" ? c.plans === 0 : st.guard === "rules_empty" ? c.rules === 0 : true;
    const created: Record<string, unknown> = { ...(opts.created0 ?? {}) }; const log: string[] = []; // ★起票143（■1-d）: 押し直し＝作れた段の結果を引き継ぐ
    for (let i = 0; i < steps.length; i++) {
      const st = steps[i];
      if (opts.skipKeys?.has(st.key)) { log.push(`skip: ${st.label}（前に済んだ段）`); continue; } // ★起票143（■1-d）: 済んだ段は飛ばして続きから
      if (!guardOk(st)) { log.push(`skip: ${st.label}（既存データあり＝二重投入しない）`); continue; }
      if (st.guardName !== undefined && names) { if (st.guard === "seats_empty") names.seats.add(st.guardName); else if (st.guard === "plans_empty") names.plans.add(st.guardName); } // ★SETUPPW 版 4: 同じ回で同じ名前を 2 度足さない
      try {
        if (st.api) {
          const res = await fetch(st.api.url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(st.api.body) });
          const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
          if (!res.ok) throw new Error(String(j.error ?? `HTTP ${res.status}`));
          created[st.key] = st.api.resultKey ? j[st.api.resultKey] : j;
          if (typeof j.initial_password === "string" && typeof j.login_email === "string") opts.onIssued?.({ kind: st.api.url.includes("kiosk") ? "device" : "staff", name: String(st.api.body.label ?? st.api.body.name ?? ""), login: j.login_email, password: j.initial_password });
        } else if (st.argsOf === "product_overrides") {
          const { data, error } = await supabase.from("products").select("id, name, type, category, category_id, price, hon_pt, reorder_point, back_exempt_from_split, is_active").eq("store_id", store.id);
          if (error) throw new Error(`products 読取: ${error.message}`);
          const rows = (data ?? []) as ProductRow[];
          for (const cat of S.menu) { if (!cat.on) continue; for (const it of cat.items) { if (!it.on) continue; const r = rows.find((x) => x.name === it.n.trim()); if (!r) continue;
            const b = +it.b || 0; if (!(b > 0)) continue;
            const jo = it.byKind && it.bj !== null ? +it.bj : kindVal(it, S.kindRate.jo); const fr = it.byKind && it.bf !== null ? +it.bf : kindVal(it, S.kindRate.free);
            const args = { p_id: r.id, p_store_id: store.id, p_type: r.type, p_category: r.category, p_name: r.name, p_price: r.price, p_cost: null, p_back_mode: it.bt === "pct" ? "rate" : "unit4", p_back_value: it.bt === "pct" ? Math.round(b) : null,
              p_unit4: it.bt === "pct" ? null : { hon: Math.round(b), jonai: Math.round(jo), dohan: Math.round(b), free: Math.round(fr) }, p_hon_pt: r.hon_pt, p_is_active: r.is_active, p_reorder_point: r.reorder_point, p_category_id: r.category_id, p_back_exempt_from_split: r.back_exempt_from_split,
              ...(mig0191On() ? { p_back_rate_by_kind: it.bt === "pct" && it.byKind ? { jonai: Math.round(jo), free: Math.round(fr) } : null } : {}) }; // ★0191 ★2: %の商品の場内／フリー個別（円＝unit4 は従来どおり）
            const { error: e2 } = await supabase.rpc("set_product", args); if (e2) throw new Error(`${r.name}: ${e2.message}`); } }
        } else if (st.rpc) {
          const args = { ...(st.args ?? {}) };
          if (st.useResult) { const v = created[st.useResult.from]; if (typeof v !== "string") { log.push(`skip: ${st.label}（前の結果がない）`); continue; } args[st.useResult.as] = v; }
          const { data, error } = await supabase.rpc(st.rpc, args);
          if (error) throw new Error(error.message);
          created[st.key] = data;
        }
        log.push(`ok: ${st.label}`);
        setRun((r) => ({ ...r, done: i + 1, log: [...log] }));
      } catch (e) { log.push(`失敗: ${st.label} — ${(e as Error).message}`); return { ok: false, created, error: (e as Error).message, at: i, log }; }
    }
    return { ok: true, created, log };
  }
  async function execute() {
    if (run.running || !S.type) return;
    // ★0203（■2-b）: 1 店目から写す＝最初に写して、写した群の段を飛ばす（写せなければ止める）
    if (copy && copyParts.length > 0 && mig0203On()) {
      const { data: cd, error: ce } = await supabase.rpc("store_copy_settings", { p_src: copy.from, p_dst: store.id, p_parts: copyParts });
      if (ce && !/not empty/.test(ce.message)) { setRun({ running: false, done: 0, total: planAll.steps.length, failedAt: 0, error: storeCopyErrJa(ce.message), completed: false, log: [] }); return; }
      if (!ce) copiedPlansRef.current = copiedPlanIdsOf(cd); // ★12:00 の ■2-b: 写したプランは ID の付け替えの対応で結ぶ（途中で止まってやり直すときも同じ画面の間は覚えておく）
      if (copyParts.includes("settings")) { // ★0203 版 2（■2-a）: 領収書の住所・電話は 2 店目の入力・登録番号と下の文は写した値（写した後の 2 店目を読む）
        const { data: d2 } = await supabase.from("stores").select("settings_json").eq("id", store.id).maybeSingle();
        const sj = ((d2 as { settings_json?: Record<string, unknown> } | null)?.settings_json ?? {}) as Record<string, unknown>;
        copiedReceiptRef.current = { invoice_reg_no: typeof sj.invoice_reg_no === "string" ? sj.invoice_reg_no : null, receipt_footer: typeof sj.receipt_footer === "string" ? sj.receipt_footer : null };
      }
    }
    const steps0 = copy && mig0203On() ? applyCopyToPlan(planAll.steps, copyParts, copiedReceiptRef.current) : planAll.steps;
    const steps = steps0; void stripOrgLevelKeys; void multiStore; // ★相談役 11/26 の便 M の差し替え（裁定507＝支払日は店ごと）: 2 店目の初期設定も支払日をその店に書く（旧＝0203 ■2-c は外していた）
    setRun({ running: true, done: 0, total: steps.length, failedAt: null, error: null, completed: false, log: [] });
    const r = await runSteps(steps, { onIssued: (x) => setIssued((xs) => [...xs, x]) });
    if (!r.ok) { const st = steps[r.at ?? 0]; setRun({ running: false, done: r.at ?? 0, total: steps.length, failedAt: r.at ?? 0, error: `${st?.label ? `「${st.label}」で止まりました：` : ""}${errJa(r.error ?? null)}` /* ★2026-11-24（相談役の便【1】）: 英字の理由を日本語の 1 行に（どの段で・何をすればよいか） */, completed: false, log: r.log }); return; }
    const basic = r.created["comp_0"], trial = r.created["comp_1"];
    let ids2 = { basic: typeof basic === "string" ? basic : null, trial: typeof trial === "string" ? trial : null };
    if (!ids2.basic && copiedPlansRef.current) { // ★12:00 の ■2-b: 写したときは名前で探さない・★版 2（■3）: 体験入店は結ばない＝オーナーが選ぶ
      ids2 = copiedPlansRef.current;
    }
    if (!ids2.basic) { const { data } = await supabase.from("comp_plans").select("id, name").eq("store_id", store.id); const rows = (data ?? []) as { id: string; name: string }[]; ids2 = { basic: rows.find((x) => x.name === "基本プラン")?.id ?? rows[0]?.id ?? null, trial: rows.find((x) => x.name === "体験入店")?.id ?? null }; }
    setPlanIds(ids2);
    try { window.localStorage.removeItem(DRAFT_KEY(store.id)); } catch { /* noop */ }
    if (mig0191On() && isOwner) void supabase.rpc("setup_draft_set", { p_store_id: store.id, p_data: null }).then(() => undefined, () => undefined); // ★0191 ★6: 完了＝server の下書きも消す
    setRun({ running: false, done: steps.length, total: steps.length, failedAt: null, error: null, completed: true, log: r.log });
    (touched.current = true, setS((s) => ({ ...s, step: 9 }))) /* ★413 */;
  }
  // ── 完了画面＝キャストの登録（1 人ずつ／CSV）＝castPlanOf を即時実行・招待は route ──
  async function addCast(c: V5Cast) {
    if (c.st === "体入" || c.plan === "体験入店") { setCastMsg(`${c.g} の登録に失敗: ${TRIAL_NOT_HERE}`); return false; } // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 体入の人はここから作らない（古い下書きに残っていた選択も断る・行を作る前に止める）
    setCastBusy(true); setCastMsg(null);
    const steps = castPlanOf(c, store.id, planIds, S.payroll.okuriMode === "fixed");
    const resume = pendingCastRef.current.get(c.g);
    const r = await runSteps(steps, { created0: resume?.created, skipKeys: resume?.done });
    if (!r.ok) { // ★起票143（■1-c）: だれの・どの段で止まったかを日本語で 1 行（英字の理由を出さない）。作れた段は覚えて、押し直したら続きから
      const at = r.at ?? 0; const st = steps[at];
      const madeCast = typeof r.created[`cast_${c.g}`] === "string";
      if (madeCast) pendingCastRef.current.set(c.g, { created: r.created, done: new Set([...(resume?.done ?? []), ...steps.slice(0, at).map((x) => x.key)]) });
      setCastMsg(castStepFailTextOf(c.g, st?.label ?? "登録", st?.rpc ?? null, r.error, madeCast)); setCastBusy(false); return false;
    }
    pendingCastRef.current.delete(c.g);
    let inv = false;
    const castId = r.created[`cast_${c.g}`];
    if (c.inv && c.mail?.trim() && typeof castId === "string") {
      const res = await fetch("/api/cast/invite", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ castId, action: "invite", email: c.mail.trim(), idemKey: crypto.randomUUID() }) });
      const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) { inv = true; if (typeof j.initial_password === "string") setIssued((xs) => [...xs, { kind: "cast", name: c.g, login: String(j.login_email ?? c.mail), password: j.initial_password as string }]); }
      else setCastMsg(`${c.g} は登録しました。ログイン ID と初期パスワードを出せませんでした（あとでキャストの画面から出せます）`); // ★起票157 の続き（11/25 D1）: 送らない「招待」でなく、今の作り＝ログイン ID と初期パスワードを画面に出す
    }
    const pinStep = steps.find((x) => x.key.endsWith("_pin")); const pin = String((pinStep?.args as { p_pin?: string } | undefined)?.p_pin ?? c.pin);
    setS((s) => ({ ...s, casts: [...s.casts, { ...c, pin, inv }] }));
    setCastBusy(false); return true;
  }
  async function importCsv() {
    // ★2026-11-26（食い違い 3）: 生年月日＝10 列目（parseCsv が YYYY-MM-DD に直した値）。止まったら登録できた行だけを表から外す（残りは表に残して直して押し直せる）
    const done = new Set<number>();
    for (const [i, r] of S.csvRows.entries()) { if (r.err) continue; const ok = await addCast({ g: r.c[0], n: r.c[1], st: r.c[2], kind: r.c[3], plan: r.c[4], tel: r.c[5], mail: r.c[6], pin: r.c[7] || genPin(), dist: ({ "近": "near", "中": "mid", "遠": "far" } as Record<string, string>)[r.c[8]] ?? "mid", inv: !!r.c[6], birthday: r.c[9] }); if (!ok) break; done.add(i); }
    setS((s) => ({ ...s, csvRows: s.csvRows.filter((_, i) => !done.has(i)) }));
  }

  // ── 描画 ──
  const type = S.type; const shop = S.shop; const seats = S.seats; const list = seatNames(seats);
  // ★M-142（2026-11-10）: 項目名を上・値を下の 2 段（値は途中で折らない＝keep-all）・wide＝PC で横 2 枠（.nox-setup-wide）
  const box = (i: number, title: string, rows: [string, React.ReactNode][], wide = false) => (
    <div key={title} style={{ ...t.card, padding: 10 }} className={wide ? "nox-setup-wide" : undefined} data-setup-box={i}><div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h4 style={{ margin: 0, fontSize: 13 }}>{title}</h4><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => go(i)}>直す</button></div>
      <dl style={{ margin: "6px 0 0", fontSize: 12.5, display: "grid", gap: 8 }} data-setup-box-rows="2">{rows.map(([k, v]) => <div key={k} style={{ minWidth: 0 }}><dt style={{ color: "var(--sub)", fontSize: 11.5 }}>{k}</dt><dd style={{ margin: "1px 0 0", wordBreak: "keep-all", overflowWrap: "anywhere" }}>{v}</dd></div>)}</dl></div>
  );
  const seatOpts = (v: string): ReadonlyArray<readonly [string, string]> => { const o: [string, string][] = [["all", "全席"]]; if (seats.counter > 0) o.push(["counter", "カウンター"]); if (seats.table > 0) o.push(["table", "テーブル"]); if (seats.vip > 0) o.push(["vip", "VIP"]); if (!o.some((x) => x[0] === v)) o.push([v, `${({ counter: "カウンター", table: "テーブル", vip: "VIP" } as Record<string, string>)[v] ?? v}（席がありません）`]); return o; };
  const slideLabel = { sales: "売上スライド", point: "ポイントスライド", rate: "報酬率スライド", none: "使用しない" }[S.pay.slide];
  const isDone = S.step === 9;
  // ★SETUPPW（12/9 起草）: 完了画面で発行した ID と初期パスワードを出している間は、離れる前に確かめる（字は lib/nox/setup/leave-guard.ts＝ほかの画面の字を引いた）
  const leaveGuard = setupLeaveGuardOn(isDone, issued.length);
  const leaveOk = useRef(false); // 確かめて「OK」を押した後の全体の読み込みでは、ブラウザの確かめ（beforeunload）を重ねない
  const confirmLeave = (): boolean => { if (!leaveGuard) return true; if (!window.confirm(SETUP_LEAVE_CONFIRM)) return false; leaveOk.current = true; return true; };
  useEffect(() => {
    if (!leaveGuard) return;
    leaveOk.current = false;
    const h = (e: BeforeUnloadEvent) => { if (leaveOk.current) return; e.preventDefault(); e.returnValue = ""; }; // タブを閉じる・再読み込み・アドレスの移動（字はブラウザの決まった字）
    window.addEventListener("beforeunload", h);
    // ブラウザの戻る＝見張りの履歴を 1 つ積む（Next の pushState の包みが内部の状態を写す＝同じ URL・同じ画面）。戻るを押すと確かめ、キャンセルなら積み直す・OK なら本当に戻る
    window.history.pushState({ setuppwGuard: 1 }, "");
    const onPop = () => { if (leaveOk.current) return; if (window.confirm(SETUP_LEAVE_CONFIRM)) { leaveOk.current = true; window.history.back(); } else window.history.pushState({ setuppwGuard: 1 }, ""); };
    window.addEventListener("popstate", onPop);
    return () => { window.removeEventListener("beforeunload", h); window.removeEventListener("popstate", onPop); };
  }, [leaveGuard]);
  // ★2026-11-22（相談役 14:10 の 2-5）: 「次へ」「この内容で始める」が押せないときの理由＝ボタンの上に 1 行（どの欄か）。押せる条件は前のまま（disabled の式と同じ並び）
  const nextWhy: string | null = S.step < 8
    ? (S.step === 0 && !type ? "お店のタイプを選んでください（「お店のタイプ」）"
      : S.step === 2 && !S.timeMode ? "「延長の付け方」で自動か手動を選んでください"
      : S.step === 4 && okuriFlatBaseMissingOf(S) ? `「${OKURI_FLAT_BASE_LABEL}」を入れてください`
      : S.step === 6 && punchRoundConsentMissingOf(S) ? `${PUNCH_ROUND_CONSENT_REQUIRED}（「勤務時間の丸め」の下）`
      : null)
    : run.running ? null
      : !type ? "お店のタイプを選んでください（STEP 1「お店のタイプ」）"
      : !isOwner ? "初期設定はオーナーだけが始められます"
      : tplBlocked ? tplBlocked
      : okuriFlatBaseMissingOf(S) ? `「${OKURI_FLAT_BASE_LABEL}」を入れてください（STEP 5）`
      : punchRoundConsentMissingOf(S) ? `${PUNCH_ROUND_CONSENT_REQUIRED}（STEP 7「勤務時間の丸め」）`
      : null;

  return (
    <div className="nox-mv1 nox-setup-wrap" data-setup-v5="1" data-setup-step={S.step + 1}>
      {/* ★便 SU（M-37 (1)(2)・2026-10-30）: 正本 docs/handoff/mock/setup_v5.html の殻＝ロゴ＋見出し＋自動保存の印（.bar）・番号付きの大きなステップ（.steps・9 列）・本文（main）・下段の固定バー（1 / 9・戻る・次へ）。中身の 9 STEP は不変（突合は便 M5） */}
      <header className="nox-setup-top" data-setup-top="1">
        <div className="nox-setup-bar">
          <div className="nox-setup-mark" aria-hidden="true">N</div>
          <div><h1>NOX 初期設定<span className="nox-setup-h1-store" data-setup-h1-store="1">：{store.name}</span>{type && <span className="nox-stpill" style={{ marginLeft: 8, verticalAlign: "middle" }}>{v5TypeName(type)}</span>}</h1><div className="sub"><span className="nox-setup-sub-store">{store.name}</span><span className="nox-setup-sub-dot">・</span><span className="nox-setup-sub-hint">あとからすべて変更できます</span>{store.setupDone && <span className="nox-setup-sub-note">{"（設定済みの店＝再実行は既存データを二重投入しません）"}</span>}</div></div>
          <div className="save" data-setup-saved="1">{saved}</div>
          <HelpEntry variant="setup" role={isOwner ? "owner" : null} />
        </div>
        {switchStores && switchStores.length > 1 && (/* ★2026-11-26（食い違い 283）: 初期設定の前の店を選ぶと、どの画面もこの店の初期設定へ戻る＝ここで店を選び直すと設定済みの店の画面（ホーム）へ戻れる */
          <div className="nox-setup-switch" data-setup-store-switch="1" style={{ maxWidth: 1200, margin: "0 auto", padding: "0 24px 10px", display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
            <StoreSwitcher stores={isDone ? switchStores.map((x) => (x.id === store.id ? { ...x, setupDone: true } : x)) : switchStores} currentId={store.id} leaveSetup beforeLeave={confirmLeave} />{/* ★466（門 6）: 一覧は確定の前に読んだ物＝完了の後は今の店を設定済みとして渡す（「（初期設定の前）」を消す） */}{/* ★SETUPPW: 完了画面で発行した物を出している間は、店を移る前に確かめる */}
            <span style={{ color: "var(--sub)", fontSize: 12 }} data-setup-switch-note={isDone ? "done" : "draft"}>{isDone ? SETUP_SWITCH_NOTE_DONE : SETUP_SWITCH_NOTE}</span>{/* ★SETUPPW: 完了の後は下書きを消している＝「自動保存されています」を出さない */}
          </div>)}
        {!isDone && (
          <ol className="nox-setup-steps" aria-label="初期設定の手順">
            {V5_STEPS.map((n, i) => { const cur = S.step === i, done = !!S.done[i] && !cur; return (
              <li key={n}><button type="button" className={done ? "done" : undefined} aria-current={cur ? "step" : undefined} disabled={i > 0 && !type} onClick={() => go(i)} data-step={i} style={{ opacity: i > 0 && !type ? 0.7 : 1 }}>{/* ★2026-11-21 夜（2b）: 業態を選ぶ前の手順は 0.5 で明るさの比 3.09＝読めない → 0.7（約 5.2・まだ押せないと分かる薄さ） */}
                <span className="n num">{done ? "✓" : i + 1}</span><span className="t">{n}</span></button></li>); })}
          </ol>
        )}
      </header>
      <main className="nox-setup-main" data-setup-main="1">
      {copy && mig0203On() && !isDone && (/* ★0203（■2-b）: 1 店目から写すもの（オーナーが外せる） */
        <div className="nox-inset" style={{ padding: "10px 12px", marginBottom: 12, display: "grid", gap: 6 }} data-setup-copy={copyParts.join(",")}>
          <b style={{ fontSize: 13.5 }}>{copy.fromName} から写すもの</b>
          {STORE_COPY_PARTS.filter((p) => copy.parts.includes(p)).map((p) => (
            <label key={p} style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 13 }}><input type="checkbox" checked={copyParts.includes(p)} onChange={() => setCopyParts((xs) => (xs.includes(p) ? xs.filter((x) => x !== p) : [...xs, p]))} style={{ marginTop: 3 }} />
              <span><b>{STORE_COPY_LABEL[p].name}</b><span style={{ display: "block", color: "var(--sub)", fontSize: 11.5 }}>{STORE_COPY_LABEL[p].what}</span></span></label>))}
          <p style={{ ...note, margin: 0 }}>「この内容で始める」のときに写します。写すものの STEP の入力は使いません（確定の後に「設定」の画面で直せます）。{STORE_COPY_NEVER}</p>
        </div>)}
      {staleBy && (/* ★枝 night1121-ops-v2: 運営の代行の下書きが新しい＝自動保存を止めた */
        <div data-setup-stale="1" style={{ marginBottom: 12 }}>
          <Message kind="warn">運営が初期設定の下書きを入れました（{new Date(staleBy).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}）。この画面の入力は保存していません。読み直すと運営の入力が出ます。</Message>
          <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={t.btnGold} onClick={() => { const key = DRAFT_KEY(store.id); try { window.localStorage.removeItem(key); } catch { /* noop */ } window.location.reload(); }}>読み直す</button></div>
        </div>)}
      {!isDone && (
        <>
          <div role="progressbar" aria-valuemin={1} aria-valuemax={9} aria-valuenow={S.step + 1} aria-label="進捗" style={{ height: 4, borderRadius: 2, background: "var(--line)", margin: "0 0 14px", overflow: "hidden" }}><div style={{ width: `${((S.step + 1) / 9) * 100}%`, height: "100%", background: "var(--gold)" }} /></div>
          {restoredAt && <p style={{ ...t.sub, fontSize: 11.5, margin: "0 0 10px" }}>途中保存した下書きを復元しました（{new Date(restoredAt).toLocaleString("ja-JP")}{draftFrom === "server" ? "・別の端末の入力" : ""}）。<button type="button" style={{ ...t.link, marginLeft: 6 }} onClick={restart}>最初からやり直す</button></p>}
        </>
      )}

      {/* ── 1 お店 ── */}
      {S.step === 0 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="1"><h2>お店について</h2><HelpScreenBtn /></div><p>業態を選ぶと、席・料金・メニュー・待遇・会計の初期値がその業態の一般的な形で入ります。</p></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>お店のタイプ</h3>
          <p style={lead} data-setup-type-lead="1">{lockedType ? "業態はお申し込みのときの値です。変えるときは運営へご連絡ください。" : "選び直すときは、入力した内容を入れ替えるか確認します。"}</p>
          <div style={grid(150)}>
            {V5_TYPES.filter((x) => !lockedType || x.id === lockedType).map((x) => (
              <button key={x.id} type="button" aria-pressed={type === x.id} onClick={() => pickType(x.id)} data-type={x.id}
                style={{ ...t.card, textAlign: "left", cursor: "pointer", padding: 12, border: type === x.id ? "1px solid var(--gold)" : "1px solid var(--line)", background: type === x.id ? "var(--goldface2)" : "var(--card2)", color: type === x.id ? "var(--champ)" : "var(--ink)" }}>
                <b style={{ fontSize: 14 }}>{x.name}</b><small style={{ display: "block", color: "var(--sub)" }}>{x.desc}</small><span className="num" style={{ fontSize: 11.5 }}>{x.price}</span>
              </button>))}
          </div>
          {!type && <p style={note}>タイプを選ぶと「次へ」が押せます。</p>}
          {type && menuTemplatesFor(type).length > 0 && (/* ★便 M6: メニューテンプレート（業態×価格帯・税込の CSV）＝定番は ON・高額／希少は OFF で登録・料金システムは設定の欄へ */
            <div style={{ ...t.card, padding: 12, marginTop: 10, display: "grid", gap: 8 }} data-setup-template="1">
              <b style={{ fontSize: 13.5 }}>メニューと料金のテンプレート{tplS.tplKey ? <span className="nox-stpill" style={{ marginLeft: 8 }}>入れました</span> : null}</b>
              <SegSelect value={tplPick || menuTemplatesFor(type)[0].key} onChange={(v) => setTplPick(v)} options={menuTemplatesFor(type).map((x) => [x.key, x.label] as [string, string])} ariaLabel="価格帯" />
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12.5 }}><input type="checkbox" checked={tplMixFree} onChange={(e) => setTplMixFree(e.target.checked)} />割りもの（水・ソーダ等）は無料にする</label>
              <label style={{ display: "inline-flex", gap: 8, alignItems: "center", fontSize: 12.5, flexWrap: "wrap" }} data-setup-tpl-adj="1">全体の価格を<UnitInput value={tplAdj} type="number" step={5} onChange={setTplAdj} unit="%" width={110} ariaLabel="全体の価格の調整（%）" />調整（例 −10 で 1 割安く・100 円単位）</label>
              <div className="nox-actions"><button type="button" style={{ ...t.btnGhost }} data-setup-template-apply="1" onClick={() => { const key = tplPick || menuTemplatesFor(type)[0].key; if (S.dirty && !window.confirm("メニュー・料金・指名料をテンプレートの内容に入れ替えますか？")) return; setS((prev) => ({ ...applyMenuTemplate(prev, key, { mixFree: tplMixFree, adjPct: Number(tplAdj) || 0 }), dirty: true }) as V5State); touched.current = true /* ★413 */; }}>このテンプレートを入れる</button></div>
              <p style={{ ...note, margin: 0 }}>価格は税込（税は内税で始めます）。キャストのバックは 0 で入ります＝確認の画面で「料金システム」「バック」を確認するまで始められません。</p>
            </div>
          )}
          <h3 style={h3}>店舗の基本情報</h3>
          <div style={grid(220)}>
            <Field label="店舗名"><Text value={shop.name} onChange={(v) => up((s) => { s.shop.name = v; })} width="100%" ariaLabel="店舗名" /></Field>
            <Field label="住所"><Text value={shop.addr} onChange={(v) => up((s) => { s.shop.addr = v; })} width="100%" ariaLabel="住所" /></Field>
          </div>
          <div style={{ ...grid(140), marginTop: 10 }}>
            <Field label="営業開始"><TimeInput value={shop.open} onChange={(v) => up((s) => { s.shop.open = v; })} maxHour={23} ariaLabel="営業開始" /></Field>
            <Field label="営業終了（翌日も可）"><TimeInput value={shop.close} onChange={(v) => up((s) => { s.shop.close = v; })} maxHour={23} after={shop.open} ariaLabel="営業終了" /></Field>
            <Field label="営業日の切替時刻"><TimeInput value={shop.cut} onChange={(v) => up((s) => { s.shop.cut = v; })} maxHour={23} ariaLabel="営業日の切替時刻" /></Field>
          </div>
          <div style={{ marginTop: 10 }} data-setup-holidays="1">
            <span style={t.fieldLabel}>定休日（複数選べます・無ければ選ばない）</span>
            <DowChips mode="holiday" name="holidays" ariaLabel="定休日" style={{ marginTop: 4 }} selected={(i) => shop.holidays.includes(WD[i])}
              onToggle={(i) => { const d = WD[i]; const adding = !shop.holidays.includes(d);
                const st = adding ? stripHolidaysFromV5Rules(S.rules, [d]) : null; setDowMsg(st ? stripNoticeOf(st.touched, st.emptied) : null);
                up((s) => { const h = s.shop.holidays; const k = h.indexOf(d); if (k >= 0) h.splice(k, 1); else h.push(d); if (adding) s.rules = stripHolidaysFromV5Rules(s.rules, [d]).rules; }); }} />{/* ★M-144 ①③: 定休日は赤＋「定休」・足した曜日は料金ルールから外して 1 行で知らせる */}
            {dowMsg && <div style={{ marginTop: 6 }} data-setup-dow-msg="1"><Message kind="info">{dowMsg}</Message></div>}
          </div>
          <p style={note}>営業日の切替時刻＝この時刻までの売上・出勤は前日の営業日として数えます。</p>
        </section></>
      )}

      {/* ── 2 席・卓 ── */}
      {S.step === 1 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>席・卓</h2><HelpScreenBtn /></div><p>レジで開く単位です。数を入れると名前を自動で付けます（あとで 1 つずつ名前を変えられます）。</p><HelpSetupStepLink step={2} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>席の数</h3>
          <div style={grid(220)}>
            <div><span style={t.fieldLabel}>カウンター（席）</span><br /><Money value={seats.counter} unit="席" onChange={(n) => up((s) => { s.seats.counter = Math.max(0, n); })} width={80} /> <span style={t.fieldLabel}>名前の頭</span> <Text value={seats.cp} onChange={(v) => up((s) => { s.seats.cp = v; })} width={60} ariaLabel="カウンターの名前の頭" /></div>
            <div><span style={t.fieldLabel}>テーブル（卓）</span><br /><Money value={seats.table} unit="卓" onChange={(n) => up((s) => { s.seats.table = Math.max(0, n); })} width={80} /> <span style={t.fieldLabel}>名前の頭</span> <Text value={seats.tp} onChange={(v) => up((s) => { s.seats.tp = v; })} width={60} ariaLabel="テーブルの名前の頭" /></div>
            <div data-setup-field="seats:vip"><span style={t.fieldLabel}>VIP 席（卓）</span><br /><Money value={seats.vip} unit="卓" onChange={(n) => up((s) => { s.seats.vip = Math.max(0, n); })} width={80} /> <span style={t.fieldLabel}>名前の頭</span> <Text value={seats.vp} onChange={(v) => up((s) => { s.seats.vp = v; })} width={60} ariaLabel="VIP の名前の頭" /></div>
          </div>
          <div style={{ marginTop: 10 }}><span style={t.fieldLabel}>作られる席（{list.length}）</span><div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>{list.map(([n, v]) => <span key={n} className={`nox-stpill${v ? " warn" : ""}`}>{n}</span>)}</div></div>
          <p style={note}>VIP 席は、料金で「VIP」のルールと VIP 料金が使われます。{counts.seats > 0 && "既存の席があるときは投入しません。"}</p>
        </section></>
      )}

      {/* ── 3 料金 ── */}
      {S.step === 2 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>料金</h2><HelpScreenBtn /></div><p>{v5TypeName(type)}の一般的な料金で入っています。金額はそのまま直せます。</p><HelpSetupStepLink step={3} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>セット料金のルール</h3>
          <p style={lead}>時間帯・曜日・席種ごと。上ほど優先されます。</p>
          {S.rules.map((x, i) => (
            <div key={i} style={{ ...t.card, padding: 10, marginBottom: 8 }} data-rule={i}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} data-setup-rule-head="1"><span className="nox-stpill">{i + 1}</span><Text value={x.name} onChange={(v) => up((s) => { s.rules[i].name = v; })} placeholder="ルール名" width={200} ariaLabel="ルール名" />
                {S.rules.length > 1 && <button type="button" style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }} onClick={() => { if (window.confirm(`${x.name} を削除しますか？`)) up((s) => { s.rules.splice(i, 1); }); }}>このルールを削除</button>}</div>
              <div style={{ ...grid(140), marginTop: 8 }}>
                <Field label="開始"><TimeInput value={x.from} onChange={(v) => up((s) => { s.rules[i].from = v; })} maxHour={23} ariaLabel="開始" /></Field>
                <Field label="終了（翌日も可）"><TimeInput value={x.to} onChange={(v) => up((s) => { s.rules[i].to = v; })} maxHour={23} after={x.from} ariaLabel="終了" /></Field>
                <Field label="席"><SegSelect value={x.seat} onChange={(v) => up((s) => { s.rules[i].seat = v; })} options={seatOpts(x.seat)} ariaLabel="席" /></Field>
              </div>
              <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>曜日</span><DowChips name={`rule-${i}`} ariaLabel="曜日" style={{ marginTop: 4 }} selected={(k) => x.days.includes(WD[k])} closed={(k) => shop.holidays.includes(WD[k])}
                onToggle={(k) => up((s) => { const d = WD[k]; const ds = s.rules[i].days; const j = ds.indexOf(d); if (j >= 0) ds.splice(j, 1); else ds.push(d); })} /></div>{/* ★M-144 ②: 定休日は灰色＋「定休」で選べない */}
              <div style={{ ...grid(160), marginTop: 8 }}>
                <Field label={x.min ? "セット料金" : "チャージ"}><Money value={x.set} unit={x.min ? `／${x.min}分` : ""} pre onChange={(n) => up((s) => { s.rules[i].set = n; })} /></Field>
                {x.min > 0 && <Field label="セット時間"><Money value={x.min} unit="分" onChange={(n) => up((s) => { s.rules[i].min = n; })} width={80} /></Field>}
              </div>
              {x.min > 0 && (
                <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>延長パターン（最大 3・既定を 1 つ）</span>
                  {x.ext.map((e, j) => (
                    <div key={j} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}><span style={{ fontSize: 12 }}>パターン{j + 1}</span>
                      <Money value={e[0]} unit="分" onChange={(n) => up((s) => { s.rules[i].ext[j][0] = n; })} width={70} /><Money value={e[1]} unit="円" pre onChange={(n) => up((s) => { s.rules[i].ext[j][1] = n; })} width={90} />
                      <label style={{ display: "inline-flex", gap: 4, alignItems: "center", fontSize: 12 }}><input type="radio" name={`def${i}`} checked={!!e[2]} onChange={() => up((s) => { s.rules[i].ext.forEach((y, k) => { y[2] = k === j ? 1 : 0; }); })} />既定</label>
                      {x.ext.length > 1 && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { const r = s.rules[i]; const wd = r.ext[j][2]; r.ext.splice(j, 1); if (wd && r.ext.length) r.ext[0][2] = 1; })}>削除</button>}
                    </div>))}
                  {x.ext.length < 3 && <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { const r = s.rules[i]; r.ext.push([60, r.set, 0]); })}>＋ 延長パターンを追加</button></div>}
                </div>)}
            </div>))}
          <div className="nox-actions"><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { s.rules.push(normRule({ name: "新しいルール", when: "", set: s.rules[0] ? s.rules[0].set : 5000, min: 60, ext: [[30, 2500, 1]], seat: "全席", from: "", to: "", days: [] }, s.shop)); })}>＋ ルールを追加</button></div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}><h3 style={{ ...h3, margin: 0 }}>VIP 料金</h3><OnOff on={S.vip.on} onChange={(v) => up((s) => { s.vip.on = v; })} label="VIP 料金" /></div>
          {S.vip.on && (<>
            <SegSelect value={S.vip.mode} onChange={(v) => up((s) => { s.vip.mode = v as "table" | "person"; })} options={[["table", "卓ごと（1 卓あたり）"], ["person", "人ごと（お客様 1 人あたり）"]] as const} ariaLabel="VIP 料金の単位" wrap />
            <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>かかるタイミング</span><SegSelect value={S.vip.per} onChange={(v) => up((s) => { s.vip.per = v as "set" | "once"; })} options={[["set", "セットごと（延長にもかかる）"], ["once", "入店時に 1 回だけ"]] as const} ariaLabel="かかるタイミング" wrap /></div>
            <div style={{ ...grid(180), marginTop: 8 }}>
              <Field label={`VIP 料金${S.vip.per === "set" ? "（セット時間あたり）" : ""}`}><Money value={S.vip.amt} unit={S.vip.mode === "table" ? "円／卓" : "円／人"} pre onChange={(n) => up((s) => { s.vip.amt = n; })} /></Field>
              {S.vip.per === "set" && <Field label="延長 1 回あたり"><Money value={S.vip.ext} unit={S.vip.mode === "table" ? "円／卓" : "円／人"} pre onChange={(n) => up((s) => { s.vip.ext = n; })} /></Field>}
            </div>
            <p style={note} data-setup-vip-note={S.vip.mode}>{S.vip.mode === "table" ? "人数に関係なく卓にかかります。" : S.vip.per === "set" ? "お客様の人数分かかります。付いた分は、あとで人数が変わっても動きません（この後に付く延長の分は、その時の人数でかかります）。" : "お客様の人数分かかります（付いた時の人数で 1 回。あとで人数が変わっても動きません）。"}</p>{/* ★束 E-3 の足し（食い違い 54 と同じ向き・0283＋0286 の後）: 卓の −＋ は入店の VIP チャージも VIP 料金（延長）も動かさない（check_set_people）・後に付く延長の分は反映の時の人数（check_time_charge_apply 0287:496／503） */}
          </>)}
          <h3 style={h3}>延長の付け方<span className="nox-stpill" style={{ marginLeft: 6, fontSize: 10.5 }}>必須</span></h3>{/* ★便 A M-72（2026-11-04）: 必須の 2 択＝未選択なら ③ を完了にしない（下段の「次へ」が押せない）。保存先＝マスタ › 時間料金設定の課金モード（time_mode） */}
          <div data-setup-time-mode={S.timeMode ?? "none"}>
            <SegSelect value={S.timeMode ?? ""} onChange={(v) => up((s) => { s.timeMode = v === "auto" || v === "manual" ? v : null; })} options={[["auto", "自動"], ["manual", "手動"]] as const} ariaLabel="延長の付け方" />
            <p style={note}>自動＝時計が延長を決めます。セット時間を過ぎると延長が自動で付き、会計時に自動で精算します。</p>
            <p style={note}>手動＝お客様に確認してから「延長を追加」を押します。押した分だけ付きます。</p>
            {!S.timeMode && <p style={{ ...note, color: "var(--champ)" }} data-setup-time-mode-required="1">どちらかを選ぶと「次へ」が押せます。</p>}
          </div>
          <h3 style={h3}>端数の丸め</h3>{/* ★便 A M-71（2026-11-04）: 会計の丸め単位と丸め方（マスタ › 端数・精算と同じ round_unit／round_mode）。新しい店の既定＝1,000 円・切り捨て・既存店は今の値 */}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }} data-setup-round={`${S.roundUnit}:${S.roundMode}`}>
            <Field label="丸め単位"><SegSelect value={([100, 500, 1000] as const).includes(S.roundUnit as 100 | 500 | 1000) ? String(S.roundUnit) : "other"} onChange={(v) => up((s) => { if (v !== "other") s.roundUnit = Number(v); else if ([100, 500, 1000].includes(s.roundUnit)) s.roundUnit = 10; })} options={[["100", "100 円"], ["500", "500 円"], ["1000", "1,000 円"], ["other", "その他"]] as const} ariaLabel="丸め単位" wrap /></Field>
            {![100, 500, 1000].includes(S.roundUnit) && <Field label="その他の単位（1〜10,000）"><Money value={S.roundUnit} unit="円" pre onChange={(n) => up((s) => { s.roundUnit = Math.max(1, Math.min(10000, Math.round(n || 1))); })} width={90} /></Field>}
            <Field label="丸め方"><SegSelect value={S.roundMode} onChange={(v) => up((s) => { s.roundMode = v as "down" | "up" | "round"; })} options={[["down", "切り捨て"], ["up", "切り上げ"], ["round", "四捨五入"]] as const} ariaLabel="丸め方" /></Field>
          </div>
          <p style={note}>会計の合計を丸めます（サービス料・税の端数の扱いは ⑧ 会計・レジで）。{store.setupDone ? "設定済みの店は今の値のままです。" : ""}</p>
          <h3 style={h3}>指名・同伴</h3>
          <div style={grid(160)}>
            <Field label="本指名料"><Money value={S.fees.hon} unit="円" pre onChange={(n) => up((s) => { s.fees.hon = n; })} /></Field>
            <Field label="場内指名料"><Money value={S.fees.jo} unit="円" pre onChange={(n) => up((s) => { s.fees.jo = n; })} /></Field>
            <Field label="同伴料"><Money value={S.fees.dohan} unit="円" pre onChange={(n) => up((s) => { s.fees.dohan = n; })} /></Field>
          </div>
          <p style={note}>0 円の項目はレジに出ません。</p>
          <h3 style={h3}>サービス料・税・人数の増減</h3>
          <div style={grid(160)}>
            <Field label="サービス料（全席）"><Money value={S.svc} unit="%" onChange={(n) => up((s) => { s.svc = n; })} width={80} /></Field>
            {seats.vip > 0 && <Field label="サービス料（VIP 席）"><Money value={S.svcVip} unit="%" integer min={0} max={100} onChange={(n) => up((s) => { s.svcVip = n; })} width={80} /></Field>}
            <Field label="金額の表示"><SegSelect value={S.tax} onChange={(v) => up((s) => { s.tax = v as "in" | "ex"; })} options={[["in", "税込"], ["ex", "税別"]] as const} ariaLabel="金額の表示" /></Field>
          </div>
          <p style={note}>サービス料と税率・延長パターンは開卓のときに固まります（途中で設定を変えても開いている卓は変わりません）。端数の丸めだけは会計の時点の設定で掛かります。</p>
          <p style={note} data-setup-people-note="1">人数単位のセットの店は、レジの卓の「＋」で人数を増やすたびに「セットを足しますか」と聞きます（「セットを足す」か「人数だけ」）。人数を減らしても、付いた料金の行は動きません。</p>{/* ★束 E-3 版 4（Agoora 12/9 の決め＝案 1）: 「セット時間が過ぎてからお客様が増えたとき」の 2 択（S.join → join_mode）は外した＝旗 0283 の後はどこにも効かない。保存も送らない（v5.ts buildV5Plan）・今ある店の値は消さない。前の注「人数が減っても…」は今の動き（0283 の窓・付いた行は動かない）の字に */}
        </section></>
      )}

      {/* ── 4 メニュー ── */}
      {S.step === 3 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>メニュー</h2><HelpScreenBtn /></div><p>{v5TypeName(type)}でよく出る商品を入れています。使わない物はチェックを外すだけ。値段・バックはそのまま直せます。</p><HelpSetupStepLink step={4} /></div>
          <section className="nox-cardtop" style={card}>
          <Message kind="info">いま {menuCount(S)} 品がレジに出ます。キャストのバックは商品ごとに「円（固定額）」か「%（値段に対する率）」を選べます。初期値はキャストドリンク・ボトル＝円、シャンパン＝%。次の「キャスト待遇」の率で入れ直せます。</Message>
          {S.menu.map((c, ci) => (
            <div key={ci} style={{ ...t.card, padding: 10, marginTop: 8 }} data-menu-cat={ci}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}><b>{c.cat}</b><SegSelect value={c.on ? "on" : "off"} onChange={(v) => up((s) => { s.menu[ci].on = v === "on"; })} options={[["on", "使う"], ["off", "使わない"]] as const} ariaLabel={`${c.cat} を使う`} /></div>
              {c.on && (<>
                <div className="nox-tablewrap plain" style={{ marginTop: 6 }}><table className="nox-setup-menutbl" style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>{/* ★2026-11-22（相談役 14:10 の 2-2）: 700px 以下は 1 商品を 1 枚のカード（商品名 1 行・その下に値段とバック・出すの印）＝CSS .nox-setup-menutbl */}
                  {/* ★便 M5b M-52／M-57: 値段とバックは同じ幅・円／% は金額の右の小さな 2 択・「区分ごと」「削除」は 1 行で中央・キープ欄はボトルの表だけ（見出し「ボトルキープ可」） */}
                  <colgroup><col style={{ width: 40 }} /><col /><col style={{ width: 150 }} /><col style={{ width: 210 }} />{isBottleCat(c) && <col style={{ width: 118 }} />}<col style={{ width: 132 }} />{/* ★2026-11-22（相談役 14:10 の 2）: 操作の列 150→132＝ボトルの表で商品名が 4px 欠けていた（1,024） */}</colgroup>
                  <thead><tr><th style={{ ...t.th, width: 34 }}>出す</th><th style={t.th}>商品名</th><th style={t.th}>値段</th><th style={t.th}>キャストのバック（本指名）</th>{isBottleCat(c) && <th style={{ ...t.th, whiteSpace: "nowrap" }} data-keep-head="1">ボトルキープ可<small style={{ display: "block", fontSize: 10.5, fontWeight: 400, color: "var(--sub)", whiteSpace: "nowrap" }}>お客様の名前で預かれる</small></th>}<th style={t.th}></th></tr></thead>
                  <tbody>{c.items.map((it, ii) => (
                    <>
                      <tr key={ii} style={{ opacity: it.on ? 1 : 0.55 }} data-menu-row="1">
                        <td style={t.td} data-cell="on"><input type="checkbox" checked={it.on} aria-label={`${it.n} を出す`} onChange={(e) => up((s) => { s.menu[ci].items[ii].on = e.target.checked; })} /></td>
                        <td style={t.td} data-cell="n" data-setup-field={`menu:${ci}:${ii}:n`}><Text value={it.n} onChange={(v) => up((s) => { s.menu[ci].items[ii].n = v; })} width="100%" ariaLabel="商品名" /></td>
                        <td style={t.td} data-cell="p" data-setup-field={`menu:${ci}:${ii}:p`}><Money value={it.p} pre integer min={0} onChange={(n) => up((s) => { s.menu[ci].items[ii].p = n; })} width={104} /></td>
                        <td style={t.td} data-cell="b" data-setup-field={`menu:${ci}:${ii}:b`}><span className="nox-backcell"><Money value={it.b} pre={it.bt !== "pct"} unit={it.bt === "pct" ? "%" : undefined} integer min={0} max={it.bt === "pct" ? 100 : undefined} onChange={(n) => up((s) => { s.menu[ci].items[ii].b = n; })} width={104} />
                          <span className="nox-mini2" role="radiogroup" aria-label="バックの単位">{([["yen", "円"], ["pct", "%"]] as const).map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={(it.bt ?? "yen") === v} className={(it.bt ?? "yen") === v ? "on" : ""} onClick={() => up((s) => { s.menu[ci].items[ii].bt = v; })}>{l}</button>)}</span></span></td>
                        {isBottleCat(c) && <td style={{ ...t.td, textAlign: "center" }} data-cell="keep"><input type="checkbox" checked={it.keep} aria-label="ボトルキープ可" onChange={(e) => up((s) => { s.menu[ci].items[ii].keep = e.target.checked; })} /></td>}
                        <td style={t.td} data-cell="act"><span className="nox-rowacts"><button type="button" className="nox-linkbtn" aria-pressed={it.byKind} onClick={() => up((s) => { const x = s.menu[ci].items[ii]; x.byKind = !x.byKind; if (!x.byKind) { x.bj = null; x.bf = null; } })}>区分ごと</button><button type="button" className="nox-linkbtn" aria-label="この商品を削除" onClick={() => up((s) => { s.menu[ci].items.splice(ii, 1); })}>削除</button></span></td>
                      </tr>
                      {it.byKind && <tr key={`${ii}k`} style={{ background: "var(--bg)" }} data-menu-kindrow="1"><td style={t.td}></td><td style={{ ...t.td, color: "var(--sub)" }}>　↳ 場内指名／フリーのとき{it.bt === "pct" ? "（%）" : ""}</td>{/* ★便 A M-69 ③: 「（円）」は外す（欄に ¥ が付く） */}
                        <td style={t.td} colSpan={isBottleCat(c) ? 4 : 3}><span style={{ display: "inline-flex", gap: 10, flexWrap: "wrap" }}><span>場内 <Money value={it.bj ?? kindVal(it, S.kindRate.jo)} pre={it.bt !== "pct"} unit={it.bt === "pct" ? "%" : undefined} onChange={(n) => up((s) => { s.menu[ci].items[ii].bj = n; })} width={104} /></span><span>フリー <Money value={it.bf ?? kindVal(it, S.kindRate.free)} pre={it.bt !== "pct"} unit={it.bt === "pct" ? "%" : undefined} onChange={(n) => up((s) => { s.menu[ci].items[ii].bf = n; })} width={104} /></span></span></td></tr>}
                    </>))}</tbody></table></div>
                <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { s.menu[ci].items.push({ n: "", p: 0, b: 0, keep: false, on: true, byKind: false, bj: null, bf: null, bt: "yen" }); })}>＋ {c.cat}に商品を追加</button></div>
              </>)}
            </div>))}
          <div className="nox-actions" style={{ marginTop: 10 }}><input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="新しいカテゴリ名" style={{ ...input, maxWidth: 260 }} aria-label="新しいカテゴリ名" /><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { const nm = newCat.trim(); if (!nm) return; up((s) => { s.menu.push({ cat: nm, on: true, items: [{ n: "", p: 0, b: 0, keep: false, on: true, byKind: false, bj: null, bf: null, bt: "yen" }] }); }); setNewCat(""); }}>＋ カテゴリを追加</button></div>
          <p style={note}>{counts.products > 0 && "既存の商品があるときは投入しません。"}ボトルキープ可の商品はボトルとして登録します（お客様の名前で預かれる）。</p>
        </section></>
      )}

      {/* ── 5 キャスト待遇 ── */}
      {S.step === 4 && (() => { const p = S.pay, b = S.back, pr = S.payroll; const axes: [keyof V5State["normaAxes"], string, string, string, string][] = [["days", "出勤日数", "不足 1 日ごと", "円／日", "日／月"], ["hon", "本指名", "不足 1 件ごと", "円／件", "件／月"], ["dohan", "同伴", "不足 1 回ごと", "円／回", "回／月"], ["sales", "売上", "不足 1 万円ごと", "円／1 万円", "円／月"]]; return (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="1"><h2>キャスト待遇</h2><HelpScreenBtn /></div><p>使う仕組みを選び、選んだものだけ数字を入れます。細かい所はあとで 設定 › 待遇プラン から。</p><HelpSetupStepLink step={5} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>時給</h3>
          <div style={grid(180)}>
            <Field label="基本時給（在籍）"><Money value={p.base} unit="円／時" pre onChange={(n) => up((s) => { s.pay.base = n; })} /></Field>
          </div>
          {/* ★c12（相談役 12/2 17:47・決めの問い 1〜7 は推奨どおり）: 体験入店はありますか？＝ある／ない／あとで決める（最初の答えは業態から＝バー・ホストクラブは ない）。
              ある の時だけ 時給（空欄で始める）・日数・体入中のバック を聞く。本採用のプランは聞かない。注意の字は赤（var(--bad)）・金は使わない。
              やり直しの店（setup_done 済み）は書かない＝今の店の値と行き先の 1 行だけ（決めの問い 5） */}
          {(() => { const ta = trialAnsOf(S); const noWage = trialWagePatchOf(S).trial_wage === undefined; const cur = store.current.trial; return (
          <div data-setup-trial-ans={store.setupDone ? "redo" : ta}>
            <h3 style={h3}>体験入店はありますか？</h3>
            {store.setupDone ? (<>
              <p style={{ ...note, color: "var(--ink)" }} data-setup-trial-redo="1">今の店の体入の条件：{cur ? `時給 ${cur.wage === null ? "未設定" : `¥${yen(cur.wage)}`}・日数 ${cur.days} 日・体入中のバック ${cur.back === "none" ? "なし" : "本採用と同じ"}` : "—"}</p>
              <p style={note}>{TRIAL_REDO_NOTE}</p>
            </>) : (<>
              <SegSelect value={ta} onChange={(v) => up((s) => { s.pay.trialAns = v === "no" || v === "later" ? v : "yes"; })} options={TRIAL_ANS_OPTIONS} ariaLabel="体験入店はありますか？" />
              {ta === "yes" ? (<>
                <div style={{ ...grid(180), marginTop: 10 }}>
                  <span data-setup-field="pay:trial" style={{ display: "contents" }}><Field label="体入の時給"><UnitInput value={p.trial == null ? "" : String(p.trial)} type="text" inputMode="numeric" pre="¥" unit="／時" placeholder="未設定" width={164} ariaLabel="体入の時給"
                    onChange={(v) => { const d = String(v).replace(/[^0-9]/g, "").slice(0, 6); up((s) => { s.pay.trial = d === "" ? null : Math.min(100000, Number(d)); }); }} /></Field></span>
                  <Field label="体入の日数（出勤日数）"><Money value={p.trialDays} unit="日" integer min={1} max={90} onChange={(n) => up((s) => { s.pay.trialDays = n; })} width={70} /></Field>
                </div>
                <div style={{ marginTop: 10 }}><span style={t.fieldLabel}>体入中のバック</span>
                  <div style={{ marginTop: 4 }}><SegSelect value={p.trialBack === "none" ? "none" : "same"} onChange={(v) => up((s) => { s.pay.trialBack = v === "none" ? "none" : "same"; })} options={TRIAL_BACK_OPTIONS} ariaLabel="体入中のバック" /></div></div>
                <p style={note}>{TRIAL_PLAN_NOTE}</p>
                {noWage && <p style={{ ...note, color: "var(--bad)" }} data-setup-trial-wage-empty="1">{TRIAL_WAGE_EMPTY_NOTE}</p>}
              </>) : ta === "no" ? <p style={note} data-setup-trial-no="1">{TRIAL_NO_NOTE}</p>
                : <p style={{ ...note, color: "var(--bad)" }} data-setup-trial-later="1">{TRIAL_LATER_NOTE}</p>}
            </>)}
          </div>); })()}
          <h3 style={h3}>バック</h3>
          <p style={lead}>指名・同伴は 1 本（1 回）あたりの額。ドリンク・ボトルは値段に対する率の既定です。商品ごとに「円」か「%」をメニューで選べます。</p>
          <Opt title="ドリンクの本数バック" sub="ON＝キャストドリンク 1 杯ごとに下の率で返す。OFF＝本数では返さず、ドリンクの売上を売上小計に含めて指名率・スライドで返す（「誰のドリンクか」はレジに出ません）。"><OnOff on={S.drinkBack} onChange={(v) => up((s) => { s.drinkBack = v; })} label="ドリンクの本数バック" /></Opt>
          <div style={{ ...grid(160), marginTop: 8 }}>
            <Field label="本指名"><Money value={b.hon} unit="円／本" pre onChange={(n) => up((s) => { s.back.hon = n; })} /></Field>
            <Field label="場内指名"><Money value={b.jo} unit="円／本" pre onChange={(n) => up((s) => { s.back.jo = n; })} /></Field>
            <Field label="同伴"><Money value={b.dohan} unit="円／本" pre onChange={(n) => up((s) => { s.back.dohan = n; })} /></Field>
            {S.drinkBack ? <Field label="キャストドリンク"><Money value={b.drink} unit="%" onChange={(n) => up((s) => { s.back.drink = n; })} width={70} /></Field> : <div><span style={t.fieldLabel}>キャストドリンク</span><br /><span style={note}>本数バックは OFF</span></div>}
            <Field label="ボトル・シャンパン"><Money value={b.bottle} unit="%" onChange={(n) => up((s) => { s.back.bottle = n; })} width={70} /></Field>
          </div>
          <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { setS((s) => ({ ...rebuildBack(s), dirty: true })); touched.current = true; /* ★413 */ setSaved("メニューのバックを入れ直しました"); }}>この率でメニューのバックを入れ直す</button></div>
          <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>指名の区分ごとの割合（%）</span>
            <div style={{ ...grid(140), marginTop: 4 }} data-setup-field="kindRate">
              <Field label="本指名"><Money value={S.kindRate.hon} unit="%" onChange={(n) => up((s) => { s.kindRate.hon = n; })} width={70} /></Field>
              <Field label="場内指名"><Money value={S.kindRate.jo} unit="%" onChange={(n) => up((s) => { s.kindRate.jo = n; })} width={70} /></Field>
              <Field label="フリー（指名なし）"><Money value={S.kindRate.free} unit="%" onChange={(n) => up((s) => { s.kindRate.free = n; })} width={70} /></Field>
            </div></div>
          <p style={{ ...note, fontSize: 14, color: "var(--ink)", lineHeight: 1.7 }} data-no-effect-note="setup-kind-rate"><b>バックが % の商品には、今は使っていません。</b>% の商品のバックは「単価 × 商品の率」です（「区分ごと」に入れた率も使いません）</p>{/* ★PIN の回数の便（相談役 12/26 13:15） のエ: 効かない設定の便の注と同じ向き。円の商品は、保存の時にこの割合で場内・フリーの額（unit4）を作る＝効いている */}
          <p style={{ ...note, fontSize: 14 }}>バックが円の商品は、この割合で場内・フリーの額を作ります。例：1,000 円・本指名 100／場内 50／フリー 30 → 本指名 1,000 円・場内 500 円・フリー 300 円。商品ごとに違う店は、メニューの行の「区分ごと」で額を入れます。</p>
          <h3 style={h3}>時給スライド</h3>
          <p style={lead}>時給を決めるスライドは 1 つだけ選びます。</p>
          <SegSelect value={p.slide} onChange={(v) => up((s) => { s.pay.slide = v as V5State["pay"]["slide"]; s.slideTiers = slideTiersFor(s.pay.slide); })} options={[["sales", "売上スライド"], ["point", "ポイントスライド"], ["rate", "報酬率スライド"], ["none", "使用しない"]] as const} ariaLabel="時給スライド" wrap />
          {p.slide === "rate" && <p style={note}>{/* ★2026-11-20（相談役 ③）: 「（税・サービス料前・割引前）」を外した＝売上小計の範囲の設定（計算はどこからも読んでいない）を前提にした書き方だった */}報酬率＝決定した報酬（時給分）÷売上小計。率が低いほど店の取り分が多いので、低い率の段ほど時給を上げる形で入れます。{later("段の写像は待遇プランで")}</p>}
          {p.slide === "rate" && <p style={{ ...note, color: "var(--champ)", fontWeight: 700 }} data-setup-rate-later="1">{RATE_SLIDE_TIERS_LATER}（初期設定では報酬の軸だけを保存します）。段を入れる場所：<a href={PAY_RATE_TIERS_HREF} target="_blank" rel="noreferrer" className="nox-link">待遇プラン → スライド・ポイント → 報酬率の段</a></p>}{/* ★2026-11-17（相談役 2）→★夜（Y3b）: 行き先 */}
          {p.slide !== "none" && (<>
            <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>判定の単位</span><SegSelect value={S.slidePeriod} onChange={(v) => up((s) => { s.slidePeriod = v as "month" | "half"; })} options={[["month", "月単位（前月の実績で今月の時給）"], ["half", "半月単位（前の半月の実績で次の半月）"]] as const} ariaLabel="判定の単位" wrap /></div>
            {p.slide === "rate"
              ? <p style={note} data-setup-rate-not-applied="1">判定は「期」ごと。{PAY_RATE_NOT_APPLIED_NOTE}。</p>/* ★263（Agoora 2026-11-29 の決め 8）: 報酬率スライドのときは「提案として出て店が適用／除外します」と言わない（その画面が無い） */
              : <p style={note} data-setup-slide-auto="1">判定は「期」ごと。前の期の実績で、次の期の時給が自動で決まります（給与の画面で店が適用を選ぶ操作はありません）。</p>/* ★263-3（決めの問い 263-3＝はい・2026-11-29）: 売上・ポイントのスライドは前の期の実績で次の期の時給が自動で決まる（初期設定は slide_apply "next"）＝「要対応に提案として出て店が適用／除外」と言わない */}
            <div style={{ display: "grid", gap: 6, marginTop: 6 }}>{S.slideTiers.map((tr, i) => (
              <div key={i} className="nox-tierrow" data-slide-tier={i}>{/* ★便 M5b M-53: 1 段 1 行＝n段｜しきい値［単位］→ 時給［¥］｜削除（右端）。しきい値の単位＝売上スライド＝売上（¥）・ポイント＝pt・報酬率＝% */}<span className="n">{i + 1}段</span><Money value={tr[0]} unit={p.slide === "point" ? "pt" : p.slide === "rate" ? "%" : undefined} pre={p.slide === "sales"} onChange={(n) => up((s) => { s.slideTiers[i][0] = n; })} width={p.slide === "sales" ? 110 : 70} /><span className="u">→ 時給</span><Money value={tr[1]} unit="円" pre onChange={(n) => up((s) => { s.slideTiers[i][1] = n; })} width={80} />
                {S.slideTiers.length > 1 ? <button type="button" className="del" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { s.slideTiers.splice(i, 1); })}>削除</button> : <span className="del" />}</div>))}</div>
            {S.slideTiers.length < 10 && <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { const last = s.slideTiers[s.slideTiers.length - 1] ?? [0, s.pay.base]; s.slideTiers.push([Math.round(last[0] * 1.25), last[1] + 500]); })}>＋ 段を追加（最大 10）</button></div>}
          </>)}
          {p.slide === "point" && (<>
            <h3 style={h3}>ポイントの付け方</h3><p style={lead}>本指名・同伴などに pt を付け、期間の合計で時給を決めます。</p>
            <div style={grid(150)}>
              <Field label="本指名 1 本"><Money value={S.pt.hon} unit="pt" step={0.5} onChange={(n) => up((s) => { s.pt.hon = n; })} width={70} /></Field>
              <Field label="場内指名 1 本"><Money value={S.pt.jo} unit="pt" step={0.5} onChange={(n) => up((s) => { s.pt.jo = n; })} width={70} /></Field>
              <Field label="同伴 1 件"><Money value={S.pt.dohan} unit="pt" step={0.5} onChange={(n) => up((s) => { s.pt.dohan = n; })} width={70} /></Field>
              <Field label="指名売上 1pt あたり"><Money value={S.pt.salesPer} unit="円" pre onChange={(n) => up((s) => { s.pt.salesPer = n; })} /></Field>
            </div>
          </>)}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}><h3 style={{ ...h3, margin: 0 }}>ノルマ</h3><OnOff on={p.norma} onChange={(v) => up((s) => { s.pay.norma = v; })} label="ノルマ" /></div>
          {p.norma && (<>
            <LegalPayCutNotice />
            <p style={lead}>使う軸だけ ON にして、目標と未達のときの減額（罰金）を入れます。目標は店の既定です（プランやキャストごとに変えられます）。</p>
            {axes.map(([k, nm, perL, perU, goalU]) => { const on = S.normaAxes[k]; const pn = S.normaPen[k]; return (
              <Opt key={k} title={nm} dimmed={!on} sub={on ? <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}><span>目標</span><Money value={S.normaGoal[k]} unit={goalU} pre={k === "sales"} onChange={(n) => up((s) => { s.normaGoal[k] = n; })} /><span>未達のとき</span>
                <SegSelect value={pn.m} onChange={(v) => up((s) => { s.normaPen[k].m = v as "per" | "flat"; })} options={[["per", perL], ["flat", "定額"]] as const} ariaLabel={`${nm}の減額の方式`} /><Money value={pn.a} unit={pn.m === "per" ? perU : "円"} pre onChange={(n) => up((s) => { s.normaPen[k].a = n; })} width={pn.m === "per" && k === "sales" ? 120 : 90} />{/* ★2026-11-22（相談役 14:10 の 2）: 「円／1 万円」は単位の箱が広い＝欄を 120 に（額が隠れていた） */}</span> : undefined}>
                <OnOff on={on} onChange={(v) => up((s) => { s.normaAxes[k] = v; })} label={nm} /></Opt>); })}
            <p className="nox-alert" style={{ fontSize: 12, margin: "8px 0 0" }}>未達の減額は自動では引きません。給与の「要対応」に提案として出て、店が適用／除外を決めてから確定します。業務委託のキャストは契約書に根拠があることが前提。雇用のキャストは就業規則に根拠があり、労働基準法 91 条の上限内で。</p>
          </>)}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 14 }}><h3 style={{ ...h3, margin: 0 }}>達成ボーナス</h3><OnOff on={p.bonus} onChange={(v) => up((s) => { s.pay.bonus = v; })} label="達成ボーナス" /></div>
          {p.bonus && <div style={{ marginTop: 6 }}><span style={t.fieldLabel}>段を複数作ったとき</span><SegSelect value={S.bonusMode} onChange={(v) => up((s) => { s.bonusMode = v as "max" | "sum"; })} options={[["max", "届いた一番上の段だけ"], ["sum", "届いた段をすべて合計"]] as const} ariaLabel="段を複数作ったとき" wrap /></div>}
          <h3 style={h3}>売上の数え方（1 卓に指名が複数いるとき）</h3>
          <p style={lead}>売上スライド・ノルマ・ランキング・売上歩合のすべてに使います。</p>
          <SegSelect value={S.salesSplit} onChange={(v) => up((s) => { s.salesSplit = v as "prorate" | "equal"; })} options={[["prorate", "分配率で分ける（本指名どうしで等分・伝票ごとに変更可）"], ["equal", "指名した全員で等分（場内も含む）"]] as const} ariaLabel="売上の数え方" wrap />
          <p style={note}>例：売上 ¥60,000・本指名 A さん＋場内 B さん → 分配率＝A ¥60,000・B ¥0（レジで率を変えれば変わる）／全員で等分＝A・B とも ¥30,000。</p>
          <h3 style={h3}>給与の締め・支払い</h3>
          <div style={grid(200)}>
            <div><span style={t.fieldLabel}>給与の期間</span><br /><SegSelect value={pr.period} onChange={(v) => up((s) => { s.payroll.period = v as "month" | "half" | "daily"; })} options={[["month", "月ごと"], ["half", "半月ごと"], ["daily", "日ごと（日払いの店）"]] as const} ariaLabel="給与の期間" wrap /></div>
            <Field label="締め日"><span style={{ display: "block", padding: "10px 0", fontSize: 14 }} data-close-day-fixed="1">月末（固定）</span></Field>{/* ★裁定334（2026-11-12 相談役）: 締め日は月末固定＝選択と保存を外す */}
            <Field label="支払日（翌月）"><Money value={pr.payday} unit="日" integer min={1} max={31} onChange={(n) => up((s) => { s.payroll.payday = n; })} width={70} /></Field>
          </div>
          {/* ★決め 8（#182・Agoora 2026-11-28）: 店の「源泉区分の既定」の 2 択は外した（どこも読まない設定＝新しい店に鍵を書かない）。区分は人ごと（契約区分から既定で入る） */}
          <Opt title="源泉徴収の区分" sub="委託キャストは「ホステス等」（10.21%・5,000 円×計算期間の日数を控除）、委託スタッフは「対象外」で計算します。雇用（社員・アルバイト）は「給与」＝NOX は税額を計算せず、社会保険料・源泉所得税・住民税を入れた分だけ差し引きます。人ごとの区分は、登録した後にキャストの詳細と、スタッフの編集（働き方）で変えられます。"><span data-setup-wht-note="1" /></Opt>
          {/* ★2026-11-28（仮 0250 に付ける直し・案 A）: 済んだ店のやり直しは途中払いを書かない（lib/nox/setup/v5.ts の buildV5Plan）＝入切を出さず、今の値のままの文を出す。新しい店は今までどおり入切 */}
          <Opt title="前払（仮払）" sub={`その日に現金で先に渡し、月の給与から差し引きます。${mig0291On() ? "源泉は渡す時に引き、月末の給与で精算します。" : "源泉はその場では引きません。"}${store.setupDone ? "設定済みの店は今の値のままです（変えるときは 店舗設定 › 給与 ›「途中払い」）。" : ""}`}>{store.setupDone ? <span data-setup-midpay-kept="1" /> : <OnOff on={pr.advance} onChange={(v) => up((s) => { s.payroll.advance = v; })} label="前払" />}</Opt>
          <Opt title="日次精算（日払いの店だけ）" dimmed={pr.period !== "daily"} sub="委託契約で報酬の計算期間を日ごとにし、その日に確定して後から再計算しない店だけ使えます（源泉は 1 日分＝5,000 円控除）。判断の基準は精算のやり方ではなく委託契約の計算期間です（税理士の確認による）。"><OnOff on={pr.period === "daily" && pr.settle} onChange={(v) => up((s) => { s.payroll.settle = v; })} label="日次精算" /></Opt>
          <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>送り（キャストを送る費用の扱い）</span><SegSelect value={pr.okuriMode} onChange={(v) => up((s) => { s.payroll.okuriMode = v as V5State["payroll"]["okuriMode"]; })} options={[["fixed", "定額を給与から引く（店のドライバー）"], ["actual", "タクシー代を店が立て替えて給与から引く"], ["store", "店負担（引かない）"], ["none", "送りなし"]] as const} ariaLabel="送り" wrap /></div>
          {pr.okuriMode === "fixed" && <div style={{ ...grid(160), marginTop: 8 }}>
            <Field label="近距離（1 回）"><Money value={pr.okuriTiers[0]} unit="円" pre onChange={(n) => up((s) => { s.payroll.okuriTiers[0] = n; })} width={90} /></Field>
            <Field label="中距離（1 回）"><Money value={pr.okuriTiers[1]} unit="円" pre onChange={(n) => up((s) => { s.payroll.okuriTiers[1] = n; })} width={90} /></Field>
            <Field label="遠距離（1 回）"><Money value={pr.okuriTiers[2]} unit="円" pre onChange={(n) => up((s) => { s.payroll.okuriTiers[2] = n; })} width={90} /></Field></div>}
          {pr.okuriMode === "fixed" && <div style={{ marginTop: 8 }} data-setup-okuri-flat="1" data-setup-field="payroll:okuriFlat">{/* ★2026-11-16（Agoora 確定 ■6-1）: 定額の店＝本人の退勤と店の端末の送りの記録額（区分を見ない経路）を聞く・最初は空・入れないと先へ進めない（聞いていない 1000 を書かない） */}
            <Field label={<>{OKURI_FLAT_BASE_LABEL}<HelpQ spot="setup.okuri_base">{OKURI_FLAT_BASE_NOTE}</HelpQ></>} /* ★r3 版 7（69 の残り イ）: 呼び名＋ⓘ */><UnitInput value={pr.okuriFlatBase == null ? "" : String(pr.okuriFlatBase)} type="text" inputMode="numeric" pre="¥" width={124} ariaLabel={OKURI_FLAT_BASE_LABEL} invalid={okuriFlatBaseMissingOf(S)}
              onChange={(v) => { const d = String(v).replace(/[^0-9]/g, "").slice(0, 5); up((s) => { s.payroll.okuriFlatBase = d === "" ? null : Number(d); }); }} /></Field>
            {okuriFlatBaseMissingOf(S) && <p style={{ ...note, color: "var(--bad)" }} data-setup-okuri-flat-required="1">{/* ★M2-2: 入力の不足は赤 */}{OKURI_FLAT_BASE_REQUIRED}（入れると「次へ」が押せます）</p>}</div>}
          {pr.okuriMode === "actual" && <div style={{ marginTop: 8 }}><Field label="送りの基本額（1 回）"><Money value={pr.okuri} unit="円" pre onChange={(n) => up((s) => { s.payroll.okuri = n; })} width={90} /></Field></div>}
          <div style={{ ...grid(160), marginTop: 8 }} data-setup-penalty="1">{/* ★便 D 裁定455-3（2026-11-05）: 遅刻控除／当欠控除の額＝settlement_presets late／absent（勤怠の修正で遅刻／当欠を付けると自動で精算調整に登録・空欄＝0＝登録しない） */}
            <Field label="遅刻控除（1 回・委託）"><Money value={pr.lateAmt ?? 0} unit="円" pre onChange={(n) => up((s) => { s.payroll.lateAmt = n; })} width={90} /></Field>
            <Field label="当欠控除（1 回・委託）"><Money value={pr.absentAmt ?? 0} unit="円" pre onChange={(n) => up((s) => { s.payroll.absentAmt = n; })} width={90} /></Field></div>
          <p style={note}>遅刻控除・当欠控除は勤怠で遅刻／当欠を付けたときに自動で精算調整に入ります（0 円なら入りません）。ほかの精算調整は「控除・送り」であとから設定できます。源泉は精算調整やノルマ未達を引く前の額で計算し、整数で丸めます。</p>
          <h3 style={h3}>キャストのマイページに出すもの</h3>
          <p style={lead}>キャストが自分のスマホで見る画面です。打刻とシフト希望はいつも出ます。</p>
          <Opt title="給与明細" sub="確定した給与をどこまで見せるか。"><SegSelect value={pr.mypage} onChange={(v) => up((s) => { s.payroll.mypage = v as "none" | "net" | "full"; })} options={[["none", "出さない"], ["net", "手取りと期間だけ"], ["full", "明細まで"]] as const} ariaLabel="給与明細" /></Opt>
          <Opt title="ランキング" sub={<>売上・指名の順位。金額は出しません。{S.mine.rank && <div style={{ marginTop: 6 }}><SegSelect value={S.mine.rankOthers} onChange={(v) => up((s) => { s.mine.rankOthers = v as "self" | "top"; })} options={[["self", "自分の順位だけ"], ["top", "上位の名前も出す"]] as const} ariaLabel="ランキングの出し方" /></div>}</>}><OnOff on={S.mine.rank} onChange={(v) => up((s) => { s.mine.rank = v; })} label="ランキング" /></Opt>
          <Opt title="ドリンクの申告" sub="キャストが自分でドリンクを申告し、店が承認すると給与に入ります。レジで注文を入れる店は不要。"><OnOff on={S.mine.drink} onChange={(v) => up((s) => { s.mine.drink = v; })} label="ドリンクの申告" /></Opt>
          <Opt title="打刻の修正申請" sub="出退勤の押し忘れを本人が申請できます（店の承認後に反映）。"><OnOff on={S.mine.fix} onChange={(v) => up((s) => { s.mine.fix = v; })} label="打刻の修正申請" /></Opt>
          <Opt title="指名・同伴の予約申請" sub="担当のお客様の予約を申請し、店の承認で予約になります。"><OnOff on={S.mine.resv} onChange={(v) => up((s) => { s.mine.resv = v; })} label="指名・同伴の予約申請" /></Opt>
        </section></>); })()}

      {/* ── 6 スタッフ ── */}
      {S.step === 5 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>スタッフ</h2><HelpScreenBtn /></div><p>店長・ホール・キッチンなど、キャスト以外で働く人です。ログイン ID と初期パスワードは完了画面に出すので、本人に渡してください（あとからスタッフ管理で、本人がパスワードを決める招待リンクも出せます）。</p><HelpSetupStepLink step={6} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>スタッフの登録</h3>
          {S.staff.map((st, i) => (
            <div key={i} style={{ ...t.card, padding: 10, marginBottom: 8, ...grid(150) }} data-staff-row={i}>
              <Field label="名前"><Text value={st.n} onChange={(v) => up((s) => { s.staff[i].n = v; })} placeholder="例：佐藤 健一" width="100%" ariaLabel="名前" /></Field>
              <Field label="職種"><SegSelect value={st.role} onChange={(v) => up((s) => { s.staff[i].role = v; })} options={["店長", "ホール", "キッチン", "送りドライバー", "その他"].map((r) => [r, r] as const)} ariaLabel="職種" wrap /></Field>{/* ★M-82 */}
              <Field label="権限"><SegSelect value={st.perm} onChange={(v) => up((s) => { s.staff[i].perm = v as "manager" | "staff"; })} options={[["manager", "店長（取消・割引・締め解除まで）"], ["staff", "スタッフ"]] as const} ariaLabel="権限" wrap /></Field>
              {st.perm === "staff" ? <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 48, alignSelf: "end" }}><input type="checkbox" checked={st.shiftOk} onChange={(e) => up((s) => { s.staff[i].shiftOk = e.target.checked; })} style={{ width: 22, height: 22 }} /><span>シフトを組める</span></label> : <div />}
              <Field label="雇用形態"><SegSelect value={st.kind} onChange={(v) => up((s) => { s.staff[i].kind = v; s.staff[i].basis = setupPayBasisForKindOf(v, s.staff[i].basis); })} options={["正社員", "契約社員", "アルバイト", "業務委託"].map((r) => [r, r] as const)} ariaLabel="雇用形態" wrap /></Field>{/* ★M-82 */}
              <Field label="給与"><SegSelect value={st.basis} onChange={(v) => up((s) => { s.staff[i].basis = v; })} options={setupPayBasisOptsOf(st.kind)} ariaLabel="給与" />{/* ★#102: 雇用形態で絞る（staff-board と同じ組） */}</Field>
              <Field label="金額"><Money value={st.amt} unit="円" pre onChange={(n) => up((s) => { s.staff[i].amt = n; })} /></Field>
              <Field label={<>PIN（4〜6 桁）</>}><Text value={st.pin} onChange={(v) => up((s) => { s.staff[i].pin = v.replace(/\D/g, "").slice(0, 6); })} placeholder="空なら自動" width={110} ariaLabel="PIN" /></Field>
              <div className="nox-actions" style={{ alignSelf: "end" }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} aria-label="この行を削除" onClick={() => up((s) => { s.staff.splice(i, 1); })}>削除</button></div>
              {setupPayBasisMismatchTextOf(st.kind, st.basis) && <div style={{ gridColumn: "1 / -1" }} data-setup-paykind-mismatch={i}><Message kind="error">{setupPayBasisMismatchTextOf(st.kind, st.basis)}</Message></div>}{/* ★#102 版 2（B2）: 前の下書きの合わない組＝行の下に赤の 1 行（保存は送らず「後で」へ＝v5.ts の計画のまま） */}
            </div>))}
          <div className="nox-actions"><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { s.staff.push({ n: "", role: "ホール", perm: "staff", shiftOk: false, kind: "アルバイト", basis: "時給", amt: 1500, pin: "" }); })}>＋ スタッフを追加</button></div>
          <p style={note}>名前が空の行は登録されません。スタッフがいないお店は空のままで大丈夫です。メールアドレスや電話は、あとでスタッフ管理から入れます。「シフトを組める」スタッフは店長と同じシフトの操作ができます。業務委託のスタッフは源泉の既定が「対象外」です。初回のログインは、完了画面に出るログイン ID と初期パスワードで。</p>
        </section></>
      )}

      {/* ── 7 シフト・勤怠 ── */}
      {S.step === 6 && (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="1"><h2>シフト・勤怠</h2><HelpScreenBtn /></div><p>シフトの集め方と、打刻のルールです。</p><HelpSetupStepLink step={7} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>シフトの集め方</h3>
          <SegSelect value={S.shift.mode} onChange={(v) => up((s) => { s.shift.mode = v as "want" | "off" | "store"; })} options={[["want", "出たい日を出してもらう（シフト希望）"], ["off", "休みだけ出してもらう（休み希望のみ）"], ["store", "店が決めて本人に通知する"]] as const} ariaLabel="シフトの集め方" wrap />
          <p style={note}>{({ off: "休みを出していない日は「出られる日」として、シフト配置の候補になります。", want: "出たい日と時間を出してもらい、店が承認してシフトにします。", store: "店が配置した時点で確定し、本人に通知します。希望は集めません。" } as const)[S.shift.mode]}</p>
          <p style={note}>店が配置したシフトは既定で「確定」です。確定後に足した分も本人に通知されます。定休日には配置できません（臨時営業を入れたときだけ）。</p>
          {S.shift.mode !== "store" && <div style={{ ...grid(180), marginTop: 8 }}>
            <Field label="休みの希望の締切（出勤日の何日前）"><Money value={S.shift.due} unit="日前" integer min={0} max={60} onChange={(n) => up((s) => { s.shift.due = n; })} width={90} /></Field>{/* ★裁定589-e・590 Q1（12/7 夜・R2a）: 出勤日の N 日前 21:00（時刻は店舗設定で変える）・出勤の希望は当日まで出せる */}
            <Field label="送り返した時間の自動確定"><Money value={S.shift.auto} unit="時間後" integer min={0} max={168} onChange={(n) => up((s) => { s.shift.auto = n; })} width={90} /></Field></div>}{/* ★便 A M-69 ①: 3 桁が収まる幅（2 つとも同じ型） */}
          {S.shift.mode !== "store" && <p style={note}>休みの希望は締切（出勤日の {S.shift.due} 日前 21:00）までに出してもらいます。出勤の希望は当日まで出せます。期間を作る必要はありません。</p>}{/* ★裁定589-d（12/7 夜・R2a）: 最初のシフト期間（開始日・終了日・募集を始める）は外した */}
          <h3 style={h3}>曜日別の必要人数</h3>
          <p style={lead}>シフト作成で「足りない日」を出すのに使います。定休日は 0 になります。時間帯ごと（30 分刻み）に分けるのはシフト画面であとから。</p>
          <div className="nox-setup-need7" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 6 }}>{WD.map((w, i) => { const hol = shop.holidays.includes(w); return <label key={w} style={{ textAlign: "center", display: "block" }}><span style={{ ...t.fieldLabel, ...(hol ? { color: "var(--bad)" } : {}) }} data-setup-need-dow={i} data-setup-need-closed={hol ? "1" : "0"}>{w}{hol ? <span style={{ fontSize: 10, marginLeft: 2 }}>定休</span> : null}</span><br />{hol ? <UnitInput value={0} type="number" unit="人" width="100%" ariaLabel={`${w}の必要人数（定休日）`} onChange={() => undefined} disabled /> : <UnitInput value={S.shift.need[i]} type="number" min={0} unit="人" width="100%" ariaLabel={`${w}の必要人数`} onChange={(v) => up((s) => { s.shift.need[i] = Math.max(0, Number(v || 0)); })} />}</label>; })}</div>{/* ★便 A M-69 ②: 単位「人」（「日前」「時間後」と同じ添字） */}
          <h3 style={h3}>打刻</h3>
          <div data-setup-field="punch:how"><span style={t.fieldLabel}>打刻できる場所</span><SegSelect value={S.punch.how} onChange={(v) => { const ng = methodFirstOf(v); setMethodFirst(ng); if (!ng) up((s) => { s.punch.how = v as V5State["punch"]["how"]; }); /* ★0367: 「店の端末のみ」の店では選ばせない */ }} options={mig0197On() ? punchSetupOptionsOf() : ([["device", "店の端末だけ"], ["any", "本人のスマホからも"]] as const)} ariaLabel="打刻できる場所" wrap />{/* ★便 E（0197 用＝裁定455 の 4）: 3 択目「打刻しない（店が勤怠を付ける）」 */}
          {S.punch.how === "store" && <p style={note} data-setup-punch-store="1">{PUNCH_CHOICE_NOTE.store}</p>}
          {S.punch.how === "self_only" && <p style={note} data-setup-punch-self-only="1">{PUNCH_CHOICE4_NOTE.self_only}</p>}
          {methodFirstShown && <p role="alert" data-punch-method-first="setup" style={{ margin: "8px 0 0", fontSize: 14, fontWeight: 700, color: "var(--bad)", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>{PUNCH_METHOD_FIRST_TEXT}<a href="/master/store-profile?tab=shift&at=punch-rules" target="_blank" rel="noopener" style={{ ...t.btnGhost, ...t.btnSm, minHeight: 44, display: "inline-flex", alignItems: "center", textDecoration: "none" }} data-setup-punch-method="1">判定方法を選ぶ</a></p>}</div>{/* ★0367（紙の 1）: 別の窓で開く＝ここの入力は残る */}
          {(S.punch.how === "any" || S.punch.how === "self_only") && <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>条件に合わないとき</span><SegSelect value={S.punch.judge} onChange={(v) => up((s) => { s.punch.judge = v as "soft" | "hard"; })} options={[["hard", "打刻させない"], ["soft", "打刻して記録だけ残す"]] as const} ariaLabel="条件に合わないとき" />{S.punch.judge === "hard" && <p style={note} data-setup-punch-hard="1">「打刻させない」は、店の位置か Wi-Fi を 店舗設定 › シフトと打刻 › 打刻の設定 で登録してから切り替えます（初期設定では「記録だけ残す」で始めます）</p>}</div>}
          {/* ★M-143（2026-11-10）: 「出勤していない人はレジを使えない」（duty_gate）は撤去＝裁定472 で例外が廃止（レジは常に出勤中だけ） */}
          <LegalNotice k="a" style={{ margin: "8px 0 0" }} />
          <div style={{ marginTop: 8 }}><span style={t.fieldLabel}>勤務時間の丸め</span><SegSelect value={String(S.punch.round)} onChange={(v) => up((s) => { s.punch.round = Number(v) as V5State["punch"]["round"]; s.punch.consent = false; })} options={PUNCH_ROUND_UNIT_OPTIONS} ariaLabel="勤務時間の丸め" wrap /></div>{/* ★0213（相談役 11/25 の D4）: 店舗設定と同じ選び方（1／5／10／15／30 分・既定は丸めない） */}
          {S.punch.round > 1 && <div style={{ marginTop: 8 }} data-setup-round-mode="1"><span style={t.fieldLabel}>丸めの向き</span><SegSelect value={S.punch.roundMode ?? "nearest"} onChange={(v) => up((s) => { s.punch.roundMode = v as PunchRoundMode; s.punch.consent = false; })} options={PUNCH_ROUND_MODE_OPTIONS} ariaLabel="丸めの向き" wrap /><p style={note}>{PUNCH_ROUND_MODE_NOTE[S.punch.roundMode ?? "nearest"]}。遅刻の判定は丸める前の時刻のままです。</p></div>}
          {S.punch.round > 1 && (/* ★2026-11-24（相談役の便【1】）: 丸め（1 分より大きい）は同意が必須＝set_store_profile が版の無い変更を断る（BANZEN と同じ文・版 v1） */
            <div className="nox-inset" style={{ padding: "10px 12px", marginTop: 8 }} data-setup-round-consent="1">
              <p style={{ ...note, margin: "0 0 8px" }}>{PUNCH_ROUND_CONSENT_TEXT}</p>
              <label style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 12.5, cursor: "pointer" }}>
                <input type="checkbox" checked={S.punch.consent === true} onChange={(e) => { const on = e.target.checked; up((s) => { s.punch.consent = on; }); }} style={{ width: 16, height: 16, marginTop: 2, flexShrink: 0 }} data-setup-round-consent-check="1" />
                {PUNCH_ROUND_CONSENT_LABEL}
              </label>
              {!isOwner && <p style={{ ...note, margin: "6px 0 0" }}>同意はオーナーだけができます</p>}
            </div>)}
        </section></>
      )}

      {/* ── 8 会計・レジ ── */}
      {S.step === 7 && (() => { const r = S.reg, rc = S.receipt; return (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>会計・レジ</h2><HelpScreenBtn /></div><p>レジの使い方・支払い・領収書の設定です。</p><HelpSetupStepLink step={8} /></div>
          <section className="nox-cardtop" style={card}>
          <h3 style={h3}>使う機能</h3>
          <Opt title="店の端末（タブレット）" sub="入口やレジに置く共用の iPad。打刻のほか、本人を選んで PIN を入れると、その人の権限でレジ・シフト・在庫・日報が使えます（給与・設定・顧客・分析は出ません）。端末ごとに専用のアカウントを発行します。"><OnOff on={r.kiosk} onChange={(v) => up((s) => { s.reg.kiosk = v; })} label="店の端末" /></Opt>
          <Opt title="売掛" sub="ツケ払い。回収はレジから。"><OnOff on={r.uri} onChange={(v) => up((s) => { s.reg.uri = v; })} label="売掛" /></Opt>
          <Opt title="キャストのレジ使用" sub={CAST_REGISTER_SETUP_NOTE}>{/* ★2026-11-16（■6-3）: 実際の最初の値（全卓・店の端末だけ・本人ごとの許可も要る）に合わせた */}<SegSelect value={r.castReg} onChange={(v) => up((s) => { s.reg.castReg = v as "off" | "order" | "pay"; })} options={[["off", "使わない"], ["order", "注文まで"], ["pay", "会計まで"]] as const} ariaLabel="キャストのレジ使用" /></Opt>
          <Opt title="スタッフの割引・手数料カット" sub="スタッフ権限の人がレジで割引や手数料カットをするとき。"><SegSelect value={r.staffDisc ?? "approve"} onChange={(v) => up((s) => { s.reg.staffDisc = v as "approve" | "limit" | "no"; })} options={[["approve", "店長の承認を待つ"], ["limit", "上限内なら即時"], ["no", "できない"]] as const} ariaLabel="スタッフの割引・手数料カット" wrap /></Opt>
          {r.kiosk && (<>
            <h3 style={h3} data-setup-field="devReg">店の端末</h3>
            <p style={lead}>いま使っているこの iPad を店の端末として登録します（端末ごとに専用アカウント・初回ログインの端末に固定）。ほかの端末はあとで 設定 › 店の端末から足せます。</p>
            {S.devReg ? <Message kind="success">✓ この端末を「{S.devName}」として登録します（「この内容で始める」で端末アカウントを発行し、ログイン ID と初期パスワードを完了画面に出します）。<button type="button" style={{ ...t.link, marginLeft: 8 }} onClick={() => up((s) => { s.devReg = false; })}>登録を外す</button></Message>
              : <><div style={grid(220)}><Field label="端末の名前"><Text value={S.devName} onChange={(v) => up((s) => { s.devName = v; })} width="100%" ariaLabel="端末の名前" /></Field></div><div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => up((s) => { s.devReg = true; })} data-devreg="1">この iPad を店の端末として登録</button></div></>}
          </>)}
          <h3 style={h3}>締め</h3>
          <div style={grid(220)}><Field label={<>釣銭準備金（毎日の締めの基準額）</>}><Money value={S.float} unit="円" pre integer min={0} max={9999999} onChange={(n) => up((s) => { s.float = n; })} /></Field></div>
          <p style={note}>日報の締めで「レジ内の現金予定額」の起点になります。</p>
          <h3 style={h3}>カード手数料・現金割引</h3>
          <p style={lead}>カードで払うとき上乗せする率の既定値。会計のたびに「店の率／率を指定（±0.5%）／額を指定／なし」から選べます。</p>
          <Opt title="現金割引" sub={<>現金で払うお客様に割引する店の設定。領収書・日報・分析に割引額が出ます。{S.cashOff && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 6 }}><Money value={S.cashRate} unit="% OFF" step={0.1} decimals={1} min={0} max={100} onChange={(n) => up((s) => { s.cashRate = n; })} width={70} /><SegSelect value={S.cashBase} onChange={(v) => up((s) => { s.cashBase = v as "total" | "subtotal"; })} options={[["total", "合計から"], ["subtotal", "小計から"]] as const} ariaLabel="割引対象" /></div>}</>}><OnOff on={S.cashOff} onChange={(v) => up((s) => { s.cashOff = v; })} label="現金割引" /></Opt>
          <div style={{ ...grid(200), marginTop: 8 }}>
            <Field label="カード"><Money value={S.cardfee} unit="%" step={1} integer onChange={(n) => up((s) => { s.cardfee = n; })} width={70} />{/* ★2026-11-13（相談役 B）: 1% 刻みの整数（店舗設定と同じ） */}</Field>
            <Field label="端数の扱い（サービス料・税・手数料・割引）"><SegSelect value={S.round} onChange={(v) => up((s) => { s.round = v as "round" | "floor" | "ceil"; })} options={[["round", "四捨五入"], ["floor", "切り捨て"], ["ceil", "切り上げ"]] as const} ariaLabel="端数の扱い" /></Field>
          </div>
          <p style={note}>手数料はキャストの売上・ノルマ・歩合には入りません。割引は引いてから端数を丸めます。</p>
          <h3 style={h3}>領収書</h3>
          <div style={grid(200)}>
            <Field label="発行者名（店名・会社名）"><Text value={rc.name || shop.name} onChange={(v) => up((s) => { s.receipt.name = v; })} width="100%" ariaLabel="発行者名" /></Field>
            <Field label="インボイス登録番号"><Text value={rc.tno} onChange={(v) => up((s) => { s.receipt.tno = v; })} placeholder="T から始まる 13 桁" width="100%" ariaLabel="インボイス登録番号" /></Field>
            <Field label="但し書きの既定"><Text value={rc.tadashi} onChange={(v) => up((s) => { s.receipt.tadashi = v; })} width="100%" ariaLabel="但し書きの既定" /></Field>
          </div>
          <p style={note}>領収書はレジから電子（お客様の URL・90 日）でも紙でも出せます。登録番号があれば簡易インボイス（税率別の内訳付き）になり、無いお店は空のままで発行できます。</p>
        </section></>); })()}

      {/* ── 9 確認 ── */}
      {S.step === 8 && (() => { const p = S.pay, r = S.reg, pr = S.payroll; return (
        <><div className="nox-setup-head" data-setup-head="1"><div className="nox-pagehead-titlerow" data-title-long="0"><h2>確認</h2><HelpScreenBtn /></div><p>この内容で始めます。あとから「設定」の画面でいつでも変えられます。</p></div>
          {mig0202bOn() && assistedMarksOf(assisted).length > 0 && (/* ★枝 night1121-ops-v2: 運営が入れた STEP の札 */
            <section className="nox-cardtop" style={card} data-setup-assisted="1">
              <h3 style={h3}>運営が入力した所</h3>
              <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
                {assistedMarksOf(assisted).map((m) => <li key={m.step} style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 13.5 }}><span className="nox-stpill warn">{m.who}が入力（{new Date(m.at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}）</span><span style={{ color: "var(--ink)", fontWeight: 700 }}>STEP {m.step} {V5_STEPS[m.step - 1]}</span></li>)}
              </ul>
            </section>)}
          {mig0202bOn() && <CastProvisionalsPanel />}
          <section className="nox-cardtop" style={card}>
          {tplS.tplKey && (/* ★便 M6: テンプレートを入れたら料金システムとバックの確認が 2 つとも要る */
            <div style={{ ...t.card, padding: 10, marginBottom: 10, display: "grid", gap: 6 }} data-setup-template-confirm="1">
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13 }}><input type="checkbox" checked={!!tplS.tplConfirm?.pricing} onChange={(e) => up((x) => { (x as typeof tplS).tplConfirm = { ...(x as typeof tplS).tplConfirm ?? { pricing: false, backs: false }, pricing: e.target.checked }; })} />料金システム（セット・延長・指名料・VIP）を確認した</label>
              <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 13 }}><input type="checkbox" checked={!!tplS.tplConfirm?.backs} onChange={(e) => up((x) => { (x as typeof tplS).tplConfirm = { ...(x as typeof tplS).tplConfirm ?? { pricing: false, backs: false }, backs: e.target.checked }; })} />キャストのバック（メニューと待遇）を確認した</label>
              {tplBlocked && <Message kind="error" style={{ margin: 0 }}>{tplBlocked}</Message>}{/* ★M2-2: 先へ進めない理由は赤 */}
            </div>
          )}
          {W.length > 0 && (<div style={{ ...t.card, padding: 10, borderColor: "var(--warn, #6b5626)" }} data-setup-checks={W.length}><h3 style={{ margin: "0 0 6px", fontSize: 13 }}>要確認 {W.length} 件<span style={{ ...note, display: "inline", marginLeft: 10 }}>このまま始められます</span></h3>
            {W.map(([i, w, key], k) => <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid var(--line)", fontSize: 12.5 }}><span>{w}</span><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-setup-fix={key} onClick={() => fixCheck(i, key)}>直す</button></div>)}</div>)}
          {planAll.deferred.length > 0 && <div style={{ marginTop: 10 }} data-setup-deferred={planAll.deferred.length}><Message kind="info">後で（設定の画面から）になる項目 {planAll.deferred.length} 件: {planAll.deferred.map((d) => `${d.item}（${d.note}）`).join("・")}</Message></div>}
          <div style={{ ...grid(260), marginTop: 10 }}>
            {box(0, "お店", [["タイプ", v5TypeName(type)], ["店舗名", shop.name], ["営業時間", `${shop.open}〜${shop.close}`], ["定休日", shop.holidays.length ? shop.holidays.join("・") : "なし"]])}
            {box(1, "席・卓", [["カウンター", `${seats.counter} 席`], ["テーブル", `${seats.table} 卓`], ["VIP", `${seats.vip} 卓`]])}
            {box(2, "料金", [["ルール", `${S.rules.length} 件`], ["延長", S.timeMode ? TIME_MODE_LABEL[S.timeMode] : "未選択"], ["端数", `${yen(S.roundUnit)} 円単位・${ROUND_MODE_LABEL[S.roundMode]}`], ["VIP", S.vip.on ? `${S.vip.mode === "table" ? "卓ごと" : "人ごと"} ¥${yen(S.vip.amt)}${S.vip.per === "set" ? "／セット" : "（1 回）"}` : "使わない"], ["本指名・場内・同伴", `¥${yen(S.fees.hon)}・¥${yen(S.fees.jo)}・¥${yen(S.fees.dohan)}`], ["サービス料", `${S.svc}%${seats.vip > 0 ? `／VIP ${S.svcVip}%` : ""}`]])}
            {box(3, "メニュー", [["レジに出す商品", `${menuCount(S)} 品`], ["カテゴリ", `${S.menu.filter((c) => c.on).length} 個`], ...(zeroItems.length ? [["値段 0 円の商品（このまま直せます）", <div key="z" style={{ display: "grid", gap: 6 }} data-setup-zero-list={zeroItems.length}>{zeroItems.map((z) => <div key={`${z.ci}:${z.ii}`} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><span style={{ minWidth: 0 }}>{z.cat}／{z.n}</span><span data-setup-field={`confirm:menu:${z.ci}:${z.ii}:p`}><Money value={z.p} pre onChange={(n) => up((s) => { s.menu[z.ci].items[z.ii].p = n; })} width={104} /></span></div>)}</div>] as [string, React.ReactNode]] : [])])}
            {box(4, "キャスト待遇", [["基本時給／体入", `¥${yen(p.base)}／${trialConfirmOf(S, store.setupDone, store.current.trial)}`] /* ★c12: 体入の答えで字を変える（ない＝体入なし・あとで＝体入はあとで・やり直し＝今の店の値） */, ["バック（本指名・同伴）", `¥${yen(S.back.hon)}・¥${yen(S.back.dohan)}`], ["商品バックの割合（本／場内／フリー）", `${S.kindRate.hon}／${S.kindRate.jo}／${S.kindRate.free}%`], ["時給スライド", p.slide === "rate" ? `${slideLabel}（${RATE_SLIDE_BASE_UNTIL_TIERS}）` : slideLabel], ["ノルマ／達成ボーナス", `${p.norma ? "使う" : "使わない"}／${p.bonus ? "使う" : "使わない"}`], ["給与", `${({ month: "月ごと", half: "半月ごと", daily: "日ごと" } as const)[pr.period]}・支払 ${payDayOf(S)} 日`], ["送りの基本額（保存する額）", okuriBaseOf(S) === null ? "未入力" : `¥${yen(okuriBaseOf(S)!)}${pr.okuriMode === "fixed" ? "（本人の退勤・店の端末で記録する額）" : ""}`] /* ★■6-1: 確認の画面に保存する額 */], true)}
            {box(5, "スタッフ", [["登録", `${S.staff.filter((s) => s.n.trim()).length} 人`]])}
            {box(6, "シフト・勤怠", [["集め方", ({ want: "シフト希望", off: "休み希望のみ", store: "店が決める" } as const)[S.shift.mode]], ["必要人数（日〜土）", S.shift.need.map((n, i) => (shop.holidays.includes(WD[i]) ? 0 : n)).join("・")], ["休みの希望の締切", S.shift.mode === "store" ? "なし（店が決める）" : `出勤日の ${S.shift.due} 日前`], ["打刻", `${S.punch.how === "self_only" ? "本人のスマホだけ" /* ★0367 */ : S.punch.how === "device" ? "店の端末だけ" : "本人のスマホからも"}・丸め ${punchRoundLineOf({ unit: S.punch.round, mode: S.punch.roundMode ?? "nearest" })}`]])}
            {box(7, "会計・レジ", [["キャストのレジ使用", ({ off: "使わない", order: "注文まで", pay: "会計まで" } as const)[r.castReg]], ["カード手数料", `${cardFeePctOf(S)}%`], ["現金割引", S.cashOff ? `${cashRateOf(S)}%（${S.cashBase === "total" ? "合計から" : "小計から"}）` : "使わない"], ["釣銭準備金", `¥${yen(cashFloatOf(S))}`], ...(S.seats.vip > 0 ? [["サービス料（VIP 席）", `${svcVipOf(S)}%`] as [string, string]] : []), ["送り返した時間の自動確定", autoConfirmHoursOf(S) === 0 ? "自動確定しない" : `${autoConfirmHoursOf(S)} 時間後`], ["現金割引", S.cashOff ? `${S.cashRate}%（${S.cashBase === "total" ? "合計" : "小計"}から）` : "なし"], ["領収書", S.receipt.tno ? "登録番号あり" : "登録番号なし"], ["店の端末", r.kiosk ? (S.devReg ? `登録する（${S.devName}）` : "あとで登録") : "使わない"]])}
          </div>
          <p style={note}>書込 {planAll.steps.length} 件（店舗設定・営業時間・席・料金・商品・待遇・スタッフ・シフト・端末）。</p>
          {(run.running || run.done > 0 || run.error) && (
            <div style={{ marginTop: 12, fontSize: 12.5 }}>
              <div><b className="num">{run.done}</b> / {run.total} 件{run.running ? " 実行中…" : run.error ? `　失敗（${(run.failedAt ?? 0) + 1} 件目）` : ""}</div>
              {run.error && <Message kind="error">{run.error}　ここまでの書込は残っています。原因を直して「続きから再実行」を押してください（既存データは二重投入しません）。</Message>}
              <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: "var(--sub)", maxHeight: 180, overflowY: "auto" }}>{run.log.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>)}
        </section></>); })()}

      {/* ── 完了 ── */}
      {isDone && (() => { const f = S.castForm; return (
        <div>
          <section className="nox-cardtop" style={{ ...card, textAlign: "center", padding: "28px 20px" }}>
            <div style={{ fontSize: 34, color: "var(--ok)" }}>✓</div>
            <h2 style={{ ...secTitle, fontSize: 18, margin: "6px 0 4px" }}>初期設定が完了しました</h2>
            <p style={note}>続けてキャストを登録しましょう。あとからでも登録できます。店の端末では本人を選んで PIN、スマホではこの画面に出すログイン ID（メール）と初期パスワードでログインします。</p>
            {issued.length > 0 && (<div style={{ textAlign: "left", marginTop: 10 }} data-setup-issued={issued.length}><b style={{ display: "block", fontSize: 13, marginBottom: 6 }}>{SETUP_ISSUED_TITLE}</b><p style={{ ...t.alert, marginBottom: 6 }} data-setup-issued-alert="1"><NoteParts text={SETUP_ISSUED_ALERT} /></p><p style={{ ...note, margin: "0 0 4px" }} data-setup-issued-after="1"><NoteParts text={SETUP_ISSUED_AFTER} /></p>{/* ★SETUPPW 版 1b: 注意と閉じた後の 1 行をほかの窓の字の型にそろえた（lib/nox/ui/once-secret.ts） */}
              <ul style={{ fontSize: 12.5, margin: "6px 0 0", paddingLeft: 18 }}>{issued.map((x, i) => <li key={i}>{x.kind === "device" ? "店の端末" : x.kind === "staff" ? "スタッフ" : "キャスト"} {x.name}：ID <code>{x.login}</code>／初期パスワード <code>{x.password}</code></li>)}</ul></div>)}
          </section>
          <div className="nox-actions" style={{ marginTop: 10 }}><SegSelect value={S.castTab} onChange={(v) => setS((s) => ({ ...s, castTab: v as "one" | "csv" }))} options={[["one", "1 人ずつ登録"], ["csv", "CSV で一括登録"]] as const} ariaLabel="キャストの登録方法" /></div>
          {S.castTab === "one" ? (
            <section style={{ ...card, marginTop: 10 }} data-setup-cast-one="1">
              <h3 style={h3}>キャストを 1 人ずつ登録</h3>
              <div style={grid(180)}>
                <Field label="源氏名（必須）"><Text value={f.g} onChange={(v) => up((s) => { s.castForm.g = v; })} placeholder="例：ひなの" width="100%" ariaLabel="源氏名" /></Field>
                <Field label="本名"><Text value={f.n} onChange={(v) => up((s) => { s.castForm.n = v; })} placeholder="支払調書・源泉に使います" width="100%" ariaLabel="本名" /></Field>
                <Field label="生年月日（18 歳の確認）"><DatePicker value={f.birthday} onChange={(v) => up((s) => { s.castForm.birthday = v; })} ariaLabel="生年月日" yearSelect /></Field>{/* ★M-82 */}
                <div><LegalNotice k="d" /><span style={t.fieldLabel}>契約区分</span><br /><SegSelect value={f.kind} onChange={(v) => up((s) => { s.castForm.kind = v; })} options={[["業務委託", "業務委託"], ["雇用", "雇用"]] as const} ariaLabel="契約区分" /></div>
                <Field label="電話"><Text value={f.tel} onChange={(v) => up((s) => { s.castForm.tel = v; })} width="100%" ariaLabel="電話" /></Field>
                <Field label="メール（スマホのログイン ID に使います）"><Text value={f.mail} onChange={(v) => up((s) => { s.castForm.mail = v; })} width="100%" ariaLabel="メール" /></Field>
                <Field label="PIN（店の端末で本人を選んだ後に入れる・4〜6 桁）"><Text value={f.pin} onChange={(v) => up((s) => { s.castForm.pin = v.replace(/\D/g, "").slice(0, 6); })} placeholder="空なら自動で振ります" width="100%" ariaLabel="PIN" /></Field>
                {S.payroll.okuriMode === "fixed" && <div><span style={t.fieldLabel}>送りの距離区分</span><br /><SegSelect value={f.dist} onChange={(v) => up((s) => { s.castForm.dist = v; })} options={[["near", "近"], ["mid", "中"], ["far", "遠"]] as const} ariaLabel="送りの距離区分" /></div>}
                <label style={{ display: "flex", gap: 10, alignItems: "center", alignSelf: "end", minHeight: 48 }}><input type="checkbox" checked={f.invite} onChange={(e) => up((s) => { s.castForm.invite = e.target.checked; })} style={{ width: 22, height: 22 }} /><span>メールがあればログイン ID と初期パスワードを出す</span></label>
              </div>
              <p style={{ ...note, color: "var(--ink)" }} data-setup-trial-note="1">{trialNoteShown && `${TRIAL_NOT_HERE}。`}{/* ★c12（決めの問い 7）: 体験入店が「ない」の新しい店では出さない（字だけ・登録の断りは今のまま） */}ここで登録する人は在籍・基本プランです。源泉の区分は契約区分から既定で入ります（業務委託＝{S.payroll.whtCast === "hostess" ? "ホステス等" : "対象外" /* ★門 16（192）*/}・雇用＝給与）。生年月日は 18 歳の確認に使います（必須）。</p>
              {castMsg && <Message kind={/失敗|止まりました/.test(castMsg) ? "error" : "success"}>{castMsg}</Message>}
              <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={{ ...t.btnGold }} disabled={castBusy || !f.g.trim() || !f.birthday} data-addcast="1" onClick={() => void addCast({ g: f.g.trim(), n: f.n, st: f.st, kind: f.kind, plan: f.st === "体入" ? "体験入店" : f.plan, tel: f.tel, mail: f.mail, pin: PIN_RE.test(f.pin) ? f.pin : genPin(), dist: f.dist, inv: f.invite && !!f.mail.trim(), birthday: f.birthday }).then((ok) => { if (ok) up((s) => { s.castForm = { ...s.castForm, g: "", n: "", st: "在籍", plan: "基本プラン", tel: "", mail: "", pin: "", dist: "mid", birthday: "" }; }); })}>{castBusy ? "登録中…" : "登録して次の人へ"}</button></div>
            </section>
          ) : (
            <section style={{ ...card, marginTop: 10 }} data-setup-cast-csv="1">
              <h3 style={h3}>CSV で一括登録</h3>
              <p style={lead}>今の名簿を表計算ソフトで CSV にして取り込みます。1 行目は見出しです。</p>
              <div><span style={t.fieldLabel}>列（この順番）</span><div style={{ ...input, width: "100%", fontFamily: "ui-monospace, monospace", fontSize: 13 }}>{CSV_HEADER}</div></div>
              <p style={note}>在籍区分＝在籍（空なら在籍{trialNoteShown ? "。「体入」の行は取り込みません＝体験入店の人は後でキャストの画面の「体入を追加」から" : ""}）、契約区分＝業務委託／雇用、待遇プラン＝基本プラン（空でよい）、PIN＝4〜6 桁（空なら自動で振る）、送り距離＝近／中／遠（空なら中）、生年月日＝2000/1/1 の形（必須・18 歳の確認に使います）。メールがある人には、ログイン ID（メール）と初期パスワードをこの画面に出します（メールは送りません）。生年月日が空・18 歳未満の行は赤で示し、登録しません。</p>
              <div className="nox-actions" style={{ marginTop: 8 }}>
                <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { void navigator.clipboard?.writeText(CSV_HEADER); setCastMsg("見出し行をコピーしました"); }}>見出し行をコピー</button>
                <label style={{ ...t.btnGhost, ...t.btnSm, display: "inline-flex", alignItems: "center", cursor: "pointer" }}>CSV ファイルを選ぶ<input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={(e) => { const fl = e.target.files?.[0]; if (!fl) return; const rd = new FileReader(); rd.onload = () => setS((s) => ({ ...s, csvRows: parseCsv(String(rd.result)) })); rd.readAsText(fl, "UTF-8"); }} /></label>
              </div>
              {S.csvRows.length > 0 && (<>
                <div className="nox-tablewrap plain" style={{ marginTop: 8 }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}><thead><tr>{["", "源氏名", "本名", "在籍区分", "契約区分", "待遇プラン", "電話", "メール", "PIN", "送り距離", "生年月日"].map((h) => <th key={h} style={t.th}>{h}</th>)}</tr></thead>
                  <tbody>{S.csvRows.map((r, i) => <tr key={i}><td style={t.td}>{r.err ? <span className="nox-stpill bad">{r.err}</span> : "✓"}</td>{r.c.map((v, j) => <td key={j} style={t.td}>{v}</td>)}</tr>)}</tbody></table></div>
                <div className="nox-actions" style={{ marginTop: 8 }}><button type="button" style={t.btnGold} disabled={castBusy} data-importcsv="1" onClick={() => void importCsv()}>{S.csvRows.filter((r) => !r.err).length} 人を登録する</button></div>
              </>)}
              {castMsg && <Message kind={/失敗|止まりました/.test(castMsg) ? "error" : "success"}>{castMsg}</Message>}
            </section>
          )}
          <section style={{ ...card, marginTop: 10 }} data-setup-cast-list={S.casts.length}>
            <h3 style={h3}>登録したキャスト（{S.casts.length} 人）</h3>
            {S.casts.length ? <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} className="nox-pin-list">{S.casts.map((c, i) => <span key={i} className="nox-stpill">{c.g}・{c.st}・{c.kind}・PIN {c.pin}{c.inv ? "・ログイン ID を出した" : ""}{/* ★起票157 の続き（11/25 D1）: 前の文（送っていない招待の印）を今の作りの文に */}</span>)}</div> : <p style={note}>まだいません。</p>}
            <div className="nox-actions" style={{ marginTop: 10 }} data-setup-leave-guard={leaveGuard ? "on" : "off"} onClickCapture={(e) => { if ((e.target as HTMLElement).closest?.("[data-setup-home]") && !confirmLeave()) { e.preventDefault(); e.stopPropagation(); } }}>{/* ★SETUPPW: 「ホームへ」（a href の字は検査の pin のまま）の前の確かめは、包む div の capture で */}
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { if (confirmLeave()) { leaveOk.current = false; go(0); } }}>設定を見直す</button>{/* ★SETUPPW: 完了画面へ戻る札は無い＝見直す前に確かめる */}
              {(S.casts.length > 0 || issued.length > 0) && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-printpin="1" onClick={() => window.print()}>PIN の一覧を印刷</button>}
              <a href="/dashboard" style={{ ...t.btnGold, textDecoration: "none" }} data-setup-home="1">ホームへ</a>{/* ★教訓142（2026-11-11 夜）: 全体の読み込み＝/setup の専用の殻（ナビなし）がレイアウトに残らない */}
            </div>
          </section>
        </div>); })()}

      </main>
      {!isDone && (
        /* ★便 SU（M-37 (1)）: 下段＝正本の固定バー（左に 1 / 9・右に 戻る／次へ）。固定バーは主ボタン中央の判定の例外（actions-center-probe「固定バー」） */
        <div className="nox-setup-foot" data-setup-foot="1"><div className="in">{nextWhy && <p className="why" data-setup-next-why="1" role="status">{nextWhy}</p>}
          <span className="pos num" data-setup-pos="1">{S.step + 1} / {V5_STEPS.length}</span>
          {S.step > 0 && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={run.running} onClick={() => go(S.step - 1)}>戻る</button>}{/* 教訓122: 隠しボタンで幅を取らない（中央判定） */}
          {S.step < 8 ? <button type="button" style={{ ...t.btnGold }} disabled={(S.step === 0 && !type) || (S.step === 2 && !S.timeMode) || (S.step === 4 && okuriFlatBaseMissingOf(S)) /* ★■6-1 */ || (S.step === 6 && punchRoundConsentMissingOf(S)) /* ★2026-11-24 丸めの同意 */} onClick={next} data-setup-next="1">次へ：{V5_STEPS[S.step + 1]}</button>
            : <button type="button" style={{ ...t.btnGold }} disabled={run.running || !type || !isOwner || !!tplBlocked || okuriFlatBaseMissingOf(S) /* ★■6-1: 段の番号から飛んでも始められない */ || punchRoundConsentMissingOf(S) /* ★2026-11-24 丸めの同意 */} onClick={() => void execute()} data-setup-start="1">{run.error ? "続きから再実行" : "この内容で始める"}</button>}
        </div></div>
      )}
    </div>
  );
}
