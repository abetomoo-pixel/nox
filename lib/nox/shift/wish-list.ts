// ★上の段の便 C（相談役 12/23 夜・Agoora の決め＝見本 S2/参考_上の段_1223/NOX-希望の一覧_同じ日を1行に.html）: 希望の一覧の行＝同じ人・同じ日の「本人の希望」と「店の下書き」を 1 行に（純関数・DB を知らない）。
//   まとめた行の希望は、未処理・希望どおり・一括採用・タブの赤い数に数えない（数えるのは下書きの方）。
import { planTimeOf } from "./plan";
import { WISH_STATE_LABEL, wishStateTextOf } from "./wish-state";

type W = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; kind?: string | null };
type S = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string; status: string; wish_id?: string | null };

/** wish＝希望だけ／both＝審査中の希望と下書き／draft＝下書きだけ（採用済みの希望から出来た下書きも） */
export type WishListKind = "wish" | "both" | "draft";
export type WishListRow<TW extends W = W, TS extends S = S> = { key: string; castId: string; date: string; kind: WishListKind; wish: TW | null; shift: TS | null; off: boolean; past: boolean };

const dayKey = (r: { cast_id: string; date: string }) => `${r.cast_id}|${r.date}`;
const isOff = (w: { kind?: string | null } | null) => (w?.kind ?? "work") === "off";

/** その日に下書き（下書き・本人の確認待ち）が無い、審査中の希望＝「未処理」に数える希望 */
export function wishOnlyOf<TW extends W>(pending: readonly TW[], drafts: readonly S[]): TW[] {
  const has = new Set(drafts.map(dayKey));
  return pending.filter((w) => !has.has(dayKey(w)));
}

/** 一覧の行（日付順）。all＝採用済みの希望も入る読み（下書きの元の希望の時刻を出すため） */
export function wishListRowsOf<TW extends W, TS extends S>(pending: readonly TW[], drafts: readonly TS[], all: readonly TW[], today: string): WishListRow<TW, TS>[] {
  const pend = new Map(pending.map((w) => [dayKey(w), w]));
  const rows: WishListRow<TW, TS>[] = [
    ...wishOnlyOf(pending, drafts).map((w) => ({ key: `w${w.id}`, castId: w.cast_id, date: w.date, kind: "wish" as const, wish: w, shift: null, off: isOff(w), past: w.date < today })),
    ...drafts.map((s) => {
      const p = pend.get(dayKey(s)) ?? null;
      const w = p ?? (s.wish_id ? all.find((x) => x.id === s.wish_id) ?? null : null);
      return { key: `s${s.id}`, castId: s.cast_id, date: s.date, kind: p ? "both" as const : "draft" as const, wish: w, shift: s, off: isOff(w) && !!w, past: s.date < today };
    }),
  ];
  return rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.key < b.key ? -1 : 1));
}

/** ［希望どおり採用］を出せる希望＝希望だけの行・出勤の希望・今日から先（休みの希望と過ぎた日は［見送り］だけ） */
export const wishAdoptableOf = (r: WishListRow): boolean => r.kind === "wish" && !r.off && !r.past;

/** 時刻の欄。同じ時刻なら本人希望だけ・希望の無い下書きは時刻だけ */
export function wishListTimeOf(r: WishListRow): { own: string; off: boolean; store: string | null } {
  const st = r.shift ? planTimeOf(r.shift.start_hm, r.shift.end_hm) : null;
  if (!r.wish) return { own: st ?? "", off: false, store: null };
  if (r.off) return { own: "休み希望", off: true, store: st };
  const own = planTimeOf(r.wish.start_hm, r.wish.end_hm);
  return { own: `本人希望 ${own}`, off: false, store: st === own ? null : st };
}

/** 札。本人の確認待ち（前の送り返しの行）だけは前の字のまま */
export function wishListTagOf(r: WishListRow): { word: string; tone: "wait" | "both" | "draft" } {
  if (r.shift?.status === "proposed") return { word: wishStateTextOf("accepted", "proposed", true), tone: "draft" };
  if (r.kind === "wish") return { word: WISH_STATE_LABEL.pending, tone: "wait" };
  if (r.off) return { word: "下書き（休み希望の日）", tone: "draft" };
  return r.kind === "both" ? { word: `${WISH_STATE_LABEL.pending}（下書きあり）`, tone: "both" } : { word: "下書き", tone: "draft" };
}

// ── 確定の前の読み直しと、断りの字 ──
export const WISH_LIST_MARKED_JA = "「相談」か「外した」の印がある日なので、確定できません。シフト作成の表で、その日のマスを押して直してください。";
export const ALREADY_FIXED_JA = "ほかの操作で、もう確定しています。";
export const DRAFT_GONE_JA = "ほかの操作で、この下書きは無くなっています。";
export const DRAFT_EXISTS_JA = "ほかの操作で、この日に下書きか確定が入っています。";

export type DayMark = { cast_id: string; date: string };
/** 印（相談・外した）のある日を分ける。go＝印の無い行・marked＝残す数 */
export function splitMarkedOf<T extends { cast_id: string; date: string }>(rows: readonly T[], marks: readonly DayMark[]): { go: T[]; marked: number } {
  const mk = new Set(marks.map((m) => `${m.cast_id}|${String(m.date).slice(0, 10)}`));
  const go = rows.filter((r) => !mk.has(dayKey(r)));
  return { go, marked: rows.length - go.length };
}
/** 印の日を残した時の終わりの字（まとめて確定と一括採用で同じ字）。0 件なら空 */
export const markedLeftTextOf = (n: number): string => (n > 0 ? `・「相談」か「外した」の印がある ${n}件は残しました` : "");
/** 押す前の確かめの窓に足す字。0 件なら空 */
export const markedAskTextOf = (n: number): string => (n > 0 ? `（「相談」か「外した」の印がある ${n}件は残します）` : "");

/** ★相談役 12/24 15:05 の 2: 一括採用のボタンを押せない時（採用する数が 0）の理由の字。null＝押せるか、未処理の希望が無い（ボタンを出さない） */
export function bulkAdoptWhyOf(n: { go: number; marked: number; open: number }): string | null {
  if (n.go > 0 || n.open === 0) return null;
  return n.marked > 0 ? `「相談」か「外した」の印がある ${n.marked}件は、一括採用に入りません。シフト作成の表で、その日のマスを押して直してください。`
    : "一括採用できる希望がありません。休みの希望・過ぎた日・定休日の希望は、1 件ずつ見てください。";
}

/** まとめて確定の仕分け＝今も下書きの行だけ・印（相談・外した）の日は残す・無くなったか確定済みの行は除く */
export function splitConfirmOf<T extends { id: string; cast_id: string; date: string; status: string }>(ids: readonly string[], fresh: readonly T[], marks: readonly DayMark[]): { go: T[]; marked: number; moved: number } {
  const open = fresh.filter((s) => ids.includes(s.id) && (s.status === "planned" || s.status === "proposed"));
  return { ...splitMarkedOf(open, marks), moved: ids.length - open.length };
}
