// 使い方: node lastdef.cjs <mig の名の頭 4 字か全部> <行>  … その行を囲む定義の名と、同じ物を定義する全 mig を出す
const fs = require('fs'); const path = require('path');
const D = 'C:/Users/abet/Dropbox/cloude/nox/supabase/migrations';
const files = fs.readdirSync(D).filter(f => f.endsWith('.sql')).sort();
const [key, lineS] = process.argv.slice(2); const line = +lineS;
const f = files.find(x => x === key || x.startsWith(key + '_') || x.startsWith(key));
if (!f) { console.log('無い', key); process.exit(); }
const L = fs.readFileSync(path.join(D, f), 'utf8').split('\n');
const re = /(create\s+(or\s+replace\s+)?function\s+(public\.)?([a-z0-9_]+))|(create\s+policy\s+"?([^"\s]+)"?\s+on\s+(public\.)?([a-z0-9_]+))|(create\s+table\s+(if\s+not\s+exists\s+)?(public\.)?([a-z0-9_]+))|(alter\s+table\s+(if\s+exists\s+)?(only\s+)?(public\.)?([a-z0-9_]+))|(create\s+(or\s+replace\s+)?view\s+(public\.)?([a-z0-9_]+))|(create\s+(or\s+replace\s+)?trigger\s+([a-z0-9_]+))/i;
let obj = null;
for (let i = Math.min(line, L.length) - 1; i >= 0; i--) {
  const m = L[i].match(re);
  if (m) { obj = m[4] ? ['function', m[4]] : m[6] ? ['policy', m[6] + ' on ' + m[8]] : m[12] ? ['table', m[12]] : m[17] ? ['alter', m[17]] : m[21] ? ['view', m[21]] : ['trigger', m[24]]; obj.push(i + 1); break; }
}
console.log(f + ':' + line, '→', obj ? obj.join(' ') : '囲む定義なし');
if (!obj) process.exit();
const name = obj[0] === 'policy' ? obj[1].split(' on ')[0] : obj[1];
const pat = obj[0] === 'function' ? new RegExp('create\\s+(or\\s+replace\\s+)?function\\s+(public\\.)?' + name + '\\s*\\(', 'i')
  : obj[0] === 'policy' ? new RegExp('policy\\s+"?' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"?', 'i')
  : obj[0] === 'view' ? new RegExp('view\\s+(public\\.)?' + name + '\\b', 'i')
  : new RegExp('(create\\s+table\\s+(if\\s+not\\s+exists\\s+)?|alter\\s+table\\s+(if\\s+exists\\s+)?(only\\s+)?)(public\\.)?' + name + '\\b', 'i');
const hits = [];
for (const g of files) { const T = fs.readFileSync(path.join(D, g), 'utf8').split('\n'); T.forEach((t, i) => { if (pat.test(t) && !/^\s*--/.test(t)) hits.push(g + ':' + (i + 1)); }); }
console.log('  定義の全部（' + hits.length + '）：' + hits.slice(-6).join(' ／ '));
