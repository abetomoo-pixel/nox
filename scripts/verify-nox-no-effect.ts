/* verify:nox-no-effect — 効かない設定の便（相談役 12/25 17:05・案い・紙 S2/効かない設定の便_前後案_1225.md・DB 不触・env 不要）。
 *  ne(1) 最低月額保証の「使う」＝外すと有効な行の全部を無効に・もう一度で同じ 1 行を同じ額と単位で有効に・窓を通る
 *  ne(2) 給与の計算＝止めた行は差額を足さない・戻した行は前と同じ（給与の計算の部品は呼ぶだけ）
 *  ne(3) 注の字 6 つ・逆の事を言う字を残さない
 *  ne(4) 画面の誤り 2 つ（店長のスライドの段・ノルマの未保存）と、ロックの知らせの「5 回」
 */
import fs from "node:fs";
import { GUARANTEE_USE_TEXT, guaranteeAmountJa, guaranteeOffOf, guaranteeOnOf, type GuaranteeRow } from "../lib/nox/comp/guarantee-use";
import { EXT_SHIMEI_DESC } from "../lib/nox/pricing/ext-shimei";
import { lockNoticeTextOf } from "../lib/nox/kiosk/lock-notice";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, got?: unknown) => { if (ok) pass++; else fails.push(name + (got === undefined ? "" : ` got=${JSON.stringify(got)}`)); };
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const J = JSON.stringify;
const row = (id: string, amount: number, on: boolean, unit?: string, kind = "guarantee_min"): GuaranteeRow => ({ id, kind, amount, params: { period: "month", ...(unit ? { unit } : {}) }, is_active: on });

check("ne(1-1) 外す＝同じ id・額・単位・有効だけ false", J(guaranteeOffOf([row("a", 300000, true, "month")])) === J([{ id: "a", amount: 300000, unit: "month", active: false }]));
check("ne(1-2) 日給の保証は単位を落とさない（外す・戻す）", J(guaranteeOffOf([row("d", 12000, true, "day")])) === J([{ id: "d", amount: 12000, unit: "day", active: false }]) && J(guaranteeOnOf([row("d", 12000, false, "day")])) === J([{ id: "d", amount: 12000, unit: "day", active: true }]));
check("ne(1-3) 単位の無い古い行には単位を足さない", J(guaranteeOffOf([row("o", 5, true)])) === J([{ id: "o", amount: 5, active: false }]));
check("ne(1-4) 有効な行が 2 つ＝全部を止める・ほかの種類は触らない", J(guaranteeOffOf([row("a", 1, true), row("b", 2, true), row("c", 3, false), row("x", 9, true, undefined, "achievement_bonus")]).map((r) => r.id)) === J(["a", "b"]));
check("ne(1-5) 送る物が無い時は窓を出さない（行が無い・もう止めてある・もう使っている）", guaranteeOffOf([]).length === 0 && guaranteeOffOf([row("a", 1, false)]).length === 0 && guaranteeOnOf([]).length === 0 && guaranteeOnOf([row("a", 1, true), row("b", 1, false)]).length === 0);
check("ne(1-6) もう一度使う＝画面が選ぶのと同じ 1 行（先頭）だけ", J(guaranteeOnOf([row("a", 1, false), row("b", 2, false)]).map((r) => r.id)) === J(["a"]));
check("ne(1-7) 窓の額の字", guaranteeAmountJa({ id: "a", amount: 300000, unit: "month", active: false }) === "月 300,000 円" && guaranteeAmountJa({ id: "a", amount: 12000, unit: "day", active: false }) === "日給 12,000 円 × 出勤日数");
check("ne(1-8) 窓の字は紙のとおり", GUARANTEE_USE_TEXT.off.title === "最低月額保証を止めますか" && GUARANTEE_USE_TEXT.off.body === "まだ確定していない給与の全部で、保証の差額を足さなくなります。確定した給与は変わりません。額は残ります。" && GUARANTEE_USE_TEXT.off.go === "保証を止める" && GUARANTEE_USE_TEXT.on.title === "最低月額保証をもう一度使いますか" && GUARANTEE_USE_TEXT.on.body === "まだ確定していない給与の全部に効きます。額を変える時は、使うにした後に直せます。" && GUARANTEE_USE_TEXT.on.go === "この額で使う");
const pe = src("app/(manage)/master/cast-comp/plan/plan-editor.tsx"), cs = src("app/(manage)/master/cast-comp/comp-sections.tsx"), bd = src("app/(manage)/master/cast-comp/plan/plan-board.tsx");
const fn = pe.slice(pe.indexOf("async function saveGuaranteeUse()"), pe.indexOf("useEffect(", pe.indexOf("async function saveGuaranteeUse()")));
check("ne(1-9) チェックは窓を通る・経営者だけ・保存は set_comp_component だけ", pe.includes("onChange={(e) => toggleGuarantee(e.target.checked)} disabled={!isOwner}") && !pe.includes("setUseGuarantee(e.target.checked)") && (fn.match(/\.rpc\("([^"]+)"/g) ?? []).join() === '.rpc("set_comp_component"');
check("ne(1-10) 印は読み直した行から決まる・窓の中は送っている間閉じない・途中で止まったら知らせる", fn.includes("if (data) setComps(data as CompRow[]);") && fn.includes("if (error) { ng = compErrJa(error.message); break; }") && pe.includes("const close = () => { if (!gBusy) setGAsk(null); };"));

const co = src("lib/nox/payroll/collect.ts"), cq = co.slice(co.indexOf('from("comp_plan_components")'), co.indexOf('from("comp_plan_components")') + 260);
check("ne(2-1) 給与は有効な行だけを集める・計算の側でも無効の行を外す＝止めた保証は足さない", cq.includes('.eq("is_active", true)') && src("lib/nox/pay.ts").includes(".filter((c) => c.is_active !== false)"), cq.slice(0, 200));

const NOTES: [string, string, string][] = [
  ["app/(manage)/master/store-profile-panel.tsx", "kind-back", "<b>今はバックの計算に使っていません。</b>商品のバックは「単価 × 商品の率」です"],
  ["app/(manage)/master/products/products-board.tsx", "back-by-kind", "<b>今はバックの計算に使っていません。</b>どの指名でも上の率です"],
  ["components/nox/store-rules-0175-panel.tsx", "pay-cycle", "<b>覚え書きです。</b>給与の期間と支払日は変わりません"],
  ["app/(manage)/master/store-profile-panel.tsx", "settlement-cycle", "<b>半月・週次を選んでも、給与の期間は 1 か月のままです。</b>月 2 回払いは「支払いの回数」で決めます"],
  ["components/nox/shift-tier/views.tsx", "shift-tier", "<b>「作成済みのシフトをそろえる」で使います。</b>新しいシフトの初めの時刻には入りません"],
  ["app/(manage)/setup/setup-wizard.tsx", "setup-kind-rate", "<b>バックが % の商品には、今は使っていません。</b>% の商品のバックは「単価 × 商品の率」です"], // ★PIN の回数の便（12/26）
];
for (const [f, k, text] of NOTES) { const s = src(f), i = s.indexOf(`data-no-effect-note="${k}"`); const head = s.slice(Math.max(0, i - 160), i); check(`ne(3) 注「${k}」＝字 14・白い字`, i > 0 && s.slice(i, i + 220).includes(text) && head.includes("fontSize: 14") && head.includes("var(--ink)")); }
check("ne(3-6) 延長指名料の説明", EXT_SHIMEI_DESC === "ON にすると、延長のたびに「指名料 × 延長パターンの割合」を加算します。下の金額は、前の計算の伝票にだけ使います。OFF の店は延長時に指名料を加算しません");
check("ne(3-7) 逆の事を言う字を残さない・欄は消していない", !src(NOTES[0][0]).includes("× この割合）</span>") && !src(NOTES[1][0]).includes("空欄＝店の割合）</span>") && !src(NOTES[4][0]).includes("段で変わるのはシフトを作るとき") && src(NOTES[0][0]).includes("form.kind_back[k]") && src(NOTES[1][0]).includes('data-back-pct="jonai"') && src(NOTES[2][0]).includes('aria-label="週の締め曜日"'));

check("ne(3-8) ★PIN の回数の便: 初期設定の割合＝円の商品には効く事を書く・% の商品に掛けると書かない・保存の形は今のまま", (() => { const w = src("app/(manage)/setup/setup-wizard.tsx"); return w.includes("バックが円の商品は、この割合で場内・フリーの額を作ります") && !w.includes("場内・フリーはこの割合を掛けます") && !w.includes("シャンパン 10%・本指名 100") && w.includes("jonai: Math.round(jo), dohan: Math.round(b), free: Math.round(fr)"); })());
check("ne(3-9) ★0369: PIN の回数はキャストの打刻と休憩にも効く＝「5 回で固定」を書かない・mig は 2 本とも店の設定を読む", (() => { const k = src("app/(manage)/master/kiosk-pin-panel.tsx"), m = src("supabase/migrations/0369_kiosk_cast_pin_max_fail.sql"); return k.includes("レジ端末のログインと、キャスト・スタッフ・店長の打刻と休憩に効きます。") && !k.includes("キャストの打刻は 5 回で固定（") && (m.match(/v_max\s+:= coalesce\(nullif\(trim\(/g) ?? []).length >= 2; })());
check("ne(4-1) 店長はスライドの段を見るだけ（欄 3 つを止め・追加と削除を出さない）", (pe.match(/<SlideInput[\s\S]*?\/>\n/g) ?? []).length === 2 && (pe.match(/readOnly=\{!isOwner\}/g) ?? []).length === 2 && (cs.match(/disabled=\{readOnly\}/g) ?? []).length === 3 && cs.includes("{!readOnly && rows.length > 1 &&") && cs.includes("{!readOnly && rows.length < SLIDE_ROWS_MAX &&"));
check("ne(4-2) ノルマの未保存を数えて出す・注からノルマを外す", pe.includes("norms: dirty(NORM_KEYS) ? 1 : 0") && bd.includes('["ノルマ・ボーナス", dirtyCounts.norms]') && !bd.includes('["ノルマ・ボーナス", "保存済み"') && bd.includes("※ボーナス・自由バック・割当は行単位で即保存"));
const tx = lockNoticeTextOf({ deviceLabel: "入口", operatorName: "林", lockedUntil: null, now: new Date("2026-10-30T05:00:00Z") });
check("ne(4-3) ロックの知らせに「5 回」を書かない", tx.body.includes("林さんの PIN が続けて違いました。") && !/\d 回/.test(tx.title + tx.body), tx.body);

if (fails.length) { console.error(`verify:nox-no-effect FAIL ${fails.length} / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-no-effect ALL PASS (${pass} assertions)`);
