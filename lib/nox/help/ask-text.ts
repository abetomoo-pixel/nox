// ★AI の質問箱の画面（AIQ・相談役 12/10 18:15 の夜便・下書きの CC）: 質問箱の字と形の 1 か所（画面・route・検査はここを読む）。
//   土台：開発の CC の AIQ 版 1d（docs/tmp/plan_1203/AIQ/night_1210/v1d_1210/client_aiq_v1d.patch の lib/nox/help/ask-text.ts）と、直しの表（94809993…8008）。
//   ★決め（Agoora 12/10）: 上限は「1 店ごとに月 100 問」。画面に出す数は「その店の今月の残り」だけ（1 人 1 日・1 店 1 日の数は出さない）。
//   注意の 2 か所（HELP_ASK_NOTICE_INPUT・HELP_ASK_NOTICE_ANSWER）は Agoora 12/9 OK の字＝1 字も変えない（描く所だけ NoteParts で分ける＝分け方の決まり_1210.md）。
//   字の中に、料金の額・AI の会社の名前・送った字の保持の日数を書かない（決めが要る物＝README）。
//   この file は DB も外の AI も知らない（client からも server からも読む）。値の名前と形（HelpAskStatus・HelpAskAnswer）は「仮」＝DB の側（0308）と route は開発の CC。

/** 入力欄の下の注意（Agoora 12/9 OK・1 字も変えない） */
export const HELP_ASK_NOTICE_INPUT = "お客様やキャストの名前・電話番号・メールアドレスは入れないでください。";
/** 答えの下の注意（Agoora 12/9 OK・1 字も変えない） */
export const HELP_ASK_NOTICE_ANSWER = "AI による答えです。間違うことがあります。元の記事で確かめてください。";
/** 入力欄の下の注意を折ってよい名指しの切れ目（分け方の決まり_1210.md 2 節の 3） */
export const HELP_ASK_NOTICE_INPUT_CUTS: readonly string[] = ["お客様やキャストの名前・電話番号・メールアドレスは"];

/** 1 回の問いの長さ（字） */
export const HELP_ASK_MAX = 200;
/** ★1 店ごとの 1 か月の問いの数（決め Agoora 12/10）。DB の側（0308）の上限と同じ値にする（開発の CC） */
export const HELP_ASK_STORE_MONTH = 100;

export const HELP_ASK_TITLE = "AI に聞く";
export const HELP_ASK_PLACEHOLDER = "困っていることを、ふだんの言葉で（例 延長を取り消したい）";
export const HELP_ASK_SEND = "聞く";
export const HELP_ASK_BUSY = "考えています…";
export const HELP_ASK_UNKNOWN = "分かりません。記事に書いていない事です。";
export const HELP_ASK_OUT_OF_SCOPE = "お金・税・労務の判断はお答えできません。税理士・社会保険労務士にご相談ください。NOX の操作は記事をご覧ください。";
export const HELP_ASK_PII = "個人の情報（電話番号・メール・長い番号）は入れないでください。消してからもう一度どうぞ。";
export const HELP_ASK_UNAVAILABLE = "今は使えません。";
export const HELP_ASK_TO_ARTICLES = "記事から探してください。";
export const HELP_ASK_DEMO = "デモでは AI の質問箱は使えません。記事から探してください。";
export const HELP_ASK_TO_STORE = "店長かオーナーに聞いてください。";
export const HELP_ASK_RAPID = "少し待ってからどうぞ。";

/** "YYYY-MM-DD"（日本の日付）→ 翌月の 1 日の字（例 2026-12-10 → 「1 月 1 日」）。読めない字は「翌月の 1 日」 */
export function helpAskNextMonthJa(todayJst: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-\d{2}$/.exec(todayJst ?? "");
  if (!m) return "翌月の 1 日";
  const mon = Number(m[2]);
  if (mon < 1 || mon > 12) return "翌月の 1 日";
  return `${mon === 12 ? 1 : mon + 1} 月 1 日`;
}
/** 今月の残りの数の 1 行（例「この店の今月の残り あと 37 問（月 100 問まで）」） */
export const helpAskMonthLeftJa = (left: number, max: number = HELP_ASK_STORE_MONTH): string => `この店の今月の残り あと ${Math.max(0, Math.floor(left))} 問（月 ${max} 問まで）`;
/** 100 問に届いた時の字（翌月の 1 日に戻る事） */
export const helpAskMonthFullJa = (todayJst: string | null | undefined, max: number = HELP_ASK_STORE_MONTH): string =>
  `この店は今月の ${max} 問を使い切りました。${helpAskNextMonthJa(todayJst)}に、また使えるようになります。${HELP_ASK_TO_ARTICLES}`;

/** 回数の柵（仮）：store_month＝1 店の今月の上限・global＝全体の止め（運営の側）・rapid＝続けて送りすぎ */
export type HelpAskLimit = "store_month" | "global" | "rapid";
export const helpAskLimitJa = (w: HelpAskLimit, todayJst?: string | null): string =>
  w === "store_month" ? helpAskMonthFullJa(todayJst) : w === "global" ? `${HELP_ASK_UNAVAILABLE}${HELP_ASK_TO_ARTICLES}` : HELP_ASK_RAPID;

export type HelpAskRole = "owner" | "manager" | "staff" | "cast";
/** 役の字 → 役（route が読む・AIQ 版 1d と同じ） */
export const helpAskRoleOf = (v: unknown): HelpAskRole | null => (v === "owner" || v === "manager" || v === "staff" || v === "cast" ? v : null);
/** ★仮：DB（0308）の理由の名 → 画面の柵の名（AIQ 版 1d と同じ名前の関数・route と lib/nox/help-ai/flow.ts が読む）。
 *  1 人ごと・1 店ごとの 1 日の数の字は持たない（決めは 1 店ごとに月 100 問だけ・1 日の柵は DB から外す＝相談役 12/10 19:20）＝null */
export const helpAskLimitOf = (dbReason: unknown): HelpAskLimit | null =>
  dbReason === "store_month" ? "store_month" : dbReason === "all_month" ? "global" : dbReason === "too_fast" ? "rapid" : null;

/** 状態（GET /api/help/ask の返り）＝★仮（開発の CC が route と 0308 に合わせて決める・README 5 節） */
export type HelpAskStatus =
  | { kind: "signed_out" }                                       // ログインしていない＝入口を出さない
  | { kind: "hidden" }                                           // 旗が下りている・店の端末・役の無い人・運営者＝何も出さない
  | { kind: "demo" }                                             // デモの会社
  | { kind: "unavailable" }                                      // 鍵・mig が無い・パスワードの変更が先・DB の返りが読めない
  | { kind: "limit"; which: HelpAskLimit; today: string }        // 使い切った（today＝日本の日付 "YYYY-MM-DD"・翌月の 1 日の字に使う）
  | { kind: "ready"; monthLeft: number; monthMax: number; today: string; role: HelpAskRole };
export type HelpAskArticle = { id: number; 問い: string };
/** 答え（POST /api/help/ask の返り）＝★仮。monthLeft＝この問いの分を引いた後の、この店の今月の残り */
export type HelpAskAnswer =
  | { kind: "answered"; text: string; articles: HelpAskArticle[]; monthLeft: number }
  | { kind: "unknown"; articles: HelpAskArticle[]; monthLeft: number }
  | { kind: "out_of_scope"; articles: HelpAskArticle[]; monthLeft: number }
  | { kind: "blocked_pii" }
  | { kind: "limit"; which: HelpAskLimit; today: string }
  | { kind: "error"; monthLeft?: number };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** 返りの形を確かめる（壊れた返りは null＝画面は何も出さないか「今は使えません」） */
export function helpAskStatusOf(v: unknown): HelpAskStatus | null {
  const o = v as Record<string, unknown> | null; const k = o?.kind;
  if (k === "signed_out" || k === "hidden" || k === "demo" || k === "unavailable") return { kind: k };
  if (k === "limit" && (o!.which === "store_month" || o!.which === "global" || o!.which === "rapid")) return { kind: "limit", which: o!.which, today: typeof o!.today === "string" ? o!.today : "" };
  if (k === "ready" && isNum(o!.monthLeft) && isNum(o!.monthMax) && (o!.role === "owner" || o!.role === "manager" || o!.role === "staff" || o!.role === "cast"))
    return { kind: "ready", monthLeft: Math.max(0, Math.floor(o!.monthLeft)), monthMax: Math.floor(o!.monthMax), today: typeof o!.today === "string" ? o!.today : "", role: o!.role };
  return null;
}
export function helpAskAnswerOf(v: unknown): HelpAskAnswer | null {
  const o = v as Record<string, unknown> | null; const k = o?.kind;
  const arts = (x: unknown): HelpAskArticle[] => (Array.isArray(x) ? x.filter((a): a is HelpAskArticle => !!a && Number.isInteger((a as HelpAskArticle).id) && typeof (a as HelpAskArticle).問い === "string") : []);
  if ((k === "answered" || k === "unknown" || k === "out_of_scope") && isNum(o!.monthLeft)) {
    if (k === "answered") return typeof o!.text === "string" ? { kind: k, text: o!.text, articles: arts(o!.articles), monthLeft: o!.monthLeft } : null;
    return { kind: k, articles: arts(o!.articles), monthLeft: o!.monthLeft };
  }
  if (k === "blocked_pii") return { kind: k };
  if (k === "limit") { const s = helpAskStatusOf(v); return s && s.kind === "limit" ? s : null; }
  if (k === "error") return isNum(o!.monthLeft) ? { kind: k, monthLeft: o!.monthLeft } : { kind: k };
  return null;
}
