// ★便 W-10 #21（2026-10-26）: お知らせを LINE で送る＝掲載したお知らせ（notices）を、その店で LINE を連携している相手（line_links）へ 1 人ずつ push。
//   柵＝①セッション 401 ②owner／manager（staff・cast は 403）③お知らせはセッションの RLS で読めるものだけ（他店は 404）④デモ org は送らない（demoGuardErr＝line/push と同じ・台帳にも書かない）。
//   対象＝お知らせの audience（all＝キャストとスタッフ・cast＝キャスト・staff＝スタッフ）。宛先の userId は返さない。push の 429 は failed で台帳。
// ★下書き 12/10（食い違い 376・相談役 12/10 12:25 の決め (A)）: 画面（notices-board の送る前の確認）と同じ 2 つを入口でも見る＝画面を通らずに呼ばれても送らない。
//   ⑤店の ON／OFF＝settings_json.line_notify の notice（lineNotifyOnOf・line/push の ⑧ と同じ見方）。OFF＝409 { error: NOTICE_LINE_OFF_TEXT, blocked: "off" }（デモの判定の後）。
//   ⑥月の上限＝line_push_month_summary（セッションで呼ぶ＝画面と同じ）の sent と monthly_limit を noticeLineConfirmOf に渡す。宛先（在籍で絞った後の数）が残りを超える＝409 { error: その字, blocked: "limit" }。
//     月の数を読めない時は 503 で送らない（画面は読めない時に 0 通として進む＝入口は止める側に倒す）。断る時は push せず、台帳にも書かない（お知らせの掲載はもう済んでいる）。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushAndLog } from "@/lib/nox/line/server";
import { demoGuardErr } from "@/lib/nox/demo/guard";
import { noticeLineTextOf, noticeLineSubjectKindsOf } from "@/lib/nox/line/notice-line";
import { lineNotifyOnOf, noticeLineConfirmOf, NOTICE_LINE_OFF_TEXT } from "@/lib/nox/line/notify-kinds"; // ★下書き 12/10（食い違い 376）: 画面と同じ判定
import { jstMonthOf, type LineMonthRow } from "@/lib/nox/line/push-forecast"; // ★下書き 12/10（食い違い 376）: 画面と同じ月
import { noticeLineLinksOf } from "@/lib/nox/notices/targets"; // ★M-129（裁定470）
import { mig0200On, mig0201iOn } from "@/lib/nox/rules-0175/flag"; // ★0200: staff_ids の列／★0201i: 出欠の列
import { rsvpLinesOf, type NoticeRsvpCols } from "@/lib/nox/notices/response"; // ★2026-11-18 夜（相談役 ⑥ C-1）

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { noticeId?: unknown };
  const noticeId = typeof body.noticeId === "string" ? body.noticeId : "";
  if (!noticeId) return NextResponse.json({ error: "bad input" }, { status: 400 });
  const { data: role } = await supabase.rpc("auth_role");
  if (!["owner", "manager"].includes(String(role))) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  // ★M-129（裁定470・0200）: 宛先つき（cast_ids／staff_ids）は配列で絞る＝LINE も宛先だけ（0200 の前は staff_ids の列が無い＝cast_ids だけ読む）
  const { data: n } = await supabase.from("notices").select((mig0200On() ? "id, store_id, title, body, audience, cast_ids, staff_ids" : "id, store_id, title, body, audience, cast_ids") + (mig0201iOn() ? ", rsvp, rsvp_at, rsvp_place, rsvp_due" : "") /* ★2026-11-18 夜（相談役 ⑥ C-1）: 出欠の日時・場所を本文の前に */).eq("id", noticeId).maybeSingle() as unknown as { data: { id: string; store_id: string; title: string; body: string; audience: string; cast_ids?: string[] | null; staff_ids?: string[] | null } | null };
  if (!n) return NextResponse.json({ error: "not found" }, { status: 404 });
  const admin = createAdminClient();
  const { data: st } = await admin.from("stores").select("org_id, name, line_monthly_limit, settings_json").eq("id", n.store_id as string).maybeSingle(); // ★下書き 12/10（食い違い 376）: ON／OFF と上限の既定も読む
  const isDemo = !!(await demoGuardErr(String((st as { org_id?: string } | null)?.org_id ?? ""))); // デモ org は送らない（line/push と同じ柵＝push しない・台帳にも書かない）
  if (isDemo) { const { count } = await admin.from("line_links").select("id", { count: "exact", head: true }).eq("store_id", n.store_id as string); return NextResponse.json({ ok: true, recipients: count ?? 0, sent: 0, failed: 0, skipped: 0, demo: true }); }
  if (!lineNotifyOnOf(((st as { settings_json?: unknown } | null)?.settings_json ?? null) as Record<string, unknown> | null, "notice")) return NextResponse.json({ error: NOTICE_LINE_OFF_TEXT, blocked: "off" }, { status: 409 }); // ★下書き 12/10（食い違い 376）⑤
  const kinds = noticeLineSubjectKindsOf(String(n.audience ?? "all"));
  const { data: links0 } = await admin.from("line_links").select("line_user_id, subject_kind, subject_id").eq("store_id", n.store_id as string).in("subject_kind", kinds).is("blocked_at", null);
  // ★0228（#110・#295）: 在籍の人だけに送る（退店・在籍の解除の後に連携が残っていても送らない＝0228 が消す前の行・消し損ねの守り）
  const subj = (links0 ?? []) as { line_user_id: string; subject_kind: string; subject_id: string }[];
  const castIds = subj.filter((l) => l.subject_kind === "cast").map((l) => l.subject_id), memIds = subj.filter((l) => l.subject_kind === "membership").map((l) => l.subject_id);
  const { data: ac } = castIds.length ? await admin.from("casts").select("id").in("id", castIds).eq("is_active", true) : { data: [] as { id: string }[] };
  const { data: am } = memIds.length ? await admin.from("memberships").select("id").in("id", memIds).eq("is_active", true) : { data: [] as { id: string }[] };
  const activeIds = new Set([...((ac ?? []) as { id: string }[]), ...((am ?? []) as { id: string }[])].map((r) => r.id));
  const links = noticeLineLinksOf(subj.filter((l) => activeIds.has(l.subject_id)), n, kinds); // ★M-129: 宛先だけ
  const text = noticeLineTextOf({ storeName: (st as { name?: string } | null)?.name ?? "", title: String(n.title ?? ""), body: String(n.body ?? ""), rsvpLines: rsvpLinesOf(n as unknown as NoticeRsvpCols) }); // ★C-1: 出欠つきは日時・場所を本文の前に（出欠なしは今までと同じ）
  { // ★下書き 12/10（食い違い 376）⑥: 月の上限＝画面と同じ線（noticeLineConfirmOf）・宛先は在籍で絞った後の数
    const { data: m, error: eM } = await supabase.rpc("line_push_month_summary", { p_month: jstMonthOf(Date.now()).month });
    if (eM) return NextResponse.json({ error: "今月の LINE の送信数を読めませんでした", blocked: "month" }, { status: 503 });
    const row = (((m ?? []) as LineMonthRow[]).find((r) => r.store_id === n.store_id)) ?? null;
    const cf = noticeLineConfirmOf({ recipients: (links ?? []).length, sent: row?.sent ?? 0, limit: row?.monthly_limit ?? Number((st as { line_monthly_limit?: number | null } | null)?.line_monthly_limit ?? 200) });
    if (cf.blocked) return NextResponse.json({ error: cf.text, blocked: "limit", recipients: (links ?? []).length }, { status: 409 });
  }
  let sent = 0, failed = 0, skipped = 0;
  for (const l of (links ?? []) as { line_user_id: string }[]) {
    const r = await pushAndLog(admin, { storeId: n.store_id as string, isDemo, lineUserId: l.line_user_id, text, kind: "notice" });
    if (r.ok) sent++; else if (r.skipped) skipped++; else failed++;
  }
  return NextResponse.json({ ok: true, recipients: (links ?? []).length, sent, failed, skipped, demo: isDemo });
}
