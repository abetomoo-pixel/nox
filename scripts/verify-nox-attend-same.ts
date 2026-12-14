// verify:nox-attend-same（門 17・相談役 12/14 夜便 3 決め 4）: 画面の出勤日数と給与の出勤日数が同じ関数（attendedDatesOf）から出る事を見る（DB なし）。
//   画面＝lib/nox/payroll/attend-days-load.ts（attendDaysFrom → attendedDatesOf・区分なし）／給与＝collect.ts（matchPunches の区分 → attendedDatesOf）。
//   同じ材料（確定シフト・勤怠の記録・打刻）で両方を数えて、同じ日になる事を例ごとに見る。合わない例は「知っている差」として名前を出して落とす。
import fs from "node:fs";
import { attendDaysFrom, attendedDatesOf } from "../lib/nox/payroll/attend-days";
import { buildMatchInput } from "../lib/nox/punch-io";
import { matchPunches } from "../lib/nox/punch-match";
import { bizDateOf } from "../lib/nox/biz-date";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const CUT = "06:00", TODAY = "2026-12-20";
type Case = { name: string; shifts: { date: string; start_hm: string; end_hm: string }[]; att: { date: string; status: string }[]; punches: { punched_at: string; type: "in" | "out" }[] };

function screenOf(c: Case): string[] {
  const ins = c.punches.filter((p) => p.type === "in").map((p) => bizDateOf(p.punched_at, CUT));
  return attendedDatesOf({ days: attendDaysFrom(c.shifts.map((s) => s.date), ins, new Map(c.att.map((a) => [a.date, a.status]))), punchMode: "punch", todayBiz: TODAY });
}
function payrollOf(c: Case): string[] {
  const r = matchPunches({ ...buildMatchInput({ punches: c.punches, shifts: c.shifts, attendance: c.att as Parameters<typeof buildMatchInput>[0]["attendance"], cutoffHm: CUT }), config: { lateGraceMin: 10, close: "26:00" } });
  const shiftDates = new Set(c.shifts.map((s) => s.date)), ins = new Set(c.punches.filter((p) => p.type === "in").map((p) => bizDateOf(p.punched_at, CUT)));
  const att = new Map(c.att.map((a) => [a.date, a.status]));
  const dates = new Set<string>([...shiftDates, ...ins, ...att.keys()]);
  const byDay = new Map(r.days.map((d) => [d.bizDate, d]));
  return attendedDatesOf({ days: [...dates].sort().map((d) => ({ bizDate: d, hasShift: shiftDates.has(d), hasIn: ins.has(d), attStatus: att.get(d) ?? null, finalType: shiftDates.has(d) ? (byDay.get(d)?.final.type ?? null) : null })), punchMode: "punch", todayBiz: TODAY });
}
const S = (date: string) => ({ date, start_hm: "20:00", end_hm: "26:00" });
const P = (date: string, hm: string, type: "in" | "out" = "in") => ({ punched_at: `${date}T${hm}:00+09:00`, type });
const CASES: Case[] = [
  { name: "予定どおりに出勤", shifts: [S("2026-12-01")], att: [], punches: [P("2026-12-01", "19:55"), P("2026-12-02", "02:00", "out")] },
  { name: "遅刻で出勤（打刻）", shifts: [S("2026-12-02")], att: [], punches: [P("2026-12-02", "20:40")] },
  { name: "遅刻の記録だけ（打刻なし）", shifts: [S("2026-12-03")], att: [{ date: "2026-12-03", status: "late" }], punches: [] },
  { name: "当欠の記録（打刻あり）", shifts: [S("2026-12-04")], att: [{ date: "2026-12-04", status: "absent" }], punches: [P("2026-12-04", "20:00")] },
  { name: "予定の無い日の打刻", shifts: [], att: [], punches: [P("2026-12-05", "21:00")] },
  { name: "予定があり打刻も記録も無い", shifts: [S("2026-12-06")], att: [], punches: [] },
  { name: "退勤なし", shifts: [S("2026-12-07")], att: [], punches: [P("2026-12-07", "20:00")] },
  { name: "出勤の記録（打刻なし）", shifts: [S("2026-12-08")], att: [{ date: "2026-12-08", status: "shukkin" }], punches: [] },
  { name: "今日より後", shifts: [S("2026-12-21")], att: [{ date: "2026-12-21", status: "shukkin" }], punches: [] },
];
for (const c of CASES) { const a = screenOf(c), b = payrollOf(c); check(`as(${c.name}) 画面と給与の出勤日が同じ`, JSON.stringify(a) === JSON.stringify(b), { 画面: a, 給与: b }); }
check("as(src) 画面の読みと給与はどちらも attendedDatesOf を呼ぶ（別の数え方を持たない）", src("lib/nox/payroll/attend-days-load.ts").includes("attendedDatesOf({") && src("lib/nox/payroll/collect.ts").includes("attendedDatesOf({") && !/presentDaysOf\(/.test(src("app/(manage)/analytics/analytics-board.tsx") + src("app/(manage)/casts/casts-board.tsx")));
check("as(bulk) 一括の日払いの候補も出勤した日（attendedOnOf）", src("components/nox/issue-bulk-form.tsx").includes("attendedOnOf(at, bizToday)"));
check("as(214) シフト › 今日の「出勤済み」は遅刻で出勤した人も attendedDayOf で数える", src("app/(manage)/shift/shift-board.tsx").includes(`attendedDayOf({ bizDate: todayDate, hasShift: true`));
if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log("verify:nox-attend-same 緑 " + pass + " 件");
