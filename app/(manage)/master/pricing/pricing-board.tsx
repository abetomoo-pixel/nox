"use client";
import { bizMinLabelOf } from "@/lib/nox/time/hhmm"; // ★言葉の便
import { mig0279On } from "@/lib/nox/rules-0175/flag"; // ★束 E-3（U9）
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import { rules0175On, mig0208On, mig0210On, mig0217On, mig0224On } from "@/lib/nox/rules-0175/flag"; // ★便 SH-UI-c2 C2-16 ③ ★0224（裁定508（提案））: 延長パターンの上限の撤去
import { mig0282On } from "@/lib/nox/rules-0175/flag"; // ★0282（32／145／149 案 A）: 入金のあった伝票は丸めと手数料を固める＝字 3 か所
import { payFeeRatesOf } from "@/lib/nox/register/p173"; // ★便 X13-G W-17: お客様に請求するカード手数料＝pay_fee_rates.card
import { vipPreviewKindOf, VIP_NON_VIP_HIT_TEXT, vipAllSeatRulesText, vipAllSeatRuleCount, type VipPreviewKind } from "@/lib/nox/master/vip-preview"; // ★#333: 確かめの VIPチャージを開卓の実の当たり方に合わせる

// 料金設定ボード（料金UIレーン C1）。
// ★正本モック＝mock/pages-2026-08/nox-pricing-settings.html（裁定91・2026-08-28）。
//   旧記述の nox-rate-settings-redesign.html は**参照へ格下げ**（redesign 固有要素は
//   pages-2026-08 へ移植する方針＝裁定91。当初の底本だった経緯は残すが照合先にしない）。
//
// 3タブ＝時間帯料金（pricing_rules エディタ＋料金プレビュー）／基本料金（ランク別指名料金＋
// 既存2パネル移設）／会計ルール（凍結注記＝修正c・営業日区切り read-only）。
//
// ★モックとの写像（帯グルーピング）: モックの1行は「帯＋セット/延長/同伴の3料金」だが、
//   pricing_rules は 1行=1 fee_kind。UI は (席種, 曜日, 時間帯) でグルーピングした「帯」を
//   編集単位にし、保存時に fee_kind ごとの upsert/delete へ分解する（額が空欄＝その fee_kind の
//   ルールを作らない/削除する）。∧∨ は帯順を fee_kind ごとの pricing_rule_reorder（全件配列・
//   (store, fee_kind) スコープ）に分解して送る。
// ★修正4点: (a) 指名料金＝ランク×hon/jonai テーブル（実体は pricing_rules の rank_id 行・
//   軸なし）(b) スケジュール表に席種列 (c) 判定時刻設定 UI は作らない＝凍結注記
//   (d) モックの「重複禁止」注記→priority 表示＋「重複時は優先順位の小さい行が適用」。
// ★帯の「表示名」は mig0107（P-1）で実装済み＝pricing_rules.name（任意・1〜40文字・trim・空は null）。
//   1帯の最大3行（set/extension/dohan）へ同じ値を配る。bandKeyOf には含めない＝名前で帯を分裂させない。
//   ★解決には使わない（pricing_resolve_core は name を見ない）＝一覧での見分け専用。
// ★モックから意図的に落としたもの: 「料金単位 卓/名」列
//   （stores.time_per＝店単位の設定でルール軸ではない＝基本料金タブで設定）。
// ★書込は全て RPC 専任。エラーは fn_set_pricing_rule の bad 系トークン対応表で日本語化。
import { useCallback, useEffect, useState, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation"; // ★裁定330（便 MC1／MC2）: 入口「料金・会計」のタブ＝?tab=（内側ピルは MC2 で撤去）
import SegSelect from "@/components/ui/seg-select";
import { ResponsiveTable } from "@/components/ui/responsive-kit"; // ★裁定382（GV-B W-1）
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { errJa as errJaDict } from "@/lib/nox/errors";
import * as t from "@/lib/nox/ui/theme";
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import Toast, { Message } from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import MasterPageHead from "../master-page-head";
import PricingPanel from "../pricing-panel";
import RankShiftTimeCard from "./rank-shift-time-card"; // ★0208（N6）
import ExtShimeiCard from "./ext-shimei-card"; // ★0217（起票167）: 延長指名（ON／OFF・額）＝指名・同伴料金の枠の中
import { extShimeiAmountOf, EXT_NOM_EFFECT_NOTE } from "@/lib/nox/pricing/ext-shimei";
import { priceDisplaySwitchConfirmOf, priceDisplaySwitchNoteOf, taxSavedTextOf } from "@/lib/nox/pricing/price-display-switch"; // ★束 N1（12/3・312 案 A）: 内税⇄外税は換算しない＝切り替える時に確かめる
import FirstVisitCard from "./first-visit-card"; // ★0210（起票140）: 初回料金（旗の後ろ）
import { firstVisitErrJa, firstVisitShadowBlockOf } from "@/lib/nox/register/first-visit"; // ★0210 v2（相談役 11/25 の便 F【F5】の決め）: 初回の区分のセットの行が当たらない並びになる保存は止める
import TimePricingPanel from "../time-pricing-panel";
import StoreFlagToggle from "../store-flag-toggle"; // ★mig0144: ext_shimei_enabled／dohan_auto_hon のトグル（set_store_profile）
import { mineSettingsErrJa, mineSettingsOf } from "@/lib/nox/store/mine-settings"; // ★0160（起票96・便 M4-4）: contract_ack（加盟店契約の確認の記録＝店設定 8 キー目）
import { swapAdjacent, reorderErrJa } from "@/lib/nox/ui/reorder";
import { extCountTextOf, extCountTextV2Of } from "@/lib/nox/rules-0175/ext-pattern"; // ★連続便 3 追補 P-10 ④ ★0224: 件数だけ
import DowChips from "@/components/ui/dow-chips"; // ★M-144 ②: 定休日の曜日は灰色＋「定休」で選べない
import { maskBitOfBizDow, maskOfDays, openDaysOf } from "@/lib/nox/pricing/closed-dows";
import { bandWarningsOf, bandShadowFixOrderOf, BAND_SHADOW_HEAD_JA, BAND_SHADOW_BTN_JA, BAND_SHADOW_DONE_JA, BAND_DEFAULT_EXT_HEAD_JA, BAND_DEFAULT_EXT_JA, BAND_DEFAULT_EXT_WHERE_JA, type BandCond, type BandShadow } from "@/lib/nox/pricing/band-shadow"; // ★裁定515-3（11/27 Agoora）: 当たらない下の行を上へ動かすボタン（並べ替えは今の pricing_rule_reorder）
import AtMark from "@/components/nox/at-mark"; // ★設定の入口の便: 場所の印（見えない目印）

const card: React.CSSProperties = t.card;
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "8px 10px", fontSize: 14 };
const btnLight: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const { inputLg, btnPrimaryLg, btnGhostLg } = t;

export type PricingRule = {
  id: string; fee_kind: string; seat_kind: string | null; dow_mask: number | null;
  time_from_min: number | null; time_to_min: number | null; rank_id: string | null;
  amount: number; duration_min: number | null; priority: number; is_active: boolean; created_at: string;
  name: string | null;  // ★mig0107（P-1）: 表示名（任意・trim 済み 1〜40 文字・null=未設定）
  tax_category: string; // ★mig0112（C3）: 税区分（enum 4値・NOT NULL default 'taxable_10'）
  category_id: string | null; // ★mig0128（裁定116-2）: 料金区分（null=全区分）
  billing_unit: string | null; // ★mig0130（裁定118）: 課金単位（'person'/'table'/null=店既定 time_per）
  is_default_ext?: boolean; // ★0173（裁定385・便 P173）: 延長の既定パターン（1 店 1 本・自動延長が自動適用）
  vip_timing?: string | null; // ★332（裁定408 追補1）: VIPチャージのかかり方（per_set＝セットごと・on_entry＝入店時に 1 回だけ・列の既定は per_set）
  vip_ext_amount?: number | null; // ★332: セットごとのときの「延長 1 回あたり」（null＝足さない）
  ext_fee_pct?: number | null; ext_back_pct?: number | null; // ★束 E-3（U9・0279）: 延長の行の割合（延長指名料・延長のバック＝100／50／0・null＝初期値の決まり）
};
export type CastRank = { id: string; name: string; sort_order: number; is_active: boolean };
// ★DP-R: 端数処理方法の表示語（pricing-panel の option と同語彙）
const ROUND_MODE_LABEL: Record<string, string> = { down: "切り捨て", up: "切り上げ", round: "四捨五入" };

export type StoreFallback = {
  hon_fee: number; jonai_fee: number; dohan_fee: number;
  service_rate: number; card_tax_rate: number; round_unit: number; round_mode: string;
  set_min: number; set_fee: number; ext_min: number; ext_fee: number;
  time_mode: string; time_per: string;
  // ★mig0111/0113（C4・裁定90）: 税設定6列
  business_tax_status: string; price_display: string; invoice_status: string;
  invoice_reg_no: string | null; tax_rounding: string; card_surcharge_rate: number | null;
  settings_json?: unknown; // ★0160（起票96・便 M4-4）: contract_ack（加盟店契約の確認の記録＝店設定 8 キー目）を読む
};

// ★mig0130（裁定118）: vip_charge を帯の4枠目へ（帯グルーピング・保存分解・M3 集約の対象）
const TIMED_KINDS = ["set", "extension", "dohan", "vip_charge"] as const;
/** ★裁定512-23（#296・2026-11-26 Agoora）: 免税事業者で外税は選べない（画面で止める＝関数 set_store_tax_config は変えない） */
const EXEMPT_EXCLUDED_ERR = "免税事業者は外税を選べません（会計で消費税を加えないため）。価格表示を「内税」にしてください";
/** ★裁定511-20（#333・2026-11-26 Agoora）: VIP チャージは席種「VIP」の帯だけに保存する（全席種で保存すると卓・カウンターの開卓にも加算される・画面で止める＝関数 set_pricing_rule は変えない） */
const VIP_SEAT_REQUIRED_ERR = "VIPチャージは席種「VIP」で保存します。席種を「VIP」にするか、VIPチャージの欄を空にしてください（全席種のままだと卓・カウンターの開卓にも加算されます）";
// ★mig0131（#55）: pricing_rule_reorder の whitelist へ vip_charge が入った＝帯∧∨は4種とも正規 RPC で回す
//   （0130 期の priority 再送回避は撤去済み）。
// ★mig0130: 課金単位の対象（dohan/shimei は 'bad unit kind'＝UI にも出さない）
const UNIT_KINDS = ["set", "extension", "vip_charge"] as const;
const UNIT_LABEL: Record<string, string> = { person: "/1名", table: "/1卓" };
type TimedKind = (typeof TIMED_KINDS)[number];
const DOW_LABELS = ["月", "火", "水", "木", "金", "土", "日"];
const yen = (n: number) => "¥" + n.toLocaleString();

const hmToMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const minToHm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** fn_set_pricing_rule / delete_pricing_rule の bad 系トークン対応表（docs/tmp の供出物が典拠）。 */
function ruleErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("first visit shadowed")) return firstVisitErrJa(msg) ?? msg; // ★0216（起票165・相談役 11/26 の便 K1）: 並べ替え（pricing_rule_reorder）と行の保存（set_pricing_rule）も DB が断る＝画面の柵より前に別のタブの古い画面から押したとき
  // ★332（裁定408 追補1）: set_pricing_rule_vip の止め
  if (msg.includes("bad vip_ext_amount")) return "延長 1 回あたりの額が不正です（0 以上の整数・「入店時に 1 回だけ」のときは空欄）";
  if (msg.includes("bad vip_timing")) return "VIPチャージのかかり方の指定が不正です";
  if (msg.includes("not vip rule")) return "VIPチャージの行ではありません（再読込してください）";
  if (msg.includes("bad fee kind")) return "料金種別が不正です";
  if (msg.includes("bad seat kind")) return "席種が不正です";
  if (msg.includes("bad dow")) return "曜日の指定が不正です（1つ以上選択してください）";
  if (msg.includes("bad time")) return "時間帯が不正です（開始→終了の順・営業日区切りを跨ぐ帯は2行に分けてください）";
  if (msg.includes("bad rank")) return "ランクの指定が不正です";
  if (msg.includes("inactive rank")) return "停止中のランクは指定できません";
  if (msg.includes("bad name")) return "表示名は40文字までです";
  // ★mig0130（裁定118）: 課金単位系トークン（kind 判定を先に）
  if (msg.includes("bad unit kind")) return "この料金種別には課金単位を設定できません";
  if (msg.includes("bad unit")) return "課金単位の指定が不正です";
  // ★mig0128（裁定116-2）: 区分系トークン
  if (msg.includes("bad category kind")) return "指名料には区分を設定できません";
  if (msg.includes("inactive category")) return "停止中の区分は新しく指定できません";
  if (msg.includes("bad category")) return "区分の指定が不正です（再読込してください）";
  if (!mig0224On() && msg.includes("too many extension")) return "延長パターンは 1 店 3 つまでです（既存を停止するか編集してください）"; // ★0173（裁定385）★0224（裁定508（提案））: 上限の撤去の後は DB が断らない＝和文も出さない
  if (msg.includes("bad default_ext")) return "既定にできるのは延長パターンだけです"; // ★0173
  if (msg.includes("bad amount")) return "金額は0以上で入力してください";
  if (msg.includes("bad duration")) return "分数の指定が不正です（1以上・セット/延長のみ）";
  if (msg.includes("bad priority")) return "優先順位が不正です";
  if (msg.includes("bad active")) return "状態の指定が不正です";
  if (msg.includes("not found")) return "対象のルールが見つかりません（再読込してください）";
  if (msg.includes("forbidden")) return "権限がありません";
  return errJaDict(msg); // ★2026-11-26（食い違い 55）: billing locked など英字のまま出さない
}

/** 帯（グループ）＝ (席種, 曜日, 時間帯) が同じルールの束。 */
type Band = {
  key: string; seat_kind: string | null; dow_mask: number | null;
  from: number | null; to: number | null;
  cells: Partial<Record<TimedKind, PricingRule>>;
  all: PricingRule[];           // 帯に属す全ルール（同 fee_kind 複数の2件目以降も含む）
  extraCount: number;           // UI 外で作られた同帯同種の2件目以降（プレビューで確認を促す）
  priority: number;             // 代表 priority＝min
  allActive: boolean;
  name: string | null;          // ★mig0107: 代表 name＝帯内で最初に見つかった非 null（ruleOrder 順）
  tax_category: string;         // ★mig0112: 代表税区分＝ruleOrder 順の最初の行（saveBand が3行へ同値を配る）
  category_id: string | null;   // ★mig0128（裁定R4）: 帯単位1値＝ruleOrder 順の最初の行（saveBand が3行へ同値を配る）
};

function bandKeyOf(r: PricingRule): string {
  // ★mig0128（裁定R4）: 区分は**解決条件＝帯の同一性の一部**（name/税区分は表示属性＝帯を分裂させないが、
  //   区分は「同じ窓・別区分の並置」が本体要件のため帯を分ける）。既存データは全 null＝キー不変＝挙動不変。
  return `${r.seat_kind ?? "*"}|${r.dow_mask ?? "*"}|${r.time_from_min ?? "*"}|${r.time_to_min ?? "*"}|${r.category_id ?? "*"}`;
}
const ruleOrder = (a: PricingRule, b: PricingRule) =>
  a.priority - b.priority || a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);

function bandsOf(rules: PricingRule[]): Band[] {
  const timed = rules.filter((r) => (TIMED_KINDS as readonly string[]).includes(r.fee_kind));
  const map = new Map<string, Band>();
  for (const r of [...timed].sort(ruleOrder)) {
    const key = bandKeyOf(r);
    let b = map.get(key);
    if (!b) {
      b = {
        key, seat_kind: r.seat_kind, dow_mask: r.dow_mask,
        from: r.time_from_min, to: r.time_to_min,
        cells: {}, all: [], extraCount: 0, priority: r.priority, allActive: true, name: null,
        tax_category: r.tax_category ?? "taxable_10", // ★mig0112: 代表＝最初の行（?? は旧キャッシュ行の保険）
        category_id: r.category_id ?? null, // ★mig0128: 代表＝最初の行（帯単位1値の前提・保存が3行へ同値を配る）
      };
      map.set(key, b);
    }
    b.all.push(r);
    const fk = r.fee_kind as TimedKind;
    if (!b.cells[fk]) b.cells[fk] = r; else b.extraCount++;
    b.priority = Math.min(b.priority, r.priority);
    b.allActive = b.allActive && r.is_active;
    // ★mig0107: 帯の代表 name＝ruleOrder 順で最初の非 null（saveBand が3行へ同じ名前を配るので通常は全行同値）
    if (b.name === null && r.name !== null) b.name = r.name;
  }
  /** ★mig0131（#55）実走で確立: priority は fee_kind ごとの独立系列（reorder が kind 内で 1..N 正規化）。
   *  min(priority) の帯間比較は kind 構成が非対称な帯（vip_charge を持つ帯と持たない帯の混在等）で破綻する
   *  （唯一の vip 帯は自系列で常に 1 になり最上位へ張り付く）。旧 0130 期の priority 再送回避はこれを偶然
   *  隠していたため、撤去と同時に並びを「kind 系列の合流」へ改める: 束縛は同一 kind 内の priority 大小のみ・
   *  無束縛の帯同士は現行比較（priority→from→key）＝既存の同値帯の表示順は不変。 */
  const cmp = (a: Band, b: Band) =>
    a.priority - b.priority || (a.from ?? -1) - (b.from ?? -1) || a.key.localeCompare(b.key);
  const before = new Map<string, Set<string>>([...map.keys()].map((k) => [k, new Set<string>()]));
  for (const fk of TIMED_KINDS) {
    const pri = new Map<string, number>(); // 帯 key → その kind の最小 priority
    for (const r of timed) if (r.fee_kind === fk) {
      const k = bandKeyOf(r);
      pri.set(k, Math.min(pri.get(k) ?? Infinity, r.priority));
    }
    const es = [...pri.entries()];
    for (const [ka, pa] of es) for (const [kb, pb] of es) if (pa < pb) before.get(kb)!.add(ka);
  }
  const out: Band[] = [];
  const done = new Set<string>();
  const rest = new Set(map.keys());
  while (rest.size > 0) {
    const ready = [...rest].filter((k) => [...before.get(k)!].every((x) => done.has(x)));
    // 系列が矛盾する場合（手動 priority の混在等）は ready が空＝現行比較で先頭を選び破綻を回避
    const pick = (ready.length ? ready : [...rest]).map((k) => map.get(k)!).sort(cmp)[0];
    out.push(pick);
    done.add(pick.key);
    rest.delete(pick.key);
  }
  return out;
}

export default function PricingBoard({ storeId, bizCutoffHm, initial, isOwner, flags }: {
  storeId: string; bizCutoffHm: string;
  // ★mig0144: stores の boolean 2 列（ext_shimei_enabled／dohan_auto_hon）＝トグルの初期値・owner のみ切替
  isOwner: boolean; flags: { ext_shimei_enabled: boolean; dohan_auto_hon: boolean };
  initial: { store: StoreFallback; rules: PricingRule[]; ranks: CastRank[] };
}) {
  const supabase = createClient();
  const store = initial.store;
  const cutoffMin = hmToMin(bizCutoffHm);
  // ★116-UI 段②b（裁定117・対応表 T1〜T4）: 3責務分割＝料金マスタ／料金適用ルール／会計設定。
  //   「基本料金」タブは器ごと廃止（中身は master/checkout へ移設・UI は分ける DB は分けない）。
  // ★裁定330（便 MC1）: 入口「料金・会計」のタブ（master-subnav）＝?tab=master／rules／checkout を初期タブにする（内側のピル 3 本と挙動は同じ・URL の無指定は従来の "master"）
  const sp = useSearchParams();
  const router = useRouter();
  const spTab = sp?.get("tab");
  const initTab: "master" | "rules" | "checkout" = spTab === "rules" || spTab === "checkout" || spTab === "master" ? spTab : "master";
  const [tab, setTab] = useState<"master" | "rules" | "checkout">(initTab);
  useEffect(() => { if (spTab === "rules" || spTab === "checkout" || spTab === "master") setTab(spTab); }, [spTab]);
  const [rules, setRules] = useState<PricingRule[]>(initial.rules);
  // ★M-144 ②: 店の定休日の曜日（営業時間の is_closed）＝帯の曜日で選べない
  const [closedDows, setClosedDows] = useState<number[]>([]);
  useEffect(() => { let alive = true; void (async () => {
    const { data } = await supabase.from("store_business_hours").select("dow").eq("store_id", storeId).eq("is_closed", true);
    if (alive) setClosedDows(((data ?? []) as { dow: number }[]).map((r) => maskBitOfBizDow(r.dow))); // ★M-144 直し: 営業時間の曜日（0 日）→ 帯の並び（0 月＝dow_mask の bit）
  })(); return () => { alive = false; }; }, [storeId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ranks, setRanks] = useState<CastRank[]>(initial.ranks);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const bands = bandsOf(rules);

  // 軸なし（席種/曜日/時間帯すべて null）の指名系ルール＝ランク別テーブルのセル実体
  const shimeiCell = (rankId: string | null, fk: "hon_shimei" | "jonai_shimei"): PricingRule | undefined =>
    rules.filter((r) => r.fee_kind === fk && r.rank_id === rankId
      && r.seat_kind === null && r.dow_mask === null && r.time_from_min === null)
      .sort(ruleOrder)[0];

  const buildRankVals = (rs: PricingRule[], rks: CastRank[]) => {
    const find = (rankId: string | null, fk: "hon_shimei" | "jonai_shimei") =>
      rs.filter((r) => r.fee_kind === fk && r.rank_id === rankId
        && r.seat_kind === null && r.dow_mask === null && r.time_from_min === null)
        .sort(ruleOrder)[0];
    const out: Record<string, { hon: string; jonai: string }> = {};
    for (const key of ["__default", ...rks.map((r) => r.id)]) {
      const rid = key === "__default" ? null : key;
      out[key] = {
        hon: find(rid, "hon_shimei")?.amount?.toString() ?? "",
        jonai: find(rid, "jonai_shimei")?.amount?.toString() ?? "",
      };
    }
    return out;
  };
  const [rankVals, setRankVals] = useState<Record<string, { hon: string; jonai: string }>>(
    () => buildRankVals(initial.rules, initial.ranks));
  const [newRankName, setNewRankName] = useState("");
  // D2-4（mig0085）: ランク削除の参照数（casts.rank_id）。pricing_rules 側は手元の rules から数える。
  const [rankCastRefs, setRankCastRefs] = useState<Record<string, number>>({});

  async function reload() {
    const [{ data: rs }, { data: rks }] = await Promise.all([
      supabase.from("pricing_rules").select("*").eq("store_id", storeId)
        .order("priority").order("created_at").order("id"),
      supabase.from("cast_ranks").select("id, name, sort_order, is_active").eq("store_id", storeId)
        .order("sort_order").order("name"),
    ]);
    const nr = (rs ?? []) as PricingRule[];
    const nk = (rks ?? []) as CastRank[];
    setRules(nr);
    setRanks(nk);
    setRankVals(buildRankVals(nr, nk));
    // D2-4: 割当キャスト数（RLS スコープ内・rank_id 非 null のみ）
    const { data: cr } = await supabase.from("casts").select("rank_id").not("rank_id", "is", null);
    const refs: Record<string, number> = {};
    for (const c of (cr ?? []) as { rank_id: string }[]) refs[c.rank_id] = (refs[c.rank_id] ?? 0) + 1;
    setRankCastRefs(refs);
  }

  const nextPriority = (fk: string) =>
    rules.filter((r) => r.fee_kind === fk).reduce((mx, r) => Math.max(mx, r.priority), 0) + 1 || 100;

  /** set_pricing_rule の引数を組んで呼ぶ（原則7＝全値明示）。 */
  async function upsertRule(p: {
    id: string | null; fee_kind: string; seat_kind: string | null; dow_mask: number | null;
    from: number | null; to: number | null; rank_id: string | null;
    amount: number; duration_min: number | null; priority: number; is_active: boolean;
    billing_unit: string | null; // ★mig0130: **必須＝常に明示送信**（update は billing_unit を常に書く＝
                                 //   省略で null 上書きになる罠の構造排除。dohan/shimei は null 固定）。
    name?: string | null;  // ★mig0107: 省略＝送らない（DEFAULT NULL で解決）
    tax_category: string;  // ★mig0112（C3）: **必須＝常に明示送信**。省略すると update 経路で
                           //   DEFAULT 'taxable_10' が効き既存 exempt 行が黙って課税へ戻る（原則7 の型）。
    category_id: string | null; // ★mig0128: **必須＝常に明示送信**（update は category_id を常に書く＝
                                //   省略で null 上書きになる tax_category と同じ罠を構造的に排除。shimei は null 固定）。
    ext_pct?: { fee: number; back: number } | null; // ★束 E-3（U9）: 延長の行の割合（null＝送らない＝今の値のまま）
    is_default_ext?: boolean;   // ★0173（裁定385・便 P173）: 延長の既定（省略＝false＝常に明示送信・update で既定が外れないよう呼び手は現値を渡す）
  }): Promise<string | null> {
    const { data, error } = await supabase.rpc("set_pricing_rule", {
      p_id: p.id, p_store_id: storeId, p_fee_kind: p.fee_kind, p_seat_kind: p.seat_kind,
      p_dow_mask: p.dow_mask, p_time_from_min: p.from, p_time_to_min: p.to,
      p_rank_id: p.rank_id, p_amount: p.amount, p_duration_min: p.duration_min,
      p_priority: p.priority, p_is_active: p.is_active,
      p_tax_category: p.tax_category,
      p_category_id: p.category_id,
      p_billing_unit: p.billing_unit,
      p_is_default_ext: p.is_default_ext ?? false, // ★0173（裁定385）
      ...(mig0279On() && p.ext_pct ? { p_ext_fee_pct: p.ext_pct.fee, p_ext_back_pct: p.ext_pct.back } : {}), // ★束 E-3（U9）
      // ★mig0107: name を渡した呼び出しだけ p_name を足す（渡さないと関数が空にする＝今ある行の保存では必ず渡す）。
      ...(p.name !== undefined ? { p_name: p.name } : {}),
    });
    lastRuleIdRef.current = error ? null : ((data as string | null) ?? p.id); // ★332: 保存した行の番号（新しい行は関数の返り）
    return error ? ruleErrJa(error.message) : null;
  }

  /** ★12/25（相談役 14:50）: 切り替えの直前に、今の行を読み直す（画面を開いた時の古い値を送り返さない）。読めない・行が無い時は知らせて null＝何も送らない。 */
  async function freshRules(ids: string[]): Promise<PricingRule[] | null> {
    const { data, error } = await supabase.from("pricing_rules").select("*").eq("store_id", storeId).in("id", ids);
    if (error) { setMsg("今の料金を読めないため、変えていません。もう一度押してください"); return null; }
    const got = (data ?? []) as PricingRule[];
    if (ids.some((id) => !got.some((r) => r.id === id))) { setMsg("ほかの端末で料金が変わったため、一覧を読み直しました。もう一度押してください"); await reload(); return null; }
    return ids.map((id) => got.find((r) => r.id === id)!);
  }
  /** ★12/25（相談役 14:50）: 今の行の値を全部送り、over の印だけを変える（表示名と既定の延長は、送らないと関数が空にする。延長の割合は送らない＝今の値のまま）。 */
  async function resendRule(r: PricingRule, over: { is_active?: boolean; is_default_ext?: boolean }): Promise<string | null> {
    return upsertRule({
      id: r.id, fee_kind: r.fee_kind, seat_kind: r.seat_kind, dow_mask: r.dow_mask,
      from: r.time_from_min, to: r.time_to_min, rank_id: r.rank_id,
      amount: r.amount, duration_min: r.duration_min, priority: r.priority, is_active: over.is_active ?? r.is_active,
      name: r.name ?? null,
      tax_category: r.tax_category ?? "taxable_10", // ★mig0112: 既存値を明示再送（原則7）
      category_id: r.category_id ?? null, // ★mig0128: 既存値を明示再送（停止中区分でも同値再送は据え置き＝成功）
      billing_unit: r.billing_unit ?? null, // ★mig0130: 既存値を明示再送（原則7）
      is_default_ext: over.is_default_ext ?? r.is_default_ext ?? false,
    });
  }

  // ── 帯編集モーダル ──────────────────────────────────────────────
  const [modalOpen, setModalOpen] = useState(false);
  const [editKey, setEditKey] = useState<string | null>(null); // null=新規
  const [mSeat, setMSeat] = useState("");
  const [mDays, setMDays] = useState<boolean[]>(Array(7).fill(true));
  const [mFrom, setMFrom] = useState("");
  const [mTo, setMTo] = useState("");
  const [mSetFee, setMSetFee] = useState("");
  const [mSetMin, setMSetMin] = useState("");
  const [mExtFee, setMExtFee] = useState("");
  const [mExtMin, setMExtMin] = useState("");
  const [mExtPct, setMExtPct] = useState<string>(""); // ★束 E-3（U9）: "fee/back"（""＝今の値のまま）
  const [mDohan, setMDohan] = useState("");
  const [mVip, setMVip] = useState("");        // ★mig0130（裁定118）: VIPチャージ（額のみ・duration なし）
  // ★mig0130: 課金単位（fee_kind ごと・""=null=店の設定に従う。dohan/shimei は対象外）
  const [mUnitSet, setMUnitSet] = useState("");
  const [mUnitExt, setMUnitExt] = useState("");
  const [mUnitVip, setMUnitVip] = useState("");
  // ★332（裁定408 追補1）: VIPチャージのかかり方（セットごと／入店時に 1 回だけ）と「延長 1 回あたり」（空欄＝足さない）
  const [mVipTiming, setMVipTiming] = useState("per_set");
  const [mVipExt, setMVipExt] = useState("");
  const lastRuleIdRef = useRef<string | null>(null);
  const [mActive, setMActive] = useState(true);
  const [mName, setMName] = useState("");   // ★mig0107（P-1）: 帯の表示名（任意・空＝null 送信）
  const [mTax, setMTax] = useState("taxable_10"); // ★mig0112（C3）: 帯の税区分（UI 露出3値・taxable_8 は準備中＝裁定90-②）
  const [mCat, setMCat] = useState("");     // ★mig0128（裁定R4）: 帯の料金区分（""=全区分・帯単位1値＝3行へ同値配布）

  // ── ★C4 §6-5（mig0113・裁定90/91）: 店舗税設定（会計ルールタブ・set_store_tax_config 結線）──
  //   原則7＋教訓43 型: 保存は**常に7引数全値明示**（省略で default に戻る事故を UI から構造的に排除）。
  const [tBts, setTBts] = useState(store.business_tax_status);
  const [tPd, setTPd] = useState(store.price_display);
  const [tInv, setTInv] = useState(store.invoice_status);
  const [tReg, setTReg] = useState(store.invoice_reg_no ?? "");
  const [tRnd, setTRnd] = useState(store.tax_rounding);
  const [tSurOn, setTSurOn] = useState(store.card_surcharge_rate !== null);
  const [tSurRate, setTSurRate] = useState(store.card_surcharge_rate === null ? "" : String(store.card_surcharge_rate));
  const [tSurAck, setTSurAck] = useState(false); // 裁定87 第2層＝有効化時の契約確認チェック
  // ★0160（起票96・T6・便 M4-4）: 契約確認の記録＝店設定 contract_ack（set_store_mine_settings・owner／manager）。有効化の保存でチェック済みなら true を記録・ON/OFF でも直接切替
  const [ackRecorded, setAckRecorded] = useState<boolean>(mineSettingsOf(store.settings_json).contract_ack);
  const [ackBusy, setAckBusy] = useState(false);
  async function recordContractAck(on: boolean) {
    if (ackBusy) return;
    setAckBusy(true);
    const { error } = await supabase.rpc("set_store_mine_settings", { p_store_id: storeId, p_settings: { contract_ack: on } });
    setAckBusy(false);
    if (error) { setTaxMsg(`契約確認の記録に失敗: ${mineSettingsErrJa(error.message)}`); return false; }
    setAckRecorded(on);
    return true;
  }
  const [taxSavedSur, setTaxSavedSur] = useState<number | null>(store.card_surcharge_rate); // 保存済み値（有効化の判定用）
  // ★便 X13-G W-17: お客様に請求するカード手数料＝店設定 pay_fee_rates.card（整数 %・0＝加算しない）。税設定とは別の保存（set_store_profile の 1 キー）
  const feeRatesSaved = payFeeRatesOf(store.settings_json);
  const [feeSaved, setFeeSaved] = useState<number>(feeRatesSaved.card);
  const [feeOn, setFeeOn] = useState<boolean>(feeRatesSaved.card > 0);
  const [feeRate, setFeeRate] = useState<string>(String(feeRatesSaved.card > 0 ? feeRatesSaved.card : 10));
  const [feeBusy, setFeeBusy] = useState(false);
  const [feeMsg, setFeeMsg] = useState<string | null>(null);
  const [feeAck, setFeeAck] = useState(false);
  const feeNow = feeOn ? Number(feeRate) : 0;
  const feeDirty = feeNow !== feeSaved;
  async function saveCardFee() {
    setFeeMsg(null);
    if (feeOn && (!Number.isInteger(feeNow) || feeNow < 1 || feeNow > 100)) { setFeeMsg("率は 1〜100 の整数%で入力してください"); return; }
    if (feeOn && feeSaved === 0 && !ackRecorded && !feeAck) { setFeeMsg("お客様への加算を有効にするには、加盟店契約の確認のチェックが必要です"); return; }
    setFeeBusy(true);
    const { error } = await supabase.rpc("set_store_profile", { p_store_id: storeId, p_patch: { pay_fee_rates: { ...feeRatesSaved, card: feeNow } } });
    setFeeBusy(false);
    if (error) { setFeeMsg(taxErrJa(error.message)); return; }
    if (feeOn && feeSaved === 0 && feeAck && !ackRecorded) { const ok = await recordContractAck(true); if (!ok) return; }
    setFeeSaved(feeNow); setFeeAck(false);
    setFeeMsg(feeOn ? `お客様への加算（カード ${feeNow}%）を保存しました${mig0282On() ? "（入金のまだ無い伝票は次の入金から。入金のあった伝票は最初の入金の時の率のままです）" : "（次の入金から伝票に加算されます）"}` : "お客様への加算を無効にしました");
  }
  // 税設定の未保存（節の中の値だけ）
  const taxSaved = { bts: store.business_tax_status, pd: store.price_display, inv: store.invoice_status, reg: store.invoice_reg_no ?? "", rnd: store.tax_rounding };
  const [taxBase, setTaxBase] = useState(taxSaved);
  const taxDirty = tBts !== taxBase.bts || tPd !== taxBase.pd || tInv !== taxBase.inv || tReg.trim() !== taxBase.reg || tRnd !== taxBase.rnd;
  const [regErr, setRegErr] = useState<string | null>(null);
  useEffect(() => {
    if (!taxDirty && !feeDirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [taxDirty, feeDirty]);
  const [taxBusy, setTaxBusy] = useState(false);
  const [taxMsg, setTaxMsg] = useState<string | null>(null);

  function taxErrJa(msg: string): string {
    if (msg.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご利用プランが停止中のため保存できません」＝辞書 lib/nox/errors の字へ */;
    if (msg.includes("invoice requires taxable")) return "インボイス登録は課税事業者のみ選択できます";
    if (msg.includes("registration number required")) return "インボイス登録済みの場合は登録番号が必要です";
    if (msg.includes("bad registration number")) return "登録番号は T＋数字13桁で入力してください";
    if (msg.includes("bad tax config")) return "税設定の値が不正です";
    if (msg.includes("forbidden")) return "権限がありません";
    return msg;
  }

  async function saveTaxConfig() {
    setTaxMsg(null); setRegErr(null);
    const reg = tReg.trim();
    // ★便 X13-G W-17 ②: エラーは該当の欄の直下（regErr）と保存ボタンの近く（taxMsg）の両方
    // ★裁定512-23（#296）: 免税事業者で外税は選べない（画面で止める・set_store_tax_config は変えない）
    if (tBts === "exempt" && tPd === "tax_excluded") { setTaxMsg(EXEMPT_EXCLUDED_ERR); return; }
    if (tInv === "registered" && tBts !== "taxable") { setTaxMsg("インボイス登録は課税事業者のみ選択できます"); return; }
    if (tInv === "registered" && reg === "") { setRegErr("インボイス登録済みの場合は登録番号が必要です"); setTaxMsg("登録番号を入力するか、インボイスを「未登録」にしてください"); return; }
    if (reg !== "" && !/^T[0-9]{13}$/.test(reg)) { setRegErr("登録番号は T＋数字13桁で入力してください"); setTaxMsg("登録番号の形を確認してください"); return; }
    if (tPd !== taxBase.pd && !confirm(priceDisplaySwitchConfirmOf(taxBase.pd, tPd))) return; // ★束 N1（12/3・312 案 A）: 価格表示を切り替える時だけ＝額は換算しない事を確かめる（やめたら何も送らない）
    const surRate: number | null = null; // ★147（裁定573-8・束 N2）: 旧「お客様へ加算」の率（card_surcharge_rate）は送り返さない＝税設定を保存すると消える（今のカード手数料は pay_fee_rates.card・7 引数全値明示は不変）。前：保存済みの値（taxSavedSur）をそのまま送っていた
    setTaxBusy(true);
    const { error } = await supabase.rpc("set_store_tax_config", {
      p_store_id: storeId,
      p_business_tax_status: tBts,
      p_price_display: tPd,
      p_invoice_status: tInv,
      p_invoice_reg_no: reg === "" ? null : reg,
      p_tax_rounding: tRnd,
      p_card_surcharge_rate: surRate,
    });
    setTaxBusy(false);
    if (error) { setTaxMsg(taxErrJa(error.message)); return; }
    setTaxSavedSur(surRate);
    setTaxBase({ bts: tBts, pd: tPd, inv: tInv, reg, rnd: tRnd });
    setTaxMsg(taxSavedTextOf(rules0175On(), mig0282On())); // ★束 N1 門の前（12/3 決め 8-4）: 今の動きどおりの字（丸めは開いている伝票にも効く＝0175 ★29・フラグ false は今の字のまま）
  }
  // ★便 SH-UI-c2 C2-15 ③: 「税・サービス料を保存」＝サ料率（PricingPanel の save＝set_store_pricing）→税設定（set_store_tax_config）の順に 1 ボタンで
  const serviceSaveRef = useRef<(() => Promise<boolean>) | null>(null);
  async function saveTaxAndService() {
    const ok = serviceSaveRef.current ? await serviceSaveRef.current() : true;
    if (!ok) { setTaxMsg("サービス料率の保存に失敗したため、税設定は保存していません"); return; }
    await saveTaxConfig();
  }
  const [mErr, setMErr] = useState<string | null>(null);

  // ── ★裁定116（mig0127）: 料金区分マスタ（一覧＋追加/編集モーダル）──────────
  //   書込は set_pricing_category 専任（削除ボタンは置かない＝is_active false 運用・設計書 v2 §7）。
  //   ルール編集フォームへの区分セレクタは 116-UI レーン送り＝ここではマスタ管理のみ。
  type PricingCategory = { id: string; name: string; sort: number; is_active: boolean; first_visit?: boolean /* ★0210 v2: 旗の後ろでだけ読む */ };
  const [cats, setCats] = useState<PricingCategory[]>([]);
  /** ★0210 v2（相談役 11/25 の便 F【F5】の決め）: 保存の後の行で、初回の区分のセットの行（2 つの選択を決めた行）が新しく当たらない並びになるなら理由（止める）。旗 false＝null（今のまま） */
  const shadowGuard = (after: PricingRule[]): string | null =>
    mig0210On() ? firstVisitShadowBlockOf(rules, after, cats.filter((c) => c.first_visit && c.is_active).map((c) => c.id), cutoffMin) : null;
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catEditId, setCatEditId] = useState<string | null>(null); // null=新規
  const [cName, setCName] = useState("");
  const [cActive, setCActive] = useState(true);
  const [cErr, setCErr] = useState<string | null>(null);
  // ★裁定R2（116-UI×v3）: sort は内部表現＝UI 非露出。並びは ∧∨（priority 非露出と同思想）。

  function catErrJa(msg: string | undefined): string {
    if (!msg) return "不明なエラー";
    if (msg.includes("duplicate name")) return "同名の区分があります";
    if (msg.includes("bad name")) return "区分名は1〜40文字で入力してください";
    if (msg.includes("bad sort")) return "表示順は数値で入力してください";
    if (msg.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご利用プランが停止中のため保存できません」＝辞書 lib/nox/errors の字へ */;
    if (msg.includes("not found")) return "対象の区分が見つかりません（再読込してください）";
    if (msg.includes("forbidden")) return "権限がありません";
    return msg;
  }
  const loadCats = useCallback(async () => {
    const { data } = await supabase.from("pricing_categories")
      .select((mig0210On() ? "id, name, sort, is_active, first_visit" : "id, name, sort, is_active") as "id, name, sort, is_active").eq("store_id", storeId) // ★0210 v2: 初回の印（旗の後ろ）
      .order("sort").order("name");
    setCats((data ?? []) as unknown as PricingCategory[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  useEffect(() => { void loadCats(); }, [loadCats]);

  function openNewCat() {
    setCatEditId(null); setCName(""); setCActive(true); setCErr(null); setCatModalOpen(true);
  }
  function openEditCat(c: PricingCategory) {
    setCatEditId(c.id); setCName(c.name); setCActive(c.is_active); setCErr(null);
    setCatModalOpen(true);
  }
  async function saveCat() {
    setCErr(null);
    if (cName.trim() === "") { setCErr("区分名を入力してください"); return; }
    // ★裁定R2: sort は内部割当＝新規は末尾（max+10）・編集は現値保持（並び替えは ∧∨ が担う）
    const sortN = catEditId !== null
      ? (cats.find((c) => c.id === catEditId)?.sort ?? 100)
      : (cats.length ? Math.max(...cats.map((c) => c.sort)) + 10 : 100);
    setBusy(true);
    const { error } = await supabase.rpc("set_pricing_category", {
      p_id: catEditId, p_store_id: storeId, p_name: cName.trim(), p_sort: sortN, p_is_active: cActive,
    });
    setBusy(false);
    if (error) { setCErr(catErrJa(error.message)); return; }
    setCatModalOpen(false);
    setMsg(catEditId !== null ? "料金区分を更新しました" : "料金区分を追加しました");
    await loadCats();
  }
  /** ★裁定R2: 区分の ∧∨＝入替え後の全行へ sort を 10 刻みで再割当（name/active は現値明示＝原則7）。 */
  async function moveCat(index: number, dir: -1 | 1) {
    const ids = swapAdjacent(cats.map((c) => c.id), index, dir);
    if (!ids || busy) return;
    const byId = new Map(cats.map((c) => [c.id, c]));
    setBusy(true);
    for (let i = 0; i < ids.length; i++) {
      const c = byId.get(ids[i])!;
      const newSort = (i + 1) * 10;
      if (c.sort === newSort) continue;
      const { error } = await supabase.rpc("set_pricing_category", {
        p_id: c.id, p_store_id: storeId, p_name: c.name, p_sort: newSort, p_is_active: c.is_active,
      });
      if (error) { setMsg(catErrJa(error.message)); break; }
    }
    setBusy(false);
    await loadCats();
  }

  function openNewBand() {
    setEditKey(null); setMSeat(""); setMDays(openDaysOf(closedDows)); // ★M-144 ②: 新しい帯の既定＝定休日以外
    setMFrom(""); setMTo(""); setMSetFee(""); setMSetMin(""); setMExtFee(""); setMExtMin(""); setMExtPct("");
    setMDohan(""); setMVip(""); setMUnitSet(""); setMUnitExt(""); setMUnitVip("");
    setMVipTiming("per_set"); setMVipExt(""); // ★332
    setMActive(true); setMName(""); setMTax("taxable_10"); setMCat(""); setMErr(null); setModalOpen(true);
  }
  function openEditBand(b: Band) {
    setEditKey(b.key);
    setMSeat(b.seat_kind ?? "");
    setMDays(DOW_LABELS.map((_, i) => !closedDows.includes(i) && (b.dow_mask === null ? true : ((b.dow_mask >> i) & 1) === 1))); // ★M-144 ②: 定休日は選んでいない扱い（保存で外れる）
    setMFrom(b.from === null ? "" : minToHm(b.from));
    setMTo(b.to === null ? "" : minToHm(b.to));
    setMSetFee(b.cells.set ? String(b.cells.set.amount) : "");
    setMSetMin(b.cells.set?.duration_min != null ? String(b.cells.set.duration_min) : "");
    setMExtFee(b.cells.extension ? String(b.cells.extension.amount) : "");
    setMExtMin(b.cells.extension?.duration_min != null ? String(b.cells.extension.duration_min) : "");
    setMExtPct(b.cells.extension?.ext_fee_pct != null && b.cells.extension?.ext_back_pct != null ? `${b.cells.extension.ext_fee_pct}/${b.cells.extension.ext_back_pct}` : ""); // ★束 E-3（U9）
    setMDohan(b.cells.dohan ? String(b.cells.dohan.amount) : "");
    setMVip(b.cells.vip_charge ? String(b.cells.vip_charge.amount) : "");
    setMUnitSet(b.cells.set?.billing_unit ?? "");
    setMUnitExt(b.cells.extension?.billing_unit ?? "");
    setMUnitVip(b.cells.vip_charge?.billing_unit ?? "");
    setMVipTiming(b.cells.vip_charge?.vip_timing === "on_entry" ? "on_entry" : "per_set"); // ★332: 今の値を見せる（初期設定で入れた値もここで直せる）
    setMVipExt(b.cells.vip_charge?.vip_ext_amount != null ? String(b.cells.vip_charge.vip_ext_amount) : "");
    setMActive(b.allActive);
    setMName(b.name ?? "");
    setMTax(b.tax_category); // ★mig0112: taxable_8 の既存行も値は保持して見せる（保存も同値なら無害）
    setMCat(b.category_id ?? ""); // ★mig0128: 帯の現値（停止中区分でも現値として保持＝同値再送は据え置き）
    setMErr(null);
    setModalOpen(true);
  }

  // ★from=to=cutoff は「終日の帯」として合法（半開区間の帰結）＝保存可・警告のみ（設計書 §1-2）
  const cutoffWholeDay = mFrom !== "" && mTo !== "" && mFrom === mTo && hmToMin(mFrom) === cutoffMin;

  async function saveBand() {
    setMErr(null);
    if ((mFrom === "") !== (mTo === "")) { setMErr("開始と終了は両方入力してください（終日は両方空欄）"); return; }
    if (!mDays.some((on, i) => on && !closedDows.includes(i))) { setMErr("曜日を1つ以上選択してください（定休日の曜日は選べません）"); return; }
    if (mSetFee === "" && mExtFee === "" && mDohan === "" && mVip === "") { setMErr("セット・延長・同伴・VIPチャージのいずれかの料金を入力してください"); return; }
    if (mVip !== "" && mSeat !== "VIP") { setMErr(VIP_SEAT_REQUIRED_ERR); return; } // ★裁定511-20（#333）
    const dow = maskOfDays(mDays, closedDows); // ★M-144 ②: 営業日を全部選んだら毎日（null）・定休日は入れない
    const from = mFrom === "" ? null : hmToMin(mFrom);
    const to = mTo === "" ? null : hmToMin(mTo);
    const band = editKey !== null ? bands.find((b) => b.key === editKey) : undefined;
    { // ★0210 v2（【F5】の決め）: 保存の後に初回の区分のセットの行が当たらない並びになるなら、送る前に止めて理由を出す（セットの行だけを見る＝延長・同伴・VIP は当たりの判定に関わらない）
      const ex = band?.cells.set;
      const base = rules.filter((r) => !band || !band.all.some((x) => x.id === r.id));
      const others = band ? band.all.filter((x) => x.fee_kind !== "set") : [];
      const setRow: PricingRule[] = mSetFee === "" ? [] : [{ ...(ex ?? { id: "__new_set", created_at: "", name: null, tax_category: mTax, billing_unit: null, amount: 0, duration_min: null }), fee_kind: "set", seat_kind: mSeat === "" ? null : mSeat,
        dow_mask: maskOfDays(mDays, closedDows), time_from_min: mFrom === "" ? null : hmToMin(mFrom), time_to_min: mTo === "" ? null : hmToMin(mTo), rank_id: null, category_id: mCat === "" ? null : mCat,
        priority: ex?.priority ?? nextPriority("set"), is_active: mActive } as PricingRule];
      const block = shadowGuard([...base, ...others.map((x) => ({ ...x, is_active: mActive })), ...setRow]);
      if (block) { setMErr(block); return; }
    }

    // fee_kind ごとに upsert / delete へ分解（額 空欄＝その fee_kind のルールなし）
    // ★mig0130: vip_charge を4枠目へ（額のみ・duration なし＝DB check2 と整合）。unit は fee_kind 別（""=null=店既定）
    const plan: Array<{ fk: TimedKind; fee: string; min: string; unit: string }> = [
      { fk: "set", fee: mSetFee, min: mSetMin, unit: mUnitSet },
      { fk: "extension", fee: mExtFee, min: mExtMin, unit: mUnitExt },
      { fk: "dohan", fee: mDohan, min: "", unit: "" },
      { fk: "vip_charge", fee: mVip, min: "", unit: mUnitVip },
    ];
    setBusy(true);
    for (const { fk, fee, min, unit } of plan) {
      const existing = band?.cells[fk];
      if (fee === "") {
        if (existing) {
          const { error } = await supabase.rpc("delete_pricing_rule", { p_id: existing.id });
          if (error) { setMErr(`${fk}: ${ruleErrJa(error.message)}`); setBusy(false); await reload(); return; }
        }
        continue;
      }
      if (!mig0224On() /* ★0224: 上限の撤去の後は先回りしない */ && fk === "extension" && !existing && rules.filter((r) => r.fee_kind === "extension" && r.is_active).length >= 3) { setMErr("延長パターンは 3 件までです（既存を停止するか編集してください）"); setBusy(false); return; } // ★連続便 3 追補 P-10 ④: 4 件目は送らない（RPC 'too many extension' の先回り）
      const err = await upsertRule({
        id: existing?.id ?? null, fee_kind: fk, seat_kind: mSeat === "" ? null : mSeat,
        dow_mask: dow, from, to, rank_id: null,
        amount: Number(fee),
        duration_min: fk === "dohan" || fk === "vip_charge" ? null : (min === "" ? null : Number(min)),
        priority: existing?.priority ?? nextPriority(fk),
        is_active: mActive,
        billing_unit: fk === "dohan" ? null : (unit === "" ? null : unit), // ★mig0130: dohan は単位非対応
        // ★mig0107（P-1）: 1帯の最大3行（set/extension/dohan）へ同じ表示名を配る。
        //   bandKeyOf は不変＝名前で帯を分裂させない（帯の同一性は席種/曜日/時間帯のみで決まる）。
        name: mName.trim() === "" ? null : mName.trim(),
        tax_category: mTax, // ★mig0112: 表示名と同じく3行へ同値を配る（bandKeyOf 不変＝税区分で帯を分裂させない）
        category_id: mCat === "" ? null : mCat, // ★mig0128（裁定R4）: 帯単位1値＝3行へ同値を配る（""=全区分）
        is_default_ext: fk === "extension" ? (existing?.is_default_ext ?? false) : false, // ★0173（裁定385）: 既定は維持（切替は下の「延長パターン」から）
        ext_pct: fk === "extension" && mExtPct !== "" ? { fee: Number(mExtPct.split("/")[0]), back: Number(mExtPct.split("/")[1]) } : null, // ★束 E-3（U9）
      });
      if (err) { setMErr(`${fk === "set" ? "セット" : fk === "extension" ? "延長" : fk === "dohan" ? "同伴" : "VIPチャージ"}: ${err}`); setBusy(false); await reload(); return; }
      if (fk === "vip_charge") { // ★332（裁定408 追補1）: かかり方と「延長 1 回あたり」＝今の値と違うときだけ set_pricing_rule_vip（新しい行の今の値＝列の既定＝セットごと・空）
        const timing = mVipTiming === "on_entry" ? "on_entry" : "per_set";
        const extN = timing === "per_set" && mVipExt !== "" ? Number(mVipExt) : null;
        const curTiming = existing ? (existing.vip_timing === "on_entry" ? "on_entry" : "per_set") : "per_set";
        const curExt = existing ? (existing.vip_ext_amount ?? null) : null;
        const vid = existing?.id ?? lastRuleIdRef.current;
        if (vid && (timing !== curTiming || extN !== curExt)) {
          const { error: vErr } = await supabase.rpc("set_pricing_rule_vip", { p_id: vid, p_vip_timing: timing, p_vip_ext_amount: extN });
          if (vErr) { setMErr(`VIPチャージ: ${ruleErrJa(vErr.message)}`); setBusy(false); await reload(); return; }
        }
      }
    }
    setBusy(false);
    setModalOpen(false);
    setMsg(editKey !== null ? "時間帯料金を更新しました" : "時間帯料金を追加しました");
    await reload();
  }

  async function deleteBand() {
    const band = editKey !== null ? bands.find((b) => b.key === editKey) : undefined;
    if (!band) { setModalOpen(false); return; }
    setBusy(true);
    for (const r of band.all) {
      const { error } = await supabase.rpc("delete_pricing_rule", { p_id: r.id });
      if (error) { setMErr(ruleErrJa(error.message)); setBusy(false); await reload(); return; }
    }
    setBusy(false);
    setModalOpen(false);
    setMsg("時間帯料金を削除しました");
    await reload();
  }

  /** 状態トグル＝帯内の全ルールを is_active 反転で再送（ほかの値は、押した時に読み直した今の値のまま＝原則7）。 */
  async function toggleBand(b: Band) {
    const block = shadowGuard(rules.map((r) => (b.all.some((x) => x.id === r.id) ? { ...r, is_active: !b.allActive } : r))); // ★0210 v2（【F5】）
    if (block) { setMsg(block); return; }
    setBusy(true);
    const now = await freshRules(b.all.map((r) => r.id));
    if (!now) { setBusy(false); return; }
    for (const r of now) {
      const err = await resendRule(r, { is_active: !b.allActive });
      if (err) { setMsg(err); setBusy(false); await reload(); return; }
    }
    setBusy(false);
    await reload();
  }

  /** ∧∨＝帯順の入れ替えを fee_kind ごとの reorder（全件配列）へ分解。
   *  ★mig0131（#55）: whitelist 是正済み＝vip_charge も正規 RPC で回す（0130 期の priority 再送回避は撤去）。 */
  async function moveBand(index: number, dir: -1 | 1) {
    const order = swapAdjacent(bands.map((b) => b.key), index, dir);
    if (!order || busy) return;
    await applyBandOrder(order);
  }

  /** ★裁定515-3（11/27 Agoora）: 帯の並び（key の全件）を fee_kind ごとの pricing_rule_reorder へ分解して送る（∧∨ と「この行を上へ動かす」の共用・関数は変えない・成功で true）。 */
  async function applyBandOrder(order: string[]): Promise<boolean | undefined> {
    const byKey = new Map(bands.map((b) => [b.key, b]));
    { // ★0210 v2（【F5】）: 並べ替え（pricing_rule_reorder＝fee_kind ごとに 1..N）の後に初回の行が当たらない並びになるなら止める（止めたら undefined＝送らない）
      const setIds = order.flatMap((k) => (byKey.get(k)?.all ?? []).filter((r) => r.fee_kind === "set").sort(ruleOrder).map((r) => r.id));
      const block = shadowGuard(rules.map((r) => (r.fee_kind === "set" && setIds.includes(r.id) ? { ...r, priority: setIds.indexOf(r.id) + 1 } : r)));
      if (block) { setMsg(block); return; }
    }
    setBusy(true);
    let okAll = true;
    for (const fk of TIMED_KINDS) {
      const ids = order.flatMap((k) =>
        (byKey.get(k)?.all ?? []).filter((r) => r.fee_kind === fk).sort(ruleOrder).map((r) => r.id));
      if (ids.length === 0) continue;
      const { error } = await supabase.rpc("pricing_rule_reorder", {
        p_store_id: storeId, p_fee_kind: fk, p_ids: ids,
      });
      if (error) { setMsg(reorderErrJa(error.message)); okAll = false; break; }
    }
    setBusy(false);
    await reload();
    return okAll;
  }

  /** ★裁定515-3: 当たらない下の帯を、それを覆う一番上の帯のすぐ上へ（確認の窓は出さない＝∧∨ と同じ・権限は関数が決める＝∧∨ と同じ） */
  async function fixShadow(s: BandShadow) {
    if (busy) return;
    const order = bandShadowFixOrderOf(bands.map((b) => b.key), s);
    if (!order) { setMsg("一覧が古くなっています。再読込してください"); await reload(); return; }
    if (await applyBandOrder(order)) setMsg(BAND_SHADOW_DONE_JA);
  }

  // ── ランク別指名料金（tab-base・修正a）─────────────────────────
  async function saveRankRow(key: string) {
    const rankId = key === "__default" ? null : key;
    const vals = rankVals[key] ?? { hon: "", jonai: "" };
    setBusy(true);
    for (const [fk, v] of [["hon_shimei", vals.hon], ["jonai_shimei", vals.jonai]] as const) {
      const existing = shimeiCell(rankId, fk);
      if (v === "") {
        if (existing) {
          const { error } = await supabase.rpc("delete_pricing_rule", { p_id: existing.id });
          if (error) { setMsg(ruleErrJa(error.message)); setBusy(false); await reload(); return; }
        }
        continue;
      }
      const err = await upsertRule({
        id: existing?.id ?? null, fee_kind: fk, seat_kind: null, dow_mask: null,
        from: null, to: null, rank_id: rankId,
        amount: Number(v), duration_min: null,
        // ★裁定80: 既定（rank_id null）行は priority 200・ランク行は 100 固定＝ランク行が必ず先に当たる。
        //   既存値は引き継がない（旧行が 100 で作られていても保存で 200 へ揃う）。
        //   pricing_resolve_core は特異性加点を持たない（priority→created_at→id のみ）ため、
        //   優先はこの数値だけで決まる。★∧∨ の pricing_rule_reorder は TIMED_KINDS
        //   （set/extension/dohan）専用＝指名料の priority を 1..N へ振り直す経路は無い。
        priority: rankId === null ? 200 : 100, is_active: true,
        name: existing?.name ?? null, // ★12/25: 名前の欄は無い＝今の名前を送り返す（送らないと関数が空にする）
        tax_category: existing?.tax_category ?? "taxable_10", // ★mig0112: 既存値保持・新規は既定（指名料に税区分 UI は置かない）
        category_id: null, // ★mig0128（D3）: shimei 系は区分非対応＝null 固定（セレクタも置かない・'bad category kind' の UI 前置）
        billing_unit: null, // ★mig0130: shimei 系は単位非対応＝null 固定（'bad unit kind' の UI 前置）
      });
      if (err) { setMsg(err); setBusy(false); await reload(); return; }
    }
    setBusy(false);
    setMsg("指名料金を保存しました");
    await reload();
  }

  async function addRank() {
    const name = newRankName.trim();
    if (!name) return;
    setBusy(true);
    const { error } = await supabase.rpc("set_cast_rank", {
      p_id: null, p_store_id: storeId, p_name: name, p_is_active: true,
    });
    setBusy(false);
    setMsg(error
      ? (error.message.includes("duplicate name") ? "同じ名前のランクが既にあります"
        : error.message.includes("bad name") ? "ランク名は40字以内で入力してください"
        : ruleErrJa(error.message))
      : "ランクを追加しました");
    if (!error) setNewRankName("");
    await reload();
  }

  async function toggleRank(r: CastRank) {
    setBusy(true);
    const { error } = await supabase.rpc("set_cast_rank", {
      p_id: r.id, p_store_id: storeId, p_name: r.name, p_is_active: !r.is_active,
    });
    setBusy(false);
    if (error) setMsg(ruleErrJa(error.message));
    await reload();
  }

  /** D2-4（mig0085）: ランク削除。RPC が参照ゼロを検証（'in use'）＝UI は件数を出して先回りする。
   *  削除成功後は残り全件で cast_rank_reorder を呼び直し sort_order を 1..N へ正規化
   *  （reorder の「全件配列」契約との整合＝欠番を残さない）。 */
  async function deleteRank(r: CastRank) {
    const castRefs = rankCastRefs[r.id] ?? 0;
    const ruleRefs = rules.filter((x) => x.rank_id === r.id).length;
    if (castRefs + ruleRefs > 0) {
      setMsg(`使用中のため削除できません（割当${castRefs}件・ルール${ruleRefs}件）`);
      return;
    }
    setBusy(true);
    const { error } = await supabase.rpc("delete_cast_rank", { p_id: r.id });
    if (error) {
      setBusy(false);
      setMsg(error.message.includes("in use")
        ? `使用中のため削除できません（割当${castRefs}件・ルール${ruleRefs}件）`
        : error.message.includes("not found") ? "対象のランクが見つかりません（再読込してください）"
        : ruleErrJa(error.message));
      await reload();
      return;
    }
    const rest = ranks.filter((x) => x.id !== r.id).map((x) => x.id);
    if (rest.length > 0) {
      const { error: eRo } = await supabase.rpc("cast_rank_reorder", { p_store_id: storeId, p_ids: rest });
      if (eRo) setMsg(reorderErrJa(eRo.message));
      else setMsg("ランクを削除しました");
    } else {
      setMsg("ランクを削除しました");
    }
    setBusy(false);
    await reload();
  }

  async function moveRank(index: number, dir: -1 | 1) {
    const ids = swapAdjacent(ranks.map((r) => r.id), index, dir);
    if (!ids || busy) return;
    setBusy(true);
    const { error } = await supabase.rpc("cast_rank_reorder", { p_store_id: storeId, p_ids: ids });
    setBusy(false);
    if (error) setMsg(reorderErrJa(error.message));
    await reload();
  }

  // ── 料金プレビュー（pricing_resolve 直呼び・owner/manager ページなので可）──
  const nowLocal = () => {
    const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
    return d.toISOString().slice(0, 16);
  };
  const [pvAt, setPvAt] = useState(nowLocal);
  const [pvSeat, setPvSeat] = useState("");
  const [pvGuests, setPvGuests] = useState(2);
  const [pvDohan, setPvDohan] = useState(false);
  const [pvPay, setPvPay] = useState<"cash" | "card">("cash");
  // ★裁定127/128（v8.1 P12/P14）: 区分・指名キャストのランクをプレビュー条件に追加（""=指定なし＝null 送信）。
  //   キャスト個別料金の器は無い＝「指名キャスト」はランクの代理選択（対応表 P13 備考）。
  const [pvCat, setPvCat] = useState("");
  const [pvRank, setPvRank] = useState("");
  // ★裁定127（P15〜P19）: resolve の rule_id / billing_unit を捨てず保持（名前・出所はレンダ時に手元 rules/ranks で解決＝R9）
  type PvRow = { amount: number; min: number | null; src: "rule" | "base"; ruleId: string | null; unit: string | null };
  const [pvOut, setPvOut] = useState<{
    setAmount: number; setMin: number; setSrc: "rule" | "base"; setRuleId: string | null; setUnit: string | null;
    ext: PvRow; hon: PvRow; jonai: PvRow;
    vip: PvRow; vipKind: VipPreviewKind;  // ★#333: どの席でも照会する（check_open と同じ）＝none（入らない）／vip／non_vip（全席種の行が VIP 以外の席に当たる）
    dohanUnit: number | null; dohanSrc: "rule" | "base"; dohanRuleId: string | null;
    units: number; net: number; svc: number; total: number; cardTax: number;
  } | null>(null);
  const [pvErr, setPvErr] = useState<string | null>(null);
  // E8-5 pricing（当日追加分⑥）: 「今開卓したら適用されるルール」＝現在時刻の pricing_resolve 直呼び
  //   （owner/manager ページ・表示専用・権威は check_open 時のサーバ解決＝ここは同じ RPC の事前照会）。
  const [liveNow, setLiveNow] = useState<{
    at: string;
    set: { amount: number; min: number; src: "rule" | "base"; ruleId: string | null };
    ext: { amount: number; min: number; src: "rule" | "base" };
    dohan: { amount: number; src: "rule" | "base" };
  } | null>(null);
  const loadLiveNow = useCallback(async () => {
    const at = new Date().toISOString();
    const call = (fk: string) => supabase.rpc("pricing_resolve", {
      p_store_id: storeId, p_at: at, p_fee_kind: fk, p_seat_kind: null, p_rank_id: null,
    });
    const [rs, re, rd] = await Promise.all([call("set"), call("extension"), call("dohan")]);
    if (rs.error || re.error || rd.error) return; // 表示専用＝失敗時は区画ごと出さない
    const row = (r: { data: unknown }) =>
      Array.isArray(r.data) && r.data.length ? r.data[0] as { amount: number; duration_min: number | null; rule_id: string | null } : null;
    const s = row(rs), e = row(re), d = row(rd);
    setLiveNow({
      at: new Date().toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" }),
      // ★R9: rule_id は保持だけして名前はレンダ時に手元 rules から解決（stale closure を作らない）
      set: { amount: s?.amount ?? store.set_fee, min: s?.duration_min ?? store.set_min, src: s ? "rule" : "base", ruleId: s?.rule_id ?? null },
      ext: { amount: e?.amount ?? store.ext_fee, min: e?.duration_min ?? store.ext_min, src: e ? "rule" : "base" },
      dohan: { amount: d?.amount ?? store.dohan_fee, src: d ? "rule" : "base" },
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  useEffect(() => { void loadLiveNow(); }, [loadLiveNow]);

  // D2-4: 参照数の初期取得（initial props に含まれないため初回のみ reload と同じ読みを行う）
  useEffect(() => {
    void (async () => {
      const { data: cr } = await supabase.from("casts").select("rank_id").not("rank_id", "is", null);
      const refs: Record<string, number> = {};
      for (const c of (cr ?? []) as { rank_id: string }[]) refs[c.rank_id] = (refs[c.rank_id] ?? 0) + 1;
      setRankCastRefs(refs);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function runPreview() {
    setPvErr(null);
    setPvOut(null);
    const at = new Date(pvAt).toISOString();
    // ★裁定127/128: p_category_id / p_rank_id を送信（mig0130 で 6引数化・whitelist 7種＝#52 消化済み）。
    //   kind ごとに resolve＝set / extension / hon_shimei / jonai_shimei / vip_charge（常時）・dohan（同伴あり時）。権威は check_open 時のサーバ解決＝ここは同じ RPC の事前照会。
    //   ★#333: vip_charge は席に関係なく照会する（check_open は席の種類で pricing_resolve_core を呼ぶ＝全席種の行は卓・カウンターにも当たる）。前の「VIP 席のみ照会」は実の当たり方とずれていた。
    const call = (fk: string) => supabase.rpc("pricing_resolve", {
      p_store_id: storeId, p_at: at, p_fee_kind: fk,
      p_seat_kind: pvSeat === "" ? null : pvSeat,
      p_rank_id: pvRank === "" ? null : pvRank,
      p_category_id: pvCat === "" ? null : pvCat,
    });
    const none = Promise.resolve({ data: null, error: null });
    const [rs, re, rh, rj, rv, rd] = await Promise.all([
      call("set"), call("extension"), call("hon_shimei"), call("jonai_shimei"),
      call("vip_charge"),
      pvDohan ? call("dohan") : none,
    ]);
    const firstErr = [rs, re, rh, rj, rv, rd].find((r) => r.error)?.error;
    if (firstErr) { setPvErr(ruleErrJa(firstErr.message)); return; }
    type ResolvedRow = { amount: number; duration_min: number | null; rule_id: string | null; billing_unit: string | null };
    const row = (r: { data: unknown }): ResolvedRow | null =>
      Array.isArray(r.data) && r.data.length ? r.data[0] as ResolvedRow : null;
    const setRow = row(rs), extRow = row(re), honRow = row(rh), jonaiRow = row(rj), vipRow = row(rv), dohanRow = pvDohan ? row(rd) : null;
    const toRow = (r: ResolvedRow | null, baseAmount: number, baseMin: number | null): PvRow => ({
      amount: r?.amount ?? baseAmount, min: r?.duration_min ?? baseMin,
      src: r ? "rule" : "base", ruleId: r?.rule_id ?? null, unit: r?.billing_unit ?? null,
    });
    const setUnit = setRow?.amount ?? store.set_fee;
    const setMin = setRow?.duration_min ?? store.set_min;
    const dohanUnit = pvDohan ? (dohanRow?.amount ?? store.dohan_fee) : null;
    // ★既存の概算計算は不変（セット＋同伴のみ・課金単位は店既定 time_per）＝延長・指名・VIPチャージは概算に含めない
    const units = store.time_per === "person" ? pvGuests : 1;
    const setAmount = setUnit * units;
    const net = setAmount + (dohanUnit != null ? dohanUnit * pvGuests : 0);
    // ★0210 版 3（相談役 11/25 の便 G【G4】④・readers 34）: 当たったセットの行が税・サ込み（price_mode all_in）なら、セットの額にはサ料と丸めを掛けない＝DB check_group_due と同じ（旗の後ろ・行が無い本番では読まない）
    const allInSet = mig0210On() && !!setRow && (rules.find((r) => r.id === setRow.rule_id) as { price_mode?: string } | undefined)?.price_mode === "all_in" ? setAmount : 0;
    const netN = net - allInSet;
    const svc = Math.round(netN * store.service_rate / 100);
    const withSvc = netN + svc;
    const u = store.round_unit;
    const total = (netN === 0 ? 0 : store.round_mode === "up" ? Math.ceil(withSvc / u) * u
      : store.round_mode === "round" ? Math.round(withSvc / u) * u
      : Math.floor(withSvc / u) * u) + allInSet;
    const cardTax = pvPay === "card" ? Math.round(total * store.card_tax_rate / 100) : 0;
    setPvOut({
      setAmount, setMin, setSrc: setRow ? "rule" : "base", setRuleId: setRow?.rule_id ?? null, setUnit: setRow?.billing_unit ?? null,
      ext: toRow(extRow, store.ext_fee, store.ext_min),
      hon: toRow(honRow, store.hon_fee, null),
      jonai: toRow(jonaiRow, store.jonai_fee, null),
      // 該当ルールなし＝加算なし（0 円・base）。★#333: 席に関係なく照会した結果をそのまま見せる
      vip: toRow(vipRow, 0, null), vipKind: vipPreviewKindOf(pvSeat, vipRow),
      dohanUnit, dohanSrc: dohanRow ? "rule" : "base", dohanRuleId: dohanRow?.rule_id ?? null,
      units, net, svc, total, cardTax,
    });
  }

  // ★裁定127（P15/P18）: 適用ルールの名前と出所をレンダ時に手元 rules/ranks で解決（stale closure を作らない＝R9）
  const pvRuleName = (ruleId: string | null): string | null =>
    ruleId ? rules.find((r) => r.id === ruleId)?.name ?? null : null;
  const pvShimeiSrc = (r: PvRow): string => {
    if (r.src === "base") return "店舗基本";
    const rule = r.ruleId ? rules.find((x) => x.id === r.ruleId) : undefined;
    if (rule?.rank_id) return `${ranks.find((k) => k.id === rule.rank_id)?.name ?? "ランク"}ランク`;
    return "料金ルール";
  };
  // ★裁定127（P16）: セット終了時刻＝入店日時＋セット分（表示計算のみ・★言葉の便: 切り替えまでは 25:00 の形・後は「翌 11:34」）
  const pvSetEnd = (atLocal: string, min: number): string => {
    const start = new Date(atLocal);
    if (Number.isNaN(start.getTime())) return "—";
    const end = new Date(start.getTime() + min * 60000);
    const sMin = start.getHours() * 60 + start.getMinutes(); // ★言葉の便: 入店の営業日の 0 時から数える（切り替えの前の入店は前の日）
    return bizMinLabelOf((sMin < cutoffMin ? sMin + 1440 : sMin) + Math.floor((end.getTime() - start.getTime()) / 60000), cutoffMin);
  };

  // ── 表示ヘルパー ──────────────────────────────────────────────
  const bandTimeLabel = (b: Band) => {
    if (b.from === null) return "終日";
    const f = (m: number) => minToHm(m < cutoffMin ? m + 1440 : m);
    const toLabel = b.to === 0 ? "24:00" : f(b.to as number);
    return `${f(b.from)}〜${toLabel}`;
  };
  const bandDowLabel = (b: Band) =>
    b.dow_mask === null ? "毎日" : DOW_LABELS.filter((_, i) => ((b.dow_mask as number) >> i) & 1).join("");

  // E8-5 pricing（当日追加分⑥）: 重複帯の検出＝表示専用の警告（挙動は現行どおり priority 解決のまま）。
  //   時間帯は 0083 の非対称営業日拡張（from < cutoff / to <= cutoff で +1440）と同じ式で比較する。
  //   ★mig0128（D4）: 区分軸＝区分一致 ∨ どちらかが null（null=全区分は解決上すべての区分と競合しうる）。
  // ★裁定515-3（11/27 Agoora）: 判定は lib/nox/pricing/band-shadow へ（純関数・検査 verify:nox-band-shadow）。
  //   上の広い帯に覆われて当たらない下の帯＝bandShadows（「この行を上へ動かす」）・どちらも覆わない一部の重なり＝bandOverlaps（今の文のまま）・
  //   狭い帯が上の重なりは「狭い条件ほど上に」のとおり＝警告に出さない（ボタンで直した後に警告が消える）。
  const bandLabel = (b: Band) => `${bandTimeLabel(b)}（${b.seat_kind ?? "全席種"}・${bandDowLabel(b)}）`;
  const bandWarn = bandWarningsOf(bands.map((b): BandCond => ({
    key: b.key, seat_kind: b.seat_kind, dow_mask: b.dow_mask, from: b.from, to: b.to, category_id: b.category_id,
    kinds: Object.keys(b.cells),
    activeKinds: Object.entries(b.cells).filter(([, r]) => r?.is_active).map(([k]) => k),
    defaultExt: b.all.some((r) => r.fee_kind === "extension" && r.is_active && r.is_default_ext === true), // ★既定の延長の印（0173:158＝並びより先に効く）
  })), cutoffMin);
  const bandShadows = bandWarn.shadows;
  const bandDefaultBlocks = bandWarn.defaultBlocks; // ★並べ替えでは直らない＝ボタンを出さず警告を残す
  const defaultExtNameOf = (b: Band) => b.all.find((r) => r.fee_kind === "extension" && r.is_active && r.is_default_ext === true)?.name ?? b.name ?? bandLabel(b);
  const bandOverlaps = bandWarn.overlaps.map(([i, j]) => `${bandLabel(bands[i])}と ${bandLabel(bands[j])}`);
  const cellLabel = (r: PricingRule | undefined, withMin: boolean) => {
    if (!r) return <span style={{ color: "var(--v2-muted)" }}>—</span>;
    return (
      <span style={t.num}>
        {yen(r.amount)}
        {withMin && r.duration_min != null && <span style={{ color: "var(--sub)", fontSize: 14 }}> /{r.duration_min}分</span>}
        {/* ★mig0130: 課金単位の表示（null＝無表示＝店既定） */}
        {r.billing_unit && <span style={{ color: "var(--sub)", fontSize: 14 }}> {UNIT_LABEL[r.billing_unit]}</span>}
      </span>
    );
  };

  return (
    <div className="nox-mv1">
      <Toast msg={msg} />

      <MasterPageHead
        title="料金設定"
        desc="時間帯・席種・曜日ごとの料金ルールと、基本料金・会計ルールを設定します。料率は伝票オープン時に確定します。"
      />
      {/* E8-5 pricing#4: 報酬設定への分離バナー（料金＝お客様への請求／報酬＝キャストへの支払いの混同防止） */}
      <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 14px", lineHeight: 1.7 }}>
        ここで設定するのは<strong style={{ color: "var(--v2-text)" }}>お客様への請求額</strong>です。
        キャストに支払う指名バック・時給は
        <Link href="/master/cast-comp/plan" className="nox-link">待遇プラン・報酬シミュレーター</Link>
        で管理します（指名料の請求額はこのページ・指名バックの方式と額は待遇プラン側。ランクごとのバックの欄はありません）。{/* ★336（12/8 小さい物）: 待遇プランにランク別のバックの欄は無い */}
      </p>

      {/* 3タブ（v3 の master / rules / accounting 写像＝裁定117）→ ★裁定330 追補1（便 MC2）: 内側のピルは撤去＝入口「料金・会計」の外側タブ（?tab=master／rules／checkout・master-subnav）の 1 本 */}

      {/* ═══ 料金適用ルール（旧・時間帯料金＝T2 改称） ═══ */}
      {tab === "rules" && (
        <>
          {/* ★便 P173（裁定385・0173）: 延長パターン＝有効な延長ルール（1 店 3 つまで・RPC 'too many extension'）と既定（is_default_ext＝1 本・自動延長の店は既定を自動適用・手動延長はレジで選択・自動延長後の切替は差額引き直し） */}
          {(() => {
            const exts = rules.filter((r) => r.fee_kind === "extension" && r.is_active).sort(ruleOrder);
            const extCount = mig0224On() ? extCountTextV2Of(exts.length) : extCountTextOf(exts.length); const extCountLabel = extCount.text; // ★件数の表示（メッセージではない＝verify-nox-messages の {x.text} の形を避ける） // ★0224（裁定508（提案））: 件数だけ（上限・超過の印なし）
            const setDefault = async (r: PricingRule) => {
              setBusy(true);
              const now = await freshRules([r.id]);
              if (!now) { setBusy(false); return; }
              const err = now[0].is_active ? await resendRule(now[0], { is_default_ext: true }) : "この延長はいま無効です";
              setBusy(false);
              setMsg(err ? `既定の切替に失敗: ${err}` : `延長パターンの既定を「${r.name ?? `${r.duration_min ?? "—"}分 ¥${r.amount.toLocaleString()}`}」にしました`);
              await reload();
            };
            return (
              <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }} data-ext-patterns="1">
                <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>延長パターン <span className={`nox-stpill${extCount.over ? " bad" : ""}`} style={{ marginLeft: 6 }} data-ext-count={exts.length}>{extCountLabel}</span></h3>{/* ★連続便 3 追補 P-10 ④: 「4/3」→実数＋上限 ★0224: 件数だけ */}
                {extCount.over && <p style={{ fontSize: 14, color: "var(--bad)", margin: "0 0 6px" }} data-ext-over="1">延長パターンは 3 件までです。超えている分は停止するか編集してください（4 件目以降は追加できません）。</p>}
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", lineHeight: 1.7 }} data-ext-note={mig0224On() ? "uncap" : "cap3"}>
                  {mig0224On() ? (
                    <>延長は料金ルールの「延長料金」の行（数の上限なし・平日／週末・時間帯・30 分／60 分などを分けて並べられます）。自動延長の店は<b>既定</b>を自動で当て、手動延長の店はレジで選びます（今の時間帯に合うものが上）。自動延長後の切替はレジの「延長パターン ▾」（確定済みの延長は新しい単価で引き直し）。</>
                  ) : (
                    <>延長は 1 店 3 パターンまで（料金ルールの「延長料金」の行）。自動延長の店は<b>既定</b>を自動で当て、手動延長の店はレジで選びます。自動延長後の切替はレジの「延長パターン ▾」（確定済みの延長は新しい単価で引き直し）。</>
                  )}
                </p>
                {exts.length === 0 ? <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>有効な延長パターンがありません（下の料金適用ルールで「延長料金」を入れると並びます）。</p> : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {exts.map((r) => (
                      <label key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
                        <input type="radio" name="ext-default" checked={r.is_default_ext === true} disabled={busy} onChange={() => void setDefault(r)} aria-label={`既定: ${r.name ?? r.id}`} />
                        <span style={{ fontWeight: 800 }}>{r.name ?? "（名前なし）"}</span>
                        <span className="num">{r.duration_min ?? "—"}分 ¥{r.amount.toLocaleString()}</span>
                        <span style={{ fontSize: 14, color: "var(--sub)" }}>{r.seat_kind ?? "全席種"}・{r.time_from_min == null ? "終日" : `${minToHm(r.time_from_min)}–${minToHm(r.time_to_min ?? 0)}`}</span>
                        {r.is_default_ext && <span className="nox-stpill ok">既定</span>}
                      </label>
                    ))}
                  </div>
                )}
              </section>
            );
          })()}
          {/* E8-5 pricing⑥: 今開卓したら適用されるルール（現在時刻・卓既定・pricing_resolve 直呼びの表示専用） */}
          {liveNow && (
            <div className="nox-inset" style={{ padding: "10px 14px", marginBottom: 14, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
              <span style={{ fontSize: 14, fontWeight: 800, color: "var(--champ)" }}>
                いま開卓したら（{liveNow.at}・卓）
              </span>
              <span style={{ fontSize: 14 }}>
                セット <b className="num">{yen(liveNow.set.amount)}</b>
                <small style={{ color: "var(--sub)" }}> /{liveNow.set.min}分・{liveNow.set.src === "rule" ? "ルール適用" : "基本料金"}</small>
                {/* ★R9（裁定119 と同規則）: 適用ルール名＝name null は非表示 */}
                {(() => {
                  const nm = liveNow.set.ruleId ? rules.find((r) => r.id === liveNow.set.ruleId)?.name ?? null : null;
                  return nm ? (
                    <span className="nox-stpill" style={{ marginLeft: 6, color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" }}>
                      適用: {nm}
                    </span>
                  ) : null;
                })()}
              </span>
              <span style={{ fontSize: 14 }}>
                延長 <b className="num">{yen(liveNow.ext.amount)}</b>
                <small style={{ color: "var(--sub)" }}> /{liveNow.ext.min}分・{liveNow.ext.src === "rule" ? "ルール適用" : "基本料金"}</small>
              </span>
              <span style={{ fontSize: 14 }}>
                同伴 <b className="num">{yen(liveNow.dohan.amount)}</b>
                <small style={{ color: "var(--sub)" }}> ・{liveNow.dohan.src === "rule" ? "ルール適用" : "基本料金"}</small>
              </span>
              <button type="button" style={{ ...btnLight, marginLeft: "auto" }} onClick={() => void loadLiveNow()}>更新</button>
            </div>
          )}
          {/* ★R10（§4-a 確定）: 時間だけのルール禁止の lead（v3 逐語） */}
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
            「いつ・誰に・何分・いくらの料金を当てるか」を決める表です。
            <strong style={{ color: "var(--v2-text)" }}>時間だけのルールは作れません</strong>
            ——各行が時間帯・条件・金額・基準時間をひとまとめに持ちます。
          </p>

          {/* ★R1（対応表）: 料金区分カード＝タブ内先頭側（v3 はスケジュールの上）。実体は 115-UI/段②a のまま */}
          <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 6px" }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>料金区分</h3>
            </div>
            <div className="nox-actions" style={{ margin: "0 0 8px" }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}<button type="button" style={btnDark} onClick={openNewCat}>＋ 区分を追加</button></div>
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
              「通常」「初来店」など、開卓時に選ぶ料金の区分です。一番上が開卓時の既定になります（∧∨で並び替え）。
              区分を1つも作らない場合、開卓は区分なしで動きます。
            </p>
            {cats.length === 0 ? (
              <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>
                料金区分は未設定です（開卓時に区分は選びません）。
              </p>
            ) : (
              <ResponsiveTable className="nox-ptwrap">{/* ★裁定382（GV-B W-1）: <600 は 1 行 1 カード */}
                <table className="nox-ptable nox-rtable">
                  <thead>
                    <tr>
                      {/* ★裁定R2: sort 数値は非露出＝並びは ∧∨（先頭の有効な区分が開栓時の既定） */}
                      <th style={{ width: 70 }}>並び</th>
                      <th>区分名</th>
                      <th className="col-state">状態</th>
                      <th className="col-act">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cats.map((c, i) => (
                      <tr key={c.id} style={c.is_active ? undefined : { opacity: 0.75 }}>{/* ★M-139: 停止中も文字は AA（0.55→0.75） */}
                        <td data-label="並び">
                          <span style={{ display: "inline-flex", gap: 4 }}>
                            <button type="button" className="nox-ordbtn" aria-label="上へ"
                              disabled={busy || i === 0} onClick={() => void moveCat(i, -1)}>∧</button>
                            <button type="button" className="nox-ordbtn" aria-label="下へ"
                              disabled={busy || i === cats.length - 1} onClick={() => void moveCat(i, 1)}>∨</button>
                          </span>
                        </td>
                        <td data-label="区分名">
                          {c.name}
                          {c.id === cats.find((x) => x.is_active)?.id && (
                            <span className="nox-stpill" style={{ marginLeft: 8, color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" }}>既定</span>
                          )}
                        </td>
                        <td className="col-state" data-label="状態">
                          <span className={`nox-statebadge${c.is_active ? " on" : ""}`}><i />{c.is_active ? "有効" : "停止中"}</span>
                        </td>
                        <td className="col-act" data-label="操作">
                          <button type="button" style={btnLight} onClick={() => openEditCat(c)}>編集</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            )}
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>
              区分は削除せず「停止」で運用します（過去の伝票が区分を参照しているため）。
            </p>
          </section>
          {mig0210On() && <FirstVisitCard storeId={storeId} isOwner={isOwner} version={cats.length + rules.length} setMin={store.set_min} onChanged={() => { void reload(); void loadCats(); } /* ★相談役 11/25 の便 H2：印と 2 つの選択を変えたら表の側も読み直す（読み直すまで並べ替えの止めが古い行で判定され、当たらない並びが通った） */} /> /* ★0210（起票140）: 初回料金の印と 2 つの選択（旗の後ろ） */}

          <AtMark id="bands" />
          <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "0 0 10px" }}>
              <h3 style={{ margin: 0, fontSize: 14 }}>通常営業の料金スケジュール</h3>
            </div>
            <div className="nox-actions" style={{ margin: "0 0 10px" }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}<button type="button" style={btnDark} onClick={openNewBand}>＋ 時間帯を追加</button></div>
            {bands.length === 0 ? (
              <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>
                時間帯料金は未設定です。すべての伝票に「基本料金」（会計設定タブの、どのルールにも当たらないときの値）が適用されています。
              </p>
            ) : (
              <ResponsiveTable className="nox-ptwrap">{/* ★裁定382（GV-B W-1）: <600 は 1 行 1 カード */}
                <table className="nox-ptable nox-rtable">
                  <thead>
                    <tr>
                      {/* ★裁定115-②/117: priority 数値は UI 非露出（順序=表示順・数値は内部表現） */}
                      <th style={{ width: 86 }} title="条件が重なったときは上のルールが優先されます">並び</th>
                      <th>表示名</th>
                      <th>区分</th>
                      <th>時間帯</th>
                      <th>席種</th>
                      <th>適用日</th>
                      <th style={{ textAlign: "right" }}>セット料金</th>
                      <th style={{ textAlign: "right" }}>延長料金</th>
                      <th style={{ textAlign: "right" }}>同伴料金</th>
                      <th style={{ textAlign: "right" }}>VIPチャージ</th>
                      <th className="col-state">状態</th>
                      <th className="col-act">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bands.map((b, i) => (
                      <tr key={b.key}>
                        <td data-label="並び">
                          <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                            <button type="button" className="nox-ordbtn" aria-label="上へ"
                              disabled={busy || i === 0} onClick={() => void moveBand(i, -1)}>∧</button>
                            <button type="button" className="nox-ordbtn" aria-label="下へ"
                              disabled={busy || i === bands.length - 1} onClick={() => void moveBand(i, 1)}>∨</button>
                            {/* ★裁定115-②: 表示先頭の active 帯＝既定（priority 最小・数値は非露出） */}
                            {i === bands.findIndex((x) => x.allActive) && (
                              <span className="nox-stpill" style={{ color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" }}>既定</span>
                            )}
                          </span>
                        </td>
                        <td data-label="表示名">{b.name ?? "—"}</td>
                        {/* ★mig0128（裁定R4）: 区分名バッジ（全区分は無バッジ・v3 の pill 写像） */}
                        <td data-label="区分">
                          {b.category_id ? (
                            <span className="nox-stpill" style={{ color: "var(--gold2)", borderColor: "rgba(201, 162, 74, .45)" }}>
                              {cats.find((c) => c.id === b.category_id)?.name ?? "不明な区分"}
                            </span>
                          ) : (
                            <span style={{ color: "var(--v2-muted)", fontSize: 14 }}>—</span>
                          )}
                        </td>
                        <td data-label="時間帯"><span style={t.num}>{bandTimeLabel(b)}</span></td>
                        <td data-label="席種">{b.seat_kind ?? "全席種"}</td>
                        <td data-label="適用日">{bandDowLabel(b)}</td>
                        <td data-label="セット料金" style={{ textAlign: "right" }}>{cellLabel(b.cells.set, true)}</td>
                        <td data-label="延長料金" style={{ textAlign: "right" }}>{cellLabel(b.cells.extension, true)}</td>
                        <td data-label="同伴料金" style={{ textAlign: "right" }}>{cellLabel(b.cells.dohan, false)}</td>
                        <td data-label="VIPチャージ" style={{ textAlign: "right" }}>{cellLabel(b.cells.vip_charge, false)}</td>
                        <td className="col-state" data-label="状態">
                          <button type="button" disabled={busy}
                            className={`nox-statebadge is-btn${b.allActive ? " on" : ""}`}
                            title={b.allActive ? "クリックで無効にする" : "クリックで有効にする"}
                            onClick={() => void toggleBand(b)}><i />{b.allActive ? "有効" : "無効"}</button>
                        </td>
                        <td className="col-act" data-label="操作">
                          <button type="button" style={btnLight} onClick={() => openEditBand(b)}>編集</button>
                          {b.extraCount > 0 && (
                            <span style={{ fontSize: 14, color: "var(--gold2)", display: "block" }}>
                              +{b.extraCount}件の重複ルール
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ResponsiveTable>
            )}
            {/* ★裁定515-3（コーディネーター 11/27 の直し）: 既定の延長の印で使われない延長の行＝並びを変えても当たり方が変わらない＝ボタンは出さず赤い警告を残す（警告だけ消えて開卓の額が変わらない食い違いを隠さない） */}
            {bandDefaultBlocks.length > 0 && (
              <div data-band-default-ext="1" style={{ marginTop: 10, padding: "8px 12px", borderRadius: 9, border: "1px solid var(--bad-bd)", background: "var(--bad-bg)" }}>
                <p style={{ fontSize: 14, fontWeight: 800, color: "var(--bad)", margin: 0 }}>{BAND_DEFAULT_EXT_HEAD_JA(bandDefaultBlocks.length)}</p>
                {bandDefaultBlocks.map((x) => {
                  const lo = bands[x.lower], by = bands[x.by];
                  return (
                    <p key={x.lowerKey} style={{ fontSize: 14, color: "var(--sub)", margin: "5px 0 0" }}>
                      ・{lo.name ? `「${lo.name}」` : ""}{bandLabel(lo)}の延長：{BAND_DEFAULT_EXT_JA(defaultExtNameOf(by))}
                    </p>
                  );
                })}
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "5px 0 0" }}>{BAND_DEFAULT_EXT_WHERE_JA}</p>
              </div>
            )}
            {/* ★裁定515-3（11/27 Agoora）: 上の広い行に覆われて当たらない下の行＝「この行を上へ動かす」（覆う一番上の行のすぐ上へ・pricing_rule_reorder・成功で読み直す＝警告が消える） */}
            {bandShadows.length > 0 && (
              <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 9, border: "1px solid var(--bad-bd)", background: "var(--bad-bg)" }}>
                <p style={{ fontSize: 14, fontWeight: 800, color: "var(--bad)", margin: 0 }}>{BAND_SHADOW_HEAD_JA(bandShadows.length)}</p>
                {bandShadows.map((s) => {
                  const lo = bands[s.lower], up = bands[s.upper];
                  return (
                    <div key={s.lowerKey} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, margin: "5px 0 0" }}>
                      <p style={{ fontSize: 14, color: "var(--sub)", margin: 0, flex: "1 1 240px" }}>
                        ・{lo.name ? `「${lo.name}」` : ""}{bandLabel(lo)}は、上の{up.name ? `「${up.name}」` : ""}{bandLabel(up)}が先に当たるため当たりません
                      </p>
                      <button type="button" style={btnLight} disabled={busy} onClick={() => void fixShadow(s)}>{BAND_SHADOW_BTN_JA}</button>
                    </div>
                  );
                })}
              </div>
            )}
            {/* E8-5 pricing⑥: 重複帯の警告（表示のみ・解決は現行どおり priority）。 */}
            {bandOverlaps.length > 0 && (
              <div style={{ marginTop: 10, padding: "8px 12px", borderRadius: 9, border: "1px solid var(--bad-bd)", background: "var(--bad-bg)" }}>
                <p style={{ fontSize: 14, fontWeight: 800, color: "var(--bad)", margin: 0 }}>
                  条件が重複している時間帯があります（{bandOverlaps.length}組・上の行が適用されます）
                </p>
                {bandOverlaps.slice(0, 3).map((s, i) => (
                  <p key={i} style={{ fontSize: 14, color: "var(--sub)", margin: "3px 0 0" }}>・{s}</p>
                ))}
                {bandOverlaps.length > 3 && <p style={{ fontSize: 14, color: "var(--sub)", margin: "3px 0 0" }}>…ほか {bandOverlaps.length - 3} 組</p>}
              </div>
            )}
            {/* 修正d: モックの「重複禁止」注記は撤回（裁定D）＝priority 表示＋この文言に置換。
                E8-5 pricing⑥: 「狭い条件を上に」のガイドを追記。 */}
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>
              条件が重なったときは<strong style={{ color: "var(--v2-text)" }}>上のルールが優先されます</strong>（∧∨で並び替え・一番上の有効な行が既定）。未設定の時間帯・席種は「基本料金」が適用されます。<br />
              ★<strong style={{ color: "var(--v2-text)" }}>狭い条件ほど上に</strong>置いてください（例:
              「金土のVIP」は「毎日・全席種」より上）。広い条件が上にあると、下の狭い条件には永久に届きません。<br />
              {/* R2-a（mig0098）: 延長の複数メニュー運用の注記（指示文言） */}
              {/* ★束 E-3（食い違い 6・12/8 の決め＝字を今の動きに合わせる）: 選び方は ext_menu_pick（0187）の順 */}
              延長は<strong style={{ color: "var(--v2-text)" }}>その時刻の時間帯の行 → レジで選んだパターン → 既定の印 → 上から</strong>の順で選ばれます。
              開卓時に有効な全行が伝票へ凍結され、レジで選択できます（開卓後のここの変更は既存伝票に影響しません）。<br />
              {/* ★R7（対応表・v3 逐語1文）: 入店時刻でセット時間も決まる */}
              入店時刻でセット時間も決まります（例: 20:30入店→60分の帯・22:00入店→50分の帯）。
            </p>
          </section>

          {/* 料金プレビュー（pricing_resolve 直呼び） */}
          <section className="nox-cardtop" style={card}>
            <h3 style={{ margin: "0 0 10px", fontSize: 14 }}>料金プレビュー</h3>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <label style={{ fontSize: 14 }}>入店日時{" "}
                <input type="datetime-local" value={pvAt} onChange={(e) => setPvAt(e.target.value)} style={input} />
              </label>
              <label style={{ fontSize: 14 }}>席種{" "}
                <SegSelect value={pvSeat} onChange={(v) => setPvSeat(v)}
            options={[["", "卓（既定）"], ["卓", "卓"], ["カウンター", "カウンター"], ["VIP", "VIP"]] as const} />
              </label>
              <label style={{ fontSize: 14 }}>人数{" "}
                <input type="number" min={1} max={30} value={pvGuests}
                  onChange={(e) => setPvGuests(Math.max(1, Number(e.target.value)))} style={{ ...input, width: 64 }} />
              </label>
              {/* ★裁定127/128（P12/P14）: 区分・指名キャストのランク。選択肢7以下はセグ・超えたらプルダウン（教訓27） */}
              {(() => {
                const pick = (label: string, value: string, onChange: (v: string) => void, opts: ReadonlyArray<readonly [string, string]>) => (
                  <label style={{ fontSize: 14 }}>{label}{" "}
                    {opts.length <= 7
                      ? <SegSelect value={value} onChange={onChange} options={opts} />
                      : <select value={value} onChange={(e) => onChange(e.target.value)} style={input}>
                          {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>}
                  </label>
                );
                const catOpts: (readonly [string, string])[] = [["", "指定なし"], ...cats.filter((c) => c.is_active).map((c) => [c.id, c.name] as const)];
                const rankOpts: (readonly [string, string])[] = [["", "ランクなし"], ...ranks.filter((r) => r.is_active).map((r) => [r.id, r.name] as const)];
                return (
                  <>
                    {catOpts.length > 1 && pick("区分", pvCat, setPvCat, catOpts)}
                    {pick("指名キャストのランク", pvRank, setPvRank, rankOpts)}
                  </>
                );
              })()}
              <label style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6 }}>
                <button type="button" role="switch" aria-checked={pvDohan}
                  className={pvDohan ? "nox-switch on" : "nox-switch"} onClick={() => setPvDohan((v) => !v)}><i /></button>
                同伴あり
              </label>
              <label style={{ fontSize: 14 }}>支払方法{" "}
                <SegSelect value={pvPay} onChange={(v) => setPvPay(v as "cash" | "card")}
            options={[["cash", "現金"], ["card", "カード"]] as const} />
              </label>
            </div>
            <div className="nox-actions" style={{ marginTop: 10 }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}<button type="button" style={btnDark} onClick={() => void runPreview()}>この条件で計算</button></div>
            {pvErr && <Message kind="error" style={{ margin: "10px 0 0" }}>{pvErr}</Message>}
            {pvOut && (
              <div style={{ marginTop: 12, fontSize: 14, lineHeight: 2 }}>
                {/* ★裁定127（P15）: 適用ルール＝セットの解決行の表示名（R9: name null は「表示名なし」・base は「なし」） */}
                <div>
                  適用ルール：
                  <strong style={{ color: "var(--v2-text)" }}>
                    {pvOut.setSrc === "base" ? "なし（基本料金）" : (pvRuleName(pvOut.setRuleId) ?? "表示名なしのルール")}
                  </strong>
                </div>
                <div>
                  セット料金 <span style={t.num}>{yen(pvOut.setAmount)}</span>
                  <span style={{ color: "var(--sub)" }}>
                    {"　"}({pvOut.setMin}分・{store.time_per === "person" ? `${pvOut.units}名分` : "卓単位"}・
                    {pvOut.setSrc === "rule" ? "時間帯ルール適用" : "基本料金"})
                  </span>
                  {/* ★裁定127（P16）: セット終了時刻＝入店日時＋セット分（表示計算のみ） */}
                  <span style={{ color: "var(--sub)" }}>　セット終了 <span style={t.num}>{pvSetEnd(pvAt, pvOut.setMin)}</span></span>
                </div>
                {/* ★裁定127（P17）: 延長＝resolve("extension")・概算には含めない */}
                <div>
                  延長 <span style={t.num}>{yen(pvOut.ext.amount)}</span>
                  <span style={{ color: "var(--sub)" }}>
                    {"　"}/{pvOut.ext.min ?? "—"}分・{pvOut.ext.src === "rule" ? "時間帯ルール適用" : "基本料金"}
                    {pvOut.ext.unit ? `・${UNIT_LABEL[pvOut.ext.unit] ?? pvOut.ext.unit}` : ""}
                  </span>
                </div>
                {/* ★裁定127（P18）: 本指名／場内＝resolve(hon_shimei / jonai_shimei, p_rank_id)・出所＝ランク名／料金ルール／店舗基本 */}
                <div>
                  本指名 <span style={t.num}>{yen(pvOut.hon.amount)}</span>
                  <span style={{ color: "var(--sub)" }}>　({pvShimeiSrc(pvOut.hon)})</span>
                  {"　"}場内指名 <span style={t.num}>{yen(pvOut.jonai.amount)}</span>
                  <span style={{ color: "var(--sub)" }}>　({pvShimeiSrc(pvOut.jonai)})</span>
                </div>
                {pvOut.dohanUnit != null ? (
                  <div>
                    同伴料金 <span style={t.num}>{yen(pvOut.dohanUnit * pvGuests)}</span>
                    <span style={{ color: "var(--sub)" }}>
                      {"　"}({yen(pvOut.dohanUnit)} × {pvGuests}名・{pvOut.dohanSrc === "rule" ? "時間帯ルール適用" : "基本料金"})
                    </span>
                  </div>
                ) : (
                  <div>同伴 <span style={{ color: "var(--sub)" }}>なし</span></div>
                )}
                {/* ★裁定127（P19）: VIPチャージ＝概算には含めない。★#333: どの席でも resolve("vip_charge")＝開卓の明細に入るかを実の当たり方で見せる */}
                <div data-pv-vip={pvOut.vipKind}>
                  VIPチャージ{" "}
                  {pvOut.vipKind === "none" ? (
                    <span style={{ color: "var(--sub)" }}>なし（この席に当たる VIPチャージの行はありません）</span>
                  ) : (
                    <>
                      <span style={t.num}>{yen(pvOut.vip.amount)}</span>
                      <span style={{ color: "var(--sub)" }}>
                        {"　"}({UNIT_LABEL[pvOut.vip.unit ?? store.time_per] ?? "店既定"}・ルール適用{pvRuleName(pvOut.vip.ruleId) ? `: ${pvRuleName(pvOut.vip.ruleId)}` : ""})
                      </span>
                    </>
                  )}
                  {pvOut.vipKind === "non_vip" && <Message kind="error">{VIP_NON_VIP_HIT_TEXT}</Message>}
                </div>
                <div>サービス料 <span style={t.num}>{yen(pvOut.svc)}</span><span style={{ color: "var(--sub)" }}>　({store.service_rate}%)</span></div>
                <div style={{ fontWeight: 700 }}>
                  初回セット概算 <span style={{ ...t.num, color: "var(--champ)", fontSize: 15 }}>{yen(pvOut.total)}</span>
                  <span style={{ color: "var(--sub)", fontWeight: 400 }}>　(丸め{store.round_unit}円・{store.round_mode === "up" ? "切上" : store.round_mode === "round" ? "四捨五入" : "切捨"})</span>
                </div>
                {pvPay === "card" && (
                  <div>
                    カードTAX概算 <span style={t.num}>{yen(pvOut.cardTax)}</span>
                    <span style={{ color: "var(--sub)" }}>　({store.card_tax_rate}%・日報集計用＝伝票請求額には含まれません)</span>
                  </div>
                )}
                {/* ★裁定127（P20）: 解決順の注記2行。「キャスト個別」は器が無いため書かない（対応表 P20 備考）。
                    ※文言は裁定127 本文の台帳収載待ち＝仮置き（目視で確認） */}
                <div style={{ marginTop: 6, fontSize: 14, color: "var(--v2-muted)", lineHeight: 1.8 }}>
                  <div>指名料金の解決順：ランク ＞ 料金ルール ＞ 店舗基本</div>
                  <div>時間料金の解決順：料金ルール ＞ 基本料金</div>
                </div>
                <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "6px 0 0" }}>
                  初回セット概算はセット・同伴のみの簡易計算です（商品・指名料・延長・VIPチャージは含みません）。同伴人数は入店人数と同じとみなしています。
                </p>
              </div>
            )}
          </section>

        </>
      )}

      {/* ═══ 料金マスタ（T1 新設＝v3 タブ1・M1/M2/M3） ═══ */}
      {tab === "master" && (
        <>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 12px", lineHeight: 1.7 }}>
            お客様に「いくら請求するか」を決める表です。どの時間帯・席種・区分に当たるかは「料金適用ルール」タブで決めます。
            {/* ★裁定129（v8.1 P39）: VIP 2方式の説明文はここから「VIP料金方式」カードへ移動（消さず吸収） */}
          </p>

          {/* ★M1（対応表・移設）: 指名・同伴料金＝PricingPanel の指名3値区画（stores 基本値・RPC 不変） */}
          <AtMark id="shimei" />
          <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>指名・同伴料金</h3>
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
              請求単価のみを管理します。{/* ★束 E-3（食い違い 7・32・12/8 の決め＝字を今の動きに合わせる）: 指名料・同伴料は付けた時の額（0282 の頭）・延長指名料は開いている伝票にも次の延長から */}指名料・同伴料は、伝票で付けた時の額で入ります（同伴の帯に当たった伝票は開卓の時の額）。延長指名料の額と ON／OFF は、開いている伝票にも次の延長から効きます。
              ここで設定するのはお客様への請求額です。待遇プランの指名バックが割合方式の時は、伝票に入った指名料の額に割合を掛けてバックを出します（指名料を変えるとバックも変わります）。定額方式のバックは指名料と連動しません。{/* ★336（12/8 小さい物）: 割合方式は伝票の指名料の行（line_total）に掛かる＝collect.ts loadShimeiAmounts */}
            </p>
            <PricingPanel storeId={storeId} fields="shimei" initial={{
              hon_fee: store.hon_fee, jonai_fee: store.jonai_fee, dohan_fee: store.dohan_fee,
              service_rate: store.service_rate, card_tax_rate: store.card_tax_rate,
              round_unit: store.round_unit, round_mode: store.round_mode,
            }} />
            {/* ★mig0144（N4(b)）: 同伴の本指名自動付与（stores.dohan_auto_hon）＝指名・同伴料金の隣・切替は 244 の例外 */}
            <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 10 }}>
              <StoreFlagToggle storeId={storeId} flagKey="dohan_auto_hon" isOwner={isOwner} initial={flags.dohan_auto_hon}
                label="同伴の本指名自動付与"
                desc="予約から同伴で来店したときに効きます。ON の店は、同伴の相手を本指名にして伝票を開きます。OFF の店はフリー（指名なし）＋同伴で開きます（本指名にするときは、レジの「この卓のキャスト」で「本」に切り替えます）" />{/* ★323-1（決めの問い 323-1＝はい・2026-11-29）: 設定の効く場面は予約の来店（裁定511-22）＝レジのフリーの行に「同伴」のチップは出さない（今のまま）・説明をその向きに */}
            </div>
            {mig0217On() && (/* ★0217（起票167・相談役 11/26 の便 L1）: 延長指名は「セット・延長」の枠からここへ移した・ON のときだけ額の欄 */
              <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 10 }}>
                <ExtShimeiCard storeId={storeId} isOwner={isOwner} initialOn={flags.ext_shimei_enabled} initialAmount={extShimeiAmountOf(initial.rules)} autoMode={store.time_mode === "auto"} />
              </div>
            )}
          </section>

          {/* ★M2（対応表・移設）: 指名料金（ランク別）＝実体不変・配置替えのみ */}
          <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>
            <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>指名料金（ランク別）</h3>
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
              ランクごとの指名料です。空欄のランクは「既定」→「基本料金の指名料」の順で適用されます。
              キャストへのランク割当はキャスト管理側で行います（未割当キャストは既定が適用）。
            </p>
            <div className="nox-ptwrap">
              <table className="nox-ptable">
                <thead>
                  <tr>
                    <th style={{ width: 70 }}>並び</th>
                    <th>ランク</th>
                    <th style={{ textAlign: "right" }}>本指名料</th>
                    <th style={{ textAlign: "right" }}>場内指名料</th>
                    <th className="col-state">状態</th>
                    <th className="col-act">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {[{ key: "__default", label: "既定（ランクなし）" },
                    ...ranks.map((r, i) => ({ key: r.id, label: r.name, rank: r, idx: i }))].map((row) => {
                    const vals = rankVals[row.key] ?? { hon: "", jonai: "" };
                    const isDefault = row.key === "__default";
                    const rank = "rank" in row ? (row as { rank: CastRank }).rank : null;
                    const idx = "idx" in row ? (row as { idx: number }).idx : -1;
                    return (
                      <tr key={row.key}>
                        <td data-label="並び">
                          {!isDefault && (
                            <span style={{ display: "inline-flex", gap: 4 }}>
                              <button type="button" className="nox-ordbtn" aria-label="上へ"
                                disabled={busy || idx === 0} onClick={() => void moveRank(idx, -1)}>∧</button>
                              <button type="button" className="nox-ordbtn" aria-label="下へ"
                                disabled={busy || idx === ranks.length - 1} onClick={() => void moveRank(idx, 1)}>∨</button>
                            </span>
                          )}
                        </td>
                        <td data-label="ランク">
                          <span className="nox-pt-name">{row.label}</span>
                          {isDefault && (
                            <small style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 2 }}>
                              ランク行が優先されます
                            </small>
                          )}
                        </td>
                        <td data-label="本指名料" style={{ textAlign: "right" }}>
                          <MoneyInput value={vals.hon}
                            placeholder={isDefault ? (store.hon_fee ?? 0).toLocaleString("ja-JP") : "既定"} /* ★起票156（2026-11-24）: 欄の中の薄い文字は数字だけ（「基本 ¥3,000」が欄からはみ出していた）＝説明は欄の外 */
                            onChange={(v) => setRankVals((p) => ({ ...p, [row.key]: { ...vals, hon: v } }))}
                            style={{ ...input, textAlign: "right" }} width={110} ariaLabel="本指名料" />
                          {isDefault && vals.hon === "" && <small style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 2 }} data-rank-default-note="1">基本の額を使います</small>}
                        </td>
                        <td data-label="場内指名料" style={{ textAlign: "right" }}>
                          <MoneyInput value={vals.jonai}
                            placeholder={isDefault ? (store.jonai_fee ?? 0).toLocaleString("ja-JP") : "既定"} /* ★起票156（2026-11-24）: 欄の中の薄い文字は数字だけ（「基本 ¥3,000」が欄からはみ出していた）＝説明は欄の外 */
                            onChange={(v) => setRankVals((p) => ({ ...p, [row.key]: { ...vals, jonai: v } }))} ariaLabel="場内指名料"
                            style={{ ...input, width: 110, textAlign: "right" }} />
                          {isDefault && vals.jonai === "" && <small style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 2 }} data-rank-default-note="1">基本の額を使います</small>}
                        </td>
                        <td className="col-state" data-label="状態">
                          {rank ? (
                            <button type="button" disabled={busy}
                              className={`nox-statebadge is-btn${rank.is_active ? " on" : ""}`}
                              title={rank.is_active ? "クリックで無効にする" : "クリックで有効にする"}
                              onClick={() => void toggleRank(rank)}><i />{rank.is_active ? "有効" : "無効"}</button>
                          ) : (
                            <span style={{ fontSize: 14, color: "var(--sub)" }}>常時</span>
                          )}
                        </td>
                        <td className="col-act" data-label="操作">
                          <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end" }}>
                            <button type="button" style={btnLight} disabled={busy}
                              onClick={() => void saveRankRow(row.key)}>保存</button>
                            {rank && (() => {
                              const castRefs = rankCastRefs[rank.id] ?? 0;
                              const ruleRefs = rules.filter((x) => x.rank_id === rank.id).length;
                              const inUse = castRefs + ruleRefs > 0;
                              return (
                                <>
                                  <button type="button" disabled={busy || inUse}
                                    title={inUse ? `使用中（割当${castRefs}件・ルール${ruleRefs}件）` : "このランクを削除"}
                                    style={{ ...btnLight, color: inUse ? "var(--sub)" : "var(--bad)" }}
                                    onClick={() => void deleteRank(rank)}>削除</button>
                                  {inUse && (
                                    <span style={{ fontSize: 14, color: "var(--sub)", display: "block" }}>
                                      割当{castRefs}・ルール{ruleRefs}
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
              <input value={newRankName} onChange={(e) => setNewRankName(e.target.value)}
                placeholder="ランク名（例: S）" style={{ ...input, width: 180 }} />
              <button type="button" style={btnLight} disabled={busy || !newRankName.trim()}
                onClick={() => void addRank()}>＋ ランクを追加</button>
            </div>
            <AtMark id="rank-shift" />
            {mig0208On() && <RankShiftTimeCard storeId={storeId} version={ranks.length} /> /* ★0208（N6）: ランクの出勤の時刻（旗の後ろ） */}
          </section>

          {/* ★裁定129（v8.1 P39・モック「VIP料金方式」カード）: 読み取りカード。方式A/B を rules から判定表示し
              「ルールで設定」導線のみ。保存 UI は置かない（店単位の VIP 列は無い＝mig 不要）。
              ★裁定118（要件書 §5）: 器はどちらも常時利用可（選択式トグルは作らない）＝表示は「使用中／未使用」の実態のみ。 */}
          {(() => {
            const vipSet = rules.filter((r) => r.seat_kind === "VIP" && r.is_active && (r.fee_kind === "set" || r.fee_kind === "extension"));
            const vipSetN = vipSet.filter((r) => r.fee_kind === "set").length;
            const vipExtN = vipSet.filter((r) => r.fee_kind === "extension").length;
            const vipCharge = rules.filter((r) => r.fee_kind === "vip_charge" && r.is_active).sort(ruleOrder);
            const vipAllSeatN = vipAllSeatRuleCount(rules); // ★#333: 前からある全席種の VIPチャージ（卓・カウンターにも加算される）
            const statePill = (on: boolean) => (
              <span className="nox-stpill" style={{ color: on ? "var(--v2-text)" : "var(--v2-muted)" }}>{on ? "使用中" : "未使用"}</span>
            );
            const unitOf = (r: PricingRule) => UNIT_LABEL[r.billing_unit ?? store.time_per] ?? "";
            return (
              <section className="nox-cardtop" style={{ ...card, marginBottom: 14 }}>
                <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>VIP料金方式</h3>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
                  VIP席の課金方法です。VIP 料金は2通り: <strong style={{ color: "var(--v2-text)" }}>席種「VIP」のセットルール</strong>（VIP 専用の基本料金＝方式A）か、
                  <strong style={{ color: "var(--v2-text)" }}>「VIPチャージ」</strong>（基本セットに追加で自動加算＝方式B）。
                  どちらも「料金適用ルール」タブで作ります（時間帯などの条件もルール側で管理）。
                </p>
                <div className="nox-listrow nox-setrow">
                  <span style={{ flex: 1, minWidth: 0 }}>
                    VIP専用料金
                    <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                      通常席とは別のセット・延長料金を使う方式（席種「VIP」のルール）。
                      {vipSet.length > 0 && <>　現在: セット {vipSetN} 件・延長 {vipExtN} 件</>}
                    </span>
                  </span>
                  {statePill(vipSet.length > 0)}
                </div>
                <div className="nox-listrow nox-setrow">
                  <span style={{ flex: 1, minWidth: 0 }}>
                    VIPチャージ
                    <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                      通常料金にVIPチャージを加算する方式（VIP 席の開卓で自動加算）。
                      {vipCharge.length > 0 && (
                        <>　現在: {vipCharge.slice(0, 3).map((r, i) => (
                          <span key={r.id}>{i > 0 && "／"}<span style={t.num}>{yen(r.amount)}</span>{unitOf(r)}{r.name ? `（${r.name}）` : ""}</span>
                        ))}{vipCharge.length > 3 && ` ほか${vipCharge.length - 3}件`}</>
                      )}
                    </span>
                  </span>
                  {statePill(vipCharge.length > 0)}
                </div>
                {vipAllSeatN > 0 && <div data-vip-all-seat={vipAllSeatN}><Message kind="error">{vipAllSeatRulesText(vipAllSeatN)}</Message></div>}{/* ★#333 */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
                  <span style={{ fontSize: 14, color: "var(--v2-muted)", flex: 1, minWidth: 0 }}>
                    VIP専用料金とVIPチャージの両方を使う店舗にも対応できます。実際の適用条件は料金適用ルール側で管理します。
                  </span>
                  <button type="button" style={btnLight} onClick={() => router.push("/master/pricing?tab=rules")}>ルールで設定</button>{/* ★MC2: タブは URL（?tab）で切替＝外側タブと同期 */}
                </div>
              </section>
            );
          })()}

          {/* ★M3（対応表・新設）: 名前付き料金（表示グループ）＝rules を name で束ねた読み取り専用ビュー */}
          <section className="nox-cardtop" style={card}>
            <h3 style={{ margin: "0 0 6px", fontSize: 14 }}>名前付き料金（表示グループ）</h3>
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
              料金適用ルールの行を名前でまとめた一覧表示です。編集は「料金適用ルール」タブで行います。
            </p>
            {(() => {
              const named = new Map<string, PricingRule[]>();
              for (const r of [...rules].sort(ruleOrder)) {
                if (r.name === null || !(TIMED_KINDS as readonly string[]).includes(r.fee_kind)) continue;
                const arr = named.get(r.name) ?? [];
                arr.push(r);
                named.set(r.name, arr);
              }
              if (named.size === 0) {
                return (
                  <p style={{ fontSize: 14, color: "var(--sub)", margin: 0 }}>
                    名前付きの料金ルールはまだありません（帯の「表示名」を付けるとここに並びます）。
                  </p>
                );
              }
              return (
                <div className="nox-ptwrap">
                  <table className="nox-ptable">
                    <thead>
                      <tr>
                        <th>名前（表示用）</th>
                        <th style={{ textAlign: "right" }}>セット料金</th>
                        <th style={{ textAlign: "right" }}>延長料金</th>
                        <th style={{ textAlign: "right" }}>VIPチャージ</th>
                        <th className="col-state">状態</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...named.entries()].map(([nm, rs]) => {
                        const rep = (fk: string) => rs.find((r) => r.fee_kind === fk);
                        const allOn = rs.every((r) => r.is_active);
                        return (
                          <tr key={nm}>
                            <td data-label="名前">
                              <span className="nox-pt-name">{nm}</span>
                              <small style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 2 }}>
                                ルール{rs.length}行がこの名前を使用
                              </small>
                            </td>
                            <td data-label="セット料金" style={{ textAlign: "right" }}>{cellLabel(rep("set"), true)}</td>
                            <td data-label="延長料金" style={{ textAlign: "right" }}>{cellLabel(rep("extension"), true)}</td>
                            <td data-label="VIPチャージ" style={{ textAlign: "right" }}>{cellLabel(rep("vip_charge"), false)}</td>
                            <td className="col-state" data-label="状態">
                              <span className={`nox-statebadge${allOn ? " on" : ""}`}><i />{allOn ? "有効" : "一部無効"}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
            <p style={{ fontSize: 14, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>
              この表は別に登録する物ではありません。同じ名前を持つ料金ルールをまとめて見せているだけです。
              どの時間帯・席種・区分に当たるかは「料金適用ルール」タブで決めます。
            </p>
          </section>
        </>
      )}

      {/* ═══ 会計ルール ═══
          ★DP-R 第3弾残（教訓26＝構造照合・裁定「A 採用＝読み取り専用ミラー＋基本料金への導線」）:
            モック nox-pricing-settings の会計ルールは**4カード**（営業日・時間計算／税・サービス料／
            端数・精算／確認・権限）。従来の実装は**1カードの注記**だけだった。
          ★齟齬の扱い（申告→裁定 A）: サービス料・カード手数料・端数単位・端数処理方法は
            `set_store_pricing` の引数で、**指名料（本指名・場内・同伴）と同一の upsert**。
            自動延長（time_mode）も `set_store_time_pricing` の引数。どちらも UI は「基本料金」タブの
            パネル1枚で保存する。ここへ入力を移すと **1本の atomic な upsert が2タブに割れる**ため、
            **この面は読み取り専用のミラー**にとどめ、編集導線だけを出す。
            ★保存系 RPC・PricingPanel / TimePricingPanel の保存経路は1文字も触っていない。
          ★表示値は**ページ読込時のスナップショット**（initial.store）＝基本料金タブで保存した直後は
            再読込で反映される。そのことも画面に書く（古い値を新しい値のように見せない）。
          ★列が無い項目（内税・外税／税計算前の値引き／締め後の伝票修正権限／監査ログ保存期間）は
            器を置いて disabled＋「準備中」（教訓25＝押しても何も起きないものを作らない）。 */}
      {tab === "checkout" && (
        <>
        {/* ① 営業日・時間計算 */}
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>営業日・時間計算</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>伝票の日付と時間料金の基準</p>
            </div>
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              営業日の切替時刻
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>この時刻までは前日の売上として集計します。</span>
            </span>
            <b className="num">{bizCutoffHm}</b>
            <a href="/master/business-hours" className="nox-link">営業時間で編集</a>
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              時間課金の確定
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                料率は伝票を開いた時刻の時間帯ルールで確定し、以後の設定変更・席移動・日付跨ぎでは変わりません
                （延長も開卓時の料率で加算）。指名料のランクだけは、指名行を追加した時点のランクで決まります。
              </span>
            </span>
            <b>伝票オープン時</b>
            <span className="nox-stpill">固定</span>
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              自動延長
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                セット時間を過ぎたぶんの延長料金を自動で足すかどうかです。
                （セット {store.set_min}分 {yen(store.set_fee)} ／ 延長 {store.ext_min}分 {yen(store.ext_fee)}・
                単位は{store.time_per === "person" ? "1名ごと" : "1卓ごと"}）
              </span>
            </span>
            <b>{store.time_mode === "auto" ? "自動で足す" : "手動で足す"}</b>
            <span style={{ fontSize: 14, color: "var(--sub)" }}>下の「基本料金」で編集</span>
          </div>
        </section>

        {/* ★M4（対応表・裁定確定＝D5）: 基本料金（どのルールにも当たらないとき）＝TimePricingPanel を会計設定へ移設 */}
        <AtMark id="price-base" />
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>基本料金（どのルールにも当たらないとき）</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>
                ルールが1件も一致しないときに使われます（店で 1 つの値・席種ごとの値はありません）。
              </p>
            </div>
          </div>
          <TimePricingPanel storeId={storeId} initial={{
            set_min: store.set_min, set_fee: store.set_fee, ext_min: store.ext_min, ext_fee: store.ext_fee,
            time_mode: store.time_mode, time_per: store.time_per,
          }} />
          {/* ★mig0144（N4(b)）: 延長指名（stores.ext_shimei_enabled）＝基本料金（どのルールにも当たらないとき）の隣・切替は 244 の例外 */}
          {!mig0217On() && <div style={{ borderTop: "1px solid var(--line)", marginTop: 12, paddingTop: 10 }}>{/* ★0217: 旗の後ろでは「指名・同伴料金」の枠へ移した */}
            <StoreFlagToggle storeId={storeId} flagKey="ext_shimei_enabled" isOwner={isOwner} initial={flags.ext_shimei_enabled}
              label="延長指名"
              desc="ONにすると、手動時間料金の店で延長のたびに本指名ごとの延長指名料（料金適用ルールの「延長指名料」）を加算します。OFF の店は延長時に指名料を加算しません" />
          </div>}
        </section>

        {/* ② 税・サービス料（★A2: サ料の編集をここへ集約＝M1 分割の受け側・税 form 不触）
            ★裁定131（v8.1 P52）: カード手数料（日報集計用）はここから外し「カード手数料」カードへ移設 */}
        <AtMark id="tax" />
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>税・サービス料</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>伝票に加算する料率と計算順</p>
            </div>
            <span className="nox-stpill" data-tax-mode={taxBase.pd === "tax_excluded" ? "excluded" : "included"} style={{ marginLeft: "auto" }}>{taxBase.pd === "tax_excluded" ? (taxBase.bts === "exempt" ? "この店は外税・免税事業者（消費税は加えません＝内税に直してください）" : "この店は外税（表示価格は税抜・会計で消費税を加算）") : "この店は内税（表示価格は税込）"}</span>{/* ★便 X13-G W-15 ⑤ ★裁定512-23（#296）: 免税×外税の店（今は 0 店）は会計で消費税を足さない＝札を実際に合わせる */}
          </div>
          {/* ★A2（対応表・移設）: read-only ミラー→編集区画へ置換（RPC set_store_pricing 不変・
              担当外フィールドは保存直前にサーバ現在値で埋める＝PricingPanel fields 分割の仕組み） */}
          <div style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <PricingPanel storeId={storeId} fields="service" hideSave saveRef={serviceSaveRef} vipRateOwner={isOwner} /* ★144: VIP 席のサービス料率の欄（オーナーだけ入れられる） */ initial={{
              hon_fee: store.hon_fee, jonai_fee: store.jonai_fee, dohan_fee: store.dohan_fee,
              service_rate: store.service_rate, card_tax_rate: store.card_tax_rate,
              round_unit: store.round_unit, round_mode: store.round_mode,
            }} />{/* ★便 SH-UI-c2 C2-15 ③: サ料率の保存は下の「税・サービス料を保存」にまとめる */}
          </div>
          {/* ★C4 §6-5（裁定90/91・T5）: 旧「内税/外税/適用しない」の同列3択を解体し2軸へ。
              価格表示（内税/外税）と事業者区分（課税/免税）は別概念＝免税は税計算方式ではなく店舗属性。
              保存は set_store_tax_config へ**7引数全値明示**（原則7）。開栓済み伝票へは非遡及（mig0113 凍結）。 */}
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              価格表示
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>料金を税込で持つか・税抜で持って会計時に消費税を加えるか。</span>
            </span>
            <SegSelect value={tPd} onChange={(v) => setTPd(v)}
              options={tBts === "exempt" ? [["tax_included", "内税"]] as const : [["tax_included", "内税"], ["tax_excluded", "外税"]] as const} />{/* ★裁定512-23（#296）: 免税事業者は外税を出さない */}
            {priceDisplaySwitchNoteOf(taxBase.pd, tPd) && !(tBts === "exempt" && tPd === "tax_excluded") && <span style={{ display: "block", width: "100%", fontSize: 14, color: "var(--sub)", lineHeight: 1.6 }} data-price-display-switch="1">{priceDisplaySwitchNoteOf(taxBase.pd, tPd)}</span>}{/* ★束 N1（12/3・312 案 A）: 切り替えを選んだ時だけの灰色の 1 行 */}
            {tBts === "exempt" && tPd === "tax_excluded" && <span style={{ display: "block", width: "100%" }} data-field-err="exempt-excluded"><Message kind="error">{EXEMPT_EXCLUDED_ERR}</Message></span>}
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              事業者区分
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>免税事業者は消費税の区分記載を行いません（適格簡易請求書は発行不可）。</span>
            </span>
            <SegSelect value={tBts} onChange={(v) => { setTBts(v); if (v !== "taxable") { setTInv("unregistered"); setTPd("tax_included"); } }}
              options={[["taxable", "課税事業者"], ["exempt", "免税事業者"]] as const} />
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              インボイス
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>適格請求書発行事業者の登録（課税事業者のみ）。</span>
            </span>
            <SegSelect value={tInv} onChange={(v) => setTInv(v)} disabled={tBts !== "taxable"} ariaLabel="インボイス"
              options={[["unregistered", "未登録"], ["registered", "登録済み"]] as const} />{/* ★便 SH-UI-c2 C2-15 ④: 免税事業者＝「未登録」に固定（登録済みは無効） */}
          </div>
          {tInv === "registered" && (
            <div className="nox-listrow nox-setrow">
              <span style={{ flex: 1, minWidth: 0 }}>
                登録番号
                <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>T＋数字13桁（レシートの適格簡易請求書に印字されます）。</span>
              </span>
              <input type="text" value={tReg} maxLength={14} placeholder="T1234567890123"
                onChange={(e) => { setTReg(e.target.value); setRegErr(null); }} style={{ ...input, width: 180, ...(regErr ? { borderColor: "var(--bad)" } : {}) }} />
              {regErr && <span style={{ display: "block", width: "100%" }} data-field-err="reg"><Message kind="error">{regErr}</Message></span>}
            </div>
          )}
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              税額の端数
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>一伝票につき税率ごとに1回だけ処理します（金額側の丸めとは別）。</span>
            </span>
            <SegSelect value={tRnd} onChange={(v) => setTRnd(v)}
              options={[["floor", "切り捨て"], ["round", "四捨五入"], ["ceil", "切り上げ"]] as const} />
          </div>
          {/* ★便 SH-UI-c2 C2-15 ③（Agoora 10/23 目視「内税が保存されない」）: 保存ボタンはこのブロックの直下に 1 つ＝サービス料率・価格表示・事業者区分・インボイス・端数をまとめて保存。
              旧＝価格表示の切替はここ、保存ボタンは 2 枚下の別カード（カード手数料の下）＝サ料の「保存」を押しても価格表示は送られず「保存されない」に見えた。保存後は右上バッジが即時に変わる（taxBase）。 */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "10px 0 2px" }} data-tax-save-row="1">
            <span style={{ fontSize: 14, color: "var(--sub)", flex: 1, minWidth: 0 }}>
              税設定の保存は、開卓済みの伝票に影響しません（開卓時の設定のまま）。{rules0175On() ? (mig0282On() ? "（丸め設定は、入金のまだ無い開卓済みの伝票に次の会計から適用。入金のあった伝票は最初の入金の時のまま）" : "（丸め設定は開卓済みの伝票にも次の会計から適用）") : ""}{/* ★便 SH-UI-c2 C2-16 ③（裁定424 候補）: 丸めは凍結しない＝フラグ true */}
            </span>
            {taxSavedSur !== null && <span style={{ fontSize: 14, color: "var(--bad)", flex: "1 1 100%", minWidth: 0 }} data-old-surcharge="1">前のカード手数料の率（{taxSavedSur}%）が残っています。ここで保存すると消えます（今のカード手数料は下の「カード手数料」の率です）。</span>}{/* ★147（裁定573-8）: 旧い率が残る店だけ・消す道＝この保存 */}
            {taxDirty && <span className="nox-stpill warn" data-unsaved="tax">未保存</span>}{/* ★便 X13-G W-17 ②: 未保存の印 */}
            {taxMsg && <Toast msg={taxMsg} />}
          </div>
          <div className="nox-actions" style={{ marginTop: 6 }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}<button style={btnDark} disabled={taxBusy} onClick={() => void saveTaxAndService()} data-tax-save="1">税・サービス料を保存</button></div>
        </section>

        {/* ★裁定131（v8.1 P52/P53/P54・モック「カード手数料」カード）: 2系統を1カードに同居。
            (1) 日報集計用 card_tax_rate＝PricingPanel fields="card_tax"（set_store_pricing・独自の保存ボタン）
            (2) お客様へ加算 card_surcharge_rate＝★C4 §6-6 の器（裁定90-⑤・裁定87 第2層・set_store_tax_config＝
                下の「税設定を保存」で保存）。有効/無効・率・警告文・ack は現状維持（ack はモックに無いが法務残置）。 */}
        <AtMark id="card" />
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>カード手数料</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>店の負担（日報の集計用）と、お客様に請求する手数料（伝票に加算）は別の設定です。それぞれの保存ボタンで保存します。</p>
            </div>
          </div>
          <div style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <b style={{ fontSize: 14, display: "block", marginBottom: 4 }}>カード手数料（店の負担・日報の集計用）</b>{/* ★便 X13-G W-17 ③ */}
            <PricingPanel storeId={storeId} fields="card_tax" initial={{
              hon_fee: store.hon_fee, jonai_fee: store.jonai_fee, dohan_fee: store.dohan_fee,
              service_rate: store.service_rate, card_tax_rate: store.card_tax_rate,
              round_unit: store.round_unit, round_mode: store.round_mode,
            }} />
          </div>
          {/* ★便 X13-G W-17 ②③: お客様に請求するカード手数料＝この節の保存ボタンだけで保存（インボイスなど無関係な欄のエラーで止めない） */}
          <div className="nox-listrow nox-setrow" data-card-fee="1">
            <span style={{ flex: 1, minWidth: 0 }}>
              <b style={{ fontSize: 14 }}>カード手数料（お客様に請求・伝票に加算）</b>
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>カードで入金するとき、入金額に率を掛けた額を「カード手数料」の行として伝票に加えます。率は整数%（既定 10%）。</span>
            </span>
            <SegSelect value={feeOn ? "on" : "off"} onChange={(v) => setFeeOn(v === "on")} options={[["off", "無効"], ["on", "有効"]] as const} disabled={!isOwner} ariaLabel="お客様への加算" />{/* ★#146: 保存（set_store_profile）はオーナーだけ＝店長には押せない形で見せる */}
            {feeOn && (
              <UnitBox post="%">{/* ★便 M5b M-50 */}
                <input inputMode="numeric" value={feeRate} onChange={(e) => setFeeRate(e.target.value.replace(/[^0-9]/g, ""))} disabled={!isOwner} style={{ ...input, width: 70, textAlign: "right" }} aria-label="お客様に請求する率（%）" />
              </UnitBox>
            )}
          </div>
          {feeOn && (
            <div style={{ fontSize: 14, color: "var(--warning)", margin: "6px 0 2px" }}>
              加盟店契約でカード手数料の転嫁が禁止・制限されている場合があります。契約上の可否を確認してください
            </div>
          )}{/* ★便 X13-G W-17: 有効のあいだは契約の注意を出す（文面は /mine の確認と同じ＝contract-ack.ts） */}
          {feeOn && feeSaved === 0 && !ackRecorded && (
            <label style={{ display: "flex", alignItems: "center", gap: 6, margin: "6px 0", fontSize: 14, color: "var(--warning)" }}>
              <input type="checkbox" checked={feeAck} onChange={(e) => setFeeAck(e.target.checked)} disabled={!isOwner} />
              加盟店契約でカード手数料の転嫁が禁止・制限されていないことを確認しました（保存すると記録が残ります）
            </label>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "8px 0 4px" }}>
            {feeDirty && <span className="nox-stpill warn" data-unsaved="card-fee">未保存</span>}
            {feeMsg && <span data-card-fee-msg="1"><Message kind={feeMsg.includes("保存しました") || feeMsg.includes("無効にしました") ? "success" : "error"}>{feeMsg}</Message></span>}
          </div>
          <div className="nox-actions" style={{ marginTop: 6 }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}<button type="button" style={btnDark} disabled={feeBusy || !isOwner} onClick={() => void saveCardFee()} data-save-card-fee="1">お客様への加算を保存</button></div>
          {!isOwner && <p style={{ fontSize: 14, color: "var(--sub)", margin: "4px 0 0", textAlign: "center" }} data-card-fee-owner-only="1">お客様に請求するカード手数料は、オーナーだけが変更できます。</p>}{/* ★#146: 前＝店長も押せて、押すと「権限がありません」で断られた */}
          {/* ★0160（起票96・T6・便 M4-4）: 加盟店契約の確認の記録＝店設定 contract_ack（owner／manager・set_store_mine_settings）。記録済みなら有効化時のチェックは出さない。改定時は店が OFF→ON で再確認（仮決め） */}
          <div className="nox-listrow nox-setrow" style={{ marginTop: 6 }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              加盟店契約の確認（記録）
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>{ackRecorded ? "契約上の可否を確認済みとして記録しています。契約内容が改定されたら OFF にして再確認してください" : "未記録。カード手数料を有効化して保存すると記録されます（ここで直接 ON にもできます）"}</span>
            </span>
            <SegSelect value={ackRecorded ? "on" : "off"} onChange={(v) => void recordContractAck(v === "on")} options={[["off", "OFF"], ["on", "ON"]] as const} disabled={ackBusy} ariaLabel="加盟店契約の確認（記録）" />
          </div>
        </section>


        {/* ③ 端数・精算（読み取り専用ミラー） */}
        <AtMark id="round" />
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>端数・精算</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>最終金額の丸めと割引処理</p>
            </div>
          </div>
          {/* ★A4（対応表・移設）: 丸め2値の read-only ミラー → 編集区画へ置換（最終合計の丸め・税端数とは別） */}
          <div style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <PricingPanel storeId={storeId} fields="round" initial={{
              hon_fee: store.hon_fee, jonai_fee: store.jonai_fee, dohan_fee: store.dohan_fee,
              service_rate: store.service_rate, card_tax_rate: store.card_tax_rate,
              round_unit: store.round_unit, round_mode: store.round_mode,
            }} />
          </div>
        </section>

        {/* ④ 確認・権限（列が無い＝器のみ） */}
        <section className="nox-cardtop" style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14 }}>確認・権限</h3>
              <p style={{ fontSize: 14, color: "var(--sub)", margin: "2px 0 0" }}>誤操作を防ぐ会計フロー</p>
            </div>
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              会計確定前の確認
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                レジの会計は「請求を確認 → 入金 → 会計を完了」の3段で、確認画面は常に表示されます（切替はありません）。
              </span>
            </span>
            <b>常に表示</b>
            <span className="nox-stpill">固定</span>
          </div>
          <div className="nox-listrow nox-setrow">
            <span style={{ flex: 1, minWidth: 0 }}>
              監査ログ
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)" }}>
                料金・伝票の変更履歴は全件記録されます（削除していません）。履歴は「操作履歴」画面で確認できます。
              </span>
            </span>
            <a href="/audit" className="nox-link">操作履歴を見る</a>
          </div>
        </section>

        <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", lineHeight: 1.8 }}>
          {/* ★段②b: 「基本料金」タブは廃止＝編集はこのタブ内へ集約（D5）。読み取り専用の残りは営業日切替時刻のみ */}
          保存直後の値は、この画面を開き直すと反映されます。{/* ★束 E-3（食い違い 145）: 0282 の後の動き */}丸めとカード手数料は、入金のまだ無い伝票には次の会計から、入金のあった伝票には最初の入金の時の値のまま効きます。
        </p>
        </>
      )}

      {/* ═══ 料金区分モーダル（裁定116・mig0127） ═══ */}
      {catModalOpen && (
        <Modal onClose={() => setCatModalOpen(false)} maxWidth={440}>
          <div className="nox-formmodal-head">
            <strong>{catEditId !== null ? "料金区分を編集" : "料金区分を追加"}</strong>
            <button type="button" className="nox-formmodal-x" onClick={() => setCatModalOpen(false)} aria-label="閉じる">×</button>
          </div>
          <div className="nox-field">
            <span className="lab">区分名（40文字まで）</span>
            <input type="text" value={cName} maxLength={40} placeholder="例 初来店"
              onChange={(e) => setCName(e.target.value)} style={inputLg} />
          </div>
          <div className="nox-field">
            <span className="lab">状態</span>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <button type="button" role="switch" aria-checked={cActive}
                className={cActive ? "nox-switch on" : "nox-switch"} onClick={() => setCActive((v) => !v)}><i /></button>
              この区分を有効にする
            </label>
            <span className="hint">停止中の区分は開卓時に選べません（削除はしない運用です）。</span>
          </div>
          {cErr && <Message kind="error" style={{ margin: "8px 0 0" }}>{cErr}</Message>}
          <div className="nox-formmodal-foot">
            <button type="button" style={btnGhostLg} disabled={busy} onClick={() => setCatModalOpen(false)}>キャンセル</button>
            <button type="button" style={btnPrimaryLg} disabled={busy} onClick={() => void saveCat()}>この区分を保存</button>
          </div>
        </Modal>
      )}

      {/* ═══ 帯編集モーダル（モックの drawer 相当） ═══ */}
      {modalOpen && (
        <Modal onClose={() => setModalOpen(false)} maxWidth={560} scroll>
          <div className="nox-formmodal-head">
            <strong>{editKey !== null ? "時間帯料金を編集" : "時間帯料金を追加"}</strong>
            <button type="button" className="nox-formmodal-x" onClick={() => setModalOpen(false)} aria-label="閉じる">×</button>
          </div>

          <div className="nox-field">
            <span className="lab">時間帯（両方空欄＝終日）</span>
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <TimeInput value={mFrom} onChange={(v) => setMFrom(v)} maxHour={23} placeholder={!mFrom && !mTo ? "終日" : undefined} />
              <span style={{ color: "var(--sub)" }}>〜</span>
              <TimeInput value={mTo} onChange={(v) => setMTo(v)} maxHour={23} after={mFrom} placeholder={!mFrom && !mTo ? "終日" : undefined} />
            </div>
            <span className="hint">
              {bizCutoffHm} より前は「翌日」の時刻として扱います。終了時刻の1分前までが適用範囲です。
              営業日区切りを跨ぐ帯は保存できません（2行に分けてください）。
              {/* ★R10（§4-a 確定）: 時間だけのルール禁止の hint */}
              時間帯だけを先に作ることはできません（料金とセットで保存します）。
            </span>
            {cutoffWholeDay && (
              <span className="hint" style={{ color: "var(--gold2)" }}>
                開始と終了が営業日区切り（{bizCutoffHm}）と同時刻のため「終日の帯」として保存されます。
              </span>
            )}
          </div>

          {/* ★mig0107（P-1）: 表示名（任意）。時間帯の直下＝帯を識別する情報のまとまりに置く。
              1帯の最大3行（set/extension/dohan）へ同じ値が配られる。空欄は null（未設定）。 */}
          <div className="nox-field">
            <span className="lab">表示名（任意・40文字まで）</span>
            <input
              type="text" value={mName} maxLength={40}
              placeholder="例 平日ナイト"
              onChange={(e) => setMName(e.target.value)}
              style={inputLg}
            />
            <span className="hint">一覧での見分け用です。料金の適用条件には影響しません（空欄可）。</span>
          </div>

          {/* ★mig0112（C3・裁定90-②）: 税区分。UI 露出は3値＝taxable_8 は enum に存在するが準備中
              （複数税率レシートの完全対応＝F5 と同時に開放・解錠に mig 不要）。帯の3行へ同値が配られる。 */}
          <div className="nox-field">
            <span className="lab">税区分</span>
            <SegSelect value={mTax} onChange={(v) => setMTax(v)}
              options={[["taxable_10", "課税10%"], ["exempt", "非課税"], ["out_of_scope", "不課税"]] as const} />
            <span className="hint">
              通常の料金は課税10%です。非課税・不課税は取引の性質で決まる場合のみ選択してください。
            </span>
          </div>

          <div className="nox-field">
            <span className="lab">席種</span>
            <SegSelect value={mSeat} onChange={(v) => setMSeat(v)}
            options={[["", "全席種"], ["卓", "卓"], ["カウンター", "カウンター"], ["VIP", "VIP"]] as const} />
          </div>

          {/* ★mig0128（D3・裁定R4）: 料金区分（帯単位1値＝保存で3行へ同値配布）。選択肢=active 区分
              （sort 順）＋「全区分」（既定）。停止中区分は既存帯が参照中の場合のみ現値として表示。 */}
          {(cats.some((c) => c.is_active) || mCat !== "") && (
            <div className="nox-field">
              <span className="lab">料金区分</span>
              <select value={mCat} onChange={(e) => setMCat(e.target.value)} style={{ ...inputLg, width: "100%" }}>
                <option value="">全区分（区分を問わず適用）</option>
                {cats.filter((c) => c.is_active).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
                {mCat !== "" && !cats.some((c) => c.is_active && c.id === mCat) && (
                  <option value={mCat}>
                    {cats.find((c) => c.id === mCat)?.name ?? "（不明な区分）"}（停止中）
                  </option>
                )}
              </select>
              <span className="hint">
                区分を指定すると、その区分で開栓した伝票にだけこの帯が適用されます（同じ並びでは区分付きが優先）。
              </span>
            </div>
          )}

          <div className="nox-field">
            <span className="lab">適用日</span>
            <DowChips name="band" ariaLabel="適用日" labels={DOW_LABELS} selected={(i) => mDays[i]} closed={(i) => closedDows.includes(i)}
              onToggle={(i) => setMDays((p) => p.map((v, j) => (j === i ? !v : v)))} />{/* ★M-144 ②: 定休日は灰色＋「定休」・押しても反応しない */}
          </div>

          <div className="nox-field">
            <span className="lab">料金（空欄＝その料金はこの帯では設定しない）</span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <label style={{ fontSize: 14, color: "var(--sub)" }}>セット料金
                <MoneyInput value={mSetFee} onChange={setMSetFee}
                  style={{ ...inputLg, marginTop: 4 }} width="100%" placeholder={`基本 ${yen(store.set_fee)}`} ariaLabel="セット料金" />
              </label>
              <label style={{ fontSize: 14, color: "var(--sub)" }}>セット時間（分・空欄＝基本 {store.set_min}分）
                <input type="number" min={1} value={mSetMin} onChange={(e) => setMSetMin(e.target.value)}
                  disabled={mSetFee === ""} style={{ ...inputLg, marginTop: 4 }} />
              </label>
              <label style={{ fontSize: 14, color: "var(--sub)" }}>延長料金
                <MoneyInput value={mExtFee} onChange={setMExtFee}
                  style={{ ...inputLg, marginTop: 4 }} width="100%" placeholder={`基本 ${yen(store.ext_fee)}`} ariaLabel="延長料金" />
              </label>
              <label style={{ fontSize: 14, color: "var(--sub)" }}>延長単位（分・空欄＝基本 {store.ext_min}分）
                <input type="number" min={1} value={mExtMin} onChange={(e) => setMExtMin(e.target.value)}
                  disabled={mExtFee === ""} style={{ ...inputLg, marginTop: 4 }} />
              </label>
              {mig0279On() && (/* ★束 E-3（U9・裁定567-4・567-5）: 延長の行の割合（延長指名料・延長のバック）。空＝今の値のまま（新しい行は初期値の決まり＝店の延長の分より短い行は 50・ほか 100） */
                <label style={{ fontSize: 14, color: "var(--sub)" }}>延長 1 回の延長指名料とバックの割合（指名料×割合）
                  <select value={mExtPct} onChange={(e) => setMExtPct(e.target.value)} disabled={mExtFee === ""} data-ext-pct="1" style={{ ...inputLg, marginTop: 4 }}>
                    <option value="">今の値のまま（新しい行は初期値）</option>
                    <option value="100/100">指名料 100%・バック 100%</option>
                    <option value="50/50">指名料 50%・バック 50%</option>
                    <option value="100/50">指名料 100%・バック 50%</option>
                    <option value="50/100">指名料 50%・バック 100%</option>
                    <option value="0/0">延長指名料なし・バックなし</option>
                  </select>
                  <span data-ext-nom-note="pricing" style={{ display: "block", fontSize: 14, marginTop: 4 }}>{EXT_NOM_EFFECT_NOTE}</span>{/* ★EXT2 版 2（V2・7 節の推奨イ・案） */}
                </label>
              )}
              <label style={{ fontSize: 14, color: "var(--sub)" }}>同伴料金（人数分加算）
                <MoneyInput value={mDohan} onChange={setMDohan}
                  style={{ ...inputLg, marginTop: 4 }} width="100%" placeholder={`基本 ${yen(store.dohan_fee)}`} ariaLabel="同伴料金" />
              </label>
              {/* ★mig0130（裁定118）: VIPチャージ＝額のみ（分数なし・セット/延長とは独立の加算行） */}
              <label style={{ fontSize: 14, color: "var(--sub)" }}>VIPチャージ（セットに加算）
                <MoneyInput value={mVip} onChange={setMVip}
                  style={{ ...inputLg, marginTop: 4 }} width="100%" placeholder="例 3,000（空欄=なし）" ariaLabel="VIPチャージ" />
              </label>
            </div>
            <span className="hint">
              VIPチャージは席種「VIP」の帯にだけ入れられます（VIP 席の開卓でだけ自動加算・基本セットとは別の行）。
            </span>
            {mVip !== "" && mSeat !== "VIP" && <span style={{ display: "block", width: "100%" }} data-field-err="vip-seat"><Message kind="error">{VIP_SEAT_REQUIRED_ERR}</Message></span>}{/* ★裁定511-20（#333） */}
          </div>

          {/* ★332（裁定408 追補1・Agoora 2026-11-29）: VIPチャージのかかり方と「延長 1 回あたり」。VIPチャージの額を入れた帯にだけ出す（保存は set_pricing_rule_vip）。 */}
          {mVip !== "" && (
            <div className="nox-field" data-vip-timing="1">
              <span className="lab">VIPチャージのかかり方</span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                <label style={{ fontSize: 14, color: "var(--sub)" }}>かかるタイミング
                  <select value={mVipTiming} onChange={(e) => setMVipTiming(e.target.value)} style={{ ...inputLg, width: "100%", marginTop: 4 }} aria-label="VIPチャージのかかるタイミング">
                    <option value="per_set">セットごと</option>
                    <option value="on_entry">入店時に 1 回だけ</option>
                  </select>
                </label>
                <label style={{ fontSize: 14, color: "var(--sub)" }}>延長 1 回あたり（空欄＝足さない）
                  <MoneyInput value={mVipTiming === "on_entry" ? "" : mVipExt} onChange={setMVipExt} disabled={mVipTiming === "on_entry"}
                    style={{ ...inputLg, marginTop: 4 }} width="100%" placeholder="例 2,500" ariaLabel="VIPチャージ 延長 1 回あたり" />
                </label>
              </div>
              <span className="hint">
                「セットごと」は、開卓のときの VIPチャージに加えて、延長 1 回ごとに「延長 1 回あたり」の額を別の行で足します（卓ごと／人ごとは VIPチャージの課金単位と同じ）。席種「VIP」の延長料金がある店では足しません（延長の額そのものが VIP の額のため）。開卓時に確定し、以後の変更は既存伝票に影響しません。
              </span>
            </div>
          )}

          {/* ★mig0130（裁定118-2）: 課金単位（set/extension/vip_charge のみ・同伴は対象外＝'bad unit kind' の UI 前置）。
              「店の設定に従う」=null＝stores.time_per フォールバック（既存店は挙動不変）。 */}
          <div className="nox-field">
            <span className="lab">課金単位（料金ごと・「店の設定に従う」＝{store.time_per === "person" ? "1名あたり" : "1卓あたり"}）</span>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
              {([["セット", mUnitSet, setMUnitSet], ["延長", mUnitExt, setMUnitExt], ["VIPチャージ", mUnitVip, setMUnitVip]] as const).map(([lab, v, set]) => (
                <label key={lab} style={{ fontSize: 14, color: "var(--sub)" }}>{lab}
                  <select value={v} onChange={(e) => set(e.target.value)} style={{ ...inputLg, width: "100%", marginTop: 4 }}>
                    <option value="">店の設定に従う</option>
                    <option value="person">1名あたり</option>
                    <option value="table">1卓あたり</option>
                  </select>
                </label>
              ))}
            </div>
            <span className="hint">開卓時に確定し、以後の変更は既存伝票に影響しません（同伴は人数分固定＝単位設定なし）。</span>
          </div>

          <div className="nox-field">
            <span className="lab">状態</span>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <button type="button" role="switch" aria-checked={mActive}
                className={mActive ? "nox-switch on" : "nox-switch"} onClick={() => setMActive((v) => !v)}><i /></button>
              この時間帯を有効にする
            </label>
          </div>

          {mErr && <Message kind="error" style={{ margin: "8px 0 0" }}>{mErr}</Message>}

          <div className="nox-formmodal-foot">
            {editKey !== null && (
              <button type="button" style={{ ...btnGhostLg, color: "var(--bad)" }} disabled={busy}
                onClick={() => void deleteBand()}>削除</button>
            )}
            <button type="button" style={btnGhostLg} disabled={busy} onClick={() => setModalOpen(false)}>キャンセル</button>
            <button type="button" style={btnPrimaryLg} disabled={busy} onClick={() => void saveBand()}>
              この時間帯を保存
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
