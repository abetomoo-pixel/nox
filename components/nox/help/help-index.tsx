"use client";
// ★ヘルプのページ（下書き 12/9）: 索引の探す欄と分け方のカード（裁定519-PC）。束は server から props で受ける（DB を読まない）。
// ★作り直し（相談役 12/10 17:45・下書き）: 見本（NOX_help_mock_v2）の形＝大きな探す欄と「検索する」・よく検索される操作（固定の 5 語）・3 つの入口・
//   カテゴリから探す（アイコン・本数）・操作ガイド・よくある質問（左に分け方の絞り込み・番号つきの一覧・さらに表示する）・解決しないときは。
//   中身は今の束だけ（見本の仮の記事と字は使わない）。分け方の絞り込みは URL の ?c=（左のメニューの「よく使うガイド」・入口から来る）。
// ★探す欄の入力補助と検索の結果の窓（相談役 12/11 14:00・14:05・下書き・門 6）: 探す欄は HelpSearch（help-search.tsx）。記事は軽い一覧（lite.ts）だけを受ける（本文を配らない）。
//   「検索する」は結果の窓を出す・窓の「すべての結果を見る」で今の結果の一覧（この節）へ。記事のページの探す欄からは ?q= で来る。
//   ★14:20: 入力補助と窓は「1 問 1 答」（qa）。?q=NX-0001 は答えの窓を開く（ほかの ?q= は今の結果の一覧）。
//   ★14:55 の決め 2: 探した時の結果の一覧は「質問」（qa と記事を 1 問にした物・行を押すと答えの窓）と「記事」の 2 つの段。qa は探す字だけの軽い一覧（答えは窓で読む）。
import { Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link"; // ★版 4（12/9 夜・lint の no-html-link-for-pages）: アプリの中の道は Link で移る（素の a の札で移ると next build の lint で落ちる）
import { useSearchParams } from "next/navigation";
import type { HelpGroup, HelpSymptom } from "@/lib/nox/help/bundle";
import { helpLiteSearchOf, type HelpLite } from "@/lib/nox/help/lite";
import { HELP_QA_NO_RE, helpFromParamOf, helpQaBadgeOf, helpQaSearchOf, type HelpQaLite } from "@/lib/nox/help/qa";
import { fetchHelpScreenQa } from "@/components/nox/help/help-session";
import { HELP_SCREEN_QA_TITLE, HELP_SCREEN_QA_TOP, helpScreenQaAllOf, helpScreenQaOf } from "@/lib/nox/help/entry";
import HelpSearch from "@/components/nox/help/help-search";
import { HELP_PAGE_SIZE, HELP_POPULAR_WORDS, HELP_QUICK, helpCatHrefOf, helpCatIconOf, helpCatOf, helpListSubOf, helpNoOf } from "@/lib/nox/help/nav";

export const HELP_INDEX_CSS = `
.nox-help-hero { margin-top: 28px; padding: 34px clamp(18px, 4vw, 42px); border: 1px solid rgba(240,207,130,.22); border-radius: 16px; background: radial-gradient(ellipse at 90% 0%, rgba(240,207,130,.10) 0%, transparent 50%), linear-gradient(135deg, #1b1915, #101010 70%); }
.nox-help-eyebrow { font-size: 11px; font-weight: 900; letter-spacing: .17em; color: var(--champ); margin: 0; }
.nox-help-hero h1 { font-size: clamp(24px, 3.2vw, 36px); line-height: 1.35; margin: 6px 0 8px; font-weight: 900; }
.nox-help-hero-lead { margin: 0 0 20px; color: var(--sub); font-size: 14px; }
/* 探す欄の見た目は help-search.tsx の HELP_SEARCH_CSS（★門 6 の下書き：入力補助と結果の窓と一緒に置いた） */
.nox-help-popular { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 16px; }
.nox-help-popular strong { color: var(--sub); font-size: 12px; margin-right: 2px; }
.nox-help-tag { border: 1px solid var(--line); background: var(--hp-panel); color: var(--ink); border-radius: 999px; padding: 4px 12px; font-size: 12px; white-space: nowrap; cursor: pointer; }
.nox-help-tag:hover, .nox-help-tag[aria-pressed="true"] { border-color: var(--primary); color: var(--primary-hover); }
.nox-help-quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 22px 0 8px; }
.nox-help-quick a { display: flex; gap: 12px; align-items: center; padding: 18px; border: 1px solid var(--line); border-radius: 12px; background: var(--hp-panel); text-decoration: none; color: var(--ink) !important; min-width: 0; }
.nox-help-quick a:hover { border-color: var(--primary); }
.nox-help-quick b { display: block; font-size: 15px; white-space: nowrap; }
.nox-help-quick small { display: block; font-size: 12px; color: var(--sub); margin-top: 2px; }
.nox-help-quick-mark { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 10px; background: var(--primary-soft); color: var(--primary-hover); flex-shrink: 0; font-size: 20px; }
.nox-help-quick-arr { margin-left: auto; color: var(--primary-hover); font-size: 22px; }
.nox-help-sec { margin-top: 36px; scroll-margin-top: 76px; }
.nox-help-sechead { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.nox-help-sechead h2 { display: flex; align-items: center; gap: 10px; font-size: 20px; font-weight: 900; margin: 0; }
.nox-help-sechead h2::before { content: ""; width: 4px; height: 22px; border-radius: 2px; background: var(--champ); }
.nox-help-sechead p { margin: 2px 0 0; font-size: 12px; color: var(--sub); }
.nox-help-cats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; }
.nox-help-cat { display: flex; gap: 12px; align-items: center; padding: 16px 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--hp-panel); text-decoration: none; color: var(--ink) !important; min-width: 0; }
.nox-help-cat:hover { border-color: var(--primary); }
.nox-help-cat[aria-current="true"] { border-color: var(--primary); background: var(--primary-soft); }
.nox-help-cat-icon { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 8px; background: var(--hp-panel2); color: var(--champ); flex-shrink: 0; }
.nox-help-cat b { display: block; font-size: 14px; white-space: nowrap; }
.nox-help-cat small { display: block; font-size: 11.5px; color: var(--sub); }
.nox-help-cat-arr { margin-left: auto; color: var(--primary-hover); font-size: 18px; }
.nox-help-work { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 18px; align-items: start; }
.nox-help-filter { border: 1px solid var(--line); border-radius: 10px; padding: 10px; background: var(--hp-panel); position: sticky; top: 76px; }
.nox-help-filter-title { font-size: 11px; font-weight: 800; color: var(--sub); padding: 6px 10px; }
.nox-help-filter a { display: flex; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 7px; font-size: 13px; color: var(--ink) !important; text-decoration: none; white-space: nowrap; }
.nox-help-filter a:hover { background: var(--hp-panel2); }
.nox-help-filter a[aria-current="true"] { background: var(--primary-soft); color: var(--primary-hover) !important; font-weight: 800; }
.nox-help-filter a span:last-child { color: var(--sub); }
.nox-help-listhead { display: flex; gap: 12px; align-items: center; justify-content: space-between; margin-bottom: 10px; }
.nox-help-listhead b { font-size: 16px; }
.nox-help-listhead small { color: var(--sub); font-size: 12px; white-space: nowrap; }
.nox-help-list { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: 10px; overflow: hidden; background: var(--hp-panel); }
.nox-help-list li + li { border-top: 1px solid var(--line); }
.nox-help-stage { display: flex; align-items: baseline; gap: 8px; margin: 18px 0 8px; font-size: 14px; font-weight: 800; }
.nox-help-stage:first-of-type { margin-top: 0; }
.nox-help-stage small { color: var(--sub); font-size: 12px; font-weight: 400; }
.nox-help-qlist button { width: 100%; border: 0; background: transparent; text-align: left; font: inherit; cursor: pointer; }
.nox-help-qbadge { font-size: 11px; font-weight: 800; padding: 1px 8px; border-radius: 999px; border: 1px solid; white-space: nowrap; flex-shrink: 0; }
.nox-help-qbadge[data-tone="ok"] { border-color: var(--ok); color: var(--ok); }
.nox-help-qbadge[data-tone="none"] { border-color: #8a8f96; color: #c9cdd2; }
.nox-help-list a, .nox-help-qlist button { display: flex; align-items: center; gap: 14px; padding: 14px 16px; text-decoration: none; color: var(--ink) !important; }
.nox-help-list a:hover, .nox-help-qlist button:hover { background: var(--hp-panel2); }
.nox-help-no { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 8px; background: var(--hp-panel2); color: var(--champ); font-size: 12px; font-weight: 900; flex-shrink: 0; }
.nox-help-list-body { flex: 1; min-width: 0; }
.nox-help-list b { display: block; font-size: 14px; line-height: 1.6; }
.nox-help-list small { display: block; font-size: 11.5px; color: var(--sub); margin-top: 2px; }
.nox-help-chev { color: var(--primary-hover); font-size: 22px; }
.nox-help-more { display: flex; justify-content: center; margin: 14px 0 0; }
.nox-help-more button { padding: 10px 28px; border: 1px solid var(--line); border-radius: 8px; background: var(--hp-panel); color: var(--primary-hover); font-weight: 800; font-size: 13px; white-space: nowrap; cursor: pointer; }
.nox-help-callout { margin-top: 40px; padding: 22px 24px; border: 1px solid var(--line); border-radius: 12px; background: var(--hp-panel); display: flex; flex-direction: column; align-items: center; text-align: center; gap: 14px; } /* ★版 2（12/10 18:20）: ボタンは字の下に中央（390 も同じ） */
.nox-help-callout strong { font-size: 17px; }
.nox-help-callout p { margin: 4px 0 0; font-size: 12px; color: var(--sub); }
.nox-help-callout a { display: inline-block; padding: 10px 16px; border: 1px solid var(--primary); border-radius: 7px; font-weight: 800; font-size: 13px; text-decoration: none; white-space: nowrap; }
.nox-help-sym details { border-bottom: 1px solid var(--line); padding: 8px 0; }
.nox-help-sym summary { cursor: pointer; font-weight: 700; font-size: 14px; }
@media (max-width: 1100px) { .nox-help-cats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .nox-help-quick { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (min-width: 761px) and (max-width: 1023px) { .nox-help-cats { grid-template-columns: repeat(3, minmax(0, 1fr)); } .nox-help-cat b { white-space: normal; font-size: 13px; } .nox-help-work { grid-template-columns: 180px minmax(0, 1fr); gap: 14px; } .nox-help-quick a { padding: 14px; gap: 10px; } .nox-help-quick b { font-size: 14px; } .nox-help-quick small { font-size: 11px; } .nox-help-quick-arr { display: none; } }
@media (min-width: 761px) and (max-width: 860px) { .nox-help-cats { grid-template-columns: repeat(2, minmax(0, 1fr)); } .nox-help-quick { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) {
  .nox-help-hero { margin-top: 14px; padding: 26px 16px; border-radius: 12px; }
  .nox-help-hero h1 { font-size: 24px; }
  .nox-help-hero-lead { font-size: 12.5px; }
  .nox-help-quick { grid-template-columns: 1fr; gap: 8px; margin: 14px 0 4px; }
  .nox-help-quick a { padding: 12px; }
  .nox-help-sec { margin-top: 28px; }
  .nox-help-sechead h2 { font-size: 18px; }
  .nox-help-cats { grid-template-columns: 1fr 1fr; gap: 8px; }
  .nox-help-cat { padding: 12px 10px; gap: 8px; }
  .nox-help-cat-icon { width: 30px; height: 30px; }
  .nox-help-cat b { white-space: normal; font-size: 12.5px; line-height: 1.4; }
  .nox-help-cat-arr { display: none; }
  .nox-help-work { display: block; }
  .nox-help-filter { display: flex; overflow-x: auto; gap: 4px; padding: 6px; margin-bottom: 12px; position: static; }
  .nox-help-filter-title { display: none; }
  .nox-help-filter a { padding: 8px 12px; }
  .nox-help-filter a span:last-child { display: none; }
  .nox-help-list a { padding: 12px 10px; gap: 10px; min-height: 54px; }
  .nox-help-list b { font-size: 13.5px; }
  .nox-help-no { width: 30px; height: 30px; }
  .nox-help-callout { padding: 18px; }
}
@media (max-width: 370px) { .nox-help-cats { grid-template-columns: 1fr; } }
`;

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const QUICK_MARK: Record<string, string> = { start: "★", cats: "▦", trouble: "?", contact: "✉" };

/** URL の ?c= を読んで分け方を合わせる（静的なページ＝useSearchParams は Suspense の中だけ）。★門 6 の下書き: ?q=（記事のページの「すべての結果を見る」）は今の検索の結果の一覧を出す */
function CatSync({ groups, onCat, onQ, onFrom, onContact }: { groups: HelpGroup[]; onCat: (c: string | null) => void; onQ: (q: string) => void; onFrom: (f: string | null) => void; onContact: () => void }) {
  const sp = useSearchParams();
  const raw = sp.get("c"); const rawQ = sp.get("q");
  const rawFrom = sp.get("from"); const contact = sp.get("contact") === "1";
  useEffect(() => { onFrom(helpFromParamOf(rawFrom)); }, [rawFrom, onFrom]); // ★字の便 1: 帯の［？］の今の画面
  useEffect(() => { if (contact) onContact(); }, [contact, onContact]); // ★字の便 1: 頭の「問い合わせる」・AI の質問箱・解約の案内
  useEffect(() => { onCat(helpCatOf(raw, groups)); }, [raw, groups, onCat]);
  useEffect(() => { if (rawQ && rawQ.trim()) onQ(rawQ.trim().slice(0, 100)); }, [rawQ, onQ]); // ★14:20: NX-0001 の形は答えの窓（onQ の中で分ける）
  return null;
}

/** askSlot＝AI の質問箱の差し込み口（AIQ の紙 1-2「/help の上・探す欄の下に 1 つ」）。空の時は何も出さない */
export default function HelpIndex({ articles, qa, groups, symptoms, askSlot = null }: { articles: HelpLite[]; qa: HelpQaLite[]; groups: HelpGroup[]; symptoms: HelpSymptom[]; askSlot?: ReactNode }) {
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string | null>(null);
  const [shown, setShown] = useState(HELP_PAGE_SIZE);
  const onCat = useMemo(() => (c: string | null) => { setGroup(c); if (c) { setQ(""); setInput(""); } setShown(HELP_PAGE_SIZE); }, []);
  const hits = useMemo(() => (q.trim() ? helpLiteSearchOf(articles, q) : group ? articles.filter((a) => a.分け方 === group) : articles), [articles, q, group]);
  const qHits = useMemo(() => (q.trim() ? helpQaSearchOf(qa, q) : []), [qa, q]);
  const [shownQ, setShownQ] = useState(HELP_PAGE_SIZE);
  const [openKey, setOpenKey] = useState<{ key: string; n: number } | null>(null);
  const openAnswer = useCallback((key: string) => setOpenKey((o) => ({ key, n: (o?.n ?? 0) + 1 })), []);
  const byId = useMemo(() => new Map(articles.map((a) => [a.id, a])), [articles]);
  const searching = q.trim() !== "";
  const activeCat = searching ? null : group;
  const run = useCallback((w: string) => {
    setInput(w); setQ(w); setShown(HELP_PAGE_SIZE); setShownQ(HELP_PAGE_SIZE);
    if (typeof document !== "undefined") document.getElementById("articles")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const onQ = useCallback((w: string) => { if (HELP_QA_NO_RE.test(w)) openAnswer(w); else run(w); }, [run, openAnswer]);
  // ★字の便 1（Agoora 12/14・7-6）: /help?from=＝帯の［？］から来た画面の問だけを頭に（表＝/help/screen-qa・その画面の行だけ・無ければ節ごと出さない）
  const [from, setFrom] = useState<string | null>(null);
  const [screenNos, setScreenNos] = useState<string[]>([]);
  const [allScreen, setAllScreen] = useState(false);
  useEffect(() => {
    if (!from) { setScreenNos([]); return; }
    let alive = true;
    fetchHelpScreenQa().then((m) => { if (alive) setScreenNos(helpScreenQaOf(m, from)); });
    return () => { alive = false; };
  }, [from]);
  const byNo = useMemo(() => new Map(qa.filter((x) => x.番号).map((x) => [x.番号, x])), [qa]);
  const screenQa = useMemo(() => screenNos.map((n) => byNo.get(n)).filter((x): x is HelpQaLite => !!x), [screenNos, byNo]);
  const [inquiryKey, setInquiryKey] = useState<{ n: number } | null>(null);
  const onContact = useCallback(() => setInquiryKey((o) => ({ n: (o?.n ?? 0) + 1 })), []);
  const title = searching ? `「${q.trim()}」の検索結果` : activeCat ?? "すべての記事";
  return (
    <div data-help-index="1">
      <style dangerouslySetInnerHTML={{ __html: HELP_INDEX_CSS }} />
      <Suspense fallback={null}><CatSync groups={groups} onCat={onCat} onQ={onQ} onFrom={setFrom} onContact={onContact} /></Suspense>
      <section className="nox-help-hero" aria-labelledby="nox-help-hero-title">
        <p className="nox-help-eyebrow">NOX SUPPORT CENTER</p>
        <h1 id="nox-help-hero-title">操作に迷ったら、ここから。</h1>
        <p className="nox-help-hero-lead">レジ・シフト・給与など、知りたい操作をすぐに探せます。</p>
        <HelpSearch qa={qa} value={input} onValue={(v) => { setInput(v); if (!v.trim()) setQ(""); }} onAll={run} popular={HELP_POPULAR_WORDS} openKey={openKey} from={from} inquiryKey={inquiryKey} />
        {askSlot && <div style={{ marginTop: 12 }} data-help-ask-slot="1">{askSlot}</div>}
        <div className="nox-help-popular" data-help-popular="1">
          <strong>よく検索される操作</strong>
          {HELP_POPULAR_WORDS.map((w) => <button key={w.label} type="button" className="nox-help-tag" aria-pressed={q === w.q} onClick={() => run(w.q)} data-help-popular-word={w.label}>{w.label}</button>)}
        </div>
      </section>

      {screenQa.length > 0 && (
        <section className="nox-help-sec nox-help-screenqa" aria-labelledby="nox-help-screenqa-title" data-help-screen-qa={screenQa.length}>
          <div className="nox-help-sechead"><div><h2 id="nox-help-screenqa-title">{HELP_SCREEN_QA_TITLE}</h2></div></div>
          <ol className="nox-help-list nox-help-qlist" data-help-screen-qa-list="1">
            {(allScreen ? screenQa : screenQa.slice(0, HELP_SCREEN_QA_TOP)).map((x, i) => (
              <li key={x.鍵}>
                <button type="button" onClick={() => openAnswer(x.鍵)} data-help-screen-qa-row={x.鍵}>
                  <span className="nox-help-no num" aria-hidden="true">{helpNoOf(i)}</span>
                  <span className="nox-help-list-body"><b>{x.質問}</b></span>
                  <span className="nox-help-chev" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ol>
          {!allScreen && screenQa.length > HELP_SCREEN_QA_TOP && <div className="nox-help-more"><button type="button" onClick={() => setAllScreen(true)} data-help-screen-qa-all={screenQa.length}>{helpScreenQaAllOf(screenQa.length)}</button></div>}
        </section>
      )}

      <nav className="nox-help-quick" aria-label="入口" data-help-quick="1">
        {HELP_QUICK.map((it) => (
          <Link key={it.key} href={it.href} data-help-quick-item={it.key}>
            <span className="nox-help-quick-mark" aria-hidden="true">{QUICK_MARK[it.key]}</span>
            <span style={{ minWidth: 0 }}><b>{it.title}</b><small>{it.sub}</small></span>
            <span className="nox-help-quick-arr" aria-hidden="true">›</span>
          </Link>
        ))}
      </nav>

      <section className="nox-help-sec" id="categories" data-help-groups="1">
        <div className="nox-help-sechead"><div><h2>カテゴリから探す</h2><p>知りたい操作の分け方を選んでください。</p></div></div>
        <div className="nox-help-cats">
          {groups.map((g) => (
            <Link key={g.名前} href={helpCatHrefOf(g.名前)} className="nox-help-cat" aria-current={activeCat === g.名前 ? "true" : undefined} data-help-group={g.名前}>
              <span className="nox-help-cat-icon"><Icon d={helpCatIconOf(g.名前)} /></span>
              <span style={{ minWidth: 0 }}><b>{g.名前}</b><small className="num">{g.数} 本</small></span>
              <span className="nox-help-cat-arr" aria-hidden="true">›</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="nox-help-sec" id="articles" data-help-articles="1">
        <div className="nox-help-sechead"><div><h2>操作ガイド・よくある質問</h2><p>分け方で絞り込めます。</p></div></div>
        <div className="nox-help-work">
          <nav className="nox-help-filter" aria-label="カテゴリ一覧" data-help-filter="1">
            <div className="nox-help-filter-title">カテゴリ一覧</div>
            <Link href={helpCatHrefOf(null)} scroll={false} aria-current={!searching && activeCat === null ? "true" : undefined} data-help-filter-item="all" onClick={() => onCat(null)}><span>すべて</span><span className="num">{articles.length}</span></Link>
            {groups.map((g) => <Link key={g.名前} href={helpCatHrefOf(g.名前)} scroll={false} aria-current={activeCat === g.名前 ? "true" : undefined} data-help-filter-item={g.名前} onClick={() => onCat(g.名前)}><span>{g.名前}</span><span className="num">{g.数}</span></Link>)}
          </nav>
          <div style={{ minWidth: 0 }}>
            <div className="nox-help-listhead"><b>{title}</b><small data-help-count={hits.length} data-help-qcount={searching ? qHits.length : undefined}>{searching ? `質問 ${qHits.length} 件・記事 ${hits.length} 本` : `${hits.length} 本`}</small></div>
            {searching && (
              <div data-help-qstage="1">
                <h3 className="nox-help-stage">質問<small>{qHits.length} 件</small></h3>
                {qHits.length === 0 ? <p data-help-qempty="1" style={{ fontSize: 13, color: "var(--sub)", padding: "10px 0", textAlign: "center" }}>合う質問が見つかりません</p> : (
                  <ol className="nox-help-list nox-help-qlist" data-help-qlist="1">
                    {qHits.slice(0, shownQ).map((x, i) => { const bd = helpQaBadgeOf(x.印); return (
                      <li key={x.鍵}>
                        <button type="button" onClick={() => openAnswer(x.鍵)} data-help-qrow={x.鍵}>
                          <span className="nox-help-no num" aria-hidden="true">{helpNoOf(i)}</span>
                          <span className="nox-help-list-body"><b>{x.質問}</b><small>{x.分け方}</small></span>
                          {bd && <span className="nox-help-qbadge" data-tone={bd.tone}>{bd.text}</span>}
                          <span className="nox-help-chev" aria-hidden="true">›</span>
                        </button>
                      </li>
                    ); })}
                  </ol>
                )}
                {qHits.length > shownQ && <div className="nox-help-more"><button type="button" onClick={() => setShownQ((n) => n + HELP_PAGE_SIZE)} data-help-qmore="1">さらに表示する（残り {qHits.length - shownQ} 件）</button></div>}
                <h3 className="nox-help-stage">記事<small>{hits.length} 本</small></h3>
              </div>
            )}
            {hits.length === 0 ? (
              <p data-help-empty="1" style={{ fontSize: 13, color: "var(--sub)", padding: "24px 0", textAlign: "center" }}>当てはまる記事がありません。言い方を変えて探してください。</p>
            ) : (
              <ol className="nox-help-list" data-help-list="1">
                {hits.slice(0, shown).map((a, i) => (
                  <li key={a.id}>
                    <Link href={`/help/${a.id}`} data-help-article={a.id}>
                      <span className="nox-help-no num" aria-hidden="true">{helpNoOf(i)}</span>
                      <span className="nox-help-list-body"><b>{a.問い}</b><small>{helpListSubOf(a)}</small></span>
                      <span className="nox-help-chev" aria-hidden="true">›</span>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
            {hits.length > shown && <div className="nox-help-more"><button type="button" onClick={() => setShown((n) => n + HELP_PAGE_SIZE)} data-help-more="1">さらに表示する（残り {hits.length - shown} 本）</button></div>}
          </div>
        </div>
      </section>

      {!searching && symptoms.length > 0 && (
        <section className="nox-help-sec nox-help-sym" data-help-symptoms="1">
          <div className="nox-help-sechead"><div><h2>症状から探す</h2><p>確かめる順に並んでいます。</p></div></div>
          {symptoms.map((s) => (
            <details key={s.症状}>
              <summary>{s.症状}</summary>
              <ol style={{ margin: "6px 0 0", paddingLeft: 22, fontSize: 13, lineHeight: 1.7 }}>
                {s.確かめる順.map((x, i) => (
                  <li key={i}>{x.確かめること}{x.行き先.length > 0 && <>{"　"}{x.行き先.map((id) => byId.get(id)).filter(Boolean).map((a) => <Link key={a!.id} href={`/help/${a!.id}`} style={{ marginRight: 8 }}>→ {a!.問い}</Link>)}</>}</li>
                ))}
              </ol>
            </details>
          ))}
        </section>
      )}

      <aside className="nox-help-callout" data-help-callout="1">
        <div><strong>解決しないときは</strong><p>よくあるトラブルと確かめる順をまとめています。</p></div>
        <Link href={helpCatHrefOf("困ったとき")}>よくあるトラブルを見る →</Link>
      </aside>
    </div>
  );
}
