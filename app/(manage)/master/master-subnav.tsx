"use client";

// マスタ第2ナビ（マスタIA再編 レーン①・裁定C → ★裁定330（便 MC1・2026-10-01）: 3 層＝パンくず「マスタ ▸ {群} ▾ ▸ {入口} ▾」＋入口内タブ）。
// ★表示のみ。ここには権限判定を書かない（入口の遮断は master/layout.tsx＝server 側・オーナー限定の中身は各 page が持つ）。
// ★定義は lib/nox/master/nav.ts の1本のみ。この部品は配列を描くだけ＝行が増えればナビが増える。
// ★色値は新規に足さず canonical トークン（--sub / --ink）と既存 nox-* クラス（.nox-secbar／.nox-seg／.nox-ctoolbar）を使う。
//   タブは既存 .nox-seg（casts/report と同じセグメント）。?tab=／#hash のタブは URL をそのまま持つ Link（pricing は ?tab を読む・system は hash を読む＝既存）。
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { MASTER_NAV, resolveMasterNav } from "@/lib/nox/master/nav";
import * as t from "@/lib/nox/ui/theme";
import SetAt from "@/components/nox/set-at"; // ★設定の入口の便: ?at= の場所へ送る（見た目は変えない）
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2（相談役 12/15）: 報酬設定（見出しの無い画面）はタブの行の右の端
import { GEAR_LABEL } from "@/lib/nox/ui/nav-tabs"; // ★言葉の便: 画面の名は 1 つの値

const crumbRoot: React.CSSProperties = { fontSize: 14, color: "var(--sub)" };
const crumbSep: React.CSSProperties = { fontSize: 14, color: "var(--sub)" };
const crumbSelect: React.CSSProperties = {
  ...t.input, width: "auto", padding: "5px 9px", fontSize: 14, fontWeight: 700,
  flex: "0 0 auto", minWidth: 96, maxWidth: "100%", // ★便 X13-G W-13 ④: 390px でパンくずの末尾の選択が潰れて空に見えた＝縮めない（折り返しは nox-secbar）
};

export default function MasterSubnav() {
  const pathname = usePathname() ?? "";
  const sp = useSearchParams();
  const router = useRouter();
  // hash は Next のナビゲーション API に無い＝window から読み hashchange を拾う（system-board と同じ流儀）
  const [hash, setHash] = useState("");
  useEffect(() => {
    const apply = () => setHash(typeof window === "undefined" ? "" : window.location.hash);
    apply();
    window.addEventListener("hashchange", apply);
    return () => window.removeEventListener("hashchange", apply);
  }, [pathname, sp]);
  const search = sp?.toString() ? `?${sp.toString()}` : "";
  const cur = resolveMasterNav(pathname, search, hash);
  const tabs = cur?.page.ownTabs ? [] : cur?.page.tabs ?? []; // ★便 M2 M-16: ページ自身がタブ列を持つ入口（キオスク端末）はタブ行を出さない＝二重を防ぐ

  return (
    <>
      <SetAt />
      <nav className="nox-secbar" aria-label="パンくず" style={{ marginBottom: tabs.length > 1 ? 12 : 18 }}>
        <Link href="/master" style={crumbRoot}>{GEAR_LABEL}</Link>
        {cur && (
          <>
            <span style={crumbSep} aria-hidden="true">▸</span>
            <select
              aria-label="設定の群を切り替え"
              style={crumbSelect}
              value={cur.group.key}
              onChange={(e) => {
                const g = MASTER_NAV.find((x) => x.key === e.target.value);
                if (g?.pages[0]) router.push(g.pages[0].href);
              }}
            >
              {MASTER_NAV.map((g) => (
                <option key={g.key} value={g.key}>{g.label}</option>
              ))}
            </select>
            <span style={crumbSep} aria-hidden="true">▸</span>
            {cur.group.pages.length > 1 ? (
              <select
                aria-label="入口を切り替え"
                style={crumbSelect}
                value={cur.page.href}
                onChange={(e) => router.push(e.target.value)}
              >
                {cur.group.pages.map((p) => (
                  <option key={p.href} value={p.href}>{p.label}</option>
                ))}
              </select>
            ) : (
              <span style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>{cur.page.label}</span>
            )}
          </>
        )}
      </nav>

      {/* ★O の残り（相談役 12/18 16:24 の 3・見やすさ 2 の O と同じ形）: 報酬設定（cast-comp）の下の頁は、1 行目＝金の題（入口の名前）と右の「使い方・よくある質問 ›」・2 行目＝タブ。前はタブの行の右の端に入口 */}
      {(pathname ?? "").startsWith("/master/cast-comp") && cur && (
        <div className="nox-pthead" data-cc-head="1"><div className="nox-pthead-main">
          <div className="title" data-title-long={[...cur.page.label].length > 5 ? "1" : "0"} data-help-cast-comp="1"><h2>{cur.page.label}</h2><HelpScreenBtn /></div>
        </div></div>
      )}

      {/* 入口内タブ＝タブが2つ以上あるときだけ出す（1件のタブ行は情報量ゼロ）。既存の page／?tab=／#hash をそのまま Link で持つ */}
      {tabs.length > 1 && (
        <div className="nox-ctoolbar nox-subnav-tabs" style={{ flexWrap: (pathname ?? "").startsWith("/master/cast-comp") ? "wrap" : "nowrap", rowGap: 8 }}>{/* ★2026-11-16（Agoora 17:20・スマホの店舗設定）: スマホは横にすべらせず 2 列（900px 未満）・900 以上は従来の 1 段 */}
          <div className="nox-seg nox-segtabs nox-segtabs--grid2" style={{ flex: (pathname ?? "").startsWith("/master/cast-comp") ? "1 1 320px" : "1 1 auto" }} data-segtabs="1">{/* ★裁定382（GV-B W-1）: 48px・幅 100%・金塗り（900 以上は横スクロール 1 段） */}
            {tabs.map((p) => {
              const on = p.href === cur?.tab?.href;
              return (
                <Link key={p.href} href={p.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>
                  {p.label}
                </Link>
              );
            })}
          </div>
          {/* ★O の残り: 入口は題の行へ移した（前はここ＝タブの行の右の端） */}
        </div>
      )}
    </>
  );
}
