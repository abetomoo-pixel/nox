// verify:nox-pay-lock（案 2・Agoora 12/15「作る」・mig 0321 の下書き・DB を使わない）
//   pl(1) 純関数 lib/nox/payroll/pay-lock.ts（期の窓＝凍結の窓が先・無ければ月の窓・finalized／paid だけ）
//   pl(2) 断りの字（「確定を解除」にそろえる＝相談役 12/15 の足し 1）・rpcErrJa／errJa／kintai-edit
//   pl(3) 0321 の形：単一トランザクション・guard（583／144／162・md5 を repo の最後の定義と照らす）・内部の関数は 4 ロール revoke・grant なし
//   pl(4) 0321 の 11 本＝repo の最後の定義の写しに、鍵の行だけを足した（ほかは 1 字も変えない）・断る語は 'cast pay finalized'
//   pl(5) 打刻の修正（punch_correction_apply）は断らない・要対応に attend_before／attend_after・画面の字「出勤日数 +1」
//   pl(6) 鍵を当てない物：shift_tier_realign（今日より後の日だけ＝確定は期が終わってから）・shift_wish_decide（過去の日を断る）
//   pl(7) シフトの画面：確定シフトの日の窓は、確定した月の日に追加・時刻変更・削除を出さない（状態「確定済みの月」だけ）
//   DB を使う項（L-0〜L-9：断る・解除の後は直せる・解除で明細 0 行＝attend_dates は作り直し）は verify:nox-g17-db（門の中で 0321 を当てた後に流す）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { CAST_PAY_LOCKED_ERR, CAST_PAY_LOCKED_MSG, CAST_PAY_LOCKED_STATE, CAST_PAY_PAID_ERR, CAST_PAY_PAID_MSG, CAST_PAY_PAID_STATE, monthBoundsOf, payLockOf, payLockStateOf, payLockWindowsOf, payLockedOn } from "../lib/nox/payroll/pay-lock";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { errJa } from "../lib/nox/errors";
import { finalizeGuardOf, PERIOD_NOT_ENDED } from "../lib/nox/payroll/finalize-guard"; // ★門 18a の頭（相談役 12/15）
import { attentionChangeOf, attentionDaysDiffOf, type AttentionRow } from "../lib/nox/payroll/attention";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail === undefined ? "" : " :: " + JSON.stringify(detail).slice(0, 400)}`); };
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
const MIG = "supabase/migrations/0321_cast_pay_period_lock.sql";
const NAMES = ["attendance_set", "shift_set", "shift_bulk_set", "shift_bulk_set_daily", "shift_remove", "shift_confirm_bulk", "shift_cast_confirm", "shift_cast_decline", "punch_correction_apply", "shift_auto_apply", "shift_auto_clear"];

// ── pl(1) ──
check("pl(1-1) 月の窓＝初日〜末日（2 月・うるう年・12 月）・形が違えば null", JSON.stringify([monthBoundsOf("2026-02"), monthBoundsOf("2028-02"), monthBoundsOf("2026-12"), monthBoundsOf("2026-13"), monthBoundsOf(null)])
  === JSON.stringify([{ start: "2026-02-01", end: "2026-02-28" }, { start: "2028-02-01", end: "2028-02-29" }, { start: "2026-12-01", end: "2026-12-31" }, null, null]));
const wins = payLockWindowsOf([{ period: "2026-10", status: "finalized" }, { period: "2026-11", period_start: "2026-10-26", period_end: "2026-11-25", status: "paid" }, { period: "2026-12", status: "draft" }, { period: "壊れた" }]);
check("pl(1-2) 凍結の窓が先・無ければ月・draft と壊れた行は入れない", JSON.stringify(wins) === JSON.stringify([{ start: "2026-10-01", end: "2026-10-31", kind: "finalized" }, { start: "2026-10-26", end: "2026-11-25", kind: "paid" }]), wins);
check("pl(1-3) ★(A) 鍵の種類：窓が重なれば paid を先・確定だけの日は finalized・外は null・状態の字 2 つ", payLockOf("2026-10-28", wins) === "paid" && payLockOf("2026-10-05", wins) === "finalized" && payLockOf("2026-12-05", wins) === null && payLockOf("x", wins) === null && payLockStateOf("paid") === "支払い済みの月" && payLockStateOf("finalized") === "確定済みの月" && payLockStateOf(null) === null && payLockedOn("2026-10-28", wins) && payLockOf("2026-10-28", [{ start: "2026-10-01", end: "2026-10-31" }]) === "finalized");
check("pl(1-3) 窓の端は入る・外は入らない・形の違う日は false", payLockedOn("2026-10-01", wins) && payLockedOn("2026-11-25", wins) && !payLockedOn("2026-11-26", wins) && !payLockedOn("2026-09-30", wins) && !payLockedOn("2026/10/05", wins) && !payLockedOn(null, wins) && !payLockedOn("2026-10-05", []));

// ── pl(2) ──
const pb = src("app/(manage)/payroll/payroll-board.tsx");
check("pl(2-1) 断りの字は給与の画面のボタン「確定を解除」にそろう（取り消すの字を使わない）", CAST_PAY_LOCKED_MSG === "給与を確定した月です。直す時は、給与で確定を解除してください" && pb.includes(">確定を解除</h3>") && />\s*確定を解除\s*</.test(pb.slice(pb.indexOf("onClick={() => void reopen()}"))) && !/取り消/.test(CAST_PAY_LOCKED_MSG));
check("pl(2-2) 断りの語は 'cast pay finalized'（'period finalized' はほかの 8 本が別の字で使う）・rpcErrJa と errJa が同じ字", CAST_PAY_LOCKED_ERR === "cast pay finalized" && rpcErrJa(CAST_PAY_LOCKED_ERR) === CAST_PAY_LOCKED_MSG && errJa(CAST_PAY_LOCKED_ERR) === CAST_PAY_LOCKED_MSG && rpcErrJa("period finalized") === "この日を含む給与は確定済みのため変更できません");
check("pl(2-4) ★(A) 支払い済みの月の断り 'cast pay paid'＝「支払い済みの月です。直せるのは打刻の修正だけです」（解除を案内しない）・rpcErrJa・errJa・勤怠の表の訳が同じ字", CAST_PAY_PAID_ERR === "cast pay paid" && CAST_PAY_PAID_MSG === "支払い済みの月です。直せるのは打刻の修正だけです" && !/解除/.test(CAST_PAY_PAID_MSG) && rpcErrJa(CAST_PAY_PAID_ERR) === CAST_PAY_PAID_MSG && errJa(CAST_PAY_PAID_ERR) === CAST_PAY_PAID_MSG && src("components/nox/kintai-edit.tsx").includes("if (msg.trim() === CAST_PAY_PAID_ERR) return CAST_PAY_PAID_MSG;") && CAST_PAY_PAID_STATE === "支払い済みの月");
check("pl(2-3) 勤怠の表（kintai-edit）の訳にも同じ字（表の柵は今のまま＝canEdit は変えない）", src("components/nox/kintai-edit.tsx").includes("if (msg.trim() === CAST_PAY_LOCKED_ERR) return CAST_PAY_LOCKED_MSG;"));

// ── pl(3) ──
const mig = src(MIG);
check("pl(3-1) 単一トランザクション（begin／commit 各 1）・lock_timeout", (mig.match(/^begin;$/gm) ?? []).length === 1 && (mig.match(/^commit;$/gm) ?? []).length === 1 && mig.includes("set local lock_timeout = '10s';"));
check("pl(3-2) guard：前の数 583／144／162・cast_pay_lock_of がまだ無い・頭に検証クエリと貼り先の証明", mig.includes("if v_f <> 583 or v_t <> 144 or v_p <> 162 then raise exception") && mig.includes("proname = 'cast_pay_lock_of') then raise exception '0321: cast_pay_lock_of がもうある'") && !mig.includes("cast_pay_locked_on") && mig.includes("--     select 'nox-project-proof', count(*) from public.orgs;") && mig.includes("584／144／162"));
check("pl(3-3) 内部の関数：4 ロール revoke・grant なし・期の窓（凍結が先・period_bounds）・finalized と paid", mig.includes("revoke execute on function public.cast_pay_lock_of(uuid, date) from public, anon, authenticated, service_role;") && !/grant[^;]*cast_pay_lock_of/i.test(mig) && mig.includes(" returns text\n") && mig.includes("select max(pr.status) from public.payroll_runs pr")
  && mig.includes("lateral public.period_bounds(pr.period) pb") && mig.includes("pr.status in ('finalized', 'paid')") && mig.includes("p_date between coalesce(pr.period_start, pb.period_start) and coalesce(pr.period_end, pb.period_end)"));
// repo の最後の定義（0321 より前）
const migDir = "supabase/migrations";
const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql") && f < "0321").sort();
function lastDef(name: string, only?: string[]): { file: string; body: string } | null {
  let r: { file: string; body: string } | null = null;
  for (const f of only ?? files) {
    const s = src(path.join(migDir, f));
    const re = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\s*\\(`, "gi"); let m: RegExpExecArray | null;
    while ((m = re.exec(s))) { const rest = s.slice(m.index); const d = /\bas\s+(\$[a-z_]*\$)/i.exec(rest); if (!d) continue; const st = d.index + d[0].length; const en = rest.indexOf(d[1], st); if (en > st) r = { file: f, body: rest.slice(st, en) }; }
  }
  return r;
}
function migDefOf(name: string): string | null {
  const re = new RegExp(`create\\s+or\\s+replace\\s+function\\s+public\\.${name}\\s*\\(`, "i"); const m = re.exec(mig); if (!m) return null;
  const rest = mig.slice(m.index); const d = /\bas\s+(\$[a-z_]*\$)/i.exec(rest)!; const st = d.index + d[0].length; return rest.slice(st, rest.indexOf(d[1], st));
}
const md5 = (s: string) => crypto.createHash("md5").update(s, "utf8").digest("hex");
const guardOk = NAMES.map((n) => { const r = lastDef(n); return { n, ok: !!r && mig.includes(`('${n}','${md5(r.body).slice(0, 8)}')`), file: r?.file }; });
check("pl(3-4) guard の md5（頭 8 字）は 11 本とも repo の最後の定義の本体と同じ・翻訳元の行が頭にある", guardOk.every((x) => x.ok && mig.includes(`--   ${x.n} ← ${x.file}`)), guardOk.filter((x) => !x.ok));
check("pl(3-5) punch_correction_apply の翻訳元は 0320", guardOk.find((x) => x.n === "punch_correction_apply")?.file === "0320_open_break.sql");

// ── pl(4) ──
const strip = (b: string) => b.replace(/'punch_kind', r\.kind,\n\s*'attend_before', v_att_before, 'attend_after', v_att_after\)\);[^\n]*/, "'punch_kind', r.kind));")
  .split("\n").filter((l) => !/★0321|cast_pay_lock_of|v_pay_lock|^\s*v_att_after\s+boolean;$/.test(l)).join("\n");
const same = NAMES.map((n) => { const a = migDefOf(n), b = lastDef(n); return { n, ok: !!a && !!b && strip(a) === b.body }; });
check("pl(4-1) 11 本とも、鍵の行を外すと repo の最後の定義と 1 字も違わない", same.every((x) => x.ok), same.filter((x) => !x.ok));
const raises = Object.fromEntries(NAMES.map((n) => [n, ((migDefOf(n) ?? "").match(/raise exception 'cast pay %', v_pay_lock;/g) ?? []).length]));
check("pl(4-2) 断る行：shift_set は 2（新しい日と直す前の日）・ほかの 9 本は 1・punch_correction_apply は 0", raises.shift_set === 2 && raises.punch_correction_apply === 0 && NAMES.filter((n) => n !== "shift_set" && n !== "punch_correction_apply").every((n) => raises[n] === 1), raises);
check("pl(4-3) 断る行は本人・店の照合の後（attendance_set は forbidden の後・shift_remove は has attendance の前・shift_cast_confirm は bad status の後）", (() => {
  const at = migDefOf("attendance_set")!, rm = migDefOf("shift_remove")!, cc = migDefOf("shift_cast_confirm")!;
  return at.indexOf("cast_pay_lock_of") > at.lastIndexOf("raise exception 'forbidden'") && rm.indexOf("cast_pay_lock_of") < rm.indexOf("'has attendance'") && rm.indexOf("cast_pay_lock_of") > rm.lastIndexOf("'forbidden'") && cc.indexOf("cast_pay_lock_of") > cc.indexOf("'bad status'");
})());
check("pl(4-4) 自動配置の 2 本（UI は撤去・RPC は残る）は消す行と入れる日の両方を見る", /cast_pay_lock_of\(s\.store_id, s\.date\)\) from public\.shifts s where s\.period_id = p_period_id and s\.source = 'auto' and s\.status = 'planned'/.test(migDefOf("shift_auto_apply") ?? "") && /cast_pay_lock_of\(w\.store_id, w\.date\)\) from public\.shift_wishes w where w\.id = any\(v_ids\)/.test(migDefOf("shift_auto_apply") ?? "") && /v_pay_lock := greatest\(/.test(migDefOf("shift_auto_apply") ?? "") && /cast_pay_lock_of/.test(migDefOf("shift_auto_clear") ?? ""));

// ── pl(5) ──
const pca = migDefOf("punch_correction_apply") ?? "";
check("pl(5-1) 打刻の修正は断らない（裁定315）・出勤の有無を直す前と後で読む・要対応の detail に 2 つ", !/cast pay finalized/.test(pca) && pca.indexOf("v_att_before := exists") < pca.indexOf("if r.punch_id is not null then") && pca.indexOf("v_att_after := exists") > pca.indexOf("update public.punch_corrections set punch_id = v_pid") && pca.includes("'attend_before', v_att_before, 'attend_after', v_att_after"));
const row = (d: Partial<AttentionRow["detail"]>): AttentionRow => ({ id: "a", cast_id: "c", cast_name: "x", kind: "post_finalize_punch", detail: { punch_kind: "in", biz_date: "2026-10-10", before: null, after: "2026-10-10T11:00:00Z", ...d }, created_at: "", resolved_at: null, resolved_by: null });
check("pl(5-2) 要対応の字：日数が変わる時だけ「・出勤日数 +1／−1」・0321 より前の行（2 つが無い）は今の字のまま", attentionDaysDiffOf(row({ attend_before: false, attend_after: true })) === 1 && attentionDaysDiffOf(row({ attend_before: true, attend_after: false })) === -1 && attentionDaysDiffOf(row({})) === null
  && attentionChangeOf(row({ attend_before: false, attend_after: true })).endsWith("・出勤日数 +1") && attentionChangeOf(row({ attend_before: true, attend_after: false })).endsWith("・出勤日数 −1") && !attentionChangeOf(row({ attend_before: true, attend_after: true })).includes("出勤日数") && !attentionChangeOf(row({})).includes("出勤日数"));

// ── pl(6) ──
const rr = lastDef("shift_tier_realign_rows");
check("pl(6-1) shift_tier_realign は今日より後の日だけ（sh.date > rg.today）＝確定した月に届かない＝0321 に入れない", !!rr && rr.body.includes("sh.date > rg.today") && !/shift_tier_realign/.test(mig.replace(/^--.*$/gm, "")), rr?.file);
const fin = lastDef("payroll_finalize");
check("pl(6-2) 確定は期が終わってから（payroll_finalize の period not ended）＝今日より後の日は確定した期に入らない", !!fin && fin.body.includes("'period not ended'"), fin?.file);
check("pl(6-3) ★門 18a（鍵の土台）: finalizeGuardOf は「期の終わり < 今日の営業日」の時だけ通す（同じ日・後の日は period not ended）", finalizeGuardOf("2026-11-30", "2026-12-01").ok === true && finalizeGuardOf("2026-11-30", "2026-11-30").ok === false && finalizeGuardOf("2026-12-31", "2026-12-15").ok === false && (finalizeGuardOf("2026-12-31", "2026-12-15") as { code?: string }).code === PERIOD_NOT_ENDED);

// ── pl(7) ──
const sb = src("app/(manage)/shift/shift-board.tsx");
check("pl(7-1) 確定シフトの日の窓：確定した月の日は追加・時刻変更・削除を出さない・状態「確定済みの月」・窓は payroll_runs の finalized／paid から", CAST_PAY_LOCKED_STATE === "確定済みの月"
  && sb.includes("const payLocked = payLockedOn(selDate, payLockWins);") && sb.includes("{isManagerUp && !payLocked && (<>") && sb.includes("{isManagerUp && !payLocked && (/* ★便 M-13") && sb.includes("data-roster-pay-locked={selDate}>{payLockState}</span>") && sb.includes("const payLockState = payLockStateOf(payLockOf(selDate, payLockWins));")
  && sb.includes('.from("payroll_runs").select("period, period_start, period_end, status").eq("store_id", storeId).in("status", ["finalized", "paid"])'));

// ★0321 (イ)（相談役 12/15・紙 12-2 節）: 旗 reopen_flow が OFF の店の解除のカード
{
  const pb2 = src("app/(manage)/payroll/payroll-board.tsx");
  const off = pb2.slice(pb2.indexOf("{reopenFlow === false && ("), pb2.indexOf("{reopenFlow === true && (<>"));
  const { helpSpotNxOf } = require("../lib/nox/help/spots") as typeof import("../lib/nox/help/spots");
  check("pl(8-1) 旗は店ごとに flag_enabled で読む（読めない間・読めない時は null＝ボタンも OFF の字も出さない）", pb2.includes("supabase.rpc(\"flag_enabled\", { p_key: \"reopen_flow\", p_store_id: storeId })") && pb2.includes("setReopenFlow(error ? null : data === true)") && pb2.includes("useState<boolean | null>(null)"));
  check("pl(8-2) OFF の時は理由の欄と「確定を解除」のボタンと薄い説明を出さない（ON の時だけの塊の中）", off.length > 0 && !off.includes("reopenReason") && !off.includes("void reopen()") && !off.includes("var(--sub)") && pb2.indexOf("{reopenFlow === true && (<>") < pb2.indexOf("placeholder=\"解除の理由（必須・200 字まで）\"") && pb2.indexOf("onClick={() => void reopen()}") < pb2.indexOf("</>)}", pb2.indexOf("{reopenFlow === true && (<>")));
  check("pl(8-3) OFF の字は濃い「締め解除フローが OFF です」・オーナーは入口「店舗設定 › シフトと打刻 › 機能の公開」（/master/store-profile?tab=shift#feature-flags）・店長は「オーナーが ON にすると使えます」", off.includes(">締め解除フローが OFF です<") && off.includes("color: \"var(--ink)\"") && off.includes("href=\"/master/store-profile?tab=shift#feature-flags\"") && off.includes(">店舗設定 › シフトと打刻 › 機能の公開</Link>") && off.includes(">オーナーが ON にすると使えます</p>") && /isOwner\s*\?\s*<Link/.test(off) && src("app/(manage)/master/feature-flags-panel.tsx").includes("id=\"feature-flags\""));
  check("pl(8-4) その場の［？］は NX-0642（答えが qa に入るまでは出さない＝onlyIfReady）", off.includes("<HelpQ spot=\"payroll.reopen_flow\" onlyIfReady />") && helpSpotNxOf("payroll.reopen_flow") === "NX-0642");
  check("pl(8-5) 0321 の断る行は旗を見ない（OFF の店にも鍵）", !/reopen_flow/.test(mig.slice(mig.indexOf("create or replace function public.cast_pay_lock_of"))));
}

if (fails.length) { console.error(`✗ verify:nox-pay-lock 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-pay-lock OK (${pass} checks)`);
