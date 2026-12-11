// ★AI の質問箱（AIQ 版 1・12/9）: 答えの元＝公開可の記事の束（docs/manual/build/index.json）をサーバの中で読む。
//   route は実行の時に動く＝fs の道で読むと本番の関数に束が入らない事がある。import で読み、build の時に関数の中へ入れる（ヘルプのページの load.ts は build の時に fs で読む＝静的）。
//   読み方と見張り（内向きの言葉に当たる記事を外す）はヘルプのページと同じ helpBundleOf。読めない時は空＝質問箱は「分かりません」だけになる（ほかは壊れない）。
import raw from "@/docs/manual/build/index.json";
import { helpBundleOf, type HelpArticle } from "@/lib/nox/help/bundle";

let cache: HelpArticle[] | null = null;
export function helpAiArticles(): HelpArticle[] {
  if (!cache) { try { cache = helpBundleOf(JSON.stringify(raw), () => false).記事; } catch { cache = []; } }
  return cache;
}
