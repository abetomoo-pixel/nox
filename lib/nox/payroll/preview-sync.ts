// ★門 17（414）: 給与のプレビュー（/api/payroll/preview）で同期（payroll_carryover_sync・payroll_shortfall_sync＝監査の行が残る）をするか。
//   体の sync が false の時だけしない（キャストの一覧・日払いの窓＝見込みを読むだけ）。無い・true・ほかの値はする（給与の画面は今のまま）。
//   同期しない時、一覧の見込みは給与の画面を開くまで同期の前の繰り越しで出る事がある（相談役・Agoora 12/14 の決め＝よい）。
export function previewSyncOf(body: unknown): boolean {
  return !(body && typeof body === "object" && (body as { sync?: unknown }).sync === false);
}
