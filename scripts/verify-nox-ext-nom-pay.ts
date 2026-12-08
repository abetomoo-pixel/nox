/**
 * verify-nox-ext-nom-pay — ★0279（延長指名の作り替え ②・裁定567・568・525）の給与の式だけを見る（DB を使わない・純関数 payOf と buildPayInput）。
 *   (1) 入力 ext が無い＝玲奈 golden（T1b 5931／源泉 125802）と 1 バイト同じ・結果に extHonBack／extJonaiBack のキーが無い。
 *   (2) ext が全部 0＝総支給と手取りが無い時と同じ（キーだけ増える）。
 *   (3) 定額：回ごとに 延長時のバック額×back_pct÷100 を切り捨て（行ごと＝裁定525-2）・延長時のバック額 null＝指名バックと同額・0＝付けない。
 *   (4) 割合：請求した額の和×率・Σ の後に roundYen 1 回（裁定567-6・567-7）。
 *   (5) 無料の指名（裁定568-2・568-7）：定額の本数から引く・割合には効かない。
 *   (6) R1（相談役 12/2 17:37・裁定490-2・490 の追記 4）：体入中のバック「なし」＝体入の日の延長のバックも 0（回と額を引く・無料の伝票を二重に引かない）・「同じ」＝引かない。trialRawOf が体入の期間の営業日の分を集める。
 * 使い方: npx tsx scripts/verify-nox-ext-nom-pay.ts
 */
import { payOf, type CompPlan, type ExtNomInput } from "../lib/nox/pay";
import { REINA_INPUT, P_HI } from "./fixtures-pay";
import { trialRawOf } from "../lib/nox/payroll/trial";
import type { TrialBackExclude } from "../lib/nox/pay";

let n = 0; let bad = 0;
const check = (label: string, ok: boolean, info?: unknown) => { n++; if (!ok) { bad++; console.log(`  ✗ ${label}`, info ?? ""); } else console.log(`  ✓ ${label}`); };
const Z: ExtNomInput = { hon100: 0, hon50: 0, jonai100: 0, jonai50: 0, honAmt: 0, jonaiAmt: 0, honFree: 0, jonaiFree: 0 };
const withExt = (ext: ExtNomInput, plan: CompPlan = P_HI) => payOf({ ...REINA_INPUT, plan, cast: { ...REINA_INPUT.cast, ext } });

// (1)
const g = payOf(REINA_INPUT);
check("(1) ext なし＝T1b wage 5931・源泉 125802", g.wage === 5931 && g.withholding === 125_802, { wage: g.wage, w: g.withholding });
check("(1) ext なし＝結果に extHonBack／extJonaiBack のキーが無い", !("extHonBack" in g) && !("extJonaiBack" in g));

// (2)
const z = withExt(Z);
check("(2) ext が全部 0＝総支給・手取り・指名バックが同じ", z.gross === g.gross && z.net === g.net && z.honBack === g.honBack && z.jonaiBack === g.jonaiBack, { g: g.gross, z: z.gross });
check("(2) ext が全部 0＝extHonBack 0・extJonaiBack 0 のキーがある", z.extHonBack === 0 && z.extJonaiBack === 0);

// (3) P_HI＝本指名 4000・場内 1500（per_count）
const a = withExt({ ...Z, hon100: 2, hon50: 1, jonai100: 1, jonai50: 3 });
check("(3) 定額 本指名 満額 2 回＋半額 1 回＝4000×2＋2000＝10000", a.extHonBack === 10_000, a.extHonBack);
check("(3) 定額 場内 満額 1 回＋半額 3 回＝1500＋750×3＝3750", a.extJonaiBack === 3_750, a.extJonaiBack);
check("(3) 総支給は延長のバックの分だけ増える", a.gross === g.gross + 13_750, { a: a.gross, g: g.gross });
const odd = withExt({ ...Z, hon50: 2, jonai50: 1 }, { ...P_HI, honExtBack: 1001, jonaiExtBack: 0 });
check("(3) 延長時のバック額 1001 の半額＝500（行ごとに切り捨て）×2＝1000", odd.extHonBack === 1000, odd.extHonBack);
check("(3) 延長時のバック額 0＝付けない", odd.extJonaiBack === 0, odd.extJonaiBack);
const nul = withExt({ ...Z, hon100: 1 }, { ...P_HI, honExtBack: null });
check("(3) 延長時のバック額 null＝本指名バックと同額 4000", nul.extHonBack === 4000, nul.extHonBack);

// (4) 割合
const rp: CompPlan = { ...P_HI, honBackMode: "rate", honBackRate: 20, jonaiBackMode: "rate", jonaiBackRate: 15 };
const r = withExt({ ...Z, hon100: 1, hon50: 1, honAmt: 4500, jonai100: 1, jonai50: 1, jonaiAmt: 3750 }, rp);
check("(4) 割合 本指名 (3000＋1500)×20％＝900", r.extHonBack === 900, r.extHonBack);
check("(4) 割合 場内 (2500＋1250)×15％＝562.5→563（roundYen 1 回）", r.extJonaiBack === 563, r.extJonaiBack);

// (5) 無料の指名
const f = withExt({ ...Z, honFree: 3, jonaiFree: 40 });
check("(5) 定額 本指名 48 本 − 無料 3＝45 本×4000", f.honBack === 45 * 4000, f.honBack);
check("(5) 定額 場内 30 本 − 無料 40＝0 本（下は 0）", f.jonaiBack === 0, f.jonaiBack);
const fr = withExt({ ...Z, honFree: 3 }, rp);
const r0 = payOf({ ...REINA_INPUT, plan: rp });
check("(5) 割合には効かない（母数は請求した額）", fr.honBack === r0.honBack, { fr: fr.honBack, r0: r0.honBack });

// (6) R1：体入中のバック「なし」
const TX0: TrialBackExclude = { hon: 0, jonai: 0, dohan: 0, honShimeiAmt: 0, jonaiShimeiAmt: 0, drink: 0, champ: 0, bottle: 0, calculated: 0, sales: 0 };
const withTx = (ext: ExtNomInput, tx: TrialBackExclude, plan: CompPlan = P_HI) => payOf({ ...REINA_INPUT, plan, cast: { ...REINA_INPUT.cast, ext }, trialBackExclude: tx });
const t1 = withTx({ ...Z, hon100: 3, hon50: 1 }, { ...TX0, ext: { ...Z, hon100: 2 } });
check("(6) 「なし」体入の日の満額 2 回を引く＝満額 1 回＋半額 1 回＝4000＋2000", t1.extHonBack === 6000, t1.extHonBack);
const t2 = withTx({ ...Z, hon100: 1 }, { ...TX0, ext: { ...Z, hon100: 5 } });
check("(6) 「なし」引きすぎは 0 で止まる", t2.extHonBack === 0, t2.extHonBack);
const t3 = withTx({ ...Z, honAmt: 4500, hon100: 2 }, { ...TX0, ext: { ...Z, honAmt: 3000, hon100: 1 } }, rp);
check("(6) 「なし」割合＝(4500−3000)×20％＝300", t3.extHonBack === 300, t3.extHonBack);
// 本指名 48 本・無料 2（うち体入の日 1）・体入の日の本指名 5 本＝(48−1)−5＝42 本（体入の日の無料を二重に引かない）
const t4 = withTx({ ...Z, honFree: 2 }, { ...TX0, hon: 5, ext: { ...Z, honFree: 1 } });
check("(6) 「なし」無料の伝票は体入の日の分を除いて引く＝(48−(2−1))−5＝42 本×4000", t4.honBack === 42 * 4000, t4.honBack);
const t5 = withExt({ ...Z, hon100: 3 });
check("(6) 「同じ」（除外なし）＝引かない＝4000×3", t5.extHonBack === 12000, t5.extHonBack);
const tr = trialRawOf({ start: "2026-12-05", end: "2026-12-10" }, 3000, "none", [{ bizDate: "2026-12-06", hours: 5 }],
  { sales: [], shimeiAmt: new Map(), backs: new Map(), champBottle: new Map(), ext: new Map([["2026-12-06", { ...Z, hon100: 1, honAmt: 3000 }], ["2026-12-20", { ...Z, hon100: 4 }]]) });
check("(6) trialRawOf は体入の期間の営業日の延長だけを集める", tr?.exclude?.ext?.hon100 === 1 && tr?.exclude?.ext?.honAmt === 3000, tr?.exclude?.ext);
const trS = trialRawOf({ start: "2026-12-05", end: "2026-12-10" }, 3000, "same", [{ bizDate: "2026-12-06", hours: 5 }],
  { sales: [], shimeiAmt: new Map(), backs: new Map(), champBottle: new Map(), ext: new Map([["2026-12-06", { ...Z, hon100: 1 }]]) });
check("(6) trialRawOf「同じ」は除外を作らない", !trS?.exclude, trS);
const trN = trialRawOf({ start: "2026-12-05", end: "2026-12-10" }, 3000, "none", [{ bizDate: "2026-12-06", hours: 5 }], { sales: [], shimeiAmt: new Map(), backs: new Map(), champBottle: new Map() });
check("(6) trialRawOf は src.ext が無ければ ext のキーを持たない（旗 false＝1 バイト同値）", !!trN?.exclude && !("ext" in trN.exclude), trN?.exclude);

console.log(`verify:nox-ext-nom-pay ${bad === 0 ? "OK" : "NG"} ${n} checks${bad ? `（NG ${bad}）` : ""}`);
if (bad) process.exit(1);
