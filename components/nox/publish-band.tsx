// ★裁定577 Q1（束 H 版 2）: ホームの赤い帯（1 本・押すとシフトの ④）。字は lib/nox/shift/publish-remind.ts。サーバ（dashboard）からも見本からも描ける部品（状態なし）。
import Link from "next/link";
import { PUBLISH_BAND_GO, publishBandTextOf, publishWarnTextOf, type PublishRemind } from "@/lib/nox/shift/publish-remind";

export function PublishHomeBand({ r }: { r: PublishRemind }) {
  return (
    <div className="nox-pubbands" data-pub-bands="1" data-pub-home="1">
      <Link href={`/shift?tab=make&step=4&period=${r.period.id}`} className={`nox-pubband${r.warn ? " nox-pubband--warn" : ""}`} data-pub-band={r.period.id} data-pub-warn={r.warn ? "1" : undefined}>
        <span className="nox-pubband-t">{publishBandTextOf(r)}</span>
        {r.warn && <span className="nox-pubband-w">{publishWarnTextOf(r)}</span>}
        <span className="nox-pubband-go">{PUBLISH_BAND_GO}</span>
      </Link>
    </div>
  );
}
