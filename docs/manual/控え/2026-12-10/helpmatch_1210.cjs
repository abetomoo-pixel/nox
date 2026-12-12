const fs=require('fs');
const INNER=[/要確認/,/食い違い/,/調査役/,/別の一覧/,/報告の/,/下書きの記事/,/状態: /,/docs\//,/\.sql\b/,/\.tsx?\b/,/裁定\d/,/\bmig\b/i,/HEAD/,/起票\d/,/[0-9a-f]{8}/];
const UI=[/「要確認[^」]*」/g,/要確認 ?N ?件/g];
function load(p){const j=JSON.parse(fs.readFileSync(p,'utf8'));
 const arts=j.記事.filter(a=>{let s=JSON.stringify([a.問い,a.画面,a.本文,(a.絵||[]).map(g=>g.説明)]);for(const r of UI)s=s.replace(r,'');return !INNER.some(r=>r.test(s));});
 return {j,arts};}
function search(arts,q){const w=q.replace(/　/g,' ').trim().toLowerCase().split(/\s+/).filter(Boolean);
 return arts.filter(a=>{const b=a.本文||{};const trip=[...String(b.よくあるつまずき||'').matchAll(/\*\*([^*]+)\*\*/g)].map(m=>m[1]);
 const hay=[a.問い,...(a.別の言い方||[]),a.画面||'',a.分け方||'',...trip].join('\n').toLowerCase();return w.every(x=>hay.includes(x));});}
for(const p of process.argv.slice(2)){const {j,arts}=load(p);console.log('### '+p.replace(/.*[\/]/,'')+' 作った日 '+j.作った日+' 記事 '+j.記事.length+' 出る '+arts.length+' 外れ '+j.記事.filter(a=>!arts.includes(a)).map(a=>a.id).join(','));
 const ids=new Set(arts.map(a=>a.id));
 console.log('[分け方]');const names=[...new Set([...(j.分け方||[]).map(g=>g.名前),...arts.map(a=>a.分け方)])];
 for(const n of names){const xs=arts.filter(a=>a.分け方===n);console.log(n+'\t'+xs.length+'\t'+xs.map(a=>a.id).join('・'));}
 console.log('[5 語]');for(const [l,q] of [['初期設定','初期設定'],['延長','延長'],['シフト','シフト'],['領収書','領収書'],['源泉徴収','源泉'],['源泉徴収(札の字)','源泉徴収']]){const xs=search(arts,q);console.log(l+'\t'+q+'\t'+xs.length+'\t'+xs.map(a=>a.id).join('・'));}
 console.log('[症状]');for(const s of j.症状){const all=s.確かめる順.flatMap(x=>x.行き先);const ok=[...new Set(all.filter(i=>ids.has(i)))];const ng=all.filter(i=>!ids.has(i));
  console.log(s.症状+'\t段 '+s.確かめる順.length+'\t行き先 '+ok.length+'\t'+ok.join('・')+(ng.length?'\t束に無い '+ng.join('・'):'')+'\t行き先0の段 '+s.確かめる順.filter(x=>x.行き先.filter(i=>ids.has(i)).length===0).length);}
}
