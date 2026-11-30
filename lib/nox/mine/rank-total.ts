// ★279（裁定559-6・2026-11-29）: キャストの画面の「N 人中」の人数の出どころ＝純関数（DB を知らない）。
//   get_cast_ranking は、キャストのログインには店の設定どおりの行だけを返す（mig cast_ranking_scope_279 の後：出さない＝0 行／自分の順位のみ＝自分の 1 行／上位も出す＝全員）。
//   ＝「自分の順位のみ」の店では、返った行数を人数に使えない（1 になる）。人数は、サーバが在籍キャストの数だけを数えた値（名前・件数は読まない）を使う。
//   上位も出す店（top）＝返った行数（全員の行）／自分の順位のみの店（self）＝数えた値・数えられなければ null（人数を出さない＝自分の順位を人数に見せない）／出さない店（off）＝null。
import type { CastRankingMode } from "../payroll/cast-sales";

export function rankTotalOf(mode: CastRankingMode, rowCount: number, counted: number | null | undefined): number | null {
  if (mode === "top") return rowCount;
  if (mode === "self") return typeof counted === "number" && Number.isInteger(counted) && counted > 0 ? counted : null;
  return null;
}

/** 「 / 12人中」（人数が無ければ ""）。min＝自分の順位（人数が順位より小さく出ないための下限・マイページのカードだけが渡す＝今までの Math.max と同じ） */
export function rankTotalSuffixOf(total: number | null, min = 0): string {
  return total === null ? "" : ` / ${Math.max(total, min)}人中`;
}
