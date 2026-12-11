// ★教訓142（2026-11-11 確定・相談役）＋夜便レーン 1: レイアウトに置いた柵は画面の移動（Link）では効かない（App Router はレイアウトを描き直さない）
//   ＝店側エリア（(manage)）の 3 つの柵を各ページの先頭で呼ぶ共通の関数に。中身は (manage)/layout.tsx と同じ判定（同じ純関数・同じ読取）。
//   ① キャストの入場＝キオスクの本人セッションは /register だけ（★食い違い #43：締めの許可があれば /report も）・自分のスマホは /register と /report だけ（castRegisterEntryOf を通らなければ理由つきで /mine）
//   ② 規約の同意＝本番 org で現行版の同意が無ければ /terms/accept（termsGateRedirectOf）
//   ③ 初期設定の未完＝setup_done=false の店がある org は /setup（setupGateRedirectOf）
//   レイアウトの柵は直開き（全体の読み込み）で効くので残す（二重でよい・真の防御はサーバ側＝RLS・RPC）。
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import { TERMS_VERSION, termsGateAppliesOf, termsGateRedirectOf } from "@/lib/nox/terms";
import { castRegisterEntryOf } from "@/lib/nox/register/cast-entry-server";
import { setupGateRedirectOf } from "@/lib/nox/setup/gate";
import { KIOSK_PERSON_COOKIE, parseKioskPersonCookie } from "@/lib/nox/kiosk/person-session";
import { mig0196On, mig0199On, mig0203On } from "@/lib/nox/rules-0175/flag";
import { needsSetupOf, setupGateTargetOf } from "@/lib/nox/store/current"; // ★0203（■2-d） ★SETUPPW 版 2: setupGateTargetOf
import { currentStoreIdOf } from "@/lib/nox/store/current-server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { kioskCastPathOkOf } from "@/lib/nox/rules-0175/kiosk"; // ★食い違い #43

const onPath = (p: string, base: string): boolean => p === base || p.startsWith(`${base}/`);

/** ★食い違い #43（相談役 11/26 22:10 の段イ）: 本人のキャストの締めの許可＝auth_cast_close_ok（自店 ∧ cast_can_close ∧ レジの許可 ∧ 出勤中・daily_report_close と report-board と同じ判定）。読取だけ */
export async function kioskCastCloseOkOf(supabase: SupabaseClient): Promise<boolean> {
  const { data: sid } = await supabase.rpc("auth_store_id");
  if (typeof sid !== "string") return false;
  const { data } = await supabase.rpc("auth_cast_close_ok", { p_store_id: sid });
  return data === true;
}

/** 店側エリアのページの先頭で呼ぶ（await managePageGate()）。通すときは何も返さない・止めるときは redirect（例外で抜ける） */
export async function managePageGate(): Promise<void> {
  const { role } = await getSessionRole();
  if (!role) redirect("/login");
  const supabase = await createClient();
  const pathname = (await headers()).get("x-pathname") ?? "";
  // ① キャストの入場
  if (role === "cast") {
    const kioskPersonCast = mig0196On() && mig0199On() ? parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value) : null;
    if (kioskPersonCast) {
      // ★食い違い #43: /report は締めの許可があるときだけ（それ以外は今までどおり /register へ）
      if (!kioskCastPathOkOf(pathname, onPath(pathname, "/report") ? await kioskCastCloseOkOf(supabase) : false)) redirect("/register");
    } else {
      if (!(onPath(pathname, "/register") || onPath(pathname, "/report"))) redirect("/mine");
      const e = await castRegisterEntryOf(supabase);
      if (!e.allowed) redirect(`/mine?denied=register&why=${e.reason ?? "not_allowed"}`);
    }
  }
  // ② 規約の同意・③ 初期設定の未完（デモ org は対象外＝レイアウトと同じ）
  const [{ data: orgRow }, { data: storeRows }] = await Promise.all([
    supabase.from("orgs").select("is_demo").limit(1).maybeSingle(),
    supabase.from("stores").select("settings_json"),
  ]);
  const isDemo = orgRow?.is_demo === true;
  // ★案ア（12/3 17:19 の決め・12/9 の束で積む）: 規約の同意の柵はオーナーだけ（レイアウトと同じ判定）
  if (!isDemo && termsGateAppliesOf(role, mig0196On() && !!parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value))) {
    const { data: termsOk } = await supabase.rpc("terms_accepted_version_ok", { p_version: TERMS_VERSION });
    const to = termsGateRedirectOf(isDemo, termsOk === true, pathname);
    if (to) redirect(to);
  }
  const needsSetup = needsSetupOf({ flag: mig0203On(), setupDone: (storeRows ?? []).map((r) => ((r.settings_json as Record<string, unknown> | null)?.setup_done) === true) }); // ★0203（■2-d）: 旗 true は「どの店も初期設定の前」のときだけ
  const toSetup = setupGateRedirectOf({ role, isDemo, needsSetup, pathname });
  if (toSetup) redirect(setupGateTargetOf(toSetup, { flag: mig0203On(), role, curStoreId: mig0203On() && role === "owner" ? await currentStoreIdOf(supabase) : null })); // ★SETUPPW 版 2（案 A）: レイアウトと同じ送り先
  // ★0203（■2-d）: オーナーが初期設定の前の店を見ているときは、その店の /setup へ
  if (mig0203On() && role === "owner" && !isDemo && !onPath(pathname, "/setup")) {
    const cur = await currentStoreIdOf(supabase);
    const { data: cs } = cur ? await supabase.from("stores").select("settings_json").eq("id", cur).maybeSingle() : { data: null };
    if (cs && ((cs.settings_json as Record<string, unknown> | null)?.setup_done) !== true) redirect(`/setup?store=${cur}`);
  }
}
