// ★ヘルプの探す欄の入力補助と検索の結果の窓（相談役 12/11 14:00・14:05・下書き・門 6）: 記事の軽い一覧（★14:20 から入力補助と窓は qa（qa.ts）＝ここは一覧の節の記事の段）（題・分け方・画面・別の言い方・つまずきの頭）と、記事を 1 問にした時の短い答え（短い説明）を作る純関数。
//   束（docs/manual/build/index.json・約 290KB）を client に丸ごと配らない＝ページ（静的・build の時）の server の側で記事から軽い一覧を作って渡す（build.cjs は変えない）。
//   探し方は今の「検索する」（bundle.ts の helpSearchOf）と同じ字の集め方・同じ当たり方（見張りが本物の束で同じ結果かを見る）。DB を知らない・束を書かない。
import type { HelpArticle } from "./bundle";

/** 軽い一覧の 1 行（★14:55: 説明＝本文の頭の文は配らない＝記事を 1 問にした物の答えとして窓を開いた時に読む） */
export type HelpLite = { id: number; 問い: string; 分け方: string; 画面: string; 別の言い方: string[]; つまずき: string[] };

/** 入力補助：何本まで出すか・打つのが止まってから何 ms で出すか */
export const HELP_SUGGEST_MAX = 8;
export const HELP_SUGGEST_DELAY_MS = 150;
/** 検索の結果の窓：上から何本出すか */
export const HELP_RESULT_TOP = 3;
/** 説明の字の長さの上限（2 行で切る前に、渡す字も短くする＝軽い一覧を軽く保つ） */
export const HELP_SUMMARY_MAX = 90;

/** 本文の頭の文（記事のページで一番上に出る節＝まず知っておくこと → ほかの節の 1 つ目 → 手順）の 1 行目 */
const headLineOf = (a: HelpArticle): string => {
  const md = a.本文.まず知っておくこと ?? a.本文.ほかの節[0]?.本文 ?? a.本文.手順 ?? "";
  return (md.split("\n").find((l) => l.trim() !== "") ?? "").trim();
};
/** 説明に向かない頭（表・見出し・手順の番号・丸数字）＝説明を出さない */
export const HELP_SUMMARY_SKIP: readonly RegExp[] = [/^\|/, /^#/, /^\d+[.．、)）]/, /^[①-⑳]/];
/** 記事 → 短い説明（新しい字を作らない＝頭の文から箇条の印・太字の印・「（問い N）」を外し、長い時は上限で切るだけ）。向かない記事は null */
export function helpSummaryOf(a: HelpArticle): string | null {
  const line = headLineOf(a);
  if (!line || HELP_SUMMARY_SKIP.some((re) => re.test(line))) return null;
  const s = line.replace(/^[-*・]\s+/, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/（問い \d+）/g, "").replace(/\s+/g, " ").trim();
  if (!s || !/[。！？]/.test(s)) return null; // 文で終わる所が無い頭（見出しのような 1 語）は向かない
  return s.length > HELP_SUMMARY_MAX ? `${s.slice(0, HELP_SUMMARY_MAX - 1)}…` : s;
}

/** 記事 → 軽い一覧の 1 行（本文は持たない） */
export function helpLiteOf(a: HelpArticle): HelpLite {
  const trip = [...(a.本文.よくあるつまずき ?? "").matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]);
  return { id: a.id, 問い: a.問い, 分け方: a.分け方, 画面: a.画面, 別の言い方: a.別の言い方, つまずき: trip };
}

const wordsOf = (q: string): string[] => q.replace(/　/g, " ").trim().toLowerCase().split(/\s+/).filter(Boolean);
const hayOf = (a: HelpLite): string => [a.問い, ...a.別の言い方, a.画面, a.分け方, ...a.つまずき].join("\n").toLowerCase();

/** 今の「検索する」と同じ探し方（helpSearchOf と同じ字の集め方）。空の字は全部 */
export function helpLiteSearchOf<T extends HelpLite>(list: T[], q: string): T[] {
  const words = wordsOf(q);
  if (words.length === 0) return list;
  return list.filter((a) => { const hay = hayOf(a); return words.every((w) => hay.includes(w)); });
}
