"use client";
// ★字の便 1（Agoora 12/14・当てる形_問い合わせの窓 8 節の決め・字は (B)）: 問い合わせの窓の中身（BANZEN と同じ形）。
//   使う所：ヘルプの探す欄の窓（help-search.tsx）・箇所ごとの［？］の答えの窓（help-q.tsx）・マスタ › 運営への問い合わせ（inquiry-board.tsx）。/help の頭の「問い合わせる」は ?contact=1 で探す欄の窓を開く。
//   上から：受付（濃く）→ LINE の箱（オーナー・店長・ログインしていない人だけ・店の端末では出さない・値が空なら箱ごと出さない）→ 問い合わせの文（下書きは「困っていること：」だけ）
//   →「文をコピーする」「この内容で送る」（中央）→ 送れない時の断りの 1 行 → 送った後の状態。添える物（立場・直前の画面・関係する質問の番号）は送る時に本文の後ろへ足す（8 節の決め 3）。
//   通信は help-session.ts の sendHelpInquiry だけ（今の「運営への問い合わせ」の道・種類は質問）。LINE は a の href を開くだけ（API に繋がない）。薄い字・小さい字を使わない（決まり 1）。
import { useState } from "react";
import { HELP_INQUIRY_NOTE, HELP_SUPPORT, helpInquiryAutoOf, helpInquiryBodyOf, helpInquiryDraftOf, helpInquiryLineShownOf, helpInquirySendOf, helpLineOf, HELP_INQUIRY_MAX, type HelpQaLite } from "@/lib/nox/help/qa";
import { sendHelpInquiry, type HelpSession } from "@/components/nox/help/help-session";
import { INQUIRY_PATH } from "@/lib/nox/inquiry/labels";

export const HELP_INQUIRY_CSS = `
.nox-help-iq-hours { margin: 0 0 12px; font-size: 14px; font-weight: 700; color: var(--ink); }
.nox-help-iq-line { margin-bottom: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 9px; }
.nox-help-iq-line b { display: block; font-size: 14px; color: var(--ink); }
.nox-help-iq-line p { margin: 6px 0 0; font-size: 14px; color: var(--ink); }
.nox-help-iq-label { display: block; font-size: 14px; font-weight: 800; margin-bottom: 6px; color: var(--ink); }
.nox-help-iq-note { margin: 10px 0 0; font-size: 14px; line-height: 1.6; color: var(--ink); text-align: center; }
.nox-help-iq-status { margin: 10px 0 0; font-size: 14px; color: var(--ink); text-align: center; min-height: 1em; }
`;

export default function HelpInquiryBody({ session, x, from, kiosk = false, onSent, pick = null }: {
  /** ★ヘルプの窓 段 1: 添え行の「選んだ困りごと」（画面のヘルプの窓から来た時だけ） */ pick?: string | null;
  /** 窓を開いた時に聞いた人（読めない間は null＝ログインしていない扱い） */ session: HelpSession | null;
  /** 関係する質問（答えの窓から開いた時だけ） */ x: Pick<HelpQaLite, "番号" | "質問"> | null;
  /** 直前の画面（/help?from= か、箇所の［？］の今の道） */ from: string | null;
  /** 店の端末（/kiosk・本人セッション）＝LINE の箱を出さない（8 節の決め 6） */ kiosk?: boolean;
  onSent?: (id: string) => void;
}) {
  const sess = session ?? { head: "login" as const, role: null, storeId: null };
  const can = helpInquirySendOf(sess);
  const line = helpLineOf();
  const [text, setText] = useState(helpInquiryDraftOf);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState("");
  const [sentId, setSentId] = useState<string | null>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setStatus("文をコピーしました"); } catch { setStatus("コピーできませんでした"); }
  };
  const send = async () => {
    setSending(true); setStatus("");
    const body = helpInquiryBodyOf(text, helpInquiryAutoOf({ role: sess.role, plan: sess.plan ?? null, from, x, pick }));
    const r = await sendHelpInquiry(sess, x, body);
    setSending(false);
    if (r.ok) { setSentId(r.id); setStatus(`送りました（番号 ${r.id.slice(0, 8)}）`); onSent?.(r.id); } else setStatus(r.text);
  };
  return (
    <div data-help-inquiry="1">
      <style dangerouslySetInnerHTML={{ __html: HELP_INQUIRY_CSS }} />
      <p className="nox-help-iq-hours" data-help-inquiry-hours="1">{HELP_SUPPORT.受付}</p>
      {line && helpInquiryLineShownOf(sess, kiosk) && (
        <div className="nox-help-iq-line" data-help-inquiry-line="1">
          <b>LINE　{HELP_SUPPORT.名前}</b>
          <p>LINE ID：{line.id}</p>
          <div className="nox-help-rd-center"><a className="nox-help-rd-btn" href={line.url} target="_blank" rel="noopener noreferrer" data-help-inquiry-line-add="1">LINE で友だち追加する</a></div>
        </div>
      )}
      {sentId ? (
        <div className="nox-help-rd-center" data-help-inquiry-sent={sentId.slice(0, 8)}>
          <a className="nox-help-rd-btn" href={INQUIRY_PATH} data-help-inquiry-open-board="1">問い合わせの画面を開く</a>
        </div>
      ) : (
        <>
          <label className="nox-help-iq-label" htmlFor="nox-help-iq-body">問い合わせの文</label>
          <textarea id="nox-help-iq-body" value={text} onChange={(e) => setText(e.target.value.slice(0, HELP_INQUIRY_MAX))} rows={8} data-help-inquiry-body="1"
            style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--line)", background: "rgba(255,255,255,.04)", color: "var(--ink)", fontSize: 14, lineHeight: 1.7, resize: "vertical", fontFamily: "inherit" }} />
          <div className="nox-help-rd-center" style={{ marginTop: 14 }}>
            <button type="button" className="nox-help-rd-btn" onClick={() => void copy()} data-help-inquiry-copy="1">文をコピーする</button>
            {can === "ok" && <button type="button" className="nox-help-rd-fill" disabled={sending || !text.trim()} onClick={() => void send()} data-help-inquiry-send="1">{sending ? "送っています…" : "この内容で送る"}</button>}
          </div>
          {can !== "ok" && <p className="nox-help-iq-note" data-help-inquiry-note={can}>{HELP_INQUIRY_NOTE[can]}{can === "login" && <> <a href="/login" data-help-inquiry-login="1">ログインする</a></>}</p>}
        </>
      )}
      <p className="nox-help-iq-status" aria-live="polite" data-help-inquiry-status="1">{status}</p>
    </div>
  );
}
