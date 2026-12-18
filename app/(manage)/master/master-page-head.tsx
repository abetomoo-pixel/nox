"use client";

// マスタ配下ページの共通ヘッダ（マスタIA再編 レーン④a-3）。
// ★3ページ（商品／商品カテゴリ／在庫の入出庫）で見出しのスケールを揃えるための部品。
//   第2ナビのタブで行き来したときに見出しの大きさが変わると段差として見えるため、
//   タイトル・件数バッジ・説明文の寸法をここ1箇所に集約する。
// 表示のみ＝データ取得も権限判定も持たない。右端の action は任意（商品ページだけが渡す）。
import * as t from "@/lib/nox/ui/theme";
import HelpScreenBtn from "@/components/nox/help/help-screen-btn"; // ★ヘルプの窓 段 2（相談役 12/15）: マスタの見出しの横の入口（その画面の「選ぶ」が無い時は出ない）

// ★B1（2026-08-21）: モック .pagehead と同形の**英字イーブロー**を1段足す。
//   マスタ配下は第2ナビで行き来するため、ここを直せば7ページとも同時に揃う。
export default function MasterPageHead({ eyebrow, title, count, unit = "件", desc, action }: {
  /** 英字イーブロー（モック逐語）。省略時は出さない。 */
  eyebrow?: string;
  title: string;
  /** 件数バッジ。undefined なら出さない。 */
  count?: number;
  unit?: string;
  /** ★段 2: 問のある画面は説明の字を消した（渡さない）＝任意 */
  desc?: string;
  /** 主アクション（例「＋ 商品を追加」）。★便 BTN（裁定242）: 見出しの下の中央の行（旧＝右端）。無いページは省略する。 */
  action?: React.ReactNode;
}) {
  // ★見やすさ 2 の O（相談役 12/18 13:32 の案ア）: 「店舗設定 › シフトと打刻」の道の字は題の上の小さい行へ・題は最後の名前だけ
  const cut = title.lastIndexOf(" › "); const crumb = cut > 0 ? title.slice(0, cut) : ""; const h2 = cut > 0 ? title.slice(cut + 3) : title;
  return (
    <div className="nox-pthead">
      <div className="nox-pthead-main">
        {eyebrow && <div className="nox-pth-eye">{eyebrow}</div>}
        {crumb && <div className="nox-pagehead-crumb" data-head-crumb="1">{crumb} ›</div>}
        <div className="title" data-title-long={[...h2].length > 5 ? "1" : "0"}>
          <h2>{h2}</h2>
          {count !== undefined && <span className="nox-countbadge" style={t.num}>{count}{unit}</span>}
          <HelpScreenBtn />
        </div>
        {desc && <p className="desc">{desc}</p>}
      </div>
      {action && <div className="nox-actions nox-pthead-actions" data-pthead-actions="1">{action}</div>}
    </div>
  );
}
