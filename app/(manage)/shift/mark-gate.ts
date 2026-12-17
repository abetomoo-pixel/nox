// ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3）: 印刷の頁（/shift/print）の入場の柵＝/shift と同じ（キャストは入れない・スタッフはシフト ON だけ・書くのは店長以上とシフト ON のスタッフ＝今のシフト作成と同じ）。
import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import { mig0183On, mig0203On } from "@/lib/nox/rules-0175/flag";
import { currentStoreRowsOf } from "@/lib/nox/store/current-server";

export type MarkGate = { storeId: string; storeName: string; cutoff: string; casts: { id: string; name: string }[]; canEdit: boolean };

export async function markGateOf(): Promise<MarkGate> {
  const supabase = await createClient();
  const { role } = await getSessionRole();
  let staffCanShift = false;
  if (role === "staff") {
    const { data: canShift } = await supabase.rpc("auth_staff_can_shift");
    if (canShift !== true) redirect(deniedHrefOf("shift"));
    staffCanShift = true;
  }
  if (role !== "owner" && role !== "manager" && role !== "staff") redirect(deniedHrefOf("shift"));
  const { data: stores } = await currentStoreRowsOf(supabase, "id, name, settings_json");
  const st = stores?.[0] as { id?: string; name?: string; settings_json?: Record<string, unknown> } | undefined;
  const storeId = (st?.id as string) ?? "";
  const { data: casts } = await supabase.from("casts").select("id, name").eq("is_active", true).order("name");
  const curIds = mig0203On() && storeId ? new Set((((await supabase.from("casts").select("id").eq("store_id", storeId)).data ?? []) as { id: string }[]).map((r) => r.id)) : null;
  const sj = (st?.settings_json ?? {}) as Record<string, unknown>;
  return {
    storeId,
    storeName: (st?.name as string) ?? "",
    cutoff: typeof sj.biz_cutoff_hm === "string" && sj.biz_cutoff_hm ? (sj.biz_cutoff_hm as string) : "06:00",
    casts: ((casts ?? []) as { id: string; name: string }[]).filter((c) => !curIds || curIds.has(c.id)),
    canEdit: role === "owner" || role === "manager" || (mig0183On() && staffCanShift),
  };
}
