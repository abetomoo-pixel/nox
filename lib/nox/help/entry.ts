// ★ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書き）: アプリの中から /help へ入る道の字と、画面ごとの記事の選び方（純関数・DB を知らない）。
//   決め（v77）：記事は別のタブで開く／「？」は店の殻・キャストのマイページ・デモ・初期設定（完了画面も）に出す・店の端末と運営の画面には出さない／入口の字「使い方を見る（ヘルプ）」。
//   決め（12/9 夜・2 本目の受け取り 0 節）：記事が 0 本の画面の窓は「すべての記事を見る」だけ（「この画面の使い方」の見出しを出さない）。
//   画面ごとの記事は束の screen_map.json（docs/manual/build/・マニュアル用 CC が作る・公開可の記事だけ）＝ここは読むだけ。

/** 入口の字（決め・1 字も変えない） */
export const HELP_ENTRY_LABEL = "使い方を見る（ヘルプ）";
/** ★版 3（相談役 12/10 19:30）: 入口の 1 行（ログイン・パスワードの変更・初期設定の STEP）は括弧を 1 つにまとめた字（後ろに「（別のタブ）」を足さない） */
export const HELP_ENTRY_LABEL_NEWTAB = "使い方を見る（ヘルプ・別のタブ）";
/** 窓の見出しと、全部の記事への字 */
export const HELP_ENTRY_TITLE = "この画面の使い方";
export const HELP_ENTRY_ALL = "すべての記事を見る";
/** 別のタブで開く字（字の後ろ・★版 2（相談役 12/10 19:20 の決め 6）: 右上向きの矢印の印は 390 で「／」に見えるのでやめて字にした＝読み上げも同じ字） */
export const HELP_ENTRY_NEWTAB = "（別のタブ）";
/** 別のタブで開く a の札（記事は別のタブ＝決め） */
export const HELP_NEWTAB_PROPS = { target: "_blank", rel: "noopener noreferrer" } as const;

/** 役＝screen_map の記事の「役」に書く 4 つの字（★版 2・決め 2：マニュアル用 CC が screen_map に足す・README 8 節） */
export const HELP_ROLE_JA = { owner: "オーナー", manager: "店長", staff: "スタッフ", cast: "キャスト" } as const;
export type HelpRoleKey = keyof typeof HELP_ROLE_JA;
export const helpRoleKeyOf = (v: unknown): HelpRoleKey | null => (v === "owner" || v === "manager" || v === "staff" || v === "cast" ? v : null);
/** 記事の行。役（任意）＝その記事を窓に出す役（無い記事は役にかかわらず出す＝今のまま） */
export type HelpScreenArticle = { id: number; 問い: string; 役?: string[] };
export type HelpScreenMap = { 画面: { 画面: string; 記事: HelpScreenArticle[] }[] };

/** ★版 2（決め 2）: 役で絞る＝記事に「役」があり、今の人の役の字が入っていない記事は出さない。役が無い記事・役の分からない人（role が null）は今のまま出す。絞ってから 3 本まで。
 *  今の画面（パス＋?tab= など）の記事を 3 本まで。?の付いた画面（例 /master/cast-comp/plan?tab=slides）は、その問いの札が全部合う時だけ当てる。
 *  当たる画面が無い時は、パスの親（/master/products/123 → /master/products）を 1 段ずつ見る。壊れた束は 0 本（窓は「すべての記事を見る」だけ） */
export function helpScreenArticlesOf(map: unknown, pathname: string, search = "", role: HelpRoleKey | null = null): HelpScreenArticle[] {
  const roleJa = role ? HELP_ROLE_JA[role] : null;
  const roleOk = (a: HelpScreenArticle) => !roleJa || !Array.isArray(a.役) || a.役.includes(roleJa);
  const rows = (map as HelpScreenMap | null)?.画面;
  if (!Array.isArray(rows)) return [];
  const sp = new URLSearchParams(search);
  const keyOk = (key: string, path: string) => {
    const [p, q] = key.split("?");
    if (p !== path) return false;
    if (!q) return true;
    return [...new URLSearchParams(q)].every(([k, v]) => sp.get(k) === v);
  };
  const pick = (path: string) => {
    const hits = rows.filter((r) => r && typeof r.画面 === "string" && keyOk(r.画面, path));
    hits.sort((a, b) => helpKeyQn(b.画面) - helpKeyQn(a.画面)) /* ★段 2: 札の数の多い行を先に（?tab=attendance&who=staff が ?tab=attendance に負けない） */; // 札の合う方を先に
    return hits[0];
  };
  let path = pathname.replace(/\/+$/, "") || "/";
  for (;;) {
    const r = pick(path);
    if (r) return (Array.isArray(r.記事) ? r.記事 : []).filter((a) => a && Number.isInteger(a.id) && a.id > 0 && typeof a.問い === "string" && a.問い).filter(roleOk).slice(0, 3);
    const up = path.slice(0, path.lastIndexOf("/"));
    if (!up || up === path) return [];
    path = up;
  }
}

/** ★字の便 1b（Agoora 12/14）→ヘルプの窓 段 1（相談役 12/14 夜）: 帯の［？］はどの画面でも同じ＝/help（トップ）を別のタブで開く（?from は付けない）。 */
export const HELP_TOP_HREF = "/help";
/** ★字の便 1（Agoora 12/14・7-6）: /help?from={今の画面}（段 1 では問い合わせの窓の「直前の画面」に使う）。
 *  今の画面＝道＋?tab= など（店の中の道の形だけ＝qa.ts の helpQaPathOk と同じ形・合わない ? の後ろは捨てる・長すぎる時は道だけ）。 */
const PATH_OK = /^\/[A-Za-z0-9_\-/]*(\?[A-Za-z0-9_\-=&]*)?$/;
export function helpEntryHrefOf(pathname: string, search = ""): string {
  const p = (pathname.replace(/\/+$/, "") || "/");
  const withQ = search && search !== "?" ? `${p}${search.startsWith("?") ? search : `?${search}`}` : p;
  const from = PATH_OK.test(withQ) && withQ.length <= 120 && !withQ.includes("//") ? withQ : PATH_OK.test(p) && p.length <= 120 && !p.includes("//") ? p : null;
  return from && !from.startsWith("/help") ? `/help?from=${encodeURIComponent(from)}` : "/help";
}
/** /help の頭の「この画面の質問」（道 → 問の番号の表＝マニュアル用 CC が build で作る docs/manual/build/screen_map.json の各行の「問」・/help/screen-qa が静的に配る） */
export const HELP_SCREEN_QA_URL = "/help/screen-qa";
export const HELP_SCREEN_QA_TOP = 5;
/** ★ヘルプの窓 段 1（相談役 12/14 夜）: 窓の 1 段目「選ぶ」＝困りごとの字と問の番号（screen_map.json の各行の「選ぶ」・マニュアル用 CC が build で作る・5 まで） */
export type HelpPick = { 字: string; 問: string };
export const HELP_PICK_MAX = 5;
export const HELP_PICK_TEXT_MAX = 30;
export type HelpScreenQaMap = { 画面: { 画面: string; 問: string[]; 選ぶ?: HelpPick[] }[] };
/** 「選ぶ」の 1 行を確かめる（字は 1〜30 字・番号は NX-dddd）。合わない行は捨てる */
const pickOf = (x: unknown): HelpPick | null => {
  const o = x as { 字?: unknown; 問?: unknown; 番号?: unknown } | null;
  const no = typeof o?.問 === "string" ? o.問 : typeof o?.番号 === "string" ? o.番号 : null; // ★段 2（12/15）: build の screen_map は番号を「番号」の欄に書く（段 1 は「問」を待っていた＝どちらも読む）
  if (!o || typeof o.字 !== "string" || !no) return null;
  const t = o.字.trim();
  return t.length >= 1 && t.length <= HELP_PICK_TEXT_MAX && /^NX-\d{4}$/.test(no) ? { 字: t, 問: no } : null;
};
/** ★ヘルプの窓 段 2（相談役 12/15）: 段 1 の仮の表（HELP_PICK_FALLBACK）は外した＝「選ぶ」は build の screen_map.json の欄だけを読む。欄の無い画面は入口を出さない */
const NX = /^NX-\d{4}$/;
/** 道の行の札（? の後ろ）の数 */
const helpKeyQn = (key: string): number => { const q = key.split("?")[1]; return q ? [...new URLSearchParams(q)].length : 0; };
/** screen_map.json（{ 作った日, 画面: [{ 画面, 記事, 問? }] }）→ 道 → 問の表（「問」を持つ行だけ・番号は NX-dddd だけ・だぶりは 1 つ）。無い・形の違いは空の表 */
export function helpScreenQaMapOf(src: unknown): HelpScreenQaMap {
  const rows = (src as { 画面?: unknown } | null)?.画面;
  if (!Array.isArray(rows)) return { 画面: [] };
  const out: HelpScreenQaMap["画面"] = [];
  for (const r of rows as { 画面?: unknown; 問?: unknown; 選ぶ?: unknown }[]) {
    if (!r || typeof r.画面 !== "string") continue;
    const nos = Array.isArray(r.問) ? [...new Set(r.問.filter((x): x is string => typeof x === "string" && NX.test(x)))] : [];
    const picks = Array.isArray(r.選ぶ) ? r.選ぶ.map(pickOf).filter((x): x is HelpPick => x !== null).filter((x, i, a) => a.findIndex((y) => y.問 === x.問) === i).slice(0, HELP_PICK_MAX) : [];
    if (nos.length || picks.length) out.push(picks.length ? { 画面: r.画面, 問: nos, 選ぶ: picks } : { 画面: r.画面, 問: nos });
  }
  return { 画面: out };
}
/** 今の画面の問の番号。★Agoora 12/14 の条件：その画面の行だけ（親の画面へ落ちない＝別の話の問を出さない）。?の付いた行は札が全部合う時だけ・札の合う行を先に。
 *  表が無い・壊れている・行が無い時は []（頭の節ごと出さない＝「まだありません」も出さない） */
export function helpScreenQaOf(map: unknown, from: string | null): string[] {
  const rows = (map as HelpScreenQaMap | null)?.画面;
  if (!from || !Array.isArray(rows)) return [];
  const [path, q = ""] = from.split("?");
  const sp = new URLSearchParams(q);
  const keyOk = (key: string) => { const [p, kq] = key.split("?"); if (p !== path) return false; return !kq || [...new URLSearchParams(kq)].every(([k, v]) => sp.get(k) === v); };
  const hits = rows.filter((r) => r && typeof r.画面 === "string" && Array.isArray(r.問) && keyOk(r.画面)).sort((a, b) => helpKeyQn(b.画面) - helpKeyQn(a.画面)) /* ★段 2: 札の数の多い行を先に（?tab=attendance&who=staff が ?tab=attendance に負けない） */;
  return hits[0] ? [...new Set(hits[0].問.filter((x) => typeof x === "string" && NX.test(x)))] : [];
}

/** ★ヘルプの窓 段 1→段 2: 今の画面の「選ぶ」（その画面の道の行だけ・?の付いた行は札が全部合う時だけ）。表に無い時は []（段 2 で仮の表は外した） */
export function helpScreenPicksOf(map: unknown, from: string | null): HelpPick[] {
  if (!from) return [];
  const [path, q = ""] = from.split("#")[0].split("?");
  const rows = (map as HelpScreenQaMap | null)?.画面;
  if (Array.isArray(rows)) {
    const sp = new URLSearchParams(q);
    const keyOk = (key: string) => { const [p, kq] = key.split("?"); if (p !== path) return false; return !kq || [...new URLSearchParams(kq)].every(([k, v]) => sp.get(k) === v); };
    const hit = rows.filter((r) => r && typeof r.画面 === "string" && Array.isArray(r.選ぶ) && r.選ぶ.length > 0 && keyOk(r.画面)).sort((a, b) => helpKeyQn(b.画面) - helpKeyQn(a.画面)) /* ★段 2: 札の数の多い行を先に（?tab=attendance&who=staff が ?tab=attendance に負けない） */[0];
    if (hit?.選ぶ) return hit.選ぶ.map(pickOf).filter((x): x is HelpPick => x !== null).slice(0, HELP_PICK_MAX);
  }
  return [];
}

/** 初期設定の STEP 2〜8 の短い記事への入口（相談役 12/10 夜便・記事の中身は作らない）。
 *  short＝その STEP の短い記事（docs/manual/q/256〜262・今は下書き＝束に無い）。related＝短い記事が引く公開可の記事（短い記事が公開されるまでの間に出す物）。
 *  出すのは「束にある」物だけ（helpSetupStepArticleOf）。どちらも束に無い STEP は何も出さない（README の表で「記事が無い」）。 */
export const HELP_SETUP_STEP_ARTICLES: Readonly<Record<number, { short: number; related: number | null }>> = {
  2: { short: 256, related: 46 },
  3: { short: 257, related: 7 },
  4: { short: 258, related: 43 },
  5: { short: 259, related: 32 },
  6: { short: 260, related: 28 },
  7: { short: 261, related: 18 },
  8: { short: 262, related: 3 },
};
/** STEP の番号と、束にある記事の id の集まり → 出す記事の id（短い記事が先・無ければ引く記事・どちらも無ければ null） */
export function helpSetupStepArticleOf(step: number, publicIds: ReadonlySet<number>): number | null {
  const s = HELP_SETUP_STEP_ARTICLES[step];
  if (!s) return null;
  if (publicIds.has(s.short)) return s.short;
  return s.related != null && publicIds.has(s.related) ? s.related : null;
}
/** 束（docs/manual/build/index.json・作った日 2026-12-10）で公開可と確かめた id のうち、初期設定の STEP の入口で使う物。
 *  初期設定の画面は毎回 server で描く＝束を走る時に読まない（読む物は build の時の静的な /help だけ）。この並びは見張り（verify-nox-help-entry の e(4)）が束と照らす。
 *  短い記事（256〜262）が公開されたら、ここに足す（足すと helpSetupStepArticleOf が短い記事を先に選ぶ）。 */
export const HELP_SETUP_PUBLIC_IDS: ReadonlySet<number> = new Set([7, 43, 32, 28, 18, 3]);
