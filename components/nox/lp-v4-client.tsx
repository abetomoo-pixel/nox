"use client";

// ★LP v4（2026-11-04 夜の自走便 4・docs/handoff/lp/NOX-LP.html の反映）: /lp の動く部分だけ＝操作画面の拡大（dialog）と問い合わせフォームのプレビュー（送信・保存しない＝HTML どおり）。
//   page.tsx は force-static のまま（"use client" はこのファイルだけ）。
// ★#93（裁定515-1・11/27 Agoora の決め）: 確認の段の送信のボタンで本当に送る（/api/lp/inquiry・0245）。/lp と /lp-next の両方がこのフォーム＝同じ送り先。
//   見た目と文は変えない（送信中はボタンを止める・送れなかった時だけ赤の 1 行を確認の段に出す）。鍵は確認の段を開くたびに 1 つ（同じ画面からの再送は同じ鍵＝2 件にしない）。
import { useEffect, useRef, useState } from "react";
import { Message } from "@/components/ui/toast"; // ★裁定281: 送れなかった時の 1 行は共通の部品で描く（素の p に {err} を置かない＝verify:nox-messages ms(2-1)）。LP はアプリの配色の外＝色と枠はここで渡す

/** 操作画面の図＝押すと拡大（HTML の .screen-zoom＋.image-dialog と同じ） */
export function ScreenZoom({ src, alt, caption = "NOX 操作画面", crop = false }: { src: string; alt: string; caption?: string; crop?: boolean }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  return (
    <figure className={`actual-screen${crop ? " actual-2" : ""}`}>
      <button className="screen-zoom" type="button" aria-label={`${alt}を拡大`} onClick={() => ref.current?.showModal()} data-lp-zoom="1">
        {/* eslint-disable-next-line @next/next/no-img-element -- 静的な見せ場の画面（public/lp/v4） */}
        <img src={src} alt={alt} loading="lazy" />
      </button>
      <figcaption>{caption} <span>クリックして拡大 ↗</span></figcaption>
      <dialog ref={ref} className="image-dialog" aria-label="NOXの操作画面を拡大" onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <button className="image-close" type="button" onClick={() => ref.current?.close()}>閉じる ×</button>
        <p>{alt}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" />
      </dialog>
    </figure>
  );
}

const TOPICS = ["導入について", "料金・年払い割引について", "店舗の運用・機能について", "その他"] as const;
const LABELS: [string, string][] = [["name", "お名前"], ["email", "メールアドレス"], ["store", "店舗名"], ["topic", "ご相談内容"], ["message", "お問い合わせ内容"]];

/** 問い合わせフォーム（入力→確認→完了・★#93: 確認の段の「送信する」で /api/lp/inquiry へ送る） */
export function InquiryForm() {
  const [stage, setStage] = useState<"form" | "confirm" | "done">("form");
  const [f, setF] = useState<Record<string, string>>({ name: "", email: "", store: "", topic: TOPICS[0], message: "" });
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const shownAt = useRef(0);
  const idemKey = useRef("");
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { shownAt.current = Date.now(); }, []);
  async function send() {
    if (sending) return;
    setSending(true); setErr(null);
    const fail = "送れませんでした。時間をおいてもう一度送ってください。";
    try {
      const res = await fetch("/api/lp/inquiry", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page: window.location.pathname === "/lp-next" ? "/lp-next" : "/lp", ...f, idemKey: idemKey.current, elapsedMs: Date.now() - shownAt.current }),
      });
      if (res.ok) { setStage("done"); return; }
      const j = (await res.json().catch(() => ({}))) as { error?: unknown };
      setErr(res.status === 429 || res.status === 400 ? (typeof j.error === "string" ? j.error : fail) : fail);
    } catch { setErr(fail); }
    finally { setSending(false); }
  }
  if (stage === "confirm") return (
    <section id="form-confirm" aria-labelledby="confirm-title" data-lp-form="confirm">
      <h3 id="confirm-title" tabIndex={-1}>お問い合わせ内容の確認</h3>
      <dl id="confirm-fields">{LABELS.map(([k, l]) => <div key={k}><dt>{l}</dt><dd>{f[k] || "—"}</dd></div>)}</dl>
      <p className="mock-notice">この内容で送信します。</p>
      {err && <div data-lp-form-error="1"><Message kind="error" noPrefix style={{ margin: "12px 0 25px", padding: "0 0 0 12px", border: 0, borderLeft: "2px solid var(--gold)", borderRadius: 0, background: "transparent", color: "#e5484d", fontSize: 12, lineHeight: "inherit" }}>{err}</Message></div>}
      <div className="actions">
        <button className="btn ghost btn-white" type="button" onClick={() => setStage("form")}>入力に戻る</button>
        <button className="btn" type="button" disabled={sending} aria-busy={sending} onClick={() => void send()}>送信する →</button>
      </div>
    </section>
  );
  if (stage === "done") return (
    <section id="form-done" data-lp-form="done">
      <h3 tabIndex={-1}>送信しました</h3>
      <p>お問い合わせを受け付けました。<br />内容を確認のうえ、ご入力のメールアドレスへご連絡します。</p>
      <button className="btn" type="button" onClick={() => setStage("form")}>フォームに戻る</button>
    </section>
  );
  return (
    <form id="contact-form" data-lp-form="form" onSubmit={(e) => { e.preventDefault(); idemKey.current = crypto.randomUUID(); setErr(null); setStage("confirm"); }}>
      <div className="form-grid">
        <label>お名前 <span>必須</span><input name="name" autoComplete="name" required maxLength={100} placeholder="山田 太郎" value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label>メールアドレス <span>必須</span><input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="example@company.jp" value={f.email} onChange={(e) => set("email", e.target.value)} /></label>
        <label>店舗名<input name="store" autoComplete="organization" maxLength={120} placeholder="店舗名（開業前の方は未入力で構いません）" value={f.store} onChange={(e) => set("store", e.target.value)} /></label>
        <label>ご相談内容<select name="topic" value={f.topic} onChange={(e) => set("topic", e.target.value)}>{TOPICS.map((o) => <option key={o}>{o}</option>)}</select></label>
      </div>
      <label className="message-label">お問い合わせ内容 <span>必須</span><textarea name="message" rows={6} required maxLength={3000} placeholder="現在の運用や、確認したい機能などをご記入ください。" value={f.message} onChange={(e) => set("message", e.target.value)} /></label>
      <div className="form-bottom"><button className="btn" type="submit">入力内容を確認する <span>→</span></button></div>
    </form>
  );
}
