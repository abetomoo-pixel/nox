"use client";
// ★裁定512-18b（#137・2026-11-26 Agoora の決め）: 年を越した貸付は、現金で返してもらう画面だけを作る（貸倒の画面は作らない＝税理士の答えを待つ）。
//   未回収（status='open'）の前借り（貸付）を件数の制限なしで出す（給与の貸付台帳は直近 30 件＝年を越した古い行が見えないことがある）。
//   「現金で返してもらう」＝cast_loan_repay（0198・店長以上・自店・額は残り以下・全額で返済済み・監査 cast_loan_repay）。返った額は給与の天引きと同じ列（deducted_amount）を進める。
//   DB は変えない（関数はある・呼ぶ画面が無かった）。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { Message } from "@/components/ui/toast"; // ★検査 verify-nox-messages ms(2-1): 文は共通の Message で出す（素の <p> と色の分岐は 0）
import { LOAN_WRITEOFF_TAX_NOTE } from "@/lib/nox/payroll/loan-ledger"; // ★税の束（#137・決め 3）

type OpenLoan = { id: string; cast_name: string; biz_date: string; amount: number; repaid: number; remaining: number };
const yen = (n: number) => "¥" + n.toLocaleString();

export function loanRepayErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("bad amount")) return "1 円以上・残り以下の額を入れてください";
  if (msg.includes("advance settled")) return "この貸付は返済済みか取消済みです（一覧を読み直します）";
  if (msg.includes("forbidden")) return "現金の返済の記録は店長以上だけです";
  return rpcErrJa(msg);
}

export default function LoanRepayList({ storeId, today, onDone }: { storeId: string; today: string; onDone: () => void }) {
  const supabase = createClient();
  const [rows, setRows] = useState<OpenLoan[] | null>(null);
  const [edit, setEdit] = useState<{ id: string; amount: string; note: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.from("cast_loans").select("id, cast_name, biz_date, amount, repaid, remaining").eq("store_id", storeId).eq("status", "open").order("biz_date", { ascending: true });
    setRows((data ?? []) as OpenLoan[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);

  async function repay() {
    if (!edit || busy) return;
    const amt = Number(edit.amount.replace(/[,\s]/g, ""));
    if (!Number.isInteger(amt) || amt <= 0) { setMsg("1 円以上の整数で入れてください"); return; }
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("cast_loan_repay", { p_advance_id: edit.id, p_amount: amt, p_note: edit.note.trim() === "" ? null : edit.note.trim() });
    setBusy(false);
    if (error) { setMsg(loanRepayErrJa(error.message)); if (error.message.includes("advance settled")) { setEdit(null); await load(); } return; }
    setEdit(null); setMsg(`現金の返済 ${yen(amt)} を記録しました`);
    await load(); onDone();
  }

  if (rows === null || rows.length === 0) return null;
  const thisYear = today.slice(0, 4);
  return (
    <div style={{ marginTop: 10 }} data-loan-repay={String(rows.length)}>
      <h4 style={{ fontSize: 12.5, fontWeight: 800, color: "var(--champ)", margin: "0 0 4px" }}>未回収の貸付（現金で返してもらう）</h4>
      <p style={{ fontSize: 11, color: "var(--sub)", margin: "0 0 4px", lineHeight: 1.6 }}>現金で返してもらったときに記録します（給与の天引きと同じく残りが減り、全額で返済済み）。</p>
      <p style={{ fontSize: 11, color: "var(--bad)", margin: "0 0 4px", lineHeight: 1.6 }} data-loan-writeoff-tax-note="repay">{LOAN_WRITEOFF_TAX_NOTE}</p>{/* ★税の束（#137・税理士の答え 12/2・決め 3）: 未回収の一覧の説明の下＝文だけ（「貸倒にする画面はありません」はこの文に含めた） */}
      <div style={{ display: "grid", gap: 2 }}>
        {rows.map((l) => (
          <div key={l.id} data-loan-open={l.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12, borderBottom: "1px solid var(--line)", padding: "3px 0" }}>
            <span className="num" style={{ color: "var(--sub)" }}>{l.biz_date}</span>
            {l.biz_date.slice(0, 4) < thisYear && <span className="nox-stpill" data-loan-last-year="1">年を越した</span>}
            <span style={{ fontWeight: 700 }}>{l.cast_name}</span>
            <span className="num">{yen(l.amount)}</span>
            <span style={{ color: "var(--sub)" }}>返済 <span className="num">{yen(l.repaid)}</span>・残 <span className="num" style={{ color: "var(--bad)" }}>{yen(l.remaining)}</span></span>
            <span style={{ flex: 1 }} />
            {edit?.id === l.id ? (
              <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                <input inputMode="numeric" value={edit.amount} onChange={(e) => setEdit({ ...edit, amount: e.target.value })} aria-label="返してもらった額" style={{ ...t.input, width: 110, padding: "6px 8px", fontSize: 12 }} />
                <input value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="メモ（任意）" maxLength={200} aria-label="メモ" style={{ ...t.input, width: 140, padding: "6px 8px", fontSize: 12 }} />
                <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy} onClick={() => void repay()}>記録する</button>
                <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setEdit(null)}>やめる</button>
              </span>
            ) : (
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => { setEdit({ id: l.id, amount: String(l.remaining), note: "" }); setMsg(null); }}>現金で返してもらう</button>
            )}
          </div>
        ))}
      </div>
      {msg && <Message kind={msg.startsWith("現金の返済") ? "success" : "error"} style={{ marginTop: 4 }}>{msg}</Message>}
    </div>
  );
}
