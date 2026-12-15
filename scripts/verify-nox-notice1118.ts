/*
 * verify:nox-notice1118 — 実機の通しで出た見せ方の直し（2026-11-18 夜・相談役 ⑥ C-1／C-5／C-6）。DB 不触・env 不要。
 *  n(1) お知らせ：ホームの「未確認・未回答」は赤い枠と赤い文字でいちばん上・ナビは赤い丸の件数（0 は出さない）。
 *  n(2) 出欠つきは「確認しました」を出さない（参加／不参加で確認済み＝notice_rsvp が acked_at を付ける）・出欠なしは今までどおり。
 *  n(3) 並び＝件名 → 日時・場所（太字）→ 本文 → 参加／不参加（キャスト・店の一覧・掲載確認・LINE プレビューと LINE の本文）・出欠の無い LINE の本文は今までと 1 文字も同じ。
 *  n(4) 「出欠を取る」を ON にしたら定型文の空の「日時：」「場所：」を外す（「議題：」は残す）・掲載期限は「11/19（木）」の書き方。
 *  n(5) 報酬率の段：「下げる額」に「金額には効きません」の注記（計算は downAmount を使わない）。
 *  n(6) ホームの時給はカードの中・2 つの見込みの違いを 1 行ずつ・キャストの「アカウント」のタブは見出しの列を固定して左寄せ（ログインと LINE は別の行）。
 */
import fs from "node:fs";
import { noticeHomePendingTextOf, noticeUntilLabelOf, rsvpTemplateBodyOf } from "../lib/nox/notices/response";
import { NOTICE_LINE_RSVP_TAIL, noticeLineTextOf } from "../lib/nox/line/notice-line";
import { PAY_RATE_DOWN_NOTE, PAY_RATE_NOT_APPLIED_NOTE, payRateRowDownSetOf } from "../lib/nox/comp/pay-rate-tiers";
import { MINE_NEXT_WAGE_NOTE, MINE_WAGE_FORECAST_NOTE } from "../lib/nox/cast/current-wage";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");

const home = src("app/mine/page.tsx"), lay = src("app/mine/layout.tsx"), nav = src("components/ui/nav.tsx"), css = src("app/globals.css");
const iTop = home.indexOf('<div className="nox-printpage nox-minewrap nox-mv1 nox-mv1-m">'), iPend = home.indexOf("data-mine-notice-pending={noticePending}"), iPunch = home.indexOf("data-mine-punch-off=");
check("n(1-1) ホーム：未確認・未回答は赤い枠と赤い文字・いちばん上（打刻の上）", iTop > 0 && iPend > iTop && iPend < iPunch && home.includes('color: "var(--bad)", border: "2px solid var(--bad)" }} data-mine-notice-pending={noticePending}>{noticeHomePendingTextOf(noticePending)}') && noticeHomePendingTextOf(3) === "お知らせ：未確認・未回答 3 件");
check("n(1-2) ナビ：お知らせは赤い丸の件数（badge・0 は出さない）", lay.includes('{ href: "/mine/notices", label: "お知らせ", badge: unread }') && (nav.match(/\{it\.badge \? <span className="nox-tab-badge num"/g) ?? []).length === 2 && css.includes(".nox-tab-badge {") && !lay.includes("noticeNavLabelOf("));
const nr = src("components/nox/notice-respond.tsx");
check("n(2-1) 出欠つきは「確認しました」を出さず、答えたら「確認済み」・出欠なしは今までどおり", nr.includes("{n.rsvp ? (/* ★2026-11-18 夜（相談役 ⑥ C-1）") && nr.includes('local?.rsvp ? <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ok)" }} data-notice-acked="1">{NOTICE_ACKED}</span> : null') && nr.includes('onClick={() => void call("notice_ack")} data-notice-ack="1"'));
const mn = src("app/mine/notices/page.tsx"), nb = src("app/(manage)/notices/notices-board.tsx");
const order = (s: string, a: string, b: string, c: string) => { const x = s.indexOf(a), y = s.indexOf(b, x), z = s.indexOf(c, y); return x > 0 && y > x && z > y; };
check("n(3-1) キャストのお知らせ：日時・場所（NoticeRsvpInfo）→ 本文 → 掲載期限 → 参加／不参加（hideInfo）", order(mn, "{mig0201iOn() && <NoticeRsvpInfo n={n} />}", "{n.body as string}", "nowMs={nowMs} hideInfo />"));
check("n(3-2) 店の一覧：日時・場所 → 本文 → 掲載期限 → 参加／不参加・作る側の集計の重複の行は外す", order(nb, "{mig0201iOn() && <NoticeRsvpInfo n={n} />}", '<p className="nox-nbody">{n.body}</p>', "onDone={load} hideInfo />") && !nb.includes('{n.rsvp && <div className="num" style={{ color: "var(--ink)" }}>{rsvpLinesOf(n).join("・")}</div>}'));
check("n(3-3) 掲載確認：件名 → 日時・場所 → 本文 の見本・LINE プレビュー：件名 → 日時・場所 → 本文 → 案内", nb.includes('data-notice-confirm-preview="1"') && order(nb, "<b>【{storeName || \"お店\"}】{fTitle.trim() || \"お知らせの件名\"}</b>", "data-notice-preview-rsvp=\"1\"", "{NOTICE_LINE_RSVP_TAIL}"));
const lt0 = noticeLineTextOf({ storeName: "CLUB ACE", title: "ミーティング", body: "本文" });
const lt1 = noticeLineTextOf({ storeName: "CLUB ACE", title: "ミーティング", body: "本文", rsvpLines: ["日時 11/20（金）19:00", "場所 店"] });
check("n(3-4) LINE の本文：出欠なしは今までどおり・出欠つきは件名 → 日時・場所 → 本文 → 案内", lt0 === "【CLUB ACE】ミーティング\n\n本文" && lt1 === `【CLUB ACE】ミーティング\n\n日時 11/20（金）19:00\n場所 店\n\n本文\n\n${NOTICE_LINE_RSVP_TAIL}` && src("app/api/line/notice/route.ts").includes("rsvpLines: rsvpLinesOf(n as unknown as NoticeRsvpCols)"));
check("n(4-1) 定型文：空の「日時：」「場所：」を外す（値を入れた行と「議題：」は残す）・ON にしたときとテンプレートを選んだときに効く", rsvpTemplateBodyOf("全体ミーティングを行います。\n日時：\n場所：\n議題：\n遅れないように") === "全体ミーティングを行います。\n議題：\n遅れないように" && rsvpTemplateBodyOf("日時：11/20\n場所： ") === "日時：11/20" && nb.includes("if (e.target.checked) setFBody((v) => rsvpTemplateBodyOf(v));") && nb.includes("setFBody(fRsvp ? rsvpTemplateBodyOf(tpl.body) : tpl.body)"));
check("n(4-2) 掲載期限＝「11/19（木）」の書き方（キャスト・店の一覧）", noticeUntilLabelOf("2026-11-19") === "掲載期限 11/19（木）" && mn.includes("{noticeUntilLabelOf(n.until as string)}") && nb.includes("{noticeUntilLabelOf(n.until)}"));
const ed = src("app/(manage)/master/cast-comp/plan/pay-rate-tiers-editor.tsx"), cn = src("lib/nox/rules-0175/canon.ts");
check("n(5-1) 下げる額の注記（説明の段落と入れた段）・計算は downAmount を使わない", PAY_RATE_DOWN_NOTE.startsWith("下げる額は金額には効きません") && ed.includes("{PAY_RATE_DOWN_NOTE}。") && ed.includes("{payRateRowDownSetOf(r) && <span") && payRateRowDownSetOf({ at: "", up: "", down: "500", back: "", pay: "" } as never) && !payRateRowDownSetOf({ at: "", up: "", down: " ", back: "", pay: "" } as never) && (cn.match(/downAmount/g) ?? []).length === 2);
// ★263（Agoora 2026-11-29 の決め 8）: 報酬率の段の「適用」の入口は今は作らない＝文を実際に合わせる（段の画面そのものは残す）
{
  const sw = src("app/(manage)/setup/setup-wizard.tsx");
  const uses = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? uses(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) && /slide_decision_(propose|decide)/.test(src(`${dir}/${e.name}`)) ? [`${dir}/${e.name}`] : []);
  check("n(5-2) 263 段の画面：「店が「適用」すると金額に効きます」と言わない・今は金額に効かない事と「適用」の画面がまだ無い事を言う・段を作る欄と保存は残す",
    PAY_RATE_NOT_APPLIED_NOTE === "今は段の UP・査定・バック率・総報酬の率は金額に効きません（店が「適用」する画面は、まだありません）" /* ★#263 の言い過ぎの直し（2026-12-01・束 H-2） */ && !ed.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").includes("すると金額に効きます") && ed.includes('続いたときだけ成立します。ただし、<b data-pay-rate-not-applied="1">{PAY_RATE_NOT_APPLIED_NOTE}</b>。')
    && ed.includes('data-pay-rate-save="1">報酬率の段を保存</button>') && ed.includes('data-pay-rate-add="1">段を足す</button>'));
  check("n(5-3) 263 初期設定：報酬率スライドのときは「提案として出て店が適用／除外します」と言わず、段の画面と同じ文を出す（売上・ポイントのスライドの文は今のまま）",
    sw.includes('? <p style={note} data-setup-rate-not-applied="1">判定は「期」ごと。{PAY_RATE_NOT_APPLIED_NOTE}。</p>') && sw.includes(': <p style={note} data-setup-slide-auto="1">判定は「期」ごと。前の期の実績で、次の期の時給が自動で決まります（給与の画面で店が適用を選ぶ操作はありません）。</p>') && !sw.includes('判定は「期」ごと。段の変更は自動では確定せず、給与の「要対応」に提案として出て店が適用／除外します。') /* ★263-3: 売上・ポイントのスライドの文も実際の動きに（張り替え） */ && sw.includes('{p.slide === "rate"\n              ? <p style={note} data-setup-rate-not-applied="1">'));
  check("n(5-4) 263 文の前提＝「適用」の入口（slide_decision_propose／slide_decision_decide を呼ぶ画面）は app・components・lib に 1 つも無い（入口を作ったら、この検査と 2 つの文を一緒に直す）", [...uses("app"), ...uses("components"), ...uses("lib")].length === 0, [...uses("app"), ...uses("components"), ...uses("lib")]);
}
check("n(6-1) ホームの時給：カード（h3 時給）の中・2 つの見込みの違いの 1 行", home.includes('<section className="nox-panel" data-mine-wage-card="1">') && !home.includes("{MINE_WAGE_FORECAST_NOTE}") && !home.includes("{MINE_NEXT_WAGE_NOTE}") && home.includes('<h3>時給<HelpQ spot="mine.wage" /></h3>') /* ★字の便 3（相談役 12/15） */ && MINE_WAGE_FORECAST_NOTE.includes("この期") && MINE_NEXT_WAGE_NOTE.includes("次の期"));
const cb = src("app/(manage)/casts/casts-board.tsx");
check("n(6-2) アカウントのタブ：見出しの列を固定・左寄せ・ログインと LINE は別の行・狭い画面は 1 列", cb.includes('<div className="nox-acct" data-cast-account-rows="1">') && css.includes(".nox-acct .nox-frow { display: grid; grid-template-columns: 150px minmax(0, 1fr);") /* ★門 6（467）: 見出しの列 112→150px（「ログイン（マイページ）」が 143px）＝small_1211 */ && css.includes("@media (max-width: 480px) { .nox-acct .nox-frow { grid-template-columns: minmax(0, 1fr); } }") && cb.indexOf('<span className="k">LINE 連携</span>') > cb.indexOf('<span className="k">ログイン（マイページ）</span>') && cb.slice(cb.indexOf('<span className="k">ログイン（マイページ）</span>'), cb.indexOf('<span className="k">LINE 連携</span>')).includes('<div className="nox-frow">'));

check("n(6-3) 明細のスライドの行：見出しの側を縮められる（min-width 0）・金額の側は折り返さず間を空ける（「（内数）」に重ならない）", css.includes(".nox-bd-row > span:first-child { min-width: 0; flex: 1 1 auto; }") && css.includes(".nox-bd-row > span:last-child { flex: 0 0 auto; margin-left: 8px; white-space: nowrap; }"));
if (fails.length) { console.error(`✗ verify:nox-notice1118 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-notice1118 OK (${pass} checks)`);
