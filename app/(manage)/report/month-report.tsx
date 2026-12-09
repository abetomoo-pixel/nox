"use client";
import { mig0203On } from "@/lib/nox/rules-0175/flag"; // ★0203
import { mig0213On, mig0214On } from "@/lib/nox/rules-0175/flag"; // ★0213／0214
import { dayAdjOfSource, loadDayAdjSource, staffDayAdjStoreOf } from "@/lib/nox/punch/day-adj-load"; // ★0213／0214 ★食い違い 274（4b）: staffDayAdjStoreOf
import AllStoresMonth from "@/components/nox/all-stores-month"; // ★0203

// A4 月報（裁定8 N1-b・裁定12）。会計 write RPC は叩かない・daily_report_aggregate 非改修。
// 取得＝売上系は daily_reports 直 SELECT（月内 biz_date 合算）・指名は get_store_nom_counts（mig0054・
//   半期split で3回呼び）・人件費は payslips.breakdown_json.pay.gross 合計（owner/mgr のみ・裁定④ draft は未確定）。
// 半期境界は営業日(biz_date) の日で統一：前期=1〜15 / 後期=16〜末（daily_reports 振り分けと nom_counts 範囲呼びで一致）。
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

import Toast from "@/components/ui/toast"; // ★裁定281（便 U）: メッセージ表示の共通部品
import { monthLastDayOf } from "@/lib/nox/month";
import { bizToday } from "@/lib/nox/jst-today"; // ★食い違い 292
import { mig0201dOn } from "@/lib/nox/rules-0175/flag"; // ★0201d（裁定478）: 臨時営業の日の印
import { SALES_DUE_NOTE } from "@/lib/nox/payroll/sales-basis"; // ★287（Agoora 11/29・案 B）: 小計の店だけ「請求額」の注（数は変えない）
import { DOW_JA } from "@/lib/nox/business-hours-special"; // ★便 X13-H H-9: 暦月の日付は 1 か所で（「-31」固定・翌月 0 日を撤去）
type Store = { id: string; name: string; salesSubtotal?: boolean /* ★287: 売上の基準が小計の店だけ true（page が付ける） */ };
type DR = { biz_date: string; cash: number; card_gross: number; uri: number; other: number; slips: number; guests: number; dohan_checks: number; drink_sales: number };
type Split = { sales: number; groups: number; guests: number; dohan: number; drink: number; shimei: number };
type Labor = { state: "final" | "draft" | "none"; gross: number };

const yen = (n: number) => "¥" + n.toLocaleString();
const empty = (): Split => ({ sales: 0, groups: 0, guests: 0, dohan: 0, drink: 0, shimei: 0 });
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
  const [prevYearSales, setPrevYearSales] = useState<number | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]); // ★M-130（裁定471・MIG_0200 配下）: 月報の経費一覧
  const [payDay, setPayDay] = useState<number | null>(null); // ★0164（便 W5-2b・裁定334）: 見出しに「締め 月末・支払日 翌月 N 日」（表示のみ・集計は不変）

  const load = useCallback(async () => {
    if (!storeId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return;
    setLoading(true); setMsg(null);
    { const { data: st } = await supabase.from("stores").select("pay_day").eq("id", storeId).maybeSingle(); setPayDay(typeof st?.pay_day === "number" ? st.pay_day : null); } // ★0164
    // 月境界（period_bounds・営業月）
    const { data: pb, error: ePb } = await supabase.rpc("period_bounds", { p_period: period });
    const pbr = (pb as Array<{ period_start: string; period_end: string }> | null)?.[0];
    if (ePb || !pbr) { setMsg("期間の解決に失敗しました"); setLoading(false); return; }
    const start = pbr.period_start, end = pbr.period_end;         // YYYY-MM-01 / YYYY-MM-末
    const d15 = `${start.slice(0, 8)}15`, d16 = `${start.slice(0, 8)}16`; // 15日 / 16日（営業日基準の半期境界）

    // 売上系＝daily_reports 直 SELECT → biz_date の日で前期/後期へ振り分け合算
    const { data: drs } = await supabase.from("daily_reports")
      .select("biz_date, cash, card_gross, uri, other, slips, guests, dohan_checks, drink_sales")
      .eq("store_id", storeId).gte("biz_date", start).lte("biz_date", end);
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
    // E8-2 #10: キャスト別売上 TOP5（get_cast_sales を月範囲で1回・名前は casts へ1回）
    if (isManagerUp) {
      const { data: cs } = await supabase.rpc("get_cast_sales", { p_store_id: storeId, p_from: start, p_to: end });
      const byCast = new Map<string, number>();
      for (const r of (cs ?? []) as Array<{ cast_id: string; sales: number }>) {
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
      .select("cash, card_gross, uri, other").eq("store_id", storeId)
      .gte("biz_date", `${py}-01`).lte("biz_date", monthLastDayOf(py)); // ★便 X13-H H-9: 「-31」は 30 日の月で不正な日付（22008）→ 前年同月が 0 件だった
    setPrevYearSales((pdrs ?? []).length
      ? ((pdrs ?? []) as Array<{ cash: number; card_gross: number; uri: number; other: number }>)
          .reduce((a, r) => a + r.cash + r.card_gross + r.uri + r.other, 0)
      : null);
    // 指名(本)＝hon+jonai（同伴=dohan は別行ゆえ除外・get_store_nom_counts を半期split で2回呼び）
    const nc = async (from: string, to: string): Promise<number> => {
      const { data } = await supabase.rpc("get_store_nom_counts", { p_store_id: storeId, p_from: from, p_to: to });
      const r = (data as Array<{ hon_count: number; jonai_count: number }> | null)?.[0];
      return r ? r.hon_count + r.jonai_count : 0;
    };
    s1.shimei = await nc(start, d15);
    s2.shimei = await nc(d16, end);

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
    dohan: h1.dohan + h2.dohan, drink: h1.drink + h2.drink, shimei: h1.shimei + h2.shimei,
  };
  const rate = laborRatePct(labor.state, labor.gross, full.sales); // ★B6-4: 純関数＝小数 1 桁 %（旧は整数 %・Agoora 判断 2026-09-11 で統一）
  const barMax = Math.max(h1.sales, h2.sales, 1);

  // 4列テーブルの行（daily 系は3列・人件費/率は payroll が月次ゆえ通期のみ）
  const rows: Array<[string, string, string, string]> = [
    ["売上", yen(h1.sales), yen(h2.sales), yen(full.sales)],
    ["組数", String(h1.groups), String(h2.groups), String(full.groups)],
    ["来客数", String(h1.guests), String(h2.guests), String(full.guests)],
    ["客単価", yen(per(h1)), yen(per(h2)), yen(per(full))],
    ["同伴", `${h1.dohan}件`, `${h2.dohan}件`, `${full.dohan}件`],
    ["指名（本指名+場内）", `${h1.shimei}本`, `${h2.shimei}本`, `${full.shimei}本`],
  ];
  if (isManagerUp) {
    const laborCell = labor.state === "final" ? yen(labor.gross) : "未確定";
    rows.push(["人件費（源泉前）", "—", "—", laborCell]);
    rows.push(["人件費率", "—", "—", rate == null ? "—" : `${rate}%`]);
    if (staffLabor) rows.push([`スタッフ人件費（${staffLabor.confirmed ? "確定" : "見込み"}）`, "—", "—", yen(staffLabor.total)]); // ★便 M6: 社保の事業主負担は含まない
  }

  const th: React.CSSProperties = { fontSize: 11, color: "var(--sub)", textAlign: "right", padding: "4px 6px" };
  const td: React.CSSProperties = { ...t.num, textAlign: "right", padding: "5px 6px", fontSize: 13 };

  return (
    // 段0R 第3陣: 器のみ nox-panel へ（同一画面の日報タブと器を揃える・集計/取得は非改変）
    <section className="nox-panel">
      {mig0203On() && isManagerUp && stores.length > 1 && <AllStoresMonth stores={stores.map((s) => ({ id: s.id, name: s.name }))} period={period} />}{/* ★0203（■2-f）: 全店の合計（読むだけ・2 店以上） */}
      <h3>
        月報
        {/* ★0164（便 W5-2b・裁定334）: 締め日は月末固定・支払日は店設定 pay_day（翌月 N 日）＝見出しの注記（表示のみ） */}
        {payDay !== null && <span style={{ fontSize: 12, fontWeight: 400, color: "var(--sub)", marginLeft: 8 }} title="締め日（月末固定）と支払日（店舗設定 › 給与）">締め 月末・支払日 翌月 {payDay} 日</span>}
        {specialMarks.length > 0 && <span style={{ fontSize: 12, fontWeight: 400, color: "var(--sub)", marginLeft: 8 }} data-month-special="1">{specialMarks.join("・")}</span>}
        {stores.length > 1 && (
          <select value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="店舗" style={{ ...t.input, width: "auto", fontSize: 13, fontWeight: 400 }}>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <PeriodSelect value={period} onChange={setPeriod} ariaLabel="対象月" />{/* ★X-13-28（便 P168）: 月の選択は共通 select */}
        <span style={{ fontSize: 11, color: "var(--sub)", fontWeight: 400 }}>営業月・半期は営業日15日で分割</span>
      </h3>
      {/* ★裁定151（裁定120 適用）: エラー文＝Danger 系の文字色（--danger-ink＝暗面上で可読・裁定124）。他の --bad 系はこの面では触らない */}
      {msg && <Toast msg={msg} />}

      {/* E8-2 #11: 月報 KPI 5枚（売上/営業日数/平均日商/売掛残高/前年同月比＝取得済み材料の再形） */}
      {(() => {
        const bizDays = days.length;
        const avgDaily = bizDays > 0 ? Math.round(full.sales / bizDays) : 0;
        const yoy = prevYearSales != null && prevYearSales > 0
          ? Math.round(((full.sales - prevYearSales) / prevYearSales) * 100) : null;
        return (
          <div className="nox-repsum five">
            <div className="nox-rs"><div className="l">売上（通期）</div><div className="v num">{yen(full.sales)}</div></div>
            <div className="nox-rs"><div className="l">営業日数</div><div className="v num">{bizDays}日</div></div>
            <div className="nox-rs"><div className="l">平均日商</div><div className="v num">{yen(avgDaily)}</div></div>
            <div className="nox-rs"><div className="l">売掛残高</div><div className="v num" style={arBalance > 0 ? { color: "var(--bad)" } : undefined}>{yen(arBalance)}</div></div>
            <div className="nox-rs">
              <div className="l">前年同月比</div>
              <div className="v num" style={yoy != null ? { color: yoy >= 0 ? "var(--ok)" : "var(--bad)" } : undefined}>
                {yoy != null ? `${yoy >= 0 ? "+" : ""}${yoy}%` : "—"}
              </div>
              {prevYearSales != null && <div className="l" style={{ marginTop: 2 }}>前年 {yen(prevYearSales)}</div>}
            </div>
          </div>
        );
      })()}

      <div style={{ display: "grid", gridTemplateColumns: "1.15fr 1fr 1fr 1fr", gap: "4px 4px", alignItems: "center" }}>
        <div />
        <div style={th}>前期 1–15</div>
        <div style={th}>後期 16–末</div>
        <div style={{ ...th, color: "var(--champ)" }}>通期</div>
        {rows.map((r) => (
          <div key={r[0]} style={{ display: "contents" }}>
            <div style={{ fontSize: 12.5, color: "var(--ink)", padding: "5px 2px" }}>{r[0]}</div>
            <div style={td}>{r[1]}</div>
            <div style={td}>{r[2]}</div>
            <div style={{ ...td, color: "var(--champ)", fontWeight: 700 }}>{r[3]}</div>
          </div>
        ))}
      </div>

      {/* 売上バー（半期2本・裁定⑤） */}
      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: 11, color: "var(--sub)", marginBottom: 5 }}>売上（半期）</div>
        {([["前期 1–15", h1.sales], ["後期 16–末", h2.sales]] as Array<[string, number]>).map(([lbl, v]) => (
          <div key={lbl} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 5 }}>
            <span style={{ fontSize: 11, color: "var(--sub)", width: 74 }}>{lbl}</span>
            <div style={{ flex: 1, height: 14, background: "var(--card2)", borderRadius: 7, overflow: "hidden" }}>
              <div style={{ width: `${Math.round((v / barMax) * 100)}%`, height: "100%", background: "var(--gold)" }} />
            </div>
            <span style={{ ...t.num, fontSize: 12, width: 96, textAlign: "right", color: "var(--ink)" }}>{yen(v)}</span>
          </div>
        ))}
      </div>

      {/* E8-2 #9: 日別売上推移（締め済み daily_reports の日次バー＝取得済み drs の再形のみ） */}
      {days.length > 0 && (() => {
        const dayMax = Math.max(...days.map((x) => x.sales), 1);
        return (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 11, color: "var(--sub)", marginBottom: 5 }}>日別売上（締め済み {days.length} 日）</div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 72, overflowX: "auto", paddingBottom: 2 }}>
              {days.map((x) => (
                <div key={x.d} title={`${x.d} ${yen(x.sales)}`}
                  style={{ flex: "1 0 10px", minWidth: 10, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                  <div style={{
                    width: "100%", borderRadius: "3px 3px 0 0", background: "var(--gold)",
                    height: `${Math.max(3, Math.round((x.sales / dayMax) * 60))}px`,
                  }} />
                  <span className="num" style={{ fontSize: 8.5, color: "var(--sub)" }}>{Number(x.d.slice(8, 10))}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* E8-2 #10: キャスト別売上 TOP5（get_cast_sales 月合算・owner/manager のみ・金額按分は既存 RPC の定義どおり） */}
      {isManagerUp && castTop.length > 0 && (() => {
        const topMax = Math.max(...castTop.map((x) => x.sales), 1);
        return (
          <div style={{ marginTop: 14 }}>
            <div style={{ fontSize: 11, color: "var(--sub)", marginBottom: 5 }}>キャスト別売上 TOP5</div>
            {castTop.map((x, i) => (
              <div key={x.name + i} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                <span className="num" style={{ fontSize: 11, color: i === 0 ? "var(--gold)" : "var(--sub)", width: 16, fontWeight: 800 }}>{i + 1}</span>
                <span style={{ fontSize: 12, color: "var(--ink)", width: 86, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{x.name}</span>
                <div style={{ flex: 1, height: 10, background: "var(--card2)", borderRadius: 5, overflow: "hidden" }}>
                  <div style={{ width: `${Math.round((x.sales / topMax) * 100)}%`, height: "100%", background: i === 0 ? "var(--gold)" : "var(--gold2)" }} />
                </div>
                <span className="num" style={{ fontSize: 11.5, width: 90, textAlign: "right", color: "var(--ink)" }}>{yen(x.sales)}</span>
              </div>
            ))}
            {salesSubtotal && <p style={{ fontSize: 11, color: "var(--sub)", margin: "4px 0 0" }} data-sales-due-note="month">{SALES_DUE_NOTE}</p>}{/* ★287 */}
          </div>
        );
      })()}

      {isManagerUp && expenses.length > 0 && (/* ★M-130（裁定471）: 経費一覧＝支払い記録は「利益には含めない」（損益の人件費は上の確定額／見込みの 1 本） */
        <div style={{ marginTop: 14 }} data-month-expenses={expenses.length}>
          <div style={{ fontSize: 11, color: "var(--sub)", marginBottom: 5 }}>経費一覧</div>
          {expenses.map((e) => (
            <div key={e.kind} className="nox-listrow" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 12.5 }} data-month-expense={e.kind}>
              <span style={{ flex: "1 1 140px", minWidth: 0 }}>{e.label}{e.date && <span className="num" style={{ color: "var(--sub)", marginLeft: 6 }}>{e.date.slice(5).replace("-", "/")}</span>}{e.note && <span style={{ color: "var(--sub)", marginLeft: 6 }}>{e.note}</span>}</span>
              {!e.inProfit && <span className="nox-stpill" data-not-in-profit="1">{NOT_IN_PROFIT_MARK}</span>}
              <span className="num" style={{ fontWeight: 700 }}>{yen(e.amount)}</span>
            </div>
          ))}
          <p style={{ fontSize: 10.5, color: "var(--sub)", margin: "4px 0 0", lineHeight: 1.6 }}>給与（スタッフ）は支払いの記録です。人件費は上の「スタッフ人件費」（確定／見込み）で数えるため、利益には含めません。</p>
        </div>
      )}

      <p style={{ fontSize: 11, color: "var(--sub)", marginTop: 12, lineHeight: 1.7 }}>
        売上・組数・来客数・同伴・ドリンクは締め済み日報の合算。指名は本指名+場内の件数（同伴は別行）。
        {isManagerUp && "人件費は給与確定（源泉前 gross 合計）＝月次のため通期のみ・未確定月は「未確定」。"}
        {loading && " 集計中…"}
      </p>
    </section>
  );
}
