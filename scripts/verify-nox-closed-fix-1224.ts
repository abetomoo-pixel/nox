/*
 * verify:nox-closed-fix-1224 — 締めた日の数の小さい便（相談役 12/24 18:25 の C）: 帯とレジ締めの箱は締めた時の値・解除中の日の注（DB 不触・env 不要）。
 *   npm run verify:nox-closed-fix-1224。
 */
import fs from "node:fs";
import { closedFixOf, closedMovedOf, isReopenedDay, reopenedNoteOf } from "../lib/nox/report/closed-days";
let pass = 0; const fails: string[] = [];
const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else fails.push(l + (d === undefined ? "" : `: ${JSON.stringify(d)}`)); };
const eq = (l: string, a: unknown, b: unknown) => check(l, JSON.stringify(a) === JSON.stringify(b), a);
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const row = { cash: 229000, card_gross: 100000, uri: 20000, other: 4000, slips: 12, guests: 30, ar_collected: 5000, referral_cash_payout: 3000, cash_float: 50000, expense: 2000, cash_payout: 10000, reopened_at: null, reclosed_at: null };
const fix = closedFixOf(row)!;
eq("cf(1-1) 締めた日＝日報の行の値", [fix.sales, fix.cash, fix.slips, fix.guests, fix.perSlip, fix.perGuest], [353000, 229000, 12, 30, 29417, 11767]);
eq("cf(1-2) レジ内予定額＝釣銭＋現金＋回収（現金）−諸経費−現金支出−紹介料（締めの関数と同じ式）", fix.expected, 50000 + 229000 + 5000 - 2000 - 10000 - 3000);
eq("cf(1-3) 締めていない日・解除中の日は今の伝票・再締めした日は締めた値", [closedFixOf(null), closedFixOf({ ...row, reopened_at: "t" }), closedFixOf({ ...row, reopened_at: "t", reclosed_at: "u" })?.cash], [null, null, 229000]);
eq("cf(1-4) 組数・来客数 0 は 0 で割らない・古い日報の空は 0", [closedFixOf({ ...row, slips: 0, guests: 0 })!.perSlip, closedFixOf({ ...row, slips: 0, guests: 0 })!.perGuest, closedFixOf({ ...row, ar_collected: null, referral_cash_payout: null })!.expected], [null, null, 267000]);
const live = { sales: 353000, cash: 229000, slips: 12, guests: 30 };
eq("cf(1-5) 赤い 1 行＝売上が違う・売上は同じでほかが違う・同じ", [closedMovedOf(fix, { ...live, sales: 357000, cash: 233000 }), closedMovedOf(fix, { ...live, cash: 233000 }), closedMovedOf(fix, { ...live, slips: 13 }), closedMovedOf(fix, { ...live, guests: 31 }), closedMovedOf(fix, live), closedMovedOf(null, live)], ["sales", "other", "other", "other", null, null]);
eq("cf(2-1) 解除中の印", [isReopenedDay({}), isReopenedDay({ reopened_at: "t" }), isReopenedDay({ reopened_at: "t", reclosed_at: "u" })], [false, true, false]);
const days = [{ biz_date: "2026-12-09", reopened_at: "t" }, { biz_date: "2026-12-05", reopened_at: "t" }, { biz_date: "2026-12-06" }];
eq("cf(2-2) 注の字（分析）", reopenedNoteOf(days.slice(1), "ana"), "締めを解除中の日が 1日あります（12/5）。再締めするまで、時間帯別・伝票明細などには入りません。");
eq("cf(2-3) 注の字（月報・2 日・日付の順）", reopenedNoteOf(days, "month"), "締めを解除中の日が 2日あります（12/5・12/9）。再締めするまで、新規客・リピート客には入りません。");
eq("cf(2-4) 0 日なら出さない", reopenedNoteOf([{ biz_date: "2026-12-06" }], "ana"), null);
const rb = src("app/(manage)/report/report-board.tsx"), an = src("app/(manage)/analytics/analytics-board.tsx"), mr = src("app/(manage)/report/month-report.tsx");
const box = rb.slice(rb.indexOf("const boxFix = locked ? closedFix : null;"));
check("cf(3-1) 帯の 4 欄＝締めた時の値が先（会計の許可が無い人にも出る）・未会計は今の伝票", ["{closedFix ? yen(closedFix.cash) : nv(yen(preview.cash))}", "{closedFix ? `${closedFix.slips}組` : nv(`${preview.slips}組`)}", "{closedFix ? `${closedFix.guests}名` : nv(`${preview.guests}名`)}", "未会計<b className={`num${!noRead && preview.open > 0"].every((x) => rb.includes(x)));
check("cf(3-2) 箱＝欄が止まっている締めた日だけ締めた時の値・確かめの窓と締めの式は今の伝票のまま", box.length > 0 && (rb.match(/cashFloat \+ preview\.cash \+ preview\.arCollectedToday - expense - payout - preview\.refCashToday/g) ?? []).length === 2 && (rb.match(/boxFix \? boxFix\.expected/g) ?? []).length === 1 && rb.includes("{boxFix ? yen(expected) : nv(yen(expected))}"));
check("cf(3-5) 止まっている欄（釣銭・諸経費・その他・数えた現金・メモ）も締めた日報の値で見せる・送りは今までの欄の値のまま", ["value={String(boxFloat)}", "value={String(boxExpense)}", "value={boxCounted} onChange", "value={boxNote} onChange", "value={boxOtherMemo} onChange", "Number(boxCounted) - expected"].every((x) => box.includes(x)) && rb.slice(0, rb.indexOf("const boxFix = locked")).includes("cashFloat") && !rb.slice(0, rb.indexOf("const boxFix = locked")).includes("boxFloat"));
check("cf(3-3) 内訳の表は今の伝票のまま・違う日だけ 1 行", rb.includes('{closedMoved && <p className="rp-note" data-closed-live="1">{CLOSED_LIVE_NOTE}</p>}') && rb.includes('["伝票", preview.slips], ["客数", preview.guests]'));
check("cf(3-4) 分析と月報に解除中の注（締めていない日の注のすぐ下）", an.indexOf('data-reopened="ana"') > an.indexOf('data-unclosed="ana"') && mr.indexOf('data-reopened="month"') > mr.indexOf('data-unclosed="month"'));
if (fails.length) { console.error(`✗ verify:nox-closed-fix-1224 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-closed-fix-1224 OK (${pass} checks)`);
