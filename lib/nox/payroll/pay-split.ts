// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 店の設定「支払いの回数」（settings_json.pay_split）と「前半分の支払日」（first_half_pay_day）の純関数（DB を知らない）。
//   締め（確定）は月 1 回のまま・支払いを月 2 回にする（半月の確定は作らない）。
//   ★裁定571（2026-12-02・案 B-1＝半月ごとの独立計算）: 前半分は払う時に源泉を引く＝(P1 − 5,000×D1)×10.21%（関数 first_half_pay_issue_bulk が行に書く）・
//     後半分は月末に (残り − 5,000×D2)×10.21%（lib/nox/pay.ts の firstHalf）。D1＝計算期間のうち 1〜15 日の暦日数・D2＝16 日〜末日。使い残しの控除は回さない。
//     給与の計算が読むのは「前半分の行の和」（core が月 2 回の店だけ読む）＝店の鍵そのものは読まない。
//   鍵が無い店＝月 1 回＝今までと 1 字も同じ画面・同じ応答（新しい窓も新しい字も出ない・新しい読みも走らない）。「途中払い」（mid_pay）とは別の軸。
//   値の集合は mig pay_twice_560 の set_store_profile の検証（'bad pay_split'＝once／twice・'bad first_half_pay_day'＝16〜31 の整数か null）と同じ。
//   行は daily_pays の kind 'advance'（今の前払と同じ道）＋ purpose 'first_half'。払い方＝method（cash／transfer／other・null＝現金の扱い）。

export type PaySplit = "once" | "twice";
export const PAY_SPLIT_OPTIONS: ReadonlyArray<readonly [PaySplit, string]> = [["once", "月 1 回"], ["twice", "月 2 回（1〜15 日の分を月の途中に支払う）"]];
/** 欠損・ほかの値＝月 1 回 */
export function paySplitOf(settings: Record<string, unknown> | null | undefined): PaySplit {
  return settings?.pay_split === "twice" ? "twice" : "once";
}
export const FIRST_HALF_PAY_DAY_MIN = 16;
export const FIRST_HALF_PAY_DAY_MAX = 31;
/** 前半分の支払日（当月の 16〜31 日・31＝月末）。鍵なし・範囲の外＝null（案内を出さない） */
export function firstHalfPayDayOf(settings: Record<string, unknown> | null | undefined): number | null {
  const v = settings?.first_half_pay_day;
  return typeof v === "number" && Number.isInteger(v) && v >= FIRST_HALF_PAY_DAY_MIN && v <= FIRST_HALF_PAY_DAY_MAX ? v : null;
}
export const FIRST_HALF_PAY_DAY_ERR = "前半分の支払日は 16〜31 の整数で入力してください（31 は月末・空欄は決めない）";
/** 入力欄（字）→ 保存する値。空欄＝null（鍵を消す）・16〜31 の整数だけ通す */
export function firstHalfPayDayInputOf(text: string): { ok: true; value: number | null } | { ok: false; err: string } {
  const t = text.trim();
  if (t === "") return { ok: true, value: null };
  const n = Number(t);
  if (!/^[0-9]{1,2}$/.test(t) || n < FIRST_HALF_PAY_DAY_MIN || n > FIRST_HALF_PAY_DAY_MAX) return { ok: false, err: FIRST_HALF_PAY_DAY_ERR };
  return { ok: true, value: n };
}

// ── 画面の字（呼び名＝Agoora 2026-11-29「前半分の支払い（1〜15 日）」）──
export const PAY_SPLIT_FIELD_LABEL = "支払いの回数";
export const PAY_SPLIT_FIELD_TIP = "締め（確定）は月 1 回のままです。月 2 回にすると、給与の画面に「前半分の支払い（1〜15 日）」が出ます。前半分は払う時に源泉を引き、残りは月末の給与で払います";
export const FIRST_HALF_PAY_DAY_LABEL = "前半分の支払日";
export const FIRST_HALF_PAY_DAY_TIP = "表示と案内に使います・空欄でもかまいません"; // ★字の便 1（判定 21・紙 2-8）: 範囲（16〜31・31 は月末）は断りの字 FIRST_HALF_PAY_DAY_ERR へ
export const FIRST_HALF_LABEL = "前半分の支払い（1〜15 日）";
export const FIRST_HALF_PAID_LINE_LABEL = "前半分 支払済み";
export const FIRST_HALF_SHORT_LABEL = "前半分";

export type PayMethod = "cash" | "transfer" | "other";
export const PAY_METHOD_OPTIONS: ReadonlyArray<readonly [PayMethod, string]> = [["cash", "現金"], ["transfer", "振込"], ["other", "その他"]];
export const payMethodLabelOf = (m: string | null | undefined): string => (m === "transfer" ? "振込" : m === "other" ? "その他" : "現金");
/** 日報の現金支払に数える行か（払い方が現金・列が空＝今までの行＝現金の扱い） */
export const isCashPayMethod = (m: string | null | undefined): boolean => m == null || m === "cash";

/** 対象の月の 1〜15 日（'YYYY-MM-01'〜'YYYY-MM-15'） */
export const FIRST_HALF_LAST_DAY = 15;

// ── ★裁定571（案 B-1）: 源泉の日数を半月で分ける（D1＝計算期間のうち 1〜15 日の暦日数・D2＝16 日〜末日）──
const dayCount = (a: string, b: string): number => (b < a ? 0 : Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86_400_000) + 1);
/** 計算期間 {start, end}（入店日・退店日で期を切った物・同じ月）→ D1／D2。計算期間が空（start が無い）なら期の暦日数 periodDays で D1＝min(15, periodDays)・D2＝残り。
 *  D1 + D2 ＝ 計算期間の暦日数（＝今の源泉の日数）。関数 first_half_pay_issue_bulk の D1 と同じ切り方（SQL は p_period の 1 日〜15 日と casts.joined_on／left_on）。 */
export function halfDaysOf(calc: { start: string; end: string }, periodDays: number): { d1: number; d2: number } {
  if (!calc.start || !calc.end) { const d1 = Math.max(0, Math.min(FIRST_HALF_LAST_DAY, periodDays)); return { d1, d2: Math.max(0, periodDays - d1) }; }
  const ym = calc.start.slice(0, 7);
  const h1End = `${ym}-${String(FIRST_HALF_LAST_DAY).padStart(2, "0")}`, h2Start = `${ym}-${String(FIRST_HALF_LAST_DAY + 1).padStart(2, "0")}`;
  return { d1: dayCount(calc.start, calc.end < h1End ? calc.end : h1End), d2: dayCount(calc.start > h2Start ? calc.start : h2Start, calc.end) };
}
/** ★裁定571-3: 画面と明細の説明の 1 行（警告ではない・赤にしない） */
export const PAY_TWICE_WITHHOLDING_NOTE = "月 2 回払いの源泉は、半月ごとに「(その半月の報酬 − 5,000 円 × その半月の日数) × 10.21%」で計算します。半月のどちらかの報酬が小さい月は、月 1 回払いより源泉が多くなる事があります。";
export const firstHalfRangeOf = (period: string): { from: string; to: string } => ({ from: `${period}-01`, to: `${period}-${String(FIRST_HALF_LAST_DAY).padStart(2, "0")}` });
/** 案内の 1 行（支払日を決めている店だけ）＝「前半分の支払日：毎月 20 日」／31＝「毎月 月末」 */
export function firstHalfPayDayNoteOf(day: number | null): string | null {
  if (day == null) return null;
  return `${FIRST_HALF_PAY_DAY_LABEL}：毎月 ${day === FIRST_HALF_PAY_DAY_MAX ? "月末" : `${day} 日`}`;
}

const yen = (n: number): string => `¥${n.toLocaleString("en-US")}`;

// ── 前半分の窓（給与の画面）の行 ──
/** 画面が額を出せた人＝"daily"（日ごとの算定給与の和）・"per_shift"（出勤回数払い＝回数×額）／出さない人＝"manual"（月給＝店が額を入れる） */
export type FirstHalfMode = "daily" | "per_shift" | "fixed" | "manual"; // ★相談役 12/2 13:33: fixed＝月給（月額 × D1 ÷ 期の暦日数）
export type FirstHalfIssued = { id: string; gross: number; withholding: number; days: number | null; bizDate: string; method: string | null; note: string | null; suggestedGross: number | null };
export type FirstHalfSheetRow = {
  castId: string; castName: string; active: boolean; mode: FirstHalfMode;
  /** ★裁定571: sumDaily＝1〜15 日の日計の和（実績）・estimate＝額面の見込み（sumDaily − 渡した額）・d1＝前半分の源泉の日数・whKind／taxMode＝源泉の見込みの区分（発行の時の源泉は関数が計算する） */
  sumDaily: number | null; alreadyPaid: number; estimate: number | null; cap: number; suggested: number | null; capped: boolean;
  d1: number; whKind: string | null; taxMode: string;
  /** ★裁定572-9: 源泉の額を指定している人の指定額（月の合計）・無い人は null */
  whOverride: number | null;
  shiftCount?: number; perShiftAmount?: number;
  fixedAmount?: number; fixedPeriodDays?: number; dayPerDay?: number; dayFloor?: number; // ★相談役 12/2 13:33
  issued: FirstHalfIssued | null;
};
export type FirstHalfSheet = { enabled: boolean; period: string; storeId: string; payDay: number | null; todayBiz: string | null; finalized: boolean; periodDays: number | null; rows: FirstHalfSheetRow[]; blockers: { castName: string; reason: string }[] };

/** 窓の入力の 1 行（字のまま持つ） */
export type FirstHalfDraftRow = { castId: string; checked: boolean; amount: string; method: PayMethod; note: string };
/** 最初の入力＝額を出せた人は見込みの額（0 円の人はチェックなし・空欄）・月給の人は空欄。発行済み・無効の人はチェックできない */
export function firstHalfDraftOf(rows: readonly FirstHalfSheetRow[]): FirstHalfDraftRow[] {
  return rows.map((r) => {
    const can = r.active && !r.issued && r.suggested != null && r.suggested > 0;
    return { castId: r.castId, checked: can, amount: can ? String(r.suggested) : "", method: "cash" as PayMethod, note: "" };
  });
}
/** 金額欄 → 正の整数 or null（カンマ・円記号・空白は除く） */
export function firstHalfAmountOf(s: string): number | null {
  const t = s.replace(/[,，¥￥円\s]/g, "");
  if (!/^[0-9]{1,9}$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}
/** 見込みの内訳の 1 行（窓の行の下・発行の確かめに出す） */
export function firstHalfBasisTextOf(r: Pick<FirstHalfSheetRow, "mode" | "sumDaily" | "alreadyPaid" | "estimate" | "cap" | "capped" | "shiftCount" | "perShiftAmount" | "fixedAmount" | "fixedPeriodDays" | "d1" | "dayPerDay" | "dayFloor">): string {
  if (r.mode === "manual" || r.sumDaily == null || r.estimate == null) return `月給（期の定額）の人は、額（額面）を店が入れます。上限（今の時点の差引支給額）${yen(r.cap)}`;
  const head = r.mode === "per_shift" ? `1〜15 日の出勤 ${r.shiftCount ?? 0} 回 × ${yen(r.perShiftAmount ?? 0)} とバック・控除の和 ${yen(r.sumDaily)}`
    : r.mode === "fixed" ? `月額 ${yen(r.fixedAmount ?? 0)} × ${r.d1} 日 ÷ ${r.fixedPeriodDays ?? 0} 日（切り捨て）＝ ${yen(r.sumDaily)}` // ★相談役 12/2 13:33
    : r.dayPerDay ? `1〜15 日の日計の和と、日給 ${yen(r.dayPerDay)} × 出勤 ${r.shiftCount ?? 0} 日（${yen(r.dayFloor ?? 0)}）の大きい方 ${yen(r.sumDaily)}`
    : `1〜15 日の日計の和 ${yen(r.sumDaily)}`;
  return `${head} − この月に渡した額 ${yen(r.alreadyPaid)} ＝ 額面 ${yen(r.estimate)}${r.capped ? `（上限＝今の時点の差引支給額 ${yen(r.cap)} に合わせています）` : ""}`; // ★裁定571: 源泉の見込みは引かない（源泉は発行の時に額面から引く＝firstHalfWithholdingLineOf の 1 行）
}
/** 入れた額が上限（今の時点の差引支給額）か、1〜15 日の実績（日計の和）を超えた時の知らせ（止めない・訳を入れてもらう＝裁定571 の決めの問い 3 の今の案） */
export function firstHalfOverCapNoteOf(gross: number | null, cap: number, sumDaily: number | null = null): string | null {
  if (gross != null && gross > cap) return `上限（今の時点の差引支給額 ${yen(cap)}）を超えています。月末の差引支給額がマイナスになります。払うときは訳を入れてください`;
  if (gross != null && sumDaily != null && gross > sumDaily) return firstHalfOverActualTextOf(sumDaily); // ★裁定572-3: 断る（訳では通らない）
  return null;
}
/** ★裁定572-3: 1〜15 日の実績を超える額を断る文（赤・窓／route／関数の断りの和文で同じ文） */
export function firstHalfOverActualTextOf(sumDaily: number | null): string {
  return `1〜15 日の実績${sumDaily != null ? `（日計の和 ${yen(sumDaily)}）` : ""}を超える額は払えません。先に渡す時は「前借り」を使ってください（前借りは月末の給与で返してもらいます）`;
}
/** ★裁定572-9: 源泉の額を指定している人の 1 行（前半分の窓） */
export function firstHalfOverrideLineOf(override: number | null): string | null {
  return override == null ? null : `この人は源泉の額を指定しています（この月の合計 ${yen(override)}）。前半分は式で源泉を引き、後半分の源泉は「指定額 − 前半分の源泉」（0 未満は 0）になります`;
}
/** ★裁定571: 前半分の源泉の見込みの 1 行（額面・源泉・お渡し・日数）。源泉の額は発行の時に関数が計算し直す（この値は画面の見込み） */
export function firstHalfWithholdingLineOf(gross: number | null, w1: number | null, d1: number): string | null {
  if (gross == null || w1 == null) return null;
  return `額面 ${yen(gross)} − 源泉の見込み ${yen(w1)}（1〜15 日の ${d1} 日・控除 5,000 円 × ${d1} 日）＝ お渡し ${yen(gross - w1)}`;
}
/** 見込みの額から直した時の印（訳は任意・上限を超えた時だけ必須） */
export function firstHalfEditedNoteOf(gross: number | null, suggested: number | null): string | null {
  return gross != null && suggested != null && gross !== suggested ? `見込みの額 ${yen(suggested)} から直しています（直した事と元の額は記録に残ります）` : null;
}
export type FirstHalfIssueItem = { castId: string; gross: number; method: PayMethod; note: string | null; /** ★裁定571: 源泉の見込み（確かめの文だけに使う・route へは送らない＝関数が計算し直す） */ w1Est?: number };
/** 「支払う」の前の確かめ＝チェックした行だけ・額は 1 円以上の整数・訳は 200 字まで・上限を超える行は訳が要る・発行済みと無効の人は送らない */
export function firstHalfIssueItemsOf(rows: readonly FirstHalfSheetRow[], draft: readonly FirstHalfDraftRow[], w1Of?: (r: FirstHalfSheetRow, gross: number) => number): { ok: true; items: FirstHalfIssueItem[]; total: number } | { ok: false; err: string } {
  const by = new Map(rows.map((r) => [r.castId, r]));
  const items: FirstHalfIssueItem[] = [];
  for (const d of draft) {
    if (!d.checked) continue;
    const r = by.get(d.castId);
    if (!r || !r.active || r.issued) continue;
    const gross = firstHalfAmountOf(d.amount);
    if (gross == null) return { ok: false, err: `${r.castName} の金額は 1 円以上の整数で入力してください` };
    const note = d.note.trim() === "" ? null : d.note.trim();
    if (note != null && note.length > 200) return { ok: false, err: `${r.castName} の訳は 200 文字までです` };
    if (gross > r.cap && note == null) return { ok: false, err: `${r.castName} の額は上限（今の時点の差引支給額 ${yen(r.cap)}）を超えています。払うときは訳を入れてください` };
    if (r.sumDaily != null && gross > r.sumDaily) return { ok: false, err: `${r.castName}：${firstHalfOverActualTextOf(r.sumDaily)}` }; // ★裁定572-3: 訳があっても断る
    items.push({ castId: d.castId, gross, method: d.method, note, ...(w1Of ? { w1Est: w1Of(r, gross) } : {}) });
  }
  if (items.length === 0) return { ok: false, err: "支払う人にチェックを入れてください" };
  return { ok: true, items, total: items.reduce((s, x) => s + x.gross, 0) };
}
/** 発行の前の確かめの文 */
export function firstHalfConfirmTextOf(period: string, items: readonly FirstHalfIssueItem[]): string {
  const total = items.reduce((s, x) => s + x.gross, 0);
  const cash = items.filter((x) => x.method === "cash").reduce((s, x) => s + x.gross, 0);
  const w1 = items.reduce((s, x) => s + (x.w1Est ?? 0), 0);
  return `${period} の${FIRST_HALF_LABEL}を ${items.length} 人・額面の合計 ${yen(total)}（うち現金 ${yen(cash)}）発行します。源泉はこの時に引きます（見込み ${yen(w1)}・発行の時に計算し直します）。お渡しは額面から源泉を引いた額です。額面は月末の差引支給額から差し引きます。発行した後は、金額も源泉も直せません（取消してから出し直します）。よろしいですか？`; // ★裁定571（案 B-1）
}
export function firstHalfSuccessTextOf(n: number, total: number, bizDate: string, withholding?: number): string {
  return `${FIRST_HALF_LABEL}を ${n} 人・額面の合計 ${yen(total)}${typeof withholding === "number" ? `・源泉 ${yen(withholding)}・お渡し ${yen(total - withholding)}` : ""} 発行しました（営業日 ${bizDate}）`;
}
/** 発行済みの人の 1 行 */
export function firstHalfIssuedTextOf(i: FirstHalfIssued): string {
  const edited = i.suggestedGross != null && i.suggestedGross !== i.gross ? `・見込み ${yen(i.suggestedGross)} から直した` : "";
  return `支払済み 額面 ${yen(i.gross)}・源泉 ${yen(i.withholding)}・お渡し ${yen(i.gross - i.withholding)}（${Number(i.bizDate.slice(5, 7))}/${Number(i.bizDate.slice(8, 10))}・${payMethodLabelOf(i.method)}${i.days != null ? `・${i.days} 日` : ""}${edited}${i.note ? `・訳：${i.note}` : ""}）`; // ★裁定571
}
/** route・関数の断りの文 → 画面の文 */
export function firstHalfErrJa(msg: string | null | undefined): string {
  const m = msg ?? "";
  if (m.includes("first half not enabled")) return "この店は「支払いの回数」が「月 1 回」のため、前半分の支払いは発行できません（店舗設定 › 給与 ›「支払いの回数」）";
  if (m.includes("period closed")) return "この月の給与は確定済みのため、前半分の支払いは発行できません";
  if (m.includes("already issued")) return "この月の前半分の支払いを発行済みの人が含まれています。画面を読み込み直してください（足す分は「日払いの発行」から出します）";
  if (m.includes("note required")) return "上限（今の時点の差引支給額）を超える額には、訳を入れてください";
  if (m.includes("over actual")) return firstHalfOverActualTextOf(null); // ★裁定572-3
  if (m.includes("first half closed")) return "この月の給与は確定済みのため、前半分の支払いは取り消せません（取り消す時は、先に確定を解除してください）"; // ★裁定572-8
  if (m.includes("first half tax paid")) return "この前半分の支払いで引いた源泉は、納付を記録した月に入っているため、取り消せません（納付の記録と合わなくなるため・直す時は税理士にご相談ください）"; // ★裁定572-8
  if (m.includes("no first half days")) return "入店日が 16 日より後の人は、この月の前半分の支払いはありません（月末の給与で払います）"; // ★裁定571
  if (m.includes("daily cycle")) return "精算方式が「日次」の店は、前半分の支払いは使えません（毎日の日次精算で源泉を引いています）"; // ★裁定571
  if (m.includes("duplicate cast")) return "同じキャストが重複しています";
  if (m.includes("inactive cast")) return "退店などで無効のキャストが含まれています。画面を読み込み直してください";
  if (m.includes("bad cast")) return "この店の給与の対象でない人が含まれています。画面を読み込み直してください";
  if (m.includes("bad amount")) return "金額は 1 円以上の整数で入力してください";
  if (m.includes("bad note")) return "訳は 200 文字までです";
  if (m.includes("bad method")) return "払い方が正しくありません";
  if (m.includes("bad period")) return "対象の月が正しくありません（先の月の分は発行できません）";
  if (m.includes("bad items")) return "支払う人にチェックを入れてください";
  if (m.includes("idem")) return "再送キーが不正です（画面を読み込み直してください）";
  if (m.includes("billing locked")) return "ご契約の状態により、今は書き込めません";
  if (m.includes("forbidden")) return "権限がありません";
  return m;
}

/** マイページ（キャスト本人）の 1 行＝受け取った前半分の支払いの額と日付 */
export function mineFirstHalfLineOf(f: { biz_date: string; gross: number; withholding?: number | null; method: string | null }): string {
  const w = typeof f.withholding === "number" ? f.withholding : 0;
  return `${FIRST_HALF_LABEL}：${Number(f.biz_date.slice(5, 7))}/${Number(f.biz_date.slice(8, 10))} に 額面 ${yen(f.gross)}・源泉 ${yen(w)}・お渡し ${yen(f.gross - w)}（${payMethodLabelOf(f.method)}）。額面は月末の差引支給額から差し引きます。`; // ★裁定571（案 B-1）
}

// ── 月末の差引がマイナスの人の知らせ（確定の前・月 2 回の店だけ・止めない＝裁定560 の決め 17）──
export function negativeNetNoticeOf(rows: readonly { castName: string; net: number }[]): string | null {
  const neg = rows.filter((r) => r.net < 0);
  if (neg.length === 0) return null;
  const names = neg.slice(0, 5).map((r) => `${r.castName} −${yen(Math.abs(r.net))}`).join("・") + (neg.length > 5 ? ` ほか ${neg.length - 5} 名` : "");
  return `差引支給額がマイナスの人が ${neg.length} 名います（${names}）。このまま確定すると、マイナスのまま確定します（翌月の給与へは繰り越しません）。途中で払った額（前半分の支払い・日払い）を確かめてください。`;
}

// ── 明細の「前半分 支払済み（お渡し）」の行 ──
// ★裁定571（案 B-1）: 案 A の表示用の鍵（first_half_paid_gross）は使わない。前半分の額面・源泉・日数は pay.firstHalf（lib/nox/pay.ts の PayResult・凍結 pay にも入る）から読む。
export const FIRST_HALF_PAID_HANDED_LABEL = "前半分 支払済み（お渡し）";
/** ★0291（裁定575-1）: 前払で源泉を引いた人の「日払い済み」の行＝お渡しの額（額面 − 引いた源泉・源泉は上の源泉の行に入る） */
export const DAILY_PAID_HANDED_LABEL = "日払い済み（お渡し）";
/** 前半分の源泉の行の名（区分の名＋「前半分（1〜15 日）」）・後半分の行の名（＋「後半分（16 日〜末日）」） */
export const firstHalfWhLabelOf = (base: string): string => `${base}　前半分（1〜15 日）`;
export const secondHalfWhLabelOf = (base: string): string => `${base}　後半分（16 日〜末日）`;
