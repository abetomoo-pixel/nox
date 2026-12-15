"use client";

import { PRIVACY_PATH, privacyPublishedOf } from "@/lib/nox/legal/privacy"; // ★2026-11-13（相談役【3】d）: 公開までリンクを出さない
import { useEffect, useRef, useState } from "react";
import Link from "next/link"; // ★M-84
import { HelpNewTabLink } from "@/components/nox/help/help-newtab"; // ★ヘルプの入口（2 本目・12/10 夜便・下書き）
import { HELP_ENTRY_LABEL_NEWTAB } from "@/lib/nox/help/entry";
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2（相談役 12/15 の決め 2）: 「ログインできない時はこちら」＝フォームの外（送信・入力中の字・ログインの回数に響かない）・記録は書かない
import BrandLogo from "@/components/ui/brand-logo"; // ★便 SH-UI-a A-2: ロゴ（Concept 2 改）
import { useRouter } from "next/navigation";
import { KIOSK_PERSON_DENY, kioskPersonAllowedOf } from "@/lib/nox/kiosk/person-login"; // ★便 M5 M-49
import { kioskPersonActive, leaveKioskPersonLogin } from "@/lib/nox/kiosk/person-login-client"; // ★便 M5 M-49
import { createClient } from "@/lib/supabase/client";
import * as t from "@/lib/nox/ui/theme";

import { Message } from "@/components/ui/toast";
import { helpNextOf, safeNextOf } from "@/lib/nox/support/grant-entry"; // ★起票152
import { NO_ACCESS_TEXT, accountKindNoteOf, noAccessMarkOf } from "@/lib/nox/auth/no-access"; // ★食い違い 62 の★5
import { signOutIfNoAccess } from "@/lib/nox/auth/no-access-client";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fromKiosk, setFromKiosk] = useState(false); // ★便 M5 M-49: ?kiosk=1（キオスクから「本人でログイン」）
  useEffect(() => { setFromKiosk(new URLSearchParams(window.location.search).get("kiosk") === "1" && kioskPersonActive()); }, []);

  // ★便 M5 M-40 (b)（2026-10-30）: Supabase のメールリンク（パスワード再設定 type=recovery／招待 type=invite／マジックリンク type=magiclink）は
  //   Site URL＝/login に「#access_token=…&type=recovery」の形で着地することがある。hash を残したまま /auth/set-password へ渡す（そこが setSession→パスワード設定を担う）。
  useEffect(() => {
    const h = window.location.hash;
    if (!h) return;
    const type = new URLSearchParams(h.replace(/^#/, "")).get("type");
    if (type === "recovery" || type === "invite" || type === "magiclink") router.replace("/auth/set-password" + h);
  }, [router]);

  // ★食い違い 62 の★5（相談役 2026-11-28 15:25）: 有効な所属が 1 つも無い人（退店・在籍解除の後の人）を殻が印つき（?reason=noaccess）で戻して来たとき＝ログアウトして、訳の文を 1 つ出す。
  //   印だけでは動かない＝本人のセッションでもう一度確かめる（ログインしていない・役がある・店の端末・運営の人・読めなかったときは何もしない＝今の動き）。
  //   文の置き場と色は今あるエラーと同じ（次のログインの開始で消える）。確かめとログアウトは lib/nox/auth/no-access-client.ts。
  const noAccessRan = useRef(false);
  useEffect(() => {
    { const note = accountKindNoteOf(window.location.search); if (note) { setError(note); return; } } // ★門 16（88）: 店の端末・運営者の印＝1 行だけ（ログアウトしない）
    if (noAccessRan.current || !noAccessMarkOf(window.location.search)) return;
    noAccessRan.current = true;
    void signOutIfNoAccess(createClient()).then((hit) => { if (hit) setError(NO_ACCESS_TEXT); });
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    // ★通しの確かめ A-2（2026-11-12 夜）: 同じブラウザに残ったキオスクの本人のセッション（cookie nox_kiosk_person・24 時間）を先に終える＝残っていると管理者のログインがキオスクへ戻される
    await fetch("/api/kiosk/person-end", { method: "POST", body: JSON.stringify({ reason: "manual" }) }).catch(() => undefined);
    const { error: eSign } = await supabase.auth.signInWithPassword({ email, password });
    if (eSign) {
      setError("メールアドレスまたはパスワードが違います");
      setBusy(false);
      return;
    }
    // ロールで着地先を分ける（真の防御は RLS/RPC・これは利便のための振り分け）。
    // E5（裁定8）: cast 以外の着地はホーム（モックのログイン後遷移と同型）。
    const { data: role } = await supabase.rpc("auth_role");
    if (fromKiosk && !kioskPersonAllowedOf(role as string | null)) { setError(KIOSK_PERSON_DENY); setBusy(false); window.setTimeout(() => void leaveKioskPersonLogin(supabase), 1500); return; } // ★便 M5 M-49: 店長以上だけ
    // ★2026-11-22（相談役 14:10 の 1）: 読み直す移動にする。router.replace（読み直さない移動）だと、/dashboard の殻（(manage) の layout）が /setup へ戻したとき、
    //   次の /setup でも同じ殻を使い回し、殻がまた /setup へ戻す＝くり返して白い画面（地 #fafafa だけ）で止まった（初期設定が途中の店のオーナー・店長・スタッフ）。メールのリンク（set-password）と同じ形。
    // ★起票152（2026-11-24）: ?next=（middleware がマスタの中のパスだけ付ける）があれば、キャスト以外はそこへ戻る＝同じサイトのマスタの中だけ（safeNextOf）・読み直す移動
    const rawNext = new URLSearchParams(window.location.search).get("next"); // ★門 6: ヘルプの答えの窓からの ?next=（screen_map の道）も通す＝helpNextOf
    const nextTo = role === "cast" ? helpNextOf(rawNext, "cast") : (safeNextOf(rawNext) ?? helpNextOf(rawNext, role as string | null));
    if (nextTo) { window.location.replace(nextTo); return; }
    window.location.replace(role === "cast" ? "/mine" : "/dashboard");
  }

  return (
    <main className="nox-dark" style={t.loginBg}>
      <div className="nox-lcardtop" style={t.lcard}>
        <h1 style={{ margin: "0 0 4px", display: "flex", justifyContent: "center" }} aria-label="NOX"><BrandLogo height={56} /></h1>{/* ★便 SH-UI-a A-2: 「N」の箱＋文字→横組みロゴ */}
        <p style={{ textAlign: "center", color: "var(--sub)", fontSize: 12, margin: "6px 0 2px" }}>ナイトワーク経営 管理</p>

        <form onSubmit={onSubmit}>
          <div style={{ marginTop: 14 }}>
            <label style={t.fieldLabel}>メールアドレス</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              style={{ ...t.input, marginTop: 5 }}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <label style={t.fieldLabel}>パスワード</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              style={{ ...t.input, marginTop: 5 }}
            />
          </div>
          {error && <Message kind="error" style={{ margin: "12px 0 0" }}>{error}</Message>}{/* ★裁定281（便 U）: 共通部品（role=alert） */}
          <button type="submit" disabled={busy} style={{ ...t.btnGold, width: "100%", marginTop: 18, opacity: busy ? 0.7 : 1 }}>
            {busy ? "確認中…" : "ログイン"}
          </button>
        </form>
        <div style={{ marginTop: 14 }} data-login-help="1"><HelpScreenBtn variant="block" /></div>
        <p style={{ textAlign: "center", marginTop: 14, fontSize: 12.5 }}><Link href="/auth/forgot" className="nox-link" data-login-forgot="1">パスワードをお忘れの方</Link></p><p style={{ textAlign: "center", marginTop: 8, fontSize: 12.5 }}><HelpNewTabLink href="/help" className="nox-link" data-login-help="1" bare>{HELP_ENTRY_LABEL_NEWTAB}</HelpNewTabLink></p>{/* ★ヘルプの入口（2 本目）: 別のタブで /help */}{privacyPublishedOf() && <p style={{ textAlign: "center", marginTop: 8, fontSize: 12 }}><Link href={PRIVACY_PATH} className="nox-link" data-privacy-link="login">プライバシーポリシー</Link></p>}{/* ★M-84（2026-11-05）: resetPasswordForEmail（redirectTo＝/auth/set-password）の 1 画面へ */}
      </div>
    </main>
  );
}
