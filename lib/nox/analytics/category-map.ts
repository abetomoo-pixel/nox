/* 売上カテゴリ5分類の写像（E8-6 分類純関数・DB を知らない）。
 *
 * 正本の写像＝E8-2 日報（report-board.tsx の kindSums）で出荷済みの5分類と同値:
 *   セット・延長 = kind 'time' | 'set'／ドリンク = 'drink'／シャンパン = 'champ'／
 *   ボトル = 'bottle'／指名・その他 = 残り（'charge'・'custom'・未知 kind の fail-safe）。
 *   'discount' は5分類の外（正値化して別掲＝E8-2 と同じ扱い）。
 * fee_kind（mig0084 凍結列）は補助情報:
 *   - 'set'/'extension' を持つ行は kind によらずセット・延長へ（live 実測では kind='time' にのみ
 *     載っており、この規則は E8-2 写像と全行同値。kind 側が読めない出力形への将来耐性のみ）。
 *   - 'hon_shimei'/'jonai_shimei'/'dohan' は「指名・その他」内の指名料内訳（nomFee）として別掲。
 * 入力 = { kind, fee_kind, amount }[]＝T4 集計 RPC（mig0096 予定）の出力行をそのまま渡せる形。
 *   amount は line_total 想定（CHECK で >= 0 だが、負値が来ても discount は絶対値・他は加算のまま
 *   素通し＝ここで丸めや符号の発明をしない）。
 */

import { upperKindOf } from "../register/p173"; // ★下書き 12/8（食い違い 304）: 2 分類の境目＝日報（0173 の set_ext_nom／products）と同じ kind の判定

export type CategoryKey = "time" | "drink" | "champ" | "bottle" | "other";

export const CATEGORY_ORDER: readonly CategoryKey[] = ["time", "drink", "champ", "bottle", "other"];

export const CATEGORY_LABEL: Record<CategoryKey, string> = {
  time: "セット・延長",
  drink: "ドリンク",
  champ: "シャンパン",
  bottle: "ボトル",
  other: "指名・その他",
};

export type CategoryLine = { kind: string; fee_kind?: string | null; amount: number };

export type CategorySums = {
  cats: Record<CategoryKey, number>;
  /** kind='discount' の合計（正値・5分類の外＝E8-2 と同じ別掲） */
  discount: number;
  /** 「指名・その他」のうち指名料の内訳（fee_kind 凍結値ベース・表示補助） */
  nomFee: { hon: number; jonai: number; dohan: number };
  /** 5分類の合計（discount を含まない・サ料前＝明細行の総和） */
  total: number;
  /** ★下書き 12/8（食い違い 304）: 2 分類（日報の set_ext_nom／products と同じ境目＝kind set／time／charge が上段・ほかは商品・discount は除外）。5 分類（cats）とは別に kind で数える */
  two: { upper: number; products: number };
};

/** 1行の帰属先。'discount' は5分類の外を示す。 */
export function categoryOf(kind: string, feeKind?: string | null): CategoryKey | "discount" {
  if (kind === "discount") return "discount";
  if (kind === "time" || kind === "set") return "time";
  if (kind === "drink") return "drink";
  if (kind === "champ") return "champ";
  if (kind === "bottle") return "bottle";
  // charge / custom / 未知 kind: fee_kind がセット系なら time（将来耐性・live では全行同値）
  // ★mig0130（裁定118-6）: vip_charge はセット・延長と同区分＝time 系へ吸収（新キーなし）
  if (feeKind === "set" || feeKind === "extension" || feeKind === "vip_charge") return "time";
  return "other";
}

/** ★便 P173（裁定391）: 2 分類＝「セット・延長・指名」／「商品」＝日報の set_ext_nom／products と同じ境目
 *  ★下書き 12/8（食い違い 304 案 A）: 前は time＋other／drink＋champ＋bottle＝food・other・custom・keep_out が上段に入り日報と違った。
 *  kind で数えた sums.two を返す（food・other・custom・keep_out は商品へ）。5 分類（categoryOf）は E8-2 日報の 5 分類と同じなので変えない */
export function twoClassOf(sums: CategorySums): { upper: number; products: number } {
  return { upper: sums.two.upper, products: sums.two.products };
}

export function sumCategories(lines: readonly CategoryLine[]): CategorySums {
  const cats: Record<CategoryKey, number> = { time: 0, drink: 0, champ: 0, bottle: 0, other: 0 };
  const nomFee = { hon: 0, jonai: 0, dohan: 0 };
  let discount = 0;
  const two = { upper: 0, products: 0 }; // ★下書き 12/8（食い違い 304）
  for (const l of lines) {
    if (l.kind !== "discount") { if (upperKindOf(l.kind)) two.upper += l.amount; else two.products += l.amount; } // ★下書き 12/8（食い違い 304）: 日報と同じ境目
    const c = categoryOf(l.kind, l.fee_kind);
    if (c === "discount") {
      discount += Math.abs(l.amount);
      continue;
    }
    cats[c] += l.amount;
    if (c === "other") {
      if (l.fee_kind === "hon_shimei") nomFee.hon += l.amount;
      else if (l.fee_kind === "jonai_shimei") nomFee.jonai += l.amount;
      else if (l.fee_kind === "dohan") nomFee.dohan += l.amount;
    }
  }
  const total = cats.time + cats.drink + cats.champ + cats.bottle + cats.other;
  return { cats, discount, nomFee, total, two };
}
