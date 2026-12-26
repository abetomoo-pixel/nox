"use client";

// ★0172（裁定356・便 P172・2026-10-16）: スタッフの勤怠・報酬（読取のみ）。器＝staff_contracts／staff_punches（authenticated＝SELECT のみ・RLS＝owner 全店／manager 自店／本人は自分の行）。
//   scope "store"＝/staff の「勤怠・報酬」タブ（owner／manager）・scope "me"＝本人画面（/staff/me＝自分の行だけ＝RLS が絞る）。
//   計算＝lib/nox/staff/pay.ts（雇用＝時給×実働＋固定手当・源泉 0＝税額表は器なし／委託＝時給×実働 or 日額×日数・源泉率は T11 待ち＝0）。
//   書込（契約の登録・打刻の修正・確定）は器のみ＝RPC は次便・staff_payroll_runs への確定ボタンは置くが無効（第 2 期の注記）。
import { mig0367On } from "@/lib/nox/rules-0175/flag"; // ★0367
import { punchMarksOf, type PunchMarkRow } from "@/lib/nox/punch/marks"; // ★0367: 勤怠の印
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 3（相談役 12/15）
import { mig0213On, mig0214On } from "@/lib/nox/rules-0175/flag"; // ★0213／0214
import { dayAdjOfSource, loadDayAdjSource, staffDayAdjStoreOf } from "@/lib/nox/punch/day-adj-load"; // ★0213／0214 ★食い違い 274（4b）: staffDayAdjStoreOf
import type { DayAdj } from "@/lib/nox/punch/day-window";
import ContractChip from "@/components/nox/contract-chip"; // ★便 D M-99
import Link from "next/link"; // ★便 M3 M-23 ②: 「日ごとの勤怠を開く」（給与 › 勤怠（スタッフ）へ）
import BottomSheet, { useNarrow } from "@/components/ui/bottom-sheet"; // ★便 M3 M-23 ③: 390px＝シート化（C2-7 と同型）
import { punchHmLabelOf } from "@/lib/nox/time/hhmm"; // ★言葉の便の直し 4
import { cutoffHmOf } from "@/lib/nox/jst-today";
import KintaiRow, { KintaiHead } from "@/components/nox/kintai-row"; // ★便 M3 M-23 ①: キャストの勤怠と同じ部品
import { STAFF_DAY_STATUS_LABEL, isStaffDayStatus, staffDayPayOf, staffDayRowsOf, staffHmToIso, staffPayHeadOf, type StaffDayStatus } from "@/lib/nox/staff/kintai";
import SegSelect from "@/components/ui/seg-select";
import MoneyInput from "@/components/ui/money-input";
import Modal from "@/components/ui/modal"; // ★便 A M-67: 日の修正はモーダル（下部埋め込みをやめる）
import DatePicker from "@/components/ui/date-picker"; // ★便 A M-67: 営業日は共通のカレンダー
import TimePicker from "@/components/ui/time-picker"; // ★便 A M-67: 出勤・退勤は共通のピッカー（26:00 の手打ちは廃止）
import { rpcErrJa } from "@/lib/nox/ui/rpc-err";
import { monthLastDayOf } from "@/lib/nox/month"; // ★278（12/8 の下書き）: ＋ 日を追加・修正 の営業日の上限＝表示している月の末日
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";
import { ResponsiveTable } from "@/components/ui/responsive-kit";
import { Message } from "@/components/ui/toast";
import { attachStaffAllowances, staffContractLineOf, hmOf, staffHoursOf, staffMonthRangeOf, staffOpenBreakDatesOf, staffPayOf, type StaffAllowanceRow, type StaffContract, type StaffPunch } from "@/lib/nox/staff/pay"; // ★0195: attachStaffAllowances ★0214（G3）: staffOpenBreakDatesOf
import BreakEdit from "@/components/nox/break-edit"; // ★35（12/8 小さい物）: スタッフの休憩の直し（キャストの勤怠の表と同じ部品）
import { breakDayViewOf, breakEditSpansOf, type BreakRaw } from "@/lib/nox/punch/break-view"; // ★35
import { openBreakSummaryOf } from "@/lib/nox/payroll/view"; // ★0214（G3）: キャストの給与の画面と同じ要対応の 1 行
import { mig0183On, mig0188On, mig0192On, mig0194On, mig0195On } from "@/lib/nox/rules-0175/flag"; // ★裁定432（0183 ★4）・★0192 ★1／M-38: スタッフ勤怠の修正・確定・退勤の取消 ★0194: 確定額の凍結
import { CONTRACT_KIND_OPTS, effectivePayKindOf, payAmountKeyOf, payKindForContractOf, payKindOptsOf, staffAllowanceAllowedOf, staffAllowanceDropNoteOf, staffAllowanceDropOf } from "@/lib/nox/staff/work"; // ★M-90 ★決め 3（2026-11-28）: 月給・日給で保存するときに外れる固定手当
import { mig0200On } from "@/lib/nox/rules-0175/flag"; // ★M-130（裁定471・0200）: 支払い済み
import { STAFF_PAID_UNLOCK_NOTE, STAFF_PAY_NO_FROZEN_NOTE, STAFF_PAY_METHOD_LABEL, staffPayMarkableOf, staffUnlockableOf, type StaffLaborPayment, type StaffPayMethod } from "@/lib/nox/staff/labor-payment"; // ★M-130
import { isStaffLaborPayMismatch, staffLaborMismatchJa, staffLaborRowOf, type StaffLaborRow } from "@/lib/nox/staff/labor"; // ★0194（裁定445 ①②）: 月の確定と同時に送る確定額の行（内訳つき） ★決め 3（2026-11-28）: 断られたときの文
import { staffListedMemsOf } from "@/lib/nox/staff/listed"; // ★#109（決め 11/29 の 3）: 表と月の確定に並べる人（在籍中＋解除した人のうちその月に打刻か確定額の行がある人）
import Withholding432Panel from "@/components/nox/withholding-432-panel";
import { jstMonthBoundsOf, staffReferralMonthOf, staffReferralMonthText, staffReferralNoContractText, staffReferralContractorText, type ReferralPaidRow, type StaffReferralMonth, type StaffReferrerRow } from "@/lib/nox/master/referrer-wh"; // ★税の束（#234 (イ)・決め 6-A）: その月に支払った紹介料の合計（読むだけ）
import { WITHHOLDING_ADVICE_NOTE, WITHHOLDING_KIND_LABEL, WITHHOLDING_KIND_SELECT_NOTE, WITHHOLDING_KIND_SHORT, PAYMENT_REPORT_NOTE, defaultWithholdingKindOf, staffWithholdingKindChoicesOf, withholdingKindOf, type EmployeeDeductionKind, type EmployeeDeductionRow } from "@/lib/nox/payroll/withholding-kind";
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { punchModeOf } from "@/lib/nox/shift/punch-mode"; // ★#273（裁定511-15）: 打刻しない店の判定（旗 false＝常に打刻する店）
import { staffShiftMinutesByDateOf, staffStoreModeDayRowsOf, staffStoreModeDaysOf, staffStoreModeNoteOf, staffStoreModeShiftMemIdsOf, type StaffShiftRow } from "@/lib/nox/staff/store-mode-hours"; // ★#273: スタッフの時間を確定シフトから
import { isOpenBreakErr, OPEN_BREAK_JA } from "@/lib/nox/shift/open-break"; // ★門 17（0320）

type Mem = { id: string; user_id: string; store_id: string; role: string; is_active: boolean };
type UserRow = { id: string; name: string | null };
const yen = (n: number) => "¥" + n.toLocaleString();
const monthNow = () => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 7);
/** ★0232（食い違い #106）: 今月（と先の月）の「この月を確定」の代わりに出す 1 行 */
const STAFF_MONTH_OPEN_NOTE = "月が終わってから確定できます（月の最後の営業日の後）";
/** ★108（12/8 小さい物）: 確定を解除する前の確かめ（解除は確定額 staff_labor_confirmed も消す＝0237・もう一度確定するとその時の契約で数え直す） */
export const STAFF_UNLOCK_CONFIRM = (ym: string): string => `${ym.replace("-", "/")} のスタッフ勤怠の確定を解除しますか（確定額も消えます。もう一度確定すると、その時の契約と勤怠で数え直します）`;
const monthShift = (ym: string, n: number) => { const [y, m] = ym.split("-").map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); }; // ★便 M3 M-22

export default function StaffWorkPanel({ scope, stores, daily = false, initialMem = null }: { scope: "store" | "me"; stores: { id: string; name: string }[];
  /** ★便 M3 M-23: true＝給与 › 勤怠（スタッフ）＝行を押すと日ごとの勤怠（正本）。false＝スタッフ › 勤怠・報酬＝月次サマリ＋副ボタンで正本へ */
  daily?: boolean; initialMem?: string | null }) {
  const supabase = createClient();
  const narrow = useNarrow(1024);
  const [viewerRole, setViewerRole] = useState<string | null>(null); // ★門 16（105）: 見ている人の役（店長は店長の行の働き方を変えられない＝押す前に 1 行）
  useEffect(() => { void supabase.rpc("auth_role").then(({ data }) => setViewerRole(typeof data === "string" ? data : null)); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [stCutoff, setStCutoff] = useState<Record<string, string>>({}); // ★言葉の便の直し 4: 店ごとの営業日の切り替え（打刻の「翌 07:00」）
  const [month, setMonth] = useState(monthNow());
  const [dailyMem, setDailyMem] = useState<string | null>(initialMem); // ★便 M3 M-23: 日ごとの勤怠を開いている人
  const [contractForm, setContractForm] = useState<{ mem: string; contract_kind: string; pay_kind: string; amount: string } | null>(null); // ★便 M3 M-21: 働き方の欄
  const [contractMsg, setContractMsg] = useState<string | null>(null);
  const [todayBiz, setTodayBiz] = useState<string>(() => new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10));
  const [mems, setMems] = useState<Mem[]>([]);
  const [users, setUsers] = useState<Record<string, UserRow>>({});
  const [contracts, setContracts] = useState<Record<string, StaffContract>>({});
  const [punches, setPunches] = useState<StaffPunch[]>([]);
  const [staffAdj, setStaffAdj] = useState<((mid: string, bd: string) => DayAdj | null) | null>(null); // ★0213／0214
  const [staffBreaks, setStaffBreaks] = useState<BreakRaw[]>([]); // ★35（12/8 小さい物）: 休憩の生の時刻（日の修正の窓の休憩の初期値）
  const [err, setErr] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [run, setRun] = useState<{ status: string } | null>(null);
  // ★裁定432: 区分の保存値（null＝既定）・その期の指定額・社員の控除（フラグ true のときだけ読む）
  const [w432, setW432] = useState<{ kind: Record<string, string | null>; ov: Record<string, number>; ded: Record<string, EmployeeDeductionRow[]> }>({ kind: {}, ov: {}, ded: {} });
  const [openMem, setOpenMem] = useState<string | null>(null);
  const [refMonth, setRefMonth] = useState<Record<string, StaffReferralMonth>>({}); // ★税の束（#234 (イ)・決め 6-A）: 所属ごとのその月に支払った紹介料（区分「スタッフ」の紹介者の分）
  const [kindMsg, setKindMsg] = useState<string | null>(null); // ★便 P174 T-7: staff_payroll_runs（読取のみ・owner／manager）
  // ★0192 ★1: 店が付けた区分（membership|営業日→区分）・確定済みの店（この月）・日の編集フォーム（出退は 0〜47 域の HH:MM）
  const [dayStatus, setDayStatus] = useState<Record<string, StaffDayStatus>>({});
  const [lockedStores, setLockedStores] = useState<Set<string>>(new Set());
  const [frozen, setFrozen] = useState<Record<string, { amount: number; time_pay: number; withholding: number | null; net: number | null }>>({}); // ★0194（裁定445 ④）: 確定後は凍結額（staff_labor_confirmed）を表示して再計算しない ★0237（#186）: 源泉と手取りも凍結（0237 の前の行は null＝今の計算のまま）
  const [dayEdit, setDayEdit] = useState<{ mem: string; date: string; punches: boolean; inHm: string; outHm: string; status: "" | StaffDayStatus; note: string } | null>(null);
  const [attMsg, setAttMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [attBusy, setAttBusy] = useState(false);
  // ★M-130（裁定471・MIG_0200 配下）: スタッフ給与の支払い記録（店×月 1 行）と「支払い済みにする」の入力（支払日・方法）
  const [paidByStore, setPaidByStore] = useState<Record<string, StaffLaborPayment>>({});
  const [payForm, setPayForm] = useState<{ storeId: string; paidOn: string; method: StaffPayMethod; idem: string } | null>(null);
  // ★#273（裁定511-15）: 打刻しない店（punch_mode 'store'）の店 id・その月のスタッフの確定シフト・当欠の日（membership → 営業日）。打刻しない店が無ければ null＝今と同じ
  const [storeMode, setStoreMode] = useState<{ storeIds: Set<string>; shifts: StaffShiftRow[]; absent: Map<string, Set<string>> } | null>(null);

  const load = useCallback(async () => {
    setErr(null);
    const { from, to } = staffMonthRangeOf(month);
    const [mm, cc, pp] = await Promise.all([
      supabase.from("memberships").select("id, user_id, store_id, role, is_active").in("role", ["staff", "manager"]),
      mig0188On() ? supabase.from("staff_contracts").select("membership_id, contract_kind, hourly, fixed_allowance, tax_class, pay_kind, monthly, daily") : supabase.from("staff_contracts").select("membership_id, contract_kind, hourly, fixed_allowance, tax_class, withholding_rate"), // ★0188（裁定434）: withholding_rate を読まない（源泉は区分で）★便 M3 M-21: 給与の形（pay_kind／monthly／daily）
      supabase.from("staff_punches").select(mig0367On() ? "membership_id, biz_date, kind, punched_at, within_geofence, geo_override, within_schedule" /* ★0367: 印の 3 列 */ : "membership_id, biz_date, kind, punched_at").gte("biz_date", from).lte("biz_date", to).order("punched_at"),
    ]);
    const e = mm.error ?? cc.error ?? pp.error;
    if (e) { setErr(`読み込みに失敗: ${errJa(e.message)}`); setLoaded(true); return; }
    let rows = (mm.data ?? []) as Mem[];
    if (scope === "me" && rows.length === 0) { // ★M-87（2026-11-05）: 本人（staff）は memberships を読めない（RLS は owner／manager だけ）＝RPC で自分の行を組む
      const [{ data: mid }, { data: role }, { data: sid }, { data: au }] = await Promise.all([supabase.rpc("auth_membership_id"), supabase.rpc("auth_role"), supabase.rpc("auth_store_id"), supabase.auth.getUser()]);
      const { data: me } = au?.user ? await supabase.from("users").select("id").eq("auth_user_id", au.user.id).maybeSingle() : { data: null };
      if (typeof mid === "string" && typeof role === "string" && typeof sid === "string" && me?.id) rows = [{ id: mid, user_id: me.id as string, store_id: sid, role, is_active: true } as Mem];
    }
    const ids = [...new Set(rows.map((m) => m.user_id))];
    const map: Record<string, UserRow> = {};
    if (ids.length) { const { data: us } = await supabase.from("users").select("id, name").in("id", ids); for (const u of (us ?? []) as UserRow[]) map[u.id] = u; }
    setMems(rows); setUsers(map);
    const { data: al } = mig0195On() ? await supabase.from("staff_allowances").select("membership_id, name, amount, sort").eq("is_active", true).order("sort") : { data: null }; // ★0195: 名称つきの固定手当＝見込み（staffPayOf）と確定（staffLaborRowOf の allowances）に
    setContracts(Object.fromEntries(attachStaffAllowances((cc.data ?? []) as StaffContract[], al as StaffAllowanceRow[] | null).map((c) => [c.membership_id, c])));
    setPunches((pp.data ?? []) as unknown as StaffPunch[]);
    const stSettings = new Map<string, Record<string, unknown> | null>(); // ★食い違い 274（4b）: 店の設定（打刻しない店はスタッフの時間に丸め・休憩を当てない）
    { // ★#273（裁定511-15）: 打刻しない店＝スタッフの時間は確定シフトから（打刻・店の修正がある日はそのまま・当欠は 0）。旗 false・打刻する店だけなら読まない＝今と同じ
      const sids = [...new Set(rows.map((m) => m.store_id))];
      const { data: sts } = sids.length ? await supabase.from("stores").select("id, settings_json").in("id", sids) : { data: [] };
      for (const s of (sts ?? []) as { id: string; settings_json: Record<string, unknown> | null }[]) stSettings.set(s.id, s.settings_json);
      setStCutoff(Object.fromEntries([...stSettings].map(([id, sj]) => [id, cutoffHmOf(sj)]))); // ★言葉の便の直し 4
      const modeIds = ((sts ?? []) as { id: string; settings_json: Record<string, unknown> | null }[]).filter((s) => punchModeOf(s.settings_json) === "store").map((s) => s.id);
      if (modeIds.length) {
        const [sh, ab] = await Promise.all([
          supabase.from("staff_shifts").select("staff_id, store_id, biz_date, start_hm, end_hm, status").in("store_id", modeIds).eq("status", "confirmed").gte("biz_date", from).lte("biz_date", to),
          supabase.from("staff_attendance_days").select("membership_id, biz_date").eq("status", "absent").gte("biz_date", from).lte("biz_date", to),
        ]);
        const absent = new Map<string, Set<string>>();
        for (const a of (ab.data ?? []) as { membership_id: string; biz_date: string }[]) (absent.get(a.membership_id) ?? absent.set(a.membership_id, new Set()).get(a.membership_id)!).add(a.biz_date);
        setStoreMode({ storeIds: new Set(modeIds), shifts: (sh.data ?? []) as StaffShiftRow[], absent });
      } else setStoreMode(null);
    }
    if (mig0213On() || mig0214On()) { // ★0213／0214（相談役 11/25）: 店ごとの丸めの履歴と休憩（スタッフは確定シフトの基準を持たない＝打刻から数える日は当てる）。★食い違い 274（4b）: 打刻しない店は当てない（確定シフトの日も店が入れた日も打刻ではない）。旗 false＝読まない
      const storeIds = [...new Set(rows.map((m) => m.store_id))];
      const rawBreaks: BreakRaw[] = []; // ★35: 読んだ休憩の行はそのまま控える（打刻しない店も＝直しの窓の初期値は生の時刻）
      const fs = await Promise.all(storeIds.map(async (sid) => { const src = await loadDayAdjSource(supabase, sid, from, to); rawBreaks.push(...src.breaks.filter((b) => b.membershipId)); return [sid, dayAdjOfSource(src, staffDayAdjStoreOf(stSettings.get(sid) ?? null))] as const; }));
      setStaffBreaks(rawBreaks);
      const byStore = new Map(fs); const storeOfMem = new Map(rows.map((m) => [m.id, m.store_id]));
      setStaffAdj(() => (mid: string, bd: string) => byStore.get(storeOfMem.get(mid) ?? "")?.(mid, bd) ?? null);
    }
    if (scope === "store") { const { data: rr } = await supabase.from("staff_payroll_runs").select("status").eq("period", month).limit(1); setRun(((rr ?? []) as { status: string }[])[0] ?? null); }
    if (scope === "store") { // ★税の束（#234 (イ)・決め 6-A）: その月（paid_at の JST の月＝納付の集計の紹介料の塊と同じ月）に支払済みにした紹介料を、区分「スタッフ」の紹介者の所属ごとに足す（読むだけ・RLS＝owner 全店／manager 自店・cast 0 行）
      const b = jstMonthBoundsOf(month);
      const [rf, rp] = await Promise.all([
        supabase.from("referrers").select("id, kind, membership_id").eq("kind", "staff").not("membership_id", "is", null),
        supabase.from("referral_payouts").select("referrer_id, amount, withholding, status").eq("status", "paid").gte("paid_at", b.from).lt("paid_at", b.to),
      ]);
      setRefMonth(rf.error || rp.error ? {} : staffReferralMonthOf((rf.data ?? []) as StaffReferrerRow[], (rp.data ?? []) as ReferralPaidRow[]));
    }
    if (stores[0]?.id) { const { data: tb } = await supabase.rpc("biz_date_of", { p_store_id: stores[0].id, p_at: new Date().toISOString() }); if (typeof tb === "string") setTodayBiz(tb); } // ★便 M3 M-23: 営業日の今日（勤務中／退勤記録なしの判定）
    if (mig0192On() && scope === "store") { // ★0192 ★1: 区分と月の確定（RLS＝owner 全店／manager 自店）
      const [ds, ls] = await Promise.all([
        supabase.from("staff_attendance_days").select("membership_id, biz_date, status").gte("biz_date", from).lte("biz_date", to),
        supabase.from("staff_attendance_locks").select("store_id").eq("period", month),
      ]);
      setDayStatus(Object.fromEntries(((ds.data ?? []) as { membership_id: string; biz_date: string; status: string }[]).filter((r) => isStaffDayStatus(r.status)).map((r) => [`${r.membership_id}|${r.biz_date}`, r.status as StaffDayStatus])));
      setLockedStores(new Set(((ls.data ?? []) as { store_id: string }[]).map((r) => r.store_id)));
      if (mig0200On()) { const { data: pd } = await supabase.from("staff_labor_payments").select("store_id, period, paid_on, method, amount, headcount, note").eq("period", month); setPaidByStore(Object.fromEntries(((pd ?? []) as (StaffLaborPayment & { store_id: string })[]).map((p) => [p.store_id, p]))); } // ★M-130
      if (mig0194On()) { const { data: fz } = await supabase.from("staff_labor_confirmed").select("*").eq("period", month); setFrozen(Object.fromEntries(((fz ?? []) as { membership_id: string; amount: number; time_pay: number; withholding?: number | null; net?: number | null }[]).map((r) => [r.membership_id, { amount: r.amount, time_pay: r.time_pay, withholding: typeof r.withholding === "number" ? r.withholding : null, net: typeof r.net === "number" ? r.net : null }]))); } // ★0194 ★0237（#186）: "*"＝0237 の前（列なし）でも読める
    }
    if (mig0183On()) { // ★裁定432
      const [kk, oo, dd] = await Promise.all([
        supabase.from("staff_contracts").select("membership_id, withholding_kind"),
        supabase.from("payroll_withholding_overrides").select("subject_id, amount").eq("period", month).eq("subject_kind", "staff"),
        supabase.from("payroll_employee_deductions").select("subject_id, kind, name, amount, sort").eq("period", month).eq("subject_kind", "staff").order("sort"),
      ]);
      const ded: Record<string, EmployeeDeductionRow[]> = {};
      for (const r of (dd.data ?? []) as { subject_id: string; kind: EmployeeDeductionKind; name: string | null; amount: number }[]) (ded[r.subject_id] ??= []).push({ kind: r.kind, name: r.name, amount: r.amount });
      setW432({ kind: Object.fromEntries(((kk.data ?? []) as { membership_id: string; withholding_kind: string | null }[]).map((r) => [r.membership_id, r.withholding_kind])), ov: Object.fromEntries(((oo.data ?? []) as { subject_id: string; amount: number }[]).map((r) => [r.subject_id, r.amount])), ded });
    }
    setLoaded(true);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);
  useEffect(() => { void load(); }, [load]);

  const rows = useMemo(() => {
    const byMem = new Map<string, StaffPunch[]>();
    for (const p of punches) (byMem.get(p.membership_id) ?? byMem.set(p.membership_id, []).get(p.membership_id)!).push(p);
    // 本人画面＝RLS で自分の membership 行だけが読める（memberships_select）＝scope "me" は読めた行をそのまま使う
    const listedIds = new Set<string>([...byMem.keys(), ...(storeMode ? staffStoreModeShiftMemIdsOf(storeMode.shifts, todayBiz, (mid, bd) => storeMode.absent.get(mid)?.has(bd) ?? false) : [])]); // ★#109-8（決めの問い 109-8＝はい）: 打刻しない店は、その月に確定シフトから数える日（営業日の今日まで・当欠でない）がある人も、打刻のある人と同じに並べる（在籍を解除した人も）
    if (scope === "store") for (const mid of Object.keys(refMonth)) if (!contracts[mid] && (refMonth[mid]?.total ?? 0) > 0) listedIds.add(mid); // ★束 N1 門の前（12/3 決め 8-5）: 在籍を解除した人で、契約も打刻も無いが、その月に紹介料を受けた人も表に並べる（契約が無い人だけ＝月の確定の p_labor は x.contract の人だけ＝送る行は変わらない・読むだけ）。在籍中の人は今も並ぶ（staffListedOf の is_active）
    return (scope === "store" ? staffListedMemsOf(mems, listedIds, new Set(Object.keys(frozen))) : mems.filter((m) => m.is_active)).map((m) => { // ★#109（決め 11/29 の 3）: 店の表は、在籍を解除した人も、その月に打刻か確定額の行があれば並べる（月の確定に送る行もこの rows から作る＝下の confirmMonth）。本人の画面は今と同じ
      const c = contracts[m.id] ?? null;
      const punchDays = staffHoursOf(byMem.get(m.id) ?? [], staffAdj ? (bd: string) => staffAdj(m.id, bd) : null);
      const days = storeMode?.storeIds.has(m.store_id) ? staffStoreModeDaysOf(punchDays, staffShiftMinutesByDateOf(storeMode.shifts, m.id, todayBiz), storeMode.absent.get(m.id) ?? new Set<string>()) : punchDays; // ★#273: 打刻しない店は確定シフトの時間（打刻の日はそのまま）
      const kind = c && mig0183On() ? withholdingKindOf(w432.kind[m.id] ?? null, defaultWithholdingKindOf({ subject: "staff", contractKind: c.contract_kind })) : null; // ★裁定432
      return { m, name: users[m.user_id]?.name ?? "—", store: stores.find((s) => s.id === m.store_id)?.name ?? "—", contract: c, days, kind,
        pay: c ? staffPayOf(c, days, kind ? { kind, override: w432.ov[m.id] ?? null, deductions: w432.ded[m.id] ?? [] } : undefined) : null };
    }).sort((a, b) => a.store.localeCompare(b.store) || a.name.localeCompare(b.name));
  }, [mems, users, contracts, punches, stores, w432, staffAdj, storeMode, todayBiz, frozen, scope, refMonth]);
  // ★便 M3 M-21: 働き方の欄＝雇用形態・給与の形・額＝staff_contract_set（0176・patch）。源泉区分は下の既存の欄（雇用形態から既定）
  // ★食い違い 102（2026-12-01）: 雇用形態と給与の形の候補は lib/nox/staff/work（編集の窓と同じ）＝給与の形は雇用形態で絞る（委託＝日給・月額固定・時給（問い 102-1 の起草＝0268）／雇用＝時給・月給＝staff_contract_set と同じ線）
  function openContract(memId: string) {
    const c = contracts[memId] as (StaffContract & { pay_kind?: string | null; monthly?: number | null; daily?: number | null }) | undefined;
    const pk = effectivePayKindOf(c); // ★M-90: pay_kind 'hourly'（列の既定）＋時給 0・月額>0 は月給として開く
    const amt = payAmountKeyOf(pk) === "monthly" ? (c?.monthly /* ★食い違い 102: 月額固定も monthly 列 */ ?? c?.fixed_allowance ?? 0) : pk === "daily" ? (c?.daily ?? c?.fixed_allowance ?? 0) : (c?.hourly ?? 0);
    setContractForm({ mem: memId, contract_kind: c?.contract_kind ?? "parttime", pay_kind: pk, amount: amt ? String(amt) : "" }); setContractMsg(null);
  }
  async function saveContract() {
    if (!contractForm) return;
    const n = Number(String(contractForm.amount).replace(/[,，\s円¥]/g, ""));
    if (!Number.isInteger(n) || n < 0) { setContractMsg("額は 0 以上の整数で入力してください"); return; }
    // ★決め 3（2026-11-28 Agoora）: 月給・日給の人には固定手当を足さない＝月給・日給で保存するときは、固定手当（契約の 1 本）と名称つきの行を外す（残さない）。
    //   外すのは明示値で渡す（staff_contract_set は鍵の無い項目を変えない＝fixed_allowance: 0 を送る・staff_allowances_set は全行置換＝空の配列を送る）。時給で保存するときは手当に触らない（この欄は手当を持たない）。
    //   外れる額（読み込んだ契約の 1 本＋行）が 0 より大きければ、保存の前に確かめる。
    const dropAllowance = !staffAllowanceAllowedOf(contractForm.contract_kind, contractForm.pay_kind); // ★問い 102-1（起草）: 委託の時給も外す（staffPayOf が委託で時給 >0 の人の手当を払わない式と同じ）
    const drop = staffAllowanceDropOf(contracts[contractForm.mem], contractForm.pay_kind, contractForm.contract_kind);
    if (drop > 0 && !window.confirm(staffAllowanceDropNoteOf(drop, contractForm.pay_kind))) return;
    const patchObj: Record<string, unknown> = { contract_kind: contractForm.contract_kind, pay_kind: contractForm.pay_kind, [payAmountKeyOf(contractForm.pay_kind)]: n, ...(dropAllowance ? { fixed_allowance: 0 } : {}) };
    const { error } = await supabase.rpc("staff_contract_set", { p_membership_id: contractForm.mem, p_patch: patchObj });
    if (error) { setContractMsg(`働き方の保存エラー: ${rpcErrJa(error.message)}`); return; }
    if (dropAllowance && mig0195On()) { // 名称つきの行（staff_allowances・0195）も外す＝読み込みが古くても残らないよう、月給・日給の保存のたびに空で置き換える
      const { error: eA } = await supabase.rpc("staff_allowances_set", { p_membership_id: contractForm.mem, p_rows: [] });
      if (eA) { setContractMsg(`固定手当の保存エラー: ${rpcErrJa(eA.message)}`); await load(); return; }
    }
    setContractMsg("働き方を保存しました"); setContractForm(null); await load();
  }
  async function setKind(memId: string, v: string) { // ★裁定432 ①: 区分の変更（店長以上・契約の行がある人だけ）
    setKindMsg(null);
    const { error } = await supabase.rpc("set_withholding_kind", { p_subject_kind: "staff", p_subject_id: memId, p_kind: v === "" ? null : v });
    setKindMsg(error ? `源泉区分の保存エラー: ${rpcErrJa(error.message)}` /* ★105（12/8 の下書き）: 生の語（forbidden 等）を日本語に＝同じ画面の 200 行と同じ形 */ : "源泉区分を保存しました");
    await load();
  }
  /** ★0237（#101）・決め 3（2026-11-28 Agoora）: 月の確定が月給・日給の検算で断られたときの文。送った行の人の契約（と名称つきの手当）を読み直し、0237 と同じ検算の写し（staffLaborMismatchJa）で人を特定する。
   *  月給・日給の検算の例外でない・契約を読めない＝null（呼び出し側の従来の文） */
  async function laborMismatchJaOf(msg: string, sent: readonly StaffLaborRow[]): Promise<string | null> {
    if (!isStaffLaborPayMismatch(msg)) return null;
    const ids = sent.map((x) => x.membership_id);
    const cc = await supabase.from("staff_contracts").select("membership_id, contract_kind, hourly, fixed_allowance, tax_class, pay_kind, monthly, daily").in("membership_id", ids);
    if (cc.error) return null;
    const { data: al } = mig0195On() ? await supabase.from("staff_allowances").select("membership_id, name, amount, sort").eq("is_active", true).in("membership_id", ids).order("sort") : { data: null };
    const fresh = Object.fromEntries(attachStaffAllowances((cc.data ?? []) as StaffContract[], al as StaffAllowanceRow[] | null).map((c) => [c.membership_id, c]));
    return staffLaborMismatchJa(msg, sent, fresh, (id) => rows.find((x) => x.m.id === id)?.name ?? "—");
  }

  return (
    <section className="nox-panel" data-staff-work="1">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>{scope === "me" ? "自分の勤怠・報酬" : "勤怠・報酬"}</h3>
        <span className="nox-seg" style={{ display: "inline-flex", marginLeft: "auto" }} data-staff-month="1">{/* ★便 M3 M-22: 他の画面と同じ月の切替（手入力をやめる） */}
          <button type="button" onClick={() => setMonth(monthShift(month, -1))} aria-label="前の月">‹</button>
          <button type="button" className="on num" style={{ minWidth: 110, whiteSpace: "nowrap" }} aria-label="対象月">{month.slice(0, 4)}年{Number(month.slice(5, 7))}月</button>
          <button type="button" onClick={() => setMonth(monthShift(month, 1))} aria-label="次の月">›</button>
        </span>
      </div>
      {err && <Message kind="error" style={{ margin: "0 0 10px" }}>{err}</Message>}
      {loaded && rows.length === 0 && <p style={{ ...t.sub, margin: 0 }}>対象のスタッフがいません。</p>}
      {scope === "store" && storeMode && (() => { const note = staffStoreModeNoteOf(stores.filter((s) => storeMode.storeIds.has(s.id)).map((s) => ({ name: s.name, confirmedShifts: storeMode.shifts.filter((x) => x.store_id === s.id).length })), stores.length); return note && (/* ★#273（裁定511-15）: 打刻しない店で、その月にスタッフの確定シフトが無い＝店が勤怠を付ける案内 */
        <p className="nox-inset" style={{ padding: "8px 12px", margin: "0 0 10px", fontSize: 12.5 }} role="status" data-staff-store-mode-note="1">{note}</p>); })()}
      {rows.length > 0 && (
        <ResponsiveTable>
          <table className="nox-table" style={{ width: "100%" }}>
          <thead><tr><th>名前</th>{scope === "store" && <th>店</th>}<th>契約</th>{/* ★便 M5b M-54: 数値の列は見出しも右寄せ＝値（.num）と同じ位置 */}<th className="num" style={{ textAlign: "right" }}>出勤日数</th><th className="num" style={{ textAlign: "right" }}>実働</th><th className="num" style={{ textAlign: "right" }}>支給見込み</th><th className="num" style={{ textAlign: "right" }}>源泉</th><th className="num" style={{ textAlign: "right" }}>手取り見込み</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.m.id}><tr data-staff-work-row={r.m.id} data-rmore={daily ? "1" : undefined} onClick={daily ? () => setDailyMem((v) => (v === r.m.id ? null : r.m.id)) : scope === "store" ? () => setOpenMem((v) => (v === r.m.id ? null : r.m.id)) : undefined} style={daily || scope === "store" ? { cursor: "pointer", background: dailyMem === r.m.id ? "var(--card2)" : undefined } : undefined}>
                <td>{daily ? <button type="button" className="nox-link" data-staff-work-open={r.m.id}>{r.name}</button> : r.name}{/* ★字の便 4（食い違い 483・相談役 12/14 夕の案 B）: 勤怠（スタッフ）の人を選ぶ前の表＝名前をキャストの側（attendance-board.tsx の data-kintai-open）と同じリンクの形に＝押せる事が字の色で分かる。押すと行の onClick（setDailyMem）へ伝わる */}<span style={{ ...t.sub, marginLeft: 6 }}>{t.roleLabelJa(r.m.role)}</span>{!r.m.is_active && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: "var(--bad)" }} data-staff-work-inactive={r.m.id}>解除</span>}{daily && <span className="nox-rmore" data-staff-work-more="1" aria-hidden="true">›</span>}</td>{/* ★#109: 在籍を解除した人の行の印（スタッフ一覧 staff-board.tsx の「解除」と同じ字・同じ色） */}
                {scope === "store" && <td>{r.store}</td>}
                <td>{r.contract ? <ContractChip text={staffContractLineOf(r.contract)} dataKey="data-staff-work-contract" /> : <span style={t.sub}>契約未登録</span>}</td>{/* ★便 D M-99: 共通の契約チップ */}
                <td className="num">{r.days.length}</td>
                <td className="num">{hmOf(r.days.reduce((s, d) => s + d.minutes, 0))}{r.days.some((d) => d.open) && <span style={{ ...t.sub, marginLeft: 4 }}>（退勤待ち）</span>}</td>
                <td className="num">{frozen[r.m.id] ? <>{yen(frozen[r.m.id].amount)}<span className="nox-stpill" style={{ marginLeft: 6 }} data-staff-frozen={r.m.id}>確定額</span></> : r.pay ? yen(r.pay.gross) : "—"}</td>{/* ★0194（裁定445 ④）: 確定後は凍結額 */}
                <td className="num">{frozen[r.m.id]?.withholding != null ? <>{yen(frozen[r.m.id].withholding!)}<div style={{ ...t.sub, fontSize: 10.5 }} data-staff-frozen-wh={r.m.id}>確定時の額</div></> : r.pay ? yen(r.pay.withholding) : "—"}{frozen[r.m.id]?.withholding == null && r.pay && <div style={{ ...t.sub, fontSize: 10.5 }}>{r.pay.withholdingNote}</div>}</td>{/* ★0237（#186）: 確定後は凍結の源泉 */}
                <td className="num">{frozen[r.m.id]?.net != null ? yen(frozen[r.m.id].net!) : r.pay ? yen(r.pay.net) : "—"}</td>{/* ★0237（#186）: 確定後は凍結の手取り */}
              </tr>
              {openMem === r.m.id && scope === "store" && (/* ★裁定432: 行を押すと区分・額の指定・社員の控除 ／ ★便 A M-80 ②: 契約未登録でも開く（働き方を登録） */
                <tr key={`${r.m.id}-432`} data-staff-432={r.m.id}><td colSpan={scope === "store" ? 8 : 7}>
                  {/* ★便 M3 M-21: 働き方の欄（雇用形態・給与の形・額）＝staff_contract_set */}
                  <div data-staff-contract={r.m.id} style={{ marginBottom: 8 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}><span style={{ fontSize: 12, fontWeight: 800, color: "var(--champ)" }}>働き方{viewerRole === "manager" && r.m.role !== "staff" && <span data-staff-contract-mgr-q="1"><HelpQ spot="staff.work_by" /></span>}</span>{/* ★字の便 3（相談役 12/15）: 「店長の働き方は管理者が変えます。」は消して見出しの横に［？］（NX-0479） */}<span style={{ fontSize: 12.5 }}>{r.contract ? staffContractLineOf(r.contract) : "契約未登録"}</span>
                      
                      {!contractForm && !(viewerRole === "manager" && r.m.role !== "staff") && <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>{/* ★相談役 12/4 16:17 の 3b（N1 の写し）: 「働き方を変更／登録」は左寄せ → 中央（ボタンは中央の決め） */}<button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => openContract(r.m.id)} data-staff-contract-edit="1">{r.contract ? "働き方を変更" : "働き方を登録"}</button></div>}</div>
                    {contractForm?.mem === r.m.id && (
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 6 }}>
                        <label style={t.fieldLabel}>雇用形態<br /><SegSelect value={contractForm.contract_kind} onChange={(v) => setContractForm({ ...contractForm, contract_kind: v, pay_kind: payKindForContractOf(v, contractForm.pay_kind) })} options={CONTRACT_KIND_OPTS} ariaLabel="雇用形態" /></label>
                        <label style={t.fieldLabel}>給与の形<br /><SegSelect value={contractForm.pay_kind} onChange={(v) => setContractForm({ ...contractForm, pay_kind: v })} options={payKindOptsOf(contractForm.contract_kind)} ariaLabel="給与の形" /></label>
                        <label style={t.fieldLabel}>額<br /><MoneyInput value={contractForm.amount} onChange={(v) => setContractForm({ ...contractForm, amount: v })} width={140} ariaLabel="働き方の額" /></label>
                        <div className="nox-actions" style={{ width: "100%" }}><button type="button" style={{ ...t.btnGhost, ...t.btnSm }} onClick={() => setContractForm(null)}>やめる</button><button type="button" style={{ ...t.btnGold, ...t.btnSm }} onClick={() => void saveContract()} data-staff-contract-save="1">保存する</button></div>
                      </div>)}
                    {contractMsg && <Message kind={/エラー/.test(contractMsg) ? "error" : "success"} style={{ margin: "6px 0 0" }}>{contractMsg}</Message>}
                  </div>
                  {!daily && <div className="nox-actions" style={{ margin: "0 0 8px" }}><Link href={`/payroll?tab=attendance&who=staff&mem=${r.m.id}`} style={{ ...t.btnGhost, ...t.btnSm, textDecoration: "none", display: "inline-flex", alignItems: "center" }} data-staff-daily-link={r.m.id}>日ごとの勤怠を開く</Link></div>}{/* ★便 M3 M-23 ②: 正本（給与 › 勤怠（スタッフ））へ */}
                  {!r.contract && staffReferralNoContractText(refMonth[r.m.id]) && <div data-staff-referral-month={r.m.id} data-staff-referral-nocontract="1"><Message kind="error" style={{ margin: "0 0 6px" }}>{staffReferralNoContractText(refMonth[r.m.id])}</Message></div>}{/* ★束 N1（12/3・相談役 12:16 の足し 8）: 契約の無い人にも月の紹介料の合計だけ出す（M-80 ② の源泉区分・控除の塊は契約のある人だけのまま・額は読むだけ） */}
                  {r.kind && r.pay && (<>{/* ★便 A M-80 ②: 源泉区分・控除は契約がある人だけ */}
                  <label style={{ ...t.fieldLabel, display: "block", marginBottom: 6 }}>源泉区分{" "}
                    <SegSelect value={w432.kind[r.m.id] ?? ""} onChange={(v) => void setKind(r.m.id, v)} options={[["", `既定（${WITHHOLDING_KIND_SHORT[defaultWithholdingKindOf({ subject: "staff", contractKind: r.contract?.contract_kind })]}）`] as const, ...staffWithholdingKindChoicesOf(w432.kind[r.m.id]).map((k) => [k, WITHHOLDING_KIND_LABEL[k]] as const)]} ariaLabel="源泉区分" wrap />{/* ★M-82: 源泉区分＝ボタン群 ★0188（裁定434 ①）: none／hostess／other_204／manual */}
                  </label>
                  {mig0188On() && <p style={{ ...t.sub, margin: "0 0 6px" }} data-withholding-kind-note="1">{WITHHOLDING_KIND_SELECT_NOTE}{PAYMENT_REPORT_NOTE[r.kind] ? "・" + PAYMENT_REPORT_NOTE[r.kind] : ""}</p>}{/* ★0188（裁定434 ②③） */}
                  {kindMsg && <Message kind={kindMsg.includes("エラー") ? "error" : "success"} style={{ margin: "0 0 6px" }}>{kindMsg}</Message>}
                  {r.contract?.contract_kind !== "contractor" && staffReferralMonthText(refMonth[r.m.id]) && <div data-staff-referral-month={r.m.id}><Message kind="error" style={{ margin: "0 0 6px" }}>{/* ★相談役 12/2 21:10: 注意は赤 */}{staffReferralMonthText(refMonth[r.m.id])}</Message></div>}{/* ★税の束（#234 (イ)・決め 6-A）: 雇用の人だけ（業務委託は給与ではない）・読むだけ・額は給与に足さない */}
                  {r.contract?.contract_kind === "contractor" && staffReferralContractorText(refMonth[r.m.id]) && <p style={{ ...t.sub, fontSize: 12, margin: "0 0 6px" }} data-staff-referral-month={r.m.id} data-staff-referral-contractor="1">{staffReferralContractorText(refMonth[r.m.id])}</p>}{/* ★束 N1 門の前（12/3 決め 8-6）: 業務委託の人＝給与に含める字は出さない・報酬として支払済み（源泉は紹介者の区分のとおり）＝灰色の 1 行・額は読むだけ */}
                  <Withholding432Panel key={`${r.m.id}-${month}`} period={month} subjectKind="staff" subjectId={r.m.id} kind={r.kind}
                    auto={r.pay.withholdingAuto ?? r.pay.withholding} override={typeof r.pay.withholdingOverride === "number" ? r.pay.withholdingOverride : null}
                    deductions={w432.ded[r.m.id] ?? []} editable={(!run || run.status === "open") && !lockedStores.has(r.m.store_id) && !paidByStore[r.m.store_id]} onSaved={async () => { await load(); }} />
                  </>)}
                </td></tr>
              )}</Fragment>
            ))}
          </tbody>
          </table>
        </ResponsiveTable>
      )}
      {scope === "store" && mig0214On() && (() => { const ob = openBreakSummaryOf(rows.map((r) => ({ castName: r.name, openBreakDates: staffOpenBreakDatesOf(r.days) }))); return ob && (/* ★0214（相談役 11/25 の G3）: スタッフの閉じ忘れの休憩＝要対応に 1 行（キャストの給与の画面と同じ文・同じ見方）。旗 false は出さない */
        <p className="nox-inset" style={{ padding: "8px 12px", margin: "8px 0", fontSize: 12.5, color: "var(--gold)" }} role="status" data-staff-open-break={ob.count}>△ {ob.text}</p>); })()}
      {daily && dailyMem && (() => { /* ★便 M3 M-23 ①③: 1 人 1 か月の日ごとの勤怠＝キャストと同じ部品（KintaiHead／KintaiRow・withPay なし）＋時給分／日計（時給制だけ）・月給は — */
        const r = rows.find((x) => x.m.id === dailyMem); if (!r) return null;
        const statusOfMem = Object.fromEntries(Object.entries(dayStatus).filter(([key]) => key.startsWith(`${r.m.id}|`)).map(([key, v]) => [key.slice(r.m.id.length + 1), v])); // ★0192 ★1
        const dayRows0 = staffDayRowsOf(punches.filter((p) => p.membership_id === r.m.id), todayBiz, statusOfMem, staffAdj ? (bd: string) => staffAdj(r.m.id, bd) : null);
        const dayRows = storeMode?.storeIds.has(r.m.store_id) ? staffStoreModeDayRowsOf(dayRows0, r.days, storeMode.shifts, r.m.id, todayBiz) : dayRows0; // ★#273: 確定シフトから作った日も表に（サマリの実働と時給分を揃える）
        const att = mig0192On() && scope === "store"; // ★0192 ★1／M-38: 店の修正・確定・退勤の取消
        const paid = paidByStore[r.m.store_id] ?? null; // ★M-130: この店・この月の支払い記録（0200）
        // ★0200 フラグ便（2026-11-10）: 支払い済みの月は確定済みと同じに扱う（DB も 'paid period' で解除・再確定を拒む）。
        //   デモは勤怠の確定（staff_attendance_locks）を reset で読み込まない＝支払い記録だけの月が「未確定＋確定ボタン」に見えて押すと弾かれる食い違いを画面で起こさない。
        const monthLocked = lockedStores.has(r.m.store_id) || !!paid;
        const storeFrozen = rows.some((x) => x.m.store_id === r.m.store_id && !!frozen[x.m.id]); // ★r3 107: この店・この月の確定額の行が 1 つでもあるか
        const punchMarks = mig0367On() && scope === "store" ? punchMarksOf((punches as (StaffPunch & Omit<PunchMarkRow, "cast_id">)[]).filter((p) => p.membership_id === r.m.id).map((p) => ({ ...p, cast_id: p.biz_date }))) : null; // ★0367（紙の 3-3）: 日ごとの印（キャストと同じ字・同じ関数・鍵＝営業日）
        const todayOutRow = dayRows.find((d) => d.bizDate === todayBiz && !!d.outHm) ?? null;
        const openDay = (d: { bizDate: string; inHm: string | null; outHm: string | null }) => setDayEdit({ mem: r.m.id, date: d.bizDate, punches: false, inHm: d.inHm ?? "", outHm: d.outHm ?? "", status: statusOfMem[d.bizDate] ?? "", note: "" });
        const saveDay = async () => {
          if (!dayEdit || attBusy) return;
          const inIso = dayEdit.punches && dayEdit.inHm.trim() ? staffHmToIso(dayEdit.date, dayEdit.inHm) : null;
          const outIso = dayEdit.punches && dayEdit.outHm.trim() ? staffHmToIso(dayEdit.date, dayEdit.outHm) : null;
          if (dayEdit.punches && ((dayEdit.inHm.trim() && !inIso) || (dayEdit.outHm.trim() && !outIso))) { setAttMsg({ kind: "error", text: "出勤・退勤の時刻を選んでください" }); return; } // ★便 A M-67: TimePicker の値
          setAttBusy(true); setAttMsg(null);
          const { error } = await supabase.rpc("staff_attendance_set", { p_membership_id: dayEdit.mem, p_biz_date: dayEdit.date, p_punches: dayEdit.punches === true, p_in: inIso, p_out: outIso, p_status: dayEdit.status || null, p_note: dayEdit.note });
          setAttBusy(false);
          if (error) { const m = error.message; setAttMsg({ kind: "error", text: m.includes("confirmed") ? "この月は確定済みです（解除は店長以上）" : m.includes("bad time") ? "時刻が営業日に合いません（退勤は出勤より後・24 時間以内）" : isOpenBreakErr(m) ? OPEN_BREAK_JA /* ★門 17（0320） */ : `保存に失敗: ${rpcErrJa(m)}` }); return; }
          setDayEdit(null); setAttMsg({ kind: "success", text: "勤怠を保存しました" }); await load();
        };
        const confirmMonth = async (lock: boolean) => {
          if (attBusy) return; setAttBusy(true); setAttMsg(null);
          // ★0194（裁定445 ①②）: 確定のときは店の全員分の確定額（内訳つき）を同じ RPC で送る＝同一トランザクションで凍結（時給制は RPC が再計算して一致を確認）。解除は従来どおり（額も消える）
          const p_labor = mig0194On() && lock ? rows.filter((x) => x.m.store_id === r.m.store_id && x.contract && x.pay).map((x) => staffLaborRowOf(x.m.id, x.contract!, x.pay!)) : null;
          const { error } = await supabase.rpc("staff_attendance_confirm", { p_store_id: r.m.store_id, p_period: month, p_lock: lock === true, ...(p_labor ? { p_labor } : {}) });
          // ★0237（#101）・決め 3（2026-11-28 Agoora）: 月給・日給の検算（'labor mismatch: monthly／daily'）で断られたときは、契約を読み直して「どの人の・何が合わないか」を出す（例外の文に人の名前は無い）。読めなければ従来の文
          const mismatchJa = error && p_labor ? await laborMismatchJaOf(error.message, p_labor) : null;
          setAttBusy(false);
          if (error) { setAttMsg({ kind: "error", text: error.message.includes("forbidden") ? (lock ? "権限がありません（自店の店長以上）" : "権限がありません（自店の店長以上）") : error.message.includes("period not ended") ? STAFF_MONTH_OPEN_NOTE /* ★0232 */ : error.message.includes("labor mismatch") ? (mismatchJa ?? `確定額の再計算が合いません（画面を読み直してからもう一度）: ${error.message}`) : `失敗: ${rpcErrJa(error.message)}` }); if (mismatchJa) await load(); return; }
          setAttMsg({ kind: "success", text: lock ? `${month.replace("-", "/")} のスタッフ勤怠を確定しました` : "確定を解除しました" }); await load();
        };
        // ★M-130（裁定471）: 支払い済みにする（店長以上・確定済みの月だけ）／取消（店長以上）＝staff_labor_mark_paid／unmark（冪等キーは開くたびに 1 つ）
        const markPaid = async () => {
          if (!payForm || attBusy) return;
          setAttBusy(true); setAttMsg(null);
          const { error } = await supabase.rpc("staff_labor_mark_paid", { p_store_id: payForm.storeId, p_period: month, p_paid_on: payForm.paidOn, p_method: payForm.method, p_idem_key: payForm.idem, p_note: null });
          setAttBusy(false);
          if (error) { setAttMsg({ kind: "error", text: error.message.includes("not confirmed") ? "先にこの月を確定してください" : error.message.includes("already paid") ? "この月は支払い済みです" : "支払い済みにできませんでした: " + errJa(error.message) }); return; }
          setPayForm(null); setAttMsg({ kind: "success", text: month.replace("-", "/") + " のスタッフ給与を支払い済みにしました（月報の経費一覧に支払い記録）" }); await load();
        };
        const unmarkPaid = async () => {
          if (attBusy || !window.confirm(month.replace("-", "/") + " の支払い済みを取り消しますか（月報の経費一覧の支払い記録も消えます）")) return;
          setAttBusy(true); setAttMsg(null);
          const { error } = await supabase.rpc("staff_labor_unmark_paid", { p_store_id: r.m.store_id, p_period: month });
          setAttBusy(false);
          if (error) { setAttMsg({ kind: "error", text: "取り消せませんでした: " + errJa(error.message) }); return; }
          setAttMsg({ kind: "success", text: "支払い済みを取り消しました" }); await load();
        };
        const cancelOut = async () => {
          if (attBusy || !window.confirm(`${r.name} の今日の退勤（${punchHmLabelOf(todayOutRow?.outHm, stCutoff[r.m.store_id])}）を取り消して勤務中に戻しますか`)) return;
          setAttBusy(true); setAttMsg(null);
          const { error } = await supabase.rpc("staff_punch_cancel_out", { p_membership_id: r.m.id });
          setAttBusy(false);
          if (error) { setAttMsg({ kind: "error", text: error.message.includes("not out") ? "今日の最後の打刻が退勤ではないため取り消せません" : error.message.includes("confirmed") ? "この月は確定済みです" : `取り消しに失敗: ${rpcErrJa(error.message)}` }); return; }
          setAttMsg({ kind: "success", text: `${r.name} の今日の退勤を取り消しました` }); await load();
        };
        const c = r.contract as (StaffContract & { pay_kind?: string | null; monthly?: number | null; daily?: number | null }) | null;
        const hourly = (c?.pay_kind ?? (c && c.hourly > 0 ? "hourly" : "monthly")) === "hourly";
        const timePay = dayRows.reduce((a, d) => a + (staffDayPayOf(c, d) ?? 0), 0);
        const title = <>{r.name} の勤怠（{r.store}・{month.replace("-", "/")}）<span className="nox-stpill" style={{ marginLeft: 6 }} data-staff-pay-head="1">{staffPayHeadOf(c)}</span></>;
        const table = (
          <div data-staff-daily={r.m.id}>
            <p className="num" style={{ ...t.sub, margin: "0 0 6px" }} data-staff-daily-total={`${r.days.length}:${r.days.reduce((a, d) => a + d.minutes, 0)}`}>出勤 {dayRows.filter((d) => d.inHm || d.basis === "shift").length} 日・実働 {hmOf(r.days.reduce((a, d) => a + d.minutes, 0))}{hourly ? <>・時給分 {yen(timePay)}</> : <>・時給分 —（{staffPayHeadOf(c)}）</>}</p>
            <div className="nox-kintai-scroll" style={{ overflowX: "auto", maxWidth: "100%" }}><table className="nox-table nox-kintai-table" style={{ width: "100%" }}>
              <KintaiHead withPay={false} wageOnly={hourly} />{/* ★便 A M-68: 時給制だけ「時給分」列（キャストの金額列と同じ位置） */}
              <tbody>{dayRows.map((d) => <KintaiRow key={d.bizDate} r={d} marks={punchMarks?.get(d.bizDate)} cutoffHm={stCutoff[r.m.store_id]} withBy={false} withPay={false} wageCell={hourly ? staffDayPayOf(c, d) : undefined} onEdit={att && !monthLocked ? (row) => openDay(row) : null} onFix={null} onConfirmShift={null} />)}</tbody>
              <tfoot><tr><td colSpan={9} style={{ ...t.td, fontWeight: 800 }}>日計の合計（時給分）</td>{/* ★便 A M-68: 右の列＝「時給分」列の合計 */}<td className="num" style={{ ...t.td, textAlign: "right", fontWeight: 800 }} data-staff-daily-pay={hourly ? timePay : ""}>{hourly ? yen(timePay) : "—"}</td></tr></tfoot>
            </table></div>
            {att ? (/* ★0192 ★1／M-38 */
              <div data-staff-att="0192" style={{ display: "grid", gap: 8, marginTop: 8 }}>
                <div className="nox-actions" data-staff-att-actions="1">{/* ★M-63（2026-11-04 Agoora 実機）: 「＋ 日を追加・修正」「この月を確定」は左右端ではなく 2 つ並べて中央（.nox-actions の既定＝裁定242／教訓122・間隔 gap 8 は既存のボタン群と同じ・marginLeft:auto を外す） */}
                  {monthLocked ? <span className="nox-stpill" data-staff-att-locked="1">この月は確定済み</span> : <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-staff-att-add="1" disabled={attBusy} onClick={() => openDay({ bizDate: todayBiz <= monthLastDayOf(month) ? todayBiz : monthLastDayOf(month) /* ★278: 前の月を表示している時は、その月の末日から（今日は表示している月の外） */, inHm: null, outHm: null })}>＋ 日を追加・修正</button>}
                  {!monthLocked && todayOutRow && <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-staff-cancel-out="1" disabled={attBusy} onClick={() => void cancelOut()}>今日の退勤を取り消す</button>}
                  {monthLocked && paid && (/* ★M-130: 支払い済みの印＋取消（店長以上）＝キャスト報酬の支払済みと同じピル */
                    <><span className="nox-runbadge paid" data-staff-paid={paid.paid_on}>支払済 {paid.paid_on.slice(5).replace("-", "/")}・{STAFF_PAY_METHOD_LABEL[paid.method]}</span>
                    <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-staff-unpaid="1" disabled={attBusy} onClick={() => void unmarkPaid()}>支払い済みを取り消す</button></>)}
                  {mig0200On() && staffPayMarkableOf({ managerUp: att, locked: monthLocked, paid: !!paid }) && !storeFrozen && <span style={{ ...t.sub, fontSize: 11.5 }} data-staff-pay-nofrozen="1">{STAFF_PAY_NO_FROZEN_NOTE}</span>}{/* ★r3 107 */}
                  {mig0200On() && staffPayMarkableOf({ managerUp: att, locked: monthLocked, paid: !!paid }) && storeFrozen && <button type="button" style={{ ...t.btnGold, ...t.btnSm }} data-staff-mark-paid="1" disabled={attBusy} onClick={() => setPayForm({ storeId: r.m.store_id, paidOn: todayBiz, method: "transfer", idem: crypto.randomUUID() })}>支払い済みにする</button>}
                  {monthLocked
                    ? (staffUnlockableOf({ locked: monthLocked, paid: !!paid }) ? <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} data-staff-att-unlock="1" disabled={attBusy} onClick={() => { if (window.confirm(STAFF_UNLOCK_CONFIRM(month))) void confirmMonth(false); }}>確定を解除</button> : <span style={{ ...t.sub, fontSize: 11.5 }} data-staff-unlock-blocked="1">{STAFF_PAID_UNLOCK_NOTE}</span>)
                    : month >= todayBiz.slice(0, 7) /* ★0232（食い違い #106）: 今月と先の月は確定させない（月の途中で確定すると、店の端末のスタッフの打刻が月末まで止まる・関数も 'period not ended' で断る） */
                      ? <span style={{ ...t.sub, fontSize: 11.5 }} data-staff-att-month-open="1">{STAFF_MONTH_OPEN_NOTE}</span>
                      : <button type="button" style={{ ...t.btnGold, ...t.btnSm }} data-staff-att-lock="1" disabled={attBusy} onClick={() => { if (window.confirm(`${month.replace("-", "/")} のスタッフ勤怠を確定しますか（以後この月の修正・取消はできません。確定した月は、店の端末でスタッフの打刻もできません）`)) void confirmMonth(true); }}>この月を確定</button>}
                </div>
                {payForm && payForm.storeId === r.m.store_id && (/* ★M-130: 支払い済みにする（支払日・方法＝現金／振込）＝キャスト報酬の支払済みと同じ確認の型・額は確定額の合計（RPC が数える） */
                  <Modal onClose={() => { if (!attBusy) setPayForm(null); }} maxWidth={420}>
                  <div data-staff-pay-form="1" style={{ display: "grid", gap: 10, padding: "4px 2px" }}>
                    <h3 style={{ ...t.cardTitle, margin: 0 }}>{month.replace("-", "/")} のスタッフ給与を支払い済みにします</h3>
                    <p style={{ ...t.sub, margin: 0, lineHeight: 1.7 }}>額は確定額の合計（総支給・事業主負担の社保は含めません）。月報の経費一覧に「給与（スタッフ）」の支払い記録を 1 行出します（利益には含めません）。</p>
                    <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>支払日</span><DatePicker value={payForm.paidOn} onChange={(v) => setPayForm({ ...payForm, paidOn: v })} todayYmd={todayBiz} ariaLabel="支払日" width={220} testId="staff-paid-on" /></label>
                    <div style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>支払方法</span>
                      <SegSelect value={payForm.method} onChange={(v) => setPayForm({ ...payForm, method: v === "cash" ? "cash" : "transfer" })} options={[["transfer", "振込"], ["cash", "現金"]]} ariaLabel="支払方法" /></div>
                    {attMsg && <Message kind={attMsg.kind} style={{ margin: 0 }}>{attMsg.text}</Message>}
                    <div className="nox-actions">
                      <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={attBusy} onClick={() => setPayForm(null)}>やめる</button>
                      <button type="button" style={{ ...t.btnGold, ...t.btnSm }} data-staff-pay-submit="1" disabled={attBusy || !payForm.paidOn} onClick={() => void markPaid()}>{attBusy ? "処理中…" : "支払い済みにする"}</button>
                    </div>
                  </div>
                  </Modal>
                )}
                {dayEdit && dayEdit.mem === r.m.id && (/* ★便 A M-67: 日の修正はモーダル（キャストの勤怠の修正と同じ型＝営業日は DatePicker・出勤／退勤は TimePicker・区分はボタン群・キャンセル／保存は中央） */
                  <Modal onClose={() => { if (!attBusy) setDayEdit(null); }} maxWidth={460} scroll>
                  <div data-staff-day-edit={dayEdit.date || "new"} style={{ display: "grid", gap: 8, padding: "4px 2px" }}>
                    <h3 style={{ ...t.cardTitle, margin: 0 }}>{r.name}：{dayEdit.date ? `${Number(dayEdit.date.slice(5, 7))}/${Number(dayEdit.date.slice(8, 10))} の修正` : "日を追加・修正"}</h3>
                    <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>営業日</span><DatePicker value={dayEdit.date} onChange={(v) => setDayEdit({ ...dayEdit, date: v })} min={`${month}-01`} /* ★278（B13）: 表示している月の 1 日から（前の月は月を替えてから直す） */ max={todayBiz <= monthLastDayOf(month) ? todayBiz : monthLastDayOf(month)} /* ★278（12/8 の下書き）: 表示している月の末日と今日の早い方まで（旧＝今日まで＝前の月の表から今の月の日も保存でき、この表に出なかった） */ todayYmd={todayBiz} ariaLabel="営業日" width={220} testId="staff-day-date" /></label>
                    <label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontSize: 12.5 }}><input type="checkbox" checked={dayEdit.punches} onChange={(e) => setDayEdit({ ...dayEdit, punches: e.target.checked })} />打刻を差し替える（下の出勤・退勤で置き換え・空欄は打たない）</label>
                    {dayEdit.punches && (
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <label style={{ display: "grid", gap: 3 }} data-staff-day-in="1"><span style={t.fieldLabel}>出勤</span><TimePicker value={dayEdit.inHm} onChange={(v) => setDayEdit({ ...dayEdit, inHm: v })} step={15} maxHour={47} punch dayStart={stCutoff[r.m.store_id]} /* ★275（B13）: 0 時以降に始まった勤務＝24〜47 時（退勤と同じ域・営業日の 0:00＋h＝staffHmToIso）。営業日の外は関数が 'bad time' */ ariaLabel="出勤" placeholder="打刻なし" width="100%" /></label>
                        <label style={{ display: "grid", gap: 3 }} data-staff-day-out="1"><span style={t.fieldLabel}>退勤</span><TimePicker value={dayEdit.outHm} onChange={(v) => setDayEdit({ ...dayEdit, outHm: v })} step={15} maxHour={47} after={dayEdit.inHm || null} punch dayStart={stCutoff[r.m.store_id]} ariaLabel="退勤" placeholder="打刻なし" width="100%" /></label>
                      </div>
                    )}
                    <div style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>区分</span>
                      <SegSelect value={dayEdit.status} onChange={(v) => setDayEdit({ ...dayEdit, status: isStaffDayStatus(v) ? v : "" })} options={[["", "（なし）"], ...(Object.keys(STAFF_DAY_STATUS_LABEL) as StaffDayStatus[]).map((v) => [v, STAFF_DAY_STATUS_LABEL[v]] as const)]} ariaLabel="区分" wrap /></div>
                    <label style={{ display: "grid", gap: 3 }}><span style={t.fieldLabel}>メモ（200 字まで・監査に残ります）</span><input value={dayEdit.note} maxLength={200} onChange={(e) => setDayEdit({ ...dayEdit, note: e.target.value })} style={t.input} /></label>
                    {mig0214On() && (() => { /* ★35（12/8 小さい物）: 休憩の直し（出勤の打刻がある日だけ・キャストの勤怠の表と同じ部品・break_set に membership_id）。要対応の「勤怠の表で直せます」をスタッフでも本当にする */
                      const d0 = dayRows.find((d) => d.bizDate === dayEdit.date);
                      if (!dayEdit.date || !d0?.inHm || d0.basis === "shift") return null;
                      const spans = breakEditSpansOf(breakDayViewOf({ bizDate: dayEdit.date, breaks: staffBreaks.filter((b) => b.membershipId === r.m.id && b.bizDate === dayEdit.date), outHm: d0.outHm ?? null, todayBiz, counted: false }));
                      return <div data-staff-break-edit={dayEdit.date}><BreakEdit key={`${r.m.id}|${dayEdit.date}`} membershipId={r.m.id} bizDate={dayEdit.date} spans={spans} onSaved={(m) => { setDayEdit(null); setAttMsg({ kind: "success", text: m }); void load(); }} /></div>;
                    })()}
                    {attMsg && <Message kind={attMsg.kind} style={{ margin: 0 }}>{attMsg.text}</Message>}
                    <div className="nox-actions" data-staff-day-actions="1">
                      <button type="button" style={{ ...t.btnGhost, ...t.btnSm }} disabled={attBusy} onClick={() => setDayEdit(null)}>キャンセル</button>
                      <button type="button" style={{ ...t.btnGold, ...t.btnSm }} data-staff-day-save="1" disabled={attBusy || !dayEdit.date} onClick={() => void saveDay()}>保存</button>
                    </div>
                  </div>
                  </Modal>
                )}
                {attMsg && <Message kind={attMsg.kind} style={{ margin: 0 }}>{attMsg.text}</Message>}
                <p style={{ ...t.sub, margin: 0 }}>日計＝時給×実働（時給制だけ・月給／日給は —）。日付を押すとその日を修正できます（打刻の差し替え・当欠／遅刻／早退）。月を確定すると以後の修正と退勤の取消はできません（解除は店長以上）。</p>
              </div>
            ) : <p style={{ ...t.sub, margin: "6px 0 0" }}>日計＝時給×実働（時給制だけ・月給／日給は —）。</p>}
          </div>);
        return narrow
          ? <BottomSheet onClose={() => setDailyMem(null)} title={title} testId="staff-kintai">{table}</BottomSheet>
          : <section className="nox-cardtop" style={{ ...t.card, marginTop: 12 }}><div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}><h3 style={{ ...t.cardTitle, margin: 0 }}>{title}</h3><button type="button" style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }} onClick={() => setDailyMem(null)}>閉じる</button></div>{table}</section>;
      })()}
      {scope === "store" && !daily && ( /* ★字の便 4（483 の一部・相談役 12/14 夕）: この案内は勤怠（daily）の頁では出さない＝daily で行を押すと開くのは日ごとの勤怠の表で、源泉区分の窓ではない */
        <div style={{ marginTop: 12 }}>
          {/* ★便 P174 T-7（356）: 確定（staff_payroll_runs）は書込 RPC が無い＝0175＝押せないボタンは置かず状況だけ（教訓25） */}
          {/* ★裁定449（2026-11-04・相談役）: スタッフ給与 run の作成の口は作らない＝run の状態は画面に出さず DB だけ残す（staff_payroll_runs の読取は Withholding432Panel の editable の判定に残す）。確定額 staff_labor_confirmed が実質の確定 */}
          <p style={{ ...t.sub, margin: "6px 0 0", lineHeight: 1.6 }}>打刻は店の端末（タブレット）から。支給見込みは雇用＝時給×実働（月給は月額）、委託＝{mig0188On() ? "源泉区分（既定は対象外＝源泉なし・ホステス等なら 10.21%）で計算した額" : "源泉 10.21% を引いた額"}です。{mig0183On() ? `行を押すと源泉区分・額の指定・社員の控除を入れられます。${WITHHOLDING_ADVICE_NOTE}` : ""}</p>
        </div>
      )}
    </section>
  );
}
