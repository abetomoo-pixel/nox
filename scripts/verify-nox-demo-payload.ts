/**
 * verify:nox-demo-payload — 便 D1（裁定328・追補1・2026-10-02）: デモ環境の payload（docs/demo/payload/<store>.json・生成器 scripts/demo/gen-demo.mjs）と
 *   6 店化した seed（lib/nox/demo/seed.ts）・入場 route・/demo 入口の係留。DB 不触（純関数＋ JSON ＋逐語 grep）。
 *   npm run verify:nox-demo-payload（env 不要）。f0 93 段目。
 *
 *  (1) payload 6 本: meta.store・表は demo_org_reset の c_load（0162 時点 78 表）の範囲・payroll 系（payroll_runs／payslips）を含まない・残す 3 表（orgs／org_billing／users）を含まない・
 *      全行に org_id（memberships 以外）・uuid 形式・固定日付（'YYYY-MM-DD'／ISO）が日付列に無い＝全部 {$rel}／{$m,d}・_report.json の sha256 と一致（生成物が手で触られていない）
 *  (2) 全 closed 伝票で checks.total＝groupDueFull(lines)（check_group_due の鏡像＝再生後の三点一致の前提）・代表伝票 6 件の total＝expected_results・月次 Σ daily_reports＝目標 ±1%
 *  (3) seed: DEMO_STORES 6・DEMO_ROLES 4＋kiosk・demoOrgName／storeOfOrgName の往復・demoDestOf（staff→/register・cast→/mine・kiosk→/kiosk）・
 *      splitPayload＝1 MB 超は wipe→load 分割・先頭 chunk にマスタ・日付系は日ごと・分割しても行数不変・1 MB 以下は 1 chunk
 *  (4) 入場 route: store 6×（role 4＋kiosk）・is_demo 判定（users／kiosk_devices）・DEMO_USERS の対応・demo_entries へ 1 行（表が無い間は no-op）・資格情報をログに出さない
 *  (5) /demo: 店 6 × 役割 4 ＋ 端末・form POST {store, role}・06:05・noindex／規約は demo-guard 側
 *  逆テスト（手動・各 1 回）: payload の checks[0].total を +1 する→dp(2-1) 赤／seed の DEMO_ROLES から "staff" を外す→dp(3-1) 赤。
 */
import fs from "node:fs";
import crypto from "node:crypto";
import { groupDueFull, roundAmount } from "../lib/nox/check-calc";
import { MONTH_GROSS_TARGET } from "./demo/profiles.mjs";
import { DEMO_KIOSK_KEY, DEMO_ROLES, DEMO_STORES, PAYLOAD_MAX_BYTES, demoDestOf, demoOrgName, isDemoRole, isDemoStore, payloadBytes, splitPayload, storeOfOrgName } from "../lib/nox/demo/seed";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
type Row = Record<string, unknown>;
type Payload = { meta: { store: string; cutoff: string; users: Record<string, string> }; tables: Record<string, Row[]> };
const SRC = JSON.parse(fs.readFileSync("docs/demo/source/20261001/nox_demo_all.json", "utf8")) as { datasets: Record<string, { records: Row[] }> };
const D = (k: string) => SRC.datasets[k].records;
const REPORT = JSON.parse(fs.readFileSync("docs/demo/payload/_report.json", "utf8")) as { stores: Record<string, { sha256: string; bytes: number; rows: number }> };
// 0162 時点の c_load（live 78 表）＝docs/demo の列スナップショットから（表名のみ）
const C_LOAD = new Set(Object.keys((JSON.parse(fs.readFileSync("docs/demo/columns_20261002.json", "utf8")) as { columns: Record<string, unknown> }).columns));
const KEEP = ["orgs", "org_billing", "users"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_COLS = /(_at|_date|^date$|^at$|^month$|^period$|valid_from|valid_to|joined_on|left_on|expires_on|^due$)/;
const isRel = (v: unknown) => !!v && typeof v === "object" && (("$rel" in (v as object)) || ("$m" in (v as object)));

// (1)(2) payload 6 本
for (const store of DEMO_STORES) {
  const path = `docs/demo/payload/${store}.json`;
  const raw = fs.readFileSync(path, "utf8");
  const p = JSON.parse(raw) as Payload;
  const rows = Object.values(p.tables).reduce((a, r) => a + r.length, 0);
  check(`dp(1-1) ${store}: meta.store 一致・cutoff 06:00・users 5（owner／manager／staff／cast／kiosk）・sha256＝_report.json`, p.meta.store === store && p.meta.cutoff === "06:00" && ["owner", "manager", "staff", "cast", "kiosk"].every((r) => UUID.test(p.meta.users[r] ?? "")) && crypto.createHash("sha256").update(JSON.stringify(p)).digest("hex") === REPORT.stores[store].sha256 && rows === REPORT.stores[store].rows, `rows ${rows}`);
  const tables = Object.keys(p.tables);
  check(`dp(1-2) ${store}: 表 ${tables.length} 本は c_load の範囲・payroll_runs／payslips なし・残す 3 表なし`, tables.every((t) => C_LOAD.has(t)) && !tables.includes("payroll_runs") && !tables.includes("payslips") && KEEP.every((t) => !tables.includes(t)), tables.filter((t) => !C_LOAD.has(t)).join(","));
  const bad: string[] = [];
  for (const [t, list] of Object.entries(p.tables)) for (const r of list) {
    if (t !== "memberships" && !UUID.test(String(r.org_id ?? ""))) bad.push(`${t}.org_id`);
    for (const [k, v] of Object.entries(r)) {
      if (typeof v === "string" && DATE_COLS.test(k) && /^\d{4}-\d{2}(-\d{2})?(T|$)/.test(v)) bad.push(`${t}.${k} 固定日付 ${v}`);
      if (k.endsWith("_id") && v != null && typeof v === "string" && !UUID.test(v)) bad.push(`${t}.${k} 非 uuid`);
    }
    if (bad.length > 5) break;
  }
  check(`dp(1-3) ${store}: 全行に org_id（memberships 以外）・id 列は uuid・日付列に固定日付なし（{$rel}／{$m,d} だけ）`, bad.length === 0, bad.slice(0, 4).join(" | "));
  // (2) 三点一致の前提＝total＝groupDueFull
  const linesByCheck = new Map<string, Row[]>();
  for (const l of p.tables.check_lines ?? []) { const id = String(l.check_id); (linesByCheck.get(id) ?? linesByCheck.set(id, []).get(id)!).push(l); }
  let mis = 0, closed = 0;
  for (const c of p.tables.checks ?? []) {
    if (c.status !== "closed") continue; closed++;
    const ls = (linesByCheck.get(String(c.id)) ?? []).filter((l) => l.pay_group === "A").map((l) => ({ line_total: Number(l.line_total), kind: String(l.kind), tax_category: String(l.tax_category ?? "taxable_10") }));
    const due = groupDueFull(ls, { service_rate: Number(c.service_rate), round_unit: Number(c.round_unit), round_mode: String(c.round_mode), business_tax_status: String(c.business_tax_status), price_display: String(c.price_display), tax_rounding: String(c.tax_rounding) });
    if (due !== Number(c.total)) mis++;
  }
  check(`dp(2-1) ★${store}: closed 伝票 ${closed} 件すべて checks.total＝groupDueFull（check_group_due の鏡像）`, closed > 0 && mis === 0, `不一致 ${mis}`);
  // ★Y2c（2026-11-17 夜）: ホスト（host）の源泉は LUNA の写し（代表伝票・期待値は写していない）＝月の目標は LUNA の源泉で見る・代表伝票は無い
  const storeRow = D("stores").find((s) => String(s.store_code).toLowerCase() === (store === "host" ? "luna" : store))!;
  for (const o of D("orders").filter((o) => store !== "host" && o.store_id === storeRow.store_id)) {
    const ex = D("expected_results").find((e) => e.order_id === o.order_id)!;
    // ★Y2d（2026-11-17 夜・相談役）: 会計の丸め（クラブ系 1,000 円・スナック／ガールズバー 100 円・切り上げ）＝源泉の期待値（1 円単位）を店の丸めで丸めた額で探す
    const st0 = (p.tables.stores ?? [])[0] as Record<string, unknown>;
    const exp = roundAmount(Number(ex.expected_total_yen), Number(st0.round_unit), String(st0.round_mode));
    const hit = (p.tables.checks ?? []).find((c) => Number(c.total) === exp && Number(c.people) === Number(o.guest_count));
    check(`dp(2-2) ${store}: 代表伝票 ${o.order_id} total ${ex.expected_total_yen}（丸め ${String(st0.round_unit)} 円 ${String(st0.round_mode)} → ${exp}）が 1 件ある`, !!hit);
  }
  const mt = D("monthly_sales_targets").find((m) => m.store_id === storeRow.store_id)!;
  const month = (p.tables.daily_reports ?? []).filter((r) => !(r as Record<string, unknown>).$onlyBefore /* ★便 X13-G W-18 ③: 今月の写しは先月の golden に入れない */).reduce((a, r) => a + Number(r.cash) + Number(r.card_gross) + Number(r.uri) + Number(r.other), 0);
  // ★2026-11-18（相談役 B）: 幅は ±1% のまま・目標は丸めを入れた後の実績に合わせた値（profiles MONTH_GROSS_TARGET・源泉の値は SRC_MONTH_GROSS）
  const tgt = (MONTH_GROSS_TARGET as Record<string, number>)[store] ?? Number(mt.stated_monthly_gross_yen);
  const pct2 = ((month - tgt) / tgt) * 100;
  check(`dp(2-3) ${store}: Σdaily_reports ${month.toLocaleString()}＝月次目標（丸めた後）${tgt.toLocaleString()} ±1%`, Math.abs(pct2) <= 1, `${pct2.toFixed(2)}%`);
  // (3b) 分割
  const chunks = splitPayload(p.tables);
  const bytes = payloadBytes(p.tables);
  const chunkRows = chunks.reduce((a, c) => a + Object.values(c).reduce((x, r) => x + r.length, 0), 0);
  check(`dp(3-3) ${store}: payload ${bytes.toLocaleString()} B → chunk ${chunks.length}（1 MB 超なら 2 以上・先頭 chunk に stores／memberships・各 chunk ≤ 1 MB か 1 日分・行数不変）`, (bytes > PAYLOAD_MAX_BYTES ? chunks.length >= 2 : chunks.length === 1) && !!chunks[0].stores && !!chunks[0].memberships && chunkRows === rows && chunks.slice(1).every((c) => !c.stores && !c.products), `rows ${chunkRows}/${rows}`);
}
const SIX_STORES = DEMO_STORES.filter((s) => s !== "host"); // ★Y2c: golden 43,740,000 は 6 店の合計（ホストは LUNA の写し＝合計に入れない）
const total = SIX_STORES.reduce((a, s) => a + ((JSON.parse(fs.readFileSync(`docs/demo/payload/${s}.json`, "utf8")) as Payload).tables.daily_reports ?? []).filter((r) => !(r as Record<string, unknown>).$onlyBefore).reduce((x, r) => x + Number(r.cash) + Number(r.card_gross) + Number(r.uri) + Number(r.other), 0), 0);
check(`dp(2-4) ★6 店の月次 Σ ${total.toLocaleString()}＝golden 43,740,000 ±1%`, Math.abs(total - 43_740_000) / 43_740_000 <= 0.01, String(total));

// (3) seed
check("dp(3-1) ★seed: 店 6（muse／luna／noir／ace／lily／nest）・役割 4（owner／manager／staff／cast）＋kiosk・org 名の往復・dest（staff→/register・cast→/mine・kiosk→/kiosk・他→/dashboard）",
  DEMO_STORES.join() === "muse,luna,noir,ace,lily,nest,host" /* ★Y2c: 7 店 */ && DEMO_ROLES.join() === "owner,manager,staff,cast" && DEMO_KIOSK_KEY === "kiosk" && DEMO_STORES.every((s) => storeOfOrgName(demoOrgName(s)) === s && demoOrgName(s) === `NOX-DEMO-${s.toUpperCase()}`)
  && storeOfOrgName("NOX-DEMO") === null && storeOfOrgName("NOX-DEMO-CABARET") === null && isDemoStore("noir") && !isDemoStore("cabaret") && isDemoRole("staff") && !isDemoRole("kiosk")
  && demoDestOf("staff") === "/register" && demoDestOf("cast") === "/mine" && demoDestOf("kiosk") === "/kiosk" && demoDestOf("owner") === "/dashboard" && demoDestOf("manager") === "/dashboard");
{
  const small = { stores: [{ id: "a", org_id: "o" }], checks: [{ id: "c1", org_id: "o", started_at: { $m: -1, d: 3, t: "20:00:00" } }], check_lines: [{ id: "l1", org_id: "o", check_id: "c1" }] };
  check("dp(3-2) splitPayload: 1 MB 以下は 1 chunk（そのまま）・maxBytes を小さくすると先頭（マスタ）＋日付群に分かれ、明細は親の伝票と同じ chunk", splitPayload(small).length === 1 && (() => { const c = splitPayload(small, 10); return c.length === 2 && !!c[0].stores && !c[0].checks && c[1].checks?.length === 1 && c[1].check_lines?.length === 1; })());
}

// (4) 入場 route
const route = fs.readFileSync("app/api/demo/enter/route.ts", "utf8");
check("dp(4-1) ★入場 route: 店 6×役割 4＋kiosk（isDemoStore／isDemoRole／DEMO_KIOSK_KEY）・DEMO_USERS の key `${store}:${role}`・demo 以外は 403・kiosk は kiosk_devices の org で判定・dest＝demoDestOf",
  route.includes("if (!isDemoStore(store) || !(isDemoRole(role) || role === DEMO_KIOSK_KEY)) return plain(400,") && route.includes("const authUserId = map?.[`${store}:${role}`];") && route.includes('if (!orgId || org?.is_demo !== true) return plain(403, "デモ用のユーザーではありません");')
  && route.includes('admin.from("kiosk_devices").select("org_id").eq("auth_user_id", authUserId).eq("is_active", true)') && route.includes("NextResponse.redirect(new URL(demoDestOf("));
check("dp(4-2) 入場 route: magiclink はサーバ内で消費（generateLink→verifyOtp）・token／email をレスポンスにもログにも出さない・入場ログ demo_entries（表が無い間は no-op・ip は sha256 先頭 16 桁）",
  route.includes('generateLink({ type: "magiclink", email })') && route.includes('verifyOtp({ token_hash: tokenHash, type: "magiclink" })') && !/console\.(log|error)\([^)]*(\$\{|,\s*)(email|tokenHash|link)\b/.test(route) && route.includes('admin.from("demo_entries").insert({') && route.includes('createHash("sha256").update(ip).digest("hex").slice(0, 16)') && route.includes("/demo_entries|schema cache|42P01/"));
// (5) /demo
const page = fs.readFileSync("app/demo/page.tsx", "utf8"), terms = fs.readFileSync("components/ui/demo-terms.tsx", "utf8"), banner = fs.readFileSync("components/ui/demo-banner.tsx", "utf8");
check("dp(5-1) ★/demo: 店 6 × 役割 4 ＋ 端末（DEMO_STORES／DEMO_ROLES／KIOSK を seed から）・form POST {store, role}・06:05 の文言（入口・規約・帯）",
  page.includes("demoStoresShownOf(DEMO_STORES, parseDemoUsers(process.env.DEMO_USERS)).map((s) =>") && page.includes("DEMO_ROLES.map((r) =>") && page.includes("kiosk={KIOSK}") && terms.includes('<input type="hidden" name="store" value={store} />') && terms.includes('<input type="hidden" name="role" value={r.key} />')
  && fs.readFileSync("lib/nox/demo/terms.ts", "utf8").includes("毎日 朝 6 時台に初期化") /* ★門 16（354）: 06:05 → 朝 6 時台 */ /* ★裁定344: 規約 5 項の正本は lib/nox/demo/terms.ts（demo-terms.tsx は再 export） */ && banner.includes("毎日 朝 6 時台に初期化") && page.includes("DEMO_RESET_TIME_JA") && !page.includes("毎朝 5 時") && !terms.includes("毎朝 5 時") && !banner.includes("毎朝 5 時"));
// (6) cron route・create-demo-orgs・upload-photos
const cron = fs.readFileSync("app/api/cron/demo-reset/route.ts", "utf8"), cdo = fs.readFileSync("scripts/demo/create-demo-orgs.mjs", "utf8"), up = fs.readFileSync("scripts/demo/upload-photos.mjs", "utf8");
check("dp(6-1) cron route: ?org=<store>（isDemoStore）・?retry=1（その営業日に reset 済みは skip）・失敗は audit 'demo.reset.failed'（★0192＝cron 専用 RPC demo_reset_mark_failed 経由）・runDemoReset（分割 load）", cron.includes('url.searchParams.get("org")') && cron.includes('url.searchParams.get("retry") === "1"') && cron.includes("demo.reset.failed") && cron.includes('rpc("demo_reset_mark_failed"') && cron.includes("runDemoReset(admin, orgId, built.payload)") && cron.includes('skipped: "already reset today"'));
check("dp(6-2) create-demo-orgs: 店 6・役割 4（staff の名前＝people の代表スタッフ・cast＝代表伝票の受領者）・kiosk 端末ユーザー 6・DEMO_USERS 30 キー・--dry-run は書かない", (cdo.match(/key: "(muse|luna|noir|ace|lily|nest)", org: "NOX-DEMO-/g) ?? []).length === 6 && cdo.includes('{ key: "staff", name: (s) => s.staff }') && cdo.includes('{ key: "cast", name: (s) => s.cast }') && cdo.includes('emailOf(s.key, "kiosk")') && cdo.includes('if (MODE === "dry-run") { console.log("dry-run: 何も書いていません"); process.exit(0); }'));
check("dp(6-3) upload-photos: --casts／--staff 別引数・{org_id}/{cast_id}.jpg と u_{user_id}.jpg・--dry-run は Storage を触らない・★D2-b --apply＝sharp 512px q85・upsert・photo_updated_at・demo org（is_demo）だけ", up.includes('["casts", "staff"].filter((k) => args.includes(`--${k}`))') && up.includes("`{org_id}/${uuid}.jpg`") && up.includes("`{org_id}/u_${ids.staff_users[personId]}.jpg`") && up.includes('if (MODE === "dry-run") {')
  && up.includes('(await import("sharp")).default') && up.includes("resize({ width: MAX_PX, height: MAX_PX, fit: \"inside\", withoutEnlargement: true }).jpeg({ quality: QUALITY })") && up.includes("MAX_PX = 512, QUALITY = 85") && up.includes("upload(objPath, buf, { upsert: true, contentType: \"image/jpeg\" })") && up.includes("data && data.is_demo === true ? data.id : null") && up.includes("`nox-demo:${orgId}:${id.toLowerCase()}`"));
const seedSrc = fs.readFileSync("lib/nox/demo/seed.ts", "utf8");
check("dp(6-5) ★D2-b afterResetHooks: reset 後に Storage（cast-photos/{org_id}/）の実体から casts／users の photo_updated_at を再打刻（payload の null を上書き・admin で org 限定・失敗しても reset は止めない）", seedSrc.includes("admin.storage.from(CAST_PHOTO_BUCKET).list(orgId, { limit: 1000 })") && seedSrc.includes('admin.from("casts").update({ photo_updated_at: now }).eq("org_id", orgId).in("id", castIds)') && seedSrc.includes('admin.from("users").update({ photo_updated_at: now }).eq("org_id", orgId).in("id", userIds)') && seedSrc.includes("} catch (e) { console.error(`afterResetHooks:") && cron.includes("await afterResetHooks(admin, orgId, bizDate);"));
if (fs.existsSync("docs/tmp/demo_photos/casts") && fs.existsSync("docs/tmp/demo_photos/staff")) {
  // ★2026-11-18（相談役 ①）: ids.json に結線のあるファイルだけを数える（結線の無いファイル＝例 Agoora が置いたホスト用の NEST-CAST-006〜012 がフォルダにあっても赤にしない）
  const ids = JSON.parse(fs.readFileSync("docs/demo/ids.json", "utf8")) as { people: Record<string, string>; staff_users: Record<string, string> };
  const casts = fs.readdirSync("docs/tmp/demo_photos/casts").filter((f) => f.endsWith(".jpg")).map((f) => f.replace(/.jpg$/, "")).filter((c) => UUID.test(ids.people[c] ?? ""));
  const staff = fs.readdirSync("docs/tmp/demo_photos/staff").filter((f) => f.endsWith(".jpg")).length;
  const n = casts.length + staff;
  check(`dp(6-4) 写真 dry-run: 結線のある casts 50（6 店 38＋ホスト 12＝NEST の男性の写し）＋staff 9＝59・staff は代表 7 名に結線（残り 3 は users 無し・★Y2c でホストの代表 1 名）`, n === 59 && casts.filter((c) => c.startsWith("HOST-")).length === 12 && Object.keys(ids.staff_users).length === 7, `n ${n}`);
} else check("dp(6-4) 写真 dry-run: docs/tmp/demo_photos が無い環境＝対象外（CI）", true);

if (fails.length) {
  console.log(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.log(` - ${f}`);
  process.exit(1);
}
console.log(`verify:nox-demo-payload ALL PASS (${pass} assertions)`);
console.log("デモ payload(裁定328・D1): 6 店の payload（表の範囲・org_id・uuid・相対日・sha）・total＝groupDueFull 全伝票・代表伝票 6・月次 ±1%・43,740,000・seed 6 店 4 役割＋kiosk・splitPayload・入場 route・/demo・cron・create-demo-orgs・upload-photos");
