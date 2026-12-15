// ★字の便 3（Agoora 12/15 の決め「過ぎた日の希望は、キャストの画面に出さない」）: /mine/wishes の一覧の純関数（DB を知らない）。
//   提出済み＝今日（営業日）から先の日だけ・近い日から。過ぎた日はどの状態でも出さない（DB の行は今のまま）。
//   日付の形＝「11/30（月）」（同じ画面の提出の窓＝mdDowOf と同じ）。年が今日と違う時だけ「2027/1/5（火）」（年をまたぐ時）。

const DOW = ["日", "月", "火", "水", "木", "金", "土"];

/** 'YYYY-MM-DD' → 「11/30（月）」。年が today（'YYYY-MM-DD'）と違う時は「2027/1/5（火）」。形が違えばそのまま返す */
export function wishDateLabelOf(ymd: string, today: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const md = `${m}/${d}（${dow}）`;
  return today.slice(0, 4) === ymd.slice(0, 4) ? md : `${y}/${md}`;
}

/** 提出済みの一覧＝今日（営業日）から先の日だけ・日付の近い順（同じ日は元の順） */
export function upcomingWishesOf<T extends { date: string }>(rows: readonly T[] | null | undefined, today: string): T[] {
  return (rows ?? []).filter((r) => r.date >= today).map((r, i) => [r, i] as const)
    .sort((a, b) => a[0].date.localeCompare(b[0].date) || a[1] - b[1]).map(([r]) => r);
}

/** 0 件の時の字（短く 1 つ） */
export const WISH_LIST_EMPTY = "提出なし";
