import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/nox/auth";
import DashboardBoard from "./dashboard-board"; // スタッフのホーム（今のまま）
import HomeBoard from "./home-board"; // ★ホームの便（相談役 12/24 17:35）: 店長・経営者のホーム
import { receiptSetOf } from "@/lib/nox/home/summary";
import { registerVisibilityServerOf } from "@/lib/nox/register/register-visibility-server"; // ★M-158／M-159
import { deniedNoteOf } from "@/lib/nox/nav/denied"; // ★M-169
import StaffPunchCard from "@/components/nox/staff-punch-card"; // ★0367: スマホだけの店の「打刻」の札
import { staffPunchCardServerOf } from "@/lib/nox/punch/staff-card-server"; // ★0367
import PinSelfCard from "@/components/nox/pin-self-card"; // ★0201（M-133）
import Link from "next/link";
import { myStaffScheduleOf } from "@/lib/nox/staff/my-shift-server"; // ★M-160
import { mig0201On, mig0201qOn, mig0203On } from "@/lib/nox/rules-0175/flag";
import { salesBasisOf } from "@/lib/nox/payroll/sales-basis"; // ★287: 小計の店だけ売上ランキングに「請求額」の注
import { currentStoreIdOf } from "@/lib/nox/store/current-server"; // ★相談役 11/26 の便 M の M2-7
import { managePageGate } from "@/lib/nox/nav/page-gate";
import { GEAR_LABEL } from "@/lib/nox/ui/nav-tabs"; // ★言葉の便: 画面の名は 1 つの値

export const dynamic = "force-dynamic";

// ホーム（E5・裁定8 N1-a）。モック dashboard の翻訳＝KPI/承認待ち/本日の出勤キャスト/ランキング。
// 全カード既存 RPC・既存 RLS の読取のみ（DB 非改変）。staff は RLS/RPC ゲートの範囲で見える分だけ
// 表示される（fail-closed＝0行なら空・drink-claim-queue は 0件で自動非表示）。
// IP 管理カード（モック dashboard 先頭）は E3+E2（N1-d）で追加＝ここでは作らない。
// cast は (manage) layout が /mine へ戻すが、直 render 防止に page でも弾く（防御は二重・真の防御は RLS）。
export default async function DashboardPage({ searchParams }: { searchParams?: Promise<{ denied?: string }> }) {
  await managePageGate(); // ★教訓142（2026-11-11）: 柵（キャストの入場・規約・初期設定）はページの先頭で＝画面の移動でも効く
  const deniedNote = deniedNoteOf((await searchParams)?.denied); // ★M-169: 見られない画面を直接開いた＝理由を 1 行
  const { role } = await getSessionRole();
  if (!role) redirect("/login");
  if (role === "cast") redirect("/mine");
  const supabase = await createClient();
  // ★裁定192（B1・M6）: owner 閲覧切替＝limit(1) を外し RLS が返す全店（owner=org 全店／manager=自店 1 件）を渡す。
  //   切替は board 側の既存 state（storeId）で行い、F4 マルチ店舗切替（memberships 部分 unique）とは別層＝台帳に二層で記録。
  const { data: stores } = await supabase.from("stores").select("id, name, settings_json").order("name");
  // ★相談役 11/26 の便 M の M2-7（Agoora の写し＝左上 TEST2 CLUB・ホーム TEST CLUB）: ホームの初めの店＝左上の今見ている店（旧＝名前の順の先頭の店）
  const curId = mig0203On() && (stores?.length ?? 0) > 1 ? await currentStoreIdOf(supabase) : null;
  const store = (curId ? stores?.find((x) => x.id === curId) : undefined) ?? stores?.[0];
  const cutoffOf = (s: { settings_json: unknown } | undefined) => {
    const st = (s?.settings_json ?? {}) as Record<string, unknown>;
    return typeof st.biz_cutoff_hm === "string" && st.biz_cutoff_hm ? (st.biz_cutoff_hm as string) : "06:00";
  };
  // 段P/H2: photo_updated_at＝出勤チップ・ランキングのアバターを写真にする（null=写真なし＝頭文字）。
  //   ★裁定192: store_id を足して board 側で選択店に絞る（取得範囲＝RLS のまま）。
  const { data: casts } = await supabase
    .from("casts").select("id, name, photo_updated_at, store_id").eq("is_active", true).order("name");
  // ★食い違い 306: 売上ランキングの名前＝退店した人も含めて引く（is_active で絞らない・店長以上だけ＝ランキングの売上を見る人）
  const { data: castNames } = role === "owner" || role === "manager" ? await supabase.from("casts").select("id, name") : { data: [] };

  // 段H: home コマンドセンター化のショートカット（クイックアクション）＝既存ルートへの純ナビ。
  // role gate は (manage)/layout の nav と同一（逐語据置ラベル・ホーム/スタッフ/監査は除外）。
  // 顧客の staff∧can_crm 判定は nav と同型の既存 RPC 再利用（新規 RPC/集計なし＝表示ゲートのみ）。
  const isManagerUp = role === "owner" || role === "manager";
  let staffCrm = false;
  let staffShift = false; // ★食い違い 42: シフトの許可（サイドメニュー・/shift の柵と同じ auth_staff_can_shift）
  if (role === "staff") {
    const [{ data }, { data: sh }] = await Promise.all([supabase.rpc("auth_staff_can_crm"), supabase.rpc("auth_staff_can_shift")]);
    staffCrm = data === true;
    staffShift = sh === true;
  }
  // 段H2: アイコンはモック .qi の Unicode 字形を逐語（アイコンライブラリは導入しない＝裁定3・段N と同じ）。
  //   ★href/label/role ゲートは段H から1文字も変えない＝増えたのは icon だけ。
  // ★裁定306-16: アイコンはメニューシートと同じ線画（NavIcon＝href キー）に統一＝文字記号の icon は撤去
  // ★M-158／M-159（2026-11-11・裁定472）: レジはナビと同じ 1 つの関数で出し分け（出勤していないスタッフには出さず、許可されていれば案内の 1 行）
  const regVis = await registerVisibilityServerOf(supabase, role);
  const shortcuts: { href: string; label: string }[] = [
    ...(regVis.show ? [{ href: "/register", label: "レジ" }] : []),
    ...(role !== "staff" || staffShift ? [{ href: "/shift", label: "シフト" }] : []), // ★食い違い 42: 許可の無いスタッフには出さない
    { href: "/report", label: "日報" },
    { href: "/notices", label: "お知らせ" },
    ...(isManagerUp || staffCrm ? [{ href: "/customers", label: "顧客" }] : []),
    ...(isManagerUp
      ? [
          { href: "/analytics", label: "分析" },
          { href: "/payroll", label: "給与" },
          { href: "/casts", label: "キャスト" },
          { href: "/master", label: GEAR_LABEL },
        ]
      : []),
  ];

  // ★M-160（2026-11-11）: スタッフ・店長のホームに「自分のシフト」（今日と今後の確定・自分の分だけの一覧へ）＝シフトの権限が無いスタッフにも出す
  const my = role === "staff" || role === "manager" ? await myStaffScheduleOf(supabase, cutoffOf(store)) : null;
  const myNext = my ? [...my.tabs[0].fixed, ...my.tabs[1].fixed].slice(0, 5) : [];
  // ★裁定589-g（12/7 夜・R2a）: ホームの赤い帯（公開の押し忘れ・束 H）は外した＝公開の段が無い
  const myCard = my && (
      <section className="nox-panel" data-my-shift-card={String(myNext.length)} style={{ marginBottom: 14 }}>
        <h3>自分のシフト<Link href="/shift/mine" className="nox-link" style={{ marginLeft: "auto", fontSize: 12 }}>一覧を見る</Link></h3>
        {myNext.length === 0 ? <p style={{ fontSize: 13, color: "var(--sub)", margin: 0 }}>確定したシフトはまだありません</p> : (
          <ul className="nox-schedlist">{myNext.map((x) => (
            <li key={x.id} className="nox-schedrow" data-sched="fixed"><span className="num d">{Number(x.date.slice(5, 7))}/{Number(x.date.slice(8, 10))}（{x.dow}）{x.date === my.today ? "・今日" : ""}</span><span className="num tm">{x.time}</span><span className="nox-stpill ok" style={{ fontSize: 10.5 }}>確定</span></li>
          ))}</ul>
        )}
      </section>
  );
  const punchData = await staffPunchCardServerOf(supabase, role); // ★0367: 旗の前・スマホだけでない店・経営者・店の端末の本人の画面＝null
  const punchCard = punchData && <StaffPunchCard data={punchData} />;
  const pinCard = mig0201On() && (role === "staff" || role === "manager") && <section style={{ marginTop: 14 }}><PinSelfCard kind="staff" /></section>; // ★0201（M-133）: 本人の PIN 変更（店長・スタッフ＝staff_pin）
  // ★ホームの便（Agoora 12/24）: 店長・経営者は新しいホーム・スタッフは下の今までの形のまま。自分のシフトと PIN の変更は残して下へ
  if (isManagerUp) return (
    <>
    {punchCard && <div className="nox-hm-keep punch">{punchCard}</div>}{/* ★0367（紙の 3-1）: 店長＝いちばん上 */}
    <HomeBoard
      storeId={store?.id ?? ""}
      isOwner={role === "owner"}
      stores={((stores ?? []) as { id: string; name: string; settings_json: unknown }[]).map((s) => { const sj = (s.settings_json ?? null) as Record<string, unknown> | null; return { id: s.id, name: s.name, cutoff: cutoffOf(s), salesSubtotal: salesBasisOf(sj, mig0201qOn()) === "subtotal", receiptSet: receiptSetOf(sj) }; })}
      casts={(casts ?? []) as { id: string; name: string; photo_updated_at: string | null; store_id: string }[]}
      castNames={(castNames ?? []) as { id: string; name: string }[]}
      shortcuts={shortcuts}
      deniedNote={deniedNote}
      registerLinkShown={regVis.show || !!regVis.note}
    />
    {(myCard || pinCard) && <div className="nox-hm-keep mine">{myCard}{pinCard}</div>}
    </>
  );
  return (
    <>
    {punchCard}
    {myCard}
    <DashboardBoard
      storeId={store?.id ?? ""}
      storeName={store?.name ?? ""}
      cutoff={cutoffOf(store)}
      stores={((stores ?? []) as { id: string; name: string; settings_json: unknown }[]).map((s) => ({ id: s.id, name: s.name, cutoff: cutoffOf(s), ...(salesBasisOf((s.settings_json ?? null) as Record<string, unknown> | null, mig0201qOn()) === "subtotal" ? { salesSubtotal: true } : {}) /* ★287 */ }))}
      isOwner={role === "owner"}
      isManagerUp={isManagerUp} // ★N4-3
      casts={(casts ?? []) as { id: string; name: string; photo_updated_at: string | null; store_id: string }[]}
      castNames={(castNames ?? []) as { id: string; name: string }[]}
      shortcuts={shortcuts}
      registerNote={regVis.note}
      deniedNote={deniedNote}
      registerLinkShown={regVis.show || !!regVis.note} /* ★r3 版 6: 要承認の「予約の申請」の「レジの予約で確認 ›」＝会計の許しのある人（出勤前で案内の 1 行が出る人を含む＝layout.tsx の /register の入口と同じ線・食い違い 45） */
      shiftLinkShown={role !== "staff" || staffShift} /* ★r3 版 5（1 回目の本番の写し・12/9）: 「今日のシフト」の「シフト管理へ ›」も、クイック操作の「シフト」と同じ判定（食い違い 42＝auth_staff_can_shift）で出し分ける */
      dohanCardShown={regVis.show} /* ★r3 337（12/9 相談役＝案 2）: 「本日の同伴」は伝票と名簿を読める人だけ＝レジの入口と同じ判定（registerVisibilityServerOf）。読めないスタッフにはカードごと出さない */
    />
    {pinCard}
    </>
  );
}
