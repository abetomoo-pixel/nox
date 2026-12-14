// ★案 Y（Agoora 12/9「始めていい」・元の紙 docs/tmp/plan_1203/S/leave_split_y_1209.md＋足し 1）: 途中で帰る方の払い方＝割り勘の目安・同じ伝票（会計 A）への先払い。
//   DB を知らない純関数と字。権威はサーバ（check_pay の残額の柵 'exceeds balance'・先払いより下がる操作の柵 'below prepaid'）＝目安は窓に出す既定の額だけ（目安と違う額でも止めない）。
//   目安＝切り上げ（（帰る時刻までの会計 A の請求 − 会計 A の既入金）× 帰る人数 ÷ 今の人数）（元の紙 2-1・決め 3＝まとめて割ってから 1 円単位で切り上げ）。
//     帰る時刻までの会計 A の請求＝次の行だけを会計の式（groupDueFull＝DB check_group_due の鏡）に通した額。丸めは 1 回。
//       ・セット・入店の VIP チャージ（時間の自動の行）＝満額（今の数のまま）
//       ・ブロックの行（延長・VIP 料金（延長）・延長指名料＝block_no あり）＝ブロックの始まりが帰る時刻より前の物（入店＋セット＋(k−1)×延長）
//       ・手で足した延長など block_no の無い時間の行＝行を足した時刻が帰る時刻より前の物
//       ・時間でない行（ボトル・ドリンク・指名料・割引など）＝行を足した時刻が帰る時刻以前の物（帰った後の注文は残った方だけの分＝決め 4）
//       ・帰る時刻が今より先（先払い）＝まだ行の無い先のブロックの額（今の人数分・leaveFutureExtOf）を足す
//     既入金＝会計 A のすべての入金（前に帰った方の先払いを含む）。今の人数＝帰る前の人数（帰る方を含む）。
import { groupDueFull, type CheckDueSettings, type DueLine } from "@/lib/nox/check-calc";

export const LEAVE_Y_EST_LABEL_A = "会計 A の分の目安"; // 決め 7: ふつうの会計分け（B〜F）のある伝票は会計 A だけで出す
export const LEAVE_Y_EXCLUDE_NOTE = "帰る時刻までの伝票の合計（ボトル・ドリンクも入れる）を、今の人数で割った目安です。入金の窓で額を上にも下にも直せます。";
export const LEAVE_Y_RECORD_NOTE = "伝票は分けません。帰った方のセットと、帰る前に始まった延長は残ります。";
export const LEAVE_Y_HAS_PAYMENTS_JA = "この伝票にはもう入金があるため記録できません（訂正は取消から）";
export const LEAVE_Y_BELOW_PREPAID_JA = "先にいただいた額より会計が下がるため、この操作はできません（訂正は取消から）";
export const LEAVE_Y_BAD_LEAVE_JA = "この記録には先払いを入れられません（画面を開き直してください）";
export const LEAVE_Y_AMOUNT_LABEL = "いただいた額";
export const LEAVE_Y_EXACT_LABEL = "ちょうど（目安）";
export const LEAVE_Y_RECEIVE_LABEL = "お帰りの方からいただく額";
export const LEAVE_Y_FIXED_NOTE = "入金の後は直せません。違った時は、残る方の最後のお会計で合わせます";
export const LEAVE_Y_ZERO_NOTE = "0 円の時は入金せずに閉じてください（帰った記録は残ります＝「記録だけする」と同じ）";
export const leaveYOverNoteOf = (cap: number): string => `伝票の残り ¥${cap.toLocaleString("ja-JP")} までです`;

const hhmm = (ms: number): string => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
/** 入金の窓の 1 行（先払い）。帰る時刻が今より先の時は「hh:mmまでの分」 */
export const leaveYPayLineOf = (n: number, leftAtIso: string, future: boolean): string =>
  `途中でお帰りの方の先払いです（${n}名・${hhmm(new Date(leftAtIso).getTime())}${future ? "までの分" : ""}）。残りは最後にお会計します。`;

export type LeaveYLine = DueLine & { pay_group: string; time_auto?: boolean | null; block_no?: number | null; created_at?: string | null };
export type LeaveYCheck = { started_at: string; set_min: number; ext_min: number };

/** 帰る時刻までの会計 A の行（2-1 の選び方） */
export function leaveYLinesUntilOf(lines: readonly LeaveYLine[], c: LeaveYCheck, leftAtMs: number): LeaveYLine[] {
  const startMs = new Date(c.started_at).getTime();
  return lines.filter((l) => {
    if ((l.pay_group || "A") !== "A") return false;
    if (l.fee_kind === "set" || (l.fee_kind === "vip_charge" && !!l.time_auto)) return true; // セット・入店の VIP チャージ＝満額（block_no 0 の自動の行も・ブロックの式より先に見る）
    if (l.block_no != null) return startMs + (c.set_min + (l.block_no - 1) * c.ext_min) * 60_000 < leftAtMs; // ブロックの始まり
    const at = l.created_at ? new Date(l.created_at).getTime() : 0;
    if (l.kind === "time" || l.fee_kind === "extension" || l.fee_kind === "vip_charge") return at < leftAtMs; // 手で足した時間の行＝足した時刻が始まり
    return at <= leftAtMs; // 時間でない行＝帰る時刻以前に足した物（帰った後の注文は残った方だけ）
  });
}

/** 目安（整数円）。dueUntil＝帰る時刻までの会計 A の請求・base＝dueUntil − 既入金（0 未満は 0）・est＝ceil(base × n ÷ people)（restA で頭打ち） */
export function leaveYEstimateOf(i: {
  lines: readonly LeaveYLine[]; check: LeaveYCheck; settings: CheckDueSettings; referralCustomer?: number;
  leftAtMs: number; n: number; people: number; paidA: number; restA: number; futureExtSubtotal?: number;
}): { dueUntil: number; base: number; est: number } {
  const ls: DueLine[] = leaveYLinesUntilOf(i.lines, i.check, i.leftAtMs);
  const fut = Math.max(0, Math.trunc(i.futureExtSubtotal ?? 0));
  const dueUntil = groupDueFull(fut > 0 ? [...ls, { kind: "time", fee_kind: "extension", line_total: fut }] : ls, i.settings, i.referralCustomer ?? 0);
  const base = Math.max(0, dueUntil - i.paidA);
  if (!Number.isInteger(i.n) || i.n < 1 || !Number.isInteger(i.people) || i.people <= i.n) return { dueUntil, base, est: 0 };
  return { dueUntil, base, est: Math.max(0, Math.min(Math.ceil((base * i.n) / i.people), Math.max(0, i.restA))) };
}

/** 早見のボタン＝「ちょうど（目安）」と、目安を 1,000／5,000／10,000 単位に切り上げた額（目安以上・伝票の残り以下・4 つまで） */
export function leaveYPresetsOf(est: number, cap: number): number[] {
  return Array.from(new Set([est, Math.ceil(est / 1000) * 1000, Math.ceil(est / 5000) * 5000, Math.ceil(est / 10000) * 10000]))
    .filter((v) => v > 0 && v >= est && v <= cap).sort((a, b) => a - b).slice(0, 4);
}

/** 支払方法の割引の見込みに渡す「既入金」＝請求 − この入金の額（決め 10 の ①＝割引の母数がこの入金の額になる。check_pay の v_dbal の鏡） */
export const leaveYDiscPaidOf = (due: number, amount: number): number => Math.max(0, due - Math.max(0, Math.trunc(amount || 0)));

/** 案 Y の断りの字（記録・入金）。写像に無い語は null（呼ぶ側の写像へ） */
export function leaveYErrJa(msg: string | undefined): string | null {
  const m = msg ?? "";
  if (m.includes("below prepaid")) return LEAVE_Y_BELOW_PREPAID_JA;
  if (m.includes("bad leave")) return LEAVE_Y_BAD_LEAVE_JA;
  if (m.includes("has payments")) return LEAVE_Y_HAS_PAYMENTS_JA;
  return null;
}

/** ★字の便 2（入金の窓・題 Y）: 先払いの案内を状態に縮める（残りの説明は［？］NX-0450 へ） */
export const leaveYStateOf = (n: number, leftAtIso: string, future: boolean): string => `先払い（${n}名・${hhmm(new Date(leftAtIso).getTime())}${future ? "までの分" : ""}）`;
export const LEAVE_Y_FIXED_SHORT = "入金の後は直せません";
