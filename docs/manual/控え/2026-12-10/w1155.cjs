// 公開の見込み.md の「記事ごと」の表を mikomi の出力で差し替える（相談役 12/10 11:55）
const fs=require('fs');const f='公開の見込み.md';const L=fs.readFileSync(f,'utf8').split('\n');
const out=fs.readFileSync('控え/2026-12-10/mikomi_1150_出力.md','utf8').split('\n').filter(l=>l.startsWith('|'));
const h=L.indexOf('## 記事ごと');if(h<0||L.indexOf('## 記事ごと',h+1)>=0)throw 1;
let a=h+1;while(!L[a].startsWith('|'))a++;let b=a;while(b<L.length&&L[b].startsWith('|'))b++;
for(let i=b;i<L.length&&!L[i].startsWith('## ');i++)if(L[i].startsWith('|'))throw 2; // 表は 1 つだけ
const before=b-a;L.splice(a,before,...out);
const i2=L.findIndex(l=>l.startsWith('- 作った日：'));if(i2!==2)throw 3;
L.splice(i2+1,0,'- **12/10 に mikomi の出力で「記事ごと」の表を書き直した**（新しい行 11・前からの記事 7 行が変わった・訳は 報告_2026-11-29.md の §101 の表・元＝控え/2026-12-10/mikomi_1150_出力.md・相談役 12/10 11:55）。下の節の数と見込みの文は書いた時のまま。');
fs.writeFileSync(f,L.join('\n'));console.log('表の行 前',before,'後',out.length);
