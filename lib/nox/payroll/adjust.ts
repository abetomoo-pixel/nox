// 裁定258／264: run 別調整控除（payroll_adjustments）の純関数。DB を知らない（core／UI が行を渡す）。
//  - 258-2 率の分母は gross（各バック＋customTotal＋extras＋achievement＋guarantee 床。fixedDed・fine・withholding を引く前）。
//    率行が複数でも全て同じ gross に掛け、逐次適用しない＝入力順・並べ替えで金額が動かない。
//  - 258-3 before_withholding=true は源泉の前（gross から引き源泉対象額が減る）／false は源泉の後（net 式で引く）。
//  - 格納形は rate_bp（整数ベーシスポイント 0..10000・20%=2000）。丸めは money.ts の roundYen（新定義しない）。
//  - 264-3 控除計の式は totalDeductionsOf 1 本に集約（slip／右パネル／CSV／board の各自式を置換・新キーはここにだけ足す）。
//  - 264-11 net 0 床の超過額は PayResult.adjustOverflow（pay.ts）＝恒等式 net = gross − totalDeductionsOf(pay) − dailyPaidOf(pay) + adjustOverflow。
//  - ★251（Agoora 2026-11-29・案 B）: 日払い済み（pay.dailyPaidGross＝支給後控除・309-6）は控除計に入れない＝dailyPaidOf で別に読み、一覧・上の合計・CSV は「日払い済み」の列で見せる。

import { roundYen } from "../money";

// ★0239（裁定511-8b・#245）: 'add'＝加算（払い漏れを足す・定額 1 円以上）。控除ではない＝adjustOf／frozenAdjustmentsOf は数えない（引かない）。
//   core が additionExtrasOf で extras（出勤ボーナスと同じ道＝総支給に入り源泉の対象・明細の支給の 1 行）へ回す。lib/nox/pay.ts は変えない。
export type AdjustmentKind = "fixed" | "rate" | "add"; // = payroll_adjustments.mode

/** ★0239（裁定511-8b）: 加算の行を extras に載せるときの kind（明細の支給の行・ラベルは理由） */
export const ADJUST_ADD_EXTRA_KIND = "adjust_add";

/** ★0239（裁定511-8b）: 控除の行（fixed／rate）と加算の行（add）に分ける（入力順のまま） */
export function splitAdditionsOf<T extends { kind: AdjustmentKind }>(rows: readonly T[]): { deductions: T[]; additions: T[] } {
  return { deductions: rows.filter((r) => r.kind !== "add"), additions: rows.filter((r) => r.kind === "add") };
}

/** ★0239（裁定511-8b）: 加算の行 → extras（{kind:'adjust_add', amount, label＝理由}）。額は 1 円以上の整数だけ（DB の check と同じ・外れは止める） */
export function additionExtrasOf(rows: readonly AdjustmentRow[]): { kind: string; amount: number; label: string }[] {
  return rows.filter((r) => r.kind === "add").map((r) => {
    if (!isInt(r.amount) || r.amount <= 0) throw new Error(`bad adjustment: add amount ${String(r.amount)}`);
    return { kind: ADJUST_ADD_EXTRA_KIND, amount: r.amount, label: r.reason || "加算" };
  });
}

/** payroll_adjustments 1 行（mode→kind・rate_bp→rateBp・before_withholding→beforeWithholding・show_detail→showDetail）。 */
export type AdjustmentRow = {
  castId: string;
  kind: AdjustmentKind;
  /** ★裁定431 ①: 行の出所（settlement＝精算調整・ノルマ未達（委託）／sanction／shortfall／manual／carryover）＝委託の源泉前／後の判定に使う。未指定＝行の before_withholding のまま */
  source?: string;
  amount: number | null; // fixed: 円（整数・0 以上）／add: 円（整数・1 以上）。rate では null
  rateBp: number | null; // rate: bp（整数 0..10000）。fixed では null
  beforeWithholding: boolean; // true=源泉の前に gross から引く／false=源泉の後に引く
  showDetail: boolean; // 明細に理由付きで 1 行ずつ出すか（false は控除計に合算・理由を出さない＝258-5）
  reason: string;
};

/** 行に確定額（applied）を付けたもの。rate は同一 gross に対する roundYen 1 回。 */
export type AppliedAdjustment = AdjustmentRow & { applied: number };

export type AdjustResult = {
  before: number; // beforeWithholding=true の確定額合計（源泉対象額から引く）
  after: number; // beforeWithholding=false の確定額合計（源泉の後に引く）
  rows: AppliedAdjustment[]; // 入力順のまま
};

function isInt(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n);
}

/** 1 行の確定額。fixed=amount そのまま／rate=roundYen(gross × rate_bp ÷ 10000)（他行の適用結果は見ない＝258-2）。 */
export function adjustAmountOf(row: AdjustmentRow, gross: number): number {
  if (row.kind === "fixed") {
    if (!isInt(row.amount) || row.amount < 0) throw new Error(`bad adjustment: fixed amount ${String(row.amount)}`);
    return row.amount;
  }
  if (row.kind === "rate") {
    if (!isInt(row.rateBp) || row.rateBp < 0 || row.rateBp > 10000) throw new Error(`bad adjustment: rate_bp ${String(row.rateBp)}`);
    return roundYen((gross * row.rateBp) / 10000);
  }
  if (row.kind === "add") throw new Error("bad adjustment: add is not a deduction"); // ★0239: 加算を控除として数える道は無い（adjustOf が先に外す）
  throw new Error(`bad adjustment: kind ${String((row as { kind: unknown }).kind)}`);
}

/** ★裁定431 ①（Agoora 確定 10/26）: 委託（ホステス等報酬）は精算調整（source settlement＝遅刻・当欠・罰金ダイアログ・ノルマ未達の減額）を源泉の後へ（行の before_withholding より優先）。
 *  雇用の懲戒減給（sanction）・不就労（shortfall）・手入力（manual）は行の指定どおり。給与計算（pay.ts）と明細の凍結（core.ts）が同じ関数を使う＝表示と計算がずれない */
export function effectiveAdjustmentsOf(rows: readonly AdjustmentRow[], taxMode: string | null | undefined): AdjustmentRow[] {
  return taxMode === "委託" ? rows.map((r) => (r.source === "settlement" && r.beforeWithholding ? { ...r, beforeWithholding: false } : r)) : [...rows];
}

/** 調整行の確定（before 合計・after 合計・行別確定額）。全率行が同じ gross を見る（逐次適用しない）。 */
export function adjustOf(rows: AdjustmentRow[], gross: number): AdjustResult {
  let before = 0;
  let after = 0;
  const out: AppliedAdjustment[] = [];
  for (const r of rows) {
    if (r.kind === "add") continue; // ★0239（裁定511-8b）: 加算は控除ではない＝before／after にも凍結の行にも入れない（core が extras へ）
    const applied = adjustAmountOf(r, gross);
    if (r.beforeWithholding) before += applied;
    else after += applied;
    out.push({ ...r, applied });
  }
  return { before, after, rows: out };
}

// ── 裁定264-2／264-10: 凍結形（breakdown_json）と明細の並び ──────────────────────────
//  - show_detail=true の行だけ {reason, amount, before_withholding} を breakdown_json.adjustments に凍結。
//  - show_detail=false の行は合算額 1 キー（adjustments_hidden・数値）のみ＝理由は一切凍結しない
//    （/mine は payslips の直 SELECT＝breakdown_json の文字列は本人に届く。RLS は表を守るもので凍結値には及ばない）。
//  - 超過額は pay.adjustOverflow（数値 1 キー・理由なし）のまま＝明細には出さない（264-11）。
//  - 明細の並び（264-2）: before 群は源泉の直前・after 群は源泉の直後・同群は入力順。

/** 凍結する調整行（show_detail=true のみ）。キー名は payroll_adjustments の列名に揃える（snake）。 */
export type FrozenAdjustment = { reason: string; amount: number; before_withholding: boolean };

/** breakdown_json に足す 2 キー（調整行が 1 本も無い run では足さない＝従来の breakdown と完全一致）。 */
export type FrozenAdjustmentKeys = { adjustments: FrozenAdjustment[]; adjustments_hidden: number };

/** 行 → 凍結形（shown＝show_detail=true を入力順・hiddenTotal＝false の確定額合算）。率の分母は payOf と同じ gross。 */
export function frozenAdjustmentsOf(rows: AdjustmentRow[], gross: number): { shown: FrozenAdjustment[]; hiddenTotal: number } {
  const shown: FrozenAdjustment[] = [];
  let hiddenTotal = 0;
  for (const r of adjustOf(rows, gross).rows) {
    if (r.showDetail) shown.push({ reason: r.reason, amount: r.applied, before_withholding: r.beforeWithholding });
    else hiddenTotal += r.applied;
  }
  return { shown, hiddenTotal };
}

/** breakdown へ足すキー。調整が無ければ {}（既存キーの名前・型は変えない・器は不変）。 */
export function frozenAdjustmentKeys(shown: FrozenAdjustment[], hiddenTotal: number): FrozenAdjustmentKeys | Record<string, never> {
  if (shown.length === 0 && hiddenTotal === 0) return {};
  return { adjustments: shown, adjustments_hidden: hiddenTotal };
}

/** 凍結 breakdown_json から調整行を読む（旧 payslip＝キー欠落は空・0）。表示側の解釈を 1 箇所に。 */
export function readFrozenAdjustments(bj: unknown): { before: FrozenAdjustment[]; after: FrozenAdjustment[]; hiddenTotal: number } {
  const o = (bj ?? {}) as { adjustments?: unknown; adjustments_hidden?: unknown };
  const arr = Array.isArray(o.adjustments) ? (o.adjustments as Partial<FrozenAdjustment>[]) : [];
  const rows: FrozenAdjustment[] = arr
    .filter((a) => typeof a?.amount === "number")
    .map((a) => ({ reason: typeof a.reason === "string" ? a.reason : "", amount: a.amount as number, before_withholding: a.before_withholding === true }));
  return {
    before: rows.filter((a) => a.before_withholding), // 入力順のまま
    after: rows.filter((a) => !a.before_withholding),
    hiddenTotal: typeof o.adjustments_hidden === "number" ? o.adjustments_hidden : 0,
  };
}

/** 控除計の入力＝凍結 breakdown_json.pay／preview pay の部分集合。欠落キーは 0 円扱い（2026-07-28 既定）。 */
export type DeductionParts = {
  employeeDeductionTotal?: number; // ★裁定432 ③: 社員の控除（入れた分だけ・無ければ 0）
  fixedDed?: number;
  fine?: number;
  withholding?: number;
  arDeduct?: number;
  advanceDeduct?: number;
  okuriDeduct?: number;
  normPenalty?: number;
  // 裁定264-3: 新キーはここにだけ足す（旧 payslip は欠落＝0）。★251: 日払い済み（dailyPaidGross）は足さない＝控除計の外（dailyPaidOf）
  adjBefore?: number;
  adjAfter?: number;
};

/** 控除計（264-3 集約）＝ fixedDed + fine + withholding + arDeduct + advanceDeduct + okuriDeduct + normPenalty + adjBefore + adjAfter。
 *  ★率計算も丸め直しも整合補正もしない（欠落キーは 0）。恒等: net = gross − totalDeductionsOf(pay) − dailyPaidOf(pay) + adjustOverflow（★251: 日払い済みはこの式に入れない）。 */
export function totalDeductionsOf(p: DeductionParts): number {
  const z = (v: number | undefined) => v ?? 0;
  return z(p.fixedDed) + z(p.fine) + z(p.withholding) + z(p.arDeduct)
    + z(p.advanceDeduct) + z(p.okuriDeduct) + z(p.normPenalty)
    + z(p.adjBefore) + z(p.adjAfter) + z(p.employeeDeductionTotal); // ★裁定432 ③
}

/** ★251（Agoora 2026-11-29・案 B）: 日払い済み＝pay.ts が差引から引いた額（PayResult／凍結 pay の dailyPaidGross・日払いの無い人と旧 payslip は欠落＝0）。
 *  控除計（totalDeductionsOf）には入れない。一覧・上の合計・明細 CSV はこの値を「日払い済み」の列で別に見せる（払う額＝pay.ts の式は変えない・読むだけ）。
 *  調整の超過（adjustOverflow）が無い人は 総支給 − 控除計 − 日払い済み ＝ 差引。 */
export function dailyPaidOf(p: { dailyPaidGross?: number | null } | null | undefined): number {
  return typeof p?.dailyPaidGross === "number" ? p.dailyPaidGross : 0;
}
