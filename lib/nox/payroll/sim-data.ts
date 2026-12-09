// F2f シミュレーター用データ読み取り（server 側・RLS スコープ client を受け取る＝admin/service キー不使用）。
//   cast＝自分の割当プラン＋override・open 前借り/送り残（パターン1）。売掛(receivables)は読まない（(a) 裁定＝
//     パターン2 で cast 読取不可・確定明細参照へ誘導）。店＝店の active プラン全部・天引きなし。
//   マスタ（penalty/deductions/custom_back_defs）は RLS が店スコープ（cast も pattern3 で読める）＝store_id 明示不要。

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CompPlan, PlanOverride, Deduction, BackDef } from "../pay";
import type { StoreMasters } from "./assemble";
import { mig0279On } from "../rules-0175/flag"; // ★束 E-3 版 2（U8）: 延長時のバック額の列は 0279 の後

function mapPlan(p: Record<string, unknown>): CompPlan {
  return {
    id: p.id as string,
    name: p.name as string,
    base: p.base as number,
    honBack: p.hon_back as number,
    jonaiBack: p.jonai_back as number,
    dohanBack: p.dohan_back as number,
    salesSlide: (p.sales_slide ?? []) as CompPlan["salesSlide"],
    pointSlide: (p.point_slide ?? []) as CompPlan["pointSlide"],
    // mig0086: 指名バック方式（シミュレーターの mode 別出し分けに使用）
    honBackMode: (p.hon_back_mode ?? "per_count") as CompPlan["honBackMode"],
    honBackRate: (p.hon_back_rate ?? null) as number | null,
    jonaiBackMode: (p.jonai_back_mode ?? "per_count") as CompPlan["jonaiBackMode"],
    jonaiBackRate: (p.jonai_back_rate ?? null) as number | null,
    // ★裁定113/123: 商品販売バック3方式（sim の入力軸出し分け・calculatedBack 合成に使用）
    productBackMode: (p.product_back_mode ?? "product_rule") as CompPlan["productBackMode"],
    productBackRate: (p.product_back_rate ?? null) as number | null,
    productBackFixed: (p.product_back_fixed ?? null) as number | null,
    // ★束 E-3 版 2（U8・PLAN_E3 の U8）: 延長時のバック額（null＝指名バックと同額）＝collect と同じく 2 つとも null のプランはキーを持たない（今と同じ形）
    ...(p.hon_ext_back != null || p.jonai_ext_back != null ? { honExtBack: (p.hon_ext_back ?? null) as number | null, jonaiExtBack: (p.jonai_ext_back ?? null) as number | null } : {}),
  };
}

// ★ store_id を明示スコープする（owner の RLS は org 全店＝store_id を絞らないと multi-store で
//   penalty_config の maybeSingle が複数行エラー→null 劣化・他店 deductions/plan 混入する。collect.ts と同型に締める）。
async function loadMasters(sb: SupabaseClient, storeId: string): Promise<StoreMasters> {
  const [penR, dedR, cbR] = await Promise.all([
    sb.from("penalty_config").select("*").eq("store_id", storeId).maybeSingle(),
    // ★裁定98: collect.ts:85 と二面鏡（kind/basis_confirmed_at を対で読む・片方だけ触らない）
    sb.from("deductions").select("id, name, amount, per, kind, basis_confirmed_at").eq("store_id", storeId).eq("is_active", true),
    sb.from("custom_back_defs").select("id, name, basis, value, cond_json").eq("store_id", storeId).eq("is_active", true),
  ]);
  for (const r of [penR, dedR, cbR]) if (r.error) throw new Error(`sim マスタ読み取り: ${r.error.message}`);
  const pen = penR.data as Record<string, unknown> | null;
  return {
    penalty: {
      fineAbsent: (pen?.fine_absent as number) ?? 0,
      fineLate: (pen?.fine_late as number) ?? 0,
      hoursPerShift: Number(pen?.hours_per_shift ?? 5),
    },
    normConfig: {
      on: (pen?.norm_on as boolean) ?? false,
      daysFlat: (pen?.norm_days_flat as number) ?? 0,
      daysPer: (pen?.norm_days_per as number) ?? 0,
      dohanFlat: (pen?.norm_dohan_flat as number) ?? 0,
      dohanPer: (pen?.norm_dohan_per as number) ?? 0,
    },
    // ★裁定98: sim は avgDailyWage を常に渡さない（null）＝sanction は payOf の sim 経路（現行式同値）。
    deductions: ((dedR.data ?? []) as Record<string, unknown>[]).map((d) => ({
      id: d.id as string, name: d.name as string, amount: d.amount as number, per: d.per as Deduction["per"],
      kind: d.kind as Deduction["kind"], basisConfirmedAt: (d.basis_confirmed_at ?? null) as string | null,
    })),
    customBackDefs: ((cbR.data ?? []) as Record<string, unknown>[]).map((b) => ({
      id: b.id as string, name: b.name as string, basis: b.basis as BackDef["basis"], value: b.value as number,
      cond: (b.cond_json ?? undefined) as BackDef["cond"],
    })),
  };
}

const PLAN_COLS_BASE = "id, name, base, hon_back, jonai_back, dohan_back, sales_slide, point_slide, hon_back_mode, hon_back_rate, jonai_back_mode, jonai_back_rate, product_back_mode, product_back_rate, product_back_fixed, norm_sales_target";
const planCols = (): string => PLAN_COLS_BASE + (mig0279On() ? ", hon_ext_back, jonai_ext_back" : ""); // ★束 E-3 版 2（U8）: 旗 false の間は読まない（列の無い DB でも今と同じ）

// ★便 P173 T-2（起票110）: 試算にも行型コンポーネント（達成ボーナスの段・最低保証）を載せる＝確定（collect）と同じ payOf の入力。
//   プラン既定の売上目標（norm_sales_target）は試算の「売上目標」の初期値（simPlanTargets）。
async function withComponents(sb: SupabaseClient, rows: Record<string, unknown>[]): Promise<CompPlan[]> {
  const plans = rows.map(mapPlan);
  if (plans.length === 0) return plans;
  const { data, error } = await sb.from("comp_plan_components").select("plan_id, kind, mode, amount, rate, params, priority")
    .in("plan_id", plans.map((p) => p.id)).eq("is_active", true).order("priority");
  if (error) throw new Error(`sim components: ${error.message}`);
  const by = new Map<string, NonNullable<CompPlan["components"]>>();
  for (const c of (data ?? []) as Record<string, unknown>[]) {
    const k = c.plan_id as string;
    if (!by.has(k)) by.set(k, []);
    by.get(k)!.push({ kind: c.kind as string, mode: c.mode as string, amount: (c.amount ?? null) as number | null, rate: (c.rate ?? null) as number | null, params: (c.params ?? {}) as Record<string, unknown>, priority: Number(c.priority ?? 100) });
  }
  return plans.map((p) => ({ ...p, components: by.get(p.id) ?? [] }));
}
const targetsOf = (rows: Record<string, unknown>[]): Record<string, number> =>
  Object.fromEntries(rows.map((r) => [r.id as string, Number(r.norm_sales_target ?? 0) || 0]));

export type CastSimData = { plans: CompPlan[]; masters: StoreMasters; openAdv: number; openOkuri: number; override?: PlanOverride; targets?: Record<string, number> };
export type StoreSimData = { plans: CompPlan[]; masters: StoreMasters; targets?: Record<string, number> }; // ★便 P173 T-2: targets＝プラン id→プラン既定の売上目標（試算の初期値）

// cast: 自分の割当プラン（pattern1変形）＋override・open 前借り/送り残（pattern1・自分の行のみ）。
//   masters を store スコープで読むため自分の store_id を先に取る（cast の RLS は単一店だが store_id を明示して締める）。
export async function loadCastSimData(sb: SupabaseClient): Promise<CastSimData> {
  const { data: meRows } = await sb.from("casts").select("store_id").limit(1);
  const storeId = (meRows?.[0]?.store_id as string) ?? "";
  const masters = await loadMasters(sb, storeId);
  const { data: cp } = await sb.from("cast_plan").select("plan_id, overrides_json").maybeSingle();
  let plans: CompPlan[] = [];
  let targets: Record<string, number> = {};
  let override: PlanOverride | undefined;
  if (cp?.plan_id) {
    const { data: plan } = await sb.from("comp_plans").select(planCols()).eq("id", cp.plan_id as string).maybeSingle();
    if (plan) { plans = await withComponents(sb, [plan as unknown as Record<string, unknown>]); targets = targetsOf([plan as unknown as Record<string, unknown>]); } // ★便 P173 T-2
    override = (cp.overrides_json ?? undefined) as PlanOverride;
  }
  const [advR, trR] = await Promise.all([
    sb.from("advances").select("amount, deducted_amount").eq("status", "open"),
    sb.from("transport").select("amount, deducted_amount").eq("status", "open"),
  ]);
  const sumRem = (rows: unknown) =>
    ((rows ?? []) as Record<string, unknown>[]).reduce((s, r) => s + ((r.amount as number) - ((r.deducted_amount as number) ?? 0)), 0);
  return { plans, masters, openAdv: sumRem(advR.data), openOkuri: sumRem(trR.data), override, targets };
}

// store: 指定店の active プラン（owner は org 全店 RLS ゆえ store_id 明示必須）・天引きなし。
export async function loadStoreSimData(sb: SupabaseClient, storeId: string): Promise<StoreSimData> {
  const masters = await loadMasters(sb, storeId);
  const { data: rows, error } = await sb.from("comp_plans").select(planCols()).eq("store_id", storeId).eq("is_active", true).order("name");
  if (error) throw new Error(`sim plans: ${error.message}`);
  const list = (rows ?? []) as unknown as Record<string, unknown>[];
  return { plans: await withComponents(sb, list), masters, targets: targetsOf(list) }; // ★便 P173 T-2
}
