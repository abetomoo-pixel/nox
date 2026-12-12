// 12/9 相談役 12/9（問い 7・8 の答え）：224 に注（履歴の英字の直しは未・下書きの CC の 3 回目に入れる・状態は動かさない）・点検に答えを入れる
// 使い方：node w<時刻>.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');const m=s.match(/^[|] 224 [|].*$/m);if(!m)throw new Error('224 が無い');const c=m[0].split('|');
 if(!c[7].trim().startsWith('残っている'))throw new Error('224 の状態が想定と違う：'+c[7]);
 c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9：履歴の英字（shift.auto_confirm）の和文の直しは未＝今の木の lib/nox/audit/action-label.ts に無い・下書きの CC の 3 回目に入れる（相談役から頼む）。新しい番号は付けず 224 の残りとして持つ。状態は動かさない） ';
 s=s.replace(m[0],()=>c.join('|'));fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';let s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 午前 2（相談役 12\/9・Agoora の決め）.*$/m);if(!a)throw new Error('matome の行が無い');
 s=s.replace(a[0],()=>'- 12/09 昼（相談役 12/9）：224 に注（履歴の英字 shift.auto_confirm の和文の直しは未・下書きの CC の 3 回目に入れる・224 の残りとして持つ）。状態は動かしていない。\n'+a[0]);fs.writeFileSync(P(f),s);}
{const f='点検_初日の記事_2026-12-09.md';let s=fs.readFileSync(P(f),'utf8');s=s.replace(/\n*$/,'\n')+'\n## 7. 問いの答え（相談役 12/9）\n\n7. 235 は、2 回目の束が本番に出て写しを見た後に公開してよい。残る所（292・308 の一部）は本文に書かず、要確認の注に留める。\n8. 224 の履歴の英字の和文の直しは、下書きの CC の 3 回目に足す（相談役から頼む）。食い違い 224 の注に書いた。新しい番号は付けず、224 の残りとして持つ（同じ行の「実際の動き」に、もう「変更履歴に shift.auto_confirm が英語のまま出る」がある＝同じ食い違いの残り）。状態は動かしていない。\n';fs.writeFileSync(P(f),s);}
console.log('ok');
