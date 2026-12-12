const fs=require('fs');const dir=process.argv[2];
function rep(f,a,b){const p=dir+'/'+f;let s=fs.readFileSync(p,'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' count '+n+' : '+a.slice(0,40));fs.writeFileSync(p,s.replace(a,b));}
// 相談役 12/8（13:48 の報告への返事の 1）：アの 3 本の要確認に決め待ちの 1 行だけ足す（本文は触らない・公開可の印は動かさない）
const T=n=>`  - 食い違い ${n}＝決め待ち（相談役 12/8）：動きと字のどちらを直すかを決めてから、1 回で直す。本文は直していない（公開可の当たり_2026-12-08.md の ア）。\n`;
rep('q/18_shift_how_to_build.md','\n要確認:\n','\n要確認:\n'+T(351));
rep('q/48_notice.md','\n要確認: []\n','\n要確認:\n'+T(321));
rep('q/128_analytics_today.md','\n要確認: []\n','\n要確認:\n'+T(288));
console.log('ok');
