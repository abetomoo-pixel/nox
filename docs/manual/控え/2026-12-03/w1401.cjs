// 相談役 12/3 14:01：102 を一部直った（それ以外のまま・重さ 仮 A）・374 の直しの形の書き足し
const fs=require("fs");const M=process.argv[2]||".";const NL=String.fromCharCode(10);
function cell(file,no,idx,fn){const L=fs.readFileSync(file,"utf8").split(NL);const i=L.findIndex(l=>l.startsWith("| "+no+" |"));if(i<0)throw new Error("row "+no);
 const c=L[i].split("|");if(c.length<10)throw new Error("cols "+no);const old=c[idx].trim();c[idx]=" "+fn(old)+" ";L[i]=c.join("|");fs.writeFileSync(file,L.join(NL));}
const F=M+"/食い違い.md";
cell(F,102,7,o=>{if(!/^直った/.test(o))throw new Error("102 頭");return "一部直った（相談役 12/3 14:01）：**直った所**＝スタッフの追加の窓と 給与 › スタッフ の働き方の欄は雇用形態で給与の形を絞る（束 H-3 5ca63f00）・関数は委託に時給を足した（mig 0267）＝本番の画面で確かめ済み（相談役 12/2 20:35）。**残っている所**＝初期設定のスタッフの欄が、雇用形態に関わらず「時給・月給・日給」を出し（app/(manage)/setup/setup-wizard.tsx:692）、そのまま staff_contract_set を呼ぶ（lib/nox/setup/v5.ts:486-487）＝雇用＋日給・委託＋月給の合わない組は「bad pay_kind for contract」で断られ、先へ進めない。元＝洗い出し_直った_2026-12-03.md（前："+o+"）";});
cell(F,102,8,o=>{if(o!=="それ以外")throw new Error("102 重さ："+o);return "仮 A（相談役 12/3・開発の確かめ待ち＝選び直せば通るか・断りの字で分かるか）（前：それ以外）";});
cell(F,374,7,o=>{const a="直しの形＝会計ごとの柵（帰る人の分を会計 B へ移して B だけ払う・伝票は 1 枚・バックは最後に分ける）＝相談役 12/3 13:56。";if(o.split(a).length!==2)throw new Error("374 字");
 return o.replace(a,()=>"直しの形＝会計ごとの柵（帰る人の分を会計 B へ移して B だけ払う・伝票は 1 枚・指名のバックは最後に伝票全体で分ける）＝相談役 12/3 13:56・14:01。領収書は卓の会計の後のまま（Agoora 12/3：手書きが基本なので、その場の正式な領収書は作らない）。帰る人への売掛も今回は作らない（相談役 12/3 14:01）。");});
console.log("ok");
