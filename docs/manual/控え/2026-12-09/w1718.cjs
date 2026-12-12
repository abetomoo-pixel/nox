// 12/9 相談役 12/9：11/26 に BANZEN 407 問から足した「別の言い方」の見直し＝NOX の画面に無い言葉を外す・NOX の言葉に言い直す（別の言い方の欄だけ・本文は触らない）。見直しの表も書く
// 使い方：node w<時刻>.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];
const R='外す',N='言い直す';
// [記事, 元の言い方, 判定, 言い直した形（無ければ null）, 訳]
const E=[
['02_staff_add','本部メンバーを招待するには？',R,null,'「本部」は NOX の役に無い（役はオーナー（管理者）・店長・スタッフ・キャスト）'],
['12_receipt','QRレシートをお客様に渡すには？',N,'領収書の QR をお客様に渡すには？','NOX は領収書に QR が付く（記事 12 の本文「お客様が見られる確認用の QR」）・「QRレシート」は無い'],
['12_receipt','QRレシートの有効期限はありますか？',R,null,'同じ意味の「領収書のQRにも期限がありますか？」が既にある'],
['20_staff_shift','正社員は休み希望だけを提出できますか？',R,null,'NOX の休み希望だけの提出は雇用形態で分けない（キャストの店の設定）'],
['20_staff_shift','アルバイトは出勤可能な日時を提出できますか？',R,null,'同上（雇用形態で提出の型を分けない）'],
['28_staff_permissions','社員にレジ操作を許可できますか？',R,null,'許可は役と札で決まる（雇用形態ではない）'],
['28_staff_permissions','アルバイトに会計を許可できますか？',N,'スタッフに会計を許可できますか？','許可はスタッフの札「会計」（記事 28）'],
['28_staff_permissions','本部・店長・社員・アルバイトの権限の違いは？',N,'オーナー・店長・スタッフ・キャストの権限の違いは？','相談役 12/9 の例・NOX の 4 つの役'],
['42_set_fee','席料を設定するには？',R,null,'「席料」は NOX の画面に無い（セット料金・VIP チャージ）'],
['45_service_tax_rounding','テーブルチャージとサービス料は併用できますか？',R,null,'「テーブルチャージ」は NOX の画面に無い'],
['45_service_tax_rounding','席料・サービス料の消費税はどう計算されますか？',N,'サービス料の消費税はどう計算されますか？','「席料」を外した（サービス料・消費税は NOX の会計設定の字）'],
['47_stock','発注基準を下回った商品だけを確認できますか？',N,'発注点を下回った商品だけを確認できますか？','NOX の字は「発注点」（商品の一括登録の窓「商品ごとのバック設定と発注点は、登録後に設定してください。」）'],
['58_first_visit_price','初回の飲み放題',R,null,'「飲み放題」は NOX に無い（11/26 の仕分けで NOX に無い物）'],
['67_who_can_change_settings','本部から店舗設定を変更できますか？',N,'オーナーは店舗設定を変えられますか？','「本部」は NOX の役に無い'],
['94_people_count','人数と席料が一致しません',N,'人数とセット料金が合いません','「席料」→ NOX の明細の字「セット料金」'],
['164_staffing_needs','ランチとディナーで必要人数を分けられますか？',R,null,'飲食店の言い回し（同じ意味の「時間帯ごとの人数」が既にある）'],
['167_off_wish_only','正社員はなぜ出勤希望ではなく休み希望なのですか？',R,null,'NOX の休み希望だけの提出は雇用形態で分けない'],
['167_off_wish_only','休み希望を出した正社員が配置されています',R,null,'同上'],
['184_line_not_delivered','LINEトークからBANZENを開けなくなりました',N,'LINE の下のメニューからマイページを開けなくなりました','別の製品の名・NOX は LINE の下のメニュー（記事 180）からマイページ'],
['237_limit_features','POSレジも利用する場合は追加で何を設定しますか？',N,'レジも使う場合は追加で何を設定しますか？','「POS」は NOX の画面に無い（「レジ」）'],
['247_checkout_without_table','持ち帰りの会計',R,null,'「持ち帰り」は NOX に無い（同じ意味の「卓を使わず会計するには？」が既にある）'],
];
const K=[
['54_kiosk_lost','端末を交換した場合の設定方法は？','店の端末の買い替え（記事 54 の問い「…端末を買い替えた」）＝シフトの交換ではない'],
['70_staff_contract','正社員とアルバイトはどう設定し分けますか？','NOX の雇用形態の字（スタッフ登録の窓「雇用形態」業務委託／アルバイト・パート／正社員）'],
];
const by={};for(const e of E)(by[e[0]]=by[e[0]]||[]).push(e);
for(const [a,list] of Object.entries(by)){const f=path.join(M,'q',a+'.md');let s=fs.readFileSync(f,'utf8');const m=s.match(/^別の言い方: \[(.*)\]$/m);if(!m)throw new Error(a+' 別の言い方が無い');let items=m[1].split(/,\s*/);
 for(const [,old,kind,neu] of list){const i=items.indexOf(old);if(i<0)throw new Error(a+' に無い：'+old);if(kind===R||items.includes(neu))items.splice(i,1);else items[i]=neu;}
 s=s.replace(m[0],()=>'別の言い方: ['+items.join(', ')+']');
 const j=s.indexOf('\n---\n',4);s=s.slice(0,j)+'\n  - 2026-12-09（相談役 12/9）：別の言い方の見直し（11/26 に BANZEN 407 問から足した言い方）＝'+list.map(x=>'「'+x[1]+'」'+(x[2]===R||!x[3]?'を外した':'→「'+x[3]+'」'))+'。'+s.slice(j);
 fs.writeFileSync(f,s);}
// 表
const bz=new Set();for(const l of fs.readFileSync(path.join(M,'候補_BANZEN_407.md'),'utf8').split('\n')){const c=l.split('|').map(x=>x.trim());if(/^BZ-\d+/.test(c[1]||''))bz.add(c[4]);}
const o=['# 11/26 に BANZEN 407 問から足した「別の言い方」の見直し（2026-12-09・マニュアル用 CC）','','- 相談役 12/9 の頼み。元：候補_BANZEN_407.md・仕分け_BANZEN_407.md・報告_2026-11-26.md:586。直したのは記事の頭の「別の言い方」の欄だけ（本文と手順は触っていない）。台本＝控え/2026-12-09/w'+process.env.T0+'.cjs。','- NOX の役は オーナー（管理者）・店長・スタッフ・キャスト の 4 つ。拾った字：本部・社員・アルバイト・パート・ホール・キッチン・厨房・テーブル・持ち帰り・テイクアウト・ランチ・ディナー・コース・飲み放題・食べ放題・席料・お通し・レシピ・仕込み・発注・まかない・有給・社保・交換・BANZEN・居酒屋・カフェ・レストラン・POS・QR ほか。','','## 1. 当たりと判定','','| 記事 | 元の言い方 | 判定 | 言い直した形 | 訳 |','|---|---|---|---|---|'];
o.push('| 01_initial_setup | BANZENを使い始めるには何から設定すればいいですか？ | 外す（12/9 17:14 に済み） | — | 別の製品の名 |','| 01_initial_setup | 居酒屋・カフェ・バー・レストランで設定方法は違いますか？ | 外す（同） | — | 飲食店の業態 |');
for(const e of E)o.push('| '+e[0]+' | '+e[1]+' | '+e[2]+' | '+(e[3]||'—')+' | '+e[4]+' |');
for(const k of K)o.push('| '+k[0]+' | '+k[1]+' | 残す | — | '+k[2]+' |');
o.push('','## 2. 11/26 からの BANZEN の言い方を持つ記事の全部（直した後）','','| 記事 | 状態 | BANZEN 407 問から入った言い方 |','|---|---|---|');
let na=0,ni=0;for(const f of fs.readdirSync(path.join(M,'q')).filter(x=>x.endsWith('.md')).sort()){const t=fs.readFileSync(path.join(M,'q',f),'utf8');const m=t.match(/^別の言い方: \[(.*)\]$/m);if(!m)continue;const its=m[1].split(/,\s*/).filter(x=>bz.has(x.trim()));if(!its.length)continue;na++;ni+=its.length;o.push('| '+f.replace(/\.md$/,'')+' | '+((t.match(/^状態: (.*)$/m)||[])[1]||'')+' | '+its.join('／')+' |');}
o.push('','- 数（直した後）：BANZEN 407 問から入った言い方を持つ記事 '+na+' 本・言い方 '+ni+' 個。直したのは 1 節の外す '+E.filter(e=>e[2]===R).length+'・言い直す '+E.filter(e=>e[2]===N).length+'（＋01 の 2 つ）・残す '+K.length+'。','- 症状（症状_案.md）：頭の注（:4「BANZEN 407 問の「困った形」」）だけ＝束に入らない。症状の本文に拾う字は 0。screen_map.json：拾う字 0（URL と記事の題だけ）。');
fs.writeFileSync(path.join(M,'見直し_BANZEN由来の言い方_2026-12-09.md'),o.join('\n')+'\n');
console.log('ok',na,ni);
