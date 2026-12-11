/*
 * verify:nox-end-reasons — キオスクのセッションの終わりの理由（kiosk_sessions.end_reason）の語の見張り（0309・2026-12-09 相談役の決め 2）
 *   語の一覧＝lib/nox/kiosk/end-reasons.ts（1 か所）。DB の CHECK（kiosk_sessions_end_reason_check）と 1 対 1・画面と route が送る語・DB の関数が書く語が全部その中。
 *   0309 の前の食い違い＝kiosk_person_end（0196:67）は 'lock' を受けるのに CHECK（0190:3444）に無く、画面の「ロック」の終了が CHECK で止まっていた。
 *  (1) 一覧の形（純）／(2) 送る所の字（app・lib・components の grep）と mig の字／(3) live（読むだけ＝select だけ・取引の文なし）＝CHECK の語・関数が直に書く語・p_reason で受ける語
 *  使い方: npm run verify:nox-end-reasons（(3) は .env.local の SUPABASE_DB_URL）
 *  ★0309 を本番に当て、mig を supabase/migrations に収める便で f0 に足す（当てる前は (2)(3) の CHECK の段が赤＝教訓135：f0 の走行中に足さない）。
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import {
  KIOSK_END_REASONS, KIOSK_PERSON_END_REASONS, KIOSK_PERSON_END_DB_REASONS, KIOSK_LOCK_REASONS, KIOSK_DB_FIXED_REASONS, isKioskPersonEndReason,
} from "../lib/nox/kiosk/end-reasons";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const END = new Set<string>(KIOSK_END_REASONS);
const sameSet = (a: Iterable<string>, b: Iterable<string>) => { const x = [...new Set(a)].sort(), y = [...new Set(b)].sort(); return x.length === y.length && x.every((v, i) => v === y[i]); };
const sub = (a: Iterable<string>, b: Set<string>) => [...a].filter((w) => !b.has(w));

// (1) 一覧の形
check("er(1-1) KIOSK_END_REASONS＝7 語・重なりなし", KIOSK_END_REASONS.length === 7 && END.size === 7);
check("er(1-2) 画面の語・kiosk_person_end の語・kiosk_lock の語・DB が直に書く語は全部 KIOSK_END_REASONS の中",
  sub([...KIOSK_PERSON_END_REASONS, ...KIOSK_PERSON_END_DB_REASONS, ...KIOSK_LOCK_REASONS, ...KIOSK_DB_FIXED_REASONS], END).length === 0);
check("er(1-3) 画面の語は kiosk_person_end の語の中", sub(KIOSK_PERSON_END_REASONS, new Set(KIOSK_PERSON_END_DB_REASONS)).length === 0);
check("er(1-4) KIOSK_END_REASONS の語は、どれも送る所か書く所がある（使わない語を CHECK に置かない）",
  sameSet([...KIOSK_PERSON_END_DB_REASONS, ...KIOSK_LOCK_REASONS, ...KIOSK_DB_FIXED_REASONS], KIOSK_END_REASONS));
check("er(1-5) isKioskPersonEndReason＝3 語だけ通す", isKioskPersonEndReason("idle") && isKioskPersonEndReason("manual") && isKioskPersonEndReason("lock")
  && !isKioskPersonEndReason("done") && !isKioskPersonEndReason("transferred") && !isKioskPersonEndReason("LOCK") && !isKioskPersonEndReason(null));

// (2) 送る所の字（app・lib・components）
const files: string[] = [];
const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "node_modules" && !e.name.startsWith(".")) walk(p); } else if (/\.(ts|tsx)$/.test(e.name)) files.push(p); } };
for (const d of ["app", "lib", "components"]) walk(d);
const found = { endCall: [] as string[], rpcEnd: [] as string[], fetchEnd: [] as string[], rpcLock: [] as string[], leave: [] as string[] };
for (const f of files) {
  const s = src(f);
  for (const m of s.matchAll(/endKioskPersonSession\((?:[^()"]|\([^()]*\))*,\s*"([a-z_]+)"\s*\)/g)) found.endCall.push(m[1]);
  for (const m of s.matchAll(/rpc\("kiosk_person_end",\s*\{[^}]*p_reason:\s*"([a-z_]+)"/g)) found.rpcEnd.push(m[1]);
  for (const m of s.matchAll(/\/api\/kiosk\/person-end"[^\n]*?reason:\s*"([a-z_]+)"/g)) found.fetchEnd.push(m[1]);
  for (const m of s.matchAll(/rpc\("kiosk_lock",\s*\{\s*p_reason:\s*"([a-z_]+)"/g)) found.rpcLock.push(m[1]);
  if (f.replace(/\\/g, "/").endsWith("components/nox/kiosk-person-guard.tsx")) for (const m of s.matchAll(/\bleave\("([a-z_]+)"\)/g)) found.leave.push(m[1]);
}
const PERSON = new Set<string>(KIOSK_PERSON_END_REASONS), PERSON_DB = new Set<string>(KIOSK_PERSON_END_DB_REASONS), LOCK = new Set<string>(KIOSK_LOCK_REASONS);
check("er(2-1) endKioskPersonSession(…, \"語\") の語は画面の 3 語の中（見つけた数 2 以上＝ロックと戻る）", found.endCall.length >= 2 && sub(found.endCall, PERSON).length === 0, found.endCall);
check("er(2-2) rpc(\"kiosk_person_end\", { p_reason }) の語は kiosk_person_end の語の中（見つけた数 2 以上＝person-session の失敗・signout）", found.rpcEnd.length >= 2 && sub(found.rpcEnd, PERSON_DB).length === 0, found.rpcEnd);
check("er(2-3) fetch(\"/api/kiosk/person-end\", { reason }) の語は画面の 3 語の中（見つけた数 1 以上＝login）", found.fetchEnd.length >= 1 && sub(found.fetchEnd, PERSON).length === 0, found.fetchEnd);
check("er(2-4) rpc(\"kiosk_lock\", { p_reason }) の語は kiosk_lock の語の中（今は呼ぶ所 0）", sub(found.rpcLock, LOCK).length === 0, found.rpcLock);
check("er(2-5) guard の leave(\"語\") は画面の 3 語の中", sub(found.leave, PERSON).length === 0, found.leave);
check("er(2-6) 語の並びの直書き（\"idle\" | \"manual\" | \"lock\" ほか）が app・lib・components に残っていない（一覧は end-reasons.ts だけ）",
  files.every((f) => !/"idle"\s*\|\s*"manual"(\s*\|\s*"lock")?/.test(src(f))), files.filter((f) => /"idle"\s*\|\s*"manual"/.test(src(f))));
const route = src("app/api/kiosk/person-end/route.ts");
check("er(2-7) person-end の route は isKioskPersonEndReason で受ける語を絞る（一覧の外は manual）", route.includes("isKioskPersonEndReason(b.reason)") && route.includes('let reason: KioskPersonEndReason = "manual";'));
check("er(2-8) person-session-client と guard の型は KioskPersonEndReason",
  src("lib/nox/kiosk/person-session-client.ts").includes('reason: KioskPersonEndReason = "manual"') && src("components/nox/kiosk-person-guard.tsx").includes('const leave = (reason: KioskPersonEndReason = "idle") =>'));
// mig の字（収めた mig の全部）：直に書く語と、CHECK の最後の定義
const migDir = "supabase/migrations"; const migs = fs.readdirSync(migDir).filter((n) => n.endsWith(".sql")).sort();
const migLit: string[] = []; let lastCheck = "";
for (const n of migs) { const s = src(path.join(migDir, n)).replace(/--[^\n]*/g, ""); for (const m of s.matchAll(/end_reason\s*=\s*'([a-z_]+)'/g)) migLit.push(m[1]); const c = [...s.matchAll(/add constraint kiosk_sessions_end_reason_check check \(([^;]*)\);/g)]; if (c.length) lastCheck = c[c.length - 1][1]; }
const lastCheckWords = [...lastCheck.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
check("er(2-9) mig の最後の CHECK の語＝KIOSK_END_REASONS（1 対 1）", sameSet(lastCheckWords, KIOSK_END_REASONS), lastCheckWords);
check("er(2-10) mig が end_reason に直に書く語は全部 KIOSK_END_REASONS の中", migLit.length > 0 && sub(migLit, END).length === 0, [...new Set(migLit)]);

// (3) live（読むだけ）
async function main(): Promise<void> {
  let dbUrl = process.env.SUPABASE_DB_URL; if (!dbUrl) { try { process.loadEnvFile(".env.local"); } catch { /* no env */ } dbUrl = process.env.SUPABASE_DB_URL; }
  if (dbUrl) {
    const pc = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false }, application_name: "nox-verify-end-reasons" });
    await pc.connect();
    try {
      const ck = (await pc.query(`select (regexp_matches(pg_get_constraintdef(c.oid), '''([a-z_]+)''', 'g'))[1] w from pg_constraint c where c.conrelid = 'public.kiosk_sessions'::regclass and c.conname = 'kiosk_sessions_end_reason_check'`)).rows.map((r) => r.w as string);
      check("er(3-1) live の CHECK の語＝KIOSK_END_REASONS（1 対 1）", sameSet(ck, KIOSK_END_REASONS), ck);
      const lit = (await pc.query(`select p.proname, (regexp_matches(p.prosrc, 'end_reason\\s*=\\s*''([a-z_]+)''', 'g'))[1] w from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosrc like '%kiosk_sessions%'`)).rows as { proname: string; w: string }[];
      check("er(3-2) live の関数が end_reason に直に書く語＝KIOSK_DB_FIXED_REASONS（relogin・retired・transferred）", sameSet(lit.map((r) => r.w), KIOSK_DB_FIXED_REASONS), lit);
      const arg = (await pc.query(`select p.proname, m[1] ws from pg_proc p, regexp_matches(p.prosrc, 'p_reason not in \\(([^)]*)\\)') m where p.pronamespace = 'public'::regnamespace and p.proname in ('kiosk_person_end','kiosk_lock')`)).rows as { proname: string; ws: string }[];
      const words = (n: string) => (arg.find((r) => r.proname === n)?.ws ?? "").split(",").map((x) => x.trim().replace(/^'|'$/g, "")).filter(Boolean);
      check("er(3-3) live の kiosk_person_end が受ける語＝KIOSK_PERSON_END_DB_REASONS", sameSet(words("kiosk_person_end"), KIOSK_PERSON_END_DB_REASONS), words("kiosk_person_end"));
      check("er(3-4) live の kiosk_lock が受ける語＝KIOSK_LOCK_REASONS", sameSet(words("kiosk_lock"), KIOSK_LOCK_REASONS), words("kiosk_lock"));
      const vals = (await pc.query(`select coalesce(end_reason, '') w, count(*)::int n from public.kiosk_sessions group by 1`)).rows as { w: string; n: number }[];
      check("er(3-5) live の kiosk_sessions の end_reason の値は null か KIOSK_END_REASONS の中", vals.every((r) => r.w === "" || END.has(r.w)), vals);
    } finally { await pc.end(); }
  } else console.log("(3) skipped: SUPABASE_DB_URL なし");
  if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-end-reasons ALL PASS (${pass} assertions)`);
}
void main();
