"use client";
import { Message } from "@/components/ui/toast"; // ★見やすさ 2 の M: 保存の帯の赤い字
import HelpQ from "@/components/nox/help/help-q"; // ★見やすさ 1 の後半: 長い説明は「ⓘ 説明」（番号なしの HelpQ＝店の画面で InfoTip を直に使わない e(7c)）
import GroupedNumberInput from "@/components/ui/grouped-number-input"; // ★便 X13-G W-12 ④: 3 桁区切りの入力欄

// U-2（裁定101 段2 ②〜⑤）: 待遇プランのセクション編集面。
//   保存単位＝セクション（裁定101 §3・既存 RPC をそのまま呼ぶ・一括保存なし）。
//   plan の draft は本コンポーネントが1本で持ち、各節の「保存」は set_comp_plan 16引数**全明示**で
//   draft 全体を送る（教訓43 型＝省略で default に戻さない・rate は mode='rate' のときのみ値送信）。
//   各節に 保存済み/未保存 表示・失敗はその節だけ赤（裁定101 §3）。器なし項目は準備中バッジ（C5・起票#42）。
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { mig0198On, mig0202fOn } from "@/lib/nox/rules-0175/flag"; // ★0198（夜便レーン 3）: 貸付の同意の項目＝手貼り前は出さない・送らない（set_comp_plan は 32 引数のまま）
import * as t from "@/lib/nox/ui/theme";
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import SegSelect from "@/components/ui/seg-select";
import { prepItemOf } from "@/lib/nox/comp-methods";
import { NORM_AXES, NORM_AXIS_LABEL, NORM_AXIS_UNIT, normAxesOf } from "@/lib/nox/store/norm-axes"; // ★裁定347（0171・便 P171）: プラン既定の目標 4 軸（採用 OFF の軸は入力口を出さない）
import { SLIDE_APPLY_LABEL, SLIDE_BASIS_LABEL, slideBasisOf, slideBasisPillOf, slideDescOf, slidePeriodOf, slidePillOf, type SlideBasis, type SlidePeriod } from "@/lib/nox/payroll/slide"; // ★N3b（裁定288-7）・★裁定338（0168）: 判定期間
import { isSectionOn, isSystemOn, pointSlideOn, salesSlideOn, slidesTabOnWithPayRate, type StoreSettings } from "@/lib/nox/store-systems"; // ★裁定269: 使う制度の出し分け
import { BONUS_TIER_MAX, bonusParamsOf, bonusTiersErrOf, bonusTiersLabel, bonusTiersOf, type BonusTier } from "@/lib/nox/bonus-tiers"; // ★便 P173 T-2（起票110）: 達成ボーナスの多段
import { presetBackArgsOf, presetDupNoteOf, presetFieldLabelOf, presetRowsOf } from "@/lib/nox/comp/preset-back"; // ★F2（相談役 12/25 02:30）: 決まった名前の保存は額だけ替える
import { slideErrOf, slideToSave } from "@/lib/nox/comp/slide-rows"; // ★便 P174 T-1（裁定390）
import { planCreateGuideOf, planCreateSectionOf, planSaveFirstOf } from "@/lib/nox/plan-create-section"; // ★起票65（段ア）: 「時給・最低保証」OFF の店でも新しいプランを作れる
import PayRateTiersEditor from "./pay-rate-tiers-editor";
import CommissionTiersEditor, { type CommissionTier } from "./commission-tiers-editor";
import HourlyBandsEditor from "./hourly-bands-editor"; // ★時間帯の時給
import { HOURLY_AFTER_SAVE_JA } from "@/lib/nox/payroll/hourly-bands"; // ★相談役 11/26 の便 L2
import { hourlyBandsOn } from "@/lib/nox/rules-0175/flag"; // ★時間帯の時給 // ★0202f // ★2026-11-17 夜（相談役 Y3b）: 報酬率の段
import type { PayRateTier } from "@/lib/nox/rules-0175/canon";
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★便 P175-prep P-3
import { mig0279On } from "@/lib/nox/rules-0175/flag"; // ★束 E-3（U12）: 延長時のバック額
import { PLAN_AXIS_CONFIRM_TEXT, PLAN_REWARD_AXIS_LABEL, planAxisNeedsConfirmOf, planRewardAxisOf, planRewardAxisPatchOf, slideFieldsOf, STORE_AXIS_SHORT, type PlanRewardAxis } from "@/lib/nox/rules-0175/settings";
import { rewardAxisOf } from "@/lib/nox/store-systems"; // ★便 P175-prep P-3（裁定412 追補）→★便 M5 M-36: 表示だけ（planRewardAxisPatchOf は使わない）
import { EXT_NOM_EFFECT_NOTE } from "@/lib/nox/pricing/ext-shimei"; // ★EXT2 版 2（V2・案）
import {
  SlideInput, compErrJa, secTitle, BackTab, PRODUCT_BACK_OPTIONS, productBackArgsOf, productBackErrOf,
  type Plan, type Slide, type BackModeRow, type CompRow, type BackDef, type ProductBackMode,
} from "../comp-sections";
import { LegalPayCutNotice } from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）
import Modal from "@/components/ui/modal"; // ★効かない設定の便: 最低月額保証の確かめの窓
import { GUARANTEE_USE_TEXT, guaranteeAmountJa, guaranteeOffOf, guaranteeOnOf, type GuaranteeSave } from "@/lib/nox/comp/guarantee-use"; // ★効かない設定の便
import AtMark from "@/components/nox/at-mark"; // ★設定の入口の便: 場所の印（見えない目印）

type Draft = {
  id: string | null; name: string; base: number; active: boolean;
  advanceLoanAgreed: boolean; // ★0198 ★1（裁定458 ②）: 前借り（貸付）の取扱いに同意（comp_plans.advance_loan_agreed・agreed_at は RPC が刻む）
  honBack: number; jonaiBack: number; dohanBack: number;
  honMode: BackModeRow; honRate: number; jonaiMode: BackModeRow; jonaiRate: number;
  salesSlide: Slide[]; pointSlide: Slide[];
  slidePeriod: SlidePeriod; // ★裁定338（0168・便 P168）: 判定期間（新規プランの初期値 monthly・既存は現状値＝旧行 daily）
  slideApply: "next" | "current" | null; // ★便 P174 T-4（裁定395・0174 ★4）: 判定タイミング（null＝店設定に従う）。395 追補2＝主表示は判定期間（月／半月）・タイミングは「詳細設定」の奥
  slideBasis: SlideBasis; slideRankIds: string[]; // ★裁定343（0170・便 W5-2b）: 判定基準（sales／hon_count／dohan_count・既定 sales）と対象ランク（空＝全員）
  // ★裁定113/123（mig0134）: 商品販売バック3方式。rate/fixed は当該 mode のときだけ送信（他は null＝RPC pair と同条件）。
  //   値は mode 切替中も保持（hon/jonai の円/本値と同じ流儀＝裁定v）。
  productBackMode: ProductBackMode; productBackRate: number; productBackFixed: number;
  // ★裁定347（0171・便 P171）: プラン既定の目標 4 軸（空文字＝継承なし＝null）。キャスト別（cast_quotas／cast_norms）が上書き
  normDays: string; normDohan: string; normSales: string; normShimei: string;
};
const BLANK: Draft = {
  id: null, name: "", base: 0, active: true, advanceLoanAgreed: false,
  honBack: 0, jonaiBack: 0, dohanBack: 0,
  honMode: "per_count", honRate: 0, jonaiMode: "per_count", jonaiRate: 0,
  salesSlide: [], pointSlide: [],
  slidePeriod: "monthly", // ★裁定338: 新規プランの初期値＝月次
  slideApply: "next", // ★便 P174 T-4（ex_plan R-10）: 新規プランの UI 初期値＝前期の実績（DB の既定は null＝店設定）
  slideBasis: "sales", slideRankIds: [], // ★裁定343: 既定＝売上・全員
  productBackMode: "product_rule", productBackRate: 0, productBackFixed: 0,
  normDays: "", normDohan: "", normSales: "", normShimei: "", // ★裁定347: 既定＝継承なし
};
const normStr = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const normArg = (s: string): number | null => (s.trim() === "" ? null : Number(s.replace(/[^0-9]/g, "")));
const draftOf = (p: Plan): Draft => ({
  id: p.id, name: p.name, base: p.base, active: p.is_active,
  advanceLoanAgreed: p.advance_loan_agreed ?? false,
  honBack: p.hon_back, jonaiBack: p.jonai_back, dohanBack: p.dohan_back,
  honMode: (p.hon_back_mode ?? "per_count") as BackModeRow, honRate: p.hon_back_rate ?? 0,
  jonaiMode: (p.jonai_back_mode ?? "per_count") as BackModeRow, jonaiRate: p.jonai_back_rate ?? 0,
  salesSlide: p.sales_slide ?? [], pointSlide: p.point_slide ?? [],
  slidePeriod: slidePeriodOf(p.slide_period), // ★裁定338: 既存プランは現状値（旧行＝daily・読み替えなし）
  slideApply: p.slide_apply === "next" || p.slide_apply === "current" ? p.slide_apply : null, // ★便 P174 T-4: 既存プランは現状値（null＝店設定）
  slideBasis: slideBasisOf(p.slide_basis), slideRankIds: Array.isArray(p.slide_rank_ids) ? (p.slide_rank_ids as string[]) : [], // ★裁定343: 既存プランは sales・全員（0170 の既定）
  productBackMode: p.product_back_mode ?? "product_rule",
  productBackRate: p.product_back_rate ?? 0, productBackFixed: p.product_back_fixed ?? 0,
  normDays: normStr(p.norm_days_target), normDohan: normStr(p.norm_dohan_target), normSales: normStr(p.norm_sales_target), normShimei: normStr(p.norm_shimei_target), // ★裁定347（0171）
});
const PB_KEYS: (keyof Draft)[] = ["productBackMode", "productBackRate", "productBackFixed"];
const NORM_KEYS: (keyof Draft)[] = ["normDays", "normDohan", "normSales", "normShimei"]; // ★67（12/8 の下書き）: ノルマ（プラン既定の目標）の節の未保存の鍵

// ★便 W-10 #13: 第 2 期の項目の「準備中」バッジは撤去（出さない）

// components（最低保証／達成ボーナス）の行＋追加/編集フォーム。★モジュール階層＝state が親再レンダーで飛ばない。
function CompRows({ kind, section, comps, isOwner, onSave }: {
  kind: string; section: string; comps: CompRow[]; isOwner: boolean;
  onSave: (section: string, kind: string, over: { id: string | null; amount: number; priority: number; active: boolean; unit?: "month" | "day" }) => Promise<void>;
}) {
  const rows = comps.filter((c) => c.kind === kind);
  // ★0202f（相談役 11/22 3:00）: 保証は 1 つのプランに 1 つ（画面だけで限る・DB の set_comp_component は変えない）。保証がすでにあるときは「追加」を出さず、今の 1 つ（有効なものを先に）を直す形にする。
  //   単位（月の額／日給 × 出勤日数）はその 1 つの中で選ぶ（params.unit）。旗 MIG_0202F_APPLIED の後ろ（false は今のまま＝追加できる）。
  const single = kind === "guarantee_min" && mig0202fOn();
  const cur = single ? (rows.find((r) => r.is_active) ?? rows[0] ?? null) : null;
  const unitOf = (r: CompRow | null | undefined): "month" | "day" => ((r?.params as { unit?: unknown } | null | undefined)?.unit === "day" ? "day" : "month");
  const [unit, setUnit] = useState<"month" | "day">(() => unitOf(cur));
  const [amount, setAmount] = useState(0);
  const [editId, setEditId] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  // ★裁定106 B2: priority は UI から撤去＝固定送信（guarantee=100／achievement=90）。
  //   適用順は kind で決まり（achievement 加算→guarantee 床＝pay.ts）、同 kind 内は加算/逐次 max＝順序非依存
  //   （2026-09-01 実測＝挙動不変）。既存行の priority 値は上書き保存時にこの固定値へ収斂する。
  const FIXED_PRIORITY = kind === "guarantee_min" ? 100 : 90;
  useEffect(() => { if (single && cur) { setEditId(cur.id); setAmount(cur.amount ?? 0); setActive(cur.is_active); setUnit(unitOf(cur)); } }, [single, cur?.id, cur?.amount, cur?.is_active]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      {rows.length > 0 && (
        <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
        <table className="nox-table" style={{ marginBottom: 8 }}>
          <thead><tr>{["金額", "判定", "状態"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.id} onClick={() => { if (!isOwner) return; setEditId(c.id); setAmount(c.amount ?? 0); setActive(c.is_active); }}
                style={{ cursor: isOwner ? "pointer" : "default" }}>
                <td className="num">{(c.amount ?? 0).toLocaleString()} 円</td>{/* ★X-13-19: 通貨は接尾「円」（¥ 接頭撤去） */}
                <td>{kind === "guarantee_min" ? (single && unitOf(c) === "day" ? "日給 × 出勤日数" : "月（固定）") : "達成100%・1段（固定）"}</td>
                <td style={{ color: c.is_active ? "var(--ok)" : "var(--sub)" }}>{c.is_active ? "有効" : "無効"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      {isOwner && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 14, color: "var(--sub)" }}>{single ? (editId ? "保証（1 つ）" : "保証を入れる") : editId ? "編集中" : "追加"}</span>
          {single && (
            <span role="radiogroup" aria-label="保証の単位" style={{ display: "inline-flex", gap: 6 }} data-guarantee-unit={unit}>
              {([["month", "月の額"], ["day", "日給 × 出勤日数"]] as const).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={unit === v} onClick={() => setUnit(v)} style={{ ...(unit === v ? t.btnGold : t.btnGhost), ...t.btnSm }} data-guarantee-unit-opt={v}>{l}</button>
              ))}
            </span>
          )}
          <label style={{ fontSize: 14 }}>{kind === "guarantee_min" ? (single && unit === "day" ? "日給" : "保証額（月）") : "加算額"}{/* ★X-13-19: 単位は MoneyInput の「円」だけ（「円 円」の二重を解消） */}{" "}
            <MoneyInput value={amount} onChange={(v) => setAmount(Number(v || 0))} style={t.input} width={130} ariaLabel="金額" /></label>
          <label style={{ fontSize: 14 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> 有効</label>
          <button type="button" style={{ ...t.btnGhost, ...t.btnSm }}
            onClick={() => void onSave(section, kind, { id: editId, amount, priority: FIXED_PRIORITY, active, ...(single ? { unit } : {}) })} data-comp-save={kind}>
            {editId ? "更新" : "追加"}
          </button>
          {editId && !single && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { setEditId(null); setAmount(0); setActive(true); }}>追加に戻す</button>}
        </div>
      )}
    </div>
  );
}

// ★便 P173 T-2（起票110・0174 ★2）: 達成ボーナスの多段＝行（コンポーネント）ごとに段 {pct, amount} を 1〜10 段（＋／−・達成率は昇順）。
//   計算＝売上ノルマ（目標）×達成率に届いた段のうち最上段の加算額（★裁定404 既定 max・合計方式は 0175／P175 の店設定）（lib/nox/bonus-tiers.ts＝pay.ts と同じ純関数）。
function BonusRows({ comps, isOwner, salesAxisOn, onSave, onErr }: {
  comps: CompRow[]; isOwner: boolean; salesAxisOn: boolean;
  onSave: (over: { id: string | null; tiers: BonusTier[]; active: boolean }) => Promise<boolean>; // true＝保存できた（失敗時は節エラーを残すため reset しない）
  /** 保存前検査のエラー＝親の節エラー（secErr「達成ボーナス」）へ出す（素の <p> で描かない＝messages 規約） */
  onErr: (m: string) => void;
}) {
  const rows = comps.filter((c) => c.kind === "achievement_bonus");
  const BLANK_TIERS: BonusTier[] = [{ pct: 100, amount: 0 }];
  const [tiers, setTiers] = useState<BonusTier[]>(BLANK_TIERS);
  const [editId, setEditId] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const setTier = (i: number, patch: Partial<BonusTier>) => setTiers((v) => v.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const reset = () => { setEditId(null); setTiers(BLANK_TIERS); setActive(true); onErr(""); };
  return (
    <div>
      {!salesAxisOn && <p style={{ fontSize: 14, color: "var(--warn, var(--bad))", margin: "0 0 8px" }}>目標の軸（売上）を採用していません。「ノルマ設定（店）」で売上を ON にすると目標が入り、達成ボーナスが計算されます。</p>}
      {rows.length > 0 && (
        <div className="nox-tablewrap plain">
        <table className="nox-table" style={{ marginBottom: 8 }}>
          <thead><tr>{["段（達成率 → 加算額）", "状態"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((c) => {
              const ts = bonusTiersOf(c.params, c.amount);
              return (
                <tr key={c.id} data-bonus-row={c.id} onClick={() => { if (!isOwner) return; setEditId(c.id); setTiers(ts); setActive(c.is_active); onErr(""); }}
                  style={{ cursor: isOwner ? "pointer" : "default" }}>
                  <td className="num">{bonusTiersLabel(ts)}</td>
                  <td style={{ color: c.is_active ? "var(--ok)" : "var(--sub)" }}>{c.is_active ? "有効" : "無効"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      )}
      {isOwner && (
        <div data-bonus-editor="1">
          <div style={{ fontSize: 14, color: "var(--sub)", marginBottom: 6 }}>{editId ? "編集中" : "追加"}（売上ノルマの何％で、いくら足すか。届いた段のうち一番上の段の金額）</div>
          {tiers.map((x, i) => (
            <div key={i} style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }} data-bonus-tier={i}>
              <span style={{ fontSize: 14, color: "var(--sub)", minWidth: 36 }}>{i + 1} 段</span>
              <label style={{ fontSize: 14 }}>達成率{" "}
                <input inputMode="numeric" value={String(x.pct)} aria-label={`${i + 1} 段の達成率`} style={{ ...t.input, width: 70 }}
                  onChange={(e) => setTier(i, { pct: Number(e.target.value.replace(/[^0-9]/g, "") || 0) })} /> %</label>
              <label style={{ fontSize: 14 }}>加算額{" "}
                <MoneyInput value={x.amount} onChange={(v) => setTier(i, { amount: Number(v || 0) })} style={t.input} width={130} ariaLabel={`${i + 1} 段の加算額`} /></label>
              {tiers.length > 1 && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} aria-label={`${i + 1} 段を削除`} onClick={() => setTiers((v) => v.filter((_, j) => j !== i))}>−</button>}
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {tiers.length < BONUS_TIER_MAX && (
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm }}
                onClick={() => setTiers((v) => [...v, { pct: (v[v.length - 1]?.pct ?? 90) + 10, amount: v[v.length - 1]?.amount ?? 0 }])}>＋ 段を追加</button>
            )}
            <label style={{ fontSize: 14 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> 有効</label>
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }}
              onClick={() => { const e = bonusTiersErrOf(tiers); if (e) { onErr(e); return; } void onSave({ id: editId, tiers, active }).then((ok) => { if (ok) { setEditId(null); setTiers(BLANK_TIERS); setActive(true); } }); }}>
              {editId ? "更新" : "追加"}
            </button>
            {editId && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={reset}>追加に戻す</button>}
          </div>
        </div>
      )}
    </div>
  );
}

export default function PlanEditor({ storeId, isOwner, isManagerUp, plans, backs, selId, setSelId, setMsg, reload, show, onDirtyCounts, settings }: {
  storeId: string; isOwner: boolean; isManagerUp: boolean /* ★下書き 12/8（食い違い 68）: 自由バックは店長も（set_custom_back_def＝owner と自店の manager を通す） */; plans: Plan[]; backs: BackDef[];
  selId: string | null; setSelId: (v: string | null) => void;
  setMsg: (m: string) => void; reload: () => Promise<void>;
  /** ★裁定106 B1: タブ表示制御＝display 切替（PlanEditor は常時マウント＝draft/snapshot がタブ移動で消えない）。
   *  省略時は全節表示（従来互換）。 */
  show?: { base: boolean; backs: boolean; slides: boolean; achieve: boolean };
  /** ★裁定106 B1: 右パネル「保存状態」用＝節ごとの未保存件数（0/1）を親へ通知。 */
  onDirtyCounts?: (c: { base: number; backs: number; slides: number; norms: number }) => void;
  /** ★裁定269: stores.settings_json（sys_*）。OFF の節は描画しない（display 切替の vis とは別＝DOM に置かない） */
  settings?: StoreSettings;
}) {
  const supabase = createClient();
  const [draft, setDraft] = useState<Draft>(BLANK);
  const [snap, setSnap] = useState<string>(JSON.stringify(BLANK));
  const [comps, setComps] = useState<CompRow[]>([]);
  const [secErr, setSecErr] = useState<Record<string, string>>({});
  // ★夜便 2026-11-20 N2（Agoora 18:08 の決定 3＝画面だけ）: 報酬の軸は押した瞬間に保存しない＝下書き（null＝変えていない）→「保存」で確定
  const [axisDraft, setAxisDraft] = useState<PlanRewardAxis | "store" | null>(null);
  const [extBack, setExtBack] = useState<{ hon: string; jonai: string } | null>(null); // ★束 E-3（U12）: 延長時のバック額の下書き（null＝保存済みの値を出す）
  const [extBackBusy, setExtBackBusy] = useState(false);
  const [axisBusy, setAxisBusy] = useState(false);
  useEffect(() => { setAxisDraft(null); }, [draft.id]);
  // ③ 固定名プリセット（裁定101 補正3・器＝custom_back_defs）
  const [presetName, setPresetName] = useState("");
  const [presetValue, setPresetValue] = useState(0);
  const d = (patch: Partial<Draft>) => setDraft((v) => ({ ...v, ...patch }));

  useEffect(() => {
    const p = plans.find((x) => x.id === selId) ?? null;
    const nd = p ? draftOf(p) : BLANK;
    setDraft(nd); setSnap(JSON.stringify(nd)); setSecErr({});
    if (p) {
      void supabase.from("comp_plan_components")
        .select("id, kind, mode, amount, rate, params, priority, is_active")
        .eq("plan_id", p.id).order("priority")
        .then(({ data }) => setComps((data ?? []) as CompRow[]));
    } else setComps([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selId, plans]);

  // 節ごとの dirty 判定＝draft と保存時 snapshot の当該キー比較（保存は常に全16引数）
  const dirty = (keys: (keyof Draft)[]) => {
    const s = JSON.parse(snap) as Draft;
    return keys.some((k) => JSON.stringify(draft[k]) !== JSON.stringify(s[k]));
  };
  // ★裁定106 B1: タブごと未保存件数を親へ（achievement/自由バックは行単位保存＝対象外）
  const vis = show ?? { base: true, backs: true, slides: true, achieve: true };
  // ★裁定269-4: 節ごとに isSectionOn 1 条件（4 節＋自由バック表）
  const on = { base: isSectionOn(settings, "planEditorBase"), backs: isSectionOn(settings, "planEditorBacks"), slides: slidesTabOnWithPayRate(settings, plans as { reward_axis?: string | null }[], rules0175On()) /* ★便 GV-C C-5（R-5）: OR をやめ節ごと★2026-11-18: 報酬率のプランがあれば出す */, achieve: isSectionOn(settings, "planEditorAchieve"), backTab: isSectionOn(settings, "compBackTab") };
  const createSection = planCreateSectionOf(on); // ★起票65（段ア）: 新しいプランを作る節＝描かれている最初の節（基本・保証 → 各種バック → スライド）
  useEffect(() => {
    onDirtyCounts?.({
      base: dirty(["name", "base", "active"]) ? 1 : 0,
      backs: dirty(["honBack", "jonaiBack", "dohanBack", "honMode", "honRate", "jonaiMode", "jonaiRate", ...PB_KEYS]) ? 1 : 0,
      slides: dirty(["salesSlide", "pointSlide", "slidePeriod", "slideApply", "slideBasis", "slideRankIds"]) ? 1 : 0, // ★268（12/8 の下書き）: 右の「保存状態」も節の札と同じ鍵（旧＝売上・pt の段だけ＝対象ランク・判定期間・判定のタイミングを変えても「保存済み」のまま）
      norms: dirty(NORM_KEYS) ? 1 : 0, // ★効かない設定の便（相談役 12/25 17:05）: ノルマの 4 つはプランの保存で入る＝未保存を数える
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft, snap]);
  // ★裁定106 B2: 最低月額保証は「使う」で開く（既定 OFF＝有効な guarantee_min が無ければ畳む）
  const [useGuarantee, setUseGuarantee] = useState(false);
  useEffect(() => { setUseGuarantee(comps.some((c) => c.kind === "guarantee_min" && c.is_active)); }, [comps]);
  // ★効かない設定の便（相談役 12/25 17:05・案い）: 「使う」の付け外しは窓で確かめてから保存する＝印と本当の動きをいつも同じにする。行が無い時は今のまま欄の開け閉めだけ
  const [gAsk, setGAsk] = useState<{ on: boolean; rows: GuaranteeSave[] } | null>(null);
  const [gBusy, setGBusy] = useState(false);
  const toggleGuarantee = (on: boolean) => {
    const rows = on ? guaranteeOnOf(comps) : guaranteeOffOf(comps);
    if (rows.length === 0) { setUseGuarantee(on); return; }
    setGAsk({ on, rows });
  };
  async function saveGuaranteeUse() {
    if (!gAsk || !draft.id || gBusy) return;
    const tx = gAsk.on ? GUARANTEE_USE_TEXT.on : GUARANTEE_USE_TEXT.off, section = "基本給・保証", planId = draft.id;
    setGBusy(true);
    let ng: string | null = null;
    try {
      for (const r of gAsk.rows) { // 額と単位は今の行のまま（単位を落とすと日給の保証が月の額に変わる）
        const { error } = await supabase.rpc("set_comp_component", {
          p_id: r.id, p_plan_id: planId, p_kind: "guarantee_min", p_mode: "amount",
          p_amount: r.amount, p_rate: null, p_params: { period: "month", ...(r.unit ? { unit: r.unit } : {}) }, p_priority: 100, p_is_active: r.active,
        });
        if (error) { ng = compErrJa(error.message); break; }
      }
      const { data } = await supabase.from("comp_plan_components")
        .select("id, kind, mode, amount, rate, params, priority, is_active")
        .eq("plan_id", planId).order("priority");
      if (data) setComps(data as CompRow[]); // 印は読み直した行から決まる（1 つでも止められなければ付いたまま）
    } catch { ng = ng ?? "つながってから、もう一度お試しください"; }
    finally { setGBusy(false); setGAsk(null); }
    setSecErr((e) => ({ ...e, [section]: ng === null ? "" : `${tx.ng}（${ng}）` }));
    if (ng === null) setMsg(tx.done);
  }
  // ★裁定343（0170・便 W5-2b）: 対象ランクの候補＝自店の有効な cast_ranks（RLS 越し・名前順）。無ければ「全員」
  const [ranks, setRanks] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data } = await supabase.from("cast_ranks").select("id, name").eq("store_id", storeId).eq("is_active", true).order("sort_order").order("name");
      if (alive) setRanks(((data ?? []) as { id: string; name: string }[]));
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  const effApply: "next" | "current" = draft.slideApply ?? "current"; // ★便 X13-H H-8: 判定タイミングはプランだけ（null＝当期の累計・店の slide_apply は読まない）
  const clean = (s: Slide[]) => slideToSave(s); // ★便 P174 T-1（裁定390）: at=0 の行を除外（従来と同じ）

  async function savePlan(section: string) {
    // ★mig0134: フロント検証＝RPC の pair/範囲と同条件（当該 mode の値だけ検査・RPC へ投げる前に節へ赤）
    const pbErr = productBackErrOf(draft.productBackMode, draft.productBackRate, draft.productBackFixed);
    if (pbErr) { setSecErr((e) => ({ ...e, [section]: pbErr })); return; }
    // ★便 P174 T-1（裁定390）: スライドの段＝RPC（comp_plan_slide_check）と同条件で先に検査（1〜10 段・昇順・整数 ≥0）
    const slErr = slideErrOf(draft.salesSlide) ?? slideErrOf(draft.pointSlide);
    if (slErr) { setSecErr((e) => ({ ...e, [section]: slErr })); return; }
    const { data: newId, error } = await supabase.rpc("set_comp_plan", {
      p_id: draft.id, p_store_id: storeId, p_name: draft.name, p_base: draft.base,
      p_hon_back: draft.honBack, p_jonai_back: draft.jonaiBack, p_dohan_back: draft.dohanBack,
      p_sales_slide: clean(draft.salesSlide), p_point_slide: clean(draft.pointSlide),
      p_is_active: draft.active,
      ...(mig0198On() ? { p_advance_loan_agreed: draft.advanceLoanAgreed } : {}), // ★0198 ★1: 33 引数目（原則7＝明示値・手貼り前は送らない＝旧 32 引数の署名に合わせる）
      p_slide_period: draft.slidePeriod, // ★裁定338（0168）: 23 引数目（判定期間）
      p_slide_basis: draft.slideBasis, p_slide_rank_ids: draft.slideRankIds,
      p_slide_apply: draft.slideApply, // ★便 P174 T-4（裁定395・0174 ★4）: 30 引数目を常に明示（省略すると更新で null＝店設定に戻る） // ★裁定343（0170）: 24・25 引数目（判定基準・対象ランク＝空は全員）
      p_norm_days_target: normArg(draft.normDays), p_norm_dohan_target: normArg(draft.normDohan), p_norm_sales_target: normArg(draft.normSales), p_norm_shimei_target: normArg(draft.normShimei), // ★裁定347（0171）: 26〜29 引数目（プラン既定の目標・空＝null＝継承なし）
      p_hon_back_mode: draft.honMode, p_hon_back_rate: draft.honMode === "rate" ? draft.honRate : null,
      p_jonai_back_mode: draft.jonaiMode, p_jonai_back_rate: draft.jonaiMode === "rate" ? draft.jonaiRate : null,
      p_dohan_back_mode: "per_count", p_dohan_back_rate: null, // R-2b まで封印（裁定86-②）
      // ★mig0134（裁定113/123）: 19引数全明示（原則7）。rate/fixed は当該 mode のときだけ値・他は null
      ...productBackArgsOf(draft.productBackMode, draft.productBackRate, draft.productBackFixed,
        (() => { const cur = plans.find((x) => x.id === draft.id); return cur ? { hon: cur.product_back_fixed_hon ?? null, jonai: cur.product_back_fixed_jonai ?? null, free: cur.product_back_fixed_free ?? null } : null; })()), // ★便 P174: 区分別 3 欄（この画面に欄なし）は行の現在値を写す＝保存で null に戻さない
    });
    if (error) {
      setSecErr((e) => ({ ...e, [section]: compErrJa(error.message) }));
      return;
    }
    setSecErr((e) => ({ ...e, [section]: "" }));
    setSnap(JSON.stringify({ ...draft, id: draft.id ?? (newId as string) }));
    if (!draft.id && newId) setSelId(newId as string);
    setMsg(`${section}を保存しました`);
    await reload();
  }

  async function saveComp(section: string, kind: string, over: { id: string | null; amount: number; priority: number; active: boolean; unit?: "month" | "day" }) {
    if (!draft.id) { setSecErr((e) => ({ ...e, [section]: planSaveFirstOf(createSection) })); return; }
    const params = { period: "month", ...(over.unit ? { unit: over.unit } : {}) }; // ★便 P173 T-2: 達成ボーナスは saveBonus（多段）・★0202f: 保証の単位（month／day）
    const { error } = await supabase.rpc("set_comp_component", {
      p_id: over.id, p_plan_id: draft.id, p_kind: kind, p_mode: "amount",
      p_amount: over.amount, p_rate: null, p_params: params, p_priority: over.priority, p_is_active: over.active,
    });
    if (error) { setSecErr((e) => ({ ...e, [section]: compErrJa(error.message) })); return; }
    setSecErr((e) => ({ ...e, [section]: "" }));
    setMsg(`${section}を保存しました`);
    const { data } = await supabase.from("comp_plan_components")
      .select("id, kind, mode, amount, rate, params, priority, is_active")
      .eq("plan_id", draft.id).order("priority");
    setComps((data ?? []) as CompRow[]);
  }

  // ★便 P173 T-2（起票110）: 達成ボーナスの多段＝params {thresholds:[{pct, amount}]}・コンポーネントの amount＝1 段目（一覧の互換）・priority 90 固定（裁定106 B2）
  async function saveBonus(over: { id: string | null; tiers: BonusTier[]; active: boolean }): Promise<boolean> {
    const section = "達成ボーナス";
    if (!draft.id) { setSecErr((e) => ({ ...e, [section]: planSaveFirstOf(createSection) })); return false; }
    const { params, amount } = bonusParamsOf(over.tiers);
    const { error } = await supabase.rpc("set_comp_component", {
      p_id: over.id, p_plan_id: draft.id, p_kind: "achievement_bonus", p_mode: "amount",
      p_amount: amount, p_rate: null, p_params: params, p_priority: 90, p_is_active: over.active,
    });
    if (error) { setSecErr((e) => ({ ...e, [section]: compErrJa(error.message) })); return false; }
    setSecErr((e) => ({ ...e, [section]: "" }));
    setMsg(`${section}を保存しました`);
    const { data } = await supabase.from("comp_plan_components")
      .select("id, kind, mode, amount, rate, params, priority, is_active")
      .eq("plan_id", draft.id).order("priority");
    setComps((data ?? []) as CompRow[]);
    return true;
  }

  async function savePreset() {
    const args = presetBackArgsOf(backs, storeId, presetName, presetValue); // ★F2: 種類・条件・有効／無効は今の値のまま・替えるのは額だけ
    if (!args) return; // 同じ名前が 2 つ以上＝保存しない（欄の所に一覧の「編集」への案内を出している）
    const { error } = await supabase.rpc("set_custom_back_def", args);
    if (error) { setSecErr((e) => ({ ...e, "各種バック": compErrJa(error.message) })); return; }
    setMsg(`${presetName}を保存しました（自由バック）`);
    setPresetName(""); setPresetValue(0);
    await reload();
  }

  // 節ヘッダ（保存済み/未保存・節の保存ボタン・節ローカルのエラー）。stateless＝インライン定義で可。
  // ★U-2 是正1: 未選択（新規＝draft.id null）は 保存済み/未保存ピルを出さない（BLANK が「保存済み」に見える誤解の防止）。
  //   保存は「基本給・保証」節のみ活性＝ここでプランが作成される（他節はプラン作成後に活性）。
  // ★裁定104 補正: 節見出し・保存ボタンに編集中プラン名を明示（どのプランを編集しているかの迷子防止）
  const pname = draft.name.trim() || "新規プラン";
  // ★N2（報酬プラン v3.1・A層＝既存行のみ）: 節ヘッダ＝見出し（大セクション 16px＝規約 §9）＋説明1行＋保存ボタン右寄せ
  //   ＋保存状態ピル（保存済み=Green／未保存=Red＝規約 §11）。保存経路（set_comp_plan 節保存）は不変。
  // ★便 BTN（裁定242）: 節の保存は節の末尾の中央（旧＝見出しの右端）。SecHead と同じ props を受ける
  const SecSave = ({ keys, section }: { title?: string; keys: (keyof Draft)[]; section: string; desc?: string }) => {
    void keys;
    const creatable = section === createSection; // ★起票65（段ア）: 旧＝"基本給・保証" だけ
    const disabled = !draft.name.trim() || (draft.id === null && !creatable);
    if (!isOwner) return null;
    return (
      <div className="nox-actions" style={{ marginTop: 12 }} data-plan-save={section}>
        <button type="button" style={{ ...t.btnGold, ...t.btnSm, opacity: disabled ? 0.5 : 1 }} onClick={() => void savePlan(section)}
          disabled={disabled}
          title={draft.id === null && !creatable ? `先に「${createSection ?? "基本給・保証"}を保存」でプランを作成してください` : ""}>
          {section}を保存
        </button>
      </div>
    );
  };
  const SecHead = ({ title, keys, section, desc }: { title: string; keys: (keyof Draft)[]; section: string; desc?: string }) => {
    const isDirty = dirty(keys);
    const creatable = section === createSection; // ★起票65（段ア）: 旧＝"基本給・保証" だけ
    const disabled = !draft.name.trim() || (draft.id === null && !creatable);
    return (
      <div style={{ marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <h2 style={{ ...secTitle, margin: 0, fontSize: 16 }}>
            {title}<span style={{ fontSize: 14, fontWeight: 700, color: "var(--sub)" }}> — {pname}</span>
          </h2>
          {desc && [...desc].length > 40 && <HelpQ word="説明">{desc}</HelpQ>}{/* ★見やすさ 1 の後半（10:41 の L）: 全角 40 字を超える節の説明は「ⓘ 説明」の中へ（字は変えない） */}
          {draft.id !== null && (
            <span className="nox-stpill" style={{ borderColor: isDirty ? "var(--danger-bd)" : "rgba(119, 186, 131, .45)", color: isDirty ? "var(--danger-ink)" : "var(--ok)" }}>
              {isDirty ? "未保存" : "保存済み"}
            </span>
          )}
        </div>
        {desc && [...desc].length <= 40 && <p style={{ fontSize: 14, color: "var(--sub)", margin: "4px 0 0" }}>{desc}</p>}
        {secErr[section] && <p style={{ fontSize: 14, color: "var(--bad)", margin: "4px 0 0" }}>{secErr[section]}</p>}
      </div>
    );
  };
  // ★N2: 入力欄の単位を常時表示（規約 §3＝prefix/suffix・`¥ 5,000 円`／`20 %`／`¥ 4,000 円/本`）。値・onChange は不変＝表示だけ。
  // ★便 M5b M-50: 単位は入力欄と一体の枠（UnitBox＝正本 .unit）。MoneyInput は自前の ¥ の箱を持つ＝pre は渡さない
  const Unit = ({ pre, post, children }: { pre?: string; post?: string; children: React.ReactNode }) => <UnitBox pre={pre} post={post}>{children}</UnitBox>;
  const lbl: React.CSSProperties = { fontSize: 14, display: "inline-flex", flexDirection: "column", gap: 6 };
  const secCard: React.CSSProperties = { ...t.card, padding: 18, marginBottom: 20 };
  // ★139（12/8 の下書き）: 前借り（貸付）の同意の印＝描かれている最初の節に出す（planCreateSectionOf と同じ置き方）。旧＝「基本・保証」の節の中だけ＝その節を使わない店では出なかった
  const advLoanEl = (<>
          {mig0198On() && <LegalPayCutNotice style={{ flexBasis: "100%" }} />}
          {mig0198On() && (<label data-advance-loan-agreed style={{ ...lbl, flexDirection: "row", alignItems: "center", paddingBottom: 9 }}>{/* ★0198 ★1（裁定458 ②・夜便レーン 3）: 同意の有無は貸付の audit に残るだけ（拒否しない＝仮置き 5） */}
            <input type="checkbox" checked={draft.advanceLoanAgreed} onChange={(e) => d({ advanceLoanAgreed: e.target.checked })} disabled={!isOwner} /> 前借り（貸付）の取扱いに同意</label>)}
  </>);

  const PRESETS = ["ドリンクバック", "シャンパンバック", "ボトルバック"] as const;
  const presetRows = presetRowsOf(backs, storeId, presetName); // ★F2: 選んだ名前の、この店の行
  const presetBasis = presetRows[0]?.basis;

  // ★見やすさ 2 の M（相談役 12/18 13:32・紙 S2/作る順_見やすさ2_1218.md の M の節）: 4 つの節の保存は同じ savePlan（set_comp_plan を 1 回）＝下に固定の帯 1 つにまとめた。
  //   未保存の節がある時（新しいプランは名前を入れた時）だけ出す。失敗した時は何も入らず、赤い字を帯と節の見出しの下の両方に出す
  const DOCK_SECS: { sec: string; keys: (keyof Draft)[] }[] = [
    { sec: "基本給・保証", keys: ["name", "base", "active"] },
    { sec: "各種バック", keys: ["honBack", "jonaiBack", "dohanBack", "honMode", "honRate", "jonaiMode", "jonaiRate", ...PB_KEYS] },
    { sec: "スライド", keys: ["salesSlide", "pointSlide", "slidePeriod", "slideApply", "slideBasis", "slideRankIds"] /* ★268（12/8 の下書き）: 判定基準・対象ランクも */ },
    { sec: "ノルマ", keys: NORM_KEYS },
  ];
  const dockDirty = DOCK_SECS.filter((x) => dirty(x.keys));
  const dockSec = draft.id === null ? createSection : dockDirty[0]?.sec ?? null;
  const dockOn = isOwner && !!draft.name.trim() && !!dockSec && (draft.id === null || dockDirty.length > 0);
  const dockErr = dockSec ? secErr[dockSec] : "";
  return (
    <div>
      {/* ★U-2 是正1: 未選択（新規）時の誘導（編集系タブ表示時のみ） */}
      {draft.id === null && (vis.base || vis.backs || vis.slides || vis.achieve) && (
        <div style={{ ...t.card, marginBottom: 14, border: "1px solid var(--gold)", fontSize: 14 }}>
          <strong style={{ color: "var(--champ)" }}>新規プランの作成</strong>
          <span style={{ marginLeft: 8, color: "var(--sub)" }}>
            {planCreateGuideOf(createSection)}
          </span>
        </div>
      )}
      {/* ── ② 基本・保証（★裁定106: 保証時給が主・最低月額保証は「使う」で開く） ── */}
      {on.base && (<section id="base" className="nox-cardtop" style={{ ...secCard, display: vis.base ? undefined : "none" }}>{/* ★裁定269-4: planEditorBase */}
        <SecHead title="基本・保証" keys={["name", "base", "active"]} section="基本給・保証" desc="時給と保証条件を設定します。" />
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 10 }}>
          <label style={lbl}>プラン名
            <input placeholder="プラン名" value={draft.name} onChange={(e) => d({ name: e.target.value })} style={{ ...t.input, width: 240, maxWidth: "100%" }} disabled={!isOwner} /></label>
          <label style={lbl}>基本時給
            <MoneyInput value={draft.base} onChange={(v) => d({ base: Number(v || 0) })} style={t.input} width={120} disabled={!isOwner} ariaLabel="基本時給" /></label>
          <label style={{ ...lbl, flexDirection: "row", alignItems: "center", paddingBottom: 9 }}>
            <input type="checkbox" checked={draft.active} onChange={(e) => d({ active: e.target.checked })} disabled={!isOwner} /> 有効</label>
          {advLoanEl}{/* ★139（12/8 の下書き）: 「基本・保証」の節が描かれている店はここ（節が描かれない店は、描かれている最初の節に出す＝下の各種バック・スライド） */}
        </div>
        <label style={{ fontSize: 14, display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
          <input type="checkbox" checked={useGuarantee} onChange={(e) => toggleGuarantee(e.target.checked)} disabled={!isOwner} />
          最低月額保証を使う<span style={{ color: "var(--sub)" }}>（月の総支給が保証額に届かない場合に差額を補います）</span>
        </label>
        {gAsk && (() => { const tx = gAsk.on ? GUARANTEE_USE_TEXT.on : GUARANTEE_USE_TEXT.off; const close = () => { if (!gBusy) setGAsk(null); }; return (
          <Modal onClose={close} maxWidth={480} variant="dialog">
            <div role="dialog" aria-modal="true" aria-label={tx.title} data-guarantee-ask={gAsk.on ? "on" : "off"}>
              <h2 style={{ fontSize: 18, fontWeight: 800, color: "var(--champ)", margin: "0 0 10px" }}>{tx.title}</h2>
              {gAsk.rows.map((r) => <p key={r.id} style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 6px" }}>{tx.head}{guaranteeAmountJa(r)}</p>)}
              <p style={{ fontSize: 14, color: "var(--ink)", lineHeight: 1.7, margin: "0 0 16px" }}>{tx.body}</p>
              <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
                <button type="button" style={t.btnCancel44} disabled={gBusy} onClick={close}>やめる</button>
                <button type="button" style={{ ...t.btnGold, minHeight: 44, padding: "0 18px", fontSize: 16 }} disabled={gBusy} onClick={() => void saveGuaranteeUse()} data-guarantee-go="1">{tx.go}</button>
              </div>
            </div>
          </Modal>); })()}
        {useGuarantee && (
          <CompRows kind="guarantee_min" section="基本給・保証" comps={comps} isOwner={isOwner} onSave={saveComp} />
        )}
        {/* ★時間帯の時給（旗 HOURLY_BANDS_ON の後ろ）: owner だけ・保存済みプラン。★2026-11-25 夜（相談役 11/25 の便 G1）: 置き場を「スライド・ポイント」の節から「基本・保証」の節へ＝基本時給の代わりの額なのでここで決める（スライドの節は基本・保証のタブでは隠れ、スライドを使わない店では節ごと出ない＝本番の CLUB VESPER で表が出なかった）。役・会社の種類・基本時給の値・幅では絞らない */}
        {hourlyBandsOn() && draft.id && isOwner && <HourlyBandsEditor planId={draft.id} onErr={(m) => setSecErr((e) => ({ ...e, "基本給・保証": m }))} onSaved={async (m) => { setSecErr((e) => ({ ...e, "基本給・保証": "" })); setMsg(m); await reload(); }} />}
        {hourlyBandsOn() && !draft.id && isOwner && (/* ★相談役 11/26 の便 L2: 新しいプランは保存の前に時間帯の枠が見えない＝作り方の一言（Agoora が本番で確かめた） */
          <p data-hourly-after-save="1" style={{ margin: "10px 0 0", fontSize: 14, color: "var(--sub)", lineHeight: 1.6 }}>{HOURLY_AFTER_SAVE_JA}</p>
        )}
        {/* ★GV-63（便 P173）: 準備中チップ 3 つ（日給制・保証対象時間帯・保証判定単位）は撤去（押せないものを置かない＝教訓25） */}
        {/* ★見やすさ 2 の M（相談役 12/18 13:32）: 節の［基本給・保証を保存］は外し、下に固定の帯［このプランを保存］へ（同じ savePlan を 1 回） */}
      </section>)}

      {/* ── ③ 歩合・バック ── */}
      {on.backs && (<section id="backs" className="nox-cardtop" style={{ ...secCard, display: vis.backs ? undefined : "none" }}>{/* ★裁定269-4: planEditorBacks */}
        <SecHead title="歩合・バック" keys={["honBack", "jonaiBack", "dohanBack", "honMode", "honRate", "jonaiMode", "jonaiRate", ...PB_KEYS]} section="各種バック"
          desc="指名実績バックと商品販売バックを設定します。" />
        {draft.id === null && createSection === "各種バック" && (/* ★起票65（段ア）: 「基本・保証」の節が描かれない店＝この節でプラン名を入れて作る */
          <div style={{ marginBottom: 10 }} data-plan-create-name="各種バック"><label style={lbl}>プラン名
            <input placeholder="プラン名" value={draft.name} onChange={(e) => d({ name: e.target.value })} style={{ ...t.input, width: 240, maxWidth: "100%" }} disabled={!isOwner} /></label></div>
        )}
        {createSection === "各種バック" && mig0198On() && <div style={{ marginBottom: 10 }} data-advance-loan-in="各種バック">{advLoanEl}</div>}{/* ★139: 「基本・保証」の節が描かれない店＝この節に同意の印 */}
        {/* ★N2: 指名実績バック＝3ブロック（本指名／場内指名／同伴）。方式トグルは「固定額 円/本｜割合 %」（v3.1 逐語）・
            方式切替で単位 UI も同時に切替（規約 §4）。値の保持・送信形（rate は mode='rate' のときだけ）は不変。 */}
        <b style={{ fontSize: 14, display: "block", marginBottom: 6 }}>指名実績バック</b>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12, marginBottom: 10 }}>
          {([
            ["本指名バック", draft.honMode, (v: BackModeRow) => d({ honMode: v }), draft.honRate, (v: number) => d({ honRate: v }), draft.honBack, (v: number) => d({ honBack: v })],
            ["場内指名バック", draft.jonaiMode, (v: BackModeRow) => d({ jonaiMode: v }), draft.jonaiRate, (v: number) => d({ jonaiRate: v }), draft.jonaiBack, (v: number) => d({ jonaiBack: v })],
          ] as const).map(([title, mode, setMode, rate, setRate, amt, setAmt]) => (
            <div key={title} className="nox-inset" style={{ padding: "10px 12px" }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{title}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <SegSelect value={mode} onChange={(v) => setMode(v as BackModeRow)} disabled={!isOwner}
                  options={[["per_count", "固定額 円/本"], ["rate", "割合 %"]] as const} />
                <label style={lbl}>{mode === "rate" ? "バック率" : "バック額"}
                  {mode === "rate"
                    ? <Unit post="%"><input type="number" min={0} max={100} value={rate} onChange={(e) => setRate(Number(e.target.value))} style={{ ...t.input, width: 80 }} disabled={!isOwner} /></Unit>
                    : <Unit post="/本"><MoneyInput value={amt} onChange={(v) => setAmt(Number(v || 0))} style={t.input} width={120} disabled={!isOwner} ariaLabel="バック単価" /></Unit>}
                </label>
              </div>
            </div>
          ))}
          <div className="nox-inset" style={{ padding: "10px 12px" }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>同伴バック</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {/* 同伴の割合方式は R-2b まで封印（裁定86-②・対応表 C18＝準備中）＝トグルは出さず固定額のみ */}
              <span style={{ fontSize: 14, color: "var(--sub)" }}>固定額 円/本</span>
              <label style={lbl}>バック額
                <Unit post="/本"><MoneyInput value={draft.dohanBack} onChange={(v) => d({ dohanBack: Number(v || 0) })} style={t.input} width={120} disabled={!isOwner} ariaLabel="同伴バック" /></Unit>
              </label>
            </div>
          </div>
        </div>
        <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px" }} data-l-info="pct">{/* ★10:41 の L: 長い注は「ⓘ 説明」へ */}<HelpQ word="説明">
          ※割合方式は、レジの「この卓のキャスト」で本指名・場内指名にした時に伝票に入る指名料の額が対象です（本数で数えるバックとは別です）。
        </HelpQ></p>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>

        </div>
        {/* 固定名プリセット＋自由バック（裁定101 補正3・器＝custom_back_defs・set_custom_back_def 7引数） */}
        <b style={{ fontSize: 14, display: "block", margin: "12px 0 6px" }}>商品販売バック</b>
        <div className="nox-inset" style={{ padding: "10px 14px" }}>
          <b style={{ fontSize: 14 }}>ドリンク・ボトル・シャンパン（固定名プリセット）／自由バック</b>
          {/* ★裁定113/123（mig0132〜0134・起票#42 の「商品売上×率」を消化）: 商品販売バックの方式3択。
              product_rule＝商品ごとの設定（商品マスタのバック）・plan_rate＝同腕売上Σ×率・
              plan_fixed＝同腕按分数量Σ×固定額（円/1点・杯・品も同一計算）。判定と凍結は close 側（check_close）＝
              給与側は凍結値Σのみ。単位 UI は方式に連動して切替（UI 共通規約 §3/§4: 入力＝記号 `20 %`／`¥ 500 円/点`）。 */}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", margin: "8px 0 4px" }}>
            <label style={{ fontSize: 14 }}>商品販売バックの方式{" "}
              <SegSelect value={draft.productBackMode} onChange={(v) => d({ productBackMode: v as ProductBackMode })}
                options={PRODUCT_BACK_OPTIONS} />
            </label>
            {draft.productBackMode === "plan_rate" && (
              <label style={{ fontSize: 14 }} data-testid="pb-rate">売上の割合{" "}
                <Unit post="%"><input type="number" min={0} max={100} step={1} value={draft.productBackRate}
                  onChange={(e) => d({ productBackRate: Number(e.target.value) })} style={{ ...t.input, width: 70 }} disabled={!isOwner} /></Unit>
              </label>
            )}
            {draft.productBackMode === "plan_fixed" && (
              <label style={{ fontSize: 14 }} data-testid="pb-fixed">固定額{" "}
                <Unit post="/点"><MoneyInput value={draft.productBackFixed}
                  onChange={(v) => d({ productBackFixed: Number(v || 0) })} style={t.input} width={120} disabled={!isOwner} ariaLabel="商品バック固定額" /></Unit>
              </label>
            )}
          </div>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 6px" }} data-l-info="pb">{/* ★10:41 の L */}<HelpQ word="説明">
            {draft.productBackMode === "product_rule"
              ? "※商品ごとの設定（商品管理のバック額）で会計時に計算します。" /* ★相談役 12/25 02:50: 下のプリセットは給与で付くバック＝会計の商品ごとの計算（check_close）には使わない */
              : draft.productBackMode === "plan_rate"
                ? "※商品売上（按分後）× 割合を会計締め時に確定します。商品ごとのバック額は使いません（pt は別系統）。"
                : "※販売数（按分後）× 固定額（杯・品とも同一）を会計締め時に確定します。商品ごとのバック額は使いません（pt は別系統）。"}
          </HelpQ></p>
          {isOwner && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "6px 0 10px" }}>
              {PRESETS.map((n) => (
                <button key={n} type="button" style={{ ...t.btnGhost, ...t.btnSm, border: presetName === n ? "1px solid var(--gold)" : t.btnGhost.border }}
                  onClick={() => { setPresetName(n); setPresetValue(presetRowsOf(backs, storeId, n)[0]?.value ?? 0); }}>
                  {n}{presetRowsOf(backs, storeId, n).length > 0 ? "（登録済）" : ""}
                </button>
              ))}
              {presetName && presetRows.length > 1 && <span role="status" data-preset-dup="1" style={{ fontSize: 14, color: "var(--bad)" }}>{presetDupNoteOf(presetName, presetRows.length)}</span>}
              {presetName && presetRows.length <= 1 && (
                <>
                  <label style={{ fontSize: 14 }} data-preset-field={presetBasis ?? "flat"}>{presetName} {presetFieldLabelOf(presetBasis)}{" "}
                    {presetBasis === "sales"
                      ? <UnitBox post="%"><input type="number" min={0} max={100} step={1} inputMode="numeric" value={presetValue} onChange={(e) => setPresetValue(Number(e.target.value))} style={{ ...t.input, width: 70 }} aria-label="売上の割合" /></UnitBox>
                      : <MoneyInput value={presetValue} onChange={(v) => setPresetValue(Number(v || 0))} style={t.input} width={120} ariaLabel={presetFieldLabelOf(presetBasis)} />}
                  </label>
                  <button type="button" style={{ ...t.btnGold, ...t.btnSm }} onClick={() => void savePreset()}>プリセットを保存</button>
                </>
              )}
              {secErr["各種バック"] && <span style={{ fontSize: 14, color: "var(--bad)" }}>{secErr["各種バック"]}</span>}
            </div>
          )}
          <AtMark id="custom-backs" />
          {on.backTab && <BackTab backs={backs} isManagerUp={isManagerUp} storeId={storeId} setMsg={setMsg} reload={reload} />}{/* ★裁定269-4: compBackTab */}{/* ★下書き 12/8（食い違い 68）: isOwner→isManagerUp＝店長も足し・直せる（関数 set_custom_back_def と字「マネージャー以上」に合わせる） */}
          {/* ★下書き 12/8（食い違い 266）: 歩合の段の表を「スライド・ポイント」の節から「歩合・バック」の節へ（スライドを使わない店では節ごと出なかった・タブの出し分けの判定は触らない・先例＝時間帯の時給の 11/25 便 G1） */}
          {/* ★0202f（ホストの骨格 B・枝 night1122-host-core・旗の後ろ）: 歩合の段の表＝owner だけ・保存済みプラン（売上の全額 × 届いた段の率・既定の売上歩合を使わない） */}
          {mig0202fOn() && draft.id && isOwner && (() => {
            const pl = plans.find((x) => x.id === draft.id) as { commission_tiers?: CommissionTier[] | null } | undefined;
            return <CommissionTiersEditor planId={draft.id} tiers={pl?.commission_tiers} onErr={(m) => setSecErr((e) => ({ ...e, "各種バック": m }))} onSaved={async (m) => { setSecErr((e) => ({ ...e, "各種バック": "" })); setMsg(m); await reload(); }} />;
          })()}
        </div>
        {/* ★見やすさ 2 の M（相談役 12/18 13:32）: 節の［各種バックを保存］は外し、下に固定の帯［このプランを保存］へ（同じ savePlan を 1 回） */}
      </section>)}

      {/* ── ④ スライド・ポイント ── */}
      {on.slides && (<section id="slides" className="nox-cardtop" style={{ ...secCard, display: vis.slides ? undefined : "none" }}>{/* ★裁定269-4: planEditorSlides */}
        <SecHead title="スライド・ポイント" keys={["salesSlide", "pointSlide", "slidePeriod", "slideApply", "slideBasis", "slideRankIds"] /* ★268（12/8 の下書き）: 判定基準・対象ランクも */} section="スライド" desc="売上・ポイント実績に応じた時給スライドを設定します。" />
        {draft.id === null && createSection === "スライド" && (/* ★起票65（段ア）: 「基本・保証」の節が描かれない店＝この節でプラン名を入れて作る */
          <div style={{ marginBottom: 10 }} data-plan-create-name="スライド"><label style={lbl}>プラン名
            <input placeholder="プラン名" value={draft.name} onChange={(e) => d({ name: e.target.value })} style={{ ...t.input, width: 240, maxWidth: "100%" }} disabled={!isOwner} /></label></div>
        )}
        {createSection === "スライド" && mig0198On() && <div style={{ marginBottom: 10 }} data-advance-loan-in="スライド">{advLoanEl}</div>}{/* ★139: 「基本・保証」の節が描かれない店＝この節に同意の印 */}
        {/* ★裁定338＋追補1（0168・便 P168）: 判定期間＝3 択（月次（既定）／半月／日次）・owner・保存は set_comp_plan 23 引数。青ピルと説明文は期間で切替（翌日反映の語は使わない）。判定基準・対象（C5）は準備中のまま */}
        <div style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span>判定期間:</span>
          <SegSelect value={draft.slidePeriod} disabled={!isOwner} ariaLabel="スライドの判定期間" onChange={(v) => d({ slidePeriod: v as SlidePeriod })} options={[["monthly", "月次（既定）"], ["half", "半月"], ["daily", "日次"]] as const} />{/* ★M-82 */}
          <span className="nox-stpill" data-slide-period-pill="1" style={{ whiteSpace: "normal", maxWidth: "100%", lineHeight: 1.45 }} /* ★夜便 2 2026-11-20（相談役 §8-12）: 375 でカードの右にはみ出す＝札だけ折り返す（nox-stpill の nowrap を上書き） */>{slidePillOf(draft.slidePeriod, effApply === "next")}</span>
          <span>対象: <b style={{ color: "var(--v2-text)" }}>時給</b>（固定）</span>
        </div>{/* ★束 H（#418・相談役 11/29 21:55 の 5）: <p> の中に <SegSelect>（div）＝サーバの HTML とブラウザの最初の描画が合わない（React 418）＝<div> に替えた・style は同じ */}
        {rules0175On() && draft.id && (/* ★便 P175-prep P-3（裁定412 追補・0175 v2 ★12 comp_plan_ext_set）: 報酬の軸はプラン単位（null＝店の軸を引き継ぐ）。保存済みプランだけ。フラグ false＝DOM 差分 0 */
          /* ★2026-11-16 夜（相談役・Agoora 18:10「報酬スライドがなくなっている」）: 便 M5 M-36（11/02 ca58b45d）で外したラジオを元の形（P175-prep 6426fd10）に戻す。
             スライドの方式は 3 つ（売上・ポイント・報酬＝報酬率）＋店の軸に従う。保存＝comp_plan_ext_set（owner・reward_axis）。式・RPC は不変。 */
          <p data-plan-reward-axis={planRewardAxisOf(plans.find((x) => x.id === draft.id) as { reward_axis?: string | null } | undefined, settings)} style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span>報酬の軸（スライドの方式）:</span>
            {(() => { const cur = (plans.find((x) => x.id === draft.id) as { reward_axis?: string | null } | undefined)?.reward_axis ?? null; const curKey: PlanRewardAxis | "store" = cur === null ? "store" : cur === "pt" ? "pts" : (cur as PlanRewardAxis);
              const shown = axisDraft ?? curKey; const storeAxis = rewardAxisOf(settings ?? {});
              const effOf = (k: PlanRewardAxis | "store"): PlanRewardAxis => (k === "store" ? storeAxis : k);
              const dirtyAxis = axisDraft !== null && axisDraft !== curKey;
              const saveAxis = async () => {
                if (!dirtyAxis || !draft.id) return;
                if (planAxisNeedsConfirmOf(effOf(curKey), effOf(axisDraft!)) && !window.confirm(PLAN_AXIS_CONFIRM_TEXT)) return;   // 報酬率に入る・出るときだけ（売上⇔ポイントでは今の計算は変わらない）
                setAxisBusy(true);
                const { error } = await supabase.rpc("comp_plan_ext_set", { p_plan_id: draft.id, p_patch: planRewardAxisPatchOf(axisDraft === "store" ? null : axisDraft) });
                setAxisBusy(false);
                if (error) { setSecErr((e) => ({ ...e, スライド: compErrJa(error.message) })); return; }
                const label = axisDraft === "store" ? "店の軸に従う" : PLAN_REWARD_AXIS_LABEL[axisDraft!];
                setMsg(`報酬の軸を「${label}」にしました`); setAxisDraft(null); await reload();
              };
              return (<>
              {([["store", "店の軸に従う"], ["sales", PLAN_REWARD_AXIS_LABEL.sales], ["pts", PLAN_REWARD_AXIS_LABEL.pts], ["pay_rate", PLAN_REWARD_AXIS_LABEL.pay_rate]] as const).map(([v, label]) => (
                <label key={v} style={{ display: "inline-flex", gap: 4, alignItems: "center" }} data-plan-reward-axis-option={v}>
                  <input type="radio" name="plan-reward-axis" checked={shown === v} disabled={!isOwner || axisBusy} aria-label={`報酬の軸 ${label}`}
                    onChange={() => setAxisDraft(v === curKey ? null : v)} />{label}
                  {v === "store" && <span data-plan-store-axis={storeAxis} style={{ color: "var(--sub)" }}>（今は{STORE_AXIS_SHORT[storeAxis]}）</span>}
                </label>
              ))}
              {isOwner && dirtyAxis && (
                <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                  <span data-plan-axis-unsaved="1" style={{ color: "var(--warn, var(--bad))", fontWeight: 700 }}>まだ保存していません</span>
                  <button type="button" data-plan-axis-save="1" style={{ ...t.btnGold, ...t.btnSm }} disabled={axisBusy} onClick={() => void saveAxis()}>{axisBusy ? "保存中…" : "保存"}</button>
                  <button type="button" data-plan-axis-cancel="1" style={{ ...t.btnGhost, ...t.btnSm }} disabled={axisBusy} onClick={() => setAxisDraft(null)}>やめる</button>
                </span>
              )}
              </>); })()}
          </p>
        )}
        {mig0279On() && draft.id && (() => { /* ★束 E-3（U12・裁定568）: 延長 1 回ごとの延長本指名・延長場内指名のバック額（空＝指名バックと同額・0＝付けない）。延長指名の新しい版の伝票（ext_rule_ver=2）だけに効く。保存＝comp_plan_ext_set */
          const cur = plans.find((x) => x.id === draft.id) as { hon_ext_back?: number | null; jonai_ext_back?: number | null } | undefined;
          const shown = extBack ?? { hon: cur?.hon_ext_back == null ? "" : String(cur.hon_ext_back), jonai: cur?.jonai_ext_back == null ? "" : String(cur.jonai_ext_back) };
          const save = async () => {
            if (!draft.id || !extBack) return;
            setExtBackBusy(true);
            const { error } = await supabase.rpc("comp_plan_ext_set", { p_plan_id: draft.id, p_patch: { hon_ext_back: extBack.hon === "" ? null : Number(extBack.hon), jonai_ext_back: extBack.jonai === "" ? null : Number(extBack.jonai) } });
            setExtBackBusy(false);
            if (error) { setSecErr((e) => ({ ...e, 延長のバック: compErrJa(error.message) })); return; }
            setMsg("延長時のバック額を保存しました"); setExtBack(null); await reload();
          };
          return (
            <div data-plan-ext-back="1" style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <span>延長 1 回ごとのバック（空＝指名バックと同額・0＝付けない）:</span>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>本指名 <MoneyInput value={shown.hon} onChange={(v) => setExtBack({ ...shown, hon: v })} disabled={!isOwner || extBackBusy} width={110} ariaLabel="延長本指名のバック" /></label>
              <label style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>場内指名 <MoneyInput value={shown.jonai} onChange={(v) => setExtBack({ ...shown, jonai: v })} disabled={!isOwner || extBackBusy} width={110} ariaLabel="延長場内指名のバック" /></label>
              {isOwner && extBack && <button type="button" data-plan-ext-back-save="1" style={{ ...t.btnGold, ...t.btnSm }} disabled={extBackBusy} onClick={() => void save()}>{extBackBusy ? "保存中…" : "保存"}</button>}
              {isOwner && extBack && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={extBackBusy} onClick={() => setExtBack(null)}>やめる</button>}
              <span data-ext-nom-note="plan" style={{ flexBasis: "100%", fontSize: 14 }}>{EXT_NOM_EFFECT_NOTE}</span>{/* ★EXT2 版 2（V2・7 節の推奨イ・案） */}
            </div>
          );
        })()}
        {/* ★2026-11-17 夜（相談役 Y3b）: 報酬率の段＝owner だけ・保存済みプランで報酬の軸が報酬率のときだけ（最大 10 段・RPC と同じ検査・保存は comp_plan_ext_set）。式は不変 */}
        {rules0175On() && draft.id && isOwner && planRewardAxisOf(plans.find((x) => x.id === draft.id) as { reward_axis?: string | null } | undefined, settings) === "pay_rate" && (() => {
          const pl = plans.find((x) => x.id === draft.id) as { pay_rate_tiers?: PayRateTier[] | null; slide_streak_n?: number | null } | undefined;
          return <PayRateTiersEditor planId={draft.id} tiers={pl?.pay_rate_tiers} streak={pl?.slide_streak_n} onErr={(m) => setSecErr((e) => ({ ...e, スライド: m }))} onSaved={async (m) => { setSecErr((e) => ({ ...e, スライド: "" })); setMsg(m); await reload(); }} />;
        })()}
        {/* ★便 P174 T-4（裁定395・395 追補2）: 判定のタイミング＝詳細設定の奥（主表示は上の判定期間）。null＝店設定に従う・前期の実績（既定）・当期の累計（稀） */}
        <details data-slide-apply="1" style={{ margin: "0 0 8px", fontSize: 14, color: "var(--sub)" }}>
          <summary style={{ cursor: "pointer" }}>詳細設定（判定のタイミング: {SLIDE_APPLY_LABEL[effApply]}）</summary>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 6 }}>
            {([["next", SLIDE_APPLY_LABEL.next], ["current", SLIDE_APPLY_LABEL.current]] as const).map(([v, label]) => (
              <label key={String(v)} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                <input type="radio" name="slide-apply" checked={effApply === v} disabled={!isOwner} onChange={() => d({ slideApply: v })} aria-label={`判定のタイミング ${label}`} />{label}
              </label>
            ))}
          </div>
        </details>
        {/* ★裁定343（0170・便 W5-2b）: 判定基準（売上／本指名の件数／同伴の件数）と対象ランク（空＝全員）＝プランの属性（set_comp_plan 25 引数）。338 の判定期間とは直交。対象外のキャストは基本率のまま */}
        <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 8px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          {/* ★2026-11-16 夜（Agoora 承認「外して良い」）: 売上スライドは売上だけ＝判定基準（本指名の件数／同伴の件数）の選択を外した。件数で評価したい店はポイント（本指名・同伴に pt）で。
              すでに件数で決めているプラン（デモの NOIR 3 プラン）は保存しても今の決め方のまま（勝手に変えない）＝下の 1 行と「売上で決める形にする」で本人が切り替える。式・RPC・DB は不変 */}
          {draft.slideBasis !== "sales" && (
            <span data-slide-basis-legacy={draft.slideBasis} style={{ flexBasis: "100%", color: "var(--warn, var(--bad))" }}>
              このプランは「{SLIDE_BASIS_LABEL[draft.slideBasis]}」で段を決めています（件数で決める形は新しく選べません・保存しても今のまま）。{" "}
              {isOwner && <button type="button" className="nox-link" style={{ background: "none", border: 0, padding: 0, color: "var(--gold)", fontWeight: 700, cursor: "pointer" }} onClick={() => d({ slideBasis: "sales" })}>売上で決める形にする</button>}
            </span>
          )}{/* ★M-82 */}
          <span>対象ランク:</span>
          {ranks.length === 0 ? <span style={{ color: "var(--sub)" }}>ランク未登録＝全員</span> : ranks.map((r) => (
            <label key={r.id} style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
              <input type="checkbox" checked={draft.slideRankIds.includes(r.id)} disabled={!isOwner} aria-label={`対象ランク ${r.name}`}
                onChange={(e) => d({ slideRankIds: e.target.checked ? [...draft.slideRankIds, r.id] : draft.slideRankIds.filter((x) => x !== r.id) })} />{r.name}
            </label>
          ))}
          <span className="nox-stpill">{slideBasisPillOf(draft.slideBasis, draft.slideRankIds, ranks.filter((r) => draft.slideRankIds.includes(r.id)).map((r) => r.name)) || "スライドの判定基準: 売上・対象: 全員"}</span>
        </p>
        {/* ★N2→★X-13-19: 段は 1 段 1 行（[判定] 円 以上 → 時給 [時給] 円・通貨は接尾のみ）＝SlideInput の basis で切替 */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
          {(() => {
            // ★夜便 2026-11-20 N2: 軸に合う種類の段の欄を主に（先に）出す・軸と違う種類は行が残っているときだけ注記つき（計算は売上の段と pt の段の高いほう＝pay.ts は不変）。
            //   報酬の軸を出さない形（旗 OFF・未保存のプラン）は今のまま両方（slideFieldsOf の pay_rate の枝＝注記なし）
            const axisOn = rules0175On() && !!draft.id;
            const saved = planRewardAxisOf(plans.find((x) => x.id === draft.id) as { reward_axis?: string | null } | undefined, settings ?? {});
            const shownAxis: PlanRewardAxis = !axisOn ? "pay_rate" : axisDraft === null ? saved : axisDraft === "store" ? rewardAxisOf(settings ?? {}) : axisDraft;
            const fields = slideFieldsOf({ axis: shownAxis, salesOn: salesSlideOn(settings), pointOn: pointSlideOn(settings), sales: draft.salesSlide, points: draft.pointSlide });
            return fields.map((f) => (
              <div key={f.kind} data-slide-field={f.kind}>
                {f.note && <div data-slide-also-used={f.kind} style={{ fontSize: 14, color: "var(--warn, var(--bad))", margin: "0 0 4px" }}>{f.note}</div>}
                {f.kind === "sales" ? (/* ★便 GV-C C-5（GV-43）: 売上スライドの節＝sys_sales_slide 単独 */
                <SlideInput label={draft.slideBasis === "sales" ? "売上スライド" : `${SLIDE_BASIS_LABEL[draft.slideBasis]}スライド` /* ★便 P174 T-1（裁定390）: 段数は可変＝見出しから「3段」を外す */}
                  desc={draft.slideBasis === "sales" ? slideDescOf(draft.slidePeriod, "yen", effApply === "next") : slideDescOf(draft.slidePeriod, "count", effApply === "next", SLIDE_BASIS_LABEL[draft.slideBasis])}
                  basis={draft.slideBasis === "sales" ? "yen" : "count"} period={draft.slidePeriod} base={draft.base} /* ★267 */ slide={draft.salesSlide} setSlide={(s) => d({ salesSlide: s })} readOnly={!isOwner} />
                ) : (/* ★便 GV-C C-5（GV-43）: pt スライドの節＝sys_point_slide かつ sys_points */
                <SlideInput label="ポイントスライド" desc={slideDescOf(draft.slidePeriod, "pt", effApply === "next")} basis="pt" period={draft.slidePeriod} base={draft.base} /* ★267 */ slide={draft.pointSlide} setSlide={(s) => d({ pointSlide: s })} readOnly={!isOwner} />
                )}
              </div>
            ));
          })()}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>

        </div>
        {/* ★見やすさ 2 の M（相談役 12/18 13:32）: 節の［スライドを保存］は外し、下に固定の帯［このプランを保存］へ（同じ savePlan を 1 回） */}
      </section>)}

      {/* ── ⑤ 達成ボーナス ── */}
      {on.achieve && (<section id="achieve" className="nox-cardtop" style={{ ...secCard, display: vis.achieve ? undefined : "none" }}>{/* ★裁定269-4: planEditorAchieve */}
        <div style={{ marginBottom: 12 }}>
          <h2 style={{ ...secTitle, margin: 0, fontSize: 16 }}>
            達成ボーナス<span style={{ fontSize: 14, fontWeight: 700, color: "var(--sub)" }}> — {pname}</span>
          </h2>
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "4px 0 0" }} data-l-info="bonus">{/* ★10:41 の L */}<HelpQ word="説明">目標＝売上ノルマ（キャスト別の売上目標・無ければプランの既定。0／未設定は不適用）。段は 1〜{BONUS_TIER_MAX} 段・届いた段のうち一番上の段の加算額を支給します。保存は行単位。</HelpQ></p>
          {secErr["達成ボーナス"] && <p style={{ fontSize: 14, color: "var(--bad)", margin: "4px 0 0" }}>{secErr["達成ボーナス"]}</p>}
        </div>
        <BonusRows comps={comps} isOwner={isOwner} salesAxisOn={normAxesOf(settings).sales} onSave={saveBonus} onErr={(m) => setSecErr((e) => ({ ...e, 達成ボーナス: m }))} />
        {/* ★便 N1013b B-9: 達成ボーナスの準備中チップは撤去済み。★便 P173 T-2: 多段（起票110）は実装・他軸（起票111）は第 2 期のまま */}
      </section>)}

      {/* ── ⑥ ノルマ（プラン既定の目標）── ★裁定347（0171・便 P171）: 4 軸の既定目標（空＝継承なし）。キャスト別（キャスト詳細「今月のノルマ」／キャスト別ノルマ目標）が上書き。採用 OFF の軸（店設定 norm_axes）は入力口を出さない */}
      {isSystemOn(settings, "sys_norms") && (<section id="norm-defaults" /* ★便 GV-C C-5（R-5 の漏れ 5）: ノルマの既定目標は sys_norms だけで判定（planTabQuota の OR をやめる） */ className="nox-cardtop" style={secCard} data-section="norm-defaults">
        {/* ★67（12/8 の下書き）: 見出しを SecHead に＝ノルマの 4 つを直すと「未保存」の札が付く（旧＝札なし・鍵に無く気づかずに別の節の保存で一緒に保存された）。保存は今も set_comp_plan 1 本で全部の欄＝字をその動きに合わせた */}
        <SecHead title="ノルマ（プラン既定の目標）" keys={NORM_KEYS} section="ノルマ" desc="このプランのキャストに継承される月の目標。空＝既定なし。キャスト個別の目標（設定 › ノルマ設定の「キャスト別の目標」）があればそちらが優先されます。保存は、どの節の保存ボタンでも、このプランの全部の欄が一緒に保存されます。" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
          {NORM_AXES.filter((k) => normAxesOf(settings)[k]).map((k) => {
            const field = ({ days: "normDays", dohan: "normDohan", sales: "normSales", shimei: "normShimei" } as const)[k];
            return (
              <label key={k} style={{ display: "block", minWidth: 0 }}>
                <span style={{ fontSize: 14, color: "var(--sub)", display: "block", marginBottom: 3 }}>{NORM_AXIS_LABEL[k]}（{NORM_AXIS_UNIT[k]}）</span>
                <GroupedNumberInput value={draft[field]} disabled={!isOwner} placeholder="既定なし" ariaLabel={`プラン既定の目標 ${NORM_AXIS_LABEL[k]}`}
                  onChange={(v) => d({ [field]: v } as Partial<Draft>)} style={{ width: "100%", padding: "8px 10px", fontSize: 14 }} />
              </label>
            );
          })}
        </div>
        {NORM_AXES.filter((k) => !normAxesOf(settings)[k]).length > 0 && (
          <p style={{ fontSize: 14, color: "var(--sub)", margin: "6px 0 0" }}>採用していない軸（{NORM_AXES.filter((k) => !normAxesOf(settings)[k]).map((k) => NORM_AXIS_LABEL[k]).join("・")}）は「ノルマ設定（店）」で ON にすると入力できます。</p>
        )}
        {/* ★見やすさ 2 の M（相談役 12/18 13:32）: 節の［ノルマを保存］は外し、下に固定の帯［このプランを保存］へ（同じ savePlan を 1 回） */}{/* ★67: この節にも保存（旧＝ボタンなし・「基本」の節が描かれない店では「基本」の保存の口が無かった） */}
      </section>)}
      {dockOn && (<>
        <div className="nox-plandock-sp" aria-hidden="true" />
        <div className="nox-plandock" data-plan-dock={dockDirty.length}>
          <div className="msg">{draft.id === null ? "新しいプラン（まだ保存していません）" : `未保存 ${dockDirty.length} 節（${dockDirty.map((x) => x.sec).join("・")}）`}{dockErr && <Message kind="error" className="err" style={{ marginTop: 4 }}>{dockErr}</Message>}{/* ★裁定281: 赤い字は共通の Message（f0 1 周目の messages の赤の直し） */}</div>
          <button type="button" style={{ ...t.btnGold }} data-plan-dock-save="1" onClick={() => void savePlan(dockSec!)}>このプランを保存</button>
        </div>
      </>)}
    </div>
  );
}
