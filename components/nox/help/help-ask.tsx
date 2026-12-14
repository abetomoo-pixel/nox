"use client";
// ★AI の質問箱の画面（AIQ・相談役 12/10 18:15 の夜便・下書きの CC）: /help の探す欄の下（HelpIndex の askSlot）に載る部品。
//   土台：開発の CC の AIQ 版 1d の help-ask.tsx と直しの表（94809993…8008）・見本 v1c。ヘルプ版 2 の形（暗い大きな枠の中）にそろえた。
//   ★決め（Agoora 12/10）: 上限は 1 店ごとに月 100 問＝出す数は「この店の今月の残り」だけ・100 問に届いたら翌月の 1 日に戻る事を出す。
//   開いた時に GET /api/help/ask で状態だけを聞く（★返りの形は仮＝lib/nox/help/ask-text.ts）。
//   出さない時：ログインしていない・旗が下りている・店の端末など（hidden）・route がまだ無い（404）・返りが読めない時＝何も出さない（ヘルプ版 2 のままの見た目）。
//   注意の 2 か所は字の定数のまま・描く所だけ NoteParts で分ける（分け方の決まり_1210.md の 3 節の本文）。ボタンは中央。
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  HELP_ASK_BUSY, HELP_ASK_DEMO, HELP_ASK_MAX, HELP_ASK_NOTICE_ANSWER, HELP_ASK_NOTICE_INPUT, HELP_ASK_NOTICE_INPUT_CUTS, HELP_ASK_OUT_OF_SCOPE, HELP_ASK_PII, HELP_ASK_PLACEHOLDER, HELP_ASK_SEND,
  HELP_ASK_TITLE, HELP_ASK_TO_ARTICLES, HELP_ASK_TO_STORE, HELP_ASK_UNAVAILABLE, HELP_ASK_UNKNOWN,
  helpAskAnswerOf, helpAskLimitJa, helpAskMonthLeftJa, helpAskStatusOf, type HelpAskAnswer, type HelpAskArticle, type HelpAskStatus,
} from "@/lib/nox/help/ask-text";

export const HELP_ASK_CSS = `
.nox-help-ask { margin-top: 0; max-width: 760px; padding: 14px 16px 12px; border: 1px solid var(--line); border-radius: 12px; background: rgba(0,0,0,.28); box-sizing: border-box; }
.nox-help-ask h2 { margin: 0 0 8px; font-size: 15px; font-weight: 800; color: var(--champ); }
.nox-help-ask textarea { width: 100%; box-sizing: border-box; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: rgba(0,0,0,.2); color: var(--ink); font-size: 15px; line-height: 1.6; resize: vertical; }
.nox-help-ask textarea[aria-invalid="true"] { border-color: var(--danger); }
.nox-help-ask-notes { display: flex; flex-direction: column; gap: 2px; margin-top: 4px; font-size: 12px; color: var(--sub); line-height: 1.6; }
.nox-help-ask-count { align-self: flex-end; white-space: nowrap; }
.nox-help-ask-go { display: flex; flex-direction: column; align-items: center; gap: 4px; margin-top: 10px; }
.nox-help-ask-go button { min-height: 44px; padding: 0 28px; border-radius: 8px; border: 1px solid var(--primary-fill); background: var(--primary-fill); color: #fff; font-weight: 800; font-size: 14px; white-space: nowrap; cursor: pointer; }
.nox-help-ask-go button:disabled { opacity: 1; background: transparent; border-color: var(--line); color: var(--sub); cursor: default; }
.nox-help-ask-left { margin: 0; font-size: 12.5px; color: var(--sub); text-align: center; }
.nox-help-ask-ans { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }
.nox-help-ask-ans p { margin: 0; font-size: 14px; line-height: 1.8; }
.nox-help-ask-ans ul { margin: 2px 0 0; padding-left: 20px; font-size: 13.5px; line-height: 1.8; }
.nox-help-ask-small { margin: 8px 0 0 !important; font-size: 12px !important; color: var(--sub); }
.nox-help-ask-warn { color: var(--danger-ink) !important; font-weight: 700; }
.nox-help-ask-full { margin: 0; font-size: 14px; line-height: 1.8; }
`;

/** 分け方の決まり_1210.md の 3 節の本文（どの束でも同じ）: 決めの字を「。」「、」の後と名指しの切れ目でだけ折る。字は 1 本の定数のまま。分けた物は 1 つの span で包む */
function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] }) {
  const parts: string[] = []; let cur = "";
  for (const ch of text) { cur += ch; if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; } }
  if (cur) parts.push(cur);
  return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;
}

function Links({ arts, label }: { arts: HelpAskArticle[]; label: string }) {
  if (arts.length === 0) return null;
  return (
    <div data-help-ask-links={arts.length} style={{ marginTop: 8 }}>
      <p className="nox-help-ask-small" style={{ margin: "0 0 2px" }}>{label}</p>
      <ul>{arts.map((a) => <li key={a.id}><Link href={`/help/${a.id}`}>{a.問い}</Link></li>)}</ul>
    </div>
  );
}

/** initial＝見本・検査で状態を渡す時だけ（本物は渡さない＝GET で聞く） */
export default function HelpAsk({ initial = null }: { initial?: HelpAskStatus | null }) {
  const [st, setSt] = useState<HelpAskStatus | null>(initial);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [ans, setAns] = useState<HelpAskAnswer | null>(null);
  useEffect(() => {
    if (initial) return;
    let alive = true;
    (async () => {
      try {
        const r = await fetch("/api/help/ask", { cache: "no-store" });
        if (!r.ok) { if (alive) setSt({ kind: "hidden" }); return; }   // route がまだ無い（404）・柵の返り＝何も出さない
        const s = helpAskStatusOf(await r.json());
        if (alive) setSt(s ?? { kind: "hidden" });
      } catch { if (alive) setSt({ kind: "hidden" }); }
    })();
    return () => { alive = false; };
  }, [initial]);
  if (!st || st.kind === "signed_out" || st.kind === "hidden") return null;
  const head = <h2>{HELP_ASK_TITLE}</h2>;
  if (st.kind === "demo") return <section className="nox-help-ask" data-help-ask="demo"><style dangerouslySetInnerHTML={{ __html: HELP_ASK_CSS }} />{head}<p className="nox-help-ask-full">{HELP_ASK_DEMO}</p></section>;
  if (st.kind === "unavailable") return <section className="nox-help-ask" data-help-ask="unavailable"><style dangerouslySetInnerHTML={{ __html: HELP_ASK_CSS }} />{head}<p role="status" className="nox-help-ask-full">{HELP_ASK_UNAVAILABLE}{HELP_ASK_TO_ARTICLES}</p></section>;
  if (st.kind === "limit") return <section className="nox-help-ask" data-help-ask={`limit-${st.which}`}><style dangerouslySetInnerHTML={{ __html: HELP_ASK_CSS }} />{head}<p role="status" className="nox-help-ask-full" data-help-ask-full="1"><NoteParts text={helpAskLimitJa(st.which, st.today)} /></p></section>;
  const ready = st;
  const left = ans && "monthLeft" in ans && typeof ans.monthLeft === "number" ? ans.monthLeft : ready.monthLeft;
  const full = (ans?.kind === "limit" && ans.which === "store_month") || left <= 0;
  const len = [...q].length; const over = len > HELP_ASK_MAX;
  const can = !busy && q.trim().length > 0 && !over && !full;
  async function send() {
    if (!can) return;
    setBusy(true); setAns(null);
    try {
      const r = await fetch("/api/help/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: q.trim() }) });
      setAns(helpAskAnswerOf(await r.json()) ?? { kind: "error" });
    } catch { setAns({ kind: "error" }); }
    setBusy(false);
  }
  const contact = ready.role === "owner" || ready.role === "manager"
    ? <><Link href="/help?contact=1" data-help-ask-contact="ops">運営に問い合わせる</Link>{/* ★字の便 1（8 節の決め 5）: マスタへの直のリンクをやめ /help の問い合わせの窓へ */}（<Link href="/help/56" data-help-ask-contact-article="56">問い合わせのしかた</Link>）</>
    : <span data-help-ask-contact="store">{HELP_ASK_TO_STORE}</span>;
  return (
    <section className="nox-help-ask" data-help-ask="ready">
      <style dangerouslySetInnerHTML={{ __html: HELP_ASK_CSS }} />
      {head}
      {full ? (
        <p role="status" className="nox-help-ask-full" data-help-ask-full="1"><NoteParts text={helpAskLimitJa("store_month", ready.today)} /></p>
      ) : (<>
        <textarea value={q} onChange={(e) => setQ(e.target.value)} rows={3} placeholder={HELP_ASK_PLACEHOLDER} aria-label="AI に聞く問い" aria-invalid={over} disabled={busy} data-help-ask-input="1" />
        <div className="nox-help-ask-notes">
          <span data-help-ask-notice="input"><NoteParts text={HELP_ASK_NOTICE_INPUT} cuts={HELP_ASK_NOTICE_INPUT_CUTS} /></span>
          <span className="num nox-help-ask-count" data-help-ask-count="1" style={{ color: over ? "var(--danger-ink)" : undefined }}>{len}／{HELP_ASK_MAX}</span>
        </div>
        <div className="nox-help-ask-go">
          <button type="button" disabled={!can} onClick={() => void send()} data-help-ask-send="1">{busy ? HELP_ASK_BUSY : HELP_ASK_SEND}</button>
          <p className="num nox-help-ask-left" data-help-ask-left={left}>{helpAskMonthLeftJa(left, ready.monthMax)}</p>
        </div>
      </>)}
      {ans && ans.kind !== "limit" && (
        <div className="nox-help-ask-ans" data-help-ask-answer={ans.kind}>
          {ans.kind === "answered" && <><p style={{ whiteSpace: "pre-wrap" }} data-help-ask-body="1">{ans.text}</p><Links arts={ans.articles} label="答えの元の記事" /></>}
          {ans.kind === "unknown" && <><p role="status" style={{ fontWeight: 700 }}>{HELP_ASK_UNKNOWN}</p><Links arts={ans.articles} label="近い記事" /><p className="nox-help-ask-small">見つからない時：{contact}</p></>}
          {ans.kind === "out_of_scope" && <><p role="status" style={{ fontWeight: 700 }}>{HELP_ASK_OUT_OF_SCOPE}</p><Links arts={ans.articles} label="操作の記事" /></>}
          {ans.kind === "blocked_pii" && <p role="alert" className="nox-help-ask-warn" data-help-ask-pii="1">{HELP_ASK_PII}</p>}
          {ans.kind === "error" && <p role="status">{HELP_ASK_UNAVAILABLE}{HELP_ASK_TO_ARTICLES}</p>}
          {(ans.kind === "answered" || ans.kind === "unknown" || ans.kind === "out_of_scope") && <p className="nox-help-ask-small" data-help-ask-notice="answer"><NoteParts text={HELP_ASK_NOTICE_ANSWER} /></p>}
        </div>
      )}
    </section>
  );
}
