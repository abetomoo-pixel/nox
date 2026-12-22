/*
 * verify:nox-paykind-pair — 食い違い 102（2026-12-01）：給与の形を雇用形態で絞るかの係留（DB 不触・純関数とファイルを読むだけ）。
 *   npx tsx scripts/verify-nox-paykind-pair.ts（env 不要）。
 *   線＝staff_contract_set（0176:473・本番の写し live_1129 も同じ）の `(v_kind = 'contractor') <> (v_pk in ('daily','monthly_fixed'))` で 'bad pay_kind for contract'。
 *   ★問い 102-1（起草・2026-12-01・docs/tmp/r102_1201）: 0268 で線を「委託＝日給・月額固定・時給／雇用＝時給・月給」に改める起草に合わせた（当てるまでは 0176 の線のまま＝この検査は起草の側）。
 *  (5) お金（式は変えていない・委託の時給の人が今の式でどう動くか）: staffPayOf＝時給×実働（固定手当は足さない）・確定の行（staffLaborRowOf）が 0237 の時給の検算と合う
 *  (6) 固定手当: 委託の時給は持たない（staffAllowanceAllowedOf・staffAllowanceDropOf・編集の窓と 給与 › スタッフ の欄）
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
import { CONTRACT_KIND_OPTS, payAmountKeyOf, payKindForContractOf, payKindOptsOf, staffAllowanceAllowedOf, staffAllowanceDropNoteOf, staffAllowanceDropOf } from "../lib/nox/staff/work";
import { INVITE_CONTRACT_PAIR_ERR, inviteContractOf } from "../lib/nox/people/invite";
import { staffPayOf } from "../lib/nox/staff/pay"; // ★問い 102-1（起草）: 式は変えない・委託の時給の動きを係留
import { staffLaborRowOf } from "../lib/nox/staff/labor";
import { buildV5Plan, setupPayBasisForKindOf, setupPayBasisMismatchTextOf, setupPayBasisOptsOf, setupPayKindOf, v5DefaultState, type V5Ctx } from "../lib/nox/setup/v5"; // ★束 N2（102 の初期設定）
import { MINE_SETTINGS_DEFAULT } from "../lib/nox/store/mine-settings";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
const dbAllows = (kind: string, pk: string) => (kind === "contractor" ? ["daily", "monthly_fixed", "hourly"] : ["hourly", "monthly"]).includes(pk); // 0268（起草）の線＝0176:473 を改める
const ALL_PK = ["hourly", "monthly", "daily", "monthly_fixed"];

// (1)
for (const [kind] of CONTRACT_KIND_OPTS) {
  const opts = payKindOptsOf(kind).map(([k]) => k);
  check(`pk(1-1) ${kind}: 候補はすべて関数の線を通る`, opts.every((pk) => dbAllows(kind, pk)), opts.join(","));
  check(`pk(1-2) ${kind}: 関数が通す形はすべて候補にある`, ALL_PK.filter((pk) => dbAllows(kind, pk)).every((pk) => opts.includes(pk)), opts.join(","));
}
check("pk(1-3) 委託＝日給・月額固定・時給／雇用＝時給・月給（名前・委託の先頭は日給のまま）", JSON.stringify(payKindOptsOf("contractor")) === JSON.stringify([["daily", "日給"], ["monthly_fixed", "月額固定"], ["hourly", "時給"]]) && JSON.stringify(payKindOptsOf("parttime")) === JSON.stringify([["hourly", "時給"], ["monthly", "月給"]]) && JSON.stringify(payKindOptsOf("employee")) === JSON.stringify([["hourly", "時給"], ["monthly", "月給"]]));

// (2)
for (const [kind] of CONTRACT_KIND_OPTS) for (const pk of ALL_PK) {
  const got = payKindForContractOf(kind, pk);
  const want = dbAllows(kind, pk) ? pk : payKindOptsOf(kind)[0][0];
  check(`pk(2-1) payKindForContractOf(${kind}, ${pk}) = ${want}`, got === want, got);
}
check("pk(2-2) 雇用→委託で時給は時給のまま・月給は日給へ・委託→雇用で日給は時給へ", payKindForContractOf("contractor", "hourly") === "hourly" && payKindForContractOf("contractor", "monthly") === "daily" && payKindForContractOf("parttime", "daily") === "hourly" && payKindForContractOf("employee", "monthly_fixed") === "hourly");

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
check("pk(4-8) 招待の道の組の検査は payKindOptsOf 1 か所（委託×時給も通る・委託×月給は断る）・文に月額固定と時給",
  inviteContractOf({ contract_kind: "contractor", pay_kind: "hourly", amount: "1800" }).contract?.hourly === 1800 && inviteContractOf({ contract_kind: "contractor", pay_kind: "monthly", amount: "1" }).error === INVITE_CONTRACT_PAIR_ERR
  && inviteContractOf({ contract_kind: "employee", pay_kind: "daily", amount: "1" }).error === INVITE_CONTRACT_PAIR_ERR && INVITE_CONTRACT_PAIR_ERR.includes("「日給」「月額固定」「時給」"));

// (5) お金（式は変えていない）: 委託の時給の人＝時給×実働・固定手当は足さない（0172 からの staffPayOf）・確定の行は 0237 の時給の検算（time_pay＝floor(時給×分÷60)・amount＝time_pay＋fixed・Σallowances＝fixed）と合う
const days = [{ bizDate: "2026-11-01", minutes: 301, open: false }, { bizDate: "2026-11-02", minutes: 240, open: false }];
const cH = { membership_id: "m", contract_kind: "contractor" as const, pay_kind: "hourly", hourly: 1800, fixed_allowance: 20000, tax_class: null, allowances: [{ name: "通勤", amount: 5000 }] };
const pH = staffPayOf(cH, days);
check("pk(5-1) 委託の時給: gross＝floor(1800×541÷60)＝16230・固定手当は足さない（手当が残っていても 0）", pH.timePay === 16230 && pH.fixed === 0 && pH.gross === 16230 && pH.base === undefined, JSON.stringify(pH));
check("pk(5-2) 源泉の区分を渡さない旧の呼び方は委託 10.21%（gross に）＝日給・月額固定の委託と同じ道", pH.withholding === Math.floor((16230 * 1021) / 10000) && pH.net === 16230 - pH.withholding, JSON.stringify(pH));
const pN = staffPayOf(cH, days, { kind: "none" });
check("pk(5-3) 区分 none（委託スタッフの既定・裁定434 ②）は源泉 0＝給与の形に依らない", pN.withholding === 0 && pN.net === 16230 && pN.gross === 16230, JSON.stringify(pN));
const rowH = staffLaborRowOf("m", cH, { ...pN, withholdingKind: "none", withholding: 0, net: 16230 });
check("pk(5-4) 確定の行: pay_kind hourly・time_pay＝floor(時給×分÷60)・fixed 0・allowances []・amount＝time_pay（0237 の時給の検算と同じ式）",
  rowH.pay_kind === "hourly" && rowH.hourly === 1800 && rowH.minutes === 541 && rowH.time_pay === Math.floor((1800 * 541) / 60) && rowH.fixed === 0 && rowH.allowances.length === 0 && rowH.amount === rowH.time_pay + rowH.fixed, JSON.stringify(rowH));
const cD = { ...cH, pay_kind: "daily", hourly: 0, daily: 12000, fixed_allowance: 0, allowances: [] };
check("pk(5-5) 委託の日給は今のまま（日額×実働のある日）", staffPayOf(cD, days).gross === 24000);
const cE = { ...cH, contract_kind: "parttime" as const };
check("pk(5-6) 雇用の時給は今のまま（時給×実働＋固定手当＋名称つきの行）", staffPayOf(cE, days).gross === 16230 + 20000 + 5000 && staffPayOf(cE, days).withholding === 0);

// (6) 固定手当: 委託の時給は持たない
check("pk(6-1) staffAllowanceAllowedOf: 雇用の時給だけ true", staffAllowanceAllowedOf("parttime", "hourly") && staffAllowanceAllowedOf("employee", "hourly") && !staffAllowanceAllowedOf("contractor", "hourly") && !staffAllowanceAllowedOf("contractor", "daily") && !staffAllowanceAllowedOf("employee", "monthly"));
check("pk(6-1b) staffAllowanceAllowedOf: 月額固定と日給も付かない（相談役 12/2 18:15＝雇用の時給だけ付く・委託の時給・月給・日給・月額固定は付かない）", !staffAllowanceAllowedOf("contractor", "monthly_fixed") && !staffAllowanceAllowedOf("employee", "daily") && !staffAllowanceAllowedOf("parttime", "monthly"));
check("pk(6-2) staffAllowanceDropOf: 委託の時給へは外れる額を出す・雇用の時給は 0・雇用形態を渡さない旧の呼び方は今のまま 0", staffAllowanceDropOf(cH, "hourly", "contractor") === 25000 && staffAllowanceDropOf(cH, "hourly", "parttime") === 0 && staffAllowanceDropOf(cH, "hourly") === 0);
check("pk(6-3) 確かめの文: 委託の時給は「業務委託の時給には固定手当を足しません」", staffAllowanceDropNoteOf(25000, "hourly").includes("業務委託の時給には固定手当を足しません") && staffAllowanceDropNoteOf(1, "daily").includes("日給には"));
check("pk(6-4) 編集の窓: 固定手当の欄・行・保存の額は staffAllowanceAllowedOf で（pay_kind === \"hourly\" だけの条件が残っていない）",
  sws.includes("fixed_allowance: staffAllowanceAllowedOf(form.contract_kind, form.pay_kind) ? f : 0") && sws.includes("{staffAllowanceAllowedOf(form.contract_kind, form.pay_kind) && mig0195On() && (") && sws.includes("{staffAllowanceAllowedOf(form.contract_kind, form.pay_kind) && !mig0195On() && (")
  && sws.includes("if (staffAllowanceAllowedOf(form.contract_kind, form.pay_kind)) for (const a of form.allow) {") && !sws.includes('form.pay_kind === "hourly"') && !sws.includes('pk === "hourly"'));
check("pk(6-5) 給与 › スタッフ: 外すかどうかと外れる額は雇用形態も見る",
  swp.includes("const dropAllowance = !staffAllowanceAllowedOf(contractForm.contract_kind, contractForm.pay_kind);") && swp.includes("staffAllowanceDropOf(contracts[contractForm.mem], contractForm.pay_kind, contractForm.contract_kind)"));

// (7) ★束 N2（102 の残り・初期設定のスタッフの欄）: 候補は payKindOptsOf と同じ組・合わない組は送らず「後で」へ・画面は固定の 3 つをやめる
{
  const ctx = { storeId: "11111111-1111-4111-8111-111111111111", current: { round_unit: 100, round_mode: "up", time_mode: "manual", time_per: "person", receipt: { address: "", tel: "", reg_no: "", footer: "" }, mine: { ...MINE_SETTINGS_DEFAULT }, tax: { business_tax_status: "taxable", price_display: "tax_excluded", invoice_status: "unregistered", invoice_reg_no: "", tax_rounding: "floor", card_surcharge_rate: null } } as unknown as V5Ctx["current"], deviceIdemKey: "22222222-2222-4222-8222-222222222222", staffIdemKeys: ["33333333-3333-4333-8333-333333333333"] } as V5Ctx;
  const planOf = (kind: string, basis: string, amt: number) => { const S = v5DefaultState("2026-12-03"); S.staff = [{ n: "検査 一郎", role: "ホール", perm: "staff", shiftOk: false, kind, basis, amt, pin: "" }]; return buildV5Plan(S, ctx); };
  const cf = planOf("業務委託", "月給", 200000), bad = planOf("正社員", "日給", 12000), ok = planOf("正社員", "月給", 300000);
  const cfStep = cf.steps.find((x) => x.rpc === "staff_contract_set");
  const wz = fs.readFileSync("app/(manage)/setup/setup-wizard.tsx", "utf8");
  check("pk(7-1) ★N2 初期設定の給与の候補＝委託は日給・月額固定・時給／雇用は時給・月給（payKindOptsOf と同じ）・委託＋月給→monthly_fixed・雇用＋日給→null・雇用形態を変えたら合わない形は候補の先頭へ",
    JSON.stringify(setupPayBasisOptsOf("業務委託").map(([v]) => v)) === JSON.stringify(payKindOptsOf("contractor").map(([, l]) => l))
    && JSON.stringify(setupPayBasisOptsOf("正社員").map(([v]) => v)) === JSON.stringify(payKindOptsOf("employee").map(([, l]) => l))
    && setupPayKindOf("業務委託", "月給") === "monthly_fixed" && setupPayKindOf("正社員", "日給") === null && setupPayKindOf("アルバイト", "時給") === "hourly"
    && setupPayBasisForKindOf("業務委託", "月給") === "月額固定" && setupPayBasisForKindOf("正社員", "日給") === payKindOptsOf("employee")[0][1]);
  check("pk(7-2) ★N2 buildV5Plan：委託＋月給 200,000＝staff_contract_set の p_patch が monthly_fixed・monthly 列／正社員＋日給＝働き方の段 0・後で 1／正社員＋月給＝今までどおり 1",
    JSON.stringify((cfStep?.args as { p_patch?: Record<string, unknown> } | undefined)?.p_patch ?? {}).includes('"pay_kind":"monthly_fixed"') && JSON.stringify((cfStep?.args as { p_patch?: Record<string, unknown> } | undefined)?.p_patch ?? {}).includes('"monthly":200000')
    && bad.steps.filter((x) => x.rpc === "staff_contract_set").length === 0 && bad.deferred.some((d) => d.item === "検査 一郎 の働き方")
    && ok.steps.filter((x) => x.rpc === "staff_contract_set").length === 1, JSON.stringify({ cf: cfStep?.args, bad: bad.deferred }));
  check("pk(7-3) ★N2 setup-wizard：給与の候補は setupPayBasisOptsOf(st.kind)・固定の時給・月給・日給の 3 つは無い",
    wz.includes("options={setupPayBasisOptsOf(st.kind)}") && !wz.includes('options={[["時給", "時給"], ["月給", "月給"], ["日給", "日給"]] as const}'));
  check("pk(7-4) ★N2 版 2 前の下書きの合わない組は行の下に赤の 1 行（Message error・字は見本のまま）・合う組は出さない",
    setupPayBasisMismatchTextOf("正社員", "日給") === "雇用形態「正社員」では給与の形「日給」を選べません。時給か月給を選んでください（選ばないと、この人の働き方は「後で（設定の画面から）」になります）"
    && setupPayBasisMismatchTextOf("正社員", "月給") === null && setupPayBasisMismatchTextOf("業務委託", "月給") === null
    && wz.includes('{setupPayBasisMismatchTextOf(st.kind, st.basis) && <div style={{ gridColumn: "1 / -1" }} data-setup-paykind-mismatch={i}><Message kind="error">{setupPayBasisMismatchTextOf(st.kind, st.basis)}</Message></div>}'));
}

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-paykind-pair OK (${pass} checks)`);
