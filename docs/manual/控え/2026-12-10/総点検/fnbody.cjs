// node fnbody.cjs <mig の名の頭> <関数名>  … その mig の中の関数の本体（create から $function$; / $$; まで）を出す
const fs = require('fs'); const path = require('path');
const D = 'C:/Users/abet/Dropbox/cloude/nox/supabase/migrations';
const [key, fn] = process.argv.slice(2);
const f = fs.readdirSync(D).find(x => x.startsWith(key));
const L = fs.readFileSync(path.join(D, f), 'utf8').split('\n');
const re = new RegExp('create\\s+(or\\s+replace\\s+)?function\\s+(public\\.)?' + fn + '\\s*\\(', 'i');
const i = L.findIndex(l => re.test(l)); if (i < 0) { console.log('無い'); process.exit(); }
let tag = null; const out = [];
for (let j = i; j < L.length; j++) {
  out.push(L[j]);
  const m = L[j].match(/(\$[a-z_]*\$)/i);
  if (m) { if (!tag) { tag = m[1]; if (L[j].split(tag).length > 2) break; } else if (L[j].includes(tag)) break; }
}
console.log(out.join('\n'));
