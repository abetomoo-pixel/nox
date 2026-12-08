/**
 * verify-nox-g-1206（束 G の小さい直し・12/6・相談役 12/6 21:09 の 3・DB を使わない）:
 *   G-1 給与の下書きの読み込み：shortfall の同期の前と後で行の中身を比べ、変わったら計算し直す・画面は「調整控除」の一覧を読み直す。
 *   G-2 26：スタッフのログインの止めに失敗した時の注記を赤に。G-3 66：「同じ名前がすでにあります」を赤に。G-4 9：マスタの待遇の割り当ての古い字 3 つを月の字に。
 *   DL の足し：① の期間の「編集」で、公開済みの期間の締切は変えない（④ の「締切を延ばす」だけ）。
 */
import fs from "node:fs";
import { messageKindOf } from "../components/ui/toast";
import { retireAuthFailNoteOf } from "../lib/nox/staff/retire-auth";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// G-1
const pv = src("app/api/payroll/preview/route.ts");
const iSync = pv.indexOf('rpc("payroll_shortfall_sync"'), iBefore = pv.indexOf("const sfBefore = await sfSig();"), iAfter = pv.indexOf("shortfallChanged = (await sfSig()) !== sfBefore;"), iRe = pv.indexOf("if (shortfallChanged) draft = await computePayrollDraft(");
check("g(1-1) G-1：同期の前に行の中身を読み、同期の後に比べ、変わった時だけ計算し直す（順＝前の読み→同期→後の読み→計算し直し）", iBefore > 0 && iBefore < iSync && iSync < iAfter && iAfter < iRe, `${iBefore}・${iSync}・${iAfter}・${iRe}`);
check("g(1-2) G-1：比べる中身＝この run の source 'shortfall' の行（キャスト・日・額・理由・シフト）・draft は let", pv.includes('.select("cast_id, biz_date, amount, reason, target_shift_id").eq("run_id", runRow.id as string).eq("source", "shortfall")') && pv.includes("let draft = await computePayrollDraft("));
check("g(1-3) G-1：返りに shortfallChanged・画面はそれで「調整控除」の一覧を読み直す", pv.includes("shortfallSynced, shortfallChanged }") && src("app/(manage)/payroll/payroll-board.tsx").includes("if (j.shortfallChanged === true) void reloadAdjRows();"));
// G-1 の直し（12/7・相談役 13:30 の 2b）: preview() は loadRun（setRows(null) を持つ関数）を呼ばない＝返した行を消さない
{
  const pb = src("app/(manage)/payroll/payroll-board.tsx");
  const bodyOf = (head: string) => { const i = pb.indexOf(head); if (i < 0) return ""; let d = 0; for (let k = pb.indexOf("{", i + head.length - 1); k < pb.length; k++) { if (pb[k] === "{") d++; else if (pb[k] === "}" && --d === 0) return pb.slice(i, k + 1); } return ""; };
  const noCmt = (s: string) => s.replace(/\/\/[^\n]*/g, ""); // 行のコメントの字（「loadRun() は rows を…」）を拾わない
  const lr = noCmt(bodyOf("const loadRun = useCallback(async () => {")), pvb = noCmt(bodyOf("async function preview(): Promise<Row[] | null> {")), ra = noCmt(bodyOf("async function reloadAdjRows(): Promise<void> {"));
  check("g(1-5) G-1 の直し：preview() の本文から loadRun を呼ばない（loadRun は setRows(null) を持つ）・setRows(null) は失敗の時の 1 か所だけ", lr.includes("setRows(null);") && pvb.length > 0 && !/\bloadRun\s*\(/.test(pvb) && (pvb.match(/setRows\(null\)/g) ?? []).length === 1 && pvb.indexOf("setRows(null)") < pvb.indexOf("return null;"), `loadRun:${lr.length}・preview:${pvb.length}`);
  // 注（相談役 12/7 15:03 の 3）: reloadAdjRows は run の行がまだ無い時（runInfo が null）は何もしない＝それでよい。route が shortfallChanged を true で返すのは run の行が draft で在る時だけ（preview の route :25）なので、run の行が無いまま一覧を読み直す場面は無い。
  check("g(1-6) G-1 の直し：reloadAdjRows は調整控除の一覧だけを読み直す（rows・run に触らない）・読み始めの run の id と今の id が同じ時だけ入れる", ra.length > 0 && ra.includes('from("payroll_adjustments")') && ra.includes("setAdjRows(") && !/setRows\(|setRunInfo\(|loadRun\s*\(/.test(ra) && ra.indexOf("if (runIdRef.current !== rid) return;") > 0 && ra.indexOf("if (runIdRef.current !== rid) return;") < ra.indexOf("setAdjRows("), `${ra.length}`);
}
check("g(1-4) G-1：確定の route は今のまま（返りの数で見て計算し直す）", src("app/api/payroll/finalize/route.ts").includes("if (Number(nSf) > 0) draft = await computePayrollDraft("));
// G-2
const ban = retireAuthFailNoteOf("ban");
check("g(2-1) G-2：ban の失敗の注記は失敗と言い、やり直す場所を言う・赤（前の文なし・「在籍を解除しました」の後ろのどちらも error）", ban.includes("ログインを止めることができませんでした") && ban.includes("「ログインの止めをやり直す」") && messageKindOf(ban) === "error" && messageKindOf(`在籍を解除しました${ban}`) === "error", messageKindOf(ban));
// G-3
const dup = rpcErrJa("duplicate name");
check("g(3-1) G-3：'duplicate name' の和文は赤（error）", dup === "同じ名前がすでにあります。別の名前にしてください" && messageKindOf(dup) === "error", `${dup}・${messageKindOf(dup)}`);
// G-4
const cs = src("app/(manage)/master/cast-comp/comp-sections.tsx");
check("g(4-1) G-4：列見出しは「適用する月」（2 か所）・「適用開始日」の見出しは無い", (cs.match(/"適用する月" \/\* ★G-4/g) ?? []).length === 2 && !cs.includes('"適用開始日", "上書き"'));
check("g(4-2) G-4：適用履歴の見出しと断りの字（旗 true）が月の字", cs.includes("適用履歴（新しい順・今のものは「〜現在」）") && cs.includes('mig0205On() ? "適用する月は、今の割り当ての月より後の月にしてください"') && !cs.includes("適用開始日は、現在の適用開始日より後の日付にしてください"));
// DL の足し
const sb = src("app/(manage)/shift/shift-board.tsx");
// ★裁定589・590 Q8（12/8 R2-V の張り替え）: ① 期間を作る（期間の編集の締切の欄・公開済みの期間の締切の字）と ④ の「締切を延ばす」（裁定574）は外した＝期間の締切が無い（休みの希望の締切は店の設定 wish_off_deadline_*）
check("g(5-1) DL→589：① の期間の編集（締切の欄 pDeadline・公開済みの期間の締切の字）と ④ の「締切を延ばす」は無い", !sb.includes('data-period-deadline-fixed="published"') && !sb.includes("（公開済みの期間の締切は ④ の「締切を延ばす」で延ばします）") && !sb.includes("<DatePicker value={pDeadline}") && !sb.includes("data-shift-deadline-extend-open"));

if (fails.length) { console.error(`FAIL ${fails.length} 件 / pass ${pass}`); for (const f of fails) console.error(" - " + f); process.exit(1); }
console.log(`verify:nox-g-1206 OK ${pass} checks（束 G の小さい直し＝G-1〜G-4・DL の足し）`);
