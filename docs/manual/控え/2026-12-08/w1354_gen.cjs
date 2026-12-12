const fs=require('fs');const [,,J,R,O,A]=process.argv;const ART=JSON.parse(fs.readFileSync(A,'utf8'));
// 相談役 12/8（仕分けの表の報告への返事の 4）：残り 125 件に「記事に同じ字を書いているか」の列を足す（12/8 13:43）
const st={};for(const l of fs.readFileSync(R,'utf8').split('\n')){const c=l.split('\t');st[c[0]]=c[1];}
const rows=fs.readFileSync(J,'utf8').trim().split('\n').map(l=>{const c=l.split('\t');return {n:+c[0],t:c[1],g:c[2],h:c[3],m:c[4],b:c[5],z:c[6]||'',s:st[c[0]]}});
if(rows.length!==164)throw new Error('rows '+rows.length);
const H={字:'字を直すだけ',動:'動きを直す',両:'両方',決:'決めが要る',写:'写しが要る',不:'分からない'};
const M={毎:'毎日触る',週:'週に触る',ま:'まれ'};
const B={小:'小さい物','小?':'小さい物（見込み）','E?':'E（見込み）','F?':'F（見込み）','時?':'出勤の時刻の段（見込み）',無:'入っていない',R:'束 R で直しが出た（控え待ち）'};
const NOTE={199:'（直った見込み：wr_c2_bulkadd_w1280 に赤の「希 休み希望」・束 R の R2W-2＝並べは 洗い出し_束R_2026-12-08.md の 8 節・状態は動かしていない）',224:'（直しは本番に出た・本番の控え待ち＝相談役 12/8）'};
const hv=r=>r.h==='不'?'分からない':H[r.h]+'（見込み）';const mv=r=>M[r.m]+'（見込み）';
const G=['レジ','シフト','打刻と勤怠','給与','キャストと待遇','顧客','マスタと店舗設定','お知らせと LINE','本人の画面','キオスク','ほか'];
for(const r of rows)if(!G.includes(r.g)||!H[r.h]||!M[r.m]||!B[r.b])throw new Error('code '+r.n);
const line=r=>`| ${r.n} | ${r.s==='part'?'一部直った':'残っている'} | ${r.t}${NOTE[r.n]||''} | ${r.g} | ${hv(r)} | ${mv(r)} | ${B[r.b]} |`;
const head='| 番号 | 状態 | 元の字（1 行に縮めた） | 画面 | 直し方 | 迷う度合い | 束 |\n|---|---|---|---|---|---|---|';
const head2='| 番号 | 状態 | 元の字（1 行に縮めた） | 画面 | 直し方 | 迷う度合い | 束 | 記事に同じ字を書いているか |\n|---|---|---|---|---|---|---|---|';
const line2=r=>line(r)+` ${ART[r.n]||''} |`;
const up=rows.filter(r=>r.z),rest=rows.filter(r=>!r.z);
let o=`# 【重大】の外の残りの仕分け（2026-12-08・マニュアル用 CC・読むだけ）

- 元：相談役 12/8（13:05 の報告への返事の 3）。食い違い.md の【重大】の外で、状態が「残っている」と「一部直った」の物＝**164 件**（残っている 145・一部直った 19。196 は「一部直った」から 12/8 13:40 に直ったへ動かした＝一部直った 20 から 1 を引いた・入れていない）。抜き出しは 12/8 13:40 の後の食い違い.md。
- **決め（Agoora 12/8）：【重大】の外の食い違いも、全部直してからテスターに依頼する。**
- 1 節の候補 39 件は、今は状態も区分も動かさない（相談役 12/8）。開発の CC が今のコードと DB で読み直す（docs/tmp/q_1208/candidates39_1208.md）。その紙が出たら相談役が読んでから、上げる物・直った物を知らせる。
- 2 節の右の列「記事に同じ字を書いているか」（相談役 12/8・12/8 13:43 に足した）：食い違い.md の「画面」と「説明の文」の欄の「」の字を「…」で切り、6 字以上の切れ端を q/ の 185 本の本文（前書きの後）で探した（字）。記事の前書き（要確認ほか）に「食い違い N」か「#N」と番号を書いている物も並べた（要確認に番号）。★＝公開可。見つからない物は空欄。広すぎて当たった 4 件は手で絞った（79＝「翌01:00」は外した・231＝「ボトルキープ」は外し 14 だけ・350＝「今日のシフト」は外し 4 だけ・116＝「LINE で送る」は 181 だけ）。「」の字が無い行（6 字以上の切れ端が無い行＝46 件）は、画面の名前と行の中の決め手の語（ボタンの字・欄の名前）で記事の本文を手で探した（相談役 12/8・12/8 13:48）＝列に「手で探した：記事の番号（探した語）」と書いた。見つからない物は「手で探した：無し（探した語）」と書いて空欄と分けた。手で探した分は、当たった行を開いて、同じ画面・同じ事を書いている物だけを残した（台本 控え/2026-12-08/w1348_kw.cjs）。
- **状態は動かしていない・記事も直していない。** 元の字は食い違い.md の「実際の動き」を 1 行に縮めた（そのままの字は食い違い.md の行）。
- 欄の決め：
  - 画面＝レジ・シフト・打刻と勤怠・給与・キャストと待遇・顧客・マスタと店舗設定・お知らせと LINE・本人の画面・キオスク・ほか（ホーム・日報・分析・在庫・監査・ログイン・LP は「ほか」）。料金・会計・営業時間の設定は「マスタと店舗設定」、伝票の上で起きる物は「レジ」。
  - 直し方と迷う度合いは**全部見込み**（食い違い.md の行の字から読んだ・コードと画面は開いていない）。読み切れない物は「分からない」。
  - 迷う度合い＝店の人がその画面に触る頻度の見込み（毎日触る＝レジ・ホーム・今日のシフト・店の端末・日報の締めまわり／週に触る／まれ＝設定・月 1 回の給与・2 店以上だけ）。
  - 束＝小さい物・E・F・出勤の時刻の段・入っていない。番号が束の紙に載っているのは 200・327・197（突き合わせ 4 節＝小さい物）だけ。束の紙（docs/tmp/plan_1203/ の S・E・F・ORDER.md、tax_1202）に食い違いの番号が載っていない物は、中身が近い物だけ「（見込み）」を付けた。ほかは「入っていない」。
  - 「束 R で直しが出た（控え待ち）」は 5 つの区分に無い印＝224（相談役 12/8 の印）と 199（写しで直った見込み）。
- 置き場：docs/manual/仕分け_重大の外_2026-12-08.md（この紙）。

## 1. 【重大】に上げる候補（${up.length} 件・上げるかは相談役が読んでから決める）

- お金・権限・個人情報・運用が止まる事に当たると読めた物。当たり方は右の欄（見込み）。

| 番号 | 状態 | 元の字（1 行に縮めた） | 画面 | 直し方 | 迷う度合い | 束 | 当たる物（見込み） |
|---|---|---|---|---|---|---|---|
${up.sort((a,b)=>a.n-b.n).map(r=>line(r)+` ${r.z} |`).join('\n')}

## 2. 残り（画面ごと・${rest.length} 件）
`;
for(const g of G){const a=rest.filter(r=>r.g===g).sort((x,y)=>x.n-y.n);if(!a.length)continue;o+=`\n### ${g}（${a.length} 件）\n\n${head2}\n${a.map(line2).join('\n')}\n`;}
const cnt=(k,f)=>{const m={};for(const r of rows){const v=f(r);m[v]=(m[v]||0)+1;}return m;};
const tbl=(title,keys,f)=>{const m=cnt(0,f);return `\n### ${title}\n\n| 区分 | 件数 | うち【重大】の候補 |\n|---|---|---|\n${keys.map(k=>`| ${k} | ${m[k]||0} | ${rows.filter(r=>f(r)===k&&r.z).length} |`).join('\n')}\n| 計 | ${rows.length} | ${up.length} |\n`;};
o+=`\n## 3. 数（164 件・候補を含む）\n`;
o+=tbl('画面ごと',G,r=>r.g);
o+=tbl('直し方ごと（見込み）',['字を直すだけ','動きを直す','両方','決めが要る','写しが要る','分からない'],r=>H[r.h]);
o+=tbl('迷う度合いごと（見込み）',['毎日触る','週に触る','まれ'],r=>M[r.m]);
o+=tbl('束ごと',Object.values(B),r=>B[r.b]);
o+=tbl('状態ごと',['残っている','一部直った'],r=>r.s==='part'?'一部直った':'残っている');
const dj=rows.filter(r=>r.m==='毎'&&r.h==='字').sort((a,b)=>a.n-b.n);
o+=`\n## 4. 毎日触る画面で、字を直すだけの物（${dj.length} 件・見込み）\n\n`;
o+=dj.length?`${head}\n${dj.map(line).join('\n')}\n`:'- 無い。毎日触る画面の物は、どれも動きを直すか・両方か・決めが要るに読めた（下の参考に毎日触る物の番号を並べた）。\n';
const dm=rows.filter(r=>r.m==='毎').sort((a,b)=>a.n-b.n);
o+=`\n- 参考：毎日触る物（${dm.length} 件）の直し方＝${['字','動','両','決','写','不'].map(k=>H[k]+' '+dm.filter(r=>r.h===k).length).join('・')}。番号＝${dm.map(r=>r.n).join('・')}。\n`;
fs.writeFileSync(O,o);console.log('ok',up.length,rest.length,dj.length,dm.length);
{// ★12/8 13:48（相談役 13:43 の返事の 3）：手で探した 46 行を足した。「無し（…）」は見つからなかった印＝見つかった数に入れない
const vals=rest.map(r=>ART[r.n]||'');const found=v=>v.replace(/手で探した：無し（[^）]*）/,'').replace(/^／|／$/g,'')!=='';
const any=vals.filter(found).length,txt=vals.filter(v=>/（字）/.test(v)).length,num=vals.filter(v=>/要確認に番号/.test(v)).length,hand=vals.filter(v=>/手で探した：(?!無し)/.test(v)).length,none=vals.filter(v=>/手で探した：無し/.test(v)).length,blank=vals.filter(v=>!v).length;
const both=rest.filter(r=>{const v=ART[r.n]||'';return found(v)&&/手で探した：無し/.test(v);}).map(r=>r.n);if(any+none+blank-both.length!==rest.length)throw new Error('sum');
const pubs=new Set(),drafts=new Set();for(const v of vals){const s=v.replace(/（[^）]*）/g,'');for(const m of s.matchAll(/(\d+)(★?)/g)){(m[2]?pubs:drafts).add(m[1]);}}
fs.appendFileSync(O,`\n## 5. 記事の列の数（2 節の 125 件・相談役 12/8・12/8 13:43／手で探した分は 13:48）\n\n- 記事が見つかった行：${any} 件（本文に同じ字＝${txt} 件・要確認に番号＝${num} 件・手で探した＝${hand} 件・重なりあり）。\n- 手で探して見つからなかった行（「無し（探した語）」）：${none} 件。空欄（字で探して当たらず、手で探す 46 行にも入らない行）：${blank} 件。\n- **重なり**（相談役 12/8 の指摘で 12/8 13:54 に足した）：${both.join('・')} の ${both.length} 件は、要確認に番号がある（記事が見つかった行に数えた）うえで、手で探した字は「無し」（「無し」にも数えた）。見つかった ${any}＋無し ${none}＋空欄 ${blank}＝${any+none+blank}、重なり ${both.length} を引くと ${any+none+blank-both.length}（2 節の行 ${rest.length}）。列の中身は変えていない。\n- 出てくる記事：公開可 ${pubs.size} 本（${[...pubs].sort((a,b)=>a-b).join('・')}）・下書き ${drafts.size} 本（${[...drafts].sort((a,b)=>a-b).join('・')}）。\n- 1 節の候補 39 件には列を足していない（相談役 12/8＝開発の CC の読み直しの後）。\n`);
console.log('art',any,txt,num,hand,none,blank,pubs.size,drafts.size);}
