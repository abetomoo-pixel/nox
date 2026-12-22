// ★便 4 の 4（相談役 12/22・足しの 2 の直し）: 支払いがない伝票の額を赤（#ff6f69）で出すか＝フロアの卓の札・伝票の頭・明細の下の「合計（税込）」の 3 か所で同じ物を使う。
//   見分けは「残り」を出す時と同じ数（入金の和 > 0）。入金を読めない時・読み直している間は赤にしない（入金のある伝票が、支払いなしの赤に見えないように）。¥0 は払う額が無い＝赤にしない。
export const dueUnpaidOf = (total: number, paid: number, paidKnown: boolean): boolean => paidKnown && total > 0 && paid <= 0;
