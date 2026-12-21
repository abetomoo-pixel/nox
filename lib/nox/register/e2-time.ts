// ★束 E-2（裁定583 追記 1〜3・12/8 の人数の決め・頼み 2-b〜2-d・相談役 12/8 17:45 の件）: 卓の時刻の直し・先の時刻の帰る・終わりの予定・居続けた分・人数の窓の、DB を知らない純関数と字。
//   権威はサーバ（check_set_started_at・check_leave_share／record・check_set_end_at・check_overstay_add／settle・check_people_join・check_line_set_qty）。ここは窓に出す目安と字だけ。
import { splitGuardJaOf } from "@/lib/nox/register/line-split"; // ★便 B の画面の便（0357）: 柵の 4 語を先に

export const STARTED_AT_FIX_LABEL = "直す";
export const STARTED_AT_PREPAY_NOTE = "先払いの後は開始の時刻を直せません（訂正は取消から）"; // ★門 10（1-a・相談役 12/12 23:40 の字）: 入金が先払いだけの時の断りの字
export const STARTED_AT_FIX_TITLE = "着席の時刻を直す";
export const STARTED_AT_FIX_NOTE = "着席の時刻を直すと延長を数え直します（入金の前だけ）。";
export const LEAVE_COPIED_JA = "途中でお帰りの方の会計に写した分があるため、時間を戻す・延長を消す操作はできません";
export const JOIN_ASK_TITLE = "セットを足しますか";
export const JOIN_ASK_ADD = "セットを足す";
export const JOIN_ASK_ONLY = "人数だけ";
export const LINE_QTY_LABEL = "人数を直す";
export const END_AT_LABEL = "先払い"; // ★12/9（Agoora「先払いでいい」）: 前の名前「◯時で終わり」
export const OVERSTAY_STAYED = "まだいらっしゃる";
export const OVERSTAY_LEFT = "帰りました";

/** 0 時をまたぐ営業：時刻（HH:MM）を、基準の時刻（入店）から見た 24 時間の中の時刻に読む。基準より前の 12 時間は「基準より前」（clampable）。 */
export function timeNearOf(hhmm: string, baseMs: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim()); if (!m) return null;
  const h = Number(m[1]), mi = Number(m[2]); if (h > 23 || mi > 59) return null;
  const d = new Date(baseMs); d.setHours(h, mi, 0, 0);
  let t = d.getTime();
  while (t < baseMs - 12 * 3600_000) t += 24 * 3600_000;
  while (t >= baseMs + 24 * 3600_000) t -= 24 * 3600_000;
  return t;
}

/** 着席の時刻を直す窓の時刻：今より先・入店の営業日の外（入店から ±12 時間の外）は不可（T-4）。返り：ms と断りの字 */
export function startedAtFixOf(hhmm: string, startMs: number, nowMs: number): { ms: number | null; err: string | null } {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim()); if (!m) return { ms: null, err: "時刻を入れてください" };
  const h = Number(m[1]), mi = Number(m[2]); if (h > 23 || mi > 59) return { ms: null, err: "時刻を入れてください" };
  const d = new Date(nowMs); d.setHours(h, mi, 0, 0); let t = d.getTime();
  if (t > nowMs) t -= 24 * 3600_000;
  if (Math.abs(t - startMs) > 12 * 3600_000) return { ms: null, err: "営業日が変わる直しはできません" };
  if (t > nowMs) return { ms: null, err: "今より先の時刻にはできません" };
  return { ms: t, err: null };
}

/** 自動延長の店の延長の回数（check_time_charge_apply と同じ数え方＝完了分・セットの後の延長の分ごとの切上げ） */
export function extBlocksOf(startMs: number, endMs: number, setMin: number, extMin: number): number {
  const d = Math.max(0, Math.floor((endMs - startMs) / 60_000));
  return d <= setMin ? 0 : Math.floor((d - setMin + extMin - 1) / extMin);
}

/** 帰る時刻の読み（0284 の後）：入店より前で、入店が今より先なら入店の時刻で記録（案 A）。今より先は 0285 の後だけ（先払い）。 */
export function leaveTimeOf(hhmm: string, startMs: number, nowMs: number, opts: { allowFuture: boolean; clampFutureStart: boolean; sameMinute?: boolean }): { ms: number | null; clamped: boolean; err: "before_start" | "future" | "bad" | null; sameMinute?: boolean } {
  const t = timeNearOf(hhmm, Math.min(startMs, nowMs));
  if (t == null) return { ms: null, clamped: false, err: "bad" };
  if (t < startMs) {
    if (opts.clampFutureStart && startMs > nowMs) return { ms: startMs, clamped: true, err: null };
    // ★0287（束 E-2 版 2 の a）: 時刻は分まで＝入店（21:33:40）と同じ分（21:33）は入店の時刻で記録（サーバも同じ分を通す）。字は出さない（同じ分＝入店の時刻）
    if (opts.sameMinute && Math.floor(t / 60_000) === Math.floor(startMs / 60_000)) return { ms: startMs, clamped: false, err: null, sameMinute: true };
    return { ms: null, clamped: false, err: "before_start" };
  }
  if (t > nowMs + 60_000 && !opts.allowFuture) return { ms: null, clamped: false, err: "future" };
  if (t > startMs + 24 * 3600_000) return { ms: null, clamped: false, err: "bad" };
  return { ms: t, clamped: false, err: null };
}
export const leaveClampNoteOf = (startHm: string): string => `セットの開始（${startHm}）より前です。開始の時刻で記録します`;
export const leaveFutureNoteOf = (hm: string): string => `${hm}までの分を先にいただきます`;

/** 先の時刻の帰る（0284）で会計 B〜F に先に作る延長の目安（サーバの式の鏡＝自動の店はまだ行の無いブロック・手動の店は要る数 − A の延長の行の数）。額は伝票の延長の額（時間帯の額はサーバ） */
export function leaveFutureExtOf(a: { startMs: number; leftMs: number; nowMs: number; setMin: number; extMin: number; extFee: number; n: number; auto: boolean; haveAutoBlocks: number; haveManualLines: number; personUnit: boolean; extend: boolean }): { blocks: number; subtotal: number } {
  if (a.leftMs <= a.nowMs + 60_000 || !a.personUnit || !a.extend || a.extFee <= 0) return { blocks: 0, subtotal: 0 };
  const mins = (a.leftMs - a.startMs) / 60_000;
  const need = mins <= a.setMin ? 0 : Math.ceil((mins - a.setMin) / a.extMin);
  const blocks = Math.max(0, need - (a.auto ? a.haveAutoBlocks : a.haveManualLines));
  return { blocks, subtotal: blocks * a.extFee * a.n };
}

/** 時刻を過ぎた先払い（帯）＝先払いの記録で、答えが無く、先にもらった所の時刻が今以前の物。卓の全員は end_at。 */
export type LeaveRow = { id: string; mode: string; n: number; left_at: string; pay_group: string | null; paid_until?: string | null; prepaid?: boolean | null; settled_at?: string | null };
export function overstayDueOf(leaves: readonly LeaveRow[], endAt: string | null | undefined, endSettledAt: string | null | undefined, nowMs: number): { leaves: LeaveRow[]; table: boolean } {
  const ls = leaves.filter((l) => l.prepaid && !l.settled_at && l.paid_until && new Date(l.paid_until).getTime() <= nowMs);
  const table = !!endAt && !endSettledAt && new Date(endAt).getTime() <= nowMs;
  return { leaves: ls, table };
}
export const overstayBannerOf = (hm: string): string => `${hm}を過ぎました`;
/** ★束 E-2 版 2 の d：帯が 2 本以上の時に、どの方の分かを書く（会計の名前・人数・帰る時刻）。卓の全員は「卓の全員」 */
export const overstayWhoOf = (r: { group: string | null; n: number; hm: string; table: boolean }): string => (r.table ? `卓の全員（${r.n}名・${r.hm}まで先払い）` : `会計 ${r.group ?? "—"}・${r.n}名・${r.hm}に帰る方`);
/** ★P（12/9・Agoora「あるべき形でいい」・相談役の答え 1〜8）: 先払いの札（卓一覧と卓の画面の中）。字と色だけ（額・延長の数え方は変えない＝権威はサーバ）。
 *  endAt＝checks.end_at（卓の全員の先払いの時刻）・endSettledAt＝帯の答えの印・paidA＝会計 A に入金が 1 件でもある（画面の aGate と同じ判定・答え 1）。
 *  - end_at が無い → null（今の札＝timeStatusOf のまま）
 *  - 時刻の前：入金あり「先払い済み・HH:MMまで あとN分」（N＝切上げ＝ちょうど 1 分前は 1）／入金なし「HH:MMまで（未入金）」（答え 2）
 *  - 時刻になった（今 ≥ end_at＝overstayDueOf と同じ境目）で答えが無い：「居続け N分」（N＝切捨て＝ちょうどは 0）・入金なしは「居続け N分（未入金）」＝目立つ色
 *  - 答えた後（end_settled_at あり）：数えない「先払い済み・HH:MMまで」／「HH:MMまで（未入金）」。「まだいらっしゃる」で先の時刻まで足した後は end_at が進む＝新しい時刻から数え直す（答え 4）
 *  札は卓の全員だけ（途中で帰る方の check_leaves は出さない＝答え 5）・手動の店も同じ字（答え 8） */
export type PrepayBadge = { kind: "paid" | "unpaid" | "over" | "settled"; tone: "ok" | "bad"; label: string; min: number | null };
const hmOfP = (ms: number): string => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export function prepayBadgeOf(a: { endAt: string | null | undefined; endSettledAt: string | null | undefined; paidA: boolean; nowMs: number }): PrepayBadge | null {
  if (!a.endAt) return null;
  const endMs = new Date(a.endAt).getTime(); if (!Number.isFinite(endMs)) return null;
  const head = a.paidA ? `先払い済み・${hmOfP(endMs)}まで` : `${hmOfP(endMs)}まで（未入金）`;
  if (a.endSettledAt) return { kind: "settled", tone: "ok", label: head, min: null };
  if (endMs <= a.nowMs) { const m = Math.floor((a.nowMs - endMs) / 60_000); return { kind: "over", tone: "bad", label: `居続け ${m}分${a.paidA ? "" : "（未入金）"}`, min: m }; }
  const m = Math.ceil((endMs - a.nowMs) / 60_000);
  return a.paidA ? { kind: "paid", tone: "ok", label: `${head} あと${m}分`, min: m } : { kind: "unpaid", tone: "ok", label: head, min: m };
}
/** ★P 案 甲（相談役の答え 3）: 入金の無い卓の帯の「まだいらっしゃる」＝check_overstay_add（入金の前は 'use end_at'）でなく check_set_end_at に回す。
 *  何時までが今より先＝その時刻（先にいただく分を足す）・今以前＝null（先払いの時刻を取り消す＝反映が今まで数える）。お金の式は触らない（今ある関数の今ある道だけ） */
export const stayEndAtOf = (untilMs: number, nowMs: number): string | null => (untilMs > nowMs ? new Date(untilMs).toISOString() : null);
export const STAY_UNPAID_NOTE = "まだ入金がありません。今より先の時刻ならその時刻までの分にし、今の時刻か前なら先払いの時刻を外して今まで数えます（額は会計で出ます）。";
export const STAY_UNPAID_SAVE = "時刻を保存";
/** ★P 版 2（相談役の答え 3）: 手動の店の窓の字（推奨の 1 本＝時計で額を足さない店なので「今まで数えます」を言わない） */
export const STAY_UNPAID_NOTE_MANUAL = "まだ入金がありません。今より先の時刻ならその時刻までにします。今の時刻か前なら先払いの時刻を外します。延長は延長のボタンで足してください。";
/** ★P 版 2（相談役の答え 2）: 何時までが今の時刻か前（＝先払いの時刻を外す道）の時に、保存の前に窓に出す 1 行。手動の店は前半だけ（時計で数え直さない） */
export const STAY_UNPAID_DROP = "先払いの時刻を外します。今までの分を数え直します。";
export const STAY_UNPAID_DROP_MANUAL = "先払いの時刻を外します。";
/** ★P 版 3（相談役の問い 2・3 の答え）: 「まだいらっしゃる」の窓の何時までの初めの値（ms・null＝空）。
 *  卓の全員で会計 A に入金が無く先払いの時刻がある＝先払いの時刻＋延長 n 回分（n ≥ 1）のうち、今より後になる最初の時刻
 *  （窓は分まで＝分に切り捨てた時刻が今より後。何も変えずに保存を押してもその時刻までになる＝先払いは外れない・外す時の 1 行は出ない）。
 *  延長の分が 0 か空の店・入店から 24 時間（サーバの柵＝started_at＋24 時間まで）を超える時＝null（空＝時刻を入れるまで保存できない）。
 *  ほか（入金のある卓・途中で帰る方・先払いの時刻が無い）＝今のまま「今」 */
export function stayUntilInitOf(a: { table: boolean; paidA: boolean; endAt: string | null | undefined; extMin: number | null | undefined; startedAt: string; nowMs: number }): number | null {
  if (!a.table || a.paidA || !a.endAt) return a.nowMs;
  const endMs = new Date(a.endAt).getTime(); if (!Number.isFinite(endMs)) return a.nowMs;
  const ext = a.extMin ?? 0; if (!(ext > 0)) return null;
  const floorMin = (ms: number) => Math.floor(ms / 60_000) * 60_000;
  let n = Math.max(1, Math.floor((a.nowMs - endMs) / (ext * 60_000)));
  while (floorMin(endMs + n * ext * 60_000) <= a.nowMs) n++;
  const t = floorMin(endMs + n * ext * 60_000);
  const startMs = new Date(a.startedAt).getTime();
  if (!Number.isFinite(startMs) || t > startMs + 24 * 3600_000) return null;
  return t;
}
/** ★P 版 3（相談役の答え 3）: 初めの値が空の時（延長の分が 0 か空の店・24 時間を超える時）に、時刻の欄の下に出す字 */
export const STAY_UNPAID_NEED_TIME = "何時までかを入れてください。";
/** ★束 E-2 版 2 の e：答えの無い先払いがある間の「会計を完了」の止めの字 */
export const CLOSE_BLOCK_OVERSTAY_JA = "時刻を過ぎた先払いの答えがありません（上の帯で「帰りました」か「まだいらっしゃる」を押してください）";
/** ★束 E-2 版 2 の f：新しい版の伝票（ext_rule_ver=2）で回に結ばれる行（サーバの 'use ext cancel'＝m0280 の check_remove_line の鏡）＝「削除」でなく延長の回の取消から */
export const extLineOfV2 = (l: { fee_kind?: string | null; time_auto?: boolean | null; kind?: string }): boolean =>
  l.fee_kind === "ext_hon_shimei" || l.fee_kind === "ext_jonai_shimei" || (!l.time_auto && (l.fee_kind === "extension" || (l.fee_kind === "vip_charge" && l.kind === "charge")));
// ★EXT2 版 2（night_1210・V2＝画面の字・案＝決め待ち EXT2-D2）: 削除の title は「新しい版」の字を店に出さない（段 3 の後は全店が新しい版になるため）
export const EXT_V2_REMOVE_JA = "延長の行は、会計タブの「延長の回」から回ごとに取り消します（取り消した回は記録に残ります）";
/** ★EXT2 版 2（V2・U2＝版で出し分け・案）: 新しい版の伝票（ext_rule_ver=2）で延長パターンを切り替えた時の字。前の版の伝票は今の字のまま（register-board.tsx の中・p173 (1-2) の pin） */
export const extSwitchDoneV2Of = (label: string): string => `延長パターンを「${label}」に切り替えました。次の延長から新しい単価です（もう付いた延長の額はそのままです）`;
export const EXT_SWITCH_TITLE_V2 = "自動延長の延長パターン（切り替えると次の延長から新しい単価になります）";
export const EXT_SWITCH_BAD_RULE_V2 = "延長が始まった後は、同じ長さのパターンにだけ切り替えられます";

/** 「＋」の窓を出すか（0283 の後）：人数単位のセットで額のある伝票だけ（ほかは人数だけ） */
export const joinAskOf = (c: { set_unit?: string | null; time_per: string; set_fee: number }): boolean => (c.set_unit ?? c.time_per) === "person" && c.set_fee > 0;
/** 「人数を直す」を出す行（0283・★0286 で VIP の行も）：セットの行と延長の行と VIP の行で、人数単位の物（サーバの check_line_set_qty の対象と同じ）。
 *  VIP：入店の VIP チャージ（自動の行）＝伝票の vip_charge_unit・VIP 料金（延長）（手の行）＝伝票の vip_ext_snap の unit・vipOn＝旗 0286 */
export const lineQtyFixableOf = (l: { fee_kind?: string | null; time_auto?: boolean | null }, c: { set_unit?: string | null; ext_unit?: string | null; time_per: string; vip_charge_unit?: string | null; vip_ext_snap?: { unit?: string | null } | null }, vipOn = false): boolean =>
  (l.fee_kind === "set" && (c.set_unit ?? c.time_per) === "person") || (l.fee_kind === "extension" && (c.ext_unit ?? c.time_per) === "person")
  || (vipOn && l.fee_kind === "vip_charge" && (l.time_auto ? c.vip_charge_unit === "person" : c.vip_ext_snap?.unit === "person"));

/** 明細の「削除」を先に止める（頼み 2-c・0281 の柵の鏡）：この行から写した行の会計に入金がある／block_no のある時間の行で写した行がある。字は版 5 と同じ */
export function removeBlockedByCopyOf(line: { id: string; block_no?: number | null }, copies: readonly { leave_src_line_id?: string | null; pay_group: string }[], paidGroups: ReadonlySet<string>): "group paid" | "time line" | null {
  const mine = copies.filter((c) => c.leave_src_line_id === line.id);
  if (!mine.length) return null;
  if (mine.some((c) => paidGroups.has(c.pay_group || "A"))) return "group paid";
  if (line.block_no != null) return "time line";
  return null;
}

/** 断りの字（E-2 の関数） */
export function e2ErrJa(msg: string | undefined): string | null {
  const m = msg ?? "";
  { const s = splitGuardJaOf(m); if (s) return s; } // ★便 B の画面の便（0357）
  if (m.includes("leave copied")) return LEAVE_COPIED_JA;
  if (m.includes("below prepaid")) return "先にいただいた額より会計が下がるため、この操作はできません（訂正は取消から）"; // ★案 Y（12/9）（決め 11）＝leave-y.ts の LEAVE_Y_BELOW_PREPAID_JA と同じ字
  if (m.includes("has leave share")) return "途中でお帰りの方の分を入金の会計に分けた伝票は、着席の時刻を直せません";
  if (m.includes("has ext cancel")) return "延長を取り消した伝票は、着席の時刻を直せません";
  if (m.includes("bad started_at")) return "着席の時刻は、今より前で同じ営業日の中、途中でお帰りの時刻より前にしてください";
  if (m.includes("bad end_at")) return "終わりの時刻は、今より先で入店から 24 時間の中にしてください";
  if (m.includes("bad until")) return "時刻は、先にいただいた時刻より後にしてください";
  if (m.includes("use end_at")) return "入金の前は「先払い」で時刻を動かしてください";
  if (m.includes("no end_at")) return "終わりの時刻が決まっていません";
  if (m.includes("overstay unanswered")) return "時刻を過ぎた先払いの答えがありません（帯から答えてください）";
  if (m.includes("no join set")) return "この伝票はセットを足せません（人数だけ変えます）";
  if (m.includes("bad qty")) return "人数は 1〜50 名で入れてください";
  if (m.includes("bad line")) return "この行は人数を直せません（人数単位のセットと延長の行だけ）";
  if (m.includes("bad idem key")) return "送り直しの印が合いません。画面を開き直してください";
  return null;
}

/** ★字の便 2（延長の窓・題 E）: 居続けの窓の状態（説明は［？］NX-0449 へ） */
export const STAY_UNPAID_STATE = "まだ入金がありません";
