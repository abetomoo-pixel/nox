// ★便 SH-UI-c2 C2-19（2026-10-23・B2-1 を上書き）: シフト月カレンダーの日セルの表現（純関数・DB を知らない）。③④・確定シフトタブで共通。
//   ①地色＝充足状況だけ（充足＝緑／やや不足（−1）＝黄／不足（−2 以上）＝赤／未設定＝灰・暗めの地で文字が読める）
//   ②右上バッジ＝進行状況（作成中＝ティール／募集中＝青／配置中＝シアン／公開済み＝明緑／期間なし＝灰）
//   ③中央＝「確定/必要」と「あと N 名」（充足なら「充足」・未設定なら「未設定」のみ）。確認待ち（調整中）の人数は「3/4（確認待ち 1）」の小字
//   ④「手修正」「手3」「●＝確定 ◐＝確認待ち」「枠色は自動／手修正」は出さない（自動配置は無い）
//   ⑥不足日＝期間のある日だけ数える。色は CSS 変数（globals.css --cal-*／--stg-*）＝E-23 追補1 のコントラスト 3 以上。
// ★裁定589・590 Q9（12/7 夜・R2a）: ②右上バッジ（期間の進行）と凡例の進行状況（STAGE_WORD・LEGEND_STAGE）・期間のある日の不足日（shortDaysInPeriodsOf）・④の見出し（periodMonthLabelOf）・③の上段（noPlacingTextOf）は外した＝期間が無い。
//   不足日は「これから 14 日」（shortDaysAheadOf）＝地色（充足）はそのまま。

export type Fill = "none" | "ok" | "warn" | "ng" | "closed"; // ★便 NR-1 B①: closed＝定休日（地色グレー・募集／配置／代行確定の対象外・不足日と予想人件費から除外）
export type CellStat = { assigned: number; confirmed: number; proposed: number; planned: number; required: number };

/** 充足＝必要 0 は未設定・assigned ≥ required は充足・不足 1 はやや不足・2 以上は不足（S-1 と同じ規則） */
export const fillOf = (assigned: number, required: number): Fill => (required <= 0 ? "none" : assigned >= required ? "ok" : required - assigned === 1 ? "warn" : "ng");
export const FILL_WORD: Record<Fill, string> = { none: "未設定", ok: "充足", warn: "やや不足", ng: "不足", closed: "定休日" };
/** 凡例＝充足状況 4 つ（カレンダー上部） */
export const LEGEND_FILL: ReadonlyArray<readonly [Fill, string]> = [["ok", "充足"], ["warn", "やや不足（−1）"], ["ng", "不足（−2 以上）"], ["none", "未設定"]];

export type CellText = { fill: Fill; center: string; sub: string | null; pending: string | null };
/** セルの文字＝中央「確定/必要」・下「あと N 名」（充足／未設定）・小字「確認待ち n」（proposed＋planned） */
/** ★便 NR-1 B①: 定休日のセル＝地色 closed・中央「定休日」（人数は出さない・既にある行は日詳細の赤バッジで見せる） */
export const CLOSED_CELL_TEXT: CellText = { fill: "closed", center: "定休日", sub: null, pending: null };
/** ★2026-11-22（相談役 19:40 の 1-a）: 臨時休業の日のセル＝中央「休業」（定休日は「定休日」のまま） */
export const HOLIDAY_CELL_TEXT: CellText = { ...CLOSED_CELL_TEXT, center: "休業" };
export function cellTextOf(st: CellStat, closed = false, holiday = false): CellText {
  if (closed) return holiday ? HOLIDAY_CELL_TEXT : CLOSED_CELL_TEXT;
  const fill = fillOf(st.assigned, st.required);
  if (st.required <= 0) return { fill, center: "未設定", sub: null, pending: null };
  const pend = st.proposed + st.planned;
  const shortage = Math.max(0, st.required - st.assigned);
  return { fill, center: `${st.confirmed}/${st.required}`, sub: shortage > 0 ? `あと ${shortage} 名` : "充足", pending: pend > 0 ? `確認待ち ${pend}` : null };
}
/** ★裁定590 Q9（12/7 夜・R2a）: これから先の不足日の数え方＝今日から n 日（既定 14・今日を含む）のうち、必要人数があり配置が足りない日（定休日・臨時休業は呼び出し側の statOf が required 0 を返す） */
export const SHORT_DAYS_AHEAD = 14;
/** ★下書き 12/10（食い違い 197・相談役 12/10 の決め (B)）: 月の集計の不足日の札＝数える範囲（表示している月の今日以後）を名で示す。上の「これから 14 日の不足日」とは範囲が違う（数え方は変えない） */
export const SHORT_DAYS_MONTH_LABEL = "不足日（この月の今日以後）";
export function aheadDaysOf(today: string, n: number = SHORT_DAYS_AHEAD): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + i); out.push(d.toISOString().slice(0, 10)); }
  return out;
}
export function shortDaysAheadOf(today: string, statOf: (ymd: string) => CellStat, n: number = SHORT_DAYS_AHEAD): string[] {
  return aheadDaysOf(today, n).filter((ymd) => { const st = statOf(ymd); return st.required > 0 && st.assigned < st.required; });
}
/** 承認待ちの見出し＝「承認待ち 13 件（希望どおり 7・要調整 0・確認待ち 14）」・未処理 0 は「承認待ちなし（確認待ち 14 件）」（確認待ちも 0 なら「承認待ちなし」） */
// ★下書き 12/8（食い違い 220）: 未処理 0 でも確認待ちがあれば件数を言う（見出しのボタンは確認待ちだけでも押せる）
export function queueHeadTextOf(n: { pending: number; asIs: number; adjust: number; waiting: number }): string {
  return n.pending === 0 ? (n.waiting > 0 ? `承認待ちなし（確認待ち ${n.waiting} 件）` : "承認待ちなし") : `承認待ち ${n.pending} 件（希望どおり ${n.asIs}・要調整 ${n.adjust}・確認待ち ${n.waiting}）`;
}
/** 右端の合計＝「合計 27 件（未処理 13＋確認待ち 14）」 */
export const queueTotalTextOf = (pending: number, waiting: number): string => `合計 ${pending + waiting} 件（未処理 ${pending}＋確認待ち ${waiting}）`;

// ★便 4（相談役 12/22）: 月カレンダーのマスの見分け（monthCellOf・MONTH_LEGEND）は board-cell.ts の boardCellOf へ替えた
/** 月曜はじまりの月の升（前の空白を含む） */
export function mondayCalCellsOf(month: string, days: number): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}
