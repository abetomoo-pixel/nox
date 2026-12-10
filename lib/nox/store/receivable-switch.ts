// ★0201b の前提・Agoora の確定（2026-11-11）: 店舗設定「売掛を使う」の書き手を set_store_receivable_policy の 1 本に。
//   OFF→disabled・ON→customer_only（お客様の売掛だけ＝キャストに負担させない）・すでに cast_liability_allowed の店は ON のまま列を変えない。
//   キャストに負担させる設定は、オーナーが別の欄で明示したときだけ（その欄の案はレーン 3 の読取＝docs/tmp/lane3_1112.md）。
//   0201b の前（MIG_0201B_APPLIED=false）は RPC が settings_json.ar_enabled（売掛の正本＝ar_policy_ok が読む）を書かない＝ar_enabled も set_store_profile で書く（2 つ）。
export type ReceivablePolicy = "disabled" | "customer_only" | "cast_liability_allowed";

/** スイッチの ON／OFF → 列の値（今の値が cast_liability_allowed で ON のままなら変えない） */
export function receivablePolicyOfSwitch(on: boolean, current: string | null | undefined): ReceivablePolicy {
  if (!on) return "disabled";
  return current === "cast_liability_allowed" ? "cast_liability_allowed" : "customer_only";
}

/** 書く手順（0201b の前後）＝RPC の呼び出しの並び */
export type ReceivableSwitchCall = { fn: string; args: Record<string, unknown>; okIfBadKey?: boolean };
/** 0201b の手貼りからフラグ便までの間＝2 つ目（set_store_profile の ar_enabled）は 'bad key' になる＝0201b が適用済み（1 つ目の RPC が ar_enabled も書いた）ので成功として扱う（okIfBadKey） */
export const receivableBadKeyIsOk = (call: ReceivableSwitchCall, message: string | null | undefined): boolean => !!call.okIfBadKey && /bad key/.test(message ?? "");
export function receivableSwitchCallsOf(on: boolean, current: string | null | undefined, after0201b: boolean): ReceivableSwitchCall[] {
  const policy = receivablePolicyOfSwitch(on, current);
  const calls: ReceivableSwitchCall[] = [{ fn: "set_store_receivable_policy", args: { p_policy: policy } }];
  if (!after0201b) calls.push({ fn: "set_store_profile", args: { p_patch: { ar_enabled: on } }, okIfBadKey: true });
  return calls;
}

// ★売掛の束（PLAN_AR_1208 Q1＝A・Q3＝B・Q5＝A・Q8＝A・Agoora 12/8「全部推奨で」・0298 の後）:
//   「売掛を使う」の ON の下に 2 段目「キャストの給与から天引きできる」（既定 OFF・ON にする時は確かめの窓）と「雇用のキャストは 1/4 まで」（既定 OFF＝裁定82 のまま）。
//   書き手は set_store_receivable_policy の 1 本（0298 で 3 引数＝p_cap_quarter。null＝変えない）。Q3 と Q8 は社労士の答えが出たら合わせて直す。
/** 2 つのスイッチ → 列の値（売掛 OFF なら disabled・ON でキャスト負担 ON なら cast_liability_allowed・そうでなければ customer_only） */
export function receivablePolicyOf2(arOn: boolean, castOn: boolean): ReceivablePolicy {
  if (!arOn) return "disabled";
  return castOn ? "cast_liability_allowed" : "customer_only";
}
/** 0298 の後の呼び出し（1 本）。capQuarter は UI から常に明示の値を渡す（規約 7） */
export function receivablePolicyCall0298Of(arOn: boolean, castOn: boolean, capQuarter: boolean): ReceivableSwitchCall {
  return { fn: "set_store_receivable_policy", args: { p_policy: receivablePolicyOf2(arOn, castOn), p_cap_quarter: capQuarter } };
}
/** 確かめの窓の字（キャストの給与から天引きできるを ON にする時） */
export const CAST_LIABILITY_CONFIRM_TEXT = "お客様の売掛を、本人の同意を得たうえで、キャストの給与から差し引けるようにします。給与から差し引くには労使協定と本人の同意が要ります。設定はオーナーだけが変えられます。";
/** Q8＝A：同意の書面の注記（確かめの窓と日報の「本人同意」の近く） */
export const CAST_LIABILITY_CONSENT_NOTE = "本人の同意は書面でもらい、店で保管してください（日報の「本人同意」の印は、書面をもらった後に付けます）。";
/** 確かめの窓の「理解して有効にする」の印の字 */
export const CAST_LIABILITY_ACK_LABEL = "理解して有効にする";
/** Q3＝B：雇用のキャストの上限の欄の字 */
export const AR_CAP_QUARTER_LABEL = "雇用のキャストは、源泉の後の額の 4 分の 1 までしか引かない";
export const AR_CAP_QUARTER_NOTE = "ON にすると、雇用のキャストの売掛の天引きは、その月の源泉の後の額の 4 分の 1 まで（残りは翌月へ繰り越します）。委託のキャストには効きません。";
/** Q5＝A：印の付いた売掛が残っている間は戻せない（'marked receivables remain'） */
export const MARKED_REMAIN_TEXT = "給与天引きの印が付いた未回収の売掛が残っています。日報の「売掛」タブで印を外してから、もう一度変えてください。";
