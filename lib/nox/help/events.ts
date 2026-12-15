// ★ヘルプの窓 段 1（相談役 12/14 夜）: ヘルプの窓の使われ方の記録＝rpc help_event_log（mig 0317 系の help_events・人の id を持たない・90 日で消える）。
//   画面の動きを止めない：await しない・失敗は捨てる。旗 MIG_HELP_EVENTS_APPLIED が false の間は送らない（mig を当てるまで）。デモの会社では呼ばない（呼ぶ側が決める）。
import { createClient } from "@/lib/supabase/client";
import { helpEventScreenOf, type HelpEventStep } from "@/lib/nox/help/screen-win";

/** mig（help_events）を本番に当てたら true にする（当てる前は呼ばない＝関数が無い） */
export const MIG_HELP_EVENTS_APPLIED = true; // ★便 1（12/15）: 0340 を Agoora が本番に当てた後（関数 578・表 144・本文は mig と同じを読んで確かめた）

export function newHelpSessionKey(): string {
  try { return crypto.randomUUID(); } catch { return "00000000-0000-4000-8000-" + String(Date.now()).padStart(12, "0").slice(-12); }
}

export function logHelpEvent(sessionKey: string, from: string | null, step: HelpEventStep, qaNo: string | null = null): void {
  if (!MIG_HELP_EVENTS_APPLIED) return;
  const screen = helpEventScreenOf(from);
  if (!screen) return;
  try {
    void createClient().rpc("help_event_log", { p_screen: screen, p_step: step, p_qa_no: qaNo, p_session_key: sessionKey }).then(() => undefined, () => undefined);
  } catch { /* 記録は画面を止めない */ }
}
