// ★#93（裁定515-1・0245）: /ops/leads/[id]＝LP の相談 1 件（届いた時刻・ページ・お名前・メールアドレス・店舗名・ご相談内容・本文・お知らせメールの記録）。旗 MIG_0245_APPLIED の後ろ。
//   読むもの＝admin で lp_inquiries の 1 行・ops_audit_logs（ops.lp_inquiry.mail・この相談）・ops_operators（名前）。読むだけ。IP のハッシュと UA は出さない。
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireOperatorPage } from "@/lib/nox/ops/require-operator";
import { mig0245On } from "@/lib/nox/rules-0175/flag";
import { opsInquiryWaitingCountOf } from "@/lib/nox/ops/inquiry-waiting";
import * as t from "@/lib/nox/ui/theme";
import { Message } from "@/components/ui/toast"; // ★裁定281: 本文は共通の部品で描く（素の p に {r.message} を置かない＝verify:nox-messages ms(2-1)）
import OpsShell from "../../ops-shell";
import { OPS_LP_INQUIRY_MAIL_ACTION, inquiryAtOf, inquiryNoOf } from "@/lib/nox/inquiry/labels";

export const dynamic = "force-dynamic";
type Lead = { id: string; created_at: string; page: string; name: string; email: string; store_name: string | null; topic: string; message: string };

export default async function OpsLeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const op = await requireOperatorPage({ next: `/ops/leads/${id}` });   // ★裁定559 の小さい直し: ログインと 6 桁の後にこの 1 件へ戻す（id が uuid の形でなければ opsNextOf が通さない＝今までどおり）
  if (!mig0245On()) notFound();
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const admin = createAdminClient();
  const { data } = await admin.from("lp_inquiries").select("id, created_at, page, name, email, store_name, topic, message").eq("id", id).maybeSingle();
  if (!data) notFound();
  const r = data as Lead;
  const [{ data: logs }, { data: ops }, waiting] = await Promise.all([
    admin.from("ops_audit_logs").select("id, at, ops_user_id, after_json").eq("action", OPS_LP_INQUIRY_MAIL_ACTION).eq("target", `lp_inquiries:${id}`).order("at", { ascending: false }).limit(50),
    admin.from("ops_operators").select("auth_user_id, name"),
    opsInquiryWaitingCountOf(admin),
  ]);
  const opName = new Map(((ops ?? []) as { auth_user_id: string; name: string }[]).map((o) => [o.auth_user_id, o.name]));
  const rows: [string, string][] = [["届いた時刻", inquiryAtOf(r.created_at)], ["ページ", r.page], ["お名前", r.name], ["メールアドレス", r.email], ["店舗名", r.store_name ?? "—"], ["ご相談内容", r.topic]];
  return (
    <OpsShell name={op.name} role={op.role} waiting={waiting}>
      <div style={{ maxWidth: 760, margin: "0 auto", display: "grid", gap: 12 }} data-ops-lead={r.id}>
        <p style={{ margin: 0, fontSize: 13 }}><Link href="/ops/leads" className="nox-link">← LP の相談</Link></p>
        <h1 style={{ fontSize: 18, margin: 0 }}>LP の相談　番号 {inquiryNoOf(r.id)}</h1>
        <section style={{ ...t.card, padding: "12px 14px" }}>
          <dl style={{ margin: 0, display: "grid", gridTemplateColumns: "max-content 1fr", gap: "6px 14px", fontSize: 14 }}>
            {rows.map(([k, v]) => <div key={k} style={{ display: "contents" }}><dt style={t.sub}>{k}</dt><dd style={{ margin: 0, overflowWrap: "anywhere" }}>{v}</dd></div>)}
          </dl>
        </section>
        <section style={{ ...t.card, padding: "12px 14px" }}>
          <h2 style={{ fontSize: 14, margin: "0 0 6px" }}>お問い合わせ内容</h2>
          <div data-ops-lead-message="1"><Message kind="info" style={{ margin: 0, padding: 0, border: 0, borderRadius: 0, background: "transparent", color: "inherit", fontSize: 14, lineHeight: "inherit", whiteSpace: "pre-wrap" }}>{r.message}</Message></div>
        </section>
        <section style={{ ...t.card, padding: "12px 14px" }} data-ops-lead-mails={(logs ?? []).length}>
          <h2 style={{ fontSize: 14, margin: "0 0 6px" }}>お知らせメールの記録</h2>
          {(logs ?? []).length === 0 ? <p style={{ ...t.sub, margin: 0, fontSize: 13 }}>ありません（運営者が 0 人のときは support@noxapp.jp へ送り、記録は残りません）</p> : (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {((logs ?? []) as { id: string; at: string; ops_user_id: string; after_json: Record<string, unknown> | null }[]).map((m) => {
                const a = m.after_json ?? {};
                const st = a.status === "sent" ? "送った" : a.status === "failed" ? `送れなかった（${String(a.reason ?? "—")}）` : `送っていない（${String(a.reason ?? "—")}）`;
                return <li key={m.id}>{inquiryAtOf(m.at)}　{opName.get(m.ops_user_id) ?? "運営"}あて：{st}</li>;
              })}
            </ul>
          )}
        </section>
        <p style={{ ...t.sub, margin: 0, fontSize: 12 }}>返事は support@noxapp.jp から、上のメールアドレスへ送ってください。</p>
      </div>
    </OpsShell>
  );
}
