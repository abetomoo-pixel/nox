"use client";
// ★運営コンソール 版 1（夜便 2026-11-20 N5）: 会社の一覧（絞り：状態・経路・検索／1024 は表・375 はカード）。
// ★起票153・154（2026-11-24 夕・相談役の便【4】【5】）: 導入の状況は「次にすること」の 1 行と進み具合（n／5）・5 つの内訳は詳細で。
//   既定の絞り込みは「通常とテスター」（デモと検証用は「デモと検証用も出す」で）。行の高さと文字を一段大きく。契約の列（遅れと期限間近は目立たせる・デモ・検証用・テスターは対象外）。
// ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: 置き場は「会社」（/ops/orgs）。検索・状態のタブ（今の区分の字のまま）・絞り込み（経路・デモと検証用も出す）は押すと開く。
//   店舗数の列（PC の表とスマホのカードの両方・デモと検証用を出す時も）＝ops_org_list の store_count（今の関数が返している＝route も DB も変えない）。言葉は「会社」。
//   compact＝ホームの一覧（検索・タブ・絞り込み・追加のボタンを出さない・通常とテスターだけ）。
import Link from "next/link";
import { useState } from "react";
import * as t from "@/lib/nox/ui/theme";
import { fmtJst, OPS_KIND_FILTERS, OPS_ROUTE_FILTERS, opsFilterOf, routeLabelOf, type OpsOrgRow } from "@/lib/nox/ops/labels";
import { opsContractOf, opsProgressSummaryOf, opsVisibleOf, OPS_HIDDEN_KINDS, type OpsBilling } from "@/lib/nox/ops/view";

const toneClass = (tone: string) => (tone === "ok" ? "nox-stpill ok" : tone === "warn" ? "nox-stpill warn" : tone === "bad" ? "nox-stpill bad" : "nox-stpill");

export default function OrgList({ rows, billing = {}, nowIso, waitingBy = {}, compact = false, initialKind = "all" }: { /** ★相談役 11/26 の便 M2-4: 会社ごとの問い合わせの未対応（1 以上で会社名の横に赤い印） */ waitingBy?: Record<string, number>; rows: OpsOrgRow[]; /** ★起票154: 会社ごとの契約（org_billing・無い会社はキーなし） */ billing?: Record<string, Pick<OpsBilling, "cancel_at_period_end" | "current_period_end">>; nowIso?: string; /** ★作り直し（下書き）: ホームの一覧＝道具を出さない */ compact?: boolean; /** ★作り直し（下書き）: 最初の区分（ホームの「導入中の会社」から来た時は onboarding） */ initialKind?: string }) {
  const [kind, setKind] = useState(initialKind);
  const [route, setRoute] = useState("all");
  const [q, setQ] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [openFilter, setOpenFilter] = useState(false);
  const now = new Date(nowIso ?? 0);
  const list = compact ? opsVisibleOf(rows, false) : opsFilterOf(opsVisibleOf(rows, showAll || OPS_HIDDEN_KINDS.includes(kind)), { kind, route, q });
  const hidden = rows.length - opsVisibleOf(rows, false).length;
  const sel: React.CSSProperties = { ...t.input, width: "auto", minWidth: 120 };
  const contractOf = (r: OpsOrgRow) => opsContractOf(r, billing[r.org_id] ?? null, now);
  const waitMark = (orgId: string) => { const n = waitingBy[orgId] ?? 0; return n > 0 ? <span className="nox-stpill bad" style={{ marginLeft: 6, fontWeight: 800 }} data-ops-row-waiting={n}>問い合わせ 未対応 {n}</span> : null; };
  const filtered = route !== "all" || showAll;
  return (
    <section data-ops-list={String(list.length)} data-ops-list-compact={compact ? "1" : undefined}>
      {!compact && (
        <>
          <div className="nox-actions" style={{ marginBottom: 12 }}>
            <Link href="/ops/orgs/new" style={{ ...t.btnGold, textDecoration: "none", whiteSpace: "nowrap" }} data-ops-add="1">＋ 会社を追加</Link>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <input type="search" aria-label="検索（会社名・オーナーのメール）" placeholder="会社名・オーナーのメール" value={q} onChange={(e) => setQ(e.target.value)} style={{ ...t.input, flex: "1 1 200px", minWidth: 0 }} data-ops-search="1" />
            <button type="button" style={{ ...(openFilter || filtered ? t.btnGold : t.btnGhost), whiteSpace: "nowrap" }} aria-expanded={openFilter} onClick={() => setOpenFilter((v) => !v)} data-ops-open-filter="1">絞り込み{filtered ? " ●" : ""}</button>
          </div>
          {openFilter && (
            <div style={{ ...t.card, display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10, padding: "10px 12px" }} data-ops-filter="1">
              <select aria-label="経路" value={route} onChange={(e) => setRoute(e.target.value)} style={sel}>{OPS_ROUTE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "var(--ink)", whiteSpace: "nowrap" }} data-ops-show-all="1">
                <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} style={{ width: 16, height: 16 }} />デモと検証用も出す{!showAll && hidden > 0 ? `（${hidden}）` : ""}
              </label>
            </div>
          )}
          <div className="nox-seg" role="group" aria-label="状態" style={{ marginBottom: 8 }} data-ops-kind-tabs="1">
            {OPS_KIND_FILTERS.map(([v, l]) => <button key={v} type="button" className={kind === v ? "on" : ""} aria-pressed={kind === v} onClick={() => setKind(v)} style={{ whiteSpace: "nowrap" }} data-ops-kind-tab={v}>{l}</button>)}
          </div>
          <p role="status" style={{ ...t.sub, fontSize: 12, margin: "0 0 10px" }} data-ops-count={list.length}>{list.length} 社・{route === "all" ? "経路はすべて" : `経路は${OPS_ROUTE_FILTERS.find(([v]) => v === route)?.[1] ?? ""}`}・{showAll || OPS_HIDDEN_KINDS.includes(kind) ? "デモと検証用も出している" : "デモと検証用は出していない"}</p>
        </>
      )}
      {list.length === 0 ? <p style={{ textAlign: "center", color: "var(--sub)" }}>{rows.length === 0 ? "まだ会社がありません" : "合う会社がありません"}</p> : (
        <>
          <div className="nox-ops-table" style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead><tr style={{ textAlign: "left", color: "var(--sub)", fontSize: 12.5 }}>
                {["会社名", "店舗数", "契約", "導入の状況", "経路", "最後に使われた時刻"].map((h) => <th key={h} style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>{h}</th>)}
              </tr></thead>
              <tbody>{list.map((r) => { const p = opsProgressSummaryOf(r); const c = contractOf(r); return (
                <tr key={r.org_id} data-ops-row={r.org_id} style={{ borderTop: "1px solid var(--line)" }}>
                  <td style={{ padding: "12px 10px" }}><Link href={`/ops/orgs/${r.org_id}`} className="nox-link" style={{ fontWeight: 700, fontSize: 15 }}>{r.org_name}</Link>{r.onboarding_state === "onboarding" && <span className="nox-stpill" style={{ marginLeft: 6 }}>導入中</span>}{waitMark(r.org_id)}</td>
                  <td style={{ padding: "12px 10px", whiteSpace: "nowrap" }} className="num" data-ops-store-count={r.store_count}>{r.store_count} 店</td>
                  <td style={{ padding: "12px 10px", whiteSpace: "nowrap" }} data-ops-contract={c.tone}><span className={toneClass(c.tone)}>{c.label}</span></td>
                  <td style={{ padding: "12px 10px", minWidth: 240 }} data-ops-progress-sum={`${p.done}/${p.total}`}>
                    <span className="num" style={{ fontWeight: 800, marginRight: 8 }}>{p.done}／{p.total}</span><span style={{ color: "var(--ink)" }}>{p.next}</span>
                  </td>
                  <td style={{ padding: "12px 10px", whiteSpace: "nowrap" }}>{routeLabelOf(r.agency_code)}</td>
                  <td style={{ padding: "12px 10px", whiteSpace: "nowrap" }} className="num">{fmtJst(r.last_used_at)}</td>
                </tr>); })}</tbody>
            </table>
          </div>
          <div className="nox-ops-cards" style={{ display: "none", gap: 10 }}>
            {list.map((r) => { const p = opsProgressSummaryOf(r); const c = contractOf(r); return (
              <Link key={r.org_id} href={`/ops/orgs/${r.org_id}`} style={{ ...t.card, display: "block", textDecoration: "none", color: "inherit", padding: 14 }} data-ops-card={r.org_id}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}><b style={{ fontSize: 15 }}>{r.org_name}{waitMark(r.org_id)}</b><span className={toneClass(c.tone)}>{c.label}</span></div>
                <div style={{ fontSize: 13.5, marginTop: 6, lineHeight: 1.6, color: "var(--ink)" }}><span className="num" style={{ fontWeight: 800, marginRight: 6 }}>{p.done}／{p.total}</span>{p.next}</div>
                <div style={{ ...t.sub, fontSize: 12.5, marginTop: 4 }}><span data-ops-card-store-count={r.store_count}>店舗 {r.store_count}</span>・{r.onboarding_state === "onboarding" ? "導入中・" : ""}{routeLabelOf(r.agency_code)}・最後 {fmtJst(r.last_used_at)}</div>
              </Link>); })}
          </div>
          {/* ★門 6（相談役 12/11 15:20）: 801〜1059px では 6 列の表（導入の状況は最小 240px・見出しは折り返さない）が枠（幅−232px）に収まらず右が切れていた（作り物の材料で 900＝143px・1000＝43px・1040＝3px・1060＝0）＝1100px 以下はカードにする */}
          <style>{`@media (max-width: 1100px) { .nox-ops-table { display: none; } .nox-ops-cards { display: grid !important; } }`}</style>
        </>
      )}
    </section>
  );
}
