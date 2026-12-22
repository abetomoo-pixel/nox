"use client";

// ★0201e（裁定481・2026-11-12）: スタッフ管理 › キャストの締めの許可（キャストごと・set_cast_close）。
// ★便 4 の 5-4（相談役 12/22）: 題を「キャストの許可（レジ会計・締め）」に。1 人 1 行で「レジ会計を許可」（set_cast_register＝マスタの表と同じ関数）と「締めを許可」を並べる。
//   レジ会計を外す時は、先に締めを外す（マスタと同じ順）。店の段階（使わない／注文まで）で効かない時は箱の頭に 1 行。店ぜんぶの決まりはマスタの画面（行き先だけ）。
//   読取＝casts（在籍）と memberships（role cast）を RLS 越しに（owner＝org 全店／manager＝自店）。書込＝set_cast_close（明示の boolean）。
//   締めは「許可 ∧ レジを使える ∧ 出勤中 ∧ 今日の営業日」（RPC の判定）。レジを使えないキャストには、その旨を行に出す。
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import Toast from "@/components/ui/toast";
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { CAST_REGISTER_OFF_CLEARS_CLOSE, castPermLevelNoteOf, castRegisterOffClearsCloseOf, CAST_CLOSE_DESC, CAST_CLOSE_NEEDS_REGISTER, CAST_CLOSE_RPC, CAST_CLOSE_TITLE, castCloseArgsOf, castCloseRowsOf, castCloseTogglableOf, type CastCloseCast, type CastCloseMem, type CastCloseRow } from "@/lib/nox/staff/cast-close";

export default function CastClosePanel({ stores }: { stores: { id: string; name: string; level: number }[] }) {
  const [rows, setRows] = useState<CastCloseRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const supabase = createClient();
    const [cs, ms] = await Promise.all([
      supabase.from("casts").select("id, name, user_id, store_id").eq("is_active", true).order("name"),
      supabase.from("memberships").select("id, user_id, store_id, can_register, cast_can_close").eq("role", "cast").eq("is_active", true),
    ]);
    if (cs.error || ms.error) { setMsg(rpcErrJa((cs.error ?? ms.error)?.message)); setLoaded(true); return; }
    setRows(castCloseRowsOf((cs.data ?? []) as CastCloseCast[], (ms.data ?? []) as CastCloseMem[]));
    setLoaded(true);
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function toggle(r: CastCloseRow) {
    if (!r.membershipId || busy) return;
    const next = !r.canClose;
    if (next && !r.canRegister) return; // ★2026-11-19 夕（相談役 ③）: 付けるのはレジの許可がある人だけ（画面だけ・RPC の判定は変えない）
    setBusy(true); setMsg(null);
    const { error } = await createClient().rpc(CAST_CLOSE_RPC, castCloseArgsOf(r.membershipId, next));
    setBusy(false);
    if (error) { setMsg(rpcErrJa(error.message)); return; }
    setRows((rs) => rs.map((x) => (x.castId === r.castId ? { ...x, canClose: next } : x)));
    setMsg(`${r.name} さんの締めを${next ? "許可しました" : "許可しないにしました"}`);
  }

  /** ★便 4 の 5-4: レジ会計の許可（マスタ › キャスト会計の許可 の toggleCast と同じ順・同じ関数） */
  async function toggleRegister(r: CastCloseRow) {
    if (!r.membershipId || busy) return;
    const next = !r.canRegister;
    setBusy(true); setMsg(null);
    const supabase = createClient();
    const clearClose = castRegisterOffClearsCloseOf(r, next);
    if (clearClose) {
      const { error: ec } = await supabase.rpc(CAST_CLOSE_RPC, castCloseArgsOf(r.membershipId, false));
      if (ec) { setBusy(false); setMsg(rpcErrJa(ec.message)); return; }
      setRows((rs) => rs.map((x) => (x.castId === r.castId ? { ...x, canClose: false } : x)));
    }
    const { error } = await supabase.rpc("set_cast_register", { p_membership_id: r.membershipId, p_can_register: next });
    setBusy(false);
    if (error) { setMsg(`${rpcErrJa(error.message)}${clearClose ? "（締めの許可は外れています）" : ""}`); return; }
    setRows((rs) => rs.map((x) => (x.castId === r.castId ? { ...x, canRegister: next } : x)));
    setMsg(`${r.name} さんのレジ会計を${next ? "許可しました" : "許可しないにしました"}${clearClose ? "（締めの許可も外しました）" : ""}`);
  }

  const multi = stores.length > 1;
  const levelNotes = stores.filter((s) => rows.some((r) => r.storeId === s.id)).map((s) => castPermLevelNoteOf(s.level, multi ? s.name : null)).filter((x): x is string => !!x);
  const storeName = (id: string) => stores.find((s) => s.id === id)?.name ?? "";
  return (
    <section className="nox-panel" data-cast-close="1" style={{ marginTop: 14 }}>
      <h3>{CAST_CLOSE_TITLE}</h3>
      <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "-4px 0 8px", lineHeight: 1.7 }}>{CAST_CLOSE_DESC}{CAST_REGISTER_OFF_CLEARS_CLOSE}</p>
      {levelNotes.map((n) => <p key={n} data-cast-perm-level="1" style={{ fontSize: 14, color: "var(--v2-text)", fontWeight: 700, margin: "0 0 8px", lineHeight: 1.7 }}>{n}</p>)}
      <Toast msg={msg} />
      {loaded && rows.length === 0 && <p style={{ fontSize: 14, color: "var(--v2-muted)" }}>在籍キャストがいません</p>}
      {rows.map((r) => (
        <div key={r.castId} className="nox-castperm" data-cast-perm-row="1">
          <span className="nm">{r.name}</span>
          {multi && <span style={{ color: "var(--v2-muted)" }}>{storeName(r.storeId)}</span>}
          {r.membershipId ? (
            <span className="sw">
              <label>
                <input type="checkbox" checked={r.canRegister} disabled={busy} data-cast-register-toggle="1" onChange={() => void toggleRegister(r)} aria-label={`${r.name} さんのレジ会計の許可`} />
                レジ会計を許可
              </label>
              <label className={castCloseTogglableOf(r) ? "" : "off"}>
                <input type="checkbox" checked={r.canClose} disabled={busy || !castCloseTogglableOf(r)} data-cast-close-toggle="1" onChange={() => void toggle(r)} aria-label={`${r.name} さんの締めの許可`} />
                締めを許可
              </label>
            </span>
          ) : (
            <span className="sw">
              <span style={{ ...t.tag, fontSize: 14, color: "var(--v2-muted)", borderColor: "var(--line2)" }}>未招待</span>
              <a href="/casts" className="nox-link" style={{ fontSize: 14, minHeight: 44, display: "inline-flex", alignItems: "center" }}>キャスト管理で招待すると設定できます →</a>
            </span>
          )}
          {r.membershipId && !r.canRegister && <span data-cast-close-needs-register="1" style={{ flexBasis: "100%", color: "var(--v2-muted)" }}>{CAST_CLOSE_NEEDS_REGISTER}</span>}
        </div>
      ))}
      <a href="/master/cast-comp/register" className="nox-link" data-cast-perm-store="1" style={{ fontSize: 14, minHeight: 44, display: "inline-flex", alignItems: "center", marginTop: 6 }}>店ぜんぶの決まり（段階・端末・卓）›</a>
    </section>
  );
}
