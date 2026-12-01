// ★追補 2 同乗 R-6（裁定422 候補・0175 v2 ★26）: 電子領収書を簡易インボイスに＝公開面の表示と印紙の注意の純関数。
//   税率別の内訳＝RPC receipt_issue が発行時に凍結（1 税率 1 回丸め・受領額を税率の構成比で按分）＝ここは同じ式の鏡（suite で突合）。
//   登録番号は登録事業者（invoice_status='registered'）のときだけ snapshot に入る＝無ければ行ごと出さない。
//   RULES_0175_APPLIED=false の間は公開面も発行ダイアログも従来（宛名・但し書きは紙の注記）。
import { bizDateOf } from "../biz-date"; // ★119（裁定559-7・決めの問い 119-1）: 会計の営業日＝営業日の境の単一ソース（DB の式と同じ）
export type TaxBreakdownRow = { rate: number; amount_incl: number; tax: number; display: "tax_included" | "tax_excluded" | string };
export type IssuerSnapshot = { legal_name?: string | null; trade_name?: string | null; store_name?: string | null; address?: string | null; tel?: string | null; reg_no?: string | null };
export type ReceiptPaymentMethod = "cash" | "card" | "other" | "mixed";

const roundOf = (x: number, rounding: string): number => (rounding === "ceil" ? Math.ceil(x) : rounding === "round" ? Math.round(x) : Math.floor(x));
/** 税率別の内訳（RPC の鏡）＝受領額を税区分の構成比で按分→税率ごとに 1 回丸め。sums＝伝票の行の税区分別合計（割引は負で足し済み） */
export function taxBreakdownOf(amount: number, sums: { t10: number; t8: number; other: number }, rounding = "floor", display = "tax_included"): TaxBreakdownRow[] {
  const tot = sums.t10 + sums.t8 + sums.other;
  let a10: number, a8: number, ax: number;
  if (tot <= 0) { a10 = amount; a8 = 0; ax = 0; } else { a10 = Math.round(amount * sums.t10 / tot); a8 = Math.round(amount * sums.t8 / tot); ax = amount - a10 - a8; }
  const rows: TaxBreakdownRow[] = [];
  if (a10 > 0) rows.push({ rate: 10, amount_incl: a10, tax: roundOf(a10 * 10 / 110, rounding), display });
  if (a8 > 0) rows.push({ rate: 8, amount_incl: a8, tax: roundOf(a8 * 8 / 108, rounding), display });
  if (ax > 0) rows.push({ rate: 0, amount_incl: ax, tax: 0, display });
  return rows;
}
/** 公開面の税率行＝「10% 対象 ¥…（内消費税 ¥…）」・外税の店は「税抜 ¥…＋消費税 ¥…」 */
export function taxLineTextOf(r: TaxBreakdownRow): string {
  const yen = (n: number) => `¥${n.toLocaleString()}`;
  if (r.rate === 0) return `非課税・不課税 ${yen(r.amount_incl)}`;
  return r.display === "tax_excluded"
    ? `${r.rate}% 対象（税抜）${yen(r.amount_incl - r.tax)}＋消費税 ${yen(r.tax)}`
    : `${r.rate}% 対象 ${yen(r.amount_incl)}（内消費税 ${yen(r.tax)}）`;
}
/** 発行者の行＝法人名→屋号／店名→住所→電話→登録番号（登録事業者のみ・無ければ行ごと出さない） */
export function issuerLinesOf(s: IssuerSnapshot | null | undefined): string[] {
  if (!s) return [];
  const out: string[] = [];
  const name = (s.legal_name ?? "").trim(); const trade = (s.trade_name ?? "").trim(); const store = (s.store_name ?? "").trim();
  if (name) out.push(name);
  if (trade && trade !== name) out.push(trade); else if (!name && store) out.push(store);
  if (name && store && store !== name && store !== trade) out.push(store);
  if (s.address) out.push(s.address);
  if (s.tel) out.push(`TEL ${s.tel}`);
  if (s.reg_no) out.push(`登録番号 ${s.reg_no}`);
  return out;
}
export const PAYMENT_METHOD_LABEL: Record<ReceiptPaymentMethod, string> = { cash: "現金", card: "クレジットカード利用", other: "その他", mixed: "現金・カード併用" };
/** 伝票の入金から支払方法（RPC と同じ式） */
export function paymentMethodOf(pays: readonly { method: string }[]): ReceiptPaymentMethod {
  if (pays.length === 0) return "other";
  const set = new Set(pays.map((p) => p.method));
  if (set.size > 1) return "mixed";
  const m = pays[0].method;
  return m === "cash" ? "cash" : m === "card" ? "card" : "other";
}
/** 印紙の注意＝現金（または併用）受領 かつ 税込 5 万円以上。カードだけなら不要（印紙非課税＝「クレジットカード利用」の 1 行が根拠） */
export function stampNoticeOf(method: ReceiptPaymentMethod | string | null | undefined, amount: number): string | null {
  if (amount < 50_000) return null;
  if (method === "card") return null;
  return "収入印紙（¥200〜）の貼付が必要です（現金受領・税込 5 万円以上）";
}
/** 適格請求書発行事業者の登録番号＝T＋13 桁 */
export const regNoValidOf = (s: string | null | undefined): boolean => /^T[0-9]{13}$/.test((s ?? "").trim());
/** ★裁定536（決め 11・食い違い 118・2026-11-28）: 紙の領収書・レシート・台帳の印刷に出す登録番号＝料金・会計の列（stores.invoice_reg_no）を「登録済み」（stores.invoice_status='registered'）のときだけ。
 *  未登録・免税・番号なしは ""（行ごと出さない＝裁定90）。receipt_issue が写す reg_no の元の式と同じ。settings_json.invoice_reg_no（レシート・プリンタの昔の欄）は読まない。
 *  ★119（決めの問い 119-1＝はい）: 紙・レシート・台帳の印刷は、この番号に下の printedRegNoAtOf で登録日の 1 条件を足して出す（receipt_issue が写しの番号を空にするのと同じ判定）。ここは店の今の番号だけ（プリンタの画面の表示にも使う） */
export const printedRegNoOf = (s: { invoice_status?: unknown; invoice_reg_no?: unknown } | null | undefined): string =>
  s?.invoice_status === "registered" && typeof s.invoice_reg_no === "string" ? s.invoice_reg_no.trim() : "";
/** ★119（裁定559-7・決めの問い 119-1＝はい・119-2a・119-2b＝推奨のとおり・2026-11-29 23:45）: 登録日の 1 条件＝receipt_issue（mig receipt_regdate_119 の後）が写しの番号を空にするのと同じ判定。
 *  店のインボイス登録日（stores.invoice_registered_on）が入っていて、会計の営業日がそれより前なら ""（行ごと出さない）。登録日の当日の会計には出す。登録日が空の店は比べない（今までどおり）。
 *  比べるのは会計の営業日（checkBizDateOf）＝領収書の取引日を直していても動かない（119-2a）・暦の日ではなく店の営業日（119-2b）。登録日はあるのに会計の営業日が分からない時は ""（出さない側に倒す） */
export const regNoForCheckOf = (regNo: string, registeredOn: unknown, checkBizDate: string | null | undefined): string => {
  if (!regNo) return "";
  const reg = typeof registeredOn === "string" ? registeredOn.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reg)) return regNo;
  if (typeof checkBizDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(checkBizDate)) return "";
  return checkBizDate < reg ? "" : regNo;
};
/** ★119: 紙の領収書・レシート・台帳の印刷に出す登録番号＝printedRegNoOf（裁定536）＋登録日の 1 条件（regNoForCheckOf） */
export const printedRegNoAtOf = (s: { invoice_status?: unknown; invoice_reg_no?: unknown; invoice_registered_on?: unknown } | null | undefined, checkBizDate: string | null | undefined): string =>
  regNoForCheckOf(printedRegNoOf(s), s?.invoice_registered_on, checkBizDate);
/** ★119: 店の切替時刻＝receipt_issue と同じ読み（settings_json.biz_cutoff_hm を前後の空白を除いて・空や無しは 06:00）。形が HH:MM でなければ null（関数は 'bad store settings' で断る形） */
export const receiptCutoffOf = (settingsJson: unknown): string | null => {
  const v = settingsJson && typeof settingsJson === "object" && !Array.isArray(settingsJson) ? (settingsJson as Record<string, unknown>).biz_cutoff_hm : undefined;
  const hm = (typeof v === "string" ? v.trim() : "") || "06:00";
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(hm) ? hm : null;
};
/** ★119: 会計の営業日＝receipt_issue の v_cbiz の鏡（閉じた時刻＝無ければ開いた時刻を、店の切替時刻で営業日にした日・bizDateOf＝DB の式と同じ）。分からなければ null */
export const checkBizDateOf = (chk: { closed_at?: unknown; started_at?: unknown } | null | undefined, cutoffHm: string | null): string | null => {
  const at = typeof chk?.closed_at === "string" && chk.closed_at ? chk.closed_at : typeof chk?.started_at === "string" && chk.started_at ? chk.started_at : null;
  if (!at || !cutoffHm || Number.isNaN(new Date(at).getTime())) return null;
  return bizDateOf(at, cutoffHm);
};
export const DEFAULT_RECEIPT_DESC = "ご飲食代として";
/** 但し書きの既定＝店設定→「ご飲食代として」 */
export const receiptDescDefaultOf = (storeDefault: string | null | undefined): string => (storeDefault ?? "").trim() || DEFAULT_RECEIPT_DESC;
