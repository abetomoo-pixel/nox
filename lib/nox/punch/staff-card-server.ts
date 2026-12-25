// ★スマホだけの便（0367・紙の 3-1）: 「打刻」の札のデータ（サーバ・読むだけ・本人の RLS）。出さない人・出さない店・旗の前は null＝何も読まない（旗の前）。
//   店の端末に PIN で入った本人の画面（cookie nox_kiosk_person）には出さない。道（/api/punch/staff）でも断る。
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mig0214On, mig0367On } from "@/lib/nox/rules-0175/flag";
import { KIOSK_PERSON_COOKIE } from "@/lib/nox/kiosk/person-session";
import { punchSelfOnlyOf, staffPunchCardShownOf } from "./self-only";
import { staffPunchCardOf, type StaffPunchCardData } from "./staff-card";

export async function staffPunchCardServerOf(supabase: SupabaseClient, role: string | null | undefined): Promise<StaffPunchCardData | null> {
  if (!mig0367On() || (role !== "staff" && role !== "manager")) return null;
  const onKiosk = !!(await cookies()).get(KIOSK_PERSON_COOKIE)?.value;
  if (onKiosk) return null;
  const [{ data: mid }, { data: sid }] = await Promise.all([supabase.rpc("auth_membership_id"), supabase.rpc("auth_store_id")]);
  if (typeof mid !== "string" || typeof sid !== "string") return null;
  const { data: st } = await supabase.from("stores").select("settings_json, punch_methods, manager_punch_enabled").eq("id", sid).maybeSingle();
  if (!st) return null;
  const sj = (st.settings_json ?? null) as Record<string, unknown> | null;
  if (!staffPunchCardShownOf({ role, selfOnly: punchSelfOnlyOf(sj, st.punch_methods), managerPunch: st.manager_punch_enabled !== false, onKiosk })) return null;
  const { data: bd } = await supabase.rpc("biz_date_of", { p_store_id: sid, p_at: new Date().toISOString() });
  if (typeof bd !== "string") return null;
  const [{ data: ps }, br] = await Promise.all([
    supabase.from("staff_punches").select("kind, punched_at").eq("membership_id", mid).eq("biz_date", bd),
    mig0214On() ? supabase.from("punch_breaks").select("started_at").eq("membership_id", mid).eq("biz_date", bd).is("ended_at", null).limit(1) : Promise.resolve({ data: [] as { started_at: string }[] }),
  ]);
  return staffPunchCardOf({ punches: (ps ?? []) as { kind: string; punched_at: string }[], openBreakAt: ((br.data ?? []) as { started_at: string }[])[0]?.started_at ?? null, breakOn: mig0214On() && sj?.break_punch === true });
}
