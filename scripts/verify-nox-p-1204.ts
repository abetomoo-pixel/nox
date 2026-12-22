/**
 * verify-nox-p-1204（束 P・12/4・DB を使わない）: 133（確定済みの月の日払いの取消を断る＝mig 0274 ★1）・277（同伴の日の遅刻を引かない）・275／278（スタッフの日の直しの時刻と日付）・
 *   66（プランの複製＝関数 comp_plan_duplicate・mig 0274 ★2）・8／9（プランの切替を月で選ぶ・2 つの入口の既定を翌月に＝裁定573-2・510）。
 */
import fs from "node:fs";
import { shortfallRowsOf } from "../lib/nox/payroll/shortfall";
import { matchPunches, type AttendanceStatus } from "../lib/nox/punch-match";
import { lateForPayOf } from "../lib/nox/shift/late";
import { attendanceWithDohanOf } from "../lib/nox/shift/dohan-mark";
import { planMonthDefaultOf, planMonthFromOf, planMonthLabelOf, planMonthRangeOf, planValidFromArgOf, ymAddOf } from "../lib/nox/cast/plan-switch";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// 133
const mig = src("supabase/migrations/0274_bundle_p.sql");
const dpc = mig.slice(mig.indexOf("CREATE OR REPLACE FUNCTION public.daily_pay_cancel"), mig.indexOf("-- ═══ ★2"));
check("p(1-1) 0274 ★1：paid の柵の直後に finalized の柵（'finalized period'）・ほかの柵は今のまま", dpc.includes("r.status = 'paid') then\n    raise exception 'paid period';") && dpc.indexOf("'paid period'") < dpc.indexOf("'finalized period'") && dpc.includes("r.status = 'finalized') then\n    raise exception 'finalized period';") && dpc.includes("raise exception 'already cancelled'") && dpc.includes("perform public.audit_log_write('daily_pay_cancel'"));
check("p(1-2) 133：断りの和文と窓の字", rpcErrJa("finalized period").includes("確定を解除") && src("components/nox/daily-pay-form.tsx").includes("確定済み・支払済みの月の分は取り消せません"));
// 277
const day = { bizDate: "2026-11-10", shiftId: "s1", startHm: "20:00", endHm: "24:00", inHm: "21:00", outHm: "23:00" };
const base = { hourlyByDate: { "2026-11-10": 3000 }, lateGraceMin: 10, employment: "雇用" as const };
const r0 = shortfallRowsOf({ ...base, days: [day] }), r1 = shortfallRowsOf({ ...base, days: [{ ...day, lateOff: true }] });
check("p(2-1) 277→Q6：遅刻を引かない日（lateOff）は遅刻を引かない・早上がりは今のまま（遅刻 60・早上がり 60 → 同伴の日は早上がり 60 だけ）", r0.length === 1 && r0[0].minutes_late === 60 && r0[0].minutes_early === 60 && r0[0].amount === 6000 && r1.length === 1 && r1[0].minutes_late === 0 && r1[0].minutes_early === 60 && r1[0].amount === 3000, JSON.stringify([r0, r1]));
check("p(2-2) 277→Q6：遅刻を引かない日で早上がりも無ければ行を出さない", shortfallRowsOf({ ...base, days: [{ ...day, outHm: "24:00", lateOff: true }] }).length === 0);
check("p(2-3) Q6：collect は打刻の照合の最終の区分が late でない日を lateOff にして shortfallDays に渡す", src("lib/nox/payroll/collect.ts").includes('lateOff: d.final.type !== "late" });'));
// 275／278
const sw = src("app/(manage)/staff/staff-work-panel.tsx");
check("p(3-1) 275：出勤の時刻は 24〜47 時も選べる（退勤と同じ域）・278：日付は表示している月の 1 日から", sw.includes('step={15} maxHour={47} punch dayStart={stCutoff[r.m.store_id]} /* ★275') && sw.includes("min={`${month}-01`} /* ★278") && !sw.includes('maxHour={23} ariaLabel="出勤"'));
// 66
check("p(4-1) 66：複製は関数 1 本（comp_plan_duplicate）・set_comp_plan で写す形はやめた・前借りの同意は写さない字", src("app/(manage)/master/cast-comp/plan/plan-board.tsx").includes('supabase.rpc("comp_plan_duplicate", { p_plan_id: sel.id, p_name: `${sel.name}のコピー` })') && !src("app/(manage)/master/cast-comp/plan/plan-board.tsx").includes("components は複製されません") && mig.includes("'advance_loan_agreed', false, 'advance_loan_agreed_at', null"));
check("p(4-2) 0274 ★2：列ごと写す（to_jsonb）・子の表 4 つ・owner だけ・名前の重複・監査", mig.includes("jsonb_populate_record(null::public.comp_plans, to_jsonb(v_src)") && ["plan_rate_bands", "comp_plan_components", "plan_norm_tiers", "plan_event_bonuses"].every((t) => mig.includes(`insert into public.${t}\n`)) && mig.includes("if public.auth_role() is distinct from 'owner' then raise exception 'forbidden'; end if;") && mig.includes("raise exception 'duplicate name'") && mig.includes("perform public.audit_log_write('comp_plan_duplicate'") && mig.includes("revoke execute on function public.comp_plan_duplicate(uuid, text) from public, anon;"));
// 8／9
const rg = planMonthRangeOf("2026-12-04", null), rg2 = planMonthRangeOf("2026-12-04", "2026-12-01"), rg3 = planMonthRangeOf("2026-12-04", "2026-11-16");
check("p(5-1) 8／9：月の形の純関数（翌月が既定・予約してある人はその次・下限は確定した期の翌日を含む月）", ymAddOf("2026-12", 1) === "2027-01" && planMonthLabelOf("2027-01") === "2027 年 1 月分から" && planMonthFromOf("2027-01") === "2027-01-01" && rg.min === "2026-12" && rg.max === "2027-12" && rg2.min === "2026-12" && rg3.min === "2026-12" && planMonthDefaultOf("2026-12-04", null, rg) === "2027-01" && planMonthDefaultOf("2026-12-04", "2027-01-01", rg) === "2027-02", JSON.stringify([rg, rg2, rg3]));
const cb = src("app/(manage)/casts/casts-board.tsx"), cs = src("app/(manage)/master/cast-comp/comp-sections.tsx");
check("p(5-2) 8／9：2 つの入口（キャストの画面の切替・割り当ての表）は月で選ぶ・既定はどちらも planMonthDefaultOf", cb.includes('<MonthStep value={planForm.from.slice(0, 7)}') && cb.includes("from: planMonthFromOf(planMonthDefaultOf(today,") && cs.includes("<MonthStep value={rowDate[c.id] || monthDefaultOf(c.id)}") && cs.includes("const validFrom = planMonthFromOf(rowDate[cid] || monthDefaultOf(cid));") && !cs.includes("<DatePicker value={rowDate[c.id]"));
check("p(5-4) ★9（裁定588・案）：割り当ての表の保存＝今の割り当てと同じ月なら p_valid_from に null（その場で上書き）・違う月なら月の 1 日（新しい行）・割り当てが無い人は月の 1 日",
  planValidFromArgOf("2026-12-01", "2026-12-01") === null && planValidFromArgOf("2027-01-01", "2027-01-01") === null && planValidFromArgOf("2026-12-01", "2026-12-15") === null
  && planValidFromArgOf("2027-01-01", "2026-12-01") === "2027-01-01" && planValidFromArgOf("2026-12-01", "2026-10-01") === "2026-12-01" && planValidFromArgOf("2027-01-01", null) === "2027-01-01" && planValidFromArgOf("2027-01-01", undefined) === "2027-01-01"
  && cs.includes("p_valid_from: mig0316On() ? validFrom : planValidFromArgOf(validFrom, cp?.valid_from) });") /* ★0316（門 10・食い違い 9）: 旗のときは月の 1 日をそのまま（同じ月はサーバが上書き）＝verify:nox-g10 (8) */ && !cs.includes("p_valid_from: validFrom || null"));
check("p(5-3) 月の部品：ボタン（select ではない）・字は折り返さない", src("components/ui/month-step.tsx").includes('aria-label="前の月"') && src("components/ui/month-step.tsx").includes('whiteSpace: "nowrap"') && !src("components/ui/month-step.tsx").includes("<select"));

// (6) ★版 2（相談役 12/4 16:17 の 3b＝N1 の写しで見つけた 2 つ）
check("p(6-1) 274 の注（休憩・丸めが効かない店）は赤（var(--bad)）・金色（gold2）でない", src("app/(manage)/master/break-punch-panel.tsx").includes('color: "var(--bad)" }} data-break-not-applied="1"') && src("app/(manage)/master/punch-round-panel.tsx").includes('color: "var(--bad)" }} data-punch-round-not-applied="1"')
  && !src("app/(manage)/master/break-punch-panel.tsx").includes('color: "var(--gold2)" }} data-break-not-applied') && !src("app/(manage)/master/punch-round-panel.tsx").includes('color: "var(--gold2)" }} data-punch-round-not-applied'));
check("p(6-2) スタッフの給与の「働き方を変更／登録」のボタンは中央（justifyContent center の枠の中）", src("app/(manage)/staff/staff-work-panel.tsx").includes('<div style={{ display: "flex", justifyContent: "center", width: "100%" }}>') && src("app/(manage)/staff/staff-work-panel.tsx").includes('data-staff-contract-edit="1">{r.contract ? "働き方を変更" : "働き方を登録"}</button></div>}'));

// (7) ★版 3（Q6・Agoora 12/4 18:14）: 今日タブ（lateForPayOf）と給与（打刻の照合の最終の区分 → collect の lateOff → shortfallRowsOf）が、全部の区分で同じ答え
//   確定シフト 20:00〜24:00・出勤の打刻 20:30（遅刻 30 分・猶予 10）・退勤 24:00・時給 3,000 円＝引くなら 1,500 円。区分 6 つ × 伝票の同伴 あり／なし＝12 通り
{
  const D0 = "2026-11-10"; const rows: string[] = []; let same = 0;
  const kinds: (AttendanceStatus | null)[] = [null, "late", "shukkin", "dohan", "absent", "off"];
  for (const st of kinds) for (const slip of [false, true]) {
    const today = lateForPayOf({ shiftStatus: "confirmed", attStatus: st, hasDohanSlip: slip, startHm: "20:00", inHm: "20:30", graceMin: 10 }) ?? 0;
    const att = attendanceWithDohanOf(st ? [{ date: D0, status: st as string }] : [], slip ? new Set([D0]) : new Set<string>(), (d) => ({ date: d, status: "shukkin" }));
    const m = matchPunches({ shifts: [{ bizDate: D0, start: "20:00", end: "24:00" }], punches: { [D0]: [{ kind: "in", at: "20:30" }, { kind: "out", at: "24:00" }] }, attendance: att.map((a) => ({ bizDate: a.date, status: a.status as AttendanceStatus })), config: { close: "24:00", lateGraceMin: 10 } });
    const fin = m.days[0].final.type;
    const sf = shortfallRowsOf({ ...base, days: [{ bizDate: D0, shiftId: "s1", startHm: "20:00", endHm: "24:00", inHm: "20:30", outHm: "24:00", lateOff: fin !== "late" }] });
    const payLate = sf[0]?.minutes_late ?? 0, yen = sf[0]?.amount ?? 0;
    if (today === payLate) same++;
    rows.push(`${st ?? "なし"}${slip ? "＋伝票の同伴" : ""}：今日タブ ${today}・最終 ${fin}・給与 ${payLate} 分 ${yen} 円・遅刻 ${m.lateN}・当欠 ${m.absentN}`);
  }
  check("p(7-1) Q6：区分 6 つ × 伝票の同伴 あり／なし の 12 通りで、今日タブの遅刻の分と給与の遅刻の控除の分が同じ", same === 12, rows.join(" ／ "));
  check("p(7-2) Q6：引くのは区分なし・区分 late（伝票の同伴なし）の 2 通りだけ＝30 分・1,500 円", rows.filter((r) => /給与 30 分 1500 円/.test(r)).length === 2 && rows[0].includes("給与 30 分 1500 円") && rows[2].includes("給与 30 分 1500 円"), rows.filter((r) => /給与 30 分/.test(r)).join(" ／ "));
  check("p(7-3) Q6：当欠（absent）の日は当欠 1・遅刻の控除 0（二重にならない）", rows[8].includes("給与 0 分 0 円") && rows[8].includes("当欠 1"), rows[8]);
}

// (8) ★版 3（相談役 12/4 18:14 の B）: staff_pattern_disable・enable の作り直し（mig 0274 の ★3 ★4）＝頭の柵・自分の会社に絞る（他社の id は在っても無くても not_found）
{ const m3 = mig.slice(mig.indexOf("CREATE OR REPLACE FUNCTION public.staff_pattern_disable"), mig.indexOf("CREATE OR REPLACE FUNCTION public.staff_pattern_enable")), m4 = mig.slice(mig.indexOf("CREATE OR REPLACE FUNCTION public.staff_pattern_enable"));
  for (const [nm, b] of [["disable", m3], ["enable", m4]] as const)
    check(`p(8) staff_pattern_${nm}：頭で auth_org_id() is null なら forbidden・行は org_id = auth_org_id() で引く・anon から revoke`, b.includes("if public.auth_org_id() is null then raise exception 'forbidden'; end if;") && b.includes("where id = p_pattern_id and org_id = public.auth_org_id();") && !b.includes("select * into r from public.staff_shift_patterns where id = p_pattern_id;") && b.includes(`revoke execute on function public.staff_pattern_${nm}(`)); }

// (9) ★版 4（相談役 12/5 04:40 の 2）: プランの切替の「切り替える／やめる」は自分の行で中央
{ const cb9 = src("app/(manage)/casts/casts-board.tsx"); const i9 = cb9.indexOf('<div style={{ display: "flex", gap: 8, justifyContent: "center", marginTop: 10 }} data-plan-switch-actions="1">'); const seg = i9 < 0 ? "" : cb9.slice(i9, cb9.indexOf("</div>", i9));
  check("p(9-1) プランの切替のボタン 2 つ（切り替える・やめる）は justifyContent center の行（data-plan-switch-actions）の中", i9 >= 0 && seg.includes("onClick={() => void savePlan(selCast)}>切り替える</button>") && seg.includes(">やめる</button>")); }

// ★108（12/8 小さい物）: スタッフの「確定を解除」にも確かめの窓（確定額も消える＝0237）
{ const sw108 = src("app/(manage)/staff/staff-work-panel.tsx");
  check("sm-108 確定を解除＝window.confirm（STAFF_UNLOCK_CONFIRM・「確定額も消えます」）を通ってから confirmMonth(false)・確かめなしで解除する所 0", sw108.includes("onClick={() => { if (window.confirm(STAFF_UNLOCK_CONFIRM(month))) void confirmMonth(false); }}>確定を解除</button>") && !sw108.includes("onClick={() => void confirmMonth(false)}") && sw108.includes("のスタッフ勤怠の確定を解除しますか（確定額も消えます。もう一度確定すると、その時の契約と勤怠で数え直します）") && /delete from public.staff_labor_confirmed/.test(src("supabase/migrations/0237_staff_pay_freeze.sql")));
}

if (fails.length) { console.log(`verify:nox-p-1204 NG ${fails.length}件`); for (const f of fails) console.log("- " + f); process.exit(1); }
console.log(`verify:nox-p-1204 OK ${pass} checks（束 P＝133・277・275／278・66・8／9）`);
