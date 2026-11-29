/*
 * verify:nox-reservation-request — mig0160 ★3（裁定326-4／追補1-1・5／追補2-3・2026-09-30）: cast 本人の予約申請 reservation_request と決裁 reservation_decide の係留（最小段・便 P160-3）。
 *   npm run verify:nox-reservation-request（env: SUPABASE_DB_URL・seed:f0 済み）。Postgres 直結の 1 トランザクション内で JWT を emulate（fixtures-pgtx）→ 最後に ROLLBACK＝残留 0。
 *
 *  rr(1) 申請: castA1a が自分の担当客を hon で申請 → status 'pending'・cast_id＝requested_by_cast＝自分・created_by＝cast の user_id・nom_type 'hon'・audit 'reservation_request' +1／
 *        他 cast の担当客→'bad customer'・kind 外→'bad kind'・reserved_at null→'bad reserved_at'・manager（cast 行なし）→'no cast for caller'
 *  rr(2) 決裁: managerA1 approve → 'booked'・decided_by＝manager の user_id・decided_at 非 null・rejected_reason null・audit 'reservation_decide' +1／同じ行を再決裁→'not pending'／
 *        2 件目を staff（can_crm）が reject（理由つき）→ 'rejected'＋rejected_reason／'bad decision'／cast の decide→forbidden／他 org manager→forbidden／理由 201 字→'bad reason'
 *  rr(3) booked 読取に pending が出ない: status='booked' の一覧に pending の id が無い・reservation_to_check(pending)→'not bookable'（承認前は伝票化できない）
 *  rr(4) anon 2 本 BLOCKED／rr(0) fixture・ROLLBACK 後の行数不変
 *  rr(5) ★322（resv_charge_322・Agoora 2026-11-29「予約から開いた伝票は、サーバが初めの料金の区分を選ぶ」）: 区分つきの店（初回 sort 0／通常 sort 1／通常2 sort 2・セットは区分つきだけ）で予約から開く＝
 *        区分は初回でない先頭（通常）・セットは通常の額／レジの画面の初めの区分（register_open_categories に defaultOpenCategoryOf）でレジから開いた伝票と同じ区分・同じ額／監査の after は 4 つの鍵のまま／
 *        有効な区分が初回だけの店は区分なしのまま。区分・ルール・伝票は取引の中だけ（ROLLBACK で消える）
 *  逆テスト 1 本（手動・1 回）: rr(2-1) の期待 'booked' を 'booked!' にする→赤・戻して緑。
 */
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";
import { pgTx } from "./fixtures-pgtx";
import { defaultOpenCategoryOf } from "../lib/nox/register/first-visit";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);
let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); }

async function main() {
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, statement_timeout: 120000 });
  await db.connect();
  const { q, one, errOf, as, uidOf, castOf } = pgTx(db);
  try {
    const A1 = await one<{ id: string; org_id: string }>("select id, org_id from public.stores where name='NOX-VERIFY-A1'");
    const mgr = await uidOf("managerA1"), crm = await uidOf("staffCrmOnA1"), castU = await uidOf("castA1a"), castU2 = await uidOf("castA1b"), mgrB = await uidOf("managerB1");
    const castA = await castOf(A1.id, castU.id), castB = await castOf(A1.id, castU2.id);
    const cuA = await one<{ id: string }>("select id from public.customers where store_id=$1 and cast_id=$2 and is_active order by name limit 1", [A1.id, castA]);
    const cuB = await one<{ id: string }>("select id from public.customers where store_id=$1 and cast_id=$2 and is_active order by name limit 1", [A1.id, castB]);
    check("rr(0-1) fixture: A1／manager-a1／staff-crm／cast-a1a（担当客あり）／cast-a1b（担当客あり）／manager-b1", !!A1 && !!mgr && !!crm && !!castA && !!castB && !!cuA && !!cuB && !!mgrB);
    // 定休日を避ける（reservation_is_closed_day が false になる最初の日・2097-01-01 から 7 日）
    // ★0252（62 の★2）: 休業日の関数は自分の会社の店だけに返す＝JWT なしの直呼びは forbidden。店長（managerA1）の役で聞く（役の切り替えは取引の中だけ効く＝読むだけの取引で包む）
    let at = "";
    await db.query("begin");
    try {
      for (let d = 1; d <= 7 && !at; d++) {
        const ts = `2097-01-0${d}T11:00:00Z`;
        const r = await as(mgr, "select public.reservation_is_closed_day($1, $2::timestamptz) c", [A1.id, ts]);
        if (r.ok && r.rows[0].c === false) at = ts;
      }
    } finally { await db.query("rollback"); }
    check("rr(0-2) 営業日（closed day でない reserved_at）が取れた", at !== "", "7 日とも closed day");
    const nRes = async () => (await one<{ n: number }>("select count(*)::int n from public.reservations where store_id=$1", [A1.id])).n;
    const nAudit = async (a: string) => (await one<{ n: number }>("select count(*)::int n from public.audit_logs where org_id=$1 and action=$2", [A1.org_id, a])).n;
    const row = async (id: string) => one<Record<string, unknown>>("select status, cast_id, requested_by_cast, created_by, nom_type, decided_by, decided_at, rejected_reason from public.reservations where id=$1", [id]);
    const req = (who: { auth_user_id: string }, cu: string | null, kind: string | null, ts: string | null = at) => as(who, "select public.reservation_request($1, $2, $3::timestamptz, $4) id", [A1.id, cu, ts, kind]);
    const dec = (who: { auth_user_id: string }, id: string, decision: string | null, reason: string | null = null) => as(who, "select public.reservation_decide($1, $2, $3) id", [id, decision, reason]);
    const before = await nRes();
    await db.query("begin");
    try {
      // (1) 申請
      const a0 = await nAudit("reservation_request");
      const r1 = await req(castU, cuA.id, "hon");
      const id1 = r1.ok ? (r1.rows[0].id as string) : "";
      const w1 = id1 ? await row(id1) : null;
      check("rr(1-1) castA1a が自分の担当客を hon で申請 → 'pending'・cast_id＝requested_by_cast＝自分・created_by＝cast の user_id・nom_type 'hon'・decided null・audit +1",
        r1.ok && !!w1 && w1.status === "pending" && w1.cast_id === castA && w1.requested_by_cast === castA && w1.created_by === castU.id && w1.nom_type === "hon" && w1.decided_by === null && w1.decided_at === null && (await nAudit("reservation_request")) === a0 + 1,
        errOf(r1) + JSON.stringify(w1));
      const bc = await req(castU, cuB.id, "dohan");
      const bk = await req(castU, cuA.id, "jonai");
      const bt = await req(castU, cuA.id, "hon", null);
      const nc = await req(mgr, cuA.id, "hon");
      check("rr(1-2) 他 cast の担当客→'bad customer'・kind 'jonai'→'bad kind'・reserved_at null→'bad reserved_at'・manager（cast 行なし）→'no cast for caller'",
        !bc.ok && bc.err.includes("bad customer") && !bk.ok && bk.err.includes("bad kind") && !bt.ok && bt.err.includes("bad reserved_at") && !nc.ok && nc.err.includes("no cast for caller"),
        [errOf(bc), errOf(bk), errOf(bt), errOf(nc)].join(" | "));
      // (3) booked 読取に pending が出ない（決裁前に確認）
      const booked = await q<{ id: string }>("select id from public.reservations where store_id=$1 and status='booked'", [A1.id]);
      const tc = await as(mgr, "select public.reservation_to_check($1, null, null) id", [id1]);
      check("rr(3-1) status='booked' の一覧に pending の id が無い・reservation_to_check(pending)→'not bookable'（承認前は伝票化できない）", !booked.some((b) => b.id === id1) && !tc.ok && tc.err.includes("not bookable"), errOf(tc));
      // (2) 決裁
      const d0 = await nAudit("reservation_decide");
      const cd = await dec(castU, id1, "approve");
      const bd = await dec(mgr, id1, "maybe");
      const ob = await dec(mgrB, id1, "approve");
      const lr = await dec(mgr, id1, "reject", "x".repeat(201));
      check("rr(2-0) cast の decide→forbidden・'maybe'→'bad decision'・他 org manager→forbidden・理由 201 字→'bad reason'（行は pending のまま・audit 不増）",
        !cd.ok && cd.err.includes("forbidden") && !bd.ok && bd.err.includes("bad decision") && !ob.ok && ob.err.includes("forbidden") && !lr.ok && lr.err.includes("bad reason") && (await row(id1)).status === "pending" && (await nAudit("reservation_decide")) === d0,
        [errOf(cd), errOf(bd), errOf(ob), errOf(lr)].join(" | "));
      const ap = await dec(mgr, id1, "approve");
      const w2 = await row(id1);
      check("rr(2-1) managerA1 approve → 'booked'・decided_by＝manager の user_id・decided_at 非 null・rejected_reason null・audit +1",
        ap.ok && w2.status === "booked" && w2.decided_by === mgr.id && w2.decided_at !== null && w2.rejected_reason === null && (await nAudit("reservation_decide")) === d0 + 1, errOf(ap) + JSON.stringify(w2));
      const re = await dec(mgr, id1, "reject", "late");
      check("rr(2-2) 決裁済み（booked）を再決裁→'not pending'", !re.ok && re.err.includes("not pending"), errOf(re));
      const r2 = await req(castU, cuA.id, "dohan");
      const id2 = r2.ok ? (r2.rows[0].id as string) : "";
      const rj = await dec(crm, id2, "reject", "  満席のため  ");
      const w3 = id2 ? await row(id2) : null;
      check("rr(2-3) 2 件目（dohan）を staff（can_crm）が reject（理由 trim）→ 'rejected'・rejected_reason '満席のため'・decided_by＝staff の user_id",
        r2.ok && rj.ok && !!w3 && w3.status === "rejected" && w3.rejected_reason === "満席のため" && w3.decided_by === crm.id && w3.decided_at !== null, errOf(r2) + errOf(rj) + JSON.stringify(w3));
      const booked2 = await q<{ id: string }>("select id from public.reservations where store_id=$1 and status='booked'", [A1.id]);
      check("rr(3-2) approve 後は booked の一覧に出る・rejected は出ない", booked2.some((b) => b.id === id1) && !booked2.some((b) => b.id === id2));
      // (4) anon
      const an1 = await as("anon", "select public.reservation_request($1, $2, $3::timestamptz, $4)", [A1.id, cuA.id, at, "hon"]);
      const an2 = await as("anon", "select public.reservation_decide($1, $2, $3)", [id1, "approve", null]);
      check("rr(4-1) anon: reservation_request／reservation_decide とも permission denied for function", !an1.ok && an1.err.includes("permission denied for function") && !an2.ok && an2.err.includes("permission denied for function"), [errOf(an1), errOf(an2)].join(" | "));
      // (5) ★322（resv_charge_322）: 区分つきの店で予約から開く＝サーバがレジの画面の初めの区分を選ぶ（mig を当てた後にだけ緑）。id1 は rr(2-1) で booked（担当客・本指名）
      {
        const FREE = "s.store_id=$1 and s.is_active and s.kind='卓' and not exists (select 1 from public.checks c where c.seat_id=s.id and c.status='open') and not exists (select 1 from public.check_seats cs join public.checks c on c.id=cs.check_id where cs.seat_id=s.id and c.status='open')";
        const fs3 = (await q<{ id: string }>(`select s.id from public.seats s where ${FREE} order by s.sort_order, s.id limit 3`, [A1.id])).map((r) => r.id);
        // 場面をそろえる（取引の中だけ）：残っていた有効な区分とセットのルールは無効にして、初回（sort 0）・通常（sort 1）・通常2（sort 2）と区分つきのセットだけにする＝区分なしのセットのルールが無い店
        await q("update public.pricing_categories set is_active=false where store_id=$1 and is_active", [A1.id]);
        await q("update public.pricing_rules set is_active=false where store_id=$1 and is_active and fee_kind='set'", [A1.id]);
        const base = await one<{ set_fee: number }>("select set_fee from public.stores where id=$1", [A1.id]);
        const mk = async (name: string, sort: number, fv: boolean) => (await one<{ id: string }>("insert into public.pricing_categories (org_id, store_id, name, sort, is_active, first_visit) values ($1,$2,$3,$4,true,$5) returning id", [A1.org_id, A1.id, name, sort, fv])).id;
        const cF = await mk("RR322 初回", 0, true), cN = await mk("RR322 通常", 1, false), cN2 = await mk("RR322 通常2", 2, false);
        for (const [cat, amt] of [[cF, 3000], [cN, 7000], [cN2, 9000]] as const)
          await q("insert into public.pricing_rules (org_id, store_id, fee_kind, amount, duration_min, priority, is_active, name, tax_category, category_id) values ($1,$2,'set',$3,60,10,true,$4,'taxable_10',$5)", [A1.org_id, A1.id, amt, `RR322 セット ${amt}`, cat]);
        type Chk = { cat: string | null; category_name: string | null; first_visit: boolean; set_fee: number; set_line: number | null };
        const chkOf = (id: string) => one<Chk>("select c.category_id::text cat, c.category_name, c.first_visit, c.set_fee, (select l.unit_price_snapshot from public.check_lines l where l.check_id=c.id and l.fee_kind='set' and l.time_auto limit 1) set_line from public.checks c where c.id=$1", [id]);
        const uiOf = async () => { const r = await as(mgr, "select * from public.register_open_categories($1::uuid)", [A1.id]); return r.ok ? defaultOpenCategoryOf(r.rows as { id: string; name: string; first_visit: boolean }[]) : "?"; }; // レジの画面が初めに選ぶ区分（"" は区分なし）
        const ui = await uiOf();
        const t5 = await as(mgr, "select public.reservation_to_check($1::uuid, $2::uuid, null) id", [id1, fs3[0] ?? null]);
        const c5 = t5.ok ? await chkOf(t5.rows[0].id as string) : null;
        check("rr(5-1) ★322: 区分つきの店（初回 sort 0／通常 sort 1／通常2 sort 2・セットは区分つきだけ）で予約から開く＝区分は初回でない先頭（通常）・初回の印なし・セットは通常の額 7000（店の基本の額でも初回の額でもない）",
          fs3.length === 3 && t5.ok && !!c5 && c5.cat === cN && c5.category_name === "RR322 通常" && c5.first_visit === false && c5.set_fee === 7000 && c5.set_line === 7000 && base.set_fee !== 7000, errOf(t5) + JSON.stringify({ c5, base, seats: fs3.length }));
        const o5 = await as(mgr, "select public.check_open(p_seat_id => $1::uuid, p_nom_type => 'free', p_category_id => $2::uuid) id", [fs3[1] ?? null, ui || null]);
        const g5 = o5.ok ? await chkOf(o5.rows[0].id as string) : null;
        check("rr(5-2) ★322: レジの画面の初めの区分（register_open_categories の返りに defaultOpenCategoryOf）＝通常・その区分でレジから開いた伝票と、予約から開いた伝票は同じ区分・同じセット額",
          ui === cN && o5.ok && !!g5 && !!c5 && g5.cat === c5.cat && g5.set_fee === c5.set_fee && g5.set_line === c5.set_line && g5.first_visit === c5.first_visit, errOf(o5) + JSON.stringify({ ui: ui === cN, g5, c5 }));
        const rv5 = await one<{ status: string; check_id: string | null }>("select status, check_id::text check_id from public.reservations where id=$1", [id1]);
        const au5 = await q<{ keys: string[] | null; bad: number }>("select (select array_agg(k order by k) from jsonb_object_keys(coalesce(after_json, '{}'::jsonb)) k) keys, (select count(*)::int from jsonb_object_keys(coalesce(before_json, '{}'::jsonb)) k where k in ('guest_name','memo','rejected_reason')) bad from public.audit_logs where org_id=$1 and action='reservation_to_check' and target=$2", [A1.org_id, `reservations:${id1}`]);
        check("rr(5-3) ★322: 予約は visited・check_id＝開いた伝票・監査 reservation_to_check は 1 行で after は 4 つの鍵のまま（check_id・nom_type・seat_id・status）・before に個人の鍵なし（0253 の形）",
          t5.ok && rv5.status === "visited" && rv5.check_id === (t5.ok ? (t5.rows[0].id as string) : "") && au5.length === 1 && JSON.stringify(au5[0].keys) === JSON.stringify(["check_id", "nom_type", "seat_id", "status"]) && au5[0].bad === 0, JSON.stringify({ rv5, au5 }));
        // 有効な区分が初回だけの店（通常の 2 つを無効にする）＝レジの画面の初めは区分なし＝予約から開いても区分なし（今までと同じ）
        await q("update public.pricing_categories set is_active=false where id = any($1::uuid[])", [[cN, cN2]]);
        const r6 = await req(castU, cuA.id, "hon");
        const id6 = r6.ok ? (r6.rows[0].id as string) : "";
        const a6 = id6 ? await dec(mgr, id6, "approve") : r6;
        const ui6 = await uiOf();
        const t6 = id6 ? await as(mgr, "select public.reservation_to_check($1::uuid, $2::uuid, null) id", [id6, fs3[2] ?? null]) : r6;
        const c6 = t6.ok ? await chkOf(t6.rows[0].id as string) : null;
        check("rr(5-4) ★322: 有効な区分が初回料金の区分だけの店＝レジの画面の初めは区分なし・予約から開いた伝票も区分なし・初回の印なし・セットは店の基本の額（今までと同じ）",
          r6.ok && a6.ok && ui6 === "" && t6.ok && !!c6 && c6.cat === null && c6.category_name === null && c6.first_visit === false && c6.set_fee === base.set_fee, [errOf(r6), errOf(a6), errOf(t6)].join(" | ") + JSON.stringify({ ui6, c6, base }));
      }
    } finally {
      await db.query("rollback");
    }
    check("rr(0-3) ROLLBACK 後: A1 の reservations 行数不変（残留 0）", (await nRes()) === before);
  } finally {
    await db.end().catch(() => undefined);
  }
  if (fails.length) {
    console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.error(" - " + f);
    process.exit(1);
  }
  console.log(`verify:nox-reservation-request ALL PASS (${pass} assertions)`);
  console.log("予約申請(0160 ★3・裁定326-4／追補1-1・5／追補2-3): 担当客 pending→approve booked／reject rejected＋理由・bad customer/kind/reserved_at・no cast for caller・not pending・forbidden・booked 読取に pending が出ない・not bookable・anon BLOCKED・ROLLBACK 残留 0／★322: 区分つきの店で予約から開く＝初回でない先頭の区分・その区分のセット額・レジからふつうに開いた伝票と同じ・監査の after は 4 つの鍵");
}

main().catch((e) => { console.error(e); process.exit(1); });
