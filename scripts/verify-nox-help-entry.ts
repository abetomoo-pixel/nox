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
import { HELP_ENTRY_LABEL, HELP_ENTRY_LABEL_NEWTAB, HELP_ENTRY_ALL, HELP_ENTRY_NEWTAB, HELP_ROLE_JA, HELP_NEWTAB_PROPS, HELP_SETUP_STEP_ARTICLES, HELP_SETUP_PUBLIC_IDS, helpScreenArticlesOf, helpScreenQaMapOf, helpSetupStepArticleOf, helpEntryHrefOf, helpScreenQaOf, HELP_SCREEN_QA_TOP, HELP_TOP_HREF } from "../lib/nox/help/entry";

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
// ★字の便 1（Agoora 12/14・7-6 の決め）: 右の窓をやめ /help?from を別のタブで開く。/help の頭は今の画面の問だけ（親へ落ちない・無ければ節ごと出さない）
check("e(6) 帯の［？］は /help（?from なし）を別のタブで開く a（窓・portal・/help/screens の読みを持たない）＝ヘルプの窓 段 1", ent.includes("<a href={HELP_TOP_HREF} {...HELP_NEWTAB_PROPS}") && HELP_TOP_HREF === "/help"
  && !/helpEntryHrefOf|createPortal|role="dialog"|\/help\/screens/.test(ent) && HELP_NEWTAB_PROPS.target === "_blank");
check("e(6b) 今の画面の渡し方＝店の中の道と ?tab= など（外の道・/help・形の違う字は渡さない）", helpEntryHrefOf("/register") === "/help?from=%2Fregister" && helpEntryHrefOf("/shift", "?tab=make&step=1") === "/help?from=%2Fshift%3Ftab%3Dmake%26step%3D1"
  && helpEntryHrefOf("/shift", "?x=<a>") === "/help?from=%2Fshift" && helpEntryHrefOf("/help/3") === "/help" && helpEntryHrefOf("//evil.example") === "/help" && helpEntryHrefOf("/master/products/") === "/help?from=%2Fmaster%2Fproducts");
const qm = { 画面: [{ 画面: "/register", 問: ["NX-0001", "NX-0002", "NX-0001", "bad"] }, { 画面: "/shift?tab=make", 問: ["NX-0010"] }, { 画面: "/shift", 問: ["NX-0011"] }] };
check("e(6d) この画面の問＝その画面の行だけ（親の画面へ落ちない＝別の話の問を出さない）・札の合う行が先・表が無い／行が無い時は []（節ごと出さない）・5 問＋すべて見る",
  helpScreenQaOf(qm, "/register").join() === "NX-0001,NX-0002" && helpScreenQaOf(qm, "/register/123").length === 0 && helpScreenQaOf(qm, "/shift?tab=make").join() === "NX-0010" && helpScreenQaOf(qm, "/shift?tab=x").join() === "NX-0011"
  && helpScreenQaOf(null, "/register").length === 0 && helpScreenQaOf({}, "/register").length === 0 && helpScreenQaOf(qm, null).length === 0 && HELP_SCREEN_QA_TOP === 5);
// ★ヘルプの窓 段 1（相談役 12/14 夜）: /help の頭の「この画面の質問」の節は外した（route は残す＝窓が使う）
check("e(6g) /help の頭に「この画面の質問」の節が無い・/help/screen-qa の route は在る", !/data-help-screen-qa|fetchHelpScreenQa|screenQa/.test(src("components/nox/help/help-index.tsx")) && fs.existsSync("app/help/screen-qa/route.ts"));
// ★相談役 12/14 夕：道 → 問＝screen_map.json の各行の「問」（screen_qa.json は無い）・NX → 塊＝qa_chunk_of.json（{ 作った日, 塊: { NX: NN } }）
{
  const smap = JSON.parse(src("docs/manual/build/screen_map.json")) as { 画面: { 画面: string; 問?: unknown }[] };
  const built = helpScreenQaMapOf(smap), withQ = smap.画面.filter((r) => Array.isArray(r.問));
  const rq = src("app/help/screen-qa/route.ts");
  check("e(6e) /help/screen-qa は screen_map.json の「問」を返す（screen_qa.json を読まない）・問を持つ行は全部 NX-dddd・形は前と同じ", rq.includes('"docs/manual/build/screen_map.json"') && !/readFileSync\([^)]*screen_qa\.json/.test(rq) && rq.includes("helpScreenQaMapOf(src)")
    && built.画面.length === withQ.length && withQ.length >= 30 && withQ.every((r) => (r.問 as unknown[]).every((x) => typeof x === "string" && /^NX-\d{4}$/.test(x)))
    && helpScreenQaMapOf(null).画面.length === 0 && helpScreenQaMapOf({ 画面: [{ 画面: "/a", 問: ["NX-0001", "NX-0001", "x"] }, { 画面: "/b" }] }).画面.map((r) => r.画面 + ":" + r.問.join()).join() === "/a:NX-0001"
    && helpScreenQaOf(built, "/analytics").length > 0, { rows: withQ.length, built: built.画面.length });
  const cof = JSON.parse(src("docs/manual/build/qa_chunk_of.json")) as { 作った日: string; 塊: Record<string, string> };
  const list = JSON.parse(src("docs/manual/build/qa_list.json")) as { 問: [string, string, ...unknown[]][] };
  const nxList = list.問.filter((q) => /^NX-/.test(q[0]));
  const bad = nxList.filter((q) => cof.塊[q[0]] !== q[1]).map((q) => q[0]);
  const extra = Object.keys(cof.塊).filter((k) => !nxList.some((q) => q[0] === k));
  const orphan = withQ.flatMap((r) => (r.問 as string[]).filter((x) => !(x in cof.塊)));
  check("e(6f) NX → 塊（qa_chunk_of.json）が軽い一覧（qa_list.json の番号と分け方）と 1 つ残らず合う・画面の問は全部 塊 に在る・塊の字は 2 桁", Object.keys(cof.塊).length === nxList.length && bad.length === 0 && extra.length === 0 && orphan.length === 0
    && Object.values(cof.塊).every((v) => /^\d{2}$/.test(v)), { n: Object.keys(cof.塊).length, list: nxList.length, bad: bad.slice(0, 5), extra: extra.slice(0, 5), orphan: orphan.slice(0, 5) });
}
// ★字の便 1（判定 6・21）: 箇所ごとの［？］（HelpQ）
{
  const hq = src("components/nox/help/help-q.tsx"), sp = src("lib/nox/help/spots.ts");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { HELP_SPOTS, helpSpotNxOf } = require("../lib/nox/help/spots") as typeof import("../lib/nox/help/spots");
  const uses = [...walk("app"), ...walk("components")].map((p) => src(p)).join("\n");
  const spotsUsed = [...uses.matchAll(/<HelpQ spot="([a-z_.]+)"/g)].map((m) => m[1]);
  check("e(7) 箇所の［？］＝番号が無い箇所は今の ⓘ のまま（表が無くても落ちない）・番号は表から（形の違う番号は無いと同じ）・答えはその場の窓（画面を離れない）", hq.includes("if (!no) return children ? <><style dangerouslySetInnerHTML={{ __html: HELP_Q_CSS }} />{row ? <InfoTipRow word={word ?? \"説明\"} label={label === HELP_Q_LABEL ? word ?? \"説明\" : label} row={row}>{children}</InfoTipRow> : <InfoTip gold word={word}>{children}</InfoTip>}</> : null;") /* ★言葉の便: 行の下に開く形を足した */ /* ★便 11 紙 A（相談役 12/17 15:33 の 2）: 番号が無い時の ⓘ も金の枠の字つき */
    && helpSpotNxOf("store.retention") === "NX-0063" && helpSpotNxOf("store.name") === null && helpSpotNxOf("x.y") === null && helpSpotNxOf(undefined) === null && helpSpotNxOf("a", { a: "NX-12" }) === null
    && hq.includes("<HelpWin kind=") && !/router\.push|location\.href =/.test(hq) && spotsUsed.length > 0 && spotsUsed.every((k) => k in HELP_SPOTS) && !/^import[^\n]*docs\/manual/m.test(sp));
  check("e(7b) 店の端末（/kiosk・本人セッション）の答えの窓は「問い合わせる」と「すべての記事を見る」を出さない（判定 6）・LINE の箱も出さない", hq.includes('window.location.pathname.startsWith("/kiosk") || !!el?.closest(' + "'[data-kiosk-person=\"1\"]')") && hq.includes("{!kiosk && (") && hq.indexOf("{!kiosk && (") < hq.indexOf("data-help-q-inquiry") && hq.indexOf("{!kiosk && (") < hq.indexOf("data-help-q-all") && hq.includes("kiosk={kiosk} />"));
  // ★字の便 1（相談役 12/14 の決め 1・3）: 箇所の番号はマニュアル用 CC の紙（箇所の［？］の当て_2026-12-14.md 2 節）から取る・判定 21 (イ)＝範囲は断りの字・既定値と今の値は欄の下の状態
  const spp = src("app/(manage)/master/store-profile-panel.tsx"), ttp = src("app/(manage)/master/trial-terms-panel.tsx"), prp = src("app/(manage)/master/punch-rules-panel.tsx");
  check("e(7d) 番号は紙の 2 節どおり（2-3 0063・2-4 0296・2-9 0332・2-18 0207・2-28 0368・2-32 0241・2-33 0244・2-39 0217／2-10 時給・2-12 体入中のバック・2-29 は番号なし）・範囲と既定は ⓘ から外して断りと状態へ",
    ["store.retention:NX-0063", "store.okuri_base:NX-0296", "store.payday:NX-0332", "store.tax_view:NX-0207", "mine.ranking:NX-0368", "mine.shift_request_mode:NX-0241", "mine.off_deadline:NX-0244", "stock.count:NX-0217"].every((p) => { const [k, v] = p.split(":"); return helpSpotNxOf(k) === v; })
    && [helpSpotNxOf("trial.wage"), helpSpotNxOf("trial.back"), helpSpotNxOf("mine.ranking_show_others")].every((v) => v === null) && Object.values(HELP_SPOTS).filter(Boolean).length === 93 /* ★便 7（相談役 12/17 08:32・表 J）: shift.band_unset に NX-0644 で 92→93 */ /* ★便 5（Agoora 12/16 14:28 の案 1）: 譲渡の spot（NX-0638）を消して 93→92（載せ直し 12/16 2 回目）*/ /* ★便 4（相談役 12/16 D）: report.new_repeat に NX-0538 で 92→93（載せ直し 12/16）*/ /* ★0321 (イ)（相談役 12/15）: payroll.reopen_flow に NX-0642: 91→92 */ /* ★字の便 3（12/15）: 41 鍵＋dashboard.dohan に番号＝49→91 */ /* ★12/15 気づき 2: check.receipt_void で +1 */ /* ★門 17（12/15）: NX-0638 で +1 */ /* ★字の便 2 予約: 3 鍵＝44→47 */ /* ★字の便 2 ボトルキープ: 2 鍵＝42→44 */ /* ★字の便 2 延長の窓: 4 鍵（ext.*）＝38→42 */ /* ★字の便 2 入金の窓: 5 鍵（pay.*）＝33→38 */ /* ★字の便 2 伝票の画面: 20 鍵（check.*）を足した＝13→33 */ /* ★字の便 2: 開卓の窓の 5 鍵（open.*）を足した＝8→13 */
    && ![...(spp + ttp + prp).matchAll(/<HelpQ[^>]*>([^<]*)<\/HelpQ>/g)].some((m) => /〜|既定|必須|文字まで|1 つ以上/.test(m[1])) && !/field\("[a-z_]+", "[^"]+", \d+, "[^"]*(〜|文字まで|必須)/.test(spp)
    && spp.includes('data-field-default="retention">既定 5 年・最終来店日から数えます</span>') && spp.includes('data-field-default="kiosk-idle">既定 10 分</span>') && spp.includes('data-field-state="okuri-unset">未設定（店が締めで金額を決めます）</span>')
    && spp.includes('data-field-state="payday">締め日は月末（固定）</span>') && spp.includes('data-pay-cash-always="1">（常に ON）</span>') && spp.includes('data-field-required="1">必須</span>') && ttp.includes("<span style={label}>体入の出勤日数</span>") && prp.includes('data-field-state="wifi-ip">いまの IP：'));
  check("e(7c) ⓘ（InfoTip・InfoNote）を店の画面で直に使わない（HelpQ を通す）", ![...walk("app")].some((p) => /<InfoTip[ >]|<InfoNote[ >]/.test(src(p))));
}
check("e(6c) 束の screen_map はログインの画面へ配らない（軽い部品と分けた）", !/screen_map/.test(src("components/nox/help/help-newtab.tsx")) && !/help-entry"/.test(src("app/login/page.tsx")));

// e(7)
const head = src("components/nox/help/help-head.tsx");
check("e(7) 右上の島＝login／back／none", head.includes('if (head === "none") return null;') && head.includes('head === "back" ? HELP_BACK_LINK : HELP_LOGIN_LINK') && src("app/help/page.tsx").includes("headerRight={<HelpHead />}") && src("app/help/[id]/page.tsx").includes("headerRight={<HelpHead />}"));

// e(8) ★12/15（マニュアル用 CC の気づき_字の便2の［？］・相談役の頼み 1）
{
  const rb = src("app/(manage)/register/register-board.tsx"), rp = src("app/(manage)/register/reservation-panel.tsx");
  check("e(8) ［？］は答える字の横：割引は見出し「割引・無料」の中・当日の予約は「予約を追加」の横・領収書の取消は「発行済み N枚」の横（括弧は消した）",
    rb.includes('title={<>割引・無料<span data-discount-q="1"><HelpQ spot="check.discount" /></span></>}') && (rb.match(/data-discount-q="1"/g) ?? []).length === 1
    && /予約を追加<\/button>\n\s*<span data-rsv-today-q="1"><HelpQ spot="rsv.today" \/><\/span>/.test(rp) && !rp.includes('<p style={{ margin: 0 }} data-rsv-today-q="1">')
    && rb.includes('計 {yen(issuedSum)}<span data-receipt-void-q="1"><HelpQ spot="check.receipt_void" /></span>') && !rb.includes("個別の取消は「領収書」ページから") && (require("../lib/nox/help/spots") as typeof import("../lib/nox/help/spots")).helpSpotNxOf("check.receipt_void") === "NX-0451");
}

// ★字の便 3 の直し（相談役 12/15 の 2・a〜d）
{
  const db = src("app/(manage)/dashboard/dashboard-board.tsx"), mp = src("app/mine/page.tsx"), p173 = src("lib/nox/register/p173.ts"), rr = src("lib/nox/mine/reservation-request.ts");
  check("j3b(a) 本指名（今月）の［？］は札の右上（★便 C の n 12/19・数の下の sub に置かない）・数の下に「上位5名の合計」（14）", db.includes("<span>本指名（今月）</span>{!allStoresView && <span data-rank-sum-q=\"1\" style={{ marginLeft: \"auto\" }}><HelpQ spot=\"dashboard.rank_sum\" /></span>}</div>") && db.includes("data-rank-sum-sub=\"1\" style={{ fontSize: 14 }}>上位5名の合計</div>") && !/<div className="sub">[^\n]*dashboard\.rank_sum/.test(db));
  check("j3b(b) /mine の頭のレジの行は 4 つとも状態の短い字＋［？］（NX-0487）・括弧の説明を出さない", ["レジ：店が使わない", "レジ：許可なし", "レジ：店の端末だけ", "レジ：出勤後"].every((x) => p173.includes(`"${x}"`)) && mp.includes("{regNav.reason ? <><b style={{ color: \"var(--v2-text)\" }}>{CAST_MINE_REGISTER_STATE[regNav.reason]}</b><HelpQ spot=\"mine.register\" /></> : regNav.note}"));
  check("j3b(c) 担当客の行は括弧を消した", rr.includes("export const RSV_REQ_EMPTY = \"担当客がいないため申請できません\";"));
  check("j3b(d) 帳票で残す字は濃い字（var(--ink)・/r は #333）", mp.includes("<p style={{ ...noteP, marginTop: 6, color: \"var(--ink)\" }}>{ms.payslip_visibility === \"net_only\"") && mp.includes("style={{ ...noteP, marginTop: 4, color: \"var(--ink)\" }} data-mine-break-total=\"1\"")
    && !src("components/payslip-slip.tsx").includes("color: \"var(--sub)\", lineHeight: 1.6, padding: \"4px 0\" }} data-pay-twice-note") && src("components/nox/kintai-row.tsx").includes("textAlign: \"left\", color: \"var(--ink)\" }} data-kintai-break-not-counted")
    && src("app/(manage)/setup/setup-wizard.tsx").includes("<p style={{ ...note, color: \"var(--ink)\" }} data-setup-trial-note=\"1\">") && !src("app/r/[token]/page.tsx").includes("color: \"#888\", margin: \"16px 0 0\""));
}

// ★字の便 3（Agoora 12/15 の決め：過ぎた日の希望は、キャストの画面に出さない）
{
  const { wishDateLabelOf, upcomingWishesOf, WISH_LIST_EMPTY } = require("../lib/nox/mine/wish-list") as typeof import("../lib/nox/mine/wish-list");
  const wp = src("app/mine/wishes/page.tsx");
  const rows = [{ date: "2026-11-30", id: "a" }, { date: "2026-12-20", id: "b" }, { date: "2026-12-15", id: "c" }, { date: "2027-01-05", id: "d" }, { date: "2026-10-07", id: "e" }];
  check("wl(1) 提出済みは今日（営業日）から先だけ・近い日から（過ぎた日はどの状態でも出さない）・今日は入る", upcomingWishesOf(rows, "2026-12-15").map((r) => r.id).join() === "c,b,d" && upcomingWishesOf(null, "2026-12-15").length === 0);
  check("wl(2) 日付の形：同じ年は「11/30（月）」・年が違えば「2027/1/5（火）」", wishDateLabelOf("2026-11-30", "2026-12-15") === "11/30（月）" && wishDateLabelOf("2027-01-05", "2026-12-15") === "2027/1/5（火）" && wishDateLabelOf("2026-12-15", "2026-12-15") === "12/15（火）");
  check("wl(3) 一覧の読みは今日から先・20 件の上限なし・日付は wishDateLabelOf（提出済みと今日以降のシフトの 2 か所）・0 件の字は 1 つ", wp.includes(".gte(\"date\", bizToday).order(\"date\"), //") && !wp.includes(".order(\"date\", { ascending: false }).limit(20)") && (wp.match(/wishDateLabelOf\(/g) ?? []).length === 2 && !wp.includes("<span style={t.num}>{w.date}</span>") && !wp.includes("<span style={t.num}>{s.date}</span>") && WISH_LIST_EMPTY === "提出なし" && wp.includes("{WISH_LIST_EMPTY}</p>"));
  check("wl(5) 提出の窓のカレンダーも過ぎた日の希望の印を出さない（シフトの印は残す）", src("app/mine/wishes/wish-form.tsx").includes("const w = ymd < today ? undefined : wishOn(ymd);"));
  check("wl(4) 状態は括弧の内訳を出さない（店の操作待ち 等）・1 行（nowrap）・提出済みの見出しの横に［？］NX-0499", !wp.includes("wishStateDetailOf") && !wp.includes("（{d}）") && wp.includes("fontSize: 12, whiteSpace: \"nowrap\" }} data-state={k}>") && wp.includes("<h2 style={title}>提出済み<HelpQ spot=\"mine.wish_flow\" /></h2>"));
}

// ★字の便 3（Agoora 12/16 の iPhone の (c)・相談役 12/16 の 1）: シフト作成の日の窓＝「＋ キャストを追加」は青い塗りの主ボタンで「不足 N/M」の札のすぐ下・時間帯が未設定は主ボタンの下の小さい 1 行（長い字は［？］）・空の字は消した
{
  const sbd = src("app/(manage)/shift/shift-board.tsx"), dap = src("app/(manage)/shift/day-add-panel.tsx");
  const dw = src("app/(manage)/shift/day-win.tsx"); /* ★日の窓の便の張り替え（相談役 12/22 夕の 5〜9） */ 
  check("j3c(1) ★日の窓の便: シフト作成の日の窓は day-win.tsx（見本 v2）＝［＋キャストを追加］は頭（人数の札の下・固定）で一覧より上・必要人数の畳みは一覧の下・shift-board は primary を渡さない", dw.indexOf("data-day-win-add") > dw.indexOf("data-day-win-have") && dw.indexOf("data-day-row=") > dw.indexOf("data-day-win-add") && dw.indexOf("{needFold}<") > dw.indexOf("data-day-row=") && sbd.includes("<DayWin key={selDate}") && !sbd.includes(" primary />"));
  check("j3c(2) primary＝青い塗り（t.btnGold＝--primary-fill）・中央（nox-actions の中）・渡さなければ点線の nox-addc のまま", dap.includes('className={primary ? undefined : "nox-addc"} style={primary ? { ...t.btnGold, minWidth: 220, minHeight: 44 } : undefined}') && dap.includes('<div className="nox-actions" style={{ margin: "6px 0 10px" }} data-day-add="1">'));
  check("j3c(3) 時間帯が未設定は小さい 1 行＋［？］（spot shift.band_unset）・箱（nox-inset）と長い字は日の窓に無い・「この日の割当はありません。下の…」は消した",
    sbd.includes('時間帯別の内訳は未設定<HelpQ spot="shift.band_unset">') && !sbd.includes("この日の割当はありません。下の「＋ キャストを追加」から追加できます。") && sbd.split("いまは1日ぶんの人数だけを見ています").length === 3 /* 今日タブの箱（1 か所）と日の窓の［？］の中（1 か所） */);
}
// ★字の便 3（Agoora 12/16 14:26 の 1）: 押せるカード 4 つの乗せた時＝ヘルプのカードと同じ青い枠・動かない（4 つの :hover より後ろ）
{
  const css = src("app/globals.css"), rule = ".nox-quicktile:hover, .nox-tile:hover, .nox-ccard:hover, .nox-fcard:hover { border-color: var(--primary); transform: none; }";
  const at = css.indexOf(rule), last = Math.max(...[".nox-quicktile:hover {", ".nox-tile:hover {", ".nox-ccard:hover {", ".nox-fcard:hover {"].map((k) => css.slice(0, at).lastIndexOf(k)));
  check("j3h(1) 押せるカード 4 つの乗せた時は青い枠（var(--primary)）で動かない・4 つの :hover より後ろ", at > 0 && last > 0 && css.slice(at + rule.length).split("\n").every((l) => !/^\.nox-(quicktile|tile|ccard|fcard):hover \{/.test(l)) && /\.nox-help-cat:hover \{[^}]*border-color: var\(--primary\)/.test(src("components/nox/help/help-index.tsx")));
}
// ★字の便 3（相談役 12/16 夜 N3）: 納付の表の 390 の横に動く印（続きの側の端に影・字は足さない）
{
  const pt = src("app/(manage)/payroll/payment-tax-panel.tsx"), css = src("app/globals.css");
  check("j3x(1) 納付の表の容器に xshadow・覆い 2 つ（local）と影 2 つ（scroll）", pt.includes('<div className="nox-tablewrap plain xshadow" data-xshadow="1"') && /\.nox-tablewrap\.xshadow \{[^}]*no-repeat local,[^}]*no-repeat local,[^}]*no-repeat scroll,[^}]*no-repeat scroll;/.test(css));
}
// ★字の便 4（食い違い 483・相談役 12/14 夕の案 B）: 勤怠（スタッフ）の人を選ぶ前の表
{
  const sw = src("app/(manage)/staff/staff-work-panel.tsx"), ab = src("app/(manage)/payroll/attendance-board.tsx"), css = src("app/globals.css");
  check("j4(1) daily の名前はリンクの形のボタン（data-staff-work-open）", sw.includes('{daily ? <button type="button" className="nox-link" data-staff-work-open={r.m.id}>{r.name}</button> : r.name}'));
  check("j4(2) 源泉区分の案内は daily では出さない", sw.includes('{scope === "store" && !daily && (') && sw.includes("行を押すと源泉区分・額の指定・社員の控除を入れられます。"));
  check("j4(3) キャストの側と同じ class（nox-link）", ab.includes('className="nox-link" data-kintai-open='));
  check("j4(4) 狭い幅の札の右端に「›」が 1 つ（data-staff-work-more）・広い幅では出さない", (sw.match(/data-staff-work-more="1"/g) ?? []).length === 1 && sw.includes('data-rmore={daily ? "1" : undefined}') && css.includes(".nox-rwrap table tr[data-rmore] .nox-rmore { display: inline;") && css.includes(".nox-rmore { display: none; }"));
}
// ★12/16 夜 N2（スマホの窓の洗い）: 窓を開いている間は html と body の両方を止める（html の overflow-x:hidden で body だけでは後ろが動いた）
{
  const lk = src("lib/nox/ui/page-lock.ts");
  check("j3s(1) lockPageScroll が html と body の両方に overflow:hidden を当て、元の値へ戻す", /document\.documentElement\.style/.test(lk) && /b\.overflow = "hidden"; h\.overflow = "hidden";/.test(lk) && /b\.overflow = pb; h\.overflow = ph;/.test(lk));
  const four = ["components/nox/help/help-search.tsx", "components/nox/help/help-win.tsx", "components/ui/bottom-sheet.tsx", "components/ui/modal.tsx"].map(src);
  check("j3s(2) 窓の 4 つ（ヘルプの窓・答えの窓・下から出る窓・Modal）が lockPageScroll を使い、body だけを止める形が残っていない", four.every((s) => s.includes("lockPageScroll()") && !s.includes('document.body.style.overflow = "hidden"')));
  const ti = src("components/ui/time-input.tsx");
  check("j3s(3) 時刻の小窓も開いている間は lockPageScroll で後ろを止め、閉じたら戻す（12/17 案 B）", ti.includes('import { lockPageScroll } from "@/lib/nox/ui/page-lock";') && ti.includes("if (!open) return;\n    const unlock = lockPageScroll();\n    return unlock;\n  }, [open]);"));
}
if (fails.length) { console.error(`✗ verify:nox-help-entry 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-help-entry OK (${pass} checks)`);
