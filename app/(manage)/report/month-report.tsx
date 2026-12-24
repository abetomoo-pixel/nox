"use client";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { mig0213On, mig0214On } from "@/lib/nox/rules-0175/flag"; // ★0213／0214
import { dayAdjOfSource, loadDayAdjSource, staffDayAdjStoreOf } from "@/lib/nox/punch/day-adj-load"; // ★0213／0214 ★食い違い 274（4b）: staffDayAdjStoreOf
import AllStoresMonth from "@/components/nox/all-stores-month"; // ★0203

// A4 月報（裁定8 N1-b・裁定12）。会計 write RPC は叩かない・daily_report_aggregate 非改修。
// 取得＝売上系は daily_reports 直 SELECT（月内 biz_date 合算）・指名は get_cast_sales の締めた日の行（★便 6 決め 1・2）・
//   人件費は payslips.breakdown_json.pay.gross 合計（owner/mgr のみ・裁定④ draft は未確定）。
// 半期境界は営業日(biz_date) の日で統一：前期=1〜15 / 後期=16〜末（daily_reports と get_cast_sales の行を同じ日で分ける）。
// 役割別（裁定⑤）：人件費/人件費率は isManagerUp のみ（staff は payroll RLS でも 0行＝二重）。cast は layout で /mine へ（本タブに来ない）。
// 客単価＝売上/来客数（モック現物 sales/guests。相談役の「売上/組数」指示とは分母が異なるため報告で申告）。
import { bizDaysOfMonth, staffLaborOf, type StaffLaborContract } from "@/lib/nox/staff/labor"; // ★便 M6
import { attachStaffAllowances, type StaffAllowanceRow } from "@/lib/nox/staff/pay"; // ★0195: 名称つきの固定手当
import { staffHoursOf, type StaffPunch } from "@/lib/nox/staff/pay";
import { mig0197On } from "@/lib/nox/rules-0175/flag"; // ★#273
import { punchModeOf } from "@/lib/nox/shift/punch-mode"; // ★#273（裁定511-15）: 打刻しない店の判定
import { staffShiftMinutesByDateOf, staffStoreModeDaysOf, staffStoreModeShiftMemIdsOf, type StaffShiftRow } from "@/lib/nox/staff/store-mode-hours"; // ★#273: 給与の画面（スタッフの勤怠・報酬）と同じ関数
import { mig0192On, mig0194On, mig0195On, mig0200On } from "@/lib/nox/rules-0175/flag";
import { NOT_IN_PROFIT_MARK, monthExpenseRowsOf, type ExpenseRow, type StaffLaborPayment } from "@/lib/nox/staff/labor-payment"; // ★M-130（裁定471）: 経費一覧（支払い記録は利益に含めない）
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { staffListedMemsOf } from "@/lib/nox/staff/listed"; // ★#109: 給与の画面（スタッフの勤怠・報酬）と同じ関数で人を選ぶ
import * as t from "@/lib/nox/ui/theme";
import PeriodSelect from "@/components/nox/period-select"; // ★X-13-28（便 P168）
// ★B6-4（2026-09-11）: 人件費式は純関数 labor-cost（analytics-board と共用）。率は小数 1 桁 %（旧 Math.round(x*100) の整数 % から統一）
import { finalRunOf, laborCostOf, laborRatePct, type LaborRun, type LaborSlip } from "@/lib/nox/payroll/labor-cost";

import { RpFold, RpLine, RpSec } from "@/components/nox/report/rp"; // ★便 6（見本 v4）
import { closedOnlyOf, loadUnclosedDays, newRepeatSumOf, nomSumOf, reopenedNoteOf, repeatRateOf, unclosedNoteOf, yearBaseOf, type NewRepeatRow, type NewRepeatSum, type NomCounts } from "@/lib/nox/report/closed-days"; // ★便 6 決め 1〜4
import { mig0362On } from "@/lib/nox/rules-0175/flag"; // ★0362（当てるまで「—」）
import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { monthLastDayOf } from "@/lib/nox/month";
import { bizToday, cutoffHmOf } from "@/lib/nox/jst-today"; // ★食い違い 292
import { mig0201dOn } from "@/lib/nox/rules-0175/flag"; // ★0201d（裁定478）: 臨時営業の日の印
import { SALES_DUE_NOTE } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 小計の店だけ「請求額」の注（数は変えない）
import { DOW_JA } from "@/lib/nox/business-hours-special"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
type Store = { id: string; name: string; salesSubtotal?: boolean /* ★287: 売上の基準が小計の店だけ true（page が付ける） */ };
type DR = { biz_date: string; cash: number; card_gross: number; uri: number; other: number; slips: number; guests: number; dohan_checks: number; drink_sales: number; reopened_at?: string | null; reclosed_at?: string | null };
type Split = { sales: number; groups: number; guests: number; dohan: number; drink: number };
type Labor = { state: "final" | "draft" | "none"; gross: number };

const yen = (n: number) => "¥" + n.toLocaleString();
const empty = (): Split => ({ sales: 0, groups: 0, guests: 0, dohan: 0, drink: 0 });
const per = (s: Split) => (s.guests > 0 ? Math.round(s.sales / s.guests) : 0); // 客単価＝売上/来客数（モック準拠）
export default function MonthReport({ stores, defaultStoreId, isManagerUp, cutoff = "06:00" }: {
  stores: Store[]; defaultStoreId: string; isManagerUp: boolean;
  /** ★食い違い 292（裁定12 ②＝営業月）: 開いたときの月＝営業日の今日の月（日報の画面の店の締めの時刻） */
  cutoff?: string;
}) {
  const supabase = createClient();
  const [storeId, setStoreId] = useState(defaultStoreId || stores[0]?.id || "");
  const [period, setPeriod] = useState(() => bizToday(cutoff).slice(0, 7)); // ★食い違い 292: ブラウザの暦月 → 営業日の月（ホームと同じ）
  const [h1, setH1] = useState<Split>(empty());
  const [h2, setH2] = useState<Split>(empty());
  const [labor, setLabor] = useState<Labor>({ state: "none", gross: 0 });
  const [specialMarks, setSpecialMarks] = useState<string[]>([]); // ★0201d: 臨時営業・臨時休業の日の印（「11/15 臨時営業（土曜の料金）」）
  const [staffLabor, setStaffLabor] = useState<{ total: number; confirmed: boolean } | null>(null); // ★便 M6: スタッフ給与のコスト（見込み／確定）
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  // E8-2 #9: 日別売上推移（daily_reports の日次行＝取得済みデータの保持のみ）
  const [days, setDays] = useState<Array<{ d: string; sales: number }>>([]);
  // E8-2 #10: キャスト別売上 TOP5（get_cast_sales の月合算・owner/manager のみ）
  const [castTop, setCastTop] = useState<Array<{ name: string; sales: number }>>([]);
  const salesSubtotal = stores.find((s) => s.id === storeId)?.salesSubtotal === true; // ★287: 選んでいる店が小計の基準か（TOP5 の注の出し分けだけ・数は変えない）
  // E8-2 #11: KPI 追加材料（売掛残高・前年同月売上）
  const [arBalance, setArBalance] = useState(0);
  const [yearBase, setYearBase] = useState<{ sales: number; days: number } | null>(null); // ★便 6 決め 4: 途中の月は前年の最初の N 営業日
  const [finished, setFinished] = useState(false);
  // ★便 6 決め 1・2: 指名＝get_cast_sales の締めた日の行だけ（通期・前期・後期）。スタッフは関数が断る＝null＝「—」
  const [noms, setNoms] = useState<NomCounts | null>(null);
  const [noms1, setNoms1] = useState<NomCounts | null>(null);
  const [noms2, setNoms2] = useState<NomCounts | null>(null);
  const [unclosed, setUnclosed] = useState<string[] | null>(null);
  const [reopenedNote, setReopenedNote] = useState<string | null>(null); // ★12/24: 解除中の日
  const [newRepeat, setNewRepeat] = useState<NewRepeatRow[] | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]); // ★M-130（裁定471・MIG_0200 配下）: 月報の経費一覧
  const [payDay, setPayDay] = useState<number | null>(null); // ★0164（便 W5-2b・裁定334）: 見出しに「締め 月末・支払日 翌月 N 日」（表示のみ・集計は不変）

  const load = useCallback(async () => {
    if (!storeId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return;
    setLoading(true); setMsg(null);
    const { data: st } = await supabase.from("stores").select("pay_day, settings_json").eq("id", storeId).maybeSingle(); setPayDay(typeof st?.pay_day === "number" ? st.pay_day : null); // ★0164
    const storeCutoff = cutoffHmOf(st?.settings_json); // ★便 6: 選んだ店の締めの時刻（締めていない日の数え方）
    // 月境界（period_bounds・営業月）
    const { data: pb, error: ePb } = await supabase.rpc("period_bounds", { p_period: period });
    const pbr = (pb as Array<{ period_start: string; period_end: string }> | null)?.[0];
    if (ePb || !pbr) { setMsg("期間の解決に失敗しました"); setLoading(false); return; }
    const start = pbr.period_start, end = pbr.period_end;         // YYYY-MM-01 / YYYY-MM-末

    // 売上系＝daily_reports 直 SELECT → biz_date の日で前期/後期へ振り分け合算
    const { data: drs } = await supabase.from("daily_reports")
      .select("biz_date, cash, card_gross, uri, other, slips, guests, dohan_checks, drink_sales, reopened_at, reclosed_at")
      .eq("store_id", storeId).gte("biz_date", start).lte("biz_date", end);
    setReopenedNote(reopenedNoteOf((drs ?? []) as DR[], "month"));
    const s1 = empty(), s2 = empty();
    for (const r of (drs ?? []) as DR[]) {
      const s = Number(r.biz_date.slice(8, 10)) <= 15 ? s1 : s2;
      s.sales += r.cash + r.card_gross + r.uri + r.other; // 裁定③E5 踏襲
      s.groups += r.slips; s.guests += r.guests; s.dohan += r.dohan_checks; s.drink += r.drink_sales;
    }
    // E8-2 #9: 日別売上（同じ drs の再形＝新規取得なし・biz_date 昇順）
    setDays(((drs ?? []) as DR[])
      .map((r) => ({ d: r.biz_date, sales: r.cash + r.card_gross + r.uri + r.other }))
      .sort((a, b) => a.d.localeCompare(b.d)));
    // ★便 6 決め 2: 会計済みの伝票があるのに日報の無い日
    const closedDays = new Set(((drs ?? []) as DR[]).map((r) => r.biz_date));
    const today = bizToday(storeCutoff);
    setUnclosed(await loadUnclosedDays(supabase, { storeId, cutoff: storeCutoff, from: start, to: end, today, closed: closedDays }));
    // ★0362（当てるまで呼ばない）: 新規客・リピート客
    if (mig0362On()) {
      const { data: nrR, error: eNr } = await supabase.rpc("month_report_new_repeat", { p_store_id: storeId, p_period: period });
      setNewRepeat(eNr ? null : ((nrR ?? []) as NewRepeatRow[]));
    } else setNewRepeat(null);
    // E8-2 #10: キャスト別売上 TOP5（get_cast_sales を月範囲で1回・名前は casts へ1回）★便 6 決め 2: 締めた日の行だけ
    setNoms(null); setNoms1(null); setNoms2(null);
    if (isManagerUp) {
      const { data: csAll, error: eCs } = await supabase.rpc("get_cast_sales", { p_store_id: storeId, p_from: start, p_to: end });
      const cs = closedOnlyOf((csAll ?? []) as (NomCounts & { cast_id: string; biz_date: string; sales: number })[], closedDays);
      if (!eCs) { setNoms(nomSumOf(cs)); setNoms1(nomSumOf(cs.filter((r) => Number(r.biz_date.slice(8, 10)) <= 15))); setNoms2(nomSumOf(cs.filter((r) => Number(r.biz_date.slice(8, 10)) > 15))); }
      const byCast = new Map<string, number>();
      for (const r of cs) {
        byCast.set(r.cast_id, (byCast.get(r.cast_id) ?? 0) + r.sales);
      }
      const top = [...byCast.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
      if (top.length) {
        const { data: cn } = await supabase.from("casts").select("id, name").in("id", top.map(([id]) => id));
        const nameOf = new Map(((cn ?? []) as { id: string; name: string }[]).map((c) => [c.id, c.name]));
        setCastTop(top.map(([id, sales]) => ({ name: nameOf.get(id) ?? "（不明）", sales })));
      } else setCastTop([]);
    }
    // E8-2 #11: 売掛残高（open の残高式＝mig0092）・前年同月売上（daily_reports 1クエリ）
    const { data: rv } = await supabase.from("receivables")
      .select("amount, deducted_amount, collected_amount").eq("store_id", storeId).eq("status", "open");
    setArBalance(((rv ?? []) as Array<{ amount: number; deducted_amount: number; collected_amount: number }>)
      .reduce((a, r) => a + r.amount - r.deducted_amount - r.collected_amount, 0));
    const py = `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;
    const { data: pdrs } = await supabase.from("daily_reports")
      .select("biz_date, cash, card_gross, uri, other").eq("store_id", storeId)
      .gte("biz_date", `${py}-01`).lte("biz_date", monthLastDayOf(py)); // ★便 X13-H H-9: 「-31」は 30 日の月で不正な日付（22008）→ 前年同月が 0 件だった
    const fin0 = end < today; // 対象の月が終わっているか（営業日）
    setFinished(fin0);
    setYearBase(yearBaseOf(((pdrs ?? []) as Array<{ biz_date: string; cash: number; card_gross: number; uri: number; other: number }>).map((r) => ({ biz_date: r.biz_date, sales: r.cash + r.card_gross + r.uri + r.other })), closedDays.size, fin0));

    // 人件費＝payslips.breakdown_json.pay.gross 合計（owner/mgr のみ・裁定④ draft は未確定）
    let lab: Labor = { state: "none", gross: 0 };
    if (isManagerUp) {
      // ★B6-4: 確定 run の解決・合計は labor-cost 純関数（select に cast_id を足すだけ＝RLS・行数は不変）
      const { data: runs } = await supabase.from("payroll_runs").select("id, status").eq("store_id", storeId).eq("period", period);
      const laborRuns = (runs ?? []) as LaborRun[];
      const fin = finalRunOf(laborRuns);
      const { data: slips } = fin
        ? await supabase.from("payslips").select("cast_id, breakdown_json").eq("run_id", fin.id)
        : { data: [] as LaborSlip[] };
      const lc = laborCostOf(laborRuns, (slips ?? []) as LaborSlip[]);
      lab = { state: lc.state, gross: lc.gross };
    }
    // ★便 M6（決定 11/02・台帳の候補 439）: スタッフ給与のコスト＝月給は営業日で日割り・時給は実働×時給（0192 の修正は打刻として反映）・日給は出勤日・当欠は 0・社保の事業主負担は載せない。確定済みの月は「確定」
    let sl: { total: number; confirmed: boolean } | null = null;
    if (isManagerUp) {
      const [mmAll, cc, pp, ab, lk, bh, sd] = await Promise.all([
        supabase.from("memberships").select("id, is_active").eq("store_id", storeId).in("role", ["staff", "manager"]), // ★#109: 在籍を解除した人の所属も読む（見込みに入れる人は下の mm で選ぶ）
        supabase.from("staff_contracts").select("membership_id, pay_kind, hourly, fixed_allowance, monthly, daily").eq("store_id", storeId),
        supabase.from("staff_punches").select("membership_id, biz_date, kind, punched_at").eq("store_id", storeId).gte("biz_date", start).lte("biz_date", end).order("punched_at"),
        mig0192On() ? supabase.from("staff_attendance_days").select("membership_id, biz_date").eq("store_id", storeId).eq("status", "absent").gte("biz_date", start).lte("biz_date", end) : Promise.resolve({ data: [] as { membership_id: string; biz_date: string }[] }),
        mig0192On() ? supabase.from("staff_attendance_locks").select("period").eq("store_id", storeId).eq("period", period) : Promise.resolve({ data: [] as { period: string }[] }),
        supabase.from("store_business_hours").select("dow, is_closed").eq("store_id", storeId),
        supabase.from("store_special_days").select(mig0201dOn() ? "day, kind, price_dow" : "day, kind").eq("store_id", storeId).gte("day", start).lte("day", end),
      ]);
      const closed = new Set(((bh.data ?? []) as { dow: number; is_closed: boolean }[]).filter((r) => r.is_closed).map((r) => r.dow));
      const sds = (sd.data ?? []) as unknown as { day: string; kind: string; price_dow?: number | null }[];
      setSpecialMarks(mig0201dOn() ? [...sds].sort((a, b) => a.day.localeCompare(b.day)).map((x) => `${Number(x.day.slice(5, 7))}/${Number(x.day.slice(8, 10))} ${x.kind === "open" ? `臨時営業${x.price_dow !== null && x.price_dow !== undefined ? `（${DOW_JA[x.price_dow]}曜の料金）` : ""}` : "臨時休業"}`) : []);
      const bizDays = bizDaysOfMonth(period, closed, new Set(sds.filter((x) => x.kind === "closed").map((x) => x.day)), new Set(sds.filter((x) => x.kind === "open").map((x) => x.day)));
      const { data: al } = mig0195On() ? await supabase.from("staff_allowances").select("membership_id, name, amount, sort").eq("store_id", storeId).eq("is_active", true).order("sort") : { data: null }; // ★0195: 名称つきの固定手当も日割り
      const contracts = new Map(attachStaffAllowances((cc.data ?? []) as (StaffLaborContract & { membership_id: string })[], al as StaffAllowanceRow[] | null).map((c) => [c.membership_id, c]));
      const punches = (pp.data ?? []) as StaffPunch[];
      const absentOf = (mid: string) => new Set(((ab.data ?? []) as { membership_id: string; biz_date: string }[]).filter((x) => x.membership_id === mid).map((x) => x.biz_date));
      const stS = mig0197On() || mig0213On() || mig0214On() ? (await supabase.from("stores").select("settings_json").eq("id", storeId).maybeSingle()).data : null; // ★食い違い 274（4b）: 店の設定を先に（丸め・休憩の判定と #273 の打刻しない店の判定）
      const adjF = mig0213On() || mig0214On() ? dayAdjOfSource(await loadDayAdjSource(supabase, storeId, start, end), staffDayAdjStoreOf((stS?.settings_json ?? null) as Record<string, unknown> | null)) : null; // ★0213／0214: 給与と同じ丸めと休憩 ★食い違い 274（4b）: 打刻しない店は当てない
      // ★#273（裁定511-15・相談役 11/29 17:30 ウ）: 打刻しない店＝スタッフの時間は確定シフトから（給与の画面と同じ関数＝打刻・店の修正がある日はそのまま・当欠 0・営業日の今日まで）。旗 false・打刻する店は確定シフトを読まない＝今と同じ数字
      const [smR, tbR] = punchModeOf((stS?.settings_json ?? null) as Record<string, unknown> | null) === "store" ? await Promise.all([
        supabase.from("staff_shifts").select("staff_id, store_id, biz_date, start_hm, end_hm, status").eq("store_id", storeId).eq("status", "confirmed").gte("biz_date", start).lte("biz_date", end),
        supabase.rpc("biz_date_of", { p_store_id: storeId, p_at: new Date().toISOString() }),
      ]) : [null, null];
      const smShifts = smR ? ((smR.data ?? []) as StaffShiftRow[]) : null;
      const tbS: unknown = tbR ? tbR.data : null;
      const smToday = typeof tbS === "string" ? tbS : new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
      // ★#109（決め 11/29 の 3 にそろえる）: 見込みに入れる人＝在籍中の人＋在籍を解除した人のうち、この月に打刻がある人（給与の画面と同じ関数。確定の後は下で確定額の行の合計に差し替わる＝確定額の行は見ない）。額の式は変えない
      // ★#109-8（決めの問い 109-8＝はい）: 打刻しない店は、この月に確定シフトから数える日（営業日の今日まで・当欠でない）がある人も入れる（給与の画面と同じ関数）。打刻する店・旗 false は smShifts が null＝今と同じ人
      const mm = { data: staffListedMemsOf((mmAll.data ?? []) as { id: string; is_active: boolean }[], new Set<string>([...((pp.data ?? []) as { membership_id: string }[]).map((x) => x.membership_id), ...(smShifts ? staffStoreModeShiftMemIdsOf(smShifts, smToday, (mid, bd) => absentOf(mid).has(bd)) : [])]), new Set<string>()) };
      const staffDaysOf = (mid: string): readonly { bizDate: string; minutes: number }[] => { const pd = staffHoursOf(punches.filter((x) => x.membership_id === mid), adjF ? (bd: string) => adjF(mid, bd) : null); return smShifts ? staffStoreModeDaysOf(pd, staffShiftMinutesByDateOf(smShifts, mid, smToday), absentOf(mid)) : pd; };
      const total = ((mm.data ?? []) as { id: string }[]).reduce((a, m) => a + staffLaborOf(contracts.get(m.id) ?? null, staffDaysOf(m.id).map((d) => ({ bizDate: d.bizDate, minutes: d.minutes })), absentOf(m.id), bizDays).total, 0);
      sl = { total, confirmed: ((lk.data ?? []) as unknown[]).length > 0 };
      if (mig0194On() && sl.confirmed) { // ★0194（裁定445 ④）: 確定後は凍結額（staff_labor_confirmed）を表示して再計算しない（凍結の行が無い＝0192 の確定だけの月は見込みの式）
        const { data: fr } = await supabase.from("staff_labor_confirmed").select("amount").eq("store_id", storeId).eq("period", period);
        if (fr && fr.length > 0) sl = { total: (fr as { amount: number }[]).reduce((a, r) => a + r.amount, 0), confirmed: true };
      }
    }
    if (!isManagerUp) setSpecialMarks([]);
    setStaffLabor(sl);
    if (isManagerUp && mig0200On()) { // ★M-130（裁定471）: 経費一覧＝日報の諸経費の月合計＋給与（スタッフ）の支払い記録（取消で行が消える＝表 1 本で連動）。日報の経費欄には出さない
      const [{ data: ex }, { data: pm }] = await Promise.all([
        supabase.from("daily_reports").select("expense").eq("store_id", storeId).gte("biz_date", start).lte("biz_date", end),
        supabase.from("staff_labor_payments").select("period, paid_on, method, amount, headcount, note").eq("store_id", storeId).eq("period", period).maybeSingle(),
      ]);
      setExpenses(monthExpenseRowsOf({ dailyExpense: ((ex ?? []) as { expense: number | null }[]).reduce((a, r) => a + (r.expense ?? 0), 0), payment: (pm as StaffLaborPayment | null) ?? null }));
    } else setExpenses([]);
    setH1(s1); setH2(s2); setLabor(lab); setLoading(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeId, period, isManagerUp]);
  useEffect(() => { void load(); }, [load]);

  const full: Split = {
    sales: h1.sales + h2.sales, groups: h1.groups + h2.groups, guests: h1.guests + h2.guests,
    dohan: h1.dohan + h2.dohan, drink: h1.drink + h2.drink,
  };
  const rate = laborRatePct(labor.state, labor.gross, full.sales); // ★B6-4: 純関数＝小数 1 桁 %（旧は整数 %・Agoora 判断 2026-09-11 で統一）
  const [py, pm] = period.split("-").map(Number);
  const lastDay = monthLastDayOf(period).slice(8);
  const yoy = yearBase && yearBase.sales > 0 && days.length > 0 ? Math.round(((full.sales - yearBase.sales) / yearBase.sales) * 100) : null;
  const nr = (h: "all" | "h1" | "h2") => (newRepeat ? newRepeatSumOf(newRepeat, h) : null); // ★0362: 当てるまで null＝「—」
  const [nAll, nH1, nH2] = [nr("all"), nr("h1"), nr("h2")];
  const rateOf = (x: NewRepeatSum | null) => { const r = x ? repeatRateOf(x.newN, x.repeatN) : null; return r === null ? "—" : `${r.toFixed(1)}%`; };
  const nomOf = (f: (n: NomCounts) => number): [string, string, string] => [noms, noms1, noms2].map((x) => (x ? `${f(x)}本` : "—")) as [string, string, string];
  // 表の行（通期・前期・後期）。人件費は月次のため表に入れず下の箱
  type Row = { g: string } | { l: string; v: [string, string, string] };
  const rows: Row[] = [
    { l: "売上", v: [yen(full.sales), yen(h1.sales), yen(h2.sales)] },
    { l: "組数", v: [`${full.groups}組`, `${h1.groups}組`, `${h2.groups}組`] },
    { l: "来客数", v: [`${full.guests}名`, `${h1.guests}名`, `${h2.guests}名`] },
    { l: "客単価", v: [yen(per(full)), yen(per(h1)), yen(per(h2))] },
    { g: "来客の内訳・リピート率" },
    { l: "新規客", v: [nAll, nH1, nH2].map((x) => (x ? `${x.newN}名` : "—")) as [string, string, string] },
    { l: "リピート客", v: [nAll, nH1, nH2].map((x) => (x ? `${x.repeatN}名` : "—")) as [string, string, string] },
    { l: "リピート率", v: [rateOf(nAll), rateOf(nH1), rateOf(nH2)] },
    { g: "指名・同伴" },
    { l: "本指名", v: nomOf((n) => n.hon) },
    { l: "場内指名", v: nomOf((n) => n.jonai) },
    { l: "指名合計", v: nomOf((n) => n.hon + n.jonai) },
    { l: "同伴", v: [`${full.dohan}件`, `${h1.dohan}件`, `${h2.dohan}件`] },
  ];
  const unclosedNote = unclosedNoteOf(unclosed);
  const dayMax = Math.max(...days.map((x) => x.sales), 1);
  const topMax = Math.max(...castTop.map((x) => x.sales), 1);

  return (
    // ★便 6（見本 v4 S2/参考_便6_1222/NOX-monthly.html）: 題 → 数の帯 → 営業実績の表・人件費と経費・日別売上・キャスト別 TOP 5 → 集計方法
    <div className="nox-rp" data-rp="month">
      {mig0203On() && isManagerUp && stores.length > 1 && <AllStoresMonth stores={stores.map((s) => ({ id: s.id, name: s.name }))} period={period} />}{/* ★0203（■2-f）: 全店の合計（読むだけ・2 店以上） */}
      <div className="rp-head">
        <h2>{py}年{pm}月の月報</h2>
        <span className="pick nox-noprint">
          {stores.length > 1 && (
            <select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="店舗" style={{ ...t.input, width: "auto", fontSize: 14, fontWeight: 400 }}>
              {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <PeriodSelect value={period} onChange={setPeriod} ariaLabel="対象月" />{/* ★X-13-28（便 P168）: 月の選択は共通 select */}
          <button type="button" className="rp-btn" data-month-print="1" onClick={() => window.print()}>印刷</button>
        </span>
      </div>
      <p className="rp-period">
        {/* ★0164（便 W5-2b・裁定334）: 締め日は月末固定・支払日は店設定 pay_day（翌月 N 日）＝見出しの注記（表示のみ） */}
        {payDay !== null && <span title="締め日（月末固定）と支払日（店舗設定 › 給与）">締め 月末・支払日 翌月 {payDay} 日</span>}
        <span>前期と後期は営業日の15日で分けます</span>
        {specialMarks.length > 0 && <span data-month-special="1">{specialMarks.join("・")}</span>}
        {loading && <span>集計中…</span>}
      </p>
      {/* ★裁定151（裁定120 適用）: エラー文＝Danger 系の文字色（--danger-ink＝暗面上で可読・裁定124）。他の --bad 系はこの面では触らない */}
      {msg && <Toast msg={msg} />}

      {/* E8-2 #11: 月報 KPI 5 つ（売上/営業日数/平均日商/売掛残高/前年同月比＝取得済み材料の再形） */}
      <div className="rp-stats" data-rp-stats="month">
        <div>売上（通期）<b className="num">{yen(full.sales)}</b></div>
        <div>営業日数<b className="num">{days.length}日</b><small>締め済み</small></div>
        <div>平均日商<b className="num">{yen(days.length > 0 ? Math.round(full.sales / days.length) : 0)}</b></div>
        <div>売掛残高<b className={`num${arBalance > 0 ? " bad" : ""}`}>{yen(arBalance)}</b><small>今日の時点</small></div>
        <div>前年同月比<b className="num">{yoy != null ? `${yoy >= 0 ? "+" : ""}${yoy}%` : "—"}</b>
          {yearBase && days.length > 0 && <small>前年{finished ? "" : `の最初の${yearBase.days}営業日`} {yen(yearBase.sales)}</small>}
        </div>
      </div>
      {unclosedNote && <p className="rp-warn" data-unclosed="month">{unclosedNote}</p>}
      {reopenedNote && <p className="rp-warn" data-reopened="month">{reopenedNote}</p>}

      <div className="rp-cols">
        <div className="rp-stack">
          <RpSec title="営業実績" note={`前期 1〜15日　後期 16〜${lastDay}日`} k="result">
            <table className="rp-table split" aria-label="営業実績">
              <thead><tr><th>項目</th><th className="full">通期</th><th>前期</th><th>後期</th></tr></thead>
              <tbody>
                {rows.map((r) => ("g" in r ? <tr key={r.g} className="group"><th colSpan={4}>{r.g}</th></tr> : (
                  <tr key={r.l} data-month-row={r.l}>
                    <th scope="row">{r.l}</th><td className="num full">{r.v[0]}</td><td className="num" data-l="前期">{r.v[1]}</td><td className="num" data-l="後期">{r.v[2]}</td>
                  </tr>
                )))}
              </tbody>
            </table>
            <p className="rp-note">
              {mig0362On() ? `リピート率は、リピート客 ÷（新規客＋リピート客）です。${nAll && nAll.unreg > 0 ? `登録のない来客 ${nAll.unreg}名は入っていません。` : ""}同じ日の2回目は1人に数えます。` : "新規客・リピート客・リピート率は、まだ数えていないため「—」です。"}
              {!isManagerUp && "指名の本数は、店長とオーナーだけが見られます。"}
            </p>
          </RpSec>
          {isManagerUp && (
            <RpSec title="人件費・経費" note="通期" k="labor">
              <RpLine l="人件費（源泉前）" v={labor.state === "final" ? yen(labor.gross) : "未確定"} />
              <RpLine l="人件費率" v={rate == null ? "—" : `${rate}%`} />
              {staffLabor && <RpLine l={`スタッフ人件費（${staffLabor.confirmed ? "確定" : "見込み"}）`} v={yen(staffLabor.total)} />}{/* ★便 M6: 社保の事業主負担は含まない */}
              {expenses.length > 0 && (/* ★M-130（裁定471）: 経費一覧＝支払い記録は「利益には含めない」（損益の人件費は上の確定額／見込みの 1 本） */
                <div data-month-expenses={expenses.length}>
                  {expenses.map((e) => (
                    <div key={e.kind} className="rp-line" style={{ flexWrap: "wrap" }} data-month-expense={e.kind}>
                      <span style={{ flex: "1 1 140px" }}>{e.label}{e.date && <span className="num" style={{ marginLeft: 6 }}>{e.date.slice(5).replace("-", "/")}</span>}{e.note && <span style={{ marginLeft: 6 }}>{e.note}</span>}</span>
                      {!e.inProfit && <span className="nox-stpill" data-not-in-profit="1">{NOT_IN_PROFIT_MARK}</span>}
                      <b className="num">{yen(e.amount)}</b>
                    </div>
                  ))}
                </div>
              )}
            </RpSec>
          )}
        </div>

        <div className="rp-stack">
          {/* E8-2 #9: 日別売上（締め済み daily_reports の日次バー＝取得済み drs の再形のみ）＋半期の 2 つの数 */}
          <RpSec title="日別売上" note={`締め済み ${days.length}日`} k="daily">
            {days.length > 0 ? (
              <div className={`rp-chart${days.length > 11 ? " many" : ""}`} role="img" aria-label={days.map((x) => `${Number(x.d.slice(8, 10))}日 ${yen(x.sales)}`).join("、")}>
                {days.map((x, i) => { const n = Number(x.d.slice(8, 10)); return (
                  <span key={x.d} title={`${x.d} ${yen(x.sales)}`}><i style={{ height: `${(x.sales / dayMax) * 100}%` }} />{(days.length <= 11 || i === 0 || (n % 5 === 0 && i > 2)) && <small className="num">{n}</small>}</span>
                ); })}
              </div>
            ) : <p className="rp-note">締め済みの日報はありません。</p>}
            <div className="rp-half"><span>前期 1〜15日<b className="num">{yen(h1.sales)}</b></span><span>後期 16〜{lastDay}日<b className="num">{yen(h2.sales)}</b></span></div>
          </RpSec>
          {/* E8-2 #10: キャスト別売上 TOP5（get_cast_sales の締めた日だけ・owner/manager のみ・金額按分は既存 RPC の定義どおり） */}
          {isManagerUp && castTop.length > 0 && (
            <RpSec title="キャスト別売上 TOP 5" note="締めた日の分" k="top5">
              {castTop.map((x, i) => (
                <div key={x.name + i} className="rp-rank"><b className="num">{i + 1}</b><strong>{x.name}</strong><div className="track"><i style={{ width: `${Math.round((x.sales / topMax) * 100)}%` }} /></div><b className="num">{yen(x.sales)}</b></div>
              ))}
              {salesSubtotal && <p className="rp-note" data-sales-due-note="month">{SALES_DUE_NOTE}</p>}{/* ★287 */}
            </RpSec>
          )}
        </div>
      </div>

      <div style={{ marginTop: 16 }}>
        <RpFold title={isManagerUp ? "集計方法と人件費の扱い" : "集計方法"} k="how">
          <p className="rp-note">売上・組数・来客数・同伴は、締め済みの日報の合計です。指名とキャスト別売上も、締めた日の分だけを数えます。指名は名簿の1人を1本と数え、指名合計は本指名と場内指名です（同伴は入れません）。</p>
          <p className="rp-note">前年同月比は、月の途中は前年の同じ月の最初の同じ営業日数と、終わった月は前年の月全体と比べます。</p>
          {isManagerUp && <p className="rp-note">人件費は、確定した給与（源泉前）の合計です。確定していない月は「未確定」と出ます。給与（スタッフ）は支払いの記録です。人件費は上の「スタッフ人件費」（確定／見込み）で数えるため、利益には含めません。</p>}
        </RpFold>
      </div>
    </div>
  );
}
