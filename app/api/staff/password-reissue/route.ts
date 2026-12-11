// ★0215（起草だけ・旗 MIG_0215_APPLIED の後ろ・相談役 11/25 の便 D1）: メール無しのスタッフが忘れたとき、店（オーナー・自店の店長）が初期パスワードを出し直す（POST { membershipId }）。
//   柵＝①セッション 401 ②入力 400 ③owner／manager だけ 403 ④デモ 403 ⑤DB の関数 staff_password_reissue_note（自店・スタッフ・メール無し・監査＝先に記録）が通ったときだけ
//   ⑥admin.updateUserById（新しい初期パスワード＋app_metadata.must_change_password=true＝最初のログインで変更を求める）。パスワードは 1 回だけ返す（ログに出さない）。
//   ★0310（束 SETUPPW 版 3・12/10・食い違い 90／407・裁定597）: body.target が "manager" の時＝メール無しの店長・管理者（初期設定で作った店長など）。③は owner だけ（auth_role は管理者も owner＝オーナーと管理者・店長が店長を出し直す道は作らない）・⑤は staff_password_reissue_manager_note
//     （柵＝owner・自社・相手は店長か管理者・在籍中・メール無し・自分は不可・デモ不可＋その人の auth のセッションを消す（408 と同じ）＋監査＝先に記録）。旗 MIG_0310_APPLIED の後ろ（false の間は 404）。スタッフの道（target なし）は 1 字も変えない。
import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { demoGuardErr } from "@/lib/nox/demo/guard";
import { mig0215On, mig0310On, mig0312On } from "@/lib/nox/rules-0175/flag"; // ★0310（束 SETUPPW）: 店長の出し直し ★0312（408）: 出し直しの後にセッションを消す
import { MUST_CHANGE_META } from "@/lib/nox/auth/must-change";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PASSWORD_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*-_=+";
const genPassword = (len = 16): string => Array.from({ length: len }, () => PASSWORD_CHARS[randomInt(PASSWORD_CHARS.length)]).join("");

export async function POST(req: Request) {
  if (!mig0215On()) return NextResponse.json({ error: "まだ使えません" }, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { membershipId?: unknown; target?: unknown };
  const membershipId = typeof body.membershipId === "string" ? body.membershipId : "";
  if (!UUID_RE.test(membershipId)) return NextResponse.json({ error: "bad input" }, { status: 400 });
  const forManager = body.target === "manager"; // ★0310: 店長の出し直し（それ以外の値・無しはスタッフの道）
  if (forManager && !mig0310On()) return NextResponse.json({ error: "まだ使えません" }, { status: 404 });
  const [{ data: authRole }, { data: orgId }] = await Promise.all([supabase.rpc("auth_role"), supabase.rpc("auth_org_id")]);
  if ((authRole !== "owner" && authRole !== "manager") || !orgId) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  if (forManager && authRole !== "owner") return NextResponse.json({ error: "forbidden" }, { status: 403 }); // ★0310: 店長の出し直しはオーナーだけ（関数の柵と二重）
  const demo = await demoGuardErr(orgId as string); if (demo) return NextResponse.json(demo.body, { status: demo.status });
  const { data: authUserId, error } = await supabase.rpc(forManager ? "staff_password_reissue_manager_note" : "staff_password_reissue_note", { p_membership_id: membershipId }); // ★0310: 店長は別の関数（セッションも消す）
  if (error || typeof authUserId !== "string") return NextResponse.json({ error: error?.message ?? "failed" }, { status: /forbidden/.test(error?.message ?? "") ? 403 : /not found/.test(error?.message ?? "") ? 404 : 409 });
  const password = genPassword();
  const admin = createAdminClient();
  const { error: eUpd } = await admin.auth.admin.updateUserById(authUserId, { password, app_metadata: MUST_CHANGE_META });
  if (eUpd) return NextResponse.json({ error: "出し直せませんでした（記録は残っています・時間をおいてもう一度）" }, { status: 500 });
  // ★0312（束 SETUPPW 版 3・食い違い 408）: スタッフの出し直しの後に、その人の開いていたログイン（セッション）を消す（店長・管理者は 0310 の関数の中で消している）。
  //   失敗は出し直しを戻さない（パスワードは替わっている）＝warn で返す（/api/auth/retire と同じ形）。
  if (!forManager && mig0312On()) {
    const { error: eRv } = await supabase.rpc("auth_sessions_revoke_reissue", { p_kind: "staff", p_id: membershipId });
    if (eRv) return NextResponse.json({ ok: true, password, warn: "sessions revoke failed" });
  }
  return NextResponse.json({ ok: true, password });
}
