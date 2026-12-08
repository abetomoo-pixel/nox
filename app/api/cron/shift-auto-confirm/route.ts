// ★0172（裁定380・便 P172・2026-10-16）: シフトの自動確定（15 分間隔）。店設定 shift_auto_confirm_hours（0172 ★3）が 1〜168 の店だけ、
//   送り返し（status 'proposed'）のまま updated_at がその時間より古い shifts を 'confirmed' にする（キャストが確認しないまま放置された分＝裁定380「自動確定は店設定キー」）。
//   起動＝pg_cron → pg_net → 本 route（GET＋Authorization: Bearer CRON_SECRET＝demo-reset と同型・URL は Vault の nox_demo_reset_url の置換＝cron_setup.md §6）。
//   書込＝service role の直 UPDATE（RPC shift_confirm_bulk は JWT 前提＝cron からは呼べない）＋店ごとに audit 'shift.auto_confirm'（audit_log_write_service・件数と id）。
//   0 件の店は何も書かない（audit も残さない）。失敗は console と戻りに残す。
// ★裁定590 Q12（12/7 夜・R2a）: 自動確定でも確定した人ごとに 1 通（アプリの中＝cast_notifications に service role で直に 1 行・kind 'shift_added'・字は画面の確定の知らせと同じ shiftConfirmedBody）。
//   cast_notification_create（RPC）は JWT の役（owner／manager／staff）が前提＝cron からは呼べない（本体の UPDATE と同じく service role の直書き）。created_by は null（人の操作でない）。
//   LINE＝店の設定の種類「シフトの確定」（line_notify.shift_published・初めは OFF）が ON の店だけ・紐付いた人だけ（lineUserIdOf）・デモ org は送らない（pushAndLog の isDemo）。知らせの失敗は確定を戻さない（console に残す）。
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { autoConfirmCutoffOf, autoConfirmHoursOf } from "@/lib/nox/shift/auto-confirm";
import { SHIFT_PUBLISHED_LINE_KIND, notifRefOf, shiftConfirmedBody, shiftConfirmedTargetsOf } from "@/lib/nox/people/notify-text";
import { lineNotifyOnOf } from "@/lib/nox/line/notify-kinds";
import { lineUserIdOf, pushAndLog } from "@/lib/nox/line/server";

type ConfirmedRow = { id: string; cast_id: string; date: string; start_hm: string; end_hm: string };
/** 店ごとに、確定した人へ 1 通（アプリの中は必ず・LINE は店の ON の時だけ）。戻り＝アプリの中に書けた人数と LINE で送れた人数 */
async function notifyAutoConfirmed(admin: SupabaseClient, store: { id: string; org_id: string; settings_json: unknown }, rows: readonly ConfirmedRow[], isDemo: boolean): Promise<{ app: number; line: number }> {
  const targets = shiftConfirmedTargetsOf(rows);
  const lineOn = lineNotifyOnOf((store.settings_json ?? null) as Record<string, unknown> | null, "shift_published");
  let app = 0, line = 0;
  for (const [castId, days] of targets) {
    const body = shiftConfirmedBody(days);
    const first = [...rows].filter((r) => r.cast_id === castId).sort((a, b) => a.date.localeCompare(b.date) || a.start_hm.localeCompare(b.start_hm))[0];
    const { error } = await admin.from("cast_notifications").insert({ org_id: store.org_id, store_id: store.id, cast_id: castId, kind: "shift_added", body, ref: first ? notifRefOf("shifts", first.id) : null, created_by: null });
    if (error) { console.error(`cron shift-auto-confirm: 知らせの書込に失敗 ${error.message}`); continue; }
    app++;
    if (!lineOn || isDemo) continue;
    const link = await lineUserIdOf(admin, "cast", castId);
    if (!link) continue;
    const r = await pushAndLog(admin, { storeId: link.storeId, isDemo, lineUserId: link.lineUserId, text: body, kind: SHIFT_PUBLISHED_LINE_KIND });
    if (r.ok) line++;
  }
  return { app, line };
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return new NextResponse("not configured", { status: 500 });
  if (req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("unauthorized", { status: 401 });

  const admin = createAdminClient();
  const { data: stores, error } = await admin.from("stores").select("id, org_id, name, settings_json").order("name");
  if (error) { console.error(`cron shift-auto-confirm: stores 読取失敗 ${error.message}`); return new NextResponse("error", { status: 500 }); }
  const now = new Date();
  const results: { store: string; hours: number; confirmed: number; notified?: number; line?: number; error?: string }[] = [];
  const demoOrg = new Map<string, boolean>(); // org_id → is_demo（店ごとに読み直さない）
  for (const s of stores ?? []) {
    const hours = autoConfirmHoursOf((s.settings_json ?? null) as Record<string, unknown> | null);
    const cutoff = autoConfirmCutoffOf(now, hours);
    if (!cutoff) continue;
    const { data: rows, error: eU } = await admin.from("shifts")
      .update({ status: "confirmed" })
      .eq("store_id", s.id as string).eq("status", "proposed").lt("updated_at", cutoff)
      .select("id, cast_id, date, start_hm, end_hm");
    if (eU) { console.error(`cron shift-auto-confirm: ${s.name} ${eU.message}`); results.push({ store: s.name as string, hours, confirmed: 0, error: eU.message }); continue; }
    const done = (rows ?? []) as ConfirmedRow[];
    const ids = done.map((r) => r.id);
    if (ids.length > 0) {
      const { error: eA } = await admin.rpc("audit_log_write_service", {
        p_org_id: s.org_id as string, p_actor: null, p_action: "shift.auto_confirm", p_target: "shifts:bulk", p_before: null,
        p_after: { store_id: s.id, hours, cutoff, count: ids.length, ids }, p_store_id: s.id as string,
      });
      if (eA) console.error(`cron shift-auto-confirm: audit failed ${eA.message}`);
    }
    let notified = 0, lineSent = 0;
    if (done.length > 0) {
      const orgId = s.org_id as string;
      if (!demoOrg.has(orgId)) { const { data: o } = await admin.from("orgs").select("is_demo").eq("id", orgId).maybeSingle(); demoOrg.set(orgId, o?.is_demo === true); }
      try { const n = await notifyAutoConfirmed(admin, { id: s.id as string, org_id: orgId, settings_json: s.settings_json }, done, demoOrg.get(orgId) === true); notified = n.app; lineSent = n.line; }
      catch (e) { console.error(`cron shift-auto-confirm: 知らせに失敗 ${e instanceof Error ? e.message : String(e)}`); }
    }
    results.push({ store: s.name as string, hours, confirmed: ids.length, notified, line: lineSent });
  }
  return NextResponse.json({ ok: results.every((r) => !r.error), at: now.toISOString(), count: results.length, results });
}
