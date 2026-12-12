// 相談役 12/3 13:56：333 を一部直ったに戻す・111／234 に書き足し・374 を起票（先に帰るお客様）。102 は前提違いで止めた（当てない）
const fs=require("fs");const M=process.argv[2]||".";const NL=String.fromCharCode(10);
function cell(file,no,idx,fn){const L=fs.readFileSync(file,"utf8").split(NL);const i=L.findIndex(l=>l.startsWith("| "+no+" |"));if(i<0)throw new Error("row "+no);
 const c=L[i].split("|");if(c.length<10)throw new Error("cols "+no);const old=c[idx].trim();c[idx]=" "+fn(old)+" ";L[i]=c.join("|");fs.writeFileSync(file,L.join(NL));}
function rep(file,a,b){let s=fs.readFileSync(file,"utf8");const n=s.split(a).length-1;if(n!==1)throw new Error(file+" に "+n+" 回："+a.slice(0,40));fs.writeFileSync(file,s.replace(a,()=>b));}
const F=M+"/食い違い.md";
cell(F,333,7,o=>{if(!/^直った/.test(o))throw new Error("333 頭");return "一部直った（相談役 12/3 13:56）：**直った所**＝料金の確かめで VIP 以外の席でも VIP チャージを調べ、全席種の行が当たる時に赤で知らせる（束 H-3 5ca63f00・本番の画面で確かめ済み・相談役 12/2）。**残っている所**＝①全席種の VIP チャージの行は、今も卓とカウンターの開卓に当たる（直しは表示で知らせるだけ＝supabase/migrations/0259_vip_ext_332_fn_after154.sql:147-150 は席の種類のまま pricing_resolve_core・lib/nox/master/vip-preview.ts の頭に「お金の式・関数は変えない」）／②VIP チャージの額がある全席種の帯は、ほかの欄だけ直しても保存で止まる（app/(manage)/master/pricing/pricing-board.tsx:580）。当時の決めは開発の CC が台帳で示す（決めで「知らせるだけ」と分かれば相談役が知らせる）。元＝洗い出し_直った_2026-12-03.md（前："+o+"）";});
cell(F,111,7,o=>o+"［12/3 13:56（相談役）：キャストの復帰の側（app/(manage)/casts/casts-board.tsx:621-624＝unban の失敗でも同じ「（ログインの失効は後で再実行できます）」・外し直すボタンが無い）は起票188 で持っている＝この行は直ったのまま］");
cell(F,234,7,o=>o+"［12/3 13:56（相談役）：字を直す候補＝紹介料の支払の窓の灰色の説明の最後「給与には載りません。」（app/(manage)/master/referrers/referrers-board.tsx:185）＝開発の CC が次の束で直す。状態は決めで今のまま］");
let s=fs.readFileSync(F,"utf8");const L=s.split(NL);const i=L.findIndex(l=>/^\| 373 \|/.test(l));if(i<0)throw new Error("373 なし");if(L.some(l=>/^\| 374 \|/.test(l)))throw new Error("374 あり");
L.splice(i+1,0,"| 374 | 【重大】レジ › 会計を分ける・先に帰るお客様（同じ卓の一部の人の分を先に入金） | （問い 113「会計を分ける」で帰る人の分を B に移して B だけ払える） | 同じ卓の一部の人の分を先に入金すると、残った人の延長の追加・人数の変更・自動の時間料金の反映・明細の会計の付け替えが 'has payments' で止まる（自動の店では残った人の延長がその後付かない）。セット・延長の自動の行は会計 A から動かせない。 | supabase/migrations/0231_kiosk_cast_stage.sql:124・808・810・0259_vip_ext_332_fn_after154.sql:405・548・開発の紙 docs/tmp/q_1203/PAST_CHECK_LEAVE_EARLY.md（2ア）・NIGHT_SCENES.md（場面 1・4・17） | 開発の CC（docs/tmp/q_1203/・行を読んだ・画面と本番は見ていない）・相談役 12/3 13:56 に起票 | 残っている：直しの形＝会計ごとの柵（帰る人の分を会計 B へ移して B だけ払う・伝票は 1 枚・バックは最後に分ける）＝相談役 12/3 13:56。設計の案は docs/tmp/q_1203/LEAVE_EARLY_PLAN.md。起草はまだ | A（運用が止まる・相談役 12/3 13:56） | 同じ卓の一部のお客様が先に帰る時（入金の後に残った人が延長・人数の変更）／人：レジを使う人／頻度：先に帰るお客様のたび |");
fs.writeFileSync(F,L.join(NL));
rep(M+"/build/道具/wake.tsv","・353・373","・333・353・373・374");
rep(M+"/build/道具/mikomi.cjs",'"333":"直った（束 H-3 5ca63f00・12/2 本番・本番の画面で確かめ済み）"','"333":"一部直った（束 H-3 5ca63f00・12/2 本番＝表示で知らせるだけ・開卓に当たる事と帯の保存の止めは残り・相談役 12/3 13:56）"');
rep(M+"/build/道具/matome.cjs","135 は直ったのまま。\n","135 は直ったのまま。\n- 12/03 13:56（相談役）：**333 を直った → 一部直った**（直しは表示で知らせるだけ＝全席種の VIP チャージの行が開卓に当たる事と帯の保存の止めが残る・元＝洗い出し_直った_2026-12-03.md）。**374 を起票＝先に帰るお客様（一部の人の分を先に入金すると残った人の延長・人数・時間料金・付け替えが止まる・A・未）**。111 は直ったのまま（キャストの復帰は起票188）・234 は決めで今のまま（字の候補）。102 は元【重大】（それ以外）のため数に入らない＝相談役に確かめる。\n");
console.log("ok");
