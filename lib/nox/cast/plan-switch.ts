import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { mig0205On } from "@/lib/nox/rules-0175/flag"; // ★0205 v2
import { monthLastDayOf } from "@/lib/nox/month";
// ★裁定306-13（2026-09-25）: /casts 詳細「待遇・バック」の待遇プラン切替＝純関数（DB を知らない）。
//   候補＝店の有効な comp_plans・適用開始日の既定＝次の給与期の初日（給与期＝月）・過去日不可・確定済み（finalized／paid）の期は不可・
//   既存 RPC set_cast_plan(p_cast_id, p_plan_id, p_overrides, p_valid_from)＝上書き（overrides_json）はそのまま渡す＝維持。
export const NOTE_PLAN_SWITCH = "上書きは維持されます（個別の上書きは切替後もそのまま効きます）。";

// 適用開始日の既定＝次の給与期の初日は lib/nox/cast/pay-rule.ts の nextPeriodStartOf（0154 D6 と同じ月初）を使う（重複定義しない）

/** ★0205 v2（起票147 案 A）: 切替の日付の下限＝最後に確定した期（finalized／paid）の翌日。確定した回が無ければ null（下限なし＝開いた行の開始日より後なら DB が受ける）。
 *  runs＝店の確定した回（period＝YYYY-MM・period_end＝null なら月末＝set_cast_plan の period_bounds と同じ）。 */
export function planSwitchMinOf(runs: { period: string; period_end: string | null }[]): string | null {
  let last: string | null = null;
  for (const r of runs) {
    const end = r.period_end ?? monthLastDayOf(r.period); // 月末＝lib/nox/month（x13h の柵）
    if (last === null || end > last) last = end;
  }
  if (last === null) return null;
  const d = new Date(`${last}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
/** ★0274 の画面（裁定573-2＝裁定510 の月の形・B13 8／9）: 切替は月で選ぶ＝「YYYY 年 M 月分から」・送る日付は月の 1 日（日付の按分にしない）。純関数 */
export const ymAddOf = (ym: string, n: number): string => { const [y, m] = ym.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
export const planMonthLabelOf = (ym: string): string => `${Number(ym.slice(0, 4))} 年 ${Number(ym.slice(5, 7))} 月分から`;
export const planMonthFromOf = (ym: string): string => `${ym}-01`;
/** ★9（裁定588・案）: 割り当ての表の保存で送る p_valid_from＝選んだ月が今の割り当て（開いた行）の始まりと同じ月なら null（set_cast_plan の「その場で上書き」＝0205 v2 の今月以降に始まる行）・違う月なら月の 1 日（新しい行）。
 *  同じ月を送ると set_cast_plan が 'bad valid_from' で断る（開いた行の開始日以下）＝上書きだけを直したい時に道が無かった。 */
export const planValidFromArgOf = (validFrom: string, openFrom: string | null | undefined): string | null =>
  openFrom && openFrom.slice(0, 7) === validFrom.slice(0, 7) ? null : validFrom;
/** 選べる月の下限＝下限の日（planSwitchMinOf の返り＝最後に確定した期の翌日）を含む月（1 日でなければ次の月）・無ければ今月。上限＝今月＋12
 *  ★門 11（相談役 12/13 11:45）: 給与の確定が 1 件も無い店（minYmd が null）は、下限＝店を作った月（storeFromYm・今月より後にはしない）。渡さなければ今までどおり今月。
 *  確定がある店は今のまま（確定していない一番古い月）。 */
export function planMonthRangeOf(todayYmd: string, minYmd: string | null | undefined, storeFromYm?: string | null): { min: string; max: string } {
  const cur = todayYmd.slice(0, 7);
  const m = minYmd ? (minYmd.slice(8, 10) === "01" ? minYmd.slice(0, 7) : ymAddOf(minYmd.slice(0, 7), 1)) : (storeFromYm && /^\d{4}-\d{2}$/.test(storeFromYm) && storeFromYm < cur ? storeFromYm : cur);
  return { min: m, max: ymAddOf(cur, 12) };
}
/** ★門 12（相談役 12/13 13:00）: キャストごとの下の端＝店の端（planMonthRangeOf の min）と今の割当（開いた行）の始まりの月の後の方。
 *  同じ月は選べる（set_cast_plan の「その場で上書き」）・開いた行より前の月はサーバが 'bad valid_from' で断る（サーバの決まりは変えない）。割当が無い人は店の端のまま。上の端は越えない。純関数 */
export function planMonthRangeForCastOf(range: { min: string; max: string }, openFrom: string | null | undefined): { min: string; max: string } {
  if (!openFrom || !/^\d{4}-\d{2}/.test(openFrom)) return range;
  const o = openFrom.slice(0, 7);
  return { min: o > range.min ? (o > range.max ? range.max : o) : range.min, max: range.max };
}
/** ★門 11: 店を作った月（stores.created_at を日本の時刻で読んだ 'YYYY-MM'）。読めなければ null */
export const storeFromYmOf = (createdAt: string | null | undefined): string | null => {
  if (!createdAt) return null;
  const t = Date.parse(createdAt);
  return Number.isNaN(t) ? null : new Date(t + 9 * 3600e3).toISOString().slice(0, 7);
};
/** 既定の月＝翌月（2 つの入口をそろえる）。開いた行が翌月以降に始まる（予約してある）人は、その次の月。下限・上限の中に寄せる */
export function planMonthDefaultOf(todayYmd: string, openFrom: string | null | undefined, range: { min: string; max: string }): string {
  let ym = ymAddOf(todayYmd.slice(0, 7), 1);
  if (openFrom && openFrom.slice(0, 7) >= ym) ym = ymAddOf(openFrom.slice(0, 7), 1);
  if (ym < range.min) ym = range.min;
  if (ym > range.max) ym = range.max;
  return ym;
}
/** ★0205 v2: 営業日（YYYY-MM-DD）の月の見出し＝「2026 年 11 月」（日付なしで保存したときに効く月） */
export const bizMonthLabelOf = (bizDate: string): string => `${Number(bizDate.slice(0, 4))} 年 ${Number(bizDate.slice(5, 7))} 月`;
/** ★0205 v2（相談役 11/24 4:10 の ■3）: 日付なしで保存したときに効き始める日＝set_cast_plan 版 2 と同じ決まり。
 *  月の 1 日＝営業日の月の 1 日。開いた行がそれ以降に始まる（プランの変更を予約してある人）＝その行の開始日（その場で上書き）。
 *  それより前＝月の 1 日（前の月の末日で閉じる）。開いた行が無い＝月の 1 日（閉じた行が月にかかるときはその翌日）。 */
export function dateLessFromOf(bizTodayYmd: string, openFrom: string | null | undefined, lastClosedTo?: string | null): string {
  const month1 = `${bizTodayYmd.slice(0, 7)}-01`;
  if (openFrom) return openFrom >= month1 ? openFrom : month1;
  if (lastClosedTo) { const d = new Date(`${lastClosedTo}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); const n = d.toISOString().slice(0, 10); return n > month1 ? n : month1; }
  return month1;
}
/** ★0205 v2: 効く月の文＝今月なら「今月（2026 年 11 月）分から」・先の月なら「2026 年 12 月分から」 */
export function dateLessLabelOf(bizTodayYmd: string, openFrom: string | null | undefined, lastClosedTo?: string | null): string {
  const from = dateLessFromOf(bizTodayYmd, openFrom, lastClosedTo);
  return from.slice(0, 7) === bizTodayYmd.slice(0, 7) ? `今月（${bizMonthLabelOf(from)}）分から` : `${bizMonthLabelOf(from)}分から`;
}

/** 送信前の検査（二層目は RPC）: プラン必須・日付形・過去日不可・確定済みの期は不可（runStatus＝その月の payroll_runs.status・無ければ null）。
 *  ★0205 v2: minFrom を渡したとき（旗 mig0205On）は「今日より前」でなく「最後に確定した期の翌日より前」を断る（null＝下限なし）。 */
export function planSwitchValidate(input: { planId: string | null | undefined; from: string; today: string; runStatus: string | null; minFrom?: string | null }): string | null {
  if (!input.planId) return "待遇プランを選んでください";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from)) return "適用開始日が正しくありません（YYYY-MM-DD）";
  if (input.minFrom !== undefined) {
    if (input.minFrom !== null && input.from < input.minFrom) return `確定済みの給与期には適用できません（${input.minFrom} 以降を指定してください）`;
  } else if (input.from < input.today) return "過去の日付には適用できません（今日以降を指定してください）";
  if (input.runStatus === "finalized" || input.runStatus === "paid") return "確定済みの給与期には適用できません（次の期の初日を指定してください）";
  return null;
}

/** RPC（set_cast_plan）のエラー語の和文化（裁定281 の型・握り潰さない） */
export function planSwitchErrJa(msg: string | null | undefined): string {
  const m = msg ?? "";
  if (m.includes("period finalized")) return "確定済みの給与期には適用できません（確定した期の次の日以降を指定してください）"; // ★0205 v2: set_cast_plan の新しい語（今の DB は出さない）
  if (m.includes("bad valid_from")) return mig0205On() ? "適用開始日は、現在の割当の開始日より後にしてください" : "適用開始日は今日以降で、現在の割当の開始日より後にしてください";
  if (m.includes("plan inactive")) return "そのプランは無効です（「設定」の画面で有効にしてください）";
  if (m.includes("bad pay_rule for employment")) return "契約区分と報酬型の組み合わせが合いません";
  if (m.includes("bad overrides")) return "個別の上書きに不正な値があります（「設定」の画面で確認してください）";
  if (m.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「ご契約の状態により変更できません」＝辞書 lib/nox/errors の字へ */;
  if (m.includes("forbidden")) return "権限がありません（owner／manager 自店のみ）";
  return errJa(m || "unknown"); // ★裁定467（M-126）
}

/** ★0316（食い違い 9・相談役 12/13 00:20 の字）: 給与を確定した月は選べない＝選ぶ欄の ◀ を押せない形にして出す訳の字 */
/** ★門 12（相談役 12/13 13:10 の決めの字）: 選べる月の注＝キャストの詳細とマスタの割り当てで同じ字 */
export const PLAN_MONTH_RANGE_NOTE_JA = "給与を確定した月と、今のプランが始まった月より前は選べません。";
export const PLAN_MONTH_LOCKED_JA = "この月は給与を確定済みのため選べません";
/** 確定した期で選べない月の境＝下限の日（planSwitchMinOf の返り＝最後に確定した期の翌日）を含む月（1 日でなければ次の月）。確定した回が無ければ null（確定の柵なし）。
 *  月 2 回払いで前半だけ確定した月＝翌日が 16 日＝次の月から（その月は選べない側）＝set_cast_plan の 'period finalized'（月の 1 日≦最後の確定の末日）と同じ線 */
export function planLockedMinMonthOf(minYmd: string | null | undefined): string | null {
  if (!minYmd) return null;
  return minYmd.slice(8, 10) === "01" ? minYmd.slice(0, 7) : ymAddOf(minYmd.slice(0, 7), 1);
}
/** 入口（報酬型の保存・体入・本採用）の月＝ym の月。確定済みなら次の未確定の月（bumped＝送った）。送る日付は `${ym}-01`（月の途中の日で書かない） */
export function planEntryMonthOf(ym: string, minYmd: string | null | undefined): { ym: string; from: string; bumped: boolean } {
  const lock = planLockedMinMonthOf(minYmd);
  const out = lock && ym < lock ? lock : ym;
  return { ym: out, from: `${out}-01`, bumped: out !== ym };
}
/** 送った時の字＝「2026 年 12 月は給与を確定済みのため、2027 年 1 月分から適用します」 */
export const planEntryBumpedJaOf = (askedYm: string, ym: string): string =>
  `${Number(askedYm.slice(0, 4))} 年 ${Number(askedYm.slice(5, 7))} 月は給与を確定済みのため、${planMonthLabelOf(ym).replace("分から", "分から適用します")}`;

/** その店の行だけ（経営者は会社の全部の店のプランとランクを読めるので、選ばせる候補は人の店で絞る） */
export const ofStoreRows = <T extends { store_id: string }>(rows: T[], storeId: string): T[] => rows.filter((r) => r.store_id === storeId);
