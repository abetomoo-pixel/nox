// 124 の根拠に log の行を足す（相談役 12/10 12:10）・状態は触らない
const fs=require('fs');const f='食い違い.md';let L=fs.readFileSync(f,'utf8').split('\n');let k=0;
const add='（12/10 ビルドの字＝開発の CC が本番の今のビルド ZWf1pLmudNV2DQX_14uXt（門 h26）を外から読んだ：/master/system?tab=devices のチャンク page-c6e0db35898d37c9.js に KIOSK_BAN_FAIL_TEXT（297a2595 の lib/nox/kiosk/device-errors.ts:30）の字「端末は無効化しましたが、端末アカウントのログインを止められませんでした…」が在る＝docs/tmp/plan_1203/S2/check_378_124_1210.log（sha256 117e642aaedf431bbd05439b8d0c074dc838a856d2ef1e95eb22963905bcdc7e）の 11:57:23 の行。同じ log の 11:56:56 の「無い」は /setup のチャンクを読んだ 1 回目（確かめにならない＝log の 11:57:12 の行）。削除の失敗の字（device-errors.ts:31 KIOSK_AUTH_DELETE_FAIL_TEXT）は log で確かめていない。相談役は報告の字で受けた（絵は見ていない））';
L=L.map(l=>{if(!/^[|] 124 [|]/.test(l))return l;const c=l.split('|');if(c.length!==11)throw 1;if(c[5].includes('check_378_124'))throw 2;
 c[5]=' '+c[5].trim()+add+' ';k++;return c.join('|');});
if(k!==1)throw 3;fs.writeFileSync(f,L.join('\n'));console.log('ok');
