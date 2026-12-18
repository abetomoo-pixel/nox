// ★W（相談役 12/18 16:07）: 注意書きの 1 行（赤い字・14px 以上・いつも出す・横に［？］）。字は lib/nox/legal/notice-lines.ts だけから読む。
import type { CSSProperties } from "react";
import HelpQ from "@/components/nox/help/help-q";
import { LEGAL_NOTICE_NX, LEGAL_NOTICE_TEXT, legalPayCutKeysOf, type LegalNoticeKey } from "@/lib/nox/legal/notice-lines";

export default function LegalNotice({ k, style }: { k: LegalNoticeKey; style?: CSSProperties }) {
  const nx = LEGAL_NOTICE_NX[k];
  return (
    <p data-legal-notice={k} style={{ margin: "0 0 8px", fontSize: 14, fontWeight: 700, lineHeight: 1.6, color: "var(--bad)", overflowWrap: "anywhere", ...style }}>
      {LEGAL_NOTICE_TEXT[k]}
      {nx && <HelpQ nx={nx} />}
    </p>
  );
}

/** 減給・控除の画面：区分が分かれば当たる方だけ・分からなければ b と c の両方 */
export function LegalPayCutNotice({ employment, style }: { employment?: string | null; style?: CSSProperties }) {
  return <>{legalPayCutKeysOf(employment).map((k) => <LegalNotice key={k} k={k} style={style} />)}</>;
}
