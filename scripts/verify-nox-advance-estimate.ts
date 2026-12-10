// ★束 F2（相談役 12/10 17:50 の決め 1）: 前払の源泉の見込み（lib/nox/payroll/advance-estimate.ts）の見張り。DB を読まない純関数の検査。
//   額の pin は 12/10 の試走（本番の daily_pay_issue を取引の中で呼んで ROLLBACK・10 例とも見込みと関数の差 0）の返りの整数円。
//   (a) 前の前払は控除する期で拾う・(b) 繰り下げは日数 1・(c) 退店日（関数と同じ式。発行の道では is_active＝left_on null の制約で通らない）
import fs from "node:fs";
import { advanceEstimateArgsOf, advanceEstimateOf, advanceSettlePeriodOf, type AdvanceEstimateRow } from "../lib/nox/payroll/advance-estimate";

let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }

// 控除する期（payroll_carry_period_of と同じ）
check("settle(1) 給与なし＝営業日の月", advanceSettlePeriodOf("2026-12", []) === "2026-12");
check("settle(2) draft は進まない", advanceSettlePeriodOf("2026-12", [{ period: "2026-12", status: "draft" }]) === "2026-12");
check("settle(3) finalized＝次の月", advanceSettlePeriodOf("2026-12", [{ period: "2026-12", status: "finalized" }]) === "2027-01");
check("settle(4) paid が続けば飛ばす", advanceSettlePeriodOf("2026-11", [{ period: "2026-11", status: "paid" }, { period: "2026-12", status: "finalized" }, { period: "2027-01", status: "draft" }]) === "2027-01");
check("settle(5) 前の月の確定は見ない", advanceSettlePeriodOf("2026-12", [{ period: "2026-11", status: "finalized" }]) === "2026-12");

// 関数と同じ順で前の前払を発行したことにして（引いた源泉も見込みの式で）、最後の 1 回の見込みを出す
type Iss = { date: string; gross: number; settle?: string };
function run(o: { split: "once" | "twice"; joinedOn?: string | null; leftOn?: string | null; pre: Iss[]; last: Iss }): { wh: number; rows: AdvanceEstimateRow[] } {
  const rows: AdvanceEstimateRow[] = [];
  for (const p of [...o.pre, o.last]) {
    const settle = p.settle ?? p.date.slice(0, 7);
    const wh = advanceEstimateOf({ kind: "hostess", gross: p.gross, date: p.date, settle, paySplit: o.split, joinedOn: o.joinedOn, leftOn: o.leftOn, rows });
    if (p === o.last) return { wh, rows };
    rows.push({ biz_date: p.date, gross: p.gross, withholding: wh, kind: "advance", purpose: null, settle_period: settle === p.date.slice(0, 7) ? null : settle, cancelled_at: null });
  }
  throw new Error("unreachable");
}
const T: [string, Parameters<typeof run>[0], number][] = [
  ["E1 月 1 回・12/10・100,000", { split: "once", pre: [], last: { date: "2026-12-10", gross: 100000 } }, 5105],
  ["E2 月 2 回・12/5・50,000", { split: "twice", pre: [], last: { date: "2026-12-05", gross: 50000 } }, 2552],
  ["E3 前 1 件（12/3 30,000）", { split: "once", pre: [{ date: "2026-12-03", gross: 30000 }], last: { date: "2026-12-10", gross: 100000 } }, 6637],
  ["E4 (a) 11/28 40,000 が 12 月へ繰り下げ済み", { split: "once", pre: [{ date: "2026-11-28", gross: 40000, settle: "2026-12" }], last: { date: "2026-12-10", gross: 100000 } }, 5616],
  ["E5 (b) 12/3 30,000 の後 12 月確定・12/10 は 1 月へ", { split: "once", pre: [{ date: "2026-12-03", gross: 30000 }], last: { date: "2026-12-10", gross: 100000, settle: "2027-01" } }, 9699],
  ["E6 月 2 回・16 日以後・前半 1 件と後半 1 件", { split: "twice", pre: [{ date: "2026-12-10", gross: 30000 }, { date: "2026-12-18", gross: 20000 }], last: { date: "2026-12-20", gross: 60000 } }, 5105],
  ["E7 前 2 件（12/3・12/8）", { split: "once", pre: [{ date: "2026-12-03", gross: 30000 }, { date: "2026-12-08", gross: 20000 }], last: { date: "2026-12-15", gross: 100000 } }, 6126],
  ["E8 入店 12/6", { split: "once", joinedOn: "2026-12-06", pre: [], last: { date: "2026-12-10", gross: 100000 } }, 7657],
  ["E9 (b) 月 2 回・12/5 は 1 月へ", { split: "twice", pre: [], last: { date: "2026-12-05", gross: 50000, settle: "2027-01" } }, 4594],
  ["E10 (a)(b) 11/28（→1 月）の後・12/10（→1 月）", { split: "once", pre: [{ date: "2026-11-28", gross: 40000, settle: "2027-01" }], last: { date: "2026-12-10", gross: 100000, settle: "2027-01" } }, 10210],
  ["(c) 退店日 12/8・12/10・100,000（日数 8）", { split: "once", leftOn: "2026-12-08", pre: [], last: { date: "2026-12-10", gross: 100000 } }, 6126],
];
for (const [k, o, want] of T) { const r = run(o).wh; check(`est ${k}＝${want}`, r === want, `got ${r}`); }

// 引数の組み立ての形
const a5 = advanceEstimateArgsOf({ date: "2026-12-10", settle: "2027-01", paySplit: "once", rows: [{ biz_date: "2026-12-03", gross: 30000, withholding: 1531, kind: "advance", purpose: null, settle_period: null }] });
check("args(b) 繰り下げ＝日数 1・営業日の月の行は拾わない", a5.days === 1 && a5.half === 0 && a5.prevGross === 0, JSON.stringify(a5));
const a4 = advanceEstimateArgsOf({ date: "2026-12-10", settle: "2026-12", paySplit: "once", rows: [{ biz_date: "2026-11-28", gross: 40000, withholding: 3573, kind: "advance", purpose: null, settle_period: "2026-12" }, { biz_date: "2026-12-04", gross: 9000, withholding: 0, kind: "advance", purpose: null, settle_period: "2027-01" }] });
check("args(a) 控除する期で拾う（前の月の繰り下げは入れ・次の月へ送った行は外す）", a4.prevGross === 40000 && a4.prevWithheld === 3573 && a4.days === 10, JSON.stringify(a4));
const a6 = advanceEstimateArgsOf({ date: "2026-12-20", settle: "2026-12", paySplit: "twice", rows: [{ biz_date: "2026-12-10", gross: 30000, withholding: 0, kind: "advance", purpose: null }, { biz_date: "2026-12-18", gross: 20000, withholding: 510, kind: "advance", purpose: null }, { biz_date: "2026-12-19", gross: 5000, withholding: 0, kind: "advance", purpose: null, cancelled_at: "2026-12-19T12:00:00Z" }] });
check("args 月 2 回の 16 日以後＝16 日から・前半と取消は外す", a6.half === 2 && a6.ws === "2026-12-16" && a6.days === 5 && a6.prevGross === 20000 && a6.daysSincePrev === 2, JSON.stringify(a6));
const a1 = advanceEstimateArgsOf({ date: "2026-12-05", settle: "2026-12", paySplit: "twice", rows: [{ biz_date: "2026-12-01", gross: 100000, withholding: 9000, kind: "advance", purpose: "first_half", settle_period: "2026-12" }] });
check("args 月 2 回の 1〜15 日＝前半分の行も累計に入る", a1.half === 1 && a1.prevGross === 100000, JSON.stringify(a1));
check("args 日次精算の行は拾わない", advanceEstimateArgsOf({ date: "2026-12-10", settle: "2026-12", paySplit: "once", rows: [{ biz_date: "2026-12-03", gross: 30000, withholding: 2552, kind: "settlement" }] }).prevGross === 0);
check("est 雇用（manual）は 0", advanceEstimateOf({ kind: "manual", gross: 100000, date: "2026-12-10", settle: "2026-12", paySplit: "once", rows: [] }) === 0);

// 画面と SQL の形
const form = fs.readFileSync("components/nox/daily-pay-form.tsx", "utf8");
check("form 見込みは advanceEstimateOf だけ（窓の組み立てを画面に持たない）", form.includes("advanceEstimateOf({ kind: whKind, gross: g, date, settle: advSettle ?? date.slice(0, 7), paySplit, joinedOn, leftOn, rows: advRows })") && !form.includes("const ws = half === 2 ?"));
check("form 控除する期・その期の前払・退店日を読む", form.includes("advanceSettlePeriodOf(month,") && form.includes("settle_period.eq.${settle}") && form.includes("\"store_id, joined_on, left_on\""));
const sql = fs.readFileSync("supabase/migrations/0291_pay_twice_advance_wh_f.sql", "utf8");
check("sql 0291 の拾い方（写した元）", sql.includes("if v_settle <> to_char(p_biz_date, 'YYYY-MM') then v_half := 0; v_ws := v_ps; v_days := 1;") && sql.includes("least(p_biz_date, coalesce(v_left, p_biz_date))") && sql.includes("coalesce(d.settle_period, to_char(d.biz_date, 'YYYY-MM')) = v_settle"));

if (fails.length) { console.error(`✗ verify:nox-advance-estimate 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`✓ verify:nox-advance-estimate 全 ${pass} 件 OK（前払の源泉の見込み＝関数と同じ拾い方）`);
