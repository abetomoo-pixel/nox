/*
 * verify:nox-report-newrepeat — 門 18a（相談役 12/14 夜 13-2 の 3・13-3＝食い違い 487）：日報の新規・リピートを「人」で数える純関数 reportNewRepeatOf。
 *  DB に触れない。前の来店の集合は画面が closed の伝票だけから作る（配線を字で見る）。
 *  (1) 前の伝票が void だけの客 → 新規　(2) 前の伝票が open（未会計）だけの客 → 新規　(3) 前の伝票が closed の客 → リピート
 *  (4) 前の伝票の 2 人目（check_customers の position 1）だった客 → リピート　(5) 当日の伝票の 2 人目だけで来た新しい客 → 新規に 1 人
 *  (6) 同じ客が当日 2 回 → 1 人　(7) お客様の居ない組は人に入れず別に数える　(8) 配線　(9) 累計利用額の札（0330 の旗）
 *  使い方: npm run verify:nox-report-newrepeat
 */
import fs from "node:fs";
import { checkMembersOf, reportNewRepeatOf, type DayCheck } from "../lib/nox/report/new-repeat";
import { analyticsNomWindowOf, noCustNomCountOf, noCustNomNoteOf, type NomRow } from "../lib/nox/analytics/no-cust-nom";
import { MIG_0330_APPLIED, __set0330ForTest, mig0330On, totalSpendLabelOf } from "../lib/nox/rules-0175/flag";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const J = JSON.stringify;
const src = (p: string) => fs.readFileSync(p, "utf8");

// 前の来店の集合を、伝票の行から画面と同じ規則で作る（closed の伝票だけ・1 人目と check_customers の全員）
type PrevCheck = { status: "closed" | "void" | "open"; customerId: string | null; members: string[] };
const prevSetOf = (rows: PrevCheck[]) => new Set(rows.filter((r) => r.status === "closed").flatMap((r) => checkMembersOf(r.customerId, r.members)));

const prev: PrevCheck[] = [
  { status: "void", customerId: "v", members: ["v"] },            // (1)
  { status: "open", customerId: "o", members: ["o"] },            // (2)
  { status: "closed", customerId: "c", members: [] },             // (3)（0153 より前の形＝check_customers なし）
  { status: "closed", customerId: "a", members: ["a", "s"] },     // (4) s は 2 人目
];
const P = prevSetOf(prev);
const day = (customerId: string | null, members: string[]): DayCheck => ({ customerId, members });
const one = (d: DayCheck[]) => reportNewRepeatOf(d, P);

check("nr(1) 前の伝票が void だけの客 → 新規", J(one([day("v", ["v"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(2) 前の伝票が open（未会計）だけの客 → 新規", J(one([day("o", ["o"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(3) 前の伝票が closed の客 → リピート（1 人目だけの古い伝票でも）", J(one([day("c", ["c"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 0 }));
check("nr(4) 前の伝票の 2 人目だった客 → リピート", J(one([day("s", ["s"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 0 }));
check("nr(5) 当日の伝票の 2 人目だけで来た新しい客 → 新規に 1 人（1 人目はリピート）", J(one([day("c", ["c", "n"])])) === J({ newCust: 1, repeatCust: 1, noCustGroups: 0 }));
check("nr(6) 同じ客が当日 2 回 → 1 人", J(one([day("n", ["n"]), day("n", ["n"])])) === J({ newCust: 1, repeatCust: 0, noCustGroups: 0 }));
check("nr(7) お客様の居ない組は人に入れず別に数える・1 人目と check_customers の重なりは 1 人", J(one([day(null, []), day(null, []), day("a", ["a"])])) === J({ newCust: 0, repeatCust: 1, noCustGroups: 2 })
  && J(checkMembersOf("a", ["a", "b", null, "b"])) === J(["a", "b"]) && J(checkMembersOf(null, [])) === J([]));
check("nr(7b) 当日 0 件 → 0／0／0", J(reportNewRepeatOf([], new Set())) === J({ newCust: 0, repeatCust: 0, noCustGroups: 0 }));

const rb = src("app/(manage)/report/report-board.tsx");
check("nr(8) 配線＝日報は reportNewRepeatOf で数える・前の伝票は checks と check_customers の両方を closed で絞る（487）・当日は check_customers も読む・字は「人」",
  rb.includes("const nr = reportNewRepeatOf(dayChecks, repeatSet);") /* ★便 8: 断られた時の null のため nr に受ける */
  && rb.includes('.in("customer_id", custIds).eq("status", "closed").lt("started_at", startIso)')
  && rb.includes('.select("customer_id, checks!inner(status, started_at)")') && rb.includes('.eq("checks.status", "closed").lt("checks.started_at", startIso)')
  && rb.includes('from("check_customers").select("check_id, customer_id").in("check_id", ids)')
  && rb.includes('["新規", preview.newCust === null ? "—" : `${preview.newCust}人`]') && rb.includes('["リピート", preview.repeatCust === null ? "—" : `${preview.repeatCust}人`]') && rb.includes("{preview.newCust}<small>人</small>") /* ★便 8: 断られた時は「—」 */
  && !rb.includes("const newCust = closed.length - repeatCust"));

// ★便 8（相談役 12/16 の 6・12/17 08:32 の 3）: 前の来店は関数 daily_report_repeat_ids 1 本・直読みに戻るのは関数が無い時（PGRST202／42883）だけ・ほかのエラーは戻らず「—」
{ const i = rb.indexOf('supabase.rpc("daily_report_repeat_ids", { p_store_id: storeId, p_before: startIso, p_customer_ids: custIds })');
  const j = rb.indexOf('else if (repErr.code === "PGRST202" || repErr.code === "42883") {', i);
  const k = rb.indexOf('} else { repeatFailed = true; console.error("daily_report_repeat_ids"', j);
  const seg = j > 0 && k > j ? rb.slice(j, k) : "";
  check("nr(8b) 前の来店は daily_report_repeat_ids 1 本・直読み（limit 1000 の 2 本）は関数が無い時の道の中だけ・ほかのエラーは repeatFailed で新規・リピートを null（「—」）",
    i > 0 && j > i && k > j && seg.split(".limit(1000)").length === 3 && rb.split(".limit(1000)").length === seg.split(".limit(1000)").length + (rb.slice(0, j).split(".limit(1000)").length - 1) + (rb.slice(k).split(".limit(1000)").length - 1)
    && !rb.slice(0, i).includes('.in("customer_id", custIds).eq("status", "closed")') && !rb.slice(k).includes('.in("customer_id", custIds).eq("status", "closed")')
    && rb.includes("const newCust = repeatFailed ? null : nr.newCust, repeatCust = repeatFailed ? null : nr.repeatCust;"));
}
check("nr(9) 0330 の旗＝true（便 3・12/15 に当てた後）・札は旗で切り替わる・顧客の詳細と一覧の窓は同じ関数",
  MIG_0330_APPLIED === true && mig0330On() && totalSpendLabelOf() === "累計利用額（人数で等分）"
  && (__set0330ForTest(false), totalSpendLabelOf() === "累計利用額（伝票の最初のお客様に全額）") && (__set0330ForTest(null), mig0330On())
  && src("app/(manage)/customers/[id]/customer-detail.tsx").includes("{totalSpendLabelOf()}") && src("app/(manage)/customers/customers-board.tsx").includes("custStatLabelsOf(period, totalSpendLabelOf())")); // ★便 11 紙 B（aec21de8）: 一覧の窓は期間の札の部品に札を渡す形

// ★門 18a の足し（相談役 12/14 夜便 2 D）: 分析 › キャスト の「客なし指名 N 件」＝お客様の居ない伝票の指名を直に数える
{
  // 例：K1＝お客様 2 人（customer_id X・check_customers に Y）の伝票に本指名 1 件／K2＝お客様の居ない伝票に場内 1 件／K3＝check_customers だけにお客様（customer_id なし）の同伴 1 件／K4＝お客様なし・フリー（nom_type free）
  const rows: NomRow[] = [
    { check_id: "K1", checks: { customer_id: "X", nom_type: "hon" } },
    { check_id: "K2", checks: { customer_id: null, nom_type: "jonai" } },
    { check_id: "K3", checks: { customer_id: null, nom_type: "dohan" } },
    { check_id: "K4", checks: { customer_id: null, nom_type: "free" } },
  ];
  const members = new Set(["K1", "K3"]);
  const noCust = noCustNomCountOf(rows, members);
  // 0330 の後の主要客：K1 は X と Y に 1 回ずつ（2）・K3 は Z に 1（1）＝和 3。指名件数（本・場内・同伴）＝3。前の引き算 3−3＝0 で「全指名が客に紐付いています」と誤る
  const oldDrop = 3 - (2 + 1);
  check("d(1) お客様 2 人の伝票と客なしの伝票が混ざる月：直に数えると客なし 1 件（前の引き算は 0＝誤り）", noCust === 1 && oldDrop === 0, { noCust, oldDrop });
  check("d(2) check_customers だけにお客様が居る伝票は客なしに入れない・本指名／場内／同伴のほかは数えない", noCustNomCountOf([rows[2], rows[3]], members) === 0);
  check("d(3) 注の字：客なしあり／全部紐付き／指名なし／読めない時は出さない", noCustNomNoteOf(1, 3) === "※客なし指名 1 件は対象外（お客様を登録していない伝票）。" && noCustNomNoteOf(0, 3) === "※全指名が客に紐付いています。" && noCustNomNoteOf(0, 0) === "※この月の指名はありません。" && noCustNomNoteOf(null, 3) === null);
  check("d(4) 窓＝[月初 締めの時刻, 翌月初 締めの時刻)（12 月は翌年 1 月）", JSON.stringify(analyticsNomWindowOf("2026-12", "06:00")) === JSON.stringify({ from: "2026-12-01T06:00:00+09:00", to: "2027-01-01T06:00:00+09:00" }) && analyticsNomWindowOf("2026-03", "05:30").to === "2026-04-01T05:30:00+09:00");
  const board = fs.readFileSync("app/(manage)/analytics/analytics-board.tsx", "utf8");
  check("d(5) 画面は引き算をやめた（selTotalNom − custSum が無い）・直の読みと注の関数を使う", !/selTotalNom - custSum/.test(board) && board.includes("noCustNomCountOf(") && board.includes("noCustNomNoteOf(noCust, selTotalNom)") && board.includes('.eq("checks.status", "closed")'));
}

if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log("verify:nox-report-newrepeat ALL PASS (" + pass + " assertions)");
