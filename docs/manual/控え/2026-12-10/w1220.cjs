// 記事 54 の 22 行目に案を当てる（相談役 12/10 12:20 の名指し）
const fs=require('fs');
const md=fs.readFileSync('控え/2026-12-10/54_22の直しの案_1210.md','utf8');
const blocks=[...md.matchAll(/```\n([\s\S]*?)\n```/g)].map(m=>m[1]);if(blocks.length!==2)throw 1;
const [before,after]=blocks;const f='q/54_kiosk_lost.md';const L=fs.readFileSync(f,'utf8').split('\n');
if(L[21]!==before)throw 2;if(L.filter(l=>l===before).length!==1)throw 3;
L[21]=after;fs.writeFileSync(f,L.join('\n'));console.log('ok');
