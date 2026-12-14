// ★ヘルプの答えの窓（相談役 12/11 14:20・14:25・14:35・14:55・15:05・下書き・門 6）: 「1 問 1 答」の層（qa）を読む純関数と、窓に出す字（DB を知らない・束を書かない）。
//   qa の形はマニュアル用 CC の docs/manual/qa/README.md。build（docs/manual/qa_build案_2026-12-11.md 版 2）が書く 2 つを読む（15:05）：
//   ・docs/manual/build/qa_list.json＝探す字だけの軽い一覧 { 分け方: { NN: 名 }, 問: [[番号, NN, 質問, 別の言い方, 札|null]] }（札 null＝行で確かめた）
//   ・docs/manual/build/qa/NN.json＝分け方ごとの答えの塊 { 番号: { 番号, 質問, だれ向け, 札, 答え[], 開く画面: { 名, path }, 確認すること, 元の記事, 近い質問 } }
//   画面の側が読むのは qaRowOf と qaAnsOf の 2 か所だけ（根拠・写しで見る所・記事の直し待ちは build が束に入れない）。欠番（qa/README.md の表）は一覧に無い＝近い質問から外す。
//   印は 3 つ。札を出すのは「確認済み」（緑）と「この機能はありません」（灰）だけ・「行で確かめた」は札を出さない（14:35 の決め 2）。
//   開ける役は qa に無い＝screen_map の画面ごとの「役」（マニュアル用 CC が足す予定）を path で引く。無い間は全員が開ける扱い（開いた先の画面の柵に任せる）。
//   ★14:55 の決め 1（2 段）: ページに配るのは探す字だけの軽い一覧（HelpQaLite＝鍵・番号・質問・別の言い方・分け方・印・塊）。答え（HelpQaAnswer）は窓を開いた時に、
//   その問の分け方の塊を 1 つだけ読む（app/help/qa/[chunk]/route.ts が build の時に静的な JSON にする・記事を 1 問にした物は塊 a）。
//   ★14:55 の決め 3: qa.json がそろう前は、qa の元の記事に無い記事を 1 本 1 問として出す（鍵は a＋記事の番号・題を質問・本文の頭を短い答え・記事を開く）。qa を先に並べる。

/** 印（qa/README.md の 3 つ）。空＝記事を 1 問にした物で印が無い */
export type HelpQaMark = "確認済み" | "行で確かめた" | "この機能はありません" | "";
export const HELP_QA_MARKS: readonly HelpQaMark[] = ["確認済み", "行で確かめた", "この機能はありません"];
/** 画面に出す札（緑＝確認済み・灰＝この機能はありません・行で確かめたは出さない） */
export const helpQaBadgeOf = (m: HelpQaMark): { text: string; tone: "ok" | "none" } | null =>
  m === "確認済み" ? { text: "確認済み", tone: "ok" } : m === "この機能はありません" ? { text: "この機能はありません", tone: "none" } : null;

/** ページに配る軽い一覧の 1 問（探す字と札だけ）。鍵＝番号（qa）か a＋記事の番号（記事を 1 問にした物・番号は空）。塊＝答えの塊の名（分け方の番号 01〜20・記事を 1 問にした物は a） */
export type HelpQaLite = { 鍵: string; 番号: string; 質問: string; 別の言い方: string[]; 分け方: string; 印: HelpQaMark; 塊: string };
/** 窓を開いた時に読む答え。記事＝元の記事（題つき・束に無い物は null）・近い質問＝鍵の並び */
export type HelpQaAnswer = {
  鍵: string; 対象: string[]; 短い答え: string; /** ★ヘルプの窓 段 1 の直し（相談役 12/14 夜便 2 A-1）: qa の「答え」の行（1 行ずつ番号を付けて縦に出す・無い時は短い答えを 1 段で） */ 答えの行?: string[]; 画面: { 名前: string; path: string; 役: string[] } | null; 確認すること: string[];
  記事: { id: number; 題: string } | null; 近い質問: string[];
};
/** 1 問の全部（server の側だけで持つ） */
export type HelpQa = HelpQaLite & Omit<HelpQaAnswer, "鍵">;

/** 質問の番号の形（/help?q=NX-0001 で答えの窓を開く）・鍵の形・塊の名の形 */
export const HELP_QA_NO_RE = /^NX-\d{4}$/;
export const HELP_QA_KEY_RE = /^(NX-\d{4}|a\d{1,5})$/;
export const HELP_QA_CHUNK_RE = /^(\d{2}|a)$/;
export const HELP_QA_LIST_PATH = "docs/manual/build/qa_list.json";
export const helpQaChunkPathOf = (nn: string): string => `docs/manual/build/qa/${nn}.json`;
/** 記事を 1 問にした物の塊の名 */
export const HELP_QA_ARTICLE_CHUNK = "a";
/** 答えの塊の道（app/help/qa/[chunk]/route.ts） */
export const helpQaChunkUrlOf = (chunk: string): string => `/help/qa/${encodeURIComponent(chunk)}`;
/** 問い合わせの窓（相談役 12/11 14:25 の決め 2：受付は BANZEN と同じ）。値はここ以外に書かない。
 *  ★字の便 1（Agoora 12/14・当てる形_問い合わせの窓 8 節）: 窓口の名前「NOXサポート」・LINE ID @276htrlr。友だち追加のリンク＝LINE の管理の画面（友だち追加ガイド › URL）の形（Agoora 12/14・相談役が写しと照らした）。どれかが空になると LINE の箱ごと出さない。
 *  リンクは公開の友だち追加の形だけ（鍵・トークンを使わない・LINE の API に繋がない＝a の href を開くだけ）。受付の字は (B)（括弧の説明を外し濃く出す）。 */
export const HELP_SUPPORT = { 名前: "NOXサポート", 受付: "受付：平日 10:00〜18:00・翌営業日までに返信", lineId: "@276htrlr", lineUrl: "https://lin.ee/tFmSXu4c" } as const;
export const helpLineOf = (s: { lineId: string; lineUrl: string } = HELP_SUPPORT): { id: string; url: string } | null =>
  s.lineId.trim() && /^https:\/\//.test(s.lineUrl.trim()) ? { id: s.lineId.trim(), url: s.lineUrl.trim() } : null;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "").map((x) => x.trim()) : []);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** 画面の path は店の中の道だけ（/ で始まる・? と # は付けてよい・// や : や \ を持たない＝外へ飛ばない） */
export const helpQaPathOk = (p: string): boolean => /^\/[A-Za-z0-9_\-/]*(\?[A-Za-z0-9_\-=&]*)?(#[A-Za-z0-9_\-]*)?$/.test(p) && !p.includes("//") && p.length <= 120;
/** screen_map の役を引く鍵（? と # を外した道） */
export const helpQaScreenKeyOf = (p: string): string => p.replace(/[?#].*$/, "");

/** 役の鍵 → 字（entry.ts の HELP_ROLE_JA と同じ 4 つ） */
const ROLE_JA: Record<string, string> = { owner: "オーナー", manager: "店長", staff: "スタッフ", cast: "キャスト" };
const ROLE_SET = new Set(Object.values(ROLE_JA));
export const helpRoleJaOf = (role: string | null | undefined): string | null => (role && ROLE_JA[role]) || null;

type Row = { 番号: string; nn: string; 質問: string; 別の言い方: string[]; 印: HelpQaMark };
/** 軽い一覧の 1 行（[番号, 分け方の番号, 質問, 別の言い方, 札|null]）。札 null＝行で確かめた */
function qaRowOf(v: unknown): Row | null {
  if (!Array.isArray(v)) return null;
  const no = str(v[0]); const nn = str(v[1]); const q = str(v[2]);
  if (!no || !HELP_QA_NO_RE.test(no) || !nn || !/^\d{2}$/.test(nn) || !q) return null;
  const m = v[4] === null ? "行で確かめた" : str(v[4]) ?? ""; const mark = (HELP_QA_MARKS as readonly string[]).includes(m) ? (m as HelpQaMark) : "";
  return { 番号: no, nn, 質問: q, 別の言い方: strs(v[3]), 印: mark };
}
type Ans = Omit<HelpQaAnswer, "鍵" | "記事"> & { 記事: number | null };
/** 塊の 1 問（だれ向け・答え・開く画面・確認すること・元の記事・近い質問だけを読む） */
function qaAnsOf(v: unknown): Ans | null {
  if (!isObj(v)) return null;
  const ans = Array.isArray(v["答え"]) ? strs(v["答え"]) : str(v["答え"]) ? [str(v["答え"])!] : [];
  if (ans.length === 0) return null;
  const g = isObj(v["開く画面"]) ? v["開く画面"] : null; const name = g ? str(g["名"]) : null; const p = g ? str(g["path"]) : null;
  const arts = Array.isArray(v["元の記事"]) ? v["元の記事"].filter((n): n is number => typeof n === "number" && Number.isInteger(n)) : [];
  return {
    対象: strs(v["だれ向け"]), 短い答え: ans.join(""), 答えの行: ans, 画面: name && p && helpQaPathOk(p) ? { 名前: name, path: p, 役: [] } : null,
    確認すること: strs(v["確認すること"]), 記事: arts[0] ?? null, 近い質問: strs(v["近い質問"]).filter((n) => HELP_QA_NO_RE.test(n)),
  };
}
const parse = (raw: string | null | undefined): unknown => { if (!raw) return null; try { return JSON.parse(raw); } catch { return null; } };

/** 軽い一覧（qa_list.json）と塊（qa/NN.json を名から読む）→ 問いの並び（壊れない：無い・壊れた JSON・形の違いは空／その行だけ外す・番号のだぶりは先の 1 つ・
 *  塊に答えの無い問は外す・束に無い記事と一覧に無い近い質問（欠番）は外す）。titles＝束の記事の題（id → 題）。roles＝screen_map の画面ごとの役（無ければ空＝全員） */
export function helpQaListOf(listRaw: string | null | undefined, chunkOf: (nn: string) => string | null, titles: ReadonlyMap<number, string>, roles: ReadonlyMap<string, string[]> = new Map()): HelpQa[] {
  const j = parse(listRaw);
  if (!isObj(j) || !Array.isArray(j["問"])) return [];
  const cats = isObj(j["分け方"]) ? j["分け方"] : {};
  const chunks = new Map<string, Record<string, unknown>>();
  const chunk = (nn: string): Record<string, unknown> => { let c = chunks.get(nn); if (!c) { const x = parse(chunkOf(nn)); c = isObj(x) ? x : {}; chunks.set(nn, c); } return c; };
  const seen = new Set<string>(); const list: (Row & Ans)[] = [];
  for (const v of j["問"]) {
    const r = qaRowOf(v); if (!r || seen.has(r.番号)) continue;
    const a = qaAnsOf(chunk(r.nn)[r.番号]); if (!a) continue;
    seen.add(r.番号); list.push({ ...r, ...a });
  }
  return list.map(({ nn, ...x }) => ({
    ...x, 鍵: x.番号, 分け方: str(cats[nn]) ?? "困ったとき", 塊: nn, 画面: x.画面 ? { ...x.画面, 役: roles.get(helpQaScreenKeyOf(x.画面.path)) ?? [] } : null,
    記事: x.記事 !== null && titles.has(x.記事) ? { id: x.記事, 題: titles.get(x.記事)! } : null, 近い質問: x.近い質問.filter((n) => n !== x.番号 && seen.has(n)),
  }));
}

/** screen_map.json の字 → 画面ごとの役（「画面」と「役」を持つ物だけ・役は 4 つの字だけ。無い・形の違いは空） */
export function helpScreenRolesOf(raw: string | null | undefined): Map<string, string[]> {
  const out = new Map<string, string[]>();
  if (!raw) return out;
  let j: unknown; try { j = JSON.parse(raw); } catch { return out; }
  const arr = isObj(j) && Array.isArray(j["画面"]) ? j["画面"] : [];
  for (const s of arr) if (isObj(s) && str(s["画面"])) { const r = strs(s["役"]).filter((x) => ROLE_SET.has(x)); if (r.length) out.set(helpQaScreenKeyOf(str(s["画面"])!), r); }
  return out;
}

/** 本文の頭が短い答えに向かない記事（表・手順だけで始まる物＝束の 79 本のうち 30 本）の短い答え（記事の中身は言わない・手順は記事を開く） */
export const HELP_QA_ARTICLE_FALLBACK = "この質問の手順は、下の操作ガイドにまとめています。";
/** 記事を 1 問にした物（決め 3）：題を質問・本文の頭（短い説明・向かない記事は HELP_QA_ARTICLE_FALLBACK）を短い答え・よくあるつまずきの頭を確認すること（3 つまで）・記事を開く・番号と印は空 */
export function helpQaFromArticles(arts: { id: number; 問い: string; 分け方: string; 別の言い方: string[]; つまずき: string[]; 説明: string | null }[]): HelpQa[] {
  return arts.map((a) => ({ 鍵: `a${a.id}`, 番号: "", 質問: a.問い, 別の言い方: a.別の言い方, 分け方: a.分け方, 印: "", 塊: HELP_QA_ARTICLE_CHUNK, 対象: [], 短い答え: a.説明 ?? HELP_QA_ARTICLE_FALLBACK, 画面: null, 確認すること: a.つまずき.slice(0, 3), 記事: { id: a.id, 題: a.問い }, 近い質問: [] }));
}
/** qa と記事の 1 問をまとめる（qa が先・qa の元の記事になっている記事は出さない＝その記事の問いは qa が答える） */
export function helpQaMergeOf(qa: HelpQa[], fromArticles: HelpQa[]): HelpQa[] {
  const covered = new Set(qa.map((x) => x.記事?.id).filter((n): n is number => n !== undefined));
  return [...qa, ...fromArticles.filter((x) => x.記事 !== null && !covered.has(x.記事.id))];
}
export const helpQaLiteOf = (x: HelpQa): HelpQaLite => ({ 鍵: x.鍵, 番号: x.番号, 質問: x.質問, 別の言い方: x.別の言い方, 分け方: x.分け方, 印: x.印, 塊: x.塊 });
/** 塊の名ごとの答え（route が返す形＝{ 鍵: 答え }） */
export const helpQaChunkOf = (list: HelpQa[], chunk: string): Record<string, HelpQaAnswer> => Object.fromEntries(list.filter((x) => x.塊 === chunk).map((x) => [x.鍵, helpQaAnswerOf(x)]));
export const helpQaChunksOf = (list: HelpQa[]): string[] => [...new Set(list.map((x) => x.塊))];
export const helpQaAnswerOf = (x: HelpQa): HelpQaAnswer => ({ 鍵: x.鍵, 対象: x.対象, 短い答え: x.短い答え, ...(x.答えの行 && x.答えの行.length > 1 ? { 答えの行: x.答えの行 } : {}), 画面: x.画面, 確認すること: x.確認すること, 記事: x.記事, 近い質問: x.近い質問 });
/** ★夜便 2 A-2: 開く画面が今いる画面と同じ道か（? の後は見ない・末の / は外す） */
export const helpSamePathOf = (a: string | null | undefined, b: string | null | undefined): boolean => {
  const p = (x: string) => x.split("?")[0].split("#")[0].replace(/\/+$/, "") || "/";
  return !!a && !!b && p(a) === p(b);
};
/** 記事のページが探す欄に触れた時に読む軽い一覧（/help/qa-list）を確かめる（形の違う行は外す・全体が違えば null） */
export const HELP_QA_LIST_URL = "/help/qa-list";
export function helpQaLiteListParseOf(j: unknown): HelpQaLite[] | null {
  if (!Array.isArray(j)) return null;
  return j.filter((v): v is Record<string, unknown> => isObj(v)).flatMap((v) => {
    const k = str(v["鍵"]); const q = str(v["質問"]); const c = str(v["塊"]); const no = typeof v["番号"] === "string" ? v["番号"] : ""; const m = typeof v["印"] === "string" ? v["印"] : "";
    if (!k || !HELP_QA_KEY_RE.test(k) || !q || !c || !HELP_QA_CHUNK_RE.test(c) || (no !== "" && no !== k)) return [];
    return [{ 鍵: k, 番号: no, 質問: q, 別の言い方: strs(v["別の言い方"]), 分け方: str(v["分け方"]) ?? "困ったとき", 印: ((HELP_QA_MARKS as readonly string[]).includes(m) ? m : "") as HelpQaMark, 塊: c }];
  });
}
/** 窓で読んだ塊の中の 1 問を確かめる（無い・形の違い・鍵の違いは null＝窓は「読めませんでした」） */
export function helpQaAnswerParseOf(j: unknown, key: string): HelpQaAnswer | null {
  if (!isObj(j) || j["鍵"] !== key || typeof j["短い答え"] !== "string") return null;
  const g = isObj(j["画面"]) ? j["画面"] : null; const a = isObj(j["記事"]) ? j["記事"] : null;
  return {
    鍵: key, 対象: strs(j["対象"]), 短い答え: j["短い答え"] as string, ...(strs(j["答えの行"]).length > 1 ? { 答えの行: strs(j["答えの行"]) } : {}), 確認すること: strs(j["確認すること"]), 近い質問: strs(j["近い質問"]).filter((k) => HELP_QA_KEY_RE.test(k)),
    画面: g && str(g["名前"]) && str(g["path"]) && helpQaPathOk(str(g["path"])!) ? { 名前: str(g["名前"])!, path: str(g["path"])!, 役: strs(g["役"]) } : null,
    記事: a && typeof a["id"] === "number" && str(a["題"]) ? { id: a["id"] as number, 題: str(a["題"])! } : null,
  };
}

const wordsOf = (q: string): string[] => q.replace(/　/g, " ").trim().toLowerCase().split(/\s+/).filter(Boolean);
const hayOf = (x: HelpQaLite): string => [x.質問, ...x.別の言い方, x.分け方, x.番号].join("\n").toLowerCase();
const qaFirst = (x: HelpQaLite): number => (x.番号 ? 0 : 1);
/** 合う問い（空白で分けた語が全部入る・大小と全角の空白は見ない・番号そのもの（NX-0001）でも当たる）。qa を先・記事の 1 問を後（同じ組は並びの順） */
export function helpQaSearchOf<T extends HelpQaLite>(list: T[], q: string): T[] {
  const words = wordsOf(q);
  if (words.length === 0) return [];
  return list.filter((x) => { const hay = hayOf(x); return words.every((w) => hay.includes(w)); }).map((x, i) => ({ x, i })).sort((a, b) => qaFirst(a.x) - qaFirst(b.x) || a.i - b.i).map((a) => a.x);
}
/** 入力補助の並び：qa が先 → その中で質問の文の頭から始まる → 質問の文に入る → ほか（同じ組は並びの順）・最大 max 本 */
export function helpQaSuggestOf<T extends HelpQaLite>(list: T[], q: string, max = 8): T[] {
  const words = wordsOf(q);
  const rank = (x: HelpQaLite): number => { const t = x.質問.toLowerCase(); return t.startsWith(words[0]) ? 0 : words.every((w) => t.includes(w)) ? 1 : 2; };
  return helpQaSearchOf(list, q).map((x, i) => ({ x, i, r: rank(x) })).sort((a, b) => qaFirst(a.x) - qaFirst(b.x) || a.r - b.r || a.i - b.i).slice(0, max).map((a) => a.x);
}

/** 「この画面を開く」の形：open＝その path へ（同じタブ）／login＝ログインの画面へ（後で戻す）／deny＝その役では開けない（字だけ） */
export type HelpOpenPlan = { kind: "open"; href: string } | { kind: "login"; href: string } | { kind: "deny"; text: string };
export function helpOpenPlanOf(scr: HelpQaAnswer["画面"], session: { head: "login" | "back" | "none"; role: string | null }): HelpOpenPlan | null {
  if (!scr) return null;
  if (session.head === "login") return { kind: "login", href: `/login?next=${encodeURIComponent(scr.path)}` };
  const ja = helpRoleJaOf(session.role);
  if (scr.役.length > 0 && (!ja || !scr.役.includes(ja))) return { kind: "deny", text: `この画面は${scr.役.join("・")}だけが開けます` };
  return { kind: "open", href: scr.path };
}
/** 開くボタンの字（14:55 の決め 8：「この機能はありません」の問いは代わりの道の画面＝「代わりの画面を開く」） */
export const helpOpenLabelOf = (m: HelpQaMark): string => (m === "この機能はありません" ? "代わりの画面を開く" : "この画面を開く");

/** 「この質問の場所をコピー」の URL（番号の無い問い＝記事を 1 問にした物は記事の道） */
export function helpQaLinkOf(origin: string, x: Pick<HelpQaLite, "番号" | "鍵">): string | null {
  if (x.番号) return `${origin}/help?q=${encodeURIComponent(x.番号)}`;
  const m = /^a(\d+)$/.exec(x.鍵);
  return m ? `${origin}/help/${m[1]}` : null;
}

/** 問い合わせの文の下書き（★字の便 1・8 節の決め 3：下書きは「困っていること：」だけ・添える物は送る時に本文の後ろへ足す＝BANZEN と同じ） */
export const HELP_INQUIRY_DRAFT = "困っていること：\n";
export const helpInquiryDraftOf = (): string => HELP_INQUIRY_DRAFT;
/** 送る時に本文の後ろへ添える行（立場・直前の画面・関係する質問の番号。分からない物は行ごと出さない）。プランは今の窓では読めない＝添えない（読めるようにするのは後） */
export const HELP_INQUIRY_AUTO_HEAD = "――（ヘルプから自動で添えた情報）――";
/** ★字の便 1（相談役 12/14 の決め 3・紙 8 節の 3）: プランの 1 行＝契約の状態と払い方（org_billing は RLS でオーナーだけが読める＝読めない役は null＝添えない） */
export const HELP_PLAN_STATUS_JA: Readonly<Record<string, string>> = { trialing: "お試し中", active: "ご契約中", past_due: "お支払いの遅れ", canceled: "解約済み", inactive: "停止中" };
export function helpPlanJaOf(row: { status?: unknown; interval?: unknown; collection_method?: unknown } | null | undefined): string | null {
  if (!row || typeof row.status !== "string" || !(row.status in HELP_PLAN_STATUS_JA)) return null;
  const pay = [row.interval === "month" ? "月払い" : row.interval === "year" ? "年払い" : null, row.collection_method === "send_invoice" ? "銀行振込" : null].filter(Boolean).join("・");
  return pay ? `${HELP_PLAN_STATUS_JA[row.status]}（${pay}）` : HELP_PLAN_STATUS_JA[row.status];
}
export function helpInquiryAutoOf(a: { role: string | null; plan?: string | null; from: string | null; x: Pick<HelpQaLite, "番号"> | null; pick?: string | null }): string {
  return [
    HELP_INQUIRY_AUTO_HEAD,
    `立場：${helpRoleJaOf(a.role) ?? "（ログインしていません）"}`,
    a.plan ? `プラン：${a.plan}` : null,
    a.from ? `直前の画面：${a.from}` : null,
    a.x && a.x.番号 ? `関係する質問：${a.x.番号}` : null,
    a.pick ?? null, // ★ヘルプの窓 段 1: 「選んだ困りごと：◯◯（NX-…）」か「選んだ困りごと：なし」（画面のヘルプの窓から来た時だけ）
  ].filter((v): v is string => v !== null).join("\n");
}
/** 送る本文＝書いた文＋添える物（2000 字まで＝今の route の上限・はみ出す時は書いた文の方を切る） */
export const HELP_INQUIRY_MAX = 2000;
export function helpInquiryBodyOf(text: string, auto: string): string {
  const room = HELP_INQUIRY_MAX - auto.length - 2;
  return `${text.trimEnd().slice(0, Math.max(0, room))}\n\n${auto}`.slice(0, HELP_INQUIRY_MAX);
}
/** 送れるか：ログインしていない＝login／オーナーと店長だけ＝ok／ほかの役＝role（今の問い合わせはオーナーと店長だけ＝app/api/inquiry/route.ts・14:55 の決め 6 で今のまま） */
export const helpInquirySendOf = (session: { head: "login" | "back" | "none"; role: string | null }): "ok" | "login" | "role" =>
  session.head === "login" ? "login" : session.role === "owner" || session.role === "manager" ? "ok" : "role";
/** 送れない時の断りの字（★字の便 1・(B)：説明を外し 1 行だけ） */
export const HELP_INQUIRY_NOTE = {
  login: "送るにはログインが要ります",
  role: "送れるのはオーナーと店長です",
} as const;
/** LINE の箱を出す人（8 節の決め 2・6：オーナー・店長・ログインしていない人。スタッフとキャストと店の端末には出さない） */
export const helpInquiryLineShownOf = (session: { head: "login" | "back" | "none"; role: string | null }, kiosk: boolean): boolean =>
  !kiosk && (session.head === "login" || session.role === "owner" || session.role === "manager");
/** 件名（60 字まで＝今の問い合わせの決まり） */
export const helpInquirySubjectOf = (x: Pick<HelpQaLite, "番号" | "質問"> | null): string => (`ヘルプから：${x ? `${x.番号 ? `${x.番号} ` : ""}${x.質問}` : "質問"}`).slice(0, 60);
/** ★字の便 1（7-6 の決め）: 帯の［？］が渡す今の画面（/help?from=）。店の中の道だけ（/help と外の道と長すぎる字は捨てる） */
export function helpFromParamOf(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null;
  const p = raw.trim();
  return p && helpQaPathOk(p) && !p.startsWith("/help") ? p : null;
}
/** 見ていた画面（前の画面が同じサイトの店の画面なら、その道だけ・ほかは null） */
export function helpFromOf(referrer: string, origin: string): string | null {
  try { const u = new URL(referrer); if (u.origin !== origin || u.pathname.startsWith("/help")) return null; return helpQaPathOk(u.pathname) ? u.pathname : null; } catch { return null; }
}
