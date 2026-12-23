/**
 * verify:nox-m149 — シフトの状態の説明を 1 枚の手順図に（2026-11-10 相談役＝外部レビュー）
 *  ① 手順図＝希望の受付 → 確認 → 確定 → 本人へ公開（components/nox/shift-flow.tsx・シフトの「作る」の手順の下に折りたたみ）
 *  ② 各一覧の状態の名前を段に対応（希望＝審査中／採用・確認待ち／採用・確定・期間＝作成中／募集中／配置中／公開済み・シフト＝planned／proposed／confirmed）
 *  ③ 実装に無い機能の説明（自動配置）を画面から削る
 *  ④ 確定したとき、その日を含む期間が未公開なら「まだ本人には公開されません」を 1 行
 * ★裁定589（12/8 R2-V の張り替え・1 対 1）: 「本人へ公開」の段と期間を外した＝手順は 3 段（希望の受付 → 確認 → 確定）・期間の状態はどの段にも載らない・
 *   shiftFlowStageOf は status だけ・periodFlowStageOf／UNPUBLISHED_NOTE／confirmNoteOf は無い・確定の 5 か所の 1 行は「本人に通知」／「N 人に通知」（確定の時に知らせが届く）。
 */
import fs from "node:fs";
import * as FLOW from "../lib/nox/shift/flow"; // ★裁定589（12/8 R2-V）: 外した名前は「無い事」を名前で見る
import { WISH_STATE_LABEL } from "../lib/nox/shift/wish-state";
import { PERIOD_STAGE_LABEL } from "../lib/nox/shift/period-stage";
const { FLOW_LABEL, FLOW_NOTE, FLOW_STAGES, FLOW_STATE_NAMES, shiftFlowStageOf } = FLOW;
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${JSON.stringify(detail).slice(0, 400)}` : ""}`); };
const J = JSON.stringify;
const src = (p: string) => fs.readFileSync(p, "utf8");

check("m149(1-1) 段＝3 つ（希望の受付 → 確認 → 確定）・★裁定589: 「本人へ公開」の段は無い（確定はいつの分でも本人に見える）", J(FLOW_STAGES.map((k) => FLOW_LABEL[k])) === J(["希望の受付", "確認", "確定"]));
const named = new Set<string>(Object.values(FLOW_STATE_NAMES).flat());
const wishNames = [WISH_STATE_LABEL.pending, WISH_STATE_LABEL.accepted_wait, WISH_STATE_LABEL.accepted_fixed];
const periodNames = Object.values(PERIOD_STAGE_LABEL);
check("m149(2-1) 希望の状態（審査中／採用・確認待ち／採用・確定）がどれかの段に載る・★裁定589: 期間の状態（作成中／募集中／配置中／公開済み）はどの段にも載らない（期間が無い）", wishNames.every((x) => named.has(x)) && periodNames.every((x) => !named.has(x)), [...wishNames.filter((x) => !named.has(x)), ...periodNames.filter((x) => named.has(x))]);
check("m149(2-2) シフトの status → 段＝planned／proposed は確認・confirmed は確定（★裁定589: 公開の有無で分けない）", shiftFlowStageOf("planned") === "check" && shiftFlowStageOf("proposed") === "check" && shiftFlowStageOf("confirmed") === "fixed");
check("m149(2-3) ★裁定589: 期間の status → 段（periodFlowStageOf）は無い・shiftFlowStageOf は引数 1 つ", !("periodFlowStageOf" in FLOW) && shiftFlowStageOf.length === 1);
const SB = src("app/(manage)/shift/shift-board.tsx");
check("m149(1-2) シフトの「作る」に手順図（★便 C の q: シフト作成の手順の折りたたみの中・要約は 3 段）・★裁定589: 今いる段（期間の実効の段）は無い", !SB.includes('<Fold name="shift-flow"') && SB.includes("howtoExtra={<ShiftFlow storeDecides={storeDecides} />}") && src("app/(manage)/shift/plan-board.tsx").includes('{howtoExtra && <div style={{ marginTop: 12 }} data-plan-howto-flow="1">') /* ★便 C の q（相談役 12/19 17:45）: 帯は頁から外し、中身はシフト作成の手順の中へ（字はそのまま） */ && !SB.includes("periodFlowStageOf(") && !SB.includes("<ShiftFlow current="));
check("m149(2-4) 一覧の状態の札に段（title と data-flow-stage）＝3 か所", (SB.match(/title=\{shiftFlowTitleOf\(/g) ?? []).length === 3 && (SB.match(/data-flow-stage=\{shiftFlowStageOf\(/g) ?? []).length === 3);
const SF = src("components/nox/shift-flow.tsx");
check("m149(1-3) 手順図の部品＝ol・段ごとに名前・説明・状態の名前・今いる段は .on・店が決める店は希望の受付を薄く", SF.includes('<ol className="nox-shiftflow" aria-label="シフトの流れ"') && SF.includes('className={`${current === k ? "on" : ""}${storeDecides && k === "wish" ? " skip" : ""}`}') && SF.includes('{FLOW_STATE_NAMES[k].join("・")}'));
const visible = ["app/(manage)/casts/casts-board.tsx", "app/(manage)/shift/shift-board.tsx", "components/nox/shift-flow.tsx", "lib/nox/shift/flow.ts"].map((p) => [p, src(p).split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l) && !l.includes("{/*")).join("\n")] as const);
const auto = visible.filter(([, s]) => /自動配置の候補|自動で配置します/.test(s)).map(([p]) => p);
check("m149(3-1) 実装に無い「自動配置」の説明を画面に出さない（キャストのシフト希望の方式の注記を直した）", auto.length === 0 && src("app/(manage)/casts/casts-board.tsx").includes("キャストのスマホ（シフト希望／休み希望）に効きます"), auto);
// ★裁定589-c（12/8 R2-V の張り替え）: 確定の時の 1 行＝「まだ本人には公開されません」（未公開の期間）→「本人に通知」（確定はいつの分でも本人に見え、確定の時に知らせが届く）
check("m149(4-1) 確定の注（UNPUBLISHED_NOTE・confirmNoteOf）は無い・確定の段の説明は「確定した時に本人に知らせが届き、マイページに出る」", !("UNPUBLISHED_NOTE" in FLOW) && !("confirmNoteOf" in FLOW) && FLOW_NOTE.fixed.includes("確定した時に本人に知らせが届き"));
check("m149(4-2) 確定する 5 か所（希望の採用・一括採用・調整して確定・希望を調整して確定・まとめて確定）の字に「本人に通知」／「N 人に通知」・confirmNoteOf の呼び出しは 0",
  (SB.match(/confirmNoteOf\(/g) ?? []).length === 0 && SB.includes('"希望どおり採用し確定しました（本人に通知）"') && SB.includes("件を希望どおり採用し確定しました（${r.sent} 人に通知")
  && SB.includes('（時刻は直しました）" : ""}` : "調整して確定しました（本人に通知）");') /* ★上の段の便 C の張り替え（相談役 12/23 夜・見本「同じ日を 1 行に」） */ && SB.includes(': sendBack ? "調整してキャストへ送り返しました（確認待ち）" : "調整して確定しました（本人に通知）");') && SB.includes("const sentText = `（${r.sent} 人に通知"));

if (fails.length) { console.error(`✗ verify:nox-m149 失敗 ${fails.length}（成功 ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-m149 OK (${pass} checks)`);
console.log("M-149 シフトの流れ＝希望の受付→確認→確定（★裁定589: 本人へ公開の段は無い）・状態の名前を段に対応・自動配置の説明を削除・確定時は本人に通知");
