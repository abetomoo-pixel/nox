"use client";
// ★便 6（見本 v4 S2/参考_便6_1222）: 日報・月報・分析で同じ形を使う小さい部品（切り替え・行・棒・畳み）。見た目は globals.css の .nox-rp。
import Link from "next/link";
import type { ReactNode } from "react";

export type RpTab = "day" | "month" | "ar" | "ana";
const LABEL: Record<RpTab, string> = { day: "日報", month: "月報", ar: "売掛", ana: "分析" };
const HREF: Record<RpTab, string> = { day: "/report", month: "/report?tab=month", ar: "/report?tab=ar", ana: "/analytics" };

/** 上の切り替え（日報｜月報｜売掛｜分析）。onPick のある画面ではその場で替え、別の画面へはリンク */
export function RpSwitch({ tabs, cur, onPick, right }: { tabs: readonly RpTab[]; cur: RpTab; onPick?: (k: RpTab) => void; right?: ReactNode }) {
  return (
    <nav className="rp-switch nox-noprint" aria-label="日報・月報・分析の切り替え" data-rp-switch={cur}>
      {tabs.map((k) => (k === cur ? <strong key={k} aria-current="page">{LABEL[k]}</strong>
        : onPick && k !== "ana" ? <button key={k} type="button" onClick={() => onPick(k)}>{LABEL[k]}</button>
        : <Link key={k} href={HREF[k]}>{LABEL[k]}</Link>))}
      {right && <span className="push">{right}</span>}
    </nav>
  );
}

export function RpSec({ title, note, children, k, id }: { title: ReactNode; note?: ReactNode; children: ReactNode; k?: string; id?: string }) {
  return <section className="rp-sec" id={id} data-rp-sec={k}><h2>{title}{note && <small>{note}</small>}</h2>{children}</section>;
}
/** 1 行＝左に名前・右に数 */
export function RpLine({ l, sub, v, tone, k }: { l: ReactNode; sub?: ReactNode; v: ReactNode; tone?: "bad" | "ok" | "gold"; k?: string }) {
  return <div className="rp-line" data-rp-line={k}><span>{l}{sub && <small>{sub}</small>}</span><b className={`num${tone ? ` ${tone}` : ""}`}>{v}</b></div>;
}
/** 名前・額・割合と青い棒 */
export function RpMeter({ l, v, pct, bar }: { l: ReactNode; v: ReactNode; pct: number | null; bar?: number }) {
  return (
    <div className="rp-meter"><div><span>{l}</span><b className="num">{v}{pct !== null && <small>{pct.toFixed(1)}%</small>}</b></div>
      <div className="track"><i style={{ width: `${Math.max(0, Math.min(100, bar ?? pct ?? 0))}%` }} /></div></div>
  );
}
export function RpFold({ title, right, open, k, children }: { title: ReactNode; right?: ReactNode; open?: boolean; k?: string; children: ReactNode }) {
  return <details className="rp-fold" open={open} data-rp-fold={k}><summary><span>{title}</span>{right}</summary><div className="body">{children}</div></details>;
}
