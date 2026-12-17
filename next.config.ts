import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // ★出力先を環境変数で切り替え可能にする（既定は .next＝従来どおり）。
  //   dev サーバ稼働中に `next build` を同じ .next へ流すと、dev が配っている
  //   /_next/static/css・JS チャンクが本番出力で上書きされて 404 になり、
  //   画面が「完全に無スタイル＋クライアント取得が走らず 0 件」に見える（2026-07-27 実障害）。
  //   検証ビルドは `NEXT_DIST_DIR=.next-build npx next build` のように別ディレクトリへ出す。
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  // ★便 12（相談役 12/17 23:06 の 4）: Vercel の build がメモリ不足で落ちた（12/17 20:4x・f01426fb の 1 回目・SIGKILL）＝束ねの段のメモリを減らす（案 B）＋束ねの並びの数を 2 に（案 C）。
  //   時間は少し延びる。手元の測りは docs/tmp/plan_1203/S2/便12の貼る前_1218.md。
  experimental: {
    webpackMemoryOptimizations: true,
    cpus: 2,
  },
};

export default nextConfig;
