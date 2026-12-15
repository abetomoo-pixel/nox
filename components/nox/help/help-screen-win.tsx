"use client";
// ★ヘルプの窓 段 1（相談役 12/14 夜・当てる形_ヘルプの窓_段1_1214.md 2-2）: 画面のヘルプの窓。見出しの横のボタン（help-screen-btn.tsx）が開く。
//   list（その画面の困りごとを 5 つまで選ぶ）→ answer（答え）→「解決した」→ done ／「解決しないので問い合わせる」→ inquiry。
//   list から直に問い合わせへも行ける（「どれにも当たらない時は問い合わせる」）。戻るは積む形（lib/nox/help/screen-win.ts）。
//   枠は HelpWin（下の画面の入力は残る・760 以下は下からのシート）。答えの中身は箇所の［？］の窓と同じ（HelpAnswerBody）。
//   記録は lib/nox/help/events.ts（旗が false の間は送らない・失敗は捨てる）。AI の段は無い（段 3）。
import { useCallback, useEffect, useRef, useState } from "react";
import HelpWin from "@/components/nox/help/help-win";
import HelpInquiryBody from "@/components/nox/help/help-inquiry";
import { HelpAnswerBody, HELP_Q_CSS, type HelpGot } from "@/components/nox/help/help-q";
import { fetchHelpAnswer, fetchHelpQaList, useHelpSession, HELP_SESSION_NONE } from "@/components/nox/help/help-session";
import { helpOpenPlanOf } from "@/lib/nox/help/qa";
import type { HelpPick } from "@/lib/nox/help/entry";
import { helpWinStartOf, helpWinBackOf, HELP_WIN_CLOSE, HELP_WIN_DONE_TEXT, HELP_WIN_NONE, HELP_WIN_NOT_SOLVED, HELP_WIN_SOLVED, HELP_WIN_RETRY, HELP_WIN_INQUIRY, helpWinFootOf, helpWinFootEventOf, type HelpWinFootBtn, helpPickLineOf, helpWinNextOf, helpWinStepOf, helpWinTitleOf, type HelpWinAct } from "@/lib/nox/help/screen-win";
import { logHelpEvent as logHelpEvent0, newHelpSessionKey } from "@/lib/nox/help/events";

export const HELP_SCREEN_WIN_CSS = `
.nox-help-pick-list { list-style: none; margin: 4px 0 0; padding: 0; display: grid; gap: 10px; }
.nox-help-pick { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 52px; padding: 12px 16px; border-radius: 10px;
  border: 1.5px solid var(--line); background: rgba(255,255,255,.04); color: var(--ink); font-size: 15px; font-weight: 800; text-align: left; cursor: pointer; box-sizing: border-box; }
.nox-help-pick:hover { border-color: var(--gold, #e7c574); }
.nox-help-pick:focus-visible { outline: 2px solid var(--gold, #e7c574); outline-offset: 2px; }
.nox-help-pick .chev { color: var(--gold, #e7c574); font-size: 18px; flex-shrink: 0; }
.nox-help-win-foot2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 18px; }
.nox-help-win-foot2 button { min-height: 46px; }
@media (max-width: 760px) { .nox-help-win-foot2 { grid-template-columns: 1fr; } }
.nox-help-win-done { margin: 18px 0 8px; font-size: 15px; color: var(--ink); text-align: center; }
`;

export default function HelpScreenWin({ menu, from, picks, anon = false, onClose }: { menu: string; from: string; picks: HelpPick[]; /** ★段 2 の決め 2: ログインの前（/login）＝記録を書かない */ anon?: boolean; onClose: () => void }) {
  const [st, setSt] = useState(() => helpWinStartOf(picks)); // ★段 2 の決め 3: 1 つだけの画面は答えから
  const logHelpEvent: typeof logHelpEvent0 = (...a) => { if (!anon) logHelpEvent0(...a); };
  const [got, setGot] = useState<HelpGot>("loading");
  const [session, loadSession] = useHelpSession();
  const key = useRef(newHelpSessionKey());
  const step = helpWinStepOf(st);
  useEffect(() => {
    loadSession(); logHelpEvent(key.current, from, "open");
    const s0 = helpWinStartOf(picks); if (s0.pick) { logHelpEvent(key.current, from, "pick", s0.pick); load(s0.pick); } // ★段 2: 1 つだけの画面は開いた時に答えを読む
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 開いた時に 1 回だけ
  }, []);
  const act = useCallback((a: HelpWinAct) => setSt((s) => helpWinNextOf(s, a)), []);
  const load = (no: string) => {
    setGot("loading");
    fetchHelpQaList().then(async (list) => {
      const x = list?.find((q) => q.番号 === no) ?? null;
      const a = x ? await fetchHelpAnswer(x).catch(() => null) : null;
      if (x && a) setGot({ x, a }); else { setGot("err"); logHelpEvent(key.current, from, "answer_err", no); } // ★夜便 4: 読めなかった印
    }).catch(() => { setGot("err"); logHelpEvent(key.current, from, "answer_err", no); });
  };
  const pick = (no: string) => { act({ t: "pick", no }); logHelpEvent(key.current, from, "pick", no); load(no); };
  const close = () => { logHelpEvent(key.current, from, "close", st.pick); onClose(); };
  const sess = session ?? HELP_SESSION_NONE;
  const ok = got !== "loading" && got !== "err" ? got : null;
  const gs: "loading" | "err" | "ok" = got === "loading" ? "loading" : got === "err" ? "err" : "ok";
  const plan = ok ? helpOpenPlanOf(ok.a.画面, sess) : null;
  const picked = picks.find((p) => p.問 === st.pick) ?? null;
  return (
    <HelpWin kind={"screen-" + step} title={helpWinTitleOf(step, menu, picked?.字 ?? null)} onClose={close} onBack={helpWinBackOf(st) ? () => act({ t: "back" }) : null}>
      <style dangerouslySetInnerHTML={{ __html: HELP_Q_CSS + HELP_SCREEN_WIN_CSS }} />
      {step === "list" && (
        <div data-help-screen-win-list={picks.length}>
          <ul className="nox-help-pick-list">
            {picks.map((p) => (
              <li key={p.問}><button type="button" className="nox-help-pick" onClick={() => pick(p.問)} data-help-pick={p.問}><span>{p.字}</span><span className="chev" aria-hidden="true">›</span></button></li>
            ))}
          </ul>
          <div className="nox-help-rd-center" style={{ marginTop: 18 }}>
            <button type="button" className="nox-help-rd-btn" onClick={() => { act({ t: "inquiry" }); logHelpEvent(key.current, from, "inquiry_open"); }} data-help-screen-win-none="1">{HELP_WIN_NONE}</button>
          </div>
        </div>
      )}
      {step === "answer" && (
        <div data-help-screen-win-answer={st.pick ?? ""}>
          <HelpAnswerBody got={got} plan={plan} here={from} noQ />
          <div className="nox-help-win-foot2" data-help-screen-win-foot="1">
            {/* ★夜便 4（相談役 12/14 夜）: 読めなかった時は「解決した」を出さず・記録にも書かない＝もう一度読む と 問い合わせる だけ */}
            {helpWinFootOf(gs).map((b: HelpWinFootBtn) => {
              const ev = helpWinFootEventOf(b, gs);
              const on = () => { if (b === "retry") { if (st.pick) load(st.pick); return; } act({ t: b === "solved" ? "solved" : "inquiry" }); if (ev) logHelpEvent(key.current, from, ev, st.pick); };
              return <button key={b} type="button" className={b === "solved" || b === "retry" ? "nox-help-rd-fill" : "nox-help-rd-btn"} onClick={on} {...{ ["data-help-screen-win-" + b]: "1" }}>{b === "solved" ? HELP_WIN_SOLVED : b === "notsolved" ? HELP_WIN_NOT_SOLVED : b === "retry" ? HELP_WIN_RETRY : HELP_WIN_INQUIRY}</button>;
            })}
          </div>
        </div>
      )}
      {step === "inquiry" && (
        <HelpInquiryBody session={session} x={ok ? ok.x : null} from={from} pick={helpPickLineOf(picked)} onSent={() => logHelpEvent(key.current, from, "inquiry_sent", st.pick)} />
      )}
      {step === "done" && (
        <div data-help-screen-win-done="1">
          <p className="nox-help-win-done">{HELP_WIN_DONE_TEXT}</p>
          <div className="nox-help-rd-center"><button type="button" className="nox-help-rd-btn" onClick={close} data-help-screen-win-close="1">{HELP_WIN_CLOSE}</button></div>
        </div>
      )}
    </HelpWin>
  );
}
