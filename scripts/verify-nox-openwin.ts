/*
 * verify:nox-openwin — 束 N の 1 節 版 2（開卓の窓の金額・相談役 12/9 の決め D-1／D-2）。DB 不触（純関数＋画面と mig の形の静的 pin）。
 *   紙 docs/tmp/plan_1203/N/openwin_1209/v2/OPENWIN_N_v2_1209.md。DB で「見込み＝開卓の直後の伝票の合計」を縛るのは verify:nox-openest-db（取引で戻す）。
 *   見るもの：①合計＝返りの due そのまま ②足す行の和＝due ③品目の名前＝伝票の明細の名前そのまま（D-2）④指名料・同伴料は額つきで小計に入る
 *   ⑤外税／内税／免税・込みの行・0 の行なし ⑥開卓の確定と見込みが同じ引数の関数（openCheckArgsOf）⑦旗 false は今の 3 行のまま ⑧mig は開卓の関数を作り直さない。
 */
import fs from "node:fs";
import { groupDueFull, type DueLine } from "../lib/nox/check-calc";
import { openCheckArgsOf, openEstimateArgsOf, openEstimateNgTextOf, openEstimateViewOf, openPeopleOf, OPEN_EST_BUSY, OPEN_EST_NG, OPEN_EST_VIP_SUFFIX, openEstVipLabelOf, type OpenEstLine, type OpenEstSnap } from "../lib/nox/register/open-estimate-db";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, info?: unknown) => { if (ok) pass++; else fails.push(name + (info === undefined ? "" : " " + JSON.stringify(info))); };
const keys = (v: { rows: { key: string }[] }) => v.rows.map((r) => r.key).join(",");
const J = (x: unknown) => JSON.stringify(x);

// 返りの形（check_open_estimate の lines と snap）を作る：行は check_open（0279:400・424）と check_set_nominations（0231:975・1008）が入れる名前と額
const L = (name: string, fee_kind: string, unit: number, qty: number, o: Partial<OpenEstLine> = {}): OpenEstLine =>
  ({ name, kind: fee_kind === "set" ? "time" : "charge", fee_kind, qty, unit, total: unit * qty, all_in: false, tax_category: "taxable_10", cast_id: null, pay_group: "A", ...o });
const ex: OpenEstSnap = { service_rate: 20, round_unit: 1000, round_mode: "up", business_tax_status: "taxable", price_display: "tax_excluded", tax_rounding: "floor" };
// 合計＝DB の check_group_due の代わりに、その TS の鏡（groupDueFull＝三面鏡で縛られている）で作る（ここは並べ方の検査・DB との一致は openest-db）
const res = (lines: OpenEstLine[], snap: OpenEstSnap) => ({ due: groupDueFull(lines.map((l) => ({ line_total: l.total, kind: l.kind, tax_category: l.tax_category, fee_kind: l.fee_kind, all_in: !!l.all_in })) as DueLine[], snap), lines, snap });
const names: Record<string, string> = { a: "あかり", r: "れな" };
const nameOf = (id: string) => names[id];

// 1. 公開デモの VIP-2 の形（外税・サ 20%・千円の切り上げ・VIP 人ごと・1 名・指名なし）
{
  const v = openEstimateViewOf(res([L("セット料金(60分)", "set", 7000, 1), L("VIP料金", "vip_charge", 5000, 1)], ex), nameOf);
  check("ow2(1-1) 合計 16,000＝返りの due・足す行の和も 16,000・画面の鏡の合計も同じ", v.due === 16000 && v.sum === 16000 && v.mirrorDue === 16000, v);
  check("ow2(1-2) 並び＝品目 2（明細の名前のまま）・小計・サ・税・端数", keys(v) === "item,item,net,service,tax,rounding" && v.rows[0].label === "セット料金(60分)" && v.rows[1].label === "VIP料金（1 回）" && v.rows[1].note === undefined && OPEN_EST_VIP_SUFFIX === "（1 回）" && openEstVipLabelOf("VIP料金（1 回）") === "VIP料金（1 回）", keys(v)); /* ★字の便 1: 「開卓時に 1 回」の小さい行を VIP の行の名前に寄せた */
  check("ow2(1-3) 額＝7,000・5,000・12,000・2,400・1,440・+160", J(v.rows.map((r) => r.amount)) === J([7000, 5000, 12000, 2400, 1440, 160]));
}
// 2. 指名料・同伴料は額つき・合計に入る（D-1）・名前は明細のまま（D-2）
{
  const base = [L("セット料金(60分)", "set", 7000, 1), L("VIP料金", "vip_charge", 5000, 1)];
  const noNom = openEstimateViewOf(res(base, ex), nameOf);
  const hon = openEstimateViewOf(res([...base, L("本指名料", "hon_shimei", 3000, 1, { cast_id: "a" })], ex), nameOf);
  check("ow2(2-1) 本指名 1：行「本指名料」あかり ¥3,000・小計 15,000・合計 20,000（指名なしの 16,000 より上がる＝見込みに入る）",
    hon.rows.some((r) => r.label === "本指名料" && r.detail === "あかり" && r.amount === 3000 && !r.summed) && hon.rows.find((r) => r.key === "net")?.amount === 15000 && hon.due === 20000 && hon.due > noNom.due && hon.sum === hon.due, hon);
  // dohan_auto_hon の店で同伴だけを選ぶ＝関数が本指名に上げる（0231:921）→ 本指名料と同伴料の 2 行（名前は明細のまま）
  const dohanAuto = openEstimateViewOf(res([...base, L("本指名料", "hon_shimei", 3000, 1, { cast_id: "r" }), L("同伴料", "dohan", 2000, 1, { cast_id: "r" })], ex), nameOf);
  check("ow2(2-2) 同伴を本指名に上げる店：「本指名料」と「同伴料」の 2 行（れな）・和＝合計",
    dohanAuto.rows.filter((r) => r.detail === "れな").map((r) => r.label).join("／") === "本指名料／同伴料" && dohanAuto.sum === dohanAuto.due, dohanAuto);
  const jonai = openEstimateViewOf(res([L("セット料金(60分)", "set", 7000, 2), L("場内指名料", "jonai_shimei", 1000, 1, { cast_id: "a" })], ex), nameOf);
  check("ow2(2-3) 場内 1・2 名：「セット料金(60分)」¥7,000×2・「場内指名料」あかり", jonai.rows[0].detail === "¥7,000×2" && jonai.rows[1].label === "場内指名料" && jonai.sum === jonai.due, jonai.rows);
}
// 3. 店の設定ごと
{
  const lines = [L("セット料金(60分)", "set", 7000, 2)];
  const inc = openEstimateViewOf(res(lines, { ...ex, price_display: "tax_included" }));
  check("ow2(3-1) 内税：消費税の行なし・うち消費税（足さない）・小計（税込）・端数調整が出る（今の窓で出ていない 200）",
    !keys(inc).includes("tax") && inc.taxIncluded === 1545 && inc.rows.find((r) => r.key === "net")?.label === "小計（税込）" && inc.rows.find((r) => r.key === "rounding")?.amount === 200 && inc.sum === inc.due && inc.due === 17000, inc);
  const exm = openEstimateViewOf(res(lines, { ...ex, business_tax_status: "exempt" }));
  check("ow2(3-2) 免税：消費税の行なし・うち消費税なし・端数 200・和＝合計", !keys(exm).includes("tax") && exm.taxIncluded === null && exm.sum === exm.due, exm);
  const nosv = openEstimateViewOf(res(lines, { ...ex, service_rate: 0, round_unit: 1, round_mode: "down" }));
  check("ow2(3-3) サ 0・丸め 1 円：サ・端数の行なし・合計 15,400", keys(nosv) === "item,net,tax" && nosv.due === 15400, nosv);
  const allIn = openEstimateViewOf(res([L("初回料金(60分) 税・サ込", "set", 1500, 2, { all_in: true })], ex));
  check("ow2(3-4) 込みの行だけ：品目に出さず最後の段「初回料金(60分) 税・サ込」¥1,500×2 ＝合計 3,000（サ・税・丸めなし）",
    keys(allIn) === "allin" && allIn.rows[0].label === "初回料金(60分) 税・サ込" && allIn.rows[0].detail === "¥1,500×2" && allIn.due === 3000 && allIn.sum === 3000, allIn);
  const mixed = openEstimateViewOf(res([L("初回料金(60分) 税・サ込", "set", 1500, 1, { all_in: true }), L("VIP料金", "vip_charge", 5000, 1)], ex));
  check("ow2(3-5) 込み＋VIP：VIP→小計→サ→税→端数→込みの段・和＝合計", keys(mixed) === "item,net,service,tax,rounding,allin" && mixed.sum === mixed.due, keys(mixed));
  const zero = openEstimateViewOf(res([], ex));
  check("ow2(3-6) 行の無い開卓（セット 0）：行 0・合計 0", zero.rows.length === 0 && zero.due === 0);
  const other = openEstimateViewOf(res([L("セット料金(60分)", "set", 7000, 1), L("x", "set", 9000, 1, { pay_group: "B" })], ex));
  check("ow2(3-7) 会計 A の行だけ（開卓の直後は全部 A・念のため）", other.rows.filter((r) => r.key === "item").length === 1);
}
// 4. 引数（開卓の確定と見込みで同じ）
{
  check("ow2(4-1) openCheckArgsOf＝前の 4 行と同じ：段階 1 はルール・区分を送らない・空は送らない・p_nom_type free",
    J(openCheckArgsOf({ seatId: "s", people: 2, ruleSel: "r", catSel: "c", orderOnly: false })) === J({ p_seat_id: "s", p_people: 2, p_nom_type: "free", p_set_rule_id: "r", p_category_id: "c" })
    && J(openCheckArgsOf({ seatId: "s", people: null, ruleSel: "r", catSel: "c", orderOnly: true })) === J({ p_seat_id: "s", p_people: null, p_nom_type: "free" })
    && J(openCheckArgsOf({ seatId: "s", people: 1, ruleSel: "", catSel: "", orderOnly: false })) === J({ p_seat_id: "s", p_people: 1, p_nom_type: "free" }));
  const a = openEstimateArgsOf(openCheckArgsOf({ seatId: "s", people: 3, ruleSel: "", catSel: "c", orderOnly: false }), [{ cast_id: "a", weight: 100, nom_kind: "hon", is_dohan: false }]);
  check("ow2(4-2) 見込みの引数＝開卓の引数＋名簿（無いルールは null）", J(a) === J({ p_seat_id: "s", p_people: 3, p_set_rule_id: null, p_category_id: "c", p_nominations: [{ cast_id: "a", weight: 100, nom_kind: "hon", is_dohan: false }] }));
  check("ow2(4-3) 人数の欄＝confirmOpenSeat と同じ読み（空＝null・正の整数でない＝送らない）", openPeopleOf("") === null && openPeopleOf(" 2 ") === 2 && openPeopleOf("0") === "bad" && openPeopleOf("1.5") === "bad");
  check("ow2(4-4) 失敗の字：卓が開いている／ほか", openEstimateNgTextOf("seat busy") === OPEN_EST_BUSY && openEstimateNgTextOf("needs special open") === OPEN_EST_NG);
}
// 5. 画面・旗・mig の形（静的）
{
  const rb = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
  const bx = fs.readFileSync("components/nox/open-estimate-box.tsx", "utf8");
  const fl = fs.readFileSync("lib/nox/rules-0175/flag.ts", "utf8");
  const migs = fs.readdirSync("supabase/migrations").filter((f) => /_open_estimate\.sql$/.test(f));
  const mig = migs.length === 1 ? fs.readFileSync(`supabase/migrations/${migs[0]}`, "utf8") : "";
  check("ow2(5-1) 開卓の確定も見込みも openCheckArgsOf（前の引数の 4 行は残らない）",
    rb.includes('await supabase.rpc("check_open", openCheckArgsOf({ seatId: seat.id, people: n, ruleSel: openRuleSel, catSel: openCatSel, orderOnly }));')
    && rb.includes("openEstimateArgsOf(openCheckArgsOf({ seatId: openSeatTarget.id, people, ruleSel: openRuleSel, catSel: openCatSel, orderOnly })") && !rb.includes('p_seat_id: seat.id, p_people: n, p_nom_type: "free",'));
  check("ow2(5-2) 見込みの名簿＝開卓の確定の check_set_nominations と同じ条件・同じ openNomPayloadOf",
    rb.includes("JSON.stringify(openNomSendOf({ orderOnly, noms: openSeatNoms }) ? openNomPayloadOf(openSeatNoms) : [])") /* ★便 D（相談役 12/21 夜）: お客様 0 人でも送る＝2 か所とも openNomSendOf */
    && rb.includes("if (openNomSendOf({ orderOnly, noms: openSeatNoms })) {") && !rb.includes("openCust && openSeatNoms.length > 0") && rb.includes("p_nominations: openNomPayloadOf(openSeatNoms)"));
  check("ow2(5-3) 旗 true＝OpenEstimateBox（check_open_estimate の返り）・false＝今の 3 行（data-open-est-sub ほか）のまま",
    rb.includes("{migOpenEstOn() ? (") && rb.includes('supabase.rpc("check_open_estimate", args)') && rb.includes("data-open-est-sub") && rb.includes("const est = openEstimateOf({ store: estStore,"));
  check("ow2(5-4) 旗は true（0313 を本番に当てて検証の後＝2026-12-12 15:20:32・門 7）", /export const MIG_OPENEST_APPLIED = true;/.test(fl) && fl.includes("export function migOpenEstOn(): boolean"));
  check("ow2(5-5) 枠＝合計が先・行に data-open-est-row・VIP の行に data-open-vip・畳みは aria-expanded・RPC も式も持たない",
    bx.includes('data-open-estimate="1"') && bx.indexOf("nox-openest-head") < bx.indexOf("nox-openest-rows") && bx.includes("data-open-est-row={r.key}") && bx.includes('data-open-vip={r.feeKind === "vip_charge" ? "1" : undefined}')
    && bx.includes("aria-expanded={open}") && !bx.includes(".rpc(") && !bx.includes("dueBreakdownOf") && !bx.includes("—</span>"));
  { // ★門 7（相談役 12/11 20:40 の 2）: 0313 は check_open を「呼ぶ」（額の計算をなぞらない）＝今の check_open の引数の並び（repo の最後の定義＝0303）と同じ並びで渡す
    const last = fs.readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).sort().filter((f) => /create or replace function public\.check_open\(/i.test(fs.readFileSync(`supabase/migrations/${f}`, "utf8"))).pop() ?? "";
    const src = last ? fs.readFileSync(`supabase/migrations/${last}`, "utf8") : "";
    const sig = (src.match(/create or replace function public\.check_open\(([^)]*\))[^)]*\)/i)?.[1] ?? "").split(",").map((x) => x.trim().split(" ")[0]);
    check("ow2(5-7) 0313 は今の check_open（repo の最後の定義）を同じ引数の並びで呼ぶ・明細の行を自分で入れない（額の計算をなぞらない）",
      J(sig) === J(["p_seat_id", "p_people", "p_nom_type", "p_customer_id", "p_set_rule_id", "p_category_id"])
      && mig.includes("v_id := public.check_open(p_seat_id, p_people, 'free', null, p_set_rule_id, p_category_id);")
      && !/insert\s+into\s+public\.check_lines/i.test(mig), { last, sig });
  }
  check("ow2(5-6) mig は 1 本・単一トランザクション・貼り先証明・check_open_estimate を 1 本足すだけ（開卓・指名・自動料金・請求の関数を作り直さない）・保存点で戻す・ACL",
    migs.length === 1 && /^begin;$/m.test(mig) && /^commit;$/m.test(mig) && mig.includes("select 'nox-project-proof', count(*) from public.orgs;")
    && (mig.match(/create or replace function/gi) ?? []).length === 1 && mig.includes("create or replace function public.check_open_estimate(")
    && !/function public\.(check_open|check_set_nominations|check_time_charge_apply|check_group_due)\(/i.test(mig)
    && mig.includes("raise exception 'nox_open_estimate_rollback';") && mig.includes("exception when others then")
    && mig.includes("revoke execute on function public.check_open_estimate(uuid, integer, uuid, uuid, jsonb) from public, anon;")
    && mig.includes("grant execute on function public.check_open_estimate(uuid, integer, uuid, uuid, jsonb) to authenticated, service_role;")
    && /if public\.auth_org_id\(\) is null and public\.auth_kiosk_register_store_id\(\) is null then\s*raise exception 'forbidden';/.test(mig), migs);
  const css = fs.readFileSync("app/globals.css", "utf8");
  check("ow2(5-7) 幅 480px 以下だけ畳む（合計は畳みの外）",
    /@media \(max-width: 480px\) \{\s*\.nox-openest-toggle \{ display: inline-flex;[^}]*\}\s*\.nox-openest:not\(\[data-open="1"\]\) \.nox-openest-rows \{ display: none; \}/.test(css) && css.includes(".nox-openest-toggle { display: none; }"));
}

// ★字の便 2（相談役 12/14 夜便 3 C）: 開卓の窓の字と［？］
{
  const rb2 = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
  const { openEstVipLabelOf } = require("../lib/nox/register/open-estimate-db") as typeof import("../lib/nox/register/open-estimate-db");
  const { helpSpotNxOf } = require("../lib/nox/help/spots") as typeof import("../lib/nox/help/spots");
  check("jb2(1) 説明の字を消した（開卓の説明・延長の人数・区分の変更の括弧・区分と開卓後の 2 行・（任意）・段階 1 の指名の案内）", !["開卓するとセット時間が始まり", "data-people-note", "（区分の変更は、会計まで許可のある人が行います）", "区分は開卓時に確定します", "開卓後の変更はできません（選び直し", ">お客様（任意）<", "data-open-nom-order-only"].some((x) => rb2.includes(x)));
  check("jb2(2) ［？］5 つ（見出し 0111・人数 0421・料金区分 0422・戻せない事 0423・段階 1 の指名 0424）", ["open.head:NX-0111", "open.people:NX-0421", "open.category:NX-0422", "open.locked:NX-0423", "open.nom_stage1:NX-0424"].every((p) => { const [k, v] = p.split(":"); return helpSpotNxOf(k) === v && rb2.includes(`<HelpQ spot="${k}" />`); }));
  check("jb2(3) 戻せない事の 1 行は赤く太く・来店の記録は状態の字", rb2.includes('data-open-locked="1" style={{ fontSize: 14, color: "var(--bad)", fontWeight: 800') && rb2.includes("{OPEN_LOCKED_LINE}") && rb2.includes("{OPEN_VISITED_STATE}"));
  check("jb2(4) VIP の行＝「VIP 料金（1 回）」（卓ごと・人ごとを外す）", openEstVipLabelOf("VIP 料金（卓ごと）") === "VIP 料金（1 回）" && openEstVipLabelOf("VIP 料金（人ごと）（1 回）") === "VIP 料金（1 回）" && openEstVipLabelOf("VIPチャージ") === "VIPチャージ（1 回）");
}

if (fails.length) { console.log(`✗ verify:nox-openwin 失敗 ${fails.length}（成功 ${pass}）`); for (const x of fails) console.log(" - " + x); process.exit(1); }
console.log(`verify:nox-openwin OK (${pass} checks)`);
console.log("束 N の 1 節 版 2: 開卓の窓の見込み＝check_open_estimate の返り（合計＝開卓の直後の伝票・明細の名前のまま・指名料も額つき）を並べるだけ・引数は開卓の確定と同じ関数・旗 false は今のまま");
