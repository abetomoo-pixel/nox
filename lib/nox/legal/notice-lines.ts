// ★W（Agoora 12/18 16:07 の決め・相談役 12/18 16:07）: 注意書きの 1 行の字はここ 1 か所だけ（弁護士の直しが来たらここを差し替える）。
//   字は 1 字も変えない（相談役の紙のまま）。画面は components/nox/legal-notice.tsx から読む＝いつも出す（条件つきにしない）。
//   a＝勤務時間の丸め／b＝雇用の方の減給・罰金／c＝委託の方の報酬からの控除／d＝雇用／委託の区分。
//   ［？］の先は今あるヘルプの近い記事（マニュアル用の CC の記事 4 本が入ったら番号を差し替える）。帳票と /ops には出さない。
export type LegalNoticeKey = "a" | "b" | "c" | "d";

export const LEGAL_NOTICE_TEXT: Readonly<Record<LegalNoticeKey, string>> = {
  a: "1 日ごとに勤務時間を切り捨てると、賃金の未払い（労働基準法違反）になるおそれがあります。",
  b: "雇用の方の減給には、法律の上限があります（労働基準法 91 条）。",
  c: "業務委託の方の報酬は、本人に落ち度が無いのに減らすと、本人の同意があっても違反になる事があります（フリーランス法）。",
  d: "雇用か委託かは、契約の名前ではなく、働き方の実態で判断されます。",
};

/** ［？］の先（今ある近い記事）：a NX-0582「勤務時間の丸めは、どう効きますか？」／b NX-0328「懲戒として減給したい」／c NX-0557「委託のキャストに、出勤の決まりや遅刻の減額を使ってよいですか？」／d NX-0556「キャストの雇用と委託の区分は、いつから変わりますか？」 */
export const LEGAL_NOTICE_NX: Readonly<Record<LegalNoticeKey, string | null>> = {
  a: "NX-0582",
  b: "NX-0328",
  c: "NX-0557",
  d: "NX-0556",
};

/** 減給・控除の画面で出す字：相手の区分が分かる画面は当たる方だけ・分からない画面（設定など）は両方（b と c）。 */
export const legalPayCutKeysOf = (employment: string | null | undefined): LegalNoticeKey[] =>
  employment === "雇用" ? ["b"] : employment === "委託" ? ["c"] : ["b", "c"];
