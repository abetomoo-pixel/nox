/*
 * verify:nox-seat-remaining — 卓の一覧の「残り」（checks.total − 入金の和）が、伝票の中の残り（会計ごとに max(0, 請求 − 入金) の和）と同じかを見る。
 *   見やすさ 1（相談役 12/18 04:15 の 4：一部入金）。一覧は入金が 1 円でもある伝票だけ「残り」を出す（入金 0 の伝票は今のまま合計）。
 *   npm run verify:nox-seat-remaining（env: SUPABASE_DB_URL）。NOX-VERIFY-A1 の中で BEGIN … ROLLBACK＝書く物は全部取引の中・commit は無い。
 *   伝票の中の残り＝register-board.tsx の groupInfo（会計は明細のある会計だけ・請求は groupDueFull＝DB の check_group_due の鏡）。
 *     ここでは DB の check_group_due で同じ式を組む（鏡が DB と同じ事は C4 §6-6 の決まり＝既存の検査が見る）。
 *   ★U（12/18 13:58）：u1〜u6＝会計ごとの残りの合計＝伝票の残り（A 済み B 残り・両方残り・3 つ・全部済み・先払いの後・取り消しの後）。
 *   場面：a) 端数の入金 b) 会計を分けた伝票（B は全額・A は一部） c) 途中で帰る方の先払い d) 紹介料の客負担 e) 入金の後に別の会計の行を取り消し f) 全額入金（残り 0）
 *     それぞれ：一覧の残り＝伝票の中の残り・checks.total＝会計ごとの請求の和（合計が古くない）。g) 後に取引の外へ何も残らない。
 */
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
const A1 = "0f748408-659a-4a94-8efd-8b093efb9dbd", ORG = "6408ecea-514d-4ca8-aadf-242eaba96377";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(label + (detail ? "：" + detail : "")); };

async function main(): Promise<void> {
  const c = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const one = async (sql: string, p: unknown[] = []) => (await c.query(sql, p)).rows[0];
  const asUser = async (email: string) => {
    const u = (await one("select auth_user_id a from public.users where email = $1", [email])).a as string;
    await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: u, role: "authenticated" }), u]);
    await c.query("set local role authenticated");
  };
  const asMgr = () => asUser("nox-verify-manager-a1@example.com");
  const n0 = Number((await one("select (select count(*) from public.checks where org_id = $1) + (select count(*) from public.payments where org_id = $1) + (select count(*) from public.referrers where org_id = $1) n", [ORG])).n);
  /** 一覧の残り（入金がある時）と伝票の中の残りと合計の新しさ（DB の役＝postgres で読む） */
  const both = async (checkId: string) => {
    await c.query("reset role");
    const r = await one(`with g as (select distinct pay_group pg from public.check_lines where check_id = $1),
      d as (select g.pg, public.check_group_due($1, g.pg) due, coalesce((select sum(p.amount) from public.payments p where p.check_id = $1 and p.pay_group = g.pg), 0) paid from g)
      select (select total from public.checks where id = $1) total,
             (select coalesce(sum(amount), 0) from public.payments where check_id = $1) paid,
             (select coalesce(sum(greatest(0, due - paid)), 0) from d) slip,
             (select coalesce(sum(due), 0) from d) duesum`, [checkId]);
    await asMgr();
    const total = Number(r.total), paid = Number(r.paid), slip = Number(r.slip), duesum = Number(r.duesum);
    return { total, paid, list: Math.max(0, total - paid), slip, duesum };
  };
  const seats = (await c.query( /* ★U: u1〜u6 で 6 卓を足して使う（12 卓） */"select id from public.seats where store_id = $1 and is_active order by sort_order, name limit 12", [A1])).rows.map((r) => r.id as string);
  const prods = (await c.query("select id, price from public.products where store_id = $1 and is_active order by price desc", [A1])).rows as { id: string; price: number }[];
  const big = prods[0].id, small = prods[prods.length - 1].id;
  await c.query("begin");
  try {
    // 紹介者（取引の中で作る）
    const refId = (await one("insert into public.referrers (org_id, store_id, kind, name) values ($1, $2, 'external', 'NOX-VERIFY-残りの検査') returning id", [ORG, A1])).id as string;
    await asMgr();
    const open = async (k: number, people = 2) => (await one("select public.check_open(p_seat_id => $1, p_people => $2) r", [seats[k], people])).r as string;
    const add = async (id: string, pid: string, qty = 1, g = "A") => one("select public.check_add_line(p_check_id => $1, p_product_id => $2, p_qty => $3, p_pay_group => $4) r", [id, pid, qty, g]);
    const pay = async (id: string, amt: number, g = "A", leave: string | null = null) => one("select public.check_pay(p_check_id => $1, p_method => 'cash', p_amount => $2, p_pay_group => $3, p_idem_key => gen_random_uuid(), p_leave_id => $4) r", [id, amt, g, leave]);
    const due = async (id: string, g: string) => { await c.query("reset role"); const v = Number((await one("select public.check_group_due($1, $2) d", [id, g])).d); await asMgr(); return v; };
    const judge = async (label: string, id: string, extra?: (b: Awaited<ReturnType<typeof both>>) => boolean) => {
      const b = await both(id);
      console.log(`  ${label.slice(0, 2)} 合計 ${b.total}・入金 ${b.paid}・一覧の残り ${b.list}・伝票の中の残り ${b.slip}`);
      check(`${label}：一覧の残り＝伝票の中の残り・合計は会計ごとの請求の和（入金 ${b.paid}）`, b.paid > 0 && b.list === b.slip && b.total === b.duesum && (extra ? extra(b) : true), JSON.stringify(b));
    };
    // a) 端数
    { const id = await open(0); await add(id, big); await add(id, small, 3); await pay(id, 3333); await judge("a) 端数の入金 3,333", id, (b) => b.list > 0); }
    // b) 会計を分けた伝票
    { const id = await open(1); await add(id, big); await add(id, small, 2, "B"); await pay(id, 5000, "A"); await pay(id, await due(id, "B"), "B"); await judge("b) 会計を分けた（B は全額・A は 5,000）", id, (b) => b.list > 0); }
    // c) 途中で帰る方の先払い
    { const id = await open(2, 3); await add(id, big);
      await one("select public.check_leave_record(p_check_id => $1, p_n => 1, p_left_at => now(), p_idem_key => gen_random_uuid()) r", [id]);
      await c.query("reset role"); const lv = (await one("select id from public.check_leaves where check_id = $1 order by created_at desc limit 1", [id]))?.id as string | undefined; await asMgr();
      if (!lv) check("c) 途中で帰る方の記録ができた", false); else { await pay(id, 4000, "A", lv); await judge("c) 先払い 4,000（途中で帰る 1 名）", id, (b) => b.list > 0); } }
    // d) 紹介料の客負担
    { const id = await open(3); await add(id, big);
      await one("select public.check_referral_set(p_check_id => $1, p_referrer_id => $2, p_method => 'fixed_per_group', p_value => 2000, p_burden => 'customer', p_idem_key => gen_random_uuid(), p_memo => null) r", [id, refId]);
      await pay(id, 7777); await judge("d) 紹介料の客負担 2,000 と入金 7,777", id, (b) => b.list > 0); }
    // e) 入金の後に別の会計の行を取り消し
    { const id = await open(4); await add(id, big); await add(id, small, 2, "B"); await pay(id, 1000, "A");
      await c.query("reset role"); const lb = (await one("select id from public.check_lines where check_id = $1 and pay_group = 'B' limit 1", [id])).id as string; await asMgr();
      await one("select public.check_remove_line(p_line_id => $1) r", [lb]); await judge("e) A に 1,000 入れた後に B の行を取り消し", id, (b) => b.list > 0); }
    // ★U（相談役 12/18 13:48・13:58）: 会計ごとの行を出す前に「会計ごとの残りの合計＝伝票の残り」を場面ごとに見る（画面の数＝groupInfo の remaining の和・上の箱の「残り」と同じ）
    const groupsOf = async (id: string) => { await c.query("reset role");
      const rows = (await c.query("with g as (select distinct pay_group pg from public.check_lines where check_id = $1) select g.pg, public.check_group_due($1, g.pg) due, coalesce((select sum(p.amount) from public.payments p where p.check_id = $1 and p.pay_group = g.pg), 0) paid from g order by g.pg", [id])).rows.map((r) => ({ g: r.pg as string, due: Number(r.due), paid: Number(r.paid), rest: Math.max(0, Number(r.due) - Number(r.paid)) }));
      await asMgr(); return rows; };
    const judgeU = async (label: string, id: string, want: (gs: Awaited<ReturnType<typeof groupsOf>>) => boolean) => {
      const gs = await groupsOf(id); const b = await both(id); const restSum = gs.reduce((a, x) => a + x.rest, 0);
      console.log(`  ${label.slice(0, 3)} 会計 ${gs.map((x) => `${x.g}:${x.due}/${x.paid}/${x.rest}`).join(" ")}・残りの和 ${restSum}・伝票の残り ${b.list}`);
      check(`U ${label}：会計ごとの残りの合計＝伝票の残り（一覧）＝伝票の中の残り`, restSum === b.list && restSum === b.slip && b.total === b.duesum && want(gs), JSON.stringify({ gs, b }));
    };
    // u1) A は全額・B は 0（Agoora の場面）
    { const id = await open(6); await add(id, big); await add(id, small, 2, "B"); await pay(id, await due(id, "A"), "A"); await judgeU("u1) A 済み・B 残り", id, (gs) => gs.length === 2 && gs[0].rest === 0 && gs[1].rest > 0); }
    // u2) 両方に残り
    { const id = await open(7); await add(id, big); await add(id, small, 2, "B"); await pay(id, 3000, "A"); await judgeU("u2) 両方に残り", id, (gs) => gs.every((x) => x.rest > 0)); }
    // u3) 3 つに分けた（A 全額・B 一部・C 0）
    { const id = await open(8); await add(id, big); await add(id, small, 2, "B"); await add(id, small, 1, "C"); await pay(id, await due(id, "A"), "A"); await pay(id, 1000, "B"); await judgeU("u3) 3 つ（A 済み・B 一部・C 0）", id, (gs) => gs.length === 3 && gs[0].rest === 0 && gs[1].rest > 0 && gs[1].paid === 1000 && gs[2].paid === 0); }
    // u4) 全部済み
    { const id = await open(9); await add(id, small); await add(id, small, 1, "B"); await pay(id, await due(id, "A"), "A"); await pay(id, await due(id, "B"), "B"); await judgeU("u4) 全部済み", id, (gs) => gs.every((x) => x.rest === 0)); }
    // u5) 先払い（途中で帰る）の後に会計を分けた
    { const id = await open(10, 3); await add(id, big);
      await one("select public.check_leave_record(p_check_id => $1, p_n => 1, p_left_at => now(), p_idem_key => gen_random_uuid()) r", [id]);
      await c.query("reset role"); const lv = (await one("select id from public.check_leaves where check_id = $1 order by created_at desc limit 1", [id]))?.id as string | undefined; await asMgr();
      if (!lv) check("u5) 途中で帰る方の記録ができた", false); else { await pay(id, 4000, "A", lv); await add(id, small, 2, "B"); await judgeU("u5) 先払いの後に B を分けた", id, (gs) => gs.length === 2 && gs[1].paid === 0); } }
    // u6) 取り消しの後（A に入金・B の行を 1 つ取り消し・B にまだ行がある）
    { const id = await open(11); await add(id, big); await add(id, small, 1, "B"); await add(id, small, 2, "B"); await pay(id, 2000, "A");
      await c.query("reset role"); const lb = (await one("select id from public.check_lines where check_id = $1 and pay_group = 'B' order by created_at limit 1", [id])).id as string; await asMgr();
      await one("select public.check_remove_line(p_line_id => $1) r", [lb]); await judgeU("u6) 取り消しの後", id, (gs) => gs.length === 2); }
    { const id = await open(5); await add(id, small); await pay(id, await due(id, "A")); const b = await both(id);
      check("f) 全額入金：一覧の残り 0＝伝票の中の残り 0", b.paid > 0 && b.list === 0 && b.slip === 0 && b.total === b.duesum, JSON.stringify(b)); }
  } catch (e) {
    check("場面を組めた（関数が断らなかった）", false, (e as Error).message);
  } finally {
    await c.query("rollback");
  }
  const n1 = Number((await one("select (select count(*) from public.checks where org_id = $1) + (select count(*) from public.payments where org_id = $1) + (select count(*) from public.referrers where org_id = $1) n", [ORG])).n);
  check("g) 後に取引の外へ何も残らない（伝票・入金・紹介者の数が前と同じ）", n1 === n0, `${n0}→${n1}`);
  await c.end();
  if (fails.length) { console.error(`✗ verify:nox-seat-remaining 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-seat-remaining ALL PASS (${pass} assertions)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
