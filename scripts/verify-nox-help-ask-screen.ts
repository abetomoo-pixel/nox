/*
 * verify:nox-help-ask-screen — AI の質問箱の画面（AIQ・相談役 12/10 18:15 の夜便・下書きの CC・DB 不触・env 不要・外の AI を呼ばない）。package.json の chain には入れていない。
 *   a(1) 注意の 2 か所は Agoora 12/9 OK の字のまま・描く所は NoteParts（入力の注意は名指しの切れ目 1 つ）
 *   a(2) 上限は 1 店ごとに月 100 問（決め Agoora 12/10）・出す数は「この店の今月の残り」だけ（1 人 1 日・1 店 1 日の数の字を持たない）
 *   a(3) 100 問に届いた時の字＝翌月の 1 日に戻る事（12 月→1 月 1 日・読めない日付は「翌月の 1 日」）・記事へ戻す字
 *   a(4) 返りの形（仮）の確かめ＝壊れた返りは null（画面は出さない・「今は使えません」）・DB の理由の名→画面の柵（仮）
 *   a(5) 字の中に料金の額・AI の会社の名前・送った字の保持の日数を書かない（決めが要る物）
 *   a(6) route が無い（404）・読めない時は何も出さない＝ヘルプ版 2 のままの見た目
 *   a(7) 「聞く」のボタンは中央・字は折り返さない・右寄せにしない
 *   a(8) /help の探す欄の下（askSlot）に 1 つ・記事のページには出さない
 */
import fs from "node:fs";
import {
  HELP_ASK_NOTICE_INPUT, HELP_ASK_NOTICE_ANSWER, HELP_ASK_NOTICE_INPUT_CUTS, HELP_ASK_STORE_MONTH,
  helpAskNextMonthJa, helpAskMonthLeftJa, helpAskMonthFullJa, helpAskLimitJa, helpAskStatusOf, helpAskAnswerOf, helpAskLimitOf, helpAskRoleOf,
} from "../lib/nox/help/ask-text";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");
const text = src("lib/nox/help/ask-text.ts");
const ui = src("components/nox/help/help-ask.tsx");

// a(1)
check("a(1) 注意の 2 か所は決めの字のまま", HELP_ASK_NOTICE_INPUT === "お客様やキャストの名前・電話番号・メールアドレスは入れないでください。" && HELP_ASK_NOTICE_ANSWER === "AI による答えです。間違うことがあります。元の記事で確かめてください。");
check("a(1b) 描く所は NoteParts・切れ目は名指しの 1 つ", ui.includes("<NoteParts text={HELP_ASK_NOTICE_INPUT} cuts={HELP_ASK_NOTICE_INPUT_CUTS} />") && ui.includes("<NoteParts text={HELP_ASK_NOTICE_ANSWER} />")
  && HELP_ASK_NOTICE_INPUT_CUTS.length === 1 && HELP_ASK_NOTICE_INPUT.startsWith(HELP_ASK_NOTICE_INPUT_CUTS[0]) && ui.includes('data-note-parts="1"'));

// a(2)
check("a(2) 1 店ごとに月 100 問", HELP_ASK_STORE_MONTH === 100 && helpAskMonthLeftJa(37) === "この店の今月の残り あと 37 問（月 100 問まで）" && helpAskMonthLeftJa(-3) === "この店の今月の残り あと 0 問（月 100 問まで）");
check("a(2b) 1 人 1 日・1 店 1 日の数の字を持たない", !/今日はあと|1 日 \$\{|PER_DAY|perDay|user_day|store_day/.test(text + ui));

// a(3)
check("a(3) 翌月の 1 日", helpAskNextMonthJa("2026-12-10") === "1 月 1 日" && helpAskNextMonthJa("2027-01-31") === "2 月 1 日" && helpAskNextMonthJa("x") === "翌月の 1 日" && helpAskNextMonthJa(null) === "翌月の 1 日");
check("a(3b) 100 問に届いた時の字", helpAskMonthFullJa("2026-12-10") === "この店は今月の 100 問を使い切りました。1 月 1 日に、また使えるようになります。記事から探してください。" && helpAskLimitJa("store_month", "2026-12-10") === helpAskMonthFullJa("2026-12-10"));
check("a(3c) 全体の止めは記事へ戻す字", helpAskLimitJa("global") === "今は使えません。記事から探してください。");

// a(4)
check("a(4) 状態の形", helpAskStatusOf({ kind: "ready", monthLeft: 37.9, monthMax: 100, today: "2026-12-10", role: "cast" })?.kind === "ready" && helpAskStatusOf({ kind: "ready", monthLeft: "x", monthMax: 100, role: "cast" }) === null
  && helpAskStatusOf({ kind: "limit", which: "user_day" }) === null && helpAskStatusOf(null) === null && helpAskStatusOf({ kind: "hidden" })?.kind === "hidden");
check("a(4b) 答えの形", helpAskAnswerOf({ kind: "answered", text: "a", articles: [{ id: 7, 問い: "延長" }, { id: "x" }], monthLeft: 5 })?.kind === "answered" && helpAskAnswerOf({ kind: "answered", monthLeft: 5 }) === null && helpAskAnswerOf({ kind: "zzz" }) === null);

check("a(4c) DB の理由→画面の柵（仮）：store_month・all_month→global・too_fast→rapid・1 日の柵は字が無い（null）", helpAskLimitOf("store_month") === "store_month" && helpAskLimitOf("all_month") === "global" && helpAskLimitOf("too_fast") === "rapid" && helpAskLimitOf("user_day") === null && helpAskLimitOf("store_day") === null && helpAskRoleOf("cast") === "cast" && helpAskRoleOf("x") === null);

// a(5)
const strs = (s: string) => (s.match(/"[^"\n]*"|`[^`\n]*`/g) ?? []).join("\n");
check("a(5) 料金の額・AI の会社の名前・保持の日数を書かない", !/[0-9０-９]\s*円|＄|\$\s*[0-9]|ドル|OpenAI|Anthropic|Claude|Gemini|GPT|Google|保持|保存します|日間|日で消/.test(strs(text) + strs(ui)));

// a(6)
check("a(6) 404・読めない時は何も出さない", ui.includes('if (!r.ok) { if (alive) setSt({ kind: "hidden" }); return; }') && ui.includes('catch { if (alive) setSt({ kind: "hidden" }); }') && ui.includes('if (!st || st.kind === "signed_out" || st.kind === "hidden") return null;'));

// a(7)
check("a(7) 聞くのボタンは中央・折り返さない", /\.nox-help-ask-go \{[^}]*align-items: center/.test(ui) && /\.nox-help-ask-go button \{[^}]*white-space: nowrap/.test(ui) && !/justify-content: flex-end|margin-left: auto|text-align: right/.test(ui.split("HELP_ASK_CSS")[1]?.split("`;")[0] ?? ""));

// a(8)
check("a(8) /help の askSlot に 1 つ・記事のページには無い", src("app/help/page.tsx").includes("askSlot={<HelpAsk />}") && !/HelpAsk/.test(src("app/help/[id]/page.tsx")));

if (fails.length) { console.error(`✗ verify:nox-help-ask-screen 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help-ask-screen OK (${pass} checks)`);
