"use client";
// ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: ホーム＝3 つの数（未対応の問い合わせ・導入中の会社・管理している会社）＋優先して対応＋会社の一覧（道具なし）。
//   ★版 3（相談役 12/10 16:15 の 2）: 優先して対応＝支払い遅れ → 未対応の問い合わせ → お試しの期限（7 日以内・切れた物も）。デモと検証用は出さない。
//   ★版 4（17:05）: 1 つの会社は 1 行・訳の札（支払い遅れ・未対応 n 件・期限間近／期限切れ）を横に並べる（札の字は折り返さない・札ごとに次の段へ）。
//   行の並びと行き先は一番急ぐ訳で決める（支払い遅れ・期限だけ＝会社の詳細の契約・未対応がある＝問い合わせの一覧）。
//   数は lib/nox/ops/nav の純関数（デモと検証用を除く＝一覧の既定と同じ線）。警告（未対応）は赤・金は見出しだけ。読むだけ（書く操作は無い）。
import Link from "next/link";
import * as t from "@/lib/nox/ui/theme";
import type { OpsOrgRow } from "@/lib/nox/ops/labels";
import type { OpsBilling } from "@/lib/nox/ops/view";
import { opsHomeStatsOf, opsPriorityHrefOf, opsPriorityOf, opsPrioritySubOf, opsPriorityTagsOf } from "@/lib/nox/ops/nav";
import OrgList from "./org-list";

export default function OpsHome({ rows, billing, nowIso, waitingBy }: { rows: OpsOrgRow[]; billing: Record<string, Pick<OpsBilling, "cancel_at_period_end" | "current_period_end">>; nowIso: string; /** null＝問い合わせの旗が false か読めなかった（数を出さない） */ waitingBy: Record<string, number> | null }) {
  const s = opsHomeStatsOf(rows, waitingBy);
  const pri = opsPriorityOf(rows, waitingBy, new Date(nowIso));
  const stat: React.CSSProperties = { ...t.card, display: "grid", gap: 4, textDecoration: "none", color: "inherit", padding: "14px 16px" };
  const big: React.CSSProperties = { fontSize: 30, fontWeight: 800, lineHeight: 1.2, color: "var(--ink)" };
  const h2: React.CSSProperties = { ...t.cardTitle, fontSize: 15, margin: 0 };
  return (
    <div data-ops-home="1">
      <h1 style={{ fontSize: 20, margin: "0 0 12px" }}>ホーム</h1>
      <div className="nox-ops-stats" data-ops-stats="1">
        {s.waiting !== null && (
          <Link href="/ops/inquiries" style={{ ...stat, ...(s.waiting > 0 ? { borderColor: "var(--danger)" } : {}) }} data-ops-stat="waiting" data-ops-inquiry-waiting-top={s.waiting}>
            <span style={{ ...t.sub, fontSize: 12.5 }}>未対応の問い合わせ</span>
            <span style={{ ...big, ...(s.waiting > 0 ? { color: "var(--danger)" } : {}) }} className="num">{s.waiting}<small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>件</small></span>
            <span className="nox-link" style={{ fontSize: 12.5 }}>問い合わせを見る ›</span>
          </Link>
        )}
        <Link href="/ops/orgs?k=onboarding" style={stat} data-ops-stat="onboarding">
          <span style={{ ...t.sub, fontSize: 12.5 }}>導入中の会社</span>
          <span style={big} className="num">{s.onboarding}<small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>社</small></span>
          <span className="nox-link" style={{ fontSize: 12.5 }}>導入中の会社を見る ›</span>
        </Link>
        <Link href="/ops/orgs" style={stat} data-ops-stat="managed">
          <span style={{ ...t.sub, fontSize: 12.5 }}>管理している会社</span>
          <span style={big} className="num">{s.managed}<small style={{ fontSize: 13, fontWeight: 600, marginLeft: 4 }}>社</small></span>
          <span style={{ ...t.sub, fontSize: 12 }}>デモと検証用を除く</span>
        </Link>
      </div>
      <section aria-label="優先して対応" style={{ margin: "18px 0 0" }} data-ops-priority={pri.length}>
        <h2 style={{ ...h2, marginBottom: 8 }}>優先して対応</h2>
        {pri.length === 0 ? <p style={{ ...t.sub, fontSize: 13, margin: 0 }}>いま優先して対応する会社はありません</p> : (
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gap: 8 }}>
            {pri.map((x) => (
              <li key={x.orgId}>
                <Link href={opsPriorityHrefOf(x)} style={{ ...t.card, display: "flex", gap: 12, alignItems: "center", textDecoration: "none", color: "inherit", padding: "12px 14px", borderColor: "var(--danger)" }} data-ops-priority-row={x.orgId} data-ops-priority-rank={x.rank}>
                  <span style={{ display: "grid", gap: 4, minWidth: 0, flex: 1 }}>
                    <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 8px" }}>
                      <b style={{ overflowWrap: "anywhere" }}>{x.orgName}</b>
                      <span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }} data-ops-priority-tags={opsPriorityTagsOf(x).length}>{opsPriorityTagsOf(x).map((tag) => <span key={tag} className="nox-stpill bad" style={{ fontWeight: 800, whiteSpace: "nowrap" }}>{tag}</span>)}</span>
                    </span>
                    <span style={{ ...t.sub, fontSize: 12.5 }}>{opsPrioritySubOf(x)}</span>
                  </span>
                  <span className="nox-link" style={{ fontSize: 13, whiteSpace: "nowrap" }}>見る ›</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="会社" style={{ margin: "22px 0 0" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
          <h2 style={h2}>会社</h2>
          <Link href="/ops/orgs" className="nox-link" style={{ fontSize: 13, whiteSpace: "nowrap" }} data-ops-home-all="1">会社の一覧へ ›</Link>
        </div>
        <OrgList rows={rows} billing={billing} nowIso={nowIso} waitingBy={waitingBy ?? {}} compact />
      </section>
      <style>{`.nox-ops-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; } @media (max-width: 800px) { .nox-ops-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; } }`}</style>
    </div>
  );
}
