/*
 * verify:nox-paykind-pair — 食い違い 102（2026-12-01）：給与の形を雇用形態で絞るかの係留（DB 不触・純関数とファイルを読むだけ）。
 *   npx tsx scripts/verify-nox-paykind-pair.ts（env 不要）。
 *   線＝staff_contract_set（0176:473・本番の写し live_1129 も同じ）の `(v_kind = 'contractor') <> (v_pk in ('daily','monthly_fixed'))` で 'bad pay_kind for contract'。
 *
 *  (1) payKindOptsOf: どの雇用形態でも、出す候補はすべて関数の線を通る・関数が通す形はすべて候補にある
 *  (2) payKindForContractOf: 候補にある形はそのまま・無い形は候補の先頭（委託＝日給・雇用＝時給）
 *  (3) 招待の道（inviteContractOf）も、候補の組はすべて通す・額の列名は payAmountKeyOf（月額固定は monthly）
 *  (4) 画面: 追加の窓（staff-board）・給与 › スタッフ（staff-work-panel）・編集の窓（staff-work-section）が payKindOptsOf で候補を出し、
 *      雇用形態を変えたら形を合わせ、patch の額の列名は payAmountKeyOf。時給・日給・月給を並べた固定の候補は残っていない
 *  逆テスト（手動・1 回）: staff-board の給与の形の options を [["hourly","時給"],["daily","日給"],["monthly","月給"]] に戻す→ pk(4-1) が赤・戻して緑。
 */
import fs from "node:fs";
import path from "node:path";
import { CONTRACT_KIND_OPTS, payAmountKeyOf, payKindForContractOf, payKindOptsOf } from "../lib/nox/staff/work";
import { inviteContractOf } from "../lib/nox/people/invite";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
const dbAllows = (kind: string, pk: string) => (kind === "contractor") === (pk === "daily" || pk === "monthly_fixed"); // 0176:473 の線
const ALL_PK = ["hourly", "monthly", "daily", "monthly_fixed"];

// (1)
for (const [kind] of CONTRACT_KIND_OPTS) {
  const opts = payKindOptsOf(kind).map(([k]) => k);
  check(`pk(1-1) ${kind}: 候補はすべて関数の線を通る`, opts.every((pk) => dbAllows(kind, pk)), opts.join(","));
  check(`pk(1-2) ${kind}: 関数が通す形はすべて候補にある`, ALL_PK.filter((pk) => dbAllows(kind, pk)).every((pk) => opts.includes(pk)), opts.join(","));
}
check("pk(1-3) 委託＝日給・月額固定／雇用＝時給・月給（名前）", JSON.stringify(payKindOptsOf("contractor")) === JSON.stringify([["daily", "日給"], ["monthly_fixed", "月額固定"]]) && JSON.stringify(payKindOptsOf("parttime")) === JSON.stringify([["hourly", "時給"], ["monthly", "月給"]]) && JSON.stringify(payKindOptsOf("employee")) === JSON.stringify([["hourly", "時給"], ["monthly", "月給"]]));

// (2)
for (const [kind] of CONTRACT_KIND_OPTS) for (const pk of ALL_PK) {
  const got = payKindForContractOf(kind, pk);
  const want = dbAllows(kind, pk) ? pk : payKindOptsOf(kind)[0][0];
  check(`pk(2-1) payKindForContractOf(${kind}, ${pk}) = ${want}`, got === want, got);
}
check("pk(2-2) 雇用→委託で時給は日給へ・委託→雇用で日給は時給へ", payKindForContractOf("contractor", "hourly") === "daily" && payKindForContractOf("parttime", "daily") === "hourly" && payKindForContractOf("employee", "monthly_fixed") === "hourly");

// (3)
for (const [kind] of CONTRACT_KIND_OPTS) for (const [pk] of payKindOptsOf(kind)) {
  const r = inviteContractOf({ contract_kind: kind, pay_kind: pk, amount: "1500" });
  check(`pk(3-1) 招待: ${kind}×${pk} は通り、額は ${payAmountKeyOf(pk)} 列`, r.error === null && r.contract !== null && r.contract[payAmountKeyOf(pk)] === 1500, r.error ?? "");
}
check("pk(3-2) payAmountKeyOf: 月額固定と月給は monthly・日給は daily・時給は hourly", payAmountKeyOf("monthly_fixed") === "monthly" && payAmountKeyOf("monthly") === "monthly" && payAmountKeyOf("daily") === "daily" && payAmountKeyOf("hourly") === "hourly");

// (4)
const root = process.cwd(); // repo の頭で走らせる（ほかの verify と同じ）
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const sb = src("app/(manage)/staff/staff-board.tsx");
const swp = src("app/(manage)/staff/staff-work-panel.tsx");
const sws = src("components/nox/staff-work-section.tsx");
const FIXED3 = '[["hourly", "時給"], ["daily", "日給"], ["monthly", "月給"]]';
check("pk(4-1) 追加の窓: 給与の形の候補は payKindOptsOf(aWork.contract_kind)", sb.includes('options={payKindOptsOf(aWork.contract_kind)} ariaLabel="給与の形"'));
check("pk(4-2) 追加の窓: 雇用形態を変えたら payKindForContractOf で形を合わせる", sb.includes("setAWork({ ...aWork, contract_kind: v, pay_kind: payKindForContractOf(v, aWork.pay_kind) })"));
check("pk(4-3) 追加の窓: 額の列名は payAmountKeyOf", sb.includes("[payAmountKeyOf(aWork.pay_kind)]: n"));
check("pk(4-4) 給与 › スタッフ: 候補は payKindOptsOf(contractForm.contract_kind)・雇用形態を変えたら合わせる", swp.includes('options={payKindOptsOf(contractForm.contract_kind)} ariaLabel="給与の形"') && swp.includes("setContractForm({ ...contractForm, contract_kind: v, pay_kind: payKindForContractOf(v, contractForm.pay_kind) })"));
check("pk(4-5) 給与 › スタッフ: 額の列名は payAmountKeyOf（開くときも保存のときも）", swp.includes("[payAmountKeyOf(contractForm.pay_kind)]: n") && swp.includes('const amt = payAmountKeyOf(pk) === "monthly"'));
check("pk(4-6) 編集の窓: 今までどおり payKindOptsOf で絞る", sws.includes('options={payKindOptsOf(form.contract_kind)} ariaLabel="給与の形"'));
check("pk(4-7) 時給・日給・月給を並べた固定の候補が残っていない（3 画面）", !sb.includes(FIXED3) && !swp.includes(FIXED3) && !sws.includes(FIXED3) && !swp.includes("PAY_KIND_OPTS"));

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-paykind-pair OK (${pass} checks)`);
