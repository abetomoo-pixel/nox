/*
 * verify:nox-mine-settings — mig0160 ★5（裁定326-1／326-7／追補1-4・起票96・2026-09-30）: /mine の店設定 setter set_store_mine_settings の係留（最小段・便 P160-3）。
 *   npm run verify:nox-mine-settings（env: SUPABASE_DB_URL・seed:f0 済み）。Postgres 直結の 1 トランザクション内で JWT を emulate（fixtures-pgtx）→ 最後に ROLLBACK＝残留 0。
 *
 *  ms(1) 8 キーの白名単＋enum: 8 キー全部を一度に merge できる（既存キーは保持）・bad key／bad payslip_visibility／bad shift_request_mode／bad type（contract_ack は boolean）／bad patch（{}・null）
 *  ms(2) 権限: manager 自店は可・他店（A2）は forbidden・staff（can_crm）は forbidden・cast は forbidden・他 org の manager は forbidden・audit 'set_store_mine_settings' が 1 行増える
 *  ms(3) ★起票272（time_basis_272 の mig を当てた後）: set_store_pay_time_basis の 2 回目の予約＝切り替わり済みの予約を履歴 pay_time_basis_hist に残す（今の値は書き換えない）・同じ月の予約し直しは履歴を増やさない・
 *        3 回目は履歴 2 行（古い順）・1 回目は履歴の鍵を作らない・形の違う履歴は 1 行の配列に置き換わる・監査の前後に履歴の鍵・役の柵と値の検査は前と同じ。基準は lib の payTimeBasisOf で引く（DB の中に基準を引く関数は無い）
 *  ms(0) fixture・ROLLBACK 後に settings_json 不変
 *  逆テスト 1 本（手動・1 回）: ms(1-2) の期待語 'bad key' を 'bad kex' にする→赤・戻して緑。
 */
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";
import { pgTx } from "./fixtures-pgtx";
import { payTimeBasisOf } from "../lib/nox/payroll/time-basis"; // ★起票272

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }

async function main() {
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, statement_timeout: 120000 });
  await db.connect();
  const { one, errOf, as, uidOf } = pgTx(db);
  try {
    const A1 = await one<{ id: string; org_id: string; s: Record<string, unknown> | null }>("select id, org_id, settings_json s from public.stores where name='NOX-VERIFY-A1'");
    const A2 = await one<{ id: string }>("select id from public.stores where name='NOX-VERIFY-A2'");
    const owner = await uidOf("ownerA"), mgr = await uidOf("managerA1"), crm = await uidOf("staffCrmOnA1"), cast = await uidOf("castA1a"), mgrB = await uidOf("managerB1");
    check("ms(0-1) fixture: A1／A2／owner-a／manager-a1／staff-crm／cast-a1a／manager-b1", !!A1 && !!A2 && !!owner && !!mgr && !!crm && !!cast && !!mgrB);
    const before = JSON.stringify(A1.s);
    const settings = async () => (await one<{ s: Record<string, unknown> }>("select settings_json s from public.stores where id=$1", [A1.id])).s;
    const nAudit = async () => (await one<{ n: number }>("select count(*)::int n from public.audit_logs where org_id=$1 and action='set_store_mine_settings'", [A1.org_id])).n;
    const call = (who: { auth_user_id: string }, store: string, patch: unknown) => as(who, "select public.set_store_mine_settings($1, $2::jsonb)", [store, JSON.stringify(patch)]);
    const FULL = { payslip_visibility: "net_only", drink_claim: "on", punch_correction_request: "on", ranking: "on", ranking_show_others: "off", reservation_request: "on", shift_request_mode: "off_only", contract_ack: true };
    await db.query("begin");
    try {
      const a0 = await nAudit();
      // (1) 8 キー
      const r1 = await call(mgr, A1.id, FULL);
      const s1 = await settings();
      check("ms(1-1) manager 自店: 8 キーを一度に merge（値は enum どおり・既存キー okuri_mode 等は保持）・audit +1", r1.ok && Object.entries(FULL).every(([k, v]) => s1[k] === v) && Object.keys(A1.s ?? {}).every((k) => k in s1) && (await nAudit()) === a0 + 1, errOf(r1) + JSON.stringify(s1));
      const r2 = await call(mgr, A1.id, { payslip_visibility: "detail" });
      const s2 = await settings();
      check("ms(1-2) 1 キーだけの patch は他 7 キーを保持（payslip_visibility→detail・drink_claim は on のまま）", r2.ok && s2.payslip_visibility === "detail" && s2.drink_claim === "on" && s2.shift_request_mode === "off_only" && s2.contract_ack === true, errOf(r2));
      const bk = await call(mgr, A1.id, { okuri_mode: "flat" });
      check("ms(1-3) 白名単外のキー（okuri_mode）→ 'bad key'（他 setter の領分に触れない）", !bk.ok && bk.err.includes("bad key"), errOf(bk));
      const bv = await call(mgr, A1.id, { payslip_visibility: "all" });
      const bm = await call(mgr, A1.id, { shift_request_mode: "wish" });
      const bt = await call(mgr, A1.id, { contract_ack: "true" });
      const bd = await call(mgr, A1.id, { drink_claim: true });
      check("ms(1-4) enum 外 → 'bad payslip_visibility'／'bad shift_request_mode'・型違い（contract_ack 文字列・drink_claim boolean）→ 'bad type'", !bv.ok && bv.err.includes("bad payslip_visibility") && !bm.ok && bm.err.includes("bad shift_request_mode") && !bt.ok && bt.err.includes("bad type") && !bd.ok && bd.err.includes("bad type"), [errOf(bv), errOf(bm), errOf(bt), errOf(bd)].join(" | "));
      const be = await call(mgr, A1.id, {});
      const bn = await as(mgr, "select public.set_store_mine_settings($1, null)", [A1.id]);
      const ba = await call(mgr, A1.id, ["ranking"]);
      check("ms(1-5) {}／null／配列 → 'bad patch'", !be.ok && be.err.includes("bad patch") && !bn.ok && bn.err.includes("bad patch") && !ba.ok && ba.err.includes("bad patch"), [errOf(be), errOf(bn), errOf(ba)].join(" | "));
      // (2) 権限
      const a1 = await nAudit();
      const oA2 = await call(owner, A2.id, { ranking: "off" });
      const mA2 = await call(mgr, A2.id, { ranking: "off" });
      const st = await call(crm, A1.id, { ranking: "off" });
      const ca = await call(cast, A1.id, { ranking: "off" });
      const mb = await call(mgrB, A1.id, { ranking: "off" });
      check("ms(2-1) owner は他店 A2 も可・manager-a1 の A2 は forbidden・staff（can_crm）／cast／他 org manager は forbidden（audit は owner の 1 行だけ増える）",
        oA2.ok && !mA2.ok && mA2.err.includes("forbidden") && !st.ok && st.err.includes("forbidden") && !ca.ok && ca.err.includes("forbidden") && !mb.ok && mb.err.includes("forbidden") && (await nAudit()) === a1 + 1,
        [errOf(oA2), errOf(mA2), errOf(st), errOf(ca), errOf(mb)].join(" | "));
      const an = await as("anon", "select public.set_store_mine_settings($1, $2::jsonb)", [A1.id, JSON.stringify({ ranking: "off" })]);
      check("ms(2-2) anon は permission denied for function", !an.ok && an.err.includes("permission denied for function"), errOf(an));
      // (3) ★起票272: 勤務時間の計算基準の 2 回目の予約（取引の中だけ・ROLLBACK で消える）
      {
        const cal = await one<{ m0: string; m1: string; mp: string; mpp: string }>(
          "select to_char(m, 'YYYY-MM-DD') m0, to_char(m + interval '1 month', 'YYYY-MM-DD') m1, to_char(m - interval '1 month', 'YYYY-MM-DD') mp, to_char(m - interval '2 month', 'YYYY-MM-DD') mpp from (select date_trunc('month', now() at time zone 'Asia/Tokyo') m) x");
        const setTb = (o: Record<string, unknown>) => db.query("update public.stores set settings_json = (coalesce(settings_json, '{}'::jsonb) - 'pay_time_basis' - 'pay_time_basis_next' - 'pay_time_basis_next_from' - 'pay_time_basis_hist') || $2::jsonb where id = $1", [A1.id, JSON.stringify(o)]);
        const tbCall = (who: { auth_user_id: string }, store: string, v: string, ap: string) => as(who, "select public.set_store_pay_time_basis($1, $2, $3)", [store, v, ap]);
        const nTb = async (withHist = false) => (await one<{ n: number }>("select count(*)::int n from public.audit_logs where org_id=$1 and action='set_store_pay_time_basis'" + (withHist ? " and before_json ? 'pay_time_basis_hist' and after_json ? 'pay_time_basis_hist' and after_json->>'apply' = 'next'" : ""), [A1.org_id])).n;
        type Hist = { from?: string; value?: string }[] | undefined;
        const histIs = (h: unknown, exp: [string, string][]) => Array.isArray(h) && h.length === exp.length && exp.every(([f, v], i) => (h as NonNullable<Hist>)[i]?.from === f && (h as NonNullable<Hist>)[i]?.value === v);
        const t0 = await nTb(), th0 = await nTb(true);
        // 例：今の値 実打刻・先月に「確定シフト」を予約（今月の 1 日から＝もう切り替わった）→ 今月「実打刻」へ戻す予約（来月の 1 日から）
        await setTb({ pay_time_basis: "punch", pay_time_basis_next: "shift", pay_time_basis_next_from: cal.m0 });
        const r1 = await tbCall(mgr, A1.id, "punch", "next");
        const s1 = await settings();
        check("ms(3-1) ★起票272 2 回目の予約: 切り替わり済みの予約（今月の 1 日から shift）が履歴に残る・今の値は punch のまま・予約＝punch（来月の 1 日から）・基準＝先月 punch／今月 shift（戻らない）／来月 punch",
          r1.ok && s1.pay_time_basis === "punch" && histIs(s1.pay_time_basis_hist, [[cal.m0, "shift"]]) && s1.pay_time_basis_next === "punch" && s1.pay_time_basis_next_from === cal.m1
          && payTimeBasisOf(s1, cal.mp) === "punch" && payTimeBasisOf(s1, cal.m0) === "shift" && payTimeBasisOf(s1, cal.m1) === "punch", errOf(r1) + JSON.stringify({ hist: s1.pay_time_basis_hist, next: s1.pay_time_basis_next, from: s1.pay_time_basis_next_from, cal }));
        const r2 = await tbCall(mgr, A1.id, "shift", "next");
        const s2 = await settings();
        check("ms(3-2) ★起票272 同じ月の中の予約し直し（切替日が同じ）: 履歴は 1 行のまま・予約だけ shift に上書き・今月 shift／来月 shift",
          r2.ok && histIs(s2.pay_time_basis_hist, [[cal.m0, "shift"]]) && s2.pay_time_basis_next === "shift" && s2.pay_time_basis_next_from === cal.m1 && payTimeBasisOf(s2, cal.m0) === "shift" && payTimeBasisOf(s2, cal.m1) === "shift", errOf(r2) + JSON.stringify(s2.pay_time_basis_hist));
        await setTb({ pay_time_basis: "punch", pay_time_basis_hist: [{ from: cal.mpp, value: "shift" }], pay_time_basis_next: "punch", pay_time_basis_next_from: cal.mp });
        const r3 = await tbCall(owner, A1.id, "shift", "next");
        const s3 = await settings();
        check("ms(3-3) ★起票272 3 回目の予約（履歴 1 行＋切り替わり済みの予約）: 履歴 2 行（古い順）・基準＝先々月 shift／先月 punch／今月 punch／来月 shift",
          r3.ok && histIs(s3.pay_time_basis_hist, [[cal.mpp, "shift"], [cal.mp, "punch"]]) && s3.pay_time_basis === "punch" && s3.pay_time_basis_next === "shift" && s3.pay_time_basis_next_from === cal.m1
          && [cal.mpp, cal.mp, cal.m0, cal.m1].map((d) => payTimeBasisOf(s3, d)).join() === "shift,punch,punch,shift", errOf(r3) + JSON.stringify(s3.pay_time_basis_hist));
        await setTb({ pay_time_basis: "punch" });
        const r4 = await tbCall(mgr, A1.id, "shift", "next");
        const s4 = await settings();
        await setTb({ pay_time_basis: "punch", pay_time_basis_hist: "x", pay_time_basis_next: "shift", pay_time_basis_next_from: cal.m0 });
        const r5 = await tbCall(mgr, A1.id, "punch", "next");
        const s5 = await settings();
        check("ms(3-4) ★起票272 予約の無い店の 1 回目は履歴の鍵を作らない（今までどおり）・形の違う履歴（配列でない）は 1 行の配列に置き換わる",
          r4.ok && !("pay_time_basis_hist" in s4) && s4.pay_time_basis_next === "shift" && s4.pay_time_basis_next_from === cal.m1 && r5.ok && histIs(s5.pay_time_basis_hist, [[cal.m0, "shift"]]), [errOf(r4), errOf(r5)].join(" | ") + JSON.stringify({ s4: s4.pay_time_basis_hist, s5: s5.pay_time_basis_hist }));
        check("ms(3-5) ★起票272 監査: 通った 5 回ぶん増える・5 行とも前と後に履歴の鍵がある", (await nTb()) === t0 + 5 && (await nTb(true)) === th0 + 5, JSON.stringify({ all: [t0, await nTb()], hist: [th0, await nTb(true)] }));
        const a5 = await nTb();
        const g1 = await tbCall(mgr, A2.id, "shift", "next"), g2 = await tbCall(cast, A1.id, "shift", "next"), g3 = await tbCall(mgrB, A1.id, "shift", "next"), g4 = await tbCall(crm, A1.id, "shift", "next");
        const b1 = await tbCall(mgr, A1.id, "daily", "next"), b2 = await tbCall(mgr, A1.id, "shift", "later");
        check("ms(3-6) ★起票272 柵は前と同じ: manager-a1 の A2／cast／他 org の manager／staff は forbidden・値は 'bad pay_time_basis'／'bad apply'・断られた呼び出しは監査も設定も残さない",
          [g1, g2, g3, g4].every((x) => !x.ok && x.err.includes("forbidden")) && !b1.ok && b1.err.includes("bad pay_time_basis") && !b2.ok && b2.err.includes("bad apply") && (await nTb()) === a5 && JSON.stringify(await settings()) === JSON.stringify(s5),
          [g1, g2, g3, g4, b1, b2].map(errOf).join(" | "));
      }
    } finally {
      await db.query("rollback");
    }
    check("ms(0-2) ROLLBACK 後: A1 の settings_json 不変（残留 0）", JSON.stringify(await settings()) === before);
  } finally {
    await db.end().catch(() => undefined);
  }
  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-mine-settings ALL PASS (${pass} assertions)`);
  console.log("/mine 店設定(0160 ★5・裁定326-1／326-7／追補1-4): 8 キー merge・1 キー保持・bad key/enum/type/patch・owner 全店・manager 自店・staff/cast/他org forbidden・anon BLOCKED・ROLLBACK 残留 0");
}

main().catch((e) => { console.error(e); process.exit(1); });
