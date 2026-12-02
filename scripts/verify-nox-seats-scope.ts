/*
 * verify:nox-seats-scope — 食い違い 58（2026-12-01）：マスタ › 席・卓 の読み直しも、開いたときと同じ店（今見ている店）で絞るかの係留（DB 不触・ファイルを読むだけ）。
 *   npx tsx scripts/verify-nox-seats-scope.ts（env 不要）。
 *
 *  (1) page.tsx: 開いたときは ★0203 の seatIds（今見ている店の席）で絞り、絞ったかどうかを scoped={seatIds !== null} で渡す
 *  (2) seats-board.tsx: reload() は scoped かつ storeId があれば .eq("store_id", storeId) で絞る・列は page と同じ 5 本・並びは sort_order
 *  (3) seats-board.tsx: 保存（saveSeat）と並べ替え（moveSeat）の後は reload() を呼ぶ（読み直しの道は reload の 1 本だけ＝ほかに seats を読む所が無い）
 *  (4) seat_reorder に渡す p_store_id は storeId（読み直しの店と同じ）
 *  逆テスト（手動・1 回）: reload の `scoped && storeId ? q.eq("store_id", storeId) : q` を `q` に戻す→ ss(2-1) が赤・戻して緑。
 */
import fs from "node:fs";
import path from "node:path";

let pass = 0;
const fails: string[] = [];
function check(label: string, ok: boolean, detail?: string) {
  if (ok) pass++;
  else fails.push(`${label}${detail ? `: ${detail}` : ""}`);
}
const root = process.cwd(); // repo の頭で走らせる（ほかの verify と同じ）
const src = (p: string) => fs.readFileSync(path.join(root, p), "utf8");
const page = src("app/(manage)/master/seats/page.tsx");
const board = src("app/(manage)/master/seats/seats-board.tsx");

// (1)
check("ss(1-1) page: ★0203 の seatIds で最初の一覧を絞る", page.includes('.from("seats").select("id").eq("store_id", storeId)') && page.includes("const seats = seatIds ? (seats0 ?? []).filter((x) => seatIds.has(x.id as string)) : seats0;"));
check("ss(1-2) page: scoped={seatIds !== null} を SeatsBoard に渡す", page.includes("scoped={seatIds !== null}"));

// (2)
const reloadBody = board.slice(board.indexOf("async function reload()"), board.indexOf("async function moveSeat("));
check("ss(2-1) reload: scoped かつ storeId のとき store_id で絞る", reloadBody.includes('(scoped && storeId ? q.eq("store_id", storeId) : q).order("sort_order")'), reloadBody.slice(0, 300));
check("ss(2-2) reload: 列は page と同じ 5 本", reloadBody.includes('.select("id, name, kind, sort_order, is_active")') && page.includes('.select("id, name, kind, sort_order, is_active")'));
check("ss(2-3) props: scoped は既定 false（旗 false の今のままの形）", board.includes("hiddenKinds = [], scoped = false }") && board.includes("scoped?: boolean;"));

// (3)
const saveBody = board.slice(board.indexOf("async function saveSeat()"), board.indexOf("return (", board.indexOf("async function saveSeat()")));
const moveBody = board.slice(board.indexOf("async function moveSeat("), board.indexOf("async function openChecksOnSeat("));
check("ss(3-1) saveSeat の後は reload()", saveBody.includes("await reload();"));
check("ss(3-2) moveSeat の後は reload()", moveBody.includes("await reload();"));
check("ss(3-3) seats を読むのは reload の 1 か所だけ", (board.match(/from\("seats"\)/g) ?? []).length === 1, String((board.match(/from\("seats"\)/g) ?? []).length));

// (4)
check("ss(4-1) seat_reorder の p_store_id は storeId", moveBody.includes('supabase.rpc("seat_reorder", { p_store_id: storeId, p_ids: ids })'));

if (fails.length) {
  console.error(`FAIL ${fails.length} 件 / pass ${pass}`);
  for (const f of fails) console.error(" - " + f);
  process.exit(1);
}
console.log(`verify:nox-seats-scope OK (${pass} checks)`);
