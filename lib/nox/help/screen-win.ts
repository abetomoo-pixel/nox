// ★ヘルプの窓 段 1（相談役 12/14 夜・当てる形_ヘルプの窓_段1_1214.md 2-2）: 画面のヘルプの窓の段の移り（純関数・DB を知らない）。
//   list（選ぶ 5 つ）→ answer（答え）→ 「解決した」→ done ／「解決しないので問い合わせる」→ inquiry。list から直に inquiry へも行ける。
//   戻るは積む形（inquiry → 来た段・answer → list）。done と list には戻るが無い。
export type HelpWinStep = "list" | "answer" | "inquiry" | "done";
export type HelpWinState = { stack: HelpWinStep[]; pick: string | null };
export type HelpWinAct = { t: "pick"; no: string } | { t: "solved" } | { t: "inquiry" } | { t: "back" };
export const HELP_WIN_START: HelpWinState = { stack: ["list"], pick: null };
/** ★ヘルプの窓 段 2（相談役 12/15 の決め 3）: 選ぶ物が 1 つだけの画面は一覧を出さず答えから始める（戻るは無い＝一覧が無い）。0 は入口を出さない＝ここへ来ない */
export function helpWinStartOf(picks: readonly { 問: string }[]): HelpWinState {
  return picks.length === 1 && /^NX-\d{4}$/.test(picks[0].問) ? { stack: ["answer"], pick: picks[0].問 } : HELP_WIN_START;
}
/** 戻るを出すか（積みが 2 段以上の時だけ・1 つだけの画面の答えの段には無い） */
export const helpWinBackOf = (s: HelpWinState): boolean => s.stack.length > 1 && helpWinStepOf(s) !== "done";
export const helpWinStepOf = (s: HelpWinState): HelpWinStep => s.stack[s.stack.length - 1] ?? "list";
export function helpWinNextOf(s: HelpWinState, a: HelpWinAct): HelpWinState {
  const now = helpWinStepOf(s);
  if (a.t === "pick") return now === "list" && /^NX-\d{4}$/.test(a.no) ? { stack: [...s.stack, "answer"], pick: a.no } : s;
  if (a.t === "solved") return now === "answer" ? { stack: ["done"], pick: s.pick } : s;
  if (a.t === "inquiry") return now === "answer" || now === "list" ? { stack: [...s.stack, "inquiry"], pick: now === "list" ? null : s.pick } : s;
  if (now === "done" || s.stack.length <= 1) return s;
  const stack = s.stack.slice(0, -1);
  return { stack, pick: helpWinStepOf({ stack, pick: null }) === "list" ? null : s.pick };
}
/** 段の見出し（menu＝メニューの名前・pick＝選んだ字）。★夜便 2 A-3: 答えの段の見出しは選んだ字（無い時だけ「質問の答え」） */
export function helpWinTitleOf(step: HelpWinStep, menu: string, pick: string | null = null): string {
  return step === "list" ? `${menu}の使い方・よくある質問` /* ★夜便の足し 3 の 4（相談役 12/17 18:22）: 前は「◯◯で分からない時」 */ : step === "answer" ? (pick || "質問の答え") : step === "inquiry" ? "問い合わせる" : "解決しました";
}
export const HELP_WIN_SOLVED = "解決した";
export const HELP_WIN_NOT_SOLVED = "解決しないので問い合わせる";
/** ★夜便 4（相談役 12/14 夜・絵の結果）: 答えを読めなかった時は「解決した」を出さず、「もう一度読む」と「問い合わせる」だけ */
export const HELP_WIN_RETRY = "もう一度読む";
export const HELP_WIN_INQUIRY = "問い合わせる";
export type HelpWinFootBtn = "solved" | "notsolved" | "retry" | "inquiry";
/** 答えの段の下のボタン（読んでいる間は問い合わせだけ・読めなかった時は もう一度読む＋問い合わせる・読めた時だけ 解決した） */
export function helpWinFootOf(got: "loading" | "err" | "ok"): HelpWinFootBtn[] {
  return got === "ok" ? ["solved", "notsolved"] : got === "err" ? ["retry", "inquiry"] : ["inquiry"];
}
/** 記録の段（ボタンから）。「解決した」は読めた時だけ answer_ok・読めなかった時の問い合わせは answer_ng ではなく inquiry_open */
export function helpWinFootEventOf(btn: HelpWinFootBtn, got: "loading" | "err" | "ok"): HelpEventStep | null {
  if (btn === "solved") return got === "ok" ? "answer_ok" : null;
  if (btn === "notsolved") return got === "ok" ? "answer_ng" : "inquiry_open";
  if (btn === "inquiry") return "inquiry_open";
  return null;
}
export const HELP_WIN_NONE = "どれにも当たらない時は問い合わせる";
export const HELP_WIN_DONE_TEXT = "ありがとうございました。";
export const HELP_WIN_CLOSE = "閉じる";
/** 問い合わせの添え行に足す 1 行（選んだ困りごと） */
export const helpPickLineOf = (pick: { 字: string; 問: string } | null): string => pick ? `選んだ困りごと：${pick.字}（${pick.問}）` : "選んだ困りごと：なし";
/** 記録の段（help_events の step と同じ字） */
export type HelpEventStep = "open" | "pick" | "answer_ok" | "answer_ng" | "answer_err" | "inquiry_open" | "inquiry_sent" | "close";
/** ★夜便 4: answer_err＝答えを読めなかった印（読めなかった時に 1 回・もう一度読んでも読めなかった時にまた 1 回） */
export const HELP_EVENT_STEPS: readonly HelpEventStep[] = ["open", "pick", "answer_ok", "answer_ng", "answer_err", "inquiry_open", "inquiry_sent", "close"];
/** 記録に送る画面の道（店の中の道の形だけ・120 字まで・合わない時は null＝送らない） */
export function helpEventScreenOf(from: string | null): string | null {
  if (!from || from.length > 120) return null;
  return /^\/[A-Za-z0-9_\/-]*(\?[A-Za-z0-9_=&-]*)?$/.test(from) ? from : null;
}
