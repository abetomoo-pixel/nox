// ★字の便 1（Agoora 12/14・判定 21 と 6）: 箇所ごとの［？］が開く問の表（箇所の鍵 → 問の番号）。
//   箇所の鍵＝「画面.欄」の形。問の番号が無い箇所（null）は［？］を出さない＝今の ⓘ（字の補足）のまま出す（HelpQ の fallback）。
//   番号はマニュアル用 CC の紙 docs/manual/箇所の［？］の当て_2026-12-14.md（cf24302d…）の 2 節（束 6）の「当たる問」から取る（相談役 12/14 の決め 1・開発の CC は自分で決めない）。
//   紙で「置かない」か問が「なし（起こす題）」の箇所は null。紙に無い箇所（dashboard・norma・setup）も null。
//   DB と通信を持たない・docs/manual を import しない（client の束に入る）。
export const HELP_SPOTS: Readonly<Record<string, string | null>> = {
  "dashboard.dohan": null,
  "norma.axes": null,
  "norma.targets": null,
  "line.bot_destination": null,
  "line.basic_id": null,
  "line.richmenu": null,
  "line.notify": null,
  "line.limit": null,
  "staff.owner_transfer_billing": "NX-0638", // ★相談役 12/15: 本文は門 17 の後にマニュアル用の CC が qa に入れる＝窓は onlyIfReady で、読めた時だけ［？］を出す
  // // ★門 17（夜便 3 決め 3・319）: 起こす題「オーナーを譲渡すると、NOX の請求先も替わりますか？」（本文はマニュアル用の CC・番号が出来たら入れる）
  "check.ext_pattern": "NX-0452", // ★字の便 2（伝票の画面）
  "check.vip_ext": "NX-0453", // ★字の便 2（伝票の画面）
  "check.nom_kind": "NX-0454", // ★字の便 2（伝票の画面）
  "check.nom_share": "NX-0455", // ★字の便 2（伝票の画面）
  "check.nom_rate_switch": "NX-0456", // ★字の便 2（伝票の画面）
  "check.customers": "NX-0457", // ★字の便 2（伝票の画面）
  "report.new_repeat": "NX-0538", // ★便 4（相談役 12/16 D）: 日報の新規・リピートの古い注 2 か所を消した跡（report-board の data-report-nr-q）
  "check.keep_out": "NX-0458", // ★字の便 2（伝票の画面）
  "check.order": "NX-0126", // ★字の便 2（伝票の画面）
  "check.custom_line": "NX-0138", // ★字の便 2（伝票の画面）
  "check.discount": "NX-0459", // ★字の便 2（伝票の画面）
  "check.receipt_void": "NX-0451", // ★12/15（マニュアル用 CC の気づき 2）: 会計完了の「発行済み N枚」の横（括弧「個別の取消は…」を置き換え）
  "check.lines": "NX-0135", // ★字の便 2（伝票の画面）
  "check.set_frozen": "NX-0460", // ★字の便 2（伝票の画面）
  "check.fee_line": "NX-0461", // ★字の便 2（伝票の画面）
  "check.ext_rounds": "NX-0151", // ★字の便 2（伝票の画面）
  "check.price_frozen": "NX-0462", // ★字の便 2（伝票の画面）
  "check.time_auto": "NX-0152", // ★字の便 2（伝票の画面）
  "check.time_manual": "NX-0148", // ★字の便 2（伝票の画面）
  "check.groups": "NX-0160", // ★字の便 2（伝票の画面）
  "check.time_stale": "NX-0125", // ★字の便 2（伝票の画面）
  "check.ext_estimate": "NX-0150", // ★字の便 2（伝票の画面）
  "pay.prepay": "NX-0450", // ★字の便 2（入金の窓）
  "pay.fee_discount": "NX-0124", // ★字の便 2（入金の窓）
  "pay.tax_view": "NX-0207", // ★字の便 2（入金の窓）
  "pay.mix": "NX-0115", // ★字の便 2（入金の窓）
  "pay.split": "NX-0116", // ★字の便 2（入金の窓）
  "ext.correct": "NX-0446", // ★字の便 2（延長の窓）
  "ext.started_fix": "NX-0447", // ★字の便 2（延長の窓）
  "ext.prepay_end": "NX-0448", // ★字の便 2（延長の窓）
  "ext.stay": "NX-0449", // ★字の便 2（延長の窓）
  "keep.line": "NX-0129", // ★字の便 2（ボトルキープ）
  "keep.limited": "NX-0468", // ★字の便 2（ボトルキープ）
  "rsv.seat_hold": "NX-0463", // ★字の便 2（予約）
  "rsv.dohan": "NX-0464", // ★字の便 2（予約）
  "rsv.today": "NX-0465", // ★字の便 2（予約）
  "open.head": "NX-0111", // ★字の便 2（#1）
  "open.people": "NX-0421", // ★字の便 2（#2）
  "open.category": "NX-0422", // ★字の便 2（#4）
  "open.locked": "NX-0423", // ★字の便 2（#5）
  "open.nom_stage1": "NX-0424", // ★字の便 2（#7）
  "mine.drink_claim": null,
  "mine.punch_correction_request": null,
  "mine.ranking": "NX-0368",
  "mine.ranking_show_others": null, // 紙 2-29＝28 の［？］にまとめる（0368 の答えに 1 行足す案が入るまで ⓘ のまま）
  "mine.reservation_request": null,
  "mine.payslip_visibility": null,
  "mine.shift_request_mode": "NX-0241",
  "mine.off_deadline": "NX-0244",
  "punch.mode": null,
  "punch.method": null,
  "punch.geo": null,
  "punch.wifi": null,
  "punch.unscheduled": null,
  "store.name": null,
  "store.purpose": null,
  "store.retention": "NX-0063",
  "store.okuri_base": "NX-0296", // 紙 2-4
  "store.settle": null,
  "store.pay_adjust": null,
  "store.pay_fee": null,
  "store.mid_pay": null,
  "store.pay_split": null,
  "store.first_half_day": null,
  "store.invoice_date": null,
  "store.payday": "NX-0332",
  "store.tax_view": "NX-0207", // 紙 2-18
  "store.floor": null,
  "store.pay_methods": null,
  "store.punch_ways": null,
  "store.kiosk_idle": null,
  "trial.wage": null, // 紙 2-10＝置かない（範囲は断りの字へ）
  "trial.days": null,
  "trial.back": null, // 紙 2-12＝起こす題（問はまだ無い）
  "setup.okuri_base": null,
  "stock.count": "NX-0217", // 紙 2-39＝棚卸しの手作りの「？」を置き換え
  "payroll.reopen_flow": "NX-0642", // ★0321 (イ)（相談役 12/15・紙 12-2 節）: 締め解除フローが OFF の時の解除のカード（答えが qa に入るまでは onlyIfReady で出さない）
};
export type HelpSpot = keyof typeof HELP_SPOTS;
const NX_RE = /^NX-\d{4}$/;
/** 箇所の鍵 → 問の番号（無い・形が違う時は null） */
export const helpSpotNxOf = (spot: string | null | undefined, table: Readonly<Record<string, string | null>> = HELP_SPOTS): string | null => {
  const v = spot ? table[spot] : null;
  return typeof v === "string" && NX_RE.test(v) ? v : null;
};
