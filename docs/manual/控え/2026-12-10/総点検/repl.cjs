// node repl.cjs "番号|字" …  … 字を最後に消したコミットを引き、そのコミットの diff で消した行と、近くの足した行を出す
const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const sh = (c) => { try { return cp.execSync(c, { cwd: R, maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch (e) { return e.stdout ? e.stdout.toString() : ''; } };
for (const a of process.argv.slice(2)) {
  const [n, key] = a.split('|');
  const q = key.replace(/"/g, '\\"');
  const log = sh(`git log -S"${q}" --format="%h %ad %s" --date=format:%m/%d -- app components lib`).split('\n').filter(Boolean);
  if (!log.length) { console.log(`#${n}「${key}」：log なし`); continue; }
  const h = log[0].split(' ')[0];
  const diff = sh(`git show ${h} --format= -U0 -- app components lib`).split('\n');
  let file = '';
  const out = [];
  for (let i = 0; i < diff.length; i++) {
    if (diff[i].startsWith('+++ ')) file = diff[i].slice(6);
    if (diff[i].startsWith('-') && !diff[i].startsWith('---') && diff[i].includes(key)) {
      out.push(`  ${file.split('/').pop()} − ${diff[i].slice(1).trim().slice(0, 200)}`);
      for (let j = i + 1; j < Math.min(diff.length, i + 6); j++) if (diff[j].startsWith('+') && !diff[j].startsWith('+++')) { out.push(`  ${file.split('/').pop()} ＋ ${diff[j].slice(1).trim().slice(0, 260)}`); break; }
    }
  }
  console.log(`#${n}「${key}」：${log[0].slice(0, 70)}\n` + (out.slice(0, 4).join('\n') || '  （消した行は diff に無い＝足したコミット）'));
}
