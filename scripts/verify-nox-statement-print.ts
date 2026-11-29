/*
 * verify:nox-statement-print — 便 GV-A（2026-10-14）裁定366（GV-14）報酬明細＝1 人 1 カード・手取り帯 黒地金枠金文字・印刷 1 人 1 ページの係留（DB 不触・env 不要・逐語 pin）。
 *   npm run verify:nox-statement-print。
 */
import fs from "node:fs";
import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import PayslipSlip, { SLIP_PROVISIONAL_MARK } from "../components/payslip-slip";
// tsx は tsconfig の jsx:"preserve" を classic 変換で落とすため、部品（.tsx）の描画に React をグローバルへ置く（suite 内のみ＝mine-recon・payroll-adjust と同型）
(globalThis as { React?: typeof React }).React = React;
let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const ps = src("components/payslip-slip.tsx"); const th = src("lib/nox/ui/theme.ts"); const css = src("app/globals.css");
check("sp(1) payslip-slip: 見出し＝名前 22px（slipName）左・月と契約区分チップ右（.ps-meta）・カード間 24px（compact も）", (ps.match(/<span className="ps-name" style=\{t\.slipName\}>\{castName \?\? slip\.period\}<\/span>/g) ?? []).length === 2 && ps.includes('<span className="ps-meta"') && (ps.match(/marginBottom: 24 \}\}>/g) ?? []).length === 2 && !ps.includes("`${castName}　${slip.period}`"));
check("sp(2) theme: slipHd＝flex 両端・slipName 22px・slipSec 薄灰（var(--line)）・slipFoot＝黒地・金 2px 枠・金文字・slipFootVal 28px 太字 右寄せ", th.includes("export const slipName: CSSProperties = { fontSize: 22, fontWeight: 800,") && th.includes('export const slipSec: CSSProperties = { fontWeight: 800, fontSize: 12, background: "var(--line)",') && th.includes('background: "transparent", color: "var(--ink)", borderTop: "2px solid var(--ink)"') /* ★M-132 追補（2026-11-10）: 手取り＝白地・上に線・太字 */ && th.includes("export const slipFootVal: CSSProperties = { fontFamily: font.num, fontSize: 28, fontWeight: 800, fontVariantNumeric: \"tabular-nums\", textAlign: \"right\", marginLeft: \"auto\" };"));
check("sp(3) CSS: .nox-payslip 外周 1px 枠・印刷は 1 人 1 ページ（.nox-print-page break-after）・@media print の .ps-foot も黒地金枠金文字（print-color-adjust exact）＝PDF も同じ", css.includes(".nox-payslip { border: 1px solid var(--line2); border-radius: 12px; padding: 12px 14px; }") && css.includes(".nox-print-page { break-after: page; page-break-after: always; }") && css.includes(".ps-foot { background: #fff !important; color: #000 !important; border: 0 !important; border-top: 2px solid #000 !important; border-radius: 0 !important; }") && css.includes("@page { size: A4; margin: 0; }") && css.includes(".nox-alert, .nox-demo-banner, [data-trial-reminder], [data-demo-banner] { display: none !important; }") /* ★M-132 追補 */);

// ★257（Agoora 2026-11-29 の決め 4）: 確定前の明細＝「見込み」の印・発行日なし。確定済み・全員分の印刷・マイページは今までと同じ
{
  const slip = { period: "2026-11", net: 123456, breakdown_json: { pay: { wage: 3000, wHours: 10, timePay: 30000, gross: 50000, withholding: 5000, taxMode: "委託" }, extras: [] } };
  const store = { name: "CLUB ACE", legalName: null, address: null };
  const h = (p: Record<string, unknown>) => renderToStaticMarkup(createElement(PayslipSlip, { slip, castName: "ひなの", ...p } as never));
  const fin = h({ store, issuedOn: "2026-11-29" }), finF = h({ store, issuedOn: "2026-11-29", provisional: false });
  const pro = h({ store, issuedOn: "2026-11-29", provisional: true });
  const bare = h({}), barePro = h({ provisional: true }), cmp = h({ compact: true }), cmpPro = h({ compact: true, provisional: true });
  const M = SLIP_PROVISIONAL_MARK; const cutMark = (html: string) => html.split(/<span data-slip-provisional="1"[^>]*>/).map((x, i) => (i === 0 ? x : x.startsWith(M + "</span>") ? x.slice((M + "</span>").length) : "✗" + x)).join(""); // 印の span を外す。印の字はここでは控えない（sp(4) の頭の 1 語だけ）
  check("sp(4) 257 印の字＝決めの字「見込み」・渡さない（確定済み・全員分の印刷・マイページ）＝発行日あり・印なし・false を渡しても 1 字も同じ", SLIP_PROVISIONAL_MARK === "見込み" && fin.includes("発行日 2026/11/29") && fin.includes('data-slip-issued="1"') && !fin.includes("data-slip-provisional") && !fin.includes(M) && fin === finF, fin.slice(0, 400));
  check("sp(5) 257 確定前＝見出しに「見込み」の印（data-slip-provisional）・発行日を出さない・対象期間と名前と手取りは同じ", pro.includes('data-slip-provisional="1"') && pro.includes(`>${M}</span>`) && !pro.includes("発行日") && !pro.includes("data-slip-issued") && pro.includes("対象期間 2026/11/1〜11/30") && pro.includes("ひなの 様") && pro.includes("¥123,456")
    && cutMark(pro) === fin.replace(/<span class="num" data-slip-issued="1">発行日 2026\/11\/29<\/span>/, ""), pro.slice(0, 500));
  check("sp(6) 257 店の見出しが無い形でも印が出る（発行日はもともと無い）・印を外すと今までと 1 字も同じ・簡易版（compact）は給与の画面が使わない＝変えていない", barePro.includes('data-slip-provisional="1"') && !bare.includes("data-slip-provisional") && cutMark(barePro) === bare && cmp === cmpPro);
  const pb = src("app/(manage)/payroll/payroll-board.tsx"), mp = src("app/mine/page.tsx");
  const allLine = pb.split("\n").find((l) => l.includes("★M-132 追補: 全員分の印刷も同じ見出し")) ?? "";
  check("sp(7) 257 配線：確定前の判定は期ヘッダーの「暫定」の札と同じ式・押した時点の判定を印刷に渡す・画面の明細にも渡す・全員分の印刷とマイページには渡さない・給与の画面は compact を渡さない",
    pb.includes('const slipProvisional = !(runInfo && (runInfo.status === "finalized" || runInfo.status === "paid"));') && pb.includes('{!(runInfo && (runInfo.status === "finalized" || runInfo.status === "paid")) && (')
    && pb.includes("setSlipPrint({ castName: r.castName, slip: previewSlip, provisional: slipProvisional })}>PDF で保存</button>") && pb.includes("provisional={slipPrint.provisional} />") && pb.includes("provisional={slipProvisional} /*")
    && allLine.includes("<PayslipSlip slip={r.slip}") && !allLine.includes("provisional") && (pb.match(/provisional=\{/g) ?? []).length === 2 && !mp.includes("provisional") && !/<PayslipSlip[^>]*\bcompact\b/.test(pb));
}

if (fails.length) { console.error(`✗ verify:nox-statement-print 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-statement-print OK (${pass} checks)`);
