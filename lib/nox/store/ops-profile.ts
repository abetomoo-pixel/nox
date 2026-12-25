// ★0164（裁定331 C 5 項目＋裁定334・便 W5-2a・2026-10-13）: 「会計と運用」＝stores の列 7 つ（settings_json ではない）の純関数（DB を知らない・server／client 両方から import 可）。
//   invoice_registered_on（'YYYY-MM-DD'／null）・pay_day（1〜31・表示と案内用・締め日は月末固定＝334）・tax_inclusive_display（表示だけ・計算不変）・
//   use_vip／use_counter（フロアの種別表示＝lib/nox/floor-kinds）・payment_methods {cash,card,emoney,qr}（cash は常に true）・punch_methods {self,proxy,kiosk}（1 つ以上 true）。
//   保存は set_store_profile(p_store_id, p_patch) の patch（owner 限定・型検査 'bad pay_day'／'bad payment_methods'／'bad punch_methods' は RPC が本体）。
import { mig0233On } from "@/lib/nox/rules-0175/flag"; // ★0233（裁定511-10）
export type PaymentMethods = { cash: boolean; card: boolean; emoney: boolean; qr: boolean };
export type PunchMethods = { self: boolean; proxy: boolean; kiosk: boolean; cast_kiosk?: boolean }; // ★0233（裁定511-10）: cast_kiosk＝店の端末でキャストが打刻するか（無い＝true・kiosk が OFF なら端末は誰も打刻しない）
export type OpsProfile = {
  invoice_registered_on: string; // '' ＝ null（空欄＝登録日での判定をしない＝★119。未登録かどうかは 料金・会計 の invoice_status）
  pay_day: string;               // 入力中は文字列（保存時に Number）
  tax_inclusive_display: boolean;
  use_vip: boolean;
  use_counter: boolean;
  payment_methods: PaymentMethods;
  punch_methods: PunchMethods;
};
export const OPS_DEFAULT: OpsProfile = {
  invoice_registered_on: "", pay_day: "25", tax_inclusive_display: false, use_vip: true, use_counter: true,
  payment_methods: { cash: true, card: true, emoney: false, qr: false }, punch_methods: { self: true, proxy: true, kiosk: true },
};
export const PAYMENT_METHOD_LABEL: ReadonlyArray<readonly [keyof PaymentMethods, string]> = [["cash", "現金"], ["card", "カード"], ["emoney", "電子マネー"], ["qr", "QR 決済"]];
export const PUNCH_METHOD_LABEL: ReadonlyArray<readonly ["self" | "proxy" | "kiosk", string]> = [["self", "本人のスマホ"], ["proxy", "店の代行"], ["kiosk", "打刻端末"]]; // ★0233: cast_kiosk は「キャストの打刻」の 2 択で動かす（ここには出さない）
/** ★0233（食い違い #174）: 「打刻端末」を外したときの注意（スタッフ・店長も端末で打刻できなくなる） */
export const KIOSK_PUNCH_OFF_WARN = "打刻端末を外すと、スタッフ・店長も店の端末で打刻できません（スタッフはスマホで打刻できないため、勤怠は 給与 › 勤怠（スタッフ）で店長以上が入れます）";
/** ★0367（紙の 6）: 本人のスマホが ON のまま端末を外した時＝「本人のスマホだけ」の店 */
export const KIOSK_PUNCH_OFF_WARN_SELF = "打刻端末を外すと、店の端末からは打刻できません（スタッフと店長も自分のスマホで打刻します）";
/** ★便 X13-G W-23: キャストの打刻を使わない店＝本人のスマホも打刻端末も OFF（店が今日タブで勤怠を記録＝代行は ON）
 *  ★0233（裁定511-10・食い違い #174）: 端末のキャストの打刻＝kiosk ∧ cast_kiosk（cast_kiosk が無い店は kiosk のまま＝今と同じ） */
export const castPunchOffOf = (pm: PunchMethods): boolean => !pm.self && !(pm.kiosk && pm.cast_kiosk !== false);
/** 「キャストの打刻」の 2 択 → punch_methods（使わない＝self／kiosk OFF・proxy ON／使う＝self／kiosk ON・proxy は今のまま） */
//   ★0233（裁定511-10・食い違い #174）: 旗 true は「使わない」＝self と cast_kiosk を OFF・kiosk は今のまま（店の端末のスタッフ・店長の打刻は別に残す）／「使う」＝self・kiosk・cast_kiosk を ON
//   ★176（裁定573-5・束 N2）: 「使う」に戻す時、本人のスマホ（self）を黙って ON にしない＝keepSelf（「使わない」にする前の self）を渡せばその値を保つ（店の端末だけの店は端末だけのまま）。渡さない呼び方は今のまま（self ON）
export const castPunchMethodsOf = (useCastPunch: boolean, cur: PunchMethods, split: boolean = mig0233On(), keepSelf?: boolean): PunchMethods => (split
  ? (useCastPunch ? { self: keepSelf ?? true, kiosk: true, cast_kiosk: true, proxy: cur.proxy } : { self: false, kiosk: cur.kiosk, cast_kiosk: false, proxy: true })
  : (useCastPunch ? { self: keepSelf ?? true, kiosk: true, proxy: cur.proxy } : { self: false, kiosk: false, proxy: true }));
export const CAST_PUNCH_OFF_NOTE = "使わない店は、キャストの出勤・退勤を店が今日タブで記録します（キャストのマイページと打刻端末にキャストの打刻ボタンを出しません。スタッフ・店長は今までどおり店の端末で打刻します）。勤務時間の計算基準が「実打刻」の店では、店が記録した時刻を実打刻として扱い、遅刻・当欠の判定も店の記録時刻で行います。";

/** stores 行（列 7 つ）→ OpsProfile（欠損は 0164 の既定） */
export function opsProfileOf(row: Record<string, unknown> | null | undefined, split: boolean = mig0233On()): OpsProfile {
  const pm = (row?.payment_methods ?? {}) as Partial<PaymentMethods>;
  const pu = (row?.punch_methods ?? {}) as Partial<PunchMethods>;
  return {
    invoice_registered_on: typeof row?.invoice_registered_on === "string" ? row.invoice_registered_on.slice(0, 10) : "",
    pay_day: typeof row?.pay_day === "number" ? String(row.pay_day) : "25",
    tax_inclusive_display: row?.price_display === "tax_included", // ★0201b の前提（2026-11-11）: 表示の正本は price_display（料金の設定の税込／税抜）＝旧キーは読まない
    use_vip: row?.use_vip !== false,
    use_counter: row?.use_counter !== false,
    payment_methods: { cash: true, card: pm.card !== false, emoney: pm.emoney === true, qr: pm.qr === true },
    punch_methods: { self: pu.self !== false, proxy: pu.proxy !== false, kiosk: pu.kiosk !== false, ...(split ? { cast_kiosk: pu.cast_kiosk !== false } : {}) }, // ★0233: 旗 false の間は鍵を持たない（保存の patch に入れない＝DB が断るため）
  };
}

/** 変更分だけを set_store_profile の patch に（invoice は ''→null・pay_day は数値・jsonb は丸ごと・cash は常に true） */
export function opsPatchOf(form: OpsProfile, cur: OpsProfile): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (form.invoice_registered_on !== cur.invoice_registered_on) out.invoice_registered_on = form.invoice_registered_on === "" ? null : form.invoice_registered_on;
  if (form.pay_day.trim() !== cur.pay_day) out.pay_day = Number(form.pay_day);
  // ★0201b の前提（2026-11-11）: tax_inclusive_display は送らない（0201b で set_store_profile の白名単から外す＝送ると 'bad key'）
  if (form.use_vip !== cur.use_vip) out.use_vip = form.use_vip;
  if (form.use_counter !== cur.use_counter) out.use_counter = form.use_counter;
  if (JSON.stringify(form.payment_methods) !== JSON.stringify(cur.payment_methods)) out.payment_methods = { ...form.payment_methods, cash: true };
  if (JSON.stringify(form.punch_methods) !== JSON.stringify(cur.punch_methods)) out.punch_methods = form.punch_methods;
  return out;
}

/** 保存前の先回り検査（RPC と同じ条件・二重防御の外側）。null＝OK・文字列＝日本語のエラー */
export function opsPatchErrorOf(patch: Record<string, unknown>): string | null {
  if ("pay_day" in patch && (!Number.isInteger(patch.pay_day) || (patch.pay_day as number) < 1 || (patch.pay_day as number) > 31)) return "支払日は 1〜31 の整数で入力してください";
  if ("invoice_registered_on" in patch && patch.invoice_registered_on !== null && !/^\d{4}-\d{2}-\d{2}$/.test(String(patch.invoice_registered_on))) return "インボイス登録日は YYYY-MM-DD で入力してください";
  if ("punch_methods" in patch && !Object.values(patch.punch_methods as PunchMethods).some(Boolean)) return "打刻方法は 1 つ以上 ON にしてください";
  return null;
}

/** STEP 6 の確認表・店舗設定の要約 1 行 */
export function opsSummaryOf(o: OpsProfile): string {
  const pm = PAYMENT_METHOD_LABEL.filter(([k]) => o.payment_methods[k]).map(([, l]) => l).join("・");
  const pu = PUNCH_METHOD_LABEL.filter(([k]) => o.punch_methods[k]).map(([, l]) => l).join("・");
  return `支払日 翌月 ${o.pay_day} 日・インボイス ${o.invoice_registered_on || "未登録"}・消費税 ${o.tax_inclusive_display ? "内税表示" : "外税表示"}・VIP ${o.use_vip ? "あり" : "なし"}・カウンター ${o.use_counter ? "あり" : "なし"}・支払い ${pm}・打刻 ${pu}`;
}
