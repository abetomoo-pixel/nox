// ★入金の窓の内訳（相談役 12/9 頼み 1・760 の件）: dueBreakdownOf の段を行に並べるだけ（DB を知らない純関数・計算は変えない）。
//   外税の店だけ＝小計（税抜）→ サービス料 → 消費税 → 端数調整 → 料金（税・サービス料込）→ 割引（合計から）。行の額（符号つき）を足すと必ず bd.due（請求（税込））。
//   端数調整＝bd.due から他の段を引いた残り（ふつうは bd.rounding＋bd.postRounding と同じ・0 の時は行を出さない）。明細の集計（register-board の data-sum-*）と同じ段。
//   内税・免税は行を出さない（入金の窓は「うち消費税 ¥…（内税）」の 1 行のまま）。
import type { DueBreakdown } from "@/lib/nox/check-calc";

export type PayBreakdownRow = { key: "net" | "service" | "tax" | "rounding" | "allin" | "post"; label: string; amount: number };

export function payBreakdownRowsOf(bd: DueBreakdown, serviceRate: number): PayBreakdownRow[] {
  if (!bd.excluded) return [];
  const rows: PayBreakdownRow[] = [{ key: "net", label: "小計（税抜）", amount: bd.net }];
  if (bd.service !== 0) rows.push({ key: "service", label: `サービス料（${serviceRate}%）`, amount: bd.service });
  rows.push({ key: "tax", label: "消費税", amount: bd.tax });
  const tail: PayBreakdownRow[] = [];
  if ((bd.allIn ?? 0) > 0) tail.push({ key: "allin", label: "料金（税・サービス料込）", amount: bd.allIn ?? 0 });
  if (bd.postDiscount > 0) tail.push({ key: "post", label: "割引（合計から）", amount: -bd.postDiscount });
  const rounding = bd.due - [...rows, ...tail].reduce((a, r) => a + r.amount, 0);
  if (rounding !== 0) rows.push({ key: "rounding", label: "端数調整", amount: rounding });
  return [...rows, ...tail];
}
