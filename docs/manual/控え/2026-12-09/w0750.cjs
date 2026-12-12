// 12/9 07:50 相談役 12/9 朝（07:45 の報告への返事）：392 に注を 1 行（mig 0288 は 07:42:44 に本番の DB に当たった・門と写しはこれから・状態は動かさない）
// 使い方：node w0750.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const D=process.argv[2];const P=p=>path.join(D,p);
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');
 const m=s.match(/^\| 392 \|.*$/m);if(!m)throw new Error('392 が無い');const c=m[0].split('|');
 const a='当てるのは 12/9 の朝）';if(!c[7].trim().startsWith('残っている')||!c[7].trim().endsWith(a))throw new Error('392 の状態が想定と違う：'+c[7]);
 c[7]=c[7].replace(/\s+$/,'')+'（注・相談役 12/9 朝：mig 0288 は 12/9 07:42:44 に本番の DB に当たった・画面は触らない直し・門と本番の写しはこれから・状態は相談役が写しを見てから） ';
 s=s.replace(m[0],()=>c.join('|'));fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';const s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 07:45（相談役 12\/9 朝）.*$/m);if(!a)throw new Error('matome の 07:45 の行が無い');
 if(s.split(a[0]).length!==2)throw new Error('matome の当たりが 1 でない');
 fs.writeFileSync(P(f),s.replace(a[0],()=>'- 12/09 07:50（相談役 12/9 朝）：392 に注（mig 0288 は 07:42:44 に本番の DB に当たった・門と写しはこれから・状態はまだ動かさない）。\n'+a[0]));}
console.log('ok');
