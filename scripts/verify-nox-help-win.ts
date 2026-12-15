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
import { HELP_PICK_FALLBACK, HELP_PICK_MAX, helpScreenPicksOf, helpScreenQaMapOf } from "../lib/nox/help/entry";
import { helpQaAnswerParseOf, helpSamePathOf } from "../lib/nox/help/qa";
import { HELP_WIN_START, HELP_EVENT_STEPS, helpWinFootOf, helpWinFootEventOf, helpEventScreenOf, helpPickLineOf, helpWinNextOf, helpWinStepOf, helpWinTitleOf, type HelpWinAct, type HelpWinState } from "../lib/nox/help/screen-win";
import { helpScreenBtnLabelOf, helpScreenNameOf } from "../lib/nox/help/screen-name";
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
  check("w(1e) 段の見出し", helpWinTitleOf("list", "シフト") === "シフトで分からない時" && helpWinTitleOf("answer", "シフト") === "質問の答え" && helpWinTitleOf("answer", "シフト", "人が足りない日がある") === "人が足りない日がある" && helpWinTitleOf("list", "シフト", "x") === "シフトで分からない時" && helpWinTitleOf("inquiry", "シフト") === "問い合わせる" && helpWinTitleOf("done", "シフト") === "解決しました");
}
// w(2)
{
  const m = helpScreenQaMapOf({ 画面: [
    { 画面: "/register", 問: ["NX-0001"], 選ぶ: [{ 字: "会計できない", 問: "NX-0001" }, { 字: "会計できない", 問: "NX-0001" }, { 字: "x".repeat(31), 問: "NX-0002" }, { 字: "番号が違う", 問: "0003" }, { 字: "  ", 問: "NX-0004" }, ...[5, 6, 7, 8, 9, 10].map((n) => ({ 字: "問 " + n, 問: "NX-000" + n.toString().slice(-1) + (n === 10 ? "" : "") }))] },
    { 画面: "/shift", 問: ["NX-0011"] },
  ] });
  const r = helpScreenPicksOf(m, "/register");
  check("w(2) 選ぶ＝字 30 字まで・NX の形・だぶりは 1 つ・5 まで", r.length === HELP_PICK_MAX && r[0].字 === "会計できない" && r.every((x) => /^NX-\d{4}$/.test(x.問) && x.字.length <= 30) && new Set(r.map((x) => x.問)).size === r.length, r);
  check("w(2b) 表に「選ぶ」が無い /shift は仮の 5 つ（選ぶ 5 つの字 5 節）", JSON.stringify(helpScreenPicksOf(m, "/shift")) === JSON.stringify(HELP_PICK_FALLBACK["/shift"]) && HELP_PICK_FALLBACK["/shift"].map((x) => x.問).join() === "NX-0636,NX-0635,NX-0234,NX-0248,NX-0236");
  check("w(2c) /shift?tab=… でも /shift の 5 つ・無い画面と null は []", helpScreenPicksOf(m, "/shift?tab=roster").length === 5 && helpScreenPicksOf(m, "/customers").length === 0 && helpScreenPicksOf(null, "/register").length === 0 && helpScreenPicksOf(m, null).length === 0);
  const m2 = helpScreenQaMapOf({ 画面: [{ 画面: "/shift", 問: [], 選ぶ: [{ 字: "表の字", 問: "NX-0999" }] }] });
  check("w(2d) 表に「選ぶ」があれば表が勝つ（仮は読まない）・問が空でも行は残る", helpScreenPicksOf(m2, "/shift").map((x) => x.問).join() === "NX-0999");
  check("w(2e) 仮の字は「キャスト」「スタッフ」で書く（黒服・子を使わない）", HELP_PICK_FALLBACK["/shift"].every((x) => !/黒服|子(が|を|の)/.test(x.字)));
}
// w(3)
{
  const pk = helpPickLineOf({ 字: "人が足りない日がある", 問: "NX-0234" });
  const auto = helpInquiryAutoOf({ role: "manager", from: "/shift", x: { 番号: "NX-0234" }, pick: pk });
  check("w(3) 添え行に「選んだ困りごと：…（NX-…）」", pk === "選んだ困りごと：人が足りない日がある（NX-0234）" && auto.includes(pk) && auto.includes("関係する質問：NX-0234"));
  check("w(3b) list から直は「なし」・窓の外（pick なし）は行を足さない", helpPickLineOf(null) === "選んだ困りごと：なし" && !helpInquiryAutoOf({ role: "owner", from: "/shift", x: null }).includes("選んだ困りごと"));
}
// w(4)
check("w(4) 画面の名前とボタンの字", helpScreenNameOf("/shift")?.menu === "シフト" && helpScreenBtnLabelOf("シフト") === "シフトで分からない時はこちら" && helpScreenNameOf("/payroll?tab=attendance&who=staff")?.full === "給与 › 勤怠（スタッフ）"
  && helpScreenNameOf("/login") === null && helpScreenNameOf("/kiosk") === null && helpScreenNameOf(null) === null);
// w(5)
{
  const btn = src("components/nox/help/help-screen-btn.tsx");
  check("w(5) 入口は窓を開く button（a でない・target なし）・店の端末では出さない", /<button type="button" className="nox-help-screen-btn"/.test(btn) && !/<a |target=|HELP_NEWTAB_PROPS/.test(btn) && btn.includes("kioskNow(ref.current)") && btn.includes("<HelpScreenWin"));
  const ph = src("components/ui/page-head.tsx");
  const withBtn = ["app/(manage)/shift/shift-board.tsx"];
  const all = (function walk(d: string): string[] { return fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx$/.test(e.name) ? [`${d}/${e.name}`] : []); })("app");
  const users = all.filter((f) => /<PageHead[^>]*\bhelpBtn\b/.test(src(f)));
  check("w(5b) 段 1 はシフトだけ（PageHead の既定は false・helpBtn を渡すのは shift-board だけ）", ph.includes("helpBtn = false") && JSON.stringify(users) === JSON.stringify(withBtn), users);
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
check("w(7) 760 以下は下からのシート（高さ 90vh・上の角だけ丸い）", /@media \(max-width: 760px\)[\s\S]*\.nox-help-win \{[^}]*height: 90vh[^}]*border-radius: 16px 16px 0 0/.test(src("components/nox/help/help-win.tsx")));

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
if (fails.length) { console.error(`verify:nox-help-win NG (${fails.length}/${pass + fails.length})`); for (const f of fails) console.error("  ✗ " + f); process.exit(1); }
console.log(`verify:nox-help-win OK (${pass} checks)`);
