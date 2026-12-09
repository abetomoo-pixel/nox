"use client";

import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50: 単位は入力欄の右の箱
import { useMemo, useState } from "react";
import SegSelect from "@/components/ui/seg-select";
import type { BackMode, CompPlan, PlanOverride, TaxMode } from "@/lib/nox/pay";
import { PRODUCT_BACK_OPTIONS, type ProductBackMode } from "@/lib/nox/comp-methods";
import type { StoreMasters } from "@/lib/nox/payroll/assemble";
import { simulate, type SimInput } from "@/lib/nox/payroll/sim";
import * as t from "@/lib/nox/ui/theme";
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import { bonusOf, bonusTiersLabel, bonusTiersOf } from "@/lib/nox/bonus-tiers";
import { mig0279On } from "@/lib/nox/rules-0175/flag"; // ★束 E-3 版 2（U8）: 延長指名の欄は 0279 の後だけ
import { isSystemOn, pointSlideOn, salesSlideOn } from "@/lib/nox/store-systems"; // ★便 GV-C C-5（R-5） // ★便 P173 T-2（起票110）: 達成ボーナスの多段（payOf と同じ純関数）

// F2f 報酬シミュレーター（cast/店 1画面・役割分岐）。
//   cast モード＝自分のプラン/店マスタ固定・open 残（前借り/送り）を反映・売掛は確定明細参照の注記誘導。
//   店モード＝プラン選択＋base/バック編集で任意プラン試算・天引きなし。
//   計算は確定と同じ payOf を共有（lib/nox/payroll/sim.simulate＝純関数）＝表示と確定でズレない。
// 使い捨て（保存なし・mig ゼロ）。実データは props（server 側で RLS 読取）で受け取る。
// D-4（2026-07-17）: light variant を廃止。使用箇所は master/page.tsx と mine/page.tsx の 2 つだけで、
//   どちらも .nox-dark 配下かつ variant="dark" 明示＝light 側は一度も描画されない死にコードだった。
//   合わせて variant prop も削除（"dark" 固定＝分岐が無いなら受け取る意味がない）。見た目は dark 側のまま不変。
export default function SimulatorPanel({
  mode,
  plans,
  masters,
  slideApply: slideApplyProp = "current",
  slideApplyByPlanName,
  openAdv,
  openOkuri,
  defaultTaxMode,
  override,
  compact = false,
  targets,
  systems = null,
}: {
  mode: "cast" | "store";
  plans: CompPlan[];
  masters: StoreMasters;
  /** ★N3b（裁定288-7）: 店の slide_apply。'next' なら段の判定入力を「前月の売上合計・ポイント合計」に切り替える */
  slideApply?: "next" | "current";
  /** ★便 X13-G→X13-H H-8: プランごとの判定タイミング（プラン名→値）。あれば選択中のプランの値を使う（無ければ slideApply） */
  slideApplyByPlanName?: Record<string, "next" | "current">;
  openAdv: number; // cast の open 前借り残（店=0）
  openOkuri: number; // cast の open 送り実費残（店=0）
  defaultTaxMode: TaxMode;
  override?: PlanOverride; // cast の cast_plan.overrides_json（店モードは未使用）
  /** ★裁定106 B2: 主入力（税区分・期間日数・出勤・時間・総売上・指名3・ドリンク）以外を「詳細」で畳む（既定 false＝従来） */
  compact?: boolean;
  /** ★便 P173 T-2（起票110）: プラン id→プラン既定の売上目標（達成ボーナスの目標の初期値・sim-data の targets） */
  targets?: Record<string, number>;
  /** ★便 GV-C C-5（R-5 の漏れ 7）: 店の sys_*＝OFF の制度の入力（売上スライド／pt スライド／ポイント制）を出さない。未指定＝全部出す（従来） */
  systems?: Record<string, unknown> | null;
}) {
  const simSalesSlide = salesSlideOn(systems), simPointSlide = pointSlideOn(systems), simPoints = isSystemOn(systems, "sys_points");
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const [taxMode, setTaxMode] = useState<TaxMode>(defaultTaxMode);
  // 店モードのみ base/バック編集（任意プラン試算）。cast は選択プランを固定。
  // D3: hon/jonai は方式（円/本｜率）も編集対象。率の値は mode='rate' のときだけ effPlan に載せる（排他 CHECK と同輪郭）。
  const [edit, setEdit] = useState<{
    base: string; honBack: string; jonaiBack: string; dohanBack: string;
    honBackMode: BackMode; honBackRate: string; jonaiBackMode: BackMode; jonaiBackRate: string;
    // ★裁定113/123: 商品販売バック3方式（店モードの任意プラン試算でも切替可）
    productBackMode: ProductBackMode; productBackRate: string; productBackFixed: string;
  } | null>(null);
  const [f, setF] = useState({
    // ★periodDays は既定値を置かない（裁定23＝源泉の 5,000円×日数 は計算期間の暦日数で、
    //   店・期間ごとに異なる。既定値を置くと誤った日数のまま試算されるため未入力はエラーにする）。
    periodDays: "",
    days: "20", hoursPerDay: "6", sales: "600000",
    prevSales: "0", prevPts: "0", // ★N3b: 翌月反映の店の入力（前月合計）
    hon: "10", jonai: "5", dohan: "3",
    honShimeiAmt: "0", jonaiShimeiAmt: "0", // D3: rate 方式の母数（期間の指名料額・円）
    extHon: "0", extJonai: "0", extHonAmt: "0", extJonaiAmt: "0", // ★束 E-3 版 2（U8）: 延長指名の回数（定額）・延長指名料の額（割合）

    drink: "0", champ: "0", bottle: "0",
    // ★裁定113/123: plan_rate の母数＝商品売上（按分後・円）／plan_fixed の母数＝販売数（按分後・点）。
    //   product_rule では読まれない（上の drink/champ/bottle＝商品ごとのバック額が従来どおり効く）。
    pbSalesDrink: "0", pbSalesChamp: "0", pbSalesBottle: "0",
    pbQtyDrink: "0", pbQtyChamp: "0", pbQtyBottle: "0",
    pointProducts: "0", champCnt: "0", bottleCnt: "0",
    lateN: "0", absentN: "0",
    normDays: "0", normDohan: "0",
    salesTarget: "", // ★便 P173 T-2: 達成ボーナスの目標（空＝プランの既定）
  });
  // cast は自分の open 残を反映（トグルで外して gross 感を見ることも可）。店は常に天引きなし。
  const [applyDeducts, setApplyDeducts] = useState(mode === "cast");

  const selectedPlan = plans.find((p) => p.id === planId) ?? plans[0];
  const num = (s: string) => {
    const n = Number(s);
    return Number.isFinite(n) ? n : 0;
  };

  const slideApply: "next" | "current" = (selectedPlan ? slideApplyByPlanName?.[selectedPlan.name] : undefined) ?? slideApplyProp; // ★便 X13-H H-8
  // 実効プラン: 店モードで編集中なら base/バックを上書き（slide は元プランのまま）。
  const effPlan: CompPlan | undefined = useMemo(() => {
    if (!selectedPlan) return undefined;
    if (mode !== "store" || !edit) return selectedPlan;
    return {
      ...selectedPlan,
      base: num(edit.base), honBack: num(edit.honBack), jonaiBack: num(edit.jonaiBack), dohanBack: num(edit.dohanBack),
      honBackMode: edit.honBackMode,
      honBackRate: edit.honBackMode === "rate" ? num(edit.honBackRate) : null,
      jonaiBackMode: edit.jonaiBackMode,
      jonaiBackRate: edit.jonaiBackMode === "rate" ? num(edit.jonaiBackRate) : null,
      // ★裁定113/123: pair は RPC/CHECK と同輪郭（当該 mode のときだけ値・他は null）
      productBackMode: edit.productBackMode,
      productBackRate: edit.productBackMode === "plan_rate" ? num(edit.productBackRate) : null,
      productBackFixed: edit.productBackMode === "plan_fixed" ? num(edit.productBackFixed) : null,
    };
  }, [selectedPlan, mode, edit]);
  // ★裁定113/123: 入力出し分け用の実効方式（override は product_back を持たない＝plan の値がそのまま実効）
  const effPbMode: ProductBackMode = effPlan?.productBackMode ?? "product_rule";

  // D3: 入力出し分け用の実効方式（per_count=本数入力・rate=期間の指名料額入力）。
  //   cast モードは override が方式を差し替え得るため、pay.ts applyOverride と同じ
  //   ペア原子判定（mode＋対の値が揃うときのみ採用）をここでも適用して表示とお金の計算を一致させる。
  const ov = mode === "cast" ? override : undefined;
  const effHonMode: BackMode =
    ov?.honBackMode === "rate" && typeof ov.honBackRate === "number" ? "rate"
    : ov?.honBackMode === "per_count" && typeof ov.honBack === "number" ? "per_count"
    : (effPlan?.honBackMode ?? "per_count");
  const effJonaiMode: BackMode =
    ov?.jonaiBackMode === "rate" && typeof ov.jonaiBackRate === "number" ? "rate"
    : ov?.jonaiBackMode === "per_count" && typeof ov.jonaiBack === "number" ? "per_count"
    : (effPlan?.jonaiBackMode ?? "per_count");

  // ★計算期間の日数は必須入力（未入力・0以下は試算しない＝源泉が過大になる誤表示を作らない）。
  const periodDaysNum = Number(f.periodDays);
  const periodDaysOk = f.periodDays.trim() !== "" && Number.isFinite(periodDaysNum) && periodDaysNum > 0;

  // ★便 P173 T-2（起票110）: 達成ボーナス（有効な achievement_bonus 行）があるプランだけ「売上目標」を出す。段は lib/nox/bonus-tiers（payOf と同じ）
  const bonusComps = (effPlan?.components ?? []).filter((c) => c.kind === "achievement_bonus" && c.mode === "amount" && c.amount !== null);
  const bonusTiers = bonusComps.flatMap((c) => bonusTiersOf(c.params, c.amount));
  const salesTargetNum = f.salesTarget.trim() !== "" ? num(f.salesTarget) : (targets?.[effPlan?.id ?? ""] ?? 0);

  const result = useMemo(() => {
    if (!effPlan) return null;
    if (!periodDaysOk) return null;
    const input: SimInput = {
      periodDays: periodDaysNum,
      days: num(f.days), hoursPerDay: num(f.hoursPerDay), sales: num(f.sales),
      ...(slideApply === "next" ? { slideApply: "next" as const, prevSales: num(f.prevSales), prevPts: num(f.prevPts) } : {}), // ★N3b
      hon: num(f.hon), jonai: num(f.jonai), dohan: num(f.dohan),
      honShimeiAmt: num(f.honShimeiAmt), jonaiShimeiAmt: num(f.jonaiShimeiAmt),
      productBack: { drink: num(f.drink), champ: num(f.champ), bottle: num(f.bottle) },
      productSales: { drink: num(f.pbSalesDrink), champ: num(f.pbSalesChamp), bottle: num(f.pbSalesBottle) },
      productQty: { drink: num(f.pbQtyDrink), champ: num(f.pbQtyChamp), bottle: num(f.pbQtyBottle) },
      pointProducts: num(f.pointProducts), champCnt: num(f.champCnt), bottleCnt: num(f.bottleCnt),
      lateN: num(f.lateN), absentN: num(f.absentN),
      norm: { days: num(f.normDays), dohan: num(f.normDohan) },
      salesTarget: salesTargetNum, // ★便 P173 T-2
      plan: effPlan, override: mode === "cast" ? override : undefined, masters, taxMode,
      advanceDeduct: applyDeducts ? openAdv : 0,
      okuriDeduct: applyDeducts ? openOkuri : 0,
      // 売掛(ar)は反映しない（(a) 裁定＝receivables はパターン2 で cast 読取不可・確定明細参照へ誘導）。
      arDeduct: 0,
      // ★束 E-3 版 2（U8）: 延長指名（回はどれも割合 100 の回として数える）。全部 0 ならキーを持たない＝今と同じ
      ...(mig0279On() && (num(f.extHon) + num(f.extJonai) + num(f.extHonAmt) + num(f.extJonaiAmt)) > 0
        ? { ext: { hon100: num(f.extHon), hon50: 0, jonai100: num(f.extJonai), jonai50: 0, honAmt: num(f.extHonAmt), jonaiAmt: num(f.extJonaiAmt), honFree: 0, jonaiFree: 0 } } : {}),
    };
    return { pay: simulate(input) };
  }, [effPlan, f, mode, override, masters, taxMode, applyDeducts, openAdv, openOkuri, periodDaysOk, periodDaysNum, salesTargetNum, slideApply]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const setV = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v }); // ★便 X-12-1: MoneyInput（数字列）用
  const yen = (n: number) => "¥" + Math.round(n).toLocaleString();

  if (!selectedPlan) {
    return (
      <div style={{ ...s.card }}>
        <h2 style={{ fontSize: 16, marginTop: 0 }}>報酬シミュレーター</h2>
        <p style={{ fontSize: 13, color: s.sub }}>
          {mode === "cast" ? "報酬プランが未割当です。店にご確認ください。" : "報酬プランが未登録です。プラン管理から作成してください。"}
        </p>
      </div>
    );
  }

  return (
    <div className="nox-cardtop" style={{ ...s.card }}>
      <h2 style={{ fontSize: 16, marginTop: 0 }}>報酬シミュレーター（{mode === "cast" ? "自分の見込み" : "採用・プラン試算"}）</h2>
      <p style={{ fontSize: 12, color: s.sub, marginTop: 0 }}>
        {/* ★下書き 12/8（食い違い 264）: 「確定給与と同じ計算式」→「確定給与の計算の部品で目安」（試算は判定期間・歩合の段の表などを読まない＝同じ額とは限らない。読まない物の並べは確かめてから） */}
        ※確定給与の計算の部品で目安を出します（保存されません）。実績ではなく仮の数字を入れて手取りの目安を見るものです。
      </p>

      {/* プラン・税区分 */}
      <div style={s.row}>
        <label style={s.lbl}>報酬プラン<br />
          {mode === "store" ? (
            <select value={planId} onChange={(e) => { setPlanId(e.target.value); setEdit(null); }} style={s.inp}>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          ) : (
            <span style={{ ...s.inp, display: "inline-block", background: s.fixedBg }}>{selectedPlan.name}（固定）</span>
          )}
        </label>
        <label style={s.lbl}>税区分<br />
          <SegSelect value={taxMode} onChange={(v) => setTaxMode(v as TaxMode)}
            options={[["委託", "委託"], ["雇用", "雇用"]] as const} />
        </label>
      </div>

      {/* 店モードのみ: プランの base/バックを編集（任意プラン試算） */}
      {mode === "store" && (
        <div style={{ ...s.card, background: s.nestBg, marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: 13 }}>プラン値（編集して任意プランを試算）</strong>
            <button onClick={() => setEdit(edit ? null : {
              base: String(selectedPlan.base), honBack: String(selectedPlan.honBack), jonaiBack: String(selectedPlan.jonaiBack), dohanBack: String(selectedPlan.dohanBack),
              honBackMode: selectedPlan.honBackMode ?? "per_count",
              honBackRate: selectedPlan.honBackRate != null ? String(selectedPlan.honBackRate) : "",
              jonaiBackMode: selectedPlan.jonaiBackMode ?? "per_count",
              jonaiBackRate: selectedPlan.jonaiBackRate != null ? String(selectedPlan.jonaiBackRate) : "",
              productBackMode: selectedPlan.productBackMode ?? "product_rule",
              productBackRate: selectedPlan.productBackRate != null ? String(selectedPlan.productBackRate) : "",
              productBackFixed: selectedPlan.productBackFixed != null ? String(selectedPlan.productBackFixed) : "",
            })} style={s.btnSm}>
              {edit ? "元に戻す" : "編集する"}
            </button>
          </div>
          {edit && (
            <>
              <div style={{ ...s.row, marginTop: 8 }}>
                <label style={s.lbl}>基本時給<br /><MoneyInput value={edit.base} onChange={(v) => setEdit({ ...edit, base: v })} style={s.inpS} ariaLabel="基本時給" /></label>
                <label style={s.lbl}>同伴（1 本あたり）<br /><MoneyInput value={edit.dohanBack} onChange={(v) => setEdit({ ...edit, dohanBack: v })} style={s.inpS} ariaLabel="同伴バック" /></label>
              </div>
              <div style={s.row}>
                <label style={s.lbl}>本指名方式<br />
                  <SegSelect value={edit.honBackMode} onChange={(v) => setEdit({ ...edit, honBackMode: v as BackMode })}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} />
                </label>
                {edit.honBackMode === "rate" ? (
                  <label style={s.lbl}>本指名率<br /><UnitBox post="%"><input type="number" value={edit.honBackRate} onChange={(e) => setEdit({ ...edit, honBackRate: e.target.value })} style={s.inpS} /></UnitBox></label>
                ) : (
                  <label style={s.lbl}>本指名（1 本あたり）<br /><MoneyInput value={edit.honBack} onChange={(v) => setEdit({ ...edit, honBack: v })} style={s.inpS} ariaLabel="本指名バック" /></label>
                )}
                <label style={s.lbl}>場内方式<br />
                  <SegSelect value={edit.jonaiBackMode} onChange={(v) => setEdit({ ...edit, jonaiBackMode: v as BackMode })}
            options={[["per_count", "円/本"], ["rate", "率(%)"]] as const} />
                </label>
                {edit.jonaiBackMode === "rate" ? (
                  <label style={s.lbl}>場内率<br /><UnitBox post="%"><input type="number" value={edit.jonaiBackRate} onChange={(e) => setEdit({ ...edit, jonaiBackRate: e.target.value })} style={s.inpS} /></UnitBox></label>
                ) : (
                  <label style={s.lbl}>場内（1 本あたり）<br /><MoneyInput value={edit.jonaiBack} onChange={(v) => setEdit({ ...edit, jonaiBack: v })} style={s.inpS} ariaLabel="場内指名バック" /></label>
                )}
              </div>
              {/* ★裁定113/123: 商品販売バックの方式3択（単位 UI は方式に連動＝UI 共通規約 §4） */}
              <div style={s.row}>
                <label style={s.lbl}>商品販売バックの方式<br />
                  <SegSelect value={edit.productBackMode} onChange={(v) => setEdit({ ...edit, productBackMode: v as ProductBackMode })}
                    options={PRODUCT_BACK_OPTIONS} />
                </label>
                {edit.productBackMode === "plan_rate" && (
                  <label style={s.lbl}>売上の割合<br /><UnitBox post="%"><input type="number" min={0} max={100} value={edit.productBackRate} onChange={(e) => setEdit({ ...edit, productBackRate: e.target.value })} style={s.inpS} /></UnitBox></label>
                )}
                {edit.productBackMode === "plan_fixed" && (
                  <label style={s.lbl}>固定額（1 点あたり）<br /><MoneyInput value={edit.productBackFixed} onChange={(v) => setEdit({ ...edit, productBackFixed: v })} ariaLabel="商品バック固定額" style={s.inpS} /></label>
                )}
              </div>
            </>
          )}
          <p style={{ fontSize: 11, color: s.sub, margin: "6px 0 0" }}>※売上/pt スライドは選択プランの設定をそのまま使用します。</p>
        </div>
      )}

      {/* 勤務・売上 */}
      <fieldset style={s.fs}><legend style={s.lg}>勤務・売上</legend>
        <div style={s.row}>
          {/* ★源泉の 5,000円×日数 に使う「計算期間の日数」（暦日数・両端含む）。出勤日数とは別物。 */}
          <label style={s.lbl}>計算期間の日数<br />
            <input type="number" value={f.periodDays} onChange={set("periodDays")} placeholder="例 31" style={s.inpS} />
          </label>
          <label style={s.lbl}>出勤日数<br /><input type="number" value={f.days} onChange={set("days")} style={s.inpS} /></label>
          <label style={s.lbl}>1日の時間<br /><input type="number" value={f.hoursPerDay} onChange={set("hoursPerDay")} style={s.inpS} /></label>
          <label style={s.lbl}>総売上<br /><MoneyInput value={f.sales} onChange={setV("sales")} style={s.inp} ariaLabel="総売上" /></label>
          {slideApply === "next" && (<>{/* ★N3b（裁定288-7）: 翌月反映＝段は前月合計で決まる */}
            {simSalesSlide && <label style={s.lbl}>前月の売上合計<br /><MoneyInput value={f.prevSales} onChange={setV("prevSales")} style={s.inp} ariaLabel="前月の売上合計" /></label>}
            {simPointSlide && <label style={s.lbl}>前月のポイント合計<br /><input type="number" value={f.prevPts} onChange={set("prevPts")} style={s.inpS} /></label>}
          </>)}
        </div>
        {!periodDaysOk && (
          <p style={{ fontSize: 12, color: "var(--bad)", margin: "6px 0 0" }}>
            計算期間の日数を入力してください（源泉の 5,000円×日数 に使う暦日数・両端含む。例: 7月なら 31）。
          </p>
        )}
      </fieldset>

      {/* 指名・バック */}
      <fieldset style={s.fs}><legend style={s.lg}>指名・バック</legend>
        {/* D3: 方式に合わせて入力を出し分け（per_count=本数・rate=期間の指名料額）。
            rate の母数は「レジで本指名・場内指名にした時に伝票に入る指名料額」（裁定vi・★336 で字を合わせた）＝本数入力はバックに効かないため出さない。 */}
        <div style={s.row}>
          {effHonMode === "rate" ? (
            <label style={s.lbl}>本指名料額（期間）<br /><MoneyInput value={f.honShimeiAmt} onChange={setV("honShimeiAmt")} style={s.inp} ariaLabel="本指名料額" /></label>
          ) : (
            <label style={s.lbl}>本指名<br /><UnitBox post="本"><input type="number" value={f.hon} onChange={set("hon")} style={s.inpS} /></UnitBox></label>
          )}
          {effJonaiMode === "rate" ? (
            <label style={s.lbl}>場内指名料額（期間）<br /><MoneyInput value={f.jonaiShimeiAmt} onChange={setV("jonaiShimeiAmt")} style={s.inp} ariaLabel="場内指名料額" /></label>
          ) : (
            <label style={s.lbl}>場内<br /><UnitBox post="本"><input type="number" value={f.jonai} onChange={set("jonai")} style={s.inpS} /></UnitBox></label>
          )}
          <label style={s.lbl}>同伴<br /><UnitBox post="本"><input type="number" value={f.dohan} onChange={set("dohan")} style={s.inpS} /></UnitBox></label>
          {!compact && simPoints && (
            <label style={s.lbl}>本指名商品pt<br /><input type="number" value={f.pointProducts} onChange={set("pointProducts")} style={s.inpS} /></label>
          )}
        </div>
        {mig0279On() && (
          /* ★束 E-3 版 2（U8・PLAN_E3 の U8）: 延長指名（新しい版の伝票の延長 1 回ごとの指名）。定額のプランは回数・割合のプランは延長指名料の額（期間）。延長時のバック額はプランの値（空＝指名バックと同額） */
          <div style={s.row} data-sim-ext="1">
            {effHonMode === "rate" ? (
              <label style={s.lbl}>延長本指名料額（期間）<br /><MoneyInput value={f.extHonAmt} onChange={setV("extHonAmt")} style={s.inp} ariaLabel="延長本指名料額" /></label>
            ) : (
              <label style={s.lbl}>延長本指名<br /><UnitBox post="回"><input type="number" value={f.extHon} onChange={set("extHon")} style={s.inpS} aria-label="延長本指名の回数" /></UnitBox></label>
            )}
            {effJonaiMode === "rate" ? (
              <label style={s.lbl}>延長場内指名料額（期間）<br /><MoneyInput value={f.extJonaiAmt} onChange={setV("extJonaiAmt")} style={s.inp} ariaLabel="延長場内指名料額" /></label>
            ) : (
              <label style={s.lbl}>延長場内指名<br /><UnitBox post="回"><input type="number" value={f.extJonai} onChange={set("extJonai")} style={s.inpS} aria-label="延長場内指名の回数" /></UnitBox></label>
            )}
          </div>
        )}
        {(effHonMode === "rate" || effJonaiMode === "rate") && (
          <p style={{ fontSize: 11, color: s.sub, margin: "0 0 6px" }}>
            ※率方式は、レジの「この卓のキャスト」で本指名・場内指名にした時に伝票に入る指名料の額が対象です。期間中の指名料額の合計を入れてください。
          </p>
        )}
        {/* ★裁定113/123: 商品販売バックの入力軸は方式で出し分け（product_rule＝商品ごとのバック額／plan_rate＝商品売上／plan_fixed＝販売数）。
            plan_rate/plan_fixed では商品ごとのバック額は close で 0 凍結＝入力を出さない（sim.ts が同じ鏡像で 0 に落とす）。 */}
        {effPbMode === "product_rule" ? (
          <div style={s.row}>
            <label style={s.lbl}>ドリンクバック<br /><MoneyInput value={f.drink} onChange={setV("drink")} style={s.inpS} ariaLabel="ドリンクバック" /></label>
            {!compact && (
              <>
                <label style={s.lbl}>シャンパン<br /><MoneyInput value={f.champ} onChange={setV("champ")} style={s.inpS} ariaLabel="シャンパン" /></label>
                <label style={s.lbl}>ボトル<br /><MoneyInput value={f.bottle} onChange={setV("bottle")} style={s.inpS} ariaLabel="ボトル" /></label>
              </>
            )}
          </div>
        ) : effPbMode === "plan_rate" ? (
          <div style={s.row} data-testid="sim-pb-sales">
            <label style={s.lbl}>ドリンク売上<br /><MoneyInput value={f.pbSalesDrink} onChange={setV("pbSalesDrink")} style={s.inpS} ariaLabel="ドリンク売上" /></label>
            <label style={s.lbl}>シャンパン売上<br /><MoneyInput value={f.pbSalesChamp} onChange={setV("pbSalesChamp")} style={s.inpS} ariaLabel="シャンパン売上" /></label>
            <label style={s.lbl}>ボトル売上<br /><MoneyInput value={f.pbSalesBottle} onChange={setV("pbSalesBottle")} style={s.inpS} ariaLabel="ボトル売上" /></label>
            <span style={{ ...s.lbl, alignSelf: "flex-end" }}>× {effPlan?.productBackRate ?? 0}%</span>
          </div>
        ) : (
          <div style={s.row} data-testid="sim-pb-qty">
            <label style={s.lbl}>ドリンク販売数(点)<br /><input type="number" value={f.pbQtyDrink} onChange={set("pbQtyDrink")} style={s.inpS} /></label>
            <label style={s.lbl}>シャンパン販売数(点)<br /><input type="number" value={f.pbQtyChamp} onChange={set("pbQtyChamp")} style={s.inpS} /></label>
            <label style={s.lbl}>ボトル販売数(点)<br /><input type="number" value={f.pbQtyBottle} onChange={set("pbQtyBottle")} style={s.inpS} /></label>
            <span style={{ ...s.lbl, alignSelf: "flex-end" }}>× {yen(effPlan?.productBackFixed ?? 0)}/点</span>
          </div>
        )}
        {!compact && (
          <div style={s.row}>
            <label style={s.lbl}>シャンパン本数<br /><input type="number" value={f.champCnt} onChange={set("champCnt")} style={s.inpS} /></label>
            <label style={s.lbl}>ボトル本数<br /><input type="number" value={f.bottleCnt} onChange={set("bottleCnt")} style={s.inpS} /></label>
          </div>
        )}
      </fieldset>

      {/* ★裁定106 B2（compact）: 主入力以外＝「詳細」で畳む（値・計算は不変＝表示だけ） */}
      {compact ? (
        <details style={{ margin: "0 0 12px" }}>
          <summary style={{ fontSize: 12.5, color: "var(--champ)", cursor: "pointer", fontWeight: 700 }}>詳細（pt・シャンパン/ボトル・罰金・ノルマ）</summary>
          <fieldset style={s.fs}><legend style={s.lg}>追加バック・pt</legend>
            <div style={s.row}>
              {simPoints && <label style={s.lbl}>本指名商品pt<br /><input type="number" value={f.pointProducts} onChange={set("pointProducts")} style={s.inpS} /></label>}
              {effPbMode === "product_rule" && (
                <>
                  <label style={s.lbl}>シャンパン<br /><MoneyInput value={f.champ} onChange={setV("champ")} style={s.inpS} ariaLabel="シャンパン" /></label>
                  <label style={s.lbl}>ボトル<br /><MoneyInput value={f.bottle} onChange={setV("bottle")} style={s.inpS} ariaLabel="ボトル" /></label>
                </>
              )}
            </div>
            <div style={s.row}>
              <label style={s.lbl}>シャンパン本数<br /><input type="number" value={f.champCnt} onChange={set("champCnt")} style={s.inpS} /></label>
              <label style={s.lbl}>ボトル本数<br /><input type="number" value={f.bottleCnt} onChange={set("bottleCnt")} style={s.inpS} /></label>
            </div>
          </fieldset>
          <fieldset style={s.fs}><legend style={s.lg}>遅刻・当欠の検知・ノルマ</legend>{/* ★0154 D3: 回数は検知のみ（罰金は計算しない） */}
            <div style={s.row}>
              <label style={s.lbl}>遅刻回数<br /><input type="number" value={f.lateN} onChange={set("lateN")} style={s.inpS} /></label>
              <label style={s.lbl}>欠勤回数<br /><input type="number" value={f.absentN} onChange={set("absentN")} style={s.inpS} /></label>
              <label style={s.lbl}>ノルマ日数<br /><input type="number" value={f.normDays} onChange={set("normDays")} style={s.inpS} /></label>
              <label style={s.lbl}>ノルマ同伴<br /><input type="number" value={f.normDohan} onChange={set("normDohan")} style={s.inpS} /></label>
            </div>
          </fieldset>
        </details>
      ) : (
      <fieldset style={s.fs}><legend style={s.lg}>遅刻・当欠の検知・ノルマ</legend>{/* ★0154 D3: 回数は検知のみ（罰金は計算しない） */}
        <div style={s.row}>
          <label style={s.lbl}>遅刻回数<br /><input type="number" value={f.lateN} onChange={set("lateN")} style={s.inpS} /></label>
          <label style={s.lbl}>欠勤回数<br /><input type="number" value={f.absentN} onChange={set("absentN")} style={s.inpS} /></label>
          <label style={s.lbl}>ノルマ日数<br /><input type="number" value={f.normDays} onChange={set("normDays")} style={s.inpS} /></label>
          <label style={s.lbl}>ノルマ同伴<br /><input type="number" value={f.normDohan} onChange={set("normDohan")} style={s.inpS} /></label>
        </div>
      </fieldset>
      )}

      {/* ★便 P173 T-2（起票110）: 達成ボーナス＝売上目標と段（届いた段のうち最上段＝★裁定404 既定 max） */}
      {bonusTiers.length > 0 && (
        <fieldset style={s.fs} data-sim-bonus="1"><legend style={s.lg}>達成ボーナス</legend>
          <div style={s.row}>
            <label style={s.lbl}>売上目標（ノルマ）<br /><MoneyInput value={f.salesTarget !== "" ? f.salesTarget : String(salesTargetNum)} onChange={setV("salesTarget")} style={s.inpS} ariaLabel="売上目標" /></label>
          </div>
          <p style={{ fontSize: 11, color: s.sub, margin: "4px 0 0" }}>段: {bonusTiersLabel(bonusTiers)}（総売上が目標×達成率に届いた段のうち一番上の段を支給・目標 0 は不適用）</p>
        </fieldset>
      )}

      {/* cast: 天引き反映トグル */}
      {mode === "cast" && (
        <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, margin: "4px 0 12px", color: s.body }}>
          <input type="checkbox" checked={applyDeducts} onChange={(e) => setApplyDeducts(e.target.checked)} />
          未清算の前借り（貸付）/送りを手取りから引く（貸付 {yen(openAdv)}・送り {yen(openOkuri)}）
        </label>
      )}

      {/* 段M2: 今月の報酬（見込み）カード＝★既に計算済みの result.pay を並べ替えて出すだけ
          （新しい計算も新しい取得もゼロ・下の内訳表はそのまま残す＝情報を減らさない）。
          cast モードのみ＝店の試算モードでは出さない。 */}
      {result && mode === "cast" && (
        <div className="nox-paysub">
          <div className="nox-ps">
            <div className="l">時給分</div>
            <div className="v num">{yen(result.pay.timePay)}</div>
          </div>
          <div className="nox-ps">
            <div className="l">バック</div>
            <div className="v num">
              {yen(result.pay.honBack + result.pay.jonaiBack + result.pay.dohanBack
                + result.pay.drinkBack + result.pay.champBack + result.pay.bottleBack + result.pay.calculatedBack
                + result.pay.salesBack + result.pay.customTotal)}
            </div>
          </div>
          <div className="nox-ps">
            <div className="l">控除</div>
            <div className="v num">
              −{yen(result.pay.fixedDed + result.pay.fine + result.pay.withholding + result.pay.normPenalty
                + result.pay.advanceDeduct + result.pay.okuriDeduct)}
            </div>
          </div>
        </div>
      )}

      {/* 結果 */}
      {result && (
        <div style={{ ...s.card, ...s.resultCard }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: 13, color: s.body }}>差引支給（手取り）</span>
            <span style={{ fontSize: 28, fontWeight: 700, color: s.net, fontFamily: t.font.num }}>{yen(result.pay.net)}</span>
          </div>
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table style={{ width: "100%", fontSize: 13, marginTop: 8, borderCollapse: "collapse" }}>
            <tbody>
              <Line label="時給（加重平均）" v={`¥${Math.round(result.pay.wage).toLocaleString()}/h × ${result.pay.wHours}h`} />
              <Line label="時給給与" v={yen(result.pay.timePay)} />
              <Line label="指名バック（本/場内/同伴）" v={yen(result.pay.honBack + result.pay.jonaiBack + result.pay.dohanBack)} />
              {(result.pay.extHonBack ?? 0) + (result.pay.extJonaiBack ?? 0) > 0 && <Line label="延長指名バック（本/場内）" v={yen((result.pay.extHonBack ?? 0) + (result.pay.extJonaiBack ?? 0))} />}{/* ★束 E-3 版 2（U8）: 給与の明細の 2 行（U4）と同じ額 */}
              {effPbMode !== "product_rule" && (
                <Line label={effPbMode === "plan_rate" ? "商品販売バック（売上の割合）" : "商品販売バック（販売数 × 固定額）"} v={yen(result.pay.calculatedBack)} />
              )}
              <Line label="商品・売上・自由バック" v={yen(result.pay.drinkBack + result.pay.champBack + result.pay.bottleBack + result.pay.calculatedBack + result.pay.salesBack + result.pay.customTotal)} />
              {bonusTiers.length > 0 && <Line label={`達成ボーナス（${bonusOf(bonusTiers, num(f.sales), salesTargetNum, "max").hit.map((x) => `${x.pct}%`).join("・") || "未達"}）`} v={yen(result.pay.achievementBonus)} />}
              {result.pay.guaranteeAdd > 0 && <Line label="最低保証の補填" v={yen(result.pay.guaranteeAdd)} />}
              <Line label="総支給（gross）" v={yen(result.pay.gross)} bold />
              <Line label="− 固定控除" v={`−${yen(result.pay.fixedDed)}`} minus />
              <Line label={`− 源泉（${taxMode}）`} v={`−${yen(result.pay.withholding)}`} minus />
              {result.pay.advanceDeduct > 0 && <Line label="− 貸付返済（前借り）" v={`−${yen(result.pay.advanceDeduct)}`} minus />}
              {result.pay.okuriDeduct > 0 && <Line label="− 送り実費" v={`−${yen(result.pay.okuriDeduct)}`} minus />}
            </tbody>
          </table>
          </div>
          {mode === "cast" && (
            <p style={{ fontSize: 11, color: s.sub, margin: "4px 0 0" }}>
              ※売掛（客のツケ負担分）の天引きは、このシミュレーターには含まれません。確定分は「確定給与明細」をご確認ください。
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Line({ label, v, bold, minus }: { label: string; v: string; bold?: boolean; minus?: boolean }) {
  const labelColor = minus ? "var(--bad)" : "var(--sub)";
  const valColor = minus ? "var(--bad)" : "var(--ink)";
  return (
    <tr>
      <td style={{ padding: "3px 0", color: labelColor }}>{label}</td>
      {/* 数値は t.font.num へ委譲（★DP2 T1: 実体は "'Outfit', sans-serif" → var(--font-sans)） */}
      <td style={{ padding: "3px 0", textAlign: "right", fontWeight: bold ? 700 : 400, color: valColor, fontFamily: t.font.num }}>{v}</td>
    </tr>
  );
}

// D-4（2026-07-17）: 旧 styleSet(dark) を廃止し、dark 側の値だけをここへ移した（light 分岐は死にコードのため削除）。
//   ★視覚は 1px も変えない。theme へ委譲したのは「完全同値のもの」だけ:
//     - card = t.card の派生（差分は padding 15→16・marginBottom 13→16 の 2 つだけ＝明示上書きで同値を保つ）
//     - 数値フォント指定は t.font.num＝呼び出し側で参照（★DP2 T1: 実体は Outfit → var(--font-sans)）
//   以下は theme に近い物があるが値が違うため据置（寄せると視覚が動く）:
//     - inp/inpS: t.input と radius 11→9・padding "11px 12px"→8・width "100%"→140/84 が違い、
//       かつ t.input の fontSize:13 を持たない（足すと文字サイズが変わる）
//     - btnSm: t.btnGhost+t.btnSm と padding "7px 11px"→"6px 12px" が違い、
//       かつ display:inline-flex/gap を持たない（足すとボタンの箱が変わる）
//     - lbl/lg: fontSize 12（t.sub は 11）
//     - row/fs/resultCard: theme に同等プリミティブなし（simulator 固有）
const s = {
  card: { ...t.card, padding: 16, marginBottom: 16 } as React.CSSProperties,
  row: { display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 8 } as React.CSSProperties,
  lbl: { fontSize: 12, color: "var(--sub)" } as React.CSSProperties,
  inp: { padding: 8, border: "1px solid var(--line2)", borderRadius: 9, width: 140, background: "var(--bg2)", color: "var(--ink)", fontFamily: "inherit" } as React.CSSProperties,
  inpS: { padding: 8, border: "1px solid var(--line2)", borderRadius: 9, width: 84, background: "var(--bg2)", color: "var(--ink)", fontFamily: "inherit" } as React.CSSProperties,
  fs: { border: "1px solid var(--line)", borderRadius: 11, padding: "6px 10px 10px", marginBottom: 12 } as React.CSSProperties,
  lg: { fontSize: 12, color: "var(--sub)", padding: "0 4px" } as React.CSSProperties,
  btnSm: { padding: "6px 12px", background: "transparent", color: "var(--primary)", border: "1px solid var(--primary)", borderRadius: 9, /* ★裁定242: 補助＝青枠・青字（白枠直書きの付け替え） */ cursor: "pointer", fontSize: 12, fontWeight: 800 } as React.CSSProperties,
  sub: "var(--sub)",
  body: "var(--ink)",
  fixedBg: "var(--bg2)",
  nestBg: "var(--bg)",
  resultCard: { background: "linear-gradient(180deg,var(--card2),var(--card))", border: "1px solid var(--line2)" } as React.CSSProperties,
  net: "var(--champ)",
};
