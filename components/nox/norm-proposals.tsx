"use client";

// ★便 X13-I I-5（裁定410 追補・2026-10-21）: 給与プレビューの要対応＝ノルマ未達の減額の提案。
//   委託＝「適用」で精算調整の行（payroll_adjustment_add・source 'settlement'・理由「ノルマ未達（10月・指名 不足 12 回）」・明細に出す・時給の減少とは別行・audit は RPC）／「除外」は理由必須（理由の記録先は 0175＝この画面の中だけ）。
//   雇用＝別の見出し「ノルマ未達の懲戒減給（雇用・労基法 91 条の上限内）」＝91 条でキャップした額を懲戒減給（source 'sanction'）で登録。就業規則の定めが無い店・平均賃金が算定できないキャストは提案なしで案内だけ。
//   金額は減額可・増額不可。取消／変更は給与画面の調整控除（既存）。確定（finalize）は提案を自動では入れない＝適用した行だけが入る。
import { useState } from "react";
import MoneyInput from "@/components/ui/money-input";
import { Message } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import * as t from "@/lib/nox/ui/theme";
import { normApplyErrOf, normReasonOf, type NormProposal } from "@/lib/nox/payroll/norm-proposal";
import { useEffect } from "react";
import { mig0183On } from "@/lib/nox/rules-0175/flag"; // ★便 M-7（0183）: 意思の保存
import { normIntentBadgeOf, normIntentChangedOf, type NormIntent } from "@/lib/nox/payroll/norm-intent";
import { NORM_FORECAST_LABEL, NORM_FORECAST_NOTE } from "@/lib/nox/payroll/norm-forecast-label"; // ★便 4 の 5-5
import LegalNotice from "@/components/nox/legal-notice"; // ★W（相談役 12/18 16:07）: 注意書きの 1 行（いつも出す）

export type NormProposalRow = { castId: string; castName: string; normProposal: NormProposal & { applied?: number } };
const yen = (n: number) => `¥${n.toLocaleString("ja-JP")}`;

export default function NormProposals({ rows, runId, period, storeId, onDone, midMonth = false }: { midMonth?: boolean; /* 月が終わっていない（finalizeGuardOf） */ rows: NormProposalRow[]; runId: string | null; period: string; storeId: string; onDone: (text: string) => void | Promise<void> }) {
  const contractor = rows.filter((r) => r.normProposal.employment === "委託");
  const employee = rows.filter((r) => r.normProposal.employment === "雇用");
  // ★便 M-7（0183）: 意思（適用／除外）＝norm_shortfall_intents（run × cast）。フラグ false の間は読まない（表が無い）
  const [intents, setIntents] = useState<Map<string, NormIntent>>(new Map());
  const reloadIntents = async () => { if (!mig0183On() || !runId) return; const { data } = await createClient().from("norm_shortfall_intents").select("cast_id, action, reason, detail, decided_at").eq("run_id", runId); setIntents(new Map(((data ?? []) as NormIntent[]).map((x) => [x.cast_id, x]))); };
  useEffect(() => { void reloadIntents(); }, [runId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (rows.length === 0) return null;
  const sum = (rs: NormProposalRow[]) => rs.reduce((s, r) => s + (r.normProposal.applied ? 0 : r.normProposal.proposed), 0);
  return (
    <div data-norm-proposals="1" style={{ marginTop: 10, display: "grid", gap: 10 }}>
      {contractor.length > 0 && (
        <div>
          <LegalNotice k="c" />
          <strong style={{ color: "var(--champ)" }} data-norm-summary="1">{midMonth ? <>{NORM_FORECAST_LABEL} {contractor.length} 名（月の途中）・提案額の見込み 合計 {yen(sum(contractor))}</> : <>ノルマ未達 {contractor.length} 名・提案額 合計 {yen(sum(contractor))}</>}</strong>
          <span style={{ ...t.sub, marginLeft: 8 }}>委託キャストのみ。適用した分だけ精算調整の行になります（確定前の提案）。</span>
          {midMonth && <p data-norm-forecast-note="1" style={{ fontSize: 14, color: "var(--v2-text)", margin: "4px 0 0" }}>{NORM_FORECAST_NOTE}</p>}
          <div style={{ display: "grid", gap: 6, marginTop: 6 }}>{contractor.map((r) => <ProposalRow key={r.castId} r={r} runId={runId} period={period} storeId={storeId} onDone={onDone} intent={intents.get(r.castId) ?? null} onIntent={reloadIntents} />)}</div>
        </div>
      )}
      {employee.length > 0 && (
        <div>
          <LegalNotice k="b" />
          <strong style={{ color: "var(--champ)" }}>{midMonth ? <>{NORM_FORECAST_LABEL} {employee.length} 名（月の途中）・懲戒減給（雇用・労基法 91 条の上限内）</> : <>ノルマ未達の懲戒減給（雇用・労基法 91 条の上限内）</>}</strong>
          {midMonth && <p data-norm-forecast-note="1" style={{ fontSize: 14, color: "var(--v2-text)", margin: "4px 0 0" }}>{NORM_FORECAST_NOTE}</p>}
          <div style={{ display: "grid", gap: 6, marginTop: 6 }}>{employee.map((r) => <ProposalRow key={r.castId} r={r} runId={runId} period={period} storeId={storeId} onDone={onDone} intent={intents.get(r.castId) ?? null} onIntent={reloadIntents} />)}</div>
        </div>
      )}
    </div>
  );
}

function ProposalRow({ r, runId, period, storeId, onDone, intent = null, onIntent }: { r: NormProposalRow; runId: string | null; period: string; storeId: string; onDone: (text: string) => void | Promise<void>; intent?: NormIntent | null; onIntent?: () => void | Promise<void> }) {
  const supabase = createClient();
  const p = r.normProposal;
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(p.proposed));
  const [excluding, setExcluding] = useState(false);
  const [reason, setReason] = useState("");
  const [excluded, setExcluded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const n = Number(amount.replace(/[,，¥￥\s]/g, "") || 0);
  const amtErr = normApplyErrOf(p.proposed, n);
  const usable = p.status === "ok";

  async function apply() {
    if (busy || amtErr) return;
    setBusy(true); setErr(null);
    const isEmp = p.employment === "雇用";
    // 当期の draft run が無ければ作る（調整控除の追加 route と同じ payroll_run_create＝既存なら同じ run・確定済みなら止める）
    let rid = runId;
    if (!rid) {
      const { data: rc, error: eRc } = await supabase.rpc("payroll_run_create", { p_store_id: storeId, p_period: period });
      const run = ((rc ?? []) as { id: string; status: string }[])[0];
      if (eRc || !run) { setBusy(false); setErr(rpcErrJa(eRc?.message ?? "run_create failed")); return; }
      if (run.status !== "draft") { setBusy(false); setErr("当期の給与は確定済みのため適用できません"); return; }
      rid = run.id;
    }
    // ★便 M-7（Agoora 確定 ⑥）: 意思だけ保存（金額は確定時に最新で再計算して精算調整に書く＝finalize route）
    if (mig0183On()) {
      const { error: eI } = await supabase.rpc("norm_shortfall_decide", { p_run_id: rid, p_cast_id: r.castId, p_action: "apply", p_reason: null, p_detail: { amount: n, proposed: p.proposed } });
      setBusy(false);
      if (eI) { setErr(rpcErrJa(eI.message)); return; }
      setOpen(false); await onIntent?.();
      await onDone(`${r.castName} のノルマ未達の${isEmp ? "懲戒減給" : "減額"}を「適用する」にしました（確定時に最新の額で精算調整に入ります・現在 ${yen(p.proposed)}）`);
      return;
    }
    const { error } = await supabase.rpc("payroll_adjustment_add", {
      p_run_id: rid, p_cast_id: r.castId, p_mode: "fixed", p_amount: n, p_rate_bp: null, p_before_withholding: true, p_show_detail: true,
      p_reason: normReasonOf(period, p.items), p_source: isEmp ? "sanction" : "settlement",
      p_basis: isEmp ? "就業規則の減給の定め（ノルマ未達）・労基法 91 条の上限内" : "店のノルマ設定（ノルマ未達の減額）", p_target_shift_id: null,
    });
    setBusy(false);
    if (error) { setErr(rpcErrJa(error.message)); return; }
    setOpen(false);
    await onDone(`${r.castName} のノルマ未達の${isEmp ? "懲戒減給" : "減額"} ${yen(n)} を適用しました`);
  }

  return (
    <div className="nox-inset" data-norm-row={r.castId} style={{ padding: "8px 12px", fontSize: 13 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <b>{r.castName}</b>
        {p.applied ? <span className="nox-stpill ok">適用済み {yen(p.applied)}</span>
          : intent ? (<><span className={`nox-stpill${intent.action === "apply" ? " ok" : ""}`} data-norm-intent={intent.action}>{normIntentBadgeOf(intent, p.proposed)}</span>
              {normIntentChangedOf(intent, p.proposed) && <span style={{ fontSize: 12, color: "var(--gold2)", fontWeight: 700 }} data-norm-changed="1">{normIntentChangedOf(intent, p.proposed)}</span>}</>)
          : excluded ? <span className="nox-stpill">除外（{excluded}）</span>
          : usable ? <span className="num">提案 {yen(p.proposed)}{p.capped ? `（計算 ${yen(p.total)}）` : ""}</span>
          : <span style={{ color: "var(--sub)" }}>{p.note}</span>}
        {!p.applied && !excluded && !intent && usable && <button type="button" className="nox-rowbtn" style={{ marginLeft: "auto" }} onClick={() => setOpen((v) => !v)} data-norm-open={r.castId}>{open ? "閉じる" : "内訳"}</button>}
      </div>
      {open && (
        <div style={{ marginTop: 6, display: "grid", gap: 6 }}>
          <ul style={{ margin: 0, paddingLeft: 18 }}>{p.items.map((x) => <li key={x.axis} className="num">{x.text}</li>)}</ul>
          {p.note && <span style={{ fontSize: 12, color: "var(--gold2)" }}>{p.note}</span>}
          {!excluding ? (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <MoneyInput value={amount} onChange={setAmount} disabled={busy} width={140} ariaLabel="適用する額" invalid={!!amtErr} />
              <button type="button" style={t.btnGold} disabled={busy || !!amtErr} onClick={() => void apply()} data-norm-apply={r.castId}>適用</button>
              <button type="button" style={t.btnGhost} disabled={busy} onClick={() => setExcluding(true)} data-norm-exclude={r.castId}>除外</button>
            </div>
          ) : (
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={100} placeholder="除外の理由（必須）" style={{ ...t.input, flex: "1 1 200px" }} aria-label="除外の理由" />
              <button type="button" style={t.btnGhost} disabled={!reason.trim()} onClick={() => void (async () => {
                if (mig0183On() && runId) { // ★便 M-7: 除外も意思として保存（理由必須）
                  const { error: eX } = await supabase.rpc("norm_shortfall_decide", { p_run_id: runId, p_cast_id: r.castId, p_action: "exclude", p_reason: reason.trim(), p_detail: { proposed: p.proposed } });
                  if (eX) { setErr(rpcErrJa(eX.message)); return; }
                  await onIntent?.();
                }
                setExcluded(reason.trim()); setOpen(false);
              })()} data-norm-exclude-ok={r.castId}>除外する</button>
              <button type="button" style={t.btnGhost} onClick={() => setExcluding(false)}>戻る</button>
              {!runId && <p style={{ ...t.sub, margin: 0, flexBasis: "100%" }} data-norm-exclude-norun="1">給与の回がまだ無い月は、除外は保存されません（開き直すと戻ります）。</p>}{/* ★門 16（271） */}
            </div>
          )}
          {amtErr && <Message kind="error">{amtErr}</Message>}
          {err && <Message kind="error">{err}</Message>}
        </div>
      )}
    </div>
  );
}
