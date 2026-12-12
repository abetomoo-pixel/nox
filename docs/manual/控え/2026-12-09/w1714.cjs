// 12/9 相談役 12/9：公開可の記事 01 の「別の言い方」から NOX の物でない 2 つ（BANZEN の名・居酒屋／カフェ／レストランの業態）を外す
// 使い方：node w<時刻>.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const f=path.join(process.argv[2],'q/01_initial_setup.md');
let s=fs.readFileSync(f,'utf8');
for(const a of [', BANZENを使い始めるには何から設定すればいいですか？',', 居酒屋・カフェ・バー・レストランで設定方法は違いますか？']){const n=s.split(a).length-1;if(n!==1)throw new Error('当たりが '+n+'：'+a);s=s.replace(a,'');}
const i=s.indexOf('\n---\n',4);if(i<0)throw new Error('区切りが無い');
s=s.slice(0,i)+'\n  - 2026-12-09（相談役 12/9）：別の言い方から NOX の物でない 2 つ（「BANZENを使い始めるには何から設定すればいいですか？」「居酒屋・カフェ・バー・レストランで設定方法は違いますか？」）を外した（11/26 に BANZEN 407 問の言い方を足した時に入った）。'+s.slice(i);
fs.writeFileSync(f,s);console.log('ok');
