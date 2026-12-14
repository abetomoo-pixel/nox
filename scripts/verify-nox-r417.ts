// verify:nox-r417（食い違い 417・12/10 起草・下書き＝当てる便で scripts へ）: /api/auth/retire は、店長の時、ban とキャストの unban の前に相手の店（とスタッフの役）を照らす。
// ★門 15（相談役 12/14 10:00）: 字を読む 4 項（r417(1)〜(4)）に、動きの項（r417(5)〜(8)）を足した＝本番の route に検証用の会社（NOX-VERIFY-*）の店長のセッションで送り、
//   403 で断られ、相手の状態（行・auth の ban）と会社の監査の数が前後で同じ（＝書込が無い）事を読む。書く前の柵（fenceVerifyStoresOrThrow）を先に通す。
//   正しい組（自店の店長 → 自店のキャスト）の動きは足さない（ban＝書込になる・案は docs/tmp/plan_1203/G15_1214/案_r417の正しい組_1214.md）。
//   送り先は本番（env NOX_RETIRE_BASE があればそれ・無ければ https://noxapp.jp）。この route は 403 の時に何も書かない（route.ts :70・:76 は対象の読みの直後に返す）。
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { FIXTURE_USERS, STORE_A1, STORE_A2, ORG_A, ORG_B, loadEnvOrExit, fenceVerifyStoresOrThrow, type FixtureUserKey } from "./fixtures-f0";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(label + (detail === undefined ? "" : "：" + JSON.stringify(detail).slice(0, 300))); };

// ── 字を読む 4 項（前のまま）──
const rt = fs.readFileSync("app/api/auth/retire/route.ts", "utf8");
const iBan = rt.indexOf("updateUserById(authUserId, { ban_duration: BAN_FOREVER })"), iUnban = rt.indexOf('updateUserById(unbanTarget, { ban_duration: "none" })');
const iCast = rt.indexOf('if (g.role === "manager" && (!g.storeId || c.store_id !== g.storeId)) return NextResponse.json({ error: "forbidden" }, { status: 403 });');
const iStaff = rt.indexOf('if (g.role === "manager" && (!g.storeId || m.store_id !== g.storeId || m.role !== "staff")) return NextResponse.json({ error: "forbidden" }, { status: 403 });');
check("r417(1) 柵は auth_store_id を読む・店長の時だけ照らす（オーナーと管理者は auth_role が owner＝今のまま）", rt.includes('supabase.rpc("auth_store_id")') && rt.includes('role: role as "owner" | "manager", storeId: (storeId as string | null) ?? null'));
check("r417(2) キャスト：自店でなければ 403・ban と unban の前", iCast > 0 && iCast < iBan && iCast < iUnban && rt.includes('.select("id, org_id, store_id, user_id, is_active")'));
check("r417(3) スタッフ：自店のスタッフでなければ 403・ban と unban の前", iStaff > 0 && iStaff < iBan && iStaff < iUnban && rt.includes('.select("id, store_id, role, user_id, is_active")'));
check("r417(4) 会社の照合（casts.org_id・users.org_id）は今のまま", rt.includes('.eq("id", id).eq("org_id", g.orgId).maybeSingle();') && rt.includes("if (!u || u.org_id !== g.orgId) return NextResponse.json({ error: \"not found\" }, { status: 404 });"));

// ── 動きの項 ──
const env = loadEnvOrExit(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SEED_PASSWORD"]);
const BASE = (process.env.NOX_RETIRE_BASE ?? "https://noxapp.jp").replace(/\/+$/, "");

/** 店長のセッションの cookie（@supabase/ssr と同じ形で作る＝route の createClient が読む形） */
async function cookieOf(key: FixtureUserKey): Promise<string> {
  const jar = new Map<string, string>();
  const sb = createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (xs: { name: string; value: string }[]) => { for (const x of xs) { if (x.value) jar.set(x.name, x.value); else jar.delete(x.name); } } },
  });
  const { error } = await sb.auth.signInWithPassword({ email: FIXTURE_USERS[key].email, password: env.SEED_PASSWORD });
  if (error) throw new Error(`${key} サインイン失敗（seed:f0 実行済みか）: ${error.message}`);
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}
async function retire(cookie: string, body: { kind: "cast" | "staff"; id: string; mode: "ban" }): Promise<{ status: number; json: unknown }> {
  const r = await fetch(BASE + "/api/auth/retire", { method: "POST", headers: { "content-type": "application/json", cookie, origin: BASE }, body: JSON.stringify(body), redirect: "manual" });
  let json: unknown = null; try { json = await r.json(); } catch { /* 空 */ }
  return { status: r.status, json };
}

async function main() {
  await fenceVerifyStoresOrThrow(env, "verify:nox-r417"); // ★門 14: 書く前の柵（この suite は書かないが、送る相手が NOX-VERIFY- の店か を先に照らす）
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
  const one = async <R>(p: PromiseLike<{ data: unknown; error: { message: string } | null }>, label: string): Promise<R> => { const { data, error } = await p; if (error || !data) throw new Error(`${label}: ${error?.message ?? "無い"}`); return data as R; };
  const orgs = await one<{ id: string; name: string }[]>(admin.from("orgs").select("id, name").in("name", [ORG_A, ORG_B]), "orgs");
  const orgA = orgs.find((o) => o.name === ORG_A)!.id, orgB = orgs.find((o) => o.name === ORG_B)!.id;
  const stores = await one<{ id: string; name: string }[]>(admin.from("stores").select("id, name, org_id").in("name", [STORE_A1, STORE_A2]), "stores");
  const sA1 = stores.find((s) => s.name === STORE_A1)!.id, sA2 = stores.find((s) => s.name === STORE_A2)!.id;
  // 相手：A2 のキャスト（店長 A1 の他店）・A1 のスタッフ（店長 B1 の他店）・A1 の店長とオーナーの在籍（店長 A1 の自店・役 staff でない）
  const castA2 = await one<{ id: string; store_id: string }>(admin.from("casts").select("id, store_id").eq("store_id", sA2).order("created_at").limit(1).maybeSingle(), "A2 のキャスト");
  const memOf = async (k: FixtureUserKey) => {
    const u = await one<{ id: string; auth_user_id: string | null }>(admin.from("users").select("id, auth_user_id").eq("org_id", orgA).eq("email", FIXTURE_USERS[k].email).maybeSingle(), k + " の users");
    const m = await one<{ id: string; store_id: string; role: string }>(admin.from("memberships").select("id, store_id, role, user_id, is_active").eq("user_id", u.id).eq("is_active", true).maybeSingle(), k + " の在籍");
    return { u, m };
  };
  const staff = await memOf("staffA1"), mgr = await memOf("managerA1"), owner = await memOf("ownerA");
  check("r417(5-0) 相手がそろう（A2 のキャスト・A1 のスタッフ・A1 の店長とオーナー＝どれも NOX-VERIFY-A）", castA2.store_id === sA2 && staff.m.store_id === sA1 && staff.m.role === "staff" && mgr.m.role === "manager" && owner.m.role === "owner");

  // 前後で読む物（相手の行・auth の ban・会社の監査の数）
  const banOf = async (authId: string | null) => authId ? ((await admin.auth.admin.getUserById(authId)).data.user as { banned_until?: string | null } | null)?.banned_until ?? null : "（auth なし）";
  const row = async (t: "casts" | "memberships", id: string) => (await admin.from(t).select("*").eq("id", id).maybeSingle()).data;
  const snap = async () => JSON.stringify({
    cast: await row("casts", castA2.id), staffM: await row("memberships", staff.m.id), mgrM: await row("memberships", mgr.m.id), ownerM: await row("memberships", owner.m.id),
    ban: [await banOf(staff.u.auth_user_id), await banOf(mgr.u.auth_user_id), await banOf(owner.u.auth_user_id)],
    auditA: (await admin.from("audit_logs").select("id", { count: "exact", head: true }).eq("org_id", orgA)).count,
    auditB: (await admin.from("audit_logs").select("id", { count: "exact", head: true }).eq("org_id", orgB)).count,
  });
  const before = await snap();
  const ckA1 = await cookieOf("managerA1"), ckB1 = await cookieOf("managerB1");
  const isForbidden = (r: { status: number; json: unknown }) => r.status === 403 && (r.json as { error?: string } | null)?.error === "forbidden";
  const r5 = await retire(ckA1, { kind: "cast", id: castA2.id, mode: "ban" });
  check("r417(5) 店長 A1 が他店（A2）のキャストの退店（ban）を送る → 403 forbidden", isForbidden(r5), r5);
  const r6 = await retire(ckB1, { kind: "staff", id: staff.m.id, mode: "ban" });
  check("r417(6) 店長 B1 が他店（A1）のスタッフの退店（ban）を送る → 403 forbidden（店の照合は会社の照合より前）", isForbidden(r6), r6);
  const r7a = await retire(ckA1, { kind: "staff", id: mgr.m.id, mode: "ban" });
  const r7b = await retire(ckA1, { kind: "staff", id: owner.m.id, mode: "ban" });
  check("r417(7) 店長 A1 が自店の役 staff でない人（店長＝自分・オーナー）の退店を送る → どちらも 403 forbidden", isForbidden(r7a) && isForbidden(r7b), { r7a, r7b });
  const after = await snap();
  check("r417(8) 送る前後で、相手の行・auth の ban・会社 A と B の監査の数が同じ（断られるだけで書込が無い）", before === after, { before, after });
  console.log(`r417 動き：送り先 ${BASE}・(5) ${r5.status}・(6) ${r6.status}・(7) ${r7a.status}／${r7b.status}・前後 ${before === after ? "同じ" : "違う"}`);
}

main().then(() => {
  if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-r417 ALL PASS (${pass} assertions)`);
}).catch((e) => { console.error("✗ verify:nox-r417:", (e as Error).message); process.exit(1); });
