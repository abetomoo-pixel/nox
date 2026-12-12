// 12/9 相談役：撮り直し walk_e16 の根拠を 166・391 に足す（状態は動かさない）・名指しの前と後の 1 枚
const fs=require('fs'),path=require('path');const M=process.argv[2];
const W16='docs/tmp/walk_e16_runs/20261209-191435_default/';
{const f=path.join(M,'食い違い.md');let s=fs.readFileSync(f,'utf8');
 const app=(n,t)=>{const re=new RegExp('^[|] '+n+' [|][^\n]*$','m');const l=re.exec(s);if(!l)throw new Error(n);const c=l[0].split('|');if(c.length!==11)throw new Error(n+' 欄 '+c.length);c[5]=c[5].replace(/\s*$/,'')+t+' ';s=s.replace(l[0],()=>c.join('|'));};
 app(166,'・（12/9 門 h25：当たる条件の店舗設定 › レジ の「途中合流」の欄は画面から無くなった＝撮り直し '+W16+'we16_e3prof_store_profile_register_owner_w1280_prod.png・log.txt:123・相談役が写しで見た。状態は動かさない＝この行は人数の＋の確かめの文の話）');
 app(391,'・（12/9 撮り直し '+W16+'log.txt:78・:84 でも、答えの前は 3 つとも押せない・答えの後は押せる＝記録は OK・写しは未確認（相談役は絵で見ていない））');
 fs.writeFileSync(f,s);}
console.log('ok');
