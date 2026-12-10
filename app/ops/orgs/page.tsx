// ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: /ops/orgs＝会社の一覧（検索・状態のタブ・絞り込み・店舗数・会社を追加）。今まで /ops にあった一覧をここへ移した（読むものは同じ）。
//   ?k=＝最初の区分（今の区分のキーだけ通す・ほかは「すべて」）＝ホームの「導入中の会社」から来た時。★版 2（相談役 12/10 16:05 の決め 5）: ログインと 6 桁の後にこの一覧へ戻す（戻り先の 7 種類に足した・?k= は運ばない＝すべてから）。
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOperatorPage } from "@/lib/nox/ops/require-operator";
import { OPS_KIND_FILTERS, type OpsOrgRow } from "@/lib/nox/ops/labels";
import OpsShell from "../ops-shell";
import OrgList from "../org-list";
import { mig0212On } from "@/lib/nox/rules-0175/flag"; // ★0212
import { opsInquiryWaitingByOrgOf } from "@/lib/nox/ops/inquiry-waiting"; // ★M2-4: 会社ごとの未対応（全社の数＝和）
import { opsInitialKindOf } from "@/lib/nox/ops/nav";

export const dynamic = "force-dynamic";

export default async function OpsOrgsPage({ searchParams }: { searchParams: Promise<{ k?: string | string[] }> }) {
  const op = await requireOperatorPage({ next: "/ops/orgs" });
  const k = opsInitialKindOf((await searchParams).k, OPS_KIND_FILTERS.map(([v]) => v));
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("ops_org_list", { p_ops: op.authUserId });
  // ★起票154（2026-11-24）: 契約の列＝org_billing の解約の予定と次の請求日（読むだけ・DB にある値だけ）
  const { data: bills } = await admin.from("org_billing").select("org_id, cancel_at_period_end, current_period_end");
  const billing = Object.fromEntries(((bills ?? []) as { org_id: string; cancel_at_period_end: boolean | null; current_period_end: string | null }[]).map((b) => [b.org_id, { cancel_at_period_end: b.cancel_at_period_end, current_period_end: b.current_period_end }]));
  const waitingBy = mig0212On() ? await opsInquiryWaitingByOrgOf(admin) : null;
  const waiting: number | null = waitingBy ? Object.values(waitingBy).reduce((a, n) => a + n, 0) : null;
  return (
    <OpsShell name={op.name} role={op.role} waiting={waiting}>
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>会社</h1>
      {error ? <p role="alert" style={{ color: "var(--bad)" }}>一覧を読めませんでした</p> : <OrgList key={k} initialKind={k} rows={(data ?? []) as OpsOrgRow[]} billing={billing} nowIso={new Date().toISOString()} waitingBy={waitingBy ?? {}} />}
    </OpsShell>
  );
}
