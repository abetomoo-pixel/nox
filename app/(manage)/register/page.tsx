import { createClient } from "@/lib/supabase/server";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★0203
import { getSessionRole } from "@/lib/nox/auth";
import { redirect } from "next/navigation";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★食い違い 45
import { registerVisibilityServerOf } from "@/lib/nox/register/register-visibility-server"; // ★M-159 追記
import RegisterBoard from "./register-board";
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { seatsVisibleOf } from "@/lib/nox/floor-kinds"; // ★0164（便 W5-2a）
import { castRegisterLevelOf } from "@/lib/nox/rules-0175/cast-register"; // ★裁定473
import { mig0201nOn } from "@/lib/nox/rules-0175/flag"; // ★0201n（相談役 C）: キャストの立場は register_cast_roster

export const dynamic = "force-dynamic";

// レジ（staff/manager/owner）。SELECT はパターン2（checks 系・seats）＋パターン3（products）＋casts。
// role は layout と React cache 共有＝auth_role() rpc は1回/リクエストを維持。
// F3a-3: 予約タブ（canonical の register 3タブ目）。表示は owner/manager/staff(can_crm)＝
// 表示制御は利便・真の防御は reservations RLS と予約 RPC ゲート。cast は layout で /mine へ。
export default async function RegisterPage() {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const supabase = await createClient();
  const { role } = await getSessionRole();
  // ★M-159 追記（2026-11-11・外部レビュー 4）: レイアウトは画面の移動で描き直さない＝layout の柵はホームのリンクからの移動で効かなかった（開卓で初めて off duty）。
  //   ページ自体で同じ判定（registerVisibilityServerOf）を通し、出せない人はホームへ（ホームに案内の 1 行）＝卓や人数を選ばせてから止めない。
  //   ★12/02（相談役）: 行き先のクエリ（reg を off にする札）は dashboard が読まない＝外した（案内の 1 行はホームが regVis.note で自ら出す）。
  //   直開き・再読み込みは layout の柵（クエリなしで /dashboard）が先に効く。ここはホームのリンクからの移動（layout を描き直さない）で効く柵＝行は残す。
  //   ★食い違い 45: 案内の 1 行（出勤前）が無い人＝会計の許可が無い人は、ホームに理由の 1 行（?denied=register）。判定は今のまま。
  if (role === "staff") { const rv = await registerVisibilityServerOf(supabase, role); if (!rv.show) redirect(rv.note ? "/dashboard" : deniedHrefOf("register")); }
  const isManagerUp = role === "owner" || role === "manager";
  const { data: seatsAll } = await supabase
    .from("seats")
    .select("id, name, kind, store_id")
    .eq("is_active", true)
    .order("sort_order");
  // ★0164（裁定334・便 W5-2a）: フロアの種別表示切替＝use_vip／use_counter が false の店はその種別の席タイルを出さない（席モデル・RPC・計算は不変・席の行は残る）
  const { data: storeFlags } = await supabase.from("stores").select("id, use_vip, use_counter");
  const seats = seatsVisibleOf((seatsAll ?? []) as { id: string; name: string; kind: string | null; store_id: string }[], (storeFlags ?? []) as { id: string; use_vip: boolean; use_counter: boolean }[]);
  // 純増⑦（mig0063）: タイル見出しのカテゴリ化＝products に category_id を1列追加＋カテゴリ一覧（active のみ）。
  const { data: products } = await supabase
    .from("products")
    // 段R2: reorder_point＝タイルの低在庫「残N」判定に使う（在庫 v1 mig0061 の列・presentation）。
    // mig0081: sort_order＝カテゴリ内の並び順（groupProducts が sort_order→name で並べる）。
    //   ★従来は .order("type") のみでカテゴリ内が実質不定だった。並びの決定は client 側
    //     （groupProducts）に一本化する＝kiosk（0059/0063 の RPC 経由）と同じ並び規則になる。
    // E8-1 #8: back_exempt_from_split＝キャストドリンク対象のタップ時判定（mig0069 の列・表示判定のみ）。
    .select("id, name, type, price, category_id, reorder_point, sort_order, back_exempt_from_split, track_stock") // ★0166（X-13-8・便 X-13b）: track_stock＝false は残数非表示
    .eq("is_active", true)
    .order("type");
  const { data: categories } = await supabase
    .from("product_categories")
    .select("id, name, sort_order")
    .eq("is_active", true)
    .order("sort_order")
    .order("name");
  // ★0201n（相談役 C）: キャストの立場＝register_cast_roster（5 列・自店・レジか締めの許可がある人だけ）から有効な人を 4 列で（貼った後は casts の RLS が自分の行だけ）。フラグ false＝従来
  const { data: casts } = role === "cast" && mig0201nOn()
    ? await (async () => { const { data: sid } = await supabase.rpc("auth_store_id"); const { data, error } = await supabase.rpc("register_cast_roster", { p_store_id: sid as string });
        return { data: error ? [] : ((data ?? []) as { id: string; name: string; photo_updated_at: string | null; rank_id: string | null; is_active: boolean }[]).filter((c) => c.is_active).map(({ id, name, photo_updated_at, rank_id }) => ({ id, name, photo_updated_at, rank_id })) }; })()
    : await supabase
    .from("casts")
    // 段P/R2: photo_updated_at＝指名チップと席タイルの着卓キャスト顔を写真にする（null=頭文字）。
    // ★B3 裁定210（#64）: rank_id＝ランク名の結線（cast_ranks は別 1 クエリ・読めたロールだけ描画）
    .select("id, name, photo_updated_at, rank_id")
    .eq("is_active", true)
    .order("name");
  // 予約タブの可視判定（staff は can_crm・cast は予約不可＝会計のみ）と予約作成先の店（自分の membership の店）
  const { data: canCrm } = role === "staff" ? await supabase.rpc("auth_staff_can_crm") : { data: false };
  const { data: myStoreId } = await supabase.rpc("auth_store_id");
  // ★0203（■2-e）: オーナーの今見ている店（旗 false・owner でない＝null＝今のまま）。他店の席・商品・カテゴリ・キャストを出さない
  const curStore = mig0203On() && role === "owner" ? await currentStoreIdOf(supabase) : null;
  const curIds = curStore ? await (async () => { const [p, c, k] = await Promise.all([supabase.from("products").select("id").eq("store_id", curStore), supabase.from("product_categories").select("id").eq("store_id", curStore), supabase.from("casts").select("id").eq("store_id", curStore)]); const ids = (r: { data: unknown }) => new Set(((r.data ?? []) as { id: string }[]).map((x) => x.id)); return { p: ids(p), c: ids(c), k: ids(k) }; })() : null;
  // ★裁定473（M-131）: キャスト本人のセッション＝段階（注文のみ＝会計タブを出さない）。会計できる卓（own）は RLS が卓を絞る（0200）
  const castLevel = role === "cast" ? (castRegisterLevelOf(((await supabase.from("stores").select("settings_json").limit(1).maybeSingle()).data?.settings_json ?? null) as Record<string, unknown> | null) === 2 ? 2 : 1) as 1 | 2 : null; // auth_cast_register_level は内部専用＝店の設定（RLS 自店）から読む
  return (
    <RegisterBoard
      seats={curStore ? (seats ?? []).filter((x) => x.store_id === curStore) : (seats ?? [])}
      products={curIds ? (products ?? []).filter((x) => curIds.p.has(x.id as string)) : (products ?? [])}
      categories={curIds ? (categories ?? []).filter((x) => curIds.c.has(x.id as string)) : (categories ?? [])}
      casts={curIds ? (casts ?? []).filter((x) => curIds.k.has(x.id as string)) : (casts ?? [])}
      isManagerUp={isManagerUp}
      showReserve={role !== "cast" && (isManagerUp || canCrm === true)}
      storeId={(curStore ?? (myStoreId as string | null)) ?? ""}
      castLevel={castLevel}
      keepsAll={isManagerUp || canCrm === true} /* ★裁定543-5（キープの行を読める人）: 自店のキープを全部読める人＝オーナー・店長・顧客の権限のあるスタッフ（RLS と同じ線・表示だけ） */
    />
  );
}
