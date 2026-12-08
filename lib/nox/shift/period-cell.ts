// ★便 SH-UI-b2 B2-3（2026-10-23）: 提出一覧の行から希望を処理するための行の形（純関数・DB を知らない）。
// ★裁定589（12/7 夜・R2a）: 日セルの地色＝期間の状態（periodCellStageOf・PERIOD_LEGEND・期間の境目）は外した＝期間が無い。残りは提出一覧の行の形だけ（範囲は月）。

// ── B2-3 提出一覧の行から希望を処理 ──
export type WishLike = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; kind?: string | null };
export type ShiftLike = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; wish_id?: string | null };
export type WishRowState = "未処理" | "確定" | "調整中" | "見送り";
export type WishRow<W extends WishLike = WishLike, S extends ShiftLike = ShiftLike> = { wish: W; shift: S | null; state: WishRowState };

/** 希望の 4 状態（裁定345／380／406）＝pending→未処理・rejected→見送り・accepted→生成 shift が confirmed なら確定、planned／proposed なら調整中（shift が見つからなければ確定扱い＝採用済み） */
export function wishRowStateOf(w: WishLike, shift: ShiftLike | null): WishRowState {
  if (w.status === "rejected") return "見送り";
  if (w.status === "pending") return "未処理";
  if (shift && shift.status !== "confirmed") return "調整中";
  return "確定";
}

/** そのキャスト・その範囲（月の初日〜末日など）の希望（withdrawn は除く・日付順）に生成 shift（wish_id）を結ぶ（型は呼び出し側の Wish／Shift をそのまま返す） */
export function wishRowsOf<W extends WishLike, S extends ShiftLike>(wishes: readonly W[], shifts: readonly S[], castId: string, period: { start_date: string; end_date: string }): WishRow<W, S>[] {
  return wishes
    .filter((w) => w.cast_id === castId && w.date >= period.start_date && w.date <= period.end_date && w.status !== "withdrawn")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((w) => { const shift = shifts.find((s) => s.wish_id === w.id) ?? null; return { wish: w, shift, state: wishRowStateOf(w, shift) }; });
}

/** 一括確定の対象＝未処理（pending）の出勤希望だけ（休み希望は確定の対象外・定休日は呼び出し側で除く） */
export const unprocessedWishIdsOf = (rows: readonly WishRow<WishLike, ShiftLike>[]): string[] => rows.filter((r) => r.state === "未処理" && (r.wish.kind ?? "work") === "work").map((r) => r.wish.id);
