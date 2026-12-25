"use client";

// ★0368（Agoora の決め 12/25 15:24・裁定511-3 を改める）: 店の端末のホームのいちばん下の「この端末からログアウト」と、確かめの窓。
//   店長か経営者の PIN が通った時だけ、この端末だけをログアウトする（scope local＝ほかの端末と固定の印はそのまま）。監査は関数が残す。
//   旗 MIG_0368_APPLIED が false の間は、呼び手（app/kiosk/page.tsx）が描かない。
import { useState } from "react";
import Modal from "@/components/ui/modal";
import { Message } from "@/components/ui/toast";
import PinPad, { pinReady } from "@/components/nox/pin-pad";
import { createClient } from "@/lib/supabase/client";
import { browserDeviceFp } from "@/lib/nox/kiosk/device-fp";
import { SIGNOUT_BODY, SIGNOUT_NET, SIGNOUT_OPEN, SIGNOUT_ROLE, SIGNOUT_TITLE, signoutErrOf, signoutRpcErrOf, type SignoutResult } from "@/lib/nox/kiosk/device-signout";
import * as t from "@/lib/nox/ui/theme";

export default function KioskDeviceSignout({ onSignedOut }: { onSignedOut: () => void }) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = () => { if (busy) return; setOpen(false); setPin(""); setErr(null); };
  const ok = pinReady(pin);
  const submit = async () => {
    if (busy || !ok) return;
    setBusy(true); setErr(null);
    const supabase = createClient();
    try {
      const { data, error } = await supabase.rpc("kiosk_device_signout", { p_pin: pin, p_membership_id: null, p_device_fp: browserDeviceFp() });
      const e = error ? signoutRpcErrOf(error.message) : signoutErrOf(data as SignoutResult);
      if (e) { setErr(e); return; }
      const { error: so } = await supabase.auth.signOut({ scope: "local" }); // この端末だけ
      if (so) { setErr(SIGNOUT_NET); return; }
      setOpen(false); onSignedOut();
    } catch { setErr(SIGNOUT_NET); } finally { setPin(""); setBusy(false); } // PIN は残さない
  };
  return (
    <>
      <p style={{ textAlign: "center", margin: "32px 0 0" }}>
        <button type="button" data-kiosk-device-signout="open" onClick={() => setOpen(true)}
          style={{ minHeight: 44, padding: "0 16px", background: "none", border: "none", fontFamily: "inherit", fontSize: 14, color: "var(--primary)", textDecoration: "underline", cursor: "pointer" }}>{SIGNOUT_OPEN}</button>
      </p>
      {open && (
        <Modal onClose={close} variant="dialog" opaque scroll>
          <div role="dialog" aria-modal="true" aria-label={SIGNOUT_TITLE} data-kiosk-device-signout="dialog">
            <h2 style={{ fontSize: 18, fontWeight: 800, color: "var(--champ)", margin: "0 0 8px" }}>{SIGNOUT_TITLE}</h2>
            <p style={{ fontSize: 14, color: "var(--ink)", lineHeight: 1.7, margin: "0 0 12px" }}>{SIGNOUT_BODY}</p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", textAlign: "center", margin: "0 0 4px" }}>{SIGNOUT_ROLE}</p>
            <PinPad value={pin} onChange={(v) => { setPin(v); if (v) setErr(null); }} max={6} label="PIN（4〜6 桁）" />
            {err && <Message kind="error" style={{ margin: "12px 0 0", fontSize: 14 }}>{err}</Message>}
            <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
              <button type="button" onClick={close} disabled={busy} style={{ ...t.btnGhost, flex: 1, minHeight: 44 }}>やめる</button>
              <button type="button" onClick={() => void submit()} disabled={busy || !ok} style={{ ...t.btnGold, flex: 1, minHeight: 44, ...(ok ? { opacity: busy ? 0.4 : 1 } : t.btnOff) }}>ログアウト</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
