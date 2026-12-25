/**
 * verify:nox-0201 — 0201（2026-11-11 Agoora 手貼り・sha16 ccf2d6d61e36da42・529 行・検証 17 行が全行一致・関数 427→431・表 121）のフラグ便。
 *   裁定474（打刻設定を BANZEN と同じ形に＝判定は本人のスマホ打刻だけ・位置は端末・IP はサーバー）・追補（both は IP 必須＝BANZEN と違える）・M-133（PIN 4〜6 桁・本人の PIN 変更）。
 *  (1) フラグ＝MIG_0201_APPLIED=true・override・gen-demo の鏡
 *  (2) 収蔵＝supabase/migrations/0201_punch_rules_pin.sql（sha16・行数・begin;／commit; 1 回ずつ・lock_timeout＝教訓128／132）
 *  (3) live（読取）＝docs/tmp/0201_verify.sql の 17 行が期待値どおり（教訓137＝③④⑤は comment を除いた本文）
 *  (4) 純関数＝decidePunch（18 通りのうち lib 側）・打刻設定の保存の柵（■3d）・勤怠の印・本人の打刻の和文・PIN 変更の和文
 *  (5) client の結線＝route（within_schedule を必ず渡す・IP はサーバー・service_role）・/mine の打刻・店舗設定の打刻設定（店長の打刻の許可のスイッチは出さない）・
 *      本人の PIN 変更・キオスクの出退勤の PIN 4〜6 桁・初期設定の写し先・シフトの今日タブの印
 */
import fs from "node:fs";
import { createHash } from "node:crypto";
import pg from "pg";
import { MIG_0201_APPLIED, mig0201On, __set0201ForTest } from "../lib/nox/rules-0175/flag";
import { decidePunch, evaluateGeofence, type RestrictMode } from "../lib/nox/punch/geofence";
import { punchHardMissingOf, punchRulesFormErrOf, punchRulesPatchOf, type PunchRulesForm } from "../lib/nox/punch/rules-form";
import { punchMarksOf } from "../lib/nox/punch/marks";
import { overridableOf, selfPunchErrJa } from "../lib/nox/punch/self-client";
import { loadEnvOrExit } from "./fixtures-f0";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 400)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const FN = 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★門 5（0310 +1・0312 +1・0308 +4＝12/11 12:26 に CC が適用）: 569→575 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・receivable_unmark_deduct +1）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk・載せ直しで足した pin）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ /* ★0202a（2026-11-21 12:06 CC 適用）: 455→463 */ /* ★0202b（2026-11-21 21:57 CC 適用）: 463→478・124→126 */ /* ★0201s（2026-11-19 06:41 CC 適用）: 454→455 */ /* ★0201q（2026-11-18 16:53 手貼り）: 451→454 */ /* ★0201n（2026-11-18 手貼り）: 450→451 */ /* ★0201m（2026-11-16 手貼り）: 449→450 */ /* ★0201d（2026-11-13 夜 手貼り）: 447→449 */ /* ★0201i（2026-11-13 夕 手貼り）: 442→447 */ /* ★0201g（作り直し 4・手貼りの後）: 440→442 */, TB = 146 /* ★次の便（0351 表 +1＝staffing_need_overrides・12/18 に CC が適用）: 145→146 */ /* ★便 11（0355 表 +1＝shift_plan_marks・12/17 18:10:23 に CC が適用）: 144→145 */ /* ★便 1（0340 表 +1＝help_events）: 143→144 */ /* ★門 5（0308 表 +2＝help_ai_usage・help_ai_logs）: 141→143 */ /* ★束 T（0292・表 +4＝shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions）: 137→141 */ /* ★束 E（0278〜0282・2026-12-08 14:17〜14:20 CC が適用）・表 +3: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ /* ★0202a: 122→124 */ /* ★0201i: 121→122 */; // ★0201c／h／e（2026-11-12 手貼り）: 431→440

// (1)
check("0201(1-1) MIG_0201_APPLIED=true（2026-11-11 手貼り・検証 17 行一致）・override", (MIG_0201_APPLIED as boolean) === true && mig0201On() === true);
__set0201ForTest(false); check("0201(1-2) __set0201ForTest(false) で mig0201On() は false", mig0201On() === false); __set0201ForTest(null);
check("0201(1-3) gen-demo の鏡（scripts/demo/rules-0175-flag.mjs）も true", /export const MIG_0201_APPLIED = true;/.test(src("scripts/demo/rules-0175-flag.mjs")));
// (2)
{
  const mig = fs.readFileSync("supabase/migrations/0201_punch_rules_pin.sql");
  const sha16 = createHash("sha256").update(mig).digest("hex").slice(0, 16);
  const L = mig.toString("utf8").split("\n");
  const b = L.indexOf("begin;"), e = L.indexOf("commit;");
  check("0201(2-1) 収蔵＝sha16 ccf2d6d61e36da42・529 行・begin;／commit; 1 回ずつ・begin の直後に lock_timeout（教訓128／132）",
    sha16 === "ccf2d6d61e36da42" && L.length === 530 && b >= 0 && e > b && L.filter((l) => l === "commit;").length === 1 && L[b + 1] === "set local lock_timeout = '10s';", { sha16, lines: L.length, b, e });
}
// (4) 純関数
{
  const STORE = { lat: 35.69, lng: 139.70, radius: 100, allowIp: ["203.0.113.5"] };
  const IN = { lat: 35.6905, lng: 139.7003, ip: "198.51.100.9", accuracy: 20 };
  const kind = (enf: boolean, mode: RestrictMode, c: typeof IN, reason: string | null = null) => { const d = decidePunch(enf, mode, evaluateGeofence(mode, STORE, c), reason); return d.kind === "blocked" ? d.code : d.kind; };
  check("0201(4-1) decidePunch＝both ハード・精度不足＋他の IP は geofence_blocked（裁定474 追補＝BANZEN と違える）・＋店の IP は ok・either は精度不足で ok",
    kind(true, "both", { ...IN, accuracy: 500 }) === "geofence_blocked" && kind(true, "both", { ...IN, accuracy: 500, ip: "203.0.113.5" }) === "ok" && kind(true, "either", { ...IN, accuracy: 500 }) === "ok");
  check("0201(4-2) decidePunch＝gps ハード・位置なし＝geofence_unavailable・理由ありで override・tablet は理由でも terminal_only・ソフトは常に ok",
    kind(true, "gps", { lat: null as unknown as number, lng: null as unknown as number, ip: null as unknown as string, accuracy: null as unknown as number }) === "geofence_unavailable"
    && kind(true, "gps", { ...IN, lat: 35.70, lng: 139.72 }, "理由") === "override" && kind(true, "tablet", IN, "理由") === "terminal_only" && kind(false, "both", { ...IN, accuracy: 500 }) === "ok");
  const F = (o: Partial<PunchRulesForm>): PunchRulesForm => ({ enforce: true, mode: "gps", lat: "", lng: "", radius: "", ipCount: 0, requireShift: "off", ...o });
  const pos = { lat: "35.69", lng: "139.7", radius: "100" };
  check("0201(4-3) ■3d ハードは判定方法に必要な値が揃わないと保存できない（gps＝位置と半径／ip＝IP 1 件以上／both＝両方／either＝どちらか／tablet＝要らない）・ソフトは常に可",
    !!punchHardMissingOf(F({})) && punchHardMissingOf(F(pos)) === null && !!punchHardMissingOf(F({ mode: "ip" })) && punchHardMissingOf(F({ mode: "ip", ipCount: 1 })) === null
    && !!punchHardMissingOf(F({ mode: "both", ...pos })) && !!punchHardMissingOf(F({ mode: "both", ipCount: 1 })) && punchHardMissingOf(F({ mode: "both", ...pos, ipCount: 1 })) === null
    && !!punchHardMissingOf(F({ mode: "either" })) && punchHardMissingOf(F({ mode: "either", ipCount: 1 })) === null && punchHardMissingOf(F({ mode: "either", ...pos })) === null
    && punchHardMissingOf(F({ mode: "tablet" })) === null && punchHardMissingOf(F({ enforce: false })) === null);
  check("0201(4-4) 打刻設定の形の検査（緯度・経度・半径の範囲・片方だけは不可）と patch の 6 キー",
    punchRulesFormErrOf(F({ lat: "91", lng: "1" })) !== null && punchRulesFormErrOf(F({ lat: "35", lng: "" })) !== null && punchRulesFormErrOf(F({ radius: "5" })) !== null && punchRulesFormErrOf(F(pos)) === null
    && JSON.stringify(Object.keys(punchRulesPatchOf(F(pos))).sort()) === JSON.stringify(["punch_enforce", "punch_lat", "punch_lng", "punch_radius_m", "punch_require_shift", "punch_restrict_mode"]));
  const mk = punchMarksOf([{ cast_id: "a", within_geofence: false, geo_override: true }, { cast_id: "a", within_schedule: false }, { cast_id: "b", within_geofence: null, within_schedule: null }, { cast_id: "c", within_geofence: false }]);
  check("0201(4-5) 勤怠の印＝範囲外（理由あり）／範囲外／予定外・null（未判定）は印なし", JSON.stringify(mk.get("a")) === JSON.stringify(["範囲外（理由あり）", "予定外"]) && !mk.has("b") && JSON.stringify(mk.get("c")) === JSON.stringify(["範囲外"]));
  check("0201(4-6) 本人の打刻の和文＝範囲外と位置が取れないだけ理由で通る・no shift は和文", overridableOf("geofence_blocked") && overridableOf("geofence_unavailable") && !overridableOf("terminal_only") && !overridableOf("no shift") && selfPunchErrJa("no shift").includes("確定シフト"));
}
// (5) client の結線
{
  const rt = src("app/api/punch/self/route.ts"), wf = src("app/api/punch/wifi/route.ts"), pa = src("app/mine/punch-actions.tsx"), pp = src("app/(manage)/master/punch-rules-panel.tsx"), sp = src("app/(manage)/master/store-profile/page.tsx");
  check("0201(5-1) route＝本人の auth・IP はサーバー（clientIpOf(x-forwarded-for)）・within_schedule を必ず渡す（④）・service_role で punch_self_impl",
    rt.includes("supabase.auth.getUser()") && rt.includes('clientIpOf((await headers()).get("x-forwarded-for"))') && rt.includes("within_schedule: (count ?? 0) > 0") && rt.includes('admin.rpc("punch_self_impl"'));
  check("0201(5-2) Wi-Fi の登録＝route がサーバーで IP を読んで store_wifi_add（画面の申告にしない）", wf.includes('clientIpOf((await headers()).get("x-forwarded-for"))') && wf.includes('supabase.rpc("store_wifi_add", { p_store_id: storeId, p_ip: ip })'));
  check("0201(5-3) /mine の打刻＝フラグ true は route（selfPunch）・範囲外は理由の欄（別部品＝金額の入力欄を置かない約束）", pa.includes("if (mig0201On()) {") && pa.includes("await selfPunch({") && pa.includes("<PunchReason ") && !pa.includes("<input"));
  check("0201(5-4) 店舗設定の打刻設定＝利用機能に出す・保存は set_store_profile・ハードの柵の理由を保存ボタンの近く・★店長の打刻の許可のスイッチは出さない（■3c＝0201c のフラグ便）",
    sp.includes('{tab === "shift" && mig0201On() && <PunchRulesPanel stores={stores} isOwner={isOwner} />}') /* ★2026-11-16（■8）: 店舗設定の 6 タブで節の鍵を細かく */ && pp.includes('rpc("set_store_profile", { p_store_id: storeSel, p_patch: punchRulesPatchOf(f) })') && pp.includes("data-punch-save-block") && !pp.includes("set_store_manager_punch") /* ★■8: 店長の打刻の許可は別の部品（manager-punch-panel.tsx＝シフトと打刻）＝打刻の設定のパネルには無いまま */ && !/manager_punch_enabled\b(?! のスイッチ)/.test(pp.replace(/\/\/[^\n]*/g, "")));
  check("0201(5-5) 本人の PIN 変更＝スタッフ・店長はホーム（staff_pin_self_set）・キャストは /mine（cast_pin_self_set）・jsonb の reason を和文",
    src("components/nox/pin-self-card.tsx").includes('kind === "staff" ? "staff_pin_self_set" : "cast_pin_self_set"') && src("app/(manage)/dashboard/page.tsx").includes('<PinSelfCard kind="staff" />') && src("app/mine/page.tsx").includes('<PinSelfCard kind="cast" />'));
  check("0201(5-6) キオスクの出退勤の PIN＝0201 の後は 4〜6 桁（共通部品 PinPad）", src("app/kiosk/page.tsx").includes("const pinMax = (): number => (mig0201On() ? 6 : 4);") && src("app/kiosk/page.tsx").includes("<PinPad value={pin} onChange={setPin} max={pinMax()}"));
  check("0201(5-7) 初期設定の「条件に合わないとき」の写し先＝punch_enforce（予定外 punch_require_shift ではない）・ハードは店舗設定で値を入れてから", src("lib/nox/setup/v5.ts").includes('if (S.punch.how === "any" || S.punch.how === "self_only") patch.punch_enforce = false;') /* ★0367: 本人のスマホだけ も同じ */ && !src("lib/nox/setup/v5.ts").includes("patch.punch_require_shift =") && src("app/(manage)/setup/setup-wizard.tsx").includes("data-setup-punch-hard"));
  check("0201(5-8) シフトの今日タブ＝勤怠の印（within_geofence／geo_override／within_schedule を読む）", src("app/(manage)/shift/shift-board.tsx").includes("within_geofence, geo_override, within_schedule") && src("app/(manage)/shift/shift-board.tsx").includes("data-punch-mark={mk}"));
}

(async () => {
  const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
  const pc = new pg.Client({ connectionString: env.SUPABASE_DB_URL as string, ssl: { rejectUnauthorized: false } });
  await pc.connect();
  try {
    await pc.query("begin read only");
    const rows = (await pc.query(src("docs/tmp/0201_verify.sql"))).rows as { k: string; v: string }[];
    const exp = ["", String(FN), String(TB), "10", "1", "0/0/1", "yes", "yes", "yes", "0/3", "yes/yes", "jsonb/jsonb", "yes", "yes", "yes", "yes", "yes"];
    const bad = rows.map((r, i) => (i === 0 ? null : r.v === exp[i] ? null : `${r.k}=${r.v}`)).filter(Boolean);
    check("0201(3-1) 検証 17 行（貼り先証明＋16）＝期待値どおり（Agoora の返り 2026-11-11 と同値・③④⑤は comment を除いた本文）", rows.length === 17 && bad.length === 0, bad);
    await pc.query("rollback");
  } finally { await pc.end(); }
  if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-0201 ALL PASS (${pass} assertions)`);
})();
