// ★設定の入口の便（相談役 12/25 15:30・紙 S2/設定の入口の便_前後案_1225.md の 5）: カードの「場所の印」。
//   すぐ後ろの枠を指す見えない目印（描かない・幅も間も取らない）。設定の入口の行の ?at=<id> と対になる。
//   id="_"＝何も指さない区切り（前の印の枠が出ない時に、次の枠を取り違えないため）。
export default function AtMark({ id }: { id: string }) {
  return <span data-at={id} aria-hidden="true" style={{ display: "none" }} />;
}
