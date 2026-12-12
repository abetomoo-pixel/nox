// 12/10 17:50 相談役：419・421＝外（字の誤り）・420＝【重大】B・238＝一部直った・422 を足す・wake.tsv の起草中に 420
const fs=require('fs'),path=require('path');const dir=process.argv[2];
const f=path.join(dir,'食い違い.md');const L=fs.readFileSync(f,'utf8').split('\n');
const at=n=>{const i=L.findIndex(l=>l.startsWith('| '+n+' | '));if(i<0)throw new Error(n+' 無し');const c=L[i].split(' | ');if(c.length!==9)throw new Error(n+' 欄 '+c.length);return [i,c];};
const end=s=>s.replace(/ \|$/,'');
const KARI='（【重大】の見立て・仮）';
const DEV='・開発の CC の洗い出し（12/10）＝同じ向きの字の在る所：components/nox/daily-pay-form.tsx:121（発行の失敗の字「…（前払だけ＝期の精算で源泉）」）・:167・:186／lib/nox/payroll/settlement-cycle.ts:11／app/(manage)/master/store-profile-panel.tsx:311／app/(manage)/setup/setup-wizard.tsx:655（初期設定の「前払（仮払）」の説明「源泉はその場では引きません。」）・額の計算は合っている（開発の CC が 3 つの例で見込みと発行の差 0 円を確かめた 12/10）';
const PREV='（前：B（お金）の見立て（仮）・相談役 12/10 17:40）';
// 238
{const [i,c]=at(238);if(c[6]!=='残っている')throw new Error('238 状態 '+c[6]);
c[6]='一部直った（相談役 12/10）：束 AR（mig 0298＝12/10 13:2x 本番・client 27dc1c58）。本番の写し docs/tmp/plan_1203/S2/shots_G3_1210/ws_AR_receivable_policy_owner_w1280_prod.png（sha256 886525bf537cf9fe46fb6e82aa1dae33044af6c09028f18e5305d51fc4bab222・12/10 17:23:28・相談役が見た）で、店舗設定 › 税と請求 › 売掛の「キャストの給与から天引きできる」の欄（OFF）と説明の字だけ確かめた。日報の「◯年◯月の給与で天引き予定」と「印を外す」・「雇用のキャストは 4 分の 1 まで」の欄は絵が無い（並べ_門3の写し_2026-12-10.md・§114）（前：残っている）';L[i]=c.join(' | ');}
// 419・421
for(const n of [419,421]){const [i,c]=at(n);if(!c[1].startsWith(KARI))throw new Error(n+' 頭');c[1]=c[1].slice(KARI.length);
c[4]+=DEV;if(!c[7].startsWith('B（お金）の見立て（仮）'))throw new Error(n+' 重さ');c[7]='—（【重大】の外・字の誤り（相談役 12/10 17:50））'+PREV;L[i]=c.join(' | ');}
// 420
{const [i,c]=at(420);if(!c[1].startsWith(KARI))throw new Error('420 頭');c[1]='【重大】'+c[1].slice(KARI.length);
c[4]+='・開発の CC の読み（12/10）：3 つの例では見込みと発行の差 0 円。ただし (a) 前の前払の拾い方（画面は biz_date・関数は settle_period）(b) 繰り下げの前払の日数 (c) 退店日、の 3 つで見込みがずれうる。直しは束 F2（起草中）';
c[7]='B（お金・相談役 12/10 17:50）'+PREV;
const a='束＝未定（束 F の字・開発の CC の調べ待ち） |';if(c[8].split(a).length!==2)throw new Error('420 いつ');c[8]=c[8].replace(a,'束＝F2（起草中）（前：束＝未定（束 F の字・開発の CC の調べ待ち）） |');L[i]=c.join(' | ');}
// 422
{const [i]=at(421);if(L.some(l=>l.startsWith('| 422 | ')))throw new Error('422 在る');if(/^\| \d+ \| /.test(L[i+1]||''))throw new Error('421 の次に行');
const r=['422','店舗設定 › 営業時間・定休日 › シフトの時間（値が空＝営業時間と同じの曜日）',
'始まりと終わりの欄に、どちらも店の開始時刻を薄い字で出す（絵＝月〜土の営業 20:00-翌02:00 の行で、始まり「20:00」・終わり「20:00」・札「営業時間と同じ」）',
'値が空の時は「営業時間と同じ」（例 20:00〜翌02:00）の意味なのに、終わりの欄も店の開始時刻を出すので、シフトの時間が 20:00〜20:00 に見える。保存されている値は null で正しい（見せ方だけの誤り・相談役 12/10 17:50）。',
'絵 docs/tmp/plan_1203/S2/shots_G3_1210/ws_T_shift_tier_table_owner_w1280_prod.png（sha256 deb44d979616861ee1570b7259b630840d43375a13f71d081d752b50327dee3c・本番の画面・12/10 17:23:10・相談役が見た）・字の在る所＝components/nox/shift-hours-card.tsx:16（値が空なら始まり・終わりとも空の値）・:64-65（始まりと終わりの欄）・components/ui/time-input.tsx:113（値が空の時の字＝startAt の時刻・行で読んだ・終わりの欄でも開始の時刻になる訳は読んでいない）',
'相談役（絵で見た 12/10 17:50）・マニュアル用 CC が行で読んだ','残っている','—（【重大】の外・見せ方の誤り（相談役 12/10 17:50））',
'シフトの時間を決めていない曜日の営業時間のページを開くたび／人：オーナー・店長／束＝F2（起草中）'];
L.splice(i+1,0,'| '+r.join(' | ')+' |');}
fs.writeFileSync(f,L.join('\n'));
// wake.tsv
{const w=path.join(dir,'build','道具','wake.tsv');let s=fs.readFileSync(w,'utf8');const a='起草中\t\n';if(s.split(a).length!==2)throw new Error('wake 起草中');s=s.replace(a,'起草中\t420\n');fs.writeFileSync(w,s);}
console.log('ok');
