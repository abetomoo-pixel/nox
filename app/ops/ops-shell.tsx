"use client";
// ★運営コンソール 版 1（夜便 2026-11-20 N5）: 上の帯（「NOX 運営」・運営者の名前・ログアウト）と本文の枠。
// ★2026-11-21 夕（相談役 16:15）: 器に店の画面と同じ暗い配色（nox-dark＋t.appBg）を付けた＝それまで地は body の明るい色・文字は --ink の黒のままで、
//   カード（t.card は暗い色の固定）の中の文字が読めなかった（/ops・/ops/orgs/new・/ops/orgs/[id]）。OS の表示設定（ライト・ダーク）では変わらない。
// ★【D8】起票155 の 2（2026-11-25・旗 MIG_0209_APPLIED の後ろ）: 帯に「運営者」（管理者だけ＝担当には出さない）と「自分の設定」。role を渡さない呼び出し（配色の検査）は今のまま。
// ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: 導線＝4 つ（ホーム・会社・問い合わせ・その他）。nav は 1 つ＝PC は左の列・800px 以下は下に 4 つのボタン（同じ nav を CSS で置き替える＝リンクを 2 回描かない）。
//   その他の 3 つ（運営者・LP の相談・自分の設定）は PC では左の列の「その他」の下に小さく並べ、800px 以下は「その他」のページ（/ops/more）から開く。式（旗・管理者だけ）は今のまま。
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { mig0209On, mig0212On, mig0245On } from "@/lib/nox/rules-0175/flag"; // ★0209／0212／0245
import { isOpsAdminRole } from "@/lib/nox/ops/operators";
import { OPS_NAV_ICON, opsNavOf, type OpsNavKey } from "@/lib/nox/ops/nav";

export default function OpsShell({ name, role, waiting, children }: { name: string; /** ★0209: 運営者の役（ops_admin＝管理者のときだけ「運営者」のリンク） */ role?: string; /** ★相談役 11/26 の便 M2-4: 問い合わせの未対応の件数（1 以上で「問い合わせ」に赤い数・null／0 は出さない） */ waiting?: number | null; children: React.ReactNode }) {
  const router = useRouter();
  const here = opsNavOf(usePathname());
  async function logout() {
    await createClient().auth.signOut();
    router.replace("/ops/login");
    router.refresh();
  }
  const cls = (k: OpsNavKey) => `nox-ops-nav-item${here === k ? " on" : ""}`;
  const cur = (k: OpsNavKey) => (here === k ? ("page" as const) : undefined);
  const icon = (k: OpsNavKey) => <span className="nox-ops-nav-icon" aria-hidden="true">{OPS_NAV_ICON[k]}</span>;
  return (
    <div className="nox-dark nox-ops" data-ops-shell="1" style={t.appBg}>
      <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 16px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}>
        <Link href="/ops" style={{ fontWeight: 800, fontSize: 15, color: "var(--v2-text, var(--ink))", textDecoration: "none" }}>NOX 運営</Link>
        <span style={{ display: "inline-flex", gap: 10, alignItems: "center", fontSize: 12.5 }}>
          <span data-ops-operator="1">{name}</span>
          <button type="button" style={{ ...t.btnGhost, ...t.btnSm, whiteSpace: "nowrap" }} onClick={() => void logout()}>ログアウト</button>
        </span>
      </header>
      <div className="nox-ops-body">
        <nav className="nox-ops-nav" aria-label="運営のメニュー" data-ops-nav="1">
          <Link href="/ops" className={cls("home")} aria-current={cur("home")} data-ops-nav-home="1">{icon("home")}<span>ホーム</span></Link>
          <Link href="/ops/orgs" className={cls("orgs")} aria-current={cur("orgs")} data-ops-nav-orgs="1">{icon("orgs")}<span>会社</span></Link>
          {mig0212On() && <Link href="/ops/inquiries" className={cls("inquiries")} aria-current={cur("inquiries")} data-ops-nav-inquiries="1" aria-label={waiting ? `問い合わせ（未対応 ${waiting} 件）` : undefined}>{icon("inquiries")}<span>問い合わせ{waiting ? <span className="nox-tab-badge" data-ops-nav-waiting={waiting}>{waiting}</span> : null}</span></Link>}{/* ★0212: 問い合わせの一覧 */}
          <Link href="/ops/more" className={cls("more")} aria-current={cur("more")} data-ops-nav-more="1">{icon("more")}<span>その他</span></Link>
          <span className="nox-ops-nav-sub" data-ops-nav-sub="1">
            {mig0209On() && role !== undefined && isOpsAdminRole(role) && <Link href="/ops/operators" className="nox-link" data-ops-nav-operators="1">運営者</Link>}
            {mig0245On() && <Link href="/ops/leads" className="nox-link" data-ops-nav-leads="1">LP の相談</Link>}{/* ★0245（#93）: LP の相談の一覧 */}
            {mig0209On() && role !== undefined && <Link href="/ops/me" className="nox-link" data-ops-nav-me="1">自分の設定</Link>}
          </span>
        </nav>
        <main style={{ maxWidth: 1180, margin: "0 auto", padding: "16px 16px 40px", width: "100%", minWidth: 0, boxSizing: "border-box" }}>{children}</main>
      </div>
      <style>{OPS_SHELL_CSS}</style>
    </div>
  );
}

/** 骨組みの置き方（PC＝左の列 200px・800px 以下＝下に 4 つのボタン）。色は .nox-dark の値と赤い数の札の濃い赤だけ（金は使わない＝金は見出しと飾りだけの決まり） */
const OPS_SHELL_CSS = `
.nox-ops-body { display: grid; grid-template-columns: 200px minmax(0, 1fr); align-items: start; }
.nox-ops-nav { position: sticky; top: 0; display: grid; gap: 4px; padding: 16px 10px; border-right: 1px solid var(--line); min-height: calc(100vh - 56px); box-sizing: border-box; align-content: start; }
.nox-ops-nav-item { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 8px; color: var(--sub); text-decoration: none; font-size: 14px; font-weight: 700; white-space: nowrap; position: relative; }
.nox-ops-nav-item:hover { color: var(--ink); background: var(--card2); }
.nox-ops-nav-item.on { color: var(--primary-hover); background: var(--primary-soft); }
.nox-ops-nav-icon { width: 20px; text-align: center; font-size: 16px; line-height: 1; }
.nox-ops-nav-sub { display: grid; gap: 2px; padding: 2px 0 0 42px; font-size: 13px; }
.nox-ops-nav-sub a { padding: 6px 0; white-space: nowrap; }
.nox-ops .nox-tab-badge { background: #b3261e; color: #fff; } /* ★版 2（相談役 12/10 16:05 の決め 2）: 運営の殻の中だけ濃い赤（白の字との比 6.5・店の画面の共通の色は変えない） */
@media (max-width: 800px) {
  .nox-ops-body { display: block; }
  .nox-ops-body > main { padding-bottom: calc(88px + env(safe-area-inset-bottom)) !important; }
  .nox-ops-nav { position: fixed; top: auto; bottom: 0; left: 0; right: 0; z-index: 20; min-height: 0; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 0; padding: 6px 4px calc(6px + env(safe-area-inset-bottom)); border-right: 0; border-top: 1px solid var(--line2); background: var(--bg2); }
  .nox-ops-nav-item { flex-direction: column; gap: 2px; padding: 6px 0; font-size: 11px; justify-content: center; text-align: center; }
  .nox-ops-nav-item .nox-tab-badge { position: absolute; top: 0; left: calc(50% + 8px); margin-left: 0; }
  .nox-ops-nav-icon { font-size: 19px; }
  .nox-ops-nav-sub { display: none; }
}`;
