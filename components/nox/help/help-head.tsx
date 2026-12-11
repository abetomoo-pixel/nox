"use client";
// ★ヘルプの入口（2 本目・相談役 12/10 夜便・下書き）: AIQ 版 1d の右上の島（help-head.tsx・/api/help/head）を入口の束へ移した（同じ形・版 1d の同じ 2 file は当てない＝README 4 節）。
// ★AIQ 版 1d（相談役 12/10 の決め A・直しの表 A）: /help の右上の島。初めの描画は HELP_LOGIN_LINK（静的のページと同じ）。
//   開いた時に GET /api/help/head を 1 回聞き、ログイン中（back）は HELP_BACK_LINK、店の端末・役の無い人・運営者（none）は何も出さない。
//   読めない・壊れた時は HELP_LOGIN_LINK のまま（ページは壊れない）。表示だけ＝柵ではない（柵は店の殻と route の中）。
//   HELP_BACK_LINK は a のまま（殻の外から店の殻へは読み直す移動＝教訓142・help-shell.tsx の注）。
import { useEffect, useState } from "react";
import { HELP_BACK_LINK, HELP_LOGIN_LINK } from "@/app/help/help-shell";

type Head = "login" | "back" | "none";
const isHead = (v: unknown): v is Head => v === "login" || v === "back" || v === "none";

export default function HelpHead() {
  const [head, setHead] = useState<Head>("login");
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = await fetch("/api/help/head", { cache: "no-store" });
        const j = (await r.json()) as { head?: unknown };
        if (alive && isHead(j?.head)) setHead(j.head);
      } catch { /* 読めない時は「ログイン」のまま */ }
    })();
    return () => { alive = false; };
  }, []);
  if (head === "none") return null;
  return head === "back" ? HELP_BACK_LINK : HELP_LOGIN_LINK;
}
