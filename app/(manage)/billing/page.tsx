import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 3 R-8
import { isStripeConfigured, getStripe } from "@/lib/stripe/client";
import { contractAmountFromItem, contractAmountLabel, withDiscountLabel } from "@/lib/billing/amount";
import { discountedTotalOf } from "@/lib/billing/nox-stripe";
import BillingBoard, { type BillingView } from "./billing-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// ご契約（課金 app 設計書 v1 §6）。**owner 限定**＝org_billing の RLS SELECT も owner 限定（mig0087）で二重。
//   ★プラン選択 UI は出さない（裁定7・単一プラン×周期のみ）。
//   ★契約金額は Stripe Price を真実とする＝ここでサーバ側で1回だけ retrieve し、
//     未接続/失敗/明細欠落は amount.ts の degrade ラベル（"—"）に落とす（画面は必ず出る）。
//   ★billingGate は噛ませない＝失効中でも復帰できる必要がある（route 側 _owner.ts と同じ理由）。
export default async function BillingPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role, roleRaw } = await getSessionRole();
  if (!role) redirect("/login");
  if ((rules0175On() ? roleRaw : role) !== "owner") redirect("/dashboard"); // ★追補 3 R-8（裁定425 候補）: 契約と請求は本来の役割が owner の人（RLS org_billing_select も auth_role_raw）。★字の便 3（12/16 試走）: 0193 の後は「管理者にする」＝role を owner にする＝管理者は全員ここを開ける（Agoora の決め「管理者は全員が請求を扱える」と合う）

  const supabase = await createClient();
  const { data: row } = await supabase
    .from("org_billing")
    .select("status, interval, quantity, current_period_end, cancel_at_period_end, collection_method, trial_ends_at, stripe_subscription_id")
    .maybeSingle();

  const configured = isStripeConfigured();
  const subId = (row?.stripe_subscription_id as string | null) ?? null;

  // 契約金額（任意表示）: Stripe 未接続・sub 無し・失敗はすべて degrade（例外を投げない）。
  let amountLabel = contractAmountLabel(false, null);
  if (configured && subId) {
    try {
      const sub = await getStripe().subscriptions.retrieve(subId, { expand: ["discounts"] });
      const amt = contractAmountFromItem(sub.items.data[0] ?? null);
      // ★裁定475 承認: クーポン（率／額）があれば割引後の額
      amountLabel = amt ? withDiscountLabel(amt, discountedTotalOf(amt.total, (sub.discounts ?? []).filter((d): d is Exclude<typeof d, string> => typeof d !== "string") as unknown as Parameters<typeof discountedTotalOf>[1])) : contractAmountLabel(true, null);
    } catch {
      amountLabel = contractAmountLabel(true, null); // "—"
    }
  }

  const view: BillingView = {
    status: (row?.status as string | null) ?? null,
    interval: (row?.interval as "month" | "year" | null) ?? null,
    quantity: (row?.quantity as number | null) ?? null,
    currentPeriodEnd: (row?.current_period_end as string | null) ?? null,
    cancelAtPeriodEnd: row?.cancel_at_period_end === true,
    collectionMethod: (row?.collection_method as string | null) ?? null,
    trialEndsAt: (row?.trial_ends_at as string | null) ?? null,
    hasSubscription: !!subId,
    amountLabel,
    stripeConfigured: configured,
  };
  return <BillingBoard view={view} />;
}
