"use client";

// ★夜間便 N6（便 S-1／S-2・裁定287-1・2026-09-18）: スタッフの配置フォーム＝枠の選択（chips・select 不使用＝裁定259）→ 時刻は枠から写す →
//   必要なら開始・終了を調整（＝propose の後に staff_shift_override を続けて呼ぶ・呼ぶかどうかは親）→「配置」（実行＝青塗り・裁定239）。
//   日付起点（staff-place-day）と人起点（staff-place-by-staff）で共用。RPC は持たない（親の onPlace に渡す）。
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import { useState } from "react";
import * as t from "@/lib/nox/ui/theme";
import { hm2min, min2hm } from "@/lib/nox/shift-time";
import { fmtEnd30 } from "../master/staff-shift-panel";
import type { Pattern } from "./staff-shift-board";
import { STAFF_AVAIL_ASK_TEXT, STAFF_SHIFT_OVERLAP_NOTE, baseTimeDiffersOf, defaultPatternFor, nextOf30h, staffAvailConfirmTextOf, staffAvailNgTextOf, staffBaseTimeLabelOf, staffShiftOverlapsOf, type StaffAvailJudge } from "@/lib/nox/shift/staff-place"; // ★M-118・★273-b

export type PlaceArgs = { patternId: string; startHm: string; endHm: string };
const btnDark: React.CSSProperties = { ...t.btnGold, ...t.btnSm };
const input: React.CSSProperties = { ...t.input, width: "auto", padding: "6px 8px", fontSize: 12.5 };

export default function StaffPlaceForm({ staffName, patterns, wishPatternIds, placedPatternIds, placedTimes = [], disabled = false, busy = false, onPlace, avail = null }: {
  /** 選択中のスタッフ名（見出し用） */
  staffName: string;
  /** その日に有効な枠（effectivePatterns 済み） */
  patterns: Pattern[];
  /** その人のその日の ◯ 希望の枠 id（既定の枠に使う・バッジ） */
  wishPatternIds: string[];
  /** その人がその日に配置済みの枠 id（同じ枠は再配置できない） */
  placedPatternIds: string[];
  /** ★273-b（束 H-2・12/01）: その人がその日に配置済みのシフトの時刻（重なりの 1 行の知らせに使う・止めない）。渡さない窓（人起点）は知らせない */
  placedTimes?: { start_hm: string; end_hm: string }[];
  disabled?: boolean;
  busy?: boolean;
  onPlace: (args: PlaceArgs) => void | Promise<void>;
  /** ★M-118: 基本の働き方の判定（不可＝赤文＋1 回だけ確認・相談＝1 行・基本時間が枠と違えば差し替えボタン・null＝判定なし） */
  avail?: StaffAvailJudge | null;
}) {
  const [ngConfirmed, setNgConfirmed] = useState(false); // ★M-118 ①: 不可の確認は 1 回だけ
  const [patternId, setPatternId] = useState<string | null>(() => defaultPatternFor(patterns.map((p) => p.id), wishPatternIds));
  const pat = patterns.find((p) => p.id === patternId) ?? null;
  const [start, setStart] = useState(pat?.start_hm ?? "18:00");
  const [endBase, setEndBase] = useState(() => { const m = pat ? hm2min(pat.end_hm) : 1380; return min2hm(m >= 1440 ? m - 1440 : m); });
  const [next, setNext] = useState(() => (pat ? hm2min(pat.end_hm) >= 1440 : false));
  const pickPattern = (p: Pattern) => {
    setPatternId(p.id); setStart(p.start_hm);
    const m = hm2min(p.end_hm); setNext(m >= 1440); setEndBase(min2hm(m >= 1440 ? m - 1440 : m));
  };
  const endMin = hm2min(endBase) + (next ? 1440 : 0);
  const endHm = min2hm(endMin);
  const invalid = endMin <= hm2min(start);
  const adjusted = !!pat && (start !== pat.start_hm || endHm !== pat.end_hm);
  const already = !!patternId && placedPatternIds.includes(patternId);
  const overlaps = !already && !invalid && staffShiftOverlapsOf(start, endHm, placedTimes); // ★273-b: 止めずに 1 行で知らせる（裁定565-1 の 273-3＝重なった時間も足す）

  return (
    <div>
      <b style={{ fontSize: 13 }}><span style={{ color: "var(--champ)" }}>{staffName}</span> を配置</b>
      {patterns.length === 0 && <p style={{ fontSize: 12, color: "var(--sub)", margin: "6px 0 0" }}>この日に有効な枠がありません（マスタ ▸ スタッフの勤務パターンで枠を作ってください）。</p>}
      {avail?.avail === "ng" && <p style={{ fontSize: 12, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }} data-staff-avail-note="ng">{staffAvailNgTextOf(avail.dowJa)}</p>}{/* ★M-118 ① */}
      {avail?.avail === "ask" && <p style={{ fontSize: 12, color: "var(--gold2)", fontWeight: 700, margin: "6px 0 0" }} data-staff-avail-note="ask">{STAFF_AVAIL_ASK_TEXT}</p>}{/* ★M-118 ② */}
      {patterns.length > 0 && (
        <>
          <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "6px 0 4px" }}>枠を選ぶ（時刻は枠から写します）</p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {patterns.map((p) => {
              const sel = p.id === patternId;
              const wished = wishPatternIds.includes(p.id);
              return (
                <button key={p.id} type="button" aria-pressed={sel} disabled={disabled || busy} onClick={() => pickPattern(p)}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 10px", borderRadius: 10, cursor: "pointer", fontFamily: "inherit", fontSize: 12.5,
                    background: sel ? "var(--goldface2)" : "var(--card2)", border: sel ? "1px solid var(--gold)" : "1px solid var(--line)", color: sel ? "var(--champ)" : "var(--ink)",
                  }}>
                  <b>{p.name}</b>
                  <span className="num" style={{ color: "var(--sub)" }}>{hmLabelOf(p.start_hm)}〜{fmtEnd30(p.end_hm)}</span>
                  {wished && <span className="nox-stpill" style={{ color: "var(--blue)" }}>希望</span>}
                  {placedPatternIds.includes(p.id) && <span className="nox-stpill ok">配置済み</span>}
                </button>
              );
            })}
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 10 }}>
            <span style={t.fieldLabel}>開始</span>
            <TimeInput value={start} onChange={(v) => { setStart(v); setNext(nextOf30h(v, endBase)); }} maxHour={23} disabled={disabled || busy} ariaLabel="開始" width={112} />
            <span style={t.fieldLabel}>終了</span>
            <TimeInput value={endBase} onChange={(v) => { setEndBase(v); setNext(nextOf30h(start, v)); }} maxHour={23} disabled={disabled || busy} ariaLabel="終了" width={112} />{/* ★X2-3: 翌日は自動判定 */}
            <label style={{ fontSize: 12.5, display: "flex", gap: 4, alignItems: "center", cursor: "pointer" }}>
              <input type="checkbox" checked={next} disabled={disabled || busy} onChange={(e) => setNext(e.target.checked)} />翌日
            </label>
            {avail && baseTimeDiffersOf(avail, start, endHm) && (/* ★M-118 ③: 本人の基本時間（availability の from／to）が枠と違えば 1 クリックで差し替え */
              <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={disabled || busy} data-staff-base-time="1"
                onClick={() => { const s = avail.baseStart!, e = avail.baseEnd!; setStart(s); const m = hm2min(e); setNext(m >= 1440 || nextOf30h(s, min2hm(m >= 1440 ? m - 1440 : m))); setEndBase(min2hm(m >= 1440 ? m - 1440 : m)); }}>
                {staffBaseTimeLabelOf(avail.baseStart!, avail.baseEnd!)}
              </button>
            )}
          </div>
          <p style={{ fontSize: 11, color: adjusted ? "var(--gold2)" : "var(--v2-muted)", margin: "6px 0 0" }}>
            {invalid ? "終了は開始より後にしてください（日跨ぎは「翌日」をオン）"
              : adjusted ? `枠の時刻（${pat!.start_hm}〜${fmtEnd30(pat!.end_hm)}）と違うため、配置後に例外として上書きします（監査に残ります）`
              : "枠の時刻のまま配置します（配置後の変更は「時刻を上書き」）"}
          </p>
          {already && <p style={{ fontSize: 11, color: "var(--bad)", margin: "6px 0 0" }}>この枠にはすでに配置済みです（別の枠を選ぶか、配置済みの行を取り消してください）。</p>}
          {overlaps && <p style={{ fontSize: 11, color: "var(--bad)", fontWeight: 700, margin: "6px 0 0" }} data-staff-shift-overlap="1">{STAFF_SHIFT_OVERLAP_NOTE}</p>}{/* ★273-b・★12/01 写し：警告は赤（金は見出しと飾りだけ） */}
          <div className="nox-actions" style={{ marginTop: 10 }}>
            <button type="button" style={btnDark} disabled={disabled || busy || !patternId || invalid || already}
              onClick={() => {
                if (!patternId) return;
                if (avail?.avail === "ng" && !ngConfirmed) { if (!window.confirm(staffAvailConfirmTextOf(staffName, avail.dowJa))) return; setNgConfirmed(true); } // ★M-118 ①: 不可は 1 回だけ確認（2 回目からは出さない）
                void onPlace({ patternId, startHm: start, endHm });
              }} data-staff-place-go="1">
              {busy ? "配置中…" : "配置"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
