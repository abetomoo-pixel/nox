/*
 * verify:nox-n2-1203 — 束 N2（12/3）の束 S（mig 0272）と client の直し。DB 不触（純関数＋mig の本文の逐語＋ファイルを読むだけ）。
 *  1 収蔵 0272（単一トランザクション・begin の直後に lock_timeout・確定の文は最後の 1 つ・関数 7 本と列 1・新しい関数／表／ポリシーを作らない・ACL は最後の文のまま）
 *  2 61 料金の解決で無効のランクの行を外す（mig の 1 行）
 *  3 177 端末のみはソフトでも断る（mig の 1 行を外へ・decidePunch の順・打刻の設定の説明）／176 「使う」に戻す時に本人のスマホを黙って ON にしない
 *    ★177 追補（裁定588）: 3 択「本人のスマホからも」×判定方法「店の端末のみ」の食い違いを店舗設定と打刻の設定の両方に赤の 1 行（n2(3-7)〜(3-9)）
 *  4 280 申請 3 つに店の設定の柵（drink_claim・punch_correction_request は 'on' だけ・reservation_request は 'off' で断る＝mine-settings.ts の既定と同じ）と和文
 *  5 250／249 納付の記録に監査と記録の時の額（課金の柵は入れない＝正本 B(e)）
 *  6 333 set_pricing_rule の VIP チャージの席種の柵（開卓の関数・料金の解決の席の扱いは変えない）
 *  7 140 商品の一括登録のカンマ割れ／254 提出対象だけの時はマイナンバーを読まない順／147 旧いカード手数料の率を送り返さない
 *  ・お金の式（lib/nox/pay.ts・payroll の計算）は読まない。権限の判定は断る向きの柵だけ（RLS・auth_* は変えない＝mig に policy／auth_ の作り直しが無い事を見る）
 */
import fs from "node:fs";
import { parseProductBulk, PRODUCT_BULK_SPLIT_PRICE, PRODUCT_BULK_TOO_MANY_CELLS } from "../lib/nox/product-bulk";
import { castPunchMethodsOf, castPunchOffOf } from "../lib/nox/store/ops-profile";
import { decidePunch, evaluateGeofence } from "../lib/nox/punch/geofence";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { MINE_SETTINGS_DEFAULT, mineSettingsOf } from "../lib/nox/store/mine-settings";
import { PUNCH_CONFLICT_TEXT_PUNCH_RULES, PUNCH_CONFLICT_TEXT_STORE_PROFILE, punchChoiceConflictOf } from "../lib/nox/punch/choice-conflict";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 300)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const MIG = src("supabase/migrations/0272_bundle_s.sql").replace(/\r/g, "");
const L = MIG.split("\n");
const fnBody = (name: string) => { const i = MIG.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`); const a = MIG.indexOf("AS $function$", i); return MIG.slice(a + 13, MIG.indexOf("$function$", a + 13)); };

// 1
check("n2(1-1) 収蔵 0272＝begin;／commit; 1 回ずつ・begin の直後に lock_timeout・commit; が最後の文",
  L.filter((l) => l === "begin;").length === 1 && L.filter((l) => l === "commit;").length === 1 && L[L.indexOf("begin;") + 1] === "set local lock_timeout = '10s';" && L.filter((l) => l.trim() !== "").at(-1) === "commit;");
const NAMES = ["pricing_resolve_core", "punch_self_impl", "drink_claim_submit", "punch_correction_request", "reservation_request", "reservation_request_guest", "withholding_payment_record", "set_pricing_rule"]; // ★版 2: reservation_request_guest
check("n2(1-2) 作り直しは 8 本だけ（CREATE OR REPLACE）・新しい関数／表／ポリシー／auth_ の作り直しは無い・列は withholding_payments に 1 本",
  NAMES.every((n) => MIG.split(`CREATE OR REPLACE FUNCTION public.${n}(`).length === 2) && (MIG.match(/CREATE OR REPLACE FUNCTION/g) ?? []).length === 8
  && !/create (table|policy)|drop (table|policy|function)|alter policy|function public\.auth_/i.test(MIG)
  && (MIG.match(/^alter table /gm) ?? []).length === 1 && MIG.includes("alter table public.withholding_payments add column recorded_withholding bigint;"));
check("n2(1-3) ACL は最後の文のまま（内部専用 2 本は authenticated を外す・公開 5 本は public, anon を外して authenticated に戻す）",
  MIG.includes("revoke execute on function public.pricing_resolve_core(uuid, timestamp with time zone, text, text, uuid, uuid) from public, anon, authenticated, service_role;")
  && MIG.includes("revoke execute on function public.punch_self_impl(uuid, text, jsonb, boolean) from public, anon, authenticated;")
  && ["drink_claim_submit(uuid, uuid, integer)", "reservation_request(uuid, uuid, timestamp with time zone, text)", "reservation_request_guest(uuid, text, integer, timestamp with time zone, text)", "withholding_payment_record(text, text, date)"].every((s) => MIG.includes(`grant execute on function public.${s} to authenticated;`))
  && MIG.includes("grant execute on function public.punch_correction_request(uuid, uuid, date, text, timestamp with time zone, text) to authenticated, service_role;"));
check("n2(1-4) 公開の 6 本は冒頭の null の柵を持つ（auth_org_id() is null／v_org is null）", ["drink_claim_submit", "punch_correction_request", "reservation_request", "reservation_request_guest", "set_pricing_rule", "withholding_payment_record"].every((n) => /if (public\.auth_org_id\(\) is null|v_org is null)/.test(fnBody(n))));

// 2 61
check("n2(2-1) 61 料金の解決は無効のランクの行を外す（1 行）・席・区分の条件は今のまま", fnBody("pricing_resolve_core").includes("and (r.rank_id  is null or exists (select 1 from public.cast_ranks cr where cr.id = r.rank_id and cr.is_active))")
  && fnBody("pricing_resolve_core").includes("and (r.seat_kind is null or r.seat_kind = v_seat)"));

// 2b ★版 2（A・教訓52 の鏡像）: ランクの条件の写しが料金の解決の外に無い＝ランクを渡すのは指名の 2 本と見込み（pricing_resolve）だけで全部 pricing_resolve_core を通る・開卓／延長／席の移動は rank null・延長のメニューは rank null の行だけ
{
  const m187 = src("supabase/migrations/0187_cash_ext_menu.sql"), m231 = src("supabase/migrations/0231_kiosk_cast_stage.sql"), m259 = src("supabase/migrations/0259_vip_ext_332_fn_after154.sql"), m130 = src("supabase/migrations/0130_ruling118_vip_charge_billing_unit.sql");
  check("n2(2-2) 61 鏡像：指名料（check_set_nominations・check_shimei_add）は v_cast.rank_id を pricing_resolve_core へ・見込みの pricing_resolve も core へ＝無効のランクの行は同じく外れる",
    m231.split("v_chk.store_id, v_chk.started_at, v_fee_kind, v_seat_kind, v_cast.rank_id);").length === 3 && m130.includes("p_fee_kind, p_seat_kind, p_rank_id, p_category_id);"));
  check("n2(2-3) 61 鏡像：開卓（set・extension・dohan・vip_charge）・延長指名・席の移動は rank null で呼ぶ・延長のメニュー ext_menu_build は r.rank_id is null の行だけ（延長にランクの行は作れない＝set_pricing_rule の 'bad rank'）",
    ["'set',        v_seat.kind, null, p_category_id);", "'extension',  v_seat.kind, null, p_category_id);", "'dohan',      v_seat.kind, null, p_category_id);", "'vip_charge', v_seat.kind, null, p_category_id);", "v_chk.store_id, v_chk.started_at, 'ext_shimei', v_seat_kind, null);", "'set', 'VIP', null, v_chk.category_id);", "'vip_charge', 'VIP', null, v_chk.category_id);"].every((x) => m259.includes(x))
    && m187.includes("     and (r.rank_id is null)\n") && fnBody("set_pricing_rule").includes("if p_fee_kind not in ('hon_shimei','jonai_shimei') then\n      raise exception 'bad rank';"));
}

// 3 177／176
{
  const b = fnBody("punch_self_impl");
  const iTerm = b.indexOf("  if v_term or v_mode = 'tablet' then raise exception 'terminal_only'; end if;"), iEnf = b.indexOf("  if coalesce(v_st.punch_enforce, false) then");
  check("n2(3-1) 177 端末のみの断りはハードの外に 1 か所（ソフトでも断る）", iTerm > 0 && iEnf > iTerm && b.split("raise exception 'terminal_only'").length === 2);
  const STORE = { lat: 35.69, lng: 139.70, radius: 100, allowIp: ["203.0.113.5"] }, IN = { lat: 35.6905, lng: 139.7003, ip: "198.51.100.9", accuracy: 20 };
  const k = (enf: boolean) => { const d = decidePunch(enf, "tablet", evaluateGeofence("tablet", STORE, IN), "理由"); return d.kind === "blocked" ? d.code : d.kind; };
  check("n2(3-2) 177 decidePunch：tablet はソフトでもハードでも terminal_only（理由でも通さない）・gps のソフトは今のまま ok", k(false) === "terminal_only" && k(true) === "terminal_only"
    && decidePunch(false, "gps", evaluateGeofence("gps", STORE, { ...IN, lat: 35.8 }), null).kind === "ok");
  check("n2(3-3) 177 打刻の設定の説明に「店の端末のみ」はソフトでも打刻できない事", src("app/(manage)/master/punch-rules-panel.tsx").includes("判定方法が「店の端末のみ」の時はソフトでも本人のスマホから打刻できない"));
  const dev = { self: false, kiosk: true, cast_kiosk: true, proxy: false }, any = { self: true, kiosk: true, cast_kiosk: true, proxy: false };
  const offD = castPunchMethodsOf(false, dev, true), offA = castPunchMethodsOf(false, any, true);
  check("n2(3-4) 176 「使う」に戻す時は「使わない」の前の self を保つ（端末だけの店は端末だけ・スマホからもの店はスマホからも）・渡さない呼び方は今のまま self ON",
    castPunchOffOf(offD) && castPunchMethodsOf(true, offD, true, dev.self).self === false && castPunchMethodsOf(true, offA, true, any.self).self === true && castPunchMethodsOf(true, offD, true).self === true);
  const sp = src("app/(manage)/master/store-profile-panel.tsx");
  check("n2(3-5) 176 店舗設定：使わないにする前の self を控え、使うに戻す時に渡す（読み込んだ時に使わないの店は false）",
    sp.includes("const selfBeforeOff = useRef(false);") && sp.includes("if (v !== \"on\") selfBeforeOff.current = form.ops.punch_methods.self;") && sp.includes("castPunchMethodsOf(v === \"on\", form.ops.punch_methods, undefined, v === \"on\" ? selfBeforeOff.current : undefined)"));
  // ★177 追補（裁定588）: 食い違いの赤の 1 行（判定のソフト／ハードは問わない＝0272 ★2 はソフトでも断る）
  const C = (punchMode: string | null, selfOn: boolean | null, restrictMode: string | null) => punchChoiceConflictOf({ punchMode, selfOn, restrictMode });
  check("n2(3-7) 177 食い違い＝打刻する店（punch_mode が store でない）∧ 本人のスマホ ON ∧ 判定方法 tablet だけ",
    C("punch", true, "tablet") && C(null, true, "tablet") && !C("store", true, "tablet") && !C("punch", false, "tablet") && !C("punch", null, "tablet")
    && ["gps", "ip", "either", "both", null].every((m) => !C("punch", true, m)));
  const sp7 = src("app/(manage)/master/store-profile-panel.tsx"), pr7 = src("app/(manage)/master/punch-rules-panel.tsx");
  check("n2(3-8) 177 店舗設定：判定方法（保存済み）を読み、3 択の今の値と食い違う時に赤の 1 行（保存は止めない）",
    sp7.includes("punch_methods, punch_restrict_mode\").eq(\"id\", storeSel).single();") && sp7.includes("punchChoiceConflictOf({ punchMode: form.punch_mode, selfOn: form.ops.punch_methods.self, restrictMode: restrictModeSaved })")
    && sp7.includes('<p data-punch-conflict="store-profile" style={{ margin: "0 0 10px", fontSize: 12.5, color: "var(--bad)", lineHeight: 1.7 }}>{PUNCH_CONFLICT_TEXT_STORE_PROFILE}</p>'));
  check("n2(3-9) 177 打刻の設定：店舗設定の 3 択（保存済み）を読み、判定方法の今の値と食い違う時に赤の 1 行・字は両方とも「本人のスマホからは打刻できません」と直し方",
    pr7.includes("punch_require_shift, punch_methods, settings_json\").eq(\"id\", storeSel).single();") && pr7.includes("punchChoiceConflictOf({ punchMode: choiceSaved.punchMode, selfOn: choiceSaved.selfOn, restrictMode: form.mode })")
    && pr7.includes('<p data-punch-conflict="punch-rules" style={{ margin: "0 0 8px", fontSize: 12.5, color: "var(--bad)", lineHeight: 1.7 }}>{PUNCH_CONFLICT_TEXT_PUNCH_RULES}</p>')
    && PUNCH_CONFLICT_TEXT_STORE_PROFILE.includes("本人のスマホからは打刻できません") && PUNCH_CONFLICT_TEXT_PUNCH_RULES.includes("本人のスマホからは打刻できません") && PUNCH_CONFLICT_TEXT_PUNCH_RULES.includes("「店の端末（キオスク）だけ」"));
}

// 4 280
check("n2(4-1) 280 drink_claim_submit は drink_claim が 'on' の店だけ（キーの無い店は OFF＝mine-settings の既定）",
  fnBody("drink_claim_submit").includes("if (select s.settings_json->>'drink_claim' from public.stores s where s.id = v_crow.store_id) is distinct from 'on' then raise exception 'drink claim disabled'; end if;") && MINE_SETTINGS_DEFAULT.drink_claim === false && mineSettingsOf({ drink_claim: true }).drink_claim === false);
check("n2(4-2) 280 punch_correction_request は本人の申請だけ柵（オーナー・店長の入力は今のまま）・'on' の店だけ",
  fnBody("punch_correction_request").includes("if not v_mgr and (select s.settings_json->>'punch_correction_request' from public.stores s where s.id = v_cast.store_id) is distinct from 'on' then raise exception 'punch correction disabled'; end if;") && MINE_SETTINGS_DEFAULT.punch_correction_request === false);
check("n2(4-3) 280 reservation_request は 'off' の店だけ断る（キーの無い店は ON）",
  fnBody("reservation_request").includes("if (select s.settings_json->>'reservation_request' from public.stores s where s.id = p_store_id) = 'off' then raise exception 'reservation request disabled'; end if;") && MINE_SETTINGS_DEFAULT.reservation_request === true && mineSettingsOf({ reservation_request: "off" }).reservation_request === false);
check("n2(4-3b) ★版 2 280 reservation_request_guest も 'off' の店は断る（reservation_request と同じ式・キーの無い店は ON）",
  fnBody("reservation_request_guest").includes("if (select s.settings_json->>'reservation_request' from public.stores s where s.id = p_store_id) = 'off' then raise exception 'reservation request disabled'; end if;"));
check("n2(4-4) 280・333 の断りの和文", ["drink claim disabled", "punch correction disabled", "reservation request disabled", "vip seat required"].every((e) => rpcErrJa(e) !== e && !/[a-z]{4,}/.test(rpcErrJa(e))),
  ["drink claim disabled", "punch correction disabled", "reservation request disabled", "vip seat required"].map((e) => rpcErrJa(e)));

// 5 250／249
{
  const b = fnBody("withholding_payment_record");
  check("n2(5-1) 250 納付の記録は監査を書く・249 記録の時の額を残す（withholding_monthly_summary の同じ月・区分）・owner 限定と重複の断りは今のまま",
    b.includes("perform public.audit_log_write('withholding_payment_record', 'withholding_payments:' || v_id::text, null,") && b.includes("from public.withholding_monthly_summary() s")
    && b.includes("insert into public.withholding_payments (org_id, target_month, tax_category, paid_on, recorded_by, recorded_withholding)") && b.includes("if v_role <> 'owner' then raise exception 'forbidden'; end if;") && b.includes("raise exception 'already recorded';"));
  check("n2(5-2) 250 課金の柵は入れない（正本 B(e)＝給与の清算はゲートなし・決め）", !b.includes("billing_writable_of") && src("docs/NOX_課金ゲート対象_v1.md").includes("withholding_payment_record"));
}

// 6 333
check("n2(6-1) 333 set_pricing_rule は VIP チャージの有効な行を席種 VIP だけに（無効の行は通す）・開卓の関数は 0272 に無い",
  fnBody("set_pricing_rule").includes("if p_fee_kind = 'vip_charge' and p_is_active and p_seat_kind is distinct from 'VIP' then raise exception 'vip seat required'; end if;") && !MIG.includes("public.check_open("));

// 7 140／254／147
{
  const r1 = parseProductBulk('c,商品,ドリンク,"1,480",300');
  const r2 = parseProductBulk("ドリンク,ウーロン茶,ドリンク,1,480");
  const r3 = parseProductBulk("ドリンク,ウーロン茶,ドリンク,1,480,300");
  const r4 = parseProductBulk("c,商品,ドリンク,800,,");
  check("n2(7-1) 140 \"1,480\" は 1 つの欄（価格 1480・原価 300）", r1.items.length === 1 && r1.items[0].price === 1480 && r1.items[0].cost === 300, r1);
  check("n2(7-2) 140 カンマで割れた価格は行の誤り・黙って価格 1 にしない（5 欄＝価格 1〜3 桁・原価 3 桁で原価が大きい／6 欄目に字）・原価が価格より小さい普通の行は通す",
    r2.items.length === 0 && r2.errors.length === 1 && r2.errors[0].includes(PRODUCT_BULK_SPLIT_PRICE) && r3.items.length === 0 && r3.errors[0]?.includes(PRODUCT_BULK_TOO_MANY_CELLS)
    && parseProductBulk("c,商品,ドリンク,800,300").items[0]?.cost === 300 && parseProductBulk('c,商品,ドリンク,"500",600').items[0]?.cost === 600, { r2, r3 });
  check("n2(7-3) 140 行末の空の欄だけの「,」は今までどおり通す・タブ区切りは今のまま", r4.items.length === 1 && r4.items[0].price === 800 && parseProductBulk("グラス\tハイボール\tドリンク\t1,480\t200").items[0]?.price === 1480);
  const rt = src("app/api/payroll/tax-report-csv/route.ts");
  const iSkip = rt.indexOf("if (onlyTargets && !isTaxReportTarget(sum.gross)) continue;"), iMyn = rt.indexOf('admin.rpc("get_cast_mynumber"');
  check("n2(7-4) 254 提出対象だけの時は、対象外の人のマイナンバーを読む前に飛ばす", iSkip > 0 && iMyn > iSkip);
  const pb = src("app/(manage)/master/pricing/pricing-board.tsx");
  check("n2(7-5) 147 税設定の保存で旧い率を送り返さない（null）・引数は 7 つのまま・旧い率が残る店だけ 1 行",
    pb.includes("const surRate: number | null = null;") && (pb.match(/p_card_surcharge_rate: surRate,/g) ?? []).length === 1 && pb.includes('data-old-surcharge="1"') && !pb.includes("const surRate = taxSavedSur;"));
}

if (fails.length) { console.error(`verify:nox-n2-1203 NG ${fails.length}件\n- ${fails.join("\n- ")}`); process.exit(1); }
console.log(`verify:nox-n2-1203 OK ${pass} checks（束 N2 版 2＝束 S の mig 0272 と client の直し）`);
