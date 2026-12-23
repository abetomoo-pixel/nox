"use client";
// ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A と足し 1〜5）: 「シフト配置」の帯の中身（○×を反映の段の置き換え）。
// ★シフトの便 2（相談役 12/18 20:55 の 2・形の正＝S2/参考_シフトv5_Agoora_1218/ の v6・夜に作る順 A〜G）: 「人から」の表を v6 の形にした。
//   A 期間の窓（今月・来月・今日から 2 週間・前半・後半・任意）で開き、1 週ずつ表示（前へ／次へ／今週）・URL に期間を残す（?pf=&pt=）・既定は今月・開いた時は今日を含む週。
//   B 表＝人×7 日（390 は 3 日ぶんが見える横送り・名前の列は固定）・上段「配置 / 必要」（足りない日は赤「あと N」・足りる日は緑「足りる」）・字「○ 下書き」「● 確定」「× 外した」・希望は白の点線。
// ★日の窓の便（相談役 12/22 夕の 5〜9・見本 v12・v13）: マスのどこを押しても同じ窓（plan-cell-win.tsx・空きの［＋］だけはすぐ下書き）・日ごとの［この日を確定］と複数の日の確定（plan-confirm-win.tsx）・768 からは 7 日を横に送らずに入れる（分け目は箱の幅）。書き込みは plan-ops.ts の 1 本。下の C と D は前の形の記録。
//   C 押す動き：下書き（相談・本人の確認待ちを含む）＝押すとすぐ ×（5 秒の戻す帯）／× ＝押すと戻す／空き＝［＋］で下書き／確定＝V の確かめの窓（今日から先だけ）。
//   D ［時刻を直す］→［直すのを終わる］のモード（モード中はマスを押すと時刻の窓・確定は確定のまま＝V）。
//   E 入口の 2 つ＝期間ぜんぶ・最初は未選択・「N 人選択・追加 N 枠」・過去日・休業日・配置済み・× は除く（planEntryItemsOf）。
//   F 下の数＝入れた数（期間ぜんぶ）・予想人件費（owner／manager だけ・今ある計算 forecastDay を読むだけ）・足りない日（今日から・押すと一覧）・［下書き N 枠を確認・確定］＝期間ぜんぶ（62 件ずつ・本人に 1 人 1 通）。
//   G 右端＝その月の出勤の日数とノルマ（owner／manager だけ・読めない時は列ごと出さない）。
//   保存の道は前のまま：外す＝印 excluded を書いて（shift_plan_marks_set）から下書きを消す（shift_remove）／戻す＝外した時の時刻で下書きを入れ直して（shift_set planned）から印を消す／［＋］＝shift_set planned。
//   本人の確認待ち（proposed）は表では「本人の確認待ち」と出す（12/19 の直し b・DB は触らない・押した時は今の proposed の動きのまま）。確定に入れる行は前のまま（印なしの下書きと ask_in）。
//   字は 14／16／18（名前 18 太・状態 16 太・時刻 14）。金は使わない（題だけ）。
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Modal from "@/components/ui/modal";
import HelpQ from "@/components/nox/help/help-q";
import { Message } from "@/components/ui/toast";
import * as t from "@/lib/nox/ui/theme";
import { createClient } from "@/lib/supabase/client";
import { bizDateOf } from "@/lib/nox/biz-date";
import { markPrintHrefOf } from "@/lib/nox/shift/mark";
import { closedEffOf } from "@/lib/nox/shift/special-day";
import { forecastDay, type ForecastComp } from "@/lib/nox/labor-forecast";
import {
  PLACE_WORD, PLAN_ENTRY_WORD, hm5, planAddSpanOf, planCellOf, planConfirmIdsOf,
  planDayCountOf, planDayLabelOf, planEntryCastIdsOf, planEntryItemsOf,
  planStoppedTextOf, planTimeOf, planWeekOf, wishTextOf,
  type PlanCell, type PlanEntry, type PlanEntryCtx,
  placeFixedEditableOf,
} from "@/lib/nox/shift/plan";
import {
  PLACE_WORD6, PLAN_CONFIRM_ALL_NOTE, PLAN_PRESET_WORD, PLAN_SUBMIT_WORD, PLAN_UNDO_MS, planAnchorOf, planCanStepOf, planCountSubOf, planCountTextOf,
  planDaysOf, planDefaultPeriodOf, planEmptyWordOf, planHalfOf, planLoadRangeOf, planMonthDaysOf, planWishAskedOf, PLAN_WISH_MARK, PLAN_WISH_LEGEND, planSameWeekDraftsOf,
  planDayW390Of, PLAN_NAME_W390, PLAN_ENTRY_VIEWS, type PlanEntryView, planWeekInPeriodOf, planWeekConfirmOpenOf, planAllConfirmOf, PLAN_ALL_NONE, planPeriodErrOf, planPeriodFromSearchOf, planPeriodShortOf, planPeriodTextOf, planTimeLinesOf, planPlacedCountOf, planPresetOf, planShortDaysOf, planStepOf, planSubmitOf, planToneOf,
  planPeriodConfirmOpenOf, planUndoTextOf, planWeekRangeTextOf, planWeekRangeShortDowTextOf, planWishPeriodOf, type PlanPeriod, type PlanTone,
  PLAN_BADGE, planDayHeadOf, planWeekCountOf, planWeekCountTextOf, planWeekLaborOf, planWeekRangeDowTextOf, PLAN_BANDS, planBandOf } from "@/lib/nox/shift/plan-v6";
import { PLAN_PICK_GUIDE, PLAN_WEEK_DONE, planConfirmIdsForDaysOf, planDayConfirmOf, planDenseNameWOf, planFitOf, planPickedConfirmOf, bandAddOpenOf, dayBandOf, dayPicksOf, type DayBand, type PlanFit } from "@/lib/nox/shift/plan-day";
import DayDraftWin from "./day-draft-win";
import PlanCellWin from "./plan-cell-win";
import PlanConfirmWin, { FitTag, PlanDayNote, type PlanConfirmScope } from "./plan-confirm-win";
import { PLAN_FALLBACK as FALLBACK, planErrJa as errJa, putDraft } from "./plan-ops";
import { planHoursOf, usePlanData } from "./plan-data";
import { attendNormOf } from "@/lib/nox/shift/board-cell"; // ★便 4 の 2
import AttendNormText from "@/components/nox/attend-norm-text";

// ★シフトの便 3（相談役 12/21 夜の 5 の b）: 本人の確認待ち（proposed）の口は画面から外す（コードは消さない・DB と RPC と cron は前のまま・本人の頁の［確認する］［辞退］は残す）・表の札は「下書き」と同じ字で出す（押した時の動きは前のまま）
const SHOW_PROPOSE = false;
/** v6 の色（確定＝緑・下書き と 相談＝青・× ＝赤・希望＝白の点線・休み希望＝灰・空き＝なし・黄と金は使わない・globals.css の名前だけ） */
const TONE: Readonly<Record<PlanTone, { bg: string; fg: string; ol?: string }>> = {
  final: { bg: "var(--success-soft)", fg: "var(--ok)" },
  planned: { bg: "var(--primary-soft)", fg: "var(--primary)" },
  cut: { bg: "var(--danger-soft)", fg: "var(--bad)" },
  ask: { bg: "var(--primary-soft)", fg: "var(--primary)" },
  asked: { bg: "transparent", fg: "var(--ink)", ol: "1.5px dashed var(--ink)" },
  rest: { bg: "var(--card2)", fg: "var(--ink)" },
  empty: { bg: "transparent", fg: "var(--ink)" },
};

type Cast = { id: string; name: string };
const NO_PHOTO: Map<string, string> = new Map();

/** ★相談役 12/23: 下書きが 0 の帯＝押せない形（薄い青の塗りをやめて、灰の枠と灰の字） */
const NO_DRAFT_STYLE = { background: "transparent", border: "1px solid var(--shift-line2)", color: "var(--shift-note)", boxShadow: "none", opacity: 1, cursor: "default" } as const;

export default function PlanBoard({ photoUrls = NO_PHOTO, storeId, cutoff, casts, canEdit, onDone, offOnlyIds = [], comps = {}, canSeeLabor = false, howtoExtra = null, altViews = null, onPickCast, wishList = null, refreshKey = 0, needsBtn = null }: {
  /** ★相談役 12/22 夜の 8: ［必要人数を設定］（窓は shift-board の物・上の段の左に置く） */
  needsBtn?: ReactNode;
  /** ★日の窓の便: 日の窓・ほかの窓で書いた後に親が 1 つ足す＝表のデータも読み直す（前は表だけ古いまま残った） */
  refreshKey?: number;
  /** ★便 4 の 1-2: ［希望の一覧を見る（N 件）］＝提出一覧のタブへ（店が決める店は出さない） */
  wishList?: { n: number; open: () => void } | null;
  storeId: string; cutoff: string; casts: Cast[]; canEdit: boolean; onDone: () => void;
  /** ★シフトの便 2: 休み希望だけの人（未提出に数えない＝提出一覧と同じ） */
  offOnlyIds?: readonly string[];
  /** ★シフトの便 2（F）: 予想人件費の待遇（shift-board の loadComps の物をそのまま・owner／manager だけ） */
  comps?: Record<string, ForecastComp>;
  canSeeLabor?: boolean;
  /** ★便 C の q（相談役 12/19 17:45）: 手順の中に足す物（shift-board の「シフトの流れ」＝ShiftFlow・字はそのまま） */
  howtoExtra?: ReactNode;
  /** ★便 C の r（Agoora の決め）: 前の入れ方 2 つ（shift-board の部品をそのまま渡す）。無ければ切り替えを出さない */
  altViews?: { cal: ReactNode } | null; // ★相談役 12/21 午後の 2: 「＋ キャスト別にまとめて追加」は外した（名前を押すと同じ窓）
  /** ★便 C の r の直し（相談役 12/21）: 「人から」の表の名前を押す＝前の「名前から複数日」の窓（shift-board の ShiftAddForm）をその人を選んだ形で開く */
  onPickCast?: (castId: string) => void;
  /** 時間帯別の［＋］の窓に出す写真 */
  photoUrls?: Map<string, string>;
}) {
  const [entryView, setEntryView] = useState<PlanEntryView>("table");
  const bizToday = bizDateOf(new Date().toISOString(), cutoff);
  // ── A 期間 ──
  const [period, setPeriod] = useState<PlanPeriod>(() => planDefaultPeriodOf(bizToday));
  const [anchor, setAnchor] = useState(() => planAnchorOf(planDefaultPeriodOf(bizToday), bizToday));
  useEffect(() => { // URL に残した期間で開く（?pf=&pt=）
    const p = typeof window !== "undefined" ? planPeriodFromSearchOf(window.location.search) : null;
    if (p) { setPeriod(p); setAnchor(planAnchorOf(p, bizToday)); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const days = useMemo(() => planWeekOf(anchor), [anchor]);
  const month = anchor.slice(0, 7);
  const range = useMemo(() => planLoadRangeOf(period, anchor), [period, anchor]);
  const castIds = useMemo(() => casts.map((c) => c.id), [casts]);
  const { data, err, reload, loading } = usePlanData(storeId, castIds, range.from, range.to, canSeeLabor ? month : null, bizToday);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "warn"; text: string } | null>(null);
  const [periodWin, setPeriodWin] = useState<{ from: string; to: string; err: string | null } | null>(null);
  const [entry, setEntry] = useState<PlanEntry | null>(null);
  const [entrySel, setEntrySel] = useState<Set<string>>(new Set()); // ★E: 最初は未選択
  const [win, setWin] = useState<PlanCell | null>(null); // ★日の窓の便: マスの窓（どこを押しても同じ窓）
  const [bandAdd, setBandAdd] = useState<{ date: string; band: DayBand } | null>(null); // ★時間帯別の［＋］（相談役 12/23 朝）: 日の窓と同じ「キャストを追加」の窓
  const [conf, setConf] = useState<PlanConfirmScope | null>(null); // ★日の窓の便: 確定の確かめの窓（日ごと・選んだ日・この週・期間ぜんぶ）
  const [picked, setPicked] = useState<Set<string>>(new Set()); // ★相談役 12/22 夜の 8: チェックした日（どの幅でも・週や期間や見方を替えたら消える）
  const [shortWin, setShortWin] = useState(false);
  const [undo, setUndo] = useState<{ castId: string; date: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  // ★日の窓の便（夕の 5・7）: どの幅も 7 日の表。〜767＝横に送る（2 日が見える・表だけ箱の左右いっぱい）／768 から＝横に送らない（名前の列と字の折り方は箱の幅で決める＝メニューの開き閉じでも変わる）
  const [box, setBox] = useState<{ fit: PlanFit; padL: number; padR: number; dayW: number; nameW: number }>({ fit: "wide", padL: 0, padR: 0, dayW: 92, nameW: 236 });
  // ★12/19 14:02 の f: 頁の一番下に、下に貼りつく帯と下のナビの高さぶんの余白
  const [barSpace, setBarSpace] = useState(0);
  // ★便 C の直し s（相談役 12/21）: 帯は実の下のナビのすぐ上（--nox-bnav-h は 66 で、実のナビは 71 あった＝帯が 5px もぐった）
  const [navH, setNavH] = useState<number | null>(null);

  const openPeriod = (p: PlanPeriod) => {
    setPeriod(p); setAnchor(planAnchorOf(p, bizToday)); setPeriodWin(null); setMsg(null);
    if (typeof window !== "undefined") { const q = new URLSearchParams(window.location.search); q.set("pf", p.from); q.set("pt", p.to); window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`); }
  };
  useEffect(() => {
    const hostOf = () => { const el = scrollRef.current; return el?.parentElement?.closest<HTMLElement>("section, .nox-cardtop") ?? el?.parentElement ?? null; };
    const fit = () => {
      const host = hostOf(); if (!host) return;
      const cs = getComputedStyle(host); const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
      const inner = host.clientWidth - padL - padR; const f = planFitOf(window.innerWidth, inner);
      const n = { fit: f, padL, padR, dayW: planDayW390Of(host.clientWidth), nameW: f === "scroll" ? PLAN_NAME_W390 : f === "dense" ? planDenseNameWOf(inner) : 236 };
      setBox((o) => (o.fit === n.fit && o.padL === n.padL && o.padR === n.padR && o.dayW === n.dayW && o.nameW === n.nameW ? o : n));
    };
    const space = () => { const b = barRef.current; const navEl = document.querySelector<HTMLElement>(".nox-nav-bottom"); const navReal = navEl && getComputedStyle(navEl).display !== "none" ? Math.ceil(window.innerHeight - navEl.getBoundingClientRect().top) : null; setNavH((o) => (o === navReal ? o : navReal)); const nav = navReal ?? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nox-bnav-h")) || 0); setBarSpace(b && window.innerWidth < 900 ? Math.ceil(b.getBoundingClientRect().height + nav) : b ? Math.ceil(b.getBoundingClientRect().height) : 0); };
    fit(); space();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { fit(); space(); }) : null;
    if (ro && barRef.current) ro.observe(barRef.current);
    const h0 = hostOf(); if (ro && h0) ro.observe(h0);
    window.addEventListener("resize", fit); window.addEventListener("resize", space);
    return () => { ro?.disconnect(); window.removeEventListener("resize", fit); window.removeEventListener("resize", space); };
  }, [data, canEdit]);
  const step = (n: -1 | 0 | 1) => { setAnchor(planStepOf(anchor, n, period, bizToday)); setMsg(null); };
  useEffect(() => { // 390 は表示の日（今日など）の 1 つ前の日から見える位置へ
    const el = scrollRef.current; if (!el || box.fit !== "scroll") return; // 横に送る幅だけ（768 からは 7 日が全部見える）
    const i = Math.max(0, days.indexOf(anchor) - 1);
    const col = el.querySelector<HTMLElement>("[data-plan-day]"); const w = col?.getBoundingClientRect().width ?? 92;
    el.scrollLeft = i * w;
  }, [anchor, days, data, box.fit, box.dayW]); // ★便 C の p（相談役 12/19 17:39）: 表のデータが後から届く（本番）と、前は日の列が無い時に一度だけ走って 0 のままだった＝データと日の幅がそろった時にも送る

  const allDays = useMemo(() => planDaysOf(range.from, range.to), [range]);
  const cells = useMemo(() => (data ? casts.flatMap((c) => allDays.map((d) => planCellOf(c.id, d, data.shifts, data.wishes, data.marks))) : []), [data, casts, allDays]);
  const cellsRef = useRef<PlanCell[]>([]); cellsRef.current = cells;
  const cellOf = (castId: string, d: string) => cells.find((c) => c.castId === castId && c.date === d);
  const inPeriod = (d: string) => d >= period.from && d <= period.to;
  const closedOf = (d: string) => (data ? closedEffOf(d, data.closedDows, data.specials) : false);
  const countOf = (d: string) => (data ? planDayCountOf(cells, d, data.needs, data.closedDows, data.specials, data.overrides /* ★シフトの便 3（5）: 日ごとの上書きも数える（月カレンダーと同じ） */) : { have: 0, need: null, closed: false });
  const periodCells = useMemo(() => cells.filter((c) => c.date >= period.from && c.date <= period.to), [cells, period]);
  const confirmIds = useMemo(() => planConfirmIdsOf(periodCells), [periodCells]);
  const placed = useMemo(() => planPlacedCountOf(cells, period), [cells, period]);
  const shortDays = useMemo(() => (data ? planShortDaysOf(period, bizToday, countOf) : []), [data, cells, period, bizToday]); // eslint-disable-line react-hooks/exhaustive-deps
  /** ★シフトの便 3: 日ごとの予想人件費（今ある forecastDay を読むだけ・式は触らない）＝期間の数と週の数で同じ物を使う */
  const dayLaborOf = (d: string): { total: number; unknown: boolean } | null => {
    if (!data) return null;
    const list = data.shifts.filter((s) => s.date === d).map((s) => ({ castId: s.cast_id, startHm: hm5(s.start_hm), endHm: hm5(s.end_hm) }));
    if (!list.length) return null;
    const f = forecastDay(list, comps); return { total: f.total, unknown: f.unknownComp > 0 };
  };
  const labor = useMemo(() => { // ★F: 予想人件費＝今ある計算（forecastDay）を期間の日ごとに足すだけ（式は触らない）
    if (!canSeeLabor || !data) return null;
    return planWeekLaborOf(planDaysOf(period.from, period.to), (d) => !closedOf(d), dayLaborOf);
  }, [canSeeLabor, data, comps, period]); // eslint-disable-line react-hooks/exhaustive-deps
  const wishPeriod = useMemo(() => (data ? planWishPeriodOf(data.periods, days) : null), [data, days]);
  const offOnly = useMemo(() => new Set(offOnlyIds), [offOnlyIds]);
  const showNorm = !!data?.normDays;
  const entryDays = useMemo(() => planDaysOf(period.from > bizToday ? period.from : bizToday, period.to), [period, bizToday]); // ★E: 期間ぜんぶ・過去日は除く
  const ctx: PlanEntryCtx | null = useMemo(() => (data ? {
    days: entryDays, shifts: data.shifts, wishes: data.wishes, marks: data.marks, availByCast: data.availByCast, availTimeByCast: data.availTimeByCast, rankTimeByCast: data.rankTimeByCast,
    unavailByCast: data.unavailByCast, closedDows: data.closedDows, specials: data.specials, hoursOf: (d: string) => planHoursOf(d, data.bhRows, data.specials), fallback: FALLBACK,
  } : null), [data, entryDays]);
  const entryTargets = useMemo(() => (ctx && entry ? planEntryCastIdsOf(entry, castIds, ctx).map((id) => ({ id, name: casts.find((c) => c.id === id)?.name ?? "?", n: planEntryItemsOf(entry, id, ctx).length })).filter((p) => p.n > 0) : []), [ctx, entry, castIds, casts]);
  /** ★便 4 の 1-2: 箱のボタンに出す数（窓を開いた時に入れられる枠と人・同じ計算） */
  const entryCount = useMemo(() => { const of = (k: PlanEntry) => { const ns = ctx ? planEntryCastIdsOf(k, castIds, ctx).map((id) => planEntryItemsOf(k, id, ctx).length).filter((n) => n > 0) : []; return { people: ns.length, items: ns.reduce((a, n) => a + n, 0) }; }; return { wish_days: of("wish_days"), all_but_off: of("all_but_off") }; }, [ctx, castIds]);
  const hasWish = !!data && data.wishes.some((w) => (w.kind ?? "work") !== "off" && w.date >= period.from && w.date <= period.to && castIds.includes(w.cast_id));
  const entryPicked = entryTargets.filter((p) => entrySel.has(p.id));
  const entryN = entryPicked.reduce((a, p) => a + p.n, 0);

  const after = async (text: string | null, warn = false) => { await reload(); onDone(); if (text) setMsg({ kind: warn ? "warn" : "success", text }); };

  useEffect(() => { if (refreshKey) void reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps -- ★日の窓の便: 日の窓で書いた後に読み直す
  useEffect(() => { setPicked(new Set()); }, [days[0], period, entryView]); // eslint-disable-line react-hooks/exhaustive-deps -- ★日の窓の便: 週・期間・見方を替えたら選んだ日を消す

  const unavailOf = (c: PlanCell) => !!data?.unavailByCast[c.castId]?.has(c.date);
  /** すぐ書く 2 つ：空きの［＋］（下書きに入れる）と［↶ 戻す］（外した時の時刻で下書きに戻す） */
  async function press(c: PlanCell): Promise<boolean> {
    if (!canEdit || busy || !ctx || closedOf(c.date)) return false;
    const sp = c.state === "excluded" ? { start: c.start ?? FALLBACK[0], end: c.end ?? FALLBACK[1] } : planAddSpanOf(c.castId, c.date, ctx);
    setBusy(true); setMsg(null);
    const e = await putDraft(createClient(), c, sp.start, sp.end);
    setBusy(false);
    await after(e ? `保存できませんでした：${e}` : null, !!e);
    return !e;
  }
  /** ★日の窓の便（見本 v13・相談役 12/22 夕の 5・6）: マスのどこを押しても同じ窓。空きの［＋］だけはすぐ下書き（出勤不可の登録がある日は理由が要る＝窓）。過ぎた日の確定は開かない */
  async function tap(c: PlanCell) {
    if (!canEdit || busy || closedOf(c.date) || !inPeriod(c.date)) return;
    if (c.state === "fixed" && !placeFixedEditableOf(c.date, bizToday)) return;
    setMsg(null);
    if (c.state === "empty" && !c.wish && !unavailOf(c)) { await press(c); return; }
    setWin(c);
  }
  /** 窓の［外す］で下書きを外した後＝5 秒の戻す帯 */
  const showUndo = (c: PlanCell) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo({ castId: c.castId, date: c.date });
    undoTimer.current = setTimeout(() => setUndo(null), PLAN_UNDO_MS);
  };
  async function runUndo() {
    if (!undo) return;
    const c = cellsRef.current.find((x) => x.castId === undo.castId && x.date === undo.date);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
    if (c && c.state === "excluded") { const ok = await press(c); if (ok) setMsg({ kind: "success", text: "元に戻しました" }); }
  }
  useEffect(() => () => { if (undoTimer.current) clearTimeout(undoTimer.current); }, []);

  /** ★E 入口の 2 つ：選んだ人に、期間ぜんぶの下書きを入れる（過去日は除く） */
  async function runEntry() {
    if (!entry || !ctx) return;
    const supabase = createClient();
    const who = entryPicked;
    setBusy(true); setMsg(null);
    let done = 0, ins = 0, stop: string | null = null;
    for (const p of who) {
      const items = planEntryItemsOf(entry, p.id, ctx);
      if (items.length) {
        const { data: r, error } = await supabase.rpc("shift_bulk_set_daily", { p_cast_id: p.id, p_items: items.map((x) => ({ date: x.date, start_hm: x.start_hm, end_hm: x.end_hm })) });
        if (error) { stop = errJa(error.message); break; }
        ins += Number((r as { inserted?: number } | null)?.inserted ?? 0);
        const skipped = new Set((((r as { skipped?: { date: string }[] } | null)?.skipped) ?? []).map((s) => String(s.date).slice(0, 10)));
        const asks = items.filter((x) => x.ask && !skipped.has(x.date));
        if (asks.length) {
          const { error: e2 } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: p.id, p_items: asks.map((x) => ({ date: x.date, mark: "ask", origin: x.origin, start_hm: x.start_hm, end_hm: x.end_hm })) });
          if (e2) { stop = errJa(e2.message); break; }
        }
      }
      done += 1;
    }
    setBusy(false); setEntry(null);
    await after(stop ? `${planStoppedTextOf(who.length, done, "人")}（${stop}）` : `${who.length} 人・${ins} 枠を下書きに入れました`, !!stop);
  }

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";
  const weekPeriod = useMemo(() => planWeekInPeriodOf(days, period), [days, period]); // ★便 C の s: 表示の週のうち期間の中の日
  const weekIds = useMemo(() => (weekPeriod ? planConfirmIdsOf(cells.filter((c) => c.date >= weekPeriod.from && c.date <= weekPeriod.to)) : []), [cells, weekPeriod]);
  const weekDone = weekIds.length === 0 && cells.some((c) => days.includes(c.date) && inPeriod(c.date) && c.state === "fixed") && !cells.some((c) => days.includes(c.date) && inPeriod(c.date) && (c.state === "ask" || c.state === "proposed")); // ★日の窓の便（v12）: この週の下書きがぜんぶ確定になった
  /** ★相談役 12/22 夜の 8（見本 NOX-select）: 日付のチェックと下の確定のボタン 1 つ（日ごとの［この日を確定］は外した＝月カレンダーの日の窓の下だけに残る） */
  const dayConfOf = (d: string) => (data && inPeriod(d) ? planDayConfirmOf(cells, data.wishes, d, closedOf(d)) : { kind: "none" as const });
  const pickedDays = canEdit ? days.filter((d) => picked.has(d) && dayConfOf(d).kind === "confirm") : [];
  const pickedN = planConfirmIdsForDaysOf(cells, new Set(pickedDays)).length;
  const pickedWord = pickedDays.length === 1 ? planDayLabelOf(pickedDays[0]) : `選んだ ${pickedDays.length} 日`;
  const askPicked = () => setConf({ key: pickedDays.length === 1 ? "day" : "picked", title: planPickedConfirmOf(pickedDays.length, pickedN, pickedWord), days: pickedDays, word: pickedWord });
  useEffect(() => { // 下書きが 0 になった日はチェックの控えからも消す（後で［＋］を入れた時に、押していないチェックが付いて見えない）
    if (!data) return;
    setPicked((o) => { const n = new Set([...o].filter((d) => planConfirmIdsForDaysOf(cells, new Set([d])).length > 0)); return n.size === o.size ? o : n; });
  }, [cells, data]);
  const askWeek = () => { if (weekPeriod) setConf({ key: "week", title: `${planWeekRangeTextOf([weekPeriod.from, weekPeriod.to])} の下書き ${weekIds.length}枠を確定`, days: planDaysOf(weekPeriod.from, weekPeriod.to), word: "この週" }); };
  const askAll = () => setConf({ key: "all", title: `${planPeriodTextOf(period)} の下書き ${confirmIds.length}枠を確定`, days: planDaysOf(period.from, period.to), word: "期間" });
  const weekCount = planWeekCountOf(days, inPeriod, countOf); // ★シフトの便 3: 週の頭の「配置／必要」
  const weekLabor = canSeeLabor && data ? planWeekLaborOf(days, (d) => inPeriod(d) && !closedOf(d), dayLaborOf) : null; // ★シフトの便 3: 週の予想人件費（owner／manager だけ）
  const canPrev = planCanStepOf(anchor, -1, period), canNext = planCanStepOf(anchor, 1, period);
  const todayIn = inPeriod(bizToday);

  /** 状態の札（下書き・✓ 確定・外した …）＝「人から」のマスと時間帯別の札で同じ物（★相談役 12/23 朝の 3: 時間帯別は地の色だけで見分けていた） */
  const stateBadge = (c: PlanCell) => { const k = TONE[planToneOf(c)]; return c.state === "empty" ? null : <span data-plan-badge={c.state} style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: c.state === "proposed" ? "var(--ink)" : k.fg, border: `1.5px solid ${c.state === "proposed" ? "var(--ink)" : k.fg}`, borderRadius: 4, padding: "0 4px", lineHeight: 1.35, whiteSpace: "nowrap", flex: "0 0 auto" }}>{PLAN_BADGE[c.state]}</span>; };
  /** 表のマス（v6） */
  const cellBtn = (c: PlanCell) => {
    const tone = planToneOf(c); const k = TONE[tone]; const closed = closedOf(c.date);
    const word = c.state === "empty" ? planEmptyWordOf(c) : PLACE_WORD6[c.state];
    const time = c.state === "empty" ? (c.wish?.kind === "work" ? planTimeOf(c.wish.start, c.wish.end) : "") : planTimeOf(c.start, c.end);
    const pressable = canEdit && !closed && (c.state !== "fixed" || placeFixedEditableOf(c.date, bizToday));
    const asked = c.state !== "empty" && !!data && planWishAskedOf(data.wishes, c.castId, c.date); // ★便 C の w: 出勤の希望が出ている日は状態に関わらず「希望」
    // ★シフトの便 3（相談役 12/21 夜の 1）: 「希望」の印は札と同じ段の右（前はマスの右上の角に重ねていた）
    const wishMark = asked ? <span aria-label="本人の希望あり" data-plan-wish-mark="row" style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: "var(--ink)", border: "1.5px solid var(--ink)", borderRadius: 4, padding: "0 3px", lineHeight: 1.3, flex: "0 0 auto" }}>{PLAN_WISH_MARK}</span> : null;
    // ★シフトの便 3（相談役 12/21 夜の 1）: マスの左上に状態の札（下書き＝青・確定＝緑＋✓・外した＝赤）。空き（＋・休・希望）は今の字のまま
    const badge = stateBadge(c)/* ★便 3 の残り（相談役 12/21 夜）: 今ある確認待ち（proposed）の行は白の枠の「確認待ち」の札で出す（入口は旗 SHOW_PROPOSE の後ろのまま・DB は変えない） */;
    const wordJsx = c.state === "empty"
      ? <span style={{ display: "block", fontSize: !c.wish ? 18 : 16, fontWeight: 800, whiteSpace: "nowrap" }}>{word}</span>
      : <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 4, padding: "0 6px" }} data-plan-badge-row="1">{badge}{wishMark}</span>;
    // ★シフトの便 3（相談役 12/21 夜の 1）: 時刻は白・16px（外したは取り消し線）。空きの希望の時刻（点線の日）も同じ白
    const timeJsx = time ? (() => { const [a, b] = planTimeLinesOf(time); return (
      <span className="num" style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)", overflowWrap: "normal", padding: "0 6px", textDecoration: c.state === "excluded" ? "line-through" : undefined }} data-plan-time="1"><span style={{ whiteSpace: "nowrap" }} data-plan-time2="0">{a}</span>{b && <><wbr /><span style={{ whiteSpace: "nowrap" }} data-plan-time2="1">{b}</span></>}</span>); })() : null;
    return (
      <button type="button" disabled={!pressable || busy} onClick={() => void tap(c)} data-plan-cell={c.state} data-plan-tone={tone}
        aria-label={`${castName(c.castId)} ${planDayLabelOf(c.date)} ${c.state === "empty" ? (c.wish ? wishTextOf(c.wish) : "下書きを入れる") : `${PLACE_WORD[c.state]}${time ? ` ${time}` : ""}`}${pressable && !(c.state === "empty" && !c.wish) ? "（窓を開く）" : ""}`}
        style={{ position: "relative", display: "grid", gridTemplateRows: time ? "minmax(44px, auto) minmax(44px, auto)" : undefined, alignItems: "center", width: "100%", minHeight: time ? 88 : 66, border: 0, borderRadius: 0, outline: k.ol, outlineOffset: -5, background: "transparent", color: k.fg, padding: "4px 0", cursor: pressable ? "pointer" : "default", textAlign: c.state === "empty" ? "center" : "left", lineHeight: 1.35, opacity: 1 }}>
        {wordJsx}
        {timeJsx && <span style={{ textAlign: "center" }}>{timeJsx}</span>}
      </button>
    );
  };
  /** ★シフトの便 3（相談役 12/21 夜の 1）: 日の頭「21（月）」。★相談役 12/22 夜の 8: 下書きのある日は、どの幅でもチェックの箱（日付のマス全体が押せる） */
  const boxPx = box.fit === "dense" ? 17 : 20;
  const dayHead = (d: string) => canEdit && dayConfOf(d).kind === "confirm" ? (() => { const on = picked.has(d); return (
    <button type="button" role="checkbox" aria-checked={on} disabled={busy} onClick={() => setPicked((o) => { const n = new Set(o); if (n.has(d)) n.delete(d); else n.add(d); return n; })} aria-label={`${planDayLabelOf(d)} の下書きを確定に入れる`} data-plan-pick={d}
      style={{ width: "100%", minHeight: 48, border: 0, borderRadius: 0, background: "transparent", color: "var(--ink)", padding: 0, cursor: "pointer", display: "inline-flex", flexDirection: box.fit === "dense" && box.nameW <= 104 ? "column" : undefined /* 1 日の列が 84 の幅＝四角と日付が横に並ばない（測り 12/22）＝縦に重ねる */, alignItems: "center", justifyContent: "center", gap: box.fit === "dense" && box.nameW <= 104 ? 1 : 4 }}>
      <span aria-hidden="true" data-plan-pick-box="1" style={{ width: boxPx, height: boxPx, flex: "0 0 auto", borderRadius: 4, border: `1px solid ${on ? "var(--primary-hover)" : "var(--shift-line2)"}`, background: on ? "var(--primary)" : "transparent", color: "var(--ink)", fontSize: 14, fontWeight: 800, lineHeight: `${boxPx - 2}px`, textAlign: "center" }}>{on ? "✓" : ""}</span>
      <b className="num" style={{ fontSize: 16, fontWeight: 800, whiteSpace: "nowrap", letterSpacing: box.fit === "dense" ? "-.03em" : undefined }} data-plan-day-head={d}>{planDayHeadOf(d)}</b>
    </button>); })() : <b className="num" style={{ fontSize: 16, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-day-head={d}>{planDayHeadOf(d)}</b>;
  /** ★シフトの便 3（Agoora の決め＝BANZEN にそろえる）: 「5/4」と札（OK＝緑・多い +N＝緑・不足 あと N＝赤・未定＝赤の枠と赤の字）。地の塗りはやめた（札で示す） */
  const countCell = (d: string) => {
    if (!inPeriod(d)) return <span style={{ fontSize: 16 }}>—</span>;
    const k = countOf(d);
    return (
      <>
        <span className="num" style={{ display: "block", fontSize: 18, fontWeight: 800 }} aria-label={k.closed ? "休業" : undefined}>{planCountTextOf(k.have, k.need, k.closed)}</span>
        {!k.closed && planCountSubOf(k.have, k.need).text && <span style={{ display: "block", marginTop: 2 }}><FitTag have={k.have} need={k.need} /></span>}
        {canEdit && !k.closed && <PlanDayNote v={dayConfOf(d)} date={d} plain onWish={wishList ? wishList.open : null} />}{/* ★相談役 12/22 夜の 8: 希望だけ残る日の赤い字と「✓ 確定済み」（確定のボタンは日付のチェックと下の 1 つに） */}
      </>
    );
  };
  /** ★シフトの便 3（相談役 12/21 夜の 1）: 休業の日は斜線（前は灰の塗りと字「休業」） */
  const HATCH = "repeating-linear-gradient(135deg, transparent 0 7px, var(--line2) 7px 9px)";
  /** ★相談役 12/22 夜の 10（見本 NOX-select）: 青い枠の列＝チェックした日。今日は日付の上の太い線だけ（前は今日の列に青い枠＝チェックと見分けがつかない） */
  const todayStyle = (d: string, last = false, head = false): React.CSSProperties => { const sh = [...(pickedDays.includes(d) ? ["inset 2px 0 var(--primary)", "inset -2px 0 var(--primary)", ...(last ? ["inset 0 -2px var(--primary)"] : [])] : []), ...(head && (d === bizToday || pickedDays.includes(d)) ? ["inset 0 3px var(--primary)"] : [])]; return sh.length ? { boxShadow: sh.join(", ") } : {}; };

  return (
    <div data-plan-board="1" data-plan-v6="1" style={{ ["--p6-bar-space" as string]: `${barSpace + 8}px` } as React.CSSProperties}>
      <style>{`
.nox-p6-scroll { overflow-x: auto; border: 2px solid var(--shift-line); border-radius: 10px; } /* ★便 4 の 3-6: 線をはっきり（外枠 2px・マス 1px・頭の下と名前の右 2px） */
.nox-p6 { border-collapse: separate; border-spacing: 0; table-layout: fixed; width: 100%; min-width: 0; text-align: center; } /* ★日の窓の便: 768 からは箱の幅に合わせる（日の列は残りを 7 等分・横に送らない） */
.nox-p6 th, .nox-p6 td { padding: 0; border-right: 1px solid var(--shift-line); border-bottom: 1px solid var(--shift-line); }
.nox-p6 thead th { background: var(--shift-head); border-bottom: 2px solid var(--shift-line2); }
.nox-p6 .nox-p6-name { position: sticky; left: 0; z-index: 2; width: var(--p6-nw, 236px); background: var(--shift-name); text-align: left; padding: 4px 8px; border-right: 2px solid var(--shift-line2); }
.nox-p6 thead .nox-p6-name { background: var(--shift-head); }
.nox-p6-scroll[data-fit="scroll"] .nox-p6 { width: max-content; }
.nox-p6-scroll[data-fit="scroll"] .nox-p6-name { width: var(--p6-nw, 104px); min-width: var(--p6-nw, 104px); max-width: var(--p6-nw, 104px); padding: 4px 6px; }
.nox-p6-scroll[data-fit="scroll"] .nox-p6-day { width: var(--p6-dw, 92px); min-width: var(--p6-dw, 92px); max-width: var(--p6-dw, 92px); }
.nox-p6-scroll[data-fit="scroll"] { border-left: 0; border-right: 0; border-radius: 0; }
.nox-p6-scroll:not([data-fit="scroll"]) { overflow-x: visible; }
.nox-p6-scroll[data-fit="dense"] .nox-p6-name { padding: 4px 6px; }
[data-plan-board] .nox-helpq { position: relative; }
[data-plan-board] .nox-helpq::after { content: ""; position: absolute; inset: -7px 0; } /* 見た目 30・押せる高さ 44 */
.nox-p6-head2 { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; align-items: start; margin: 0 0 10px; } /* ★相談役 12/22 夜の 8: 左＝作成期間と必要人数・右＝希望の取り込み */
.nox-p6-head2-l { display: grid; gap: 8px; }
.nox-p6-head2 .nox-p6-period, .nox-p6-head2 .nox-p6-wishbox { margin: 0 !important; }
@media (max-width: 767px) { .nox-p6-head2 { grid-template-columns: minmax(0, 1fr); gap: 8px; margin: 0 0 8px; } }
.nox-p6-wishbox { border: 1px solid var(--line2); border-radius: 10px; padding: 6px 10px 8px; margin: 0 0 8px; }
.nox-p6-wish2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 4px; }
.nox-p6 .nox-p6-sum { width: 110px; }
.nox-p6-bar { bottom: 0; }
.nox-p6-totals { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; border: 1px solid var(--line2); border-radius: 8px; margin-top: 12px; }
.nox-p6-totals > * { text-align: center; padding: 10px 6px; font-size: 14px; font-weight: 700; color: var(--ink); background: transparent; border: 0; }
.nox-p6-totals > * + * { border-left: 1px solid var(--line2); }
.nox-p6-totals b { display: block; font-size: 20px; font-weight: 800; }
.nox-p6-week { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: space-between; margin: 10px 0; }
.nox-p6-week > span { display: inline-flex; align-items: center; gap: 6px; }
.nox-p6-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; font-size: 14px; font-weight: 700; margin: 0 0 8px; }
.nox-p6-legend [data-plan-legend-badge], .nox-p6-legend [data-plan-legend-wish] { display: inline-flex; align-items: center; justify-content: center; min-height: 26px; line-height: 1; } /* ★便 3 の書込の絵の直し 1（相談役 12/21 夜の 4）: 凡例の札の字を上下中央 */
[data-plan-board] :is(button, a, summary) { scroll-margin-bottom: var(--p6-bar-space, 0px); }
.nox-p6-tools { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
[data-plan-board] .nox-p6-print-low { display: flex; margin: 10px 0 0; justify-content: center; } /* ★見本 NOX-select: どの幅でも表の下 */
@media (min-width: 768px) { [data-plan-board] .nox-p6-print-low a { flex: 0 0 57% !important; } }
.nox-p6-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 10px; } /* ★シフトの便 3: 上の段を 1 行に */
.nox-p6-views { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; min-width: 300px; } /* ★便 3 の残り: 人から｜時間帯別｜月カレンダー＝3 等分 */
/* ★便 3（相談役 12/21 夜の 9 の 2・3）: 390・430 の上の段を低く（表の頭まで 360px 以内）・字 14 以上・押せる高さ 44 */
.nox-p6-wl-short { display: none !important; }
.nox-p6-thisweek-n { display: inline-flex !important; align-items: center; justify-content: center; }
.nox-p6-top > .nox-p6-views { flex: 1 1 320px; }
.nox-p6-top > .nox-p6-weekgo { flex: 1 1 360px; margin: 0; }
.nox-p6-weekgo > .nox-p6-wknav { display: grid; grid-template-columns: 44px minmax(0, 1fr) 44px auto; width: 100%; text-align: center; }
@media (max-width: 479px) {
  .nox-p6-period { min-height: 44px !important; padding: 4px 12px !important; margin-bottom: 8px !important; }
  .nox-p6-top { gap: 6px; margin: 0 0 6px; }
  .nox-p6-views > button { min-height: 44px !important; }
  .nox-p6-week { margin: 6px 0 !important; gap: 4px !important; }
  .nox-p6-week > .nox-p6-wknav { grid-template-columns: 44px minmax(0, 1fr) 44px auto !important; gap: 4px !important; }
  .nox-p6-week [data-plan-wlabel] { font-size: 15px !important; text-align: center; }
  .nox-p6-thisweek-n { white-space: nowrap; padding: 0 8px !important; }
  .nox-p6-wl-long { display: none; }
  .nox-p6-wl-short { display: inline !important; }
  .nox-p6-week > .nox-p6-wkstat { display: flex !important; flex-wrap: wrap; column-gap: 12px; row-gap: 0; }
  .nox-p6-legend { display: flex !important; flex-wrap: wrap; gap: 6px; margin: 0 0 6px; }
  .nox-p6-legend [data-plan-legend-badge], .nox-p6-legend [data-plan-legend-wish] { white-space: nowrap; }
  .nox-p6-band-w { font-size: 16px !important; }
}
/* ★日の窓の便の直し（相談役 12/22 夜の 4）: 360 は週の日付が［›］に触れた＝字 14・［今週］の左右を詰める（430・390 は今のまま） */
@media (max-width: 379px) {
  .nox-p6-week [data-plan-wlabel] { font-size: 14px !important; letter-spacing: -.035em; }
  .nox-p6-week .nox-p6-thisweek-n { padding: 0 6px !important; }
}
@media (max-width: 479px) { .nox-p6-views { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr); } .nox-p6-views > button { padding: 4px 6px !important; word-break: keep-all; } } /* ★便 3 の絵（390）: 「月カレンダー」を言葉の途中で割らない（字 16 のまま） */
@media (max-width: 379px) { .nox-p6-views { min-width: 0; } .nox-p6-views > button { font-size: 15px !important; padding: 4px 2px !important; } }
/* ★日付のチェックの絵（768）: 切り替えと週の送りが 1 段に並ぶ細い幅＝［月カレンダー］を折らない・週の字は短い形で［›］に触れない */
@media (min-width: 480px) and (max-width: 999px) { .nox-p6-views { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr); } .nox-p6-views > button { padding: 4px 6px !important; word-break: keep-all; } .nox-p6-wl-long { display: none; } .nox-p6-wl-short { display: inline !important; } .nox-p6-week [data-plan-wlabel] { font-size: 16px !important; text-align: center; } }
.nox-p6-wkstat { display: inline-flex; flex: 1 1 100%; justify-content: space-between; gap: 6px 16px; flex-wrap: wrap; align-items: baseline; }
@media (max-width: 767px) {
  [data-plan-board] .nox-p6-tools[data-plan-tools] { display: none !important; }
  .nox-p6-views { flex: 1 1 100%; }
}
@media (max-width: 899px) {
  .nox-p6-week { flex-direction: column; align-items: stretch; }
  .nox-p6-week > span { display: grid; gap: 6px; }
  .nox-p6-week > .nox-p6-wkstat { display: flex; }
  .nox-p6-week > .nox-p6-wknav { grid-template-columns: 44px minmax(0, 1fr) 44px auto; }
  .nox-p6-week > .nox-p6-wktools { grid-template-columns: 1fr; }
  .nox-p6 .nox-p6-sum { width: 96px; min-width: 96px; }
  .nox-p6-bar { bottom: var(--nox-bnav-h, 0px); }
  .nox-p6-totals > * { padding: 8px 4px; }
  .nox-p6-totals b { font-size: 18px; } /* ★便 4 の 1-5: 1 段に 3 つ */
  .nox-p6-tools > * { flex: 1 1 100%; }
}`}</style>
      {/* ★B-2（相談役 12/17 20:36）: 手順は折りたたみに残す（★シフトの便 2: v6 の流れに字を合わせた） */}
      {/* ★シフトの便 3（相談役 12/21 夜の 3）: 「シフト作成の手順」は「？ 使い方」の中へ（字は変えない） */}
      {/* ★相談役 12/22 夜の 8（見本 NOX-select）: 上の段＝左に作成期間と「必要人数を設定」・右に「希望の取り込み」の箱（〜767 は縦に並ぶ） */}
      <div className="nox-p6-head2" data-plan-head="1">
      <div className="nox-p6-head2-l">
      {/* A 期間 */}
      <button type="button" onClick={() => setPeriodWin({ from: period.from, to: period.to, err: null })} className="nox-p6-period" style={{ ...t.btnGhost, width: "100%", display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", alignItems: "center", gap: 8, textAlign: "left", minHeight: 48, padding: "6px 14px" }} data-plan-period="1">
        {/* ★相談役 12/22 夜の 10（見本 NOX-select）: 1 行＝作成期間・期間・変える ▾（年は、年をまたぐ時だけ・入らない時は期間が下に折れる） */}
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 12 }}><span style={{ fontSize: 14, fontWeight: 700 }}>作成期間</span><b className="num" style={{ margin: "0 auto", color: "var(--ink)", fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-period-text="1">{planPeriodShortOf(period)}</b></span>
        <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: "nowrap" }}>変える ▾</span>
      </button>
      {needsBtn}
      </div>
      {/* ★便 4 の 1-2（見本 v8）: 希望の取り込みの箱（入口の 2 つ・字は希望した日／休み希望以外・右に使い方）。塗るのは確定のボタンだけ＝ここは青の枠 */}
      <div className="nox-p6-wishbox" data-plan-wishbox="1">
      {/* ★言葉の便（相談役 12/22 夕の 13）: 説明は題の行の下に、箱の幅いっぱいで開く（題とボタンは動かさない） */}
      <div data-plan-howto="1"><HelpQ word="使い方" row={{ left: <b style={{ fontSize: 16, fontWeight: 800 }}>希望の取り込み</b>, style: { justifyContent: "space-between" } }}><span style={{ display: "block" }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>シフト作成の手順</span>
        <ol style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.7, margin: "6px 0 0", paddingLeft: 22 }}>
          <li>期間を選ぶ（既定は今月・1 週ずつ表示）</li>
          <li>まとめて入れる（下の 2 つのボタン・選んだ人に期間ぜんぶの下書きを入れます）</li>
          <li>余分を外す（マスを押して［外す］。5 秒の間は［戻す］で戻せます。後で戻す時は、「外した」のマスを押して［下書きに戻す］）</li>
          <li>確定（日付にチェックした日だけか、チェックなしで［この週の下書き N枠を確定］・確定すると本人に通知されます）</li>
        </ol>
        {howtoExtra && <div style={{ marginTop: 12 }} data-plan-howto-flow="1"><p style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: "0 0 4px" }}>シフトの流れ</p><p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px" }}>希望の受付 → 確認 → 確定</p>{howtoExtra}</div>}
      </span></HelpQ></div>
        {wishList && <button type="button" onClick={wishList.open} style={{ ...(wishList.n > 0 ? t.btnGold : t.btnGhost), width: "100%", fontSize: 14, fontWeight: wishList.n > 0 ? 800 : 700, minHeight: 44, marginTop: 4, marginBottom: 6 }} data-plan-wish-list={wishList.n > 0 ? "fill" : "line"}>希望の一覧を見る{wishList.n > 0 ? `（${wishList.n}件）` : ""} ›</button>}{/* ★相談役 12/22 夜の 8（Agoora の決め）: 1 件からは青の塗り・0 件は青の枠 */}
        {canEdit && data && (() => {
          const wishN = entryCount.wish_days.items, offN = entryCount.all_but_off.people;
          const btn = (k: PlanEntry, top: string, n: string) => <button key={k} type="button" disabled={busy} onClick={() => { setEntry(k); setEntrySel(new Set()); }} style={{ ...t.btnGhost, fontSize: 14, fontWeight: 700, minHeight: 56, padding: "2px 4px", lineHeight: 1.3, display: "block", whiteSpace: "normal", ...(wishN > 0 && offN > 0 ? {} : wishN > 0 ? { gridColumn: "1 / -1", minHeight: 44 } : {}) }} data-plan-entry={k}><span style={{ display: "inline-block", wordBreak: "keep-all" }}>{top}<wbr />下書きに入れる</span> <b className="num" style={{ display: "inline-block", whiteSpace: "nowrap", fontSize: 16, fontWeight: 800, color: "var(--ink)" }}>{n}</b></button>;
          return (
            <div className="nox-p6-wish2" data-plan-entry-tools="1">
              {wishN > 0 ? btn("wish_days", "希望した日を", `＋${wishN} 枠`)
                : <div data-plan-wish-done={hasWish ? "done" : "none"} style={{ minHeight: 44, borderRadius: 10, border: "1px solid var(--shift-done-line)", background: "var(--shift-done-bg)", color: "var(--shift-note)", display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", fontSize: 14, fontWeight: 700, padding: "4px 6px", ...(offN > 0 ? {} : { gridColumn: "1 / -1" }) }}>{hasWish ? "✓ すべての希望を下書きに反映済み" : "この期間の出勤の希望は、まだありません"}</div>}
              {offN > 0 && btn("all_but_off", "休み希望以外を", `${offN} 人`)}
            </div>
          );
        })()}
      </div>
      </div>

      {/* ★シフトの便 3（相談役 12/21 夜の 1）: 上の段＝［人から｜月カレンダー］・全部入れる 2 つ（枠だけのボタン）・右に［この週を印刷］［今週］（印刷と今週は人からの表の時だけ）。
          青の塗りは「選んだ切り替え」と下の確定のボタンだけ（★便 C の r の切り替えの形は前のまま） */}
      <div className="nox-p6-top" data-plan-top="1">
        {altViews && (
          <div role="tablist" aria-label="入れ方" className="nox-p6-views" data-plan-views="1">
            {PLAN_ENTRY_VIEWS.map(([k, w]) => (
              <button key={k} type="button" role="tab" aria-selected={entryView === k} onClick={() => setEntryView(k)} style={{ ...(entryView === k ? t.btnGold : t.btnGhost), minHeight: 48, fontSize: 16, lineHeight: 1.3, padding: "4px 12px", whiteSpace: "normal", fontWeight: entryView === k ? 800 : 700 }} data-plan-view={k} data-on={entryView === k ? "1" : "0"}>{w}</button>
            ))}
          </div>
        )}
        {(entryView === "table" || entryView === "band") && (/* ★相談役 12/22 夜の 8・10（見本 NOX-select）: 2 段目＝左に切り替え・右に週の送りと［今週］（［この週を印刷］は表の下） */
        <div className="nox-p6-week nox-p6-weekgo" data-plan-weekgo="1">
        <span className="nox-p6-wknav">
          <button type="button" disabled={!canPrev || loading /* ★シフトの便 3（5）: 読み込み中は送れない */} onClick={() => step(-1)} aria-label="前の週" style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, minWidth: 44, padding: "0 10px" }} data-plan-prev="1">‹</button>
          <b className="num" style={{ fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-wlabel="1"><span className="nox-p6-wl-long">{planWeekRangeDowTextOf(days)}</span><span className="nox-p6-wl-short" data-plan-wlabel-short="1">{planWeekRangeShortDowTextOf(days)}</span></b>
          <button type="button" disabled={!canNext || loading} onClick={() => step(1)} aria-label="次の週" style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, minWidth: 44, padding: "0 10px" }} data-plan-next="1">›</button>
          {entryView === "table" && <button type="button" className="nox-p6-thisweek-n" disabled={!todayIn || loading} onClick={() => step(0)} style={{ ...t.btnGhost, fontSize: 14, fontWeight: 700, minHeight: 44, padding: "0 10px" }} data-plan-thisweek-n="1">今週</button>}{/* ★便 3（相談役 12/21 夜の 9 の 2）: 390・430 は［今週］を週の送りの行に（★夜の 10: どの幅でもここ 1 つ） */}
        </span>
        </div>
        )}
      </div>
      {altViews && entryView === "cal" && <div style={{ marginBottom: 12 }} data-plan-alt="cal">{altViews.cal}</div>}
      <div style={entryView === "table" || entryView === "band" ? undefined : { display: "none" }} data-plan-view-table="1">{/* ★時間帯別も同じ表の箱（行だけ替える） */}

      {/* 週の頭（★シフトの便 3: 「12/21（月）〜 12/27（日）」・右に週の「配置／必要」と週の予想人件費） */}
      <div className="nox-p6-week" data-plan-week="1">
        {data && (
          <span className="nox-p6-wkstat" data-plan-week-stat="1">
            <span style={{ fontSize: 14, fontWeight: 700 }}>配置／必要 <b className="num" style={{ fontSize: 18, fontWeight: 800 }} data-plan-week-count="1">{planWeekCountTextOf(weekCount)}</b></span>
            {weekLabor && <span style={{ fontSize: 14, fontWeight: 700 }}>予想人件費（この週）<b className="num" style={{ fontSize: 18, fontWeight: 800 }} data-plan-week-labor="1">¥{weekLabor.total.toLocaleString()}</b></span>}
          </span>
        )}
      </div>

      {err && <p style={{ color: "var(--danger)", fontSize: 16, fontWeight: 700 }}>読めませんでした（{err}）</p>}
      {msg && <Message kind={msg.kind} style={{ marginBottom: 10 }}>{msg.text}</Message>}

      {canEdit && days.some((d) => dayConfOf(d).kind === "confirm") && <p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px", textAlign: "center" }} data-plan-pick-guide="1">{PLAN_PICK_GUIDE}</p>}
      {/* B 表（どの幅も 7 日の表・〜767 は 2 日ぶんが見える横送りで名前の列は固定・768 からは横に送らない） */}
      <div ref={scrollRef} className="nox-p6-scroll" data-plan-table="1" data-fit={box.fit} style={box.fit === "scroll" ? { marginLeft: -box.padL, marginRight: -box.padR } : undefined}>
        {data && (
          <table className="nox-p6" style={{ ["--p6-dw" as string]: `${box.dayW}px`, ["--p6-nw" as string]: `${box.nameW}px` } as React.CSSProperties}>
            <thead>
              <tr>
                <th className="nox-p6-name" style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" }} data-plan-name-head="1">{entryView === "band" ? "時間帯" : "キャスト"}{entryView !== "band" && showNorm && <><br /><span data-plan-norm-head="1" style={{ wordBreak: "keep-all", overflowWrap: "normal" }}>出勤／<wbr />ノルマ</span></>}{entryView !== "band" && !showNorm && <><br />出勤</>}</th>{/* ★便 C の v（相談役 12/21 昼）: 右端の列を外し、左の頭を 2 行に（字は Agoora の返事で変わるかもしれない） */}
                {days.map((d) => <th key={d} className="nox-p6-day" style={{ height: 48, ...todayStyle(d, false, true), background: closedOf(d) ? HATCH : pickedDays.includes(d) ? "var(--primary-soft)" : undefined }} data-plan-day={d} data-plan-closed={closedOf(d) ? "1" : undefined}>{dayHead(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr data-plan-count-row="1">
                <th className="nox-p6-name" style={{ fontSize: 14, fontWeight: 700 }}>配置 / 必要</th>
                {days.map((d) => { const k = countOf(d); return (
                  <td key={d} className="nox-p6-day" style={{ padding: "6px 0", verticalAlign: "top", ...todayStyle(d), background: inPeriod(d) && k.closed ? HATCH : pickedDays.includes(d) ? "var(--primary-soft)" : undefined }} data-plan-count={d}>{countCell(d)}</td>
                ); })}
              </tr>
              {entryView === "band" && PLAN_BANDS.map(([b, w], bi) => (/* ★便 3 の残り（v7b の時間帯別）: 行＝開始の時間帯・マス＝その時間帯に始まる人の札（押した時は人からの札と同じ） */
                <tr key={b} data-plan-band={b}>
                  <th className="nox-p6-name"><span className="nox-p6-band-w" style={{ display: "block", fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }}>{w}</span><span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>開始</span></th>
                  {days.map((d) => { const last = bi === PLAN_BANDS.length - 1; const inB = casts.map((c) => cellOf(c.id, d)).filter((x): x is NonNullable<typeof x> => !!x && x.state !== "empty" && planBandOf(x.start) === b); return (
                    <td key={d} className="nox-p6-day" style={{ ...todayStyle(d, last), background: closedOf(d) && inPeriod(d) ? HATCH : undefined, verticalAlign: "top" }} data-plan-band-cell={d}>
                      {!inPeriod(d) ? <span style={{ display: "block", fontSize: 16, padding: "20px 0" }}>—</span>
                        : closedOf(d) ? <span style={{ display: "block", minHeight: 66 }} aria-label="休業" />
                        : <span style={{ display: "flex", flexDirection: "column", gap: 4, padding: 4, minHeight: 66 }}>{inB.map((x) => { const k = TONE[planToneOf(x)]; return (
                          <button key={x.castId} type="button" disabled={busy || !canEdit || (x.state === "fixed" && !placeFixedEditableOf(x.date, bizToday))} onClick={() => void tap(x)} data-plan-band-chip={x.state}
                            aria-label={`${castName(x.castId)} ${planDayLabelOf(x.date)} ${PLACE_WORD[x.state]} ${planTimeOf(x.start, x.end)}`}
                            style={{ minHeight: 44, border: 0, borderRadius: 6, outline: k.ol, outlineOffset: -3, background: k.bg, color: k.fg, fontSize: 14, fontWeight: 800, padding: "4px 6px", textAlign: "left", cursor: canEdit ? "pointer" : "default", textDecoration: x.state === "excluded" ? "line-through" : undefined }}>
                            {stateBadge(x)}<span style={{ display: "block", color: "var(--ink)", marginTop: 2 }}>{castName(x.castId)}</span><span className="num" style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{planTimeOf(x.start, x.end)}</span>
                          </button>); })}
                          {ctx && bandAddOpenOf(d, { canEdit, inPeriod: inPeriod(d), closed: closedOf(d), bizToday }) && (/* ★見本 v7b の［＋］（作り残し・相談役 12/23 朝）: 札の下・空きのマスにも */
                            <button type="button" disabled={busy} onClick={() => { setMsg(null); setBandAdd({ date: d, band: dayBandOf(b, (ctx.hoursOf(d) ?? FALLBACK)[0]) }); }} aria-label={`${planDayLabelOf(d)} ${w}にキャストを追加`} data-plan-band-add={b}
                              style={{ width: "100%", minHeight: 44, flex: inB.length ? undefined : 1, border: 0, borderRadius: 6, background: "transparent", color: "var(--ink)", fontSize: 18, fontWeight: 800, padding: 0, cursor: "pointer" }}>＋</button>)}</span>}
                    </td>
                  ); })}
                </tr>
              ))}
              {entryView !== "band" && casts.map((c, ri) => { const sub = planSubmitOf(c.id, wishPeriod, data.wishDates, offOnly.has(c.id)); const an = attendNormOf(planMonthDaysOf(c.id, cells, month), data.normDays ? data.normDays[c.id] ?? null : null) /* ★便 4 の 2: ノルマはオーナーと店長だけ（normDays が読めない人は「出勤 N 日」だけ） */; return (
                <tr key={c.id} data-plan-row={c.id}>
                  <th className="nox-p6-name">
                    {onPickCast && canEdit /* ★便 C の r の直し（相談役 12/21）: 名前を押すと「名前から複数日」の窓（その人を選んだ形）。★シフトの便 3（相談役 12/21 夜の 1）: 名前は白・太・「›」（前は青の下線） */
                      ? <button type="button" onClick={() => onPickCast(c.id)} aria-label={`${c.name} のシフトを名前から複数日で入れる`} style={{ display: "flex", alignItems: "center", gap: 4, width: "100%", padding: 0, border: 0, background: "transparent", color: "var(--ink)", textAlign: "left", fontSize: 16, fontWeight: 800, lineHeight: 1.3, cursor: "pointer", minHeight: 44 }} data-plan-pick-cast={c.id}><span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{c.name}</span><span aria-hidden="true" style={{ flex: "0 0 auto", fontWeight: 800 }}>›</span></button>
                      : <span style={{ display: "block", fontSize: 16, fontWeight: 800, overflowWrap: "anywhere", lineHeight: 1.3 }}>{c.name}</span>}
                    <AttendNormText v={an} id={c.id} />
                    {sub && <span style={{ display: "block", fontSize: 14, fontWeight: 700, color: sub === "not" ? "var(--bad)" : "var(--ink)" }} data-plan-submit={sub}>{PLAN_SUBMIT_WORD[sub]}</span>}
                  </th>
                  {days.map((d) => { const cell = cellOf(c.id, d); const last = ri === casts.length - 1; return (
                    <td key={d} className="nox-p6-day" style={{ ...todayStyle(d, last), background: !inPeriod(d) ? undefined : closedOf(d) ? HATCH : cell ? TONE[planToneOf(cell)].bg : undefined }}>
                      {!inPeriod(d) ? <span style={{ display: "block", fontSize: 16, padding: "20px 0" }}>—</span>
                        : closedOf(d) ? <span style={{ display: "block", minHeight: 66 }} aria-label="休業" data-plan-closed-cell="1" />
                        : cell ? cellBtn(cell) : null}
                    </td>
                  ); })}
                </tr>
              ); })}
            </tbody>
          </table>
        )}
      </div>
      {/* 凡例（★便 4 の 1-8: 表の下へ・★シフトの便 3: 札だけ・言葉は「？ 説明」へ） */}
      <div style={{ marginTop: 10 }} data-plan-legend="1"><HelpQ word="説明" row={{ style: { flexWrap: "wrap", gap: "8px 0" }, left: <div className="nox-p6-legend" style={{ margin: 0 }}>
        {(["draft", "fixed", "excluded"] as const).map((s) => { const k0 = TONE[s === "draft" ? "planned" : s === "fixed" ? "final" : "cut"]; return <span key={s} data-plan-legend-badge={s} style={{ color: k0.fg, border: `1.5px solid ${k0.fg}`, borderRadius: 4, padding: "0 4px", lineHeight: 1.35 }}>{PLAN_BADGE[s]}</span>; })}
        <span style={{ color: "var(--ink)", border: "1.5px solid var(--ink)", borderRadius: 4, padding: "0 3px", lineHeight: 1.35 }} data-plan-legend-wish="1">{PLAN_WISH_MARK}</span></div> }}>{/* ★言葉の便の直し 1: 説明は行の下に開く */}
        <span data-plan-legend-words="1">{`下書き＝まだ本人に知らせていない枠。✓ 確定＝確定して本人に知らせた枠。外した＝配置から外した枠（シフトなし）。${PLAN_WISH_LEGEND}。時刻が点線の空きは、本人の出勤の希望（まだ入れていない）。上の段の札：OK＝必要と同じ・多い＝必要より多い・不足＝必要より少ない・未定＝だれも入っていない。`}</span>{/* ★便 3 の書込の絵の直し 4（相談役 12/21 夜の 4）: 表の下と数の下の「説明」の字をここへ寄せた（字は消さない） */}<span style={{ display: "block", marginTop: 8 }} data-plan-hint="1">{`入れた数（期間ぜんぶ・確定も入る）：${placed} 枠。`}{entryView === "band" ? "札を押すと、時刻を直す・確定する・外すの窓が開きます。［＋］を押すと、その時間帯に入れる人を選ぶ窓が開き、選んだ人が下書きに入ります。過ぎた日には［＋］は出ません。確定した枠を直す・外すと、本人に知らせます。" : "マスを押すと、時刻を直す・確定する・外すの窓が開きます。空きの［＋］は、押すとすぐ下書きが入ります。確定した枠を直す・外すと、本人に知らせます。"}</span>{labor && <span style={{ display: "block", marginTop: 8 }} data-plan-labor-note="1">予想人件費は、期間の全日のシフト時間×基本時給の概算です（時間帯の時給とスタッフの分は入りません{labor.unknown ? "・時給未設定の人がいます" : ""}）。バック・控除は含みません。実際の給与とは異なります。</span>}</HelpQ>
      </div>

      </div>
      {/* F 下の数 */}
      {data && (
        <div className="nox-p6-totals" data-plan-totals="1">
          <div data-plan-drafts="1">下書き<b className="num">{confirmIds.length} 枠</b></div>
          <button type="button" onClick={() => setShortWin(true)} style={{ cursor: "pointer" }} aria-label={`不足の日（今日から） ${shortDays.length} 日 一覧を開く`} data-plan-short="1">不足の日 ›<b className="num" style={{ color: shortDays.length ? "var(--shift-bad)" : "var(--ok)" }}>{shortDays.length} 日</b></button>
          {labor && <div data-plan-labor="1">予想人件費<b className="num">¥{labor.total.toLocaleString()}</b></div>}
        </div>
      )}
      {/* ★相談役 12/21 午後の 2: 767 以下は「この週を印刷」を数の 3 つの下へ（1280 は上のまま） */}
      <div className="nox-p6-tools nox-p6-print-low" data-plan-print-low="1">
        <a href={markPrintHrefOf(days[0], days[6], true, true)} style={{ ...t.btnGhost, fontSize: 14, minHeight: 44, textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }} data-plan-print="2">この週を印刷</a>
      </div>
      {/* ★便 3 の書込の絵の直し 4: 数の下の「説明」は凡例の横の 1 つへ寄せた */}

      {canEdit && data && (
        <div ref={barRef} className="nox-p6-bar" style={{ position: "sticky", ...(navH !== null ? { bottom: navH } : {}), zIndex: 30, background: "var(--card)", borderTop: "1px solid var(--line2)", padding: "10px 27px", margin: "12px -15px 0" /* ★便 B の画面の便（相談役 12/21 夕の 5）: 帯の地を箱の幅いっぱいに（箱の余白 15px の外まで・地は透けない var(--card)）＝送った行の字が左右からのぞかない */ }} data-plan-bar="1">
          {undo && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "center", margin: "0 0 8px" }} data-plan-undo="1" role="status">{/* ★12/19 14:25 の 2: ［↶ 戻す］は折らない・縮めない（左の文の方を折る） */}
              <span style={{ fontSize: 16, fontWeight: 700, flex: "1 1 auto", minWidth: 0, overflowWrap: "anywhere" }}>{planUndoTextOf(castName(undo.castId), undo.date)}</span>
              <button type="button" disabled={busy} onClick={() => void runUndo()} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 800, minHeight: 44, flex: "0 0 auto", whiteSpace: "nowrap" }} data-plan-undo-run="1">↶ 戻す</button>{/* ★シフトの便 3: 枠のボタン（青の塗りは確定のボタンだけ） */}
            </div>
          )}
          <div style={{ maxWidth: 560, margin: "0 auto" }}>{/* ★便 C の s（相談役 12/19 17:45・Agoora の決め）: 確定は表示の週ごと（期間の字と期間ぜんぶのボタンは外した＝期間ぜんぶは窓の 2 つ目） */}
            {pickedDays.length > 0 /* ★相談役 12/22 夜の 8: チェックがある間は、その日の下書きだけ。もう一度押すと外れる（［選択解除］は外した） */
              ? <button type="button" disabled={busy || pickedN === 0} onClick={askPicked} style={{ ...t.btnPrimary56, width: "100%", minHeight: 48, whiteSpace: "nowrap" }} data-plan-confirm="1" data-plan-confirm-scope="picked" data-plan-picked={pickedDays.length} data-plan-confirm-n={pickedN}>{planPickedConfirmOf(pickedDays.length, pickedN, pickedWord)}</button>
              : entryView !== "table" /* ★便 4 の 1-6: 月カレンダーと時間帯別は期間・人からは週（日付は確かめの窓の中） */
              ? <button type="button" disabled={busy || confirmIds.length === 0} onClick={askAll} style={{ ...t.btnPrimary56, width: "100%", minHeight: 48, whiteSpace: "nowrap", ...(confirmIds.length === 0 ? NO_DRAFT_STYLE : {}) }} data-plan-confirm="1" data-plan-confirm-scope="all" data-plan-confirm-n={confirmIds.length}>{confirmIds.length > 0 ? `✓ ${planPeriodConfirmOpenOf(confirmIds.length)}` : PLAN_ALL_NONE}</button>
              : weekDone ? <p style={{ minHeight: 48, margin: 0, display: "grid", placeItems: "center", fontSize: 16, fontWeight: 800, color: "var(--ok)", textAlign: "center" }} data-plan-week-done="1">{PLAN_WEEK_DONE}</p>
              : <button type="button" disabled={busy || weekIds.length === 0} onClick={askWeek} style={{ ...t.btnPrimary56, width: "100%", minHeight: 48, whiteSpace: "nowrap", ...(weekIds.length === 0 ? NO_DRAFT_STYLE : {}) }} data-plan-confirm="1" data-plan-confirm-scope="week" data-plan-confirm-n={weekIds.length}>{planWeekConfirmOpenOf(weekIds.length)}</button>}
          </div>
        </div>
      )}

      {/* ★便 C の直し s（相談役 12/21）: 箱の中の下の空き（12/19 14:02 の f の余白＝帯＋下のナビの高さ）は無くした。帯は sticky で流れの中に自分の高さを持つので、箱の最後の物は帯に隠れない（押した物は scroll-margin-bottom で帯の上に出す） */}

      {periodWin && (
        <Modal onClose={() => setPeriodWin(null)} variant="dialog" maxWidth={470} opaque>
          <div style={{ padding: 18 }} data-plan-period-win="1">
            <p style={{ fontSize: 18, fontWeight: 800, margin: "0 0 6px" }}>作成期間を選ぶ</p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 10px" }}>開始日と終了日を含めて、1 週間ずつ表示します。</p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6, marginBottom: 10 }}>
              {(["this_month", "next_month", "two_weeks"] as const).map((k) => (
                <button key={k} type="button" onClick={() => { const p = planPresetOf(k, bizToday); setPeriodWin({ from: p.from, to: p.to, err: null }); }} style={{ ...t.btnSecondary48, fontSize: 16, padding: "0 4px" }} data-plan-preset={k}>{PLAN_PRESET_WORD[k]}</button>
              ))}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
              <label style={{ fontSize: 14, fontWeight: 700 }}>開始日<input type="date" value={periodWin.from} onChange={(e) => setPeriodWin({ ...periodWin, from: e.target.value, err: null })} style={{ ...t.input, width: "100%", fontSize: 16, minHeight: 44 }} data-plan-pfrom="1" /></label>
              <label style={{ fontSize: 14, fontWeight: 700 }}>終了日<input type="date" value={periodWin.to} onChange={(e) => setPeriodWin({ ...periodWin, to: e.target.value, err: null })} style={{ ...t.input, width: "100%", fontSize: 16, minHeight: 44 }} data-plan-pto="1" /></label>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
              <button type="button" onClick={() => { const p = planHalfOf(0, periodWin.from || bizToday); setPeriodWin({ from: p.from, to: p.to, err: null }); }} style={{ ...t.btnGhost, fontSize: 16, minHeight: 44 }} data-plan-half="0">前半 1〜15 日</button>
              <button type="button" onClick={() => { const p = planHalfOf(1, periodWin.from || bizToday); setPeriodWin({ from: p.from, to: p.to, err: null }); }} style={{ ...t.btnGhost, fontSize: 16, minHeight: 44 }} data-plan-half="1">後半 16 日〜末日</button>
            </div>
            {periodWin.err && <p style={{ color: "var(--bad)", fontSize: 16, fontWeight: 700, margin: "0 0 8px" }} data-plan-period-err="1">{periodWin.err}</p>}
            <div className="nox-actions">
              <button type="button" onClick={() => { const e = planPeriodErrOf(periodWin); if (e) setPeriodWin({ ...periodWin, err: e }); else openPeriod({ from: periodWin.from, to: periodWin.to }); }} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-period-open="1">この期間で開く</button>
              <button type="button" onClick={() => setPeriodWin(null)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}

      {entry && (
        <Modal onClose={() => !busy && setEntry(null)} variant="dialog" maxWidth={470} opaque>
          <div style={{ padding: 18 }} data-plan-entry-win={entry}>
            <p style={{ fontSize: 18, fontWeight: 800, margin: "0 0 4px" }}>{PLAN_ENTRY_WORD[entry]}</p>
            <p className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 6px" }}>{planWeekRangeTextOf([entryDays[0] ?? period.from, period.to])}　／　キャスト</p>
            <p style={{ fontSize: 16, fontWeight: 600, color: "var(--ink)", margin: "0 0 10px" }}>{entry === "wish_days" ? "選んだ人の出勤希望を、希望の時間でまとめて下書きに入れます。" : "休み希望の日と基本の働き方で「不可」の曜日を除いて、まとめて下書きに入れます。"}</p>
            {entryTargets.length === 0 ? <p style={{ fontSize: 16, margin: "0 0 12px" }}>この期間に入れられる人がいません。</p> : (
              <div style={{ border: "1px solid var(--line2)", borderRadius: 10, overflow: "hidden", marginBottom: 8 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 48, padding: "0 12px", fontSize: 16, fontWeight: 800, background: "var(--card2)" }}>
                  <input type="checkbox" checked={entryPicked.length === entryTargets.length} onChange={(e) => setEntrySel(e.target.checked ? new Set(entryTargets.map((p) => p.id)) : new Set())} style={{ width: 22, height: 22 }} data-plan-entry-all="1" />
                  <span style={{ flex: 1 }}>全員選択</span><span className="num" style={{ fontSize: 14, fontWeight: 700 }}>{entryTargets.length} 人</span>
                </label>
                <div style={{ maxHeight: 300, overflowY: "auto" }}>
                  {entryTargets.map((p) => { const on = entrySel.has(p.id); return (
                    <label key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 48, padding: "0 12px", fontSize: 16, fontWeight: 700, borderTop: "1px solid var(--line2)", background: on ? "var(--primary-soft)" : undefined }}>
                      <input type="checkbox" checked={on} onChange={(e) => setEntrySel((s) => { const n = new Set(s); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n; })} style={{ width: 22, height: 22 }} data-plan-entry-pick={p.id} />
                      <span style={{ flex: 1 }}>{p.name}</span><span className="num" style={{ fontSize: 14, fontWeight: 700 }}>{p.n} 日分</span>
                    </label>
                  ); })}
                </div>
              </div>
            )}
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "0 0 10px" }}>過去日・休業日・配置済み・× の枠は除いています。</p>
            <p className="num" style={{ fontSize: 16, fontWeight: 800, color: "var(--primary)", margin: "0 0 8px" }} data-plan-entry-total="1">{entryPicked.length} 人選択・追加 {entryN} 枠</p>
            <div className="nox-actions">
              <button type="button" disabled={busy || entryN === 0} onClick={() => void runEntry()} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-entry-run="1">{busy ? "処理中…" : entryN ? `${entryN} 枠を下書きに追加` : "下書きに追加"}</button>
              <button type="button" disabled={busy} onClick={() => setEntry(null)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}

      {bandAdd && ctx && data && (() => { const h = ctx.hoursOf(bandAdd.date) ?? FALLBACK; return (
        <DayDraftWin date={bandAdd.date} band={bandAdd.band} picks={dayPicksOf(cells, bandAdd.date, castName, ctx)} cellOf={(id) => cellOf(id, bandAdd.date) as PlanCell} common={{ start: h[0], end: h[1] }} photoUrls={photoUrls} onClose={() => setBandAdd(null)} onDone={(k) => after(`${k}枠を下書きに追加しました`)} />
      ); })()}
      {win && ctx && data && (
        <PlanCellWin key={`${win.castId}-${win.date}`} cell={win} name={castName(win.castId)} cutoff={cutoff} wishAsked={planWishAskedOf(data.wishes, win.castId, win.date)} addSpan={planAddSpanOf(win.castId, win.date, ctx)}
          sameWeek={planSameWeekDraftsOf(cells, win.castId, win.date, days, (d) => inPeriod(d) && !closedOf(d))} needReason={unavailOf(win)} onClose={() => setWin(null)} onDone={after} onCut={() => showUndo(win)} />
      )}

      {shortWin && (
        <Modal onClose={() => setShortWin(false)} variant="dialog" maxWidth={420} opaque>
          <div style={{ padding: 18 }} data-plan-short-win="1">
            <p style={{ fontSize: 18, fontWeight: 800, margin: "0 0 10px" }}>不足の日（今日から）</p>
            {shortDays.length === 0 ? <p style={{ fontSize: 16, fontWeight: 700 }}>不足の日はありません。</p> : shortDays.map((s) => (
              <button key={s.date} type="button" onClick={() => { setAnchor(s.date); setShortWin(false); if (entryView === "cal") setEntryView("table"); /* ★見本 v7b（相談役 12/23 朝の 3）: 月カレンダーから押した時は「人から」のその週へ（前は裏で週が替わるだけだった） */ }} style={{ ...t.btnGhost, width: "100%", justifyContent: "space-between", display: "flex", fontSize: 16, fontWeight: 700, minHeight: 48, marginBottom: 6 }} data-plan-short-day={s.date}>
                <span className="num">{planDayLabelOf(s.date)}</span><span style={{ color: "var(--bad)" }}>あと {s.left} 人 ›</span>
              </button>
            ))}
            <div className="nox-actions"><button type="button" onClick={() => setShortWin(false)} style={t.btnSecondary48}>閉じる</button></div>
          </div>
        </Modal>
      )}

      {conf && data && (
        <PlanConfirmWin key={conf.key + conf.days.join()} scope={conf} cells={cells} shifts={data.shifts} wishes={data.wishes} countOf={countOf} nameOf={castName} note={conf.key === "all" ? PLAN_CONFIRM_ALL_NOTE : null} short={conf.key === "week" || conf.key === "all" ? { word: conf.key === "week" ? "この週の" : "本日以降の", days: shortDays.filter((x) => conf.days.includes(x.date)).map((x) => x.date) } : null}
          second={conf.key === "week" ? { text: planAllConfirmOf(period, confirmIds.length), disabled: confirmIds.length === 0, onClick: askAll } : null}
          onClose={() => setConf(null)} onDone={async (text, warn) => { setPicked(new Set()); await after(text, warn); }} />
      )}
    </div>
  );
}
