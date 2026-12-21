"use client";
import { mig0203On, mig0292On } from "@/lib/nox/rules-0175/flag"; // ★0203・★0292（旧 0221）（起票168）
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 1（判定 21）: ⓘ を箇所の［？］へ（問の番号が無い箇所は今の ⓘ のまま）
import ShiftTierNotice from "@/components/nox/shift-tier/shift-tier-notice"; // ★0292（旧 0221）（起票168）: 段の付け替えのお知らせ（旗の後ろ）
import { ALL_STORES_NO_RANKING } from "@/lib/nox/store/current"; // ★0203（12:00 の ■2-c）

// ホームのボード（E5）。読取専用＝書込 RPC なし（承認操作は DrinkClaimQueue 内で完結）。
// KPI の材料はすべて既存可視面：attendance（staff も可視＝台帳#24）・daily_reports（締め済み実績）・
// get_cast_ranking（順位/件数のみ・金額列なし・staff 開放済み=mig0011）。
// 今月売上は「締め済み日報の積み上げ」＝現金+カードグロス+売掛+その他（モック日報の売上4分類と同型）。
// 未締め当日分は含まない（会計中の変動値を KPI に出さない＝日報が正）。
//
// ── UI刷新v2 段H2（ホーム刷新・正本 nox-home-redesign-mock-v2.html）── presentation-only 2026-07-28 ──
//   ★新規集計ゼロ＝既存テーブルの素の SELECT と、S-1 で確立済みの導出の流用のみ。
//     追加取得は shifts（当日）/ staffing_needs / notices（最新2件）の3本で、いずれも
//     他画面（shift-board / notices-board）と同じ列・同じ RLS を通る読取。
//   ★予想人件費（段S-2）はホームには出さない（モックにも無い＝店長は /shift で見る）。
//   ★cast ロールは page.tsx が /mine へ戻すため本ボードに到達しない（対象外）。
import { jstToday } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { hmLabelOf } from "@/lib/nox/time/hhmm"; // ★便 M5b M-51 追補: 日をまたぐ時刻は「翌02:00」
import { NavIcon } from "@/components/ui/nav-icons"; // ★306-16
import { useCallback, useEffect, useState } from "react";
import { useLiveReload } from "@/lib/nox/ui/use-live-reload"; // ★便 GV-C C-12: focus／visibility／60 秒で再読込
import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { useRouter } from "next/navigation"; // ★M2-7
import { createClient } from "@/lib/supabase/client";
import { bizDateOf, bizDateRange } from "@/lib/nox/biz-date";
import { fmtWin, hm2min } from "@/lib/nox/shift-time";
import * as t from "@/lib/nox/ui/theme";
import CastAvatar from "@/components/ui/cast-avatar";
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
// ★B6-12（2026-09-11）: 出勤扱いの状態集合は cast-stats に集約（旧 PRESENT 直書きと同じ 3 値）
import { PRESENT_STATUSES } from "@/lib/nox/analytics/cast-stats";
import DrinkClaimQueue from "../register/drink-claim-queue";
import LineQuotaCard from "@/components/nox/line-quota-card"; // ★便 D M-101
// ★夜間便 N4-3（裁定282-3）: 保証時給の期限が近いキャスト（純関数・cast_plan 1 select）
import { guaranteeNoticesOf, type PlanRowLike } from "@/lib/nox/cast/guarantee";
import { Message } from "@/components/ui/toast";
import Loading from "@/components/ui/loading"; // ★M-173（M-135 の共通部品）
import SegSelect from "@/components/ui/seg-select"; // ★裁定363（GV-11・便 GV-A）: ランキングの軸切替
import { castSalesRankingOf, RANK_AXIS_LABEL, type CastSalesRank, type CastSalesRow, type RankAxis } from "@/lib/nox/payroll/cast-sales"; // ★裁定363: 既定＝売上（按分＝給与の collect と同じ純関数）
import { monthLastDayOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
import PendingCard from "@/components/nox/pending-card"; // ★便 SH-UI-c2 C2-13: HOME の最上段「要承認 N 件」

type Cast = { id: string; name: string; photo_updated_at: string | null; store_id?: string };
type Att = { cast_id: string; status: string; eta: string | null };
type ReportRow = { biz_date: string; cash: number; card_gross: number; uri: number; other: number };
// get_cast_ranking の返り列に一致（hon_count/jonai_count/dohan_count・不一致だと NaN になっていた）
type RankRow = { rank: number; cast_id: string; cast_name: string; hon_count: number; jonai_count: number; dohan_count: number };
type Shift = { cast_id: string; start_hm: string; end_hm: string; status: string };
// E8-4（mig0095）: staffing_needs は時間帯バンド化（0/1440=終日・既存行は backfill 済み）
type Need = { dow: number; required: number; from_min: number; to_min: number };
type Notice = { id: string; title: string; created_at: string };

const yen = (n: number) => "¥" + n.toLocaleString();
const secTitle: React.CSSProperties = t.cardTitle;
// 出勤板（shift-board）と同じ語彙＝ATT_OPTIONS の表示側
const ATT_LABEL: Record<string, string> = { shukkin: "出勤", dohan: "同伴", late: "遅刻", off: "休み", absent: "当欠" };
const PRESENT = new Set<string>(PRESENT_STATUSES); // ★B6-12: 集約元は cast-stats.PRESENT_STATUSES（shukkin／dohan／late）

// 段H2: 充足判定は S-1（shift-board）と同一規則を流用＝新しい判定を作らない（ガイド §1-4 の3色のみ）。
type Fill = "none" | "ok" | "warn" | "ng";
const fillOf = (assigned: number, required: number): Fill =>
  required <= 0 ? "none" : assigned >= required ? "ok" : required - assigned === 1 ? "warn" : "ng";
const FILL_LABEL: Record<Fill, string> = { none: "未設定", ok: "OK", warn: "不足", ng: "不足" }; /* ★便 3 の残り（相談役 12/21 夜）: やや不足→不足 */ // ★シフトの便 3（Agoora の決め＝BANZEN にそろえる）: 「充足」→「OK」
/** 'YYYY-MM-DD' → 曜日（0=日）。ローカル TZ 非依存（S-1 の dowOf と同式）。 */
const dowOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
const mdOf = (iso: string) =>
  new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });

/** ★r3 337（12/9）: 本日の同伴の数え方（カードの ⓘ） */
export const HOME_DOHAN_NOTE = "営業中の卓も入れた、同伴のキャストの人数です（1 人が 2 卓でも 1 人）。日報の「同伴」（会計が済んだ伝票の数）とは数え方が違います。";
export default function DashboardBoard({ storeId, storeName, cutoff, casts, castNames = [], shortcuts, stores = [], isOwner = false, isManagerUp = false, registerNote = null, deniedNote = null, dohanCardShown = false, shiftLinkShown = true, registerLinkShown = true }: {
  /** ★r3 版 6（12/9）: 要承認の「予約の申請」の行の /register へのリンクを出すか（会計の許しのある人）。件数の行は今のまま */
  registerLinkShown?: boolean;
  /** ★r3 版 5（12/9）: 「今日のシフト」のカードの /shift へのリンクを出すか＝クイック操作の「シフト」と同じ判定（店長以上・シフトの許しのあるスタッフ）。カード（今日のシフトの数）は今のまま出す */
  shiftLinkShown?: boolean;
  /** ★r3 337（12/9）: 「本日の同伴」のカードを出すか＝レジの入口と同じ判定（店長以上・会計の許しがあり出勤中のスタッフ＝伝票と名簿を読める人の内側） */
  dohanCardShown?: boolean;
  storeId: string; storeName: string; cutoff: string; casts: Cast[];
  /** ★食い違い 306: 売上ランキングの名前（退店した人も含む＝is_active で絞らない・analytics と同じ） */
  castNames?: { id: string; name: string }[];
  shortcuts: { href: string; label: string }[]; // ★306-16: icon は NavIcon（href キー）
  /** ★M-159（2026-11-11）: 出勤していない間のレジの案内（レジが許可されたスタッフだけ・それ以外は null） */
  registerNote?: string | null;
  /** ★M-169（2026-11-11）: 見られない画面を直接開いてホームへ戻ったときの 1 行 */
  deniedNote?: string | null;
  /** ★裁定192（B1・M6）: RLS が返す店一覧（owner=org 全店）。2 店以上かつ owner のときだけセレクタを出す */
  stores?: { id: string; name: string; cutoff: string; salesSubtotal?: boolean /* ★287: 売上の基準が小計の店だけ true */ }[];
  isOwner?: boolean;
  /** ★N4-3: owner／manager のときだけ保証時給の期限お知らせを読む（staff は cast_plan が 0 行＝読まない） */
  isManagerUp?: boolean;
}) {
  const supabase = createClient();
  // ★裁定192（B1・M6）: owner の閲覧切替＝選択店を state で持ち、読取を store_id で絞る（RLS の範囲内・新規 RPC なし）。
  //   F4 のマルチ店舗切替（memberships 部分 unique の drop＋auth_store_id 差替）とは別層＝ここは owner の閲覧だけ。
  const [curStoreId, setCurStoreId] = useState(storeId);
  const router = useRouter();
  // ★相談役 11/26 の便 M の M2-7: ホームで店を選び直したら、左上の店（今見ている店）も同じ店へ切り替える（全店（合計）は見るだけ＝左上は変えない）
  const pickStore = async (v: string) => {
    setCurStoreId(v);
    if (mig0203On() && v) { const r = await fetch("/api/store/current", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId: v }) }).catch(() => null); if (r?.ok) router.refresh(); }
  };
  const curStore = stores.find((s) => s.id === curStoreId);
  const curStoreName = curStore?.name ?? storeName;
  const curCutoff = curStore?.cutoff ?? cutoff;
  const bizToday = bizDateOf(new Date().toISOString(), curCutoff);
  const month = bizToday.slice(0, 7);
  const [atts, setAtts] = useState<Att[]>([]);
  const [dohanCasts, setDohanCasts] = useState(0); // ★r3 337: 本日の同伴＝その営業日の伝票（open・closed）の名簿の同伴のキャストの人数
  const [monthSales, setMonthSales] = useState(0);
  const [reportDays, setReportDays] = useState(0);
  const [ranking, setRanking] = useState<RankRow[]>([]);
  const [rankLoaded, setRankLoaded] = useState(false); // ★M-173（2026-11-11 夜）: 取得の前に「データがありません」を出さない
  const [rankAxis, setRankAxis] = useState<RankAxis>(isManagerUp ? "sales" : "nom"); // ★裁定363: 既定＝売上（按分）・切替で本指名件数。★2026-11-16 夜: スタッフは キャスト別の売上を見られない（D6a＝get_cast_sales は staff 拒否）＝本指名件数だけ
  const [salesRanking, setSalesRanking] = useState<CastSalesRank[]>([]);
  // 段H2 追加取得（いずれも既存テーブルの素の SELECT・RLS はそのまま）
  const [todayShifts, setTodayShifts] = useState<Shift[]>([]);
  const [needs, setNeeds] = useState<Need[]>([]);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  // ★N4-3（裁定282-3）: 保証時給がまもなく終了（7 日以内）のキャスト＝名前・残り日数・終了日
  const [guaNotices, setGuaNotices] = useState<{ name: string; daysLeft: number; to: string }[]>([]);

  const load = useCallback(async () => {
    // ★裁定192: 5 本の読取を選択店（curStoreId）で絞る＝owner の複数店で数字が混ざらない（manager は RLS で自店 1 件＝同値）
    const sid = curStoreId || null;
    const storeFilter = sid ? { store_id: sid } : {};
    const { data: at } = await supabase.from("attendance")
      .select("cast_id, status, eta").eq("date", bizToday).match(storeFilter);
    const { data: rs } = await supabase.from("daily_reports")
      .select("biz_date, cash, card_gross, uri, other")
      .gte("biz_date", `${month}-01`).lte("biz_date", monthLastDayOf(month)).match(storeFilter); // ★便 X13-H H-9: 「-31」は 30 日の月で不正な日付（22008）→ 0 件だった
    const { data: rk } = sid
      ? await supabase.rpc("get_cast_ranking", { p_store_id: sid, p_period: month })
      : { data: null };
    // ★裁定363（GV-11）: 売上ランキング＝get_cast_sales（当月）→ castSalesRankingOf（analytics・collect と同じ純関数）・上位 5
    const mEnd = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);
    const { data: sr } = sid && isManagerUp /* ★2026-11-16 夜: スタッフは呼ばない（D6a で拒否＝400 が出ていた） */
      ? await supabase.rpc("get_cast_sales", { p_store_id: sid, p_from: `${month}-01`, p_to: mEnd })
      : { data: null };
    // 段H2: 当日シフト＋必要人数（曜日別）＝S-1 と同じ列・同じ導出。日別の必要人数は現スキーマに無い。
    const { data: sh } = await supabase.from("shifts")
      .select("cast_id, start_hm, end_hm, status").eq("date", bizToday).match(storeFilter);
    const { data: ns } = await supabase.from("staffing_needs").select("dow, required, from_min, to_min").match(storeFilter);
    // 段H2: お知らせ最新2件（notices-board と同じ並び＝pinned 優先→新しい順・RLS が可視範囲を保証）
    const { data: nt } = await supabase.from("notices")
      .select("id, title, created_at").match(storeFilter)
      .order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(2);
    // ★夜間便 N4-3（裁定282-3）: 保証時給の期限＝cast_plan の履歴行（1 select・owner/manager のみ・RLS は owner=org／manager=自店）
    const { data: gp } = isManagerUp
      ? await supabase.from("cast_plan").select("cast_id, valid_from, valid_to, overrides_json").match(storeFilter)
      : { data: null };
    const rowsOf: Record<string, PlanRowLike[]> = {};
    for (const r of (gp ?? []) as Record<string, unknown>[]) {
      (rowsOf[r.cast_id as string] ??= []).push({ valid_from: r.valid_from as string, valid_to: (r.valid_to as string | null) ?? null, overrides_json: r.overrides_json });
    }
    const calToday = jstToday();
    setGuaNotices(guaranteeNoticesOf(casts.filter((c) => !sid || c.store_id === sid).map((c) => ({ name: c.name, rows: rowsOf[c.id] ?? [] })), calToday));
    const reports = (rs ?? []) as ReportRow[];
    setAtts((at ?? []) as Att[]);
    // ★r3 337（Agoora 12/9「キャストの人数で数える」）: その営業日（日報と同じ切り方＝開卓の時刻が [切替の時刻, 翌日の切替の時刻)）の伝票のうち open と closed に付いた同伴（check_nominations.is_dohan）のキャストの人数（1 人が 2 卓でも 1）。
    //   void は外す。merged は外す＝合算は名簿を合算先へ移す（0190 check_merge:2184）・同じキャストが両方にいる時は断る（:2169）＝合算先（open）で 1 回だけ数える。読めない人はカードごと出さない（dohanCardShown）＝読まない
    if (dohanCardShown) {
      const { startIso, endIso } = bizDateRange(bizToday, curCutoff);
      const { data: ck } = await supabase.from("checks").select("id").in("status", ["open", "closed"]).gte("started_at", startIso).lt("started_at", endIso).match(storeFilter);
      const ids = ((ck ?? []) as { id: string }[]).map((c) => c.id);
      const { data: dn } = ids.length ? await supabase.from("check_nominations").select("cast_id").in("check_id", ids).eq("is_dohan", true) : { data: [] };
      setDohanCasts(new Set(((dn ?? []) as { cast_id: string }[]).map((n) => n.cast_id)).size);
    }
    setMonthSales(reports.reduce((a, r) => a + r.cash + r.card_gross + r.uri + r.other, 0));
    setReportDays(reports.length);
    setRanking(((rk ?? []) as RankRow[]).slice(0, 5));
    setRankLoaded(true);
    setSalesRanking(castSalesRankingOf((sr ?? []) as CastSalesRow[], (id) => casts.find((c) => c.id === id)?.name ?? castNames.find((c) => c.id === id)?.name ?? "—").slice(0, 5)); // ★食い違い 306: 退店した人の名前も引く
    setTodayShifts((sh ?? []) as Shift[]);
    setNeeds((ns ?? []) as Need[]);
    setNotices((nt ?? []) as Notice[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bizToday, month, curStoreId]);

  useEffect(() => { void load(); }, [load]);
  useLiveReload(load); // ★便 GV-C C-12

  // 段P: キャスト写真の署名 URL（写真ありの行だけ 1 リクエスト）。失敗しても頭文字に落ちるだけ。
  useEffect(() => {
    let alive = true;
    void (async () => {
      const orgId = await resolveOrgId(supabase);
      if (!orgId) return;
      const m = await signCastPhotos(supabase, orgId, casts);
      if (alive) setPhotoUrls(m);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [casts]);

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";
  const present = atts.filter((a) => PRESENT.has(a.status));
  const allStoresView = mig0203On() && isOwner && stores.length > 1 && !curStoreId; // ★0203（12:00 の ■2-c）: ホームの「全店（合計）」
  const honMonth = ranking.reduce((a, r) => a + r.hon_count, 0);

  // 段H2: 今日のシフト概況＝S-1 と同一導出（確定数＋必要人数＋3色の充足判定）。
  //   E8-4（mig0095）: 時間帯バンド対応＝S-1（shift-board）と同式。バンド充足は
  //   「当該時間帯に交差するシフト数 ÷ required」（半開区間交差）・日の状態はバンドの最悪値・
  //   必要人数はピーク（max）・不足は最悪バンドの不足数（合算は跨ぎ勤務を二重計上するためしない）。
  const confirmedToday = todayShifts.filter((s) => s.status === "confirmed").length;
  const todayBands = needs.filter((n) => n.dow === dowOf(bizToday)).map((n) => {
    const assigned = todayShifts.filter((s) => hm2min(s.start_hm) < n.to_min && n.from_min < hm2min(s.end_hm)).length;
    return { ...n, assigned, fill: fillOf(assigned, n.required) };
  });
  const requiredToday = todayBands.reduce((m, b) => Math.max(m, b.required), 0);
  const todayFill: Fill = todayBands.some((b) => b.fill === "ng") ? "ng"
    : todayBands.some((b) => b.fill === "warn") ? "warn"
    : todayBands.some((b) => b.fill === "ok") ? "ok" : "none";
  const shortageToday = todayBands.reduce((m, b) => Math.max(m, Math.max(0, b.required - b.assigned)), 0);
  // ★裁定157／154（v2.1 H2）: 既存 state からの派生のみ（新規クエリなし・式は S-1 と同一）。
  //   出勤済み＝shukkin/dohan・未着・遅刻＝late（「未着」の明示ステータスは無い＝late＋eta で近似）・欠勤＝absent・
  //   出勤予定＝当日シフト件数・仮シフト未確認＝proposed 件数。最悪バンド＝不足数が最大の帯（帯ラベル表示用）。
  const arrivedToday = atts.filter((a) => a.status === "shukkin" || a.status === "dohan").length;
  const lateToday = atts.filter((a) => a.status === "late").length;
  const absentToday = atts.filter((a) => a.status === "absent").length;
  const proposedToday = todayShifts.filter((s) => s.status === "proposed").length;
  // ★下書き 12/8（食い違い 307 案 A）: 「本日の出勤 / M名」と「出勤予定」は確定と確認待ち（confirmed・proposed）だけを数える＝店の仮（planned・辞退を含む）は本人に見えないので外す。
  //   充足（todayBands）は S-1 と同じ式のまま（全行）・「確定 a / 予定 b」の b に「うち調整中 c」を添える
  const expectedToday = todayShifts.filter((s) => s.status === "confirmed" || s.status === "proposed").length;
  const plannedToday = todayShifts.filter((s) => s.status === "planned").length;
  const worstBand = todayBands.reduce<(typeof todayBands)[number] | null>(
    (w, b) => (b.required - b.assigned > (w ? w.required - w.assigned : 0) ? b : w), null);
  const hmOf = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
  const bandLabel = (b: { from_min: number; to_min: number }) =>
    b.from_min === 0 && b.to_min === 1440 ? "終日" : `${hmOf(b.from_min)}–${hmOf(b.to_min)}`;
  /** 出勤チップに出す開始時刻＝その cast の当日シフト（最も早い開始）。無ければ null。 */
  const startOf = (castId: string) => {
    const mine = todayShifts.filter((s) => s.cast_id === castId);
    if (mine.length === 0) return null;
    return mine.slice().sort((a, b) => a.start_hm.localeCompare(b.start_hm))[0];
  };

  return (
    <div className="nox-mv1 nox-mv1-sm">
      {deniedNote && <p className="nox-inset" role="status" data-denied-note="1" style={{ fontSize: 13, margin: "0 0 12px", padding: "8px 12px" }}>{deniedNote}</p>/* ★M-169 */}
      {/* ★便 SH-UI-c2 C2-13: 最上段（デモ帯の直下）＝要承認カード（店長・オーナー＝種別ごとの行と承認／却下・スタッフ＝自分の申請の状態） */}
      <PendingCard storeId={curStoreId} role={isManagerUp ? "manager" : "staff"} registerLinkShown={registerLinkShown} />
      {/* 段0R 第1陣: モック .head を新シェルの nox-hero へ（ページ名＋店名＋営業日） */}
      <PageHead helpBtn eyebrow="STORE OVERVIEW" title="ホーム"
       
        right={<>
          {/* ★裁定192（B1・M6）: 店舗セレクタ＝owner かつ 2 店以上のときだけ（件数可変＝プルダウン可・教訓27）。
              manager は RLS で自店 1 件＝店名のみ表示。切替は state と読取の絞り込みだけ＝RPC・DB 不変。 */}
          {isOwner && stores.length > 1 ? (
            <select value={curStoreId} onChange={(e) => void pickStore(e.target.value)} aria-label="店舗を切り替え"
              style={{ ...t.input, width: "auto", padding: "4px 8px", fontSize: 12.5, marginRight: 10 }}>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              {mig0203On() && <option value="">全店（合計）</option>}{/* ★0203（■2-f）: 全店＝店で絞らずに読む（owner の RLS は会社の全店）＝出勤・日報の売上・シフト・お知らせの合計 */}
            </select>
          ) : (
            curStoreName && <span style={{ fontSize: 12.5, color: "var(--sub)", marginRight: 10 }}>{curStoreName}</span>
          )}
          <span className="num" style={{ fontSize: 13, color: "var(--sub)" }}>営業日 {bizToday}</span>
        </>} />
      {isManagerUp && <LineQuotaCard storeId={curStoreId} />}{/* ★便 D M-101: LINE の送信数（店長以上・未設定の店は設定への 1 行） */}

      {/* 段H2: KPI 帯＝既存4KPI のまま（材料も式も不変）。S-1 の .nox-kpi2 へ寄せ、
          モック .cmp にあたる補足行を既存データから足しただけ（新規取得なし）。
          段0R 第1陣その2: モック v2 の並び（KPI 帯 → クイックアクション → 2カラム）へ移動。
          ★JSX の並び替えだけで、材料・式・4枚の内容は1文字も変えていない。 */}
      <div className="nox-kpis">
        <div className="nox-kpi">
          {/* ★裁定157（v2.1 M8）: 「N / 予定N名」＋内訳「未着・遅刻／欠勤」（atts の既存 status から導出・式不変） */}
          <div className="lbl">本日の出勤</div>
          <div className="val num">{present.length}<small>/ {expectedToday}名</small></div>{/* ★下書き 12/8（食い違い 307）: 前 todayShifts.length（店の仮・辞退も数えていた） */}
          <div className="sub">未着・遅刻 {lateToday}・欠勤 {absentToday}・確定シフト {confirmedToday}人</div>
        </div>
        {dohanCardShown && (/* ★r3 337: 前は勤怠の区分 'dohan'（0175 で外れた）を数えて、いつも 0 だった */
        <div className="nox-kpi" data-home-dohan={dohanCasts}>
          <div className="lbl">本日の同伴<HelpQ spot="dashboard.dohan">{HOME_DOHAN_NOTE}</HelpQ></div>
          <div className="val num">{dohanCasts}<small>人</small></div>
        </div>
        )}
        {/* money＝売上カードの意味づけ（モック .kpi.money と同じマーカー）。
            段0R 第1陣その2: 金の3役（選択・主ボタン・バッジ）に KPI 強調は含まれないため
            gold 枠は撤去し、枠は他カードと同一・数値は白（.val の var(--ink)）。 */}
        <div className="nox-kpi money">
          <div className="lbl">今月売上（締め済み日報）</div>
          <div className="val num">{yen(monthSales)}</div>
          <div className="sub">日報 {reportDays}日分</div>
        </div>
        <div className="nox-kpi">
          <div className="lbl" style={{ display: "flex", alignItems: "flex-start", gap: 6 }}><span>本指名（今月）</span>{!allStoresView && <span data-rank-sum-q="1" style={{ marginLeft: "auto" }}><HelpQ spot="dashboard.rank_sum" /></span>}</div>{/* ★便 C の n（相談役 12/19 16:00）: ［？ 説明］は札の右上 */}{/* ★字の便 3 の直し（相談役 12/15 の 2） a: ［？］は見出しの横（本日の同伴と同じ並び・数の下に落とさない） */}
          <div className="val num">{allStoresView ? "—" : <>{honMonth}<small>本</small></>}</div>{/* ★食い違い 306: 全店ではランキングを読まない＝0 本と出さない */}
          {allStoresView ? <div className="sub">店を選ぶと出ます</div> : <div className="sub" data-rank-sum-sub="1" style={{ fontSize: 14 }}>上位5名の合計</div>}{/* ★便 C の n（12/19 16:00）: 何を数えた数かを最初から出す（［？］を開かなくても分かる） */}{/* ★字の便 3（相談役 12/15）: 「ランキング上位5名の合計」は消して［？］（NX-0483） */}
        </div>
      </div>

      {/* 段H: クイックアクション＝既存ルートへの純ナビ（役割ゲートは nav と同一・page で算出済み）。
          段H2: アイコンを追加（モック .qi の Unicode 字形・href/label/ゲートは段H から不変）。
          段0R 第1陣その2: KPI 帯の下へ移動（モック順）。上の marginTop は KPI 帯の
          margin-bottom 14px と二重になるため marginBottom 14 に付け替え＝14px 刻みで揃える。 */}
      {shortcuts.length > 0 && (
        <section style={{ marginBottom: 14 }}>
          {/* ★裁定155（v2.1 M25）: 見出し・文言をモック「クイック操作／よく使う業務だけに絞ります。」へ。
              9 枚の導線（href/label/role ゲート）は据え置き＝既存機能を消さない。 */}
          <h2 style={{ ...t.cardTitle, margin: "0 0 2px" }}>クイック操作</h2>
          <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "0 0 9px" }}>よく使う業務だけに絞ります。</p>
          {registerNote && <p className="nox-inset" style={{ fontSize: 13, margin: "0 0 9px", padding: "8px 12px" }} data-register-note="1"><span style={{ fontWeight: 700, color: "var(--v2-text)" }}>レジ：出勤後</span><HelpQ spot="dashboard.register" /></p>/* ★字の便 3（12/15）: 案内の字は状態に縮め［？］（NX-0041） *//* ★M-159（2026-11-11）: 出勤していない間はレジを出さず案内の 1 行 */}
          <div className="nox-quickgrid">
            {shortcuts.map((s) => (
              <Link key={s.href} href={s.href} className="nox-quicktile">{/* ★306-15／306-16: 正方形タイル＝末尾の山括弧を出さずタイル全体がタップ対象・アイコンはメニューシートと同じ NavIcon */}
                <span className="nox-quickicon" aria-hidden="true"><NavIcon href={s.href} /></span>
                {s.label}
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 段0R 第1陣: モック .cols＝左（今日のシフト＋承認待ち）／右（ランキング＋お知らせ）の2カラム。
          900+ で横並び・≤900 は縦積み（.nox-2col）。 */}
      <div className="nox-2col">
      <div>
      {/* 段H2: 今日のシフト概況＝S-1 の充足導出の流用＋出勤キャストの写真チップ＋シフトへの導線。
          ★必要人数は曜日別マスタ（staffing_needs は (store_id, dow) UNIQUE）＝日別・時間帯別の
            必要人数は現スキーマに無いので「◯◯帯が-1」のような時間帯単位の不足は出さない。 */}
      <section className="nox-panel">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
          <h2 style={{ ...secTitle, margin: 0 }}>今日のシフト</h2>
          {/* ★裁定154（M12／M15）: 不足があるときは導線文言を「追加配置へ」に（遷移先は同じ /shift＝日付起点の配置面・裁定121） */}
          {shiftLinkShown && <Link href="/shift" className="nox-link" style={{ marginLeft: "auto", fontSize: 11, whiteSpace: "nowrap" }} data-home-shift-link="1">{shortageToday > 0 ? "追加配置へ ›" : "シフト管理へ ›"}</Link>}{/* ★r3 版 5: シフトの許しの無いスタッフには出さない（/shift は戻される） */}
        </div>
        <div className="nox-hshift">
          {allStoresView ? <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }} data-fill-all="1">人数の札は店を選ぶと出ます</span> /* ★食い違い 306: 必要人数は店ごと＝全店のシフトを各店の必要人数と比べない */ : <span className={`nox-stpill ${todayFill === "none" ? "" : todayFill}`}>{FILL_LABEL[todayFill]}</span>}
          <span className="num">確定 {confirmedToday} / 予定 {todayShifts.length - confirmedToday}{plannedToday > 0 ? `（うち調整中 ${plannedToday}）` : ""}</span>{/* ★下書き 12/8（食い違い 307）: 充足と同じ全行の数のまま、店の仮（planned）の数を添える */}
          {/* ★裁定154（M9）: 不足は最悪バンドの帯ラベル付き（from–to・計算済み todayBands から表示のみ） */}
          {!allStoresView && <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>
            {requiredToday > 0
              ? `必要 ${requiredToday}人${shortageToday > 0 && worstBand ? `・${bandLabel(worstBand)} あと${shortageToday}人` : ""}`
              : "必要人数 未設定"}
          </span>}
          {/* ★裁定154（M14）: 仮シフト未確認＝proposed 件数（0 件は出さない） */}
          {proposedToday > 0 && (
            <span style={{ fontSize: 11.5, color: "var(--v2-muted)" }}>・配置の未確認 {proposedToday}名</span>
          )}
        </div>
        {/* ★裁定154（M22）: 4分割＝出勤予定／出勤済み／未着・遅刻／欠勤（atts・todayShifts の既存 state から導出） */}
        <div className="nox-repsum" style={{ marginBottom: 8 }}>
          <div className="nox-rs"><div className="l">出勤予定</div><div className="v num">{expectedToday}<small>名</small></div></div>{/* ★下書き 12/8（食い違い 307）: 確定と確認待ちだけ */}
          <div className="nox-rs"><div className="l">出勤済み</div><div className="v num">{arrivedToday}<small>名</small></div></div>
          <div className="nox-rs"><div className="l">未着・遅刻</div><div className="v num">{lateToday}<small>名</small></div></div>
          <div className="nox-rs"><div className="l">欠勤</div><div className="v num">{absentToday}<small>名</small></div></div>
        </div>
        {/* ★裁定154／159（M23）: 時間帯バー＝todayBands の展開（計算済み・表示のみ）。色は既存ピルと同じ nox-stpill の
            ok／warn／ng（裁定B の3色＝警告面）＝Danger 系トークンは使わない。 */}
        {!allStoresView && todayBands.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
            {todayBands.map((b) => (
              <span key={`${b.from_min}-${b.to_min}`} className={`nox-stpill ${b.fill === "none" ? "" : b.fill}`}>
                <span className="num">{bandLabel(b)}</span>
                {"　"}{b.required - b.assigned > 0 ? `あと${b.required - b.assigned}人` : FILL_LABEL[b.fill]}
              </span>
            ))}
          </div>
        )}
        {present.length === 0 && (
          <p style={{ fontSize: 12.5, color: "var(--v2-muted)", margin: 0 }}>まだ出勤記録がありません</p>
        )}
        <div className="nox-avarow">
          {present.map((a) => {
            const s = startOf(a.cast_id);
            return (
              <span key={a.cast_id} className="nox-avachip">
                <CastAvatar name={castName(a.cast_id)} url={photoUrls.get(a.cast_id)} variant="flat" />
                {castName(a.cast_id)}
                <span className="tm num">
                  {s ? fmtWin(s.start_hm, s.end_hm) : ATT_LABEL[a.status] ?? a.status}
                  {a.eta ? `・見込み ${hmLabelOf(a.eta)}` : ""}
                </span>
              </span>
            );
          })}
        </div>
      </section>

      {/* 承認待ちドリンク申告（既存部品の再掲載＝0件なら部品側が非表示にする） */}
      <DrinkClaimQueue storeId={curStoreId} />
      </div>
      <div>

      <section className="nox-panel">
        <div className="nox-rankhead" data-rank-head="1">{/* ★便 C の m（相談役 12/19 16:00）: 390 は 1 行目＝題（金）と添え書き（14）・2 行目＝切替を幅いっぱいに等分（前は題と切替が同じ行で題が 1 字ずつ折れ切替が右へはみ出した）。900 以上は 1 行のまま */}
          {/* ★裁定363（GV-11・便 GV-A）: 既定軸＝売上（按分）。本指名件数は切替で。★裁定156（v2.1 M27）: 見出しをモック「本指名ランキング（今月）」へ。上位 5 名・場内／同伴の併記は据え置き（情報を減らさない） */}
          <div className="nox-rankhead-t"><h2 style={{ ...secTitle, margin: 0 }}>{rankAxis === "sales" ? "売上ランキング" : "本指名ランキング"}{!allStoresView && rankAxis === "sales" && curStore?.salesSubtotal === true && <span data-sales-due-q="home"><HelpQ spot="dashboard.sales_due" /></span>}</h2><p className="nox-rankhead-sub" data-rank-sub="1">{rankAxis === "sales" ? `今月（${month}）・按分` : `今月（${month}）・件数`}</p></div>{/* ★字の便 3（12/15）: 下の SALES_DUE_NOTE の 1 行は消して見出しの横に［？］（NX-0484） */}
          {isManagerUp && <div className="nox-rankseg"><SegSelect value={rankAxis} onChange={(v) => setRankAxis(v as RankAxis)} options={[["sales", RANK_AXIS_LABEL.sales], ["nom", "本指名件数"]] as const} ariaLabel="ランキングの軸" /></div>}{/* ★2026-11-16 夜: スタッフは本指名件数だけ＝切替を出さない */}
          {isManagerUp && <Link href="/analytics" className="nox-link" style={{ marginLeft: "auto", fontSize: 11, whiteSpace: "nowrap" }}>分析へ ›</Link>/* ★M-169: 分析は店長以上だけ＝見られない役割にはリンクを出さない */}
        </div>
        {allStoresView && <p style={{ fontSize: 12.5, color: "var(--v2-muted)", margin: 0 }} data-rank-all="1">{ALL_STORES_NO_RANKING}</p>}{/* ★0203（12:00 の ■2-c）: 全店ではランキングを出さない（店ごとの関数）＝「データがありません」と出さない */}
        {!allStoresView && !rankLoaded && <div data-rank-loading="1"><Loading /></div>}
        {!allStoresView && rankLoaded && rankAxis === "sales" && salesRanking.length === 0 && <p style={{ fontSize: 12.5, color: "var(--v2-muted)", margin: 0 }}>データがありません（按分売上のある伝票なし）</p>}
        {rankAxis === "sales" && salesRanking.map((r) => (
          <div key={r.castId} className="nox-rk" data-rank-axis="sales">
            <span className={`nox-medal ${r.rank === 1 ? "g1" : r.rank === 2 ? "g2" : r.rank === 3 ? "g3" : "gx"}`}>{r.rank}</span>
            <CastAvatar name={r.name} url={photoUrls.get(r.castId)} variant="flat" />
            <span>{r.name}</span>
            <span className="pt num">¥{r.sales.toLocaleString()}・本指名 {r.hon}</span>
          </div>
        ))}
        {!allStoresView && rankLoaded && rankAxis === "nom" && ranking.length === 0 && <p style={{ fontSize: 12.5, color: "var(--v2-muted)", margin: 0 }}>データがありません</p>}
        {rankAxis === "nom" && ranking.map((r) => (
          <div key={r.cast_id} className="nox-rk">
            {/* 段F の .nox-medal を再利用（1/2/3 は金銀銅・4位以降は neutral） */}
            <span className={`nox-medal ${r.rank === 1 ? "g1" : r.rank === 2 ? "g2" : r.rank === 3 ? "g3" : "gx"}`}>{r.rank}</span>
            <CastAvatar name={r.cast_name} url={photoUrls.get(r.cast_id)} variant="flat" />
            <span>{r.cast_name}</span>
            <span className="pt num">本指名 {r.hon_count}・場内 {r.jonai_count}・同伴 {r.dohan_count}</span>
          </div>
        ))}
      </section>

      {/* 段H2: お知らせ最新2件＋一覧への導線（notices-board と同じ並び・本文は出さず件名のみ） */}
      <section className="nox-panel">
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9 }}>
          <h2 style={{ ...secTitle, margin: 0 }}>お知らせ</h2>
          <Link href="/notices" className="nox-link" style={{ marginLeft: "auto", fontSize: 11, whiteSpace: "nowrap" }}>すべて ›</Link>
        </div>
        {/* ★夜間便 N4-3（裁定282-3）: 保証時給がまもなく終了（7 日以内）＝お知らせ枠の先頭に warn 1 枚（owner/manager・該当なしは出さない） */}
        {/* ★0292（旧 0221）（起票168・D14）: 出勤の時刻の段を付け替えた 1 枚（店長とオーナー・判定から 7 日・旗 false＝描かない） */}
        {mig0292On() && isManagerUp && !allStoresView && curStoreId && <ShiftTierNotice storeId={curStoreId} />}
        {guaNotices.length > 0 && (
          <Message kind="warn" style={{ margin: "0 0 8px" }}>
            保証時給がまもなく終了: {guaNotices.map((g) => `${g.name}（あと${g.daysLeft}日・${mdOf(g.to)}まで）`).join("、")}
            <Link href="/casts" className="nox-link" style={{ marginLeft: 8, fontSize: 11, whiteSpace: "nowrap" }}>キャスト管理へ ›</Link>
          </Message>
        )}
        {notices.length === 0 && <p style={{ fontSize: 12.5, color: "var(--v2-muted)", margin: 0 }}>お知らせはありません</p>}
        {notices.map((n) => (
          <div key={n.id} className="nox-hrow">
            <span className="num" style={{ color: "var(--v2-muted)", flexShrink: 0 }}>{mdOf(n.created_at)}</span>
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{n.title}</span>
          </div>
        ))}
      </section>
      </div>
      </div>
    </div>
  );
}
