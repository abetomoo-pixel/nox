// 12/9 07:45 相談役 12/9 朝（07:43 の報告への返事）：54 を「決めで今のまま」→「残っている」（訳を状態の欄に・前の状態を残す）
// 使い方：node w0745.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];
const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,60));fs.writeFileSync(P(f),s.replace(a,()=>b));}
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 const m=s.match(/^\| 54 \|.*$/m);if(!m)throw new Error('54 が無い');const c=m[0].split('|');
 if(!c[7].trim().startsWith('決めで今のまま（裁定386'))throw new Error('54 の状態が想定と違う：'+c[7]);
 c[7]=' 残っている（相談役 12/9 朝）：裁定386（12/2）は「人数を変えるとセットの行が追随する」当時の動きを前提にした決め。束 E-2（12/8・Agoora の決め＝卓の −＋ は付いた行を動かさない）で前提が替わり、説明の字「…伝票ヘッダでの人数変更に自動で追随」が今の動きと逆になった。新しい決めが上。字の直しは束 E-3（前：決めで今のまま・裁定386）（前の前：'+c[7].trim().replace(/^決めで今のまま/,'決めで今のまま')+'） ';
 s=s.replace(m[0],()=>c.join('|'));fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 07:43（相談役 12\/9 朝）.*$/m);if(!a)throw new Error('matome の 07:43 の行が無い');
 rep(f,a[0],'- 12/09 07:45（相談役 12/9 朝）：【重大】の外の 54 を決めで今のまま（裁定386）→ 残っている（束 E-2 の決め＝卓の −＋ は付いた行を動かさない で前提が替わり、説明の字が今の動きと逆になった・字の直しは束 E-3）。\n'+a[0]);}
{const f='洗い出し_束E2_2026-12-08.md';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 相談役 12\/9 朝の答え（当てた＝控え\/2026-12-09\/w0743\.cjs）.*$/m);if(!a)throw new Error('洗い出しの答えの行が無い');
 rep(f,a[0],a[0]+'\n- 相談役 12/9 朝の 2 通目（当てた＝控え/2026-12-09/w0745.cjs）：54＝決めで今のまま（裁定386）→ 残っている（束 E-2 の決めが上・字の直しは束 E-3）。');}
console.log('ok');
