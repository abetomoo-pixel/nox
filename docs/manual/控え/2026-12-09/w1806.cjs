// 12/9 相談役 12/9：食い違いに 404（店の端末の本人の画面の「ロック」で本人セッションが終わらない見込み）・402 の根拠の欄に直す形
// 使い方：node w<時刻>.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];const P=p=>path.join(M,p);
const G='開発の CC 12/9・コードの行で読んだ（画面ではまだ確かめていない）';
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');if(/^[|] 404 [|]/m.test(s))throw new Error('404 は在る');
 const m=s.match(/^[|] 403 [|].*$/m);if(!m)throw new Error('403 が無い');
 s=s.replace(m[0],()=>m[0]+'\n| 404 | 店の端末 › 本人の画面の「ロック」 | （「ロック」で本人の画面を終える） | 店の端末の本人の画面で「ロック」を押すと、終わりの理由 \'lock\' で本人セッションを終えに行くが、終わりの理由の決まり（CHECK）は 5 語（done・idle・manual・relogin・retired）だけで \'lock\' が無い＝DB の本人セッションが終わらない見込み（後の mig でも足されていない）。 | components/nox/kiosk-person-guard.tsx:57（endKioskPersonSession(…, "lock")）・app/api/kiosk/person-end/route.ts:11-12・supabase/migrations/0196_kiosk_person.sql:67-68（関数は lock を通し、行を lock で更新しに行く）・0190_duty_gate_device_bind.sql:3444（CHECK に lock が無い）（'+G+'） | '+G+' | 残っている | —（【重大】の外） | 店の端末で本人として入った人が「ロック」を押す時／束＝R195（mig 0309 に同乗・起草中） |');
 const r=s.match(/^[|] 402 [|].*$/m);if(!r)throw new Error('402 が無い');const c=r[0].split('|');c[5]=c[5].replace(/\s+$/,'')+'。直す形（相談役 12/9 の決め）：同じログインチャネルの時だけ新しい所属へ移す。ほかは消して、新しい店で付け直す ';s=s.replace(r[0],()=>c.join('|'));
 fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';let s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 17:48（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の行が無い');
 s=s.replace(a[0],()=>'- 12/09 18 時台（相談役 12/9）：【重大】の外に 404（店の端末の本人の画面の「ロック」で本人セッションが終わらない見込み＝終わりの理由の CHECK に lock が無い・束＝R195）。402 に直す形（同じログインチャネルの時だけ移す・ほかは消して付け直す）。\n'+a[0]);fs.writeFileSync(P(f),s);}
console.log('ok');
