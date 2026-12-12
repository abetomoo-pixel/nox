// 12/9 10:15 相談役 12/9（束 E-3 の洗い出しへの返事）：問いの答えを 洗い出し_束E3 に入れる（記事と状態は触らない）
// 使い方：node w1015.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const f=path.join(process.argv[2],'洗い出し_束E3_2026-12-09.md');
let s=fs.readFileSync(f,'utf8');const T='（相談役 12/9 の答え）';
function row(re,fn){const m=s.match(re);if(!m)throw new Error('行が無い：'+re);if(s.split(m[0]).length!==2)throw new Error('当たりが 1 でない');s=s.replace(m[0],()=>fn(m[0]));}
const set5=(r,v)=>{const c=r.split('|');c[5]=' '+v+' ';return c.join('|');};
row(/^\| 94:36-38（途中合流の決まりを変える） \|.*$/m,r=>set5(r,'**決め待ち**'+T+'：Agoora に決めを聞いている（推奨＝設定を画面から外す）。答えが来るまで節を動かさない'));
row(/^\| 94:42-43（いつから効くか） \|.*$/m,r=>{const c=r.split('|');c[5]=c[5].replace(/\s+$/,'')+'。直すのは束 E-3 が本番に出た後に 1 回'+T+' ';return c.join('|');});
row(/^\| 94:49（つまずき） \|.*$/m,r=>{const c=r.split('|');c[5]=c[5].replace(/\s+$/,'')+'。束 E-3 の後に 1 回'+T+' ';return c.join('|');});
row(/^\| 94:50（つまずき） \|.*$/m,r=>set5(r,'**外さずに替える**'+T+'：「＋」を押すと毎回「セットを足しますか」と聞かれる、の説明の行に。字は写しで読んだ物だけ（束 E-2 の写し we6_people_join の「セットを足しますか」「セットを足す」「人数だけ」）。直すのは束 E-3 の後に 1 回'));
row(/^\| 94_people_count:27-29（まず知っておくこと） \|.*$/m,r=>{const c=r.split('|');c[5]=c[5].replace(/\s+$/,'')+'。直すのは束 E-3 が本番に出た後に 1 回（E-2 の写しで先に直さない）'+T+' ';return c.join('|');});
row(/^\| 90_vip_pricing:48（いつから効くか） \|.*$/m,r=>{const c=r.split('|');c[5]=c[5].replace(/\s+$/,'')+'。束 E-3 の後に 1 回'+T+' ';return c.join('|');});
row(/^\| 06_open_and_checkout:85-86（手順 4） \|.*$/m,r=>set5(r,'本文は足さない。113 への案内を 1 行だけ足す（止めの説明は 113 に 1 か所）'+T));
s=s.replace(/\n*$/,'\n')+'\n## 4. 問いの答え（相談役 12/9）\n\n1. 94:36-38＝決め待ち（Agoora に聞いている・推奨＝設定を画面から外す）。答えが来るまで節を動かさない。\n2. 94:50＝外さずに替える（「＋」を押すと毎回「セットを足しますか」と聞かれる、の説明の行に・字は写しで読んだ物だけ）。\n3. 06＝本文を足さない。113 への案内を 1 行だけ（止めの説明は 113 に 1 か所）。\n4. 94・90＝束 E-3 が本番に出た後に 1 回で直す（E-2 の写しで先に直さない）。\n';
fs.writeFileSync(f,s);console.log('ok');
