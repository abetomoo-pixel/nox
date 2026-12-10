// ★食い違い 261（束 F・2026-12-08）: 源泉の納付管理の注意＝確定済みで「支払済み」にしていない給与の月を、会社の全店・全部の月で並べる字（DB を知らない純関数）。
//   読みは画面（payment-tax-panel）が payroll_runs を owner の RLS で読む。月は YYYY/M・店ごとに月を並べる（同じ店は 1 つにまとめる）。
export type UnpaidFinalizedRun = { period: string; storeName: string };
const ym = (p: string) => `${p.slice(0, 4)}/${Number(p.slice(5, 7))}`;
export function unpaidFinalizedNoteOf(runs: readonly UnpaidFinalizedRun[]): string {
  const by = new Map<string, string[]>();
  for (const r of [...runs].sort((a, b) => a.period.localeCompare(b.period))) { const l = by.get(r.storeName) ?? []; l.push(ym(r.period)); by.set(r.storeName, l); }
  return [...by.entries()].map(([s, ms]) => `${s} ${ms.join("・")}`).join("／");
}
