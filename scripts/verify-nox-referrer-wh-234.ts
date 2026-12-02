/*
 * verify:nox-referrer-wh-234 — #234（【重大】の残り・裁定512-16a の続き）支払の窓で「給与側で源泉」の紹介者の区分を直すよう促す赤の 1 行。DB 不触（純関数＋逐語 grep）。
 *  ① employeeWhCount＝未払のうち区分 employee の数・null は 0
 *  ② 文＝件数・「源泉 0」・直し先（源泉なし／外交員報酬）・顧問税理士
 *  ③ referrers-board＝未払一覧の下に赤の 1 行・支払のボタンは止めない（disabled の条件は不変）・選べない（512-16a）は不変
 *  ④ 支払の関数（0256 の referral_payout_pay）は払うときの紹介者の区分を読む・employee は 0（お金の式は変えていない）
 */
import fs from "node:fs";
import { employeeWhCount, employeeWhPayText } from "../lib/nox/master/referrer-wh";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// ①
check("234(1-1) 区分 employee の数", employeeWhCount([{ withholding_category: "employee" }, { withholding_category: "none" }, { withholding_category: "salesperson" }, { withholding_category: "employee" }]) === 2);
check("234(1-2) null・空は 0", employeeWhCount(null) === 0 && employeeWhCount(undefined) === 0 && employeeWhCount([]) === 0);

// ②
const tx = employeeWhPayText(2);
check("234(2-1) 文＝件数・源泉 0・直し先・顧問税理士", tx.includes("2 件") && tx.includes("源泉 0 で支払われ") && tx.includes("「源泉なし」か「外交員報酬」") && tx.includes("顧問税理士"));

// ③
const rb = src("app/(manage)/master/referrers/referrers-board.tsx");
check("234(3-1) 未払一覧の下に赤の 1 行（employeeN > 0 のとき）", rb.includes("const employeeN = employeeWhCount(unpaid);") && rb.includes("{employeeN > 0 && <div data-wh-employee={employeeN}><Message kind=\"error\">{employeeWhPayText(employeeN)}</Message></div>}"));
check("234(3-2) 支払のボタンの disabled は不変（止めない）", rb.includes('<button type="button" className="nox-btn" disabled={payBusy || sel.size === 0} onClick={() => void payBulk()}>選択をまとめて支払う</button>') && rb.includes("disabled={payBusy} onClick={() => void payOne(u.payout_id)}"));
check("234(3-3) 「給与側で源泉」は選べない（512-16a）は不変", rb.includes('const WH_SELECTABLE = WH.filter(([k]) => k !== "employee");') && rb.includes('if (fWh === "employee") { setFMsg(WH_EMPLOYEE_ERR); return; }'));

// ④
const m256 = src("supabase/migrations/0256_resv_bulk_referral_322_141_233.sql");
check("234(4-1) 支払の関数は払うときの区分を読む・employee は 0（0256）", m256.includes("select withholding_category into v_cat from public.referrers where id = v_p.referrer_id;") && m256.includes("v_wh := 0;   -- employee＝給与側で源泉／none＝0"));

if (fails.length) { console.error(`verify:nox-referrer-wh-234 NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-referrer-wh-234 OK ${pass} checks（#234 支払の窓の区分の促し）`);
