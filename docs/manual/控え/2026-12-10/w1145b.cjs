// 382 を読み違いに分ける（相談役 12/10 11:45）
const fs=require('fs');const f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k=0;
const kon='（読み違いの確かめ＝相談役 12/10 11:45 の頼み・マニュアル用 CC が git show 297a2595 で行を開いた・下書きの CC の読みと合う）書き手は在る＝get_cast_mynumber の最後の定義 supabase/migrations/0201f_mynumber_key.sql:105（暗号文を返すだけ・service_role だけ）の :121-122 が audit_log_write_service(p_org_id, p_actor, \'read_cast_mynumber\', \'cast_sensitive:\'…) を書く。前の版は 0021_f2d_mynumber_crypto_payment.sql:184 の定義の :203（復号の前に記録）。これより後の定義は無い（0201f が最後）。呼ぶ所＝app/api/payroll/tax-report-csv/route.ts:87（人数分の read_cast_mynumber が出る）。前の読みは audit_log_write( だけを探し、_service の付く方を拾えていなかった（同じ読み違いの手がかり＝監査の書き手は audit_log_write と audit_log_write_service の 2 つ）。（前の根拠：';
L=L.map(l=>{if(!/^[|] 382 [|]/.test(l))return l;const c=l.split('|');if(c.length!==11)throw 1;
 if(c[5].trim()!=='supabase/migrations（audit_log_write の書き手）')throw 2;
 c[5]=' '+kon+c[5].trim()+'） ';
 const old=c[7].trim();if(!old.startsWith('残っている'))throw 3;
 c[7]=' 読み違い：書き手は 0201f_mynumber_key.sql:121（audit_log_write_service）に在る（相談役 12/10 11:45・行で確かめた 297a2595）（前：'+old+'） ';k++;return c.join('|');});
if(k!==1)throw 4;fs.writeFileSync(f,L.join('\n'));console.log('ok');
