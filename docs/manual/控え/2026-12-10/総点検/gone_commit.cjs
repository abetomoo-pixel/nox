// node gone_commit.cjs q_out.tsv 番号,…  … 見つからない「」の字（差し込みの前で切った 8 字以上のかけら）を、今の木で短く探し直し、無ければ消したコミットを git log -S で引く
const fs = require('fs'); const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const [tsv, sel] = process.argv.slice(2); const want = sel.split(',');
const rows = fs.readFileSync(tsv, 'utf8').split('\n').map(l => l.split('\t')).filter(r => want.includes(r[0]));
const sh = (c) => { try { return cp.execSync(c, { cwd: R, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return e.stdout ? e.stdout.toString() : ''; } };
for (const r of rows) {
  const frags = [...r[4].matchAll(/「([^」]*)」=0/g)].map(m => m[1]);
  for (const f0 of frags) {
    // 差し込み（N・M/D・¥・○・〇・（名）など）の前後で切って、一番長い片を使う
    const pieces = f0.split(/N\s?件|N\s?日|N 件|\bN\b|M\/D|¥[\d,]*|○+|〇+|（名）|（店名）|n項目|\d[\d,]*/).map(s => s.trim()).filter(s => s.length >= 6).sort((a, b) => b.length - a.length);
    const key = (pieces[0] || f0).slice(0, 24);
    const now = sh(`git grep -n -F "${key.replace(/"/g, '\\"')}" HEAD -- app components lib`).split('\n').filter(Boolean);
    if (now.length) { console.log(`${r[0]}\t今もある（差し込みで外れた）\t「${key}」\t${now[0].replace(/^HEAD:/, '').slice(0, 90)}`); continue; }
    const log = sh(`git log -S"${key.replace(/"/g, '\\"')}" --format="%h %ad %s" --date=format:%m/%d -- app components lib`).split('\n').filter(Boolean);
    console.log(`${r[0]}\t消えた\t「${key}」\t${(log[0] || '（log なし）').slice(0, 110)}`);
  }
}
