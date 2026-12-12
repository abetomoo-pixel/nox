/**
 * verify:nox-head-casts — 門 7（相談役 12/11 19:55・20:10）: レジの伝票の頭のキャストの行の出し分けの型（純関数＋配線の静的 pin・DB なし）
 *   (1) 並び＝本指名 → 場内 → 着卓・人のいない行は出さない・3 行とも無ければ空・同伴の行は無い
 *   (2) 1 行に入らない時は「ほか N」（2 行に折らない・最初の 1 人は必ず出す）・390 幅の字の幅
 *   (3) 配線＝名簿は「指名・席」のタブと同じ読み（nomWeights・seatedIds・nomKinds）・押すと指名・席のタブ・頭の指名の種類の札は外した
 */
import fs from "node:fs";
import { headCastRowsOf, headCastLineOf, headCastPartsOf, headCastMaxUnitsOf, textUnitsOf, HEAD_CAST_LABEL } from "../lib/nox/register/head-casts";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const J = JSON.stringify;
const names: Record<string, string> = { a: "あい", b: "みく", c: "れな", d: "ゆき", e: "さら", f: "まりあ", g: "ひなた" };
const nameOf = (id: string) => names[id] ?? "?";

// (1)
const r1 = headCastRowsOf(["c", "a", "b", "d"], { a: "hon", b: "jonai", c: "free", d: "hon" }, nameOf);
check("hc(1-1) 並び＝本指名 → 場内 → 着卓・種類の中は名簿の順", J(r1.map((r) => [r.label, r.names])) === J([["本指名", ["あい", "ゆき"]], ["場内", ["みく"]], ["着卓", ["れな"]]]), r1);
const r2 = headCastRowsOf(["a", "c"], { a: "hon", c: "free" }, nameOf);
check("hc(1-2) 人のいない行（場内）は出さない", J(r2.map((r) => r.kind)) === J(["hon", "free"]), r2);
check("hc(1-3) 3 行とも無ければ空＝段ごと出さない", headCastRowsOf([], {}, nameOf).length === 0);
check("hc(1-4) 種類の無い人は着卓・同伴の行は作らない（字の表に同伴が無い）", J(headCastRowsOf(["a"], {}, nameOf)) === J([{ kind: "free", label: "着卓", names: ["あい"] }]) && !Object.values(HEAD_CAST_LABEL).includes("同伴"));
// (2)
const row = { kind: "hon" as const, label: "本指名", names: ["あい", "みく", "れな", "ゆき", "さら", "まりあ", "ひなた"] };
check("hc(2-1) 入る時は全部を「・」でつなぐ", headCastLineOf({ kind: "jonai", label: "場内", names: ["あい", "みく"] }, 60) === "場内・あい・みく");
const s390 = headCastLineOf(row, headCastMaxUnitsOf(390));
check("hc(2-2) 390 幅で入らない時は「ほか N」・幅に入る", /^本指名・あい(・[^・ ]+)* ほか [0-9]+$/.test(s390) && textUnitsOf(s390) <= headCastMaxUnitsOf(390) && !s390.includes("\n"), s390);
const n390 = Number(s390.split("ほか ")[1]); const shown = s390.split(" ほか ")[0].split("・").length - 1;
check("hc(2-3) 出した人＋ほか N＝全員", shown + n390 === row.names.length, { shown, n390 });
check("hc(2-4) とても狭くても最初の 1 人は出す", headCastLineOf(row, 5) === "本指名・あい ほか 6");
check("hc(2-5) 1280 幅なら 7 人とも入る", headCastLineOf(row, headCastMaxUnitsOf(1280)) === "本指名・あい・みく・れな・ゆき・さら・まりあ・ひなた");
check("hc(2-6) 字の幅＝半角 1・全角 2", textUnitsOf("aｱあ") === 4);
// (3)
const rb = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");
check("hc(3-1) 名簿は指名・席のタブと同じ読み（nomWeights を seatedIds で絞る・nomKinds・castName）",
  rb.includes("const rows = headCastRowsOf(Object.keys(nomWeights).filter((id) => seatedIds.has(id)), nomKinds, castName);"));
check("hc(3-2) 行を押すと指名・席のタブ・行ごとの印（data-head-cast-row）",
  rb.includes("data-head-cast-row={r.kind}") && rb.includes("onClick={() => setDtab(\"nom\")}>{(() => { const pt = headCastPartsOf(r, max);") /* ★門 8: 字は札と名前に分けた（下の (4)） */);
check("hc(3-3) 段は頭の段の下（セグメントの前）・人がいなければ null",
  rb.indexOf("data-head-casts=\"1\"") > rb.indexOf("nox-backbar nox-backbar--head") && rb.indexOf("data-head-casts=\"1\"") < rb.indexOf("data-dtabs-seg=\"1\"") && rb.includes("if (rows.length === 0) return null;"));
check("hc(3-4) 頭の指名の種類の札（NOM_LABEL[check.nom_type]）は外した", !rb.includes("{NOM_LABEL[check.nom_type]}"));
check("hc(3-5) 行は折らない（white-space: nowrap）", /\.nox-headcasts-row \{[^}]*white-space: nowrap/.test(css));

// (4) ★門 8（相談役 12/12 19:10・19:20 の 4）: 種類の字は札・名前と間を空ける・名前どうしは「・」・ほか N の数え方は今のまま
const p1 = headCastPartsOf({ kind: "free", label: "着卓", names: ["写し キャスト5", "写し キャスト6", "写し1209S キャストA"] }, headCastMaxUnitsOf(390));
check("hc(4-1) 札＝種類の字だけ・名前の並びに種類の字と「・」が残らない", p1.label === "着卓" && !p1.names.startsWith("着卓") && !p1.names.startsWith("・"), p1);
check("hc(4-2) 名前どうしは「・」・ほか N は名前の並びの後ろ（390 で 2 人＋ほか 1＝写しの形）", p1.names === "写し キャスト5・写し キャスト6 ほか 1", p1);
const many = headCastPartsOf(row, headCastMaxUnitsOf(390)), manyLine = headCastLineOf(row, headCastMaxUnitsOf(390));
check("hc(4-3) ほか N の数え方は今のまま（札＋「・」＋名前の並び＝headCastLineOf の字）", `${many.label}・${many.names}` === manyLine, { many, manyLine });
check("hc(4-4) 入る時は全員・ほか なし", headCastPartsOf({ kind: "jonai", label: "場内", names: ["あい", "みく"] }, 60).names === "あい・みく");
check("hc(4-5) 札と名前は別の要素（.nox-headcasts-kind／.nox-headcasts-names・data-head-cast-kind）",
  rb.includes("<span className=\"nox-headcasts-kind\" data-head-cast-kind={r.kind}>{pt.label}</span><span className=\"nox-headcasts-names\">{pt.names}</span>"));
check("hc(4-6) 札の形（小さな字・枠・名前との間 margin-right）", /\.nox-headcasts-kind \{[^}]*font-size: 10\.5px[^}]*margin-right: 8px[^}]*border: 1px solid var\(--line\)[^}]*border-radius: 999px/.test(css));
check("hc(4-7) 押すと「指名・席」のタブは今のまま（行のボタンの onClick）", (rb.match(/data-head-cast-row=\{r\.kind\} title="指名・席のタブを開く" onClick=\{\(\) => setDtab\("nom"\)\}/g) || []).length === 1);

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-head-casts OK (${pass} checks)`);
