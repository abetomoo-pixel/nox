/**
 * ★門 14（相談役 12/13 18:25）: 書く前の柵が働く事を見る検査（DB には書かない＝読むだけ・偽の会社は DB に繋がない reader で作る）
 *  (1) 名前の判定 isVerifyOrgName　(2) NOX-VERIFY- で始まらない本物の会社の id を渡すと assertVerifyOrgOrThrow が書く前に止まる
 *  (3) NOX-VERIFY- の会社は通る・verifyOrgIdsOrThrow は NOX-VERIFY- の会社だけを返す　(4) 店の柵 storeFenceOf：本物の 3 店は通る・偽の会社の店は止まる・店が無い時も止まる
 *  (5) service role で書く検査（門 13 の 4 本＋門 14 の 35 本）が柵を通している
 *  使い方: npm run verify:nox-fence
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync } from "node:fs";
import { loadEnvOrExit, isVerifyOrgName, assertVerifyOrgOrThrow, verifyOrgIdsOrThrow, storeFenceOf, fenceVerifyStoresOrThrow, STORE_A1, STORE_A2, STORE_B1, VERIFY_ORG_PREFIX } from "./fixtures-f0";

const env = loadEnvOrExit(["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SECRET_KEY"]);
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(label + (detail ? ": " + detail : "")); };
const throwsWith = async (f: () => Promise<unknown>, part: string): Promise<string> => { try { await f(); return "止まらなかった"; } catch (e) { const m = e instanceof Error ? e.message : String(e); return m.includes(part) ? "" : m; } };

// 偽の reader（DB に繋がない）：orgs と stores の select だけを返す
type Row = Record<string, unknown>;
const fakeReader = (orgs: Row[], stores: Row[]) => ({
  from: (t: string) => {
    const rows = t === "orgs" ? orgs : t === "stores" ? stores : [];
    let cur = rows;
    const b = {
      select: () => b,
      in: (k: string, v: unknown[]) => { cur = cur.filter((r) => v.includes(r[k])); return b; },
      eq: (k: string, v: unknown) => { cur = cur.filter((r) => r[k] === v); return b; },
      like: (k: string, v: string) => { cur = cur.filter((r) => String(r[k]).startsWith(v.replace(/%$/, ""))); return b; },
      maybeSingle: async () => ({ data: cur[0] ?? null, error: null }),
      then: (res: (x: { data: Row[]; error: null }) => unknown) => res({ data: cur, error: null }),
    };
    return b;
  },
});

async function main() {
  check("fence(1) 名前の判定", isVerifyOrgName("NOX-VERIFY-A") && !isVerifyOrgName("NOX-DEMO") && !isVerifyOrgName("nox-verify-a") && !isVerifyOrgName(null) && VERIFY_ORG_PREFIX === "NOX-VERIFY-");
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: orgs, error } = await admin.from("orgs").select("id, name"); // 読むだけ
  if (error) throw new Error("orgs: " + error.message);
  const all = (orgs ?? []) as { id: string; name: string }[];
  const other = all.find((o) => !isVerifyOrgName(o.name)); const mine = all.filter((o) => isVerifyOrgName(o.name));
  check("fence(2-0) NOX-VERIFY- でない会社が本番の DB にある（柵を試す相手）", !!other, String(all.length));
  if (other) check("fence(2) NOX-VERIFY- でない会社の id を渡すと書く前に止まる", (await throwsWith(() => assertVerifyOrgOrThrow(admin, other.id, "fence(2)"), "で始まらない＝書かない")) === "");
  check("fence(2b) id が無い時も止まる", (await throwsWith(() => assertVerifyOrgOrThrow(admin, null, "fence(2b)"), "会社の id が無い")) === "");
  check("fence(3) NOX-VERIFY- の会社は通る", mine.length === 2 && (await throwsWith(() => assertVerifyOrgOrThrow(admin, mine[0].id, "fence(3)"), "x")) === "止まらなかった", String(mine.length));
  const ids = await verifyOrgIdsOrThrow(admin);
  check("fence(3b) verifyOrgIdsOrThrow は NOX-VERIFY- の会社だけを返す", ids.length === mine.length && ids.every((i) => mine.some((m) => m.id === i)) && !!other && !ids.includes(other.id));
  check("fence(4) 本物の 3 店は通る（NOX-VERIFY-A1／A2／B1）", (await throwsWith(() => fenceVerifyStoresOrThrow(env, "fence(4)"), "x")) === "止まらなかった");
  const fake = fakeReader([{ id: "o-v", name: "NOX-VERIFY-A" }, { id: "o-x", name: "よその店の会社" }], [{ id: "s1", name: STORE_A1, org_id: "o-v" }, { id: "s2", name: STORE_A2, org_id: "o-x" }]);
  check("fence(4b) 偽の会社の店（NOX-VERIFY- でない）があると止まる（DB に繋がない）", (await throwsWith(() => storeFenceOf(fake, [STORE_A1, STORE_A2], "fence(4b)"), "で始まらない＝書かない")) === "");
  check("fence(4c) 店が見つからない時も止まる", (await throwsWith(() => storeFenceOf(fake, [STORE_A1, STORE_B1], "fence(4c)"), "ちょうど 1 つでない")) === "");
  const dupe = fakeReader([{ id: "o-v", name: "NOX-VERIFY-A" }], [{ id: "s1", name: STORE_A1, org_id: "o-v" }, { id: "s9", name: STORE_A1, org_id: "o-v" }]);
  check("fence(4d) 同じ名前の店が 2 つある時も止まる", (await throwsWith(() => storeFenceOf(dupe, [STORE_A1], "fence(4d)"), "ちょうど 1 つでない")) === "");
  // (5) service role で書く検査が柵を通している（字で見る）
  const files = readdirSync("scripts").filter((n) => /^verify-nox-.*\.ts$/.test(n) && n !== "verify-nox-fence.ts");
  const writers = files.filter((n) => { const t = readFileSync("scripts/" + n, "utf8"); return /SUPABASE_SECRET_KEY|SERVICE_ROLE/.test(t) && /\.(insert|update|upsert|delete)\(/.test(t); });
  const missing = writers.filter((n) => !/fenceVerifyStoresOrThrow\(env|assertVerifyOrgOrThrow\(|verifyOrgIdsOrThrow\(/.test(readFileSync("scripts/" + n, "utf8")));
  check("fence(5) service role で書く検査はどれも柵を通している（" + writers.length + " 本）", writers.length >= 39 && missing.length === 0, missing.join(" "));
  if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log("verify:nox-fence ALL PASS (" + pass + " assertions)");
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
