// ★0311（束 OPSTESTER・12/9）: テスターの印を付ける／外す（POST {tester: boolean}）＝ops_org_set_tester（運営の管理者だけ・関数の中でも ops_admin_ok・監査は運営の監査だけ）。
//   旗 MIG_0311_APPLIED が false の間は 404。担当（ops_support）は 403 'forbidden (role)'（opsAdminApiRes＝運営者の管理の route と同じ）。
//   tester は boolean を明示（原則 7＝null・無しは 400・関数も 'bad tester'）。
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { opsAdminApiRes, requireOperatorApi } from "@/lib/nox/ops/require-operator";
import { opsErrJa } from "@/lib/nox/ops/labels";
import { mig0311On } from "@/lib/nox/rules-0175/flag";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireOperatorApi();
  if (g.res) return g.res;
  if (!mig0311On()) return NextResponse.json({ error: "not found" }, { status: 404 });
  const deny = opsAdminApiRes(g.op);
  if (deny) return deny;
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { tester?: unknown };
  if (typeof body.tester !== "boolean") return NextResponse.json({ error: opsErrJa("bad tester") }, { status: 400 });
  const { error } = await createAdminClient().rpc("ops_org_set_tester", { p_ops: g.op.authUserId, p_org: id, p_tester: body.tester });
  if (error) return NextResponse.json({ error: opsErrJa(error.message) }, { status: 409 });
  return NextResponse.json({ ok: true });
}
