// 12/10 17:25 相談役：411 を直った（本番の画面）に・393 の 2-1 節に 1 行
const fs=require('fs'),path=require('path');const dir=process.argv[2];
const rep=(s,a,b)=>{if(s.split(a).length!==2)throw new Error('x '+a.slice(0,40));return s.replace(a,b);};
// 食い違い 411 の状態の欄
{const f=path.join(dir,'食い違い.md');let s=fs.readFileSync(f,'utf8');
const L=s.split('\n');const i=L.findIndex(l=>l.startsWith('| 411 | '));if(i<0)throw new Error('411 無し');
const c=L[i].split(' | ');if(c.length!==9||c[6]!=='残っている')throw new Error('411 の形 '+c.length+' '+c[6]);
c[6]='直った（本番の画面で確かめ済み・相談役 12/10）：束 OPSTESTER（mig 0311＝12/10 13:22〜13:23 に本番・client 27dc1c58・push 297a2595..8f6f959c 17:08:25・本番のビルド 17:11:35）＝会社の詳細の「契約」の下に、テスターの印の 1 行と「テスターにする／テスターを外す」のボタン（運営の管理者だけ・確かめの窓 1 回・app/ops/orgs/[id]/org-detail.tsx・app/api/ops/orgs/[id]/tester/route.ts・lib/nox/ops/view.ts の opsTesterCtlOf）。外すと今日から 1 か月のお試しに戻す（0311）。注の字は「テストを終えるときは、会社の詳細の「契約」の「テスターを外す」で 1 か月のお試しに戻します」の形に直った（lib/nox/ops/labels.ts:86）。本番の写し＝Agoora が 12/10 17:15 に NOX-CHECK-写し で「テスターにする」を押し、「テスター：はい（契約なし・お試しの期限なし）」と「テスターにしました」が出た（幅 1920・相談役が写しを見た・マニュアル用 CC は写しを開いていない）。「テスターを外す」は写しでは見ていない（前：残っている）';
L[i]=c.join(' | ');fs.writeFileSync(f,L.join('\n'));}
// 写しの頼み_未52 の 393 の 2-1 節
{const f=path.join(dir,'写しの頼み_未52_2026-12-08.md');let s=fs.readFileSync(f,'utf8');
const a='テスターの印を付けると active＝止まらない。\n';
s=rep(s,a,a+'  - **12/10 17:15 にテスターにした＝期限で止まらない**（Agoora が運営の画面で NOX-CHECK-写し に「テスターにする」を押した・相談役が写しで見た・食い違い 411）。案 A の決めは変えない。\n');
fs.writeFileSync(f,s);}
console.log('ok');
