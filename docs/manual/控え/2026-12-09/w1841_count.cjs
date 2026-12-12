// 食い違い.md の状態を数える（12/9 相談役：w1832_count.cjs の直し＝「仮」を外に入れず別の欄に数える）。
// 【重大】＝「画面」の欄の頭が【重大】の行（matome.cjs の rows と同じ）。仮＝「画面」の欄の頭が「（【重大】の見立て・仮）」の行（開発の CC の答え待ち・食い違い 407 など）。外＝それ以外（「（元【重大】）」の行は外に入る）。
// 状態は欄の頭で分ける（wake.cjs の st と同じ＋頭が「画面ごと無くなった」の行）。使い方：node w<時刻>_count.cjs 食い違い.md
const fs=require('fs');const f=process.argv[2];
const st=s=>/^\s*画面ごと無くなった/.test(s)?'画面ごと無くなった':/^\s*決めで今のまま/.test(s)?'決めで今のまま':/^\s*一部直った/.test(s)?'一部直った':/^\s*直った/.test(s)?'直った':/読み違い/.test(s)?'読み違い':'残っている';
const K=['残っている','一部直った','直った','決めで今のまま','画面ごと無くなった','読み違い'];
const G={'【重大】':{},'仮（【重大】の見立て）':{},'外':{}};const kari=[];let all=0;
for(const l of fs.readFileSync(f,'utf8').split('\n')){const c=l.split('|');if(c.length<11||!/^\d+$/.test(c[1].trim()))continue;all++;
 const g=/^\s*【重大】/.test(c[2])?'【重大】':/^\s*（【重大】の見立て・仮）/.test(c[2])?(kari.push(c[1].trim()),'仮（【重大】の見立て）'):'外';const k=st(c[7]);G[g][k]=(G[g][k]||0)+1;}
const sum=x=>Object.values(x).reduce((a,b)=>a+b,0);
const out=['行 '+all,'','| 区分 | '+K.join(' | ')+' | 計 |','|'+'---|'.repeat(K.length+2)];
for(const [g,x] of Object.entries(G))out.push('| '+g+' | '+K.map(k=>x[k]||0).join(' | ')+' | '+sum(x)+' |');
out.push('','仮の行：'+(kari.join('・')||'なし'));
console.log(out.join('\n'));
