const fs=require('fs');const ART=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));const MODE=process.argv[3];
const rows={};for(const l of fs.readFileSync('食い違い.md','utf8').split('\n')){if(!/^\| \d+ \|/.test(l))continue;const c=l.split('|');rows[c[1].trim()]=c;}
const files={};for(const f of fs.readdirSync('q'))files[f.split('_')[0].replace(/^0+/,'')]=f;
const SEG={231:['登録に失敗:'],350:['今日のシフト'],116:['LINE で送る']};
const P14=new Set('6 7 19 24 44 61 64 84 96 97 172 196 216 232'.split(' '));
const pairs={};const add=(a,n,w,kw)=>{const k=a+'-'+n;(pairs[k]=pairs[k]||{a:+a,pub:false,n:+n,w:[],kw:[]});pairs[k].w.includes(w)||pairs[k].w.push(w);if(kw)pairs[k].kw.push(...kw);};
for(const [n,cell] of Object.entries(ART)){if(!cell)continue;
 for(const part of cell.split('／')){
  let m;if((m=part.match(/^([^（]*)（字）$/)))for(const a of m[1].split('・'))add(a.replace('★',''),n,'字');
  else if((m=part.match(/^([^（]*)（要確認に番号）$/)))for(const a of m[1].split('・'))add(a.replace('★',''),n,'番号');
  else if((m=part.match(/^手で探した：(?!無し)([^（]*)（(.*)）$/))){const kws=m[2].split(/・(?![^「]*」)/).map(x=>x.replace(/＝.*$/,'').trim()).filter(Boolean);for(const a of m[1].split('・'))add(a.replace('★',''),n,'手',kws);}
 }}
const out=[];let cnt=0;
for(const p of Object.values(pairs).sort((x,y)=>x.a-y.a||x.n-y.n)){const s=fs.readFileSync('q/'+files[p.a],'utf8');const pub=/^状態: 公開可/m.test(s);
 if(MODE==='p14'&&!(pub&&P14.has(String(p.a))))continue;if(MODE==='draft'&&pub)continue;cnt++;
 const L=s.split('\n');const end=L.findIndex((l,i)=>i>0&&l==='---');const c=rows[p.n];
 const qs=[...(c[3]+' '+c[2]).matchAll(/「([^「」]+)」/g)].map(m=>m[1]);const segs=SEG[p.n]||[...new Set(qs.flatMap(q=>q.split(/…|\.\.\./)).map(x=>x.trim()).filter(x=>x.length>=6))];
 const hit=[];L.forEach((l,i)=>{if(i<=end){if(p.w.includes('番号')&&new RegExp('食い違い[ ]?'+p.n+'(?![0-9])|#'+p.n+'(?![0-9])').test(l))hit.push(`:${i+1}（要確認）`);return;}
  if((p.w.includes('字')&&segs.some(x=>l.includes(x)))||(p.w.includes('手')&&p.kw.some(x=>x&&l.includes(x))))hit.push(`:${i+1} ${l.trim().slice(0,100)}`);});
 out.push(`## ${p.a} × ${p.n}（${p.w.join('＋')}${p.kw.length?' 語:'+p.kw.join(','):''}）\n実際：${c[4].trim().slice(0,140)}\n${hit.join('\n')}`);}
console.log(cnt+' 組');console.log(out.join('\n\n'));
