// ★門 6 の下書き（相談役 12/11 14:55 の決め 1）: ヘルプの入口（？の窓）が開いた時に読む、画面ごとの記事（束の screen_map.json）。
//   店の殻・マイページ・初期設定の client の束に screen_map を import しない（本番のビルドの Out of Memory の後の決め）＝ここが build の時に静的に返す。DB と外を呼ばない・書かない。
import { NextResponse } from "next/server";
import screenMap from "@/docs/manual/build/screen_map.json";

export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(screenMap);
}
