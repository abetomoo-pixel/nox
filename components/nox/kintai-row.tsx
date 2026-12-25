"use client";

// ★便 SH-UI-c C-2（2026-10-22）: 勤怠表（②）の 1 行＝店長側（attendance-board・修正者あり）と /mine（本人・修正者なし・金額なし）で同じ部品。
// ★便 SH-UI-c2 C2-1〜C2-4（2026-10-23）: 日付の遷移（→今日タブ）を撤去＝日付を押すとその行が編集で開く（onEdit・店長側だけ）。
//   日別の算定給与の列（時給分｜バック（内訳はホバー／折りたたみ）｜罰金・減額｜日計）＝r.pay（kintai-sheet が付ける・/mine も同じ）。
//   取消済み＝「取消済み」の印（薄く）。390px＝日付・出／退・日計の 3 列（.opt は隠す）＋行を押して残りを開く（globals.css .nox-kintai）。
import { useState } from "react";
import * as t from "@/lib/nox/ui/theme";
import { BASIS_MARK, correctionTextOf, flagsTextOf, kintaiOutCellOf, shiftCellOf, type AttendanceDayRow } from "@/lib/nox/payroll/attendance-sheet"; // ★273-a: shiftCellOf＝同じ日の確定シフトを全部
import { backsDetailTextOf, yenCellOf } from "@/lib/nox/payroll/daily-pay";
import { punchHmLabelOf } from "@/lib/nox/time/hhmm";
import { useStoreHours } from "@/components/ui/store-hours-context";
import { roundedCellOf } from "@/lib/nox/punch/day-window"; // ★0213
import { hoursMinutesJaOf } from "@/lib/nox/mine/attendance-month"; // ★2026-11-13（相談役【3】b）: 時間は「◯ 時間 ◯ 分」
import { BREAK_NOT_COUNTED_NOTE, breakDayViewOfAdj, breakDaySummaryOf, breakSpanTextOf, type BreakDayView } from "@/lib/nox/punch/break-view"; // ★起票170（便 M の M2-8）: 休憩の合計と時刻（開くと 1 回ずつ）

export const KINTAI_HEADS = ["日付", "確定シフト", "出", "退", "店の修正", "遅刻・当欠・早退", "実働", "送り", "備考"] as const;
export const KINTAI_PAY_HEADS = ["時給分", "バック", "罰金・減額", "控除", "日計"] as const; // ★0195（裁定447 ③）: 「控除」列＝その日に引いた日ごとの控除
/** 390px で隠す列（.opt）＝確定シフト・店の修正・区分・実働・送り・備考と、日計以外の金額列 */
const OPT = new Set([1, 4, 5, 6, 7, 8]);

export function KintaiHead({ withPay = false, wageOnly = false }: { withPay?: boolean; /** ★便 A M-68: スタッフ＝「時給分」の 1 列だけ（キャストの金額列と同じ位置・右寄せ） */ wageOnly?: boolean }) {
  return (
    <thead><tr>
      {KINTAI_HEADS.map((h, i) => <th key={h} className={OPT.has(i) ? "opt" : undefined} style={{ ...t.th, textAlign: i === 6 ? "right" : "left" }}>{h}</th>)}
      {withPay && KINTAI_PAY_HEADS.map((h, i) => <th key={h} className={i === KINTAI_PAY_HEADS.length - 1 ? "pay" : "opt pay"} style={{ ...t.th, textAlign: "right" }} data-kintai-pay-head={h}>{h}</th>)}
      {!withPay && wageOnly && <th className="pay" style={{ ...t.th, textAlign: "right" }} data-kintai-pay-head="時給分">時給分</th>}
    </tr></thead>
  );
}

export default function KintaiRow({ r, withBy, onEdit, withPay = r.pay !== undefined, onFix, onConfirmShift, wageCell, breakDay, cutoffHm, marks }: { /** ★0367: スマホの打刻の印（範囲外・予定外）＝スタッフの勤怠だけ渡す */ marks?: readonly string[]; r: AttendanceDayRow; castId?: string; storeId?: string; withBy: boolean; link?: boolean; onEdit?: ((r: AttendanceDayRow) => void) | null; withPay?: boolean;
  /** ★言葉の便の直し 4: 営業日の切り替え（打刻の時刻が過ぎたら「翌 07:00」）。渡さなければ今見ている店の値 */
  cutoffHm?: string | null;
  /** ★起票170: その日の休憩（勤怠の表の breakDays）。渡されなければ行の adj.breaks から作る（休憩を時間から引く店だけ） */
  breakDay?: BreakDayView | null;
  /** ★便 A M-68: スタッフの「時給分」＝時給 × その日の実働（時給制だけ・月給／日給と勤務中は null＝「—」）。undefined＝列を出さない */
  wageCell?: number | null;
  /** ★便 M-14 ①: 退勤／出勤記録なしを押すと時刻修正（今日タブと同じ部品）。null＝押せない（/mine・確定済みの月） */
  onFix?: ((r: AttendanceDayRow, kind: "in" | "out") => void) | null;
  /** ★便 M-14 ②: シフト無し出勤を「シフトとして確定」。null＝押せない */
  onConfirmShift?: ((r: AttendanceDayRow) => void) | null }) {
  const [open, setOpen] = useState(false);
  const sh = useStoreHours(); const cut = cutoffHm ?? sh.cutoff;
  const pHm = (hm: string | null | undefined): string => (hm ? punchHmLabelOf(hm, cut) : "—"); // ★言葉の便の直し 4: 打刻の時刻（シフトの予定は 26:00 の形のまま）
  const flags = flagsTextOf(r);
  const hoursTxt = r.hours > 0 ? `${r.hours}h` : r.attended && !r.future ? "0h" : "—"; // ★門 17（484・9-4）: 出勤した日に数える日（退勤なし・休憩だけ）は実働 0h（「—」にしない）
  const day = r.bizDate.slice(5).replace("-", "/");
  const editable = !!onEdit && !r.cancelled;
  const dateCell = editable
    ? <button type="button" className="nox-link num" data-kintai-date={r.bizDate} data-kintai-edit="1" onClick={(e) => { e.stopPropagation(); onEdit!(r); }} title="この日を編集">{day}</button>
    : <span className="num" data-kintai-date={r.bizDate}>{day}</span>;
  const p = r.pay ?? null;
  const dim: React.CSSProperties = r.cancelled ? { opacity: 0.75 } : {}; // ★M-139: 取消の行も文字は AA
  const bv = breakDay ?? breakDayViewOfAdj(r); // ★起票170
  return (
    <>
      <tr data-kintai-day={r.bizDate} data-missing-out={r.missingOut ? "1" : undefined} data-cancelled={r.cancelled ? "1" : undefined} style={{ cursor: "pointer", ...dim }} onClick={() => setOpen((v) => !v)}>
        <td style={t.td}>{dateCell}{r.cancelled && <span className="nox-stpill" style={{ marginLeft: 6 }} data-kintai-cancelled="1">取消済み</span>}</td>
        <td className="opt num" style={t.td}>{(shiftCellOf(r) || "—")}</td>
        <td className="num" style={t.td}>{r.missingIn ? (onFix
            ? <button type="button" className="nox-link" style={{ color: "var(--bad)", fontWeight: 700 }} data-kintai-fix="in" onClick={(e) => { e.stopPropagation(); onFix(r, "in"); }} title="出勤の時刻を入れる">出勤記録なし</button>
            : <span style={{ color: "var(--bad)", fontWeight: 700 }}>出勤記録なし</span>) : (r.adj?.inRoundedHm && r.inHm ? <span data-kintai-rounded-in={r.adj.inRoundedHm}>{roundedCellOf(r.inHm, r.adj.inRoundedHm, pHm)}</span> : pHm(r.inHm))}{/* ★0213: 丸めた日は「20:07→20:15」 */}{r.inHm && !r.shift && !r.cancelled && (/* ★便 M-10（確定 ⑧）→★便 M-14 ②: シフト無し出勤＝「シフトとして確定」（採用・確定のシフトを作って時給分を付ける） */
          <span style={{ display: "block", fontSize: 10.5, fontWeight: 700, color: "var(--gold2)" }} data-kintai-no-shift={r.bizDate}>シフト無し出勤{onConfirmShift && <button type="button" className="nox-link" style={{ marginLeft: 4, fontSize: 10.5 }} onClick={(e) => { e.stopPropagation(); onConfirmShift(r); }} data-kintai-no-shift-confirm={r.bizDate}>シフトとして確定</button>}</span>
        )}</td>
        {(() => { const oc = kintaiOutCellOf(r, pHm); return (
        <td className="num" style={{ ...t.td, color: oc.kind === "missing" ? "var(--bad)" : oc.kind === "working" ? "var(--gold2)" : undefined, fontWeight: oc.kind === "plain" ? undefined : 700 }} data-kintai-out-kind={oc.kind}>
          {oc.kind === "missing" && onFix
            ? <button type="button" className="nox-link" style={{ color: "var(--bad)", fontWeight: 700 }} data-kintai-fix="out" onClick={(e) => { e.stopPropagation(); onFix(r, "out"); }} title="退勤の時刻を入れる">退勤記録なし</button>
            : oc.kind === "plain" && r.adj?.outRoundedHm && r.outHm ? <span data-kintai-rounded-out={r.adj.outRoundedHm}>{roundedCellOf(r.outHm, r.adj.outRoundedHm, pHm)}</span> : oc.text}{/* ★0213 */}
        </td>); })()}
        <td className="opt" style={t.td}>{r.corrections.length > 0 ? (
          <details onClick={(e) => e.stopPropagation()} data-kintai-corr="1"><summary style={{ cursor: "pointer", color: "var(--champ)" }}>修正 {r.corrections.length} 件</summary>
            <ul style={{ margin: "4px 0 0", paddingLeft: 16, fontSize: 11.5 }}>{r.corrections.map((c, i) => <li key={i}>{correctionTextOf(c, withBy)}</li>)}</ul>
          </details>) : "—"}</td>
        <td className="opt" style={{ ...t.td, color: r.absent || r.late ? "var(--gold2)" : undefined }}>{flags || (marks?.length ? "" : "—")}{marks?.map((mk) => <span key={mk} className="nox-stpill warn" style={{ marginLeft: flags ? 6 : 0, marginRight: 4 }} data-punch-mark={mk}>{mk}</span>)}</td>
        <td className="opt num" style={{ ...t.td, textAlign: "right", whiteSpace: "nowrap" }}>{hoursTxt}{bv && (/* ★0214 → ★起票170（便 M の M2-8）: 休憩の合計（開くと 1 回ずつの時刻）・閉じていない休憩の扱い・店長は「休憩を直す」 */
          <details onClick={(e) => e.stopPropagation()} style={{ display: "block", fontSize: 10.5, whiteSpace: "normal", minWidth: 120, color: bv.open === "none" ? "var(--sub)" : bv.open === "on_break" ? "var(--gold2)" : "var(--bad)" }} data-kintai-break={bv.totalMin} data-kintai-break-open={bv.open}>
            <summary style={{ cursor: "pointer" }}>{breakDaySummaryOf(bv, cut)}</summary>
            <ul style={{ margin: "2px 0 0", paddingLeft: 14, textAlign: "left", color: "var(--sub)" }}>{bv.spans.map((s, i) => <li key={i} data-kintai-break-span={i}>{breakSpanTextOf(s, cut)}</li>)}</ul>
            {!bv.counted && <span style={{ display: "block", textAlign: "left", color: "var(--ink)" }} data-kintai-break-not-counted="1">{BREAK_NOT_COUNTED_NOTE}</span>}
            {onEdit && !r.cancelled && r.inHm && <button type="button" className="nox-link" style={{ fontSize: 10.5 }} onClick={(e) => { e.stopPropagation(); onEdit(r); }} data-kintai-break-edit={r.bizDate}>休憩を直す</button>}
          </details>
        )}{r.hours > 0 && <span style={{ fontSize: 10.5, color: "var(--ink)", marginLeft: 4, whiteSpace: "nowrap" }} data-kintai-basis={r.basis}>{BASIS_MARK[r.basis]}</span>}</td>{/* ★便 A M-68: 「実打刻」の 3 文字はスマホ幅でも 1 行 */}
        <td className="opt" style={t.td}>{r.okuri.n > 0 ? `${r.okuri.n}${r.okuri.modes.length ? `（${r.okuri.modes.join("・")}）` : ""}` : "—"}</td>
        <td className="opt" style={{ ...t.td, fontSize: 12 }}>{r.note || "—"}</td>
        {withPay && (<>
          <td className="opt pay num" style={{ ...t.td, textAlign: "right" }} data-kintai-wage={p?.wage ?? 0}>{p ? yenCellOf(p.wage) : "—"}</td>
          <td className="opt pay num" style={{ ...t.td, textAlign: "right" }} data-kintai-backs={p?.backs.total ?? 0} title={p ? backsDetailTextOf(p.backs) : undefined}>{p ? yenCellOf(p.backs.total) : "—"}</td>
          <td className="opt pay num" style={{ ...t.td, textAlign: "right", color: p && p.fine > 0 ? "var(--bad)" : undefined }} data-kintai-fine={p?.fine ?? 0} title={p?.fineNotes.join("・") || undefined}>{p ? yenCellOf(p.fine, { neg: true }) : "—"}</td>
          <td className="opt pay num" style={{ ...t.td, textAlign: "right", color: p && p.ded > 0 ? "var(--bad)" : undefined }} data-kintai-ded={p?.ded ?? 0} title={p?.dedNotes.join("・") || undefined}>{p ? yenCellOf(p.ded, { neg: true }) : "—"}</td>{/* ★0195: 控除（日ごと） */}
          <td className="pay num" style={{ ...t.td, textAlign: "right", fontWeight: 700 }} data-kintai-total={p?.total ?? 0}>{p ? yenCellOf(p.total) : "—"}</td>
        </>)}
        {!withPay && wageCell !== undefined && <td className="pay num" style={{ ...t.td, textAlign: "right", fontWeight: 700 }} data-kintai-wage={wageCell ?? ""}>{wageCell === null || r.working ? "—" : yenCellOf(wageCell)}</td>}{/* ★便 A M-68 */}
      </tr>
      {open && (
        <tr className="nox-kintai-more" data-kintai-more={r.bizDate}><td colSpan={9 + (withPay ? KINTAI_PAY_HEADS.length : 0)} style={{ ...t.td, fontSize: 12, color: "var(--sub)" }}>
          確定シフト {(shiftCellOf(r) || "—")}／実働 {hoursTxt}{r.hours > 0 ? `（${BASIS_MARK[r.basis]}）` : ""}／{flags || "遅刻・当欠・早退なし"}{marks?.length ? `／${marks.join("・")}` : ""}／送り {r.okuri.n > 0 ? `${r.okuri.n}（${r.okuri.modes.join("・")}）` : "なし"}／{r.corrections.length > 0 ? r.corrections.map((c) => correctionTextOf(c, withBy)).join(" / ") : "店の修正なし"}{r.note ? `／${r.note}` : ""}
          {bv && <><br /><span data-kintai-more-break={bv.totalMin}>{breakDaySummaryOf(bv, cut)}：{bv.spans.map((s) => breakSpanTextOf(s, cut)).join("・")}</span></>}{/* ★起票170: 390px は休憩の列が隠れる＝開いた行に出す */}
          {withPay && p && <><br />時給分 {yenCellOf(p.wage)}{p.hourly ? `（¥${p.hourly.toLocaleString("en-US")}/h × ${hoursMinutesJaOf(p.hours)}）` : ""}／バック {yenCellOf(p.backs.total)}{p.backs.total !== 0 ? `（${backsDetailTextOf(p.backs)}）` : ""}／罰金・減額 {yenCellOf(p.fine, { neg: true })}{p.fineNotes.length ? `（${p.fineNotes.join("・")}）` : ""}／控除 {yenCellOf(p.ded, { neg: true })}{p.dedNotes.length ? `（${p.dedNotes.join("・")}）` : ""}／日計 {yenCellOf(p.total)}</>}
        </td></tr>
      )}
    </>
  );
}
