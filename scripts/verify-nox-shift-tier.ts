// verify:nox-shift-tier（★0292（旧 0221）・起票168・相談役 11/26 の便 M の M4・枝 shift-tier-1126）— 出勤の時刻の段。f0 の chain にはまだ入れない（当てる便で入れる）。
//   (1) 期のキー（月・半月・前・次・見出し）＝DB の shift_tier_period_key_of／range_of と同じ線
//   (2) 段の選び方（境目ちょうど・実績なし＝最下段・段なし）と向き（上がった／下がった／同じ／初めて）
//   (3) 入力の判定（名前・額・最下段は 0 円・時刻は 0208 と同じ線）と表の気づき（5 段まで・同じ額・最下段なし・1 段だけ）
//   (4) シフトの初期値に使う段の時刻（その期の段 → 無ければ前のいちばん新しい期＝対象外・判定前）
//   (5) お知らせの文・D16 の押す前の文・英語の理由 → 日本語
//   (6) 配線＝旗 false の既定・旗の後ろでだけ描く・RPC の名前・is_active は常に明示値・D16 は件数を渡す
//   (7) DB＝旗が true（本番に表がある）のときだけ：4 表が authenticated=SELECT のみ・anon BLOCKED（旗 false の間は飛ばす）
import fs from "node:fs";
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import {
  tierCycleOf, tierPeriodKeyOf, tierPeriodRangeOf, tierPrevKeyOf, tierNextKeyOf, tierPeriodLabelOf, tierForSales, tierMoveOf, tierInputOf, tierTableIssuesOf,
  tierTimeOf, tierNoticeLinesOf, tierNoticeVisibleOf, realignPreviewLinesOf, shiftTierErrJa, tierSpanLabelOf, baseTierOf, type TierRow, type TierAssignment,
} from "../lib/nox/shift/tier";
import { MIG_0292_APPLIED, mig0292On } from "../lib/nox/rules-0175/flag";

let n = 0; const fails: string[] = [];
const ok = (label: string, cond: boolean, detail?: unknown) => { n++; if (!cond) fails.push(`${label} ${detail === undefined ? "" : JSON.stringify(detail)}`); };
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// (1) 期のキー
ok("(1-1) 鍵なし・monthly・weekly・daily は月（D5）", ["{}", '{"settlement_cycle":"monthly"}', '{"settlement_cycle":"weekly"}', '{"settlement_cycle":"daily"}'].every((j) => tierCycleOf(JSON.parse(j)) === "monthly") && tierCycleOf(null) === "monthly");
ok("(1-2) half は半月（D6）", tierCycleOf({ settlement_cycle: "half" }) === "half");
ok("(1-3) 月のキー", tierPeriodKeyOf("2026-12-31", "monthly") === "2026-12");
ok("(1-4) 半月のキー（15 日＝H1・16 日＝H2）", tierPeriodKeyOf("2026-12-15", "half") === "2026-12-H1" && tierPeriodKeyOf("2026-12-16", "half") === "2026-12-H2");
ok("(1-5) 範囲（2 月・閏年・H2 の末日）", eq(tierPeriodRangeOf("2028-02"), { start: "2028-02-01", end: "2028-02-29" }) && eq(tierPeriodRangeOf("2026-11-H2"), { start: "2026-11-16", end: "2026-11-30" }));
ok("(1-6) 前の期（1 月→前年 12 月・H1→前月 H2・H2→同月 H1）", tierPrevKeyOf("2027-01") === "2026-12" && tierPrevKeyOf("2027-01-H1") === "2026-12-H2" && tierPrevKeyOf("2026-12-H2") === "2026-12-H1");
ok("(1-7) 次の期", tierNextKeyOf("2026-12", "monthly") === "2027-01" && tierNextKeyOf("2026-12-H1", "half") === "2026-12-H2" && tierNextKeyOf("2026-12-H2", "half") === "2027-01-H1");
ok("(1-8) 見出し", tierPeriodLabelOf("2026-12") === "12月" && tierPeriodLabelOf("2026-12-H1") === "12月前半（1〜15日）");

// (2) 段の選び方
const tr = (id: string, min: number, s = 1200, e = 1500, active = true): TierRow => ({ id, name: id, min_sales: min, shift_start_min: s, shift_end_min: e, sort_order: 0, is_active: active });
const T3 = [tr("C", 0, 1200, 1500), tr("B", 300000, 1140, 1500), tr("A", 600000, 1080, 1560), tr("X", 100000, 1000, 1100, false)];
ok("(2-1) 境目ちょうど＝その段（以上）", tierForSales(T3, 300000)?.id === "B" && tierForSales(T3, 299999)?.id === "C" && tierForSales(T3, 600000)?.id === "A");
ok("(2-2) 実績なし（null）＝最下段（D3）・0 円＝最下段", tierForSales(T3, null)?.id === "C" && tierForSales(T3, 0)?.id === "C");
ok("(2-3) 無効の段は使わない", tierForSales(T3, 150000)?.id === "C" && baseTierOf(T3)?.id === "C");
ok("(2-4) 段なし＝null", tierForSales([], 1000) === null);
ok("(2-5) 向き", tierMoveOf(T3[0], T3[2]) === "up" && tierMoveOf(T3[2], T3[1]) === "down" && tierMoveOf(T3[1], T3[1]) === "same" && tierMoveOf(null, T3[1]) === "first");

// (3) 入力の判定と表の気づき
ok("(3-1) 正しい行", eq(tierInputOf({ name: " A ", minSales: "600,000", start: "18:00", end: "02:00", isBase: false }), { ok: true, name: "A", minSales: 600000, start: 1080, end: 1560 }));
ok("(3-2) 最下段は額を見ない（0 円）", eq(tierInputOf({ name: "C", minSales: "abc", start: "20:00", end: "25:00", isBase: true }), { ok: true, name: "C", minSales: 0, start: 1200, end: 1500 }));
ok("(3-3) 名前なし・21 字・額なし・最下段でない 0 円・時刻なし・24 時以降の開始は断る",
  [{ name: "", minSales: "1", start: "20:00", end: "25:00" }, { name: "あ".repeat(21), minSales: "1", start: "20:00", end: "25:00" }, { name: "A", minSales: "", start: "20:00", end: "25:00" },
    { name: "A", minSales: "0", start: "20:00", end: "25:00" }, { name: "A", minSales: "1", start: "", end: "" }, { name: "A", minSales: "1", start: "24:30", end: "26:00" }]
    .every((v) => !tierInputOf({ ...v, isBase: false }).ok));
ok("(3-4) 表の気づき：問題なし", tierTableIssuesOf(T3).length === 0);
ok("(3-5) 6 段・同じ額・最下段なし・1 段だけ", tierTableIssuesOf([0, 1, 2, 3, 4, 5].map((i) => tr(`t${i}`, i * 10))).some((x) => x.includes("5 つまで"))
  && tierTableIssuesOf([tr("a", 0), tr("b", 5), tr("c", 5)]).some((x) => x.includes("同じ額")) && tierTableIssuesOf([tr("a", 5), tr("b", 6)]).some((x) => x.includes("0 円以上"))
  && tierTableIssuesOf([tr("a", 0)]).some((x) => x.includes("1 つだけ")));
ok("(3-6) 時刻の表示（翌）", tierSpanLabelOf(T3[2]) === "18:00〜翌02:00" && tierSpanLabelOf(T3[0]) === "20:00〜翌01:00");

// (4) シフトの初期値に使う段の時刻
const as = (cast: string, key: string, tier: string): TierAssignment => ({ cast_id: cast, period_key: key, tier_id: tier, prev_tier_id: null, sales: null, source: "auto", reason: null });
const A = [as("p", "2026-11", "C"), as("p", "2026-12", "A"), as("q", "2026-10", "B")];
ok("(4-1) その期の段", eq(tierTimeOf(A, T3, "p", "2026-12-05", "monthly"), { from: 1080, to: 1560 }) && eq(tierTimeOf(A, T3, "p", "2026-11-30", "monthly"), { from: 1200, to: 1500 }));
ok("(4-2) 判定前の翌月＝いちばん新しい期の段（D9）", eq(tierTimeOf(A, T3, "p", "2027-01-10", "monthly"), { from: 1080, to: 1560 }));
ok("(4-3) 対象外で行が無い期＝前の段を引き継ぐ", eq(tierTimeOf(A, T3, "q", "2026-12-01", "monthly"), { from: 1140, to: 1500 }));
ok("(4-4) 段の行が無い人・それより前の日＝null（営業時間へ）", tierTimeOf(A, T3, "z", "2026-12-01", "monthly") === null && tierTimeOf(A, T3, "p", "2026-10-31", "monthly") === null);

// (5) 文
const run = { period_key: "2026-12", ran_at: "2026-12-01T06:25:00Z", ran_by: null, detail: { counts: { assigned: 15, up: 3, down: 2, same: 9, first: 0, no_record: 1, excluded: 1, kept: 1 }, report_closed: false } };
const nl = tierNoticeLinesOf(run);
ok("(5-1) お知らせの見出しと人数", nl.title === "12月の出勤の時刻の段を付け替えました" && nl.counts === "上がった 3 人・下がった 2 人・同じ 9 人・実績なし 1 人（いちばん下の段）・対象外 1 人・手で直した 1 人はそのまま", nl);
ok("(5-2) 日報が締まる前に決めたときの 1 行・締まっていれば無し", !!nl.note && tierNoticeLinesOf({ ...run, detail: { ...run.detail, report_closed: true } }).note === null);
ok("(5-3) 7 日間だけ出す", tierNoticeVisibleOf(run.ran_at, Date.parse("2026-12-07T06:00:00Z")) && !tierNoticeVisibleOf(run.ran_at, Date.parse("2026-12-08T06:26:00Z")));
const pl = realignPreviewLinesOf({ target: 4, held: 2, edited: 1, aligned: 0, casts: 3 });
ok("(5-4) D16 の押す前の文", pl[0] === "そろえるシフト：4 件（3 人）" && pl.some((x) => x.includes("確認待ち・確定のシフト 2 件はそのまま")) && pl.some((x) => x.includes("時刻を直したシフト 1 件")), pl);
ok("(5-5) 理由の日本語", shiftTierErrJa("duplicate threshold") === "同じ額の段があります" && shiftTierErrJa("count changed").includes("件数が変わりました") && shiftTierErrJa("need base tier").includes("0 円以上") && shiftTierErrJa("zzz") === "保存できませんでした");

// (6) 配線
const read = (p: string) => fs.readFileSync(p, "utf8");
ok("(6-1) 旗は true（★門 3：0292 を 2026-12-10 13:22:27 に本番へ適用＝表がある・false の pin を張り替えた）", (MIG_0292_APPLIED as boolean) === true && mig0292On() === true);
const page = read("app/(manage)/master/business-hours/page.tsx"), dash = read("app/(manage)/dashboard/dashboard-board.tsx");
ok("(6-2) 営業時間の画面は旗の後ろでだけ段の画面を描く", /\{mig0292On\(\) && <div id="shift-tier"><ShiftTierPanel /.test(page));
ok("(6-3) ホームは旗・店長以上・1 店の表示のときだけお知らせを描く", /\{mig0292On\(\) && isManagerUp && !allStoresView && curStoreId && <ShiftTierNotice /.test(dash));
const data = read("components/nox/shift-tier/data.ts");
ok("(6-4) RPC の名前 7 本", ["shift_tier_set", "shift_tier_remove", "shift_tier_assign", "shift_tier_exclude_set", "shift_tier_run_now", "shift_tier_realign_preview", "shift_tier_realign"].every((r) => data.includes(`"${r}"`)));
ok("(6-5) is_active は常に明示値（原則 7）・D16 は押す前の件数を渡す", /p_is_active: true/.test(data) && /p_expected: expected/.test(data));
ok("(6-6) 内部専用の関数を画面から呼ばない", !/shift_tier_apply|shift_tier_sales_of|shift_tier_realign_rows|shift_tier_period_/.test(data + read("components/nox/shift-tier/views.tsx")));
ok("(6-7) 画面は shifts を直に書かない（そろえるのは RPC だけ）", !/from\("shifts"\)/.test(data + read("components/nox/shift-tier/shift-tier-panel.tsx") + read("components/nox/shift-tier/shift-tier-notice.tsx")));

// (7) DB（旗が true のときだけ）
async function db() {
  if (!mig0292On()) { console.log("verify:nox-shift-tier (7) DB は旗 false のため飛ばす"); return; }
  process.loadEnvFile(".env.local");
  const c = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, application_name: "nox-verify-shift-tier" });
  await c.connect(); const tx = pgTx(c);
  try {
    await c.query("begin");
    const g = await tx.q<{ t: string; s: boolean; w: boolean }>(`select t, has_table_privilege('authenticated', 'public.' || t, 'SELECT') s,
      has_table_privilege('authenticated', 'public.' || t, 'INSERT') or has_table_privilege('authenticated', 'public.' || t, 'UPDATE') or has_table_privilege('authenticated', 'public.' || t, 'DELETE') or has_table_privilege('authenticated', 'public.' || t, 'TRUNCATE') w
      from unnest(array['shift_tiers','shift_tier_runs','shift_tier_assignments','shift_tier_exclusions']) t`);
    ok("(7-1) 4 表とも authenticated=SELECT のみ", g.length === 4 && g.every((x) => x.s && !x.w), g);
    const an = await tx.as("anon", "select public.shift_tier_run_now(gen_random_uuid())");
    ok("(7-2) anon BLOCKED", !an.ok && /permission denied for function/.test(an.err), tx.errOf(an));
  } finally { await c.query("rollback").catch(() => undefined); await c.end(); }
}
db().then(() => {
  if (fails.length) { console.error(fails.join("\n")); console.error(`verify:nox-shift-tier FAIL ${fails.length} / ${n}`); process.exit(1); }
  console.log(`verify:nox-shift-tier ALL PASS (${n} assertions)`);
}).catch((e) => { console.error(e); process.exit(1); });
