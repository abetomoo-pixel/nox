import { redirect } from "next/navigation";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★0203
import CastProvisionalsPanel from "@/components/nox/cast-provisionals-panel"; // ★枝 night1121-ops-v2
import { mig0202bOn } from "@/lib/nox/rules-0175/flag";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★M-169
import { okuriTiersOn } from "@/lib/nox/rules-0175/flag"; // ★裁定414 追補（0180）
import { trialCastColsOf } from "@/lib/nox/cast/trial-terms"; // ★0201c（裁定480）: 体入の個人の上書き 3 列
// ★裁定414 追補（0180）: okuri_tier はフラグ true のときだけ select（列が無い本番で落ちない）。string 型にして supabase-js の型パーサを通さない
const CAST_LOGIN_COLS: string = okuriTiersOn() ? "id, name, user_id, photo_updated_at, is_active, store_id, left_on, rank_id, joined_on, kind, employment, employment_valid_from, shift_request_mode, okuri_tier" : "id, name, user_id, photo_updated_at, is_active, store_id, left_on, rank_id, joined_on, kind, employment, employment_valid_from, shift_request_mode";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import CastsBoard from "./casts-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";

export const dynamic = "force-dynamic";

// キャスト管理（F3d 体入採用 UI・owner/manager のみ）。staff/cast は nav 非表示＋直打ちリダイレクト
// （真の防御は trials RLS owner/manager 限定＋trial_*/cast_create RPC ゲート）。
// 一覧は trials の直接 SELECT（RLS: owner=org 全店/manager=自店）。stores も同スコープ＝登録先候補。
export default async function CastsPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const supabase = await createClient();
  const { role } = await getSessionRole();
  if (role !== "owner" && role !== "manager") redirect(deniedHrefOf("casts")) /* ★M-169: レジではなくホームへ・理由を 1 行 */;
  const { data: trials } = await supabase
    .from("trials")
    .select("id, store_id, name, real_name, birthday, tier, rating, documents, memo, status, trial_date")
    .eq("status", "trial")
    .order("created_at", { ascending: false });
  const { data: stores } = await supabase.from("stores").select("id, name, settings_json").order("name"); // ★裁定300-2: 送り方式・ベース額（同じ 1 クエリ＝fetch +0）
  const { data: myStoreId0 } = await supabase.rpc("auth_store_id");
  const myStoreId = mig0203On() ? await currentStoreIdOf(supabase) : myStoreId0; // ★0203（■2-e）: オーナーは今見ている店（旗 false・owner でない＝auth_store_id のまま）
  // F3g' castログイン招待（mig0041）: cast の結線状態（user_id の有無のみ・RLS 自動スコープ）。
  // 段P: photo_updated_at（null=写真なし。実体パスは規約導出＝URL は保存しない）。
  // 段C2: is_active フィルタを client 側の「在籍/退店済み」タブで行うため .eq("is_active", true) を外した
  //   （RLS スコープは不変＝取れる範囲は従来どおり自店/自 org）。
  const { data: loginCasts } = await supabase
    .from("casts")
    .select(CAST_LOGIN_COLS + trialCastColsOf()) // ★裁定414 追補（0180）: okuri_tier はフラグ true のときだけ（列が無い本番で落ちない） // ★0154 D2／D6: 契約区分（報酬型の出し分け・区分変更）・★便 GV-C C-14f（裁定396）: 在籍区分
    .order("name");
  // D2-4（mig0083/0085）: 指名ランクの割当 UI 用。RLS は owner/manager のみ返す（料率系と同スコープ）。
  const { data: ranks } = await supabase.from("cast_ranks")
    .select("id, name, is_active, store_id").order("sort_order").order("name");
  // ★裁定193（B1・K7）: メール未登録 KPI＝配下 cast の users.email（RLS 実測 2026-09-09: owner/manager とも配下 cast 分は可読）。
  //   読取のみ・1 クエリ。email は KPI の判定にだけ使い、画面には出さない。
  const castUserIds = ((loginCasts ?? []) as unknown as unknown as { user_id: string | null }[]).map((c) => c.user_id).filter((v): v is string => !!v);
  const { data: castUsers } = castUserIds.length
    ? await supabase.from("users").select("id, email").in("id", castUserIds)
    : { data: [] as { id: string; email: string | null }[] };
  const emailByUser: Record<string, string | null> = Object.fromEntries(((castUsers ?? []) as { id: string; email: string | null }[]).map((u) => [u.id, u.email]));
  return (
    <>
    {mig0202bOn() && <CastProvisionalsPanel />}{/* ★枝 night1121-ops-v2（0202b 版 4・旗の後ろ）: 仮の登録 n 人 → 生年月日・本名 → 本登録／登録しない */}
    <CastsBoard
      isOwner={role === "owner"}
      emailByUser={emailByUser}
      stores={(stores ?? []) as { id: string; name: string; settings_json?: Record<string, unknown> | null }[]}
      myStoreId={(myStoreId as string | null) ?? ""}
      initialTrials={(trials ?? []) as Trial[]}
      initialLoginCasts={(loginCasts ?? []) as unknown as CastLogin[]}
      ranks={(ranks ?? []) as { id: string; name: string; is_active: boolean; store_id: string }[]}
    />
    </>
  );
}

export type Trial = {
  id: string; store_id: string; name: string; real_name: string | null; birthday: string | null;
  tier: string | null; rating: number | null; documents: Record<string, boolean> | null;
  memo: string | null; status: string; trial_date: string | null;
};

// 段C2: 退店済み（is_active=false）も取ってフィルタで出し分けるため is_active/store_id を追加。
// mig0074: left_on（退店日・date "YYYY-MM-DD"）。null=在籍中（CHECK casts_active_left_on_chk で is_active と一対一）。
export type CastLogin = { trial_wage?: number | null; trial_days?: number | null; trial_started_on?: string | null; /* ★0201c（裁定480）: 体入の個人の上書き＝フラグ true のときだけ select */ okuri_tier?: string | null; /* ★裁定414 追補（0180）: 送り区分＝フラグ true のときだけ select */ kind?: string | null; /* ★便 GV-C C-14f（裁定396）: 在籍区分 */ employment?: "委託" | "雇用" | null; employment_valid_from?: string | null; shift_request_mode?: "shift" | "off_only" | null; /* ★裁定337（0167） */ id: string; name: string; user_id: string | null; photo_updated_at: string | null; is_active: boolean; store_id: string; left_on: string | null; rank_id: string | null; joined_on: string | null };
