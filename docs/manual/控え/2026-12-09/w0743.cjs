// 12/9 07:43 相談役 12/9 朝（03:52 の報告への返事）：54 の当たる条件に 1 行（状態は動かさない）・159 を一部直った・195 に注・166／158 はそのまま
// 使い方：node w0743.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];
const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,60));fs.writeFileSync(P(f),s.replace(a,()=>b));}
function row(s,n){const m=s.match(new RegExp('^\\| '+n+' \\|.*$','m'));if(!m)throw new Error(n+' が無い');return m[0];}
// 1. 食い違い.md
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 // 54：当たる条件に 1 行（状態は「決めで今のまま」のまま）
 {const r=row(s,'54');const c=r.split('|');
  if(!c[7].trim().startsWith('決めで今のまま'))throw new Error('54 の状態が想定と違う：'+c[7]);
  if(c[9].trim()!=='—')throw new Error('54 の当たる条件が想定と違う：'+c[9]);
  c[9]=' 束 E-2 で動きが替わり（卓の人数を変えても、付いたセットの行は動かない）、説明の字「…伝票ヘッダでの人数変更に自動で追随」と逆になった。字の直しは束 E-3（相談役 12/9 朝） ';
  s=s.replace(r,()=>c.join('|'));}
 // 159：残っている → 一部直った
 {const r=row(s,'159');const c=r.split('|');
  if(c[7].trim()!=='残っている（根拠のファイルは変わっていない）')throw new Error('159 の状態が想定と違う：'+c[7]);
  c[7]=' 一部直った（行で確かめた（開発の CC・下書きの CC 12/8〜12/9）・画面ではまだ見ていない）：d1864ff3＝相席の解除の \'not found\' は「その席は見つかりません（画面を開き直してください）」・\'billing locked\' は BILLING_LOCKED_MSG（register-board.tsx:315-316）・\'off duty\' は offDutyJa（打刻しない店は店の字＝lib/nox/shift/punch-mode.ts:54）。43c50a1f の c＝レジの書込の断りの字を 1 つの部品（registerErrJa）に・ホームのカードは打刻の形を読む（components/nox/pending-card.tsx）。残る所＝画面ではまだ見ていない（打刻しない店の断り・相席の解除の断り・契約で止まった時＝束 E-2 版 2 の写しに 159 の字が無い）（相談役 12/9 朝）（前：残っている（根拠のファイルは変わっていない）） ';
  s=s.replace(r,()=>c.join('|'));}
 // 195：注
 {const r=row(s,'195');const c=r.split('|');
  if(!c[7].trim().startsWith('一部直った'))throw new Error('195 の状態が想定と違う：'+c[7]);
  c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9 朝：残る所は下書きの CC の 1 件 1 本＝今日の門に乗せる見込み・状態はまだ動かさない） ';
  s=s.replace(r,()=>c.join('|'));}
 fs.writeFileSync(P(f),s);}
// 2. matome.cjs（12/09 03:52 の行の頭に足す）
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 03:52（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の 03:52 の行が無い');
 rep(f,a[0],'- 12/09 07:43（相談役 12/9 朝）：【重大】の外の 159 を残っている → 一部直った（行で確かめた・画面ではまだ見ていない）。54 は状態を動かさず当たる条件に 1 行（束 E-2 で説明の字と動きが逆になった・字の直しは束 E-3）。195 に注（残る所は下書きの CC の 1 件 1 本＝今日の門に乗せる見込み）。166・158 は直ったのまま。\n'+a[0]);}
// 3. 突き合わせ（版 10 の状態の行の下に注）
{const f='突き合わせ_残りと束_2026-12-07.md';
 rep(f,'- 状態（版 10）：残っている 32・一部直った 2（249・195）。374 は直った（12/9）。','- 状態（版 10）：残っている 32・一部直った 2（249・195）。374 は直った（12/9）。\n  - 注（相談役 12/9 朝）：一部直った 2 件（249・195）で合っている。195 の残る所は下書きの CC の 1 件 1 本（今日の門に乗せる見込み）。');}
// 4. 洗い出し（5 節の後に相談役の答え）
{const f='洗い出し_束E2_2026-12-08.md';const s=fs.readFileSync(P(f),'utf8');
 const r=s.match(/^\| 159 \| 残っている \| \*\*直った の見込み.*$/m);if(!r)throw new Error('洗い出し 5 節の 159 の行が無い');
 rep(f,r[0],r[0]+'\n\n- 相談役 12/9 朝の答え（当てた＝控え/2026-12-09/w0743.cjs）：54＝状態は動かさず当たる条件に 1 行（束 E-2 で説明の字と動きが逆になった・字の直しは束 E-3）／159＝一部直った（行で確かめた・画面ではまだ見ていない）／166・158＝直ったのまま（166 の「3→2→3 と続けて動かす写しは無い」の注はそのまま）。');}
console.log('ok');
