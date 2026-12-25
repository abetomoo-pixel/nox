// ★便 OB-2（2026-10-29・裁定438 候補「初期設定 v5＝正本」）: 初期設定 9 STEP の純関数＝正本モック docs/handoff/mock/setup_v5.html の写経（文言・順・既定値・業態 5 種の初期値・要確認の条件・CSV の 9 列）。
//   DB を知らない。画面（app/(manage)/setup/setup-wizard.tsx）は state を描き、「この内容で始める」で buildV5Plan の計画（既存 RPC と route の呼び出し列）を順に実行する。
//   器が無い項目（V5_SAVE_MAP の has=false）は画面に出すが保存は「後で（マスタから）」＝0191 起草（MIG_0191_APPLIED=false の配下）。
import type { MineSettings, WishOffDeadline } from "../store/mine-settings";
import { mineSettingsPatchOf, WISH_OFF_DEADLINE_DAYS_MAX, WISH_OFF_DEADLINE_DEFAULT, wishOffDeadlinePatchOf } from "../store/mine-settings"; // ★裁定589-e（R2a）: 休みの希望の締切の鍵（R2b の部品を読むだけ）
import { presetsWithAmountsOf } from "../payroll/settlement";
import { payAmountKeyOf, payKindOptsOf } from "../staff/work"; // ★#102（初期設定）: 給与の形の候補は staff-board・staff-work-panel と同じ部品（staff_contract_set 0267 の組） // ★便 D 裁定455-3: 既定 2 件の額は ⑦ の 2 欄から
import { mig0190On, mig0191On, mig0197On, mig0202fOn, mig0224On } from "../rules-0175/flag"; // ★0190／0191 のフラグ true 便: 器なし項目を実保存に（false の間は従来＝「後で（マスタから）」）
/** ★0191 ★1: 締め日の表記→settlement_close_day（15／20／25／31＝末日） */
export const CLOSE_DAY_OF: Record<string, 15 | 20 | 25 | 31> = { "15": 15, "20": 20, "25": 25, "末日": 31 };
const pct100 = (n: number): number => Math.max(0, Math.min(100, Math.round(n || 0)));
/** ★2026-11-13（相談役 B）: カードの手数料は 1% 刻みの整数（店舗設定と同じ・DB も整数だけ）＝確認の画面と保存で同じ値を使う（欄は小数を受けない＝Money の integer）。0〜100 の外は端に寄せる */
/** ★2026-11-13 夜（相談役■2 d）: 整数の欄の保存の値＝範囲に寄せた整数（欄は小数を受けず範囲の外は欄の上で寄せる＝見せた値をそのまま保存する。古い下書きに小数があれば切った整数＝確認の画面も同じ関数で出す） */
export const intIn = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Number.isInteger(n) ? n : Math.trunc(Number(n) || 0)));
export const payDayOf = (S: { payroll: { payday: number } }): number => intIn(S.payroll.payday || 1, 1, 31);
export const trialDaysOf = (S: { pay: { trialDays: number } }): number => intIn(S.pay.trialDays || 1, 1, 90);
/** ★324 v2（裁定559-2・Agoora 2026-11-29 16:58「体入の時給 0 円の雛形は、0 を書き込まない」）: 店の体入の設定に書く体入の時給。0 円（ホストクラブの雛形＝時給 0・売上歩合）のときは鍵ごと送らない＝店の体入の時給は「未設定」のまま
 *  （給与は今の読み方＝lib/nox/payroll/trial.ts の trialWageOf が null → 体入の式を当てない＝プランの時給で計算・「体入の時給が未設定」の注意）。1 円以上のときだけ書く（0〜100,000 の整数に寄せるのは前と同じ） */
export const trialWagePatchOf = (S: { pay: { trial: number | null } }): { trial_wage?: number } => { const w = intIn(S.pay.trial ?? 0, 0, 100000); return w > 0 ? { trial_wage: w } : {}; };
/** ★c12（相談役 12/2 17:47・決めの問い 1〜7 は推奨どおり）: ⑤ キャスト待遇の「体験入店はありますか？」＝ある／ない／あとで決める。
 *  業態ごとの最初の答え＝バー・ホストクラブは「ない」、ほかは「ある」。答えは下書き（V5State）にだけ持つ＝店の設定に鍵を足さない（mig なし・決めの問い 4）。
 *  本採用のプランは聞かない（本採用にする時にキャストの画面で選ぶ）。お金の式（lib/nox/payroll）と権限の判定には触れない＝書く鍵は今の 3 つ（白名単の中）だけ。 */
export type V5TrialAns = "yes" | "no" | "later";
export const TRIAL_ANS_OPTIONS: ReadonlyArray<readonly [V5TrialAns, string]> = [["yes", "ある"], ["no", "ない"], ["later", "あとで決める"]];
export const trialAnsDefaultOf = (t: V5Type | null): V5TrialAns => (t === "bar" || t === "host" ? "no" : "yes");
/** 答え（古い下書きに答えが無いときは業態から決める） */
export const trialAnsOf = (S: { type: V5Type | null; pay: { trialAns?: V5TrialAns } }): V5TrialAns => S.pay.trialAns ?? trialAnsDefaultOf(S.type);
/** 店の体入の設定へ書く patch（新しい店のときだけ呼ぶ＝裁定524）。ある＝日数・体入中のバック・時給（1 円以上を入れた時だけ＝裁定559-2）／ない・あとで決める＝何も書かない（読み手の既定＝時給 未設定・日数 3・バック 本採用と同じ＝lib/nox/cast/trial-terms.ts） */
export const trialSetupPatchOf = (S: { type: V5Type | null; pay: { trial: number | null; trialDays: number; trialAns?: V5TrialAns; trialBack?: "same" | "none" } }): { trial_guarantee_days?: number; trial_back?: "same" | "none"; trial_wage?: number } =>
  trialAnsOf(S) === "yes" ? { trial_guarantee_days: trialDaysOf(S), trial_back: S.pay.trialBack === "none" ? "none" : "same", ...trialWagePatchOf(S) } : {};
/** 画面の字（注意は赤＝var(--bad)・行き先の呼び名は 店舗設定 › 給与「体験入店の条件」） */
export const TRIAL_LATER_PLACE = "あとで、店舗設定 › 給与「体験入店の条件」から入れられます";
export const TRIAL_NO_NOTE = `体入の設定は書きません。${TRIAL_LATER_PLACE}。`;
export const TRIAL_LATER_NOTE = `この段は止まりません。${TRIAL_LATER_PLACE}。`;
export const TRIAL_WAGE_EMPTY_NOTE = "時給が空欄のままだと（0 円も同じ）、体入の扱いにならず、プランの時給で計算します（給与に「体入の時給が未設定」と出ます）。";
export const TRIAL_PLAN_NOTE = "体入の間は店の既定の待遇プランで、時給だけ体入の時給に置き換えます。本採用の後のプランは、本採用にする時にキャストの画面で選びます。";
export const TRIAL_REDO_NOTE = "設定済みの店は、ここでは書きません（今の店の値です）。変えるときは 店舗設定 › 給与「体験入店の条件」から。";
/** 確認の画面の「体入」の字（ある＝時給・日数・バック／ない／あとで／やり直しの店＝今の店の値） */
export function trialConfirmOf(S: { type: V5Type | null; pay: { trial: number | null; trialDays: number; trialAns?: V5TrialAns; trialBack?: "same" | "none" } }, setupDone: boolean, cur?: { wage: number | null; back: "same" | "none"; days: number } | null): string {
  const yenS = (n: number) => `¥${n.toLocaleString("ja-JP")}`;
  if (setupDone) return cur ? `${cur.wage === null ? "時給 未設定" : yenS(cur.wage)}（${cur.days} 日）・店舗設定のまま` : "店舗設定のまま";
  const a = trialAnsOf(S);
  if (a === "no") return "体入なし";
  if (a === "later") return "体入はあとで";
  const w = trialWagePatchOf(S).trial_wage;
  return `${w === undefined ? "時給 未設定" : yenS(w)}（${trialDaysOf(S)} 日）・バック ${S.pay.trialBack === "none" ? "なし" : "本採用と同じ"}`;
}
export const autoConfirmHoursOf = (S: { shift: { auto: number } }): number => intIn(S.shift.auto || 0, 0, 168);
export const cashFloatOf = (S: { float: number }): number => intIn(S.float || 0, 0, 9_999_999);
export const svcVipOf = (S: { svcVip: number }): number => intIn(S.svcVip, 0, 100);
/** 現金割引の率＝小数 1 桁まで（欄も 0.1 刻み・それより細かい桁は欄が受けない）・0〜100 */
export const cashRateOf = (S: { cashOff: boolean; cashRate: number }): number => (S.cashOff ? Math.max(0, Math.min(100, Math.trunc((Number(S.cashRate) || 0) * 10) / 10)) : 0);
export const itemYenOf = (n: number): number => intIn(n, 0, 99_999_999);
/** ★2026-11-16（Agoora 確定 ■6-1）: 保存する送りの基本額（okuri_base_amount）。定額（fixed）の店＝聞いた額（空＝null＝保存しない・先へ進めない）／定額でない方式＝従来の式のまま（基本額の欄の値・既定 1000） */
export const okuriBaseOf = (S: { payroll: { okuriMode: string; okuri: number; okuriFlatBase?: number | null } }): number | null =>
  S.payroll.okuriMode === "fixed" ? (S.payroll.okuriFlatBase == null ? null : intIn(S.payroll.okuriFlatBase, 0, 99_999)) : Math.max(0, Math.min(99999, Math.round(S.payroll.okuri || 0)));
// ★2026-11-24（相談役の便【1】・READY docs/tmp/setup_consent_1124）: 勤務時間の丸め（1 分より大きい）は同意が要る（set_store_profile が版の無い変更を 'consent required' で断る＝0175・裁定398）。
//   文と版は BANZEN の打刻設定と同じ（版 v1）。丸め 1 分（丸めない）は同意も版も要らない＝今と 1 字も変わらない。
export const PUNCH_ROUND_CONSENT_VERSION = "v1";
export const PUNCH_ROUND_CONSENT_TEXT = "日々の労働時間の切り捨ては労働基準法の賃金全額払いの原則に抵触するおそれがあります。設定はお客様の判断と責任で行ってください。"; // BANZEN の punch-config-modal と同じ文
export const PUNCH_ROUND_CONSENT_LABEL = "上記を理解し、自らの判断と責任で丸め設定を有効にすることに同意します。"; // BANZEN と同じ文
export const PUNCH_ROUND_CONSENT_REQUIRED = "勤務時間の丸めを使うには、オーナーが丸めの同意にチェックしてください";
export const punchRoundConsentMissingOf = (S: { punch: { round: number; consent?: boolean } }): boolean => S.punch.round > 1 && S.punch.consent !== true;
export const okuriFlatBaseMissingOf = (S: { payroll: { okuriMode: string; okuriFlatBase?: number | null } }): boolean => S.payroll.okuriMode === "fixed" && S.payroll.okuriFlatBase == null;
/** ★2026-11-17（相談役 2）: 初期設定の報酬率スライド＝軸だけ保存・段はあとで */
export const RATE_SLIDE_TIERS_LATER = "段はあとで待遇プランで設定します";
/** ★2026-11-17 夜（相談役 Y3b）: 段を入れる場所＝待遇プランのスライド・ポイントの「報酬率の段」（pay-rate-tiers-editor の id） */
export const PAY_RATE_TIERS_HREF = "/master/cast-comp/plan?tab=slides#pay-rate-tiers"; // ★2026-11-18: タブを開いて着く（# だけでは基本のタブのまま）
export const RATE_SLIDE_BASE_UNTIL_TIERS = "段を入れるまでは基本の時給で計算されます";
export const OKURI_FLAT_BASE_LABEL = "送りの基本額（1 回）"; // ★r3 版 7（食い違い 69 の残り イ）: 呼び名を「送りの基本額」にそろえた（前＝「本人の退勤と店の端末から送りを記録するときの額（1 回）」・説明は ⓘ の OKURI_FLAT_BASE_NOTE へ）
/** ★r3 版 7（食い違い 69 の残り イ）: 初期設定 STEP 5 の定額の店の「送りの基本額（1 回）」の ⓘ */
export const OKURI_FLAT_BASE_NOTE = "本人の退勤と店の端末から送りを記録するときの額です";
/** ★2026-11-16（■6-3）: 初期設定の「キャストのレジ使用」の説明＝実際の最初の値（会計できる卓＝全卓 cast_register_scope 'all'・操作端末＝店の端末だけ・使えるのは本人ごとにレジ使用を許可したキャスト＝can_register） */
export const CAST_REGISTER_SETUP_NOTE = "最初は全卓・店の端末だけで使えます。使えるのは、スタッフ・システム › 権限・情報管理 › キャスト会計の許可 で許可した人だけです。伝票の取消・割引・手数料カットは店長以上のまま（卓と端末はあとで権限・情報管理で変えられます）。";
export const OKURI_FLAT_BASE_REQUIRED = "送りが定額の店は、送りの基本額を入れてください"; // ★r3 版 7（食い違い 69 の残り イ）: 同じ呼び名に
/** ★2026-11-16（Agoora 確定 ■6-2）: 控除の画面（sys_penalties）＝ノルマが ON、または遅刻・当欠の控除の額が 0 より大きい（額を保存したのに画面が隠れる件） */
export const penaltiesOnOf = (S: { pay: { norma: boolean }; payroll: { lateAmt?: number; absentAmt?: number } }): boolean => S.pay.norma || (S.payroll.lateAmt ?? 0) > 0 || (S.payroll.absentAmt ?? 0) > 0;
export const cardFeePctOf = (S: { cardfee: number }): number => Math.max(0, Math.min(100, Number.isInteger(S.cardfee) ? S.cardfee : Math.trunc(S.cardfee || 0)));

// ── 9 STEP・業態 5 種（モック STEPS／TYPES 逐語） ──
export const V5_STEPS: readonly string[] = ["お店", "席・卓", "料金", "メニュー", "キャスト待遇", "スタッフ", "シフト・勤怠", "会計・レジ", "確認"];
export type V5Type = "cabaret" | "girlsbar" | "snack" | "lounge" | "bar" | "host"; // ★2026-11-21 夜（相談役 18:40 の 3）: host＝ホストクラブ（雛形 host_standard＝CLUB VESPER の設定が土台）
export const V5_TYPES: ReadonlyArray<{ id: V5Type; name: string; desc: string; price: string }> = [
  { id: "cabaret", name: "キャバクラ", desc: "セット・指名・同伴中心", price: "セット ¥7,000／60分" },
  { id: "girlsbar", name: "ガールズバー", desc: "チャージ＋ドリンク中心", price: "チャージ ¥3,000／60分" },
  { id: "snack", name: "スナック", desc: "セット＋ボトル中心", price: "セット ¥5,000／90分" },
  { id: "lounge", name: "ラウンジ", desc: "セット＋VIP・高単価", price: "セット ¥8,000／60分" },
  { id: "bar", name: "バー", desc: "チャージ＋商品会計", price: "チャージ ¥1,000〜" },
  { id: "host", name: "ホストクラブ", desc: "指名・売上の歩合中心", price: "セット ¥7,000／60分" },
];
export const WD = ["日", "月", "火", "水", "木", "金", "土"] as const;

// ── 型 ──
export type V5Ext = [min: number, yen: number, def: 0 | 1];
export type V5Rule = { name: string; when: string; set: number; min: number; ext: V5Ext[]; seat: string; from: string; to: string; days: string[] };
export type V5Item = { n: string; p: number; b: number; keep: boolean; on: boolean; byKind: boolean; bj: number | null; bf: number | null; bt?: "yen" | "pct" };
export type V5Cat = { cat: string; on: boolean; items: V5Item[] };
export type V5Staff = { n: string; role: string; perm: "manager" | "staff"; shiftOk: boolean; kind: string; basis: string; amt: number; pin: string };
export type V5Cast = { g: string; st: string; kind: string; pin: string; dist?: string; inv: boolean; n?: string; tel?: string; mail?: string; plan?: string; birthday?: string };
export type V5CsvRow = { c: string[]; err: string };
export type V5PenMode = "per" | "flat";
export type V5State = {
  step: number; done: Record<number, boolean>; type: V5Type | null;
  shop: { name: string; addr: string; open: string; close: string; cut: string; holidays: string[] };
  seats: { counter: number; table: number; vip: number; tp: string; cp: string; vp: string };
  rules: V5Rule[]; fees: { hon: number; jo: number; dohan: number }; svc: number; svcVip: number; tax: "in" | "ex"; join: "join" | "extend";
  vip: { on: boolean; mode: "table" | "person"; amt: number; per: "set" | "once"; ext: number };
  menu: V5Cat[];
  /** ★c12: trial＝体入の時給（null＝空欄＝未設定）・trialAns＝体験入店はありますか？（無い＝古い下書き＝業態から決める）・trialBack＝体入中のバック（無い＝本採用と同じ） */
  pay: { base: number; trial: number | null; trialDays: number; trialAns?: V5TrialAns; trialBack?: "same" | "none"; slide: "sales" | "point" | "rate" | "none"; norma: boolean; bonus: boolean };
  back: { hon: number; jo: number; dohan: number; drink: number; bottle: number };
  slideTiers: [number, number][]; slidePeriod: "month" | "half"; drinkBack: boolean; kindRate: { hon: number; jo: number; free: number };
  pt: { hon: number; jo: number; dohan: number; salesPer: number };
  normaAxes: { days: boolean; dohan: boolean; hon: boolean; sales: boolean }; normaGoal: { days: number; hon: number; dohan: number; sales: number };
  normaPen: Record<"days" | "hon" | "dohan" | "sales", { m: V5PenMode; a: number }>; bonusMode: "max" | "sum";
  payroll: { period: "month" | "half" | "daily"; close: string; payday: number; /** ★便 D 裁定455-3: 遅刻控除／当欠控除の額（settlement_presets の late／absent・0＝登録しない） */ lateAmt?: number; absentAmt?: number; whtCast: "hostess" | "none"; whtStaff: "none" | "other_204"; advance: boolean; settle: boolean; okuriMode: "fixed" | "actual" | "store" | "none"; /** ★2026-11-16（Agoora 確定 ■6-1）: 定額の店の「本人の退勤と店の端末から送りを記録するときの額」（最初は空＝null・入れないと先へ進めない） */ okuriFlatBase?: number | null; okuri: number; okuriTiers: [number, number, number]; mypage: "none" | "net" | "full" };
  staff: V5Staff[];
  shift: { mode: "want" | "off" | "store"; /** ★裁定589-e・590 Q1（12/7 夜・R2a）: 休みの希望の締切＝出勤日の何日前（0〜60・既定 3）＝settings_json.wish_off_deadline_days（旧＝最初の期間の締切の何日前） */ due: number; auto: number; need: number[] };
  punch: { judge: "soft" | "hard"; how: "device" | "any" | "store" | "self_only" /* ★0367: 本人のスマホだけ */ /* ★便 E（0197 用）: store＝打刻しない */; round: 1 | 5 | 10 | 15 | 30 /* ★0213: 店舗設定と同じ 5 つ */; gate: boolean; /** ★2026-11-24: 丸め（1 分より大きい）の同意（無い・false＝同意していない） */ consent?: boolean; /** ★0213（相談役 11/25）: 丸めの向き（無い＝四捨五入＝今の既定） */ roundMode?: "staff_favor" | "store_favor" | "nearest" };
  reg: { kiosk: boolean; castReg: "off" | "order" | "pay"; uri: boolean; staffDisc?: "approve" | "limit" | "no" };
  cardfee: number; cashOff: boolean; cashRate: number; cashBase: "total" | "subtotal";
  receipt: { name: string; tno: string; tadashi: string }; round: "round" | "floor" | "ceil";
  /** ★便 A M-71（2026-11-04）: ③ 料金の「端数の丸め」＝会計の丸め（set_store_pricing の round_unit／round_mode）。新しい店の既定＝1,000 円・切り捨て（裁定443 1-① の v5 既定をこれに確定）・既存店は今の値 */
  roundUnit: number; roundMode: "down" | "up" | "round";
  /** ★便 A M-72（2026-11-04）: ③ 料金の「延長の付け方」＝自動／手動（set_store_time_pricing の time_mode）。必須＝null のまま ③ を完了にしない・既定なし */
  timeMode: "auto" | "manual" | null;
  dirty: boolean; salesSplit: "prorate" | "equal"; castTab: "one" | "csv";
  mine: { rank: boolean; rankOthers: "self" | "top"; drink: boolean; fix: boolean; resv: boolean; late: boolean; norma: boolean; bonus: boolean };
  casts: V5Cast[]; castForm: { g: string; n: string; st: string; kind: string; plan: string; tel: string; mail: string; pin: string; dist: string; invite: boolean; birthday: string }; csvRows: V5CsvRow[];
  float: number; devReg: boolean; devName: string; // ★裁定589-d（12/7 夜・R2a）: 最初のシフト期間（firstShift）は外した＝期間を作る段が無い（古い下書きに残る鍵は読まない）
};

// ── モック R()／M()／TPL／MENU 逐語 ──
const R = (name: string, when: string, set: number, min: number, ext: V5Ext[], seat?: string): V5Rule => ({ name, when, set, min, ext, seat: seat ?? "全席", from: "", to: "", days: [] });
const pad = (t: string) => (t.length === 4 ? "0" + t : t);
const pad2h = (t: string) => `${String(Number(t.slice(0, 2)) - 24).padStart(2, "0")}:${t.slice(3)}`; // ★言葉の便: 字は 26:00・登録する値は前と同じ 02:00
export function normRule(x: V5Rule, shop: V5State["shop"]): V5Rule {
  const m = /(\d{1,2}:\d{2})〜(?:翌)?(\d{1,2}:\d{2}|LAST)/.exec(x.when || "");
  let from = shop.open, to = shop.close;
  if (m) { from = pad(m[1]); to = m[2] === "LAST" ? shop.close : pad(m[2]); if (from === "24:00") from = "00:00"; if (Number(to.slice(0, 2)) > 24) to = pad2h(to); }
  const seat = ({ "全席": "all", "VIP": "vip", "カウンター": "counter", "テーブル": "table" } as Record<string, string>)[x.seat] || x.seat || "all";
  return { ...x, from, to, seat, days: x.days && x.days.length ? x.days : WD.filter((d) => shop.holidays.indexOf(d) < 0) };
}
type MI = [string, number, number?, (0 | 1)?];
const M = (cat: string, items: MI[]): V5Cat => ({ cat, on: true, items: items.map((x) => ({ n: x[0], p: x[1], b: x[2] || 0, keep: !!x[3], on: true, byKind: false, bj: null, bf: null })) });
export const V5_MENU: Record<V5Type, () => V5Cat[]> = {
  cabaret: () => [M("キャストドリンク", [["Cast Drink S", 1100, 550], ["Cast Drink M", 1650, 825], ["Cast Drink L", 2200, 1100]]), M("ビール", [["生ビール", 880]]), M("ウイスキー", [["ハイボール", 880], ["山崎（ボトル）", 22000, 2200, 1], ["響（ボトル）", 27500, 2750, 1]]), M("サワー", [["レモンサワー", 880]]), M("焼酎", [["黒霧島（ボトル）", 5500, 550, 1], ["吉四六（ボトル）", 8800, 880, 1]]), M("スパークリング", [["カフェ・ド・パリ", 11000, 1100]]), M("シャンパン", [["モエ", 22000, 2200], ["ヴーヴ・クリコ", 27500, 2750], ["ドン・ペリニヨン", 66000, 6600], ["アルマンド", 110000, 11000]]), M("ソフトドリンク", [["ウーロン茶", 660], ["コーラ", 660]]), M("軽食", [["ミックスナッツ", 880], ["フルーツ盛り", 3300]])],
  lounge: () => [M("キャストドリンク", [["Cast Drink S", 1500, 750], ["Cast Drink M", 2200, 1100], ["Cast Drink L", 3300, 1650]]), M("ビール", [["生ビール", 1100]]), M("ウイスキー", [["ハイボール", 1100], ["山崎（ボトル）", 33000, 3300, 1], ["響（ボトル）", 38500, 3850, 1]]), M("焼酎", [["森伊蔵（ボトル）", 33000, 3300, 1]]), M("シャンパン", [["モエ", 27500, 2750], ["ヴーヴ・クリコ", 33000, 3300], ["ドン・ペリニヨン", 77000, 7700], ["アルマンド", 132000, 13200]]), M("ソフトドリンク", [["ウーロン茶", 880], ["コーラ", 880]]), M("軽食", [["チョコレート", 1650], ["フルーツ盛り", 5500]])],
  girlsbar: () => [M("キャストドリンク", [["キャストドリンク", 1000, 500], ["キャストショット", 1000, 500]]), M("ショット", [["テキーラ", 1000, 300]]), M("ビール", [["ビール", 800]]), M("ウイスキー", [["ハイボール", 800]]), M("サワー", [["レモンサワー", 800], ["カシスオレンジ", 800]]), M("焼酎", [["鏡月（ボトル）", 4000, 400, 1]]), M("ソフトドリンク", [["ウーロン茶", 500], ["コーラ", 500]])],
  snack: () => [M("ボトル", [["鏡月（ボトル）", 4000, 0, 1], ["二階堂（ボトル）", 5000, 0, 1], ["角瓶（ボトル）", 6000, 0, 1]]), M("割物", [["割物セット", 1000], ["氷", 500]]), M("ママ・キャストドリンク", [["ママドリンク", 1000, 500], ["キャストドリンク", 1000, 500]]), M("ビール", [["ビール", 700]]), M("ソフトドリンク", [["ウーロン茶", 500]]), M("カラオケ", [["カラオケ 1 曲", 100]]), M("おつまみ", [["乾き物", 500]])],
  // ★2026-11-21 夜（3）: host_standard＝CLUB VESPER（docs/demo/payload/host.json）の 22 品・バックは売上歩合（自由設計のバック）で払う＝商品ごとのバックは 0
  host: () => [M("キャストドリンク", [["Cast Drink S", 1100], ["Cast Drink M", 1650], ["Cast Drink L", 2200]]), M("ビール", [["生ビール", 880], ["コロナ", 990]]), M("ウイスキー", [["ハイボール", 880], ["角瓶", 6600, 0, 1], ["山崎", 22000, 0, 1], ["響", 27500, 0, 1]]), M("サワー", [["レモンサワー", 880]]), M("焼酎", [["黒霧島", 5500, 0, 1], ["吉四六", 8800, 0, 1]]), M("ワイン", [["赤ワイン", 8800], ["白ワイン", 8800]]), M("スパークリング", [["カフェ・ド・パリ", 11000]]), M("シャンパン", [["モエ", 22000], ["ヴーヴ・クリコ", 27500], ["ドン・ペリニヨン", 66000]]), M("ソフトドリンク", [["ウーロン茶", 660], ["コーラ", 660]]), M("フード", [["ミックスナッツ", 880], ["フルーツ盛り", 3300]])],
  bar: () => [M("カクテル", [["ジントニック", 1200], ["モスコミュール", 1200]]), M("ウイスキー", [["ハイボール", 900], ["ウイスキー（ショット）", 1200]]), M("ビール", [["ビール", 900]]), M("ワイン", [["グラスワイン", 1000]]), M("ソフトドリンク", [["ジンジャーエール", 600]]), M("フード", [["ナッツ", 800], ["チーズ盛り合わせ", 1500]])],
};
type Tpl = { rules: V5Rule[]; fees: V5State["fees"]; svc: number; svcVip?: number; join: "join" | "extend"; seats: { counter: number; table: number; vip: number }; pay: { base: number; slide: V5State["pay"]["slide"]; norma: boolean; bonus: boolean }; back: V5State["back"]; reg: boolean; vip: [boolean, number, number] };
export const V5_TPL: Record<V5Type, () => Tpl> = {
  cabaret: () => ({ rules: [R("平日アーリー", "20:00〜21:00", 5000, 60, [[30, 2500, 1]]), R("通常", "21:00〜26:00", 7000, 60, [[30, 3500, 1], [60, 7000, 0]]), R("VIP", "20:00〜26:00", 10000, 60, [[30, 5000, 1]], "VIP")],
    fees: { hon: 3000, jo: 2000, dohan: 3000 }, svc: 20, svcVip: 25, join: "join", seats: { counter: 0, table: 10, vip: 2 }, pay: { base: 3000, slide: "sales", norma: true, bonus: true }, back: { hon: 1000, jo: 500, dohan: 1500, drink: 50, bottle: 10 }, reg: false, vip: [true, 5000, 2500] }),
  girlsbar: () => ({ rules: [R("通常チャージ", "全時間帯", 3000, 60, [[30, 1500, 1]], "カウンター"), R("深夜帯", "24:00〜LAST", 3500, 60, [[30, 1800, 1]], "カウンター")],
    fees: { hon: 1000, jo: 0, dohan: 2000 }, svc: 10, join: "extend", seats: { counter: 10, table: 2, vip: 0 }, pay: { base: 1500, slide: "none", norma: false, bonus: false }, back: { hon: 500, jo: 0, dohan: 1000, drink: 50, bottle: 10 }, reg: true, vip: [false, 3000, 1500] }),
  snack: () => ({ rules: [R("通常セット", "全時間帯", 5000, 90, [[30, 2000, 1]])],
    fees: { hon: 0, jo: 0, dohan: 0 }, svc: 10, join: "extend", seats: { counter: 8, table: 3, vip: 0 }, pay: { base: 2000, slide: "none", norma: false, bonus: false }, back: { hon: 0, jo: 0, dohan: 0, drink: 50, bottle: 0 }, reg: true, vip: [false, 3000, 1500] }),
  lounge: () => ({ rules: [R("通常", "20:00〜26:00", 8000, 60, [[30, 4000, 1]]), R("VIP", "20:00〜26:00", 12000, 60, [[30, 6000, 1]], "VIP")],
    fees: { hon: 3000, jo: 2000, dohan: 5000 }, svc: 20, svcVip: 30, join: "join", seats: { counter: 0, table: 8, vip: 3 }, pay: { base: 4000, slide: "sales", norma: true, bonus: true }, back: { hon: 1500, jo: 500, dohan: 2000, drink: 50, bottle: 10 }, reg: false, vip: [true, 8000, 4000] }),
  // ★2026-11-21 夜（3）: host_standard＝CLUB VESPER（セット 7,000 円／60 分・延長 30 分 3,000 円・本指名 3,000・場内 2,000・サービス料 30%・卓 7・時給 0・バック 本指名 1,000／場内 500／同伴 2,000）
  host: () => ({ rules: [R("平日アーリー", "20:00〜21:00", 7000, 60, [[30, 3000, 1]]), R("通常", "21:00〜25:00", 7000, 60, [[30, 3000, 1]])],
    fees: { hon: 3000, jo: 2000, dohan: 0 }, svc: 30, join: "join", seats: { counter: 0, table: 7, vip: 0 }, pay: { base: 0, slide: "none", norma: false, bonus: false }, back: { hon: 1000, jo: 500, dohan: 2000, drink: 0, bottle: 0 }, reg: false, vip: [false, 0, 0] }),
  bar: () => ({ rules: [R("チャージ", "全時間帯", 1000, 0, [])],
    fees: { hon: 0, jo: 0, dohan: 0 }, svc: 0, join: "extend", seats: { counter: 10, table: 2, vip: 0 }, pay: { base: 1200, slide: "none", norma: false, bonus: false }, back: { hon: 0, jo: 0, dohan: 0, drink: 30, bottle: 0 }, reg: true, vip: [false, 0, 0] }),
};

/** 既定の状態（モック S 逐語）。★裁定589-d（R2a）: 最初のシフト期間（今日から組む次の月曜からの 1 週間）は外した＝today は使わない（呼び出しの形は据え置き） */
export function v5DefaultState(today: string): V5State {
  void today;
  return {
    step: 0, done: {}, type: null,
    shop: { name: "", addr: "", open: "20:00", close: "02:00", cut: "06:00", holidays: ["日"] },
    seats: { counter: 0, table: 10, vip: 2, tp: "A", cp: "C", vp: "V" },
    rules: [], fees: { hon: 0, jo: 0, dohan: 0 }, svc: 0, svcVip: 0, tax: "in", join: "join", vip: { on: false, mode: "table", amt: 5000, per: "set", ext: 2500 },
    menu: [],
    pay: { base: 3000, trial: null /* ★c12: 体入の時給は空欄で始める（店舗設定「体験入店の条件」の既定と同じ・Agoora に確認中） */, trialDays: 3, slide: "none", norma: false, bonus: false }, back: { hon: 0, jo: 0, dohan: 0, drink: 0, bottle: 0 },
    slideTiers: [[800000, 3000], [1200000, 3500], [1600000, 4500]], slidePeriod: "month", drinkBack: true, kindRate: { hon: 100, jo: 50, free: 30 }, pt: { hon: 1, jo: 0.5, dohan: 2, salesPer: 10000 },
    normaAxes: { days: true, dohan: true, hon: true, sales: true }, normaGoal: { days: 15, hon: 30, dohan: 4, sales: 800000 },
    normaPen: { days: { m: "per", a: 2000 }, hon: { m: "per", a: 1000 }, dohan: { m: "per", a: 1500 }, sales: { m: "per", a: 1000 } }, bonusMode: "max",
    payroll: { period: "month", close: "末日", payday: 10, whtCast: "hostess", whtStaff: "none", advance: true, settle: false, okuriMode: "fixed", okuri: 1000, okuriTiers: [500, 1000, 1500], mypage: "net" },
    staff: [{ n: "", role: "店長", perm: "manager", shiftOk: true, kind: "正社員", basis: "月給", amt: 300000, pin: "" }],
    shift: { mode: "want", due: 3, auto: 24, need: [0, 4, 4, 4, 4, 5, 5] }, punch: { judge: "soft", how: "device", round: 1, gate: true },
    reg: { kiosk: true, castReg: "off", uri: true, staffDisc: "approve" }, cardfee: 10, cashOff: false, cashRate: 10, cashBase: "total",
    receipt: { name: "", tno: "", tadashi: "御飲食代として" }, round: "round",
    roundUnit: 1000, roundMode: "down", timeMode: null, // ★便 A M-71／M-72
    dirty: false, salesSplit: "prorate", castTab: "one", mine: { rank: true, rankOthers: "self", drink: false, fix: false, resv: true, late: true, norma: true, bonus: true },
    casts: [], castForm: { g: "", n: "", st: "在籍", kind: "業務委託", plan: "基本プラン", tel: "", mail: "", pin: "", dist: "mid", invite: true, birthday: "" }, csvRows: [],
    float: 50000, devReg: false, devName: "レジ iPad",
  };
}
export const v5TypeName = (t: V5Type | null): string => V5_TYPES.find((x) => x.id === t)?.name ?? "—";
export const clone = <T,>(o: T): T => JSON.parse(JSON.stringify(o)) as T;

/** 業態を選ぶと初期値が入る（モック applyType 逐語） */
/** ★2026-11-21 夜（3）: host_standard の売上歩合の段＝CLUB VESPER の自由設計のバック 6 行（名前・率・条件をそのまま） */
export const HOST_SALES_BACKS: ReadonlyArray<{ name: string; value: number; cond: { metric: "sales"; min: number } | null }> = [
  { name: "売上歩合（小計の 40%）", value: 40, cond: null },
  { name: "売上歩合の加算（小計 30 万円〜・小計の 5%）", value: 5, cond: { metric: "sales", min: 300000 } },
  { name: "売上歩合の加算（小計 50 万円〜・小計の 5%）", value: 5, cond: { metric: "sales", min: 500000 } },
  { name: "売上歩合の加算（小計 100 万円〜・小計の 5%）", value: 5, cond: { metric: "sales", min: 1000000 } },
  { name: "売上歩合の加算（小計 200 万円〜・小計の 5%）", value: 5, cond: { metric: "sales", min: 2000000 } },
  { name: "売上歩合の加算（小計 300 万円〜・小計の 5%）", value: 5, cond: { metric: "sales", min: 3000000 } },
];
/** ★0202f: host_standard の歩合の段の表（VESPER と同じ・率は % の整数・売上の全額に掛ける） */
export const HOST_COMMISSION_TIERS: ReadonlyArray<{ at: number; rate: number }> = [{ at: 0, rate: 40 }, { at: 300000, rate: 45 }, { at: 500000, rate: 50 }, { at: 1000000, rate: 55 }, { at: 2000000, rate: 60 }, { at: 3000000, rate: 65 }];
export function applyType(s: V5State, id: V5Type): V5State {
  const t = V5_TPL[id]();
  const n = clone(s);
  n.type = id;
  n.rules = t.rules.map((r) => normRule(r, n.shop)); n.fees = t.fees; n.svc = t.svc; n.svcVip = t.svcVip ?? t.svc; n.join = t.join;
  n.seats.counter = t.seats.counter; n.seats.table = t.seats.table; n.seats.vip = t.seats.vip;
  n.pay.base = t.pay.base; n.pay.trial = null; n.pay.trialAns = trialAnsDefaultOf(id); n.pay.trialBack = "same"; /* ★c12: 体入の時給は空欄（基本時給＋500 円は外した）・最初の答えは業態から（バー・ホストクラブ＝ない） */ if (n.pay.slide !== t.pay.slide) n.slideTiers = slideTiersFor(t.pay.slide); /* ★便 M5b M-53: 業態で方式が変わったら段も作り直す（報酬率 40％ の段が売上スライドに残って「¥40」と出ていた） */ n.pay.slide = t.pay.slide; n.pay.norma = t.pay.norma; n.pay.bonus = t.pay.bonus;
  n.back = t.back; n.reg.castReg = t.reg ? "pay" : "off"; n.vip.on = t.vip[0]; n.vip.amt = t.vip[1]; n.vip.ext = t.vip[2];
  n.menu = V5_MENU[id]();
  n.menu.forEach((c) => { const champ = /シャンパン|スパークリング/.test(c.cat); c.items.forEach((it) => { if (champ) { it.bt = "pct"; it.b = n.back.bottle; } else it.bt = "yen"; }); });
  if (id === "host") { n.mine.rank = false; n.roundMode = "up"; n.tax = "ex"; } // ★2026-11-21 夜（3）: VESPER＝（★c12: 体験入店は最初の答え ない・時給 0 の雛形は外した）・ランキングは出さない（ranking＝off）・会計の丸めは切り上げ・価格は税別表示
  n.dirty = false;
  return n;
}
/** 「この率でメニューのバックを入れ直す」（モック rebuildBack 逐語） */
export function rebuildBack(s: V5State): V5State {
  const n = clone(s); const b = n.back;
  n.menu.forEach((c) => { const rate = /キャスト|ママ|ショット/.test(c.cat) ? b.drink : (/シャンパン|スパークリング|ボトル|ウイスキー|焼酎/.test(c.cat) ? b.bottle : 0);
    c.items.forEach((it) => { if (/キャスト|ママ|ショット/.test(c.cat) || it.keep || /シャンパン|スパークリング/.test(c.cat)) it.b = it.bt === "pct" ? rate : Math.round(it.p * rate / 100); }); });
  return n;
}
export const slideTiersFor = (slide: V5State["pay"]["slide"]): [number, number][] => (slide === "point" ? [[10, 3500], [20, 4000], [30, 4500], [50, 5000]] : slide === "rate" ? [[40, 3000], [30, 3500], [20, 4500]] : [[800000, 3000], [1200000, 3500], [1600000, 4500]]);
/** 指名区分ごとの値（モック kindVal）＝本指名の値×店の割合 */
export const kindVal = (it: V5Item, rate: number): number => (it.bt === "pct" ? Math.round(it.b * (rate / 100) * 10) / 10 : Math.round(it.b * (rate / 100)));
export function seatNames(s: V5State["seats"]): [string, "" | "vip"][] {
  const a: [string, "" | "vip"][] = [];
  for (let i = 1; i <= s.counter; i++) a.push([s.cp + i, ""]);
  for (let i = 1; i <= s.table; i++) a.push([s.tp + i, ""]);
  for (let i = 1; i <= s.vip; i++) a.push([s.vp + i, "vip"]);
  return a;
}
export const menuCount = (s: V5State): number => s.menu.reduce((a, c) => a + (c.on ? c.items.filter((i) => i.on).length : 0), 0);

// ── 要確認（モック checks 逐語＝同じ条件・同じ文言） ──
const mins = (t: string): number => { const a = String(t).split(":"); return (+a[0]) * 60 + (+a[1] || 0); };
const span = (f: string, t: string): [number, number] => { const a = mins(f); let b = mins(t); if (b <= a) b += 1440; return [a, b]; };
// ★M-141（2026-11-10）: 要確認は [直す先の STEP（0 始まり）, 文言, 直す欄の鍵]。鍵は v5CheckSelectorOf で画面の欄（data-*）に写す＝「直す」はその欄へ直接移動（verify:nox-m141 が種類ごとに欄の存在を見る）
export type V5Check = [number, string, string];
/** 要確認の鍵 → 画面の欄の CSS セレクタ（ルール・時給スライド・延長の付け方・丸めは既存の data-*・ほかは data-setup-field） */
export function v5CheckSelectorOf(key: string): string {
  const [k, a] = key.split(":");
  if (k === "rule") return `[data-rule="${a}"]`;
  if (k === "slide") return `[data-slide-tier="${a}"]`;
  if (k === "timeMode") return "[data-setup-time-mode]";
  if (k === "roundUnit") return "[data-setup-round]";
  return `[data-setup-field="${key}"]`;
}
/** 値段 0 円でレジに出す商品（確認画面のメニューの段に一覧と値段の欄を出す＝M-141） */
export function v5ZeroPriceItems(S: V5State): { ci: number; ii: number; cat: string; n: string; p: number }[] {
  const out: { ci: number; ii: number; cat: string; n: string; p: number }[] = [];
  S.menu.forEach((c, ci) => { if (!c.on) return; c.items.forEach((it, ii) => { if (it.on && String(it.n).trim() && !(+it.p > 0)) out.push({ ci, ii, cat: c.cat, n: it.n, p: +it.p || 0 }); }); });
  return out;
}
export function v5Checks(S: V5State): V5Check[] {
  const W: V5Check[] = []; const biz = span(S.shop.open, S.shop.close);
  S.rules.forEach((r, i) => {
    const sp = span(r.from, r.to); let a = sp[0], b = sp[1]; if (a < biz[0] - 60 && a + 1440 <= biz[1]) { a += 1440; b += 1440; }
    if (a < biz[0] || b > biz[1]) W.push([2, `料金ルール「${r.name}」の時間（${r.from}〜${r.to}）が営業時間（${S.shop.open}〜${S.shop.close}）からはみ出しています`, `rule:${i}`]);
    if (!r.days.length) W.push([2, `曜日が無いルール「${r.name}」（料金で曜日を選んでください）`, `rule:${i}`]); // ★M-144 ③: 定休日を足して曜日が空になったルールもここに出る
    else if (r.days.some((d) => S.shop.holidays.includes(d))) W.push([2, `料金ルール「${r.name}」に定休日（${r.days.filter((d) => S.shop.holidays.includes(d)).join("・")}）が入っています（定休日は選べません）`, `rule:${i}`]); // ★M-144 ②: 型紙や復元で入った場合
    if (r.seat === "vip" && S.seats.vip < 1) W.push([2, `料金ルール「${r.name}」は VIP 席向けですが、VIP 席がありません`, `rule:${i}`]);
    for (let j = i + 1; j < S.rules.length; j++) { const q = S.rules[j];
      if (q.seat === r.seat && q.days.some((d) => r.days.indexOf(d) >= 0)) { const s2 = span(q.from, q.to); if (s2[0] < sp[1] && sp[0] < s2[1]) W.push([2, `「${r.name}」と「${q.name}」の時間が重なっています（上のルールが優先されます）`, `rule:${j}`]); } }
  });
  if (S.vip.on && S.seats.vip < 1) W.push([1, "VIP 料金を使う設定ですが、VIP 席が 0 卓です", "seats:vip"]);
  if (!S.timeMode) W.push([2, "延長の付け方（自動／手動）が選ばれていません", "timeMode"]); // ★便 A M-72: 必須
  if (roundUnitErrorOf(S.roundUnit)) W.push([2, "端数の丸め単位は 1〜10,000 の整数で入力してください", "roundUnit"]); // ★便 A M-71
  S.menu.forEach((c, ci) => { if (!c.on) return; c.items.forEach((it, ii) => { if (!it.on) return;
    if (!String(it.n).trim()) W.push([3, `${c.cat}に名前が空の商品があります`, `menu:${ci}:${ii}:n`]);
    else if (!(+it.p > 0)) W.push([3, `「${it.n}」の値段が 0 円です`, `menu:${ci}:${ii}:p`]);
    if (it.bt === "pct" && +it.b > 100) W.push([3, `「${it.n}」のバックが 100% を超えています`, `menu:${ci}:${ii}:b`]); }); });
  if (S.pay.slide !== "none") { for (let k = 1; k < S.slideTiers.length; k++) { const asc = S.pay.slide !== "rate"; if (asc ? (+S.slideTiers[k][0] <= +S.slideTiers[k - 1][0]) : (+S.slideTiers[k][0] >= +S.slideTiers[k - 1][0])) W.push([4, `時給スライドの ${k + 1} 段目の順番が前の段と逆です（${asc ? "昇順" : "報酬率は降順"}にしてください）`, `slide:${k}`]); } }
  if (punchRoundConsentMissingOf(S)) W.push([6, PUNCH_ROUND_CONSENT_REQUIRED, "punch:consent"]); // ★2026-11-24: 丸めの同意は必須（無いと確定の 1 件目で止まる）
  if (okuriFlatBaseMissingOf(S)) W.push([4, OKURI_FLAT_BASE_REQUIRED, "payroll:okuriFlat"]); // ★2026-11-16（■6-1）: 定額の店の送りの額は必須
  { const tw = trialWagePatchOf(S).trial_wage; if (trialAnsOf(S) === "yes" && tw !== undefined && tw < +S.pay.base) W.push([4, "体験入店の時給が基本時給より低くなっています", "pay:trial"]); } // ★c12: 「ある」で時給を入れた時だけ（空欄＝未設定では出さない）
  if (+S.kindRate.jo > +S.kindRate.hon || +S.kindRate.free > +S.kindRate.jo) W.push([4, "商品バックの割合が 本指名 ≥ 場内 ≥ フリー の順になっていません", "kindRate"]);
  // 店の端末の欄は「キオスクを使う」のときだけ画面にある＝使わない店は打刻の場所（STEP 7）へ
  if (S.punch.how === "device" && !S.devReg) W.push(S.reg.kiosk ? [7, "打刻を「店の端末だけ」にしていますが、店の端末が登録されていません", "devReg"] : [6, "打刻を「店の端末だけ」にしていますが、店の端末が登録されていません", "punch:how"]);
  // ★M-143（2026-11-10）: 「出勤していない人はレジを使えない」（duty_gate）の要確認は撤去＝裁定472 で打刻ゲートの例外が廃止（レジは常に出勤中だけ）
  return W;
}

// ── CSV（モック parseCsv 逐語＝9 列・見出し・不正行） ──
// ★2026-11-26（相談役 22:10 夜便 N 改・段ア・食い違い 3）: 10 列目に「生年月日」を足して必須に（cast_create は生年月日なしを 'bad birthday' で断る＝9 列では 1 人目で止まっていた）。
//   2000/1/1・2000-01-01・2000.1.1 を YYYY-MM-DD に直す。空・日付でない・18 歳未満は表で赤（18 歳の確認の正は DB の cast_create のまま＝関数は変えない）
export const CSV_HEADER = "源氏名,本名,在籍区分,契約区分,待遇プラン,電話,メール,PIN,送り距離,生年月日";
export const CSV_COLS = 10;
/** 生年月日の欄 → YYYY-MM-DD（直せないときは null） */
export function csvBirthdayOf(v: string): string | null {
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(v.trim()); if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3]; const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${m[1]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}
/** 18 歳以上か（today＝JST の YYYY-MM-DD・DB の「p_birthday + 18 years > today なら under 18」と同じ向き。2/29 生まれは平年なら 2/28 に 18 歳＝Postgres の interval と同じ） */
export function csvAdultOf(birthday: string, today: string): boolean {
  const y = +birthday.slice(0, 4) + 18; const md = birthday.slice(5);
  const at = md === "02-29" && !(y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? `${y}-02-28` : `${y}-${md}`;
  return at <= today;
}
export const PIN_RE = /^\d{4,6}$/;
export const genPin = (): string => String(Math.floor(1000 + Math.random() * 9000));
/** ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 体験入店の人の登録の入口は、キャストの画面の「体入を追加」（開始日つき）だけ＝初期設定の完了画面と CSV からは作らない。CSV の行は断る（黙って在籍に変えない） */
export const TRIAL_NOT_HERE = "体験入店の人は、初期設定の後にキャストの画面の「体入を追加」から登録します（開始日を入れます）";
export function parseCsv(text: string, today: string = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)): V5CsvRow[] {
  const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.trim()); if (!lines.length) return [];
  if (/源氏名/.test(lines[0])) lines.shift();
  return lines.map((l) => { let c: string[] = [], cur = "", q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (ch === '"') { q = !q; continue; } if (ch === "," && !q) { c.push(cur); cur = ""; continue; } cur += ch; } c.push(cur);
    while (c.length < CSV_COLS) c.push(""); c = c.slice(0, CSV_COLS).map((v) => v.trim());
    if (!c[2]) c[2] = "在籍"; if (!c[3]) c[3] = "業務委託"; if (!c[4]) c[4] = "基本プラン";
    let err = !c[0] ? "源氏名が空" : c[2] === "体入" || c[2] === "体験入店" || c[4] === "体験入店" ? TRIAL_NOT_HERE /* ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: この行は取り込まない */ : (c[2] !== "在籍" ? "在籍区分が不正" : c[4] !== "基本プラン" ? "待遇プランが不正" : (["業務委託", "雇用"].indexOf(c[3]) < 0 ? "契約区分が不正" : ""));
    if (!err && c[7] && !PIN_RE.test(c[7])) err = "PIN は 4〜6 桁の数字"; if (!err && c[8] && ["近", "中", "遠"].indexOf(c[8]) < 0) err = "送り距離は 近／中／遠";
    if (!err) { const b = csvBirthdayOf(c[9]); if (!c[9]) err = "生年月日が空"; else if (!b) err = "生年月日は 2000/1/1 の形"; else { c[9] = b; if (!csvAdultOf(b, today)) err = "18 歳未満は登録できません"; } }
    return { c, err }; });
}
export const DIST_CODE: Record<string, string> = { "近": "near", "中": "mid", "遠": "far", near: "near", mid: "mid", far: "far" };

// ── 書込計画（既存 RPC・route）＝V5_SAVE_MAP の「あり」だけ ──
export type V5Step = { key: string; group: string; label: string; rpc?: string; args?: Record<string, unknown>; api?: { url: string; body: Record<string, unknown>; resultKey?: string }; useResult?: { from: string; as: string }; guard?: "seats_empty" | "products_empty" | "plans_empty" | "rules_empty"; argsOf?: "product_overrides";
  /** ★SETUPPW 版 4（12/10 相談役 13:00 の答え 2）: 席と待遇プランは「この名前の物が無い時だけ」足す（群が空かでは見ない）＝途中で止まった店で開き直して確定しても、残りの席・プランが飛ばされない。guard の値は今のまま（ほかの検査が見る） */
  guardName?: string };
export type V5Ctx = {
  storeId: string; cutoff?: string;
  /** ★裁定443 1-①（2026-11-04）: 初期設定が未完（settings_json.setup_done=false）の新しい店だけ、v5 STEP 8 の端数（S.round）を会計の丸め（set_store_pricing の round_mode）にも送る。既存の店（true／不明）は今の値 */
  setupDone?: boolean;
  current: { round_unit: number; round_mode: string; time_mode: string; time_per: string; receipt: { address: string; tel: string; reg_no: string; footer: string }; mine: MineSettings;
    /** ★裁定589-e（12/7 夜・R2a）: 今の休みの希望の締切（settings_json の 2 鍵・無い時は既定 3 日前 21:00）＝差分元 */ wishOff?: WishOffDeadline;
    tax: { business_tax_status: string; price_display: string; invoice_status: string; invoice_reg_no: string | null; tax_rounding: string; card_surcharge_rate: number | null };
    /** ★c12（決めの問い 5）: 今の店の体入の条件（trialStoreTermsOf の読み・やり直しの店の ⑤ と確認の画面に出すだけ＝書かない） */ trial?: { wage: number | null; back: "same" | "none"; days: number } };
  /** ★2026-11-21 夜（3）: 店の設定にすでに業態（biz_type）が入っている初回の店＝STEP 1 はその値で固定・確定で biz_type を書かない（運営の追加で入った値を上書きしない） */ lockedType?: V5Type | null;
  /** 端末登録（STEP 8）の idemKey＝下書きに持つ（再送で同じ） */ deviceIdemKey: string;
  /** スタッフ行の idemKey（行ごと） */ staffIdemKeys: string[];
};
const seatKind = (seat: string): string | null => (seat === "vip" ? "VIP" : seat === "counter" ? "カウンター" : seat === "table" ? "卓" : null);
// ★2026-11-11: dow_mask は bit0 月 … bit6 日（pricing_biz の biz_dow＝isodow−1）。旧版は WD（日始まり）の番号をそのまま bit にしていた＝「月〜土」が火〜日で入っていた（本番でこの経路で作られた曜日指定のルールは 0 件＝読取済み）
const dowMask = (days: readonly string[]): number | null => { if (days.length >= 7) return null; let m = 0; days.forEach((d) => { const i = WD.indexOf(d as typeof WD[number]); if (i >= 0) m |= 1 << ((i + 6) % 7); }); return m || null; };
const minOf = (hm: string): number => mins(hm) % 1440;
/** ★裁定443 1-① → ★便 A M-71（2026-11-04）: 新しい店（setupDone=false）だけ v5 ③ の「端数の丸め」（roundUnit／roundMode・既定 1,000 円・切り捨て）を会計の丸めに送る。既存の店は今の値 */
export const ROUND_UNIT_CHOICES = [100, 500, 1000] as const;
export const ROUND_MODE_LABEL: Record<V5State["roundMode"], string> = { down: "切り捨て", up: "切り上げ", round: "四捨五入" };
export const roundUnitErrorOf = (n: number): string | null => (Number.isInteger(n) && n >= 1 && n <= 10000 ? null : "丸め単位は 1〜10,000 の整数です");
export const v5RoundModeOf = (S: V5State, ctx: V5Ctx): string => (ctx.setupDone === false ? S.roundMode : ctx.current.round_mode);
export const v5RoundUnitOf = (S: V5State, ctx: V5Ctx): number => (ctx.setupDone === false && roundUnitErrorOf(S.roundUnit) === null ? S.roundUnit : ctx.current.round_unit);
/** ★便 A M-72: 延長の付け方（選んだときだけ v5 の値・未選択は今の値＝③ の必須なので通常は選ばれている） */
export const TIME_MODE_LABEL: Record<"auto" | "manual", string> = { auto: "自動", manual: "手動" };
export const v5TimeModeOf = (S: V5State, ctx: V5Ctx): string => S.timeMode ?? ctx.current.time_mode;
/** 商品の type＝分類名から（product_bulk_insert の 5 値） */
export function productTypeOf(cat: string, it: V5Item): "drink" | "champ" | "bottle" | "food" | "other" {
  if (/シャンパン|スパークリング/.test(cat)) return "champ";
  if (it.keep || /ボトル/.test(cat) || /（ボトル）/.test(it.n)) return "bottle";
  if (/軽食|フード|おつまみ/.test(cat)) return "food";
  if (/カラオケ/.test(cat)) return "other";
  return "drink";
}
export const PAYSLIP_OF: Record<V5State["payroll"]["mypage"], MineSettings["payslip_visibility"]> = { none: "off", net: "net_only", full: "detail" };
export const KIND_OF: Record<string, "employee" | "parttime" | "contractor"> = { "正社員": "employee", "契約社員": "employee", "アルバイト": "parttime", "業務委託": "contractor" };
export const PAY_KIND_OF: Record<string, "hourly" | "monthly" | "daily" | "monthly_fixed"> = { "時給": "hourly", "月給": "monthly", "日給": "daily", "月額固定": "monthly_fixed" }; // ★#102: 委託の「月額固定」を足した
/** ★#102（初期設定のスタッフの欄）: 給与の形の候補を雇用形態で絞る＝payKindOptsOf（委託＝日給・月額固定・時給／雇用＝時給・月給）。値は画面の字 */
export const setupPayBasisOptsOf = (kind: string): ReadonlyArray<readonly [string, string]> =>
  payKindOptsOf(KIND_OF[kind] ?? "employee").map(([, l]) => [l, l] as const);
/** ★#102: 画面の字 → pay_kind。月給⇔月額固定は雇用形態で読み替える。ほかに合わない組（雇用＋日給など）は null＝staff_contract_set に送らない */
export const setupPayKindOf = (kind: string, basis: string): string | null => {
  const ck = KIND_OF[kind] ?? "employee";
  const raw = basis === "月給" && ck === "contractor" ? "monthly_fixed" : basis === "月額固定" && ck !== "contractor" ? "monthly" : PAY_KIND_OF[basis];
  return raw && payKindOptsOf(ck).some(([k]) => k === raw) ? raw : null;
};
/** ★#102: 雇用形態を変えた時の給与の形（画面の字）＝合えばそのまま（月給⇔月額固定は読み替え）・合わなければ候補の先頭（payKindForContractOf と同じ落ち先＝委託は日給・雇用は時給） */
export const setupPayBasisForKindOf = (kind: string, basis: string): string => {
  const opts = payKindOptsOf(KIND_OF[kind] ?? "employee");
  const pk = setupPayKindOf(kind, basis) ?? opts[0][0];
  return (opts.find(([k]) => k === pk) ?? opts[0])[1];
};
/** ★#102 版 2（相談役 12/3 14:30・B2）: 前の下書きに雇用形態と合わない給与の形が残った時の赤の 1 行（合う時は null）。字は見本（N2 の shots）のまま */
export const setupPayBasisMismatchTextOf = (kind: string, basis: string): string | null =>
  setupPayKindOf(kind, basis) !== null ? null : `雇用形態「${kind}」では給与の形「${basis}」を選べません。${setupPayBasisOptsOf(kind).map(([, l]) => l).join("か")}を選んでください（選ばないと、この人の働き方は「後で（設定の画面から）」になります）`;
export const OKURI_MODE_OF: Record<V5State["payroll"]["okuriMode"], "flat" | "actual" | "store" | "none"> = { fixed: "flat", actual: "actual", store: "store", none: "none" };

export function buildV5Plan(S: V5State, ctx: V5Ctx): { steps: V5Step[]; deferred: { item: string; note: string }[] } {
  const s = ctx.storeId; const steps: V5Step[] = []; const deferred: { item: string; note: string }[] = [];
  const push = (st: V5Step) => steps.push(st);
  // 1) 店舗設定（settings_json の patch＝白名単のキーだけ）
  const patch: Record<string, unknown> = {
    name: S.shop.name.trim(), biz_type: S.type, billing_mode: "table", /* ★357（2026-11-27・相談役 14:55 案 A）: ここで setup_done を false に書かない＝やり直しの間と途中で止めた後も「済み」の印は付いたまま（新しい店は初めから false・最後の段が true を書くのは同じ） */
    sys_hourly: true, sys_backs: true, sys_sales_rate: false, sys_points: S.pay.slide === "point", sys_sales_slide: S.pay.slide === "sales", sys_point_slide: S.pay.slide === "point", sys_norms: S.pay.norma, sys_penalties: penaltiesOnOf(S) /* ★■6-2 */, sys_bonus: S.pay.bonus,
    use_vip: S.seats.vip > 0, use_counter: S.seats.counter > 0,
    // ★束 E-3 版 4（Agoora 12/9 の決め＝案 1）: join_mode は送らない＝画面の 2 択を外した・旗 0283 の後はどこにも効かない。やり直しで今の店の値を書き換えない・新しい店は鍵なし（読む所は joinModeOf の既定 join_set＝旗を戻した時だけ）。S.join は古い下書きと型紙に残るだけ（読まない）
    sys_drink_count_back: S.drinkBack, sales_split: S.salesSplit, bonus_tier_mode: S.bonusMode,
    settlement_cycle: S.payroll.period === "month" ? "monthly" : S.payroll.period === "half" ? "half" : "daily", pay_day: payDayOf(S) /* ★2026-11-13 夜（相談役■2 d） */, mid_pay: S.payroll.advance ? "advance" : "none",
    // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1・相談役 20:10 の ■2）: 体入の時給と日数は、店の体入の設定（settings_json.trial_wage・trial_guarantee_days＝裁定480 の 1）へ。
    //   **新しい店（setupDone=false）のときだけ書く**＝やり直し（済んだ店）では今の値を上書きしない（端数の丸め v5RoundModeOf と同じ考え方・357 の直しと同じ向き）。前＝日数だけを毎回書いていた（★2026-11-13 夜・相談役■2 d）
    //   ★324 v2（裁定559-2）: 体入の時給が 0 円のときは trial_wage を書かない（trialWagePatchOf＝1 円以上のときだけ）。日数は前と同じに書く
    //   ★c12（相談役 12/2 17:47）: 「体験入店はありますか？」が ある の時だけ書く（日数・体入中のバック・時給は 1 円以上の時だけ）。ない・あとで決める は何も書かない（trialSetupPatchOf）
    ...(ctx.setupDone === false ? trialSetupPatchOf(S) : {}),
    shift_auto_confirm_hours: autoConfirmHoursOf(S), // ★2026-11-13 夜（相談役■2 d）
    punch_methods: { self: S.punch.how === "any" || S.punch.how === "self_only", proxy: true, kiosk: S.punch.how !== "self_only" }, // ★0367: 本人のスマホだけ＝端末 OFF
    punch_round_unit: S.punch.round, punch_round_mode: S.punch.roundMode ?? "nearest", // ★0213: 向きも選べる（既定は今と同じ四捨五入）
    ...(S.punch.round > 1 && S.punch.consent === true ? { punch_round_consent_version: PUNCH_ROUND_CONSENT_VERSION } : {}), // ★2026-11-24: 丸めの同意の版（丸め 1 分は送らない＝今のまま）
    kiosk_features: { punch: S.reg.kiosk, register: S.reg.kiosk, shift: S.reg.kiosk, inventory: S.reg.kiosk, report: S.reg.kiosk }, // ★下書き 12/8（食い違い 34）: 5 つの鍵を書く（set_store_profile は 0201o／0233 から inventory・report も受ける＝0233:844）。前は 3 つだけ＝OFF でも在庫・日報のタイルが出た（無い鍵は ON）。前の注「白名単が punch／register／shift だけ」は古い
    sys_cast_register: S.reg.castReg === "pay" ? 2 : S.reg.castReg === "order" ? 1 : 0,
    sys_staff_discount: S.reg.staffDisc === "limit" ? 1 : S.reg.staffDisc === "no" ? 2 : 0,
    pay_fee_rates: { card: cardFeePctOf(S), emoney: 0, other: 0 }, // ★2026-11-13（相談役 B）: 確認の画面と同じ値
    pay_discount_rates: { cash: cashRateOf(S), card: 0, other: 0 } /* ★2026-11-13 夜（相談役■2 d） */, pay_discount_base: S.cashBase,
  };
  { const ob = okuriBaseOf(S); if (ob !== null) patch.okuri_base_amount = ob; } // ★2026-11-16（■6-1）: 定額の店は聞いた額だけ（聞いていない 1000 を書かない）・空は先へ進めない（v5Checks／固定バー）
  // ★M-143（2026-11-10）: duty_gate は送らない＝裁定472 で例外が廃止（店設定の duty_gate は読まれない）
  if (mig0191On()) {   // ★0191 ★1: 店設定 +5 キー（白名単＝set_store_profile）
    patch.kind_back_rate = { hon: pct100(S.kindRate.hon), jonai: pct100(S.kindRate.jo), free: pct100(S.kindRate.free) };
    // ★決め 8（#182・Agoora 2026-11-28）: 源泉区分の既定（withholding_default_cast／staff）は送らない＝新しい店に鍵を書かない（どこも読まない設定・今ある店の値は消さない）。S.payroll.whtCast／whtStaff は古い下書きに残るだけ（読まない）
    patch.cash_float_default = cashFloatOf(S); // ★2026-11-13 夜（相談役■2 d）
    // ★裁定334（2026-11-12）: 締め日は月末固定＝settlement_close_day は送らない
  }
  // ★0201（裁定474・setup_gap §3）: 「条件に合わないとき」の写し先は判定（punch_enforce）＝予定外の打刻（punch_require_shift）ではなかった（旧版の取り違え）。
  //   ハードは判定方法に必要な値（店の位置か Wi-Fi）が揃わないと保存できない（相談役 11/11 ■3d）＝初期設定では位置も Wi-Fi も決めない＝ここはソフトで保存し、ハードは店舗設定 › 打刻の設定で値を入れてから切り替える（画面に 1 行）。
  if (S.punch.how === "any" || S.punch.how === "self_only") patch.punch_enforce = false;
  if (mig0197On()) patch.punch_mode = S.punch.how === "store" ? "store" : "punch";   // ★便 E（0197 用＝裁定455 の 1・4）: 3 択目＝punch_mode（白名単は 0197）。'store' のとき punch_methods は無視される
  if (S.seats.vip > 0 && S.svcVip !== S.svc) patch.service_rate_by_seat = { VIP: svcVipOf(S) }; // ★2026-11-13 夜（相談役■2 d）
  if (S.payroll.okuriMode === "fixed") patch.okuri_flat_tiers = [{ code: "near", name: "近距離", amount: S.payroll.okuriTiers[0] }, { code: "mid", name: "中距離", amount: S.payroll.okuriTiers[1] }, { code: "far", name: "遠距離", amount: S.payroll.okuriTiers[2] }];
  if (ctx.lockedType) delete patch.biz_type; // ★2026-11-21 夜（3）: 業態が入っている初回の店は biz_type を書かない（上書きしない）
  if (ctx.setupDone === true) delete patch.mid_pay; // ★2026-11-28（仮 0250 に付ける直し・案 A）: 済んだ店のやり直しは途中払い（mid_pay）を書かない＝今の値のまま（保存済みの「なし」が、触っていない問いの既定の「前払」に戻らない＝0250 の後は止めた前払がまた出せてしまう）。新しい店（setupDone が false・渡さない ctx）は今までどおり書く。変えるのは 店舗設定 › 給与 ›「途中払い」だけ
  if (S.type === "host") { patch.sales_basis = "subtotal"; patch.sales_back_default_off = true; } // ★2026-11-21 夜（3）: VESPER の店の鍵（売上の基準＝小計・既定の売上歩合は止める＝自由設計のバックで払う）
  push({ key: "settings", group: "settings", label: "店舗設定（業態・使う制度・会計・シフト・打刻・店の端末）", rpc: "set_store_profile", args: { p_store_id: s, p_patch: patch } });
  push({ key: "okuri_mode", group: "settings", label: `送りの方式（${({ fixed: "定額を給与から引く", actual: "立替を給与から引く", store: "店負担", none: "送りなし" } as const)[S.payroll.okuriMode]}）`, rpc: "set_store_okuri_mode", args: { p_store_id: s, p_mode: OKURI_MODE_OF[S.payroll.okuriMode] } });
  push({ key: "receivable", group: "settings", label: `売掛（${S.reg.uri ? "使う" : "使わない"}）`, rpc: "set_store_receivable_policy", args: { p_store_id: s, p_policy: S.reg.uri ? "customer_only" : "disabled" } });
  if (S.pay.norma) push({ key: "norm_axes", group: "settings", label: "ノルマの軸", rpc: "set_store_norm_axes", args: { p_store_id: s, p_axes: { days: S.normaAxes.days, dohan: S.normaAxes.dohan, sales: S.normaAxes.sales, shimei: S.normaAxes.hon } } });
  // 税設定（端数・表示・インボイス）＝7 引数全値明示
  const reg = /^T[0-9]{13}$/.test(S.receipt.tno.trim()) ? S.receipt.tno.trim() : null;
  push({ key: "tax_config", group: "settings", label: `税設定（端数 ${({ floor: "切り捨て", round: "四捨五入", ceil: "切り上げ" } as const)[S.round]}・${S.tax === "in" ? "税込表示" : "税別表示"}・インボイス ${reg ? "登録" : "未登録"}）`, rpc: "set_store_tax_config",
    args: { p_store_id: s, p_business_tax_status: ctx.current.tax.business_tax_status, p_price_display: S.tax === "in" ? "tax_included" : "tax_excluded", p_invoice_status: reg ? "registered" : "unregistered", p_invoice_reg_no: reg, p_tax_rounding: S.round, p_card_surcharge_rate: ctx.current.tax.card_surcharge_rate } });
  push({ key: "receipt", group: "settings", label: "領収書（発行者名・登録番号・但し書き・住所）", rpc: "set_store_invoice_profile", args: { p_store_id: s, p_legal_name: (S.receipt.name || S.shop.name).trim(), p_trade_name: S.shop.name.trim(), p_receipt_default_desc: S.receipt.tadashi.trim() } });
  push({ key: "receipt2", group: "settings", label: "店舗情報（住所・登録番号＝領収書の表記）", rpc: "set_store_receipt_profile", args: { p_store_id: s, p_address: S.shop.addr.trim(), p_tel: ctx.current.receipt.tel, p_reg_no: reg ?? ctx.current.receipt.reg_no, p_footer: ctx.current.receipt.footer } });
  // マイページ
  const mine: MineSettings = { ...ctx.current.mine, payslip_visibility: PAYSLIP_OF[S.payroll.mypage], ranking: S.mine.rank, ranking_show_others: S.mine.rank && S.mine.rankOthers === "top", drink_claim: S.mine.drink, punch_correction_request: S.mine.fix, reservation_request: S.mine.resv, shift_request_mode: S.shift.mode === "want" ? "shift" : S.shift.mode === "store" && mig0191On() ? "store" : "off_only" };   // ★0191 ★4: 「店が決める」＝'store'
  // ★裁定589-e・590 Q1（12/7 夜・R2a）: 休みの希望の締切の日数（STEP 7 の欄）＝同じ set_store_mine_settings に差分の鍵だけ足す（時刻は今の値のまま＝既定 21:00・店舗設定で変える）。店が決める店は希望を集めない＝送らない
  const wishOffCur: WishOffDeadline = ctx.current.wishOff ?? WISH_OFF_DEADLINE_DEFAULT;
  const wp = S.shift.mode === "store" ? {} : wishOffDeadlinePatchOf(wishOffCur, { days: intIn(S.shift.due, 0, WISH_OFF_DEADLINE_DAYS_MAX), hm: wishOffCur.hm });
  const mp = { ...mineSettingsPatchOf(ctx.current.mine, mine), ...wp };
  if (Object.keys(mp).length) push({ key: "mine", group: "settings", label: `キャストのマイページ（${Object.keys(mp).length} 項目）`, rpc: "set_store_mine_settings", args: { p_store_id: s, p_settings: mp } });
  // 2) 営業時間 7 曜日＋切替
  const close30 = (() => { const o = mins(S.shop.open), c = mins(S.shop.close); return c <= o ? `${String(Math.floor(c / 60) + 24).padStart(2, "0")}:${String(c % 60).padStart(2, "0")}` : S.shop.close; })();
  for (let dow = 0; dow <= 6; dow++) { const closed = S.shop.holidays.includes(WD[dow]);
    push({ key: `hours_${dow}`, group: "hours", label: closed ? `営業時間（${WD[dow]}）定休日` : `営業時間（${WD[dow]}）${S.shop.open}〜${close30}`, rpc: "set_store_business_hours", args: { p_store_id: s, p_dow: dow, p_is_closed: closed, p_open_hm: closed ? null : S.shop.open, p_close_hm: closed ? null : close30 } }); }
  push({ key: "cutoff", group: "hours", label: `営業日の切替時刻 ${S.shop.cut}`, rpc: "set_store_biz_cutoff", args: { p_store_id: s, p_hm: S.shop.cut } });
  // 3) 席（既存 0 のときだけ）
  seatNames(S.seats).forEach(([name, v], i) => push({ key: `seat_${i}`, group: "seats", label: `席 ${name}`, rpc: "set_seat", guard: "seats_empty", guardName: name /* ★SETUPPW 版 4 */, args: { p_id: null, p_store_id: s, p_name: name, p_kind: v === "vip" ? "VIP" : i < S.seats.counter ? "カウンター" : "卓", p_sort_order: i + 1, p_is_active: true } }));
  // 4) 料金
  const r0 = S.rules[0];
  push({ key: "pricing", group: "pricing", label: "指名料・同伴料・サービス料・カード手数料", rpc: "set_store_pricing", args: { p_store_id: s, p_hon_fee: S.fees.hon, p_jonai_fee: S.fees.jo, p_dohan_fee: S.fees.dohan, p_service_rate: Math.round(S.svc), p_card_tax_rate: cardFeePctOf(S) /* ★2026-11-13（相談役 B） */, p_round_unit: v5RoundUnitOf(S, ctx), p_round_mode: v5RoundModeOf(S, ctx) } }); // ★裁定443 1-① ★便 A M-71: 新しい店だけ v5 ③ の端数（単位・丸め方）
  if (r0) { const e0 = r0.ext.find((e) => e[2]) ?? r0.ext[0];
    push({ key: "time_pricing", group: "pricing", label: `${r0.min ? `セット ${r0.min}分 ¥${r0.set}` : `チャージ ¥${r0.set}`}・延長 ${e0 ? `${e0[0]}分 ¥${e0[1]}` : "なし"}`, rpc: "set_store_time_pricing", args: { p_store_id: s, p_set_min: r0.min || 60, p_set_fee: r0.set, p_ext_min: e0 ? e0[0] : 30, p_ext_fee: e0 ? e0[1] : 0, p_time_mode: v5TimeModeOf(S, ctx), p_time_per: ctx.current.time_per } }); } // ★便 A M-72: 延長の付け方（自動／手動）
  const ruleBase = (key: string, label: string, args: Record<string, unknown>) => push({ key, group: "pricing", label, rpc: "set_pricing_rule", guard: "rules_empty", args: { p_id: null, p_store_id: s, p_fee_kind: "set", p_seat_kind: null, p_dow_mask: null, p_time_from_min: null, p_time_to_min: null, p_rank_id: null, p_amount: 0, p_duration_min: null, p_priority: 100, p_is_active: true, p_name: label, p_tax_category: "taxable_10", p_category_id: null, p_billing_unit: null, p_is_default_ext: false, ...args } });
  const commonOf = (r: V5Rule, i: number) => { const allHours = r.from === S.shop.open && r.to === S.shop.close; const tf = allHours ? null : minOf(r.from), tt = allHours ? null : minOf(r.to); return { p_seat_kind: seatKind(r.seat), p_dow_mask: dowMask(r.days), p_time_from_min: tf, p_time_to_min: tt, p_priority: (i + 1) * 10 }; };
  S.rules.forEach((r, i) => ruleBase(`rule_${i}`, r.name, { ...commonOf(r, i), p_fee_kind: "set", p_amount: r.set, p_duration_min: r.min || null }));
  // 延長パターン＝店で 3 本まで（裁定385＝set_pricing_rule 'too many extension'）: パターン数の多いルールから順に詰め、既定は最初の 1 本。入り切らない分は「後で（マスタ › 料金）」
  //   ★0224（裁定508（提案））: mig0224On() の間は上限なし＝全部入れる。重なりを外す鍵は席種・曜日・時間帯・長さ（平日 60 と週末 60 は別のパターン＝今は「席種:長さ」で 2 本目を落としていた）
  const uncap = mig0224On();
  let extLeft = uncap ? Number.POSITIVE_INFINITY : 3; let extDropped = 0; let defSet = false; const extSeen = new Set<string>();
  S.rules.map((r, i) => ({ r, i })).sort((a, b) => b.r.ext.length - a.r.ext.length || a.i - b.i).forEach(({ r, i }) => {
    r.ext.forEach((e, j) => { const c = commonOf(r, i); const key = uncap ? `${seatKind(r.seat) ?? "all"}:${c.p_dow_mask ?? "all"}:${c.p_time_from_min ?? "-"}-${c.p_time_to_min ?? "-"}:${e[0]}` : `${seatKind(r.seat) ?? "all"}:${e[0]}`; if (extLeft <= 0 || extSeen.has(key)) { extDropped++; return; } extSeen.add(key); extLeft--; const isDef = !defSet && !!e[2]; if (isDef) defSet = true;
      ruleBase(`rule_${i}_ext_${j}`, `${r.name} 延長 ${e[0]}分`, { ...commonOf(r, i), p_fee_kind: "extension", p_amount: e[1], p_duration_min: e[0], p_is_default_ext: isDef }); });
  });
  if (extDropped > 0) deferred.push({ item: `延長パターン ${extDropped} 本`, note: uncap ? "同じ席種・曜日・時間帯・長さの重なり（直すなら 設定 › 料金・会計 で）" : "店で 3 本まで（残りは 設定 › 料金・会計 で）" });
  if (S.vip.on) { ruleBase("rule_vip", `VIP 料金（${S.vip.mode === "table" ? "卓ごと" : "人ごと"}）`, { p_fee_kind: "vip_charge", p_seat_kind: "VIP", p_amount: S.vip.amt, p_billing_unit: S.vip.mode === "person" ? "person" : "table" });
    push({ key: "rule_vip_timing", group: "pricing", label: `VIP 料金のタイミング（${S.vip.per === "set" ? "セットごと" : "入店時に 1 回"}）`, rpc: "set_pricing_rule_vip", useResult: { from: "rule_vip", as: "p_id" }, args: { p_vip_timing: S.vip.per === "set" ? "per_set" : "on_entry", p_vip_ext_amount: S.vip.per === "set" ? S.vip.ext : null } }); }
  // 5) 商品（既存 0 のときだけ）＋バックの上書き
  const items: { name: string; type: string; price: number; cost: null; category: string; back: { mode: "rate" | "unit4"; value: number | null; unit4: { hon: number; jonai: number; dohan: number; free: number } | null }; keep: boolean }[] = [];
  S.menu.forEach((c) => { if (!c.on) return; c.items.forEach((it) => { if (!it.on || !String(it.n).trim()) return;
    const b = +it.b || 0; const jo = it.byKind && it.bj !== null ? +it.bj : kindVal(it, S.kindRate.jo); const fr = it.byKind && it.bf !== null ? +it.bf : kindVal(it, S.kindRate.free);
    items.push({ name: it.n.trim(), type: productTypeOf(c.cat, it), price: itemYenOf(it.p), cost: null, /* ★2026-11-13 夜（相談役■2 d） */ category: c.cat,
      back: it.bt === "pct" ? { mode: "rate", value: intIn(b, 0, 100), unit4: null } : { mode: "unit4", value: null, unit4: { hon: itemYenOf(b), jonai: itemYenOf(jo), dohan: itemYenOf(b), free: itemYenOf(fr) } } /* ★2026-11-13 夜（相談役■2 d）: 欄は整数だけ（場内・フリーの円は kindVal が整数） */, keep: it.keep }); }); });
  if (items.length) { push({ key: "products_bulk", group: "products", label: `商品 ${items.length} 件`, rpc: "product_bulk_insert", guard: "products_empty", args: { p_store_id: s, p_items: items.map((x) => ({ name: x.name, type: x.type, price: x.price, cost: x.cost, category: x.category })) } });
    if (items.some((x) => x.back.mode === "rate" ? (x.back.value ?? 0) > 0 : (x.back.unit4?.hon ?? 0) > 0)) push({ key: "products_overrides", group: "overrides", label: `バックの上書き ${items.filter((x) => x.back.mode === "rate" ? (x.back.value ?? 0) > 0 : (x.back.unit4?.hon ?? 0) > 0).length} 件`, rpc: "set_product", argsOf: "product_overrides", guard: "products_empty" }); }
  // 6) 待遇プラン（基本・体験入店）
  const slideArr = (S.pay.slide === "sales" || S.pay.slide === "point") ? S.slideTiers.filter((t) => t[0] > 0).map((t) => ({ at: t[0], wage: t[1] })) : [];
  const planArgs = (name: string, base: number, withSlide: boolean) => ({ p_id: null, p_store_id: s, p_name: name, p_base: base, p_hon_back: S.back.hon, p_jonai_back: S.back.jo, p_dohan_back: S.back.dohan,
    p_sales_slide: withSlide && S.pay.slide === "sales" ? slideArr : [], p_point_slide: withSlide && S.pay.slide === "point" ? slideArr : [], p_is_active: true, p_hon_back_mode: "per_count", p_hon_back_rate: null, p_jonai_back_mode: "per_count", p_jonai_back_rate: null,
    p_dohan_back_mode: "per_count", p_dohan_back_rate: null, p_product_back_mode: "product_rule", p_product_back_rate: null, p_product_back_fixed: null, p_product_back_fixed_hon: null, p_product_back_fixed_jonai: null, p_product_back_fixed_free: null,
    p_slide_period: S.slidePeriod === "half" ? "half" : "monthly", p_slide_basis: "sales", /* ★SETUPPW 版 3（食い違い 416・12/10）: 判定基準は sales・hon_count・dohan_count・pay_rate だけ（0198:99 の bad slide_basis）＝前の "pt" は確定を必ず断られた。ポイントスライドは p_point_slide と p_pt_rules が持つ（編集の画面の既定 sales・template-plan.ts:393 と同じ） */ p_slide_rank_ids: [],
    p_norm_days_target: S.pay.norma && S.normaAxes.days ? S.normaGoal.days : null, p_norm_dohan_target: S.pay.norma && S.normaAxes.dohan ? S.normaGoal.dohan : null, p_norm_sales_target: S.pay.norma && S.normaAxes.sales ? S.normaGoal.sales : null, p_norm_shimei_target: S.pay.norma && S.normaAxes.hon ? S.normaGoal.hon : null,
    p_slide_apply: "next", p_slide_method: null, p_pt_rules: S.pay.slide === "point" ? { hon: S.pt.hon, jonai: S.pt.jo, dohan: S.pt.dohan, sales_yen_per_pt: S.pt.salesPer } : null });
  push({ key: "comp_0", group: "comp", label: `待遇プラン「基本プラン」時給 ¥${S.pay.base}`, rpc: "set_comp_plan", guard: "plans_empty", guardName: "基本プラン" /* ★SETUPPW 版 4 */, args: planArgs("基本プラン", S.pay.base, true) });
  // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 待遇プラン「体験入店」は作らない（裁定480 の 2＝廃止・テンプレからも外す）。体入の時給と日数は店の体入の設定（上の trial_wage・trial_guarantee_days）。今ある店の「体験入店」プランには触れない
  if (S.type === "host") { // ★2026-11-21 夜（3）: host_standard＝VESPER の「新人」（月の最低保証 160,000 円）と売上歩合の段（自由設計のバック 6 行＝小計の 40%＋段ごとに 5%）。新しい店（プラン 0）のときだけ
    push({ key: "comp_2", group: "comp", label: "待遇プラン「新人」（月の最低保証つき）", rpc: "set_comp_plan", guard: "plans_empty", guardName: "新人" /* ★SETUPPW 版 4 */, args: planArgs("新人", S.pay.base, false) });
    push({ key: "comp_2_guarantee", group: "comp", label: "「新人」の月の最低保証 ¥160,000", rpc: "set_comp_component", useResult: { from: "comp_2", as: "p_plan_id" }, args: { p_id: null, p_kind: "guarantee_min", p_mode: "amount", p_amount: 160000, p_rate: null, p_params: {}, p_priority: 100, p_is_active: true } });
    if (mig0202fOn()) {   // ★0202f（枝 night1122-host-core）: 売上歩合の段はプランの段の表（commission_tiers）＝基本プラン・体験入店・新人に同じ表（相談役 11/22 2:35 の答え 2）・自由設計のバックは作らない
      for (const from of ["comp_0", "comp_2"]) push({ key: `${from}_tiers`, group: "comp", label: `「${from === "comp_0" ? "基本プラン" : from === "comp_1" ? "体験入店" : "新人"}」の歩合の段の表（小計の 40〜65%・6 段）`, rpc: "comp_plan_ext_set", useResult: { from, as: "p_plan_id" }, args: { p_patch: { commission_tiers: HOST_COMMISSION_TIERS } } });
    } else HOST_SALES_BACKS.forEach((b, i) => push({ key: `custom_back_${i}`, group: "comp", label: `売上歩合「${b.name}」`, rpc: "set_custom_back_def", guard: "plans_empty", args: { p_id: null, p_store_id: s, p_name: b.name, p_basis: "sales", p_value: b.value, p_cond: b.cond, p_is_active: true } }));
  }
  // ★2026-11-17（相談役 2・Agoora「初期設定からいる」）: 報酬率スライドを選んだら、基本プランに報酬の軸（pay_rate）だけ保存する（comp_plan_ext_set・owner）。段は保存しない＝段を入れるまで計算は基本の時給
  if (S.pay.slide === "rate") push({ key: "comp_0_axis", group: "comp", label: "基本プランの報酬の軸＝報酬率（段はあとで待遇プランで）", rpc: "comp_plan_ext_set", useResult: { from: "comp_0", as: "p_plan_id" }, args: { p_patch: { reward_axis: "pay_rate" } } });
  if (S.pay.slide === "rate") deferred.push({ item: "報酬率スライドの段", note: RATE_SLIDE_TIERS_LATER });
  // 7) ノルマの減額（提案型＝set_penalty_config）
  if (S.pay.norma) { const P = S.normaPen; const flat = (k: keyof typeof P) => (P[k].m === "flat" ? P[k].a : 0), per = (k: keyof typeof P) => (P[k].m === "per" ? P[k].a : 0);
    push({ key: "penalty", group: "comp", label: "ノルマ未達の減額（提案型）", rpc: "set_penalty_config", args: { p_store_id: s, p_fine_absent: 10000, p_fine_late: 3000, p_hours_per_shift: 5, p_norm_on: true, p_norm_days_flat: S.normaAxes.days ? flat("days") : 0, p_norm_days_per: S.normaAxes.days ? per("days") : 0, p_norm_dohan_flat: S.normaAxes.dohan ? flat("dohan") : 0, p_norm_dohan_per: S.normaAxes.dohan ? per("dohan") : 0,
      p_late_grace_min: 10, p_early_grace_min: 30, p_over_grace_min: 90, p_norm_shimei_flat: S.normaAxes.hon ? flat("hon") : 0, p_norm_shimei_per: S.normaAxes.hon ? per("hon") : 0, p_norm_sales_flat: S.normaAxes.sales ? flat("sales") : 0, p_norm_sales_per: S.normaAxes.sales ? per("sales") : 0, p_norm_sales_unit: 10000 } }); }
  // 8) スタッフ（route＝staff/create→契約→権限→PIN）
  S.staff.forEach((st, i) => { if (!st.n.trim()) return; const k = `staff_${i}`;
    push({ key: k, group: "staff", label: `スタッフ ${st.n.trim()}（${st.role}・${st.perm === "manager" ? "店長" : "スタッフ"}）`, api: { url: "/api/staff/create", body: { name: st.n.trim(), storeId: s, role: st.perm, idemKey: ctx.staffIdemKeys[i] ?? "" }, resultKey: "membership_id" } });
    const pk = setupPayKindOf(st.kind, st.basis); // ★#102: 雇用形態に合わない組（前の下書き）は送らない＝初期設定を止めない
    if (pk) push({ key: `${k}_contract`, group: "staff", label: `${st.n.trim()} の働き方（${st.kind}・${setupPayBasisForKindOf(st.kind, st.basis)} ¥${st.amt}）`, rpc: "staff_contract_set", useResult: { from: k, as: "p_membership_id" }, args: { p_patch: { contract_kind: KIND_OF[st.kind] ?? "employee", pay_kind: pk, [payAmountKeyOf(pk)]: Math.max(0, Math.round(st.amt || 0)) } } });
    else deferred.push({ item: `${st.n.trim()} の働き方`, note: `雇用形態「${st.kind}」では給与の形「${st.basis}」を選べません。スタッフ管理の編集で働き方を登録してください` });
    if (st.perm === "staff") push({ key: `${k}_perms`, group: "staff", label: `${st.n.trim()} の権限（シフトを組める＝${st.shiftOk ? "ON" : "OFF"}）`, rpc: "set_staff_perms", useResult: { from: k, as: "p_membership_id" }, args: { p_can_register: false, p_can_crm: false, p_can_shift: st.shiftOk, p_can_view_backs: false, p_can_close: false, p_can_reopen: false } });
    push({ key: `${k}_pin`, group: "staff", label: `${st.n.trim()} の PIN`, rpc: "set_staff_pin", useResult: { from: k, as: "p_membership_id" }, args: { p_pin: (mig0191On() ? PIN_RE : /^\d{4}$/).test(st.pin) ? st.pin : genPin() } }); });   // ★0191 ★3: PIN 4〜6 桁
  // 9) シフト（曜日別必要人数）。★裁定589-d（12/7 夜・R2a）: 最初のシフト期間（shift_period_set）は外した＝期間を作る段が無い。締切の日数は上のマイページの設定（set_store_mine_settings）へ
  S.shift.need.forEach((n, dow) => { if (S.shop.holidays.includes(WD[dow]) || !(n > 0)) return; push({ key: `need_${dow}`, group: "shift", label: `必要人数（${WD[dow]}）${n} 人`, rpc: "set_staffing_need", args: { p_store_id: s, p_dow: dow, p_required: Math.round(n), p_from_min: 0, p_to_min: 1440 } }); });
  // 10) 店の端末（route）
  if (S.reg.kiosk && S.devReg) push({ key: "device", group: "reg", label: `店の端末「${S.devName}」を登録（端末アカウントの発行）`, api: { url: "/api/kiosk/provision", body: { action: "provision", storeId: s, label: S.devName, idemKey: ctx.deviceIdemKey, purpose: "register" }, resultKey: "device_id" } });
  // 11) 完了（setup_done）
  push({ key: "done", group: "done", label: "初期設定の完了", rpc: "set_store_profile", args: { p_store_id: s, p_patch: { setup_done: true, slide_apply: "next", settlement_presets: presetsWithAmountsOf(S.payroll.lateAmt, S.payroll.absentAmt) } } }); // ★便 D 裁定455-3
  // 器が無い項目（0191）
  if (!mig0191On() && (S.kindRate.hon !== 100 || S.kindRate.jo !== 50 || S.kindRate.free !== 30)) deferred.push({ item: "指名区分ごとの割合（店）", note: "店の割合＝0191（商品ごとの場内／フリーは円のとき保存済み）" });
  if (!mig0191On() && S.menu.some((c) => c.items.some((it) => it.bt === "pct" && it.byKind))) deferred.push({ item: "商品ごとの場内／フリーの率（%）", note: "0191（円の商品は保存済み）" });
  if (!mig0191On() && S.shift.mode === "store") deferred.push({ item: "シフトの集め方「店が決める」", note: "0191（いまは休み希望のみとして保存）" });
  if (!mig0191On()) deferred.push({ item: "釣銭準備金（締めの基準額）", note: "0191（いまは日報の締めで毎回入力）" });
  if (!mig0191On() && S.staff.some((st) => st.n.trim() && st.pin && !/^\d{4}$/.test(st.pin))) deferred.push({ item: "PIN 5〜6 桁", note: "0191（いまは 4 桁＝5〜6 桁は自動で 4 桁を振る）" });
  if (!S.mine.late || !S.mine.norma || !S.mine.bonus) deferred.push({ item: "マイページ（遅刻連絡・ノルマ進捗・出勤ボーナスの表示）", note: "0191（いまは常に出る）" });
  return { steps, deferred };
}

/** ★起票143: 契約区分の開始日＝今月の 1 日（JST・set_cast_employment は給与期の初日だけ受ける） */
export const monthStartJstOf = (now: Date): string => new Date(now.getTime() + 9 * 3600_000).toISOString().slice(0, 8) + "01";

/** 完了画面＝キャスト 1 人の登録計画（cast_create→区分→プラン→PIN→送り距離・招待は route） */
export function castPlanOf(c: V5Cast, storeId: string, planIds: { basic: string | null; trial: string | null }, okuriFixed: boolean, now: Date = new Date()): V5Step[] {
  const out: V5Step[] = []; const k = `cast_${c.g}`;
  if (c.st === "体入" || c.plan === "体験入店") return out; // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 体入の人はここで作らない（1 段も返さない＝黙って在籍にしない・画面が TRIAL_NOT_HERE を出す）
  out.push({ key: k, group: "cast", label: `キャスト ${c.g}`, rpc: "cast_create", args: { p_store_id: storeId, p_name: c.g, p_birthday: c.birthday || null, p_real_name: c.n?.trim() || null, p_kind: null /* ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 体入の区分はここから付けない */ } });
  out.push({ key: `${k}_emp`, group: "cast", label: `${c.g} の契約区分（${c.kind}）`, rpc: "set_cast_employment", useResult: { from: k, as: "p_cast_id" }, args: { p_employment: c.kind === "雇用" ? "雇用" : "委託", p_valid_from: monthStartJstOf(now) } }); // ★起票143（相談役 11/23 16:40 の ■1-a）: 今月の 1 日（JST）＝使い始めた最初の月を登録した契約区分で計算する（DB は給与期の初日だけ受ける＝今日だと 1 日以外は bad valid_from）
  const pid = planIds.basic; // ★324（裁定511-14 の残り・2026-11-27 Agoora の決め＝案 1）: 完了画面から作る人は基本プランだけ（planIds.trial は使わない）
  if (pid) out.push({ key: `${k}_plan`, group: "cast", label: `${c.g} の待遇プラン（基本プラン）`, rpc: "set_cast_plan", useResult: { from: k, as: "p_cast_id" }, args: { p_plan_id: pid, p_overrides: {} } });
  out.push({ key: `${k}_pin`, group: "cast", label: `${c.g} の PIN`, rpc: "set_cast_pin", useResult: { from: k, as: "p_cast_id" }, args: { p_pin: (mig0191On() ? PIN_RE : /^\d{4}$/).test(c.pin) ? c.pin : genPin() } });   // ★0191 ★3
  if (okuriFixed && c.dist) out.push({ key: `${k}_okuri`, group: "cast", label: `${c.g} の送りの距離区分`, rpc: "set_cast_okuri_tier", useResult: { from: k, as: "p_cast_id" }, args: { p_tier: DIST_CODE[c.dist] ?? "mid" } });
  return out;
}

// ── ④ 保存先の表（項目｜保存先｜あり／なし） ──
export type V5SaveMap = { step: number; item: string; dest: string; has: boolean };
export const V5_SAVE_MAP: readonly V5SaveMap[] = [
  { step: 1, item: "業態 5 種のテンプレ値", dest: "lib/nox/setup/v5.ts（V5_TPL／V5_MENU＝正本モックの写経・保存は各 STEP の RPC）", has: true },
  { step: 1, item: "店舗名・住所・営業時間・切替・定休日", dest: "set_store_profile{name}／set_store_receipt_profile{address}／set_store_business_hours×7（定休日＝is_closed）／set_store_biz_cutoff", has: true },
  { step: 2, item: "席・卓の一括作成と名前の頭", dest: "set_seat×N（kind 卓／カウンター／VIP・名前＝頭＋番号）・use_vip／use_counter", has: true },
  { step: 3, item: "料金ルール（時間帯・曜日・席種・延長パターン）", dest: "set_pricing_rule（set／extension・dow_mask・time_from/to・seat_kind・is_default_ext＝EXT）＋set_store_time_pricing（先頭行）", has: true },
  { step: 3, item: "サービス料 全席・VIP", dest: "set_store_pricing{service_rate}／settings service_rate_by_seat{VIP}（0181）", has: true },
  { step: 3, item: "VIP 料金（卓ごと／人ごと・セットごと／入店時）", dest: "set_pricing_rule vip_charge（billing_unit table／person）＋set_pricing_rule_vip（per_set／on_entry・延長 1 回あたり）", has: true },
  { step: 3, item: "指名・同伴料", dest: "set_store_pricing{hon_fee, jonai_fee, dohan_fee}", has: true },
  { step: 3, item: "金額の表示（税込／税別）", dest: "set_store_tax_config{price_display}" /* ★束 E-3 版 4: 合流（settings join_mode）は外した */, has: true },
  { step: 4, item: "メニュー一括（名前・値段・キープ可・バック 円／%）", dest: "product_bulk_insert＋set_product（unit4／rate）・キープ可＝type bottle", has: true },
  { step: 4, item: "指名区分ごとの商品バック（本指名の値＋店の割合）", dest: "商品ごと＝products.unit4_json{hon,jonai,free}（円のとき）／店の割合 3 列＝なし", has: mig0191On() },
  { step: 4, item: "商品ごとの個別 場内・フリー（%）", dest: "なし（products に率の区分別列が無い）", has: mig0191On() },
  { step: 5, item: "ドリンク本数バック ON／OFF", dest: "settings sys_drink_count_back（0175）", has: true },
  { step: 5, item: "時給・体入・体入日数", dest: "set_comp_plan「基本プラン」／settings trial_wage・trial_guarantee_days・trial_back（★c12: 体験入店が「ある」の時だけ）", has: true },
  { step: 5, item: "スライド 3 種（売上・ポイント・報酬率）", dest: "comp_plans.sales_slide／point_slide（＋pt_rules）／pay_rate_tiers（報酬率の段の写像は画面で）", has: true },
  { step: 5, item: "ノルマ 4 軸と減額（提案型）", dest: "set_store_norm_axes／set_comp_plan{norm_*_target}／set_penalty_config", has: true },
  { step: 5, item: "達成ボーナス（段の数え方）", dest: "settings sys_bonus／bonus_tier_mode", has: true },
  { step: 5, item: "売上の数え方", dest: "settings sales_split", has: true },
  { step: 5, item: "給与の期間・支払日", dest: "settings settlement_cycle／pay_day", has: true },
  { step: 5, item: "前払・日次精算", dest: "settings mid_pay／settlement_cycle=daily（0188＝settlement は daily の店だけ）", has: true },
  { step: 5, item: "送り 4 方式＋距離 3 段", dest: "set_store_okuri_mode／settings okuri_flat_tiers（0180）・okuri_base_amount", has: true },
  { step: 5, item: "マイページに出すもの", dest: "set_store_mine_settings（給与明細・ランキング・ドリンク申告・修正申請・予約申請）", has: true },
  { step: 5, item: "マイページ（遅刻連絡・ノルマ進捗・出勤ボーナスの表示）", dest: "なし（mine_settings にキーが無い＝常に出る）", has: false },
  { step: 6, item: "スタッフ（職種・権限・シフトを組める・雇用形態・給与・PIN）", dest: "/api/staff/create／staff_contract_set{contract_kind, pay_kind, 額}／set_staff_perms{can_shift}／set_staff_pin（4 桁）", has: true },
  { step: 6, item: "PIN 4〜6 桁", dest: "なし（set_staff_pin／set_cast_pin は 4 桁固定）", has: mig0191On() },
  { step: 7, item: "シフトの集め方（希望・休み希望）・休みの希望の締切・自動確定", dest: "mine_settings shift_request_mode・wish_off_deadline_days／settings shift_auto_confirm_hours", has: true }, // ★裁定589-d（R2a）: 最初の期間（shift_period_set）は外した
  { step: 7, item: "シフトの集め方「店が決める」", dest: "なし（shift_request_mode は 2 値）", has: mig0191On() },
  { step: 7, item: "曜日別必要人数", dest: "set_staffing_need（0189＝翌 24:00 まで）", has: true },
  { step: 7, item: "打刻の場所・条件に合わないとき・丸め", dest: "settings punch_methods／punch_require_shift／punch_round_unit・mode", has: true },
  { step: 7, item: "打刻の 3 択目「打刻しない（店が勤怠を付ける）」", dest: "settings_json punch_mode（0197）", has: mig0197On() },   // ★便 E（0197 用）
  { step: 8, item: "キオスク ON・キャストのレジ 3 段階・スタッフの割引 3 段階・売掛", dest: "settings kiosk_features／sys_cast_register（裁定420）／sys_staff_discount（裁定421）／set_store_receivable_policy", has: true },
  { step: 8, item: "店の端末の登録（端末アカウント発行）", dest: "/api/kiosk/provision（purpose register・初期 PW は完了画面で 1 回）", has: true },
  { step: 8, item: "釣銭準備金", dest: "なし（daily_report_close の p_cash_float＝毎回入力）", has: mig0191On() },
  { step: 8, item: "カード手数料・現金割引（0187）・丸め", dest: "set_store_pricing{card_tax_rate}／settings pay_fee_rates／pay_discount_rates・pay_discount_base／set_store_tax_config{tax_rounding}", has: true },
  { step: 8, item: "領収書（発行者・登録番号・但し書き）", dest: "set_store_invoice_profile／set_store_receipt_profile{reg_no}／set_store_tax_config{invoice_status}", has: true },
  { step: 9, item: "完了画面＝キャスト 1 人ずつ・CSV（10 列・PIN・送り距離・生年月日）・PIN 一覧印刷", dest: "cast_create（生年月日が必須＝18 歳判定）／set_cast_employment／set_cast_plan／set_cast_pin／set_cast_okuri_tier／招待＝/api/cast/invite（メール）", has: true },
  { step: 0, item: "入力の自動保存（org 単位の下書き・再開）", dest: "なし（localStorage＝店ごと・端末ごと。org 単位の表は 0191）", has: mig0191On() },
];
