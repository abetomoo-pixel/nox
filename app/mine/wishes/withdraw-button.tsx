"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { Message } from "@/components/ui/toast"; // ★h26 版 3（ms(2-1)）: 断りの 1 行は共通の Message で出す

/** ★M-162: 希望の提出・取り下げの後に、フォーム（カレンダー・日付の詳細）が読み直す合図 */
export const WISHES_CHANGED_EVENT = "nox:wishes-changed";

/** ★#127（12/8）: 取り下げの断り＝'not pending'（店がすでに採用・見送りした／取り下げ済み）は希望の字にする（rpc-err の「申請はすでに決裁済み」は希望に合わない）・ほかは rpcErrJa */
export const WITHDRAW_NOT_PENDING_TEXT = "この希望はもう取り下げられません（お店がすでに扱ったか、取り下げ済みです）。画面を読み直すと今の状態が出ます。";
const withdrawErrJa = (msg: string): string => (/not pending/.test(msg) ? WITHDRAW_NOT_PENDING_TEXT : rpcErrJa(msg));
/** ★r3 327（12/9）: 休みの希望は締切（店の設定・既定 3 日前の 21:00）を過ぎると出せない（shift_wish_submit の 'off deadline passed'）＝締切の後に取り下げると出し直せない。前は確かめも知らせる字も無かった */
export const WITHDRAW_OFF_CONFIRM = "休みの希望は、締切を過ぎてから取り下げると、同じ日にもう一度は出せません。取り下げますか？";
export const WITHDRAW_OFF_DONE = "休みの希望を取り下げました。締切を過ぎた日は、もう一度は出せません。";

export default function WithdrawButton({ wishId, kind = null }: { wishId: string; /** ★r3 327: 'off'＝休みの希望（取り下げの前に確かめる） */ kind?: string | null }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function withdraw() {
    if (kind === "off" && !window.confirm(WITHDRAW_OFF_CONFIRM)) return; // ★r3 327
    setBusy(true);
    setErr(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("shift_wish_withdraw", { p_wish_id: wishId });
    setBusy(false);
    // ★#127（12/8）: 断られた時は画面に 1 行出す（読み直すとこのボタンごと消えて字が見えないため、ここでは読み直さない）
    if (error) { setErr(withdrawErrJa(error.message)); return; }
    // ★M-162（2026-11-11）: 一覧（サーバ）だけでなく、カレンダー・日付の詳細（フォームが自分で読む）とノルマの集計も同時に読み直す＝フォームに知らせる
    if (!error && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(WISHES_CHANGED_EVENT, { detail: { withdrawn: wishId, kind } })); // ★r3 327: 休みの希望は知らせる字を替える
    router.refresh();
  }

  return (
    <span style={{ marginLeft: "auto", display: "inline-flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }} data-wish-withdraw="1">
      <button
        onClick={withdraw}
        disabled={busy}
        style={{ ...t.btnGhost, ...t.btnSm, padding: "3px 11px", whiteSpace: "nowrap", opacity: busy ? 0.7 : 1 }}
      >
        取り下げ
      </button>
      {err && <span data-wish-withdraw-err="1" style={{ display: "block", maxWidth: 280 }}><Message kind="error" style={{ margin: 0, padding: "4px 8px", fontSize: 12, lineHeight: 1.6, textAlign: "right" }}>{err}</Message></span>}{/* ★h26 版 3（verify:nox-messages ms(2-1)）: 素の span で断りを出さない＝共通の Message（role と色は Message が持つ） */}
    </span>
  );
}
