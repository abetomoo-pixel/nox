/*
 * verify:nox-payroll-csv — D3 給与明細CSV 純関数テスト（DB 非依存）。
 *   npm run verify:nox-payroll-csv
 * 列順/BOM/合算/状態写像/空run を固定し、★不変条件「控除計 = 総支給 − 差引」を係留する
 * （★裁定303 追補1・2026-09-25: 総支給 = pay.gross のみ。extras は payOf の gross に内在（裁定26）＝旧「pay.gross + Σextras」は二重加算だった。
 *   golden（玲奈）で extras 1,000 → gross が 1,000 増える（1,387,150→1,388,150）ことを payOf で実証し、CSV の総支給＝gross を係留）。
 */
import {
  buildPayrollCsv, payrollCsvCells, payrollRowStatus, PAYROLL_CSV_HEADER,
  type PayrollCsvRow, type PayrollCsvPay,
} from "../lib/nox/payroll/csv";
import { payOf } from "../lib/nox/pay"; // ★裁定303 追補1: golden で extras→gross 内在を実証
import { REINA_INPUT } from "./fixtures-pay";
import fs from "node:fs"; // ★251: 配線の pin
import { totalDeductionsOf, dailyPaidOf, type AdjustmentRow } from "../lib/nox/payroll/adjust"; // ★251
import { kpiOfDraftRows } from "../lib/nox/payroll/ui-calc"; // ★251
import { runSummaryOf } from "../lib/nox/payroll/view"; // ★251
import { breakdownLinesOf } from "../lib/nox/payroll/breakdown-lines"; // ★251

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

// gross = timePay + 全バック + customTotal + Σextras（payOf 定義＝裁定26: extras は gross 内在・源泉対象）。net(payslips) = pay.net = gross − Σ7控除。
const EXTRAS = 5000;
const samplePay: PayrollCsvPay = {
  timePay: 60000,
  honBack: 10000, jonaiBack: 5000, dohanBack: 3000,
  drinkBack: 2000, champBack: 7000, bottleBack: 0, salesBack: 8000,
  customTotal: 5000,
  withholding: 9000, fixedDed: 3000, fine: 1000,
  arDeduct: 4000, advanceDeduct: 2000, okuriDeduct: 1500, normPenalty: 500,
  gross: 105000, // = 60000+10000+5000+3000+2000+7000+0+8000+5000 + extras 5000（★内在）
};
const SUM7 = 9000 + 3000 + 1000 + 4000 + 2000 + 1500 + 500; // 21000
const NET = samplePay.gross - SUM7; // 84000（extras 込みの gross から控除）
const samplePay0: PayrollCsvPay = { ...samplePay, gross: 100000 }; // extras=0 の cast
const PAY_NET0 = samplePay0.gross - SUM7; // 79000

const baseRow: PayrollCsvRow = {
  castName: "テスト太郎", taxMode: "委託", period: "2026-07",
  pay: samplePay, extrasTotal: EXTRAS, net: NET, paidTotal: 0,
};

// ── 列順・ヘッダ（11列固定）──
check("列数 = 11", PAYROLL_CSV_HEADER.length === 11, String(PAYROLL_CSV_HEADER.length));
check("ヘッダ列順 逐語",
  PAYROLL_CSV_HEADER.join("|") === "キャスト名|税区分|期間|時給計|バック計|加算計|控除計|うち源泉|総支給|差引|状態",
  PAYROLL_CSV_HEADER.join("|"));

// ── セル合算 ──
const cells = payrollCsvCells(baseRow);
check("セル数 = 11", cells.length === 11, String(cells.length));
check("時給計 = pay.timePay", cells[3] === 60000, String(cells[3]));
check("バック計 = 指名+商品+売上（customTotal 除く）",
  cells[4] === 10000 + 5000 + 3000 + 2000 + 7000 + 0 + 8000, String(cells[4])); // 35000
check("加算計 = customTotal + Σextras", cells[5] === 5000 + EXTRAS, String(cells[5])); // 10000
check("控除計 = fixedDed+fine+withholding+ar+adv+okuri+normPenalty", cells[6] === SUM7, String(cells[6])); // 21000
check("うち源泉 = withholding", cells[7] === 9000, String(cells[7]));
check("★総支給 = pay.gross のみ（extras は gross 内在＝裁定26／303 追補1・足さない）", cells[8] === samplePay.gross, String(cells[8])); // 105000
check("差引 = payslips.net", cells[9] === NET, String(cells[9])); // 84000

// ── ★不変条件: 控除計 = 総支給 − 差引（extras>0 で係留）──
check("★控除計 = 総支給 − 差引（extras>0 で恒等）",
  (cells[6] as number) === (cells[8] as number) - (cells[9] as number),
  `${cells[6]} vs ${(cells[8] as number) - (cells[9] as number)}`);
// 構成列の和 = 総支給
check("時給計+バック計+加算計 = 総支給",
  (cells[3] as number) + (cells[4] as number) + (cells[5] as number) === (cells[8] as number),
  `${(cells[3] as number) + (cells[4] as number) + (cells[5] as number)} vs ${cells[8]}`);

// ── extras=0 では 総支給 = pay.gross（後方一致）──
{
  const c0 = payrollCsvCells({ ...baseRow, pay: samplePay0, extrasTotal: 0, net: PAY_NET0 });
  check("extras=0 なら 総支給 = pay.gross", c0[8] === samplePay0.gross, String(c0[8]));
  check("extras=0 でも 控除計 = 総支給 − 差引",
    (c0[6] as number) === (c0[8] as number) - (c0[9] as number), `${c0[6]}`);
}

// ── ★裁定303 追補1: golden（玲奈）で extras→gross 内在を payOf で実証し、CSV の総支給＝gross（二重加算なし）を係留 ──
{
  const reina = payOf(REINA_INPUT), plus = payOf({ ...REINA_INPUT, extrasTotal: 1000 });
  check("★golden: extras 1,000 → payOf の gross が 1,000 増える（1,387,150→1,388,150）・源泉は +102・net は +898", reina.gross === 1387150 && plus.gross === 1388150 && plus.withholding - reina.withholding === 102 && plus.net - reina.net === 898, `${reina.gross}→${plus.gross}`);
  const rowR = payrollCsvCells({ castName: "玲奈", taxMode: "委託", period: "2026-09", pay: reina, extrasTotal: 0, net: reina.net, paidTotal: 0 });
  const rowP = payrollCsvCells({ castName: "玲奈", taxMode: "委託", period: "2026-09", pay: plus, extrasTotal: 1000, net: plus.net, paidTotal: 0 });
  check("★golden: CSV 総支給＝gross（1,387,150／1,388,150＝+1,000 のみ・+2,000 にならない）・控除計＝総支給−差引が両方で恒等", rowR[8] === 1387150 && rowP[8] === 1388150 && (rowR[6] as number) === (rowR[8] as number) - (rowR[9] as number) && (rowP[6] as number) === (rowP[8] as number) - (rowP[9] as number), `${rowR[8]}/${rowP[8]}`);
}

// ── ★251（Agoora 2026-11-29・案 B）: 日払い済みは「控除計」に入れず、一覧・上の合計・CSV に列を分けて出す。総支給 − 控除計 − 日払い済み ＝ 差引。払う額（pay.ts の式）は変えない ──
{
  const base = payOf(REINA_INPUT); // 日払いなし（golden）
  const adv = payOf({ ...REINA_INPUT, dailyPaidGross: 40000, dailyWithheld: 0, dailySettlementGross: 0, dailyAdvanceGross: 40000 }); // 前払 40,000（課税ベースは変えない）
  const stl = payOf({ ...REINA_INPUT, dailyPaidGross: 30000, dailyWithheld: 2552, dailySettlementGross: 30000, dailyAdvanceGross: 0 }); // 日次精算 30,000（課税ベースから除く）
  const idn = (p: typeof base) => p.gross - totalDeductionsOf(p) - dailyPaidOf(p); // 一覧・CSV の 3 つの列から出す数
  check("★251(1) 式は変えていない: golden（wage 5931・源泉 125,802・差引 1,208,848）・前払 40,000 の人は控除計が日払いなしと同じ・差引だけ 40,000 小さい・日払い済みの読み 0／40,000／30,000",
    base.wage === 5931 && base.withholding === 125802 && base.net === 1208848 && totalDeductionsOf(adv) === totalDeductionsOf(base) && adv.net === base.net - 40000
    && dailyPaidOf(base) === 0 && dailyPaidOf(adv) === 40000 && dailyPaidOf(stl) === 30000 && dailyPaidOf(null) === 0 && dailyPaidOf({}) === 0,
    JSON.stringify({ ded0: totalDeductionsOf(base), dedA: totalDeductionsOf(adv), netA: adv.net, netS: stl.net }));
  check("★251(2) 行ごと: 総支給 − 控除計 − 日払い済み ＝ 差引（日払いなし・前払・日次精算の 3 人・調整の超過なし）",
    [base, adv, stl].every((p) => p.adjustOverflow === 0 && idn(p) === p.net), JSON.stringify([base, adv, stl].map((p) => [idn(p), p.net])));
  const rowOf = (name: string, p: typeof base): PayrollCsvRow => ({ castName: name, taxMode: "委託", period: "2026-11", pay: p, extrasTotal: 0, net: p.net, paidTotal: 0 });
  const c11 = payrollCsvCells(rowOf("前払", adv));
  check("★251(3) CSV の固定の 11 列は今のまま: 控除計の列（7 列目）は日払い済みを含まない・セルは 11 個",
    c11.length === 11 && c11[6] === totalDeductionsOf(adv) && c11[6] === payrollCsvCells(rowOf("なし", base))[6] && c11[9] === adv.net, JSON.stringify(c11));
  const csvD = buildPayrollCsv([rowOf("なし", base), rowOf("前払", adv), rowOf("精算", stl)]).slice(1).split("\r\n").map((l) => l.split(","));
  check("★251(4) 日払い済みの人がいる月の CSV: 見出しの終わりに「日払い済み」（12 列）・値は 0／40000／30000・どの行も 総支給 − 控除計 − 日払い済み ＝ 差引・固定の 11 列の見出しは今のまま",
    csvD[0].length === 12 && csvD[0][11] === "日払い済み" && csvD[0].slice(0, 11).join("|") === PAYROLL_CSV_HEADER.join("|")
    && csvD[1][11] === "0" && csvD[2][11] === "40000" && csvD[3][11] === "30000"
    && csvD.slice(1).every((c) => c.length === 12 && Number(c[8]) - Number(c[6]) - Number(c[11]) === Number(c[9])), JSON.stringify(csvD));
  const csvN = buildPayrollCsv([rowOf("なし", base), baseRow]);
  check("★251(5) 日払い済みの人が 1 人もいない月の CSV は今までと 1 バイトも変わらない（列を足さない・見出し 11 列・「日払い済み」の字が無い）",
    !csvN.includes("日払い済み") && csvN.slice(1).split("\r\n")[0] === PAYROLL_CSV_HEADER.join(",") && csvN.split("\r\n").every((l) => l.split(",").length === 11), csvN.slice(0, 120));
  const withGE = { ...adv, guarantee: { spans: [{ from: "2026-11-01", to: null, base: 3000 }], baseHours: 1, basePay: 3000, guaHours: 1, guaPay: 3000 }, employeeDeductions: [{ label: "住民税", amount: 8000, kind: "resident_tax" }] };
  const headGE = buildPayrollCsv([rowOf("全部", withGE as typeof adv)]).slice(1).split("\r\n")[0];
  check("★251(6) 「時給内訳」「社員の控除」の列がある月も、日払い済みはいちばん終わり（今ある列の位置を動かさない）",
    headGE === [...PAYROLL_CSV_HEADER, "時給内訳", "社員の控除", "日払い済み"].join(","), headGE);
  const three = [base, adv, stl];
  const kpi = kpiOfDraftRows(three.map((p) => ({ net: p.net, breakdown: { pay: p, extras: [] } })));
  const sum = runSummaryOf(three.map((p) => ({ net: p.net, breakdown_json: { pay: p } })));
  const dedSum = three.reduce((a, p) => a + totalDeductionsOf(p), 0);
  check("★251(7) 上の合計（下書き＝kpiOfDraftRows・確定済み＝runSummaryOf）: 日払い済みの和 70,000・控除計の和は日払い済みを含まない・支給総額 − 控除合計 − 日払い済み ＝ 差引支給額・下書きと確定済みで同じ数",
    kpi.daily === 70000 && sum.daily === 70000 && kpi.ded === dedSum && sum.ded === dedSum && kpi.gross - kpi.ded - kpi.daily === kpi.net && sum.gross - sum.ded - sum.daily === sum.net
    && kpi.gross === sum.gross && kpi.net === sum.net && runSummaryOf([{ net: 0, breakdown_json: { pay: {} } }]).daily === 0 && kpiOfDraftRows([{ net: 10 }]).daily === 0,
    JSON.stringify({ kpi, sum }));
  const bdA = breakdownLinesOf({ pay: adv });
  check("★251(8) 右の明細の「控除合計」（日払い済みの行を含む）＝一覧の「控除計」＋「日払い済み」・明細の行の和の差引は変わらない",
    bdA.dedTotal === totalDeductionsOf(adv) + dailyPaidOf(adv) && bdA.ded.some((l) => l.key === "dailyPaid" && l.amount === 40000) && bdA.net === adv.net && breakdownLinesOf({ pay: base }).dedTotal === totalDeductionsOf(base),
    JSON.stringify({ bd: bdA.dedTotal, list: totalDeductionsOf(adv), daily: dailyPaidOf(adv) }));
  // 調整の超過（adjustOverflow・264-11）がある人は、今までも「総支給 − 控除計 ≠ 差引」（超過の額だけずれる）。日払い済みの列を足してもそのずれは同じ額のまま（直していない＝払う額の式に触らない）
  const adjRow = (amount: number): AdjustmentRow => ({ castId: "c", kind: "fixed", amount, rateBp: null, beforeWithholding: false, showDetail: true, reason: "t" });
  const over0 = payOf({ ...REINA_INPUT, adjustments: [adjRow(base.net + 1152)] }); // 日払いなし・超過 1,152
  const overD = payOf({ ...REINA_INPUT, dailyPaidGross: 40000, dailyWithheld: 0, dailySettlementGross: 0, dailyAdvanceGross: 40000, adjustments: [adjRow(adv.net + 1152)] }); // 前払 40,000・超過 1,152
  check("★251(9) 調整の超過がある人: 差引 0・超過 1,152・総支給 − 控除計 − 日払い済み ＝ 差引 − 超過（−1,152）＝日払いの無い人の今のずれと同じ額",
    over0.net === 0 && over0.adjustOverflow === 1152 && idn(over0) === -1152 && overD.net === 0 && overD.adjustOverflow === 1152 && idn(overD) === overD.net - overD.adjustOverflow && idn(overD) === -1152,
    JSON.stringify({ o0: [over0.net, over0.adjustOverflow, idn(over0)], oD: [overD.net, overD.adjustOverflow, idn(overD)] }));
  const neg = payOf({ ...REINA_INPUT, dailyPaidGross: base.net + 5000, dailyWithheld: 0, dailySettlementGross: 0, dailyAdvanceGross: base.net + 5000 }); // 日払いが差引を 5,000 超える（調整なし＝床なし）
  check("★251(10) 日払い済みが差引を超える人（調整なし）: 差引は −5,000 のまま・総支給 − 控除計 − 日払い済み ＝ 差引",
    neg.net === -5000 && neg.adjustOverflow === 0 && idn(neg) === neg.net, JSON.stringify({ net: neg.net, idn: idn(neg) }));
  const adjSrc = fs.readFileSync("lib/nox/payroll/adjust.ts", "utf8");
  const tdAt = adjSrc.indexOf("export function totalDeductionsOf(");
  const tdBody = tdAt < 0 ? "" : adjSrc.slice(tdAt, adjSrc.indexOf("\n}\n", tdAt)); // 関数の本文だけ（次の関数の注は見ない）
  const pbSrc = fs.readFileSync("app/(manage)/payroll/payroll-board.tsx", "utf8"), cssSrc = fs.readFileSync("app/globals.css", "utf8");
  check("★251(11) 配線: 控除計の式（totalDeductionsOf）に日払い済みを足していない・一覧は dailyPaidOf(pay) の列（1,280px 以上・日払い済みの人がいる月だけ）と差引支給の下の小さい字（1,279px 以下）・上の合計に 1 行",
    tdBody.includes("z(p.adjBefore) + z(p.adjAfter)") && !tdBody.includes("dailyPaid") && adjSrc.includes("export function dailyPaidOf(")
    && pbSrc.includes("const daily = dailyPaidOf(pay);") && pbSrc.includes("const under1280 = useNarrow(1280);") && pbSrc.includes("const dailyColOn = !under1280 && (rows ?? []).some((r) => dailyPaidOf(r.breakdown?.pay) > 0);")
    && pbSrc.includes('{dailyColOn && <th className="fold"') && pbSrc.includes('data-daily-paid-head="1">日払い済み</th>') && pbSrc.includes('{dailyColOn && <td className="fold"')
    && pbSrc.includes('<small className="nox-paydaily" data-daily-paid-sub={daily}>日払い済み −{daily.toLocaleString()}</small>') && pbSrc.includes("{kpi && kpi.daily > 0 && (") && pbSrc.includes('data-kpi-daily-paid={kpi.daily}>日払い済み <span className="num">−¥{kpi.daily.toLocaleString()}</span></div>') && pbSrc.includes('<span data-kpi-daily-note="1">日払い済みは控除合計に入れていません（差引支給額から別に引いています）。</span>')
    && cssSrc.includes(".nox-paydaily { display: none; }") && cssSrc.includes("@media (max-width: 1279px) { .nox-paytable.v365 .nox-paydaily { display: block;")
    && pbSrc.includes("const ded = pay ? totalDeductionsOf(pay) : null;"));
}

// ── 状態写像 ──
check("状態: Σpay=0 → 未払", payrollRowStatus(0, 84000) === "未払");
check("状態: 0<Σpay<net → 一部", payrollRowStatus(40000, 84000) === "一部");
check("状態: Σpay=net → 支払済", payrollRowStatus(84000, 84000) === "支払済");
check("状態: Σpay>net → 支払済", payrollRowStatus(90000, 84000) === "支払済");
check("状態: net=0 かつ Σpay=0 → 支払済（引く額なし）", payrollRowStatus(0, 0) === "支払済");
check("状態セル(cells[10]) が写像と一致", cells[10] === payrollRowStatus(0, NET));

// ── BOM / CRLF / 空run ──
const csvEmpty = buildPayrollCsv([]);
check("BOM 先頭（\\uFEFF）", csvEmpty.charCodeAt(0) === 0xfeff, String(csvEmpty.charCodeAt(0)));
check("空run = ヘッダ1行のみ（BOM 除いて1行・末尾改行なし）",
  csvEmpty.slice(1) === PAYROLL_CSV_HEADER.join(","), JSON.stringify(csvEmpty.slice(1)));

const csv = buildPayrollCsv([baseRow, { ...baseRow, castName: "二人目", paidTotal: NET }]);
check("CRLF 区切り", csv.split("\r\n").length === 3, String(csv.split("\r\n").length)); // header + 2 rows
check("2行目 状態 = 支払済（paidTotal=net）", csv.split("\r\n")[2].endsWith(",支払済"), csv.split("\r\n")[2]);

// ── CSV エスケープ（カンマ/引用符）──
{
  const csvE = buildPayrollCsv([{ ...baseRow, castName: 'a,b"c' }]);
  const line = csvE.split("\r\n")[1];
  check("カンマ/引用符を含む名は quote＋二重化", line.startsWith('"a,b""c",'), line.slice(0, 20));
}

if (fails.length) {
  console.error(`verify:nox-payroll-csv FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-payroll-csv ALL PASS (${pass} assertions)`);
