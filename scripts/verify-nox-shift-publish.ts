/**
 * verify-nox-shift-publish（束 D・mig 0275・裁定569・12/4 の CC が TESTS.md 3 節の (1)(2) を書いた＝DB を使わない段だけ）
 *   (1) 純関数：everPublishedOf・publishedAcceptingOf・isUnpublishedDay・UNPUBLISHED_NOTE／FLOW_NOTE
 *   (2) 配線（逐語の pin）：公開は shift_period_publish の 1 か所・published を書くのは締切の保存だけ・castSeesDay の 10 か所・監査の語・mig の収蔵
 *   (3)(4)（DB・12/4 に足した）：0275 が当たった本番の関数を、1 つの取引の中で役を替えて呼ぶ（材料は取引の中だけ・最後に ROLLBACK）。試走 docs/tmp/plan_1203/D/trial_0275.mjs（全 18 件 OK）の段から、本体を流す所を抜いた物。
 */
import fs from "node:fs";
import pg from "pg";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }
import * as PST from "../lib/nox/shift/period-stage"; // ★裁定589（12/8 R2-V の張り替え）: isUnpublishedDay・UNPUBLISHED_NOTE は外した＝無い事を名前で見る
import * as FLOW from "../lib/nox/shift/flow";
const { everPublishedOf, publishedAcceptingOf } = PST; const { FLOW_NOTE } = FLOW;
import { auditActionJa } from "../lib/nox/audit/action-label";
import { fnTextOf } from "./fixtures-fn-src";
import { BOARD, ENTRIES, OPS } from "./fixtures-confirm-entries"; // ★上の段の便: 確定の入口の名簿
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// (1)
check("sp(1-1) everPublishedOf：first_published_at ありは true・null で published は true・null で open は false",
  everPublishedOf({ status: "open", first_published_at: "2026-12-01T00:00:00Z" }) && everPublishedOf({ status: "published", first_published_at: null }) && !everPublishedOf({ status: "open", first_published_at: null }));
check("sp(1-2) publishedAcceptingOf：締切なし false・締切＝今日 true・昨日 false・open は false",
  !publishedAcceptingOf({ status: "published", wish_deadline: null }, "2026-12-04") && publishedAcceptingOf({ status: "published", wish_deadline: "2026-12-04" }, "2026-12-04")
  && !publishedAcceptingOf({ status: "published", wish_deadline: "2026-12-03" }, "2026-12-04") && !publishedAcceptingOf({ status: "open", wish_deadline: "2026-12-10" }, "2026-12-04"));
// ★裁定589-a（12/8 R2-V の張り替え・1 対 1）: client の「本人に未公開の日」の判定（isUnpublishedDay）は外した＝確定はいつの分でも本人に見える（0277 の shift_day_visible_to_cast）。
//   画面は判定を持たない（印・知らせの柵が無い）＝lib にも shift-board・まとめて追加・日の割当にも無い
check("sp(1-3) isUnpublishedDay（期間の未公開で本人に見えない日）は lib に無い・shift-board／shift-add-form／day-add-panel に判定（isUnpublishedDay・castSeesDay・notifyOkOf）が無い",
  !("isUnpublishedDay" in PST) && !("CAST_SEES_CONFIRMED_AHEAD_DAYS" in PST) && ["app/(manage)/shift/shift-board.tsx", "app/(manage)/shift/shift-add-form.tsx", "app/(manage)/shift/day-add-panel.tsx"].every((p) => { const s = src(p).replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n"); return !/isUnpublishedDay\(|castSeesDay\(|notifyOkOf\(/.test(s); }));
check("sp(1-4) 字：UNPUBLISHED_NOTE（まだ本人には公開されません）は無い・FLOW_NOTE に fixed はあり public は無い（★裁定589: 本人へ公開の段を外した）",
  !("UNPUBLISHED_NOTE" in FLOW) && typeof (FLOW_NOTE as Record<string, string>).fixed === "string" && (FLOW_NOTE as Record<string, string>).public === undefined);
// (2)
const sb = src("app/(manage)/shift/shift-board.tsx");
const count = (s: string, x: string) => s.split(x).length - 1;
// ★裁定589-b・c（12/8 R2-V の張り替え・1 対 1）: 公開（rpc shift_period_publish）・締切の保存（p_status published）・知らせの柵 castSeesDay 10 か所・未公開の注の印は外した＝確定の知らせは notifyConfirmed（いつも）
check("sp(2-1) shift-board：公開の rpc(\"shift_period_publish\") は 0・p_status: \"published\" は 0・castSeesDay( は 0・未公開の注の印は無い",
  count(sb, 'rpc("shift_period_publish"') === 0 && count(sb, 'p_status: "published"') === 0 && count(sb, "castSeesDay(") === 0 && !sb.includes("data-shift-unpublished-warn"),
  `${count(sb, 'rpc("shift_period_publish"')}・${count(sb, 'p_status: "published"')}・${count(sb, "castSeesDay(")}`);
// ★上の段の便の張り替え（相談役 12/23 夜）: 前は notifyConfirmed( が shift-board に 7 か所。3 か所はまとめた部品 confirmDraftOne（plan-ops）の中へ移った＝入口 7 つを名前で並べ、どこで知らせるかを 1 つずつ見る
{ const board = ENTRIES.filter((e) => e.file === BOARD), n = (s: string, x: string) => count(s, x + "(supabase");
  const got = board.map((e) => { const f = fnTextOf(sb, e.fn); return `${e.fn}:${n(f, "notifyConfirmed")}/${n(f, "confirmDraftOne")}`; }), want = board.map((e) => `${e.fn}:${e.via === "そのまま" ? "1/0" : "0/1"}`);
  check("sp(2-1b) 確定の入口 7 つ（採用・一括採用・［今日］・調整して確定・希望を調整して確定・まとめて確定・行の確定）が、知らせを直に 1 回か、まとめた部品を 1 回呼ぶ・名簿の外に呼ぶ所は無い",
    board.length === 7 && got.join() === want.join() && n(sb, "notifyConfirmed") === board.filter((e) => e.via === "そのまま").length && n(sb, "confirmDraftOne") === board.filter((e) => e.via !== "そのまま").length, got.join("・"));
  const one = fnTextOf(src(OPS), "confirmDraftOne");
  check("sp(2-1c) まとめた部品 confirmDraftOne の中の知らせは 1 か所・確定の書込の後", count(one, "notifyConfirmed(") === 1 && count(one, 'rpc("shift_plan_confirm"') === 1 && one.indexOf('rpc("shift_plan_confirm"') < one.indexOf("notifyConfirmed("), `${count(one, "notifyConfirmed(")}`); }
check("sp(2-2) 監査の語：shift_period_publish に日本語の語がある（辞書の字）", auditActionJa("shift_period_publish") !== "shift_period_publish" && /公開/.test(auditActionJa("shift_period_publish")), auditActionJa("shift_period_publish"));
const mig = src("supabase/migrations/0275_shift_publish_569.sql");
check("sp(2-3) mig 0275 の収蔵：新しい 2 本（shift_period_publish・shift_day_visible_to_cast）・first_published_at の列・begin と commit が 1 つずつ",
  mig.includes("CREATE OR REPLACE FUNCTION public.shift_period_publish(p_id uuid)") && mig.includes("CREATE OR REPLACE FUNCTION public.shift_day_visible_to_cast(p_store_id uuid, p_date date)") && mig.includes("first_published_at")
  && (mig.match(/^begin;$/gm) ?? []).length === 1 && (mig.match(/^commit;$/gm) ?? []).length === 1);
check("sp(2-4) mig 0275：公開の関数は課金の柵（A 形）・anon に実行権なし", mig.includes("if not public.billing_writable_of(public.auth_org_id()) then raise exception 'billing locked'; end if;") && mig.includes("revoke all on function public.shift_period_publish(uuid) from public, anon;"));

// (3)(4) DB（TESTS.md 3 節）＝0275 の後の本番の関数・NOX-VERIFY-A1 の材料は取引の中だけ
async function dbPart() {
  const url = process.env.SUPABASE_DB_URL; if (!url) { fails.push("(3) SUPABASE_DB_URL が無い"); return; }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false }, application_name: "nox-verify-shift-publish" }); await c.connect();
  const claims = async (auid: string) => { await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: auid, role: "authenticated" }), auid]); await c.query("set local role authenticated"); };
  type R = { ok: true; rows: Record<string, unknown>[] } | { ok: false; msg: string };
  const as = async (auid: string, sql: string, args: unknown[] = [], keep = false): Promise<R> => { await c.query("savepoint s1"); try { await claims(auid); const r = await c.query(sql, args); await c.query("reset role"); if (keep) await c.query("release savepoint s1"); else await c.query("rollback to savepoint s1"); return { ok: true, rows: r.rows }; } catch (e) { await c.query("rollback to savepoint s1"); await c.query("reset role"); return { ok: false, msg: (e as Error).message }; } };
  const msg = (r: R) => (r.ok ? "通った" : r.msg);
  const A1 = "0f748408-659a-4a94-8efd-8b093efb9dbd";
  const fn0 = (await c.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace")).rows[0].n as number;
  console.log(`[教訓128] pg_proc(public) before = ${fn0}`);
  try {
    await c.query("begin"); await c.query("set local lock_timeout = '5s'");
    const has = (await c.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('shift_period_publish','shift_day_visible_to_cast')")).rows[0].n;
    check("sp(3-0) 0275 の 2 本が本番に在る", has === 2, String(has));
    if (has !== 2) return;
    const ppl = (await c.query("select u.email e, u.auth_user_id::text auid, u.id::text uid from public.users u where u.email in ('nox-verify-manager-a1@example.com','nox-verify-cast-a1a@example.com','nox-verify-cast-a1b@example.com','nox-verify-staff-a1@example.com')")).rows as { e: string; auid: string; uid: string }[];
    const P = (x: string) => ppl.find((p) => p.e.startsWith(x))!;
    const mgr = P("nox-verify-manager-a1"), c1u = P("nox-verify-cast-a1a"), c2u = P("nox-verify-cast-a1b"), stf = P("nox-verify-staff-a1");
    const cid = async (uid: string) => (await c.query("select id::text id from public.casts where user_id = $1::uuid and store_id = $2 and is_active", [uid, A1])).rows[0].id as string;
    const c1 = await cid(c1u.uid), c2 = await cid(c2u.uid);
    const org = (await c.query("select org_id::text o from public.stores where id = $1", [A1])).rows[0].o as string;
    const today = (await c.query("select public.biz_date_of($1::uuid, now())::text d", [A1])).rows[0].d as string;
    const dd = async (n: number) => (await c.query("select ($1::date + $2::int)::text d", [today, n])).rows[0].d as string;
    const Dm3 = await dd(-3), Dm1 = await dd(-1), D0 = await dd(0), D1 = await dd(1), D2 = await dd(2), D3 = await dd(3), D5 = await dd(5), D6 = await dd(6), D10 = await dd(10);
    const p0 = (await c.query("insert into public.shift_periods (org_id, store_id, start_date, end_date, status, created_by) values ($1, $2, $3::date, $4::date, 'open', $5::uuid) returning id::text id", [org, A1, Dm3, D5, mgr.uid])).rows[0].id as string;
    const ins = async (cast: string, d: string, st: string) => (await c.query("insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, created_by, period_id) values ($1, $2, $3::uuid, $4::date, '20:00', '24:00', $5, $6::uuid, $7) returning id::text id", [org, A1, cast, d, st, mgr.uid, d <= D5 && d >= Dm3 ? p0 : null])).rows[0].id as string;
    const sY = await ins(c1, Dm1, "confirmed"), sT = await ins(c1, D0, "confirmed"), sM = await ins(c1, D1, "confirmed"), sP = await ins(c1, D2, "proposed"), sF = await ins(c1, D10, "confirmed"), sO = await ins(c2, Dm1, "confirmed");
    const all = [sY, sT, sM, sP, sF, sO];
    const vis = async (auid: string) => { const r = await as(auid, "select id::text id from public.shifts where store_id = $1 and id = any($2::uuid[])", [A1, all]); return new Set(r.ok ? r.rows.map((x) => String(x.id)) : []); };
    const v1 = await vis(c1u.auid);
    // ★0276（裁定577 B・12/7 夜・相談役の許しで 1 対 1 の張り替え）: 公開前の期間でも、確定は今日と明日なら本人に見える。明後日の確定と、今日・明日の店の仮（planned）は見えない。
    // ★0277（裁定589-a・12/8 R2-V の張り替え＝verify_after_0277.patch・1 対 1）: 確定はいつの分でも本人に見える（未公開の期間の明後日も見える）・今日以後の店の仮は期間に依らず見えない・
    //   確認待ち・今日より前の行は見える（shift_day_visible_to_cast の本文＝null は false／confirmed は true／日 < 営業日の今日は true／ほかは false）。
    //   明後日の確定と店の仮の材料は、この段の中だけ savepoint の内側で c2 に作り、確かめた後に戻す（ほかの段の材料と数＝店長は 6 行・は変えない）。
    await c.query("savepoint sp31");
    const xT = await ins(c2, D0, "planned"), xM = await ins(c2, D1, "planned"), xA = await ins(c2, D2, "confirmed");
    const r31 = await as(c2u.auid, "select id::text id from public.shifts where store_id = $1 and id = any($2::uuid[])", [A1, [xT, xM, xA, sO]]);
    const v1b = new Set(r31.ok ? r31.rows.map((x) => String(x.id)) : []);
    await c.query("rollback to savepoint sp31");
    check("sp(3-1) T2→0276→0277：公開前の期間で、確定は今日・明日・明後日・10 日後とも本人に見える・店の仮は今日と明日でも見えない・確認待ち（明後日）・昨日の確定・期間の外は見える",
      v1.has(sT) && v1.has(sM) && v1.has(sY) && v1.has(sP) && v1.has(sF) && r31.ok && v1b.has(xA) && !v1b.has(xT) && !v1b.has(xM) && v1b.has(sO), `c1 ${v1.size}・c2 ${[...v1b].length}（${r31.ok ? "" : msg(r31)}）`);
    check("sp(3-2) T3：ほかのキャストの行は見えない", !v1.has(sO));
    const past = (await c.query("select id::text id from public.shifts where cast_id = $1::uuid and status = 'confirmed' and date < $2::date and id = any($3::uuid[])", [c1, today, all])).rows.map((x) => String(x.id));
    check("sp(4-1) 今日より前の確定（給与の側＝collect.ts の confirmed）は全部本人に見える＝マイページの勤怠と給与の見込みがずれない", past.length === 1 && past.every((id) => v1.has(id)), String(past.length));
    check("sp(3-3) T5：店長は 6 行とも見える", (await vis(mgr.auid)).size === 6);
    const pub = await as(mgr.auid, "select public.shift_period_publish($1::uuid)", [p0], true);
    const v2 = await vis(c1u.auid);
    const fp = (await c.query("select status, first_published_at is not null f from public.shift_periods where id = $1", [p0])).rows[0];
    const au = (await c.query("select count(*)::int n from public.audit_logs where action = 'shift_period_publish' and target = $1", ["shift_periods:" + p0])).rows[0].n;
    check("sp(3-4) T7：公開 → 本人に今日・明日も見える・first_published_at・監査 1 行", pub.ok && v2.has(sT) && v2.has(sM) && fp.status === "published" && fp.f && au === 1, msg(pub));
    const again = await as(mgr.auid, "select public.shift_period_publish($1::uuid)", [p0]);
    check("sp(3-5) T8：もう一度は 'already published'", !again.ok && /already published/.test(msg(again)), msg(again));
    const back = await as(mgr.auid, "select public.shift_period_set($1::uuid, $2::uuid, $3::date, $4::date, null, 'open')", [p0, A1, Dm3, D5]);
    check("sp(3-6) T9：公開済みは戻せない 'published is final'", !back.ok && /published is final/.test(msg(back)), msg(back));
    const viaSet = await as(mgr.auid, "select public.shift_period_set(null, $1::uuid, '2031-03-01'::date, '2031-03-10'::date, null, 'published')", [A1]);
    check("sp(3-7) T10：shift_period_set で published は 'use publish'", !viaSet.ok && /use publish/.test(msg(viaSet)), msg(viaSet));
    const bad = await as(mgr.auid, "select public.shift_period_set($1::uuid, $2::uuid, $3::date, $4::date, $5::date, 'published')", [p0, A1, Dm3, D5, D6]);
    check("sp(3-8) T11：締切＝終了日+1 は 'bad deadline'", !bad.ok && /bad deadline/.test(msg(bad)), msg(bad));
    const dl = await as(mgr.auid, "select public.shift_period_set($1::uuid, $2::uuid, $3::date, $4::date, $5::date, 'published')", [p0, A1, Dm3, D5, D2], true);
    const mine = await as(c1u.auid, "select start_date::text s, end_date::text e, wish_deadline::text w from public.shift_open_periods_mine()");
    const wish = await as(c1u.auid, "select public.shift_wish_submit($1::date, '20:00', '24:00', 'work')", [D3]);
    check("sp(3-9) T11・T12：締切＝今日+2 の公開済みの期間は受付中（返りに開始日・終了日・締切の行・希望を出せる）", dl.ok && mine.ok && mine.rows.some((r) => r.s === Dm3 && r.e === D5 && r.w === D2) && wish.ok, `${msg(dl)}・${msg(mine)}・${msg(wish)}`);
    const sf = await as(stf.auid, "select public.shift_period_publish($1::uuid)", [p0]);
    check("sp(3-10) T14：シフトの許可の無いスタッフは forbidden", !sf.ok && /forbidden/.test(msg(sf)), msg(sf));
    for (const [nm, sql] of [["shift_period_publish", "select public.shift_period_publish(gen_random_uuid())"], ["shift_day_visible_to_cast", "select public.shift_day_visible_to_cast(gen_random_uuid(), current_date, 'confirmed')" /* ★0276（束 H）: 3 引数 */]] as const) {
      await c.query("savepoint an"); let m = "通った"; try { await c.query("set local role anon"); await c.query(sql); } catch (e) { m = (e as Error).message; } finally { await c.query("rollback to savepoint an"); await c.query("reset role"); }
      check(`sp(3-11) T15：anon は ${nm} を呼べない（permission denied for function）`, /permission denied for function/.test(m), m);
    }
    const up = await as(c1u.auid, "update public.shift_periods set first_published_at = now() where id = $1", [p0]);
    const tr = await as(c1u.auid, "truncate public.shift_periods");
    check("sp(3-12) T16：キャストは shift_periods を update・truncate できない", !up.ok && /permission denied/.test(msg(up)) && !tr.ok && /permission denied/.test(msg(tr)), `${msg(up)}・${msg(tr)}`);
  } finally {
    await c.query("rollback").catch(() => undefined);
    const fn1 = (await c.query("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace")).rows[0].n as number;
    console.log(`[教訓128] pg_proc(public) after = ${fn1}`);
    check("sp(3-13) 関数の数は前後で同じ（材料は取引の中だけ）", fn0 === fn1, `${fn0}→${fn1}`);
    await c.end();
  }
}
dbPart().catch((e) => fails.push("(3) 台本のエラー " + (e as Error).message)).finally(() => {
  if (fails.length) { console.log(`verify:nox-shift-publish NG ${fails.length}件`); for (const f of fails) console.log("- " + f); process.exit(1); }
  console.log(`verify:nox-shift-publish OK ${pass} checks（束 D＝0275・DB を使わない段と DB の段 (3)(4)）`);
});
