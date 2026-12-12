const fs=require('fs');const f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k=0;
const add={'6':'（総点検 12/10・分け a）mig の最後の定義＝pricing_resolve_core は 0272_bundle_s.sql:31（12/4・足したのは無効のランクの行を外す 1 行＝:65・延長の選び方は同じ）・ext_menu_pick は 0187 のまま。','7':'（総点検 12/10・分け a）mig の最後の定義＝check_extension_add は 0279_ext_nom_bill_567.sql:524（延長指名の ON／OFF は押した時に店の値を読む＝:638・:676）・check_time_charge_apply は 0287_leave_same_minute_ext_sum.sql:247（:450）・額は ext_nom_attach が伝票の started_at で引く（0279:479）＝開いている伝票にも次の延長から効く（動きは同じ）。'};
L=L.map(l=>{const m=l.match(/^[|] (\d+) [|]/);if(!m||!add[m[1]])return l;const c=l.split('|');if(c.length!==11)throw 1;c[5]=' '+add[m[1]]+'（前の根拠：'+c[5].trim()+'） ';k++;return c.join('|');});
if(k!==2)throw 2;fs.writeFileSync(f,L.join('\n'));console.log('ok');
