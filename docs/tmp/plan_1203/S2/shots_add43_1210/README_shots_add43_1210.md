# 写しの 43 場面（walk_add43_1210.mts・12/10 21:33〜21:40・開発の CC・相談役 21:25 の 3）

- **台本：** 版 2（671b7742…）に、決まり d と前提の直しを足した。
  - 流す前に入れた直し：
    - 段 J と段 Z の「流すと止まる形」を外した。
    - 段 I は、押す所を確かめた S3-50 だけを押す。
    - 仮の人を作る段（K0）は作らない。
  - 決まり d の直し：
    - 段 H：時間料金は「会計」のタブ。
    - 段 I：シフトの許可の札を title で探す。
    - 段 K：仮の人が無い時は記録だけ。
  - どの段も、直して 1 回だけ流し直した。
- **A-0 がまだ：** 店長・スタッフ 3 人は、初回のパスワード変更の前（must_change_password true）。
  - その役の場面は、台本が「流さない」と記録して次へ進む（NG にしない）。
- **段ごとの結果：** 1 回目の NG はどれも書込 0。

| 段 | 結果 |
|---|---|
| H | 判定 13・NG 0（1 回目は S2-75 で NG） |
| I | 判定 5・NG 0（1 回目は S3-50 の札が見つからず NG） |
| K | 判定 6・NG 0（1 回目は S5-105 で NG） |
| J | 判定 1・NG 0 |
| Z | 判定 1・NG 0 |

- BLOCKED は全段で 0。

## 前と後（fp43_before.txt 21:32:09／fp43_after.txt 21:40:38）

| 見る物 | 前 | 後 |
|---|---|---|
| 伝票の指紋（全部の伝票） | 4,452 件・新しい版 7・和 93,728,300・02cbacd6f6cd1dcb92f1c4af2b6c16f1・07142e2e4e8fd7ea0631b39238ddf012 | 同じ |
| 写しの会社の伝票 | 1（void 1・和 6,000） | 同じ |
| サンプル店 md5 | 0240675814cdb5a432d3361589d5b551 | 同じ |
| 2 号店 md5 | 15536f4d270c889004c91bd63af2ae53 | 同じ |
| 人の数 | 人 4・キャスト 3・顧客 1・端末 1 | 同じ |

- 新しい版 7 件は、20:53 の f0 2 周目の検証用の伝票（NOX-VERIFY-A・0303 の後に開いた物）。
- **次の門の基準：** 後の値（前と同じ）。

## 43 場面の結果

| 分け | 撮れた（OK） | 流さない（理由） |
|---|---|---|
| 1（4） | S2-67・S2-74・S2-75・S2-76（各 390・1280）。/terms は札「版:」あり・【弁護士確認】「雛形」「裁定」なし | — |
| 2（9） | S3-50（シフトの許可を ON にして撮り、戻した＝許可 6 つと md5 が前と同じ・書込 2 本） | S3-49（店長＝A-0）／S3-17・S3-68・S3-82・S3-93・S3-97（保存の押す所を確かめていない）／S3-36・S3-14（段 J の伝票の後） |
| 3（14） | — | 14 とも店長＝A-0。伝票は 0 件作った＝段 Z の取消も 0 件 |
| 4c（16） | S5-98（開くだけ）・S5-69（監査の画面を開くだけ＝役割の変更は仮の人が無いので流さない）・S5-77（プランの画面を開くだけ＝作る・複製の押す所は確かめていない） | S5-92・S5-95・S5-94・S5-104・S5-19・S5-102（店長かスタッフ＝A-0）／S5-105・S5-13・S5-11・S5-12（仮の人を作っていない・押す所を確かめていない）／S5-47（段 J の後）／S5-1・S5-3（店の設定の保存とスタッフのログイン＝A-0） |

- **まとめ：** 撮れた 8（うち一部だけ 2＝S5-69・S5-77）・流さない 35。
- **本番に書いた物：** S3-50 の set_staff_perms 2 本（ON と戻し）だけ。

## sha256（全桁）

```
f247c35798c92d41194d17e6368a64540045c7bd2affb5f2593d4625e22af8bc *H/log.txt
176095757bc1a228d7066d42697ddc4a2f0021588a602012f74f7b5f3c561e46 *H/wa_S2-67_bulk_owner_w1280_prod.png
5f60bacdf7e0f11993b2fa692bd873f2c550c7371c4ceb4f043edce298d587a8 *H/wa_S2-67_bulk_owner_w390_prod.png
a110ab6990e76b249bec1580f003f76fa43ccc484e98f0e68685f51bc43f303a *H/wa_S2-74_pricing_bottom_owner_w1280_prod.png
b7badbc7baf75e96b6e841683cd02a6a660dab8efeeaaab0ac4a4e5361c792d6 *H/wa_S2-74_pricing_bottom_owner_w390_prod.png
3b16e8fd6ac1a7ade2a831f7eb32e97b0467364ca45ea42048e1b13c944bd885 *H/wa_S2-75_time_pricing_note_owner_w1280_prod.png
264da9de8d7e89624f7de932fd097e75b53bf88e816d5b26acd92d52213f90f6 *H/wa_S2-75_time_pricing_note_owner_w390_prod.png
bc2c74b0b5ae20aa75923c29f4cc2a0b3aff3af76d65bda39a5157448aad0574 *H/wa_S2-76_terms_anon_w1280_prod.png
655930b37a71e8040aaf035257931587c4928e57b4df412c51d3e57d8b7adbc8 *H/wa_S2-76_terms_anon_w390_prod.png
92bce2f8bfb962da3d6a3f94c17b5f5cf56e4159c760d0e925d37cb99ea9a02f *I/log.txt
9f3489c21939c9c35c47b194cbe22a04b5e754ca69524be6446e379a6055ab67 *I/wa_S3-50_staff_perm_shift_owner_w1280_prod.png
cbebe3c1b10cd82c127841b3050bd2144eeb46b2261c032787fb20201397fd92 *I/wa_S3-50_staff_perm_shift_owner_w390_prod.png
bfd5eeb34f1642ab39b81319e09bc6b82333e4ef88335a9db74a7af51053b1fc *J/log.txt
0364f987f257e4ea5242ed79d95a5f67236b2898b3d7bc20e1954a09ee5c3588 *K/log.txt
00e258fbec4f46219e028a45dfe326c8380ba189f3def87f37e23dff0e2f5394 *K/wa_S5-69_audit_owner_w1280_prod.png
f9e0c6840ea6c17cbc5aa69ad06876c32a49991861bed1c2988c893424f26f3c *K/wa_S5-69_audit_owner_w390_prod.png
082baa0685a48030dd73b884f0baf8251e9e02ca7badc4779c5686b267c0d70e *K/wa_S5-77_plan_dup_w1280_prod.png
5834433ca1b89f9c72f7a2eeff06eae859a1cab1963c8e6809d49eaa4a6586b5 *K/wa_S5-77_plan_dup_w390_prod.png
2094fb6c338647f7d3aa801c56bbf5a7201da1d9cff758d7156bba408d16ed2c *K/wa_S5-98_w1280_prod.png
d94558c009270145dff0d4e7946d1697f5e775aaa7657b7867131ed0c468bbb2 *K/wa_S5-98_w390_prod.png
f5f179b28a7cb7caa211a69b7ca9dcb85240cd50e30962f59f66b6178e608791 *Z/log.txt
74de4304eed02d2f14abe70e9037b7ae176fea123674e83ba94675ba38b1971d *fp43_after.txt
e2289f23e759c18d1bfa7d3f6f98fe38da2f6048b955ec7ba5a5483e7996f3ff *fp43_before.txt
```

- 台本 walk_add43_1210.mts（流した版）：fa13e40392c6f290ffdd45c9cbd5b6e90abf96397d5ff2c36de96055850bcd4a

## ◆2・◆3 は店長でできる（相談役 12/11 10:45 の決め 2）

- **結果の紙：** docs/tmp/plan_1203/G4_1211/owner_steps_check_1210.md（134656440d4625dfcc2577f4aba0f7c6336492789f12109a65685f909a78b9a7）。
- Agoora がオーナーで入るのは ◆1 だけにする。
- マニュアル用 CC は、この紙を元に、Agoora の手の紙（docs/manual/写しの頼み_Agooraの手_2026-12-10.md）に反映する。
  - ◆3b の道は紙と違い、キャストの画面から入る。
