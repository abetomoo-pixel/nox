// verify:nox-g10（門 10・相談役 12/12 23:40 の 1-a と d）: 先払いの後の扱い（指名・紹介・時間料金の字・開始の時刻の断り）と mig 0315 の形と 390 幅のメニュー。
//   見張り：レジの画面で payments.length を使う分岐の名簿（数と字）を pin する＝先払い（leave_id あり）を数えるか数えないかを分岐ごとに決めた後で、黙って増えたら赤。
import { loginFailTextOf, LOGIN_LIMIT_JA } from "./fixtures-signin"; // ★門 11
import fs from "node:fs";
import { createHash } from "node:crypto";
import { TERMS_SOURCE, termsPublicMdOf, termsBlocksOf } from "../lib/nox/terms";
import { PLAN_MONTH_LOCKED_JA, planLockedMinMonthOf, planEntryMonthOf, planEntryBumpedJaOf, planSwitchMinOf, planMonthRangeOf, storeFromYmOf, planMonthRangeForCastOf, PLAN_MONTH_RANGE_NOTE_JA } from "../lib/nox/cast/plan-switch";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean) => { if (ok) pass++; else fails.push(label); };
const rb = fs.readFileSync("app/(manage)/register/register-board.tsx", "utf8");
const flag = fs.readFileSync("lib/nox/rules-0175/flag.ts", "utf8");
const e2 = fs.readFileSync("lib/nox/register/e2-time.ts", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");
const mig = fs.readFileSync("supabase/migrations/0315_prepay_nom_referral.sql", "utf8").replace(/\r/g, "");

// (1) payments.length の分岐の名簿（12 か所＝コメント 2・座席の移動の paid 1・aGate／lineGate／nomPaidGate の旗 off の形 3・prepayOnly 1・paidFrozen 1・開始の時刻の直し 2・クリア 1・手順の段 1）
const PIN = [
  "payments.length > 0 でボタンを出さない",                       // コメント（行の削除）
  "paid: payments.length > 0, toKind",                              // 席の移動の確かめの字（先払いも入金に数える＝今のまま）
  ": payments.length > 0; // ★束 E（裁定583・0281）",              // aGate の旗 off の形
  ": payments.length > 0); // ★束 E（",                             // lineGate の旗 off の形
  "const nomPaidGate = mig0315On() ? payments.some((p) => !isPrepayRow(p)) : payments.length > 0;",
  "const prepayOnly = migLeaveYOn() && payments.length > 0 && payments.every((p) => isPrepayRow(p));",
  "const paidFrozen = mig0282On() && payments.length > 0;",          // 伝票の丸め（DB も先払いを数える＝今のまま）
  "!kioskNoms && payments.length === 0 && (",                       // 開始の時刻の直し（2 か所・止めたまま）
  "return n > 0 && payments.length === 0 && check?.status === \"open\"", // 商品をクリア（今のまま＝決め 477）
  "payments.length と allCovered のみを読む",                       // コメント（手順の段）
  "!allCovered && payments.length === 0 ? 1",                        // 手順の段
  "if (!voidCanSubmitOf(voidChip, voidReason, payments.length > 0, mig0359On())) return;", // ★便 E 取消の理由（0359 の check_void と同じ＝先払いも入金に数える）
  "const on = mig0359On(); const paid = payments.length > 0;",       // ★便 E 取消の窓の見出し・札の要る要らない（同じ見分け）
];
const n = rb.split("payments.length").length - 1;
check(`g10(1) レジの画面の payments.length は 14 か所（今 ${n}）`, n === 14); // ★便 E（12/22）: 取消の理由の 2 か所を足した（12→14）
for (const p of PIN) check(`g10(1) 名簿の分岐が在る：${p.slice(0, 50)}`, rb.includes(p));
check("g10(1) 開始の時刻の直しは 2 か所とも止めたまま", rb.split("!kioskNoms && payments.length === 0 && (").length - 1 === 2);
// (2) 指名・紹介は nomPaidGate・時間料金の字は aGate
check("g10(2) 指名の自動の行の止め（lockDerive）は nomPaidGate", rb.includes('const lockDerive = feeBusy || check.status !== "open" || nomPaidGate;'));
check("g10(2) 「入金後は指名料・同伴料の変更はできません」は nomPaidGate の時だけ", /\{nomPaidGate && check\.status === "open" && \([^\n]*\n[^\n]*\n\s*入金後は指名料・同伴料の変更はできません/.test(rb));
check("g10(2) 紹介を付ける・外すは !nomPaidGate", rb.includes('{check.status === "open" && !referral.frozen_at && !nomPaidGate && ('));
check("g10(2) 「入金済みのため時間料金は凍結されています」は aGate の時だけ（先払いだけの時は出さない）", /\{aGate [^\n]*\n\s*\? "入金済みのため時間料金は凍結されています（訂正は取消から）。"/.test(rb));
// (3) 開始の時刻の断りの字
check("g10(3) 断りの字は相談役の字のまま", e2.includes('export const STARTED_AT_PREPAY_NOTE = "先払いの後は開始の時刻を直せません（訂正は取消から）";'));
check("g10(3) 断りの字は先払いだけの時に 2 か所とも出す", rb.split("prepayOnly && <span data-started-fix-prepay=\"1\"").length - 1 === 2);
// (4) 旗
check("g10(4) MIG_0315_APPLIED は true（0315 を 2026-12-13 03:04:01 に本番に当てた後）", /export const MIG_0315_APPLIED = true;/.test(flag));
check("g10(4) mig0315On は案 Y の旗の後", flag.includes("export function mig0315On(): boolean { return override0315 ?? (MIG_0315_APPLIED && migLeaveYOn()); }"));
// (5) mig 0315 の形
check("g10(5) mig は begin と commit が 1 組", mig.split("\nbegin;\n").length === 2 && mig.split("\ncommit;\n").length === 2);
check("g10(5) 先頭のコメントに検証の貼り先証明", mig.includes("--     select 'nox-project-proof', count(*) from public.orgs;"));
check("g10(5) 指名の数え方に leave_id is null", mig.includes("select count(*) into v_paycnt from public.payments where check_id = p_check_id and leave_id is null;"));
check("g10(5) 紹介を外すの数え方に leave_id is null", mig.includes("select count(*) into v_paycnt from public.payments where check_id = v_chk.id and leave_id is null;"));
check("g10(5) 作り直すのは 2 本だけ（紹介を付ける・開始の時刻は触らない）", (mig.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length === 2 && !/FUNCTION public\.check_referral_set|FUNCTION public\.check_set_started_at/.test(mig));
check("g10(5) 2 本とも anon と public から外し authenticated に戻す", mig.includes("revoke execute on function public.check_set_nominations(uuid, jsonb) from public, anon;") && mig.includes("grant execute on function public.check_set_nominations(uuid, jsonb) to authenticated;") && mig.includes("revoke execute on function public.check_referral_remove(uuid) from public, anon;") && mig.includes("grant execute on function public.check_referral_remove(uuid) to authenticated;"));
// (6) 390 幅のメニュー
check("g10(6) その他の操作のメニューは右寄せ・画面の幅を超えない", /\.nox-moreops-list \{ position: absolute; top: calc\(100% \+ 4px\); right: 0; left: auto; max-width: calc\(100vw - 16px\);/.test(css));
// (8) 食い違い 9（待遇プランの切替日・相談役 12/13 00:20）：2 つの画面で選べる月が同じ／確定した月は画面でもサーバでも断る／同じ月は上書き／入口は月の 1 日
{
  const cb = fs.readFileSync("app/(manage)/casts/casts-board.tsx", "utf8"), cs = fs.readFileSync("app/(manage)/master/cast-comp/comp-sections.tsx", "utf8"), ms = fs.readFileSync("components/ui/month-step.tsx", "utf8");
  const m16 = fs.readFileSync("supabase/migrations/0316_plan_month_cutover.sql", "utf8").replace(/\r/g, "");
  check("g10(8-1) 訳の字は相談役の字のまま", PLAN_MONTH_LOCKED_JA === "この月は給与を確定済みのため選べません");
  check("g10(8-2) 確定の境：回なし＝柵なし・月末まで確定＝次の月から・前半（15 日）まで確定＝次の月から（その月は選べない側）",
    planLockedMinMonthOf(null) === null && planLockedMinMonthOf(planSwitchMinOf([{ period: "2026-11", period_end: null }])) === "2026-12"
    && planLockedMinMonthOf(planSwitchMinOf([{ period: "2026-12", period_end: "2026-12-15" }])) === "2027-01"
    && planLockedMinMonthOf(planSwitchMinOf([{ period: "2026-10", period_end: null }, { period: "2026-11", period_end: null }])) === "2026-12");
  check("g10(8-3) 入口の月：確定済みなら次の未確定の月の 1 日・そうでなければその月の 1 日",
    JSON.stringify(planEntryMonthOf("2026-11", "2026-12-01")) === JSON.stringify({ ym: "2026-12", from: "2026-12-01", bumped: true })
    && JSON.stringify(planEntryMonthOf("2027-01", "2026-12-01")) === JSON.stringify({ ym: "2027-01", from: "2027-01-01", bumped: false })
    && JSON.stringify(planEntryMonthOf("2026-12", "2026-12-16")) === JSON.stringify({ ym: "2027-01", from: "2027-01-01", bumped: true })
    && planEntryMonthOf("2026-12", null).from === "2026-12-01"
    && planEntryBumpedJaOf("2026-11", "2026-12") === "2026 年 11 月は給与を確定済みのため、2026 年 12 月分から適用します");
  check("g10(8-4) 2 つの画面の選べる月は同じ式（planSwitchMinOf の下限→planMonthRangeOf）・確定の境を部品に渡す",
    /* ★門 11（相談役 12/13 11:45）: 3 つ目の引数＝店を作った月（確定 0 件の店の下限）を 2 つの画面とも渡す形に張り替えた */
    /* ★門 12（相談役 12/13 13:00）: キャストごとの下の端（planMonthRangeForCastOf）で包む形に張り替えた */
    cb.includes("{...planMonthRangeForCastOf(planMonthRangeOf(today, mig0205On() ? planMin : null, mig0205On() ? planStoreFrom : null), (planRowsOf[selCast.id] ?? []).find((r) => r.valid_to === null)?.valid_from ?? null)}")
    && cb.includes("lockedMin={mig0316On() ? planLockedMinMonthOf(planMin) : null}")
    && cs.includes("const monthRange = () => planMonthRangeOf(bizToday(bizCutoff), mig0316On() ? planMin : null, mig0316On() ? planStoreFrom : null);") && cs.includes("setPlanMin(planSwitchMinOf(")
    && cs.includes("{...monthRangeOf(c.id)} lockedMin={mig0316On() ? planLockedMinMonthOf(planMin) : null}")
    && JSON.stringify(planMonthRangeOf("2026-12-13", "2026-11-01")) === JSON.stringify({ min: "2026-11", max: "2027-12" }));
  check("g10(8-6) ★門 11（相談役 12/13 11:45）: 給与の確定 0 件の店は、選べる月の下の端＝店を作った月（今月より後にはしない）・確定がある店は今のまま（確定していない一番古い月）・2 つの画面とも店の created_at を読む",
    JSON.stringify(planMonthRangeOf("2026-12-13", null, "2026-11")) === JSON.stringify({ min: "2026-11", max: "2027-12" }) /* 確定 0 件・店を作った月が先月＝先月を選べる */
    && JSON.stringify(planMonthRangeOf("2026-12-13", null, "2026-12")) === JSON.stringify({ min: "2026-12", max: "2027-12" }) /* 今月に作った店＝今月から */
    && JSON.stringify(planMonthRangeOf("2026-12-13", null, "2027-02")) === JSON.stringify({ min: "2026-12", max: "2027-12" }) /* 今月より後にはしない */
    && JSON.stringify(planMonthRangeOf("2026-12-13", null)) === JSON.stringify({ min: "2026-12", max: "2027-12" }) /* 渡さなければ今までどおり今月 */
    && JSON.stringify(planMonthRangeOf("2026-12-13", "2026-11-01", "2026-08")) === JSON.stringify({ min: "2026-11", max: "2027-12" }) /* 確定がある店は今のまま（店を作った月を見ない） */
    && JSON.stringify(planMonthRangeOf("2026-12-13", "2026-10-16", "2026-08")) === JSON.stringify({ min: "2026-11", max: "2027-12" })
    && storeFromYmOf("2026-10-31T15:30:00+00:00") === "2026-11" /* 日本の時刻で読む */ && storeFromYmOf(null) === null && storeFromYmOf("x") === null
    && cb.includes('void supabase.from("stores").select("created_at").eq("id", storeId).maybeSingle().then(({ data }) => setPlanStoreFrom(storeFromYmOf(')
    && cb.includes("if (mig0205On()) planRangeRead(selCast.store_id); /* ★門 11 */ }}>割り当てる</button>")
    && cs.includes('void supabase.from("stores").select("created_at").eq("id", storeId).maybeSingle().then(({ data }) => setPlanStoreFrom(storeFromYmOf('));
  check("g10(8-9) ★門 12（相談役 12/13 13:00）: 下の端をキャストごとに＝店の端と今の割当（開いた行）の始まりの月の後の方（同じ月は選べる＝上書き）・割当が無い人は店の端のまま・上の端は越えない・2 つの画面とも同じ式（サーバの決まりは変えない）",
    JSON.stringify(planMonthRangeForCastOf({ min: "2026-08", max: "2027-12" }, "2026-12-01")) === JSON.stringify({ min: "2026-12", max: "2027-12" }) /* 今月からの割当＝先月は選べない・今月（上書き）は選べる */
    && JSON.stringify(planMonthRangeForCastOf({ min: "2026-08", max: "2027-12" }, null)) === JSON.stringify({ min: "2026-08", max: "2027-12" }) /* 割当が無い人＝店の端まで */
    && JSON.stringify(planMonthRangeForCastOf({ min: "2026-11", max: "2027-12" }, "2026-09-16")) === JSON.stringify({ min: "2026-11", max: "2027-12" }) /* 割当が店の端より前＝店の端 */
    && JSON.stringify(planMonthRangeForCastOf({ min: "2026-12", max: "2027-12" }, "2028-02-01")) === JSON.stringify({ min: "2027-12", max: "2027-12" }) /* 上の端を越えない */
    && JSON.stringify(planMonthRangeForCastOf(planMonthRangeOf("2026-12-13", null, "2026-08"), "2026-12-01")) === JSON.stringify({ min: "2026-12", max: "2027-12" })
    && cs.includes("const monthRangeOf = (cid: string) => planMonthRangeForCastOf(monthRange(), cpOf(cid)?.valid_from ?? null);") && cs.includes("monthDefaultOf = (cid: string): string => planMonthDefaultOf(bizToday(bizCutoff), cpOf(cid)?.valid_from ?? null, monthRangeOf(cid));")
    && (cb.match(/planMonthRangeForCastOf\(planMonthRangeOf\(today, mig0205On\(\) \? planMin : null, mig0205On\(\) \? planStoreFrom : null\), \(planRowsOf\[selCast\.id\] \?\? \[\]\)\.find\(\(r\) => r\.valid_to === null\)\?\.valid_from \?\? null\)/g) ?? []).length === 2);
  check("g10(8-9b) ★門 12（相談役 12/13 13:10 の決めの字）: 選べる月の注＝「給与を確定した月と、今のプランが始まった月より前は選べません。」・キャストの詳細とマスタで同じ字・前の 1 文（今日より前の日付も選べます）は無い・「上書きは維持されます…」は残す",
    PLAN_MONTH_RANGE_NOTE_JA === "給与を確定した月と、今のプランが始まった月より前は選べません。"
    && cb.includes("{NOTE_PLAN_SWITCH} {mig0205On() ? PLAN_MONTH_RANGE_NOTE_JA") && !cb.includes("今日より前の日付も選べます")
    && cs.includes('{isManagerUp && mig0316On() && <p style={{ ...note, margin: "0 0 8px" }} data-plan-month-note="1">{PLAN_MONTH_RANGE_NOTE_JA}</p>}'));
  check("g10(8-7) ★門 11（相談役 12/13 11:45）: マスタ › キャスト割当の表＝列の左右の余白を詰める（nox-assignwrap・1280 幅で「変更」まで入る）・ボタンの字を折り返さない・送り口の印を見える色・1279 幅以下で「横に送れます」の字（★門 12：表が枠に入らない幅は札＝欄の名前・「変更」は中央・札では「横に送れます」を出さない）",
    cs.includes('<div className="nox-tablewrap plain nox-assignwrap">') /* ★門 12（相談役 12/13 14:30 の案 2）: 名前の列を止める形は外し、表が枠に入らない幅は札（@container）に張り替え */
    && !css.includes(".nox-assignwrap .nox-table th:first-child, .nox-assignwrap .nox-table td:first-child { position: sticky") && !cs.includes("nox-assignwrap stickyfirst")
    && cs.includes('<div className="nox-assignbox" data-assign-box="1">') && css.includes(".nox-assignbox { container-type: inline-size; }") && css.includes("@container (max-width: 654px) {")
    && !cs.includes("nox-assignhint") && !cs.includes("表は横に送れます") && !css.includes(".nox-assignhint") /* ★門 13（相談役 12/13 17:05 の 1）: 金色の字は外した＝どの幅でも出ない */
    && css.includes(".nox-assignbox .nox-assignwrap .nox-table td[data-label]::before { content: attr(data-label);") && css.includes(".nox-assignbox .nox-assignwrap .nox-table thead { display: none; }")
    && ['<td data-label="プラン">', 'data-label="進捗">', '<td data-label="適用する月">', '<td data-label="上書き">'].every((x) => cs.includes(x)) /* 欄の名前を札に出す */
    && cs.includes('<td className="assign-ops">') && css.includes(".nox-assignbox .nox-assignwrap .nox-table td.assign-ops { display: flex; justify-content: center; margin-top: 4px; }") /* 「変更」は中央 */
    && css.includes(".nox-assignwrap .nox-table th, .nox-assignwrap .nox-table td { padding-left: 6px; padding-right: 6px; }") && css.includes(".nox-assignwrap .nox-table td button { white-space: nowrap; }")
    && css.includes(".nox-tablewrap.nox-assignwrap { scrollbar-width: thin; scrollbar-color: var(--gold) var(--line); padding-bottom: 4px; }") && !css.includes("@media (max-width: 1279px) { .nox-assignhint"));
  check("g10(8-8b) ★門 11（相談役 12/13 02:50 の 3・10:15）: 検査のログインの失敗は字で出して投げる（上限は環境の訳）・error を捨てていた 9 か所（cast-photo 1・categories 2・ext-menu 1・inventory 4・pricing-apply 1）を signInOrThrow に",
    loginFailTextOf("managerB1", "Request rate limit reached") === "ログインに失敗（managerB1）: Request rate limit reached／" + LOGIN_LIMIT_JA
    && loginFailTextOf("x", "Invalid login credentials") === "ログインに失敗（x）: Invalid login credentials" && !LOGIN_LIMIT_JA.includes("dev")
    && [["scripts/verify-nox-cast-photo.ts", 1], ["scripts/verify-nox-categories.ts", 2], ["scripts/verify-nox-ext-menu.ts", 1], ["scripts/verify-nox-inventory.ts", 4], ["scripts/verify-nox-pricing-apply.ts", 1]].every(([f, n]) => { const t = fs.readFileSync(f as string, "utf8"); return (t.match(/await signInOrThrow\(/g) ?? []).length === n && !/^\s*await \w+\.auth\.signInWithPassword\(/m.test(t); }));
  check("g10(8-5) 月の部品：確定の境より前の月へは ◀ を押せない・訳の字を出す", ms.includes("const prevLocked = !!lockedMin && prev < lockedMin;") && ms.includes("{PLAN_MONTH_LOCKED_JA}</span>}") && ms.includes("disabled={!canPrev}"));
  check("g10(8-6) 同じ月は上書き：旗のときは 2 つの画面とも月の 1 日をそのまま送る（サーバ 0316 が同じ月を上書き）",
    cs.includes("p_valid_from: mig0316On() ? validFrom : planValidFromArgOf(validFrom, cp?.valid_from) });") && cb.includes("p_valid_from: planForm.from });"));
  check("g10(8-7) 入口は月の 1 日：体入・報酬型の保存（旗のとき）・本採用は cast_trial_decide が決めて字を出す",
    cb.includes("p_valid_from: te ? te.from : trialAdd.start });") && cb.includes("p_valid_from: re ? re.from : null });") && cb.includes("const he = mig0316On() && mig0201cOn() ? planEntryMonthOf(today.slice(0, 7), await planMinRead(c.store_id)) : null;"));
  check("g10(8-8) 旗 MIG_0316_APPLIED は true（0316 を 2026-12-13 03:04:17 に本番に当てた後）", /export const MIG_0316_APPLIED = true;/.test(flag) && flag.includes("return override0316 ?? (MIG_0316_APPLIED && mig0205On());"));
  check("g10(8-9) mig 0316：begin と commit が 1 組・作り直すのは set_cast_plan と cast_trial_decide の 2 本・grant の形",
    m16.split("\nbegin;\n").length === 2 && m16.split("\ncommit;\n").length === 2 && (m16.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length === 2
    && m16.includes("revoke execute on function public.set_cast_plan(uuid, uuid, jsonb, date) from public, anon;") && m16.includes("grant execute on function public.cast_trial_decide(uuid, text, uuid, date) to authenticated;"));
  check("g10(8-10) サーバ：同じ月＝その場で上書き・確定した期の柵（'period finalized'）は日付ありも日付なしも残る・本採用は月の 1 日（確定済みなら次の月）",
    m16.includes("if v_cur_from is not null and date_trunc('month', p_valid_from) = date_trunc('month', v_cur_from) then")
    && (m16.match(/raise exception 'period finalized'/g) ?? []).length === 2
    && m16.includes("v_plan_from := date_trunc('month', v_from)::date;") && m16.includes("if v_last_end is not null and v_plan_from <= v_last_end then v_plan_from := (date_trunc('month', v_last_end) + interval '1 month')::date; end if;")
    && m16.includes("perform public.set_cast_plan(p_cast_id, v_plan, '{}'::jsonb, v_plan_from);"));
}
// (9) 規約の 2 行（相談役 12/13 00:25・00:35・Agoora の決め 12/12 23:11）：公開の /terms に英字の役の名が 0・弁護士に送った 公開する全文.md との差は役の名の 2 行だけ
//   公開する全文.md は docs/tmp（git の外）＝その sha256（2e6ae3b5…＝docs/tmp/terms_1202/v1.0/SHA256.txt）で照らす：今の公開の字から 2 行を前の字に戻すと、1 バイトも違わず 公開する全文.md になる事
{
  const pub = termsPublicMdOf(fs.readFileSync("docs/legal/terms_store_v1.0_draft.md", "utf8")); // ★12/23（1.1）: 弁護士に送った字との照らしは 1.0 の md で見る
  const now11 = termsPublicMdOf(fs.readFileSync(TERMS_SOURCE, "utf8"));
  const shown = termsBlocksOf(pub.md).map((x) => [x.text ?? "", ...(x.items ?? [])].join("\n")).join("\n");
  check("g10(9-1) 公開の /terms の字に英字の役の名（owner・manager・staff・cast）が 0 か所", !/\b(owner|manager|staff|cast)\b/i.test(shown) && !/\b(owner|manager|staff|cast)\b/i.test(pub.md) && !/\b(owner|manager|staff|cast)\b/i.test(now11.md));
  const pairs: [string, string][] = [
    ["「利用者」＝店舗が NOX に登録したアカウントの使用者（owner／manager／staff／cast）。", "「利用者」＝店舗が NOX に登録したアカウントの使用者（オーナー／店長／スタッフ／キャスト）。"],
    ["1. 店舗は owner アカウントの管理責任を負い、利用者の役割（manager／staff／cast）を店舗の判断で付与します。", "1. 店舗はオーナーのアカウントの管理責任を負い、利用者の役割（店長／スタッフ／キャスト）を店舗の判断で付与します。"],
  ];
  let back = pub.md; let once = true;
  for (const [old, now] of pairs) { if (back.split(now).length !== 2) once = false; back = back.replace(now, old); }
  const lines = (s: string) => s.split("\n");
  const changed = lines(pub.md).filter((l, i) => l !== lines(back)[i]).length;
  check(`g10(9-2) 公開の字と 公開する全文.md（2e6ae3b5…）の差は役の名の 2 行だけ（2 行を前の字に戻すと sha256 が一致・違う行 ${changed}）`,
    once && changed === 2 && createHash("sha256").update(back, "utf8").digest("hex") === "2e6ae3b520edad6c6b8be4718e84dcc54eced477ce77ad1901eab7d9e6d8febd");
}
if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
// (10) ★門 10b（Agoora 12/13 01:44）: 2 つの LP のフッターに利用規約のリンク（行き先 /terms・プライバシーポリシーの前）
{
  const tp = fs.readFileSync("lib/nox/terms.ts", "utf8");
  check("g10(10-0) TERMS_PATH は /terms", tp.includes('export const TERMS_PATH = "/terms";'));
  for (const [file, k] of [["app/lp/page.tsx", "lp"], ["app/lp-next/page.tsx", "lp-next"]] as const) {
    const s = fs.readFileSync(file, "utf8"), link = `<Link href={TERMS_PATH} data-terms-link="${k}">利用規約</Link>`;
    check(`g10(10) ${k} のフッターに利用規約のリンク（/terms）が 1 つ・プライバシーポリシーの前`, s.split(link).length === 2 && s.includes('import { TERMS_PATH } from "@/lib/nox/terms";') && s.indexOf(link) < s.indexOf(`data-privacy-link="${k}"`));
  }
}
if (fails.length) { console.error(fails.join("\n")); process.exit(1); }
console.log(`verify:nox-g10 ALL PASS (${pass} assertions)`);
