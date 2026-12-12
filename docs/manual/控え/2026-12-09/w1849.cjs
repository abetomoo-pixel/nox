// 12/9 相談役：足す案 01 の問い 1 に「写しの後」・食い違い 408（出し直しでセッションを終えない・SETUPPW 仮）
const fs=require('fs'),path=require('path');const M=process.argv[2];
{const f=path.join(M,'足す案_01_完了画面の初期パスワード_2026-12-09.md');let s=fs.readFileSync(f,'utf8');const a=/^1\. キャストの「次のログインで変える」[^\n]*$/m.exec(s);if(!a)throw new Error('問いが無い');
 s=s.replace(a[0],()=>a[0]+'\n   - **写しの後**（相談役 12/9）：今は書かない。写しを見てから決める。');fs.writeFileSync(f,s);}
{const f=path.join(M,'食い違い.md');let s=fs.readFileSync(f,'utf8');if(/^\| 408 \|/m.test(s))throw new Error('408 は在る');const l=/^\| 407 \|[^\n]*$/m.exec(s)[0];
 const r=['408','スタッフ › 編集の窓の「初期パスワードを出し直す」・キャスト › 「アカウント」タブの「PW再発行」','（出し直すと、前のパスワードは使えなくなる＝確かめの文「今のパスワードは使えなくなります」staff-board.tsx:316）','前のパスワードは効かなくなるが、その人の開いていたログイン（セッション）を終える呼び出しが見当たらない（パスワードを書き替えるだけ）＝前のパスワードで入っていた画面がそのまま使えるかもしれない。店の端末の「認証情報を再発行」は、PIN で開いていた画面を終える（app/api/kiosk/provision/route.ts:147 の kiosk_reissue_revoke・supabase/migrations/0264_kiosk_reissue_revoke_121.sql）＝扱いが違う。','app/api/staff/password-reissue/route.ts:33・app/api/cast/invite/route.ts:53（どちらも updateUserById でパスワードと変更の印を書くだけ）。マニュアル用 CC がコードの行で読んだ・画面ではまだ確かめていない・開発の CC が確かめている。直す束＝SETUPPW（仮）','自分','残っている','—（【重大】の外の見立て）','パスワードを無くした・知られた人のパスワードを出し直した時に、その人が前のパスワードで入ったままの画面がある時／人：スタッフ（メールの無い人）・キャスト（招待済み）／頻度：出し直すたび／束＝SETUPPW（仮）'];
 s=s.replace(l,()=>l+'\n| '+r.join(' | ')+' |');fs.writeFileSync(f,s);}
console.log('ok');
