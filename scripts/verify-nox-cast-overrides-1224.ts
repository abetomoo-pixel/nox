/*
 * verify:nox-cast-overrides-1224 — 報酬の上書きの直し（相談役 12/24 19:50 の F・19:55）: 欄に無い設定を消さない（DB 不触・env 不要）。
 *   画面の保存の式（saveRow・saveRule）を画面の file からそのまま取り出し、偽の読み書きで動かして、送る中身を見る。
 *   npm run verify:nox-cast-overrides-1224。直す前の木で赤を見る時：その木の根に居て、この file を tsx で流す（読む先は今居る木）。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const root = process.cwd(), ts = createRequire(path.join(root, "package.json"))("typescript") as typeof import("typescript");
let pass = 0; const fails: string[] = [];
const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else fails.push(l + (d === undefined ? "" : `: ${JSON.stringify(d)}`)); };
const sorted = (o: unknown) => JSON.stringify(Object.entries((o ?? {}) as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)));
const same = (l: string, a: unknown, b: unknown) => check(l, sorted(a) === sorted(b), a);
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
/** 画面の file から、頭の字で始まる関数を 1 つ取り出す（終わり＝同じ字下げの閉じかっこ） */
const cut = (s: string, head: string) => { const i = s.indexOf(head); if (i < 0) throw new Error("無い: " + head); const ind = /^\s*/.exec(head)![0]; const j = s.indexOf(`\n${ind}}\n`, i); return s.slice(i, j + ind.length + 3); };
const run = <T>(code: string, names: Record<string, unknown>, ret: string): T => new Function(...Object.keys(names), ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText + `\nreturn ${ret};`)(...Object.values(names)) as T;
type Ov = Record<string, number | string>;
const FULL: Ov = { base: 3000, honBackMode: "per_count", honBack: 4500, dohanBack: 1000, pay_rule: "per_shift", per_shift_amount: 20000, productBackFixedHon: 500, productBackFixedJonai: 300, productBackFixedFree: 100 };

type Row = { cast_id: string; plan_id: string; overrides_json: Ov; valid_from: string; valid_to: string | null };
const TODAY = "2026-12-26", THIS = "2026-12-01", NEXT = "2027-01-01";
const C = { id: "C", store_id: "S", employment: null };

async function main() {
  const pr = await import(pathToFileURL(path.join(root, "lib/nox/cast/pay-rule.ts")).href) as typeof import("../lib/nox/cast/pay-rule");
  const cs = src("app/(manage)/master/cast-comp/comp-sections.tsx"), cb = src("app/(manage)/casts/casts-board.tsx");
  // (1) 割り当ての表の［変更］
  const draftFrom = run<(j: Ov) => Record<string, unknown>>(cut(cs, "function ovDraftFrom("), {}, "ovDraftFrom");
  const saveRow = async (cur: Ov | null, open: boolean, edit: Record<string, unknown> = {}) => {
    const sent: Record<string, unknown>[] = [], msgs: unknown[] = [];
    const f = run<(c: string) => Promise<void>>(cut(cs, "  function buildOverrides(") + cut(cs, "  async function saveRow("), {
      supabase: { rpc: async (n: string, a: Record<string, unknown>) => { sent.push({ n, ...a }); return { error: null }; } }, setMsg: (m: unknown) => msgs.push(m), cpOf: () => (cur ? { plan_id: "P", overrides_json: cur, valid_from: "2026-12-01" } : undefined),
      rowPlan: {}, rowDate: {}, openOv: open ? "C" : null, ovd: { ...draftFrom(cur ?? {}), ...edit }, planMonthFromOf: (x: string) => x, monthDefaultOf: () => "2027-01-01", mig0316On: () => true, planValidFromArgOf: () => null,
      compErrJa: String, planMonthLabelOf: String, setRowDate: () => {}, setOpenOv: () => {}, reload: async () => {}, replaceOverrides: pr.replaceOverrides, PANEL_OVERRIDE_KEYS: pr.PANEL_OVERRIDE_KEYS,
    }, "saveRow");
    await f("C"); return { ov: sent[0]?.p_overrides, n: sent.length, msgs };
  };
  same("ov(1-1) 欄を閉じて保存＝今の設定のまま", (await saveRow(FULL, false)).ov, FULL);
  same("ov(1-2) ★欄を開いて、何も変えずに保存＝今の設定のまま（報酬型と額が残る）", (await saveRow(FULL, true)).ov, FULL);
  same("ov(1-3) ★欄を開いて時給と同伴を変える＝変えた物だけ変わる", (await saveRow(FULL, true, { base: "3500", dohanVal: "2000" })).ov, { ...FULL, base: 3500, dohanBack: 2000 });
  { const { base: _b, ...rest } = FULL; void _b; same("ov(1-4) ★時給を「既定を使う」に戻す＝時給だけ消える", (await saveRow(FULL, true, { useBase: true })).ov, rest); }
  { const { honBack: _h, ...rest } = FULL; void _h; same("ov(1-5) ★本指名を率に変える＝前の円の額は残らない・報酬型は残る", (await saveRow(FULL, true, { honMode: "rate", honVal: "30" })).ov, { ...rest, honBackMode: "rate", honBackRate: 30 }); }
  { const { productBackFixedHon: _p, ...rest } = FULL; void _p; same("ov(1-6) ★商品バックの欄を空にする＝その 1 つだけ消える", (await saveRow(FULL, true, { pbHon: "" })).ov, rest); }
  for (const cur of [{ pay_rule: "fixed", fixed_amount: 300000 }, { pay_rule: "shift_guarantee" }] as Ov[]) same(`ov(1-7) ★報酬型 ${cur.pay_rule} だけの人が欄を開いて保存＝残る`, (await saveRow(cur, true)).ov, cur);
  same("ov(1-8) 上書きの無い人が欄を開いて保存＝空のまま", (await saveRow({}, true)).ov, {});
  { const r = await saveRow(FULL, true, { base: "" }); check("ov(1-9) 値が空の欄が在れば送らない（今までどおり）", r.n === 0 && r.msgs.length === 1, r); }

  // (2) キャスト管理の「報酬型」の保存
  const saveRule = async (cur: Ov, rule: string, amount: string) => {
    const sent: Record<string, unknown>[] = [], msgs: { kind: string }[] = [];
    const f = run<(c: Record<string, unknown>) => Promise<void>>(cut(cb, "  async function saveRule("), {
      supabase: { rpc: async (n: string, a: Record<string, unknown>) => { sent.push({ n, ...a }); return { error: null }; } }, ruleForm: { rule, amount }, castPlanOf: { C: { planId: "P", ov: cur } }, setRuleMsg: (m: { kind: string }) => { if (m) msgs.push(m); },
      amountKeyOf: pr.amountKeyOf, overridesWithRule: pr.overridesWithRule, payRuleLabelOf: pr.payRuleLabelOf, ruleEffectLabelOf: () => null, setBusy: () => {}, mig0316On: () => true, planEntryMonthOf: () => ({ from: "2026-12-01", ym: "2026-12", bumped: false }), today: "2026-12-24", planMinRead: async () => null,
      rpcErrJa: String, planEntryBumpedJaOf: String, planMonthLabelOf: String, setRuleForm: () => {}, loadPlans: async () => {},
    }, "saveRule");
    await f({ id: "C", store_id: "S", employment: null }); return { ov: sent[0]?.p_overrides, n: sent.length, msgs };
  };
  same("ov(2-1) ★1 稼働固定の額を変える＝商品バックの固定額 3 つが残る", (await saveRule(FULL, "per_shift", "25,000")).ov, { ...FULL, per_shift_amount: 25000 });
  { const { pay_rule: _r, per_shift_amount: _a, ...rest } = FULL; void _r; void _a;
    same("ov(2-2) ★時間報酬に戻す＝報酬型と額だけ消える", (await saveRule(FULL, "actual", "")).ov, rest);
    same("ov(2-3) ★固定給に変える＝前の 1 稼働の額は残らない", (await saveRule(FULL, "fixed", "300000")).ov, { ...rest, pay_rule: "fixed", fixed_amount: 300000 }); }
  { const r = await saveRule({ ...FULL, guarantee: true } as unknown as Ov, "fixed", "1"); check("ov(2-4) 保証時給の期間中は送らない（今までどおり）", r.n === 0, r); }

  // (3) 名簿は 1 か所・set_cast_plan が受け取る設定と同じ
  const dir = path.join(root, "supabase/migrations"), file = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().filter((f) => /create or replace function public\.set_cast_plan\(/i.test(fs.readFileSync(path.join(dir, f), "utf8"))).at(-1)!;
  const sql = fs.readFileSync(path.join(dir, file), "utf8").replace(/--[^\n]*/g, ""), at = sql.search(/create or replace function public\.set_cast_plan\(/i);
  const white = [...(/v_key not in \(([\s\S]*?)\) then/i.exec(sql.slice(at))?.[1] ?? "").matchAll(/'([A-Za-z_]+)'/g)].map((m) => m[1]).sort();
  const roster = [...((pr as { CAST_OVERRIDE_KEYS?: readonly string[] }).CAST_OVERRIDE_KEYS ?? [])].sort();
  check(`ov(3-1) ★名簿（CAST_OVERRIDE_KEYS）＝set_cast_plan が受け取る設定（${file.slice(0, 4)}）と同じ＝増えたら赤`, white.length >= 14 && JSON.stringify(white) === JSON.stringify(roster), { white, roster });
  const own = [...(pr.PANEL_OVERRIDE_KEYS ?? []), ...(pr.PAY_RULE_KEYS ?? [])].sort();
  check("ov(3-2) ★どの設定も、直す欄がちょうど 1 つ在る（割り当ての表の欄＋報酬型の欄＝名簿）", own.length > 0 && JSON.stringify(own) === JSON.stringify(roster), own);
  const po = /export type PlanOverride = Partial<([\s\S]*?)>(?: & \{([\s\S]*?)\n\})?;/.exec(src("lib/nox/pay.ts"));
  const payKeys = po ? [...po[0].replace(/\/\/[^\n]*/g, "").matchAll(/"([A-Za-z_]+)"|^\s+([A-Za-z_]+)\?:/gm)].map((m) => m[1] ?? m[2]) : [];
  check("ov(3-3) 給与の計算が読む上書き（PlanOverride）は、どれも名簿に在る", payKeys.length >= 10 && payKeys.every((k) => roster.includes(k)), payKeys);
  same("ov(3-4) ★名簿に無い設定も黙って消さない（保証時給の印だけは持ち込まない）", pr.replaceOverrides?.({ base: 1, あとから増えた: 2, guarantee: 3 }, pr.PAY_RULE_KEYS, {}), { base: 1, あとから増えた: 2 });
  const walk = (d: string): string[] => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const pages = ["app", "components", "lib"].flatMap(walk);
  const twice = pages.filter((p) => p !== "lib/nox/cast/pay-rule.ts" && /"honBackMode",\s*"honBackRate"/.test(src(p)));
  check("ov(3-5) 上書きの名簿を、ほかの file に書き写していない", twice.length === 0, twice);
  // (4) プランの読み直し（相談役 12/26 14:10・15:10）: 今月から別のプランに替えて、開き直さずに報酬型を保存しても、プランが前に戻らない。偽の set_cast_plan は 0316 の月の決まりだけを写した物
  { const ps = await import(pathToFileURL(path.join(root, "lib/nox/cast/plan-switch.ts")).href) as typeof import("../lib/nox/cast/plan-switch");
    const lpHead = "  const loadPlans = useCallback(async () => {", lpAt = cb.indexOf(lpHead), lpEnd = cb.indexOf("\n  }, [today]);", lpAt);
    if (lpAt < 0 || lpEnd < 0) throw new Error("loadPlans が無い");
    const loadPlansSrc = `async function loadPlans() {${cb.slice(lpAt + lpHead.length, lpEnd)}\n}`;
    const savePlanSrc = cut(cb, "  async function savePlan("), saveRuleSrc = cut(cb, "  async function saveRule(");

    /** 画面を 1 つ開いた形。S＝画面が持つ物・rows＝DB の行（偽）・sent＝送った物 */
    const open = async (first: Ov) => {
      const rows: Row[] = [{ cast_id: "C", plan_id: "A", overrides_json: { ...first }, valid_from: "2026-10-01", valid_to: null }];
      const ev: string[] = []; let busy = false; const setBusy = (b: boolean) => { busy = b; ev.push(b ? "押せない" : "押せる"); }; const sent: { p_plan_id: string; p_overrides: Ov; p_valid_from: string | null }[] = [], errs: string[] = [];
      const S = { castPlanOf: {} as Record<string, { planId: string; ov: Ov }>, planRowsOf: {} as Record<string, unknown[]> };
      const plans = ["A", "B"].map((id) => ({ id, name: id, base: 2500, is_active: true, store_id: "S" }));
      const answer = (t: string) => ({ data: t === "cast_plan" ? structuredClone(rows) : t === "comp_plans" ? plans : null, error: null });
      const from = (t: string) => { const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(answer(t)).then(ok), maybeSingle: async () => ({ data: null, error: null }) }; for (const k of ["select", "eq", "in", "order"]) q[k] = () => q; return q; };
      const rpc = async (n: string, a: { p_plan_id: string; p_overrides: Ov; p_valid_from: string | null }) => {
        if (n !== "set_cast_plan") throw new Error("思わぬ関数: " + n);
        sent.push(structuredClone(a));
        const cur = rows.find((r) => r.valid_to === null)!, f = a.p_valid_from!;
        if (f.slice(0, 7) === cur.valid_from.slice(0, 7)) { cur.plan_id = a.p_plan_id; cur.overrides_json = a.p_overrides; return { error: null }; }
        if (f <= cur.valid_from) { errs.push("bad valid_from"); return { error: { message: "bad valid_from" } }; }
        const d = new Date(f + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() - 1); cur.valid_to = d.toISOString().slice(0, 10);
        rows.push({ cast_id: "C", plan_id: a.p_plan_id, overrides_json: a.p_overrides, valid_from: f, valid_to: null }); return { error: null };
      };
      const none = () => {}, supabase = { from, rpc };
      const loadPlans = () => run<() => Promise<void>>(loadPlansSrc, { supabase, today: TODAY, setActivePlans: none, setPlansById: none, setCastPlanOf: (m: typeof S.castPlanOf) => { S.castPlanOf = m; }, setPlanRowsOf: (m: typeof S.planRowsOf) => { S.planRowsOf = m; }, plansById: {} }, "loadPlans")();
      // 体入の台帳の読み（load）は、プランを 1 つも変えない＝何もしない
      const savePlan = (planId: string, ym1: string) => run<(c: typeof C) => Promise<void>>(savePlanSrc, {
        supabase, planForm: { planId, from: ym1 }, setPlanMsg: none, today: TODAY, mig0205On: () => true, planMin: null, planSwitchValidate: ps.planSwitchValidate, planSwitchErrJa: String, NOTE_PLAN_SWITCH: "",
        setBusy, planSwitchOverridesOf: pr.planSwitchOverridesOf, planRowsOf: S.planRowsOf, activePlans: plans, setPlanForm: none, load: async () => {}, loadPlans: async () => { await loadPlans(); ev.push("読み直した"); },
      }, "savePlan")(C);
      const saveRule = (rule: string, amount: string, during?: () => Promise<void>) => run<(c: typeof C) => Promise<void>>(saveRuleSrc, {
        supabase, ruleForm: { rule, amount }, castPlanOf: S.castPlanOf, setRuleMsg: none, amountKeyOf: pr.amountKeyOf, overridesWithRule: pr.overridesWithRule, payRuleLabelOf: pr.payRuleLabelOf, ruleEffectLabelOf: () => null, setBusy,
        mig0316On: () => true, planEntryMonthOf: ps.planEntryMonthOf, today: TODAY, planMinRead: async () => null, rpcErrJa: String, planEntryBumpedJaOf: String, planMonthLabelOf: String, setRuleForm: none, loadPlans: async () => { ev.push("読み直しの始め"); if (during && !busy) { const d = during; during = undefined; await d(); } await loadPlans(); ev.push("読み直した"); },
      }, "saveRule")(C);
      await loadPlans();
      return { rows, sent, errs, ev, S, savePlan, saveRule, now: () => rows.find((r) => r.valid_to === null)! };
    };

    const OV: Ov = { base: 3000, honBackMode: "per_count", honBack: 4500, productBackFixedHon: 500 };
    { const x = await open(OV); await x.savePlan("B", THIS); await x.saveRule("per_shift", "20000");
      check("ov(4-1) ★今月から B に替えて、続けて報酬型を保存＝送るプランは B", x.sent.length === 2 && x.sent[1].p_plan_id === "B", x.sent.map((s) => s.p_plan_id));
      check("ov(4-2) ★その後の割り当て＝プラン B・報酬型は新しい値・ほかの上書きは残る", x.now().plan_id === "B" && sorted(x.now().overrides_json) === sorted({ ...OV, pay_rule: "per_shift", per_shift_amount: 20000 }), x.now()); }
    { const x = await open(OV); await x.savePlan("B", THIS);
      check("ov(4-3) ★プランの保存の後、画面が持つプランは B", x.S.castPlanOf.C?.planId === "B", x.S.castPlanOf.C); }
    { const x = await open(OV); await x.savePlan("B", NEXT); await x.saveRule("per_shift", "20000");
      check("ov(4-4) 翌月から B に替えて、続けて報酬型を保存＝関数が断り、翌月の B は残る（今までどおり）", x.errs.length === 1 && x.now().plan_id === "B" && x.now().valid_from === NEXT, { errs: x.errs, now: x.now() }); }
    { const x = await open(OV); await x.saveRule("per_shift", "20000"); await x.savePlan("B", THIS);
      check("ov(4-5) 逆の順（報酬型 → 今月から B）＝プラン B・報酬型は新しい値（今までどおり）", x.now().plan_id === "B" && sorted(x.now().overrides_json) === sorted({ ...OV, pay_rule: "per_shift", per_shift_amount: 20000 }), x.now()); }
    { const x = await open(OV); await x.savePlan("B", THIS);
      check("ov(4-6) ★プランの保存＝読み直しが終わるまで、ボタンを押せないまま", x.ev.join("→") === "押せない→読み直した→押せる", x.ev); }
    { const x = await open(OV); await x.savePlan("B", THIS); x.ev.length = 0; await x.savePlan("A", "2026-11-01");
      check("ov(4-7) 関数が断った時も、ボタンは押せる形に戻る", x.errs.length === 1 && x.ev.join("→") === "押せない→押せる", { errs: x.errs, ev: x.ev }); }
    // 報酬型の後の読み直しの便（相談役 12/26 15:25）: 読み直しの間に［切り替える］を押す人＝押せない時は、押せる形に戻ってから押し直す
    const NEW = { ...OV, pay_rule: "per_shift", per_shift_amount: 20000 };
    { const x = await open(OV); let pressed = false; const press = async () => { pressed = true; await x.savePlan("B", THIS); };
      await x.saveRule("per_shift", "20000", press); if (!pressed) await press(); // 読み直しの間に押せなかった＝押せる形に戻ってから押す
      check("ov(4-9) ★報酬型を保存 → 読み直しの間にプランを切り替える＝送る上書きは新しい報酬型", x.sent.length === 2 && x.sent[1].p_plan_id === "B" && sorted(x.sent[1].p_overrides) === sorted(NEW), x.sent.map((s) => s.p_overrides));
      check("ov(4-10) ★その後の割り当て＝プラン B・報酬型は新しい値・ほかの上書きは残る", x.now().plan_id === "B" && sorted(x.now().overrides_json) === sorted(NEW), x.now()); }
    { const x = await open(OV); await x.saveRule("per_shift", "20000");
      check("ov(4-11) ★報酬型の保存＝読み直しが終わるまで、ボタンを押せないまま", x.ev.join("→") === "押せない→読み直しの始め→読み直した→押せる", x.ev); }
    { const x = await open(OV); await x.savePlan("B", NEXT); x.ev.length = 0; await x.saveRule("per_shift", "20000");
      check("ov(4-12) 関数が断った時も、ボタンは押せる形に戻る（今までどおり）", x.errs.length === 1 && x.ev.join("→") === "押せない→押せる", { errs: x.errs, ev: x.ev }); }
    const two = [{ id: "a", store_id: "S1" }, { id: "b", store_id: "S2" }];
    check("ov(4-8) ★選ばせる候補（プラン・体入の間のプラン・本採用の後のプラン・指名料ランク）は、その人の店の物だけ", JSON.stringify(ps.ofStoreRows(two, "S2")) === JSON.stringify([two[1]]) && ps.ofStoreRows(two, "").length === 0
      && cb.includes("items={ofStoreRows(activePlans, selCast.store_id).map(") && cb.split("ofStoreRows(activePlans, sid)").length === 4 && cb.split("ofStoreRows(activePlans, selCast.store_id)").length === 5
      && cb.includes("ranks.filter((r) => (r.is_active && r.store_id === selCast.store_id) || r.id === selCast.rank_id)") && !/activePlans\.(some|filter|map)\(|activePlans\[0\]/.test(cb)
      && cb.includes('from("comp_plans").select("id, store_id, name, ') && src("app/(manage)/casts/page.tsx").includes('.select("id, name, is_active, store_id")'));
  }
  if (fails.length) { console.error(`✗ verify:nox-cast-overrides-1224 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f.slice(0, 420)); process.exit(1); }
  console.log(`verify:nox-cast-overrides-1224 OK (${pass} checks)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
