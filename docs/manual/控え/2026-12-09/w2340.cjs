const fs=require('fs');const f=process.argv[2];let s=fs.readFileSync(f,'utf8');
if(/^[|] 414 [|]/m.test(s)) throw new Error('414 already');
const r414='| 414 | キャスト › 一覧（開いた時）・日払いの窓（開いた時） | （一覧と日払いの窓は読むだけの画面に見える＝説明の文は無い） | その期に下書き（draft）の給与の計算がある時、キャストの一覧（app/(manage)/casts/casts-board.tsx:318）と日払いの窓（components/nox/daily-pay-form.tsx:79）を開くだけで、POST /api/payroll/preview が繰り越しの行と不就労控除の行を書き直す（同期）。変わった行が 0 でも、開いた人の名前で監査の行が 1 行残る。金額は変わらない。 | app/api/payroll/preview/route.ts:15-16（payroll_carryover_sync）・:29（payroll_shortfall_sync）・casts-board.tsx:318・daily-pay-form.tsx:79。給与の画面で同期する事は決めてある（裁定272-1・324-4）が、一覧と日払いの窓は決めの外（裁定374 は「読取＝preview 1 本」）。開発の CC がコードの行で読んだ（12/9）。マニュアル用 CC も 4 か所の行を開いた。直す向き：同期を呼ぶのは給与の画面だけ。束は未定（開発の CC が出す順の紙に足す） | 開発の CC | 残っている | —（【重大】の外） | その期に下書きの給与の計算がある店で、キャストの一覧か日払いの窓を開いた時／人：開いた人（オーナー・店長ほか一覧を開ける人）／頻度：開くたび／束＝未定 |';
const r415='| 415 | キャスト › 一覧（開いた時） | （説明の文は無い） | キャストの画面を開くたびに、書く関数 set_cast_guarantee を引数を全部 null で呼び、関数が有るかを探っている（毎回 400・\'bad amount\' が返る）。書込は無い。 | app/(manage)/casts/casts-board.tsx:425-428（★N4-1 の探り＝error が「関数が無い」かだけを見る）。開発の CC がコードの行で読んだ（12/9）。マニュアル用 CC も行を開いた。直す向き：探りを外す。束は未定（開発の CC が出す順の紙に足す） | 開発の CC | 残っている | —（【重大】の外） | キャストの画面を開くたび／人：開いた人／頻度：毎回／束＝未定 |';
s=s.replace(/(\n[|] 413 [|][^\n]*)(\n?)$/, (m,a,b)=>a+'\n'+r414+'\n'+r415+b);
if(!/^[|] 415 [|]/m.test(s)) throw new Error('not added');
fs.writeFileSync(f,s);
