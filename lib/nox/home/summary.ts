// ★ホームの便（相談役 12/24 17:35）: 店長・経営者のホームの数（DB を知らない純関数）。
//   お金の式はどれも今ある所と同じ＝売上は日報の 4 つの足し算（分析・日報と同じ）・人件費率と確定の月は labor-cost・按分売上は cast-sales。ここで新しい計算は作らない。
import { businessHoursStatus, bizDayParts, type BusinessHourRow } from "@/lib/nox/business-hours";
import { hm2min } from "@/lib/nox/shift-time";
import { finalRunOf } from "@/lib/nox/payroll/labor-cost";

export type HomeDaily = { biz_date: string; cash: number; card_gross: number; uri: number; other: number; slips?: number | null; reopened_at?: string | null; reclosed_at?: string | null };
export const dailySalesOf = (r: HomeDaily): number => r.cash + r.card_gross + r.uri + r.other;
export const sumDailyOf = (rows: readonly HomeDaily[]): number => rows.reduce((a, r) => a + dailySalesOf(r), 0);

/** 目標の行。目標が無い（null・0）＝pct も rest も null（率も棒も出さない）。届いた後は rest が 0 以下 */
export function goalOf(sales: number, target: number | null): { pct: number | null; bar: number; rest: number | null } {
  if (target === null || !(target > 0)) return { pct: null, bar: 0, rest: null };
  return { pct: Math.round((sales / target) * 1000) / 10, bar: Math.max(0, Math.min(100, (sales / target) * 100)), rest: target - sales };
}
/** 全店の目標＝全部の店に目標がある時だけ足す（1 店でも無ければ null＝率を出さない） */
export const sumTargetsOf = (ts: readonly (number | null)[]): number | null => (ts.length > 0 && ts.every((t) => t !== null && t > 0) ? ts.reduce<number>((a, t) => a + (t ?? 0), 0) : null);

/** 前月同期＝前月の頭から、今月の締め済みの日数ぶん（分析と同じ） */
export const prevSameOf = (prev: readonly HomeDaily[], days: number): number => sumDailyOf([...prev].sort((a, b) => a.biz_date.localeCompare(b.biz_date)).slice(0, days));
/** 前と比べた率の字。前が 0 なら「—」（0 で割らない） */
export function diffTextOf(cur: number, prev: number): string {
  if (!(prev > 0)) return "—";
  const p = Math.round(((cur - prev) / prev) * 1000) / 10;
  return p === 0 ? "±0%" : `${p > 0 ? "+" : ""}${p}%`;
}
export const perOf = (sum: number, n: number): number | null => (n > 0 ? Math.round(sum / n) : null);
/** 日ごとの合計（全店の時は同じ日を足す）・日付の順 */
export function barsOf(rows: readonly HomeDaily[]): { day: string; sales: number }[] {
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.biz_date, (m.get(r.biz_date) ?? 0) + dailySalesOf(r));
  return [...m].map(([day, sales]) => ({ day, sales })).sort((a, b) => a.day.localeCompare(b.day));
}
export const peakBarOf = (bars: readonly { day: string; sales: number }[]) => bars.reduce<{ day: string; sales: number } | null>((b, x) => (!b || x.sales > b.sales ? x : b), null);

/** 本日の売上＝締めた後（解除中でない）は日報の行・締める前は会計済みの伝票の支払いの合計（日報の当日の売上のカードと同じ選び方） */
export function todaySalesOf(report: HomeDaily | null, payments: readonly { amount: number }[]): { sales: number; closed: boolean } {
  if (report && !(report.reopened_at && !report.reclosed_at)) return { sales: dailySalesOf(report), closed: true };
  return { sales: payments.reduce((a, p) => a + p.amount, 0), closed: false };
}

/** 売掛＝残高（元の額 − 天引き − 回収）と人数。客の名が無い売掛は人数に入れず件数で分ける */
export type HomeAr = { customer_id: string | null; amount: number; deducted_amount: number | null; collected_amount: number | null };
export function arOf(rows: readonly HomeAr[]): { open: number; people: number; noName: number } {
  const live = rows.map((r) => ({ id: r.customer_id, left: r.amount - (r.deducted_amount ?? 0) - (r.collected_amount ?? 0) })).filter((r) => r.left > 0);
  return { open: live.reduce((a, r) => a + r.left, 0), people: new Set(live.filter((r) => r.id).map((r) => r.id)).size, noName: live.filter((r) => !r.id).length };
}

/** 先月の差引支給額と未払い。確定前＝null（画面は「未確定」）。［支払済み］にした月の未払いは 0（給与の画面と同じ） */
export type HomePayout = { net: number; unpaid: number } | null;
export function payoutOf(runs: readonly { id: string; status: string }[], slips: readonly { net: number }[], paid: readonly { paid_amount: number }[]): HomePayout {
  const fin = finalRunOf(runs);
  if (!fin) return null;
  const net = slips.reduce((a, x) => a + x.net, 0);
  return { net, unpaid: fin.status === "paid" ? 0 : Math.max(0, net - paid.reduce((a, x) => a + x.paid_amount, 0)) };
}
/** 全店＝全部の店が確定している時だけ足す */
export const sumPayoutsOf = (xs: readonly HomePayout[]): HomePayout => (xs.length > 0 && xs.every((x) => x !== null) ? { net: xs.reduce((a, x) => a + x!.net, 0), unpaid: xs.reduce((a, x) => a + x!.unpaid, 0) } : null);

/** 報酬率（見込み）＝給与の試算の報酬 ÷ 本人の按分売上。按分売上が 0 の人は null（画面は「—」） */
export const payRateOf = (gross: number, sales: number): number | null => (sales > 0 ? Math.round((gross / sales) * 1000) / 10 : null);
export type RateRow = { castId: string; name: string; sales: number; gross: number | null; rate: number | null };
/** 試算の行と按分売上の行を 1 人 1 行に（按分売上の多い順・同じなら報酬の多い順）。試算に居ない人の報酬は null */
export function rateRowsOf(preview: readonly { castId: string; castName: string; gross: number }[], sales: readonly { castId: string; name: string; sales: number }[]): RateRow[] {
  const s = new Map(sales.map((x) => [x.castId, x]));
  const rows: RateRow[] = preview.map((p) => ({ castId: p.castId, name: p.castName, sales: s.get(p.castId)?.sales ?? 0, gross: p.gross, rate: payRateOf(p.gross, s.get(p.castId)?.sales ?? 0) }));
  const have = new Set(preview.map((p) => p.castId));
  for (const x of sales) if (!have.has(x.castId)) rows.push({ castId: x.castId, name: x.name, sales: x.sales, gross: null, rate: null });
  return rows.sort((a, b) => b.sales - a.sales || (b.gross ?? 0) - (a.gross ?? 0) || a.name.localeCompare(b.name, "ja"));
}

/** 初期設定の未完了（Agoora 12/24 の 1）＝レシートの印字設定と操作担当 PIN の 2 つを NOX が数える。
 *  レシート＝住所と電話のどちらかが空なら未完了。PIN＝PIN の要る人（staff_pin_status の行）に、まだ無い人が 1 人でもいれば未完了。hrefs＝今ある設定の画面のタブ */
export type SetupItem = { key: "receipts" | "pins"; label: string; href: string };
export const receiptSetOf = (sj: Record<string, unknown> | null | undefined): boolean => ["receipt_address", "receipt_tel"].every((k) => typeof sj?.[k] === "string" && (sj[k] as string).trim() !== "");
/** 行き先（操作担当 PIN の画面）で、その人が登録できる PIN の行だけ＝経営者は全員・店長はスタッフとキャスト（kiosk-pin-panel の［再設定］と同じ決まり）。直せない人のために帯が残り続けないように（12/24 18:25 の B1） */
export const fixablePinsOf = <T extends { role?: string | null }>(pins: readonly T[] | null, isOwner: boolean): T[] | null => (pins ? pins.filter((p) => isOwner || p.role === "staff" || p.role === "cast") : null);
export function setupPendingOf(receiptSet: boolean, pins: readonly { has_pin: boolean }[] | null): SetupItem[] {
  return [
    ...(receiptSet ? [] : [{ key: "receipts" as const, label: "レシートの住所・電話", href: "/master/store-profile?tab=info" }]),
    ...(pins && pins.some((p) => p.has_pin !== true) ? [{ key: "pins" as const, label: "操作担当 PIN の登録", href: "/master/system#pins" }] : []), // 読めない時（null）は数えない
  ];
}

/** 題の右の字「営業前・営業中・営業終了・定休日・臨時休業・臨時営業」。営業時間が無い店は null（日付だけ） */
export function openStateOf(now: Date, hours: readonly BusinessHourRow[], special: { kind: "closed" | "open"; open_hm: string | null; close_hm: string | null } | null, cutoffHm: string): string | null {
  const { dow, minutes } = bizDayParts(now, cutoffHm);
  if (special?.kind === "closed") return "臨時休業";
  const rows = special?.kind === "open" ? [{ dow, is_closed: false, open_hm: special.open_hm, close_hm: special.close_hm }] : [...hours];
  const st = businessHoursStatus(now, rows, cutoffHm);
  if (st.status === "unset") return null;
  if (st.status === "closed") return "定休日";
  if (!st.row?.open_hm || !st.row.close_hm) return null;
  if (st.status === "inside") return "営業中";
  return minutes < hm2min(st.row.open_hm) ? "営業前" : "営業終了";
}

/** 今日の人数（今のホームの「今日のシフト」と同じ数え方＝時間帯ごとの必要人数と、重なるシフトの数） */
export type HomeShift = { cast_id: string; start_hm: string; end_hm: string; status: string };
export type HomeNeed = { dow: number; required: number; from_min: number; to_min: number };
export function staffingOf(shifts: readonly HomeShift[], needs: readonly HomeNeed[], dow: number): { required: number; short: number; bands: (HomeNeed & { short: number })[] } {
  const bands = needs.filter((n) => n.dow === dow && n.required > 0).map((n) => ({ ...n, short: Math.max(0, n.required - shifts.filter((s) => hm2min(s.start_hm) < n.to_min && n.from_min < hm2min(s.end_hm)).length) }));
  return { required: bands.reduce((a, b) => Math.max(a, b.required), 0), short: bands.reduce((a, b) => Math.max(a, b.short), 0), bands };
}
/** 人ごとの今日の印 */
export function presenceOf(status: string | null | undefined): { text: string; tone: "ok" | "bad" | "" } {
  if (status === "shukkin" || status === "dohan") return { text: "出勤済み", tone: "ok" };
  if (status === "late") return { text: "遅刻", tone: "bad" };
  if (status === "absent") return { text: "欠勤", tone: "bad" };
  if (status === "off") return { text: "休み", tone: "" };
  return { text: "出勤前", tone: "" };
}
/** LINE の残り（20 以下は赤・0 は「上限に到達」）と、同じ人数にあと何回送れるか */
export function lineLeftOf(sent: number, limit: number): { left: number; pct: number; low: boolean; label: string } {
  const left = Math.max(0, limit - sent);
  return { left, pct: Math.max(0, Math.min(100, limit > 0 ? (sent / limit) * 100 : 100)), low: left <= 20, label: left > 0 ? `残り ${left.toLocaleString()}通` : "上限に到達" };
}
export const lineTimesTextOf = (left: number, people: number): string => (people <= 0 ? "" : `配信先が${people}人なら、1回で${people}通使います。${left >= people ? `同じ${people}人にあと ${Math.floor(left / people)}回送れます。` : `現在の残りでは${people}人全員に送れません。`}`);
/** ★仮の形（相談役 12/24 18:25・Agoora の返事待ち）: 小計で売上を数える店で、キャスト実績のどのタブを小計にするか。今＝「報酬率」だけ小計（給与と同じ）・「売上」は請求額（分析と同じ額）。
 *  売上も小計にする時は、この 1 行の `tab === "fee" && ` を消す（字と［？ 説明］もこの答えに合わせて変わる） */
export const homeSalesBasisOf = (tab: "sales" | "fee", storeSubtotal: boolean): "due" | "subtotal" => (tab === "fee" && storeSubtotal ? "subtotal" : "due");
