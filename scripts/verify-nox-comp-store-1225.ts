/* verify:nox-comp-store-1225（12/25 相談役 11:45 の 3 のイ・DB なし・書込 0）: 待遇プラン・控除・ノルマの画面の一覧は、今見ている店の行だけ。
 *   comp-sections.tsx の useCompData の読みと、NormTab の「全員を選ぶ」「まとめて入力」の塊をそのまま取り出し、2 つの店の行を持つ偽の読み書きで動かす。
 *   cs(1) 経営者（会社の全部の店の行が読める）でも 7 つの読みが今見ている店の行だけ ／ cs(2) ノルマの「全員を選ぶ」と保存も今見ている店の人だけ
 *   cs(3) 店が 1 つの会社と店長（1 つの店の行だけが読める）は変わらない ／ cs(4) 読めない時は直前の値のまま ／ cs(5) 字でも、読みの 7 本全部に店の絞りが在る */
import fs from "node:fs";
import ts from "typescript";
const src = fs.readFileSync("app/(manage)/master/cast-comp/comp-sections.tsx", "utf8").replace(/\r\n/g, "\n");
let n = 0, ng = 0; const check = (l: string, ok: boolean, d?: unknown) => { n++; if (!ok) { ng++; console.log("  NG " + l + (d === undefined ? "" : ": " + JSON.stringify(d).slice(0, 500))); } };
const between = (x: string, y: string) => { const i = src.indexOf(x), j = src.indexOf(y, i); if (i < 0 || j < 0) throw new Error("塊が無い: " + x); return src.slice(i, j); };
const js = (t: string) => ts.transpileModule(t, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
const loadSrc = between("  const load = useCallback(async () => {", "  useEffect(() => { void load(); }, [load]);");
const pickSrc = between("  const normOf = (cid: string)", "  const fmt = (v: number");
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const TABS = ["comp_plans", "casts", "cast_plan", "cast_norms", "deductions", "custom_back_defs"] as const, OUT = ["plans", "casts", "castPlans", "norms", "deductions", "backs"] as const;
const rowsOf = (s: string): Record<string, Row[]> => ({
  comp_plans: [{ id: s + "p", store_id: s, name: "プラン" + s }], casts: [1, 2].map((k) => ({ id: s + k, store_id: s, name: "人" + s + k, is_active: true })).concat([{ id: s + "9", store_id: s, name: "退店" + s, is_active: false }]),
  cast_plan: [{ cast_id: s + "1", plan_id: s + "p", store_id: s, valid_to: null }, { cast_id: s + "1", plan_id: s + "old", store_id: s, valid_to: "2026-11-30" }], cast_norms: [{ id: s + "n", cast_id: s + "1", store_id: s, period: "2026-12", days_target: 5 }],
  deductions: [{ id: s + "d", store_id: s, name: "控除" + s }], custom_back_defs: [{ id: s + "b", store_id: s, name: "バック" + s }], penalty_config: [{ store_id: s, fine_late: 1 }] });
const merge = (...a: Record<string, Row[]>[]) => Object.fromEntries(Object.keys(a[0]).map((k) => [k, a.flatMap((x) => x[k])]));
const TWO = merge(rowsOf("A"), rowsOf("B")), ONE = rowsOf("A");
async function load(db: Record<string, Row[]>, storeId: string, state: Row = {}, bad = "") {
  const from = (t: string) => { let rows = db[t]; const err = bad === t ? { message: "x" } : null; const q: Row = { select: () => q, order: () => q, eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; }, is: (k: string, v: unknown) => { rows = rows.filter((r) => (r[k] ?? null) === v); return q; }, maybeSingle: async () => ({ data: err ? null : rows.length > 1 ? null : rows[0] ?? null, error: err }), then: (f: (x: unknown) => unknown) => Promise.resolve({ data: err ? null : rows, error: err }).then(f) }; return q; };
  const names: Row = { useCallback: (f: unknown) => f, supabase: { from }, storeId, rpcErrJa: (x: string) => x, onError: (m: string) => { state.err = m; } };
  for (const k of [...OUT, "penalty", "penaltyExists"]) names["set" + k[0].toUpperCase() + k.slice(1)] = (v: unknown) => { state[k] = v; };
  await new Function(...Object.keys(names), js(loadSrc) + "\nreturn load();")(...Object.values(names)); return state;
}
const ids = (s: Row) => OUT.map((k) => (s[k] as Row[]).map((r) => r.id ?? r.plan_id).join("+"));
async function pickAll(s: Row) {
  const sent: string[] = []; let picked = new Set<string>();
  const run = (what: string) => { const names: Row = { casts: s.casts, norms: s.norms, period: "2026-12", picked, busy: false, bulk: { days: "10", dohan: "", sales: "", shimei: "" }, setPicked: (v: unknown) => { picked = typeof v === "function" ? (v as (x: Set<string>) => Set<string>)(picked) : v as Set<string>; }, setBulk: () => {}, setBusy: () => {}, setMsg: () => {}, reload: async () => {}, normBulkArgsOf: () => ({}), compErrJa: (x: string) => x, supabase: { rpc: async (_: string, a: Row) => { sent.push(a.p_cast_id); return { error: null }; } } };
    return new Function(...Object.keys(names), js(pickSrc) + `\nreturn ${what};`)(...Object.values(names)); };
  run("toggleAll()"); const all = [...picked]; const on = run("allOn") as boolean; await run("saveBulk()"); return { all, on, sent };
}
async function main() {
  const A = ["Ap", "A1+A2", "Ap", "An", "Ad", "Ab"], B = A.map((x) => x.replace(/A/g, "B"));
  const a = await load(TWO, "A"), b = await load(TWO, "B");
  TABS.forEach((t, i) => check(`cs(1-${i + 1}) ★経営者・2 つの店: ${t} は今見ている店の行だけ`, ids(a)[i] === A[i] && ids(b)[i] === B[i], { a: ids(a)[i], b: ids(b)[i] }));
  check("cs(1-7) 店を切り替えて読み直すと、前の店の行は 1 つも残らない", ids(await load(TWO, "B", await load(TWO, "A"))).join() === B.join());
  check("cs(1-8) 減額の設定（前から店で絞っている物）は今までどおり", a.penalty?.store_id === "A" && b.penalty?.store_id === "B" && a.penaltyExists === true);
  const pa = await pickAll(a);
  check("cs(2-1) ★ノルマの「全員を選ぶ」＝今見ている店の人だけ", pa.all.join() === "A1,A2" && pa.on, pa);
  check("cs(2-2) ★そのまま「まとめて入力」を保存しても、ほかの店の人には送らない", pa.sent.join() === "A1,A2", pa);
  const one = await load(ONE, "A"), po = await pickAll(one);
  check("cs(3-1) 店が 1 つの会社と店長（1 つの店の行だけが読める）＝一覧は変わらない・在籍だけ・今の割当だけ", ids(one).join() === A.join(), ids(one));
  check("cs(3-2) 同じ＝「全員を選ぶ」も変わらない", po.all.join() === "A1,A2" && po.sent.join() === "A1,A2", po);
  const kept = await load(ONE, "A", { ...one }, "comp_plans");
  check("cs(4-1) 読めない時は直前の値のまま・赤い帯の字", kept.plans === one.plans && String(kept.err).includes("一覧の読取に失敗"), kept.err);
  const reads = loadSrc.split("\n").filter((l) => l.includes("supabase.from("));
  check("cs(5-1) ★読みは 7 本・全部に店の絞りが在る（1 本でも外れたら赤）", reads.length === 7 && reads.every((l) => l.includes('.eq("store_id", storeId)')), reads.filter((l) => !l.includes('.eq("store_id", storeId)')).map((l) => l.trim().slice(0, 60)));
  console.log(ng ? `verify:nox-comp-store-1225 NG ${ng}（OK ${n - ng}）` : `verify:nox-comp-store-1225 OK (${n} checks)`);
  if (ng) process.exit(1);
}
void main();
