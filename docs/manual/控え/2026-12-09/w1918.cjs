// 12/9 相談役：412 の根拠に Agoora の写し・束 OPSTESTER／0 節に店 2 は写さずに足した 1 行
const fs=require('fs'),path=require('path');const M=process.argv[2];
const one=(s,a,b)=>{if(s.split(a).length!==2)throw new Error('無い：'+a.slice(0,40));return s.replace(a,()=>b);};
{const f=path.join(M,'食い違い.md');let s=fs.readFileSync(f,'utf8');const l=/^[|] 412 [|][^\n]*$/m.exec(s)[0];let n=l;
 n=one(n,'マニュアル用 CC がコードの行で読んだ・画面ではまだ確かめていない（相談役の前の知らせはこの会話に届いていない＝中身は行から読んだ・違えば直す）','マニュアル用 CC がコードの行で読んだ（相談役の前の知らせはこの会話に届いていなかった＝中身は行から読んだ・相談役の思った物と同じ）。Agoora の画面の写し（12/9 19:11・相談役が見た）＝緑の「サンプル2号店 を足しました（初期設定の前）。」と、赤の「店名を入れてください」2 か所が同時に出ていた');
 n=one(n,'／束＝未定 |','／束＝OPSTESTER（運営の画面の小さい束） |');s=s.replace(l,()=>n);fs.writeFileSync(f,s);}
{const f=path.join(M,'写しの頼み_未52_2026-12-08.md');let s=fs.readFileSync(f,'utf8');
 s=one(s,'業態は「キャバクラ」。\n','業態は「キャバクラ」。\n     - **済み（12/9 19:11・Agoora の画面で相談役が見た）**：会社「NOX-CHECK-写し」・1 店目「サンプル店」・2 店目「サンプル2号店」（どちらもキャバクラ・2 店目は写さずに足した）＝この条件は満たした。テスターの印はまだ無い（お試しのまま＝1 の条件は待ち）。1 店目はオーナーが規約に同意し、初期設定の STEP 1 で止めてある。\n');fs.writeFileSync(f,s);}
console.log('ok');
