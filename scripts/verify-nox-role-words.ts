/*
 * verify:nox-role-words — 柵「関数の本文の中の役割の字は memberships_role_check の中だけ」（相談役 12/16 の 2・便 5）。
 *   npm run verify:nox-role-words（env: SUPABASE_DB_URL）・読むだけ（begin read only → rollback）。
 *   下書きは docs/tmp/plan_1203/S2/下書き_柵_役割の字_1216.mjs（12/16 試走：赤 1＝owner_transfer・黄 17 関数）。
 *   赤 1（書く字）：memberships に書く文（update … set role = '…'／insert into memberships …）の役割の字が CHECK の中に在る事。
 *   赤 2（受ける字）：p_new_role を絞る字（p_new_role in (…)）が CHECK の中に在る事。
 *   黄（読むだけの字）：role を比べる字で CHECK の外の物＝死んだ行の候補として名と数を出す（赤にしない・片づけは次の mig の便）。
 *   知っている赤（KNOWN_RED）：今は無い。前の owner_transfer は便 5 で画面から外し、便 8 の 0352（12/17 10:00:14）で関数を消した＝rw(4) で「無い」を見る。
 *     知っている赤は「画面に呼ぶ道が無い（app・components・lib に rpc(…"owner_transfer") が 0）」時だけ通す。名の無い赤は落とす。
 *     知っている赤が消えたら（mig で直した後）その旨を出す＝KNOWN_RED から外す合図。
 *   CHECK の役割は pg_constraint から読む（字で固めない＝CHECK が変われば柵も付いてくる）。
 */
import { Client } from "pg";
import fs from "node:fs";
import { loadEnvOrExit } from "./fixtures-f0";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
const KNOWN_RED = new Set<string>([]); // ★便 8（0352・12/17 10:00:14）: owner_transfer を消したので空にした＝名の無い赤は全部落とす
const ROLE_WORDS = ["owner", "admin", "manager", "staff", "cast"];
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(label + (detail ? ": " + detail : "")); };

async function main(): Promise<void> {
const c = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
await c.query("begin read only");
const def: string = (await c.query("select pg_get_constraintdef(oid) d from pg_constraint where conname = 'memberships_role_check'")).rows[0]?.d ?? "";
const fns: { n: string; s: string }[] = (await c.query("select p.proname n, replace(p.prosrc, chr(13), '') s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prolang in (select oid from pg_language where lanname in ('plpgsql', 'sql'))")).rows;
const otGone = Number((await c.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname = 'owner_transfer'")).rows[0].n) === 0; // ★便 8: 0352 の後＝関数が無い
await c.query("rollback"); await c.end();

const allowed = new Set([...def.matchAll(/'(\w+)'::text/g)].map((m) => m[1]));
check("rw(1) memberships_role_check が読めて役割が 1 つ以上ある", allowed.size > 0, def);
const strip = (s: string) => s.replace(/--[^\n]*/g, "");
const lits = (t: string) => [...t.matchAll(/'(\w+)'/g)].map((m) => m[1]);
const red = new Map<string, string[]>(); const yellow = new Map<string, number>();
const addRed = (n: string, why: string) => red.set(n, [...(red.get(n) ?? []), why]);
for (const { n, s } of fns) {
  const b = strip(s);
  for (const m of b.matchAll(/update\s+(?:public\.)?memberships\b[\s\S]*?;/gi)) for (const r of m[0].matchAll(/\brole\s*=\s*'(\w+)'/gi)) if (!allowed.has(r[1])) addRed(n, `memberships に '${r[1]}' を書く`);
  for (const m of b.matchAll(/insert\s+into\s+(?:public\.)?memberships\b[\s\S]*?;/gi)) for (const l of lits(m[0])) if (ROLE_WORDS.includes(l) && !allowed.has(l)) addRed(n, `memberships に '${l}' を入れる`);
  for (const m of b.matchAll(/p_new_role\s*(?:not\s+)?in\s*\(([^)]*)\)/gi)) for (const l of lits(m[1])) if (!allowed.has(l)) addRed(n, `p_new_role の絞りに '${l}'`);
  for (const m of b.matchAll(/\b(?:\w+\.)?(?:role|v_role|v_raw|p_new_role)\s*(?:(?:not\s+)?in\s*\(([^)]*)\)|(?:=|<>|!=)\s*'(\w+)')/gi)) {
    for (const l of m[1] ? lits(m[1]) : [m[2]]) if (ROLE_WORDS.includes(l) && !allowed.has(l)) yellow.set(`${n}:'${l}'`, (yellow.get(`${n}:'${l}'`) ?? 0) + 1);
  }
}
const unknown = [...red.keys()].filter((n) => !KNOWN_RED.has(n));
check("rw(4) owner_transfer が無い（0352 で消した・前の知っている赤）", otGone);
check("rw(2) 名の無い赤が 0（関数の本文が CHECK の外の役割を書く・受ける）", unknown.length === 0, unknown.map((n) => `${n}（${red.get(n)!.join("・")}）`).join("、"));
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(d + "/" + e.name) : /\.(tsx?|mts)$/.test(e.name) ? [d + "/" + e.name] : []);
for (const n of KNOWN_RED) {
  const re = new RegExp(`rpc\\([^)]*["']${n}["']`);
  const callers = ["app", "components", "lib"].flatMap(walk).filter((f) => re.test(fs.readFileSync(f, "utf8")));
  if (red.has(n)) check(`rw(3) 知っている赤 ${n}：画面に呼ぶ道が無い（${red.get(n)!.join("・")}）`, callers.length === 0, callers.join("・"));
  else { pass++; console.log(`  知っている赤 ${n} は消えた（mig で直した後なら KNOWN_RED から外す）`); }
}
const ys = [...yellow.entries()].sort();
console.log(`  CHECK の役割 ${[...allowed].join("・")}・見た関数 ${fns.length}・赤 ${red.size}（知っている ${[...red.keys()].filter((n) => KNOWN_RED.has(n)).join("・") || "なし"}）`);
console.log(`  黄（読むだけ・CHECK の外の字）${new Set(ys.map(([k]) => k.split(":")[0])).size} 関数：` + ys.map(([k, v]) => `${k}×${v}`).join("、"));
if (fails.length) { console.log(`verify:nox-role-words NG ${fails.length}（成功 ${pass}）`); for (const f of fails) console.log(" - " + f); process.exit(1); }
console.log(`verify:nox-role-words OK ${pass} checks（柵：役割の字は CHECK の中だけ・知っている赤は画面に呼ぶ道が無い）`);
}
main().catch((e) => { console.error("verify:nox-role-words 例外", e instanceof Error ? e.message : e); process.exit(1); });
