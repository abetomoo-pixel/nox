// node quote.cjs <重|外|番号,…>  … 説明の文の「」の字（… で切ったかけら 6 字以上）が、今の木（app・components・lib・docs/legal）にあるかを数える
const fs = require('fs'); const cp = require('child_process'); const path = require('path');
const R = 'C:/Users/abet/Dropbox/cloude/nox';
const files = cp.execSync('git ls-files app components lib docs/legal', { cwd: R, maxBuffer: 1 << 26 }).toString().split('\n').filter(f => /\.(tsx?|md)$/.test(f));
const texts = files.map(f => [f, fs.readFileSync(path.join(R, f), 'utf8')]);
const norm = (s) => s.replace(/\s+/g, ' ');
const L = fs.readFileSync(R + '/docs/manual/食い違い.md', 'utf8').split('\n');
const sel = process.argv[2];
const out = [];
for (const l of L) {
  const m = l.match(/^[|] (\d+) [|]/); if (!m) continue; const c = l.split('|'); if (c.length !== 11) continue;
  const st = c[7].trim(); const heavy = c[2].includes('【重大】'); const n = m[1];
  const k = st.startsWith('残っている') ? '残' : st.startsWith('一部直った') ? '一部' : null; if (!k) continue;
  if (sel === '重' && (!heavy || n === '407')) continue; if (sel === '外' && heavy) continue;
  if (sel !== '重' && sel !== '外' && !sel.split(',').includes(n)) continue;
  const qs = [...c[3].matchAll(/「([^「」]*(?:「[^「」]*」[^「」]*)*)」/g)].map(x => x[1]);
  const frags = qs.flatMap(q => q.split(/…|\.\.\.|／|＝/)).map(x => x.trim()).filter(x => x.length >= 6);
  const res = frags.map(fr => { const hit = texts.filter(([f, t]) => norm(t).includes(norm(fr))).map(([f]) => f.split('/').pop()); return [fr.slice(0, 40), hit.length, hit.slice(0, 3).join(',')]; });
  const found = res.filter(r => r[1] > 0).length;
  out.push(`${n}\t${k}\t${heavy ? '重' : '外'}\t${frags.length ? found + '/' + frags.length : '字なし'}\t` + res.map(r => `「${r[0]}」=${r[1]}${r[2] ? '(' + r[2] + ')' : ''}`).join(' ／ '));
}
console.log(out.join('\n'));
