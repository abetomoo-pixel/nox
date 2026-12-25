/* verify:nox-self-only — スマホだけの便（仮 0367・紙 S2/店の端末の便_前後案_1225.md の 1〜3・6・9・DB 不触・env 不要）。
 *  so(1) 選びと値の行き来（5 つ全部・戻した時に打刻端末が ON）  so(2) 「店の端末のみ」との組  so(3) 札が出る人と出ない人・札の状態
 *  so(4) 字の出し分け  so(5) 道と画面の結線  so(6) 旗が false の間は前と同じ
 *  旗は中で切り替える（__set0367ForTest）。関数（0367）の動きは役の SQL が見る。
 */
import fs from "node:fs";
import { MIG_0367_APPLIED, __set0367ForTest } from "../lib/nox/rules-0175/flag";
import { PUNCH_CHOICE4_NOTE, PUNCH_CHOICE4_OPTIONS, offDutyActionTextOf, punchChoice4FormOf, punchChoice4Of, punchChoice4OptionsOf, punchSetupOptionsOf, type PunchChoice4 } from "../lib/nox/shift/punch-mode";
import { PUNCH_METHOD_FIRST_TEXT, SELF_ONLY_KIOSK_TEXT, offDutyPhoneTextOf, offDutyWhereOf, punchMethodFirstOf, punchSelfOnlyOf, setOffDutyWhere, staffPunchCardShownOf } from "../lib/nox/punch/self-only";
import { staffPunchButtonsOf, staffPunchCardOf, staffPunchHeadOf } from "../lib/nox/punch/staff-card";
import { registerVisibilityOf } from "../lib/nox/register/register-visibility";
import { selfPunchErrJa } from "../lib/nox/punch/self-client";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { errJa } from "../lib/nox/errors";
import { entryValuesOf } from "../lib/nox/master/entry-values";
import { punchMarksOf } from "../lib/nox/punch/marks";
import type { PunchMethods } from "../lib/nox/store/ops-profile";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, got?: unknown) => { if (ok) pass++; else fails.push(name + (got === undefined ? "" : ` got=${JSON.stringify(got)}`)); };
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const J = JSON.stringify;
const BASE: PunchMethods = { self: true, proxy: false, kiosk: true, cast_kiosk: true };
const FIVE: PunchChoice4[] = ["device", "any", "self_only", "store", "cast_off"];

// (6) 旗が false の間
__set0367ForTest(false);
const phone: PunchMethods = { ...BASE, kiosk: false };
check("so(6-1) 旗 false＝選びは前の 4 つ・初期設定は 3 つ・値の写しは「本人のスマホからも」のまま", J(punchChoice4OptionsOf()) === J(PUNCH_CHOICE4_OPTIONS) && punchSetupOptionsOf().length === 3 && punchChoice4Of("punch", phone) === "any" && J(punchChoice4FormOf("any", phone).punch_methods) === J({ ...phone, self: true }));
check("so(6-2) 旗 false＝スマホだけの店・断りの組・札のどれも立たない", !punchSelfOnlyOf({}, phone) && !punchMethodFirstOf({ punchMode: "punch", pm: phone, restrictMode: "tablet" }));

__set0367ForTest(true);
// (1)
check("so(1-1) 旗 true＝5 つ・「本人のスマホだけ」は 3 つ目・初期設定は 4 つ", J(punchChoice4OptionsOf().map(([k]) => k)) === J(FIVE) && punchChoice4OptionsOf()[2][1] === "本人のスマホだけ" && J(punchSetupOptionsOf().map(([k]) => k)) === J(["device", "any", "self_only", "store"]));
for (const from of FIVE) for (const to of FIVE) {
  const a = punchChoice4FormOf(from, BASE), b = punchChoice4FormOf(to, a.punch_methods);
  check(`so(1-2) ${from} → ${to}＝選びはその値になる`, punchChoice4Of(b.punch_mode, b.punch_methods) === to, b);
  if (from === "self_only" && to !== "self_only" && to !== "store") check(`so(1-3) 本人のスマホだけ → ${to}＝打刻端末が ON に戻る`, b.punch_methods.kiosk === true, b);
}
check("so(1-4) 店の代行は変えない（本人のスマホだけ）", punchChoice4FormOf("self_only", BASE).punch_methods.proxy === false && punchChoice4FormOf("self_only", { ...BASE, proxy: true }).punch_methods.proxy === true);
check("so(1-5) 印「打刻端末」を外す＝選びも「本人のスマホだけ」", punchChoice4Of("punch", { ...BASE, kiosk: false }) === "self_only");
check("so(1-6) 説明の字", PUNCH_CHOICE4_NOTE.self_only === "キャストもスタッフも店長も、自分のスマホで打刻します。店の端末からは打刻できません。");
check("so(1-7) 打刻しない店・本人のスマホ OFF の店・鍵の無い店は、スマホだけの店ではない", !punchSelfOnlyOf({ punch_mode: "store" }, phone) && !punchSelfOnlyOf({}, { self: false, kiosk: false }) && !punchSelfOnlyOf({}, null) && !punchSelfOnlyOf({}, {}) && punchSelfOnlyOf({}, { kiosk: false }));

// (2)
const mf = (pm: Partial<PunchMethods>, r: string | null, m = "punch") => punchMethodFirstOf({ punchMode: m, pm: pm as PunchMethods, restrictMode: r });
check("so(2-1) 断る組は「本人のスマホだけ」×「店の端末のみ」だけ", mf(phone, "tablet") && ["gps", "ip", "either", "both", null].every((r) => !mf(phone, r)) && !mf(BASE, "tablet") && !mf(phone, "tablet", "store") && !mf({ self: false, kiosk: false }, "tablet"));
const sp = src("app/(manage)/master/store-profile-panel.tsx"), pr = src("app/(manage)/master/punch-rules-panel.tsx"), sw = src("app/(manage)/setup/setup-wizard.tsx");
const sf = sp.slice(sp.indexOf("const setPunch = "), sp.indexOf("const setOps = "));
check("so(2-2) 店舗設定＝断る時は値を入れずに判定方法の欄へ・選びも 3 つの印も同じ口", /goPunchMethod\(\); return; \}/.test(sf) && sf.indexOf("return;") < sf.indexOf("setForm(") && sp.includes("setPunch(x.punch_mode, x.punch_methods)") && sp.includes("setPunch(form.punch_mode, { ...form.ops.punch_methods, [k]: e.target.checked })"));
check("so(2-3) 打刻の設定＝スマホだけの店では「店の端末のみ」を出さない・もう両方の店は何も選ばれていない形", pr.includes('.filter((v) => !(selfOnly && v === "tablet"))') && pr.includes('value={methodFirst ? "" : form.mode') && pr.includes('data-punch-method="1"'));
check("so(2-4) 初期設定＝断る時は値を入れない・［判定方法を選ぶ］は別の窓", sw.includes("setMethodFirst(ng); if (!ng) up(") && sw.includes('href="/master/store-profile?tab=shift&at=punch-rules" target="_blank"') && src("app/(manage)/setup/page.tsx").includes("punch_restrict_mode"));
check("so(2-6) 初期設定＝下書きに残った「本人のスマホだけ」×「店の端末のみ」も先に知らせる（STEP 7 と確認の頁）・戻ったら読み直す", sw.includes("const methodFirstLeft = methodFirstOf(S.punch.how);") && sw.includes("{methodFirstShown && <p role=") && sw.includes("...(methodFirstLeft ? [[6, ") && sw.includes('window.addEventListener("focus", again)'));
check("so(2-5) 初期設定の保存＝本人のスマホ ON・打刻端末 OFF", src("lib/nox/setup/v5.ts").includes('punch_methods: { self: S.punch.how === "any" || S.punch.how === "self_only", proxy: true, kiosk: S.punch.how !== "self_only" }'));

// (3)
const shown = (role: string, o: Partial<{ selfOnly: boolean; managerPunch: boolean; onKiosk: boolean }> = {}) => staffPunchCardShownOf({ role, selfOnly: true, managerPunch: true, onKiosk: false, ...o });
check("so(3-1) 札＝スタッフと店長だけ（経営者・キャスト・運営には出さない）", shown("staff") && shown("manager") && !shown("owner") && !shown("cast") && !shown("admin"));
check("so(3-2) 札＝店長の打刻 OFF は店長だけ出さない・店の端末の本人の画面・今の形の店には出さない", !shown("manager", { managerPunch: false }) && shown("staff", { managerPunch: false }) && !shown("staff", { onKiosk: true }) && !shown("manager", { onKiosk: true }) && !shown("staff", { selfOnly: false }));
const P = (kind: string, at: string) => ({ kind, punched_at: at });
const T = { a: "2026-12-25T11:03:00Z", b: "2026-12-25T12:30:00Z", c: "2026-12-25T16:10:00Z" };
const cd = (ps: { kind: string; punched_at: string }[], br: string | null = null) => staffPunchCardOf({ punches: ps, openBreakAt: br, breakOn: true });
check("so(3-3) 札の状態＝未出勤／出勤中／休憩中／退勤（順不同でも最後の打刻）", staffPunchHeadOf(cd([])) === "未出勤" && staffPunchHeadOf(cd([P("in", T.a)])).startsWith("出勤中 20:03") && staffPunchHeadOf(cd([P("in", T.a)], T.b)).startsWith("休憩中 21:30") && staffPunchHeadOf(cd([P("out", T.c), P("in", T.a)])).startsWith("退勤 "), [staffPunchHeadOf(cd([P("in", T.a)])), staffPunchHeadOf(cd([P("out", T.c), P("in", T.a)]))]);
check("so(3-4) ボタン＝出勤中は退勤だけ・退勤の後も出勤を出す（出直し）", J(staffPunchButtonsOf("open")) === J({ in: false, out: true }) && J(staffPunchButtonsOf("closed")) === J({ in: true, out: false }) && J(staffPunchButtonsOf("none")) === J({ in: true, out: false }));
const mk = punchMarksOf([{ cast_id: "d1", within_geofence: false }, { cast_id: "d2", within_geofence: false, geo_override: true }, { cast_id: "d3", within_schedule: false }, { cast_id: "d4", within_geofence: null, within_schedule: null }, { cast_id: "d5", within_geofence: true, within_schedule: true }]);
check("so(3-5) 勤怠の印＝範囲外・範囲外（理由あり）・予定外だけ", J([...mk]) === J([["d1", ["範囲外"]], ["d2", ["範囲外（理由あり）"]], ["d3", ["予定外"]]]));

// (4)
check("so(4-1) 打刻する所の字＝スタッフはホームで・キャストはマイページで・今の形の店は前の字", offDutyPhoneTextOf(offDutyWhereOf(true, "staff"), "レジを開けます") === "出勤してからレジを開けます（ホームで出勤の打刻をしてください）" && offDutyPhoneTextOf(offDutyWhereOf(true, "cast"), "操作できます") === "出勤してから操作できます（マイページで出勤の打刻をしてください）" && offDutyPhoneTextOf(offDutyWhereOf(false, "staff"), "レジを開けます") === null);
const before = [rpcErrJa("off duty"), errJa("off duty"), offDutyActionTextOf(false)];
check("so(4-2) 何も入れない時・サーバーでは前の字のまま", before[0] === "出勤してからレジを開けます（店の端末で出勤の打刻をしてください）" && before[1] === before[0] && before[2] === "出勤してから操作できます（店の端末で出勤の打刻をしてください）" && (setOffDutyWhere("home"), rpcErrJa("off duty") === before[0]));
(globalThis as { window?: unknown }).window = {};
setOffDutyWhere("home");
check("so(4-3) スマホだけの店＝辞書 2 つと「操作できます」がホームでの字・打刻しない店の字は変えない", rpcErrJa("off duty").includes("ホームで出勤") && errJa("off duty").includes("ホームで出勤") && offDutyActionTextOf(false).includes("ホームで出勤") && offDutyActionTextOf(true).includes("確定シフトの時間内"));
setOffDutyWhere("device"); delete (globalThis as { window?: unknown }).window;
const vis = (selfOnly: boolean, punchMode: string | null = null) => registerVisibilityOf({ role: "staff", canRegister: true, access: { allowed: false, reason: "off_duty" }, gateOn: true, punchMode, selfOnly }).note;
check("so(4-4) レジの案内＝ホームで出勤すると／店の端末で出勤すると／打刻しない店はシフトの窓", vis(true) === "ホームで出勤するとレジが使えます" && vis(false) === "店の端末で出勤するとレジが使えます" && vis(true, "store") === "確定シフトの時間内にレジが使えます");
check("so(4-5) 断りの字（関数の英字を裸で出さない）", errJa("punch self only") === SELF_ONLY_KIOSK_TEXT && errJa("punch method first") === PUNCH_METHOD_FIRST_TEXT && rpcErrJa("manager punch off") === "店長の打刻は使っていません" && rpcErrJa("on kiosk") === "店の端末からは打刻できません。自分のスマホで打刻してください");
const CODES = ["terminal_only", "geofence_blocked", "geofence_unavailable", "no shift", "self disabled", "manager punch off", "on kiosk", "already in", "not in", "on break", "already on break", "not on break", "break disabled", "confirmed", "forbidden", "unauthenticated"];
check("so(4-6) 札の断りは全部和文", CODES.every((c) => !/打刻できませんでした（/.test(selfPunchErrJa(c))), CODES.filter((c) => /打刻できませんでした（/.test(selfPunchErrJa(c))));
const ev = entryValuesOf({ store: { settings_json: {}, punch_methods: { self: true, kiosk: false }, punch_restrict_mode: "gps", punch_lat: 35, punch_lng: 139 }, hours: [], seats: [], products: 0, categories: 0, plans: 0, rules: [], deductions: [], referrers: 0, customBacks: 0, staffDeadline: null }, "owner");
check("so(4-7) 設定の入口の 18 行目＝本人のスマホだけ・位置情報で判定", J((ev as Record<string, unknown>).punch ?? null).includes("本人のスマホだけ・位置情報で判定"), (ev as Record<string, unknown>).punch);

// (5)
const rt = src("app/api/punch/staff/route.ts"), pa = src("app/mine/punch-actions.tsx"), sv = src("lib/nox/punch/staff-card-server.ts"), kp = src("app/kiosk/page.tsx");
const iK = rt.indexOf("KIOSK_PERSON_COOKIE)?.value"), iR = rt.indexOf('admin.rpc("staff_');
check("so(5-1) 道＝旗 → 本人 → 店の端末の本人の画面を断る → 関数の順・on_kiosk を必ず渡す・IP はサーバー", rt.indexOf("mig0367On()") < rt.indexOf("getUser()") && rt.indexOf("getUser()") < iK && iK > 0 && iK < iR && rt.includes("on_kiosk: false") && rt.includes("p_on_kiosk: false") && rt.includes('clientIpOf((await headers()).get("x-forwarded-for"))') && !rt.includes("b.store_id") && !rt.includes("b.ip"));
check("so(5-2) 札＝旗の前は何も読まない・cookie のある画面は出さない・ホームのいちばん上と自分の勤怠の上", sv.indexOf("mig0367On()") < sv.indexOf("await cookies()") && sv.includes("if (onKiosk) return null;") && src("app/(manage)/dashboard/page.tsx").includes("{punchCard}\n    {myCard}") && src("app/(manage)/staff/me/page.tsx").includes("<StaffPunchCard data={punchData} />"));
check("so(5-3) 部品＝キャストは前の道のまま・スタッフは staff の道・送りと控除は聞かない", pa.includes('who = "cast"') && pa.includes('rpc("break_self", { p_action: action })') && pa.includes("await staffBreak(action)") && src("components/nox/staff-punch-card.tsx").includes('who="staff" okuriMode="none"'));
check("so(5-4) 端末＝スマホだけの店の字・断られたら店の設定を読み直す（打刻と休憩）", kp.includes("{SELF_ONLY_KIOSK_TEXT}") && kp.split("punch self only/.test(error.message)) void loadList()").length === 3 && src("app/api/kiosk/punch-methods/route.ts").includes("selfOnly: true"));
check("so(5-5) 印の列は旗の後だけ読む（列は 0367 が足す）", src("app/(manage)/staff/staff-work-panel.tsx").includes('select(mig0367On() ? "membership_id, biz_date, kind, punched_at, within_geofence, geo_override, within_schedule"'));
check("so(5-6) 旗は当てた後 true（12/26 05:38:02）", MIG_0367_APPLIED === true);
__set0367ForTest(null);

if (fails.length) { console.error(`verify:nox-self-only FAIL ${fails.length} / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-self-only ALL PASS (${pass} assertions)`);
