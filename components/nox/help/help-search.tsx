"use client";
// ★ヘルプの探す欄（相談役 12/11 14:00・14:05・14:20・14:25・14:35・14:55・下書き・門 6）: 入力補助・検索の窓・答えの窓・問い合わせの窓（「1 問 1 答」の qa＝lib/nox/help/qa.ts）。
//   入力補助：1 字目から、打つのが止まって 150ms で、合う質問を最大 8 本（質問の文と分け方）＋一番下に「『字』で検索する」。↑↓・Enter（選んでいない時は検索）・Esc・欄の外。
//   検索の窓：「近い質問の答え」→ 上から 3 問（質問・短い答えの頭 2 行・「答えを開く」）→「すべての結果を見る（N 件・質問の数）」（結果の一覧の「質問」と「記事」の 2 段へ）→「問い合わせる」。
//   答えの窓：「質問の答え」→ 質問 → 札（分け方・対象・印）→ 短い答え → 開く画面と「この画面を開く」→ 確認すること → 元の記事 → 近い質問 →「この質問の場所をコピー」「解決しないので問い合わせる」。
//   問い合わせの窓：「‹ 戻る」・受付・LINE（定数が空の時は欄ごと出さない）・問い合わせの文の下書き・「文をコピーする」「この内容で送る」（今の「運営への問い合わせ」の道）。
//   ★14:55: 配るのは探す字だけの軽い一覧（qa.ts の HelpQaLite）・答えは窓を開いた時に読む（help-session.ts の fetchHelpAnswer）・N は質問の数・「この機能はありません」の開くボタンは「代わりの画面を開く」。
//   窓は dialog（aria-modal）・× ・Esc・窓の外で閉じて探す欄へ戻る（字は残す）・開いている間は後ろを動かさない・Tab は窓の中。通信は help-session.ts だけ（このファイルは持たない）。
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HELP_RESULT_TOP, HELP_SUGGEST_DELAY_MS, HELP_SUGGEST_MAX } from "@/lib/nox/help/lite";
import { HELP_INQUIRY_NOTE, HELP_SUPPORT, helpFromOf, helpInquiryDraftOf, helpInquirySendOf, helpLineOf, helpOpenLabelOf, helpOpenPlanOf, helpQaBadgeOf, helpQaLinkOf, helpQaSearchOf, helpQaSuggestOf, type HelpQaAnswer, type HelpQaLite } from "@/lib/nox/help/qa";
import { fetchHelpAnswer, fetchHelpQaList, sendHelpInquiry, useHelpSession, HELP_SESSION_NONE } from "@/components/nox/help/help-session";

export const HELP_SEARCH_CSS = `
.nox-help-sgwrap { position: relative; max-width: 760px; }
.nox-help-search { display: flex; align-items: center; gap: 10px; background: #f8f9fb; border: 2px solid transparent; border-radius: 10px; padding: 5px 5px 5px 14px; box-sizing: border-box; scroll-margin-top: 80px; }
.nox-help-search:focus-within { border-color: var(--primary); }
.nox-help-search-icon { color: #697384; font-size: 18px; flex-shrink: 0; }
.nox-help-search input { flex: 1; min-width: 0; background: transparent; border: 0; outline: 0; color: #20252b; font-size: 15px; padding: 9px 0; }
.nox-help-search input::placeholder { color: #6b7480; }
.nox-help-search input::-webkit-search-cancel-button { display: none; }
.nox-help-search button { background: var(--primary-fill); border: 1px solid var(--primary-fill); border-radius: 7px; padding: 11px 18px; color: #fff; font-weight: 800; font-size: 14px; white-space: nowrap; cursor: pointer; }
.nox-help-sg { position: absolute; top: calc(100% + 6px); left: 0; right: 0; z-index: 40; margin: 0; padding: 4px 0; list-style: none; background: #fff; border: 1px solid #d5dae1; border-radius: 10px; box-shadow: 0 14px 34px rgba(0,0,0,.45); max-height: min(60vh, 460px); overflow-y: auto; box-sizing: border-box; }
.nox-help-sg li { padding: 9px 14px; cursor: pointer; color: #1d2228; }
.nox-help-sg li[aria-selected="true"] { background: #e6eefb; }
.nox-help-sg b { display: block; font-size: 14px; font-weight: 700; line-height: 1.5; overflow-wrap: anywhere; }
.nox-help-sg small { display: block; font-size: 11.5px; color: #545d69; margin-top: 1px; }
.nox-help-sg-none { color: #545d69 !important; font-size: 13px; cursor: default !important; }
.nox-help-sg-go { border-top: 1px solid #e3e7ec; color: #1856b8 !important; font-weight: 800; font-size: 13.5px; overflow-wrap: anywhere; }
.nox-help-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.nox-help-rd-scrim { position: fixed; inset: 0; z-index: 90; background: rgba(0,0,0,.68); display: flex; align-items: flex-start; justify-content: center; padding: 64px 16px 24px; overflow-y: auto; box-sizing: border-box; }
.nox-help-rd { width: min(640px, 100%); background: #141414; border: 1px solid var(--line); border-radius: 14px; padding: 18px 22px 20px; box-sizing: border-box; box-shadow: 0 24px 60px rgba(0,0,0,.6); }
.nox-help-rd-head { display: flex; align-items: center; gap: 10px; padding-bottom: 12px; margin-bottom: 14px; border-bottom: 1px solid var(--line); }
.nox-help-rd-head h2 { margin: 0; font-size: 17px; font-weight: 900; flex: 1; min-width: 0; }
.nox-help-rd-back { border: 0; background: transparent; color: var(--primary-hover); font-weight: 800; font-size: 13.5px; padding: 6px 4px; white-space: nowrap; cursor: pointer; }
.nox-help-rd-x { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--ink); font-size: 20px; line-height: 1; cursor: pointer; flex-shrink: 0; }
.nox-help-rd-q { margin: 0 0 12px; font-size: 13.5px; color: var(--sub); overflow-wrap: anywhere; }
.nox-help-rd-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
.nox-help-rd-card { padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255,255,255,.05); }
.nox-help-rd-card b { display: block; font-size: 15px; line-height: 1.55; overflow-wrap: anywhere; }
.nox-help-rd-card p { margin: 4px 0 0; font-size: 12.5px; line-height: 1.6; color: var(--sub); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.nox-help-rd-center { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 12px; }
.nox-help-rd-btn { display: inline-block; padding: 9px 20px; border: 1px solid var(--primary); border-radius: 7px; background: transparent; font-weight: 800; font-size: 13px; text-decoration: none; white-space: nowrap; color: var(--primary-hover) !important; cursor: pointer; }
.nox-help-rd-fill { display: inline-block; padding: 11px 22px; border: 1px solid var(--primary-fill); border-radius: 8px; background: var(--primary-fill); color: #fff !important; font-weight: 800; font-size: 14px; white-space: nowrap; cursor: pointer; text-decoration: none; }
.nox-help-rd-none { margin: 6px 0 12px; font-size: 14px; text-align: center; }
.nox-help-rd-tags { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.nox-help-rd-tags button { border: 1px solid var(--line); background: rgba(255,255,255,.05); color: var(--ink); border-radius: 999px; padding: 5px 13px; font-size: 12.5px; white-space: nowrap; cursor: pointer; }
.nox-help-rd-foot { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line); }
.nox-help-rd-question { margin: 0 0 10px; font-size: 18px; font-weight: 900; line-height: 1.5; overflow-wrap: anywhere; }
.nox-help-rd-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; }
.nox-help-rd-chips span { font-size: 11.5px; padding: 2px 9px; border-radius: 999px; border: 1px solid var(--line); color: var(--sub); white-space: nowrap; }
.nox-help-rd-badge { display: inline-block; font-size: 11.5px; font-weight: 800; padding: 2px 9px; border-radius: 999px; border: 1px solid; white-space: nowrap; flex-shrink: 0; }
.nox-help-rd-badge[data-tone="ok"] { border-color: var(--ok); color: var(--ok); background: var(--success-soft); }
.nox-help-rd-badge[data-tone="none"] { border-color: #8a8f96; color: #c9cdd2; background: rgba(255,255,255,.06); }
.nox-help-rd-answer { margin: 0; padding: 12px 14px; border-left: 4px solid var(--primary); border-radius: 6px; background: var(--primary-soft); font-size: 14px; line-height: 1.75; overflow-wrap: anywhere; }
.nox-help-rd-sec { margin-top: 18px; }
.nox-help-rd-sec h3 { margin: 0 0 8px; font-size: 13.5px; font-weight: 800; color: var(--sub); }
.nox-help-rd-screen { padding: 12px 14px; border: 1px solid var(--line); border-radius: 9px; }
.nox-help-rd-screen b { display: block; font-size: 14px; overflow-wrap: anywhere; }
.nox-help-rd-deny { margin: 10px 0 0; text-align: center; font-size: 12.5px; color: var(--sub); }
.nox-help-rd-checks { margin: 0; padding-left: 20px; font-size: 13.5px; line-height: 1.75; }
.nox-help-rd-guide { display: inline-block; margin-top: 16px; font-size: 13.5px; font-weight: 700; overflow-wrap: anywhere; color: var(--primary-hover) !important; }
.nox-help-rd-near { list-style: none; margin: 0; padding: 0; border: 1px solid var(--line); border-radius: 9px; overflow: hidden; }
.nox-help-rd-near li + li { border-top: 1px solid var(--line); }
.nox-help-rd-near button { display: flex; width: 100%; align-items: center; gap: 10px; padding: 11px 14px; border: 0; background: transparent; color: var(--ink); font-size: 13.5px; text-align: left; cursor: pointer; }
.nox-help-rd-near button span:first-child { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.nox-help-rd-near button span:last-child { color: var(--primary-hover); font-size: 18px; }
.nox-help-rd-meta { margin: 0 0 12px; font-size: 12.5px; color: var(--sub); }
.nox-help-rd-line { margin-bottom: 14px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 9px; }
.nox-help-rd-line b { display: block; font-size: 13.5px; }
.nox-help-rd-line p { margin: 4px 0 0; font-size: 12.5px; color: var(--sub); }
.nox-help-rd-label { display: block; font-size: 13px; font-weight: 800; margin-bottom: 6px; }
.nox-help-rd-note { margin: 10px 0 0; font-size: 12.5px; line-height: 1.6; color: var(--sub); text-align: center; }
.nox-help-rd-loading { margin: 6px 0 0; font-size: 13px; color: var(--sub); text-align: center; }
.nox-help-rd-status { margin: 10px 0 0; font-size: 13px; text-align: center; min-height: 1em; }
@media (max-width: 760px) {
  .nox-help-search { gap: 6px; padding: 4px 4px 4px 10px; }
  .nox-help-search input { font-size: 14px; }
  .nox-help-search button { padding: 10px 12px; font-size: 13px; }
  .nox-help-sg li { padding: 9px 12px; }
  .nox-help-rd-scrim { padding: 56px 8px 16px; }
  .nox-help-rd { padding: 14px 14px 16px; border-radius: 12px; }
  .nox-help-rd-card { padding: 12px; }
  .nox-help-rd-question { font-size: 16.5px; }
}
`;

/** 印の札（確認済み＝緑・この機能はありません＝灰・ほかの印と印なしは出さない＝14:35 の決め 2・判定は qa.ts の helpQaBadgeOf） */
function Badge({ m }: { m: HelpQaLite["印"] }) {
  const b = helpQaBadgeOf(m);
  return b ? <span className="nox-help-rd-badge" data-tone={b.tone} data-help-badge={b.tone}>{b.text}</span> : null;
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([disabled]), [tabindex]:not([tabindex="-1"])';
type View = { kind: "search"; q: string } | { kind: "answer"; x: HelpQaLite; back: View | null } | { kind: "inquiry"; x: HelpQaLite | null; back: View | null };
/** 読んだ答え（読んでいる途中は無い・読めなかった時は "err"） */
type Got = Map<string, HelpQaAnswer | "err">;

export type HelpSearchProps = {
  /** 探す字だけの軽い一覧（qa と記事を 1 問にした物・qa が先）＝答えは窓を開いた時に読む（14:55 の決め 1） */
  qa: HelpQaLite[];
  value: string;
  onValue: (v: string) => void;
  /** 「すべての結果を見る」＝窓を閉じた後に呼ぶ（トップ＝結果の一覧の「質問」と「記事」の 2 段へ・記事＝/help?q= へ） */
  onAll: (q: string) => void;
  /** 0 問の検索の窓に出す札（よく検索される 5 語＝札の字と探す語） */
  popular: readonly { label: string; q: string }[];
  /** 外から開く答え（/help?q=NX-0001・結果の一覧の「質問」の段の行）。n は開き直すための数 */
  openKey?: { key: string; n: number } | null;
  /** 一覧がまだ届いていない（記事のページ＝触れた時に読む）。届くまで入力補助は「読んでいます…」 */
  waiting?: boolean;
  /** 欄に初めて触れた時（記事のページが一覧を読む） */
  onTouch?: () => void;
};

export default function HelpSearch({ qa, value, onValue, onAll, popular, openKey = null, waiting = false, onTouch }: HelpSearchProps) {
  const uid = useId().replace(/:/g, "");
  const listId = `nox-help-sg-${uid}`; const titleId = `nox-help-rd-${uid}`;
  const wrapRef = useRef<HTMLDivElement>(null); const inputRef = useRef<HTMLInputElement>(null); const dlgRef = useRef<HTMLDivElement>(null);
  const [dq, setDq] = useState(value);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [view, setView] = useState<View | null>(null);
  const [session, loadSession] = useHelpSession();
  const [got, setGot] = useState<Got>(() => new Map());
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState("");
  const [sending, setSending] = useState(false);
  const byKey = useMemo(() => new Map(qa.map((x) => [x.鍵, x])), [qa]);

  useEffect(() => { const t = setTimeout(() => setDq(value), HELP_SUGGEST_DELAY_MS); return () => clearTimeout(t); }, [value]);
  const sugg = useMemo(() => helpQaSuggestOf(qa, dq, HELP_SUGGEST_MAX), [qa, dq]);
  const word = dq.trim();
  const shown = open && word !== "" && view === null;
  const goIdx = sugg.length; // 一番下の「『字』で検索する」の行
  useEffect(() => { setActive(-1); }, [dq]);

  useEffect(() => {
    if (!shown) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [shown]);

  /** 答えを読む（窓を開いた時だけ・読んだ物は使い回す） */
  const need = useCallback((xs: HelpQaLite[]) => {
    for (const x of xs) fetchHelpAnswer(x).then((a) => setGot((m) => (m.get(x.鍵) === (a ?? "err") ? m : new Map(m).set(x.鍵, a ?? "err"))));
  }, []);
  const show = useCallback((v: View) => {
    setOpen(false); setActive(-1); setStatus(""); setView(v);
    if (v.kind === "search") need(helpQaSearchOf(qa, v.q).slice(0, HELP_RESULT_TOP));
    else { loadSession(); if (v.x) need([v.x]); }
  }, [loadSession, need, qa]);
  const closeAll = useCallback(() => { setView(null); setStatus(""); requestAnimationFrame(() => inputRef.current?.focus()); }, []);
  const openSearch = (q: string) => { if (q.trim()) show({ kind: "search", q: q.trim() }); };
  const openInquiry = (x: HelpQaLite | null, back: View | null) => {
    setDraft(helpInquiryDraftOf(x, session?.role ?? null, typeof document !== "undefined" ? helpFromOf(document.referrer, window.location.origin) : null));
    show({ kind: "inquiry", x, back });
  };
  // 役が後から分かったら、まだ触っていない下書きの「立場」を合わせる
  useEffect(() => { if (view?.kind === "inquiry" && session && /立場：（ログインしていません）/.test(draft)) setDraft(helpInquiryDraftOf(view.x, session.role, helpFromOf(document.referrer, window.location.origin))); }, [session, view, draft]);
  // /help?q=NX-0001・結果の一覧の「質問」の段の行
  useEffect(() => { if (openKey) { const x = byKey.get(openKey.key); if (x) show({ kind: "answer", x, back: null }); } }, [openKey, byKey, show]);

  useEffect(() => {
    if (view === null) return;
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    dlgRef.current?.querySelector<HTMLElement>(".nox-help-rd-x")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); closeAll(); return; }
      if (e.key !== "Tab" || !dlgRef.current) return;
      const els = [...dlgRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)]; if (els.length === 0) return;
      const i = els.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); els[els.length - 1].focus(); } else if (!e.shiftKey && i === els.length - 1) { e.preventDefault(); els[0].focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [view, closeAll]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!value.trim()) return;
      e.preventDefault(); setOpen(true); setDq(value);
      const n = goIdx + 1; setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
    } else if (e.key === "Enter" && shown && active >= 0 && active < goIdx) {
      e.preventDefault(); show({ kind: "answer", x: sugg[active], back: null });
    } else if (e.key === "Escape" && shown) {
      e.preventDefault(); setOpen(false); setActive(-1);
    }
  };
  const optId = (i: number) => `${listId}-${i}`;
  const copy = async (text: string, done: string) => {
    try { await navigator.clipboard.writeText(text); setStatus(done); } catch { setStatus("コピーできませんでした。字を選んでコピーしてください。"); }
  };

  const sess = session ?? HELP_SESSION_NONE;
  const head = (title: string, back: View | null, backKey: string) => (
    <div className="nox-help-rd-head">{back && <button type="button" className="nox-help-rd-back" onClick={() => show(back)} {...{ [backKey]: "1" }}>‹ 戻る</button>}<h2 id={titleId}>{title}</h2><button type="button" className="nox-help-rd-x" aria-label="閉じる" onClick={closeAll} data-help-result-close="1">×</button></div>
  );
  const body = (() => {
    if (!view) return null;
    if (view.kind === "search") {
      const hits = helpQaSearchOf(qa, view.q);
      return (
        <>
          {head("近い質問の答え", null, "")}
          <p className="nox-help-rd-q" data-help-result-q={view.q}>『{view.q}』</p>
          {hits.length > 0 ? (
            <ol className="nox-help-rd-list" data-help-result-list="1">
              {hits.slice(0, HELP_RESULT_TOP).map((x) => { const a = got.get(x.鍵); const sum = a && a !== "err" ? a.短い答え : ""; return (
                <li key={x.鍵} className="nox-help-rd-card" data-help-result-item={x.鍵}>
                  <b>{x.質問}</b>{sum ? <p data-help-result-summary="1">{sum}</p> : <p data-help-result-cat="1">{x.分け方}</p>}
                  <div className="nox-help-rd-center"><button type="button" className="nox-help-rd-btn" onClick={() => show({ kind: "answer", x, back: view })} data-help-result-open="1">答えを開く</button></div>
                </li>
              ); })}
            </ol>
          ) : (
            <div data-help-result-none="1">
              <p className="nox-help-rd-none">合う質問が見つかりません</p>
              <div className="nox-help-rd-tags">{popular.map((w) => <button key={w.label} type="button" onClick={() => { onValue(w.q); setDq(w.q); show({ kind: "search", q: w.q }); }} data-help-result-tag={w.label}>{w.label}</button>)}</div>
            </div>
          )}
          {hits.length > 0 && <div className="nox-help-rd-center" style={{ marginTop: 16 }}><button type="button" className="nox-help-rd-fill" onClick={() => { const q = view.q; setView(null); requestAnimationFrame(() => onAll(q)); }} data-help-result-all={hits.length}>すべての結果を見る（{hits.length} 件）</button></div>}
          <div className="nox-help-rd-foot"><button type="button" className="nox-help-rd-btn" onClick={() => openInquiry(null, view)} data-help-result-contact="1">問い合わせる</button></div>
        </>
      );
    }
    if (view.kind === "answer") {
      const x = view.x; const a = got.get(x.鍵); const link = typeof window !== "undefined" ? helpQaLinkOf(window.location.origin, x) : null;
      const ans = a && a !== "err" ? a : null; const plan = ans ? helpOpenPlanOf(ans.画面, sess) : null;
      return (
        <>
          {head("質問の答え", view.back, "data-help-answer-back")}
          <p className="nox-help-rd-question" data-help-answer={x.鍵}>{x.質問}</p>
          <div className="nox-help-rd-chips" data-help-answer-chips="1"><span>{x.分け方}</span>{ans && ans.対象.length > 0 && <span>対象：{ans.対象.join("・")}</span>}<Badge m={x.印} /></div>
          {!a && <p className="nox-help-rd-loading" data-help-answer-loading="1">答えを読んでいます…</p>}
          {a === "err" && <p className="nox-help-rd-loading" data-help-answer-err="1">答えを読めませんでした。少し待ってから開き直してください。</p>}
          {ans && ans.短い答え && <p className="nox-help-rd-answer" data-help-answer-text="1">{ans.短い答え}</p>}
          {ans?.画面 && plan && (
            <section className="nox-help-rd-sec" data-help-answer-screen={ans.画面.path}>
              <h3>開く画面</h3>
              <div className="nox-help-rd-screen"><b>{ans.画面.名前}</b>
                {plan.kind === "deny" ? <p className="nox-help-rd-deny" data-help-answer-deny="1">{plan.text}</p>
                  : <div className="nox-help-rd-center"><a className="nox-help-rd-fill" href={plan.href} data-help-answer-open={plan.kind}>{helpOpenLabelOf(x.印)}</a></div>}
              </div>
            </section>
          )}
          {ans && ans.確認すること.length > 0 && (
            <section className="nox-help-rd-sec" data-help-answer-checks="1"><h3>うまくいかないときに確認すること</h3><ul className="nox-help-rd-checks">{ans.確認すること.map((c) => <li key={c}>{c}</li>)}</ul></section>
          )}
          {ans?.記事 && <Link className="nox-help-rd-guide" href={`/help/${ans.記事.id}`} onClick={() => setView(null)} data-help-answer-guide={ans.記事.id}>操作ガイド『{ans.記事.題}』を開く ›</Link>}
          {ans && ans.近い質問.length > 0 && (
            <section className="nox-help-rd-sec" data-help-answer-near="1"><h3>近い質問</h3>
              <ul className="nox-help-rd-near">{ans.近い質問.map((n) => byKey.get(n)).filter((y): y is HelpQaLite => !!y).map((y) => <li key={y.鍵}><button type="button" onClick={() => show({ kind: "answer", x: y, back: view })} data-help-answer-near-item={y.鍵}><span>{y.質問}</span><Badge m={y.印} /><span aria-hidden="true">›</span></button></li>)}</ul>
            </section>
          )}
          <div className="nox-help-rd-foot">
            {link && <button type="button" className="nox-help-rd-btn" onClick={() => copy(link, "この質問の場所をコピーしました")} data-help-answer-copy={link}>この質問の場所をコピー</button>}
            <button type="button" className="nox-help-rd-btn" onClick={() => openInquiry(x, view)} data-help-answer-inquiry="1">解決しないので問い合わせる</button>
          </div>
          <p className="nox-help-rd-status" aria-live="polite">{status}</p>
        </>
      );
    }
    const can = helpInquirySendOf(sess); const line = helpLineOf();
    return (
      <>
        {head("問い合わせ", view.back, "data-help-inquiry-back")}
        <p className="nox-help-rd-meta" data-help-inquiry-hours="1">{HELP_SUPPORT.受付}</p>
        {line && (
          <div className="nox-help-rd-line" data-help-inquiry-line="1"><b>LINE で問い合わせる</b><p>LINE ID：{line.id}</p><div className="nox-help-rd-center"><a className="nox-help-rd-btn" href={line.url} target="_blank" rel="noopener noreferrer">友だち追加（別のタブ）</a></div></div>
        )}
        <label className="nox-help-rd-label" htmlFor={`${titleId}-body`}>問い合わせの文</label>
        <textarea id={`${titleId}-body`} value={draft} onChange={(e) => setDraft(e.target.value.slice(0, 2000))} rows={8} data-help-inquiry-body="1"
          style={{ width: "100%", boxSizing: "border-box", padding: "10px 12px", borderRadius: 8, border: "1px solid var(--line)", background: "rgba(255,255,255,.04)", color: "var(--ink)", fontSize: 14, lineHeight: 1.7, resize: "vertical", fontFamily: "inherit" }} />
        {can !== "ok" && <p className="nox-help-rd-note" data-help-inquiry-note={can}>{HELP_INQUIRY_NOTE[can]}{can === "login" && <> <a href="/login" data-help-inquiry-login="1">ログインする</a></>}</p>}
        <div className="nox-help-rd-center" style={{ marginTop: 14 }}>
          <button type="button" className="nox-help-rd-btn" onClick={() => copy(draft, "文をコピーしました")} data-help-inquiry-copy="1">文をコピーする</button>
          <button type="button" className="nox-help-rd-fill" disabled={can !== "ok" || sending || !draft.trim()} style={can !== "ok" ? { background: "transparent", borderColor: "var(--line)", color: "var(--sub)", cursor: "default", opacity: 1 } : undefined}
            onClick={async () => { setSending(true); const r = await sendHelpInquiry(sess, view.x, draft); setSending(false); setStatus(r.ok ? `送りました（番号 ${r.id.slice(0, 8)}）。運営の返事は要承認（🔔）に届きます。` : r.text); }} data-help-inquiry-send="1">この内容で送る</button>
        </div>
        <p className="nox-help-rd-status" aria-live="polite" data-help-inquiry-status="1">{status}</p>
      </>
    );
  })();

  return (
    <div className="nox-help-sgwrap" ref={wrapRef} data-help-suggest-wrap="1">
      <style dangerouslySetInnerHTML={{ __html: HELP_SEARCH_CSS }} />
      <form className="nox-help-search" id="search" role="search" onSubmit={(e) => { e.preventDefault(); openSearch(value); }}>
        <span className="nox-help-search-icon" aria-hidden="true">⌕</span>
        <input ref={inputRef} type="search" value={value} autoComplete="off"
          onChange={(e) => { onValue(e.target.value); setOpen(true); }} onKeyDown={onKeyDown} onFocus={onTouch}
          role="combobox" aria-expanded={shown} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={shown && active >= 0 ? optId(active) : undefined}
          placeholder="例：延長料金の変更、打刻、給与" aria-label="記事を探す" data-help-search="1" />
        <button type="submit" data-help-search-go="1">検索する</button>
      </form>
      <ul className="nox-help-sg" id={listId} role="listbox" aria-label="合う質問" hidden={!shown} data-help-suggest="1">
        {shown && waiting && <li className="nox-help-sg-none" role="option" aria-selected="false" aria-disabled="true" data-help-suggest-wait="1">読んでいます…</li>}
        {shown && !waiting && sugg.length === 0 && <li className="nox-help-sg-none" role="option" aria-selected="false" aria-disabled="true" data-help-suggest-none="1">合う質問が見つかりません</li>}
        {shown && sugg.map((x, i) => (
          <li key={x.鍵} id={optId(i)} role="option" aria-selected={active === i} data-help-suggest-item={x.鍵}
            onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => show({ kind: "answer", x, back: null })}>
            <b>{x.質問}</b><small>{x.分け方}</small>
          </li>
        ))}
        {shown && <li id={optId(goIdx)} role="option" aria-selected={active === goIdx} className="nox-help-sg-go" data-help-suggest-go="1"
          onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(goIdx)} onClick={() => openSearch(value)}>⌕ 『{word}』で検索する</li>}
      </ul>
      <p className="nox-help-sr" aria-live="polite">{shown ? (waiting ? "読んでいます" : sugg.length > 0 ? `合う質問 ${sugg.length} 件` : "合う質問が見つかりません") : ""}</p>
      {view && (
        <div className="nox-help-rd-scrim" data-help-result-scrim="1" onMouseDown={(e) => { if (e.target === e.currentTarget) closeAll(); }}>
          <div className="nox-help-rd" role="dialog" aria-modal="true" aria-labelledby={titleId} ref={dlgRef} data-help-window={view.kind}>{body}</div>
        </div>
      )}
    </div>
  );
}

/** 記事のページの上の探す欄（すべての結果＝トップの結果の一覧へ移る・同じタブ）。軽い一覧は欄に初めて触れた時に /help/qa-list から読む（記事のページの HTML に入れない） */
export function HelpArticleSearch({ popular }: { popular: readonly { label: string; q: string }[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [qa, setQa] = useState<HelpQaLite[] | null>(null);
  const touch = useCallback(() => { if (qa === null) fetchHelpQaList().then((l) => { if (l) setQa(l); }); }, [qa]);
  return (
    <div className="nox-help-asearch" data-help-article-search="1">
      <HelpSearch qa={qa ?? []} waiting={qa === null} onTouch={touch} value={value} onValue={setValue} popular={popular} onAll={(q) => router.push(`/help?q=${encodeURIComponent(q)}#articles`)} />
    </div>
  );
}
