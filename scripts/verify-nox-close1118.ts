/*
 * verify:nox-close1118 — 2026-11-18 夜 2（相談役 ①②）。DB 不触・env 不要。
 *  c(1) 締めの窓：押した時点で未会計か実査の未入力があれば締めずに中央の窓（見出し・理由・未会計の伝票を見る／未会計のまま締める（店長・オーナー）／このまま締める／閉じる）。
 *  c(2) 「未会計があっても強行」のチェックは外した・強行（p_force）は窓からだけ・ボタンのすぐ上に理由の 1 行・再締めも未会計は同じ窓。
 *  c(3) 明細のスライドの行（≤430px）：2 行目は折り返す（nowrap とはみ出しのスクロールをやめる）・文字の自動拡大の止め・大きさはほかの行と同じ。
 */
import fs from "node:fs";
import { closeBlockedLineOf, closeGuardReasonsOf, closeGuardTitleOf } from "../lib/nox/report/close-guard";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, d?: unknown) { if (ok) pass++; else fails.push(`${label}${d !== undefined ? `: ${JSON.stringify(d)}` : ""}`); }
const rb = fs.readFileSync("app/(manage)/report/report-board.tsx", "utf8");
const css = fs.readFileSync("app/globals.css", "utf8");

check("c(1-1) 文言：見出し・理由（未会計 n 件・実査の未入力の問い）・ボタンの上の 1 行",
  closeGuardTitleOf({ openN: 4, countedMissing: false }) === "まだ締められません" && closeGuardTitleOf({ openN: 0, countedMissing: true }) === "実査が未入力です"
  && JSON.stringify(closeGuardReasonsOf({ openN: 4, countedMissing: true })) === JSON.stringify(["未会計の伝票が 4 件あります", "実査（数えた現金）が未入力です"]) /* ★2026-11-20 夕（相談役 ⑧B）: 問いの文を混ぜない */ && closeGuardTitleOf({ openN: 4, countedMissing: false }, true) === "未会計の伝票があります"
  && closeBlockedLineOf(4) === "未会計 4 件のため、このままでは締められません");
check("c(1-2) 押した時点で未会計（open の伝票の数）と実査の空欄を確かめ、あれば窓を出して締めない",
  rb.includes("const openN = opts?.forced ? 0 : await openCheckCountNow();") && rb.includes('const countedMissing = !opts?.countedOk && counted === "";') && rb.includes('if (openN > 0 || countedMissing) { setCloseGuard({ openN, countedMissing, mode: "close" }); return; }')
  && rb.includes('.from("checks").select("id", { count: "exact", head: true }).eq("store_id", storeId).eq("status", "open")'));
check("c(1-3) 窓のボタン：未会計の伝票を見る（レジ）・未会計のまま締める（isManagerUp だけ）・このまま締める（実査だけのとき）・閉じる",
  rb.includes('data-close-guard-see="1">未会計の伝票を見る</a>') && rb.includes("{closeGuard.openN > 0 && isManagerUp && (") && rb.includes('data-close-guard-force="1"') && rb.includes(">未会計のまま締める</button>")
  && rb.includes('data-close-guard-counted="1"') && rb.includes(">このまま締める</button>") && rb.includes('data-close-guard-close="1">閉じる</button>') && rb.includes('<Modal onClose={() => setCloseGuard(null)} maxWidth={440} variant="dialog">') && fs.readFileSync("app/globals.css", "utf8").includes(".nox-modal-dialog { align-items: center; padding: 16px; }"));
check("c(2-1) 強行のチェックボックスは無い・p_force は窓からの forced だけ（締め・再締めとも）",
  !rb.includes("未会計があっても強行</label>") && !rb.includes("onChange={(e) => setForce(e.target.checked)}") && rb.includes("p_force: forced, p_idem_key: crypto.randomUUID(), // ★便 X13-G W-24") && (rb.match(/p_force: forced/g) ?? []).length === 2 && !rb.includes("p_force: force,"));
check("c(2-2) ボタンのすぐ上に理由の 1 行（未会計があるとき）・再締めも未会計は同じ窓（実査は聞かない）",
  rb.includes('data-close-reason="open"') && rb.indexOf('data-close-reason="open"') < rb.indexOf('data-close-submit="1"') && rb.includes('setCloseGuard({ openN, countedMissing: false, mode: "reclose", reportId })') && rb.includes("void recloseFromForm(g.reportId, true)"));
check("c(3-1) 明細のスライドの行（≤430px）：2 行目は折り返す・はみ出しのスクロールをやめる・文字の自動拡大の止め",
  css.includes("@media (max-width: 430px) { .nox-bd-l2 { display: block; margin-left: 0; white-space: normal; overflow-wrap: anywhere; font-size: inherit; } }")
  && css.includes(".nox-bd-row, .nox-bd-l2 { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }") && !css.includes(".nox-bd-l2 { display: block; margin-left: 0; white-space: nowrap; overflow-x: auto; }"));

// ★315（Agoora 2026-11-29 の決め 5）: 監査の「取消・巻き戻し」（＝会計・現金監査の「取消・返金・値引き」の枠）と日報の「取消・巻き戻し」の件数の名簿に 5 つの操作を足す。2 つの名簿は同じ字・同じ並び
{
  const ab = fs.readFileSync("app/(manage)/audit/audit-board.tsx", "utf8");
  const namesOf = (block: string | undefined) => [...(block ?? "").split("\n").map((l) => l.replace(/\/\/.*$/, "")).join("\n").matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const abList = namesOf(/key: "cancel", label: "取消・巻き戻し",\s*actions: \[([\s\S]*?)\],\s*\},/.exec(ab)?.[1]);
  const rbList = namesOf(/const CANCEL_ACTIONS = \[([\s\S]*?)\];/.exec(rb)?.[1]);
  const base12 = ["check_void", "check_remove_line", "drink_claim_void", "drink_claim_void_by_line_delete", "drink_claim_reject", "adv_cancel", "transport_cancel", "incentive_cancel", "daily_report_reclose", "payroll_reopen", "shift_wish_withdraw", "trial_reject"];
  const add5 = ["approval_approve", "approval_direct", "receipt_issue_void", "report_reopen", "daily_pay_cancel"];
  check("c(4-1) 315 監査の名簿＝今までの 12 個（同じ並び）＋ 5 つ＝17 個・重なり無し", JSON.stringify(abList) === JSON.stringify([...base12, ...add5]) && new Set(abList).size === 17, abList);
  check("c(4-2) 315 日報の名簿（CANCEL_ACTIONS）は監査の名簿と同じ字・同じ並び・件数の読みは .in(\"action\", CANCEL_ACTIONS) のまま", JSON.stringify(rbList) === JSON.stringify(abList) && rb.includes('.eq("store_id", storeId).in("action", CANCEL_ACTIONS).gte("at", startIso).lt("at", endIso);'), rbList);
  const migs = fs.readdirSync("supabase/migrations").filter((f) => f.endsWith(".sql")).map((f) => fs.readFileSync(`supabase/migrations/${f}`, "utf8")).join("\n");
  check("c(4-3) 315 足した 5 つは、関数の監査の呼び出しの字と同じ（収蔵の mig に audit_log_write('名前' がある）", add5.every((a) => migs.includes(`audit_log_write('${a}'`)), add5.filter((a) => !migs.includes(`audit_log_write('${a}'`)));
}

if (fails.length) { console.error(`✗ verify:nox-close1118 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-close1118 OK (${pass} checks)`);
