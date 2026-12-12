// 食い違い.md の状態を数える（相談役 12/8 夜の 5）。【重大】＝「画面」の欄の頭が【重大】の行（matome.cjs の rows と同じ）。外＝それ以外（「（元【重大】）」の行は外に入る）。
// 状態は欄の頭で分ける（wake.cjs の st と同じ＋頭が「画面ごと無くなった」の行）
const fs=require('fs');const f=process.argv[2];
const st=s=>/^\s*画面ごと無くなった/.test(s)?'画面ごと無くなった':/^\s*決めで今のまま/.test(s)?'決めで今のまま':/^\s*一部直った/.test(s)?'一部直った':/^\s*直った/.test(s)?'直った':/読み違い/.test(s)?'読み違い':'残っている';
const m={},n={};let all=0;for(const l of fs.readFileSync(f,'utf8').split('\n')){const c=l.split('|');if(c.length<11||!/^\d+$/.test(c[1].trim()))continue;all++;const g=/^\s*【重大】/.test(c[2])?n:m;const k=st(c[7]);g[k]=(g[k]||0)+1;}
const o=x=>['残っている','一部直った','直った','決めで今のまま','画面ごと無くなった','読み違い'].map(k=>k+' '+(x[k]||0)).join('・')+'（計 '+Object.values(x).reduce((a,b)=>a+b,0)+'）';
console.log('行 '+all+'\n【重大】 '+o(n)+'\n外 '+o(m));
