// ★便 ON-4（2026-10-26・裁定427＝C2-23・0182 起草）: 席移動で席種が変わるときの料金の純関数（DB を知らない）。
//   DB 側（check_move_seat＝0182）が ①上位へ（セット中）＝セット行を VIP セット料金に差し替え ②上位へ（延長中）＝延長パターンを再凍結（VIP 用／無ければ通常＋差額）
//   ③サ率は移動時点から新しい率（移動前の行は旧率で凍結） ④下位へ＝VIP 料金の行は残す ⑤入金済みは不変 を行う。ここは確認ダイアログの文（フラグ SEAT_MOVE_PRICING_APPLIED＝true のときだけ出す）。
export type SeatKindChange = "up" | "down" | "same";
const rankOf = (kind: string | null | undefined): number => (kind === "VIP" ? 2 : 1); // 卓／カウンター＝同格・VIP＝上位

export function seatKindChangeOf(fromKind: string | null | undefined, toKind: string | null | undefined): SeatKindChange {
  const a = rankOf(fromKind), b = rankOf(toKind);
  return a === b ? "same" : b > a ? "up" : "down";
}
/** ★#154（裁定427 ②・Agoora 確定 10/26 ①）: 確認の文で「延長中」と見るか＝延長の行がある、または自動延長の店でセットの時間を過ぎている。
 *  自動延長の店の延長の行は会計タブを開くまで無い（席移動の関数が、移す前にその時点までの行を作る）＝行の有無だけで見ると「セット料金を差し替えます」と出てしまう。
 *  数え方はサーバ（check_time_charge_apply）と同じ：経過は完了した分・セットの時間ちょうどはセットの中。延長しない卓（時間で終わり・時間無制限）と延長の単価 0 の卓は行が出来ない＝行の有無だけ。 */
export function seatMoveInExtensionOf(p: { hasExtensionLine: boolean; timeMode: string | null | undefined; timeEnd: string | null | undefined; extFee: number | null | undefined; startedAtMs: number; nowMs: number; setMin: number }): boolean {
  if (p.hasExtensionLine) return true;
  if (p.timeMode !== "auto" || (p.timeEnd ?? "extend") !== "extend" || !((p.extFee ?? 0) > 0)) return false;
  return Math.max(0, Math.floor((p.nowMs - p.startedAtMs) / 60000)) > p.setMin;
}
/** 確認ダイアログの文（null＝確認なし＝同種間・入金済み） */
export function seatMoveConfirmTextOf(p: { change: SeatKindChange; hasExtension: boolean; paid: boolean; toKind: string | null | undefined; serviceRateTo: number | null }): string | null {
  if (p.paid || p.change === "same") return null;
  const rate = p.serviceRateTo !== null ? `サービス料は移動時点から ${p.serviceRateTo}%（移動前の分は今の率のまま）。` : "サービス料は移動時点から移動先の率（移動前の分は今の率のまま）。";
  if (p.change === "up") {
    return p.hasExtension
      ? `${p.toKind ?? "VIP"} 席へ移動します。入店時のセット料金はそのまま、この先の延長から VIP の延長料金になります。${rate}よろしいですか？`
      : `${p.toKind ?? "VIP"} 席へ移動します。セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。${rate}よろしいですか？`;
  }
  // ★0242（裁定511-19・#157）: 下へ移した後の延長は移動先の席の単価に戻る（0242 の check_move_seat が延長パターンを移動先の席種で再凍結）。自動延長で延長中なら、いま進行中の延長から移動先の額（裁定514-4・移した時に進行中の延長の行も直す）
  return `${p.toKind ?? "通常"} 席へ移動します。VIP 料金の行はそのまま残ります（返金はありません）。この先の延長は ${p.toKind ?? "通常"} 席の延長料金に戻ります（自動延長で延長中なら、いま進行中の延長から）。${rate}よろしいですか？`;
}
/** 移動先の率＝stores.service_rate_by_seat（seats.kind がキー・小文字も可）→無ければ店の率 */
export function serviceRateForSeatOf(bySeat: Record<string, unknown> | null | undefined, kind: string | null | undefined, storeRate: number | null): number | null {
  const k = kind ?? "卓";
  const raw = bySeat?.[k] ?? bySeat?.[k.toLowerCase()];
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : storeRate;
}
