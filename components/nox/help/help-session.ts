"use client";
// ★ヘルプの答えの窓（相談役 12/11 14:20・下書き・門 6）: ヘルプのページ（静的）から、ログインの有無・役・今の店を聞く（GET /api/help/head）と、
//   問い合わせを送る（POST /api/inquiry＝今の「運営への問い合わせ」と同じ道・種類は「質問」）。窓（help-search.tsx）は通信を持たない＝ここだけが聞く・送る。
//   読めない時は「ログインしていない」と同じ扱い（窓は壊れない・送るボタンの代わりに案内）。
//   ★14:55 の決め 1（2 段）・15:05: 答えの中身は窓を開いた時に、その問の分け方の塊 GET /help/qa/<塊>（build の時に作った静的な JSON）を読む＝ここだけが読む（塊 1 つに 1 回・失敗は次に読み直す）。
import { useCallback, useState } from "react";
import { HELP_SCREEN_QA_URL } from "@/lib/nox/help/entry";
import { HELP_QA_CHUNK_RE, HELP_QA_KEY_RE, HELP_QA_LIST_URL, helpInquirySubjectOf, helpQaAnswerParseOf, helpQaChunkUrlOf, helpQaLiteListParseOf, type HelpQaAnswer, type HelpQaLite } from "@/lib/nox/help/qa";

export type HelpSession = { head: "login" | "back" | "none"; role: string | null; storeId: string | null; plan?: string | null };
export const HELP_SESSION_NONE: HelpSession = { head: "login", role: null, storeId: null, plan: null };
const isHead = (v: unknown): v is HelpSession["head"] => v === "login" || v === "back" || v === "none";

/** 窓を開いた時に 1 回だけ聞く（ページを開いただけでは聞かない） */
export function useHelpSession(): [HelpSession | null, () => void] {
  const [s, setS] = useState<HelpSession | null>(null);
  const load = useCallback(() => {
    if (s) return;
    (async () => {
      try {
        const j = (await (await fetch("/api/help/head", { cache: "no-store" })).json()) as Record<string, unknown>;
        setS({ head: isHead(j.head) ? j.head : "login", role: typeof j.role === "string" ? j.role : null, storeId: typeof j.storeId === "string" ? j.storeId : null, plan: typeof j.plan === "string" ? j.plan : null });
      } catch { setS(HELP_SESSION_NONE); }
    })();
  }, [s]);
  return [s, load];
}

/** 送る（種類＝質問・件名は 60 字まで・内容は 2000 字まで＝今の決まり）。返り＝送れた番号か、画面に出す字 */
export async function sendHelpInquiry(session: HelpSession, x: Pick<HelpQaLite, "番号" | "質問"> | null, body: string): Promise<{ ok: true; id: string } | { ok: false; text: string }> {
  if (!session.storeId) return { ok: false, text: "店が分からないため送れません。文をコピーして「運営への問い合わせ」に貼ってください。" };
  try {
    const r = await fetch("/api/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "question", storeId: session.storeId, idemKey: crypto.randomUUID(), subject: helpInquirySubjectOf(x), body: body.slice(0, 2000) }) });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; id?: unknown; error?: unknown };
    if (r.ok && j.ok && typeof j.id === "string") return { ok: true, id: j.id };
    if (r.status === 404) return { ok: false, text: "今は送れません。文をコピーして、あとで送ってください。" };
    return { ok: false, text: typeof j.error === "string" ? j.error : "送れませんでした。文をコピーして、あとで送ってください。" };
  } catch { return { ok: false, text: "送れませんでした。文をコピーして、あとで送ってください。" }; }
}

let listOnce: Promise<HelpQaLite[] | null> | null = null;
/** 記事のページの探す欄：軽い一覧（/help/qa-list・静的な JSON）を初めて触れた時に 1 回だけ読む（記事のページの HTML に一覧を入れない・失敗は次に読み直す） */
export function fetchHelpQaList(): Promise<HelpQaLite[] | null> {
  if (!listOnce) listOnce = fetch(HELP_QA_LIST_URL).then((r) => (r.ok ? r.json() : null)).then(helpQaLiteListParseOf).catch(() => null).then((l) => { if (!l) listOnce = null; return l; });
  return listOnce;
}

const chunkOnce = new Map<string, Promise<Record<string, unknown> | null>>();
/** 答えを読む（その問の分け方の塊を 1 つ・塊はページの中で使い回す・形の違う鍵と塊は読まない・読めない時は null） */
export function fetchHelpAnswer(x: Pick<HelpQaLite, "鍵" | "塊">): Promise<HelpQaAnswer | null> {
  if (!HELP_QA_KEY_RE.test(x.鍵) || !HELP_QA_CHUNK_RE.test(x.塊)) return Promise.resolve(null);
  let p = chunkOnce.get(x.塊);
  if (!p) {
    p = fetch(helpQaChunkUrlOf(x.塊)).then((r) => (r.ok ? r.json() : null)).then((j) => (j && typeof j === "object" && !Array.isArray(j) ? (j as Record<string, unknown>) : null)).catch(() => null)
      .then((c) => { if (!c) chunkOnce.delete(x.塊); return c; });
    chunkOnce.set(x.塊, p);
  }
  return p.then((c) => (c ? helpQaAnswerParseOf(c[x.鍵], x.鍵) : null));
}

let screenQaOnce: Promise<unknown> | null = null;
/** ★字の便 1（7-6）: /help の頭の「この画面の質問」の表（/help/screen-qa・静的な JSON）を 1 回だけ読む（失敗は null＝節を出さない・次に読み直す） */
export function fetchHelpScreenQa(): Promise<unknown> {
  if (!screenQaOnce) screenQaOnce = fetch(HELP_SCREEN_QA_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { if (j === null) screenQaOnce = null; return j; });
  return screenQaOnce;
}
