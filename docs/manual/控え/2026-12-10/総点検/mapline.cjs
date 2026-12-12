// node mapline.cjs <base> <path> <line>…  … base の木の行を HEAD へ写す（diff -U0 のかたまりで行をずらす）
const cp = require('child_process'); const R = 'C:/Users/abet/Dropbox/cloude/nox';
const [base, p, ...ls] = process.argv.slice(2);
const sh = (c) => { try { return cp.execSync(c, { cwd: R, maxBuffer: 1 << 26 }).toString(); } catch { return null; } };
const B = sh(`git show ${base}:"${p}"`); const H = sh(`git show HEAD:"${p}"`);
if (B == null) { console.log(`  ${p}: ${base} に無い`); process.exit(); }
if (H == null) { console.log(`  ${p}: HEAD に無い`); process.exit(); }
const BL = B.split('\n'), HL = H.split('\n');
const d = sh(`git diff -U0 ${base} HEAD -- "${p}"`) || '';
const hunks = [...d.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map(m => ({ a: +m[1], an: m[2] == null ? 1 : +m[2], b: +m[3], bn: m[4] == null ? 1 : +m[4] }));
for (const s of ls) {
  const n = +s; let off = 0, changed = false;
  for (const h of hunks) {
    const aEnd = h.an === 0 ? h.a : h.a + h.an - 1;
    if (h.an === 0) { if (h.a < n) off += h.bn; continue; }
    if (n > aEnd) { off += h.bn - h.an; continue; }
    if (n >= h.a && n <= aEnd) { changed = true; }
    break;
  }
  const bt = (BL[n - 1] ?? '').trim().slice(0, 110);
  if (changed) {
    // 同じ字の行を HEAD で探す
    const hit = bt.length > 8 ? HL.map((t, i) => t.trim().slice(0, 110) === bt ? i + 1 : 0).filter(Boolean) : [];
    console.log(`  ${p.split('/').pop()}:${n} 変わった（字が同じ行 HEAD：${hit.join(',') || 'なし'}）｜前：${bt}`);
  } else console.log(`  ${p.split('/').pop()}:${n} → HEAD:${n + off}${off ? '（ずれ ' + (off > 0 ? '+' : '') + off + '）' : '（同じ）'}｜${bt}`);
}
