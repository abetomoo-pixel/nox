/* verify:nox-kiosk-signout — 店の端末のログアウト（0368・12/25 17:56:09 に当てた後＝旗は true・Agoora の決め 12/25・紙 S2/店の端末の便_前後案_1225.md の 5・DB 不触・env 不要）。
 *  ks(1) 分岐と字＝店長か経営者の PIN だけ通る形・断りの字・形の違う返りは通さない
 *  ks(2) 画面＝ホームの段だけ・旗の後ろ・この端末だけ切る・PIN を残さない・今ある物は残る
 *  ks(3) 監査の字
 */
import fs from "node:fs";
import { SIGNOUT_NET, SIGNOUT_ROLE, SIGNOUT_WRONG, signoutErrOf, signoutRpcErrOf } from "../lib/nox/kiosk/device-signout";
import { __set0368ForTest, mig0368On, MIG_0368_APPLIED } from "../lib/nox/rules-0175/flag";

let pass = 0; const fails: string[] = [];
const check = (name: string, ok: boolean, got?: unknown) => { if (ok) pass++; else fails.push(name + (got === undefined ? "" : ` got=${JSON.stringify(got)}`)); };
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r\n/g, "\n");
const NOW = Date.parse("2026-12-25T12:00:00Z");

check("ks(1-1) ok true だけが通る", signoutErrOf({ ok: true }) === null && [null, undefined, {}, { ok: false }].every((r) => signoutErrOf(r) === SIGNOUT_NET));
check("ks(1-2) スタッフかキャストの PIN＝店長か経営者の PIN を", signoutErrOf({ ok: false, reason: "role" }) === "店長か経営者の PIN を入れてください" && SIGNOUT_ROLE === "店長か経営者の PIN を入れてください");
check("ks(1-3) 違う PIN・同じ PIN の人が 2 人＝PIN が違います", ["wrong_pin", "ambiguous"].every((reason) => signoutErrOf({ ok: false, reason }) === SIGNOUT_WRONG));
check("ks(1-4) ロック中＝残りの分", ["locked", "device_locked"].every((reason) => signoutErrOf({ ok: false, reason, locked_until: "2026-12-25T12:03:10Z" }, NOW) === "失敗が続いたためロック中です（あと 4 分で解除）"), signoutErrOf({ ok: false, reason: "locked", locked_until: "2026-12-25T12:03:10Z" }, NOW));
check("ks(1-5) 通信・固定・権限の断り", signoutRpcErrOf("TypeError: Failed to fetch") === SIGNOUT_NET && signoutRpcErrOf("device bound").includes("固定されています") && !signoutRpcErrOf("forbidden").includes("forbidden"));

const kp = src("app/kiosk/page.tsx"), c = src("components/nox/kiosk-device-signout.tsx");
const sel = kp.slice(kp.indexOf('{phase === "select" && ('), kp.indexOf('{phase === "pin" && target && ('));
check("ks(2-1) 旗の後ろ・ホームの段の中だけに 1 つ・いちばん下", (kp.match(/<KioskDeviceSignout /g) ?? []).length === 1 && sel.includes("{mig0368On() && <KioskDeviceSignout ") && sel.lastIndexOf("nox-kioskgrid") < sel.indexOf("<KioskDeviceSignout "));
__set0368ForTest(true); const on = mig0368On(); __set0368ForTest(false); const off = mig0368On(); __set0368ForTest(null);
check("ks(2-2) 旗は 1 つ（既定は flag.ts の値）", on && !off && MIG_0368_APPLIED === true && mig0368On() === true);
check("ks(2-3) 関数が通った後にだけ、この端末だけを切る（scope local）", c.indexOf('rpc("kiosk_device_signout"') < c.indexOf("if (e) { setErr(e); return; }") && c.indexOf("if (e) { setErr(e); return; }") < c.indexOf('signOut({ scope: "local" })') && (c.match(/signOut\(/g) ?? []).length === 1);
check("ks(2-4) PIN は毎回消す・固定の印は触らない", c.includes('finally { setPin(""); setBusy(false); }') && !/removeItem|localStorage|kiosk_device_unbind/.test(c));
check("ks(2-5) 端末でないアカウントの画面の「ログアウト」は残る", kp.includes('<button onClick={async () => { await supabase.auth.signOut(); setPhase("login"); }}'));
check("ks(2-6) 押せる高さ 44・字 14／16／18", (c.match(/minHeight: 44/g) ?? []).length === 3 && [...c.matchAll(/fontSize: ([\d.]+)/g)].every((m) => ["14", "16", "18"].includes(m[1])));
const up = src("components/nox/kiosk-unlock-pad.tsx"), th = src("lib/nox/ui/theme.ts");
check("ks(2-7) 端末の押せない時は灰の枠と灰の字（出勤・退勤・休憩・解除・ログアウト）・薄い青を残さない", /export const btnOff: CSSProperties = \{ border: "1px solid var\(--line2\)", background: "transparent", color: "var\(--sub\)", boxShadow: "none", opacity: 1, cursor: "default" \};/.test(th) && (kp.match(/: t\.btnOff\) \}/g) ?? []).length === 4 && (up.match(/: t\.btnOff\) \}/g) ?? []).length === 1 && (c.match(/: t\.btnOff\) \}/g) ?? []).length === 1 && ![kp, up].some((s) => /opacity: (pinOk\(pin\)|pin\.length >= 4) \? 1 : 0\.\d/.test(s)));
check("ks(2-8) 押せない条件は変えていない", (kp.match(/disabled=\{!pinOk\(pin\) \|\| busy\}/g) ?? []).length === 4 && up.includes("disabled={pin.length < 4 || busy}") && c.includes("disabled={busy || !ok}"));
check("ks(3-1) 監査の字＝店の端末のログインを終了", src("lib/nox/audit/action-label.ts").includes('kiosk_device_signout: "店の端末のログインを終了"'));

if (fails.length) { console.error(`verify:nox-kiosk-signout FAIL ${fails.length} / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-kiosk-signout ALL PASS (${pass} assertions)`);
