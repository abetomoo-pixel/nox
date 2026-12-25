// ★設定の入口の便（相談役 12/25 15:30・15:50・15:55・紙 S2/設定の入口の便_前後案_1225.md の 2）: 設定の入口の 7 組・51 行の正本。
//   先は今の画面だけ（新しい道は作らない）。?at= は場所の印（components/nox/at-mark.tsx・set-at.tsx）。
//   mark＝店長の時の扱い: edit＝全部直せる／mix＝経営者だけの項目あり／view＝見るだけ／owner＝経営者だけ（店長は押せない・値も渡さない）／doc＝文書。
//   shared＝会社に 1 つの物（「全店共通」）。words＝別の言い方（検索）。中の項目の名前は entry-words.ts。
//   パンくずと中のタブの正本は今のまま nav.ts の MASTER_NAV（この表は入口の頁だけが使う）。
export type EntryMark = "edit" | "mix" | "view" | "owner" | "doc";
export type EntryLink = { label: string; href: string; /** 経営者だけのカードへ行く＝店長には近道を出さない */ owner?: true };
export type MasterEntry = { key: string; label: string; href: string; /** 店長の着く所（経営者だけのカードへ行く行だけ・同じ画面の店長に見えるカード） */ mgr?: string; mark: EntryMark; shared?: true; words: string; more?: readonly EntryLink[] };
export type MasterEntryGroup = { key: string; label: string; entries: readonly MasterEntry[] };

export const MASTER_ENTRY_GROUPS: readonly MasterEntryGroup[] = [
  { key: "store", label: "店舗・営業", entries: [
    { key: "store", label: "店舗情報", href: "/master/store-profile?tab=info", mark: "mix", words: "住所 電話 店名" },
    { key: "hours", label: "営業時間・定休日", href: "/master/business-hours?at=hours", mark: "mix", words: "休業日 臨時営業 切替時刻" },
    { key: "seats", label: "席・卓", href: "/master/seats", mark: "mix", words: "テーブル VIP カウンター", more: [{ label: "VIP・カウンターを使うか", href: "/master/store-profile?tab=register&at=opsReg", owner: true }] },
    { key: "kiosk", label: "店の端末", href: "/master/system#devices", mark: "mix", words: "タブレット キオスク" },
    { key: "printer", label: "レシート・プリンタ", href: "/master/system#receipts", mark: "mix", words: "但し書き 印刷" },
    { key: "flags", label: "機能の公開", href: "/master/store-profile?tab=shift&at=feature-flags", mark: "owner", words: "スタッフシフト 締め解除" },
    { key: "setup", label: "初期設定", href: "/setup", mark: "owner", words: "やり直し コピー" },
  ] },
  { key: "price", label: "商品・料金", entries: [
    { key: "products", label: "商品管理", href: "/master/products", mark: "edit", words: "商品カテゴリ 原価 複製" },
    { key: "set-fee", label: "セット・延長料金", href: "/master/pricing?tab=checkout&at=price-base", mark: "edit", words: "時間制 基本料金" },
    { key: "shimei-fee", label: "指名料・同伴料", href: "/master/pricing?tab=master&at=shimei", mark: "mix", words: "ランク 延長指名" },
    { key: "rules", label: "料金適用ルール", href: "/master/pricing?tab=rules&at=bands", mark: "edit", words: "時間帯 初回料金 延長パターン 料金プレビュー" },
    { key: "tax", label: "税・サービス料", href: "/master/pricing?tab=checkout&at=tax", mark: "mix", words: "消費税 内税 TAX" },
    { key: "invoice", label: "税と請求", href: "/master/pricing?tab=checkout&at=tax", mark: "mix", words: "インボイス 登録番号 免税事業者", more: [{ label: "インボイス登録日", href: "/master/store-profile?tab=tax&at=opsTax", owner: true }] },
  ] },
  { key: "register", label: "レジ・会計", entries: [
    { key: "payment", label: "支払い方法・売掛", href: "/master/store-profile?tab=register&at=opsReg", mark: "owner", words: "クレジット クレカ QR 電子マネー ツケ 釣銭", more: [{ label: "売掛", href: "/master/store-profile?tab=tax&at=ar" }] },
    { key: "card", label: "カード手数料", href: "/master/pricing?tab=checkout&at=card", mark: "mix", words: "決済手数料", more: [{ label: "お客様の負担", href: "/master/store-profile?tab=register&at=regprof", owner: true }] },
    { key: "round", label: "会計の丸め", href: "/master/pricing?tab=checkout&at=round", mark: "edit", words: "端数 精算" },
    { key: "cast-register", label: "キャストの会計許可", href: "/master/cast-comp/register?at=level", mark: "mix", words: "キャスト会計の許可 締めを許可" },
    { key: "staff-discount", label: "スタッフの割引・手数料カット", href: "/master/cast-comp/register?at=staff-discount", mark: "view", words: "値引き" },
    { key: "cash-discount", label: "現金割引", href: "/master/store-profile?tab=register&at=regprof", mark: "owner", words: "値引き" },
  ] },
  { key: "shift", label: "シフト・打刻", entries: [
    { key: "shift-deadline", label: "シフトの時間・締切", href: "/master/business-hours?at=staff-shift", mark: "edit", words: "早番 遅番 スタッフシフト" },
    { key: "wish", label: "キャストの希望", href: "/master/store-profile?tab=mine&at=wish", mark: "mix", words: "休み希望 自動確定", more: [{ label: "送り返しの自動確定", href: "/master/store-profile?tab=shift&at=auto-confirm" }] },
    { key: "punch", label: "打刻方法・位置情報", href: "/master/store-profile?tab=shift&at=punch", mgr: "/master/store-profile?tab=shift&at=punch-rules", mark: "mix", words: "位置 Wi-Fi GPS 休憩 店長の打刻 タイムカード", more: [{ label: "位置と Wi-Fi", href: "/master/store-profile?tab=shift&at=punch-rules" }] },
    { key: "grace", label: "遅刻・早退・残留", href: "/master/store-profile?tab=shift&at=grace", mark: "view", words: "猶予" },
    { key: "punch-round", label: "勤務時間の丸め", href: "/master/store-profile?tab=shift&at=punch-round", mark: "view", words: "切り上げ 切り捨て" },
    { key: "shift-hours", label: "シフトを組める時間", href: "/master/business-hours?at=shift-hours", mark: "edit", words: "出勤の時刻 ランク", more: [{ label: "ランクの出勤の時刻", href: "/master/pricing?tab=master&at=rank-shift" }] },
  ] },
  { key: "pay", label: "給与・報酬", entries: [
    { key: "plan", label: "待遇プラン", href: "/master/cast-comp/plan?tab=base", mark: "view", words: "時給 最低保証 プラン 複製 無効化 給料" },
    { key: "backs", label: "歩合・バック", href: "/master/cast-comp/plan?tab=backs", mark: "mix", words: "ドリンクバック 本指名バック 達成ボーナス 給料" },
    { key: "slides", label: "時給スライド", href: "/master/cast-comp/plan?tab=slides", mark: "view", words: "ポイント 報酬率 給料" },
    { key: "norma", label: "ノルマ・目標", href: "/master/cast-comp/plan?tab=quota", mark: "view", words: "目標 給料" },
    { key: "okuri", label: "送り・距離区分", href: "/master/cast-comp/deduction?at=okuri", mark: "view", words: "タクシー 送迎", more: [{ label: "基本額", href: "/master/store-profile?tab=pay&at=payprof", owner: true }] },
    { key: "payday", label: "給与の締め・支払い", href: "/master/store-profile?tab=pay&at=opsPay", mgr: "/master/store-profile?tab=pay&at=timeBasis", mark: "mix", words: "給料日 月2回 勤務時間の計算基準 途中払い", more: [{ label: "精算方式・回数", href: "/master/store-profile?tab=pay&at=payprof", owner: true }, { label: "計算基準", href: "/master/store-profile?tab=pay&at=timeBasis" }] },
    { key: "referrers", label: "紹介者・紹介料", href: "/master/referrers", mark: "edit", words: "スカウト" },
    { key: "shimei-scope", label: "指名の集計（店共通）", href: "/master/cast-comp/norma?at=shimei-scope", mark: "view", words: "指名のカウント ノルマ 減額" },
    { key: "custom-backs", label: "自由設計のバック（店共通）", href: "/master/cast-comp/plan?tab=backs&at=custom-backs", mark: "edit", words: "自由バック" },
    { key: "assign", label: "キャスト別の割り当て", href: "/master/cast-comp/plan?tab=assign", mark: "edit", words: "キャスト割当 上書き 一括変更" },
    { key: "trial", label: "体験入店の条件", href: "/master/store-profile?tab=pay&at=trial", mark: "view", words: "体入" },
    { key: "systems", label: "使う制度（報酬制度）", href: "/master/store-profile?tab=pay&at=systems", mark: "view", words: "報酬の軸 スライド" },
    { key: "presets", label: "精算調整のひな形（委託）", href: "/master/store-profile?tab=pay&at=settlement-presets", mark: "view", words: "遅刻 当欠" },
    { key: "wage-cut", label: "懲戒減給（雇用）", href: "/master/store-profile?tab=pay&at=wage-cut", mark: "view", words: "減給" },
    { key: "deductions", label: "控除ルール", href: "/master/cast-comp/deduction?at=rules", mark: "edit", words: "罰金 天引き" },
    { key: "cast-norms", label: "キャスト別のノルマ", href: "/master/cast-comp/norma?at=cast-norms", mark: "edit", words: "個別目標 一括変更" },
  ] },
  { key: "system", label: "権限・連携・情報管理", entries: [
    { key: "mine", label: "キャスト画面", href: "/master/store-profile?tab=mine&at=mine", mark: "edit", words: "マイページ 給与明細 ランキング ドリンク申告" },
    { key: "pin", label: "端末のPIN", href: "/master/system#pins", mark: "mix", words: "ぴん 暗証番号 ピン 操作担当PIN ロック" },
    { key: "line", label: "LINE連携・通知", href: "/master/store-profile?tab=line", mark: "mix", words: "ライン 公式アカウント リッチメニュー" },
    { key: "data", label: "データ管理", href: "/master/store-profile?tab=data&at=data", mark: "owner", words: "個人情報 保持年数 監査 CSV", more: [{ label: "操作の記録の出力", href: "/audit" }] },
    { key: "secrets", label: "機密情報", href: "/master/system#secrets", mark: "mix", words: "本名 住所 振込先 マイナンバー" },
    { key: "staff", label: "スタッフと役割", href: "/staff", mark: "mix", words: "権限 店長 異動 スタッフ管理" },
  ] },
  { key: "contract", label: "ご契約・サポート", entries: [
    { key: "billing", label: "ご契約と請求", href: "/billing", mark: "owner", shared: true, words: "店舗追加 請求書 年払い 月払い プラン" },
    { key: "legal", label: "規約とポリシー", href: "", mark: "doc", shared: true, words: "利用規約 プライバシーポリシー 特商法", more: [{ label: "利用規約", href: "/terms" }, { label: "プライバシーポリシー", href: "/privacy" }, { label: "特定商取引法に基づく表示", href: "/legal/tokushoho" }] },
    { key: "inquiry", label: "使い方・お問い合わせ", href: "/master/inquiry", mark: "mix", shared: true, words: "ヘルプ 運営への問い合わせ 要望", more: [{ label: "使い方", href: "/help" }] },
    { key: "support", label: "サポート許可", href: "/master/system?tab=support", mark: "owner", shared: true, words: "運営" },
  ] },
];
export const MASTER_ENTRIES: readonly MasterEntry[] = MASTER_ENTRY_GROUPS.flatMap((g) => g.entries);

/** 札（店長の画面だけ役の札を付ける・「全店共通」はどの役にも＝相談役 12/25 15:50 の決め 1） */
export function entryTagsOf(e: MasterEntry, role: "owner" | "manager"): string[] {
  const out: string[] = e.shared ? ["全店共通"] : [];
  if (role !== "manager") return out;
  if (e.mark === "mix") out.push("経営者だけの項目あり");
  if (e.mark === "view") out.push("見るだけ");
  if (e.mark === "owner") out.push("経営者だけ");
  return out;
}
/** 行の先 */
export const entryHrefOf = (e: MasterEntry, role: "owner" | "manager"): string => (role === "manager" && e.mgr ? e.mgr : e.href);
/** 行の下の近道（押せない行は無し・経営者だけのカードへ行く物は店長に出さない） */
export const entryMoreOf = (e: MasterEntry, role: "owner" | "manager"): readonly EntryLink[] => (entryOpenOf(e, role) ? (e.more ?? []).filter((m) => role === "owner" || !m.owner) : []);
/** 押せるか（店長は「経営者だけ」の 7 行を押せない＝同 決め 2） */
export const entryOpenOf = (e: MasterEntry, role: "owner" | "manager"): boolean => role === "owner" || e.mark !== "owner";
/** 別のタブで開く先（文書とヘルプ） */
export const entryNewTabOf = (href: string): boolean => ["/terms", "/privacy", "/legal/tokushoho", "/help"].includes(href);
/** 出す行＝デモの会社では「ご契約と請求」「サポート許可」を出さない・問い合わせは今の条件（inquiryCardShownOf）のまま */
export function entryShownOf(e: MasterEntry, a: { isDemo: boolean; supportOn: boolean; inquiryOn: boolean }): boolean {
  if (e.key === "billing") return !a.isDemo;
  if (e.key === "support") return !a.isDemo && a.supportOn;
  if (e.key === "inquiry") return a.inquiryOn;
  return true;
}
/** 初期設定の先＝今見ている店（済んだ店は完了の画面） */
export const setupEntryHrefOf = (storeId: string, done: boolean): string => (storeId ? `/setup?store=${storeId}${done ? "&step=10" : ""}` : "/setup");
