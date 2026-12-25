// ★スマホだけの便（0367・相談役 12/25 15:30／15:55）: スタッフと店長の本人のスマホの打刻と休憩の入口。ホームと自分の勤怠の「打刻」の札 → ここ → staff_punch_self_impl／staff_break_self_impl（service_role だけ）。
//   柵＝①本人の auth（getUser）②店の端末に PIN で入った本人の画面（cookie nox_kiosk_person）は断る＝on kiosk ③役・店・店長の打刻・スマホだけの店か・順序・月の確定は関数が見る
//   ④位置は端末の申告・IP はサーバーで取る・範囲と Wi-Fi の一致は関数が店の値で計算し直す（キャストの /api/punch/self と同じ）⑤予定外は関数が見る（渡さない）
import { NextResponse } from "next/server";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mig0367On } from "@/lib/nox/rules-0175/flag";
import { KIOSK_PERSON_COOKIE } from "@/lib/nox/kiosk/person-session";
import { clientIpOf, evaluateGeofence, type RestrictMode } from "@/lib/nox/punch/geofence";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const CODE_RE = /terminal_only|geofence_blocked|geofence_unavailable|no shift|self disabled|manager punch off|on kiosk|already in|break disabled|already on break|not on break|not in|on break|confirmed|billing locked|forbidden/;

export async function POST(req: Request) {
  if (!mig0367On()) return NextResponse.json({ error: "not available" }, { status: 409 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  if ((await cookies()).get(KIOSK_PERSON_COOKIE)?.value) return NextResponse.json({ error: "on kiosk" }, { status: 409 });
  let b: Record<string, unknown> = {};
  try { b = (await req.json()) as Record<string, unknown>; } catch { b = {}; }
  const admin = createAdminClient();
  const fail = (message: string, reason: string | null = null) => NextResponse.json({ error: CODE_RE.exec(message)?.[0] ?? message, reason }, { status: 409 });
  if (b.action === "start" || b.action === "end") {
    const { data, error } = await admin.rpc("staff_break_self_impl", { p_actor: user.id, p_action: b.action, p_on_kiosk: false });
    return error ? fail(error.message) : NextResponse.json(data ?? { ok: true });
  }
  const type = b.type === "in" || b.type === "out" ? b.type : null;
  if (!type) return NextResponse.json({ error: "bad type" }, { status: 400 });
  const reason = typeof b.override_reason === "string" ? b.override_reason.trim().slice(0, 200) : "";
  // 店は本人の有効な所属から（画面の申告は受けない）。有効な所属は 1 人 1 つ（memberships_one_active_per_user_idx）
  const { data: me } = await admin.from("users").select("id").eq("auth_user_id", user.id).eq("is_active", true).maybeSingle();
  if (!me) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: mem } = await admin.from("memberships").select("store_id").eq("user_id", me.id).eq("is_active", true).in("role", ["manager", "staff"]).maybeSingle();
  if (!mem) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { data: st } = await admin.from("stores").select("punch_restrict_mode, punch_lat, punch_lng, punch_radius_m, punch_allow_ip").eq("id", mem.store_id).maybeSingle();
  if (!st) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const ip = clientIpOf((await headers()).get("x-forwarded-for"));
  const geo = evaluateGeofence(((st.punch_restrict_mode as string | null) ?? "gps") as RestrictMode,
    { lat: num(st.punch_lat), lng: num(st.punch_lng), radius: num(st.punch_radius_m), allowIp: (st.punch_allow_ip as string[] | null) ?? [] },
    { lat: num(b.lat), lng: num(b.lng), ip, accuracy: num(b.accuracy) });
  const { data, error } = await admin.rpc("staff_punch_self_impl", { p_actor: user.id, p_type: type, p_geo: { ...geo, override_reason: reason || null, on_kiosk: false } });
  return error ? fail(error.message, geo.reason) : NextResponse.json(data ?? { ok: true });
}
