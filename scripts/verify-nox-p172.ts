/*
 * verify:nox-p172 — 便 P172（2026-10-16）0172 の client（裁定349／351／355／356／380／381）の係留。
 *   npm run verify:nox-p172。静的 pin（fs）＋純関数＋live の 0172 形（SELECT のみ・SUPABASE_DB_URL・default_transaction_read_only）。
 *   (1) 裁定349: 日払いの種別（settlement＝期間精算から除外・advance＝支給後控除のみ）＝pay.ts／collect／assemble／core／daily-pay-form・雇用の甲／乙＝employeeTaxClassOf・扶養申告書 UI・店設定 2 キー
 *   (2) 裁定351: /terms（静的・noindex・版）・/terms/accept・(manage)/layout の同意ゲート・termsGateRedirectOf・termsBlocksOf
 *   (3) 裁定356: lib/nox/staff/pay.ts（staffHoursOf／staffPayOf）・/staff ?tab=work・/staff/me・nav「勤怠」
 *   (4) 裁定380: autoConfirmHoursOf／autoConfirmCutoffOf・/api/cron/shift-auto-confirm・店設定の select（準備中ではない）・cron_setup §6
 *   (5) 裁定381: staff_create 7 引数（route-guard tel／lineId・route p_tel／p_line_id）・staff-board の保存／編集／tel: リンク
 *   (6) live: 0172 の 4 表（RLS 有効・authenticated=SELECT のみ・policy select 1 本）・列（daily_pays.kind／cast_tax_profiles.dependents_form／memberships.tel・line_id）・md5 5 本
 *   (7) 止めた 2 点の記録＝kiosk スタッフ群（PIN 照合・打刻 RPC なし）と payload（demo_org_reset の c_load 外）＝client に入口を作っていない
 */
import fs from "node:fs";
import { createHash } from "node:crypto"; // ★裁定586: 公開の字の指紋
import { Client } from "pg";
import { employeeTaxClassOf, payOf, withholdingOf, type PayInput } from "../lib/nox/pay";
import { termsBlocksOf, termsEffectiveDateTextOf, termsGateAppliesOf, termsGateRedirectOf, termsPublicMdOf, termsVersionLabelOf, TERMS_ACCEPT_LABEL, TERMS_EFFECTIVE_DATE, TERMS_PUBLIC_CUTS, TERMS_SOURCE, TERMS_VERSION, TERMS_VERSION_LABEL, TERMS_VERSION_LABEL_UNDATED } from "../lib/nox/terms";
import { hmOf, staffHoursOf, staffMonthRangeOf, staffPayOf } from "../lib/nox/staff/pay";
import { autoConfirmCutoffOf, autoConfirmHoursOf } from "../lib/nox/shift/auto-confirm";
import { dailyPayKindDeductsNow, midPayOf, settlementCycleOf } from "../lib/nox/payroll/settlement-cycle";
import { staffTabOf } from "../lib/nox/staff/tabs";
import { REINA_INPUT } from "./fixtures-pay";

let pass = 0; const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

// ── (1) 349
const pay = src("lib/nox/pay.ts"); const col = src("lib/nox/payroll/collect.ts"); const asm = src("lib/nox/payroll/assemble.ts"); const core = src("lib/nox/payroll/core.ts");
const dpf = src("components/nox/daily-pay-form.tsx"); const stp = src("app/(manage)/master/sensitive-tax-panel.tsx"); const spp = src("app/(manage)/master/store-profile-panel.tsx");
check("p172(1-1) pay.ts: settlement を課税ベースから除外（withholdingOf(gross−adj.before−dailySettlement)）・既徴収の相殺なし（dailyWithholdingShort 0）・雇用は taxClass（甲／乙）",
  pay.includes("const taxBase = Math.max(0, gross - adj.before - dailySettlement);") && pay.includes("withholdingOf(taxBase, input.periodDays, input.taxMode, input.taxClass);")
  && pay.includes("const withholding = withholdingFull;") && pay.includes("const dailyWithholdingShort = 0;") && pay.includes('export const employeeTaxClassOf = (dependentsForm: boolean | null | undefined): EmployeeTaxClass => (dependentsForm === true ? "甲" : "乙");'));
check("p172(1-2) collect: daily_pays.kind を読み settlement／advance を別に合計・cast_tax_profiles.dependents_form を読む／assemble: dailySettlementGross／dailyAdvanceGross・雇用に taxClass／core: 行に 2 列",
  col.includes('.select("cast_id, gross, withholding, kind")') && col.includes('if (r.kind === "advance") cur.advanceGross += r.gross; else cur.settlementGross += r.gross;') && col.includes('.select("cast_id, mode, dependents_form")')
  && asm.includes("dailySettlementGross: raw.dailyPaid.settlementGross ?? 0, dailyAdvanceGross: raw.dailyPaid.advanceGross ?? 0") && asm.includes('...(taxMode === "雇用" ? { taxClass: employeeTaxClassOf(raw.dependentsForm) } : {})')
  && core.includes("dailySettlementGross: c.dailyPaid?.settlementGross ?? 0, dailyAdvanceGross: c.dailyPaid?.advanceGross ?? 0"));
{ // 純関数: golden 系の入力（fixtures-pay）に日払いを足して差分だけを見る
  const base = REINA_INPUT as PayInput;
  const p0 = payOf(base);
  const pS = payOf({ ...base, dailyPaidGross: 10000, dailyWithheld: 510, dailySettlementGross: 10000, dailyAdvanceGross: 0 });
  const pA = payOf({ ...base, dailyPaidGross: 4000, dailyWithheld: 0, dailySettlementGross: 0, dailyAdvanceGross: 4000 });
  const expS = withholdingOf(Math.max(0, p0.gross - p0.adjBefore - 10000), base.periodDays, base.taxMode);
  check("p172(1-3) 純関数: settlement 10000＝源泉は課税ベース −10000 で再計算・既徴収 510 は相殺しない・net＝元−10000＋源泉の差・キー dailySettlementGross",
    pS.withholding === expS && pS.dailyWithholdingShort === 0 && pS.net === p0.net - 10000 + (p0.withholding - pS.withholding) && pS.dailySettlementGross === 10000 && pS.dailyAdvanceGross === undefined,
    JSON.stringify({ w0: p0.withholding, wS: pS.withholding, expS, n0: p0.net, nS: pS.net }));
  check("p172(1-4) 純関数: advance 4000＝源泉は不変・net＝元−4000・キー dailyAdvanceGross", pA.withholding === p0.withholding && pA.net === p0.net - 4000 && pA.dailyAdvanceGross === 4000 && pA.dailySettlementGross === undefined,
    JSON.stringify({ w0: p0.withholding, wA: pA.withholding, n0: p0.net, nA: pA.net }));
  check("p172(1-5) 純関数: 日払いなし＝従来と同値（golden 不変・キーなし）", JSON.stringify(payOf({ ...base })) === JSON.stringify(p0) && p0.dailySettlementGross === undefined && p0.taxClass === undefined);
  const pE = payOf({ ...base, taxMode: "雇用", taxClass: "甲" });
  check("p172(1-6) 雇用: 甲／乙は employeeTaxClassOf（提出あり＝甲）・源泉は計算しない（裁定432＝税額表の自動計算は撤去・控除は手入力）＝0・結果に taxClass を持つ（委託はキーなし）",
    employeeTaxClassOf(true) === "甲" && employeeTaxClassOf(false) === "乙" && employeeTaxClassOf(null) === "乙" && withholdingOf(300000, 31, "雇用", "甲") === 0 && pE.withholding === 0 && pE.taxClass === "甲" && payOf({ ...base, taxClass: "甲" }).taxClass === undefined);
}
check("p172(1-7) 日払いの発行 UI: 種別 SegSelect（既定 advance）・p_kind を送る・advance は控除 0 のプレビュー・一覧に種別",
  dpf.includes('useState<DailyPayKind>("advance")') && dpf.includes("p_idem_key: crypto.randomUUID(), p_kind: kindEff })") && dpf.includes("dailyPayKindDeductsNow(kindEff) ? (mig0188On() ? autoWithholdingOf(whKind, gross, 1, date) : withholdingOf(gross, 1, mode)) : 0") && dpf.includes("data-daily-pay-kind={kindEff}") /* ★0188（裁定434 ④）: daily 以外の店は advance だけ＝kindEff */ && dpf.includes('{p.kind === "advance" ? "前払" : "日次精算"}'));
check("p172(1-8) 扶養控除等申告書: 税務設定（雇用のときだけ）＝チェック＋提出日・set_cast_dependents_form（税区分の保存の後・変わったときだけ）",
  stp.includes('data-dependents-form="1"') && stp.includes('await supabase.rpc("set_cast_dependents_form", { p_cast_id: castId, p_submitted: depForm, p_on: depForm && depOn ? depOn : null })') && stp.includes('mode === "雇用" && (depForm !== depCur.form'));
check("p172(1-9) 店設定: 精算方式（4 値）・途中払い（2 値）＝店舗情報の patch・純関数の既定（monthly／advance＝★裁定539-3・2026-11-28: 途中払いは鍵が無ければ「前払」・「なし」は保存した店だけ）",
  spp.includes('data-settlement-cycle="1"') && spp.includes('data-mid-pay="1"') && spp.includes("if (form.settlement_cycle !== cur.settlement_cycle) out.settlement_cycle = form.settlement_cycle;") && spp.includes("if (form.mid_pay !== cur.mid_pay) out.mid_pay = form.mid_pay;")
  && settlementCycleOf(null) === "monthly" && settlementCycleOf({ settlement_cycle: "half" }) === "half" && settlementCycleOf({ settlement_cycle: "x" }) === "monthly" && midPayOf({ mid_pay: "advance" }) === "advance" && midPayOf({}) === "advance" && midPayOf(null) === "advance" && midPayOf({ mid_pay: "none" }) === "none" /* ★裁定539-3: 前は midPayOf({}) === "none" */
  && dailyPayKindDeductsNow("settlement") && !dailyPayKindDeductsNow("advance"));

// ── (2) 351
const tl = src("lib/nox/terms.ts"); const tp = src("app/terms/page.tsx"); const ta = src("app/terms/accept/page.tsx"); const tf = src("components/nox/terms-accept-form.tsx"); const lay = src("app/(manage)/layout.tsx");
check("p172(2-1) /terms: force-static・noindex・TERMS_SOURCE（★2026-12-02 Agoora 17:09: 台帳の正＝v1.0 の案）を build 時に読み termsPublicMdOf で印を外す・版表示 data-terms-version",
  tp.includes('export const dynamic = "force-static";') && tp.includes("robots: { index: false, follow: false }") && tp.includes('termsPublicMdOf(fs.readFileSync(path.join(process.cwd(), ...TERMS_SOURCE.split("/")), "utf8")).md') && TERMS_SOURCE === "docs/legal/terms_store_v1.0_draft.md" && tp.includes("data-terms-version={TERMS_VERSION}") && TERMS_VERSION === "1.0" /* ★裁定586（2026-12-07）: 利用規約 v1.0 を積む＝0.9→1.0 */);
check("p172(2-2) (manage)/layout: org 読取直後に terms_accepted_version_ok→termsGateRedirectOf→/terms/accept（デモ org は読まない）",
  lay.includes('const { data: termsOk } = await supabase.rpc("terms_accepted_version_ok", { p_version: TERMS_VERSION });') && lay.includes("const to = termsGateRedirectOf(isDemo, termsOk === true, (await headers()).get(\"x-pathname\") ?? \"\");") && lay.includes("if (to) redirect(to);") && lay.indexOf("if (!isDemo && termsGateAppliesOf(role, mig0196On() && !!parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value))) {\n    const { data: termsOk }") > lay.indexOf("const isDemo = orgRow?.is_demo === true;")); // ★案ア（12/3 17:19）: 回すのはオーナーだけ
check("p172(2-4b) ★案ア 純関数: termsGateAppliesOf＝オーナーだけ true・店長／スタッフ／キャスト／役なし false・オーナーでもキオスクの本人セッションは false",
  termsGateAppliesOf("owner", false) === true && termsGateAppliesOf("owner", true) === false && termsGateAppliesOf("manager", false) === false && termsGateAppliesOf("staff", false) === false && termsGateAppliesOf("cast", false) === false && termsGateAppliesOf(null, false) === false);
check("p172(2-3) /terms/accept: owner＝チェック→「同意して使い始める」56（terms_accept）・それ以外＝オーナー待ち・デモ／同意済みは /dashboard へ",
  ta.includes('if (orgRow?.is_demo === true || ok === true) redirect(role === "cast" ? "/mine" : "/dashboard");') && tf.includes('await supabase.rpc("terms_accept", { p_version: TERMS_VERSION })') && tf.includes('data-terms-submit="1"') && tf.includes("管理者の同意待ちです") /* ★0193 フラグ便: 表示はオーナー→管理者 */);
check("p172(2-4) 純関数: termsGateRedirectOf＝デモ null・同意済み null・/terms 配下 null・未同意 /terms/accept",
  termsGateRedirectOf(true, false, "/dashboard") === null && termsGateRedirectOf(false, true, "/dashboard") === null && termsGateRedirectOf(false, false, "/terms/accept") === null && termsGateRedirectOf(false, false, "/register") === "/terms/accept" && termsGateRedirectOf(false, null, "/") === "/terms/accept");
{ const md = src("docs/legal/terms_store_v0.9.md"); const b = termsBlocksOf(md);
  check("p172(2-5) termsBlocksOf: 見出し h1 1・h2 16（第1〜16条）・番号付きの条文・hr 1・** は外す", b.filter((x) => x.kind === "h1").length === 1 && b.filter((x) => x.kind === "h2").length === 16 && b.some((x) => x.kind === "ol" && (x.items?.length ?? 0) >= 2) && b.filter((x) => x.kind === "hr").length === 1 && !b.some((x) => (x.text ?? "").includes("**")) && (b.find((x) => x.kind === "p")?.text ?? "").includes("雛形です"),
    JSON.stringify({ h1: b.filter((x) => x.kind === "h1").length, h2: b.filter((x) => x.kind === "h2").length }));
  { const pub = termsPublicMdOf(src(TERMS_SOURCE)); const pb = termsBlocksOf(pub.md); const all = pb.map((x) => [x.text ?? "", ...(x.items ?? [])].join("\n")).join("\n"); const ol3 = pb[pb.findIndex((x) => x.kind === "h2" && (x.text ?? "").startsWith("第3条")) + 1];
    check("p172(2-6) 公開の /terms（★2026-12-02・★裁定586 で v1.0）: 外す字の数が全部合う（missing 0・24 か所）・【弁護士確認】・雛形・裁定・docs/・L6・<!-- が残らない・h1 1・h2 16・hr 0・第3条は 3 項（2 項＝Agoora の決めの字）・裁定520 の 4 値・公開の字の sha256＝公開する全文.md",
      pub.missing.length === 0 && pub.cut === TERMS_PUBLIC_CUTS.reduce((a, c) => a + c.count, 0) && pub.cut === 24 && !/【弁護士確認】|弁護士確認|雛形|裁定|docs\/|L6|L7|<!--|terms_version/.test(pub.md)
      && pb.filter((x) => x.kind === "h1").length === 1 && pb.filter((x) => x.kind === "h2").length === 16 && pb.filter((x) => x.kind === "hr").length === 0 && ol3?.kind === "ol" && ol3.items?.length === 3 && ol3.items?.[1] === "店舗が利用料金の支払を遅延した場合、店舗は当社に対し、支払期日の翌日から支払済みまで、年 14.6% の割合による遅延損害金を支払うものとします。また、当社は、支払が確認できるまでの間、NOX の全部または一部の利用を制限できます。" /* ★裁定586: 第3条 2 項＝Agoora の決めの字（docs/tmp/terms_1202/v1.0/第3条2項_決めの字.txt） */
      && createHash("sha256").update(pub.md, "utf8").digest("hex") === "2e6ae3b520edad6c6b8be4718e84dcc54eced477ce77ad1901eab7d9e6d8febd" /* ★裁定586: 公開の字＝docs/tmp/terms_1202/v1.0/公開する全文.md と 1 バイトも違わない */
      && ["猶予期間（30 日）", "直近 3 か月分", "30 日前まで", "東京地方裁判所"].every((w) => all.includes(w)), JSON.stringify({ missing: pub.missing, cut: pub.cut })); }
  check("p172(2-7) ★353 版 2（12/9）版の札: 日付の置き場は TERMS_EFFECTIVE_DATE の 1 行だけ（空か YYYY-MM-DD）・空の間は今の字のまま・入れると「1.0（効力発生日：YYYY 年 M 月 D 日）」・/terms の「版: 」は 1 つ（札に版・v を入れない）・同意を取り直す版は 1.0 のまま",
    (tl.match(/export const TERMS_EFFECTIVE_DATE: string = "(\d{4}-\d{2}-\d{2})?";/g) ?? []).length === 1 && (TERMS_EFFECTIVE_DATE === "" || termsEffectiveDateTextOf(TERMS_EFFECTIVE_DATE) !== null)
    && tl.includes("export const TERMS_VERSION_LABEL = termsVersionLabelOf(TERMS_VERSION, TERMS_EFFECTIVE_DATE);") && TERMS_VERSION_LABEL === termsVersionLabelOf(TERMS_VERSION, TERMS_EFFECTIVE_DATE)
    && TERMS_VERSION_LABEL_UNDATED === "v0.9（雛形・弁護士確認前）" && termsVersionLabelOf("1.0", "") === TERMS_VERSION_LABEL_UNDATED && (TERMS_EFFECTIVE_DATE !== "" || TERMS_VERSION_LABEL === TERMS_VERSION_LABEL_UNDATED)
    && termsEffectiveDateTextOf("2027-01-05") === "2027 年 1 月 5 日" && termsEffectiveDateTextOf("2026-12-31") === "2026 年 12 月 31 日" && termsEffectiveDateTextOf("") === null && termsEffectiveDateTextOf("2027-02-30") === null && termsEffectiveDateTextOf("2027/01/05") === null && termsEffectiveDateTextOf("2027-1-5") === null
    && termsVersionLabelOf("1.0", "2027-01-05") === "1.0（効力発生日：2027 年 1 月 5 日）" && `版: ${termsVersionLabelOf("1.0", "2027-01-05")}` === "版: 1.0（効力発生日：2027 年 1 月 5 日）"
    && !/^(版|v)/.test(termsVersionLabelOf(TERMS_VERSION, "2027-01-05")) && tp.split("版: ").length === 2 && tp.includes("版: {TERMS_VERSION_LABEL}") && !tp.includes("効力発生日")
    && TERMS_VERSION === "1.0" && TERMS_ACCEPT_LABEL === "v1.0", JSON.stringify({ date: TERMS_EFFECTIVE_DATE, label: TERMS_VERSION_LABEL }));
  check("p172(2-5b) termsBlocksOf: 空文字＝[]・箇条書き ul・h2 の順序は md のまま", termsBlocksOf("").length === 0 && termsBlocksOf("- a\n- b")[0]?.kind === "ul" && (b.filter((x) => x.kind === "h2")[0]?.text ?? "").startsWith("第1条")); }

// ── (3) 356
const sp = src("app/(manage)/staff/page.tsx"); const sw = src("app/(manage)/staff/staff-work-panel.tsx"); const sme = src("app/(manage)/staff/me/page.tsx");
check("p172(3-1) /staff: ?tab=work＝勤怠・報酬（StaffWorkPanel scope store）→ ★M-64（2026-11-04）: タブは外し ?tab=work は 給与 › 勤怠（スタッフ）へ redirect・タブの解決は lib/nox/staff/tabs（page から export しない）／nav: staff に「勤怠」（/staff/me）",
  sp.includes('import { STAFF_WORK_HREF, staffTabOf } from "@/lib/nox/staff/tabs";') && !sp.includes("export const staffTabOf") && !sp.includes("StaffWorkPanel") && sp.includes("redirect(STAFF_WORK_HREF)") && sme.includes('<StaffWorkPanel scope="me"') && sme.includes('if (role === "cast") redirect("/mine");')
  && lay.includes('...(role === "staff" ? [{ href: "/staff/me", label: "勤怠" }] : []),') && staffTabOf("work") === "work" && staffTabOf(undefined) === "list");
check("p172(3-2) staff-work-panel: staff_contracts／staff_punches を直 SELECT（RLS）・月切替・★便 P174 T-7 で確定ボタン（無効）を撤去→確定状況（staff_payroll_runs の読取）＝確定の RPC は 0175（教訓25）・契約未登録の注記",
  sw.includes('supabase.from("staff_contracts").select("membership_id, contract_kind, hourly, fixed_allowance, tax_class, withholding_rate")') /* ★0188: フラグ false の経路（true は withholding_rate を読まない＝verify:nox-0188 C-6） */ && sw.includes('supabase.from("staff_punches").select("membership_id, biz_date, kind, punched_at")') && !sw.includes('data-staff-pay-finalize="1"') && !sw.includes("data-staff-pay-run=") /* ★裁定449（2026-11-04）: run の状態は画面に出さない */ && sw.includes('supabase.from("staff_payroll_runs").select("status")') && sw.includes("<span style={t.sub}>契約未登録</span>") /* ★便 X13-H H-12 ③ */);
{ const P = (bd: string, kind: "in" | "out", hm: string) => ({ membership_id: "m", biz_date: bd, kind, punched_at: `${bd}T${hm}:00+09:00` });
  const days = staffHoursOf([P("2026-10-01", "in", "18:00"), P("2026-10-01", "out", "23:30"), P("2026-10-02", "in", "19:00"), P("2026-10-03", "out", "02:00"), P("2026-10-03", "in", "20:00")]);
  check("p172(3-3) staffHoursOf: 営業日ごとに in→out を対にする（5.5h＝330 分）・out だけの日は 0・in だけの日は open", days.length === 3 && days[0].minutes === 330 && !days[0].open && days[1].minutes === 0 && days[1].open && days[2].minutes === 0 && days[2].open, JSON.stringify(days));
  const emp = staffPayOf({ membership_id: "m", contract_kind: "parttime", hourly: 1500, fixed_allowance: 10000, tax_class: "甲", withholding_rate: 0 }, days);
  const con = staffPayOf({ membership_id: "m", contract_kind: "contractor", hourly: 0, fixed_allowance: 12000, tax_class: null, withholding_rate: 0 }, days);
  const conH = staffPayOf({ membership_id: "m", contract_kind: "contractor", hourly: 2000, fixed_allowance: 0, tax_class: null, withholding_rate: 10.21 }, days);
  check("p172(3-4) staffPayOf: 雇用＝1500×5.5h＋手当 10000＝18250・源泉 0（甲欄・税額表なし）／委託 日額＝12000×3 日＝36000／委託 時給＝2000×5.5h＝11000・率 10.21%＝1123・手取り 9877",
    emp.gross === 18250 && emp.withholding === 0 && emp.net === 18250 && emp.days === 3 && emp.withholdingNote.includes("甲欄") && con.gross === 36000 && con.withholding === 3675 /* ★便 X13-H H-12 ③: 率 0 の委託も 10.21% で見込み */ && conH.gross === 11000 && conH.withholding === 1123 && conH.net === 9877,
    JSON.stringify({ emp, con, conH }));
  check("p172(3-5) staffMonthRangeOf／hmOf", staffMonthRangeOf("2026-02").to === "2026-02-28" && staffMonthRangeOf("2026-10").to === "2026-10-31" && hmOf(330) === "5:30" && hmOf(0) === "0:00"); }

// ── (4) 380
const cr = src("app/api/cron/shift-auto-confirm/route.ts"); const cs = src("docs/demo/cron_setup.md");
check("p172(4-1) cron route: Bearer CRON_SECRET・店ごとに autoConfirmHoursOf→proposed かつ updated_at < cutoff を confirmed・0 件は書かない・audit shift.auto_confirm",
  cr.includes("if (req.headers.get(\"authorization\") !== `Bearer ${secret}`) return new NextResponse(\"unauthorized\", { status: 401 });") && cr.includes('.update({ status: "confirmed" })') && cr.includes('.eq("store_id", s.id as string).eq("status", "proposed").lt("updated_at", cutoff)') && cr.includes("if (ids.length > 0) {") && cr.includes('p_action: "shift.auto_confirm"'));
check("p172(4-2) 純関数: autoConfirmHoursOf＝1〜168 の整数だけ（0／欠損／文字／小数／169 は 0）・cutoff＝now−hours", autoConfirmHoursOf({ shift_auto_confirm_hours: 24 }) === 24 && autoConfirmHoursOf({ shift_auto_confirm_hours: "48" }) === 48 && autoConfirmHoursOf({}) === 0 && autoConfirmHoursOf(null) === 0 && autoConfirmHoursOf({ shift_auto_confirm_hours: 0 }) === 0 && autoConfirmHoursOf({ shift_auto_confirm_hours: 169 }) === 0 && autoConfirmHoursOf({ shift_auto_confirm_hours: 1.5 }) === 0
  && autoConfirmCutoffOf(new Date("2026-10-16T03:00:00Z"), 24) === "2026-10-15T03:00:00.000Z" && autoConfirmCutoffOf(new Date(), 0) === null);
check("p172(4-3) 店設定: 自動確定時間の select は活性（準備中ではない・owner が保存＝set_store_profile shift_auto_confirm_hours）／cron_setup §6 に SQL（15 分間隔・Vault の URL を置換）",
  spp.includes('data-shift-auto-confirm="1"') && !spp.includes("送り返しの自動確定時間（準備中）") && spp.includes("await setStoreProfile({ shift_auto_confirm_hours: v })") && cs.includes("nox-shift-auto-confirm") && cs.includes("'*/15 * * * *'") && cs.includes("/api/cron/shift-auto-confirm"));

// ── (5) 381
const rg = src("lib/nox/staff/route-guard.ts"); const rt = src("app/api/staff/create/route.ts"); const sb = src("app/(manage)/staff/staff-board.tsx");
check("p172(5-1) staff_create 7 引数: route-guard が tel（≤30）／lineId（≤40）を任意で受け・route が p_tel／p_line_id を送る",
  rg.includes('if (tel && tel.length > 30) return { ok: false, status: 400, body: { error: "bad tel (max 30)" } };') && rg.includes("input: { name, email, storeId, role, idemKey: body.idemKey, tel, lineId },") && rt.includes("p_tel: tel,") && rt.includes("p_line_id: lineId,"));
check("p172(5-2) staff-board: 登録モーダルが tel／lineId を送る・編集シートに電話／LINE ID（staff_update_profile 4 引数・変わった項目だけ）・一覧に tel: リンク・旧注記なし",
  sb.includes("tel: aTel.trim() || undefined,") && sb.includes("lineId: aLine.trim() || undefined,") && sb.includes("p_tel: telChanged ? eTel.trim() : null, p_line_id: lineChanged ? eLine.trim() : null") && sb.includes('data-staff-edit-tel="1"') && sb.includes('data-staff-edit-line="1"') && sb.includes("<TelLink tel={m.tel} />") && !sb.includes("次のデータ更新（0172）から保存されます"));

// ── (7) 止めた 2 点＝入口を作っていない
const kiosk = src("app/kiosk/page.tsx"); const gen = src("scripts/demo/gen-demo.mjs");
check("p172(7-1) ★便 P173 で反転: 0174＝kiosk_staff_list／staff_punch（RPC）・demo_org_reset の c_load に 4 表→payload に staff_contracts／staff_punches（MUSE／LUNA）。kiosk の打刻 UI（スタッフ群）の入口は次便（client 未着手）", !kiosk.includes("staff_punches") && gen.includes("staff_contracts") && gen.includes("staff_punches"));

// ── (6) live（SELECT のみ）
async function live() {
  process.loadEnvFile(".env.local");
  const db = new Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, statement_timeout: 60000 });
  await db.connect();
  try {
    await db.query("set default_transaction_read_only = on");
    const { rows: t4 } = await db.query(`select c.relname, c.relrowsecurity rls, c.relacl::text acl, (select count(*)::int from pg_policies p where p.schemaname='public' and p.tablename=c.relname) pol
      from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('terms_acceptances','staff_contracts','staff_punches','staff_payroll_runs') order by 1`);
    check("p172(6-1) live: 0172 の 4 表＝RLS 有効・authenticated=r のみ（anon なし）・policy 1 本ずつ", t4.length === 4 && t4.every((r) => r.rls === true && /authenticated=r\//.test(r.acl) && !/anon=/.test(r.acl) && r.pol === 1), JSON.stringify(t4));
    const { rows: cols } = await db.query(`select table_name||'.'||column_name c, column_default d from information_schema.columns where table_schema='public' and ((table_name='daily_pays' and column_name='kind') or (table_name='cast_tax_profiles' and column_name in ('dependents_form','dependents_form_on')) or (table_name='memberships' and column_name in ('tel','line_id'))) order by 1`);
    check("p172(6-2) live: 列 5（daily_pays.kind 既定 settlement・cast_tax_profiles.dependents_form／_on・memberships.tel／line_id）", cols.length === 5 && cols.some((r) => r.c === "daily_pays.kind" && String(r.d).includes("settlement")), JSON.stringify(cols));
    const { rows: md } = await db.query(`select proname, left(md5(replace(prosrc, E'\\r', '')),8) m from pg_proc where pronamespace='public'::regnamespace and proname in ('daily_pay_issue','daily_pays_of_run','set_store_profile','staff_create','staff_update_profile','terms_accept','terms_accepted_version_ok','set_cast_dependents_form') order by 1`);
    const m = Object.fromEntries(md.map((r) => [r.proname as string, r.m as string]));
    check("p172(6-3) live: md5 pin（本数と値は式・daily_pay_issue／daily_pays_of_run／set_store_profile／staff_create／staff_update_profile ほか）・新設 3 本が各 1 定義",
      m.daily_pay_issue === "7682a56c" /* ★0239c・仮 0250（2026-11-28 21:34 CC が適用・後の 7 本）: 3e5628ad→d847d92f→7682a56c */ /* ★0188（31094062→3e5628ad・2026-10-29 手貼り）← ★0184（df0d58ff→31094062・2026-10-27 手貼り）← ★0175 v2: 6 引数（94f989f9→df0d58ff・便 ON-1） */ && m.daily_pays_of_run === "37ff6ed0" && m.set_store_profile === "d86db62f" /* ★0233（2026-11-27）: facdb136→d86db62f */ /* ★0210 版 3（2026-11-25 22:39 CC 適用・店設定 first_visit_in_sales）: eced5fb3→facdb136 */ /* ★0201q（2026-11-18 手貼り・sales_basis・sales_back_default_off）: 3c9f035a→eced5fb3 */ /* ★0201o（2026-11-18 手貼り・reward_axis・kiosk_features の inventory／report・biz_type host）: 4b4135d4→3c9f035a */ /* ★0201f（2026-11-13・mynumber_retention_years）: d4f558b6→4b4135d4 */ /* ★0201g: bf90fe8f→d4f558b6 */ /* ★0201b（2026-11-12 手貼り）: f4347735→bf90fe8f */ /* ★0200（2026-11-10 手貼り・cast_register_scope の白名単＋旧キーの削除）: 287f6800→f4347735 */ /* ★0199（2026-11-10 手貼り）: 白名単 +line_notify（607313c1→287f6800） */ /* ★0197（2026-11-06 手貼り）: 白名単 +3（b9d361eb→607313c1） */ /* ★0192（2026-11-02 手貼り）: b074a4bf→b9d361eb */ /* ★0191（2026-10-30 手貼り）: 白名単 +5（e56d9253→b074a4bf）← ★0190: +duty_gate（4cf860c3→e56d9253） */ /* ★0187（ffc76412→4cf860c3・2026-10-29 手貼り＝白名単 +pay_discount_base）← ★0180（23cd5573→ffc76412・2026-10-27 手貼り）← ★0175: 白名単 +26（45012c75→23cd5573・便 ON-1）←★0173: +5（67e96c04→45012c75） */ && m.staff_create === "8c2fef04" && m.staff_update_profile === "b710ebae" && md.length === 8, JSON.stringify(m));
    const { rows: cnt } = await db.query(`select (select count(*) from pg_proc where pronamespace='public'::regnamespace)::int f, (select count(*) from pg_tables where schemaname='public')::int t, (select count(*) from pg_proc where pronamespace='public'::regnamespace and prosrc like '%billing locked%')::int g`);
    check("p172(6-4) live: 関数・表・'billing locked' の数（数は式）（★0173／0174・便 P173）", cnt[0].f === 551 /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */ /* ★0201c／h／e（2026-11-12）: 431→440 */ /* ★0201（2026-11-11 手貼り・+4＝punch_self_impl／set_store_manager_punch／staff_pin_self_set／cast_pin_self_set）: 427→431 */ /* ★0200（2026-11-10 手貼り・+6−1＝notice_create_targets 6 引数／staff_labor_mark_paid／unmark_paid／auth_register_access／auth_cast_check_allowed／kiosk_person_active_of／kiosk_person_touch・set_store_cast_register drop）: 422→427 */ /* ★0198（2026-11-09 手貼り・+3＝cast_loan_grant／cast_loan_repay／cast_day_applied_of・作り直し 4 本は ±0）: 419→422 */ /* ★0197（2026-11-06・+1＝register_day_grant_set・作り直し 2 本は ±0）: 418→419 */ /* ★0196（2026-11-06・+2＝kiosk_person_claim／kiosk_person_end・作り直し 9 本は ±0）: 416→418 */  /* ★0195（2026-11-05・+6＝cast_day_deductions_set／deduction_rule_cast_set／deduction_rule_casts_get／line_link_block／line_link_remove／staff_allowances_set・set_deduction は 10 引数に作り直し±0・staff_attendance_confirm ±0）: 410→416 */ /* ★0194（2026-11-04・+1 kiosk_stock_levels・staff_attendance_confirm は作り直し±0）: 409→410 */ /* ★0193（2026-11-04・+6）: 403→409 */ /* ★0192（2026-11-02 適用・+9 関数）: 394→403 */ /* ★0191（2026-10-30 適用・+1 関数 setup_draft_set・+1 表 setup_drafts）← ★0190（2026-10-30 適用・+7）: 386→393 */ && cnt[0].t === 137 /* ★束 E（0278 の check_extensions・check_ext_nominations＋0281 の check_leaves）: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ /* ★0202a: 122→124 */ /* ★0201i: 121→122 */ /* ★0200: +staff_labor_payments */ /* ★0197（2026-11-06）: 表 119→120＝register_day_grants */ /* ★0195（2026-11-05・+3＝cast_day_deductions／deduction_rule_casts／staff_allowances）: 116→119 */ /* ★0194: 115→116（staff_labor_confirmed） */ /* ★0193: 114→115 */ /* ★0192: 112→114（staff_attendance_days／locks） */ /* ★0191: 111→112 */ && cnt[0].g === 238 /* ★束 E-2（0283〜0285・2026-12-08 18:52 CC が適用・GRANTS_DIFF_E2_1208 の新しい 6 本＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 232→238 */ /* ★束 E（0278〜0282・2026-12-08 CC が適用・GRANTS_DIFF_1208.md）: 上の 4 本が billing_writable_of の柵を持つ: 228→232 */ /* ★0275（569・shift_period_publish・束 D）: 227→228 */ /* ★0274（66・comp_plan_duplicate・束 P）: 226→227 */ /* ★0217（2026-11-26 14:42・A32 set_ext_shimei_fee 1 本） */ /* ★0210 版 3（2026-11-25 22:39・A31 3 本）: 222→225 */ /* ★0214 版 2: billing locked 220→222（set_break_punch・break_set） */ /* ★0213（2026-11-25・A29 set_punch_round） */ /* ★0211（2026-11-25・A28 2 本） */ /* ★0208（2026-11-25・A27 set_cast_rank_shift_time） */ /* ★0203 版 4（2026-11-24・A26 4 本）: 212→216 */ /* ★0201q（2026-11-18）: set_store_line_extra の 'billing locked'＝211→212 */ /* ★0201d（2026-11-13 夜）: register_special_open の 'billing locked'＝210→211 */ /* ★0201i: notice_set_rsvp の 'billing locked'＝209→210 */ /* ★0201c／e（2026-11-12）: 205→209 */ /* ★0201（2026-11-11 手貼り・+set_store_manager_punch）: 204→205 */ /* ★0200: +staff_labor_mark_paid／unmark_paid（ゲート済み）−set_store_cast_register */ /* ★0198（2026-11-09）: cast_loan_repay で 202→203 */ /* ★0197（2026-11-06・A18 register_day_grant_set） */ /* ★0195（2026-11-05）: +3（cast_day_deductions_set／deduction_rule_cast_set／staff_allowances_set＝billing_writable_of 内蔵）198→201 */ /* ★0193: +3（set_cast_sensitive_ext／set_staff_sensitive／set_membership_title） */ /* ★0192: +7（勤怠 2・取消 2・解除 2・availability_set_cast）188→195 */ /* ★0190（2026-10-30 適用）: kiosk_reactivate／kiosk_delete＝186→188 */ /* ★0188（2026-10-29 手貼り）: 384→386・110→111（withholding_rates） ← ★0187（2026-10-29 手貼り）: 382→384・185→186（remove_store_special_day） ← ★0183／0186（2026-10-27 手貼り）: 371→382・106→110・182→185 ← ★0185／0180（2026-10-27 手貼り）: 367→371・104→106・181→182 */ /* ★0175 v2／0176／0177（便 ON-1）: 関数 314→367・表 87→104・gated 160→181 */, JSON.stringify(cnt[0]));
  } finally { await db.end().catch(() => {}); }
}
void live().then(() => {
if (fails.length) { console.error(`✗ verify:nox-p172 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-p172 OK (${pass} checks)`);
}).catch((e) => { console.error("✗ verify:nox-p172 例外", e instanceof Error ? e.message : String(e)); process.exit(1); });
