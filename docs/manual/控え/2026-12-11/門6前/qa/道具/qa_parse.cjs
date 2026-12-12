// qa/ の分け方ごとの md を読んで、1 問ずつの物にする（build も検査もこれ 1 本を使う）。
// 形は qa/README.md の「1 問の書き方」。
const fs = require("fs"), path = require("path");
const listOf = v => { v = (v || "").trim(); if (v.startsWith("[")) return v.slice(1, -1).split(/,\s*/).map(s => s.trim()).filter(Boolean); return v ? [v] : []; };
const itemsOf = v => (v || "").split("\n").map(l => l.match(/^\s+- (.*)$/)).filter(Boolean).map(m => m[1].trim());
module.exports = function parseQa(dir) {
  const out = [];
  for (const f of fs.readdirSync(dir).filter(f => /^\d{2}_.+\.md$/.test(f)).sort()) {
    const t = fs.readFileSync(path.join(dir, f), "utf8").replace(/\r\n/g, "\n");
    const head = t.match(/^---\n([\s\S]*?)\n---\n/); const 分け方 = (head && (head[1].match(/^分け方: (.*)$/m) || [])[1] || "").trim();
    const parts = t.split(/^## (NX-\d{4})$/m);
    for (let i = 1; i < parts.length; i += 2) {
      const fm = {}; let key = null;
      for (const line of parts[i + 1].split("\n")) { const k = line.match(/^([^\s:][^:]*):\s?(.*)$/); if (k) { key = k[1]; fm[key] = k[2]; } else if (key && line.startsWith("  ")) fm[key] += "\n" + line; }
      const [画面名, p] = (fm["開く画面"] || "").split(" | ").map(s => (s || "").trim());
      out.push({ file: f, 番号: parts[i], 分け方, 質問: (fm["質問"] || "").trim(), だれ向け: listOf(fm["だれ向け"]), 印: (fm["印"] || "").trim(),
        答え: itemsOf(fm["答え"]), 開く画面: 画面名, path: p || "", 写しで見る所: (fm["写しで見る所"] || "").trim(), 確認すること: itemsOf(fm["確認すること"]),
        元の記事: [...(fm["元の記事"] || "").matchAll(/(?:^|／)\s*(\d+)（/g)].map(m => +m[1]), 元の記事の節: (fm["元の記事"] || "").trim(),
        近い質問: listOf(fm["近い質問"]), 別の言い方: listOf(fm["別の言い方"]), 記事の直し待ち: (fm["記事の直し待ち"] || "").trim(), 根拠: itemsOf(fm["根拠"]) });
    }
  }
  return out;
};
