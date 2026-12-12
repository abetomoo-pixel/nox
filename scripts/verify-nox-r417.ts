// verify:nox-r417（食い違い 417・12/10 起草・下書き＝当てる便で scripts へ）: /api/auth/retire は、店長の時、ban とキャストの unban の前に相手の店（とスタッフの役）を照らす。DB に繋がない（ファイルだけ）。
import fs from "node:fs";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean) => { if (ok) pass++; else fails.push(label); };
const rt = fs.readFileSync("app/api/auth/retire/route.ts", "utf8");
const iBan = rt.indexOf("updateUserById(authUserId, { ban_duration: BAN_FOREVER })"), iUnban = rt.indexOf('updateUserById(unbanTarget, { ban_duration: "none" })');
const iCast = rt.indexOf('if (g.role === "manager" && (!g.storeId || c.store_id !== g.storeId)) return NextResponse.json({ error: "forbidden" }, { status: 403 });');
const iStaff = rt.indexOf('if (g.role === "manager" && (!g.storeId || m.store_id !== g.storeId || m.role !== "staff")) return NextResponse.json({ error: "forbidden" }, { status: 403 });');
check("r417(1) 柵は auth_store_id を読む・店長の時だけ照らす（オーナーと管理者は auth_role が owner＝今のまま）", rt.includes('supabase.rpc("auth_store_id")') && rt.includes('role: role as "owner" | "manager", storeId: (storeId as string | null) ?? null'));
check("r417(2) キャスト：自店でなければ 403・ban と unban の前", iCast > 0 && iCast < iBan && iCast < iUnban && rt.includes('.select("id, org_id, store_id, user_id, is_active")'));
check("r417(3) スタッフ：自店のスタッフでなければ 403・ban と unban の前", iStaff > 0 && iStaff < iBan && iStaff < iUnban && rt.includes('.select("id, store_id, role, user_id, is_active")'));
check("r417(4) 会社の照合（casts.org_id・users.org_id）は今のまま", rt.includes('.eq("id", id).eq("org_id", g.orgId).maybeSingle();') && rt.includes("if (!u || u.org_id !== g.orgId) return NextResponse.json({ error: \"not found\" }, { status: 404 });"));
if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-r417 ALL PASS (${pass} assertions)`);
