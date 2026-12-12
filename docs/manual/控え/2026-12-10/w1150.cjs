// 416 の重さを A に・mikomi の FIX に 53 と 259（相談役 12/10 11:50）
const fs=require('fs');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw new Error('x '+a.slice(0,40));return s.replace(a,b);};
let f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k=0;
L=L.map(l=>{if(!/^[|] 416 [|]/.test(l))return l;const c=l.split('|');if(c.length!==11)throw 1;
 if(c[8].trim()!=='【重大】（相談役 12/10）')throw 2;
 c[8]=' A（相談役 12/10 11:50・初期設定でポイントスライドを選ぶと確定が必ず断られ、店が使い始められない・お金・権限・個人情報には触れない）（前：【重大】（相談役 12/10）） ';k++;return c.join('|');});
if(k!==1)throw 3;fs.writeFileSync(f,L.join('\n'));
f='build/道具/mikomi.cjs';let s=fs.readFileSync(f,'utf8');
const old259='"259":"コードの部分は直った（mig 0261・束 H-1b 0a7d9c7f・11/30 18:54 本番・本番の画面で確かめ済み）・決め（Agoora 12/3＝案 1・事務が終わったら候補）・直しはまだ"';
s=rep(s,old259,'"259":"直った（門 h26・SM 版 4＝mig 0294〜0296・12/9 22:25 本番・本番の画面で確かめ済み・相談役 12/10）"');
if(s.includes('"53":'))throw 4;
s=rep(s,'const FIX = {','const FIX = {"53":"直った（門 h26・SM 版 4・12/9 22:25 本番・本番の画面で確かめ済み・相談役 12/10）",');
fs.writeFileSync(f,s);console.log('ok');
