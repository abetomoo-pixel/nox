"use client";

// ★便 A M-67（2026-11-04・教訓133 追記）: 日付入力の共通部品＝押して選ぶカレンダー（月送り・営業日基準＝定休日は薄く・今日に印）。ネイティブの date は使わない。
//   見た目は時刻の部品（TimeInput＝.nox-time／.nox-time-btn／.nox-time-pop）と同じ殻＝新トークン 0。値は "YYYY-MM-DD"（空＝未入力）・min／max の外は押せない。
//   closedDows（0=日..6=土）を渡すと定休日を薄く「休」（押せるかは isDisabled で決める＝既定は押せる）。
import { jstToday } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { lockPageScroll } from "@/lib/nox/ui/page-lock";
import { timePopPlaceOf } from "@/lib/nox/time/hhmm-input";
import { daysInMonthOf } from "@/lib/nox/month"; // ★x13h(1-2): 末日は lib/nox/month

const DOW_JA = ["日", "月", "火", "水", "木", "金", "土"] as const;
const pad2 = (n: number) => String(n).padStart(2, "0");
const ymdOf = (y: number, m: number, d: number) => `${y}-${pad2(m)}-${pad2(d)}`;
/** 表示用 "11/8（土）" */
export function dateLabelOf(ymd: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd ?? "");
  if (!m) return "";
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return `${y}/${mo}/${d}（${DOW_JA[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()]}）`;
}

export default function DatePicker({ value, onChange, min, max, disabled, ariaLabel, placeholder = "日付を選ぶ", width, closedDows, isDisabled, todayYmd, testId, labelText, clearable, yearSelect }: {
  /** "YYYY-MM-DD"・空＝未入力 */
  value: string; onChange: (v: string) => void;
  min?: string | null; max?: string | null;
  disabled?: boolean; ariaLabel?: string; placeholder?: string; width?: number | string;
  /** 定休日の曜日（薄く「休」） */
  closedDows?: ReadonlySet<number> | readonly number[];
  /** 押せない日（min／max に加えて） */
  isDisabled?: (ymd: string) => boolean;
  /** 「今日」の印（営業日の今日を渡す） */
  todayYmd?: string | null;
  testId?: string;
  /** ★便 5: ボタンの字を替える（会計履歴＝「12/21（月）」や期間）。渡さなければ今のまま */
  labelText?: string;
  /** ★日付の欄の便（12/26）: 任意の欄だけ＝カレンダーの下に［日付を消す］（空にして "" を返す） */
  clearable?: boolean;
  /** ★日付の欄の便（12/26）: 誕生日・生年月日の欄だけ＝上に年の選び（前は 1 か月ずつしか送れなかった）。空の時は 20 年前から開く */
  yearSelect?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const base = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : (todayYmd ?? jstToday());
  const [ym, setYm] = useState<[number, number]>([Number(base.slice(0, 4)) - (yearSelect && !value ? 20 : 0), Number(base.slice(5, 7))]);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  // ★便 8（相談役 12/17 09:58・時刻の小窓と同じ形）: 小窓は一番近い .nox-dark の直下へ portal＝画面に固定（.nox-time-pop.is-fixed）。
  //   置き場は timePopPlaceOf（高さつき）＝上下どちらでも画面の中（上下 8px）に収める・開いている間は lockPageScroll で後ろを止める（Modal の止めと重なっても数で戻る）。
  //   前の「はみ出した分だけ親（モーダルの card）を送る」直し（2026-11-29 束 D）は、画面に固定したので要らなくなった＝外した。
  useEffect(() => {
    if (!open) return;
    const unlock = lockPageScroll();
    return unlock;
  }, [open]);
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = box.current?.getBoundingClientRect(); if (!r) return;
      const h = pop.current?.offsetHeight || 0; const below = window.innerHeight - r.bottom, above = r.top;
      setPos(timePopPlaceOf(r, pop.current?.offsetWidth ?? 340, window.innerWidth, window.innerHeight, below < h + 12 && above > below, h || undefined));
    };
    place();
    const onScroll = (e: Event) => { if (pop.current && e.target instanceof Node && pop.current.contains(e.target)) return; place(); };
    window.addEventListener("scroll", onScroll, true); window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", place); };
  }, [open, host, ym]);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { const tg = e.target as Node; if (box.current && !box.current.contains(tg) && !(pop.current && pop.current.contains(tg))) setOpen(false); }; // ★便 8: portal の中を押して閉じない
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }; // ★便 9 b（Agoora 12/17）: 小窓の Esc で窓まで閉じない（窓・下の窓・メニューは window で聞く＝document で止める）
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  const closed = new Set(closedDows ?? []);
  const [y, m] = ym;
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const dim = daysInMonthOf(`${y}-${String(m).padStart(2, "0")}`); // ★x13h(1-2): 末日は lib/nox/month に寄せる
  const move = (d: number) => { const n = new Date(Date.UTC(y, m - 1 + d, 1)); setYm([n.getUTCFullYear(), n.getUTCMonth() + 1]); };
  const can = (ymd: string) => !(min && ymd < min) && !(max && ymd > max) && !(isDisabled?.(ymd));
  const pick = (ymd: string) => { if (!can(ymd)) return; onChange(ymd); setOpen(false); };
  const cell: CSSProperties = { minHeight: 44, minWidth: 0, padding: 0, border: 0, borderRadius: 6, background: "transparent", color: "var(--ink)", font: "inherit", fontSize: 16, cursor: "pointer" }; // ★日付の欄の便（12/26）: 押せる高さ 44・字 16
  const thisY = Number((todayYmd ?? jstToday()).slice(0, 4));
  const years = yearSelect ? Array.from({ length: Math.max(thisY, y) - Math.min(thisY - 100, y) + 1 }, (_, i) => Math.max(thisY, y) - i) : [];
  return (
    <span ref={box} className="nox-time" style={{ width, minWidth: !value && width == null ? 164 : undefined /* ★日付の欄の便: 空の時も選んだ後と同じ幅 */ }} data-date-picker={testId ?? "1"}>
      <button type="button" className="nox-time-btn num" disabled={disabled} aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} data-empty={value ? undefined : "1"}
        onClick={() => { setHost((box.current?.closest(".nox-dark") as HTMLElement | null) ?? document.body); setOpen((o) => !o); if (/^\d{4}-\d{2}-\d{2}$/.test(value)) setYm([Number(value.slice(0, 4)), Number(value.slice(5, 7))]); }}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M3 10h18M8 3v4M16 3v4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <span>{labelText ?? (value ? dateLabelOf(value) : placeholder)}</span>
      </button>
      {open && host && createPortal(
        <span ref={pop} className="nox-time-pop is-fixed" role="dialog" aria-label={`${ariaLabel ?? "日付"}を選ぶ`} data-date-pop="1" style={{ width: 340, boxSizing: "border-box", maxHeight: "calc(100vh - 16px)", overflowY: "auto", ...(pos ? { left: pos.left, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" } : { visibility: "hidden" }) }}>
          <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
            <button type="button" style={{ ...cell, minWidth: 44 }} aria-label="前の月" onClick={() => move(-1)}>‹</button>
            {yearSelect ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <select className="num" value={y} aria-label="年" data-date-year="1" onChange={(e) => setYm([Number(e.target.value), m])}
                  style={{ minHeight: 44, padding: "0 8px", background: "var(--bg)", color: "var(--ink)", border: "1px solid var(--line2)", borderRadius: 10, font: "inherit", fontSize: 16 }}>
                  {years.map((v) => <option key={v} value={v}>{v}年</option>)}
                </select>
                <b className="num" style={{ fontSize: 16 }}>{m}月</b>
              </span>
            ) : <b className="num" style={{ fontSize: 16 }}>{y}年{m}月</b>}
            <button type="button" style={{ ...cell, minWidth: 44 }} aria-label="次の月" onClick={() => move(1)}>›</button>
          </span>
          <span style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 2 }}>
            {DOW_JA.map((d, i) => <span key={d} style={{ textAlign: "center", fontSize: 14, color: i === 0 ? "var(--bad)" : i === 6 ? "var(--champ)" : "var(--sub)" }}>{d}</span>)}
            {Array.from({ length: first }, (_, i) => <span key={`p${i}`} />)}
            {Array.from({ length: dim }, (_, i) => {
              const ymd = ymdOf(y, m, i + 1); const dow = (first + i) % 7; const ok = can(ymd); const isCur = ymd === value; const isToday = ymd === todayYmd; const hol = closed.has(dow);
              return (
                <button key={ymd} type="button" className="num" disabled={!ok} data-date-cell={ymd} onClick={() => pick(ymd)}
                  style={{ ...cell, opacity: ok ? (hol ? 0.55 : 1) : 0.3, cursor: ok ? "pointer" : "default", background: isCur ? "var(--primary-fill)" : "transparent", color: isCur ? "#fff" : undefined, fontWeight: isCur || isToday ? 800 : undefined, outline: isToday && !isCur ? "1px solid var(--primary)" : undefined, outlineOffset: -1 }}
                  title={hol ? "定休日" : undefined}>{i + 1}{hol && <span style={{ display: "block", fontSize: 14, lineHeight: 1 }}>休</span>}</button>
              );
            })}
          </span>
          {clearable && value && <button type="button" data-date-clear="1" onClick={() => { onChange(""); setOpen(false); }}
            style={{ ...cell, width: "100%", border: "1px solid var(--line2)", borderRadius: 10, color: "var(--primary)", fontWeight: 700 }}>日付を消す</button>}
        </span>,
        host,
      )}
    </span>
  );
}
