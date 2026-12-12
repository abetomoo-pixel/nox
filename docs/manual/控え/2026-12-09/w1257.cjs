// 12/9 相談役 12/9（3 つ足す）：120・194 を直った・89 を一部直った・50:70 と 163:24 を直す
// 使い方：node w1257.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,50));fs.writeFileSync(P(f),s.replace(a,()=>b));}
const W='docs/tmp/walk_e12_runs/';const SHO='本番の画面で確かめ済み（相談役 12/9）・画面だけ［下書きの CC の 1 回目・門 h23・12/9 12:18 本番］';
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 const st=(n,body)=>{const m=s.match(new RegExp('^[|] '+n+' [|].*$','m'));if(!m)throw new Error(n+' が無い');const c=m[0].split('|');const o=c[7].trim();if(!o.startsWith('残っている'))throw new Error(n+' の状態');c[7]=' '+body+'（前：'+o+'） ';s=s.replace(m[0],()=>c.join('|'));};
 st(120,'直った：'+SHO+'＝店長でマスタ › スタッフ・システム › レシート・プリンタ を開くと、「領収書の発行者（簡易インボイス）」の法人名・屋号・但し書きの既定の 3 つの欄と「保存」が押せない形（写し '+W+'20261209-124946_s120/we12_s120_mgr_issuer_w1280_prod.png・log.txt:24＝流し直しの回）');
 st(194,'直った：'+SHO+'＝シフト作成 › ② シフト配置 の説明が「上で希望を処理し（承認／調整＝送り返し（本人確認）か確定／見送り）、…」になった（写し '+W+'20261209-123154_all/we12_moji_194・log.txt:111）。ボタン「差し戻す」は元から送り返し中の行を店に戻す操作の名で、食い違いは説明の字の側＝説明が「送り返し」になって当たりが消えた。ボタンは写しに無い（承認待ちなし）');
 st(89,'一部直った：'+SHO+'＝本人の「自分の情報を編集」（/staff/me/profile）のパスワードの節が「ログイン画面の「パスワードをお忘れの方」から」になった（写し '+W+'20261209-123154_all/we12_moji_89・log.txt:114）。残る所＝この行の画面（スタッフ › 編集（メールのある人）・staff-board.tsx:321）の字は写しに無い＝絵での確かめ待ち');
 fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 12:53（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の行が無い');
 rep(f,a[0],'- 12/09 12:57（相談役 12/9）：【重大】の外の 120・194 を直った・89 を一部直った（本人の画面は直った・スタッフ › 編集 は写し待ち）（写し walk_e12）。\n'+a[0]);}
rep('q/50_store_info.md','- **店長が「領収書の発行者」を保存すると誤りになる**：法人名・屋号・但し書きの既定はオーナーだけです。','- **店長の画面で「領収書の発行者（簡易インボイス）」の欄と「保存」が押せない**：法人名・屋号・但し書きの既定はオーナーだけが変えます。');
{const f='q/50_store_info.md';let s=fs.readFileSync(P(f),'utf8');const i=s.indexOf('\n---\n',4);s=s.slice(0,i)+'\n  - 2026-12-09（相談役 12/9）：下書きの CC の 1 回目（門 h23）の写し '+W+'20261209-124946_s120/we12_s120_mgr_issuer_w1280_prod.png（店長＝法人名・屋号・但し書きの既定と「保存」が押せない）で、つまずきの「領収書の発行者」を直した（食い違い 120）。'+s.slice(i);fs.writeFileSync(P(f),s);}
rep('q/163_shift_wish_pending.md','  - 「差し戻し」の語が説明とボタンで逆の意味（食い違い 194）。本文は「送り返す」「差し戻す」をボタンの名前どおりに書いた。','  - 食い違い 194 は直った（本番の画面で確かめ済み（相談役 12/9）・写し '+W+'20261209-123154_all/we12_moji_194＝シフト配置の説明が「調整＝送り返し（本人確認）」になった）。本文は「送り返す」「差し戻す」をボタンの名前どおりに書いたまま（ボタン「差し戻す」は送り返し中の行を店に戻す操作）。');
console.log('ok');
