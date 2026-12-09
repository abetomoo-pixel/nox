"use client";

// ★mig0144（店舗設定の統合 setter＝set_store_profile・白名単 8 キーの patch 型・owner 限定）:
//   boolean 1 キーのトグル（ext_shimei_enabled／dohan_auto_hon／shift_cast_confirm）を 1 つの部品で描く。
//   書込は set_store_profile に {key: boolean} の 1 キー patch だけを渡す（他キーは触らない）。
//   owner 以外は現在値のみ（RPC も auth_role()<>'owner' で forbidden＝表示ゲートは二重防御の外側）。
//   配置＝切替（.nox-seg）は裁定244 の例外（中央化しない）。
import { useState } from "react";
import OnOffSeg from "@/components/ui/on-off"; // ★便 GV-C C-9（GV-52）
import { createClient } from "@/lib/supabase/client";

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
export type StoreFlagKey = "ext_shimei_enabled" | "dohan_auto_hon" | "shift_cast_confirm" | "show_open_status" | "ar_enabled"; // ★0155（裁定309-1）: ar_enabled（売掛を使う・owner のみ）

/** set_store_profile の raise 文言 → 日本語（bad name 等は入力欄の制約・forbidden は owner 限定） */
export function storeProfileErrJa(msg: string | undefined): string {
  if (!msg) return "不明なエラー";
  if (msg.includes("bad name")) return "店舗名は 1〜50 文字で入力してください";
  if (msg.includes("bad short")) return "略称は 20 文字以内で入力してください";
  if (msg.includes("bad store_code")) return "店舗コードは 20 文字以内で入力してください";
  if (msg.includes("bad display_name")) return "表示名は 50 文字以内で入力してください";
  if (msg.includes("bad okuri_base_amount")) return "送りの基本額は 0〜99,999 の整数で入力してください"; // ★裁定317（0158）
  if (msg.includes("bad pay_day")) return "支払日は 1〜31 の整数で入力してください"; // ★0164（便 W5-2a）
  if (msg.includes("bad payment_methods")) return "支払い方法の形式が不正です（現金は常に ON）"; // ★0164（便 W5-2a）
  if (msg.includes("bad punch_methods")) return "打刻方法は 1 つ以上 ON にしてください"; // ★0164（便 W5-2a）
  if (msg.includes("bad key")) return "送信内容に設定できない項目が含まれています";
  if (msg.includes("bad type")) return "送信内容の形式が不正です";
  if (msg.includes("bad patch")) return "変更がありません";
  if (msg.includes("billing locked")) return "ご契約の状態により、この操作は現在できません" /* ★下書き 12/8（食い違い 172 案 A）: 前「課金の状態により設定を変更できません」＝辞書 lib/nox/errors の字へ */;
  if (msg.includes("forbidden")) return "権限がありません（管理者のみ変更できます）";
  return msg;
}

export default function StoreFlagToggle({
  storeId, flagKey, label, desc, initial, isOwner, onSaved,
}: {
  storeId: string;
  flagKey: StoreFlagKey;
  label: string;
  desc?: string;
  initial: boolean;
  isOwner: boolean;
  onSaved?: (next: boolean) => void | Promise<void>;
}) {
  const supabase = createClient();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function switchTo(next: boolean) {
    if (next === on || busy || !storeId) return;
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("set_store_profile", { p_store_id: storeId, p_patch: { [flagKey]: next } });
    setBusy(false);
    if (error) { setMsg(`保存に失敗: ${storeProfileErrJa(error.message)}`); return; }
    setOn(next);
    setMsg(`${label}を「${next ? "ON" : "OFF"}」にしました`);
    await onSaved?.(next);
  }

  return (
    <div data-onoff-row="1" data-off={on ? "0" : "1"} style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
      <div style={{ minWidth: 0, flex: "1 1 240px" }}>
        <div className="nox-onoff-head" style={{ fontSize: 13, fontWeight: 800 }}>{label}</div>
        {desc && <p className="nox-onoff-body" style={{ fontSize: 11.5, color: "var(--sub)", margin: "2px 0 0", lineHeight: 1.6 }}>{desc}</p>}
        {msg && <Toast msg={msg} style={{ margin: "6px 0 0" }} />}
      </div>
      {isOwner ? (
        <OnOffSeg value={on} ariaLabel={label} disabled={busy} onChange={(v) => void switchTo(v === true)} /* ★便 GV-C C-9（GV-52） */ />
      ) : (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <b style={{ color: on ? "var(--ok)" : "var(--sub)" }}>{on ? "ON" : "OFF"}</b>
          <span className="nox-stpill">管理者のみ変更できます</span>
        </span>
      )}
    </div>
  );
}
