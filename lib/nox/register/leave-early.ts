// ★束 E（裁定583・mig 0281）: 卓の「途中で帰る」の窓の計算と字（DB を知らない純関数）。
//   目安（E-Q4）＝会計 A の人数で数える行（セット・入店の VIP チャージ・帰る時刻より前に始まった延長と VIP 料金（延長））の 1 人分×帰る人数を、
//   会計ごとの式（groupDueFull＝サ料・税・店の丸め）に通した額。ボトル・ドリンクなどは含めない（字で書く）。
//   写す行の選び方は DB の check_leave_share と同じ（セットと入店の VIP チャージは 1 行だけ・数量が帰る人数以下の行は写さない・帰る時刻より後に始まった延長は写さない＝E-Q2）。
//   権威はサーバ（入金の窓の額は check_leave_share の戻り due_g）。この目安は窓に出すだけ。
import { groupDueFull, type CheckDueSettings, type DueLine } from "@/lib/nox/check-calc";

export const LEAVE_BTN_LABEL = "途中で帰る";
export const LEAVE_TITLE = "途中で帰る";
export const LEAVE_SHARE_LABEL = "記録して、この額を入金する";
export const LEAVE_RECORD_LABEL = "記録だけする";
export const LEAVE_EXCLUDE_NOTE = "ボトル・ドリンクなどは目安に含めません。入金の窓では額を少なくだけ直せます（足す時は、注文か明細でこの方の会計に移してから）。"; // ★12/9 頼み 1 の d: 入金の窓は残額を上に超えられない（check_pay 'exceeds balance'・画面は残額で頭打ち）
/** ★h25 の小さい直し（食い違い 410・案 1）: 「記録して、この額を入金する」の後、サーバの due_g が 0 の時は入金の窓を開かずに出す知らせ（居続けの rest > 0 と同じ守り） */
export function leaveShareZeroNoteOf(n: number, hhmm: string): string { return `途中でお帰り ${n}名（${hhmm}）を記録しました。この方の分は ¥0 のため、入金はありません`; }
export const LEAVE_RECORD_NOTE = "記録だけの時は伝票を分けません。帰った方のセットと、帰る前に始まった延長は残ります。";
export const LEAVE_REMOVE_PAID_JA = "入金のあった会計の行は消せません";
/** ★0281（裁定596）: 明細の行の削除（check_remove_line）の断り。'group paid'＝この行から途中でお帰りの方の会計へ写した分に入金がある／'time line'＝時間の行（反映が作る行）で写した分がある。 */
export const LEAVE_REMOVE_COPY_PAID_JA = "途中でお帰りの方が支払い済みの分がある行は、消せません";
/** ★0281（相談役 12/8「追記 14 への返事」の 1-a）: 明細の会計の付け替え（check_line_set_group）の断り 'group paid'＝付け替える行の会計か、付け替え先の会計に入金がある */
export const SET_GROUP_PAID_JA = "入金のあった会計との間では付け替えできません（訂正は取消から）";
export const LEAVE_REMOVE_COPY_TIME_JA = "途中でお帰りの方の会計に写した分がある時間の行は、消せません";
export function leaveRemoveErrJa(msg: string): string | null {
  if (msg.includes("has payments")) return LEAVE_REMOVE_PAID_JA;
  if (msg.includes("group paid")) return LEAVE_REMOVE_COPY_PAID_JA;
  if (msg.includes("time line")) return LEAVE_REMOVE_COPY_TIME_JA;
  return null;
}

export type LeaveLine = DueLine & {
  id: string; pay_group: string; qty: number; unit_price_snapshot: number;
  time_auto?: boolean | null; block_no?: number | null; created_at?: string | null;
};
export type LeaveCheck = {
  started_at: string; set_min: number; ext_min: number; time_per: string;
  set_unit?: string | null; ext_unit?: string | null; vip_charge_unit?: string | null;
  vip_ext_snap?: { unit?: string | null } | null;
};

const isPerson = (u: string | null | undefined, timePer: string) => (u ?? timePer) === "person";

/** 帰る人の分として会計 B〜F へ写す行（DB の check_leave_share の選び方の鏡）。数量は帰る人数・額は 1 人分×帰る人数 */
export function leaveMovedLinesOf(lines: readonly LeaveLine[], c: LeaveCheck, n: number, leftAtMs: number): LeaveLine[] {
  if (!Number.isInteger(n) || n < 1) return [];
  const startMs = new Date(c.started_at).getTime();
  const person = lines.filter((l) => (l.pay_group || "A") === "A" && l.qty > n && (
    (l.fee_kind === "set" && isPerson(c.set_unit, c.time_per))
    || (l.fee_kind === "extension" && isPerson(c.ext_unit, c.time_per))
    || (l.fee_kind === "vip_charge" && !!l.time_auto && c.vip_charge_unit === "person")
    || (l.fee_kind === "vip_charge" && !l.time_auto && c.vip_ext_snap?.unit === "person")));
  const ordered = [...person].sort((a, b) => Number(!!b.time_auto) - Number(!!a.time_auto));
  let setDone = false, vipDone = false; const out: LeaveLine[] = [];
  for (const l of ordered) {
    if (l.fee_kind === "set") { if (setDone) continue; setDone = true; }
    else if (l.fee_kind === "vip_charge" && l.time_auto) { if (vipDone) continue; vipDone = true; }
    else {
      const bStart = l.block_no != null ? startMs + (c.set_min + (l.block_no - 1) * c.ext_min) * 60_000 : (l.created_at ? new Date(l.created_at).getTime() : 0);
      if (bStart >= leftAtMs) continue; // E-Q2: 帰った後に始まった延長＝帰る人は払わない
    }
    out.push({ ...l, pay_group: "B", qty: n, line_total: l.unit_price_snapshot * n, time_auto: false, block_no: null });
  }
  return out;
}

/** この方の分の目安（E-Q4）＝写す行を会計ごとの式に通した額（整数円） */
export function leaveEstimateOf(lines: readonly LeaveLine[], c: LeaveCheck, settings: CheckDueSettings, n: number, leftAtMs: number): { lines: LeaveLine[]; subtotal: number; due: number } {
  const moved = leaveMovedLinesOf(lines, c, n, leftAtMs);
  const subtotal = moved.reduce((a, l) => a + l.line_total, 0);
  return { lines: moved, subtotal, due: moved.length ? groupDueFull(moved, settings, 0) : 0 };
}

/** 記録して入金の会計＝B〜F のうち、まだ使っていない最初の記号（無ければ null＝分けられない） */
export function leaveGroupOf(used: readonly string[]): string | null {
  for (const g of ["B", "C", "D", "E", "F"]) if (!used.includes(g)) return g;
  return null;
}

/** 窓の時刻（HH:MM）→ 帰った時刻。今より先の時刻は前の日（日付をまたいだ営業）として読む */
export function leftAtOf(hhmm: string, nowMs: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim()); if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]); if (h > 23 || mi > 59) return null;
  const now = new Date(nowMs); const d = new Date(now); d.setHours(h, mi, 0, 0);
  if (d.getTime() > nowMs + 60_000) d.setDate(d.getDate() - 1);
  return d.getTime();
}
export const hhmmOf = (ms: number): string => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

/** check_leave_share／check_leave_record の断りの日本語 */
export function leaveErrJa(msg: string | undefined): string {
  const m = msg ?? "";
  if (m.includes("has payments")) return "残る方の会計（A）に入金があるため記録できません（訂正は取消から）";
  if (m.includes("group paid")) return "その会計には入金があります。別の会計を選んでください";
  if (m.includes("bad share")) return "帰る人数は 1 名から、今の人数より 1 名少ない数までです";
  if (m.includes("bad left_at")) return "帰る時刻は入店から今までの間で入れてください";
  if (m.includes("bad group")) return "分ける会計が選べません（会計分けは F まで）";
  if (m.includes("not open")) return "この伝票は締められています";
  if (m.includes("off duty")) return "出勤してからレジを開けます";
  if (m.includes("day closed")) return "この営業日は締め済みです";
  if (m.includes("forbidden")) return "権限がありません";
  return m || "記録できませんでした";
}

/** 入金の窓の 1 行（途中で帰った方の会計） */
export const leavePayLineOf = (n: number, leftAtIso: string): string => `途中でお帰りの方の分（${n}名・${hhmmOf(new Date(leftAtIso).getTime())}）の会計です。`;
