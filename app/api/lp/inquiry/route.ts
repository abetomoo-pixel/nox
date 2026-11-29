// ★#93（裁定515-1・11/27 Agoora の決め）: LP（/lp・/lp-next）の相談のフォームの送り先（POST・ログインなし）。旗 MIG_0245_APPLIED の後ろ（false は 404）。
//   柵＝①JSON だけ・本文 16 KB まで ②送り元＝同じ host（Origin） ③入力の検査（lib/nox/lp/intake.ts・DB でももう一度）
//     ④早すぎる送信（画面を出して 3 秒未満）は黙って ok（保存もメールもしない） ⑤回数の上限は DB（lp_inquiry_submit＝同じ IP で 1 時間 3 件・1 日 10 件・全体で 1 時間 30 件＝429）。
//   書くのは admin（service_role）で lp_inquiry_submit だけ（店の JWT は関数が断る）。IP は sha256 の先頭 16 桁だけ（生の IP は持たない・30 日で消す）。
//   ブラウザの種類の文字列（ユーザーエージェント）は読まない・保存しない＝関数の引数 p_ua にはいつも null を渡す（引数と表の列 user_agent は 0245 のまま残る・列は null のまま）。
//   新しい行のときだけ運営へメール（中身は載せない＝番号と /ops/leads へのリンクだけ・lib/nox/inquiry/ops-mail-server.ts）。同じ鍵の再送・同じ相談の重ねは送らない。
//   メールが送れなくても応答は ok（行は残る・運営は /ops/leads で見る）。ログに名前・メール・本文・IP を出さない。
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mig0245On } from "@/lib/nox/rules-0175/flag";
import { clientIpOf } from "@/lib/nox/punch/geofence";
import { LP_INQUIRY_BODY_MAX_BYTES, lpInquiryErrOf, lpInquiryInputOf, lpIpHashOf, lpSameOriginOf } from "@/lib/nox/lp/intake";
import { notifyOperatorsOfLpInquiry } from "@/lib/nox/inquiry/ops-mail-server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 15;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "x-robots-tag": "noindex", "cache-control": "no-store" } });

export async function POST(req: Request) {
  if (!mig0245On()) return json({ error: "not found" }, 404);
  if (!(req.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "入力の内容を確かめてください。" }, 415);
  if (!lpSameOriginOf(req.headers.get("origin"), req.headers.get("x-forwarded-host") ?? req.headers.get("host"))) return json({ error: "送れませんでした。" }, 403);
  const raw = await req.text().catch(() => "");
  if (Buffer.byteLength(raw, "utf8") > LP_INQUIRY_BODY_MAX_BYTES) return json({ error: "入力の内容を確かめてください。" }, 413);
  let b: Record<string, unknown> = {};
  try { const v = JSON.parse(raw) as unknown; if (v && typeof v === "object" && !Array.isArray(v)) b = v as Record<string, unknown>; } catch { /* 下の検査で 400 */ }
  const p = lpInquiryInputOf(b);
  if (!p.ok) return json({ error: p.error }, 400);
  if (p.tooFast) return json({ ok: true });   // 機械とみなす＝受けたふり（保存もメールもしない）

  const admin = createAdminClient();
  const ip = lpIpHashOf(clientIpOf(req.headers.get("x-forwarded-for")));
  const { data, error } = await admin.rpc("lp_inquiry_submit", {
    p_page: p.value.page, p_name: p.value.name, p_email: p.value.email, p_store: p.value.store, p_topic: p.value.topic, p_message: p.value.message,
    p_ip_hash: ip, p_ua: null, p_idem_key: p.value.idemKey,
  });
  const r = data as { id?: string; replay?: boolean } | null;
  if (error || !r?.id) {
    const e = lpInquiryErrOf(error?.message);
    if (e.status >= 500) console.error(`lp inquiry: submit failed ${(error?.code ?? "").slice(0, 8)}`);
    return json({ error: e.error }, e.status);
  }
  if (r.replay !== true) {
    try { await notifyOperatorsOfLpInquiry(admin, { lpInquiryId: r.id }); }   // 投げない作り・念のため包む
    catch (e) { console.error(`lp inquiry mail: ${e instanceof Error ? e.name : "error"}`); }
  }
  return json({ ok: true });
}
