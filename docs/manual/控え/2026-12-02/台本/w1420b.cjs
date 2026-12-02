const fs=require("fs");const {NEW,UP,ADD}=require("./st1420.cjs");const f=process.argv[2];
const L=fs.readFileSync(f,"utf8").split("\n");let cur=null;const hit={};
for(let i=0;i<L.length;i++){const h=L[i].match(/^## (\d+)[　 ]/);if(h){cur=+h[1];continue;}if(/^## /.test(L[i])){cur=null;continue;}
  if(cur==null)continue;const m=L[i].match(/^- 今の状態(?:（[^）]*）)?：(.*)$/);if(!m)continue;const old=m[1];const n=cur;
  if(NEW[n])L[i]="- 今の状態（束 H-3 と mig 0265 の後・12/02 14:20）："+NEW[n]+"（前："+old+"）";
  else if(UP[n])L[i]="- 今の状態（束 H-1b の写しの後・12/01）："+UP[n][0]+"（前："+old+"）";
  else if(ADD[n])L[i]=L[i]+ADD[n];else continue;hit[n]=(hit[n]||0)+1;}
for(const k of [...Object.keys(NEW),...Object.keys(UP),...Object.keys(ADD)].filter(k=>![58,102,111,327].includes(+k)))if(hit[k]!==1)throw new Error("当たり "+k+" "+hit[k]);
fs.writeFileSync(f,L.join("\n"));console.log("確かめ方",Object.keys(hit).length,"行");
