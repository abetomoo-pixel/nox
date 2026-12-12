// 前書きに【画面の写し待ち】のある記事と、その項目を抜く（読むだけ）
const fs=require('fs');const D=process.argv[2]+'/q';let n=0,items=0;const out=[];
for(const f of fs.readdirSync(D).filter(f=>f.endsWith('.md')).sort((a,b)=>parseInt(a)-parseInt(b))){
 const t=fs.readFileSync(D+'/'+f,'utf8');const fm=t.split(/^---\s*$/m)[1]||'';
 if(!fm.includes('【画面の写し待ち】'))continue;n++;
 const s=(t.match(/^状態:\s*(.+)$/m)||[])[1];const q=(t.match(/^問い:\s*(.+)$/m)||[])[1];const g=(t.match(/^画面:\s*(.+)$/m)||[])[1];
 out.push(`## ${f}｜${s}｜${q}｜画面:${g}`);
 for(const l of fm.split('\n'))if(l.includes('【画面の写し待ち】')){items++;out.push(l.slice(0,600));}
}
console.log('記事',n,'項目',items);fs.writeFileSync(process.argv[3],out.join('\n'));
