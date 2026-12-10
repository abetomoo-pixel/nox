/**
 * verify-nox-ar-deduct — ★売掛の束（食い違い 237・238・239・PLAN_AR_1208・Agoora 12/8「全部推奨で」）の純関数だけを見る（DB を使わない）。
 *   (1) 239：残り＝額 − 天引き済み − 回収済み（payroll_finalize の上限と同じ式）。
 *   (2) 238（Q2＝A の安全網）：引く月がその期と同じか前なら読む・先の月と月の分からない行は読まない。
 *   (3) Q3＝B：上限の欄（ar_deduct_cap_quarter）は既定 OFF・ON でも雇用だけ・floor(源泉の後の額 / 4)・前借りの後の残りを超えない。
 *   (4) 配分（allocateCategory）と上限で、整数円の例 1〜3 が払い過ぎ 0・取りはぐれ 0（天引きの和＝額・残り＝額−天引き−回収）。
 *   (5) 方針の 2 つのスイッチ → 列の値・0298 の呼び出しは p_cap_quarter を常に明示（規約 7）・0298 の前の呼び出しは今と同じ。
 *   (6) 字：237（旗 ON／OFF）・Q7・'bad receivable'・印を外す・引く月の表示・共通の写像の 3 語・'day closed' の共通の字は変えない。
 * 使い方: npx tsx scripts/verify-nox-ar-deduct.ts
 */
import { arRemainingOf, arBelongsTo, arCapQuarterOf, arBudgetOf, AR_BAD_RECEIVABLE_TEXT } from "../lib/nox/payroll/ar-deduct";
import { allocateCategory } from "../lib/nox/payroll/core";
import { receivablePolicyOf2, receivablePolicyCall0298Of, receivableSwitchCallsOf, receivablePolicyOfSwitch, MARKED_REMAIN_TEXT, CAST_LIABILITY_CONSENT_NOTE } from "../lib/nox/store/receivable-switch";
import { arCollectErrJa, arDeductLabelOf, arUnmarkErrJa, AR_COLLECT_DAY_CLOSED_REOPEN_TEXT, AR_COLLECT_DAY_CLOSED_NEXT_TEXT, AR_COLLECT_BAD_DATE_TEXT } from "../lib/nox/report/ar-collect";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { MIG_0298_APPLIED } from "../lib/nox/rules-0175/flag";

let n = 0; let bad = 0;
const check = (label: string, ok: boolean, info?: unknown) => { n++; if (!ok) { bad++; console.log(`  ✗ ${label}`, info ?? ""); } else console.log(`  ✓ ${label}`); };

// (1)
check("(1) 残り 30,000−0−10,000＝20,000", arRemainingOf({ amount: 30000, deductedAmount: 0, collectedAmount: 10000 }) === 20000);
check("(1) 残り 30,000−12,000−0＝18,000", arRemainingOf({ amount: 30000, deductedAmount: 12000, collectedAmount: 0 }) === 18000);
check("(1) 回収で残り 0", arRemainingOf({ amount: 30000, deductedAmount: 10000, collectedAmount: 20000 }) === 0);

// (2)
check("(2) 同じ月は読む", arBelongsTo("2026-11", "2026-11"));
check("(2) 前の月に残った物は読む（10 月の印・10 月が確定済み → 11 月で拾う）", arBelongsTo("2026-10", "2026-11"));
check("(2) 先の月は読まない（一部天引きで翌月へ回した物を今月は読まない）", !arBelongsTo("2026-12", "2026-11"));
check("(2) 月の分からない行は読まない（今と同じ）", !arBelongsTo(null, "2026-11"));
check("(2) 年をまたぐ（2026-12 → 2027-01 で拾う）", arBelongsTo("2026-12", "2027-01"));

// (3)
check("(3) 既定 OFF（鍵なし）", arCapQuarterOf({}) === false && arCapQuarterOf(null) === false);
check("(3) 鍵 true だけ ON（文字の 'true' は OFF）", arCapQuarterOf({ ar_deduct_cap_quarter: true }) === true && arCapQuarterOf({ ar_deduct_cap_quarter: "true" }) === false);
check("(3) OFF＝前借りの後の残りそのまま", arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: "雇用", capQuarter: false }) === 200000);
check("(3) ON・雇用＝floor(200,000/4)＝50,000", arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: "雇用", capQuarter: true }) === 50000);
check("(3) ON・雇用・端数切り捨て floor(180,003/4)＝45,000", arBudgetOf({ remAfterAdv: 180003, net0: 180003, employment: "雇用", capQuarter: true }) === 45000);
check("(3) ON・委託＝上限なし", arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: "委託", capQuarter: true }) === 200000);
check("(3) ON・区分なし＝上限なし", arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: null, capQuarter: true }) === 200000);
check("(3) ON・雇用・前借りの後の残りが小さい＝残りまで", arBudgetOf({ remAfterAdv: 30000, net0: 200000, employment: "雇用", capQuarter: true }) === 30000);
check("(3) ON・雇用・源泉の後の額が負＝0", arBudgetOf({ remAfterAdv: 0, net0: -5, employment: "雇用", capQuarter: true }) === 0);

// (4) 整数円の例（PLAN_AR_1208 5 節）
{ // 例 1：天引き前 250,000・売掛 30,000
  const p = allocateCategory([{ id: "r1", remaining: arRemainingOf({ amount: 30000, deductedAmount: 0, collectedAmount: 0 }) }], 250000, true);
  check("(4) 例 1：天引き 30,000・給与 220,000・繰越 0", p.deduct === 30000 && 250000 - p.deduct === 220000 && p.carriedTotal === 0, p);
  check("(4) 例 1：手元 220,000＋相殺 30,000＝250,000（払い過ぎ 0）・回収 30,000＝額（取りはぐれ 0）", 220000 + p.deduct === 250000 && p.deduct === 30000);
}
{ // 例 2：一部回収 10,000
  const rem = arRemainingOf({ amount: 30000, deductedAmount: 0, collectedAmount: 10000 });
  const p = allocateCategory([{ id: "r1", remaining: rem }], 250000, true);
  check("(4) 例 2：天引き 20,000・給与 230,000", p.deduct === 20000 && 250000 - p.deduct === 230000, p);
  check("(4) 例 2：回収 10,000＋天引き 20,000＝額 30,000・CHECK deducted+collected<=amount", 10000 + p.deduct === 30000 && p.deduct + 10000 <= 30000);
  const old = allocateCategory([{ id: "r1", remaining: 30000 - 0 }], 250000, true);
  check("(4) 例 2：直す前の残り（回収を引かない）なら 30,000＝finalize の上限 20,000 を超える（'bad receivable' の形）", old.deduct === 30000 && old.deduct > 30000 - 10000);
}
{ // 例 3：上限 ON・80,000
  const b1 = arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: "雇用", capQuarter: true });
  const p1 = allocateCategory([{ id: "r1", remaining: 80000 }], b1, true);
  const rem2 = 80000 - p1.deduct;
  const b2 = arBudgetOf({ remAfterAdv: 180000, net0: 180000, employment: "雇用", capQuarter: true });
  const p2 = allocateCategory([{ id: "r1", remaining: rem2 }], b2, true);
  check("(4) 例 3：11 月 50,000（給与 150,000）・12 月 30,000（給与 150,000）", p1.deduct === 50000 && 200000 - p1.deduct === 150000 && p2.deduct === 30000 && 180000 - p2.deduct === 150000, { p1, p2 });
  check("(4) 例 3：天引きの和 80,000＝額（取りはぐれ 0・引き過ぎ 0）", p1.deduct + p2.deduct === 80000);
  const off = allocateCategory([{ id: "r1", remaining: 80000 }], arBudgetOf({ remAfterAdv: 200000, net0: 200000, employment: "雇用", capQuarter: false }), true);
  check("(4) 例 3：上限 OFF なら 11 月に 80,000・給与 120,000", off.deduct === 80000 && 200000 - off.deduct === 120000);
  const small = allocateCategory([{ id: "r1", remaining: 20000 }], 12000, true);
  check("(4) 例 3：天引き前 12,000 < 残り 20,000（上限 OFF）＝12,000 を引き給与 0・残り 8,000", small.deduct === 12000 && 12000 - small.deduct === 0 && 20000 - small.deduct === 8000);
}

// (5)
check("(5) 2 つのスイッチ → 列", receivablePolicyOf2(false, true) === "disabled" && receivablePolicyOf2(true, false) === "customer_only" && receivablePolicyOf2(true, true) === "cast_liability_allowed");
const c1 = receivablePolicyCall0298Of(true, true, false);
check("(5) 0298 の呼び出し＝set_store_receivable_policy・p_cap_quarter を明示（false も送る）", c1.fn === "set_store_receivable_policy" && c1.args.p_policy === "cast_liability_allowed" && c1.args.p_cap_quarter === false && "p_cap_quarter" in c1.args, c1);
check("(5) 0298 の呼び出し・売掛 OFF はキャスト負担を見ない＝disabled", receivablePolicyCall0298Of(false, true, true).args.p_policy === "disabled");
const pre = receivableSwitchCallsOf(true, "customer_only", true);
check("(5) 0298 の前の呼び出しは今と同じ（2 引数・p_cap_quarter なし）", pre.length === 1 && pre[0].args.p_policy === "customer_only" && !("p_cap_quarter" in pre[0].args), pre);
check("(5) 0298 の前の ON／OFF の写像は今と同じ", receivablePolicyOfSwitch(true, "cast_liability_allowed") === "cast_liability_allowed" && receivablePolicyOfSwitch(false, "cast_liability_allowed") === "disabled");
check("(5) 旗 MIG_0298_APPLIED は true（★門 3：0298 を 2026-12-10 13:22:55 に本番へ適用・検証の全行が期待どおり＝false の pin を張り替えた）", (MIG_0298_APPLIED as boolean) === true);

// (6)
check("(6) 237：旗 ON の店＝解除してから", arCollectErrJa("day closed", true) === AR_COLLECT_DAY_CLOSED_REOPEN_TEXT && AR_COLLECT_DAY_CLOSED_REOPEN_TEXT.includes("解除してから"));
check("(6) 237：旗 OFF の店＝次の営業日", arCollectErrJa("day closed", false) === AR_COLLECT_DAY_CLOSED_NEXT_TEXT && AR_COLLECT_DAY_CLOSED_NEXT_TEXT.includes("次の営業日"));
check("(6) Q7：先の日付", arCollectErrJa("bad date", true) === AR_COLLECT_BAD_DATE_TEXT);
check("(6) 'bad amount' は今の字のまま", arCollectErrJa("bad amount", true) === "回収額が残額を超えています");
check("(6) 共通の 'day closed' の字は変えない", rpcErrJa("day closed") === "この営業日は締め済みです");
check("(6) 'bad receivable' の和文に英字が無い", !/[a-z]/i.test(AR_BAD_RECEIVABLE_TEXT) && AR_BAD_RECEIVABLE_TEXT.includes("確定はしていません"));
check("(6) 引く月の表示", arDeductLabelOf("2026-11") === "2026年11月の給与で天引き予定" && arDeductLabelOf(null) === "次回給与で天引き予定");
check("(6) 印を外すの断り", arUnmarkErrJa("not marked").includes("印がありません"));
check("(6) 共通の写像の 3 語", rpcErrJa("not marked").includes("印がありません") && rpcErrJa("marked receivables remain").includes("印を外してから") && rpcErrJa("bad period").includes("天引きする月"));
check("(6) Q5 の字と Q8 の注記", MARKED_REMAIN_TEXT.includes("印を外してから") && CAST_LIABILITY_CONSENT_NOTE.includes("店で保管"));

console.log(`verify:nox-ar-deduct ${bad === 0 ? "OK" : "NG"} ${n} checks${bad ? `（NG ${bad}）` : ""}`);
if (bad) process.exit(1);
