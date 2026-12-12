// ★門 8（相談役 12/12 19:20 の 1）: 入金の後の人数の「＋」「−」。会計 A に入金がある（aGate）時だけ、ボタンの下に訳を小さく出す。
//   押せる時は出さない（人数 1 の「−」・押している間は訳を出さない＝入金の訳ではないため）。サーバの 'has payments' の断りの字と同じ言い回し。
export const PEOPLE_PAID_NOTE = "入金後は人数を変えられません（訂正は取消から）";
export const peoplePaidNoteShownOf = (i: { open: boolean; orderOnly: boolean; aGate: boolean }): boolean => i.open && !i.orderOnly && i.aGate;
