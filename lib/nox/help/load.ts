// ★ヘルプのページ（下書き 12/9）: 束を build の時に読む（server だけ・app/privacy と同じ道＝docs のファイルを fs で読む）。読めない時は空の束。
//   絵は置き場（public/help/<名前>.png）にある物だけを束に残す（無い絵は出さない＝書き方の決まり 3 節）。
import fs from "node:fs";
import path from "node:path";
import { HELP_BUNDLE_PATH, helpBundleOf, helpImageSrcOf, type HelpBundle } from "@/lib/nox/help/bundle";

export function loadHelpBundle(): HelpBundle {
  let raw: string | null = null;
  try { raw = fs.readFileSync(path.join(process.cwd(), ...HELP_BUNDLE_PATH.split("/")), "utf8"); } catch { raw = null; }
  const hasImage = (name: string): boolean => { const src = helpImageSrcOf(name); if (!src) return false; try { return fs.statSync(path.join(process.cwd(), "public", ...src.slice(1).split("/"))).isFile(); } catch { return false; } };
  return helpBundleOf(raw, hasImage);
}
