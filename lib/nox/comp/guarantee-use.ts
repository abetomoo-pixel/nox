// ★効かない設定の便（相談役 12/25 17:05・案い・紙 S2/効かない設定の便_前後案_1225.md の 1）: 最低月額保証の「使う」の付け外し（純関数・DB を知らない）。
//   外す＝有効な行の全部を無効に／もう一度使う＝画面が選ぶのと同じ 1 行だけを有効に。額と単位は今の行のまま送る。
export type GuaranteeRow = { id: string; kind: string; amount: number | null; params?: unknown; is_active: boolean };
export type GuaranteeSave = { id: string; amount: number; unit?: "month" | "day"; active: boolean };

const rowsOf = (comps: readonly GuaranteeRow[]) => comps.filter((c) => c.kind === "guarantee_min");
const unitOf = (r: GuaranteeRow): "month" | "day" | undefined => {
  const u = (r.params as { unit?: unknown } | null | undefined)?.unit;
  return u === "day" || u === "month" ? u : undefined;
};
const saveOf = (r: GuaranteeRow, active: boolean): GuaranteeSave => { const unit = unitOf(r); return { id: r.id, amount: r.amount ?? 0, ...(unit ? { unit } : {}), active }; };

/** 止める時に送る物（有効な行の全部）。0 件＝窓を出さずに欄を閉じるだけ */
export const guaranteeOffOf = (comps: readonly GuaranteeRow[]): GuaranteeSave[] => rowsOf(comps).filter((r) => r.is_active).map((r) => saveOf(r, false));
/** もう一度使う時に送る物（1 行）。0 件＝窓を出さずに空の欄を開く */
export const guaranteeOnOf = (comps: readonly GuaranteeRow[]): GuaranteeSave[] => { const r = rowsOf(comps); return r.length === 0 || r.some((x) => x.is_active) ? [] : [saveOf(r[0], true)]; };
/** 窓の額の字 */
export const guaranteeAmountJa = (s: GuaranteeSave): string => (s.unit === "day" ? `日給 ${s.amount.toLocaleString()} 円 × 出勤日数` : `月 ${s.amount.toLocaleString()} 円`);

export const GUARANTEE_USE_TEXT = {
  off: { title: "最低月額保証を止めますか", head: "今の保証：", body: "まだ確定していない給与の全部で、保証の差額を足さなくなります。確定した給与は変わりません。額は残ります。", go: "保証を止める", done: "最低月額保証を止めました", ng: "最低月額保証を止められませんでした" },
  on: { title: "最低月額保証をもう一度使いますか", head: "前の保証：", body: "まだ確定していない給与の全部に効きます。額を変える時は、使うにした後に直せます。", go: "この額で使う", done: "最低月額保証を使う設定にしました", ng: "最低月額保証を使う設定にできませんでした" },
} as const;
