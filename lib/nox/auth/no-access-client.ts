// ★食い違い 62 の★5（相談役 2026-11-28 15:25）: ログインの画面が印つき（?reason=noaccess）で開かれたとき、ログアウトの前に本人のセッションでもう一度確かめる（ブラウザ側）。
//   印は URL に書けば誰でも付けられる＝印だけでログアウトさせない（ほかの人をログアウトさせる道具にしない）。
//   ログインしていない → 何もしない／auth_role がエラー・役がある（ふつうの人）→ 何もしない／店の端末（auth_kiosk_org_id が値を返す）→ 何もしない／
//   運営の人（今ある /api/auth/ops-self＝本人が有効な運営者かの真偽だけ）→ 何もしない／どれかが読めない → 何もしない。全部読めて、どれでもないときだけログアウトする。
//   ログアウトは「ログアウト」のボタン（/auth/signout）と同じ＝その人の全部の端末のセッションを切る（所属が無いので、ほかの端末でも使える画面は無い）。
import type { SupabaseClient } from "@supabase/supabase-js";
import { noAccessOf } from "./no-access";

/** 所属の無い人と確かめられたら、その人の auth の id（それ以外・分からないときは null） */
export async function noAccessUserIdOnClient(supabase: SupabaseClient): Promise<string | null> {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const { data: role, error: eRole } = await supabase.rpc("auth_role");
    if (eRole || (role ?? null) !== null) return null;
    const { data: kioskOrg, error: eKiosk } = await supabase.rpc("auth_kiosk_org_id");
    if (eKiosk || (kioskOrg ?? null) !== null) return null;
    const r = await fetch("/api/auth/ops-self", { cache: "no-store" });
    const j = (await r.json().catch(() => ({}))) as { ops?: boolean };
    const opsRead = r.ok && typeof j.ops === "boolean";
    return noAccessOf({ hasUser: true, roleRead: true, role: null, kioskRead: true, isKiosk: false, opsRead, isOps: j.ops === true, isDemoUser: false }) ? user.id : null;
  } catch { return null; }
}

/** 印つきで開かれたログインの画面から呼ぶ。所属の無い人と確かめられたときだけログアウトして true（＝訳の文を出す）。それ以外は何もせず false */
export async function signOutIfNoAccess(supabase: SupabaseClient): Promise<boolean> {
  const uid = await noAccessUserIdOnClient(supabase);
  if (!uid) return false;
  try {
    const { data: { session } } = await supabase.auth.getSession();
    if (session && session.user.id !== uid) return false; // 確かめている間に同じ画面から別の人がログインした＝その人には触らない
    await supabase.auth.signOut();
  } catch { /* 消せなくても文は出す */ }
  return true;
}
