// 12/9 13:00 相談役 12/9（小さい直し 2 つ）：69 の行の置き場を初期設定の STEP 5 に直し注を足す（状態は一部直ったのまま）・写しの頼みに #48（89 の残り）
// 使い方：node w1300.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,50));fs.writeFileSync(P(f),s.replace(a,()=>b));}
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');const m=s.match(/^[|] 69 [|].*$/m);if(!m)throw new Error('69 が無い');const c=m[0].split('|');
 if(!c[7].trim().startsWith('一部直った'))throw new Error('69 の状態');
 const old='店舗設定の「本人の退勤と店の端末から送りを記録するときの額（1 回）」（store-profile-panel.tsx:266・v5.ts:38）';
 if(c[7].split(old).length!==3)throw new Error('69 の置き場の字の数が 2 でない');
 c[7]=c[7].split(old).join('初期設定の STEP 5「送り」の欄の名「本人の退勤と店の端末から送りを記録するときの額（1 回）」（lib/nox/setup/v5.ts:70・:73・setup-wizard.tsx:663）');
 c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9 午後：置き場を直した＝残りの字は店舗設定ではなく初期設定の STEP 5（v5.ts:70・:73）。店舗設定の画面はもう「送りの基本額」にそろっている（下書きの CC の読み docs/tmp/draft_1208/nokori_1209/注_69_1209.md）。残り 2 つ（控除・送りの説明に 1 句足す／初期設定の欄の名を「送りの基本額（1 回）」に）は下書きの CC の 3 回目（r3 の版 7）に入る。状態は一部直ったのまま） ';
 c[5]=c[5].replace('store-profile-panel.tsx:266・lib/nox/setup/v5.ts:38','store-profile-panel.tsx:266・lib/nox/setup/v5.ts:38（12/9：今は v5.ts:70・:73・setup-wizard.tsx:663＝初期設定 STEP 5）');
 s=s.replace(m[0],()=>c.join('|'));fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 12:57（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の行が無い');
 rep(f,a[0],'- 12/09 13:00（相談役 12/9）：69 の残りの置き場を初期設定の STEP 5 に直した（店舗設定はそろっている）・残り 2 つは下書きの CC の 3 回目（r3 の版 7）。状態は一部直ったのまま。\n'+a[0]);}
{const f='写しの頼み_未52_2026-12-08.md';let s=fs.readFileSync(P(f),'utf8');const m=s.match(/^[|] 47 [|].*$/m);if(!m||/^[|] 48 [|]/m.test(s))throw new Error('#47 が無いか #48 が在る');
 s=s.replace(m[0],()=>m[0]+'\n| 48 | スタッフ › （一覧の行）› 編集（メールのある人）のパスワードの案内の字 | 店長・オーナー | 食い違い 89 の残り（「…本人がログイン画面の「パスワードをお忘れの方」から再設定します」の向き・staff-board.tsx:321＝本人の画面は写し we12_moji_89 で直った）（相談役 12/9 足し） | 材料が要る | メールを入れた検査用のスタッフ（編集の窓を開くだけ・保存しない） |');
 const a='- 画面 47（';if(s.split(a).length!==2)throw new Error('数の行が無い');s=s.replace(a,()=>'- 画面 48（12/9 13:00 に #48＝89 の残りのスタッフ › 編集・材料が要る。');fs.writeFileSync(P(f),s);}
console.log('ok');
