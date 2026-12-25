/*
 * verify:nox-demo-guard — 夜間便 N7-1（裁定273-6／277・2026-09-18）公開デモの柵（lib/nox/demo/guard.ts）の許可列挙型 pin（裁定260・DB 不触）。
 *   npm run verify:nox-demo-guard（env 不要）。f0 64 段目。
 *
 *  分類表（0149_pre u7 の表＝273-6 の仮分類を正）: app/api の全 route.ts は次の 3 群のどれかに入っていなければ赤。
 *   A) DENY_GUARDED … デモ org を 403 で拒否（route か、その route が使う共通ガードに assertNotDemo／demoGuardErr がある）
 *   B) DENY_NO_SESSION … 拒否だがユーザーセッションが無い（外部署名・cron・プリンタの store_token）＝差し込みなし。
 *        print/poll・print/result は print/jobs（A）で上流を止める。stripe/webhook は demo org に Stripe イベントが来ない。cron は全 org 対象。
 *   C) ALLOW … デモ内で完結する（給与・入金・前借り・送り・ノルマ・店設定・デモ入場／リセット）
 *  (1) 全 route が A∪B∪C に入る（未分類 0）・(2) A の各 route は柵を通る（逐語 grep）・(3) guard.ts の文言と 403・(4) 表の重複 0
 *  逆テスト 1 本（手動・1 回）: app/api/billing/_owner.ts の assertNotDemo 行を消す→dg(2-*) 赤・戻して緑。
 *  (5) ★夜間便 N5（裁定293-7・2026-09-24）: /demo の入場前に規約 5 項＋「同意する」チェック・未同意は入場ボタン disabled・route／noindex は不変
 *  逆テスト 2 本目（手動・1 回）: demo-terms.tsx の disabled={!agreed} を外す→dg(5-2) 赤・戻して緑。
 */
import fs from "node:fs";
import path from "node:path";
import { DEMO_SESSION_MS, demoSessionExpired, demoUntilCookieOptions, demoUntilValue, isDemoAuthUserId, isDemoSessionExemptPath } from "../lib/nox/demo/session";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

// A) route → 柵を含むファイル（route 自身か共通ガード）
const DENY_GUARDED: Record<string, string> = {
  "billing/checkout": "app/api/billing/_owner.ts",
  "billing/interval": "app/api/billing/_owner.ts",
  "billing/portal": "app/api/billing/_owner.ts",
  "billing/switch-to-card": "app/api/billing/_owner.ts",
  "billing/switch-to-card/return": "app/api/billing/_owner.ts",
  "cast/invite": "lib/nox/cast/route-guard.ts",
  "staff/create": "lib/nox/staff/route-guard.ts",
  "staff/update-email": "app/api/staff/update-email/route.ts",
  "cast/mynumber": "app/api/cast/mynumber/route.ts",
  "cast/mynumber/register": "app/api/cast/mynumber/register/route.ts", // ★0201f: 登録（サーバーで暗号化）＝デモは 403
  "cast/mynumber/last4": "app/api/cast/mynumber/last4/route.ts", // ★0201f: 末尾 4 桁（サーバーで復号）＝デモは 403
  "kiosk/provision": "app/api/kiosk/provision/route.ts",
  "print/jobs": "app/api/print/jobs/route.ts",
  "staff/invite": "app/api/staff/invite/route.ts", // ★便 ON-3（0176 ★2 I-1）: 登録→招待＝staff/create と同じ柵（裁定273-6）
  "staff/invite/reissue": "app/api/staff/invite/reissue/route.ts", // ★0211（2026-11-25 D1）: 招待の出し直し・メールの送り直し＝staff/invite と同じ柵
  "me/password": "app/api/me/password/route.ts", // ★0211 の便（D1）: 本人のパスワードの変更＝デモの auth とデモ org は 403（共用のパスワードを変えさせない）
  "staff/password-reissue": "app/api/staff/password-reissue/route.ts", // ★0215（旗の後ろ）: 店がメール無しのスタッフの初期パスワードを出し直す
  "line/secret": "app/api/line/secret/route.ts", // ★便 ON-3（0176 ★1 401）: Vault へ書く＝デモは 403
  "line/richmenu": "app/api/line/richmenu/route.ts", // ★2026-11-18 夜（相談役 ⑤）: LINE のリッチメニュー（外部へ書く）＝デモは 403
  "line/push": "app/api/line/push/route.ts", // ★便 ON-3: 外部送信＝デモ org は 204（送らない・台帳にも書かない）
  "line/notice": "app/api/line/notice/route.ts",
  "inquiry": "app/api/inquiry/route.ts", // ★0212（窓口の段 1・旗の後ろ）: 店から運営への問い合わせ＝運営へメール（外部送信）＝デモ org は 403（RPC も forbidden (demo)）
  "help/ask": "app/api/help/ask/route.ts", // ★0308（AI の質問箱・AIQ 版 1・12/9）: 外の AI へ問いを送る＝デモ org は断る（GET は demo の状態・POST は 403・RPC も forbidden (demo)）
  "auth/invite-accept": "app/api/auth/invite-accept/route.ts",
  "auth/retire": "app/api/auth/retire/route.ts", // ★0190 フラグ true 便（2026-10-30）: 退店の失効（ban／unban）＝owner／manager・デモ org は 403（demoGuardErr） // ★便 OB-2 ⑧（2026-10-29）: 招待で入ったオーナーのパスワード設定＝デモ auth／デモ org は 403・client は auth.updateUser を呼ばない // ★便 W-10 #21: お知らせの LINE＝デモ org は送らない（demo: true を返す・台帳にも書かない）
};
// B) セッション無し（差し込みなし）
const DENY_NO_SESSION = new Set<string>([
  "stripe/webhook", "cron/expire-trials", "cron/audit-purge" /* ★2026-11-13 夜（相談役■2 e）: 監査ログの 7 年の消去（CRON_SECRET） */, "cron/billing-reminders", "cron/billing-quantity" /* ★裁定475 承認（2026-11-10）: 店舗数と Stripe の数量の毎日の突き合わせ */, "cron/demo-reset", "cron/shift-auto-confirm", "cron/shift-periods-close" /* ★便 ON-3（0176 ★5 (b)） */, "staff/invite/accept" /* ★便 ON-3: トークンが境目（sha256）・Auth を作る */, "line/session", "line/bind", "line/webhook/[storeId]" /* ★便 ON-3（0176 ★1 401）: id_token／署名が境目 */ /* ★0172（裁定380・便 P172）: Bearer CRON_SECRET のみ・セッション無し */, "print/poll/[store_token]", "print/result/[store_token]",
  "lp/inquiry" /* ★0245（#93・裁定515-1）: LP の相談のフォーム＝ログインなし（同じ host・回数の上限は DB）・デモのユーザーも訪問者と同じ扱い・運営へのメールは中身なし */,
]);
// C) 許可
const ALLOW = new Set<string>([
  "store/current" /* ★0203（■2-e）: 今見ている店の cookie だけ（DB に書かない・旗 false は 404・デモは 1 店＝切り替えを出さない） */,
  "payroll/adjustment/add", "payroll/adjustment/delete", "payroll/finalize", "payroll/mark-paid", "payroll/preview", "payroll/tax-overview",
  "payroll/reopen", "payroll/tax-report-csv",
  "payroll/first-half", "payroll/first-half/issue", // ★0291（束 F・裁定571 B-1）: 前半分の支払いの読みと発行＝guardPayroll（給与の確定の route と同じ C・関数 first_half_pay_issue_bulk は service_role だけ）
  "payment/record", "advance/issue", "advance/cancel", "transport/issue", "transport/cancel", "incentive/publish", "incentive/cancel",
  "advance/issue-bulk", "transport/issue-bulk", // ★mig0157（裁定302／304・2026-09-25）: 一括発行＝単発と同じ C（RPC が二重防御・デモ org も可）
  "mine/norm-progress", "store/okuri-mode", // ★便 M2-1（裁定326-3）: mine/norm-set は削除（set_cast_norm_self は 0160 で drop＝cast の自己設定は廃止）
  "demo/enter", "demo/reset",
  "kiosk/okuri-amount", // ★0236d の画面（2026-11-27）: 端末の送りの額を読むだけ（書込なし）
  "kiosk/punch-methods", // ★便 X13-G W-23: 端末の店の打刻設定を読むだけ（書込なし・デモ org も可）
  "attendance/sheet", // ★便 SH-UI-c C-2: 勤怠一覧（guardPayroll・読取のみ＝給与 preview と同じ・デモ org も可）
  "home/pending", // ★便 SH-UI-c2 C2-13: HOME の要承認とベル（利用者の client＝RLS・読取のみ・デモ org も可）
  "kiosk/photos", // ★便 M5 M-42（2026-10-30）: 端末のキャスト／操作担当の写真の署名 URL（読取だけ・admin が署名・デモ org も可）
  "punch/self", // ★0201（裁定474・2026-11-11）: 本人のスマホ打刻（本人の auth・IP はサーバー・punch_self_impl＝service_role・デモ org の中で完結）
  "punch/staff", // ★0367（スマホだけの便）: スタッフと店長の本人のスマホ打刻（punch/self と同じ＝本人の auth・IP はサーバー・staff_punch_self_impl／staff_break_self_impl＝service_role・デモ org の中で完結・旗の前は 409）
  "punch/wifi", // ★0201（裁定474）: 店の Wi-Fi の登録（本人の auth で store_wifi_add＝owner／自店 manager・店設定＝デモ org も可）
  "kiosk/person-touch", // ★0200（相談役 11/10）: 本人セッションの heartbeat（last_seen_at だけ・service_role の RPC が端末の fp を照合・デモ org も可）
  "kiosk/person-session", "kiosk/person-end", // ★便 E（2026-11-05・0196 用＝裁定448 B 方式）: PIN の本人セッション＝端末の uid を読んで kiosk_person_claim（service_role・束縛と役割は RPC）→ magiclink→verifyOtp・終了＝kiosk_person_end＋サインアウト（デモ org も可・MIG_0196_APPLIED=false の間は 409）
  "help/head", // ★ヘルプの入口（2 本目・12/10 夜便・下書き＝AIQ 版 1d の決め A と同じ）: /help の右上に出す物（login／back／none）を返すだけ（読むだけ・書かない・外を呼ばない・デモ org も可）
  "auth/ops-self", // ★0209 の便（2026-11-25 E3）: 本人が有効な運営者かの真偽だけ（読むだけ・パスワードを決める画面の文の分け）
  "kiosk/lock-notice", // ★0190 フラグ true 便 K-1（2026-10-30）: 端末アカウントの PIN ロックのお知らせ 1 行（kiosk_devices で端末を確かめる・notices に 1 行・デモ org も可＝06:05 の reset で消える）
]);

// D) 運営（★夜便 2026-11-20 N5・枝 night1120-ops-console）: 運営コンソールの道＝店の会社に属さない運営者だけ（requireOperatorApi＝getUser → ops_operators → aal2・旗 false は 404）。デモのユーザーは運営者の表に居ない＝404。
const OPS = new Set<string>(["ops/inquiries/[id]" /* ★0212（2026-11-25 17:05:45 適用）: 問い合わせの返事・状態・ポイント・取り消し・2 店目を足す（運営専用） */, "ops/operators", "ops/operators/[id]/invite", "ops/operators/[id]/active", "ops/operators/[id]/role", "ops/operators/[id]/mfa-reset", "ops/me/password" /* ★0209（起票155 の 2・2026-11-25）: 運営者の管理（管理者だけ・旗 MIG_0209_APPLIED の後ろ）と自分のパスワード */, "ops/orgs/[id]/support-ask" /* ★0207（2026-11-25）: サポート許可を頼む・取り下げ（運営専用） */, "ops/orgs/[id]/stores" /* ★0203（■2-a）: 店を追加（旗の後ろ） */, "ops/orgs", "ops/orgs/[id]/invite", "ops/orgs/[id]/agency", "ops/orgs/[id]/onboarding", "ops/orgs/[id]/tester" /* ★0311（束 OPSTESTER・12/9）: テスターの印を付ける／外す（運営の管理者だけ・旗 MIG_0311_APPLIED の後ろ） */, "ops/orgs/[id]/assist" /* ★枝 night1121-ops-v2（0202b 版 4 の画面・旗 MIG_0202B_APPLIED の後ろ） */]);

function walk(dir: string, out: string[]) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name === "route.ts") out.push(p.replace(/\\/g, "/"));
  }
}
const files: string[] = [];
walk("app/api", files);
const routes = files.map((f) => f.replace(/^app\/api\//, "").replace(/\/route\.ts$/, "")).sort();

// (1) 未分類 0
const unclassified = routes.filter((r) => !(r in DENY_GUARDED) && !DENY_NO_SESSION.has(r) && !ALLOW.has(r) && !OPS.has(r));
check(`dg(1-1) app/api の全 route が分類済み（走査 ${routes.length}・A ${Object.keys(DENY_GUARDED).length}／B ${DENY_NO_SESSION.size}／C ${ALLOW.size}／運営 ${OPS.size}）`, unclassified.length === 0, unclassified.join(", "));
// (4) 重複 0
const dup = [...Object.keys(DENY_GUARDED)].filter((r) => DENY_NO_SESSION.has(r) || ALLOW.has(r)).concat([...DENY_NO_SESSION].filter((r) => ALLOW.has(r)));
check("dg(4-1) 分類表に重複なし", dup.length === 0, dup.join(", "));
// (2-OPS) 運営の道＝requireOperatorApi を最初に通す・ops/ の下は全部この群（ほかの群に入れない）
for (const r of OPS) { const s2 = fs.existsSync(`app/api/${r}/route.ts`) ? fs.readFileSync(`app/api/${r}/route.ts`, "utf8") : ""; check(`dg(2-ops) ${r}: requireOperatorApi を最初に`, s2.includes('from "@/lib/nox/ops/require-operator"') && /const g = await requireOperatorApi\(\);\s*\n\s*if \(g\.res\) return g\.res;/.test(s2)); }
check("dg(2-ops2) ops/ の下の route は全部 運営の群", routes.filter((r) => r.startsWith("ops/")).every((r) => OPS.has(r)) && [...OPS].every((r) => !(r in DENY_GUARDED) && !DENY_NO_SESSION.has(r) && !ALLOW.has(r)));
// (2) A の柵
for (const [r, guardFile] of Object.entries(DENY_GUARDED)) {
  const routeFile = `app/api/${r}/route.ts`;
  if (!fs.existsSync(routeFile)) { check(`dg(2) ${r}: route が存在する`, false, routeFile); continue; }
  const g = fs.existsSync(guardFile) ? fs.readFileSync(guardFile, "utf8") : "";
  const hasGuard = /assertNotDemo\(|demoGuardErr\(/.test(g) && /from "@\/lib\/nox\/demo\/guard"/.test(g);
  const routeUsesHelper = guardFile === routeFile || new RegExp(`from "(@/|\\./|\\.\\./)[^"]*${path.basename(guardFile, ".ts")}"`).test(fs.readFileSync(routeFile, "utf8"));
  check(`dg(2) ${r}: 柵あり（${guardFile}）`, hasGuard && routeUsesHelper, hasGuard ? "route が共通ガードを import していない" : "assertNotDemo／demoGuardErr が無い");
}
// (3) guard.ts
const guard = fs.readFileSync("lib/nox/demo/guard.ts", "utf8");
check("dg(3-1) guard.ts: 文言「デモ環境ではこの操作はできません」・403・orgs.is_demo を admin で読む・読めなければ false（本番を止めない）", /DEMO_FORBIDDEN_MESSAGE = "デモ環境ではこの操作はできません"/.test(guard) && /status: 403/.test(guard) && /from\("orgs"\)\.select\("is_demo"\)/.test(guard) && /return false;/.test(guard));
check("dg(3-2) guard.ts はサーバ専用（admin client のみ・use client 指示なし）", !/"use client"/.test(guard) && /createAdminClient/.test(guard));

// (5) ★N5（裁定293-7）: 公開デモの規約
const demoPage = fs.readFileSync("app/demo/page.tsx", "utf8");
const demoTerms = fs.readFileSync("components/ui/demo-terms.tsx", "utf8");
const termsSrc = fs.readFileSync("lib/nox/demo/terms.ts", "utf8"); // ★裁定344: 規約 5 項の正本は lib（server の /lp も読む）・demo-terms.tsx は再 export
const termsN = (termsSrc.match(/^  "[^"]+",$/gm) || []).length;
check("dg(5-1) /demo: 規約 5 項（実在人物の個人情報／本番利用禁止／リセット／給与等へ利用しない／不正利用禁止＝lib/nox/demo/terms.ts）と「同意する」チェック", termsN === 5 && /実在の人物の個人情報/.test(termsSrc) && /本番の店舗運営には利用しません/.test(termsSrc) && /初期化されます/.test(termsSrc) && /実際の給与・報酬・税務に利用しません/.test(termsSrc) && /不正利用/.test(termsSrc) && demoTerms.includes('import { DEMO_TERMS } from "@/lib/nox/demo/terms";') && /type="checkbox" checked=\{agreed\}/.test(demoTerms) && /上記に同意する/.test(demoTerms), `terms=${termsN}`);
check("dg(5-2) /demo: 未同意は入場ボタン disabled（aria-disabled・onSubmit も止める）・page は DemoEntry を通す・form POST /api/demo/enter は不変", /disabled=\{!agreed\} aria-disabled=\{!agreed\}/.test(demoTerms) && /onSubmit=\{\(e\) => \{ if \(!agreed\) e\.preventDefault\(\); \}\}/.test(demoTerms) && /<DemoEntry biz=\{STORES\} roles=\{ROLES\} kiosk=\{KIOSK\} \/>/.test(demoPage) && /action="\/api\/demo\/enter"/.test(demoTerms) && !/action="\/api\/demo\/enter"/.test(demoPage));
check("dg(5-3) /demo: noindex 維持（robots index:false・follow:false）・資格情報／リンクを置かない（http は無い）", /robots: \{ index: false, follow: false, nocache: true \}/.test(demoPage) && !/https?:\/\//.test(demoPage) && !/https?:\/\//.test(demoTerms));

// (6) ★裁定328（便 D1-5）: デモ制限 5 種＝demo フラグで判定し本番 org には影響しない（柵の所在を列挙）
{
  const layout = fs.readFileSync("app/(manage)/layout.tsx", "utf8");
  const routes6 = files.map((f) => f.replace(/^app\/api\//, "").replace(/\/route\.ts$/, ""));
  const walk2 = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk2(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const clientSrc = walk2("app").concat(walk2("components")).map((f) => fs.readFileSync(f, "utf8"));
  check("dg(6-1) ①メール／パスワード変更: staff/update-email は柵 A・パスワード／メール変更の route は全部柵 A（運営者の ops/me/password は運営の群）・client は auth.updateUser を呼ばない", "staff/update-email" in DENY_GUARDED && routes6.filter((r) => /password|email/.test(r)).every((r) => r in DENY_GUARDED || (r === "ops/me/password" && OPS.has(r))) /* ★0211 の便（D1）: me/password・staff/password-reissue は柵 A ★0209（起票155 の 2）: 運営者の自分のパスワード＝運営の群 */ && !clientSrc.some((s) => /auth\.updateUser\(/.test(s)));
  check("dg(6-2) ②org 削除・Auth 系（招待・スタッフ作成・キオスク発行）: org 削除 route なし・cast/invite／staff/create／kiosk/provision は柵 A", !routes6.some((r) => /org.*delete|delete.*org/.test(r)) && ["cast/invite", "staff/create", "kiosk/provision"].every((r) => r in DENY_GUARDED));
  const enter = fs.readFileSync("app/api/demo/enter/route.ts", "utf8");
  check("dg(6-3) ③外部送信（LINE／メール／Stripe）: メール送信の route なし・LINE は push／secret が柵 A（デモ 403／204）・session／bind／webhook はセッション無し（B）・billing 4 本は柵 A・stripe/webhook は B・demo/enter の magiclink は送信しない", !routes6.some((r) => /mail/.test(r) && r !== "staff/update-email") && ["line/push", "line/secret"].every((r) => r in DENY_GUARDED) && ["line/session", "line/bind", "line/webhook/[storeId]"].every((r) => DENY_NO_SESSION.has(r)) && /const demo = await demoGuardErr\(orgId as string\); if \(demo\) return new NextResponse\(null, \{ status: 204 \}\)/.test(fs.readFileSync("app/api/line/push/route.ts", "utf8")) && /if \(p\.isDemo\) return/.test(fs.readFileSync("lib/nox/line/server.ts", "utf8")) && ["billing/checkout", "billing/interval", "billing/portal", "billing/switch-to-card"].every((r) => r in DENY_GUARDED) && DENY_NO_SESSION.has("stripe/webhook") && !/sendEmail|inviteUserByEmail|signInWithOtp/.test(enter));
  check("dg(6-4) ④写真・印刷: storage policy の is_demo 句（0149 ★10）＋ client は useIsDemo で導線を隠す（photo-card／casts／staff）・print/jobs は柵 A", "print/jobs" in DENY_GUARDED && ["app/mine/photo-card.tsx", "app/(manage)/casts/casts-board.tsx", "app/(manage)/staff/staff-board.tsx"].every((f) => /useIsDemo\(\)/.test(fs.readFileSync(f, "utf8"))));
  check("dg(6-5) ⑤判定は demo フラグ（orgs.is_demo）だけ・本番 org には効かない: guard は読めなければ false・layout は is_demo で帯と「ご契約」を切替・/setup へ飛ばさない", /return data\?\.is_demo === true;/.test(guard) && layout.includes("{isDemo && <DemoBanner />}") && layout.includes('isOwnerRaw && !isDemo ? [{ href: "/billing"') && layout.includes('const isOwnerRaw = rules0175On() ? roleRaw === "owner" : role === "owner";') /* ★追補 3 R-8（裁定425 候補）: 「ご契約」はオーナー本人だけ＝フラグ false は role === "owner" と同値 */ && layout.includes("setupGateRedirectOf({ role, isDemo, needsSetup, pathname: pathnameSU })")); /* ★便 SU（M-37）: 関所は純関数＝isDemo なら null（デモは /setup へ飛ばさない） */
  const demoPage2 = fs.readFileSync("app/demo/page.tsx", "utf8");
  check("dg(6-6) ★/demo は seed の DEMO_STORES（6）× DEMO_ROLES（4）＋ 端末（kiosk）・入場 route は store/role を検査（demo-payload suite dp(4-1) と対）", demoPage2.includes("demoStoresShownOf(DEMO_STORES, parseDemoUsers(process.env.DEMO_USERS)).map(") /* ★2026-11-18 夜（相談役 ④）: env に鍵のある店だけ */ && demoPage2.includes("DEMO_ROLES.map(") && demoPage2.includes("kiosk={KIOSK}"));
}

// (7) ★裁定328 追補4（便 D2-b・2026-10-08）: デモのセッション 24 時間＝cookie nox_demo_until（入場 route）＋ middleware の期限判定（本番ユーザーは通らない）
{
  const ses = fs.readFileSync("lib/nox/demo/session.ts", "utf8");
  const enter = fs.readFileSync("app/api/demo/enter/route.ts", "utf8");
  const mw = fs.readFileSync("lib/supabase/middleware.ts", "utf8");
  const demoPage3 = fs.readFileSync("app/demo/page.tsx", "utf8");
  // 純関数の挙動＝session.ts を require せずに読む（suite は env 不要・tsx なので import 可）
  const now = Date.UTC(2026, 9, 8, 3, 0, 0);
  const ENV = JSON.stringify({ "muse:owner": "11111111-1111-4111-8111-111111111111", "muse:kiosk": "22222222-2222-4222-8222-222222222222" });
  check("dg(7-1) session.ts: 24h 定数・cookie 名 nox_demo_until・期限内は通過（now+1h＝false）・期限切れ／欠落／壊れた値／24h 超の値は遮断（true）", /DEMO_SESSION_MS = 24 \* 60 \* 60 \* 1000/.test(ses) && /DEMO_UNTIL_COOKIE = "nox_demo_until"/.test(ses)
    && demoSessionExpired(String(now + 3_600_000), now) === false && demoSessionExpired(String(now - 1), now) === true && demoSessionExpired(undefined, now) === true && demoSessionExpired("abc", now) === true && demoSessionExpired(String(now + DEMO_SESSION_MS + 1), now) === true
    && demoSessionExpired(demoUntilValue(now), now) === false && demoSessionExpired(demoUntilValue(now), now + DEMO_SESSION_MS) === true);
  check("dg(7-2) 非デモユーザーは非影響: DEMO_USERS に無い id・env 無し・壊れた env は isDemoAuthUserId=false（本番ユーザーが middleware の分岐に入らない）・デモの id は true（大文字小文字を問わない）",
    isDemoAuthUserId(ENV, "33333333-3333-4333-8333-333333333333") === false && isDemoAuthUserId(undefined, "11111111-1111-4111-8111-111111111111") === false && isDemoAuthUserId("{bad", "11111111-1111-4111-8111-111111111111") === false && isDemoAuthUserId(ENV, null) === false
    && isDemoAuthUserId(ENV, "11111111-1111-4111-8111-111111111111") === true && isDemoAuthUserId(ENV, "22222222-2222-4222-8222-222222222222".toUpperCase()) === true
    && isDemoSessionExemptPath("/demo") && isDemoSessionExemptPath("/api/demo/enter") && !isDemoSessionExemptPath("/dashboard") && !isDemoSessionExemptPath("/mine"));
  check("dg(7-3) 入場 route が cookie を置く（httpOnly・Secure は https のとき・SameSite=Lax・path=/・maxAge 86400＝24h）・middleware はデモユーザーかつ期限切れで signOut → /demo?expired=1・入口と /api/demo は除外・/demo に 24 時間の文言",
    enter.includes("res.cookies.set(DEMO_UNTIL_COOKIE, demoUntilValue(Date.now()), demoUntilCookieOptions(") && /httpOnly: true, secure, sameSite: "lax", path: "\/", maxAge: Math\.floor\(DEMO_SESSION_MS \/ 1000\)/.test(ses) && demoUntilCookieOptions(true).maxAge === 86400 && demoUntilCookieOptions(false).secure === false
    && mw.includes("isDemoAuthUserId(process.env.DEMO_USERS, user.id) && demoSessionExpired(request.cookies.get(DEMO_UNTIL_COOKIE)?.value, Date.now())") && mw.includes("await supabase.auth.signOut();") && mw.includes('url.search = "?expired=1";') && mw.includes("!isDemoSessionExemptPath(path)")
    && mw.includes('redirect.cookies.set(DEMO_UNTIL_COOKIE, "", { path: "/", maxAge: 0 });') && demoPage3.includes("DEMO_SESSION_JA") && demoPage3.includes("<DemoExpiredNote />") && /DEMO_SESSION_JA = "お試しは 24 時間で終了します。再度入場できます。"/.test(ses));
}

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-demo-guard OK (${pass} checks・route ${routes.length})`);
