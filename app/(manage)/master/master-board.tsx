"use client";

import { useCallback, useEffect, useState } from "react";
import PageHead from "@/components/ui/page-head";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { hubCountOf, hubStatusOf, type HubLoadState } from "@/lib/nox/ui/hub-count"; // ★Z152: 取得前は「—」・失敗は「取得できませんでした」
import { MASTER_NAV, masterSearchHit, type MasterNavPage } from "@/lib/nox/master/nav";
import { SUPPORT_CARD, supportCardHitOf } from "@/lib/nox/support/grant-entry"; // ★起票152
import { INQUIRY_CARD, inquiryCardHitOf } from "@/lib/nox/inquiry/labels"; // ★0212
import { GEAR_LABEL } from "@/lib/nox/ui/nav-tabs"; // ★言葉の便: 画面の名は 1 つの値
import {
  fetchProducts, fetchProductCategories,
  type MasterProduct as Product, type MasterCategory as Category,
} from "@/lib/nox/master/queries";

// ★裁定330（マスタ整理・正本モック docs/handoff/mock/20261001/nox-master-consolidated.html・便 MC1・2026-10-01）:
//   トップ＝4 パネル（商品・料金／キャスト・報酬／店舗・運用／スタッフ・システム）× 9 入口。入口カードの中にタブ（既存 page／?tab=／#hash）を並べる。
//   定義は lib/nox/master/nav.ts の 1 本（パンくず・入口内タブと同じ配列）。URL は 1 本も変えない。
//   在庫（/master/stock）はトップから外し営業メニューの「在庫」へ＝発注推奨の警告・KPI も在庫画面（stock-board）へ移した。
//   件数（商品／カテゴリ／席）は既存の読取に相乗り（Z152: 取得前は「—」）。紹介料の未払件数は主取得と独立（便 U-2）。
//   ★設定値／計算／権限／履歴は不変（カードと検索＝表示のみ・オーナー限定の表示は維持）。
type Seat = { id: string; name: string; kind: string | null; sort_order: number; is_active: boolean };

export default function MasterBoard({ storeId = null, showSupport = false, showInquiry = false }: { /** ★0212: 「店舗・運用」に運営への問い合わせのカード（オーナーと店長・旗の後ろ） */ showInquiry?: boolean; /** ★0203（12:00 の ■2-a）: オーナーの今見ている店（旗 false＝null＝今のまま） */ storeId?: string | null; /** ★起票152: 「店舗・運用」にサポート許可のカード（オーナー・デモでない） */ showSupport?: boolean } = {}) {
  const supabase = createClient();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [seats, setSeats] = useState<Seat[]>([]);
  // 段0R その2: ハブカードの絞り込み（aaa .search）＝表示フィルタのみ・取得は不変。★MC1: 入口のラベル・説明・タブ名に当てる（masterSearchHit）
  const [hubSearch, setHubSearch] = useState("");
  // ★便 U-2（2026-09-25・0152）: 紹介料の未払件数（referral_payouts.status='unpaid'・RLS owner／manager 自店＝cast 0 行）。count のみ（head）＝fetch +1
  const [unpaidRef, setUnpaidRef] = useState<number | null>(null);
  // ★Z152: 件数の取得状態＝取得完了前は数値を描かない（0 は実 0 だけ）。主取得（商品／カテゴリ／席）と紹介者の count は別々に持つ
  const [hubState, setHubState] = useState<HubLoadState>("loading");
  const [refState, setRefState] = useState<HubLoadState>("loading");

  const load = useCallback(async () => {
    try {
      const [ps, cats] = await Promise.all([fetchProducts(supabase, storeId), fetchProductCategories(supabase, storeId)]);
      const sq = supabase.from("seats").select("id, name, kind, sort_order, is_active").order("sort_order");
      const { data: ss, error: se } = await (storeId ? sq.eq("store_id", storeId) : sq); // ★0203（12:00 の ■2-a）: 件数も今見ている店
      if (se) throw se;
      setProducts(ps);
      setCategories(cats);
      setSeats((ss ?? []) as Seat[]);
      setHubState("ok");
    } catch {
      setHubState("error"); // ★Z152: 失敗は「—」＋「取得できませんでした」（0 を描かない）
    }
    // ★U-2／Z152: 紹介者の未払件数は主取得と独立（失敗しても他の件数は出る）
    const rq = supabase.from("referral_payouts").select("id", { count: "exact", head: true }).eq("status", "unpaid");
    const { count: ur, error: re } = await (storeId ? rq.eq("store_id", storeId) : rq); // ★0203（12:00 の ■2-a）
    if (re) { setRefState("error"); } else { setUnpaidRef(ur ?? 0); setRefState("ok"); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activeProds = products.filter((p) => p.is_active).length;
  const activeSeats = seats.filter((x) => x.is_active).length;

  /** 入口カードの右上バッジと状態行（入口ごと・実在する件数だけ） */
  const cardMeta = (p: MasterNavPage): { count: string; status: string; tone: string } => {
    switch (p.href) {
      case "/master/products":
        return { count: hubState === "ok" ? `${products.length}商品 / ${categories.length}カテゴリ` : hubCountOf(hubState, 0).text, status: hubStatusOf(hubState, `● 公開中 ${activeProds}件`), tone: hubState === "error" ? "mute" : "" };
      case "/master/pricing":
        return { count: "3タブ", status: "● 有効", tone: "" };
      case "/master/cast-comp/plan":
        return { count: `${p.tabs?.length ?? 0}タブ`, status: "● 設定可", tone: "" };
      case "/master/referrers":
        return { count: "支払", status: hubStatusOf(refState, (unpaidRef ?? 0) > 0 ? `● 未払 ${unpaidRef} 件` : "● 未払なし"), tone: refState === "ok" && (unpaidRef ?? 0) > 0 ? "warn" : refState === "error" ? "mute" : "" };
      case "/master/store-profile":
        return { count: `${p.tabs?.length ?? 0}タブ`, status: "● 管理者限定の項目あり", tone: "mute" };
      case "/master/seats":
        return { count: hubState === "ok" ? `${seats.length}席・卓 / 稼働${activeSeats}` : hubCountOf(hubState, 0).text, status: hubStatusOf(hubState, `● 稼働可能 ${activeSeats}卓`), tone: hubState === "error" ? "mute" : "" };
      case "/master/business-hours":
        return { count: "曜日別", status: "● 有効", tone: "" };
      case "/master/system":
        return { count: "管理者", status: "● 管理者限定", tone: "mute" };
      case "/master/cast-comp/register":
        return { count: "3タブ", status: "● 閲覧ログあり（機密情報）", tone: "warn" };
      default:
        return { count: "", status: "", tone: "" };
    }
  };

  return (
    <div className="nox-mv1">
      {/* aaa .hero＝ページ名＋説明＋検索（★MC1: 入口・タブ名で検索） */}
      <PageHead helpBtn eyebrow="MASTER SETTINGS" title={GEAR_LABEL}
       
        right={<><input className="nox-search" value={hubSearch} onChange={(e) => setHubSearch(e.target.value)}
          placeholder="設定を検索（商品・端末など）" aria-label="設定を検索" /></>} />

      {/* aaa .summary＝KPI ステートカード（すべて実在件数。★MC1: 発注推奨は在庫画面へ） */}
      <section className="nox-summary">
        {/* ★Z152: 取得完了前は「—」（数値を描かない）・失敗は「取得できませんでした」 */}
        <div className="nox-stat2"><small>商品管理</small><strong>{hubCountOf(hubState, products.length).text}</strong><em>{hubState === "ok" ? `公開中 ${activeProds}件` : hubCountOf(hubState, 0).note ?? "—"}</em></div>
        <div className="nox-stat2"><small>商品カテゴリ</small><strong>{hubCountOf(hubState, categories.length).text}</strong><em>{hubState === "ok" ? (categories.length > 0 ? "全件有効" : "未登録") : hubCountOf(hubState, 0).note ?? "—"}</em></div>
        <div className="nox-stat2"><small>卓・席</small><strong>{hubCountOf(hubState, seats.length).text}</strong><em>{hubState === "ok" ? `稼働可能 ${activeSeats}卓` : hubCountOf(hubState, 0).note ?? "—"}</em></div>
        <div className="nox-stat2"><small>入口</small><strong>{MASTER_NAV.reduce((n, g) => n + g.pages.length, 0)}</strong><em className="mute">4 つの分類パネル</em></div>
      </section>

      {/* ★MC1: 4 パネル × 9 入口（aaa .section + .grid + .card）。クリックで入口の先頭タブへ・カード内のチップで各タブへ。 */}
      {MASTER_NAV.map((g) => {
        const pages = g.pages.filter((p) => masterSearchHit(p, hubSearch));
        const supportHere = g.key === "store" && showSupport && supportCardHitOf(hubSearch); // ★起票152
        const inquiryHere = g.key === "store" && showInquiry && inquiryCardHitOf(hubSearch); // ★0212
        if (pages.length === 0 && !supportHere && !inquiryHere) return null;
        return (
          <section key={g.key} className="nox-sec" id={`master-${g.key}`}>
            <div className="nox-sechead">
              <h2>{g.label}</h2>
              <p>{g.desc}</p>
            </div>
            <div className="nox-grid3">
              {pages.map((p) => {
                const m = cardMeta(p);
                return (
                  <Link key={p.href} href={p.href} className="nox-fcard">
                    <div className="top">
                      <div className="count">{m.count}</div>
                      {p.ownerOnly && <span className="status mute">店長以上</span>}{/* ★相談役 11/26 夜便 N の N5 b（#15）: キオスク端末（/master/system）は店長も入れる（0194＝端末・PIN・レシート）＝印の語だけ直す（ownerOnly の名前は nav の pin のため据え置き） */}
                    </div>
                    <h3><span className="nox-cardtitle">{p.label}</span><span className="nox-cardchev" aria-hidden="true" style={{ color: "var(--primary)" }}>›</span></h3>{/* ★306-15: 「タイトル ›」1 行（nowrap） */}
                    {/* ★306-15: 説明 1 行 → ★便 GV-C C-7（GV-48）: タブのある入口はタブ一覧の 1 行だけ（説明と 2 行重複していた）・タブが 1 つ以下は説明 1 行 */}
                    <p className="nox-carddesc" data-hub-desc="1">{(p.tabs?.length ?? 0) > 1 ? p.tabs!.map((tb) => tb.label).join(" / ") : p.desc}</p>
                    <div className="foot">
                      <span className={`status ${m.tone}`}>{m.status}</span>
                      <span className="link">管理する →</span>
                    </div>
                  </Link>
                );
              })}
              {supportHere && (/* ★起票152: サポート許可（オーナーだけ・デモの会社には出さない）＝スタッフ・システムのサポート許可のタブを開く */
                <Link key={SUPPORT_CARD.href} href={SUPPORT_CARD.href} className="nox-fcard" data-hub-support="1">
                  <div className="top">
                    <div className="count">運営</div>
                    <span className="status mute">管理者</span>
                  </div>
                  <h3><span className="nox-cardtitle">{SUPPORT_CARD.label}</span><span className="nox-cardchev" aria-hidden="true" style={{ color: "var(--primary)" }}>›</span></h3>
                  <p className="nox-carddesc" data-hub-desc="1">{SUPPORT_CARD.desc}</p>
                  <div className="foot">
                    <span className="status mute">● 管理者だけ</span>
                    <span className="link">管理する →</span>
                  </div>
                </Link>
              )}
              {inquiryHere && (/* ★0212: 運営への問い合わせ（オーナーと店長）＝/master/inquiry */
                <Link key={INQUIRY_CARD.href} href={INQUIRY_CARD.href} className="nox-fcard" data-hub-inquiry="1">
                  <div className="top">
                    <div className="count">運営</div>
                  </div>
                  <h3><span className="nox-cardtitle">{INQUIRY_CARD.label}</span><span className="nox-cardchev" aria-hidden="true" style={{ color: "var(--primary)" }}>›</span></h3>
                  <p className="nox-carddesc" data-hub-desc="1">{INQUIRY_CARD.desc}</p>
                  <div className="foot">
                    <span className="status mute">● 運営に送る</span>
                    <span className="link">開く →</span>
                  </div>
                </Link>
              )}
            </div>
          </section>
        );
      })}
      {MASTER_NAV.every((g) => g.pages.every((p) => !masterSearchHit(p, hubSearch))) && !(showInquiry && inquiryCardHitOf(hubSearch)) && !(showSupport && supportCardHitOf(hubSearch)) && (
        <p style={{ fontSize: 14, color: "var(--sub)", marginTop: 16 }}>該当する設定がありません。「商品」「ノルマ」「店舗情報」など、別の設定名で検索してください。</p>
      )}
    </div>
  );
}
