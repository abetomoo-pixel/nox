// node ed.cjs file '[["old","new"],...]' [pub]  — 置き換え・日付と HEAD を上げる・pub=1 で公開可
const fs=require('fs');const [,,f,js,pub]=process.argv;let s=fs.readFileSync(f,'utf8');
for(const [a,b] of JSON.parse(js)){ if(a.startsWith('RE:')){const re=new RegExp(a.slice(3),'m');if(!re.test(s)){console.log('NG',a.slice(0,40));continue;}s=s.replace(re,b);} else {if(!s.includes(a)){console.log('NG',a.slice(0,40));continue;}s=s.replace(a,b);} }
s=s.replace(/^確かめた日: .*$/m,'確かめた日: 2026-11-27').replace(/^HEAD: .*$/m,'HEAD: 2c12a961');
if(pub==='1')s=s.replace(/^状態: 下書き$/m,'状態: 公開可');
fs.writeFileSync(f,s);console.log('ok',f);
