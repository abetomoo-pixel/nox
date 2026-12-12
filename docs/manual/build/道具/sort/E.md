| 17-01 | ウ（見本 18 と重複） | できる | lib/nox/shift/tabs.ts:19-27「期間を作る」…「公開シフト」・ボタン「キャストに公開する」 | シフトの組み方が分からない | 1 |
| 17-02 | ア | できる | tabs.ts:12-15「今日／シフト作成／確定シフト」・shift-board.tsx:2241 | 今日のシフトと決まったシフトを見たい | 1 |
| 17-03 | イ | できる | shift-board.tsx:1710「申請時間｜確定時間｜出勤記録｜状態」・:1642 | 希望の時間・決めた時間・実際の出勤を見比べたい | 1 |
| 17-04 | ア | できる | shift-board.tsx:2033-2039「審査中」「採用・確認待ち」・:1616「承認待ち」 | 返事を待っているシフト希望を見たい | 1 |
| 17-05 | ア | できる | shift-board.tsx:1914「必要人数（曜日・時間帯別）」・:73 | 曜日と時間帯ごとに要る人数を決めたい | 1 |
| 17-06 | ア | できる | shift-board.tsx:120「充足／やや不足／不足」・:1133「不足 N 日」 | 人が足りない日と時間を見つけたい | 1 |
| 17-07 | ア | できる | shift-board.tsx:1652「＋ 当日追加配置」・:355 | 予定に無い子が今日急に出勤した | 1 |
| 17-08 | ア | できる | master/mine-settings-panel.tsx:108（方式 3 つ）・casts-board.tsx:1385（キャストごとの上書き）・app/mine/wishes/wish-form.tsx:265 | 休みの希望だけ集めたい | 1 |
| 17-09 | ア | できる | shift-board.tsx:2191「送り返す」・:2251「作成中に戻す」・app/mine/wishes/wish-form.tsx:8 | 締切を過ぎた・出し直したい・公開後に変えたい | 2 |
| 17-10 | イ | できない | shift-board.tsx:60（自動配置の画面は撤去）・shift/page.tsx:38 | 前の週のシフトを写したい・自動で組みたい | 3 |
| 18-01 | ア | できる | layout.tsx:173・staff/staff-work-panel.tsx:302「＋ 日を追加・修正」・payroll/attendance-board.tsx:5 | キャストとスタッフの勤怠を見たい | 1 |
| 18-02 | イ | できる | shift-board.tsx:1681-1689「出勤予定／出勤済み／遅刻／未着／欠勤」・:1796「休憩中」 | まだ来ていない子・遅れている子を見たい | 1 |
| 18-03 | ア | できる | app/kiosk/page.tsx:359（名前を押して PIN）・casts-board.tsx:1651「キオスク PIN を設定」 | 店の端末で出勤・退勤を押したい | 1 |
| 18-04 | ア | できる | master/punch-rules-panel.tsx:47（シフトの無い人の打刻）・shift-board.tsx:1642「＋ 当日追加配置」 | シフトに入っていない子が出勤した | 1 |
| 18-05 | イ | できる | master/store-profile/page.tsx:79「勤務時間の計算基準」・store-profile-panel.tsx:34 | 給与の勤務時間をどこから数えるか | 2 |
| 18-06 | ア | 一部 | app/mine/punch-actions.tsx:137-141「出勤」「退勤」・staff-work-panel.tsx:365「打刻は店の端末（キオスク）から」・lib/nox/shift/punch-mode.ts:2 | 自分のスマホで出勤・退勤を押させたい | 1 |
| 18-07 | ア | できる | app/mine/punch-correction-form.tsx:62「修正を申請」・shift-board.tsx:1665・attendance-board.tsx:136「＋ 日を追加」 | 打刻を忘れた子がいる・打刻を直したい | 1 |
| 18-08 | イ | 一部 | lib/nox/pay.ts:893（罰金の自動計算は撤去）・shift-board.tsx:913（委託だけ） | 遅刻・当日欠勤を給与に入れたい | 2 |
| 18-09 | イ | 一部 | lib/nox/punch/day-window.ts:46-48・lib/nox/punch/break-form.ts:3「休憩の時間は勤務の時間から引きます」 | 休憩と日付をまたぐ勤務の数え方 | 2 |
| 18-10 | ア | できる | staff-work-panel.tsx:311「この月を確定」・:310「確定を解除」 | スタッフの勤怠を直して月を締めたい | 2 |
| 19-01 | ア | できる | nav.ts:57「LINE 連携」・master/line-config-panel.tsx:126 | 店の LINE をつなぎたい | 1 |
| 19-02 | ウ（19-01 と重複） | できる | line-config-panel.tsx:141 | LINE ログインの ID を入れたい | 1 |
| 19-03 | ウ（19-01 と重複） | できる | line-config-panel.tsx:151「（設定済み）／（未設定）」 | Messaging API の鍵を入れたい | 1 |
| 19-04 | ウ（19-01 と重複） | できる | line-config-panel.tsx:132-134「詳しい設定（LINE Developers に貼る URL）」 | LINE Developers に貼る URL を知りたい | 1 |
| 19-05 | イ | できる | line-config-panel.tsx:146「公式アカウントの ID（任意）」・:142 | 公式アカウント ID と destination は何のためか | 3 |
| 19-06 | イ | 一部 | line-config-panel.tsx:161-163「リッチメニュー：…」 | LINE の下のメニューを出したい | 3 |
| 19-07 | ア | できる | lib/nox/line/notify-kinds.ts:7-13・line-config-panel.tsx:184「通知の種類を保存」 | LINE で送る通知を選びたい | 2 |
| 19-08 | イ | できる | line-config-panel.tsx:189「月の送信上限（表示のための設定）」・:201「今月の送信数」 | LINE の送った数と上限を見たい | 2 |
| 19-09 | ア | 一部 | casts-board.tsx:1630-1635「紐付けを解除」・staff-board.tsx:263 | キャストやスタッフの LINE をつなぐ・外す | 1 |
| 19-10 | ア | 一部 | line-config-panel.tsx:136「ログイン可／通知可」・:204・casts-board.tsx:117 | LINE の通知が届かない | 2 |
| 22-01 | ア | できる | nav.ts:57-58「キオスク端末」・kiosk-device-panel.tsx:362「アカウントを発行」 | 店の端末を用意したい | 1 |
| 22-02 | イ | できる | lib/nox/kiosk/device-errors.ts:10・15（5 台＝束 N1）・kiosk-device-panel.tsx:340 | 店の端末は何台まで使えるか | 3 |
| 22-03 | ア | できる | kiosk-device-panel.tsx:332「認証情報は発行時に一度だけ表示されます」・:306「認証情報を再発行」 | 端末の ID とパスワードを無くした | 1 |
| 22-04 | イ | できる | kiosk-device-panel.tsx:284「全タイル（打刻・レジ・シフト・在庫・日報）」・layout.tsx:194 | 店の端末でできること | 1 |
| 22-05 | イ | できる | master/kiosk-pin-panel.tsx:199 | キャストの PIN とスタッフの PIN の違い | 1 |
| 22-06 | ア | できる | kiosk-pin-panel.tsx:204「担当者／役割／PIN／失敗／操作」・「未設定」 | PIN を入れていない人を探したい | 1 |
| 22-07 | イ | できる | kiosk-device-panel.tsx:230「最終アクセス」「状態」・:299-302 | 店の端末が動いているか見たい | 3 |
| 22-08 | ウ（見本 26 と重複） | できる | kiosk-pin-panel.tsx:171-179 | PIN を忘れた・ロックされた | 1 |
| 22-09 | ア | できる | kiosk-device-panel.tsx:307「無効化」・:312「再発行して有効化」・:313「削除」 | 店の端末を無くした・買い替えた | 2 |
| 22-10 | イ | できる | components/nox/kiosk-person-guard.tsx:3・:41「ロック（端末へ戻る）」・store-profile-panel.tsx:147 | 店の端末で人を替えたい・自動で戻したい | 2 |

NG:
- 17-10 できない：前の週を写す口が無い。自動配置の画面は外されている。他の店のシフトとの重なりも見ない（shift-board.tsx:60・shift/page.tsx:38）
- 18-06 一部：スタッフは自分のスマホで打刻できない（staff-work-panel.tsx:365）。キャストのスマホ打刻は、店の打刻の方法で本人のスマホを許した店だけ（lib/nox/shift/punch-mode.ts:2）
- 18-08 一部：遅刻・当日欠勤は給与に自動で入らない。罰金の自動計算は撤去（pay.ts:893）。減らすときは委託のキャストに店が個別に入れる（shift-board.tsx:913）
- 18-09 一部：中抜けの打刻は無く休憩で代える。勤務時間を確定シフトで数える店と打刻しない店では休憩は効かない（day-window.ts:46）。店の画面で休憩を直せるのはキャストの分だけ（components/nox/break-edit.tsx:22）
- 19-06 一部：リッチメニューは登録・作り直し・外すだけ。ボタンの中身は変えられない（line-config-panel.tsx:163）
- 19-09 一部：本人が自分で LINE を外す・つなぎ直す画面は無い。外せるのは店で、キャストの分だけ（casts-board.tsx:1635）。スタッフの画面には外すボタンが無い
- 19-10 一部：誰に何を送ったか・どれが失敗したかを見る画面が無い（つながりの状態・ブロック中の印・上限の表示だけ）

休憩（MIG_0214 true）:
- 店の端末：出勤中は「休憩・退勤」、休憩中は「休憩終了」だけ（app/kiosk/page.tsx:138-155・359）。キャストもスタッフも。
- 本人のスマホ：キャストだけ。休憩中は退勤できない（app/mine/punch-actions.tsx:46-53・131-136）。
- 店長の修正：給与の勤怠表の日の修正で休憩を直せる。終了の時刻が必須。キャストだけ（attendance-board.tsx:255・components/nox/break-edit.tsx:22）。シフトの今日の表に「休憩中」（shift-board.tsx:1796）。
- 給与：打刻の時間で数える店だけ休憩を引く（day-window.ts:46・break-form.ts:4）。休憩を閉じ忘れた日は「休憩開始〜退勤」を休憩とみなし、給与と勤怠の要対応に 1 行（payroll-board.tsx:876・staff-work-panel.tsx:230）。
- 店の設定：店舗設定 › シフトと打刻 の「休憩の打刻」使う／使わない。既定は OFF・変えられるのはオーナーだけ（store-profile/page.tsx:99・master/break-punch-panel.tsx:3）。
