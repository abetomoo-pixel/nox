// ★AI の質問箱（AIQ 版 1・12/9）: 1 回の問いと答えの流れ（紙 1-3）。DB と外の AI は deps で受ける＝suite は偽物を渡す（f0 は外を呼ばない）。
//   順：長さ → 送る前の柵（外へ出さない・数えない）→ 回数を 1 つ取る（take）→ 記事を選ぶ → 外の AI（call）→ 答えを読む・消す → 記録（finish）→ 画面への返り。
//   記事が 1 本も当たらない時は外を呼ばずに「分かりません」（数えて記録する＝記事の足りない所が分かる）。
//   エラーでも回数は戻さない（決め Q7）。finish の失敗は答えに響かせない。
//   ★版 1e（相談役 12/10 19:20 の決め）: 柵は 1 店ごとに月 100 問（store_month）と続けて送りすぎ（too_fast）の 2 つ＋運営の側の全体の止め（all_month）。
//     DB の返りは month_left（この店の今月の残り）・断る時は today（日本の日付）＝画面の monthLeft・today（ask-text.ts の HelpAskAnswer）。
import type { HelpArticle } from "@/lib/nox/help/bundle";
import { helpAskLimitOf, type HelpAskAnswer, type HelpAskArticle, type HelpAskRole } from "@/lib/nox/help/ask-text";
import { helpAiParseOf, helpAiPickOf, helpAiPiiOf, helpAiPromptOf, helpAiQuestionOk, type HelpAiParsed, type HelpAiPrompt } from "./rules";

export type HelpAiTake = { ok: true; ticket: string; monthLeft: number } | { ok: false; reason: string; today: string };
export type HelpAiCallResult =
  | { ok: true; text: string; stop: string | null; tokensIn: number | null; tokensOut: number | null; geo: string | null }
  | { ok: false; err: "auth" | "rate" | "bad_request" | "server" | "timeout" | "network" | "other" };
export type HelpAiFinish = {
  ticket: string; status: "answered" | "unknown" | "out_of_scope" | "error"; question: string | null; answer: string | null;
  sentIds: number[]; usedIds: number[]; tokensIn: number | null; tokensOut: number | null; geo: string | null; ms: number | null; err: string | null;
};
export type HelpAiDeps = {
  take: () => Promise<HelpAiTake>;
  finish: (f: HelpAiFinish) => Promise<void>;
  call: (p: HelpAiPrompt) => Promise<HelpAiCallResult>;
  articles: readonly HelpArticle[];
  now: () => number;
};

/** RPC help_ai_take の返り（jsonb）→ HelpAiTake（形が違えば例外＝呼び手が「今は使えません」にする） */
export function helpAiTakeOf(data: unknown): HelpAiTake {
  if (typeof data !== "object" || data === null) throw new Error("bad take");
  const o = data as Record<string, unknown>;
  if (o.ok === true && typeof o.ticket === "string" && typeof o.month_left === "number") return { ok: true, ticket: o.ticket, monthLeft: Math.max(0, Math.floor(o.month_left)) };   // ★版 1e: DB の欄 month_left（この店の今月の残り）
  if (o.ok === false && typeof o.reason === "string") return { ok: false, reason: o.reason, today: typeof o.today === "string" ? o.today : "" };
  throw new Error("bad take");
}

const linksOf = (arts: readonly HelpArticle[], ids: readonly number[]): HelpAskArticle[] =>
  ids.map((id) => arts.find((a) => a.id === id)).filter((a): a is HelpArticle => !!a).map((a) => ({ id: a.id, 問い: a.問い }));

export async function helpAiAsk(qRaw: string, role: HelpAskRole, deps: HelpAiDeps): Promise<HelpAskAnswer> {
  const q = (qRaw ?? "").trim();
  if (!helpAiQuestionOk(q)) return { kind: "error" };
  if (helpAiPiiOf(q)) return { kind: "blocked_pii" };                 // 外へ出さない・数えない・記録しない
  let t: HelpAiTake;
  try { t = await deps.take(); } catch { return { kind: "error" }; }
  if (!t.ok) { const w = helpAskLimitOf(t.reason); return w ? { kind: "limit", which: w, today: t.today } : { kind: "error" }; }
  const ticket = t.ticket, monthLeft = t.monthLeft;
  const finish = async (f: Omit<HelpAiFinish, "ticket" | "question">) => { try { await deps.finish({ ticket, question: q, ...f }); } catch { /* 記録の失敗は答えに響かせない */ } };
  const picked = helpAiPickOf(deps.articles, q);
  if (picked.length === 0) {
    await finish({ status: "unknown", answer: null, sentIds: [], usedIds: [], tokensIn: null, tokensOut: null, geo: null, ms: null, err: null });
    return { kind: "unknown", articles: [], monthLeft };
  }
  const p = helpAiPromptOf(picked, q, role);
  const t0 = deps.now();
  let c: HelpAiCallResult;
  try { c = await deps.call(p); } catch { c = { ok: false, err: "other" }; }
  const ms = Math.max(0, Math.round(deps.now() - t0));
  if (!c.ok) {
    await finish({ status: "error", answer: null, sentIds: p.sentIds, usedIds: [], tokensIn: null, tokensOut: null, geo: null, ms, err: c.err });
    return { kind: "error", monthLeft };   // ★版 1b: 数えた後のエラーは減った数を返す（戻さない＝Q7）
  }
  const r: HelpAiParsed = c.stop === "refusal" ? { status: "unknown", answer: "", ids: [], why: "refusal" }
    : c.stop === "max_tokens" ? { status: "unknown", answer: "", ids: [], why: "max_tokens" }
    : helpAiParseOf(c.text, p.sentIds);
  await finish({ status: r.status, answer: r.status === "answered" ? r.answer : null, sentIds: p.sentIds, usedIds: r.ids, tokensIn: c.tokensIn, tokensOut: c.tokensOut, geo: c.geo, ms, err: r.why });
  const near = linksOf(deps.articles, (r.ids.length ? r.ids : p.sentIds).slice(0, 3));
  if (r.status === "answered") return { kind: "answered", text: r.answer, articles: linksOf(deps.articles, r.ids), monthLeft };
  if (r.status === "out_of_scope") return { kind: "out_of_scope", articles: near, monthLeft };
  return { kind: "unknown", articles: near, monthLeft };
}
