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
  if (fails.length) { console.error(`✗ verify:nox-cast-overrides-1224 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f.slice(0, 420)); process.exit(1); }
  console.log(`verify:nox-cast-overrides-1224 OK (${pass} checks)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
