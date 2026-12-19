/*
 * verify:nox-register-tabs — 便 GV-A（2026-10-14）裁定360（GV-8）伝票の「注文／指名・席／会計」＝3 分割セグメントの係留（DB 不触・env 不要・逐語 pin）。
 *   npm run verify:nox-register-tabs。
 */
import fs from "node:fs";
let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const rb = src("app/(manage)/register/register-board.tsx"); const css = src("app/globals.css");
check("rt(1) .nox-dtabs--seg（data-dtabs-seg）・キー／ラベル／切替ハンドラは不変・アイコン DTAB_ICON・会計は .pay", rb.includes('<div className="nox-dtabs nox-dtabs--seg" data-dtabs-seg="1">') && rb.includes('{([["order", "注文"], ["nom", "指名・席"], ["pay", "会計"]] as const).filter(([k]) => !(k === "pay" && castLevel === 1)).map(([k, label]) => (') /* ★裁定473（2026-11-10）: 注文のみのキャストに会計タブを出さない */ && rb.includes("onClick={() => setDtab(k)}>{DTAB_ICON[k]}{label}</button>") && rb.includes('const DTAB_ICON: Record<"order" | "nom" | "pay", React.ReactNode> = {'));
check("rt(2) CSS: ★tabs_1209 案 A（Agoora 12/9）＝1 本の切り替え（外の枠で囲む）・等幅（flex 1 1 0）・高さ 56・字 16・折り返さない・選択中は青塗り（金は使わない）・ほかは同じ見た目（会計だけの青い枠は無い）", css.includes(".nox-dtabs.nox-dtabs--seg { gap: 4px; margin-bottom: 10px; padding: 4px; border: 1px solid var(--line2); border-radius: 14px;") && css.includes(".nox-dtabs.nox-dtabs--seg button { flex: 1 1 0; min-width: 0; min-height: 56px; font-size: 16px;") && css.includes(".nox-dtabs.nox-dtabs--seg button.on { background: var(--primary-fill); border-color: var(--primary-fill); color: #fff; }") && !css.includes(".nox-dtabs.nox-dtabs--seg button.on { background: var(--gold);") && !css.includes(".nox-dtabs.nox-dtabs--seg button.pay { border-color: var(--primary);") && css.includes(".nox-dtabs.nox-dtabs--seg button.pay.on { background: var(--primary-fill); border-color: var(--primary-fill); color: #fff; }") /* ★M-139 */);
check("rt(3) セグメントは伝票上部の sticky 器（.nox-regsticky）の中＝操作バーの直下", rb.indexOf('data-regsticky="1"') > 0 && rb.indexOf('data-regsticky="1"') < rb.indexOf('data-dtabs-seg="1"') && rb.includes("</div>{/* /nox-regsticky */}"));
check("rt(4) ★会計を選ぶ窓（相談役 12/19 12:27・14:02 の h）: 会計は幅いっぱいに等分（4 列まで・5 つ以上は次の行）・字 16・会計の色の丸・今ある会計は btnGold（青の塗り・白の太字）・［＋会計を分けてそこへ］は下に幅いっぱい・押した時の動き（setLineGroup／addSplitGroup）は前のまま", rb.includes("gridTemplateColumns: `repeat(${Math.min(groupChoices.length, 4)}, minmax(0, 1fr))`, gap: 8 }} data-grp-pick=\"1\"") && rb.includes("style={on ? { ...t.btnGold, width: \"100%\", minHeight: 48, fontSize: 16, fontWeight: 800") && rb.includes("<span className=\"nox-grpdot\" aria-hidden=\"true\" style={{ background: t.payGroupColorOf(g) }} />\n                会計{g}") && rb.includes("data-grp-pick-split=\"1\"") && (rb.match(/onClick=\{\(\) => \{ const id = groupPick; setGroupPick\(null\); void setLineGroup\(id, g\); \}\}/g) ?? []).length === 1 && rb.includes("onClick={() => addSplitGroup((g) => { const id = groupPick; setGroupPick(null); void setLineGroup(id, g); })}"));

if (fails.length) { console.error(`✗ verify:nox-register-tabs 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-register-tabs OK (${pass} checks)`);
