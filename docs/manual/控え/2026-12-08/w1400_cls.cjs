// 相談役 12/8（13:48 の報告への返事の 3・4）：手で探して増えた公開可 14 本と、下書き 64 本の当たりの分け（読んだ判断を下に書いた・記事は直さない）
const fs=require('fs');const [,,ARTJ,JT]=process.argv;const ART=JSON.parse(fs.readFileSync(ARTJ,'utf8'));
const J={};for(const l of fs.readFileSync(JT,'utf8').trim().split('\n')){const c=l.split('\t');J[c[0]]={t:c[1],h:c[3]};}
const H={字:'字を直すだけ',動:'動きを直す',両:'両方',決:'決めが要る',写:'写しが要る',不:'分からない'};
const rows={};for(const l of fs.readFileSync('食い違い.md','utf8').split('\n')){if(!/^\| \d+ \|/.test(l))continue;const c=l.split('|');rows[c[1].trim()]=c;}
const files={};for(const f of fs.readdirSync('q'))files[f.split('_')[0].replace(/^0+/,'')]=f;
const SEG={231:['登録に失敗:'],350:['今日のシフト'],116:['LINE で送る']};
const P14=new Set('6 7 19 24 44 61 64 84 96 97 172 196 216 232'.split(' '));
const pairs={};const add=(a,n,w,kw)=>{const k=a+'-'+n;(pairs[k]=pairs[k]||{a:+a,n:+n,w:[],kw:[]});pairs[k].w.includes(w)||pairs[k].w.push(w);if(kw)pairs[k].kw.push(...kw);};
for(const [n,cell] of Object.entries(ART)){if(!cell)continue;for(const part of cell.split('／')){let m;
 if((m=part.match(/^([^（]*)（字）$/)))for(const a of m[1].split('・'))add(a.replace('★',''),n,'字');
 else if((m=part.match(/^([^（]*)（要確認に番号）$/)))for(const a of m[1].split('・'))add(a.replace('★',''),n,'番号');
 else if((m=part.match(/^手で探した：(?!無し)([^（]*)（(.*)）$/))){const kws=m[2].split(/・(?![^「]*」)/).map(x=>x.replace(/＝.*$/,'').trim()).filter(Boolean);for(const a of m[1].split('・'))add(a.replace('★',''),n,'手',kws);}}}
const NOTE159='159 の実際＝席・人数の操作は打刻しない店でも「出勤してからレジを開けます」のまま（割引と時間だけ「確定シフトの時間内…」に切り替わる）';
// ア・エ（読んだ判断）。ウ＝要確認に番号だけの組（台本で決める）。ほかはイ
const A={'6-159':'記事は「打刻しない店では「確定シフトの時間内（前後の窓）か…」と出ます」と書く＝開卓・人数の操作では打刻しない店でも元の字のまま（'+NOTE159+'）',
'9-159':'記事は席の移動・相席の断りで「打刻しない店では「確定シフトの時間内…」と出ます」と書く＝席の操作では元の字のまま（'+NOTE159+'）',
'54-303':'「端末が動いているか知りたい：一覧の「最終アクセス」に「たった今」「N分前」などが出ます」＝最終アクセスは打刻と休憩の時しか変わらない',
'66-183':'画面の字「人ごとに給与の画面で変えられます」をそのまま案内している＝区分を変えるのはキャストの詳細と機密・税務情報',
'70-105':'「店長の画面で、ほかの店長の「働き方を変更」が出ない」＝ほかの店長と自分の行にも出て、押すと「権限がありません」',
'161-351':'「出勤した日のシフトは外せません」＝出勤していない当欠・遅刻の連絡の日も断られる（18★ の ア と同じ形）'};
const E={'96-159':'記事は注文の断りで「打刻しない店では「確定シフトの時間内…」と出ます」と書く。159 は席・人数と割引・時間の事だけ＝注文の操作でどちらが出るかは行から読み切れない',
'15-159':'ドリンクの申告の承認・却下で「打刻しない店では「確定シフトの時間内…」」と書く。159 は席・人数と割引・時間の事だけ＝承認・却下でどちらが出るかは読み切れない',
'83-159':'キャストに付ける・取消で「打刻しない店では「確定シフトの時間内…」」と書く。159 は席・人数と割引・時間の事だけ＝読み切れない',
'223-159':'レシート印刷で「打刻しない店では「確定シフトの時間内…」」と書く。159 は席・人数と割引・時間の事だけ＝読み切れない'};
const I14={'7-159':'延長（時間）の断り＝159 で切り替わる側','19-127':'取り下げの押し方だけ・失敗の時には触れていない','24-286':'配属店を選ぶ事だけ','44-143':'一括登録の場所と作り方だけ・断りの字には触れていない',
'61-49':'メニューの置き場の表だけ','61-80':'メニューの置き場の表だけ','64-100':'CSV で登録できる事と列だけ・失敗の時には触れていない','64-143':'一括登録の場所だけ','84-167':'タイルの数の意味だけ・読み直しには触れていない',
'97-159':'「出勤中だけ消せます」だけ・打刻しない店の字には触れていない','172-348':'店の端末の画面にログアウトが無い事＝本人のセッションの話ではない','196-50':'読み込み直してもらう＝実際と合う',
'216-169':'合算の在庫の話だけ','232-159':'断りの表の 1 行だけ・打刻しない店の字には触れていない','232-172':'つまずきに「画面ごとに違う」と書いている＝実際と合う'};
const res={p14:[],dr:[]};
for(const p of Object.values(pairs).sort((x,y)=>x.a-y.a||x.n-y.n)){const s=fs.readFileSync('q/'+files[p.a],'utf8');const pub=/^状態: 公開可/m.test(s);const k=p.a+'-'+p.n;
 const grp=pub?(P14.has(String(p.a))?'p14':null):'dr';if(!grp)continue;
 const L=s.split('\n');const end=L.findIndex((l,i)=>i>0&&l==='---');const c=rows[p.n];
 const qs=[...(c[3]+' '+c[2]).matchAll(/「([^「」]+)」/g)].map(m=>m[1]);const segs=SEG[p.n]||[...new Set(qs.flatMap(q=>q.split(/…|\.\.\./)).map(x=>x.trim()).filter(x=>x.length>=6))];
 const hit=[];L.forEach((l,i)=>{const t=l.replace(/^[-|\d.\s]+/,'').trim();if(i<=end){if(p.w.includes('番号')&&new RegExp('食い違い[ ]?'+p.n+'(?![0-9])|#'+p.n+'(?![0-9])').test(l))hit.push(`:${i+1}（要確認）「${t.slice(0,20)}」`);return;}
  if((p.w.includes('字')&&segs.some(x=>l.includes(x)))||(p.w.includes('手')&&p.kw.some(x=>x&&l.includes(x))))hit.push(`:${i+1}「${t.slice(0,20)}」`);});
 const onlyNum=p.w.length===1&&p.w[0]==='番号';
 let cl,why;if(A[k]){cl='ア';why=A[k];}else if(E[k]){cl='エ';why=E[k];}else if(onlyNum){cl='ウ';why='';}else{cl='イ';why=I14[k]||'';}
 if(onlyNum&&cl!=='ウ')throw new Error('num-only not ウ '+k);
 res[grp].push({k,a:p.a,n:p.n,w:p.w.join('＋'),hit,cl,why,t:J[p.n]?J[p.n].t:'',hv:cl==='ア'?(J[p.n].h==='不'?'分からない':H[J[p.n].h]+'（見込み）'):''});}
for(const k of [...Object.keys(A),...Object.keys(E)])if(![...res.p14,...res.dr].some(r=>r.k===k))throw new Error('unused '+k);
if(res.p14.length!==17||res.dr.length!==107)throw new Error('n '+res.p14.length+' '+res.dr.length);
const cnt=a=>{const m={ア:0,イ:0,ウ:0,エ:0};for(const r of a)m[r.cl]++;return m;};
const c14=cnt(res.p14),cdr=cnt(res.dr);const arts=a=>new Set(a.map(r=>r.a)).size;
// 公開可の当たりの紙に 2 節を足す
let o=`\n## 3. 手で探して増えた公開可 14 本（相談役 12/8・13:48 の報告への返事の 3・12/8 14:00）\n\n- 元：仕分けの紙の 2 節の列の「手で探した：」で当たった公開可 14 本（6・7・19・24・44・61・64・84・96・97・172・196・216・232）＝**${res.p14.length} 組**。分け方は 1・2 節と同じ。記事は直していない。\n- 台本：控え/2026-12-08/w1400_cls.cjs（分けは台本の中に読んだ判断として書いた）。\n- 数：ア ${c14.ア}・イ ${c14.イ}・ウ ${c14.ウ}・エ ${c14.エ}（記事 ${arts(res.p14)} 本）。アの一覧：${res.p14.filter(r=>r.cl==='ア').map(r=>r.a+'★ × '+r.n).join('・')||'無し'}。エ：${res.p14.filter(r=>r.cl==='エ').map(r=>r.a+'★ × '+r.n).join('・')||'無し'}。\n\n| 記事 | 食い違い | 当たり方 | 記事の中の当たった文 | 実際の動き（縮めた字） | 分け | 読み | 直し方（アだけ・見込み） |\n|---|---|---|---|---|---|---|---|\n`;
o+=res.p14.map(r=>`| ${r.a}★ | ${r.n} | ${r.w} | ${r.hit.join('<br>')} | ${r.t} | ${r.cl} | ${r.why} | ${r.hv} |`).join('\n')+'\n';
fs.appendFileSync('公開可の当たり_2026-12-08.md',o);
// 下書きの当たりの紙
let d=`# 下書きの記事に当たった食い違い（2026-12-08・マニュアル用 CC・記事は直していない）

- 元：相談役 12/8（13:48 の報告への返事の 4）。仕分け_重大の外_2026-12-08.md の 2 節の列（字・要確認に番号・手で探した）で当たった下書き 64 本＝**${res.dr.length} 組**（1 本の記事 × 1 つの番号で 1 行）。
- **記事は直していない・状態も動かしていない。**
- 分け：ア＝記事の文が実際の動きと違う事を言っている／イ＝字は同じだが、記事は間違った事を言っていない／ウ＝要確認に番号があるだけで本文には書いていない／エ＝読み切れない。
- 下書きは数が多いので（相談役 12/8）、アとエだけ文の行と頭の 20 字を書いた。イとウは番号と分けだけ。アには仕分けの紙の「直し方」の見込みを付けた。
- 台本：控え/2026-12-08/w1400_cls.cjs（分けは台本の中に読んだ判断として書いた）。

## 1. 数

| 分け | 組 |
|---|---|
| ア（記事に間違い） | ${cdr.ア} |
| イ（字は同じ・間違いではない） | ${cdr.イ} |
| ウ（要確認に番号だけ） | ${cdr.ウ} |
| エ（読み切れない） | ${cdr.エ} |
| 計 | ${res.dr.length}（記事 ${arts(res.dr)} 本） |

- アの一覧：${res.dr.filter(r=>r.cl==='ア').map(r=>r.a+' × '+r.n).join('・')}。
- エの一覧：${res.dr.filter(r=>r.cl==='エ').map(r=>r.a+' × '+r.n).join('・')}。

## 2. ア と エ

| 記事 | 食い違い | 当たり方 | 記事の中の当たった文 | 実際の動き（縮めた字） | 分け | 読み | 直し方（アだけ・見込み） |
|---|---|---|---|---|---|---|---|
${res.dr.filter(r=>r.cl==='ア'||r.cl==='エ').map(r=>`| ${r.a} | ${r.n} | ${r.w} | ${r.hit.join('<br>')} | ${r.t} | ${r.cl} | ${r.why} | ${r.hv} |`).join('\n')}

## 3. イ と ウ（番号と分けだけ）

| 記事 | 食い違い | 分け |
|---|---|---|
${res.dr.filter(r=>r.cl==='イ'||r.cl==='ウ').map(r=>`| ${r.a} | ${r.n} | ${r.cl} |`).join('\n')}
`;
fs.writeFileSync('下書きの当たり_2026-12-08.md',d);
console.log('p14',JSON.stringify(c14),arts(res.p14),'dr',JSON.stringify(cdr),arts(res.dr));
