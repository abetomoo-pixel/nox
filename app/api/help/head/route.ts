// ★ヘルプの入口（2 本目・相談役 12/10 夜便・下書き）: AIQ 版 1d の右上の島（help-head.tsx・/api/help/head）を入口の束へ移した（同じ形・版 1d の同じ 2 file は当てない＝README 4 節）。
// ★AIQ 版 1d（相談役 12/10 の決め A・直しの表 A）: /help の右上に出す物を返す（GET だけ・書かない・外を呼ばない）。
//   /help は force-static＝server でログインを読めない＝右上は client の小さい島（components/nox/help/help-head.tsx）がここを聞く。
//   返り：login＝ログインしていない／back＝ログイン中で会社と役がある（「← 店の画面へ」）／none＝ログイン中だが会社が無い（店の端末・役の無い人・運営者＝何も出さない・決め D と同じ形）。
//   ★門 6 の下書き（相談役 12/11 14:20）: back の時は役（auth_role）と今の店（currentStoreIdOf）も返す（読むだけ・答えの窓の「この画面を開く」と「この内容で送る」が使う）。右上の島は head だけを読む（今のまま）。
//   旗（質問箱の旗）とは関わらない＝右上はヘルプのページの殻の物。パスワードの変更が先の人は back（/dashboard へ移れば middleware が変更の画面へ送る）。
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { helpPlanJaOf } from "@/lib/nox/help/qa"; // ★字の便 1（12/14 の決め 3）: 問い合わせに添えるプラン（読めた時だけ）
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★門 6 の下書き（12/11 14:20）: 答えの窓の「この画面を開く」の役と、問い合わせを送る店

export const dynamic = "force-dynamic";

export type HelpHeadKind = "login" | "back" | "none";
const out = (head: HelpHeadKind, role: string | null = null, storeId: string | null = null, plan: string | null = null) => NextResponse.json({ head, role, storeId, plan }, { headers: { "Cache-Control": "no-store" } });

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return out("login");
    const { data: orgId } = await supabase.rpc("auth_org_id");
    if (!orgId) return out("none");
    const [{ data: role }, storeId, billing] = await Promise.all([supabase.rpc("auth_role"), currentStoreIdOf(supabase).catch(() => null),
      supabase.from("org_billing").select("status, interval, collection_method").maybeSingle().then((r) => r.data, () => null)]); // ★字の便 1: RLS（org_billing_select＝オーナー本人だけ）で読めない役は null＝添えない
    return out("back", typeof role === "string" ? role : null, typeof storeId === "string" ? storeId : null, helpPlanJaOf(billing));
  } catch {
    return out("login");
  }
}
