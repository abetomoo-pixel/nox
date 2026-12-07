/**
 * verify-nox-deadline-extend（12/6・Agoora「良い形で」＝BANZEN の「希望の締切を延ばす」の形・DB を使わない）:
 *   公開済みの期間の希望の締切は ④ の窓で延ばすだけ（早める・空にするは画面に置かない）。上限は期間の終了日（DB の 'bad deadline'＝裁定569-2）。
 */
import fs from "node:fs";
import { DEADLINE_EXTEND_ERR_AFTER_END, DEADLINE_EXTEND_ERR_AT_END, DEADLINE_EXTEND_ERR_NOT_LATER, DEADLINE_EXTEND_ERR_PAST, DEADLINE_EXTEND_NOTE, DEADLINE_EXTEND_TITLE, extendErrorOf, extendMinOf, extendableOf } from "../lib/nox/shift/deadline-extend";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

const T = "2026-12-06", E = "2026-12-19";
check("de(1-1) 選べる一番早い日＝今の締切の翌日（今日より後のとき）", extendMinOf("2026-12-10", T) === "2026-12-11");
check("de(1-2) 締切が過ぎていれば今日から・締切なしも今日から", extendMinOf("2026-12-01", T) === T && extendMinOf(null, T) === T);
check("de(1-3) 締切の翌日がちょうど今日なら今日", extendMinOf("2026-12-05", T) === T);
check("de(2-1) 今の締切と同じ日・前の日は「延ばすだけ」の断り", extendErrorOf("2026-12-10", "2026-12-10", T, E) === DEADLINE_EXTEND_ERR_NOT_LATER && extendErrorOf("2026-12-10", "2026-12-08", T, E) === DEADLINE_EXTEND_ERR_NOT_LATER);
check("de(2-2) 今日より前は断る（締切が過ぎた期間で今日より前を選ぶ）", extendErrorOf("2026-12-01", "2026-12-03", T, E) === DEADLINE_EXTEND_ERR_PAST);
check("de(2-3) 期間の終了日より後は断る", extendErrorOf("2026-12-10", "2026-12-20", T, E) === DEADLINE_EXTEND_ERR_AFTER_END);
check("de(2-4) 今日・終了日・その間は通す（締切の日の当日も受け付ける＝今日でよい）", extendErrorOf("2026-12-01", T, T, E) === null && extendErrorOf("2026-12-10", E, T, E) === null && extendErrorOf(null, "2026-12-12", T, E) === null);
check("de(2-5) 空は断りを出さない（ボタンを押せなくする側）", extendErrorOf("2026-12-10", "", T, E) === null);
check("de(3-1) 終了日まで延ばし切った・終了日が今日より前＝延ばせない", !extendableOf(E, T, E) && !extendableOf("2026-12-01", T, "2026-12-05") && extendErrorOf(E, E, T, E) === DEADLINE_EXTEND_ERR_AT_END);
check("de(3-2) 延ばせる（終了日の前日まで・締切なし）", extendableOf("2026-12-18", T, E) && extendableOf(null, T, E));
check("de(4-1) 字：窓の題・説明（早められない事・公開中のシフトは変わらない事）", DEADLINE_EXTEND_TITLE === "希望の締切を延ばす" && DEADLINE_EXTEND_NOTE.includes("締切を早めることはできません") && DEADLINE_EXTEND_NOTE.includes("公開中のシフトは変わりません"));

const sb = src("app/(manage)/shift/shift-board.tsx");
const f0 = sb.indexOf("async function savePublishedDeadline"); const fn = sb.slice(f0, sb.indexOf("\n  }\n", f0) + 4);
check("de(5-1) 保存は extendErrorOf を通してから shift_period_set（published のまま）", fn.includes("extendErrorOf(pe.wish_deadline, v, bizToday, pe.end_date)") && fn.includes('p_wish_deadline: v, p_status: "published"'));
check("de(5-2) 早める・空にする確かめの窓を外した（「今日より前なので」「締切を空にします」が無い）", !sb.includes("今日より前なので、キャストはこの期間の希望を出せなくなります") && !sb.includes("締切を空にします。公開済みの期間は"));
check("de(5-3) ④：「締切を延ばす」のボタン・窓（今の締切／新しい締切の min＝extendMinOf・max＝終了日／説明／断り／やめる・延ばす）", sb.includes("data-shift-deadline-extend-open") && sb.includes("min={extendMinOf(p.wish_deadline, bizToday)} max={p.end_date}") && sb.includes("{DEADLINE_EXTEND_NOTE}") && sb.includes('<Message kind="error">{err}</Message>') && sb.includes(">やめる</button>") && sb.includes('"延ばす"}'));
check("de(5-4) 「締切を変える」の欄（日付の欄を直に置く形）は無い", !sb.includes(">締切を変える</button>"));

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-deadline-extend OK ${pass} checks（公開済みの期間の締切は延ばすだけ）`);
