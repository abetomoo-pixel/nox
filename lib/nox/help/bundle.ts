// ★ヘルプのページ（下書き 12/9・Agoora「ヘルプのページを作る・絵も載せる」・裁定519-PC）: 手引きの束（docs/manual/build/index.json）を読む純関数。
//   束はマニュアル用 CC が docs/manual/build/build.cjs で作る（公開可の記事だけ＝docs/manual/ヘルプのページ_渡す1枚_2026-12-09.md 4 節）。この関数は DB を知らない・束を書かない。
//   壊れない作り：読めない・JSON が壊れている・形が違う時は空の束（ページは「読み込めませんでした」の 1 行だけ）。記事ごとに形を確かめ、合わない記事は外す。
//   出す前の見張り：build.cjs の「内向きの言葉」と同じ並びをもう 1 度かけ、当たった記事は出さない（下書き・要確認の印を出さない・守りの 2 重目）。

/** 絵（マニュアル用 CC「ヘルプの絵_書き方の決まり_2026-12-09.md」4 節の案 a）＝{名前, 説明, 節, 下（何番目の手順の下か）}。置き場は public/help/<名前>.png */
export type HelpImage = { 名前: string; 説明: string; 節: string; 下: string | null };
export type HelpSection = { 見出し: string; 本文: string };
export type HelpArticle = {
  id: number;
  問い: string;
  別の言い方: string[];
  分け方: string;
  できる人: string[];
  画面: string;
  飛び先: string[];
  本文: {
    まず知っておくこと: string | null;
    ほかの節: HelpSection[];
    手順: string | null;
    いつから効くか: string | null;
    よくあるつまずき: string | null;
    関係する問い: { id: number; 問い: string }[];
  };
  絵: HelpImage[];
};
export type HelpGroup = { 名前: string; 数: number };
export type HelpSymptom = { 症状: string; 確かめる順: { 確かめること: string; 行き先: number[] }[] };
export type HelpBundle = { 作った日: string | null; 分け方: HelpGroup[]; 記事: HelpArticle[]; 症状: HelpSymptom[] };

export const HELP_BUNDLE_PATH = "docs/manual/build/index.json";
export const HELP_EMPTY: HelpBundle = { 作った日: null, 分け方: [], 記事: [], 症状: [] };
/** build.cjs の「内向きの言葉」（docs/manual/build/build.cjs の BAD）と同じ並び＝当たった記事は出さない */
export const HELP_INNER_WORDS: RegExp[] = [/要確認/, /食い違い/, /調査役/, /別の一覧/, /報告の/, /下書きの記事/, /状態: /, /docs\//, /\.sql\b/, /\.tsx?\b/, /裁定\d/, /\bmig\b/i, /HEAD/, /起票\d/, /[0-9a-f]{8}/];
/** 画面の部品の字（初期設定の「要確認 N 件」など）は内向きの言葉ではない＝見張りの前に外して見る字 */
const HELP_UI_WORDS: RegExp[] = [/「要確認[^」]*」/g, /要確認 ?N ?件/g];
/** 絵の名前の決まり（書き方の決まり 2 節）：小文字の英数字とハイフンだけ（例 06-3-nyukin）。../ や / や http を通さない＝public/help/ の外を開かない */
export const HELP_IMAGE_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const helpImageSrcOf = (name: string): string | null => (HELP_IMAGE_RE.test(name) && name.length <= 60 ? `/help/${name}.png` : null);
/** 絵を置いてよい節（書き方の決まり 1 節）＝「手順」と、見出しが「手順（…）」のほかの節だけ */
export const helpImageSectionOk = (sec: string): boolean => sec === "手順" || /^手順（.+）$/.test(sec);
/** 本文の字から【絵】の行を外す（build.cjs の案 a が外す前でも、印の字を画面に出さない） */
export const helpStripImageLines = (md: string): string => md.split("\n").filter((l) => !/^\s*【絵】/.test(l)).join("\n");

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function articleOf(v: unknown): HelpArticle | null {
  if (!isObj(v)) return null;
  const id = v.id; const q = str(v["問い"]); const b = v["本文"];
  if (typeof id !== "number" || !Number.isInteger(id) || id <= 0 || !q || !isObj(b)) return null;
  for (const k of ["まず知っておくこと", "手順", "いつから効くか", "よくあるつまずき"]) if (b[k] != null && typeof b[k] !== "string") return null;
  const sec = (k: string) => (b[k] == null ? null : helpStripImageLines(str(b[k]) ?? ""));
  const other = Array.isArray(b["ほかの節"]) ? b["ほかの節"].filter(isObj).map((s) => ({ 見出し: str(s["見出し"]) ?? "", 本文: helpStripImageLines(str(s["本文"]) ?? "") })).filter((s) => s.見出し && s.本文) : [];
  const rel = Array.isArray(b["関係する問い"]) ? b["関係する問い"].filter(isObj).map((r) => ({ id: typeof r.id === "number" ? r.id : NaN, 問い: str(r["問い"]) ?? "" })).filter((r) => Number.isInteger(r.id) && r.問い) : [];
  const imgs = Array.isArray(v["絵"]) ? v["絵"].filter(isObj).map((g) => ({ 名前: str(g["名前"]) ?? "", 説明: (str(g["説明"]) ?? "").slice(0, 80), 節: str(g["節"]) ?? "", 下: g["下"] == null ? null : String(g["下"]) })).filter((g) => helpImageSectionOk(g.節) && helpImageSrcOf(g.名前) !== null) : [];
  return {
    id, 問い: q, 別の言い方: strs(v["別の言い方"]), 分け方: str(v["分け方"]) ?? "困ったとき", できる人: strs(v["できる人"]), 画面: str(v["画面"]) ?? "", 飛び先: strs(v["飛び先"]),
    本文: { まず知っておくこと: sec("まず知っておくこと"), ほかの節: other, 手順: sec("手順"), いつから効くか: sec("いつから効くか"), よくあるつまずき: sec("よくあるつまずき"), 関係する問い: rel },
    絵: imgs,
  };
}

/** 記事の見せる字（問い・画面・本文・関係する問い・絵の説明）に内向きの言葉が無いか（別の言い方は探す欄の当たりにだけ使い、画面に出さない） */
export function helpInnerHitOf(a: HelpArticle): string | null {
  let s = JSON.stringify([a.問い, a.画面, a.本文, a.絵.map((g) => g.説明)]);
  for (const re of HELP_UI_WORDS) s = s.replace(re, "");
  for (const re of HELP_INNER_WORDS) { const m = s.match(re); if (m) return m[0]; }
  return null;
}

/** 束の JSON の字 → 束（壊れない）。null・壊れた JSON・形の違いは空の束。hasImage＝置き場に絵があるか（無い絵は出さない＝書き方の決まり 3 節） */
export function helpBundleOf(raw: string | null | undefined, hasImage: (name: string) => boolean = () => true): HelpBundle {
  if (!raw) return HELP_EMPTY;
  let j: unknown; try { j = JSON.parse(raw); } catch { return HELP_EMPTY; }
  if (!isObj(j) || !Array.isArray(j["記事"])) return HELP_EMPTY;
  const seen = new Set<number>();
  const arts = j["記事"].map(articleOf).filter((a): a is HelpArticle => !!a && !seen.has(a.id) && !!seen.add(a.id)).filter((a) => helpInnerHitOf(a) === null);
  const groups = Array.isArray(j["分け方"]) ? j["分け方"].filter(isObj).map((g) => str(g["名前"]) ?? "").filter(Boolean) : [];
  const names = [...groups, ...arts.map((a) => a.分け方).filter((n) => !groups.includes(n))].filter((n, i, xs) => xs.indexOf(n) === i);
  const ids = new Set(arts.map((a) => a.id));
  const sy = Array.isArray(j["症状"]) ? j["症状"].filter(isObj).map((s) => ({ 症状: str(s["症状"]) ?? "", 確かめる順: (Array.isArray(s["確かめる順"]) ? s["確かめる順"] : []).filter(isObj).map((x) => ({ 確かめること: str(x["確かめること"]) ?? "", 行き先: (Array.isArray(x["行き先"]) ? x["行き先"] : []).filter((n): n is number => typeof n === "number" && ids.has(n)) })).filter((x) => x.確かめること) })).filter((s) => s.症状 && s.確かめる順.length > 0) : [];
  return {
    作った日: str(j["作った日"]),
    分け方: names.map((n) => ({ 名前: n, 数: arts.filter((a) => a.分け方 === n).length })).filter((g) => g.数 > 0),
    記事: arts.map((a) => ({ ...a, 絵: a.絵.filter((g) => hasImage(g.名前)), 本文: { ...a.本文, 関係する問い: a.本文.関係する問い.filter((r) => ids.has(r.id)) } })),
    症状: sy,
  };
}

/** 探す欄：問い・別の言い方・画面の名・分け方・よくあるつまずきの太字の頭に、空白で分けた語が全部入っている記事（大小と全角の空白は見ない） */
export function helpSearchOf(arts: HelpArticle[], q: string): HelpArticle[] {
  const words = q.replace(/　/g, " ").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return arts;
  return arts.filter((a) => {
    const trip = [...(a.本文.よくあるつまずき ?? "").matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]);
    const hay = [a.問い, ...a.別の言い方, a.画面, a.分け方, ...trip].join("\n").toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** 本文の「問い N」（1 枚 3 節＝記事の番号への飛び先）：束にある N はリンク。無い N（下書き）は、括弧の「（問い N）」なら括弧ごと出さず、文の中の「問い N」は字のまま。返り＝[字, id|null] の並び */
export function helpRefSplitOf(text: string, ids: ReadonlySet<number>): { text: string; id: number | null }[] {
  const out: { text: string; id: number | null }[] = []; let last = 0;
  for (const m of text.matchAll(/（問い (\d+)）|問い (\d+)/g)) {
    const i = m.index ?? 0; const paren = m[1] != null; const n = Number(m[1] ?? m[2]);
    if (i > last) out.push({ text: text.slice(last, i), id: null });
    if (ids.has(n)) out.push({ text: m[0], id: n }); else if (!paren) out.push({ text: m[0], id: null });
    last = i + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), id: null });
  return out;
}

/** ★版 3（決め 12/9 夜・書き方の決まり 4 節）: 手順の小見出しの「頭の字」＝絵の「下」の鍵。
 *  「3. 入金する」→ "3"・「A. 会計を分ける」→ "A"・「② シフト配置」→ "②"・番号なし「キャスト」→ "キャスト"（小見出しの名前のまま） */
export function helpSubKeyOf(heading: string): string {
  const h = heading.trim();
  const m = h.match(/^(\d+|[A-Za-z])[.．、)）]\s*/) ?? h.match(/^([①-⑳])\s*/);
  return m ? m[1] : h;
}
/** 絵の「下」の字 → {小見出しの鍵（小見出しが無い記事では手順の番号）, 中の手順の番号}。"3-2"・"A-2"・"②-1" は中まで。"キャスト" はそのまま */
export function helpUnderOf(under: string): { key: string; item: string | null } {
  const u = under.trim(); const m = u.match(/^(.+)-(\d+)$/);
  return m ? { key: m[1], item: m[2] } : { key: u, item: null };
}
