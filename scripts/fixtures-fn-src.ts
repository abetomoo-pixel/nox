/**
 * fixtures-fn-src（上の段の便・相談役 12/23 夜「赤 3 本の張り替え」）: 画面のファイルの中の関数・式を、字のまま取り出して動かす部品。
 *   React の部品の中の関数は import できないので、TypeScript の木から 1 つ取り出し、型を外し、足りない名前を渡して動かす（画面のコードは変えない・DB は使わない）。
 *   渡していない名前を読んだら赤にする（黙って undefined にしない）。
 */
import fs from "node:fs";
import ts from "typescript";
export const srcText = (p: string): string => fs.readFileSync(p, "utf8").replace(/\r/g, "");
const tree = (text: string): ts.SourceFile => ts.createSourceFile("x.tsx", text, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
const walk = (n: ts.Node, f: (n: ts.Node) => void): void => { f(n); ts.forEachChild(n, (c) => walk(c, f)); };
const one = (hits: string[], what: string): string => { if (hits.length !== 1) throw new Error(`${what} が ${hits.length} 個（1 個のはず）`); return hits[0]; };

/** 名前の関数（function 宣言か、const 名前 = (…) => …）の字。ちょうど 1 つでなければ赤 */
export function fnTextOf(text: string, name: string): string {
  const hits: string[] = [], sf = tree(text);
  walk(sf, (n) => {
    if (ts.isFunctionDeclaration(n) && n.name?.text === name && n.body) hits.push(`(${n.getText(sf).replace(/^export\s+/, "")})`);
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer && ts.isArrowFunction(n.initializer)) hits.push(`(${n.initializer.getText(sf)})`);
  });
  return one(hits, `関数 ${name}`);
}
/** const 名前 = useMemo(() => 式, …) の式の字 */
export function memoTextOf(text: string, name: string): string {
  const hits: string[] = [], sf = tree(text);
  walk(sf, (n) => { if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.name.text === name && n.initializer && ts.isCallExpression(n.initializer) && ts.isArrowFunction(n.initializer.arguments[0])) hits.push(`(${(n.initializer.arguments[0] as ts.ArrowFunction).body.getText(sf)})`); });
  return one(hits, `useMemo の ${name}`);
}
/** 印（属性＝値）が全部そろう要素の、中の式と、属性 disabled の式の字 */
export function buttonTextOf(text: string, attrs: Record<string, string>): { label: string; disabled: string } {
  const hits: { label: string; disabled: string }[] = [], sf = tree(text);
  walk(sf, (n) => {
    if (!ts.isJsxElement(n)) return;
    const at = new Map<string, ts.JsxAttribute>(); for (const a of n.openingElement.attributes.properties) if (ts.isJsxAttribute(a)) at.set(a.name.getText(sf), a);
    if (!Object.entries(attrs).every(([k, v]) => { const i = at.get(k)?.initializer; return !!i && ts.isStringLiteral(i) && i.text === v; })) return;
    const kids = n.children.filter((c) => !(ts.isJsxText(c) && c.getText(sf).trim() === "")), d = at.get("disabled")?.initializer;
    if (kids.length !== 1 || !ts.isJsxExpression(kids[0]) || !kids[0].expression || !d || !ts.isJsxExpression(d) || !d.expression) throw new Error("ボタンの中が式 1 つでない・disabled が無い");
    hits.push({ label: `(${kids[0].expression.getText(sf)})`, disabled: `(${d.expression.getText(sf)})` });
  });
  if (hits.length !== 1) throw new Error(`ボタンが ${hits.length} 個（1 個のはず）`);
  return hits[0];
}
/** 字を、渡した名前だけで動かす */
export function evalSrc<T>(code: string, scope: Record<string, unknown>): T {
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText.trim().replace(/^"use strict";\s*/, "").replace(/;\s*$/, "");
  const box = new Proxy(scope, { has: (o, k) => typeof k === "string" && (k in o || !(k in globalThis)), get: (o, k) => { if (typeof k === "symbol") return undefined; if (!(k in o)) throw new Error(`渡していない名前：${k}`); return o[k]; } });
  return new Function("box", `with (box) { return ${js}\n; }`)(box) as T;
}
