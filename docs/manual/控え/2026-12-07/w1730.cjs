const fs=require('fs');const dir=process.argv[2];
function rep(f,a,b){const p=dir+'/'+f;let s=fs.readFileSync(p,'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' count '+n+' : '+a.slice(0,40));fs.writeFileSync(p,s.replace(a,b));}
function repRow(f,head,a,b){const p=dir+'/'+f;const L=fs.readFileSync(p,'utf8').split('\n');const i=L.map((l,k)=>l.startsWith(head)?k:-1).filter(k=>k>=0);if(i.length!==1)throw new Error(f+' row '+i.length);const n=L[i[0]].split(a).length-1;if(n!==1)throw new Error(f+' count in row '+n);L[i[0]]=L[i[0]].replace(a,b);fs.writeFileSync(p,L.join('\n'));}
// 1. 食い違い.md の 277 の状態（列 7）
repRow('食い違い.md','| 277 |',' 残っている：相談役 12/3 09:07 に【重大】へ足した（開発の CC が行で確かめた＝B13.md）。直しの案＝B13.md §3（束 L／P／S）・起草はまだ。（前：残っている） ',
' 直った（相談役 12/7）：3d7bac88・683d8758（束 P の 0274 の束・12/5 本番／G-1 の直し・12/7 16:57 本番）。元の字＝今日タブは遅刻と出さないのに、給与の不就労控除は遅刻の分を引く日があった（区分 shukkin・手で付けた dohan・absent・off の 4 つ＝docs/tmp/q_1204/c_q6_277.md の表）。直しが触れた所＝給与へ渡す時に、最終の区分が late の日だけ遅刻を引く（lib/nox/payroll/collect.ts:477・shortfall.ts:55＝main 7a758c18 の時点の行）。確かめ＝本番の plate（docs/tmp/walk_p_runs/20261207-165829_plate/log.txt の 56〜61 行・台本の控え：区分なし・late は行が 1 つずつ／shukkin・伝票の同伴・absent・off は行が無い）・写し（6 日とも 60 分遅れた人の控除が 2 行だけ＝本番の画面で確かめ済み・相談役 12/7）・手で付けた dohan は 0175 v2 で廃止済みで今の本番では作れない（本番の行 0）＝純関数の検査 verify:nox-p-1204 の (7) が 12 通りで見て門 h16 で通っている。触れていない所＝無し（相談役 12/7）。（前：残っている：相談役 12/3 09:07 に【重大】へ足した（開発の CC が行で確かめた＝B13.md）。直しの案＝B13.md §3（束 L／P／S）・起草はまだ。（前：残っている）） ');
// 2. wake.tsv の手つかずから 277 を外す
rep('build/道具/wake.tsv','・275・277・280・','・275・280・');
// 3. mikomi の FIX に 277
rep('build/道具/mikomi.cjs','"359":"直った（0247・11/28 本番）"}','"359":"直った（0247・11/28 本番）","277":"直った（束 P 3d7bac88・G-1 の直し 683d8758・本番の写しと台本の控えで確かめ済み・相談役 12/7）"}');
// 4. matome の履歴に 1 行
rep('build/道具/matome.cjs','- 12/03 14:30（相談役）：**259 を決めで今のまま → 残っている**（決めが案 1 に直すに変わった＝直しが本番に出るまで未）。\n',
'- 12/03 14:30（相談役）：**259 を決めで今のまま → 残っている**（決めが案 1 に直すに変わった＝直しが本番に出るまで未）。\n- 12/07（相談役）：**277 を残っている → 直った**（最終の区分が late の日だけ遅刻を引く＝束 P 3d7bac88・G-1 の直し 683d8758 の後に本番の写しと台本の控えで確かめた・触れていない所は無し）。\n');
// 5. 洗い出し_直った_2026-12-05 の 277 に 1 行
rep('洗い出し_直った_2026-12-05.md','- **277**：明細に載る時（確かめ中）。記事は書かない。\n','- **277**：明細に載る時（確かめ中）。記事は書かない。\n  - 12/07（相談役）：直った。G-1 の直し（683d8758）の後、最初に開いた明細に「報酬調整（契約）（遅刻 60 分）」が出る（本番の画面で確かめ済み）・入る日の分けは本番の plate の台本の控え（log.txt 56〜61 行）・手で付けた dohan は 0175 v2 で廃止済み＝検査 p-1204 の (7)。触れていない所は無し（相談役 12/7）。\n');
console.log('ok');
