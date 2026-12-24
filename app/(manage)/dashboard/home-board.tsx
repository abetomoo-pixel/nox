"use client";
// ★ホームの便（相談役 12/24 17:35・見本 NOX-home-v5）: 店長・経営者のホーム。スタッフのホームは dashboard-board.tsx のまま（変えない）。
//   読取だけ＝書込は、下に残した今ある部品（要承認・ドリンク申告・段の知らせ）の中だけ。数の式は lib/nox/home/summary.ts（今ある画面と同じ式を並べただけ）。
//   見本に無くて今ある物（要承認の一覧・ドリンク申告・保証時給と段の知らせ・店の選択と全店）は全部、下に残す（Agoora 12/24 の 4）。
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import DrinkClaimQueue from "../register/drink-claim-queue";
import HelpQ from "@/components/nox/help/help-q";
import HelpScreenBtn from "@/components/nox/help/help-screen-btn";
import PendingCard, { PENDING_CARD_ID } from "@/components/nox/pending-card";
import ShiftTierNotice from "@/components/nox/shift-tier/shift-tier-notice";
import CastAvatar from "@/components/ui/cast-avatar";
import Modal from "@/components/ui/modal";
import { bizDateOf } from "@/lib/nox/biz-date";
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
import { shiftDateDow, DOW_LABELS } from "@/lib/nox/business-hours";
import { guaranteeNoticesOf, type PlanRowLike } from "@/lib/nox/cast/guarantee";
import { arOf, barsOf, diffTextOf, fixablePinsOf, goalOf, homeSalesBasisOf, lineLeftOf, lineTimesTextOf, openStateOf, peakBarOf, perOf, presenceOf, prevSameOf, rateRowsOf, setupPendingOf, staffingOf, sumDailyOf, sumPayoutsOf, sumTargetsOf, todaySalesOf } from "@/lib/nox/home/summary";
import { jstToday } from "@/lib/nox/jst-today";
import { lineConfiguredOf, type LineConfig } from "@/lib/nox/line/liff-endpoint";
import { jstMonthOf, lineForecastOf, lineStatusOf, lineStatusTextOf, type LineMonthRow } from "@/lib/nox/line/push-forecast";
import { monthLastDayOf } from "@/lib/nox/month";
import { prevMonthOf } from "@/lib/nox/analytics/compare";
import { castSalesRankingOf, type CastSalesRow } from "@/lib/nox/payroll/cast-sales";
import { laborRatePct } from "@/lib/nox/payroll/labor-cost";
import { salesRpcOf } from "@/lib/nox/payroll/sales-basis";
import { mig0203On, mig0292On } from "@/lib/nox/rules-0175/flag";
import { fmtWin } from "@/lib/nox/shift-time";
import { hmLabelOf } from "@/lib/nox/time/hhmm";
import { ALL_STORES_NO_RANKING } from "@/lib/nox/store/current";
import { useLiveReload } from "@/lib/nox/ui/use-live-reload";
import { createClient } from "@/lib/supabase/client";
import { fetchPayPreview, loadHomeStore, type HomeStoreData } from "./home-data";

type StoreProp = { id: string; name: string; cutoff: string; salesSubtotal?: boolean; receiptSet: boolean };
type Notice = { id: string; title: string; body: string | null; created_at: string };
type RankRow = { cast_id: string; cast_name: string; hon_count: number; jonai_count: number; dohan_count: number };
type LineState = { on: boolean; sent: number; limit: number; rejected: number; people: number };
type Extra = { notices: Notice[]; guarantee: { name: string; daysLeft: number; to: string }[]; line: LineState | null; pins: { has_pin: boolean; role?: string | null }[] | null; sales: CastSalesRow[]; nom: RankRow[]; errors: string[] };
type Fee = { state: "off" | "loading" | "error" | "ok"; rows: { castId: string; castName: string; gross: number }[]; sales: CastSalesRow[] | null };

const yen = (n: number) => `${n < 0 ? "−" : ""}¥${Math.abs(n).toLocaleString()}`;
const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}`;
const mdIso = (iso: string) => new Date(iso).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric" });
const hmOf = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** 今日のシフトで、はじめから見せる人数（それより多い店は押すと全員） */
export const HOME_SHIFT_ROWS = 8;
/** ★決まり（相談役 12/24 18:25・19:35）: 顔の写真を出すか。見本のとおり今は出さない。出す時は true にするだけ（今日のシフト・売上・本指名の行） */
export const HOME_FACES: boolean = false;
export const HOME_FEE_WAIT = "報酬の見込みを計算しています。少しお待ちください…";
export const HOME_FEE_ERR = "報酬の見込みを読めませんでした。";
export const HOME_OPEN_DAYS_NOTE = "未締めの日を含みます";
export const HOME_LINE_NOTE = "NOX から送った数です";

const Head = ({ title, href, link }: { title: ReactNode; href?: string; link?: string }) => (
  <div className="nox-hm-row"><h2>{title}</h2>{href && <Link href={href} className="nox-hm-link">{link} ›</Link>}</div>
);
const Line = ({ a, b, tone }: { a: ReactNode; b: ReactNode; tone?: "bad" }) => <div className="nox-hm-line"><span>{a}</span><b className={tone}>{b}</b></div>;

export default function HomeBoard({ storeId, stores, isOwner, casts, castNames, shortcuts, deniedNote = null, registerLinkShown = true }: {
  storeId: string; stores: StoreProp[]; isOwner: boolean;
  casts: { id: string; name: string; store_id?: string; photo_updated_at?: string | null }[]; castNames: { id: string; name: string }[];
  shortcuts: { href: string; label: string }[]; deniedNote?: string | null; registerLinkShown?: boolean;
}) {
  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();
  const [curStoreId, setCurStoreId] = useState(storeId);
  const all = mig0203On() && isOwner && stores.length > 1 && !curStoreId; // 「全店（合計）」
  const cur = stores.find((s) => s.id === curStoreId) ?? null;
  const cutoff = (cur ?? stores[0])?.cutoff ?? "06:00";
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  const month = bizToday.slice(0, 7), mm = Number(month.slice(5, 7)), prevMm = Number(prevMonthOf(month).slice(5, 7));
  const [data, setData] = useState<HomeStoreData[] | null>(null);
  const [extra, setExtra] = useState<Extra | null>(null);
  const [axis, setAxis] = useState<"sales" | "nom" | "fee">("sales");
  const [fee, setFee] = useState<Fee>({ state: "off", rows: [], sales: null });
  const [pendingN, setPendingN] = useState<number | null>(null);
  const [showAllShifts, setShowAllShifts] = useState(false);
  const [win, setWin] = useState<"line" | Notice | null>(null);
  const seq = useRef(0), feeSeq = useRef(0);

  const nameOf = useCallback((id: string) => casts.find((c) => c.id === id)?.name ?? castNames.find((c) => c.id === id)?.name ?? "—", [casts, castNames]);

  const load = useCallback(async () => {
    const my = ++seq.current;
    const targets = curStoreId ? stores.filter((s) => s.id === curStoreId) : all ? stores : [];
    const one = targets.length === 1 && !all ? targets[0] : null;
    const jm = jstMonthOf(Date.now()).month;
    const sf = curStoreId ? { store_id: curStoreId } : {};
    const none = Promise.resolve({ data: null, error: null });
    const [ds, nt, gp, st, ls, ll, pins, sr, rk, mr] = await Promise.all([
      Promise.all(targets.map((s) => loadHomeStore(supabase, s, bizToday, isOwner))),
      supabase.from("notices").select("id, title, body, created_at").match(sf).order("pinned", { ascending: false }).order("created_at", { ascending: false }).limit(2),
      supabase.from("cast_plan").select("cast_id, valid_from, valid_to, overrides_json").match(sf),
      one ? supabase.from("stores").select("line_config, line_monthly_limit").eq("id", one.id).maybeSingle() : none,
      one ? supabase.rpc("line_push_month_summary", { p_month: jm }) : none,
      one ? supabase.from("line_links").select("subject_id, blocked_at").eq("store_id", one.id) : none,
      one ? supabase.rpc("staff_pin_status", { p_store_id: one.id }) : none,
      one ? supabase.rpc(salesRpcOf(homeSalesBasisOf("sales", one.salesSubtotal === true)), { p_store_id: one.id, p_from: `${month}-01`, p_to: monthLastDayOf(month) }) : none, // ★「売上」のタブ＝今の本番のホームと分析と同じ額
      one ? supabase.rpc("get_cast_ranking", { p_store_id: one.id, p_period: month }) : none,
      one ? supabase.from("memberships").select("id, role").eq("store_id", one.id).eq("is_active", true) : none, // PIN の行に役を合わせる（staff_pin_status は役を返さない・PIN の画面と同じ読み）
    ]);
    if (my !== seq.current) return; // 店を選び直した後に、前の店の数を出さない
    const rows: Record<string, PlanRowLike[]> = {};
    for (const r of (gp.data ?? []) as Record<string, unknown>[]) (rows[r.cast_id as string] ??= []).push({ valid_from: r.valid_from as string, valid_to: (r.valid_to as string | null) ?? null, overrides_json: r.overrides_json });
    const lm = one ? ((ls.data ?? []) as LineMonthRow[]).find((r) => r.store_id === one.id) : undefined;
    const roleOf = new Map(((mr.data ?? []) as { id: string; role: string }[]).map((x) => [x.id, x.role]));
    setData(ds);
    setExtra({
      notices: (nt.data ?? []) as Notice[],
      guarantee: guaranteeNoticesOf(casts.filter((c) => !curStoreId || c.store_id === curStoreId).map((c) => ({ name: c.name, rows: rows[c.id] ?? [] })), jstToday()),
      line: one && !st.error && st.data ? {
        on: lineConfiguredOf(((st.data as { line_config?: unknown }).line_config ?? {}) as LineConfig),
        sent: lm?.sent ?? 0, rejected: lm?.rejected_429 ?? 0, limit: Number(lm?.monthly_limit ?? (st.data as { line_monthly_limit?: number }).line_monthly_limit ?? 200),
        people: ((ll.data ?? []) as { blocked_at: string | null }[]).filter((x) => !x.blocked_at).length,
      } : null,
      pins: one && !pins.error && !mr.error ? ((pins.data ?? []) as { membership_id: string; has_pin: boolean }[]).map((x) => ({ has_pin: x.has_pin, role: roleOf.get(x.membership_id) ?? null })) : null,
      sales: (sr.data ?? []) as CastSalesRow[], nom: (rk.data ?? []) as RankRow[],
      errors: [nt, gp, st, ls, ll, pins, sr, rk, mr].filter((r) => r.error).map((r) => r.error!.message),
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curStoreId, all, bizToday, month]);
  useEffect(() => { void load(); }, [load]);
  useLiveReload(load);

  const [faces, setFaces] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    if (!HOME_FACES) return;
    let alive = true;
    void (async () => { const org = await resolveOrgId(supabase); if (!org) return; const m = await signCastPhotos(supabase, org, casts.map((c) => ({ id: c.id, photo_updated_at: c.photo_updated_at ?? null }))); if (alive) setFaces(m); })();
    return () => { alive = false; };
  }, [supabase, casts]);

  // 要承認の数は、下の要承認カードが読んだ数をそのまま使う（ベルと同じ知らせ）
  useEffect(() => {
    const on = (e: Event) => { const d = (e as CustomEvent<{ total: number }>).detail; if (typeof d?.total === "number") setPendingN(d.total); };
    window.addEventListener("nox:pending", on);
    return () => window.removeEventListener("nox:pending", on);
  }, []);

  const subtotalStore = cur?.salesSubtotal === true, feeBasis = homeSalesBasisOf("fee", subtotalStore);
  // 報酬の見込み＝［報酬率（見込み）］を押した時だけ読む（店を変えたら捨てる）
  const loadFee = async () => {
    if (!curStoreId) return;
    const my = ++feeSeq.current;
    setFee({ state: "loading", rows: [], sales: null });
    try {
      const [rows, sr] = await Promise.all([
        fetchPayPreview(curStoreId, month),
        feeBasis === homeSalesBasisOf("sales", subtotalStore) ? Promise.resolve(null) // 「売上」のタブと同じ数え方の店は、読んだ行をそのまま使う
          : supabase.rpc(salesRpcOf(feeBasis), { p_store_id: curStoreId, p_from: `${month}-01`, p_to: monthLastDayOf(month) }), // ★小計の店＝給与の計算と同じ方の按分売上
      ]);
      if (sr?.error) throw new Error(sr.error.message);
      if (my === feeSeq.current) setFee({ state: "ok", rows, sales: sr ? ((sr.data ?? []) as CastSalesRow[]) : null });
    } catch { if (my === feeSeq.current) setFee({ state: "error", rows: [], sales: null }); }
  };
  const pickAxis = (a: "sales" | "nom" | "fee") => { setAxis(a); if (a === "fee" && (fee.state === "off" || fee.state === "error")) void loadFee(); };
  const pickStore = async (v: string) => {
    seq.current++; feeSeq.current++;
    setCurStoreId(v); setData(null); setExtra(null); setAxis("sales"); setFee({ state: "off", rows: [], sales: null }); setPendingN(null); setShowAllShifts(false); setWin(null);
    if (mig0203On() && v) { const r = await fetch("/api/store/current", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ storeId: v }) }).catch(() => null); if (r?.ok) router.refresh(); }
  };

  // ── 数（全店は店ごとに出してから足す）──
  const d = data ?? [];
  const daily = d.flatMap((x) => x.daily), days = new Set(daily.map((r) => r.biz_date)).size;
  const monthSales = sumDailyOf(daily), target = sumTargetsOf(d.map((x) => x.target)), goal = goalOf(monthSales, target);
  const todays = d.map((x) => todaySalesOf(x.daily.find((r) => r.biz_date === bizToday) ?? null, x.payments));
  const todaySales = todays.reduce((a, x) => a + x.sales, 0), todayClosed = todays.length > 0 && todays.every((x) => x.closed);
  const openN = d.reduce((a, x) => a + x.openN, 0), closedN = d.reduce((a, x) => a + x.closedN, 0);
  const dohan = new Set(d.flatMap((x) => x.dohanCasts)).size;
  const state = d.length === 1 ? openStateOf(new Date(), d[0].hours, d[0].special, cutoff) : null;
  const shifts = d.flatMap((x) => x.shifts), atts = d.flatMap((x) => x.atts);
  const staffing = staffingOf(shifts, all ? [] : d.flatMap((x) => x.needs), shiftDateDow(bizToday));
  const confirmed = shifts.filter((s) => s.status === "confirmed").length, proposed = shifts.filter((s) => s.status === "proposed").length, planned = shifts.filter((s) => s.status === "planned").length;
  const attOf = (id: string) => atts.find((a) => a.cast_id === id);
  const shown = shifts.filter((s) => s.status === "confirmed" || s.status === "proposed").sort((a, b) => a.start_hm.localeCompare(b.start_hm) || nameOf(a.cast_id).localeCompare(nameOf(b.cast_id), "ja"));
  const people: { id: string; time: string; wait: boolean }[] = [
    ...shown.map((s) => ({ id: s.cast_id, time: fmtWin(s.start_hm, s.end_hm).replace("–", "〜"), wait: s.status === "proposed" })),
    ...atts.filter((a) => (a.status === "shukkin" || a.status === "dohan" || a.status === "late") && !shown.some((s) => s.cast_id === a.cast_id)).map((a) => ({ id: a.cast_id, time: "シフトなし", wait: false })),
  ];
  const cnt = (f: (s: string) => boolean) => atts.filter((a) => f(a.status)).length;
  const ranking = useMemo(() => castSalesRankingOf(extra?.sales ?? [], nameOf), [extra, nameOf]);
  const feeRanking = useMemo(() => (fee.sales ? castSalesRankingOf(fee.sales, nameOf) : ranking), [fee.sales, nameOf, ranking]);
  const nomTop = (extra?.nom ?? []).slice(0, 5);
  const wordOf = (b: "due" | "subtotal") => (b === "subtotal" ? "按分売上（小計）" : "按分売上"), salesBasis = homeSalesBasisOf("sales", subtotalStore);
  const face = (id: string, name: string) => (HOME_FACES ? <span style={{ display: "inline-block", verticalAlign: "middle", marginRight: 6 }}><CastAvatar name={name} url={faces.get(id)} variant="flat" /></span> : null);
  const errors = [...d.flatMap((x) => x.errors), ...(extra?.errors ?? [])];
  const setup = cur && extra ? setupPendingOf(cur.receiptSet, fixablePinsOf(extra.pins, isOwner)) : [];
  const line = extra?.line ?? null, left = line ? lineLeftOf(line.sent, line.limit) : null;
  const own = d.map((x) => x.owner).filter((x) => x !== null);
  const wait = <p className="nox-hm-note" role="status">読み込んでいます…</p>;

  const goalBlock = (
    <>
      <div className="nox-hm-row pad"><span className="nox-hm-num" data-home-month-sales={monthSales}>{yen(monthSales)}</span>{goal.pct !== null && <span className="nox-hm-rate" data-home-pct="1">{goal.pct.toFixed(1)}%</span>}</div>
      {goal.pct !== null && target !== null && goal.rest !== null ? (
        <>
          <div className="nox-hm-rail" aria-hidden="true"><div style={{ width: `${goal.bar}%` }} /></div>
          <div className="nox-hm-row mini"><span>目標 {yen(target)}</span><b>{goal.rest > 0 ? `あと ${yen(goal.rest)}` : `目標達成　+${yen(-goal.rest)}`}</b></div>
        </>
      ) : (
        <div className="nox-hm-row mini" data-home-no-target="1"><span>{all ? "目標が未設定の店があります" : `${mm}月の目標は未設定です`}</span><Link href="/analytics" className="nox-hm-link">目標を設定する ›</Link></div>
      )}
    </>
  );
  const salesCard = (
    <section data-home-card="sales">
      <Head title="今月の売上・達成率" href="/analytics" link="分析" />
      {!data ? wait : (
        <>
          <small>締め済みの{days}営業日分</small>
          {goalBlock}
          <div className="nox-hm-row today"><b data-home-today-sales={todaySales}>本日の売上　{yen(todaySales)}</b><small>{todayClosed ? "締め済み" : "会計済み"}</small></div>
          <div className="nox-hm-line"><span data-home-visits={openN + closedN}>来店 {openN + closedN}組{openN > 0 ? `（会計前 ${openN}組）` : ""}</span><b data-home-dohan={dohan}>同伴 {dohan}人<HelpQ spot="dashboard.dohan" /></b></div>
        </>
      )}
    </section>
  );
  const slips = daily.reduce((a, r) => a + (r.slips ?? 0), 0), avg = perOf(monthSales, days), unit = perOf(monthSales, slips);
  const prevSame = d.reduce((a, x) => a + prevSameOf(x.owner?.prevDaily ?? [], x.daily.length), 0);
  const laborFinal = own.length > 0 && own.every((x) => x.labor.state === "final"), laborPct = laborRatePct(laborFinal ? "final" : "none", own.reduce((a, x) => a + x.labor.gross, 0), monthSales);
  const monthlyCard = (
    <section data-home-card="monthly">
      <Head title="今月の売上・達成率" href="/analytics" link="分析" />
      {!data ? wait : (
        <>
          <small>{mm}月の締め済み営業日 {days}日分</small>
          {goalBlock}
          <div className="pad">
            <Line a={`前月同期（${days}日分）`} b={<span data-home-prev-same={prevSame}>{prevSame > 0 ? `${yen(prevSame)}　${diffTextOf(monthSales, prevSame)}` : "—"}</span>} />
            <Line a="1日平均" b={avg === null ? "—" : yen(avg)} />
          </div>
          <div className="nox-hm-stats"><div><small>組数</small><b>{slips.toLocaleString()}組</b></div><div><small>組単価</small><b>{unit === null ? "—" : yen(unit)}</b></div><div><small>人件費率</small><b data-home-labor={laborPct ?? "none"}>{laborPct === null ? "未確定" : `${laborPct.toFixed(1)}%`}</b></div></div>
        </>
      )}
    </section>
  );
  const bars = barsOf(daily), peak = peakBarOf(bars);
  const graphCard = (
    <section data-home-card="graph">
      <Head title="日別売上" href="/report" link="日報" />
      {!data ? wait : (
        <>
          <small>締め済みの{days}営業日</small>
          {peak && peak.sales > 0 ? (
            <>
              <div className="nox-hm-bar" role="img" aria-label={`日別売上。最高は${md(peak.day)}の${yen(peak.sales)}`}>{bars.map((b) => <div key={b.day} className={b.day === peak.day ? "top" : undefined} title={`${md(b.day)}　${yen(b.sales)}`} style={{ height: `${Math.max(1, (b.sales / peak.sales) * 100)}%` }} />)}</div>
              <div className="nox-hm-row mini"><span>{md(bars[0].day)}</span><b data-home-peak={peak.sales}>最高 {md(peak.day)}　{yen(peak.sales)}</b><span>{bars.length > 1 ? md(bars[bars.length - 1].day) : ""}</span></div>
            </>
          ) : <p className="nox-hm-note">締め済みの日報はまだありません</p>}
          <Line a={`本日${todayClosed ? "（締め済み）" : state ? `（${state}）` : ""}`} b={yen(todaySales)} />
          <Line a={<>本日の同伴<HelpQ spot="dashboard.dohan" /></>} b={<span data-home-dohan={dohan}>{dohan}人</span>} />{/* ★18:25 の B2: 今の本番の経営者のホームに出ている数＝消さない */}
        </>
      )}
    </section>
  );
  const shiftCard = (
    <section data-home-card="shift">
      <Head title="今日のシフト" href="/shift" link={staffing.short > 0 ? "追加配置" : "シフト管理"} />
      {!data ? wait : (
        <>
          <div className="nox-hm-row pad"><b data-home-confirmed={confirmed}><span>確定 {confirmed}人{!all && staffing.required > 0 && proposed + planned > 0 && <span data-home-draft={proposed + planned}>・下書き {proposed + planned}人</span> /* 「あと」は下書きの人も数える＝数が合って見えるように添える（相談役 12/24 18:00） */}</span>{/* 2 行になる時は「／ 必要」の前で折る（18:35） */}{!all && <small className="need">／ 必要 {staffing.required > 0 ? `${staffing.required}人` : "未設定"}</small>}</b>
            {all ? <small data-fill-all="1">人数の札は店を選ぶと出ます</small> : staffing.required > 0 && <span className={`nox-hm-chip ${staffing.short > 0 ? "bad" : "ok"}`}>{staffing.short > 0 ? `あと ${staffing.short}人` : "人数 OK"}</span>}</div>
          <div className="nox-hm-stats"><div><small>出勤済み</small><b>{cnt((s) => s === "shukkin" || s === "dohan")}人</b></div><div><small>未着・遅刻</small><b>{cnt((s) => s === "late")}人</b></div><div><small>欠勤</small><b>{cnt((s) => s === "absent")}人</b></div></div>
          {!all && staffing.bands.some((b) => !(b.from_min === 0 && b.to_min === 1440)) && <div className="nox-hm-chips">{staffing.bands.map((b) => <span key={`${b.from_min}-${b.to_min}`} className={`nox-hm-chip ${b.short > 0 ? "bad" : "ok"}`}>{b.from_min === 0 && b.to_min === 1440 ? "終日" : `${hmOf(b.from_min)}〜${hmOf(b.to_min)}`}　{b.short > 0 ? `あと ${b.short}人` : "OK"}</span>)}</div>}
          {(proposed > 0 || planned > 0) && <p className="nox-hm-note">{[proposed > 0 ? `配置の未確認 ${proposed}人` : "", planned > 0 ? `調整中 ${planned}人` : ""].filter(Boolean).join("・")}</p>}
          {people.length === 0 && <p className="nox-hm-note">今日のシフトはまだありません</p>}
          {(showAllShifts ? people : people.slice(0, HOME_SHIFT_ROWS)).map((p, i) => { const a = attOf(p.id), s = presenceOf(a?.status); return (
            <div key={`${p.id}-${i}`} className="nox-hm-line man"><b>{face(p.id, nameOf(p.id))}{nameOf(p.id)}</b><span>{p.time}{a?.eta && <em>見込み {hmLabelOf(a.eta)}</em>}</span><small className={s.tone}>{s.text === "出勤前" && p.wait ? "確認待ち" : s.text}</small></div>); })}
          {people.length > HOME_SHIFT_ROWS && <button type="button" className="nox-hm-btn center" onClick={() => setShowAllShifts((v) => !v)}>{showAllShifts ? "閉じる" : `全員を見る（${people.length}人）`}</button>}
        </>
      )}
    </section>
  );
  const quickCard = (
    <section data-home-card="quick">
      <div className="nox-hm-row"><h2>クイック操作</h2><button type="button" className="nox-hm-link" data-home-pending={pendingN ?? ""} onClick={() => document.getElementById(PENDING_CARD_ID)?.scrollIntoView({ behavior: "smooth", block: "start" })}>要承認{pendingN === null ? "" : ` ${pendingN}件`}</button></div>
      <div className="nox-hm-actions">{shortcuts.map((s) => <Link key={s.href} href={s.href}>{s.label}</Link>)}</div>
    </section>
  );
  const newsCard = (
    <section data-home-card="news">
      <Head title="お知らせ" href="/notices" link="すべて" />
      {!extra ? wait : extra.notices.length === 0 ? <p className="nox-hm-note">お知らせはありません</p> : extra.notices.map((n) => (
        <button key={n.id} type="button" className="nox-hm-line news" onClick={() => setWin(n)}><time>{mdIso(n.created_at)}</time><strong>{n.title}</strong><i aria-hidden="true">›</i></button>
      ))}
    </section>
  );
  const rankCard = (
    <section data-home-card="rank">
      <Head title="今月のキャスト実績" href="/analytics" link="分析" />
      {all ? <p className="nox-hm-note" data-rank-all="1">{ALL_STORES_NO_RANKING}</p> : (
        <>
          <div className="nox-hm-tabs" role="group" aria-label="キャスト実績の切り替え">{([["sales", "売上"], ["nom", "本指名"], ["fee", "報酬率（見込み）"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={axis === k} className={axis === k ? "on" : undefined} data-home-axis={k} onClick={() => pickAxis(k)}>{l}</button>)}</div>
          {!extra ? wait : axis === "sales" ? (
            <>
              <small data-sales-basis={salesBasis}>{wordOf(salesBasis)}・{HOME_OPEN_DAYS_NOTE}{subtotalStore && salesBasis === "due" && <HelpQ spot="dashboard.sales_due" />}</small>
              {ranking.length === 0 && <p className="nox-hm-note">今月の実績はまだありません</p>}
              {ranking.slice(0, 5).map((r) => <div key={r.castId} className="nox-hm-line rank" data-rank-row="sales"><span>{r.rank}</span><strong>{face(r.castId, r.name)}{r.name}</strong><b>{yen(r.sales)}</b><span>本指名 {r.hon}</span></div>)}
            </>
          ) : axis === "nom" ? (
            <>
              <small>本指名の多い順・{HOME_OPEN_DAYS_NOTE}</small>
              {nomTop.length === 0 && <p className="nox-hm-note">今月の実績はまだありません</p>}
              {nomTop.map((r, i) => <div key={r.cast_id} className="nox-hm-line rank nom" data-rank-row="nom"><span>{i + 1}</span><strong>{face(r.cast_id, r.cast_name)}{r.cast_name}</strong><b>本指名 {r.hon_count}</b><span>場内 {r.jonai_count}・同伴 {r.dohan_count}</span></div>)}
              {nomTop.length > 0 && <Line a={<>上位5名の本指名の合計<HelpQ spot="dashboard.rank_sum" /></>} b={`${nomTop.reduce((a, r) => a + r.hon_count, 0)}本`} />}
            </>
          ) : (
            <div data-home-fee={fee.state} data-fee-basis={feeBasis}>
              <small>個人の報酬見込み ÷ 本人の{wordOf(feeBasis)}・{HOME_OPEN_DAYS_NOTE}</small>
              {(fee.state === "loading" || fee.state === "off") && <p className="nox-hm-note" role="status">{HOME_FEE_WAIT.split(/(?<=。)/).map((x) => <span key={x} style={{ display: "inline-block" }}>{x}</span>)}</p>}
              {fee.state === "error" && <div role="alert"><p className="nox-hm-note bad">{HOME_FEE_ERR}</p><button type="button" className="nox-hm-btn center" onClick={() => void loadFee()}>もう一度読む</button></div>}
              {fee.state === "ok" && (
                <>
                  <div className="nox-hm-line pay head"><span>名前</span><span>按分売上</span><span>報酬見込</span><span>率（見込み）</span></div>
                  {rateRowsOf(fee.rows, feeRanking).map((r) => <div key={r.castId} className="nox-hm-line pay" data-fee-row="1"><b title={r.name}>{r.name}</b><span>{yen(r.sales)}</span><span>{r.gross === null ? "—" : yen(r.gross)}</span><b>{r.rate === null ? "—" : `${r.rate.toFixed(1)}%`}</b></div>)}
                </>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
  const ar = arOf(own.flatMap((x) => x.ar)), pay = sumPayoutsOf(own.map((x) => x.payout));
  const financeCard = (
    <section data-home-card="finance">
      <Head title="回収・支払い" href="/payroll" link="給与" />
      {!data ? wait : (
        <>
          <small>売掛残高</small>
          <div className={`nox-hm-num${ar.open > 0 ? " bad" : ""}`} data-home-ar={ar.open}>{yen(ar.open)}</div>
          <Line a="売掛のある顧客" b={`${ar.people}人${ar.noName > 0 ? `・名前なし ${ar.noName}件` : ""}`} />
          <Line a={`${prevMm}月 キャスト差引支給額`} b={<span data-home-net={pay?.net ?? "none"}>{pay ? yen(pay.net) : "未確定"}</span>} />
          <Line a={`${prevMm}月 未払い`} b={<span data-home-unpaid={pay?.unpaid ?? "none"}>{pay ? yen(pay.unpaid) : "未確定"}</span>} tone={pay && pay.unpaid > 0 ? "bad" : undefined} />
        </>
      )}
    </section>
  );

  const jm = jstMonthOf(Date.now());
  const forecast = line ? lineForecastOf(line.sent, jm.dayOfMonth, jm.daysInMonth) : 0;
  const lineWarn = line ? lineStatusTextOf(lineStatusOf(line.sent, line.limit, forecast, jm.dayOfMonth), line.limit, line.rejected) : "";
  const dateText = `${md(bizToday)}（${DOW_LABELS[shiftDateDow(bizToday)]}）${state ? `　${state}` : ""}`;
  const storeName = all ? "全店（合計）" : cur?.name ?? "";
  return (
    <div className="nox-hm" data-home={isOwner ? "owner" : "manager"}>
      {deniedNote && <p className="nox-hm-denied" role="status" data-denied-note="1">{deniedNote}</p>}
      <div className="nox-hm-row nox-hm-title"><h1>{isOwner ? "経営者ホーム" : "店長ホーム"}</h1><span className="nox-pagehead-titlerow nox-hm-help" data-title-long="1"><HelpScreenBtn /></span><small>{isOwner && stores.length > 1 ? `${storeName}　` : ""}{dateText}</small></div>
      {errors.length > 0 && <p className="nox-hm-denied bad" role="alert" data-home-err="1">一部の数を読めませんでした。画面を開き直してください。</p>}
      {setup.length > 0 && <Link href={setup[0].href} className="nox-hm-setup" data-home-setup={setup.map((x) => x.key).join(",")} title={setup.map((x) => x.label).join("・")}><b>初期設定 未完了 {setup.length}件</b><span>設定を確認する ›</span></Link>}
      {line && !line.on && <Link href="/master/store-profile?tab=line" className="nox-hm-quota" data-line-quota="unset"><small>LINE の通知はまだ使えません</small><em>連携を設定する ›</em></Link>}
      {line?.on && left && <button type="button" className="nox-hm-quota" onClick={() => setWin("line")} data-line-quota={left.low ? "warn" : "ok"} data-line-quota-sent={line.sent}><em>LINE 今月の配信</em><small>{line.sent.toLocaleString()} / {line.limit.toLocaleString()}通</small><i aria-hidden="true"><span style={{ width: `${left.pct}%` }} /></i><b className={left.low ? "bad" : undefined}>{left.label}</b><em aria-hidden="true">›</em></button>}
      {line?.on && lineWarn && <p className="nox-hm-linewarn" role="status" data-home-line-warn="1">{lineWarn}</p>}{/* 今までの送信数カードと同じ字と数え方（相談役 12/24 19:35 の 2） */}

      <div className="nox-hm-grid">
        {isOwner ? <>{monthlyCard}{graphCard}{quickCard}{newsCard}{rankCard}{financeCard}{shiftCard}</> : <>{salesCard}{shiftCard}{quickCard}{newsCard}{rankCard}</>}
      </div>

      <div className="nox-hm-keep">
        <PendingCard storeId={curStoreId} role="manager" registerLinkShown={registerLinkShown} />
        <DrinkClaimQueue storeId={curStoreId} />
        {mig0292On() && !all && curStoreId && <ShiftTierNotice storeId={curStoreId} />}
        {(extra?.guarantee.length ?? 0) > 0 && (
          <section className="nox-hm-box" data-home-guarantee="1"><Head title="保証時給がまもなく終了" href="/casts" link="キャスト" />{extra!.guarantee.map((g) => <Line key={g.name} a={g.name} b={`あと${g.daysLeft}日（${mdIso(g.to)}まで）`} tone="bad" />)}</section>
        )}
        {isOwner && stores.length > 1 && (
          <section className="nox-hm-box" data-home-store-pick="1"><label className="nox-hm-row"><h2>見る店</h2>
            <select value={curStoreId} onChange={(e) => void pickStore(e.target.value)} aria-label="店舗を切り替え">{stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}{mig0203On() && <option value="">全店（合計）</option>}</select></label></section>
        )}
      </div>

      {win === "line" && line && left && (
        <Modal onClose={() => setWin(null)} variant="dialog" opaque portal><div className="nox-hm nox-hm-win" data-home-win="line">
          <h2>LINEの配信状況<HelpQ spot="line.quota" /></h2><p>{cur?.name}</p>
          <Line a="今月の配信通数" b={`${line.sent.toLocaleString()} / ${line.limit.toLocaleString()}通`} /><Line a="今月の残り" b={left.label === "上限に到達" ? "0通" : `${left.left.toLocaleString()}通`} tone={left.low ? "bad" : undefined} /><Line a="月末の着地見込み" b={`${forecast.toLocaleString()}通`} />
          {line.people > 0 && <p>{lineTimesTextOf(left.left, line.people)}</p>}{lineWarn && <p className="bad">{lineWarn}</p>}<small>{HOME_LINE_NOTE}</small>
          <button type="button" className="nox-hm-btn center" onClick={() => setWin(null)}>閉じる</button></div></Modal>
      )}
      {win && win !== "line" && (
        <Modal onClose={() => setWin(null)} variant="dialog" opaque portal><div className="nox-hm nox-hm-win" data-home-win="notice"><h2>お知らせ</h2><p><small>{mdIso(win.created_at)}</small>　<b>{win.title}</b></p>{win.body && <p className="body">{win.body}</p>}<button type="button" className="nox-hm-btn center" onClick={() => setWin(null)}>閉じる</button></div></Modal>
      )}
    </div>
  );
}
