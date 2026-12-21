// ★便 B の画面の便（相談役 12/21 夕・mig 0357＝check_line_split）: 人数の行を会計ごとに分ける窓の純関数。
//   DB を知らない。窓の数（会計ごとの人数）・残り・均等に分ける・断りの字・合算の断りの字をここに集める。
//   分けられるのは人数の行だけ（セット・延長・VIP の単位が人数の行＝lineQtyFixableOf と同じ見方・商品と自由入力は 'bad line'）。
//   行の家族＝元の行と、その元から分けた行（split_src_line_id＝元の id）。家族の人数の和は分けても変わらない。

export type SplitLine = { id: string; pay_group: string; qty: number; split_src_line_id?: string | null; leave_src_line_id?: string | null };

/** 窓の題と入口の字 */
export const SPLIT_LABEL = "会計を分ける"; // 相談役の決めた断りの字（［会計を分ける］の窓）と同じ語
export const SPLIT_TITLE = "人数を会計で分ける";
export const SPLIT_EVEN_LABEL = "人数で均等に分ける";
export const SPLIT_DECIDE_LABEL = "決める";
export const SPLIT_TOTAL_NOTE = "合計の額が変わります。よければ［決める］を押してください";

/** 元の行の id（分けた行なら元の id・元なら自分） */
export const splitRootOf = (l: SplitLine): string => l.split_src_line_id ?? l.id;

/** 家族（元の行＋分けた行）。元の行が見つからなければ空 */
export function splitFamilyOf<L extends SplitLine>(lineId: string, lines: readonly L[]): { root: L | null; members: L[] } {
  const me = lines.find((l) => l.id === lineId);
  if (!me) return { root: null, members: [] };
  const rootId = splitRootOf(me);
  const root = lines.find((l) => l.id === rootId) ?? null;
  if (!root) return { root: null, members: [] };
  return { root, members: lines.filter((l) => l.id === rootId || l.split_src_line_id === rootId) };
}

/** 家族の今の人数（会計ごと） */
export function splitCountsOf(members: readonly SplitLine[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of members) out[m.pay_group || "A"] = (out[m.pay_group || "A"] ?? 0) + m.qty;
  return out;
}

export const splitTotalOf = (counts: Record<string, number>): number => Object.values(counts).reduce((a, b) => a + (b > 0 ? b : 0), 0);

/** 残り（合わせて N 名 − 窓の数の和）。0 の時だけ［決める］ */
export const splitRestOf = (want: number, counts: Record<string, number>): number => want - splitTotalOf(counts);

/** 分ける入口を出すか：人数の行で、家族の人数が 2 名以上・途中で帰った方へ写した行ではない */
export function splitShownOf(l: SplitLine, peopleLine: boolean, members: readonly SplitLine[]): boolean {
  if (!peopleLine || l.leave_src_line_id) return false;
  return splitTotalOf(splitCountsOf(members)) >= 2;
}

/** ［−］［＋］で 1 名動かす。元の会計は 1 名より下げない・0 より下げない */
export function splitStepOf(counts: Record<string, number>, g: string, d: -1 | 1, srcGroup: string): Record<string, number> {
  const cur = counts[g] ?? 0;
  const next = cur + d;
  if (next < (g === srcGroup ? 1 : 0)) return counts;
  return { ...counts, [g]: next };
}

/**
 * 人数で均等に分ける：N 名を選んだ会計へ均等に・割り切れない分は前の会計から 1 名ずつ（元の会計は先頭）。
 * 元の会計は先頭なので、N が 1 名以上なら元の会計に必ず 1 名以上残る。
 */
export function splitEvenOf(want: number, groups: readonly string[], srcGroup: string): Record<string, number> {
  const order = [srcGroup, ...groups.filter((g) => g !== srcGroup)];
  const out: Record<string, number> = {};
  for (const g of order) out[g] = 0;
  if (want <= 0 || !order.length) return out;
  const base = Math.floor(want / order.length), rem = want % order.length;
  order.forEach((g, i) => { out[g] = base + (i < rem ? 1 : 0); });
  return out;
}

/** RPC へ渡す形（0 の会計も渡す＝その会計の分けた行を消す） */
export function splitPartsOf(counts: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [g, n] of Object.entries(counts)) if (/^[A-F]$/.test(g) && n >= 0) out[g] = n;
  return out;
}

/** 'total changes:前:後' を読む（無ければ null） */
export function splitTotalChangeOf(msg: string | null | undefined): { before: number; after: number } | null {
  const m = /total changes:(-?\d+):(-?\d+)/.exec(msg ?? "");
  return m ? { before: Number(m[1]), after: Number(m[2]) } : null;
}

/** 断りの字（相談役 12/19・12/21 の決め）。どれでもなければ null（呼ぶ側の共通の写しへ） */
export const SPLIT_ERR_JA: Readonly<Record<string, string>> = {
  "split line": "分けた行は［会計を分ける］の窓で直してください",
  "split copied": "会計を分けた行があるので、この操作はできません。先に戻してください",
  "split exceeds people": "分けた人数より少なくはできません。先に分けた行を戻してください",
  "split keep one": "元の会計に 1 名以上残してください",
  "group paid": "入金のあった会計へは分けられません（入金のあった会計からも動かせません）",
};
export function splitErrJaOf(msg: string | null | undefined): string | null {
  const m = msg ?? "";
  for (const k of ["split exceeds people", "split keep one", "split copied", "split line", "group paid"]) if (m.includes(k)) return SPLIT_ERR_JA[k];
  if (m.includes("bad line")) return "この行は人数で分けられません（人数の行だけ分けられます）";
  if (m.includes("bad split")) return "人数の和が合っていません";
  return null;
}

/** 合算の断り：分けた行のある伝票が pay_group で断られた時の字（相談役 12/21 13:55 のイ） */
export const MERGE_SPLIT_JA = "会計を分けた行があります。［会計を分ける］の窓で元に戻してから合算してください";
export const mergeHasSplitOf = (lines: readonly { split_src_line_id?: string | null }[]): boolean => lines.some((l) => !!l.split_src_line_id);

/** 柵の 4 語だけ（group paid・bad line は画面ごとに訳が違うので入れない）。柵を足した 10 本の関数を呼ぶ所の誤りの写しの頭に置く */
export function splitGuardJaOf(msg: string | null | undefined): string | null {
  const m = msg ?? "";
  for (const k of ["split exceeds people", "split keep one", "split copied", "split line"]) if (m.includes(k)) return SPLIT_ERR_JA[k];
  return null;
}
