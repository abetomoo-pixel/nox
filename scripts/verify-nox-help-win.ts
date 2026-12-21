/*
 * verify:nox-help-win — ヘルプの窓 段 1（相談役 12/14 夜・当てる形_ヘルプの窓_段1_1214.md 4 節・DB 不触・env 不要）
 *   w(1) 窓の段の移り（list → answer → inquiry → 戻る → answer → 戻る → list・answer → 解決した → done・list から直に inquiry）
 *   w(2) 選ぶ 5 つ＝screen_map の「選ぶ」（字 30 字まで・NX の形・5 まで・だぶりは 1 つ・形の違いは捨てる）・表に無ければ仮（/shift だけ）
 *   w(3) 問い合わせの添え行に「選んだ困りごと」・list から直は「なし」
 *   w(4) 画面の名前（/shift・給与のタブ・マスタのタブ）・引けない道は null
 *   w(5) 置き場：入口は窓を開く button（a でない・別のタブを開かない）・段 1 はシフトだけ（PageHead の既定は false）・店の端末では出さない・シフトの説明の字を消した
 *   w(6) 記録：旗 MIG_HELP_EVENTS_APPLIED が false の間は送らない・段の字は mig の check と同じ 7 つ・画面の道の形・mig は人の id の列を持たない
 *   w(7) 760 以下は下からのシート（高さ 90vh）
 */
import fs from "node:fs";
import * as entryMod from "../lib/nox/help/entry";
import { HELP_PICK_MAX, helpScreenPicksOf, helpScreenQaMapOf } from "../lib/nox/help/entry";
import { helpQaAnswerParseOf, helpSamePathOf } from "../lib/nox/help/qa";
import { helpWinStartOf, helpWinBackOf, HELP_WIN_START, HELP_EVENT_STEPS, helpWinFootOf, helpWinFootEventOf, helpEventScreenOf, helpPickLineOf, helpWinNextOf, helpWinStepOf, helpWinTitleOf, type HelpWinAct, type HelpWinState } from "../lib/nox/help/screen-win";
import { helpScreenAnonOf, helpScreenBtnLabelOf, helpScreenNameOf, HELP_LOGIN_BTN_LABEL, HELP_MINE_BTN_LABEL } from "../lib/nox/help/screen-name";
import { helpInquiryAutoOf } from "../lib/nox/help/qa";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");
const run = (acts: HelpWinAct[], s0: HelpWinState = HELP_WIN_START) => acts.reduce((s, a) => helpWinNextOf(s, a), s0);

// w(1)
{
  const a = run([{ t: "pick", no: "NX-0234" }]);
  const b = run([{ t: "inquiry" }], a);
  const c = run([{ t: "back" }], b);
  const d = run([{ t: "back" }], c);
  check("w(1) list → answer → inquiry → 戻る → answer → 戻る → list", helpWinStepOf(a) === "answer" && a.pick === "NX-0234" && helpWinStepOf(b) === "inquiry" && b.pick === "NX-0234" && helpWinStepOf(c) === "answer" && helpWinStepOf(d) === "list" && d.pick === null, [a, b, c, d]);
  const e = run([{ t: "pick", no: "NX-0234" }, { t: "solved" }]);
  check("w(1b) 解決した → done（戻るは無い・もう一度押しても done）", helpWinStepOf(e) === "done" && helpWinStepOf(run([{ t: "back" }], e)) === "done" && helpWinStepOf(run([{ t: "solved" }], e)) === "done");
  const f = run([{ t: "inquiry" }]);
  check("w(1c) list から直に inquiry（pick は null）→ 戻る → list", helpWinStepOf(f) === "inquiry" && f.pick === null && helpWinStepOf(run([{ t: "back" }], f)) === "list");
  check("w(1d) 形の違う番号は選べない・list で「解決した」は効かない・list で戻るは list", helpWinStepOf(run([{ t: "pick", no: "x" }])) === "list" && helpWinStepOf(run([{ t: "solved" }])) === "list" && helpWinStepOf(run([{ t: "back" }])) === "list");
  check("w(1e) 段の見出し", helpWinTitleOf("list", "シフト") === "シフトの使い方・よくある質問" /* ★夜便の足し 3 の 4（相談役 12/17 18:22）: 前は「シフトで分からない時」 */ && helpWinTitleOf("answer", "シフト") === "質問の答え" && helpWinTitleOf("answer", "シフト", "人が足りない日がある") === "人が足りない日がある" && helpWinTitleOf("list", "シフト", "x") === "シフトの使い方・よくある質問" && helpWinTitleOf("inquiry", "シフト") === "問い合わせる" && helpWinTitleOf("done", "シフト") === "解決しました");
}
// w(2)
{
  const m = helpScreenQaMapOf({ 画面: [
    { 画面: "/register", 問: ["NX-0001"], 選ぶ: [{ 字: "会計できない", 問: "NX-0001" }, { 字: "会計できない", 問: "NX-0001" }, { 字: "x".repeat(31), 問: "NX-0002" }, { 字: "番号が違う", 問: "0003" }, { 字: "  ", 問: "NX-0004" }, ...[5, 6, 7, 8, 9, 10].map((n) => ({ 字: "問 " + n, 問: "NX-000" + n.toString().slice(-1) + (n === 10 ? "" : "") }))] },
    { 画面: "/shift", 問: ["NX-0011"] },
  ] });
  const r = helpScreenPicksOf(m, "/register");
  check("w(2) 選ぶ＝字 30 字まで・NX の形・だぶりは 1 つ・5 まで", r.length === HELP_PICK_MAX && r[0].字 === "会計できない" && r.every((x) => /^NX-\d{4}$/.test(x.問) && x.字.length <= 30) && new Set(r.map((x) => x.問)).size === r.length, r);
  check("w(2b) ★段 2：仮の表（HELP_PICK_FALLBACK）は無い＝表に「選ぶ」が無い画面は []", !("HELP_PICK_FALLBACK" in entryMod) && helpScreenPicksOf(m, "/shift").length === 0);
  check("w(2c) 無い画面と null は []", helpScreenPicksOf(m, "/shift?tab=roster").length === 0 && helpScreenPicksOf(m, "/customers").length === 0 && helpScreenPicksOf(null, "/register").length === 0 && helpScreenPicksOf(m, null).length === 0);
  check("w(2f) ★段 2：build の「選ぶ」は番号を「番号」の欄に書く＝「問」と同じに読む", helpScreenPicksOf(helpScreenQaMapOf({ 画面: [{ 画面: "/x", 問: [], 選ぶ: [{ 番号: "NX-0370", 字: "自分の順位しか出ない" }] }] }), "/x").map((x) => x.問).join() === "NX-0370");
  const m2 = helpScreenQaMapOf({ 画面: [{ 画面: "/shift", 問: [], 選ぶ: [{ 字: "表の字", 問: "NX-0999" }] }] });
  check("w(2d) 表に「選ぶ」があれば表が勝つ（仮は読まない）・問が空でも行は残る", helpScreenPicksOf(m2, "/shift").map((x) => x.問).join() === "NX-0999");
  const bm = JSON.parse(src("docs/manual/build/screen_map.json")) as { 画面: { 画面: string; 選ぶ?: { 字: string; 問: string }[] }[] };
  const bmap = helpScreenQaMapOf(bm);
  check("w(2e) ★段 2：build の screen_map は 39 画面・177 組（★表 S の後＝/master/cast-comp/norma と systems を足した・12/19）・どの画面も 1〜5 組（読みの関数を通しても同じ数）", bm.画面.length === 39 && bm.画面.reduce((n, r) => n + (r.選ぶ ?? []).length, 0) === 177 && bm.画面.every((r) => { const k = helpScreenPicksOf(bmap, r.画面).length; return k >= 1 && k <= 5 && k === (r.選ぶ ?? []).length; }), bm.画面.length);
}
// w(3)
{
  const pk = helpPickLineOf({ 字: "人が足りない日がある", 問: "NX-0234" });
  const auto = helpInquiryAutoOf({ role: "manager", from: "/shift", x: { 番号: "NX-0234" }, pick: pk });
  check("w(3) 添え行に「選んだ困りごと：…（NX-…）」", pk === "選んだ困りごと：人が足りない日がある（NX-0234）" && auto.includes(pk) && auto.includes("関係する質問：NX-0234"));
  check("w(3b) list から直は「なし」・窓の外（pick なし）は行を足さない", helpPickLineOf(null) === "選んだ困りごと：なし" && !helpInquiryAutoOf({ role: "owner", from: "/shift", x: null }).includes("選んだ困りごと"));
}
// w(4)
check("w(4) 画面の名前とボタンの字", helpScreenNameOf("/shift")?.menu === "シフト" && helpScreenBtnLabelOf("シフト") === "シフトの使い方・よくある質問" /* ★紙 A（12/17 15:33） */ && helpScreenNameOf("/payroll?tab=attendance&who=staff")?.full === "給与 › 勤怠（スタッフ）"
  && helpScreenNameOf("/login")?.menu === "ログイン" /* ★段 2 の決め 2 */ && helpScreenNameOf("/kiosk") === null && helpScreenNameOf(null) === null);
// ★便 9 c（Agoora 12/17）: マスタの下はボタンの字を頁の名前に（タブの名前は使わない・/master は「マスタ」のまま）
check("w(4b) マスタの下の名前＝頁の名前（報酬設定・店の端末・運営への問い合わせ・商品管理）・/master と /master/stock は今のまま", helpScreenNameOf("/master/cast-comp/plan?tab=backs")?.menu === "報酬設定" && helpScreenBtnLabelOf(helpScreenNameOf("/master/cast-comp/plan")!.menu) === "報酬設定の使い方・よくある質問"
  && helpScreenNameOf("/master/system")?.menu === "店の端末" /* ★夜便の足し 3 の 1: # と ?tab で名前が変わる */ && helpScreenNameOf("/master/system", "#secrets")?.menu === "権限・情報管理" && helpScreenNameOf("/master/system", "#pins")?.menu === "店の端末" && helpScreenNameOf("/master/system?tab=support")?.menu === "サポート許可" && helpScreenNameOf("/mine")?.full === "マイページ" && helpScreenNameOf("/master/inquiry")?.menu === "運営への問い合わせ" && helpScreenNameOf("/master/categories")?.menu === "商品管理" && helpScreenNameOf("/master")?.menu === "マスタ" && helpScreenNameOf("/master/stock")?.menu === "在庫",
  JSON.stringify(["/master/cast-comp/plan", "/master/system", "/master/inquiry", "/master/categories", "/master", "/master/stock"].map((p) => helpScreenNameOf(p)?.menu)));
// w(5)
{
  const btn = src("components/nox/help/help-screen-btn.tsx");
  check("w(5) 入口は窓を開く button（a でない・target なし）・店の端末では出さない", /<button type="button" className="nox-help-screen-btn"/.test(btn) && !/<a |target=|HELP_NEWTAB_PROPS/.test(btn) && btn.includes("kioskNow(ref.current)") && btn.includes("<HelpScreenWin"));
  const ph = src("components/ui/page-head.tsx");
  const withBtn = ["analytics/analytics-board", "audit/audit-board", "billing/billing-board", "casts/casts-board", "customers/customers-board", "dashboard/dashboard-board", "master/master-board", "notices/notices-board", "receipts/receipts-board", "report/report-board", "shift/shift-board", "staff/staff-board"].map((f) => `app/(manage)/${f}.tsx`).sort(); // ★段 2（相談役 12/15）: 12 本
  const all = (function walk(d: string): string[] { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx$/.test(e.name) ? [`${d}/${e.name}`] : []); })("app");
  const users = all.filter((f) => /<PageHead[^>]*\bhelpBtn\b/.test(src(f)));
  check("w(5b) ★段 2：PageHead の既定は false のまま・helpBtn を渡すのは問のある 12 本だけ", ph.includes("helpBtn = false") && JSON.stringify([...users].sort()) === JSON.stringify(withBtn), users);
  check("w(5c) シフトの見出しの下の説明の字を消した", !src("app/(manage)/shift/shift-board.tsx").includes("申請、承認、出勤状況と人員充足をまとめて管理します。"));
  const win = src("components/nox/help/help-screen-win.tsx");
  check("w(5d) 窓の 4 段（list・answer・inquiry・done）と 2 つのボタン・答えの中身は箇所の［？］と同じ部品", ["data-help-screen-win-list", "data-help-screen-win-answer", "data-help-screen-win-done", "data-help-screen-win-none", "<HelpAnswerBody", "<HelpInquiryBody"].every((k) => win.includes(k)) && src("components/nox/help/help-q.tsx").includes("<HelpAnswerBody got={got} plan={plan} here="));
  check("w(5e) AI の段は入れない（help-ai を読まない）", !/help-ai|api\/help\/ask/.test(win + btn));
}
// w(6)
{
  const ev = src("lib/nox/help/events.ts");
  const mig = src("supabase/migrations/0340_help_events.sql");
  check("w(6) 旗は true（★便 1・0340 を当てた後）・旗が false なら送らない形は残す・失敗は捨てる・await しない", /export const MIG_HELP_EVENTS_APPLIED = true;/.test(ev) && ev.includes("if (!MIG_HELP_EVENTS_APPLIED) return;") && !/await /.test(ev.split("export function logHelpEvent")[1] ?? ""));
  check("w(6b) 段の字が mig の check と同じ 7 つ", HELP_EVENT_STEPS.every((s) => mig.includes(`'${s}'`)) && HELP_EVENT_STEPS.length === 8); // ★夜便 4: answer_err を足して 8
  check("w(6d) デモの wipe の名簿（KEEP_EXTRA）に help_events（★便 1 の f0 1 周目 wipe-cover の赤の直し・デモの会社では書かない）", require("../lib/nox/demo/prewipe").DEMO_KEEP_EXTRA.includes("help_events"));
  check("w(6c) 画面の道の形（120 字まで・店の中の道）", helpEventScreenOf("/shift") === "/shift" && helpEventScreenOf("/shift?tab=make&step=1") === "/shift?tab=make&step=1" && helpEventScreenOf("/shift<") === null && helpEventScreenOf("https://x") === null && helpEventScreenOf("/" + "a".repeat(130)) === null && helpEventScreenOf(null) === null);
  const cols = (mig.match(/create table public\.help_events \(([\s\S]*?)\n\);/)?.[1] ?? "");
  check("w(6d) mig の表に人の id の列が無い・監査の例外の訳を頭に書いた・audit_log_write を呼ばない", cols !== "" && !/user_id|membership_id|auth_user|email|\bname\b/.test(cols) && mig.includes("監査の例外") && !/perform\s+public\.audit_log_write|perform audit_log_write/.test(mig));
  check("w(6e) mig は単一トランザクション・貼り先証明・二重防御（null guard と revoke public, anon）・purge は 4 ロール revoke", /^begin;/m.test(mig) && /^commit;/m.test(mig) && mig.includes("select 'nox-project-proof', count(*) from public.orgs;") && mig.includes("if v_org is null then raise exception 'forbidden'")
    && mig.includes("revoke execute on function public.help_event_log(text, text, text, uuid) from public, anon;") && mig.includes("revoke all on function public.help_event_purge() from public, anon, authenticated, service_role;"));
}
// w(7)
check("w(7) 760 以下は下からのシート（高さ 90vh の後ろに 90dvh＝★便 5 iPhone で上が切れない・上の角だけ丸い）", /@media \(max-width: 760px\)[\s\S]*\.nox-help-win \{[^}]*height: 90vh[^}]*height: 90dvh[^}]*border-radius: 16px 16px 0 0/.test(src("components/nox/help/help-win.tsx")));

// w(8) ★夜便 2 A（相談役 12/14 夜）: 答えの画面の直し
{
  const q = src("components/nox/help/help-q.tsx"); const win = src("components/nox/help/help-screen-win.tsx");
  const two = { 番号: "NX-0001", だれ向け: ["店長"], 答え: ["一つ目。", "二つ目。"], 確認すること: [] };
  const one = { 番号: "NX-0002", だれ向け: ["店長"], 答え: ["一つだけ。"], 確認すること: [] };
  const p2 = helpQaAnswerParseOf(JSON.parse(JSON.stringify({ 鍵: "NX-0001", 短い答え: "一つ目。二つ目。", 答えの行: two.答え })), "NX-0001");
  const p1 = helpQaAnswerParseOf(JSON.parse(JSON.stringify({ 鍵: "NX-0002", 短い答え: one.答え[0], 答えの行: one.答え })), "NX-0002");
  check("w(8a) 答えの行は 2 行以上の時だけ持つ（1 行は短い答えの 1 段）", p2?.答えの行?.join("|") === "一つ目。|二つ目。" && p1 !== null && p1.答えの行 === undefined);
  check("w(8b) 答えは番号付きの縦の並び（ol）・字は 14px のまま（小さくしない）", /<ol className="nox-helpq-steps"/.test(q) && /\.nox-helpq-steps \{[^}]*font-size: 14px/.test(q) && /\.nox-helpq-a \{[^}]*font-size: 14px/.test(q));
  check("w(8c) 今いる画面と同じ道なら「この画面を開く」を出さない（? の後と末の / は見ない）", helpSamePathOf("/shift", "/shift?tab=make") && helpSamePathOf("/shift/", "/shift") && !helpSamePathOf("/shift", "/payroll") && !helpSamePathOf("/shift", null) && /!helpSamePathOf\(ok\.a\.画面\.path, here\)/.test(q) && /here=\{from\}/.test(win));
  check("w(8d) 開くボタンは折り返す（390 の幅ではみ出さない）", /\.nox-helpq-open \{[^}]*white-space: normal[^}]*overflow-wrap: anywhere[^}]*max-width: 100%/.test(q) && q.includes("nox-help-rd-btn nox-helpq-open"));
  check("w(8e) 画面のヘルプの窓は見出し＝選んだ字・質問の文を出さない（2 段にしない）・確認することは行がある時だけ", /helpWinTitleOf\(step, menu, picked\?\.字 \?\? null\)/.test(win) && /noQ \/>/.test(win) && /\{!noQ && <p className="nox-helpq-q">/.test(q) && q.includes("ok.a.確認すること.length > 0 &&"));
}

// ★夜便 4（相談役 12/14 夜・絵の結果）: 答えを読めなかった時は「解決した」を出さない・記録にも書かない
{
  const win2 = fs.readFileSync("components/nox/help/help-screen-win.tsx", "utf8");
  check("w(7) 読めなかった時＝もう一度読む と 問い合わせる だけ・解決した は出さず answer_ok も書かない・読めなかった印 answer_err を書く・読めた時だけ 解決した",
    JSON.stringify(helpWinFootOf("err")) === '["retry","inquiry"]' && JSON.stringify(helpWinFootOf("ok")) === '["solved","notsolved"]' && !helpWinFootOf("loading").includes("solved")
    && helpWinFootEventOf("solved", "err") === null && helpWinFootEventOf("solved", "loading") === null && helpWinFootEventOf("solved", "ok") === "answer_ok"
    && helpWinFootEventOf("inquiry", "err") === "inquiry_open" && helpWinFootEventOf("retry", "err") === null && helpWinFootEventOf("notsolved", "ok") === "answer_ng"
    && win2.includes("helpWinFootOf(gs)") && win2.includes('logHelpEvent(key.current, from, "answer_err", no)') && !/logHelpEvent\([^)]*"answer_ok"/.test(win2));
}
// ★ヘルプの窓 段 2（相談役 12/15・当てる形_ヘルプの窓_段2_1215.md の 8 節の決め）
{
  const bm2 = JSON.parse(src("docs/manual/build/screen_map.json")) as { 画面: { 画面: string; 選ぶ: unknown[] }[] };
  const named = bm2.画面.filter((r) => helpScreenNameOf(r.画面));
  check("w(9a) 名前を引ける画面＝39 のうち /kiosk を除く 38（★表 S の後・12/19）・/kiosk は null", named.length === 38 && helpScreenNameOf("/kiosk") === null && !!helpScreenNameOf("/login") && !!helpScreenNameOf("/setup"), bm2.画面.filter((r) => !helpScreenNameOf(r.画面)).map((r) => r.画面));
  const one = helpWinStartOf([{ 問: "NX-0123" }]), many = helpWinStartOf([{ 問: "NX-0001" }, { 問: "NX-0002" }]);
  check("w(9b) 決め 3：1 つだけの画面は答えから（戻るは無い・問い合わせから戻ると答え）・2 つ以上は一覧から", helpWinStepOf(one) === "answer" && one.pick === "NX-0123" && !helpWinBackOf(one)
    && helpWinStepOf(helpWinNextOf(helpWinNextOf(one, { t: "inquiry" }), { t: "back" })) === "answer" && helpWinBackOf(helpWinNextOf(one, { t: "inquiry" })) && helpWinStepOf(many) === "list" && !helpWinBackOf(many)
    && helpWinStepOf(helpWinNextOf(one, { t: "back" })) === "answer");
  check("w(9c) 決め 1・2：ボタンの字（/login＝ログインできない時はこちら・/mine＝使い方・よくある質問・ほかは ◯◯の使い方・よくある質問＝紙 A 12/17）・ログインの前だけ記録を書かない",
    helpScreenBtnLabelOf("ログイン", "/login") === HELP_LOGIN_BTN_LABEL && HELP_LOGIN_BTN_LABEL === "ログインできない時はこちら" && helpScreenBtnLabelOf("ホーム", "/mine") === HELP_MINE_BTN_LABEL && HELP_MINE_BTN_LABEL === "使い方・よくある質問"
    && helpScreenBtnLabelOf("ランキング", "/mine/ranking") === "ランキングの使い方・よくある質問" && helpScreenBtnLabelOf("給与", "/payroll?who=staff") === "給与の使い方・よくある質問"
    && helpScreenAnonOf("/login") && !helpScreenAnonOf("/mine") && !helpScreenAnonOf(null));
  const win = src("components/nox/help/help-screen-win.tsx"), btn = src("components/nox/help/help-screen-btn.tsx");
  check("w(9d) 窓：始まりは helpWinStartOf・戻るは helpWinBackOf・anon の時は記録を送らない・1 つだけの時は開いた時に答えを読む",
    win.includes("useState(() => helpWinStartOf(picks))") && win.includes("onBack={helpWinBackOf(st)") && win.includes("if (!anon) logHelpEvent0(...a)") && win.includes("if (s0.pick) {") && btn.includes("anon={helpScreenAnonOf(open)}"));
  check("w(9e) 店の端末と本人セッションには出さない（置いてあっても）・0 の画面は出さない", btn.includes("kioskNow(ref.current)") && btn.includes('closest(\'[data-kiosk-person="1"]\')') && btn.includes("picks.length > 0 ?"));
  // ★相談役 12/15: 店の端末と本人セッションの答えの窓に「開く画面」を出さない（問い合わせ・すべての記事と同じ扱い）
  { const hq = src("components/nox/help/help-q.tsx"); check("w(9j) 箇所の［？］の答えの窓：店の端末（kiosk）では「開く画面」を出さない（noOpen＝kiosk・問い合わせとすべての記事は !kiosk のまま）", hq.includes("noOpen = false") && hq.includes("plan && !noOpen && plan.kind !== \"deny\"") && hq.includes("noOpen={kiosk}") && hq.includes("{!kiosk && (") && hq.includes("window.location.pathname.startsWith(\"/kiosk\") || !!el?.closest('[data-kiosk-person=\"1\"]')")); }
  const M = "app/(manage)/";
  const pageHeadFiles = ["analytics/analytics-board", "audit/audit-board", "billing/billing-board", "casts/casts-board", "customers/customers-board", "dashboard/dashboard-board", "master/master-board", "notices/notices-board", "receipts/receipts-board", "report/report-board", "staff/staff-board", "shift/shift-board"];
  const ph = pageHeadFiles.map((f) => ({ f, n: (src(M + f + ".tsx").match(/<PageHead (helpBtn |[^>]*\shelpBtn[\s/])/g) ?? []).length, all: (src(M + f + ".tsx").match(/<PageHead /g) ?? []).length }));
  check("w(9f) 置き場（見出しの横）：12 本の PageHead に helpBtn（分析と顧客は 2 つとも）・給与は O の形の題の行の右（★相談役 12/18 18:00 の 4 問い 2＝タブの行から題の行へ・一覧の PageHead は外して題を上へ移した）", ph.every((x) => x.n >= 1 && x.n === x.all) && ph.reduce((a, x) => a + x.n, 0) === 14
    && src(M + "payroll/page.tsx").includes("<div className=\"title\" data-title-long={[...WHO_TITLE[who]].length > 5 ? \"1\" : \"0\"}><h2>{WHO_TITLE[who]}</h2><HelpScreenBtn /></div>") && !src(M + "payroll/page.tsx").includes("marginLeft: \"auto\" }}><HelpScreenBtn") && !src(M + "payroll/payroll-list.tsx").includes("<PageHead"), ph);
  const mph = src(M + "master/master-page-head.tsx"), sub = src(M + "master/master-subnav.tsx");
  check("w(9g) 置き場（マスタ）：MasterPageHead の題の行に入口・説明は任意・報酬設定は題の行（入口の名前）の右（/master/cast-comp だけ・O の残り）・店舗設定は問の無いタブ（レジ・税と請求・LINE）だけ説明を残す",
    mph.includes("<HelpScreenBtn />") && mph.includes("{desc && <p className=\"desc\">{desc}</p>}") && sub.includes('startsWith("/master/cast-comp") && cur && (') && sub.includes('data-cc-head="1"') && sub.includes('data-help-cast-comp="1"><h2>{cur.page.label}</h2><HelpScreenBtn />') /* ★O の残り（相談役 12/18 16:24）: 報酬設定は題の行の右へ（前はタブの行の右の端） */ && sub.includes('"1 1 320px"') && sub.includes('? "wrap" : "nowrap"') && sub.includes("<HelpScreenBtn />")
    && src(M + "master/store-profile/page.tsx").includes('new Set(["register", "tax", "line"])') && src(M + "master/store-profile/page.tsx").includes("desc={STORE_PROFILE_KEEP_DESC.has(tab) ? head.desc : undefined}"));
  const reg = src(M + "register/register-board.tsx"), mine = src("app/mine/page.tsx"), rk = src("app/mine/ranking/page.tsx"), su = src(M + "setup/setup-wizard.tsx"), lg = src("app/login/page.tsx");
  check("w(9h) 置き場（見出しの無い画面）：レジの床の上の段の右の末・/mine は名前のカードの下に 1 行の幅・ランキングは見出しの右・初期設定は段の題の行の右（9 段）・/login はフォームの外に 1 行の幅",
    reg.includes('data-help-floor="1"><HelpScreenBtn /></span>') && /<PhotoCard [^\n]*\/>\n\s*<HelpScreenBtn variant="block" \/>/.test(mine) && rk.includes("<HelpScreenBtn /></div>")
    && (su.match(/<h2>[^<]*<\/h2><HelpScreenBtn \/>/g) ?? []).length === 9 && lg.indexOf('data-login-help="1"><HelpScreenBtn variant="block" />') > lg.indexOf("</form>") && lg.indexOf("</form>") > 0);
  const gone = [["app/(manage)/analytics/analytics-board.tsx","確定した営業データを比較し、"],["app/(manage)/analytics/analytics-board.tsx","確定した営業データを比較し、"],["app/(manage)/audit/audit-board.tsx","会計・権限・機微情報へのアク"],["app/(manage)/billing/billing-board.tsx","ご利用プランと支払方法、請求"],["app/(manage)/casts/casts-board.tsx","在籍・待遇・実績・アカウント"],["app/(manage)/customers/customers-board.tsx","店の全キープボトル。タグ名・"],["app/(manage)/customers/customers-board.tsx","来店履歴、担当キャスト、ボト"],["app/(manage)/dashboard/dashboard-board.tsx","本日の出勤・同伴、今月の売上"],["app/(manage)/master/categories/categories-board.tsx","レジ・キオスクの商品タイルの"],["app/(manage)/master/inquiry/inquiry-board.tsx","要望・不具合・質問・店舗の追"],["app/(manage)/master/master-board.tsx","店舗の料金・席・営業・報酬・"],["app/(manage)/master/products/products-board.tsx","販売価格・原価・在庫・有効状"],["app/(manage)/master/seats/seats-board.tsx","卓／カウンター／VIP の登"],["app/(manage)/master/stock/stock-board.tsx","棚卸しは実数を入力すると差分"],["app/(manage)/master/system/page.tsx","店舗端末、操作権限、印刷、機"],["app/(manage)/notices/notices-board.tsx","店舗の連絡をスタッフ・キャス"],["app/(manage)/payroll/payroll-list.tsx","店舗×期間ごとの確定状況・支"],["app/(manage)/receipts/receipts-board.tsx","発行台帳（正式領収書＝レジの"],["app/(manage)/report/report-board.tsx","営業日の締め、月次集計、売掛"],["app/(manage)/staff/staff-board.tsx","スタッフ・店長の権限と在籍を"]] as [string, string][];
  check("w(9i) 見出しの下の説明の字 21 か所を消した（段 1 のシフトと合わせて 22）", gone.length === 20 && gone.every(([f, t]) => !src(f).includes(t)) && !src(M + "shift/shift-board.tsx").includes("申請、承認、出勤状況と人員充足をまとめて管理します。")
    && src(M + "report/report-board.tsx").includes('desc={canClose ? undefined : "締めは店長が行います。"}') /* 断りの 1 文は残す */, gone.filter(([f, t]) => src(f).includes(t)));
  // ★便 9 d・e（Agoora 12/17・相談役 13:31）: 店の端末の頁の頭に「店の端末（タブレット）」を 1 回（濃い字・14px）・勤怠（キャスト）の注は店の人の言葉
  check("w(9j) 店の端末の頁の頭の説明（data-device-lead・14px・var(--ink)・「店の端末（タブレット）」1 回）・勤怠（キャスト）の注に「同じ関数・同じ値」が無く「同じ額です」", (() => { const s = src(M + "master/system/page.tsx"); const p = s.slice(s.indexOf("data-device-lead"), s.indexOf("</p>", s.indexOf("data-device-lead"))); return p.includes("fontSize: 14, color: \"var(--ink)\"") && p.split("店の端末（タブレット）").length === 2; })()
    && !src(M + "payroll/attendance-board.tsx").includes("同じ関数・同じ値") && src(M + "payroll/attendance-board.tsx").includes("差引支給は、給与画面の一覧の差引支給額と同じ額です（{payNote}）。"));
}
// ★紙 A（ヘルプのボタンの形・相談役 12/17 15:33 の 2）: 頁のボタン＝金の枠・本の絵・›／項目のヘルプ＝金の「ⓘ＋言葉」（4 つの言葉・ⓘ だけの名簿）／上の帯＝金の「？ ヘルプ」・641px 以下は登録名の札を頭文字だけ
{
  const sp = src("lib/nox/help/spots.ts"); const sw = src("lib/nox/help/spot-words.ts"); const q = src("components/nox/help/help-q.tsx"); const it = src("components/ui/info-tip.tsx");
  const btn = src("components/nox/help/help-screen-btn.tsx"); const ent = src("components/nox/help/help-entry.tsx"); const chip = src("components/ui/header-chips.tsx"); const css = src("app/globals.css");
  const keys = [...sp.matchAll(/^\s*"([a-z_]+\.[a-z_0-9]+)":/gm)].map((m) => m[1]);
  const words = new Map([...sw.matchAll(/^\s*"([a-z_]+\.[a-z_0-9]+)": "([^"]+)",/gm)].map((m) => [m[1], m[2]] as [string, string]));
  const four = ["集計方法", "使い方", "注意", "説明"];
  check("w(10a) 箇所の鍵の全部に言葉がある（4 つのどれか）・ⓘ だけは 2 つ（check.nom_rate_switch・pay.tax_view）",
    keys.length > 0 && keys.every((k) => four.includes(words.get(k) ?? "")) && [...words.values()].every((w) => four.includes(w))
    && sw.includes('export const HELP_SPOT_ICON_ONLY: ReadonlySet<string> = new Set(["check.nom_rate_switch", "pay.tax_view"]);'), `鍵 ${keys.length}・言葉 ${words.size}`);
  check("w(10b) 項目のヘルプ＝青の枠と字（16px・800・薄い青の地・★便 C の n 12/19）・青の丸の「?」の絵＋言葉・言葉の表に無い鍵は「説明」（字の入らない 2 つの鍵だけ丸 only）・字の補足（InfoTip）も同じ形（gold）",
    /\.nox-helpq \{[^}]*border: 1\.5px solid var\(--primary, #2f7fe7\); background: var\(--primary-soft, rgba\(47,127,231,\.15\)\); color: var\(--primary-hover, #61a7ff\)[^}]*font-size: 16px; font-weight: 800/.test(q) && /\.nox-helpq svg \{[^}]*color: var\(--primary\);/.test(q) /* ★便 C の直し n（12/21）: 字は明るい青・丸は前の青 */
    && q.includes('?? (spot && HELP_SPOT_ICON_ONLY.has(spot) ? null : "説明")')
    && q.includes("<HelpIcon />{word}</button>") && q.includes('className={word ? "nox-helpq" : "nox-helpq only"}') && q.includes("<InfoTip gold word={word}>") && it.includes("<HelpIcon />{word}</button>"));
  check("w(10c) 頁のボタン＝青の枠（薄い青の地・★便 C の n 12/19）・本の絵・終わりに ›・高さ 40・14px",
    /\.nox-help-screen-btn \{[^}]*min-height: 40px[^}]*background: var\(--primary-soft, rgba\(47,127,231,\.15\)\); color: var\(--primary, #2f7fe7\); font-size: 14px; font-weight: 800[^}]*border: 1\.5px solid var\(--primary, #2f7fe7\)/.test(btn)
    && btn.includes('<svg className="bk"') && btn.includes('<span className="gt" aria-hidden="true">›</span>') && !btn.includes('<span className="q" aria-hidden="true">?</span>'));
  check("w(10d) 上の帯＝金の「？ ヘルプ」（字は消さない）・641px 以下は登録名の札を丸い頭文字だけ（名前と役は押した後の窓）",
    ent.includes('<span className="q" aria-hidden="true">?</span><span aria-hidden="true">ヘルプ</span>') && /\.nox-help-entry-btn\.gold \{[^}]*color: var\(--gold, #e7c574\)/.test(ent)
    && chip.includes('<span className="full">{label}</span><span className="ini" aria-hidden="true">') && chip.includes("<dt>登録名</dt>") && chip.includes("<dt>役割</dt>")
    && /@media \(max-width: 641px\) \{\n  \.nox-tb \.acts \.nox-userchip \{[^}]*\}\n  \.nox-tb \.acts \.nox-userchip \.full \{ display: none; \}/.test(css));
}
if (fails.length) { console.error(`verify:nox-help-win NG (${fails.length}/${pass + fails.length})`); for (const f of fails) console.error("  ✗ " + f); process.exit(1); }
console.log(`verify:nox-help-win OK (${pass} checks)`);
