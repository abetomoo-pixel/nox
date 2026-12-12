// 12/9 17:48 相談役 12/9：食い違いに 401〜403（異動の後の店の端末の本人の画面・LINE の連携・同じ店へ戻った時の PIN）を足す（どれも【重大】の外・残っている・束＝R195（mig 0309・起草中））。69 の足す案に打刻の行
// 使い方：node w1748.cjs <docs/manual の写し>
const fs=require('fs'),path=require('path');const M=process.argv[2];const P=p=>path.join(M,p);
const G='開発の CC 12/9・コードの行で読んだ（画面ではまだ確かめていない）';
{const f='食い違い.md';let s=fs.readFileSync(P(f),'utf8');if(/^[|] 40[1-3] [|]/m.test(s))throw new Error('401〜403 のどれかが在る');
 const m=s.match(/^[|] 400 [|].*$/m);if(!m)throw new Error('400 が無い');
 const rows=[
 '| 401 | スタッフ › 異動（店の端末の本人の画面） | （問い 69「スタッフ・店長を別の店に移す…元の店からは外れます」） | スタッフを異動した時、前の店の店の端末でその人が本人として入っていた画面が、無操作の時間切れまで残る（生存の確認の返りを画面が捨てる・異動の関数が店の端末のセッションに触れない）。 | components/nox/kiosk-person-guard.tsx:37（/api/kiosk/person-touch の返りを読まない）・supabase/migrations/0088_billing_gate.sql:2887〜（staff_transfer_store）（'+G+'） | '+G+' | 残っている | —（【重大】の外） | 店の端末で本人として入っているスタッフを異動した時／束＝R195（mig 0309・起草中） |',
 '| 402 | スタッフ › 異動（LINE の連携） | （問い 183「LINE をつなぐ・外す」） | 異動の後、LINE の連携が前の店の所属に残り、新しい店で付け直せない。 | supabase/migrations/0176_people_line.sql:34・0228:265-266（'+G+'） | '+G+' | 残っている | —（【重大】の外） | LINE と連携したスタッフを異動した時／束＝R195（mig 0309・起草中） |',
 '| 403 | スタッフ › 異動（同じ店へ戻った時の PIN） | （在籍の解除では PIN を消す） | 異動して同じ店へ戻ると、古い PIN がそのまま効く。PIN の失敗の回数とロックも前の値のまま（在籍の解除 0228:208-214 は PIN を消す＝扱いが違う）。 | supabase/migrations/0228:208-214（在籍の解除の側）・0088:2887〜（staff_transfer_store の出戻りの枝）（'+G+'） | '+G+' | 残っている | —（【重大】の外） | 異動して前の店へ戻るスタッフ／束＝R195（mig 0309・起草中） |'];
 s=s.replace(m[0],()=>m[0]+'\n'+rows.join('\n'));fs.writeFileSync(P(f),s);}
{const f='build/道具/matome.cjs';let s=fs.readFileSync(P(f),'utf8');const a=s.match(/^- 12\/09 13:24（相談役 12\/9）.*$/m);if(!a)throw new Error('matome の行が無い');
 s=s.replace(a[0],()=>'- 12/09 17:48（相談役 12/9）：【重大】の外に 401〜403（スタッフの異動の後＝前の店の端末の本人の画面が残る・LINE の連携が前の所属に残る・同じ店へ戻ると古い PIN が効く）を足した（開発の CC のコードの読み・束＝R195（mig 0309・起草中））。\n'+a[0]);fs.writeFileSync(P(f),s);}
{const f='足す案_19_60_69_2026-12-09.md';let s=fs.readFileSync(P(f),'utf8');
 const a='- **書かない事**（相談役 12/9）：異動の後に前の店の PIN と店の端末のセッションが残るかは、開発の CC が調べている＝答えが出るまで「前の店の端末では打刻できません」の類は書かない。';
 if(s.split(a).length!==2)throw new Error('69 の書かない事の行が無い');
 s=s.replace(a,()=>'- **足してよい（相談役 12/9・開発の CC の答え）**：異動した人は、前の店の店の端末で打刻できない。名前の一覧にも出ない（supabase/migrations/0214_*.sql:477-483＝店の端末の打刻は、その店の在籍中の所属だけを通す・マニュアル用 CC も行を読んだ・ほか）。当てる形（案）：上の 1 行の後に「異動した人は、前の店の店の端末では打刻できません（名前の一覧にも出ません）。」。当てるのは写しの後。\n- **まだ書かない事**（相談役 12/9）：PIN と LINE の扱い（同じ店へ戻った時の PIN・LINE の連携）は、mig 0309（束 R195）が本番に出るまで書かない（食い違い 401〜403）。');
 fs.writeFileSync(P(f),s);}
console.log('ok');
