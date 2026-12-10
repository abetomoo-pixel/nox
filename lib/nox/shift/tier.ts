// ★0292（旧 0221）（起票168・相談役 11/26 の便 M の M4・枝 shift-tier-1126・旗 MIG_0292_APPLIED の後ろ）: 出勤の時刻の段＝前の期の売上で、期が替わる営業日に段を自動で付け替える。
//   DB を知らない純関数。DB の側（shift_tier_apply／shift_tier_realign_rows）と同じ線を持つ：期のキー（半月の店は半月・ほかは月＝D5/D6）・
//   段の選び方（min_sales 以上の中でいちばん大きい段・実績なしは最下段＝D3）・入力の判定（0208 の rankShiftTimeOf と同じ時刻の線・2〜5 段・同じ額は断る・最下段は 0 円＝D1/D2）。
import { periodKeyOf, periodLabelOf, periodRangeOfKey, prevPeriodKeyOf } from "../payroll/slide";
import { rankShiftHmOf, rankShiftTimeOf } from "./rank-time";

export type TierCycle = "monthly" | "half";
/** 店の給与の期間（settings_json.settlement_cycle）→ 段の期の形。half だけ半月・週や日の店も月（D5） */
export const tierCycleOf = (settings: Record<string, unknown> | null | undefined): TierCycle => (settings?.settlement_cycle === "half" ? "half" : "monthly");
/** 営業日 'YYYY-MM-DD' → 期のキー（'2026-12'／'2026-12-H1'）＝DB の shift_tier_period_key_of と同じ */
export const tierPeriodKeyOf = (ymd: string, cycle: TierCycle): string => periodKeyOf(ymd, cycle);
/** 期のキー → 暦日の範囲（両端含む） */
export const tierPeriodRangeOf = (key: string): { start: string; end: string } => periodRangeOfKey(key);
/** 前の期のキー（月＝前月・H1＝前月の H2・H2＝同月の H1） */
export const tierPrevKeyOf = (key: string): string => prevPeriodKeyOf(key);
/** 次の期のキー */
export function tierNextKeyOf(key: string, cycle: TierCycle): string {
  const end = tierPeriodRangeOf(key).end;
  const d = new Date(Date.parse(`${end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return tierPeriodKeyOf(d, cycle);
}
/** 期の見出し（「12月」・「12月前半（1〜15日）」） */
export const tierPeriodLabelOf = (key: string): string => periodLabelOf(key);

export type TierRow = { id: string; name: string; min_sales: number; shift_start_min: number; shift_end_min: number; sort_order: number; is_active: boolean };
export type TierSource = "auto" | "no_record" | "manual";
export type TierAssignment = { cast_id: string; period_key: string; tier_id: string; prev_tier_id: string | null; sales: number | null; source: TierSource; reason: string | null };

export const TIER_MAX = 5;
export const TIER_MIN_USEFUL = 2;
export const TIER_NAME_MAX = 20;
export const TIER_SOURCE_LABEL: Record<TierSource, string> = { auto: "自動", no_record: "実績なし（最下段）", manual: "手で直した" };

/** 有効な段を額の小さい順に */
export const activeTiersOf = (rows: readonly TierRow[]): TierRow[] => rows.filter((r) => r.is_active).slice().sort((a, b) => a.min_sales - b.min_sales || a.sort_order - b.sort_order);
/** 最下段（0 円の段） */
export const baseTierOf = (rows: readonly TierRow[]): TierRow | null => activeTiersOf(rows)[0] ?? null;

/** 前の期の売上 → 段（min_sales 以下でいちばん大きい段）。null（前の期に売上の行が無い）は最下段（D3） */
export function tierForSales(rows: readonly TierRow[], sales: number | null): TierRow | null {
  const act = activeTiersOf(rows);
  if (act.length === 0) return null;
  if (sales === null) return act[0];
  let hit: TierRow | null = null;
  for (const t of act) if (t.min_sales <= sales) hit = t;
  return hit ?? act[0];
}

/** 前の段 → 新しい段の向き */
export type TierMove = "up" | "down" | "same" | "first";
export function tierMoveOf(prev: TierRow | null | undefined, next: TierRow | null | undefined): TierMove {
  if (!prev || !next) return "first";
  return next.min_sales > prev.min_sales ? "up" : next.min_sales < prev.min_sales ? "down" : "same";
}
export const TIER_MOVE_LABEL: Record<TierMove, string> = { up: "上がった", down: "下がった", same: "同じ", first: "初めて" };

/** 段の 1 行の入力（名前・いくら以上・開始・終了）→ RPC に渡す値（または日本語の理由）。最下段は 0 円で固定 */
export type TierInput = { name: string; minSales: string; start: string; end: string; isBase: boolean };
export type TierInputOut = { ok: true; name: string; minSales: number; start: number; end: number } | { ok: false; err: string };
export function tierInputOf(v: TierInput): TierInputOut {
  const name = v.name.trim();
  if (name.length < 1) return { ok: false, err: "段の名前を入れてください" };
  if (name.length > TIER_NAME_MAX) return { ok: false, err: `段の名前は ${TIER_NAME_MAX} 字までです` };
  let minSales = 0;
  if (!v.isBase) {
    const s = v.minSales.replace(/[,，円¥\s]/g, "");
    if (!/^\d+$/.test(s)) return { ok: false, err: "いくら以上かを円で入れてください" };
    minSales = Number(s);
    if (minSales < 1) return { ok: false, err: "いちばん下の段のほかは 1 円以上にしてください" };
    if (minSales > 100_000_000) return { ok: false, err: "1 億円までです" };
  }
  if (v.start.trim() === "" || v.end.trim() === "") return { ok: false, err: "出勤の時刻（開始と終了）を入れてください" };
  const t = rankShiftTimeOf({ start: v.start, end: v.end });
  if (!t.ok) return { ok: false, err: t.err };
  if (t.start === null || t.end === null) return { ok: false, err: "出勤の時刻（開始と終了）を入れてください" };
  return { ok: true, name, minSales, start: t.start, end: t.end };
}

/** 段の表の全体の気づき（保存の前に出す）。空＝問題なし */
export function tierTableIssuesOf(rows: readonly TierRow[]): string[] {
  const act = activeTiersOf(rows);
  const out: string[] = [];
  if (act.length === 0) return out;
  if (act.length > TIER_MAX) out.push(`段は ${TIER_MAX} つまでです`);
  if (act.length < TIER_MIN_USEFUL) out.push("段が 1 つだけです（2 段から付け替えが働きます）");
  if (!act.some((t) => t.min_sales === 0)) out.push("いちばん下の段（0 円以上）がありません");
  const seen = new Set<number>();
  for (const t of act) { if (seen.has(t.min_sales)) { out.push("同じ額の段があります"); break; } seen.add(t.min_sales); }
  return out;
}

/** 分 → 'HH:MM'（24 時以降は 25:00 の形） */
export const tierHmOf = (min: number): string => rankShiftHmOf(min);
/** 段の時刻の表示（「20:00〜翌01:00」） */
export function tierSpanLabelOf(t: Pick<TierRow, "shift_start_min" | "shift_end_min">): string {
  const e = t.shift_end_min;
  const endLabel = e >= 1440 ? `翌${tierHmOf(e - 1440)}` : tierHmOf(e);
  return `${tierHmOf(t.shift_start_min)}〜${endLabel}`;
}

/** シフトを作るときの初期値に使う段の時刻（日付ごと＝D9）。その期の段 → 無ければその日より前のいちばん新しい期の段（判定前・対象外の人は前の段を引き継ぐ） */
export function tierTimeOf(assignments: readonly TierAssignment[], tiers: readonly TierRow[], castId: string, ymd: string, cycle: TierCycle): { from: number; to: number } | null {
  const key = tierPeriodKeyOf(ymd, cycle);
  const start = tierPeriodRangeOf(key).start;
  const mine = assignments.filter((a) => a.cast_id === castId && tierPeriodRangeOf(a.period_key).start <= start)
    .sort((a, b) => (tierPeriodRangeOf(b.period_key).start < tierPeriodRangeOf(a.period_key).start ? -1 : 1));
  const a = mine[0];
  if (!a) return null;
  const t = tiers.find((x) => x.id === a.tier_id);
  return t ? { from: t.shift_start_min, to: t.shift_end_min } : null;
}

/** 判定の記録（shift_tier_runs.detail）の人数 */
export type TierRunCounts = { assigned: number; up: number; down: number; same: number; first: number; no_record: number; excluded: number; kept: number };
export type TierRunLike = { period_key: string; ran_at: string; ran_by: string | null; detail: { counts?: Partial<TierRunCounts>; report_closed?: boolean } | null };
export const NOTICE_DAYS = 7;
/** ホームのお知らせ枠に出すか（判定から 7 日間） */
export const tierNoticeVisibleOf = (ranAt: string, nowMs: number): boolean => nowMs - Date.parse(ranAt) < NOTICE_DAYS * 86_400_000 && nowMs >= Date.parse(ranAt) - 60_000;
/** お知らせの文（見出しと人数の 1 行・日報が締まる前に決めたときの 1 行） */
export function tierNoticeLinesOf(run: TierRunLike): { title: string; counts: string; note: string | null } {
  const c = run.detail?.counts ?? {};
  const n = (k: keyof TierRunCounts) => Number(c[k] ?? 0);
  const parts: string[] = [];
  if (n("up")) parts.push(`上がった ${n("up")} 人`);
  if (n("down")) parts.push(`下がった ${n("down")} 人`);
  if (n("same")) parts.push(`同じ ${n("same")} 人`);
  if (n("first")) parts.push(`初めて ${n("first")} 人`);
  if (n("no_record")) parts.push(`実績なし ${n("no_record")} 人（いちばん下の段）`);
  if (n("excluded")) parts.push(`対象外 ${n("excluded")} 人`);
  if (n("kept")) parts.push(`手で直した ${n("kept")} 人はそのまま`);
  return {
    title: `${tierPeriodLabelOf(run.period_key)}の出勤の時刻の段を付け替えました`,
    counts: parts.length ? parts.join("・") : "付け替えた人はいません",
    note: run.detail?.report_closed === false ? "前の期の最終日の日報が締まる前に決めました（締めていない伝票の売上は数えていません）。" : null,
  };
}

/** D16：作成済みのシフトを新しい段の時刻にそろえる前の件数（shift_tier_realign_preview の返り） */
export type RealignPreview = { target: number; held: number; edited: number; aligned: number; casts: number };
export function realignPreviewLinesOf(p: RealignPreview): string[] {
  const out: string[] = [];
  out.push(p.target > 0 ? `そろえるシフト：${p.target} 件（${p.casts} 人）` : "そろえるシフトはありません");
  if (p.held > 0) out.push(`確認待ち・確定のシフト ${p.held} 件はそのままです（本人に出しているため）`);
  if (p.edited > 0) out.push(`時刻を直したシフト ${p.edited} 件はそのままです`);
  if (p.aligned > 0) out.push(`すでに新しい時刻のシフト ${p.aligned} 件`);
  return out;
}
export const REALIGN_BUTTON_LABEL = "作成済みのシフトを新しい時刻にそろえる";
export const REALIGN_NOTE = "明日以降のシフトのうち、時刻が前の段のままで、まだ本人に出していない（未送信）シフトだけを動かします。";

/** RPC の英語の理由 → 日本語 */
export function shiftTierErrJa(msg: string): string {
  if (/duplicate threshold/.test(msg)) return "同じ額の段があります";
  if (/duplicate name/.test(msg)) return "同じ名前の段があります";
  if (/too many tiers/.test(msg)) return `段は ${TIER_MAX} つまでです`;
  if (/need base tier/.test(msg)) return "いちばん下の段（0 円以上）は外せません";
  if (/bad time/.test(msg)) return "時刻が正しくありません（24 時以降の開始・終了が開始以前は入れられません）";
  if (/bad name/.test(msg)) return `段の名前は 1〜${TIER_NAME_MAX} 字です`;
  if (/bad amount/.test(msg)) return "額が正しくありません";
  if (/closed period/.test(msg)) return "今の期と次の期だけ直せます";
  if (/count changed/.test(msg)) return "件数が変わりました。もう一度確かめてから押してください";
  if (/no tiers/.test(msg)) return "先に段の表を作ってください";
  if (/inactive cast/.test(msg)) return "退店した人は直せません";
  if (/billing locked/.test(msg)) return "お支払いの確認が取れないため保存できません";
  if (/not found/.test(msg)) return "見つかりません（再読込してください）";
  if (/forbidden/.test(msg)) return "この操作の権限がありません";
  return "保存できませんでした";
}

/** 円の表示 */
export const yenOf = (n: number): string => `¥${n.toLocaleString("ja-JP")}`;
