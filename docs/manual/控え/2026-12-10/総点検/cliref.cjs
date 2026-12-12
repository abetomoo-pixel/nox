// node cliref.cjs rows.tsv <行番号,…|重|外>  … 根拠の欄の今の参照（「（前：…）」を外す）の file:line を今の木で開いて出す
const fs = require('fs'); const cp = require('child_process');
const R = 'C:/Users/abet/Dropbox/cloude/nox';
const files = cp.execSync('git ls-files', { cwd: R, maxBuffer: 1 << 26 }).toString().split('\n').filter(f => /\.(ts|tsx|md|sql)$/.test(f));
const [tsv, sel] = process.argv.slice(2);
const rows = fs.readFileSync(tsv, 'utf8').split('\n').map(l => l.split('\t'));
const pick = sel === '重' || sel === '外' ? rows.filter(r => r[1] === sel && r[0] !== '407') : rows.filter(r => sel.split(',').includes(r[0]));
function stripPrev(s) { // （前：…） の入れ子を外す
  let out = '', d = 0; for (let i = 0; i < s.length; i++) {
    if (s.startsWith('（前：', i) || s.startsWith('（前の根拠：', i)) { d++; continue; }
    if (d > 0) { if (s[i] === '（') d++; else if (s[i] === '）') d--; continue; } out += s[i]; } return out;
}
for (const r of pick) {
  const s = stripPrev(r[4]);
  console.log('#### ' + r[0] + ' ' + r[2] + ' ' + r[3]);
  let last = null;
  const re = /((?:[A-Za-z0-9_\-()[\]\/.]+\/)?[A-Za-z0-9_\-[\]]+\.(?:tsx|ts|sql|md))((?::[\d\-〜,]+(?:・(?=\d)[\d\-〜,]+)*)?)|(?:(?<=・):?)(\d+(?:-\d+)?)(?=・|$|（)/g;
  // 簡単に：file:lines のかたまりを順に拾い、続く「・数」も同じ file の行とする
  const toks = s.split(/(?=・)|(?=（)|(?=＝)/);
  for (let t of toks) {
    t = t.replace(/^[・（＝]/, '');
    let m = t.match(/^((?:[A-Za-z0-9_\-()[\]\/.]+\/)?[A-Za-z0-9_\-[\]]+\.(?:tsx|ts|sql))(?::([\d\-〜,]+))?/);
    let lines = null;
    if (m) { const base = m[1]; const cand = files.filter(f => f.endsWith('/' + base) || f === base || f.endsWith(base)); last = cand.length === 1 ? cand[0] : cand.length ? cand[0] + (cand.length > 1 ? ' (他 ' + (cand.length - 1) + ')' : '') : '（今の木に無い）' + base; lines = m[2]; }
    else { const n = t.match(/^:?(\d+(?:[-〜]\d+)?)(?=$|[^\d])/); if (n && last) lines = n[1]; else continue; }
    if (!lines || !last || last.startsWith('（')) { if (m) console.log('  ' + last + (lines ? ':' + lines : '（行なし）')); continue; }
    const p = last.replace(/ \(他.*$/, '');
    let L; try { L = fs.readFileSync(R + '/' + p, 'utf8').split('\n'); } catch { console.log('  読めない ' + p); continue; }
    const [a, b] = lines.split(/[-〜]/).map(Number); const e = Math.min(b || a, a + 3);
    for (let i = a; i <= e; i++) console.log('  ' + p.split('/').pop() + ':' + i + ' ' + (L[i - 1] ?? '（行が無い）').trim().slice(0, 150));
  }
}
