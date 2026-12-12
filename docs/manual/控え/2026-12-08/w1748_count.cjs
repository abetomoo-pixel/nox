// 【重大】の外の状態を食い違い.md から数える（相談役 12/8・17:46 の返事の 2）。読み方は wake.cjs の st と同じ＋頭が「画面ごと無くなった」の行
const fs=require('fs');const f=process.argv[2];
const st=s=>/^\s*画面ごと無くなった/.test(s)?'画面ごと無くなった':/^\s*決めで今のまま/.test(s)?'決めで今のまま':/^\s*一部直った/.test(s)?'一部直った':/^\s*直った/.test(s)?'直った':/読み違い/.test(s)?'読み違い':'残っている';
const m={},n={};let all=0;for(const l of fs.readFileSync(f,'utf8').split('\n')){const c=l.split('|');if(c.length<11||!/^\d+$/.test(c[1].trim()))continue;all++;const k=st(c[7]);const g=/【重大】/.test(c[2])?n:m;g[k]=(g[k]||0)+1;}
console.log('行',all,'外',JSON.stringify(m),'重大',JSON.stringify(n));
