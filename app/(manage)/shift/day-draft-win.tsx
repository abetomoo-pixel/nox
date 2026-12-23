"use client";
// ★日の窓の便（相談役 12/22 夕の 6〜9・見本 v2 S2/参考_日の窓_1222/NOX-cast-day.html の［＋ キャストを追加］）: 日の窓から、選んだ人を下書きに入れる窓。
//   並び＝希望のある人が先（希望の時刻つき）→ ほか → 相談 → 休み希望・不可。1 人だけ選ぶとその人の時刻・2 人以上は共通の時刻。
//   休み希望・基本の働き方で「不可」の曜日は赤い字だけ（理由は求めない）。出勤不可の登録がある日だけは理由が要る（DB の shift_set が 'unavailable' で断るため）。
//   入らなかった人は窓に残す（訳つき・直してもう一度）。確定シフトと「今日」の追加（day-add-panel.tsx）は前のまま＝確定で入る。
import { useState } from "react";
import Modal from "@/components/ui/modal";
import { Message } from "@/components/ui/toast";
import CastAvatar from "@/components/ui/cast-avatar";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { HM_FORMAT_ERR, normalizeHHMM } from "@/lib/nox/time/hhmm";
import { planDayLabelOf, planTimeOf, type PlanCell } from "@/lib/nox/shift/plan";
import { dayAddButtonOf, dayPickTimesOf, dayPickWarnOf, dayPicksSortOf, nextDayNoteOf, spanErrOf, type DayBand, type DayPick } from "@/lib/nox/shift/plan-day";
import { putDraft } from "./plan-ops";
import { CELL_TAG, TAG_BASE } from "./plan-cell-win";

const TIME_IN: React.CSSProperties = { ...t.input, flex: 1, minWidth: 0, minHeight: 48, fontSize: 18, fontWeight: 700 };

export default function DayDraftWin({ date, picks, cellOf, common, band = null, photoUrls, onClose, onDone }: {
  date: string; picks: DayPick[];
  cellOf: (castId: string) => PlanCell;
  /** 2 人以上の時の初めの時刻（その日の営業時間） */
  common: { start: string; end: string };
  /** 時間帯別の［＋］から開いた時だけ＝初めの始まりをその時間帯に合わせる */
  band?: DayBand | null;
  photoUrls: Map<string, string>;
  onClose: () => void;
  /** 1 人でも入ったら呼ぶ（読み直し）。n＝入った数 */
  onDone: (n: number) => Promise<void> | void;
}) {
  const [sel, setSel] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [touched, setTouched] = useState<{ start: string; end: string } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [fails, setFails] = useState<Record<string, string>>({});
  const picked = picks.filter((p) => sel.includes(p.castId));
  const time = touched ?? dayPickTimesOf(picked, common, band);
  const warn = dayPickWarnOf(picked);
  const needReason = picked.some((p) => p.why === "unavail");
  const ready = picked.length > 0 && !(needReason && reason.trim() === "");
  const shown = dayPicksSortOf(picks, q);

  async function save() {
    const st = normalizeHHMM(time.start, 23), en = normalizeHHMM(time.end);
    if (!st || !en) { setErr(HM_FORMAT_ERR); return; }
    const e = spanErrOf(st, en); if (e) { setErr(e); return; }
    setBusy(true); setErr(null);
    const sb = createClient(); const bad: Record<string, string> = {}; let ok = 0;
    for (const p of picked) { const r = await putDraft(sb, cellOf(p.castId), st, en, p.why === "unavail" ? reason.trim() : null); if (r) bad[p.castId] = r; else ok += 1; }
    setBusy(false); setFails(bad);
    const left = Object.keys(bad);
    if (left.length === 0) onClose(); else { setSel(left); setErr(`${ok} 枠を下書きに入れました。${left.length} 人は入れられませんでした（下の訳を見て、直してからもう一度押せます）`); }
    if (ok > 0) await onDone(ok);
  }

  return (
    <Modal onClose={() => { if (!busy) onClose(); }} variant="dialog" maxWidth={440} opaque>
      <div style={{ padding: 18 }} data-day-draft-win={date}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ fontSize: 18, fontWeight: 800, color: "var(--champ)", margin: 0 }}>キャストを追加　<span className="num" style={{ whiteSpace: "nowrap" }}>{planDayLabelOf(date)}</span></h3>
          <button type="button" disabled={busy} onClick={onClose} style={{ ...t.btnGhost, minHeight: 44, fontSize: 14, fontWeight: 700, whiteSpace: "nowrap" }} data-day-draft-back="1">戻る</button>
        </div>
        <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "10px 0 8px" }}>追加する人を選択（複数可）</p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="キャスト名で検索" aria-label="キャスト名で検索" style={{ ...t.input, width: "100%", minHeight: 44, fontSize: 16, marginBottom: 8 }} data-day-draft-search="1" />
        <div role="group" aria-label="追加する人" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8, maxHeight: "38vh", overflowY: "auto", marginBottom: 12 }}>
          {shown.map((p) => { const on = sel.includes(p.castId); return (
            <button key={p.castId} type="button" aria-pressed={on} disabled={busy} onClick={() => { setErr(null); setSel((o) => (o.includes(p.castId) ? o.filter((x) => x !== p.castId) : [...o, p.castId])); }} data-day-draft-pick={p.castId} data-day-draft-why={p.why ?? (p.wish ? "wish" : p.ask ? "ask" : "")}
              style={{ ...t.btnGhost, display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 8, textAlign: "left", minHeight: 56, padding: "6px 8px", color: "var(--ink)", lineHeight: 1.35, ...(on ? { border: "2px solid var(--primary)", background: "var(--primary-soft)" } : { border: "1px solid var(--line2)" }) }}>
              <CastAvatar name={p.name} url={photoUrls.get(p.castId)} variant="flat" />
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontSize: 16, fontWeight: 800, overflowWrap: "anywhere" }}>{p.name}</span>
                {p.wish && <span className="num" style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--primary-hover)" }}>希望 {planTimeOf(p.wish.start, p.wish.end)}</span>}
                {p.why && <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--bad)" }}>{p.why === "off" ? "休み希望" : p.why === "ng" ? "不可の曜日" : "出勤不可"}</span>}
                {!p.why && !p.wish && p.ask && <span style={{ ...TAG_BASE, ...CELL_TAG.w, padding: "0 4px" }}>相談</span>}
                {fails[p.castId] && <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--bad)" }} data-day-draft-fail={p.castId}>{fails[p.castId]}</span>}
              </span>
            </button>
          ); })}
          {shown.length === 0 && <p style={{ gridColumn: "1 / -1", fontSize: 16, fontWeight: 600, color: "var(--ink)", margin: 0 }}>{picks.length === 0 ? "追加できるキャストがいません（全員この日に入っています）。" : "該当するキャストがいません。"}</p>}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input value={time.start} onChange={(e) => { setTouched({ start: e.target.value, end: time.end }); setErr(null); }} aria-label="開始" inputMode="numeric" style={TIME_IN} data-day-draft-start="1" />
          <span style={{ fontSize: 16 }}>〜</span>
          <input value={time.end} onChange={(e) => { setTouched({ start: time.start, end: e.target.value }); setErr(null); }} aria-label="終了" inputMode="numeric" style={TIME_IN} data-day-draft-end="1" />
        </div>
        <p className="num" style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "8px 0 12px", lineHeight: 1.6 }}>{nextDayNoteOf(normalizeHHMM(time.end)) ?? "26:00 は翌日の午前 2 時です。"}{picked.length > 1 ? `選んだ ${picked.length} 人が同じ時刻で入ります。` : ""}</p>
        {warn && <p style={{ fontSize: 14, fontWeight: 700, color: "var(--bad)", margin: "0 0 12px", lineHeight: 1.6 }} role="status" data-day-draft-warn="1">{warn}</p>}
        {needReason && (
          <label style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--bad)", margin: "0 0 12px" }}>出勤不可の日に入れる理由（必須）
            <input value={reason} onChange={(e) => setReason(e.target.value)} style={{ ...t.input, width: "100%", minHeight: 44, fontSize: 16, marginTop: 4 }} data-day-draft-reason="1" /></label>
        )}
        {err && <div style={{ margin: "0 0 12px" }} data-day-draft-err="1"><Message kind="error">{err}</Message></div>}
        <button type="button" disabled={busy || !ready} onClick={() => void save()} style={{ ...t.btnPrimary56, minHeight: 48, opacity: ready ? 1 : 0.45 }} data-day-draft-run="1">{busy ? "処理中…" : dayAddButtonOf(picked.length)}</button>
      </div>
    </Modal>
  );
}
