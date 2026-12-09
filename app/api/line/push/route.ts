// ★便 ON-3（2026-10-26・0176 ★1＝401）: 店からキャスト 1 人へ LINE push（紐付いているときだけ）。通知の本体は cast_notifications（RPC）＝ここは LINE に写すだけ。
//   柵＝①セッション 401 ②owner／manager／staff（cast は 403）③owner＝org 内・それ以外＝自店の相手だけ ④デモ org は送らない（204＝台帳にも書かない） ⑤未連携＝204。
//   上限の判定は無い（BANZEN と同じ＝429 は failed で台帳に残る）。宛先の userId は出さない。分類＝A（柵＝本 route・デモは 204 で送らない）。
// ★375（12/8 小さい物）: 呼ぶ側の好きな字を送れた（本文 1000 字まで・シフトの許可の無いスタッフも・種類の ON／OFF をサーバで見ない）を塞ぐ。
//   ⑥本文は呼ぶ側の字ではなく、cast_notification_create が作った通知の行（notifId）の body。行は同じ会社・owner 以外は自店・作った人が今の人・作ってから 10 分以内。
//   ⑦スタッフはシフトの許可（auth_staff_can_shift）がある時だけ（通知の種類はどれもシフトか基本の働き方＝cast_notification_create の注の「staff（can_shift）」と同じ）。
//   ⑧種類の ON／OFF（店の settings_json.line_notify）をサーバでも見る（OFF＝204・台帳に書かない）。lineKind は通知の種類から決まる物だけ受ける（確定の知らせ＝shift_added → shift_published）。
//   ⑨membershipId（スタッフあて）は呼ぶ所が 0＝受けない（要る時は通知の行を作る関数と一緒に足す）。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { demoGuardErr } from "@/lib/nox/demo/guard";
import { lineUserIdOf, linePushKindOfNotif, pushAndLog } from "@/lib/nox/line/server";
import { lineNotifyKindOfNotif, lineNotifyOnOf } from "@/lib/nox/line/notify-kinds";
import { LINE_PUSH_NOTIF_TTL_MS, linePushKindAllowedOf } from "@/lib/nox/line/push-guard"; // ★375（route は POST と設定の名前しか出せない＝純関数は lib に）

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { notifId?: unknown; lineKind?: unknown; remind?: unknown };
  const notifId = typeof body.notifId === "string" ? body.notifId : "";
  const lineKind = typeof body.lineKind === "string" ? body.lineKind : null;
  const remind = body.remind === true;
  if (!/^[0-9a-f-]{36}$/i.test(notifId)) return NextResponse.json({ error: "bad input" }, { status: 400 });

  const [{ data: authRole }, { data: authStoreId }, { data: orgId }] = await Promise.all([supabase.rpc("auth_role"), supabase.rpc("auth_store_id"), supabase.rpc("auth_org_id")]);
  if (!orgId || !["owner", "manager", "staff"].includes(String(authRole))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (authRole === "staff") { const { data: canShift } = await supabase.rpc("auth_staff_can_shift"); if (canShift !== true) return NextResponse.json({ error: "forbidden" }, { status: 403 }); } // ⑦
  const admin = createAdminClient();
  const { data: me } = await admin.from("users").select("id").eq("auth_user_id", user.id).eq("is_active", true).maybeSingle();
  const { data: n } = await admin.from("cast_notifications").select("org_id, store_id, cast_id, kind, body, created_by, created_at").eq("id", notifId).maybeSingle(); // ⑥
  const row = n as { org_id: string; store_id: string; cast_id: string; kind: string; body: string; created_by: string | null; created_at: string } | null;
  if (!row || row.org_id !== orgId || !me?.id || row.created_by !== me.id) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (authRole !== "owner" && row.store_id !== authStoreId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (Date.now() - Date.parse(row.created_at) > LINE_PUSH_NOTIF_TTL_MS) return NextResponse.json({ error: "expired" }, { status: 403 });
  if (!linePushKindAllowedOf(row.kind, lineKind)) return NextResponse.json({ error: "bad input" }, { status: 400 });
  const demo = await demoGuardErr(orgId as string); if (demo) return new NextResponse(null, { status: 204 }); // デモ org は送らない・台帳にも書かない（403 ではなく 204＝通知本体は止めない）
  const { data: st } = await admin.from("stores").select("settings_json").eq("id", row.store_id).maybeSingle(); // ⑧
  if (!lineNotifyOnOf((st?.settings_json ?? null) as Record<string, unknown> | null, lineNotifyKindOfNotif(lineKind ?? row.kind, { remind }))) return new NextResponse(null, { status: 204 });

  const link = await lineUserIdOf(admin, "cast", row.cast_id);
  if (!link) return new NextResponse(null, { status: 204 }); // 未連携
  const r = await pushAndLog(admin, { storeId: link.storeId, isDemo: false, lineUserId: link.lineUserId, text: row.body, kind: linePushKindOfNotif(lineKind ?? row.kind) });
  return NextResponse.json({ ok: r.ok, status: r.status, skipped: r.skipped ?? null }, { status: r.ok ? 200 : 502 });
}
