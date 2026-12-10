// ★0172（裁定349・便 P172・2026-10-16・settlement.ts は 0154 の精算調整＝別物）: 店設定 settlement_cycle（精算方式＝源泉の暦日数の単位）・mid_pay（途中払い）の純関数（DB を知らない）。
//   値の集合は 0172 set_store_profile の検証（'bad settlement_cycle'＝monthly／half／weekly／daily・'bad mid_pay'＝none／advance）と同じ。欠損＝既定（monthly／advance）。
//   ★裁定539-3（決め 6 の (c)・2026-11-28）: mid_pay の欠損の既定を none → advance に変えた＝鍵の無い店は前払が出る（DB の daily_pay_issue は 'none' を保存した店だけ断る＝0250）ので、設定の画面も「前払」と出す。
//   日払いの種別＝daily_pays.kind（settlement＝日次精算・advance＝前払）＝components/nox/daily-pay-form.tsx が選ぶ（既定 advance＝P172 Q-2）。

export type SettlementCycle = "monthly" | "half" | "weekly" | "daily";
export type MidPay = "none" | "advance";
export const SETTLEMENT_CYCLE_OPTIONS: ReadonlyArray<readonly [SettlementCycle, string]> = [
  ["monthly", "月次（暦日数 28〜31）"], ["half", "半月（13〜16）"], ["weekly", "週次（7）"], ["daily", "日次（1）"],
];
export const MID_PAY_OPTIONS: ReadonlyArray<readonly [MidPay, string]> = [["none", "なし"], ["advance", "前払（仮払・控除なし）"]];
/** ★F の字の直し（相談役 12/10 17:40 の (3)）: 0291 の後＝前払は渡す時に源泉を引く（ほかの控除は月末）＝「控除なし」を外した選び先。画面は mig0291On() で出し分ける */
export const MID_PAY_OPTIONS_0291: ReadonlyArray<readonly [MidPay, string]> = [["none", "なし"], ["advance", "前払（仮払）"]];
export const MID_PAY_TIP_0291 = "前払（仮払）は渡す時に源泉だけを引きます（この月の前払の累計に月の式を当てた差）。送りなどのほかの控除と源泉の精算は月末の給与でします";

export function settlementCycleOf(settings: Record<string, unknown> | null | undefined): SettlementCycle {
  const v = settings?.settlement_cycle;
  return v === "half" || v === "weekly" || v === "daily" ? v : "monthly";
}
/** ★裁定539-3（2026-11-28）: 「なし」は settings_json.mid_pay が 'none'（保存済み）のときだけ。鍵が無い店（一度も保存していない店）は「前払」＝日払いの窓と関数の動き（前払が出る）に表示を合わせる */
export function midPayOf(settings: Record<string, unknown> | null | undefined): MidPay {
  return settings?.mid_pay === "none" ? "none" : "advance";
}
/** ★0250（Agoora の決め 6・#130・2026-11-28）: 「途中払い：なし」を保存した店（settings_json.mid_pay が 'none'）だけ真＝日払いの窓で前払（仮払）を出さない。
 *  鍵が無い店（一度も保存していない既定）は偽＝今までどおり前払を出す（DB の daily_pay_issue の柵＝mid_pay = 'none' のときだけ 'advance not allowed' と同じ読み）。
 *  ★裁定539-3: midPayOf（設定の画面の表示）も鍵が無ければ「前払」になった＝この関数は midPayOf(settings) === "none" と同じ読み（設定の画面に「なし」と出る店＝前払を出さない店） */
export const midPayNoneSavedOf = (settings: Record<string, unknown> | null | undefined): boolean => settings?.mid_pay === "none";
/** ★0250: 「途中払い：なし」の店の日払いの窓に出す文（出せる種別が無いとき／日次精算だけのとき）・関数が断ったときの文 */
export const MID_PAY_NONE_BLOCKED_NOTE = "この店は「途中払い」が「なし」の設定のため、前払（仮払）は発行できません。発行するときは、オーナーが 店舗設定 › 給与 の「途中払い」を「前払」にしてください。";
export const MID_PAY_NONE_SETTLEMENT_ONLY_NOTE = "この店は「途中払い」が「なし」の設定のため、前払（仮払）は選べません";
export const MID_PAY_NONE_RPC_NOTE = "この店は「途中払い」が「なし」の設定のため、前払（仮払）は発行できません（店舗設定 › 給与 ›「途中払い」）";
/** 精算方式ごとの源泉の暦日数（裁定349＝月次 28〜31／半月 13〜16／週次 7／日次 1）。月次・半月は run の期間（period_bounds）で決まる＝ここは表示の注記 */
export function settlementCycleDaysNoteOf(cycle: SettlementCycle): string {
  return cycle === "monthly" ? "暦日数 28〜31 日" : cycle === "half" ? "暦日数 13〜16 日" : cycle === "weekly" ? "7 日" : "1 日";
}

export type DailyPayKind = "settlement" | "advance";
export const DAILY_PAY_KIND_LABEL: Record<DailyPayKind, string> = { settlement: "日払い（日次精算）", advance: "前払（仮払）" };
/** 発行時の控除＝settlement は 1 日分の源泉（RPC と同式）・advance は 0（期の精算で控除） */
export const dailyPayKindDeductsNow = (kind: DailyPayKind): boolean => kind === "settlement";
/** ★税の束（#135・2-A＝Agoora の承認待ち・式は税理士の答えまで作らない）: 答えを待つ間、日払いの窓で「前払」を選んだ時に出す 1 行（赤ではない・字だけ）。
 *  税理士の答え（12/2）「真正な貸付金なら先渡しの時点では原則として源泉徴収しない。報酬の前払いなら、支払時に源泉徴収する」。NOX の前払は渡す時に源泉 0・月末の給与でまとめて引く（今の作り）。 */
export const ADVANCE_PREPAY_TAX_PENDING_NOTE = "前払は、働いた分の報酬を先に渡すものです。NOX は今、渡す時に源泉を引かず、月末の給与でまとめて引いています。渡す時の源泉の扱いは顧問税理士にご確認ください。";
