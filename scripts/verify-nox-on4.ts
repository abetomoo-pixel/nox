/*
 * verify:nox-on4 — 便 ON-4（2026-10-26）: C2-22 来期の時給見込み（Agoora 確定 10/26 ⑨）・C2-23 席移動の料金（裁定427＋確定 ①・0182 起草＝フラグ false）・0177 残り（一括フォームの見出し）・通知の時刻表記（ON-3 live）。DB 不触。
 *  (1) C2-22 純関数: 売上スライド（ACE 型＝段 3 本）／pt スライド／報酬率軸（MUSE 型＝10 段・N＝2・W 別規定）＝給与と同じ部品（slideAt／canonOutcomeOf）と期末で一致・規定未達／連続未満／査定の注記・1 行の文
 *  (2) C2-22 配線: pay.ts が canon.forecast を積む（金額に効かない）・breakdown の next-wage 行（確定済みには出さない）・/mine の data-mine-next-wage
 *  (3) C2-23: seatKindChangeOf／seatMoveConfirmTextOf／serviceRateForSeatOf・フラグ SEAT_MOVE_PRICING_APPLIED＝false（flag.ts と mjs が同値）・register は seatMovePricingOn() のときだけ確認・0182 の形（単一トランザクション・貼り先証明・service_pre・延長行の VIP 化）
 *  (4) 0177 残り: 一括フォームの見出しが送り方式で 4 通り／(5) 通知の時刻＝翌hh:mm
 *  逆テスト（手動・各 1 回）: canonNextWageOf の規定未達チェックを外す→on4(1-3) 赤／breakdown の !input.frozen を外す→on4(2-2) 赤。
 */
import fs from "node:fs";
import { slideAt } from "../lib/nox/pay";
import { canonOutcomeOf, type CanonCtx, type PayRateTier } from "../lib/nox/rules-0175/canon";
import { canonNextWageOf, nextWageLineOf, nextWageOfPay, slideNextWageOf } from "../lib/nox/payroll/next-wage";
import { breakdownLinesOf } from "../lib/nox/payroll/breakdown-lines";
import { seatKindChangeOf, seatMoveConfirmTextOf, seatMoveInExtensionOf, serviceRateForSeatOf } from "../lib/nox/register/seat-move";
import { SEAT_MOVE_PRICING_APPLIED, seatMovePricingOn } from "../lib/nox/rules-0175/flag";
import { bulkHeadOf } from "../components/nox/issue-bulk-form";
import { shiftAddedBody, shiftProposedBody } from "../lib/nox/people/notify-text";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

// ── (1) C2-22 ──
const aceSlides = [{ at: 600000, wage: 3000 }, { at: 1000000, wage: 3500 }, { at: 1500000, wage: 4000 }];
const s1 = slideNextWageOf({ base: 2500, slides: aceSlides, value: 1223846, axis: "sales" });
check("on4(1-1) 売上スライド（ACE 型）＝今期 ¥1,223,846 → 来期 ¥3,500（slideAt と同じ）・次の段 ¥1,500,000 まであと ¥276,154・最上段は null・段なしは基本", s1?.wage === 3500 && s1.wage === Math.max(2500, slideAt(aceSlides, 1223846)) && s1.toNext === 276154 && slideNextWageOf({ base: 2500, slides: aceSlides, value: 1600000, axis: "sales" })?.toNext === null && slideNextWageOf({ base: 2500, slides: aceSlides, value: 100, axis: "sales" })?.wage === 2500, s1);
const museTiers: PayRateTier[] = JSON.parse(JSON.stringify(JSON.parse(src("docs/demo/payload/muse.json")).tables.comp_plans.find((p: { name: string }) => p.name === "MUSE Standard").pay_rate_tiers));
const ctx: CanonCtx = { tiers: museTiers, streakN: 2, prevLog: { direction: "up", streak: 1 }, salesSubtotal: 1000000, normTiers: [{ week_days_min: 1, week_days_max: 2, days_required: 6, hours_required: 30 }, { week_days_min: 3, week_days_max: 4, days_required: 12, hours_required: 60 }], weekTarget: 3, periodDays: 31, actual: { days: 14, hours: 70 }, graceMonths: 3, periodEnd: "2026-10-31" };
const f1 = canonNextWageOf(ctx, 300000, 1800); // 30% → 段 1（at 0・UP +500）・連続 2／2・規定 12 日 60h を満たす
const o1 = canonOutcomeOf({ ...ctx, decided: "apply" }, 300000);
check("on4(1-2) 報酬率軸（MUSE 型・N＝2）＝報酬率 30% → 段 1（UP +¥500）・連続 2 期・規定済み＝来期 ¥2,300＝期末に店が「適用」したときの canonOutcomeOf の upAmount と一致・段 1＝最上段", f1?.wage === 2300 && f1.wage === 1800 + o1.upAmount && f1.judge === "報酬率 30%" && f1.toNext === null && f1.note === null, { f1, up: o1.upAmount });
const f2 = canonNextWageOf({ ...ctx, actual: { days: 9, hours: 70 } }, 300000, 1800);
const f3 = canonNextWageOf({ ...ctx, prevLog: null }, 300000, 1800);
const f4 = canonNextWageOf(ctx, 450000, 1800); // 45% → 段 2（at 40・UP +300）・次の段＝報酬率 40% 未満＝売上小計 1,125,001 以上＝あと ¥125,001
const f5 = canonNextWageOf(ctx, 850000, 1800); // 85% → 査定（支給率 95%）
check("on4(1-3) 規定未達＝据え置き「規定未達のため UP なし（あと 4 日）」（31 日の期＝13 日）・連続 1／2＝据え置き（来期も同じ段なら +¥500/h）・45%＝段 2（+¥300）でも連続 1／2…ではなく前期 up 1 期＝連続 2＝¥2,100・次の段まであと ¥125,001・査定＝時給据え置き＋注記", f2?.wage === 1800 && f2.note === "規定未達のため UP なし（あと 4 日）" /* 規定 12 日×31÷30＝13 日（normRequiredOf） */ && f3?.wage === 1800 && (f3.note ?? "").startsWith("据え置き（連続 1／2 期") && f4?.wage === 2100 && f4.toNext === 125001 && f5?.wage === 1800 && (f5.note ?? "").startsWith("査定の段（支給率 95%）"), { f2, f3, f4, f5 });
const ln = nextWageLineOf(f4);
check("on4(1-4) 1 行の文＝「来期の時給見込み ¥2,100（今期の判定値 報酬率 45%・あと ¥125,001 で次の段）」＋小さく「見込み＝確定値ではありません」・スライドの無いプランは null", ln?.label === "来期の時給見込み ¥2,100（今期の判定値 報酬率 45%・あと ¥125,001 で次の段）" && (ln?.label2 ?? "").includes("見込み＝確定値ではありません") && nextWageOfPay({ eplan: { base: 2000, salesSlide: [], pointSlide: [] } }) === null && nextWageLineOf(null) === null, ln);
const payNext = { eplan: { base: 2500, salesSlide: aceSlides, pointSlide: [] }, slideBasis: { apply: "next", months: [{ month: "2026-10", sales: 1296287, pts: 0 }] }, wdays: [{ sales: 600000 }, { sales: 623846 }] };
const payCur = { ...payNext, slideBasis: { apply: "monthly", months: [{ month: "2026-10", sales: 855956, pts: 0 }] } };
const payMonthlyPrev = { ...payNext, slideBasis: { apply: "monthly", months: [{ month: "2026-10", prevMonth: "2026-09", sales: 1296287, pts: 0 }] } }; // ★ON-4 live: core が apply を monthly に書き換えた形（前月の累計で判定）
check("on4(1-5) ★r3 265（12/8 の決め）：スライドの見込みは月次・半月で前の期の累計で判定するプランだけ（prevMonth≠month＝日次の合計 ¥1,223,846）・日次（'next'）と今の期の累計（monthly で prevMonth 無し）は null・canon.forecast があればそれを優先", nextWageOfPay(payNext) === null && nextWageOfPay(payMonthlyPrev)?.judge === "売上 ¥1,223,846" && nextWageOfPay(payCur) === null && nextWageOfPay({ ...payCur, canon: { forecast: f1 } })?.axis === "pay_rate");

// ── (2) 配線 ──
const pay = src("lib/nox/pay.ts"), bd = src("lib/nox/payroll/breakdown-lines.ts"), mp = src("app/mine/page.tsx"), ws = src("lib/nox/mine/wage-server.ts");
check("on4(2-1) pay.ts＝canon.forecast＝canonNextWageOf（金額に効かない＝gross は ap.gross のまま）", pay.includes("forecast: canonNextWageOf(input.rules0175, timePayRule, wd.wage || eplan.base || 0) };") && pay.includes("gross = ap.gross;"));
const base = { wage: 2500, wHours: 100, timePay: 250000, honBack: 0, jonaiBack: 0, dohanBack: 0, ...payMonthlyPrev /* ★r3 265: 見込みが出る形（月次・前の期の累計）で配線を見る */ } as unknown as Parameters<typeof breakdownLinesOf>[0]["pay"];
const live = breakdownLinesOf({ pay: base }).earn.find((l) => l.key === "next-wage");
const frozen = breakdownLinesOf({ pay: base, frozen: true }).earn.find((l) => l.key === "next-wage");
check("on4(2-2) 給与右パネル＝スライド行の下に next-wage 行（金額 0・—）・確定済み（frozen）の明細には出さない", !!live && live.amount === 0 && live.amountText === "—" && live.label.startsWith("来期の時給見込み ¥3,500") && !frozen, live);
check("on4(2-3) /mine＝今期の時給の下に data-mine-next-wage（wage-server が同じ PayResult から nextWageOfPay）", mp.includes('data-mine-next-wage="1"') && ws.includes("next: nextWageLineOf(nextWageOfPay(me.pay as NextWagePayLike))"));

// ── (3) C2-23 ──
check("on4(3-1) 席種の変化＝卓／カウンター＝同格・VIP＝上位・確認文（上位セット中＝置換／上位延長中＝移した時の延長とこの先の延長／下位＝残す）・同種間と入金済みは確認なし", seatKindChangeOf("卓", "VIP") === "up" && seatKindChangeOf("VIP", "カウンター") === "down" && seatKindChangeOf("卓", "カウンター") === "same" && (seatMoveConfirmTextOf({ change: "up", hasExtension: false, paid: false, toKind: "VIP", serviceRateTo: 35 }) ?? "").includes("差し替えます（追加ではなく置換）") && (seatMoveConfirmTextOf({ change: "up", hasExtension: true, paid: false, toKind: "VIP", serviceRateTo: null }) ?? "").includes("とこの先の延長が VIP の延長料金になります") && (seatMoveConfirmTextOf({ change: "down", hasExtension: false, paid: false, toKind: "卓", serviceRateTo: 30 }) ?? "").includes("返金はありません") && seatMoveConfirmTextOf({ change: "same", hasExtension: false, paid: false, toKind: "卓", serviceRateTo: 30 }) === null && seatMoveConfirmTextOf({ change: "up", hasExtension: false, paid: true, toKind: "VIP", serviceRateTo: 35 }) === null && serviceRateForSeatOf({ VIP: 35 }, "VIP", 30) === 35 && serviceRateForSeatOf({ vip: "35" }, "VIP", 30) === 35 && serviceRateForSeatOf({}, "VIP", 30) === 30);
// ★#154（裁定427 ②）: 「延長中」の判定＝延長の行がある・または自動延長の店でセットの時間を過ぎている（行は会計タブを開くまで無い）。数え方はサーバと同じ（経過は完了した分・セットの時間ちょうどはセットの中）
{ const T0 = Date.UTC(2026, 10, 29, 12, 0, 0), at = (min: number, sec = 0) => T0 + min * 60000 + sec * 1000;
  const base = { hasExtensionLine: false, timeMode: "auto", timeEnd: "extend", extFee: 3000, startedAtMs: T0, setMin: 60 };
  check("on4(3-4) #154 延長中の判定＝自動延長でセットの時間を過ぎていれば行が無くても延長中（60 分ちょうど・60 分 59 秒はセットの中／61 分から延長中）・延長の行があればいつでも延長中",
    !seatMoveInExtensionOf({ ...base, nowMs: at(30) }) && !seatMoveInExtensionOf({ ...base, nowMs: at(60) }) && !seatMoveInExtensionOf({ ...base, nowMs: at(60, 59) }) && seatMoveInExtensionOf({ ...base, nowMs: at(61) }) && seatMoveInExtensionOf({ ...base, nowMs: at(100) })
    && seatMoveInExtensionOf({ ...base, hasExtensionLine: true, timeMode: "manual", nowMs: at(10) }) && !seatMoveInExtensionOf({ ...base, nowMs: at(-5) }));
  check("on4(3-5) #154 行が出来ない卓は行の有無だけ＝手動の店・時間で終わり／時間無制限の卓・延長の単価 0 の卓は、セットの時間を過ぎていても延長中にしない（サーバが行を作らない＝セットの差し替えの文のまま）・time_end が空は extend と同じ",
    !seatMoveInExtensionOf({ ...base, timeMode: "manual", nowMs: at(100) }) && !seatMoveInExtensionOf({ ...base, timeMode: null, nowMs: at(100) }) && !seatMoveInExtensionOf({ ...base, timeEnd: "end", nowMs: at(100) }) && !seatMoveInExtensionOf({ ...base, timeEnd: "unlimited", nowMs: at(100) })
    && !seatMoveInExtensionOf({ ...base, extFee: 0, nowMs: at(100) }) && !seatMoveInExtensionOf({ ...base, extFee: null, nowMs: at(100) }) && seatMoveInExtensionOf({ ...base, timeEnd: null, nowMs: at(100) }) && seatMoveInExtensionOf({ ...base, timeEnd: undefined, nowMs: at(100) }));
  const rb154 = src("app/(manage)/register/register-board.tsx");
  check("on4(3-6) #154 配線＝レジの席移動の確認は seatMoveInExtensionOf を通す（行の有無だけで見る形が残っていない）・伝票の凍結値（time_end・ext_fee・set_min・started_at）と店の time_mode を渡す",
    rb154.includes('hasExtension: seatMoveInExtensionOf({ hasExtensionLine: lines.some((l) => l.fee_kind === "extension"), timeMode, timeEnd: check.time_end, extFee: check.ext_fee, startedAtMs: new Date(check.started_at).getTime(), nowMs: Date.now(), setMin: check.set_min })')
    && !rb154.includes('hasExtension: lines.some('));
}
const fm = src("scripts/demo/rules-0175-flag.mjs"), rb = src("app/(manage)/register/register-board.tsx"), m182 = src("supabase/migrations/0182_check_move_seat_pricing.sql");
check("on4(3-2) フラグ SEAT_MOVE_PRICING_APPLIED＝true（★便 0182 2026-10-27 手貼り後）・mjs と同値・register は seatMovePricingOn() のときだけ確認を挟む", SEAT_MOVE_PRICING_APPLIED === true && seatMovePricingOn() && /SEAT_MOVE_PRICING_APPLIED = true/.test(fm) && rb.includes("if (seatMovePricingOn()) {") && rb.includes("if (text && !confirm(text)) return;"));
check("on4(3-3) 0182 の形＝単一トランザクション・貼り先証明・checks.service_pre・check_group_due＝凍結額＋増分×現在率・check_move_seat＝①置換②延長行の VIP 化（確定 ①）④⑤・ACL", m182.includes("\nbegin;\nselect 'nox-project-proof', count(*) from public.orgs;") && m182.includes("\ncommit;\n") && m182.includes("alter table public.checks add column if not exists service_pre jsonb not null default '{}'::jsonb;") && m182.includes("v_sv     := v_pre_amt + round(greatest(0, v_net - v_pf - v_pre_base) * v_rate / 100.0)::int;") && m182.includes("if v_from_kind is distinct from v_to_kind and v_paid = 0 then") && m182.includes("name_snapshot = name_snapshot || '（VIP）'") && m182.includes("revoke all on function public.check_group_due(uuid, text, boolean) from public, anon, authenticated, service_role;") && m182.includes("grant execute on function public.check_move_seat(uuid, uuid) to authenticated;") && fs.existsSync("docs/demo/handpaste_0182.md"));
// ★#155・#156（裁定427 ①②・Agoora 確定 10/26 ①・0210 の初回の卓）: 上へ移すときの確認の文＝check_move_seat の動きと同じ事を言う（文は全文を控える）
{ const RATE = "サービス料は移動時点から移動先の率（移動前の分は今の率のまま）。", VIPL = "この卓に当たる VIP 料金のルールがあれば、VIP 料金の行がまだ無いときに 1 行足します。VIP 料金が「セットごと」のルールで、VIP 用の延長パターンが無いときは、延長 1 回ごとに「VIP 料金（延長）」の行も足します（移した時に進んでいる延長があれば、その分も）。"; // ★#155 の追記（2026-12-01・束 H-2）: 延長ごとの「VIP 料金（延長）」の 1 文を足した
  const up = (o: { hasExtension: boolean; firstVisit?: boolean | null; timeMode?: string | null }) => seatMoveConfirmTextOf({ change: "up", paid: false, toKind: "VIP", serviceRateTo: null, ...o });
  const extAuto = `VIP 席へ移動します。入店時のセット料金はそのまま、いま進んでいる延長とこの先の延長が VIP の延長料金になります。${VIPL}${RATE}よろしいですか？`;
  const extManual = `VIP 席へ移動します。入店時のセット料金はそのまま、最後に足した延長（VIP の延長料金のほうが高いとき）とこの先の延長が VIP の延長料金になります。${VIPL}${RATE}よろしいですか？`;
  const setText = `VIP 席へ移動します。セット料金の行を VIP のセット料金に差し替えます（追加ではなく置換）。${VIPL}${RATE}よろしいですか？`;
  check("on4(3-7) #155 延長中に VIP へ＝「この先の延長から」と言わない・自動延長の店＝いま進んでいる延長とこの先の延長・手動の店＝最後に足した延長（VIP の額のほうが高いとき）とこの先の延長・セット中も延長中も VIP 料金の行の 1 文・timeMode を省くと手動の文",
    up({ hasExtension: true, timeMode: "auto" }) === extAuto && up({ hasExtension: true, timeMode: "manual" }) === extManual && up({ hasExtension: true }) === extManual && up({ hasExtension: true, timeMode: null }) === extManual
    && up({ hasExtension: false, timeMode: "auto" }) === setText && up({ hasExtension: false, timeMode: "manual" }) === setText && up({ hasExtension: false }) === setText
    && [extAuto, extManual, setText].every((t) => !t.includes("この先の延長から") && t.includes(VIPL)),
    { a: up({ hasExtension: true, timeMode: "auto" }), m: up({ hasExtension: true, timeMode: "manual" }), s: up({ hasExtension: false }) });
  const fvHead = "VIP 席へ移動します。初回料金の区分で開いた卓のため、セット料金の行は VIP のセット料金に差し替えません。延長は、この卓に当たる VIP 用の延長パターンがあるときだけ、", fvTail = `この先の延長が VIP の延長料金になります（無いときは今の延長料金のまま）。${VIPL}${RATE}よろしいですか？`;
  const fv = [up({ hasExtension: false, firstVisit: true, timeMode: "auto" }), up({ hasExtension: false, firstVisit: true, timeMode: "manual" }), up({ hasExtension: true, firstVisit: true, timeMode: "auto" }), up({ hasExtension: true, firstVisit: true, timeMode: "manual" })];
  check("on4(3-8) #156 初回料金の区分で開いた卓を VIP へ＝セットの行を差し替えると言わない・延長は VIP 用の延長パターンがあるときだけ（無いときは今の延長料金のまま）・VIP 料金の行の 1 文・firstVisit が false／null／省略は初回でない卓の文・下へ移す文と確認なし（同種間・入金済み）は初回でも同じ",
    fv[0] === fvHead + fvTail && fv[1] === fvHead + fvTail && fv[2] === fvHead + "いま進んでいる延長と" + fvTail && fv[3] === fvHead + "最後に足した延長（VIP の延長料金のほうが高いとき）と" + fvTail
    && fv.every((t) => !!t && !t.includes("差し替えます（追加ではなく置換）") && !t.includes("入店時のセット料金はそのまま"))
    && up({ hasExtension: false, firstVisit: false }) === setText && up({ hasExtension: false, firstVisit: null }) === setText && up({ hasExtension: true, firstVisit: false, timeMode: "auto" }) === extAuto
    && seatMoveConfirmTextOf({ change: "down", hasExtension: true, paid: false, toKind: "卓", serviceRateTo: null, firstVisit: true, timeMode: "auto" }) === seatMoveConfirmTextOf({ change: "down", hasExtension: true, paid: false, toKind: "卓", serviceRateTo: null })
    && seatMoveConfirmTextOf({ change: "up", hasExtension: false, paid: true, toKind: "VIP", serviceRateTo: null, firstVisit: true }) === null && seatMoveConfirmTextOf({ change: "same", hasExtension: false, paid: false, toKind: "VIP", serviceRateTo: null, firstVisit: true }) === null,
    fv);
  check("on4(3-9) #155・#156 配線＝レジの席移動の確認に、伝票の first_visit（true のときだけ初回）と店の time_mode を渡す",
    src("app/(manage)/register/register-board.tsx").includes("paid: payments.length > 0, toKind, serviceRateTo: null, firstVisit: check.first_visit === true, timeMode });"));
}

// ── (4)(5) ──
check("on4(4-1) 一括フォームの見出し＝送り方式で（実費＝タクシー代の立替／定額徴収／店負担／なし＝前借りだけ）", bulkHeadOf("actual") === "前借り（貸付）／送り（タクシー代の立替）の一括発行" && bulkHeadOf("flat") === "前借り（貸付）／送り（定額徴収）の一括発行" && bulkHeadOf("store") === "前借り（貸付）／送り（店負担）の一括発行" && bulkHeadOf("none") === "前借り（貸付）の一括発行（送りは「なし」の店）" && src("components/nox/issue-bulk-form.tsx").includes("data-bulk-head={okuriMode ?? \"actual\"}>{bulkHeadOf(okuriMode, dailyStore)}</h3>") /* ★税の束 0270（#135）: 第 2 引数 dailyStore を足した */ && bulkHeadOf("actual", true) === "送り（タクシー代の立替）の一括記録" && bulkHeadOf("none", true).includes("前借りなし"));
check("on4(5-1) 通知の時刻＝他の画面と同じ「翌02:00」（ON-3 live で 26:00 表記を発見）", shiftAddedBody("2026-10-28", "20:00", "26:00") === "10/28（水） 20:00–翌02:00 のシフトが確定しました" && shiftProposedBody("2026-11-04", "21:00", "26:00").startsWith("11/4（水） 21:00–翌02:00 のシフト案が届きました"));

if (fails.length) { console.error(`verify:nox-on4 FAIL ${fails.length}（pass ${pass}）\n` + fails.map((f) => ` - ${f}`).join("\n")); process.exit(1); }
console.log(`verify:nox-on4 OK ${pass} checks（C2-22 来期の時給見込み・C2-23 席移動の料金（0182 起草）・0177 残り・通知の時刻）`);
