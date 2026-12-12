// 378 を直ったへ・377 に 1 行・引き継ぎに決まり（相談役 12/10 12:15）
const fs=require('fs');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw new Error('x '+a.slice(0,40));return s.replace(a,b);};
let f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k3=0,k7=0;
const log='docs/tmp/plan_1203/S2/check_378_124_1210.log（sha256 117e642aaedf431bbd05439b8d0c074dc838a856d2ef1e95eb22963905bcdc7e）の 11:57:23 の行＝本番の今のビルド ZWf1pLmudNV2DQX_14uXt（門 h26）の /master/system?tab=devices のチャンク page-c6e0db35898d37c9.js に字「操作担当の解除を終えられませんでした（新しいパスワードは発行済みです）。もう一度「認証情報を再発行」を押すか、「無効化」してください」が在る（開発の CC が外から読んだ・12/10）';
L=L.map(l=>{
 if(/^[|] 378 [|]/.test(l)){const c=l.split('|');if(c.length!==11)throw 1;if(c[5].includes('check_378_124'))throw 2;
  c[5]=' '+c[5].trim()+'（12/10 相談役の決め：本番の画面から起こす道が無い＝関数の断り（forbidden・not found）は route が先に止める（route.ts:56・:58・:138・:139）・起きるのは DB の不調の時だけ。ビルドの字＝'+log+'） ';
  const old=c[7].trim();if(!old.startsWith('残っている'))throw 3;
  c[7]=' 直った（行と本番のビルドの字で確かめた・絵なし・相談役 12/10）：束 H-2 41cd28ad の kiosk-device-panel.tsx:167 が operator_closed === false の時に赤の字を出す（297a2595 で行を開いた）（前：'+old+'） ';k3++;return c.join('|');}
 if(/^[|] 377 [|]/.test(l)){const c=l.split('|');if(c.length!==11)throw 4;if(c[5].includes('ビルドの字の確かめ待ち'))throw 5;
  c[5]=' '+c[5].trim()+'（12/10 相談役：本番の画面から起こす道が無い見込み・ビルドの字の確かめ待ち（開発の CC）。届いたら 378 と同じ形にする） ';k7++;return c.join('|');}
 return l;});
if(k3!==1||k7!==1)throw 6;fs.writeFileSync(f,L.join('\n'));
f='引き継ぎ_1207.md';let s=fs.readFileSync(f,'utf8');
s=rep(s,'\n\n## 2. 今の数（12/07 13:36）','\n- ★**「絵なしの直った」は、本番の画面から起こす道が無い物だけに使う**（相談役 12/10 12:15・初めは 378）。字は「直った（行と本番のビルドの字で確かめた・絵なし・相談役 日付）」・根拠の欄に起こす道が無い訳とビルドの字の log。ほかの物は今までどおり、相談役が絵で見た所だけを「直った」にする。\n\n## 2. 今の数（12/07 13:36）');
fs.writeFileSync(f,s);console.log('ok');
