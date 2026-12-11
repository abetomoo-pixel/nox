# q376 の当たりの確かめ（12/10 夜・開発の CC・相談役 20:00 の夜便の足しの 8）

- 見た木：門 4 の作業の枝 g4-1211（頭 22d15d63＝afe1b826＋門 4 の 16 本＋直し 2 つ）の作業の木 C:\Users\abet\nox-wt-g4。`git apply --check` だけ（当てていない・木は変えていない）。
- 見た patch（下書きの CC・docs/tmp/draft_1208/night_1209/nokori_1210/q376/・土台は 297a2595）：
  - q376.patch＝f2f0b09a5b946552d4841b1ffd47a4f11015a3ceb61a6a2bd5a41cbf45122477（app/api/line/notice/route.ts・lib/nox/line/notify-kinds.ts）
  - q376_verify.patch＝49efa53c14c6239788d08c2bc40a3c8ef195081ee7181deb00dfb026992986e3（scripts/verify-nox-benf.ts）

## 結果

| patch | `git apply --check`（g4-1211） | ずれ（offset・fuzz） | 門 4 の 16 本と同じファイル |
|---|---|---|---|
| q376.patch | **当たる** | 無い（-v で hunk のずれの行が 0） | 無い |
| q376_verify.patch | **当たる** | 無い | 無い |
| 2 本を続けて | **当たる** | — | — |

- ずれた所は無い＝表に載せる行は無い。3 ファイルとも、297a2595 から g4-1211 までの間に変わっていない（門 3・門 h27・門 4 の束のどれも触っていない）。
- 当てるのは小さい直しの束の時（頼みのとおり・今夜は当てない）。q376_verify.patch は scripts（shared file）＝f0 の前か後に当てる（教訓135）。
