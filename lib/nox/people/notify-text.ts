// ★便 ON-3（2026-10-26・0176 ★5 (d)・裁定413 の「相手に通知」・SH-UI-b 0176 行き）: キャスト 1 人あての通知（cast_notifications）の文面と未読の純関数。DB を知らない。
//   kind 6 種＝0176 の CHECK と 1 字一致（shift_added／shift_removed／shift_changed／shift_proposed／availability_changed／other）。
//   作る側＝店（owner／manager／staff）が cast_notification_create を呼ぶ（lib/nox/people/notify.ts）。読む側＝/mine（お知らせの上に「あなたへの通知」・開いたら既読＝cast_notification_read）。
//   ナビの未読＝お知らせの未読（326-6）＋通知の未読（本便）。宛先つきお知らせ（notices.cast_ids）は本人を含む行だけ可視（noticeVisibleToCastOf）。
import { fmtWin } from "@/lib/nox/shift-time";

export type CastNotifKind = "shift_added" | "shift_removed" | "shift_changed" | "shift_proposed" | "availability_changed" | "other";
export const CAST_NOTIF_KINDS: readonly CastNotifKind[] = ["shift_added", "shift_removed", "shift_changed", "shift_proposed", "availability_changed", "other"];
export const CAST_NOTIF_KIND_LABEL: Record<CastNotifKind, string> = {
  shift_added: "シフト確定", shift_removed: "シフト取消", shift_changed: "シフト変更", shift_proposed: "確認のお願い", availability_changed: "基本の働き方", other: "お知らせ",
};
export const CAST_NOTIF_BODY_MAX = 500;

const DOW = ["日", "月", "火", "水", "木", "金", "土"];
/** 'YYYY-MM-DD' → '10/28（水）'（UTC で曜日を解く＝shift-board の dowOf と同じ） */
export function mdDowOf(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dow = DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}/${d}（${dow}）`;
}
const win = (start: string, end: string) => fmtWin(start, end).replace("–", "〜"); // ★言葉の便（相談役 12/22 夜の 10）: 知らせの文は「20:00〜25:00」（アプリの中・LINE）

/** 確定シフトの追加（shift_set で confirmed・一括確定）＝「10/28（水）20:00〜01:00 のシフトが確定しました」 */
export const shiftAddedBody = (date: string, start: string, end: string): string => `${mdDowOf(date)} ${win(start, end)} のシフトが確定しました`;
/** 確定シフトの取消（shift_remove） */
export const shiftRemovedBody = (date: string, start: string, end: string): string => `${mdDowOf(date)} ${win(start, end)} のシフトが取り消されました`;
/** 確定シフトの時間変更（shift_set で時間だけ変更） */
export const shiftChangedBody = (date: string, before: { start: string; end: string }, after: { start: string; end: string }): string =>
  `${mdDowOf(date)} のシフトが ${win(before.start, before.end)} → ${win(after.start, after.end)} に変わりました`;
/** 送り返し（shift_propose）＝本人の確認待ち */
export const shiftProposedBody = (date: string, start: string, end: string): string => `${mdDowOf(date)} ${win(start, end)} のシフト案が届きました。マイページで「確認する」か「辞退」を選んでください`;
/** 店が基本の働き方を更新（availability_set・店側）＝裁定413「相手に通知」 */
export const AVAILABILITY_CHANGED_BODY = "店が「基本の働き方」を更新しました。マイページで内容を確認してください";
// ★裁定590 Q14（12/7 夜・R2a）: 催促の字（remindWishBody・remindNoticeDefaultOf）は外した＝期間が無いと「何の分を出していないか」が決まらない。
// ★裁定589-b（12/7 夜・R2a）: 期間の公開の一括の知らせ（shiftPublishedBody・shiftPublishedTargetsOf）は外した＝公開の段が無い。形は下の確定の知らせに写した。
/** ★裁定589-c・590 Q7（12/7 夜・R2a）: 確定の知らせ＝1 回の操作（ボタン 1 回）で確定した分を人ごとに 1 通（日を並べる）。
 *  cast_notifications の kind は 'shift_added'（CHECK の 6 種のまま）・LINE の種類は shift_published（字は「シフトの確定」＝裁定590 Q10）。1 日だけなら今の 1 行の字（shiftAddedBody）のまま */
export type ShiftConfirmedDay = { date: string; start: string; end: string };
/** 確定した行 → 人ごとの日の並び（日付と開始の順） */
export function shiftConfirmedTargetsOf(rows: readonly { cast_id: string; date: string; start_hm: string; end_hm: string }[]): Map<string, ShiftConfirmedDay[]> {
  const m = new Map<string, ShiftConfirmedDay[]>();
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date) || a.start_hm.localeCompare(b.start_hm))) {
    (m.get(r.cast_id) ?? m.set(r.cast_id, []).get(r.cast_id)!).push({ date: r.date, start: r.start_hm, end: r.end_hm });
  }
  return m;
}
/** 1 日＝「10/28（水）20:00〜25:00 のシフトが確定しました」・2 日以上＝「シフトが 3 日分確定しました。10/28（水）…、…」（500 字を超えたら日を並べずに数だけ） */
export function shiftConfirmedBody(days: readonly ShiftConfirmedDay[]): string {
  if (days.length === 1) return shiftAddedBody(days[0].date, days[0].start, days[0].end);
  const head = `シフトが ${days.length} 日分確定しました。`;
  const full = `${head}${days.map((d) => `${mdDowOf(d.date)} ${win(d.start, d.end)}`).join("、")}`;
  return full.length <= CAST_NOTIF_BODY_MAX ? full : `${head}マイページで確認してください`;
}
/** 確定の知らせの LINE の種類（鍵の名前は旧「シフトの公開」のまま＝店の設定の値をそのまま効かせる・裁定590 Q10） */
export const SHIFT_PUBLISHED_LINE_KIND = "shift_published";
/** ref＝「表:id」（120 字まで＝RPC が left(120)） */
export const notifRefOf = (table: "shifts" | "shift_periods" | "availability", id: string): string => `${table}:${id}`;

export type CastNotifRow = { id: string; kind: string; body: string; ref: string | null; read_at: string | null; created_at: string };
export const unreadNotifCountOf = (rows: readonly { read_at: string | null }[]): number => rows.filter((r) => r.read_at === null).length;
/** ナビ「お知らせ（N）」の N＝お知らせの未読＋通知の未読 */
export const mineNavUnreadOf = (noticeUnread: number, notifUnread: number): number => Math.max(0, noticeUnread) + Math.max(0, notifUnread);
/** 宛先つきお知らせ（notices.cast_ids・0176 ★5 (e)）: null＝従来の全員・配列＝本人を含むときだけ */
export const noticeVisibleToCastOf = (castIds: readonly string[] | null | undefined, myCastId: string | null): boolean =>
  castIds == null || castIds.length === 0 ? true : myCastId !== null && castIds.includes(myCastId);
/** 通知の時刻（JST・'10/26 14:30'） */
export function notifWhenOf(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}
export const NOTIF_SECTION_TITLE = "あなたへの通知";
export const NOTIF_EMPTY = "通知はありません。";
export const NOTIF_NEW_BADGE = "新着";
