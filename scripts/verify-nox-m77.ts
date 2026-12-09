/*
 * verify:nox-m77 — 便 C①（2026-11-04・M-77 ①＝期間の公開で配置キャスト全員に 1 通）＝純関数＋client／route の pin（env 不要・DB 不触）。
 *   ②（unfollow でブロック）③（紐付け解除）は 0195 待ち＝ここでは扱わない。
 * ★裁定589-b・c／590 Q7・Q10（12/8 R2-V の張り替え・1 対 1）: 期間の公開（と公開の一括の知らせ）は無くなった＝同じ「人ごとに 1 通・日を並べる」を
 *   確定の時に移した（1 回の操作で確定した行を人ごとに 1 通＝shiftConfirmedTargetsOf／shiftConfirmedBody／notifyConfirmed・LINE の種類は shift_published のまま「シフトの確定」）。
 *   使い方: npm run verify:nox-m77
 */
import fs from "node:fs";
import { shiftConfirmedBody, shiftConfirmedTargetsOf, SHIFT_PUBLISHED_LINE_KIND, CAST_NOTIF_BODY_MAX } from "../lib/nox/people/notify-text";
import { linePushKindOfNotif, LINE_PUSH_KINDS } from "../lib/nox/line/liff-endpoint";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail)}` : ""}`); };
const src = (p: string) => fs.readFileSync(p, "utf8");

const rows = [
  { cast_id: "c1", date: "2026-11-08", start_hm: "20:00", end_hm: "25:00" },
  { cast_id: "c2", date: "2026-11-07", start_hm: "19:00", end_hm: "24:00" },
  { cast_id: "c1", date: "2026-11-05", start_hm: "20:00", end_hm: "24:00" },
];
const t = shiftConfirmedTargetsOf(rows);
const sb = src("app/(manage)/shift/shift-board.tsx"), nt = src("lib/nox/people/notify.ts");
check("m77(1-1) 宛先＝その操作で確定した行のキャストだけ（まとめて確定は確定できた塊の、まだ確定でなかった行だけ渡す）・本人の日は日付順",
  [...t.keys()].sort().join(",") === "c1,c2" && t.get("c1")!.map((d) => d.date).join(",") === "2026-11-05,2026-11-08" && t.get("c2")!.length === 1
  && sb.includes('await notifyConfirmed(supabase, shifts.filter((x) => fixedIds.has(x.id) && x.status !== "confirmed"))'), [...t.entries()]);
const body = shiftConfirmedBody(t.get("c1")!);
check("m77(1-2) 文面＝「シフトが 2 日分確定しました。11/5（木） 20:00–翌00:00、11/8（日） 20:00–翌01:00」（翌表記は他画面と同じ）",
  body === "シフトが 2 日分確定しました。11/5（木） 20:00–翌00:00、11/8（日） 20:00–翌01:00", body);
const many = Array.from({ length: 40 }, (_, i) => ({ date: `2026-11-${String((i % 28) + 1).padStart(2, "0")}`, start: "20:00", end: "24:00" }));
const long = shiftConfirmedBody(many);
check("m77(1-3) 500 字を超えるときは日数だけ（CHECK の body ≤ 500 を守る）", long.length <= CAST_NOTIF_BODY_MAX && long === "シフトが 40 日分確定しました。マイページで確認してください", long);
check("m77(1-4) LINE 台帳の kind＝shift_published（既存の 4 kind の 1 つ・route の写像は shift_published をそのまま・他の shift_* は shift_changed）",
  SHIFT_PUBLISHED_LINE_KIND === "shift_published" && LINE_PUSH_KINDS.includes("shift_published") && linePushKindOfNotif("shift_published") === "shift_published" && linePushKindOfNotif("shift_added") === "shift_changed" && linePushKindOfNotif("other") === "notice");
check("m77(1-5) client＝確定の成功後に人ごとに 1 通（notifyConfirmed→notifyCasts・kind shift_added・lineKind shift_published・ref shifts:最初の行）・文言に人数・公開（shift_period_publish）は無い",
  !sb.includes('supabase.rpc("shift_period_publish"') && (sb.match(/人に通知\$\{r\.failed\.length \?/g) ?? []).length === 2
  && nt.includes('(id) => ({ kind: "shift_added", lineKind: SHIFT_PUBLISHED_LINE_KIND, body: shiftConfirmedBody(targets.get(id) ?? []), ref: firstId.has(id) ? notifRefOf("shifts", firstId.get(id) as string) : null })')
  && nt.includes("lineKind: p.lineKind ?? null, remind: p.remind === true") /* ★375（12/8 小さい物）の張り替え 1 対 1：route へは字と種類を送らず、通知の id と lineKind（無ければ null＝route が通知の種類を使う） */ && nt.includes("if (p.line !== false && !(await lineNotifyAllowedOf(supabase, p.castId, p.lineKind ?? p.kind, { remind: p.remind }))) line = \"off\";") && nt.includes("lineKind?: string"));

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-m77 ALL PASS (${pass} assertions)`);
