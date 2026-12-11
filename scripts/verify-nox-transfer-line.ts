/*
 * verify:nox-transfer-line — 異動で LINE の連携が外れる時の 1 行（86 の画面の側）と、DB の 0309 の判定の 1 対 1（2026-12-09 相談役）
 *   画面の判定＝lib/nox/staff/transfer-line.ts（純関数）・DB の判定＝0309 の staff_transfer_store の「★異動の後始末」の LINE の枝。
 *   式が 2 つにならないよう、DB の判定の 4 行（TRANSFER_LINE_SQL）が mig と本番の本文に 1 字も違わず入っている事と、純関数がその 4 行と同じ意味（場面の表）である事を見る。
 *  (1) 字の全文一致／(2) 判定の場面の表（DB の枝の意味）／(3) 画面の結線（staff-board の確かめの窓・字の直書きが他に無い）／(4) mig の字（最後の staff_transfer_store）／(5) live（読むだけ＝本文に 4 行）
 *  使い方: npm run verify:nox-transfer-line（(5) は .env.local の SUPABASE_DB_URL）
 *  ★0309 を本番に当て、mig を supabase/migrations に収める便で f0 に足す（当てる前は (4)(5) が赤）。f0 の走行中には足さない（教訓135）。
 */
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { TRANSFER_LINE_SQL, TRANSFER_LINE_UNLINK_NOTE, transferLineChannelOf, transferLineNoteOf, transferLineOutcomeOf, type TransferLineOutcome } from "../lib/nox/staff/transfer-line";
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");
const NOTE = "LINE の連携が外れます。新しい店で、連携のリンクを発行して付け直してください。";

// (1) 字
check("tl(1-1) 確かめの窓の 1 行＝字の案（相談役 12/9）と全文一致", TRANSFER_LINE_UNLINK_NOTE === NOTE, TRANSFER_LINE_UNLINK_NOTE);

// (2) 場面の表＝DB の枝の意味（① 移り先に連携＝keep_target ② 両方あって同じ＝move ③ ほか＝remove・異動元に連携が無ければ none）
const C = "1650000309", D = "1650009030";
const cases: [boolean, boolean, unknown, unknown, TransferLineOutcome][] = [
  [false, false, C, C, "none"], [false, true, C, D, "none"], [false, false, null, null, "none"],
  [true, true, C, C, "keep_target"], [true, true, C, D, "keep_target"], [true, true, null, null, "keep_target"],
  [true, false, C, C, "move"],
  [true, false, C, D, "remove"], [true, false, C, null, "remove"], [true, false, null, C, "remove"], [true, false, null, null, "remove"],
  [true, false, "", "", "remove"], [true, false, C, "", "remove"], [true, false, "", C, "remove"], [true, false, 1650000309, 1650000309, "remove"],
];
for (const [linked, targetLinked, fromChannel, toChannel, want] of cases) {
  const got = transferLineOutcomeOf({ linked, targetLinked, fromChannel, toChannel });
  check(`tl(2) linked=${linked} target=${targetLinked} from=${JSON.stringify(fromChannel)} to=${JSON.stringify(toChannel)} → ${want}`, got === want, got);
}
check("tl(2-n) 1 行を出すのは remove の時だけ", transferLineNoteOf({ linked: true, targetLinked: false, fromChannel: C, toChannel: D }) === NOTE
  && transferLineNoteOf({ linked: true, targetLinked: false, fromChannel: C, toChannel: C }) === null
  && transferLineNoteOf({ linked: true, targetLinked: true, fromChannel: C, toChannel: D }) === null
  && transferLineNoteOf({ linked: false, targetLinked: false, fromChannel: C, toChannel: D }) === null);
check("tl(2-c) チャネルの読み＝nullif(x, '') と同じ（空と文字列でない物は null）", transferLineChannelOf("") === null && transferLineChannelOf(null) === null && transferLineChannelOf(undefined) === null && transferLineChannelOf(C) === C);

// (3) 画面の結線
const sb = src("app/(manage)/staff/staff-board.tsx");
check("tl(3-1) staff-board の異動の確かめの窓が transferLineNoteOf を読み、confirm の字の後ろに 1 行を足す",
  sb.includes('import { transferLineNoteOf } from "@/lib/nox/staff/transfer-line";')
  && sb.includes("const transferLineNote = transferLineNoteOf({ linked: lineLinked.has(sel.id), targetLinked: !!transferTarget && lineLinked.has(transferTarget.id), fromChannel: transferChOf(sel.store_id), toChannel: transferChOf(eStore) });")
  && sb.includes('へ異動しますか？（出戻りは元の権限設定で復帰します）${transferLineNote ? `\\n${transferLineNote}` : ""}`)) return;'));
check("tl(3-2) 前と後の店のチャネルは login_channel_id だけを読む（line_config の全部を読まない）",
  sb.includes('supabase.from("stores").select("id, login_channel_id:line_config->>login_channel_id").in("id", [sel.store_id, eStore])'));
check("tl(3-3) 異動の RPC の呼び方は今のまま", sb.includes('await rpc("異動", "staff_transfer_store", { p_membership_id: sel.id, p_new_store_id: eStore });'));
const files: string[] = [];
const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== "node_modules" && !e.name.startsWith(".")) walk(p); } else if (/\.(ts|tsx)$/.test(e.name)) files.push(p); } };
for (const d of ["app", "lib", "components"]) walk(d);
const withNote = files.filter((f) => src(f).includes("LINE の連携が外れます")).map((f) => f.replace(/\\/g, "/"));
check("tl(3-4) 字の直書きは transfer-line.ts の 1 か所だけ", withNote.length === 1 && withNote[0] === "lib/nox/staff/transfer-line.ts", withNote);

// (4) mig の字（最後の staff_transfer_store の定義）
const migDir = "supabase/migrations"; let lastBody = "", lastFile = "";
for (const n of fs.readdirSync(migDir).filter((x) => x.endsWith(".sql")).sort()) {
  const s = src(path.join(migDir, n)).replace(/\r/g, "");
  for (const m of s.matchAll(/^CREATE OR REPLACE FUNCTION public\.staff_transfer_store\([\s\S]*?\bAS \$function\$([\s\S]*?)\$function\$/gim)) { lastBody = m[1]; lastFile = n; }
}
const lines = Object.values(TRANSFER_LINE_SQL);
const idx = lines.map((l) => lastBody.indexOf(l));
check("tl(4-1) 最後の staff_transfer_store の mig に判定の 4 行が 1 字も違わず・この順で入っている", idx.every((i) => i >= 0) && idx.every((v, i) => i === 0 || idx[i - 1] < v), { lastFile, idx });
check("tl(4-2) 移す枝の中身（subject_id と store_id を付け替え）と消す枝が mig にある",
  lastBody.includes("update public.line_links set subject_id = v_result, store_id = p_new_store_id, updated_at = now()") && (lastBody.match(/delete from public\.line_links where org_id = v_org and subject_kind = 'membership' and subject_id = p_membership_id;/g) ?? []).length === 2, lastFile);

// (5) live（読むだけ）
async function main(): Promise<void> {
  let dbUrl = process.env.SUPABASE_DB_URL; if (!dbUrl) { try { process.loadEnvFile(".env.local"); } catch { /* no env */ } dbUrl = process.env.SUPABASE_DB_URL; }
  if (dbUrl) {
    const pc = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false }, application_name: "nox-verify-transfer-line" });
    await pc.connect();
    try {
      const body = ((await pc.query(`select replace(prosrc, chr(13), '') b from pg_proc where oid = to_regprocedure('public.staff_transfer_store(uuid, uuid)')`)).rows[0]?.b ?? "") as string;
      const li = lines.map((l) => body.indexOf(l));
      check("tl(5-1) 本番の staff_transfer_store の本文に判定の 4 行が 1 字も違わず・この順で入っている", li.every((i) => i >= 0) && li.every((v, i) => i === 0 || li[i - 1] < v), li);
      check("tl(5-2) 本番の本文と mig の最後の定義が同じ（本文の字）", body.length > 0 && body === lastBody.replace(/\r/g, ""), { live: body.length, mig: lastBody.length });
    } finally { await pc.end(); }
  } else console.log("(5) skipped: SUPABASE_DB_URL なし");
  if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-transfer-line ALL PASS (${pass} assertions)`);
}
void main();
