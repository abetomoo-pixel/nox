// ★過去の伝票を見る（相談役 12/3 13:44・Agoora の承認・束 N1 の次）: レジの「会計済みの伝票」の一覧を広げる＝明細・入金・指名・領収書の再発行・卓／お客様／キャストで絞る。
//   DB を知らない（読みは closed-checks-panel.tsx／past-check-detail.tsx）。mig なし・お金の式に触れない（金額は DB の凍結値を出すだけ・足し算は表示の計だけ）。
//   読む表と RLS（最後の定義）: checks・check_lines・check_nominations・payments＝0201e3_policy_initplan.sql（日付と status の絞りは無い）／
//     check_customers＝0153_customers_keep.sql:71-76／customers＝0023_f3a2_customers.sql:96-107（スタッフは顧客の権限のある人だけ名前が読める）／
//     receipt_issues＝0099_receipt_issues.sql:57-61（オーナー・自店の店長だけ）。
import { addDays, bizDateOf, bizDateRange } from "@/lib/nox/biz-date";
import { mdJa } from "@/lib/nox/register/closed-void";

/** 期間（選んだ営業日から遡る日数）。1＝その日だけ（今までの形） */
export const PAST_RANGE_DAYS = [1, 7, 31] as const;
export type PastRangeDays = (typeof PAST_RANGE_DAYS)[number];
export const pastRangeLabel = (n: PastRangeDays) => (n === 1 ? "この日だけ" : `${n}日分`);
/** 1 回に読む上限（超えたら期間を短くしてもらう） */
export const PAST_LIMIT = 300;

/** 選んだ営業日 day を最後の日として n 日分の [start, end)＝伝票は started_at で営業日に帰属（bizDateRange と同じ規則） */
export function pastRangeOf(day: string, days: PastRangeDays, cutoffHm: string): { fromDay: string; startIso: string; endIso: string } {
  const fromDay = addDays(day, -(days - 1));
  return { fromDay, startIso: bizDateRange(fromDay, cutoffHm).startIso, endIso: bizDateRange(day, cutoffHm).endIso };
}

/** ★取り消した伝票（void）を誰に見せるか＝案 A（相談役 12/3 13:59 決め 1・店長以上に「取消済み」として見せる・スタッフには出さない）。
 *  会計の前に取り消した伝票（closed_at なし）も同じ扱い（status 'void' で読む）。案 B（見せない）にするなら false を返すだけ（読みの status も closed だけに戻る） */
export function pastVoidVisibleOf(isManagerUp: boolean): boolean {
  return isManagerUp;
}

export type PastCust = { id: string; name: string | null };
export type PastRow = {
  id: string; seat_id: string | null; started_at: string; closed_at: string | null; total: number;
  status: "closed" | "void"; people: number | null; voided_at: string | null; void_reason: string | null;
  castIds: string[]; custs: PastCust[];
};
type RawEmb<T> = T | T[] | null | undefined;
const arr = <T,>(v: RawEmb<T>): T[] => (Array.isArray(v) ? v : v ? [v] : []);
/** PostgREST の埋め込み（check_nominations(cast_id)・check_customers(customer_id, position, customers(name))）を平らに */
export function pastRowOf(raw: {
  id: string; seat_id: string | null; started_at: string; closed_at: string | null; total: number; status: string;
  people?: number | null; voided_at?: string | null; void_reason?: string | null;
  check_nominations?: RawEmb<{ cast_id: string }>;
  check_customers?: RawEmb<{ customer_id: string; position?: number | null; customers?: RawEmb<{ name: string | null }> }>;
}): PastRow {
  const noms = arr(raw.check_nominations).map((n) => n.cast_id);
  const cs = arr(raw.check_customers).slice().sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((c) => ({ id: c.customer_id, name: arr(c.customers)[0]?.name ?? null }));
  return {
    id: raw.id, seat_id: raw.seat_id, started_at: raw.started_at, closed_at: raw.closed_at, total: raw.total,
    status: raw.status === "void" ? "void" : "closed", people: raw.people ?? null, voided_at: raw.voided_at ?? null, void_reason: raw.void_reason ?? null,
    castIds: Array.from(new Set(noms)), custs: cs,
  };
}

export type PastFilter = { seatId: string; castId: string; customerId: string };
export const PAST_FILTER_NONE: PastFilter = { seatId: "", castId: "", customerId: "" };
/** 絞り（空＝絞らない）。キャスト＝その伝票に指名・着席の行がある人（フリーの着席も含む） */
export function filterPastRows(rows: readonly PastRow[], f: PastFilter): PastRow[] {
  return rows.filter((r) => (!f.seatId || r.seat_id === f.seatId)
    && (!f.castId || r.castIds.includes(f.castId))
    && (!f.customerId || r.custs.some((c) => c.id === f.customerId)));
}
export const pastFilterActive = (f: PastFilter) => !!(f.seatId || f.castId || f.customerId);

/** 絞りの選び肢＝読んだ伝票に出てくる物だけ（名前の読めないお客様は出さない＝customers の RLS） */
export function pastFilterOptionsOf(rows: readonly PastRow[], seats: readonly { id: string; name: string }[], casts: readonly { id: string; name: string }[]) {
  const seatIds = new Set(rows.map((r) => r.seat_id).filter((x): x is string => !!x));
  const castIds = new Set(rows.flatMap((r) => r.castIds));
  const custs = new Map<string, string>();
  for (const r of rows) for (const c of r.custs) if (c.name) custs.set(c.id, c.name);
  return {
    seats: seats.filter((s) => seatIds.has(s.id)).map((s) => ({ id: s.id, name: s.name })),
    casts: casts.filter((c) => castIds.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
    customers: Array.from(custs, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "ja")),
    hiddenCustomers: rows.some((r) => r.custs.some((c) => !c.name)),
  };
}

/** ★決め 4（相談役 12/3 13:59）: キャストの名前。在籍中＝名前のまま・辞めた人（casts.is_active false）＝名前の後ろに「（退店）」・読めない人＝「（不明）」 */
export const PAST_LEFT_SUFFIX = "（退店）";
export function pastCastNameOf(id: string | null, active: readonly { id: string; name: string }[], left: readonly { id: string; name: string }[]): string {
  const a = active.find((c) => c.id === id); if (a) return a.name;
  const l = left.find((c) => c.id === id); if (l) return l.name + PAST_LEFT_SUFFIX;
  return "（不明）";
}
/** 名前を読み足す人＝伝票に出てくるのに、レジの名簿（在籍中だけ）に居ない人 */
export const pastMissingCastIdsOf = (rows: readonly PastRow[], active: readonly { id: string }[]) =>
  Array.from(new Set(rows.flatMap((r) => r.castIds))).filter((id) => !active.some((c) => c.id === id));

/** ★決め 2: 読んだ行（上限＋1 件まで）を上限で切る。切れた＝上限より多く読めた時だけ（ちょうど上限は切れていない） */
export function pastCutOf<T>(all: readonly T[]): { list: T[]; over: boolean } {
  return { list: all.slice(0, PAST_LIMIT), over: all.length > PAST_LIMIT };
}

/** ★決め 2: 300 件で切れた時の字（一覧の上の黄色の帯）＝どこまで出ているかを言う。oldest＝出ている中で一番古い伝票 */
export function pastOverTextOf(oldest: Pick<PastRow, "started_at">, cutoffHm: string): string {
  const t = new Date(oldest.started_at).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit" });
  return `この期間の伝票は ${PAST_LIMIT} 件より多いので、一覧は ${PAST_LIMIT} 件で切れています（出ているのは新しい方から ${mdJa(pastRowDayOf(oldest, cutoffHm))}の営業日 ${t} の伝票まで）。それより前は、期間を短くするか営業日を選び直してください。`;
}

/** 行の営業日（伝票は started_at で帰属） */
export const pastRowDayOf = (r: Pick<PastRow, "started_at">, cutoffHm: string) => bizDateOf(r.started_at, cutoffHm);
/** 伝票の取消を出せる行＝店長以上・会計済み・今日の営業日の伝票だけ（裁定514-2・526・527・食い違い 39 の線のまま） */
export const pastVoidableOf = (r: Pick<PastRow, "status" | "started_at">, isManagerUp: boolean, todayBiz: string, cutoffHm: string) =>
  isManagerUp && r.status === "closed" && pastRowDayOf(r, cutoffHm) === todayBiz;

/** 一覧の頭の字 */
export function pastListNoteOf(a: { days: PastRangeDays; fromDay: string; day: string; shown: number; read: number; over: boolean; filtered: boolean; hiddenCustomers: boolean; voidVisible: boolean }): string {
  const span = a.days === 1 ? `${mdJa(a.day)}の営業日` : `${mdJa(a.fromDay)}〜${mdJa(a.day)}の営業日`;
  const n = a.filtered ? `${a.read} 件のうち ${a.shown} 件` : `${a.shown} 件`;
  return `${span}・${n}${a.over ? `（${PAST_LIMIT} 件で切れています）` : ""}。`
    + (a.hiddenCustomers ? "お客様の名前は、顧客の権限のある人にだけ出ます。" : "")
    + (a.voidVisible ? "取り消した伝票は「取消済み」で出ます（売上・入金には入りません）。" : "");
}

export const PAY_METHOD_JA: Record<string, string> = { cash: "現金", card: "カード", ar: "売掛", other: "その他" };
export const payMethodJa = (m: string, detail?: string | null) => (PAY_METHOD_JA[m] ?? m) + (detail ? `（${detail}）` : "");
export const NOM_KIND_JA: Record<string, string> = { hon: "本指名", jonai: "場内", free: "フリー" };
export const nomKindJa = (k: string | null | undefined, dohan: boolean) => (NOM_KIND_JA[k ?? "free"] ?? (k ?? "")) + (dohan ? "・同伴" : "");
export const pastStatusJa = (s: PastRow["status"]) => (s === "void" ? "取消済み" : "会計済み");

export type PastLine = { id: string; kind: string; pay_group: string; name_snapshot: string; unit_price_snapshot: number; qty: number; line_total: number; cast_id: string | null; customer_id?: string | null };
export type PastPayment = { pay_group: string; method: string; amount: number; tendered: number | null; method_detail: string | null; paid_at: string };
/** 明細を会計（pay_group）ごとに（並びは A, B, …・行の順は読んだ順のまま）。計は line_total の足し算だけ（サービス料・税は伝票の合計にだけ入っている） */
export function pastLinesByGroupOf(lines: readonly PastLine[]): { group: string; lines: PastLine[]; sum: number }[] {
  const m = new Map<string, PastLine[]>();
  for (const l of lines) (m.get(l.pay_group) ?? m.set(l.pay_group, []).get(l.pay_group)!).push(l);
  return Array.from(m.keys()).sort().map((g) => ({ group: g, lines: m.get(g)!, sum: m.get(g)!.reduce((s, l) => s + l.line_total, 0) }));
}
export const pastPaidSumOf = (ps: readonly PastPayment[]) => ps.reduce((s, p) => s + p.amount, 0);
/** 伝票の中身の窓の下の注（合計と明細の計が違う訳） */
export const PAST_TOTAL_NOTE = "伝票の合計は、会計の時に出したサービス料・税・端数の処理を含んだ額です（明細の計とは違うことがあります）。";
/** 領収書の欄（店長未満）の字＝receipt_issues の RLS がオーナー・店長だけ */
export const PAST_RECEIPT_STAFF_NOTE = "発行した領収書の一覧と再発行は店長以上です。まだ出していない分は「領収書を出す」から出せます。";
