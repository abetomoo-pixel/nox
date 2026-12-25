/* verify:nox-ryokin-kirikae-1225（12/25 相談役 14:50 の 1・DB なし・書込 0）: 時間帯料金の「有効／無効」・延長の既定の切り替え・指名料金の保存で、触っていない値が消えない。
 *   画面の関数（upsertRule・freshRules・resendRule・toggleBand・setDefault・saveRankRow）を pricing-board.tsx から取り出し、mig 0279 の set_pricing_rule と同じ決まりの偽の保存
 *   （名前と既定は、送らなければ空・false で上書き。割合は送らなければ今の値）で動かす。読めない時・行が消えていた時は何も送らない。 */
import fs from "node:fs"; import path from "node:path"; import ts from "typescript";
const root = process.cwd();
let pass = 0, ng = 0; const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else ng++; if (!ok) console.log(`  NG ${l}${d === undefined ? "" : "：" + JSON.stringify(d).slice(0, 300)}`); };
type Row = Record<string, unknown> & { id: string; is_active: boolean; name: string | null; is_default_ext: boolean; fee_kind: string; amount: number };
const src = fs.readFileSync(path.join(root, "app/(manage)/master/pricing/pricing-board.tsx"), "utf8").replace(/\r\n/g, "\n");
const cut = (head: string, tail: string) => { const a = src.indexOf(head); if (a < 0) throw new Error("無い：" + head); return src.slice(a, src.indexOf(tail, a) + tail.length); };
const fns = [cut("  async function upsertRule(", "\n  }\n"), cut("  async function toggleBand(", "\n  }\n"), cut("            const setDefault = async (", "\n            };\n"), cut("  async function saveRankRow(", "\n  }\n")];
const extra = ["  async function freshRules(", "  async function resendRule("].filter((h) => src.includes(h)).map((h) => cut(h, "\n  }\n"));
const js = ts.transpileModule([...extra, ...fns, "return { toggleBand, setDefault, saveRankRow };"].join("\n"), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const row = (o: Partial<Row>): Row => ({ id: "x", store_id: "S", fee_kind: "set", seat_kind: null, dow_mask: 15, time_from_min: 1200, time_to_min: 60, rank_id: null, amount: 6000, duration_min: 60, priority: 1, is_active: true, name: "平日", tax_category: "taxable_10",
  category_id: null, billing_unit: null, is_default_ext: false, ext_fee_pct: null, ext_back_pct: null, vip_timing: "per_set", vip_ext_amount: null, price_mode: "base", time_end: "extend", created_at: "a", ...o }) as Row;
const mount = (dbRows: Row[], screen = dbRows.map((r) => ({ ...r })), readErr = false) => {
  const sent: Record<string, unknown>[] = [], msgs: unknown[] = [];
  const supabase = {
    from: () => { const f: ((r: Row) => boolean)[] = []; const q = { select: () => q, eq: (k: string, v: unknown) => { f.push((r) => r[k] === v); return q; }, in: (k: string, v: unknown[]) => { f.push((r) => v.includes(r[k])); return q; }, order: () => q,
      then: (ok: (x: unknown) => unknown) => Promise.resolve(readErr ? { data: null, error: { message: "x" } } : { data: dbRows.filter((r) => f.every((g) => g(r))).map((r) => ({ ...r })), error: null }).then(ok) }; return q; },
    rpc: async (_n: string, a: Record<string, unknown>) => { sent.push(a); const r = dbRows.find((x) => x.id === a.p_id); if (!r) return { data: null, error: { message: "not found" } }; const def = (a.p_is_default_ext as boolean) ?? false;
      if (def && a.p_is_active) for (const y of dbRows) if (y.id !== r.id && y.fee_kind === "extension") y.is_default_ext = false;
      Object.assign(r, { seat_kind: a.p_seat_kind, dow_mask: a.p_dow_mask, time_from_min: a.p_time_from_min, time_to_min: a.p_time_to_min, amount: a.p_amount, duration_min: a.p_duration_min, priority: a.p_priority, is_active: a.p_is_active,
        name: (a.p_name as string) ?? null, tax_category: a.p_tax_category, category_id: a.p_category_id, billing_unit: a.p_billing_unit, is_default_ext: def });
      if (a.p_ext_fee_pct !== undefined) Object.assign(r, { ext_fee_pct: a.p_ext_fee_pct, ext_back_pct: a.p_ext_back_pct }); return { data: r.id, error: null }; } };
  const f = new Function("supabase", "storeId", "rules", "shadowGuard", "setBusy", "setMsg", "reload", "ruleErrJa", "lastRuleIdRef", "mig0279On", "rankVals", "shimeiCell", js)(supabase, "S", screen, () => null, () => {}, (m: unknown) => msgs.push(m), async () => {}, String, { current: null }, () => true, { R: { hon: "4000", jonai: "2000" } }, (rk: string, fk: string) => screen.find((r) => r.rank_id === rk && r.fee_kind === fk)) as
    { toggleBand: (b: unknown) => Promise<void>; setDefault: (r: Row) => Promise<void>; saveRankRow: (k: string) => Promise<void> };
  const band = (ids: string[]) => { const all = screen.filter((r) => ids.includes(r.id)); return { all, allActive: all.every((r) => r.is_active), key: "k" }; };
  return { f, sent, msgs, band, db: dbRows };
};
const keep = (a: Row, b: Row) => Object.keys(a).filter((k) => k !== "is_active" && JSON.stringify(a[k]) !== JSON.stringify(b[k]));
(async () => {
  const mk = () => [row({ id: "s" }), row({ id: "e", fee_kind: "extension", amount: 3000, duration_min: 30, is_default_ext: true, ext_fee_pct: 50, ext_back_pct: 50 }), row({ id: "v", fee_kind: "vip_charge", seat_kind: "VIP", amount: 5000, duration_min: null, billing_unit: "table", vip_ext_amount: 2000 })];
  { const o = mk(), m = mount(mk()); await m.f.toggleBand(m.band(["s", "e", "v"])); check("有効→無効：3 行とも無効になる", m.db.every((r) => !r.is_active)); check("有効→無効：名前が残る", m.db.every((r) => r.name === "平日"), m.db.map((r) => r.name)); check("有効→無効：既定の延長の印が残る", m.db[1].is_default_ext, m.db[1].is_default_ext);
    check("有効→無効：ほかの欄は 1 つも変わらない", o.every((r, i) => keep(r, m.db[i]).length === 0), o.map((r, i) => keep(r, m.db[i]))); }
  { const o = mk().map((r) => ({ ...r, is_active: false })), m = mount(o.map((r) => ({ ...r }))); await m.f.toggleBand(m.band(["s", "e", "v"])); check("無効→有効：有効だけが変わる", o.every((r, i) => m.db[i].is_active && keep(r, m.db[i]).length === 0), o.map((r, i) => keep(r, m.db[i]))); }
  { const o = mk(), m = mount(mk()); await m.f.toggleBand(m.band(["s", "e", "v"])); const off = m.db.map((r) => ({ ...r })); const m2 = mount(m.db, off); await m2.f.toggleBand(m2.band(["s", "e", "v"])); check("無効にして戻す：元と同じ", JSON.stringify(m2.db) === JSON.stringify(o), o.map((r, i) => keep(r, m2.db[i]))); }
  { const now = mk(); now[0].amount = 7000; now[1].is_default_ext = false; const m = mount(now, mk()); await m.f.toggleBand(m.band(["s", "e", "v"])); check("別の端末が額を 7,000 円に変えた後の切り替え：今の額のまま", m.db[0].amount === 7000, m.db[0].amount); check("別の端末が既定を外した後の切り替え：外れたまま", !m.db[1].is_default_ext); }
  { const m = mount(mk().slice(0, 1), mk()); await m.f.toggleBand(m.band(["s", "e", "v"])); check("行が別の端末で消えていた時：何も送らずに知らせる", m.sent.length === 0 && m.msgs.length > 0, m.sent.length); }
  { const m = mount(mk(), undefined, true); await m.f.toggleBand(m.band(["s", "e", "v"])); check("読めない時：何も送らずに知らせる", m.sent.length === 0 && m.msgs.length > 0, m.sent.length); }
  { const two = () => [row({ id: "e", fee_kind: "extension", is_default_ext: true, ext_fee_pct: 100, ext_back_pct: 100 }), row({ id: "h", fee_kind: "extension", name: "半分", amount: 3000, duration_min: 30, ext_fee_pct: 50, ext_back_pct: 0 })];
    const o = two(), m = mount(two()); await m.f.setDefault(m.db[1]); check("既定の切り替え：印だけが移る（名前・額・割合は残る）", m.db[1].is_default_ext && !m.db[0].is_default_ext && keep(o[1], m.db[1]).join() === "is_default_ext" && keep(o[0], m.db[0]).join() === "is_default_ext", [keep(o[0], m.db[0]), keep(o[1], m.db[1])]);
    const now = two(); now[1].amount = 3500; const m2 = mount(now, two()); await m2.f.setDefault(two()[1]); check("既定の切り替え：別の端末が変えた額を戻さない", m2.db[1].amount === 3500, m2.db[1].amount); }
  { const now = [row({ id: "e", fee_kind: "extension", is_default_ext: true }), row({ id: "h", fee_kind: "extension", is_active: false })], m = mount(now, now.map((r) => ({ ...r, is_active: true }))); await m.f.setDefault(row({ id: "h", fee_kind: "extension" })); check("既定の切り替え：別の端末が無効にした延長は既定にしない（送らずに知らせる）", m.sent.length === 0 && m.msgs.length > 0 && m.db[0].is_default_ext, m.sent.length); }
  { const sh = (id: string, k: string, amount: number) => row({ id, fee_kind: k, rank_id: "R", dow_mask: null, time_from_min: null, time_to_min: null, duration_min: null, priority: 100, name: "ランクの" + id, amount }); const m = mount([sh("a", "hon_shimei", 3000), sh("b", "jonai_shimei", 2000)]);
    await m.f.saveRankRow("R"); check("指名料金の保存：額だけが変わり、名前が残る", m.db[0].amount === 4000 && m.db.map((r) => r.name).join() === "ランクのa,ランクのb", m.db.map((r) => r.name)); }
  console.log(ng ? `verify:nox-ryokin-kirikae-1225 NG ${ng}（OK ${pass}）` : `verify:nox-ryokin-kirikae-1225 OK (${pass} checks)`); process.exit(ng ? 1 : 0);
})();
