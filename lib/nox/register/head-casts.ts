// ★門 7（相談役 12/11 19:55・20:10）: レジの伝票の頭に、本指名・場内・着卓のキャストを種類ごとに 1 行で出す。
//   並び＝本指名 → 場内 → 着卓。その種類の人がいない行は出さない。3 行とも無ければ段ごと出さない。同伴の行は作らない。
//   1 行に入らない時は「ほか N」とまとめる（2 行に折らない）。読みは「指名・席」のタブと同じ名簿（nomWeights・nomKinds・seatedIds）＝問い合わせを増やさない。
export type HeadCastKind = "hon" | "jonai" | "free";
export const HEAD_CAST_LABEL: Record<HeadCastKind, string> = { hon: "本指名", jonai: "場内", free: "着卓" };
export const HEAD_CAST_ORDER: HeadCastKind[] = ["hon", "jonai", "free"];
export type HeadCastRow = { kind: HeadCastKind; label: string; names: string[] };

/** 名簿（並びは名簿の順）→ 種類ごとの行（人のいない行は無い） */
export function headCastRowsOf(ids: string[], kinds: Record<string, HeadCastKind | undefined>, nameOf: (id: string) => string): HeadCastRow[] {
  return HEAD_CAST_ORDER.map((k) => ({ kind: k, label: HEAD_CAST_LABEL[k], names: ids.filter((id) => (kinds[id] ?? "free") === k).map(nameOf) }))
    .filter((r) => r.names.length > 0);
}

/** 字の幅（半角 1・全角 2） */
export const textUnitsOf = (s: string): number => [...s].reduce((n, c) => n + (/[\u0000-ÿ｡-ﾟ]/.test(c) ? 1 : 2), 0);

/** 1 行の字：「本指名・あい・みく」。maxUnits に入らない時は入る所まで並べて「ほか N」（最初の 1 人は必ず出す） */
export function headCastLineOf(row: HeadCastRow, maxUnits: number): string {
  const all = [row.label, ...row.names].join("・");
  if (textUnitsOf(all) <= maxUnits) return all;
  for (let k = row.names.length - 1; k >= 1; k--) {
    const s = [row.label, ...row.names.slice(0, k)].join("・") + ` ほか ${row.names.length - k}`;
    if (textUnitsOf(s) <= maxUnits || k === 1) return s;
  }
  return all;
}

/** 画面の幅 → 1 行に入る字の幅（文字 13px・半角 ≒ 7px・左右の余白 32px） */
export const headCastMaxUnitsOf = (viewportW: number): number => Math.max(20, Math.floor((Math.min(viewportW, 1100) - 32) / 7));

/** ★門 8（相談役 12/12 19:10・19:20 の 4）: 行を「種類の札」と「名前の並び」に分ける。
 *   名前の並び＝headCastLineOf の字から先頭の「種類の字・」を外した物＝「ほか N」の数え方（種類の字の幅も入れて数える）は今のまま。 */
export type HeadCastParts = { label: string; names: string };
export function headCastPartsOf(row: HeadCastRow, maxUnits: number): HeadCastParts {
  const line = headCastLineOf(row, maxUnits);
  const head = `${row.label}・`;
  return { label: row.label, names: line.startsWith(head) ? line.slice(head.length) : line };
}
