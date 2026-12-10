/**
 * verify:nox-store-systems — 店舗の「使う制度」9 フラグ（裁定269・mig0147）の純関数 lib/nox/store-systems.ts の係留。
 *   npm run verify:nox-store-systems（env: SUPABASE_DB_URL＝白名単の照合に prosrc を読む・他は DB 非依存）
 *   f0 51 段目。
 *
 *  (1) isSystemOn: 欠損＝ON／false のみ OFF／true・null・数値・文字列は ON／未知キーは ON／settings が null・undefined・非 object でも ON
 *  (2) SECTION_KEYS 17 節と isSectionOn（いずれか ON なら描く・全 OFF で消える）
 *  (3) systemUsageOf: fixture 行で 9 キー集計（base／backs／rate／norms を数える・cast 重複は 1・他 5 キーは常に 0・空入力は全 0）
 *  (4) SYSTEM_KEYS 9 が live の set_store_profile 白名単（prosrc の v_keys）の sys_* 9 と順序込みで一致
 *  逆テスト 2 本（手動・各 1 回）: 欠損を OFF にする→se(1-1) 赤／キー名を 1 つ変える→se(4-1) 赤。
 */
import { Client } from "pg";
import { loadEnvOrExit } from "./fixtures-f0";
import { SECTION_KEYS, SYSTEM_KEYS, SYSTEM_LABELS, isSectionOn, isSystemOn, systemUsageOf } from "../lib/nox/store-systems";

const env = loadEnvOrExit(["SUPABASE_DB_URL"]);

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

function pureChecks() {
  // (1) isSystemOn
  check("ss(1-1) ★欠損（{}）は ON", isSystemOn({}, "sys_norms") === true);
  check("ss(1-2) ★false のみ OFF", isSystemOn({ sys_norms: false }, "sys_norms") === false);
  check("ss(1-3) true は ON", isSystemOn({ sys_norms: true }, "sys_norms") === true);
  check("ss(1-4) null 値は ON", isSystemOn({ sys_norms: null }, "sys_norms") === true);
  check("ss(1-5) 数値 0 は ON（boolean 以外は無視）", isSystemOn({ sys_norms: 0 }, "sys_norms") === true);
  check("ss(1-6) 文字列 'false' は ON（boolean 以外は無視）", isSystemOn({ sys_norms: "false" }, "sys_norms") === true);
  check("ss(1-7) 未知キーは ON", isSystemOn({ sys_norms: false }, "sys_unknown") === true);
  check("ss(1-8) settings が null／undefined は ON", isSystemOn(null, "sys_norms") && isSystemOn(undefined, "sys_norms"));
  check("ss(1-9) 他キーの false は影響しない", isSystemOn({ sys_backs: false }, "sys_norms") === true);
  check("ss(1-10) 既存の settings_json キー（okuri_mode 等）が混在しても ON/OFF は sys_* だけで決まる", isSystemOn({ okuri_mode: "flat", biz_cutoff_hm: "06:00", sys_bonus: false }, "sys_bonus") === false && isSystemOn({ okuri_mode: "flat" }, "sys_bonus") === true);

  // (2) SECTION_KEYS
  const secs = Object.keys(SECTION_KEYS);
  check("ss(2-1) 出し分けの節は 17（plan-board 4・plan-editor 4・comp-sections 4・norm-config／deduction／products back／products pt／mine）", secs.length === 17, secs.join(","));
  check("ss(2-2) 各節のキーは SYSTEM_KEYS の要素のみ・空なし", secs.every((s) => { const ks = SECTION_KEYS[s as keyof typeof SECTION_KEYS]; return ks.length > 0 && ks.every((k) => (SYSTEM_KEYS as readonly string[]).includes(k)); }));
  check("ss(2-3) 9 キーとも少なくとも 1 節に現れる（隠す口の無い制度が無い）・★便 X13-H H-7（裁定412）: 売上歩合は各種バックに統一＝節の出し分けに使わない", SYSTEM_KEYS.filter((k) => k !== "sys_sales_rate").every((k) => secs.some((s) => (SECTION_KEYS[s as keyof typeof SECTION_KEYS] as readonly string[]).includes(k))));
  check("ss(2-4) ★歩合・バック節＝各種バックだけで出し分け（★便 X13-H H-7・裁定412: 売上歩合は読まない）", isSectionOn({ sys_backs: false }, "planEditorBacks") === false && isSectionOn({ sys_backs: true, sys_sales_rate: false }, "planEditorBacks") === true);
  check("ss(2-5) ★スライド節＝3 キー全 OFF で消える・1 つ ON で残る", isSectionOn({ sys_sales_slide: false, sys_point_slide: false, sys_points: false }, "planTabSlides") === false && isSectionOn({ sys_sales_slide: false, sys_point_slide: false }, "planTabSlides") === true);
  check("ss(2-6) 単キー節（mine ノルマ）＝sys_norms false で消える", isSectionOn({ sys_norms: false }, "mineNormCard") === false && isSectionOn({}, "mineNormCard") === true);
  check("ss(2-7) 全 ON（{}）で 17 節すべて描く", secs.every((s) => isSectionOn({}, s as keyof typeof SECTION_KEYS)));
  check("ss(2-8) 9 キー全 false で 17 節すべて消える", secs.every((s) => !isSectionOn(Object.fromEntries(SYSTEM_KEYS.map((k) => [k, false])), s as keyof typeof SECTION_KEYS)));
  check("ss(2-9) ラベル 9 語（STEP 3 と同一）", SYSTEM_KEYS.map((k) => SYSTEM_LABELS[k]).join("／") === "時給・最低保証／各種バック／売上歩合／ポイント制／売上スライド／ポイントスライド／ノルマ／精算調整・控除／達成ボーナス");

  // (3) systemUsageOf
  const u = systemUsageOf({
    castPlans: [
      { cast_id: "c1", overrides_json: { base: 3500 } },
      { cast_id: "c2", overrides_json: { honBack: 1500, jonaiBack: 700 } },
      { cast_id: "c3", overrides_json: { honBackMode: "rate", honBackRate: 50 } },
      { cast_id: "c4", overrides_json: {} },
      { cast_id: "c5", overrides_json: null },
      { cast_id: "c1", overrides_json: { dohanBack: 2000 } }, // 同じ cast の別期間行＝重複は 1
      { cast_id: "c6", overrides_json: { jonaiBackMode: "per_count", jonaiBack: 400 } },
    ],
    castNorms: [
      { cast_id: "c2", days_target: 10, dohan_target: 0, sales_target: 0, shimei_target: 0 },
      { cast_id: "c7", days_target: 0, dohan_target: 0, sales_target: 0, shimei_target: 0 }, // 全 0＝未使用
      { cast_id: "c8", days_target: null, dohan_target: null, sales_target: 100000, shimei_target: null },
      { cast_id: "c2", days_target: 5, dohan_target: 1, sales_target: 0, shimei_target: 0 }, // 同 cast 別 period＝1
    ],
  });
  check("ss(3-1) ★sys_hourly＝base の上書きを持つ cast 数（c1）", u.sys_hourly === 1, JSON.stringify(u));
  check("ss(3-2) ★sys_backs＝honBack／jonaiBack／dohanBack の上書き（c2・c1・c6＝3）", u.sys_backs === 3, JSON.stringify(u));
  check("ss(3-3) ★sys_sales_rate＝*BackMode='rate' か *BackRate（c3 のみ・c6 は per_count＝数えない）", u.sys_sales_rate === 1, JSON.stringify(u));
  check("ss(3-4) ★sys_norms＝目標 > 0 の行を持つ cast（c2・c8＝2・c7 は全 0）", u.sys_norms === 2, JSON.stringify(u));
  check("ss(3-5) cast 単位の器が無い 5 キーは常に 0", u.sys_points === 0 && u.sys_sales_slide === 0 && u.sys_point_slide === 0 && u.sys_penalties === 0 && u.sys_bonus === 0, JSON.stringify(u));
  check("ss(3-6) 9 キー全部が返る（欠けなし）", SYSTEM_KEYS.every((k) => typeof u[k] === "number"));
  const z = systemUsageOf({ castPlans: [], castNorms: [] });
  check("ss(3-7) 空入力は全 0", SYSTEM_KEYS.every((k) => z[k] === 0));
  const bad = systemUsageOf({ castPlans: [{ cast_id: "x", overrides_json: { base: "3500" } }], castNorms: [] });
  check("ss(3-8) 数値でない base（文字列）は数えない", bad.sys_hourly === 0);
  // ★X-13-21（便 X-13d-1）: プラン側の値でも数える（割当のみ・overrides なしのキャスト＝デモ 6 店の「使用中 0 名」の原因）
  const u2 = systemUsageOf({
    castPlans: [{ cast_id: "d1", plan_id: "p1", overrides_json: {} }, { cast_id: "d2", plan_id: "p2", overrides_json: {} }, { cast_id: "d3", plan_id: "p9", overrides_json: {} }],
    castNorms: [],
    plans: [
      { id: "p1", base: 3000, hon_back: 500, jonai_back: 0, dohan_back: 0, hon_back_mode: "per_count", jonai_back_mode: "per_count", sales_slide: [{ at: 1, wage: 1 }], point_slide: [] },
      { id: "p2", base: 0, hon_back: 0, jonai_back: 0, dohan_back: 0, hon_back_mode: "rate", jonai_back_mode: "per_count", sales_slide: [], point_slide: [{ at: 1, wage: 1 }] },
    ],
    components: [{ plan_id: "p1", kind: "achievement_bonus", is_active: true }, { plan_id: "p2", kind: "achievement_bonus", is_active: false }],
  });
  check("ss(3-9) ★X-13-21 プラン値: base>0 の plan に割当＝sys_hourly（d1）・hon_back>0＝sys_backs（d1）", u2.sys_hourly === 1 && u2.sys_backs === 1, JSON.stringify(u2));
  check("ss(3-10) ★X-13-21 プラン値: *_back_mode='rate'＝sys_sales_rate（d2）・sales_slide≠[]＝sys_sales_slide（d1）・point_slide≠[]＝sys_point_slide（d2）", u2.sys_sales_rate === 1 && u2.sys_sales_slide === 1 && u2.sys_point_slide === 1, JSON.stringify(u2));
  check("ss(3-11) ★X-13-21 プラン値: achievement_bonus（有効）の plan に割当＝sys_bonus（d1 のみ・p2 は無効）・無い plan_id（p9）は数えない・points／penalties は 0", u2.sys_bonus === 1 && u2.sys_points === 0 && u2.sys_penalties === 0, JSON.stringify(u2));
  check("ss(3-12) ★X-13-21 plans 省略＝従来どおり（overrides と norms だけ＝全 0）", JSON.stringify(systemUsageOf({ castPlans: [{ cast_id: "d1", plan_id: "p1", overrides_json: {} }], castNorms: [] })) === JSON.stringify(z));
}

async function main() {
  pureChecks();
  // (4) live の白名単と照合
  const db = new Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false } });
  await db.connect();
  const { rows } = await db.query(`select prosrc from pg_proc where pronamespace='public'::regnamespace and proname='set_store_profile'`);
  await db.end();
  const src: string = String(rows[0]?.prosrc ?? "").replace(/--.*$/gm, ""); // 行末コメントを落とす（0147 の ★1 コメントに '];' が含まれる）
  const m = src.match(/v_keys\s+text\[\]\s*:=\s*array\[([\s\S]*?)\];/);
  const live = m ? [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]) : [];
  const liveSys = live.filter((k) => k.startsWith("sys_"));
  check("ss(4-0) live の set_store_profile 白名単を読めた（76 キー＝★0192 の kiosk_person_idle_minutes＋★0190 の duty_gate＋★0191 の 5（店の割合・源泉の既定 2・釣銭準備金・締め日）＋★0187 の pay_discount_base（2026-10-29 手貼り・便 2）＋★0180 の okuri_flat_tiers（2026-10-27 手貼り）＋★0175 v2 の 26（便 ON-1 張替え＝sys_wage_cut_rule／bonus_tier_mode／sales_split／pt_rules_default／punch_* 9／service_rate_by_seat／pay_discount_rates／sys_drink_count_back／sales_subtotal_mode／sales_subtotal_includes_shimei／settlement_week_close_dow／settlement_pay_days_after／daily_pay_cap_tiers／sys_staff_discount／staff_discount_cap／sys_cast_register／kiosk_features／kiosk_idle_sec）＋従来 41＝★0173 の 5＝join_mode／cast_register_device／pay_fee_rates／trial_guarantee_days／default_plan_id＋★0172 の 3＝settlement_cycle／mid_pay／shift_auto_confirm_hours＋0147 の 20＋0151 の slide_apply＋0154 の settlement_presets＋0153 の customer_purpose／customer_retention_years＋0155 の ar_enabled＋0158 の okuri_base_amount＋★0164 の列側 7＝invoice_registered_on／pay_day／tax_inclusive_display／use_vip／use_counter／payment_methods／punch_methods）", live.length === 87 /* ★束 F（0291）: +pay_split・first_half_pay_day −daily_pay_cap_tiers（134）＝86→87 */ && live.includes("pay_split") && live.includes("first_half_pay_day") && !live.includes("daily_pay_cap_tiers") /* ★0210 版 3（2026-11-25 22:39）: first_visit_in_sales＝85→86 */ && live.includes("first_visit_in_sales") /* ★0201q（2026-11-18 手貼り）: sales_basis・sales_back_default_off＝83→85 */ && live.includes("sales_basis") && live.includes("sales_back_default_off") /* ★0201o（2026-11-18 手貼り）: reward_axis＝82→83 */ && live.includes("reward_axis") /* ★0201f（2026-11-13 手貼り）: mynumber_retention_years＝81→82 */ /* ★0201c（2026-11-12 手貼り）: 体入の 2 キー trial_wage・trial_back＝79→81 */ /* ★0201b（2026-11-12 手貼り）: 白名単から tax_inclusive_display と ar_enabled を外した＝81→79 */ /* ★0200（2026-11-10・裁定473）: +cast_register_scope（会計できる卓＝all／own）＝80→81 */ /* ★0199（2026-11-10 手貼り）: line_notify で 79→80 */ && live.includes("line_notify") /* ★0197（2026-11-06 手貼り）: punch_mode／register_window_before_min／register_window_after_min で 76→79 */ /* ★0192（2026-11-02）: kiosk_person_idle_minutes（M-49）＝75→76 */ /* ★0190 duty_gate（2026-10-30）＋★0191 の 5（kind_back_rate／withholding_default_cast／withholding_default_staff／cash_float_default／settlement_close_day）＝69→75 */ && live.includes("okuri_flat_tiers") && ["join_mode","cast_register_device","pay_fee_rates","trial_guarantee_days","default_plan_id"].every((k) => live.includes(k)) && ["settlement_cycle","mid_pay","shift_auto_confirm_hours"].every((k) => live.includes(k)) && ["invoice_registered_on","pay_day","use_vip","use_counter","payment_methods","punch_methods"].every((k) => live.includes(k)) && live.includes("okuri_base_amount") && live.includes("slide_apply") && live.includes("settlement_presets") && live.includes("customer_purpose") && live.includes("customer_retention_years") && !live.includes("ar_enabled") && !live.includes("tax_inclusive_display") /* ★0201b: 2 キーは白名単に無い */, `${live.length}: ${live.join(",")}`);
  const SYS_0175 = ["sys_wage_cut_rule", "sys_drink_count_back", "sys_staff_discount", "sys_cast_register"]; // ★0175 v2 の sys_* 4＝制度スイッチ（SYSTEM_KEYS）ではなく店設定（就業規則・ドリンク本数バック・スタッフ割引・キャストのレジ）＝便 ON-1 張替え
  check("ss(4-1) ★SYSTEM_KEYS 9 ＝ live 白名単の sys_* のうち 0175 の 4 を除いた 9（順序込み）・0175 の sys_* は 4 本ちょうど", JSON.stringify([...SYSTEM_KEYS]) === JSON.stringify(liveSys.filter((k) => !SYS_0175.includes(k))) && JSON.stringify(liveSys.filter((k) => SYS_0175.includes(k))) === JSON.stringify(SYS_0175), `lib=${SYSTEM_KEYS.join(",")} live=${liveSys.join(",")}`);
  check("ss(4-2) 白名単に setup_done／biz_type／billing_mode も居る（0147 の 12 キー）", ["setup_done", "biz_type", "billing_mode"].every((k) => live.includes(k)));

  if (fails.length) {
    console.log(`FAIL ${fails.length} 件 / pass ${pass}`);
    for (const f of fails) console.log(` - ${f}`);
    process.exit(1);
  }
  console.log(`verify:nox-store-systems ALL PASS (${pass} assertions)`);
  console.log("使う制度(裁定269): isSystemOn 欠損=ON／false のみ OFF・SECTION_KEYS 17 節・systemUsageOf 9 キー集計（cast_plan.overrides_json／cast_norms）・SYSTEM_KEYS＝live 白名単 sys_* 9");
}

main().catch((e) => { console.error("✗ 異常終了", e); process.exit(1); });
