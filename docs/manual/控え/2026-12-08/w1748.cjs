// 相談役 12/8（17:46 の報告への返事）：Agoora の公開デモの写し（12/8 17:45 幅 1920・17:47 幅 500 ほど）＝a 幅 375 の窓は確かめ済み／b 新しい番号 384（入店が先の時刻の卓）
// 使い方：node w1748.cjs <docs/manual の置き場>
const fs=require('fs'),path=require('path');const M=process.argv[2];const P=f=>path.join(M,f);
const rd=f=>fs.readFileSync(P(f),'utf8');const wr=(f,t)=>fs.writeFileSync(P(f),t);
const rep=(f,a,b)=>{const t=rd(f);const n=t.split(a).length-1;if(n!==1)throw new Error(f+' 当たり '+n+'：'+a.slice(0,40));wr(f,t.replace(a,()=>b));};
const F113='q/113_split_merge.md';
rep(F113,'  - 写しに無い物（本文には書いていない）：幅 375 の窓・帰った後の延長と人数の変更・','  - 狭い幅の「途中で帰る」の窓（下からせり上がる窓・帰る人数・帰る時刻・この方の分の目安・ボタン 2 つが画面の中）：本番の画面で確かめ済み（相談役 12/8・Agoora の写し＝公開デモ 12/8 17:47 幅 500 ほど）。\n  - 入店が先の時刻の卓では窓が進めない（食い違い 384・束 E-2）：赤い字「入店（19:00）から今までの時刻にしてください」が出て、「この方の分の目安」が「—」のまま（Agoora の写し 12/8 17:45・相談役）。本文の節 C には書いていない。\n  - 写しに無い物（本文には書いていない）：帰った後の延長と人数の変更・');
// 食い違い 374 の印・384 を足す
{const f='食い違い.md';const L=rd(f).split('\n');let hit=0,last=-1;
for(let i=0;i<L.length;i++){const c=L[i].split('|');if(c.length<11||!/^\d+$/.test(c[1].trim()))continue;const n=+c[1].trim();if(n===383)last=i;
 if(n===374){const a='途中で帰るの入口・窓（幅 1280）・';if(c[7].split(a).length!==2)throw new Error('374 印');c[7]=c[7].replace(a,'途中で帰るの入口・窓（幅 1280）・幅 375 相当の窓（相談役 12/8・Agoora の写し＝公開デモ 12/8 17:47 幅 500 ほど）・');L[i]=c.join('|');hit++;}
 if(n===384)throw new Error('384 は在る');}
if(hit!==1||last<0)throw new Error('hit '+hit+' last '+last);
L.splice(last+1,0,'| 384 | レジ › 途中で帰る（入店が今より先の時刻の卓） | （問い 113 の節 C「「帰る時刻」を確かめる」） | 入店が今より先の時刻の卓（写しでは入店 19:00・今 17:45・「滞在0分」）では、窓に赤い字「入店（19:00）から今までの時刻にしてください」が出て、「この方の分の目安」が「—」のままになる＝通る時刻が無く、窓が進めない。入店が先の時刻になる訳は、開発の CC の読み待ち。 | Agoora の公開デモの写し（12/8 17:45 幅 1920・17:47 幅 500 ほど）・相談役 12/8 | Agoora の写し 12/8・相談役 | 残っている（束 E-2） | — | 入店が今より先の時刻の卓（訳は開発の CC の読み待ち）／束＝E-2 |');
wr(f,L.join('\n'));}
console.log('ok');
