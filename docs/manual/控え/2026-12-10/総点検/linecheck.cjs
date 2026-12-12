// node linecheck.cjs 番号,…  … 根拠の欄（前の根拠を外す）の file:行 ごとに、その字が食い違い.md に初めて入ったコミットの木から HEAD へ行を写す
const fs = require('fs'); const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const sh = (c) => { try { return cp.execSync(c, { cwd: R, maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return e.stdout ? e.stdout.toString() : ''; } };
const files = sh('git ls-files').split('\n');
const want = process.argv[2].split(',');
const L = fs.readFileSync(R + '/docs/manual/食い違い.md', 'utf8').split('\n');
const strip = (s) => { let o = '', d = 0; for (let i = 0; i < s.length; i++) { if (s.startsWith('（前：', i) || s.startsWith('（前の根拠：', i)) { d++; continue; } if (d > 0) { if (s[i] === '（') d++; else if (s[i] === '）') d--; continue; } o += s[i]; } return o; };
const baseCache = {};
const KD = R + '/docs/manual/控え';
const snaps = (() => { const out = []; for (const d of fs.readdirSync(KD)) { if (!/^2026-\d\d-\d\d$/.test(d)) continue; for (const t of fs.readdirSync(KD + '/' + d)) { const m = t.match(/(\d{4})/); const f = KD + '/' + d + '/' + t + '/食い違い.md'; if (m && fs.existsSync(f)) out.push({ at: d + ' ' + m[1].slice(0, 2) + ':' + m[1].slice(2), f }); } } return out.sort((a, b) => a.at < b.at ? -1 : 1); })();
const snapText = {};
function baseOf(token) {
  if (baseCache[token]) return baseCache[token];
  let at = null;
  for (const sn of snaps) { const t = snapText[sn.f] ??= fs.readFileSync(sn.f, 'utf8'); if (t.includes(token)) { at = sn.at; break; } }
  if (!at) return baseCache[token] = 'HEAD';
  const h = sh('git rev-list -1 --before="' + at + ' +0900" main').trim();
  return baseCache[token] = h || 'HEAD';
}
function mapLine(base, p, n) {
  const B = sh(`git show ${base}:"${p}"`); const H = sh(`git show HEAD:"${p}"`);
  if (!B) return { st: 'その木に無い', bt: '', ht: '' };
  if (!H) return { st: '今の木に無い', bt: '', ht: '' };
  const BL = B.split('\n'), HL = H.split('\n');
  const bt = (BL[n - 1] ?? '').trim();
  if (base === 'HEAD') return { st: '同じ', to: n, bt, ht: bt };
  const d = sh(`git diff -U0 ${base} HEAD -- "${p}"`);
  let off = 0, changed = false;
  for (const m of d.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    const a = +m[1], an = m[2] == null ? 1 : +m[2], bn = m[4] == null ? 1 : +m[4];
    if (an === 0) { if (a < n) off += bn; continue; }
    const aEnd = a + an - 1;
    if (n > aEnd) { off += bn - an; continue; }
    if (n >= a) changed = true; break;
  }
  if (changed) { const hit = bt.length > 10 ? HL.findIndex(t => t.trim() === bt) + 1 : 0; return { st: '字が替わった', to: hit || null, bt, ht: hit ? bt : '' }; }
  return { st: off ? 'ずれ' : '同じ', to: n + off, bt, ht: (HL[n + off - 1] ?? '').trim() };
}
for (const l of L) {
  const m = l.match(/^[|] (\d+) [|]/); if (!m || !want.includes(m[1])) continue;
  const c = l.split('|'); const s = strip(c[5]);
  console.log(`#### ${m[1]} ${c[2].trim().slice(0, 40)}｜動き：${c[4].trim().slice(0, 90)}`);
  let last = null;
  for (const tok of s.split(/(?=・)|(?=（)|(?=＝)|(?=、)|(?= )/)) {
    const t = tok.replace(/^[・（＝、 ]+/, '');
    const fm = t.match(/^((?:[A-Za-z0-9_\-()[\]\/.]+\/)?[A-Za-z0-9_\-[\]]+\.(?:tsx|ts))(?::(\d+)(?:[-〜](\d+))?)?/);
    let p = null, a = null, rawTok = null;
    if (fm) { const cand = files.filter(f => f === fm[1] || f.endsWith('/' + fm[1])); if (cand.length !== 1) { console.log(`  ${fm[1]}：パスが 1 つに決まらない（${cand.length}）`); last = null; continue; } last = { p: cand[0], name: fm[1] }; if (!fm[2]) continue; a = +fm[2]; rawTok = `${fm[1]}:${fm[2]}`; p = cand[0]; }
    else { const nm = t.match(/^:?(\d+)(?:[-〜](\d+))?(?=$|[^\d])/); if (!nm || !last) continue; a = +nm[1]; p = last.p; rawTok = `${last.name}:`; }
    const base = baseOf(rawTok.endsWith(':') ? rawTok + a : rawTok);
    const r = mapLine(base, p, a);
    console.log(`  ${p.split('/').pop()}:${a} [${base.slice(0, 8)}] ${r.st}${r.to && r.to !== a ? ' → ' + r.to : ''}｜前：${r.bt.slice(0, 70)}${r.st === '字が替わった' ? '' : ''}`);
  }
}
