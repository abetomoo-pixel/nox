// 378 の根拠に「行で確かめた」を足す（相談役 12/10 11:25）・状態は触らない
const fs=require('fs');const f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k=0;
const add='（行で確かめた（297a2595・相談役は絵を見ていない・マニュアル用 CC 12/10）：app/api/kiosk/provision/route.ts:147 で kiosk_reissue_revoke を呼び、:148 が失敗の時に 200 で operator_closed:false と warn を返す・app/(manage)/master/kiosk-device-panel.tsx:167 が operator_closed === false の時に「操作担当の解除を終えられませんでした（新しいパスワードは発行済みです）。もう一度「認証情報を再発行」を押すか、「無効化」してください」を出す＝下書きの CC の読みと合う。関数の断り（0264_kiosk_reissue_revoke_121.sql:35-42＝forbidden・not found）は、route が先に止める（route.ts:56・:58・:138・:139）＝画面から失敗を起こす道は読んだ行には無い）';
L=L.map(l=>{if(!/^[|] 378 [|]/.test(l))return l;const c=l.split('|');if(c.length!==11)throw 1;if(c[5].includes('297a2595'))throw 2;
 c[5]=' '+c[5].trim()+add+' ';k++;return c.join('|');});
if(k!==1)throw 3;fs.writeFileSync(f,L.join('\n'));console.log('ok');
