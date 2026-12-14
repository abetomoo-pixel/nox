// verify:nox-attend-days（門 17・484・当てる形_484_出勤の日数_1214.md 9-6 の例）: 「出勤した日」の 1 つの数え方（lib/nox/payroll/attend-days.ts）を例で pin する（DB なし）。
//   額は「日数 × 単価」の形の例だけ（payOf は日数を数で受ける純関数＝ゴールデンは verify:nox-pay で別に見る）。
import fs from "node:fs";
import { attendedDatesOf, attendedDayOf, attendDaysFrom, attendedInRangeOf, type AttendDay } from "../lib/nox/payroll/attend-days";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean) => { if (ok) pass++; else fails.push(label); };
const d = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;
const TODAY = "2026-12-14";

// 共通の人：確定シフト 20 日（当欠 1・退勤なし 1・実働 0 が 1・ふつう 17）・予定の無い日の出勤 1・記録は遅刻と同伴の 3 日だけ
const days: AttendDay[] = [];
for (let i = 1; i <= 20; i++) {
  if (i === 5) days.push({ bizDate: d(i), hasShift: true, hasIn: false, finalType: "absent" });            // 当欠
  else if (i === 6) days.push({ bizDate: d(i), hasShift: true, hasIn: true, finalType: "ok" });           // 退勤なし（出勤の打刻はある）
  else if (i === 7) days.push({ bizDate: d(i), hasShift: true, hasIn: true, finalType: "ok" });           // 休憩だけで実働 0
  else if (i === 2 || i === 3) days.push({ bizDate: d(i), hasShift: true, hasIn: true, attStatus: "late", finalType: "late" });
  else if (i === 4) days.push({ bizDate: d(i), hasShift: true, hasIn: true, attStatus: "dohan", finalType: "ok" });
  else days.push({ bizDate: d(i), hasShift: true, hasIn: true, finalType: "ok" });
}
days.push({ bizDate: d(25), hasShift: false, hasIn: true });                                               // 予定の無い日の出勤
const got = attendedDatesOf({ days, punchMode: "punch", todayBiz: TODAY });
const N = got.length;
check(`ad(1) 新しい日数＝20（ふつう 17＋退勤なし 1＋実働 0 の日 1＋予定の無い日 1・当欠 0）＝${N}`, N === 20);
check("ad(1b) 当欠の日は入らない・予定の無い日は入る", !got.includes(d(5)) && got.includes(d(25)));
check("ad(2) 日給の保証（日単位 10,000・時給分など 150,000）：床 200,000・足す 50,000", Math.max(0, N * 10000 - 150000) === 50000);
check("ad(3) 稼働ごとの払い 12,000：240,000", N * 12000 === 240000);
// 前半分（1〜15 日に確定 10 日＝ふつう 8・当欠 1・退勤なし 1／予定の無い日 1／記録は同伴 2）
const fh: AttendDay[] = [];
for (let i = 1; i <= 10; i++) fh.push({ bizDate: d(i), hasShift: true, hasIn: i !== 9, finalType: i === 9 ? "absent" : "ok", attStatus: i <= 2 ? "dohan" : null });
fh.push({ bizDate: d(12), hasShift: false, hasIn: true });
fh.push({ bizDate: d(20), hasShift: true, hasIn: true, finalType: "ok" }); // 16 日以降（切られる）
const fhAll = attendedDatesOf({ days: fh, punchMode: "punch", todayBiz: TODAY });
const fhN = attendedInRangeOf(fhAll, d(1), d(15)).length;
check(`ad(4) 前半分：回数 10・見込み 120,000（月の数え方を 15 日で切っただけ）＝${fhN}`, fhN === 10 && fhN * 12000 === 120000);
check("ad(5) 日ごとの控除 1,000（always）：20,000", N * 1000 === 20000);
check("ad(6) ノルマの日数（目標 20・不足 1 日 2,000）：減額 0", Math.max(0, 20 - N) * 2000 === 0);
// 出勤のインセンティブ（頭割り 10,000・確定シフトの出勤 4 人＋予定の無い日の出勤 1 人）
const people: AttendDay[] = [
  { bizDate: d(10), hasShift: true, hasIn: true, finalType: "ok" }, { bizDate: d(10), hasShift: true, hasIn: true, finalType: "late" },
  { bizDate: d(10), hasShift: true, hasIn: true, finalType: "ok" }, { bizDate: d(10), hasShift: true, hasIn: true, finalType: "ok" },
  { bizDate: d(10), hasShift: false, hasIn: true }, { bizDate: d(10), hasShift: true, hasIn: false, finalType: "absent" },
];
const recv = people.filter((p) => attendedDayOf(p, "punch", TODAY)).length;
check(`ad(7) 出勤のインセンティブ：受給 5 人・1 人 2,000＝${recv}`, recv === 5 && Math.floor(10000 / recv) === 2000);
check("ad(8) 記録を優先：予定の無い日に記録「当欠」があれば打刻があっても数えない", !attendedDayOf({ bizDate: d(26), hasShift: false, hasIn: true, attStatus: "absent" }, "punch", TODAY));
check("ad(8b) 予定の無い日に打刻が無くても記録が出勤・同伴なら数える", attendedDayOf({ bizDate: d(26), hasShift: false, hasIn: false, attStatus: "shukkin" }, "punch", TODAY) && attendedDayOf({ bizDate: d(26), hasShift: false, hasIn: false, attStatus: "dohan" }, "punch", TODAY));
const store = attendedDatesOf({ days: [{ bizDate: d(1), hasShift: true, hasIn: false }, { bizDate: d(2), hasShift: true, hasIn: false, attStatus: "absent" }, { bizDate: d(3), hasShift: true, hasIn: false, attStatus: "off" }, { bizDate: d(4), hasShift: false, hasIn: true }], punchMode: "store", todayBiz: TODAY });
check(`ad(9) 打刻しない店：確定シフトの日で当欠・休みでない日だけ（今のまま）＝${store.join(",")}`, store.length === 1 && store[0] === d(1));
check("ad(10) 今日より後は数えない", !attendedDayOf({ bizDate: "2026-12-15", hasShift: true, hasIn: true, finalType: "ok" }, "punch", TODAY) && attendedDayOf({ bizDate: TODAY, hasShift: true, hasIn: true, finalType: "ok" }, "punch", TODAY));
const built = attendDaysFrom([d(1), d(2)], [d(1), d(3)], new Map([[d(2), "absent"]]));
check("ad(11) 材料から日の一覧（予定 2・打刻 2・記録 1 → 3 日・数えるのは 1 日と 3 日）", built.length === 3 && attendedDatesOf({ days: built, punchMode: "punch", todayBiz: TODAY }).join(",") === `${d(1)},${d(3)}`);
// 使う所が 1 つの数え方を通る（文の pin）
const src = (p: string) => fs.readFileSync(p, "utf8");
check("ad(12) 給与の集め（collect）が attendedDatesOf で日数を出す", /attendedDatesOf\(/.test(src("lib/nox/payroll/collect.ts")) && /days = attendedDates\.length/.test(src("lib/nox/payroll/collect.ts")));
check("ad(13) 勤怠の表が attendedDayOf を使う", /attendedDayOf\(/.test(src("lib/nox/payroll/attendance-sheet.ts")));
check("ad(14) 前半分が給与の日の一覧を 15 日で切る", /attendedInRangeOf\(/.test(src("lib/nox/payroll/first-half-sheet.ts")));
check("ad(15) 本人のノルマの進み・キャスト一覧・分析が同じ読み（loadAttendedDatesByCast）", ["app/api/mine/norm-progress/route.ts", "app/(manage)/casts/casts-board.tsx", "app/(manage)/analytics/analytics-board.tsx"].every((p) => src(p).includes("loadAttendedDatesByCast(")));
check("ad(16) 時給の時間（日ごとの時間の行）は変えない＝勤怠の行の実働 0 の日は 0h", src("components/nox/kintai-row.tsx").includes('r.attended && !r.future ? "0h" : "—"'));
if (fails.length) { console.error("NG:\n- " + fails.join("\n- ")); process.exit(1); }
console.log(`verify:nox-attend-days 緑 ${pass} 件`);
