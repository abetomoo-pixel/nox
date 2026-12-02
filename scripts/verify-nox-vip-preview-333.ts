/*
 * verify:nox-vip-preview-333 — #333（【重大】の残り・裁定511-20 の続き）料金の確かめの VIPチャージを開卓の実の当たり方に合わせる。DB 不触（純関数＋逐語 grep）。
 *  ① vipPreviewKindOf＝当たらない／額 0 は none（check_open は額×数>0 のときだけ行を作る）・VIP 席は vip・それ以外の席（"" は卓）は non_vip
 *  ② 全席種の行の数（有効な vip_charge で seat_kind が空）
 *  ③ pricing-board＝vip_charge を席に関係なく照会（VIP 席だけの照会を外した）・「なし（VIP 席以外）」の文が無い・赤の 1 行 2 か所・保存の止め（511-20）は不変
 *  ④ 開卓の関数（0259 の check_open）は席の種類で vip_charge を引く・pricing_resolve_core は全席種の行を卓にも当てる（mig の本文の逐語）
 */
import fs from "node:fs";
import { vipPreviewKindOf, vipAllSeatRuleCount, vipAllSeatRulesText, VIP_NON_VIP_HIT_TEXT } from "../lib/nox/master/vip-preview";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// ①
check("333(1-1) 当たらない＝none（どの席でも）", vipPreviewKindOf("", null) === "none" && vipPreviewKindOf("VIP", null) === "none" && vipPreviewKindOf("カウンター", null) === "none");
check("333(1-2) 額 0 の行・rule_id 無しは none（開卓は行を作らない）", vipPreviewKindOf("VIP", { amount: 0, rule_id: "r" }) === "none" && vipPreviewKindOf("", { amount: 3000, rule_id: null }) === "none");
check("333(1-3) VIP 席で当たる＝vip", vipPreviewKindOf("VIP", { amount: 3000, rule_id: "r" }) === "vip");
check("333(1-4) 卓（\"\"）・卓・カウンターで当たる＝non_vip", vipPreviewKindOf("", { amount: 3000, rule_id: "r" }) === "non_vip" && vipPreviewKindOf("卓", { amount: 1, rule_id: "r" }) === "non_vip" && vipPreviewKindOf("カウンター", { amount: 3000, rule_id: "r" }) === "non_vip");

// ②
const rs = [
  { fee_kind: "vip_charge", seat_kind: null, is_active: true },
  { fee_kind: "vip_charge", seat_kind: "VIP", is_active: true },
  { fee_kind: "vip_charge", seat_kind: null, is_active: false },
  { fee_kind: "set", seat_kind: null, is_active: true },
  { fee_kind: "vip_charge", seat_kind: null, is_active: true },
];
check("333(2-1) 全席種の行の数＝有効な vip_charge で席種が空だけ（2）", vipAllSeatRuleCount(rs) === 2, vipAllSeatRuleCount(rs));
check("333(2-2) 0 件は 0", vipAllSeatRuleCount([]) === 0);
check("333(2-3) 文に件数と「卓・カウンター」・直し方（席種「VIP」の帯）", vipAllSeatRulesText(3).includes("3 件") && vipAllSeatRulesText(3).includes("卓・カウンター") && vipAllSeatRulesText(3).includes("席種「VIP」の帯") && VIP_NON_VIP_HIT_TEXT.includes("明細に VIPチャージが入ります"));

// ③
const pb = src("app/(manage)/master/pricing/pricing-board.tsx");
check("333(3-1) vip_charge を席に関係なく照会（VIP 席だけの照会が無い）", pb.includes('      call("vip_charge"),') && !pb.includes('pvSeat === "VIP" ? call("vip_charge")'));
check("333(3-2) 「なし（VIP 席以外）」「VIP 席のチャージルール未設定」の文が無い・新しい「なし」の文がある", !pb.includes("なし（VIP 席以外）") && !pb.includes("なし（VIP 席のチャージルール未設定）") && pb.includes("なし（この席に当たる VIPチャージの行はありません）"));
check("333(3-3) vipKind＝vipPreviewKindOf(pvSeat, vipRow)・non_vip で赤の 1 行", pb.includes("vipKind: vipPreviewKindOf(pvSeat, vipRow)") && pb.includes('{pvOut.vipKind === "non_vip" && <Message kind="error">{VIP_NON_VIP_HIT_TEXT}</Message>}'));
check("333(3-4) VIP料金方式のカード＝全席種の行があれば赤の 1 行", pb.includes("const vipAllSeatN = vipAllSeatRuleCount(rules);") && pb.includes("{vipAllSeatN > 0 && <div data-vip-all-seat={vipAllSeatN}><Message kind=\"error\">{vipAllSeatRulesText(vipAllSeatN)}</Message></div>}"));
check("333(3-5) 保存の止め（裁定511-20）は不変", pb.includes('if (mVip !== "" && mSeat !== "VIP") { setMErr(VIP_SEAT_REQUIRED_ERR); return; }'));
check("333(3-6) 概算（total）に VIPチャージを足さない（式は不変）", pb.includes("const net = setAmount + (dohanUnit != null ? dohanUnit * pvGuests : 0);"));

// ④
const m259 = src("supabase/migrations/0259_vip_ext_332_fn_after154.sql"), m173 = src("supabase/migrations/0173_register_payment.sql");
check("333(4-1) check_open は席の種類で vip_charge を引く（0259）", m259.includes("select * into r_vip from public.pricing_resolve_core(v_seat.store_id, now(), 'vip_charge', v_seat.kind, null, p_category_id);"));
check("333(4-2) pricing_resolve_core は席種が空の行をどの席にも当てる・席が null は卓（0173）", m173.includes("and (r.seat_kind is null or r.seat_kind = v_seat)") && m173.includes("v_seat := coalesce(p_seat_kind, '卓');"));

if (fails.length) { console.error(`verify:nox-vip-preview-333 NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-vip-preview-333 OK ${pass} checks（#333 料金の確かめの VIPチャージ）`);
