// node migscan.cjs rows.tsv 外  … 根拠の欄（前の根拠を外す）の mig の参照ごとに、囲む定義と最後の定義を引く。最後が後の物だけ「要」と印
const fs = require('fs'); const path = require('path');
const D = 'C:/Users/abet/Dropbox/cloude/nox/supabase/migrations';
const files = fs.readdirSync(D).filter(f => f.endsWith('.sql')).sort();
const body = Object.fromEntries(files.map(f => [f, fs.readFileSync(path.join(D, f), 'utf8').split('\n')]));
const re = /(create\s+(or\s+replace\s+)?function\s+(public\.)?([a-z0-9_]+))|(create\s+policy\s+"?([^"\s]+)"?\s+on\s+(public\.)?([a-z0-9_]+))|(create\s+table\s+(if\s+not\s+exists\s+)?(public\.)?([a-z0-9_]+))|(alter\s+table\s+(if\s+exists\s+)?(only\s+)?(public\.)?([a-z0-9_]+))|(create\s+(or\s+replace\s+)?view\s+(public\.)?([a-z0-9_]+))/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const defsCache = {};
function defsOf(kind, name) {
  const k = kind + ':' + name; if (defsCache[k]) return defsCache[k];
  const pat = kind === 'function' ? new RegExp('create\\s+(or\\s+replace\\s+)?function\\s+(public\\.)?' + name + '\\s*\\(', 'i')
    : kind === 'function_nl' ? new RegExp('function\\s+(public\\.)?' + name + '\\s*\\(', 'i')
    : kind === 'policy' ? new RegExp('create\\s+policy\\s+"?' + esc(name) + '"?\\s', 'i')
    : kind === 'view' ? new RegExp('view\\s+(public\\.)?' + name + '\\b', 'i')
    : new RegExp('(create\\s+table\\s+(if\\s+not\\s+exists\\s+)?|alter\\s+table\\s+(if\\s+exists\\s+)?(only\\s+)?)(public\\.)?' + name + '\\b', 'i');
  const hits = []; for (const f of files) body[f].forEach((t, i) => { if (pat.test(t) && !/^\s*--/.test(t)) hits.push([f, i + 1]); });
  return defsCache[k] = hits;
}
// CREATE OR REPLACE と FUNCTION が別の行の形も拾う
function fnDefs(name) {
  const a = defsOf('function', name); const hits = [...a];
  for (const f of files) body[f].forEach((t, i) => { if (/^\s*FUNCTION\s+(public\.)?/i.test(t) && new RegExp('FUNCTION\\s+(public\\.)?' + name + '\\s*\\(', 'i').test(t) && /CREATE\s+OR\s+REPLACE\s*$/i.test(body[f][i - 1] || '')) hits.push([f, i]); });
  return hits.sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] - y[1]);
}
function strip(s) { let o = '', d = 0; for (let i = 0; i < s.length; i++) { if (s.startsWith('（前：', i) || s.startsWith('（前の根拠：', i)) { d++; continue; } if (d > 0) { if (s[i] === '（') d++; else if (s[i] === '）') d--; continue; } o += s[i]; } return o; }
const [tsv, sel] = process.argv.slice(2);
const rows = fs.readFileSync(tsv, 'utf8').split('\n').map(l => l.split('\t')).filter(r => r[1] === sel && r[0] !== '407');
let nMig = 0, nNeed = 0;
for (const r of rows) {
  const s = strip(r[4]);
  const refs = [...s.matchAll(/(\d{4}[a-z0-9]*)(?:_[A-Za-z0-9_]+)?(?:\.sql)?:(\d+)/g)];
  const named = [...s.matchAll(/(\d{4}[a-z0-9]*)(?:_[A-Za-z0-9_]+)?(?:\.sql)?（([a-z_][a-z0-9_]+)）/g)];
  if (!refs.length && !named.length) continue; nMig++;
  const lines = [];
  for (const m of refs) {
    const f = files.find(x => x.startsWith(m[1] + '_') || x === m[1] + '.sql'); if (!f) { lines.push(`${m[0]}：mig が無い`); continue; }
    const L = body[f]; let obj = null;
    for (let i = Math.min(+m[2], L.length) - 1; i >= 0; i--) { const x = L[i].match(re); if (x) { obj = x[4] ? ['function', x[4]] : x[6] ? ['policy', x[6]] : x[12] ? ['table', x[12]] : x[17] ? ['table', x[17]] : ['view', x[21]]; break; } if (/^\s*FUNCTION\s+(public\.)?([a-z0-9_]+)\s*\(/i.test(L[i]) && /CREATE\s+OR\s+REPLACE\s*$/i.test(L[i - 1] || '')) { obj = ['function', L[i].match(/FUNCTION\s+(public\.)?([a-z0-9_]+)/i)[2]]; break; } }
    if (!obj) { lines.push(`${m[0]}：囲む定義なし`); continue; }
    const defs = obj[0] === 'function' ? fnDefs(obj[1]) : defsOf(obj[0], obj[1]);
    const last = defs[defs.length - 1]; const later = last && last[0] > f;
    if (later) nNeed++;
    lines.push(`${m[0]}→${obj[0]} ${obj[1]}・最後 ${last ? last[0].slice(0, 30) + ':' + last[1] : '?'}${later ? ' ★要' : ''}`);
  }
  for (const m of named) {
    const f = files.find(x => x.startsWith(m[1] + '_')); const defs = fnDefs(m[2]); const last = defs[defs.length - 1];
    const later = f && last && last[0] > f; if (later) nNeed++;
    lines.push(`${m[1]}（${m[2]}）・最後 ${last ? last[0].slice(0, 30) + ':' + last[1] : '?'}${later ? ' ★要' : ''}`);
  }
  console.log(`${r[0]}\t${r[2]}\t` + [...new Set(lines)].join(' ／ '));
}
console.error(`mig を挙げる行 ${nMig}・★要 ${nNeed}`);
