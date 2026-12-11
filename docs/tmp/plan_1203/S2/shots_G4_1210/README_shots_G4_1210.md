# 門 4 の後の本番の写し（段 Q・12/10 21:29〜21:31・開発の CC・相談役 21:25 の 2）

- **台本：** docs/tmp/plan_1203/S2/walk_g4_1210.mts（walk_g3_1210.mts の写し＋段 Q）。
  - 書かない段で、名簿の書込 0。
  - 本番のビルドは kIgnyk5ZUWtWRuBrUv5cc（push be0ba4b8 の後・21:24:20 に替わった）。
- **1 回目（21:26:49）は NG 1 で止まった。**
  - g4-9 の 768 で、一覧が窓（900）より高く、要素だけの撮りが NG になった＝台本の誤り。
  - 決まり d で、ページ全体の撮りに直して 1 回だけ流し直した。
- **2 回目（21:29:02〜21:31:15）：判定 50・NG 0・BLOCKED 0。** 2 店の設定の md5 は始めと同じ。
- **既定で止めた送り：** /casts を開いた時の payroll/preview と set_cast_guarantee（引数が全部 null）。本番には届いていない。
- **絵の下の帯の字：** 「walk_g3_1210 段 Q」と出る（帯の字は元の台本のまま）。台本は walk_g4_1210。

| # | 結果 | 絵 |
|---|---|---|
| g4-1 | 窓の上の 2 行（日次精算は選べない・前払の源泉）と ADVANCE_WITHHOLDING_NOTE が同じ字。1280・390 | wq_g4-1_*（2 枚） |
| g4-2 | 金額を入れた後に「源泉 ¥510・手取り ¥9,490」が出た。発行は押さない。関数の読みと 1 円まで同じ（下の表） | wq_g4-2_*（1 枚） |
| g4-3 | 「前払（仮払）」と MID_PAY_TIP_0291 の頭の字が出る。1280・390 | wq_g4-3_*（2 枚） |
| g4-4 | 空の曜日に「営業時間と同じ」の箱。保存の組は中央（±8px）。390 は表の横スクロールの中 | wq_g4-4_*（2 枚） |
| g4-5 | 撮らない：段 D（2 号店の初期設定）の時の画面＝段 D は流さない決まり | — |
| g4-6 | 待遇プランと料金の窓の両方に「延長指名を ON にした店だけで効きます（延長 1 回ごと）」 | wq_g4-6_*（2 枚） |
| g4-7 | 撮らない：門 4 の後ではない（3 節で数えない） | — |
| g4-8 | /help（よく検索される 5 語・はみ出し 0・「解決しないときは」のボタンの中心の差 0px・殻の幅 100%）・札「源泉徴収」で当たる記事 1 本以上・/help/1・/help/9999 が 404。390・768・1280 | wq_g4-8_*（12 枚） |
| g4-9 | 一覧（すべて）が 10 本ずつで、「さらに表示する」がある。390・768・1280 | wq_g4-9_*（3 枚） |
| g4-10 | ログインした形で /help が 200。**右上の印は「login」のまま**（help-shell.tsx:61 の差し込み口に、ログイン中の部品をまだ渡していない＝今の作りどおり・NG にしない） | wq_g4-10_*（1 枚） |
| g4-11 | 撮らない：運営の画面（/ops）は Agoora の手で撮る物。ホーム・会社の一覧・会社の詳細・問い合わせ・その他 × 390・1280 | — |

## g4-2 の照らしの表（画面の見込み と 関数の読み）

関数の読み：daily_pay_issue の前払の組み立て（0291:1303-1331）を読むだけの SELECT に写し、public.advance_withholding_step（stable）を呼んだ。

| キャスト | 金額 | 営業日 | 関数の組み立て | 関数の源泉 | 関数の手取り | 画面の源泉 | 画面の手取り | 照らし |
|---|---|---|---|---|---|---|---|---|
| 写し1209S キャストA | 10000 | 2026-12-10 | hostess・once・控除する期 2026-12・半月 0・窓の始め 2026-12-01・日数 1・前の累計 0／0・前からの日数 1 | 510 | 9490 | 510 | 9490 | 1 円まで同じ |

- 日数 1 は、入店日（joined_on）が渡す日と同じ日のため（関数の式のまま）。

## sha256（全桁）

```
d81fe810fc5b1f816f40b60b44f47fb054609f875c2fa67434ec88b04fc33d97 *wq_g4-10_help_index_owner_w1280_prod.png
d9fa661befdd2cf7f556f156b88105ffcf11d4b5574f254bc768742974b77427 *wq_g4-1_daily_pay_before_owner_w1280_prod.png
bc51468fba736ebfc91b97f872ec192cff6bea7189bd003c09921f32a4170e7f *wq_g4-1_daily_pay_before_owner_w390_prod.png
5c9532f4732ad14846548f90768b835c20147199e70fd907ceda5152b607e6f3 *wq_g4-2_daily_pay_after_input_owner_w1280_prod.png
aebf9f2c9926fe34e3c59e629f1e761ed91685ade921c933363a76bb7fb42f1f *wq_g4-3_mid_pay_tip_owner_w1280_prod.png
fb0055506014310a34efb1166c73a4d4cfba0891bfd92712c4a7f256289ddb81 *wq_g4-3_mid_pay_tip_owner_w390_prod.png
8bcecab3e57cb4b122b5e09e8de4bfacbe6f635acbb9ada9d57388282bd633cc *wq_g4-4_shift_hours_card_owner_w1280_prod.png
613257b2f2558dcfe8a9a788c5f71c6802ba1b8c88cf71e5dfaa3c92b365d1af *wq_g4-4_shift_hours_card_owner_w390_prod.png
4486c9a720c530de01ac2a78d4882a6362a6aeb9404fa52333fd717d2a07d285 *wq_g4-6_plan_ext_note_owner_w1280_prod.png
322f8b93a6f9522d09a29e46d6339283573cc006033652958542c31ba7f48b08 *wq_g4-6_pricing_ext_note_owner_w1280_prod.png
89a2055e13053c86c5d25aa1fd3742702e2cb9589e34db652557ac22c357ae6e *wq_g4-8_help_404_anon_w1280_prod.png
de8e660d18feb27472355ced8d70321a10e7747ebad614cc4ffdcaef40def274 *wq_g4-8_help_404_anon_w390_prod.png
05410e8cb3165e473946cd3f84bb6fe44382030ecf32d7bc12c53bd08f4053c1 *wq_g4-8_help_404_anon_w768_prod.png
3f5987cd0a71114e37560978d68f1e36b755b6102cd55f2673b69a07c8a71b79 *wq_g4-8_help_article1_anon_w1280_prod.png
b7e15f77c6ca89bea3b4b927ecfdeb627e66f1d211bdb328e86847d753b8e7d3 *wq_g4-8_help_article1_anon_w390_prod.png
47407fb73c8def5bbfc4226fb0dcf6d0705e2d25473e556b663bd669660216d1 *wq_g4-8_help_article1_anon_w768_prod.png
ab6322f35bfb6abb266ea11ef8ebd5b9046ce50def0834819bee041bf35a3060 *wq_g4-8_help_index_anon_w1280_prod.png
004843881ca4f12002eb485945a064d37d4729a98a68ef6d262018319afe02b4 *wq_g4-8_help_index_anon_w390_prod.png
1de553461c3c33bf1528b45c31a487cd11f4259a467842eae02cc2a29c5284d8 *wq_g4-8_help_index_anon_w768_prod.png
707a384e90389e854e652cd596edd5b26cfe8b2d8b7f928e8ac810bfdf816ed6 *wq_g4-8_help_search_gensen_anon_w1280_prod.png
9b3837b6811477643fbaf930eba5587617aa7d6f9e0ace0532edaf350f2b3de0 *wq_g4-8_help_search_gensen_anon_w390_prod.png
236d89e42df70eb2c98e1705f50d0c41a3444ab05377edd94b554b46f9c8615f *wq_g4-8_help_search_gensen_anon_w768_prod.png
f9cc29302b20acbe50e363edfea46a0e0d271aa81ad52ffe81039cea1e6cf65d *wq_g4-9_help_list_anon_w1280_prod.png
b8e05a4df72cfdb5c7a53416923e53821b9c96c4547478a4cf2f84b7b4c8388b *wq_g4-9_help_list_anon_w390_prod.png
af5c1410d33009c5cce9540200781cd9421fa169163f7be0dcc99acefa97da4d *wq_g4-9_help_list_anon_w768_prod.png
592542f662b077cd371df48bbce6f09b1c6dfc94fe98c46534130de245daf44d *log.txt
cf6d6954e31fd2bfa7a9829d9f10f0b33dd281bc91a53a4e2281e2f4a60b36a8 *seen.json
```

- 台本 walk_g4_1210.mts：a5410005e832358d3ac8c4fb2b85f7f32d527bd6419a443fa8cc142e50fe9875
