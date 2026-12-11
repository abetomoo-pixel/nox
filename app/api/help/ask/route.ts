// ★AI の質問箱（AIQ 版 1・12/9・Agoora「作り始めて」・mig 0308）: GET＝使えるか（状態）・POST＝問いを 1 つ聞く。返りは lib/nox/help/ask-text.ts の HelpAskStatus／HelpAskAnswer。
//   柵の順：①旗・鍵・mig（helpAiAvailabilityOf＝外を呼ばない・セッションも読まない）②セッション（無ければ signed_out／401）③会社と役（auth_org_id）
//     ④デモの会社（demoGuardErr＝demo-guard の A 群・RPC も 'forbidden (demo)'）⑤回数（RPC help_ai_status／help_ai_take＝真の防御は DB）。
//   外の AI を呼ぶのは callHelpAiModel（lib/nox/help-ai/call.ts）の 1 つだけ。流れは helpAiAsk（lib/nox/help-ai/flow.ts＝suite が偽物で見る）。
//   ログには種類だけ（問い・答え・鍵を出さない）。失敗は全部「今は使えません」の形で返す（ページは壊れない）。
//   ★版 1b（相談役 12/9）: ②の後に「パスワードの変更を求められている人」を断る。印＝Auth の app_metadata.must_change_password（lib/nox/auth/must-change.ts:2・:6・:10）。
//     middleware の止める道は /api を止めない（must-change.ts:13 の EXEMPT の "/api"）＝この route の中で見る（GET は unavailable・POST は 403・回数も外の AI も触らない）。
//     ヘルプのページの柵の 1 行（v4 must_change_help＝EXEMPT に "/help"）は画面の道で、この柵（/api の中）とは重ならない＝印のある人も /help の記事は読め、質問箱は「今は使えません」。
//   ★版 1e（相談役 12/10 19:20 の決め・画面の束 aiq_screen の README 5 節の形）: 柵は 1 店ごとに月 100 問と続けて送りすぎの 2 つ（1 人 1 日・1 店 1 日は無い）。
//     GET の ready＝monthLeft（DB の month_left）・monthMax（DB の month_max・無ければ HELP_ASK_STORE_MONTH）・today（DB の today＝日本の日付）・role。limit＝which と today。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { demoGuardErr } from "@/lib/nox/demo/guard";
import { mustChangePasswordOf } from "@/lib/nox/auth/must-change";
import { HELP_ASK_STORE_MONTH, helpAskLimitOf, helpAskRoleOf, type HelpAskAnswer, type HelpAskStatus } from "@/lib/nox/help/ask-text";
import { helpAiAvailabilityOf } from "@/lib/nox/help-ai/rules";
import { helpAiAsk, helpAiTakeOf } from "@/lib/nox/help-ai/flow";
import { helpAiArticles } from "@/lib/nox/help-ai/articles";
import { callHelpAiModel } from "@/lib/nox/help-ai/call";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const noStore = { headers: { "Cache-Control": "no-store" } };
const status = (s: HelpAskStatus) => NextResponse.json(s, noStore);
const answer = (a: HelpAskAnswer, code = 200) => NextResponse.json(a, { status: code, ...noStore });

export async function GET() {
  if (helpAiAvailabilityOf(process.env) !== "on") return status({ kind: "hidden" });   // ★版 1d（直しの表 B）: 旗が下りている時は何も出さない（順は ai(s4) のまま＝セッションの前）
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return status({ kind: "signed_out" });
  if (mustChangePasswordOf(user)) return status({ kind: "unavailable" });   // ★版 1b: パスワードの変更が先（DB も読まない）
  const { data: orgId } = await supabase.rpc("auth_org_id");
  if (!orgId) return status({ kind: "hidden" });   // ★版 1d（直しの表 D）: 店の端末・役の無い人・運営者＝何も出さない
  const demo = await demoGuardErr(orgId as string); if (demo) return status({ kind: "demo" });
  const { data, error } = await supabase.rpc("help_ai_status");
  if (error || !data || typeof data !== "object") return status(/demo/.test(error?.message ?? "") ? { kind: "demo" } : { kind: "unavailable" });
  const o = data as Record<string, unknown>;
  const role = helpAskRoleOf(o.role);
  if (!role) return status({ kind: "unavailable" });
  const full = o.full == null ? null : helpAskLimitOf(o.full);
  const today = typeof o.today === "string" ? o.today : "";
  if (full) return status({ kind: "limit", which: full, today });
  return status({
    kind: "ready",
    monthLeft: typeof o.month_left === "number" ? Math.max(0, Math.floor(o.month_left)) : 0,
    monthMax: typeof o.month_max === "number" ? Math.floor(o.month_max) : HELP_ASK_STORE_MONTH,
    today,
    role,
  });
}

export async function POST(req: Request) {
  if (helpAiAvailabilityOf(process.env) !== "on") return answer({ kind: "error" });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer({ kind: "error" }, 401);
  if (mustChangePasswordOf(user)) return answer({ kind: "error" }, 403);   // ★版 1b: パスワードの変更が先（回数も外の AI も触らない）
  const b =(await req.json().catch(() => ({}))) as Record<string, unknown>;
  const q = typeof b.q === "string" ? b.q : "";
  const [{ data: orgId }, { data: roleRaw }] = await Promise.all([supabase.rpc("auth_org_id"), supabase.rpc("auth_role")]);
  const role = helpAskRoleOf(roleRaw);
  if (!orgId || !role) return answer({ kind: "error" }, 403);
  const demo = await demoGuardErr(orgId as string); if (demo) return answer({ kind: "error" }, 403);
  const a = await helpAiAsk(q, role, {
    take: async () => { const { data, error } = await supabase.rpc("help_ai_take"); if (error) throw new Error("take"); return helpAiTakeOf(data); },
    finish: async (f) => {
      const { error } = await supabase.rpc("help_ai_finish", {
        p_ticket: f.ticket, p_status: f.status, p_question: f.question, p_answer: f.answer, p_sent: f.sentIds, p_used: f.usedIds,
        p_tokens_in: f.tokensIn, p_tokens_out: f.tokensOut, p_geo: f.geo, p_ms: f.ms, p_err: f.err,
      });
      if (error) console.error("help ai finish: failed");   // 中身は出さない
    },
    call: callHelpAiModel,
    articles: helpAiArticles(),
    now: () => Date.now(),
  });
  return answer(a);
}
