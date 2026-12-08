// ★裁定274（R15・2026-09-18）: シフト画面のタブ＝5→3（今日／作る／確定）。
//   旧キー（today／queue／calendar／roster）は**内部識別子として据え置き**＝shift-board の state・setTab の呼び出し・
//   各パネルの分岐・深リンク（他タブからの setTab("queue") 等）は 1 文字も変えない。3 タブは旧キーの上に被せる「見え方」だけ。
// ★裁定406（2026-10-22・便 SH-UI-b）: 上段＝今日／シフト作成／確定シフト。旧 calendar（仮シフト）は配置の中に収まる（深リンク setTab("calendar") は配置として描く）。
// ★裁定589（12/7 夜・R2a）: 「① 期間を作る」（build）と「④ 公開シフト」（publish）を外した＝期間と公開の段が無い。シフト作成は 2 段＝① 提出一覧（submit）② シフト配置（queue）。
//   URL の step も 2 段で数え直す（古いリンクの step=3・4 は ② シフト配置に寄せる＝tabOfStep が 2 で頭打ち）。
export type ShiftTab = "today" | "queue" | "calendar" | "roster" | "submit";
export type ShiftView = "today" | "make" | "fixed";

/** 3 タブ（表示順）＝裁定406 の語 */
export const SHIFT_VIEWS: ReadonlyArray<readonly [ShiftView, string]> = [
  ["today", "今日"],
  ["make", "シフト作成"],
  ["fixed", "確定シフト"],
] as const;

/** 各タブの中の段。today・fixed は 1 択（手順を出さない）。make＝2 手順（番号つき） */
export const VIEW_TABS: Record<ShiftView, ReadonlyArray<readonly [ShiftTab, string]>> = {
  today: [["today", "今日"]],
  make: [["submit", "提出一覧"], ["queue", "シフト配置"]],
  fixed: [["roster", "確定シフト"]],
};

/** ★便 D M-96（2026-11-05）: 店設定 shift_request_mode='store'（店が決めて本人に通知）の店＝提出一覧を出さない（シフト配置の 1 段だけ＝手順の段の列は出さない） */
export function makeStepsOf(storeDecides: boolean): ReadonlyArray<readonly [ShiftTab, string]> {
  return storeDecides ? VIEW_TABS.make.filter(([k]) => k === "queue") : VIEW_TABS.make;
}

/** 内部キー（深リンク・state の写像元＝1 本も落とさない） */
export const LEGACY_SHIFT_TABS: ReadonlyArray<ShiftTab> = ["today", "queue", "calendar", "roster", "submit"];

/** 旧キー → 3 タブ */
export function viewOfTab(tab: ShiftTab): ShiftView {
  if (tab === "today") return "today";
  if (tab === "roster") return "fixed";
  return "make";
}

/** 3 タブを押したときのキー＝現在のキーがそのタブの中なら据え置き・外なら先頭（シフト作成→提出一覧／確定シフト→roster） */
export function tabOfView(view: ShiftView, current?: ShiftTab): ShiftTab {
  const tabs = VIEW_TABS[view];
  const cur = current === "calendar" ? "queue" : current; // 旧 calendar は配置の中
  if (cur && tabs.some(([k]) => k === cur)) return cur;
  return tabs[0][0];
}

/** 手順の番号（1〜2）。make 以外・未知は null。旧 calendar＝配置 */
export function stepOfTab(tab: ShiftTab): 1 | 2 | null {
  const t = tab === "calendar" ? "queue" : tab;
  const i = VIEW_TABS.make.findIndex(([k]) => k === t);
  return i < 0 ? null : ((i + 1) as 1 | 2);
}
export function tabOfStep(step: number | string | null | undefined): ShiftTab {
  const n = Number(step);
  return VIEW_TABS.make[Math.min(VIEW_TABS.make.length, Math.max(1, Number.isInteger(n) ? n : 1)) - 1][0];
}
/** URL（/shift?tab=make&step=2&ym=YYYY-MM）→ 内部キー。tab が無い・不明は today */
export function tabFromSearch(search: string): ShiftTab {
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const v = sp.get("tab");
  if (v === "make") return tabOfStep(sp.get("step"));
  if (v === "fixed") return "roster";
  return "today";
}
/** 内部キー → URL のクエリ（他のクエリは保持・ym 等）。古い period は消す（期間が無い） */
export function searchOfTab(search: string, tab: ShiftTab): string {
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const view = viewOfTab(tab);
  sp.set("tab", view);
  const step = stepOfTab(tab);
  if (view === "make" && step) sp.set("step", String(step)); else sp.delete("step");
  sp.delete("period");
  const s = sp.toString();
  return s ? `?${s}` : "";
}
