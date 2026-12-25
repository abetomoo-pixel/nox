import { redirect } from "next/navigation";
import { mig0201iOn } from "@/lib/nox/rules-0175/flag"; // ★0201i
import { staffNoticePendingOf } from "@/lib/nox/notices/pending-server";
import BrandLogo from "@/components/ui/brand-logo"; // ★便 SH-UI-a A-2: ロゴ（Concept 2 改）
import { cookies, headers } from "next/headers"; // ★便 E（0196 用）: cookie nox_kiosk_person
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import { noRoleLoginPath } from "@/lib/nox/auth/no-access-server"; // ★食い違い 62 の★5
import { rules0175On } from "@/lib/nox/rules-0175/flag"; // ★追補 3 R-8
import PendingBell from "@/components/nox/pending-bell"; // ★便 SH-UI-c2 C2-13 ④
import { roleLabelOf } from "@/lib/nox/rules-0175/roles"; // ★追補 3 R-8（裁定425 候補）: 「管理者」
import Link from "next/link";
import { TabBar, type NavGroup } from "@/components/ui/nav";
import { HeaderGear, UserChip } from "@/components/ui/header-chips";
import HelpEntry from "@/components/nox/help/help-entry"; // ★ヘルプの入口（2 本目・12/10 夜便・下書き）: 帯の「？」（店の端末で本人として入っている間は出さない） // ★N4（裁定275 追補2）: ヘッダー右＝歯車＋「登録名｜役割」
import { GEAR_LABEL, GEAR_GROUP_LABEL, splitNav } from "@/lib/nox/ui/nav-tabs";
import SideNav from "@/components/ui/side-nav";
import BillingBanner from "@/components/ui/billing-banner";
import { trialReminderOf, trialReminderTextOf } from "@/lib/billing/trial-reminder"; // ★裁定475 追補1 の 2: お試しの終了の案内（7 日前・前日）
// ★夜間便 N7-2（裁定273-6）: デモ org＝帯＋「初期状態に戻す」・/setup へ飛ばさない・導線（ご契約ほか）を隠す
import DemoBanner from "@/components/ui/demo-banner";
import { DemoProvider } from "@/lib/nox/demo/context";
import { TERMS_VERSION, termsGateAppliesOf, termsGateRedirectOf } from "@/lib/nox/terms"; // ★0172（裁定351・便 P172）: 本番 org の同意ゲート
import { castRegisterEntryOf } from "@/lib/nox/register/cast-entry-server"; // ★便 P173（裁定389）: cast の入口＝店端末 or 自分のスマホ
import { isSetupPath, setupGateRedirectOf } from "@/lib/nox/setup/gate"; // ★便 SU（M-37）: /setup は専用の殻・未完の店は /setup へ
import OffDutyWhereMark from "@/components/nox/off-duty-where-mark"; // ★0367: 出勤の柵の断りの字の出し分け（字だけ・柵は触らない）
import { offDutyWhereOf, punchSelfOnlyOf } from "@/lib/nox/punch/self-only"; // ★0367
import KioskPersonGuard from "@/components/nox/kiosk-person-guard"; // ★便 M5 M-49: キオスクからの本人ログイン＝無操作 N 分で戻す
import { kioskPersonIdleMinutesOf } from "@/lib/nox/kiosk/person-login"; // ★便 M5 M-49
import { kioskCastPathOkOf, kioskPersonNavOf } from "@/lib/nox/rules-0175/kiosk"; // ★裁定469（M-128）★食い違い #43: kioskCastPathOkOf
import { kioskCastCloseOkOf } from "@/lib/nox/nav/page-gate"; // ★食い違い #43
import { KIOSK_PERSON_COOKIE, kioskNavOf, kioskPersonMustLeaveOf, parseKioskPersonCookie } from "@/lib/nox/kiosk/person-session"; // ★便 E（0196 用＝裁定448 B 方式）
import { mig0196On, mig0199On } from "@/lib/nox/rules-0175/flag"; // ★便 E ★0199（裁定466・M-125）★0200（裁定472＝staff も出勤中だけ）
import * as t from "@/lib/nox/ui/theme";
import { StoreHoursProvider } from "@/components/ui/store-hours-context"; // ★M-145: 時刻の選択の既定（営業開始・終了・切替時刻）
import { storeHoursOf } from "@/lib/nox/time/store-hours-server";
import { registerVisibilityServerOf } from "@/lib/nox/register/register-visibility-server"; // ★M-158／M-159: レジの出し分けは 1 つの関数
import { castRegisterGuideOf } from "@/lib/nox/register/cast-register-guide"; // ★2026-11-19 昼（相談役 ②）: レジを使えない cast の案内
import CastRegisterGuidePanel from "@/components/nox/cast-register-guide";
import { mig0200On } from "@/lib/nox/rules-0175/flag";
import { storeDecidesPunchOf } from "@/lib/nox/shift/punch-mode";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203（2 号店の段 1・段 2）
import { needsSetupOf, pendingSetupStoresOf, setupGateTargetOf, storeSwitchShownOf } from "@/lib/nox/store/current"; // ★SETUPPW 版 2: setupGateTargetOf
import { currentStoreIdOf } from "@/lib/nox/store/current-server";
import { deniedHrefOf } from "@/lib/nox/nav/denied"; // ★食い違い 45
import StoreSwitcher from "@/components/nox/store-switcher";

// 店側エリア（register/shift/report/master）の layout。auth_role() rpc は「ここで1回/リクエスト」のみ。
// cast は原則 /mine へ（利便のためのリダイレクト・真の防御はパターン2 RLS＝checks 系 0行）。
// F3g: キャスト会計（mig0039）＝有効 cast（auth_cast_can_register）のみ /register を許可し、
//   shift/report/master 等は引き続き /mine へ。真の防御は会計 RLS/RPC の cast 2段ゲート（ここは表示制御）。
// D1a: 配下ページを .nox-dark 化したためシェルもダーク化（DS2'＝中間状態を作らない）。給与/マスタ tab は
//   isManagerUp のみ（staff 非表示＝真の防御は各 RPC の service_role/owner 限定・ここは表示ナビ）。
// F3b-A: 顧客 tab は owner/manager＋staff∧can_crm（server 導出・真の防御は customer_* RPC の可視ガード）。
export default async function ManageLayout({ children }: { children: React.ReactNode }) {
  const { role, roleRaw } = await getSessionRole();
  if (!role) redirect(await noRoleLoginPath()); // ★食い違い 62 の★5（相談役 2026-11-28 15:25）: 所属の無い人だけ印つきの /login へ（ほかは今までどおり /login・役の判定は今のまま）
  const supabase = await createClient();
  // ★追補 3 R-8（裁定425 候補・0175 v2 ★28）: 管理者＝role は 'owner'（auth_role が写す）・roleRaw が 'admin'。オーナー限定 4 つ（ここでは「ご契約」の導線と課金バナーの復帰導線）は本来の役割で見る。フラグ false＝従来の role
  const isOwnerRaw = rules0175On() ? roleRaw === "owner" : role === "owner";
  const roleJa = rules0175On() ? roleLabelOf(roleRaw ?? role) : t.roleLabelJa(role as string);

  // F3g: cast のエリア制御。有効 cast は /register のみ通し、他パスは /mine へ。
  // ★0199（裁定466・M-125・MIG_0199 配下）: キオスクの本人セッションの cast＝/register だけ（店端末なので cast_register_device は見ない＝F3g の device 判定を通さない・他のパスは /register へ・取消・合算・締め解除・売掛・値引きは RPC が cast 不可のまま）
  const kioskPersonCast = mig0196On() && mig0199On() && role === "cast" ? parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value) : null;
  // ★食い違い #43（相談役 11/26 22:10 の段イ）: 締めの許可（auth_cast_close_ok）がある本人のキャストは /report（日報の締め）にも入れる＝関数 daily_report_close は前から本人セッションを通す
  const kioskCastClose = kioskPersonCast ? await kioskCastCloseOkOf(supabase) : false;
  if (kioskPersonCast) { const pn = (await headers()).get("x-pathname") ?? ""; if (!kioskCastPathOkOf(pn, kioskCastClose)) redirect("/register"); }
  let castReg = !!kioskPersonCast;
  // ★2026-11-19 昼（相談役 ②）: レジを使えない cast に卓の一覧（「使用中 0／6卓」と空席の並び）の代わりの案内を出す＝権限の判定（auth_register_access）はそのまま・表示だけ。
  //   店の端末の本人セッション＝出勤前（off_duty）と許可なし（締めの許可だけの人が「日報」のタイルから回された）・自分のスマホ＝/register の出勤前。
  let castGuideAccess: { allowed: boolean; reason: string | null } | null = null;
  if (kioskPersonCast && mig0200On()) { const { data: ga } = await supabase.rpc("auth_register_access"); const a = (ga ?? null) as { allowed?: boolean; reason?: string | null } | null; castGuideAccess = { allowed: a?.allowed === true, reason: a?.reason ?? "forbidden" }; }
  if (role === "cast" && !kioskPersonCast) {
    // ★便 P173（裁定389・0173）: ON のキャストは /register（開卓・注文・会計）と /report（日次の締め）だけ。店設定「操作端末」が店端末のみ（登録済みのレジ端末あり）なら本人セッションは通さない（店端末＝kiosk-register）
    const pathname = (await headers()).get("x-pathname") ?? "";
    const onRegister = pathname === "/register" || pathname.startsWith("/register/") || pathname === "/report" || pathname.startsWith("/report/");
    if (onRegister) {
      const e = await castRegisterEntryOf(supabase);
      castReg = e.allowed;
      if (!castReg && e.reason === "off_duty" && (pathname === "/register" || pathname.startsWith("/register/"))) { castGuideAccess = { allowed: false, reason: "off_duty" }; castReg = true; } // ★2026-11-19 昼（相談役 ②）: スマホの出勤前も /mine へ戻さず同じ案内（日報は今のまま /mine へ）
      // ★便 M5 M-40 (c)（2026-10-30）: 通さない理由を /mine に持って行く（黙って戻さない）＝/mine が「この店ではキャストのレジ操作は使いません」等を出す
      if (!castReg) redirect(`/mine?denied=register&why=${e.reason ?? "not_allowed"}`);
    }
    if (!(onRegister && castReg)) redirect("/mine");
  }

  // 段0R その2: トップバーのサブ行に出す店名（aaa の .brand span）。既存 stores の RLS 読取1本。
  //   ★裁定269-5／270-1: 同じ読取に settings_json を足し、owner かつ setup_done !== true の店があれば /setup へ（1 条件・/setup 自身は除外）。
  //     ★357（2026-11-27）: 対象は便 SU (3) で広げた＝未完の店がある会社は owner／manager／staff とも /setup へ（下の needsSetupOf・cast とデモは通す）。既存店は 0147 の埋め戻しで setup_done=true＝不変。
  const { data: storeRows } = await supabase.from("stores").select("name, settings_json, punch_methods").order("name");
  let storeLabel = (storeRows?.[0]?.name as string | undefined) ?? "店舗";
  // ★0203（2 号店の段 2・相談役 21:40 の ■2-e）: オーナーの今見ている店（旗 false＝null＝今のまま）。店名は今見ている店の名前
  const multi = mig0203On() ? ((await supabase.from("stores").select("id, name, settings_json").order("name")).data ?? []).map((r) => ({ id: r.id as string, name: r.name as string, setupDone: ((r.settings_json as Record<string, unknown> | null)?.setup_done) === true })) : [];
  const curStoreId = mig0203On() ? await currentStoreIdOf(supabase) : null;
  const curStore = curStoreId ? multi.find((s) => s.id === curStoreId) ?? null : null;
  if (curStore) storeLabel = curStore.name;
  const castGuide = castGuideAccess ? castRegisterGuideOf({ ...castGuideAccess, storeDecidesPunch: storeDecidesPunchOf((storeRows?.[0]?.settings_json ?? null) as Record<string, unknown> | null) }) : null; // ★2026-11-19 昼（相談役 ②）
  // ★N7-2: デモ org の判定＝orgs.is_demo（RLS orgs_select＝自 org 1 行・読取 1 本。0149 ★1 の列）
  const { data: orgRow } = await supabase.from("orgs").select("is_demo").limit(1).maybeSingle();
  const isDemo = orgRow?.is_demo === true;
  // ★0172（裁定351・便 P172）: 本番 org の開通ゲート＝現行版（TERMS_VERSION）の同意が無ければ /terms/accept へ（デモ org は RPC が常に true＝読取 1 本・owner 以外も案内画面へ）。
  //   置き場＝org 読取の直後（裁定351 案）。真の防御は RPC terms_accept（owner のみ・冪等）＝ここは導線。
  //   ★案ア（12/3 17:19 の決め・12/9 の束で積む）: 回すのはオーナーだけ（店長・スタッフ・キャスト・キオスクの本人セッションは通す）
  if (!isDemo && termsGateAppliesOf(role, mig0196On() && !!parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value))) {
    const { data: termsOk } = await supabase.rpc("terms_accepted_version_ok", { p_version: TERMS_VERSION });
    const to = termsGateRedirectOf(isDemo, termsOk === true, (await headers()).get("x-pathname") ?? "");
    if (to) redirect(to);
  }
  // ★便 SU（M-37 (3)・2026-10-30）: setup_done=false の店がある org は owner だけでなく manager／staff も他画面へ行けない＝/setup へ戻す（cast は上で /mine・デモは除外＝N7-2 ②）。
  //   /setup は manager／staff には案内（オーナーが終えるまで）＝page.tsx。判定は純関数 setupGateRedirectOf（verify:nox-su）。
  const pathnameSU = (await headers()).get("x-pathname") ?? "";
  {
    const needsSetup = needsSetupOf({ flag: mig0203On(), setupDone: (storeRows ?? []).map((r) => ((r.settings_json as Record<string, unknown> | null)?.setup_done) === true) }); // ★0203（■2-d）: 旗 true は「どの店も初期設定の前」のときだけ（店が 1 つなら今と同じ）
    const to = setupGateRedirectOf({ role, isDemo, needsSetup, pathname: pathnameSU });
    if (to) redirect(setupGateTargetOf(to, { flag: mig0203On(), role, curStoreId: curStore?.id })); // ★SETUPPW 版 2（案 A）: オーナーは今見ている店の /setup?store=…（店の指定の無い /setup にしない）
    // ★0203（■2-d）: オーナーが初期設定の前の店を見ているときは、その店の /setup へ（ほかの店の画面は使える）
    if (!to && curStore && !curStore.setupDone && role === "owner" && !isDemo && !isSetupPath(pathnameSU)) redirect(`/setup?store=${curStore.id}`);
  }
  // ★便 SU（M-37 (1)）: /setup は通常の画面殻（左ナビ・上部バー）の外＝正本 docs/handoff/mock/setup_v5.html と同じ専用レイアウト（殻は setup-wizard が描く）
  if (isSetupPath(pathnameSU)) {
    return (<div className="nox-dark nox-setup-page" data-setup-shell="1"><DemoProvider isDemo={isDemo}>{children}</DemoProvider></div>);
  }

  const isManagerUp = role === "owner" || role === "manager";

  // 課金失効バナー（課金 app 設計書 v1 §6）＝zero-arg ラッパの否定で判定。
  //   ★org_billing の RLS SELECT は owner 限定（mig0087）＝行を読む実装だと owner にしか出ない。
  //     本ラッパは authenticated 全員に grant されており boolean しか返さない＝
  //     全ロールに告知でき、かつ課金情報は漏れない。述語は RPC ゲート94本と同一＝表示と実挙動が食い違わない。
  // ★N4（裁定275 追補2-2）: 「登録名｜役割」＝自分の users 行（RLS users_select＝auth_user_id = auth.uid() の 1 行・読取 1 本）
  const { data: { user: authUser } } = await supabase.auth.getUser();
  const { data: meRow } = await supabase.from("users").select("id, name, email, photo_updated_at").eq("auth_user_id", authUser?.id ?? "").maybeSingle(); // ★0162（裁定329・便 M5-1）: +id／photo_updated_at（自分の写真＝UserChip）
  const meName = (meRow?.name as string | null) ?? null;
  const meEmail = (meRow?.email as string | null) ?? authUser?.email ?? null;
  const { data: billingWritable } = await supabase.rpc("auth_org_billing_writable");
  const billingLocked = billingWritable === false;
  const { data: myStoreId } = await supabase.rpc("auth_store_id"); // ★M-145
  const storeHours = await storeHoursOf(supabase, (curStoreId ?? (myStoreId as string | null)) ?? null); // ★0203: 今見ている店（旗 false＝auth_store_id のまま）
  // ★裁定589-g（12/7 夜・R2a）: ナビの「シフト」の赤い点（公開の押し忘れ・束 H）は外した＝公開の段が無い（読みの SELECT 2 本も無くなる）
  const pendingSetup = pendingSetupStoresOf({ flag: mig0203On(), role: role as string, stores: multi }); // ★0203（■2-d）: 初期設定の前の店の案内（2 店以上の owner）
  // ★裁定475 追補1 の 2（2026-11-10）: お試しの案内（オーナーだけ＝org_billing の RLS SELECT は owner 限定）。7 日前から帯・前日は強め・終了後は失効の帯の文言をお試し用に。デモは出さない。
  let trialNote: string | null = null; let trialEnded = false;
  if (isOwnerRaw && !isDemo) {
    const { data: bRow } = await supabase.from("org_billing").select("status, trial_ends_at, stripe_subscription_id").maybeSingle();
    const r = trialReminderOf(bRow as { status?: string | null; trial_ends_at?: string | null; stripe_subscription_id?: string | null } | null);
    if (r && !billingLocked) trialNote = trialReminderTextOf(r);
    trialEnded = billingLocked && !!bRow && !bRow.stripe_subscription_id && !!bRow.trial_ends_at && (bRow.status === "trialing" || bRow.status === "inactive");
  }
  let staffCrm = false;
  let staffShift = false; // ★裁定381（GV-B W-10）: staff のシフトは can_shift（auth_staff_can_shift）で出し分け＝/shift の redirect と同じ述語
  let staffRegister = true; // ★便 M5 M-43（2026-10-30）: staff の会計権限 can_register（auth_staff_can_register）＝OFF ならレジをナビに出さず /register は /dashboard へ（RLS で伝票が隠れた「使用中 0／6・全席空席」の誤表示を出さない＝シフト権限と同じ型）
  if (role === "staff") {
    const [{ data }, { data: sh }, regVis] = await Promise.all([supabase.rpc("auth_staff_can_crm"), supabase.rpc("auth_staff_can_shift"), registerVisibilityServerOf(supabase, role)]);
    staffCrm = data === true;
    staffShift = sh === true;
    // ★M-158／M-159（2026-11-11）: レジを出すかは 1 つの関数（ホームのクイック操作と同じ）＝can_register ∧ 出勤中（★0200 裁定472＝auth_register_access）
    staffRegister = regVis.show;
    const pathnameReg = (await headers()).get("x-pathname") ?? "";
    if (!staffRegister && (pathnameReg === "/register" || pathnameReg.startsWith("/register/"))) redirect(regVis.note ? "/dashboard" : deniedHrefOf("register")); // ★M-43: 権限が無ければ画面に入れない（★0200: 出勤中でなくても）・★食い違い 45: 案内の 1 行が無い人（会計の許可が無い）はホームに理由の 1 行
  }
  // ★0201i（裁定486）: お知らせの件数＝未確認・未回答（スタッフ・宛先の店長）
  const noticePending = mig0201iOn() && (role === "staff" || role === "manager") ? await staffNoticePendingOf(supabase, role).catch(() => 0) : 0;
  // ★UI刷新v2 段N（正本 nox-nav-redesign-mock-v2.html）: 5群構成へ再編。
  //   ★ルート/URL/ページ実体/role ゲートは完全不変＝並び・群見出し・ラベルだけを変えた
  //     （項目集合も現行と同一。モックの「受付/イベント/ポイント/権限設定/ヘルプ」等は作らない）。
  //   群見出しは表示のみ（クリック不可・折り畳みなし）。ホームは群外の先頭。
  //   有効 cast はレジのみ（他タブは踏んでも layout が /mine へ戻す＝混乱を避け1本に絞る）＝従来どおり。
  const groups: NavGroup[] = role === "cast"
    ? [{ label: null, items: kioskPersonCast ? [{ href: "/register", label: "レジ" }, ...(kioskCastClose ? [{ href: "/report", label: "日報" }] : [])] /* ★0199（裁定466・M-125）: 本人セッションの cast＝レジだけ（★食い違い #43：締めの許可があれば日報も） */ : [{ href: "/register", label: "レジ" }, { href: "/report", label: "日報" }] }] // ★便 P173（裁定389）: 日次の締め
    : [
        { label: null, items: [{ href: "/dashboard", label: "ホーム" }] },
        { label: "営業", items: [
          ...(role !== "staff" || staffRegister ? [{ href: "/register", label: "レジ" }] : []), // ★便 M5 M-43: staff は can_register のみ
          { href: "/report", label: "日報" },
          // ★裁定275 追補（2026-09-18・z2）: 在庫は営業群（レジ・日報の下）＝≤899 の「その他」でも先頭側に出る（既存画面 /master/stock・URL 不変・manager 以上）
          ...(isManagerUp ? [{ href: "/master/stock", label: "在庫" }] : []),
        ] },
        { label: "スタッフ", items: [
          ...(isManagerUp || staffShift ? [{ href: "/shift", label: "シフト" }] : []), // ★裁定381: staff は can_shift のみ
          // 文言統一（Agoora 裁定確定）: 旧称を廃し「キャスト」表記に統一
          ...(isManagerUp ? [{ href: "/casts", label: "キャスト" }, { href: "/staff", label: "スタッフ" }, { href: "/payroll", label: "給与" }] : []),
          ...(role === "staff" ? [{ href: "/staff/me", label: "勤怠" }] : []), // ★0172（裁定356・便 P172）: スタッフ本人の勤怠・報酬（読取のみ）
        ] },
        { label: "顧客", items: [
          ...(isManagerUp || staffCrm ? [{ href: "/customers", label: "顧客" }] : []),
        ] },
        { label: "分析", items: [
          ...(isManagerUp ? [{ href: "/analytics", label: "分析" }] : []),
          // R2-c（mig0099）: 領収書の発行台帳（RLS select も owner/manager 自店＝表示ナビと二重）
          ...(isManagerUp ? [{ href: "/receipts", label: "領収書" }] : []),
        ] },
        // ★裁定275（M12/M13）: 店舗群＝歯車の口（≤899 は歯車 Modal・900+ はサイドバー下部＝並びは従来どおり最後）。項目集合・role 条件は不変。
        { label: GEAR_GROUP_LABEL, gear: true, items: [
          ...(isManagerUp ? [{ href: "/master", label: GEAR_LABEL }] : []),
          { href: "/notices", label: noticePending > 0 ? `お知らせ（${noticePending}）` : "お知らせ" }, // ★0201i: 未確認・未回答の数
          // 監査ログは owner 限定（RLS も owner 限定＝mig0002・非 owner は 0行。ここは表示ナビ）
          ...(role === "owner" ? [{ href: "/audit", label: "監査" }] : []),
          // 課金（設計書 §6）: owner 限定＝org_billing の RLS SELECT も owner 限定・route も requireOwner
          ...(isOwnerRaw && !isDemo ? [{ href: "/billing", label: "ご契約" }] : []), // ★N7-2 ③: デモは Stripe の導線を隠す。★追補 3 R-8: 管理者には出さない（契約と請求はオーナーのみ）
        ] },
      ].filter((g) => g.items.length > 0); // 権限で空になった群は見出しごと出さない
  // ★便 E（0196 用＝裁定448 B 方式）: キオスクの本人セッション（cookie nox_kiosk_person）＝ナビを 7 つ（レジ／打刻／予約／シフト／在庫／顧客／日報）に絞り、歯車とホームは出さない。
  //   owner／cast の cookie は通さない（/kiosk へ＝防御の二重・真の防御は RLS と RPC）。フラグ false の間は cookie を見ない（従来どおり）。
  const kioskPerson = mig0196On() ? parseKioskPersonCookie((await cookies()).get(KIOSK_PERSON_COOKIE)?.value) : null;
  if (kioskPerson && kioskPersonMustLeaveOf(role)) redirect("/kiosk?person=deny");
  // ★M-119（2026-11-06・裁定460）: 本人セッションも通常ログインと同じページ・権限・部品。★裁定469（M-128・2026-11-09＝460 改）: 帯のナビだけ ホーム／レジ／シフト／在庫／日報 に絞る（kioskPersonNavOf・cast はレジだけ＝裁定466）＝kioskNavOf（端末セッション専用の名残）は使わない
  void kioskNavOf;
  const navGroups: NavGroup[] = kioskPerson ? kioskPersonNavOf(role as string, { crm: staffCrm, shift: staffShift, register: staffRegister, castClose: kioskCastClose }) : groups;
  const kioskPersonOn = !!kioskPerson && (role === "manager" || role === "staff" || (mig0199On() && role === "cast")); // ★0199（裁定466・M-125）
  return (
    /* ── E2（2026-08-17）: 共通シェルを mock/pages-2026-08 の骨格へ寄せた（presentation-only）──
       モック構造＝`.app{grid:238px minmax(0,1fr)}` の**左列にサイドバー（全高）**、
       **右列に topbar＋content** を積む（＝トップバーはサイドバーの右にだけ架かる）。
       これに合わせて DOM を `.nox-layout > (aside.nox-side | div.nox-mainwrap > header.nox-tb + main.nox-mainarea)`
       へ組み替え、ブランドを**トップバーからサイドバー上部へ移設**・サイドバー脚（.nox-sidefoot）を追加した。
       ★ルート・URL・role ゲート・nav の項目集合・groups の組み立ては1文字も変えていない
         （上の groups 計算・redirect・rpc 呼び出しは E2 で非改変＝差分は殻のみ）。
       ★≤900 は従来どおりサイドバーを CSS で隠し TabBar のボトムタブが出る。
         モックは SP でサイドバーを「アイコン列の上部固定バー」に変えるが、**NOX は既存の
         ボトムタブを維持する**＝ナビの構造そのものを変えないため（E2 の意図的な非追随・ガイド §8 に記録）。 */
    <div className="nox-dark" style={t.appBg} data-kiosk-person={kioskPersonOn ? "1" : "0"}>{/* ★M-119: 本人セッション＝帯を上に固定（globals.css で本体に余白） */}
      <div className="nox-layout">
        {/* 900+ のサイドバー＝段N の5群をそのまま描く（モックに無い項目は作らない）。
            ★レーン④a-4: 現在地ハイライトとアイコンのため client 部品 SideNav へ切り出した。
              渡す groups は上で組んだものそのまま＝項目集合・順序・role ゲートは非改変。
            ★E2: ブランド（店名）と脚の表示だけを props で渡す＝ナビのロジックには触れない。 */}
        <SideNav groups={navGroups} storeLabel={storeLabel} homeHref="/" />{/* ★便 SH-UI-b2 B2-2 */}
        <div className="nox-mainwrap">
          <header className="nox-tb">
            {/* モック topbar は「左＝パンくず（営業 / レジ）・右＝管理者チップ（A 管理者 店名）」。
                ★NOX は各ページが自前の見出しを持ち、パンくずに相当するデータを持たないため**左は空**に留める
                  （パンくずを作るとナビの情報を増やすことになり E2 の presentation-only を外れる）。
                ★店名は**サイドバーの brand**（モックと同じ「N / NOX / CLUB NOX」）に置いたので
                  topbar には出さない＝同じ情報を2箇所に出さない。
                右は従来どおりロール表示＋ログアウト＝モックの管理者チップ位置と一致。 */}
            {/* ★裁定275 追補2-2（N4）: ヘッダー左＝ロゴ（ホームへ）＋店舗名。900+ はサイドバーに同じ brand があるため CSS で隠す（同じ情報を 2 箇所に出さない＝仮決め） */}
            <Link href="/" className="crumb nox-tb-brand" aria-label="ホームへ" data-brand-home="/"><BrandLogo height={22} /><small>{storeLabel}</small></Link>{storeSwitchShownOf({ flag: mig0203On(), role: role as string, storeCount: multi.length }) && <StoreSwitcher stores={multi} currentId={curStoreId} />}{/* ★0203（■2-e）: 2 店以上の owner だけ */}{/* ★便 SH-UI-b2 B2-2: ロゴ＝ホーム（/＝role で振り分け） */}{/* ★便 SH-UI-a A-2: ロゴ */}
            <div className="acts">
              {!kioskPersonOn && <HelpEntry role={role as string} />}{/* ★ヘルプの入口（2 本目）: 決め v77＝店の殻・デモに出す・店の端末には出さない・★版 2: 役で絞る */}
              {/* ★裁定275 追補2-2（N4）: 右＝歯車（マスタ・監査・ご契約＝gear 群・cast／staff は項目 0＝描かない）＋「登録名｜役割」（自分の情報＋ログアウト）。POST /auth/signout は不変 */}
              {role !== "cast" && <PendingBell storeId={null} />}{/* ★便 SH-UI-c2 C2-13 ④: ベル＝未処理の合計（/api/home/pending＝HOME のカードと同じ数）・押すと HOME の要承認カードへ */}
              <HeaderGear groups={splitNav(navGroups, ["/dashboard", "/register", "/report", "/shift"]).gearGroups} />
              <UserChip name={meName} email={meEmail} isOwner={role === "owner"} roleJa={roleJa} storeLabel={storeLabel} meId={(meRow?.id as string | null) ?? null} mePhotoAt={(meRow?.photo_updated_at as string | null) ?? null} canPhoto={role !== "cast" && !kioskPersonOn} editHref={role !== "cast" ? "/staff/me/profile" : null} kioskPerson={kioskPersonOn} isDemo={isDemo} />{/* ★0162（便 M5-1）: 本人の写真＝owner／manager／staff（cast は /mine）・デモは隠す */}
            </div>
          </header>
          <main className="nox-mainarea">
            {isDemo && <DemoBanner />}{/* ★N7-2 ①: デモ環境の帯＋初期状態に戻す */}
            {pendingSetup.length > 0 && <div className="nox-inset" style={{ margin: "8px 0", padding: "8px 12px", fontSize: 13 }} data-pending-setup={pendingSetup.length}>{pendingSetup.map((s) => <span key={s.id} style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{s.name} の初期設定がまだです。<a href={`/setup?store=${s.id}`} className="nox-link">初期設定へ</a></span>)}</div>}{/* ★0203（■2-d）: 済んだ店の画面は使える・初期設定の前の店の入口（a＝読み直す移動） */}
            {billingLocked && <BillingBanner isOwner={isOwnerRaw} trialEnded={trialEnded} />}
            {trialNote && <div className="nox-alert" role="status" data-trial-reminder="1">{trialNote} <Link href="/billing" className="nox-link" style={{ fontWeight: 700 }}>ご契約の手続きへ</Link></div>}{/* ★追補 3 R-8: 復帰導線（ご契約）はオーナー本人だけ */}
            <DemoProvider isDemo={isDemo}><StoreHoursProvider value={storeHours}>{castGuide ? <CastRegisterGuidePanel guide={castGuide} kiosk={!!kioskPersonCast} /> : children}</StoreHoursProvider></DemoProvider>
          </main>
        </div>
      </div>
      {/* 段N: SP（≤899）はボトムタブ4本（ホーム/レジ/シフト/キャスト）＋「その他」シート。
          cast は項目が レジ 1本のみ＝その他は出ない（従来と同一）。 */}
      {/* ★裁定275 追補2-1（N4）: 下タブ 5 本＝ホーム／レジ／日報／シフト／メニュー（残り＋お知らせ）。歯車はヘッダー右へ */}
      <TabBar groups={navGroups} spPriority={["/dashboard", "/register", "/report", "/shift"]} hideSide />
      <OffDutyWhereMark where={offDutyWhereOf(punchSelfOnlyOf((storeRows?.[0]?.settings_json ?? null) as Record<string, unknown> | null, storeRows?.[0]?.punch_methods), role)} />{/* ★0367: 出勤の柵に当たるのはスタッフとキャスト（自店 1 つ）だけ */}
      <KioskPersonGuard idleMinutes={kioskPersonIdleMinutesOf(storeRows?.[0]?.settings_json) /* ★2026-11-13（相談役■2 c）: 店の設定に従う（3〜10 分・既定 10）＝3 分の上限（Math.min）はやめた */} role={role as string} name={meName} cookieOn={kioskPersonOn} /* ★356（12/8 小さい物）: 印が無くても cookie の本人セッションなら帯と無操作の戻しを出す */ />{/* ★裁定469（M-128）: 無操作 3 分で端末へ戻る（店設定が短ければ店設定） */}{/* ★便 M5 M-49: 印が無ければ描画 0 */}
    </div>
  );
}
