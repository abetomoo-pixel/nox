/*
 * verify:nox-referrer-wh-234 — #234（【重大】の残り・裁定512-16a の続き）支払の窓で「給与側で源泉」の紹介者の区分を直すよう促す赤の 1 行。DB 不触（純関数＋逐語 grep）。
 *  ① employeeWhCount＝未払のうち区分 employee の数・null は 0
 *  ② 文＝件数・「源泉 0」・直し先（源泉なし／外交員報酬）・顧問税理士
 *  ③ referrers-board＝未払一覧の下に赤の 1 行・支払のボタンは止めない（disabled の条件は不変）・選べない（512-16a）は不変
 *  ④ 支払の関数（0256 の referral_payout_pay）は払うときの紹介者の区分を読む・employee は 0（お金の式は変えていない）
 *  ★税の束（#234 (イ)・税理士の答え 12/2・決め 6-A／6-C）: ② の文を「給与に含めて源泉」に張り替え・③-3 を「スタッフ（所属を選んだ人）だけ選べる」に張り替え・⑤ 月の紹介料の合計（純関数と配線）を足す
 */
import fs from "node:fs";
import { employeeWhCount, employeeWhPayText, employeeWhSelectableOf, jstMonthBoundsOf, staffReferralMonthOf, staffReferralMonthText, WH_EMPLOYEE_ERR } from "../lib/nox/master/referrer-wh";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// ①
check("234(1-1) 区分 employee の数", employeeWhCount([{ withholding_category: "employee" }, { withholding_category: "none" }, { withholding_category: "salesperson" }, { withholding_category: "employee" }]) === 2);
check("234(1-2) null・空は 0", employeeWhCount(null) === 0 && employeeWhCount(undefined) === 0 && employeeWhCount([]) === 0);

// ②
const tx = employeeWhPayText(2);
check("234(2-1) 文＝件数・源泉 0・雇われている人は給与に含めて源泉・手入力・雇われていない人は区分を直す・顧問税理士（税の束 (イ)）", tx.includes("2 件") && tx.includes("源泉 0 で支払います") && tx.includes("その人の給与に含めて源泉を引いてください") && tx.includes("「源泉所得税」の手入力") && tx.includes("雇われていない人なら") && tx.includes("顧問税理士") && !tx.includes("「源泉なし」か「外交員報酬」に直してください"));

// ③
const rb = src("app/(manage)/master/referrers/referrers-board.tsx");
check("234(3-1) 未払一覧の下に赤の 1 行（employeeN > 0 のとき）", rb.includes("const employeeN = employeeWhCount(unpaid);") && rb.includes("{employeeN > 0 && <div data-wh-employee={employeeN}><Message kind=\"error\">{employeeWhPayText(employeeN)}</Message></div>}"));
check("234(3-2) 支払のボタンの disabled は不変（止めない）", rb.includes('<button type="button" className="nox-btn" disabled={payBusy || sel.size === 0} onClick={() => void payBulk()}>選択をまとめて支払う</button>') && rb.includes("disabled={payBusy} onClick={() => void payOne(u.payout_id)}"));
check("234(3-3) 「給与側で源泉」はスタッフ（所属を選んだ人）だけ選べる（決め 6-C）・外部／所属なし／名簿に無い所属（キャスト・退店）は選べない", rb.includes('const WH_SELECTABLE = WH.filter(([k]) => k !== "employee");') && rb.includes("const whOptions = whEmployeeOk ? WH : WH_SELECTABLE;") && rb.includes("options={whOptions}") && rb.includes('if (fWh === "employee" && !employeeWhSelectableOf(fKind, fMember, memberIds)) { setFMsg(WH_EMPLOYEE_ERR); return; }')
  && employeeWhSelectableOf("staff", "m1", ["m1", "m2"]) && !employeeWhSelectableOf("external", "m1", ["m1"]) && !employeeWhSelectableOf("staff", "", ["m1"]) && !employeeWhSelectableOf("staff", "c9", ["m1"]) && WH_EMPLOYEE_ERR.includes("区分「スタッフ」で所属を選んだ人"));

// ④
const m256 = src("supabase/migrations/0256_resv_bulk_referral_322_141_233.sql");
check("234(4-1) 支払の関数は払うときの区分を読む・employee は 0（0256）", m256.includes("select withholding_category into v_cat from public.referrers where id = v_p.referrer_id;") && m256.includes("v_wh := 0;   -- employee＝給与側で源泉／none＝0"));

// ⑤ 月の紹介料の合計（決め 6-A・読むだけ）
const sm = staffReferralMonthOf([{ id: "r1", kind: "staff", membership_id: "m1" }, { id: "r2", kind: "external", membership_id: null }, { id: "r3", kind: "staff", membership_id: "m1" }],
  [{ referrer_id: "r1", amount: 3000, withholding: 0, status: "paid" }, { referrer_id: "r3", amount: 2000, withholding: 0, status: "paid" }, { referrer_id: "r2", amount: 9000, withholding: 0, status: "paid" }, { referrer_id: "r1", amount: 500, withholding: 0, status: "voided" }]);
check("234(5-1) 所属ごとに足す（区分「スタッフ」だけ・paid だけ・外部は入れない）", JSON.stringify(sm) === JSON.stringify({ m1: { n: 2, total: 5000, withheld: 0 } }));
const st = staffReferralMonthText(sm.m1) ?? "";
check("234(5-2) 1 行＝額・件数・源泉 0・給与に含めて・手入力・NOX は足さない／0 円は出さない", st.includes("¥5,000") && st.includes("2 件") && st.includes("源泉 0 で支払済み") && st.includes("給与に含めて") && st.includes("「源泉所得税」の手入力") && st.includes("NOX は給与に足しません") && staffReferralMonthText(null) === null && staffReferralMonthText({ n: 1, total: 0, withheld: 0 }) === null);
check("234(5-3) JST の月の境目（12 月→翌年 1 月）", JSON.stringify(jstMonthBoundsOf("2026-12")) === JSON.stringify({ from: "2026-12-01T00:00:00+09:00", to: "2027-01-01T00:00:00+09:00" }));
const swp = src("app/(manage)/staff/staff-work-panel.tsx");
check("234(5-4) 給与 › スタッフの開いた行に出す（店の画面だけ・業務委託は出さない・referral_payouts は paid と paid_at の月で読む）", swp.includes('supabase.from("referral_payouts").select("referrer_id, amount, withholding, status").eq("status", "paid").gte("paid_at", b.from).lt("paid_at", b.to)') && swp.includes('r.contract?.contract_kind !== "contractor" && staffReferralMonthText(refMonth[r.m.id])'));

if (fails.length) { console.error(`verify:nox-referrer-wh-234 NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-referrer-wh-234 OK ${pass} checks（#234 支払の窓の区分の促し）`);
