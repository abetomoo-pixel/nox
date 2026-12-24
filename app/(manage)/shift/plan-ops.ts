// ★日の窓の便（相談役 12/22 夕の 5〜9）: シフト作成の書き込みの 1 本（人からの表・時間帯別・日の窓・追加の窓・確定シフトの「外す」から同じ物を呼ぶ）。
//   使う RPC は今ある物だけ（mig なし）: shift_set／shift_remove／shift_plan_marks_set／shift_plan_confirm／shift_wish_decide。戻り＝断りの字（null＝できた）。
import type { SupabaseClient } from "@supabase/supabase-js";
import { chunkOf } from "@/lib/nox/shift/gap";
import { notifyCast, notifyConfirmed } from "@/lib/nox/people/notify";
import { notifRefOf, shiftChangedBody, shiftRemovedBody } from "@/lib/nox/people/notify-text";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { ALREADY_FIXED_JA, DRAFT_EXISTS_JA, DRAFT_GONE_JA, WISH_LIST_MARKED_JA, splitConfirmOf, type DayMark } from "@/lib/nox/shift/wish-list";
import { hm5, planEditStatusOf, type PlanCell, type PlanMarkKind, type PlanOrigin, type PlanShiftRow } from "@/lib/nox/shift/plan";

export const PLAN_FALLBACK: readonly [string, string] = ["20:00", "26:00"];

export function planErrJa(msg: string | undefined): string {
  const m = msg ?? "";
  if (m.includes("closed day")) return "定休日です";
  if (m.includes("unavailable")) return "出勤不可の登録がある日です（月カレンダーで日を押して、理由を書いて入れてください）";
  if (m.includes("confirmed day")) return "確定した日は外せません";
  if (m.includes("marked rows")) return "相談のままの行があります。相談の行は、マスを押して［出勤にする］か、外してください";
  if (m.includes("cast pay")) return "給与を締めた期間の日です";
  if (m.includes("has punch")) return "出勤の打刻があるので外せません。終わりの時刻は直せます。"; // ★V（0356 の断り）
  if (m.includes("has attendance")) return "勤怠の記録（遅刻・欠勤の連絡など）があるので外せません。"; // ★V
  if (m.includes("duplicate")) return "その日はもう入っています";
  return rpcErrJa(m);
}
type Mark = { date: string; mark: PlanMarkKind | null; origin?: PlanOrigin; start_hm?: string | null; end_hm?: string | null };
async function setMark(sb: SupabaseClient, castId: string, item: Mark): Promise<string | null> {
  const { error } = await sb.rpc("shift_plan_marks_set", { p_cast_id: castId, p_items: [item] });
  return error ? planErrJa(error.message) : null;
}

/** 外した印を消す（確定で入れ直した後に呼ぶ＝印が残ると、表に「外した」の印が残ったままになる）。印の無い日は何も書かない */
export async function clearCutMarks(sb: SupabaseClient, castId: string, dates: readonly string[]): Promise<string | null> {
  if (!dates.length) return null;
  const { data, error } = await sb.from("shift_plan_marks").select("date").eq("cast_id", castId).eq("mark", "excluded").in("date", [...dates]);
  if (error) return planErrJa(error.message);
  const ds = ((data ?? []) as { date: string }[]).map((r) => String(r.date).slice(0, 10));
  for (const c of chunkOf(ds, 62)) {
    const { error: e2 } = await sb.rpc("shift_plan_marks_set", { p_cast_id: castId, p_items: c.map((d) => ({ date: d, mark: null })) });
    if (e2) return planErrJa(e2.message);
  }
  return null;
}

/** 下書きに入れる（空き・希望だけ・休み希望・外した）。外した日は、入れてから印を消す */
export async function putDraft(sb: SupabaseClient, c: PlanCell, start: string, end: string, reason: string | null = null): Promise<string | null> {
  const { error } = await sb.rpc("shift_set", { p_id: null, p_cast_id: c.castId, p_date: c.date, p_start_hm: start, p_end_hm: end, p_status: "planned", ...(reason ? { p_override_reason: reason } : {}) });
  if (error) return planErrJa(error.message);
  return c.state === "excluded" ? setMark(sb, c.castId, { date: c.date, mark: null }) : null;
}

/** 下書き（相談・確認待ちを含む）を外す＝印を先に書いてから下書きを消す（消せない時は印を元に戻す） */
export async function cutDraft(sb: SupabaseClient, c: PlanCell): Promise<string | null> {
  if (!c.shiftId) return null;
  const origin: PlanOrigin = c.mark?.origin ?? (c.wish?.kind === "work" ? "wish_based" : "pattern");
  const e = await setMark(sb, c.castId, { date: c.date, mark: "excluded", origin, start_hm: c.start, end_hm: c.end });
  if (e) return e;
  const { error } = await sb.rpc("shift_remove", { p_id: c.shiftId });
  if (!error) return null;
  // 下書きが消せなかった＝印を元に戻す（相談の印はそのまま残す）
  await setMark(sb, c.castId, c.mark ? { date: c.date, mark: c.mark.mark, origin: c.mark.origin, start_hm: c.mark.start_hm ? hm5(c.mark.start_hm) : null, end_hm: c.mark.end_hm ? hm5(c.mark.end_hm) : null } : { date: c.date, mark: null });
  return planErrJa(error.message);
}

/** 確定を外す＝外す → 「外した」の印 → 本人に 1 通（確定が残っている間は印を書けない＝'confirmed day'）。印だけ書けなかった時も、外れたので知らせは送る */
export const CUT_MARK_LOST = "外しましたが、「外した」の印を残せませんでした。「希望の取り込み」でまた入る事があります。";
export async function cutFixed(sb: SupabaseClient, s: { shiftId: string; castId: string; date: string; start: string; end: string; origin: PlanOrigin }): Promise<{ err: string | null; markLost: boolean }> {
  const { error } = await sb.rpc("shift_remove", { p_id: s.shiftId });
  if (error) return { err: planErrJa(error.message), markLost: false };
  const e = await setMark(sb, s.castId, { date: s.date, mark: "excluded", origin: s.origin, start_hm: s.start, end_hm: s.end });
  void notifyCast(sb, { castId: s.castId, kind: "shift_removed", body: shiftRemovedBody(s.date, s.start, s.end), ref: notifRefOf("shifts", s.shiftId) });
  return { err: null, markLost: !!e };
}

/** 時刻を直す（状態は今のまま＝確定は確定のまま・本人に 1 通）。変わらない時は書かない・知らせない */
export async function saveSpan(sb: SupabaseClient, c: PlanCell, start: string, end: string): Promise<string | null> {
  if (!c.shiftId || (start === c.start && end === c.end)) return null;
  const { error } = await sb.rpc("shift_set", { p_id: c.shiftId, p_cast_id: c.castId, p_date: c.date, p_start_hm: start, p_end_hm: end, p_status: planEditStatusOf(c.state) });
  if (error) return planErrJa(error.message);
  if (c.state === "fixed") void notifyCast(sb, { castId: c.castId, kind: "shift_changed", body: shiftChangedBody(c.date, { start: c.start ?? "", end: c.end ?? "" }, { start, end }), ref: notifRefOf("shifts", c.shiftId) });
  return null;
}

/** 相談 → 出勤（確定に入る） */
export const setAskIn = (sb: SupabaseClient, c: PlanCell, start: string, end: string): Promise<string | null> =>
  c.mark ? setMark(sb, c.castId, { date: c.date, mark: "ask_in", origin: c.mark.origin, start_hm: start, end_hm: end }) : Promise.resolve(null);

/** 確定＝62 件ずつ（ids は日付の順で渡す）・本人に 1 人 1 通・外した日の未決定の希望は見送り（rejectWishIds＝呼び出し側がその範囲の日だけに絞る）。戻り＝できた数と止まった訳 */
export async function confirmShifts(sb: SupabaseClient, ids: readonly string[], shifts: readonly PlanShiftRow[], rejectWishIds: readonly string[]): Promise<{ done: number; stop: string | null }> {
  let done = 0, stop: string | null = null;
  for (const chunk of chunkOf([...ids], 62)) {
    const { error } = await sb.rpc("shift_plan_confirm", { p_shift_ids: chunk });
    if (error) { stop = planErrJa(error.message); break; }
    done += chunk.length;
  }
  if (done > 0) {
    const doneSet = new Set(ids.slice(0, done));
    void notifyConfirmed(sb, shifts.filter((s) => doneSet.has(s.id)).map((s) => ({ id: s.id, cast_id: s.cast_id, date: s.date, start_hm: hm5(s.start_hm), end_hm: hm5(s.end_hm) })));
  }
  if (!stop) for (const wid of rejectWishIds) await sb.rpc("shift_wish_decide", { p_wish_id: wid, p_accept: false }); // 外した日の出勤の希望を見送りに（失敗しても確定は済んでいる）
  return { done, stop };
}

// ── ★上の段の便 C（相談役 12/23）: 希望の一覧・調整して確定・［今日］の確定も shift_plan_confirm を通す＝確定すると、その日の審査中の出勤の希望が「採用」になる ──
export type OpenShift = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string };
type Ja = (msg: string | undefined) => string;

/** 表の外（希望の一覧・調整の窓・［今日］）で出す断りの字＝「マスを押して［出勤にする］」の字は使わない。ほかの断りは呼び出し側の写し（ja） */
export function confirmErrJa(msg: string | undefined, ja: Ja = planErrJa): string {
  const m = msg ?? "";
  if (m.includes("marked rows")) return WISH_LIST_MARKED_JA;
  if (m.includes("bad rows") || m.includes("concurrent change")) return "他の操作と競合しました。最新状態を確認してください";
  return ja(m);
}

/** 書く前に、その行の今の状態を読む。もう確定・もう無い時は断りの字 */
export async function readOpenShift(sb: SupabaseClient, id: string): Promise<{ row: OpenShift } | { err: string }> {
  const { data, error } = await sb.from("shifts").select("id, cast_id, date, start_hm, end_hm, status").eq("id", id).maybeSingle();
  if (error) return { err: planErrJa(error.message) };
  if (!data) return { err: DRAFT_GONE_JA };
  const row = data as OpenShift;
  return row.status === "confirmed" ? { err: ALREADY_FIXED_JA } : { row };
}

/** 1 行を確定＝読み直し →（span がある時）下書きのまま shift_set → shift_plan_confirm → 本人に 1 通。span＝調整して確定の時刻・"same"＝［今日］（読み直した時刻のまま）（定休日・出勤不可などの断りは shift_set が出すので省かない） */
export async function confirmDraftOne(sb: SupabaseClient, id: string, span: { start: string; end: string } | "same" | null, ja: Ja = planErrJa): Promise<{ err: string | null; timeSaved: boolean; lineFailed: number }> {
  const r = await readOpenShift(sb, id);
  if ("err" in r) return { err: r.err, timeSaved: false, lineFailed: 0 };
  const s = r.row, at = span === "same" ? null : span, start = at?.start ?? hm5(s.start_hm), end = at?.end ?? hm5(s.end_hm);
  const moved = start !== hm5(s.start_hm) || end !== hm5(s.end_hm);
  if (span) {
    const { error } = await sb.rpc("shift_set", { p_id: id, p_cast_id: s.cast_id, p_date: s.date, p_start_hm: start, p_end_hm: end, p_status: "planned" });
    if (error) return { err: confirmErrJa(error.message, ja), timeSaved: false, lineFailed: 0 };
  }
  const { error } = await sb.rpc("shift_plan_confirm", { p_shift_ids: [id] });
  if (error) return { err: confirmErrJa(error.message, ja), timeSaved: moved, lineFailed: 0 };
  const n = await notifyConfirmed(sb, [{ id, cast_id: s.cast_id, date: s.date, start_hm: start, end_hm: end }]);
  return { err: null, timeSaved: moved, lineFailed: n.lineFailed };
}

/** ★相談役 12/24 14:35 の 6: 「相談」「外した」の印を、渡した人と日の分だけ読む（書込なし・まとめて確定と一括採用で同じ物） */
export async function readStopMarks(sb: SupabaseClient, rows: readonly { cast_id: string; date: string }[]): Promise<{ marks: DayMark[] } | { err: string }> {
  const marks: DayMark[] = [];
  for (const c of chunkOf([...rows], 62)) {
    const { data, error } = await sb.from("shift_plan_marks").select("cast_id, date").in("mark", ["ask", "excluded"]).in("cast_id", [...new Set(c.map((s) => s.cast_id))]).in("date", [...new Set(c.map((s) => s.date))]);
    if (error) return { err: planErrJa(error.message) };
    marks.push(...((data ?? []) as DayMark[]));
  }
  return { marks };
}

/** まとめて確定の前の読み直し＝今の行と、相談・外したの印を読んで仕分ける（書込なし） */
export async function readConfirmTargets(sb: SupabaseClient, ids: readonly string[]): Promise<{ go: OpenShift[]; marked: number; moved: number } | { err: string }> {
  const rows: OpenShift[] = [], marks: DayMark[] = [];
  for (const c of chunkOf([...ids], 62)) {
    const { data, error } = await sb.from("shifts").select("id, cast_id, date, start_hm, end_hm, status").in("id", c);
    if (error) return { err: planErrJa(error.message) };
    const got = (data ?? []) as OpenShift[];
    if (!got.length) continue;
    rows.push(...got);
    const mk = await readStopMarks(sb, got);
    if ("err" in mk) return { err: mk.err };
    marks.push(...mk.marks);
  }
  return splitConfirmOf(ids, rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)), marks);
}

/** 希望を採用する前の読み直し＝その日にもう下書きか確定が入っていれば断りの字（採用すると、店が直した下書きの時刻が希望の時刻に書き直されるため） */
export async function wishDayTaken(sb: SupabaseClient, castId: string, date: string): Promise<string | null> {
  const { data, error } = await sb.from("shifts").select("id").eq("cast_id", castId).eq("date", date).limit(1);
  if (error) return planErrJa(error.message);
  return (data ?? []).length > 0 ? DRAFT_EXISTS_JA : null;
}
