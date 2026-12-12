// 12/9 18:08 相談役 12/9（名指し 3 つ・問い 2 の答え）：18:109 と頭の根拠・01:77・32:48 を直す（要確認に 1 行）／build.cjs に「別の製品の名・NOX に無い語」の見張りを別の 1 段で足す（BAD は変えない・当たったら止まる・check.json に欄を 1 つ足す）／写しの頼みに #54・#55／ヘルプの束の紙の頭に 1 行
// 使い方：node w1808.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];const P=p=>path.join(M,p);
function rep(f,a,b){let s=fs.readFileSync(P(f),'utf8');const n=s.split(a).length-1;if(n!==1)throw new Error(f+' の当たりが '+n+'：'+a.slice(0,50));fs.writeFileSync(P(f),s.replace(a,()=>b));}
function yk(f,t){let s=fs.readFileSync(P(f),'utf8');const j=s.indexOf('\n---\n',4);s=s.slice(0,j)+'\n  - '+t+s.slice(j);fs.writeFileSync(P(f),s);}
const H='2026-12-09（相談役 12/9 の名指し）：';
rep('q/18_shift_how_to_build.md','- **シフトを消せない**：「出勤記録がある日のシフトは削除できません」。','- **シフトを消せない**：「出勤・当欠・遅刻の記録がある日のシフトは外せません」。');
rep('q/18_shift_how_to_build.md','  - app/(manage)/shift/shift-board.tsx:714（「出勤記録がある日のシフトは削除できません」）','  - app/(manage)/shift/shift-board.tsx（「出勤・当欠・遅刻の記録がある日のシフトは外せません」＝下書きの CC の 3 回目 r3_351・門 h26 で本番に出る字・行は h26 の後に取り直す）（前：shift-board.tsx:714「出勤記録がある日のシフトは削除できません」）');
yk('q/18_shift_how_to_build.md',H+'つまずき「シフトを消せない」の字を、門 h26 で替わる字（r3_351＝docs/tmp/draft_1208/h26_1209/v3/h26_all_1209_v3.patch:2419-2420）にした。門 h26 が本番に出るまで本番の画面と合わない＝この版の束を外に出すのは門 h26 と同じ便だけ。写しはまだ。');
rep('q/01_initial_setup.md','- **「「本人の退勤と店の端末から送りを記録するときの額（1 回）」を入れてください」と出る**：','- **「「送りの基本額（1 回）」を入れてください」と出る**：');
yk('q/01_initial_setup.md',H+'つまずきの字を、門 h26 で替わる字（r3_69b＝lib/nox/setup/v5.ts の OKURI_FLAT_BASE_LABEL「送りの基本額（1 回）」・h26_all_1209_v3.patch:3778-3779）にした（食い違い 69 の残り イ）。門 h26 が本番に出るまで本番の画面と合わない＝この版の束を外に出すのは門 h26 と同じ便だけ。写しはまだ。');
rep('q/32_comp_plan_edit.md','（複製した側は「同意なし」で入ります）','（複製した側は「前借り（貸付）の取扱いに同意」のチェックが外れた形で入ります）');
yk('q/32_comp_plan_edit.md',H+'「同意なし」（画面に無い字）を、画面に出す字「前借り（貸付）の取扱いに同意」（app/(manage)/master/cast-comp/plan/plan-editor.tsx:449 のチェック）に合わせた。写しはまだ。');
// build.cjs
{const f='build/build.cjs';
 rep(f,'fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(out, null, 1));',`// ★2026-12-09（相談役 12/9・問い 2 の答え）: 別の製品の名・NOX に無い役や機能の語の見張り（BAD とは別の 1 段・BAD の並びは変えない）。束の「問い」「別の言い方」「本文」に当たったら、束を書かずに止まる（check.json に結果の欄を足す）
const OTHER = /BANZEN|Yuiba|makanai|町田|居酒屋|カフェ|レストラン|本部|席料|テーブルチャージ|POS|飲み放題|食べ放題|ランチ|ディナー|持ち帰り|テイクアウト|お通し|まかない|キッチン|厨房|QRレシート|チャージ開始/g;
const otherHits = []; for (const a of articles) for (const [k, v] of [["問い", a.問い], ["別の言い方", a.別の言い方], ["本文", a.本文]]) { const s = JSON.stringify(v); for (const m of s.matchAll(OTHER)) otherHits.push(a.id + ":" + k + ":" + m[0]); }
if (otherHits.length) { fs.writeFileSync(path.join(OUT, "check.json"), JSON.stringify({ 記事の数: articles.length, 下書きの混ざり: drafts, 外した関係する問い: droppedLinks, 内向きの言葉: hits, "別の製品の名とNOXに無い語": otherHits }, null, 1)); console.error("止まった：別の製品の名とNOXに無い語", otherHits.length, otherHits.slice(0, 10).join(" ")); process.exit(1); }
fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(out, null, 1));`);
 rep(f,'"本文の問いNで下書きを指す": [...new Set(bodyRefs)] }, null, 1));','"本文の問いNで下書きを指す": [...new Set(bodyRefs)], "別の製品の名とNOXに無い語": otherHits }, null, 1));');
 rep(f,'"hits", hits.length);','"hits", hits.length, "other", otherHits.length);');}
// 写しの頼み #54・#55
{const R=[['54','レジ › 卓席・会計（フロア）の「会計済みの伝票（今日の営業日）」とその「開く」','店長','12★:67（「会計済みの伝票（今日の営業日）」の字＝括弧の中が組み立ての見込み）（相談役 12/9 足し）','開ける','写し専用の店 1：今日の営業日に会計済みの伝票 1 枚（開くだけ）'],
 ['55','キャスト › 詳細 ›「待遇・バック」の待遇プランの切替の月を選ぶボタン（「◀ ▶」と「2027 年 1 月分から」の形）','店長・オーナー','31★:54（「◀ ▶」の字＝芯の字で当たらない）（相談役 12/9 足し）','開ける','写し専用の店 1：キャスト 1 人の詳細（窓を開くだけ・保存しない）']];
 let s=fs.readFileSync(P('写しの頼み_未52_2026-12-08.md'),'utf8');const m=s.match(/^[|] 53 [|].*$/m);if(!m||/^[|] 54 [|]/m.test(s))throw new Error('#53 が無いか #54 が在る');
 s=s.replace(m[0],()=>m[0]+'\n'+R.map(r=>'| '+r.join(' | ')+' |').join('\n'));const a='- 画面 53（';if(s.split(a).length!==2)throw new Error('数の行');s=s.replace(a,()=>'- 画面 55（12/9 夜に #54・#55＝12★:67・31★:54 の字の確かめ・開ける。');fs.writeFileSync(P('写しの頼み_未52_2026-12-08.md'),s);
 let t=fs.readFileSync(P('写しの頼み_写し専用の店_2026-12-09.md'),'utf8');const n=t.match(/^[|] 53 [|].*$/m);if(!n)throw new Error('分けの #53 が無い');t=t.replace(n[0],()=>n[0]+'\n'+R.map(r=>'| '+r[0]+' | '+r[1].slice(0,50)+'… | 撮れる | '+r[5]+' |').join('\n'));fs.writeFileSync(P('写しの頼み_写し専用の店_2026-12-09.md'),t);}
// 紙の頭
rep('ヘルプの束_門h26_2026-12-09.md','- 本番のページは docs/manual/build/index.json をそのまま読む＝束に入った字が、そのまま外に出る。','- 本番のページは docs/manual/build/index.json をそのまま読む＝束に入った字が、そのまま外に出る。\n- **この版（18・01 を門 h26 の字にした版＝12/9 18:08 の後）を外に出すのは、門 h26 と同じ便だけ**（18 と 01 は門 h26 が本番に出るまで本番の画面と合わない字・相談役 12/9）。237 は直さない。');
console.log('ok');
