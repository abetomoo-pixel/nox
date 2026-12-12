// 相談役 12/8（14:22 の報告への返事の 1）：前からの【重大】で cond.tsv に行が無い 8 件を足す（当たる設定＝食い違い.md のその行の「当たる条件」と根拠の字から・紙に無い人と頻度は「読み切れない」）
const fs=require('fs');const [,,T]=process.argv;
const ROWS=[
[66,'待遇プランを「複製」した時（時間帯の時給・報酬の軸・報酬率の段・歩合の段・前借りの同意が写らない）','読み切れない','読み切れない','ALL'],
[9,'キャストの詳細・マスタの待遇プランの割当で、日付を空で保存した時（今月分にさかのぼって効く）','読み切れない','読み切れない','ALL'],
[140,'商品の一括登録をカンマ区切りで使い、3 桁区切りの値段か名前に「,」がある時','読み切れない','読み切れない','PRODUCT_BULK'],
[177,'打刻の設定の判定が「ソフト」で、判定方法が「店の端末のみ」の店（176 と重なると緩む向き）','読み切れない','読み切れない','KIOSK'],
[114,'スタッフの在籍解除・退店のたび','読み切れない','在籍解除・退店のたび','STAFF'],
[280,'キャスト画面のドリンク申告・打刻の修正申請・予約の申請を OFF にした店か、給与明細を「表示しない」にした店で、キャストが画面を通さず API を呼んだ時','読み切れない','読み切れない','MINE_OFF'],
[373,'前払を使う店（報酬の前払いを渡す時に源泉を引かない）','オーナー・店長','前払を渡すたび','PAY_DAILY_ANY'],
[374,'同じ卓の一部のお客様が先に帰る時（入金の後に残った人が延長・人数の変更）','レジを使う人','先に帰るお客様のたび','ALL']];
const p=T+'/cond.tsv';let s=fs.readFileSync(p,'utf8');const have=new Set(s.trim().split('\n').map(l=>l.split('\t')[0]));
for(const r of ROWS)if(have.has(String(r[0])))throw new Error('dup '+r[0]);
if(!s.endsWith('\n'))s+='\n';s+=ROWS.map(r=>r.join('\t')).join('\n')+'\n';fs.writeFileSync(p,s);
const q=T+'/bysetting3.cjs';let b=fs.readFileSync(q,'utf8');const a='["指名バックが割合方式のプラン", "BACK_RATE"]]]';if(b.split(a).length!==2)throw new Error('tool');
b=b.replace(a,'["指名バックが割合方式のプラン", "BACK_RATE"], ["キャスト画面の申請（ドリンク申告・打刻の修正申請・予約の申請）を OFF・給与明細＝表示しない", "MINE_OFF"]]]');fs.writeFileSync(q,b);
console.log('rows',ROWS.length);
