"use client";

// 機能の公開（C層①・mig0135・設計書 v1 §4・裁定182／C①-1〜3）。/master/system の「機能」タブ（owner のみ）。
//
// ★読取＝feature_flags を RLS 越しに select（org の全行を 1 クエリ）。切替＝flag_set(p_key, p_store_id or null, p_enabled, p_reason)
//   → 成功後に再読込。理由は任意（裁定C①-3）。エラー文は --danger-ink（裁定120）。
// ★表示 key＝staff_shift／reopen_flow の 2 つ（qr_order／notify は非表示＝裁定C①-2・器はある）。
// ★各 key＝[会社の既定 ON/OFF][店舗ごと: 既定に従う／ON／OFF]。店舗行なし＝「既定に従う」。
//   店舗行の削除 RPC は設計外（v1 §4）＝「既定に戻す」は置かず、注記「店舗の上書きは ON/OFF のみ」。
// ★flag_enabled の解決（店舗行→org 行→false）は RPC 側が正＝ここは行の有無と enabled を表示するだけ。
import { useCallback, useEffect, useState } from "react";
import OnOffSeg from "@/components/ui/on-off"; // ★便 GV-C C-9（GV-52）
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import SegSelect from "@/components/ui/seg-select";
import { FieldStack, ResponsiveTable } from "@/components/ui/responsive-kit"; // ★裁定382（GV-B W-1）

import { Message } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { mig0186On } from "@/lib/nox/rules-0175/flag"; // ★便 W-10 #15（0186）
type Store = { id: string; name: string };
type FlagRow = { id: string; store_id: string | null; key: string; enabled: boolean; updated_at: string };

// 裁定C①-1: key の表示名。裁定C①-2: ローンチ時に出すのは前 2 つ。
const VISIBLE_KEYS: Array<{ key: string; label: string; desc: string }> = [
  { key: "staff_shift", label: "スタッフシフト", desc: "スタッフのシフトと勤務パターン。" },
  { key: "reopen_flow", label: "締め解除フロー", desc: "締め解除・給与確定解除・現金差異承認・レジの伝票の「合算」（合算は元に戻せません）。" },
];

const card: React.CSSProperties = t.card;
const h3: React.CSSProperties = { fontSize: 13.5, fontWeight: 800, color: "var(--champ)", marginTop: 0, marginBottom: 2 };
const sub: React.CSSProperties = { fontSize: 11.5, color: "var(--sub)", margin: "0 0 10px" };
const inp: React.CSSProperties = { ...t.input, width: 260, padding: "8px 10px", fontSize: 13 };

function errJa(m: string): string {
  return m.includes("forbidden") ? "権限がありません（管理者のみ）"
    : m.includes("unknown_key") ? "不明な機能です"
    : m.includes("billing locked") ? "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「課金が停止中のため変更できません」＝辞書 lib/nox/errors の字へ */ : m;
}

export default function FeatureFlagsPanel({ stores }: { stores: Store[] }) {
  const supabase = createClient();
  const [rows, setRows] = useState<FlagRow[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("feature_flags")
      .select("id, store_id, key, enabled, updated_at").order("key").order("store_id", { nullsFirst: true });
    if (error) { setLoadErr(errJa(error.message)); return; }
    setLoadErr(null);
    setRows((data ?? []) as FlagRow[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { void load(); }, [load]);

  const orgRow = (key: string) => rows.find((r) => r.key === key && r.store_id === null) ?? null;
  const storeRow = (key: string, storeId: string) => rows.find((r) => r.key === key && r.store_id === storeId) ?? null;

  // ★便 W-10 #15（0186）: 店の上書きを消して会社の既定に従う（flag_unset・audit flag_unset）
  async function unsetFlag(key: string, storeId: string, label: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("flag_unset", { p_key: key, p_store_id: storeId, p_reason: reason.trim() === "" ? null : reason.trim() });
    setBusy(false);
    if (error) { setMsg({ kind: "bad", text: `変更に失敗: ${errJa(error.message)}` }); return; }
    setMsg({ kind: "ok", text: `${label}を「既定に従う」に戻しました（監査に記録されます）` });
    setReason("");
    await load();
  }
  async function setFlag(key: string, storeId: string | null, enabled: boolean, label: string) {
    if (busy) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("flag_set", {
      p_key: key, p_store_id: storeId, p_enabled: enabled, p_reason: reason.trim() === "" ? null : reason.trim(),
    });
    setBusy(false);
    if (error) { setMsg({ kind: "bad", text: `変更に失敗: ${errJa(error.message)}` }); return; }
    setMsg({ kind: "ok", text: `${label}を${enabled ? "ON" : "OFF"}にしました（監査に記録されます）` });
    setReason("");
    await load();
  }

  return (
    <section className="nox-cardtop" style={card} id="feature-flags">{/* ★0321 (イ)（相談役 12/15・紙 12-2 節）: 給与の画面の解除のカード（OFF の時）から飛ぶ先 */}
      <h3 style={h3}>機能の公開</h3>
      <p style={sub}>
        会社の既定を決め、店舗ごとに上書きできます。OFF の機能は導線ごと表示されません。
        切替は操作履歴に記録されます。
      </p>
      {loadErr && <Message kind="error" style={{ margin: "0 0 10px" }}>{loadErr}</Message>}
      <ResponsiveTable className="stickyfirst">{/* ★裁定382（GV-B W-1）: <600 は 1 行 1 カード（機能／会社の既定／店舗ごと）。★M18（裁定247・2026-09-18）: 先頭列（機能）を sticky-left */}
        <table className="nox-table">
          <thead>
            <tr>
              <th>機能</th>
              <th>会社の既定</th>
              {stores.map((s) => <th key={s.id}>{s.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {VISIBLE_KEYS.map((k) => {
              const o = orgRow(k.key);
              const orgOn = o?.enabled === true;
              return (
                <tr key={k.key}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{k.label}</div>
                    <div style={{ fontSize: 11, color: "var(--v2-muted)" }}>{k.desc}</div>
                  </td>
                  <td>
                    <OnOffSeg value={orgOn} ariaLabel={`${k.label} 会社の既定`} disabled={busy}
                      onChange={(v) => void setFlag(k.key, null, v === true, `${k.label}（会社の既定）`)} />{/* ★便 GV-C C-9（GV-52） */}
                    {!o && <div style={{ fontSize: 10.5, color: "var(--v2-muted)", marginTop: 2 }}>未設定＝OFF</div>}
                  </td>
                  {stores.map((s) => {
                    const r = storeRow(k.key, s.id);
                    const val = r === null ? "inherit" : r.enabled ? "on" : "off";
                    return (
                      <td key={s.id}>
                        <OnOffSeg threeWay={mig0186On() || r === null} inherited={orgOn} value={val === "inherit" ? "inherit" : val === "on"} ariaLabel={`${k.label} ${s.name}`} disabled={busy}
                          onChange={(v) => { if (v === "inherit") { if (r !== null && mig0186On()) void unsetFlag(k.key, s.id, `${k.label}（${s.name}）`); } else void setFlag(k.key, s.id, v === true, `${k.label}（${s.name}）`); }} />{/* ★便 W-10 #15: 「既定に従う」へ戻す＝flag_unset（0186）。フラグ false の間は上書き中の店に 3 択を出さない */}{/* ★便 GV-C C-9（GV-52）: 3 値も同じ塗り */}
                        {r !== null && (
                          <div style={{ fontSize: 10.5, color: "var(--v2-muted)", marginTop: 2 }}>
                            上書き中（既定 {orgOn ? "ON" : "OFF"}）
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </ResponsiveTable>
      <div style={{ marginTop: 10 }}>
        <FieldStack label="理由（任意）" note="次の切替に添えて監査へ記録します。">{/* ★裁定382: ラベル上・入力下 */}
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="例: 9月から試験運用" style={{ ...inp, width: "100%", maxWidth: 360 }} maxLength={200} />
        </FieldStack>
      </div>
      {msg && <Message kind={msg.kind === "ok" ? "success" : "error"} style={{ margin: "10px 0 0" }}>{msg.text}</Message>}{/* ★裁定281（便 AB） */}
      <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "10px 0 0", lineHeight: 1.7 }}>
        {mig0186On() ? "※店舗の上書きは「既定に従う」を選ぶと会社の既定に戻ります。" : "※店舗の上書きは ON／OFF です。"}
      </p>
    </section>
  );
}
