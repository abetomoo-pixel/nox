// 12/9 相談役 12/9（初期設定に「？」）：写しの頼みに #56〜#65（初期設定の STEP 1〜9 と完了画面＝写し専用の店 2 を初めて初期設定する時に 1 回で）
// 使い方：node w<時刻>.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];
const names=['お店','席・卓','料金','メニュー','キャスト待遇','スタッフ','シフト・勤怠','会計・レジ','確認'];
const R=names.map((n,i)=>[String(56+i),'初期設定 STEP '+(i+1)+'「'+n+'」の画面（幅 390・入れる欄と下の固定の帯「'+(i+1)+' / 9」）','オーナー','初期設定の手引き_STEP別_2026-12-09.md の 2 節（STEP '+(i+1)+' の記事の案）','材料が要る','写し専用の店 2 を初めて初期設定する時に 1 回で撮る（戻さない）']);
R.push(['65','初期設定の完了画面「初期設定が完了しました」（スタッフのログイン ID と初期パスワードの所は写さない＝切り出しで外す）','オーナー','01★:64-65（「この画面でしか出ません」）・初期設定の手引き_STEP別 の 4 節','材料が要る','同上（STEP 9 の後・「この内容で始める」を押した直後の 1 回だけ）']);
{const f=path.join(M,'写しの頼み_未52_2026-12-08.md');let s=fs.readFileSync(f,'utf8');const m=s.match(/^[|] 55 [|].*$/m);if(!m||/^[|] 56 [|]/m.test(s))throw new Error('#55 が無いか #56 が在る');
 s=s.replace(m[0],()=>m[0]+'\n'+R.map(r=>'| '+r.join(' | ')+'（相談役 12/9 足し） |').join('\n'));const a='- 画面 55（';if(s.split(a).length!==2)throw new Error('数の行');s=s.replace(a,()=>'- 画面 65（12/9 夜に #56〜#65＝初期設定の STEP 1〜9 と完了画面・写し専用の店 2 の初めての初期設定で 1 回。');fs.writeFileSync(f,s);}
{const f=path.join(M,'写しの頼み_写し専用の店_2026-12-09.md');let s=fs.readFileSync(f,'utf8');const m=s.match(/^[|] 55 [|].*$/m);if(!m)throw new Error('分けの #55 が無い');
 s=s.replace(m[0],()=>m[0]+'\n'+R.map(r=>'| '+r[0]+' | '+r[1].slice(0,40)+'… | 撮れる（店 2・1 回で） | '+r[5]+' |').join('\n'));fs.writeFileSync(f,s);}
console.log('ok');
