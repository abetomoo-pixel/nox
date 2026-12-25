/* verify:nox-close-cash-1225（12/25・相談役 08:15 の 4・Agoora の決め 08:20）: 締めの許可が在るキャストが締める時の現金支出（店の全員分の合計だけ・0366・12/25 10:30:45 に当てた後＝旗は true）。
 *   画面（report-board.tsx）の締めの欄の読みの塊をそのまま取り出し、偽の読み（店長＝全員分・キャスト＝自分の分だけ＝本番の RLS と同じ）で動かす。DB・env 不要・書込 0。 */
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url";
const root = process.cwd(), ts = createRequire(path.join(root, "package.json"))("typescript") as typeof import("typescript");
let pass = 0, ng = 0; const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else ng++; if (!ok) console.log(`  NG ${l}${d === undefined ? "" : ": " + JSON.stringify(d)}`); };
const src = fs.readFileSync(path.join(root, "app/(manage)/report/report-board.tsx"), "utf8").replace(/\r\n/g, "\n");
const a = src.indexOf('    void (async () => {\n      const { data: st } = await supabase.from("stores")', src.indexOf("const [payoutParts")), z = src.indexOf("\n    })();\n", a); if (a < 0 || z < 0) throw new Error("締めの欄の読みの塊が無い");
const code = ts.transpileModule("const run = async () => {\n" + src.slice(src.indexOf("\n", a) + 1, z) + "\n};", { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText + "\nreturn run;";
type Row = Record<string, unknown>; const day = "2026-12-25", me = "K", ot = "O"; const b = { store_id: "S", biz_date: day };
const T: Record<string, Row[]> = {
  transport: [{ ...b, cast_id: ot, amount: 2000, mode: "actual", status: "open" }, { ...b, cast_id: ot, amount: 1500, mode: "store", status: "open" }, { ...b, cast_id: ot, amount: 800, mode: "flat", status: "open" }, { ...b, cast_id: ot, amount: 600, mode: "actual", status: "cancelled" }],
  advances: [{ store_id: "S", advanced_on: day, cast_id: ot, amount: 5000, status: "open" }, { store_id: "S", advanced_on: day, cast_id: ot, amount: 700, status: "cancelled" }],
  daily_pays: [{ ...b, cast_id: ot, net: 10000, method: "transfer", cancelled_at: null }, { ...b, cast_id: me, net: 1000, method: null, cancelled_at: null }, { ...b, cast_id: ot, net: 400, method: null, cancelled_at: "x" }],
  payment_records: [{ store_id: "S", paid_at: day, cast_id: ot, paid_amount: 3000, method: "cash" }, { store_id: "S", paid_at: day, cast_id: ot, paid_amount: 900, method: "transfer" }],
  casts: [{ store_id: "S", id: me, name: "K", is_active: true }, { store_id: "S", id: ot, name: "O", is_active: true }],
};
(async () => {
  const imp = (p: string) => import(pathToFileURL(path.join(root, p)).href);
  const fl = await imp("lib/nox/rules-0175/flag.ts"), om = await imp("lib/nox/shift/okuri-mode.ts"), ps = await imp("lib/nox/payroll/pay-split.ts"), cp = { ...await imp("lib/nox/report/cash-payout.ts"), ...await imp("lib/nox/report/cast-payout.ts") };
  const look = async (cast: boolean, settings: Row, on = true, bad: string | null = null, today = day) => {
    const from = (t: string) => { let rows = t === "stores" ? [{ id: "S", settings_json: settings }] as Row[] : (T[t] ?? []).filter((r) => !cast || (t === "casts" ? r.id : r.cast_id) === me);
      const q: Row = { select: () => q, order: () => q, eq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] === v); return q; }, neq: (k: string, v: unknown) => { rows = rows.filter((r) => r[k] !== v); return q; }, is: (k: string, v: unknown) => { rows = rows.filter((r) => (r[k] ?? null) === v); return q; }, maybeSingle: async () => ({ data: rows[0] ?? null, error: null }), then: (f: (x: unknown) => unknown, g?: (e: unknown) => unknown) => Promise.resolve({ data: rows, error: null }).then(f, g) }; return q; };
    const all = (t: string, day_: string) => T[t].filter((r) => r[day_] === day && r.status !== "cancelled" && (r.cancelled_at ?? null) === null), sum = (rs: Row[], k: string) => rs.reduce((x, r) => x + Number(r[k]), 0);
    // 仮の関数（0366 の下書き）と同じ答え
    const totals = () => { const tr = settings.okuri_mode === "none" ? [] : all("transport", "biz_date"); return [{ cash_payout: sum(tr.filter((r) => (r.mode ?? "actual") === "actual"), "amount") + sum(all("advances", "advanced_on"), "amount") + sum(all("daily_pays", "biz_date").filter((r) => settings.pay_split !== "twice" || r.method == null || r.method === "cash"), "net") + sum(all("payment_records", "paid_at").filter((r) => r.method === "cash"), "paid_amount"), okuri_expense: sum(tr.filter((r) => r.mode === "store"), "amount") }]; };
    let parts: Record<string, number> | null = null, one: { cash_payout: number; okuri_expense: number } | null = null, store = 0; const calls: string[] = [];
    let err: boolean | null = null, tables: string[] = [];
    const names: Record<string, unknown> = { supabase: { from: (t: string) => { tables.push(t); return from(t); }, rpc: (n: string) => { calls.push(n); if (n === "cast_close_cash_totals" && bad) return Promise.resolve(bad === "error" ? { data: null, error: { message: "forbidden" } } : { data: [], error: null }); return Promise.resolve({ data: n === "cast_close_cash_totals" ? totals() : n === "register_cast_roster" ? T.casts : null, error: null }); } }, storeId: "S", bizDate: day, bizToday: today, isCast: cast, castPayOn: cast && on, alive: true, recloseTarget: null, canClose: true,
      mig0191On: () => true, mig0201nOn: () => true, rules0175On: () => true, ...om, ...ps, ...cp,
      setPayoutParts: (v: typeof parts) => { parts = v; }, setPayoutSum: (v: typeof one) => { one = v; }, setOkuriStoreSum: (v: number) => { store = v; }, setPayoutRows: () => {}, setPayoutCasts: () => {}, setPayoutNames: () => {}, setOkuriBaseAmt: () => {}, setOkuriActualStore: () => {}, setOkuriMode: () => {}, setCashFloat: () => {}, setPayoutErr: (v: boolean) => { err = v; } };
    await (new Function(...Object.keys(names), code)(...Object.values(names)) as () => Promise<void>)();
    const s = one as { cash_payout: number; okuri_expense: number } | null; return { payout: s ? Number(s.cash_payout) : parts ? cp.cashPayoutTotalOf(parts) as number : -1, expense: s ? Number(s.okuri_expense) : store, calls, tables, err: err as boolean | null, sum: s, parts };
  };
  for (const [n, st, want] of [["送りは立替・月 1 回払い", { okuri_mode: "actual" }, [21000, 1500]], ["送りなし", { okuri_mode: "none" }, [19000, 0]], ["月 2 回払い", { okuri_mode: "actual", pay_split: "twice" }, [11000, 1500]]] as [string, Row, number[]][]) {
    const g = await look(false, st), k = await look(true, st);
    check(`cc(1) 店長（${n}）＝現金支出 ${want[0]}・諸経費 ${want[1]}（今までどおり）`, g.payout === want[0] && g.expense === want[1], g);
    check(`cc(1) ★締めるキャスト（${n}）＝店長と同じ現金支出`, k.payout === g.payout, { 店長: g.payout, キャスト: k.payout }); if (want[1]) check(`cc(1) ★締めるキャスト（${n}）＝店長と同じ諸経費`, k.expense === g.expense, { 店長: g.expense, キャスト: k.expense });
    check(`cc(1) 店長（${n}）は仮の関数を呼ばない`, !g.calls.includes("cast_close_cash_totals"), g.calls);
  }
  const act = { okuri_mode: "actual" };
  const off = await look(true, act, false);
  check("cc(2-1) 旗が false の間、キャストは今のまま（関数を呼ばず、表の自分の行だけ）", off.payout === 1000 && off.expense === 0 && !off.calls.includes("cast_close_cash_totals") && off.sum === null, off);
  const on = await look(true, act);
  check("cc(2-2) ★旗が true のキャストは 4 つの表も名前の一覧も読まない・4 つの行ごとの額を持たない", on.parts === null && on.tables.join() === "stores" && on.calls.join() === "cast_close_cash_totals", { 表: on.tables, 関数: on.calls });
  for (const bad of ["error", "空"]) { const e = await look(true, act, true, bad); check(`cc(2-3) ★合計を読めない（${bad}）＝読めない印が立ち、合計も 0 円も入れない`, e.err === true && e.sum === null && e.payout === -1 && e.expense === 0, e); }
  check("cc(2-4) 合計を読めた時は、読めない印が立たない", on.err === false, on.err);
  const past = await look(true, act, true, null, "2026-12-26");
  check("cc(2-5) ★今日でない日のキャストは、内訳を出さず関数も呼ばない", past.sum === null && past.parts === null && past.calls.length === 0, past);
  const f = cp.castPayoutSumOf as (d: unknown, e: unknown) => unknown;
  check("cc(3-1) 答えの読み：文字の数は数に・空／欠け／負／小数／エラーは読めない", JSON.stringify(f([{ cash_payout: "21000", okuri_expense: "1500" }], null)) === '{"cash_payout":21000,"okuri_expense":1500}' && [[], null, [{ cash_payout: 1 }], [{ cash_payout: -1, okuri_expense: 0 }], [{ cash_payout: 1.5, okuri_expense: 0 }], [{ cash_payout: "x", okuri_expense: 0 }]].every((d) => f(d, null) === null) && f([{ cash_payout: 1, okuri_expense: 0 }], { message: "x" }) === null);
  check("cc(3-2) 合計＋その他（0 円の日は 0 円で締められる）", cp.castPayoutWithOtherOf({ cash_payout: 21000, okuri_expense: 0 }, 500) === 21500 && cp.castPayoutWithOtherOf({ cash_payout: 0, okuri_expense: 0 }, 0) === 0);
  check("cc(3-3) 字", cp.CAST_PAYOUT_ROW === "店の全員分の合計" && cp.CAST_PAYOUT_NOTE === "だれに幾らかは、店長の画面で見られます。" && cp.CAST_PAYOUT_UNREADABLE === "現金支出の合計を読めません。もう一度開くか、店長に締めてもらってください。");
  check("cc(4-1) 旗 0366＝true（12/25 に当てた後）・試しの旗で切り替わる", fl.MIG_0366_APPLIED === true && fl.mig0366On() === true && (fl.__set0366ForTest(false), fl.mig0366On()) === false && (fl.__set0366ForTest(null), fl.mig0366On()) === true);
  check("cc(4-2) ★画面：キャストで旗が true の時だけ・読めない間は［締める］を押せず、締める関数も止まる", src.includes("const castPayOn = isCast && mig0366On();") && src.includes("const castPayWait = castPayOn && bizDate === bizToday && !payoutSum;") && src.includes("disabled={locked || castPayWait}") && src.split("if (castPayWait) { setMsg(CAST_PAYOUT_UNREADABLE); return; }").length === 3 && src.includes('{payoutErr && !locked && <p className="rp-warn" role="alert" data-payout-cast-err="1">'));
  check("cc(4-3) ★画面：読めない間は、レジ内予定額と差を「—」にする", src.includes('{castPayWait && !boxFix ? "—" : <>{boxFix ? yen(expected)') && src.includes("castPayWait && !boxFix ? <b"));
  const row = src.slice(src.indexOf('data-payout-row="castSum"') - 60, src.indexOf('data-payout-cast-note="1"') + 60);
  check("cc(4-4) ★画面：合計の 1 行は押せない（明細を開くボタンが無い）", row.includes("{CAST_PAYOUT_ROW}") && row.includes("{CAST_PAYOUT_NOTE}") && !row.includes("<button") && !row.includes("onClick"));
  console.log(ng ? `verify:nox-close-cash-1225 NG ${ng}（OK ${pass}）` : `verify:nox-close-cash-1225 OK (${pass} checks)`); process.exit(ng ? 1 : 0);
})();
