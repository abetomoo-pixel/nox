/*
 * verify:nox-time-input — ★相談役 11/26 夜便 N の N1／N1-e／N1-f（2026-11-26）: 時刻の選択（components/ui/time-input.tsx）の係留。DB・env に触れない。
 *  (1) N1-f 直接入力（lib/nox/time/hhmm-input.ts の typedTimeOf）: 2610→26:10・0930→09:30・930→09:30・２６１０・２６：１０→26:10・2660／9999 は理由の文で断る・
 *      23 時までの欄に 2610 は断る・空は何も書かない・2 桁以下（26）は今のまま 26:00。受ける範囲は今の normalizeHHMM と同じ（全数で突き合わせ＝広げない・狭めない）。
 *  (2) N1-e 空の欄の初めの位置（timeAnchorOf・timeEdgeOf）: 開始の欄＝営業開始・終了の欄＝営業終了・呼び出し側が startAt を渡せばそれ。
 *      開いて閉じても値を書かない＝部品の中で onChange を呼ぶのは「分を押す」「営業開始／営業終了」「決定（直接入力）」だけ（開く・Esc・外を押すは setOpen だけ）。
 *  (3) N1 小窓の置き場: .nox-dark の直下へ portal・画面に固定（.nox-time-pop.is-fixed＝position:fixed・z 1000）・外を押した判定は小窓も含める・左は画面に収める（timePopPlaceOf）。
 *  (4) ★日付の欄の便（12/26）: 空で始まる日付の欄は NOX の部品・空の時刻の欄の字・［日付を消す］と年の選びの名簿・日付と時刻の値の形・シフト希望の薄い時刻＝送る時刻。
 *  使い方: npm run verify:nox-time-input
 */
import fs from "node:fs";
import path from "node:path";
import { typedTimeOf, timeAnchorOf, timeEdgeOf, timePopPlaceOf, TYPED_TIME_FORMAT_ERR } from "../lib/nox/time/hhmm-input";
import { normalizeHHMM } from "../lib/nox/time/hhmm";
import { emptyAvailForm, wishDefaultOf, wishSendRowsOf } from "../lib/nox/rules-0175/availability";
import { dateTimePartsOf, dateTimeValueOf } from "../components/ui/date-time-field";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }
const src = (p: string) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
const val = (raw: string, maxHour = 47) => { const r = typedTimeOf(raw, maxHour); return r.kind === "ok" ? r.value : r.kind; };
const err = (raw: string, maxHour = 47) => { const r = typedTimeOf(raw, maxHour); return r.kind === "bad" ? r.err : ""; };

// ── (1) N1-f 直接入力 ──
check("ti(1-1) 4 桁 2610→26:10・0930→09:30（終了の欄＝47 時まで）", val("2610") === "26:10" && val("0930") === "09:30");
check("ti(1-2) 3 桁 930→09:30", val("930") === "09:30" && val("930", 23) === "09:30");
check("ti(1-3) 全角 ２６１０・２６：１０→26:10", val("２６１０") === "26:10" && val("２６：１０") === "26:10");
check("ti(1-4) 今までの形 26:10・9:30 はそのまま（分は丸めない＝15 分刻みに寄せない）", val("26:10") === "26:10" && val("9:30") === "09:30" && val("20:20") === "20:20");
check("ti(1-5) 2660 は断る＝分の理由", val("2660") === "bad" && err("2660") === "分は 00〜59 で入れてください");
check("ti(1-6) 9999 は断る＝時の理由", val("9999") === "bad" && err("9999") === "時は 47 時までです");
check("ti(1-7) 23 時までの欄（開始）に 2610／26:10 は断る＝理由の文", val("2610", 23) === "bad" && err("2610", 23).includes("23:59 まで") && err("26:10", 23) === err("2610", 23));
check("ti(1-8) 形の違う値は断る（例を添える）", err("ab") === TYPED_TIME_FORMAT_ERR && err("26100") === TYPED_TIME_FORMAT_ERR && err("2:6:1") === TYPED_TIME_FORMAT_ERR && TYPED_TIME_FORMAT_ERR.includes("2610"));
check("ti(1-9) 空（空白だけも）は empty＝何も書かない", typedTimeOf("").kind === "empty" && typedTimeOf("  ").kind === "empty" && typedTimeOf(null).kind === "empty");
check("ti(1-10) 2 桁以下は今のまま（26→26:00・9→09:00・23 時までの欄の 26 は断る）", val("26") === "26:00" && val("9") === "09:00" && val("26", 23) === "bad");
{
  // 受ける範囲は今の normalizeHHMM と同じ＝全数（0〜9999 の 1〜4 桁・H:MM／HH:MM）を 23 と 47 の欄で突き合わせる（広げない・狭めない）
  const diffs: string[] = [];
  const inputs: string[] = [];
  for (let n = 0; n <= 9999; n++) { const s = String(n); inputs.push(s); if (s.length < 4) inputs.push(s.padStart(4, "0")); if (s.length < 3) inputs.push(s.padStart(3, "0")); }
  for (let h = 0; h <= 99; h++) for (let m = 0; m <= 99; m++) { inputs.push(`${h}:${String(m).padStart(2, "0")}`); inputs.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`); }
  for (const mh of [23, 47]) for (const s of inputs) {
    const a = normalizeHHMM(s, mh); const b = typedTimeOf(s, mh);
    const bv = b.kind === "ok" ? b.value : null;
    if (a !== bv) { diffs.push(`${s}@${mh}: 今=${a} 新=${bv}`); if (diffs.length > 5) break; }
  }
  check(`ti(1-11) 受ける範囲は今と同じ（${inputs.length * 2} 通りを突き合わせ・違い 0）`, diffs.length === 0, diffs.join(" / "));
}

// ── (2) N1-e 空の欄の初めの位置 ──
const shop = { shopOpen: "20:00", shopClose: "25:00" };
check("ti(2-1) 開始の欄（空）＝営業開始 20:00", timeAnchorOf({ edge: "start", ...shop }) === "20:00");
check("ti(2-2) 終了の欄（空）＝営業終了 25:00（翌01:00）", timeAnchorOf({ edge: "end", ...shop }) === "25:00");
check("ti(2-3) 呼び出し側が startAt を渡せばそれ（基本の働き方の終了＝その曜日の閉店・必要人数の終了＝帯の終わり）", timeAnchorOf({ edge: "end", startAtProp: "24:00", ...shop }) === "24:00" && timeAnchorOf({ edge: "start", startAtProp: "19:00", ...shop }) === "19:00");
check("ti(2-4) 終了の欄で店の営業終了が無ければ営業開始・どちらも無ければ null", timeAnchorOf({ edge: "end", shopOpen: "20:00", shopClose: null }) === "20:00" && timeAnchorOf({ edge: "end" }) === null);
check("ti(2-5) 開始か終了か＝edge を渡せばそれ・after を渡している欄は終了・名前に「終了」「閉店」は終了・ほかは開始",
  timeEdgeOf({ edge: "end", hasAfter: false }) === "end" && timeEdgeOf({ edge: "start", hasAfter: true }) === "start" && timeEdgeOf({ hasAfter: true }) === "end"
  && timeEdgeOf({ hasAfter: false, ariaLabel: "終了（一括）" }) === "end" && timeEdgeOf({ hasAfter: false, ariaLabel: "閉店" }) === "end" && timeEdgeOf({ hasAfter: false, ariaLabel: "開始" }) === "start" && timeEdgeOf({ hasAfter: false }) === "start");
const ti = src("components/ui/time-input.tsx");
{
  // 開いて閉じても値を書かない＝onChange を呼ぶのは pick（分）・営業開始・営業終了・決定（直接入力 2 か所）の 5 か所だけ
  const calls = (ti.match(/onChange\(/g) ?? []).length;
  const openPop = ti.slice(ti.indexOf("const openPop = () => {"), ti.indexOf("const onKey ="));
  const offEsc = ti.slice(ti.indexOf("const off = (e: MouseEvent)"), ti.indexOf("document.addEventListener(\"mousedown\", off)"));
  check("ti(2-6) 開いて閉じても値を書かない（開く・Esc・外を押すは onChange を呼ばない・onChange は 決定 系の 5 か所だけ）", calls === 5 && !openPop.includes("onChange(") && !offEsc.includes("onChange(") && offEsc.includes("setOpen(false)"), `onChange=${calls}`);
}
check("ti(2-7) 部品は空の初めの位置を timeAnchorOf で決める（after は「渡したかどうか」で見る）", ti.includes("const anchor = timeAnchorOf(") && ti.includes('Object.prototype.hasOwnProperty.call(props, "after")') && ti.includes("const startH = anchor &&"));
check("ti(2-8) 空の欄（終了・23 時まで・ラベル無し）は edge=\"end\" を渡す＝シフトの個別の上書き・シフトの枠",
  src("app/(manage)/shift/staff-shift-manage.tsx").includes('<TimeInput value={ovEnd} onChange={(v) => { setOvEnd(v); setOvNext(nextOf30h(ovStart, v)); }} maxHour={23} width={112} edge="end" />')
  && src("app/(manage)/master/staff-shift-panel.tsx").includes('<TimeInput value={fEnd} onChange={(v) => { setFEnd(v); setFNext(nextOf30h(fStart, v)); }} maxHour={23} width={112} edge="end" />'));
check("ti(2-9) ランクの出勤の時刻・時間帯料金の終了は after を渡す＝終了の欄（空のとき営業終了から）",
  src("app/(manage)/master/pricing/rank-shift-time-card.tsx").includes("after={v.start || undefined}") && src("app/(manage)/master/pricing/pricing-board.tsx").includes("<TimeInput value={mTo} onChange={(v) => setMTo(v)} maxHour={23} after={mFrom} placeholder={!mFrom && !mTo ? \"終日\" : undefined} />")); // ★日付の欄の便の張り替え（12/26）

// ── (3) N1 小窓の置き場 ──
const css = src("app/globals.css");
check("ti(3-1) 小窓は .nox-dark の直下へ portal（カード・表・モーダルの overflow に切られない）", ti.includes('import { createPortal } from "react-dom";') && ti.includes("createPortal(") && ti.includes('box.current?.closest(".nox-dark")'));
check("ti(3-2) 画面に固定＝.nox-time-pop.is-fixed は position:fixed・z 1000（シート 900 より上）", /\.nox-time-pop\.is-fixed \{ position: fixed; z-index: 1000; \}/.test(css) && ti.includes("nox-time-pop is-fixed"));
check("ti(3-3) 外を押した判定は小窓も含める（portal の中を押して閉じない）・スクロールと大きさの変化で付いていく", ti.includes("!(pop.current && pop.current.contains(tg))") && ti.includes('window.addEventListener("scroll", onScroll, true)') && ti.includes('window.addEventListener("resize", place)'));
check("ti(3-4) 置き場: 下に開く＝欄の下 +4・上に開く＝欄の上 +4（bottom）・左は画面に収める（8px）",
  JSON.stringify(timePopPlaceOf({ left: 300, top: 500, bottom: 540 }, 160, 1280, 800, false)) === JSON.stringify({ left: 300, top: 544 })
  && JSON.stringify(timePopPlaceOf({ left: 300, top: 500, bottom: 540 }, 160, 1280, 800, true)) === JSON.stringify({ left: 300, bottom: 304 })
  && timePopPlaceOf({ left: 300, top: 0, bottom: 40 }, 160, 390, 844, false).left === 222 && timePopPlaceOf({ left: -20, top: 0, bottom: 40 }, 160, 390, 844, false).left === 8);
// ★便 8（相談役 12/17 08:32 の 4）: 高さ h を渡すと、上下どちらに開いても画面の中（上下 8px）に収める＝小さい画面で［決定］が外へ出ない
check("ti(3-4b) 置き場（高さあり）: 下に開いて入らない時は上へずらす・上に開いて上が足りない時は 8px・画面より高い時は上 8px・部品は offsetHeight を渡す",
  JSON.stringify(timePopPlaceOf({ left: 20, top: 395, bottom: 435 }, 160, 390, 660, false, 280)) === JSON.stringify({ left: 20, top: 372 })
  && JSON.stringify(timePopPlaceOf({ left: 20, top: 100, bottom: 140 }, 160, 390, 660, false, 280)) === JSON.stringify({ left: 20, top: 144 })
  && JSON.stringify(timePopPlaceOf({ left: 20, top: 200, bottom: 240 }, 160, 375, 470, true, 280)) === JSON.stringify({ left: 20, top: 8 })
  && JSON.stringify(timePopPlaceOf({ left: 20, top: 400, bottom: 440 }, 160, 375, 470, true, 280)) === JSON.stringify({ left: 20, top: 116 })
  && JSON.stringify(timePopPlaceOf({ left: 20, top: 100, bottom: 140 }, 160, 375, 200, false, 280)) === JSON.stringify({ left: 20, top: 8 })
  && ti.includes("window.innerWidth, window.innerHeight, up, pop.current?.offsetHeight || undefined)"));
// ★便 8（相談役 12/17 09:58）: 日付の小窓も時刻の小窓と同じ形（画面に固定・高さつきの置き場・後ろ止め）・前の「親を送る」直しは外した
{ const dp = src("components/ui/date-picker.tsx");
  check("ti(3-6) 日付の小窓：.nox-dark の直下へ portal・is-fixed・timePopPlaceOf に高さを渡す・開いている間は lockPageScroll・外を押した判定は小窓も含める・親を送る直しは無い",
    dp.includes("createPortal(") && dp.includes('className="nox-time-pop is-fixed" role="dialog"') && dp.includes("timePopPlaceOf(r, pop.current?.offsetWidth ?? 340, window.innerWidth, window.innerHeight,") && dp.includes("h || undefined));")
    && dp.includes("const unlock = lockPageScroll();") && dp.includes("!(pop.current && pop.current.contains(tg))") && !dp.includes("el.scrollTop += Math.ceil(over)"));
}
// ★便 8: 後ろ止めが 2 重の時、閉じる順が逆でも元へ戻る（数で数える）・戻しを 2 度呼んでも 1 つしか減らない
{ const g = globalThis as unknown as { document?: unknown }; const had = g.document;
  const body = { style: { overflow: "" } }, html = { style: { overflow: "auto" } };
  g.document = { body, documentElement: html };
  const { lockPageScroll, pageLockCountOf } = require("../lib/nox/ui/page-lock") as typeof import("../lib/nox/ui/page-lock");
  const outer = lockPageScroll(); const inner = lockPageScroll();
  const mid = body.style.overflow + "/" + html.style.overflow + "/" + pageLockCountOf();
  outer(); const afterOuter = body.style.overflow + "/" + html.style.overflow + "/" + pageLockCountOf();
  outer(); const twice = pageLockCountOf();
  inner(); const end = body.style.overflow + "/" + html.style.overflow + "/" + pageLockCountOf();
  g.document = had;
  check("ti(3-7) 後ろ止めの入れ子：2 つ止めて外側を先に戻しても hidden のまま・2 度呼んでも数は減らない・最後の戻しで元（空／auto）へ", mid === "hidden/hidden/2" && afterOuter === "hidden/hidden/1" && twice === 1 && end === "/auto/0", JSON.stringify({ mid, afterOuter, twice, end }));
  // ★便 9 b（Agoora 12/17）: 小窓の Esc は document で止める＝窓（window で聞く）まで閉じない
  check("ti(3-8) 小窓の Esc は stopPropagation してから閉じる（日付・時刻の 2 つ）・窓・下の窓・メニューは window で聞く", ["components/ui/date-picker.tsx", "components/ui/time-input.tsx"].every((p) => src(p).includes("if (e.key === \"Escape\") { e.stopPropagation(); setOpen(false); }") && src(p).includes("document.addEventListener(\"keydown\", esc)")) && ["components/ui/modal.tsx", "components/ui/bottom-sheet.tsx", "components/ui/nav.tsx"].every((p) => src(p).includes("window.addEventListener(\"keydown\", onKey)")));
}
// ── (4) ★日付の欄の便（12/26）: 空の欄の字・ブラウザの日付の欄を NOX の部品に・送る値は同じ ──
{ const walk = (d: string): string[] => fs.readdirSync(path.join(__dirname, "..", d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith(".tsx") ? [`${d}/${e.name}`] : []));
  const all = ["app", "components"].flatMap(walk).map((f) => [f, src(f)] as const);
  const left = Object.fromEntries(all.map(([f, s]) => [f, (s.match(/type="(date|datetime-local)"/g) ?? []).length] as const).filter(([, n]) => n > 0));
  check("ti(4-1) ブラウザの日付の欄が残るのは、初めから日付の入っている 15 か所だけ（空で始まる 13 か所は NOX の部品）", JSON.stringify(Object.entries(left).sort()) === JSON.stringify(Object.entries({
    "app/(manage)/audit/audit-board.tsx": 2, "app/(manage)/customers/[id]/customer-detail.tsx": 2, "app/(manage)/master/pricing/pricing-board.tsx": 1, "app/(manage)/master/referrers/referrers-board.tsx": 2, "app/(manage)/payroll/payment-tax-panel.tsx": 1,
    "app/(manage)/payroll/payroll-board.tsx": 2, "app/(manage)/shift/plan-board.tsx": 2, "components/nox/advance-okuri-form.tsx": 1, "components/nox/daily-pay-form.tsx": 1, "components/nox/issue-bulk-form.tsx": 1 }).sort()), JSON.stringify(left));
  const tagsOf = (re: RegExp) => all.flatMap(([f, s]) => [...s.matchAll(/<(?:DatePicker|DateTimeField)\b[^\n]*(?:\n[^\n]*?)?\/>/g)].filter((m) => re.test(m[0])).map((m) => /testId=\{?"([^"]+)"/.exec(m[0])?.[1] ?? `${f.split("/").pop()}`)).sort();
  const cl = tagsOf(/ clearable /), ys = tagsOf(/ yearSelect\b/);
  check("ti(4-2) ［日付を消す］は空にしてよい欄だけ（臨時営業・出欠の日時は無い）", cl.join() === ["audit-day", "customer-birthday", "customer-birthday", "dependents-on", "keep-expires", "notice-until", "pay-date", "regNotifiedOn", "regValidFrom", "regValidTo", "rsvp-due"].join(), cl.join());
  check("ti(4-3) 年の選びは誕生日・生年月日の欄だけ", ys.join() === ["cast-birthday", "cast-provisionals-panel.tsx", "casts-board.tsx", "customer-birthday", "customer-birthday", "setup-wizard.tsx", "staff-birthday"].join(), ys.join());
  check("ti(4-4) 空の時刻の欄は渡した字か「時刻を選ぶ」＝店の開店時刻を入っているように出さない・小窓の初めの位置は今のまま", ti.includes('placeholder = "時刻を選ぶ"') && ti.includes(": value) : placeholder;") && !ti.includes("hmLabelOf(startAt)") && ti.includes("const startAt = startAtProp ?? sh.open"));
  const n = (f: string, w: string) => src(f).split(w).length - 1;
  check("ti(4-5) 空に意味が在る欄の字＝指定なし・終日・営業時間・打刻なし", n("components/nox/availability-editor.tsx", 'placeholder="指定なし"') === 2 && n("app/(manage)/master/pricing/pricing-board.tsx", '!mFrom && !mTo ? "終日"') === 2 && n("app/(manage)/master/pricing/rank-shift-time-card.tsx", '!v.start && !v.end ? "営業時間"') === 2 && n("components/nox/kintai-edit.tsx", 'placeholder="打刻なし"') === 2 && n("app/(manage)/staff/staff-work-panel.tsx", 'placeholder="打刻なし"') === 2);
  check("ti(4-6) 給与の支払日＝空の字は今日の日付・送るのも空なら今日", n("app/(manage)/payroll/payment-panel.tsx", "placeholder={`今日 ${dateLabelOf(jstToday())}`}") === 1 && n("app/(manage)/payroll/payment-panel.tsx", "const paidAt = pdate[castId] || jstToday();") === 1);
  check("ti(4-7) 日付と時刻の欄の値はブラウザの欄と同じ形（YYYY-MM-DDTHH:MM）・片方だけなら空・送る形は変わらない", dateTimeValueOf("2026-12-31", "20:30") === "2026-12-31T20:30" && dateTimeValueOf("2026-12-31", "") === "" && dateTimeValueOf("", "20:30") === "" && JSON.stringify(dateTimePartsOf("2026-12-31T20:30")) === JSON.stringify({ d: "2026-12-31", h: "20:30" }) && JSON.stringify(dateTimePartsOf("")) === JSON.stringify({ d: "", h: "" }) && src("app/(manage)/notices/notices-board.tsx").includes("p_at: jstLocalToIso(fRsvpAt)"));
  // シフト希望: 送る行の式は前と同じ（前の式をここに置いて比べる）・画面の薄い時刻は送る行から
  const avail = { ...emptyAvailForm(), rows: emptyAvailForm().rows.map((r) => (r.dow === 3 ? { ...r, avail: "ok" as const, from_min: 1140, to_min: 1500 } : r)) }, bulk = { start: "21:00", end: "26:00" };
  const sel: Record<string, { start?: string; end?: string }> = { "2026-12-28": {}, "2026-12-30": {}, "2026-12-31": { start: "22:00" } };
  const rows0 = Object.keys(sel).map((date) => ({ date, start_hm: sel[date].start ?? bulk.start, end_hm: sel[date].end ?? bulk.end }));
  const before = rows0.map((r) => { const o = sel[r.date]; if (o && (o.start || o.end)) return r; const dft = wishDefaultOf(avail, new Date(`${r.date}T00:00:00Z`).getUTCDay(), bulk); return dft ? { ...r, start_hm: dft.start, end_hm: dft.end } : r; });
  const wf = src("app/mine/wishes/wish-form.tsx");
  check("ti(4-8) シフト希望の送る時刻は前の式と同じ・日ごとの薄い時刻は送る行と同じ物（水曜は基本の働き方の 19:00〜25:00）", JSON.stringify(wishSendRowsOf(rows0, sel, avail, bulk)) === JSON.stringify(before) && before[1].start_hm === "19:00" && before[1].end_hm === "25:00" && wishSendRowsOf(rows0, sel, null, bulk) === rows0
    && wf.includes("const rows = sendRows;") && wf.includes("const send = sendRows.find((r) => r.date === ymd);"), JSON.stringify(wishSendRowsOf(rows0, sel, avail, bulk)));
}
check("ti(3-5) 受けられない値の文は共通の Message（赤）・欄は aria-invalid・旧 normalizeHHMM(typed) の黙った return は無い",
  ti.includes('{typedErr && <Message kind="error"') && ti.includes("aria-invalid={typedErr ? true : undefined}") && !ti.includes("normalizeHHMM(typed") && ti.includes("const r = typedTimeOf(typed, maxHour);"));

// ★裁定595（12/8 小さい物）: 時を選び直しても分の色が消えない（前の値・空と列に無い値は 00）
check("ti(595-1) 分の列の色＝selM（前の値・空は 00）・時が選ばれている間ずっと・前の「selH === curH」の条件 0", ti.includes("const selM = curMOnList ? curM : 0;") && ti.includes('className={`num${selH !== null && selM === m ? " on" : ""}`}') && !ti.includes("selH === curH"));
if (fails.length) { console.error(`✗ verify:nox-time-input 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-time-input OK (${pass} checks)`);
console.log("N1 時刻の小窓は portal＋固定（カードに切られない）・N1-e 空の初めの位置は開始＝営業開始／終了＝営業終了（書かない）・N1-f 2610／930／全角を受け、断るときは理由を赤で");
