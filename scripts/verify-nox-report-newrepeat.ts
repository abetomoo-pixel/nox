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
  rb.includes("reportNewRepeatOf(dayChecks, repeatSet)")
  && rb.includes('.in("customer_id", custIds).eq("status", "closed").lt("started_at", startIso)')
  && rb.includes('.select("customer_id, checks!inner(status, started_at)")') && rb.includes('.eq("checks.status", "closed").lt("checks.started_at", startIso)')
  && rb.includes('from("check_customers").select("check_id, customer_id").in("check_id", ids)')
  && rb.includes('["新規", `${preview.newCust}人`]') && rb.includes('["リピート", `${preview.repeatCust}人`]') && rb.includes("{preview.newCust}<small>人</small>")
  && !rb.includes("const newCust = closed.length - repeatCust"));

check("nr(9) 0330 の旗＝false（当てる前）・札は旗で切り替わる・顧客の詳細と一覧の窓は同じ関数",
  MIG_0330_APPLIED === false && !mig0330On() && totalSpendLabelOf() === "累計利用額（伝票の最初のお客様に全額）"
  && (__set0330ForTest(true), totalSpendLabelOf() === "累計利用額（人数で等分）") && (__set0330ForTest(null), !mig0330On())
  && src("app/(manage)/customers/[id]/customer-detail.tsx").includes("{totalSpendLabelOf()}") && src("app/(manage)/customers/customers-board.tsx").includes("{totalSpendLabelOf()}"));

if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log("verify:nox-report-newrepeat ALL PASS (" + pass + " assertions)");
