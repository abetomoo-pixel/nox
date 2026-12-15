"use client";
// ★便 E（2026-11-05・0196 用＝裁定448 B 方式）: キオスクのタイル画面の入口「スタッフでログイン（PIN）」＝操作担当の解除（KioskUnlockPad＝kiosk_unlock・PIN だけ）→ 本人の auth セッション（startKioskPersonSession）→ /register。
//   M-49 の「本人でログイン（店長以上・パスワード）」を置き換える（mig0196On() が true のときだけこの部品＝false の間は従来の入口）。管理者（owner）の PIN は route が 403＝案内を 1 行。
import { useState } from "react";
import Modal from "@/components/ui/modal";
import KioskUnlockPad from "@/components/nox/kiosk-unlock-pad";
import { Message } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { KIOSK_PERSON_PIN_LINK } from "@/lib/nox/kiosk/person-session";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）
import { startKioskPersonSession } from "@/lib/nox/kiosk/person-session-client";
import { KIOSK_TILE_ROLE_NOTE, kioskTileDeniedOf } from "@/lib/nox/rules-0175/kiosk"; // ★下書き 12/8（食い違い 179 ①）
import * as t from "@/lib/nox/ui/theme";

export default function KioskPersonEntry({ dest, open: openProp, onClose }: { /** ★裁定469（M-128）: タイルから開くときの行き先（本店のページ）＝無ければ route の dest（/register） */ dest?: string; open?: boolean; onClose?: () => void } = {}) {
  const [openState, setOpen] = useState(false);
  const open = openProp ?? openState;
  const close = () => { if (openProp !== undefined) onClose?.(); else setOpen(false); };
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <>
      <p style={{ textAlign: "center", margin: "0 0 14px" }}>
        <button type="button" data-kiosk-person-pin="1" onClick={() => { setErr(null); setOpen(true); }}
          style={{ background: "none", border: "none", padding: 0, fontFamily: "inherit", fontSize: 12.5, color: "var(--sub)", textDecoration: "underline", cursor: "pointer" }}>{KIOSK_PERSON_PIN_LINK}</button>
      </p>
      {open && (
        <Modal onClose={() => { if (!busy) close(); }} maxWidth={460} opaque>{/* ★2026-11-18 夜（相談役 ⑥ B）: 地を不透明に＝背面の「NOX タイムレコーダー」が透けない */}
          <div data-kiosk-person-entry="1" style={{ padding: "4px 2px" }}>
            <h3 style={{ ...t.cardTitle, margin: "0 0 10px" }} data-kiosk-person-head="1">{KIOSK_PERSON_PIN_LINK}<HelpQ spot="kiosk.person" /></h3>{/* ★字の便 3（12/15）: 説明の字は消して見出しの横に［？］（NX-0474） */}
            {busy ? <p style={{ textAlign: "center", color: "var(--sub)" }}>本人の画面を開いています…</p> : (
              <KioskUnlockPad onUnlocked={async (u) => {
                // ★下書き 12/8（食い違い 179 ①案 A）: タイルの行き先がこの役では開けないと PIN の時点で分かる時（在庫＝店長だけ・シフト／在庫＝キャストは不可）は、本人の画面へ移って黙ってホームに戻される前に、ここで 1 行を出して止まる。
                //   役の判定は今のまま（kioskPersonNavOf を許可ありと見た形で読むだけ・person-session の役・route・layout の柵は変えない）。許可の有無で決まる所（スタッフのシフト等）は今までどおり本店の画面が理由の 1 行を出す
                if (dest && kioskTileDeniedOf(dest, u.role)) { setErr(KIOSK_TILE_ROLE_NOTE); return; }
                setBusy(true); setErr(null);
                const r = await startKioskPersonSession(createClient());
                if (!r.ok) { setBusy(false); setErr(r.error); return; }
                window.location.assign(dest ?? r.dest); // ★裁定469（M-128）: タイルの行き先（本店のページ）
              }} />
            )}
            {err && <Message kind="error">{err}</Message>}
          </div>
        </Modal>
      )}
    </>
  );
}
