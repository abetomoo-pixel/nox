// U-1（裁定99）給与画面の表示層 純関数。DB を知らず preview 行／凍結値の数値を合算・導出するだけ＝
// money-core（payOf / computePayrollDraft の計算）は不触。export＝verify が DB 非依存で係留する（裁定99-⑨・
// allocateCategory / sanctionWarningsOf と同じ建付け）。
// 欠落キーは 0 円扱い（2026-07-28 既定＝payroll-board の確定期 sum4 と同一の既定・率計算も整合補正もしない）。

import { totalDeductionsOf, dailyPaidOf, withholdingTotalOf } from "./adjust"; // 裁定264-3: 控除計の式は 1 本に集約 ★251: 日払い済みは控除計の外（dailyPaidOf）
import { listGrossOf } from "./list"; // ★足し 8: 総支給の式は 1 本

export type DraftKpiRow = {
  net: number;
  breakdown?: {
    pay: {
      gross?: number; fixedDed?: number; fine?: number; withholding?: number;
      arDeduct?: number; advanceDeduct?: number; okuriDeduct?: number; normPenalty?: number;
      dailyPaidGross?: number; // ★251: 日払い済み（日払いのある人だけ）
      firstHalf?: { withholding?: number } | null; // ★裁定571: 前半分の支払い（ある人だけ）
    };
    extras?: { amount?: number }[];
  };
};

export type Kpi4 = { gross: number; ded: number; wh: number; net: number; n: number; /** ★251: 日払い済みの和（控除計 ded には入れない） */ daily: number };

// 裁定99-③: draft 期の KPI 4種＝プレビュー rows から表示層で合算（確定期の sum4 と逐語同一の定義＝
//   総支給 = pay.gross（★足し 8・2026-11-27: extras は内在＝足さない）／控除計 = 7項目の和（源泉含む）／うち源泉 = withholding／差引 = row.net）。
export function kpiOfDraftRows(rows: DraftKpiRow[]): Kpi4 {
  const z = (v: number | undefined) => v ?? 0;
  let gross = 0, ded = 0, wh = 0, net = 0, daily = 0;
  for (const r of rows) {
    const pay = r.breakdown?.pay ?? {};
    gross += listGrossOf(r.breakdown); // ★決めの足し 8（#21 と同じ根・裁定515 で push 可）: extras は pay.gross に内在（裁定303 追補1）＝足さない＝確定の後の合計（runSummaryOf）・一覧・CSV と同じ 1 本の式
    ded += totalDeductionsOf(pay); // 裁定264-3（旧: z(fixedDed)+z(fine)+z(withholding)+z(arDeduct)+z(advanceDeduct)+z(okuriDeduct)+z(normPenalty)）
    wh += withholdingTotalOf(pay); // ★裁定571: 前半分の源泉 W1 も足す（無い人は withholding のまま）
    net += r.net;
    daily += dailyPaidOf(pay); // ★251（Agoora 2026-11-29・案 B）: 控除計とは別に足す＝総支給 − 控除計 − 日払い済み ＝ 差引（調整の超過が無いとき）
  }
  return { gross, ded, wh, net, n: rows.length, daily };
}

// 裁定99-②: キャスト別表の支払状態（確定単位は run のまま＝キャスト単位確定は作らない）。
//   未確定（run が draft/なし）は呼び元が status で分岐＝この関数は確定済み cast の3値のみ。
//   remaining = net − Σpaid。net ≤ 0（支払うものがない）は「支払済」に落ちる（remaining ≤ 0 経由）。
export type PayStatus = "未払" | "一部" | "支払済";
export function payStatusOf(net: number, paidSum: number): PayStatus {
  const remaining = net - paidSum;
  if (remaining <= 0) return "支払済";
  return paidSum > 0 ? "一部" : "未払";
}

// 裁定99-④: 要対応の整形＝blockers（確定を止める）＋ warnings（裁定98・止めない）を1本のリストへ。
//   0件のときの「要対応なし」表示は呼び元の責務。
export type DraftIssue = { castName: string; label: string; detail: string; kind: "blocker" | "warning"; href?: string };

// 是正C: blocker 理由ごとの案内文（no_plan は導線リンク付き＝呼び元がラベル「マスタ › キャスト・報酬」で描画）
const BLOCKER_DETAIL_JA: Record<string, { detail: string; href?: string }> = {
  no_plan: { detail: "待遇プランを割り当ててください", href: "/master/cast-comp" },
};

export const ISSUE_BLOCKER_JA: Record<string, string> = {
  no_tax: "税区分未登録", no_plan: "プラン未設定", no_employment: "雇用/委託未設定",
};
export const ISSUE_WARNING_JA: Record<string, string> = {
  sanction_capped: "制裁控除を法定上限で制限", sanction_contractor: "委託への制裁控除",
  avg_wage_provisional: "平均賃金が暫定式",
  trial_wage_unset: "体入の時給が未設定", // ★裁定490（12 点の 2）: プランの時給で計算・確定は止めない
  guarantee_ending: "保証時給の終了", // ★便 L-3-1: 当期内または 7 日以内に終了（detail＝「保証時給は M/D まで（以後 基本時給 ¥N）」）
};

export function issuesOfDraft(
  blockers: { castName: string; reason: string }[],
  warnings: { castName: string; kind: string; detail: string }[],
): DraftIssue[] {
  return [
    ...blockers.map((b) => ({
      castName: b.castName, label: ISSUE_BLOCKER_JA[b.reason] ?? b.reason,
      detail: BLOCKER_DETAIL_JA[b.reason]?.detail ?? "確定できません（登録を解消してください）",
      kind: "blocker" as const,
      ...(BLOCKER_DETAIL_JA[b.reason]?.href ? { href: BLOCKER_DETAIL_JA[b.reason].href } : {}),
    })),
    ...warnings.map((w) => ({
      castName: w.castName, label: ISSUE_WARNING_JA[w.kind] ?? w.kind,
      detail: w.detail, kind: "warning" as const,
    })),
  ];
}

// ★便 X-7（2026-09-28）: キャスト行「状態」列＝run の status と整合させた表示文言。
//   run が paid → 「支払済」（#82 の未支払カードと同じ＝再計算しない）。それ以外の確定済み run は 未支払カードと同じ元（net − 支払記録合計）で
//   残 > 0 かつ 支払記録あり → 「一部 ¥n」（n＝残額）／残 ≤ 0 → 「支払済」／支払記録なし → 「未払」。cp が無い（draft／run なし／凍結行なし）→ 「未確定」。
export type PayStatusCell = { label: string; tone: "ok" | "part" | "bad" | "mute" };
export function payStatusCellOf(runStatus: string | null | undefined, cp: { net: number; paid: number } | null | undefined): PayStatusCell {
  if (runStatus === "paid") return { label: "支払済", tone: "ok" };
  if (!cp) return { label: "未確定", tone: "mute" };
  const st = payStatusOf(cp.net, cp.paid);
  if (st === "支払済") return { label: "支払済", tone: "ok" };
  if (st === "一部") return { label: `一部 ¥${(cp.net - cp.paid).toLocaleString()}`, tone: "part" };
  return { label: "未払", tone: "bad" };
}
