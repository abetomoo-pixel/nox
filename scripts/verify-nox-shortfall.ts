/**
 * verify:nox-shortfall — 裁定324-3／324-4・追補2-2（0159 client 前倒し・便 L-2-2・2026-09-30）: 不就労控除の純関数 lib/nox/payroll/shortfall.ts の係留。DB 不触・env 不要。
 *   npm run verify:nox-shortfall。f0 81 段目。
 *
 *  shortfallRowsOf({ days, hourlyByDate, lateGraceMin, employment }) → 営業日ごとの {biz_date, target_shift_id, minutes_late, minutes_early, amount, basis, reason}
 *   - 遅刻のみ／早上がりのみ／両方／猶予内（0 行）／無断欠勤（in なし＝0 行）／保証時給中（その日の hourly＝保証額）／丸め（roundYen）／名称（雇用・委託）／out なし（早上がりは数えない）
 *  (11)〜(13) ★便 L-2-3: payTimeBasisOf（既定 punch・next_from の境界）・payOf の payTimeBasis 'shift'（出勤日の hours＝確定シフト時間・欠勤日は 0 のまま）・'punch'／未指定＝golden（玲奈 timePay 653,050）不変・buildPayInput は masters.payTimeBasis='shift' のときだけキーを足す
 *  逆テスト 1 本（手動・1 回）: shortfall.ts の `(late + early)) / 60` を `/ 30` にする → sf(1-1) が赤 → 戻す。逆テスト 2（L-2-3）: pay.ts の dailyBase の `input.payTimeBasis === "shift"` を `=== "punch"` にする → sf(12-1)／(12-3) が赤 → 戻す。
 */
import fs from "node:fs";
import { shortfallRowsOf, shortfallBasisOf, shortfallLabelOf, shortfallReasonOf } from "../lib/nox/payroll/shortfall";
import { roundYen } from "../lib/nox/money";
import { payOf } from "../lib/nox/pay"; // ★便 L-2-3: payTimeBasis 'shift'（確定シフト時間で時給計算）／'punch'＝golden 不変
import { payTimeBasisOf, PAY_TIME_BASIS_DEFAULT } from "../lib/nox/payroll/time-basis";
import { buildPayInput, type CastRaw, type StoreMasters } from "../lib/nox/payroll/assemble";
import { REINA_INPUT } from "./fixtures-pay";
import { isRpcMissing, shortfallSyncRowsOf } from "../lib/nox/payroll/shortfall-sync"; // ★便 L-2-4
import { shiftCellOf, hm47Ja } from "../lib/nox/payroll/attendance-sheet"; // ★273-a（束 H-2・12/01）
import { STAFF_SHIFT_OVERLAP_NOTE, staffShiftOverlapsOf } from "../lib/nox/shift/staff-place"; // ★273-b（束 H-2・12/01）
import { staffShiftMinutesByDateOf, staffShiftSpanMinOf, staffStoreModeDayRowsOf, staffStoreModeDaysOf } from "../lib/nox/staff/store-mode-hours"; // ★#273（裁定511-15・v2）: 打刻しない店のスタッフの時間
import { staffPayOf } from "../lib/nox/staff/pay";
import { spanMinutes } from "../lib/nox/shift-time";
import { staffMyWorkViewOf } from "../lib/nox/staff/my-work"; // ★#273（ウ）: 本人のホーム
import { staffLaborOf } from "../lib/nox/staff/labor"; // ★#273（ウ）: 月報の人件費

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }

const day = (o: Partial<Parameters<typeof shortfallRowsOf>[0]["days"][number]>) => ({ bizDate: "2026-09-10", shiftId: "s1", startHm: "20:00", endHm: "25:00", inHm: "20:00", outHm: "25:00", ...o });
const H = { "2026-09-10": 3000, "2026-09-11": 3000, "2026-09-12": 4500 };
const run = (days: ReturnType<typeof day>[], employment: "委託" | "雇用" | null = "雇用", grace = 10) => shortfallRowsOf({ days, hourlyByDate: H, lateGraceMin: grace, employment });

// (1) 遅刻のみ
const r1 = run([day({ inHm: "20:30" })]);
check("sf(1-1) 遅刻のみ（20:00 開始・20:30 打刻・猶予 10）→ 1 行・late 30・early 0・amount 1500＝3000×30÷60・basis「遅刻 30 分」・reason「不就労控除（遅刻 30 分）」・target_shift_id s1",
  r1.length === 1 && r1[0].minutes_late === 30 && r1[0].minutes_early === 0 && r1[0].amount === 1500 && r1[0].basis === "遅刻 30 分" && r1[0].reason === "不就労控除（遅刻 30 分）" && r1[0].target_shift_id === "s1" && r1[0].biz_date === "2026-09-10", JSON.stringify(r1));
// (2) 早上がりのみ（猶予なし）
const r2 = run([day({ outHm: "24:40" })]);
check("sf(2-1) 早上がりのみ（25:00 終了・24:40 退勤）→ early 20・late 0・amount 1000・basis「早上がり 20 分」", r2.length === 1 && r2[0].minutes_early === 20 && r2[0].minutes_late === 0 && r2[0].amount === 1000 && r2[0].basis === "早上がり 20 分", JSON.stringify(r2));
check("sf(2-2) 早上がり 1 分でも行が出る（猶予なし）", run([day({ outHm: "24:59" })])[0]?.minutes_early === 1);
// (3) 両方
const r3 = run([day({ inHm: "20:15", outHm: "24:30" })]);
check("sf(3-1) 両方（遅刻 15・早上がり 30）→ amount 2250＝3000×45÷60・basis「遅刻 15 分・早上がり 30 分」・reason「不就労控除（遅刻 15 分／早上がり 30 分）」（便 C-3＝明細の行ラベル）", r3.length === 1 && r3[0].minutes_late === 15 && r3[0].minutes_early === 30 && r3[0].amount === 2250 && r3[0].basis === "遅刻 15 分・早上がり 30 分" && r3[0].reason === "不就労控除（遅刻 15 分／早上がり 30 分）" && shortfallReasonOf("報酬調整（契約）", 0, 7) === "報酬調整（契約）（早上がり 7 分）", JSON.stringify(r3));
// (4) 猶予内
check("sf(4-1) 猶予内（20:10・猶予 10）と定刻退勤 → 0 行", run([day({ inHm: "20:10" })]).length === 0);
check("sf(4-2) 猶予 0 で 20:01 → late 1", run([day({ inHm: "20:01" })], "雇用", 0)[0]?.minutes_late === 1);
// (5) 無断欠勤
check("sf(5-1) 無断欠勤（確定シフトあり・in なし）→ 0 行（支給なし＝控除ではない）", run([day({ inHm: null, outHm: null })]).length === 0);
check("sf(5-2) out なし（in はある）→ 早上がりは数えない（遅刻分だけ）", JSON.stringify(run([day({ inHm: "20:20", outHm: null })]).map((r) => [r.minutes_late, r.minutes_early])) === JSON.stringify([[20, 0]]));
// (6) 保証時給中＝その日の hourly（hourlyByDate に入っている値）
const r6 = run([day({ bizDate: "2026-09-12", shiftId: "s3", inHm: "20:30" })]);
check("sf(6-1) 保証時給中（hourly 4500）→ amount 2250＝4500×30÷60", r6.length === 1 && r6[0].amount === 2250 && r6[0].target_shift_id === "s3", JSON.stringify(r6));
check("sf(6-2) hourly が無い日（0）→ 行を出さない", run([day({ bizDate: "2026-09-30", inHm: "20:30" })]).length === 0);
// (7) 丸め＝roundYen（3000×7÷60＝350・3000×1÷60＝50・1234×7÷60＝143.97→roundYen）
check("sf(7-1) 丸めは roundYen（1234×7÷60）", shortfallRowsOf({ days: [day({ inHm: "20:17" })], hourlyByDate: { "2026-09-10": 1234 }, lateGraceMin: 10, employment: "雇用" })[0]?.amount === roundYen((1234 * 17) / 60));
// (8) 名称
check("sf(8-1) 委託（null 含む）は「報酬調整（契約）（…）」・雇用は「不就労控除（…）」", run([day({ inHm: "20:30" })], "委託")[0]?.reason === "報酬調整（契約）（遅刻 30 分）" && run([day({ inHm: "20:30" })], null)[0]?.reason === "報酬調整（契約）（遅刻 30 分）" && shortfallLabelOf("雇用") === "不就労控除");
check("sf(8-2) shortfallBasisOf: 0・0 → ''／遅刻のみ／早上がりのみ／両方", shortfallBasisOf(0, 0) === "" && shortfallBasisOf(5, 0) === "遅刻 5 分" && shortfallBasisOf(0, 7) === "早上がり 7 分" && shortfallBasisOf(5, 7) === "遅刻 5 分・早上がり 7 分");
// (9) 複数日・確定シフトなし
const r9 = run([day({ inHm: "20:30" }), day({ bizDate: "2026-09-11", shiftId: "s2", inHm: "20:00", outHm: "24:00" }), day({ bizDate: "2026-09-12", shiftId: "", inHm: "21:00" })]);
check("sf(9-1) 複数日は日ごと 1 行（9/10 遅刻・9/11 早上がり 60）・確定シフトなし（shiftId 空）は出さない", r9.length === 2 && r9[0].biz_date === "2026-09-10" && r9[1].biz_date === "2026-09-11" && r9[1].amount === 3000, JSON.stringify(r9.map((r) => [r.biz_date, r.amount])));
// (10) 日跨ぎ（30h 表記の終了 25:00 に対する 24h 表記の退勤 00:30）
check("sf(10-1) 日跨ぎ: 退勤 00:30（24h 表示）→ early 30", run([day({ outHm: "00:30" })])[0]?.minutes_early === 30);

// (11) ★裁定324-1／324-2（便 L-2-3）: payTimeBasisOf＝既定 'punch'・next は期の初日 ≥ next_from のときだけ・不正値は既定
check("sf(11-1) payTimeBasisOf: 欠損／null／不正値 → 'punch'（既定）", payTimeBasisOf(null, "2026-10-01") === "punch" && payTimeBasisOf({}, "2026-10-01") === "punch" && payTimeBasisOf({ pay_time_basis: "daily" }, "2026-10-01") === "punch" && PAY_TIME_BASIS_DEFAULT === "punch");
check("sf(11-2) 現行 'shift'・next なし → 'shift'", payTimeBasisOf({ pay_time_basis: "shift" }, "2026-10-01") === "shift");
check("sf(11-3) next 'shift'・next_from 2026-11-01: 期の初日 10/01 → 'punch'（現行）・11/01 → 'shift'・12/01 → 'shift'（settings は書き換えない＝比較で吸収）",
  payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-11-01" }, "2026-10-01") === "punch"
  && payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-11-01" }, "2026-11-01") === "shift"
  && payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-11-01" }, "2026-12-01") === "shift");
check("sf(11-4) next_from が不正／欠損なら next を無視・next が不正なら現行", payTimeBasisOf({ pay_time_basis: "shift", pay_time_basis_next: "punch", pay_time_basis_next_from: "x" }, "2026-11-01") === "shift" && payTimeBasisOf({ pay_time_basis: "shift", pay_time_basis_next: "punch" }, "2026-11-01") === "shift" && payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_next: "daily", pay_time_basis_next_from: "2026-01-01" }, "2026-11-01") === "punch");
// ★起票272（2026-11-29）: 2 回目の予約の例＝今の値 実打刻・10 月に「確定シフト」を予約（11/1 から）→ 11 月に「実打刻」へ戻す予約（12/1 から）。関数は切り替わり済みの予約（11/1・shift）を履歴 pay_time_basis_hist に残す
const TB272 = { pay_time_basis: "punch", pay_time_basis_hist: [{ from: "2026-11-01", value: "shift" }], pay_time_basis_next: "punch", pay_time_basis_next_from: "2026-12-01" };
check("sf(11-5) ★起票272 2 回目の予約の後: 10/01 → 'punch'（履歴より前＝今の値）・11/01 → 'shift'（履歴・未確定の月が前の基準に戻らない）・12/01 → 'punch'（予約）・履歴を外すと 11/01 は 'punch'（直す前の答え）",
  payTimeBasisOf(TB272, "2026-10-01") === "punch" && payTimeBasisOf(TB272, "2026-11-01") === "shift" && payTimeBasisOf(TB272, "2026-12-01") === "punch" && payTimeBasisOf(TB272, "2027-01-01") === "punch"
  && payTimeBasisOf({ ...TB272, pay_time_basis_hist: undefined }, "2026-11-01") === "punch");
const TB272c = { pay_time_basis: "punch", pay_time_basis_hist: [{ from: "2026-12-01", value: "punch" }, { from: "2026-11-01", value: "shift" }], pay_time_basis_next: "shift", pay_time_basis_next_from: "2027-01-01" };
check("sf(11-6) ★起票272 3 回目の予約の後（履歴 2 行・並びが逆でも同じ）: 10/01 punch・11/01 shift・12/01 punch・1/01 shift・予約が無くても履歴は引く",
  ["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01"].map((d) => payTimeBasisOf(TB272c, d)).join() === "punch,shift,punch,shift"
  && payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_hist: TB272c.pay_time_basis_hist }, "2026-11-01") === "shift" && payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_hist: TB272c.pay_time_basis_hist }, "2027-03-01") === "punch");
check("sf(11-7) ★起票272 履歴の形が違う物は無い物（配列でない・行が null・値が不正・日付が不正）＝履歴なしと同じ答え・期の初日が不正なら今の値",
  [{ from: "2026-11-01", value: "shift" } as unknown, "x", null, [null, 1, { from: "2026-11-01", value: "daily" }, { from: "11/1", value: "shift" }, { value: "shift" }]].every((h) =>
    ["2026-10-01", "2026-11-01", "2026-12-01"].every((d) => payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_hist: h, pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-12-01" }, d) === payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-12-01" }, d)))
  && payTimeBasisOf(TB272, "x") === "punch" && payTimeBasisOf({ ...TB272, pay_time_basis: "shift" }, "") === "shift");
check("sf(11-8) ★起票272 履歴と予約が同じ日なら予約が勝つ・履歴が無い店は前と同じ答え（sf(11-3) の 3 つ）",
  payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_hist: [{ from: "2026-12-01", value: "shift" }], pay_time_basis_next: "punch", pay_time_basis_next_from: "2026-12-01" }, "2026-12-01") === "punch"
  && ["2026-10-01", "2026-11-01", "2026-12-01"].map((d) => payTimeBasisOf({ pay_time_basis: "punch", pay_time_basis_hist: [], pay_time_basis_next: "shift", pay_time_basis_next_from: "2026-11-01" }, d)).join() === "punch,shift,shift");
// (12) payOf の payTimeBasis: 出勤日（hours>0）だけ確定シフト時間に置き換え・欠勤日（hours 0）は 0 のまま・シフトが無い日は実働のまま
const golden = payOf(REINA_INPUT);
const punch = payOf({ ...REINA_INPUT, payTimeBasis: "punch" });
const shiftHoursByDay = Object.fromEntries(REINA_INPUT.daily.map((r) => [r.d, 6]));
const shiftEff = payOf({ ...REINA_INPUT, payTimeBasis: "shift", shiftHoursByDay });
const expectShift = payOf({ ...REINA_INPUT, daily: REINA_INPUT.daily.map((r) => (r.hours > 0 ? { ...r, hours: 6 } : r)) });
check("sf(12-1) 'shift'＝出勤日の hours を確定シフト時間（6h）に置き換えた計算と 1 バイト同値（timePay／wHours／wage／net）", shiftEff.timePay === expectShift.timePay && shiftEff.wHours === expectShift.wHours && shiftEff.wage === expectShift.wage && shiftEff.net === expectShift.net && shiftEff.timePay !== golden.timePay, JSON.stringify({ s: shiftEff.timePay, e: expectShift.timePay, g: golden.timePay }));
check("sf(12-2) 'punch'／未指定＝golden 不変（玲奈 timePay 653,050・net 1,208,848・wHours 110.1）", golden.timePay === 653050 && golden.net === 1208848 && golden.wHours === 110.1 && JSON.stringify(punch) === JSON.stringify(golden), JSON.stringify({ t: golden.timePay, n: golden.net, h: golden.wHours }));
const absent = payOf({ ...REINA_INPUT, payTimeBasis: "shift", daily: [{ d: 1, hours: 0, sales: 0 }, { d: 2, hours: 3, sales: 0 }], shiftHoursByDay: { 1: 5, 2: 5, 3: 5 } });
const absentExp = payOf({ ...REINA_INPUT, daily: [{ d: 1, hours: 0, sales: 0 }, { d: 2, hours: 5, sales: 0 }] });
check("sf(12-3) 無断欠勤（hours 0）はシフトがあっても 0 のまま・出勤日は 5h・シフトの無い日は実働（wHours 5.0）", absent.wHours === 5 && absent.timePay === absentExp.timePay && payOf({ ...REINA_INPUT, payTimeBasis: "shift", daily: [{ d: 1, hours: 3, sales: 0 }], shiftHoursByDay: {} }).wHours === 3, JSON.stringify({ h: absent.wHours, t: absent.timePay, e: absentExp.timePay }));
const sg = payOf({ ...REINA_INPUT, payTimeBasis: "shift", shiftHoursByDay, override: { pay_rule: "shift_guarantee" } });
check("sf(12-4) shift_guarantee との併用: 'shift' で hours＝6h に置換した後の max(実働, シフト)＝同じ 6h（timePay は sf(12-1) と同値）", sg.timePay === shiftEff.timePay, JSON.stringify({ sg: sg.timePay, s: shiftEff.timePay }));
// (13) buildPayInput: masters.payTimeBasis='shift' のときだけ PayInput にキーを足す（'punch'／未指定＝キーなし＝従来と 1 バイト同値）
const rawMin: CastRaw = {
  castId: "c1", castName: "テスト", sales: 0, hon: 0, jonai: 0, dohan: 0, honShimeiAmt: 0, jonaiShimeiAmt: 0,
  daily: [{ bizDate: "2026-09-10", sales: 0, hours: 3 }], productBack: { drink: 0, champ: 0, bottle: 0 }, calculatedBack: 0, pointProducts: 0, champCnt: 0, bottleCnt: 0,
  days: 1, lateN: 0, absentN: 0, anomalyCount: 0, plan: REINA_INPUT.plan, norm: { days: 0, dohan: 0 }, taxProfileMode: "委託", employment: "委託", avgDailyWage: null,
};
const mastersBase: StoreMasters = { penalty: REINA_INPUT.penalty, normConfig: REINA_INPUT.normConfig, deductions: [], customBackDefs: [] };
check("sf(13-1) buildPayInput: masters.payTimeBasis 'shift' → payTimeBasis: 'shift'／'punch'・未指定 → キーなし", buildPayInput(rawMin, "委託", { ...mastersBase, payTimeBasis: "shift" }, 30, 0).payTimeBasis === "shift" && !("payTimeBasis" in buildPayInput(rawMin, "委託", { ...mastersBase, payTimeBasis: "punch" }, 30, 0)) && !("payTimeBasis" in buildPayInput(rawMin, "委託", mastersBase, 30, 0)));
const collectSrc = fs.readFileSync("lib/nox/payroll/collect.ts", "utf8");
check("sf(13-2) collect: stores.settings_json を読み payTimeBasisOf(…, win.periodStart) で解決・'shift' のときだけ masters にキーを足す", collectSrc.includes('admin.from("stores").select("settings_json").eq("id", storeId).maybeSingle()') && collectSrc.includes("payTimeBasisOf(((stR.data?.settings_json ?? null) as Record<string, unknown> | null), runPeriodStart ??") && collectSrc.includes("loadMasters(admin, storeId, win.period, win.periodEnd, win.periodStart)") && collectSrc.includes('...(basis === "shift" ? { payTimeBasis: "shift" as const } : {})'));

// (14) ★裁定324-4（便 L-2-4）: preview → payroll_shortfall_sync の結線＝p_rows の形・RPC 不在（PGRST202）は素通り・'shift' かつ draft run のときだけ 1 回
check("sf(14-1) shortfallSyncRowsOf: cast ごとの行を {cast_id, biz_date, amount, target_shift_id, basis, reason} に平坦化（0 も渡す＝RPC 側で delete）", JSON.stringify(shortfallSyncRowsOf([{ castId: "c1", rows: [{ biz_date: "2026-09-10", target_shift_id: "s1", minutes_late: 30, minutes_early: 0, amount: 1500, basis: "遅刻 30 分", reason: "不就労控除（遅刻 30 分）" }] }, { castId: "c2", rows: [] }])) === JSON.stringify([{ cast_id: "c1", biz_date: "2026-09-10", amount: 1500, target_shift_id: "s1", basis: "遅刻 30 分", reason: "不就労控除（遅刻 30 分）" }]));
check("sf(14-2) isRpcMissing: PGRST202／'Could not find the function'／schema cache → true・他の error／null → false", isRpcMissing({ code: "PGRST202", message: "x" }) && isRpcMissing({ message: "Could not find the function public.payroll_shortfall_sync(p_rows, p_run_id) in the schema cache" }) && !isRpcMissing({ code: "P0001", message: "bad row" }) && !isRpcMissing(null));
const prevSrc = fs.readFileSync("app/api/payroll/preview/route.ts", "utf8");
const coreSrc = fs.readFileSync("lib/nox/payroll/core.ts", "utf8");
check("sf(14-3) preview route（★P-4＝0159 適用後）: 'shift' かつ draft run のときだけ rpc(\"payroll_shortfall_sync\") を 1 回・失敗は 500（probe＝isRpcMissing の素通りは撤去）・core は masters.payTimeBasis==='shift' のときだけ shortfallRowsOf（hourly＝pay.wdays）", (prevSrc.match(/rpc\("payroll_shortfall_sync"/g) ?? []).length === 1 && prevSrc.includes('if (sync && draft.payTimeBasis === "shift" && runRow && runRow.status === "draft") {') /* ★門 17（414）: sync:false は同期しない */ && prevSrc.includes("if (eSf) return NextResponse.json({ error: `payroll_shortfall_sync:") && !prevSrc.includes("isRpcMissing") && coreSrc.includes('if (masters.payTimeBasis === "shift" && c.shortfallDays?.length) {') && coreSrc.includes("for (const w of pay.wdays) hourlyByDate["));
// ★#243／#244（相談役 11/26・R05）: 確定の route も draft の run なら前期繰越 → 計算 → 'shift' の店は不就労控除（blockers 0 のとき）を同期して計算し直す → ノルマの適用 → blockers の 422（preview を開かずに確定しても入る）
const finSrc = fs.readFileSync("app/api/payroll/finalize/route.ts", "utf8");
const ix = (s: string) => finSrc.indexOf(s);
check("sf(14-4) finalize route: run_create → payroll_carryover_sync（draft だけ）→ 計算 → 'shift'・draft・blockers 0 で payroll_shortfall_sync（shortfallSyncRowsOf）→ 変わったら計算し直す → ノルマ → 422 の順・各 1 回",
  (finSrc.match(/rpc\("payroll_shortfall_sync"/g) ?? []).length === 1 && (finSrc.match(/rpc\("payroll_carryover_sync"/g) ?? []).length === 1
  && ix('rpc("payroll_run_create"') < ix('rpc("payroll_carryover_sync"') && ix('rpc("payroll_carryover_sync"') < ix("let draft = await computePayrollDraft(")
  && ix("let draft = await computePayrollDraft(") < ix('if (draft.payTimeBasis === "shift" && run.status === "draft" && draft.blockers.length === 0) {')
  && finSrc.includes("p_rows: shortfallSyncRowsOf(draft.shortfall ?? [])") && finSrc.includes("if (Number(nSf) > 0) draft = await computePayrollDraft(")
  && ix('rpc("payroll_shortfall_sync"') < ix('from("norm_shortfall_intents")') && ix('from("norm_shortfall_intents")') < ix("if (draft.blockers.length > 0) {"));

// ★#273（裁定511-15・v2＝相談役 11/29 17:30）: 打刻しない店のスタッフ＝確定シフトの長さ（正本 spanMinutes）。日をまたぐ枠は終了を 0〜47 時（「26:00」）で持つ＝19:00–26:00 は 420 分・20:00–29:00 は 540 分。「終了≦開始は 0 分」の枝は無い
{
  const sm = (start_hm: string, end_hm: string) => staffShiftSpanMinOf({ start_hm, end_hm });
  const sh = (biz_date: string, start_hm: string, end_hm: string, status = "confirmed", staff_id = "m1") => ({ staff_id, store_id: "s1", biz_date, start_hm, end_hm, status });
  const hourly = { membership_id: "m1", contract_kind: "parttime" as const, hourly: 1500, fixed_allowance: 0, tax_class: "乙" as const };
  const daily = { ...hourly, hourly: 0, pay_kind: "daily", daily: 12000 };
  const line = (ds: readonly { bizDate: string; minutes: number; fromShift?: true }[]) => ds.map((x) => `${x.bizDate}:${x.minutes}:${x.fromShift ? "s" : "p"}`).join(",");
  const smSrc = fs.readFileSync("lib/nox/staff/store-mode-hours.ts", "utf8");
  check("sf(16-1) #273 1 枠の長さ＝spanMinutes（正本）: 19:00–26:00＝420・20:00–29:00＝540・19:00–25:00＝360・22:30–25:15＝165・17:00–22:00＝300（日をまたがない）・source に Math.max(0, hm2min の枝が無い",
    sm("19:00", "26:00") === 420 && sm("20:00", "29:00") === 540 && sm("19:00", "25:00") === 360 && sm("22:30", "25:15") === 165 && sm("17:00", "22:00") === 300
    && sm("19:00", "26:00") === spanMinutes("19:00", "26:00") && !smSrc.includes("Math.max(0, hm2min(") && smSrc.includes("spanMinutes(s.start_hm, s.end_hm)"));
  const d3 = staffStoreModeDaysOf([], staffShiftMinutesByDateOf([sh("2026-11-03", "19:00", "26:00"), sh("2026-11-04", "19:00", "26:00"), sh("2026-11-05", "19:00", "26:00")], "m1", "2026-11-26"), new Set());
  const d2 = staffStoreModeDaysOf([], staffShiftMinutesByDateOf([sh("2026-11-06", "20:00", "29:00"), sh("2026-11-07", "20:00", "29:00")], "m1", "2026-11-26"), new Set());
  check("sf(16-2) #273 時給 1,500・打刻なし: 19:00–26:00 × 3 日＝1,260 分・31,500 円／20:00–29:00 × 2 日＝1,080 分・27,000 円（どちらも 0 円ではない）",
    staffPayOf(hourly, d3).minutes === 1260 && staffPayOf(hourly, d3).gross === 31500 && staffPayOf(hourly, d3).days === 3 && staffPayOf(hourly, d2).minutes === 1080 && staffPayOf(hourly, d2).gross === 27000, JSON.stringify([d3, d2]));
  const end = [sh("2026-11-30", "19:00", "26:00"), sh("2026-12-01", "20:00", "29:00")];
  check("sf(16-3) #273 月の末日をまたぐ枠＝営業日の 1 日に丸ごと（11/30 の 19:00–26:00 は 11/30 の 420 分・12/1 に割らない）・12/1 の枠は 12/1 の 540 分",
    line(staffStoreModeDaysOf([], staffShiftMinutesByDateOf(end, "m1", "2026-11-30"), new Set())) === "2026-11-30:420:s"
    && line(staffStoreModeDaysOf([], staffShiftMinutesByDateOf(end, "m1", "2026-12-01"), new Set())) === "2026-11-30:420:s,2026-12-01:540:s");
  const fut = [sh("2026-11-25", "19:00", "26:00"), sh("2026-11-26", "19:00", "26:00"), sh("2026-11-27", "19:00", "26:00"), sh("2026-11-25", "19:00", "26:00", "confirmed", "m2")];
  check("sf(16-4) #273 未来の日は数えない（営業日の今日 11/26 まで＝11/25・11/26 の 840 分・11/27 は無い）・ほかの人の枠は数えない",
    line(staffStoreModeDaysOf([], staffShiftMinutesByDateOf(fut, "m1", "2026-11-26"), new Set())) === "2026-11-25:420:s,2026-11-26:420:s");
  const mix = [sh("2026-11-03", "19:00", "26:00"), sh("2026-11-04", "19:00", "26:00"), sh("2026-11-05", "19:00", "26:00"), sh("2026-11-06", "19:00", "26:00", "proposed"), sh("2026-11-30", "19:00", "26:00")];
  const dMix = staffStoreModeDaysOf([{ bizDate: "2026-11-03", minutes: 270, open: false }], staffShiftMinutesByDateOf(mix, "m1", "2026-11-26"), new Set(["2026-11-04"]));
  check("sf(16-5) #273 混ざった月: 店が時刻を入れた日 270 分はそのまま・当欠の日は 0（日を作らない）・確定シフトのままの日 420 分・未確定と未来は数えない＝690 分・17,250 円",
    line(dMix) === "2026-11-03:270:p,2026-11-05:420:s" && staffPayOf(hourly, dMix).minutes === 690 && staffPayOf(hourly, dMix).gross === 17250, JSON.stringify(dMix));
  check("sf(16-6) #273 同じ日に 2 枠（17:00–22:00 と 22:00–26:00）＝足して 540 分・1 日",
    line(staffStoreModeDaysOf([], staffShiftMinutesByDateOf([sh("2026-11-10", "17:00", "22:00"), sh("2026-11-10", "22:00", "26:00")], "m1", "2026-11-26"), new Set())) === "2026-11-10:540:s");
  // 表の柵（staff_shifts_hm_order＝end_hm > start_hm）で入らない形が、もし来たとき：終了が開始より前＝翌日の時刻として読む（0 分にしない）・終了＝開始＝日として作らない
  const odd = staffStoreModeDaysOf([], staffShiftMinutesByDateOf([sh("2026-11-11", "19:00", "02:00"), sh("2026-11-12", "20:00", "05:00"), sh("2026-11-13", "19:00", "19:00")], "m1", "2026-11-26"), new Set());
  check("sf(16-7) #273 終了が開始以下の行が来ても 0 分にしない: 19:00–02:00＝420（26:00 の形と同じ）・20:00–05:00＝540・終了＝開始（長さの無い枠）は日として作らない（0 分の出勤日なし）",
    sm("19:00", "02:00") === 420 && sm("19:00", "02:00") === sm("19:00", "26:00") && sm("20:00", "05:00") === 540 && sm("19:00", "19:00") === 0
    && line(odd) === "2026-11-11:420:s,2026-11-12:540:s" && staffPayOf(hourly, odd).days === 2 && odd.every((x) => x.minutes > 0), JSON.stringify(odd));
  check("sf(16-8) #273 日給 12,000・打刻なし・確定シフト 3 日＝36,000 円（実働のある日数 × 日額）・当欠の日は日数に入らない＝24,000 円",
    staffPayOf(daily, d3).gross === 36000 && staffPayOf(daily, d3).days === 3
    && staffPayOf(daily, staffStoreModeDaysOf([], staffShiftMinutesByDateOf([sh("2026-11-03", "19:00", "26:00"), sh("2026-11-04", "19:00", "26:00"), sh("2026-11-05", "19:00", "26:00")], "m1", "2026-11-26"), new Set(["2026-11-04"]))).gross === 24000);
  const rows = staffStoreModeDayRowsOf([], d3, [sh("2026-11-03", "19:00", "26:00"), sh("2026-11-04", "19:00", "26:00"), sh("2026-11-05", "19:00", "26:00")], "m1", "2026-11-26");
  check("sf(16-9) #273 日ごとの表の行: 確定シフトから作った日＝実働 7h・基準 'shift'・シフト 19:00–26:00・出退は無し・未来でない",
    rows.length === 3 && rows.every((r) => r.hours === 7 && r.basis === "shift" && r.shift?.start === "19:00" && r.shift?.end === "26:00" && r.inHm === null && r.outHm === null && !r.future && r.final === "ok"), JSON.stringify(rows[0]));
  // ★273-a（束 H-2・12/01・相談役）: 同じ日に重なる 2 枠（後から足した 21:00–26:00 が先に来る並び）＝行のシフトは開始の早い順で全部・先頭は 17:00–22:00・実働は和の 10h（裁定565-1 の 273-3＝足す）・1 本の日は shiftAll を持たない
  const two = [sh("2026-11-29", "21:00", "26:00"), sh("2026-11-29", "17:00", "22:00"), sh("2026-11-28", "19:00", "26:00")];
  const rows2 = staffStoreModeDayRowsOf([], staffStoreModeDaysOf([], staffShiftMinutesByDateOf(two, "m1", "2026-11-30"), new Set()), two, "m1", "2026-11-30");
  const r29 = rows2.find((r) => r.bizDate === "2026-11-29"), r28 = rows2.find((r) => r.bizDate === "2026-11-28");
  check("sf(16-10) #273-a 同じ日の確定シフトを全部・開始の早い順（17:00–22:00・21:00–26:00）・先頭が shift・実働 10h／1 本の日は shiftAll なし・字は「17:00–22:00・21:00–翌2:00」",
    !!r29 && r29.shift?.start === "17:00" && JSON.stringify(r29.shiftAll) === JSON.stringify([{ start: "17:00", end: "22:00" }, { start: "21:00", end: "26:00" }]) && r29.hours === 10
    && !!r28 && r28.shiftAll === undefined && r28.shift?.start === "19:00"
    && shiftCellOf(r29) === `17:00–22:00・21:00–${hm47Ja("26:00")}` && shiftCellOf(r28) === `19:00–${hm47Ja("26:00")}` && shiftCellOf({ shift: null }) === "", JSON.stringify([r29, shiftCellOf(r29 ?? { shift: null })]));
  // ★273-b（束 H-2・12/01・相談役）: 日から配置する窓＝同じ人・同じ日のほかのシフトと時刻が重なる時に、止めずに 1 行で知らせる
  const placed = [{ start_hm: "17:00", end_hm: "22:00" }];
  const spf = fs.readFileSync("app/(manage)/shift/staff-place-form.tsx", "utf8"), spd = fs.readFileSync("app/(manage)/shift/staff-place-day.tsx", "utf8");
  check("sf(16-11) #273-b 重なりの知らせ＝21:00–26:00 は重なる・22:00–26:00（端が接するだけ）と 12:00–17:00 は重ならない・配置済み無し／長さ無しは重ならない・文は 1 つ・窓は止めない（配置のボタンの止めに overlaps を入れない）・日から配置する窓だけ時刻を渡す",
    staffShiftOverlapsOf("21:00", "26:00", placed) && !staffShiftOverlapsOf("22:00", "26:00", placed) && !staffShiftOverlapsOf("12:00", "17:00", placed) && staffShiftOverlapsOf("16:00", "18:00", placed)
    && !staffShiftOverlapsOf("21:00", "26:00", []) && !staffShiftOverlapsOf("21:00", "21:00", placed)
    && STAFF_SHIFT_OVERLAP_NOTE === "同じ日の別のシフトと時間が重なっています。重なった時間も実働に数えます"
    && spf.includes('{overlaps && <p style={{ fontSize: 11, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }} data-staff-shift-overlap="1">{STAFF_SHIFT_OVERLAP_NOTE}</p>}') /* ★12/01: 警告は赤 */
    && spf.includes("disabled={disabled || busy || !patternId || invalid || already}") && spd.includes("placedTimes={dayList.filter((s) => s.staff_id === sel.staff.id).map((s) => ({ start_hm: s.start_hm, end_hm: s.end_hm }))}"));
}

// ★#273（ウ＝相談役 11/29 17:30）: 月報の人件費と本人のホームも、給与の画面と同じ関数（staffShiftMinutesByDateOf → staffStoreModeDaysOf）で数える
{
  const sh = (biz_date: string) => ({ staff_id: "m1", store_id: "s1", biz_date, start_hm: "19:00", end_hm: "26:00", status: "confirmed" });
  const shifts = ["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-30", "2026-12-01"].map(sh);
  const raw = { membership_id: "m1", amounts_hidden: false, contract: { contract_kind: "parttime", pay_kind: "hourly", hourly: 1500, fixed_allowance: 0, tax_class: null },
    punches: [], attendance: [{ biz_date: "2026-11-04", status: "absent" }], allowances: [], confirmed: [], paid_periods: [] };
  const v = staffMyWorkViewOf(raw, "2026-11", "2026-11-26", null, shifts);
  const v0 = staffMyWorkViewOf(raw, "2026-11", "2026-11-26");
  check("sf(17-1) #273 本人のホーム（打刻しない店）: 確定シフト 19:00–26:00 の 11/3・11/5＝2 日・14:00・見込み 21,000 円（当欠 11/4 は 0・未来 11/30 と次の月は数えない）・日ごとの行 3 つ（シフトの日は 7h・日計 10,500 円・当欠の行は残る）／確定シフトを渡さない（打刻する店）＝今と同じ 0 日・0 円",
    v.days === 2 && v.minutesLabel === "14:00" && v.gross === 21000 && v.rows.map((r) => `${r.bizDate}:${r.hours}:${r.basis}:${r.dayPay}:${r.statusLabel ?? ""}`).join(",") === "2026-11-03:7:shift:10500:,2026-11-04:0:punch:0:当欠,2026-11-05:7:shift:10500:"
    && v0.days === 0 && v0.minutesLabel === "0:00" && v0.gross === 0 && v0.rows.length === 1, JSON.stringify([v.days, v.minutesLabel, v.gross, v.rows.map((r) => [r.bizDate, r.hours, r.basis, r.dayPay, r.statusLabel])]));
  const days = staffStoreModeDaysOf([], staffShiftMinutesByDateOf(shifts, "m1", "2026-11-26"), new Set(["2026-11-04"]));
  const biz = ["2026-11-03", "2026-11-04", "2026-11-05"];
  check("sf(17-2) #273 月報の人件費（打刻しない店）: 時給 1,500＝21,000 円（給与の画面の見込みと同じ額）・日給 12,000＝24,000 円／打刻だけで数える今の式は 0 円",
    staffLaborOf({ pay_kind: "hourly", hourly: 1500, fixed_allowance: 0 }, days, new Set(["2026-11-04"]), biz).total === 21000
    && staffLaborOf({ pay_kind: "hourly", hourly: 1500, fixed_allowance: 0 }, days, new Set(["2026-11-04"]), biz).total === staffPayOf({ membership_id: "m1", contract_kind: "parttime", hourly: 1500, fixed_allowance: 0, tax_class: null }, days).gross
    && staffLaborOf({ pay_kind: "daily", hourly: 0, fixed_allowance: 0, daily: 12000 }, days, new Set(["2026-11-04"]), biz).total === 24000
    && staffLaborOf({ pay_kind: "hourly", hourly: 1500, fixed_allowance: 0 }, [], new Set(["2026-11-04"]), biz).total === 0);
  const mrSrc = fs.readFileSync("app/(manage)/report/month-report.tsx", "utf8"), mwSrc = fs.readFileSync("app/(manage)/staff/me/staff-my-work.tsx", "utf8"), mvSrc = fs.readFileSync("lib/nox/staff/my-work.ts", "utf8");
  check("sf(17-3) #273 月報とホームの source: 打刻しない店のときだけ確定のスタッフのシフトを読み、同じ関数に渡す（月報＝店の確定の行・ホーム＝本人の確定の行）",
    mrSrc.includes("staffStoreModeDaysOf(pd, staffShiftMinutesByDateOf(smShifts, mid, smToday), absentOf(mid))") && mrSrc.includes('supabase.from("staff_shifts").select("staff_id, store_id, biz_date, start_hm, end_hm, status").eq("store_id", storeId).eq("status", "confirmed").gte("biz_date", start).lte("biz_date", end)')
    && mwSrc.includes('.eq("staff_id", mid).eq("status", "confirmed").gte("biz_date", from).lte("biz_date", to)') && mwSrc.includes("adjF(mid, bd) : null, smShifts));")
    && mvSrc.includes("staffStoreModeDayRowsOf(rows0, hours, smShifts, mid, todayBiz)") && mvSrc.includes("staffStoreModeDaysOf(punchHours, staffShiftMinutesByDateOf(smShifts, mid, todayBiz)"));
}

if (fails.length) {
  console.log(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const x of fails) console.log(` - ${x}`);
  process.exit(1);
}
console.log(`verify:nox-shortfall ALL PASS (${pass} assertions)`);
console.log("不就労控除(324-3): 遅刻(猶予あり)×早上がり(猶予なし)×時給÷60 を roundYen・無断欠勤/猶予内/hourly 0 は行なし・雇用=不就労控除/委託=報酬調整（契約）・基準 shift と要約 basis");
