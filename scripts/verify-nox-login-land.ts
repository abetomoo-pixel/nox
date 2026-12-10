/*
 * verify:nox-login-land — 2026-11-22（相談役 14:10 の 1・DB 変更 0）: ログインの直後の白い画面（初期設定が途中の店）。
 *  起きていたこと: ログインの画面と利用規約の同意の画面が、読み直さない移動（router.replace("/dashboard")＋refresh）で店側の画面へ入っていた。
 *    店側の殻（app/(manage)/layout.tsx）は初期設定が途中の店なら /setup へ戻す（setupGateRedirectOf）。読み直さない移動では次の /setup でも同じ殻を
 *    使い回すため、殻がまた /setup へ戻す＝くり返して白い画面（地 #fafafa だけ）で止まった（オーナー・店長・スタッフ。キャストは /mine で別の殻＝起きない）。
 *    メールのリンク（/auth/set-password）は前から読み直す移動（window.location.href）＝起きない。
 *  直し: 2 つの画面の移動を読み直す移動（window.location.replace）にした。
 *  (1) ログイン・同意の画面＝読み直す移動・読み直さない移動で店側の画面へ入る形が残っていない
 *  (2) 殻の外の画面（app の (manage) 以外と、そこが読み込む components）に、読み直さない移動で店側の画面へ入る箇所が無い（新しく足しても赤）
 *  (3) 殻は今も /setup へ戻す（戻しが無くなればこの検査の前提が変わる＝赤で知らせる）
 *  (4) 直す前の形（読み直さない移動）はこの検査で赤になる
 *  画面で通すのは docs/tmp/white_1122_pw.mjs（手元の dev・ログイン画面から入り、読み直さずに /setup が描かれること・下書きあり／なし）。
 *  (6) ★裁定559 の小さい直し（相談役 11/29 17:05・19:30 の 3）: 運営あてメールのリンク → ログイン → 6 桁 → 元のページ。戻り先は 5 種類のページだけ（opsNextOf）＝外へは飛ばない。
 *  使い方: npm run verify:nox-login-land（env 不要・DB 不触）
 */
import fs from "node:fs";
import path from "node:path";
import { OPS_NEXT_MAX, opsLandOf, opsLoginPathOf, opsMfaPathOf, opsNextOf } from "../lib/nox/ops/ops-next";
import { OPS_INQUIRY_URL_BASE, OPS_LP_INQUIRY_URL_BASE, opsLpInquiryMailOf } from "../lib/nox/inquiry/labels";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

const MANAGE = ["dashboard", "register", "shift", "report", "master", "casts", "customers", "payroll", "staff", "analytics", "audit", "billing", "notices", "receipts", "setup"];
const SOFT_INTO_MANAGE = new RegExp(`router\\.(replace|push)\\(\\s*(?:[^)]*\\?\\s*)?["'\`]/(?:${MANAGE.join("|")})\\b`);
const softIntoManage = (s: string): boolean => SOFT_INTO_MANAGE.test(s) || /router\.(replace|push)\(role === "cast" \? "\/mine" : "\/dashboard"\)/.test(s);

const login = src("app/login/page.tsx");
const terms = src("components/nox/terms-accept-form.tsx");
check("(1) ログイン＝読み直す移動（window.location.replace・キャストは /mine・ほかは /dashboard）", login.includes('window.location.replace(role === "cast" ? "/mine" : "/dashboard");'));
check("(1) ログイン＝読み直さない移動で店側へ入る形が無い", !softIntoManage(login) && !/router\.refresh\(\)/.test(login));
check("(1) 同意＝読み直す移動（window.location.replace(\"/dashboard\")）", terms.includes('window.location.replace("/dashboard");'));
check("(1) 同意＝読み直さない移動で店側へ入る形が無い", !softIntoManage(terms) && !/router\.refresh\(\)/.test(terms));
check("(1) メールのリンク（set-password）は前から読み直す移動", src("app/auth/set-password/page.tsx").includes('window.location.href = "/dashboard"'));

const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => { const p = path.join(dir, e.name); return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) ? [p] : []; });
// 殻の外＝app の (manage) 以外のファイルと、そこから読み込む components（店側の殻の中だけで使う部品＝殻が描かれた後の移動は対象外）
const outsideApp = walk("app").filter((p) => !p.split(path.sep).includes("(manage)"));
const usedComps = new Set<string>();
for (const f of outsideApp) for (const m of src(f).matchAll(/from "@\/components\/([^"]+)"/g)) for (const ext of [".tsx", ".ts"]) { const c = path.join("components", m[1] + ext); if (fs.existsSync(c)) usedComps.add(c); }
const outside = [...outsideApp, ...usedComps];
const hits = outside.filter((p) => { const s = src(p); return s.includes('"use client"') && softIntoManage(s); }).map((p) => p.split(path.sep).join("/"));
check(`(2) 殻の外の画面に、読み直さない移動で店側の画面へ入る箇所が無い（${outside.length} ファイル）`, hits.length === 0 && outside.length > 50 && usedComps.has(path.join("components", "nox", "terms-accept-form.tsx")), hits);

const layout = src("app/(manage)/layout.tsx");
check("(3) 殻は今も初期設定が途中の店を /setup へ戻す（setupGateRedirectOf → redirect）", layout.includes("const to = setupGateRedirectOf({ role, isDemo, needsSetup, pathname: pathnameSU });") && layout.includes("if (to) redirect(to);"));

const before = `    router.replace(role === "cast" ? "/mine" : "/dashboard");\n    router.refresh();\n`;
const beforeTerms = `    router.replace("/dashboard");\n    router.refresh();\n`;
check("(4) 直す前の形（ログイン・同意）はこの検査で赤", softIntoManage(before) && softIntoManage(beforeTerms));

// (5) ★2026-11-22（相談役 17:50 の 1）: 同じ形の洗い出し＝外枠が「同じ群の中」へ戻す行き先は店側の殻の 3 つ（/setup・キオスクの本人の /register・権限の無いスタッフの /dashboard）。
//   そこへ殻の外から入る口は、どれも読み直す移動（or フォームの POST）であること（読み直さない移動に変えたら赤）。
const has = (p: string, s: string) => src(p).includes(s);
check("(5) 戻しを持つ外枠＝店側の殻（/setup・/register・/dashboard は同じ群）・マスタ（/dashboard＝同じ群だが殻の中からだけ）・キャスト（/register＝別の群）・運営は戻しなし",
  (layout.match(/redirect\(/g) ?? []).length === 9 /* ★0203（■2-d）: オーナーが初期設定の前の店を見ているときの /setup?store=（外枠の外から入るのはログインと同意＝読み直す移動） */ &&(src("app/(manage)/master/layout.tsx").match(/redirect\(/g) ?? []).length === 3 && (src("app/mine/layout.tsx").match(/redirect\(/g) ?? []).length === 2 && !src("app/ops/layout.tsx").includes("redirect("));
check("(5) パスワードを決めた後（set-password）＝読み直す移動（/dashboard・運営は /ops/login）", has("app/auth/set-password/page.tsx", 'window.location.href = "/dashboard"') && has("app/auth/set-password/page.tsx", 'window.location.href = j.dest === "/ops/login" ? "/ops/login" : "/dashboard"'));
check("(5) 招待の受諾（/i/[token]）＝読み直す移動", has("app/i/[token]/accept-form.tsx", 'window.location.href = j.dest ?? "/dashboard"'));
check("(5) 初期設定の確定の後「ホームへ」＝a の href（読み直す移動）", has("app/(manage)/setup/setup-wizard.tsx", '<a href="/dashboard" style={{ ...t.btnGold, textDecoration: "none" }} data-setup-home="1">ホームへ</a>'));
check("(5) 端末（キオスク）の入口＝タイルの行き先も本人のログインも location.assign", has("components/nox/kiosk-person-entry.tsx", "window.location.assign(dest ?? r.dest)") && has("lib/nox/kiosk/person-login-client.ts", 'window.location.assign("/login?kiosk=1")') && has("lib/nox/kiosk/person-login-client.ts", 'window.location.assign(ok ? "/kiosk" : "/login")'));
check("(5) LINE（LIFF）から着いた後＝location.replace", has("app/liff/[storeId]/liff-bridge.tsx", "location.replace(liffDestOf("));
check("(5) ログアウト＝フォームの POST（/auth/signout が 303 で /login）・デモの入口＝フォームの POST（/api/demo/enter）", has("components/ui/header-chips.tsx", '<form action="/auth/signout" method="post"') && has("components/ui/demo-terms.tsx", 'method="post" action="/api/demo/enter"'));
check("(5) 運営のログインと MFA＝運営の殻は戻しを持たない（柵は各ページ）＝読み直さない移動でよい", has("app/ops/login/login-form.tsx", "router.replace(opsMfaPathOf(opsNextOf(next)))") && has("app/ops/mfa/mfa-form.tsx", "router.replace(opsLandOf(opsNextOf(next)))")); // ★裁定559 の小さい直し: 行き先は ops-next の関数が作る（戻り先が無ければ /ops/mfa・/ops のまま）

// (6) ★裁定559 の小さい直し（相談役 11/29 17:05・19:30 の 3）: 運営あてメールのリンクを、ログインしていない端末で押す → ログイン → 6 桁 → 元のページ。
//   戻り先は自分のサイトの中の 5 種類のページだけ（相談の一覧・1 件／窓口の一覧・1 件／会社の 1 件）。通らなければ今までどおり運営の最初の画面。DB は使わない。
{
  const U = "0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0";
  const OK_NEXT = ["/ops/leads", `/ops/leads/${U}`, "/ops/inquiries", `/ops/inquiries/${U}`, `/ops/orgs/${U}`, "/ops/orgs", "/ops/more" /* ★運営の画面の作り直し（相談役 12/10 16:05 の決め 5・下書き 版 2）: 会社の一覧とその他 */];
  const NG_NEXT: unknown[] = [
    // 外の URL・スキーム・// ・\
    "https://example.com", `https://example.com/ops/leads/${U}`, "http://example.com/ops/leads", "//example.com", "//example.com/ops/leads", "/\\example.com", "\\\\example.com", "javascript:alert(1)", `/ops/leads/${U}:80`, `/ops/leads/${U}\\`, `/ops/leads//${U}`, `/ops//leads/${U}`, `/ops/leads/${U}@example.com`,
    // ..
    "/ops/../login", `/ops/leads/../orgs/${U}`, `/ops/leads/${U}/..`, "/ops/leads/..", "/ops/leads/.",
    // ログインと 6 桁の画面（ぐるぐる回らない）
    "/ops/login", "/ops/login?again=1", `/ops/login?next=/ops/leads/${U}`, "/ops/mfa", "/ops/mfa?next=/ops/leads",
    // ほかの運営の画面・会社の下の画面（決めに無い）
    "/ops", "/ops/", "/ops/me", "/ops/operators", "/ops/orgs/", "/ops/orgsx", "/ops/more/", "/ops/morex", `/ops/more/${U}`, "/ops/orgs/new", `/ops/orgs/${U}/assist`, `/ops/orgs/${U}/`, "/ops/leads/", `/ops/leads/${U}/`, `/ops/inquiries/${U}/x`, "/ops/leads/new", "/ops/leadsx", "/ops/inquiriesx",
    // 店の側・公開の側
    "/dashboard", "/master/system", "/master/system?tab=support", "/login", "/", "/api/ops/orgs",
    // ? と #
    "/ops/leads?x=1", `/ops/leads/${U}?x=1`, "/ops/inquiries?f=all", `/ops/leads/${U}#a`, "/ops/leads#a",
    // uuid の形でない
    `/ops/leads/${U.toUpperCase()}`, `/ops/leads/${U.slice(0, 35)}`, `/ops/leads/${U}0`, `/ops/leads/${"-".repeat(36)}`, `/ops/leads/${U.replace(/-/g, "")}`, "/ops/leads/1", `/ops/orgs/${U.replace("0f1e", "0g1e")}`,
    // 空白・改行・符号化・大文字・頭の / なし
    `/ops/leads/${U}\n`, `\n/ops/leads`, " /ops/leads", "/ops/leads ", `/ops/leads%2F${U}`, "%2Fops%2Fleads", "/OPS/leads", "/ops/Leads", "ops/leads",
    // 長さ・空・文字列でない物
    "/ops/leads/" + "a".repeat(OPS_NEXT_MAX - 10), "/".repeat(OPS_NEXT_MAX + 1), "", null, undefined, 0, true, ["/ops/leads"], ["/ops/leads", "https://example.com"], { toString: () => "/ops/leads" },
  ];
  const ngHit = NG_NEXT.filter((x) => opsNextOf(x) !== null);
  check("(6-1) 通す＝7 種類のページだけ（相談の一覧・1 件／窓口の一覧・1 件／会社の 1 件・★版 2 会社の一覧・その他）・返す字は入れた字と同じ", OK_NEXT.length === 7 && OK_NEXT.every((x) => opsNextOf(x) === x), OK_NEXT.map((x) => opsNextOf(x)));
  check(`(6-2) 断る＝外の URL・// ・\\ ・: ・? ・# ・.. ・ログインと 6 桁の画面・ほかの運営の画面・会社の下の画面・uuid でない形・201 字以上・空・文字列でない物（${NG_NEXT.length} 例）`, ngHit.length === 0 && NG_NEXT.length >= 70 && OPS_NEXT_MAX === 200 && ("/ops/leads/" + "a".repeat(OPS_NEXT_MAX - 10)).length === 201, ngHit);
  check("(6-3) 戻り先が無い・通らない時の行き先は今までと 1 字も同じ（/ops/login・/ops/login?again=1・/ops/mfa・/ops）",
    opsLoginPathOf() === "/ops/login" && opsLoginPathOf({}) === "/ops/login" && opsLoginPathOf({ again: true }) === "/ops/login?again=1" && opsLoginPathOf({ again: false, next: null }) === "/ops/login" && opsMfaPathOf() === "/ops/mfa" && opsMfaPathOf(null) === "/ops/mfa" && opsLandOf() === "/ops" && opsLandOf(null) === "/ops"
    && NG_NEXT.every((x) => opsLoginPathOf({ next: x }) === "/ops/login" && opsLoginPathOf({ again: true, next: x }) === "/ops/login?again=1" && opsMfaPathOf(x) === "/ops/mfa" && opsLandOf(x) === "/ops"));
  const BASE = "https://nox.invalid";
  check("(6-4) 戻り先が通った時＝?next= に付けて運ぶ（again=1 と両方も）・読み戻すと同じ字・6 桁の後はその字へ",
    OK_NEXT.every((x) => { const l = new URL(opsLoginPathOf({ next: x }), BASE), a = new URL(opsLoginPathOf({ again: true, next: x }), BASE), m = new URL(opsMfaPathOf(x), BASE);
      return l.pathname === "/ops/login" && l.searchParams.get("next") === x && l.searchParams.get("again") === null && a.pathname === "/ops/login" && a.searchParams.get("again") === "1" && a.searchParams.get("next") === x
        && m.pathname === "/ops/mfa" && m.searchParams.get("next") === x && opsLandOf(x) === x && opsNextOf(l.searchParams.get("next")) === x && opsNextOf(m.searchParams.get("next")) === x; })
    && opsLoginPathOf({ again: true, next: "/ops/leads" }) === "/ops/login?again=1&next=%2Fops%2Fleads" && opsMfaPathOf("/ops/inquiries") === "/ops/mfa?next=%2Fops%2Finquiries");
  check("(6-5) 外へ飛ばない＝どんな字を入れても、行き先は自分のサイトの /ops の下（origin が変わらない）",
    [...OK_NEXT, ...NG_NEXT].every((x) => [opsLandOf(x), opsMfaPathOf(x), opsLoginPathOf({ next: x }), opsLoginPathOf({ again: true, next: x })].every((to) => { const u = new URL(to, BASE); return to.startsWith("/ops") && !to.startsWith("//") && u.origin === BASE && (u.pathname === "/ops" || u.pathname.startsWith("/ops/")); })));

  // 3 か所（関所・ログインの page と欄・6 桁の page と欄）とも関数を通している
  const ro6 = src("lib/nox/ops/require-operator.ts"), lp6 = src("app/ops/login/page.tsx"), lf6 = src("app/ops/login/login-form.tsx"), mp6 = src("app/ops/mfa/page.tsx"), mf6 = src("app/ops/mfa/mfa-form.tsx");
  const count = (s: string, w: string) => s.split(w).length - 1;
  check("(6-6) 関所＝ページが渡した字を opsNextOf に通してから付ける（生の opts.next を使うのはこの 1 か所だけ）・判定の順は今のまま",
    ro6.includes("export async function requireOperatorPage(opts: { allowMfa?: boolean; next?: string | null } = {}): Promise<Operator> {\n  if (!mig0202aOn()) notFound();\n  const { gate, op } = await operatorGate();\n  const next = opsNextOf(opts.next);\n  if (gate === \"login\") redirect(opsLoginPathOf({ next }));\n  if (gate === \"relogin\") redirect(opsLoginPathOf({ again: true, next }));")
    && ro6.includes("  if (gate === \"notfound\") notFound();\n  if (gate === \"mfa\" && !opts.allowMfa) redirect(opsMfaPathOf(next));\n  return op!;\n}") && count(ro6, "opts.next") === 1 && count(ro6, "redirect(") === 3);
  check("(6-7) ログイン＝page が ?next= を opsNextOf に通して欄へ・欄ももう一度通して 6 桁の画面へ（移動はこの 1 か所）・失敗の文と運営者でない人の扱いは今のまま",
    lp6.includes('return <OpsLoginForm again={mig0209On() && sp.again === "1"} next={opsNextOf(sp.next)} />;') && count(lp6, "sp.next") === 1
    && lf6.includes("router.replace(opsMfaPathOf(opsNextOf(next)));") && count(lf6, "router.replace(") === 1 && count(lf6, "router.push(") === 0 && !/location\.(href|assign|replace)/.test(lf6)
    && count(lf6, "setErr(LOGIN_FAIL_TEXT)") === 2 && lf6.includes('<Link href="/auth/forgot" className="nox-link" data-ops-login-forgot="1">パスワードをお忘れの方</Link>'));
  check("(6-8) 6 桁＝page が ?next= を opsNextOf に通す（関所へも・済んでいる時の行き先も・欄へも同じ字）・欄ももう一度通す（移動はこの 1 か所）",
    mp6.includes("  const next = opsNextOf((await searchParams).next);\n  await requireOperatorPage({ allowMfa: true, next });\n  const { gate } = await operatorGate();\n  if (gate === \"ok\") redirect(opsLandOf(next));\n  return <OpsMfaForm next={next} />;") && count(mp6, "searchParams).next") === 1 && count(mp6, "redirect(") === 1
    && mf6.includes("router.replace(opsLandOf(opsNextOf(next)));") && count(mf6, "router.replace(") === 1 && count(mf6, "router.push(") === 0 && !/location\.(href|assign|replace)/.test(mf6));

  // 運営の画面と部品の移動の全部＝決め打ちの字か、ops-next の 3 つの関数が作った字（URL の字をそのまま送り先に使う所が無い）
  const opsFiles = [...walk(path.join("app", "ops")), ...walk(path.join("lib", "nox", "ops"))];
  const moves = opsFiles.flatMap((f) => [...src(f).matchAll(/(?:\bredirect|router\.(?:replace|push))\(([^;]*)\);/g)].map((m) => ({ f: f.split(path.sep).join("/"), arg: m[1] })));
  const moveOk = (arg: string) => /^"\/ops(?:\/[a-z]+)?"$/.test(arg) || arg === "`/ops/orgs/${j.orgId}`" || /^ops(?:LoginPathOf|MfaPathOf|LandOf)\(/.test(arg);
  const badMoves = moves.filter((m) => !moveOk(m.arg));
  check(`(6-9) 運営の画面と部品の移動（${moves.length} か所）＝決め打ちの字か ops-next の関数が作った字だけ・location を直に書く所は無い`,
    badMoves.length === 0 && moves.length === 8 && moves.filter((m) => /^ops(?:LoginPathOf|MfaPathOf|LandOf)\(/.test(m.arg)).length === 6 && opsFiles.every((f) => !/location\.(href|assign|replace)/.test(src(f))) && opsFiles.length > 25, { badMoves, n: moves.length });

  // 5 種類のページだけが自分のパスを渡す（ほかの運営のページは今のまま）
  const pass5: Array<[string, string]> = [
    ["app/ops/leads/page.tsx", 'await requireOperatorPage({ next: "/ops/leads" });'],
    ["app/ops/leads/[id]/page.tsx", "const { id } = await params;\n  const op = await requireOperatorPage({ next: `/ops/leads/${id}` });"],
    ["app/ops/inquiries/page.tsx", 'await requireOperatorPage({ next: "/ops/inquiries" });'],
    ["app/ops/inquiries/[id]/page.tsx", "const { id } = await params;\n  const op = await requireOperatorPage({ next: `/ops/inquiries/${id}` });"],
    ["app/ops/orgs/[id]/page.tsx", "const { id } = await params;\n  const op = await requireOperatorPage({ next: `/ops/orgs/${id}` });"],
    ["app/ops/orgs/page.tsx", "const op = await requireOperatorPage({ next: \"/ops/orgs\" });"], // ★版 2（決め 5）
    ["app/ops/more/page.tsx", "const op = await requireOperatorPage({ next: \"/ops/more\" });"], // ★版 2（決め 5）
  ];
  const pagesWithNext = walk(path.join("app", "ops")).filter((f) => /requireOperator(?:Admin)?Page\(\{[^)]*\bnext\b/.test(src(f))).map((f) => f.split(path.sep).join("/")).sort();
  check("(6-10) 自分のパスを関所に渡すのは 7 種類のページ（★版 2 で会社の一覧とその他を足した）と 6 桁の画面だけ（旗の 404 は今のまま・ほかの運営のページは 1 字も変えない）",
    pass5.every(([f, w]) => src(f).includes(w)) && JSON.stringify(pagesWithNext) === JSON.stringify([...pass5.map(([f]) => f), "app/ops/mfa/page.tsx"].sort())
    && src("app/ops/leads/page.tsx").includes("if (!mig0245On()) notFound();") && src("app/ops/leads/[id]/page.tsx").includes("if (!mig0245On()) notFound();") && src("app/ops/inquiries/page.tsx").includes("if (!mig0212On()) notFound();") && src("app/ops/inquiries/[id]/page.tsx").includes("if (!mig0212On()) notFound();")
    && ["app/ops/page.tsx", "app/ops/orgs/new/page.tsx", "app/ops/orgs/[id]/assist/page.tsx"].every((f) => src(f).includes("await requireOperatorPage();")) && src("app/ops/me/page.tsx").includes("await requireOperatorPage();") && src("app/ops/operators/page.tsx").includes("await requireOperatorAdminPage();"), pagesWithNext);

  // 関数は DB を知らない・API の側と管理者の関所とパスワードを忘れた道は戻り先を運ばない
  const on6 = src("lib/nox/ops/ops-next.ts");
  check("(6-11) ops-next は何も読み込まない純関数・API の側（requireOperatorApi）と管理者の関所は戻り先を持たない・パスワードを決めた後の行き先は今のまま（/ops/login）",
    !/^\s*import\s/m.test(on6) && !/require\(|fetch\(|supabase|process\.env|window\.|document\./.test(on6)
    && ro6.includes("export async function requireOperatorApi(): Promise<{ op: Operator; res: null } | { op: null; res: NextResponse }> {\n  if (!mig0202aOn()) return { op: null, res: NextResponse.json({ error: \"not found\" }, { status: 404 }) };\n  const { gate, op } = await operatorGate();\n  const st = opsApiStatusOf(gate);")
    && ro6.includes("  if (!mig0209On()) notFound();\n  const op = await requireOperatorPage();\n  if (!isOpsAdminRole(op.role)) notFound();")
    && src("app/api/auth/invite-accept/route.ts").includes('dest: op ? "/ops/login" : "/dashboard"') && !/[?&]next=|searchParams/.test(src("app/auth/forgot/page.tsx")));

  // 運営あてメールの 2 つのリンク（窓口の問い合わせ・LP の相談）のパスは、どちらも戻り先として通る（リンクの形を変えたらここが赤）
  const mailLead = new URL(`${OPS_LP_INQUIRY_URL_BASE}/${U}`), mailInq = new URL(`${OPS_INQUIRY_URL_BASE}/${U}`);
  const leadLine = opsLpInquiryMailOf({ lpInquiryId: U }).text.split("\n").find((l) => l.startsWith("運営コンソールで開く：")) ?? "";
  check("(6-12) 運営あてメールのリンク（/ops/leads/<id>・/ops/inquiries/<id>）のパスは戻り先として通る＝ログインと 6 桁の後にその 1 件へ",
    opsNextOf(mailLead.pathname) === `/ops/leads/${U}` && opsNextOf(mailInq.pathname) === `/ops/inquiries/${U}` && opsLandOf(mailLead.pathname) === mailLead.pathname && opsLandOf(mailInq.pathname) === mailInq.pathname
    && opsNextOf(new URL(leadLine.replace("運営コンソールで開く：", "")).pathname) === `/ops/leads/${U}` && src("lib/nox/inquiry/labels.ts").includes("`運営コンソールで開く：${OPS_INQUIRY_URL_BASE}/${a.inquiryId}`"), { leadLine });
}

if (fails.length) { console.error(`verify:nox-login-land FAIL ${fails.length}（pass ${pass}）\n` + fails.map((f) => ` - ${f}`).join("\n")); process.exit(1); }
console.log(`verify:nox-login-land OK ${pass} checks（ログインの直後の白い画面＝読み直す移動）`);
