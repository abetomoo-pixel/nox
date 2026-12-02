// 分けの道具（2026-11-30 作り直し・前の scratchpad の tab1930.cjs の代わり）
// 流し方（cwd＝docs/manual）：node build/道具/wake.cjs .
// 食い違い.md の【重大】のうち「未」と「一部」を数え、wake.tsv の分けと照らす。
// 状態の読み方は matome.cjs と同じ。合わない番号があれば終了コード 1。
const fs=require("fs");const path=require("path");const M=process.argv[2]||".";
const rows=fs.readFileSync(M+"/食い違い.md","utf8").split("\n").filter(l=>/^\| \d+ \| 【重大】/.test(l));
const st=s=>/^\s*決めで今のまま/.test(s)?"keep":/^\s*一部直った/.test(s)?"part":/^\s*直った/.test(s)?"fixed":/読み違い/.test(s)?"misread":"open";
const live=new Map();for(const l of rows){const c=l.split("|").map(x=>x.trim());const k=st(c[7]);if(k==="open"||k==="part")live.set(+c[1],k);}
const tsv=fs.readFileSync(path.join(__dirname,"wake.tsv"),"utf8").split("\n").slice(1).filter(x=>x.trim());
const seen=new Map();let sum=0;const out=[];
for(const l of tsv){const [name,nums]=l.split("\t");const ns=nums.split("・").map(x=>+x.trim()).filter(Boolean);
  for(const n of ns){if(seen.has(n))out.push(`二重：${n}（${seen.get(n)}・${name}）`);seen.set(n,name);}
  sum+=ns.length;console.log(`${name} ${ns.length}（${ns.join("・")}）`);}
const open=[...live].filter(([,k])=>k==="open").length,part=live.size-open;
console.log(`計 ${sum}／食い違い.md の未と一部 ${live.size}（未 ${open}・一部 ${part}）`);
for(const n of seen.keys())if(!live.has(n))out.push(`表にあって食い違い.md の未・一部に無い：${n}`);
for(const n of live.keys())if(!seen.has(n))out.push(`食い違い.md の未・一部にあって表に無い：${n}`);
if(out.length){out.forEach(x=>console.log(x));process.exitCode=1;}else console.log("合わない番号なし");
