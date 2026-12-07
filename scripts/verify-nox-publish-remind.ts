/**
 * verify-nox-publish-remind（束 H＝公開の押し忘れの 1 段目・裁定577・12/7・DB を使わない）:
 *   (1) 純関数：isUnpublishedDay の確定の窓（今日と明日）・publishRemindsOf（帯と 3 日前の警告）・publishAskPeriodOf（確定の時に聞く期間）・cellUnpubOf（セルの印）・字
 *   (2) 画面の配線（shift-board.tsx・shift-cal-cell.tsx）・CSS（赤・金色なし・点滅は動きを減らす端末で止めて太い枠）・見た目の崩れ 2 つ
 */
import fs from "node:fs";
import { CAST_SEES_CONFIRMED_AHEAD_DAYS, isUnpublishedDay, type PeriodLike } from "../lib/nox/shift/period-stage";
import { CELL_UNPUB_LABEL, PUBLISH_ASK_LATER, PUBLISH_ASK_NOW, PUBLISH_ASK_TITLE, PUBLISH_WARN_DAYS, cellUnpubOf, publishAskBodyOf, publishAskPeriodOf, publishBandTextOf, publishRemindsOf, publishWarnTextOf, ymdAfter } from "../lib/nox/shift/publish-remind";
import { UNPUBLISHED_NOTE } from "../lib/nox/shift/flow";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// (1) 純関数
const T = "2026-12-07"; const D = (n: number) => ymdAfter(T, n);
const per = (id: string, s: number, e: number, pub: boolean): PeriodLike => ({ id, start_date: D(s), end_date: D(e), wish_deadline: null, status: pub ? "published" : "open", first_published_at: pub ? "2026-12-01T00:00:00Z" : null });
const P = [per("p1", -7, -1, true), per("p2", 0, 6, false), per("p3", 7, 13, false), per("p4", 14, 20, false)];
check("pr(1-1) B：確定は一度も公開していない期間でも今日と明日は見える（false）・明後日から隠す（true）", CAST_SEES_CONFIRMED_AHEAD_DAYS === 1 && !isUnpublishedDay(P, D(0), T, "confirmed") && !isUnpublishedDay(P, D(1), T, "confirmed") && isUnpublishedDay(P, D(2), T, "confirmed"));
check("pr(1-2) 店の仮（planned）と状態なしは今のまま今日から隠す（0275 の式）", isUnpublishedDay(P, D(0), T, "planned") && isUnpublishedDay(P, D(0), T) && !isUnpublishedDay(P, D(-1), T));
check("pr(1-3) 公開済みの期間・期間の無い日は隠さない", !isUnpublishedDay(P, D(-3), T, "confirmed") && !isUnpublishedDay(P, D(30), T, "confirmed"));
const shifts = [{ date: D(0), status: "confirmed" }, { date: D(3), status: "confirmed" }, { date: D(4), status: "planned" }, { date: D(8), status: "proposed" }, { date: D(15), status: "planned" }];
const R = publishRemindsOf(P, shifts, T);
check("pr(1-4) 帯の期間＝未公開・終わっていない・確定か確認待ちが 1 件以上（店の仮だけの p4 は出さない）・始まる順", R.map((r) => r.period.id).join(",") === "p2,p3", R.map((r) => r.period.id).join(","));
check(`pr(1-5) 警告＝始まる ${PUBLISH_WARN_DAYS} 日前から（今日を含む）：p2（今日から）は警告・p3（7 日後）は警告なし`, PUBLISH_WARN_DAYS === 3 && R[0].warn && R[0].daysToStart === 0 && !R[1].warn && R[1].daysToStart === 7);
const w3 = publishRemindsOf([per("q", 3, 9, false)], [{ date: D(3), status: "confirmed" }], T)[0], w4 = publishRemindsOf([per("q", 4, 9, false)], [{ date: D(4), status: "confirmed" }], T)[0];
check("pr(1-6) 境目：3 日後に始まる期間は警告・4 日後は警告なし", w3.warn && w3.daysToStart === 3 && !w4.warn);
check("pr(1-7) 帯の字（裁定577 の逐語）・警告の句", publishBandTextOf(R[1]) === "12/14〜の期間は、まだキャストに公開していません" && publishWarnTextOf(R[0]) === "今日から始まります" && publishWarnTextOf(w3) === "始まるまであと 3 日です" && publishWarnTextOf(R[1]) === "");
check("pr(1-8) 聞く期間：確定した日に本人にまだ見えない日がある時だけ（今日・明日だけの確定は聞かない）", publishAskPeriodOf(P, [D(0), D(1)], T) === null && publishAskPeriodOf(P, [D(1), D(3)], T)?.id === "p2" && publishAskPeriodOf(P, [D(-2)], T) === null);
check("pr(1-9) セルの印：確定があって見えない日＝mark・警告中の期間は warn・今日と明日・確定なしは無し", cellUnpubOf(P, D(3), T, 1, R) === "warn" && cellUnpubOf(P, D(8), T, 1, R) === "mark" && cellUnpubOf(P, D(1), T, 1, R) === "" && cellUnpubOf(P, D(3), T, 0, R) === "");
check("pr(1-10) 窓の字：題・ボタン「今すぐ公開する」「あとで」・本文に「一度だけ」と「今日と明日の確定だけは見えます」・印「本人に未公開」", PUBLISH_ASK_TITLE === "この期間は、まだキャストに公開していません" && PUBLISH_ASK_NOW === "今すぐ公開する" && PUBLISH_ASK_LATER === "あとで" && publishAskBodyOf(P[1]).includes("公開は一度だけで、元に戻せません") && publishAskBodyOf(P[1]).includes("今日と明日の確定だけは見えます") && CELL_UNPUB_LABEL === "本人に未公開");
check("pr(1-11) 確定の時の注は「明後日以後」「今日と明日の確定は見えます」", UNPUBLISHED_NOTE.includes("明後日以後の確定は本人のマイページに出ず") && UNPUBLISHED_NOTE.includes("今日と明日の確定は見えます"));

// (2) 配線
const sb = src("app/(manage)/shift/shift-board.tsx"), cc = src("components/nox/shift-cal-cell.tsx"), css = src("app/globals.css");
check("pr(2-1) castSeesDay は状態つき・既定は確定（知らせは今日と明日の確定にも送る）・削除の seen は行の状態", sb.includes('const castSeesDay = (ymd: string, status: string = "confirmed"): boolean => !isUnpublishedDay(periodsAll, ymd, bizToday, status);') && sb.includes("castSeesDay(s.date, s.status)"));
check("pr(2-2) 確定の注 5 か所と ④ の「まだ公開していません」（版 2）は確定の窓（\"confirmed\"）で見る", (sb.match(/bizToday, "confirmed"\)/g) ?? []).length === 6);
check("pr(2-3) A：確定の入口 5 つ（採用・一括採用・調整して確定・まとめて確定・1 件確定）と版 2 の追加の入口（Q5）の後に askPublishFor", (sb.match(/askPublishFor\(/g) ?? []).length === 10 /* 呼び出し 10＝確定の入口 5＋版 2 の追加の入口 5（今日タブの追加配置・まとめて追加・日の割当 2・確定シフトの日の追加）。定義は askPublishFor = ( の形で数えない */, String((sb.match(/askPublishFor\(/g) ?? []).length));
check("pr(2-4) A：窓＝題・本文・「あとで」と「今すぐ公開する」（青＝btnGold・nowrap）・公開は publishPeriod(p, true)＝確かめの confirm を重ねない", sb.includes("data-pub-ask={askPub.id}") && sb.includes("{PUBLISH_ASK_LATER}") && sb.includes("...t.btnGold, minHeight: 48, whiteSpace: \"nowrap\"") && sb.includes("await publishPeriod(p, true)") && sb.includes("if (!fromAsk && !confirm("));
check("pr(2-5) 赤い帯：全タブの上（nav の直後）・押すと ④（publish）・警告の印 data-pub-warn", sb.includes('className={`nox-pubband${r.warn ? " nox-pubband--warn" : ""}`}') && sb.includes('openPeriodInStep(r.period as Period, "publish")') && sb.indexOf("data-pub-bands=") > sb.indexOf('<nav className="nox-subnav">'));
check("pr(2-6) セル：配置を組む（CalCell の unpub）と確定シフト（cellUnpubOf）の両方・旧「未確定（期間が未公開）」の字が無い", sb.includes("unpub={cellUnpubOf(periodsAll, ymd, bizToday, st.confirmed, pubReminds)}") && sb.includes("const unpubK = cellUnpubOf(periodsAll, ymd, bizToday, list.length, pubReminds);") && !sb.includes("未確定（期間が未公開）") && cc.includes('unpub === "warn" ? "nox-cald--pubwarn" : ""'));
check("pr(2-7) CSS：帯と印は赤（--bad）・金色なし・点滅は prefers-reduced-motion で止めて 4px の枠", /\.nox-pubband \{[^}]*color: var\(--bad\)/.test(css) && !/\.nox-pubband[^{]*\{[^}]*gold/.test(css) && /\.nox-unpub-swatch \{[^}]*background: var\(--bad\)/.test(css) && /@media \(prefers-reduced-motion: reduce\) \{\s*\.nox-pubband--warn, \.nox-cald\.nox-cald--pubwarn \{ animation: none; \}/.test(css) && css.includes(".nox-pubband--warn { border-width: 4px; }"));
check("pr(2-8) 崩れ 1：凡例の札は古い `.nox-callegend i`（9px の四角）を外す", css.includes(".nox-callegend .nox-cald-bd { position: static; font-style: normal; width: auto; height: auto; margin-right: 0; border: 0; vertical-align: baseline; }"));
check("pr(2-9) 崩れ 2：カレンダーの下の説明の 2 回目（セル＝状態色＋確定/必要人数）が無い・1 回目は残る", !sb.includes("セル＝状態色＋確定/必要人数") && sb.includes("セル＝地色は必要人数の充足・右上は期間の進行"));

// (3) 版 2（12/7 夜・Q1 ホームとナビ・Q5 追加の入口・公開の後に消える）
const lay = src("app/(manage)/layout.tsx"), dash = src("app/(manage)/dashboard/page.tsx"), band = src("components/nox/publish-band.tsx"), sn = src("components/ui/side-nav.tsx"), nv = src("components/ui/nav.tsx"), nt = src("lib/nox/ui/nav-tabs.ts"), sa = src("app/(manage)/shift/shift-add-form.tsx"), dp = src("app/(manage)/shift/day-add-panel.tsx");
check("pr(3-1) Q1 ナビ：NavItem に dot・左のナビと下のタブ（2 か所）が赤い点を描く", nt.includes("dot?: boolean") && sn.includes('{it.dot ? <span className="nox-nav-dot" data-nav-dot="1"') && (nv.match(/\{it\.dot \? <span className="nox-nav-dot" data-nav-dot="1"/g) ?? []).length === 2);
check("pr(3-2) Q1 ナビ：layout は店長以上・警告中の期間がある時だけ「シフト」に dot", lay.includes("const pubWarnDot = isManagerUp ? (await publishRemindsServerOf(supabase, (curStoreId ?? (myStoreId as string | null)) ?? null, storeHours.cutoff)).some((r) => r.warn) : false;") && lay.includes('{ href: "/shift", label: "シフト", ...(pubWarnDot ? { dot: true } : {}) }'));
check("pr(3-3) Q1 ホーム：店長以上・一番早い期間の帯を 1 本（PublishHomeBand）・押すとシフトの ④", dash.includes("const pubBand = isManagerUp ? (await publishRemindsServerOf(supabase, store?.id ?? null, cutoffOf(store)))[0] ?? null : null;") && dash.includes("{pubBand && <PublishHomeBand r={pubBand} />}") && band.includes("href={`/shift?tab=make&step=4&period=${r.period.id}`}"));
check("pr(3-4) 公開の後：load の後に router.refresh()（ナビの点とホームの帯＝サーバ側も作り直す）", sb.includes("const router = useRouter();") && /await load\(\);\n    router\.refresh\(\);/.test(sb));
check("pr(3-5) Q5：まとめて追加は確定の時だけ足した日を返す・日の割当は足した日を返す", sa.includes('if (okCount > 0) onSaved(fStatus === "confirmed" ? [...newDays, ...wishDays].map(([d]) => d) : []);') && dp.includes("if (ok > 0) await onSaved([date]);"));
void (async () => {
{
  // 読みの関数（server）：差し替えの通信で、公開の前は帯と警告・公開の後は無い
  const { publishRemindsServerOf } = await import("../lib/nox/shift/publish-remind-server");
  type Row = Record<string, unknown>;
  const mk = (rows: Record<string, Row[]>) => ({ from: (t: string) => { const f: ((r: Row) => boolean)[] = []; const b: Record<string, unknown> = {
    eq: (c: string, v: unknown) => { f.push((r) => r[c] === v); return b; }, is: (c: string, v: unknown) => { f.push((r) => (r[c] ?? null) === v); return b; }, neq: (c: string, v: unknown) => { f.push((r) => r[c] !== v); return b; },
    gte: (c: string, v: string) => { f.push((r) => String(r[c]) >= v); return b; }, lte: (c: string, v: string) => { f.push((r) => String(r[c]) <= v); return b; }, in: (c: string, vs: unknown[]) => { f.push((r) => vs.includes(r[c])); return b; },
    select: () => b, order: () => b, limit: () => b, then: (ok: (v: unknown) => void) => ok({ data: (rows[t] ?? []).filter((r) => f.every((g) => g(r))), error: null }) }; return b; } });
  const today = new Date(Date.now() + 9 * 3600e3 - 6 * 3600e3).toISOString().slice(0, 10); const DD = (n: number) => ymdAfter(today, n);
  const rows: Record<string, Row[]> = { shift_periods: [{ id: "a", store_id: "s", start_date: DD(1), end_date: DD(7), wish_deadline: null, status: "open", first_published_at: null }, { id: "b", store_id: "s", start_date: DD(8), end_date: DD(14), wish_deadline: null, status: "open", first_published_at: null }],
    shifts: [{ store_id: "s", date: DD(2), status: "confirmed" }, { store_id: "s", date: DD(9), status: "proposed" }, { store_id: "x", date: DD(2), status: "confirmed" }] };
  const tag = (rs: { period: { id: string }; warn: boolean }[]) => rs.map((r) => r.period.id + (r.warn ? "!" : "")).join(",");
  const r0 = await publishRemindsServerOf(mk(rows) as never, "s", "06:00");
  rows.shift_periods[0].first_published_at = "2026-12-07T00:00:00Z"; rows.shift_periods[0].status = "published";
  const r1 = await publishRemindsServerOf(mk(rows) as never, "s", "06:00");
  const rn = await publishRemindsServerOf(mk(rows) as never, null, "06:00");
  check("pr(3-6) 読みの関数：公開の前＝2 期間（a は警告）・公開した後＝b だけ（警告なし）・店の無い時は空", tag(r0) === "a!,b" && tag(r1) === "b" && rn.length === 0, `${tag(r0)}／${tag(r1)}`);
}

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-publish-remind OK ${pass} checks（束 H＝公開の押し忘れの 1 段目・裁定577）`);
})();
