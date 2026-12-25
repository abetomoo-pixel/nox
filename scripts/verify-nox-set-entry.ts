/* verify:nox-set-entry — 設定の入口の便（相談役 12/25 15:30・15:50・15:55・紙 S2/設定の入口の便_前後案_1225.md・DB 不触・env 不要）。
 *  se(1) 7 組・51 行・key と名前の重なり無し・今の 9 つの入口の先が全部残る
 *  se(2) 先の道が本当に在る・?tab と # は今の画面が読む物・?at の印が 1 つずつ在る
 *  se(3) 札と押せる形＝店長だけに役の札・店長は 7 行を押せない・経営者は全部押せる
 *  se(4) 値＝読めない時は出さない・赤い「未設定」は 5 行だけ・店長に使えない行の値が渡らない・鍵や番号が字に出ない
 *  se(5) 検索＝英字の大小・ひらがなとカタカナの違いを見ない・当たった字の位置
 *  se(6) 画面＝書込 0・上の 4 つの数は無い・場所の印は描かない
 */
import fs from "node:fs";
import path from "node:path";
import { MASTER_ENTRIES, MASTER_ENTRY_GROUPS, entryHrefOf, entryMoreOf, entryNewTabOf, entryOpenOf, entryShownOf, entryTagsOf, setupEntryHrefOf } from "../lib/nox/master/entries";
import { MASTER_ENTRY_WORDS } from "../lib/nox/master/entry-words";
import { entryHitOf, entryMarkRangeOf } from "../lib/nox/master/entry-search";
import { entryValuesOf, hoursLineOf, type EntryRaw } from "../lib/nox/master/entry-values";
import { MASTER_NAV, storeProfileTabOf } from "../lib/nox/master/nav";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, got?: unknown) => { if (ok) pass++; else fails.push(name + (got === undefined ? "" : ` got=${JSON.stringify(got)}`)); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const codeOf = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|\s)\/\/.*$/, "")).join("\n");
const by = (k: string) => MASTER_ENTRIES.find((e) => e.key === k)!;
const hrefs = MASTER_ENTRIES.flatMap((e) => [e.href, ...(e.more ?? []).map((m) => m.href)]).filter(Boolean);

// (1)
check("se(1-1) 7 組・51 行（7・6・6・6・16・6・4）", JSON.stringify(MASTER_ENTRY_GROUPS.map((g) => g.entries.length)) === "[7,6,6,6,16,6,4]" && MASTER_ENTRIES.length === 51, MASTER_ENTRY_GROUPS.map((g) => g.entries.length));
check("se(1-2) 組の名と順", MASTER_ENTRY_GROUPS.map((g) => g.label).join("／") === "店舗・営業／商品・料金／レジ・会計／シフト・打刻／給与・報酬／権限・連携・情報管理／ご契約・サポート");
check("se(1-3) key・名前の重なり無し", new Set(MASTER_ENTRIES.map((e) => e.key)).size === 51 && new Set(MASTER_ENTRIES.map((e) => e.label)).size === 51);
const paths = new Set(hrefs.map((h) => h.split(/[?#]/)[0]));
const nine = MASTER_NAV.flatMap((g) => g.pages);
check("se(1-4) 今の 9 つの入口の先が全部残る", nine.length === 9 && nine.every((p) => paths.has(p.href.split(/[?#]/)[0])), nine.filter((p) => !paths.has(p.href.split(/[?#]/)[0])).map((p) => p.href));
const spTabs = (nine.find((p) => p.href === "/master/store-profile")?.tabs ?? []).map((t) => new URLSearchParams(t.href.split("?")[1] ?? "").get("tab") ?? "info");
check("se(1-5) 店舗設定のタブと料金の 3 タブも、どれかの行から開く", [...spTabs, "data"].every((t) => hrefs.some((h) => h.startsWith(`/master/store-profile?tab=${t}`))) && ["master", "rules", "checkout"].every((t) => hrefs.some((h) => h.startsWith(`/master/pricing?tab=${t}`))), spTabs);

// (2)
const pageOf = (p: string) => [`app/(manage)${p}/page.tsx`, `app${p}/page.tsx`].find((f) => fs.existsSync(f)) ?? null;
check("se(2-1) 先の道が全部本当に在る", [...paths].every((p) => pageOf(p) !== null), [...paths].filter((p) => pageOf(p) === null));
check("se(2-2) 店舗設定の ?tab は今の読み方でそのまま通る", hrefs.filter((h) => h.startsWith("/master/store-profile?")).every((h) => { const t = new URLSearchParams(h.split("?")[1]).get("tab")!; return storeProfileTabOf(t) === t; }));
const planSrc = src("app/(manage)/master/cast-comp/plan/plan-editor.tsx") + src("app/(manage)/master/cast-comp/plan/plan-board.tsx") + src("app/(manage)/master/cast-comp/plan/page.tsx");
check("se(2-3) 待遇プランの ?tab（base／backs／slides／quota／assign）を今の画面が知っている", ["base", "backs", "slides", "quota", "assign"].every((t) => planSrc.includes(`"${t}"`)));
const sys = src("app/(manage)/master/system/page.tsx");
check("se(2-4) 店の端末の #devices・#pins・#receipts・#secrets・?tab=support は今のまま", ["devices", "pins", "receipts", "secrets"].every((k) => sys.includes(`key: "${k}"`)) && hrefs.filter((h) => h.startsWith("/master/system")).length === 5);
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? walk(path.join(d, x.name)) : /\.tsx$/.test(x.name) ? [path.join(d, x.name)] : []));
const all = [...walk("app/(manage)/master"), ...walk("components/nox")].map((f) => codeOf(src(f))).join("\n");
const ats = [...new Set(hrefs.map((h) => new URLSearchParams((h.split("?")[1] ?? "").split("#")[0]).get("at")).filter((x): x is string => !!x))];
const marks = (id: string) => (all.match(new RegExp(`<AtMark id="${id}" />`, "g")) ?? []).length + (all.match(new RegExp(` id="${id}"[ >]`, "g")) ?? []).length - (all.match(new RegExp(`<AtMark id="${id}" />`, "g")) ?? []).length;
check("se(2-5) ?at の印が 1 つずつ在る", ats.length >= 28 && ats.every((a) => marks(a) === 1), ats.filter((a) => marks(a) !== 1).map((a) => [a, marks(a)]));
const placed = [...all.matchAll(/<AtMark id="([^"]+)" \/>/g)].map((m) => m[1]).filter((x) => x !== "_");
check("se(2-6) 使わない印が無い", placed.every((p) => ats.includes(p)), placed.filter((p) => !ats.includes(p)));
check("se(2-7) 部品＝master-subnav に 1 つ・印は描かない（display none）・区切りの印は指さない", (src("app/(manage)/master/master-subnav.tsx").match(/<SetAt \/>/g) ?? []).length === 1 && src("components/nox/at-mark.tsx").includes('style={{ display: "none" }}') && src("components/nox/set-at.tsx").includes('!next.hasAttribute("data-at")'));
check("se(2-8) 別のタブで開くのは文書とヘルプだけ・初期設定の先は今見ている店", ["/terms", "/privacy", "/legal/tokushoho", "/help"].every(entryNewTabOf) && hrefs.filter(entryNewTabOf).length === 4 && setupEntryHrefOf("s1", true) === "/setup?store=s1&step=10" && setupEntryHrefOf("s1", false) === "/setup?store=s1");

// (3)
const cnt = (m: string) => MASTER_ENTRIES.filter((e) => e.mark === m).length;
check("se(3-1) 店長の扱い＝全部直せる 12・一部 19・見るだけ 12・使えない 7・文書 1", cnt("edit") === 12 && cnt("mix") === 19 && cnt("view") === 12 && cnt("owner") === 7 && cnt("doc") === 1, ["edit", "mix", "view", "owner", "doc"].map(cnt));
check("se(3-2) 経営者には役の札が無い・全部押せる", MASTER_ENTRIES.every((e) => entryOpenOf(e, "owner") && entryTagsOf(e, "owner").every((t) => t === "全店共通")));
check("se(3-3) 店長が押せないのは 7 行だけ", MASTER_ENTRIES.filter((e) => !entryOpenOf(e, "manager")).map((e) => e.label).join("／") === "機能の公開／初期設定／支払い方法・売掛／現金割引／データ管理／ご契約と請求／サポート許可");
const spSrc = src("app/(manage)/master/store-profile-panel.tsx"), ownerCard = /tab=(register|tax|data)|at=(opsPay|payprof|punch)$/;
check("se(3-3b) 店長は、経営者だけのカード（店舗設定の上の 2 枚と、レジ・税・データのタブ）へ行かせない＝近道は出さず、行は同じ画面の見えるカードへ", spSrc.includes("{isOwner && card1 && (") && spSrc.includes("{isOwner && opsCard && (") && MASTER_ENTRIES.filter((e) => e.mark !== "owner" && e.key !== "store").every((e) => !ownerCard.test(entryHrefOf(e, "manager")) && entryMoreOf(e, "manager").every((m) => !ownerCard.test(m.href)) && entryMoreOf(e, "manager").length === (e.more ?? []).filter((m) => !ownerCard.test(m.href)).length && entryHrefOf(e, "owner") === e.href && entryMoreOf(e, "owner").length === (e.more ?? []).length));
check("se(3-4) 店長の札の字", entryTagsOf(by("store"), "manager").join() === "経営者だけの項目あり" && entryTagsOf(by("grace"), "manager").join() === "見るだけ" && entryTagsOf(by("billing"), "manager").join() === "全店共通,経営者だけ" && entryTagsOf(by("products"), "manager").length === 0);
check("se(3-5) 「全店共通」は 4 行・どの役にも", MASTER_ENTRIES.filter((e) => e.shared).map((e) => e.key).join() === "billing,legal,inquiry,support");
const demo = { isDemo: true, supportOn: true, inquiryOn: true };
check("se(3-6) デモの会社では「ご契約と請求」「サポート許可」を出さない・ほかは出す", MASTER_ENTRIES.filter((e) => !entryShownOf(e, demo)).map((e) => e.key).join() === "billing,support");

// (4)
const LEAK = "SECRET-9f3a";
const store: Record<string, unknown> = {
  name: "見本の店", set_min: 60, set_fee: 7000, ext_min: 60, ext_fee: 13000, time_mode: "auto", hon_fee: 3000, jonai_fee: 2000, dohan_fee: 0, service_rate: 20, card_tax_rate: 3,
  round_unit: 100, round_mode: "down", price_display: "tax_excluded", business_tax_status: "taxable", invoice_status: "registered", invoice_reg_no: LEAK,
  payment_methods: { cash: true, card: true }, receivable_policy: "customer_only", punch_methods: { self: true, proxy: true, kiosk: true }, punch_restrict_mode: "gps", punch_lat: 35.12345, punch_lng: 139.54321,
  punch_round_unit: 15, punch_round_mode: "nearest", pay_day: 25, line_on: true, line_config: { liff_id: LEAK },
  settings_json: { setup_done: true, receipt_tel: "03-0000-0000", receipt_address: LEAK, sys_cast_register: 2, sys_staff_discount: 1, staff_discount_cap: 10000, pay_fee_rates: { card: 10 }, pay_discount_rates: { cash: 3 }, okuri_mode: "flat", okuri_base_amount: 1000, trial_wage: 2200, trial_guarantee_days: 3 },
};
const full: EntryRaw = {
  store, hours: [1, 2, 3, 4, 5, 6].map((dow) => ({ dow, is_closed: false, open_hm: "20:00", close_hm: "25:00" })).concat([{ dow: 0, is_closed: true, open_hm: null, close_hm: null } as never]),
  seats: [{ kind: "卓" }, { kind: "卓" }, { kind: "VIP" }, { kind: "カウンター" }], printerOn: false, products: 19, categories: 9, rules: [{ is_active: true }, { is_active: false }],
  staffDeadline: { days_before: 3, deadline_hm: "21:00" }, penalty: { late_grace_min: 10, early_grace_min: 30, over_grace_min: 90 }, plans: 3, referrers: 0, customBacks: 2, deductions: [], supportUntil: null,
};
const o = entryValuesOf(full, "owner"), m = entryValuesOf(full, "manager"), t = (k: string) => o[k]?.text;
const WANT: Record<string, string> = {
  store: "見本の店・03-0000-0000", hours: "月〜土 20:00〜25:00・日曜定休日", seats: "通常 2・VIP 1・カウンター 1", printer: "印刷しない", setup: "済み", products: "19 商品・9 カテゴリ",
  "set-fee": "60 分 ¥7,000・延長 60 分 ¥13,000", "shimei-fee": "本指名 ¥3,000・場内 ¥2,000", rules: "2 件・有効 1 件", tax: "外税・サービス料 20%", invoice: "課税事業者・インボイス登録済み", payment: "現金・カード・売掛",
  card: "店の負担 3%・お客様の負担 10%", round: "¥100 単位で切り捨て", "cast-register": "会計まで・全卓", "staff-discount": "¥10,000 まで即時", "cash-discount": "3%", "shift-deadline": "締切 3 日前 21:00",
  wish: "シフト希望・休みの締切 3 日前 21:00", punch: "本人のスマホからも・位置情報で判定", grace: "遅刻 10 分・早退 30 分・残留 90 分", "punch-round": "15 分単位・四捨五入", plan: "3 プラン", okuri: "定額徴収・基本額 ¥1,000",
  payday: "支払日 翌月 25 日・月 1 回", referrers: "なし", "shimei-scope": "本指名のみ", "custom-backs": "2 件", trial: "時給 ¥2,200・3 日", "wage-cut": "就業規則の定め なし", deductions: "なし", pin: "5 回失敗で 5 分ロック", line: "連携の情報あり", data: "顧客情報 5 年", support: "許可していません",
};
check("se(4-1) 2 行目の字（経営者）", Object.entries(WANT).every(([k, v]) => t(k) === v), Object.entries(WANT).filter(([k, v]) => t(k) !== v).map(([k, v]) => [k, v, t(k)]));
const NONE = ["flags", "shift-hours", "assign", "cast-norms", "secrets", "staff", "billing"];
check("se(4-2) 値を出さない 7 行は出さない・ほかの 44 行は出る", MASTER_ENTRIES.filter((e) => !o[e.key]).map((e) => e.key).sort().join() === [...NONE].sort().join(), MASTER_ENTRIES.filter((e) => !o[e.key]).map((e) => e.key));
check("se(4-3) 値の鍵は行の key だけ", Object.keys(o).every((k) => !!by(k)));
check("se(4-4) 読めなかった時は 2 行目を出さない（「未設定」も書かない）", Object.keys(entryValuesOf({}, "owner")).sort().join() === "inquiry,legal");
const zero = entryValuesOf({ store: { settings_json: {}, punch_methods: { self: true }, punch_restrict_mode: "gps" }, hours: [], seats: [], products: 0, categories: 0, plans: 0, rules: [], deductions: [], referrers: 0, customBacks: 0, staffDeadline: null }, "owner");
check("se(4-5) 赤い「未設定」は 5 行だけ", Object.entries(zero).filter(([, v]) => v.unset || v.text.includes("未設定")).map(([k]) => k).sort().join() === "hours,plan,products,punch,seats", zero);
check("se(4-6) 値が空の時に ¥0・undefined・NaN を書かない", Object.values(zero).every((v) => !/¥0|undefined|NaN|null/.test(v.text)), Object.values(zero).map((v) => v.text));
const pun = (x: Record<string, unknown>) => entryValuesOf({ store: { settings_json: {}, ...x } }, "owner").punch;
check("se(4-7) 端末だけの店・Wi-Fi の店には、場所の「未設定」を出さない", pun({ punch_methods: { self: false, kiosk: true }, punch_restrict_mode: "gps" })?.unset === undefined && pun({ punch_methods: { self: true }, punch_restrict_mode: "ip" })?.unset === undefined && pun({ punch_methods: { self: true }, punch_restrict_mode: "both" })?.unset === true);
check("se(4-8) 店長に使えない 7 行の値が渡らない・ほかは同じ", MASTER_ENTRIES.every((e) => (e.mark === "owner" ? m[e.key] === undefined : JSON.stringify(m[e.key]) === JSON.stringify(o[e.key]))));
check("se(4-9) 登録番号・住所・LINE の中身・位置の値が字に出ない", !JSON.stringify(o).includes(LEAK) && !JSON.stringify(o).includes("35.1") && !JSON.stringify(o).includes("139.5"));
const h = (over: Record<number, Partial<{ is_closed: boolean; open_hm: string | null; close_hm: string | null }>>, skip: number[] = []) => hoursLineOf([0, 1, 2, 3, 4, 5, 6].filter((d) => !skip.includes(d)).map((dow) => ({ dow, is_closed: false, open_hm: "20:00", close_hm: "25:00", ...over[dow] }))).text;
check("se(4-10) 営業時間の字（毎日・ばらばら・行の無い曜日・飛び飛びの定休日）", h({}) === "毎日 20:00〜25:00" && h({ 5: { close_hm: "26:00" }, 0: { is_closed: true } }) === "曜日ごとに設定・日曜定休日" && h({}, [0]) === "曜日ごとに設定" && h({ 1: { is_closed: true }, 0: { is_closed: true } }) === "火〜土 20:00〜25:00・月・日定休日", [h({}), h({ 5: { close_hm: "26:00" }, 0: { is_closed: true } }), h({}, [0]), h({ 1: { is_closed: true }, 0: { is_closed: true } })]);

// (5)
const hit = (q: string) => MASTER_ENTRIES.filter((e) => entryHitOf(e, q) !== null).map((e) => e.key);
check("se(5-1) 言葉のボタンの 5 つが当たる", hit("営業時間").includes("hours") && hit("手数料").includes("card") && hit("打刻").includes("punch") && hit("時給").includes("plan") && hit("LINE").includes("line"));
check("se(5-2) 英字の大小・全角・ひらがなとカタカナの違いを見ない", hit("line").includes("line") && hit("ＬＩＮＥ").includes("line") && hit("ぷらん").includes("plan") && hit("ピン").includes("pin") && hit("ぴん").includes("pin"));
check("se(5-3) 空は全部・無関係は 0", hit("").length === 51 && hit("zzz-none").length === 0);
check("se(5-4) 当たった字の位置・名前のほかで当たった時は、その言葉を返す", JSON.stringify(entryMarkRangeOf("LINE連携・通知", "れんけい")) === "null" && JSON.stringify(entryMarkRangeOf("LINE連携・通知", "line")) === "[0,4]" && entryHitOf(by("okuri"), "タクシー")?.via === "タクシー" && entryHitOf(by("okuri"), "送り")?.via === null);
check("se(5-5) 探す言葉の鍵は行の key だけ・古い呼び名を足していない", Object.keys(MASTER_ENTRY_WORDS).every((k) => !!by(k)) && !/オーナー|管理者|マスタ/.test(JSON.stringify(MASTER_ENTRY_WORDS) + JSON.stringify(MASTER_ENTRY_GROUPS)));

// (6)
const mb = src("app/(manage)/master/master-board.tsx"), pg = src("app/(manage)/master/page.tsx"), ld = src("lib/nox/master/entry-load-server.ts");
check("se(6-1) 入口は読むだけ（insert／update／delete／upsert／書込の関数を呼ばない）", ![mb, pg, ld].some((s) => /\.(insert|update|upsert|delete)\(/.test(codeOf(s).replace(/x\.delete\(k\)/g, ""))) && JSON.stringify([...new Set([...codeOf(ld).matchAll(/\.rpc\("([^"]+)"/g)].map((x) => x[1]))].sort()) === JSON.stringify(["flag_enabled", "get_printer_config"]));
check("se(6-2) 上の 4 つの数は無い・題は「○○ の設定」・右は［使い方・お問い合わせ］", !mb.includes("nox-summary") && mb.includes('helpWord="使い方・お問い合わせ"') && mb.includes("`${storeName} の${GEAR_LABEL}`"));
check("se(6-3) 当たらない時の字と［検索を解除］・字の大きさは 14／16／18・押せる高さ 44 以上", mb.includes("該当する設定はありません。") && mb.includes(">検索を解除</button>") && [...mb.matchAll(/font-size: (\d+(?:\.\d+)?)px/g)].every((x) => ["14", "16", "18"].includes(x[1])) && [...mb.matchAll(/min-height: (\d+)px/g)].every((x) => Number(x[1]) >= 44));
check("se(6-4) LINE の設定の中身を画面へ渡さない（在るか無いかだけ）", ld.includes(".some((v) =>") && !pg.includes("line_config") && !mb.includes("line_config"));

if (fails.length) { console.error(`verify:nox-set-entry FAIL ${fails.length} / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-set-entry ALL PASS (${pass} assertions)`);
