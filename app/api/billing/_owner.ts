// 課金 route 共通の owner ガード（設計書 v1 §6「/billing は owner 限定」）。
//   ★billingGate は噛ませない（課金操作そのもの＝失効中でも復帰できる必要がある）。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

import { assertNotDemo } from "@/lib/nox/demo/guard"; // ★N7-1（裁定273-6）: デモ org は 403
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 3 R-8
export type OwnerCtx = { orgId: string; email: string | null };

/** owner でなければ NextResponse（401/403）を返す。owner なら org_id/email を返す。 */
export async function requireOwner(): Promise<NextResponse | OwnerCtx> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const [{ data: role }, { data: orgId }] = await Promise.all([
    supabase.rpc(rules0175On() ? "auth_role_raw" : "auth_role"), // ★追補 3 R-8（裁定425 候補・0175 v2 ★28）: 契約と請求は本来の役割が owner の人。★字の便 3（12/16 試走）: 0193 の後の管理者は role=owner＝通る（403 になるのは店長・スタッフ）。フラグ false＝従来の auth_role
    supabase.rpc("auth_org_id"),
  ]);
  if (role !== "owner") return NextResponse.json({ error: "請求の操作は管理者のみ可能です" }, { status: 403 });
  if (typeof orgId !== "string" || !orgId) return NextResponse.json({ error: "組織を解決できませんでした" }, { status: 403 });
  const demo = await assertNotDemo(orgId); if (demo) return demo; // ★N7-1: デモ org は課金操作不可
  return { orgId, email: user.email ?? null };
}

/** org の Stripe customer を確保（無ければ作成＋metadata.org_id を刻む＝webhook の org 解決2経路目）。 */
export async function ensureCustomer(orgId: string, email: string | null): Promise<string> {
  const { getStripe } = await import("@/lib/stripe/client");
  const { quantityOf, countStores } = await import("@/lib/billing/quantity");
  const admin = createAdminClient();
  const { data: billing } = await admin
    .from("org_billing").select("stripe_customer_id, status").eq("org_id", orgId).maybeSingle();
  const existing = billing?.stripe_customer_id as string | null | undefined;
  if (existing) return existing;

  const stripe = getStripe();
  const { data: org } = await admin.from("orgs").select("name").eq("id", orgId).maybeSingle();
  const customer = await stripe.customers.create({
    name: (org?.name as string | undefined) ?? undefined,
    email: email ?? undefined,
    metadata: { service: "nox", org_id: orgId }, // ★webhook の org 解決2経路目（設計書 §3）・★裁定479: NOX の目印 service=nox
  });
  // 即 org_billing へ書込（堅牢化＝webhook 前に customer→org を引けるようにする）
  await admin.from("org_billing").upsert({
    org_id: orgId,
    stripe_customer_id: customer.id,
    status: (billing?.status as string | undefined) ?? "inactive",
    quantity: quantityOf(await countStores(orgId)),
    updated_at: new Date().toISOString(),
  });
  return customer.id;
}
