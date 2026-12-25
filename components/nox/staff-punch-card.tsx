"use client";
// ★スマホだけの便（0367・紙の 3-1）: スタッフと店長のスマホの「打刻」の札（ホームのいちばん上と、自分の勤怠の上）。
//   押す所はキャストのマイページの部品（punch-actions）を使い回す＝位置の取り方・理由の欄・押した後の「反映中…」は同じ。送り・今日の控除は聞かない。
import PunchActions from "@/app/mine/punch-actions";
import PunchPending from "@/app/mine/punch-pending";
import { staffPunchHeadOf, type StaffPunchCardData } from "@/lib/nox/punch/staff-card";

export default function StaffPunchCard({ data }: { data: StaffPunchCardData }) {
  return (
    <section className="nox-panel" data-staff-punch-card={data.onBreak ? "break" : data.state} style={{ marginBottom: 14 }}>
      <h3 style={{ fontSize: 16 }}>打刻</h3>
      <PunchPending attr="staff-head"><p className="num" data-staff-punch-head="1" style={{ margin: "0 0 10px", fontSize: 14, fontWeight: 700, color: data.state === "open" ? "var(--v2-text)" : "var(--sub)" }}>{staffPunchHeadOf(data)}</p></PunchPending>
      <PunchActions who="staff" okuriMode="none" state={data.state} breakOn={data.breakOn} onBreak={data.onBreak} />
    </section>
  );
}
