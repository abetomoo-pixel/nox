// 12/9 相談役 12/9（意味での見直し）：BANZEN 407 問から入った言い方 284 個を記事の本文と照らした判定（控え/2026-12-09/imi_1727.tsv＝読み手 4 人・マニュアル用 CC が確かめた）を当てる。b（NOX にあるが本文に答えが無い）と c（NOX に無い物が前提）を外す。a と分からないは残す。別の言い方の欄だけ・要確認に 1 行。表を見直しの紙の 3 節に足す
// 使い方：node w1727.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];
const rows=fs.readFileSync(path.join(M,'控え/2026-12-09/imi_1727.tsv'),'utf8').split(/\r?\n/).filter(Boolean).map(l=>l.split('\t'));
if(rows.length!==284)throw new Error('行が 284 でない：'+rows.length);
const by={};for(const r of rows)if(r[3]==='b'||r[3]==='c')(by[r[0]]=by[r[0]]||[]).push(r);
let n=0;
for(const [f,list] of Object.entries(by)){const p=path.join(M,'q',f);let s=fs.readFileSync(p,'utf8');const m=s.match(/^別の言い方: \[(.*)\]$/m);if(!m)throw new Error(f+' 別の言い方が無い');let items=m[1].split(/,\s*/);
 for(const r of list){const i=items.indexOf(r[2]);if(i<0)throw new Error(f+' に無い：'+r[2]);items.splice(i,1);n++;}
 s=s.replace(m[0],()=>'別の言い方: ['+items.join(', ')+']');
 const j=s.indexOf('\n---\n',4);s=s.slice(0,j)+'\n  - 2026-12-09（相談役 12/9・意味での見直し）：別の言い方から、BANZEN 407 問から入った言い方を外した＝'+list.map(r=>'「'+r[2]+'」（'+(r[3]==='b'?'NOX にあるが本文に答えが無い':'NOX に無い物が前提')+'）').join('・')+'。表＝見直し_BANZEN由来の言い方_2026-12-09.md の 3 節。'+s.slice(j);
 fs.writeFileSync(p,s);}
const cnt=k=>rows.filter(r=>r[3]===k).length;
const esc=x=>(x||'').replace(/\|/g,'｜');
const o=['','## 3. 意味での見直し（相談役 12/9・字では拾えない物）','','- 元：BANZEN 407 問から入った言い方 284 個（2 節の直した後）。読み手 4 人が記事の本文と照らし、NOX にあるか無いかを画面の字とコードの行で確かめた（判定の元＝控え/2026-12-09/imi_1727.tsv）。マニュアル用 CC が相談役の例の行と c の行を確かめた。','- 分け：a＝本文が答えている（「できません」も含む）＝残す／b＝NOX にあるが本文に答えが無い＝外す（本文に足す案は下の表）／c＝NOX に無い機能・ボタン・画面が前提＝外す／分からない＝コードで確かめられない＝残す。','- 数：a '+cnt('a')+'・b '+cnt('b')+'・c '+cnt('c')+'・分からない '+cnt('分からない')+'（計 284）。外した '+n+' 個。','','### 3-1. 外した物（b と c）','','| 記事 | 状態 | 言い方 | 判定 | 根拠 | 本文に足す案（b） |','|---|---|---|---|---|---|'];
for(const r of rows.filter(r=>r[3]==='b'||r[3]==='c'))o.push('| '+r[0].replace(/\.md$/,'')+' | '+r[1]+' | '+esc(r[2])+' | '+r[3]+' | '+esc(r[4])+' | '+esc(r[5]||'—')+' |');
o.push('','### 3-2. 分からない（残した）','','| 記事 | 状態 | 言い方 | 訳 |','|---|---|---|---|');
for(const r of rows.filter(r=>r[3]==='分からない'))o.push('| '+r[0].replace(/\.md$/,'')+' | '+r[1]+' | '+esc(r[2])+' | '+esc(r[4])+' |');
o.push('','### 3-3. 残した物（a）','','| 記事 | 状態 | 言い方 | 当たる本文の行 |','|---|---|---|---|');
for(const r of rows.filter(r=>r[3]==='a'))o.push('| '+r[0].replace(/\.md$/,'')+' | '+r[1]+' | '+esc(r[2])+' | '+esc(r[4])+' |');
fs.appendFileSync(path.join(M,'見直し_BANZEN由来の言い方_2026-12-09.md'),o.join('\n')+'\n');
console.log('ok 外した',n,'記事',Object.keys(by).length);
