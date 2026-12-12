// 【重大】の外の「残っている」「一部直った」の行を 1 枚の表に（機械で並べる分）
const fs = require('fs'); const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const S = __dirname;
const rows = fs.readFileSync(S + '/rows.tsv', 'utf8').split('\n').map(l => l.split('\t')).filter(r => r[1] === '外');
const mig = Object.fromEntries(fs.readFileSync(S + '/mig_out.tsv', 'utf8').split('\n').filter(Boolean).map(l => { const p = l.split('\t'); return [p[0], p[2]]; }));
const q = Object.fromEntries(fs.readFileSync(S + '/q_out.tsv', 'utf8').split('\n').filter(Boolean).map(l => { const p = l.split('\t'); return [p[0], p[3]]; }));
const changed = new Set(cp.execSync('git diff --name-only fbf19e0c HEAD', { cwd: R }).toString().split('\n').filter(Boolean));
const files = cp.execSync('git ls-files', { cwd: R, maxBuffer: 1 << 26 }).toString().split('\n');
const h26 = new Set('114,53,336,140,177,35,108,270,319,280,259,375,356,9,199,381,379,162,167,169,231,325,329,191,193,219,218,105,131,278,139,267,268,328,59,79,82,96,212,311,127,163,51,203,208,229,117,181,299,301,302,228,75,289,292,305,308,309,91,50,306,318,217,220,223,225,226,68,266,264,330,46,47,49,282,326,100,151,310,34,179,303,116,290,291,293,294,304,307,227,172,107,115,224,265,298,321,327,337,351,377,385,386,387,393,396,350,69'.split(','));
const strip = (s) => { let o = '', d = 0; for (let i = 0; i < s.length; i++) { if (s.startsWith('（前：', i) || s.startsWith('（前の根拠：', i)) { d++; continue; } if (d > 0) { if (s[i] === '（') d++; else if (s[i] === '）') d--; continue; } o += s[i]; } return o; };
const out = ['| n | 状態 | 根拠の mig（最後の定義が後＝★） | 説明の「」の字（今の木にある数／かけらの数） | 根拠のファイルで 12/8 13:54 より後に替わった物（行の番号が古い見込み） | 洗い出し_門h26 |', '|---|---|---|---|---|---|'];
let nCh = 0;
for (const r of rows) {
  const s = strip(r[4]);
  const bases = [...new Set([...s.matchAll(/([A-Za-z0-9_\-[\]]+\.(?:tsx|ts))/g)].map(m => m[1]))];
  const ch = bases.filter(b => { const c = files.filter(f => f.endsWith('/' + b) || f === b); return c.some(f => changed.has(f)); });
  if (ch.length) nCh++;
  out.push(`| ${r[0]} | ${r[2]} | ${mig[r[0]] ? mig[r[0]].replace(/\|/g, '／').slice(0, 220) : '（mig なし）'} | ${q[r[0]] ?? '字なし'} | ${ch.length ? ch.join('・') : '—'} | ${h26.has(r[0]) ? '追っている' : '—'} |`);
}
fs.writeFileSync(S + '/outer_table.md', out.join('\n') + '\n');
console.log('行', rows.length, '替わったファイルがある行', nCh, '門h26 で追っている', rows.filter(r => h26.has(r[0])).length);
