/*
 * verify:nox-n1-1203 — 束 N1（12/3）の client だけの直し 10 個。DB 不触（純関数＋逐語 grep）。
 *  1 監査の語（staff_auth_unban・staff_password_reissue）
 *  2 端末の表の操作のボタン（「認証情報を｜再発行」「再発行して｜有効化」の 1 か所だけで折れてよい）
 *  3 認証情報の窓の URL（kioskUrlOf＝site 固定の 1 値＋/kiosk・t.alert の flex に 1 つの span）
 *  4 ドリンクの申告の 'off duty'（承認・代行・取消は「出勤してから操作できます」・打刻しない店は窓の案内・レジを開く所の字は今のまま）
 *  5 給与の明細の「状態」の列を ≥900 で右に貼る（列と nth-child の式は変えない）
 *  6 74 の字（入金の後も行は足せる・消せない）
 *  7 312 の確かめ（内税⇄外税は換算しない＝切り替える時だけ confirm・灰色の 1 行）
 *  8 給与 › スタッフ：契約の無い人にも月の紹介料の合計の 1 行（M-80 ② の塊はそのまま）
 *  9 紹介者の窓：所属のスタッフに契約が無い時の字（staff_contracts は RLS で読むだけ）
 * 10 外部の紹介者の「給与側で源泉」の断りを 2 つ重ねない
 *  ・お金の式（lib/nox/pay.ts・payroll の計算）と権限（auth_*・route の柵）には触れない＝この suite はそれらを読まない
 */
import fs from "node:fs";
import { auditActionJa } from "../lib/nox/audit/action-label";
import { kioskUrlOf } from "../lib/nox/kiosk/device-errors";
import { OFF_DUTY_ACTION_TEXT, OFF_DUTY_ACTION_TEXT_STORE, OFF_DUTY_TEXT_STORE, offDutyActionTextOf } from "../lib/nox/shift/punch-mode";
import { priceDisplaySwitchConfirmOf, priceDisplaySwitchNoteOf } from "../lib/nox/pricing/price-display-switch";
import { staffReferralMonthText, staffReferralNoContractText, WH_EMPLOYEE_NOTE, WH_EMPLOYEE_NOTE_NO_CONTRACT, WH_EMPLOYEE_ERR, WH_EMPLOYEE_ERR_CONTRACTOR, employeeWhContractorOf, contractorEmployeeWhCount, contractorEmployeeWhText, staffReferralContractorText } from "../lib/nox/master/referrer-wh";
import { kioskCopyTextOf } from "../lib/nox/kiosk/device-errors";
import { taxSavedTextOf } from "../lib/nox/pricing/price-display-switch";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// 1
check("n1(1-1) 監査の語＝staff_auth_unban・staff_password_reissue が辞書にある（「スタッフの操作」に落ちない）", auditActionJa("staff_auth_unban") === "スタッフのログインの止めを外す" && auditActionJa("staff_password_reissue") === "スタッフの初期パスワードを出し直す");

// 2・3
const kdp = src("app/(manage)/master/kiosk-device-panel.tsx");
// ★門の前（12/3 相談役 12:45 a）で張り替え: ボタンは折らない（nowrap に戻す・<wbr /> と keep-all は外す）＝表の幅は .nox-2col--kiosk（1440 未満は 1 列）で取る
check("n1(2-1) 端末の表の操作のボタン＝nowrap（折らない）・<wbr /> と keep-all は無い", kdp.includes('<button style={{ ...btn, whiteSpace: "nowrap" }} disabled={busy} onClick={() => void reissue(d)} data-kiosk-reissue={d.id}>認証情報を再発行</button>') && kdp.includes('<button style={{ ...btn, whiteSpace: "nowrap" }} disabled={busy} onClick={() => void reactivate(d)} data-kiosk-reactivate={d.id}>再発行して有効化</button>') && !kdp.includes("<wbr />") && !kdp.includes('wordBreak: "keep-all"'));
const envSite = process.env.NEXT_PUBLIC_SITE_URL;
process.env.NEXT_PUBLIC_SITE_URL = "https://noxapp.jp/";
const u1 = kioskUrlOf("https://nox-xxx.vercel.app");
delete process.env.NEXT_PUBLIC_SITE_URL;
const u2 = kioskUrlOf("http://localhost:3200");
if (envSite !== undefined) process.env.NEXT_PUBLIC_SITE_URL = envSite;
check("n1(3-1) kioskUrlOf＝site 固定の 1 値＋/kiosk（無ければ今の origin）", u1 === "https://noxapp.jp/kiosk" && u2 === "http://localhost:3200/kiosk", { u1, u2 });
check("n1(3-2) 窓の案内は URL を全部書く・字と URL は 1 つの span（t.alert は flex）・「{\"/kiosk\"}」は残っていない", kdp.includes('<span>このパスワードは再表示できません。端末のブラウザで <b style={{ wordBreak: "break-all" }} data-kiosk-url="1">{kioskUrlOf(window.location.origin)}</b> を開いてログインしてください。</span>') && !kdp.includes('{"/kiosk"}'));

// 4
const rb = src("app/(manage)/register/register-board.tsx"), dq = src("app/(manage)/register/drink-claim-queue.tsx");
check("n1(4-1) 部品＝offDutyActionTextOf（打刻する店＝出勤してから操作できます／打刻しない店＝窓の案内の「操作できます」）・レジの字 OFF_DUTY_TEXT_STORE は今のまま", offDutyActionTextOf(false) === OFF_DUTY_ACTION_TEXT && offDutyActionTextOf(true) === OFF_DUTY_ACTION_TEXT_STORE && OFF_DUTY_ACTION_TEXT.startsWith("出勤してから操作できます") && OFF_DUTY_ACTION_TEXT_STORE.endsWith("で操作できます") && OFF_DUTY_TEXT_STORE.endsWith("でレジを開けます"));
check("n1(4-2) 承認（drink-claim-queue）と代行・取消（claimErrJa）は部品で・レジを開く所（offDutyJa・3 か所の OFF_DUTY_STORE ? OFF_DUTY_TEXT_STORE）は今のまま", dq.includes("return offDutyActionTextOf(storeDecidesPunchOf(") && !dq.includes("出勤してからレジを開けます") && rb.includes('if (msg.includes("off duty")) return offDutyActionTextOf(OFF_DUTY_STORE);') && (rb.match(/OFF_DUTY_STORE \? OFF_DUTY_TEXT_STORE/g) ?? []).length === 3 && rb.includes('(m.includes("off duty") ? offDutyJa()'));

// 5
const css = src("app/globals.css"), pb = src("app/(manage)/payroll/payroll-board.tsx");
check("n1(5-1) 給与の明細の「状態」の列＝≥900 で右に貼る（th:last-child と td.c-ops）・開いた行は is-sel の地・≤1279 の 7 列の式はそのまま", css.includes(".nox-paytable.v365 thead th:last-child, .nox-paytable.v365 td.c-ops { position: sticky; right: 0;") && css.includes(".nox-paytable.v365 tr.is-sel td.c-ops { background: var(--card2); }") && pb.includes('className={detailCast === r.castId ? "is-sel" : undefined}') && css.includes(".nox-paycols > aside { position: static !important;"));

// 6
check("n1(6-1) 74＝明細の見出しの下の字（入金の後も行は足せる・消せない）・旧い字は残っていない", rb.includes('明細<HelpQ spot="check.lines" /></h3>') /* ★字の便 2: 明細の説明は［？］NX-0135 へ */ && !rb.includes("入金後は訂正できません（取消からやり直します）"));

// 7
const pr = src("app/(manage)/master/pricing/pricing-board.tsx");
const c1 = priceDisplaySwitchConfirmOf("tax_included", "tax_excluded"), c2 = priceDisplaySwitchConfirmOf("tax_excluded", "tax_included");
check("n1(7-1) 312＝切り替える時だけ confirm（やめたら送らない）・灰色の 1 行・同じなら null", pr.includes("if (tPd !== taxBase.pd && !confirm(priceDisplaySwitchConfirmOf(taxBase.pd, tPd))) return;") && pr.includes('data-price-display-switch="1"') && priceDisplaySwitchNoteOf("tax_included", "tax_included") === null && c1.includes("換算しません") && c1.includes("¥1,100") && c2.includes("お客様のお支払いは ¥1,000"));
check("n1(7-2) set_store_tax_config の引数は 7 つのまま（312 は区分だけ・お金の式は変えない）", (pr.match(/p_card_surcharge_rate: surRate,/g) ?? []).length === 1 && pr.includes("p_price_display: tPd,"));

// 8
const sw = src("app/(manage)/staff/staff-work-panel.tsx");
const nc = staffReferralNoContractText({ n: 2, total: 30000, withheld: 0 }) ?? "";
check("n1(8-1) 契約の無い人の 1 行＝計算していない・額・件数・店の給与計算に含めて源泉／0 円は出さない", nc.includes("NOX ではこの人の給与を計算していません") && nc.includes("¥30,000") && nc.includes("2 件") && nc.includes("店の給与計算に含めて源泉を引いてください") && staffReferralNoContractText(null) === null && staffReferralNoContractText({ n: 1, total: 0, withheld: 0 }) === null);
check("n1(8-2) 給与 › スタッフ＝!r.contract の時だけ赤の 1 行（M-80 ② の塊 {r.kind && r.pay && …} の外）・契約のある人の行は今のまま", sw.includes('{!r.contract && staffReferralNoContractText(refMonth[r.m.id]) && <div data-staff-referral-month={r.m.id} data-staff-referral-nocontract="1"><Message kind="error"') && sw.indexOf("data-staff-referral-nocontract") < sw.indexOf("{r.kind && r.pay && (<>") && sw.includes('r.contract?.contract_kind !== "contractor" && staffReferralMonthText(refMonth[r.m.id])') && staffReferralMonthText({ n: 1, total: 5000, withheld: 0 }) !== null);

// 9
const rfb = src("app/(manage)/master/referrers/referrers-board.tsx"), rfp = src("app/(manage)/master/referrers/page.tsx");
check("n1(9-1) 契約の無いスタッフを選んだ時の字（NOX では計算していない・店の給与計算に含めて）と、契約のある人の字は別", WH_EMPLOYEE_NOTE_NO_CONTRACT.includes("NOX ではこの人の給与を計算していません") && WH_EMPLOYEE_NOTE_NO_CONTRACT.includes("店の給与計算に含めて源泉を引いてください") && (WH_EMPLOYEE_NOTE as string) !== WH_EMPLOYEE_NOTE_NO_CONTRACT);
check("n1(9-2) 窓＝whNoContract で出し分け（赤・Message kind=\"error\"）・page.tsx は staff_contracts を同じセッション（RLS）で読むだけ", rfb.includes('{fWh === "employee" && whNoContract && <div data-wh-employee-note="nocontract"><Message kind="error">{WH_EMPLOYEE_NOTE_NO_CONTRACT}</Message></div>}') && rfb.includes('{fWh === "employee" && whEmployeeOk && !whNoContract && <div data-wh-employee-note="1"><Message kind="error">{WH_EMPLOYEE_NOTE}</Message></div>}') && rfp.includes(`const { data: cons, error: consErr } = staffMems.length > 0 ? await supabase.from("staff_contracts").select("membership_id, contract_kind").in("membership_id", staffMems.map((m) => m.id))`) && rfp.includes("hasContract: consErr ? true : kindOfMem.has(m.id)") /* ★門の前（決め 8-6）で張り替え: contract_kind も同じ 1 回の読みで */ && !rfp.includes("service_role") && !rfp.includes("createAdminClient"));

// 10
check("n1(10-1) 外部の「給与側で源泉」の断り＝「登録する」で下の帯に出たら欄の下は出さない（同じ赤を 2 つ重ねない）・保存の断りの行は今のまま", rfb.includes('{fWh === "employee" && !whEmployeeOk && fMsg !== whErrText && <div data-wh-employee-err={whContractor ? "contractor" : "1"}><Message kind="error">{whErrText}</Message></div>}') /* ★門の前（決め 8-6）で張り替え: 字は whErrText（外部＝WH_EMPLOYEE_ERR／業務委託＝WH_EMPLOYEE_ERR_CONTRACTOR） */ && rfb.includes("const whErrText = whContractor ? WH_EMPLOYEE_ERR_CONTRACTOR : WH_EMPLOYEE_ERR;") && rfb.includes('if (fWh === "employee" && !employeeWhSelectableOf(fKind, fMember, memberIds)) { setFMsg(WH_EMPLOYEE_ERR); return; }'));

// ── 門の前（12/3 相談役 12:45・Agoora の承認）a〜g ──
// a 端末の表：ボタンは折らない・1440 未満は右の発行の枠を表の下（1 列）
check("n1fix(a-1) .nox-2col--kiosk＝既定 1 列・1440 以上で 3:2・パネルは --kiosk（--32 は使わない＝/master/system のほかのパネルは今のまま）", css.includes(".nox-2col.nox-2col--kiosk { grid-template-columns: minmax(0, 1fr); }") && css.includes("@media (min-width: 1440px) { .nox-2col.nox-2col--kiosk { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }") && kdp.includes('<div className="nox-2col nox-2col--kiosk">') && !kdp.includes("nox-2col--32") && css.includes("@media (min-width: 900px) { .nox-2col.nox-2col--32 { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); } }"));
check("n1fix(a-2) 操作の列のボタン 4 つ（再発行・無効化・有効化・削除）は全部 nowrap", (kdp.match(/<button style=\{\{ \.\.\.btn, whiteSpace: "nowrap"/g) ?? []).length === 4);
// b コピーの字に URL
check("n1fix(b-1) コピーの字＝ID・パスワード・URL の 3 行（URL は kioskUrlOf＝窓の案内と同じ値）・ボタンの字", kioskCopyTextOf("k@x", "pw", kioskUrlOf("https://noxapp.jp")) === "k@x\npw\n" + kioskUrlOf("https://noxapp.jp") && kdp.includes("await navigator.clipboard.writeText(kioskCopyTextOf(issued.login_email, issued.initial_password, kioskUrlOf(window.location.origin)));") && kdp.includes('"ID・パスワード・URL をコピー"') && !kdp.includes("`${issued.login_email}\\n${issued.initial_password}`"));
// c 印刷とキープ出しの 'off duty'
const ccc = src("components/nox/check-customers-card.tsx");
check("n1fix(c-1) 印刷（print_enqueue）の 'off duty'＝offDutyActionTextOf(OFF_DUTY_STORE)・offDutyJa() は残る所だけ（bene(4-4) の字は今のまま）", rb.includes('error.message.includes("off duty") ? offDutyActionTextOf(OFF_DUTY_STORE) /* ★裁定472（0268）: print_enqueue の打刻の柵') && !rb.includes('error.message.includes("off duty") ? offDutyJa() /* ★裁定472（0268）: print_enqueue') && rb.includes('(m.includes("off duty") ? offDutyJa()'));
check("n1fix(c-2) キープ出し（bottle_keep_out）の 'off duty'＝同じ部品（打刻しない店は窓の案内＝レジの OFF_DUTY_STORE を渡す）・ほかの語は checkCustomerErrJa のまま", ccc.includes('fn === "bottle_keep_out" && error.message.includes("off duty") ? offDutyActionTextOf(offDutyStore)') && ccc.includes(": checkCustomerErrJa(error.message)}") && ccc.includes('offDutyStore = false, noNew = false }') && rb.includes("offDutyStore={OFF_DUTY_STORE}"));
// d 税設定の保存の字
const ts1 = taxSavedTextOf(true), ts0 = taxSavedTextOf(false);
check("n1fix(d-1) 「税設定を保存しました」＝今の動きどおり（税区分・価格表示・税額の端数・サ料率は新しく開く伝票から／丸めは開いている伝票にも次の会計から）・フラグ false は前の字", ts1.startsWith("税設定を保存しました（") && ts1.includes("新しく開く伝票から") && ts1.includes("開いている伝票にも次の会計から効きます") && !ts1.includes("開卓済みの伝票には影響しません") && ts0 === "税設定を保存しました（開卓済みの伝票には影響しません）" && pr.includes("setTaxMsg(taxSavedTextOf(rules0175On(), mig0282On()));") && !pr.includes('setTaxMsg("税設定を保存しました（開卓済みの伝票には影響しません）");'));
// e 業務委託の人
const mem = [{ id: "m1", contractKind: "contractor" }, { id: "m2", contractKind: "parttime" }, { id: "m3", contractKind: null }];
check("n1fix(e-1) 業務委託のスタッフは「給与側で源泉」を選べない（whEmployeeOk から外す）・保存の時に断る・字は委託の人向け（赤）", employeeWhContractorOf("staff", "m1", mem) && !employeeWhContractorOf("staff", "m2", mem) && !employeeWhContractorOf("staff", "m3", mem) && !employeeWhContractorOf("external", "m1", mem) && WH_EMPLOYEE_ERR_CONTRACTOR.includes("業務委託") && (WH_EMPLOYEE_ERR_CONTRACTOR as string) !== WH_EMPLOYEE_ERR && rfb.includes("const whEmployeeOk = employeeWhSelectableOf(fKind, fMember, memberIds) && !whContractor;") && rfb.includes('if (fWh === "employee" && employeeWhContractorOf(fKind, fMember, members)) { setFMsg(WH_EMPLOYEE_ERR_CONTRACTOR); return; }') && rfb.includes("const whOptions = whEmployeeOk ? WH : WH_SELECTABLE;"));
check("n1fix(e-2) 保存済みの「給与側で源泉」×業務委託＝一覧の上に赤の 1 行と行の印（書き換えない）", contractorEmployeeWhCount([{ kind: "staff", membership_id: "m1", withholding_category: "employee" }, { kind: "staff", membership_id: "m2", withholding_category: "employee" }, { kind: "staff", membership_id: "m1", withholding_category: "none" }, { kind: "external", membership_id: null, withholding_category: "employee" }], mem) === 1 && contractorEmployeeWhText(1).includes("1 名") && rfb.includes('{contractorWhN > 0 && <div data-wh-contractor-employee={contractorWhN} style={{ marginBottom: 8 }}><Message kind="error">{contractorEmployeeWhText(contractorWhN)}</Message></div>}') && rfb.includes("data-wh-contractor-row={r.id}") && !rfb.includes("withholding_category: \"none\""));
const ct = staffReferralContractorText({ n: 2, total: 30000, withheld: 0 }) ?? "";
check("n1fix(e-3) 給与 › スタッフ：業務委託の人＝「報酬として支払っています（源泉は紹介者の源泉区分のとおり）」の灰色の 1 行・給与に含める字は出さない・0 円は出さない", ct.includes("¥30,000") && ct.includes("報酬として支払っています（源泉は紹介者の源泉区分のとおり）") && !ct.includes("給与に含めて") && staffReferralContractorText(null) === null && sw.includes('{r.contract?.contract_kind === "contractor" && staffReferralContractorText(refMonth[r.m.id]) && <p style={{ ...t.sub, fontSize: 12, margin: "0 0 6px" }} data-staff-referral-month={r.m.id} data-staff-referral-contractor="1">') && sw.includes('r.contract?.contract_kind !== "contractor" && staffReferralMonthText(refMonth[r.m.id])'));
// f 紹介料だけの月の人
check("n1fix(f-1) 店の表＝その月に紹介料を受けた契約の無い所属も並べる（在籍を解除した人の分）・月の確定に送る行（x.contract && x.pay）は変えない", sw.includes('if (scope === "store") for (const mid of Object.keys(refMonth)) if (!contracts[mid] && (refMonth[mid]?.total ?? 0) > 0) listedIds.add(mid);') && sw.includes("rows.filter((x) => x.m.store_id === r.m.store_id && x.contract && x.pay).map((x) => staffLaborRowOf(x.m.id, x.contract!, x.pay!))") && sw.includes("frozen, scope, refMonth]);"));
// g 体入の時給の最初の値は空欄（確かめるだけ）
const v5 = src("lib/nox/setup/v5.ts");
check("n1fix(g-1) 体入の時給の最初の値は空欄（trial: null・業態を選び直しても null）", v5.includes("pay: { base: 3000, trial: null") && v5.includes("n.pay.trial = null;"));
// お金の式・権限
check("n1fix(z-1) この直しはお金の式と権限に触れない＝staffPayOf・Withholding432Panel・set_referrer の引数・managePageGate の行は今のまま", sw.includes("pay: c ? staffPayOf(c, days, kind ? { kind, override: w432.ov[m.id] ?? null, deductions: w432.ded[m.id] ?? [] } : undefined) : null };") && rfb.includes("p_withholding_category: fWh, p_is_active: fActive,") && rfp.includes("await managePageGate();") && rfp.includes('if (!isManagerUp) redirect("/dashboard");'));

if (fails.length) { console.error(`verify:nox-n1-1203 NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-n1-1203 OK ${pass} checks（束 N1 の client の直し 10 個＋門の前の a〜g）`);
