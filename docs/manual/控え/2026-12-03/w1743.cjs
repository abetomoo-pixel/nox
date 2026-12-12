const fs=require('fs');const dir=process.argv[2];
function rep(f,a,b){const p=dir+'/'+f;let s=fs.readFileSync(p,'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' count '+n);fs.writeFileSync(p,s.replace(a,b));}
rep('食い違い.md','キャストの画面は OFF の店で /mine に戻す］ | B（個人情報）','キャストの画面は OFF の店で /mine に戻す（app/mine/ranking/page.tsx:44）・自分の行だけを出すのは :50・「N 人中」の数はサーバで数える（:54-56）（相談役 17:43 の足し）］ | B（個人情報）');
rep('洗い出し_直った_2026-12-03.md','「N 人中」の数え方の diff は答えに無い＝12/1 の写し「2人中」が根拠） | 行で確かめた（関数は開発の CC の読み） |','「N 人中」の数はサーバで数える＝app/mine/ranking/page.tsx:54-56・自分の行だけ＝:50・OFF で /mine に戻す＝:44（相談役 17:43 の足し）・写しは 12/1 の「2人中」） | 行で確かめた（関数と画面は開発の CC の読み） |');
rep('洗い出し_直った_2026-12-03.md','279 は関数が埋まった（「N 人中」の diff は答えに無い・写しで確かめ済みのまま）。','279 は関数が埋まった（「N 人中」の diff は答えに無い・写しで確かめ済みのまま）→17:43 の足しで「N 人中」も埋まった（page.tsx:54-56）。');
