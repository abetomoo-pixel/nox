"use client";

// 900+ の左サイドバー（マスタIA再編 レーン④a-4）。
// 由来: (manage)/layout.tsx の <aside className="nox-side"> をそのまま切り出したもの。
//   ★群構成・項目集合・順序・遷移先・role ゲートは1つも変えていない（groups は layout が組んで渡す）。
//   ★client 部品にしたのは現在地判定のため。server layout は route 間の遷移で再レンダされないことがあり、
//     x-pathname ヘッダ由来だとハイライトが取り残される。usePathname なら遷移ごとに追随する。
//   ★最長一致で active を1つに絞る規則は components/ui/nav.tsx の TabBar と同一
//     （/master と /master/products の二重点灯を防ぐ）。TabBar 側は1文字も触っていない。
import Link from "next/link";
import BrandLogo from "@/components/ui/brand-logo"; // ★便 SH-UI-a A-2: ロゴ（Concept 2 改）
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { OPEN_MENU_EVENT, isNoActivePath } from "@/lib/nox/ui/nav-tabs"; // ★裁定361（GV-9・便 GV-A）: ≡ ドロワー＝TabBar のシートを drawer 節で開く
import type { NavGroup } from "./nav";
import { NavIcon } from "./nav-icons";

// E2（2026-08-17）: モック骨格に合わせ、サイドバー上部の**ブランド**を受け取る。
//   ★受け取るのは表示文字列だけ＝groups（項目集合・順序・role ゲート）には一切触れていない。
//   モックの `.brand`＝「N（brandmark 37px）／NOX／店名」と同一構成。
//   ★モックの `.sidefoot` は**ページ状態行**（「最終更新 15:58」「LINE通知 正常」等）で、
//     NOX に対応するデータが無いため**描かない**（無いものを埋めるとナビに新情報を足すことになる）。
export default function SideNav({ groups, storeLabel , homeHref = "/" }: { /** ★便 SH-UI-b2 B2-2: ロゴのリンク先（オーナー／店長＝/・キャスト＝/mine） */ homeHref?: string;
  groups: NavGroup[];
  storeLabel?: string;
}) {
  const path = usePathname() ?? "";
  // ★裁定361（GV-9・便 GV-A）: 900〜1279px はアイコンのみのレール（64px・ラベルはホバー title・現在地は金）・≥1280 は全幅。
  //   手動の「畳む／広げる」は localStorage（try/catch・key nox.sidenav＝"rail"|"full"）に記憶。/register・/floor はレールも畳み、左上 ≡ でドロワー（TabBar のシート）。<900 は下部ナビのまま（CSS が aside を隠す）。
  const [pref, setPref] = useState<"rail" | "full" | null>(null);
  const [wide, setWide] = useState(true);
  useEffect(() => {
    try { const v = window.localStorage.getItem("nox.sidenav"); if (v === "rail" || v === "full") setPref(v); } catch { /* noop */ }
    const mq = window.matchMedia("(min-width: 1280px)");
    const sync = () => setWide(mq.matches);
    sync(); mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  // ★便 D M-94（2026-11-05・相談役）: 通常ログインの /register も共通レイアウト＝既定は畳んだレール（アイコンだけ）・»で広げる（記憶は別キー nox.sidenav.register）。
  //   レジ専用の ≡（ドロワー）は外す＝スマホ幅は他画面と同じ下タブの「メニュー」。/floor はこれまでどおりドロワー。キオスク（/kiosk・本人セッション）はこの部品を通らない＝不変。
  const registerRoute = path === "/register" || path.startsWith("/register/");
  const drawerRoute = path === "/floor" || path.startsWith("/floor/");
  const [regPref, setRegPref] = useState<"rail" | "full" | null>(null);
  useEffect(() => { try { const v = window.localStorage.getItem("nox.sidenav.register"); if (v === "rail" || v === "full") setRegPref(v); } catch { /* noop */ } }, []);
  const mode: "full" | "rail" | "hidden" = drawerRoute ? "hidden" : registerRoute ? (regPref ?? "rail") : (pref ?? (wide ? "full" : "rail"));
  const toggle = () => {
    const next = mode === "rail" ? "full" : "rail";
    if (registerRoute) { setRegPref(next); try { window.localStorage.setItem("nox.sidenav.register", next); } catch { /* noop */ } return; }
    setPref(next); try { window.localStorage.setItem("nox.sidenav", next); } catch { /* noop */ }
  };
  const flat = groups.flatMap((g) => g.items);
  const active = isNoActivePath(path) ? "" : flat.reduce<string>((best, it) => { // ★■N-6: 自分の情報を編集はどれも選ばない
    const hit = path === it.href || path.startsWith(it.href + "/");
    if (!hit) return best;
    return it.href.length > best.length ? it.href : best;
  }, "");

  return (
    <>
    {mode === "hidden" && (
      <button type="button" className="nox-navburger show" aria-label="メニューを開く" data-nav-burger="1"
        onClick={() => window.dispatchEvent(new CustomEvent(OPEN_MENU_EVENT, { detail: { section: "drawer" } }))}>≡</button>
    )}
    <aside className={`nox-side${mode === "rail" ? " is-rail" : mode === "hidden" ? " is-hidden" : ""}`} data-side-mode={mode} data-side-register={registerRoute ? "1" : undefined}>
      {/* E2: モック .brand（brandmark＋NOX＋店名）。リンクではない＝遷移を増やさない。 */}
      <div className="brand">{/* ★便 SH-UI-a A-2: 「N／NOX」の文字ロゴ→横組みロゴ（暗地）。店名は従来のまま小字。★便 SH-UI-b2 B2-2: ロゴ＝その role のホームへ */}
        <Link href={homeHref} aria-label="ホームへ" className="nox-brandlink" data-brand-home={homeHref}><BrandLogo height={34} /></Link>
        {storeLabel && <div><small>{storeLabel}</small></div>}
      </div>
      {groups.map((g, gi) => (
        // 群ごとに包む＝見出しの無い群（項目1つの「顧客」「分析」）でも切れ目が線で分かる
        <div key={g.label ?? `g${gi}`} className="nox-sidegroup">
          {/* ★1項目しかない群は見出しを出さない＝「顧客/顧客」「分析/分析」の重複表示を解消（S-1R ⑧）。 */}
          {g.label && g.items.length > 1 && <div className="group">{g.label}</div>}
          {g.items.map((it) => {
            const on = it.href === active;
            return (
              <Link key={it.href} href={it.href} className={on ? "active" : undefined} title={it.label}
                aria-current={on ? "page" : undefined}
                onClick={() => {
                  // E8-1b F4: アクティブ項目の再クリック＝同一 URL 遷移は App Router で no-op のため、
                  // 画面側（register-board 等）がフロアへ戻る等のリセットに使えるイベントを流す。
                  if (on) window.dispatchEvent(new CustomEvent("nox:nav-reclick", { detail: it.href }));
                }}>
                <NavIcon href={it.href} />
                <span>{it.label}</span>{it.dot ? <span className="nox-nav-dot" data-nav-dot="1" role="img" aria-label="まだキャストに公開していない期間があります" /> : null}{/* ★裁定577 Q1（束 H 版 2） */}
              </Link>
            );
          })}
        </div>
      ))}
      <button type="button" className="nox-sidetoggle" onClick={toggle} aria-label={mode === "rail" ? "サイドバーを広げる" : "サイドバーを畳む"} data-side-toggle="1">{mode === "rail" ? "»" : "«"}<span> {mode === "rail" ? "広げる" : "畳む"}</span></button>
    </aside>
    </>
  );
}
