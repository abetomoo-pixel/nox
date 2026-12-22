/*
 * verify:nox-seat-tabs — 席種のタブ（Agoora 12/1 19:21 の要望・案＝画面だけ）。DB 不触・env 不要。
 *   npx tsx scripts/verify-nox-seat-tabs.ts
 *  st(1) lib/nox/register/seat-tabs.ts: seatTabsOf（すべて＋その店にある席種・並び カウンター→卓→VIP・席種 1 つは []・null は卓・使用中＝主の席の伝票だけ）／seatsOfTab／seatTabRestoreOf／seatTabStorageKeyOf
 *  rb(1) register-board の結線: 床の一覧が floorSeats・タブは .nox-seg の中央・横に送る・localStorage は try/catch・見出しの「使用中 N / M卓」は今のまま・席選択の窓は絞らない
 */
import fs from "node:fs";
import { SEAT_TAB_ALL, isVipSeatOf, seatGroupsOf, seatKindKeyOf, seatTabRestoreOf, seatTabStorageKeyOf, seatTabsOf, seatsOfTab } from "../lib/nox/register/seat-tabs";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

// st(1)
{
  const seats = [
    { id: "v1", kind: "VIP" }, { id: "t1", kind: "卓" }, { id: "c1", kind: "カウンター" },
    { id: "t2", kind: "卓" }, { id: "c2", kind: "カウンター" }, { id: "n1", kind: null },
  ];
  // 主の席の伝票＝t1・c1・v1（相席で足した席は openMap に入らない＝数えない）・他店の席の伝票 x9 は一覧に無い
  const openMap = { t1: "k1", c1: "k2", v1: "k3", x9: "k4" };
  const tabs = seatTabsOf(seats, openMap);
  check("st(1-1) seatTabsOf: すべて→カウンター→卓→VIP の順", tabs.map((t) => t.key).join() === `${SEAT_TAB_ALL},カウンター,卓,VIP`, JSON.stringify(tabs));
  const by = Object.fromEntries(tabs.map((t) => [t.key, `${t.used} / ${t.total}`]));
  check("st(1-2) seatTabsOf: 使用中 / 全部（null は卓・一覧に無い席の伝票は数えない）", by[SEAT_TAB_ALL] === "3 / 6" && by["カウンター"] === "1 / 2" && by["卓"] === "1 / 3" && by["VIP"] === "1 / 1", JSON.stringify(by));
  check("st(1-3) seatTabsOf: 呼び名は seats.kind のまま・すべては「すべて」", tabs[0].label === "すべて" && tabs[2].label === "卓");
  check("st(1-4) seatTabsOf: 席種が 1 つ（null と卓の混在も 1 つ）・席 0 は []", seatTabsOf([{ id: "a", kind: "卓" }, { id: "b", kind: null }], {}).length === 0 && seatTabsOf([], {}).length === 0);
  check("st(1-5) seatTabsOf: 2 種なら出る（卓と VIP）", seatTabsOf([{ id: "a", kind: "卓" }, { id: "b", kind: "VIP" }], {}).map((t) => t.key).join() === `${SEAT_TAB_ALL},卓,VIP`);
  check("st(1-6) seatTabsOf: 決まった順の外の値は出てきた順で後ろ", seatTabsOf([{ id: "a", kind: "Z" }, { id: "b", kind: "VIP" }, { id: "c", kind: "Y" }], {}).map((t) => t.key).join() === `${SEAT_TAB_ALL},VIP,Z,Y`);
  check("st(1-7) seatKindKeyOf: null・空白は卓", seatKindKeyOf(null) === "卓" && seatKindKeyOf("  ") === "卓" && seatKindKeyOf(undefined) === "卓" && seatKindKeyOf("VIP") === "VIP");
  check("st(1-8) seatsOfTab: 卓＝t1,t2,n1（並びは元のまま）", seatsOfTab(seats, "卓", tabs).map((s) => s.id).join() === "t1,t2,n1");
  check("st(1-9) seatsOfTab: すべて・無い鍵・タブの無い店は全部（空席も隠さない）", seatsOfTab(seats, SEAT_TAB_ALL, tabs).length === 6 && seatsOfTab(seats, "テーブル", tabs).length === 6 && seatsOfTab(seats, "VIP", []).length === 6);
  check("st(1-10) seatTabRestoreOf: 有る席種はそのまま・無い席種・壊れた値・タブ無しは「すべて」", seatTabRestoreOf("VIP", tabs) === "VIP" && seatTabRestoreOf("テーブル", tabs) === SEAT_TAB_ALL && seatTabRestoreOf(null, tabs) === SEAT_TAB_ALL && seatTabRestoreOf(3, tabs) === SEAT_TAB_ALL && seatTabRestoreOf("VIP", []) === SEAT_TAB_ALL);
  // ★v2（Agoora 12/1 19:26）: 「すべて」は席種ごとの見出しの群
  const gAll = seatGroupsOf(seats, SEAT_TAB_ALL, tabs);
  check("st(1-12) seatGroupsOf すべて＝カウンター→卓→VIP の 3 群・見出し＝名前＋使用中 n / m・群の中は元の並び", gAll.map((g) => `${g.key}:${g.head?.label}:${g.head?.used} / ${g.head?.total}:${g.seats.map((s) => s.id).join("+")}`).join() === "カウンター:カウンター:1 / 2:c1+c2,卓:卓:1 / 3:t1+t2+n1,VIP:VIP:1 / 1:v1", JSON.stringify(gAll));
  check("st(1-13) seatGroupsOf: 席種のタブ＝見出し無しの 1 群・無い席種は「すべて」の群", JSON.stringify(seatGroupsOf(seats, "VIP", tabs).map((g) => [g.key, g.head, g.seats.map((s) => s.id)])) === JSON.stringify([["VIP", null, ["v1"]]]) && seatGroupsOf(seats, "テーブル", tabs).length === 3);
  const one = [{ id: "a", kind: "卓" }, { id: "b", kind: null }];
  check("st(1-14) seatGroupsOf: 席種が 1 つの店＝見出し無しの 1 群（今のまま）・無い席種の見出しは出ない", JSON.stringify(seatGroupsOf(one, SEAT_TAB_ALL, seatTabsOf(one, {})).map((g) => [g.head, g.seats.length])) === JSON.stringify([[null, 2]]) && seatGroupsOf([{ id: "a", kind: "卓" }, { id: "b", kind: "VIP" }], SEAT_TAB_ALL, seatTabsOf([{ id: "a", kind: "卓" }, { id: "b", kind: "VIP" }], {})).every((g) => g.key !== "カウンター"));
  check("st(1-15) isVipSeatOf: seats.kind が 'VIP' そのものだけ（小文字・名前・null は違う）", isVipSeatOf("VIP") && !isVipSeatOf("vip") && !isVipSeatOf("VIP席") && !isVipSeatOf("卓") && !isVipSeatOf("カウンター") && !isVipSeatOf(null));
  check("st(1-11) seatTabStorageKeyOf: 店ごと・店が空でも鍵になる", seatTabStorageKeyOf("S1") === "nox.register.seatTab.S1" && seatTabStorageKeyOf("") === "nox.register.seatTab.-" && seatTabStorageKeyOf("S1") !== seatTabStorageKeyOf("S2"));
}
// rb(1)
{
  const rb = src("app/(manage)/register/register-board.tsx");
  check("rb(1-1) import と 3 行（seatTabsOf・seatTabRestoreOf・seatGroupsOf）", rb.includes('from "@/lib/nox/register/seat-tabs"') && rb.includes("const seatTabs = seatTabsOf(seats, openMap);") && rb.includes("const seatTabNow = seatTabRestoreOf(seatTab, seatTabs);") && rb.includes("const seatGroups = seatGroupsOf(seats, seatTabNow, seatTabs);"));
  check("rb(1-2) 床は群ごと（見出し＝名前＋使用中 n / m＝床の見出し「使用中 5 / 6卓」と同じ書き方・群ごとのグリッド）・タブは席種が 2 つ以上のときだけ", rb.includes("{seatGroups.map((g, gi) => (") && rb.includes("{g.head && floorGroupHeadShownOf(seatGroups) && (") && rb.includes("使用中 <span className=\"num\" style={{ color: \"var(--v2-text)\" }}>{g.head.used}</span> / {g.head.total}") && !rb.includes("</span>／{g.head.total}") && rb.includes("{tb.label} <span className=\"num\">{tb.used} / {tb.total}</span>") && rb.includes('<div className="nox-seatgrid floor" data-seat-group={g.key}>\n          {g.seats.map((s) => {') && rb.includes("{seatTabs.length > 0 && (") /* ★レジの便 5（12/22・A-3）: 席種の札はフロアの箱の右上＝フロアの時だけ描く所に入った（張り替え） */ && !rb.includes("floorSeats"));
  check("rb(1-3) ★レジの便 5（A-3・A-4）: 席種の札＝フロアの箱の右上の丸い札（.nox-seatpills・高さ 44）・選んだ札は .on・左に「全体 使用中 N / M 卓」", rb.includes('data-seat-tabs="1"') && rb.includes('className="nox-seatpills"') && rb.includes('className="nox-floorhead"') && rb.indexOf('className="nox-floorhead"') < rb.indexOf('className="nox-seatpills"') && rb.includes('className={seatTabNow === tb.key ? "on" : undefined}') && src("app/globals.css").includes(".nox-seatpills button { min-height: 44px;"));
  check("rb(1-4) localStorage は try/catch・鍵は seatTabStorageKeyOf(storeId)", rb.includes("const seatTabKey = seatTabStorageKeyOf(storeId);") && rb.includes("try { const v = window.localStorage.getItem(seatTabKey); if (v) setSeatTab(v); }") && rb.includes("try { window.localStorage.setItem(seatTabKey, k); } catch"));
  check("rb(1-5) 見出しの「使用中 N / M卓」と席選択の窓（空席）は今のまま", rb.includes("{seats.filter((x) => !!openMap[x.id]).length}</span> / {seats.length} 卓") /* ★便 E（夜の 13 の 2）: 「全体 使用中 3 / 6 卓」＝卓の前に空き */ && rb.includes("{FLOOR_ALL_LABEL}\n          <span style={{ fontSize: 16, fontWeight: 700, color: \"var(--v2-muted)\" }}>") && !/>\s*卓\s*<span style=\{\{ fontSize: 16/.test(rb) /* ★見やすさ 1（12/18）: 数えるのは今の店の卓だけに直した（前は Object.keys(openMap)＝他店の開いた伝票も数えた） */ && rb.includes("const emptySeats = seats.filter((s) => s.store_id === check.store_id && !openMap[s.id] && !addMap[s.id]);"));
  // ★v2（Agoora 12/1 19:26）: 席種の札（部品 1 つ）と VIP の金の線
  const tag = src("components/nox/seat-kind-tag.tsx"), css = src("app/globals.css"), rp = src("app/(manage)/register/reservation-panel.tsx");
  check("rb(1-7) 札の部品＝seatKindKeyOf の字・.nox-seatkind・inherit・色の分けなし", tag.includes("const k = seatKindKeyOf(kind);") && tag.includes('className={inherit ? "nox-seatkind inherit" : "nox-seatkind"}') && !/VIP["']\s*\?/.test(tag));
  check("rb(1-8) CSS＝枠つきの小さい字・VIP の席だけ上の縁に金の線（inset）・卓とカウンターの色の規則なし", css.includes(".nox-seatkind { display: inline-block; font-size: 10px;") && css.includes("border: 1px solid currentColor;") && css.includes(".nox-seat.vip { box-shadow: inset 0 2px 0 var(--gold); }") && !css.includes(".nox-seat.counter") && !/\[data-seat-kind=/.test(css));
  const tagUses = rb.split("<SeatKindTag kind=").length - 1; // 床・席を選ぶ窓・伝票の上の帯・開卓の窓の見出し（相談役 12/2 10:35 の 3）
  check("rb(1-9) register-board の札 4 か所（床・席を選ぶ窓・伝票の上の帯・開卓の窓の見出し）・薄い字の行は 0", tagUses === 4 && !rb.includes('<div className="kind">{s.kind ??') && rb.includes('<div className="kind"><SeatKindTag kind={s.kind} /></div>') && rb.includes("return seat ? <SeatKindTag kind={seat.kind} /> : null;"), String(tagUses));
  check("rb(1-10) VIP の線＝床と席を選ぶ窓は isVipSeatOf で .vip・予約の来店の卓は inline の inset", rb.includes('isVipSeatOf(s.kind) ? "vip" : ""') && rb.includes('className={isVipSeatOf(s.kind) ? "nox-seat vip" : "nox-seat"}') && rp.includes('...(isVipSeatOf(s.kind) ? { boxShadow: "inset 0 2px 0 var(--gold)" } : {})'));
  check("rb(1-11) 予約の来店の卓＝札（選ばれたら inherit）・「（席種）」の字は撤去・data-rsv-seats は今のまま", rp.includes("{s.name}<SeatKindTag kind={s.kind} inherit={vSeat === s.id} />") && rp.includes('data-rsv-seats="1"') && !rp.includes("{s.name}{s.kind ? `（${s.kind}）` : \"\"}{r.seat_id === s.id"));
  check("rb(1-12) 開卓の窓の見出しにだけ札（席名の前・「<卓名> を開卓」の字は今のまま）・札は register-board で 4 か所", rb.includes('<SeatKindTag kind={openSeatTarget.kind} />{" "}{openSeatTarget.name} を開卓<HelpQ spot="open.head" /></h3>') /* ★字の便 2 */);
  check("rb(1-6) 席種の値の CHECK（'卓','カウンター','VIP'）は 0005 から不変", src("supabase/migrations/0005_f1a_helper_fix_products_seats.sql").includes("kind        text check (kind in ('卓','カウンター','VIP')),"));
}

if (fails.length) {
  console.error(`verify:nox-seat-tabs FAIL ${fails.length} / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-seat-tabs OK (${pass} checks)`);
console.log("席種のタブ: 純関数（並び・数え方・絞り込み・覚えたタブの戻し）と register-board の結線");
