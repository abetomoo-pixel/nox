/*
 * verify:nox-preset-back-1225 — 決まった名前のバック（ドリンク・シャンパン・ボトル）の保存は額だけ替える（F2・相談役 12/25 02:30・DB 不触・env 不要）。
 *   画面の保存の式 savePreset を plan-editor.tsx からそのまま取り出し、偽の読み書きで動かして、送る中身と、本物の給与の式（customBacks）の額を見る。
 *   直す前の木で赤を見る時：その木の根に居て、この file を tsx で流す（読む先は今居る木）。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const root = process.cwd(), ts = createRequire(path.join(root, "package.json"))("typescript") as typeof import("typescript");
let pass = 0; const fails: string[] = [];
const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else fails.push(l + (d === undefined ? "" : `: ${JSON.stringify(d)}`)); };
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
type Back = { id: string; store_id: string; name: string; basis: string; value: number; cond_json: { metric: string; min: number } | null; is_active: boolean };
const N = "シャンパンバック";
const base: Back = { id: "B", store_id: "S", name: N, basis: "flat", value: 5000, cond_json: { metric: "sales", min: 1500000 }, is_active: true };

async function main() {
  const { customBacks } = await import(pathToFileURL(path.join(root, "lib/nox/pay.ts")).href) as typeof import("../lib/nox/pay");
  const libPath = path.join(root, "lib/nox/comp/preset-back.ts");
  const lib = fs.existsSync(libPath) ? await import(pathToFileURL(libPath).href) as typeof import("../lib/nox/comp/preset-back") : null; // 直す前の木には無い
  const pe = src("app/(manage)/master/cast-comp/plan/plan-editor.tsx"), cs = src("app/(manage)/master/cast-comp/comp-sections.tsx");
  const at = pe.indexOf("  async function savePreset("); if (at < 0) throw new Error("savePreset が無い");
  const code = ts.transpileModule(pe.slice(at, pe.indexOf("\n  }\n", at) + 5), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const save = async (backs: Back[], value: number, name = N) => {
    const sent: { n: string; a: Record<string, unknown> }[] = [];
    const names: Record<string, unknown> = { supabase: { rpc: async (n: string, a: Record<string, unknown>) => { sent.push({ n, a }); return { error: null }; } }, backs, presetName: name, presetValue: value, storeId: "S", setSecErr: () => {}, compErrJa: String, setMsg: () => {}, setPresetName: () => {}, setPresetValue: () => {}, reload: async () => {}, presetBackArgsOf: lib?.presetBackArgsOf };
    await (new Function(...Object.keys(names), code + "\nreturn savePreset;")(...Object.values(names)) as () => Promise<void>)();
    const a = sent[0]?.a; const after = a ? { id: a.p_id, name: a.p_name, basis: a.p_basis, value: a.p_value, cond_json: a.p_cond, is_active: a.p_is_active } as unknown as Back : null;
    return { n: sent.length, a, after };
  };
  const pay = (b: Back | null, sales: number, cnt = 0) => (b?.is_active ? customBacks([{ id: "B", name: b.name, basis: b.basis, value: b.value, cond: b.cond_json ?? undefined }] as never, { hon: cnt, jonai: cnt, dohan: cnt, days: cnt, sales, pt: cnt, champCnt: cnt, bottleCnt: cnt } as never)[0].amount : 0);
  const cond = JSON.stringify(base.cond_json);

  // (1) 条件
  { const { after } = await save([base], 5000);
    check("pb(1-1) ★条件つきのバックを、何も変えずに保存＝条件が残る", JSON.stringify(after?.cond_json) === cond, after);
    check("pb(1-2) ★条件に届かない人（売上 100 万円）の給与が変わらない", pay(base, 1e6) === 0 && pay(after, 1e6) === 0, pay(after, 1e6)); }
  { const { after } = await save([base], 6000);
    check("pb(1-3) ★額だけ 6,000 円に変える＝条件が残り、額だけ変わる", after?.value === 6000 && JSON.stringify(after?.cond_json) === cond && pay(after, 2e6) === 6000, after); }
  // (2) 種類
  { const r = { ...base, basis: "sales", value: 20, cond_json: null }; const { after } = await save([r], 20);
    check("pb(2-1) ★売上の 20％ を、何も変えずに保存＝％ のまま・給与も同じ（20 万円）", after?.basis === "sales" && pay(r, 1e6) === 200000 && pay(after, 1e6) === 200000, after);
    const b = (await save([r], 25)).after; check("pb(2-2) ★売上の 20％ を 25 に変える＝25％", b?.basis === "sales" && b.value === 25 && pay(b, 1e6) === 250000, b); }
  for (const basis of ["hon", "jonai", "dohan", "days", "pt", "champCnt", "bottleCnt"]) {
    const r = { ...base, basis, value: 1000, cond_json: null }; const { after } = await save([r], 1000);
    check(`pb(2-3) ★${basis} ごとの額を保存＝種類が残り、3 回分の給与が同じ（3,000 円）`, after?.basis === basis && pay(r, 0, 3) === 3000 && pay(after, 0, 3) === 3000, after); }
  // (3) 無効
  { const o = { ...base, cond_json: null, is_active: false }; const { after } = await save([o], 7000);
    check("pb(3-1) ★無効のバックの額を変える＝無効のまま額だけ変わる・給与は 0 円のまま", after?.is_active === false && after.value === 7000 && pay(after, 1e6) === 0, after); }
  // (4) 同じ名前
  { const two = [base, { ...base, id: "B2", value: 3000 }];
    check("pb(4-1) ★同じ名前が 2 つ＝何も送らない", (await save(two, 9000)).n === 0);
    const other = { ...base, id: "X", store_id: "別の店", value: 100, basis: "hon", cond_json: null };
    const r = await save([other, base], 6000); check("pb(4-2) ★ほかの店に同じ名前が在る（経営者の読み）＝この店の行だけを直す", r.n === 1 && r.a?.p_id === "B" && r.after?.basis === "flat" && JSON.stringify(r.after?.cond_json) === cond, r.a);
    const q = await save([other], 6000); check("pb(4-3) ★ほかの店にだけ在る＝この店に新しく作る", q.n === 1 && q.a?.p_id === null && q.after?.basis === "flat", q.a); }
  // (5) 今までどおり
  { const { a, after, n } = await save([], 500, "ドリンクバック");
    check("pb(5-1) 無い名前＝定額・条件なし・有効で新しく作る", n === 1 && a?.p_id === null && a.p_store_id === "S" && a.p_name === "ドリンクバック" && after?.basis === "flat" && after.value === 500 && after.cond_json === null && after.is_active === true, a); }
  { const { a, after } = await save([{ ...base, cond_json: null }], 7000);
    check("pb(5-2) 条件なし・定額＝額だけ変わる", a?.p_id === "B" && after?.value === 7000 && after.basis === "flat" && after.is_active === true, a);
    check("pb(5-3) 送るのは今の 7 引数だけ", Object.keys(a ?? {}).sort().join() === "p_basis,p_cond,p_id,p_is_active,p_name,p_store_id,p_value", a); }
  // (6) 欄の字と案内
  check("pb(6-1) ★欄の字＝種類に合う（定額は今までの字・％ は「売上の割合」）", !!lib && lib.presetFieldLabelOf(undefined) === "定額" && lib.presetFieldLabelOf("flat") === "定額" && lib.presetFieldLabelOf("sales") === "売上の割合"
    && ["hon", "jonai", "dohan", "days", "pt", "champCnt", "bottleCnt"].every((k) => lib.presetFieldLabelOf(k).endsWith("ごと")));
  check("pb(6-2) ★案内の字", !!lib && lib.presetDupNoteOf(N, 2) === "「シャンパンバック」が 2 つあります。下の一覧の「編集」から直してください。");
  check("pb(6-3) ★画面：％ の欄は % の箱・2 つ以上の時は欄と保存のボタンを出さず案内を出す", pe.includes('presetBasis === "sales"\n                      ? <UnitBox post="%">') && pe.includes("presetName && presetRows.length > 1 && <span") && pe.includes("presetName && presetRows.length <= 1 && ("));
  check("pb(6-4) ★一覧の読みに店の列が在る", cs.includes('from("custom_back_defs").select("id, store_id, name, basis, value, cond_json, is_active")'));
  check("pb(6-5) ★方式の説明の字＝商品管理のバック額だけ（下のプリセットは会計の計算に使わない）", pe.includes('"※商品ごとの設定（商品管理のバック額）で会計時に計算します。"') && !pe.includes("下のプリセット／"));

  if (fails.length) { for (const f of fails) console.error("  NG " + f); console.error(`verify:nox-preset-back-1225 NG ${fails.length}（OK ${pass}）`); process.exit(1); }
  console.log(`verify:nox-preset-back-1225 OK (${pass} checks)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
