/*
 * verify:nox-g18a-customers — 門 18a（mig 0330）：伝票のお客様の全員（check_customers ∪ checks.customer_id）で数える 5 本の関数。
 *  本番 DB（SUPABASE_DB_URL）に pg で繋ぎ、1 つの取引の中だけで書いて ROLLBACK（commit しない・残留 0）。
 *  書く前の柵：店 NOX-VERIFY-A1 の会社の名前が NOX-VERIFY- で始まる事（違えば何も書かずに止まる）。
 *  伝票（2021 年 3・4 月＝ほかの検査の伝票と月が重ならない）：
 *    K1 3/10 closed 30,001 円・1 人目 X・check_customers X0 Y1 Z2・指名 C1（本指名）
 *    K2 4/10 closed 10,000 円・1 人目 Y・check_customers Y0
 *    K3 3/15 void   5,000 円・1 人目 X・check_customers X0 Z1・指名 C1（取消＝どこにも数えない）
 *    K4 3/20 closed 7,000 円・1 人目 Z・check_customers なし（0153 より前の形）
 *    K5 3/25 closed 1,000 円・お客様なし・指名 C1（客なし指名＝主要客から脱落のまま）
 *  (1) customer_summary (2) customer_visit_history (3) customer_list_summary (4) get_cast_customer_ranking (5) store_cohort_aggregate
 *  (6) 1 人だけの伝票の数（A1 のほかの顧客）は前後で 1 円も違わない（--apply-in-tx の時だけ）
 *  (7) anon は 5 本とも BLOCKED
 *  使い方: npm run verify:nox-g18a-customers                 … 当てた後の DB の関数で「後」の数を見る
 *          npm run verify:nox-g18a-customers -- --apply-in-tx … 取引の中で mig 0330 の本文を流し、前後を比べる（試走・ROLLBACK）
 *  ※ 30,000 の分け方の例（結んだお客様に分配率で）は門 18 段 3 の検査＝ここには入れない。
 */
import fs from "node:fs";
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import { STORE_A1, isVerifyOrgName } from "./fixtures-f0";
try { process.loadEnvFile(".env.local"); } catch { /* 下で FAIL */ }

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const J = JSON.stringify;
const APPLY = process.argv.includes("--apply-in-tx");
const MIG = "supabase/migrations/0330_customers_all_members.sql";

type Sum = { visits: number; last_visit: string | null; total_spend: string };
type Hist = { check_id: string; total: number };
type Rank = { customer_id: string; hon_count: number; total_count: number };
type Coh = { cohort_month: string; month_offset: number; customer_count: number };

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error("SUPABASE_DB_URL が無い"); process.exit(1); }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  try {
    await c.query("begin");
    const proof = await tx.one<{ n: number }>(`select count(*)::int n from public.orgs`);
    check("g18a(0) 貼り先の証明（nox-project-proof）", (proof?.n ?? 0) > 0, proof);
    const st = await tx.one<{ id: string; org_id: string; oname: string }>(`select s.id, s.org_id, o.name oname from public.stores s join public.orgs o on o.id = s.org_id where s.name = $1`, [STORE_A1]);
    if (!st || !isVerifyOrgName(st.oname)) throw new Error("柵：店 " + STORE_A1 + " の会社が NOX-VERIFY- で始まらない＝書かない");
    const mgr = await tx.uidOf("managerA1");
    if (!mgr) throw new Error("managerA1 が無い");
    const cast = await tx.one<{ id: string }>(`select id from public.casts where store_id = $1 order by created_at limit 1`, [st.id]);
    const tmpl = await tx.one<{ id: string }>(`select id from public.checks where store_id = $1 and status = 'closed' order by started_at limit 1`, [st.id]);
    const ctmpl = await tx.one<{ id: string }>(`select id from public.customers where store_id = $1 order by created_at limit 1`, [st.id]);
    if (!cast || !tmpl || !ctmpl) throw new Error("A1 の キャスト・伝票・顧客 の型が無い");

    // ── 1 人だけの伝票の数（前）＝A1 のほかの顧客（--apply-in-tx の時だけ比べる）──
    const listOf = async () => {
      const r = await tx.as({ auth_user_id: mgr.auth_user_id }, `select customer_id, visits, last_visit::text, total_spend::text from public.customer_list_summary($1, true) order by customer_id`, [st.id]);
      if (!r.ok) throw new Error("customer_list_summary: " + r.err);
      return r.rows as ({ customer_id: string } & Sum)[];
    };
    const otherBefore = APPLY ? await listOf() : [];

    // ── 伝票を作る（取引の中だけ）──
    const mkCust = async (tag: string) => (await tx.one<{ id: string }>(
      `insert into public.customers select (jsonb_populate_record(null::public.customers, to_jsonb(cu) || jsonb_build_object('id', gen_random_uuid(), 'name', $2::text, 'cast_id', null, 'is_active', true))).* from public.customers cu where cu.id = $1 returning id`,
      [ctmpl.id, "NOX-VERIFY-g18a客" + tag]))!.id;
    const X = await mkCust("X"), Y = await mkCust("Y"), Z = await mkCust("Z");
    const mkCheck = async (at: string, status: string, total: number, c1: string | null, nom: string) => (await tx.one<{ id: string }>(
      `insert into public.checks select (jsonb_populate_record(null::public.checks, to_jsonb(k) || jsonb_build_object('id', gen_random_uuid(), 'started_at', $2::timestamptz, 'closed_at', $2::timestamptz + interval '2 hours', 'status', $3::text, 'total', $4::int, 'customer_id', $5::uuid, 'nom_type', $6::text))).* from public.checks k where k.id = $1 returning id`,
      [tmpl.id, at, status, total, c1, nom]))!.id;
    const addCC = async (k: string, cu: string, pos: number) => tx.q(`insert into public.check_customers (org_id, store_id, check_id, customer_id, position) values ($1, $2, $3, $4, $5)`, [st.org_id, st.id, k, cu, pos]);
    const addNom = async (k: string) => tx.q(`insert into public.check_nominations (org_id, store_id, check_id, cast_id, ratio_weight, position, nom_kind) values ($1, $2, $3, $4, 1, 0, 'hon')`, [st.org_id, st.id, k, cast.id]);
    const K1 = await mkCheck("2021-03-10T21:00:00+09:00", "closed", 30001, X, "hon"); await addCC(K1, X, 0); await addCC(K1, Y, 1); await addCC(K1, Z, 2); await addNom(K1);
    const K2 = await mkCheck("2021-04-10T21:00:00+09:00", "closed", 10000, Y, "free"); await addCC(K2, Y, 0);
    const K3 = await mkCheck("2021-03-15T21:00:00+09:00", "void", 5000, X, "hon"); await addCC(K3, X, 0); await addCC(K3, Z, 1); await addNom(K3);
    const K4 = await mkCheck("2021-03-20T21:00:00+09:00", "closed", 7000, Z, "free");
    const K5 = await mkCheck("2021-03-25T21:00:00+09:00", "closed", 1000, null, "hon"); await addNom(K5);

    const who = { auth_user_id: mgr.auth_user_id };
    const read = async () => {
      const sum: Record<string, Sum> = {}; const hist: Record<string, Hist[]> = {};
      for (const [k, id] of [["X", X], ["Y", Y], ["Z", Z]] as const) {
        const s = await tx.as(who, `select visits, to_char(last_visit at time zone 'Asia/Tokyo', 'YYYY-MM-DD') last_visit, total_spend::text from public.customer_summary($1)`, [id]);
        const h = await tx.as(who, `select check_id, total from public.customer_visit_history($1)`, [id]);
        if (!s.ok || !h.ok) throw new Error("summary/history: " + tx.errOf(s) + " " + tx.errOf(h));
        sum[k] = s.rows[0] as Sum; hist[k] = h.rows as Hist[];
      }
      const l = await tx.as(who, `select customer_id, visits, to_char(last_visit at time zone 'Asia/Tokyo', 'YYYY-MM-DD') last_visit, total_spend::text from public.customer_list_summary($1, true) where customer_id = any($2::uuid[])`, [st.id, [X, Y, Z]]);
      const r = await tx.as(who, `select customer_id, hon_count, total_count from public.get_cast_customer_ranking($1, '2021-03', $2)`, [st.id, cast.id]);
      const co = await tx.as(who, `select cohort_month, month_offset, customer_count from public.store_cohort_aggregate($1, '2021-03', 2)`, [st.id]);
      if (!l.ok || !r.ok || !co.ok) throw new Error("list/rank/cohort: " + tx.errOf(l) + " " + tx.errOf(r) + " " + tx.errOf(co));
      const name = (id: string) => (id === X ? "X" : id === Y ? "Y" : id === Z ? "Z" : "?");
      const list = Object.fromEntries((l.rows as ({ customer_id: string } & Sum)[]).map((x) => [name(x.customer_id), { visits: x.visits, last_visit: x.last_visit, total_spend: x.total_spend }] as const).sort((p, q) => (p[0] < q[0] ? -1 : 1)));
      const rank = (r.rows as Rank[]).map((x) => name(x.customer_id) + ":" + x.hon_count + "/" + x.total_count).sort();
      const coh = (co.rows as Coh[]).map((x) => x.cohort_month + "+" + x.month_offset + "=" + x.customer_count);
      const ids = { [K1]: "K1", [K2]: "K2", [K3]: "K3", [K4]: "K4", [K5]: "K5" } as Record<string, string>;
      const histS = Object.fromEntries(Object.entries(hist).map(([k, v]) => [k, v.map((x) => ids[x.check_id] + ":" + x.total)]));
      return { sum, histS, list, rank, coh };
    };

    if (APPLY) {
      const b = await read();
      console.log("前（今の本番の関数）: " + J(b));
      check("g18a(前) 1 人目だけ＝X 1 回 30,001・Y 1 回 10,000・Z 1 回 7,000・主要客は X だけ・コホート 3 月 2 人／4 月 1 人",
        J(b.sum) === J({ X: { visits: 1, last_visit: "2021-03-10", total_spend: "30001" }, Y: { visits: 1, last_visit: "2021-04-10", total_spend: "10000" }, Z: { visits: 1, last_visit: "2021-03-20", total_spend: "7000" } })
        && J(b.rank) === J(["X:1/1"]) && J(b.coh) === J(["2021-03+0=2", "2021-04+0=1"]), b);
      const sql = fs.readFileSync(MIG, "utf8").replace(/^begin;\s*$/m, "").replace(/^commit;\s*$/m, "");
      await c.query(sql);
      console.log("mig 0330 の本文を取引の中で流した（ROLLBACK で戻す）");
    }

    const a = await read();
    console.log("後: " + J(a));
    // (1) customer_summary
    check("g18a(1) customer_summary＝全員で数える・累計は等分（30,001÷3＝10,000・端数 1 は 1 人目 X）・void の K3 は数えない",
      J(a.sum) === J({ X: { visits: 1, last_visit: "2021-03-10", total_spend: "10001" }, Y: { visits: 2, last_visit: "2021-04-10", total_spend: "20000" }, Z: { visits: 2, last_visit: "2021-03-20", total_spend: "17000" } }), a.sum);
    // (2) customer_visit_history
    check("g18a(2) customer_visit_history＝2 人目からの伝票も出る・金額はその人の等分・新しい順・void は出ない・K4（check_customers なし）は Z に出る",
      J(a.histS) === J({ X: ["K1:10001"], Y: ["K2:10000", "K1:10000"], Z: ["K4:7000", "K1:10000"] }), a.histS);
    // (3) customer_list_summary
    check("g18a(3) customer_list_summary＝customer_summary と同じ数", J(a.list) === J(a.sum), a.list);
    // (4) get_cast_customer_ranking
    check("g18a(4) get_cast_customer_ranking＝K1 の指名 1 件を X・Y・Z に 1 回ずつ・void の K3 と客なしの K5 は数えない", J(a.rank) === J(["X:1/1", "Y:1/1", "Z:1/1"]), a.rank);
    // (5) store_cohort_aggregate
    check("g18a(5) store_cohort_aggregate＝3 月のコホート 3 人（X・Y・Z）・Y は 4 月に再訪（offset 1）・4 月のコホートは無い", J(a.coh) === J(["2021-03+0=3", "2021-03+1=1"]), a.coh);
    // (6) 1 人だけの伝票は変わらない
    if (APPLY) {
      const otherAfter = (await listOf()).filter((x) => ![X, Y, Z].includes(x.customer_id));
      check("g18a(6) A1 のほかの顧客（1 人の伝票だけ）の visits・last_visit・total_spend は前後で同じ（" + otherBefore.length + " 人）", otherBefore.length > 0 && J(otherBefore) === J(otherAfter), { otherBefore, otherAfter });
    }
    // (7) anon
    const calls: [string, unknown[]][] = [
      ["select * from public.customer_summary($1)", [X]], ["select * from public.customer_visit_history($1)", [X]], ["select * from public.customer_list_summary($1, false)", [st.id]],
      ["select * from public.get_cast_customer_ranking($1, '2021-03', $2)", [st.id, cast.id]], ["select * from public.store_cohort_aggregate($1, '2021-03', 2)", [st.id]],
    ];
    const an: string[] = [];
    for (const [s, p] of calls) { const r = await tx.as("anon", s, p); an.push(r.ok ? "実行できた" : /permission denied for function/.test(r.err) ? "BLOCKED" : r.err); }
    check("g18a(7) anon は 5 本とも BLOCKED（permission denied for function）", an.every((x) => x === "BLOCKED"), an);
  } finally {
    await c.query("rollback").catch(() => undefined);
    await c.end();
  }
  if (fails.length) { console.error("FAIL " + fails.length + " 件 / pass " + pass); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log("verify:nox-g18a-customers ALL PASS (" + pass + " assertions)" + (APPLY ? "（取引の中で mig 0330 を流した試走・ROLLBACK）" : ""));
}
main().catch((e) => { console.error(e); process.exit(1); });
