// ★食い違い 62 の★5（相談役 2026-11-28 15:25）: 役が無い人をログインの画面へ戻すときの行き先を決める（サーバー専用・読むだけ）。
//   呼ぶのは殻が「役が無い」と見た後だけ（店側の殻・キャストの殻・トップ）＝役のある人のリクエストには 1 本も読みを足さない。
//   ① ログインしていない → /login（今のまま）② auth_role をもう一度読む＝エラー・役がある → /login（今のまま）
//   ③ 店の端末（kiosk_devices）・運営者（ops_operators）＝本人の auth の id の行があるかどうかだけを admin で読む（有効・無効を問わず「店の人でない」＝今のまま。返すのは行き先だけ）
//   ④ デモの入口のユーザー（env DEMO_USERS）→ /login（今のまま＝入れ直しの間に所属が消えても追い出さない）
//   ⑤ ここまで全部読めて、どれでもない → 印つきの /login（ログインの画面がログアウトして文を出す）。読めなかったら /login（今のまま）。
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isDemoAuthUserId } from "@/lib/nox/demo/session";
import { mig0202aOn } from "@/lib/nox/rules-0175/flag";
import { LOGIN_PATH, noRoleLoginPathOf } from "./no-access";

export async function noRoleLoginPath(): Promise<string> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return LOGIN_PATH;
  const { data: role, error: eRole } = await supabase.rpc("auth_role");
  if (eRole || (role ?? null) !== null) return LOGIN_PATH;
  let kioskRead = false, isKiosk = false, opsRead = false, isOps = false;
  try {
    const admin = createAdminClient();
    const [kd, op] = await Promise.all([
      admin.from("kiosk_devices").select("id").eq("auth_user_id", user.id).limit(1),
      mig0202aOn() ? admin.from("ops_operators").select("auth_user_id").eq("auth_user_id", user.id).limit(1) : Promise.resolve({ data: [], error: null }), // 0202a の前は運営者の表が無い＝運営者はいない
    ]);
    kioskRead = !kd.error; isKiosk = (kd.data ?? []).length > 0;
    opsRead = !op.error; isOps = (op.data ?? []).length > 0;
  } catch { /* 読めなかった＝今の動き（/login） */ }
  return noRoleLoginPathOf({ hasUser: true, roleRead: true, role: null, kioskRead, isKiosk, opsRead, isOps, isDemoUser: isDemoAuthUserId(process.env.DEMO_USERS, user.id) });
}
