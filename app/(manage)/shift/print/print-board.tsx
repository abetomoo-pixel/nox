"use client";
// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: ○×の紙（A4 横・1 週 1 表・人×日）。帳票の扱い＝字を消さない・［？］を付けない（相談役 13:31 の決め）。
//   マス＝印（下・本・確・希・休）と時刻・○×を書く空の枠（下・本・希だけ）。下＝日ごとの「確＋下／要」・右＝週の日数。
//   画面では印刷の前に期間と「確定も載せる」「希望も載せる」を選ぶ（既定はどちらも載せる）。
import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import DatePicker from "@/components/ui/date-picker";
import * as t from "@/lib/nox/ui/theme";
import { bizDateOf, addDays } from "@/lib/nox/biz-date";
import { MARK_STEP_TITLE, markBoardHrefOf, markCastsOf, markItemsOf, markPrintHrefOf, markRangeFromSearch, weeksOf } from "@/lib/nox/shift/mark";
import { useMarkData } from "../mark-data";
import MarkGrid from "../mark-grid";

const md = (d: string) => { const [, m, dd] = d.split("-").map(Number); return `${m}/${dd}`; };

export default function PrintBoard({ storeId, storeName, cutoff, casts }: { storeId: string; storeName: string; cutoff: string; casts: { id: string; name: string }[] }) {
  const router = useRouter();
  const sp = useSearchParams();
  const q = new URLSearchParams(sp?.toString() ?? "");
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const range = markRangeFromSearch(q, bizToday.slice(0, 7), bizToday);
  const withFixed = q.get("fixed") !== "0";
  const withWishes = q.get("wish") !== "0";
  const { data, err } = useMarkData(storeId, range.from, range.to);
  const items = useMemo(() => (data ? markItemsOf(data.shifts, data.wishes, range.from, range.to, { withFixed, withWishes }) : []), [data, range.from, range.to, withFixed, withWishes]);
  const rows = useMemo(() => markCastsOf(casts, items), [casts, items]);
  const weeks = useMemo(() => weeksOf(range.from, range.to), [range.from, range.to]);
  const go = (from: string, to: string, f = withFixed, w = withWishes) => router.replace(markPrintHrefOf(from, to, f, w));
  const printedAt = new Date().toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div className="nox-printpage" data-shift-print="1">
      <style>{`@media print { @page { size: A4 landscape; margin: 0; } .nox-printpage .nox-print { padding: 0 !important; border-radius: 0 !important; } .nox-printpage .nox-print-page { padding: 9mm 10mm; box-sizing: border-box; } }`}</style>{/* ★便 11（17:47 の 3）: @page の余白 0＝ブラウザの頭と足（URL・題名・日時・頁）を出さない・表は中の余白で紙の端から離す */}
      <div className="nox-noprint" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 14 }}>
        <h1 style={{ fontSize: 20, margin: "0 12px 0 0" }}>シフトの紙（○×を書く）</h1>
        <span style={{ fontSize: 13, color: "var(--sub)" }}>期間</span>
        <DatePicker value={range.from} onChange={(v) => v && go(v, v > range.to ? v : range.to)} ariaLabel="期間の初め" width={150} />
        <span>〜</span>
        <DatePicker value={range.to} onChange={(v) => v && go(v < range.from ? v : range.from, v)} min={range.from} max={addDays(range.from, 62)} ariaLabel="期間の終わり" width={150} />
        <label style={{ fontSize: 13, display: "inline-flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={withFixed} onChange={(e) => go(range.from, range.to, e.target.checked, withWishes)} />確定も載せる</label>
        <label style={{ fontSize: 13, display: "inline-flex", gap: 4, alignItems: "center" }}><input type="checkbox" checked={withWishes} onChange={(e) => go(range.from, range.to, withFixed, e.target.checked)} />希望も載せる</label>
        <button type="button" onClick={() => window.print()} style={t.btnGold} data-shift-print-go="1">印刷する</button>
        <a href={markBoardHrefOf(range.from, range.to)} style={{ ...t.btnSecondary48, display: "inline-flex", alignItems: "center", justifyContent: "center", textDecoration: "none" }} data-print-to-mark="1">{MARK_STEP_TITLE}</a>
      </div>
      {err && <p className="nox-noprint" style={{ color: "var(--danger)" }}>読めませんでした（{err}）</p>}
      {data && rows.length === 0 && <p className="nox-noprint" style={{ color: "var(--sub)" }}>この期間に載せる物がありません。</p>}
      {data && rows.length > 0 && (
        <div className="nox-print" style={{ background: "#fff", color: "#000", padding: 12, borderRadius: 8 }}>
          <MarkGrid mode="print" printHead={(page, pages) => (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 12, fontWeight: 700, color: "#000", marginBottom: 8 }} data-print-head="1">
              <b style={{ fontSize: 14 }}>{storeName} シフト {md(range.from)}〜{md(range.to)}</b>
              <span>□ に ○ か × を書く ／ 印刷 {printedAt} ／ <span className="num" data-print-page="1">{page}／{pages}</span></span>
            </div>
          )} weeks={weeks} casts={rows} items={items} needs={data.needs} closedDows={data.closedDows} specials={data.specials} />
        </div>
      )}
    </div>
  );
}
