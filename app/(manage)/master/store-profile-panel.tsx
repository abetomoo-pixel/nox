"use client";
import { mig0203On, mig0291On } from "@/lib/nox/rules-0175/flag"; // ★0203（■2-c）
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 1（判定 21）: ⓘ を箇所の［？］へ（問の番号が無い箇所は今の ⓘ のまま）

// ★mig0144（店舗設定の統合 setter＝set_store_profile）: /master/business-hours の先頭に置く 2 節。
//   ① 店舗情報（owner のみ表示）: 店舗名（name・必須 1..50）／略称（short・0..20）／店舗コード（store_code・0..20）／
//      表示名（display_name・0..50）。保存は変更分だけを patch で渡す（触っていないキーは送らない）。
//   ② シフト運用: キャスト確認トグル（shift_cast_confirm・既定 OFF・裁定245-1）。owner は切替・manager は現在値のみ。
//   読みは stores の直読（RLS 越し・owner は org 全店／manager は自店 1 件）。キー無しは既定（''／false）に倒す。
//   保存後は同じ select で再取得して現値を表示。エラーは storeProfileErrJa で日本語へ。
//   配置＝保存ボタンは .nox-actions で中央（裁定244）・トグルは切替＝例外。
import { jstToday } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { UnitBox } from "@/components/ui/unit-input"; // ★便 M5b M-50
import DatePicker from "@/components/ui/date-picker"; // ★M-82（裁定452・教訓133）: 日付は共通のピッカー
import { PUNCH_CHOICE4_NOTE, punchChoice4OptionsOf, punchChoice4FormOf, punchChoice4Of, punchModeOf, registerWindowOf, type PunchChoice4 } from "@/lib/nox/shift/punch-mode"; // ★便 E（0197 用）→ ★束 T（99）: 4 択
import UnitInput from "@/components/ui/unit-input"; // ★便 M5b M-50
import { kioskPersonIdleMinutesOf, kioskPersonIdleValidOf } from "@/lib/nox/kiosk/person-login"; // ★0192 M-49 ★2026-11-13（相談役■2 c）
import { useCallback, useEffect, useRef, useState } from "react";
import { okuriAsks, okuriModeOf } from "@/lib/nox/shift/okuri-mode"; // ★裁定414（S-4）
import OnOffSeg from "@/components/ui/on-off"; // ★便 GV-C C-9（GV-52）
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import StoreFlagToggle, { storeProfileErrJa } from "./store-flag-toggle";
import ReceivableSwitch from "./receivable-switch"; // ★0201b の前提（2026-11-11）

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import MoneyInput from "@/components/ui/money-input";
import SegSelect from "@/components/ui/seg-select";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { PAY_FEE_KEYS, PAY_FEE_KEY_LABEL, payFeeRatesOf, type PayFeeKey } from "@/lib/nox/register/p173"; // ★便 P173（裁定386／393・0173）★束 E-3 版 4（Agoora 12/9・案 1）: 途中合流（join_mode）の欄を外した＝JOIN_MODE_LABEL・joinModeOf は読まない
import { mig0187On, mig0190On, mig0191On, mig0192On, mig0197On, mig0200On } from "@/lib/nox/rules-0175/flag"; // ★0187（便 CASH） // ★0190（裁定436 ①a）: 打刻ゲート
import { PAY_ADJUST_LABEL, PAY_ADJUST_MODES, PAY_DISCOUNT_BASE_SHORT, discountRateInputOf, payAdjustHasDisc, payAdjustHasFee, payAdjustModeOf, payDiscountBaseOf, payDiscountRatesOf, type PayAdjustMode, type PayDiscountBase, type PayDiscountKey } from "@/lib/nox/rules-0175/pay-discount"; // ★0187（便 CASH・Agoora 確定 10/27）: 支払方法の調整（なし／カード手数料／現金割引／両方）と割引対象
import { PAY_TIME_BASIS_LABEL, payTimeBasisApplyNoteOf, payTimeBasisApplyOf, payTimeBasisViewOf, type PayTimeBasis, type PayTimeBasisView } from "@/lib/nox/payroll/time-basis"; // ★裁定324（0159・便 C-1）: 勤務時間の計算基準 // ★裁定317（0158・便 AB-6）: 送りの基本額（okuri_base_amount・0〜99,999 の整数・空欄＝未設定＝0 を送る）
type Store = { id: string; name: string };
// ★0164（裁定331 C 5 項目＋裁定334・便 W5-2a・2026-10-13）: 「会計と運用」節＝stores の列 7 つ（settings_json ではない）を同じ set_store_profile の patch で保存。
//   invoice_registered_on（'YYYY-MM-DD'／null）・pay_day（1〜31・表示と案内用）・tax_inclusive_display（表示だけ）・use_vip／use_counter（フロアの種別表示）・
//   payment_methods {cash,card,emoney,qr}（cash は常に true）・punch_methods {self,proxy,kiosk}（1 つ以上 true）。RPC の型検査（'bad pay_day'／'bad payment_methods'／'bad punch_methods'）が本体。
import { OPS_DEFAULT, PAYMENT_METHOD_LABEL, PUNCH_METHOD_LABEL, opsPatchErrorOf, opsPatchOf, opsProfileOf, type OpsProfile, castPunchOffOf, castPunchMethodsOf, CAST_PUNCH_OFF_NOTE } from "@/lib/nox/store/ops-profile"; // 純関数＝lib（setup page（server）と共用）
import { PUNCH_METHOD_FIRST_TEXT, punchMethodFirstOf, punchSelfOnlyOf } from "@/lib/nox/punch/self-only"; // ★0367: 本人のスマホだけ
import { PUNCH_SETTINGS_EVENT, goPunchMethod, type PunchSettingsDetail } from "@/lib/nox/punch/settings-event"; // ★0367
import { KIOSK_PUNCH_OFF_WARN, KIOSK_PUNCH_OFF_WARN_SELF } from "@/lib/nox/store/ops-profile"; // ★0233（食い違い #174）
import { mig0233On } from "@/lib/nox/rules-0175/flag"; // ★0233
import { MID_PAY_OPTIONS, MID_PAY_OPTIONS_0291, MID_PAY_TIP_0291, SETTLEMENT_CYCLE_OPTIONS, midPayOf, settlementCycleOf } from "@/lib/nox/payroll/settlement-cycle"; // ★0172（裁定349・便 P172）: 店設定 2 キー
import { FIRST_HALF_PAY_DAY_LABEL, FIRST_HALF_PAY_DAY_TIP, PAY_SPLIT_FIELD_LABEL, PAY_SPLIT_FIELD_TIP, PAY_SPLIT_OPTIONS, firstHalfPayDayInputOf, firstHalfPayDayOf, paySplitOf } from "@/lib/nox/payroll/pay-split"; // ★裁定560（月 2 回払い）: 店設定 2 キー（支払いの回数・前半分の支払日）
import { SHIFT_AUTO_CONFIRM_OPTIONS, autoConfirmHoursOf } from "@/lib/nox/shift/auto-confirm"; // ★0172（裁定380・便 P172）: 自動確定時間
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { PUNCH_CONFLICT_TEXT_STORE_PROFILE, punchChoiceConflictOf } from "@/lib/nox/punch/choice-conflict"; // ★177（裁定588）: 3 択と判定方法の食い違い
type Profile = { kind_back: { hon: string; jonai: string; free: string }; /* ★決め 8（#182・Agoora 2026-11-28）: 源泉区分の既定（wht_cast／wht_staff）は外した＝どこも読まない設定を置かない。今ある settings_json の値は消さない（読まないだけ） */ cash_float: string; close_day: string; /* ★0191 ★1（2026-10-30）: 店設定 5 キー（指名区分ごとの割合・源泉区分の既定 2・釣銭準備金・締め日）＝文字列で持ち patch で数値に */ duty_gate: boolean; kiosk_person_idle: string; punch_mode: "punch" | "store"; reg_win_before: string; reg_win_after: string; /* ★便 E（0197 用） */ /* ★0192 M-49: キオスクの本人でログイン＝無操作で戻す分（1〜120・欠損＝10） */ /* ★0190（裁定436 ①a）: 打刻ゲート＝settings_json.duty_gate（欠損＝true＝DB の duty_gate_of と同じ既定） */ pay_disc_cash: string; pay_disc_base: PayDiscountBase; pay_disc_rates_raw: Record<PayDiscountKey, number>; /* ★0187（便 CASH） */ name: string; short: string; store_code: string; display_name: string; shift_cast_confirm: boolean; customer_purpose: string; customer_retention_years: string; ar_enabled: boolean; okuri_base_amount: string; okuri_actual: boolean; ops: OpsProfile; settlement_cycle: string; mid_pay: string; /* ★裁定560 */ pay_split: string; first_half_pay_day: string; shift_auto_confirm_hours: string; pay_fee: Record<PayFeeKey, string> }; // ★便 P173: pay_fee（393・％の文字列・空＝0）★束 E-3 版 4: join_mode（386）は外した（欄も送る行も無い・settings_json の値は消さない＝読まないだけ） // ★0153（裁定305-11／293-4）: 利用目的・保持年数（1〜10・既定 5）・★0172（裁定349／380）: 精算方式・途中払い・自動確定時間
const EMPTY: Profile = { kind_back: { hon: "100", jonai: "50", free: "30" }, cash_float: "", close_day: "31", duty_gate: true, kiosk_person_idle: "10", punch_mode: "punch", reg_win_before: "30", reg_win_after: "60", pay_disc_cash: "", pay_disc_base: "total", pay_disc_rates_raw: { cash: 0, card: 0, other: 0 }, name: "", short: "", store_code: "", display_name: "", shift_cast_confirm: false, customer_purpose: "", customer_retention_years: "5", ar_enabled: false, okuri_base_amount: "", okuri_actual: false, settlement_cycle: "monthly", mid_pay: "none", pay_split: "once", first_half_pay_day: "", shift_auto_confirm_hours: "0", ops: OPS_DEFAULT, pay_fee: { card: "", emoney: "", other: "" } };

const secTitle: React.CSSProperties = t.cardTitle;
const input: React.CSSProperties = { ...t.input, width: "100%", padding: "8px 10px", fontSize: 14 };
const label: React.CSSProperties = { ...t.fieldLabel, display: "block", marginBottom: 4 };

// ★2026-11-16（■8・6 タブ）: 節を項目の行き先ごとに細かく＝profile（店舗名・略称・店舗コード・表示名）／payprof（送りの基本額・精算方式・途中払い）／regprof（支払方法の調整・手数料。★束 E-3 版 4: 途中合流は外した）／
//   opsTax（インボイス登録日・消費税の表示。★決め 8＝#182・2026-11-28 で源泉区分の既定は外した）／opsPay（給与の支払日・指名の区分ごとの割合・締め日）／opsReg（フロア・支払い方法・釣銭準備金）／opsShift（打刻・キャストの打刻・出退勤の打刻・端末の本人ログインの戻る時間）。
//   "ops"＝旧の会計と運用の全部（ops* の 4 つ）。patchOf・save・RPC は 1 文字も変えない（見えない欄は form と cur が同値＝差分に出ない）。
export type StoreProfileSection = "profile" | "payprof" | "regprof" | "data" | "timeBasis" | "shift" | "ar" | "ops" | "opsTax" | "opsPay" | "opsReg" | "opsShift";
const ALL_SECTIONS: StoreProfileSection[] = ["profile", "payprof", "regprof", "data", "timeBasis", "shift", "ar", "ops"];
// ★裁定330（便 MC2）: 店舗設定を 3 面（利用機能／店舗情報／データ管理）に分けるため、どの節を描くかを sections で受ける（既定＝全節＝従来どおり）。
//   profile＝店舗名・略称・店舗コード・表示名・送りの基本額／data＝顧客情報の利用目的・保持年数・操作ログの保持／timeBasis＝勤務時間の計算基準／shift＝キャスト確認／ar＝売掛を使う。
//   節を分けても patchOf・save・RPC は 1 文字も変えない（見えない欄は form と cur が同値＝差分に出ない）。
export default function StoreProfilePanel({ stores, isOwner, sections = ALL_SECTIONS }: { stores: Store[]; isOwner: boolean; sections?: StoreProfileSection[] }) {
  const on = (k: StoreProfileSection) => sections.includes(k) || (k.startsWith("ops") && k !== "ops" && sections.includes("ops"));
  const card1 = on("profile") || on("data") || on("payprof") || on("regprof"); // ★■8: 上のカード（店舗名・データ管理・給与の運用・レジの運用）
  const card1Title = on("profile") ? "店舗情報" : on("payprof") ? "給与の運用" : on("regprof") ? "レジの運用" : "データ管理";
  const opsCard = on("opsTax") || on("opsPay") || on("opsReg") || on("opsShift"); // ★■8: 会計と運用のカード（列 7 つ＋0191 の 5 キー）
  const opsTitle = on("ops") ? "会計と運用" : on("opsTax") ? "税と請求" : on("opsPay") ? "給与の締めと支払い" : on("opsReg") ? "レジの支払いとフロア" : "打刻";
  const [storeSel, setStoreSel] = useState(stores[0]?.id ?? "");
  const [cur, setCur] = useState<Profile>(EMPTY);   // サーバ現値
  const [form, setForm] = useState<Profile>(EMPTY); // 入力中
  const selfBeforeOff = useRef(false); // ★176（裁定573-5）: 「キャストの打刻」を使わないにする前の本人のスマホ（読み込んだ時に使わないの店は false＝黙って緩めない）
  const [loaded, setLoaded] = useState(false);
  const [restrictModeSaved, setRestrictModeSaved] = useState<string | null>(null); // ★177（裁定588）: 打刻の設定の判定方法（保存済み）＝食い違いの赤の 1 行だけに使う
  const [arPolicy, setArPolicy] = useState<string | null>(null); // ★0201b の前提: 売掛の列（cast_liability_allowed の店は ON のまま変えない）
  const [arCap, setArCap] = useState(false); // ★売掛の束（PLAN_AR_1208 Q3＝B）: settings_json.ar_deduct_cap_quarter（既定 OFF）
  const [adj, setAdj] = useState<PayAdjustMode>("none"); // ★0187（便 CASH）: 支払方法の調整（なし／カード手数料／現金割引／両方）＝読み込み時に現値から決める
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // ★裁定324（0159・便 C-1）: 勤務時間の計算基準（owner／manager）＝現在値・予約値・適用日は settings_json・当店の payroll_runs の有無で 'now'／'next'
  const [tb, setTb] = useState<PayTimeBasisView>({ current: "punch", next: null, nextFrom: null });
  const [tbPick, setTbPick] = useState<PayTimeBasis>("punch");
  const [tbRuns, setTbRuns] = useState<number | null>(null);
  const [tbBusy, setTbBusy] = useState(false);
  const [tbMsg, setTbMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!storeSel) return;
    const supabase = createClient();
    const { data, error } = await supabase.from("stores").select("name, short, settings_json, invoice_registered_on, pay_day, price_display, receivable_policy, use_vip, use_counter, payment_methods, punch_methods, punch_restrict_mode").eq("id", storeSel).single(); // ★0164（便 W5-2a）: 列 7 つ
    if (error) { setMsg(`読み込みに失敗: ${errJa(error.message)}`); return; }
    const sj = (data?.settings_json ?? {}) as Record<string, unknown>;
    setArPolicy(((data as Record<string, unknown> | null)?.receivable_policy as string | null) ?? null);
    setRestrictModeSaved(((data as Record<string, unknown> | null)?.punch_restrict_mode as string | null) ?? null); // ★177

    setArCap(sj.ar_deduct_cap_quarter === true); // ★売掛の束（Q3＝B）
    const p: Profile = {
      ops: opsProfileOf(data as Record<string, unknown> | null), // ★0164（便 W5-2a）
      name: typeof data?.name === "string" ? data.name : "",
      short: typeof data?.short === "string" ? data.short : "",
      store_code: typeof sj.store_code === "string" ? sj.store_code : "",
      display_name: typeof sj.display_name === "string" ? sj.display_name : "",
      shift_cast_confirm: sj.shift_cast_confirm === true,
      customer_purpose: typeof sj.customer_purpose === "string" ? sj.customer_purpose : "", // ★0153
      customer_retention_years: typeof sj.customer_retention_years === "number" ? String(sj.customer_retention_years) : "5", // ★0153: 既定 5
      okuri_base_amount: typeof sj.okuri_base_amount === "number" && sj.okuri_base_amount > 0 ? String(sj.okuri_base_amount) : "", // ★裁定317: 0／キー無し＝未設定
      okuri_actual: okuriAsks(okuriModeOf(sj)), // ★裁定414: 基本額は 'none' 以外の 3 方式で使う（名前は従来のまま）
      ar_enabled: sj.ar_enabled === true, // ★0155（裁定309-1）: 既存店は 0155 で true・新規店はキー無し＝false（サーバの ar_policy_ok と同じ既定）
      pay_split: paySplitOf(sj), first_half_pay_day: (() => { const d = firstHalfPayDayOf(sj); return d == null ? "" : String(d); })(), // ★裁定560: 欠損＝月 1 回・支払日は空欄（触らなければ差分が出ず鍵は書かない）
      settlement_cycle: settlementCycleOf(sj), mid_pay: midPayOf(sj), shift_auto_confirm_hours: String(autoConfirmHoursOf(sj)), // ★0172（裁定349／380）: 欠損＝既定（monthly／advance／0）★裁定539-3（2026-11-28）: 途中払いは鍵が無ければ「前払」（前は「なし」）＝触らなければ差分が出ず鍵は書かない
      pay_fee: (() => { const r = payFeeRatesOf(sj); return { card: r.card ? String(r.card) : "", emoney: r.emoney ? String(r.emoney) : "", other: r.other ? String(r.other) : "" }; })(), // ★便 P173（裁定393）: 欠損＝0（空欄）
      pay_disc_cash: (() => { const r = payDiscountRatesOf(sj); return r.cash ? String(r.cash) : ""; })(), pay_disc_base: payDiscountBaseOf(sj), pay_disc_rates_raw: payDiscountRatesOf(sj), // ★0187（便 CASH）: 現金割引の率・基準・他キーの現値（patch で丸ごと送るため）
      kiosk_person_idle: String(kioskPersonIdleMinutesOf(sj)), // ★0192 M-49: 欠損＝10
      punch_mode: punchModeOf(sj), reg_win_before: String(registerWindowOf(sj).before), reg_win_after: String(registerWindowOf(sj).after), // ★便 E（0197 用＝裁定455）: 3 択目と窓（フラグ false＝'punch'／30／60）
      duty_gate: sj.duty_gate !== false, // ★0190（裁定436 ①a）: 欠損＝ON（DB の duty_gate_of と同じ既定・false だけが OFF）
      // ★0191 ★1: 欠損＝既定（100／50／30・hostess／none・釣銭なし・末日）
      kind_back: (() => { const k = (sj.kind_back_rate && typeof sj.kind_back_rate === "object" ? sj.kind_back_rate : {}) as Record<string, unknown>; const n = (v: unknown, d: number) => (typeof v === "number" ? String(v) : String(d)); return { hon: n(k.hon, 100), jonai: n(k.jonai, 50), free: n(k.free, 30) }; })(),
      cash_float: typeof sj.cash_float_default === "number" && sj.cash_float_default > 0 ? String(sj.cash_float_default) : "", close_day: typeof sj.settlement_close_day === "number" ? String(sj.settlement_close_day) : "31",
    };
    setCur(p); setForm(p); setLoaded(true);
    setAdj(payAdjustModeOf({ feeOn: PAY_FEE_KEYS.some((k) => p.pay_fee[k] !== ""), discOn: p.pay_disc_cash !== "" })); // ★0187
    const v = payTimeBasisViewOf(sj); setTb(v); setTbPick(v.next ?? v.current); setTbMsg(null); // ★324
    const { count } = await supabase.from("payroll_runs").select("id", { count: "exact", head: true }).eq("store_id", storeSel); // ★324: runs の有無（新規 fetch はこの 1 回）
    setTbRuns(count ?? 0);
  }, [storeSel]);
  useEffect(() => { void load(); }, [load]);

  // 変更分だけを patch に（trim 後の比較・空欄は '' のまま送る＝short は RPC 側で null 化）
  const patchOf = (): Record<string, unknown> => {
    const out: Record<string, unknown> = { ...opsPatchOf(form.ops, cur.ops) }; // ★0164（便 W5-2a）: 会計と運用の 7 列（変更分だけ）
    // ★2026-11-18（Agoora の決定）: 略称・店舗コード・表示名は画面から外した＝送らない（保存済みの値は DB に残す・消さない・書き換えない）
    for (const k of ["name", "customer_purpose"] as const) {
      const v = form[k].trim();
      if (v !== cur[k]) out[k] = v;
    }
    // ★0153（裁定305-11）: 保持年数は整数 1〜10（数値で送る＝RPC は 'bad type'／'bad customer_retention_years' で二段）
    if (form.customer_retention_years.trim() !== cur.customer_retention_years) out.customer_retention_years = Number(form.customer_retention_years);
    // ★裁定317（便 AB-6）: 送りの基本額は数値で送る（空欄＝0＝未設定）。送りの方式が一律の店は欄が非活性＝差分が出ない
    if (form.okuri_base_amount !== cur.okuri_base_amount) out.okuri_base_amount = form.okuri_base_amount === "" ? 0 : Number(form.okuri_base_amount);
    // ★0172（裁定349／380・便 P172）: 店設定 3 キー（文字列 2・整数 1＝set_store_profile の白名単と検証 'bad settlement_cycle'／'bad mid_pay'／'bad shift_auto_confirm_hours'）
    if (form.settlement_cycle !== cur.settlement_cycle) out.settlement_cycle = form.settlement_cycle;
    if (form.mid_pay !== cur.mid_pay) out.mid_pay = form.mid_pay;
    // ★裁定560（mig pay_twice_560 の白名単と検証 'bad pay_split'／'bad first_half_pay_day'）: 支払いの回数（文字列 2 値）・前半分の支払日（整数 16〜31・空欄＝null＝鍵を消す）。変えた時だけ送る
    if (form.pay_split !== cur.pay_split) out.pay_split = form.pay_split;
    if (form.first_half_pay_day.trim() !== cur.first_half_pay_day) { const d = firstHalfPayDayInputOf(form.first_half_pay_day); out.first_half_pay_day = d.ok ? d.value : form.first_half_pay_day.trim(); }
    if (form.shift_auto_confirm_hours !== cur.shift_auto_confirm_hours) out.shift_auto_confirm_hours = Number(form.shift_auto_confirm_hours);
    // ★便 P173（裁定393・0173 set_store_profile 白名単）: pay_fee_rates（object・整数 0〜100・空欄＝0）。★束 E-3 版 4（Agoora 12/9・案 1）: join_mode は送らない（欄を外した・set_store_profile は patch に無い鍵を触らない＝今の値が残る）
    if (PAY_FEE_KEYS.some((k) => form.pay_fee[k] !== cur.pay_fee[k])) out.pay_fee_rates = Object.fromEntries(PAY_FEE_KEYS.map((k) => [k, form.pay_fee[k].trim() === "" ? 0 : Number(form.pay_fee[k])]));
    // ★0187（便 CASH・MIG_0187_APPLIED）: 現金割引の率（pay_discount_rates＝他キーの現値ごと丸ごと・小数 1 桁）と基準（pay_discount_base）＝フラグ false の間は送らない（pay_discount_base が白名単に無い）
    if (mig0187On()) {
      if (form.pay_disc_cash !== cur.pay_disc_cash) out.pay_discount_rates = { ...form.pay_disc_rates_raw, cash: discountRateInputOf(form.pay_disc_cash) ?? -1 };
      if (form.pay_disc_base !== cur.pay_disc_base) out.pay_discount_base = form.pay_disc_base;
    }
    // ★0190（裁定436 ①a・MIG_0190_APPLIED）: 打刻ゲート＝boolean を明示値で送る（規約 7・白名単 'duty_gate'）。フラグ false の間は送らない（白名単に無い＝'bad key'）
    // ★M-143: duty_gate は送らない（スイッチを撤去）
    // ★0192 M-49（MIG_0192_APPLIED）: kiosk_person_idle_minutes＝整数 1〜120（白名単・検証は RPC＝'bad kiosk_person_idle_minutes'）。フラグ false の間は送らない
    if (mig0192On() && form.kiosk_person_idle !== cur.kiosk_person_idle) out.kiosk_person_idle_minutes = Number(form.kiosk_person_idle); // ★2026-11-13（相談役■2 c）: 3〜10 の整数だけ（保存の前に止める）
    // ★便 E（0197 用＝裁定455）: punch_mode と窓の 2 キー（白名単は 0197＝フラグ false の間は送らない）
    if (mig0197On()) {
      if (form.punch_mode !== cur.punch_mode) out.punch_mode = form.punch_mode;
      if (form.reg_win_before !== cur.reg_win_before) out.register_window_before_min = Number(form.reg_win_before);
      if (form.reg_win_after !== cur.reg_win_after) out.register_window_after_min = Number(form.reg_win_after);
    }
    // ★0191 ★1（MIG_0191_APPLIED）: 5 キー＝変更分だけ数値／文字列で（白名単・検証は RPC＝'bad kind_back_rate'／'bad withholding_default_*'／'bad cash_float_default'／'bad settlement_close_day'）。フラグ false の間は送らない
    if (mig0191On()) {
      if ((["hon", "jonai", "free"] as const).some((k) => form.kind_back[k] !== cur.kind_back[k])) out.kind_back_rate = { hon: Number(form.kind_back.hon), jonai: Number(form.kind_back.jonai), free: Number(form.kind_back.free) };
      // ★決め 8（#182・Agoora 2026-11-28）: withholding_default_cast／withholding_default_staff は送らない（欄を外した・白名単のキーは次に set_store_profile を作り直すときに外す）
      if (form.cash_float !== cur.cash_float) out.cash_float_default = form.cash_float.trim() === "" ? 0 : Number(form.cash_float);
      // ★裁定334 に画面を合わせる（2026-11-12 相談役）: 締め日は月末固定＝settlement_close_day は送らない（白名単のキーは次に set_store_profile を作り直すときに外す）
    }
    return out;
  };
  const dirty = Object.keys(patchOf()).length > 0;

  async function save() {
    const patch = patchOf();
    if (!Object.keys(patch).length) { setMsg("変更がありません"); return; }
    if ("name" in patch && (String(patch.name).length < 1 || String(patch.name).length > 50)) { setMsg("店舗名は 1〜50 文字で入力してください"); return; }
    if ("kiosk_person_idle_minutes" in patch && !kioskPersonIdleValidOf(String(patch.kiosk_person_idle_minutes))) { setMsg("操作が無いと戻るまでの時間は 3〜10 分の整数にしてください"); return; } // ★2026-11-13（相談役■2 c）
    if ("customer_retention_years" in patch && (!Number.isInteger(patch.customer_retention_years) || (patch.customer_retention_years as number) < 1 || (patch.customer_retention_years as number) > 10)) { setMsg("保持年数は 1〜10 の整数で入力してください"); return; }
    if ("customer_purpose" in patch && String(patch.customer_purpose).length > 200) { setMsg("利用目的は 200 文字までです"); return; }
    if ("first_half_pay_day" in patch) { const d = firstHalfPayDayInputOf(form.first_half_pay_day); if (!d.ok) { setMsg(d.err); return; } } // ★裁定560: RPC の 'bad first_half_pay_day' を先回り
    if ("okuri_base_amount" in patch && (!Number.isInteger(patch.okuri_base_amount) || (patch.okuri_base_amount as number) < 0 || (patch.okuri_base_amount as number) > 99999)) { setMsg("送りの基本額は 0〜99,999 の整数で入力してください"); return; }
    if ("pay_discount_rates" in patch && ((patch.pay_discount_rates as { cash: number }).cash < 0)) { setMsg("現金割引の率は 0〜100（小数 1 桁まで）で入力してください"); return; } // ★0187（便 CASH）: RPC の 'bad pay_discount_rates' を先回り
    // ★0164（便 W5-2a）: 会計と運用＝RPC の 'bad pay_day'／'bad payment_methods'／'bad punch_methods' と同じ条件を先回り（二重防御の外側）
    { const e = opsPatchErrorOf(patch); if (e) { setMsg(e); return; } }
    setBusy(true); setMsg(null);
    // ★0203（2 号店の段 1・■2-c）: 支払日は会社で 1 つ＝set_org_pay_day（会社の全店の pay_day も同じ値にそろう）。旗 false は今のまま（店の patch）
    // ★相談役 11/26 の便 M の差し替え（裁定507＝支払日は店ごと）: 支払日も今見ている店（この枠の店）だけに書く＝set_org_pay_day（全店にそろえる）は呼ばない
    const orgPay: number | null = null;
    if (orgPay !== null) delete patch.pay_day;
    const { error } = Object.keys(patch).length > 0 || orgPay === null ? await setStoreProfile(patch) : { error: null };
    let { error: pe } = !error && orgPay !== null ? await createClient().rpc("set_org_pay_day", { p_pay_day: orgPay }) : { error: null };
    // ★0203 版 2（相談役 11/23 14:10 の ■2-d）: デモの会社は会社の支払日を書かない（毎朝の入れ直しで店だけ戻る＝ずれる）＝今の道（店の patch）のまま
    if (pe && /forbidden \(demo\)/.test(pe.message) && orgPay !== null) ({ error: pe } = await setStoreProfile({ pay_day: orgPay }));
    setBusy(false);
    if (error) { setMsg(`保存に失敗: ${storeProfileErrJa(error.message)}`); return; }
    if (pe) { setMsg(`支払日の保存に失敗: ${storeProfileErrJa(pe.message)}`); return; }
    setMsg(card1 ? `${card1Title}を保存しました` : `${opsTitle}を保存しました`);
    if ("punch_mode" in patch || "punch_methods" in patch) window.dispatchEvent(new CustomEvent<PunchSettingsDetail>(PUNCH_SETTINGS_EVENT, { detail: { storeId: storeSel, punchMode: form.punch_mode, methods: form.ops.punch_methods } })); // ★0367: 打刻の設定の「判定方法」の選びへ
    await load();
  }
  // ★0367（紙の 1）: 打刻の選びと 3 つの印は 1 つの口から。「本人のスマホだけ」×「店の端末のみ」になる変更は入れない（元のまま）＋判定方法の欄へ動く
  const [methodFirst, setMethodFirst] = useState(false);
  const setPunch = (punch_mode: Profile["punch_mode"], punch_methods: OpsProfile["punch_methods"]) => {
    if (punchMethodFirstOf({ punchMode: punch_mode, pm: punch_methods, restrictMode: restrictModeSaved })) { setMethodFirst(true); goPunchMethod(); return; }
    setMethodFirst(false);
    setForm((f) => ({ ...f, punch_mode, ops: { ...f.ops, punch_methods } }));
  };
  useEffect(() => { // 判定方法を保存した後は、ここで読み直さずにもう一度選べる（同じ店だけ）
    const on1 = (e: Event) => { const d = (e as CustomEvent<PunchSettingsDetail>).detail; if (d?.storeId === storeSel && d.restrictMode !== undefined) { setRestrictModeSaved(d.restrictMode); setMethodFirst(false); } };
    window.addEventListener(PUNCH_SETTINGS_EVENT, on1);
    return () => window.removeEventListener(PUNCH_SETTINGS_EVENT, on1);
  }, [storeSel]);
  const methodFirstShown = methodFirst || punchMethodFirstOf({ punchMode: form.punch_mode, pm: form.ops.punch_methods, restrictMode: restrictModeSaved });
  const setOps = (patch: Partial<OpsProfile>) => setForm((f) => ({ ...f, ops: { ...f.ops, ...patch } }));
  // ★0172（便 P172）: set_store_profile の呼び口は 1 箇所（店舗情報の保存と自動確定時間の保存が共用）
  const setStoreProfile = (patch: Record<string, unknown>) => createClient().rpc("set_store_profile", { p_store_id: storeSel, p_patch: patch });
  // ★0172（裁定380・便 P172）: 自動確定時間だけを保存（シフト運用の節は店舗情報の保存ボタンと別のタブに出る）
  async function saveShiftAuto() {
    const v = Number(form.shift_auto_confirm_hours);
    if (!Number.isInteger(v) || v < 0 || v > 168) { setMsg("自動確定時間は 0〜168 の整数で指定してください"); return; }
    setBusy(true); setMsg(null);
    const { error } = await setStoreProfile({ shift_auto_confirm_hours: v }); // ★0172: RPC の呼び口は 1 箇所（setStoreProfile＝mt(7-3) の pin）
    setBusy(false);
    if (error) { setMsg(`保存に失敗: ${storeProfileErrJa(error.message)}`); return; }
    setMsg(v > 0 ? `自動確定時間を ${v} 時間後に設定しました` : "自動確定しない設定にしました");
    await load();
  }
  const onOff = (v: boolean, lbl: string, onChange: (b: boolean) => void) => (
    <OnOffSeg value={v} onChange={(x) => onChange(x === true)} ariaLabel={lbl} />/* ★便 GV-C C-9（GV-52） */
  );

  // ★裁定324（0159・便 C-1）: set_store_pay_time_basis(p_store_id, p_value, p_apply)＝runs 0 行は 'now'・1 行以上は 'next'（次の暦月の 1 日から）
  async function saveTimeBasis() {
    if (tbBusy || tbRuns === null) return;
    setTbBusy(true); setTbMsg(null);
    const supabase = createClient();
    const apply = payTimeBasisApplyOf(tbRuns);
    const { error } = await supabase.rpc("set_store_pay_time_basis", { p_store_id: storeSel, p_value: tbPick, p_apply: apply });
    setTbBusy(false);
    if (error) { setTbMsg(`保存に失敗: ${rpcErrJa(error.message)}`); return; }
    setTbMsg(apply === "now" ? `勤務時間の計算基準を「${PAY_TIME_BASIS_LABEL[tbPick]}」にしました` : `勤務時間の計算基準を次の期から「${PAY_TIME_BASIS_LABEL[tbPick]}」にしました`);
    await load();
  }

  const field = (k: "name" | "short" | "store_code" | "display_name" | "customer_purpose", lbl: string, max: number, hint: string) => (
    <label style={{ display: "block", minWidth: 0 }}>
      <span style={label}>{lbl}{k === "name" && <span style={{ marginLeft: 6, fontSize: 14, fontWeight: 700, color: "var(--danger, #c0392b)" }} data-field-required="1">必須</span>}<HelpQ spot={k === "name" ? "store.name" : k === "customer_purpose" ? "store.purpose" : undefined}>{hint}</HelpQ></span>
      <input value={form[k]} maxLength={max} disabled={busy || !loaded}
        onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} style={input} aria-label={lbl} />
    </label>
  );

  return (
    <>
      {isOwner && card1 && (
        <section className="nox-cardtop" style={t.card}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 10 }}>
            <div>
              <h2 style={{ ...secTitle, margin: 0 }}>{card1Title}</h2>
              <p style={{ ...t.sub, fontSize: 14, margin: "4px 0 0" }}>変更した項目だけを保存します（管理者のみ）。</p>
            </div>
            {stores.length > 1 && (
              <select value={storeSel} onChange={(e) => setStoreSel(e.target.value)} style={{ ...input, width: "auto" }} aria-label="店舗">
                {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10 }}>
            {on("profile") && field("name", "店舗名", 50, "") /* ★字の便 1（判定 21・紙 2-1）: 必須は欄の印・50 文字は断りの字（保存時） */}
            {/* ★2026-11-18（Agoora の決定）: 「詳しい設定（略称・店舗コード・表示名）」を外した。3 つは画面・帳票・計算のどこでも読まれていない（このパネルだけ）。DB の列と保存済みの値は残す（送らない） */}
            {/* ★0153（裁定305-11／293-4）: 顧客情報の利用目的（200 文字）・保持年数（1〜10・既定 5＝最終来店日＋年数が retention_until）→ ★MC2: データ管理の面（sections に "data"） */}
            {on("data") && field("customer_purpose", "顧客情報の利用目的", 200, "顧客への説明に使います") /* ★字の便 1（紙 2-2）: 200 文字は断りの字 */}
            {on("data") && <label style={{ display: "block", minWidth: 0 }}>
              <span style={label}>顧客情報の保持年数<HelpQ spot="store.retention" /></span>
              <input type="number" min={1} max={10} step={1} inputMode="numeric" value={form.customer_retention_years} disabled={busy || !loaded}
                onChange={(e) => setForm((f) => ({ ...f, customer_retention_years: e.target.value }))} style={input} aria-label="顧客情報の保持年数" />
              <span style={{ display: "block", fontSize: 14, color: "var(--ink)", marginTop: 4 }} data-field-default="retention">既定 5 年・最終来店日から数えます</span>{/* ★字の便 1（判定 21 (イ)・紙 2-3）: 既定値は欄の下の状態・範囲（1〜10）は断りの字 */}
            </label>}
            {/* ★裁定576（2026-12-07）: マイナンバーの廃棄の目安の年数の欄を外した（年数の設定は使わない＝候補は最後に報酬の支払いがあった年の翌年 2/1 から）。保存済みの値は消さない（送らない・読まない） */}
            {/* ★裁定317（0158・便 AB-6）: 送りの基本額＝退勤の「送り あり」で記録する 1 回分の金額。送りの方式が実費の店だけ入力できる */}
            {on("payprof") && <label style={{ display: "block", minWidth: 0 }}>
              <span style={label}>送りの基本額<HelpQ spot="store.okuri_base" /></span>
              <MoneyInput value={form.okuri_base_amount} disabled={busy || !loaded || !form.okuri_actual} width="100%" style={{ padding: "8px 10px", fontSize: 14 }} ariaLabel="送りの基本額"
                onChange={(v) => setForm((f) => ({ ...f, okuri_base_amount: v.slice(0, 5) }))} />
              {!form.okuri_actual && loaded && <span style={{ display: "block", fontSize: 14, color: "var(--ink)", marginTop: 4 }} data-field-state="okuri-off">送りの方式が「なし」の店では使いません（送りの方式は「設定 › キャスト・報酬 › 控除・送り」で切り替えます）</span>}
              {form.okuri_actual && loaded && form.okuri_base_amount === "" && <span style={{ display: "block", fontSize: 14, color: "var(--ink)", marginTop: 4 }} data-field-state="okuri-unset">未設定（店が締めで金額を決めます）</span>}{/* ★字の便 1（判定 21 (イ)・紙 2-4）: 空欄の意味は状態・範囲（0〜99,999）は断りの字 */}
            </label>}
            {/* ★0172（裁定349・便 P172）: 精算方式（源泉の暦日数の単位＝月次／半月／週次／日次）と途中払い（なし／前払）＝settings_json の 2 キー（set_store_profile の白名単） */}
            {on("payprof") && <label style={{ display: "block", minWidth: 0 }}>
              <span style={label}>精算方式<HelpQ spot="store.settle">源泉の計算期間（暦日数）の単位</HelpQ></span>
              <span data-settlement-cycle="1" style={{ display: "block" }}><SegSelect value={form.settlement_cycle} disabled={busy || !loaded} onChange={(v) => setForm((f) => ({ ...f, settlement_cycle: v }))} options={SETTLEMENT_CYCLE_OPTIONS} ariaLabel="精算方式" wrap /></span>
              <span style={{ display: "block", fontSize: 14, color: "var(--ink)", lineHeight: 1.7, marginTop: 4 }} data-no-effect-note="settlement-cycle"><b>半月・週次を選んでも、給与の期間は 1 か月のままです。</b>月 2 回払いは「支払いの回数」で決めます</span>{/* ★M-82・★M-191（2026-11-12）: wrap＝全部の選択肢を読める（右端の「半月（13〜16）」が切れていた） */}
            </label>}
            {/* ★束 E-3 版 4（Agoora 12/9 の決め＝案 1）: 「途中合流」（join_mode）の欄と注は外した＝旗 0283 の後はどこにも効かない（卓の「＋」は人数単位のセットなら毎回「セットを足しますか」で聞く・check_set_people は join_mode を読まない）。settings_json の値は消さない・書き換えない */}
            {/* ★便 P173（裁定393・0173）: 支払方法別の手数料（お客様負担）＝入金額×率・伝票に行・日報に合計 1 行・キャスト売上には含めない。既存店は欠損＝0（新規店の初期値はカード 10%） */}
            {on("regprof") && mig0187On() && <div style={{ minWidth: 0, gridColumn: "1 / -1" }} data-pay-adjust="1">{/* ★0187（便 CASH・Agoora 確定 10/27）: 支払方法の調整＝なし／カード手数料／現金割引／両方。現金割引の率と割引対象（合計から＝既定／小計から＝税理士 T15 の回答待ちの仮置き） */}
              <span style={label}>支払方法の調整<HelpQ spot="store.pay_adjust">お客様への手数料の上乗せ・現金のときの割引</HelpQ></span>
              <span className="nox-seg" role="radiogroup" aria-label="支払方法の調整" style={{ display: "inline-flex", flexWrap: "wrap" }}>
                {PAY_ADJUST_MODES.map((m) => (
                  <button key={m} type="button" className={adj === m ? "on" : ""} data-pay-adjust-opt={m} disabled={busy || !loaded} style={{ fontWeight: 800, fontSize: 14, padding: "6px 12px" }}
                    onClick={() => { setAdj(m); setForm((f) => ({ ...f, pay_fee: payAdjustHasFee(m) ? f.pay_fee : { card: "", emoney: "", other: "" }, pay_disc_cash: payAdjustHasDisc(m) ? f.pay_disc_cash : "" })); }}>{PAY_ADJUST_LABEL[m]}</button>
                ))}
              </span>
              {payAdjustHasDisc(adj) && <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2fr)", gap: 8, marginTop: 8 }}>
                <label style={{ display: "block", minWidth: 0, fontSize: 14 }}>現金割引の率
                  <UnitBox post="%" width="100%"><input type="number" min={0} max={100} step={0.1} inputMode="decimal" value={form.pay_disc_cash} disabled={busy || !loaded} aria-label="現金割引の率" data-pay-disc-cash="1"
                    onChange={(e) => setForm((f) => ({ ...f, pay_disc_cash: e.target.value.replace(/[^0-9.]/g, "").slice(0, 5) }))} style={{ ...input, marginTop: 2 }} placeholder="10" /></UnitBox>
                </label>
                <label style={{ display: "block", minWidth: 0, fontSize: 14 }}>割引対象
                  <span data-pay-disc-base="1" style={{ display: "block" }}><SegSelect value={form.pay_disc_base} disabled={busy || !loaded} onChange={(v) => setForm((f) => ({ ...f, pay_disc_base: v === "subtotal" ? "subtotal" : "total" }))} options={(["total", "subtotal"] as PayDiscountBase[]).map((v) => [v, PAY_DISCOUNT_BASE_SHORT[v]] as const)} ariaLabel="割引対象" style={{ marginTop: 2 }} /></span>{/* ★M-82・★2026-11-20 午後（相談役 ⑤）: 長い語（「小計から（税・サ…」）が欄で切れていた＝選択肢は短い語・中身はすぐ下の 1 行の説明 */}
                </label>
                <span style={{ gridColumn: "1 / -1", fontSize: 14, color: "var(--sub)", lineHeight: 1.6 }}>合計から＝税・サービス料込みの残額×率を最後に引き、店の端数処理で丸めます（既定・税理士に確認中）。小計から＝税・サービス料の前の小計から引いてから税・サービス料。入金のたびに「率を指定／額を指定／なし」で上書きできます（店長以上）。</span>
              </div>}
            </div>}
            {on("regprof") && (!mig0187On() || payAdjustHasFee(adj)) && <div style={{ minWidth: 0 }} data-pay-fee-rates="1">
              <span style={label}>支払方法別の手数料（お客様負担）<HelpQ spot="store.pay_fee">0 は手数料なし（モーダルに出ません）</HelpQ></span>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))", gap: 8, marginTop: 4 }} data-pay-fee-grid="1">{/* ★2026-11-12: 3 等分（minmax(0, …)）は狭いと数字が消えた＝下限 96px で折り返す */}
                {PAY_FEE_KEYS.map((k) => (
                  <label key={k} style={{ display: "block", minWidth: 0, fontSize: 14 }}>{PAY_FEE_KEY_LABEL[k]}
                    <UnitBox post="%" width="100%"><input type="number" min={0} max={100} step={1} inputMode="numeric" value={form.pay_fee[k]} disabled={busy || !loaded} aria-label={`${PAY_FEE_KEY_LABEL[k]}の手数料率`}
                      onChange={(e) => setForm((f) => ({ ...f, pay_fee: { ...f.pay_fee, [k]: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) } }))} style={{ ...input, marginTop: 2 }} placeholder="0" data-pay-fee-pct={k} /></UnitBox>{/* ★M-190（2026-11-12）: 欄に「%」（指名の割合の欄と同じ形） */}
                  </label>
                ))}
              </div>
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 4 }}>店負担のカード決済手数料（経費の見込み）は 料金・会計 › 会計設定 の「カード手数料（店の負担）」の率で別に集計します。</span>
            </div>}
            {on("payprof") && <label style={{ display: "block", minWidth: 0 }}>
              <span style={label}>途中払い<HelpQ spot="store.mid_pay">{mig0291On() ? MID_PAY_TIP_0291 : "前払（仮払）は控除なし＝期の精算で控除"}</HelpQ></span>
              <span data-mid-pay="1" style={{ display: "block" }}><SegSelect value={form.mid_pay} disabled={busy || !loaded} onChange={(v) => setForm((f) => ({ ...f, mid_pay: v }))} options={mig0291On() ? MID_PAY_OPTIONS_0291 : MID_PAY_OPTIONS} ariaLabel="途中払い" /></span>{/* ★M-82 */}
            </label>}
            {/* ★裁定560（Agoora 2026-11-29・月 2 回払い）: 支払いの回数＝月 1 回（既定・鍵なし）／月 2 回。締め（確定）は月 1 回のまま＝給与の計算はこの鍵を読まない。「途中払い」とは別の軸 */}
            {on("payprof") && mig0291On() && <label style={{ display: "block", minWidth: 0 }}>{/* ★0291: 旗 true（白名単に pay_split が入った後）だけ */}
              <span style={label}>{PAY_SPLIT_FIELD_LABEL}<HelpQ spot="store.pay_split">{PAY_SPLIT_FIELD_TIP}</HelpQ></span>
              <span data-pay-split="1" style={{ display: "block" }}><SegSelect value={form.pay_split} disabled={busy || !loaded} onChange={(v) => setForm((f) => ({ ...f, pay_split: v }))} options={PAY_SPLIT_OPTIONS} ariaLabel={PAY_SPLIT_FIELD_LABEL} wrap /></span>
            </label>}
            {on("payprof") && mig0291On() && form.pay_split === "twice" && <label style={{ display: "block", minWidth: 0 }}>
              <span style={label}>{FIRST_HALF_PAY_DAY_LABEL}<HelpQ spot="store.first_half_day">{FIRST_HALF_PAY_DAY_TIP}</HelpQ></span>
              <span style={{ display: "block" }} data-first-half-pay-day="1"><UnitBox pre="当月" post="日" width={156}><input type="number" min={16} max={31} step={1} inputMode="numeric" value={form.first_half_pay_day} disabled={busy || !loaded} onChange={(e) => setForm((f) => ({ ...f, first_half_pay_day: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) }))} style={input} aria-label={FIRST_HALF_PAY_DAY_LABEL} /></UnitBox></span>
              <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 4 }}>前半分の額は、給与の画面の「前半分の支払い（1〜15 日）」が 1〜15 日の実績から出します。月の締めと確定は今までどおり月 1 回です。</span>
            </label>}
            {/* ★MC2: データ管理の面には操作ログの保持（7 年固定）の注記を同じカードに */}
            {on("data") && !on("ar") && (
              <p style={{ fontSize: 14, color: "var(--sub)", margin: 0, lineHeight: 1.7, gridColumn: "1 / -1" }}>
                操作ログの保持: <b style={{ color: "var(--v2-text)" }}>7 年（固定）</b>。7 年を過ぎた操作ログは運用者が定期的に削除し、削除した件数と期間だけが記録に残ります。
              </p>
            )}
          </div>
          {msg && (
            <Toast msg={msg} style={{ margin: "10px 0 0" }} />
          )}
          <div className="nox-actions nox-settings-save" style={{ marginTop: 12 }} data-settings-save="1">{/* ★2026-11-16（B6）: 保存はカードの下に固定（見つけやすい位置＝試作の保存の帯） */}
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy || !dirty} onClick={() => { setForm(cur); setMsg(null); }}>元に戻す</button>
            <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !dirty || !loaded} onClick={() => void save()}>{`${card1Title}を保存`}</button>
          </div>
        </section>
      )}

      {/* ★0164（裁定331 C 5 項目＋裁定334・便 W5-2a）: 会計と運用＝stores の列 7 つを set_store_profile の patch で保存（owner のみ＝RPC と同じ）。
          インボイス登録日（印字判定は receipt 側＝W5-3）／支払日（締め日は月末固定＝334・表示と案内用）／内税表示（表示だけ・計算不変）／
          フロア（VIP・カウンターの種別表示＝register／seats が読む・既存の席は残る）／支払い方法（レジのボタン出し分け・現金は常に ON）／打刻方法（1 つ以上・RPC は拒否しない） */}
      {isOwner && opsCard && (
        <section className="nox-cardtop" style={t.card} aria-label={opsTitle}>
          <h2 style={{ ...secTitle, margin: "0 0 4px" }}>{opsTitle}</h2>
          <p style={{ ...t.sub, fontSize: 14, margin: "0 0 10px" }}>変更した項目だけを保存します（管理者のみ）。</p>
          {loaded && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
              {on("opsTax") && <label style={{ display: "block", minWidth: 0 }}>
                <span style={label}>インボイス登録日<HelpQ spot="store.invoice_date">登録日より前の会計の領収書には登録番号を出しません。空欄のときは判定しません（番号を出すかは 料金・会計 › 会計設定 の「インボイス」が「登録済み」かどうかで決まります）</HelpQ></span>{/* ★119（裁定559-7）: 空欄＝未登録ではない＝判定しない */}
                <DatePicker value={form.ops.invoice_registered_on} disabled={busy} onChange={(v) => setOps({ invoice_registered_on: v })} ariaLabel="インボイス登録日" />{/* ★M-82 */}
              </label>}
              {on("opsPay") && <label style={{ display: "block", minWidth: 0 }}>
                <span style={label}>給与の支払日<HelpQ spot="store.payday" /></span>
                <span style={{ display: "block" }} data-pay-day-unit="1"><UnitBox pre="翌月" post="日" width={156}><input type="number" min={1} max={31} step={1} inputMode="numeric" value={form.ops.pay_day} disabled={busy} onChange={(e) => setOps({ pay_day: e.target.value })} style={input} aria-label="給与の支払日" /></UnitBox></span><span style={{ display: "block", fontSize: 14, color: "var(--ink)", marginTop: 4 }} data-field-state="payday">締め日は月末（固定）</span>{/* ★字の便 1（判定 21 (イ)・紙 2-9）: 範囲は断りの字・締め日は状態 */}{/* ★2026-11-27（相談役 15:50・Agoora 15:44）: 「翌月 [10] 日」の単位（体入の日数の欄と同じ箱・幅は 2 桁ぶん・値と決まりとエラーの文は変えない・保存のボタンの位置＝裁定504-1 には触れない） */}
              </label>}
              {on("opsTax") && <div style={{ minWidth: 0 }}>
                <span style={label}>消費税の表示<HelpQ spot="store.tax_view">料金・会計 › 会計設定 の「価格表示」を写して出します（ここでは変えられません）</HelpQ></span>
                <p style={{ fontSize: 14, color: "var(--sub)", margin: "4px 0" }} data-tax-display-source="price_display">消費税の表示（内税／外税）は、料金・会計 › 会計設定 の「価格表示」に従います（今は{form.ops.tax_inclusive_display ? "内税" : "外税"}表示）。変えるときは 商品・料金 › 料金・会計 › 会計設定 で（内税と外税では会計の計算も変わります）。</p>{/* ★0201b の前提（2026-11-11）: スイッチは撤去＝正本は price_display */}
              </div>}
              {on("opsReg") && <div style={{ minWidth: 0 }}>
                <span style={label}>フロア<HelpQ spot="store.floor">OFF の席種はレジの卓席と席・卓の選択肢に出しません（登録済みの席は残ります）</HelpQ></span>
                <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center" }}>
                  <span style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 14 }}>VIP {onOff(form.ops.use_vip, "VIP 席を使う", (b) => setOps({ use_vip: b }))}</span>
                  <span style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 14 }}>カウンター {onOff(form.ops.use_counter, "カウンターを使う", (b) => setOps({ use_counter: b }))}</span>
                </div>
              </div>}
              {on("opsReg") && <div style={{ minWidth: 0 }}>
                <span style={label}>お客様の支払い方法</span>{/* ★字の便 1（紙 2-14）: ⓘ をやめた＝「現金は常に ON」は現金の欄の状態 */}
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 14 }}>
                  {PAYMENT_METHOD_LABEL.map(([k, l]) => (
                    <label key={k} style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
                      <input type="checkbox" checked={form.ops.payment_methods[k]} disabled={busy || k === "cash"} aria-label={`支払い方法 ${l}`}
                        onChange={(e) => setOps({ payment_methods: { ...form.ops.payment_methods, [k]: e.target.checked, cash: true } })} />{l}{k === "cash" && <span style={{ fontSize: 14 }} data-pay-cash-always="1">（常に ON）</span>}
                    </label>
                  ))}
                </div>
              </div>}
              {on("opsShift") && <div style={{ minWidth: 0 }}>
                {mig0197On() && (/* ★便 E（0197 用＝裁定455 の 4）→ ★束 T（食い違い 99・案 A）: 「打刻」と「キャストの打刻」を 1 つの問い（4 択）に＝保存する値（punch_mode と punch_methods）は今のまま */
                  <div style={{ margin: "0 0 10px" }} data-punch-choice={punchChoice4Of(form.punch_mode, form.ops.punch_methods)}>
                    <span style={label}>打刻</span>
                    <SegSelect value={punchChoice4Of(form.punch_mode, form.ops.punch_methods)}
                      onChange={(v) => { const x = punchChoice4FormOf(v as PunchChoice4, form.ops.punch_methods); setPunch(x.punch_mode, x.punch_methods); }}
                      options={punchChoice4OptionsOf()} disabled={busy} ariaLabel="打刻" wrap />
                    <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 4, lineHeight: 1.7 }} data-punch-choice-note="1">{PUNCH_CHOICE4_NOTE[punchChoice4Of(form.punch_mode, form.ops.punch_methods)]}</span>
                    {form.punch_mode === "store" && (
                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 6, fontSize: 14 }} data-register-window="1">
                        <span>スマホのレジを開ける窓＝確定シフトの開始</span>
                        <input inputMode="numeric" value={form.reg_win_before} onChange={(e) => setForm((f) => ({ ...f, reg_win_before: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) }))} style={{ ...t.input, width: 64 }} aria-label="開始の何分前" disabled={busy} />
                        <span>分前 〜 終了</span>
                        <input inputMode="numeric" value={form.reg_win_after} onChange={(e) => setForm((f) => ({ ...f, reg_win_after: e.target.value.replace(/[^0-9]/g, "").slice(0, 3) }))} style={{ ...t.input, width: 64 }} aria-label="終了の何分後" disabled={busy} />
                        <span>分後（0〜240）</span>
                      </div>
                    )}
                  </div>
                )}
                {methodFirstShown && <p role="alert" data-punch-method-first="store-profile" style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700, color: "var(--bad)", lineHeight: 1.7 }}>{PUNCH_METHOD_FIRST_TEXT}</p>}{/* ★0367 */}
                {!methodFirstShown && punchChoiceConflictOf({ punchMode: form.punch_mode, selfOn: form.ops.punch_methods.self, restrictMode: restrictModeSaved }) && (/* ★177（裁定588）: 「本人のスマホからも」×判定方法「店の端末のみ」＝赤の 1 行（保存は止めない） */
                  <p data-punch-conflict="store-profile" style={{ margin: "0 0 10px", fontSize: 14, color: "var(--bad)", lineHeight: 1.7 }}>{PUNCH_CONFLICT_TEXT_STORE_PROFILE}</p>
                )}
                {!mig0197On() && (<>
                <span style={label}>キャストの打刻</span>{/* ★便 X13-G W-23: 使う／使わない（店が勤怠を記録）＝下の打刻方法（punch_methods）の組合せ（★束 T＝99: 旗 0197 の後は上の 4 択に畳んだ） */}
                <div style={{ margin: "0 0 8px" }} data-cast-punch="1">
                  <SegSelect value={castPunchOffOf(form.ops.punch_methods) ? "off" : "on"} onChange={(v) => { if (v !== "on") selfBeforeOff.current = form.ops.punch_methods.self; setOps({ punch_methods: castPunchMethodsOf(v === "on", form.ops.punch_methods, undefined, v === "on" ? selfBeforeOff.current : undefined) }); }}
                    options={[["on", "使う"], ["off", "使わない（店が勤怠を記録）"]] as const} disabled={busy} ariaLabel="キャストの打刻" />
                  <span style={{ display: "block", fontSize: 14, color: "var(--sub)", marginTop: 4, lineHeight: 1.7 }}>{CAST_PUNCH_OFF_NOTE}</span>
                </div>
                </>)}
                <span style={label}>出退勤の打刻<HelpQ spot="store.punch_ways">OFF は導線を出しません</HelpQ></span>{/* ★字の便 1（紙 2-19）: 「1 つ以上」は断りの字 */}
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 14 }}>
                  {PUNCH_METHOD_LABEL.map(([k, l]) => (
                    <label key={k} style={{ display: "inline-flex", gap: 5, alignItems: "center" }}>
                      <input type="checkbox" checked={form.ops.punch_methods[k]} disabled={busy} aria-label={`打刻方法 ${l}`}
                        onChange={(e) => setPunch(form.punch_mode, { ...form.ops.punch_methods, [k]: e.target.checked })} />{l}
                    </label>
                  ))}
                </div>
                {mig0233On() && !form.ops.punch_methods.kiosk && (<span data-kiosk-punch-off-warn="1" style={{ display: "block", fontSize: 14, color: "var(--danger, #c0392b)", marginTop: 4, lineHeight: 1.7 }}>{punchSelfOnlyOf({ punch_mode: form.punch_mode }, form.ops.punch_methods) ? KIOSK_PUNCH_OFF_WARN_SELF /* ★0367 */ : KIOSK_PUNCH_OFF_WARN}</span>)}{/* ★0233（食い違い #174） */}
              </div>}
              {/* ★M-143（2026-11-10）: 打刻ゲート（duty_gate）のスイッチは撤去＝裁定472 で例外が廃止（レジは常に出勤中だけ・DB の白名単の duty_gate は読まれない） */}
              {on("opsShift") && mig0192On() && (<details className="nox-settings-fold" style={{ gridColumn: "1 / -1" }} data-settings-fold="kiosk-idle"><summary>詳しい設定（店の端末で本人がログインしたとき）</summary>{/* ★2026-11-16（B6）: 特殊な設定は畳む */}{/* ★0192 M-49: キオスクの「本人でログイン」＝無操作 N 分で端末のセッションに戻す（店設定 kiosk_person_idle_minutes・1〜120・既定 10） */}
                <label style={{ minWidth: 0, display: "grid", gap: 3, alignContent: "start", alignSelf: "start", justifyItems: "start" }} data-kiosk-person-idle="0192">{/* ★M-189 a（2026-11-12）: 行の高さに引き伸ばされて大きな箱になっていた＝上に寄せ、項目名のすぐ下・ほかの数値の欄と同じ大きさ */}
                  <span style={label}>店の端末で本人がログインしたとき：操作が無いと戻るまで</span>{/* ★字の便 1（紙 2-20）: ⓘ をやめた＝範囲は断りの字・既定は下の状態 */}
                  <UnitInput value={form.kiosk_person_idle} type="number" min={3} max={10} step={1} inputMode="numeric" disabled={busy} onChange={(v) => setForm((f) => ({ ...f, kiosk_person_idle: v }))} unit="分" width={140} ariaLabel="無操作で戻すまでの分" />
                  <span style={{ display: "block", fontSize: 14, color: "var(--ink)", marginTop: 4 }} data-field-default="kiosk-idle">既定 10 分</span>
                  <span style={{ ...t.sub, display: "block", fontSize: 14, lineHeight: 1.7 }}>店の端末から本人のアカウントで開いた画面は、この時間操作が無いと自動でログアウトして端末の画面に戻ります</span>
                </label></details>
              )}
              {mig0191On() && (on("opsPay") || on("opsReg")) && (/* ★■8: 割合と締め日＝給与・釣銭準備金＝レジ（★決め 8＝#182・2026-11-28: 源泉区分の既定の 2 欄は外した＝税と請求にこの枠は出ない） */ /* ★0191 ★1（便 OB-2 ⑤・2026-10-30）: 初期設定 v5 の器＝店設定 5 キーの編集口（白名単＝set_store_profile）。指名区分ごとの割合（%の商品の場内／フリーは本指名の率×この割合・商品ごとの個別率が優先）・源泉区分の既定（新規のキャスト／スタッフの初期値＝人ごとに給与の画面で変えられる）・釣銭準備金（日報の締めの既定）・締め日 */
                <div style={{ minWidth: 0, gridColumn: "1 / -1" }} data-store-0191="1">
                  {on("opsPay") && <><span style={label}>指名の区分ごとの割合（%）</span>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>{/* ★起票156: 375 で 3 列だと欄が 43px＝「100」が入らない */}
                    {([["hon", "本指名"], ["jonai", "場内指名"], ["free", "フリー"]] as const).map(([k, l]) => (
                      <label key={k} style={{ display: "grid", gap: 3 }}><span style={{ ...t.sub, fontSize: 14 }}>{l}</span>
                        <UnitBox post="%" width="100%"><input type="number" min={0} max={100} step={1} inputMode="numeric" value={form.kind_back[k]} disabled={busy} onChange={(e) => setForm((f) => ({ ...f, kind_back: { ...f.kind_back, [k]: e.target.value } }))} style={input} aria-label={`${l}の割合`} /></UnitBox></label>
                    ))}
                  </div>
                  <span style={{ display: "block", fontSize: 14, color: "var(--ink)", lineHeight: 1.7, marginTop: 4 }} data-no-effect-note="kind-back"><b>今はバックの計算に使っていません。</b>商品のバックは「単価 × 商品の率」です</span></>}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginTop: 10 }}>
                    {on("opsReg") && <div><span style={label}>釣銭準備金（日報の締めの既定）</span>
                      <MoneyInput value={form.cash_float} disabled={busy} placeholder="未設定＝50,000" /* ★相談役 11/26 夜便 N の N6 d（#30）: 未設定なら日報の締めは ¥50,000（report-board の初期値） */ onChange={(d) => setForm((f) => ({ ...f, cash_float: d.slice(0, 7) }))} ariaLabel="釣銭準備金" width="100%" /></div>}
                    {on("opsPay") && <div><span style={label}>締め日</span>
                      <span style={{ display: "block", padding: "8px 0", fontSize: 14 }} data-close-day-fixed="1">月末（固定）</span></div>}{/* ★裁定334（2026-11-12）: 選択肢を外し表示だけ */}
                  </div>
                </div>
              )}
            </div>
          )}
          {msg && !card1 && <Toast msg={msg} style={{ margin: "10px 0 0" }} />}
          <div className="nox-actions nox-settings-save" style={{ marginTop: 12 }} data-settings-save="1">{/* ★2026-11-16（B6）: 保存はカードの下に固定（見つけやすい位置＝試作の保存の帯） */}
            <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy || !dirty} onClick={() => { setForm(cur); setMsg(null); }}>元に戻す</button>
            <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !dirty || !loaded} onClick={() => void save()}>{`${opsTitle}を保存`}</button>
          </div>
        </section>
      )}

      {/* ★裁定324（0159・便 C-1）: 勤務時間の計算基準（owner／manager）＝店舗情報カードの隣。2 択＝実打刻（既定）／確定シフトどおり。
          当店に給与の計算期間（payroll_runs）が無ければ即時（'now'）・あれば次の暦月の 1 日から（'next'）＝「M/1 から適用（現在: 実打刻）」を表示 */}
      {on("timeBasis") && <section className="nox-cardtop" style={t.card}>
        <h2 style={{ ...secTitle, margin: "0 0 4px" }}>勤務時間の計算基準</h2>
        <p style={{ ...t.sub, fontSize: 14, margin: "0 0 10px" }}>時給部分の勤務時間を「実打刻」で計算するか「確定シフトどおり」で計算するかの店設定です。確定シフトどおりの店では、遅刻・早上がりの分が不就労控除（委託は報酬調整）として給与に載ります。切替は次の給与期の初日から（給与の計算期間がまだ無い店は即時）。</p>
        {loaded && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ fontSize: 14 }}>現在: <b>{PAY_TIME_BASIS_LABEL[tb.current]}</b></span>
              {payTimeBasisApplyNoteOf(tb, jstToday()) && <span style={{ fontSize: 14, color: "var(--champ)", fontWeight: 700 }}>{payTimeBasisApplyNoteOf(tb, jstToday())}</span>}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 8 }}>
              <SegSelect value={tbPick} onChange={(v) => setTbPick(v as PayTimeBasis)} options={[["punch", "実打刻"], ["shift", "確定シフトどおり"]]} />
            </div>
            <div className="nox-actions" style={{ marginTop: 8 }}>{/* ★便 BTN（裁定242）: 主ボタンは行の中央 */}
              <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={tbBusy || tbRuns === null || tbPick === (tb.next ?? tb.current)} onClick={() => void saveTimeBasis()}>
                {tbRuns === null ? "読み込み中…" : tbRuns > 0 ? "次の期から切り替える" : "この基準にする"}
              </button>
            </div>
            {tbMsg && <Toast msg={tbMsg} style={{ margin: "10px 0 0" }} />}
          </>
        )}
      </section>}

      {/* ★裁定380（GV-B W-9）: キャスト確認トグル（shift_cast_confirm）は UI から廃止＝希望は 3 本道（希望どおり採用＝即確定／調整して確定／調整して送り返す）。
          自動確定時間（送り返したまま放置された分を自動で確定する時間）は 0172 の店設定キー＝表示先行（非活性） */}
      {on("shift") && <section className="nox-cardtop" style={t.card} data-shift-ops="1">
        <h2 style={{ ...secTitle, margin: "0 0 8px" }}>シフト運用</h2>
        <p style={{ fontSize: 14, color: "var(--sub)", margin: "0 0 10px", lineHeight: 1.7 }}>
          キャストの希望は「希望どおり採用（即確定）」「調整して確定」「調整して送り返す（キャスト確認待ち）」の 3 つで処理します。店ごとの切替はありません。
        </p>
        {/* ★0172（裁定380・便 P172）: 自動確定時間＝店設定 shift_auto_confirm_hours（0＝しない・1〜168 時間）。実行器＝/api/cron/shift-auto-confirm（15 分間隔・cron_setup.md §6）。owner は切替・manager は現在値のみ */}
        <label style={{ display: "grid", gap: 4, maxWidth: 560 }}>{/* ★M-82 fix: 4 択のボタン群が 320px で切れる（撮影で発見）＝560 に */}
          <span style={t.fieldLabel}>送り返しの自動確定時間</span>
          <span data-shift-auto-confirm="1" style={{ display: "block" }}><SegSelect value={form.shift_auto_confirm_hours} disabled={busy || !loaded || !isOwner} onChange={(v) => setForm((f) => ({ ...f, shift_auto_confirm_hours: v }))} options={SHIFT_AUTO_CONFIRM_OPTIONS} ariaLabel="送り返しの自動確定時間" wrap /></span>{/* ★M-82: 4 択＝ボタン群 */}
          <span style={{ fontSize: 14, color: "var(--sub)" }}>送り返したまま確認されない希望を、設定した時間後に自動で確定します（15 分ごとに確認）。</span>
        </label>
        {isOwner && <div className="nox-actions" style={{ marginTop: 10 }}>
          <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !loaded || form.shift_auto_confirm_hours === cur.shift_auto_confirm_hours} onClick={() => void saveShiftAuto()}>自動確定時間を保存</button>
        </div>}
      </section>}

      {/* ★0155（裁定309-1／309-2・便 S-1）: 売掛の店設定（settings_json.ar_enabled＝check_pay の ar 分岐が ar_policy_ok で読む）＋操作ログ保持の注記（7 年固定＝店設定にしない）。
          owner 以外は節ごと未描画（S-6）＝RPC も auth_role()<>'owner' で forbidden（表示ゲートは二重防御の外側）。 */}
      {isOwner && on("ar") && (
        <section className="nox-cardtop" style={t.card}>
          <h2 style={{ ...secTitle, margin: "0 0 8px" }}>{on("data") ? "売掛・記録の保持" : "売掛"}</h2>
          {loaded && (
            <ReceivableSwitch key={`${storeSel}:ar:${cur.ar_enabled}:${arPolicy}:${arCap}`} storeId={storeSel} isOwner={isOwner} initialOn={cur.ar_enabled} currentPolicy={arPolicy} capQuarter={arCap} onSaved={() => load()} />/* ★0201b の前提（2026-11-11）: 書き手は set_store_receivable_policy の 1 本（0201b の前は ar_enabled も）＝StoreFlagToggle の ar_enabled は使わない */
          )}
          {on("data") && <p style={{ fontSize: 14, color: "var(--sub)", margin: "10px 0 0", lineHeight: 1.7 }}>
            操作ログの保持: <b style={{ color: "var(--v2-text)" }}>7 年（固定）</b>。7 年を過ぎた操作ログは運用者が定期的に削除し、削除した件数と期間だけが記録に残ります（店ごとの変更はできません）。
          </p>}
        </section>
      )}
    </>
  );
}
