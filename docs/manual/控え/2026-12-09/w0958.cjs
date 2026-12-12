// 12/9 09:58 相談役 12/9：392【重大】（check_pay の役の柵の穴）を 残っている → 直った（mig 0288・門 h22・本番の写し walk_e11a）
// 使い方：node w0958.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,60));fs.writeFileSync(P(f),s.replace(a,()=>b));}
// 1. 食い違い.md
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 const m=s.match(/^\| 392 \|.*$/m);if(!m)throw new Error('392 が無い');const c=m[0].split('|');
 const old=c[7].trim();if(!old.startsWith('残っている（注・相談役 12/9：mig 0288'))throw new Error('392 の状態が想定と違う：'+old);
 c[7]=' 直った：mig 0288（12/9 07:42:44 本番の DB）・門 h22 2 連緑・push b52542e1・ビルド b5rs4OYal-l0GWUsN02y_。本番の画面で確かめ済み（相談役 12/9）・画面だけ・店長の現金とカード（写し docs/tmp/walk_e11a_runs/20261209-094325_all/＝we11a_cash_paymodal_cash・we11a_card_paymodal_card ほか・log.txt:63＝check_pay の監査の行に上書きの印が無い・log.txt:87 全 39 件 OK）。注：断る側は画面に道が無い＝試走 468 件で確かめた。スタッフの入金の写しは未（写し ② で・log.txt:88 で staffcash の場面は飛んだ）（前：'+old+'） ';
 s=s.replace(m[0],()=>c.join('|'));fs.writeFileSync(P(f),s);}
// 2. wake.tsv（手つかずから 392 を外す）
{const f='build/道具/wake.tsv';const s=fs.readFileSync(P(f),'utf8');const m=s.match(/^手つかず\t(.*)$/m);if(!m)throw new Error('手つかずが無い');
 const a=m[1].split('・');if(!a.includes('392'))throw new Error('wake に 392 が無い');rep(f,m[0],'手つかず\t'+a.filter(x=>x!=='392').join('・'));}
// 3. matome.cjs
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 07:50（相談役 12\/9 朝）.*$/m);if(!a)throw new Error('matome の 07:50 の行が無い');
 rep(f,a[0],'- 12/09 09:58（相談役 12/9）：**392 を残っている → 直った**（入金の柵 mig 0288・12/9 07:42:44 本番の DB・門 h22 2 連緑・push b52542e1・本番の画面で確かめ済み（相談役 12/9）・画面だけ・店長の現金とカード・断る側は画面に道が無い＝試走 468 件・スタッフの入金の写しは未＝写し ②）。\n'+a[0]);}
// 4. 突き合わせ → 版 11
{const f='突き合わせ_残りと束_2026-12-07.md';
 rep(f,'# 【重大】の残り 34 件と、これから作る束の突き合わせ（2026-12-07 夜便・マニュアル用 CC・版 10）','# 【重大】の残り 33 件と、これから作る束の突き合わせ（2026-12-07 夜便・マニュアル用 CC・版 11）');
 rep(f,'- 版 10（2026-12-09 03:52','- 版 11（2026-12-09 09:58・相談役 12/9）：392 を直った（入金の柵 mig 0288・12/9 07:42:44 本番の DB・門 h22・本番の写し walk_e11a）＝1 節の 392 の行の頭に「直った 12/9」・3 節の入金の柵を 0・計 33。版 10 は 控え/2026-12-09/0958前/。\n- 版 10（2026-12-09 03:52');
 rep(f,'| 392（12/8 夜 足し） |','| 392（12/8 夜 足し・直った 12/9・数から外す） |');
 rep(f,'| 入金の柵（0288）（12/8 夜 足し） | 1（392） |\n| 計 | 34 |','| 入金の柵（0288）（12/8 夜 足し） | 0（392 は 12/9 に直った） |\n| 計 | 33 |');
 rep(f,'- 状態（版 10）：残っている 32・一部直った 2（249・195）。374 は直った（12/9）。','- 状態（版 10）：残っている 32・一部直った 2（249・195）。374 は直った（12/9）。\n- 状態（版 11）：残っている 31・一部直った 2（249・195）。392 は直った（12/9）。');}
console.log('ok');
