// 食い違い 417 を足す（相談役 12/10 13:10・【重大】の仮・B（権限））
const fs=require('fs');const f='食い違い.md';const L=fs.readFileSync(f,'utf8').split('\n');
if(L.some(l=>/^[|] 417 [|]/.test(l)))throw 1;
const i=L.findIndex(l=>/^[|] 416 [|]/.test(l));if(i<0)throw 2;
const row='| 417 | （【重大】の見立て・仮）スタッフ／キャスト › 在籍解除・退店の後の「ログインの止め」（/api/auth/retire の ban） | （画面の一覧は自店の人だけ＝押せるのは自店の人） | /api/auth/retire が、押した店長の店と相手の店が同じかを、ban の前に照らさない（route の柵は役が owner か manager か・デモでないか・会社が同じかだけ）。画面を通さずに直に送ると、他の店の退店した人の ban が先に済み、その後に関数 auth_sessions_revoke が店長の自店の照合で断って（0273:49）377 の warn が返る。画面の一覧は RLS で自店だけなので、画面からは起きない見込み。会社は route が照らす（キャスト＝:65 の org_id・スタッフ＝:77 の users.org_id）＝行では他の会社の人には届かない見込み。 | app/api/auth/retire/route.ts:25-38（guardManagerUp＝役・会社・デモだけ）・:65・:77（会社の照合）・:105-113（店の照合なしで ban）・:122-124（その後に関数・失敗は warn）・supabase/migrations/0273_auth_sessions_revoke_114.sql:49（店長は自店だけ）・画面の一覧の RLS＝0201n_cast_roster.sql:40-44・0001_f0_auth_core.sql:223-229（どれも 297a2595 で開いた）。元＝報告_2026-11-29.md の §107 の気づき（マニュアル用 CC 12/10）。確かめ方＝開発の CC が行で確かめる（他の会社の人に届くか・ban の後に戻す手があるか） | 自分（行を開いた・画面では確かめていない） | 残っている | 【重大】の見立て（仮）・B（権限）（相談役 12/10 13:10）＝開発の CC の確かめ待ち | 店長が画面を通さずに /api/auth/retire へ直に送った時（他の店の退店・在籍解除した人の id で）／人：その店長と、他の店の退店した人／頻度：画面からは起きない見込み |';
if(row.split('|').length!==11)throw 3;
L.splice(i+1,0,row);fs.writeFileSync(f,L.join('\n'));console.log('ok');
