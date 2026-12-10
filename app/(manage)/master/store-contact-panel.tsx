"use client";
// ★束 T（裁定579 の 3 つ目）: 店舗設定 › 店舗情報＝住所・電話の編集（ここが正本）・インボイス登録番号は 料金・会計 › 会計設定 のまま（裁定597）＋営業時間の要約と「営業時間・定休日を開く」。
//   オーナーと店長（自店）＝set_store_receipt_profile の柵と同じ（T-6）。DB の持ち方は変えない（lib/nox/store/contact.ts）。
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import { errJa } from "@/lib/nox/errors";
import { DOW_LABELS, fmtHoursLabel, type BusinessHourRow } from "@/lib/nox/business-hours";
import { CONTACT_NOTE, contactErrJa, contactOf, receiptArgsOf, type StoreContact } from "@/lib/nox/store/contact";

type Store = { id: string; name: string };
export default function StoreContactPanel({ stores }: { stores: Store[] }) {
  const storeId = stores[0]?.id ?? "";
  const [cur, setCur] = useState<StoreContact | null>(null);
  const [address, setAddress] = useState(""); const [tel, setTel] = useState("");
  const [hours, setHours] = useState<BusinessHourRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!storeId) return;
    const sb = createClient();
    const [{ data, error }, { data: bh }] = await Promise.all([
      sb.from("stores").select("settings_json").eq("id", storeId).single(),
      sb.from("store_business_hours").select("dow, is_closed, open_hm, close_hm").eq("store_id", storeId).order("dow"),
    ]);
    if (error || !data) { setMsg(`読み込みに失敗: ${errJa(error?.message ?? "")}`); return; }
    const c = contactOf(data as Record<string, unknown>);
    setCur(c); setAddress(c.address); setTel(c.tel);
    setHours((bh ?? []) as BusinessHourRow[]);
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);
  if (!storeId) return null;
  const dirtyR = !!cur && (address !== cur.address || tel !== cur.tel);
  async function save() {
    if (!cur || busy) return;
    setBusy(true); setMsg(null);
    const sb = createClient();
    if (dirtyR) { const { error } = await sb.rpc("set_store_receipt_profile", receiptArgsOf(storeId, { address, tel }, cur)); if (error) { setBusy(false); setMsg(`住所・電話の保存に失敗: ${contactErrJa(error.message) ?? errJa(error.message)}`); return; } }
    setBusy(false); setMsg("店舗情報（住所・電話）を保存しました"); await load();
  }
  return (
    <section className="nox-cardtop" style={t.card} data-store-contact="T">
      <h2 style={{ ...t.cardTitle, margin: 0 }}>住所・電話</h2>
      <p style={{ ...t.sub, fontSize: 12, margin: "4px 0 10px", lineHeight: 1.7 }}>{CONTACT_NOTE}</p>
      <div style={{ display: "grid", gap: 10, maxWidth: 560 }}>
        <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>住所</span>
          <input value={address} onChange={(e) => setAddress(e.target.value)} style={t.input} maxLength={200} disabled={busy || !cur} aria-label="住所" /></label>
        <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>電話番号</span>
          <input value={tel} onChange={(e) => setTel(e.target.value)} style={{ ...t.input, width: 220, maxWidth: "100%" }} maxLength={50} disabled={busy || !cur} aria-label="電話番号" /></label>
        <span style={{ fontSize: 11, color: "var(--sub)" }} data-regno-where="pricing">インボイス登録番号は <Link href="/master/pricing?tab=checkout" style={{ color: "var(--champ)" }}>料金・会計 › 会計設定</Link> で設定します。</span>
      </div>
      <Toast msg={msg} style={{ margin: "10px 0 0" }} />
      <div className="nox-actions" style={{ marginTop: 10 }}>
        <button style={{ ...t.btnGhost, ...t.btnSm }} disabled={busy || !dirtyR} onClick={() => { if (cur) { setAddress(cur.address); setTel(cur.tel); setMsg(null); } }}>元に戻す</button>
        <button style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !dirtyR} onClick={() => void save()} data-store-contact-save="1">店舗情報を保存</button>
      </div>
      <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }} data-hours-summary="1">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
          <b style={{ fontSize: 13 }}>営業時間</b>
          <Link href="/master/business-hours" className="nox-rowbtn" data-open-business-hours="1">営業時間・定休日を開く</Link>
        </div>
        {hours.length === 0 ? <p style={{ ...t.sub, fontSize: 12, margin: 0 }}>営業時間はまだ設定されていません。</p> : (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
            {[1, 2, 3, 4, 5, 6, 0].map((d) => { const r = hours.find((x) => x.dow === d); return <span key={d} style={{ whiteSpace: "nowrap" }}><b>{DOW_LABELS[d]}</b> {r ? fmtHoursLabel(r) : "未設定"}</span>; })}
          </div>
        )}
      </div>
    </section>
  );
}
