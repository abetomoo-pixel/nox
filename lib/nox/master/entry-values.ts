// ★設定の入口の便（紙の 2・3）: 入口の 2 行目の字（純関数・DB を知らない）。
//   決まり: 読めなかった物（undefined）の行は字を出さない。赤い「未設定」は 5 つの時だけ（営業時間・席・商品・待遇プラン・打刻の判定の場所）。
//   初めの値で動く物は、動いている値を出す（ロック 5 回・5 分など）。店長には「経営者だけ」の行の字を作らない。
//   個人の情報・登録番号・LINE の鍵・PIN は出さない。
import type { BusinessHourRow } from "@/lib/nox/business-hours";
import { hmLabelOf } from "@/lib/nox/time/hhmm";
import { KIOSK_FEATURE_LABEL, kioskTilesOf, pinLockDefaultMinutesOf } from "@/lib/nox/rules-0175/kiosk";
import { opsProfileOf, PAYMENT_METHOD_LABEL } from "@/lib/nox/store/ops-profile";
import { payFeeRatesOf } from "@/lib/nox/register/p173";
import { payDiscountRatesOf } from "@/lib/nox/rules-0175/pay-discount";
import { castRegisterLevelOf, castRegisterScopeOf, CAST_REGISTER_LEVEL_LABEL, CAST_REGISTER_SCOPE_LABEL } from "@/lib/nox/rules-0175/cast-register";
import { staffDiscountCapOf, staffDiscountLevelOf, STAFF_DISCOUNT_LABEL } from "@/lib/nox/rules-0175/staff-discount";
import { mineSettingsOf, PAYSLIP_VISIBILITY_LABEL, SHIFT_REQUEST_MODE_LABEL, wishOffDeadlineOf } from "@/lib/nox/store/mine-settings";
import { punchChoice4Of, punchChoice4OptionsOf, punchModeOf } from "@/lib/nox/shift/punch-mode";
import { PUNCH_MODE_LABEL } from "@/lib/nox/punch/rules-form";
import type { RestrictMode } from "@/lib/nox/punch/geofence";
import { PUNCH_ROUND_MODE_OPTIONS } from "@/lib/nox/punch/round-form";
import { axisSlideOnOf, isSystemOn, rewardAxisOf, wageCutRuleOf } from "@/lib/nox/store-systems";
import { okuriModeOf, OKURI_MODE_LABEL } from "@/lib/nox/shift/okuri-mode";
import { paySplitOf } from "@/lib/nox/payroll/pay-split";
import { presetsOf } from "@/lib/nox/payroll/settlement";
import { shimeiScopeOf } from "@/lib/nox/store/norm-axes";
import { trialStoreTermsOf } from "@/lib/nox/cast/trial-terms";
import { contactOf } from "@/lib/nox/store/contact";
import { MASTER_ENTRIES } from "./entries";

export type EntryValue = { text: string; unset?: true };
/** 読んだ物（読めなかった物は undefined のまま渡す） */
export type EntryRaw = {
  store?: Record<string, unknown>;
  hours?: BusinessHourRow[];
  seats?: { kind: string | null }[];
  printerOn?: boolean;
  products?: number; categories?: number;
  rules?: { is_active: boolean }[];
  /** null＝スタッフシフトを公開していない店（行の字を出さない） */
  staffDeadline?: { days_before: number; deadline_hm: string } | null;
  penalty?: { late_grace_min: number; early_grace_min: number; over_grace_min: number };
  plans?: number; referrers?: number; customBacks?: number;
  deductions?: { is_active: boolean }[];
  /** 許可の終わり（null＝許可していない） */
  supportUntil?: string | null;
};

const yen = (n: unknown): string => `¥${Number(n).toLocaleString()}`;
const DOW = ["日", "月", "火", "水", "木", "金", "土"];
const join = (...a: (string | null | undefined | false)[]): string => a.filter(Boolean).join("・");

/** 「月〜土 20:00〜25:00・日曜定休日」。曜日で時刻が違う・行の無い曜日がある＝「曜日ごとに設定」 */
export function hoursLineOf(rows: readonly BusinessHourRow[]): EntryValue {
  if (rows.length === 0) return { text: "未設定", unset: true };
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => rows.find((r) => r.dow === d) ?? null);
  const closedOf = (r: BusinessHourRow) => r.is_closed || !r.open_hm || !r.close_hm;
  const closed = week.filter((r): r is BusinessHourRow => !!r && closedOf(r)).map((r) => DOW[r.dow]);
  const open = week.filter((r): r is BusinessHourRow => !!r && !closedOf(r));
  const off = closed.length === 0 ? "" : closed.length === 1 ? `${closed[0]}曜定休日` : `${closed.join("・")}定休日`;
  if (open.length === 0) return { text: off || "曜日ごとに設定" };
  const hm = `${open[0].open_hm}〜${hmLabelOf(open[0].close_hm!)}`;
  const same = open.every((r) => `${r.open_hm}〜${hmLabelOf(r.close_hm!)}` === hm);
  if (!same || week.some((r) => r === null)) return { text: join("曜日ごとに設定", off) };
  const idx = open.map((r) => week.indexOf(r));
  const run = idx.every((x, i) => i === 0 || x === idx[i - 1] + 1);
  const days = open.length === 7 ? "毎日" : run && open.length > 2 ? `${DOW[open[0].dow]}〜${DOW[open[open.length - 1].dow]}` : open.map((r) => DOW[r.dow]).join("・");
  return { text: join(`${days} ${hm}`, off) };
}

const untilJaOf = (iso: string): string => {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}月${d.getUTCDate()}日 ${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
};
const intOf = (v: unknown, d: number): number => (typeof v === "number" && Number.isInteger(v) && v > 0 ? v : d);

/** 行の key → 2 行目の字（鍵が無い＝出さない） */
export function entryValuesOf(raw: EntryRaw, role: "owner" | "manager"): Record<string, EntryValue> {
  const out: Record<string, EntryValue> = {};
  const put = (k: string, text: string | null | undefined) => { if (text) out[k] = { text }; };
  const unset = (k: string) => { out[k] = { text: "未設定", unset: true }; };
  const s = raw.store;
  if (s) {
    const sj = (s.settings_json ?? {}) as Record<string, unknown>;
    const ops = opsProfileOf(s);
    put("store", join(String(s.name ?? ""), contactOf(s).tel));
    const tiles = kioskTilesOf(sj);
    put("kiosk", tiles.length ? `${tiles.map((t) => KIOSK_FEATURE_LABEL[t]).join("・")}を表示` : "表示する機能なし");
    put("setup", sj.setup_done === true ? "済み" : "まだ終わっていません");
    const setFee = Number(s.set_fee ?? 0), extFee = Number(s.ext_fee ?? 0);
    put("set-fee", join(s.time_mode !== "auto" && (setFee > 0 || extFee > 0) && "手動", setFee > 0 && `${s.set_min} 分 ${yen(setFee)}`, extFee > 0 && `延長 ${s.ext_min} 分 ${yen(extFee)}`));
    put("shimei-fee", join(...([["本指名", s.hon_fee], ["場内", s.jonai_fee], ["同伴", s.dohan_fee]] as const).map(([l, v]) => v != null && Number(v) > 0 && `${l} ${yen(v)}`)));
    if (s.price_display && s.service_rate != null) put("tax", join(s.price_display === "tax_excluded" ? "外税" : "内税", `サービス料 ${Number(s.service_rate)}%`));
    if (s.business_tax_status) put("invoice", join(s.business_tax_status === "exempt" ? "免税事業者" : "課税事業者", s.invoice_status === "registered" && "インボイス登録済み"));
    const ar = typeof s.receivable_policy === "string" && s.receivable_policy !== "disabled";
    put("payment", join(...PAYMENT_METHOD_LABEL.filter(([k]) => ops.payment_methods[k]).map(([, l]) => l), ar && "売掛"));
    const guest = payFeeRatesOf(sj).card, own = Number(s.card_tax_rate ?? 0);
    put("card", `店の負担 ${own > 0 ? `${own}%` : "なし"}・お客様の負担 ${guest > 0 ? `${guest}%` : "なし"}`);
    if (s.round_unit != null) put("round", `${yen(s.round_unit)} 単位で${s.round_mode === "up" ? "切り上げ" : s.round_mode === "round" ? "四捨五入" : "切り捨て"}`);
    const lv = castRegisterLevelOf(sj);
    put("cast-register", join(CAST_REGISTER_LEVEL_LABEL[lv], lv > 0 && CAST_REGISTER_SCOPE_LABEL[castRegisterScopeOf(sj)]));
    const sd = staffDiscountLevelOf(sj), cap = staffDiscountCapOf(sj);
    put("staff-discount", sd === 1 && cap > 0 ? `${yen(cap)} まで即時` : STAFF_DISCOUNT_LABEL[sd]);
    const cash = payDiscountRatesOf(sj).cash;
    put("cash-discount", cash > 0 ? `${cash}%` : "使わない");
    const mine = mineSettingsOf(sj), w = wishOffDeadlineOf(sj);
    put("wish", join(SHIFT_REQUEST_MODE_LABEL[mine.shift_request_mode], mine.shift_request_mode !== "store" && `休みの締切 ${w.days} 日前 ${w.hm}`));
    const choice = punchChoice4Of(punchModeOf(sj), ops.punch_methods);
    const choiceJa = punchChoice4OptionsOf().find(([k]) => k === choice)?.[1] ?? "";
    const mode = ((s.punch_restrict_mode as string | null) ?? "gps") as RestrictMode;
    // 判定が効くのは本人のスマホの打刻だけ＝ほかの選びの店には判定の名も「未設定」も出さない
    const phone = choice === "any" || choice === "self_only"; // ★0367: 本人のスマホだけ も判定が効く
    if (phone && (mode === "gps" || mode === "both") && (s.punch_lat == null || s.punch_lng == null)) unset("punch");
    else put("punch", join(choiceJa, phone && `${PUNCH_MODE_LABEL[mode] ?? ""}で判定`));
    if (s.punch_round_unit != null) put("punch-round", Number(s.punch_round_unit) > 1 ? join(`${s.punch_round_unit} 分単位`, PUNCH_ROUND_MODE_OPTIONS.find(([k]) => k === s.punch_round_mode)?.[1]) : "丸めない");
    put("backs", "プランごとに設定");
    put("slides", axisSlideOnOf(sj) ? `${rewardAxisOf(sj) === "pts" ? "ポイント" : "売上"}の方式・プランごとに設定` : "使わない");
    put("norma", isSystemOn(sj, "sys_norms") ? "プランごとに設定" : "使わない");
    const om = okuriModeOf(sj), base = sj.okuri_base_amount;
    put("okuri", join(OKURI_MODE_LABEL[om].replace(/（.*）$/, ""), om !== "none" && typeof base === "number" && base > 0 && `基本額 ${yen(base)}`));
    if (typeof s.pay_day === "number") put("payday", join(`支払日 翌月 ${s.pay_day} 日`, paySplitOf(sj) === "twice" ? "月 2 回" : "月 1 回"));
    put("shimei-scope", shimeiScopeOf(sj) === "hon_jonai" ? "本指名と場内指名" : "本指名のみ");
    const tr = trialStoreTermsOf(sj);
    put("trial", join(tr.wage != null && tr.wage > 0 ? `時給 ${yen(tr.wage)}` : "時給はプランのまま", `${tr.days} 日`));
    put("systems", join(...([["時給", isSystemOn(sj, "sys_hourly")], ["バック", isSystemOn(sj, "sys_backs")], ["スライド", axisSlideOnOf(sj)], ["ノルマ", isSystemOn(sj, "sys_norms")], ["精算調整", isSystemOn(sj, "sys_penalties")], ["達成ボーナス", isSystemOn(sj, "sys_bonus")]] as const).map(([l, on]) => on && l)) || "使う制度なし");
    put("presets", `${presetsOf(sj).length} 件`);
    put("wage-cut", `就業規則の定め ${wageCutRuleOf(sj) ? "あり" : "なし"}`);
    put("mine", join(`給与明細 ${PAYSLIP_VISIBILITY_LABEL[mine.payslip_visibility]}`, `予約の申請 ${mine.reservation_request ? "あり" : "なし"}`));
    put("pin", `${intOf(sj.pin_lock_max_fail, 5)} 回失敗で ${intOf(sj.pin_lock_minutes, pinLockDefaultMinutesOf())} 分ロック`);
    if (typeof s.line_on === "boolean") put("line", s.line_on ? "連携の情報あり" : "未連携");
    put("data", `顧客情報 ${intOf(sj.customer_retention_years, 5)} 年`);
  }
  if (raw.hours) { const h = hoursLineOf(raw.hours); out.hours = h; }
  if (raw.seats) {
    const n = (k: string) => raw.seats!.filter((x) => x.kind === k).length, vip = n("VIP"), counter = n("カウンター"), rest = raw.seats.length - vip - counter;
    if (raw.seats.length === 0) unset("seats"); else put("seats", join(rest > 0 && `通常 ${rest}`, vip > 0 && `VIP ${vip}`, counter > 0 && `カウンター ${counter}`));
  }
  if (raw.printerOn !== undefined) put("printer", raw.printerOn ? "印刷する" : "印刷しない");
  if (raw.products === 0) unset("products");
  else if (raw.products !== undefined) put("products", join(`${raw.products} 商品`, raw.categories !== undefined && `${raw.categories} カテゴリ`));
  const count = (rows: { is_active: boolean }[]) => (rows.length === 0 ? "なし" : `${rows.length} 件・有効 ${rows.filter((r) => r.is_active).length} 件`);
  if (raw.rules) put("rules", count(raw.rules));
  if (raw.deductions) put("deductions", count(raw.deductions));
  if (raw.staffDeadline) put("shift-deadline", `締切 ${raw.staffDeadline.days_before} 日前 ${raw.staffDeadline.deadline_hm.slice(0, 5)}`);
  if (raw.penalty) put("grace", `遅刻 ${raw.penalty.late_grace_min} 分・早退 ${raw.penalty.early_grace_min} 分・残留 ${raw.penalty.over_grace_min} 分`);
  if (raw.plans === 0) unset("plan"); else if (raw.plans !== undefined) put("plan", `${raw.plans} プラン`);
  if (raw.referrers !== undefined) put("referrers", raw.referrers === 0 ? "なし" : `紹介者 ${raw.referrers} 名`);
  if (raw.customBacks !== undefined) put("custom-backs", raw.customBacks === 0 ? "なし" : `${raw.customBacks} 件`);
  if (raw.supportUntil !== undefined) put("support", raw.supportUntil ? `許可中（${untilJaOf(raw.supportUntil)} まで）` : "許可していません");
  put("legal", "利用規約・プライバシーポリシー・特定商取引法");
  put("inquiry", "操作方法・質問・不具合の相談");
  if (role === "manager") for (const e of MASTER_ENTRIES) if (e.mark === "owner") delete out[e.key];
  return out;
}
