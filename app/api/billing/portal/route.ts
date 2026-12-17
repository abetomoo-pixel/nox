// Stripe カスタマーポータル（owner 限定・支払方法/請求書/解約はポータル側で完結）。
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "@/lib/stripe/client";
import { requireOwner } from "../_owner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const ctx = await requireOwner();
  if (ctx instanceof NextResponse) return ctx;
  // ★相談役 12/17 14:15 の 2 の b: NOX 用のポータル設定（env）が無い時は Stripe を呼ばずに止める（何も渡さないと BANZEN と共有の既定の設定で開く＝解約・プランの変更が出る恐れ）
  const portalConfig = process.env.STRIPE_PORTAL_CONFIG_NOX;
  if (!portalConfig) return NextResponse.json({ error: "お支払い管理は準備中です" }, { status: 503 });

  const admin = createAdminClient();
  const { data: billing } = await admin
    .from("org_billing").select("stripe_customer_id").eq("org_id", ctx.orgId).maybeSingle();
  const customerId = billing?.stripe_customer_id as string | null | undefined;
  if (!customerId) return NextResponse.json({ error: "まだご契約がありません" }, { status: 400 });

  const origin = new URL(req.url).origin;
  const stripe = getStripe();
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${origin}/billing`,
    configuration: portalConfig, // ★裁定479 の 4: NOX 用のポータル設定（支払方法と請求書の履歴だけ）＝無い時は上で 503
  });
  return NextResponse.json({ ok: true, url: session.url });
}
