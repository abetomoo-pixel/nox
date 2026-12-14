"use client";

// ★便 ON-3（2026-10-26・0176 ★5 (d)・裁定413）: 店からキャスト 1 人への通知＝cast_notification_create（RPC＝owner／自店 manager／staff）＋紐付いていれば LINE push（POST /api/line/push＝route が service_role で送る・デモ org は送らない）。
//   失敗しても本体の操作（シフトの追加／外し等）は止めない＝戻りで知らせるだけ（console にも残す）。宛先が無い（LINE 未連携）は push を黙って飛ばす（route が 204）。
import type { SupabaseClient } from "@supabase/supabase-js";
import { SHIFT_PUBLISHED_LINE_KIND, notifRefOf, shiftConfirmedBody, shiftConfirmedTargetsOf, type CastNotifKind } from "./notify-text";
import { lineNotifyKindOfNotif, lineNotifyOnOf } from "../line/notify-kinds"; // ★M-114（裁定459）

export type NotifyResult = { ok: boolean; id: string | null; err: string | null; line: "sent" | "skipped" | "failed" | "none" | "off" };

// ★M-114（裁定459）: キャストの店の設定（settings_json.line_notify）を読む（castId→store→settings）。読めなければ既定（お知らせだけ ON）
// ★門 17（300）: 前は 1 ページ 1 回だけ読んで覚えていた（Map）＝ページを開いたまま店が OFF にしても送っていた。送るたびに読む（覚えない）。
async function lineNotifySettingsOfCast(supabase: SupabaseClient, castId: string): Promise<Record<string, unknown> | null> {
  const { data: c } = await supabase.from("casts").select("store_id").eq("id", castId).maybeSingle();
  if (!c?.store_id) return null;
  const { data: s } = await supabase.from("stores").select("settings_json").eq("id", c.store_id as string).maybeSingle();
  return (s?.settings_json ?? null) as Record<string, unknown> | null;
}
/** ★M-114: この通知を LINE でも送るか（店の設定の種類ごと ON／OFF・既定＝シフト系 OFF） */
export async function lineNotifyAllowedOf(supabase: SupabaseClient, castId: string, kind: string, opts?: { remind?: boolean }): Promise<boolean> {
  return lineNotifyOnOf(await lineNotifySettingsOfCast(supabase, castId), lineNotifyKindOfNotif(kind, opts));
}

/** ★門 17（300）: /api/line/push の応答の状態 → 送れたか（204＝宛先なし・2xx＝送った・ほか＝失敗） */
export function lineStateOfPush(status: number): "sent" | "skipped" | "failed" { return status === 204 ? "skipped" : status >= 200 && status < 300 ? "sent" : "failed"; }
/** ★門 17（300）: LINE が送れなかった人がいる時だけ出す 1 行（状態の字＝短く） */
export const LINE_FAILED_NOTE = "LINE の通知は送れませんでした";
export function lineFailedNoteOf(lineFailed: number): string { return lineFailed > 0 ? LINE_FAILED_NOTE : ""; }

export async function notifyCast(supabase: SupabaseClient, p: { castId: string; kind: CastNotifKind; body: string; ref?: string | null; line?: boolean; lineKind?: string; remind?: boolean }): Promise<NotifyResult> { // ★M-186（2026-11-12）: remind＝催促の印（裁定459＝既定 OFF の種類 remind で判定） // ★便 C① M-77 ①: lineKind＝LINE 台帳の kind（省略＝kind）
  const { data, error } = await supabase.rpc("cast_notification_create", { p_cast_id: p.castId, p_kind: p.kind, p_body: p.body, p_ref: p.ref ?? null });
  if (error) { console.error(`notify: ${error.message}`); return { ok: false, id: null, err: error.message, line: "none" }; }
  let line: NotifyResult["line"] = "none";
  if (p.line !== false && !(await lineNotifyAllowedOf(supabase, p.castId, p.lineKind ?? p.kind, { remind: p.remind }))) line = "off"; // ★M-114（裁定459）: 種類が OFF の店は LINE に送らない（通知の節には残る）
  else if (p.line !== false) {
    try {
      const res = await fetch("/api/line/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ notifId: typeof data === "string" ? data : null, lineKind: p.lineKind ?? null, remind: p.remind === true }) }); // ★375（12/8 小さい物）: 字は送らない＝route が今作った通知の行（id）の本文を写す
      line = lineStateOfPush(res.status); // ★門 17（300）: 字の組み立ては純関数（検査 g17(300-*)）
    } catch { line = "failed"; }
  }
  return { ok: true, id: typeof data === "string" ? data : null, err: null, line };
}

/** 複数人へ（順に・1 人の失敗で止めない）。戻り＝成功数と失敗の文 */
export async function notifyCasts(supabase: SupabaseClient, castIds: readonly string[], make: (castId: string) => { kind: CastNotifKind; body: string; ref?: string | null; lineKind?: string }): Promise<{ sent: number; failed: string[]; lineFailed: number }> {
  let sent = 0; let lineFailed = 0; const failed: string[] = []; // ★門 17（300）: LINE が送れなかった人の数（アプリの中の通知は書けている）
  for (const id of castIds) {
    const r = await notifyCast(supabase, { castId: id, ...make(id) });
    if (r.ok) sent++; else failed.push(r.err ?? "failed");
    if (r.line === "failed") lineFailed++;
  }
  return { sent, failed, lineFailed };
}

/** ★裁定589-c・590 Q7（12/7 夜・R2a）: 確定の知らせ＝1 回の操作で確定した行を人ごとに 1 通（日を並べる）。アプリの中はいつも書く（本人に見えるかの柵は無い＝確定はいつの分でも本人に見える）。
 *  kind 'shift_added'・LINE の種類 shift_published（「シフトの確定」・店の ON／OFF・初めは OFF）。ref＝その人の最初の行（"shifts:<id>"）。戻り＝送った人数と失敗の文 */
export async function notifyConfirmed(supabase: SupabaseClient, rows: readonly { id?: string | null; cast_id: string; date: string; start_hm: string; end_hm: string }[]): Promise<{ sent: number; failed: string[]; lineFailed: number }> {
  const targets = shiftConfirmedTargetsOf(rows);
  const firstId = new Map<string, string>();
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.start_hm.localeCompare(b.start_hm))) if (r.id && !firstId.has(r.cast_id)) firstId.set(r.cast_id, r.id);
  return notifyCasts(supabase, [...targets.keys()], (id) => ({ kind: "shift_added", lineKind: SHIFT_PUBLISHED_LINE_KIND, body: shiftConfirmedBody(targets.get(id) ?? []), ref: firstId.has(id) ? notifRefOf("shifts", firstId.get(id) as string) : null }));
}
