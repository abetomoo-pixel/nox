/**
 * verify-nox-e3-ui（束 E-3＝延長指名の新しい版の画面・料金の字・12/8・DB を使わない）:
 *   (1) レジ（U1）：新しい版の伝票（ext_rule_ver=2）だけ延長の回の表・取消（check_ext_cancel）と訂正（check_ext_correct＝同じ長さのパターン）・回に結ばれた行の「削除」は先に止める・断りの字
 *   (2) 料金（U9・食い違い 6・7・32・145）：割合 2 欄（旗 MIG_0279_APPLIED の時だけ・空＝送らない）・字を今の動きに
 *   (3) 待遇プラン（U12）：延長時のバック額 2 欄（comp_plan_ext_set・空＝null）
 *   (4) 給与（U4・U5）：明細の 2 行と CSV の backTotal（延長の無い cast は 0＝今と同じ）
 *   (5) 給与（U6〜U8・版 2）：日別の算定給与（daily-pay.ts）に延長指名のバック・勤怠表の材料（kintai-sheet）・見込み（sim-data の写しと sim の入力）＝PLAN_E3 3-2 の整数円の例
 */
import fs from "node:fs";
import { payrollCsvCells } from "../lib/nox/payroll/csv";
import { dailyBacksOf, type DailyBackInput } from "../lib/nox/payroll/daily-pay";
import { simulate, type SimInput } from "../lib/nox/payroll/sim";
import type { CompPlan } from "../lib/nox/pay";
import type { StoreMasters } from "../lib/nox/payroll/assemble";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };
const rb = src("app/(manage)/register/register-board.tsx");
check("e3(1-1) 延長の回の表は新しい版の伝票だけ（旗ではなく伝票の版）", rb.includes(`dtab === "pay" && check.ext_rule_ver === 2 && exts.length > 0 && (`) && rb.includes(`supabase.from("check_extensions").select("id, mode, seq, status, unit_price, rule_id, ext_min, started_at, line_id, vip_line_id")`));
check("e3(1-2) 取消と訂正の呼び（理由は任意・200 字）", rb.includes(`supabase.rpc("check_ext_cancel", { p_ext_id: extAct.ext.id, p_reason: reason })`) && rb.includes(`supabase.rpc("check_ext_correct", { p_ext_id: extAct.ext.id, p_rule_id: extAct.ruleId, p_reason: reason })`) && rb.includes("maxLength={200}"));
check("e3(1-3) 訂正は同じ長さのパターンだけ（N9）", rb.includes("(check.ext_menu_snap ?? []).filter((m) => m.duration_min === extAct.ext.ext_min && m.rule_id !== extAct.ext.rule_id)"));
check("e3(1-4) 回に結ばれた行の「削除」は先に止める（'use ext cancel' の先回り）", rb.includes("|| (check.ext_rule_ver === 2 && extLinkedOf(l, exts))") /* ★版 3: main の extLineOfV2（束 E-2 版 2 の f）と並べた */ && rb.includes(`l.fee_kind === "ext_hon_shimei" || l.fee_kind === "ext_jonai_shimei" || xs.some((e) => e.line_id === l.id || e.vip_line_id === l.id)`));
check("e3(1-5) 断りの字（group paid・has payments・already cancelled・old rule check・bad rule）", ["この回は、途中でお帰りの方が支払い済みの分があるため直せません", "入金のあった会計の回は直せません", "この回はもう取り消されています", "前の版の伝票は回の取消ができません", "同じ長さのパターンだけに訂正できます"].every((k) => rb.includes(k)));
check("e3(1-6) ★版 3（391 の残り）：下の固定の帯の「会計を完了」も答えの無い先払いの間は止める・字は案内の所（data-pay-close-head）と同じ", rb.includes('<button type="button" onClick={closeCheck} disabled={!allCovered || closeOverstayBlock} title={closeOverstayBlock ? CLOSE_BLOCK_OVERSTAY_JA : undefined} style={t.btnPrimary56} data-pay-close-fixed="1">会計を完了</button>') && rb.includes('disabled={!allCovered || closeOverstayBlock} title={closeOverstayBlock ? CLOSE_BLOCK_OVERSTAY_JA : undefined} style={{ ...t.btnGold, marginLeft: 10, padding: "6px 14px", minHeight: 40 }} data-pay-close-head="1"') && !rb.includes('disabled={!allCovered} style={t.btnPrimary56} data-pay-close-fixed="1"'));
check("e3(1-7) ★h25 の小さい直し（食い違い 409）：答えの無い先払いで押せない間は、案内の所の字を「答えた後で完了できます」に替える（緑の「完了してください」を出さない）・ボタンの字と属性は今のまま", rb.includes('const PAY_DONE_WAIT_NOTE = "入金は済んでいます。先払いの答え（上の帯）の後に会計を完了できます。";') && rb.includes('data-pay-head-wait={closeOverstayBlock ? "1" : undefined}>{closeOverstayBlock ? <NoteParts text={PAY_DONE_WAIT_NOTE} /> : PAY_DONE_NOTE}<button') && !rb.includes('<p className="nox-payhead-done" data-pay-head-done="1">{PAY_DONE_NOTE}') && src("app/globals.css").includes(".nox-payhead-done.nox-payhead-done--wait { color: var(--warning); }"));
check("e3(1-8) ★h25 の小さい直し（食い違い 409・相談役 12/10）：押せない間の字は文と区切りで分けて inline-block で並べる（段は「。」の後でだけ折れる・字は 1 本の定数のまま）", rb.includes("function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] })") && rb.includes('if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; }') && rb.includes('return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;') && rb.includes("<NoteParts text={PAY_DONE_WAIT_NOTE} />"));
const pb = src("app/(manage)/master/pricing/pricing-board.tsx");
check("e3(2-1) 食い違い 6：延長の選び方の字＝時間帯 → レジで選んだパターン → 既定の印 → 上から", pb.includes("その時刻の時間帯の行 → レジで選んだパターン → 既定の印 → 上から") && !pb.includes("上から最初の一致が既定"));
check("e3(2-2) 食い違い 7・32：指名料・同伴料は付けた時の額・延長指名料は開いている伝票にも次の延長から", pb.includes("指名料・同伴料は、伝票で付けた時の額で入ります") && pb.includes("延長指名料の額と ON／OFF は、開いている伝票にも次の延長から効きます") && !pb.includes("次に開く伝票から反映されます（開いている伝票には反映されません）"));
check("e3(2-3) 食い違い 145：丸めとカード手数料の字（0282 の後）", pb.includes("丸めとカード手数料は、入金のまだ無い伝票には次の会計から") && !pb.includes("<b>新しく開く伝票から</b>"));
check("e3(2-4) U9：割合 2 欄は旗の時だけ・空は送らない（今の値のまま＝0279 の null は保つ）・選べるのは 100／50／0 の組（0 は 0/0 だけ）", pb.includes("mig0279On() && p.ext_pct ? { p_ext_fee_pct: p.ext_pct.fee, p_ext_back_pct: p.ext_pct.back } : {}") && pb.includes(`<option value="0/0">`) && !pb.includes(`<option value="0/50">`) && !pb.includes(`<option value="0/100">`));
const pe = src("app/(manage)/master/cast-comp/plan/plan-editor.tsx");
check("e3(3-1) U12：延長時のバック額は comp_plan_ext_set（空＝null＝指名バックと同額）・owner だけ", pe.includes(`supabase.rpc("comp_plan_ext_set", { p_plan_id: draft.id, p_patch: { hon_ext_back: extBack.hon === "" ? null : Number(extBack.hon), jonai_ext_back: extBack.jonai === "" ? null : Number(extBack.jonai) } })`) && pe.includes("disabled={!isOwner || extBackBusy}"));
const bl = src("lib/nox/payroll/breakdown-lines.ts");
check("e3(4-1) U4：明細に延長本指名・延長場内指名のバックの 2 行（0 の行は出ない）", bl.includes(`push("extHonBack", "延長本指名バック"`) && bl.includes(`push("extJonaiBack", "延長場内指名バック"`));
const base = { timePay: 0, honBack: 2000, jonaiBack: 1000, dohanBack: 0, drinkBack: 0, champBack: 0, bottleBack: 0, salesBack: 0, customTotal: 0, withholding: 0 };
const cellsOf = (pay: Record<string, unknown>) => { try { return payrollCsvCells({ name: "x", pay, extrasTotal: 0 } as never); } catch { return null; } };
const a = cellsOf({ ...base, gross: 77777 }), b = cellsOf({ ...base, extHonBack: 4000, extJonaiBack: 2000, gross: 88888 });
check("e3(4-2) U5：CSV のバックの計に延長のバック（PLAN_E3 3-2 の例＝A 2,000＋4,000・B 1,000＋2,000）・無い cast は今と同じ", !!a && !!b && a.includes(3000) && b.includes(9000), JSON.stringify({ a, b }));

// (5) U6〜U8（版 2）
const day = (o: Partial<DailyBackInput>): DailyBackInput => ({ bizDate: "2026-12-05", hon: 1, jonai: 1, dohan: 0, honAmt: 2000, jonaiAmt: 1000, drink: 0, champ: 0, bottle: 0, calc: 0, ...o });
const X = (o: Record<string, number>) => ({ hon100: 0, hon50: 0, jonai100: 0, jonai50: 0, honAmt: 0, jonaiAmt: 0, honFree: 0, jonaiFree: 0, ...o });
const P = { honBack: 2000, jonaiBack: 1000, dohanBack: 0 };
const one = (plan: Parameters<typeof dailyBacksOf>[0], r: DailyBackInput) => dailyBacksOf(plan, [r]).get("2026-12-05")!;
const d0 = one(P, day({})), d1 = one(P, day({ ext: X({ hon100: 2, jonai100: 2, honAmt: 4000, jonaiAmt: 2000 }) }));
check("e3(5-1) U6：延長指名なしの日は今と同じ（本指名 2,000・場内 1,000）", d0.hon === 2000 && d0.jonai === 1000 && d0.total === 3000, JSON.stringify(d0));
check("e3(5-2) U6：割合 100／100・延長 2 回＝本指名 6,000・場内 3,000（PLAN_E3 3-2）", d1.hon === 6000 && d1.jonai === 3000 && d1.total === 9000, JSON.stringify(d1));
const d2 = one(P, day({ ext: X({ hon50: 2, jonai50: 2, honAmt: 2000, jonaiAmt: 1000 }) }));
check("e3(5-3) U6：割合 50／50 のパターン＝本指名 4,000・場内 2,000", d2.hon === 4000 && d2.jonai === 2000, JSON.stringify(d2));
const d3 = one({ ...P, honExtBack: 1500 }, day({ ext: X({ hon100: 2, honAmt: 4000 }) }));
check("e3(5-4) U6：プランの延長時のバック額 ¥1,500＝本指名 5,000", d3.hon === 5000, JSON.stringify(d3));
const d4 = one({ ...P, honBackMode: "rate", honBackRate: 20 }, day({ ext: X({ hon100: 2, honAmt: 4000 }) }));
check("e3(5-5) U6：割合のバック（本指名 20%）＝指名の分 400＋延長の分 800", d4.hon === 1200, JSON.stringify(d4));
const d5 = one(P, day({ honAmt: 0, ext: X({ honFree: 1 }) }));
check("e3(5-6) U6：無料の指名（free_nom_back＝false・指名料 0 円）は定額の本数から引く＝本指名 0", d5.hon === 0, JSON.stringify(d5));
const ks = src("lib/nox/payroll/kintai-sheet.ts"), cl = src("lib/nox/payroll/collect.ts");
check("e3(5-7) U7：勤怠表は給与と同じ loadExtNominations（旗 false は読まない）・プランの延長時のバック額を渡す", ks.includes("if (mig0279On()) { const xn = await loadExtNominations(admin, storeId, win);") && ks.includes("honExtBack: src.plan.honExtBack ?? null, jonaiExtBack: src.plan.jonaiExtBack ?? null") && cl.includes("export async function loadExtNominations("));
const sd = src("lib/nox/payroll/sim-data.ts");
check("e3(5-8) U8：見込みのプランの写しに延長時のバック額（旗 false は列を読まない・2 つとも null はキーなし）", sd.includes(`PLAN_COLS_BASE + (mig0279On() ? ", hon_ext_back, jonai_ext_back" : "")`) && sd.includes("p.hon_ext_back != null || p.jonai_ext_back != null ? { honExtBack:"));
const simPlan: CompPlan = { id: "p", name: "sim", base: 5000, honBack: 2000, jonaiBack: 1000, dohanBack: 0, salesSlide: [], pointSlide: [] };
const simMasters: StoreMasters = { penalty: { fineAbsent: 0, fineLate: 0, hoursPerShift: 5 }, normConfig: { on: false, daysFlat: 0, daysPer: 0, dohanFlat: 0, dohanPer: 0 }, deductions: [], customBackDefs: [] };
const inp: SimInput = { periodDays: 31, days: 10, hoursPerDay: 6, sales: 0, hon: 1, jonai: 1, dohan: 0, productBack: { drink: 0, champ: 0, bottle: 0 }, pointProducts: 0, champCnt: 0, bottleCnt: 0, lateN: 0, absentN: 0, norm: { days: 0, dohan: 0 }, plan: simPlan, masters: simMasters, taxMode: "委託" };
const s0 = simulate(inp), s1 = simulate({ ...inp, ext: X({ hon100: 2, jonai100: 2 }) }), s2 = simulate({ ...inp, plan: { ...simPlan, honExtBack: 1500 }, ext: X({ hon100: 2 }) });
check("e3(5-9) U8：見込み＝延長の入力なしは今と同じ形（extHonBack の鍵なし）・延長 2 回は支給 +6,000（本指名 4,000・場内 2,000）・延長時のバック額 ¥1,500 は +3,000", !("extHonBack" in s0) && s1.extHonBack === 4000 && s1.extJonaiBack === 2000 && s1.gross === s0.gross + 6000 && s2.extHonBack === 3000, JSON.stringify({ g0: s0.gross, g1: s1.gross, h1: s1.extHonBack, j1: s1.extJonaiBack, h2: s2.extHonBack }));
const sp = src("components/simulator-panel.tsx");
check("e3(5-10) U8：見込みの画面の延長指名の欄は旗の後だけ・全部 0 なら入力に ext の鍵を持たない", sp.includes("{mig0279On() && (") && sp.includes(`data-sim-ext="1"`) && sp.includes("(num(f.extHon) + num(f.extJonai) + num(f.extHonAmt) + num(f.extJonaiAmt)) > 0"));
// (6) ★EXT2 版 2（V2・night_1210）: 版で出し分ける字（U2）・削除の title・効かない欄の注（7 節の推奨イ）
{ const e2 = src("lib/nox/register/e2-time.ts"), xs = src("lib/nox/pricing/ext-shimei.ts");
  check("e3(6-1) U2：切替の字は版で出し分け（版 2＝次の延長から・版 1＝今の字のまま＝p173 (1-2)）", rb.includes("text: check.ext_rule_ver === 2 ? extSwitchDoneV2Of(label)") && rb.includes("確定済みの延長は新しい単価で引き直し") && e2.includes("次の延長から新しい単価です（もう付いた延長の額はそのままです）"));
  check("e3(6-2) U2：ボタンの title と長さ違いの断りも版で出し分け", !rb.includes("EXT_SWITCH_TITLE_V2") && rb.includes('<HelpQ spot="check.ext_pattern" />') /* ★字の便 2: title の説明は［？］NX-0452 へ */ && rb.includes('m.includes("bad rule") ? (check.ext_rule_ver === 2 ? EXT_SWITCH_BAD_RULE_V2') && e2.includes('EXT_SWITCH_BAD_RULE_V2 = "延長が始まった後は、同じ長さのパターンにだけ切り替えられます"'));
  check("e3(6-3) 削除の title に「新しい版」の字を出さない", e2.includes('EXT_V2_REMOVE_JA = "延長の行は、会計タブの「延長の回」から回ごとに取り消します（取り消した回は記録に残ります）"') && !e2.includes("新しい版の伝票の延長の行は"));
  check("e3(6-4) 効かない欄の注（料金の割合・待遇プランの延長時のバック額）＝日付なしの 1 行", xs.includes('EXT_NOM_EFFECT_NOTE = "延長指名を ON にした店だけで効きます（延長 1 回ごと）"') && pb.includes('data-ext-nom-note="pricing"') && pe.includes('data-ext-nom-note="plan"')); }
if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-e3-ui OK ${pass} checks（束 E-3＝延長指名の画面・料金の字）`);
