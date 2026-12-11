// ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: /ops/more＝その他（運営者・LP の相談・自分の設定）。800px 以下の下の 4 つのボタンの「その他」の行き先。
//   出す式は上の帯（OpsShell）の今の式と同じ＝運営者は管理者だけ（旗 0209）・LP の相談は旗 0245・自分の設定は旗 0209。柵（各ページの requireOperator…）は今のまま。
//   ★版 2（相談役 12/10 16:05 の決め 5）: ログインと 6 桁の後にこのページへ戻す（戻り先の 7 種類に足した）。
//   ★相談役 12/11 15:25（下書き・門 6）: PC（801px 以上）の枠の幅を運営者・会社の詳細と同じ最大幅（OPS_PAGE_MAX＝760px）に。800px 以下は今の 560px のまま（スマホの見た目は変えない）。
//     行の見出し（15px・太字）と上下の余白（14px）は今のまま＝会社の一覧の行の見出し（15px・太字・余白 12px）と同じ大きさ以上（写しで量った）。
import Link from "next/link";
import { requireOperatorPage } from "@/lib/nox/ops/require-operator";
import { mig0209On, mig0245On } from "@/lib/nox/rules-0175/flag";
import { isOpsAdminRole } from "@/lib/nox/ops/operators";
import { opsInquiryWaitingCountOf } from "@/lib/nox/ops/inquiry-waiting";
import * as t from "@/lib/nox/ui/theme";
import OpsShell from "../ops-shell";
import { OPS_MORE_NARROW_MAX, OPS_PAGE_MAX } from "@/lib/nox/ops/nav";

/** 枠の幅（800px 以下＝今の 560px・801px 以上＝運営者・会社の詳細と同じ OPS_PAGE_MAX。800px は上の帯の殻（OPS_SHELL_CSS）の境と同じ） */
const MORE_CSS = `.nox-ops-more { max-width: ${OPS_MORE_NARROW_MAX}px; margin: 0 auto; }
@media (min-width: 801px) { .nox-ops-more { max-width: ${OPS_PAGE_MAX}px; } }`;

export const dynamic = "force-dynamic";

export default async function OpsMorePage() {
  const op = await requireOperatorPage({ next: "/ops/more" });
  const items: { href: string; label: string; note: string; key: string }[] = [
    ...(mig0209On() && isOpsAdminRole(op.role) ? [{ href: "/ops/operators", label: "運営者", note: "運営者を足す・止める・役を変える（管理者だけ）", key: "operators" }] : []),
    ...(mig0245On() ? [{ href: "/ops/leads", label: "LP の相談", note: "LP のフォームから届いた相談", key: "leads" }] : []),
    ...(mig0209On() ? [{ href: "/ops/me", label: "自分の設定", note: "名前・メール・役とパスワードの変更", key: "me" }] : []),
  ];
  return (
    <OpsShell name={op.name} role={op.role} waiting={await opsInquiryWaitingCountOf()}>
      <div className="nox-ops-more" data-ops-more={items.length}>
        <style>{MORE_CSS}</style>
        <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>その他</h1>
        {items.length === 0 ? <p style={{ ...t.sub, fontSize: 13 }}>ありません</p> : (
          <ul style={{ ...t.card, margin: 0, padding: 0, listStyle: "none" }}>
            {items.map((x, i) => (
              <li key={x.key} style={i > 0 ? { borderTop: "1px solid var(--line)" } : undefined}>
                <Link href={x.href} style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", textDecoration: "none", color: "inherit" }} data-ops-more-item={x.key}>
                  <span style={{ display: "grid", gap: 2, flex: 1, minWidth: 0 }}><b style={{ fontSize: 15 }}>{x.label}</b><span style={{ ...t.sub, fontSize: 12.5 }}>{x.note}</span></span>
                  <span aria-hidden="true" style={{ color: "var(--sub)" }}>›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </OpsShell>
  );
}
