/* verify:nox-kotoba — 言葉の便（相談役 12/22 夜）。DB 不触・通信なし（純関数＋字とコードの照合）。
 *  (1) 言い換え：「マスタ」「マスター」の字が画面に残っていない・画面の名（左のメニュー・歯車・題・道順の頭・ヘルプの表）は 1 つの値
 *  (2) 夜中の時刻：画面と知らせは 25:00 の形・切り替えを過ぎた時刻は「翌 11:34」・勤怠の CSV は前と 1 バイトも同じ
 *  (3) 使い方の崩れ：説明は行の外・「閉じる」の字・外と Esc で閉じる・流れの箱は 3 列で字は 14 以上
 *  (4) ボトルキープの登録の押せない訳・許可の説明の字 */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import ts from "typescript";
import { attendanceCsvOf, hm47CsvJa, hm47Ja, shiftCellOf, type AttendanceDayRow } from "../lib/nox/payroll/attendance-sheet";
import { bizMinLabelOf, punchHmLabelOf, hmLabelOf } from "../lib/nox/time/hhmm";
import { fmtWin } from "../lib/nox/shift-time";
import { histTimeOf } from "../lib/nox/register/history";
import { extEstimateEndLabelOf } from "../lib/nox/register/ext-estimate";
import { extBandTextOf } from "../lib/nox/rules-0175/ext-pattern";
import { availTimeCellOf, etaOptionsOf } from "../lib/nox/shift/half-hour";
import { fmtHoursLabel } from "../lib/nox/business-hours";
import { shiftAddedBody } from "../lib/nox/people/notify-text";
import { normRule } from "../lib/nox/setup/v5";
import { GEAR_GROUP_LABEL, GEAR_LABEL } from "../lib/nox/ui/nav-tabs";
import { MASTER_NAV } from "../lib/nox/master/nav";
import { MASTER_ENTRIES } from "../lib/nox/master/entries"; // ★設定の入口の便
import { helpScreenNameOf } from "../lib/nox/help/screen-name";
import { lastVisitRelOf } from "../lib/nox/register/customer-candidates";
import { auditActionJa } from "../lib/nox/audit/action-label";
import { KEEP_NO_BOTTLE_TEXT, KEEP_NO_CUSTOMER_TEXT } from "../lib/nox/rules-0175/keeps";

let pass = 0; const fails: string[] = [];
const check = (n: string, ok: boolean, d?: unknown) => { if (ok) pass++; else fails.push(n + (d === undefined ? "" : "\n     " + JSON.stringify(d))); };
const root = path.join(__dirname, "..");
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8").replace(/\r\n/g, "\n");
const walk = (d: string): string[] => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
/** 画面に出る字（コメントを除く）を 1 つずつ */
const words = (hit: RegExp): string[] => ["app", "components", "lib"].flatMap(walk).flatMap((f) => {
  const s = src(f); if (!hit.test(s)) return [];
  const sf = ts.createSourceFile(f, s, ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS); const out: string[] = [];
  const v = (k: ts.Node) => { if ((ts.isStringLiteralLike(k) || ts.isJsxText(k) || k.kind === ts.SyntaxKind.TemplateHead || k.kind === ts.SyntaxKind.TemplateMiddle || k.kind === ts.SyntaxKind.TemplateTail) && hit.test((k as ts.StringLiteral).text)) out.push(`${f}\t${(k as ts.StringLiteral).text.trim()}`); ts.forEachChild(k, v); };
  v(sf); return out;
});

// (1) 言い換え
{
  const left = words(/マスタ/);
  check("kt(1-1) 「マスタ」「マスター」の字は画面に 1 つも残っていない（コメントとアドレスは除く）", left.length === 0, left.slice(0, 5));
  const lay = src("app/(manage)/layout.tsx"), dash = src("app/(manage)/dashboard/page.tsx"), mb = src("app/(manage)/master/master-board.tsx"), sn = src("app/(manage)/master/master-subnav.tsx"), hc = src("components/ui/header-chips.tsx"), nav = src("components/ui/nav.tsx");
  check("kt(1-2) 画面の名は 1 つの値＝左のメニュー・ホーム・画面の題・道順の頭・右上の歯車・ヘルプの表が同じ「設定」", GEAR_LABEL === "設定"
    && lay.includes('{ href: "/master", label: GEAR_LABEL }') && dash.includes('{ href: "/master", label: GEAR_LABEL }') && mb.includes("title={storeName ? `${storeName} の${GEAR_LABEL}` : GEAR_LABEL}") && sn.includes("style={crumbRoot}>{GEAR_LABEL}</Link>") && hc.includes("aria-label={GEAR_LABEL} title={GEAR_LABEL}")
    && helpScreenNameOf("/master")?.full === "設定" && helpScreenNameOf("/master/inquiry")?.full === "設定 › 運営への問い合わせ" && helpScreenNameOf("/master/products")?.full.startsWith("設定 › 商品管理") === true);
  check("kt(1-3) 携帯のメニューの見出しは PC の左のメニューの組の名と同じ 1 つの値「店舗」・すぐ上が同じ組の時は 2 回出さない", GEAR_GROUP_LABEL === "店舗" && lay.includes("{ label: GEAR_GROUP_LABEL, gear: true, items: [") && nav.includes('section === "settings" ? GEAR_GROUP_LABEL : MENU_LABEL') && nav.includes("sheetGroups[sheetGroups.length - 1]?.label !== GEAR_GROUP_LABEL && <div") && !nav.includes("{GEAR_LABEL}") && !nav.includes("SHEET_GEAR_LABEL"));
  const tabs = MASTER_NAV.flatMap((g) => g.pages).flatMap((p) => (p.tabs ?? []).map((t) => t.label));
  check("kt(1-4) 料金のタブは「料金表」・設定の入口の行の名は「商品管理」・アドレスは /master のまま", tabs.includes("料金表") && MASTER_ENTRIES.some((e) => e.key === "products" && e.label === "商品管理") && MASTER_NAV.every((g) => g.pages.every((p) => p.href.startsWith("/master/"))));
}
// (2) 夜中の時刻
{
  const okNext = ["app/(manage)/report/report-board.tsx", "lib/nox/payroll/attendance-sheet.ts", "lib/nox/register/history.ts", "lib/nox/time/hhmm.ts"]; // 「翌」の欄と比べる鍵・切り替えの説明・CSV・切り替えの後の時刻（2 つ）
  const made = words(/翌$/).filter((x) => !okNext.includes(x.split("\t")[0]));
  check("kt(2-1) 「翌」を付けて時刻を作る所は、CSV・切り替えの後・営業日の説明だけ", made.length === 0, made);
  check("kt(2-2) 直に書いた「翌 2:00」の字は、切り替えの説明だけ", words(/翌\s?\d{1,2}:\d{2}/).every((x) => x.includes("営業日") || x.includes("前日の営業として") || x.startsWith("lib/nox/setup/v5.ts\tset_staffing_need") /* 移送の中の覚え書き＝画面に出ない */ || x.startsWith("lib/nox/shift/rank-time.ts\t終了は翌 23:59 まで") /* 入れられる終わりの説明 */), words(/翌\s?\d{1,2}:\d{2}/));
  check("kt(2-3) 共通の部品：26:00・24:30・20:00・9:05・シフト・勤怠・営業時間・遅刻の見込み・基本の働き方・延長の時間帯", hmLabelOf("26:00") === "26:00" && hmLabelOf("24:30") === "24:30" && hmLabelOf("9:05") === "09:05" && hmLabelOf("26:00:00") === "26:00"
    && fmtWin("20:00", "02:00") === "20:00–26:00" && fmtWin("20:00", "26:00") === "20:00–26:00" && fmtWin("13:00", "22:00") === "13:00–22:00" && fmtWin("20:00", "00:00") === "20:00–24:00" && hm47Ja("25:30") === "25:30" && hm47Ja(null) === "—"
    && fmtHoursLabel({ dow: 1, is_closed: false, open_hm: "20:00", close_hm: "25:00" } as never) === "20:00-25:00" && etaOptionsOf("23:00")[4].label === "25:00" && availTimeCellOf({ from: 1380, to: 1500 }) === "23:00〜25:00" && extBandTextOf({ from: 1320, to: 1560 }) === "22:00〜26:00");
  check("kt(2-4) 本人への知らせ（アプリの中・LINE）の文も 26:00", shiftAddedBody("2026-10-28", "20:00", "26:00") === "10/28（水） 20:00〜26:00 のシフトが確定しました");
  const at = (d: string, h: string) => new Date(`${d}T${h}:00+09:00`).getTime();
  check("kt(2-5) 切り替え（6:00）までは 25:00 の形・ちょうどと後は「翌 11:34」＝会計履歴・延長の見積り・料金の試算が同じ決まり", bizMinLabelOf(1799, 360) === "29:59" && bizMinLabelOf(1800, 360) === "翌 06:00" && bizMinLabelOf(1440 + 694, 360) === "翌 11:34" && bizMinLabelOf(1200, 360) === "20:00"
    && [["2026-12-22", "20:15"], ["2026-12-23", "01:30"], ["2026-12-23", "05:59"], ["2026-12-23", "06:00"], ["2026-12-23", "11:34"]].every(([d, h]) => histTimeOf(new Date(at(d, h)).toISOString(), "2026-12-22", "06:00") === extEstimateEndLabelOf(at(d, h), at("2026-12-22", "20:00"), "06:00"))
    && src("app/(manage)/master/pricing/pricing-board.tsx").includes("bizMinLabelOf((sMin < cutoffMin ? sMin + 1440 : sMin)"));
  const row = (o: Partial<AttendanceDayRow>): AttendanceDayRow => ({ bizDate: "2026-10-01", shift: { start: "20:00", end: "26:00" }, inHm: "19:55", outHm: "25:30", corrections: [], late: false, absent: false, early: false, contactAt: null, missingOut: false, working: false, hours: 5.5, basis: "real", okuri: { n: 0, modes: [] }, note: "", cancelled: false, future: false, final: "ok", inPunchId: null, outPunchId: null, shiftId: null, ...o }) as unknown as AttendanceDayRow;
  const rows = [row({}), row({ bizDate: "2026-10-02", outHm: "22:10", shift: { start: "13:00", end: "22:00" } }), row({ bizDate: "2026-10-03", inHm: null, outHm: null, absent: true }), row({ bizDate: "2026-10-04", outHm: null, missingOut: true }), row({ bizDate: "2026-10-05", inHm: "24:10", outHm: "29:00", shiftAll: [{ start: "18:00", end: "20:00" }, { start: "22:00", end: "27:00" }] } as never)];
  const adj = [...rows, row({ bizDate: "2026-10-06", adj: { inRoundedHm: "20:00", outRoundedHm: "25:45", breakMin: 30 } } as never)];
  const meta = { storeName: "店", period: "2026-10", castName: "名", exportedAt: "2026-11-01 00:00" }; const md5 = (s: string) => createHash("md5").update(s, "utf8").digest("hex");
  const a = attendanceCsvOf(meta, rows), b = attendanceCsvOf(meta, adj);
  check("kt(2-6) 勤怠の CSV は前と 1 バイトも違わない（便 5 の頭 4ec51059 で作った字の md5 と同じ）・字は「翌01:30」のまま", md5(a) === "ba443d41f6fab3945ffef0c73aced648" && md5(b) === "96405f8fb99e2122aa399de47cd30e04" && a.includes("20:00–翌02:00") && a.includes("翌01:30") && hm47CsvJa("25:30") === "翌01:30" && !a.includes("25:30"), [md5(a), md5(b)]);
  check("kt(2-7) 同じ行の画面の字は 25:00 の形", shiftCellOf(rows[4]) === "18:00–20:00・22:00–27:00");
  const nr = (when: string) => { const r = normRule({ name: "x", when, set: 1, min: 60, ext: [], seat: "全席", from: "", to: "", days: [] } as never, { open: "20:00", close: "03:00", holidays: [] } as never); return `${r.from}-${r.to}`; };
  check("kt(2-8) 初期設定の型：字は 26:00・登録する時刻は前と同じ 02:00（前の字「翌2:00」も読める）", nr("21:00〜26:00") === "21:00-02:00" && nr("21:00〜翌2:00") === "21:00-02:00" && nr("21:00〜25:00") === "21:00-01:00" && nr("20:00〜21:00") === "20:00-21:00" && nr("24:00〜LAST") === "00:00-03:00");
}
// (3) 使い方の崩れ
{
  const it = src("components/ui/info-tip.tsx"), rowFn = it.slice(it.indexOf("export function InfoTipRow"));
  const head = rowFn.indexOf('data-inforow-head="1"'), btnEnd = rowFn.indexOf("</button>\n      </div>"), body = rowFn.indexOf("{open && <div id={id} className=\"nox-infotip-body nox-inforow-body\"");
  check("kt(3-1) 説明は題の行の外（行を閉じた後）に出す・行の中には出さない", head > 0 && btnEnd > head && body > btnEnd && !rowFn.slice(head, btnEnd).includes("{children}"));
  check("kt(3-2) 開いている間は「閉じる」・ボタンの幅は 2 つの字の広い方（動かない）・もう一度押す／外／Esc で閉じる", rowFn.includes("{w(word, !open)}{w(INFO_CLOSE_WORD, open)}") && it.includes('INFO_CLOSE_WORD = "閉じる"') && rowFn.includes('gridArea: "1 / 1"') && rowFn.includes("setOpen((v) => !v)") && rowFn.includes('addEventListener("pointerdown", out)') && rowFn.includes('e.key === "Escape"'));
  const sites: [string, string][] = [["app/(manage)/shift/plan-board.tsx", '<HelpQ word="使い方" row={{'], ["app/(manage)/shift/plan-board.tsx", 'data-plan-legend="1"><HelpQ word="説明" row={{'], ["app/(manage)/shift/plan-board.tsx", 'left: altViews.legend }}>'], ["app/(manage)/report/report-board.tsx", '<HelpQ label="手数料の説明" row={{'], ["app/(manage)/report/report-board.tsx", '<HelpQ label="締めの条件" row={{'], ["app/(manage)/casts/casts-board.tsx", '<HelpQ word="説明" row={{'], ["app/(manage)/customers/customers-board.tsx", '<HelpQ word="説明" row={{']];
  check("kt(3-3) 行の下に開く形を使うのは 7 か所だけ（★上の段の便（相談役 12/23）: 月カレンダーの凡例の横を足した）（文の中の［？］は今のまま）", sites.every(([f, s]) => src(f).split(s).length === 2) && ["app", "components"].flatMap(walk).reduce((n, f) => n + (src(f).match(/<HelpQ [^>]*row=\{\{/g) ?? []).length, 0) === 7);
  const css = src("app/globals.css"), fl = css.slice(css.indexOf(".nox-shiftflow { list-style"), css.indexOf("/* ★M-154")); const px = [...fl.matchAll(/font-size: ([\d.]+)px/g)].map((m) => Number(m[1]));
  check("kt(3-4) 流れの箱は 3 列・字は 14 以上・狭い時は縦（分け目は画面でなく箱の幅）", fl.includes("repeat(3, minmax(0, 1fr))") && px.length === 5 && px.every((n) => n >= 14) && fl.includes(".nox-shiftflow-box { container-type: inline-size; }") && fl.includes("@container (max-width: 599px)") && !fl.includes("@media") && src("components/nox/shift-flow.tsx").includes('className="nox-shiftflow-box"'), px);
}
// (4) ボトルキープの登録・許可の説明
{
  const k = src("app/(manage)/register/bottle-keep-panel.tsx"), s = src("app/(manage)/staff/staff-board.tsx");
  check("kt(4-1) ［ボトルキープを登録］が押せない訳（2 つ）をボタンの下に 14 で・押せない形は灰の枠と灰の字・読み終わるまで出さない", KEEP_NO_BOTTLE_TEXT === "種類が「ボトル」の商品がまだありません。商品管理で登録すると、ここから登録できます。" && KEEP_NO_CUSTOMER_TEXT === "お客様がまだ登録されていません。顧客管理で登録すると、ここから登録できます。"
    && k.includes("{bottles.length === 0 && <p style={whyNot}") && k.includes("{loaded && customers.length === 0 && <p style={whyNot}") && k.includes("whyNot: React.CSSProperties = { fontSize: 14,") && k.includes('noAdd ? { ...t.btnGhost') && k.includes('borderColor: "var(--line2)", color: "var(--sub)"') && k.indexOf("ボトルキープを登録\n") < k.indexOf("KEEP_NO_BOTTLE_TEXT}"));
  check("kt(4-2) スタッフの許可の説明：会計は通る物・解除は日報の締めだけ（給与は入らない）・監査の名", s.includes("会計＝レジの操作（開卓・注文・取消・入金・確定・領収書・ボトルキープ）／締め＝日報の締めと差異の承認／解除＝日報の締めを解除</p>") && !s.includes("給与の締めの解除</p>") && auditActionJa("set_cast_close") === "キャストの締めの許可を設定");
}
// (5) 「N 日前」＝店の営業日（相談役 12/22 夜の 2）
{
  const r = (a: string, b: string, c: string) => lastVisitRelOf(a, b, c); const d = src("app/(manage)/customers/[id]/customer-detail.tsx");
  check("kt(5-1) 最終来店の「N 日前」は切り替え時刻で変わる：5:30 の来店は、5:00 切り替えならその日・6:00 なら前の日", r("2026-12-21T05:30:00+09:00", "2026-12-22T20:00:00+09:00", "05:00") === "1日前" && r("2026-12-21T05:30:00+09:00", "2026-12-22T20:00:00+09:00", "06:00") === "2日前" && r("2026-12-21T07:30:00+09:00", "2026-12-22T20:00:00+09:00", "08:00") === "2日前" && r("2026-12-22T21:00:00+09:00", "2026-12-23T07:30:00+09:00", "08:00") === "今日" && r("2026-12-22T21:00:00+09:00", "2026-12-23T07:30:00+09:00", "06:00") === "1日前");
  check("kt(5-2) お客様の詳細は、そのお客様の店の切り替え時刻を渡す・読めるまでは出さない・既定の 06:00 は無い", d.includes("cutoffHm ? lastVisitRelOf(last, new Date().toISOString(), cutoffHm) : null") && d.includes('.eq("id", (c as CustRow).store_id)') && /nowIso: string, cutoffHm: string\)/.test(src("lib/nox/register/customer-candidates.ts")));
}
// (6) 英字の見出し（相談役 12/22 夜の 4）
{
  const all = ["app/(manage)", "app/help", "app/mine", "app/kiosk", "components"].flatMap(walk);
  const eye = all.filter((f) => /eyebrow(=|:|\?:|\})/.test(src(f)));
  check("kt(6-1) 管理・ヘルプ・本人・端末の画面に英字の見出しの口が無い", all.length > 100 && eye.length === 0 && !src("components/nox/help/help-index.tsx").includes("SUPPORT CENTER") && !src("app/globals.css").includes(".nox-pth-eye"), eye);
}
// (7) 打刻の時刻（相談役 12/22 夜の 4）
{
  const ps = (h: string | null, c?: string) => punchHmLabelOf(h, c);
  check("kt(7-1) 打刻：切り替えまでは 25:30・過ぎたら「翌 07:00」（店の切り替え時刻で変わる）・空は空", ps("20:05", "06:00") === "20:05" && ps("25:30", "06:00") === "25:30" && ps("29:59", "06:00") === "29:59" && ps("30:00", "06:00") === "翌 06:00" && ps("31:00", "06:00") === "翌 07:00" && ps("31:00", "08:00") === "31:00" && ps("29:30", "05:00") === "翌 05:30" && ps("31:00") === "翌 07:00" && ps(null) === "");
  check("kt(7-2) シフトの予定の時刻は 26:00 の形のまま・勤怠の CSV は前と同じ字", hmLabelOf("31:00") === "31:00" && hm47CsvJa("31:00") === "翌07:00");
  const kr = src("components/nox/kintai-row.tsx"), mp = src("app/mine/page.tsx"), sm = src("app/(manage)/staff/me/staff-my-work.tsx"), sw = src("app/(manage)/staff/staff-work-panel.tsx"), ab = src("app/(manage)/payroll/attendance-board.tsx");
  check("kt(7-3) 打刻を出す所は全部この 1 つを通る＝勤怠の行（店・スタッフ・本人）・本人の表・確かめの字・直しの欄", kr.includes("punchHmLabelOf(hm, cut)") && !kr.includes("hm47Ja") && mp.includes("{punchHmLabelOf(r.outHm, cutoff) || \"—\"}") && sm.includes("punchHmLabelOf(d.outHm, cutoff)") && sw.includes("cutoffHm={stCutoff[r.m.store_id]}") && ab.includes("cutoffHm={sheet?.cutoffHm}") && src("components/nox/no-shift-confirm.tsx").includes("punchHmLabelOf(row.outHm, cutoffHm)") && src("components/nox/kintai-edit.tsx").includes("punch ariaLabel=\"退の時刻\"") && src("components/ui/time-input.tsx").includes("props.punch ? punchHmLabelOf(value, dayStart)"));
}
console.log(fails.length ? `verify:nox-kotoba FAIL ${fails.length} 件 / pass ${pass}\n - ${fails.join("\n - ")}` : `verify:nox-kotoba OK ${pass} checks（言葉の便）`);
process.exit(fails.length ? 1 : 0);
