import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createSbClient } from "@supabase/supabase-js";
// F0 verify 用の固定フィクスチャ定義（seed:f0 と verify:* で共有）。
// dev 専用・本番環境では使わない（CLAUDE.md 規約）。

// ★起票88（裁定316・0158 ★3）: payroll_finalize は「期間終了の翌営業日から」＝run の period_end（凍結値・無ければ period_bounds）が今日の営業日以降だと 'period not ended'。
//   verify の fixture は未来月・当月の run を確定する段が多い（待遇プランの有効開始日・曜日・他 suite との期の住み分けに依存）＝期の文字列は据え置き、
//   確定の直前に run の凍結値 period_start／period_end を過去日（2000-01-01）に置いて「終了済みの run」にする。finalize が成功すれば凍結値は本来の月初・月末で上書きされる。
//   同キーの再送（冪等リプレイ）と paid の run には触らない。finalize が失敗したら元の値へ戻す。ガードそのものの検証は verify:nox-0158（段 3-1〜3-4）が持つ。
export const ENDED_RUN_DATE = "2000-01-01";
/** pg 直結の suite 用: 確定の直前に流す（$1＝run id） */
export const ENDED_RUN_SQL = `update public.payroll_runs set period_start = '${ENDED_RUN_DATE}', period_end = '${ENDED_RUN_DATE}' where id = $1 and status <> 'paid'`;
type RpcResult = { data: unknown; error: { message: string } | null };
type RunRow = { status: string; finalize_idem_key: string | null; period_start: string | null; period_end: string | null };
/** supabase-js の service クライアント用: rpc("payroll_finalize") だけを包む（他の呼び出しは素通し） */
export function endedRuns<T extends object>(client: T): T {
  return new Proxy(client, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver) as unknown;
      if (typeof v !== "function") return v;
      const fnv = v as (...a: unknown[]) => unknown;
      if (prop !== "rpc") return fnv.bind(target);
      return (fn: string, args?: Record<string, unknown>, opts?: unknown) => {
        if (fn !== "payroll_finalize" || !args || typeof args.p_run_id !== "string") return fnv.call(target, fn, args, opts);
        const c = target as unknown as { from: (t: string) => { select: (s: string) => { eq: (k: string, v: unknown) => { maybeSingle: () => Promise<{ data: RunRow | null }> } }; update: (v: Record<string, unknown>) => { eq: (k: string, v: unknown) => Promise<unknown> } } };
        return (async () => {
          const { data: run } = await c.from("payroll_runs").select("status, finalize_idem_key, period_start, period_end").eq("id", args.p_run_id).maybeSingle();
          const replay = run?.status === "finalized" && run.finalize_idem_key === args.p_idem_key;
          const touch = !!run && run.status !== "paid" && !replay;
          if (touch) await c.from("payroll_runs").update({ period_start: ENDED_RUN_DATE, period_end: ENDED_RUN_DATE }).eq("id", args.p_run_id);
          const res = (await fnv.call(target, fn, args, opts)) as RpcResult;
          if (touch && res.error && run) await c.from("payroll_runs").update({ period_start: run.period_start, period_end: run.period_end }).eq("id", args.p_run_id);
          return res;
        })();
      };
    },
  }) as T;
}

/** ★門 13（相談役 12/13 17:05 の 2・案 A）: 書く前の柵＝会社の名前が NOX-VERIFY- で始まるかを見る。
 *  service role（RLS を通らない）で書く・消す前に通す。名前の頭で消す段は、ここで得た org_id で絞る（他の会社の同じ頭の名前の行を巻き込まない）。 */
export const VERIFY_ORG_PREFIX = "NOX-VERIFY-";
export const isVerifyOrgName = (n: unknown): boolean => typeof n === "string" && n.startsWith(VERIFY_ORG_PREFIX);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type OrgReader = { from: (t: string) => any };
export async function verifyOrgIdsOrThrow(admin: OrgReader): Promise<string[]> {
  const { data, error } = await admin.from("orgs").select("id, name").like("name", VERIFY_ORG_PREFIX + "%");
  if (error) throw new Error("書く前の柵：会社を読めない（" + error.message + "）");
  const ids = ((data ?? []) as { id: string; name: string }[]).filter((o) => isVerifyOrgName(o.name)).map((o) => o.id);
  if (ids.length === 0) throw new Error("書く前の柵：NOX-VERIFY- の会社が見つからない");
  return ids;
}
export async function assertVerifyOrgOrThrow(admin: OrgReader, orgId: string | null | undefined, label: string): Promise<void> {
  if (!orgId) throw new Error("書く前の柵：会社の id が無い（" + label + "）");
  const { data, error } = await admin.from("orgs").select("name").eq("id", orgId).maybeSingle();
  if (error) throw new Error("書く前の柵：会社を読めない（" + label + "・" + error.message + "）");
  const name = (data as { name?: string } | null)?.name;
  if (!isVerifyOrgName(name)) throw new Error("書く前の柵：会社「" + (name ?? "（無い）") + "」は " + VERIFY_ORG_PREFIX + " で始まらない＝書かない（" + label + "）");
}

/** ★門 14（相談役 12/13 18:25）: service role で書く検査の頭で 1 回通す柵＝書く先の店（NOX-VERIFY-A1／A2／B1）が NOX-VERIFY- の会社のものかを読んで確かめる（読むだけ）。
 *  違えば書く前に止める（例外＝呼ぶ側の main が赤で終わる）。reader を渡すと DB に繋がずに確かめられる（verify:nox-fence の偽の会社の段） */
export async function storeFenceOf(reader: OrgReader, storeNames: readonly string[], label: string): Promise<void> {
  const { data: st, error: e1 } = await reader.from("stores").select("id, name, org_id").in("name", storeNames as string[]);
  if (e1) throw new Error("書く前の柵：店を読めない（" + label + "・" + e1.message + "）");
  const rows = (st ?? []) as { id: string; name: string; org_id: string }[];
  for (const n of storeNames) if (rows.filter((r) => r.name === n).length !== 1) throw new Error("書く前の柵：店「" + n + "」がちょうど 1 つでない（" + label + "）");
  for (const r of rows) await assertVerifyOrgOrThrow(reader, r.org_id, label + "・店 " + r.name);
}
export async function fenceVerifyStoresOrThrow(env: Record<string, string | undefined>, label: string, storeNames: readonly string[] = [STORE_A1, STORE_A2, STORE_B1]): Promise<void> {
  const url = env.NEXT_PUBLIC_SUPABASE_URL, key = env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("書く前の柵：鍵が無い（" + label + "）");
  const admin = createSbClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  await storeFenceOf(admin, storeNames, label);
}

export const ORG_A = "NOX-VERIFY-A";
export const ORG_B = "NOX-VERIFY-B";
export const STORE_A1 = "NOX-VERIFY-A1";
export const STORE_A2 = "NOX-VERIFY-A2";
export const STORE_B1 = "NOX-VERIFY-B1";

/** ★相談役 11/25 の便 I【I4】: 段 3 の通しの会社（本番に通しの記録として行を残す・is_demo は false）。本番の全店を見る検査で「デモと NOX-VERIFY の外は 0」を見る所は、この名前の会社を外す。
 *  f0 の走行中（印 F0_RUNNING）は通しをしない（表ぜんぶの前と後の件数を比べる検査が、通しの書込で赤になるため＝audit-sweep・daily-pay・punch-sequence ほか）。 */
export const RUN_ORG_NAMES: readonly string[] = ["NOX-RUN-HOST"];

export type FixtureUserKey =
  | "ownerA" | "managerA1" | "staffA1" | "staffRegOnA1" | "staffRegOffA1" | "staffCrmOnA1"
  | "castA1a" | "castA1b" | "managerB1";

// perms = F3a-1（mig0022）staff 機能別フラグ。未指定は全 false（default deny と同じ・seed が明示値で書く＝規約7）。
// staffA1 は perms 無指定＝can_register=false: 既存 assert は会計可視に依存しない（会計テストは managerA1 実行）。
export const FIXTURE_USERS: Record<
  FixtureUserKey,
  {
    email: string; name: string; role: "owner" | "manager" | "staff" | "cast"; store: string; org: string;
    perms?: { can_register: boolean; can_crm: boolean; can_shift: boolean };
  }
> = {
  ownerA: {
    email: "nox-verify-owner-a@example.com",
    name: "検証オーナーA",
    role: "owner",
    store: STORE_A1,
    org: ORG_A,
  },
  managerA1: {
    email: "nox-verify-manager-a1@example.com",
    name: "検証店長A1",
    role: "manager",
    store: STORE_A1,
    org: ORG_A,
  },
  staffA1: {
    email: "nox-verify-staff-a1@example.com",
    name: "検証黒服A1",
    role: "staff",
    store: STORE_A1,
    org: ORG_A,
  },
  // F3a-1（仕様書 §7-A）: staff_can_register_on 相当（会計可視・顧客/シフト不可）
  staffRegOnA1: {
    email: "nox-verify-staff-regon-a1@example.com",
    name: "検証黒服RegOnA1",
    role: "staff",
    store: STORE_A1,
    org: ORG_A,
    perms: { can_register: true, can_crm: false, can_shift: false },
  },
  // F3a-1（仕様書 §7-A）: staff_can_register_off 相当（会計0行・顧客/シフト不可）
  staffRegOffA1: {
    email: "nox-verify-staff-regoff-a1@example.com",
    name: "検証黒服RegOffA1",
    role: "staff",
    store: STORE_A1,
    org: ORG_A,
    perms: { can_register: false, can_crm: false, can_shift: false },
  },
  // F3a-2（束2・mig0023）: can_register=false かつ can_crm=true＝2軸独立性の最も厳しい形
  // （会計は0行だが顧客は自店全客が見える staff）。
  staffCrmOnA1: {
    email: "nox-verify-staff-crmon-a1@example.com",
    name: "検証黒服CrmOnA1",
    role: "staff",
    store: STORE_A1,
    org: ORG_A,
    perms: { can_register: false, can_crm: true, can_shift: false },
  },
  castA1a: {
    email: "nox-verify-cast-a1a@example.com",
    name: "検証キャストA1a",
    role: "cast",
    store: STORE_A1,
    org: ORG_A,
  },
  castA1b: {
    email: "nox-verify-cast-a1b@example.com",
    name: "検証キャストA1b",
    role: "cast",
    store: STORE_A1,
    org: ORG_A,
  },
  managerB1: {
    email: "nox-verify-manager-b1@example.com",
    name: "検証店長B1",
    role: "manager",
    store: STORE_B1,
    org: ORG_B,
  },
};

// F3a-2（束2・mig0023）: customers seed の正本（seed:f0 と verify:nox-rls / nox-anon-guard で共有）。
// churnDaysAgo/total は closed check の started_at 逆算と total（customer_summary/list_summary の
// visits・total_spend・churn_tier ゴールデンの源）。tier 期待値: <30='none' / 30-59='mid' / 60+='high'。
// 30/60 の境界日を避けた 5/40/70 を使う（seed→verify の日跨ぎでも tier が動かないマージン）。
export type FixtureCustomerKey =
  | "custCastA" | "custCastB" | "custFree" | "custDormant" | "custA2" | "custB1";
export const FIXTURE_CUSTOMERS: Record<
  FixtureCustomerKey,
  {
    name: string; org: string; store: string;
    cast: "castA1a" | "castA1b" | null;   // 指名担当（customers.cast_id）
    active: boolean;                        // is_active（false=休眠）
    checks: Array<{ daysAgo: number; total: number }>; // closed checks（churn/visits/total_spend 用）
  }
> = {
  // 指名A客: visits=2・total_spend=30000・last_visit=5日前 → churn 'none'（リピート）
  custCastA: {
    name: "NOX-VERIFY-顧客-指名A", org: ORG_A, store: STORE_A1, cast: "castA1a", active: true,
    checks: [{ daysAgo: 5, total: 10_000 }, { daysAgo: 100, total: 20_000 }],
  },
  // 指名B客: last_visit=70日前 → churn 'high'（castA1a からは不可視の他 cast 客）
  custCastB: {
    name: "NOX-VERIFY-顧客-指名B", org: ORG_A, store: STORE_A1, cast: "castA1b", active: true,
    checks: [{ daysAgo: 70, total: 7_000 }],
  },
  // フリー客: cast_id=null・last_visit=40日前 → churn 'mid'（cast からは不可視）
  custFree: {
    name: "NOX-VERIFY-顧客-フリー", org: ORG_A, store: STORE_A1, cast: null, active: true,
    checks: [{ daysAgo: 40, total: 5_000 }],
  },
  // 休眠客: is_active=false（RLS は絞らない＝SELECT では見える・list_summary からは除外）
  custDormant: {
    name: "NOX-VERIFY-顧客-休眠", org: ORG_A, store: STORE_A1, cast: "castA1a", active: false,
    checks: [],
  },
  // 他店客（同 org A・store A2）: manager/staff の店スコープ assert 用（owner のみ可視）
  custA2: {
    name: "NOX-VERIFY-顧客-A2", org: ORG_A, store: STORE_A2, cast: null, active: true,
    checks: [],
  },
  // 他 org 客（org B・store B1）: org 遮断 assert 用（managerB1 のみ可視）
  custB1: {
    name: "NOX-VERIFY-顧客-B1", org: ORG_B, store: STORE_B1, cast: null, active: true,
    checks: [],
  },
};

export function loadEnvOrExit(keys: string[]): Record<string, string> {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // .env.local が無い場合は環境変数直指定を許容
  }
  const out: Record<string, string> = {};
  const missing: string[] = [];
  for (const k of keys) {
    const v = process.env[k];
    if (!v) missing.push(k);
    else out[k] = v;
  }
  if (missing.length) {
    console.error(`✗ .env.local に次のキーが必要です: ${missing.join(", ")}`);
    process.exit(1);
  }
  return out;
}

// ★0200（裁定472・2026-11-10）: レジの操作（check_*・approval_*・receipt_issue・bottle_keep_register 等＝assert_on_duty）は出勤中だけ＝検証の 3 店の duty_gate=false の例外は廃止。
//   権限の柵（can_register・役割）を「出勤中の人」で検査するため、fixture の cast／staff を当日の出勤にし、戻り値の関数で打刻を消す（他の suite の打刻の件数を汚さない）。
//   cast＝punches（source 'manager'）・staff＝staff_punches（source 'manual'・biz_date＝biz_date_of）。owner／manager は免除なので打刻しない。
export async function punchInForVerify(
  admin: SupabaseClient,
  keys: FixtureUserKey[],
): Promise<() => Promise<void>> {
  const made: { table: "punches" | "staff_punches"; id: string }[] = [];
  const nowIso = new Date().toISOString();
  for (const k of keys) {
    const { data: u } = await admin.from("users").select("id").eq("email", FIXTURE_USERS[k].email).single();
    if (!u) throw new Error(`punchInForVerify: users に ${k} が無い`);
    const { data: ms } = await admin.from("memberships").select("id, role, store_id").eq("user_id", u.id).eq("is_active", true);
    for (const m of (ms ?? []) as { id: string; role: string; store_id: string }[]) {
      const { data: st } = await admin.from("stores").select("org_id").eq("id", m.store_id).single();
      if (!st) continue;
      if (m.role === "cast") {
        const { data: c } = await admin.from("casts").select("id").eq("user_id", u.id).eq("store_id", m.store_id).maybeSingle();
        if (!c) continue;
        await admin.from("punches").delete().eq("cast_id", c.id).eq("source", "manager").gte("punched_at", new Date(Date.now() - 18 * 3600_000).toISOString()); // 前回止めた残り
        const { data: p, error } = await admin.from("punches").insert({ org_id: st.org_id, store_id: m.store_id, cast_id: c.id, type: "in", source: "manager", punched_at: nowIso }).select("id").single();
        if (error || !p) throw new Error(`punchInForVerify: punches ${k}: ${error?.message}`);
        made.push({ table: "punches", id: p.id });
      } else if (m.role === "staff") {
        const { data: biz, error: eb } = await admin.rpc("biz_date_of", { p_store_id: m.store_id, p_at: nowIso });
        if (eb || !biz) throw new Error(`punchInForVerify: biz_date_of ${k}: ${eb?.message}`);
        await admin.from("staff_punches").delete().eq("membership_id", m.id).eq("source", "manual").gte("punched_at", new Date(Date.now() - 18 * 3600_000).toISOString()); // 前回止めた残り
        const { data: p, error } = await admin.from("staff_punches").insert({ membership_id: m.id, org_id: st.org_id, store_id: m.store_id, biz_date: biz, kind: "in", source: "manual", punched_at: nowIso }).select("id").single();
        if (error || !p) throw new Error(`punchInForVerify: staff_punches ${k}: ${error?.message}`);
        made.push({ table: "staff_punches", id: p.id });
      }
    }
  }
  return async () => {
    for (const x of made) await admin.from(x.table).delete().eq("id", x.id);
  };
}
