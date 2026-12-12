// 相談役 12/8（14:16 の報告への返事の 2）：突き合わせの紙の 1 節に「小さい物の分け（見込み）」の欄を足す（元＝食い違い.md の行・開発の CC の紙 candidates39_1208.md の「直し方の案」・docs/tmp/plan_1203/S の下書きの README）
const fs=require('fs');const dir=process.argv[2];const F=dir+'/突き合わせ_残りと束_2026-12-07.md';
const K={
280:'お金の式か権限の判定に触る（見込み・読む許しの決まり payslips_select を作り直す＝S/j_280）',
259:'お金の式か権限の判定に触る（見込み・候補を出す関数 cast_mynumber_discard_candidates を作り直す＝S/b_mynumber）',
353:'お金の式か権限の判定に触る（見込み・再同意の柵＝S/c_terms_gate の README「権限の判定に触れる」）',
375:'お金の式か権限の判定に触る（見込み・push の入口の役割の判定）',
356:'お金の式か権限の判定に触る（見込み・本人セッションの終わり方＝画面と person-end の道）',
9:'お金の式か権限の判定に触る（見込み・割当の開始の月＝set_cast_plan の断り・S/n_9 は「狙いどおり」と書き、同じ月の上書きの断りを見つけた）',
140:'画面の動きだけ（見込み・一括登録の判定 1 行と字＝lib/nox/product-bulk.ts・S/i_140）',
177:'画面の動きだけ（見込み・食い違う時の赤の 1 行＝S/k_177）',
35:'画面の動きだけ（紙の直し方＝画面だけ・mig 無し）',
108:'画面の動きだけ（紙の直し方＝画面だけ・確かめの窓）',
270:'画面の動きだけ（紙の直し方＝画面・mig は要らない）',
319:'画面の動きだけ（紙の直し方の案＝画面と字だけ）',
114:'字だけ（見込み・確かめの窓に 1 文＝S/l_114）',
53:'字だけ（紙の直し方＝字だけ）',
336:'字だけ（紙の直し方＝字だけ・4〜5 か所）'};
const L=fs.readFileSync(F,'utf8').split('\n');const h=L.findIndex(l=>l.startsWith('| 番号 | 元の食い違いの字（1 行） | 重さ | 消える束 |'));if(h<0||L.slice(h+1).some(l=>l.startsWith('| 番号 | 元の食い違いの字（1 行） | 重さ | 消える束 |')))throw new Error('head');
L[h]=L[h]+' 小さい物の分け（見込み） |';L[h+1]=L[h+1]+'---|';let i=h+2,used=0;
for(;i<L.length&&L[i].startsWith('| ');i++){const n=L[i].match(/^\| (\d+)/)[1];const cell=K[n];if(cell)used++;L[i]=L[i]+' '+(cell||'—')+' |';}
if(used!==15)throw new Error('used '+used);
const s3=L.findIndex(l=>l.startsWith('| 小さい物 | 15（'));if(s3<0)throw new Error('s3');
L.splice(s3+1,0,'| └ 小さい物の分け（見込み） | お金の式か権限の判定に触る 6（280・259・353・375・356・9）・画面の動きだけ 6（140・177・35・108・270・319）・字だけ 3（114・53・336） |');
const v=L.findIndex(l=>l.startsWith('- 版 6（2026-12-08 14:16'));L.splice(v,0,'- 版 6 の足し（2026-12-08 14:22・相談役 12/8）：1 節の表に「小さい物の分け（見込み）」の欄を足した（小さい物 15 件＝お金の式か権限の判定に触る／画面の動きだけ／字だけ）。3 節の表にその数の行。元＝食い違い.md の行と開発の CC の紙の「直し方の案」と S の下書きの README。');
fs.writeFileSync(F,L.join('\n'));console.log('ok');
