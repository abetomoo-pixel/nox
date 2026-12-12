const fs=require('fs');const dir=process.argv[2];
function rep(f,a,b){const p=dir+'/'+f;let s=fs.readFileSync(p,'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' count '+n+' : '+a.slice(0,40));fs.writeFileSync(p,s.replace(a,b));}
// 食い違い.md の行の状態の欄（列 7）を、行の頭（| 番号 | 【重大】）で絞って置き換える。前の字は（前：…）で残す
function setState(n,txt){const p=dir+'/食い違い.md';const L=fs.readFileSync(p,'utf8').split('\n');
  const i=L.map((l,k)=>l.startsWith('| '+n+' | 【重大】')?k:-1).filter(k=>k>=0);if(i.length!==1)throw new Error('row '+n+' '+i.length);
  const c=L[i[0]].split('|');if(c.length<10)throw new Error('cols '+n);const old=c[7].trim();
  c[7]=' '+txt+'（前：'+old+'） ';L[i[0]]=c.join('|');fs.writeFileSync(p,L.join('\n'));}
setState(8,'直った（相談役 12/7）：3d7bac88。元の字＝キャストの詳細のプランの「変更」は日付で選ばせるが、月の途中の日は実は翌月から効く。直しが触れた所＝束 P（適用する月で選ぶ・送るのはいつも月の 1 日＝casts-board.tsx:1486・month-step.tsx・plan-switch.ts:24-41）。確かめ＝本番の画面で確かめ済み（相談役 12/5）。触れていない所＝無し（相談役 12/7）。並べ＝洗い出し_直った_2026-12-07.md の 8');
setState(61,'直った（相談役 12/7）：f2604bd1・0272。元の字＝ランクを無効にしても、割り当て済みのキャストの指名料はそのランクの額のまま。直しが触れた所＝0272 ★1 pricing_resolve_core（0272_bundle_s.sql:65＝無効のランクの行を外す）。確かめ＝本番の検証（本文の md5 94f00fb5…）・事前確認で当たる行 0（行で確かめた・画面は見ていない）。触れていない所＝無し（相談役 12/7）。並べ＝洗い出し_直った_2026-12-07.md の 61');
setState(250,'直った（相談役 12/7）：f2604bd1・0272。元の字＝納付の記録（withholding_payment_record）が監査を書かない。直しが触れた所＝0272 ★6（audit_log_write・0272_bundle_s.sql:428-429）。確かめ＝本番の検証（行で確かめた・画面は見ていない）。触れていない所＝無し（相談役 12/7）。付記＝課金の柵（billing_writable_of）が無いのは元の字の外＝別の気づきとして残す（B13.md の 250 の節）。並べ＝洗い出し_直った_2026-12-07.md の 250');
rep('build/道具/wake.tsv','手つかず\t8・9・61・66・','手つかず\t9・66・');
rep('build/道具/wake.tsv','・249・250・254・','・249・254・');
rep('build/道具/mikomi.cjs','"277":"直った（束 P 3d7bac88・G-1 の直し 683d8758・本番の写しと台本の控えで確かめ済み・相談役 12/7）"}','"277":"直った（束 P 3d7bac88・G-1 の直し 683d8758・本番の写しと台本の控えで確かめ済み・相談役 12/7）","8":"直った（束 P 3d7bac88・本番の画面で確かめ済み・相談役 12/7）","61":"直った（束 N2 0272・本番の検証と事前確認・相談役 12/7）","250":"直った（束 N2 0272・本番の検証・相談役 12/7）"}');
rep('build/道具/matome.cjs','- 12/07（相談役）：**277 を残っている → 直った**','- 12/07 夜（相談役）：**8・61・250 を残っている → 直った**（8＝束 P・本番の画面／61＝0272 ★1・検証と事前確認の当たり 0／250＝0272 ★6・検証。触れていない所は無し。250 の課金の柵は元の字の外＝別の気づき）。\n- 12/07（相談役）：**277 を残っている → 直った**');
console.log('ok');
