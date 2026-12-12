// 相談役 12/10 13:30：写しの頼み #52・#26・#55・#9・417 を【重大】へ・418 を足す
const fs=require('fs');
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw new Error('x '+a.slice(0,40));return s.replace(a,b);};
const SH='docs/tmp/plan_1203/S2/shots_C_1210/';
// A 写しの頼み_未52
let f='写しの頼み_未52_2026-12-08.md';let L=fs.readFileSync(f,'utf8').split('\n');
const P={'52':['撮れた（段 C・12/10・相談役が見た）','ws_C5a_break_punch_note_owner_w1280_prod.png'],
 '26':['撮れた（段 C・12/10・相談役が見た）','ws_C5d_anonymize_window_owner_w1280_prod.png'],
 '55':['撮れた（段 C・12/10・相談役が見た）','ws_C5e_cast_plan_month_owner_w1280_prod.png'],
 '9':['一部撮れた（注は在る・窓と帯はまだ）','ws_C5b_kiosk_note_owner_w1280_prod.png']};
const H=L.findIndex(l=>l.startsWith("| # | 画面と道"));if(H<0)throw "H";let k=0;L=L.map((l,j)=>{if(j<=H)return l;const m=l.match(/^\| (\d+) \|/);if(!m||!P[m[1]])return l;const c=l.split('|');if(c.length!==9)throw 'n'+m[1];
 const old=c[5].trim();c[5]=' **'+P[m[1]][0]+'**＝'+SH+P[m[1]][1]+'（並べ_段Cの写し_2026-12-10.md・相談役 12/10 13:30）（前：'+old+'） ';k++;return c.join('|');});
if(k!==4)throw 'k'+k;fs.writeFileSync(f,L.join('\n'));
// B 撮る順
f='写しの頼み_撮る順_サンプル店_2026-12-09.md';let s=fs.readFileSync(f,'utf8');
s=rep(s,'#52（休憩の打刻の注）','#52（休憩の打刻の注・**撮れた**＝段 C 12/10）');
s=rep(s,'#9（キオスク端末の発行の欄の注）','#9（キオスク端末の発行の欄の注・**一部撮れた**＝注は在る・窓と帯はまだ）');
s=rep(s,'#25・#26（古い顧客・匿名化）','#25・#26（古い顧客・匿名化＝#26 の窓は**撮れた**＝段 C 12/10）');
s=rep(s,'#105・#55・#47','#105・#55（**撮れた**＝段 C 12/10）・#47');
s=rep(s,'- 使い道（元の表の列）：','- **撮れた（相談役 12/10 13:30・並べ_段Cの写し_2026-12-10.md）**：#52（段 2）・#26（段 7）・#55（段 5）＝撮れた 3・#9（段 2）＝一部撮れた 1（注は在る・窓と帯はまだ）。段の計 100 は撮る物の数のまま（段の数は変えない）＝撮り終えた 3・一部撮れた 1・まだ 96。\n- 使い道（元の表の列）：');
fs.writeFileSync(f,s);
// C 食い違い 417 と 418
f='食い違い.md';L=fs.readFileSync(f,'utf8').split('\n');k=0;
L=L.map(l=>{if(!/^\| 417 \|/.test(l))return l;const c=l.split('|');if(c.length!==11)throw 'c417';
 c[2]=rep(c[2],'（【重大】の見立て・仮）','【重大】');
 c[5]=' '+c[5].trim()+'。開発の CC の読み（12/10・docs/tmp/plan_1203/R417_1210/README_R417_1210.md＝sha256 eda4f865679c3ee735849ca878ac8ac4b9294864c8cb90dd2fe0b7fb39ca44fb・297a2595）＝route は店を照らしていない：route.ts:35 は役（owner か manager）と会社だけを見る・:65（キャスト＝id と org_id）と :70（スタッフ＝memberships を id だけ）は相手の店を読まない。関数の側は自店を照らす＝0228_retire_login_line.sql:181-183（staff_deactivate・店長は自店だけ）・:187（店長が解除できるのは役 staff だけ）・:55-57（cast_leave・店長は自店だけ）・0273:49（auth_sessions_revoke）。届く幅＝同じ会社のほかの店の、在籍を解除済みの人（キャストはどの店でも・スタッフの在籍はどの役でも＝店長・管理者・オーナーの在籍も）・他の会社には届かない（:65・:77 で会社を照らす・会社はセッションから :33）・戻す道あり（相手の店のオーナーか店長が在籍に戻し、同じ route の unban で外す・在籍していないまま ban だけを外す道は無い）。直しの起草＝同じ置き場（client_r417_retire_store_guard.patch・verify の下書き・当てていない） ';
 c[6]=' '+c[6].trim()+'・開発の CC（行で確かめた 12/10） ';
 if(!c[7].trim().startsWith('残っている'))throw 's417';
 c[8]=' B（権限）（相談役 12/10 13:30・開発の CC が行で確かめた）（前：'+c[8].trim()+'） ';k++;return c.join('|');});
if(k!==1)throw 'k417';
const i=L.findIndex(l=>/^\| 417 \|/.test(l));if(L.some(l=>/^\| 418 \|/.test(l)))throw 'e418';
const r418='| 418 | キャスト › 詳細 › 待遇・バック › 待遇プランの切替の窓の注 | 「上書きは維持されます（個別の上書きは切替後もそのまま効きます）。確定済みの給与期には適用できません（確定していない期なら、今日より前の日付も選べます）。」 | 切替は「適用する月（既定＝翌月）」で選ぶ形（「◀ 2027 年 1 月分から ▶」）＝日付を選ぶ欄は無い。注だけ「今日より前の日付も選べます」と日付で書いている（字の誤り）。 | '+SH+'ws_C5e_cast_plan_month_owner_w1280_prod.png（sha256 9cbf936b6fe90691e065c2261cf9ff2befc174c2fcc75bcf590b3a80d433d384・本番の画面・12/10 12:28:24・相談役が見た）・並べ_段Cの写し_2026-12-10.md の C5e の気づき（§109）・字の在る所＝app/(manage)/casts/casts-board.tsx:1492（297a2595・mig0205On() の時の字） | 自分（絵と行で読んだ） | 残っている | —（【重大】の外・字の誤り（相談役 12/10 13:30）） | キャストの待遇プランを切り替える時／人：オーナー・店長／頻度：プランを替えるたび |';
if(r418.split('|').length!==11)throw 'c418';L.splice(i+1,0,r418);
fs.writeFileSync(f,L.join('\n'));console.log('ok');
