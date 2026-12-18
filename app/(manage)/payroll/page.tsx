import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import { getSessionRole } from "@/lib/nox/auth";
import { createClient } from "@/lib/supabase/server";
import PayrollBoard from "./payroll-board";
import PayrollList from "./payroll-list";
import Link from "next/link";
import StaffWorkPanel from "../staff/staff-work-panel";
import AttendanceBoard from "./attendance-board"; // ★便 SH-UI-c C-2: 勤怠タブ（キャスト） // ★便 P174 T-7（356 追補1）: 給与画面のスタッフ側＝/staff の勤怠・報酬と同じ部品
import * as t from "@/lib/nox/ui/theme";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2（相談役 12/15）: 給与はタブの行の右（タブで「選ぶ」が変わる＝4 つ）

// ★便 P174 T-7（356 追補1）: 給与画面のキャスト／スタッフ切替（?who=staff・既定＝キャスト＝従来どおり）
const whoOf = (v: unknown): "cast" | "staff" => (v === "staff" ? "staff" : "cast");
// ★O の給与（相談役 12/18 18:00 の 4 問い 2）: 1 行目＝金の題と右の入口（文字リンク・枠なし）・2 行目＝タブ。題はその頁の題（一覧＝「給与 月次一覧」）・題の無い頁はタブの名前。明細（PayrollBoard の「給与管理」）は触らない。
const WHO_TITLE = { cast: "給与 月次一覧", staff: "スタッフ", attendance: "勤怠（キャスト）", attendance_staff: "勤怠（スタッフ）" } as const;
function WhoTabs({ who }: { who: "cast" | "staff" | "attendance" | "attendance_staff" }) {
  // ★便 SH-UI-c C-2: 「勤怠」タブ（キャスト／スタッフの切替・月・人で絞る・既定＝当月）。スタッフ側は /staff と同じ勤怠・報酬（StaffWorkPanel）
  return (<>
    <div className="nox-pthead" data-payroll-head="1"><div className="nox-pthead-main">
      <div className="title" data-title-long={[...WHO_TITLE[who]].length > 5 ? "1" : "0"}><h2>{WHO_TITLE[who]}</h2><HelpScreenBtn /></div>
    </div></div>
    <div role="tablist" aria-label="対象" data-payroll-who={who} style={{ display: "flex", gap: 8, margin: "0 0 12px", flexWrap: "wrap" }}>
      {([["cast", "キャスト", "/payroll"], ["staff", "スタッフ", "/payroll?who=staff"], ["attendance", "勤怠（キャスト）", "/payroll?tab=attendance"], ["attendance_staff", "勤怠（スタッフ）", "/payroll?tab=attendance&who=staff"]] as const).map(([k, label, href]) => (
        <Link key={k} href={href} role="tab" aria-selected={who === k}
          style={{ ...(who === k ? t.btnGold : t.btnGhost), ...t.btnSm, minHeight: 44, textDecoration: "none", display: "inline-flex", alignItems: "center" }}>{label}</Link>
      ))}
    </div>
  </>);
}

export const dynamic = "force-dynamic";

// 給与（manager+ のみ）。layout は cast を /mine へ redirect 済み。staff はここで弾く（裁定 B5-5＝route も owner／manager のみ）。
// ★B5（設計書 v1 §3.1／§3.2）: 起点は月次一覧。?store=<id>&period=YYYY-MM が揃っていれば既存の明細画面（PayrollBoard）を
//   その store×period を初期選択にして描く（一覧の「明細へ」＝.nox-link からの遷移・裁定238）。
// 真の防御は payroll_finalize／payroll_reopen／payroll_mark_paid の service_role 限定＋route の manager+／owner 検証（ここは利便のリダイレクト）。
export default async function PayrollPage({ searchParams }: { searchParams: Promise<{ mem?: string; store?: string | string[]; period?: string | string[]; who?: string | string[]; tab?: string | string[]; cast?: string | string[] }> }) {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const { role } = await getSessionRole();
  if (!role) redirect("/login");
  if (role !== "owner" && role !== "manager") redirect(deniedHrefOf("payroll")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  const supabase = await createClient();
  const { data: stores } = await supabase.from("stores").select("id, name").order("name");
  const storeList = (stores ?? []) as { id: string; name: string }[];
  const sp = await searchParams;
  const who = whoOf(sp.who);
  const store = typeof sp.store === "string" && storeList.some((s) => s.id === sp.store) ? sp.store : null;
  const period = typeof sp.period === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.period) ? sp.period : null;
  // ★便 SH-UI-c C-2: 勤怠タブ（?tab=attendance・&who=staff はスタッフの勤怠＝StaffWorkPanel・&cast= で 1 人の表を開く）
  if (sp.tab === "attendance") {
    if (who === "staff") return (<><WhoTabs who="attendance_staff" /><StaffWorkPanel scope="store" stores={storeList} daily initialMem={typeof sp.mem === "string" ? sp.mem : null} /></>);{/* ★便 M3 M-23: 正本＝給与 › 勤怠（スタッフ）＝日ごとの勤怠 */}
    return (<><WhoTabs who="attendance" /><AttendanceBoard stores={storeList} initialStoreId={store} initialPeriod={period} initialCastId={typeof sp.cast === "string" ? sp.cast : null} /></>);
  }
  if (who === "staff") return (<><WhoTabs who="staff" /><StaffWorkPanel scope="store" stores={storeList} /></>);
  if (store && period) {
    // ★C③-11 → B5-5: 確定解除は owner／manager（staff はこのページに到達しない＝上の redirect）
    return <PayrollBoard stores={storeList} isOwner={role === "owner"} canReopen={role === "owner" || role === "manager"} initialStoreId={store} initialPeriod={period} />;
  }
  return (<><WhoTabs who="cast" /><PayrollList stores={storeList} isOwner={role === "owner"} /></>);
}
