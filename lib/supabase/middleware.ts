import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { mustChangeByAmrOf, mustChangeRedirectOf } from "@/lib/nox/auth/must-change"; // ★0211 の便（D1）
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_UNTIL_COOKIE, demoSessionExpired, isDemoAuthUserId, isDemoSessionExemptPath } from "@/lib/nox/demo/session";
import { loginNextOf } from "@/lib/nox/support/grant-entry"; // ★起票152
import { KIOSK_PERSON_COOKIE } from "@/lib/nox/kiosk/person-session"; // ★0273（食い違い 114・裁定573-6）: 店の端末の本人セッションが消えた時は /kiosk へ

type CookieToSet = { name: string; value: string; options: CookieOptions };

// リクエストごとに Supabase セッションを更新し、Cookie を載せ直す。
// 認証が必要なパスは未ログインなら /login へ。
export async function updateSession(request: NextRequest) {
  // 現在パスを server component（(manage) layout の cast ゲート）へ渡す（Next は layout に pathname を渡さない）。
  request.headers.set("x-pathname", request.nextUrl.pathname);
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser() でセッションを検証・更新（getClaims 等の前に必須）。
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;

  // ★D2-b（裁定328 追補4・2026-10-08）: デモユーザー（env DEMO_USERS の auth user id）は入場 route が置いた cookie nox_demo_until（入場＋24h）が
  //   期限切れ／欠落なら signOut して /demo?expired=1 へ（Free は refresh token が無期限＝Auth 設定だけでは 24h で切れない）。
  //   本番ユーザーは DEMO_USERS に無い＝isDemoAuthUserId が false でここを通らない（env が無い環境でも同じ）。入口 /demo と /api/demo/* は除外（入場の直後に自分を追い出さない）。
  if (user && !isDemoSessionExemptPath(path) && isDemoAuthUserId(process.env.DEMO_USERS, user.id) && demoSessionExpired(request.cookies.get(DEMO_UNTIL_COOKIE)?.value, Date.now())) {
    await supabase.auth.signOut(); // sb-* cookie の破棄は setAll 経由で response に載る
    const url = request.nextUrl.clone();
    url.pathname = "/demo";
    url.search = "?expired=1";
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    redirect.cookies.set(DEMO_UNTIL_COOKIE, "", { path: "/", maxAge: 0 });
    return redirect;
  }

  // 保護パス: ログイン必須（/login と公開トップは除外）。
  // middleware は「認証のみ」判定（ロール判定は各エリアの layout ＋ DB 物理保証の2層＝F1f plan §2）。
  const PROTECTED = ["/mine", "/register", "/shift", "/report", "/master", "/dashboard"];
  const isProtected = PROTECTED.some((p) => path === p || path.startsWith(p + "/"));
  if (!user && isProtected && request.cookies.get(KIOSK_PERSON_COOKIE)?.value) {
    // ★0273（食い違い 114・裁定573-6）: 店の端末で PIN で入った本人のセッションが消えた（退店・在籍解除）＝ログインの画面ではなく /kiosk へ戻す。
    //   端末のセッションの戻し（localStorage の控え）は /kiosk の画面が ?person_end=1 を見て行う（leaveKioskPersonLogin と同じ）。本人の印の cookie はここで消す
    const url = request.nextUrl.clone();
    url.pathname = "/kiosk"; url.search = "?person_end=1";
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    redirect.cookies.set(KIOSK_PERSON_COOKIE, "", { path: "/", maxAge: 0 });
    return redirect;
  }
  if (!user && isProtected) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    const next = loginNextOf(path, request.nextUrl.search); // ★起票152（2026-11-24）: マスタの中のパスだけ、ログインの後に戻る先を ?next= で渡す（ほかは今のまま＝クエリを付けない）
    if (next) url.search = `?next=${encodeURIComponent(next)}`; // 付けないときは今のまま（元のクエリを残す）
    return NextResponse.redirect(url);
  }

  // ★0211 の便（相談役 11/25 D1）: 初期パスワードで入った人（app_metadata.must_change_password）は、画面の道ではパスワードの変更へ（API・認証・公開面・端末・運営は止めない）。印の無い人は何も変わらない
  let mustTo = user ? mustChangeRedirectOf(user, path, request.nextUrl.search) : null;
  if (mustTo) { const { data: cl } = await supabase.auth.getClaims(); if (!mustChangeByAmrOf((cl?.claims as { amr?: unknown } | undefined)?.amr)) mustTo = null; } // ★86（門 6・案 A）: パスワードを使わずに入った（LINE）セッションは送らない
  if (mustTo) {
    const url = request.nextUrl.clone();
    const [p, q] = mustTo.split("?");
    url.pathname = p; url.search = q ? `?${q}` : "";
    const redirect = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) redirect.cookies.set(c);
    return redirect;
  }

  return response;
}
