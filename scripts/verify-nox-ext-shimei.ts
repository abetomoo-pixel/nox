/*
 * verify:nox-ext-shimei — ★0217（起票167・相談役 11/26 の便 L1・2026-11-26 14:42:01 CC 適用）延長指名料の額（店で一律の 1 つ）。
 *  (1) 純関数：今の額＝有効な ext_shimei の行の並びが一番上・欄は 1 円以上（0 と空は「金額を入れてください」）・例外の日本語
 *  (2) 画面の配線：旗の後ろで「指名・同伴料金」の枠に ExtShimeiCard（ON のときだけ額の欄・中央の保存・未設定の 1 行）・「セット・延長」の枠の ON／OFF は旗 false の時だけ
 *  (3) 本番の定義で BEGIN … ROLLBACK（NOX-VERIFY-A1・A1 のデータは残さない）：オーナーが額を書く＝条件なしの 1 行・延長で本指名 1 人に 1 行（場内と終わった指名は付かない）・
 *      OFF で付かない・額 0 なら 0 円の行が付く（DB は 0 を通す＝画面が止める）・set_pricing_rule は ext_shimei を断るまま・権限
 *  ★EXT2 版 2（V3・night_1210）: (3-4)〜(3-7) は伝票を版 1 に置く「前の版の段」・(3-9)〜(3-16) は版 2 の段（延長指名料＝基×割合・場内にも付く・削除は 'use ext cancel'・回の取消・OFF・次の延長から・'bad rule'・版 1 の双子）
 *  使い方: npm run verify:nox-ext-shimei（env: SUPABASE_DB_URL・無ければ FAIL）
 */
import fs from "node:fs";
import pg from "pg";
import { pgTx } from "./fixtures-pgtx";
import { extShimeiAmountOf, extShimeiInputErrOf, extShimeiErrJa, EXT_SHIMEI_EMPTY_JA, EXT_SHIMEI_UNSET_JA, EXT_SHIMEI_DESC, EXT_SHIMEI_AUTO_NOTE } from "../lib/nox/pricing/ext-shimei";
import { MIG_0217_APPLIED, mig0217On } from "../lib/nox/rules-0175/flag";
import { HOURLY_AFTER_SAVE_JA } from "../lib/nox/payroll/hourly-bands";
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }

let ok = 0; const fails: string[] = [];
const expect = (label: string, cond: boolean, detail?: unknown) => { if (cond) ok++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 400)}` : ""}`); };

// (1) 純関数
const R = (o: Partial<{ fee_kind: string; is_active: boolean; amount: number; priority: number; created_at: string; id: string }>) => ({ fee_kind: "ext_shimei", is_active: true, amount: 1000, priority: 1, created_at: "2026-11-26T00:00:00Z", id: "a", ...o });
expect("(1-1) 額＝有効な ext_shimei の行の並びが一番上・止めた行と別の種類は数えない・行が無ければ null",
  extShimeiAmountOf([R({ amount: 2000, priority: 5, id: "b" }), R({ amount: 1500, priority: 1, id: "c" })]) === 1500
  && extShimeiAmountOf([R({ is_active: false }), R({ fee_kind: "hon_shimei" })]) === null && extShimeiAmountOf([]) === null);
expect("(1-2) 欄＝1 円以上の整数（0・空・小数は「金額を入れてください」・100 万は上限）",
  extShimeiInputErrOf("") === EXT_SHIMEI_EMPTY_JA && extShimeiInputErrOf("0") === EXT_SHIMEI_EMPTY_JA && extShimeiInputErrOf("1") === null && extShimeiInputErrOf("999999") === null
  && extShimeiInputErrOf("1000000") !== null && EXT_SHIMEI_EMPTY_JA === "金額を入れてください");
expect("(1-3) 例外の日本語（bad amount・billing locked・forbidden）と未設定の 1 行", ["bad amount", "billing locked", "forbidden"].every((m) => extShimeiErrJa(m) !== m) && EXT_SHIMEI_UNSET_JA === "金額が未設定です");
expect("(1-4) 説明の文は「料金適用ルールの延長指名料」の案内をやめた・自動延長の店の 1 行", !EXT_SHIMEI_DESC.includes("料金適用ルール") && EXT_SHIMEI_DESC.includes("「指名料 × 延長パターンの割合」を加算") && !EXT_SHIMEI_DESC.includes("本指名 1 人につき") && EXT_SHIMEI_AUTO_NOTE === "自動で延長する店では、今は加算しません");

// (2) 配線
const board = fs.readFileSync("app/(manage)/master/pricing/pricing-board.tsx", "utf8");
const card = fs.readFileSync("app/(manage)/master/pricing/ext-shimei-card.tsx", "utf8");
expect("(2-1) 旗 MIG_0217_APPLIED は true（0217 の適用の後）", (MIG_0217_APPLIED as boolean) === true && mig0217On() === true);
const iDohan = board.indexOf('flagKey="dohan_auto_hon"'), iCard = board.indexOf("<ExtShimeiCard "), iOld = board.indexOf('flagKey="ext_shimei_enabled"');
expect("(2-2) 料金マスタ：延長指名は「指名・同伴料金」の枠の中（同伴の本指名自動付与の下・旗の後ろ）・「セット・延長」の枠の ON／OFF は旗 false の時だけ",
  iDohan > 0 && iCard > iDohan && /\{mig0217On\(\) && \([\s\S]{0,200}<ExtShimeiCard /.test(board.slice(iDohan, iCard + 20)) && iOld > iCard && /\{!mig0217On\(\) && <div/.test(board.slice(iOld - 300, iOld)));
expect("(2-3) カード：ON のときだけ額の欄・未設定の 1 行・保存は中央（nox-actions）で set_ext_shimei_fee・欄の検査を先に",
  card.includes("{on && (") && card.includes("saved == null &&") && card.includes('className="nox-actions"') && card.includes('rpc("set_ext_shimei_fee"')
  && card.indexOf("extShimeiInputErrOf(val)") < card.indexOf('rpc("set_ext_shimei_fee"'));
// ★相談役 11/26 の便 L2: 新しいプランの「基本・保証」に一言
const plan = fs.readFileSync("app/(manage)/master/cast-comp/plan/plan-editor.tsx", "utf8");
expect("(2-4) 待遇プラン：保存の前（draft.id が無い）に「保存すると、時間帯の時給を設定できます」・保存の後は時間帯の枠",
  HOURLY_AFTER_SAVE_JA === "保存すると、時間帯の時給を設定できます" && plan.includes("hourlyBandsOn() && !draft.id && isOwner && (") && plan.includes("{HOURLY_AFTER_SAVE_JA}") && plan.includes("hourlyBandsOn() && draft.id && isOwner && <HourlyBandsEditor"));
const migSql = fs.readFileSync("supabase/migrations/0217_ext_shimei_fee.sql", "utf8");
expect("(2-5) 収蔵＝0217 の本体（begin;／commit; 1 回ずつ・set_ext_shimei_fee）", (migSql.match(/^begin;/gm) ?? []).length === 1 && (migSql.match(/^commit;/gm) ?? []).length === 1 && migSql.includes("create or replace function public.set_ext_shimei_fee(p_store_id uuid, p_amount integer)"));

// (3) 本番の定義で BEGIN … ROLLBACK
async function live() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { fails.push("SUPABASE_DB_URL が無い"); return; }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await c.connect();
  const tx = pgTx(c);
  try {
    await c.query("begin");
    await c.query("set local lock_timeout = '5s'");
    const O = await tx.uidOf("ownerA"), M = await tx.uidOf("managerA1");
    const A1 = await tx.storeA1();
    const rows = () => tx.q<{ amount: number; is_active: boolean; seat_kind: string | null; dow_mask: number | null; time_from_min: number | null; category_id: string | null }>("select amount, is_active, seat_kind, dow_mask, time_from_min, category_id from public.pricing_rules where store_id = $1 and fee_kind = 'ext_shimei'", [A1.id]);
    const before = await rows();
    const set = (who: { auth_user_id: string } | "anon", amount: number | null) => tx.as(who, "select public.set_ext_shimei_fee($1, $2) id", [A1.id, amount]);
    let r = await set(O, 1000); const rs = await rows();
    expect("(3-1) オーナーが額を書く＝有効な ext_shimei の行は条件なしの 1 行・1,000 円", r.ok && rs.filter((x) => x.is_active).length === 1 && rs.filter((x) => x.is_active)[0].amount === 1000
      && [rs[0].seat_kind, rs[0].dow_mask, rs[0].time_from_min, rs[0].category_id].every((v) => v === null), { before: before.length, rs, err: tx.errOf(r) });
    r = await set(M, 1500);
    expect("(3-2) 自店の店長も書ける（同じ 1 行を直す）", r.ok && (await rows()).filter((x) => x.is_active).length === 1 && (await rows()).filter((x) => x.is_active)[0].amount === 1500, tx.errOf(r));
    const an = await set("anon", 1000), neg = await set(O, -1);
    expect("(3-3) anon は permission denied for function・-1 は bad amount", !an.ok && /permission denied for function/.test(an.err) && !neg.ok && /bad amount/.test(neg.err), [tx.errOf(an), tx.errOf(neg)]);
    // 伝票：手動の店・延長指名 ON
    await tx.q("update public.stores set time_mode = 'manual', ext_fee = 2000, ext_min = 30, set_min = 60, set_fee = 5000, time_per = 'table', ext_shimei_enabled = true where id = $1", [A1.id]);
    await tx.q("update public.pricing_rules set is_active = false where store_id = $1 and fee_kind in ('set', 'extension')", [A1.id]);
    await set(O, 1000);
    const seat = await tx.one<{ id: string }>("select id from public.seats where store_id = $1 and is_active and not exists (select 1 from public.checks c where c.seat_id = seats.id and c.status = 'open') order by id limit 1", [A1.id]);
    const op = await tx.as(M, "select public.check_open($1::uuid, 2) id", [seat.id]);
    if (!op.ok) throw new Error("開卓できない " + op.err);
    const chk = String(op.rows[0].id);
    await tx.q("update public.checks set ext_rule_ver = 1 where id = $1", [chk]);   // ★EXT2 版 2（V3）: (3-4)〜(3-7) は前の版（1）の段＝EXT2 の 0302 で NOX-VERIFY の開卓が版 2 になっても同じ形（列の既定 1 は変えない）
    const casts = await tx.q<{ id: string }>("select id from public.casts where org_id = $1 order by (store_id = $2) desc, id limit 3", [A1.org_id, A1.id]);
    await tx.q("insert into public.check_nominations (org_id, store_id, check_id, cast_id, ratio_weight, position, nom_kind, is_dohan) values ($1,$2,$3,$4,1,0,'hon',false), ($1,$2,$3,$5,1,1,'hon',false), ($1,$2,$3,$6,1,2,'jonai',false)", [A1.org_id, A1.id, chk, casts[0].id, casts[1].id, casts[2].id]);
    const ls = () => tx.q<{ fee_kind: string; line_total: number; cast_id: string | null }>("select fee_kind, line_total, cast_id from public.check_lines where check_id = $1 and fee_kind in ('extension', 'ext_shimei') order by sort_order", [chk]);
    let x = await tx.as(M, "select public.check_extension_add($1) id", [chk]);
    let l = await ls();
    expect("(3-4) 版 1：延長を押す＝延長 1 行と延長指名料 2 行（本指名 2 人に 1,000 円ずつ・場内は付かない）", x.ok && l.filter((y) => y.fee_kind === "extension").length === 1 && l.filter((y) => y.fee_kind === "ext_shimei").length === 2 && l.filter((y) => y.fee_kind === "ext_shimei").every((y) => y.line_total === 1000), l);
    await tx.q("update public.check_nominations set ended_at = now() where check_id = $1 and cast_id = $2", [chk, casts[1].id]);
    x = await tx.as(M, "select public.check_extension_add($1) id", [chk]); l = await ls();
    expect("(3-5) 版 1：本指名が 1 人終わった後＝延長指名料は 1 行だけ増える（2＋1）", x.ok && l.filter((y) => y.fee_kind === "ext_shimei").length === 3, l.map((y) => y.fee_kind));
    await set(O, 0);
    x = await tx.as(M, "select public.check_extension_add($1) id", [chk]); l = await ls();
    expect("(3-6) 版 1：額 0（画面は止める・DB は通す）＝延長指名料 0 円の行が 1 行付く", x.ok && l.filter((y) => y.fee_kind === "ext_shimei").length === 4 && l[l.length - 1].fee_kind === "ext_shimei" && l[l.length - 1].line_total === 0, l.slice(-2));
    await tx.q("update public.stores set ext_shimei_enabled = false where id = $1", [A1.id]);
    x = await tx.as(M, "select public.check_extension_add($1) id", [chk]); l = await ls();
    expect("(3-7) 版 1：OFF＝延長だけ増え延長指名料は増えない", x.ok && l.filter((y) => y.fee_kind === "ext_shimei").length === 4 && l.filter((y) => y.fee_kind === "extension").length === 4, l.map((y) => y.fee_kind));
    const sp = await tx.as(O, "select public.set_pricing_rule(null, $1, 'ext_shimei', null, null, null, null, null, 1000, null, 1, true, 'VERIFY', 'taxable_10', null, null, false)", [A1.id]);
    expect("(3-8) set_pricing_rule(ext_shimei) は bad fee kind のまま", !sp.ok && /bad fee kind/.test(sp.err), tx.errOf(sp));
    // ★EXT2 版 2（V3・night_1210）: 新しい版（ext_rule_ver=2）の段＝伝票を取引の中で版 2 に置く（段に依らない）。式＝0279 ext_nom_attach（基の指名料 × 回の割合 ÷ 100・切り捨て）・0280／0281 の取消・0280 check_set_ext_rule
    await tx.q("update public.stores set ext_shimei_enabled = true, hon_fee = 2000, jonai_fee = 1000 where id = $1", [A1.id]);
    await tx.q("update public.pricing_rules set is_active = false where store_id = $1 and fee_kind in ('hon_shimei', 'jonai_shimei')", [A1.id]);
    const seat2 = await tx.one<{ id: string }>("select id from public.seats where store_id = $1 and is_active and not exists (select 1 from public.checks c where c.seat_id = seats.id and c.status = 'open') order by id limit 1", [A1.id]);
    const op2 = await tx.as(M, "select public.check_open($1::uuid, 2) id", [seat2.id]);
    if (!op2.ok) throw new Error("開卓できない（版 2）" + op2.err);
    const k2 = String(op2.rows[0].id);
    const c2: string[] = []; for (const nm of ["VERIFY EXT2 本1", "VERIFY EXT2 本2", "VERIFY EXT2 場内"]) c2.push((await tx.one<{ id: string }>("insert into public.casts (org_id, store_id, name, is_active) values ($1, $2, $3, true) returning id", [A1.org_id, A1.id, nm])).id);   // 店 A1 の子だけ（ext_nom_attach は店の違う子を forbidden）・取引の中だけ
    await tx.q("update public.checks set ext_rule_ver = 2 where id = $1", [k2]);
    await tx.q("insert into public.check_nominations (org_id, store_id, check_id, cast_id, ratio_weight, position, nom_kind, is_dohan) values ($1,$2,$3,$4,1,0,'hon',false), ($1,$2,$3,$5,1,1,'hon',false), ($1,$2,$3,$6,1,2,'jonai',false)", [A1.org_id, A1.id, k2, c2[0], c2[1], c2[2]]);
    const nl = async () => { const r = await tx.q<{ fee_kind: string; line_total: number }>("select fee_kind, line_total from public.check_lines where check_id = $1 and fee_kind in ('extension', 'ext_shimei', 'ext_hon_shimei', 'ext_jonai_shimei') order by sort_order", [k2]);
      const of = (f: string) => r.filter((y) => y.fee_kind === f); return { ext: of("extension"), old: of("ext_shimei"), hon: of("ext_hon_shimei"), jon: of("ext_jonai_shimei") }; };
    const rounds = () => tx.q<{ id: string; seq: number; status: string; fee_pct: number; back_pct: number; line_id: string | null }>("select id, seq, status, fee_pct, back_pct, line_id from public.check_extensions where check_id = $1 order by mode, seq", [k2]);
    x = await tx.as(M, "select public.check_extension_add($1) id", [k2]);
    let v = await nl(); let rr = await rounds();
    expect("(3-9) 版 2：延長を押す＝回の記録 1（割合 100／100）・延長本指名料 2 行（2,000 ずつ）・延長場内指名料 1 行（1,000）・前の版の延長指名料 0 行", x.ok && rr.length === 1 && rr[0].status === "active" && rr[0].fee_pct === 100 && rr[0].back_pct === 100
      && v.hon.length === 2 && v.hon.every((y) => y.line_total === 2000) && v.jon.length === 1 && v.jon[0].line_total === 1000 && v.old.length === 0, { rr, v, err: tx.errOf(x) });
    await tx.q("update public.check_nominations set ended_at = now() where check_id = $1 and cast_id = $2", [k2, c2[1]]);
    x = await tx.as(M, "select public.check_extension_add($1) id", [k2]); v = await nl(); rr = await rounds();
    expect("(3-10) 版 2：本指名が 1 人終わった後＝延長本指名料は 1 行・延長場内指名料は 1 行だけ増える（2＋1・1＋1）", x.ok && rr.length === 2 && v.hon.length === 3 && v.jon.length === 2, { n: rr.length, v });
    const rm2 = await tx.as(M, "select public.check_remove_line($1::uuid)", [rr[1].line_id]);
    expect("(3-11) 版 2：延長の行の「削除」は 'use ext cancel'（回の取消から＝画面の EXT_V2_REMOVE_JA）", !rm2.ok && /use ext cancel/.test(rm2.err), tx.errOf(rm2));
    const cx2 = await tx.as(M, "select public.check_ext_cancel($1::uuid, 'VERIFY') r", [rr[1].id]); v = await nl(); rr = await rounds();
    expect("(3-12) 版 2：#2 の取消＝回は取消済みで残る・その回の延長の行と延長指名料（本指名 1・場内 1）が消える", cx2.ok && rr.length === 2 && rr[1].status === "cancelled" && v.ext.length === 1 && v.hon.length === 2 && v.jon.length === 1, { rr, v, err: tx.errOf(cx2) });
    await tx.q("update public.stores set ext_shimei_enabled = false where id = $1", [A1.id]);
    x = await tx.as(M, "select public.check_extension_add($1) id", [k2]); v = await nl(); rr = await rounds();
    expect("(3-13) 版 2：延長指名 OFF＝回の記録は増え（3）・延長指名料は増えない", x.ok && rr.length === 3 && v.hon.length === 2 && v.jon.length === 1 && v.old.length === 0, { n: rr.length, v });
    // ★EXT2 版 2（V3）: 次の延長から（自動の店）＝版 2 は付いた回の額を変えない・版 1 は引き直す（PLAN_EXT2 5-1）・版 2 の長さ違いは 'bad rule'
    await tx.q("update public.stores set time_mode = 'auto', time_per = 'person', set_min = 60, set_fee = 5000, ext_min = 30, ext_fee = 3000 where id = $1", [A1.id]);
    const rule = async (name: string, amount: number, min: number, dflt: boolean, pct: number) => { const r = await tx.as(O, `select public.set_pricing_rule(p_id => null, p_store_id => $1::uuid, p_fee_kind => 'extension', p_seat_kind => null, p_dow_mask => null, p_time_from_min => null, p_time_to_min => null, p_rank_id => null,
        p_amount => $2::int, p_duration_min => $3::int, p_priority => 1, p_is_active => true, p_name => $4, p_tax_category => 'taxable_10', p_category_id => null, p_billing_unit => null, p_is_default_ext => $5::boolean, p_ext_fee_pct => $6::smallint, p_ext_back_pct => $6::smallint) id`, [A1.id, amount, min, name, dflt, pct]);
      if (!r.ok) throw new Error(`延長パターン ${name}：${r.err}`); return String(r.rows[0].id); };
    await rule("VERIFY EXT2 A 30分", 3000, 30, true, 100); const RB = await rule("VERIFY EXT2 B 30分", 4000, 30, false, 50), RC = await rule("VERIFY EXT2 C 60分", 5000, 60, false, 100);
    const extSum = async (k: string) => (await tx.one<{ n: number; s: number }>("select count(*)::int n, coalesce(sum(line_total), 0)::int s from public.check_lines where check_id = $1 and fee_kind = 'extension'", [k]));
    const shift = async (k: string, min: number) => { await tx.q("update public.checks set started_at = started_at - make_interval(mins => $2::int) where id = $1", [k, min]);
      await tx.q("update public.check_lines set created_at = created_at - make_interval(mins => $2::int) where check_id = $1", [k, min]);
      await tx.q("update public.check_extensions set started_at = started_at - make_interval(mins => $2::int) where check_id = $1", [k, min]); };
    const nextCase = async (ver: 1 | 2) => {
      const st = await tx.one<{ id: string }>("select id from public.seats where store_id = $1 and is_active and not exists (select 1 from public.checks c where c.seat_id = seats.id and c.status = 'open') order by id limit 1", [A1.id]);
      const o = await tx.as(M, "select public.check_open($1::uuid, 2) id", [st.id]); if (!o.ok) throw new Error("開卓できない（次の延長から）" + o.err);
      const k = String(o.rows[0].id); await tx.q("update public.checks set ext_rule_ver = $2 where id = $1", [k, ver]);
      await shift(k, 100); const a = await tx.as(M, "select public.check_time_charge_apply($1::uuid) r", [k]); const before = await extSum(k);   // 入店から 100 分＝延長 #1・#2（A ¥3,000／人×2 名）
      const sw = await tx.as(M, "select public.check_set_ext_rule($1::uuid, $2::uuid) r", [k, RB]); const mid = await extSum(k);
      await shift(k, 30); const a2 = await tx.as(M, "select public.check_time_charge_apply($1::uuid) r", [k]); const end = await extSum(k);
      const bad = await tx.as(M, "select public.check_set_ext_rule($1::uuid, $2::uuid) r", [k, RC]);
      await tx.q("update public.checks set status = 'void' where id = $1", [k]);   // 取引の中だけ・次の開卓の席を空ける
      return { ok: a.ok && sw.ok && a2.ok, before, mid, end, bad, err: [a, sw, a2].map((y) => tx.errOf(y)).join("／") };
    };
    const n2 = await nextCase(2);
    expect("(3-14) 版 2（自動）：延長 2 回 12,000 → B に切替の後も 12,000 のまま → 3 回目 8,000（計 20,000）", n2.ok && n2.before.s === 12000 && n2.mid.s === 12000 && n2.end.n === 3 && n2.end.s === 20000, n2);
    expect("(3-15) 版 2（自動）：延長が始まった後の長さの違うパターン（60 分）への切替は 'bad rule'（画面は EXT_SWITCH_BAD_RULE_V2）", !n2.bad.ok && /bad rule/.test(n2.bad.err), tx.errOf(n2.bad));
    const n1 = await nextCase(1);
    expect("(3-16) 版 1 の双子（自動）：B に切り替えると付いた 2 回を引き直す（12,000→16,000）→ 3 回目 8,000（計 24,000）", n1.ok && n1.before.s === 12000 && n1.mid.s === 16000 && n1.end.s === 24000, n1);
  } catch (e) { fails.push(`live のエラー ${String((e as Error).message).slice(0, 300)}`); }
  finally { await c.query("rollback").catch(() => undefined); await c.end().catch(() => undefined); }
}

void live().then(() => {
  if (fails.length) { console.error(fails.map((f) => `  FAIL: ${f}`).join("\n")); console.error(`verify:nox-ext-shimei FAIL ${fails.length} / pass ${ok}`); process.exit(1); }
  console.log(`verify:nox-ext-shimei ALL PASS (${ok} assertions)`);
});
