/*
 * verify:nox-font-floor — 字の下限の柵（見やすさ 1・相談役 12/18 04:15 の★見-3「足す。今ある inline が消えるまでは、数が増えないことだけを見る」）。
 *   npm run verify:nox-font-floor（DB は使わない・ファイルを読むだけ）。
 *   見る事：a) app と components の .tsx の inline の fontSize で 14 より小さい物の数が、基準（12/18 見やすさ 1 の後＝1937）を超えない
 *     （減ったら基準を下げる＝下げる時はこのファイルの FLOOR_MAX を張り替える）。/ops と帳票（領収書・印刷）も数に入るが、増やさないだけ。
 *     b) 見やすさ 1 で直した 2 画面（レジ register-board.tsx・日報 report-board.tsx）は 0（もう戻さない）。後半で出勤ボーナス（shift/incentive-panel.tsx）と、分析・顧客・キャスト・マスタ・日報の頁の下（フォルダごと）も 0。
 *     c) 共通の元（lib/nox/ui/theme.ts）の fontSize は全部 14 以上（給与明細の帳票 slip* の 3 つ＝11.5・12・12.5 は外＝帳票は外の決まり）。
 */
import fs from "node:fs";
import path from "node:path";

const FLOOR_MAX = 1125; // ★12/18 見やすさ 1 の後半の後の数（前半の後 1,937 → 分析・顧客・キャスト・マスタ（在庫を含む）・日報の頁の 744 か所と出勤ボーナスの 6 か所＝相談役 09:53 の 6、レジの頁の下の窓 59 か所と契約の札・もっと見るの 2 か所＝09:53 の 2・延長の提案の見出し 1 か所＝10:02 の A を 14 に）・前半の前は 2,159
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(label + (detail ? "：" + detail : "")); };
const small = (s: string) => (s.match(/fontSize:\s*(\d+(?:\.\d+)?)\b/g) ?? []).filter((m) => parseFloat(m.split(":")[1]) < 14).length;
let total = 0; const per: Record<string, number> = {};
const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name.endsWith(".tsx")) { const n = small(fs.readFileSync(p, "utf8")); if (n) { per[p.split(path.sep).join("/")] = n; total += n; } } } };
walk("app"); walk("components");
check(`a) 14px より小さい inline の字が基準 ${FLOOR_MAX} を超えない（今 ${total}）`, total <= FLOOR_MAX, Object.entries(per).sort((x, y) => y[1] - x[1]).slice(0, 5).map((x) => x.join(" ")).join("・"));
for (const f of ["app/(manage)/register/register-board.tsx", "app/(manage)/report/report-board.tsx", "app/(manage)/shift/incentive-panel.tsx"]) check(`b) ${f} は 0`, (per[f] ?? 0) === 0, String(per[f]));
// ★見やすさ 1 の後半（相談役 12/18 09:53 の 6）: 分析・顧客・キャスト・マスタ（在庫 /master/stock を含む）・日報（月報・売掛）の頁の下は 0（もう戻さない）
for (const d of ["app/(manage)/register/", "app/(manage)/analytics/", "app/(manage)/customers/", "app/(manage)/casts/", "app/(manage)/master/", "app/(manage)/report/"]) { const left = Object.entries(per).filter(([k]) => k.startsWith(d)); check(`b) ${d} の下は 0`, left.length === 0, left.map((x) => x.join(" ")).join("・")); }
const theme = fs.readFileSync("lib/nox/ui/theme.ts", "utf8").split("\n").filter((l) => !l.startsWith("export const slip")).join("\n"); // 給与明細（帳票）の slip* は外（相談役 04:15 の 1「帳票は外」）
check("c) theme.ts の fontSize は全部 14 以上（給与明細の帳票 slip* は外）", small(theme) === 0, String(small(theme)));
if (fails.length) { console.error(`✗ verify:nox-font-floor 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-font-floor OK (${pass} checks・14px より小さい inline ${total}／基準 ${FLOOR_MAX})`);
