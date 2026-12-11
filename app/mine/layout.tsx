import { redirect } from "next/navigation";
import Link from "next/link";
import { StoreHoursProvider } from "@/components/ui/store-hours-context"; // ★M-145
import { storeHoursOf } from "@/lib/nox/time/store-hours-server";
import BrandLogo from "@/components/ui/brand-logo"; // ★便 SH-UI-a A-2: ロゴ（Concept 2 改）
import { getSessionRole } from "@/lib/nox/auth";
import { noRoleLoginPath } from "@/lib/nox/auth/no-access-server"; // ★食い違い 62 の★5
import { TabBar, type NavGroup } from "@/components/ui/nav";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/server";
// ★夜間便 N7-2（裁定273-6）: cast のマイページにもデモの帯を出し、写真アップロードの導線を隠す
import DemoBanner from "@/components/ui/demo-banner";
import { UserChip } from "@/components/ui/header-chips";
import HelpEntry from "@/components/nox/help/help-entry"; // ★ヘルプの入口（2 本目・12/10 夜便・下書き）: キャストのマイページの帯の「？」 // ★便 GV-C C-14h（X-13-2）
import { DemoProvider } from "@/lib/nox/demo/context";
import { mineSettingsOf } from "@/lib/nox/store/mine-settings"; // ★裁定326-8（便 M1-3）: ranking OFF の店はナビ項目を出さない
import { unreadCountOf } from "@/lib/nox/mine/notice-unread"; // ★2026-11-18 夜（相談役 ⑥ C-1）: ナビの件数は赤い丸（noticeNavLabelOf は使わない）
import { mig0201iOn } from "@/lib/nox/rules-0175/flag"; // ★0201i: ナビの件数＝未確認・未回答
import { noticePendingCountOf, type MyResponse, type RsvpAnswer } from "@/lib/nox/notices/response";
import { mineNavUnreadOf, noticeVisibleToCastOf, unreadNotifCountOf } from "@/lib/nox/people/notify-text"; // ★便 ON-3（0176 ★5 (d)(e)）: 通知の未読・宛先つき // ★裁定326-6（便 M2-3）: お知らせ未読数「お知らせ（N）」
import { resolveWishMode, wishNavLabelOf } from "@/lib/nox/mine/wish-mode"; // ★裁定326-7（便 M4-1）: 「シフト希望」／'off_only' は「休み希望」
import { castMineRegisterNavEntryOf } from "@/lib/nox/register/cast-entry-server"; // ★便 M5 M-44: ∧ 出勤中（duty_gate ON の店） // ★便 P173（裁定389）: レジ使用 ON ∧ 本人セッション可のときだけナビに「レジ」

// cast エリアの layout。auth_role() rpc は「ここで1回/リクエスト」のみ（F1f plan §2）。
// リダイレクトは利便のため・真の防御は RLS/RPC（cast 以外がすり抜けても DB は cast データを返さない…の逆も同様）。
export default async function MineLayout({ children }: { children: React.ReactNode }) {
  const { role } = await getSessionRole();
  if (!role) redirect(await noRoleLoginPath()); // ★食い違い 62 の★5（相談役 2026-11-28 15:25）: 所属の無い人だけ印つきの /login へ（ほかは今までどおり /login・役の判定は今のまま）
  if (role !== "cast") redirect("/register");
  const supabase = await createClient();
  const { data: myStoreId } = await supabase.rpc("auth_store_id"); // ★M-145: 時刻の選択の既定（営業開始・終了・切替時刻）
  const storeHours = await storeHoursOf(supabase, (myStoreId as string | null) ?? null);
  const { data: orgRow } = await supabase.from("orgs").select("is_demo").limit(1).maybeSingle(); // ★N7-2
  const isDemo = orgRow?.is_demo === true;
  // ★326-8: 自店の settings_json（cast の RLS で自店 1 行が読める＝mig0106）→ mine_settings。ranking OFF ならナビからランキングを外す（ページ側は /mine へ redirect）
  const { data: storeRow } = await supabase.from("stores").select("settings_json, name").limit(1).maybeSingle(); // ★便 GV-C C-14h: name＝自分の情報の「店舗」
  // ★便 GV-C C-14h（X-13-2）: ヘッダーのアカウント＝管理画面と同じ UserChip（登録名・役割・店舗＋ログアウト・≤900 は下からのシート）。users は RLS で自分の行
  const { data: { user: authUser } } = await supabase.auth.getUser();
  const { data: meRow } = await supabase.from("users").select("name").eq("auth_user_id", authUser?.id ?? "").maybeSingle();
  const ms = mineSettingsOf(storeRow?.settings_json);
  // ★裁定337（0167・便 X-13d-2b）: 自分の cast 行（auth_cast_id＝photo-card と同じ引き方・登録権限のある cast でも他人の行を拾わない）→「キャスト個別→店の既定」で解決
  const { data: myCastId } = await supabase.rpc("auth_cast_id");
  const { data: meCast } = myCastId ? await supabase.from("casts").select("shift_request_mode").eq("id", myCastId as string).maybeSingle() : { data: null };
  const wishMode = resolveWishMode((meCast as { shift_request_mode?: string | null } | null)?.shift_request_mode, ms.shift_request_mode);
  // ★326-6（便 M2-3）: 未読＝可視のお知らせ（RLS＝自店・audience all|cast）− 自分の既読（cast_notice_reads・RLS 本人）。0 は文言だけ
  const [{ data: noticeRows }, { data: readRows }, { data: notifRows }] = await Promise.all([
    supabase.from("notices").select(mig0201iOn() ? "id, cast_ids, rsvp, rsvp_at, rsvp_due" : "id, cast_ids"),
    mig0201iOn() ? supabase.from("notice_responses").select("notice_id, acked_at, rsvp").eq("subject_kind", "cast").eq("subject_id", (myCastId as string | null) ?? "00000000-0000-0000-0000-000000000000") : supabase.from("cast_notice_reads").select("notice_id"),
    supabase.from("cast_notifications").select("read_at").is("read_at", null).limit(200), // ★便 ON-3: 通知の未読（RLS 本人）
  ]);
  const visN = ((noticeRows ?? []) as unknown as { id: string; cast_ids?: string[] | null; rsvp?: boolean | null; rsvp_at?: string | null; rsvp_due?: string | null }[]).filter((n) => noticeVisibleToCastOf(n.cast_ids ?? null, (myCastId as string | null) ?? null));
  const unreadNotices = mig0201iOn()
    ? noticePendingCountOf(visN, new Map(((readRows ?? []) as unknown as { notice_id: string; acked_at: string | null; rsvp: RsvpAnswer | null }[]).map((r) => [r.notice_id, { acked_at: r.acked_at, rsvp: r.rsvp } as MyResponse])), Date.now()) // ★0201i: 未確認・未回答
    : unreadCountOf(visN.map((r) => r.id), ((readRows ?? []) as unknown as { notice_id: string }[]).map((r) => r.notice_id));
  const unread = mineNavUnreadOf(unreadNotices, unreadNotifCountOf((notifRows ?? []) as { read_at: string | null }[])); // ★便 ON-3: お知らせ（本人宛を含む）＋通知
  const regNav = await castMineRegisterNavEntryOf(supabase); // ★便 P173（裁定389）→ ★便 M5 M-44: 店 ON ∧ 自分のスマホ ∧ 本人の許可 ∧（duty_gate ON なら）出勤中
  // 段N: TabBar が群構造になったため1群（見出しなし）で渡す＝/mine の並び・挙動は完全に不変。
  //   spPriority は渡さない＝4項目をそのままボトムタブに並べる（従来どおり）。
  const groups: NavGroup[] = [{
    label: null,
    items: [
      { href: "/mine", label: "ホーム" }, // ★M-187（2026-11-12 Agoora）: 「マイ」→「ホーム」（スタッフ側の「ホーム」と揃える）
      { href: "/mine/wishes", label: wishNavLabelOf(wishMode) }, // ★裁定337: 解決値
      { href: "/mine/ranking", label: "ランキング" },
      { href: "/mine/notices", label: "お知らせ", badge: unread }, // ★2026-11-18 夜（相談役 ⑥ C-1）: 件数は赤い丸の数字（0 は出さない＝旧「お知らせ（n）」）
      ...(regNav.show ? [{ href: "/register", label: "レジ" }] : []), // ★便 P173（裁定389）: 店端末のみの店（登録済み端末あり）は出さない・★便 M5 M-44: 出勤前も出さない（理由は /mine の 1 行）
    ].filter((i) => i.href !== "/mine/ranking" || ms.ranking),
  }];
  return (
    <div className="nox-dark" style={t.appBg}>
      <div style={t.wrap}>
        <header className="nox-topbar">
          <Link href="/mine" aria-label="ホームへ" className="nox-brandlink" data-brand-home="/mine"><BrandLogo height={26} /></Link>{/* ★便 SH-UI-a A-2: ロゴ・★便 SH-UI-b2 B2-2: キャストのホーム（/mine）へ */}
          <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 8 }}>
            <HelpEntry role={role as string} />
            <UserChip name={(meRow?.name as string | null) ?? null} email={null} roleJa={t.roleLabelJa(role as string)} storeLabel={(storeRow?.name as string | undefined) ?? undefined} storeInLabel isDemo={isDemo} />{/* ★M-86: 「CLUB ACE ・ ひなの｜キャスト」 */}
          </span>
        </header>
        <main className="nox-main">
          {isDemo && <DemoBanner />}{/* ★N7-2 ① */}
          <DemoProvider isDemo={isDemo}><StoreHoursProvider value={storeHours}>{children}</StoreHoursProvider></DemoProvider>
        </main>
        <TabBar groups={groups} />
      </div>
    </div>
  );
}
