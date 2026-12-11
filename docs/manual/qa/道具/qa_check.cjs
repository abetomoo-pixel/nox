// qa/ の 1 問 1 答を確かめる（読むだけ・書かない）。使い方: node docs/manual/qa/道具/qa_check.cjs
// 見る物：写しで見る所（画面 | 役 | 見る字）・別の製品の名と NOX に無い語（build.cjs の OTHER をそのまま読む）・近い質問の番号が在る・開く画面の path が今の app/ に在る・
//         根拠の file:line の file が在り行が file の長さの内・元の記事が公開可・だれ向けは 4 つの字だけ・印は 3 つのどれか・答えは 2〜4 文・番号の重なり。
const fs = require("fs"), path = require("path");
const QA = path.join(__dirname, ".."), M = path.join(QA, ".."), ROOT = path.join(M, "..", "..");
const parseQa = require("./qa_parse.cjs");
const all = parseQa(QA);
const ng = []; const say = (id, k, v) => ng.push(`${id}\t${k}\t${v}`);
// 別の製品の名（build.cjs の OTHER の 1 行を読む＝並びを二重に持たない）
const bsrc = fs.readFileSync(path.join(M, "build", "build.cjs"), "utf8");
const OTHER = new RegExp(bsrc.match(/^const OTHER = \/(.+)\/g;$/m)[1], "g");
// 公開可の記事
const pub = new Set(); for (const f of fs.readdirSync(path.join(M, "q"))) { const t = fs.readFileSync(path.join(M, "q", f), "utf8").replace(/\r\n/g, "\n"); if (/^状態: 公開可$/m.test(t)) pub.add(+t.match(/^id: (\d+)$/m)[1]); }
// app/ の route（(群) を外し、[x] は何にでも当たる）
const routes = []; (function walk(d, segs) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (e.name === "node_modules" || e.name.startsWith("_")) continue; walk(path.join(d, e.name), /^\(.*\)$/.test(e.name) ? segs : segs.concat(e.name)); } else if (/^page\.(tsx|ts|jsx|js)$/.test(e.name)) routes.push(segs); } })(path.join(ROOT, "app"), []);
const routeOk = (p) => { const s = p.replace(/[?#].*$/, "").split("/").filter(Boolean); return routes.some(r => r.length === s.length && r.every((x, i) => /^\[.*\]$/.test(x) || x === s[i])); };
const ROLES = new Set(["オーナー", "店長", "スタッフ", "キャスト"]), MARKS = new Set(["確認済み", "この機能はありません", "行で確かめた"]);
const ids = new Set(), seen = new Set();
for (const q of all) { if (seen.has(q.番号)) say(q.番号, "番号の重なり", q.file); seen.add(q.番号); ids.add(q.番号); }
let lines = 0;
for (const q of all) {
  const id = q.番号;
  for (const m of JSON.stringify([q.質問, q.答え, q.確認すること, q.別の言い方, q.開く画面]).matchAll(OTHER)) say(id, "別の製品の名", m[0]);
  for (const r of q.近い質問) if (!ids.has(r)) say(id, "近い質問が無い", r);
  if (q.近い質問.length < 1 || q.近い質問.length > 4) say(id, "近い質問の数", q.近い質問.length);
  if (!q.path || !q.path.startsWith("/")) say(id, "開く画面の path なし", q.開く画面); else if (!routeOk(q.path)) say(id, "path が app/ に無い", q.path);
  for (const a of q.元の記事) if (!pub.has(a)) say(id, "元の記事が公開可でない", a);
  if (!q.元の記事.length) say(id, "元の記事なし", "");
  for (const r of q.だれ向け) if (!ROLES.has(r)) say(id, "だれ向けの字", r);
  if (q.印 === "確認済み" && !q.根拠.some(g => /確かめ済み|本番の写し|写しで/.test(g))) say(id, "確認済みの根拠に写しの行が無い", "");
  if (q.印 === "この機能はありません" && !q.根拠.some(g => /できないこと\.md|食い違い/.test(g))) say(id, "機能なしの根拠にできないこと.md が無い", "");
  if (!MARKS.has(q.印)) say(id, "印", q.印);
  const n = q.答え.join("").split("。").filter(s => s.trim()).length; if (n < 2 || n > 4) say(id, "答えの文の数", n);
  { const s = q.写しで見る所.split(" | "); if (s.length !== 3) say(id, "写しで見る所の形", q.写しで見る所); else { if (!ROLES.has(s[1].trim())) say(id, "写しで見る所の役", s[1]); if (!/「[^」]+」|が無い|が出ない/.test(s[2])) say(id, "写しで見る所の字", s[2]); } }
  if (q.確認すること.length > 3) say(id, "確認することの数", q.確認すること.length);
  for (const g of q.根拠) for (const m of g.matchAll(/((?:app|lib|components|supabase)\/[^\s（：:]+?\.(?:tsx|ts|sql|cjs|mjs))(?::([\d・\-]+))?/g)) {
    const fp = path.join(ROOT, m[1]); if (!fs.existsSync(fp)) { say(id, "根拠の file が無い", m[1]); continue; }
    lines++; if (m[2]) { const len = fs.readFileSync(fp, "utf8").split("\n").length; const mx = Math.max(...m[2].split(/[・\-]/).filter(Boolean).map(Number)); if (mx > len) say(id, "根拠の行が file の外", m[1] + ":" + mx + "／" + len); }
  }
  for (const g of q.根拠) for (const m of g.matchAll(/q\/(\d+)_[^\s「]+\.md/g)) if (!pub.has(+m[1])) say(id, "根拠の記事が公開可でない", m[0]);
}
console.log("問", all.length, "file", new Set(all.map(q => q.file)).size, "印", JSON.stringify(all.reduce((o, q) => (o[q.印] = (o[q.印] || 0) + 1, o), {})), "根拠の file:line", lines, "route", routes.length, "NG", ng.length);
for (const l of ng) console.log(l);
process.exitCode = ng.length ? 1 : 0;
