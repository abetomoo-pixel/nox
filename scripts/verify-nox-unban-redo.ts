/*
 * verify:nox-unban-redo — 食い違い 111（2026-12-01）：再雇用でログインの止めを外せなかった人の、やり直す道の係留（DB 不触・純関数とファイルを読むだけ）。
 *   npx tsx scripts/verify-nox-unban-redo.ts（env 不要）。
 *
 *  (1) retireAuthFailNoteOf: ban の失敗は今の文のまま・unban の失敗は「止めを外せませんでした」とやり直す場所を言う（「失効」と言わない）
 *  (2) unbanRedoShownOf: 在籍中・自分でない・オーナー（管理者を含む）は全員／店長はスタッフだけ（再雇用のボタンと同じ幅）
 *  (3) staff-board: 「ログインの止めを外し直す」は旗 0190 の後ろ・unbanRedoShownOf で出し・retireAuth(sel.id, "unban") を呼ぶ・確かめの文を出す
 *  (4) staff-board: retireAuth は失敗の注記を retireAuthFailNoteOf(mode) で足し、通ったかを返す・再雇用の後の unban の呼び出しは今のまま
 *  (5) route（/api/auth/retire）: unban は在籍中の人だけ（'still inactive'）＝在籍していない人には効かない
 *  (6) route の付け足し（mig staff_auth_unban_111 と一緒に当てる patch を当てた後だけ）: スタッフの unban は staff_auth_unban_note を通ってから updateUserById
 *  逆テスト（手動・1 回）: unbanRedoShownOf の `a.role === "staff"` を `true` にする→ ur(2-3) が赤・戻して緑。
 */
import fs from "node:fs";
import path from "node:path";
import { retireAuthFailNoteOf, unbanRedoShownOf, UNBAN_REDO_CONFIRM, UNBAN_REDO_DONE } from "../lib/nox/staff/retire-auth";
import { messageKindOf } from "../components/ui/toast"; // ★12/01: 失敗の文は赤（Toast の判定）

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}

// (1)
check("ur(1-1) ban の失敗の注記＝G-2 の字（★12/6・26：失敗の文は赤）", retireAuthFailNoteOf("ban") === "（ログインを止めることができませんでした。スタッフを開いて「ログインの止めをやり直す」からやり直せます）");
check("ur(1-2) unban の失敗の注記は「止めを外すことができませんでした」とやり直す場所を言う・「失効」と言わない", retireAuthFailNoteOf("unban").includes("ログインの止めを外すことができませんでした") && retireAuthFailNoteOf("unban").includes("「ログインの止めを外し直す」") && !retireAuthFailNoteOf("unban").includes("失効"));
// ★12/01 17:22 相談役「失敗の文は赤」: 再雇用の成功の文の後ろに付いても、Toast の判定（messageKindOf）は error（赤）
check("ur(1-3) 「再雇用しました」＋unban の失敗の注記・「ログインの止めを外し直す」の失敗（前の文なし）は、どちらも赤（messageKindOf＝error）", messageKindOf(`再雇用しました${retireAuthFailNoteOf("unban")}`) === "error" && messageKindOf(retireAuthFailNoteOf("unban")) === "error", messageKindOf(`再雇用しました${retireAuthFailNoteOf("unban")}`));

// (2)
const sh = (isActive: boolean, isSelf: boolean, isOwner: boolean, role: string) => unbanRedoShownOf({ isActive, isSelf, isOwner, role });
check("ur(2-1) 在籍していない人には出さない（先に再雇用）", !sh(false, false, true, "staff") && !sh(false, false, false, "staff"));
check("ur(2-2) 自分には出さない", !sh(true, true, true, "manager"));
check("ur(2-3) 店長はスタッフだけ・ほかの店長には出さない", sh(true, false, false, "staff") && !sh(true, false, false, "manager"));
check("ur(2-4) オーナー（管理者を含む）はスタッフにも店長にも出す", sh(true, false, true, "staff") && sh(true, false, true, "manager"));
check("ur(2-5) 確かめの文と通ったときの文", UNBAN_REDO_CONFIRM("山田").startsWith("山田 のログインの止めを外し直しますか？") && UNBAN_REDO_DONE.startsWith("ログインの止めを外しました"));

// (3)(4)
const root = process.cwd(); // repo の頭で走らせる（ほかの verify と同じ）
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const sb = src("app/(manage)/staff/staff-board.tsx");
check("ur(3-1) ボタンは旗 0190 の後ろ・unbanRedoShownOf で出す", sb.includes("{mig0190On() && unbanRedoShownOf({ isActive: sel.is_active, isSelf: isSelf(sel), isOwner, role: sel.role }) && ("));
check("ur(3-2) ボタンは確かめてから retireAuth(sel.id, \"unban\") を呼び、通ったら文を出す", sb.includes("data-staff-unban-redo={sel.id}") && sb.includes('if (!confirm(UNBAN_REDO_CONFIRM(users[sel.user_id]?.name ?? ""))) return;') && sb.includes('const ok = await retireAuth(sel.id, "unban");') && sb.includes("if (ok) setMsg(UNBAN_REDO_DONE);") && sb.includes(">ログインの止めを外し直す</button>"));
check("ur(4-1) retireAuth は失敗の注記を mode で分け、通ったかを返す", sb.includes('async function retireAuth(membershipId: string, mode: "ban" | "unban"): Promise<boolean> {') && sb.includes("if (!ok) setMsg((m) => `${m ?? \"\"}${retireAuthFailNoteOf(mode)}`);") && sb.includes("return ok;") && !sb.includes("（ログインの失効は後で再実行できます）"));
check("ur(4-2) 再雇用と在籍の解除の呼び出しは今のまま", sb.includes('if (ok) await retireAuth(sel.id, "unban"); // ★0190（裁定436 ①c）: 再雇用＝ban を解く') && sb.includes('if (ok) await retireAuth(sel.id, "ban"); // ★0190（裁定436 ①c）'));

// (5)(6)
const rt = src("app/api/auth/retire/route.ts");
check("ur(5-1) route: unban は在籍中の人だけ（still inactive）", rt.includes('if (!subjectActive) return NextResponse.json({ error: "still inactive" }, { status: 409 });'));
if (rt.includes("staff_auth_unban_note")) {
  const ub = rt.slice(rt.indexOf('if (mode === "unban") {'), rt.indexOf("// ── ③ ban"));
  check("ur(6-1) route: スタッフの unban は押した人のログインで staff_auth_unban_note を通す", ub.includes('if (kind === "staff") {') && ub.includes('await supabase.rpc("staff_auth_unban_note", { p_membership_id: id })'));
  check("ur(6-2) route: 関数が断ったら外さない（403／404／409）・返った ID だけを外す", ub.indexOf("if (eNote) {") < ub.indexOf("updateUserById(unbanTarget") && ub.includes("unbanTarget = noted;") && ub.includes('updateUserById(unbanTarget, { ban_duration: "none" })'));
  check("ur(6-3) route: ban の側は変えていない", rt.includes('updateUserById(authUserId, { ban_duration: BAN_FOREVER })') && rt.includes('reason: "other active role"'));
} else {
  console.log("（route の付け足しは未適用＝(6) は飛ばした）");
}

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-unban-redo OK (${pass} checks)`);
