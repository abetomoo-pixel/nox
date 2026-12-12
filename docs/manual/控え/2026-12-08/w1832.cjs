// 相談役 12/8 夜（下書きの CC の紙 docs/tmp/draft_1208/sort150_1208.md）：1＝【重大】へ 6 件／2＝直った 5 件／3＝「残っている」の一部直った 6 件／4＝新しい番号 385〜387
// 使い方：node w1832.cjs <docs/manual の置き場>
const fs=require('fs'),path=require('path');const M=process.argv[2];const P=f=>path.join(M,f);
const rd=f=>fs.readFileSync(P(f),'utf8');const wr=(f,t)=>fs.writeFileSync(P(f),t);
const rep=(f,a,b)=>{const t=rd(f);const n=t.split(a).length-1;if(n!==1)throw new Error(f+' 当たり '+n+'：'+a.slice(0,40));wr(f,t.replace(a,()=>b));};
const SRC='下書きの CC 12/8・docs/tmp/draft_1208/sort150_1208.md';const WHO='・下書きの CC 12/8・読みだけ・動かしていない';const UP='・下書きの CC 12/8 の読み・相談役 12/8 に上げた）';
const BU='束＝下書きの CC の束';
const U={
195:{w:'B（お金'+UP,c:'過ぎた日の未処理の出勤の希望がある時に「希望どおり一括採用」を押す店（承認待ちの一覧と一括採用は日で絞らない・確定シフトどおりに払う店では給与の行が増える・見込み）／'+BU+'／決め＝要る（紙の案 A 推奨＝過ぎた日の希望は一括の対象から外し行は「見送り」だけ）（'+SRC+'）',r:'app/(manage)/shift/shift-board.tsx:461-463・1860-1865・0183_shift_staff_reservation_guest_norm_intent.sql:284-333（'+SRC+'）'},
214:{w:'B（お金'+UP,c:'店が「遅刻」と記録し、遅れが猶予以内の日（シフト › 今日の行は「出勤 HH:MM」と出るのに、上の数と給与は遅刻に数える＝店が気づかず遅刻の控除が入る・見込み）／'+BU+'／決め＝要らない（'+SRC+'）',r:'app/(manage)/shift/shift-board.tsx:1222-1230・1614・1626・lib/nox/shift/late.ts:40-46・lib/nox/shift/today-row.ts:86-91（'+SRC+'）'},
67:{w:'B（お金'+UP,c:'待遇プランを直す時（どの節の保存も全部の欄を送るのに、ノルマの 4 つなどは直しても「未保存」が出ない＝別の節の未保存の直しが気づかずに一緒に保存される）／'+BU+'／決め＝要らない（'+SRC+'）',r:'app/(manage)/master/cast-comp/plan/plan-editor.tsx:703・289-322・266-268・395（'+SRC+'）'},
286:{w:'B（権限'+UP,c:'2 店以上のオーナーが 2 店目を見ながら「＋ スタッフを追加」を開く時（配属店の欄が名前の順の先頭の店に戻る＝見落とすと 1 店目のスタッフとして作られ 1 店目の画面に入れる・見込み）／'+BU+'／決め＝要らない（'+SRC+'）',r:'app/(manage)/staff/staff-board.tsx:110・342・app/(manage)/staff/page.tsx:33・app/(manage)/casts/casts-board.tsx:1887（'+SRC+'）'},
86:{w:'A（運用が止まる'+UP,c:'初期パスワードのままの印が付いたキャストが LINE でログインする時（変更の画面へ送られ、今のパスワードを聞かれて本人の画面に入れない・見込み）／'+BU+'／決め＝要る（紙の案 A 推奨＝LINE で入ったセッションは変更の画面へ送らない）（'+SRC+'）',r:'lib/nox/auth/must-change.ts:16-20・30・app/api/line/session/route.ts:26-27・lib/supabase/middleware.ts:82（'+SRC+'）'},
78:{w:'A（運用が止まる'+UP,c:'定休日の曜日に臨時営業を入れた日に予約を取る時（予約の画面が曜日だけを読み「選択された日は定休日です」で止める・臨時休業の日は画面が通し関数が \'closed day\' で断る）／'+BU+'／決め＝要らない（'+SRC+'）',r:'components/nox/special-days-panel.tsx:67・app/(manage)/register/reservation-panel.tsx:226-227・303・349・481（'+SRC+'）'}};
const FX='直った（下書きの CC が行で確かめた（12/8））：';
const F={48:FX+'47cc5c26・app/(manage)/casts/casts-board.tsx:1690「スタッフ・システム › 権限・情報管理 › キャスト会計の許可 で許可」・1691・道筋は lib/nox/master/nav.ts:66-67 と合う（残りは画面に出ないコメントだけ＝casts-board.tsx:1688・lib/nox/register/p173.ts:160）',
80:FX+'69c57812（束 G 11/29）・app/(manage)/master/business-hours/page.tsx:38-42（2 店以上なら左上の店の 1 店だけを渡す）・business-hours-panel.tsx:286・旗 MIG_0203_APPLIED true（lib/nox/rules-0175/flag.ts:306）（残りの見込み＝切替時刻の欄に店の名は出ない・左上の店で分かる）',
102:FX+'f2604bd1（束 N2 12/4）・app/(manage)/setup/setup-wizard.tsx:691-692・696・lib/nox/setup/v5.ts:366・505（追加の窓・給与 › スタッフは 5ca63f00・mig 0267）',
129:FX+'c233f00b（束 R）・app/mine/wishes/wish-form.tsx:42（カレンダーの今日＝営業日）・app/mine/wishes/page.tsx:27・36・91',
183:FX+'ec7e1e98（店の「源泉区分の既定」の 2 択ごと外した）・app/(manage)/master/store-profile-panel.tsx:419・app/(manage)/setup/setup-wizard.tsx:652-653'};
const PT='一部直った（下書きの CC が行で確かめた（12/8））：';
const Pp={45:PT+'ce00d3a1（reg=off のクエリは外した・app/(manage)/register/page.tsx:27 と app/(manage)/layout.tsx:155 は redirect("/dashboard")・出勤していないだけの人にはホームが案内を出す＝dashboard/page.tsx:99）。残る所＝会計の許可の無いスタッフは案内も出ない（lib/nox/register/register-visibility.ts:21）＝URL を開くとホームに戻るだけで理由が出ない',
88:PT+'207cd796（束 A＝所属の無い人は /login?reason=noaccess で「このアカウントは、現在ご利用いただけません。…」・lib/nox/auth/no-access.ts:8）。残る所＝店の端末の ID と運営者は noAccessOf（no-access.ts:26）で外され、印の無い /login に戻る＝文が出ない',
192:PT+'ec7e1e98（店舗設定の 2 択は外れた＝183 と同じ）。残る所＝初期設定に「ホステス報酬」が残る（app/(manage)/setup/setup-wizard.tsx:653）・人ごとの画面の呼び名は「ホステス等」（lib/nox/payroll/withholding-kind.ts:27・33）',
195:PT+'2b574329（休みの希望は一括採用の数と対象から外れた・shift-board.tsx:1860-1862）・c233f00b（「上で選んだ期間の札」は期間ごと無くなった・裁定589-d）。残る所＝承認待ちの一覧と一括採用は日で絞らない＝過ぎた日の未処理の希望も入る（shift-board.tsx:461-463・1863・shift_wish_decide も過ぎた日を断らない）・確認待ちの数（shift-board.tsx:1865）は読み込んだ範囲の行だけ',
225:PT+'d40e3014（説明の 2 回目は外れた・束 H 裁定577）。残る所＝「終日」の既定は外れているのに「チェックを外して」と言う（shift-board.tsx:2169-2170）・時刻の欄は 47 時台まで、関数は翌 24:00 まで受けるのに字は「00:00〜24:00」（shift-board.tsx:2221・184）・凡例が 2 つ（shift-board.tsx:2118・2140-2145）',
268:PT+'節の頭の札は判定期間とタイミングでは「未保存」が付く（plan-editor.tsx:566・直した commit は見当たらない）。残る所＝対象ランクと判定基準は札の鍵に無い・右の「保存状態」（plan-board.tsx:262）は plan-editor.tsx:268 の売上とポイントのスライドだけを読む＝対象ランク・判定期間・判定のタイミングを変えても右は「保存済み」'};
const SRC2='下書きの CC 12/8・docs/tmp/draft_1208/MORNING_1209.md の「ついでに見えた事」';
const NEW=['| 385 | マスタ › 商品管理 › 一括登録（種類の字） | 「ドリンク・シャンパン・ボトルのいずれか」 | 関数はフード・その他も通す（字が今の動きと合わない）。 | lib/nox/product-bulk.ts:115（'+SRC2+'） | 下書きの CC 12/8・読みだけ・動かしていない | 残っている | — | — |',
'| 386 | 商品 › 一括登録の失敗（名前の長さ） | 辞書の \'bad name\'「（50 字以内）」 | 商品の一括登録の名前の上限は 80 字で、字と合わない。 | lib/nox/errors/index.ts:25・supabase/migrations/0256_resv_bulk_referral_322_141_233.sql:226（'+SRC2+'） | 下書きの CC 12/8・読みだけ・動かしていない | 残っている | — | — |',
'| 387 | 店舗設定（ページの頭の注） | ページの頭の注「機能の公開＝利用機能のタブ」 | 実際は「シフトと打刻」のタブに出る（注だけ・画面の字は合っている）。 | app/(manage)/master/store-profile/page.tsx の頭の注・:102（'+SRC2+'） | 下書きの CC 12/8・読みだけ・動かしていない | 残っている | — | — |'];
{const f='食い違い.md';const L=rd(f).split('\n');const seen={};let at384=-1;
for(let i=0;i<L.length;i++){const c=L[i].split('|');if(c.length<11||!/^\d+$/.test(c[1].trim()))continue;const n=+c[1].trim();if(n===384)at384=i;if(n>=385)throw new Error('385 以上が在る');
 const old=c[7].trim();
 if(U[n]){seen['u'+n]=1;if(/【重大】/.test(c[2]))throw new Error('already '+n);c[2]=' 【重大】'+c[2].trim()+' ';c[5]=' '+c[5].trim()+'・'+U[n].r+' ';c[6]=' '+c[6].trim()+WHO+' ';c[8]=' '+U[n].w+'（前：'+c[8].trim()+'） ';c[9]=' '+U[n].c+' ';
  if(!Pp[n]&&!/^残っている/.test(old))throw new Error('state '+n);}
 if(F[n]){seen['f'+n]=1;c[7]=' '+F[n]+'（前：'+old+'） ';}
 if(Pp[n]){seen['p'+n]=1;if(!/^残っている/.test(old))throw new Error('not open '+n);c[7]=' '+Pp[n]+'（前：'+old+'） ';}
 L[i]=c.join('|');}
for(const k of Object.keys(U))if(!seen['u'+k])throw new Error('no u'+k);for(const k of Object.keys(F))if(!seen['f'+k])throw new Error('no f'+k);for(const k of Object.keys(Pp))if(!seen['p'+k])throw new Error('no p'+k);
if(at384<0)throw new Error('no 384');L.splice(at384+1,0,...NEW);wr(f,L.join('\n'));}
// cond.tsv
{const f='build/道具/cond.tsv';let t=rd(f);if(!t.endsWith('\n'))t+='\n';
for(const n of [195,214,67,286,86,78])if(new RegExp('^'+n+'\\t','m').test(t))throw new Error('cond '+n);
t+=['195\t過ぎた日の未処理の出勤の希望がある時に「希望どおり一括採用」を押す店（確定シフトどおりに払う店で給与の行が増える）\tオーナー・店長\t一括採用のたび\tBASIS_SHIFT',
'214\t店が「遅刻」と記録し、遅れが猶予以内の日（行は遅刻と出ないのに給与は遅刻に数える）\t店長\t遅刻の記録のたび\tALL',
'67\t待遇プランを直す時（どの節の保存も全部の欄を送るのに、ノルマなどは「未保存」が出ない）\tオーナー・店長\t待遇プランを直すたび\tNORMA',
'286\t2 店以上のオーナーが 2 店目を見ながらスタッフを追加する時（配属店が先頭の店に戻る）\tオーナー\tスタッフを足すたび\tMULTI',
'86\t初期パスワードのままの印が付いたキャストが LINE でログインする時\tキャスト\tLINE でログインするたび\tLINE',
'78\t定休日の曜日に臨時営業を入れた日に予約を取る時\t予約を取る人\t臨時営業の日のたび\tALL'].join('\n')+'\n';wr(f,t);}
// wake.tsv
{const f='build/道具/wake.tsv';const t=rd(f);const m=t.match(/^手つかず\t(.*)$/m);if(!m)throw new Error('wake');const a=m[1].split('・').map(Number).concat([195,214,67,286,86,78]).sort((x,y)=>x-y);if(new Set(a).size!==a.length)throw new Error('dup wake');wr(f,t.replace(m[0],'手つかず\t'+a.join('・')));}
// 突き合わせ
const T='突き合わせ_残りと束_2026-12-07.md';
{const t=rd(T);const i=t.indexOf('| 375（12/8 足し） |');if(i<0)throw new Error('375');const j=t.indexOf('\n',i);
const R=[[195,'過ぎた日の未処理の希望も「希望どおり一括採用」に入る（休みの希望と期間の札は直った）','B（お金）','承認待ちの一覧と一括採用は日で絞らない・確認待ちの数は読み込んだ範囲だけ','決（紙の決め＝要る・案 A 推奨）'],
[214,'店が「遅刻」と記録し遅れが猶予以内の日、行は遅刻と出ないのに給与は遅刻に数える','B（お金）','—','—'],
[67,'待遇プランの保存は全部の欄を送るのに、ノルマなどは直しても「未保存」が出ない','B（お金）','—','—'],
[286,'2 店以上のオーナーのスタッフ追加で、配属店が名前の順の先頭の店に戻る','B（権限）','—','—'],
[86,'初期パスワードの印の付いたキャストが LINE で入ると、変更の画面で止まる（見込み）','A','—','決（紙の決め＝要る・案 A 推奨）'],
[78,'定休日の曜日の臨時営業の日に、予約の画面が「定休日です」で止める','A','—','—']];
const rows=R.map(([n,s,w,p,k])=>`| ${n}（12/8 夜 足し${n===195?'・一部':''}） | ${s} | ${w} | 下書きの CC の束 | 下書きの CC 12/8 の読み（docs/tmp/draft_1208/sort150_1208.md・読みだけ・動かしていない）・相談役 12/8 に【重大】へ上げた | ${p} | ${k} | — |`).join('\n');
wr(T,t.slice(0,j)+'\n'+rows+t.slice(j));}
rep(T,'| 入っていない | 1（66） |\n| 計 | 28 |','| 入っていない | 1（66） |\n| 下書きの CC の束（12/8 夜 足し） | 6（195・214・67・286・86・78） |\n| 計 | 34 |');
rep(T,'【重大】の残り 28 件と','【重大】の残り 34 件と');
rep(T,'- 状態（版 7）：残っている 26・一部直った 2（249・374）。','- 状態（版 7）：残っている 26・一部直った 2（249・374）。\n- 状態（版 8）：残っている 31・一部直った 3（249・374・195）。待ちの印の決は 3（353・195・86）。');
rep(T,'- 版 7（2026-12-08 17:46','- 版 8（2026-12-08 18:32・相談役 12/8 夜）：下書きの CC の紙（docs/tmp/draft_1208/sort150_1208.md・読みだけ）から【重大】へ上げた 6 件（195・214・67・286・86・78）を 1 節の表の下に足した（番号の横に「12/8 夜 足し」・束＝下書きの CC の束）。3 節の表に 1 行・計 34。版 7 は 控え/2026-12-08/1832前/。\n- 版 7（2026-12-08 17:46');
rep('build/道具/matome.cjs','- 12/08 17:46（相談役）：','- 12/08 18:32（相談役 12/8 夜）：**【重大】に 6 件を上げた**＝下書きの CC の読み（docs/tmp/draft_1208/sort150_1208.md・読みだけ・動かしていない）：お金 3（195・214・67）・権限 1（286）・運用が止まる 2（86・78）。195 は一部直った（休みの希望と期間の札）。【重大】の外は 48・80・102・129・183 を直った（下書きの CC が行で確かめた）、45・88・192・225・268 を一部直った、新しい番号 385〜387。\n- 12/08 17:46（相談役）：');
console.log('ok');
