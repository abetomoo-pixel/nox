"use client";
// ★字の便 1（Agoora 12/14・判定 6・21・調べ_補足の字 b）: 箇所ごとの［？］。その箇所の問 1 つを、その場の窓で開く（画面を離れない・入力は消えない）。
//   問の番号は nx（直に）か spot（lib/nox/help/spots.ts の表）。番号が無い箇所は［？］を出さず、children を今の ⓘ（InfoTip）で出す
//   （マニュアル用 CC の NX → 箇所の表が出るまでの間・表が無くても落ちない）。答えは軽い一覧（/help/qa-list）で番号から塊を引き、その塊だけを読む（help-session.ts）。
//   答えの窓：質問 → 短い答え → 開く画面（別のタブ）→ 確認すること →「解決しないので問い合わせる」「すべての記事を見る」（店の端末では 2 つとも出さない＝判定 6）。
//   店の端末＝/kiosk の下か、本人セッション（(manage) の殻の data-kiosk-person="1"）。
import { useCallback, useEffect, useState, type ReactNode } from "react";
import InfoTip, { InfoTipRow, type InfoRow } from "@/components/ui/info-tip";
import HelpWin from "@/components/nox/help/help-win";
import HelpInquiryBody from "@/components/nox/help/help-inquiry";
import { fetchHelpAnswer, fetchHelpQaList, useHelpSession, HELP_SESSION_NONE } from "@/components/nox/help/help-session";
import { helpFromParamOf, helpOpenLabelOf, helpOpenPlanOf, helpSamePathOf, type HelpQaAnswer, type HelpQaLite } from "@/lib/nox/help/qa";
import { helpSpotNxOf } from "@/lib/nox/help/spots";
import { helpSpotWordOf, HELP_SPOT_ICON_ONLY } from "@/lib/nox/help/spot-words";
import HelpIcon from "@/components/nox/help/help-icon"; // ★紙 A（相談役 12/17 15:33 の 2）: 項目のヘルプ＝金の「ⓘ＋言葉」
import { HELP_ENTRY_ALL, HELP_NEWTAB_PROPS } from "@/lib/nox/help/entry";

export const HELP_Q_LABEL = "この項目の質問を開く";
export const HELP_Q_CSS = `
.nox-helpq { display: inline-flex; align-items: center; gap: 4px; min-width: 30px; height: 30px; margin-left: 6px; vertical-align: middle; border-radius: 999px; border: 1.5px solid var(--primary, #2f7fe7); background: var(--primary-soft, rgba(47,127,231,.15)); color: var(--primary-hover, #61a7ff); font-family: inherit; font-size: 16px; font-weight: 800; line-height: 1; cursor: pointer; padding: 0 9px 0 5px; flex-shrink: 0; position: relative; white-space: nowrap; box-sizing: border-box; }
.nox-helpq.only { width: 30px; padding: 0; justify-content: center; }
.nox-helpq svg { width: 17px; height: 17px; flex-shrink: 0; color: var(--primary); } /* ★便 C の直し n（相談役 12/21）: 字は明るい青（地との明るさの比 約 4.0→約 6.4・太さ 800 は前のまま）・丸は前の青（白の「?」が見えるまま） */
.nox-helpq:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.nox-helpq::after { content: ""; position: absolute; inset: -4px; }
.nox-helpq-q { margin: 0 0 12px; font-size: 17px; font-weight: 900; line-height: 1.5; color: var(--ink); overflow-wrap: anywhere; }
.nox-helpq-a { margin: 0; font-size: 14px; line-height: 1.75; color: var(--ink); overflow-wrap: anywhere; white-space: pre-wrap; }
.nox-helpq-h { margin: 16px 0 6px; font-size: 14px; font-weight: 800; color: var(--ink); }
.nox-helpq-list { margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.75; color: var(--ink); }
.nox-helpq-steps { margin: 0; padding-left: 24px; font-size: 14px; line-height: 1.75; color: var(--ink); overflow-wrap: anywhere; display: grid; gap: 6px; }
.nox-helpq-open { white-space: normal; overflow-wrap: anywhere; max-width: 100%; box-sizing: border-box; text-align: center; height: auto; line-height: 1.5; }
.nox-helpq-msg { margin: 6px 0 0; font-size: 14px; color: var(--ink); text-align: center; }
`;

export type HelpGot = { x: HelpQaLite; a: HelpQaAnswer } | "loading" | "err";
type Got = HelpGot;

/** ★ヘルプの窓 段 1（相談役 12/14 夜）: 答えの中身（質問・短い答え・開く画面・確認すること）。箇所の［？］の窓と、画面のヘルプの窓の両方で使う（見た目は前のまま） */
//   ★夜便 2 A（相談役 12/14 夜）: 答えは qa の「答え」の行を 1 行ずつ番号を付けて縦に（行が 1 つの時は 1 段）。here（今いる画面の道）と開く画面が同じ道の時は「この画面を開く」を出さない。
//   noQ＝質問の文を出さない（画面のヘルプの窓は見出しが選んだ字＝2 段にしない）。
//   ★相談役 12/15: noOpen＝「開く画面」のボタンを出さない（店の端末と本人セッション＝端末の役では開けない画面を別のタブで開く形になるため・問い合わせとすべての記事と同じ扱い）。
export function HelpAnswerBody({ got, plan, here = null, noQ = false, noOpen = false }: { got: HelpGot; plan: ReturnType<typeof helpOpenPlanOf> | null; here?: string | null; noQ?: boolean; noOpen?: boolean }) {
  const ok = got !== "loading" && got !== "err" ? got : null;
  return (
    <>
      {got === "loading" && <p className="nox-helpq-msg" data-help-q-loading="1">答えを読んでいます…</p>}
      {got === "err" && <p className="nox-helpq-msg" data-help-q-err="1">答えを読めませんでした</p>}
      {ok && (
        <>
          {!noQ && <p className="nox-helpq-q">{ok.x.質問}</p>}
          {ok.a.答えの行 && ok.a.答えの行.length > 1
            ? <ol className="nox-helpq-steps" data-help-q-text="1" data-help-q-steps={ok.a.答えの行.length}>{ok.a.答えの行.map((l, i) => <li key={i}>{l}</li>)}</ol>
            : ok.a.短い答え && <p className="nox-helpq-a" data-help-q-text="1">{ok.a.短い答え}</p>}
          {ok.a.画面 && plan && !noOpen && plan.kind !== "deny" && !helpSamePathOf(ok.a.画面.path, here) && (
            <div className="nox-help-rd-center" data-help-q-screen={ok.a.画面.path}><a className="nox-help-rd-btn nox-helpq-open" href={plan.href} {...HELP_NEWTAB_PROPS}>{helpOpenLabelOf(ok.x.印)}（{ok.a.画面.名前}・別のタブ）</a></div>
          )}
          {ok.a.確認すること.length > 0 && (<><p className="nox-helpq-h">うまくいかないときに確認すること</p><ul className="nox-helpq-list" data-help-q-checks="1">{ok.a.確認すること.map((c) => <li key={c}>{c}</li>)}</ul></>)}
        </>
      )}
    </>
  );
}

/** 店の端末か（/kiosk の下・本人セッション） */
export function helpKioskOf(el: Element | null): boolean {
  if (typeof window === "undefined") return false;
  return window.location.pathname.startsWith("/kiosk") || !!el?.closest('[data-kiosk-person="1"]');
}

export default function HelpQ({ nx, spot, children, label = HELP_Q_LABEL, onlyIfReady = false, word: wordIn = null, note = null, row = null }: { /** ★言葉の便: 番号の無い［？］を「行の下に開く」形で出す */ row?: InfoRow | null; nx?: string; spot?: string; children?: ReactNode; label?: string; onlyIfReady?: boolean; word?: string | null; note?: ReactNode }) { // ★便 A の j（相談役 12/19 14:38）: note＝その画面だけの添え書き（答えの窓の頭に出す・問いの本文は変えない） // ★見やすさ 1 の後半（e(7c)）: word＝番号が無い時の ⓘ の横の字（「説明」など）
  const no = nx ?? helpSpotNxOf(spot);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"answer" | "inquiry">("answer");
  const [got, setGot] = useState<Got>("loading");
  const [kiosk, setKiosk] = useState(false);
  const [session, loadSession] = useHelpSession();
  const close = useCallback(() => { setOpen(false); setView("answer"); }, []);
  // ★門 17（相談役 12/15・319）: onlyIfReady＝答えが qa に入って読める時だけ［？］を出す（本文が後から入る題に使う）
  const [ready, setReady] = useState(!onlyIfReady);
  useEffect(() => {
    if (!onlyIfReady || !no) return;
    let alive = true;
    fetchHelpQaList().then(async (list) => { const x = list?.find((q) => q.番号 === no) ?? null; const a = x ? await fetchHelpAnswer(x) : null; if (alive && x && a) setReady(true); });
    return () => { alive = false; };
  }, [onlyIfReady, no]);
  const word = wordIn ?? helpSpotWordOf(spot) ?? (spot && HELP_SPOT_ICON_ONLY.has(spot) ? null : "説明"); // ★便 C の n（12/19 16:00）: ⓘ だけの丸をやめて「？ 説明」＝言葉の表に無い鍵は「説明」（字の入らない 2 つの鍵だけ丸のまま）
  if (!no) return children ? <><style dangerouslySetInnerHTML={{ __html: HELP_Q_CSS }} />{row ? <InfoTipRow word={word ?? "説明"} label={label === HELP_Q_LABEL ? word ?? "説明" : label} row={row}>{children}</InfoTipRow> : <InfoTip gold word={word}>{children}</InfoTip>}</> : null;
  if (!ready) return null;
  const start = (el: Element) => {
    setKiosk(helpKioskOf(el)); setView("answer"); setOpen(true); setGot("loading"); loadSession();
    fetchHelpQaList().then(async (list) => {
      const x = list?.find((q) => q.番号 === no) ?? null;
      const a = x ? await fetchHelpAnswer(x) : null;
      setGot(x && a ? { x, a } : "err");
    });
  };
  const sess = session ?? HELP_SESSION_NONE;
  const here = typeof window !== "undefined" ? helpFromParamOf(window.location.pathname + window.location.search) ?? helpFromParamOf(window.location.pathname) : null;
  const ok = got !== "loading" && got !== "err" ? got : null;
  const plan = ok ? helpOpenPlanOf(ok.a.画面, sess) : null;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: HELP_Q_CSS }} />
      <button type="button" className={word ? "nox-helpq" : "nox-helpq only"} aria-label={label} title={label} aria-haspopup="dialog" onClick={(e) => { e.preventDefault(); e.stopPropagation(); start(e.currentTarget); }} data-help-q={no} data-help-word={word ?? ""}><HelpIcon />{word}</button>
      {open && (
        <HelpWin kind={view === "answer" ? "q-answer" : "q-inquiry"} title={view === "answer" ? "質問の答え" : "問い合わせる"} onClose={close} onBack={view === "inquiry" ? () => setView("answer") : null}>
          {view === "inquiry" ? (
            <HelpInquiryBody session={session} x={ok ? ok.x : null} from={here} kiosk={kiosk} />
          ) : (
            <div data-help-q-answer={no}>
              {note ? <p className="nox-helpq-a" data-help-q-note="1" style={{ margin: "0 0 12px" }}>{note}</p> : null}
              <HelpAnswerBody got={got} plan={plan} here={typeof window !== "undefined" ? window.location.pathname : null} noOpen={kiosk} />
              {!kiosk && (
                <div className="nox-help-rd-foot" data-help-q-foot="1">
                  <button type="button" className="nox-help-rd-btn" onClick={() => setView("inquiry")} data-help-q-inquiry="1">解決しないので問い合わせる</button>
                  {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 別のタブで開く（決め）＝読み直す移動 */}
                  <a className="nox-help-rd-btn" href="/help" {...HELP_NEWTAB_PROPS} data-help-q-all="1">{HELP_ENTRY_ALL}</a>
                </div>
              )}
            </div>
          )}
        </HelpWin>
      )}
    </>
  );
}
