"use client";
import { mig0210On, mig0319On } from "@/lib/nox/rules-0175/flag"; // ★門 17（288）: mig0319On
// ★0210 版 3（相談役 11/25 の便 G【G4】④）: 注記に初回料金の 1 文（旗の後ろ）
import { FIRST_VISIT_ALL_IN_NOTE } from "@/lib/nox/register/first-visit";
import { SALES_AXIS_NOTE_SUBTOTAL_STORE, SALES_DUE_NOTE } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 小計の店だけ「請求額」の注（数は変えない）

// 分析ボード（F3b-A 塊3＋B-2 section3）。月セレクタ1つ＋店セレクタ（payroll の期間選択パターン流用）。
// ①売上貢献＝get_cast_sales（日次・group due 按分ベース）をアプリ側で cast 合算→sales 降順。
// ②指名分析＝get_cast_ranking（伝票単位カウント・rank 済み・cast_name 込み）をそのまま表示。
// ★両者は集計軸が別（金額按分 vs 件数カウント）＝hon/jonai/dohan が一致しなくても正常。
//   ラベルで「売上貢献（按分）」「指名件数」を明確に分けて混同させない。
// 期間の同値性: sales は biz_date（cutoff 起点営業日）の月初〜月末・ranking は [月初 cutoff, 翌月初 cutoff)
// ＝同じ窓（biz_date ∈ 月 ⟺ started_at ∈ その窓）。
// ③主要客リスト（B-2・mig0031）＝get_cast_customer_ranking。cast select は section3 内（最小差分）・
//   候補は選択中 store の active cast のみ（他店 cast は select に出さない＝渡すと 0行仕様だが混乱封じ）。
//   ★脱落明示: section2 と同一 store/period 駆動なので「該当 cast の総指名数（ranking 行の hon+jonai+dohan）
//   − 客リスト合計（Σ total_count）＝客なし指名 N」が成立（段24-5 実測）。N を必ず表示する。
//   store 切替で cast 選択はリセット（旧店 cast の残留＝0行表示の混乱を防ぐ）。
//
// ── E8-6 前半（非T4 9件）── 2026-08-19 ──
//   #1 4ビュー切替（サマリー/売上/キャスト/顧客）＝既存セクションの再配置＋新規は既存経路の直読のみ。
//   ★時刻粒度の集計（カテゴリ5分類・時間帯・ヒートマップ・コホート）は集計経路が未提供のため
//     プレースホルダ（製品文言）に留める。DB・RPC は不触。
import { bizToday } from "@/lib/nox/jst-today"; // ★起票145: JST の今日・今月（UTC だと 0:00〜9:00 が JST の昨日）
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Loading from "@/components/ui/loading"; // ★M-135: 読み込み中の表示の共通部品
import PageHead from "@/components/ui/page-head";
import { RpFold, RpLine, RpMeter, RpSec, RpSwitch } from "@/components/nox/report/rp"; // ★便 6（見本 v4）
import { closedOnlyOf, loadUnclosedDays, nomSumOf, reopenedNoteOf, unclosedNoteOf } from "@/lib/nox/report/closed-days"; // ★便 6 決め 1・2: 指名とキャスト別は締めた日だけ
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { errJa as errJaDict } from "@/lib/nox/errors"; // ★2026-11-26（食い違い 308）: 読み込みの失敗を英字のまま出さない
import * as t from "@/lib/nox/ui/theme";
import PeriodSelect from "@/components/nox/period-select"; // ★X-13-28（便 P168）
import MoneyInput from "@/components/ui/money-input"; // ★便 X-12-1（起票90）: 金額欄の共通部品（数字のみ・3 桁区切り・右に「円」）
import CastAvatar from "@/components/ui/cast-avatar";
import Modal from "@/components/ui/modal";
import { resolveOrgId, signCastPhotos } from "@/lib/nox/cast-photo";
// E8-6 後半（mig0096）: T4 集計 RPC 3本の結線。5分類の写像は category-map 純関数（裁定 E8-6-8＝DB に焼かない）
import { sumCategories, twoClassOf, CATEGORY_ORDER, CATEGORY_LABEL, type CategoryLine } from "@/lib/nox/analytics/category-map"; // ★便 P173（裁定391）: twoClassOf
import { BILLING_LOCKED_MSG, isBillingLocked } from "@/lib/billing/messages";
// ★B6-4（2026-09-11）: 人件費式は純関数 labor-cost（旧 :214〜232／:405／:491／:993 の直書きを付け替え・month-report と共用）
import { finalRunOf, laborCostOf, laborRatePct, castLaborRatePct, type LaborRun, type LaborSlip } from "@/lib/nox/payroll/labor-cost";
import { castTableRowsOf, filterCastRows, sortCastRows, type CastSortKey } from "@/lib/nox/analytics/cast-table"; // ★M-182
// ★B6-11（2026-09-11）: KPI 5 枚の差分行（前月比（月全体）・前年同月比）＝純関数 compare（diffOf／prevMonthOf／prevYearMonthOf）
import { diffOf, prevMonthOf, prevYearMonthOf, type Diff, type DiffKind } from "@/lib/nox/analytics/compare";
// ★B6-12（2026-09-11）: 指名（店合計）・集中度・出勤実績・商品／時間（明細）＝純関数 cast-stats（出勤扱いの状態集合もここに集約）
import { top3ShareOf, productTimeOf } from "@/lib/nox/analytics/cast-stats";
import { attendedStatOf, loadAttendedDatesByCast } from "@/lib/nox/payroll/attend-days-load"; // ★門 17（484）: 出勤日数＝給与と同じ数え方
import { castSalesRankingOf } from "@/lib/nox/payroll/cast-sales"; // ★裁定346: 売上軸＝給与の collect と同じ合算（純関数）

import Toast, { Message } from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { analyticsCategoryRpcOf, analyticsHourlyRpcOf, analyticsRankingRpcOf } from "@/lib/nox/analytics/closed-only"; // ★門 17（288）
import { analyticsNomWindowOf, noCustNomCountOf, noCustNomNoteOf, type NomRow } from "@/lib/nox/analytics/no-cust-nom"; // ★門 18a の足し（D）
import { monthLastDayOf } from "@/lib/nox/month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
type Store = { id: string; name: string; salesSubtotal?: boolean /* ★287: 売上の基準が小計の店だけ true（page が付ける） */; cutoffHm?: string /* ★門 18a の足し（D）: 店の締めの時刻（客なし指名の窓） */ };
type Cast = { id: string; name: string; store_id: string; is_active: boolean; photo_updated_at: string | null };
// 段A2: 締め済み日報の日別行（dashboard / month-report と同じ列・同じ売上式）
//   E8-6 #9: card_tax（手数料スナップショット）を追加取得（既存列の select 追加のみ）
type DailyRow = {
  biz_date: string; cash: number; card_gross: number; card_tax: number; uri: number; other: number;
  drink_sales: number; slips: number; guests: number;
};
// 段A2: 人件費（既存の概算＝/report month-report の式を逐語踏襲。draft は「未確定」）
//   ★B6-4: 式の正本は lib/nox/payroll/labor-cost.ts（state／gross は LaborCost の写し・byCast は castGross state）
type Labor = { state: "none" | "draft" | "final"; gross: number };
type SalesRow = { cast_id: string; biz_date: string; sales: number; hon: number; jonai: number; dohan: number };
type RankRow = {
  rank: number; cast_id: string; cast_name: string;
  hon_count: number; jonai_count: number; dohan_count: number; is_self: boolean;
};
type CustRankRow = {
  customer_id: string; customer_name: string;
  hon_count: number; jonai_count: number; dohan_count: number; total_count: number;
};
// E8-6 #12: 顧客セグメント＝customer_list_summary の再形（/customers と同じ RPC・同じ判定語彙）
type CustSummaryRow = {
  customer_id: string; name: string; visits: number; last_visit: string | null;
  total_spend: number; churn_tier: "none" | "mid" | "high";
};
// E8-6 後半（mig0096）: T4 集計 RPC の返り行
type HourRow = {
  biz_date: string; dow: number; hour: number; sales: number;
  check_count: number; guest_count: number; stay_min_sum: number; stay_count: number;
};
type CatRow = { biz_date: string; kind: string; fee_kind: string | null; amount: number; line_count: number };
type CohortRow = { cohort_month: string; month_offset: number; customer_count: number };

const yen = (n: number) => "¥" + n.toLocaleString();
// 段A2: 日別バーの土日ハイライト用（曜日ラベル）
const DOW = ["日", "月", "火", "水", "木", "金", "土"];
// 段0R 第2陣: 見出しは nox-panel > h3（白）へ統一したので t.cardTitle 由来の secTitle は撤去。
const noneP: React.CSSProperties = { fontSize: 14, color: "var(--sub)" };
// E8-6: 集計経路が未提供の区画に出す製品文言（内部用語を画面に出さない＝E8-3 の教訓）。
//   後半（mig0096）で主要区画は実装済み＝残りはキャスト詳細の延長率/杯数（cast 軸の集計が未提供）のみ。
const COMING = "集計機能の提供開始後に表示されます。";

function lastDayOf(period: string): string {
  return monthLastDayOf(period);
}
/** 前月の 'YYYY-MM'（前月同期比の対象）。 */
function prevPeriodOf(period: string): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
/** period に delta ヶ月足した 'YYYY-MM'（E8-6 #2 の 3/6ヶ月レンジ用）。 */
function addMonths(period: string, delta: number): string {
  const [y, m] = period.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
/** 日報1行の売上＝現金＋カードグロス＋売掛＋その他（dashboard / month-report と同式）。 */
const salesOf = (r: { cash: number; card_gross: number; uri: number; other: number }) =>
  r.cash + r.card_gross + r.uri + r.other;
// ★B6-11: 比較月の KPI 5 値（null＝その月のデータなし＝「—」）。当月と同じ経路（daily_reports／payroll_runs→payslips／store_sales_targets の直 SELECT）で取る。
type KpiSnap = { sales: number | null; slips: number | null; per: number | null; laborRate: number | null; targetPct: number | null };
const EMPTY_SNAP: KpiSnap = { sales: null, slips: null, per: null, laborRate: null, targetPct: null };
/** ★B6-11: 差分の整形＝「—」は null から作る唯一の関数。amount＝円（単位なし）・count＝組・rate＝pt。符号は数値の一部（+／−）・矢印なし。 */
const fmtDiff = (d: Diff, kind: DiffKind): string => {
  if (d.abs === null) return "—";
  const sign = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "");
  const a = Math.abs(d.abs);
  if (kind === "rate") return `${sign(d.abs)}${a.toFixed(1)}pt`;
  const body = kind === "amount" ? `${sign(d.abs)}${a.toLocaleString()}` : `${sign(d.abs)}${a}組`;
  const p = d.pct === null ? "—" : `${sign(d.pct)}${Math.abs(d.pct)}%`;
  return `${body}（${p}）`;
};
/** 'YYYY-MM-DD' の曜日（0=日）。ローカル TZ 非依存（S-1 の dowOf と同式）。 */
const dowOf = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};
// E8-6 #15: CSV 出力（E8-4 shift の exportShiftsCsv と同流儀＝BOM 付き UTF-8・client Blob 生成）
function downloadCsv(filename: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AnalyticsBoard({
  stores, casts, isOwner, defaultStoreId = null, bizCutoff = "06:00", arTabOn = false,
}: {
  /** ★便 6 の直し: 上の切り替えに「売掛」を出すか（page が日報の画面と同じ arTabShownOf で決める） */
  arTabOn?: boolean;
  stores: Store[]; casts: Cast[]; isOwner: boolean;
  /** ★門 16（292）: 開いた時の月＝月報と同じ営業日の月（締めの時刻は page が今の店の settings_json から渡す） */
  bizCutoff?: string;
  /** ★食い違い 289: 今見ている店（左上の店）。page が currentStoreIdOf で渡す（旗 0203 が false・見えない店なら先頭の店） */
  defaultStoreId?: string | null;
}) {
  const [storeId, setStoreId] = useState((defaultStoreId && stores.some((s) => s.id === defaultStoreId) ? defaultStoreId : stores[0]?.id) ?? "");
  const salesSubtotal = stores.find((s) => s.id === storeId)?.salesSubtotal === true; // ★287: 選んでいる店が小計の基準か（注の出し分けだけ・数は変えない）
  const thisMonth = bizToday(bizCutoff).slice(0, 7); // ★門 16（292）: JST の暦月 → 営業日の月（月報 month-report.tsx:50 と同じ）
  const [period, setPeriod] = useState(thisMonth);
  const [sales, setSales] = useState<SalesRow[]>([]);
  const [ranking, setRanking] = useState<RankRow[]>([]);
  const [err, setErr] = useState<string | null>(null);
  // section3（B-2）: cast 別指名客ランキング
  const [castSel, setCastSel] = useState("");
  const [castQ, setCastQ] = useState(""); // ★M-182: 表の絞り込み
  const [castSort, setCastSort] = useState<{ key: CastSortKey; dir: "asc" | "desc" }>({ key: "sales", dir: "desc" }); // ★M-182: 見出しで並べ替え
  const [custRank, setCustRank] = useState<CustRankRow[]>([]);
  const [custErr, setCustErr] = useState<string | null>(null);
  // ── 段A2（分析刷新・正本 nox-analytics-redesign-mock-v1.html）──
  //   ★追加取得は daily_reports（当月＋前月）と payroll_runs/payslips だけ。いずれも既存画面
  //     （dashboard / report month-report）が使っている経路で、新規 RPC も新規集計もしない。
  //   ★本ページは page.tsx で owner/manager 限定＝cast/staff は到達しない（金額ゲートは現行のまま）。
  const [daily, setDaily] = useState<DailyRow[]>([]);
  const [prevDaily, setPrevDaily] = useState<DailyRow[]>([]);
  // ★便 6: 前年同月の日報（途中の月は最初の N 営業日で比べる）・比べる相手の選び・売上推移の日別／累計と押した日・締めていない日
  const [prevYearDaily, setPrevYearDaily] = useState<DailyRow[]>([]);
  const [cmpKind, setCmpKind] = useState(0);
  const [cumOn, setCumOn] = useState(false);
  const [pickDay, setPickDay] = useState<string | null>(null);
  const [unclosed, setUnclosed] = useState<string[] | null>(null);
  const [labor, setLabor] = useState<Labor>({ state: "none", gross: 0 });
  const [photoUrls, setPhotoUrls] = useState<Map<string, string>>(new Map());
  // ── E8-6 #1: 4ビュー切替（既存セクションの収容先を切り替えるだけ・取得と state は共有）──
  const [view, setView] = useState<"summary" | "sales" | "casts" | "customers">("summary");
  // E8-6 #2: 前の月と比べる 3 種（前月重ね/3ヶ月/6ヶ月）。日別はサマリーの売上推移
  const [trendMode, setTrendMode] = useState<"overlay" | "3m" | "6m">("overlay");
  const [trendMonths, setTrendMonths] = useState<{ month: string; sales: number; days: number }[]>([]);
  // E8-6 #9: 売掛の当月回収（ar_collections 直読）と未回収残高（receivables 直読・/report 売掛タブと同式）
  const [arCollected, setArCollected] = useState(0);
  const [arOpen, setArOpen] = useState(0);
  // E8-6 #10: 報酬率＝確定給与（payslips.cast_id 別 gross）÷ 按分売上（確定月のみ）
  const [castGross, setCastGross] = useState<Map<string, number>>(new Map());
  // ★B6-11: 前月・前年同月の KPI 5 値（差分行用・当月経路とは別 state＝当月の 5 値は不変）
  const [cmpPrev, setCmpPrev] = useState<KpiSnap>(EMPTY_SNAP);
  const [cmpYear, setCmpYear] = useState<KpiSnap>(EMPTY_SNAP);
  // ★B6-12: 出勤実績＝attendance 店×月（null＝取得前）
  const [attStat, setAttStat] = useState<{ days: number; casts: number } | null>(null);
  // E8-6 #11: キャスト詳細4スタットの出勤日数（attendance 直読・PRESENT= 出勤/同伴/遅刻）
  const [attDays, setAttDays] = useState<number | null>(null);
  const [noCust, setNoCust] = useState<number | null>(null); // ★門 18a の足し（D）: 客なし指名（直に数えた件数・読めない時は null）
  // E8-6 #12: 顧客セグメント（customer_list_summary＝/customers と同じ RPC・顧客ビュー表示時のみ取得）
  const [custSummary, setCustSummary] = useState<CustSummaryRow[] | null>(null);
  const [custSummaryErr, setCustSummaryErr] = useState<string | null>(null);
  // ── E8-6 後半（mig0096）: T4 集計の結線 ──
  // #17: 全店合算トグル（owner のみ表示・T4 3本＝時間帯/カテゴリ/リテンションにのみ効く。
  //   日報 KPI・按分ランキング等の既存経路は p_store_id null 非対応のため選択店のまま＝裁定 E8-6-4）
  const [allStores, setAllStores] = useState(false);
  const [hourly, setHourly] = useState<HourRow[] | null>(null);
  const [catRows, setCatRows] = useState<CatRow[] | null>(null);
  const [cohort, setCohort] = useState<CohortRow[] | null>(null);
  const [t4Err, setT4Err] = useState<string | null>(null);
  // ★食い違い 308: 締め済み日報・売掛・人件費／比較月／指名と出勤の読みの失敗（¥0 や「ありません」と見分けるため赤い行で出す）
  const [monthErr, setMonthErr] = useState<string | null>(null);
  const [cmpErr, setCmpErr] = useState<string | null>(null);
  const [statErr, setStatErr] = useState<string | null>(null);
  // #3: 月間売上目標（store_sales_targets 直読＝RLS owner/manager・目標は常に選択店単位）
  const [target, setTarget] = useState<number | null>(null);
  const [tgtOpen, setTgtOpen] = useState(false);
  const [tgtInput, setTgtInput] = useState("");
  const [tgtMsg, setTgtMsg] = useState<string | null>(null);
  const [tgtBusy, setTgtBusy] = useState(false);

  const castName = useMemo(() => {
    const m = new Map(casts.map((c) => [c.id, c.name]));
    return (id: string) => m.get(id) ?? "—";
  }, [casts]);

  const load = useCallback(async () => {
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    setErr(null);
    const [rS, rR] = await Promise.all([
      supabase.rpc("get_cast_sales", { p_store_id: storeId, p_from: `${period}-01`, p_to: lastDayOf(period) }),
      (() => { const r = analyticsRankingRpcOf(mig0319On(), storeId, period); return supabase.rpc(r.fn, r.args); })(), // ★門 17（288）: 旗 MIG_0319_APPLIED の後は締めた日だけ
    ]);
    if (rS.error || rR.error) {
      setErr(`読み込みに失敗: ${errJaDict(rS.error?.message ?? rR.error?.message)}`);
      setSales([]); setRanking([]);
      return;
    }
    setSales((rS.data ?? []) as SalesRow[]);
    setRanking((rR.data ?? []) as RankRow[]);
  }, [storeId, period]);

  useEffect(() => { void load(); }, [load]);

  // 段A2: 締め済み日報（当月＋前月）と人件費。前月同期比は「同じ SELECT を前月分も引くだけ」（相談役メモ③）。
  const loadMonth = useCallback(async () => {
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    const cols = "biz_date, cash, card_gross, card_tax, uri, other, drink_sales, slips, guests";
    const prev = prevPeriodOf(period);
    const pyM = prevYearMonthOf(period);
    const [cur, pre, pyr] = await Promise.all([
      supabase.from("daily_reports").select(`${cols}, reopened_at, reclosed_at`).eq("store_id", storeId)
        .gte("biz_date", `${period}-01`).lte("biz_date", lastDayOf(period)).order("biz_date"),
      supabase.from("daily_reports").select(cols).eq("store_id", storeId)
        .gte("biz_date", `${prev}-01`).lte("biz_date", lastDayOf(prev)).order("biz_date"),
      supabase.from("daily_reports").select(cols).eq("store_id", storeId)
        .gte("biz_date", `${pyM}-01`).lte("biz_date", lastDayOf(pyM)).order("biz_date"),
    ]);
    const errs: string[] = []; // ★食い違い 308: 読みの失敗を集めて最後に 1 行
    if (cur.error || pre.error || pyr.error) errs.push((cur.error ?? pre.error ?? pyr.error)!.message);
    setDaily((cur.data ?? []) as DailyRow[]);
    setPrevDaily((pre.data ?? []) as DailyRow[]);
    setPrevYearDaily((pyr.data ?? []) as DailyRow[]);
    setPickDay(null);
    // ★便 6 決め 2: 会計済みの伝票があるのに日報の無い日
    const cutoff = stores.find((x) => x.id === storeId)?.cutoffHm ?? "06:00";
    setUnclosed(cur.error ? null : await loadUnclosedDays(supabase, { storeId, cutoff, from: `${period}-01`, to: lastDayOf(period), today: bizToday(cutoff), closed: new Set(((cur.data ?? []) as DailyRow[]).map((r) => r.biz_date)) }));

    // E8-6 #9: 売掛の当月回収（ar_collections・biz_date 範囲）と未回収残高（open の amount−deducted_amount−collected_amount）。
    //   どちらも /report 売掛タブが使っている列の直読＝新規集計 RPC なし。
    const [arc, rcv] = await Promise.all([
      supabase.from("ar_collections").select("amount").eq("store_id", storeId)
        .gte("biz_date", `${period}-01`).lte("biz_date", lastDayOf(period)),
      supabase.from("receivables").select("amount, deducted_amount, collected_amount").eq("store_id", storeId).eq("status", "open"),
    ]);
    if (arc.error || rcv.error) errs.push((arc.error ?? rcv.error)!.message);
    setArCollected(((arc.data ?? []) as { amount: number }[]).reduce((a, x) => a + x.amount, 0));
    setArOpen(((rcv.data ?? []) as { amount: number; deducted_amount: number | null; collected_amount: number }[])
      .reduce((a, x) => a + (x.amount - (x.deducted_amount ?? 0) - (x.collected_amount ?? 0)), 0)); // ★便 6: 月報と同じ残高の式（前は天引き済みを引いていなかった）

    // 人件費＝payslips.breakdown_json.pay.gross 合計（★/report month-report の式を逐語踏襲・
    //   確定（finalized/paid）した run だけを人件費とみなし、draft は「未確定」＝S-2 の予想人件費とは別物）。
    //   E8-6 #10: cast_id も取得して cast 別 gross を残す（報酬率＝gross ÷ 按分売上・確定月のみ）。
    //   ★B6-4: 確定 run の解決・合計・cast 別は labor-cost 純関数（読取は現行どおり runs→確定 run の payslips の 2 段）。
    const { data: runs, error: eRuns } = await supabase.from("payroll_runs")
      .select("id, status").eq("store_id", storeId).eq("period", period);
    const laborRuns = (runs ?? []) as LaborRun[];
    const fin = finalRunOf(laborRuns);
    const { data: slips, error: eSlips } = fin
      ? await supabase.from("payslips").select("cast_id, breakdown_json").eq("run_id", fin.id)
      : { data: [] as LaborSlip[], error: null };
    if (eRuns || eSlips) errs.push((eRuns ?? eSlips)!.message);
    const lc = laborCostOf(laborRuns, (slips ?? []) as LaborSlip[]);
    setLabor({ state: lc.state, gross: lc.gross });
    setCastGross(lc.byCast);
    setMonthErr(errs.length ? `締め済み日報・売掛・人件費の読み込みに失敗: ${errJaDict(errs[0])}` : null);
  }, [storeId, period, stores]);
  useEffect(() => { void loadMonth(); }, [loadMonth]);

  // ★B6-11: 比較月（前月・前年同月）の KPI 5 値を当月と同じ経路で再取得（RPC 不触・既存の当月経路には手を入れない）。
  //   daily_reports 0 行→sales／slips／per／laborRate／targetPct すべて null・paid run 無し→laborRate null・targets 無し→targetPct null。
  const loadCompare = useCallback(async () => {
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    let cErr: string | null = null; // ★食い違い 308: 比較月の読みの失敗
    const snapOf = async (p: string): Promise<KpiSnap> => {
      const [dr, runs, tg] = await Promise.all([
        supabase.from("daily_reports").select("cash, card_gross, uri, other, slips").eq("store_id", storeId)
          .gte("biz_date", `${p}-01`).lte("biz_date", lastDayOf(p)),
        supabase.from("payroll_runs").select("id, status").eq("store_id", storeId).eq("period", p),
        supabase.from("store_sales_targets").select("sales_target").eq("store_id", storeId).eq("period", p).maybeSingle(),
      ]);
      if (dr.error || runs.error || tg.error) { cErr ??= (dr.error ?? runs.error ?? tg.error)!.message; return EMPTY_SNAP; }
      const rows = (dr.data ?? []) as { cash: number; card_gross: number; uri: number; other: number; slips: number | null }[];
      const sales = rows.length ? rows.reduce((a, r) => a + salesOf(r), 0) : null;
      const slips = rows.length ? rows.reduce((a, r) => a + (r.slips ?? 0), 0) : null;
      const perV = sales !== null && slips !== null ? (slips > 0 ? Math.round(sales / slips) : 0) : null; // 当月の per と同式
      const laborRuns = (runs.data ?? []) as LaborRun[];
      const fin = finalRunOf(laborRuns);
      const { data: slipRows } = fin
        ? await supabase.from("payslips").select("cast_id, breakdown_json").eq("run_id", fin.id)
        : { data: [] as LaborSlip[] };
      const lc = laborCostOf(laborRuns, (slipRows ?? []) as LaborSlip[]);
      const laborRate = sales === null ? null : laborRatePct(lc.state, lc.gross, sales);
      const target = (tg.data?.sales_target as number | undefined) ?? null;
      const targetPct = target !== null && target > 0 && sales !== null ? Math.round((sales / target) * 1000) / 10 : null; // 当月の targetPct と同式
      return { sales, slips, per: perV, laborRate, targetPct };
    };
    const [pm, py] = await Promise.all([snapOf(prevMonthOf(period)), snapOf(prevYearMonthOf(period))]);
    setCmpPrev(pm); setCmpYear(py);
    setCmpErr(cErr ? `前月・前年同月の読み込みに失敗: ${errJaDict(cErr)}` : null);
  }, [storeId, period]);
  useEffect(() => { void loadCompare(); }, [loadCompare]);

  // ★B6-12: 出勤実績＝attendance の店×期間（RLS はキャスト詳細 attDays と同じ表）。指名（店合計）は get_cast_sales の締めた日の行の合計（★便 6 決め 1・2）
  const loadCastStats = useCallback(async () => {
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    // ★門 17（484・9-3）: 出勤実績＝給与と同じ数え方（attendedDatesOf）。前＝勤怠の記録（出勤・同伴・遅刻）の行の数
    const att = await loadAttendedDatesByCast(createClient(), { storeId, month: period }).then((m) => ({ data: m, error: null as string | null }), (e: unknown) => ({ data: null, error: e instanceof Error ? e.message : String(e) }));
    setAttStat(att.data ? attendedStatOf(att.data) : null);
    setStatErr(att.error ? `出勤の読み込みに失敗: ${errJaDict(att.error)}` : null); // ★食い違い 308
  }, [storeId, period]);
  useEffect(() => { void loadCastStats(); }, [loadCastStats]);

  // E8-6 #2: 3ヶ月/6ヶ月モード＝表示月を末尾とする月別合計（daily_reports の範囲 select 1本を月で束ねる）。
  const loadTrend = useCallback(async () => {
    if (trendMode !== "3m" && trendMode !== "6m") { setTrendMonths([]); return; }
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    const n = trendMode === "3m" ? 3 : 6;
    const from = addMonths(period, -(n - 1));
    const { data } = await supabase.from("daily_reports")
      .select("biz_date, cash, card_gross, uri, other").eq("store_id", storeId)
      .gte("biz_date", `${from}-01`).lte("biz_date", lastDayOf(period)).order("biz_date");
    const byMonth = new Map<string, { sales: number; days: number }>();
    for (let i = 0; i < n; i++) byMonth.set(addMonths(period, -(n - 1) + i), { sales: 0, days: 0 });
    for (const r of (data ?? []) as { biz_date: string; cash: number; card_gross: number; uri: number; other: number }[]) {
      const m = r.biz_date.slice(0, 7);
      const a = byMonth.get(m);
      if (a) { a.sales += salesOf(r); a.days += 1; }
    }
    setTrendMonths([...byMonth.entries()].map(([month, a]) => ({ month, ...a })));
  }, [trendMode, storeId, period]);
  useEffect(() => { void loadTrend(); }, [loadTrend]);

  // E8-6 #12: 顧客ビューを開いたときだけ取得（/customers と同じ RPC・p_include_dormant は明示 true）。
  const loadCustSummary = useCallback(async () => {
    if (view !== "customers" || !storeId) return;
    const supabase = createClient();
    setCustSummaryErr(null);
    const { data, error } = await supabase.rpc("customer_list_summary", {
      p_store_id: storeId, p_include_dormant: true,
    });
    if (error) { setCustSummaryErr(`読み込みに失敗: ${errJaDict(error.message)}`); setCustSummary([]); return; }
    setCustSummary((data ?? []) as CustSummaryRow[]);
  }, [view, storeId]);
  useEffect(() => { void loadCustSummary(); }, [loadCustSummary]);

  // ── E8-6 後半: T4 集計3本＋目標の取得 ──
  //   窓＝表示月（≤31日で RPC の 92日ガード内）。コホートは表示月を末尾に 6ヶ月。
  //   scope: 全店合算（owner・null）か選択店。エラーは日本語1本にまとめて3区画共通で表示。
  const t4ErrJa = (msg: string | undefined) => {
    if (!msg) return "不明なエラー";
    if (msg.includes("bad range")) return "期間の指定が不正です";
    if (msg.includes("bad period")) return "対象月の指定が不正です";
    if (msg.includes("bad store settings")) return "店舗の営業日設定が不正です（管理者にご確認ください）";
    if (msg.includes("forbidden")) return "権限がありません";
    return msg;
  };
  const loadT4 = useCallback(async () => {
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    setT4Err(null);
    const scope = allStores && isOwner ? null : storeId;
    const [h, cRes, coRes, tg] = await Promise.all([
      (() => { const r = analyticsHourlyRpcOf(mig0319On(), scope, `${period}-01`, lastDayOf(period)); return supabase.rpc(r.fn, r.args); })(), // ★門 17（288）
      (() => { const r = analyticsCategoryRpcOf(mig0319On(), scope, `${period}-01`, lastDayOf(period)); return supabase.rpc(r.fn, r.args); })(), // ★門 17（288）
      supabase.rpc("store_cohort_aggregate", {
        p_store_id: scope, p_from_month: addMonths(period, -5), p_months: 6,
      }),
      supabase.from("store_sales_targets").select("sales_target")
        .eq("store_id", storeId).eq("period", period).maybeSingle(),
    ]);
    if (h.error || cRes.error || coRes.error) {
      setT4Err(t4ErrJa(h.error?.message ?? cRes.error?.message ?? coRes.error?.message));
      setHourly([]); setCatRows([]); setCohort([]);
    } else {
      setHourly((h.data ?? []) as HourRow[]);
      setCatRows((cRes.data ?? []) as CatRow[]);
      setCohort((coRes.data ?? []) as CohortRow[]);
    }
    setTarget((tg.data?.sales_target as number | undefined) ?? null);
  }, [storeId, period, allStores, isOwner]);
  useEffect(() => { void loadT4(); }, [loadT4]);

  // E8-6 #3: 目標の保存/クリア（store_sales_target_set＝billing ゲート入り・null=削除）
  async function saveTarget(amount: number | null) {
    if (amount !== null && (!Number.isInteger(amount) || amount < 1)) { // ★食い違い 305: 0 円は保存しない（空で保存すると目標を外す）
      setTgtMsg("目標は 1 円以上の整数（円）で入力してください（空で保存すると目標を外します）");
      return;
    }
    setTgtBusy(true);
    setTgtMsg(null);
    const supabase = createClient();
    const { error } = await supabase.rpc("store_sales_target_set", {
      p_store_id: storeId, p_period: period, p_amount: amount,
    });
    setTgtBusy(false);
    if (error) {
      const m = error.message;
      setTgtMsg(isBillingLocked(m) ? BILLING_LOCKED_MSG
        : m.includes("bad amount") ? "目標は 0 以上で入力してください"
        : m.includes("bad period") ? "対象月の指定が不正です"
        : m.includes("forbidden") ? "権限がありません" : m);
      return;
    }
    setTgtOpen(false);
    await loadT4();
  }

  // 段P: ランキングの写真（写真ありの行だけ 1 リクエスト・失敗時は頭文字に落ちる）
  useEffect(() => {
    const supabase = createClient();
    let alive = true;
    void (async () => {
      const orgId = await resolveOrgId(supabase);
      if (!orgId) return;
      const m = await signCastPhotos(supabase, orgId, casts);
      if (alive) setPhotoUrls(m);
    })();
    return () => { alive = false; };
  }, [casts]);

  // section3: cast 選択時のみ取得（store/period は section1/2 と同じ state 駆動＝窓が常に一致）
  //   E8-6 #11: 出勤日数（attendance の PRESENT count）も同じタイミングで1クエリ。
  const loadCustRank = useCallback(async () => {
    if (!castSel) { setCustRank([]); setCustErr(null); setAttDays(null); setNoCust(null); return; }
    if (!storeId || !/^\d{4}-\d{2}$/.test(period)) return;
    const supabase = createClient();
    setCustErr(null);
    const win = analyticsNomWindowOf(period, stores.find((s) => s.id === storeId)?.cutoffHm ?? "06:00");
    const [{ data, error }, att, nomR] = await Promise.all([
      supabase.rpc("get_cast_customer_ranking", { p_store_id: storeId, p_period: period, p_cast_id: castSel }),
      loadAttendedDatesByCast(supabase, { storeId, month: period, castId: castSel }).catch(() => null), // ★門 17（484）: 給与と同じ数え方
      // ★門 18a の足し（D）: 客なし指名を直に数える材料（その人の指名・会計済み・窓の中）
      supabase.from("check_nominations").select("check_id, checks!inner(customer_id, nom_type, status, started_at, store_id)").eq("cast_id", castSel)
        .eq("checks.store_id", storeId).eq("checks.status", "closed").gte("checks.started_at", win.from).lt("checks.started_at", win.to).limit(5000),
    ]);
    {
      const noms = (nomR.error ? null : (nomR.data ?? [])) as unknown as NomRow[] | null;
      const nocIds = noms ? [...new Set(noms.filter((r) => r.checks && !r.checks.customer_id).map((r) => r.check_id))] : [];
      const ccR = nocIds.length ? await supabase.from("check_customers").select("check_id").in("check_id", nocIds) : { data: [], error: null };
      setNoCust(noms && !ccR.error ? noCustNomCountOf(noms, new Set(((ccR.data ?? []) as { check_id: string }[]).map((x) => x.check_id))) : null);
    }
    if (error) { setCustErr(`読み込みに失敗: ${errJaDict(error.message)}`); setCustRank([]); }
    else setCustRank((data ?? []) as CustRankRow[]);
    setAttDays(att ? (att.get(castSel)?.length ?? 0) : null); // ★門 17（484）
  }, [storeId, period, castSel, stores]);

  useEffect(() => { void loadCustRank(); }, [loadCustRank]);

  // cast select 候補 = 選択中 store の active cast のみ（他店 cast は出さない・渡すと 0行仕様）
  const castOptions = useMemo(
    () => casts.filter((c) => c.is_active && c.store_id === storeId)
      .sort((a, b) => a.name.localeCompare(b.name)),
    [casts, storeId],
  );

  // ★脱落明示: section2（同一 store/period）の該当 cast 総指名数 − 客リスト合計 = 客なし指名 N
  const selRankRow = ranking.find((r) => r.cast_id === castSel);
  const selTotalNom = selRankRow ? selRankRow.hon_count + selRankRow.jonai_count + selRankRow.dohan_count : 0;
  // ★門 18a の足し（D）: 引き算をやめ、お客様の居ない伝票の指名を直に数えた件数（noCust）で注を出す（読めない時は注を出さない）
  const noCustNote = noCustNomNoteOf(noCust, selTotalNom);

  // 売上貢献: 日次を cast 単位に月次合算 → sales 降順（同額は名前昇順で決定的に）
  // ★裁定346: 合算と並びは純関数 castSalesRankingOf（給与の collect と同じ sumCastSales）＝別計算を作らない
  // ★便 6 決め 2: 画面の表・上位・指名は締めた日の行だけ。CSV は前と同じ会計済みの全部の日（salesRankingAll）
  const closedSales = useMemo(() => closedOnlyOf(sales, new Set(daily.map((r) => r.biz_date))), [sales, daily]);
  const nomStore = nomSumOf(closedSales);
  const salesRanking = useMemo(() => castSalesRankingOf(closedSales, castName), [closedSales, castName]);
  const salesRankingAll = useMemo(() => castSalesRankingOf(sales, castName), [sales, castName]);
  // E8-6 #10: 構成%の分母＝按分売上の総和（同じ集計軸の中でだけ%を出す＝日報売上と混ぜない）
  const salesRankTotal = salesRanking.reduce((a, r) => a + r.sales, 0);
  // ★B6-12（9/11 改定）: 集中度（上位 3 名）＝上位 3 行の按分売上 ¥ 合計 ÷ salesRankTotal（小数 1 桁 %・丸め済み構成 % は足さない）。総和 0／行 0 は null（「—」）。
  const top3Share = top3ShareOf(salesRanking.map((r) => ({ amount: r.sales })), salesRankTotal);

  // ── 段A2 派生値（すべて daily の再形＝新規取得なし）──
  const sum = (rows: DailyRow[], f: (r: DailyRow) => number) => rows.reduce((a, r) => a + f(r), 0);
  const curSales = sum(daily, salesOf);
  const curSlips = sum(daily, (r) => r.slips ?? 0);
  // 「前月同期」＝前月の先頭から当月と同じ締め済み日数ぶん（営業日数を揃えて比べる）
  const prevSame = prevDaily.slice(0, daily.length);
  const per = (s: number, n: number) => (n > 0 ? Math.round(s / n) : 0);
  const laborRate = laborRatePct(labor.state, labor.gross, curSales); // ★B6-4: 純関数（final∧売上>0 のみ小数 1 桁 %）
  // 日別バー（締め済みの日だけ＝日報が無い日は棒を出さない）
  const peak = daily.reduce<DailyRow | null>((best, r) => (!best || salesOf(r) > salesOf(best) ? r : best), null);
  const avgPerDay = daily.length > 0 ? Math.round(curSales / daily.length) : 0;
  // 支払構成（既存列そのまま）。E8-6 #4: ドーナツ＋構成比%は同じ payMix の再形（色は E8-2 日報ドーナツと同順）
  const payMix = [
    { k: "現金", v: sum(daily, (r) => r.cash) },
    { k: "カード", v: sum(daily, (r) => r.card_gross) },
    { k: "売掛", v: sum(daily, (r) => r.uri) },
    { k: "その他", v: sum(daily, (r) => r.other) },
  ];
  const payTotal = payMix.reduce((a, x) => a + x.v, 0);
  // ★売上内訳: daily_reports が持つのは drink_sales だけ＝モックの4分類
  //   （セット・時間料金／指名料／ドリンク・ボトル／サービス料）は現スキーマから作れない。
  //   明細 kind 別の集計は新規集計になるので作らず、既存列で言える2分類に留める（下の注記で明示）。
  //   ★E8-6: 5分類の写像は lib/nox/analytics/category-map.ts に確定済み＝集計経路の提供後に結線する。
  const drinkSales = sum(daily, (r) => r.drink_sales ?? 0);
  const breakdown = [
    { k: "ドリンク・シャンパン", v: drinkSales }, // ★下書き 12/8（食い違い 304 案 A）: 前「ドリンク・ボトル」＝日報の drink_sales は kind drink／champ だけ（0173・ボトルは入らない）
    { k: "その他（セット・指名料・ボトル・サービス料 等）", v: Math.max(0, curSales - drinkSales) }, // ★下書き 12/8（食い違い 304）: ボトルはこちら側＝字に出す
  ];
  const cmp = (cur: number, prev: number) => (prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : null);
  // E8-6 #9: カード手数料（締め時レートのスナップショット合計）とネット見込み
  const cardGross = sum(daily, (r) => r.card_gross);
  const cardTax = sum(daily, (r) => r.card_tax ?? 0);
  // E8-6 #2: 前月重ねの日ペア（日番号で対応付け＝前月に同日が無ければ 0 扱いで並べる）
  const overlayMax = Math.max(1, ...daily.map(salesOf), ...prevDaily.map(salesOf));
  const trendMonthMax = Math.max(1, ...trendMonths.map((m) => m.sales));

  // ── E8-6 後半: T4 派生値（すべて取得済み rows の client 再形）──
  // #5: kind×fee_kind 生Σ → 5分類（写像は category-map 純関数＝E8-2 日報と同値・段53(7) で結線検証済み）
  const catSums = useMemo(() => {
    const lines: CategoryLine[] = (catRows ?? []).map((r) => ({ kind: r.kind, fee_kind: r.fee_kind, amount: Number(r.amount) }));
    return sumCategories(lines);
  }, [catRows]);
  // #8: 時間帯別売上（月内 Σ・JST 時計時刻）— 非ゼロ時間のみ・営業実態の範囲で並べる
  const cutHour = Number((stores.find((s) => s.id === storeId)?.cutoffHm ?? "06:00").slice(0, 2));
  const hourBars = useMemo(() => {
    const m = new Map<number, { sales: number; checks: number }>();
    for (const r of hourly ?? []) {
      const a = m.get(r.hour) ?? { sales: 0, checks: 0 };
      a.sales += Number(r.sales); a.checks += r.check_count;
      m.set(r.hour, a);
    }
    // ★便 6: 営業日の順（締めの時刻より前の時は 24 を足す＝25時）
    return [...m.entries()].map(([hour, a]) => ({ hour: hour < cutHour ? hour + 24 : hour, ...a })).sort((x, y) => x.hour - y.hour);
  }, [hourly, cutHour]);
  const hourMax = Math.max(1, ...hourBars.map((h) => h.sales));
  // #7: 曜日×時間帯ヒートマップ（dow は RPC が biz_date から算出済み・0=日）
  const heat = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of hourly ?? []) {
      const k = `${r.dow}-${r.hour}`;
      m.set(k, (m.get(k) ?? 0) + Number(r.sales));
    }
    return m;
  }, [hourly]);
  const heatMax = Math.max(1, ...heat.values());
  // 平均滞在（月）＝closed_at を持つ伝票の (closed−started) 分和 ÷ 件数（RPC の stay 列）
  const staySum = (hourly ?? []).reduce((a, r) => a + Number(r.stay_min_sum), 0);
  const stayCnt = (hourly ?? []).reduce((a, r) => a + r.stay_count, 0);
  const avgStay = stayCnt > 0 ? Math.round(staySum / stayCnt) : null;
  // #13: コホート表（行=初来店月・列=offset 0..5・%は offset0 が分母）
  const cohortTable = useMemo(() => {
    const months = [...new Set((cohort ?? []).map((r) => r.cohort_month))].sort();
    return months.map((m) => {
      const cells = Array.from({ length: 6 }, (_, o) => (cohort ?? []).find((r) => r.cohort_month === m && r.month_offset === o)?.customer_count ?? 0);
      return { month: m, cells, base: cells[0] };
    });
  }, [cohort]);
  // #3: 目標進捗（分母=目標・分子=締め済み売上 curSales＝KPI 1枚目と同材料）
  const targetPct = target && target > 0 ? Math.round((curSales / target) * 1000) / 10 : null;
  // ★B6-11: 差分行（前月比（月全体）・前年同月比）。当月側も「その月のデータなし」は null（daily_reports 0 行）で「—」。色は var(--sub)（裁定120 Neutral・.warn は使わない）。
  const curSnap: KpiSnap = {
    sales: daily.length ? curSales : null, slips: daily.length ? curSlips : null,
    per: daily.length ? per(curSales, curSlips) : null, laborRate, targetPct,
  };
  const diffRow = (key: keyof KpiSnap, kind: DiffKind) => (
    <span style={{ display: "block" }}>
      前月比（月全体） {fmtDiff(diffOf(curSnap[key], cmpPrev[key], kind), kind)}　前年同月比 {fmtDiff(diffOf(curSnap[key], cmpYear[key], kind), kind)}
    </span>
  );

  // E8-6 #15: CSV 出力（表示中データの再形のみ・金額の再計算をしない）
  function exportMonthlyCsv() {
    downloadCsv(`nox_report_${period}.csv`, [
      ["営業日", "曜日", "売上", "現金", "カードグロス", "カード手数料", "売掛", "その他", "ドリンク", "組数", "客数"],
      ...daily.map((r) => [r.biz_date, DOW[dowOf(r.biz_date)], salesOf(r), r.cash, r.card_gross, r.card_tax ?? 0, r.uri, r.other, r.drink_sales ?? 0, r.slips ?? 0, r.guests ?? 0]),
    ]);
  }
  function exportRankingCsv() {
    const salesRankTotal = salesRankingAll.reduce((a, r) => a + r.sales, 0);
    downloadCsv(`nox_ranking_${period}.csv`, [
      ["順位", "名前", "売上（按分）", "構成%", "本指名", "場内", "同伴", "報酬率%"],
      ...salesRankingAll.map((r, i) => [
        i + 1, r.name, r.sales,
        salesRankTotal > 0 ? (Math.round((r.sales / salesRankTotal) * 1000) / 10).toFixed(1) : "",
        r.hon, r.jonai, r.dohan,
        castLaborRatePct(labor.state, castGross, r.castId, r.sales)?.toFixed(1) ?? "", // ★B6-4: 純関数（同条件・null は空欄）
      ]),
    ]);
  }

  // E8-6 #11: キャスト詳細4スタット（選択 cast・出せる2つ＝按分客単価/出勤・残り2つは集計経路待ち）
  const selSalesRow = salesRanking.find((r) => r.castId === castSel);
  const selNomCount = selSalesRow ? selSalesRow.hon + selSalesRow.jonai + selSalesRow.dohan : 0;

  // E8-6 #12: 顧客の 4 分類（重なりなし・churn は RPC の churn_tier をそのまま）。★便 6: 顧客一覧の「新規」（最終来店が何日前でも）とは分け方が違う＝画面の注
  const segs = useMemo(() => {
    const rows = custSummary ?? [];
    const isNew = (r: CustSummaryRow) => r.visits <= 1 && r.churn_tier === "none";
    return [
      { k: "新規（来店1回以下）", rows: rows.filter(isNew) },
      { k: "リピート", rows: rows.filter((r) => !isNew(r) && r.churn_tier === "none") },
      { k: "最終来店から30〜59日", rows: rows.filter((r) => r.churn_tier === "mid") },
      { k: "最終来店から60日以上", rows: rows.filter((r) => r.churn_tier === "high") },
    ];
  }, [custSummary]);

  // ★M-182（案 A）: 選んだキャストの詳細（4 つの数字・客の表・注記）＝右の欄（PC）と押した行の真下（タブレット・375）で同じものを出す
  const castDetail = (
    <div className="nox-ana-detail">
        {/* E8-6 #11: 選択キャストの4スタット（客単価=按分売上÷指名伝票数・出勤=attendance PRESENT。
            延長率・杯数は明細の時刻・行帰属の集計経路が要るため準備中（発明しない）。 */}
        {castSel && (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8, marginBottom: 12 }}>
            <div style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "8px 10px" }}>
              <div style={{ fontSize: 14, color: "var(--sub)" }}>客単価（按分）</div>
              <div className="num" style={{ fontSize: 17, fontWeight: 700 }}>
                {selSalesRow && selNomCount > 0 ? yen(Math.round(selSalesRow.sales / selNomCount)) : "—"}
              </div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)" }}>按分売上 ÷ 指名伝票数</div>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "8px 10px" }}>
              <div style={{ fontSize: 14, color: "var(--sub)" }}>出勤</div>
              <div className="num" style={{ fontSize: 17, fontWeight: 700 }}>{attDays === null ? "—" : `${attDays}日`}</div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)" }}>出勤・同伴・遅刻の日数</div>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "8px 10px" }}>
              <div style={{ fontSize: 14, color: "var(--sub)" }}>延長率</div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)", marginTop: 4 }}>{COMING}</div>
            </div>
            <div style={{ border: "1px solid var(--line)", borderRadius: 9, padding: "8px 10px" }}>
              <div style={{ fontSize: 14, color: "var(--sub)" }}>ドリンク杯数</div>
              <div style={{ fontSize: 14, color: "var(--v2-muted)", marginTop: 4 }}>{COMING}</div>
            </div>
          </div>
        )}
        {custErr && <Message kind="error">{custErr}</Message>}
        {!castSel && <p style={noneP}>キャストを選択すると、その月に指名した客の一覧（回数順）を表示します。</p>}
        {castSel && !custErr && custRank.length === 0 && (
          <p style={noneP}>該当なし（この月に客に紐付いた指名がありません）</p>
        )}
        {castSel && custRank.length > 0 && (
          <div className="nox-tablewrap plain">{/* ★M1 第 2 レーン（裁定251・2026-09-18）: 横スクロール容器 */}
          <table className="nox-table">
            <thead>
              <tr>
                <th>客名</th>
                <th className="num">本指名</th>
                <th className="num">場内</th>
                <th className="num">同伴</th>
                <th className="num">合計</th>
              </tr>
            </thead>
            <tbody>
              {custRank.map((r) => (
                <tr key={r.customer_id}>
                  <td>{r.customer_name}</td>
                  <td className="num">{r.hon_count}</td>
                  <td className="num">{r.jonai_count}</td>
                  <td className="num">{r.dohan_count}</td>
                  <td className="num" style={{ color: "var(--champ)", fontWeight: 700 }}>{r.total_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        {castSel && !custErr && (
          noCustNote && <p style={{ fontSize: 14, color: (noCust ?? 0) > 0 ? "var(--gold2)" : "var(--sub)", margin: "8px 0 0" }} data-no-cust-nom={noCust ?? ""}>{noCustNote}</p>
        )}
    </div>
  );
  const castRows = sortCastRows(filterCastRows(castTableRowsOf(castOptions, salesRanking, labor.state, castGross), castQ), castSort.key, castSort.dir);
  if (!storeId) return (/* ★食い違い 308: 見られる店が 1 つも無い＝どの読みも始まらない（「読み込み中…」のまま止めない） */
    <div className="nox-mv1 nox-mv1-sm">
      <PageHead helpBtn title="売上・店舗分析"
        />
      <p style={noneP} data-analytics-nostore="1">見られる店がありません。</p>
    </div>
  );
  const [yy, mm] = period.split("-").map(Number);
  const md = (ymd: string) => `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8))}`;
  const pctOf = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 1000) / 10 : null);
  // ★便 6（見本の「比較対象」）: 前月の最初の N 営業日・前月の月全体・前年同月（決め 4＝途中の月は最初の N 営業日どうし・終わった月は月全体）
  const curGuests = sum(daily, (r) => r.guests ?? 0);
  const finished = period < thisMonth;
  const prevYear = finished ? prevYearDaily : prevYearDaily.slice(0, daily.length);
  const cmpOpts: { l: string; rows: DailyRow[]; note?: string }[] = [
    { l: `前月の最初の${daily.length}営業日`, rows: prevSame },
    { l: "前月全体", rows: prevDaily, note: finished ? undefined : "今月は途中です" },
    { l: finished ? "前年同月全体" : `前年同月の最初の${daily.length}営業日`, rows: prevYear },
  ];
  const cmpSel = cmpOpts[cmpKind];
  const cmpSales = sum(cmpSel.rows, salesOf), cmpSlips = sum(cmpSel.rows, (r) => r.slips ?? 0);
  const cmpDiff = curSales - cmpSales, cmpPct = cmp(curSales, cmpSales);
  const noDaily = <p className="rp-note">{monthErr ? "締め済み日報を読み込めませんでした。" : "この月の締め済み日報がありません。"}</p>;
  const noChecks = <p className="rp-note">この月の締めた日に、会計済みの伝票がありません。</p>;
  const allMark = allStores && isOwner ? "・全店舗" : "";
  // 推移の棒（日別／累計）
  let acc0 = 0;
  const bars = daily.map((r) => { const v = salesOf(r); acc0 += v; return { d: r.biz_date, v, cum: acc0, slips: r.slips ?? 0 }; });
  const barTop = Math.max(1, ...bars.map((b) => (cumOn ? b.cum : b.v)));
  const pickIx = bars.findIndex((b) => b.d === pickDay);
  const picked = bars[pickIx >= 0 ? pickIx : cumOn ? bars.length - 1 : bars.findIndex((b) => b.d === peak?.biz_date)] ?? null;
  const pickAt = picked ? bars.indexOf(picked) : -1;
  const man = (n: number) => String(Math.round(n / 1000) / 10);
  // ★便 6 の直し（相談役 12/23 午後の 4）: 棒の上の数をどの棒にも出すのは、数どうしが重ならない時だけ＝6 日まで、または 11 日まで（1,000 万円未満・箱が 400px 以下の時は CSS で押した日だけ）
  const allNums = bars.length <= 6 || (bars.length <= 11 && barTop < 10_000_000);
  const unclosedNote = unclosedNoteOf(unclosed), reopenedNote = reopenedNoteOf(daily, "ana"); // ★12/24: 解除中の日
  const monthLbl = (ym: string) => `${Number(ym.slice(5, 7))}月`;
  const prevM = prevPeriodOf(period);
  const cohPrev = cohortTable.find((r) => r.month === prevM), cohCur = cohortTable.find((r) => r.month === period);
  const sortKeys = [["sales", "売上順"], ["hon", "本指名順"], ["jonai", "場内指名順"], ["dohan", "同伴順"]] as const;
  const sortTh = (key: CastSortKey, label: string, cls: string) => (
    <th className={cls} aria-sort={castSort.key === key ? (castSort.dir === "asc" ? "ascending" : "descending") : "none"}><button type="button" className="nox-sortbtn" data-cast-sort={key} onClick={() => setCastSort((cs) => ({ key, dir: cs.key === key && cs.dir === "desc" ? "asc" : "desc" }))}>{label}{castSort.key === key ? (castSort.dir === "desc" ? " ▼" : " ▲") : ""}</button></th>
  );
  return (
    <div className="nox-mv1 nox-mv1-sm">
      {/* 段0R 第2陣: モック .head を新シェルの nox-hero へ（/master・/home・/casts と同基準） */}
      {/* ★裁定160（v2.1 A1）: lead をモック逐語へ（器のある語のみ） */}
      <PageHead helpBtn title="売上・店舗分析"
        />
      <RpSwitch cur="ana" tabs={["day", "month", ...(arTabOn ? (["ar"] as const) : []), "ana"]} />{/* ★便 6 の直し（相談役 12/23 昼の 1）: 日報の画面と同じ並び（日報・月報・売掛・分析） */}
      {/* ★便 6（見本 v4 S2/参考_便6_1222/NOX-sales.html）: 題 → 頭の箱 3 つ → 5 つの数 → 4 つのタブ → 集計方法 */}
      <div className="nox-rp" data-rp="ana">
      <div className="rp-head">
        <h2>{yy}年{mm}月</h2>
        <small>締め済み {daily.length}日分</small>
        <span className="pick">
          {([["today", "今月"], ["prev", "先月"]] as const).map(([k, label]) => {
            const target = k === "today" ? thisMonth : prevPeriodOf(thisMonth);
            return (
              <button key={k} type="button" className="rp-btn" aria-pressed={period === target} onClick={() => { setPeriod(target); setCastSel(""); }}>
                {label}
              </button>
            );
          })}
        <PeriodSelect value={period} onChange={setPeriod} ariaLabel="対象月" />{/* ★X-13-28（便 P168）: 月の選択は共通 select */}
        {stores.length > 1 && (
          <select
            value={storeId}
            onChange={(e) => { setStoreId(e.target.value); setCastSel(""); }}  // 店切替で cast 選択リセット
            aria-label="店舗"
            className="nox-input"
            style={{ width: "auto" }}
          >
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        </span>
      </div>
        {/* E8-6 #17: 全店合算（owner のみ・時間帯/カテゴリ/リテンションの3区画にのみ効く） */}
        {isOwner && stores.length > 1 && (
          <label style={{ fontSize: 14, color: "var(--rp-note)", display: "flex", alignItems: "center", gap: 8, minHeight: 44 }}>
            <input type="checkbox" checked={allStores} onChange={(e) => setAllStores(e.target.checked)} />
            {/* ★DP2-② 裁定（2026-08-21）: 見出し3語の製品文言化に合わせて語彙を揃えた
                （旧「リテンション」がこの行にだけ残り画面内で食い違っていた）。 */}
            全店舗で集計（時間帯別・カテゴリ別・商品売上・注目ポイントの売上と指名料・再来店）{/* ★食い違い 305: カテゴリの結果から作る 2 つの節も全店になる */}
          </label>
        )}

      {err && <Message kind="error">{err}</Message>}
      {monthErr && <Message kind="error">{monthErr}</Message>}{/* ★食い違い 308 */}
      {cmpErr && <Message kind="error">{cmpErr}</Message>}
      {statErr && <Message kind="error">{statErr}</Message>}

      {/* 頭の箱 3 つ＝今月の売上・比べる相手・月間目標（すべて締め済み daily_reports の再形） */}
      <section className="rp-hero" style={{ marginTop: 14 }} data-rp-hero="1">
        <div>{period === thisMonth ? "今月" : `${mm}月`}の売上<span className="big num">{yen(curSales)}</span>
          <small>{daily.length > 0 ? `${md(daily[0].biz_date)}〜${md(daily[daily.length - 1].biz_date)}　` : ""}会計確定額</small>
        </div>
        <div>
          <select className="nox-input rp-sel" aria-label="比べる相手" value={cmpKind} onChange={(e) => setCmpKind(Number(e.target.value))} data-cmp-kind={cmpKind}>
            {cmpOpts.map((o, i) => <option key={i} value={i}>{o.l}</option>)}
          </select>
          {cmpSel.rows.length === 0 ? <div className="sp"><b>—</b><small>比べる月の日報がありません</small></div> : (<>
            <div className="sp" aria-live="polite"><b className="num">{cmpDiff > 0 ? "+" : cmpDiff < 0 ? "−" : "±"}{yen(Math.abs(cmpDiff))}</b><b className="num" style={{ fontSize: 16 }}>{cmpPct === null ? "—" : `${cmpPct > 0 ? "+" : ""}${cmpPct}%`}</b></div>
            <small className="num">{yen(cmpSales)}・{cmpSlips}組・組単価 {yen(per(cmpSales, cmpSlips))}{cmpSel.note ? `（${cmpSel.note}）` : ""}</small>
          </>)}
        </div>
        {/* E8-6 #3: 月間目標の進捗（分子は同じ締め済み売上・目標は選択店単位） */}
        <div>
          <div className="sp" style={{ marginTop: 0 }}>月間目標の達成率<b className="num">{target === null || target <= 0 /* ★食い違い 305: 0 円は未設定と同じ（「null%」を出さない） */ ? "未設定" : `${targetPct}%`}</b></div>
          {target !== null && target > 0 && <div className="track"><i style={{ width: `${Math.min(100, targetPct ?? 0)}%` }} /></div>}
          <div className="sp">
            <small className="num">{target === null || target <= 0 ? "目標を設定すると進捗を表示" : `目標 ${yen(target)}・${curSales >= target ? "達成" : `あと ${yen(target - curSales)}`}`}</small>
            <button type="button" className="rp-btn"
              onClick={() => { setTgtInput(target === null || target <= 0 ? "" : String(target)); setTgtMsg(null); setTgtOpen(true); }}
            >設定</button>
          </div>
        </div>
      </section>
      <div className="rp-stats" data-rp-stats="ana">
        <div>平均日商<b className="num">{yen(avgPerDay)}</b></div>
        <div>組数<b className="num">{curSlips}組</b></div>
        <div>組単価<b className="num">{yen(per(curSales, curSlips))}</b></div>
        <div>来客数<b className="num">{curGuests}名</b></div>
        <div>客単価<b className="num">{yen(per(curSales, curGuests))}</b></div>
      </div>
      {unclosedNote && <p className="rp-warn" data-unclosed="ana">{unclosedNote}</p>}
      {reopenedNote && <p className="rp-warn" data-reopened="ana">{reopenedNote}</p>}

      {t4Err && <Message kind="error">{t4Err}</Message>}

      {/* ── E8-6 #1: 4ビュー切替 ── */}
      <nav className="rp-tabs" aria-label="分析の内容">
        {([["summary", "サマリー"], ["sales", "売上内訳"], ["casts", "キャスト"], ["customers", "顧客"]] as const).map(([k, label]) => (
          <button key={k} type="button" className="rp-btn" aria-pressed={view === k} data-ana-tab={k} onClick={() => setView(k)}>{label}</button>
        ))}
      </nav>

      {/* ══ タブ「サマリー」 ══ */}
      {view === "summary" && (
      <div className="rp-stack">
      <div className="rp-cols">
        <RpSec title="売上推移" k="trend" note={<span className="rp-btns">
          {([[false, "日別"], [true, "累計"]] as const).map(([k, label]) => <button key={label} type="button" className="rp-btn" aria-pressed={cumOn === k} onClick={() => { setCumOn(k); setPickDay(null); }}>{label}</button>)}
          {/* E8-6 #15: 月次レポート CSV（表示中の daily の再形のみ） */}
          {daily.length > 0 && <button type="button" className="rp-btn" onClick={exportMonthlyCsv}>CSV 出力</button>}
        </span>}>
          {daily.length === 0 ? noDaily : (<>
            <div className="rp-line"><small>単位　万円</small><small>最高日　{peak ? `${md(peak.biz_date)}　${yen(salesOf(peak))}` : "—"}</small></div>
            <div className={`rp-chart${bars.length > 11 ? " many" : bars.length > 6 ? " mid" : ""}`}>
              {bars.map((b, i) => {
                const v = cumOn ? b.cum : b.v, n = Number(b.d.slice(8)), on = i === pickAt, few = bars.length <= 11;
                return (
                  <button key={b.d} type="button" aria-label={`${md(b.d)}（${DOW[dowOf(b.d)]}） ${yen(v)}`} aria-pressed={on} title={`${md(b.d)}（${DOW[dowOf(b.d)]}）・${yen(b.v)}・${b.slips}組`} onClick={() => setPickDay(b.d)}>
                    <i style={{ height: `${(v / barTop) * 100}%` }} />
                    {(allNums || on) && <em className="num" style={{ bottom: `${(v / barTop) * 100}%` }}>{man(v)}</em>}
                    {(few || i === 0 || (n % 5 === 0 && i > 2)) && <small className="num">{n}</small>}
                  </button>
                );
              })}
            </div>
            {picked && (
              <div className="rp-daynav" aria-live="polite" data-ana-picked={picked.d}><div>{/* ★便 6 の直し（相談役 12/23 昼の 1）: ‹ 日付と数 › を 1 段に。入らない幅は数だけ 2 行目 */}
                <button type="button" className="rp-btn" aria-label="前の日" disabled={pickAt <= 0} onClick={() => setPickDay(bars[pickAt - 1].d)}>‹</button>
                <strong className="num">{md(picked.d)}（{DOW[dowOf(picked.d)]}）</strong>
                <span className="v num"><span>当日 {yen(picked.v)}・{picked.slips}組</span><span>累計 {yen(picked.cum)}</span></span>
                <button type="button" className="rp-btn" aria-label="次の日" disabled={pickAt >= bars.length - 1} onClick={() => setPickDay(bars[pickAt + 1].d)}>›</button>
              </div></div>
            )}
          </>)}
        </RpSec>
        {/* E8-6 #4: 決済構成（材料は payMix のまま） */}
        <RpSec title="決済構成" k="pay">
          {payTotal === 0 ? noDaily : payMix.slice(0, 2).map((x) => <RpMeter key={x.k} l={x.k} v={yen(x.v)} pct={pctOf(x.v, payTotal)} />)}
          <RpLine l="売掛（当月発生）" v={yen(payMix[2].v)} />
          <RpLine l="その他（当月発生）" v={yen(payMix[3].v)} />
          <RpLine l="売掛未回収（全期間）" v={yen(arOpen)} tone={arOpen > 0 ? "bad" : undefined} />
          <p className="rp-note">カードは手数料を引く前の額です。未回収残高は今月の売上に加算しません。</p>
        </RpSec>
      </div>
      <div className="rp-cols">
        <RpSec title="売上内訳" note="締め済み日報" k="breakdown">
          {daily.length === 0 ? noDaily : breakdown.map((x) => <RpMeter key={x.k} l={x.k} v={yen(x.v)} pct={pctOf(x.v, curSales)} />)}
          <div className="rp-pad"><button type="button" className="rp-btn" onClick={() => setView("sales")}>伝票明細を見る ›</button></div>
        </RpSec>
        <RpSec title="キャスト別売上" note="按分額 上位3名" k="top3">
          {salesRanking.length === 0 ? <p className="rp-note">締めた日の按分売上がありません。</p> : salesRanking.slice(0, 3).map((r) => <RpLine key={r.castId} l={`${r.rank}　${r.name}`} v={yen(r.sales)} />)}
          <div className="rp-pad"><button type="button" className="rp-btn" onClick={() => setView("casts")}>{salesRanking.length > 0 ? `全${salesRanking.length}名を見る ›` : "キャストを見る ›"}</button></div>
        </RpSec>
      </div>
      <RpFold title="前の月・前の年との比べ" k="compare">
        {/* ★B6-11: 前月（月全体）・前年同月（月全体）との差。人件費率は給与確定の月だけ */}
        {([["sales", "売上（締め済み）", yen(curSales), "amount"], ["slips", "組数", `${curSlips}組`, "count"], ["per", "組単価", yen(per(curSales, curSlips)), "amount"],
          ["laborRate", "人件費率（概算・給与確定の月だけ）", laborRate == null ? "—" : `${laborRate}%`, "rate"], ["targetPct", "月間目標の達成率", targetPct === null ? "—" : `${targetPct}%`, "rate"]] as const).map(([k, l, v, kind]) => (
          <RpLine key={k} l={l} v={v} sub={<>{diffRow(k, kind)}{k === "laborRate" && <span style={{ display: "block" }}>
            {/* ★下書き 12/8（食い違い 294）: 確定でも売上 ¥0 以下は率が「—」＝その訳を下の行に出す */}
            {labor.state === "final" ? (curSales > 0 ? `給与確定 ${yen(labor.gross)} ÷ 売上` : `給与確定 ${yen(labor.gross)} ÷ 売上（締め済みの売上が ¥0 のため出せません）`) : labor.state === "draft" ? "給与が未確定" : "給与データなし"}
          </span>}</>} />
        ))}
        <p className="rp-note">どちらも月全体との差です。月の途中は、今月が途中までの数になります。</p>
      </RpFold>
          {/* ★B4-4（DP-R 監査の欠落解消）: モック nox-analytics-dashboard の「注目ポイント」カード。
              ★自動インサイト生成（analytics #6）は**後送り裁定済み**＝文章を機械で書く部分は作らない。
                ここに出すのは**既に画面が計算している数字の言い換えだけ**（評価や推奨は書かない）。 */}
      <RpFold title={`注目ポイント${allStores && isOwner ? "（売上と指名料は全店舗）" : ""}`} k="points">{/* ★食い違い 305: しばらく来ていない人数は選んだ店のまま */}
            {catRows === null ? <Loading /> : catSums.total === 0 ? noChecks : (() => {
              const top = CATEGORY_ORDER
                .map((k) => [k, catSums.cats[k]] as const)
                .sort((x, y) => y[1] - x[1])[0];
              const pct = Math.round((top[1] / catSums.total) * 1000) / 10;
              const nom = catSums.nomFee.hon + catSums.nomFee.jonai + catSums.nomFee.dohan;
              const risk = segs.filter((g) => g.k.startsWith("最終来店から")).reduce((n, g) => n + g.rows.length, 0);
              return (
                <div className="rp-pad">
                  {/* ★便 M5b M-59: 768px 以下は「見出し（＋説明）」の下に値＝名前／金額（いちばん大きく）／構成比の 3 行。広い幅は横並びのまま（.nox-hlrow） */}
                  <div className="nox-listrow nox-hlrow" data-hl="top">
                    <span className="hd">いちばん大きい売上<small style={{ display: "block" }}>5分類のうち構成比が最大のもの</small></span>
                    <span className="val"><b className="nm">{CATEGORY_LABEL[top[0]]}</b><b className="num amt">{yen(top[1])}</b><span className="num pc">{pct}%</span></span>
                  </div>
                  <div className="nox-listrow nox-hlrow" data-hl="nom">
                    <span className="hd">指名料の合計<small style={{ display: "block" }}>本 {yen(catSums.nomFee.hon)} ／ 場内 {yen(catSums.nomFee.jonai)} ／ 同伴 {yen(catSums.nomFee.dohan)}</small></span>
                    <span className="val"><b className="num amt">{yen(nom)}</b></span>
                  </div>
                  <div className="nox-listrow nox-hlrow" data-hl="risk">
                    <span className="hd">しばらく来ていないお客様<small style={{ display: "block" }}>30日以上・60日以上の合計（顧客のタブに内訳）</small></span>
                    <span className="val"><b className={`num amt${custSummary !== null && risk > 0 ? " bad" : ""}`}>{custSummary === null ? "—" : `${risk}名`}</b>
                    <button type="button" className="rp-btn" onClick={() => setView("customers")}>顧客を見る</button></span>
                  </div>
                </div>
              );
            })()}
      </RpFold>
      </div>
      )}

      {/* ══ タブ「売上内訳」＝伝票明細・指名・カードと売掛・前の月と比べる・時間帯 ══ */}
      {view === "sales" && (
      <div className="rp-stack">
      <div className="rp-cols">
          {/* E8-6 #5（mig0096 結線）: kind×fee_kind 生Σ → category-map 純関数で5分類（E8-2 日報と同じ写像）。
              ★材料は明細（サービス料・丸め前）＝日報売上（丸め後・サ料込）とは一致しない＝注記で明示。 */}
          <RpSec title={`伝票明細の構成${allMark}`} note={catRows !== null && catSums.total > 0 ? `合計 ${yen(catSums.total)}` : undefined} k="detail">
            {catRows === null ? <Loading /> : catSums.total === 0 ? noChecks : (() => {
              const tc = twoClassOf(catSums), pt = productTimeOf(catSums);
              return (<>
                {CATEGORY_ORDER.map((k) => <RpMeter key={k} l={CATEGORY_LABEL[k]} v={yen(catSums.cats[k])} pct={pctOf(catSums.cats[k], catSums.total) ?? 0} />)}
                <div data-two-class="1">{/* ★便 P173（裁定391）: 売上内訳の 2 分類（レジの小計 2 行・日報の set_ext_nom／products と同じ境目） */}
                  <RpLine l="セット・延長・指名" v={yen(tc.upper)} />
                  <RpLine l="商品" v={yen(tc.products)} />
                </div>
                <RpLine l="商品売上（明細）" sub="ドリンク＋シャンパン＋ボトル" v={yen(pt.product)} />{/* ★B6-12 */}
                <RpLine l="時間料金（明細）" sub="セット・延長・VIP チャージ" v={yen(pt.time)} />
                <RpLine l="値引き" sub="5分類に入れていません" v={yen(catSums.discount)} />
                <p className="rp-note">締めた日の分です。会計済み伝票の明細の合計です（サービス料・丸め前）。締め済み日報の売上とは一致しません。{mig0210On() ? `${FIRST_VISIT_ALL_IN_NOTE}（サービス料・丸め前ではありません）。` : ""}</p>
              </>);
            })()}
          </RpSec>
          <div className="rp-stack">
          <RpSec title={`指名・その他の内訳${allMark}`} k="nomfee">
            {catRows === null ? <Loading /> : catSums.total === 0 ? noChecks : (<>
              <RpLine l="本指名料" v={yen(catSums.nomFee.hon)} />
              <RpLine l="場内指名料" v={yen(catSums.nomFee.jonai)} />
              <RpLine l="同伴料" v={yen(catSums.nomFee.dohan)} />
              <RpLine l="その他（差額）" v={yen(catSums.cats.other - catSums.nomFee.hon - catSums.nomFee.jonai - catSums.nomFee.dohan)} />
            </>)}
          </RpSec>
          {/* E8-6 #9: カード手数料（日報の凍結列）と売掛の発生/回収/残高（receivables/ar_collections 直読） */}
          <RpSec title="カード決済" k="card">
            <RpLine l="カード売上" v={yen(cardGross)} />
            <RpLine l="手数料" sub="各営業日の締めの時点の率" v={yen(cardTax)} />
            <RpLine l="入金見込み" v={yen(cardGross - cardTax)} />
          </RpSec>
          <RpSec title="売掛" k="ar">
            <RpLine l="当月発生" v={yen(sum(daily, (r) => r.uri))} />
            <RpLine l="当月回収" v={yen(arCollected)} />
            <RpLine l="未回収残高（全期間）" v={yen(arOpen)} tone={arOpen > 0 ? "bad" : undefined} />
            <p className="rp-note">残高は、給与から引いた分を除いた未回収の合計です。</p>
          </RpSec>
          </div>
      </div>
      {/* E8-6 #2: 前月比較／3ヶ月／6ヶ月（日別はサマリーの売上推移） */}
      <RpSec title="前の月と比べる" k="months" note={<span className="rp-btns">
        {([["overlay", "前月比較"], ["3m", "3ヶ月"], ["6m", "6ヶ月"]] as const).map(([k, label]) => (
          <button key={k} type="button" className="rp-btn" aria-pressed={trendMode === k} onClick={() => setTrendMode(k)}>{label}</button>
        ))}
      </span>}>
        {trendMode === "overlay" && (daily.length === 0 ? noDaily : (<>
              {/* 前月重ね＝日番号で対応付けた2本組の棒（当月=青・前月=灰）。高さは両月共通の最大値基準 */}
              <div className="rp-chart">
                {daily.map((r, i) => {
                  const d = Number(r.biz_date.slice(8));
                  const pv = prevDaily.find((p) => Number(p.biz_date.slice(8)) === d);
                  const v = salesOf(r), p = pv ? salesOf(pv) : 0;
                  return (
                    <span key={r.biz_date} title={`${d}日 当月 ${yen(v)} ／ 前月 ${pv ? yen(p) : "—"}`}>
                      <i className="old" style={{ height: `${(p / overlayMax) * 100}%`, right: "52%" }} /><i style={{ height: `${(v / overlayMax) * 100}%`, left: "52%" }} />
                      {(daily.length <= 11 || i === 0 || (d % 5 === 0 && i > 2)) && <small className="num">{d}</small>}
                    </span>
                  );
                })}
              </div>
              <p className="rp-note">青＝当月・グレー＝前月の同じ日付（前月に締めが無い日は棒なし）。</p>
        </>))}
        {(trendMode === "3m" || trendMode === "6m") && (
          trendMonths.every((m) => m.days === 0)
            ? <p className="rp-note">この期間の締め済み日報がありません。</p>
            : trendMonths.map((m) => <RpMeter key={m.month} l={<>{Number(m.month.slice(0, 4))}年{monthLbl(m.month)} <small>締め済み {m.days}日</small></>} v={yen(m.sales)} pct={null} bar={(m.sales / trendMonthMax) * 100} />)
        )}
      </RpSec>

      {/* E8-6 #8（mig0096 結線）: 時間帯別売上（JST 時計時刻・月内Σ・非ゼロ時間のみ） */}
      <RpSec title={`時間帯別売上${allMark}`} k="hourly">
        {hourly === null ? <Loading /> : hourBars.length === 0 ? noChecks : (<>
            <div className="rp-chart">
              {hourBars.map((h) => (
                <span key={h.hour} title={`${h.hour}時台・${yen(h.sales)}・${h.checks}組`}><i style={{ height: `${(h.sales / hourMax) * 100}%` }} /><small className="num">{h.hour}時</small></span>
              ))}
            </div>
            <p className="rp-note">締めた日の分です。開卓時刻ごとの卓合計です（サ料込・丸め後）。平均滞在 {avgStay === null ? "—" : `${avgStay}分`}（会計済み {stayCnt}組）。</p>
        </>)}
      </RpSec>

      {/* E8-6 #7（mig0096 結線）: 曜日×時間帯＝7×24 の 168 グリッド client 展開 */}
      <RpFold title={`曜日別・時間帯別の売上${allMark}`} k="heat">{/* ★DP2 T5（裁定 DP0-2）: 内部用語「ヒートマップ」を製品文言へ */}
        {hourly === null ? <Loading /> : heat.size === 0 ? noChecks : (<>
            <div className="rp-pad" style={{ overflowX: "auto" }}>
              <div style={{ display: "grid", gridTemplateColumns: "26px repeat(24, 22px)", gap: 2, alignItems: "center" }}>
                <span />
                {Array.from({ length: 24 }, (_, i) => i + cutHour).map((h) => (
                  <small key={h} className="num" style={{ textAlign: "center" }}>{h}</small>
                ))}
                {DOW.map((label, d) => (
                  <Fragment key={`r${d}`}>{/* ★#81: map 直下の Fragment に key（曜日行） */}
                    <small key={`l${d}`}>{label}</small>
                    {Array.from({ length: 24 }, (_, i) => i + cutHour).map((h) => {
                      const v = heat.get(`${d}-${h % 24}`) ?? 0;
                      const alpha = v > 0 ? 0.15 + 0.85 * (v / heatMax) : 0;
                      return (
                        <div key={`${d}-${h}`}
                          title={v > 0 ? `${label}曜 ${h}時台・${yen(v)}` : undefined}
                          style={{ width: 22, height: 22, borderRadius: 3,
                            background: v > 0 ? `rgba(76, 147, 255, ${alpha})` : "var(--card2)",
                            border: "1px solid var(--rp-line)" }} />
                      );
                    })}
                  </Fragment>
                ))}
              </div>
            </div>
            <p className="rp-note">濃いほど売上が大きい時間帯です（開卓時刻・曜日は営業日の曜日＝深夜帯は前営業日側）。</p>
        </>)}
      </RpFold>
      </div>
      )}

      {/* ══ タブ「キャスト」＝表 1 つ（★M-182: 行を押して主要客・見出しと上のボタンで並べ替え・検索欄で絞り込み） ══ */}
      {view === "casts" && (
      <div className="rp-stack">
      <section className="rp-sec" data-cast-a="1">
        <h2 data-rank-head="1">キャスト別売上<small>按分額・{castRows.length}名</small></h2>
        <div className="rp-pad" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          {sortKeys.map(([k, l]) => <button key={k} type="button" className="rp-btn" aria-pressed={castSort.key === k && castSort.dir === "desc"} data-cast-order={k} onClick={() => setCastSort({ key: k, dir: "desc" })}>{l}</button>)}
          <input type="search" value={castQ} onChange={(e) => setCastQ(e.target.value)} placeholder="キャストを絞り込む（名前）" aria-label="キャストを絞り込む" data-cast-filter="1"
            style={{ ...t.input, flex: "1 1 200px", minWidth: 0, minHeight: 44, fontSize: 16 }} />
          {/* E8-6 #15: ランキング CSV */}
          {salesRankingAll.length > 0 && <button type="button" className="csv rp-btn" onClick={exportRankingCsv}>CSV 出力</button>}
        </div>
        <div className="nox-ana-a">
          <div className="nox-ana-a-main" style={{ minWidth: 0 }}>
            <div className="nox-tablewrap plain">
            <table className="rp-table cast nox-ana-casttable" data-cast-table="1">
              <thead><tr>
                {sortTh("name", "キャスト", "")}{sortTh("sales", "売上", "num")}{sortTh("share", "構成比", "num share")}{sortTh("pay", "報酬", "num rp-pay")}{sortTh("rate", "報酬率", "num rp-pay")}{sortTh("hon", "本指名", "num")}{sortTh("jonai", "場内", "num")}{sortTh("dohan", "同伴", "num")}
              </tr></thead>
              <tbody>
                {castRows.map((r, i) => (
                  <Fragment key={r.castId}>
                    <tr className={castSel === r.castId ? "sel" : undefined} data-cast-row={r.castId} onClick={() => setCastSel(castSel === r.castId ? "" : r.castId)} style={{ cursor: "pointer" }} aria-selected={castSel === r.castId}>
                      <td><span className="rp-who"><span className="num" style={{ marginRight: 8 }}>{i + 1}</span><span className="rp-ava"><CastAvatar name={r.name} url={photoUrls.get(r.castId)} variant="flat" /></span><button type="button" className="rp-name" aria-expanded={castSel === r.castId}>{r.name}</button></span></td>
                      <td className="num">{yen(r.sales)}</td>
                      <td className="num share">{r.share === null ? "—" : `${r.share}%`}</td>
                      <td className="num rp-pay">{r.pay === null ? "—" : yen(r.pay)}</td>
                      <td className="num rp-pay">{r.rate === null ? "—" : `${r.rate}%`}</td>
                      <td className="num">{r.hon}</td>
                      <td className="num">{r.jonai}</td>
                      <td className="num">{r.dohan}</td>
                    </tr>
                    {castSel === r.castId && <tr className="nox-ana-inline" data-cast-inline="1"><td colSpan={8} style={{ whiteSpace: "normal", textAlign: "left" }}>
                      <p className="rp-note rp-payline" style={{ padding: "0 0 8px" }}>構成比 {r.share === null ? "—" : `${r.share}%`}・報酬 {r.pay === null ? "—" : yen(r.pay)}・報酬率 {r.rate === null ? "—" : `${r.rate}%`}</p>
                      {castDetail}</td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
            </div>
            {castRows.length === 0 && <p className="rp-note">{castQ ? "該当するキャストがいません。" : "在籍のキャストがいません。"}</p>}
            {salesSubtotal && <p className="rp-note" data-sales-due-note="casts">{SALES_DUE_NOTE}</p>}{/* ★287 */}
          </div>
          <aside className="nox-ana-side" data-cast-side="1">{castSel ? <>{castRows.filter((r) => r.castId === castSel).map((r) => <p key={r.castId} className="rp-note" style={{ padding: "0 0 8px" }}><b>{r.name}</b>　報酬 {r.pay === null ? "—" : yen(r.pay)}・報酬率 {r.rate === null ? "—" : `${r.rate}%`}</p>)}{castDetail}</> : <p style={noneP}>表の行を押すと、そのキャストがこの月に指名された客の一覧を表示します。</p>}</aside>
        </div>
        {unclosed !== null && unclosed.length > 0 && <p className="rp-note" data-cast-csv-note="1">CSV には、まだ締めていない日（{unclosed.length}日）の会計済みの分も入ります。</p>}
      </section>
      {/* ★B6-12 ★便 6 決め 1・2: 指名（店合計）＝締めた日のキャスト別の合計（前は get_store_nom_counts＝伝票の種別） */}
      <RpSec title="店の合計" note="締めた日の分" k="caststats">
        <RpLine l="指名（店合計）" sub="名簿の1人を1本" v={err ? "—" : `本${nomStore.hon}・場内${nomStore.jonai}・同伴${nomStore.dohan}`} />
        <RpLine l="集中度（上位 3 名）" sub="按分売上の構成 % 上位 3 名の合計" v={top3Share === null ? "—" : `${top3Share}%`} />
        <RpLine l="出勤実績" sub="出勤・同伴・遅刻の記録日数" v={attStat === null ? "—" : `${attStat.days}人日（${attStat.casts}名）`} />
      </RpSec>
      <RpFold title="キャスト別売上の数え方" k="casthow">
          {/* ★下書き 12/8（食い違い 290）: 前「※卓合計（サ料込・丸め後）を在席指名の重みで按分した金額ベース。」＝手数料の除外と等分の設定が抜けていた */}
          <p className="rp-note">※卓合計（サ料込・丸め後・お客様負担の手数料を除く）を在席指名の重みで按分した金額ベース（店の設定が「指名した全員で等分」なら本指名・場内の人で等分）。構成比は、締めた日の按分額の合計に対する割合です。</p>
          <p className="rp-note">{salesSubtotal ? SALES_AXIS_NOTE_SUBTOTAL_STORE /* ★287: 小計の店では「給与と同じ」と言わない */
            : "※売上は給与と同じ按分後の額（卓合計を在席指名の重みで按分）。キャストのマイページには他人の金額は出ません。"}</p>
          <p className="rp-note">見出しを押すと並べ替え（もう一度で逆順）。報酬＝確定した給与の総支給（未確定の月は「—」）・報酬率＝報酬 ÷ 売上（按分）。</p>
      </RpFold>
      </div>
      )}

      {/* ══ タブ「顧客」 ══ */}
      {view === "customers" && (
      <div className="rp-stack">
      <div className="rp-cols">
      <RpSec title="顧客台帳の内訳" k="segs">
        {custSummaryErr && <Message kind="error">{custSummaryErr}</Message>}
        {custSummary === null && !custSummaryErr && <Loading />}
        {custSummary !== null && !custSummaryErr && (<>
          {segs.map((s) => <RpLine key={s.k} l={s.k} sub={`累計 ${yen(s.rows.reduce((a, r) => a + (r.total_spend ?? 0), 0))}`} v={`${s.rows.length}人`} />)}
          {/* ★便 6（12/22 の顧客の箱 7）: 顧客一覧の「新規」とは分け方が違う（前の注「判定は顧客一覧と同じ」は違っていた） */}
          <p className="rp-note" data-seg-note="1">1人は1つの行だけに入ります。30日以上来ていない人は、来店1回でも下の2行に入れます。顧客一覧の「新規」は最終来店が何日前でも数えるため、人数が違います。個別の対応は <Link href="/customers" className="nox-link">顧客管理</Link> から。</p>
        </>)}
      </RpSec>
      {/* E8-6 #13（mig0096 結線）: 初来店月×経過月。初来店月は全履歴で確定（窓外に履歴のある客は新規に数えない＝段53(9) 実測） */}
      <RpSec title={`初回来店の翌月に再来店${allMark}`} k="cohort">
        {cohort === null ? <Loading /> : (<>
          <RpLine l={`${monthLbl(prevM)}初来店の${cohPrev?.base ?? 0}人`} sub={period === thisMonth ? `${monthLbl(period)}は途中です` : undefined} v={cohPrev && cohPrev.base > 0 ? `${cohPrev.cells[1]}人（${Math.round((cohPrev.cells[1] / cohPrev.base) * 100)}%）` : "—"} />
          <RpLine l={`${monthLbl(period)}初来店の${cohCur?.base ?? 0}人`} v={period >= thisMonth ? "翌月未到来" : "翌月の画面で出ます"} />
          <p className="rp-note">顧客が紐づいた会計済みの伝票だけが対象です。月報のリピート率は来客の数で出すため、この人数とは合いません。</p>
        </>)}
      </RpSec>
      </div>
      <RpFold title={`初来店の月ごとの再来店（直近6ヶ月${allMark}）`} k="cohort6">{/* ★DP2 T5（裁定 DP0-2）: 内部用語「リテンション」を製品文言へ */}
        {cohort === null && <Loading />}
        {cohort !== null && cohortTable.length === 0 && (
          <p className="rp-note">この期間に初来店した客がいません（顧客が紐付いた会計済み伝票が対象）。</p>
        )}
        {cohort !== null && cohortTable.length > 0 && (
          <>
            <div style={{ overflowX: "auto" }}>
              <table className="rp-table">
                <thead>
                  <tr>
                    <th>初来店月</th>
                    <th>人数</th>
                    {Array.from({ length: 5 }, (_, i) => <th key={i}>＋{i + 1}ヶ月</th>)}
                  </tr>
                </thead>
                <tbody>
                  {cohortTable.map((r) => (
                    <tr key={r.month}>
                      <td className="num">{r.month.replace("-", "/")}</td>
                      <td className="num">{r.base}人</td>
                      {r.cells.slice(1).map((v, i) => (
                        <td key={i} className="num">
                          {r.base > 0 && v > 0 ? `${v}人（${Math.round((v / r.base) * 100)}%）` : v > 0 ? `${v}人` : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="rp-note">各行＝その月に初来店した客の数と、n ヶ月後にも来店した人数（%は初来店人数比）。初来店月は全期間の履歴で判定します。</p>
          </>
        )}
      </RpFold>
      </div>
      )}

      {/* ★裁定161（v2.1 A7）: 集計の前提 */}
      <div style={{ marginTop: 16 }}>
      <RpFold title="集計方法・比較期間について" k="how">
        <p className="rp-note">売上・組数・来客数は、締め済みの営業日の会計確定額です。営業中の数は<Link href="/report" className="nox-link">日報</Link>で見られます。</p>
        <p className="rp-note">「前月の最初のN営業日」は、当月の締め済みの日数と同じ数だけ前の月の初めから取ります。前年同月は、月の途中は最初の同じ営業日数どうし、終わった月は月全体で比べます。</p>
        <p className="rp-note">組単価は売上÷組数、客単価は売上÷来客数です。日報の内訳はドリンク・シャンパンだけなので、それ以外（ボトル・フード等を含む）は「その他」にまとめています。指名とキャスト別売上は、締めた日の分だけです。</p>
      </RpFold>
      </div>
      </div>

      {/* E8-6 #3: 目標設定モーダル（store_sales_target_set・空欄で保存=クリア） */}
      {tgtOpen && (
        <Modal onClose={() => setTgtOpen(false)}>
          <h3 style={{ margin: "0 0 10px" }}>月間売上目標（{stores.find((s) => s.id === storeId)?.name ?? ""}・{period}）</h3>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <MoneyInput value={tgtInput} onChange={setTgtInput} placeholder="例 8,000,000" className="nox-input" width={180} ariaLabel="月間売上目標" />
            <button style={{ ...t.btnGold, padding: "8px 16px", opacity: tgtBusy ? 0.6 : 1 }} disabled={tgtBusy}
              onClick={() => void saveTarget(tgtInput.trim() === "" ? null : Number(tgtInput))}>
              {tgtInput.trim() === "" ? "クリア（目標なしに戻す）" : "保存"}
            </button>
            <button style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setTgtOpen(false)}>閉じる</button>
          </div>
          {tgtMsg && <Toast msg={tgtMsg} style={{ margin: "8px 0 0" }} />}
          <p style={{ fontSize: 14, color: "var(--v2-muted)", margin: "8px 0 0" }}>
            進捗の分子は締め済み日報の売上（KPI と同じ）。空欄で保存すると目標を外します。
          </p>
        </Modal>
      )}
    </div>
  );
}
