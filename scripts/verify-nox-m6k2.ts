/*
 * verify:nox-m6k2 — 便 M6 のメニューテンプレート（client のみ）と K client 第 2 便（キオスクのシフト・日報＝本体の包み）の純関数と配線（2026-11-02 夜）。
 *  (1) テンプレート＝CSV 4 本から生成した menu_v6.json（キャバクラ 3 価格帯＋スナック・代用 ガールズバー→スナック／ラウンジ・バー→地方都市）・料金システムは設定の欄へ
 *  (2) applyMenuTemplate＝税は内税・バックは 0・割りもの無料・全体 ±%（100 円単位）・指名料／セット／延長／VIP・開始は確認 2 つまで不可
 *  (3) K client 第 2 便＝/kiosk-shift・/kiosk-report は KioskWorkspace（端末ログイン→操作担当→本体）・在庫は案内のまま（DDL 待ち）・タイルの ready
 *  使い方: npm run verify:nox-m6k2（env 不要・DB 不触）
 */
import fs from "node:fs";
import { adjustPrice, applyMenuTemplate, menuTemplatesFor, tplStartBlockedOf } from "../lib/nox/setup/menu-template";
import { applyType, v5DefaultState } from "../lib/nox/setup/v5";
import { KIOSK_FEATURE_READY } from "../lib/nox/rules-0175/kiosk";
import { bizDaysOfMonth, spreadOverDays, staffLaborOf } from "../lib/nox/staff/labor";
import { staffListedMemsOf, staffListedOf } from "../lib/nox/staff/listed"; // ★#109
import { staffHoursOf, staffPayOf, type StaffContract, type StaffPunch } from "../lib/nox/staff/pay"; // ★#109
import { staffLaborRowOf } from "../lib/nox/staff/labor"; // ★#109
import { staffShiftMinutesByDateOf, staffStoreModeDaysOf, staffStoreModeShiftMemIdsOf, type StaffShiftRow } from "../lib/nox/staff/store-mode-hours"; // ★#109-8

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// (1)
const cab = menuTemplatesFor("cabaret"), gb = menuTemplatesFor("girlsbar"), lo = menuTemplatesFor("lounge"), sn = menuTemplatesFor("snack");
check("m6(1-1) キャバクラ＝3 価格帯・スナック＝1・代用＝ガールズバー→スナック／ラウンジ→キャバクラ地方都市", cab.length === 3 && sn.length === 1 && gb[0]?.key === "snack" && gb[0].substitute && lo[0]?.key === "cabaret_regional_city" && lo[0].substitute, { cab, gb, lo });
const json = JSON.parse(src("lib/nox/setup/templates/menu_v6.json"));
const kab = json.templates.cabaret_kabukicho;
check("m6(1-2) 料金システムはメニューに入らない（セット・延長・指名・場内・同伴・VIP は pricing）・キープ 23（ウイスキー・焼酎）・バック未入力 9", kab.pricing.set?.[0]?.price === 8000 && kab.pricing.hon === 3000 && kab.menu.every((c: { cat: string }) => c.cat !== "料金システム") && kab.menu.flatMap((c: { items: { keep: boolean }[] }) => c.items).filter((i: { keep: boolean }) => i.keep).length === 23 && kab.menu.flatMap((c: { items: { backPending: boolean }[] }) => c.items).filter((i: { backPending: boolean }) => i.backPending).length === 9);
// (2)
const base = { ...applyType(v5DefaultState("2026-11-02"), "cabaret"), tax: "ex" as const };
const a = applyMenuTemplate(base, "cabaret_kabukicho", { mixFree: true, adjPct: -10 });
const items = a.menu.flatMap((c) => c.items);
check("m6(2-1) 税は内税・バックは全部 0・指名料 3,000・セット 8,000×0.9＝7,200・確認 2 つは未", a.tax === "in" && items.every((i) => i.b === 0) && a.fees.hon === 3000 && a.rules[0].set === 7200 && !a.tplConfirm.pricing && !a.tplConfirm.backs, { set: a.rules[0]?.set });
check("m6(2-2) 割りもの無料＝0 円・adjustPrice（100 円単位・0 は 0）", a.menu.filter((c) => /割りもの/.test(c.cat)).flatMap((c) => c.items).every((i) => i.p === 0) && adjustPrice(1550, 0) === 1600 && adjustPrice(0, 10) === 0 && adjustPrice(8000, -10) === 7200);
check("m6(2-3) 開始の柵＝テンプレートを入れたら確認 2 つまで不可・入れていなければ柵なし", tplStartBlockedOf(a) !== null && tplStartBlockedOf({ ...a, tplConfirm: { pricing: true, backs: true } }) === null && tplStartBlockedOf({}) === null);
const wz = src("app/(manage)/setup/setup-wizard.tsx");
check("m6(2-4) 初期設定＝テンプレートの欄（価格帯・割りもの無料・±%）と確認の 2 つ・開始ボタンは tplBlocked で止まる", wz.includes('data-setup-template="1"') && wz.includes('data-setup-template-confirm="1"') && wz.includes("disabled={run.running || !type || !isOwner || !!tplBlocked || okuriFlatBaseMissingOf(S) /* ★■6-1: 段の番号から飛んでも始められない */ || punchRoundConsentMissingOf(S) /* ★2026-11-24 丸めの同意 */}") /* ★枝 setup-consent-1124 の同意の柵に合わせた */);
// (3)
/* ★裁定469（M-128・2026-11-09）: 包み（kiosk-workspace）と views は廃止 */
check("m6(3-1) ★裁定469（M-128・2026-11-09）: /kiosk-shift・/kiosk-report・/kiosk-register・/kiosk-inventory は /kiosk へ redirect（簡易画面は廃止）", ["register", "shift", "inventory", "report"].every((f) => fs.readFileSync(`app/kiosk-${f}/page.tsx`, "utf8").includes('redirect("/kiosk");')));
check("m6(3-2) ★裁定469（M-128・2026-11-09）: タイル → PIN → 本店の同じページ（レジ＝/register・シフト＝/shift・在庫＝/master/stock・日報＝/report）・READY は全部 true", fs.readFileSync("app/kiosk/page.tsx", "utf8").includes("onClick={() => setTileDest(KIOSK_FEATURE_HREF[k])}") && fs.readFileSync("app/kiosk/page.tsx", "utf8").includes("<KioskPersonEntry dest={tileDest} open onClose={() => setTileDest(null)} />") && fs.readFileSync("components/nox/kiosk-person-entry.tsx", "utf8").includes("window.location.assign(dest ?? r.dest);") && KIOSK_FEATURE_READY.shift && KIOSK_FEATURE_READY.report && KIOSK_FEATURE_READY.inventory && KIOSK_FEATURE_READY.register);

check("m6(3-3) ★裁定469（M-128・2026-11-09）: 表示だけの今日のシフト・直近の日報（kiosk-views）は削除＝本店の /shift・/report を本人の権限で", !fs.existsSync("components/nox/kiosk-workspace.tsx") && !fs.existsSync("components/nox/kiosk-views.tsx") && !fs.existsSync("components/nox/kiosk-feature-page.tsx"));

// (4) スタッフ給与のコスト計上（client）
check("m6(5-7) #109 在籍を解除した人の行に印「解除」（スタッフ一覧と同じ字・同じ色・在籍中の行には出さない）", src("app/(manage)/staff/staff-work-panel.tsx").includes('{!r.m.is_active && <span style={{ marginLeft: 6, fontSize: 11, fontWeight: 700, color: "var(--bad)" }} data-staff-work-inactive={r.m.id}>解除</span>}'));
const bd = bizDaysOfMonth("2026-11", new Set([0]), new Set(["2026-11-03"]), new Set(["2026-11-08"]));
check("m6(4-1) 営業日＝定休曜日（日）を除き・臨時休業を除き・特別営業を足す（2026-11＝30 日－日曜 5＋特別営業 1－臨時休業 1＝25）", bd.length === 25 && bd.includes("2026-11-08") && !bd.includes("2026-11-03") && !bd.includes("2026-11-01"), bd.length);
const sp = spreadOverDays(250000, bd);
check("m6(4-2) 月給の日割り＝合計は月額と一致（端数は最後の営業日）", Object.values(sp).reduce((a, v) => a + v, 0) === 250000 && sp[bd[0]] === 10000);
{ // ★#109（そろえる patch を積んだときだけ）: 月報のスタッフ人件費の見込み＝給与の画面と同じ関数で人を選ぶ
  const mr109 = src("app/(manage)/report/month-report.tsx");
  check("m6(5-6) #109 月報の見込み＝在籍を解除した人の所属も読み、staffListedMemsOf（この月に打刻のある所属）で選ぶ・在籍だけに絞る読み方は残らない・人件費の式の行は変えていない",
    mr109.includes('supabase.from("memberships").select("id, is_active").eq("store_id", storeId).in("role", ["staff", "manager"]),')
    && mr109.includes('const mm = { data: staffListedMemsOf((mmAll.data ?? []) as { id: string; is_active: boolean }[], new Set<string>([...((pp.data ?? []) as { membership_id: string }[]).map((x) => x.membership_id), ...(smShifts ? staffStoreModeShiftMemIdsOf(smShifts, smToday, (mid, bd) => absentOf(mid).has(bd)) : [])]), new Set<string>()) };') // ★#109-8: 打刻しない店の確定シフトの人も（張り替え）
    && !mr109.includes('.in("role", ["staff", "manager"]).eq("is_active", true)') && mr109.includes("((mm.data ?? []) as { id: string }[]).reduce((a, m) => a + staffLaborOf("));
}
const days = [{ bizDate: "2026-11-02", minutes: 300 }, { bizDate: "2026-11-04", minutes: 360 }];
check("m6(4-3) 時給＝実働×時給・当欠の日は 0・日給＝出勤日・月給は当欠でも減らさない（相談役確認待ち）", staffLaborOf({ pay_kind: "hourly", hourly: 1200, fixed_allowance: 0 }, days, new Set(["2026-11-04"]), bd).total === 6000
  && staffLaborOf({ pay_kind: "daily", hourly: 0, fixed_allowance: 0, daily: 9000 }, days, new Set(), bd).total === 18000 && staffLaborOf({ pay_kind: "monthly", hourly: 0, fixed_allowance: 0, monthly: 250000 }, days, new Set(["2026-11-04"]), bd).total === 250000);
check("m6(4-4) 月報に「スタッフ人件費（見込み／確定）」の行（確定＝staff_attendance_locks・社保の事業主負担は含まない）", fs.readFileSync("app/(manage)/report/month-report.tsx", "utf8").includes("<RpLine l={`スタッフ人件費（${staffLabor.confirmed ? \"確定\" : \"見込み\"}）`}"));

// (5) ★#109（Agoora の決め 2026-11-29 16:58 の 3）: スタッフの勤怠・報酬の表と月の確定に並べる人＝在籍中の人＋在籍を解除した人のうち、その月に打刻か確定額の行がある人。額の式は変えない（月給は今の式のまま）
{
  const M = (id: string, is_active: boolean) => ({ id, is_active });
  const mems109 = [M("a", true), M("b", false), M("c", false), M("d", false), M("e", false), M("f", true)];
  const punch109 = (mid: string, d: string, hours: number): StaffPunch[] => [{ membership_id: mid, biz_date: d, kind: "in", punched_at: `${d}T10:00:00.000Z` }, { membership_id: mid, biz_date: d, kind: "out", punched_at: new Date(Date.parse(`${d}T10:00:00.000Z`) + hours * 3_600_000).toISOString() }];
  const P109: Record<string, StaffPunch[]> = { a: [...punch109("a", "2026-10-05", 5), ...punch109("a", "2026-10-06", 5)], b: [...punch109("b", "2026-10-01", 6), ...punch109("b", "2026-10-02", 6), ...punch109("b", "2026-10-03", 6)], c: punch109("c", "2026-10-01", 8) };
  const C109 = (mid: string, x: Partial<StaffContract>): StaffContract => ({ membership_id: mid, contract_kind: "parttime", hourly: 0, fixed_allowance: 0, tax_class: null, ...x });
  const K109: Record<string, StaffContract> = { a: C109("a", { pay_kind: "hourly", hourly: 1200 }), b: C109("b", { pay_kind: "hourly", hourly: 1500 }), c: C109("c", { contract_kind: "employee", pay_kind: "monthly", monthly: 300000 }), d: C109("d", { contract_kind: "employee", pay_kind: "monthly", monthly: 250000 }), e: C109("e", { contract_kind: "employee", pay_kind: "monthly", monthly: 280000 }), f: C109("f", { contract_kind: "employee", pay_kind: "monthly", monthly: 320000 }) };
  const punched = new Set(Object.keys(P109));
  const ids = (xs: readonly { id: string }[]) => xs.map((x) => x.id).join("");
  // a＝在籍・打刻あり／b＝解除・打刻 3 日（時給）／c＝解除・打刻 1 日（月給）／d＝解除・打刻なし・確定額なし（月給）／e＝解除・打刻なし・確定額の行だけ（月給）／f＝在籍・打刻なし（月給）
  check("m6(5-1) #109 並べる人＝在籍中（打刻なしの月給の人も）＋解除した人で打刻あり＋解除した人で確定額の行あり・解除して打刻も確定額の行も無い人は並べない・並びは変えない",
    ids(staffListedMemsOf(mems109, punched, new Set(["e"]))) === "abcef" && ids(staffListedMemsOf(mems109, punched, new Set())) === "abcf" && ids(staffListedMemsOf(mems109, new Set(), new Set())) === "af", [ids(staffListedMemsOf(mems109, punched, new Set(["e"]))), ids(staffListedMemsOf(mems109, punched, new Set()))]);
  check("m6(5-2) #109 1 人ずつ＝在籍中は常に並ぶ・解除した人は打刻か確定額の行のどちらかで並ぶ・どちらも無ければ並ばない",
    staffListedOf(M("x", true), false, false) && staffListedOf(M("x", false), true, false) && staffListedOf(M("x", false), false, true) && !staffListedOf(M("x", false), false, false));
  // 月の確定に送る行（画面の confirmMonth と同じ作り＝並んだ人のうち契約のある人の staffLaborRowOf）。確定を押せる時は確定額の行が無い＝打刻だけで並ぶ
  const laborOf = (ms: readonly { id: string }[]) => ms.map((m) => staffLaborRowOf(m.id, K109[m.id], staffPayOf(K109[m.id], staffHoursOf(P109[m.id] ?? []))));
  const before = laborOf(mems109.filter((m) => m.is_active)), after = laborOf(staffListedMemsOf(mems109, punched, new Set()));
  const sum = (rs: readonly { amount: number }[]) => rs.reduce((x, r) => x + r.amount, 0);
  const rb = after.find((r) => r.membership_id === "b"), rc = after.find((r) => r.membership_id === "c");
  check("m6(5-3) #109 確定に送る行＝前は在籍の 2 人（12,000＋320,000＝332,000）・後は解除した 2 人が入って 4 人（＋時給 1,500×18h＝27,000＋月給は月額のまま 300,000＝659,000）・在籍の人の行は 1 円も変わらない",
    before.length === 2 && sum(before) === 332000 && after.length === 4 && sum(after) === 659000 && rb?.pay_kind === "hourly" && rb.minutes === 1080 && rb.time_pay === 27000 && rb.amount === 27000 && rc?.pay_kind === "monthly" && rc.monthly === 300000 && rc.amount === 300000
    && JSON.stringify(after.filter((r) => r.membership_id === "a" || r.membership_id === "f")) === JSON.stringify(before), { before: sum(before), after: sum(after), rb, rc });
  check("m6(5-4) #109 額の式は変えない＝月給は打刻の日数に依らず月額（1 日でも 0 日でも 300,000）・日給は日額×日数・時給の正社員の固定手当は月額のまま足す（27,000＋10,000）",
    staffPayOf(K109.c, staffHoursOf(P109.c)).gross === 300000 && staffPayOf(K109.c, []).gross === 300000
    && staffPayOf(C109("b", { contract_kind: "contractor", pay_kind: "daily", daily: 12000 }), staffHoursOf(P109.b)).gross === 36000
    && staffPayOf(C109("b", { contract_kind: "employee", pay_kind: "hourly", hourly: 1500, fixed_allowance: 10000 }), staffHoursOf(P109.b)).gross === 37000);
  const swp109 = src("app/(manage)/staff/staff-work-panel.tsx");
  check("m6(5-5) #109 画面＝店の表は staffListedMemsOf（その月の打刻のある所属・確定額の行のある所属）・本人の画面は在籍の行だけ（今と同じ）・所属は在籍と解除の両方を読む・確定に送る行は表の rows から作る（行は変えていない）",
    swp109.includes('(scope === "store" ? staffListedMemsOf(mems, listedIds, new Set(Object.keys(frozen))) : mems.filter((m) => m.is_active)).map((m) => {') // ★#109-8: 打刻のある所属＋打刻しない店の確定シフトの所属＝listedIds（張り替え）
    && swp109.includes('supabase.from("memberships").select("id, user_id, store_id, role, is_active").in("role", ["staff", "manager"]),')
    && swp109.includes("rows.filter((x) => x.m.store_id === r.m.store_id && x.contract && x.pay).map((x) => staffLaborRowOf(x.m.id, x.contract!, x.pay!))")
    && swp109.includes("frozen, scope, refMonth]);") /* ★束 N1 門の前（12/3 決め 8-5）: 紹介料だけの月の人（契約なし）も並べる＝依存に refMonth（張り替え） */ && !src("lib/nox/staff/listed.ts").includes("import "));
}

// (5-8) ★#109-8（決めの問い 109-8＝はい・2026-11-29）: 打刻しない店では、その月に確定シフトから数える日（確定・営業日の今日まで・長さあり・当欠でない）がある解除した人も、表と確定・月報の見込みに並べる
{
  const S = (staff_id: string, biz_date: string, start_hm: string, end_hm: string, status = "confirmed"): StaffShiftRow => ({ staff_id, store_id: "s1", biz_date, start_hm, end_hm, status });
  // g＝解除・確定シフト 2 日（時給 1,500）／h＝解除・確定シフトは当欠の日だけ（月給）／i＝解除・確定シフトは今日より後だけ／j＝解除・未確定のシフトだけ／k＝解除・終了＝開始の枠だけ／l＝在籍・シフトなし
  const sh = [S("g", "2026-11-03", "19:00", "26:00"), S("g", "2026-11-05", "19:00", "26:00"), S("h", "2026-11-04", "19:00", "26:00"), S("i", "2026-11-27", "19:00", "26:00"), S("j", "2026-11-06", "19:00", "26:00", "draft"), S("k", "2026-11-07", "19:00", "19:00")];
  const absent = new Map([["h", new Set(["2026-11-04"])]]);
  const isAbs = (mid: string, bd: string) => absent.get(mid)?.has(bd) ?? false;
  const got = staffStoreModeShiftMemIdsOf(sh, "2026-11-26", isAbs);
  check("m6(5-8a) #109-8 確定シフトから数える日がある所属＝g だけ（当欠の日だけの h・今日より後だけの i・未確定だけの j・長さの無い枠だけの k は入らない）",
    [...got].sort().join("") === "g", [...got]);
  const M = (id: string, is_active: boolean) => ({ id, is_active });
  const mems = [M("g", false), M("h", false), M("i", false), M("j", false), M("k", false), M("l", true)];
  check("m6(5-8b) #109-8 並べる人＝在籍の l＋確定シフトの日がある解除した g（打刻の id と足した集合で staffListedMemsOf・並びは変えない）",
    staffListedMemsOf(mems, new Set<string>([...got]), new Set()).map((x) => x.id).join("") === "gl");
  const gDays = staffStoreModeDaysOf([], staffShiftMinutesByDateOf(sh, "g", "2026-11-26"), new Set());
  const gc: StaffContract = { membership_id: "g", contract_kind: "parttime", hourly: 1500, fixed_allowance: 0, tax_class: null, pay_kind: "hourly" };
  const gp = staffPayOf(gc, gDays);
  const gr = staffLaborRowOf("g", gc, gp);
  check("m6(5-8c) #109-8 解除した g（時給 1,500・19:00–26:00 × 2 日・打刻なし）＝前 0 円（並ばない）→ 後 840 分・21,000 円で確定に送る行（額の式は 273 と同じ・変えていない）",
    gr.minutes === 840 && gr.time_pay === 21000 && gr.amount === 21000, gr);
  const swp = src("app/(manage)/staff/staff-work-panel.tsx"), mr = src("app/(manage)/report/month-report.tsx");
  check("m6(5-8d) #109-8 画面＝給与の表は打刻の所属に storeMode の確定シフトの所属を足す（storeMode が null の店＝今と同じ）・月報は smShifts があるときだけ足す（打刻する店・旗 false は今と同じ）",
    swp.includes("const listedIds = new Set<string>([...byMem.keys(), ...(storeMode ? staffStoreModeShiftMemIdsOf(storeMode.shifts, todayBiz, (mid, bd) => storeMode.absent.get(mid)?.has(bd) ?? false) : [])]);")
    && mr.includes("...(smShifts ? staffStoreModeShiftMemIdsOf(smShifts, smToday, (mid, bd) => absentOf(mid).has(bd)) : [])"));
}

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-m6k2 ALL PASS (${pass} assertions)`);
console.log("便 M6 メニューテンプレート（client）・K client 第 2 便（キオスクのシフト・日報＝本体の包み）");
