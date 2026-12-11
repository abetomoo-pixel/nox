/*
 * verify:nox-help-entry — ヘルプの入口（2 本目・相談役 12/10 18:15 の夜便・下書きの CC・DB 不触・env 不要）。package.json の chain には入れていない（f0 の数は動かない）。
 *   e(1) 入口の字は決めのまま「使い方を見る（ヘルプ）」・記事は別のタブ（target=_blank・rel=noopener）
 *   e(2) 画面ごとの記事＝束の screen_map の 3 本まで・?tab= の札・親のパス・0 本の画面・壊れた束
 *   e(3) 「？」の置き場＝店の殻（本人として入っている店の端末では出さない）・キャストのマイページ・初期設定（待ちの画面も）。店の端末（/kiosk）と運営の画面（/ops）には無い
 *   e(4) 初期設定の STEP 2〜8 の入口＝出すのは束にある記事だけ・短い記事（256〜262）が束に入ったら先に選ぶ・HELP_SETUP_PUBLIC_IDS は束と合う
 *   e(5) ログイン・パスワードの変更の画面の入口（別のタブ）・/help はパスワードの変更の柵の外
 *   e(6) 0 本の画面の窓は「すべての記事を見る」だけ（見出しを出さない）・窓のボタンは中央（右寄せにしない）・字は折り返さない
 *   ★版 2（相談役 12/10 19:20）: e(1c) 別のタブの印「↗」をやめて字「（別のタブ）」・e(2f) screen_map の記事に「役」があれば今の人の役で絞る（無ければ今のまま）・e(3e) 殻とマイページと初期設定は役を渡す
 *   ★版 3（相談役 12/10 19:30）: e(1d) 入口の 1 行（ログイン・パスワードの変更・初期設定の STEP）は「使い方を見る（ヘルプ・別のタブ）」の 1 つの括弧（後ろに「（別のタブ）」を足さない）
 *   e(7) 右上の島（help-head）＝ログインしていない「ログイン」・ログイン中「画面に戻る」・会社の無い人は出さない（AIQ 版 1d と同じ形）
 */
import fs from "node:fs";
import { HELP_ENTRY_LABEL, HELP_ENTRY_LABEL_NEWTAB, HELP_ENTRY_ALL, HELP_ENTRY_NEWTAB, HELP_ROLE_JA, HELP_NEWTAB_PROPS, HELP_SETUP_STEP_ARTICLES, HELP_SETUP_PUBLIC_IDS, helpScreenArticlesOf, helpSetupStepArticleOf } from "../lib/nox/help/entry";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const src = (p: string) => fs.readFileSync(p, "utf8");
const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${dir}/${e.name}`] : []));

// e(1)
check("e(1) 入口の字は決めのまま", HELP_ENTRY_LABEL === "使い方を見る（ヘルプ）" && HELP_ENTRY_ALL === "すべての記事を見る");
check("e(1b) 記事は別のタブで開く", HELP_NEWTAB_PROPS.target === "_blank" && /noopener/.test(HELP_NEWTAB_PROPS.rel));

check("e(1c) 別のタブの字＝「（別のタブ）」（↗ は使わない）", HELP_ENTRY_NEWTAB === "（別のタブ）" && !/↗/.test(src("lib/nox/help/entry.ts") + src("components/nox/help/help-newtab.tsx") + src("components/nox/help/help-entry.tsx")));

const nt = src("components/nox/help/help-newtab.tsx");
check("e(1d) 入口の 1 行は 1 つの括弧「使い方を見る（ヘルプ・別のタブ）」・bare で後ろに足さない（ログイン・パスワードの変更・初期設定の STEP）", HELP_ENTRY_LABEL_NEWTAB === "使い方を見る（ヘルプ・別のタブ）"
  && nt.includes("{!bare && <span") && nt.includes('className="nox-link" bare>{HELP_ENTRY_LABEL_NEWTAB}</HelpNewTabLink>')
  && ["app/login/page.tsx", "app/auth/change-password/page.tsx"].every((f) => / bare>\{HELP_ENTRY_LABEL_NEWTAB\}<\/HelpNewTabLink>/.test(src(f)) && !src(f).includes("{HELP_ENTRY_LABEL}</HelpNewTabLink>")));

// e(2)
const map = JSON.parse(src("docs/manual/build/screen_map.json"));
const ids = (p: string, s = "") => helpScreenArticlesOf(map, p, s).map((a) => a.id).join();
check("e(2) 画面の記事は 3 本まで", (map.画面 as { 記事: unknown[] }[]).every((_, i) => helpScreenArticlesOf(map, (map.画面[i].画面 as string).split("?")[0]).length <= 3));
check("e(2b) /dashboard は束の 3 本", ids("/dashboard") === (map.画面 as { 画面: string; 記事: { id: number }[] }[]).find((r) => r.画面 === "/dashboard")!.記事.slice(0, 3).map((a) => a.id).join());
check("e(2c) ?tab= の札が合う時だけ札の画面（★門 6：記事 141 の飛び先は ?tab=backs＝食い違い 449）", ids("/master/cast-comp/plan", "?tab=backs") === "141" && ids("/master/cast-comp/plan") !== "141");
check("e(2d) 当たらない時は親のパス・どこにも無ければ 0 本", ids("/master/products/abc") === ids("/master/products") && ids("/zzz/yyy") === "");
check("e(2e) 壊れた束は 0 本", helpScreenArticlesOf(null, "/dashboard").length === 0 && helpScreenArticlesOf({ 画面: "x" }, "/dashboard").length === 0);

const rm = { 画面: [{ 画面: "/mine", 記事: [{ id: 80, 問い: "写真", 役: ["オーナー", "店長"] }, { id: 221, 問い: "明細", 役: ["オーナー", "店長", "キャスト"] }, { id: 210, 問い: "客" }, { id: 9, 問い: "四", 役: ["キャスト"] }] }] };
const rids = (role: "owner" | "manager" | "staff" | "cast" | null) => helpScreenArticlesOf(rm, "/mine", "", role).map((a) => a.id).join();
check("e(2f) 役があれば絞る（キャストに店長向けを出さない）・役の無い記事は出す・役の分からない人は絞らない・絞ってから 3 本", rids("cast") === "221,210,9" && rids("owner") === "80,221,210" && rids(null) === "80,221,210" && Object.values(HELP_ROLE_JA).join() === "オーナー,店長,スタッフ,キャスト");

// e(3)
const manage = src("app/(manage)/layout.tsx");
check("e(3) 店の殻＝本人として入っている店の端末では出さない", manage.includes("{!kioskPersonOn && <HelpEntry role={role as string} />}"));
check("e(3b) キャストのマイページ", src("app/mine/layout.tsx").includes("<HelpEntry role={role as string} />"));
check("e(3c) 初期設定（完了画面も同じ帯）と待ちの画面", src("app/(manage)/setup/setup-wizard.tsx").includes('<HelpEntry variant="setup" role={isOwner ? "owner" : null} />') && src("app/(manage)/setup/setup-waiting.tsx").includes('<HelpEntry variant="setup" />'));
check("e(3d) 店の端末（/kiosk）と運営の画面（/ops）には無い", [...walk("app/kiosk"), ...walk("app/ops")].every((f) => !/help-entry|HelpEntry/.test(src(f))));
check("e(3e) 殻・マイページ・初期設定は役を渡す（待ちの画面は渡さない＝絞らない）", manage.includes("<HelpEntry role={role as string} />") && src("app/mine/layout.tsx").includes("<HelpEntry role={role as string} />") && src("app/(manage)/setup/setup-wizard.tsx").includes('<HelpEntry variant="setup" role={isOwner ? "owner" : null} />'));

// e(4)
const bundle = JSON.parse(src("docs/manual/build/index.json")) as { 記事: { id: number }[] };
const pub = new Set(bundle.記事.map((a) => a.id));
check("e(4) HELP_SETUP_PUBLIC_IDS は全部束にある", [...HELP_SETUP_PUBLIC_IDS].every((i) => pub.has(i)));
check("e(4b) 束にある短い記事・引く記事は HELP_SETUP_PUBLIC_IDS に入っている（束が増えたら足す）", Object.values(HELP_SETUP_STEP_ARTICLES).flatMap((s) => [s.short, s.related ?? 0]).filter((i) => pub.has(i)).every((i) => HELP_SETUP_PUBLIC_IDS.has(i)));
check("e(4c) 短い記事が束にあれば先に・無ければ引く記事・どちらも無ければ出さない", helpSetupStepArticleOf(3, new Set([257, 7])) === 257 && helpSetupStepArticleOf(3, new Set([7])) === 7 && helpSetupStepArticleOf(3, new Set()) === null && helpSetupStepArticleOf(1, new Set([1])) === null);
check("e(4d) STEP 2〜8 の見出しの下に 7 か所", (src("app/(manage)/setup/setup-wizard.tsx").match(/<HelpSetupStepLink step=\{[2-8]\} \/>/g) ?? []).length === 7);

// e(5)
check("e(5) ログイン・パスワードの変更の入口は別のタブの部品", src("app/login/page.tsx").includes('<HelpNewTabLink href="/help"') && src("app/auth/change-password/page.tsx").includes('<HelpNewTabLink href="/help"'));
check("e(5b) /help はパスワードの変更の柵の外", /"\/help"/.test(src("lib/nox/auth/must-change.ts")));

// e(6)
const ent = src("components/nox/help/help-entry.tsx");
check("e(6) 0 本の画面は見出しを出さない", ent.includes("{arts.length > 0 && <h2>{HELP_ENTRY_TITLE}</h2>}"));
check("e(6b) 窓のボタンは中央・字は折り返さない", /\.nox-help-entry-all \{[^}]*justify-content: center/.test(ent) && /\.nox-help-entry-close \{[^}]*justify-content: center/.test(ent)
  && /\.nox-help-entry-all a \{[^}]*white-space: nowrap/.test(ent) && /\.nox-help-entry-close button \{[^}]*white-space: nowrap/.test(ent) && !/justify-content: flex-end|margin-left: auto/.test(ent.split("HELP_ENTRY_CSS")[1]?.split("`;")[0] ?? ""));
check("e(6c) 束の screen_map はログインの画面へ配らない（軽い部品と分けた）", !/screen_map/.test(src("components/nox/help/help-newtab.tsx")) && !/help-entry"/.test(src("app/login/page.tsx")));

// e(7)
const head = src("components/nox/help/help-head.tsx");
check("e(7) 右上の島＝login／back／none", head.includes('if (head === "none") return null;') && head.includes('head === "back" ? HELP_BACK_LINK : HELP_LOGIN_LINK') && src("app/help/page.tsx").includes("headerRight={<HelpHead />}") && src("app/help/[id]/page.tsx").includes("headerRight={<HelpHead />}"));

if (fails.length) { console.error(`✗ verify:nox-help-entry 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help-entry OK (${pass} checks)`);
