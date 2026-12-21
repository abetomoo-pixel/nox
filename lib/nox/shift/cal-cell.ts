// ★便 SH-UI-c2 C2-19（2026-10-23・B2-1 を上書き）: シフト月カレンダーの日セルの表現（純関数・DB を知らない）。③④・確定シフトタブで共通。
//   ①地色＝充足状況だけ（充足＝緑／やや不足（−1）＝黄／不足（−2 以上）＝赤／未設定＝灰・暗めの地で文字が読める）
//   ②右上バッジ＝進行状況（作成中＝ティール／募集中＝青／配置中＝シアン／公開済み＝明緑／期間なし＝灰）
//   ③中央＝「確定/必要」と「あと N 名」（充足なら「充足」・未設定なら「未設定」のみ）。確認待ち（調整中）の人数は「3/4（確認待ち 1）」の小字
//   ④「手修正」「手3」「●＝確定 ◐＝確認待ち」「枠色は自動／手修正」は出さない（自動配置は無い）
//   ⑥不足日＝期間のある日だけ数える。色は CSS 変数（globals.css --cal-*／--stg-*）＝E-23 追補1 のコントラスト 3 以上。
// ★裁定589・590 Q9（12/7 夜・R2a）: ②右上バッジ（期間の進行）と凡例の進行状況（STAGE_WORD・LEGEND_STAGE）・期間のある日の不足日（shortDaysInPeriodsOf）・④の見出し（periodMonthLabelOf）・③の上段（noPlacingTextOf）は外した＝期間が無い。
//   不足日は「これから 14 日」（shortDaysAheadOf）＝地色（充足）はそのまま。

import { fitWordOf, type FitWord } from "@/lib/nox/shift/fit-word";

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

// ═══ ★シフトの便 3（相談役 12/21 夜の 2・紙 A-2／D-1）: シフト作成の月カレンダーの新しい日のセル（月曜はじまり・地色で塗らない・札で示す） ═══
//   状態の札＝確定（全員確定）／一部確定（確定と下書きがまざる）／下書き（全員下書き）／未定（だれも入っていない）。人数＝下書きも入れた数（前のセルは確定だけ）。
//   足り具合の札＝fit-word.ts の言葉（OK・多い +N・不足 あと N）。未定の日で必要がある日は「不足 あと N」も出す。過ぎた日は足り具合を出さない（灰）。
//   前のセル（cellTextOf・CalCell）は「配置を組む」（出さない旗の後ろ）が使うので残す。
export type MonthCellState = "fixed" | "mixed" | "draft" | "undecided";
export const MONTH_STATE_WORD: Readonly<Record<MonthCellState, string>> = { fixed: "確定", mixed: "一部確定", draft: "下書き", undecided: "未定" };
export type MonthCellView = { state: MonthCellState; stateWord: string; count: number; fit: FitWord | null; /** ★v7b の決め 1: 過ぎた日の 0 人は札を出さない */ showState: boolean };
/** total＝その日の人数（下書き・確認待ち・確定）・confirmed＝確定の人数・required＝必要（帯の一番多い数・0＝決めていない） */
export function monthCellOf(total: number, confirmed: number, required: number, past: boolean): MonthCellView {
  const state: MonthCellState = total <= 0 ? "undecided" : confirmed >= total ? "fixed" : confirmed > 0 ? "mixed" : "draft";
  let fit: FitWord | null = null;
  if (!past) {
    const f = fitWordOf(total, required > 0 ? required : null);
    // ★v7b の決め 2・3（相談役 12/21 夜の 2）: 足りない日は数の下に赤の字「あと N人」（390 は「あと N」）・枠なし。OK・多い +N はそのまま字だけ
    const left = f.kind === "undecided" || f.kind === "short" ? f.left : 0;
    fit = f.kind === "none" ? null : left > 0 ? { kind: "short", text: `あと ${left}人`, narrow: `あと ${left}`, left } : f.kind === "undecided" ? null : f;
  }
  return { state, stateWord: MONTH_STATE_WORD[state], count: total, fit, showState: !(total <= 0 && (past || required <= 0)) }; /* ★v7b の決め 1・13: 過ぎた 0 人の日と、必要の無い 0 人の日は札を出さない */
}
/** 凡例 7 つ（v7 の月の表の 7 つを決めの言葉に替えた） */
export const MONTH_LEGEND: ReadonlyArray<readonly [string, string]> = [["undecided", "未定（0人）"] /* ★v7b の決め 12 */, ["draft", "下書き・一部確定"], ["fixed", "確定"], ["past", "過去日"], ["closed", "定休日"], ["today", "今日"], ["short", "不足"]];
/** 月曜はじまりの月の升（前の空白を含む） */
export function mondayCalCellsOf(month: string, days: number): (string | null)[] {
  const [y, m] = month.split("-").map(Number);
  const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  return [...Array.from({ length: lead }, () => null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)];
}
