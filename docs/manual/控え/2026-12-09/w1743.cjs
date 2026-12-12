// 12/9 17:43 相談役 12/9（開発の CC の答え）：写しの頼みに #53（異動した人が前の店の表に「解除」の印つきで出る 1 枚）を足す（写し専用の店の表にも）
// 使い方：node w1743.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];
const r=['53','給与 › スタッフ／勤怠（スタッフ）の前の店の表（異動したスタッフが、異動の前の月に「解除」の印つきで並ぶ形）','オーナー（2 店）','69 に足す案（異動の前の月の勤怠と給与）','材料が要る','写し専用の店 1・2：店 1 で出勤と退勤の打刻をしたスタッフ 1 人を、オーナーが店 2 へ「異動」（書込）→ 店 1 の 給与 › スタッフ と 勤怠（スタッフ）を、打刻のある月で開く'];
{const f=path.join(M,'写しの頼み_未52_2026-12-08.md');let s=fs.readFileSync(f,'utf8');const m=s.match(/^[|] 52 [|].*$/m);if(!m||/^[|] 53 [|]/m.test(s))throw new Error('#52 が無いか #53 が在る');
 s=s.replace(m[0],()=>m[0]+'\n| '+r.join(' | ')+'（相談役 12/9 足し） |');const a='- 画面 52（';if(s.split(a).length!==2)throw new Error('数の行が無い');s=s.replace(a,()=>'- 画面 53（12/9 夕に #53＝69 の案の写し・材料が要る。');fs.writeFileSync(f,s);}
{const f=path.join(M,'写しの頼み_写し専用の店_2026-12-09.md');let s=fs.readFileSync(f,'utf8');const m=s.match(/^[|] 52 [|].*$/m);if(!m)throw new Error('分けの表の #52 が無い');
 s=s.replace(m[0],()=>m[0]+'\n| 53 | '+r[1].slice(0,60)+'… | 撮れる | '+r[5]+' |');fs.writeFileSync(f,s);}
console.log('ok');
