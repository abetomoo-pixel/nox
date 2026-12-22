/**
 * verify-nox-l-1203（束 L・12/3・DB を使わない）: 食い違い 114（退店・在籍解除でセッションを消す＝裁定573-6・mig 0273）・112（兼務の字）・26（ログインの止めをやり直す）・124（端末の止め・消去の失敗を赤で）。
 *   (1) mig 0273 の本体（収蔵）：関数 1 本・柵・auth.sessions の delete・監査・ACL・commit が 1 つ
 *   (2) route（/api/auth/retire）：ban の後に押した人のログインで auth_sessions_revoke・失敗は警告（ban は戻さない）・兼務は今のまま
 *   (3) 店の端末の本人セッションが消えた時：middleware が /kiosk?person_end=1 へ・/kiosk が控えた端末のセッションへ戻す
 *   (4) 112・26 の字とボタン（スタッフ・キャスト）
 *   (5) 124 の字とやり直しのボタン（端末）
 */
import fs from "node:fs";
import { BAN_REDO_CONFIRM, BAN_REDO_DONE, RETIRE_OTHER_ROLE_NOTE_CAST, RETIRE_OTHER_ROLE_NOTE_STAFF, STAFF_RETIRE_CONFIRM, banRedoShownOf, retireAuthFailNoteOf } from "../lib/nox/staff/retire-auth";
import { KIOSK_AUTH_DELETE_FAIL_TEXT, KIOSK_BAN_FAIL_TEXT, KIOSK_BAN_REDO_LABEL } from "../lib/nox/kiosk/device-errors";
import { messageKindOf } from "../components/ui/toast";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: string) => { if (ok) pass++; else fails.push(`${label}${detail ? `: ${detail}` : ""}`); };

// (1)
const mig = src("supabase/migrations/0273_auth_sessions_revoke_114.sql");
check("l(1-1) 0273：関数 1 本（auth_sessions_revoke(p_kind text, p_id uuid) returns integer・SECURITY DEFINER・search_path public）", mig.includes("CREATE OR REPLACE FUNCTION public.auth_sessions_revoke(p_kind text, p_id uuid)\n RETURNS integer\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'"));
check("l(1-2) 0273：柵＝null・役 owner／manager・デモ不可・店長は自店・在籍していない人だけ・兼務は断る", mig.includes("if v_org is null or v_role is null then raise exception 'forbidden'; end if;") && mig.includes("if v_role not in ('owner','manager') then raise exception 'forbidden'; end if;") && mig.includes("if coalesce(v_demo, false) then raise exception 'forbidden'; end if;") && mig.includes("if v_role = 'manager' and v_store is distinct from public.auth_store_id() then raise exception 'forbidden'; end if;") && mig.includes("if v_active then raise exception 'still active'; end if;") && mig.includes("raise exception 'other active role';"));
check("l(1-3) 0273：その人の auth.sessions を消して、消した時だけ監査 auth_sessions_revoke", mig.includes("delete from auth.sessions s where s.user_id = v_auth;") && mig.includes("perform public.audit_log_write('auth_sessions_revoke', p_kind || ':' || p_id::text, null,"));
check("l(1-4) 0273：ACL＝public と anon を外し authenticated に付ける・commit は 1 つ（最後）", mig.includes("revoke execute on function public.auth_sessions_revoke(text, uuid) from public, anon;") && mig.includes("grant execute on function public.auth_sessions_revoke(text, uuid) to authenticated;") && (mig.match(/^commit;$/gm) ?? []).length === 1 && mig.trimEnd().endsWith("commit;"));
// (2)
const rt = src("app/api/auth/retire/route.ts");
const ban = rt.slice(rt.indexOf("// ── ③ ban"));
check("l(2-1) route：ban の後に押した人のログインで auth_sessions_revoke（p_kind・p_id）", ban.indexOf('updateUserById(authUserId, { ban_duration: BAN_FOREVER })') < ban.indexOf('rpc("auth_sessions_revoke", { p_kind: kind, p_id: id })') && ban.includes("const supabase = await createClient();"));
check("l(2-2) route：消せなかった時は警告で返す（ban は戻さない）・兼務は今のまま ban もしない", ban.includes('if (eRv) return NextResponse.json({ ok: true, banned: true, sessions_revoked: null, warn:') && rt.includes('reason: "other active role"') && ban.indexOf('reason: "other active role"') < ban.indexOf("auth_sessions_revoke"));
// (3)
const mw = src("lib/supabase/middleware.ts"), kp = src("app/kiosk/page.tsx");
check("l(3-1) middleware：ログインの無い保護パスで本人の印の cookie があれば /kiosk?person_end=1 へ・cookie を消す（ログインの画面より先）", mw.includes("if (!user && isProtected && request.cookies.get(KIOSK_PERSON_COOKIE)?.value) {") && mw.includes('url.pathname = "/kiosk"; url.search = "?person_end=1";') && mw.includes('redirect.cookies.set(KIOSK_PERSON_COOKIE, "", { path: "/", maxAge: 0 });') && mw.indexOf("request.cookies.get(KIOSK_PERSON_COOKIE)") < mw.indexOf("if (!user && isProtected) {"));
check("l(3-2) /kiosk：ログインが無く ?person_end=1 なら leaveKioskPersonLogin（控えた端末のセッションへ）", kp.includes('if (!user && new URLSearchParams(window.location.search).get("person_end") === "1") { await leaveKioskPersonLogin(supabase); return; }'));
// (4)
const sb = src("app/(manage)/staff/staff-board.tsx"), cb = src("app/(manage)/casts/casts-board.tsx");
check("l(4-1) 112：在籍を解除する前の確かめは「即時に失効」と言わず、兼務の人のことを書く", !sb.includes("ログイン権限が即時に失効します") && STAFF_RETIRE_CONFIRM("A").startsWith("A の在籍を解除しますか？") && STAFF_RETIRE_CONFIRM("A").includes("キャストとしてのログインは続きます") && sb.includes('if (!confirm(STAFF_RETIRE_CONFIRM(users[sel.user_id]?.name ?? ""))) return;'));
check("l(4-2) 112：兼務で止めなかった時に注記（スタッフ・キャスト）", sb.includes('if (ok && mode === "ban" && j.banned === false && j.reason === "other active role") setMsg((m) => `${m ?? ""}${RETIRE_OTHER_ROLE_NOTE_STAFF}`);') && cb.includes("retireNote = RETIRE_OTHER_ROLE_NOTE_CAST;") && RETIRE_OTHER_ROLE_NOTE_STAFF.includes("キャストとしてのログインは続きます") && RETIRE_OTHER_ROLE_NOTE_CAST.includes("スタッフとしてのログインは続きます"));
check("l(4-3) 26：在籍していない人に「ログインの止めをやり直す」（スタッフ＝retireAuth ban・キャスト＝route の ban）・在籍中・自分には出さない", banRedoShownOf({ isActive: false, isSelf: false, isOwner: false, role: "staff" }) && !banRedoShownOf({ isActive: true, isSelf: false, isOwner: true, role: "staff" }) && !banRedoShownOf({ isActive: false, isSelf: true, isOwner: true, role: "staff" }) && !banRedoShownOf({ isActive: false, isSelf: false, isOwner: false, role: "manager" }) && sb.includes("data-staff-ban-redo={sel.id}") && sb.includes('const ok = await retireAuth(sel.id, "ban");') && cb.includes("data-cast-ban-redo={selCast.id}") && cb.includes('body: JSON.stringify({ kind: "cast", id: c.id, mode: "ban" })'));
check("l(4-4) 26：字（確かめ・済み）・ban の失敗の注記は G-2 の字（★12/6・赤）（unban-redo の pin）", BAN_REDO_CONFIRM("A").startsWith("A のログインの止めをやり直しますか？") && BAN_REDO_DONE.startsWith("ログインの止めをやり直しました") && retireAuthFailNoteOf("ban") === "（ログインを止めることができませんでした。スタッフを開いて「ログインの止めをやり直す」からやり直せます）");
check("l(4-5) 26：キャストの「ログインの止めをやり直す」は自分の行で中央（.nox-actions）・状態の行には置かない（12/4 相談役 3c）", cb.includes('<div className="nox-actions" style={{ marginTop: 6 }} data-cast-ban-redo-row="1">') && !cb.slice(cb.indexOf('castLeaveRejoin(selCast, "rejoin")'), cb.indexOf('castLeaveRejoin(selCast, "rejoin")') + 160).includes('data-cast-ban-redo'));
check("l(4-7) ★114（裁定588）：在籍を解除する前の確かめに、店の端末（キオスク）の PIN も消える事の 1 文（キャストの退店の窓の「キオスク打刻ができなくなります」とそろえる）・PIN を消すのは staff_deactivate（0228）", STAFF_RETIRE_CONFIRM("A").includes("ログインを止めます。店の端末（タブレット）の PIN も消え、店の端末での打刻ができなくなります。開いている画面は") && src("app/(manage)/casts/casts-board.tsx").includes("店の端末での打刻ができなくなります") && /delete from public.staff_pin where membership_id = p_membership_id;/.test(src("supabase/migrations/0228_retire_login_line.sql")));
check("l(4-6) 112：確かめと済みの字は「次に読み込んだ時に」戻る（その場で戻るとは言わない・12/4 相談役 3b）", STAFF_RETIRE_CONFIRM("A").includes("開いている画面は、次に読み込んだ時にログインの画面へ戻ります") && !STAFF_RETIRE_CONFIRM("A").includes("開いている画面もログインの画面に戻します") && BAN_REDO_DONE.includes("次に読み込んだ時に"));
// (6) 12/4 相談役 3d：過去の伝票の窓の脚
const pcd = src("app/(manage)/register/past-check-detail.tsx"), css = src("app/globals.css");
check("l(6-1) 過去の伝票の窓の脚＝.nox-actions--stack（幅 480 以下は縦に 1 列・同じ幅・中央・字は折り返さない）", pcd.includes('className="nox-pcd-act"') /* ★レジの便 5: 窓の脚は .nox-pcd-act（中央・600 以下は［領収書を出す］が 1 段・ほかが 1 段・字は折らない・高さ 44） */ && css.includes(".nox-pcd-act { display: flex; flex-wrap: wrap; justify-content: center;") && css.includes("@media (max-width: 480px) { .nox-actions.nox-actions--stack { flex-direction: column; align-items: stretch; } .nox-actions.nox-actions--stack > * { width: 100%; box-sizing: border-box; text-align: center; white-space: nowrap; } }"));
check("l(1-5) 0273 の注：アクセストークンの期限は本番 1,440 分（≤1 時間の字は無い）", mig.includes("本番の期限は 1,440 分") && !mig.includes("≤1 時間"));
// (5)
const kdp = src("app/(manage)/master/kiosk-device-panel.tsx");
check("l(5-1) 124：無効化で auth_banned false＝赤の字とやり直しのボタン・削除で auth_deleted false＝赤の字（成功の字の頭で始めない）", kdp.includes("if (j.auth_banned === false) { setMsg(KIOSK_BAN_FAIL_TEXT); setBanRetry(d); }") && kdp.includes('setMsg(j.auth_deleted === false ? KIOSK_AUTH_DELETE_FAIL_TEXT : "端末を削除しました");') && kdp.includes("data-kiosk-ban-redo={banRetry.id}") && !/^(端末を無効化しました|端末を削除しました)/.test(KIOSK_BAN_FAIL_TEXT) && !/^(端末を無効化しました|端末を削除しました)/.test(KIOSK_AUTH_DELETE_FAIL_TEXT) && KIOSK_BAN_REDO_LABEL === "ログインの止めをやり直す");
check("l(5-2) 新しい失敗の字は、どれも Message の判定で赤（error）", [KIOSK_BAN_FAIL_TEXT, KIOSK_AUTH_DELETE_FAIL_TEXT].every((t) => messageKindOf(t) === "error"), [KIOSK_BAN_FAIL_TEXT, KIOSK_AUTH_DELETE_FAIL_TEXT].map((t) => messageKindOf(t)).join("・"));

if (fails.length) { console.log(`verify:nox-l-1203 NG ${fails.length}件`); for (const f of fails) console.log("- " + f); process.exit(1); }
console.log(`verify:nox-l-1203 OK ${pass} checks（束 L＝114・112・26・124）`);
