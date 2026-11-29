/*
 * verify:nox-nomination-card — 便 GV-A（2026-10-14）裁定359（GV-7）指名の分配率＝キャスト 1 人 1 カードの係留（DB 不触・env 不要・逐語 pin）。
 *   npm run verify:nox-nomination-card。
 */
import fs from "node:fs";
let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const rb = src("app/(manage)/register/register-board.tsx"); const css = src("app/globals.css");
check("nc(1) 1 人 1 カード（.nox-nomcard・data-kind＝左帯の色）・写真＋名前＋ランク 左・区分セグメントは nox-seg gold（選択中 金塗り）", rb.includes('data-nom-cards="1"') && rb.includes('<div key={ca.id} className="nox-nomcard" data-kind={kind}') && rb.includes('<CastAvatar name={ca.name} url={photoUrls.get(ca.id)} variant="flat" size={36} />') && rb.includes('<span className="nox-seg gold" style={{ display: "inline-flex" }}>') && css.includes(".nox-seg.gold button.on { background: var(--gold); color: #000; font-weight: 800; }") && css.includes('.nox-nomcard[data-kind="hon"] { border-left-color: var(--gold); }') && css.includes('.nox-nomcard[data-kind="jonai"] { border-left-color: var(--primary); }'));
check("nc(2) 3 注記は見出し横の ⓘ（details）に畳む・常時表示は合計バーと「均等に分配」だけ", rb.includes('<details className="nox-infofold" data-nom-info="1"') && rb.includes(">ⓘ</summary>") && !rb.includes('<b style={{ fontSize: 12 }}>料金と実績を分離</b>') && rb.includes("分配率の合計") && rb.includes("均等に分配") && !rb.includes("※変更は自動で保存されます（「分配を保存」ボタンは廃止）"));
check("nc(3) 自動加算は区分ボタン下に金額のみ（data-nom-fee）・同伴チップと % は右端（.right）・341 の切替確認は行内のまま見出し「<名前> → 本指名」・ボタンは副 48px", rb.includes('<span className="fee num" data-nom-fee="1">{yen(shimeiLine.line_total)}</span>') && rb.includes('<div className="right">') && rb.includes('data-dohan-chip="1"') && rb.includes("<b style={{ fontSize: 13 }}>{ca.name} → 本指名</b>") && rb.includes("<div style={t.btnRow48}>") && !rb.includes("自動加算\n"));
check("nc(4) ハンドラは不変（フリー戻しの confirm・341 のダイアログ分岐・同伴 OFF の confirm・% の redistribute・均等の山分け・× の removeShareCast）", rb.includes("をフリーに戻します。付いている") && rb.includes('if (v === "hon" && kind === "jonai" && isManagerUp) { setRateDlg({ castId: ca.id, name: ca.name, kinds, weights, apply: false }); return; }') && rb.includes("の同伴を解除します。同伴料の明細行を取り消します。") && rb.includes("setNomWeights((prev) => redistribute(prev, ca.id, Number(e.target.value)));") && rb.includes("const base = Math.floor(100 / n), rem = 100 - base * n;") && rb.includes("onClick={() => void removeShareCast(ca.id)}"));

// ★331（Agoora 2026-11-29・裁定557-3）: ⓘ の 3 段目＝「取消＝料金サービス」と言わない・実際の動き（行を消すと名簿からも外れる／無料にして指名を残すときは料金マスタで 0 円）を言う
check("nc(5) #331 ⓘ の 3 段目の文＝注文タブの明細で指名料の行を「削除」すると「この卓のキャスト」からも外れ指名本数と指名バックが付かない・指名を残して無料にする店は料金マスタで 0 円・前の文（料金をサービスしたい場合は／復活しません）は無い",
  rb.includes("「本／場内／同伴」を変更した時点で実績と料金明細を同期します。注文タブの明細で指名料の行を「削除」すると、そのキャストは「この卓のキャスト」からも外れ、指名本数と指名バックが付かなくなります（同じキャストの同伴料の行が残っているときは外れません）。指名を残して指名料を無料にする店は、料金・会計 › 料金マスタ で指名料を 0 円にしてください。") && !rb.includes("料金をサービスしたい場合は") && !rb.includes("種別を変えても復活しません"));
// ★331 幅（相談役 11/29 21:55）: ⓘ の小窓が包む箱（ⓘ の印・20px）に縮んで 1〜2 字ずつ縦に並んだ＝包む箱をカードにして幅を持たせる・カードで切らない
check("nc(6) #331 ⓘ の小窓に幅がある（details は static・小窓は .nox-infofold > .nox-inset で left 15px・幅 min(360px, calc(100% - 30px))）・この卓のキャストのカードは overflow visible（小窓を切らない）・小窓の行に前の絶対配置と maxWidth 360 が残らない",
  css.includes(".nox-infofold { position: static; }") && !css.includes(".nox-infofold { position: relative; }")
  && css.includes(".nox-infofold > .nox-inset { position: absolute; z-index: 5; left: 15px; width: min(360px, calc(100% - 30px)); }")
  && rb.includes('<div className="nox-cardtop" style={{ ...card, overflow: "visible" }} data-nom-cards="1" data-table-casts="1">')
  && rb.includes('<div className="nox-inset" style={{ padding: "9px 12px", margin: "6px 0 0", lineHeight: 1.7 }}>')
  && !rb.includes('lineHeight: 1.7, position: "absolute", zIndex: 5, maxWidth: 360 }}'));
// ★331 幅：同じ形の見張り＝app と components の .tsx で、position: "absolute" と zIndex を持つ style の中に、幅を決める指定（width／minWidth／left と right の両方／inset）が無い物を 0 件に（包む箱に縮む吹き出しを作らない）
{
  const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${d}/${e.name}`)) : e.name.endsWith(".tsx") ? [`${d}/${e.name}`] : []);
  const bad: string[] = []; let seen = 0;
  for (const p of [...walk("app"), ...walk("components")]) {
    const s = src(p);
    for (const m of s.matchAll(/style=\{\{([^{}]*position: "absolute"[^{}]*)\}\}/g)) {
      const b = m[1]; if (!/zIndex:/.test(b)) continue; seen++;
      const sized = /(^|[\s,])(width|minWidth|inset):/.test(b) || (/(^|[\s,])left:/.test(b) && /(^|[\s,])right:/.test(b));
      if (!sized) bad.push(`${p}:${s.slice(0, m.index).split("\n").length}`);
    }
  }
  check("nc(7) #331 幅：絶対配置で重ねる窓（position absolute＋zIndex）は幅の指定を持つ（width／minWidth／left と right／inset）＝包む箱に縮む吹き出しが 0 件", bad.length === 0 && seen >= 1, bad.length ? bad.join("・") : `見た窓 ${seen} 個`);
}
if (fails.length) { console.error(`✗ verify:nox-nomination-card 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-nomination-card OK (${pass} checks)`);
