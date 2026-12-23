/*
 * verify:nox-repeat-ids — 日報の前の来店を数える関数 daily_report_repeat_ids（mig 0350・12/17 10:00:26 に本番に当てた）を、
 *   NOX-VERIFY-A の中で BEGIN … ROLLBACK で見る（相談役 12/16 の 4・当てる形_日報の前の来店_1216.md の 5 節「試走を f0 の 1 本にする」・12/17 09:58）。
 *   npm run verify:nox-repeat-ids（env: SUPABASE_DB_URL）。書く物は全部取引の中＝必ず rollback（finally）。commit は無い。
 *   元：docs/tmp/plan_1203/S2/試走_0350_repeat_ids.mjs（12/16・関数を取引の中で作っていた所を外し、本番の関数を呼ぶ）。
 *   見る事：a) 前の会計済みの伝票 1,001 枚の X が返る（今までの直読みは 1,000 で切れた）・b) 2 号店だけの Y は返らない・owner でも店長と同じ
 *     c) 取消・未会計だけの Z は返らない・d) 範囲の始めより後だけの W は返らない・e) anon は permission denied・f) 別の org の店は forbidden
 *     g) 形：STABLE・SECURITY DEFINER・ACL に anon と public が無い・書く字が無い・h) 後に取引の外へ何も残らない
 */
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
const A1 = "0f748408-659a-4a94-8efd-8b093efb9dbd", A2 = "ae7258d4-2cfe-4970-b3e2-44eb39d7dd0b", ORG = "6408ecea-514d-4ca8-aadf-242eaba96377";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(label + (detail ? ": " + detail : "")); };

async function main(): Promise<void> {
  const c = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const shape = (await c.query("select provolatile v, prosecdef d, coalesce(proacl::text, '') acl, prosrc ~* '\\m(insert|update|delete|truncate|perform)\\M' w from pg_proc where pronamespace = 'public'::regnamespace and proname = 'daily_report_repeat_ids'")).rows;
  check("g) 関数が 1 本・STABLE・SECURITY DEFINER・ACL に anon と public が無い（authenticated は在る）・書く字が無い",
    shape.length === 1 && shape[0].v === "s" && shape[0].d === true && !/(^|[{,])anon=/.test(shape[0].acl) && !/(^|[{,])=X/.test(shape[0].acl) && /authenticated=X/.test(shape[0].acl) && shape[0].w === false, JSON.stringify(shape));
  // ★便 6（0362・12/23 11:55:44）: 月報の新規客・リピート客の関数と、同じ mig で STABLE にした customer_list_summary の形
  const mr = (await c.query("select proname n, provolatile v, prosecdef d, coalesce(proacl::text, '') acl, prosrc ~* '\\m(insert|update|delete|truncate|perform)\\M' w from pg_proc where pronamespace = 'public'::regnamespace and proname in ('month_report_new_repeat', 'customer_list_summary') order by 1")).rows;
  check("i) month_report_new_repeat と customer_list_summary＝1 本ずつ・STABLE・SECURITY DEFINER・ACL に anon と public が無い・書く字が無い",
    mr.length === 2 && mr[0].n === "customer_list_summary" && mr.every((x) => x.v === "s" && x.d === true && !/(^|[{,])anon=/.test(x.acl) && !/(^|[{,])=X/.test(x.acl) && /authenticated=X/.test(x.acl) && x.w === false), JSON.stringify(mr));
  const asUser = async (email: string) => {
    const u = (await c.query("select auth_user_id a from public.users where email = $1", [email])).rows[0].a as string;
    await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: "authenticated" }), u]);
    await c.query("set local role authenticated");
  };
  const cust0 = Number((await c.query("select count(*)::int n from public.customers where name like 'NOX-VERIFY-repeat-%'")).rows[0].n);
  try {
    await c.query("begin");
    await c.query("set local lock_timeout = '5s'"); await c.query("set local statement_timeout = '60s'");
    const tmpl = (await c.query("select id from public.checks where store_id = $1 and status = 'closed' order by started_at limit 1", [A1])).rows[0].id as string;
    const mkCust = async (store: string, name: string) => (await c.query("insert into public.customers (org_id, store_id, name) values ($1, $2, $3) returning id", [ORG, store, name])).rows[0].id as string;
    const X = await mkCust(A1, "NOX-VERIFY-repeat-X"), Y = await mkCust(A2, "NOX-VERIFY-repeat-Y"), Z = await mkCust(A1, "NOX-VERIFY-repeat-Z"), W = await mkCust(A1, "NOX-VERIFY-repeat-W");
    const seatOf = async (store: string) => (await c.query("select id from public.seats where store_id = $1 limit 1", [store])).rows[0].id as string;
    const s1 = await seatOf(A1), s2 = await seatOf(A2);
    const ins = (store: string, seat: string, cust: string, status: string, at: string, n: number) => c.query(`insert into public.checks select (jsonb_populate_record(null::public.checks, to_jsonb(k) || jsonb_build_object('id', gen_random_uuid(), 'store_id', $1::uuid, 'seat_id', $2::uuid, 'customer_id', $3::uuid, 'status', $4::text, 'started_at', ($5::timestamptz - make_interval(mins => g)), 'closed_at', case when $4::text = 'closed' then $5::timestamptz - make_interval(mins => g) + interval '1 hour' end, 'close_idem_key', null, 'merge_idem_key', null))).* from public.checks k, generate_series(1, $6::int) g where k.id = $7`, [store, seat, cust, status, at, n, tmpl]);
    const before = "2026-12-01T06:00:00+09:00";
    await ins(A1, s1, X, "closed", "2026-11-20T21:00:00+09:00", 1001);
    await ins(A2, s2, Y, "closed", "2026-11-20T21:00:00+09:00", 3);
    await ins(A1, s1, Z, "void", "2026-11-20T21:00:00+09:00", 2);
    await ins(A1, s1, Z, "open", "2026-11-20T21:00:00+09:00", 1);
    await ins(A1, s1, W, "closed", "2026-12-02T21:00:00+09:00", 2);
    const other = (await c.query("select s.id from public.stores s where s.org_id <> $1 limit 1", [ORG])).rows[0].id as string;
    await c.query("savepoint s_mgr"); await asUser("nox-verify-manager-a1@example.com");
    const got = ((await c.query("select public.daily_report_repeat_ids($1, $2, $3) r", [A1, before, [X, Y, Z, W]])).rows[0].r ?? []) as string[];
    check("a) 店長 A1：前の会計済みの伝票 1,001 枚の X が返る", got.includes(X), JSON.stringify(got));
    check("b) 店長 A1：2 号店だけの Y は返らない", !got.includes(Y));
    check("c) 取消・未会計だけの Z は返らない", !got.includes(Z));
    check("d) 範囲の始めより後だけの W は返らない", !got.includes(W));
    await c.query("rollback to savepoint s_mgr"); await c.query("savepoint s_own"); await asUser("nox-verify-owner-a@example.com");
    const gotO = ((await c.query("select public.daily_report_repeat_ids($1, $2, $3) r", [A1, before, [X, Y, Z, W]])).rows[0].r ?? []) as string[];
    check("b2) owner でも A1 の答えは店長と同じ（役割で数が変わらない）", JSON.stringify([...gotO].sort()) === JSON.stringify([...got].sort()), JSON.stringify(gotO));
    let f: string | null = null;
    try { await c.query("savepoint s_f"); await c.query("select public.daily_report_repeat_ids($1, $2, $3)", [other, before, [X]]); } catch (e) { f = (e as Error).message; await c.query("rollback to savepoint s_f"); }
    check("f) 別の org の店は forbidden", f === "forbidden", String(f));
    await c.query("rollback to savepoint s_own"); await c.query("savepoint s_anon"); await c.query("set local role anon");
    let a: string | null = null;
    try { await c.query("select public.daily_report_repeat_ids($1, $2, $3)", [A1, before, [X]]); } catch (e) { a = (e as Error).message; }
    check("e) anon は permission denied", /permission denied for function/.test(String(a)), String(a));
  } finally {
    await c.query("rollback").catch(() => undefined);
  }
  const cust1 = Number((await c.query("select count(*)::int n from public.customers where name like 'NOX-VERIFY-repeat-%'")).rows[0].n);
  check("h) rollback の後に、入れたお客様は残らない（前と同じ数）", cust1 === cust0, `${cust0}→${cust1}`);
  await c.end();
  if (fails.length) { console.log(`verify:nox-repeat-ids NG ${fails.length}（成功 ${pass}）`); for (const x of fails) console.log(" - " + x); process.exit(1); }
  console.log(`verify:nox-repeat-ids ALL PASS (${pass} assertions)（日報の前の来店の関数・BEGIN…ROLLBACK）`);
}
main().catch((e) => { console.error("verify:nox-repeat-ids 例外", e instanceof Error ? e.message : e); process.exit(1); });
