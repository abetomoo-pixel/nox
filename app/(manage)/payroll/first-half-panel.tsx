"use client";

// ★裁定560（Agoora 2026-11-29・月 2 回払い）: 給与の画面の「前半分の支払い（1〜15 日）」の窓（全員の表）。月 2 回の店（settings_json.pay_split = 'twice'）で、下書きの月のときだけ payroll-board が出す。
//   「見込みの額を出す」を押した時だけ読む（/api/payroll/first-half＝下書きの計算を 1 回・書込なし）。画面が人ごとの額（1〜15 日の日計の和 − 源泉の見込み − この月に渡した額・上限＝今の時点の差引支給額）を出し、
//   店が額を直して「前半分を支払う」→ 確かめ → /api/payroll/first-half/issue（サーバが見込みを計算し直して、関数 first_half_pay_issue_bulk を 1 取引で呼ぶ・再送キーつき）。
//   上限を超える額は、訳を入れないと払えない（止めない＝訳があれば通る）。直した事・元の額・訳は行と監査に残る。取消＝今ある daily_pay_cancel（理由 1〜200 字）。
//   ★裁定571（案 B-1・2026-12-02）: 画面の額は額面。源泉 W1 は発行の時に関数が (額面 − 5,000×D1)×10.21% で計算して行に書く（画面の源泉は見込み）。
//   字は lib/nox/payroll/pay-split.ts に集約。新しい色・CSS のトークンは足していない（今ある t.card・t.btnGhost・nox-btn・nox-alert・var(--sub)／var(--bad)／var(--champ) だけ）。
import { useEffect, useState } from "react";
import MoneyInput from "@/components/ui/money-input";
import SegSelect from "@/components/ui/seg-select";
import { Message } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import {
  FIRST_HALF_LABEL, PAY_METHOD_OPTIONS, firstHalfAmountOf, firstHalfBasisTextOf, firstHalfConfirmTextOf, firstHalfDraftOf, firstHalfEditedNoteOf, firstHalfErrJa, firstHalfIssueItemsOf, firstHalfIssuedTextOf,
  firstHalfOverCapNoteOf, firstHalfPayDayNoteOf, firstHalfSuccessTextOf, firstHalfWithholdingLineOf, firstHalfOverrideLineOf, PAY_TWICE_WITHHOLDING_NOTE, type FirstHalfDraftRow, type FirstHalfSheet, type FirstHalfSheetRow, type PayMethod,
} from "@/lib/nox/payroll/pay-split";
import { firstHalfW1EstOf } from "@/lib/nox/payroll/first-half"; // ★裁定571（案 B-1）: 源泉の見込み（画面だけ・発行の時は関数が計算し直す）
import type { TaxMode } from "@/lib/nox/pay";
import type { WithholdingKind } from "@/lib/nox/payroll/withholding-kind";

/** ★裁定571: 行の源泉の見込み W1（額面・D1・区分） */
const w1Of = (r: FirstHalfSheetRow, gross: number): number => firstHalfW1EstOf(gross, r.d1, { taxMode: r.taxMode as TaxMode, withholdingKind: (r.whKind ?? null) as WithholdingKind | null });

export const FIRST_HALF_LEAD = "1〜15 日の実績から、画面が人ごとの額（額面）を出します。額は店が直せます（直した事と元の額は記録に残ります）。源泉はこの時に引きます（1〜15 日の分として、5,000 円 × 日数を引いた額の 10.21%）。お渡しは額面から源泉を引いた額です。額面は、月末の差引支給額から差し引きます。"; // ★裁定571（案 B-1）
export const FIRST_HALF_FOOT = "月で決まる支給（スライドの上がり・売上バック・手当・達成ボーナス）は入れていません。月額の控除・送り・貸付の返済・売掛は、月末にまとめて引きます。16 日より後の直しで 1〜15 日の実績が変わっても、払った額は変えず、差は月末の給与で合います。";

export default function FirstHalfPanel({ storeId, period, payDay, onChanged }: {
  storeId: string; period: string;
  /** 店の設定の前半分の支払日（無ければ案内を出さない） */
  payDay: number | null;
  /** 発行・取消の後に、給与の下書きを読み直してもらう */
  onChanged: () => void;
}) {
  const [sheet, setSheet] = useState<FirstHalfSheet | null>(null);
  const [draft, setDraft] = useState<FirstHalfDraftRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error" | "info"; text: string } | null>(null);
  const [idemKey, setIdemKey] = useState<string>(() => crypto.randomUUID());
  const [cancelArm, setCancelArm] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  // 店・月が変わったら閉じる（前の店・前の月の見込みを残さない）
  useEffect(() => { setSheet(null); setDraft([]); setMsg(null); setCancelArm(null); setCancelReason(""); setIdemKey(crypto.randomUUID()); }, [storeId, period]);

  async function load(keepMsg = false) {
    if (loading) return;
    setLoading(true); if (!keepMsg) setMsg(null);
    try {
      const res = await fetch("/api/payroll/first-half", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId, period }) });
      const j = (await res.json().catch(() => ({}))) as FirstHalfSheet & { error?: string };
      if (!res.ok) { setMsg({ kind: "error", text: `見込みを出せませんでした: ${firstHalfErrJa(j.error)}` }); return; }
      setSheet(j); setDraft(firstHalfDraftOf(j.rows ?? []));
    } catch (e) {
      setMsg({ kind: "error", text: `通信エラー: ${(e as Error).message}` });
    } finally { setLoading(false); }
  }
  const setRow = (castId: string, patch: Partial<FirstHalfDraftRow>) => setDraft((ds) => ds.map((d) => (d.castId === castId ? { ...d, ...patch } : d)));

  async function submit() {
    if (busy || !sheet) return;
    setMsg(null);
    const b = firstHalfIssueItemsOf(sheet.rows, draft, w1Of); // ★裁定571: 確かめの文に源泉の見込みを出す
    if (!b.ok) { setMsg({ kind: "error", text: b.err }); return; }
    if (!confirm(firstHalfConfirmTextOf(period, b.items))) return;
    setBusy(true);
    try {
      const res = await fetch("/api/payroll/first-half/issue", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId, period, idemKey, items: b.items }) });
      const j = (await res.json().catch(() => ({}))) as { n?: number; total?: number; withholding_total?: number; biz_date?: string; error?: string };
      if (!res.ok) { setMsg({ kind: "error", text: `発行できませんでした: ${firstHalfErrJa(j.error)}` }); return; } // 失敗時は同じ再送キーのまま＝もう 1 度押しても二重にならない
      setMsg({ kind: "success", text: firstHalfSuccessTextOf(j.n ?? b.items.length, Number(j.total ?? b.total), j.biz_date ?? "", typeof j.withholding_total === "number" ? j.withholding_total : undefined) }); // ★裁定571: 源泉は関数が計算した額
      setIdemKey(crypto.randomUUID());
      await load(true);
      onChanged();
    } catch (e) {
      setMsg({ kind: "error", text: `通信エラー: ${(e as Error).message}` });
    } finally { setBusy(false); }
  }

  async function cancelIssued(r: FirstHalfSheetRow) {
    if (busy || !r.issued) return;
    const reason = cancelReason.trim();
    if (reason.length < 1 || reason.length > 200) { setMsg({ kind: "error", text: "取消の理由を 1〜200 文字で入れてください" }); return; }
    setBusy(true); setMsg(null);
    try {
      const { error } = await createClient().rpc("daily_pay_cancel", { p_id: r.issued.id, p_reason: reason });
      if (error) { setMsg({ kind: "error", text: `取り消せませんでした: ${error.message.includes("paid period") ? "この月の給与は支払済みのため、取り消せません" : firstHalfErrJa(error.message)}` }); return; }
      setMsg({ kind: "info", text: `${r.castName} の${FIRST_HALF_LABEL} ¥${r.issued.gross.toLocaleString("en-US")} を取り消しました` });
      setCancelArm(null); setCancelReason("");
      await load(true);
      onChanged();
    } finally { setBusy(false); }
  }

  const inp: React.CSSProperties = { ...t.input, width: "100%", padding: "8px 10px", fontSize: 13 };
  const smallBtn: React.CSSProperties = { ...t.btnGhost, ...t.btnSm };
  const sub: React.CSSProperties = { fontSize: 12, color: "var(--sub)", margin: 0, lineHeight: 1.7 };
  const by = new Map((sheet?.rows ?? []).map((r) => [r.castId, r]));
  const picked = draft.filter((d) => d.checked && by.get(d.castId) && !by.get(d.castId)!.issued && by.get(d.castId)!.active);
  const total = picked.reduce((s, d) => s + (firstHalfAmountOf(d.amount) ?? 0), 0);
  const cash = picked.filter((d) => d.method === "cash").reduce((s, d) => s + (firstHalfAmountOf(d.amount) ?? 0), 0);
  const payDayNote = firstHalfPayDayNoteOf(payDay);

  return (
    <section className="nox-cardtop" style={{ ...t.card, paddingBottom: 16 }} aria-label={FIRST_HALF_LABEL} data-first-half-panel="1">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h3 style={{ fontSize: 13.5, fontWeight: 800, color: "var(--champ)", margin: 0 }}>{FIRST_HALF_LABEL}</h3>
        <button type="button" style={smallBtn} onClick={() => void load()} disabled={loading || busy} data-first-half-load="1">{loading ? "計算中…" : sheet ? "見込みを出し直す" : "見込みの額を出す"}</button>
      </div>
      <p style={{ ...sub, marginTop: 8 }}>{FIRST_HALF_LEAD}{payDayNote ? `（${payDayNote}）` : ""}</p>
      {msg && <Message kind={msg.kind} onDismiss={() => setMsg(null)}>{msg.text}</Message>}
      {sheet && sheet.enabled && !sheet.finalized && (
        <>
          {sheet.blockers.length > 0 && <p className="nox-alert" style={{ fontSize: 12, margin: "12px 0 0" }} data-first-half-blockers={sheet.blockers.length}>要対応（待遇プラン・税務の区分が未設定）の人は、ここに出ません。先に要対応を解消してください：{sheet.blockers.map((b) => b.castName).join("・")}</p>}
          {sheet.rows.length === 0 && <p style={{ ...sub, marginTop: 12 }}>この月に対象のキャストがいません</p>}
          <div style={{ display: "grid", gap: 12, marginTop: 12 }}>
            {sheet.rows.map((r) => {
              const d = draft.find((x) => x.castId === r.castId);
              if (!d) return null;
              const gross = firstHalfAmountOf(d.amount);
              const over = d.checked ? firstHalfOverCapNoteOf(gross, r.cap, r.sumDaily) : null; // ★裁定571: 1〜15 日の実績を超える額も訳が要る（今の案）
              const whLine = d.checked && !r.issued ? firstHalfWithholdingLineOf(gross, gross == null ? null : w1Of(r, gross), r.d1) : null; // ★裁定571: 額面・源泉の見込み・お渡し
              const edited = d.checked ? firstHalfEditedNoteOf(gross, r.suggested) : null;
              const locked = !!r.issued || !r.active;
              return (
                <div key={r.castId} data-first-half-row={r.castId} style={{ borderTop: "1px solid var(--line2)", paddingTop: 12 }}>
                  <div style={{ display: "grid", gridTemplateColumns: "auto minmax(120px, 1fr) minmax(120px, 160px)", gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={d.checked && !locked} disabled={busy || locked} onChange={(e) => setRow(r.castId, { checked: e.target.checked })} aria-label={`${r.castName} を選択`} />
                    <span style={{ fontSize: 13, fontWeight: 700 }}>{r.castName}
                      {r.suggested != null && <span className="num" style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: "var(--sub)" }} data-first-half-suggested={r.suggested}>見込みの額 ¥{r.suggested.toLocaleString("en-US")}</span>}
                      {!r.active && <span style={{ marginLeft: 8, fontSize: 12, fontWeight: 400, color: "var(--sub)" }}>退店などで無効のため、ここからは発行できません</span>}
                    </span>
                    {!locked && <MoneyInput value={d.amount} placeholder="支払う額" ariaLabel={`${r.castName} の支払う額`} disabled={busy} style={inp} onChange={(v) => setRow(r.castId, { amount: v, checked: true })} />}
                  </div>
                  <p style={{ ...sub, marginTop: 4 }} data-first-half-basis="1">{firstHalfBasisTextOf(r)}</p>
                  {r.issued && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
                      <span style={{ fontSize: 12, fontWeight: 700 }} data-first-half-issued={r.issued.gross}>{firstHalfIssuedTextOf(r.issued)}</span>
                      {cancelArm === r.castId ? (
                        <>
                          <input type="text" value={cancelReason} maxLength={200} onChange={(e) => setCancelReason(e.target.value)} placeholder="取消の理由（1〜200 文字）" aria-label={`${r.castName} の取消の理由`} style={{ ...inp, width: 240 }} />
                          <button type="button" style={{ ...smallBtn, color: "var(--bad)", borderColor: "var(--bad)" }} disabled={busy} onClick={() => void cancelIssued(r)}>取り消す</button>
                          <button type="button" style={smallBtn} disabled={busy} onClick={() => { setCancelArm(null); setCancelReason(""); }}>やめる</button>
                        </>
                      ) : <button type="button" style={smallBtn} disabled={busy} onClick={() => { setCancelArm(r.castId); setCancelReason(""); }}>取消</button>}
                    </div>
                  )}
                  {!locked && d.checked && (
                    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
                      <SegSelect value={d.method} onChange={(v) => setRow(r.castId, { method: v as PayMethod })} options={PAY_METHOD_OPTIONS} ariaLabel={`${r.castName} の払い方`} />
                      <input type="text" value={d.note} maxLength={200} disabled={busy} onChange={(e) => setRow(r.castId, { note: e.target.value })} placeholder={over ? "訳（上限を超えるときは必ず入れます）" : "訳（額を直したとき・任意）"} aria-label={`${r.castName} の訳`} style={{ ...inp, flex: "1 1 220px", width: "auto" }} />
                    </div>
                  )}
                  {whLine && <p style={{ ...sub, marginTop: 4 }} data-first-half-w1="1">{whLine}</p>}
                  {r.whOverride != null && <p style={{ ...sub, marginTop: 4 }} data-first-half-override={r.whOverride}>{firstHalfOverrideLineOf(r.whOverride)}</p>}{/* ★裁定572-9 */}
                  {over && <p style={{ fontSize: 12, color: "var(--bad)", fontWeight: 700, margin: "4px 0 0" }} data-first-half-over="1">{over}</p>}
                  {!over && edited && <p style={{ ...sub, marginTop: 4 }} data-first-half-edited="1">{edited}</p>}
                </div>
              );
            })}
          </div>
          {sheet.rows.length > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 16 }}>
              <span className="num" style={{ fontSize: 13, fontWeight: 800 }} data-first-half-total={total}>{picked.length} 人・合計 ¥{total.toLocaleString("en-US")}（うち現金 ¥{cash.toLocaleString("en-US")}）</span>
              <button type="button" className="nox-btn" onClick={() => void submit()} disabled={busy || loading || picked.length === 0} data-first-half-submit="1">{busy ? "発行中…" : "前半分を支払う"}</button>
            </div>
          )}
          <p style={{ ...sub, marginTop: 8 }}>{FIRST_HALF_FOOT}</p>
          <p style={{ ...sub, marginTop: 4 }} data-pay-twice-note="1">{PAY_TWICE_WITHHOLDING_NOTE}</p>{/* ★裁定571-3: 説明の 1 行（警告ではない・赤にしない） */}
        </>
      )}
    </section>
  );
}
