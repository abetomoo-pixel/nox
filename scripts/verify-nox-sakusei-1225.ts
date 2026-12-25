/* verify:nox-sakusei-1225（シフト作成の小さい便・相談役 12/25 16:20〜17:00・DB なし・書込 0）:
 *   ア 作成期間の「あ」（月をめくると作成期間も替わる）／イ 窓「作成期間を選ぶ」の近道の選んだ形／ウ 日付の行と曜日の行を上に止める。
 *   逆テスト（手動・1 回）: planPeriodForMonthOf の前半の行を消す→sk(1-2) 赤／writePeriodUrl(p) をめくりの所から外す→sk(2-1) 赤。 */
import fs from "node:fs"; import path from "node:path";
import { planAnchorForMonthOf, planAnchorOf, planHalfOf, planPeriodForMonthOf, planPeriodFromSearchOf, planPeriodOffMonthOf, planPresetOf, planShortcutOf, planStepOf, type PlanPeriod } from "../lib/nox/shift/plan-v6";
import { planEntryItemsOf, planWeekOf, type PlanEntryCtx } from "../lib/nox/shift/plan";
const src = (p: string) => fs.readFileSync(path.join(process.cwd(), p), "utf8").replace(/\r\n/g, "\n");
let pass = 0, ng = 0; const check = (l: string, ok: boolean, d?: unknown) => { if (ok) pass++; else { ng++; console.log(`  NG ${l}${d === undefined ? "" : "：" + JSON.stringify(d).slice(0, 400)}`); } };
const P = (from: string, to: string): PlanPeriod => ({ from, to }); const J = (x: unknown) => JSON.stringify(x);
const T = "2026-12-25", pb = src("app/(manage)/shift/plan-board.tsx"), sb = src("app/(manage)/shift/shift-board.tsx"), css = src("app/globals.css"), pd = src("app/(manage)/shift/plan-data.ts");
const to = (p: PlanPeriod, ym: string) => planPeriodForMonthOf(p, ym);

// (1) 紙のエの表の 5 行と、年をまたぐめくり
const DEC = P("2026-12-01", "2026-12-31"), JAN = P("2027-01-01", "2027-01-31");
check("sk(1-1) 月まるごと → めくった先の月まるごと（12 月 → 1 月・1 月 → 12 月・2 月は 28 日・うるう年は 29 日）", J(to(DEC, "2027-01")) === J(JAN) && J(to(JAN, "2026-12")) === J(DEC) && J(to(JAN, "2027-02")) === J(P("2027-02-01", "2027-02-28")) && J(to(JAN, "2028-02")) === J(P("2028-02-01", "2028-02-29")));
check("sk(1-2) 前半 → 前半", J(to(P("2026-12-01", "2026-12-15"), "2027-01")) === J(P("2027-01-01", "2027-01-15")));
check("sk(1-3) 後半 → 後半（末日はその月の末日）", J(to(P("2026-12-16", "2026-12-31"), "2027-01")) === J(P("2027-01-16", "2027-01-31")) && J(to(P("2027-01-16", "2027-01-31"), "2027-02")) === J(P("2027-02-16", "2027-02-28")));
check("sk(1-4) 2 週間・手の日付で、めくった先の月の日を含まない → 月まるごと", J(to(P("2026-12-10", "2026-12-23"), "2027-01")) === J(JAN) && J(to(P("2026-12-25", "2027-01-07"), "2027-02")) === J(P("2027-02-01", "2027-02-28")));
check("sk(1-5) 2 週間・手の日付で、めくった先の月の日を含む → 替えない（どちらの月へめくっても）", J(to(P("2026-12-25", "2027-01-07"), "2027-01")) === J(P("2026-12-25", "2027-01-07")) && J(to(P("2026-12-25", "2027-01-07"), "2026-12")) === J(P("2026-12-25", "2027-01-07")));

// (2) めくってから開き直した時と、開き直さない時で同じ形・何度当てても同じ
const yms = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03"], starts = [DEC, JAN, P("2026-12-01", "2026-12-15"), P("2026-12-16", "2026-12-31"), P("2026-12-25", "2027-01-07"), P("2026-12-10", "2026-12-23"), P("2026-11-20", "2027-01-20"), P("2028-02-16", "2028-02-29")];
const bad: string[] = [];
for (const s0 of starts) for (const a of yms) for (const b of yms) {
  let p = s0; for (const ym of [a, b]) { p = to(p, ym); if (J(to(p, ym)) !== J(p)) bad.push(`2 回目で動く ${J(s0)} ${ym}`); const re = planPeriodFromSearchOf(`?tab=make&pf=${p.from}&pt=${p.to}&ym=${ym}`); if (J(re) !== J(p)) bad.push(`開き直すと違う ${J(s0)} ${ym}`);
    const an = planAnchorForMonthOf(p, ym, T); if (an < p.from || an > p.to || an.slice(0, 7) !== ym || !planWeekOf(an).some((d) => d >= p.from && d <= p.to)) bad.push(`週が期間の外 ${J(s0)} ${ym} ${an}`); } }
check("sk(2-1) 8 つの期間 × 6 か月を 2 回めくる 288 通り: 開き直しても同じ・2 回当てても同じ・表示の週はいつも期間の中で見ている月", bad.length === 0, bad.slice(0, 5));
check("sk(2-2) 確定シフトでめくって戻った時も同じ決まり（URL の pf／pt は 12 月・ym は 1 月）", J(planPeriodFromSearchOf("?tab=make&pf=2026-12-16&pt=2026-12-31&ym=2027-01")) === J(P("2027-01-16", "2027-01-31")) && J(planPeriodFromSearchOf("?tab=make&ym=2027-01")) === J(JAN));
check("sk(2-3) 窓で期間を替えた後の月（今日が中なら今月・ほかは期間の初日の月）で、もう一度合わせても期間は動かない", [DEC, JAN, P("2026-12-25", "2027-01-07"), P("2027-01-16", "2027-01-31"), P("2026-11-20", "2027-01-20")].every((p) => J(to(p, planAnchorOf(p, T).slice(0, 7))) === J(p)));
check("sk(2-4) 見ている月から始まる週: 今月で今日が中＝今日・1 月＝1/1・1 月の後半＝1/16・2 つの月にまたがる期間の 1 月＝1/1・12 月の前半（今日は外）＝12/1", planAnchorForMonthOf(DEC, "2026-12", T) === T && planAnchorForMonthOf(JAN, "2027-01", T) === "2027-01-01" && planAnchorForMonthOf(P("2027-01-16", "2027-01-31"), "2027-01", T) === "2027-01-16" && planAnchorForMonthOf(P("2026-12-25", "2027-01-07"), "2027-01", T) === "2027-01-01" && planAnchorForMonthOf(P("2026-12-01", "2026-12-15"), "2026-12", T) === "2026-12-01");
check("sk(2-5) 週を送っても、その週の月に合わせて期間は動かない", (() => { const p = P("2026-12-25", "2027-01-07"); let a = T; for (let i = 0; i < 3; i++) { a = planStepOf(a, 1, p, T); if (J(to(p, a.slice(0, 7))) !== J(p)) return false; } return a === "2027-01-07"; })());
check("sk(2-6) ボタンの日付（決め 6）は、期間が 2 つの月にまたがる時だけ残る", starts.every((s0) => yms.every((ym) => { const p = to(s0, ym); return planPeriodOffMonthOf(p, ym) === (p.from.slice(0, 7) !== p.to.slice(0, 7)); })));

// (3) めくっただけでは何も書き込まない・2 つの入口は見ている月に入る
const flip = pb.slice(pb.indexOf("  const seenMonth = useRef("), pb.indexOf("  }, [altViews?.month]);"));
check("sk(3-1) めくりの所は、期間・週・URL だけを替える（保存の関数も確定も呼ばない）", flip.length > 200 && !/rpc|supabase|createClient|putDraft|confirmShifts|runEntry|setConf|onDone|reload/.test(flip) && flip.includes("writePeriodUrl(p)") && flip.includes("planPeriodForMonthOf(period, ym)") && flip.includes("planAnchorForMonthOf(p, ym, bizToday)"), flip.length);
const nav = sb.slice(sb.indexOf("const makeMonthRow ="), sb.indexOf("\n", sb.indexOf("const makeMonthRow =")));
check("sk(3-2) 月の行も月を替えるだけ・窓で替えた時と週を送った時は月カレンダーの月を合わせる", !/rpc|supabase/.test(nav) && nav.includes("setMonth(m)") && sb.includes("setMonth: (ym) => { if (ym !== month) setMonth(ym); }") && pb.includes("altViews?.setMonth(a.slice(0, 7)); // ★12/25") && pb.includes("setMsg(null); altViews?.setMonth(a.slice(0, 7)); /*"));
const mk = (from: string, last: string) => { const days: string[] = []; for (let d = new Date(from + "T00:00:00Z"); d.toISOString().slice(0, 10) <= last; d = new Date(d.getTime() + 864e5)) days.push(d.toISOString().slice(0, 10)); return days; };
const wish = (date: string) => ({ id: "w" + date, cast_id: "c", date, start_hm: "20:00", end_hm: "25:00", status: "pending", kind: "work" });
const ctx = (p: PlanPeriod) => ({ days: mk(p.from > T ? p.from : T, p.to), shifts: [], wishes: ["2026-12-28", "2027-01-05", "2027-01-20"].map(wish), marks: [], availByCast: { c: { 5: "ok" } }, availTimeByCast: {}, rankTimeByCast: {}, unavailByCast: {}, closedDows: new Set<number>(), specials: [], hoursOf: () => null, fallback: ["20:00", "25:00"] }) as unknown as PlanEntryCtx;
const got = (p: PlanPeriod, k: "wish_days" | "all_but_off") => planEntryItemsOf(k, "c", ctx(p)).map((x) => x.date);
check("sk(3-3) 12 月から 1 月へめくった後の「希望した日を」は 1 月の希望だけ・「休み希望以外を」も 1 月の日だけ", J(got(to(DEC, "2027-01"), "wish_days")) === J(["2027-01-05", "2027-01-20"]) && J(got(DEC, "wish_days")) === J(["2026-12-28"]) && got(to(DEC, "2027-01"), "all_but_off").length > 0 && got(to(DEC, "2027-01"), "all_but_off").every((d) => d.startsWith("2027-01")), [got(to(DEC, "2027-01"), "wish_days"), got(to(DEC, "2027-01"), "all_but_off").length]);
check("sk(3-4) 期間が替わった直後（前の範囲の行しか無い間）は、入れる・確定を押せない", pd.includes("range: { from, to },") && pb.includes("const waiting = !!data && (data.range.from > range.from || data.range.to < range.to);") && pb.includes("const busy = saving || waiting;") && pb.includes("{canEdit && data && !waiting && (() => {") && (pb.match(/\{waiting \? waitWord : /g) ?? []).length === 2);

// (4) 窓の近道
check("sk(4-1) 近道 5 つは、押した時の日付でその近道が選んだ形", (["this_month", "next_month", "two_weeks"] as const).every((k) => planShortcutOf(planPresetOf(k, T), T, k) === k) && planShortcutOf(planHalfOf(0, T), T, "half0") === "half0" && planShortcutOf(planHalfOf(1, T), T, "half1") === "half1");
check("sk(4-2) 開いた時は日付から（今月・来月・来月の前半・後半・今日から 2 週間）", planShortcutOf(DEC, T) === "this_month" && planShortcutOf(JAN, T) === "next_month" && planShortcutOf(P("2027-01-01", "2027-01-15"), T) === "half0" && planShortcutOf(P("2027-01-16", "2027-01-31"), T) === "half1" && planShortcutOf(P("2026-12-25", "2027-01-07"), T) === "two_weeks");
check("sk(4-3) 手で替えて合わなければ外れる・戻せばまた選んだ形・空の日付と 2 か月先の月は塗らない", planShortcutOf(P("2026-12-02", "2026-12-31"), T, "this_month") === null && planShortcutOf(DEC, T, "next_month") === "this_month" && planShortcutOf(P("", "2026-12-31"), T, "this_month") === null && planShortcutOf(P("2027-02-01", "2027-02-28"), T) === null);
check("sk(4-4) 同じ日付の近道が 2 つ在る時（うるう年の 2/16）は押した方・開いた時は後半", planShortcutOf(P("2028-02-16", "2028-02-29"), "2028-02-16", "two_weeks") === "two_weeks" && planShortcutOf(P("2028-02-16", "2028-02-29"), "2028-02-16") === "half1");
const win = pb.slice(pb.indexOf('data-plan-period-win="1"'), pb.indexOf('data-plan-period-open="1"'));
check("sk(4-5) 窓の並び＝注 → 近道（今月｜来月・前半｜後半・今日から 2 週間は横いっぱい）→ 日付・字は 1 行・選んだ形は青い塗り", win.indexOf("PLAN_PERIOD_NOTE") < win.indexOf('data-plan-shortcuts="1"') && win.indexOf('data-plan-shortcuts="1"') < win.indexOf('data-plan-pfrom="1"') && win.includes('whiteSpace: "nowrap"') && win.includes("aria-pressed={on === k}") && win.includes('background: "var(--primary-fill)"') && win.includes('gridColumn: "1 / -1"') && pb.includes('"シフトを作る期間です。「人から」と「時間帯別」は、この期間を 1 週間ずつ出します。"') && !pb.includes("1 週間ずつ表示します"));

// (5) 上に止める行
const stick = pb.slice(pb.indexOf('data-plan-stick="1"'), pb.indexOf("<tbody>"));
check("sk(5-1) 日付の行は箱の上の帯に 1 つだけ（表の中に残さない）・「配置／必要」は表の中＝止めない", (pb.match(/<thead>/g) ?? []).length === 1 && stick.includes("<thead>") && stick.indexOf("</thead>") < stick.indexOf('data-plan-table="1"') && !stick.includes("data-plan-count-row") && pb.indexOf('data-plan-count-row="1"') > pb.indexOf("<tbody>"));
check("sk(5-2) 帯＝画面の上・透けない地・重なりの順（名前の列 2 ＜ 帯 6 ＜ 確定の帯 30）・店の端末の本人の帯の下", pb.includes(".nox-p6-stick { position: sticky; top: 0; z-index: 6; background: var(--card); }") && pb.includes('html[data-kiosk-person-bar="1"] .nox-p6-stick { top: var(--nox-kpbar, 38px); }') && pb.includes("zIndex: 30"));
check("sk(5-3) 帯と表は同じ幅の数・横の送りは両方向に合わせる（触っている方だけが動かす）", (pb.match(/\["--p6-dw" as string\]: `\$\{box\.dayW\}px`/g) ?? []).length === 2 && pb.includes('{...drive("head")}') && pb.includes('{...drive("body")}') && pb.includes("if (driver.current !== who) return;"));
check("sk(5-4) 月カレンダーの曜日の行は格子から分けて止める・日付の格子の中に曜日は無い・送りの箱を作らない", sb.includes('<div className="nox-pmc-wk" data-pmc-wk="1">') && sb.indexOf('data-pmc-wk="1"') < sb.indexOf('data-pmc-grid="1"') && /\.nox-pmc-wk \{[^}]*position: sticky; top: 0; z-index: 6; background: var\(--card\); \}/.test(css) && css.includes("html:has([data-pmc-wk]), html:has([data-pmc-wk]) body { overflow-x: clip; }"));
check("sk(4-6) 年をまたぐ期間（字が長い）でも割れない: 作成期間のボタンは 2 段・日付つきの確定のボタンは 2 行・日付の欄は狭い幅で縦に並ぶ", pb.includes('{ flexWrap: "wrap", gap: "2px 12px" }') && pb.includes('{ whiteSpace: "normal", wordBreak: "keep-all" }') && win.includes('gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))"') && win.includes('border: "1px solid var(--primary-fill)"'));
console.log(ng ? `verify:nox-sakusei-1225 NG ${ng}（緑 ${pass}）` : `verify:nox-sakusei-1225 OK (${pass} checks)`); process.exit(ng ? 1 : 0);
