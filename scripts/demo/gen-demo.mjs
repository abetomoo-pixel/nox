// ★裁定328（便 D1-1・2026-10-02）: デモ環境の生成器＝docs/demo/source/20261001/nox_demo_all.json → 6 org（店）の payload（docs/demo/payload/<store>.json）。
//   実行: npx tsx scripts/demo/gen-demo.mjs（lib の .ts を import するため tsx）。DB は触らない（純生成）。突合は scripts/demo/check-demo.mjs（BEGIN…ROLLBACK）。
//   方針（docs/demo/gen_plan.md・mapping_20261001.md）:
//     - ID 固定: source_id → uuid（sha1 v5 風・docs/demo/ids.json に書き出す）。再生時は org ごとに remapUuid（lib/nox/demo/seed.ts）＝毎回同じ。
//     - 日付: 固定日付を持たない。先月＝{ $m: -1, d }（R の前月の同じ日・dateshift）・当日＝{ $rel: 0, t }・開始在庫など＝{ $rel: -N }。
//     - 率: bps → 整数 %。価格: 税・サ料前の単価をそのまま（price_display 'tax_excluded'・round_unit 1・round_mode 'down'・tax_rounding 'floor'）。
//     - 保留 5 項目（多段ボーナス・指名ボーナス・pt 自動付与・新人保証の自動切替・スライド適用日）は投入しない（スライドは値のみ・pt は products.hon_pt を保持）。
//     - 代表伝票 6 件と 48 ヘッダは固定行（代表＝order_items の明細そのまま・ヘッダ＝「飲食代」1 行で gross に合わせる）。
//     - 先月の伝票は日次目標（daily_sales_targets）に ±1% で合わせて生成（構造行＝セット／延長／指名／キャストドリンク／シャンパン／在庫商品 → 残差は汎用商品で埋める）。
//     - 当日（$rel 0）＝open 伝票 31（partial 10 行＋補完）・予約 7＋cast 申請 1・確定シフト 47＋in 打刻・キープ・在庫注意。
//     - 給与（payroll_runs／payslips）は投入しない＝D2 で正規経路（afterResetHooks）。daily_reports は凍結値（生成値）で入れる。
//   checks.total は lib/nox/check-calc.ts の groupDueFull（check_group_due の鏡像）で計算＝再生後の三点一致を check-demo が確認する。
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { groupDueFull } from "../../lib/nox/check-calc.ts";
import { ADVANCES, SLIDES, EXTRA_PLANS, PROFILES, TRIAL, STAFF_DEMO, BONUS_TIERS, EXT_PATTERNS, sysSettingsOf, backOf as profileBackOf, canonOf, okuriModeOf as profileOkuriModeOf, EXTRA_CASTS, PAY_RATE_DEMO, billRoundOf, MONTH_GROSS_TARGET, HOST_SOURCE, HOST_PLAN, HOST_COMMISSION_BASIS, hostCommissionDefsOf, hostStoreSettingsOf, HOST_ALLOWANCE, HOST_COMMISSION_TIERS_ON, hostCommissionTiersOf } from "./profiles.mjs"; // ★X-13c: 6 店の差別化（表＝docs/demo/store_profiles_20261009.md）
import { RULES_0175_APPLIED, MIG_0200_APPLIED } from "./rules-0175-flag.mjs";
import { demoPinOf } from "../../lib/nox/demo/pin.ts"; // ★夜便レーン 1（2026-11-11）: デモの人ごとの PIN（全員 1234 をやめる）
// ★デモの PIN のハッシュ＝scripts/demo/demo-pin-hashes.json（id → bcrypt・本番 DB の crypt を固定の salt で読み取りだけで呼んで作る＝gen-demo-pin-hashes.mjs）。足りない id は一覧に書いて止める
const PIN_HASHES = fs.existsSync("scripts/demo/demo-pin-hashes.json") ? JSON.parse(fs.readFileSync("scripts/demo/demo-pin-hashes.json", "utf8")) : {};
const PIN_MISSING = new Set(); const PIN_BY_STORE = new Map();
// 鍵＝表示名（本番はデモの id を org ごとに付け替える＝キオスクから見える名前で揃える・同じ人＝同じ PIN）。店の中の名前と PIN の重複は止める
const DEMO_STAFF_NAME = { MUSE: "田中", LUNA: "山本", NOIR: "鈴木", ACE: "小林", LILY: "松本", NEST: "中村", HOST: "加藤" /* ★Y2c */ }; const DEMO_MANAGER_NAME = "デモ 店長";
const pinHashOf = (name, storeKey) => { const pin = demoPinOf(name); const set = PIN_BY_STORE.get(storeKey) ?? new Map(); if (set.has(pin) && set.get(pin) !== name) throw new Error(`デモの PIN が店の中で重複: ${storeKey} ${pin}（${set.get(pin)} と ${name}）`); set.set(pin, name); PIN_BY_STORE.set(storeKey, set); const key = `${storeKey}:${name}`; const h = PIN_HASHES[key]; if (!h || h.pin !== pin) { PIN_MISSING.add(`${key}|${pin}`); return "MISSING"; } return h.hash; }; // ★追補 3 R-8: デモ ACE の管理者はフラグ true のときだけ

const SRC = JSON.parse(fs.readFileSync("docs/demo/source/20261001/nox_demo_all.json", "utf8"));
const D = (k) => SRC.datasets[k].records;
// ★Y2c（相談役 11/17 夜）: 7 店目＝ホスト（架空 CLUB VESPER）の源泉＝LUNA の源泉の行を写して id を付け替える（代表伝票・期待値・入金の例は写さない＝照合の対象外）
{
  const H = HOST_SOURCE; const SKIP = new Set(["orders", "order_items", "order_reward_calculations", "payment_examples", "expected_results", "standalone_slide_test", "review_issues"]);
  const idOf = (v) => (typeof v !== "string" ? v : v === H.from ? H.storeId : v.replace(/LUNA/g, "HOST").replace(/^LU-/, "HS-").replace(/^L(d{4}-)/, "H$1").replace(/^TEST-L/, "TEST-H").replace(/^RES-/, "RES-H-"));
  for (const [k, ds] of Object.entries(SRC.datasets)) {
    if (SKIP.has(k) || !Array.isArray(ds.records)) continue;
    const add = ds.records.filter((r) => r.store_id === H.from).map((r) => { const o = {}; for (const [f, v] of Object.entries(r)) o[f] = /(^|_)ids?$/.test(f) ? (Array.isArray(v) ? v.map(idOf) : idOf(v)) : v; return o; });
    ds.records.push(...add);
  }
  const st = D("stores").find((x) => x.store_id === H.storeId); Object.assign(st, { store_code: H.code, store_name: H.name, business_type: "ホストクラブ（デモ）", service_bps: H.service_bps, receivables_enabled_demo: true });
  for (const p of D("people").filter((x) => x.store_id === H.storeId)) p.display_name = H.castNames[p.person_id] ?? H.staffNames[p.person_id] ?? p.display_name;
  for (const k of ["cast_monthly_targets", "payroll_reference_calculation"]) for (const r of D(k).filter((x) => x.store_id === H.storeId && H.castNames[x.person_id])) r.display_name = H.castNames[r.person_id];
  for (const r of D("pricing_rules").filter((x) => x.store_id === H.storeId)) Object.assign(r, { set_minutes: H.set.minutes, set_price_yen: H.set.regular, extension_minutes: H.set.extMinutes, extension_price_yen: H.set.ext, service_bps: H.service_bps });
  for (const r of D("nomination_ranks").filter((x) => x.store_id === H.storeId)) Object.assign(r, { main_charge_yen: H.nomination.hon, inhouse_charge_yen: H.nomination.jonai, accompanied_charge_yen: H.nomination.dohan });
  for (const r of D("compensation_plans").filter((x) => x.store_id === H.storeId)) Object.assign(r, { plan_name: H.plan.name, base_hourly_yen: H.plan.base, main_reward_yen: H.plan.hon, inhouse_reward_yen: H.plan.jonai, accompanied_reward_yen: H.plan.dohan });
  // ★2026-11-18 夜（相談役 ④）: 売上の目標（日・月・ヘッダ・固定来店）を grossScale 倍＝本指名の伝票で人ごとの段をまかなう。固定来店の指名はレオ（No.1）へ
  const gs = (v) => (typeof v === "number" ? Math.round((v * H.grossScale) / 1000) * 1000 : v);
  for (const r of D("daily_sales_targets").filter((x) => x.store_id === H.storeId)) r.target_gross_sales_yen = gs(r.target_gross_sales_yen);
  for (const r of D("monthly_sales_targets").filter((x) => x.store_id === H.storeId)) { r.stated_monthly_gross_yen = D("daily_sales_targets").filter((x) => x.store_id === H.storeId && x.is_open).reduce((a, x) => a + x.target_gross_sales_yen, 0); r.daily_target_sum_yen = r.stated_monthly_gross_yen; }
  { const B = D("baseline_day_header_targets"); for (let k = B.length - 1; k >= 0; k--) if (B[k].store_id === H.storeId) B.splice(k, 1); } // ヘッダだけの伝票（指名なし）は写さない＝その日の予算は生成する伝票（指名つき）に回る
  for (const r of D("customer_visit_targets").filter((x) => x.store_id === H.storeId)) { r.gross_amount_target_yen = gs(r.gross_amount_target_yen); if (r.nomination_person_id) r.nomination_person_id = "HOST-CAST-006"; }
  for (const r of D("customers").filter((x) => x.store_id === H.storeId && x.relationship_person_id)) r.relationship_person_id = "HOST-CAST-006";
  for (const r of D("products").filter((x) => x.store_id === H.storeId && x.display_category_name === "キャスト")) Object.assign(r, { back_mode: "by_nomination", back_main_yen: 200, back_inhouse_yen: 200, back_accompanied_yen: 200, back_free_yen: 200 });
}
// ★Y2b（相談役 11/17 夜）: 源泉のキャストを写して人数を足す（people・プランの割当・月の目標＝倍率）。他の表（代表伝票・予約・ランキングの参照）は写さない
for (const list of Object.values(EXTRA_CASTS)) for (const x of list) {
  const p0 = D("people").find((p) => p.person_id === x.from); if (!p0) throw new Error(`EXTRA_CASTS: 写し元が無い ${x.from}`);
  D("people").push({ ...p0, person_id: x.id, display_name: x.name });
  const a0 = D("person_plan_assignments").find((a) => a.person_id === x.from); if (a0) D("person_plan_assignments").push({ ...a0, assignment_id: `${x.id}-ASSIGN`, person_id: x.id });
  const sc = (v, r = 1) => (typeof v === "number" ? Math.round((v * x.scale) / r) * r : v);
  for (const m of D("cast_monthly_targets").filter((r) => r.person_id === x.from)) D("cast_monthly_targets").push({ ...m, person_id: x.id, display_name: x.name, hours_target: sc(m.hours_target), sales_target_yen: sc(m.sales_target_yen, 1000), main_count_target: sc(m.main_count_target), inhouse_count_target: sc(m.inhouse_count_target), accompanied_count_target: sc(m.accompanied_count_target), product_reward_target_yen: sc(m.product_reward_target_yen, 100), stated_bonus_yen: null, stated_total_yen: null });
}
const OUT_DIR = "docs/demo/payload";
fs.mkdirSync(OUT_DIR, { recursive: true });

// ── ID（固定・決定的）──
const ids = {};
const uid = (key) => {
  if (ids[key]) return ids[key];
  const h = createHash("sha1").update(`nox-demo-src:${key}`).digest("hex");
  const u = `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0")}${h.slice(18, 20)}-${h.slice(20, 32)}`;
  ids[key] = u; return u;
};
// 決定的な乱数（店コード＋連番）
function rng(seed) { let s = 0; for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

const STORES = D("stores").map((s) => ({ ...s, code: s.store_code.toLowerCase() }));
const pad = (n) => String(n).padStart(2, "0");
const closeHm24 = (openHm, closeMin) => { const o = Number(openHm.slice(0, 2)) * 60 + Number(openHm.slice(3, 5)); const c = closeMin % 1440 <= o ? (closeMin % 1440) + 1440 : closeMin % 1440; return `${pad(Math.floor(c / 60))}:${pad(c % 60)}`; }; // ★M-147
const hms = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}:00`;
const dayOf = (ymd) => Number(ymd.slice(8, 10));
const isodow = (ymd) => { const d = new Date(`${ymd}T00:00:00Z`).getUTCDay(); return d === 0 ? 7 : d; }; // 1 月 … 7 日（source の曜日）
const M = (d, t) => (t ? { $m: -1, d, t } : { $m: -1, d });
const TODAY = (t) => ({ $rel: 0, t });
const CLASS = { drink: "drink", champagne: "champ", bottle: "bottle", food: "food", other: "other" };
const SEAT_KIND = { normal: "卓", vip: "VIP", counter: "カウンター" };
const dowMaskOf = (iso) => iso.reduce((m, d) => m | (1 << (d - 1)), 0); // bit＝isodow−1（0 月…6 日）

const report = { stores: {}, ids: 0 };
// ── 行補完（NOT NULL 列）: created_at／updated_at＝行の日付（started_at／biz_date／date／at／punched_at／paid_at）か先月 1 日・boolean／数値／uuid／text の default を解釈 ──
const COLS = JSON.parse(fs.readFileSync("docs/demo/columns_20261002.json", "utf8")).columns;
function completeRows(table, rows, keyOf) {
  const cols = COLS[table]; if (!cols) throw new Error(`columns 未知: ${table}`);
  return rows.map((r, i) => {
    const o = { ...r };
    const dateLike = o.started_at ?? o.biz_date ?? o.date ?? o.at ?? o.punched_at ?? o.paid_at ?? o.reserved_at ?? o.opened_at ?? o.created_at ?? { $m: -1, d: 1, t: "12:00:00" };
    const ts = (v) => (v && typeof v === "object" && ("t" in v) ? v : v && typeof v === "object" ? { ...v, t: "12:00:00" } : v);
    for (const c of cols) {
      if (o[c.c] !== undefined) continue;
      if (c.n) { o[c.c] = null; continue; }
      const d = c.d ?? "";
      if (c.t === "uuid") o[c.c] = uid(`${table}:${keyOf ? keyOf(r, i) : i}:${c.c}`);
      else if (/timestamp/.test(c.t)) o[c.c] = ts(dateLike);
      else if (c.t === "date") o[c.c] = dateLike && typeof dateLike === "object" ? { ...dateLike, t: undefined } : dateLike;
      else if (c.t === "boolean") o[c.c] = /true/.test(d);
      else if (/int|numeric|double/.test(c.t)) o[c.c] = Number((d.match(/-?\d+(\.\d+)?/) ?? [0])[0]);
      else if (c.t === "jsonb") { const jm = d.match(/^'([\s\S]*)'::jsonb$/); let jv = null; if (jm) { try { jv = JSON.parse(jm[1]); } catch { jv = null; } } o[c.c] = jv ?? (d.startsWith("'[]'") ? [] : {}); } // ★0164: default の実値（{cash,card,emoney,qr}／{self,proxy,kiosk}）を写す
      else if (c.t === "text") { const m = d.match(/^'([^']*)'::text/); o[c.c] = m ? m[1] : ""; }
      else if (c.t === "ARRAY") o[c.c] = [];
      else o[c.c] = null;
      if (o[c.c] && typeof o[c.c] === "object" && "t" in o[c.c] && o[c.c].t === undefined) delete o[c.c].t;
    }
    return o;
  });
}
const staffUsers = {}; // person_id（代表スタッフ）→ users.id（店の staff ユーザー）

for (const st of STORES) {
  const code = st.code, S = st.store_id, rand = rng(code);
  const orgId = uid(`org:${code}`), storeId = uid(`store:${S}`);
  const users = { owner: uid(`user:${code}:owner`), manager: uid(`user:${code}:manager`), staff: uid(`user:${code}:staff`), cast: uid(`user:${code}:cast`), kiosk: uid(`auth:${code}:kiosk`) };
  const T = {}; const push = (t, row) => { (T[t] ??= []).push({ org_id: orgId, ...row }); return row; };
  const trialIds = new Set(); // ★便 N1014: 体験入店の出勤行（重複時に落とす側）
  const tax = { service_rate: st.service_bps / 100, ...billRoundOf(code) /* ★Y2d: 会計の丸め（業態で 1,000／100 円・切り上げ） */, business_tax_status: "taxable", price_display: "tax_excluded", tax_rounding: "floor" };
  const due = (lines) => groupDueFull(lines.map((l) => ({ line_total: l.line_total, kind: l.kind, tax_category: "taxable_10" })), tax);
  const dueRaw = (lines) => groupDueFull(lines.map((l) => ({ line_total: l.line_total, kind: l.kind, tax_category: "taxable_10" })), { ...tax, round_unit: 1, round_mode: "down" }); // ★Y2d: 源泉の期待値（丸め前の 1 円単位）との照合用

  // ── マスタ ──
  const rules = D("pricing_rules").filter((r) => r.store_id === S);
  const mainRule = rules.find((r) => r.seat_type !== "vip" && r.is_active) ?? rules[0];
  const ranks = (() => { const src0 = D("nomination_ranks").filter((r) => r.store_id === S).map((r) => (PROFILES[code]?.nominations && !(r.main_charge_yen > 0) ? { ...r, main_charge_yen: 3000, inhouse_charge_yen: 2000, accompanied_charge_yen: 3000 } : r));
    // ★348 追補2（便 N1014 B-1）: 指名 ON の店で源泉にランクが無い（MUSE＝指名なし）→ 既定ランク 1 本を注入（指名料 本 3,000／場内 2,000／同伴 3,000）＝addNom が指名を積める
    return src0.length === 0 && PROFILES[code]?.nominations ? [{ rank_id: `${code}-default`, store_id: S, rank_name: "default", main_charge_yen: 3000, inhouse_charge_yen: 2000, accompanied_charge_yen: 3000 }] : src0; })(); /* PF はこの行の後で定義＝PROFILES[code] を直接読む */ // ★348 追補2（便 N1014 B-1）: 指名 ON の店で源泉の指名料が 0 なら注入（本 3,000／場内 2,000／同伴 3,000）
  const defRank = ranks.find((r) => r.rank_name === "default") ?? ranks[0] ?? null;
  const cal = D("september_business_calendar").filter((r) => r.store_id === S);
  const closedDows = [1, 2, 3, 4, 5, 6, 7].filter((dw) => cal.filter((r) => isodow(r.business_date) === dw).every((r) => !r.is_open));
  const openDays = cal.filter((r) => r.is_open).map((r) => r.business_date).sort();
  const openHm = mainRule.start_minute >= 1140 ? hms(mainRule.start_minute).slice(0, 5) : "19:00";
  const openMinNum = Number(openHm.slice(0, 2)) * 60 + Number(openHm.slice(3, 5)); // ★便 ON-2: 開店時刻（分）＝CANON の時間帯別セット
  const closeMin = 1500; // 翌 01:00（30 時間制）
  // ★X-13-9（便 X-13a・2026-10-08）: 機能の公開＝会社の既定（store_id null）で「スタッフシフト」「締め解除フロー」を ON（flag_enabled は店舗行→org 行→false）
  const PF = PROFILES[code]; // ★X-13c: 店のプロファイル
  const RATE = PAY_RATE_DEMO[code] ?? null; // ★Y2b: 報酬率スライドの段（LUNA）
  const RATE_KEYS = RATE ? { reward_axis: "pay_rate", pay_rate_tiers: RATE.tiers, slide_streak_n: RATE.streak, assess_grace_months: 0 } : {};
  // ★Y2b 直し（2026-11-17 21:10 LUNA の reset が 'null value in column "pay_rate_tiers"' で失敗）: demo_org_reset の load は表の行の鍵をそろえて読む＝鍵が無い行は null が入る＝
  //   報酬率の店は体験入店のプランにも同じ鍵を持たせる（軸なし・段なし・連続 1・猶予 0＝列の既定と同じ値）。MUSE（CANON）の PLAN_0175_KEYS と同じ理由（便 ON-2）
  const RATE_NULL_KEYS = RATE ? { reward_axis: null, pay_rate_tiers: [], slide_streak_n: 1, assess_grace_months: 0 } : {};
  const CANON = canonOf(code); // ★便 P175-prep P-6: MUSE の CANON 型（RULES_0175_APPLIED=true でだけ非 null＝false は payload 不変）
  const OKURI_MODE = profileOkuriModeOf(code); // ★裁定414 追補（0177 後）: LILY 'store'／NOIR 'none' は OKURI_4WAY_APPLIED=true で書く（他 4 店は PROFILES の値）
  for (const key of ["staff_shift", "reopen_flow"]) push("feature_flags", { id: uid(`flag:${code}:${key}`), store_id: null, key, enabled: key === "reopen_flow" ? !!PF.reopen : true, updated_by: null }); // ★X-13c: 締め解除フローは店で差
  push("stores", {
    id: storeId, name: st.store_name, short: st.store_code, open_time: openHm,
    settings_json: { biz_type: ({ MUSE: "snack", LUNA: "cabaret", NOIR: "lounge", ACE: "cabaret", LILY: "girlsbar", NEST: "bar", HOST: "host" /* ★Y2c／★2026-11-18 夜（相談役 ④）: 0201o で業態 'host' */ })[st.store_code] /* ★2026-11-18（相談役 B）: 業態を店名に（profiles BIZ_TYPE_OF と同じ） */ /* ★便 N1014 B-4: 業態＝store_profiles §3c（MUSE キャバクラ・NOIR ラウンジ・NEST スナック） */, norm_axes: { days: PF.normAxes.includes("days"), dohan: PF.normAxes.includes("dohan"), sales: PF.normAxes.includes("sales"), shimei: PF.normAxes.includes("shimei") } /* ★便 N1014 live 修正: 採用軸（0171 set_store_norm_axes の形）＝P171 の D-3 が payload に落ちていなかった（live は null＝全 ON） */, biz_cutoff_hm: "06:00", setup_done: true, billing_mode: "table", duty_gate: false, /* ★0190（2026-10-30）: デモ 6 店は打刻ゲート OFF（キオスク端末が無い・06:05 の reset で ON に戻らないように payload に持たせる） */
      ...sysSettingsOf(code), ...(code === "host" ? hostStoreSettingsOf() : {}) /* ★2026-11-18 夜（相談役 ④）: 小計の基準に切り替えたときだけ鍵（今は空） */, pay_time_basis: PF.basis, shift_cast_confirm: PF.confirm, // ★X-13c: 報酬制度の ON/OFF・勤務時間の計算基準・キャスト確認＝プロファイル
      ar_enabled: PF.receivable !== "disabled", /* ★0201b ★1（2026-11-10 夜便）: 売掛の正本＝ar_enabled＝列（receivable_policy）と揃える（旧＝列だけ＝ACE／LUNA／NOIR はレジに売掛が出なかった） */
      slide_apply: "current", receipt_address: "東京都新宿区歌舞伎町 1-1-1（デモ）", receipt_tel: "03-0000-0000", receipt_footer: "飲食代", okuri_base_amount: PF.okuri, ...(CANON ? { sys_drink_count_back: false, sales_subtotal_mode: CANON.sales_subtotal_mode, pay_discount_rates: CANON.pay_discount_rates } : {}), /* ★便 ON-2: service_rate_by_seat は settings_json ではなく stores の列（0175 ★11・set_store_profile が書く先）へ */ /* ★便 P175-prep P-6: CANON 型の店設定（フラグ true でだけ） */ /* ★X-13c: 送り（0＝なし） */ ...(OKURI_MODE ? { okuri_mode: OKURI_MODE } : {}), /* ★裁定348: 送りの方式（0158）・★裁定414 追補: 4 方式＝ACE 定額／MUSE 実費／LILY 店負担／NOIR なし */ ...(PF.okuriTiers ? { okuri_flat_tiers: PF.okuriTiers } : {}), /* ★裁定414 追補（0180）: ACE の距離区分 3 段 */
      payslip_visibility: "detail", reservation_request: "on", drink_claim: "on", ranking: "on", shift_request_mode: PF.wishMode ?? "shift" /* ★裁定348: NEST＝休み希望のみ */,
      ...(code === "ace" ? { sys_staff_discount: 1, staff_discount_cap: 10000, sys_cast_register: 2, cast_register_device: "own_phone" /* ★裁定473（2026-11-10）: 操作端末＝自分のスマホからも（出勤中だけ＝裁定472） */ } : code === "lily" ? { sys_staff_discount: 0, sys_cast_register: 2 /* ★2026-11-18 夜（相談役 ①）: LILY＝会計まで・操作端末は店の端末だけ（既定）＝Agoora の再現（みく・PIN 5123）を種に */ } : {}), /* ★追補 2（裁定420／421 候補）: 0175 v2 の 3 段階（P175 前は読まれない） */
      ...(code === "ace" ? { pay_fee_rates: { card: 10, emoney: 0, other: 0 }, contract_ack: true, settlement_presets: [{ code: "late", name: "遅刻", amount: 2000, basis: "契約書の遅刻精算条項に基づく減額", target: "late" }, { code: "absent", name: "当欠", amount: 5000, basis: "契約書の当日欠勤精算条項に基づく減額", target: "absent" }] /* ★便 X13-H H-15 ④（裁定410） */ } : {}) /* ★便 X13-G W-18 ①: ACE はお客様へ加算＝カード 10%（Agoora 決定・加盟店契約の確認は記録済み扱い） */ },
    hon_fee: defRank?.main_charge_yen ?? 0, jonai_fee: defRank?.inhouse_charge_yen ?? 0, dohan_fee: defRank?.accompanied_charge_yen ?? 0, service_rate: CANON ? CANON.service_rate : tax.service_rate, service_rate_by_seat: CANON ? { VIP: CANON.service_rate_vip } : {}, card_tax_rate: 0, /* ★便 ON-2（CANON ②）: サ料 30・VIP 卓 35（列・キーは seats.kind＝0181 で check_open が凍結） */
    round_unit: tax.round_unit, round_mode: tax.round_mode, /* ★Y2d */ set_min: mainRule.set_minutes || 60, set_fee: CANON ? CANON.set.regular : mainRule.set_price_yen /* ★便 ON-2 live ①: 時間帯の外（06:00〜開店前）は〜22:00 の単価に落ちる（pricing_resolve_core は cutoff 06:00 を跨ぐ帯＝from<cut だけ +1440 のため 0〜1139 は決して一致しない→深夜帯は 0〜359） */, ...(EXT_PATTERNS[code] && EXT_PATTERNS[code].group === mainRule.display_group ? (() => { const d = EXT_PATTERNS[code].rows.find((x) => x.isDefault) ?? EXT_PATTERNS[code].rows[0]; return { ext_min: d.minutes, ext_fee: d.amount }; })() : { ext_min: mainRule.extension_minutes || 30, ext_fee: mainRule.extension_price_yen }), /* ★裁定454 の 1: 店の既定＝パターンの既定の行（ACE＝60／13,000） */
    time_mode: "manual", time_per: "person", business_tax_status: "taxable", price_display: "tax_excluded", invoice_status: "unregistered" /* ★便 X13-G W-18 ②: 6 店とも未登録（架空の T 番号が実在の事業者と一致するのを避ける・Agoora 決定） */, invoice_reg_no: null, tax_rounding: "floor", card_surcharge_rate: null,
    receivable_policy: PF.receivable, /* ★X-13c: 売掛＝プロファイル（旧＝receivables_enabled_demo） */ dohan_auto_hon: true, ext_shimei_enabled: false,
  });
  // ★便 SH-UI-c2 C2-14 ②: 伝票の延長単価＝開卓時に当たる延長パターン（EXT_PATTERNS の店＝既定の行・VIP 卓は VIP 延長・パターンの群でない料金群（週末）は元データの延長）＝「いま開卓したら」のレジの延長ボタンと一致
  const extOf = (rule, vip) => {
    const EPx = EXT_PATTERNS[code];
    const rows = EPx ? (EPx.group === rule.display_group ? EPx.rows : (EPx.extra?.[rule.display_group] ?? null)) : null; // ★裁定454: 群ごとの行（extra＝週末通常）
    if (rows) {
      const row = (vip && rows.find((x) => x.seatKind === "VIP" || /VIP/.test(x.name))) || rows.find((x) => x.isDefault) || rows[0];
      return { fee: row.amount, min: row.minutes };
    }
    return { fee: rule.extension_price_yen, min: rule.extension_minutes || 30 };
  };
  const memb = (role, user, extra = {}) => push("memberships", { id: uid(`memb:${code}:${role}`), user_id: user, store_id: storeId, role, is_active: true, can_register: role !== "cast", can_crm: role !== "cast", can_shift: role !== "cast", can_view_backs: role !== "cast", can_close: role !== "cast", can_reopen: role === "owner" || role === "manager", ...(code === "lily" ? { cast_can_close: false } : {}) /* ★2026-11-18 夜: LILY はキャストの行に cast_can_close＝全行の鍵をそろえる（reset の前の確かめ） */, ...extra });
  // memberships は org_id 列なし（demo_org_reset の例外）＝org_id を外す
  // ★M-125（2026-11-10）: ACE の代表キャスト（can_register・会計まで）に操作担当 PIN（staff_pin・デモ用 1234＝店長／スタッフと同じ＝PIN だけの解錠は候補から選ぶ）＝キオスクのレジのタイル → PIN → キャストの本人セッション
  // ★2026-11-18 夜（相談役 ①）: レジの許可があるキャスト全員に操作担当 PIN（staff_pin＝打刻の PIN（cast_pin）と同じ値）＝店の端末の「スタッフでログイン（PIN）」「名前を選んで入る」で入れる（kiosk_* は staff_pin だけで照合＝0201r で cast_pin も見るまでの種の手当て）
  const REG_CAST = ({ ace: "ひなの", lily: "みく" })[code];
  const MIG_0201R_APPLIED_DEMO = true; // ★2026-11-18 夜 2（相談役）: 0201r の後＝レジの許可のあるキャストは打刻の PIN（cast_pin）で店の端末に入れる＝種から staff_pin を外して、その道をデモで通す
  if (REG_CAST && !MIG_0201R_APPLIED_DEMO) push("staff_pin", { membership_id: uid(`memb:${code}:cast`), store_id: storeId, pin_hash: pinHashOf(REG_CAST, code) /* 代表キャスト（cast_pin と同じ PIN） */, fail_count: 0, locked_until: null, updated_at: { $rel: -1, t: "12:00:00" } });
  memb("owner", users.owner); memb("manager", users.manager); memb("staff", users.staff); memb("cast", users.cast, code === "ace" ? { can_register: true } : code === "lily" ? { can_register: true, cast_can_close: true } /* ★2026-11-18 夜（相談役 ①）: LILY の代表キャスト（みく）にレジと締めの許可 */ : {}); // ★M-125／裁定466（2026-11-10）: ACE（キャストのレジ使用＝会計まで）の代表キャストにレジの許可＝キオスクの本人セッションの cast と、スマホのレジ（出勤中だけ＝裁定472）の撮影
  const DEMO_ACE_ADMIN_USER_READY = false; // ★便 ON-2（2026-10-26）: demo-ace-admin の users 行は未作成（create-demo-orgs --apply＝Agoora）。無いまま membership を載せると reset が 'org mismatch' で落ちる（13:45 ACE 実測）＝作成後に true
  if (RULES_0175_APPLIED && code === "ace" && DEMO_ACE_ADMIN_USER_READY) { users.admin = uid(`user:${code}:admin`); memb("admin", users.admin); } // ★追補 3 R-8（裁定425 候補・0175 v2 ★28）: デモ ACE に管理者 1 人（demo-ace-admin）＝フラグ true のときだけ（false は role CHECK に admin が無く load が落ちる＝payload 不変）。users 行と auth ユーザー・seed.ts DEMO_ROLES／env DEMO_USERS の ace:admin は Agoora の create-demo-orgs --apply（フラグ true の便）
  T.memberships = T.memberships.map(({ org_id: _o, ...r }) => r);
  // ★便 P173（ex_plan M173-2・0174 ★6）: 規約の同意（6 店＝本番 org の開通ゲートは demo で常に true だが器を埋める）
  push("terms_acceptances", { id: uid(`terms:${code}`), terms_version: "0.9", accepted_at: { $rel: -30, t: "12:00:00" }, accepted_by: users.owner });
  // ★便 P173（ex_plan M173-2）: スタッフの契約と 7 日の打刻（MUSE・LUNA）＝雇用＝staff の membership（甲・源泉 0）／委託＝manager の membership（源泉 10.21）。biz_date R-7〜R-1・in 18:00／out 翌 02:00・source 'manual'
  { const SD = STAFF_DEMO[code];
    if (SD) {
      const rows = SD.monthly // ★便 X13-H H-12 ④: 月給の店長（雇用・時給 0＋月額）＋時給のスタッフ
        ? [{ m: uid(`memb:${code}:staff`), kind: "parttime", hourly: SD.parttime, tax: "甲", wh: 0, fixed: 0 }, { m: uid(`memb:${code}:manager`), kind: "employee", hourly: 0, tax: "甲", wh: 0, fixed: SD.monthly }]
        : [{ m: uid(`memb:${code}:staff`), kind: "employee", hourly: SD.employee, tax: "甲", wh: 0, fixed: 0 }, { m: uid(`memb:${code}:manager`), kind: "contractor", hourly: SD.contractor, tax: null, wh: 10.21, fixed: 0 }];
      for (const r of rows) {
        push("staff_contracts", { id: uid(`sc:${code}:${r.kind}`), membership_id: r.m, store_id: storeId, contract_kind: r.kind, hourly: r.hourly, fixed_allowance: r.fixed ?? 0, tax_class: r.tax, withholding_rate: r.wh, invoice: null, reg_no: null, valid_from: { $rel: -60 }, created_at: { $rel: -60, t: "12:00:00" }, updated_at: { $rel: -60, t: "12:00:00" } });
        for (let d = -7; d <= -1; d++) {
          push("staff_punches", { id: uid(`sp:${code}:${r.kind}:${d}:in`), membership_id: r.m, store_id: storeId, biz_date: { $rel: d }, kind: "in", punched_at: { $rel: d, t: "18:00:00" }, source: "manual", created_by: users.manager, created_at: { $rel: d, t: "18:00:00" } });
          push("staff_punches", { id: uid(`sp:${code}:${r.kind}:${d}:out`), membership_id: r.m, store_id: storeId, biz_date: { $rel: d }, kind: "out", punched_at: { $rel: d, t: "02:00:00" }, source: "manual", created_by: users.manager, created_at: { $rel: d, t: "02:00:00" } }); // ★便 GV-C（P174 live ⑥）: $rel は営業日・cutoff 前の時刻は翌暦日へ自動で繰り上がる＝d+1 だと 1 日余分（224 時間）
        }
        // ★夜便レーン 1（2026-11-11・相談役）: 今日出勤中のスタッフを 1 人（「スタッフで入る」の人＝出勤中だけのレジ・本人の勤怠を試せる）＝営業日の始まり（06:10）に in・out はなし
        if (r.m === uid(`memb:${code}:staff`)) push("staff_punches", { id: uid(`sp:${code}:${r.kind}:0:in`), membership_id: r.m, store_id: storeId, biz_date: { $rel: 0 }, kind: "in", punched_at: { $rel: 0, t: "06:10:00" }, source: "manual", created_by: users.manager, created_at: { $rel: 0, t: "06:10:00" } });
        // ★便 GV-C（P174 live ⑤・裁定355）: kiosk のスタッフ群で打刻できるよう PIN（cast_pin と同じデモ用ハッシュ）
        push("staff_pin", { membership_id: r.m, store_id: storeId, pin_hash: pinHashOf(r.m === uid(`memb:${code}:manager`) ? DEMO_MANAGER_NAME : DEMO_STAFF_NAME[st.store_code], code), fail_count: 0, locked_until: null, updated_at: { $rel: -1, t: "12:00:00" } });
      }
    } }
  // ★M-115（2026-11-06・便 F・相談役）: 「その日に選ぶ」の pick ルール 1 本（ヘアメ代 ¥500・全員・有効）＝出勤時の「今日の控除」のチェック群が /mine とキオスクに出る（0196 後・deductions は demo_org_reset が消す）
  push("deductions", { id: uid(`ded:${code}:hairmake`), store_id: storeId, name: "ヘアメ代", amount: 500, per: "day", is_active: true, kind: "agreed_cost", day_rule: "pick" });
  for (const r of ranks) push("cast_ranks", { id: uid(`rank:${r.rank_id}`), store_id: storeId, name: r.rank_name === "default" ? "標準" : r.rank_name, sort_order: ranks.indexOf(r) + 1, is_active: true });
  const cats = D("categories").filter((c) => c.store_id === S);
  for (const c of cats) push("product_categories", { id: uid(`cat:${c.category_id}`), store_id: storeId, name: c.display_name, sort_order: c.sort_order, is_active: true });
  const prods = D("products").filter((p) => p.store_id === S);
  const PRODUCT = {};
  prods.forEach((p, i) => {
    const unit4 = p.back_mode === "by_nomination" ? { hon: p.back_main_yen, jonai: p.back_inhouse_yen, dohan: p.back_accompanied_yen, free: p.back_free_yen } : null;
    const row = { id: uid(`prod:${p.product_id}`), store_id: storeId, type: CLASS[p.accounting_class] ?? "other", category: p.display_category_name, name: p.product_name, price: p.selling_price_yen,
      back_mode: p.back_mode === "percentage" ? "rate" : "unit4", back_value: p.back_mode === "percentage" ? p.back_rate_bps / 100 : (p.back_mode === "none" ? 0 : null),
      unit4_json: p.back_mode === "none" ? { hon: 0, jonai: 0, dohan: 0, free: 0 } : unit4, hon_pt: p.nomination_points_per_unit ?? 0, is_active: true, reorder_point: p.reorder_point ?? null,
      track_stock: p.accounting_class !== "drink", /* ★X-13-8／X-13b（0166）: グラス物（drink＝キャストドリンク・ソフト・サワー・ハイボール・生ビール・カクテル・ショット）は在庫を管理しない＝false。シャンパン・ボトル・フードは true */
      category_id: uid(`cat:${p.display_category_id}`), back_exempt_from_split: !!p.cast_drink_exclude_from_shared_sales && !(p.nomination_points_per_unit > 0), sort_order: i + 1, tax_category: "taxable_10" };
    if (row.back_mode === "rate") row.unit4_json = null; else row.back_value = null;
    Object.assign(row, profileBackOf(code, row, i)); // ★X-13c（X-13-15）: 全ドリンクに商品バック＝率％型 3 店（銘柄別 10〜30%）／4 段階型 3 店（本＞場内＞同伴＞フリー）・フードは店で付ける／付けない
    push("products", row);
    if (p.cost_yen != null) push("product_costs", { product_id: row.id, store_id: storeId, cost: p.cost_yen });
    PRODUCT[p.product_id] = { ...p, row };
  });
  const backOf = (pid, nom, qty) => { const p = PRODUCT[pid]; if (!p) return 0; if (p.back_mode === "percentage") return Math.floor(p.selling_price_yen * qty * (p.back_rate_bps / 10000)); if (p.back_mode === "none") return 0; const u = { main: p.back_main_yen, inhouse: p.back_inhouse_yen, accompanied: p.back_accompanied_yen, free: p.back_free_yen }; return (u[nom] ?? p.back_free_yen) * qty; };
  const tables = D("tables").filter((t) => t.store_id === S);
  if (CANON) push("seats", { id: uid(`seat:canon:${code}:vip`), store_id: storeId, name: "VIP", kind: "VIP", sort_order: 0, is_active: true }); // ★便 ON-2（CANON ②）: MUSE に VIP 卓 1（卓種別サ料 35% の器）
  tables.forEach((t, i) => push("seats", { id: uid(`seat:${t.table_id}`), store_id: storeId, name: t.display_name, kind: SEAT_KIND[t.seat_type] ?? "卓", sort_order: i + 1, is_active: t.is_active }));
  const seatByLabel = Object.fromEntries(tables.map((t) => [t.display_name, uid(`seat:${t.table_id}`)]));
  // 料金適用ルール（set／extension・曜日 dow_mask・時間帯は深夜跨ぎを切り捨て）
  const EXT_SNAP = []; // ★便 ON-1 live ③（2026-10-26）: 開いている伝票の ext_menu_snap（開卓時に凍結される延長メニュー）＝店の延長ルール全部・既定に印（本番の check_open と同じ形＝レジの「パターン名・▾」が出る）
  for (const r of rules) {
    const from = r.start_minute % 1440, to = r.end_minute_exclusive > 1440 || r.start_minute === 0 ? null : Math.min(r.end_minute_exclusive - 1, 1439);
    const win = to == null ? { p_from: null, p_to: null } : { p_from: from, p_to: to };
    const base = { store_id: storeId, seat_kind: r.seat_type === "vip" ? "VIP" : null, dow_mask: dowMaskOf(r.iso_weekdays), time_from_min: win.p_from, time_to_min: win.p_to, rank_id: null, priority: r.priority, is_active: r.is_active, tax_category: "taxable_10", category_id: null, billing_unit: "person" };
    if (CANON && r.set_minutes) { // ★便 ON-2（CANON ①）: セット単価が入店時刻の時間帯で変わる＝OPEN〜22:00 ¥6,000／22:00〜LAST ¥8,000（深夜 0:00〜開店前も 8,000）・pricing_resolve_core が started_at で解決
      push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:set`), ...base, time_from_min: openMinNum, time_to_min: 1319, fee_kind: "set", amount: CANON.set.regular, duration_min: r.set_minutes, name: `${r.display_group}（〜22:00）`, priority: 90 });
      push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:set:late`), ...base, time_from_min: 1320, time_to_min: 1439, fee_kind: "set", amount: CANON.set.vip, duration_min: r.set_minutes, name: `${r.display_group}（22:00〜）`, priority: 90 });
      push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:set:night`), ...base, time_from_min: 0, time_to_min: 359, fee_kind: "set", amount: CANON.set.vip, duration_min: r.set_minutes, name: `${r.display_group}（深夜）`, priority: 90 });
    } else if (r.set_minutes) push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:set`), ...base, fee_kind: "set", amount: r.set_price_yen, duration_min: r.set_minutes, name: `${r.display_group}` });
    else push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:set`), ...base, fee_kind: "set", amount: r.set_price_yen, duration_min: 60, name: `${r.display_group}` });
    const EP = EXT_PATTERNS[code]; // ★便 P174 T-7b（裁定385）: 延長パターンの店（ACE＝平日通常に 3 本・既定に印）
    const epRows = EP ? (EP.group === r.display_group ? EP.rows : (EP.extra?.[r.display_group] ?? null)) : null; // ★裁定454: 群ごとの行（ACE＝平日通常 2 本＋週末通常 1 本・VIP 延長は seat_kind VIP）
    if (epRows) for (const x of epRows) { push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:${x.key}`), ...base, ...(x.seatKind ? { seat_kind: x.seatKind } : {}), fee_kind: "extension", amount: x.amount, duration_min: x.minutes, name: x.name, is_default_ext: !!x.isDefault }); if (r.is_active) EXT_SNAP.push({ rule_id: uid(`rule:${r.pricing_rule_id}:${x.key}`), duration_min: x.minutes, amount: x.amount, label: x.name, is_default: !!x.isDefault, unit: "person", seat_kind: x.seatKind ?? null }); }
    else if (r.extension_price_yen) { push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:ext`), ...base, fee_kind: "extension", amount: r.extension_price_yen, duration_min: r.extension_minutes || 30, name: `${r.display_group} 延長` }); if (r.is_active) EXT_SNAP.push({ rule_id: uid(`rule:${r.pricing_rule_id}:ext`), duration_min: r.extension_minutes || 30, amount: r.extension_price_yen, label: `${r.display_group} 延長`, is_default: false, unit: "person" }); }
    if (r.vip_surcharge_yen) push("pricing_rules", { id: uid(`rule:${r.pricing_rule_id}:vip`), ...base, seat_kind: "VIP", fee_kind: "vip_charge", amount: r.vip_surcharge_yen, duration_min: null, name: "VIP 料金" }); // ★便 X13-G W-14 ④: 明細の語を「VIP 料金」に
  }
  for (const r of ranks) {
    push("pricing_rules", { id: uid(`rank:${r.rank_id}:hon`), store_id: storeId, fee_kind: "hon_shimei", seat_kind: null, dow_mask: null, time_from_min: null, time_to_min: null, rank_id: uid(`rank:${r.rank_id}`), amount: r.main_charge_yen, duration_min: null, priority: 100, is_active: true, name: `本指名（${r.rank_name === "default" ? "標準" : r.rank_name}）`, tax_category: "taxable_10", category_id: null, billing_unit: null });
    push("pricing_rules", { id: uid(`rank:${r.rank_id}:jonai`), store_id: storeId, fee_kind: "jonai_shimei", seat_kind: null, dow_mask: null, time_from_min: null, time_to_min: null, rank_id: uid(`rank:${r.rank_id}`), amount: r.inhouse_charge_yen, duration_min: null, priority: 100, is_active: true, name: `場内指名（${r.rank_name === "default" ? "標準" : r.rank_name}）`, tax_category: "taxable_10", category_id: null, billing_unit: null });
  }
  const SL = SLIDES[code] ?? {}; // ★裁定338（0168・便 P168）: 判定期間と段（profiles.mjs SLIDES＝ACE／NOIR 月次・LUNA 半月・他 daily）
  const plans = D("compensation_plans").filter((p) => p.store_id === S);
  // ★裁定347（0171・便 P171 Q-5）: プラン既定の目標 4 軸＝基本（源泉の 1 本目・新人）は低め・優遇（Premium／Senior／Slide）は高め・体験入店は空（null）。採用 OFF の軸は null
  const normDefaultsOf = (name) => { const hi = /Premium|Senior|Slide/.test(name); const on = (k) => PF.normAxes.includes(k); return {
    norm_days_target: on("days") ? (hi ? 16 : 12) : null, norm_dohan_target: on("dohan") ? (hi ? 6 : 4) : null,
    norm_sales_target: on("sales") ? (hi ? 800000 : 500000) : null, norm_shimei_target: on("shimei") ? (hi ? 30 : 20) : null }; };
  const slide = D("sales_slide_tiers").filter((t) => t.store_id === S && t.tier > 0).map((t) => ({ at: t.daily_sales_threshold_yen, wage: t.hourly_yen }));
  for (const p of plans) push("comp_plans", { id: uid(`plan:${p.plan_id}`), store_id: storeId, name: p.plan_name, base: p.base_hourly_yen, slide_apply: PF.slideApply ?? null, ...(code === "host" && HOST_COMMISSION_TIERS_ON ? { commission_tiers: hostCommissionTiersOf() } : {}), /* ★0202f */ ...RATE_KEYS, /* ★Y2b */ ...(CANON ? { reward_axis: "pay_rate", pay_rate_tiers: CANON.pay_rate_tiers, slide_streak_n: CANON.slide_streak_n, assess_grace_months: CANON.assess_grace_months, hon_back_rate: CANON.hon_back_rate, hon_back_mode: "rate" } : {}), /* ★便 P175-prep P-6: CANON 型（フラグ true でだけ・0175 v2 の列） */ /* ★便 P173（裁定395 追補1・0174） */ hon_back: p.main_reward_yen, jonai_back: p.inhouse_reward_yen, dohan_back: p.accompanied_reward_yen,
    sales_slide: SL.sales ?? (p.sales_slide ? slide : []), point_slide: SL.points ?? [], is_active: true, hon_back_mode: "per_count", hon_back_rate: null, jonai_back_mode: "per_count", jonai_back_rate: null, dohan_back_mode: "per_count", dohan_back_rate: null, product_back_mode: PF.sys.sales_rate ? "plan_rate" : "product_rule", product_back_rate: PF.sys.sales_rate ? 10 : null, /* ★裁定348: MUSE 売上歩合＝商品売上の 10% */ product_back_fixed: null, product_back_fixed_hon: null, product_back_fixed_jonai: null, product_back_fixed_free: null, slide_period: SL.period ?? "daily", slide_basis: SL.basis ?? "sales", slide_rank_ids: ranks.filter((r) => (SL.ranks ?? []).includes(r.rank_name)).map((r) => uid(`rank:${r.rank_id}`)), ...normDefaultsOf(p.plan_name) /* ★裁定347（0171）: プラン既定の目標 */, ...(CANON ? { hon_back_mode: "rate", hon_back_rate: CANON.hon_back_rate, jonai_back: CANON.jonai_back, dohan_back_mode: "per_count" } : {}) /* ★便 ON-2: CANON の本指名 率 10%・場内 500 は末尾で上書き（前の spread が per_count で潰していた） */ }); // ★0168（裁定338・便 P168）: 判定期間
  // ★X-13-21（便 X-13d-1）: 1 本だけの店に 2〜3 本目（EXTRA_PLANS）＝キャストは [源泉のプラン, 追加…] を順番に割り振る（overrides は従来どおり {}）
  const extraPlans = (EXTRA_PLANS[code] ?? []).map((x) => ({ ...x, id: uid(`plan:x:${code}:${x.key}`) }));
  const PLAN_0175_KEYS = CANON ? { reward_axis: null, pay_rate_tiers: [], slide_streak_n: 1, assess_grace_months: 0, hon_back_rate: null } : {}; // ★便 ON-2: CANON 店は comp_plans の全行でキー集合を揃える（主プランが pay_rate_tiers を持つと、無い行は null で NOT NULL に落ちる＝13:45 MUSE reset 失敗）
  for (const x of extraPlans) push("comp_plans", { id: x.id, store_id: storeId, name: x.name, base: x.base, slide_apply: PF.slideApply ?? null, ...(code === "host" && HOST_COMMISSION_TIERS_ON ? { commission_tiers: hostCommissionTiersOf() } : {}), /* ★0202f: VESPER 新人も同じ表 */ ...PLAN_0175_KEYS, ...RATE_KEYS, /* ★Y2b */ /* ★便 P173 */ hon_back: x.hon, jonai_back: x.jonai, dohan_back: x.dohan,
    sales_slide: SL.sales ?? [], point_slide: SL.points ?? [], is_active: true, hon_back_mode: "per_count", hon_back_rate: null, jonai_back_mode: "per_count", jonai_back_rate: null, dohan_back_mode: "per_count", dohan_back_rate: null, product_back_mode: PF.sys.sales_rate ? "plan_rate" : "product_rule", product_back_rate: PF.sys.sales_rate ? 10 : null, product_back_fixed: null, product_back_fixed_hon: null, product_back_fixed_jonai: null, product_back_fixed_free: null, slide_period: SL.period ?? "daily", slide_basis: SL.basis ?? "sales", slide_rank_ids: ranks.filter((r) => (SL.ranks ?? []).includes(r.rank_name)).map((r) => uid(`rank:${r.rank_id}`)), ...normDefaultsOf(x.name) /* ★裁定347（0171）: 優遇プランは高め */ }); // ★裁定338: 追加プランにも同じ段 // ★0168（裁定338・便 P168）: 判定期間
  // ★裁定348 追補1（便 DM-1 D-2b）: 体験入店＝スライド・バックなし（product_back は plan_fixed 0）・基本時給は店ごと（TRIAL.base）・slide_period は daily 固定
  const TR = TRIAL[code]; const trialPlanId = uid(`plan:trial:${code}`);
  // ★裁定490 (a)（12 点の 1・10・2026-11-16）: 体入の間は店の既定のプランを持つ＝体入のキャストの cast_plan（3 行）は店の既定のプラン（下の W-18 ④ と同じ＝体験入店以外の最初のプラン）。体験入店プランの行は残す（割り当て 0）
  const trialHoldPlanId = plans.length ? uid(`plan:${plans[0].plan_id}`) : (extraPlans[0]?.id ?? trialPlanId);
  push("comp_plans", { id: trialPlanId, store_id: storeId, name: "体験入店", base: TR.base, slide_apply: null, ...(code === "host" && HOST_COMMISSION_TIERS_ON ? { commission_tiers: hostCommissionTiersOf() } : {}), /* ★0202f（相談役 11/22 2:35 の答え 2）: 体験入店にも同じ表 */ ...PLAN_0175_KEYS, ...RATE_NULL_KEYS, /* ★Y2b 直し */ /* ★便 ON-2: CANON 店はキー集合を揃える */ /* ★便 P173: 体験入店はスライドなし＝店設定 */ hon_back: 0, jonai_back: 0, dohan_back: 0,
    sales_slide: [], point_slide: [], is_active: true, hon_back_mode: "per_count", hon_back_rate: null, jonai_back_mode: "per_count", jonai_back_rate: null, dohan_back_mode: "per_count", dohan_back_rate: null, product_back_mode: "plan_fixed", product_back_rate: null, product_back_fixed: 0, product_back_fixed_hon: null, product_back_fixed_jonai: null, product_back_fixed_free: null, slide_period: "daily", slide_basis: "sales", slide_rank_ids: [] });
  let castSeq = 0;
  const people = D("people").filter((p) => p.store_id === S);
  const castsSrc = people.filter((p) => p.system_role_candidate === "cast" || p.system_role_candidate === "needs_confirmation");
  { const repStaff = people.find((p) => p.system_role_candidate === "staff" && p.display_name === ({ MUSE: "田中", LUNA: "山本", NOIR: "鈴木", ACE: "小林", LILY: "松本", NEST: "中村", HOST: "加藤" })[st.store_code]) ?? people.find((p) => p.system_role_candidate === "staff"); if (repStaff) staffUsers[repStaff.person_id] = users.staff; }
  const repCast = castsSrc.find((c) => c.display_name === ({ MUSE: "さおり", LUNA: "みさき", NOIR: "あべ", ACE: "ひなの", LILY: "みく", NEST: "ケン", HOST: "レオ" })[st.store_code]) ?? castsSrc[0];
  const CAST = {};
  let castIdx = 0; // ★裁定337（便 X-13d-2b）: 3 方式が混ざる（idx%4＝1→'off_only'・2→'shift'（明示）・他→null＝店の既定）
  for (const c of castsSrc) {
    const id = uid(`cast:${c.person_id}`);
    const srm = (c === repCast && code === "nest") ? "off_only" : castIdx % 4 === 1 ? "off_only" : castIdx % 4 === 2 ? "shift" : null; castIdx++; // ★裁定337（P168: NEST の代表キャストは off_only＝デモの cast ログインで反転を見せる）
    push("casts", { id, store_id: storeId, user_id: c === repCast ? users.cast : null, name: c.display_name, kind: c.display_name === TR.cast ? "体入" : c.business_role, /* ★便 P173（GV-57・裁定396）: 体験入店のキャストは在籍区分「体入」（NEST のレンは期限切れ＝体入のまま＝本採用は操作で） */ employment: PF.employment ?? "委託", /* ★裁定348: LILY＝雇用 */ is_active: true, joined_on: c.joined_on ? M(dayOf(c.joined_on)) : (c.display_name === TR.cast ? null : { $m: -(2 + (castIdx % 9)), d: 1 + ((castIdx * 7) % 27) }) /* ★便 X13-H H-11 ④: 体入以外は本入店日あり（「—」は体入中だけ） */, left_on: null, rank_id: c.rank_id ? uid(`rank:${c.rank_id}`) : (defRank ? uid(`rank:${defRank.rank_id}`) : null), shift_request_mode: srm });
    const pa = D("person_plan_assignments").filter((a) => a.person_id === c.person_id && !a.valid_to).pop() ?? D("person_plan_assignments").find((a) => a.person_id === c.person_id);
    const srcPlanId = uid(`plan:${pa?.plan_id ?? c.plan_id ?? plans[0].plan_id}`);
    const slot = extraPlans.length ? castSeq++ % (extraPlans.length + 1) : 0; // ★X-13-21: 0＝源泉のプラン・1〜＝追加プラン
    const named = extraPlans.find((x) => (x.casts ?? []).includes(c.display_name)); // ★2026-11-18（相談役 F）: 名前で割り当てる追加プラン（ホストの新人）
    const planId = named ? named.id : extraPlans.some((x) => x.casts) ? srcPlanId : slot === 0 ? srcPlanId : extraPlans[slot - 1].id;
    if (c.display_name === TR.cast) { // ★裁定348 追補1: 体験入店＋期限付き保証時給（set_cast_guarantee の 3 行形・R からの相対日）
      // ★便 PR-1 R-3（裁定416）: guaFromMonthStart＝保証の開始を当月 1 日（$m:0 d:1）・終了を R+guaToRel（既定＝従来の TR.from／TR.to）。前の行の終了＝前月末（$m:-1 d:31＝末日に畳む）
      const gFrom = TR.guaFromMonthStart ? { $m: 0, d: 1 } : { $rel: TR.from };
      const gTo = TR.guaToRel !== undefined ? { $rel: TR.guaToRel } : { $rel: TR.to };
      const prevTo = TR.guaFromMonthStart ? { $m: -1, d: 31 } : { $rel: TR.from - 1 };
      const backFrom = TR.guaToRel !== undefined ? { $rel: TR.guaToRel + 1 } : { $rel: TR.to + 1 };
      push("cast_plan", { id: uid(`castplan:${c.person_id}`), cast_id: id, store_id: storeId, plan_id: trialHoldPlanId, overrides_json: {}, valid_from: { $rel: -400 }, valid_to: prevTo });
      push("cast_plan", { id: uid(`castplan:${c.person_id}:gua`), cast_id: id, store_id: storeId, plan_id: trialHoldPlanId, overrides_json: { base: TR.gua, guarantee: true }, valid_from: gFrom, valid_to: gTo });
      push("cast_plan", { id: uid(`castplan:${c.person_id}:back`), cast_id: id, store_id: storeId, plan_id: trialHoldPlanId, overrides_json: {}, valid_from: backFrom, valid_to: null });
      // ★348 追補2（便 N1014 B-3）: 10 月の出勤＝保証期間内 2 日（NEST は期限切れ前 2 日）＋期間外 1 日（基本時給の行が並ぶ）。過去日は in/out 両方・R 当日は in のみ（当日は on_duty と同じ扱い）
      for (const d of (TR.from < 0 ? [TR.from, TR.from + 1, TR.to + 1] : [TR.from - 1, TR.from, TR.from + 1]).filter((x) => x <= 0)) {
        const inT = "20:00:00", outT = "26:00:00";
        trialIds.add(uid(`shift:trial:${c.person_id}:${d}`)); trialIds.add(uid(`att:trial:${c.person_id}:${d}`)); trialIds.add(uid(`punch:trial:${c.person_id}:${d}:in`)); trialIds.add(uid(`punch:trial:${c.person_id}:${d}:out`));
        push("shifts", { id: uid(`shift:trial:${c.person_id}:${d}`), store_id: storeId, cast_id: id, date: { $rel: d }, start_hm: "20:00", end_hm: "26:00", status: "confirmed", wish_id: null, created_by: users.manager, created_at: { $rel: d - 1, t: "12:00:00" }, updated_at: { $rel: d - 1, t: "12:00:00" }, source: "manual", period_id: null, override_reason: null });
        push("attendance", { id: uid(`att:trial:${c.person_id}:${d}`), store_id: storeId, cast_id: id, date: { $rel: d }, status: "shukkin", eta: null, reason: null, source: "self", created_at: { $rel: d, t: inT }, updated_at: { $rel: d, t: inT } });
        push("punches", { id: uid(`punch:trial:${c.person_id}:${d}:in`), store_id: storeId, cast_id: id, punched_at: { $rel: d, t: inT }, type: "in", lat: null, lng: null, ip: null, within_geofence: null, source: "self", note: null, created_at: { $rel: d, t: inT }, okuri: null });
        if (d < 0) push("punches", { id: uid(`punch:trial:${c.person_id}:${d}:out`), store_id: storeId, cast_id: id, punched_at: { $rel: d, t: "02:00:00" }, type: "out" /* ★便 N1014 修正: $rel は営業日＝02:00 は同じ営業日の翌暦日に載る（d+1 だと 1 日遅れ＝退勤なしになる） */, lat: null, lng: null, ip: null, within_geofence: null, source: "self", note: null, created_at: { $rel: d + 1, t: "02:00:00" }, okuri: null });
      }
    } else push("cast_plan", { id: uid(`castplan:${c.person_id}`), cast_id: id, store_id: storeId, plan_id: planId, overrides_json: {}, valid_from: { $rel: -400 }, valid_to: null });
    push("cast_tax_profiles", { cast_id: id, store_id: storeId, mode: PF.employment ?? "委託", invoice: "免税", reg_no: null }); // ★裁定348: 雇用は源泉 0（pay.ts withholdingOf）
    CAST[c.person_id] = { ...c, id };
  }
  const castIds = castsSrc.map((c) => c.person_id);
  const custs = D("customers").filter((c) => c.store_id === S);
  for (const c of custs) push("customers", { id: uid(`cust:${c.customer_id}`), store_id: storeId, name: c.display_name, cast_id: c.relationship_person_id && CAST[c.relationship_person_id] ? CAST[c.relationship_person_id].id : null, grade: c.customer_label === "VIP" ? "vip" : null, memo: c.notes ?? null, is_active: true });
  const custId = (cid) => (cid ? uid(`cust:${cid}`) : null);
  // 営業時間（曜日）: closedDows は isodow → NOX dow（0 日…6 土）
  for (let dow = 0; dow <= 6; dow++) { const iso = dow === 0 ? 7 : dow; const closed = closedDows.includes(iso); push("store_business_hours", { id: uid(`bh:${code}:${dow}`), store_id: storeId, dow, is_closed: closed, open_hm: closed ? null : openHm, close_hm: closed ? null : closeHm24(openHm, closeMin) }); } // ★M-147（2026-11-10）: 日をまたぐ終了は 24 時超（25:00）＝RPC の規約（旧＝hms の % 24 で 01:00 になり 1 日・週の合計が 0 時間）
  const monthly = D("monthly_sales_targets").find((m) => m.store_id === S);
  push("store_sales_targets", { id: uid(`sst:${code}:prev`), store_id: storeId, period: { $m: -1, d: 1, fmt: "ym" }, sales_target: MONTH_GROSS_TARGET[code] ?? monthly.stated_monthly_gross_yen /* ★2026-11-18（相談役 B）: 丸めた後の実績に合わせた目標 */ });
  push("store_sales_targets", { id: uid(`sst:${code}:cur`), store_id: storeId, period: { $m: 0, d: 1, fmt: "ym" }, sales_target: MONTH_GROSS_TARGET[code] ?? monthly.stated_monthly_gross_yen /* ★2026-11-18（相談役 B）: 丸めた後の実績に合わせた目標 */ });
  const cmt = D("cast_monthly_targets").filter((r) => r.store_id === S).map((r, i) => (PF.nominations && !(r.main_count_target > 0) ? { ...r, main_count_target: 6 - (i % 3), inhouse_count_target: 3, accompanied_count_target: 2 } : r)); // ★348 追補2（B-1）: 指名 ON の店で源泉の指名回数が 0 なら注入（本 4〜6／場内 3／同伴 2＝pt 約 20〜25）
  // ★2026-11-18 夜（相談役 ④）: ホスト＝人ごとの本指名・同伴・場内・ドリンク（ヘルプ）の数を HOST_PLAN で置く（売上は後で本指名の伝票を人ごとの目標へ割り振る）
  if (code === "host") for (const r of cmt) { const hp = HOST_PLAN.casts[CAST[r.person_id]?.display_name]; if (!hp) continue; Object.assign(r, { main_count_target: hp.hon ?? 0, accompanied_count_target: hp.dohan ?? 0, inhouse_count_target: hp.jonai ?? 0, cast_drink_count_target: hp.drinks, shot_count_target: 0, champagne_count_target: 0 }); }
  // ★2026-11-18 夜（相談役 ④）: ホストの売上歩合の段＝自由設計のバック 6 行（基本＋5 つの加算・HOST_COMMISSION_BASIS で請求額の基準／小計の基準を切り替え）
  if (code === "host" && !HOST_COMMISSION_TIERS_ON) for (const d of hostCommissionDefsOf()) push("custom_back_defs", { id: uid(`cbd:${code}:${d.key}`), store_id: storeId, name: d.name, basis: d.basis, value: d.value, cond_json: d.cond, is_active: true, created_at: { $m: -1, d: 1, t: "12:00:00" }, updated_at: { $m: -1, d: 1, t: "12:00:00" } });
  // ★X-13c: キャスト別ノルマ目標（cast_norms・当月）＝ノルマを使う店だけ（日数＝hours÷6・同伴・売上・指名＝本＋場内）
  // ★348 追補2（便 N1014 B-2）: LILY＝先月（9 月）の cast_norms を 2 名（代表＝売上目標 300,000＝達成→達成ボーナス行／体験入店＝9,000,000＝未達）
  if (PF.dailyPay) for (const c of castsSrc.filter((x) => x === repCast || x.display_name === TR.cast)) push("cast_norms", { id: uid(`norm:${c.person_id}:prev`), store_id: storeId, cast_id: CAST[c.person_id].id, period: { $m: -1, d: 1, fmt: "ym" }, days_target: 0, dohan_target: 0, sales_target: c === repCast ? 300000 : 9000000, shimei_target: 0 });
  // ★裁定347（0171・便 P171 Q-5）: キャスト別の目標（上書き）は各店 1 名（代表キャスト）だけ＝他はプラン既定を継承（cast_norms／cast_quotas とも）
  if (PF.sys.norms) for (const r of cmt) if (CAST[r.person_id] && r.person_id === repCast.person_id) push("cast_norms", { id: uid(`norm:${r.person_id}:cur`), store_id: storeId, cast_id: CAST[r.person_id].id, period: { $m: 0, d: 1, fmt: "ym" }, days_target: PF.normAxes.includes("days") ? Math.max(1, Math.round((r.hours_target ?? 0) / 6)) : 0, dohan_target: PF.normAxes.includes("dohan") ? (r.accompanied_count_target || 0) : 0, sales_target: PF.normAxes.includes("sales") ? (r.sales_target_yen || 0) : 0, shimei_target: PF.normAxes.includes("shimei") ? (r.main_count_target || 0) + (r.inhouse_count_target || 0) : 0 }); // ★裁定348: 採用軸だけ（他は 0＝目標なし）
  // ★X-13c: 達成ボーナス（1 段・金額）＝達成ボーナスを使う店の全プラン（目標＝cast_norms.sales_target・無ければ不適用）
  for (const x of extraPlans) if (x.guaranteeMin) push("comp_plan_components", { id: uid(`comp:x:${code}:${x.key}:guarantee`), store_id: storeId, plan_id: x.id, kind: "guarantee_min", mode: "amount", amount: x.guaranteeMin, rate: null, params: {}, priority: 100, is_active: true }); // ★2026-11-18（相談役 F）: 最低保証（月の総支給の床）
  if (PF.sys.bonus) for (const x of extraPlans) push("comp_plan_components", { id: uid(`comp:x:${code}:${x.key}:bonus`), store_id: storeId, plan_id: x.id, kind: "achievement_bonus", mode: "amount", amount: BONUS_TIERS[0].amount, rate: null, params: { thresholds: BONUS_TIERS.map((t) => ({ ...t })) } /* ★便 P173 T-2 */, priority: 100, is_active: true }); // ★X-13-21: 追加プランにも達成ボーナス
  if (PF.sys.bonus) for (const p of plans) push("comp_plan_components", { id: uid(`comp:${p.plan_id}:bonus`), store_id: storeId, plan_id: uid(`plan:${p.plan_id}`), kind: "achievement_bonus", mode: "amount", amount: BONUS_TIERS[0].amount, rate: null, params: { thresholds: BONUS_TIERS.map((t) => ({ ...t })) } /* ★便 P173 T-2 */, priority: 100, is_active: true });
  for (const r of cmt) if (CAST[r.person_id] && r.person_id === repCast.person_id) for (const [k, m] of [["prev", -1], ["cur", 0]]) push("cast_quotas", { id: uid(`quota:${r.person_id}:${k}`), store_id: storeId, cast_id: CAST[r.person_id].id, month: { $m: m, d: 1 }, hon: PF.normAxes.includes("shimei") ? (r.main_count_target || null) : null, jonai: PF.normAxes.includes("shimei") ? (r.inhouse_count_target || null) : null, dohan: PF.normAxes.includes("dohan") ? (r.accompanied_count_target || null) : null, sales: PF.normAxes.includes("sales") ? (r.sales_target_yen || null) : null }); // ★裁定348: 採用軸だけ（/mine のカードは目標のある軸だけ出る）
  // ★裁定348（便 DM-1）: 日払い＝LILY（雇用・源泉 0）の 2 名（代表＋体験入店）に先月 10 日・20 日の 2 件＝先月分の確定（finalize hook）で「日払い済み」として天引き
  if (PF.dailyPay) for (const c of castsSrc.filter((x) => x === repCast || x.display_name === TR.cast)) for (const d of [10, 20]) push("daily_pays", { id: uid(`dp:${code}:${c.person_id}:${d}`), store_id: storeId, cast_id: CAST[c.person_id].id, biz_date: { $m: -1, d }, gross: 15000, withholding: 0, withholding_category: PF.employment ?? "委託", net: 15000, kind: "advance" /* ★0188（裁定434 ④）: 月次の店の日払いは前払だけ（settlement は daily の店だけ＝RPC も拒否） */, paid_by: users.manager, idem_key: uid(`dpk:${code}:${c.person_id}:${d}`), created_at: { $m: -1, d, t: "23:30:00" } });
  // ★裁定354（便 N1014 B-5）: デモのキャスト全員に PIN 1234（bcrypt 固定＝live crypt('1234', gen_salt('bf'))・/kiosk で押せる）。本番 org には無関係（gen-demo はデモ専用）
  for (const c of castsSrc) if (CAST[c.person_id]) push("cast_pin", { cast_id: CAST[c.person_id].id, store_id: storeId, pin_hash: pinHashOf(c.display_name, code), fail_count: 0, locked_until: null, updated_at: { $rel: -1, t: "12:00:00" } });
  push("kiosk_devices", { id: uid(`kiosk:${code}`), store_id: storeId, auth_user_id: users.kiosk, label: `${st.store_name} 打刻端末`, is_active: true, purpose: "punch" });
  // ★X-13-26（便 X-13d-2a）: 前借り＝代表キャストに 1 件・先月の中旬（$m:-1 d:15）＝先月分の確定（finalize hook）で天引き済み・当月に繰越なし（規則 A＝発行日の期で天引き）
  if (ADVANCES[code] > 0) push("advances", { id: uid(`adv:${code}:rep`), store_id: storeId, cast_id: CAST[repCast.person_id].id, amount: ADVANCES[code], deducted_amount: 0, status: "open", deduct_period: null,
    advanced_on: { $m: -1, d: 15 }, note: "デモ: 先月中旬の前借り", created_by: users.owner, created_at: { $m: -1, d: 15, t: "20:00:00" }, updated_at: { $m: -1, d: 15, t: "20:00:00" }, cancelled_by: null, cancelled_at: null, idem_key: null });
  push("notices", { id: uid(`notice:${code}`), store_id: storeId, ...(MIG_0200_APPLIED && code === "ace" ? { cast_ids: null, staff_ids: null } : {}) /* ★2026-11-18（相談役 B）: ACE は宛先つきのお知らせと同じ表＝全行の鍵をそろえる（reset の前の確かめ・値は今までと同じ null） */, title: "デモ環境へようこそ", body: `${st.store_name} のデモです。入力内容は毎日 06:05 に初期状態へ戻ります。`, audience: "all", pinned: true, until: null, created_by: users.owner, created_at: { $rel: -7, t: "12:00:00" } });
  // ★M-129（裁定470・0200 の後）: 個別送信のお知らせ 1 件＝ACE の代表キャストとスタッフだけ（作成時点で固定＝他の人の /mine には出ない）
  if (MIG_0200_APPLIED && code === "ace") push("notices", { id: uid(`notice:${code}:targets`), store_id: storeId, title: "個別のお知らせ（デモ）", body: "宛先を選んで送ったお知らせです。選ばれた人のマイページにだけ出ます。", audience: "targets", cast_ids: [CAST[repCast.person_id].id], staff_ids: [uid(`memb:${code}:staff`)], pinned: false, until: null, created_by: users.owner, created_at: { $rel: -2, t: "15:00:00" } });
  // ★M-130（裁定471・0200 の後）: スタッフ給与の支払い済み 1 か月分＝ACE の先月（確定額 2 行＋支払い記録 1 行＝月報の経費一覧に「給与（スタッフ）」）
  if (MIG_0200_APPLIED && code === "ace") {
    const pr = { $m: -1, d: 1, fmt: "ym" };
    const lab = [{ m: uid(`memb:${code}:manager`), amount: 300000 }, { m: uid(`memb:${code}:staff`), amount: 180000 }];
    for (const l of lab) push("staff_labor_confirmed", { membership_id: l.m, store_id: storeId, period: pr, pay_kind: "monthly", hourly: 0, minutes: 0, time_pay: 0, fixed: 0, monthly: l.amount, daily: 0, days: 0, amount: l.amount, deductions: [], calc_version: "demo", confirmed_by: users.owner, confirmed_at: { $m: 0, d: 1, t: "12:00:00" }, allowances: [] });
    push("staff_labor_payments", { store_id: storeId, period: pr, paid_on: { $m: 0, d: 1 }, method: "transfer", amount: lab.reduce((a, l) => a + l.amount, 0), headcount: lab.length, note: null, idem_key: uid(`slp:${code}`), paid_by: users.owner, paid_at: { $m: 0, d: 1, t: "13:00:00" } });
  }
  // キープ・売掛（開始残高）
  for (const b of D("bottle_keep_snapshots").filter((b) => b.store_id === S)) push("bottle_keeps", { id: uid(`keep:${b.bottle_keep_id}`), store_id: storeId, customer_id: custId(b.customer_id), product_id: uid(`prod:${b.product_id}`), opened_at: { $rel: -Math.max(1, Math.round((Date.parse("2026-10-01") - Date.parse(b.opened_on)) / 86400000)), t: "22:00:00" }, status: "active", remaining_pct: b.remaining_percent_estimate, bottle_name: PRODUCT[b.product_id]?.product_name ?? null, last_used_at: b.last_used_on ? { $rel: -Math.max(1, Math.round((Date.parse("2026-10-01") - Date.parse(b.last_used_on)) / 86400000)), t: "22:30:00" } : null, note: null });
  const arOpen = D("receivable_opening_snapshots").filter((r) => r.store_id === S);
  // ── 代表伝票 6 件（固定）＋ 48 ヘッダ ──
  const orders = D("orders").filter((o) => o.store_id === S);
  const items = D("order_items");
  const payEx = D("payment_examples");
  const exp = D("expected_results");
  const checksByDay = {}; // 'd' → [check ids]（日次集計用）
  let seq = 0;
  function emitCheck({ key, seatId, people, nomType, customerId, dayNum, startMin, lines, noms, payments, status = "closed", openToday = false, backsByCast = {}, rule = null, vip = false, setFee = null, setRuleName = null, setRuleId = null }) { /* ★M-137（2026-11-10）: 開いている伝票はヘッダのセット（set_fee・適用ルール名・ルール ID）を明細のセット行と同じ出どころに＝食い違い（明細 ¥8,000・ヘッダ ¥7,000）をなくす */ /* ★C2-14 ②: rule／vip＝延長単価の決定 */
    const id = uid(`check:${key}`); seq++;
    const total = due(lines);
    // ★Y2d: 丸め（切り上げ）で請求が源泉の入金より増えた分は最後の入金（売掛以外）に足す＝入金の和＝請求（丸めが 1 円のときは差 0＝不変）
    if (status === "closed" && Array.isArray(payments) && payments.length) { const gap = total - payments.reduce((a, p) => a + p.amount, 0); if (gap !== 0) { const k = [...payments.keys()].reverse().find((i) => payments[i].method !== "ar") ?? payments.length - 1; payments = payments.map((p, i) => (i === k ? { ...p, amount: p.amount + gap } : p)); } }
    const t0 = hms(startMin); const closeMin2 = startMin + 60 + Math.floor(rand() * 90);
    const started_at = openToday ? TODAY(t0) : M(dayNum, t0);
    const closed_at = status === "closed" ? (openToday ? TODAY(hms(closeMin2)) : M(dayNum, hms(closeMin2))) : null;
    push("checks", { id, store_id: storeId, seat_id: seatId, status, started_at, people, nom_type: nomType, customer_id: customerId, merged_into: null, total, service_rate: tax.service_rate, round_unit: tax.round_unit, round_mode: tax.round_mode, /* ★Y2d */
      close_idem_key: status === "closed" ? uid(`idem:${key}`) : null, closed_at, voided_at: null, voided_by: null, void_reason: null, created_by: users.staff, created_at: started_at, updated_at: closed_at ?? started_at,
      set_min: st.store_code === "MUSE" ? 90 : 60, set_fee: setFee ?? mainRule.set_price_yen, ext_min: extOf(rule ?? mainRule, vip).min, ext_fee: extOf(rule ?? mainRule, vip).fee, time_per: "person", /* ★C2-14 ② */ dohan_fee: defRank?.accompanied_charge_yen ?? null, ext_menu_snap: status === "open" && EXT_SNAP.length ? EXT_SNAP.filter((m) => !m.seat_kind || (vip && m.seat_kind === "VIP")).map(({ seat_kind: _sk, ...m }) => m) : null, /* ★裁定454: 凍結メニュー＝その席種の行だけ（ext_menu_build と同じ＝VIP 延長は VIP 席にだけ） */ ext_rule_id: null, /* ★便 ON-1 live ③: ext_menu_snap だけ凍結（開いている伝票）。ext_rule_id は載せない＝c_load で checks が pricing_rules より先に入り FK で reset が落ちる（2026-10-26 13:45 ACE／MUSE の reset 失敗＝教訓候補）。extCurrentOf は min／fee で現在のパターンを引ける */
      business_tax_status: "taxable", price_display: "tax_excluded", tax_rounding: "floor", category_id: null, category_name: null, set_rule_id: setRuleId ?? null, set_rule_name: setRuleName ?? mainRule.display_group, set_unit: "person", ext_unit: "person", vip_charge_fee: null, vip_charge_unit: null, merge_idem_key: null });
    lines.forEach((l, i) => push("check_lines", { id: uid(`line:${key}:${i}`), store_id: storeId, check_id: id, product_id: l.product_id ?? null, kind: l.kind, pay_group: "A", name_snapshot: l.name, unit_price_snapshot: l.unit, qty: l.qty, line_total: l.line_total, back_snapshot: l.back ?? null, sort_order: i + 1, created_at: started_at, time_auto: l.kind === "set", fee_kind: l.fee_kind ?? null, cast_id: l.cast_id ?? null, block_no: null, tax_category: "taxable_10", idem_key: null, customer_id: null }));
    const nomsU = []; for (const n of noms ?? []) if (!nomsU.some((x) => x.cast_id === n.cast_id)) nomsU.push(n); // 同一伝票・同一キャストは 1 行（unique）
    nomsU.forEach((n, i) => push("check_nominations", { id: uid(`nom:${key}:${i}`), store_id: storeId, check_id: id, cast_id: n.cast_id, ratio_weight: 1, position: i + 1, created_at: started_at, nom_kind: n.kind, is_dohan: !!n.dohan, ended_at: null }));
    for (const [castId, b] of Object.entries(backsByCast)) push("check_cast_backs", { id: uid(`back:${key}:${castId}`), store_id: storeId, check_id: id, cast_id: castId, drink_back: b.drink ?? 0, champ_back: b.champ ?? 0, bottle_back: b.bottle ?? 0, hon_pt_alloc: b.pt ?? 0, created_at: closed_at ?? started_at, source_mode: "product_rule", product_sales_base: null, calculated_back_amount: null /* ★M-161・教訓143（2026-11-11）: 本番の check_close は product_rule の行に null／null＝計算済みのバックを別に書くと payOf の総支給に二重で入っていた */ });
    (payments ?? []).forEach((p, i) => { push("payments", { id: uid(`pay:${key}:${i}`), store_id: storeId, check_id: id, pay_group: "A", method: p.method, amount: p.amount, tendered: p.method === "cash" ? p.amount : null, idem_key: uid(`payidem:${key}:${i}`), by_user_id: users.staff, paid_at: closed_at, method_detail: null });
      if (p.method === "ar") push("receivables", { id: uid(`ar:${key}:${i}`), store_id: storeId, check_id: id, customer_id: customerId, cast_id: null, amount: p.amount, deduct_from_cast: false, status: "open", created_at: closed_at, updated_at: closed_at, deduct_period: null, deducted_amount: 0, consent_at: null, consent_by: null, due: null, collected_amount: 0 }); });
    if (!openToday) (checksByDay[dayNum] ??= []).push({ id, total, people, payments: payments ?? [], lines, noms: noms ?? [] });
    return { id, total };
  }
  const nomStatusKind = { main: "hon", inhouse: "jonai", accompanied: "dohan", free: null };
  for (const o of orders) {
    const its = items.filter((i) => i.order_id === o.order_id).sort((a, b) => a.line_number - b.line_number);
    const lines = []; const noms = []; const backs = {};
    for (const it of its) {
      if (it.line_type === "fee") {
        const kind = it.charge_type === "fee_set" ? "set" : it.charge_type === "fee_extension" ? "time" : "charge";
        const fee_kind = ({ fee_set: "set", fee_extension: "extension", fee_main: "hon_shimei", fee_inhouse: "jonai_shimei", fee_accompanied: "dohan", fee_vip: "vip_charge" })[it.charge_type] ?? null;
        lines.push({ kind, fee_kind, name: it.description, unit: it.unit_price_yen, qty: it.quantity, line_total: it.line_subtotal_yen, cast_id: it.recipient_person_id ? CAST[it.recipient_person_id].id : null });
        if (it.nomination_status === "main" || it.nomination_status === "inhouse") noms.push({ cast_id: CAST[it.recipient_person_id].id, kind: nomStatusKind[it.nomination_status], dohan: false });
      } else {
        const p = PRODUCT[it.product_id];
        const cast = it.recipient_person_id ? CAST[it.recipient_person_id].id : null;
        lines.push({ kind: p.row.type, product_id: p.row.id, name: it.description, unit: it.unit_price_yen, qty: it.quantity, line_total: it.line_subtotal_yen, cast_id: cast, back: it.quantity ? it.product_back_yen / it.quantity : null });
        if (cast && it.product_back_yen) { const b = (backs[cast] ??= { drink: 0, champ: 0, bottle: 0, base: 0, pt: 0 }); b[p.row.type === "champ" ? "champ" : p.row.type === "bottle" ? "bottle" : "drink"] += it.product_back_yen; b.base += it.line_subtotal_yen; b.pt += (p.nomination_points_per_unit ?? 0) * it.quantity; }
      }
    }
    const total = dueRaw(lines); const ex = exp.find((e) => e.order_id === o.order_id); // ★Y2d: 源泉の期待値は丸め前（1 円）＝照合は丸め前で（伝票の請求は emitCheck で丸める）
    if (total !== ex.expected_total_yen) throw new Error(`代表伝票 ${o.order_id}: groupDueFull ${total} ≠ expected ${ex.expected_total_yen}`);
    const pays = payEx.filter((p) => p.order_id === o.order_id).map((p) => ({ method: p.method, amount: p.amount_yen }));
    if (o.receivable_amount_yen) pays.push({ method: "ar", amount: o.receivable_amount_yen });
    const tbl = tables.find((t) => t.display_name === o.table_label) ?? tables[0];
    const mins = Number(o.opened_at.slice(11, 13)) * 60 + Number(o.opened_at.slice(14, 16));
    emitCheck({ key: o.order_id, seatId: uid(`seat:${tbl.table_id}`), people: o.guest_count, nomType: noms.some((n) => n.kind === "hon") ? "hon" : noms.length ? "jonai" : "free", customerId: custId(o.customer_id), dayNum: dayOf(o.business_date), startMin: mins, lines, noms, payments: pays, backsByCast: backs });
  }
  // 48 ヘッダ: 「飲食代」1 行で gross に合わせる（整数解の探索・±2 円まで許容）
  const solveSub = (gross) => { let best = null; const sv = tax.service_rate; for (let s = Math.floor(gross / (1 + sv / 100) / 1.1) - 3; s <= Math.ceil(gross / (1 + sv / 100) / 1.1) + 3; s++) { const g = due([{ kind: "other", line_total: s }]); const diff = Math.abs(g - gross); if (!best || diff < best.diff) best = { s, g, diff }; } return best; };
  const headers = D("baseline_day_header_targets").filter((h) => h.store_id === S && !orders.some((o) => o.order_id === h.order_id));
  let hdrDiff = 0;
  for (const h of headers) {
    const sol = solveSub(h.gross_amount_target_yen); hdrDiff += sol.diff;
    const mins = Number(h.opened_at.slice(11, 13)) * 60 + Number(h.opened_at.slice(14, 16));
    const castName = (h.source_assignee_names ?? "").split(/[、,・]/)[0]; const cast = castsSrc.find((c) => c.display_name === castName);
    emitCheck({ key: h.order_id, seatId: uid(`seat:${tables[seq % tables.length].table_id}`), people: h.guests, nomType: "free", customerId: null, dayNum: dayOf(h.business_date), startMin: mins < 360 ? mins + 1440 : mins,
      lines: [{ kind: "other", name: "飲食代", unit: sol.s, qty: 1, line_total: sol.s, cast_id: cast ? cast.id ?? CAST[cast.person_id].id : null }], noms: PF.attributeServing && cast ? [{ cast_id: cast.id ?? CAST[cast.person_id].id, kind: "free", dohan: false }] : [], payments: [{ method: "cash", amount: sol.g }] });
  }

  // ── 先月の生成（日次目標 ±1%・予算配分）──
  //   優先順＝①日次／月次売上 ±1%（golden）②指名回数（cast_quotas の月目標）③在庫商品の販売数（在庫 golden）④キャストドリンク⑤キャスト別シャンパン。
  //   セット（人数分）を先に置き、日ごとの残予算に収まる順で②〜⑤のキュー項目を配る。収まらなかった項目は leftover に数える（パッケージ側の目標が
  //   NOX の人数単価と両立しない店＝NOIR／ACE の在庫・シャンパンは縮む＝check-demo の報告に出す）。最後に汎用商品で ±0.5% に寄せる。
  const dailyT = D("daily_sales_targets").filter((r) => r.store_id === S && r.is_open);
  const tOf = (ymd) => dailyT.find((r) => r.business_date === ymd)?.target_gross_sales_yen ?? 0;
  const wOf = (ymd) => Math.max(1, tOf(ymd)); // 伝票数＝日次目標に比例（セットだけで目標を超えないように）
  const sumW = openDays.reduce((a, d) => a + wOf(d), 0);
  const nByDay = Object.fromEntries(openDays.map((d) => [d, Math.max(1, Math.round((monthly.visit_groups_target * wOf(d)) / sumW))]));
  let nTot = Object.values(nByDay).reduce((a, b) => a + b, 0);
  for (let i = 0; nTot !== monthly.visit_groups_target; i++) { const d = openDays[i % openDays.length]; if (nTot < monthly.visit_groups_target) { nByDay[d]++; nTot++; } else if (nByDay[d] > 1) { nByDay[d]--; nTot--; } }
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const castDrinks = prods.filter((p) => p.back_mode === "by_nomination" && p.accounting_class === "drink");
  const generics = prods.filter((p) => p.back_mode === "none" && p.accounting_class !== "food" && !p.stock_tracking).sort((a, b) => a.selling_price_yen - b.selling_price_yen);
  const foods = prods.filter((p) => p.accounting_class === "food");
  const champTargets = D("noir_champagne_sales_targets").filter((r) => r.store_id === S);
  const invT = D("inventory_snapshot_targets").filter((r) => r.store_id === S);
  const soldBudget = {};
  for (const r of invT) soldBudget[r.product_id] = (soldBudget[r.product_id] ?? 0) + r.sold_units_target;
  for (const r of champTargets) soldBudget[r.product_id] = Math.max(soldBudget[r.product_id] ?? 0, r.quantity_target);
  for (const d of Object.keys(checksByDay)) for (const c of checksByDay[d]) for (const l of c.lines) if (l.product_id) { const pid = Object.keys(PRODUCT).find((k) => PRODUCT[k].row.id === l.product_id); if (pid && soldBudget[pid] != null) soldBudget[pid] = Math.max(0, soldBudget[pid] - l.qty); }
  const ruleFor = (ymd, min, seatType) => { const dw = isodow(ymd); const cands = rules.filter((r) => r.is_active && r.iso_weekdays.includes(dw) && (seatType === "vip" ? r.seat_type === "vip" : r.seat_type !== "vip") && min >= r.start_minute && min < r.end_minute_exclusive); return cands[0] ?? rules.find((r) => r.is_active && (seatType === "vip" ? r.seat_type === "vip" : r.seat_type !== "vip")) ?? mainRule; };
  const vipTables = tables.filter((t) => t.seat_type === "vip"), normTables = tables.filter((t) => t.seat_type !== "vip");
  const visits = D("customer_visit_targets").filter((v) => v.store_id === S);
  const custVisit = {}; for (const c of D("customer_monthly_targets").filter((c) => c.store_id === S)) custVisit[c.customer_id] = Math.max(0, (c.visits_target ?? 0) - visits.filter((v) => v.customer_id === c.customer_id).length);
  const custPool = shuffle(Object.entries(custVisit).flatMap(([cid, n]) => Array(n).fill(cid)));
  const grossOf = (c) => due(c.lines);
  const salesW = castIds.map((pid) => ({ pid, w: Math.max(1, cmt.find((r) => r.person_id === pid)?.sales_target_yen ?? 1) }));
  const pickServing = () => { const tot = salesW.reduce((a, x) => a + x.w, 0); let r = rand() * tot; for (const x of salesW) { r -= x.w; if (r <= 0) return CAST[x.pid].id; } return CAST[salesW[salesW.length - 1].pid].id; };
  // ① セットだけの伝票を全日に置く（人数 Σ＝guests_target・1 人基本＋余りを配る）
  const days = openDays.map((ymd) => ({ ymd, dNum: dayOf(ymd), target: dailyT.find((r) => r.business_date === ymd)?.target_gross_sales_yen ?? 0, fixed: (checksByDay[dayOf(ymd)] ?? []).reduce((a, c) => a + c.total, 0), checks: [] }));
  const allChecks = [];
  let gi = 0;
  for (const day of days) {
    const fixedN = (checksByDay[day.dNum] ?? []).length; const todo = day.fixed >= day.target * 0.99 ? 0 : Math.max(0, nByDay[day.ymd] - fixedN);
    const fixedVisits = visits.filter((v) => v.business_date === day.ymd);
    for (let i = 0; i < todo; i++) {
      const fv = fixedVisits[i] ?? null;
      const vip = vipTables.length > 0 && rand() < (vipTables.length / tables.length) * 0.7;
      const tbl = vip ? vipTables[i % vipTables.length] : normTables[i % normTables.length];
      const startMin = 1140 + Math.floor(rand() * 330);
      const rule = ruleFor(day.ymd, startMin, vip ? "vip" : "normal");
      const c = { key: `GEN-${code}-${day.dNum}-${i + 1}`, seatId: uid(`seat:${tbl.table_id}`), vip, people: 1, nomType: "free", serving: pickServing(), custSrc: fv ? fv.customer_id : null, dayNum: day.dNum, startMin, rule, lines: [], noms: [], backs: {}, fixedGross: fv ? fv.gross_amount_target_yen : null, fv, day };
      day.checks.push(c); allChecks.push(c); gi++;
    }
  }
  const fixedGuests = Object.values(checksByDay).flat().reduce((a, c) => a + (c.people ?? 0), 0);
  let extraGuests = Math.max(0, monthly.guests_target - fixedGuests - allChecks.length);
  for (const c of allChecks) {
    const r = c.rule; c.lines.push({ kind: "set", fee_kind: "set", name: `${r.display_group}${r.set_minutes ? ` セット（${r.set_minutes}分）` : ""}`, unit: r.set_price_yen, qty: c.people, line_total: r.set_price_yen * c.people });
    // ★2026-12-02（相談役 13:33）: VIP 料金の行は VIP の席の伝票だけ。ACE の元データは席種 'any' のルールに VIP 料金 5,000 円が付く＝前は普通の席の伝票にも足していた（DB のルールは seat_kind 'VIP' で出している＝レジと揃える）
    if (c.vip && r.vip_surcharge_yen) c.lines.push({ kind: "charge", fee_kind: "vip_charge", name: "VIP 料金", unit: r.vip_surcharge_yen, qty: c.people, line_total: r.vip_surcharge_yen * c.people });
  }
  const dayGross = (day) => day.fixed + day.checks.reduce((a, c) => a + grossOf(c), 0);
  // 固定来店（LU-C001 の 7 件）は先に自分の gross へ（汎用商品で）＝再配分の前
  for (const c of allChecks) if (c.fixedGross) { let g = 0; while (grossOf(c) < c.fixedGross - 1200 && g++ < 30) { const gp = generics[Math.floor(rand() * Math.min(generics.length, 8))]; c.lines.push({ kind: PRODUCT[gp.product_id].row.type, product_id: PRODUCT[gp.product_id].row.id, name: gp.product_name, unit: gp.selling_price_yen, qty: 1, line_total: gp.selling_price_yen, cast_id: c.noms[0]?.cast_id ?? c.serving ?? null, back: null }); } }
  const remain = (day) => day.target - dayGross(day);
  // セットだけで日次目標を超える日は人数を 1 へ戻す（それでも超える分は報告）
  for (const day of days) { let g = 0; while (remain(day) < 0 && g++ < 200) { const c = day.checks.find((x) => x.people > 1); if (!c) break; c.people--; const sl = c.lines.find((l) => l.fee_kind === "set"); sl.qty = c.people; sl.line_total = sl.unit * c.people; const vl = c.lines.find((l) => l.fee_kind === "vip_charge"); if (vl) { vl.qty = c.people; vl.line_total = vl.unit * c.people; } } }
  for (const day of days) { let g = 0; while (remain(day) < 0 && g++ < 100) { const idx = day.checks.findIndex((x) => !x.fv); if (idx < 0) break; const c = day.checks.splice(idx, 1)[0];
    const dest = days.filter((d) => d !== day).sort((a, b) => remain(b) - remain(a))[0]; c.day = dest; c.dayNum = dest.dNum; c.key = `GEN-${code}-${dest.dNum}-mv${g}`;
    c.rule = ruleFor(dest.ymd, c.startMin, c.vip ? "vip" : "normal"); const sl = c.lines.find((l) => l.fee_kind === "set"); sl.unit = c.rule.set_price_yen; sl.line_total = sl.unit * sl.qty;
    sl.name = `${c.rule.display_group}${c.rule.set_minutes ? ` セット（${c.rule.set_minutes}分）` : ""}`; dest.checks.push(c); } }
  // ② 指名（固定来店は指定キャストの本指名）→ ③ 在庫商品 → ④ キャストドリンク → ⑤ シャンパン・延長（予算に収まる日へ）
  const nomQueue = []; const drinkQueue = []; const champQueue = [];
  for (const r of cmt) { if (!CAST[r.person_id]) continue; const cid = CAST[r.person_id].id;
    for (let i = 0; i < (r.accompanied_count_target ?? 0); i++) nomQueue.push({ cast: cid, kind: "hon", dohan: true, pid: r.person_id });
    for (let i = 0; i < (r.main_count_target ?? 0); i++) nomQueue.push({ cast: cid, kind: "hon", dohan: false, pid: r.person_id });
    for (let i = 0; i < (r.inhouse_count_target ?? 0); i++) nomQueue.push({ cast: cid, kind: "jonai", dohan: false, pid: r.person_id });
    for (let i = 0; i < (r.cast_drink_count_target ?? 0) + (r.shot_count_target ?? 0); i++) drinkQueue.push(cid);
    for (let i = 0; i < (r.champagne_count_target ?? 0); i++) champQueue.push(cid);
  }
  shuffle(nomQueue); shuffle(drinkQueue); shuffle(champQueue);
  const bottleList = []; for (const [pid, n] of Object.entries(soldBudget)) for (let i = 0; i < n; i++) bottleList.push(pid);
  bottleList.sort((a, b) => PRODUCT[b].selling_price_yen - PRODUCT[a].selling_price_yen); // 高い順に置く（置けなかった分は安いものから残る）
  const nomOfCast = (c, cid) => { const n = c.noms.find((x) => x.cast_id === cid); return n ? (n.dohan ? "accompanied" : n.kind === "hon" ? "main" : "inhouse") : "free"; };
  const addProd = (c, p, cast0, qty) => { const cast = cast0 ?? c.noms[0]?.cast_id ?? c.serving ?? null; const nom = nomOfCast(c, cast); const back = cast ? backOf(p.product_id, nom, qty) : 0; c.lines.push({ kind: p.row.type, product_id: p.row.id, name: p.product_name, unit: p.selling_price_yen, qty, line_total: p.selling_price_yen * qty, cast_id: cast, back: qty && back ? back / qty : null }); if (cast && back) { const b = (c.backs[cast] ??= { drink: 0, champ: 0, bottle: 0, base: 0, pt: 0 }); b[p.row.type === "champ" ? "champ" : p.row.type === "bottle" ? "bottle" : "drink"] += back; b.base += p.selling_price_yen * qty; b.pt += (p.nomination_points_per_unit ?? 0) * qty; } };
  const addNom = (c, n) => { const rk = ranks.find((r) => r.rank_id === CAST[n.pid]?.rank_id) ?? defRank; if (!rk) return false; const fee = n.kind === "hon" ? rk.main_charge_yen : rk.inhouse_charge_yen; c.lines.push({ kind: "charge", fee_kind: n.kind === "hon" ? "hon_shimei" : "jonai_shimei", name: n.kind === "hon" ? "本指名" : "場内指名", unit: fee, qty: 1, line_total: fee, cast_id: n.cast }); if (n.dohan) c.lines.push({ kind: "charge", fee_kind: "dohan", name: "同伴", unit: rk.accompanied_charge_yen, qty: 1, line_total: rk.accompanied_charge_yen, cast_id: n.cast }); c.noms.push({ cast_id: n.cast, kind: n.kind, dohan: n.dohan }); c.nomType = n.dohan ? "dohan" : n.kind === "hon" || c.nomType === "hon" || c.nomType === "dohan" ? (c.nomType === "dohan" ? "dohan" : "hon") : "jonai"; return true; };
  const costOf = (lines) => due(lines);
  const tryAdd = (fn, filter = () => true) => {
    // 残予算の大きい日から・その日の伝票を順に試す
    const cands = days.filter((d) => remain(d) > 0).sort((a, b) => remain(b) - remain(a));
    for (const day of cands) { const cs = shuffle(day.checks.filter(filter)); for (const c of cs) { const before = grossOf(c); const snap = { lines: c.lines.slice(), noms: c.noms.slice(), backs: JSON.parse(JSON.stringify(c.backs)), nomType: c.nomType }; if (!fn(c)) { continue; } if (grossOf(c) - before <= remain(day) + grossOf(c) - grossOf(c) && remain(day) >= 0) return true; c.lines = snap.lines; c.noms = snap.noms; c.backs = snap.backs; c.nomType = snap.nomType; } }
    return false;
  };
  // 固定来店の本指名
  for (const c of allChecks) if (c.fv && CAST[c.fv.nomination_person_id]) { const qi = nomQueue.findIndex((n) => n.pid === c.fv.nomination_person_id && n.kind === "hon" && !n.dohan); const n = qi >= 0 ? nomQueue.splice(qi, 1)[0] : { cast: CAST[c.fv.nomination_person_id].id, kind: "hon", dohan: false, pid: c.fv.nomination_person_id }; addNom(c, n); }
  const left = { noms: 0, bottles: 0, drinks: 0, champ: 0, ext: 0 };
  for (const n of nomQueue) { if (!tryAdd((c) => (c.noms.some((x) => x.cast_id === n.cast) ? false : addNom(c, n)), (c) => c.noms.length < (code === "host" ? 1 : 2) /* ★2026-11-18 夜（相談役 ④）: ホストは 1 伝票 1 指名（担当）＝割り振り直しの対象にする */ && (c.noms.length === 0 || (c.noms[0].kind === n.kind && c.noms[0].dohan === n.dohan)))) left.noms++; }
  for (const pid of bottleList) { const p = PRODUCT[pid]; if (!tryAdd((c) => { const cid = c.noms[0]?.cast_id ?? c.serving; if (p.accounting_class === "champagne") { const qi = champQueue.indexOf(cid); if (qi >= 0) champQueue.splice(qi, 1); } addProd(c, p, cid, 1); return true; })) left.bottles++; }
  for (const cid of drinkQueue) { const p = castDrinks[Math.floor(rand() * castDrinks.length)]; if (!p) { left.drinks++; continue; } if (!tryAdd((c) => { addProd(c, PRODUCT[p.product_id], cid, 1); return true; }, (c) => c.noms.length === 0 || c.noms.some((x) => x.cast_id === cid) || rand() < 0.3)) left.drinks++; }
  left.champ = champQueue.length;
  // 延長（35%・VIP 50%）＝予算の範囲で
  // ★C2-14 ②（相談役案）: 延長パターンの店（EXT_PATTERNS＝ACE）は単価が大きく日予算に収まらない＝確率を 3%（VIP 5%）に落として予算の外に置く（月の売上は +数 % だけ上振れ＝report の monthDiffPct で見える）。他店は従来どおり予算内
  for (const c of shuffle(allChecks.slice())) { const EPc = EXT_PATTERNS[code]; const patterned = !!EPc && (EPc.group === c.rule.display_group || !!EPc.extra?.[c.rule.display_group]); /* ★裁定454: 週末通常も単価が大きい */ if (rand() < (patterned ? (c.vip ? 0.05 : 0.03) : (c.vip ? 0.5 : 0.35))) { const r = c.rule; if (!r.extension_price_yen) continue; const ex = extOf(r, !!c.vip); /* ★C2-14 ②: 延長行の単価＝開卓時のパターン */ const line = { kind: "time", fee_kind: "extension", name: `延長${ex.min}分`, unit: ex.fee, qty: c.people, line_total: ex.fee * c.people }; const before = grossOf(c); c.lines.push(line); if (!patterned && grossOf(c) - before > remain(c.day)) { c.lines.pop(); left.ext++; } } }
  // ⑥ 人数の上積み（guests_target まで・予算に収まる伝票から・セット（と VIP 加算）の qty を増やす）
  { const order = shuffle(allChecks.slice()); for (let k = 0; extraGuests > 0 && k < order.length * 4; k++) { const c = order[k % order.length]; if (c.people >= 4) continue; const sl = c.lines.find((l) => l.fee_kind === "set"); const vl = c.lines.find((l) => l.fee_kind === "vip_charge"); const before = grossOf(c);
    c.people++; sl.qty = c.people; sl.line_total = sl.unit * c.people; if (vl) { vl.qty = c.people; vl.line_total = vl.unit * c.people; }
    if (grossOf(c) - before > remain(c.day)) { c.people--; sl.qty = c.people; sl.line_total = sl.unit * c.people; if (vl) { vl.qty = c.people; vl.line_total = vl.unit * c.people; } continue; } extraGuests--; } }
  // 固定来店は自分の gross へ・最後に汎用商品で日次 ±0.5% へ
  for (const day of days) {
    const free = day.checks.filter((c) => !c.fixedGross); let g = 0;
    while (remain(day) > day.target * 0.004 && free.length && g++ < 3000) { const need = remain(day); const cand = generics.filter((p) => p.selling_price_yen * 1.5 <= need); const p = PRODUCT[(cand.length ? cand[Math.floor(rand() * cand.length)] : generics[0]).product_id]; const c = free[g % free.length]; const qty = Math.max(1, Math.min(code === "host" ? c.people * 4 : c.people /* ★2026-11-18 夜（相談役 ④）: ホストは売上の目標が大きい＝行を増やしすぎない（数量で寄せる） */, Math.floor(need / (p.selling_price_yen * 1.5) / 3))); addProd(c, p, null, qty); if (foods.length && rand() < 0.15) addProd(c, PRODUCT[foods[Math.floor(rand() * foods.length)].product_id], null, 1); }
    g = 0; while (remain(day) < -day.target * 0.006 && g++ < 3000) { const c = free.find((x) => x.lines.some((l) => l.product_id && !l.back)); if (!c) break; const idx = c.lines.findIndex((l) => l.product_id && !l.back); c.lines.splice(idx, 1); }
  }
  // ランキング（指名のない店）＝Σバックの順を参考（product_reward_target_yen）に揃える: 高い側のドリンク行を低い側へ移す
  if (!ranks.length) {
    const refOrder = D("ranking_reference").filter((r) => r.store_id === S && r.metric === "product_reward_target_yen").sort((a, b) => a.ordinal - b.ordinal).map((r) => CAST[r.person_id]?.id).filter(Boolean);
    // 既に emit 済みの固定行（代表伝票・ヘッダ＝closed）のバックも含める（get_cast_ranking は closed 全伝票の Σ）
    const fixedBacks = {}; for (const b of T.check_cast_backs ?? []) fixedBacks[b.cast_id] = (fixedBacks[b.cast_id] ?? 0) + b.drink_back + b.champ_back + b.bottle_back;
    const sumBack = () => { const m = { ...fixedBacks }; for (const c of allChecks) for (const [cid, b] of Object.entries(c.backs)) m[cid] = (m[cid] ?? 0) + b.drink + b.champ + b.bottle; return m; };
    if (process.env.GEN_DEBUG) console.log(code, "rank-fix before", JSON.stringify(Object.fromEntries(Object.entries(sumBack()).map(([k, v]) => [Object.values(CAST).find((c) => c.id === k)?.display_name, v]))), "refOrder", refOrder.length, "drinkLines", allChecks.reduce((a, c) => a + c.lines.filter((l) => l.back && l.kind === "drink").length, 0));
    let movesTotal = 0;
    for (let pass = 0; pass < 4000; pass++) {
      const bk = sumBack(); let moved = false;
      for (let i = 0; i + 1 < refOrder.length; i++) {
        const hi = refOrder[i], lo = refOrder[i + 1];
        if ((bk[hi] ?? 0) > (bk[lo] ?? 0) + 1000) continue; // 1,000 円の余白（同額の並びを避ける）
        // lo のドリンク行（back あり）を hi へ 1 本移す
        const c = allChecks.find((x) => x.noms.length === 0 && x.lines.some((l) => l.cast_id === lo && l.back && l.kind === "drink"));
        if (!c) continue;
        const l = c.lines.find((x) => x.cast_id === lo && x.back && x.kind === "drink"); const amt = l.back * l.qty;
        l.cast_id = hi; c.backs[lo].drink -= amt; c.backs[lo].base -= l.line_total; if (c.backs[lo].drink <= 0 && c.backs[lo].champ <= 0 && c.backs[lo].bottle <= 0) delete c.backs[lo];
        const b = (c.backs[hi] ??= { drink: 0, champ: 0, bottle: 0, base: 0, pt: 0 }); b.drink += amt; b.base += l.line_total; moved = true; movesTotal++;
      }
      if (!moved) break;
    }
    if (process.env.GEN_DEBUG) console.log(code, "rank-fix after", movesTotal, JSON.stringify(Object.fromEntries(Object.entries(sumBack()).map(([k, v]) => [Object.values(CAST).find((c) => c.id === k)?.display_name, v]))));
  }
  // ★2026-11-18 夜（相談役 ④）: ホスト＝本指名（場内）が 1 人だけの伝票を、人ごとの目標（小計 × 1.43＝請求額の目安）へ割り振り直す（大きい伝票から・足りない人へ）。
  //   シンは場内の伝票だけ（ヘルプ中心）。指名料の行・シャンパン等の担当の行は新しい担当へ・キャストのドリンクの行はそのまま（元の人のヘルプのドリンク）。
  //   お客様の付いた固定来店（fv）と 2 人指名の伝票は動かさない（数えるだけ）。目標を超えた分はレオ（No.1・段の上限なし）へ。
  const grossOfDue = grossOf;
  //   ★2026-11-19 朝（相談役 ③）: 小計の基準（HOST_COMMISSION_BASIS＝'subtotal'）では人ごとの目標も割り振りも小計（税・サ料の前＝割引を引いた行の合計＝check_group_subtotal と同じ数え方）で数える＝目標＝v.sub そのまま。
  //   シンは場内の伝票の小計の和がちょうど目標（20 万）になる組を選ぶ（部分和・見つからなければ目標以下で最も近い組）。請求額の基準（'due'）は前のまま（目標＝v.sub × 1.43・請求額で数える）。
  if (code === "host") {
    const nameOf = Object.fromEntries(Object.values(CAST).map((c) => [c.id, c.display_name]));
    const idOfName = Object.fromEntries(Object.values(CAST).map((c) => [c.display_name, c.id]));
    const bySub = HOST_COMMISSION_BASIS === "subtotal";
    const subOf = (c) => Math.max(0, c.lines.filter((l) => l.kind !== "discount").reduce((a, l) => a + l.line_total, 0) - c.lines.filter((l) => l.kind === "discount").reduce((a, l) => a + l.line_total, 0));
    const grossOf = bySub ? subOf : grossOfDue;
    const want = new Map(Object.entries(HOST_PLAN.casts).map(([n, v]) => [idOfName[n], bySub ? v.sub : Math.round(v.sub * HOST_PLAN.ratio)]));
    const got = new Map([...want.keys()].map((k) => [k, 0]));
    const shin = idOfName["シン"], leo = idOfName["レオ"];
    const pool = [];
    for (const c of allChecks) {
      const g = grossOf(c);
      if (c.noms.length === 1 && !c.fv) pool.push(c);
      else for (const n of c.noms) if (n.kind !== "free") got.set(n.cast_id, (got.get(n.cast_id) ?? 0) + g / c.noms.filter((x) => x.kind !== "free").length);
    }
    const moveTo = (c, to) => {
      const from = c.noms[0].cast_id; if (from === to) return;
      c.noms[0] = { ...c.noms[0], cast_id: to };
      for (const l of c.lines) if (l.cast_id === from && !(l.kind === "drink" && l.back)) l.cast_id = to;
      const b = c.backs[from]; if (b && (b.champ || b.bottle)) { const nb = (c.backs[to] ??= { drink: 0, champ: 0, bottle: 0, base: 0, pt: 0 }); nb.champ += b.champ; nb.bottle += b.bottle; nb.pt += b.pt; b.champ = 0; b.bottle = 0; b.pt = 0; if (!b.drink) delete c.backs[from]; }
    };
    const deficit = (id) => (want.get(id) ?? 0) - (got.get(id) ?? 0);
    pool.sort((x, y) => grossOf(y) - grossOf(x));
    // 先に場内の伝票でシンの目標を埋める（小さい伝票から＝境から離す）
    if (bySub) {
      // 部分和（小計は整数の円）：場内の伝票から和がちょうど deficit(shin) の組を選ぶ（大きい伝票は使わない＝和が目標を超える伝票は除く）
      const jp = pool.filter((x) => x.noms[0].kind === "jonai" && subOf(x) > 0 && subOf(x) <= deficit(shin)).sort((x, y) => subOf(x) - subOf(y));
      const goal = Math.max(0, deficit(shin));
      const from = new Map([[0, -1]]); // 和 → その和に最後に足した伝票の番号（同じ伝票を 2 度使わない＝伝票ごとに前の層から広げる）
      const prevOf = new Map();
      jp.forEach((c, i) => { const s = subOf(c); for (const [sum] of [...from]) { const ns = sum + s; if (ns <= goal && !from.has(ns)) { from.set(ns, i); prevOf.set(ns, sum); } } });
      const best = from.has(goal) ? goal : Math.max(...from.keys());
      for (let sum = best; sum > 0; sum = prevOf.get(sum)) { const c = jp[from.get(sum)]; moveTo(c, shin); c.$hostDone = true; got.set(shin, got.get(shin) + subOf(c)); }
      report.hostShinExact = best === goal;
    } else
    for (const c of pool.filter((x) => x.noms[0].kind === "jonai").sort((x, y) => grossOf(x) - grossOf(y))) { if (deficit(shin) < grossOf(c) * 0.5) break; moveTo(c, shin); c.$hostDone = true; got.set(shin, got.get(shin) + grossOf(c)); }
    for (const c of pool) {
      if (c.$hostDone) continue;
      const cands = [...want.keys()].filter((id) => id !== shin);
      const best = cands.reduce((a, b) => (deficit(b) > deficit(a) ? b : a));
      const to = deficit(best) >= grossOf(c) * 0.5 ? best : leo; // 半分も入らない伝票はレオへ（小さい人を境の上へ押し上げない）
      moveTo(c, to); got.set(to, got.get(to) + grossOf(c));
    }
    report.hostSales = Object.fromEntries([...want.keys()].map((id) => [nameOf[id], bySub ? { wantSub: want.get(id), gotSub: Math.round(got.get(id)) } : { wantDue: want.get(id), gotDue: Math.round(got.get(id)), estSub: Math.round(got.get(id) / HOST_PLAN.ratio) }]));
  }
  const perDayResult = [];
  for (const day of days) {
    let pi = 0;
    for (const c of day.checks) {
      const total = grossOf(c); pi++;
      const cust = c.custSrc ?? (custPool.length && rand() < 0.35 ? custPool.pop() : null);
      const r = (pi * 37 + day.dNum * 11) % 100;
      const pays = st.receivables_enabled_demo && cust && r >= 95 ? [{ method: "card", amount: Math.floor(total * 0.6) }, { method: "ar", amount: total - Math.floor(total * 0.6) }] : r >= 60 ? [{ method: "card", amount: total }] : [{ method: "cash", amount: total }];
      if (PF.attributeServing && c.noms.length === 0 && c.serving) c.noms.push({ cast_id: c.serving, kind: "free", dohan: false }); // ★便 N1014 B-1／B-2 修正: 在席（フリー・料金なし）で売上を按分（MUSE さおり の売上段・LILY の達成ボーナス）
      emitCheck({ key: c.key, seatId: c.seatId, people: c.people, nomType: c.nomType, customerId: custId(cust), dayNum: day.dNum, startMin: c.startMin, lines: c.lines, noms: c.noms, payments: pays, backsByCast: c.backs, rule: c.rule, vip: c.vip }); /* ★C2-14 ② */
    }
    const dayRows = checksByDay[day.dNum] ?? [];
    const sum = (m) => dayRows.reduce((a, c) => a + c.payments.filter((p) => p.method === m).reduce((x, p) => x + p.amount, 0), 0);
    const gross = dayRows.reduce((a, c) => a + c.total, 0);
    perDayResult.push({ ymd: day.ymd, target: day.target, gross, diffPct: day.target ? Math.round(((gross - day.target) / day.target) * 10000) / 100 : 0, checks: dayRows.length });
    push("daily_reports", { id: uid(`dr:${code}:${day.dNum}`), store_id: storeId, biz_date: M(day.dNum), cash: sum("cash"), card_gross: sum("card"), card_tax: 0, uri: sum("ar"), other: 0,
      drink_sales: dayRows.reduce((a, c) => a + c.lines.filter((l) => l.product_id).reduce((x, l) => x + l.line_total, 0), 0), dohan_checks: dayRows.filter((c) => c.noms.some((n) => n.dohan)).length, slips: dayRows.length, guests: dayRows.reduce((a, c) => a + (c.people ?? 0), 0),
      open_checks_count: 0, expense: 0, cash_payout: 0, cash_float: 0, counted_cash: sum("cash"), diff: 0, note: null, biz_cutoff_hm: "06:00", card_tax_rate: 0, close_idem_key: uid(`dridem:${code}:${day.dNum}`), closed_by: users.manager, closed_at: M(day.dNum, "05:30:00"), reclosed_count: 0, created_at: M(day.dNum, "05:30:00"), updated_at: M(day.dNum, "05:30:00"), ar_collected: 0, ar_collected_card: 0, ar_collected_other: 0, referral_cash_payout: 0 });
  }
  const leftover = { ...left, custVisits: custPool.length, guestsShort: extraGuests };
  const invSold = {}; for (const d of Object.keys(checksByDay)) for (const c of checksByDay[d]) for (const l of c.lines) if (l.product_id) { const pid = Object.keys(PRODUCT).find((k) => PRODUCT[k].row.id === l.product_id); if (pid) invSold[pid] = (invSold[pid] ?? 0) + l.qty; }
  const invCheck = invT.map((r) => ({ product: r.product_name, target: r.sold_units_target, sold: invSold[r.product_id] ?? 0 }));
  const champCheck = champTargets.map((r) => ({ product: r.product_name, target: r.quantity_target, sold: invSold[r.product_id] ?? 0 }));
  const nomCheck = cmt.filter((r) => CAST[r.person_id]).map((r) => { const cid = CAST[r.person_id].id; let hon = 0, jonai = 0, dohan = 0; for (const d of Object.keys(checksByDay)) for (const c of checksByDay[d]) for (const n of c.noms) if (n.cast_id === cid) { if (n.dohan) dohan++; else if (n.kind === "hon") hon++; else jonai++; } return { cast: r.display_name, hon: [hon, r.main_count_target ?? 0], jonai: [jonai, r.inhouse_count_target ?? 0], dohan: [dohan, r.accompanied_count_target ?? 0] }; });
  // 打刻・シフト・出勤（hours_target ÷ 6h ≒ 出勤日数・開店 −30 分 in・+6h out）
  const openMin = Number(openHm.slice(0, 2)) * 60 + Number(openHm.slice(3, 5));
  for (const r of cmt) { const c = CAST[r.person_id]; if (!c) continue; const days = Math.min(openDays.length, Math.max(1, Math.round((r.hours_target ?? 0) / 6)));
    const step = openDays.length / days; const used = new Set();
    for (let i = 0; i < days; i++) { let idx = Math.min(openDays.length - 1, Math.round(i * step)); while (used.has(idx)) idx = (idx + 1) % openDays.length; used.add(idx); const ymd = openDays[idx]; const dNum = dayOf(ymd);
      const sIn = openMin - 30 + Math.floor(rand() * 20), sOut = sIn + 360 + Math.floor(rand() * 40);
      push("shifts", { id: uid(`shift:${r.person_id}:${dNum}`), store_id: storeId, cast_id: c.id, date: M(dNum), start_hm: hms(openMin).slice(0, 5), end_hm: `${pad(Math.floor((openMin + 360) / 60))}:${pad((openMin + 360) % 60)}`, status: "confirmed", wish_id: null, created_by: users.manager, created_at: M(dNum, "12:00:00"), updated_at: M(dNum, "12:00:00"), source: "manual", period_id: null, override_reason: null });
      push("attendance", { id: uid(`att:${r.person_id}:${dNum}`), store_id: storeId, cast_id: c.id, date: M(dNum), status: "shukkin", eta: null, reason: null, source: "self", created_at: M(dNum, hms(sIn)), updated_at: M(dNum, hms(sIn)) });
      push("punches", { id: uid(`punch:${r.person_id}:${dNum}:in`), store_id: storeId, cast_id: c.id, punched_at: M(dNum, hms(sIn)), type: "in", lat: null, lng: null, ip: null, within_geofence: null, source: "self", note: null, created_at: M(dNum, hms(sIn)), okuri: null });
      push("punches", { id: uid(`punch:${r.person_id}:${dNum}:out`), store_id: storeId, cast_id: c.id, punched_at: M(dNum, hms(sOut)), type: "out", lat: null, lng: null, ip: null, within_geofence: null, source: "self", note: null, created_at: M(dNum, hms(sOut)), okuri: null });
    } }
  // ★2026-11-18 夜（相談役 ④）: レオの幹部手当＝出勤ボーナスの表（宛先レオだけ・理由「幹部手当」）に先月 1 件＝レオが出勤した先月の最初の日（精算調整は控除だけ＝加算の口が無い）
  if (code === "host") { const leo = Object.values(CAST).find((c) => c.display_name === HOST_ALLOWANCE.cast); const d0 = (T.attendance ?? []).filter((r) => r.cast_id === leo.id && r.date?.$m === -1).map((r) => r.date.d).sort((x, y) => x - y)[0] ?? 1;
    push("attendance_incentives", { id: uid(`inc:${code}:allowance`), store_id: storeId, biz_date: M(d0), kind: "bonus", amount_mode: "per_head", amount: HOST_ALLOWANCE.amount, status: "published", created_by: users.owner, created_at: M(d0, "12:00:00"), cancelled_by: null, cancelled_at: null, reason: HOST_ALLOWANCE.reason, target_cast_ids: [leo.id] }); }
  // 在庫（開始＝先月 1 日の前日・入荷＝15 日）
  for (const r of invT) { push("stock_logs", { id: uid(`stock:${r.product_id}:open`), store_id: storeId, product_id: uid(`prod:${r.product_id}`), delta: r.opening_units, reason: "入荷", by_user_id: users.manager, at: { $m: -1, d: 1, t: "12:00:00" } });
    if (r.received_units_target) push("stock_logs", { id: uid(`stock:${r.product_id}:recv`), store_id: storeId, product_id: uid(`prod:${r.product_id}`), delta: r.received_units_target, reason: "入荷", by_user_id: users.manager, at: { $m: -1, d: 15, t: "12:00:00" } }); }
  // 売掛の開始残高（代表伝票由来は伝票の ar 支払いで起票済み＝それ以外）
  for (const a of arOpen) { if (a.source_order_id && orders.some((o) => o.order_id === a.source_order_id)) continue; const bal = a.opening_balance_yen; const paid = a.prior_received_aggregate_yen ?? 0;
    const dNum = a.originated_on ? dayOf(a.originated_on) : 5;
    push("receivables", { id: uid(`ar:${a.receivable_id}`), store_id: storeId, check_id: null, customer_id: custId(a.customer_id), cast_id: null, amount: a.principal_yen, deduct_from_cast: false, status: bal === 0 ? "collected" : "open", created_at: M(dNum, "23:00:00"), updated_at: M(dNum, "23:00:00"), deduct_period: null, deducted_amount: 0, consent_at: null, consent_by: null, due: null, collected_amount: paid });
    if (paid) push("ar_collections", { id: uid(`arc:${a.receivable_id}`), store_id: storeId, receivable_id: uid(`ar:${a.receivable_id}`), cast_id: null, customer_id: custId(a.customer_id), biz_date: M(Math.min(28, dNum + 7)), amount: paid, method: "cash", note: null, idem_key: uid(`arcidem:${a.receivable_id}`), created_by: users.manager, created_at: M(Math.min(28, dNum + 7), "23:30:00") }); }

  // ── 当日（$rel 0）のライブ状態 ──
  const liveHdr = D("open_order_header_targets").filter((o) => o.store_id === S);
  const liveLines = D("partial_open_order_line_targets");
  const tstate = D("table_state_targets").filter((t) => t.store_id === S);
  liveHdr.forEach((o, i) => {
    const tbl = tables.find((t) => t.table_id === o.table_id) ?? tables[i % tables.length];
    const ts = tstate.find((t) => t.table_id === o.table_id);
    const assigned = (ts?.assigned_person_ids ?? []).filter((p) => CAST[p]).map((p) => CAST[p].id);
    const lines = []; const noms = []; const backs = {};
    const pls = liveLines.filter((l) => l.order_id === o.order_id);
    const rule = ruleFor("2026-09-15", 1260, tbl.seat_type === "vip" ? "vip" : "normal"); // ★M-137: 平日（火曜）のルール（旧＝土曜 9/19＝週末の単価で平日のヘッダと食い違った）
    if (pls.length) for (const l of pls) {
      if (l.charge_type === "fee_set") lines.push({ kind: "set", fee_kind: "set", name: `${rule.display_group} セット`, unit: l.unit_price_yen, qty: l.quantity, line_total: l.unit_price_yen * l.quantity });
      else if (l.charge_type) lines.push({ kind: l.charge_type === "fee_extension" ? "time" : "charge", fee_kind: ({ fee_extension: "extension", fee_main: "hon_shimei", fee_inhouse: "jonai_shimei", fee_vip: "vip_charge" })[l.charge_type] ?? null, name: l.charge_type, unit: l.unit_price_yen, qty: l.quantity, line_total: l.unit_price_yen * l.quantity, cast_id: l.recipient_person_id && CAST[l.recipient_person_id] ? CAST[l.recipient_person_id].id : null });
      else { const p = PRODUCT[l.product_id]; const cast = l.recipient_person_id && CAST[l.recipient_person_id] ? CAST[l.recipient_person_id].id : null; const nom = l.nomination_status === "main" ? "main" : l.nomination_status === "inhouse" ? "inhouse" : "free"; const back = backOf(l.product_id, nom, l.quantity); lines.push({ kind: p.row.type, product_id: p.row.id, name: p.product_name, unit: l.unit_price_yen, qty: l.quantity, line_total: l.unit_price_yen * l.quantity, cast_id: cast, back: l.quantity ? back / l.quantity : null }); if (cast && back) { const b = (backs[cast] ??= { drink: 0, champ: 0, bottle: 0, base: 0, pt: 0 }); b.drink += back; b.base += l.unit_price_yen * l.quantity; } if (l.nomination_status === "main" && cast) noms.push({ cast_id: cast, kind: "hon", dohan: false }); }
    } else lines.push({ kind: "set", fee_kind: "set", name: `${rule.display_group} セット`, unit: rule.set_price_yen, qty: o.guest_count_target, line_total: rule.set_price_yen * o.guest_count_target });
    if (!noms.length && assigned.length && ranks.length && rand() < 0.5) { const rk = defRank; lines.push({ kind: "charge", fee_kind: "hon_shimei", name: "本指名", unit: rk.main_charge_yen, qty: 1, line_total: rk.main_charge_yen, cast_id: assigned[0] }); noms.push({ cast_id: assigned[0], kind: "hon", dohan: false }); }
    let guard = 0; while (due(lines) < o.gross_amount_target_yen - 1200 && guard++ < 40) { const g = generics[Math.floor(rand() * Math.min(generics.length, 6))] ?? generics[0]; const p = PRODUCT[g.product_id]; lines.push({ kind: p.row.type, product_id: p.row.id, name: p.product_name, unit: p.selling_price_yen, qty: 1, line_total: p.selling_price_yen, cast_id: null, back: null }); }
    const startMin = 1140 + (i * 17) % 150;
    const setLine = lines.find((l) => l.kind === "set"); // ★M-137: ヘッダの set_fee＝明細のセット行の単価・ルール名と ID＝明細の名前の元のルール
    emitCheck({ key: o.order_id, seatId: uid(`seat:${tbl.table_id}`), people: o.guest_count_target, nomType: noms.length ? "hon" : "free", customerId: custId(o.customer_id), dayNum: 0, startMin, lines, noms, payments: [], status: "open", openToday: true, backsByCast: {}, setFee: setLine?.unit ?? rule.set_price_yen, setRuleName: rule.display_group, setRuleId: uid(`rule:${rule.pricing_rule_id}:set`), vip: tbl.seat_type === "vip" }); /* ★裁定454: 開栓済みの延長単価＝店の既定（平日通常 60／13,000＝rule は渡さない＝元データの日付 9/19 は土曜で週末通常になるため）・VIP 席だけ VIP 延長 60／18,000（ext_rule_id は reset 後の hook が置く＝c_load は checks が pricing_rules より先） */
  });
  for (const r of D("reservation_targets").filter((r) => r.store_id === S)) { const t = r.scheduled_at.slice(11, 19); const tbl = tables.find((x) => x.table_id === r.table_id);
    push("reservations", { id: uid(`res:${r.reservation_id}`), store_id: storeId, customer_id: custId(r.customer_id), cast_id: r.assigned_person_id && CAST[r.assigned_person_id] ? CAST[r.assigned_person_id].id : null, guest_name: null, reserved_at: TODAY(t), party_size: r.guest_count, nom_type: r.assigned_person_id ? "hon" : "free", status: "booked", memo: null, check_id: null, created_by: users.manager, created_at: { $rel: -1, t: "15:00:00" }, updated_at: { $rel: -1, t: "15:00:00" }, seat_id: null, stay: null, requested_by_cast: null, rejected_reason: null, decided_by: null, decided_at: null }); void tbl; }
  if (st.store_code === "NOIR") push("reservations", { id: uid(`res:${code}:pending`), store_id: storeId, customer_id: custId(custs[1]?.customer_id), cast_id: CAST[castIds[1]].id, guest_name: null, reserved_at: TODAY("23:30:00"), party_size: 2, nom_type: "hon", status: "pending", memo: "キャスト申請（デモ）", check_id: null, created_by: users.cast, created_at: { $rel: 0, t: "15:00:00" }, updated_at: { $rel: 0, t: "15:00:00" }, seat_id: null, stay: null, requested_by_cast: CAST[castIds[1]].id, rejected_reason: null, decided_by: null, decided_at: null });
  // ★X-13c（X-13-16）: 必要人数（曜日別・終日）＋当日から 7 日分の確定シフト（キャスト・スタッフ）＋翌週 7 日分の募集（期間 open・希望 pending／accepted・仮シフト proposed）
  //   日付は {$rel:i}（R 基準）＝曜日は実行日で決まるため、充足／不足は「日ごとの人数パターン」（PROFILES.shift.pattern）で作る（dow 0＝日曜は定休の店は required 0）。
  {
    const SP = PF.shift; const castRows = Object.values(CAST);
    const closedSun = closedDows.includes(7);
    for (let dow = 0; dow <= 6; dow++) push("staffing_needs", { id: uid(`need:${code}:${dow}`), store_id: storeId, dow, required: dow === 0 && closedSun ? 0 : (dow === 5 || dow === 6 ? SP.fri_sat : SP.base), from_min: 0, to_min: 1440 });
    const endHm = `${pad(Math.floor((openMin + 360) / 60))}:${pad((openMin + 360) % 60)}`; const startHm = hms(openMin).slice(0, 5);
    const perCur = uid(`period:${code}:cur`), perNext = uid(`period:${code}:next`);
    push("shift_periods", { id: perCur, store_id: storeId, start_date: { $rel: 0 }, end_date: { $rel: 6 }, wish_deadline: { $rel: -5 }, status: "published", first_published_at: { $rel: -1, t: "12:00:00" }, created_by: users.manager, created_at: { $rel: -8, t: "12:00:00" }, updated_at: { $rel: -1, t: "12:00:00" } }); // ★裁定569-8（0275）: 一度公開した日時＝無いと demo_org_reset が null で入れ、今週の確定がデモのキャストのマイページから消える
    push("shift_periods", { id: perNext, store_id: storeId, start_date: { $rel: 7 }, end_date: { $rel: 13 }, wish_deadline: { $rel: 3 }, status: "open", first_published_at: null /* ★0275（12/6）: 全行の鍵をそろえる（seed.ts の payload の確かめ）＝一度も公開していない */, created_by: users.manager, created_at: { $rel: -1, t: "12:00:00" }, updated_at: { $rel: -1, t: "12:00:00" } });
    // 当日の on_duty（shift_targets）は必ず今日の確定に含める（in 打刻と整合）
    const todayDuty = D("shift_targets").filter((r) => r.store_id === S && r.state_target === "on_duty_target" && CAST[r.person_id]).map((r) => CAST[r.person_id]);
    for (let i = 0; i <= 6; i++) {
      const want = Math.min(castRows.length, SP.pattern[i] ?? SP.base);
      const picked = i === 0 ? [...todayDuty] : [];
      for (let k = 0; picked.length < want && k < castRows.length * 2; k++) { const c = castRows[(k + i * 2) % castRows.length]; if (!picked.includes(c)) picked.push(c); }
      for (const c of picked) push("shifts", { id: uid(`shift:${code}:${i}:${c.person_id}`), store_id: storeId, cast_id: c.id, date: { $rel: i }, start_hm: startHm, end_hm: endHm, status: "confirmed", wish_id: null, created_by: users.manager, created_at: { $rel: -3, t: "12:00:00" }, updated_at: { $rel: -3, t: "12:00:00" }, source: "manual", period_id: perCur, override_reason: null });
    }
    // 当日の on_duty＝attendance（shukkin）＋ in 打刻（shift_targets の planned_start から）
    for (const r of D("shift_targets").filter((x) => x.store_id === S && x.state_target === "on_duty_target" && CAST[x.person_id] && x.planned_start_at)) { const c = CAST[r.person_id]; const sh = r.planned_start_at.slice(11, 16); const inT = `${pad(Number(sh.slice(0, 2)))}:${pad((Number(sh.slice(3, 5)) + 3) % 60)}:00`;
      push("attendance", { id: uid(`att:${r.person_id}:today`), store_id: storeId, cast_id: c.id, date: { $rel: 0 }, status: "shukkin", eta: null, reason: null, source: "self", created_at: TODAY(inT), updated_at: TODAY(inT) });
      push("punches", { id: uid(`punch:${r.person_id}:today:in`), store_id: storeId, cast_id: c.id, punched_at: TODAY(inT), type: "in", lat: null, lng: null, ip: null, within_geofence: null, source: "self", note: null, created_at: TODAY(inT), okuri: null }); }
    // 翌週＝希望（pending を数件・accepted は仮シフト proposed）
    castRows.forEach((c, ci) => { const days = [...new Set([7 + (ci % 3), 9 + (ci % 2), 11 + ((ci + 1) % 3)])]; // 同じ日が重ならないように（wish の PK＝cast×日）
      days.forEach((d, j) => { const accepted = (ci + j) % 3 === 0; const wid = uid(`wish:${code}:${c.person_id}:${d}`);
        push("shift_wishes", { id: wid, store_id: storeId, cast_id: c.id, date: { $rel: d }, start_hm: startHm, end_hm: endHm, status: accepted ? "accepted" : "pending", decided_by: accepted ? users.manager : null, decided_at: accepted ? { $rel: -1, t: "15:00:00" } : null, created_at: { $rel: -2, t: "13:00:00" }, updated_at: { $rel: -1, t: "13:00:00" }, kind: "work" });
        if (accepted) push("shifts", { id: uid(`shift:${code}:prop:${c.person_id}:${d}`), store_id: storeId, cast_id: c.id, date: { $rel: d }, start_hm: startHm, end_hm: endHm, status: "planned" /* ★裁定345（N1013b）: 採用直後は本番の shift_wish_decide と同じ planned（旧 proposed） */, wish_id: wid, created_by: users.manager, created_at: { $rel: -1, t: "15:00:00" }, updated_at: { $rel: -1, t: "15:00:00" }, source: "manual", period_id: perNext, override_reason: null });
      }); });
    // スタッフ（黒服）＝枠 2 本・staff／manager の membership・当週 confirmed・翌週 proposed＋希望
    const mStaff = T.memberships.find((m) => m.role === "staff"), mMgr = T.memberships.find((m) => m.role === "manager"); const mgrMemb = mMgr ? mMgr.id : null; // ★staff_shift_patterns／staff_shifts の created_by・confirmed_by は memberships(id)
    const patEarly = uid(`pat:${code}:early`), patLate = uid(`pat:${code}:late`);
    push("staff_shift_patterns", { id: patEarly, store_id: storeId, name: "早番", start_hm: "18:00", end_hm: "25:00", effective_from: { $rel: -30 }, sort_order: 1, created_by: mgrMemb, created_at: { $rel: -30, t: "12:00:00" }, disabled_from: null });
    push("staff_shift_patterns", { id: patLate, store_id: storeId, name: "遅番", start_hm: "21:00", end_hm: "28:00", effective_from: { $rel: -30 }, sort_order: 2, created_by: mgrMemb, created_at: { $rel: -30, t: "12:00:00" }, disabled_from: null });
    const pushStaff = (m, i, pat, status) => m && push("staff_shifts", { id: uid(`ss:${code}:${m.role}:${i}`), store_id: storeId, staff_id: m.id, biz_date: { $rel: i }, pattern_id: pat === "early" ? patEarly : patLate, start_hm: pat === "early" ? "18:00" : "21:00", end_hm: pat === "early" ? "25:00" : "28:00", status, wish_id: null, confirmed_by: status === "confirmed" ? mgrMemb : null, confirmed_at: status === "confirmed" ? { $rel: -2, t: "12:00:00" } : null, override_by: null, override_at: null, created_by: mgrMemb, created_at: { $rel: -2, t: "12:00:00" } });
    for (let i = 0; i <= 6; i++) { pushStaff(mStaff, i, "early", "confirmed"); if (i % 2 === 0) pushStaff(mMgr, i, "late", "confirmed"); }
    for (let i = 7; i <= 13; i++) { if (i % 7 !== 0 && i % 7 !== 3) pushStaff(mStaff, i, i % 2 ? "late" : "early", "proposed"); if (mStaff) push("staff_shift_wishes", { id: uid(`ssw:${code}:${i}`), store_id: storeId, staff_id: mStaff.id, biz_date: { $rel: i }, pattern_id: i % 2 ? patLate : patEarly, available: i % 7 !== 3, note: i % 7 === 3 ? "私用で休み希望" : null, created_at: { $rel: -2, t: "13:00:00" }, updated_at: { $rel: -2, t: "13:00:00" } }); }
  }
  for (const t of Object.keys(T)) T[t] = completeRows(t, T[t], (r) => r.id ?? `${r.cast_id ?? ""}:${r.product_id ?? ""}:${r.store_id ?? ""}`);
  // ★便 X13-G W-18 ⑦: 利用機能（裁定348 の店の組合せ）と食い違うデータは payload 側を合わせる＝pt を使わない店は商品の本指名 pt 0・売上スライドを使わない店はプランの売上スライドを空
  { const sy = sysSettingsOf(code);
    if (!sy.sys_points) for (const pr of T.products ?? []) pr.hon_pt = 0;
    if (!sy.sys_sales_slide) for (const pl of T.comp_plans ?? []) pl.sales_slide = [];
    if (!sy.sys_point_slide) for (const pl of T.comp_plans ?? []) pl.point_slide = []; // ★便 X13-H H-7: pt スライドを使わない店はプランの pt 段も空（MUSE＝売上軸）
/* ノルマ OFF の店のノルマ目標は残す＝OFF で隠れることの確認用（norm-axes na(4-2)） */ }
  // ★便 X13-G W-18 ③: 今月の勤務・伝票＝先月（{$m:-1}）の勤務と伝票を同じ日付で今月（{$m:0}）へ写す。reset した日より前の日だけ残す（dateshift の $onlyBefore）。
  //   写すのは shifts／attendance／punches／checks と伝票の子（明細・指名・バック・入金）・日報。ID は uid("cur:"+元 ID) で決定的・入金の冪等キーも別値。
  //   先月の行は 1 行も変えない（確定済みの先月給与＝afterResetHooks の凍結値は不変）。既存の $rel 行（当日・体入・スタッフ）と重なる日は dateshift が写しのほうを落とす。
  {
    const isPrev = (v) => v && typeof v === "object" && v.$m === -1;
    const toCur = (v) => (isPrev(v) ? { ...v, $m: 0 } : v);
    const DATE_FIELD = { shifts: "date", attendance: "date", punches: "punched_at", checks: "started_at", check_lines: "created_at", check_nominations: "created_at", check_cast_backs: "created_at", payments: "paid_at", daily_reports: "biz_date" };
    const DEDUPE = { shifts: ["cast_id", "date"], attendance: ["cast_id", "date"], punches: ["cast_id", "type", "punched_at:day"], daily_reports: ["store_id", "biz_date"] };
    const checkIds = new Map();
    const mirrorRow = (tb, r) => {
      const o = {}; for (const [k, v] of Object.entries(r)) o[k] = toCur(v);
      o.id = uid(`cur:${r.id}`);
      if (tb === "checks") checkIds.set(r.id, o.id);
      if ("check_id" in o && o.check_id) o.check_id = checkIds.get(r.check_id) ?? null;
      if (tb === "payments" && o.idem_key) o.idem_key = uid(`cur:idem:${r.idem_key}`);
      if (tb === "shifts") o.wish_id = null;
      if (tb === "checks") { o.customer_id = null; o.merged_into = null; }
      if (tb === "check_lines") o.customer_id = null;
      o.$onlyBefore = DATE_FIELD[tb];
      if (DEDUPE[tb]) o.$dedupe = DEDUPE[tb];
      return o;
    };
    let added = 0;
    for (const tb of ["shifts", "attendance", "punches", "checks", "check_lines", "check_nominations", "check_cast_backs", "payments", "daily_reports"]) {
      const src = (T[tb] ?? []).filter((r) => isPrev(r[DATE_FIELD[tb]]) && (!("check_id" in r) || tb === "checks" || checkIds.has(r.check_id)) && (tb !== "checks" || (r.status === "closed" && !r.merged_into)));
      const rows = src.map((r) => mirrorRow(tb, r)).filter((o) => !("check_id" in o) || tb === "checks" || o.check_id);
      T[tb] = [...(T[tb] ?? []), ...rows]; added += rows.length;
    }
    report.curMirror = { ...(report.curMirror ?? {}), [code]: added };
  }
  // ★便 SH-UI-c C-3: ACE のひなの＝当月（{$m:0} の写し）の 1 日を遅刻（本人の連絡あり 18:42・見込み 20:00・理由）にし、in 打刻を 30 分遅らせる（勤怠表の「遅刻（連絡あり）」の見本）。
  //   店の時刻修正（punch_corrections）は demo_org_reset の c_load に表が無く payload に入れられない＝0175 行き（live では店長が申請を承認して作る）
  if (code === "ace") {
    const hin = CAST[repCast.person_id];
    const atts = (T.attendance ?? []).filter((a) => a.cast_id === hin.id && a.date && a.date.$m === 0 && typeof a.date.d === "number" && a.date.d <= 12).sort((a, b) => b.date.d - a.date.d);
    const target = atts[0];
    if (target) {
      const d = target.date.d;
      Object.assign(target, { status: "late", eta: "20:00", reason: "電車の遅延で 30 分ほど遅れます", source: "self", updated_at: { $m: 0, d, t: "18:42:00" } });
      const inP = (T.punches ?? []).find((p) => p.cast_id === hin.id && p.type === "in" && p.punched_at && p.punched_at.$m === 0 && p.punched_at.d === d);
      if (inP && typeof inP.punched_at.t === "string") { const [hh, mm, ss] = inP.punched_at.t.split(":").map(Number); const tot = hh * 60 + mm + 30; inP.punched_at = { ...inP.punched_at, t: `${String(Math.floor(tot / 60)).padStart(2, "0")}:${String(tot % 60).padStart(2, "0")}:${String(ss ?? 0).padStart(2, "0")}` }; }
      report.hinanoLate = { ...(report.hinanoLate ?? {}), [code]: { d, in: inP?.punched_at ?? null } };
    }
  }
  const meta = { cutoff: "06:00", store: code, users, generated_at: "2026-10-02", source: "docs/demo/source/20261001/nox_demo_all.json", notes: ["先月＝{$m:-1,d}（R の前月）", "当日＝{$rel:0,t}", "payroll は投入しない（D2 の正規経路）", "X-13c: プロファイル＝scripts/demo/profiles.mjs（表＝docs/demo/store_profiles_20261009.md）・全ドリンクバック・必要人数＋14 日分シフト"] };
  // ★便 N1014 B-3 修正: 体験入店の 10 月出勤（trial 行）は元データの同日行と重複しうる（shifts／attendance＝unique(cast_id,date)・punches＝同時刻）→ unique 違反で demo_org_reset の最終 chunk が失敗（19:30 の reset で MUSE／LUNA／ACE／LILY が "reset failed"）。元データの行を正とし trial 行を落とす
  {
    const keyOf = { shifts: (r) => `${r.cast_id}|${JSON.stringify(r.date)}`, attendance: (r) => `${r.cast_id}|${JSON.stringify(r.date)}`, punches: (r) => `${r.cast_id}|${r.type}|${JSON.stringify(r.punched_at)}` };
    for (const [tb, kf] of Object.entries(keyOf)) {
      const rows = T[tb] ?? []; const isTrial = (r) => /^(shift|att|punch):trial:/.test(String(r.__key ?? ""));
      const base = new Set(rows.filter((r) => !trialIds.has(r.id)).map(kf));
      const before = rows.length;
      T[tb] = rows.filter((r) => !trialIds.has(r.id) || !base.has(kf(r)));
      if (T[tb].length !== before) report.trialDedup = { ...(report.trialDedup ?? {}), [`${code}.${tb}`]: before - T[tb].length };
      void isTrial;
    }
  }
  // ★便 X13-G W-18 ④: 店の既定プラン（本採用の切替先）＝体験入店以外の最初のプラン
  { const st = T.stores?.[0]; const plan = (T.comp_plans ?? []).find((pl) => pl.name !== "体験入店" && pl.is_active !== false); if (st && plan) st.settings_json = { ...st.settings_json, default_plan_id: plan.id, trial_guarantee_days: 3, trial_wage: TRIAL[code]?.base /* ★裁定490 (a): 店の体入の時給＝今までの体験入店プランの基本（体入の式は時給がある期だけ当たる＝12 点の 5）・trial_back は持たない＝本採用と同じ */ };
    if (plan && plan.id !== trialHoldPlanId) throw new Error(`gen-demo: 店の既定のプラン（${plan.id}）と体入のキャストのプラン（${trialHoldPlanId}）が違う（${code}）`); }
  // ★便 X13-G W-18 ⑤: 発行済みの領収書（先月の会計済み伝票の最初の 1 件・残額全額・番号 1）＝台帳の行操作（再発行の 2 段）を live で試せるように
  { const ck = (T.checks ?? []).find((c) => c.status === "closed" && !c.merged_into && c.started_at && c.started_at.$m === -1 && Number(c.total) > 0);
    if (ck) push("receipt_issues", { id: uid(`rcpt:${code}:1`), store_id: storeId, check_id: ck.id, serial: 1, amount: ck.total, recipient: "デモ商事", proviso: "ご飲食代として", store_name_snap: T.stores[0].name,
      biz_date: { $m: -1, d: ck.started_at.d }, issued_at: { $m: -1, d: ck.started_at.d, t: "23:30:00" }, issued_by: users.owner, token: uid(`rcpt-token:${code}:1`), expires_on: { $rel: 60 }, voided: false, void_note: null, voided_at: null, voided_by: null }); }
  // ★便 X13-H H-10: 在庫を追う商品に期首在庫＝今月・前月の伝票（payload の明細の数量の合計＝今月の写しを含む上限）を引いても残る量（＋発注点×2 か 10 の大きいほう）。
  //   「在庫少」を見せるため 1 品だけ少量（販売 0・発注点ありの商品＝残 2 以下で発注点以下）。payload は販売の stock_logs を持たない＝残＝Σdelta。
  { const bal = {}, sold = {};
    for (const l of T.stock_logs ?? []) bal[l.product_id] = (bal[l.product_id] ?? 0) + l.delta;
    for (const l of T.check_lines ?? []) if (l.product_id) sold[l.product_id] = (sold[l.product_id] ?? 0) + (l.qty ?? 0);
    const tracked = (T.products ?? []).filter((pr) => pr.track_stock !== false);
    const low = tracked.find((pr) => (pr.reorder_point ?? 0) >= 2 && !(sold[pr.id] > 0) && !(bal[pr.id] > 0)) ?? null;
    for (const pr of tracked) {
      const have = bal[pr.id] ?? 0;
      const want = pr === low ? Math.min(2, pr.reorder_point) : (sold[pr.id] ?? 0) + Math.max(10, (pr.reorder_point ?? 0) * 2);
      if (pr !== low && have >= want) continue;
      if (pr === low && have === want) continue;
      T.stock_logs = T.stock_logs ?? [];
      T.stock_logs.push(completeRows("stock_logs", [{ org_id: orgId, id: uid(`stock:h10:${pr.id}`), store_id: pr.store_id, product_id: pr.id, delta: want - have, reason: "入荷", by_user_id: T.stock_logs[0]?.by_user_id ?? null, at: { $m: -1, d: 1, t: "11:00:00" } }], (r) => r.id)[0]);
    } }   // ★便 X13-I I-5: ACE のノルマ未達の減額（検知 ON・指名 不足 1 回ごと ¥1,000・売上 ¥100,000 ごと ¥2,000）＝給与の要対応に提案が出る
  // ★便 SH-UI-a A-1: LILY（雇用の店・就業規則に減給の定めあり＝sys_wage_cut_rule ON）のノルマ未達の検知＝日数 不足 1 日ごと ¥1,000・売上 ¥100,000 ごと ¥2,000→給与の要対応に雇用の懲戒減給の提案（91 条キャップ）が出る
  if (code === "lily" && !(T.penalty_config ?? []).length) {
    T.penalty_config = completeRows("penalty_config", [{ org_id: orgId, store_id: storeId, fine_absent: 0, fine_late: 0, hours_per_shift: 6, norm_on: true, norm_days_flat: 0, norm_days_per: 1000, norm_dohan_flat: 0, norm_dohan_per: 0,
      late_grace_min: 10, early_grace_min: 10, over_grace_min: 30, norm_shimei_flat: 0, norm_shimei_per: 0, norm_sales_flat: 0, norm_sales_per: 2000, norm_sales_unit: 100000, updated_at: { $rel: -30, t: "12:00:00" } }], (r) => r.store_id);
  }
  if (code === "ace" && !(T.penalty_config ?? []).length) {
    T.penalty_config = completeRows("penalty_config", [{ org_id: orgId, store_id: storeId, fine_absent: 0, fine_late: 0, hours_per_shift: 6, norm_on: true, norm_days_flat: 0, norm_days_per: 0, norm_dohan_flat: 0, norm_dohan_per: 0,
      late_grace_min: 10, early_grace_min: 10, over_grace_min: 30, norm_shimei_flat: 0, norm_shimei_per: 1000, norm_sales_flat: 0, norm_sales_per: 2000, norm_sales_unit: 100000, updated_at: { $rel: -30, t: "12:00:00" } }], (r) => r.store_id);
  }
  // ★便 X13-H H-17 ⑤: ACE のめいに今日の遅刻の連絡（本人＝source self・見込み 21:30・未確認）
  if (code === "ace") { const mei = (T.casts ?? []).find((c) => c.name === "めい");
    if (mei) { T.attendance = (T.attendance ?? []).filter((r) => !(r.cast_id === mei.id && r.date && r.date.$rel === 0));
      if (!(T.shifts ?? []).some((r) => r.cast_id === mei.id && r.date && r.date.$rel === 0)) { const tpl = (T.shifts ?? []).find((r) => r.date && r.date.$rel === 0); if (tpl) T.shifts.push({ ...tpl, id: uid("shift:ace:mei:today"), cast_id: mei.id, start_hm: "20:00", end_hm: "26:00", status: "confirmed", wish_id: null }); }
      T.attendance.push(completeRows("attendance", [{ org_id: orgId, id: uid("att:ace:mei:report"), store_id: storeId, cast_id: mei.id, date: { $rel: 0 }, status: "late", eta: "21:30", reason: "電車遅延", source: "self", created_at: { $rel: 0, t: "15:42:00" }, updated_at: { $rel: 0, t: "15:42:00" } }], (r) => r.id)[0]); } }
  const payload = { meta, tables: T };
  const json = JSON.stringify(payload);
  fs.writeFileSync(path.join(OUT_DIR, `${code}.json`), JSON.stringify(payload, null, 0) + "\n");
  const rows = Object.values(T).reduce((a, r) => a + r.length, 0);
  const monthGross = perDayResult.reduce((a, d) => a + d.gross, 0);
  const worst = perDayResult.reduce((a, d) => Math.max(a, Math.abs(d.diffPct)), 0);
  report.stores[code] = { bytes: Buffer.byteLength(json), rows, tables: Object.keys(T).length, checks: T.checks.length, lines: T.check_lines.length, monthGross, monthTarget: monthly.stated_monthly_gross_yen, monthDiffPct: Math.round(((monthGross - monthly.stated_monthly_gross_yen) / monthly.stated_monthly_gross_yen) * 10000) / 100, worstDayPct: worst, headerDiffYen: hdrDiff, leftover, inv: invCheck, champ: champCheck, noms: nomCheck, sha256: createHash("sha256").update(json).digest("hex") };
  console.log(code, JSON.stringify(report.stores[code]));
}
fs.writeFileSync("docs/demo/ids.json", JSON.stringify({ generated_at: "2026-10-02", note: "source_id → uuid（決定的・sha1 v5 風）。再生時は org ごとに remapUuid（lib/nox/demo/seed.ts）。", people: Object.fromEntries(Object.entries(ids).filter(([k]) => k.startsWith("cast:")).map(([k, v]) => [k.slice(5), v])), staff_users: staffUsers, users: Object.fromEntries(Object.entries(ids).filter(([k]) => k.startsWith("user:") || k.startsWith("auth:"))), all: ids }, null, 1) + "\n");
fs.writeFileSync("docs/demo/payload/_report.json", JSON.stringify(report, null, 1) + "\n");
console.log("ids", Object.keys(ids).length, "payload →", OUT_DIR);
// ★夜便レーン 1（2026-11-11）: デモの PIN のハッシュが足りない＝一覧を書いて止める（node scripts/demo/gen-demo-pin-hashes.mjs で足してからもう一度）
fs.writeFileSync("scripts/demo/demo-pin-missing.json", JSON.stringify([...PIN_MISSING], null, 1) + "\n");
if (PIN_MISSING.size) { console.error(`demo PIN hashes missing: ${PIN_MISSING.size}（scripts/demo/demo-pin-missing.json → node scripts/demo/gen-demo-pin-hashes.mjs）`); process.exit(2); }
