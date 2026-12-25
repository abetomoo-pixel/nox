// ★シフトの便 2（相談役 12/18 20:55 の 2・形の正＝S2/参考_シフトv5_Agoora_1218/ の v6・夜に作る順 A〜G）: シフト作成「人から」の表の純関数（DB を知らない）。
//   A 期間（今月・来月・今日から 2 週間・前半・後半・任意）と 1 週ずつの表示／B 表の字と色／C 押すとすぐ × と 5 秒の戻す帯の対象／
//   F 入れた数・足りない日（今日から）／G 右端＝月の出勤の日数とノルマ／未提出の赤（出している週を含む募集の期間で数える・期間が無い週は出さない）。
//   画面は app/(manage)/shift/plan-board.tsx。マスの状態は plan.ts の planCellOf のまま（本人の確認待ち proposed は表では「下書き」と出す＝DB は触らない）。
import type { PlaceState, PlanCell } from "@/lib/nox/shift/plan";
import { monthLastDayOf } from "@/lib/nox/month";
import { fitWordOf } from "@/lib/nox/shift/fit-word";

export const ymdAdd = (ymd: string, n: number): string => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const dowOf = (ymd: string): number => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
export const monthFirstOf = (ymd: string): string => `${ymd.slice(0, 7)}-01`;
export const monthLastOf = (ymd: string): string => monthLastDayOf(ymd.slice(0, 7)); // 末日は lib/nox/month に寄せる（x13h）
export const mondayOf = (ymd: string): string => ymdAdd(ymd, -((dowOf(ymd) + 6) % 7));

// ═══ A 期間 ═══
export type PlanPeriod = { from: string; to: string };
export type PlanPreset = "this_month" | "next_month" | "two_weeks";
export const PLAN_PRESET_WORD: Readonly<Record<PlanPreset, string>> = { this_month: "今月", next_month: "来月", two_weeks: "今日から 2 週間" };
/** 期間の既定＝今月（相談役 20:55 の決め） */
export const planDefaultPeriodOf = (bizToday: string): PlanPeriod => ({ from: monthFirstOf(bizToday), to: monthLastOf(bizToday) });
export function planPresetOf(kind: PlanPreset, bizToday: string): PlanPeriod {
  if (kind === "this_month") return planDefaultPeriodOf(bizToday);
  if (kind === "next_month") { const n = ymdAdd(monthLastOf(bizToday), 1); return { from: n, to: monthLastOf(n) }; }
  return { from: bizToday, to: ymdAdd(bizToday, 13) };
}
/** 前半（1〜15 日）・後半（16 日〜末日）＝開始日の月で */
export function planHalfOf(half: 0 | 1, base: string): PlanPeriod {
  const f = monthFirstOf(base);
  return half === 0 ? { from: f, to: ymdAdd(f, 14) } : { from: ymdAdd(f, 15), to: monthLastOf(base) };
}
/** 窓「作成期間を選ぶ」の近道の字（どの幅でも 1 行） */
export const PLAN_HALF_WORD: readonly [string, string] = ["前半 1〜15日", "後半 16〜末日"];
// ★シフト作成の小さい便（相談役 12/25 16:40・16:50）: 近道 5 つの選んだ形。押した近道が今の日付と同じならそれ・違えば日付から探す（前半・後半は開始日の月で）・どれとも違えば null＝塗らない
export type PlanShortcut = PlanPreset | "half0" | "half1";
const samePeriod = (a: PlanPeriod, b: PlanPeriod): boolean => a.from === b.from && a.to === b.to;
export function planShortcutOf(p: PlanPeriod, bizToday: string, pressed: PlanShortcut | null = null): PlanShortcut | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(p.from) || !/^\d{4}-\d{2}-\d{2}$/.test(p.to)) return null;
  const of = (k: PlanShortcut): PlanPeriod => (k === "half0" ? planHalfOf(0, p.from) : k === "half1" ? planHalfOf(1, p.from) : planPresetOf(k, bizToday));
  if (pressed && samePeriod(of(pressed), p)) return pressed;
  return (["this_month", "next_month", "half0", "half1", "two_weeks"] as const).find((k) => samePeriod(of(k), p)) ?? null;
}
// ★同（Agoora 12/25 の決め「あ」）: 月カレンダーの月をめくると、作成期間もその月に替わる。月まるごと → その月まるごと／前半 → 前半／後半 → 後半／ほか（2 週間・手の日付）＝その月の日を含むなら替えない・含まないなら月まるごと。
//   何度当てても同じ答え（期間を替えて月を合わせた後に、もう一度当たっても動かない）
export function planPeriodForMonthOf(p: PlanPeriod, ym: string): PlanPeriod {
  const first = `${ym}-01`, whole = { from: first, to: monthLastOf(first) };
  if (samePeriod(p, { from: monthFirstOf(p.from), to: monthLastOf(p.from) })) return whole;
  if (samePeriod(p, planHalfOf(0, p.from))) return planHalfOf(0, first);
  if (samePeriod(p, planHalfOf(1, p.from))) return planHalfOf(1, first);
  return p.from <= whole.to && p.to >= first ? p : whole;
}
/** 見ている月から始める表示の日＝今日がその月で期間の中なら今日・ほかはその月の中で期間の初めの日 */
export function planAnchorForMonthOf(p: PlanPeriod, ym: string, bizToday: string): string {
  if (bizToday.slice(0, 7) === ym && bizToday >= p.from && bizToday <= p.to) return bizToday;
  return p.from > `${ym}-01` ? p.from : `${ym}-01`;
}
const YMD = /^\d{4}-\d{2}-\d{2}$/;
/** 期間の確かめ（null＝よい）。長すぎる期間（93 日より長い）は読む量が増えるので断る */
export function planPeriodErrOf(p: Partial<PlanPeriod>): string | null {
  if (!p.from || !p.to || !YMD.test(p.from) || !YMD.test(p.to)) return "開始日と終了日を入れてください。";
  if (p.from > p.to) return "終了日を開始日より後にしてください。";
  if (planDaysOf(p.from, p.to).length > 93) return "期間は 93 日までにしてください。";
  return null;
}
export function planDaysOf(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = ymdAdd(d, 1)) out.push(d);
  return out;
}
/** 開いた時の表示の日＝今日を含む週（今日が期間の外なら期間の初日） */
export const planAnchorOf = (p: PlanPeriod, bizToday: string): string => (bizToday >= p.from && bizToday <= p.to ? bizToday : p.from);
/** 前へ／次へ（1 週ずつ・期間の外へは出ない）。n=0＝今週（今日が期間の外なら動かない） */
export function planStepOf(anchor: string, n: -1 | 0 | 1, p: PlanPeriod, bizToday: string): string {
  if (n === 0) return bizToday >= p.from && bizToday <= p.to ? bizToday : anchor;
  const mon = mondayOf(anchor);
  const d = n < 0 ? ymdAdd(mon, -1) : ymdAdd(mon, 7);
  return d < p.from ? p.from : d > p.to ? p.to : d;
}
export const planCanStepOf = (anchor: string, n: -1 | 1, p: PlanPeriod): boolean => { const mon = mondayOf(anchor); return n < 0 ? mon > p.from : ymdAdd(mon, 6) < p.to; };
/** 読む範囲＝期間の週の頭〜週の終わり と 表示の月（右端の日数） の和 */
export function planLoadRangeOf(p: PlanPeriod, anchor: string): PlanPeriod {
  const a = mondayOf(p.from), b = ymdAdd(mondayOf(p.to), 6);
  const mf = monthFirstOf(anchor), ml = monthLastOf(anchor);
  return { from: a < mf ? a : mf, to: b > ml ? b : ml };
}
const md = (ymd: string): string => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
export const planPeriodTextOf = (p: PlanPeriod): string => `${p.from.slice(0, 4)}年 ${md(p.from)} 〜 ${md(p.to)}`;
/** 期間の帯の 2 行目（★12/19 14:02 の d）: 年は、年をまたぐ時だけ出す */
export const planPeriodShortOf = (p: PlanPeriod): string => (p.from.slice(0, 4) === p.to.slice(0, 4) ? `${md(p.from)} 〜 ${md(p.to)}` : `${p.from.slice(0, 4)}年 ${md(p.from)} 〜 ${p.to.slice(0, 4)}年 ${md(p.to)}`);
/** 〜767 の日の列（★相談役 12/22 夜の 8）: 箱の幅から名前の列を引いて 2 日ぶん（150 より広くはしない） */
export const PLAN_NAME_W390 = 104; // ★便 4 の 2: 「（ノルマ達成）」が入る幅（前 82）
export const PLAN_DAY_W390 = 150;
export const planDayW390Of = (boxW: number): number => Math.min(PLAN_DAY_W390, Math.floor((boxW - PLAN_NAME_W390) / 2));
/** 時刻を 2 行に分ける（「20:00〜」「25:00」） */
export const planTimeLinesOf = (time: string): [string, string] => { const i = time.indexOf("〜"); return i < 0 ? [time, ""] : [time.slice(0, i + 1), time.slice(i + 1)]; };
export const planWeekRangeTextOf = (days: readonly string[]): string => (days.length ? `${md(days[0])} 〜 ${md(days[days.length - 1])}` : "");
/** URL に残す鍵（?pf=&pt=）。★12/25: ?ym（見ている月）も在る時は、めくった時と同じ決まりで合わせる＝開き直しても、確定シフトでめくって戻っても、めくった時と同じ形 */
export function planPeriodFromSearchOf(search: string): PlanPeriod | null {
  const q = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const p = { from: q.get("pf") ?? "", to: q.get("pt") ?? "" };
  const ym = q.get("ym") ?? "", ymOk = /^\d{4}-(0[1-9]|1[0-2])$/.test(ym);
  if (!planPeriodErrOf(p)) return ymOk ? planPeriodForMonthOf(p, ym) : p;
  // ★シフトの便 3（相談役 12/21 夜の 3）: 給与から来る ?ym（期間の鍵が無い時だけ）＝その月を作成期間にして開く
  return ymOk ? { from: `${ym}-01`, to: monthLastOf(`${ym}-01`) } : null;
}

// ═══ B 表の字 ═══
/** 表のマスの字（v6）。本人の確認待ちは「本人の確認待ち」（12/19 の直し b・DB は触らない） */
export const PLACE_WORD6: Readonly<Record<PlaceState, string>> = {
  draft: "○ 下書き",
  fixed: "● 確定",
  excluded: "× 外した",
  ask: "相談",
  proposed: "確認待ち", // ★12/19 14:02 の b: マスの中は「確認待ち」（凡例は「本人の確認待ち」のまま）。 ★シフトの便 2 の直し b（相談役 12/19 12:16・夜の問い 1）: 下書きと出さない・色は下書きと同じ青・確定の N には入れない（前のまま）
  empty: "＋",
};
/** 表の色の組（v6 の 4 色・金は使わない） */
export type PlanTone = "final" | "planned" | "cut" | "ask" | "asked" | "rest" | "empty";
export function planToneOf(c: PlanCell): PlanTone {
  if (c.state === "fixed") return "final";
  if (c.state === "draft" || c.state === "proposed") return "planned";
  if (c.state === "excluded") return "cut";
  if (c.state === "ask") return "ask";
  if (c.wish?.kind === "off") return "rest";
  if (c.wish?.kind === "work") return "asked";
  return "empty";
}
/** 空きのマスの字（希望は時刻つき・休み希望は「休」） */
export const planEmptyWordOf = (c: PlanCell): string => (c.wish?.kind === "off" ? "休" : c.wish?.kind === "work" ? "希望" : "＋");
/** 上段「配置 / 必要」の 2 行目の札。★シフトの便 3（相談役 12/21 夜・Agoora の決め＝BANZEN にそろえる）: 前の字をやめ、
 *  同じ数＝緑「OK」・多い＝緑「多い +N」・少ない＝赤「不足 あと N」・だれも入っていない＝赤の枠の「未定」（fit-word.ts）。必要を決めていない日で人がいる日は空 */
export function planCountSubOf(have: number, need: number | null): { text: string; tone: "bad" | "ok" | "none" | "undecided" } {
  const f = fitWordOf(have, need);
  return { text: f.text, tone: f.kind === "short" ? "bad" : f.kind === "ok" || f.kind === "over" ? "ok" : f.kind === "undecided" ? "undecided" : "none" };
}
/** ★シフトの便 3: 「5 / 4」→「5/4」（休業の日は「—」＝マスは斜線） */
export const planCountTextOf = (have: number, need: number | null, closed: boolean): string => (closed ? "—" : need === null || need === 0 ? `${have}` : `${have}/${need}`);
/** ★シフトの便 3（相談役 12/21 夜の 1）: 日の頭「21（月）」 */
export const planDayHeadOf = (ymd: string): string => `${Number(ymd.slice(8, 10))}（${"日月火水木金土"[dowOf(ymd)]}）`;
/** ★便 3（相談役 12/21 夜の 9 の 2）: 390・430 の週の頭「12/21（月）〜27（日）」（月が替わる時は「12/28（月）〜1/3（日）」） */
export function planWeekRangeShortDowTextOf(days: readonly string[]): string {
  const a = days[0], b = days[days.length - 1]; if (!a || !b) return "";
  const dw = (d: string) => "日月火水木金土"[dowOf(d)];
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  return `${md(a)}（${dw(a)}）〜${a.slice(0, 7) === b.slice(0, 7) ? Number(b.slice(8, 10)) : md(b)}（${dw(b)}）`;
}
/** ★シフトの便 3: 週の頭「12/21（月）〜 12/27（日）」 */
export const planWeekRangeDowTextOf = (days: readonly string[]): string => (days.length ? `${md(days[0])}（${"日月火水木金土"[dowOf(days[0])]}）〜 ${md(days[days.length - 1])}（${"日月火水木金土"[dowOf(days[days.length - 1])]}）` : "");
/** ★シフトの便 3: 週の「配置／必要 28/32人」＝その週の期間の中で休業でない日の、入れた数と必要の和（必要を決めていない日は必要に足さない＝入れた数だけ足す） */
export function planWeekCountOf(days: readonly string[], inPeriod: (d: string) => boolean, countOf: (d: string) => { have: number; need: number | null; closed: boolean }): { have: number; need: number } {
  let have = 0, need = 0;
  for (const d of days) { if (!inPeriod(d)) continue; const k = countOf(d); if (k.closed) continue; have += k.have; need += k.need ?? 0; }
  return { have, need };
}
export const planWeekCountTextOf = (w: { have: number; need: number }): string => `${w.have}/${w.need}人`;
/** ★シフトの便 3: 週の予想人件費＝その週の期間の中で休業でない日の、日ごとの概算（今ある forecastDay の結果）の和。式は触らない */
export function planWeekLaborOf(days: readonly string[], ok: (d: string) => boolean, dayOf: (d: string) => { total: number; unknown: boolean } | null): { total: number; unknown: boolean } {
  let total = 0, unknown = false;
  for (const d of days) { if (!ok(d)) continue; const f = dayOf(d); if (!f) continue; total += f.total; if (f.unknown) unknown = true; }
  return { total, unknown };
}
/** ★シフトの便 3（相談役 12/21 夜の 1）: マスの左上の札（下書き＝青・確定＝緑＋✓・外した＝赤）。字の PLACE_WORD6 は時刻の窓で使うので残す */
export const PLAN_BADGE: Readonly<Record<PlaceState, string>> = { draft: "下書き", fixed: "✓ 確定", excluded: "外した", ask: "相談", proposed: "確認待ち", empty: "" };

// ═══ C 押す動き ═══
/** 押すとすぐ × にして 5 秒の戻す帯を出すのは、下書き（本人の確認待ち・相談を含む）だけ。確定は確かめの窓（V） */
export const planUndoableOf = (s: PlaceState): boolean => s === "draft" || s === "ask" || s === "proposed";
export const PLAN_UNDO_MS = 5000;
export const planUndoTextOf = (name: string, ymd: string): string => `${name} さんの ${md(ymd)} を外しました`;
/** 時刻を直すモードで窓を開けるマス（確定は今日から先だけ＝placeFixedEditableOf と同じ） */
export const planEditableInModeOf = (s: PlaceState, date: string, bizToday: string): boolean => s === "draft" || s === "ask" || s === "proposed" || (s === "fixed" && date >= bizToday);

// ═══ F 下の数 ═══
const ACTIVE: ReadonlySet<PlaceState> = new Set(["draft", "ask", "proposed", "fixed"]);
/** 入れた数（期間ぜんぶ＝下書き・相談・確認待ち・確定の枠） */
export const planPlacedCountOf = (cells: readonly PlanCell[], p: PlanPeriod): number => cells.filter((c) => c.date >= p.from && c.date <= p.to && ACTIVE.has(c.state)).length;
/** 足りない日（今日から・期間の中・必要を決めた日だけ） */
export function planShortDaysOf(p: PlanPeriod, bizToday: string, countOf: (d: string) => { have: number; need: number | null; closed: boolean }): { date: string; left: number }[] {
  const out: { date: string; left: number }[] = [];
  for (const d of planDaysOf(p.from > bizToday ? p.from : bizToday, p.to)) {
    const k = countOf(d);
    if (k.closed || k.need === null || k.need === 0) continue;
    if (k.have < k.need) out.push({ date: d, left: k.need - k.have });
  }
  return out;
}
/** 確定の確かめの窓の日ごとの下書き（期間ぜんぶ） */
export function planDraftsByDayOf(cells: readonly PlanCell[], p: PlanPeriod, confirmIds: ReadonlySet<string>): { date: string; castIds: string[] }[] {
  const by = new Map<string, string[]>();
  for (const c of cells) if (c.shiftId && confirmIds.has(c.shiftId) && c.date >= p.from && c.date <= p.to) (by.get(c.date) ?? by.set(c.date, []).get(c.date)!).push(c.castId);
  return [...by.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, castIds]) => ({ date, castIds }));
}
export const planConfirmOpenOf = (n: number): string => `下書き ${n} 枠を確認・確定`;
/** ★便 C の s（相談役 12/19 17:45・Agoora の決め）: 確定は週ごと。表示の週のうち期間の中の日（重ならない時は null） */
export function planWeekInPeriodOf(days: readonly string[], p: PlanPeriod): PlanPeriod | null {
  if (!days.length) return null;
  const from = days[0] > p.from ? days[0] : p.from, to = days[days.length - 1] < p.to ? days[days.length - 1] : p.to;
  return from <= to ? { from, to } : null;
}
export const planWeekConfirmOpenOf = (n: number): string => (n > 0 ? `この週の下書き ${n}枠を確定` : "この週に下書きはありません");
/** ★便 B の画面の便（相談役 12/21 夕の 5）: 月カレンダーで下書き 0 の時の帯の字（押せない形） */
/** ★便 B の画面の便（相談役 12/21 夕の a）: 希望の採用が duplicate（その人のその日にシフトがもうある＝下書き・確認待ち・確定のどれでも）で断られた時の字。前は英字のまま出ていた */
/** ★0358（相談役 12/21 夜の 2）: 採用（shift_wish_decide）が「外した」か「相談」の印のある日を断る字（mig の前は来ない＝害なし） */
export const WISH_MARKED_JA = "この日は『外した』か『相談』の印があります。シフト作成の表で直してから採用してください";
export const WISH_DUP_JA = "この日はもうシフトがあります（下書きか確定）。希望どおりにするには、シフト作成でその日の行の時間を直してください";
export const PLAN_ALL_NONE = "この期間に下書きはありません";
/** ★決め 1（Agoora 12/23 15:45）: 過ぎた日にだけ下書きが残る時（「下書きはありません」だと表と食い違う） */
export const PLAN_AHEAD_NONE = "今日から先の下書きはありません";
export const planAllConfirmOf = (p: PlanPeriod, m: number): string => `期間ぜんぶ（${md(p.from)} 〜 ${md(p.to)}）の下書き ${m} 枠を確定`;
/** ★便 4 の 1-6: 下のボタン（月カレンダーと時間帯別）＝1 行・日付は確かめの窓の中 */
export const planPeriodConfirmOpenOf = (m: number): string => `この期間の下書き ${m} 枠を確定`;
/** ★上の段の便（決め 6）: 見ている月と作成期間がずれた時＝ボタンに日付を出す */
export const planRangeConfirmOpenOf = (p: PlanPeriod, m: number): string => `${planPeriodShortOf(p)} の下書き ${m}枠を確定`;
/** 作成期間が、見ている月の外の日を含むか */
export const planPeriodOffMonthOf = (p: PlanPeriod, ym: string): boolean => p.from.slice(0, 7) !== ym || p.to.slice(0, 7) !== ym;
export const PLAN_CONFIRM_ALL_NOTE = "表示中の週のほかも含めて、期間の中の下書きを確定します。× はシフトなしのままです。";

// ═══ G 右端（月の出勤の日数とノルマ） ═══
/** その人のその月の出勤の日数（下書き・相談・確認待ち・確定の日） */
export function planMonthDaysOf(castId: string, cells: readonly PlanCell[], month: string): number {
  return new Set(cells.filter((c) => c.castId === castId && c.date.startsWith(month) && ACTIVE.has(c.state)).map((c) => c.date)).size;
}
/** ★便 C の v（相談役 12/21 昼・Agoora の決め）: 名前の下の「入れた日数／ノルマ」＝「15/21日」（足りない時は赤）・ノルマの無い人は「15日」 */
/** ★便 C の w（相談役 12/21 昼の足し・Agoora の決め）: 本人がその日に出勤の希望を出したか＝今ある希望の読み（出勤の希望・出した／採った／見送った のどれか＝確定の時に外した日の希望は見送りになるが、出ていた事は消さない）。取り下げた希望と休み希望は入れない */
export function planWishAskedOf(wishes: readonly { cast_id: string; date: string; status: string; kind?: string | null }[], castId: string, date: string): boolean {
  return wishes.some((w) => w.cast_id === castId && w.date === date && (w.kind ?? "work") !== "off" && (w.status === "pending" || w.status === "accepted" || w.status === "rejected"));
}
export const PLAN_WISH_MARK = "希望"; // ★相談役 12/21 午後（Agoora の決め）: 「希」→「希望」
export const PLAN_WISH_LEGEND = "希望＝本人の希望あり";
export function planNormShortOf(days: number, norm: number | null): { label: string; short: boolean } {
  if (norm === null || norm <= 0) return { label: `${days}日`, short: false };
  return { label: `${days}/${norm}日`, short: days < norm };
}
/** ★便 C の u（相談役 12/21 昼）: 時刻の窓のチェック「この週のほかの日の下書きも、同じ時刻にする」の相手＝その人の、出している週（期間の中・休業でない日）の、ほかの日の下書きだけ（確定・外した・相談・確認待ちは変えない）。変わる数は時刻が違う物だけ */
export function planSameWeekDraftsOf(cells: readonly PlanCell[], castId: string, date: string, days: readonly string[], ok: (d: string) => boolean): PlanCell[] {
  const wk = new Set(days);
  return cells.filter((c) => c.castId === castId && c.date !== date && wk.has(c.date) && ok(c.date) && c.state === "draft" && !!c.shiftId);
}
export const planSameWeekChangedOf = (targets: readonly PlanCell[], start: string, end: string): PlanCell[] => targets.filter((c) => c.start !== start || c.end !== end);
export function planNormTextOf(days: number, norm: number | null): { days: string; norm: string; sub: string; tone: "bad" | "ok" | "none" } {
  if (norm === null || norm <= 0) return { days: `${days} 日`, norm: "ノルマなし", sub: "", tone: "none" };
  return { days: `${days} 日`, norm: `ノルマ ${norm} 日`, sub: days >= norm ? "達成" : `あと ${norm - days} 日`, tone: days >= norm ? "ok" : "bad" };
}
/** 人ごとのその月のプラン（cast_plan の valid_from／valid_to）を選ぶ＝その月の末日（今日が月の中なら今日）に効いている行 */
export function planIdForMonthOf(rows: readonly { cast_id: string; plan_id: string; valid_from: string | null; valid_to: string | null }[], castId: string, at: string): string | null {
  const r = rows.filter((x) => x.cast_id === castId && (!x.valid_from || x.valid_from <= at) && (!x.valid_to || x.valid_to >= at)).sort((a, b) => ((a.valid_from ?? "") < (b.valid_from ?? "") ? 1 : -1))[0];
  return r?.plan_id ?? null;
}

// ═══ 未提出の赤 ═══
export type PlanSubmitState = "submitted" | "not" | "off_only" | null;
export type PlanPeriodRow = { start_date: string; end_date: string; status?: string | null };
/** 出している週を含む募集の期間（無ければ null＝未提出は出さない）。重なる期間が 2 つ以上なら週の頭を含む物 → 一番早い物 */
export function planWishPeriodOf(periods: readonly PlanPeriodRow[], weekDays: readonly string[]): PlanPeriodRow | null {
  const a = weekDays[0], b = weekDays[weekDays.length - 1];
  const hit = periods.filter((p) => p.start_date <= b && p.end_date >= a);
  if (!hit.length) return null;
  return hit.find((p) => p.start_date <= a && p.end_date >= a) ?? [...hit].sort((x, y) => (x.start_date < y.start_date ? -1 : 1))[0];
}
/** その人の提出（期間の中に取り下げでない希望が 1 つでもあれば提出・休み希望だけの人は「休みのみ」＝未提出に数えない） */
export function planSubmitOf(castId: string, period: PlanPeriodRow | null, wishDates: readonly { cast_id: string; date: string }[], offOnly: boolean): PlanSubmitState {
  if (!period) return null;
  const has = wishDates.some((w) => w.cast_id === castId && w.date >= period.start_date && w.date <= period.end_date);
  if (has) return "submitted";
  return offOnly ? "off_only" : "not";
}
export const PLAN_SUBMIT_WORD: Readonly<Record<Exclude<PlanSubmitState, null>, string>> = { submitted: "提出済み", not: "未提出", off_only: "休みのみ" };
/** ★便 C の r（相談役 12/19 17:45・Agoora の決め）: シフト作成の見方の切り替え（表＝v6 で足した物・前の入れ方 2 つは置き換えない） */
export type PlanEntryView = "table" | "band" | "cal"; // ★便 C の r の直し（相談役 12/21・Agoora の決め＝v5 の見本の分け方）: 人から（v6 の表）｜月カレンダー の 2 つ
export const PLAN_ENTRY_VIEWS: ReadonlyArray<readonly [PlanEntryView, string]> = [["cal", "月カレンダー"], ["table", "人から"], ["band", "時間帯別"]]; // ★上の段の便（相談役 12/23 午後・見本 NOX-calendar）: 並びを替えた・初めは月カレンダー
// // ★便 3 の残り（相談役 12/21 夜の 2 の 11・v7b）: 時間帯別を足した
/** ★時間帯別（v7b）: 開始の時刻で 3 つに分ける。0〜5 時の開始は夜の続き（22時以降）に入れる */
export type PlanBand = "pre21" | "h21" | "post22";
export const PLAN_BANDS: ReadonlyArray<readonly [PlanBand, string]> = [["pre21", "21時前"], ["h21", "21時台"], ["post22", "22時以降"]];
export function planBandOf(start: string | null | undefined): PlanBand | null {
  const m = /^(\d{1,2}):/.exec(start ?? ""); if (!m) return null;
  let h = Number(m[1]); if (h < 6) h += 24;
  return h < 21 ? "pre21" : h === 21 ? "h21" : "post22";
}
