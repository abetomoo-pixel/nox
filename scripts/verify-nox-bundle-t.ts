/* verify:nox-bundle-t — 束 T（出勤の時刻の段・裁定579／584・食い違い 99／276・12/8 夜便）の純関数と配線の検査（DB を使わない）。
 *  (1) シフトの時間（0293）：物差しの差し替え・警告の字・欄の止め・断りの字
 *  (2) 打刻の 4 択（99）：今の値の読み・保存の形・説明の字
 *  (3) 店舗情報の住所・電話（579・597）：送り返す引数
 *  (4) 配線の字の pin：旗は false（0292・0293）・営業時間の select は旗の後ろ・レシートの住所・電話は見せるだけ・料金・会計の登録番号は編集できるまま（597）・店舗情報は登録番号を扱わず料金・会計への道だけ・控除・送りは猶予の欄を出さず道だけ・猶予の枠は制度を見ない */
import { readFileSync } from "node:fs";
import { shiftWindowRowsOf, hoursOutsideTextOf, shiftHoursErrOf, shiftHoursRpcErrJa, shiftHoursStatus, type BusinessHourRow } from "../lib/nox/business-hours";
import { punchChoice4Of, punchChoice4FormOf, PUNCH_CHOICE4_OPTIONS, PUNCH_CHOICE4_NOTE, PUNCH_CHOICE_OPTIONS } from "../lib/nox/shift/punch-mode";
import { contactOf, receiptArgsOf } from "../lib/nox/store/contact";
import { MIG_0292_APPLIED, MIG_0293_APPLIED } from "../lib/nox/rules-0175/flag";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${name}${detail === undefined ? "" : `: ${JSON.stringify(detail).slice(0, 300)}`}`); };
const src = (f: string) => readFileSync(f, "utf8");

// (1) シフトの時間
const rows: BusinessHourRow[] = [
  { dow: 5, is_closed: false, open_hm: "20:00", close_hm: "25:00", shift_start_hm: "16:00", shift_end_hm: "26:00" },
  { dow: 6, is_closed: false, open_hm: "20:00", close_hm: "25:00", shift_start_hm: null, shift_end_hm: null },
  { dow: 1, is_closed: true, open_hm: null, close_hm: null, shift_start_hm: "17:00", shift_end_hm: "25:00" },
];
const sw = shiftWindowRowsOf(rows);
check("(1) シフトの時間のある曜日は open／close をシフトの時間に（印 by_shift）・無い曜日と定休日はそのまま", sw[0].open_hm === "16:00" && sw[0].close_hm === "26:00" && sw[0].by_shift === true && sw[1] === rows[1] && sw[2] === rows[2], sw);
// 2026-12-11＝金曜・2026-12-12＝土曜
check("(1) 金曜 16:00〜20:00 のシフト＝シフトの時間の中（営業時間では外）", shiftHoursStatus("2026-12-11", "16:00", "20:00", sw).status === "inside" && shiftHoursStatus("2026-12-11", "16:00", "20:00", rows).status === "outside");
check("(1) 金曜 15:00 からは外・字は「シフトの時間の外です（シフトの時間 16:00-26:00）」", shiftHoursStatus("2026-12-11", "15:00", "20:00", sw).status === "outside" && hoursOutsideTextOf(sw[0]) === "シフトの時間の外です（シフトの時間 16:00-26:00）");
check("(1) シフトの時間の無い土曜は今の字「営業時間外です（営業 20:00-25:00）」", hoursOutsideTextOf(sw[1]) === "営業時間外です（営業 20:00-25:00）");
check("(1) 定休日はシフトの時間があっても定休日（closed）", shiftHoursStatus("2026-12-07", "17:00", "20:00", sw).status === "closed");
check("(1) 欄の止め：両方空は通る・片方だけ・逆・形の誤り", shiftHoursErrOf("", "") === null && shiftHoursErrOf("16:00", "26:00") === null && !!shiftHoursErrOf("16:00", "") && !!shiftHoursErrOf("20:00", "19:00") && !!shiftHoursErrOf("24:00", "26:00") && !!shiftHoursErrOf("16:00", "48:00"));
check("(1) 断りの字（closed day／no hours／bad hours／forbidden）・ほかは null", shiftHoursRpcErrJa("closed day")!.includes("定休日") && shiftHoursRpcErrJa("no hours")!.includes("営業時間を保存") && shiftHoursRpcErrJa("bad hours")!.includes("時刻") && shiftHoursRpcErrJa("forbidden")!.includes("権限") && shiftHoursRpcErrJa("billing locked") === null);

// (2) 打刻の 4 択
const pm = { self: true, proxy: true, kiosk: true, cast_kiosk: true };
check("(2) 4 択の字（初期設定の 3 択は変えない）", PUNCH_CHOICE4_OPTIONS.map((x) => x[0]).join(",") === "device,any,store,cast_off" && PUNCH_CHOICE_OPTIONS.length === 3);
check("(2) 今の値：打刻しない＞キャストだけ打刻しない＞本人のスマホ＞端末だけ", punchChoice4Of("store", { ...pm, self: false, cast_kiosk: false }) === "store" && punchChoice4Of("punch", { self: false, proxy: true, kiosk: true, cast_kiosk: false }) === "cast_off" && punchChoice4Of("punch", pm) === "any" && punchChoice4Of("punch", { ...pm, self: false }) === "device");
const f4 = punchChoice4FormOf("cast_off", pm);
check("(2) キャストだけ打刻しない＝punch・self OFF・端末のキャストの打刻 OFF・代行 ON・端末は ON のまま", f4.punch_mode === "punch" && JSON.stringify(f4.punch_methods) === JSON.stringify({ self: false, kiosk: true, cast_kiosk: false, proxy: true }), f4);
const back = punchChoice4FormOf("device", f4.punch_methods);
check("(2) キャストだけ打刻しない → 端末だけ＝端末とキャストの打刻を ON・本人のスマホ OFF（往復で 4 択の値が合う）", punchChoice4Of(back.punch_mode, back.punch_methods) === "device" && punchChoice4Of(f4.punch_mode, f4.punch_methods) === "cast_off" && punchChoice4Of(punchChoice4FormOf("any", f4.punch_methods).punch_mode, punchChoice4FormOf("any", f4.punch_methods).punch_methods) === "any", back);
check("(2) 打刻しない＝punch_methods は触らない", JSON.stringify(punchChoice4FormOf("store", pm)) === JSON.stringify({ punch_mode: "store", punch_methods: pm }));
check("(2) 説明の字：キャストだけ打刻しない＝記録の無い日は 0 時間・打刻しない＝確定シフトの時間", PUNCH_CHOICE4_NOTE.cast_off.includes("記録の無い日は 0 時間です（確定シフトの時間にはなりません）") && PUNCH_CHOICE4_NOTE.store.includes("実働は確定シフトの時間"));

// (3) 店舗情報
const cur = contactOf({ settings_json: { receipt_address: "A", receipt_tel: "T", receipt_footer: "F", invoice_reg_no: "Tsj" }, invoice_reg_no: "T1234567890123", business_tax_status: "taxable", price_display: "tax_excluded", invoice_status: "registered", tax_rounding: "round" });
check("(3) 住所・電話の保存＝フッタと settings_json の番号は読んだ値のまま", JSON.stringify(receiptArgsOf("s", { address: "A2", tel: "T2" }, cur)) === JSON.stringify({ p_store_id: "s", p_address: "A2", p_tel: "T2", p_reg_no: "Tsj", p_footer: "F" }));

// (4) 配線の字の pin
check("(4) 旗 0292・0293 は true（★門 3：0292 は 2026-12-10 13:22:27・0293 は 13:22:39 に本番へ適用・検証の全行が期待どおり＝false の pin を張り替えた）", (MIG_0292_APPLIED as boolean) === true && (MIG_0293_APPLIED as boolean) === true);
const sb = src("app/(manage)/shift/shift-board.tsx");
check("(4) シフトの画面：列は旗の後ろでだけ select・物差しは shiftWindowRowsOf・警告の字は hoursOutsideTextOf（2 か所）", sb.includes(`.select(mig0293On() ? "dow, is_closed, open_hm, close_hm, shift_start_hm, shift_end_hm" : "dow, is_closed, open_hm, close_hm")`) && sb.includes("shiftWindowRowsOf(") && (sb.match(/hoursOutsideTextOf\(/g) ?? []).length === 2 && !sb.includes("営業時間外です（営業"));
const bp = src("app/(manage)/master/business-hours-panel.tsx");
check("(4) 営業時間・定休日：シフトの時間の枠は旗の後ろ", bp.includes("{mig0293On() && storeSel && <ShiftHoursCard"));
const pr = src("app/(manage)/master/printer-panel.tsx");
check("(4) レシート・プリンタ：住所・電話は見せるだけ・保存は読んだ値を送り返す", pr.includes(`p_address: initialProfile.address, p_tel: initialProfile.tel`) && pr.includes(`data-contact-readonly="address"`) && !pr.includes("setProfile({ ...profile, address"));
const pb = src("app/(manage)/master/pricing/pricing-board.tsx");
check("(4) 料金・会計：登録番号の欄は編集できるまま（597・main の字）・店舗情報への道は無い", !pb.includes(`data-regno-readonly="T"`) && pb.includes("onChange={(e) => { setTReg(e.target.value); setRegErr(null); }}") && !pb.includes("/master/store-profile?tab=info"));
const cp = src("app/(manage)/master/store-contact-panel.tsx");
check("(4) 店舗情報：登録番号の欄と税設定の保存は無い・料金・会計への道（597）", !cp.includes("set_store_tax_config") && !cp.includes("適格請求書発行事業者 登録番号") && cp.includes("/master/pricing?tab=checkout"));
const db = src("app/(manage)/master/cast-comp/deduction/deduction-board.tsx");
check("(4) 控除・送り：猶予の欄（PenaltyTab）を出さず「シフトと打刻を開く」", !db.includes("<PenaltyTab") && db.includes(`href="/master/store-profile?tab=shift"`));
const gp = src("app/(manage)/master/grace-panel.tsx"), pg = src("app/(manage)/master/store-profile/page.tsx");
check("(4) 猶予の枠は制度の ON／OFF を見ない・シフトと打刻のタブに出す・店舗情報のタブに住所等の枠", !gp.includes("isSectionOn") && pg.includes(`{tab === "shift" && <GracePanel`) && pg.includes(`{tab === "info" && <StoreContactPanel`));
const sp = src("app/(manage)/master/store-profile-panel.tsx");
check("(4) 店舗設定の打刻：旗 0197 の後は 4 択だけ（別の問い「キャストの打刻」は旗の前だけ）", sp.includes("options={punchChoice4OptionsOf()}") /* ★0367: 旗の後は 5 つ */ && sp.includes("{!mig0197On() && (<>"));
const he = src("app/(manage)/master/cast-comp/plan/hourly-bands-editor.tsx");
check("(4) 時間帯の時給の説明（裁定584 の 2）", he.includes("0 円の時間帯は、段や保証があっても時給なし。") && he.includes("個別に時給を上書きしている人は、0 円の時間帯だけ時給なしになり") && !he.includes("個別に時給を上書きしている人には使いません"));

if (fails.length) { console.log(`verify:nox-bundle-t FAIL ${fails.length}（pass ${pass}）`); for (const f of fails) console.log(" - " + f); process.exit(1); }
console.log(`verify:nox-bundle-t OK (${pass} checks)`);
