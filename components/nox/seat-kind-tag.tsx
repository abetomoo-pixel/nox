// ★席種の札（Agoora 12/1 19:26・案＝画面だけ）: 席の札（タイル・席を選ぶボタン・伝票の上の帯）に出す、枠つきの小さい席種の字。
//   字は seats.kind（null は「卓」＝lib/nox/register/seat-tabs の seatKindKeyOf）。色で分けない（卓・カウンター・VIP とも同じ見た目＝字で区別）。
//   VIP の札の上の縁の金の線は、札ではなく席の札（.nox-seat.vip／inline）の側に付ける＝isVipSeatOf で見分ける。
//   inherit＝親の字の色に合わせる（選ばれて金の地になったボタンの中など）。
import { seatKindKeyOf } from "@/lib/nox/register/seat-tabs";

export default function SeatKindTag({ kind, inherit = false }: { kind: string | null | undefined; inherit?: boolean }) {
  const k = seatKindKeyOf(kind);
  return <span className={inherit ? "nox-seatkind inherit" : "nox-seatkind"} data-seat-kind={k}>{k}</span>;
}
