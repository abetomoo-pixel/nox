/*
 * verify:nox-openest-db — 束 N の 1 節 版 2（相談役 12/9 の決め D-1）：開卓の窓の見込み（check_open_estimate）＝開卓の直後の伝票の合計（check_group_due）を、店の設定の組ごとに 1 円まで縛る。
 *   pg 直結（SUPABASE_DB_URL＝nox-dev）・1 トランザクション（BEGIN … ROLLBACK＝DB の恒久の変更 0）・組ごとに savepoint で戻す。f0 の中で流す（mig 03xx を dev に当てた後・旗の前）。
 *   組：税（外税／内税／免税）× 卓（卓／VIP＝VIP 席のサ率 35%）× セット（ふつう／初回の区分の込みの額）× 指名（なし／本指名／場内／同伴（本指名に上げる店）／同伴（上げない店）／本指名＋同伴）
 *       ＝72 組。人数 1〜3・サ率 0／20・丸め（1 円 down／100 円 up／1,000 円 up）・時間（手動／自動）は組の番号で回す。
 *   各組：①manager で check_open_estimate ②同じ引数で本物の check_open →（指名）check_set_nominations →（自動）check_time_charge_apply → check_group_due(…, 'A')
 *     ③見込みの due＝②の due ④見込みの行（名前・種類・数・単価・額・込み）＝②の明細 ⑤画面の並べ方（openEstimateViewOf）の足す行の和＝due・画面の鏡の合計＝due
 *     ⑥見込みの後に卓は空いたまま（試しの開卓が残らない）・監査の行も増えない。
 *   ほか：開いている卓は 'seat busy'・anon は関数ごと拒否・mig は開卓の関数を作り直していない（md5 は pre と同じ＝ここでは 4 本が 1 定義ずつ）。
 */
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import { openEstimateViewOf, openCheckArgsOf, openEstimateArgsOf, type OpenEstLine, type OpenEstSnap } from "../lib/nox/register/open-estimate-db";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };

type Tax = { key: string; pd: string; bts: string };
const TAXES: Tax[] = [{ key: "外税", pd: "tax_excluded", bts: "taxable" }, { key: "内税", pd: "tax_included", bts: "taxable" }, { key: "免税", pd: "tax_included", bts: "exempt" }];
const SEATS = ["卓", "VIP"] as const;
const SETS = ["ふつう", "込み"] as const;
type NomCase = { key: string; auto: boolean; noms: { who: 0 | 1; nom_kind: "hon" | "jonai" | "free"; is_dohan: boolean }[] };
const NOMS: NomCase[] = [
  { key: "なし", auto: true, noms: [] },
  { key: "本指名", auto: true, noms: [{ who: 0, nom_kind: "hon", is_dohan: false }] },
  { key: "場内", auto: true, noms: [{ who: 0, nom_kind: "jonai", is_dohan: false }] },
  { key: "同伴（上げる店）", auto: true, noms: [{ who: 1, nom_kind: "free", is_dohan: true }] },
  { key: "同伴（上げない店）", auto: false, noms: [{ who: 1, nom_kind: "free", is_dohan: true }] },
  { key: "本指名＋同伴", auto: true, noms: [{ who: 0, nom_kind: "hon", is_dohan: false }, { who: 1, nom_kind: "free", is_dohan: true }] },
];
const ROUNDS: [number, string][] = [[1, "down"], [100, "up"], [1000, "up"]];
const lineKey = (l: OpenEstLine) => [l.name, l.kind, l.fee_kind, l.qty, l.unit, l.total, !!l.all_in, l.cast_id ?? ""].join("|");

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error("verify:nox-openest-db FAIL: SUPABASE_DB_URL が無い"); process.exit(1); }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  let combos = 0;
  try {
    await c.query("begin");
    const fn = await tx.q<{ proname: string; n: number }>(`select proname, count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1::text[]) group by proname order by proname`,
      [["check_open_estimate", "check_open", "check_set_nominations", "check_time_charge_apply", "check_group_due"]]);
    expect("oe(0-1) check_open_estimate があり、開卓・指名・自動料金・請求の関数は 1 定義ずつ", fn.length === 5 && fn.every((f) => f.n === 1), fn);
    const anon = await tx.as("anon", `select public.check_open_estimate(gen_random_uuid()) r`);
    expect("oe(0-2) anon は関数ごと拒否", !anon.ok && /permission denied for function/.test(tx.errOf(anon)), tx.errOf(anon));

    const A1 = await tx.storeA1(); const mgr = await tx.uidOf("managerA1");
    const castIds = [(await tx.castOf(A1.id, (await tx.uidOf("castA1a")).id))!, (await tx.castOf(A1.id, (await tx.uidOf("castA1b")).id))!];
    const biz = (await tx.one<{ d: string }>(`select public.biz_date_of($1, now())::text d`, [A1.id]))!.d;
    const cr = await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.shift_is_closed_day($1, $2::date) v`, [A1.id, biz]); const closed = cr.ok ? (cr.rows[0].v as boolean) : tx.errOf(cr); // ★門 7（12/12）: shift_is_closed_day は人の印なしだと forbidden＝店長の印の中で読む（検査の誤り）
    expect("oe(0-3) 前提：NOX-VERIFY-A1 の今日は定休でない（定休なら開卓が 'needs special open' で試せない）", closed === false, { biz });
    // 下ごしらえ（ROLLBACK で戻る）：開いている伝票を void・料金のルールを止めて組の物だけ・席は卓 1・VIP 1・名前の分かるルール
    await c.query(`update public.checks set status = 'void' where store_id = $1 and status = 'open'`, [A1.id]);
    await c.query(`update public.pricing_rules set is_active = false where store_id = $1`, [A1.id]);
    const seatT = (await tx.one<{ id: string }>(`insert into public.seats (org_id, store_id, name, kind, sort_order, is_active) values ($1,$2,'oe-卓','卓',990,true) returning id`, [A1.org_id, A1.id]))!.id;
    const seatV = (await tx.one<{ id: string }>(`insert into public.seats (org_id, store_id, name, kind, sort_order, is_active) values ($1,$2,'oe-VIP','VIP',991,true) returning id`, [A1.org_id, A1.id]))!.id;
    const fv = (await tx.one<{ id: string }>(`insert into public.pricing_categories (org_id, store_id, name, sort, is_active, first_visit) values ($1,$2,'oe-初回',990,true,true) returning id`, [A1.org_id, A1.id]))!.id;
    await c.query(`insert into public.pricing_rules (org_id, store_id, fee_kind, amount, duration_min, priority, is_active, name, tax_category, billing_unit) values ($1,$2,'set',7000,60,100,true,'oe-セット','taxable_10','person')`, [A1.org_id, A1.id]);
    await c.query(`insert into public.pricing_rules (org_id, store_id, fee_kind, amount, duration_min, priority, is_active, name, tax_category, billing_unit, category_id, price_mode) values ($1,$2,'set',1500,60,-1,true,'oe-初回','taxable_10','person',$3,'all_in')`, [A1.org_id, A1.id, fv]);
    await c.query(`insert into public.pricing_rules (org_id, store_id, fee_kind, amount, priority, is_active, name, tax_category, billing_unit, seat_kind) values ($1,$2,'vip_charge',5000,100,true,'oe-VIP料金','taxable_10','person','VIP')`, [A1.org_id, A1.id]);

    let i = 0;
    for (const tax of TAXES) for (const seatKind of SEATS) for (const setKind of SETS) for (const nc of NOMS) {
      i++;
      const people = (i % 3) + 1; const svc = i % 2 === 0 ? 0 : 20; const [ru, rm] = ROUNDS[i % 3]; const timeMode = i % 4 === 0 ? "auto" : "manual";
      const label = `oe(${i}) ${tax.key}・${seatKind}・${setKind}・指名 ${nc.key}・${people} 名・サ ${svc}%・丸め ${ru} ${rm}・${timeMode}`;
      await c.query("savepoint combo");
      try {
        await c.query(`update public.stores set price_display = $2, business_tax_status = $3, invoice_status = case when $3 = 'exempt' then 'unregistered' else invoice_status end,
                         service_rate = $4, service_rate_by_seat = '{"VIP": 35}'::jsonb, round_unit = $5, round_mode = $6, dohan_auto_hon = $7,
                         hon_fee = 3000, jonai_fee = 1000, dohan_fee = 2000, time_mode = $8 where id = $1`, [A1.id, tax.pd, tax.bts, svc, ru, rm, nc.auto, timeMode]);
        const seat = seatKind === "VIP" ? seatV : seatT;
        const noms = nc.noms.map((n) => ({ cast_id: castIds[n.who], weight: Math.floor(100 / nc.noms.length), nom_kind: n.nom_kind, is_dohan: n.is_dohan, ...(n.is_dohan ? { dohan_count: 1 } : {}) }));
        const oa = openCheckArgsOf({ seatId: seat, people, ruleSel: "", catSel: setKind === "込み" ? fv : "", orderOnly: false });
        const ea = openEstimateArgsOf(oa, noms);
        const au0 = (await tx.one<{ n: number }>(`select count(*)::int n from public.audit_logs where store_id = $1`, [A1.id]))!.n;
        const er = await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.check_open_estimate($1, $2, $3, $4, $5::jsonb) r`, [ea.p_seat_id, ea.p_people, ea.p_set_rule_id, ea.p_category_id, JSON.stringify(ea.p_nominations)]);
        const est = er.ok ? (er.rows[0].r as { ok: boolean; due?: number; lines?: OpenEstLine[]; snap?: OpenEstSnap; reason?: string }) : null;
        const left = (await tx.one<{ n: number }>(`select count(*)::int n from public.checks where seat_id = $1 and status = 'open'`, [seat]))!.n;
        const au1 = (await tx.one<{ n: number }>(`select count(*)::int n from public.audit_logs where store_id = $1`, [A1.id]))!.n;
        // 本物
        const o = await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.check_open($1, $2, 'free', null, $3, $4) r`, [oa.p_seat_id, oa.p_people, oa.p_set_rule_id ?? null, oa.p_category_id ?? null]);
        const id = o.ok ? (o.rows[0].r as string) : null;
        if (id && noms.length) { const s = await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.check_set_nominations($1, $2::jsonb)`, [id, JSON.stringify(noms)]); expect(`${label}：本物の指名`, s.ok, tx.errOf(s)); }
        if (id && timeMode === "auto") { const a = await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.check_time_charge_apply($1)`, [id]); expect(`${label}：本物の自動料金`, a.ok, tx.errOf(a)); }
        const due = id ? (await tx.one<{ d: number }>(`select public.check_group_due($1, 'A') d`, [id]))!.d : null;
        const lines = id ? await tx.q<OpenEstLine>(`select name_snapshot name, kind, fee_kind, qty, unit_price_snapshot unit, line_total total, all_in, tax_category, cast_id, pay_group from public.check_lines where check_id = $1 order by sort_order, created_at, id`, [id]) : [];
        const busy = id ? await tx.as({ auth_user_id: mgr.auth_user_id }, `select public.check_open_estimate($1, $2) r`, [seat, people]) : null;
        const view = est?.ok ? openEstimateViewOf({ due: est.due!, lines: est.lines!, snap: est.snap! }) : null;
        expect(`${label}：見込みが返る`, !!est?.ok, er.ok ? est : tx.errOf(er));
        expect(`${label}：見込みの合計＝開卓の直後の伝票の合計（1 円まで）`, !!est?.ok && due !== null && est.due === due, { est: est?.due, due });
        expect(`${label}：見込みの行＝伝票の明細（名前・種類・数・単価・額・込み・キャスト）`, !!est?.ok && est.lines!.map(lineKey).join("\n") === lines.map(lineKey).join("\n"), { est: est?.lines?.map(lineKey), real: lines.map(lineKey) });
        expect(`${label}：画面の行の和＝合計・画面の鏡の合計＝合計`, !!view && view.sum === due && view.mirrorDue === due, view && { sum: view.sum, mirror: view.mirrorDue, due });
        expect(`${label}：見込みの後に卓は空いたまま・監査の行は増えない`, left === 0 && au1 === au0, { left, au0, au1 });
        expect(`${label}：開いた卓の見込みは 'seat busy'`, !!busy?.ok && (busy.rows[0].r as { reason?: string }).reason === "seat busy", busy && (busy.ok ? busy.rows[0].r : tx.errOf(busy)));
        combos++;
      } finally {
        await c.query("rollback to savepoint combo");
      }
    }
  } catch (e) {
    expect("例外なし", false, (e as Error).message);
  } finally {
    await c.query("rollback").catch(() => undefined);
    const left = await c.query(`select count(*)::int n from public.seats where name in ('oe-卓','oe-VIP')`).catch(() => ({ rows: [{ n: -1 }] }));
    expect("ROLLBACK＝oe- の席の残留 0", (left.rows[0] as { n: number }).n === 0, left.rows[0]);
    await c.end().catch(() => undefined);
  }
  expect("組の数＝72", combos === 72, combos);
  if (fails.length) { console.error(`verify:nox-openest-db FAIL ${fails.length}（pass ${ok}）`); for (const f of fails) console.error(" - " + f.slice(0, 1500)); process.exit(1); }
  console.log(`verify:nox-openest-db ALL PASS (${ok} assertions)`);
}
void main();
