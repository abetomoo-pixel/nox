// ★12/6（Agoora「良い形で」＝BANZEN の「希望の締切を延ばす」の形）: 公開済みの期間の希望の締切は延ばすだけ（早める・空にするは画面に置かない）。
//   上限は期間の終了日（DB の 'bad deadline'＝裁定569-2 と同じ）。締切の日の当日も受け付ける（受付の式＝今日 ≦ 締切・JST の暦の日）。DB を知らない純関数。

export const DEADLINE_EXTEND_TITLE = "希望の締切を延ばす";
export const DEADLINE_EXTEND_NOTE = "キャストはこの締切の日まで、この期間に追加の希望を出せます。公開中のシフトは変わりません。締切を早めることはできません。";
export const DEADLINE_EXTEND_ERR_NOT_LATER = "今の締切より後の日を選んでください（締切は延ばすだけです）。";
export const DEADLINE_EXTEND_ERR_PAST = "今日以後の日を選んでください（今日より前の日では希望を受け付けません）。";
export const DEADLINE_EXTEND_ERR_AFTER_END = "希望の締切は期間の終了日までの日にしてください";
export const DEADLINE_EXTEND_ERR_AT_END = "締切は期間の終了日になっています。これより後には延ばせません。";

const addDays = (ymd: string, n: number): string => { const d = new Date(`${ymd}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

/** 選べる一番早い日＝今の締切の翌日と今日の遅い方（締切なしは今日） */
export function extendMinOf(cur: string | null | undefined, today: string): string {
  const next = cur ? addDays(cur, 1) : today;
  return next > today ? next : today;
}

/** 延ばせるか（終了日まで延ばし切っている＝延ばせない） */
export function extendableOf(cur: string | null | undefined, today: string, end: string): boolean {
  return extendMinOf(cur, today) <= end;
}

/** 選んだ日の断りの字（null＝延ばせる）。空は null を返さず「選んでいない」扱い＝呼び側でボタンを押せなくする */
export function extendErrorOf(cur: string | null | undefined, v: string, today: string, end: string): string | null {
  if (!v) return null;
  if (!extendableOf(cur, today, end)) return DEADLINE_EXTEND_ERR_AT_END;
  if (cur && v <= cur) return DEADLINE_EXTEND_ERR_NOT_LATER;
  if (v < today) return DEADLINE_EXTEND_ERR_PAST;
  if (v > end) return DEADLINE_EXTEND_ERR_AFTER_END;
  return null;
}
