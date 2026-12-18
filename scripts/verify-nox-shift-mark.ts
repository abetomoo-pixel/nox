/*
 * verify:nox-shift-mark — ★シフトの組み方の便（Agoora 12/17・相談役 12/17 13:31 の 3・当てる形_シフトの組み方_1217.md）: 多めに入れて紙で○×・画面で選んで確定／外す。DB・env に触れない。
 *  (1) 純関数（lib/nox/shift/mark.ts）: マスの中身（下・本・確・希・休）・押す回り（空→○→×→空）・○×を付けられるのは下・本・希だけ・押す物の分け方と数・週の分け方・日の人数・期間の既定と URL。
 *  (2) 画面の形: 反映の段は /shift?tab=make&step=mark（shift-board の中）・② の上に［○×の紙を印刷］［○×を反映］・［○を確定］が主のボタン・確かめの窓は「○ N 件を確定」「× M 件を外す」・
 *      細目は［？］・途中で止まった時の字・RPC は今ある 3 本だけ（shift_confirm_bulk・shift_wish_decide・shift_remove）・○を 62 件ずつ・採用＝即確定・×の採用から来た行は続けて見送り。
 *  (3) 印刷の頁 /shift/print: 柵（managePageGate・組める人だけ）・A4 横・1 週 1 表（.nox-print-page）・帳票の扱い＝［？］を付けない・390 の表は横に送れて名前の列は左に固定。
 *  使い方: npm run verify:nox-shift-mark
 */
import fs from "node:fs";
import path from "node:path";
import { MARK_KIND_WORD, markPrintDocTitleOf, MARK_TOTAL_LABEL, markTotalTextOf, dayCountOf, markCastsOf, markConfirmTitleOf, markCountTextOf, markItemsOf, markPlanOf, markRangeFromSearch, markRangeOf, markStoppedTextOf, markableOf, nextMarkOf, weekDaysOf, weeksOf, markPrintHrefOf, markBoardHrefOf, type MarkShiftRow, type MarkWishRow } from "../lib/nox/shift/mark";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: unknown) { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); }
const src = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");

// ── (1) 純関数 ──
const S: MarkShiftRow[] = [
  { id: "s1", cast_id: "a", date: "2026-12-21", start_hm: "20:00", end_hm: "25:00", status: "planned" },
  { id: "s2", cast_id: "a", date: "2026-12-22", start_hm: "20:00", end_hm: "25:00", status: "proposed", wish_id: "w9" },
  { id: "s3", cast_id: "b", date: "2026-12-21", start_hm: "19:00", end_hm: "24:00", status: "confirmed" },
  { id: "s4", cast_id: "b", date: "2026-12-23", start_hm: "19:00", end_hm: "24:00", status: "cancelled" },
  { id: "s5", cast_id: "b", date: "2027-01-05", start_hm: "19:00", end_hm: "24:00", status: "planned" },
];
const W: MarkWishRow[] = [
  { id: "w1", cast_id: "c", date: "2026-12-21", start_hm: "21:00", end_hm: "25:00", status: "pending", kind: "work" },
  { id: "w2", cast_id: "c", date: "2026-12-22", start_hm: null, end_hm: null, status: "pending", kind: "off" }, // 休み希望は時刻が null（shift_wish_submit）
  { id: "w3", cast_id: "c", date: "2026-12-23", start_hm: "21:00", end_hm: "25:00", status: "rejected", kind: "work" },
];
const all = markItemsOf(S, W, "2026-12-21", "2026-12-27", { withFixed: true, withWishes: true });
check("sm(1-1) マスの中身＝下・本・確・希・休（取消の行・期間の外・見送り済みの希望は出さない）・並びは日→開始", all.map((x) => `${x.kind}:${x.id}`).join(",") === "fixed:s3,draft:s1,wish:w1,off:w2,ask:s2", all.map((x) => `${x.kind}:${x.id}`));
const noFix = markItemsOf(S, W, "2026-12-21", "2026-12-27", { withFixed: false, withWishes: false });
check("sm(1-2) 紙の「確定も載せる」「希望も載せる」を外すと確・希・休が出ない", noFix.map((x) => x.id).join(",") === "s1,s2");
check("sm(1-3) 押す回り＝空→○→×→空", nextMarkOf("") === "o" && nextMarkOf("o") === "x" && nextMarkOf("x") === "");
check("sm(1-4) ○×を付けられるのは下・本・希だけ（確と休み希望は押せない）", markableOf("draft") && markableOf("ask") && markableOf("wish") && !markableOf("fixed") && !markableOf("off"));
const plan = markPlanOf(all, { "s:s1": "o", "s:s2": "x", "w:w1": "o", "s:s3": "o", "w:w2": "x", "s:zz": "o" });
check("sm(1-5) ○＝下・本は確定の束へ・希は採用→確定へ／×＝下・本は外す（採用から来た行は wishId を持つ）・希は見送りへ／確・休み・期間外の印は数えない",
  plan.confirmShiftIds.join() === "s1" && plan.acceptWishes.map((x) => x.id).join() === "w1" && plan.removeShifts.map((x) => `${x.id}/${x.wishId}`).join() === "s2/w9" && plan.rejectWishIds.length === 0 && plan.o.total === 2 && plan.x.total === 1, plan);
check("sm(1-6) 下の帯の数の字", markCountTextOf(plan) === "○ 2 件（下書き 1・本人確認待ち 0・希望 1）・× 1 件（下書き 0・本人確認待ち 1・希望 0）", markCountTextOf(plan));
check("sm(1-7) 確かめの窓の字は短く（「○ N 件を確定」「× M 件を外す」）", markConfirmTitleOf(plan, "o") === "○ 2 件を確定" && markConfirmTitleOf(plan, "x") === "× 1 件を外す");
check("sm(1-8) 途中で止まった時の字（紙の案のまま）", markStoppedTextOf(10, 4) === "10 件のうち 4 件まで済みました。表を読み直しました");
const wk = weeksOf("2026-12-17", "2026-12-31");
check("sm(1-9) 週は月曜から 7 日・期間の外は空の列（12/17 木〜12/31 木＝3 週）", wk.length === 3 && wk[0][0] === null && wk[0][3] === "2026-12-17" && wk[0][6] === "2026-12-20" && wk[2][3] === "2026-12-31" && wk[2][4] === null, wk);
check("sm(1-10) 表に出す人は期間に中身がある人だけ（並びは渡した順）", markCastsOf([{ id: "b" }, { id: "z" }, { id: "a" }, { id: "c" }], all).map((c) => c.id).join() === "b,a,c");
check("sm(1-11) 人の週の日数＝確＋下＋本（希・休は数えない）", weekDaysOf(all, "a", wk[1]) === 2 && weekDaysOf(all, "c", wk[1]) === 0 && weekDaysOf(all, "b", wk[1]) === 1);
const needs = [{ dow: 1, required: 2 }, { dow: 1, required: 3 }, { dow: 2, required: 1 }];
const d21 = dayCountOf(all, "2026-12-21", needs, new Set([0]), []);
const d27 = dayCountOf(all, "2026-12-27", needs, new Set([0]), []);
const d27o = dayCountOf(all, "2026-12-27", needs, new Set([0]), [{ day: "2026-12-27", kind: "open", price_dow: 1 }]);
check("sm(1-12) 日の「確＋下／要」＝人で数える・要る人数はその曜日の時間帯の一番多い数・定休は要を出さない・臨時営業は選んだ曜日", d21.have === 2 && d21.need === 3 && !d21.closed && d27.closed && d27.need === null && !d27o.closed && d27o.need === 3, { d21, d27, d27o });
check("sm(1-13) 期間の既定＝今日から月末（今日が月の外なら月の初めから）・URL の期間は 62 日まで",
  JSON.stringify(markRangeOf("2026-12", "2026-12-17")) === '{"from":"2026-12-17","to":"2026-12-31"}' && JSON.stringify(markRangeOf("2027-01", "2026-12-17")) === '{"from":"2027-01-01","to":"2027-01-31"}'
  && markRangeFromSearch(new URLSearchParams("from=2026-12-20&to=2027-01-10"), "2026-12", "2026-12-17").from === "2026-12-20"
  && markRangeFromSearch(new URLSearchParams("from=2026-12-20&to=2027-03-10"), "2026-12", "2026-12-17").from === "2026-12-17"
  && markRangeFromSearch(new URLSearchParams("from=x&to=2027-01-10"), "2026-12", "2026-12-17").to === "2026-12-31");
check("sm(1-14) 道＝印刷は /shift/print・反映の段は /shift?tab=make&step=mark", markPrintHrefOf("2026-12-17", "2026-12-31", true, false) === "/shift/print?from=2026-12-17&to=2026-12-31&wish=0" && markBoardHrefOf("2026-12-17", "2026-12-31") === "/shift?tab=make&step=mark&from=2026-12-17&to=2026-12-31");

// ── (2) 画面の形 ──
const sb = src("app/(manage)/shift/shift-board.tsx");
const mg = src("app/(manage)/shift/mark-grid.tsx");
const md = src("app/(manage)/shift/mark-data.ts");
const mk = src("lib/nox/shift/mark.ts");
// ★まとめて入れて外す（相談役 12/17 18:11 の 3）: ○×を反映の段（mark-board.tsx）は消した＝sm(2-1)〜(2-9)・sm(4-3)〜(4-5) は外し、新しい形は verify:nox-shift-plan で見る（印刷の頁と mark-grid は残る）
check("sm(2-10) マス＝確と休みは押せない（ボタンにしない）・押せるマスは 44px 以上・○は金・×は赤の線と取消線", mg.includes("if (!can) return <div") && mg.includes("minHeight: 44, margin") && mg.includes('textDecoration: m === "x" ? "line-through" : "none"'));
check("sm(2-14) マスは 2 行＝上に言葉（下書き／確認待ち／確定／希望／休み希望）・下に時刻・略した字（下・本・確・希・休）と凡例の行は無い・種類で枠と地を変える＝便 11（17:49 の 1）", MARK_KIND_WORD.draft === "下書き" && MARK_KIND_WORD.ask === "確認待ち" && MARK_KIND_WORD.fixed === "確定" && MARK_KIND_WORD.wish === "希望" && MARK_KIND_WORD.off === "休み希望" && mg.includes('data-mark-word="1">{MARK_KIND_WORD[it.kind]}</span>') && !mk.includes("MARK_KIND_LABEL") && !mk.includes("MARK_KIND_NOTE") /* ★まとめて入れて外す: mark-board は消した＝凡例の有無は mark-grid だけで見る */ && !src("app/(manage)/shift/print/print-board.tsx").includes("＝下書き") && ["draft:", "ask:", "wish:", "fixed:", "off:"].every((k) => mg.slice(mg.indexOf("const KIND_BOX"), mg.indexOf("const COL_NAME")).includes(k)) && mg.includes("...KIND_BOX[it.kind],"));
check("sm(2-15) どの週も同じ幅・同じ列の幅（colgroup・tableLayout fixed・日の無い列も同じ幅）・画面の字は 14px＝便 11（17:49 の 2）", mg.includes("const COL_NAME = 108, COL_DAY = 118, COL_SUM = 64;") && mg.includes('tableLayout: "fixed", width: "100%"') && mg.includes("minWidth: COL_NAME + COL_DAY * 7 + COL_SUM") && mg.includes("{days.map((_, i) => <col key={i} style={{ width: COL_DAY }} />)}") && mg.includes('fontSize: print ? 12 : 14,'));
check("sm(2-11) 390 の表は横に送れる・名前の列は左に固定（画面だけ・紙は固定しない）", mg.includes('style={print ? {} : { overflowX: "auto", WebkitOverflowScrolling: "touch" }} data-mark-scroll="1"') && mg.includes('...(print ? {} : { position: "sticky", left: 0, zIndex: 1'));
check("sm(2-12) 読むのは shifts／shift_wishes／staffing_needs／store_business_hours／store_special_days だけ（書く物 0・自店だけ）", (md.match(/\.from\("/g) ?? []).length === 5 && (md.match(/\.eq\("store_id", storeId\)/g) ?? []).length === 5 && !/\.(insert|update|upsert|delete)\(/.test(md) && !md.includes(".rpc("));
check("sm(2-13) 純関数は DB を知らない（import は special-day と month と need-day（★シフトの便 1・12/18＝これも DB を知らない純関数）だけ）", (mk.match(/^import /gm) ?? []).length === 3 && mk.includes('from "@/lib/nox/shift/need-day"') && mk.includes('from "@/lib/nox/shift/special-day"') && mk.includes('from "@/lib/nox/month"') && !mk.includes("supabase"));

// ── (3) 印刷の頁 ──
const pp = src("app/(manage)/shift/print/page.tsx");
const pb = src("app/(manage)/shift/print/print-board.tsx");
const gate = src("app/(manage)/shift/mark-gate.ts");
check("sm(3-1) 柵＝頁の先頭で managePageGate・組める人だけ（店長以上とシフト ON のスタッフ）", /\n\s+await managePageGate\(\);/.test(pp) && pp.includes("if (!g.canEdit) redirect(deniedHrefOf(\"shift\"));") && gate.includes('if (canShift !== true) redirect(deniedHrefOf("shift"));') && gate.includes('canEdit: role === "owner" || role === "manager" || (mig0183On() && staffCanShift)'));
check("sm(3-2) A4 横・1 週 1 表（週の表ごとに改ページ・最後の週は改ページしない）・行とマスの中を割らない・印刷の隔離（.nox-printpage／.nox-print）＝便 11（17:47 の 2）", pb.includes("@page { size: A4 landscape; margin: 0; }") && mg.includes('className={print ? "nox-print-page" : undefined}') && mg.includes('...(print && wi < weeks.length - 1 ? { breakAfter: "page", pageBreakAfter: "always" } : {})') && mg.includes('data-mark-cast={c.id} style={{ breakInside: "avoid", pageBreakInside: "avoid" }}') && mg.includes('color: "#000", breakInside: "avoid", pageBreakInside: "avoid" }} data-mark-item={it.kind}') && pb.includes('className="nox-printpage"') && pb.includes('className="nox-print"'));
check("sm(3-7) 印刷の題名＝店の名前_シフト_期間（ファイル名に使えない字は抜く）・頁の題名（generateMetadata）なので頁を離れたら戻る＝便 11（17:47 の 1）", markPrintDocTitleOf("CLUB ACE", "2026-12-17", "2026-12-31") === "CLUB ACE_シフト_12-17〜12-31" && markPrintDocTitleOf("A／B:C/D*", "2026-12-17", "2026-12-31") === "A／BCD_シフト_12-17〜12-31" && markPrintDocTitleOf("", "2026-12-17", "2026-12-31") === "店_シフト_12-17〜12-31" && src("app/(manage)/shift/print/page.tsx").includes("return { title: markPrintDocTitleOf(g.storeName, r.from, r.to) };") && src("app/(manage)/shift/print/page.tsx").includes("const gateOnce = cache(markGateOf);") && !src("app/(manage)/shift/print/print-board.tsx").includes("document.title"));
check("sm(3-8) ブラウザの頭と足を出さない（@page の余白 0・中の余白 9mm 10mm）・頭の行は各ページに・ページの数は自前の「1／3」＝便 11（17:47 の 3）", pb.includes(".nox-printpage .nox-print-page { padding: 9mm 10mm; box-sizing: border-box; }") && mg.includes("{print && printHead ? printHead(wi + 1, weeks.length) : null}") && pb.includes('data-print-page="1">{page}／{pages}</span>'));
check("sm(3-5) 印刷は格子を 1 列（横の帯を消した後の 238px の列に本文が潰れない＝A4 横）", src("app/globals.css").includes(".nox-layout { min-height: 0 !important; grid-template-columns: minmax(0, 1fr) !important; }"));
check("sm(3-6) 選ぶ欄は暗い器の中で見た目の既定を外す（webkit の白地に薄い字を止める・/ops は外す）", src("app/globals.css").includes(".nox-dark:not(.nox-ops) select:not([multiple]):not([size]), .nox-setup-wrap select:not([multiple]):not([size]) {\n  -webkit-appearance: none; appearance: none; color-scheme: dark;"));
check("sm(3-3) 帳票の扱い＝［？］を付けない・HelpQ 0", !pb.includes("HelpQ") && !pp.includes("HelpQ"));
check("sm(3-4) 紙の頭＝店名・期間・印刷の時刻（凡例は無い＝マスの言葉で見分ける）／○×の枠は下書き・確認待ち・希望だけ・右の枠とすき間＝便 11（17:47 の 4・17:49 の 1）", pb.includes("{storeName} シフト {md(range.from)}〜{md(range.to)}") && pb.includes("□ に ○ か × を書く ／ 印刷 {printedAt}") && mg.includes('{can && <span aria-hidden="true"') && mg.includes('flex: "none", marginRight: 4, boxSizing: "border-box" }} data-mark-box="1"') && mg.includes('padding: print ? "6px 8px 6px 6px"') && mg.includes('<span style={{ flex: 1, minWidth: 0 }}>{text}</span>'));

// ★相談役 12/17 15:33 の 1 a〜f
check("sm(4-1) a 名前は 2 行まで折り返す（「…」で切らない・390 でも）", mg.includes('WebkitLineClamp: 2') && mg.includes('data-mark-name="1"') && !/nameTd[^\n]*textOverflow: "ellipsis"/.test(mg));
check("sm(4-2) b 一番下の行＝「入る人数／必要」・必要が無い日は数だけ・印刷も同じ字", MARK_TOTAL_LABEL === "入る人数／必要" && markTotalTextOf(2, null, false) === "2 人" && markTotalTextOf(1, 4, false) === "1／4 人" && markTotalTextOf(0, 4, true) === "定休"
  && mg.includes("{MARK_TOTAL_LABEL}</td>") && mg.includes("{markTotalTextOf(x.have, x.need, x.closed)}") && !mg.includes("確＋下／要"));
check("sm(4-6) f 印刷の字は全部黒（希望も灰にしない）・行を高く・□ は 26px", !mg.includes('"#666"') && mg.includes('color: "#000", fontWeight: 700, height: 44') && mg.includes('width: 26, height: 26, border: "1.5px solid #000"') && pb.includes('fontSize: 12, fontWeight: 700, color: "#000"'));
if (fails.length) { console.error(`✗ verify:nox-shift-mark 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-shift-mark OK (${pass} checks)`);
