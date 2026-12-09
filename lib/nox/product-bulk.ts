/* ⑤商品一括登録の CSV/表ペースト パーサ（純関数・DB 非依存）＝裁定J。
 *   翻訳元: BANZEN lib/menu-bulk.ts（項目2-B）。NOX 向けの差分は下記3点。
 *
 *  カラム順（lock・5列固定）: 表示カテゴリ,商品名,会計区分,価格,原価（5列目は省略可）。
 *  区切りはカンマ／タブ両対応（行ごと判定＝タブを含む行はタブ区切り）。
 *  ヘッダ行は任意（1行目の先頭セルが「カテゴリ」系なら読み飛ばす）。
 *
 *  ★NOX 固有①: 会計区分（products.type）は3値トークン 'drink'/'champ'/'bottle' が DB の CHECK。
 *    CSV には日本語で来る前提なので、ここでラベル→トークン変換する（未知の語は行エラー）。
 *    ★RPC は3値しか受けない＝サーバが enum 権威。ここは入力の親切さのためだけの層。
 *  ★NOX 固有②: product_categories に unique (store_id, lower(name)) があるため、
 *    「停止中の同名カテゴリ」があると RPC が 'duplicate name' で落ちる。
 *    保存前に UI 側で照合して案内する（checkInactiveCategoryConflicts）。
 *  ★NOX 固有③: バック設定（back_mode/back_value/hon_pt/unit4）は CSV に持たせない。
 *    RPC が rate/0/0 の既定値で入れる＝金に効く設定は店が後から明示設定する（裁定4）。
 *    ★141（Agoora 2026-11-29）: 今あるカテゴリに「新しく足す商品の既定」（default_back_rate・default_track_stock）があれば、
 *    RPC がその値で入れる（1 件ずつの窓と同じ式＝lib/nox/master/category-defaults.ts）。既定の無いカテゴリ・新しく作るカテゴリ・未分類は今までどおり。
 *
 *  既定値（lock）: 原価 空欄=null（product_costs 行を作らない）。
 *  同名商品は許容（DB に unique なし）＝警告のみ（duplicateWarnings）。
 *  件数上限（カテゴリ30/商品300）の最終判定は RPC product_bulk_insert（0080）＝サーバ権威。
 *  ここでも同値を errors で先出しして保存前にブロックする。
 */

export const PRODUCT_BULK_MAX_CATEGORIES = 30;
export const PRODUCT_BULK_MAX_ITEMS = 300;

export type ProductType = "drink" | "champ" | "bottle" | "food" | "other"; // ★裁定272-4（0148）: food／other

export type ProductBulkItem = {
  /** 空文字なら未分類（RPC 側で category_id null） */
  category: string;
  name: string;
  type: ProductType;
  price: number;
  /** null=原価なし（product_costs 行を作らない） */
  cost: number | null;
};
export type ParsedProducts = {
  items: ProductBulkItem[];
  /** カテゴリ先出現順（未分類は含まない） */
  categories: string[];
  errors: string[];
};

/** 会計区分ラベル→3値トークン。日本語表記ゆれと英字トークンの両方を受ける。 */
const TYPE_TOKENS: Record<string, ProductType> = {
  drink: "drink", ドリンク: "drink", どりんく: "drink",
  champ: "champ", champagne: "champ", シャンパン: "champ", シャンパーニュ: "champ",
  bottle: "bottle", ボトル: "bottle",
  food: "food", フード: "food", 食品: "food", ふーど: "food", // ★裁定272-4
  other: "other", その他: "other", そのた: "other",          // ★裁定272-4
};
/** 表示用の逆引き（プレビューの件数サマリで使う） */
export const TYPE_LABEL_JA: Record<ProductType, string> = {
  drink: "ドリンク", champ: "シャンパン", bottle: "ボトル", food: "フード", other: "その他", // ★裁定272-4
};

// 価格セルの正規化（タブ区切り由来の「¥1,480」「1 480」等を許容）。
const normPrice = (s: string) => s.replace(/[¥￥,，\s]/g, "");
const isIntStr = (s: string) => /^\d+$/.test(s);

// 1行をセルへ分割（タブを含む行はタブ区切り・それ以外はカンマ区切り。全セル trim）。
// ★140（裁定573・束 N2）: カンマ区切りでは "" で囲んだ欄の中の「,」を区切りにしない（"1,480" を 1 つの欄に）。囲みの "" は外す・囲みの中の "" は " 1 字。
function splitCells(line: string): string[] {
  if (line.includes("\t")) return line.split("\t").map((c) => c.trim());
  const cells: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
    } else if (ch === '"' && cur.trim() === "") { q = true; cur = ""; }
    else if (ch === "," || ch === "，") { cells.push(cur); cur = ""; }
    else cur += ch;
  }
  cells.push(cur);
  return cells.map((c) => c.trim());
}
/** ★140: カンマ区切りの行で 6 つ目以降の欄に字がある＝価格の「1,480」が割れた形（黙って捨てずに行の誤りにする） */
/** ★140: カンマ区切りで「価格 1〜3 桁・原価 3 桁で原価が大きい」＝「1,480」が割れた形に見える行（原価を本当に価格より大きくする時は "" で囲むかタブ区切り） */
export const PRODUCT_BULK_SPLIT_PRICE = "価格の「,」で欄が割れたように見えます（価格が原価より小さい）。価格に「,」を入れるときは、タブ区切りにするか \"1,480\" のように \"\" で囲んでください。";
/** ★140 追補（裁定588）: カンマ区切りで「価格 1〜3 桁・原価が 0 で始まる 3 桁（000〜099）」＝「5,000」「1,000」「12,000」が割れた形（価格 5・原価 0 に黙って割らない）。
 *   止めない線：原価 0 を本当に入れる行は「5,0」のように 0 を 1 字で書く（0 で始まる 3 桁の原価は、割れた千の位の外に書き方が無い）。
 *   "" で囲んだ行・タブ区切りの行・価格 4 桁以上の行（「5000,000」）は今までどおり通す。 */
export const PRODUCT_BULK_SPLIT_THOUSANDS = "価格の「,」で欄が割れたように見えます（原価が「000」のように 0 で始まる 3 桁）。価格に「,」を入れるときは、タブ区切りにするか \"5,000\" のように \"\" で囲んでください。原価を 0 円にするときは「0」と書いてください。";
export const PRODUCT_BULK_TOO_MANY_CELLS ="欄が 6 つ以上あります。価格に「,」を入れるときは、タブ区切りにするか \"1,480\" のように \"\" で囲んでください。";

export function parseProductBulk(text: string): ParsedProducts {
  const errors: string[] = [];
  const items: ProductBulkItem[] = [];
  const catOrder: string[] = [];
  const seenCat = new Set<string>(); // lower 比較（DB の unique が lower(name) のため）

  const rawLines = text.split(/\r?\n/);
  let seenData = false;
  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx];
    if (line.trim() === "") continue;
    const lineNo = idx + 1;
    const cells = splitCells(line);
    if (!line.includes("\t") && cells.slice(5).some((x) => x !== "")) { errors.push(`${lineNo}行目: ${PRODUCT_BULK_TOO_MANY_CELLS}`); continue; } // ★140: 6 つ目以降を黙って捨てない（行末の空の「,」だけは今までどおり通す）
    if (!line.includes("\t") && !line.includes('"') && /^\d{1,3}$/.test(cells[3] ?? "") && /^\d{3}$/.test(cells[4] ?? "") && Number(cells[4]) > Number(cells[3])) { errors.push(`${lineNo}行目: ${PRODUCT_BULK_SPLIT_PRICE}`); continue; } // ★140: 「…,1,480」（価格 1・原価 480）の形＝原価が価格より大きい 3 桁＝割れた価格と読む（"" で囲めば通る）
    if (!line.includes("\t") && !line.includes('"') && /^\d{1,3}$/.test(cells[3] ?? "") && /^0\d{2}$/.test(cells[4] ?? "")) { errors.push(`${lineNo}行目: ${PRODUCT_BULK_SPLIT_THOUSANDS}`); continue; } // ★140 追補（裁定588）: 「…,5,000」（価格 5・原価 000）の形＝0 で始まる 3 桁の原価＝割れた千の位と読む（原価 0 は「0」・"" で囲めば通る）

    // ヘッダ行（最初の非空行のみ・先頭セルが「カテゴリ」系）は読み飛ばす。
    if (!seenData && /^(表示)?カテゴリ(名)?$/.test(cells[0] ?? "")) continue;
    seenData = true;

    const [cat = "", name = "", typeRaw = "", priceRaw = "", costRaw = ""] = cells;

    if (cat.length > 80) { errors.push(`${lineNo}行目: カテゴリ名が80文字を超えています。`); continue; }
    if (name.length === 0) { errors.push(`${lineNo}行目: 商品名が空です。`); continue; }
    if (name.length > 80) { errors.push(`${lineNo}行目: 商品名が80文字を超えています。`); continue; }

    const typeKey = typeRaw.toLowerCase();
    const type = TYPE_TOKENS[typeKey] ?? TYPE_TOKENS[typeRaw];
    if (!type) {
      errors.push(`${lineNo}行目: 会計区分は「ドリンク・シャンパン・ボトル・フード・その他」のいずれかです（「${typeRaw}」は不明）。`); // ★r3 385: 受ける区分（TYPE_TOKENS・関数 product_bulk_insert の 5 値）に字を合わせた＝前はフード・その他が抜けていた
      continue;
    }

    const priceStr = normPrice(priceRaw);
    if (!isIntStr(priceStr)) { errors.push(`${lineNo}行目: 価格が不正です（0以上の整数・円）。`); continue; }
    const price = Number(priceStr);

    let cost: number | null = null;
    if (costRaw !== "") {
      const c = normPrice(costRaw);
      if (!isIntStr(c)) { errors.push(`${lineNo}行目: 原価が不正です（0以上の整数・空欄=未設定）。`); continue; }
      cost = Number(c);
    }

    if (cat !== "" && !seenCat.has(cat.toLowerCase())) {
      seenCat.add(cat.toLowerCase());
      catOrder.push(cat);
    }
    items.push({ category: cat, name, type, price, cost });
  }

  if (catOrder.length > PRODUCT_BULK_MAX_CATEGORIES) {
    errors.push(`カテゴリは${PRODUCT_BULK_MAX_CATEGORIES}件までです（現在 ${catOrder.length} 件）。`);
  }
  if (items.length > PRODUCT_BULK_MAX_ITEMS) {
    errors.push(`商品は合計${PRODUCT_BULK_MAX_ITEMS}件までです（現在 ${items.length} 件）。`);
  }

  return { items, categories: catOrder, errors };
}

/**
 * ★停止中カテゴリとの同名衝突（保存前ブロック）。
 * DB は unique (store_id, lower(name)) なので、停止中の同名があると RPC が 'duplicate name' で落ちる。
 * サーバに投げる前に UI で案内するための事前照合（判定は lower 比較＝DB の unique と同じ土俵）。
 */
export function checkInactiveCategoryConflicts(
  categories: string[],
  existing: { name: string; is_active: boolean }[],
): string[] {
  const inactive = new Map(existing.filter((c) => !c.is_active).map((c) => [c.name.toLowerCase(), c.name]));
  const hits: string[] = [];
  for (const c of categories) {
    const hit = inactive.get(c.toLowerCase());
    if (hit) hits.push(hit);
  }
  return hits;
}

/** 新規作成されるカテゴリ（既存 active と lower 一致しないもの）＝プレビューの「新規」バッジ用。 */
export function newCategories(categories: string[], existing: { name: string; is_active: boolean }[]): Set<string> {
  const active = new Set(existing.filter((c) => c.is_active).map((c) => c.name.toLowerCase()));
  return new Set(categories.filter((c) => !active.has(c.toLowerCase())));
}

/** 会計区分ごとの件数（裁定J: プレビューに出す）。 */
export function countByType(items: ProductBulkItem[]): Record<ProductType, number> {
  const out: Record<ProductType, number> = { drink: 0, champ: 0, bottle: 0, food: 0, other: 0 }; // ★裁定272-4
  for (const i of items) out[i.type] += 1;
  return out;
}

/** 同名商品の警告（lock: ブロックしない）。CSV 内の重複＋既存商品との重複を名前ごとに集計。 */
export function duplicateWarnings(items: ProductBulkItem[], existingNames: string[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const i of items) counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
  const existing = new Map<string, number>();
  for (const n of existingNames) existing.set(n, (existing.get(n) ?? 0) + 1);
  const out: { name: string; count: number }[] = [];
  for (const [name, n] of counts) {
    const total = n + (existing.get(name) ?? 0);
    if (total > 1) out.push({ name, count: total });
  }
  return out.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "ja"));
}
