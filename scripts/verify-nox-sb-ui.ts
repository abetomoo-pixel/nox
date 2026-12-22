// verify:nox-sb-ui（2026-11-19 夜・相談役 ④＝枝 night1119-sales-basis-ui → 2026-11-20 main へ・文言 2 か所の直し・報酬率の母数の行は出さない＝③）
//   店舗設定 › 使う制度の「歩合・スライドの売上の基準（請求額／小計）」と「既定の売上歩合を使う／使わない」。
//   保存＝set_store_profile の patch（0201q の 2 鍵）。押す前に確かめる窓（まだ確定していない期間から・段の額も見直す・確定済みの明細は変わらない）。
//   報酬率の母数（sales_subtotal_mode）の行は出さない（保存済みの値と set_store_profile の受け口は今のまま）。計算の式（collect／pay）は触らない。
import fs from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SalesBasisRows from "../components/nox/sales-basis-rows";
// tsx は tsconfig の jsx:"preserve" を classic 変換で落とす＝部品の描画に React をグローバルへ置く（suite 内のみ・mine-recon と同型）
(globalThis as { React?: typeof React }).React = React;
import { SALES_BASIS_CONFIRM_LINES_OF, SALES_BACK_DEFAULT_CONFIRM_LINES_OF, SALES_BASIS_CHOICE_LABEL, SALES_BASIS_ROW_NOTE, SALES_BACK_DEFAULT_ROW_NOTE } from "../lib/nox/payroll/sales-basis";
import { salesBasisOf, salesRpcOf, salesRpcOfSettings, SALES_SUBTOTAL_AXIS_LABEL, SALES_DUE_NOTE, SALES_AXIS_NOTE_SUBTOTAL_STORE } from "../lib/nox/payroll/sales-basis"; // ★287

let n = 0, bad = 0;
const check = (name: string, ok: boolean, info = "") => { n++; if (!ok) { bad++; console.log(`NG ${name} ${info}`); } else console.log(`ok ${name}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const comp = src("components/nox/sales-basis-rows.tsx");
const panel = src("components/nox/store-rules-0175-panel.tsx");
const MUST = "まだ確定していない期間から、歩合とスライドの判定に使う売上が変わります。段の額も見直してください。";

const d2s = SALES_BASIS_CONFIRM_LINES_OF("due", "subtotal"), s2d = SALES_BASIS_CONFIRM_LINES_OF("subtotal", "due");
check("sb(1-1) 確かめる窓の文＝相談役の指定の文を含む・確定済みの明細は変わらない・向きで「減る／増える」", d2s.includes(MUST) && s2d.includes(MUST) && d2s.some((l) => l.startsWith("確定済みの明細は変わりません")) && d2s.some((l) => l.includes("届く人が減ります")) && s2d.some((l) => l.includes("届く人が増えます")) && d2s[0].includes("「請求額」から「小計」"), JSON.stringify(d2s));
const on = SALES_BACK_DEFAULT_CONFIRM_LINES_OF(true), off = SALES_BACK_DEFAULT_CONFIRM_LINES_OF(false);
check("sb(1-2) 既定の売上歩合の窓＝まだ確定していない期間から・確定済みの明細は変わらない・使わないでもお店の歩合は付く・「次の締めから」は使わない", on.some((l) => l.startsWith("まだ確定していない期間から")) && off.some((l) => l.startsWith("まだ確定していない期間から") && l.includes("お店で決めた歩合") && l.includes("今のまま付きます")) && off.some((l) => l.startsWith("確定済みの明細は変わりません")) && ![...d2s, ...s2d, ...on, ...off].some((l) => l.includes("次の締め")));
check("sb(1-3) 選ぶボタンは短い名前（請求額／小計）・小計の説明は外税と内税で違わない（内税は税を含む）・報酬率の母数の文は無い", SALES_BASIS_CHOICE_LABEL.due === "請求額" && SALES_BASIS_CHOICE_LABEL.subtotal === "小計" && SALES_BASIS_ROW_NOTE.includes("小計＝サービス料を足す前の額です。税込みで値段を出しているお店は、税を含みます。") && !SALES_BASIS_ROW_NOTE.includes("報酬率の母数") && !SALES_BASIS_ROW_NOTE.includes("税・サービス料の前") && SALES_BACK_DEFAULT_ROW_NOTE.includes("3〜10％") && d2s.some((l) => l.includes("税を別に足しているお店は税の分も")));
check("sb(1-4) 内部の言葉を画面の文に出さない（鍵の名前・関数名）", ![...d2s, ...s2d, ...on, ...off, SALES_BASIS_ROW_NOTE, SALES_BACK_DEFAULT_ROW_NOTE].some((l) => /sales_|subtotal|due|rpc|mig|0201/i.test(l)));

check("sb(2-1) 保存は親の onPatch（0201q の 2 鍵だけ）・押してすぐには保存しない（窓の「切り替える」で保存）", comp.includes("onPatch({ sales_basis: p.next }") && comp.includes("onPatch({ sales_back_default_off: !p.nextUse }") && comp.includes('setPending({ kind: "basis", next: v as SalesBasis })') && comp.includes('data-sales-basis-confirm-yes="1" onClick={() => void confirm()}') && (comp.match(/onPatch\(/g) ?? []).length === 2);
check("sb(2-2) 窓は画面の中央の dialog・「やめる」で何も保存しない", comp.includes('<Modal onClose={() => setPending(null)} variant="dialog" opaque>') && comp.includes('onClick={() => setPending(null)}>やめる</button>'));
check("sb(2-3) 店の設定の欄に置く＝0201q の後だけ（旗 false＝何も出さない）・支払サイクルの行の前", panel.includes("<SalesBasisRows settings={settings} onPatch={onPatch} readOnly={readOnly} busy={busy} on={mig0201qOn()} />") && panel.indexOf("<SalesBasisRows") < panel.indexOf("data-pay-cycle={cyc.cycle}"));
const settingsSrc = src("lib/nox/rules-0175/settings.ts"), wiz = src("app/(manage)/setup/setup-wizard.tsx");
check("sb(2-4) 報酬率の母数（売上小計の範囲）の行は出さない・鍵（set_store_profile の受け口）は settings に残す・初期設定の報酬率の説明から母数の設定を前提にした括弧を外す", !panel.includes("data-sales-subtotal-mode") && !panel.includes("報酬率の母数（売上小計の範囲）</div>") && !panel.includes("STORE_KEYS_0175.salesSubtotalMode") && /salesSubtotalMode:\s*"sales_subtotal_mode"/.test(settingsSrc) && wiz.includes("報酬率＝決定した報酬（時給分）÷売上小計。") && !wiz.includes("÷売上小計（税・サービス料前・割引前）"));

const noop = () => {};
const r0 = renderToStaticMarkup(React.createElement(SalesBasisRows, { settings: { sales_basis: "subtotal" }, onPatch: noop, on: false }));
const r1 = renderToStaticMarkup(React.createElement(SalesBasisRows, { settings: { sales_basis: "subtotal", sales_back_default_off: true }, onPatch: noop, on: true }));
const r2 = renderToStaticMarkup(React.createElement(SalesBasisRows, { settings: null, onPatch: noop, on: true, readOnly: true }));
check("sb(3-1) 旗 false＝何も描かない", r0 === "", r0.slice(0, 80));
check("sb(3-2) 小計・既定を使わない店＝その値で描く（窓は押すまで出さない）", r1.includes('data-sales-basis="subtotal"') && r1.includes('data-sales-back-default="0"') && !r1.includes("data-sales-basis-confirm"));
check("sb(3-3) 鍵の無い店＝請求額・既定を使う（今までと同じ）・見るだけの人は「使う」と字で出す", r2.includes('data-sales-basis="due"') && r2.includes('data-sales-back-default="1"') && r2.includes(">使う</b>"));

const col = src("lib/nox/payroll/collect.ts");
check("sb(4-1) 計算の式は触らない（collect は今までどおり鍵を読むだけ）", col.includes("salesRpcOf(salesBasisOf(") && !col.includes("sales-basis-rows"));

// ★287（Agoora 11/29・案 B）: 給与の判定を見せる 3 か所（マイページのノルマ進捗・キャスト一覧の達成状況・プランの割当の進捗の列）だけ、店の鍵で売上の関数を選ぶ（給与の collect と同じ選び方）。
//   ほかの画面（分析・ホーム・月報・マイページの売上ランキング）は請求額の関数のまま・小計の店だけ「請求額」の注。請求額の店は関数も文も今までと同じ。
{
  const cnt = (s: string, needle: string) => s.split(needle).length - 1;
  const cases: Array<[Record<string, unknown> | null, boolean]> = [[null, true], [{}, true], [{ sales_basis: "due" }, true], [{ sales_basis: "subtotal" }, true], [{ sales_basis: "subtotal" }, false], [{ sales_basis: "SUBTOTAL" }, true]];
  check("sb(5-1) 選び方＝salesRpcOf(salesBasisOf(…))（collect と同じ合成）・'subtotal'（旗 true）だけ get_cast_sales_subtotal", cases.every(([s, on]) => salesRpcOfSettings(s, on) === salesRpcOf(salesBasisOf(s, on))) && cases.filter(([s, on]) => salesRpcOfSettings(s, on) === "get_cast_sales_subtotal").length === 1 && salesRpcOfSettings({ sales_basis: "subtotal" }, true) === "get_cast_sales_subtotal");
  const route = src("app/api/mine/norm-progress/route.ts"), card = src("app/mine/norm-card.tsx"), cb = src("app/(manage)/casts/casts-board.tsx"), cs = src("app/(manage)/master/cast-comp/comp-sections.tsx"), pbd = src("app/(manage)/master/cast-comp/plan/plan-board.tsx");
  check("sb(5-2) マイページのノルマ進捗：本人のセッションで読んだ店の鍵で選ぶ・小計の店だけ返りに salesBasis（請求額の店の返りの行は今までの字）・カードは小計の店だけ「売上（小計）」", route.includes("const salesRpc = salesRpcOfSettings(settings, mig0201qOn());") && route.includes("await supabase.rpc(salesRpc, { p_store_id: storeId, p_from: win.periodStart, p_to: win.periodEnd });") && route.includes('if (salesRpc === "get_cast_sales_subtotal") return NextResponse.json({ period, quota, source, actual: { days: daysActual, ...actual }, salesBasis: "subtotal" });') && route.includes("    return NextResponse.json({ period, quota, source, actual: { days: daysActual, ...actual } });") && card.includes('{a.key === "sales" && data.salesBasis === "subtotal" ? SALES_SUBTOTAL_AXIS_LABEL : a.label}') && SALES_SUBTOTAL_AXIS_LABEL === "売上（小計）");
  check("sb(5-3) キャスト一覧の達成状況：店の鍵で選ぶ・呼び名は同じ鍵で決めてカードと詳細の 2 か所", cb.includes("supabase.rpc(salesRpcOfSettings(sj, mig0201qOn()), { p_store_id: storeId, p_from: `${month}-01`, p_to: mEnd })") && cb.includes('(a.key === "sales" && w4SalesSubtotal ? SALES_SUBTOTAL_AXIS_LABEL : a.label)') && cnt(cb, "{w4AxisLabelOf(a)}") === 2 && cnt(cb, "{a.label}") === 0);
  check("sb(5-4) プランの割当の進捗の列：渡された関数で読む（渡さない＝get_cast_sales）・見出しは小計の店だけ「進捗（当月売上・小計）」・plan-board が店の設定で選んで渡す", cs.includes('storeId, norms, salesRpc = "get_cast_sales" }: {') && cs.includes("await supabase.rpc(salesRpc, {") && cs.includes('salesRpc === "get_cast_sales_subtotal" ? "進捗（当月売上・小計）" : "進捗（当月売上）"') && pbd.includes("salesRpc={salesRpcOfSettings((settings ?? null) as Record<string, unknown> | null, mig0201qOn())}"));
  const ab = src("app/(manage)/analytics/analytics-board.tsx"), db = src("app/(manage)/dashboard/dashboard-board.tsx"), mr = src("app/(manage)/report/month-report.tsx"), mp = src("app/mine/page.tsx"), rp = src("app/mine/ranking/page.tsx");
  check("sb(5-5) 3 か所と給与のほかは請求額の関数のまま（分析・ホーム・月報＝get_cast_sales／マイページの順位＝get_cast_sales_rank）", [route, cb, cs].every((s) => cnt(s, 'rpc("get_cast_sales"') === 0) && [ab, db, mr].every((s) => cnt(s, '.rpc("get_cast_sales",') === 1 && cnt(s, "get_cast_sales_subtotal") === 0) && [mp, rp].every((s) => cnt(s, '.rpc("get_cast_sales_rank",') === 1));
  check("sb(5-6) 注の文（請求額と言う・「給与と同じ」と言わない・内部の言葉を出さない）", SALES_DUE_NOTE === "※ここの売上は請求額（税・サービス料込み）です。給与の計算（歩合・スライド・ノルマ）には小計（サービス料を足す前の額）を使います。" && SALES_AXIS_NOTE_SUBTOTAL_STORE.startsWith("※売上は請求額（税・サービス料込み）を按分した額") && SALES_AXIS_NOTE_SUBTOTAL_STORE.endsWith("キャストのマイページには他人の金額は出ません。") && ![SALES_DUE_NOTE, SALES_AXIS_NOTE_SUBTOTAL_STORE, SALES_SUBTOTAL_AXIS_LABEL].some((l) => /給与と同じ|sales_|subtotal|due|rpc|mig|0201/i.test(l)));
  check("sb(5-7) 注は小計の店のときだけ出す（分析 1 か所（★便 6: 表が 1 つに）＋売上の軸の注の差し替え・ホーム・月報・マイページ・マイページのランキング）", cnt(ab, "{salesSubtotal && <p ") === 1 && ab.includes("{salesSubtotal ? SALES_AXIS_NOTE_SUBTOTAL_STORE") && db.includes('curStore?.salesSubtotal === true && <span data-sales-due-q="home">') && mr.includes("{salesSubtotal && <p ") && mp.includes('{mySales && salesBasisOf(storeSj, mig0201qOn()) === "subtotal" && <span data-sales-due-q="mine">') && rp.includes('=== "subtotal" && <span data-sales-due-q="mine-ranking">') && [ab, db, mr, mp, rp].map((s) => cnt(s, "{SALES_DUE_NOTE}")).join(",") === "1,0,1,0,0" /* ★字の便 3（相談役 12/15）: ホーム・マイページ・マイページのランキングは注の字を消して見出しの横に［？］（NX-0484） */);
  check("sb(5-8) 請求額の店の今までの文はそのまま残る（分析の売上の軸の注・ホームの見出し・割当の見出し）", ab.includes('"※売上は給与と同じ按分後の額（卓合計を在席指名の重みで按分）。キャストのマイページには他人の金額は出ません。"') && db.includes("`今月（${month}）・按分`") && cs.includes('"進捗（当月売上）"'));
}

if (bad) { console.log(`verify:nox-sb-ui NG ${bad}/${n}`); process.exit(1); }
console.log(`verify:nox-sb-ui OK (${n} checks)`);
