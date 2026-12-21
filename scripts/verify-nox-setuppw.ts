// verify:nox-setuppw（★束 SETUPPW 版 1b の下書きを 12/10 夜に今の頭 297a2595 で確かめた写し＋(6) 408 の 2 件・起草だけ・scripts/ には置いていない・package.json の chain にも足していない＝f0 の後に開発の CC が置く）
//   置く所の案：scripts/verify-nox-setuppw.ts（この下書きの名前から .draft を外す）・package.json に "verify:nox-setuppw": "tsx scripts/verify-nox-setuppw.ts"・f0 の chain は invite-mail の後ろ。
//   (1) 字の 1 か所（lib/nox/ui/once-secret.ts）と、4 つの画面の直書きが離れていない事（見張り）・完了画面の字の全文一致
//   (2) 配線（setup-wizard・store-switcher）＝離れる道 5 つ（ホームへ・設定を見直す・店の切り替え・戻る・タブを閉じる／再読み込み）・「ホームへ」の a の字は b3／login-land の pin のまま
//   (3) 純関数 setupLeaveGuardOn の表
//   (4) スタッフの編集の窓の出し直し＝追加の窓と同じ字と手立て（ログインID の行・注意の 1 文・コピー）
//   (5) パスワードを書き替える route の 1 か所の一覧（相談役 12/9 の足し C-5）＝admin.updateUserById に password を渡す所は表の 6 つだけ。
//       ログインの仕組み（GoTrue）は管理の API でパスワードを替えると、その人のセッションと更新の鍵を全部消す（台帳 :7328＝11/29 の本番の読み・端末の再発行）。
//       新しい所が増えたら赤＝「セッションが終わる事」と「must_change の印」を読み直してから表に足す。
//   (6) 食い違い 408（出し直しの後のセッション）＝出し直しはどちらも admin.updateUserById に password を渡す形（ログインの仕組みがセッションと更新の鍵を消す前提＝台帳の 121 の本番の読み）・確かめの字「今のパスワードは使えなくなります」は今の字のまま（新しい字は作らない）。
//   DB には繋がない（読むのはファイルだけ）。ログイン ID と初期パスワードの値は出さない。
import fs from "node:fs";
import path from "node:path";
import { ONCE_ALERT_HEAD, ONCE_CLOSE_CONFIRM, onceAfterLineOf, onceAlertOf } from "../lib/nox/ui/once-secret";
import { SETUP_ISSUED_AFTER, SETUP_ISSUED_ALERT, SETUP_ISSUED_TITLE, SETUP_LEAVE_CONFIRM, SETUP_SWITCH_NOTE, SETUP_SWITCH_NOTE_DONE, setupLeaveGuardOn } from "../lib/nox/setup/leave-guard";

let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else { fails.push(label); console.error(`NG ${label} ${detail === undefined ? "" : JSON.stringify(detail).slice(0, 400)}`); } };
const src = (p: string) => fs.readFileSync(p, "utf8");
const count = (s: string, needle: string) => s.split(needle).length - 1;

function main() {
  const wz = src("app/(manage)/setup/setup-wizard.tsx"), sb = src("app/(manage)/staff/staff-board.tsx"), cb = src("app/(manage)/casts/casts-board.tsx"), kd = src("app/(manage)/master/kiosk-device-panel.tsx"), ss = src("components/nox/store-switcher.tsx");

  // (1) 字の 1 か所と見張り
  check("sp(1-1) 確かめの字＝全文一致", ONCE_CLOSE_CONFIRM === "閉じると、このパスワードは二度と表示できません。控えましたか？" && SETUP_LEAVE_CONFIRM === ONCE_CLOSE_CONFIRM);
  check("sp(1-2) 見張り：確かめの直書きは 4 か所（スタッフ 2・キャスト 1・端末 1）とも 1 か所の字と同じ", count(sb, `confirm("${ONCE_CLOSE_CONFIRM}")`) === 2 && count(cb, `confirm("${ONCE_CLOSE_CONFIRM}")`) === 1 && count(kd, `confirm("${ONCE_CLOSE_CONFIRM}")`) === 1, [count(sb, ONCE_CLOSE_CONFIRM), count(cb, ONCE_CLOSE_CONFIRM), count(kd, ONCE_CLOSE_CONFIRM)]);
  check("sp(1-3) 見張り：注意の直書き（キャスト・スタッフの追加）は onceAlertOf の型と同じ・端末も同じ頭", cb.includes(`>${onceAlertOf("キャスト")}<`) && sb.includes(`>${onceAlertOf("スタッフ")}<`) && kd.includes(`<span>${ONCE_ALERT_HEAD}端末のブラウザで`));
  check("sp(1-4) 見張り：閉じた後の 1 行（スタッフの追加・キャストの再発行）は onceAfterLineOf の型と同じ", sb.includes(onceAfterLineOf("初期パスワード", "登録", "窓")) && cb.includes(onceAfterLineOf("新しいパスワード", "再発行", "窓")) && cb.includes(onceAfterLineOf("初期パスワード", "招待", "窓")));
  check("sp(1-5) 端末の閉じた後の 1 行は末尾が「閉じた後は表示できません」のまま（型との違い＝寄せるのは別の便・m3 の pin）", kd.includes("パスワードは、発行の直後の窓にだけ表示されます。閉じた後は表示できません"));
  check("sp(1-6) 完了画面の字＝全文一致（見出し・注意・閉じた後の 1 行）", SETUP_ISSUED_TITLE === "発行したログイン ID と初期パスワード" && SETUP_ISSUED_ALERT === "このパスワードは再表示できません。本人に安全に渡してください。" && SETUP_ISSUED_AFTER === "初期パスワードは、完了の直後の画面にだけ表示されます。閉じた後は、もう表示されません", [SETUP_ISSUED_ALERT, SETUP_ISSUED_AFTER]);
  check("sp(1-7) 店の切り替えの横の字＝完了の前は今の字のまま・完了の後は括弧（自動保存）を外した字", SETUP_SWITCH_NOTE === "ほかの店の画面へは、ここで店を選ぶと戻れます（この店の入力は自動保存されています）。" && SETUP_SWITCH_NOTE_DONE === "ほかの店の画面へは、ここで店を選ぶと戻れます。");
  check("sp(1-8) setup-wizard に古い字の直書きが残っていない（字は lib から）", !wz.includes("発行したログイン ID と初期パスワード（この画面だけ・印刷して渡してください）") && !wz.includes(">ほかの店の画面へは、ここで店を選ぶと戻れます（この店の入力は自動保存されています）。<"));

  // (2) 配線（setup-wizard・store-switcher）
  check("sp(2-1) 完了画面の注意＝t.alert（ほかの窓と同じ器）・閉じた後の 1 行も画面に", wz.includes('<p style={{ ...t.alert, marginBottom: 6 }} data-setup-issued-alert="1"><NoteParts text={SETUP_ISSUED_ALERT} /></p>') && wz.includes('data-setup-issued-after="1"><NoteParts text={SETUP_ISSUED_AFTER} /></p>'));
  check("sp(2-1b) ★相談役 12/10：完了画面の注意と閉じた後の 1 行は、描く所で文と区切り（「。」「、」の後）で分けて inline-block で並べる（字は lib の 1 本のまま・1 字も変えない）", wz.includes("function NoteParts({ text, cuts = [] }: { text: string; cuts?: readonly string[] })") && wz.includes('if (ch === "。" || ch === "、" || cuts.some((c) => cur.endsWith(c))) { parts.push(cur); cur = ""; }') && wz.includes('return <span data-note-parts="1">{parts.map((x, i) => <span key={i} style={{ display: "inline-block" }}>{x}</span>)}</span>;'));
  check("sp(2-2) 確かめは完了画面で発行した物がある時だけ", wz.includes("const leaveGuard = setupLeaveGuardOn(isDone, issued.length);"));
  check("sp(2-3) タブを閉じる・再読み込み＝beforeunload が出る（字はブラウザの決まった字）・確かめて OK の後は重ねない", wz.includes('window.addEventListener("beforeunload", h);') && wz.includes("if (leaveOk.current) return; e.preventDefault();"));
  check("sp(2-4) 戻る＝見張りの履歴を積み、popstate で確かめる（キャンセルなら積み直す）", wz.includes('window.history.pushState({ setuppwGuard: 1 }, "");') && wz.includes('window.addEventListener("popstate", onPop);') && wz.includes("if (window.confirm(SETUP_LEAVE_CONFIRM)) { leaveOk.current = true; window.history.back(); } else window.history.pushState({ setuppwGuard: 1 }, \"\");"));
  check("sp(2-5) 「ホームへ」の前の確かめ＝包む div の capture（a の字は b3(2-1)・login-land(5) の pin のまま）", wz.includes('onClickCapture={(e) => { if ((e.target as HTMLElement).closest?.("[data-setup-home]") && !confirmLeave()) { e.preventDefault(); e.stopPropagation(); } }}') && wz.includes('<a href="/dashboard" style={{ ...t.btnGold, textDecoration: "none" }} data-setup-home="1">ホームへ</a>'));
  check("sp(2-6) 「設定を見直す」の前の確かめ", wz.includes("onClick={() => { if (confirmLeave()) { leaveOk.current = false; go(0); } }}>設定を見直す</button>") && !wz.includes("onClick={() => go(0)}>設定を見直す</button>"));
  check("sp(2-7) 店の切り替え＝beforeLeave を渡す・StoreSwitcher は fetch の前に聞く（渡さない所は今のまま）", wz.includes("leaveSetup beforeLeave={confirmLeave} />") && ss.indexOf("if (beforeLeave && !beforeLeave()) return;") > 0 && ss.indexOf("if (beforeLeave && !beforeLeave()) return;") < ss.indexOf('await fetch("/api/store/current"') && ss.includes("beforeLeave?: () => boolean"));
  check("sp(2-8) 店の切り替えの横の字＝完了の後は DONE の字", wz.includes("{isDone ? SETUP_SWITCH_NOTE_DONE : SETUP_SWITCH_NOTE}"));

  // (3) 純関数の表
  const tbl: [boolean, number, boolean][] = [[false, 0, false], [false, 3, false], [true, 0, false], [true, 1, true], [true, 5, true]];
  check("sp(3-1) setupLeaveGuardOn＝完了画面 ∧ 発行が 1 つ以上の時だけ", tbl.every(([d, n, want]) => setupLeaveGuardOn(d, n) === want), tbl.map(([d, n]) => setupLeaveGuardOn(d, n)));

  // (4) スタッフの編集の窓の出し直し
  check("sp(4-1) 編集の窓の出し直し＝ログインID の行・注意（onceAlertOf スタッフ）・コピー（追加の窓と同じ字）", sb.includes('data-staff-pw-once-id="1"><span style={t.bdKey}>ログインID</span>') && sb.includes('data-staff-pw-once-alert="1">{onceAlertOf("スタッフ")}</p>') && sb.includes('{pwOnceCopied ? "コピーしました ✓" : "ID とパスワードをコピー"}') && sb.includes('{copied ? "コピーしました ✓" : "ID とパスワードをコピー"}'));
  check("sp(4-2) 札「新しい初期パスワード（この 1 回だけ）」・確かめ・窓を × だけで閉じる形は今のまま（invite-mail (4-9) の pin も）", sb.includes("新しい初期パスワード（この 1 回だけ）") && sb.includes('{mig0215On() && !isDemo && sel.role === "staff"') && sb.includes("dismissible={!(pwOnce && pwOnce.id === sel.id)}"));

  // (5) パスワードを書き替える route の 1 か所の一覧
  const PASSWORD_WRITERS: Record<string, string> = {
    "app/api/staff/password-reissue/route.ts": "店がメール無しのスタッフの初期パスワードを出し直す（must_change を立てる）",
    "app/api/cast/invite/route.ts": "キャストの PW再発行（reset・must_change を立てる）",
    "lib/nox/kiosk/device-flow.ts": "端末の認証情報の再発行・有効化（2 か所・★便 B の画面の便（12/21 夕）で route から移した＝route は authUpdate を渡すだけ）",
    "app/api/me/password/route.ts": "本人が変える（must_change を外す）",
    "app/api/ops/me/password/route.ts": "運営者が自分で変える",
    "app/api/auth/invite-accept/route.ts": "招待・メールのやり直しのリンクで本人が決める",
  };
  const walk = (d: string, out: string[] = []): string[] => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.posix.join(d, e.name); if (e.isDirectory()) walk(p, out); else if (/\.tsx?$/.test(e.name)) out.push(p); } return out; };
  const writers = [...walk("app"), ...walk("lib")].filter((p) => /(updateUserById|authUpdate)\([^)]*\{[^}]*\bpassword\b/.test(src(p).replace(/\n/g, " "))).sort();
  check("sp(5-1) admin.updateUserById に password を渡す所＝表の 6 つだけ（増えたら、セッションが終わる事と印を読み直して表に足す）", JSON.stringify(writers) === JSON.stringify(Object.keys(PASSWORD_WRITERS).sort()), writers);
  check("sp(5-2) 表の所はどれも 0273 の auth_sessions_revoke を呼ばない（在籍中の人には使えない関数＝0273 は 'still active' で断る）・★版 3（12/10・408）: 在籍中の出し直しは 0312 の auth_sessions_revoke_reissue（旗 MIG_0312_APPLIED の後ろ）だけ", Object.keys(PASSWORD_WRITERS).every((p) => !src(p).includes("\"auth_sessions_revoke\"")));

  // (6) 食い違い 408＝出し直しの後のセッション（直す物は無い見込み・前提が崩れたら赤）
  check("sp(6-1) 408：スタッフの出し直しは updateUserById に password と must_change を同じ 1 回で渡す（ログインの仕組みがセッションと更新の鍵を消す）・確かめの字は今のまま", src("app/api/staff/password-reissue/route.ts").includes("await admin.auth.admin.updateUserById(authUserId, { password, app_metadata: MUST_CHANGE_META });") && sb.includes('window.confirm("新しい初期パスワードを出します。今のパスワードは使えなくなります。本人は最初のログインで自分のパスワードに変えます。")'));
  check("sp(6-2) 408：キャストの PW再発行も同じ形（updateUserById に password と must_change）", src("app/api/cast/invite/route.ts").includes("await g.admin.auth.admin.updateUserById(u.auth_user_id as string, { password, app_metadata: MUST_CHANGE_META });"));
  if (fails.length) { console.error(`verify:nox-setuppw FAIL ${fails.length}（OK ${pass}）`); process.exit(1); }
  console.log(`verify:nox-setuppw OK (${pass} checks)`);
}
main();
