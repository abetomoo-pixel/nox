// 12/9 相談役 12/9（写しを当てた報告への返事）：104 を一部直った・253:34 を写しの字に・69 に注（残りは束に無し）・50／350 に注（シフト管理へ は r3 の版 5）
// 使い方：node w1253.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,50));fs.writeFileSync(P(f),s.replace(a,()=>b));}
const W='docs/tmp/walk_e12_runs/20261209-123154_all/';
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 const ed=(n,fn)=>{const m=s.match(new RegExp('^[|] '+n+' [|].*$','m'));if(!m)throw new Error(n+' が無い');const c=m[0].split('|');fn(c);s=s.replace(m[0],()=>c.join('|'));};
 ed(104,c=>{const o=c[7].trim();if(!o.startsWith('残っている'))throw new Error('104 の状態');c[7]=' 一部直った：本番の画面で確かめ済み（相談役 12/9）・画面だけ［下書きの CC の 1 回目・門 h23・12/9 12:18 本番］＝「＋ スタッフを追加」の窓の欄の名が「働き方（任意・あとでスタッフの編集か 給与 › スタッフ からも）」になった（写し '+W+'we12_s286_owner_store2・we12_s286_mgr_add_full）。残る所＝同じ窓の契約の案内「契約：スタッフの編集か 給与 › スタッフ で変更。」は写しの絵に無い（台本の読み log.txt:55 では窓の中に在る＝絵での確かめ待ち）（前：'+o+'） ';});
 ed(69,c=>{c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9：残りの 2 つ＝「（発行フォームの金額に初期表示・日毎・人毎に発行時変更できます）」（deduction-panel）と店舗設定の「本人の退勤と店の端末から送りを記録するときの額（1 回）」（store-profile-panel.tsx:266・v5.ts:38）は、どの束の patch も触っていない＝**束は無し**（下書きの CC の表 nokori_1209 の 69 の行は「下書き 1 回目 01 字・直った」＝この 2 つを含んでいない）。下書きの CC の表に伝える） ';});
 for(const n of [50,350])ed(n,c=>{c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9：ホームの「今日のシフト」の「シフト管理へ ›」が、シフトの許可の無いスタッフにも出たまま（1 回目の写し we12_s42_noshift_home）＝下書きの CC の 3 回目（r3 の版 5・r3_42b）に入った） ';});
 fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 12:50（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の行が無い');
 rep(f,a[0],'- 12/09 12:53（相談役 12/9）：【重大】の外の 104 を残っている → 一部直った（窓の欄の名は直った・契約の案内は絵での確かめ待ち・写し walk_e12）。69 の残りは束が無し・50／350 に注（シフト管理へ は r3 の版 5）。\n'+a[0]);}
rep('q/253_contractor_hourly.md','2. 窓の「働き方（任意・あとで「勤怠・報酬」からも）」の「雇用形態」で「業務委託」を押す【写】。','2. 窓の「働き方（任意・あとでスタッフの編集か 給与 › スタッフ からも）」の「雇用形態」で「業務委託」を押す【写】。');
{const f='q/253_contractor_hourly.md';let s=fs.readFileSync(P(f),'utf8');const i=s.indexOf('\n---\n',4);if(i<0)throw new Error('253 の区切りが無い');
 s=s.slice(0,i)+'\n  - 2026-12-09（相談役 12/9）：下書きの CC の 1 回目（門 h23・12/9 12:18 本番）の写し '+W+'we12_s286_owner_store2 で、手順 2 の窓の欄の名を「働き方（任意・あとでスタッフの編集か 給与 › スタッフ からも）」に直した（食い違い 104）。'+s.slice(i);fs.writeFileSync(P(f),s);}
console.log('ok');
