// ページヘッダ（B1・2026-08-21 Agoora 裁定）。全画面をモック同形の3段ヘッダに統一する。
//
// ★モック実測（mock/pages-2026-08 の .pagehead）:
//     .pagehead { display:flex; align-items:flex-end; justify-content:space-between;
//                 gap:20px; margin-bottom:20px }
//     .eyebrow  { font-size:10px; color:var(--gold); letter-spacing:.2em; margin-bottom:6px }
//     .pagehead h1 { font-size:26px; margin:0 0 4px; font-weight:650 }
//     .pagehead p  { margin:0; color:var(--muted); font-size:13px }
//   旧 .nox-hero は h1 28px/700・mb 8px・p 14px・margin-bottom 24px でモックとズレていた。
//   本部品は .nox-pagehead（globals.css）を使う＝.nox-hero の定義は残す（他所の流用があるため）。
//
// ★イーブロー・説明文はモック逐語。モックに対応画面が無いもの（/billing /receipts /staff /dashboard
//   /mine 配下）は、既存画面群と同型になるよう自然に補う（発明ではなく命名の踏襲）。
// ★right は日付ナビや検索など「見出しの右に置く操作」。モックの .pagehead も右側に置いている。
import type { ReactNode } from "react";
import HelpScreenBtn from "@/components/nox/help/help-screen-btn";
// ★字の便 1b（Agoora 12/14）→ヘルプの窓 段 1（相談役 12/14 夜）: 見出しの右に「［？］◯◯で分からない時はこちら」（その画面の「選ぶ」がある時だけ・狭い幅では見出しのすぐ下＝折り返し）。
//   押すとその画面の上に窓。段 1 は helpBtn を渡した画面（シフト）だけ。見出しの下の説明の字（desc）は、段 1 ではシフトだけ消した。

export default function PageHead({
  title, desc, right, helpBtn = false, helpWord, beside,
}: {
  /** ★ヘルプの窓 段 1: 画面ごとのヘルプの入口（窓）を見出しの横に置く（既定 false＝段 1 はシフトの画面だけ true） */
  helpBtn?: boolean;
  /** ★設定の入口の便: ボタンの字をこの画面だけ替える（動きは同じ） */
  helpWord?: string;
  title: string;
  /** 説明文1行。モック逐語。 */
  desc?: string;
  right?: ReactNode;
  /** ★上の段の便（相談役 12/23 午後）: 題のすぐ右に置く物（シフトの「キャスト ▾」。600 以下は題の下の行に幅いっぱい） */
  beside?: ReactNode;
}) {
  // ★見やすさ 2 の O（相談役 12/18 13:32 の案ア）: 「店舗設定 › シフトと打刻」のような道の字の頭は、題の上の小さい行（14px 以上）へ出し、題は最後の名前だけ
  const cut = title.lastIndexOf(" › "); const crumb = cut > 0 ? title.slice(0, cut) : ""; const h1 = cut > 0 ? title.slice(cut + 3) : title;
  return (
    <div className="nox-pagehead">
      <div>
        {/* ★言葉の便の直し 3（相談役 12/22 夜の 4）: 英字の見出しは外した（裁定382 で見えなくしていた物も口ごと消した） */}
        {crumb && <div className="nox-pagehead-crumb" data-head-crumb="1">{crumb} ›</div>}
        <div className="nox-pagehead-titlerow" data-title-long={[...h1].length > 5 ? "1" : "0"}><h1>{h1}</h1>{beside}{helpBtn && <HelpScreenBtn word={helpWord} />}</div>
        {desc && <p>{desc}</p>}
      </div>
      {right}
    </div>
  );
}
