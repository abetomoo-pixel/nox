// ★0172（裁定356・便 P172・2026-10-16）: スタッフの勤怠・報酬の純関数（DB を知らない）。
//   器＝staff_contracts（契約区分 employee／parttime／contractor・時給・固定手当・税区分 甲／乙・委託の源泉率＝既定 0）・staff_punches（in／out・営業日）。
//   雇用（employee／parttime）＝時給×実働＋固定手当・源泉＝税額表（器なし＝起票113・第 2 期）＝0。
//   委託（contractor）＝時給×実働（時給 0 なら 固定手当＝日額×出勤日数）・源泉率＝T11（税理士）回答待ち＝既定 0＝contracts.withholding_rate が 0 のまま。
//   staff_payroll_runs への確定は器のみ（第 2 期）。丸め＝円未満切捨（floorYen）。

import { floorYen, withholding1021Of } from "../money"; // ★裁定431 ②
import { dayWindowOf, minOfBizDay, type DayAdj } from "../punch/day-window"; // ★0213／0214
import { monthRangeOf } from "../month"; // ★便 X13-H H-9: 暦月の日付は 1 か所で
import { autoWithholdingOf, effectiveWithholdingOf, employeeDeductionLinesOf, WITHHOLDING_KIND_SHORT, type EmployeeDeductionRow, type WithholdingKind } from "../payroll/withholding-kind"; // ★裁定432

export type StaffContractKind = "employee" | "parttime" | "contractor";
/** ★0195（M-80 追記②・2026-11-05）: 名称つきの固定手当（staff_allowances の 1 行＝月額） */
export type StaffAllowance = { name: string; amount: number };
export type StaffContract = {
  membership_id: string;
  contract_kind: StaffContractKind;
  hourly: number;
  fixed_allowance: number;
  tax_class: "甲" | "乙" | null;
  withholding_rate?: number; // %（委託・既定 0＝T11 待ち）★0188（裁定434）: フラグ true では読まない（列は残るが画面から消す＝源泉は区分 withholding_kind で・委託スタッフの既定 none）
  allowances?: readonly StaffAllowance[]; // ★0195（M-80 追記②）: 名称つきの固定手当（staff_allowances・is_active）＝雇用の月の支給に fixed_allowance と合わせて加える（無ければ従来と同値）
  /** ★0237（#101・段ウ）: 給与の形（staff_contracts.pay_kind＝hourly／monthly／daily／monthly_fixed）と月額・日額。'hourly'（列の既定）・未指定は従来の式のまま */
  pay_kind?: string | null;
  monthly?: number | null;
  daily?: number | null;
};
/** ★0195: 名称つきの固定手当の合計（行が無ければ 0＝従来と同値） */
export const staffAllowanceSumOf = (c: { allowances?: readonly StaffAllowance[] | null }): number => (c.allowances ?? []).reduce((a, x) => a + (x.amount > 0 ? x.amount : 0), 0);
export type StaffAllowanceRow = { membership_id: string; name: string; amount: number };
/** ★0195: staff_allowances の行（RLS で読めた分）を契約に付ける（純関数） */
export function attachStaffAllowances<T extends { membership_id: string }>(contracts: readonly T[], rows: readonly StaffAllowanceRow[] | null | undefined): (T & { allowances: StaffAllowance[] })[] {
  const by = new Map<string, StaffAllowance[]>();
  for (const r of rows ?? []) (by.get(r.membership_id) ?? by.set(r.membership_id, []).get(r.membership_id)!).push({ name: r.name, amount: r.amount });
  return contracts.map((c) => ({ ...c, allowances: by.get(c.membership_id) ?? [] }));
}
export type StaffPunch = { membership_id: string; biz_date: string; kind: "in" | "out"; punched_at: string };

export const STAFF_CONTRACT_LABEL: Record<StaffContractKind, string> = { employee: "正社員", parttime: "アルバイト", contractor: "業務委託" };
export const isStaffEmployment = (k: StaffContractKind): boolean => k !== "contractor";

export type StaffDayHours = { bizDate: string; minutes: number; open: boolean; /** ★0214（G3）: 閉じていない休憩のまま退勤がある日（休憩開始〜退勤を休憩にした）＝要対応。ある日だけ true（無い日はキーなし＝旗 false の今と同じ形） */ openBreak?: true };
/** 営業日ごとに in→out を順に対にして実働分数（out の無い日は open＝0 分・out が先に来た行は無視） */
/** ★0213／0214（相談役 11/25）: dayAdj（営業日 → 丸めと休憩）がある日は、in→out の対ごとに日の窓（丸めてから休憩で割る＝キャストと同じ関数）で数える。null・無い日は今の式（ミリ秒の差の切り捨て）のまま */
export function staffHoursOf(punches: readonly StaffPunch[], dayAdj?: ((bizDate: string) => DayAdj | null) | null): StaffDayHours[] {
  const byDate = new Map<string, StaffPunch[]>();
  for (const p of punches) (byDate.get(p.biz_date) ?? byDate.set(p.biz_date, []).get(p.biz_date)!).push(p);
  const out: StaffDayHours[] = [];
  for (const [bizDate, rows] of [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    const sorted = [...rows].sort((a, b) => Date.parse(a.punched_at) - Date.parse(b.punched_at));
    let minutes = 0; let inAt: number | null = null; let open = false; let openBreak = false;
    const adj = dayAdj?.(bizDate) ?? null; let inIso: string | null = null;
    for (const p of sorted) {
      const ts = Date.parse(p.punched_at);
      if (p.kind === "in") { inAt = ts; inIso = p.punched_at; continue; }
      if (inAt !== null) {
        if (adj && inIso) { const a0 = minOfBizDay(inIso, bizDate), b0 = minOfBizDay(p.punched_at, bizDate); const w = dayWindowOf(a0, b0, { ...adj, breaks: adj.breaks.filter((br) => br.endMin !== null || (br.startMin >= a0 && br.startMin < b0)) }); /* ★G3: 閉じていない休憩はその休憩が始まった対だけ（休憩開始〜その対の退勤）＝中抜けの後の対を丸ごと休憩にしない */ minutes += w ? w.workMin : 0; if (w?.openBreak) openBreak = true; } // ★0213／0214（G3: 閉じ忘れの休憩の日を印に）
        else minutes += Math.max(0, Math.floor((ts - inAt) / 60_000));
        inAt = null;
      }
    }
    if (inAt !== null) open = true;
    out.push({ bizDate, minutes, open, ...(openBreak ? { openBreak: true as const } : {}) });
  }
  return out;
}

/** ★0214（相談役 11/25 の G3）: 閉じていない休憩のまま退勤がある営業日（キャストの openBreakDates と同じ見方＝人と営業日で束ね・休憩開始〜退勤を休憩） */
export const staffOpenBreakDatesOf = (days: readonly StaffDayHours[]): string[] => days.filter((d) => d.openBreak).map((d) => d.bizDate).sort();

export type StaffPayResult = {
  kind: StaffContractKind;
  days: number;         // 出勤日数（in のある営業日）
  minutes: number;      // 実働分（対になった分だけ）
  timePay: number;      // 時給×実働（時間単位＝分／60・円未満切捨）
  fixed: number;        // 固定手当（雇用＝期の定額・委託で時給 0 なら 日額×日数）
  gross: number;
  /** ★0237（#101）: 月給・月額固定＝月額／日給＝日額×日数（給与の形がその 3 つの契約だけキーを持つ） */
  base?: number;
  withholding: number;  // 雇用＝税額表（器なし＝0）・委託＝gross×率（既定 0）
  net: number;
  withholdingNote: string;
  /** ★裁定432（opts.kind を渡したときだけ）: 区分・自動額・社員の控除（入れた行だけ） */
  withholdingKind?: WithholdingKind;
  withholdingAuto?: number;
  withholdingOverride?: number;
  employeeDeductions?: { label: string; amount: number; kind: string }[];
  employeeDeductionTotal?: number;
};
/** ★便 X13-H H-12: 委託の源泉率（報酬・料金＝10.21%） */
export const STAFF_CONTRACTOR_RATE = 10.21;
/** 契約の 1 行表示（雇用で時給 0・手当あり＝月給） */
export function staffContractLineOf(c: StaffContract): string {
  const yen = (n: number) => "¥" + n.toLocaleString();
  const head = STAFF_CONTRACT_LABEL[c.contract_kind];
  // ★2026-11-28（相談役 21:45・文だけの直し）: 給与の形が月給・月額固定・日給の契約は、その額を出す（前は「正社員・時給 ¥0」「業務委託・時給 ¥0」）。
  //   読む額は staffPayOf と同じ（月額＝monthly・無ければ旧データの fixed_allowance／日額＝daily・無ければ fixed_allowance）。手当は足さない形（決め 3）なので出さない。額の計算は変えない。時給（列の既定）・未指定は下の今までの文のまま
  if (c.pay_kind === "monthly" || c.pay_kind === "monthly_fixed") return `${head}・${c.pay_kind === "monthly" ? "月給" : "月額固定"} ${yen(c.monthly ?? c.fixed_allowance)}`;
  if (c.pay_kind === "daily") return `${head}・日給 ${yen(c.daily ?? c.fixed_allowance)}`;
  if (isStaffEmployment(c.contract_kind) && c.hourly === 0 && c.fixed_allowance > 0) return `${head}・月給 ${yen(c.fixed_allowance)}`;
  const allow = c.fixed_allowance + staffAllowanceSumOf(c); // ★0195: 名称つきの行も合わせて 1 つの額
  return `${head}・時給 ${yen(c.hourly)}${allow ? `・手当 ${yen(allow)}` : ""}`;
}
export function staffPayOf(contract: StaffContract, days: readonly StaffDayHours[], opts?: { kind: WithholdingKind; override?: number | null; deductions?: readonly EmployeeDeductionRow[] }): StaffPayResult {
  const minutes = days.reduce((s, d) => s + d.minutes, 0);
  const employment = isStaffEmployment(contract.contract_kind);
  // ★0237（#101・段ウ）: 給与の形が月給・月額固定・日給の契約は、時給×実働と固定手当ではなく月額・日額で（月報の原価 staffLaborOf と同じ定義）。
  //   月給・月額固定＝月額（monthly・無ければ旧データの fixed_allowance）・当欠でも減らさない（labor.ts の注と同じ・決めは decisions_payroll_1127.md）・名称つきの手当は足さない（原価と同じ）。
  //   日給＝日額×実働のある営業日（minutes > 0＝原価と同じ数え方）。'hourly'（列の既定）・未指定の契約は下の従来の式のまま（1 バイト同値）。
  const pk = contract.pay_kind;
  const fixedPay = pk === "monthly" || pk === "monthly_fixed" || pk === "daily";
  const workDays = pk === "daily" ? days.filter((d) => d.minutes > 0).length : days.length;
  const timePay = fixedPay ? 0 : floorYen((contract.hourly * minutes) / 60);
  const base = !fixedPay ? 0 : pk === "daily" ? (contract.daily ?? contract.fixed_allowance) * workDays : (contract.monthly ?? contract.fixed_allowance);
  const fixed = fixedPay ? 0 : employment ? contract.fixed_allowance + staffAllowanceSumOf(contract) : contract.hourly > 0 ? 0 : contract.fixed_allowance * workDays; // ★0195: 雇用＝1 本＋名称つきの行（行が無ければ従来と 1 バイト同値）
  const gross = timePay + fixed + base; // ★0237: base＝月額・日額×日数（時給の契約は 0）
  // ★便 X13-H H-12 ③: 委託＝源泉 10.21%（率が未設定＝0 の契約も 10.21% で見込み）・雇用＝甲欄／乙欄（見込みは源泉 0＝確定時に計算）
  const rate = employment ? 0 : (contract.withholding_rate ?? 0) > 0 ? (contract.withholding_rate ?? 0) : STAFF_CONTRACTOR_RATE;
  const withholding = employment ? 0 : rate === STAFF_CONTRACTOR_RATE ? withholding1021Of(gross) : floorYen((gross * Math.round(rate * 100)) / 10000); // ★裁定431 ②: 10.21% は整数（1021÷10000）
  const withholdingNote = employment ? `給与所得（${contract.tax_class ?? "乙"}欄・見込みは源泉 0）` : `委託（${rate}%）`;
  if (opts) { // ★裁定432（0183 ★4・フラグ配下）: 区分で計算（other_fee＝10.21% 定率・控除なし／manual＝計算しない・控除を手入力／none＝0）・指定額はその期だけ
    const auto = autoWithholdingOf(opts.kind, gross, 0);
    const wh = effectiveWithholdingOf(opts.kind, auto, opts.override);
    const lines = opts.kind === "manual" ? employeeDeductionLinesOf(opts.deductions) : [];
    const ded = lines.reduce((a, l) => a + l.amount, 0);
    const note = opts.kind === "manual" ? (lines.length ? `社員（控除 ${lines.length} 項目）` : "社員（控除 未入力）") : `${WITHHOLDING_KIND_SHORT[opts.kind]}${wh !== auto ? "・指定額" : ""}`;
    return { kind: contract.contract_kind, days: workDays, minutes, timePay, fixed, gross, withholding: wh, net: gross - wh - ded, withholdingNote: note, ...(fixedPay ? { base } : {}),
      withholdingKind: opts.kind, withholdingAuto: auto, ...(wh !== auto || typeof opts.override === "number" ? { withholdingOverride: wh } : {}), ...(lines.length ? { employeeDeductions: lines, employeeDeductionTotal: ded } : {}) };
  }
  return { kind: contract.contract_kind, days: workDays, minutes, timePay, fixed, gross, withholding, net: gross - withholding, withholdingNote, ...(fixedPay ? { base } : {}) };
}

/** 'YYYY-MM' → 営業日の範囲（暦月・両端） */
export function staffMonthRangeOf(month: string): { from: string; to: string } {
  const r = monthRangeOf(month);
  return { from: r.from, to: r.to };
}
export const hmOf = (minutes: number): string => `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;
