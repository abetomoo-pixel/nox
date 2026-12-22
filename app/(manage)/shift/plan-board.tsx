"use client";
// ★まとめて入れて外す（相談役 12/17 18:11 の 3・紙 A と足し 1〜5）: 「シフト配置」の帯の中身（○×を反映の段の置き換え）。
// ★シフトの便 2（相談役 12/18 20:55 の 2・形の正＝S2/参考_シフトv5_Agoora_1218/ の v6・夜に作る順 A〜G）: 「人から」の表を v6 の形にした。
//   A 期間の窓（今月・来月・今日から 2 週間・前半・後半・任意）で開き、1 週ずつ表示（前へ／次へ／今週）・URL に期間を残す（?pf=&pt=）・既定は今月・開いた時は今日を含む週。
//   B 表＝人×7 日（390 は 3 日ぶんが見える横送り・名前の列は固定）・上段「配置 / 必要」（足りない日は赤「あと N」・足りる日は緑「足りる」）・字「○ 下書き」「● 確定」「× 外した」・希望は白の点線。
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
import { chunkOf } from "@/lib/nox/shift/gap";
import { notifyCast, notifyConfirmed } from "@/lib/nox/people/notify";
import { notifRefOf, shiftChangedBody, shiftRemovedBody } from "@/lib/nox/people/notify-text"; // ★V: 確定を直す・外す時の知らせ（確定シフトの［時間を調整］［削除］と同じ字）
import { rpcErrJa as rpcErrJaCommon } from "@/lib/nox/ui/rpc-err";
import { HM_FORMAT_ERR, normalizeHHMM } from "@/lib/nox/time/hhmm";
import { markPrintHrefOf } from "@/lib/nox/shift/mark";
import { closedEffOf } from "@/lib/nox/shift/special-day";
import { forecastDay, type ForecastComp } from "@/lib/nox/labor-forecast";
import {
  PLACE_WORD, PLAN_CONFIRM_NOTE, PLAN_ENTRY_WORD, hm5, planAddSpanOf, planCellOf, planConfirmIdsOf,
  planDayCountOf, planDayLabelOf, planEntryCastIdsOf, planEntryItemsOf, planRejectWishIdsOf,
  planStoppedTextOf, planTimeOf, planWeekOf, wishTextOf,
  type PlanCell, type PlanEntry, type PlanEntryCtx, type PlanOrigin,
  placeFixedEditableOf, placePressableOf, planEditStatusOf, fixedRemoveBlockOf, fixedRemoveConfirmOf,
} from "@/lib/nox/shift/plan";
import {
  PLACE_WORD6, PLAN_CONFIRM_ALL_NOTE, PLAN_PRESET_WORD, PLAN_SUBMIT_WORD, PLAN_UNDO_MS, planAnchorOf, planCanStepOf, planCountSubOf, planCountTextOf,
  planDaysOf, planDefaultPeriodOf, planDraftsByDayOf, planEditableInModeOf, planEmptyWordOf, planHalfOf, planLoadRangeOf, planMonthDaysOf, planNormShortOf, planWishAskedOf, PLAN_WISH_MARK, PLAN_WISH_LEGEND, planSameWeekChangedOf, planSameWeekDraftsOf,
  planDayW390Of, PLAN_ENTRY_VIEWS, type PlanEntryView, planWeekInPeriodOf, planWeekConfirmOpenOf, planAllConfirmOf, PLAN_ALL_NONE, planPeriodErrOf, planPeriodFromSearchOf, planPeriodShortOf, planPeriodTextOf, planTimeLinesOf, planPlacedCountOf, planPresetOf, planShortDaysOf, planStepOf, planSubmitOf, planToneOf,
  planPeriodConfirmOpenOf, planUndoTextOf, planUndoableOf, planWeekRangeTextOf, planWeekRangeShortDowTextOf, planWishPeriodOf, type PlanPeriod, type PlanTone,
  PLAN_BADGE, planDayHeadOf, planWeekCountOf, planWeekCountTextOf, planWeekLaborOf, planWeekRangeDowTextOf, PLAN_BANDS, planBandOf } from "@/lib/nox/shift/plan-v6";
import { planHoursOf, usePlanData } from "./plan-data";
import { attendNormOf } from "@/lib/nox/shift/board-cell"; // ★便 4 の 2
import AttendNormText from "@/components/nox/attend-norm-text";

const FALLBACK: readonly [string, string] = ["20:00", "26:00"];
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

function errJa(msg: string | undefined): string {
  const m = msg ?? "";
  if (m.includes("closed day")) return "定休日です";
  if (m.includes("unavailable")) return "出勤不可の登録がある日です（シフト作成の日の窓から、理由を書いて入れてください）";
  if (m.includes("confirmed day")) return "確定した日は外せません";
  if (m.includes("marked rows")) return "相談のままの行があります。相談の行は、マスの時刻を押して［出勤にする］か、外してください"; // ★便 B の画面の便（相談役 12/21 夕の 3）: ［時刻を直す］のモードは無くなった＝マスの時刻を押す
  if (m.includes("cast pay")) return "給与を締めた期間の日です";
  if (m.includes("has punch")) return "出勤の打刻があるので外せません。終わりの時刻は直せます。"; // ★V（0356 の断り）
  if (m.includes("has attendance")) return "勤怠の記録（遅刻・欠勤の連絡など）があるので外せません。"; // ★V
  if (m.includes("duplicate")) return "その日はもう入っています";
  return rpcErrJaCommon(m);
}

type Cast = { id: string; name: string };

export default function PlanBoard({ storeId, cutoff, casts, canEdit, onDone, offOnlyIds = [], comps = {}, canSeeLabor = false, howtoExtra = null, altViews = null, onPickCast, wishList = null }: {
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
  const [edit, setEdit] = useState<PlanCell | null>(null);
  const [sameWeek, setSameWeek] = useState(false); // ★便 C の u（相談役 12/21 昼）: 時刻の窓のチェック（初めは OFF）。［時刻を直す］のモードは外した
  const [eStart, setEStart] = useState("");
  const [eEnd, setEEnd] = useState("");
  const [fixInfo, setFixInfo] = useState<{ block: string | null; loading: boolean } | null>(null); // ★V: 確定の窓＝勤怠の記録と出勤の打刻を開いた時に読む（読むだけ）
  const [rmAsk, setRmAsk] = useState(false);
  const [ask, setAsk] = useState(false);
  const [shortWin, setShortWin] = useState(false);
  const [undo, setUndo] = useState<{ castId: string; date: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  // ★12/19 14:02 の c: 390 は表だけ箱の左右いっぱい（箱の内側の余白ぶん外へ出す）・日の列は箱の幅から決める
  const [narrow, setNarrow] = useState<{ padL: number; padR: number; dayW: number } | null>(null);
  // ★12/19 14:02 の f: 頁の一番下に、下に貼りつく帯と下のナビの高さぶんの余白
  const [barSpace, setBarSpace] = useState(0);
  // ★便 C の直し s（相談役 12/21）: 帯は実の下のナビのすぐ上（--nox-bnav-h は 66 で、実のナビは 71 あった＝帯が 5px もぐった）
  const [navH, setNavH] = useState<number | null>(null);

  const openPeriod = (p: PlanPeriod) => {
    setPeriod(p); setAnchor(planAnchorOf(p, bizToday)); setPeriodWin(null); setMsg(null);
    if (typeof window !== "undefined") { const q = new URLSearchParams(window.location.search); q.set("pf", p.from); q.set("pt", p.to); window.history.replaceState(null, "", `${window.location.pathname}?${q.toString()}`); }
  };
  useEffect(() => {
    const fit = () => {
      const el = scrollRef.current; const host = el?.parentElement?.closest<HTMLElement>("section, .nox-cardtop") ?? el?.parentElement ?? null;
      if (!el || !host || window.innerWidth >= 900) { setNarrow(null); return; }
      const cs = getComputedStyle(host); const padL = parseFloat(cs.paddingLeft) || 0, padR = parseFloat(cs.paddingRight) || 0;
      setNarrow((o) => { const n = { padL, padR, dayW: planDayW390Of(host.clientWidth) }; return o && o.padL === n.padL && o.padR === n.padR && o.dayW === n.dayW ? o : n; });
    };
    const space = () => { const b = barRef.current; const navEl = document.querySelector<HTMLElement>(".nox-nav-bottom"); const navReal = navEl && getComputedStyle(navEl).display !== "none" ? Math.ceil(window.innerHeight - navEl.getBoundingClientRect().top) : null; setNavH((o) => (o === navReal ? o : navReal)); const nav = navReal ?? (parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nox-bnav-h")) || 0); setBarSpace(b && window.innerWidth < 900 ? Math.ceil(b.getBoundingClientRect().height + nav) : b ? Math.ceil(b.getBoundingClientRect().height) : 0); };
    fit(); space();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { fit(); space(); }) : null;
    if (ro && barRef.current) ro.observe(barRef.current);
    window.addEventListener("resize", fit); window.addEventListener("resize", space);
    return () => { ro?.disconnect(); window.removeEventListener("resize", fit); window.removeEventListener("resize", space); };
  }, [data, canEdit]);
  const step = (n: -1 | 0 | 1) => { setAnchor(planStepOf(anchor, n, period, bizToday)); setMsg(null); };
  useEffect(() => { // 390 は表示の日（今日など）の 1 つ前の日から見える位置へ
    const el = scrollRef.current; if (!el || window.innerWidth >= 900) return; // 390 だけ（1280 は 7 日が全部見える）
    const i = Math.max(0, days.indexOf(anchor) - 1);
    const col = el.querySelector<HTMLElement>("[data-plan-day]"); const w = col?.getBoundingClientRect().width ?? 92;
    el.scrollLeft = i * w;
  }, [anchor, days, data, narrow?.dayW]); // ★便 C の p（相談役 12/19 17:39）: 表のデータが後から届く（本番）と、前は日の列が無い時に一度だけ走って 0 のままだった＝データと日の幅がそろった時にも送る

  const allDays = useMemo(() => planDaysOf(range.from, range.to), [range]);
  const cells = useMemo(() => (data ? casts.flatMap((c) => allDays.map((d) => planCellOf(c.id, d, data.shifts, data.wishes, data.marks))) : []), [data, casts, allDays]);
  const cellsRef = useRef<PlanCell[]>([]); cellsRef.current = cells;
  const cellOf = (castId: string, d: string) => cells.find((c) => c.castId === castId && c.date === d);
  const inPeriod = (d: string) => d >= period.from && d <= period.to;
  const closedOf = (d: string) => (data ? closedEffOf(d, data.closedDows, data.specials) : false);
  const countOf = (d: string) => (data ? planDayCountOf(cells, d, data.needs, data.closedDows, data.specials, data.overrides /* ★シフトの便 3（5）: 日ごとの上書きも数える（月カレンダーと同じ） */) : { have: 0, need: null, closed: false });
  const periodCells = useMemo(() => cells.filter((c) => c.date >= period.from && c.date <= period.to), [cells, period]);
  const confirmIds = useMemo(() => planConfirmIdsOf(periodCells), [periodCells]);
  const [askOff, setAskOff] = useState<Set<string>>(new Set()); // ★シフトの便 3（一部だけ確定・案 B）: 確かめの窓でチェックを外した下書き（初めは全部に付く＝空）
  const [askScope, setAskScope] = useState<"week" | "all">("week"); // ★便 C の s（相談役 12/19 17:45・Agoora の決め）: 確定は週ごと（期間ぜんぶは窓の 2 つ目）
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

  /** マスを押す：外す／戻す／［＋］（保存の道は前のまま） */
  async function press(c: PlanCell): Promise<boolean> {
    if (!canEdit || busy || !ctx || closedOf(c.date) || !placePressableOf(c.state)) return false;
    const supabase = createClient();
    setBusy(true); setMsg(null);
    let e: string | null = null;
    if (c.state === "empty") {
      const sp = planAddSpanOf(c.castId, c.date, ctx);
      const { error } = await supabase.rpc("shift_set", { p_id: null, p_cast_id: c.castId, p_date: c.date, p_start_hm: sp.start, p_end_hm: sp.end, p_status: "planned" });
      if (error) e = errJa(error.message);
    } else if (c.state === "excluded") {
      const { error } = await supabase.rpc("shift_set", { p_id: null, p_cast_id: c.castId, p_date: c.date, p_start_hm: c.start ?? FALLBACK[0], p_end_hm: c.end ?? FALLBACK[1], p_status: "planned" });
      if (error) e = errJa(error.message);
      else { const { error: e2 } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [{ date: c.date, mark: null }] }); if (e2) e = errJa(e2.message); }
    } else if (c.shiftId) {
      const origin: PlanOrigin = c.mark?.origin ?? (c.wish?.kind === "work" ? "wish_based" : "pattern");
      const { error } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [{ date: c.date, mark: "excluded", origin, start_hm: c.start, end_hm: c.end }] });
      if (error) e = errJa(error.message);
      else {
        const { error: e2 } = await supabase.rpc("shift_remove", { p_id: c.shiftId });
        if (e2) { // 下書きが消せなかった＝印を元に戻す（相談の印はそのまま残す）
          e = errJa(e2.message);
          await supabase.rpc("shift_plan_marks_set", { p_cast_id: c.castId, p_items: [c.mark ? { date: c.date, mark: c.mark.mark, origin: c.mark.origin, start_hm: c.mark.start_hm ? hm5(c.mark.start_hm) : null, end_hm: c.mark.end_hm ? hm5(c.mark.end_hm) : null } : { date: c.date, mark: null }] });
        }
      }
    }
    setBusy(false);
    await after(e ? `保存できませんでした：${e}` : null, !!e);
    return !e;
  }
  /** ★C: マスを押した時の分かれ道（時刻を直すモード・確定の窓・押すとすぐ × と戻す帯） */
  async function tap(c: PlanCell) {
    if (!canEdit || busy || closedOf(c.date) || !inPeriod(c.date)) return;
    if (c.state === "fixed") { if (placeFixedEditableOf(c.date, bizToday)) void openEdit(c); return; } // 確定＝V の確かめの窓だけ
    const undoable = planUndoableOf(c.state);
    const ok = await press(c);
    if (ok && undoable) {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndo({ castId: c.castId, date: c.date });
      undoTimer.current = setTimeout(() => setUndo(null), PLAN_UNDO_MS);
    } else if (ok) setUndo(null);
  }
  async function runUndo() {
    if (!undo) return;
    const c = cellsRef.current.find((x) => x.castId === undo.castId && x.date === undo.date);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(null);
    if (c && c.state === "excluded") { const ok = await press(c); if (ok) setMsg({ kind: "success", text: "元に戻しました" }); }
  }
  useEffect(() => () => { if (undoTimer.current) clearTimeout(undoTimer.current); }, []);
  useEffect(() => { setAskOff(new Set()); }, [ask, askScope]); // ★シフトの便 3（案 B）: 窓を開くたび・範囲を替えるたびに全部にチェック

  /** 時刻の窓の保存（時刻）と［出勤にする］（相談 → 出勤） */
  async function saveEdit(toIn: boolean) {
    if (!edit?.shiftId) return;
    const st = normalizeHHMM(eStart, 23), en = normalizeHHMM(eEnd);
    if (!st || !en) { setMsg({ kind: "warn", text: HM_FORMAT_ERR }); return; }
    const supabase = createClient();
    setBusy(true); setMsg(null);
    const status = planEditStatusOf(edit.state); // ★V: 確定は確定のまま（前＝proposed か planned＝確定が下書きに落ちた）
    let e: string | null = null;
    const others = sameWeek ? planSameWeekChangedOf(planSameWeekDraftsOf(cells, edit.castId, edit.date, days, (d) => inPeriod(d) && !closedOf(d)), st, en) : [];
    let otherDone = 0;
    if (st !== edit.start || en !== edit.end) {
      const { error } = await supabase.rpc("shift_set", { p_id: edit.shiftId, p_cast_id: edit.castId, p_date: edit.date, p_start_hm: st, p_end_hm: en, p_status: status });
      if (error) e = errJa(error.message);
    }
    if (!e && edit.state === "fixed" && edit.shiftId && (st !== edit.start || en !== edit.end)) void notifyCast(supabase, { castId: edit.castId, kind: "shift_changed", body: shiftChangedBody(edit.date, { start: edit.start ?? "", end: edit.end ?? "" }, { start: st, end: en }), ref: notifRefOf("shifts", edit.shiftId) }); // ★V: 確定の時刻を直した＝本人に 1 通
    for (const o of e ? [] : others) { // ★u: この週のほかの日の下書きも同じ時刻に（下書きは下書きのまま・1 枠ずつ shift_set）
      const { error } = await supabase.rpc("shift_set", { p_id: o.shiftId, p_cast_id: o.castId, p_date: o.date, p_start_hm: st, p_end_hm: en, p_status: "planned" });
      if (error) { e = errJa(error.message); break; }
      otherDone += 1;
    }
    if (!e && toIn && edit.mark) {
      const { error } = await supabase.rpc("shift_plan_marks_set", { p_cast_id: edit.castId, p_items: [{ date: edit.date, mark: "ask_in", origin: edit.mark.origin, start_hm: st, end_hm: en }] });
      if (error) e = errJa(error.message);
    }
    setBusy(false);
    if (!e) setEdit(null);
    const otherText = otherDone > 0 ? `（この週のほかの下書き ${otherDone} 枠も同じ時刻に）` : "";
    await after(e ? `保存できませんでした：${e}${otherDone > 0 ? `（この週のほかの下書きは ${otherDone} 枠まで直しました）` : ""}` : toIn ? `出勤にしました（確定に入ります）${otherText}` : `時刻を直しました${otherText}`, !!e);
  }

  /** ★シフトの便 3（一部だけ確定・案 B）: 時刻の窓の［この 1 枠だけ確定］＝時刻を直していれば先に下書きのまま保存し、その 1 枠だけ shift_plan_confirm（引数の形は週の確定と同じ） */
  async function confirmOneEdit() {
    if (!edit?.shiftId || !data) return;
    const st = normalizeHHMM(eStart, 23), en = normalizeHHMM(eEnd);
    if (!st || !en) { setMsg({ kind: "warn", text: HM_FORMAT_ERR }); return; }
    const supabase = createClient();
    setBusy(true); setMsg(null);
    let e: string | null = null;
    if (st !== edit.start || en !== edit.end) {
      const { error } = await supabase.rpc("shift_set", { p_id: edit.shiftId, p_cast_id: edit.castId, p_date: edit.date, p_start_hm: st, p_end_hm: en, p_status: "planned" });
      if (error) e = errJa(error.message);
    }
    if (!e) {
      const { error } = await supabase.rpc("shift_plan_confirm", { p_shift_ids: [edit.shiftId] });
      if (error) e = errJa(error.message);
      else void notifyConfirmed(supabase, [{ id: edit.shiftId, cast_id: edit.castId, date: edit.date, start_hm: st, end_hm: en }]);
    }
    setBusy(false);
    if (!e) setEdit(null);
    await after(e ? `確定できませんでした：${e}` : `${castName(edit.castId)} さんの ${planDayLabelOf(edit.date)} を確定しました（本人に通知）`, !!e);
  }

  /** ★V: 時刻の窓を開く。確定のマスは、その日の勤怠の記録と出勤の打刻を読んで［シフトから外す］を出すか決める（読むだけ） */
  async function openEdit(c: PlanCell) {
    setEdit(c); setEStart(c.start ?? ""); setEEnd(c.end ?? ""); setRmAsk(false); setFixInfo(null); setSameWeek(false);
    if (c.state !== "fixed") return;
    setFixInfo({ block: null, loading: true });
    const supabase = createClient();
    const d0 = new Date(`${c.date}T00:00:00+09:00`).getTime();
    const [att, pu] = await Promise.all([
      supabase.from("attendance").select("id").eq("cast_id", c.castId).eq("date", c.date).limit(1),
      supabase.from("punches").select("punched_at").eq("cast_id", c.castId).eq("type", "in").gte("punched_at", new Date(d0 - 86400000).toISOString()).lt("punched_at", new Date(d0 + 2 * 86400000).toISOString()),
    ]);
    const hasAtt = (att.data ?? []).length > 0;
    const hasIn = ((pu.data ?? []) as { punched_at: string }[]).some((p) => bizDateOf(p.punched_at, cutoff) === c.date);
    setFixInfo({ block: att.error || pu.error ? "勤怠と打刻を読めませんでした。閉じてからもう一度開いてください。" : fixedRemoveBlockOf(hasAtt, hasIn), loading: false });
  }
  /** ★V: 確定を外す＝今の確定シフトの［削除］と同じ道（shift_remove だけ・外した印は書かない＝'confirmed day' に当たらない）・本人に 1 通・当欠には入れない（勤怠は書かない） */
  async function removeFixed() {
    if (!edit?.shiftId || edit.state !== "fixed") return;
    const supabase = createClient();
    setBusy(true); setMsg(null);
    const { error } = await supabase.rpc("shift_remove", { p_id: edit.shiftId });
    if (!error) void notifyCast(supabase, { castId: edit.castId, kind: "shift_removed", body: shiftRemovedBody(edit.date, edit.start ?? "", edit.end ?? ""), ref: notifRefOf("shifts", edit.shiftId) });
    setBusy(false); setRmAsk(false);
    if (!error) setEdit(null);
    await after(error ? `外せませんでした：${errJa(error.message)}` : `${castName(edit.castId)} さんの ${planDayLabelOf(edit.date)} のシフトを外しました（本人に通知）`, !!error);
  }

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

  /** ★F 確定＝期間ぜんぶの下書き（62 件ずつ） */
  async function runConfirm(scope: "week" | "all") {
    if (!data) return;
    const supabase = createClient();
    const ids = (scope === "week" ? weekIds : confirmIds).filter((id) => !askOff.has(id)); // ★シフトの便 3（案 B）: チェックを外した分は下書きのまま残す（shift_plan_confirm の引数の形は前のまま・渡す id を絞るだけ）
    const scopeCells = scope === "week" && weekPeriod ? cells.filter((c) => c.date >= weekPeriod.from && c.date <= weekPeriod.to) : periodCells;
    setBusy(true); setMsg(null);
    let done = 0, stop: string | null = null;
    for (const chunk of chunkOf(ids, 62)) {
      const { error } = await supabase.rpc("shift_plan_confirm", { p_shift_ids: chunk });
      if (error) { stop = errJa(error.message); break; }
      done += chunk.length;
    }
    if (done > 0) {
      const doneSet = new Set(ids.slice(0, done));
      void notifyConfirmed(supabase, data.shifts.filter((s) => doneSet.has(s.id)).map((s) => ({ id: s.id, cast_id: s.cast_id, date: s.date, start_hm: hm5(s.start_hm), end_hm: hm5(s.end_hm) })));
    }
    if (!stop) for (const wid of planRejectWishIdsOf(scopeCells, data.wishes)) await supabase.rpc("shift_wish_decide", { p_wish_id: wid, p_accept: false }); // 外した日の出勤の希望を見送りに（失敗しても確定は済んでいる）
    setBusy(false); setAsk(false);
    await after(stop ? `${planStoppedTextOf(ids.length, done, "件")}（${stop}）` : `${scope === "week" ? "この週" : "期間"}の下書き ${done} 枠を確定しました（本人に通知）`, !!stop);
  }

  const castName = (id: string) => casts.find((c) => c.id === id)?.name ?? "?";
  const confirmSet = useMemo(() => new Set(confirmIds), [confirmIds]);
  const weekPeriod = useMemo(() => planWeekInPeriodOf(days, period), [days, period]); // ★便 C の s: 表示の週のうち期間の中の日
  const weekIds = useMemo(() => (weekPeriod ? planConfirmIdsOf(cells.filter((c) => c.date >= weekPeriod.from && c.date <= weekPeriod.to)) : []), [cells, weekPeriod]);
  const weekSet = useMemo(() => new Set(weekIds), [weekIds]);
  const askPeriod = askScope === "week" && weekPeriod ? weekPeriod : period;
  const askIds = askScope === "week" ? weekIds : confirmIds;
  const askShort = askScope === "week" ? shortDays.filter((x) => !!weekPeriod && x.date >= weekPeriod.from && x.date <= weekPeriod.to) : shortDays;
  const askPicked = askIds.filter((id) => !askOff.has(id)).length; // ★シフトの便 3（案 B）
  /** ★シフトの便 3（案 B）: 確かめの窓の 1 行（日・人）の下書きの id */
  const askIdOf = (date: string, castId: string): string | null => { const set = askScope === "week" ? weekSet : confirmSet; const c = cells.find((x) => x.date === date && x.castId === castId && !!x.shiftId && set.has(x.shiftId)); return c?.shiftId ?? null; };
  const draftsByDay = useMemo(() => planDraftsByDayOf(cells, askPeriod, askScope === "week" ? weekSet : confirmSet), [cells, askPeriod, askScope, weekSet, confirmSet]);
  const weekCount = planWeekCountOf(days, inPeriod, countOf); // ★シフトの便 3: 週の頭の「配置／必要」
  const weekLabor = canSeeLabor && data ? planWeekLaborOf(days, (d) => inPeriod(d) && !closedOf(d), dayLaborOf) : null; // ★シフトの便 3: 週の予想人件費（owner／manager だけ）
  const canPrev = planCanStepOf(anchor, -1, period), canNext = planCanStepOf(anchor, 1, period);
  const todayIn = inPeriod(bizToday);

  /** 表のマス（v6） */
  const cellBtn = (c: PlanCell) => {
    const tone = planToneOf(c); const k = TONE[tone]; const closed = closedOf(c.date);
    const word = c.state === "empty" ? planEmptyWordOf(c) : PLACE_WORD6[c.state];
    const time = c.state === "empty" ? (c.wish?.kind === "work" ? planTimeOf(c.wish.start, c.wish.end) : "") : planTimeOf(c.start, c.end);
    const pressable = canEdit && !closed && (c.state === "fixed" ? placeFixedEditableOf(c.date, bizToday) : placePressableOf(c.state));
    const asked = c.state !== "empty" && !!data && planWishAskedOf(data.wishes, c.castId, c.date); // ★便 C の w: 出勤の希望が出ている日は状態に関わらず「希望」
    // ★シフトの便 3（相談役 12/21 夜の 1）: 「希望」の印は札と同じ段の右（前はマスの右上の角に重ねていた）
    const wishMark = asked ? <span aria-label="本人の希望あり" data-plan-wish-mark="row" style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: "var(--ink)", border: "1.5px solid var(--ink)", borderRadius: 4, padding: "0 3px", lineHeight: 1.3, flex: "0 0 auto" }}>{PLAN_WISH_MARK}</span> : null;
    // ★シフトの便 3（相談役 12/21 夜の 1）: マスの左上に状態の札（下書き＝青・確定＝緑＋✓・外した＝赤）。空き（＋・休・希望）は今の字のまま
    const badge = c.state === "empty" ? null : <span data-plan-badge={c.state} style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: c.state === "proposed" ? "var(--ink)" : k.fg, border: `1.5px solid ${c.state === "proposed" ? "var(--ink)" : k.fg}`, borderRadius: 4, padding: "0 4px", lineHeight: 1.35, whiteSpace: "nowrap", flex: "0 0 auto" }}>{PLAN_BADGE[c.state]}</span>/* ★便 3 の残り（相談役 12/21 夜）: 今ある確認待ち（proposed）の行は白の枠の「確認待ち」の札で出す（入口は旗 SHOW_PROPOSE の後ろのまま・DB は変えない） */;
    const wordJsx = c.state === "empty"
      ? <span style={{ display: "block", fontSize: !c.wish ? 18 : 16, fontWeight: 800, whiteSpace: "nowrap" }}>{word}</span>
      : <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 4, padding: "0 6px" }} data-plan-badge-row="1">{badge}{wishMark}</span>;
    const timeEdit = !!time && canEdit && !closed && planEditableInModeOf(c.state, c.date, bizToday); // ★便 C の u（相談役 12/21 昼）: 下書き・確定のマスは時刻の段を押すと時刻の窓（上の段は今のまま）
    // ★シフトの便 3（相談役 12/21 夜の 1）: 時刻は白・16px（外したは取り消し線）。空きの希望の時刻（点線の日）も同じ白
    const timeJsx = time ? (() => { const [a, b] = planTimeLinesOf(time); return (
      <span className="num" style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)", overflowWrap: "normal", padding: "0 6px", textDecoration: c.state === "excluded" ? "line-through" : undefined }} data-plan-time="1"><span style={{ whiteSpace: "nowrap" }} data-plan-time2="0">{a}</span>{b && <><wbr /><span style={{ whiteSpace: "nowrap" }} data-plan-time2="1">{b}</span></>}</span>); })() : null;
    if (timeEdit) return (
      <div data-plan-cell-wrap={c.state} style={{ outline: k.ol, outlineOffset: -5, color: k.fg, display: "grid", position: "relative" }}>{/* ★便 4: 地の色はマス（td）に塗る＝名前の行が高い時も下まで届く */}
        <button type="button" disabled={!pressable || busy} onClick={() => void tap(c)} data-plan-cell={c.state} data-plan-tone={tone}
          aria-label={`${castName(c.castId)} ${planDayLabelOf(c.date)} ${PLACE_WORD[c.state]}`}
          style={{ display: "flex", alignItems: "center", width: "100%", minHeight: 44, border: 0, borderRadius: 0, background: "transparent", color: k.fg, padding: "6px 0 2px", cursor: pressable ? "pointer" : "default", textAlign: "left", lineHeight: 1.35 }}>
          <span style={{ flex: 1 }}>{wordJsx}</span>
        </button>
        <button type="button" disabled={busy} onClick={() => void openEdit(c)} data-plan-time-edit={c.state}
          aria-label={`${castName(c.castId)} ${planDayLabelOf(c.date)} の時刻 ${time} を直す`}
          style={{ display: "block", width: "100%", minHeight: 44, border: 0, borderRadius: 0, background: "transparent", color: "var(--ink)", padding: "2px 0 8px", cursor: "pointer", textAlign: "center", lineHeight: 1.35 }}>
          {timeJsx}
        </button>
      </div>
    );
    return (
      <button type="button" disabled={!pressable || busy} onClick={() => void tap(c)} data-plan-cell={c.state} data-plan-tone={tone}
        aria-label={`${castName(c.castId)} ${planDayLabelOf(c.date)} ${c.state === "empty" ? (c.wish ? wishTextOf(c.wish) : "下書きを入れる") : `${PLACE_WORD[c.state]}${time ? ` ${time}` : ""}`}`}
        style={{ position: "relative", display: "grid", gridTemplateRows: time ? "minmax(44px, auto) minmax(44px, auto)" : undefined, alignItems: "center", width: "100%", minHeight: time ? 88 : 66, border: 0, borderRadius: 0, outline: k.ol, outlineOffset: -5, background: "transparent", color: k.fg, padding: "4px 0", cursor: pressable ? "pointer" : "default", textAlign: c.state === "empty" ? "center" : "left", lineHeight: 1.35, opacity: 1 }}>
        {wordJsx}
        {timeJsx && <span style={{ textAlign: "center" }}>{timeJsx}</span>}
      </button>
    );
  };
  /** ★シフトの便 3（相談役 12/21 夜の 1）: 日の頭「21（月）」 */
  const dayHead = (d: string) => <b className="num" style={{ fontSize: 16, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-day-head={d}>{planDayHeadOf(d)}</b>;
  /** ★シフトの便 3（Agoora の決め＝BANZEN にそろえる）: 「5/4」と札（OK＝緑・多い +N＝緑・不足 あと N＝赤・未定＝赤の枠と赤の字）。地の塗りはやめた（札で示す） */
  const countCell = (d: string) => {
    if (!inPeriod(d)) return <span style={{ fontSize: 16 }}>—</span>;
    const k = countOf(d); const { text: subWord, tone: subTone } = planCountSubOf(k.have, k.need);
    const col = subTone === "ok" ? "var(--ok)" : "var(--bad)";
    return (
      <>
        <span className="num" style={{ display: "block", fontSize: 18, fontWeight: 800 }} aria-label={k.closed ? "休業" : undefined}>{planCountTextOf(k.have, k.need, k.closed)}</span>
        {!k.closed && subWord && <span style={{ display: "inline-block", fontSize: 14, fontWeight: 800, color: col, border: `1.5px solid ${col}`, borderRadius: 4, padding: "0 4px", lineHeight: 1.35, marginTop: 2, whiteSpace: "nowrap" }} data-plan-fit={subTone}>{subWord}</span>}
      </>
    );
  };
  /** ★シフトの便 3（相談役 12/21 夜の 1）: 休業の日は斜線（前は灰の塗りと字「休業」） */
  const HATCH = "repeating-linear-gradient(135deg, transparent 0 7px, var(--line2) 7px 9px)";
  const todayStyle = (d: string, last = false): React.CSSProperties => (d === bizToday ? { boxShadow: `inset 2px 0 var(--primary), inset -2px 0 var(--primary)${last ? ", inset 0 -2px var(--primary)" : ""}` } : {});

  return (
    <div data-plan-board="1" data-plan-v6="1" style={{ ["--p6-bar-space" as string]: `${barSpace + 8}px` } as React.CSSProperties}>
      <style>{`
.nox-p6-scroll { overflow-x: auto; border: 2px solid var(--shift-line); border-radius: 10px; } /* ★便 4 の 3-6: 線をはっきり（外枠 2px・マス 1px・頭の下と名前の右 2px） */
.nox-p6 { border-collapse: separate; border-spacing: 0; table-layout: fixed; width: 100%; min-width: ${236 + 96 * 7}px; text-align: center; } /* 1280＝箱の幅に合わせる（日の列は残りを 7 等分） */
.nox-p6 th, .nox-p6 td { padding: 0; border-right: 1px solid var(--shift-line); border-bottom: 1px solid var(--shift-line); }
.nox-p6 thead th { background: var(--shift-head); border-bottom: 2px solid var(--shift-line2); }
.nox-p6 .nox-p6-name { position: sticky; left: 0; z-index: 2; width: 236px; /* ★直し c: 1280 は全角 8 字（18px 太）が 1 行に入る幅 */ background: var(--shift-name); text-align: left; padding: 4px 8px; border-right: 2px solid var(--shift-line2); }
.nox-p6 thead .nox-p6-name { background: var(--shift-head); }
[data-plan-board] .nox-helpq { position: relative; }
[data-plan-board] .nox-helpq::after { content: ""; position: absolute; inset: -7px 0; } /* 見た目 30・押せる高さ 44 */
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
.nox-p6-print-low { display: none; }
.nox-p6-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 0 0 10px; } /* ★シフトの便 3: 上の段を 1 行に */
.nox-p6-views { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; min-width: 300px; } /* ★便 3 の残り: 人から｜時間帯別｜月カレンダー＝3 等分 */
/* ★便 3（相談役 12/21 夜の 9 の 2・3）: 390・430 の上の段を低く（表の頭まで 360px 以内）・字 14 以上・押せる高さ 44 */
.nox-p6-wl-short, .nox-p6-thisweek-n { display: none !important; }
@media (max-width: 479px) {
  .nox-p6-period { min-height: 44px !important; padding: 4px 12px !important; margin-bottom: 8px !important; }
  .nox-p6-period > span:first-child { display: flex; align-items: baseline; gap: 8px; }
  .nox-p6-period > span:first-child > * { display: inline !important; }
  .nox-p6-top { gap: 6px; margin: 0 0 6px; }
  .nox-p6-views > button { min-height: 44px !important; }
  [data-plan-board] .nox-p6-right { display: none !important; }
  .nox-p6-thisweek-n { display: inline-flex !important; align-items: center; justify-content: center; }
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
@media (max-width: 479px) { .nox-p6-views { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.35fr); } .nox-p6-views > button { padding: 4px 6px !important; word-break: keep-all; } } /* ★便 3 の絵（390）: 「月カレンダー」を言葉の途中で割らない（字 16 のまま） */
.nox-p6-right { display: inline-flex; gap: 8px; margin-left: auto; }
.nox-p6-wkstat { display: inline-flex; gap: 16px; flex-wrap: wrap; align-items: baseline; }
@media (max-width: 767px) {
  [data-plan-board] .nox-p6-tools[data-plan-tools], [data-plan-board] .nox-p6-print-hi { display: none !important; }
  .nox-p6-views { flex: 1 1 100%; }
  .nox-p6-right { margin-left: 0; flex: 1 1 100%; }
  .nox-p6-right > * { flex: 1 1 auto; }
  [data-plan-board] .nox-p6-print-low { display: flex; margin: 10px 0 0; }
}
@media (max-width: 899px) {
  .nox-p6 { width: max-content; min-width: 0; }
  .nox-p6 .nox-p6-name { width: 104px; min-width: 104px; max-width: 104px; padding: 4px 6px; }
  .nox-p6 .nox-p6-day { width: var(--p6-dw, 92px); min-width: var(--p6-dw, 92px); max-width: var(--p6-dw, 92px); }
  .nox-p6-scroll { border-left: 0; border-right: 0; border-radius: 0; }
  .nox-p6-week { flex-direction: column; align-items: stretch; }
  .nox-p6-week > span { display: grid; gap: 6px; }
  .nox-p6-week > .nox-p6-wknav { grid-template-columns: 1fr auto 1fr; }
  .nox-p6-week > .nox-p6-wktools { grid-template-columns: 1fr; }
  .nox-p6-legend { display: grid; grid-template-columns: repeat(3, max-content); column-gap: 14px; row-gap: 4px; align-items: center; }
  .nox-p6 .nox-p6-sum { width: 96px; min-width: 96px; }
  .nox-p6-bar { bottom: var(--nox-bnav-h, 0px); }
  .nox-p6-totals > * { padding: 8px 4px; }
  .nox-p6-totals b { font-size: 18px; } /* ★便 4 の 1-5: 1 段に 3 つ */
  .nox-p6-tools > * { flex: 1 1 100%; }
}`}</style>
      {/* ★B-2（相談役 12/17 20:36）: 手順は折りたたみに残す（★シフトの便 2: v6 の流れに字を合わせた） */}
      {/* ★シフトの便 3（相談役 12/21 夜の 3）: 「シフト作成の手順」は「？ 使い方」の中へ（字は変えない） */}
      {/* ★便 4 の 1-2（見本 v8）: 希望の取り込みの箱（入口の 2 つ・字は希望した日／休み希望以外・右に使い方）。塗るのは確定のボタンだけ＝ここは青の枠 */}
      <div className="nox-p6-wishbox" data-plan-wishbox="1">
      {/* ★言葉の便（相談役 12/22 夕の 13）: 説明は題の行の下に、箱の幅いっぱいで開く（題とボタンは動かさない） */}
      <div data-plan-howto="1"><HelpQ word="使い方" row={{ left: <b style={{ fontSize: 16, fontWeight: 800 }}>希望の取り込み</b>, style: { justifyContent: "space-between" } }}><span style={{ display: "block" }}>
        <span style={{ display: "block", fontSize: 16, fontWeight: 700, color: "var(--ink)" }}>シフト作成の手順</span>
        <ol style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", lineHeight: 1.7, margin: "6px 0 0", paddingLeft: 22 }}>
          <li>期間を選ぶ（既定は今月・1 週ずつ表示）</li>
          <li>まとめて入れる（下の 2 つのボタン・選んだ人に期間ぜんぶの下書きを入れます）</li>
          <li>余分を外す（下書きを押すと × で外れます。5 秒の間は［戻す］で戻せます。× をもう一度押しても戻ります）</li>
          <li>確定（下の［この週の下書き N 枠を確定］・確定すると本人に通知されます）</li>
        </ol>
        {howtoExtra && <div style={{ marginTop: 12 }} data-plan-howto-flow="1"><p style={{ fontSize: 16, fontWeight: 800, color: "var(--ink)", margin: "0 0 4px" }}>シフトの流れ</p><p style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)", margin: "0 0 8px" }}>希望の受付 → 確認 → 確定</p>{howtoExtra}</div>}
      </span></HelpQ></div>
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
        {wishList && <button type="button" onClick={wishList.open} style={{ ...t.btnGhost, width: "100%", fontSize: 14, fontWeight: 700, minHeight: 44, marginTop: 6 }} data-plan-wish-list="1">希望の一覧を見る{wishList.n > 0 ? `（${wishList.n} 件）` : ""} ›</button>}
      </div>

      {/* A 期間 */}
      <button type="button" onClick={() => setPeriodWin({ from: period.from, to: period.to, err: null })} className="nox-p6-period" style={{ ...t.btnGhost, width: "100%", display: "grid", gridTemplateColumns: "1fr auto", alignItems: "center", gap: 8, textAlign: "left", minHeight: 44, padding: "6px 14px", marginBottom: 10 }} data-plan-period="1">
        {/* ★12/19 14:02 の d: 2 行に組む（1 行目「作成期間」・2 行目は期間と右に「変える ▾」・年は年をまたぐ時だけ） */}
        <span><span style={{ display: "block", fontSize: 14, fontWeight: 700 }}>作成期間</span><b className="num" style={{ display: "block", fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-period-text="1">{planPeriodShortOf(period)}</b></span>
        <span style={{ fontSize: 16, fontWeight: 700, whiteSpace: "nowrap", alignSelf: "end" }}>変える ▾</span>
      </button>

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
        {entryView === "table" && (
          <span className="nox-p6-right" data-plan-top-right="1">
            <a href={markPrintHrefOf(days[0], days[6], true, true)} className="nox-p6-print-hi" style={{ ...t.btnGhost, fontSize: 14, minHeight: 44, textDecoration: "none", display: "inline-flex", alignItems: "center", justifyContent: "center" }} data-plan-print="1">この週を印刷</a>
            <button type="button" disabled={!todayIn || loading} onClick={() => step(0)} style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44 }} data-plan-thisweek="1">今週</button>
          </span>
        )}
      </div>
      {altViews && entryView === "cal" && <div style={{ marginBottom: 12 }} data-plan-alt="cal">{altViews.cal}</div>}
      <div style={entryView === "table" || entryView === "band" ? undefined : { display: "none" }} data-plan-view-table="1">{/* ★時間帯別も同じ表の箱（行だけ替える） */}

      {/* 週の頭（★シフトの便 3: 「12/21（月）〜 12/27（日）」・右に週の「配置／必要」と週の予想人件費） */}
      <div className="nox-p6-week" data-plan-week="1">
        <span className="nox-p6-wknav">
          <button type="button" disabled={!canPrev || loading /* ★シフトの便 3（5）: 読み込み中は送れない */} onClick={() => step(-1)} aria-label="前の週" style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, minWidth: 44, padding: "0 10px" }} data-plan-prev="1">‹</button>
          <b className="num" style={{ fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }} data-plan-wlabel="1"><span className="nox-p6-wl-long">{planWeekRangeDowTextOf(days)}</span><span className="nox-p6-wl-short" data-plan-wlabel-short="1">{planWeekRangeShortDowTextOf(days)}</span></b>
          <button type="button" disabled={!canNext || loading} onClick={() => step(1)} aria-label="次の週" style={{ ...t.btnGhost, fontSize: 16, fontWeight: 700, minHeight: 44, minWidth: 44, padding: "0 10px" }} data-plan-next="1">›</button>
          {entryView === "table" && <button type="button" className="nox-p6-thisweek-n" disabled={!todayIn || loading} onClick={() => step(0)} style={{ ...t.btnGhost, fontSize: 14, fontWeight: 700, minHeight: 44, padding: "0 10px" }} data-plan-thisweek-n="1">今週</button>}{/* ★便 3（相談役 12/21 夜の 9 の 2）: 390・430 は［今週］を週の送りの行に（上の段の［今週］は隠す） */}
        </span>
        {data && (
          <span className="nox-p6-wkstat" data-plan-week-stat="1">
            <span style={{ fontSize: 14, fontWeight: 700 }}>配置／必要 <b className="num" style={{ fontSize: 18, fontWeight: 800 }} data-plan-week-count="1">{planWeekCountTextOf(weekCount)}</b></span>
            {weekLabor && <span style={{ fontSize: 14, fontWeight: 700 }}>予想人件費（この週）<b className="num" style={{ fontSize: 18, fontWeight: 800 }} data-plan-week-labor="1">¥{weekLabor.total.toLocaleString()}</b></span>}
          </span>
        )}
      </div>

      {err && <p style={{ color: "var(--danger)", fontSize: 16, fontWeight: 700 }}>読めませんでした（{err}）</p>}
      {msg && <Message kind={msg.kind} style={{ marginBottom: 10 }}>{msg.text}</Message>}

      {/* B 表（1280 も 390 も同じ表・390 は 3 日ぶんが見える横送り・名前の列は固定） */}
      <div ref={scrollRef} className="nox-p6-scroll" data-plan-table="1" style={narrow ? { marginLeft: -narrow.padL, marginRight: -narrow.padR } : undefined}>
        {data && (
          <table className="nox-p6" style={narrow ? ({ ["--p6-dw" as string]: `${narrow.dayW}px` } as React.CSSProperties) : undefined}>
            <thead>
              <tr>
                <th className="nox-p6-name" style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.3, overflowWrap: "anywhere" }} data-plan-name-head="1">{entryView === "band" ? "時間帯" : "キャスト"}{entryView !== "band" && showNorm && <><br /><span data-plan-norm-head="1" style={{ wordBreak: "keep-all", overflowWrap: "normal" }}>出勤／<wbr />ノルマ</span></>}{entryView !== "band" && !showNorm && <><br />出勤</>}</th>{/* ★便 C の v（相談役 12/21 昼）: 右端の列を外し、左の頭を 2 行に（字は Agoora の返事で変わるかもしれない） */}
                {days.map((d) => <th key={d} className="nox-p6-day" style={{ height: 48, ...todayStyle(d), background: closedOf(d) ? HATCH : undefined }} data-plan-day={d} data-plan-closed={closedOf(d) ? "1" : undefined}>{dayHead(d)}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr data-plan-count-row="1">
                <th className="nox-p6-name" style={{ fontSize: 14, fontWeight: 700 }}>配置 / 必要</th>
                {days.map((d) => { const k = countOf(d); return (
                  <td key={d} className="nox-p6-day" style={{ padding: "6px 0", ...todayStyle(d), background: inPeriod(d) && k.closed ? HATCH : undefined }} data-plan-count={d}>{countCell(d)}</td>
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
                          <button key={x.castId} type="button" disabled={busy || !canEdit} onClick={() => void tap(x)} data-plan-band-chip={x.state}
                            aria-label={`${castName(x.castId)} ${planDayLabelOf(x.date)} ${PLACE_WORD[x.state]} ${planTimeOf(x.start, x.end)}`}
                            style={{ minHeight: 44, border: 0, borderRadius: 6, outline: k.ol, outlineOffset: -3, background: k.bg, color: k.fg, fontSize: 14, fontWeight: 800, padding: "4px 6px", textAlign: "left", cursor: canEdit ? "pointer" : "default", textDecoration: x.state === "excluded" ? "line-through" : undefined }}>
                            <span style={{ display: "block", color: "var(--ink)" }}>{castName(x.castId)}</span><span className="num" style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{planTimeOf(x.start, x.end)}</span>
                          </button>); })}</span>}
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
        <span data-plan-legend-words="1">{`下書き＝まだ本人に知らせていない枠。✓ 確定＝確定して本人に知らせた枠。外した＝下書きから外した枠（シフトなし）。${PLAN_WISH_LEGEND}。時刻が点線の空きは、本人の出勤の希望（まだ入れていない）。上の段の札：OK＝必要と同じ・多い＝必要より多い・不足＝必要より少ない・未定＝だれも入っていない。`}</span>{/* ★便 3 の書込の絵の直し 4（相談役 12/21 夜の 4）: 表の下と数の下の「説明」の字をここへ寄せた（字は消さない） */}<span style={{ display: "block", marginTop: 8 }} data-plan-hint="1">{`入れた数（期間ぜんぶ・確定も入る）：${placed} 枠。`}{"下書きを押すと × で外れます（5 秒の間は［戻す］で戻せます）。× をもう一度押しても戻ります。空きの［＋］で下書きを入れます。確定のマスは押すと確かめの窓が出ます。"}</span>{labor && <span style={{ display: "block", marginTop: 8 }} data-plan-labor-note="1">予想人件費は、期間の全日のシフト時間×基本時給の概算です（時間帯の時給とスタッフの分は入りません{labor.unknown ? "・時給未設定の人がいます" : ""}）。バック・控除は含みません。実際の給与とは異なります。</span>}</HelpQ>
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
            {entryView !== "table" /* ★便 4 の 1-6: 月カレンダーと時間帯別は期間・人からは週（日付は確かめの窓の中） */
              ? <button type="button" disabled={busy || confirmIds.length === 0} onClick={() => { setAskScope("all"); setAsk(true); }} style={{ ...t.btnPrimary56, width: "100%", minHeight: 48, whiteSpace: "nowrap", opacity: confirmIds.length === 0 ? 0.45 : 1 }} data-plan-confirm="1" data-plan-confirm-scope="all" data-plan-confirm-n={confirmIds.length}>{confirmIds.length > 0 ? `✓ ${planPeriodConfirmOpenOf(confirmIds.length)}` : PLAN_ALL_NONE}</button>
              : <button type="button" disabled={busy || weekIds.length === 0} onClick={() => { setAskScope("week"); setAsk(true); }} style={{ ...t.btnPrimary56, width: "100%", minHeight: 48, whiteSpace: "nowrap", opacity: weekIds.length === 0 ? 0.45 : 1 }} data-plan-confirm="1" data-plan-confirm-scope="week" data-plan-confirm-n={weekIds.length}>{weekIds.length > 0 ? `✓ ${planWeekConfirmOpenOf(weekIds.length)}` : planWeekConfirmOpenOf(0)}</button>}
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

      {edit && (
        <Modal onClose={() => !busy && setEdit(null)} variant="dialog" maxWidth={400} opaque>
          <div style={{ padding: 18 }} data-plan-edit-win="1">
            <p style={{ fontSize: 18, fontWeight: 800, margin: "0 0 4px" }}>{castName(edit.castId)}　{planDayLabelOf(edit.date)}</p>
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 12px" }}>{PLACE_WORD6[edit.state]}{edit.wish ? `・${wishTextOf(edit.wish)}` : ""}</p>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14 }}>
              <input value={eStart} onChange={(e) => setEStart(e.target.value)} aria-label="開始" inputMode="numeric" style={{ ...t.input, fontSize: 18, width: 110 }} />
              <span style={{ fontSize: 16 }}>〜</span>
              <input value={eEnd} onChange={(e) => setEEnd(e.target.value)} aria-label="終了" inputMode="numeric" style={{ ...t.input, fontSize: 18, width: 110 }} />
            </div>
            <p style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", margin: "-6px 0 12px" }}>26:00 は翌日の午前 2 時です。{edit.state === "fixed" ? "確定は確定のまま時刻だけ変わります（本人に知らせます）。" : ""}</p>
            {(() => { /* ★便 C の u（相談役 12/21 昼）: この週のほかの日の下書きも同じ時刻に（初めは OFF・その人の出している週の下書きだけ・確定と外したは変えない・変わる数を出す） */
              const tg = planSameWeekDraftsOf(cells, edit.castId, edit.date, days, (d) => inPeriod(d) && !closedOf(d));
              const st = normalizeHHMM(eStart, 23), en = normalizeHHMM(eEnd);
              const n = st && en ? planSameWeekChangedOf(tg, st, en).length : null;
              return (
                <label style={{ display: "flex", alignItems: "flex-start", gap: 10, minHeight: 44, margin: "0 0 14px", fontSize: 16, fontWeight: 700, color: "var(--ink)", cursor: tg.length ? "pointer" : "default", opacity: tg.length ? 1 : 0.5 }} data-plan-same-week={tg.length}>
                  <input type="checkbox" checked={sameWeek} disabled={busy || tg.length === 0} onChange={(e) => setSameWeek(e.target.checked)} style={{ width: 22, height: 22, marginTop: 2, flex: "0 0 auto" }} data-plan-same-week-check="1" />
                  <span>この週のほかの日の下書きも、同じ時刻にする<span style={{ display: "block", fontSize: 14, fontWeight: 700, color: "var(--ink)" }} data-plan-same-week-n={n ?? ""}>{tg.length === 0 ? "この週にほかの下書きはありません" : n === null ? `この週のほかの下書き ${tg.length} 枠（時刻を正しく入れると、変わる数が出ます）` : `変わる下書き：${n} 枠（この週のほかの下書き ${tg.length} 枠のうち）`}</span></span>
                </label>
              ); })()}
            <div className="nox-actions">
              {edit.state === "ask" && <button type="button" disabled={busy} onClick={() => void saveEdit(true)} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-edit-in="1">出勤にする</button>}
              <button type="button" disabled={busy} onClick={() => void saveEdit(false)} style={edit.state === "ask" ? t.btnSecondary48 : { ...t.btnPrimary56, width: "100%" }} data-plan-edit-save="1">時刻を保存</button>
              {edit.state === "draft" && planConfirmIdsOf([edit]).length > 0 && inPeriod(edit.date) && <button type="button" disabled={busy} onClick={() => void confirmOneEdit()} style={{ ...t.btnSecondary48, width: "100%" }} data-plan-edit-confirm-one="1">この 1 枠だけ確定</button>}{/* ★シフトの便 3（案 B） */}
              <button type="button" disabled={busy} onClick={() => setEdit(null)} style={t.btnSecondary48}>やめる</button>
            </div>
            {edit.state === "fixed" && (/* ★V（相談役 12/18 15:16・15:22）: 確定を外す。勤怠の記録・出勤の打刻がある日は出さずに訳を 1 行 */
              <div style={{ marginTop: 16, paddingTop: 14, borderTop: "1px solid var(--line2)" }} data-plan-fixed-rm={fixInfo?.loading ? "loading" : fixInfo?.block ? "blocked" : "ok"}>
                {fixInfo?.loading ? <p style={{ fontSize: 16, color: "var(--ink)", margin: 0 }}>勤怠と打刻を確かめています…</p>
                  : fixInfo?.block ? <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: 0 }} data-plan-fixed-block="1">{fixInfo.block}</p>
                  : <button type="button" disabled={busy} onClick={() => setRmAsk(true)} style={{ ...t.btnSecondary48, width: "100%", border: "2px solid var(--bad)", color: "var(--bad)" }} data-plan-fixed-remove="1">シフトから外す</button>}
              </div>
            )}
          </div>
        </Modal>
      )}

      {edit && rmAsk && (
        <Modal onClose={() => !busy && setRmAsk(false)} variant="dialog" maxWidth={400} opaque>
          <div style={{ padding: 18, textAlign: "center" }} data-plan-fixed-ask="1">
            <p style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: "4px 0 14px", lineHeight: 1.6 }}>{fixedRemoveConfirmOf(castName(edit.castId), edit.date)}</p>
            <div className="nox-actions">
              <button type="button" disabled={busy} onClick={() => void removeFixed()} style={{ ...t.btnSecondary48, width: "100%", border: "2px solid var(--bad)", color: "var(--bad)" }} data-plan-fixed-run="1">{busy ? "処理中…" : "外す"}</button>
              <button type="button" disabled={busy} onClick={() => setRmAsk(false)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}

      {shortWin && (
        <Modal onClose={() => setShortWin(false)} variant="dialog" maxWidth={420} opaque>
          <div style={{ padding: 18 }} data-plan-short-win="1">
            <p style={{ fontSize: 18, fontWeight: 800, margin: "0 0 10px" }}>不足の日（今日から）</p>
            {shortDays.length === 0 ? <p style={{ fontSize: 16, fontWeight: 700 }}>不足の日はありません。</p> : shortDays.map((s) => (
              <button key={s.date} type="button" onClick={() => { setAnchor(s.date); setShortWin(false); }} style={{ ...t.btnGhost, width: "100%", justifyContent: "space-between", display: "flex", fontSize: 16, fontWeight: 700, minHeight: 48, marginBottom: 6 }} data-plan-short-day={s.date}>
                <span className="num">{planDayLabelOf(s.date)}</span><span style={{ color: "var(--bad)" }}>あと {s.left} 人 ›</span>
              </button>
            ))}
            <div className="nox-actions"><button type="button" onClick={() => setShortWin(false)} style={t.btnSecondary48}>閉じる</button></div>
          </div>
        </Modal>
      )}

      {ask && (
        <Modal onClose={() => !busy && setAsk(false)} variant="dialog" maxWidth={470} opaque>
          <div style={{ padding: 18 }} data-plan-ask="1">
            <p style={{ fontSize: 18, fontWeight: 800, color: "var(--ink)", margin: "4px 0 6px" }} data-plan-ask-scope={askScope}>{askScope === "week" ? "この週の下書きを確認" : "期間の中の下書きを確認"}</p>
            <p className="num" style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 4px" }} data-plan-ask-n={askPicked}>{planPeriodTextOf(askPeriod)}　{askPicked === askIds.length ? `${askIds.length} 枠` : `${askPicked} 枠を確定（${askIds.length} 枠のうち）`}</p>
            <p style={{ fontSize: 16, fontWeight: 800, color: askShort.length ? "var(--bad)" : "var(--ok)", margin: "0 0 10px" }} data-plan-ask-short="1">{askScope === "week" ? "この週の" : "本日以降の"}不足日　{askShort.length} 日{askScope === "week" && askShort.length > 0 ? `（${askShort.map((x) => planDayLabelOf(x.date)).join("・")}）` : ""}</p>
            <div style={{ maxHeight: 260, overflowY: "auto", borderTop: "1px solid var(--line2)", marginBottom: 10 }}>
              {draftsByDay.map((g) => (
                <div key={g.date} style={{ display: "flex", gap: 10, padding: "8px 0", borderBottom: "1px solid var(--line2)", fontSize: 16 }} data-plan-ask-day={g.date}>
                  <b className="num" style={{ minWidth: 86, fontWeight: 800, paddingTop: 10 }}>{planDayLabelOf(g.date)}</b>
                  <span style={{ display: "flex", flexWrap: "wrap", gap: "0 14px", fontWeight: 600 }}>{/* ★シフトの便 3（一部だけ確定・案 B）: 下書きの行ごとにチェック（初めは全部）・外した分は下書きのまま残る */}
                    {g.castIds.map((cid) => { const id = askIdOf(g.date, cid); if (!id) return null; const on = !askOff.has(id); return (
                      <label key={cid} style={{ display: "inline-flex", alignItems: "center", gap: 8, minHeight: 44, cursor: "pointer" }}>
                        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => setAskOff((o) => { const n = new Set(o); if (e.target.checked) n.delete(id); else n.add(id); return n; })} style={{ width: 22, height: 22 }} data-plan-ask-pick={id} />
                        <span>{castName(cid)}</span>
                      </label>
                    ); })}
                  </span>
                </div>
              ))}
            </div>
            {askScope === "all" && <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 6px" }}>{PLAN_CONFIRM_ALL_NOTE}</p>}
            <p style={{ fontSize: 16, fontWeight: 700, color: "var(--ink)", margin: "0 0 14px" }}>{PLAN_CONFIRM_NOTE}<HelpQ spot="shift.mark_o" /></p>
            <div className="nox-actions">
              <button type="button" disabled={busy || askPicked === 0} onClick={() => void runConfirm(askScope)} style={{ ...t.btnPrimary56, width: "100%" }} data-plan-run="1">{busy ? "処理中…" : askPicked < askIds.length ? `選んだ ${askPicked} 枠を確定` : askScope === "week" ? "この週の下書きを確定" : "この期間の下書きを確定"}</button>
              {askScope === "week" && <button type="button" disabled={busy || confirmIds.length === 0} onClick={() => setAskScope("all")} style={{ ...t.btnSecondary48, width: "100%", whiteSpace: "normal", height: "auto", minHeight: 48 }} data-plan-run-all="1">{planAllConfirmOf(period, confirmIds.length)}</button>}
              <button type="button" disabled={busy} onClick={() => setAsk(false)} style={t.btnSecondary48}>やめる</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
