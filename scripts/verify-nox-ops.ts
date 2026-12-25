/*
 * verify:nox-ops — 運営コンソール 版 1（夜便 2026-11-20 N5・枝 night1120-ops-console・旗 MIG_0202A_APPLIED の後ろ）。
 *   npm run verify:nox-ops。★2026-11-21 0202a 本番適用（12:06）・旗 true の便で DB の段 o6（案 §8 の 1〜3・5〜8＝試走 trial_0202a の (a)〜(j)・本番の BEGIN…ROLLBACK・env: SUPABASE_DB_URL）を足した。
 *  o(1) 入口の判定（requireOperator の純関数）：未ログイン→/ops/login・運営者でない→404・MFA 未→/ops/mfa（API 403）・aal2→通す。
 *  o(2) 画面と /api/ops/* の全部が requireOperator を通る・旗 false は 404。
 *  o(3) 表示：状態の札・経路・招待・初期設定・LINE・JST・絞り。
 *  o(4) テナント追加の欄：6 業態（ホストを足した）・予約の名前・メール・紹介コード・確かめの文・指定の 2 文。
 *  o(5) 版 1 に入れないもの：「リンクを出す」・「導入中に戻す」・代行の窓口。
 *  o(9) ★運営の画面の作り直し（相談役 12/10 15:45・下書き）：導線の 4 つ・ホームの 3 つの数・会社の一覧（タブ・絞り込み・店舗数）・その他・言葉は「会社」。
 */
import fs from "node:fs";
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";
import { MIG_0202A_APPLIED, mig0202aOn, MIG_0311_APPLIED, mig0311On } from "../lib/nox/rules-0175/flag";
import { addStoreBlockedOf, addStoreFieldErrsOf, opsLogWhatOf, opsTesterConfirmOf, opsTesterCtlOf, OPS_TESTER_BTN, type OpsBilling } from "../lib/nox/ops/view"; // ★0311（束 OPSTESTER）
import { fmtJst, inviteLabelOf, kindLabelOf, lineLabelOf, LOGIN_FAIL_TEXT, newOrgConfirmOf, newOrgFormErrOf, OPS_BIZ_TYPES, opsApiStatusOf, opsErrJa, opsFilterOf, opsGateOf, REFERRAL_FIELD_NOTE, ROUTE_FIELD_NOTE, routeLabelOf, setupLabelOf, TESTER_NOTE, type OpsOrgRow } from "../lib/nox/ops/labels";
import { OPS_KIND_FILTERS, opsRowsOf } from "../lib/nox/ops/labels"; // ★作り直し（下書き）・★門 6：NOX-RUN- の読み替え
import { opsNextOf } from "../lib/nox/ops/ops-next"; // ★作り直し（下書き 版 2）
import { OPS_NAV_LABEL, OPS_PAY_LATE_STATUSES, OPS_TRIAL_SOON_DAYS, opsHomeStatsOf, opsInitialKindOf, opsNavOf, opsPriorityHrefOf, opsPriorityOf, opsPrioritySubOf, opsPriorityTagsOf, opsTrialLeftOf } from "../lib/nox/ops/nav"; // ★作り直し（下書き）
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const rd = (p: string) => fs.readFileSync(p, "utf8");

// ── o1 ──
const g = (hasUser: boolean, isOperator: boolean, aal: string | null) => opsGateOf({ hasUser, isOperator, aal });
check("o1(1) 未ログイン＝login・店の人＝notfound・運営者 aal1＝mfa・aal2＝ok", g(false, false, null) === "login" && g(true, false, "aal2") === "notfound" && g(true, true, "aal1") === "mfa" && g(true, true, null) === "mfa" && g(true, true, "aal2") === "ok");
check("o1(2) API＝401／404／403／通す", opsApiStatusOf("login") === 401 && opsApiStatusOf("notfound") === 404 && opsApiStatusOf("mfa") === 403 && opsApiStatusOf("ok") === null);
const ro = rd("lib/nox/ops/require-operator.ts");
check("o1(3) requireOperator＝getUser → ops_operators（有効）→ aal（mfa.getAuthenticatorAssuranceLevel）・画面は redirect／notFound・API は 401／404／403",
  ro.includes("supabase.auth.getUser()") && ro.includes('.from("ops_operators")') && ro.includes("data.is_active !== true") && ro.includes("supabase.auth.mfa.getAuthenticatorAssuranceLevel()")
  && ro.includes('if (gate === "login") redirect(opsLoginPathOf({ next }));') && ro.includes("notFound()") && ro.includes('if (gate === "mfa" && !opts.allowMfa) redirect(opsMfaPathOf(next));') && ro.includes("opsApiStatusOf(gate)")); // ★裁定559 の小さい直し: 行き先は ops-next の関数が作る（next が無ければ /ops/login・/ops/mfa のまま＝verify:nox-login-land (6)）

// ── o2 ──
check("o2(1) 旗 MIG_0202A_APPLIED＝true（★0202a 本番適用 2026-11-21 12:06）・layout と API は旗 false なら 404 の枝を持つ", MIG_0202A_APPLIED === true && mig0202aOn() === true
  && rd("app/ops/layout.tsx").includes("if (!mig0202aOn()) notFound();") && ro.includes('if (!mig0202aOn()) return { op: null, res: NextResponse.json({ error: "not found" }, { status: 404 }) };'));
const pages = ["app/ops/page.tsx", "app/ops/orgs/new/page.tsx", "app/ops/orgs/[id]/page.tsx"]; // ★作り直し（下書き 版 2）: 会社の一覧とその他は戻り先を渡す＝o9(8) で見る
check("o2(2) 一覧・追加・詳細の画面は requireOperatorPage()（MFA を済ませた運営者だけ・★裁定559 の小さい直し: 詳細は自分のパスを戻り先に渡す）", pages.every((p) => rd(p).includes(p === "app/ops/orgs/[id]/page.tsx" ? "await requireOperatorPage({ next: `/ops/orgs/${id}` });" : "await requireOperatorPage();")));
check("o2(3) MFA の画面は aal1 を通す（requireOperatorPage({ allowMfa: true })）・済んでいれば /ops", rd("app/ops/mfa/page.tsx").includes("await requireOperatorPage({ allowMfa: true, next });") && rd("app/ops/mfa/page.tsx").includes('if (gate === "ok") redirect(opsLandOf(next));')); // ★裁定559 の小さい直し: next が無ければ /ops のまま
const apis = ["app/api/ops/orgs/route.ts", "app/api/ops/orgs/[id]/invite/route.ts", "app/api/ops/orgs/[id]/agency/route.ts", "app/api/ops/orgs/[id]/onboarding/route.ts", "app/api/ops/orgs/[id]/tester/route.ts" /* ★0311（束 OPSTESTER） */];
check("o2(4) /api/ops/* の全部が requireOperatorApi を最初に", apis.every((p) => { const s = rd(p); const i = s.indexOf("const g = await requireOperatorApi();"); return i > 0 && s.indexOf("if (g.res) return g.res;") > i && s.indexOf("createAdminClient()", i) > i; }));
check("o2(5) 関数には運営者の auth id（p_ops）を渡す＝関数の中でも ops_operator_ok（二重）", apis.every((p) => rd(p).includes("p_ops: g.op.authUserId")));

// ── o3 ──
const row: OpsOrgRow = { org_id: "o1", org_name: "CLUB X", kind: "trial", store_count: 1, billing_status: "trialing", trial_ends_at: "2026-11-30T03:00:00Z", has_subscription: false, agency_code: "BWP-4083", onboarding_state: "onboarding", onboarding_done_at: null, owner_email: "a@example.invalid", owner_invited_at: "2026-11-20T05:00:00Z", owner_accepted: false, setup_done_stores: 0, setup_step_max: 3, setup_draft_at: null, line_login_stores: 1, line_notify_stores: 0, line_richmenu_stores: 1, line_links: 2, cast_count: 12, staff_count: 3, last_used_at: "2026-11-20T05:26:00Z", created_at: "2026-11-18T01:00:00Z" };
check("o3(1) 札と列の文", kindLabelOf(row) === "お試し（〜11/30）" && kindLabelOf({ ...row, kind: "tester" }) === "テスター" && routeLabelOf("BWP-4083") === "代理店（BWP-4083）" && routeLabelOf(null) === "直販"
  && inviteLabelOf(row) === "未受諾（招待 11/20）" && inviteLabelOf({ ...row, owner_accepted: true }) === "受諾済み" && setupLabelOf(row) === "STEP 3／9" && setupLabelOf({ ...row, setup_done_stores: 1 }) === "済み" && setupLabelOf({ ...row, setup_step_max: null }) === "未着手"
  && lineLabelOf(row) === "ログイン・リッチメニュー・つながった人 2" && lineLabelOf({ ...row, line_login_stores: 0, line_richmenu_stores: 0 }) === "未着手", { k: kindLabelOf(row), i: inviteLabelOf(row), l: lineLabelOf(row) });
check("o3(2) 日時は JST（UTC 05:26 → 14:26）", fmtJst("2026-11-20T05:26:00Z") === "11/20 14:26" && fmtJst(null) === "—", fmtJst("2026-11-20T05:26:00Z"));
const rows = [row, { ...row, org_id: "o2", org_name: "BAR Y", kind: "tester", agency_code: null, onboarding_state: "done", owner_email: "y@example.invalid" }];
check("o3(3) 絞り＝導入中・状態・経路・検索（会社名とメール）", opsFilterOf(rows, { kind: "onboarding", route: "all", q: "" }).length === 1 && opsFilterOf(rows, { kind: "tester", route: "all", q: "" })[0].org_id === "o2"
  && opsFilterOf(rows, { kind: "all", route: "direct", q: "" })[0].org_id === "o2" && opsFilterOf(rows, { kind: "all", route: "all", q: "Y@EXAMPLE" })[0].org_id === "o2");

// ── o4 ──
const f0 = { orgName: "CLUB Z", storeName: "Z 本店", bizType: "host", ownerEmail: "z@example.invalid", agencyCode: "", tester: true };
check("o4(1) 業態は 6 つ（ホストを足した＝相談役 18:12）", JSON.stringify(OPS_BIZ_TYPES.map(([k]) => k)) === JSON.stringify(["cabaret", "girlsbar", "snack", "lounge", "bar", "host"]));
check("o4(2) 欄の検査＝通る・予約の名前・業態・メール・紹介コード 41 字と前後の空白", newOrgFormErrOf(f0) === null && newOrgFormErrOf({ ...f0, orgName: "NOX-DEMO-A" }) !== null && newOrgFormErrOf({ ...f0, bizType: "club" }) !== null
  && newOrgFormErrOf({ ...f0, ownerEmail: "x" }) !== null && newOrgFormErrOf({ ...f0, agencyCode: "x".repeat(41) }) !== null && newOrgFormErrOf({ ...f0, agencyCode: " A" }) !== null && newOrgFormErrOf({ ...f0, orgName: "NOX-CHECK-1" }) === null);
check("o4(3) 確かめの文・指定の 2 文（紹介コードの欄・経路の欄）・ログインの失敗の文", newOrgConfirmOf(f0) === "CLUB Z を作り、z@example.invalid に招待を送ります。よろしいですか"
  && REFERRAL_FIELD_NOTE === "最初の契約の前に、Yuiba の代理店の画面のコードと同じものを入れてください" && ROUTE_FIELD_NOTE === "報酬の帰属は Yuiba で管理しています。ここを変えても報酬の行き先は変わりません" && LOGIN_FAIL_TEXT === "ログインできません。メールアドレスかパスワードをご確認ください"); // ★相談役 11/26 の便 M2-1: 文を張り替え（パスワード違いと運営者でない人で同じ）
{ const lf = rd("app/ops/login/login-form.tsx");
  check("o4(3b) ★M2-1 運営者でない人＝404 にせずログインの画面に留める（/api/auth/ops-self で確かめ・違えば scope local で消して同じ文）・運営者だけ /ops/mfa",
    lf.includes("if (error) { setBusy(false); setErr(LOGIN_FAIL_TEXT); return; }") && lf.includes("fetch(\"/api/auth/ops-self\", { cache: \"no-store\" })") && lf.includes("isOps = r.ok && j.ops === true;")
    && lf.includes("await sb.auth.signOut({ scope: \"local\" });") && lf.indexOf("signOut({ scope: \"local\" })") < lf.indexOf("router.replace(opsMfaPathOf(opsNextOf(next)))") /* ★裁定559 の小さい直し */ && lf.split("setErr(LOGIN_FAIL_TEXT)").length - 1 === 2
    && ro.includes("if (gate === \"notfound\") notFound();")); }
check("o4(4) 例外の文の写し", opsErrJa("dup email") === "このメールはもう使われています" && opsErrJa("P0001: dup org") === "同じ名前の会社があります" && opsErrJa("cannot reopen") === "導入完了から導入中には戻せません" && opsErrJa("??").startsWith("うまくいきませんでした"));
const nf = rd("app/ops/orgs/new/new-org-form.tsx"), cr = rd("app/api/ops/orgs/route.ts");
check("o4(5) 追加＝確かめ 1 回 → POST・ボタンは中央（nox-actions）・テスターの印は boolean を明示", nf.includes("window.confirm(newOrgConfirmOf(f))") && nf.includes('className="nox-actions"') && cr.includes('if (typeof body.tester !== "boolean")'));
check("o4(6) 招待 → 作成・作成の失敗は今回できた auth だけ消す・孤児は止める", cr.indexOf("inviteUserByEmail") < cr.indexOf('rpc("ops_org_create"') && cr.includes("if (fresh) await admin.auth.admin.deleteUser(authUser.id)") && cr.includes('opsErrJa(already ? "orphan auth" : "invite failed")'));

// ── o5 ──
const od = rd("app/ops/orgs/[id]/org-detail.tsx");
check("o5(1) 版 1 に入れない＝「リンクを出す」・「導入中に戻す」・generateLink", !od.includes("リンクを出す</button>") && !od.includes("導入中に戻す</button>") && !apis.some((p) => rd(p).includes("generateLink")));
check("o5(2) 詳細＝出し直しは未受諾だけ・経路の保存と外す・導入完了は導入中だけ・運営の記録・ボタンは中央", od.includes("row.owner_email && !row.owner_accepted") && od.includes(">外す（直販にする）</button>") && od.includes('row.onboarding_state === "onboarding" && (') && od.includes('aria-label="運営の記録"') && (od.match(/className="nox-actions"/g) ?? []).length === 9 /* ★0311（束 OPSTESTER・門 3 2026-12-10）: テスターの印のボタンの行で 1 つ増えた（束の検査の patch に入っていなかった） */ /* ★0207（2026-11-25）: サポート許可を頼む・取り下げの行で 2 つ増えた */ /* ★枝 night1121-ops-v2: 「導入を代行する」の入口で 1 つ増えた */ /* ★起票152（2026-11-24）: サポート許可の URL のコピーで 1 つ増えた */ /* ★起票153（2026-11-24）: 「店を追加」と「経路」を開くボタンの行で 1 つ増えた */);


// ── o7 ★0311（束 OPSTESTER・12/9）テスターの印＝押せる操作・字・画面と route（旗 MIG_0311_APPLIED の後ろ）──
{
  const B = (status: string, sub = false, te: string | null = "2026-12-31T03:00:00Z"): OpsBilling => ({ status, trial_ends_at: te, current_period_end: null, quantity: 1, cancel_at_period_end: false, has_customer: sub, has_subscription: sub });
  const now = new Date("2026-12-09T03:00:00Z");
  const C = (b: OpsBilling | null, name = "CLUB X", edit = true, demo = false) => opsTesterCtlOf({ billing: b, isDemo: demo, orgName: name, canEdit: edit }, now);
  check("o7(1) 押せる操作＝trialing・inactive は付ける・active（契約なし）は外す・契約あり・past_due・canceled・NOX-VERIFY は無し（理由つき）・デモは出さない",
    C(B("trialing"))?.action === "set" && C(B("inactive", false, "2026-12-01T03:00:00Z"))?.action === "set" && C(B("active"))?.action === "unset"
    && C(B("active", true))?.action === null && !!C(B("active", true))?.blocked && C(B("past_due"))?.action === null && C(B("canceled"))?.action === null
    && C(B("trialing"), "NOX-VERIFY-A")?.action === null && C(B("trialing"), "NOX-CHECK-写し")?.action === "set" && C(B("trialing"), "X", true, true) === null && C(B("trialing"), "X", false)?.canEdit === false);
  check("o7(2) 今の形の 1 行と確かめの窓の字・ボタンの名前",
    C(B("active"))?.line === "テスター：はい（契約なし・お試しの期限なし）" && C(B("trialing"))?.line === "テスター：いいえ（お試し 〜12/31）" && C(B("trialing", false, "2026-12-01T03:00:00Z"))?.line === "テスター：いいえ（お試しの期限切れ 〜12/1）"
    && OPS_TESTER_BTN.set === "テスターにする" && OPS_TESTER_BTN.unset === "テスターを外す" && opsTesterConfirmOf("set", "CLUB X", now).startsWith("CLUB X をテスターにします。") && opsTesterConfirmOf("unset", "CLUB X", now).includes("今日から 1 か月のお試しにします"), C(B("trialing"))?.line);
  const od7 = rd("app/ops/orgs/[id]/org-detail.tsx"), pg7 = rd("app/ops/orgs/[id]/page.tsx"), rt7 = rd("app/api/ops/orgs/[id]/tester/route.ts");
  check("o7(3) 画面＝旗の後ろ（page が mig0311On で作る）・押せるのは管理者だけ（isOpsAdminRole）・確かめの窓 1 回 → POST {tester: boolean}・担当には「管理者だけ」の 1 行",
    pg7.includes("mig0311On() ? opsTesterCtlOf(") && pg7.includes("canEdit: isOpsAdminRole(op.role)") && od7.includes("tester.canEdit && tester.action && (") && od7.includes("window.confirm(opsTesterConfirmOf(a, row.org_name, new Date()))")
    && od7.includes("{ tester: a === \"set\" }") && od7.includes("{OPS_TESTER_ADMIN_ONLY}") && MIG_0311_APPLIED === mig0311On());
  check("o7(4) route＝requireOperatorApi を最初に・旗 false は 404・担当は 403（opsAdminApiRes）・tester は boolean だけ・関数に p_ops",
    rt7.indexOf("const g = await requireOperatorApi();") > 0 && rt7.indexOf("if (!mig0311On())") > rt7.indexOf("if (g.res) return g.res;") && rt7.indexOf("const deny = opsAdminApiRes(g.op);") > rt7.indexOf("if (!mig0311On())")
    && rt7.includes('if (typeof body.tester !== "boolean")') && rt7.includes('rpc("ops_org_set_tester", { p_ops: g.op.authUserId, p_org: id, p_tester: body.tester })'));
  check("o7(5) 例外の文（部分一致・長い順で混ざらない）・記録の文・テスターの注は外す操作の名前",
    opsErrJa("P0001: tester has subscription") === "定期の契約（Stripe）がある会社はテスターにも、テスターを外す事もできません" && opsErrJa("tester not tester") === "この会社はテスターではありません（外す物がありません）"
    && opsErrJa("tester verify org") === "検査の会社（NOX-VERIFY）の契約は変えられません" && opsErrJa("demo") === "デモの会社は変えられません" && opsErrJa("bad tester").startsWith("テスターの印の値")
    && opsLogWhatOf({ action: "ops.org.tester", before: { status: "trialing" }, after: { tester: true } }) === "テスターにした（前はお試し）"
    && opsLogWhatOf({ action: "ops.org.tester", before: { status: "active" }, after: { tester: false, trial_ends_at: "2027-01-09T03:00:00Z" } }) === "テスターを外した（お試し 〜1/9）"
    && TESTER_NOTE.includes("「テスターを外す」") && !TESTER_NOTE.includes("詳細の画面で戻します"));
}

// ── o8 ★相乗り（束 OPSTESTER・相談役 12/9）: 店を追加が通った後に、空の店名の赤（欄の横とボタンの近くの 2 か所）を緑の字と同時に出さない ──
{
  const asp8 = rd("app/ops/orgs/[id]/add-store-panel.tsx");
  const okAt = asp8.indexOf("を足しました（初期設定の前）。");
  check("o8(1) 店名の赤は触れた後だけ（触れた印 nameTouched・欄の横は fe.name・ボタンの近くは why）・足した後は空にするのと同じ所で印を戻す",
    asp8.includes("const fe = { ...feAll, name: nameTouched ? feAll.name : null };") && asp8.includes("const why = blocked && (nameTouched || blocked !== feAll.name) ? blocked : null;")
    && asp8.includes("{why && !busy && <p style={{ ...OPS_ERR_TEXT_STYLE, textAlign: \"center\" }} data-ops-add-store-why=\"1\">{why}</p>}") && !asp8.includes("{blocked && !busy && <p")
    && okAt > 0 && asp8.indexOf("setName(\"\"); setNameTouched(false);", okAt) > okAt && asp8.includes("onChange={(e) => { setName(e.target.value); setNameTouched(true); }}")
    && asp8.includes("disabled={busy || !!blocked}") /* 押せない条件は今のまま */ && asp8.includes("{errLine(fe.name, \"name\")}") /* verify:nox-inquiry (2-12) の字は残す */);
  check("o8(2) 純関数の文は今のまま（空の店名＝「店名を入れてください」・押せない理由も同じ語）", addStoreFieldErrsOf({ name: "", biz: "bar", from: "", parts: 0 }).name === "店名を入れてください" && addStoreBlockedOf({ name: "", biz: "bar", from: "", parts: 0 }) === "店名を入れてください");
}

// ── o9 ★運営の画面の作り直し（相談役 12/10 15:45・下書き）: 導線＝4 つ（ホーム・会社・問い合わせ・その他）・PC は左の列／800px 以下は下に 4 つ・ホームの 3 つの数・会社の一覧（タブ・絞り込み・店舗数）・その他・言葉は「会社」──
{
  const sh9 = rd("app/ops/ops-shell.tsx"), ol9 = rd("app/ops/org-list.tsx"), hm9 = rd("app/ops/ops-home.tsx"), hp9 = rd("app/ops/page.tsx"), og9 = rd("app/ops/orgs/page.tsx"), mo9 = rd("app/ops/more/page.tsx"), od9 = rd("app/ops/orgs/[id]/org-detail.tsx"), nf9 = rd("app/ops/orgs/new/new-org-form.tsx");
  check("o9(1) 今のページ → 4 つ（会社の詳細・追加・代行は会社・運営者・LP の相談・自分の設定はその他・知らない道は null）",
    opsNavOf("/ops") === "home" && opsNavOf("/ops/orgs") === "orgs" && opsNavOf("/ops/orgs/new") === "orgs" && opsNavOf("/ops/orgs/00000000-0000-4000-8000-000000000001/assist") === "orgs"
    && opsNavOf("/ops/inquiries") === "inquiries" && opsNavOf("/ops/inquiries/x") === "inquiries" && opsNavOf("/ops/more") === "more" && opsNavOf("/ops/operators") === "more" && opsNavOf("/ops/leads/x") === "more" && opsNavOf("/ops/me") === "more"
    && opsNavOf("/ops/login") === null && opsNavOf("/ops/orgsx") === null && opsNavOf(null) === null && JSON.stringify(OPS_NAV_LABEL) === JSON.stringify({ home: "ホーム", orgs: "会社", inquiries: "問い合わせ", more: "その他" }));
  { const R9 = [{ kind: "trial", onboarding_state: "onboarding" }, { kind: "tester", onboarding_state: "done" }, { kind: "demo", onboarding_state: "onboarding" }, { kind: "verify", onboarding_state: "onboarding" }, { kind: "active", onboarding_state: "onboarding" }];
    const P9 = [{ org_id: "a", org_name: "B 社", kind: "active", billing_status: "active", trial_ends_at: null }, { org_id: "b", org_name: "A 社", kind: "active", billing_status: "active", trial_ends_at: null }, { org_id: "c", org_name: "C 社", kind: "tester", billing_status: "active", trial_ends_at: null }]; // ★版 3: 優先の行は kind・billing_status・trial_ends_at も読む
    check("o9(2) ホームの 3 つの数（デモと検証用を除く＝一覧の既定と同じ線・未対応は全社の和・旗 false は null）・優先して対応（多い順・同じ数は名前の順・0 は出さない）・最初の区分は今の区分のキーだけ",
      JSON.stringify(opsHomeStatsOf(R9, { a: 2, b: 1 })) === JSON.stringify({ waiting: 3, onboarding: 2, managed: 3 }) && opsHomeStatsOf(R9, null).waiting === null
      && JSON.stringify(opsPriorityOf(P9, { a: 1, b: 1, c: 2, x: 0 }, new Date("2026-12-10T03:00:00Z")).map((x) => x.orgId)) === JSON.stringify(["c", "b", "a"]) && opsPriorityOf(P9, null, new Date("2026-12-10T03:00:00Z")).length === 0
      && opsInitialKindOf("onboarding", OPS_KIND_FILTERS.map(([v]) => v)) === "onboarding" && opsInitialKindOf("x", OPS_KIND_FILTERS.map(([v]) => v)) === "all" && opsInitialKindOf(["onboarding"], OPS_KIND_FILTERS.map(([v]) => v)) === "all"); }
  check("o9(3) 骨組み＝nav は 1 つ（4 つのリンク＋その他の下の 3 つ・旗と管理者だけの式は今のまま）・PC は左の列 200px・800px 以下は下に固定の 4 つ（その他の下の 3 つは隠す）・金を使わない",
    (sh9.match(/<nav /g) ?? []).length === 1 && ["data-ops-nav-home=\"1\"", "data-ops-nav-orgs=\"1\"", "data-ops-nav-inquiries=\"1\"", "data-ops-nav-more=\"1\""].every((x) => (sh9.match(new RegExp(x, "g")) ?? []).length === 1)
    && sh9.includes('<Link href="/ops/orgs" className={cls("orgs")}') && sh9.includes('<Link href="/ops/more" className={cls("more")}')
    && sh9.includes(".nox-ops-body { display: grid; grid-template-columns: 200px minmax(0, 1fr);") && sh9.includes("@media (max-width: 800px) {") && sh9.includes(".nox-ops-nav { position: fixed; top: auto; bottom: 0;") && sh9.includes(".nox-ops-nav-sub { display: none; }")
    && !/--gold|--champ|btnGold/.test(sh9) && sh9.includes('<div className="nox-dark nox-ops" data-ops-shell="1" style={t.appBg}>'));
  check("o9(4) 会社の一覧＝/ops/orgs（requireOperatorPage・?k= は今の区分のキーだけ）・状態のタブは今の区分の字（OPS_KIND_FILTERS）・絞り込みは押すと開く（経路・デモと検証用も出す）・店舗数（表の列とカードの両方）・追加のボタンは中央",
    og9.includes("const op = await requireOperatorPage({ next: \"/ops/orgs\" });") && og9.includes("opsInitialKindOf((await searchParams).k, OPS_KIND_FILTERS.map(([v]) => v))") && og9.includes('admin.rpc("ops_org_list", { p_ops: op.authUserId })')
    && ol9.includes("{OPS_KIND_FILTERS.map(([v, l]) => <button key={v} type=\"button\"") && ol9.includes("aria-expanded={openFilter}") && ol9.includes("{openFilter && (") && ol9.includes('data-ops-show-all="1"')
    && ol9.includes('["会社名", "店舗数", "契約", "導入の状況", "経路", "最後に使われた時刻"]') && ol9.includes("data-ops-store-count={r.store_count}>{r.store_count} 店</td>") && ol9.includes("<span data-ops-card-store-count={r.store_count}>店舗 {r.store_count}</span>")
    && ol9.includes('<div className="nox-actions" style={{ marginBottom: 12 }}>') && ol9.includes(">＋ 会社を追加</Link>") && ol9.includes("@media (max-width: 1100px) { .nox-ops-table { display: none; }"));
  check("o9(5) ホーム＝/ops（requireOperatorPage・読むものは今のまま）・3 つの数・優先して対応（赤）・会社の一覧は道具なし（compact）・その他＝帯と同じ式・詳細は戻るのリンクだけ足した・追加のやめるは会社の一覧へ",
    hp9.includes("const op = await requireOperatorPage();") && hp9.includes("<OpsHome rows={opsRowsOf(data)} billing={billing} nowIso={new Date().toISOString()} waitingBy={waitingBy} />") && !hp9.includes("<OrgList")
    && ["data-ops-stat=\"waiting\"", "data-ops-stat=\"onboarding\"", "data-ops-stat=\"managed\""].every((x) => hm9.includes(x)) && hm9.includes('href="/ops/orgs?k=onboarding"') && hm9.includes('borderColor: "var(--danger)"') && hm9.includes("waitingBy={waitingBy ?? {}} compact />")
    && mo9.includes("const op = await requireOperatorPage({ next: \"/ops/more\" });") && mo9.includes("mig0209On() && isOpsAdminRole(op.role) ? [{ href: \"/ops/operators\"") && mo9.includes("mig0245On() ? [{ href: \"/ops/leads\"") && mo9.includes("mig0209On() ? [{ href: \"/ops/me\"")
    && od9.includes('<Link href="/ops/orgs" className="nox-link" data-ops-back="1">← 会社の一覧へ</Link>') && nf9.includes('<Link href="/ops/orgs" style={{ ...t.btnGhost, textDecoration: "none" }}>やめる</Link>') && nf9.includes(">会社を追加</h1>"));
  const strip9 = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
  const opsTsx9 = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? opsTsx9(`${d}/${e.name}`) : e.name.endsWith(".tsx") ? [`${d}/${e.name}`] : []));
  const tenant9 = opsTsx9("app/ops").filter((f) => strip9(rd(f)).includes("テナント"));
  check("o9(6) 言葉は「会社」＝運営の画面の字に「テナント」が無い（注は除く）", tenant9.length === 0, tenant9);
  const api9 = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? api9(`${d}/${e.name}`) : e.name === "route.ts" ? [`${d}/${e.name}`] : []));
  check("o9(8) ★版 2（相談役 12/10 16:05 の決め 2・5）: 帯の赤い数の札は運営の殻の中だけ濃い赤（店の共通の色 .nox-tab-badge は変えない）・会社の一覧とその他はログインと 6 桁の後に戻る先（7 種類）",
    sh9.includes(".nox-ops .nox-tab-badge { background: #b3261e; color: #fff; }") && rd("app/globals.css").includes(".nox-tab-badge { display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 5px; margin-left: 4px; border-radius: 9px; background: var(--bad, #d93025); color: #fff;")
    && opsNextOf("/ops/orgs") === "/ops/orgs" && opsNextOf("/ops/more") === "/ops/more" && opsNextOf("/ops/orgs/") === null && opsNextOf("/ops/more/x") === null && opsNextOf("/ops/orgs/new") === null);
  { // ★版 3（相談役 12/10 16:15 の 2）・★版 4（17:05）: 優先して対応＝1 社 1 行・札は 支払い遅れ → 未対応 n 件 → 期限・行は一番急ぐ訳の順・期限切れ（cron の後の inactive＋期限の値）も出す・デモと検証用は出さない・今の ops_org_list の値だけ
    const N9 = new Date("2026-12-10T03:00:00Z"); // JST 12/10 12:00
    const Q = (org_id: string, org_name: string, kind: string, billing_status: string | null, trial_ends_at: string | null) => ({ org_id, org_name, kind, billing_status, trial_ends_at });
    const Q9 = [
      Q("p1", "Z 支払い", "past_due", "past_due", null), Q("p2", "Y 未払い", "unpaid", "unpaid", null), Q("pt", "X 遅れ問い", "past_due", "past_due", null), Q("pd", "D 遅れ", "demo", "past_due", null), Q("pv", "V 遅れ", "verify", "past_due", null),
      Q("i1", "I 問い合わせ", "active", "active", null), Q("bt", "B 両方", "trial", "trialing", "2026-12-12T03:00:00Z"), Q("id", "D 問い合わせ", "demo", null, null),
      Q("t7", "T7 お試し", "trial", "trialing", "2026-12-17T03:00:00Z"), Q("t8", "T8 お試し", "trial", "trialing", "2026-12-18T03:00:00Z"), Q("tx", "TX 切れ", "trial", "trialing", "2026-12-08T03:00:00Z"),
      Q("t0", "T0 今日", "trial", "trialing", "2026-12-10T14:00:00Z"), Q("tn", "TN 期限なし", "trial", "trialing", null), Q("tv", "TV 検証", "verify", "trialing", "2026-12-11T03:00:00Z"),
      Q("ix", "IX 停止", "inactive", "inactive", "2026-12-05T03:00:00Z"), Q("in", "IN 未開始", "inactive", "inactive", null), Q("if", "IF 未来", "inactive", "inactive", "2026-12-20T03:00:00Z"), Q("ac", "AC 有効", "active", "active", null),
    ];
    const pr9 = opsPriorityOf(Q9, { i1: 2, bt: 1, pt: 1, id: 5, ac: 0 }, N9);
    const nul9 = opsPriorityOf(Q9, null, N9);
    check("o9(9) ★版 4: 優先して対応＝1 社 1 行（札は 支払い遅れ → 未対応 n 件 → 期限間近／期限切れ）・行は一番急ぐ訳の順（支払い遅れ＝名前の順 → 未対応＝多い順 → 期限だけ＝近い順）・期限切れ＝お試しの期限を過ぎた trial と cron の後の inactive（期限の値あり）・期限の値が無い inactive と期限が未来の inactive は出さない・デモと検証用は出さない・問い合わせの旗 false でも支払いと期限は出る・字と行き先・札の字は折り返さない",
      JSON.stringify(pr9.map((x) => x.orgId)) === JSON.stringify(["pt", "p2", "p1", "i1", "bt", "ix", "tx", "t0", "t7"])
      && pr9.map((x) => opsPriorityTagsOf(x).join(",")).join("|") === "支払い遅れ,未対応 1 件|支払い遅れ|支払い遅れ|未対応 2 件|未対応 1 件,期限間近|期限切れ|期限切れ|期限間近|期限間近"
      && JSON.stringify(pr9.map((x) => x.rank)) === JSON.stringify([0, 0, 0, 1, 1, 2, 2, 2, 2]) && JSON.stringify(pr9.filter((x) => x.left !== null).map((x) => x.left)) === JSON.stringify([2, -5, -2, 0, 7])
      && JSON.stringify(nul9.map((x) => x.orgId)) === JSON.stringify(["pt", "p2", "p1", "ix", "tx", "t0", "bt", "t7"]) && nul9.every((x) => x.n === null)
      && opsTrialLeftOf({ kind: "inactive", billing_status: "inactive", trial_ends_at: null }, N9) === null && opsTrialLeftOf({ kind: "inactive", billing_status: "inactive", trial_ends_at: "2026-12-20T03:00:00Z" }, N9) === null && opsTrialLeftOf({ kind: "canceled", billing_status: "canceled", trial_ends_at: "2026-12-01T03:00:00Z" }, N9) === null
      && OPS_TRIAL_SOON_DAYS === 7 && JSON.stringify(OPS_PAY_LATE_STATUSES) === JSON.stringify(["past_due", "unpaid"])
      && opsPrioritySubOf(pr9[0]) === "支払いが遅れています・問い合わせ 1 件が未対応です" && opsPrioritySubOf(pr9[3]) === "問い合わせ 2 件が未対応です" && opsPrioritySubOf(pr9[4]).startsWith("問い合わせ 1 件が未対応です・お試しの期限まであと 2 日（")
      && opsPrioritySubOf(pr9[5]).startsWith("お試しの期限（") && opsPrioritySubOf(pr9[5]).endsWith("）が切れています") && opsPrioritySubOf(pr9[7]).startsWith("お試しの期限は今日（")
      && opsPriorityHrefOf(pr9[0]) === "/ops/orgs/pt" && opsPriorityHrefOf(pr9[3]) === "/ops/inquiries" && opsPriorityHrefOf(pr9[4]) === "/ops/inquiries" && opsPriorityHrefOf(pr9[5]) === "/ops/orgs/ix"
      && hm9.includes("href={opsPriorityHrefOf(x)}") && hm9.includes("const pri = opsPriorityOf(rows, waitingBy, new Date(nowIso));") && hm9.includes("<li key={x.orgId}>") && hm9.includes('className="nox-stpill bad" style={{ fontWeight: 800, whiteSpace: "nowrap" }}>{tag}</span>') && hm9.includes('<span style={{ display: "inline-flex", flexWrap: "wrap", gap: 4 }} data-ops-priority-tags=')
      && !/\.rpc\(|fetch\(/.test(hm9) && !/from "(?!\.\/view"|\.\/labels")/.test(rd("lib/nox/ops/nav.ts")), pr9);
  }
  check("o9(7) 運営の route は増やしていない（15 本・店舗数は ops_org_list の store_count＝読むだけの足しも要らなかった）・柵は今のまま", api9("app/api/ops").length === 15 && /store_count: number/.test(rd("lib/nox/ops/labels.ts")), api9("app/api/ops").length);
}

// ── o6 DB（★旗 true の便 2026-11-21：0202a 本番適用 12:06 の後・試走 trial_0202a の (a)〜(j) を本番の BEGIN…ROLLBACK で・(k) 消す SQL は運用の紙なので入れない）──
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function dbSection() {
  const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
  const c = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, statement_timeout: 60000, application_name: "nox-verify-ops" });
  await c.connect();
  const q = async (s: string, p?: unknown[]): Promise<Row[]> => (await c.query(s, p)).rows;
  const fp = async () => (await q("select (select count(*)::int from pg_proc where pronamespace='public'::regnamespace) f, (select count(*)::int from pg_tables where schemaname='public') t, (select count(*)::int from information_schema.columns where table_schema='public' and table_name in ('orgs','audit_logs')) cols"))[0];
  const before = await fp();
  check("o6(0) 0202b の後の形＝関数・表の数（数は式）・orgs と audit_logs の列 33（★0202b 2026-11-21 21:57: 463→478・124→126・27→32＝orgs に代理店の代行 3 列・audit_logs に行い手 2 列・★0203 版 4 2026-11-24 11:21:19: 32→33＝orgs.pay_day）", before.f === 595 /* ★スマホだけの便（0367 punch_self_only_of・staff_punch_self_impl・staff_break_self_impl +3＝12/26 05:38:02 に CC が適用）: 592→595 */ /* ★店の端末のログアウト（0368 kiosk_device_signout +1＝12/25 17:56:09 に CC が適用）: 591→592 */ /* ★締めの内訳（0366 cast_close_cash_totals +1＝12/25 10:30:45 に CC が適用）: 590→591 */ /* ★便 6（0362 month_report_new_repeat +1＝12/23 11:55:44 に CC が適用）: 589→590 */ /* ★便 B の画面の便（0357 check_line_split・check_split_follow +2＝12/21 16:22:56 に CC が適用）: 587→589 */ /* ★次の便（0351 set_staffing_need_day +1＝12/18 に CC が適用・0356 は数を変えない）: 586→587 */ /* ★便 11（0355 shift_plan_marks_set・shift_plan_confirm +2＝12/17 18:10:23 に CC が適用・0354 は数を変えない）: 584→586 */ /* ★便 2（0317〜0321 関数 +6）: 578→584 */ /* ★便 1（0340 help_event_log・help_event_purge +2＝12/15 に Agoora が本番に適用）: 576→578 */ /* ★門 7（0313 check_open_estimate +1＝12/12 15:20:32 に CC が適用）: 575→576 */ /* ★0311（束 OPSTESTER・ops_org_set_tester 1 本・当てた時刻をここに書く）: 568→569 */ /* ★売掛の束（0298・関数 +1＝receivable_unmark_deduct・載せ直しで足した pin）: 567→568 */ /* ★束 T（0292・0293・関数 +14＝shift_tier_* 13 本＋set_store_shift_hours）: 553→567（★E-2・E-3・F の後は当てる直前の数に合わせて作り直す） */ /* ★束 F（0291・関数 +2＝advance_withholding_step・first_half_pay_issue_bulk）: 551→553 */ /* ★束 E-2（0283〜0285・関数 +6＝check_people_join・check_line_set_qty・check_set_started_at・check_set_end_at・check_overstay_add・check_overstay_settle）: 545→551 */ /* ★束 E（0278〜0282・関数 +6＝ext_nom_attach・check_group_paid・check_ext_cancel・check_ext_correct・check_leave_share・check_leave_record）: 539→545 */ /* ★0275（569・束 D・新しい関数 2 本）: 537→539 */ /* ★0274（66・束 P）: 536→537 */ /* ★0273（114・束 L）: 535→536 */ /* ★0266（111・staff_auth_unban_note・2026-12-02 CC が適用）: 534→535 */ /* ★0264（121・端末の再発行の後に操作担当を閉じる・2026-12-01 Agoora が適用）: 533→534 */ /* ★0255（キープ A・裁定543-5・2026-11-29 13:21 CC が適用）: 531→533 */ /* ★0245（#93・当てた時刻）: 529→531・133→134 */ /* ★0239c（2026-11-28 21:34 CC が適用・後の 7 本＝payroll_carry_period_of）: 528→529・表 133 のまま */ /* ★0231・0247（2026-11-28 12:36 CC 適用・先の 8 本＝assert_cast_register_level2・auth_cast_order_only）: 526→528・表 133 のまま */ /* ★0235（2026-11-27 19:35 CC 適用）: 525→526・表 133 のまま */ /* ★0217（2026-11-26 14:42 CC 適用）: 524→525・表 133 のまま */ /* ★0216（2026-11-26 12:48 CC 適用）: 522→524・表 133 のまま */ /* ★0210 版 3（2026-11-25 22:39 CC 適用）: 518→522・表 133 のまま */ /* ★0214 版 2（2026-11-25 19:48 CC 適用）: 511→518・132→133 */ /* ★0212・0215（2026-11-25 17:05 CC 適用）: 501→511・129→132 */  /* ★0213・0209（2026-11-25 CC 適用）: 490→501・128→129 */ /* ★0211（2026-11-25 11:13:41 CC 適用）: 487→490 */ /* ★0207・0208（2026-11-25 CC 適用）: 483→487・127→128 */ /* ★0203 版 4（2026-11-24 11:21:19 CC 適用）: 478→483 */ && before.t === 146 /* ★次の便（0351 表 +1＝staffing_need_overrides・12/18 に CC が適用）: 145→146 */ /* ★便 11（0355 表 +1＝shift_plan_marks・12/17 18:10:23 に CC が適用）: 144→145 */ /* ★便 1（0340 表 +1＝help_events）: 143→144 */ /* ★束 T（0292・表 +4＝shift_tiers・shift_tier_runs・shift_tier_assignments・shift_tier_exclusions）: 137→141 */ /* ★束 E（0278 の check_extensions・check_ext_nominations＋0281 の check_leaves）: 134→137 */ /* ★0245（#93）: 133→134 */ /* ★0214 版 2: 132→133 */ /* ★0212（2026-11-25 17:05）: 129→132 */  /* ★0213（2026-11-25）: 128→129＝表 punch_round_rules */ /* ★0207（2026-11-25）: 127→128＝表 ops_support_requests */ /* ★0206（2026-11-24 CC 適用）: 126→127＝表 cast_employment */ && before.cols === 33 /* ★0203 版 4: 32→33＝orgs.pay_day */, before);
  await q("begin");
  try {
      const SVC = new Set(["b1", "b2", "b3", "c1", "d1", "d2", "d3", "d4", "d5", "d6", "d7", "e1", "e2", "e3", "e4", "f1", "f2", "f3", "g1", "g2", "i1", "c2", "d8", "d9", "d10", "d11", "d12", "k1", "k2", "k3", "k4", "k5", "k6", "k7", "k8" /* ★0311（束 OPSTESTER）: route と同じ service_role で呼ぶ（k0 は anon／authenticated） */]);
      const sp = async (name: string, fn: () => Promise<Row[]>): Promise<{ ok: boolean; r: Row[]; err: string }> => { await q(`savepoint ${name}`); try { if (SVC.has(name)) { await q("select set_config('request.jwt.claims', '', true)"); await q("set local role service_role"); } const r = await fn(); if (SVC.has(name)) await q("reset role"); await q(`release savepoint ${name}`); return { ok: true, r, err: "" }; } catch (e) { await q(`rollback to savepoint ${name}`); return { ok: false, r: [], err: (e as Error).message }; } };
      const asRole = async (role: string, sub: string | null) => { await q("reset role"); if (sub) { await q("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub, role })]); await q("select set_config('request.jwt.claim.sub', $1, true)", [sub]); } else { await q("select set_config('request.jwt.claims', '', true)"); } await q(`set local role ${role}`); };
      const back = async () => { await q("reset role"); };
      // 取引の中だけの auth ユーザー
      const mk = async (tag: string): Promise<string> => (await q("insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values (gen_random_uuid(), '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $1, now(), now()) returning id", [`nox-verify-ops-${tag}-${Date.now()}@example.invalid`]))[0].id;
      const op = await mk("op"), ow1 = await mk("ow1"), ow2 = await mk("ow2"), ow3 = await mk("ow3"), ow4 = await mk("ow4"), ow5 = await mk("ow5");
      const emailOf = async (id: string): Promise<string> => (await q("select email from auth.users where id = $1", [id]))[0].email;
      await q("insert into public.ops_operators (auth_user_id, email, name) values ($1, $2, '試走')", [op, await emailOf(op)]);
      const demoOwner = (await q("select u.auth_user_id a from memberships m join users u on u.id=m.user_id join stores s on s.id=m.store_id join orgs o on o.id=s.org_id where o.name='NOX-DEMO-MUSE' and m.role='owner' and m.is_active limit 1"))[0].a;
      // (a) anon・authenticated（店のオーナー）は窓口も表も通らない
      for (const [role, sub, tag] of [["anon", null, "anon"], ["authenticated", demoOwner, "店のオーナー"]]) {
        await asRole(role, sub);
        const r1 = await sp("a1", () => q("select * from public.ops_org_list($1)", [op]));
        check(`(a) ${tag}＝ops_org_list は permission denied`, !r1.ok && /permission denied/.test(r1.err), r1.err ?? "");
        const r2 = await sp("a2", () => q("select public.ops_org_create($1,'x','x','bar','x@example.invalid',$1,null,false)", [op]));
        check(`(a) ${tag}＝ops_org_create は permission denied`, !r2.ok && /permission denied/.test(r2.err), r2.err ?? "");
        const r3 = await sp("a3", () => q("select count(*) from public.ops_operators"));
        check(`(a) ${tag}＝ops_operators の select は permission denied`, !r3.ok && /permission denied/.test(r3.err), r3.err ?? "");
        const r4 = await sp("a4", () => q("select public.ops_audit_write($1,null,'x',null,null,null,null,null,false)", [op]));
        check(`(a) ${tag}＝内部専用 ops_audit_write は permission denied`, !r4.ok && /permission denied/.test(r4.err), r4.err ?? "");
        await back();
      }
      // (b) service でも運営者でない id・null は forbidden
     
      const rb1 = await sp("b1", () => q("select * from public.ops_org_list($1)", [demoOwner]));
      check("(b) service・運営者でない id＝forbidden", !rb1.ok && /forbidden/.test(rb1.err), rb1.err ?? "");
      const rb2 = await sp("b2", () => q("select * from public.ops_org_list(null)"));
      check("(b) service・null＝forbidden", !rb2.ok && /forbidden/.test(rb2.err), rb2.err ?? "");
      const rb3 = await sp("b3", () => q("select public.ops_audit_write($1,null,'x',null,null,null,null,null,false)", [op]));
      check("(b) service でも内部専用 ops_audit_write は permission denied", !rb3.ok && /permission denied/.test(rb3.err), rb3.err ?? "");
      // (c) 一覧
      const list = await sp("c1", () => q("select * from public.ops_org_list($1)", [op]));
      const kinds = list.ok ? [...new Set(list.r.map((x: Row) => x.kind))].sort().join(",") : "";
      check("(c) ops_org_list＝全部の会社・デモ／検証用の分類", list.ok && list.r.length >= 10 && kinds.includes("demo") && kinds.includes("verify"), list.err ?? `${list.r.length} 行・${kinds}`);
      const cols = list.ok && list.r[0] ? Object.keys(list.r[0]).join(",") : "";
      check("(c) 返す列に金額・業務の列が無い（名簿で固定）", cols === "org_id,org_name,kind,store_count,billing_status,trial_ends_at,has_subscription,agency_code,onboarding_state,onboarding_done_at,owner_email,owner_invited_at,owner_accepted,setup_done_stores,setup_step_max,setup_draft_at,line_login_stores,line_notify_stores,line_richmenu_stores,line_links,cast_count,staff_count,last_used_at,created_at,owner_accepted_at,line_verified_at" /* ★0202e（2026-11-21 23:59）: 受諾と LINE の確かめの日時を末尾に 2 列 */, cols);
      // (d) テナント追加
      const n0 = async () => (await q("select (select count(*)::int from orgs) o, (select count(*)::int from org_billing) b, (select count(*)::int from stores) s, (select count(*)::int from users) u, (select count(*)::int from memberships) m, (select count(*)::int from audit_logs where action='ops.org.create') a, (select count(*)::int from ops_audit_logs where action='ops.org.create') oa"))[0];
      const c0 = await n0();
      const e1 = await emailOf(ow1), e2 = await emailOf(ow2), e3 = await emailOf(ow3);
      const rd = await sp("d1", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 1', '試走の店', 'snack', $2, $3, 'BWP-TRIAL', false) j", [op, e1.toUpperCase(), ow1]));
      const c1 = await n0();
      check("(d) ops_org_create＝7 種の行が 1 つずつ", rd.ok && c1.o === c0.o + 1 && c1.b === c0.b + 1 && c1.s === c0.s + 1 && c1.u === c0.u + 1 && c1.m === c0.m + 1 && c1.a === c0.a + 1 && c1.oa === c0.oa + 1, rd.err ?? JSON.stringify({ c0, c1 }));
      const org1 = rd.ok ? rd.r[0].j.org_id : null;
      if (org1) {
        const row = (await q("select o.onboarding_state, o.agency_code, o.agency_code_source, b.status, b.trial_ends_at > now() + interval '27 days' t, s.settings_json->>'biz_type' bt, s.settings_json->>'setup_done' sd, u.email, m.role, (select actor_ops_id from audit_logs where org_id=o.id and action='ops.org.create') ao from orgs o join org_billing b on b.org_id=o.id join stores s on s.org_id=o.id join users u on u.org_id=o.id join memberships m on m.user_id=u.id where o.id=$1", [org1]))[0];
        check("(d) 中身＝導入中・経路 ops・お試し 1 か月・業態・setup_done false・メールは小文字・オーナー・店の監査に運営者", row.onboarding_state === "onboarding" && row.agency_code === "BWP-TRIAL" && row.agency_code_source === "ops" && row.status === "trialing" && row.t === true && row.bt === "snack" && row.sd === "false" && row.email === e1.toLowerCase() && row.role === "owner" && row.ao === op, JSON.stringify(row));
      }
      if (org1) {
        const aj = (await q("select (select after_json from audit_logs where org_id=$1 and action='ops.org.create') s, (select after_json from ops_audit_logs where org_id=$1 and action='ops.org.create') o", [org1]))[0];
        check("(d) 店の側の監査に経路とテスターの印が無い・運営の監査には有る（相談役 ②）", aj.s && !("agency_code" in aj.s) && !("tester" in aj.s) && aj.s.owner_email === e1.toLowerCase() && aj.o.agency_code === "BWP-TRIAL" && aj.o.tester === false, JSON.stringify(aj));
        const l2 = await sp("c2", () => q("select kind from public.ops_org_list($1) where org_id = $2", [op, org1]));
        check("(c) NOX-CHECK- の会社は検証用（verify）に分類（相談役 ④）", l2.ok && l2.r[0]?.kind === "verify", l2.err ?? JSON.stringify(l2.r));
      }
      const rd2 = await sp("d2", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 2', '店', 'bar', $2, $3, null, false)", [op, e1, ow1]));
      check("(d) 同じメール＝dup email", !rd2.ok && /dup email/.test(rd2.err), rd2.err ?? "");
      const rd3 = await sp("d3", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 1', '店', 'bar', $2, $3, null, false)", [op, e2, ow2]));
      check("(d) 同じ会社名＝dup org", !rd3.ok && /dup org/.test(rd3.err), rd3.err ?? "");
      const rd4 = await sp("d4", () => q("select public.ops_org_create($1, 'NOX-DEMO-X', '店', 'bar', $2, $3, null, false)", [op, e2, ow2]));
      check("(d) デモ・検証用の名前＝reserved name", !rd4.ok && /reserved name/.test(rd4.err), rd4.err ?? "");
      const rd5 = await sp("d5", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 3', '店', 'bar', $2, $3, null, null)", [op, e2, ow2]));
      check("(d) テスターの印が null＝bad tester（原則 7）", !rd5.ok && /bad tester/.test(rd5.err), rd5.err ?? "");
      const rd6 = await sp("d6", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 4', '店', 'snack', $2, $3, null, true) j", [op, e2, ow2]));
      const t6 = rd6.ok ? (await q("select b.status, b.stripe_subscription_id from org_billing b where b.org_id=$1", [rd6.r[0].j.org_id]))[0] : null;
      check("(d) テスター＝active・契約なし", rd6.ok && t6?.status === "active" && t6?.stripe_subscription_id === null, rd6.err ?? JSON.stringify(t6));
      const ow6 = await mk("ow6"); const ew6 = await emailOf(ow6);
      const rdh = await sp("d11", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 8', 'ホストの店', 'host', $2, $3, null, true) j", [op, ew6, ow6]));
      const bh = rdh.ok ? (await q("select settings_json->>'biz_type' b from stores where org_id = $1", [rdh.r[0].j.org_id]))[0].b : null;
      const rdx = await sp("d12", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 9', '店', 'club', $2, $3, null, false)", [op, ew6, ow6]));
      check("(d) 業態 host で作れる（6 つ目＝相談役 18:12）・ほかの値は bad biz type", rdh.ok && bh === "host" && !rdx.ok && /bad biz type/.test(rdx.err), (rdh.err ?? bh) + " / " + (rdx.err ?? "通った"));
      // 相談役 ③：create-org.mjs（お試し）＋ tester_store_runbook.md §2 (b) の SQL（status='active'・契約は null のまま）の後の行と比べる
      const ew5 = await emailOf(ow5);
      const rd10 = await sp("d10", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 6', '店', 'snack', $2, $3, null, false) j", [op, ew5, ow5]));
      if (rd6.ok && rd10.ok) {
        const orgT = rd6.r[0].j.org_id, orgR = rd10.r[0].j.org_id;
        await back();
        await q("update public.org_billing set status = 'active' where org_id = $1", [orgR]);
        const cmp = await q("select org_id = $1 t, to_jsonb(b) - 'org_id' - 'created_at' - 'updated_at' - 'trial_ends_at' j, b.trial_ends_at between now() + interval '1 month' - interval '1 minute' and now() + interval '1 month' + interval '1 minute' te from org_billing b where org_id in ($1, $2) order by 1", [orgT, orgR]);
        const same = cmp.length === 2 && JSON.stringify(cmp[0].j) === JSON.stringify(cmp[1].j) && cmp[0].te && cmp[1].te;
        check("(d) テスターの行＝手順書の SQL の後の行と同じ（status・契約・数量など・trial_ends_at はどちらも今から 1 か月）", same, JSON.stringify(cmp));
        const w1 = (await q("select public.billing_writable_of($1) w", [orgT]))[0].w;
        await q("update public.org_billing set trial_ends_at = now() - interval '1 day' where org_id in ($1, $2)", [orgT, orgR]);
        const w2 = (await q("select public.billing_writable_of($1) a, public.billing_writable_of($2) b", [orgT, orgR]))[0];
        await q("update public.org_billing set status = 'trialing' where org_id = $1", [orgR]);
        const w3 = (await q("select public.billing_writable_of($1) w", [orgR]))[0].w;
        check("(d) billing_writable_of＝テスターは期限を過ぎても書ける（期限なし）・お試しは期限で止まる（対照）", w1 === true && w2.a === true && w2.b === true && w3 === false, JSON.stringify({ w1, w2, w3 }));
      } else check("(d) テスターの行の比べ", false, rd10.err ?? "");
      // 相談役 ⑤：招待の後・作成の前に route が落ちた＝auth のユーザーだけが残った状態（ow4＝users の行なし）から、もう一度追加
      const ew4 = await emailOf(ow4);
      const rd8 = await sp("d8", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 7', '店', 'bar', $2, null, null, false)", [op, ew4]));
      check("(d) 残った auth・route が id を渡せない（null）＝bad owner auth", !rd8.ok && /bad owner auth/.test(rd8.err), rd8.err ?? "");
      const rd9 = await sp("d9", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 7', '店', 'bar', $2, $3, null, false) j", [op, ew4, ow4]));
      check("(d) 残った auth・同じ id を渡す＝作れる（dup email にならない）", rd9.ok, rd9.err ?? "");
      // (d) 途中の失敗で 0 行（users の auth id の重なりで落とす）
      await back();
      await q("insert into users (org_id, auth_user_id, email, name) select org_id, $1, 'nox-verify-ops-other@example.invalid', '試走' from users where auth_user_id = $2", [ow3, demoOwner]);
     
      const before7 = (await q("select count(*)::int n from orgs where name = 'NOX-CHECK-検査 5'"))[0].n;
      const rd7 = await sp("d7", () => q("select public.ops_org_create($1, 'NOX-CHECK-検査 5', '店', 'bar', $2, $3, null, false)", [op, e3, ow3]));
      const after7 = (await q("select count(*)::int n from orgs where name = 'NOX-CHECK-検査 5'"))[0].n;
      check("(d) 途中（users の作成）で失敗＝会社も店も残らない", !rd7.ok && before7 === 0 && after7 === 0, rd7.err ?? "");
      // (e) 経路
      if (org1) {
        const re1 = await sp("e1", () => q("select public.ops_org_set_agency_code($1, $2, 'bwp-2', '付け替えの確かめ')", [op, org1]));
        const au = (await q("select (select count(*)::int from ops_audit_logs where org_id=$1 and action='ops.agency_code' and before_json->>'agency_code'='BWP-TRIAL' and after_json->>'agency_code'='bwp-2') o, (select count(*)::int from audit_logs where org_id=$1 and action='ops.agency_code' and actor_ops_id=$2) a, (select agency_code from orgs where id=$1) c", [org1, op]))[0];
        check("(e) 経路を直す＝前と後は運営の監査だけ（店の監査 0＝相談役 ②）・大文字小文字そのまま", re1.ok && au.o === 1 && au.a === 0 && au.c === "bwp-2", re1.err ?? JSON.stringify(au));
        const re2 = await sp("e2", () => q("select public.ops_org_set_agency_code($1, $2, null, null)", [op, org1]));
        check("(e) 経路を外す＝直販（null）", re2.ok && (await q("select agency_code, agency_code_source from orgs where id=$1", [org1]))[0].agency_code === null, re2.err ?? "");
        const re3 = await sp("e3", () => q("select public.ops_org_set_agency_code($1, $2, $3, null)", [op, org1, "x".repeat(41)]));
        check("(e) 41 字＝bad code", !re3.ok && /bad code/.test(re3.err), re3.err ?? "");
        const demoOrg = (await q("select id from orgs where name='NOX-DEMO-MUSE'"))[0].id;
        const re4 = await sp("e4", () => q("select public.ops_org_set_agency_code($1, $2, 'x', null)", [op, demoOrg]));
        check("(e) デモの会社＝demo", !re4.ok && /demo/.test(re4.err), re4.err ?? "");
        // (f) 導入の状態
        const rf = await sp("f1", () => q("select public.ops_onboarding_set($1, $2, 'done')", [op, org1]));
        const st = (await q("select onboarding_state, onboarding_done_by, onboarding_done_kind from orgs where id=$1", [org1]))[0];
        check("(f) 導入完了にする＝完了の人と時刻と行い手（ops）", rf.ok && st.onboarding_state === "done" && st.onboarding_done_by === op && st.onboarding_done_kind === "ops", rf.err ?? JSON.stringify(st));
        const rf2 = await sp("f2", () => q("select public.ops_onboarding_set($1, $2, 'onboarding')", [op, org1]));
        const st2 = (await q("select onboarding_state from orgs where id=$1", [org1]))[0].onboarding_state;
        check("(f) 導入完了→導入中は拒否＝cannot reopen（相談役 ①）", !rf2.ok && /cannot reopen/.test(rf2.err) && st2 === "done", rf2.err ?? "通った");
        const rf3 = await sp("f3", () => q("select public.ops_onboarding_set($1, $2, 'done')", [op, org1]));
        check("(f) 完了→完了＝何もしない（通る）", rf3.ok, rf3.err ?? "");
        // (g) 招待の出し直し
        const rg = await sp("g1", () => q("select public.ops_invite_logged($1, $2, 'email') e", [op, org1]));
        check("(g) 未受諾＝出し直しの監査とメールを返す", rg.ok && rg.r[0].e === e1.toLowerCase(), rg.err ?? "");
        await back(); await q("update auth.users set last_sign_in_at = now() where id = $1", [ow1]);
        const rg2 = await sp("g2", () => q("select public.ops_invite_logged($1, $2, 'email')", [op, org1]));
        check("(g) 受諾済み＝accepted", !rg2.ok && /accepted/.test(rg2.err), rg2.err ?? "");
      }
      await back();
      // (t) ★0311（束 OPSTESTER）テスターの印＝役ごとの「できる・できない」（本番に 0311 が無い間は飛ばす）
      const hasT = (await q("select to_regprocedure('public.ops_org_set_tester(uuid, uuid, boolean)') is not null h"))[0].h === true;
      if (!hasT) console.log("  (t) ops_org_set_tester が本番に無い（0311 の前）＝飛ばす");
      else if (org1) {
        const sup = await mk("sup"); await q("insert into public.ops_operators (auth_user_id, email, name, role) values ($1, $2, '試走 担当', 'ops_support')", [sup, await emailOf(sup)]);
        const st = async () => (await q("select status, stripe_subscription_id is null nosub, (select count(*)::int from ops_audit_logs where org_id = $1 and action = 'ops.org.tester') n, (select count(*)::int from audit_logs where org_id = $1 and action = 'ops.org.tester') s from org_billing where org_id = $1", [org1]))[0];
        const s0 = await st();
        for (const [role, sub, tag] of [["anon", null, "anon"], ["authenticated", demoOwner, "店のオーナー"]] as const) {
          await asRole(role, sub);
          const r = await sp("k0", () => q("select public.ops_org_set_tester($1, $2, true)", [op, org1]));
          check(`(t) ${tag}＝ops_org_set_tester は permission denied`, !r.ok && /permission denied for function/.test(r.err), r.err || "通った");
          await back();
        }
        const rk1 = await sp("k1", () => q("select public.ops_org_set_tester($1, $2, true)", [sup, org1]));
        const rk2 = await sp("k2", () => q("select public.ops_org_set_tester($1, $2, true)", [demoOwner, org1]));
        const rk3 = await sp("k3", () => q("select public.ops_org_set_tester($1, $2, null)", [op, org1]));
        check("(t) 運営の担当・運営者でない id＝forbidden・印 null＝bad tester・行は同じ", !rk1.ok && /forbidden/.test(rk1.err) && !rk2.ok && /forbidden/.test(rk2.err) && !rk3.ok && /bad tester/.test(rk3.err) && JSON.stringify(await st()) === JSON.stringify(s0), [rk1.err, rk2.err, rk3.err]);
        const rk4 = await sp("k4", () => q("select public.ops_org_set_tester($1, $2, true)", [op, org1])); const s4 = await st();
        const rk5 = await sp("k5", () => q("select public.ops_org_set_tester($1, $2, true)", [op, org1])); const s5 = await st();
        check("(t) 運営の管理者＝付ける（trialing → active）・同じ値は何もしない・運営の監査 1 行・店の監査 0", s0.status === "trialing" && rk4.ok && s4.status === "active" && s4.n === 1 && s4.s === 0 && rk5.ok && s5.n === 1, [rk4.err, rk5.err, s4, s5]);
        const kd = await sp("k6", () => q("select kind from public.ops_org_list($1) where org_id = $2", [op, org1]));
        check("(t) NOX-CHECK- の会社は印を付けても一覧の札は verify のまま（札の分け方は名前が先＝0202e）", kd.ok && kd.r[0]?.kind === "verify", kd.err || kd.r);
        const rk7 = await sp("k7", () => q("select public.ops_org_set_tester($1, $2, false)", [op, org1])); const s7 = await st();
        const te = (await q("select trial_ends_at > now() + interval '27 days' and trial_ends_at < now() + interval '32 days' t from org_billing where org_id = $1", [org1]))[0].t;
        check("(t) 外す＝trialing・期限は今＋1 か月・監査 2 行", rk7.ok && s7.status === "trialing" && te === true && s7.n === 2, [rk7.err, s7]);
        const demoOrg2 = (await q("select id from orgs where name='NOX-DEMO-MUSE'"))[0].id;
        const rk8 = await sp("k8", () => q("select public.ops_org_set_tester($1, $2, true)", [op, demoOrg2]));
        check("(t) デモ＝demo", !rk8.ok && /demo/.test(rk8.err), rk8.err || "通った");
      }
      // (h) 柵のトリガ
      const rh1 = await sp("h1", () => q("insert into users (org_id, auth_user_id, email, name) select org_id, $1, 'nox-verify-ops-op@example.invalid', 'x' from users where auth_user_id = $2", [op, demoOwner]));
      check("(h) 運営者の auth id で users を作る＝拒否", !rh1.ok && /operator cannot be a store user/.test(rh1.err), rh1.err ?? "");
      const rh2 = await sp("h2", () => q("insert into ops_operators (auth_user_id, email) values ($1, 'x')", [demoOwner]));
      check("(h) 店のユーザーを運営者にする＝拒否", !rh2.ok && /store user cannot be an operator/.test(rh2.err), rh2.err ?? "");
      // (i) 無効にした運営者
      await q("update ops_operators set is_active = false where auth_user_id = $1", [op]);
     
      const ri = await sp("i1", () => q("select * from public.ops_org_list($1)", [op]));
      check("(i) 無効にした運営者＝forbidden", !ri.ok && /forbidden/.test(ri.err), ri.err ?? "");
      await back();
      // (j) TRUNCATE が通らない（authenticated）
      await asRole("authenticated", demoOwner);
      const rj = await sp("j1", () => q("truncate public.ops_audit_logs"));
      check("(j) authenticated の TRUNCATE＝permission denied", !rj.ok && /permission denied/.test(rj.err), rj.err ?? "");
      await back();
  } finally {
    await q("rollback");
  }
  const after = await fp();
  check("o6(z) 恒久変更 0（関数・表・orgs と audit_logs の列の数が前と同じ）", after.f === before.f && after.t === before.t && after.cols === before.cols, { before, after });
  const left = (await q("select (select count(*)::int from auth.users where email like 'nox-verify-ops-%') u, (select count(*)::int from orgs where name like 'NOX-CHECK-検査%') o"))[0];
  check("o6(z) 検査の auth ユーザーと会社が残っていない", left.u === 0 && left.o === 0, left);
  await c.end();
}

// ★門 6（相談役 12/11 15:20）: 確かめの会社 NOX-RUN- も検証用（verify）に読み替える・デモはデモのまま・4 つのページが opsRowsOf で受ける
{
  const R = (org_name: string, kind: string) => ({ org_name, kind }) as unknown as Parameters<typeof opsRowsOf>[0];
  const k = (n: string, kd: string) => opsRowsOf([R(n, kd)])[0].kind;
  const pages = ["app/ops/page.tsx", "app/ops/orgs/page.tsx", "app/ops/orgs/[id]/page.tsx", "app/ops/orgs/[id]/assist/page.tsx"].map(rd);
  check("o8 NOX-RUN- の会社は検証用（一覧で既定で隠す）・ほかの名とデモは変えない・4 つのページが opsRowsOf で受ける",
    k("NOX-RUN-HOST", "active") === "verify" && k("NOX-RUN-X", "trial") === "verify" && k("NOX-RUN-D", "demo") === "demo" && k("TEST CLUB", "active") === "active"
    && k("NOX-RUNNER", "active") === "active" && opsRowsOf(null).length === 0 && pages.every((p) => p.includes("opsRowsOf(") && !p.includes("as OpsOrgRow[]")));
}
dbSection().then(() => {
  if (fails.length) { console.error(`✗ verify:nox-ops 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log("運営コンソール 版 1: 入口の判定・画面と API の柵・旗・表示・追加の欄・版 1 に入れないもの・DB（anon／店のオーナーは通らない・運営者でない id は forbidden・一覧・追加・経路・導入の状態・出し直し・柵のトリガ・無効の運営者・TRUNCATE・恒久変更 0）");
  console.log(`verify:nox-ops OK (${pass} checks)`);
}).catch((e) => { console.error("✗ verify:nox-ops", (e as Error).message); process.exit(1); });
