// ★#93（裁定515-1・0245）: /ops/leads＝LP（/lp・/lp-next）の相談の一覧（新しい順・届いた時刻・ご相談内容の種類・店舗名・番号）。旗 MIG_0245_APPLIED の後ろ（false は 404）。
//   読むもの＝admin で lp_inquiries（表は service_role に SELECT だけ・店のだれにも見せない）。読むだけ（状態の切替は次の段）。名前・メール・本文は 1 件の画面で読む。
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOperatorPage } from "@/lib/nox/ops/require-operator";
import { mig0245On } from "@/lib/nox/rules-0175/flag";
import { opsInquiryWaitingCountOf } from "@/lib/nox/ops/inquiry-waiting";
import * as t from "@/lib/nox/ui/theme";
import OpsShell from "../ops-shell";
import { inquiryAtOf, inquiryNoOf } from "@/lib/nox/inquiry/labels";

export const dynamic = "force-dynamic";
type Row = { id: string; created_at: string; page: string; topic: string; store_name: string | null };

export default async function OpsLeadsPage() {
  const op = await requireOperatorPage({ next: "/ops/leads" });   // ★裁定559 の小さい直し: ログインと 6 桁の後にこの一覧へ戻す
  if (!mig0245On()) notFound();
  const admin = createAdminClient();
  const [{ data: rows, error }, waiting] = await Promise.all([
    admin.from("lp_inquiries").select("id, created_at, page, topic, store_name").order("created_at", { ascending: false }).limit(300),
    opsInquiryWaitingCountOf(admin),
  ]);
  const all = (rows ?? []) as Row[];
  return (
    <OpsShell name={op.name} role={op.role} waiting={waiting}>
      <div style={{ maxWidth: 960, margin: "0 auto" }} data-ops-leads="1">
        <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>LP の相談</h1>
        <p style={{ ...t.sub, margin: "0 0 10px", fontSize: 13 }}>LP のフォームから届いた相談（新しい順・300 件まで）。返事は support@noxapp.jp から送ってください。</p>
        {error ? <p role="alert" style={{ color: "var(--bad)" }}>一覧を読めませんでした</p> : all.length === 0 ? <p style={{ ...t.sub, fontSize: 13 }}>ありません</p> : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 6 }}>
            {all.map((r) => (
              <li key={r.id} data-ops-lead-row={r.id}>
                <Link href={`/ops/leads/${r.id}`} style={{ ...t.card, display: "grid", gap: 4, textDecoration: "none", color: "inherit", padding: "10px 12px" }}>
                  <span style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
                    <span className="nox-stpill">{r.topic}</span>
                    <b style={{ overflowWrap: "anywhere" }}>{r.store_name ?? "（店舗名なし）"}</b>
                  </span>
                  <span style={{ ...t.sub, fontSize: 12 }}>番号 {inquiryNoOf(r.id)}・届いた時刻 {inquiryAtOf(r.created_at)}・{r.page}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </OpsShell>
  );
}
