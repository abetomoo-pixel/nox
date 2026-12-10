"use client";

// ★0201b の前提・Agoora の確定（2026-11-11）: 店舗設定「売掛を使う」＝set_store_receivable_policy の 1 本（0201b の前は ar_enabled も書く＝lib/nox/store/receivable-switch.ts）。
//   ON＝お客様の売掛だけ（customer_only）・OFF＝disabled・cast_liability_allowed の店は ON のまま変えない。オーナーだけ（RPC も owner）。
// ★売掛の束（PLAN_AR_1208 Q1＝A・Q3＝B・Q5＝A・Q8＝A・Agoora 12/8「全部推奨で」）: 0298 の後（mig0298On）は「売掛を使う」の ON の下に
//   2 段目「キャストの給与から天引きできる」（既定 OFF・ON にする時は確かめの窓＋「理解して有効にする」の印）と「雇用のキャストは 4 分の 1 まで」（既定 OFF）。
//   書き手は 3 引数の set_store_receivable_policy の 1 本（p_cap_quarter は常に明示の値＝規約 7）。印の付いた売掛が残っている間は戻せない（'marked receivables remain'）。
import { useState } from "react";
import OnOffSeg from "@/components/ui/on-off";
import Toast from "@/components/ui/toast";
import Modal from "@/components/ui/modal";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { mig0201bOn, mig0298On } from "@/lib/nox/rules-0175/flag";
import { receivableSwitchCallsOf, receivableBadKeyIsOk, receivablePolicyCall0298Of, CAST_LIABILITY_CONFIRM_TEXT, CAST_LIABILITY_CONSENT_NOTE, CAST_LIABILITY_ACK_LABEL, AR_CAP_QUARTER_LABEL, AR_CAP_QUARTER_NOTE, MARKED_REMAIN_TEXT, type ReceivableSwitchCall } from "@/lib/nox/store/receivable-switch";
import { storeProfileErrJa } from "./store-flag-toggle";

const errOf = (m: string) => (m.includes("bad receivable_policy") ? "売掛の設定の値が不正です" : m.includes("marked receivables remain") ? MARKED_REMAIN_TEXT : storeProfileErrJa(m));

export default function ReceivableSwitch({ storeId, initialOn, currentPolicy, capQuarter = false, isOwner, onSaved }: { storeId: string; initialOn: boolean; currentPolicy: string | null; capQuarter?: boolean; isOwner: boolean; onSaved?: () => void | Promise<void> }) {
  const after0298 = mig0298On();
  const [on, setOn] = useState(initialOn);
  const [castOn, setCastOn] = useState(currentPolicy === "cast_liability_allowed");
  const [cap, setCap] = useState(capQuarter);
  const [confirm, setConfirm] = useState(false);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  async function run(calls: ReceivableSwitchCall[]): Promise<boolean> {
    setBusy(true); setMsg(null);
    const supabase = createClient();
    for (const c of calls) {
      const { error } = await supabase.rpc(c.fn, { p_store_id: storeId, ...c.args });
      if (error && !receivableBadKeyIsOk(c, error.message)) { setBusy(false); setMsg(`保存に失敗: ${errOf(error.message)}`); return false; }
    }
    setBusy(false);
    return true;
  }
  async function switchTo(next: boolean) {
    if (next === on || busy || !storeId) return;
    const calls = after0298 ? [receivablePolicyCall0298Of(next, next ? castOn : false, cap)] : receivableSwitchCallsOf(next, currentPolicy, mig0201bOn());
    if (!(await run(calls))) return;
    setOn(next); if (!next) setCastOn(false);
    setMsg(`売掛を使うを「${next ? "ON" : "OFF"}」にしました${next ? (castOn && after0298 ? "（キャストの給与から天引きできる設定のまま）" : "（お客様の売掛だけ・キャストに負担させない）") : ""}`);
    await onSaved?.();
  }
  async function castTo(next: boolean) {
    if (next === castOn || busy || !storeId || !on) return;
    if (next && !confirm) { setAck(false); setConfirm(true); return; } // ON は確かめの窓を通す
    setConfirm(false);
    if (!(await run([receivablePolicyCall0298Of(true, next, cap)]))) return;
    setCastOn(next);
    setMsg(next ? "キャストの給与から天引きできるようにしました（日報の売掛タブで、本人の同意を得た売掛だけに印を付けます）。" : "キャストの給与からの天引きを止めました（お客様の売掛だけ）。");
    await onSaved?.();
  }
  async function capTo(next: boolean) {
    if (next === cap || busy || !storeId || !on) return;
    if (!(await run([receivablePolicyCall0298Of(true, castOn, next)]))) return;
    setCap(next);
    setMsg(`「${AR_CAP_QUARTER_LABEL}」を ${next ? "ON" : "OFF"} にしました。`);
    await onSaved?.();
  }
  const row = (key: string, head: string, body: string, value: boolean, onChange: (v: boolean) => void) => (
    <div data-onoff-row="1" data-ar-row={key} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginTop: 12, paddingTop: 12, borderTop: "1px solid var(--line)" }}>
      <div style={{ minWidth: 0, flex: "1 1 240px" }}>
        <div className="nox-onoff-head" style={{ fontSize: 13, fontWeight: 800 }}>{head}</div>
        <p className="nox-onoff-body" style={{ fontSize: 11.5, color: "var(--sub)", margin: "2px 0 0", lineHeight: 1.6 }}>{body}</p>
      </div>
      {isOwner ? <OnOffSeg value={value} ariaLabel={head} disabled={busy} onChange={(v) => onChange(v === true)} /> : <span className="num" style={{ fontSize: 13 }}>{value ? "ON" : "OFF"}</span>}
    </div>
  );
  return (
    <div>
      <div data-onoff-row="1" data-receivable-switch={on ? "on" : "off"} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div style={{ minWidth: 0, flex: "1 1 240px" }}>
          <div className="nox-onoff-head" style={{ fontSize: 13, fontWeight: 800 }}>売掛を使う</div>
          <p className="nox-onoff-body" style={{ fontSize: 11.5, color: "var(--sub)", margin: "2px 0 0", lineHeight: 1.6 }}>
            {after0298
              ? "ON にすると、レジの支払方法に「売掛」が出ます。OFF の店はサーバ側でも売掛の入金を拒否します（既存の売掛の回収はそのまま行えます）。"
              : <>ON にすると、レジの支払方法に「売掛」が出ます（お客様の売掛だけ＝キャストに負担させません）。OFF の店はサーバ側でも売掛の入金を拒否します（既存の売掛の回収はそのまま行えます）。{currentPolicy === "cast_liability_allowed" ? "この店は「キャストに負担させる」設定です。" : ""}</>}
          </p>
        </div>
        {isOwner ? <OnOffSeg value={on} ariaLabel="売掛を使う" disabled={busy} onChange={(v) => void switchTo(v === true)} /> : <span className="num" style={{ fontSize: 13 }}>{on ? "ON" : "OFF"}</span>}
      </div>
      {after0298 && on && row("cast", "キャストの給与から天引きできる", `OFF（既定）はお客様の売掛だけです。ON にすると、日報の売掛タブで、本人の同意を得た売掛に「給与天引き」の印を付けられます。${CAST_LIABILITY_CONSENT_NOTE}`, castOn, (v) => void castTo(v))}
      {after0298 && on && castOn && row("cap", AR_CAP_QUARTER_LABEL, AR_CAP_QUARTER_NOTE, cap, (v) => void capTo(v))}
      {msg && <Toast msg={msg} style={{ margin: "6px 0 0" }} />}
      {confirm && (
        <Modal onClose={() => { if (!busy) setConfirm(false); }} variant="dialog" portal>
          <div data-ar-confirm="1" style={{ display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>キャストの給与から天引きできるようにしますか</h3>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7 }}>{CAST_LIABILITY_CONFIRM_TEXT}</p>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.7, color: "var(--sub)" }}>{CAST_LIABILITY_CONSENT_NOTE}</p>
            <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} data-ar-ack="1" />{CAST_LIABILITY_ACK_LABEL}
            </label>
            <div className="nox-actions" style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy} onClick={() => setConfirm(false)}>やめる</button>
              <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !ack} data-ar-enable="1" onClick={() => void castTo(true)}>有効にする</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
