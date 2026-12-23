// ★裁定274（R15・2026-09-18）: シフト画面のタブ＝5→3（今日／作る／確定）。
//   旧キー（today／queue／calendar／roster）は**内部識別子として据え置き**＝shift-board の state・setTab の呼び出し・
//   各パネルの分岐・深リンク（他タブからの setTab("queue") 等）は 1 文字も変えない。3 タブは旧キーの上に被せる「見え方」だけ。
// ★裁定406（2026-10-22・便 SH-UI-b）: 上段＝今日／シフト作成／確定シフト。旧 calendar（仮シフト）は配置の中に収まる（深リンク setTab("calendar") は配置として描く）。
// ★裁定589（12/7 夜・R2a）: 「① 期間を作る」（build）と「④ 公開シフト」（publish）を外した＝期間と公開の段が無い。シフト作成は 2 段＝① 提出一覧（submit）② シフト配置（queue）。
//   URL の step も 2 段で数え直す（古いリンクの step=3・4 は ② シフト配置に寄せる＝tabOfStep が 2 で頭打ち）。
export type ShiftTab = "today" | "queue" | "calendar" | "roster" | "submit";
// ★シフトの便 3（相談役 12/21 夜の 3・紙 A-3）: タブを 1 列［今日｜提出一覧｜シフト作成｜確定シフト］に。金の「① 提出一覧／② シフト配置」の段は外した。
//   提出一覧＝内部キー submit（承認待ちの一覧もここ）・シフト作成＝queue（旧 calendar も）。店が決める店（storeDecides）は提出一覧のタブを出さない＝3 タブ。
//   古いリンク（?tab=make&step=1・?at=wait → 提出一覧／?tab=make&step=2・?at=short・?step=mark → シフト作成）は tabFromSearch で読み替える。
// ★上の段の便（相談役 12/23 午後・見本 NOX-calendar）: タブは 3 つ［今日｜シフト作成｜確定シフト］。「提出一覧」のタブは無くし、
//   内部キー submit は「シフト作成」の中の画面「希望の一覧」（［希望の一覧を見る（N件）］から移り「← 戻る」で帰る）。URL の ?tab=submit と古いリンクは切らない。
export type ShiftView = "today" | "make" | "fixed";
/** 内部キー submit の画面の名 */
export const WISH_LIST_TITLE = "希望の一覧";

/** 3 タブ（表示順） */
export const SHIFT_VIEWS: ReadonlyArray<readonly [ShiftView, string]> = [
  ["today", "今日"],
  ["make", "シフト作成"],
  ["fixed", "確定シフト"],
] as const;
/** 各タブを押した時のキー（どれも 1 つ・希望の一覧（submit）はタブからは開かない） */
export const VIEW_TABS: Record<ShiftView, ReadonlyArray<readonly [ShiftTab, string]>> = {
  today: [["today", "今日"]],
  make: [["queue", "シフト作成"]],
  fixed: [["roster", "確定シフト"]],
};

/** ★便 D M-96（2026-11-05）: 店設定 shift_request_mode='store' の店＝提出一覧を出さない。★シフトの便 3: 手順の段は無くなった（古い呼び先のために形だけ残す＝提出一覧とシフト作成の 2 つ） */
export function makeStepsOf(storeDecides: boolean): ReadonlyArray<readonly [ShiftTab, string]> {
  const steps: ReadonlyArray<readonly [ShiftTab, string]> = [["submit", WISH_LIST_TITLE], ["queue", "シフト作成"]];
  return storeDecides ? steps.filter(([k]) => k === "queue") : steps;
}

/** 内部キー（深リンク・state の写像元＝1 本も落とさない） */
export const LEGACY_SHIFT_TABS: ReadonlyArray<ShiftTab> = ["today", "queue", "calendar", "roster", "submit"];

/** 旧キー → 3 タブ */
export function viewOfTab(tab: ShiftTab): ShiftView {
  if (tab === "today") return "today";
  if (tab === "roster") return "fixed";
  return "make"; // 希望の一覧（submit）もシフト作成の中
}

/** 3 タブを押したときのキー＝現在のキーがそのタブの中なら据え置き・外なら先頭（シフト作成→提出一覧／確定シフト→roster） */
export function tabOfView(view: ShiftView, current?: ShiftTab): ShiftTab {
  const tabs = VIEW_TABS[view];
  const cur = current === "calendar" ? "queue" : current; // 旧 calendar は配置の中
  if (cur && tabs.some(([k]) => k === cur)) return cur;
  return tabs[0][0];
}

/** 古いリンクの手順の番号（1＝提出一覧・2＝シフト作成）。★シフトの便 3: URL には書かない（読み替えだけに使う） */
export function stepOfTab(tab: ShiftTab): 1 | 2 | null {
  const t = tab === "calendar" ? "queue" : tab;
  return t === "submit" ? 1 : t === "queue" ? 2 : null;
}
/** 古いリンクの step → 内部キー（1＝提出一覧・2 より大きい数・mark・不明＝シフト作成。前は 1 と不明が提出一覧） */
export function tabOfStep(step: number | string | null | undefined): ShiftTab {
  return Number(step) === 1 ? "submit" : "queue";
}
/** URL（/shift?tab=make&step=2&ym=YYYY-MM）→ 内部キー。tab が無い・不明は today。
 *  ★シフトの便 3: ?at=wait＝提出一覧（承認待ちの一覧）・?at=short＝シフト作成・?tab=submit＝提出一覧 */
export function tabFromSearch(search: string): ShiftTab {
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const v = sp.get("tab");
  if (v === "make") { const at = sp.get("at"); if (at === "wait") return "submit"; if (at === "short") return "queue"; return sp.get("step") ? tabOfStep(sp.get("step")) : "queue"; }
  if (v === "submit") return "submit";
  if (v === "fixed") return "roster";
  return "today";
}
/** 内部キー → URL のクエリ（他のクエリは保持・ym 等）。古い period は消す（期間が無い） */
export function searchOfTab(search: string, tab: ShiftTab): string {
  const sp = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  sp.set("tab", tab === "submit" ? "submit" : viewOfTab(tab)); // 希望の一覧は自分の道（読み直し・ブラウザの「戻る」で同じ画面）
  sp.delete("step"); // ★シフトの便 3: 手順の段が無い＝step は書かない（古いリンクは読み替えるだけ）
  sp.delete("period");
  const s = sp.toString();
  return s ? `?${s}` : "";
}
