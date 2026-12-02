"use client";

// 共通モーダル（D-2 共通部品化 2026-07-17／段A ボトムシート化 2026-07-24）。
// 由来: casts-board / kiosk-panel / printer-panel / staff-board の 4 ファイルに一字一致で複製されていた
//   overlay + modalCard を 1 部品に寄せたもの。maxWidth のみ差（casts/kiosk/staff=430・printer=520）→ prop（既定 430）。
// 構造: overlay クリックで閉じ、カード側は stopPropagation で貫通させない。閉じてよいかの判定
//   （busy 中・結果表示中は閉じない等）は画面側の事情なので onClose に委ねる。
//
// ── 段A（デザイン移植・presentation-only 2026-07-24・正本 DESIGN_MASTER v1.2.0）────────────
//   ≤900px＝ボトムシート化（下からスライド・上部ハンドル・角丸は上のみ・env(safe-area-inset-bottom) 対応）。
//   >900px＝現行の中央オーバーレイを 1px 不変で維持（右ドロワー variant は段B・今回入れない）。
//   inline style に @media は書けないため overlay/card を globals.css の .nox-modal-* クラスへ移し、
//   ≤900 で可変する3値（幅・角丸・下 padding）は CSS 変数橋渡しで受ける（--wrap-max と同じ流儀・!important 不使用）。
//   ★>900 の描画は移行前と同値: overlay 基底値／t.card／maxWidth prop すべて据置。
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import * as t from "@/lib/nox/ui/theme";

// ── レーン④b-1（2026-08-04）: 右ドロワー variant を追加 ───────────────────────
//   ★オプトイン。variant を渡さない呼び出しは既定 "center" ＝ 従来の中央オーバーレイのまま。
//   ★既存7箇所（casts×3 / kiosk / printer / staff）は引数を1つも足していないので、
//     出力される className 文字列も "center" 経路のコードパスも移行前と一字一致＝挙動は不変。
//   ★drawer の指定は overlay 側にクラスを1つ足すだけにしてある（card の className は
//     どちらの variant でも "nox-modal-card nox-cardtop" のまま）。見た目の差は
//     globals.css の `.nox-modal-drawer .nox-modal-card`（@media min-width:901px）が担う。
//   ★≤900px はドロワー指定でも従来のボトムシートに落ちる。drawer の CSS を
//     min-width:901px の中だけに置き、≤900 の既存 @media(max-width:900px) 節へ
//     素通しする形で「既存分岐の再利用」を実現している（シート用の記述は新規に書いていない）。
// ── レーン④b-3（2026-08-04）: scroll オプションを追加 ────────────────────────
//   長いフォームを載せるモーダル向けに「高さ上限＋中身スクロール」を opt-in で足す。
//   ★これも渡さなければ何も起きない＝既存6箇所（casts×3 / kiosk / printer / staff）は無改変。
//   ★t.card が inline で overflow:hidden を当てているため CSS では上書きできない。
//     drawer と同じく inline 対 inline で差し替える（④b-1 の教訓）。
export default function Modal({
  onClose, maxWidth = 430, variant = "center", scroll = false, opaque = false, children, dismissible = true, portal = false,
}: {
  /** overlay クリック時に呼ばれる。閉じない条件（busy 等）は呼び出し側で判定する。 */
  onClose: () => void;
  /** カード幅。既定 430（printer-panel のみ 520 を渡す＝置換前と同値。>900 で有効・≤900 はシートが全幅化）。 */
  maxWidth?: number;
  /** "center"（既定）=中央オーバーレイ／"drawer"=右端から全高スライドイン（>900px のみ・≤900 はシート）／"top"=ヘッダー直下に固定（★起票94・>900px のみ・≤900 はシート・高さ上限＋中身スクロール）。 */
  variant?: "center" | "drawer" | "top" | "dialog"; // ★2026-11-18 夜 2（相談役 ①）: "dialog"＝狭い幅（≤900）でもシートにせず画面の中央（締めの理由の窓）
  /** true=カードに高さ上限を与えて中身をスクロールさせる（position:sticky のフッタが効くようになる）。 */
  scroll?: boolean;
  /** ★2026-11-18 夜（相談役 ⑥ B）: true＝カードの地を不透明（var(--card)）に＝背面の文字が透けない（店の端末の「スタッフでログイン（PIN）」が使う・渡さなければ従来の半透明のグラデのまま）。 */
  opaque?: boolean;
  children: ReactNode;
  /** ★12/02 相談役 13（端末の認証情報の窓）: false＝外を押しても Esc でも閉じない（onClose を呼ばない）＝窓の中の「閉じる」だけで閉じる。渡さなければ従来どおり（外・Esc で onClose）。 */
  dismissible?: boolean;
  /** ★12/02 相談役 13: true＝document.body へ出す（祖先の重ねや位置に左右されず、スクロールの位置に関わらず画面の中に出す）。色の変数は .nox-dark の中にあるため、display:contents の .nox-dark で包む。渡さなければ従来どおり、その場に描く。 */
  portal?: boolean;
}) {
  // ★裁定253（A モーダル化・2026-09-14）: Esc で閉じる（背景タップ・× と同じ onClose を呼ぶ＝閉じない条件は呼び出し側の onClose が判定）
  // ★便 X13-G W-1: 開いている間は背面をスクロールさせない（入れ子でも元の値へ戻す）
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  useEffect(() => {
    if (!dismissible) return; // ★12/02 相談役 13: 閉じない窓は Esc を聞かない
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, dismissible]);
  const overlayCls = "nox-modal-overlay"
    + (variant === "drawer" ? " nox-modal-drawer" : "")
    + (variant === "top" ? " nox-modal-top" : "")
    + (variant === "dialog" ? " nox-modal-dialog" : "")   // ★2026-11-18 夜 2（相談役 ①）   // ★起票94（便 X-12-3）: 上端＝ヘッダー下端＋8px・max-height＝100vh−80px（globals.css・lib/nox/ui/popover.ts と同値）
    + (scroll ? " nox-modal-scroll" : "");
  const cardStyle: CSSProperties = {
    ...t.card,
    marginBottom: 0,
    // 角丸・下 padding は ≤900 のシートで globals.css が上書きする＝CSS 変数経由で受ける
    //（>900 は fallback＝t.card の 16px / 15px と同値＝1px 不変）。
    borderRadius: "var(--nox-modal-radius, 16px)",
    paddingBottom: "var(--nox-modal-pad-b, 15px)",
    // カード幅を .nox-modal-card の max-width へ橋渡し（>900 で有効。既定 430・printer のみ 520）。
    ...({ "--nox-modal-max": `${maxWidth}px` } as CSSProperties),
    ...(opaque ? { background: "var(--card)" } : null), // ★2026-11-18 夜（相談役 ⑥ B）: t.card の地は半透明（.95〜.98）＝タイルの画面の「NOX タイムレコーダー」が名前の一覧のうしろに透けた
    // ★drawer / scroll のときだけ中身をスクロールさせる。t.card が inline で overflow:hidden を
    //   持つため CSS では上書きできない（inline が勝つ）＝ここで inline 対 inline で差し替える。
    //   どちらも渡さない既存6箇所は t.card の hidden のまま＝1px も変わらない。
    // ★便 A M-81（2026-11-04・不具合）: scroll を渡さないモーダルも中身をスクロールさせる＝スマホ幅で長いフォーム（スタッフ登録）の上部に届かなかった。
    //   高さ上限は globals.css の .nox-modal-card（max-height 100dvh−36px・≤900 は 100dvh−safe-area）＝全モーダル 1 か所。ヘッダ（.nox-formmodal-head）と脚（.nox-formmodal-foot）は sticky。
    overflow: "auto" as const,
  };
  const node = (
    <div className={overlayCls} onClick={dismissible ? onClose : undefined} data-modal-dismissible={dismissible ? undefined : "0"}>
      <div className="nox-modal-card nox-cardtop" style={cardStyle} onClick={(e) => e.stopPropagation()} role={dismissible ? undefined : "dialog"} aria-modal={dismissible ? undefined : true}>
        <div className="nox-modal-handle" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
  // ★12/02 相談役 13: portal は opt-in（既存の呼び元は渡さない＝その場に描く・出力は従来と同じ）
  if (portal && typeof document !== "undefined") {
    return createPortal(<div className="nox-dark" style={{ display: "contents" }} data-modal-portal="1">{node}</div>, document.body);
  }
  return node;
}
