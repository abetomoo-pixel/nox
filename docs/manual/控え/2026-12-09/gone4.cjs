// h26 と SM の patch で、ファイルごとに「- 行にあって、同じファイルの + 行に無い」画面の字を拾い、記事の本文（根拠・要確認の節の外）に当てる
const fs = require('fs'), path = require('path');
const [p1, p2, qdir, idx] = process.argv.slice(2);
const jp = /[ぁ-んァ-ヶ一-龥]/;
const minus = new Map(); const plus = {};
function segsOf(body) {
  const a = [];
  for (const m of body.matchAll(/>([^<>{}]+)</g)) a.push(m[1]);
  for (const m of body.matchAll(/"([^"]+)"/g)) a.push(m[1]);
  for (const m of body.matchAll(/`([^`]+)`/g)) a.push(m[1]);
  return a.map(s => s.trim()).filter(s => s.length >= 2 && jp.test(s));
}
for (const p of [p1, p2]) {
  let f = '';
  for (const l of fs.readFileSync(p, 'utf8').split('\n')) {
    if (l.startsWith('+++ ')) { f = l.slice(6); continue; }
    if (l.startsWith('--- ')) continue;
    if (/^(scripts|docs)\//.test(f)) continue;
    const body = l.slice(1).replace(/\{\/\*.*?\*\/\}/g, '').replace(/\/\*.*?\*\//g, '').replace(/\/\/ .*$/, '');
    if (l.startsWith('-')) for (const s of segsOf(body)) { const k = f + '\u0000' + s; if (!minus.has(k)) minus.set(k, [s, f]); }
    else if (l.startsWith('+')) (plus[f] = plus[f] || []).push(body);
  }
}
const gone = [...minus.values()].filter(([s, f]) => !((plus[f] || []).join('\n').includes(s)));
const ix = idx ? fs.readFileSync(idx, 'utf8') : '';
const out = [];
for (const n of fs.readdirSync(qdir).filter(n => n.endsWith('.md'))) {
  const t = fs.readFileSync(path.join(qdir, n), 'utf8'); const pub = /状態: *公開可/.test(t);
  let inK = false;
  t.split('\n').forEach((ln, i) => {
    if (/^#/.test(ln)) inK = /根拠|要確認/.test(ln);
    if (inK) return;
    for (const [s, f] of gone) {
      if (ln.includes('「' + s + '」') || (s.length >= 6 && ln.includes(s)))
        out.push([n.replace('.md', '') + ':' + (i + 1), pub ? '公開可' : '下書き', ix.includes(s) ? '束に有る' : '束に無い', s, f.replace(/^.*\//, '')].join('\t'));
    }
  });
}
console.log('消える字 ' + gone.length + ' 当たり ' + out.length);
console.log(out.join('\n'));
fs.writeFileSync(process.argv[6] || 'gone_list.tsv', gone.map(([s, f]) => f + '\t' + s).join('\n'));
