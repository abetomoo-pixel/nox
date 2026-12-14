// ★夜間便 N7-4（裁定276・277・2026-09-18）→ ★裁定328（便 D1・2026-10-02）: デモ org の種＝payload JSON（docs/demo/payload/<店コード>.json）を
//   営業日 bizDate 基準に直し、service role で demo_org_reset(p_org_id, p_payload, p_mode) を呼ぶ（サーバ専用・route と cron が共用）。
//   payload JSON の形（生成器 scripts/demo/gen-demo.mjs と対・旧「録画」と同形）:
//     { meta: { cutoff: '06:00', store: 'muse', users: { owner: '<payload 内の users.id>', manager: …, staff: …, cast: …, kiosk: '<auth user id の仮>' },
//              ids: { '<source_id>': '<uuid>' } }, tables: { <表名>: [<行 … 日付は {$rel} か {$m, d}>] } }
//   ★店は 6（MUSE／LUNA／NOIR／ACE／LILY／NEST＝org 名 NOX-DEMO-<CODE>）・役割は 4（owner／manager／staff／cast）＋kiosk（端末ユーザー）。
//   ★id の付け替え: payload の uuid は org ごとに決定的に写像（sha1 v5 風）＝ID 固定（毎回同じ）・他 org と衝突しない。
//     payload の users.id（meta.users）は demo org の実ユーザー（役割で対応）へ写す＝users は demo_org_reset が残す 3 表の 1 つ。
//   ★payload が 1 MB（裁定277-4）を超えるときは wipe → load を日付群ごとに分けて順に呼ぶ（器＝RPC は不変・D1-2）。
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { prewipeDemoOrg } from "@/lib/nox/demo/prewipe"; // ★M-122
import { payloadIssuesOf, payloadIssuesLabelOf } from "./payload-check"; // ★2026-11-18（相談役 B）
import { shiftPayload } from "./dateshift";
import { parseDemoUsers } from "./session";
import { CAST_PHOTO_BUCKET } from "../cast-photo";
import { createClient as createSbClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { computePayrollDraft } from "../payroll/core";
import { payslipsOfDraft } from "../payroll/finalize-payslips";
import { prevPeriodOf } from "../payroll/list-periods";
import { mig0208On, mig0210On, mig0214On, hourlyBandsOn } from "../rules-0175/flag"; // ★相談役 11/25 の便 I【I3】（VESPER の見本）

export const DEMO_STORES = ["muse", "luna", "noir", "ace", "lily", "nest", "host"] as const; // ★Y2c（2026-11-17 夜）: 7 店目＝ホスト（架空 CLUB VESPER）
export type DemoStore = (typeof DEMO_STORES)[number];
/** 互換名（旧 route／suite が業態キーで参照していた定数＝店コード 6 に置換） */
export const DEMO_BIZ_TYPES = DEMO_STORES;
export type DemoBiz = DemoStore;
export const DEMO_STORE_LABEL: Record<DemoStore, { name: string; biz: string; desc: string }> = {
  muse: { name: "SNACK MUSE", biz: "スナック" /* ★2026-11-18（相談役 B）: 業態を店名に */, desc: "セット・ボトルキープ・つまみ・指名（併用スライド）" }, // ★348 追補2（便 N1014 B-4）: 業態キャバクラ（店名は不変）
  luna: { name: "CLUB LUNA", biz: "キャバクラ・標準", desc: "指名・同伴・セット・延長・報酬率スライド" }, // ★Y2b（2026-11-17 夜）
  noir: { name: "CLUB NOIR", biz: "キャバクラ・VIP 専用料金", desc: "VIP 席の料金表・ランク別指名料・売掛" },
  ace: { name: "CLUB ACE", biz: "キャバクラ・売上スライド", desc: "VIP 加算・売上スライド時給・売掛" },
  lily: { name: "Girls Bar LILY", biz: "ガールズバー", desc: "カウンター・チャージ・キャストショット" },
  nest: { name: "BAR NEST", biz: "バー" /* ★2026-11-18（相談役 B） */, desc: "テーブルチャージ・商品会計・スタッフバック" }, // ★348 追補2（B-4）: 業態スナック（店名は不変）
  host: { name: "CLUB VESPER", biz: "ホストクラブ", desc: "本指名・場内・同伴・ヘルプのドリンクバック・お客様の売掛" }, // ★Y2c（2026-11-17 夜）: 業態の設定はキャバクラ（ホストの業態は mig が要る） // ★348 追補2（B-4）: 業態スナック（店名は不変）
};
export const DEMO_ROLES = ["owner", "manager", "staff", "cast"] as const;
export type DemoRole = (typeof DEMO_ROLES)[number];
export const DEMO_ROLE_LABEL: Record<DemoRole, { label: string; desc: string; dest: string }> = {
  owner: { label: "オーナー", desc: "すべての画面・設定・給与", dest: "/dashboard" },
  manager: { label: "店長", desc: "レジ・シフト・日報・キャスト", dest: "/dashboard" },
  staff: { label: "スタッフ", desc: "レジ・打刻の代行・日報", dest: "/register" },
  cast: { label: "キャスト", desc: "マイページ・希望シフト・ランキング", dest: "/mine" },
};
/** 端末（kiosk）＝役割ではなく店ごとの固定端末ユーザー（328 追補1 ⑤・kiosk_devices と結線） */
export const DEMO_KIOSK_KEY = "kiosk";
export const DEMO_ORG_PREFIX = "NOX-DEMO-";
export const RESET_INTERVAL_MIN = 10;
export const RESET_TIMEOUT_MS = 8_000;
export const PAYLOAD_MAX_BYTES = 1_000_000; // 裁定277-4: 1 org＝payload 1 MB 以下（超えたら分割して load）
export const DEMO_RESET_TIME_JA = "毎日 朝 6 時台"; // ★門 16（354）: 初期化の cron は 06:05 起動だが終わる時刻は日で違う＝分まで書かない // ★328 追補1 ①: 営業日切替（cutoff 06:00）の後

export const demoOrgName = (store: DemoStore): string => `${DEMO_ORG_PREFIX}${store.toUpperCase()}`;
/** 'NOX-DEMO-MUSE' → 'muse'（対応表に無ければ null） */
export function storeOfOrgName(name: string | null | undefined): DemoStore | null {
  if (!name || !name.startsWith(DEMO_ORG_PREFIX)) return null;
  const k = name.slice(DEMO_ORG_PREFIX.length).toLowerCase();
  return (DEMO_STORES as readonly string[]).includes(k) ? (k as DemoStore) : null;
}
/** 互換名 */
export const bizOfOrgName = storeOfOrgName;
export const isDemoRole = (v: string): v is DemoRole => (DEMO_ROLES as readonly string[]).includes(v);
export const isDemoStore = (v: string): v is DemoStore => (DEMO_STORES as readonly string[]).includes(v);
/** 入場後の初期画面（328 追補1 ③: staff はレジ） */
export const demoDestOf = (role: DemoRole | typeof DEMO_KIOSK_KEY): string => (role === DEMO_KIOSK_KEY ? "/kiosk" : DEMO_ROLE_LABEL[role].dest);

export const payloadPath = (store: DemoStore): string => path.join(process.cwd(), "docs", "demo", "payload", `${store}.json`);
/** 互換名 */
export const recordingPath = payloadPath;

export type Recording = { meta?: { cutoff?: string; store?: string; users?: Record<string, string>; ids?: Record<string, string> }; tables?: Record<string, Record<string, unknown>[]> } & Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** payload の uuid → org ごとに決定的な uuid（v5 風・sha1）。同じ payload を複数 org に載せても PK が衝突しない・毎回同じ（ID 固定） */
export function remapUuid(orgId: string, id: string): string {
  const h = createHash("sha1").update(`nox-demo:${orgId}:${id.toLowerCase()}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0")}${h.slice(18, 20)}-${h.slice(20, 32)}`;
}

export type BuildOk = { ok: true; biz: DemoStore; payload: Record<string, Record<string, unknown>[]>; tables: number; rows: number };
export type BuildErr = { ok: false; status: 403 | 503; error: string; skip?: true }; // ★2026-11-19 夜（相談役 ①）: skip＝DEMO_USERS に店の鍵が無い（消さずに止めた）＝cron は失敗にせず「飛ばした店」として返す

/**
 * payload JSON → demo_org_reset の p_payload。
 *   userIdByRole: demo org の users.id（役割→id）。payload の meta.users の id をこれへ写す（無ければその値は写像せず＝load で 'org mismatch'／FK に落ちる）。
 *   ★kiosk_devices.auth_user_id は users ではなく auth ユーザー id＝meta.users.kiosk と userIdByRole.kiosk（auth user id）で写す。
 */
export function buildPayloadFromRecording(orgId: string, bizDate: string, rec: Recording, userIdByRole: Record<string, string> = {}): BuildOk | BuildErr {
  const tables = (rec.tables ?? Object.fromEntries(Object.entries(rec).filter(([k, v]) => k !== "meta" && Array.isArray(v)))) as Record<string, Record<string, unknown>[]>;
  if (!tables || Object.keys(tables).length === 0) return { ok: false, status: 503, error: "録画なし" };
  const cutoff = rec.meta?.cutoff && /^\d{2}:\d{2}$/.test(rec.meta.cutoff) ? rec.meta.cutoff : "06:00";
  const userMap = new Map<string, string>();
  for (const [role, recId] of Object.entries(rec.meta?.users ?? {})) if (userIdByRole[role] && UUID_RE.test(recId)) userMap.set(recId.toLowerCase(), userIdByRole[role]);
  const mapId = (v: string): string => userMap.get(v.toLowerCase()) ?? remapUuid(orgId, v);
  const shifted = shiftPayload(tables, bizDate, cutoff);
  const out: Record<string, Record<string, unknown>[]> = {};
  let rows = 0;
  for (const [table, list] of Object.entries(shifted)) {
    out[table] = list.map((r) => {
      const o: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(r)) {
        if (k === "org_id") o[k] = orgId;
        else if (typeof v === "string" && UUID_RE.test(v)) o[k] = mapId(v);
        // ★裁定343（0170・便 W5-2b）: uuid[] 列（comp_plans.slide_rank_ids＝cast_ranks.id の配列）も同じ写像で付け替える（素通しだと reset 後に誰も対象にならない）
        else if (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && UUID_RE.test(x))) o[k] = (v as string[]).map((x) => mapId(x));
        // ★便 X13-G live: 店設定（settings_json）の中の ID（default_plan_id 等＝1 段目の文字列）も同じ写像（素通しだと reset 後に既定プランが見つからない）
        else if (k === "settings_json" && v && typeof v === "object" && !Array.isArray(v)) o[k] = Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([kk, vv]) => [kk, typeof vv === "string" && UUID_RE.test(vv) ? mapId(vv) : vv]));
        else o[k] = v;
      }
      return o;
    });
    rows += list.length;
  }
  const store = (rec.meta?.store && isDemoStore(rec.meta.store) ? rec.meta.store : "luna") as DemoStore;
  return { ok: true, biz: store, payload: out, tables: Object.keys(out).length, rows };
}

/** org を admin で引き、店の payload JSON を読んで payload を組む。無ければ 503「録画なし」・demo でなければ 403 */
export async function buildPayload(admin: SupabaseClient, orgId: string, bizDate: string): Promise<BuildOk | BuildErr> {
  const { data: org } = await admin.from("orgs").select("id, name, is_demo").eq("id", orgId).maybeSingle();
  if (!org || org.is_demo !== true) return { ok: false, status: 403, error: "デモ環境のみ実行できます" };
  const store = storeOfOrgName(org.name as string);
  if (!store) return { ok: false, status: 503, error: "録画なし（店を判定できません）" };
  const p = payloadPath(store);
  if (!fs.existsSync(p)) return { ok: false, status: 503, error: "録画なし" };
  let rec: Recording;
  try { rec = JSON.parse(fs.readFileSync(p, "utf8")) as Recording; } catch { return { ok: false, status: 503, error: "録画なし（JSON を読めません）" }; }
  // demo org の users（役割→users.id）＝payload の meta.users と役割で対応させる。役割は env DEMO_USERS（店:役割→auth user id）から引く
  const userIdByRole: Record<string, string> = {};
  const envMap = parseDemoUsers(process.env.DEMO_USERS);
  // ★2026-11-19 朝（相談役 ③の調べ）: env DEMO_USERS があるのにこの店の鍵（`${store}:…`）が 1 つも無い＝消すと load が 'org mismatch' で落ちて店が空のまま（11/19 06:35 の再試行がホストを消した）→ 消す前に失敗で返す（env の無い手元の検査は前のまま）
  if (envMap && !Object.keys(envMap).some((k) => k.startsWith(`${store}:`))) return { ok: false, status: 503, error: `DEMO_USERS に ${store} の鍵がありません（消さずに止めました）`, skip: true };
  if (envMap) {
    const { data: users } = await admin.from("users").select("id, auth_user_id").eq("org_id", orgId);
    for (const role of DEMO_ROLES) {
      const auid = envMap[`${store}:${role}`];
      const u = auid ? (users ?? []).find((x) => x.auth_user_id === auid) : null;
      if (u) userIdByRole[role] = u.id as string;
    }
    const kioskAuth = envMap[`${store}:${DEMO_KIOSK_KEY}`];
    if (kioskAuth) userIdByRole[DEMO_KIOSK_KEY] = kioskAuth; // kiosk_devices.auth_user_id（auth user id そのもの）
  }
  const built = buildPayloadFromRecording(orgId, bizDate, rec, userIdByRole);
  return built.ok ? { ...built, biz: store } : built;
}

/** env DEMO_USERS の解釈＝session.ts（Edge の middleware と共用・★D2-b で移動・互換のため再 export） */
export { parseDemoUsers } from "./session";

// ── ★D1-2: payload の分割（1 MB 超は日付群ごとに load を分ける・器＝RPC は不変）──
/** 伝票・日次系（日付で切れる表）。それ以外（マスタ・当日のライブ状態を含む全表）は先頭の chunk にまとめる */
export const DATED_TABLES: readonly string[] = ["checks", "check_lines", "check_nominations", "check_cast_backs", "check_seats", "payments", "receivables", "ar_collections", "punches", "shifts", "attendance", "daily_reports", "stock_logs", "staff_punches", "receipt_issues"]; // ★便 P173（0174 ★6）: staff_punches（biz_date）・★便 X13-G W-18 ⑤: receipt_issues は親の伝票と同じ日（先頭の塊だと伝票より先に入って FK 違反）
export const payloadBytes = (p: Record<string, unknown[]>): number => Buffer.byteLength(JSON.stringify(p));
/**
 * 行の「日付群キー」＝checks は id・明細系は check_id で親の日に付ける・日次系は自分の日付列。
 * 日付は shift 後（実値）でも前（{$rel}／{$m,d}）でも文字列化して比較するだけ（同じ日なら同じキー）。
 */
function dayKeyOf(table: string, row: Record<string, unknown>, checkDay: Map<string, string>): string {
  const d = (v: unknown): string => (v && typeof v === "object" ? JSON.stringify(v) : String(v ?? "")).slice(0, 32);
  if (table === "checks") return d(row.started_at);
  if (["check_lines", "check_nominations", "check_cast_backs", "check_seats", "payments", "receipt_issues"].includes(table)) return checkDay.get(String(row.check_id)) ?? "";
  if (table === "receivables") return row.check_id ? (checkDay.get(String(row.check_id)) ?? d(row.created_at)) : d(row.created_at);
  if (table === "ar_collections" || table === "staff_punches") return d(row.biz_date); // ★便 P173: staff_punches も日付群
  if (table === "punches") return d(row.punched_at);
  if (table === "shifts" || table === "attendance") return d(row.date);
  if (table === "daily_reports") return d(row.biz_date);
  if (table === "stock_logs") return d(row.at);
  return "";
}
/** payload → [先頭 chunk（マスタ＋日付なし行）, 日付群 chunk…]。各 chunk ≤ maxBytes を目標（1 日分が超えるときはその日だけで 1 chunk） */
export function splitPayload(payload: Record<string, Record<string, unknown>[]>, maxBytes = PAYLOAD_MAX_BYTES): Record<string, Record<string, unknown>[]>[] {
  if (payloadBytes(payload) <= maxBytes) return [payload];
  const head: Record<string, Record<string, unknown>[]> = {};
  const byDay = new Map<string, Record<string, Record<string, unknown>[]>>();
  const checkDay = new Map<string, string>();
  for (const r of payload.checks ?? []) checkDay.set(String(r.id), dayKeyOf("checks", r, checkDay));
  for (const [t, rows] of Object.entries(payload)) {
    if (!DATED_TABLES.includes(t)) { head[t] = rows; continue; }
    for (const r of rows) {
      const k = dayKeyOf(t, r, checkDay);
      if (!k) { (head[t] ??= []).push(r); continue; }
      const g = byDay.get(k) ?? {}; (g[t] ??= []).push(r); byDay.set(k, g);
    }
  }
  const chunks: Record<string, Record<string, unknown>[]>[] = [head];
  let cur: Record<string, Record<string, unknown>[]> = {}; let curBytes = 2;
  const flush = () => { if (Object.keys(cur).length) chunks.push(cur); cur = {}; curBytes = 2; };
  for (const k of [...byDay.keys()].sort()) {
    const g = byDay.get(k)!; const b = payloadBytes(g);
    if (curBytes + b > maxBytes && curBytes > 2) flush();
    for (const [t, rows] of Object.entries(g)) (cur[t] ??= []).push(...rows);
    curBytes += b;
  }
  flush();
  return chunks;
}

export type ResetResult = { ok: true; mode: "all" | "wipe+load"; chunks: number; result: unknown } | { ok: false; error: string };

/** demo_org_reset: payload が 1 MB 以下なら 'all' 1 回（RESET_TIMEOUT_MS 超は 'wipe'→'load'）。超えるなら 'wipe' → 分割した 'load' を順に */
export async function runDemoReset(admin: SupabaseClient, orgId: string, payload: Record<string, Record<string, unknown>[]>): Promise<ResetResult> {
  // ★2026-11-18（相談役 B）: 消す前に payload の形を確かめる（全行の鍵・NOT NULL の null・id の重なり）＝合わなければ消さずに失敗で返す（11/17 の LUNA＝wipe の後の load で落ちて店が空のまま）
  const issues = payloadIssuesOf(payload);
  if (issues.length) return { ok: false, error: `payload check: ${payloadIssuesLabelOf(issues)}` };
  // ★M-122（2026-11-09）: wipe の前に c_wipe に無い表を子から親へ消す（availability_terms.updated_by → memberships の no-action FK で 11/09 ACE が 500）。DDL なし＝route 側
  const pre = await prewipeDemoOrg(admin, orgId);
  if (!pre.ok) return { ok: false, error: `prewipe ${pre.table}: ${pre.error}` };
  const call = (mode: "all" | "wipe" | "load", p: Record<string, unknown[]> | null) => admin.rpc("demo_org_reset", { p_org_id: orgId, p_payload: p, p_mode: mode });
  const chunks = splitPayload(payload);
  if (chunks.length === 1) {
    const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), RESET_TIMEOUT_MS));
    const first = await Promise.race([call("all", payload), timeout]);
    if (first !== "timeout") {
      if (first.error) return { ok: false, error: first.error.message };
      return { ok: true, mode: "all", chunks: 1, result: first.data };
    }
  }
  const w = await call("wipe", null);
  if (w.error) return { ok: false, error: `wipe: ${w.error.message}` };
  const results: unknown[] = [w.data];
  for (let i = 0; i < chunks.length; i++) {
    const l = await call("load", chunks[i]);
    if (l.error) return { ok: false, error: `load ${i + 1}/${chunks.length}: ${l.error.message}` };
    results.push(l.data);
  }
  return { ok: true, mode: "wipe+load", chunks: chunks.length, result: results };
}

export type DemoFinalizeStore = { store: string; status: "finalized" | "skipped" | "failed"; castCount?: number; ms: number; reason?: string };
export type AfterResetResult = { lane?: { availability: number; terms: number; vipChecks: number; reason?: string }; /* ★裁定451 ①／454（デモデータ便） */ ver2?: DemoOpenVer2Result; /* ★門 17（482） */ canon?: { plans: number; bands: number; tiers: number; reason?: string }; closedDays?: { stores: number; shifts: number; wishes: number; reason?: string }; photos: { casts: number; users: number }; payroll: { period: string; stores: DemoFinalizeStore[]; ms: number; reason?: string }; fine?: { status: "added" | "skipped" | "failed"; reason?: string; ms: number }; host?: DemoHostSamplesResult };

/**
 * 再生後の後処理（裁定276-4）:
 *   ★D2-b（328 追補4・2026-10-08）写真の再打刻＝payload の casts.photo_updated_at は null（写真の有無は DB 列＝null で「写真なし」）なので、
 *     reset のたびに Storage（cast-photos/{org_id}/）に実体がある cast／user の photo_updated_at を now() に戻す（実体は wipe で消えない・users は残る 3 表だが同じ式で揃える）。
 *     admin（service）で casts／users を直接 update＝RPC set_*_photo_updated_at は本人／自店の authz（デモの cron にはセッションが無い）。
 *   給与の正規経路（payroll_run_create→payroll_finalize）＝D2-c（報酬参考 13,648,300 の突合）。
 */
/** ★Y2b: 追加したキャスト（scripts/demo/profiles.mjs EXTRA_CASTS）の写真の写し元＝[追加の名前, 写し元の名前]（LUNA）。名前は店の中で重ならない */
export const DEMO_PHOTO_CLONES: readonly (readonly [string, string])[] = [["ひまり", "なな"], ["つばさ", "かれん"], ["ゆず", "りお"], ["しずく", "あかり"], ["あいり", "れいな"], ["るり", "かれん"], ["ここな", "りお"], ["みゆ", "あかり"]];
export async function afterResetHooks(admin: SupabaseClient, orgId: string, _bizDate: string): Promise<AfterResetResult> {
  const out: AfterResetResult = { photos: { casts: 0, users: 0 }, payroll: { period: prevPeriodOf(_bizDate.slice(0, 7)), stores: [], ms: 0 } };
  try {
    const { data: objs, error } = await admin.storage.from(CAST_PHOTO_BUCKET).list(orgId, { limit: 1000 });
    if (error || !objs) return out;
    const castIds: string[] = [], userIds: string[] = [];
    for (const o of objs) {
      const m = /^(u_)?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jpg$/i.exec(o.name);
      if (!m) continue;
      (m[1] ? userIds : castIds).push(m[2]);
    }
    // ★Y2b（2026-11-17 夜）: 追加したキャストに写真が無ければ写し元（同じ会社の同じ店のキャスト）の写真を複写する（reset の中の書込・1 回複写すれば以後は wipe で消えない）
    for (const [to, from] of DEMO_PHOTO_CLONES) {
      const { data: cs } = await admin.from("casts").select("id, name").eq("org_id", orgId).in("name", [to, from]);
      const toId = (cs ?? []).find((c) => c.name === to)?.id as string | undefined, fromId = (cs ?? []).find((c) => c.name === from)?.id as string | undefined;
      if (!toId || !fromId || castIds.includes(toId) || !castIds.includes(fromId)) continue;
      const { error: eCp } = await admin.storage.from(CAST_PHOTO_BUCKET).copy(`${orgId}/${fromId}.jpg`, `${orgId}/${toId}.jpg`);
      if (!eCp) castIds.push(toId);
    }
    const now = new Date().toISOString();
    if (castIds.length) {
      const { data } = await admin.from("casts").update({ photo_updated_at: now }).eq("org_id", orgId).in("id", castIds).select("id");
      out.photos.casts = data?.length ?? 0;
    }
    if (userIds.length) {
      const { data } = await admin.from("users").update({ photo_updated_at: now }).eq("org_id", orgId).in("id", userIds).select("id");
      out.photos.users = data?.length ?? 0;
    }
  } catch (e) { console.error(`afterResetHooks: ${e instanceof Error ? e.message : String(e)}`); }
  // ★裁定451 ①／454（デモデータ便・2026-11-05）: c_load に無い表（availability／availability_terms）と FK の順で payload に載せられない列（checks.ext_rule_id）を reset 後に admin で置く
  try { out.lane = await demoLaneHooksFor(admin, orgId); } catch (e) { out.lane = { availability: 0, terms: 0, vipChecks: 0, reason: e instanceof Error ? e.message : String(e) }; console.error(`afterResetHooks(lane): ${out.lane.reason}`); }
  // ★門 17（482・案 A・相談役 12/14 夕の決め 1）: 録画の伝票は開卓の関数を通らない＝延長の決まりの版が表の既定 1 になる。デモの会社の開いた伝票だけ版 2（check_open 0303 と同じ）にそろえる。
  //   一緒にそろえるのは free_nom_back（店の値＝check_open と同じ形・null と true は給与で同じ扱い＝動きは変わらない）だけ。閉じた伝票は触らない。vip_ext_snap・first_visit・set_price_mode・time_end は触らない（今の録画では違いが出ない＝当てる形_門17 4-5）。
  out.ver2 = await demoOpenChecksVer2For(admin, orgId).catch((e) => ({ stores: 0, checks: 0, firstVisitOpen: 0, reason: e instanceof Error ? e.message : String(e) }));
  // ★X-13-13（便 X-13b・2026-10-08）: 先月分を正規経路で確定（payroll_run_create → computePayrollDraft（owner 文脈）→ payroll_finalize（service））。
  //   冪等＝その店×先月に finalized／paid の run があれば skip（reset は payroll_runs を wipe するため毎回作り直す）。失敗 org は audit 'demo.finalize.failed' に理由・写真 hook も reset も止めない。
  //   owner 文脈＝demo owner の magiclink をサーバ内で消費（入場 route と同じ・メールは送らない）。報酬参考との差は 328 追補6 の仕様差。
  // ★2026-11-17（相談役 5・demo-frozen）: 帯と W 別規定は前月の締めの前に入れる（旧＝締めの後＝MUSE の凍結に同伴の帯のバックが入らず、計算し直した値と 2,087／4,574／8,567 円ずれた）
  // ★便 ON-2（裁定418 CANON 型・2026-10-26）: reward_axis='pay_rate' のプラン（デモ MUSE）に同伴バックの時間帯（plan_rate_bands）と W 別規定（plan_norm_tiers）を入れる＝c_load に無い表（0175 v2 の新表）
  out.canon = await demoCanonBandsFor(admin, orgId).catch((e) => ({ plans: 0, bands: 0, tiers: 0, reason: e instanceof Error ? e.message : String(e) }));
  // ★相談役 11/25 の便 I【I3】（案 A）: 公開デモ CLUB VESPER（NOX-DEMO-HOST）に 4 つの見本（初回料金・時間帯の時給のプラン・ランクの出勤の時刻・休憩の打刻 ON）を入れる。
  //   先月の確定の前（凍結の明細と DB から計算し直した額をそろえる）。人のお金は 1 円も動かさない（帯のプランは人 0・新人のランクは人 0・休憩の行は入れない）。失敗しても reset は成功扱い。
  out.host = await demoHostSamplesFor(admin, orgId).catch((e) => ({ firstVisit: 0, plans: 0, bands: 0, ranks: 0, breakPunch: false, reason: e instanceof Error ? e.message : String(e) }));
  out.payroll = await finalizePrevMonthForDemo(admin, orgId, _bizDate).catch((e) => ({ period: prevPeriodOf(_bizDate.slice(0, 7)), stores: [], ms: 0, reason: e instanceof Error ? e.message : String(e) }));
  // ★便 SH-UI-c2 C2-5（2026-10-23）: デモ ACE のひなの＝当月の遅刻の日に罰金 1 件（遅刻 ¥2,000＝店設定の精算プリセット「遅刻」と同額・source settlement・target_shift_id＝その日の確定シフト）
  //   payload には入れない（payroll_runs は正規経路＝payroll_run_create で当月の draft run を作り payroll_adjustment_add）。他の 5 店は無し。失敗しても reset は成功扱い（fine.status に理由）。
  out.fine = await demoLateFineForAce(admin, orgId, _bizDate).catch((e) => ({ status: "failed" as const, reason: e instanceof Error ? e.message : String(e), ms: 0 }));
  // ★便 NR-1 B⑤（裁定428 候補・2026-10-26）: 定休日の曜日に入った shifts／shift_wishes を落とす（payload の日付は {$rel}＝曜日は reset 日で決まるため生成器では落とせない）。全デモ店・admin・失敗しても reset は成功扱い
  out.closedDays = await demoDropClosedDayShifts(admin, orgId, _bizDate).catch((e) => ({ stores: 0, shifts: 0, wishes: 0, reason: e instanceof Error ? e.message : String(e) }));
  return out;
}

/** ★便 ON-2: CANON 型の店（reward_axis='pay_rate' のプラン）＝同伴バック 30／20／15%（20:00〜20:30／20:35〜21:00／21:05〜22:00・伝票の開始時刻）と W 別規定 3 段を plan ごとに入れ直す（デモ reset の後処理・既存行は消してから） */
export const CANON_DOHAN_BANDS: readonly { from_min: number; to_min: number; value_rate: number }[] = [{ from_min: 1200, to_min: 1230, value_rate: 30 }, { from_min: 1235, to_min: 1260, value_rate: 20 }, { from_min: 1265, to_min: 1320, value_rate: 15 }];
export const CANON_NORM_TIERS: readonly { week_days_min: number; week_days_max: number; days_required: number; hours_required: number }[] = [{ week_days_min: 1, week_days_max: 2, days_required: 6, hours_required: 30 }, { week_days_min: 3, week_days_max: 4, days_required: 12, hours_required: 60 }, { week_days_min: 5, week_days_max: 7, days_required: 18, hours_required: 90 }];
export async function demoCanonBandsFor(admin: SupabaseClient, orgId: string): Promise<NonNullable<AfterResetResult["canon"]>> {
  const out = { plans: 0, bands: 0, tiers: 0 };
  // ★Y2b（2026-11-17 夜）: CANON の帯と規定は MUSE の型＝MUSE の会社だけ（LUNA も報酬率のプランを持つ＝旧は全部の報酬率のプランに入れていた）
  const { data: org } = await admin.from("orgs").select("name").eq("id", orgId).maybeSingle();
  if ((org as { name?: string } | null)?.name !== "NOX-DEMO-MUSE") return out;
  const { data: plans, error } = await admin.from("comp_plans").select("id, store_id").eq("org_id", orgId).eq("reward_axis", "pay_rate");
  if (error) throw new Error(`comp_plans: ${error.message}`);
  const ids = ((plans ?? []) as { id: string; store_id: string }[]);
  if (ids.length === 0) return out;
  out.plans = ids.length;
  for (const t of ["plan_rate_bands", "plan_norm_tiers"] as const) { const { error: eDel } = await admin.from(t).delete().in("plan_id", ids.map((p) => p.id)); if (eDel) throw new Error(`${t} delete: ${eDel.message}`); }
  const bands = ids.flatMap((p) => CANON_DOHAN_BANDS.map((b, i) => ({ org_id: orgId, store_id: p.store_id, plan_id: p.id, target: "dohan_back", from_min: b.from_min, to_min: b.to_min, value_amount: null, value_rate: b.value_rate, priority: 100 + i, is_active: true })));
  const tiers = ids.flatMap((p) => CANON_NORM_TIERS.map((t) => ({ org_id: orgId, store_id: p.store_id, plan_id: p.id, ...t })));
  const { error: eB } = await admin.from("plan_rate_bands").insert(bands); if (eB) throw new Error(`plan_rate_bands: ${eB.message}`);
  const { error: eT } = await admin.from("plan_norm_tiers").insert(tiers); if (eT) throw new Error(`plan_norm_tiers: ${eT.message}`);
  out.bands = bands.length; out.tiers = tiers.length;
  return out;
}

/** ★相談役 11/25 の便 I【I3】（案 A＝入れ直しの後処理で足す・payload は変えない・mig なし）: 公開デモ CLUB VESPER（NOX-DEMO-HOST）の 4 つの見本の値。検査（verify:nox-demo-host-samples）が pin する。 */
export const DEMO_HOST_ORG = "NOX-DEMO-HOST";
/** 初回料金：区分「初回」（印 first_visit）・セットの行 1 名 2,000 円・60 分・税・サ込み（all_in）・時間で終わり（end）。売上には数える（店の鍵 first_visit_in_sales は入れない＝既定）。並びは種のセットの行と同じ 100＝同じ並びなら区分の行が先（区分なしの行に覆われない） */
export const DEMO_HOST_FIRST_VISIT = { categoryName: "初回", sort: 900, ruleName: "初回", amount: 2000, durationMin: 60, priceMode: "all_in", timeEnd: "end", priority: 100, billingUnit: "person", taxCategory: "taxable_10" } as const;
/** 時間帯の時給：新しいプラン（人 0）＝「VESPER 新人」を写して名前だけ変える・帯 18:00〜21:00 1,500 円／21:00〜26:00 2,000 円（営業日の分） */
export const DEMO_HOST_HOURLY_PLAN = { name: "VESPER 新人（時間帯）", copyOf: "VESPER 新人", bands: [{ from_min: 1080, to_min: 1260, value_amount: 1500 }, { from_min: 1260, to_min: 1560, value_amount: 2000 }] } as const;
/** ランクの出勤の時刻：上のランク（種の「標準」）20:00〜25:00・新人のランク（足す・人 0＝今のキャストのランクは変えない）18:00〜25:00。作成済みのシフトは変えない（時刻はこれから作るシフトの初期値だけ） */
export const DEMO_HOST_RANK_TIMES = { upper: { name: "標準", start: 1200, end: 1500 }, rookie: { name: "新人", sortOrder: 2, start: 1080, end: 1500 } } as const;
export type DemoHostSamplesResult = { firstVisit: number; plans: number; bands: number; ranks: number; breakPunch: boolean; reason?: string };
/** 検査だけ：見本を入れない入れ直し（同じ営業日の比べの「見本なし」側）を作るときに false。本番の route は触らない（null＝入れる） */
let overrideHostSamples: boolean | null = null;
export function setDemoHostSamplesOverride(v: boolean | null): void { overrideHostSamples = v; }
export async function demoHostSamplesFor(admin: SupabaseClient, orgId: string): Promise<DemoHostSamplesResult> {
  const out: DemoHostSamplesResult = { firstVisit: 0, plans: 0, bands: 0, ranks: 0, breakPunch: false };
  if (overrideHostSamples === false) return out;
  const { data: org } = await admin.from("orgs").select("name").eq("id", orgId).maybeSingle();
  if ((org as { name?: string } | null)?.name !== DEMO_HOST_ORG) return out;
  const { data: st, error: eSt } = await admin.from("stores").select("id, settings_json").eq("org_id", orgId).order("created_at").limit(1).maybeSingle();
  if (eSt || !st) throw new Error(`stores: ${eSt?.message ?? "店が無い"}`);
  const storeId = (st as { id: string }).id;
  // 1. 初回料金（旗 0210 の後ろ）
  if (mig0210On()) {
    const fv = DEMO_HOST_FIRST_VISIT;
    const { data: old } = await admin.from("pricing_categories").select("id").eq("store_id", storeId).eq("name", fv.categoryName);
    const oldIds = ((old ?? []) as { id: string }[]).map((r) => r.id);
    if (oldIds.length) { await admin.from("pricing_rules").delete().in("category_id", oldIds); await admin.from("pricing_categories").delete().in("id", oldIds); }
    const { data: cat, error: eC } = await admin.from("pricing_categories").insert({ org_id: orgId, store_id: storeId, name: fv.categoryName, sort: fv.sort, is_active: true, first_visit: true }).select("id").single();
    if (eC || !cat) throw new Error(`pricing_categories: ${eC?.message}`);
    const { error: eR } = await admin.from("pricing_rules").insert({ org_id: orgId, store_id: storeId, fee_kind: "set", seat_kind: null, dow_mask: null, time_from_min: null, time_to_min: null, rank_id: null,
      amount: fv.amount, duration_min: fv.durationMin, priority: fv.priority, is_active: true, name: fv.ruleName, tax_category: fv.taxCategory, category_id: (cat as { id: string }).id, billing_unit: fv.billingUnit, is_default_ext: false, price_mode: fv.priceMode, time_end: fv.timeEnd });
    if (eR) throw new Error(`pricing_rules: ${eR.message}`);
    out.firstVisit = 1;
  }
  // 2. 時間帯の時給（旗 HOURLY_BANDS_ON の後ろ）＝新しいプラン（人 0）に帯 2 つ
  if (hourlyBandsOn()) {
    const hp = DEMO_HOST_HOURLY_PLAN;
    const { data: olds } = await admin.from("comp_plans").select("id").eq("org_id", orgId).eq("name", hp.name);
    const oldPlanIds = ((olds ?? []) as { id: string }[]).map((r) => r.id);
    if (oldPlanIds.length) { await admin.from("plan_rate_bands").delete().in("plan_id", oldPlanIds); await admin.from("comp_plans").delete().in("id", oldPlanIds); }
    const { data: src, error: eS } = await admin.from("comp_plans").select("*").eq("org_id", orgId).eq("name", hp.copyOf).maybeSingle();
    if (eS || !src) throw new Error(`comp_plans（${hp.copyOf}）: ${eS?.message ?? "無い"}`);
    const row = { ...(src as Record<string, unknown>) }; delete row.id; delete row.created_at; delete row.updated_at; row.name = hp.name;
    const { data: np, error: eP } = await admin.from("comp_plans").insert(row).select("id, store_id").single();
    if (eP || !np) throw new Error(`comp_plans insert: ${eP?.message}`);
    out.plans = 1;
    const bands = hp.bands.map((b, i) => ({ org_id: orgId, store_id: (np as { store_id: string }).store_id, plan_id: (np as { id: string }).id, target: "hourly", from_min: b.from_min, to_min: b.to_min, value_amount: b.value_amount, value_rate: null, priority: 100 + i, is_active: true }));
    const { error: eB } = await admin.from("plan_rate_bands").insert(bands); if (eB) throw new Error(`plan_rate_bands: ${eB.message}`);
    out.bands = bands.length;
  }
  // 3. ランクの出勤の時刻（旗 0208 の後ろ）＝上のランク（標準）に時刻・新人のランクを足す（人 0）
  if (mig0208On()) {
    const rt = DEMO_HOST_RANK_TIMES;
    const { data: up, error: eU } = await admin.from("cast_ranks").update({ shift_start_min: rt.upper.start, shift_end_min: rt.upper.end }).eq("store_id", storeId).eq("name", rt.upper.name).select("id");
    if (eU) throw new Error(`cast_ranks update: ${eU.message}`);
    await admin.from("cast_ranks").delete().eq("store_id", storeId).eq("name", rt.rookie.name);
    const { error: eI } = await admin.from("cast_ranks").insert({ org_id: orgId, store_id: storeId, name: rt.rookie.name, sort_order: rt.rookie.sortOrder, is_active: true, shift_start_min: rt.rookie.start, shift_end_min: rt.rookie.end });
    if (eI) throw new Error(`cast_ranks insert: ${eI.message}`);
    out.ranks = (up?.length ?? 0) + 1;
  }
  // 4. 休憩の打刻 ON（旗 0214 の後ろ）＝店の鍵 break_punch だけ（休憩の行は入れない）
  if (mig0214On()) {
    const sj = { ...(((st as { settings_json?: Record<string, unknown> | null }).settings_json) ?? {}), break_punch: true };
    const { error: eJ } = await admin.from("stores").update({ settings_json: sj }).eq("id", storeId);
    if (eJ) throw new Error(`stores settings_json: ${eJ.message}`);
    out.breakPunch = true;
  }
  return out;
}

/** ★便 NR-1 B⑤: 店の定休日（store_business_hours.is_closed）の曜日に入っている shifts／shift_wishes を削除（デモ reset の後処理・自動削除は demo だけ＝本番の店は店長が消す／残すを選ぶ） */
// ★B3（2026-11-16 相談役・CC の推奨 1）: 消すのは**今日（営業日）以降**の日の行だけ＝過去の定休日の確定シフト（先月の確定＝凍結の明細の元）は残す（「定休日の実出勤」と同じ扱い）。
//   旧＝日付を問わず全部消していた＝確定の後に消すので、凍結の明細（日曜の時間給を含む）と DB（日曜のシフトなし）が食い違った（2026-11-16 るなの再現で発覚）。
export function closedDayRowsToDropOf(rows: readonly { id: string; date: string }[], closedDows: ReadonlySet<number>, todayBiz: string): string[] {
  const dowOf = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  return rows.filter((r) => r.date >= todayBiz && closedDows.has(dowOf(r.date))).map((r) => r.id);
}
export async function demoDropClosedDayShifts(admin: SupabaseClient, orgId: string, todayBiz: string): Promise<NonNullable<AfterResetResult["closedDays"]>> {
  const out = { stores: 0, shifts: 0, wishes: 0 };
  const { data: bh, error: eBh } = await admin.from("store_business_hours").select("store_id, dow").eq("org_id", orgId).eq("is_closed", true);
  if (eBh) throw new Error(`store_business_hours: ${eBh.message}`);
  const closedByStore = new Map<string, Set<number>>();
  for (const r of (bh ?? []) as { store_id: string; dow: number }[]) (closedByStore.get(r.store_id) ?? closedByStore.set(r.store_id, new Set()).get(r.store_id)!).add(r.dow);
  for (const [storeId, dows] of closedByStore) {
    if (dows.size === 0) continue;
    out.stores++;
    for (const t of ["shifts", "shift_wishes"] as const) {
      const { data: rows, error } = await admin.from(t).select("id, date").eq("store_id", storeId);
      if (error) throw new Error(`${t}: ${error.message}`);
      const ids = closedDayRowsToDropOf((rows ?? []) as { id: string; date: string }[], dows, todayBiz); // ★B3: 今日以降だけ
      if (ids.length === 0) continue;
      const { error: eDel } = await admin.from(t).delete().in("id", ids);
      if (eDel) throw new Error(`${t} delete: ${eDel.message}`);
      if (t === "shifts") out.shifts += ids.length; else out.wishes += ids.length;
    }
  }
  return out;
}

/** ★便 SH-UI-c2 C2-5: ACE のひなの（当月に遅刻の attendance がある日）へ精算調整 ¥2,000（遅刻）を当月の draft run に登録。ACE 以外・該当日なし＝skipped */
export async function demoLateFineForAce(admin: SupabaseClient, orgId: string, bizDate: string): Promise<NonNullable<AfterResetResult["fine"]>> {
  const t0 = Date.now();
  const period = bizDate.slice(0, 7);
  const { data: store } = await admin.from("stores").select("id").eq("org_id", orgId).eq("name", "CLUB ACE").maybeSingle();
  if (!store) return { status: "skipped", reason: "not ACE", ms: Date.now() - t0 };
  const storeId = store.id as string;
  const { data: cast } = await admin.from("casts").select("id").eq("store_id", storeId).eq("name", "ひなの").maybeSingle();
  if (!cast) return { status: "skipped", reason: "no hinano", ms: Date.now() - t0 };
  const { data: att } = await admin.from("attendance").select("date").eq("store_id", storeId).eq("cast_id", cast.id as string).eq("status", "late").gte("date", `${period}-01`).lte("date", bizDate).order("date", { ascending: false }).limit(1).maybeSingle();
  if (!att) return { status: "skipped", reason: "no late day", ms: Date.now() - t0 };
  const { data: shift } = await admin.from("shifts").select("id").eq("store_id", storeId).eq("cast_id", cast.id as string).eq("date", att.date as string).eq("status", "confirmed").maybeSingle();
  const ownerCtx = await demoOwnerClientOf(admin, orgId);
  if (!ownerCtx) return { status: "failed", reason: "owner context unavailable", ms: Date.now() - t0 };
  try {
    const { data: existing } = await admin.from("payroll_runs").select("id, status").eq("store_id", storeId).eq("period", period).maybeSingle();
    let runId = existing?.id as string | undefined;
    if (!runId) {
      const { data: rc, error: eRc } = await ownerCtx.client.rpc("payroll_run_create", { p_store_id: storeId, p_period: period });
      const run = ((rc ?? []) as { id: string }[])[0];
      if (eRc || !run) return { status: "failed", reason: `run_create: ${eRc?.message ?? "no run"}`, ms: Date.now() - t0 };
      runId = run.id;
    } else if (existing?.status !== "draft") return { status: "skipped", reason: `run ${existing?.status}`, ms: Date.now() - t0 };
    const { data: dup } = await admin.from("payroll_adjustments").select("id").eq("run_id", runId).eq("cast_id", cast.id as string).eq("source", "settlement").eq("target_shift_id", (shift?.id as string | null) ?? null).limit(1);
    if (dup && dup.length > 0) return { status: "skipped", reason: "exists", ms: Date.now() - t0 };
    const { error } = await ownerCtx.client.rpc("payroll_adjustment_add", {
      p_run_id: runId, p_cast_id: cast.id as string, p_mode: "fixed", p_amount: 2000, p_rate_bp: null, p_before_withholding: true, p_show_detail: true,
      p_reason: "遅刻（精算プリセット「遅刻」）", p_source: "settlement", p_basis: "契約書の遅刻精算条項に基づく減額", p_target_shift_id: (shift?.id as string | null) ?? null,
    });
    if (error) return { status: "failed", reason: `adjustment_add: ${error.message}`, ms: Date.now() - t0 };
    return { status: "added", ms: Date.now() - t0 };
  } finally {
    await ownerCtx.client.auth.signOut().catch(() => undefined);
  }
}

/** demo org の owner（memberships.role='owner'・is_active）のユーザー文脈クライアント（magiclink をサーバ内で消費・24h cookie は置かない＝セッションは使い捨て） */
async function demoOwnerClientOf(admin: SupabaseClient, orgId: string): Promise<{ client: SupabaseClient; userId: string } | null> {
  const { data: users } = await admin.from("users").select("id, auth_user_id, email").eq("org_id", orgId).eq("is_active", true);
  const ids = (users ?? []).map((u) => u.id as string);
  if (ids.length === 0) return null;
  const { data: ms } = await admin.from("memberships").select("user_id").eq("role", "owner").eq("is_active", true).in("user_id", ids).limit(1);
  const owner = (users ?? []).find((u) => u.id === ms?.[0]?.user_id);
  if (!owner?.email) return null;
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: owner.email as string });
  const tokenHash = link?.properties?.hashed_token;
  if (error || !tokenHash) return null;
  const client = createSbClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: eOtp } = await client.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
  if (eOtp) return null;
  return { client, userId: owner.id as string };
}

/** 先月分の確定（6 店＝org ごとに呼ばれる・店ごとに 1 run）。所要は呼び出し側が結果の ms で見る（cron の 2 分間隔に収めること） */
export async function finalizePrevMonthForDemo(admin: SupabaseClient, orgId: string, bizDate: string): Promise<AfterResetResult["payroll"]> {
  const t0 = Date.now();
  const period = prevPeriodOf(bizDate.slice(0, 7));
  const result: AfterResetResult["payroll"] = { period, stores: [], ms: 0 };
  const fail = async (storeId: string, name: string, reason: string, ms: number) => {
    result.stores.push({ store: name, status: "failed", ms, reason: reason.slice(0, 200) });
    try { await admin.rpc("audit_log_write_service", { p_org_id: orgId, p_actor: null, p_action: "demo.finalize.failed", p_target: `stores:${storeId}`, p_before: null, p_after: { period, reason: reason.slice(0, 200) }, p_store_id: storeId }); } catch { /* 記録失敗でも止めない */ }
  };
  const { data: stores } = await admin.from("stores").select("id, name").eq("org_id", orgId).order("name");
  const ownerCtx = await demoOwnerClientOf(admin, orgId);
  if (!ownerCtx) { for (const s of stores ?? []) await fail(s.id as string, s.name as string, "owner context unavailable", 0); result.ms = Date.now() - t0; return result; }
  try {
    for (const s of stores ?? []) {
      const storeId = s.id as string, name = s.name as string, ts = Date.now();
      try {
        const { data: existing } = await admin.from("payroll_runs").select("id, status").eq("store_id", storeId).eq("period", period).maybeSingle();
        if (existing && (existing.status === "finalized" || existing.status === "paid")) { result.stores.push({ store: name, status: "skipped", ms: Date.now() - ts }); continue; }
        const { data: rc, error: eRc } = await ownerCtx.client.rpc("payroll_run_create", { p_store_id: storeId, p_period: period });
        const run = ((rc ?? []) as { id: string; status: string }[])[0];
        if (eRc || !run) { await fail(storeId, name, `run_create: ${eRc?.message ?? "no run"}`, Date.now() - ts); continue; }
        const draft = await computePayrollDraft(admin, ownerCtx.client, storeId, period, { previewDefaults: false });
        if (draft.blockers.length > 0) { await fail(storeId, name, `blockers: ${draft.blockers.map((b) => `${b.castName}:${b.reason}`).join(",")}`, Date.now() - ts); continue; }
        if (draft.rows.length === 0) { await fail(storeId, name, "no active casts in period", Date.now() - ts); continue; }
        const { data: count, error: eFin } = await admin.rpc("payroll_finalize", { p_org_id: orgId, p_actor: ownerCtx.userId, p_run_id: run.id, p_idem_key: randomUUID(), p_payslips: payslipsOfDraft(draft.rows) });
        if (eFin) { await fail(storeId, name, `finalize: ${eFin.message}`, Date.now() - ts); continue; }
        result.stores.push({ store: name, status: "finalized", castCount: Number(count ?? 0), ms: Date.now() - ts });
      } catch (e) { await fail(storeId, name, e instanceof Error ? e.message : String(e), Date.now() - ts); }
    }
  } finally {
    await ownerCtx.client.auth.signOut().catch(() => undefined); // 使い捨てセッションを閉じる
  }
  result.ms = Date.now() - t0;
  return result;
}

/** ★門 17（482）: 開いた伝票を版 2 にそろえた結果。firstVisitOpen＝初回の区分の開いた伝票の数（0 でなければ録画が変わった合図＝その伝票の set_price_mode・time_end もそろえる要る・ここでは触らない） */
export type DemoOpenVer2Result = { stores: number; checks: number; firstVisitOpen: number; reason?: string };
/** ★門 17（482・案 A）: デモの会社（呼ぶのは afterResetHooks＝runDemoReset の is_demo の柵の後）の開いた伝票で、延長の決まりの版が 1 の物を 2 に・free_nom_back を店の値に。閉じた伝票は触らない */
export async function demoOpenChecksVer2For(admin: SupabaseClient, orgId: string): Promise<DemoOpenVer2Result> {
  const out: DemoOpenVer2Result = { stores: 0, checks: 0, firstVisitOpen: 0 };
  const { data: org } = await admin.from("orgs").select("id, is_demo").eq("id", orgId).maybeSingle();
  if (!org || org.is_demo !== true) return { ...out, reason: "not demo" }; // 柵の 2 重目（デモでない会社には書かない）
  const { data: stores, error: eS } = await admin.from("stores").select("id, free_nom_back").eq("org_id", orgId);
  if (eS) throw new Error(`stores: ${eS.message}`);
  for (const st of (stores ?? []) as { id: string; free_nom_back: boolean | null }[]) {
    const { data: upd, error } = await admin.from("checks").update({ ext_rule_ver: 2, free_nom_back: st.free_nom_back ?? true })
      .eq("org_id", orgId).eq("store_id", st.id).eq("status", "open").eq("ext_rule_ver", 1).select("id");
    if (error) throw new Error(`checks ext_rule_ver: ${error.message}`);
    out.stores++; out.checks += upd?.length ?? 0;
  }
  const { count } = await admin.from("checks").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "open").eq("first_visit", true);
  out.firstVisitOpen = count ?? 0;
  return out;
}

// ★裁定451 ①／454（デモデータ便・2026-11-05）: reset 後に置くデモの行（payload では置けないもの）。
//   ①基本の働き方（availability／availability_terms＝c_load に無い表・FK は memberships／casts に cascade＝wipe で消える）：
//     CLUB ACE＝ひなの（membership）＝金 不可・他 可 20:00〜翌01:00・週 5 日／あい（アカウント未発行＝cast_id の行）＝月 不可・他 可。ほかの 5 店＝代表キャスト（membership）＝水 相談・他 可・週 4 日。
//   ②CLUB ACE の VIP 席の開栓済み伝票＝ext_rule_id を「VIP 延長」（seat_kind VIP）に・ext_fee／ext_min＝18,000／60（payload は ext_rule_id を載せられない＝c_load は checks が pricing_rules より先）。
//   冪等＝店ごとに delete → insert（reset のたび）。失敗は呼び出し側が reason に残し reset は止めない。
export const DEMO_LANE_AVAIL = {
  hinano: { ng: [5], from: 1200, to: 1500, week: 5 },   // 金 不可・他 可 20:00〜翌01:00（1500＝25:00）
  ai: { ng: [1], week: null },                           // 月 不可・他 可（時刻なし）
  rep: { ask: [3], week: 4 },                            // 水 相談・他 可
} as const;
export async function demoLaneHooksFor(admin: SupabaseClient, orgId: string): Promise<{ availability: number; terms: number; vipChecks: number; reason?: string }> {
  const out = { availability: 0, terms: 0, vipChecks: 0 };
  const { data: stores, error: eS } = await admin.from("stores").select("id, name").eq("org_id", orgId).order("name");
  if (eS) throw new Error(`stores: ${eS.message}`);
  for (const st of (stores ?? []) as { id: string; name: string }[]) {
    const { data: casts } = await admin.from("casts").select("id, name, user_id").eq("store_id", st.id).eq("is_active", true).order("name");
    const cs = (casts ?? []) as { id: string; name: string; user_id: string | null }[];
    const membOf = async (userId: string | null): Promise<string | null> => {
      if (!userId) return null;
      const { data: m } = await admin.from("memberships").select("id").eq("user_id", userId).eq("store_id", st.id).eq("is_active", true).limit(1).maybeSingle();
      return (m?.id as string | undefined) ?? null;
    };
    type Row = { org_id: string; store_id: string; membership_id: string | null; cast_id: string; dow: number; avail: "ok" | "ng" | "ask"; from_min: number | null; to_min: number | null; memo: string | null };
    const rows: Row[] = []; const terms: { org_id: string; store_id: string; membership_id: string | null; cast_id: string; week_days_target: number | null; fixed_off_dows: number[]; effective_from: string | null; memo: string | null }[] = [];
    const add = (cast: { id: string }, mid: string | null, spec: { ng?: readonly number[]; ask?: readonly number[]; from?: number; to?: number; week: number | null }) => {
      for (let dow = 0; dow < 7; dow++) {
        const avail: Row["avail"] = spec.ng?.includes(dow) ? "ng" : spec.ask?.includes(dow) ? "ask" : "ok";
        const timed = avail !== "ng" && typeof spec.from === "number" && typeof spec.to === "number";
        rows.push({ org_id: orgId, store_id: st.id, membership_id: mid, cast_id: cast.id, dow, avail, from_min: timed ? spec.from! : null, to_min: timed ? spec.to! : null, memo: null });
      }
      terms.push({ org_id: orgId, store_id: st.id, membership_id: mid, cast_id: cast.id, week_days_target: spec.week, fixed_off_dows: [...(spec.ng ?? [])], effective_from: null, memo: null });
    };
    if (st.name === "CLUB ACE") {
      const hinano = cs.find((c) => c.name === "ひなの"), ai = cs.find((c) => c.name === "あい");
      if (hinano) add(hinano, await membOf(hinano.user_id), DEMO_LANE_AVAIL.hinano);
      if (ai) add(ai, await membOf(ai.user_id), DEMO_LANE_AVAIL.ai);
    } else {
      const rep = cs.find((c) => !!c.user_id) ?? cs[0];
      if (rep) add(rep, await membOf(rep.user_id), DEMO_LANE_AVAIL.rep);
    }
    const { error: eD1 } = await admin.from("availability").delete().eq("store_id", st.id); if (eD1) throw new Error(`availability delete: ${eD1.message}`);
    const { error: eD2 } = await admin.from("availability_terms").delete().eq("store_id", st.id); if (eD2) throw new Error(`availability_terms delete: ${eD2.message}`);
    if (rows.length) { const { error } = await admin.from("availability").insert(rows); if (error) throw new Error(`availability insert: ${error.message}`); out.availability += rows.length; }
    if (terms.length) { const { error } = await admin.from("availability_terms").insert(terms); if (error) throw new Error(`availability_terms insert: ${error.message}`); out.terms += terms.length; }
    if (st.name === "CLUB ACE") { // ②VIP 席の開栓済み伝票＝ext_rule_id を VIP 延長に
      const { data: rule } = await admin.from("pricing_rules").select("id, amount, duration_min").eq("store_id", st.id).eq("fee_kind", "extension").eq("seat_kind", "VIP").eq("is_active", true).order("name").limit(1).maybeSingle();
      if (rule?.id) {
        const { data: vipSeats } = await admin.from("seats").select("id").eq("store_id", st.id).eq("kind", "VIP");
        const ids = ((vipSeats ?? []) as { id: string }[]).map((x) => x.id);
        if (ids.length) {
          const { data: upd, error } = await admin.from("checks").update({ ext_rule_id: rule.id as string, ext_fee: rule.amount as number, ext_min: rule.duration_min as number }).eq("store_id", st.id).eq("status", "open").in("seat_id", ids).select("id");
          if (error) throw new Error(`checks ext_rule_id: ${error.message}`);
          out.vipChecks += upd?.length ?? 0;
        }
      }
    }
  }
  return out;
}
