"use client";
// ★ヘルプのページ（下書き 12/9）: 記事の絵（public/help/<名前>.png だけ）。幅は 390px まで（PC でも大きくしない＝裁定519-PC）・押すと画面いっぱい。
//   読めない時（置き場から消えた・壊れた）は、絵も説明の字も出さない（書き方の決まり 3 節＝手順の字だけで読める）。
import { useState } from "react";

export default function HelpImageView({ src, caption }: { src: string; caption: string }) {
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);
  if (broken) return null;
  return (
    <figure data-help-img={src} style={{ margin: "6px 0 12px", maxWidth: 390 }}>
      <button type="button" onClick={() => setOpen(true)} aria-label={`${caption}（拡大）`} style={{ display: "block", padding: 0, border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden", background: "transparent", cursor: "zoom-in", width: "100%" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={caption} loading="lazy" onError={() => setBroken(true)} style={{ display: "block", width: "100%", height: "auto" }} />
      </button>
      <figcaption style={{ fontSize: 12, color: "var(--sub)", marginTop: 4 }}>{caption}</figcaption>
      {open && (
        <div role="dialog" aria-label={caption} data-help-img-zoom="1" onClick={() => setOpen(false)} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }} tabIndex={-1}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.85)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16, cursor: "zoom-out" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={caption} style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }} />
        </div>
      )}
    </figure>
  );
}
