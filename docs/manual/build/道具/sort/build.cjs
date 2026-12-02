const fs=require('fs');const path=require('path');
const src=fs.readFileSync(process.argv[2],'utf8');
const titles={};for(const l of src.split(/\r?\n/)){const m=l.match(/^(\d\d)｜(.+)$/);if(m)titles[m[1]]=m[2];}
const rows={};const ng=[];
for(const f of ['A','B','C','D','E','F']){const t=fs.readFileSync(f+'.md','utf8');let inNg=false;
 for(const l of t.split(/\r?\n/)){ if(/^NG:/.test(l)){inNg=true;continue;} if(/^(休憩|通し|初回料金)/.test(l)){inNg=false;}
  const m=l.match(/^\| (\d\d-\d\d) \|/); if(m){rows[m[1]]=l;continue;}
  if(inNg&&/^- \d\d-\d\d/.test(l)) ng.push(l);}}
let out=[];const keys=Object.keys(rows).sort();
const cnt={ア:0,イ:0,ウ:0},chk={};const pri={1:0,2:0,3:0};
for(const k of keys){const c=rows[k].split('|').map(s=>s.trim());cnt[c[2][0]]++;chk[c[3]]=(chk[c[3]]||0)+1;pri[c[6]]++;}
out.push(`件数：${keys.length}／種類 ア ${cnt['ア']}・イ ${cnt['イ']}・ウ ${cnt['ウ']}／確かめ ${Object.entries(chk).map(([k,v])=>k+' '+v).join('・')}／優先 1＝${pri[1]}・2＝${pri[2]}・3＝${pri[3]}`,'');
for(const s of Object.keys(titles).sort()){out.push(`## ${s}｜${titles[s]}`,'','| 番号 | 種類 | 確かめ | 根拠 | 見出しの案 | 優先 |','|---|---|---|---|---|---|');
 for(const k of keys.filter(k=>k.startsWith(s+'-')))out.push(rows[k]);out.push('');}
fs.writeFileSync('table.md',out.join('\n'));fs.writeFileSync('ng.md',ng.join('\n'));
console.log(out[0]);console.log('ng',ng.length);
const missing=[];for(let s=1;s<=27;s++)for(let i=1;i<=10;i++){const k=String(s).padStart(2,'0')+'-'+String(i).padStart(2,'0');if(!rows[k])missing.push(k);}console.log('missing',missing.join(','));
