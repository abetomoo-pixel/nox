// 使い方：node w1201.cjs <食い違い.md の入力> <出力>
const fs=require("fs");const {NEW,UP,ADD}=require("./st1201.cjs");
const [inp,out]=process.argv.slice(2);const L=fs.readFileSync(inp,"utf8").split("\n");const hit={};
for(let i=0;i<L.length;i++){const m=L[i].match(/^\| (\d+) \| 【重大】/);if(!m)continue;const n=+m[1];const c=L[i].split("|");const old=c[7].trim();
  if(NEW[n]){c[7]=" "+NEW[n]+"（前："+old+"） ";}
  else if(UP[n]){if(!/^直った/.test(old))throw new Error("UP の前が直ったでない "+n);c[7]=" "+UP[n][0]+"（前："+old+"） ";}
  else if(ADD[n]){c[7]=" "+old+ADD[n]+" ";}else continue;
  if(c.length!==11)throw new Error("列 "+n);L[i]=c.join("|");hit[n]=(hit[n]||0)+1;}
const want=[...Object.keys(NEW),...Object.keys(UP),...Object.keys(ADD)];
for(const k of want)if(hit[k]!==1)throw new Error("当たり "+k+" "+hit[k]);
fs.writeFileSync(out,L.join("\n"));console.log("書き換え",Object.keys(hit).length,"行");
