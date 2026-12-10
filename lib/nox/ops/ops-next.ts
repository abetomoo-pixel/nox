// ★裁定559 の小さい直し（相談役 11/29 17:05・19:30 の 3）: 運営あてメールのリンクを、ログインしていない端末で押した時に、ログインと 6 桁の後で元のページへ戻す。
//   戻り先は自分のサイトの中の 5 種類のページだけ（相談の一覧・相談の 1 件・窓口の一覧・窓口の 1 件・会社の 1 件）。通らなければ null＝今までどおり運営の最初の画面（/ops）。
//   ★運営の画面の作り直し（相談役 12/10 16:05 の決め 5・下書き 版 2）: 会社の一覧（/ops/orgs）とその他（/ops/more）を足して 7 種類。
//   DB を知らない純関数（画面の欄＝client からも読む）。先例＝店の側の safeNextOf（lib/nox/support/grant-entry.ts・起票152）。
//   ★送り先に使う字は、必ず opsNextOf を通った物だけ（関所・ログインの page と欄・6 桁の page と欄の全部で通す＝URL の字をそのまま送り先に使う所を作らない）。

/** 戻り先の長さの上限（字） */
export const OPS_NEXT_MAX = 200;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/** 通す形＝この 7 種類の全文一致だけ（頭から尻まで・使える字は英小文字と数字と - と / だけ＝? # : \ . % 空白 改行は形の上で入らない） */
const OPS_NEXT_RE = new RegExp(`^/ops/(?:leads(?:/${UUID})?|inquiries(?:/${UUID})?|orgs(?:/${UUID})?|more)$`);

/** ログインと 6 桁の後に戻る先（?next=）。7 種類のページだけを通す。外の URL・// ・\ ・: ・? ・# ・.. ・ログインと 6 桁の画面・ほかの運営の画面・201 字以上・空・文字列でない物（配列など）は null */
export function opsNextOf(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > OPS_NEXT_MAX) return null;
  if (!OPS_NEXT_RE.test(raw)) return null;
  return raw;
}

/** ログインの画面のパス（関所が送る先）。next が通らなければ今までどおり（/ops/login・/ops/login?again=1） */
export function opsLoginPathOf(a: { again?: boolean; next?: unknown } = {}): string {
  const next = opsNextOf(a.next);
  const q = [a.again === true ? "again=1" : null, next ? `next=${encodeURIComponent(next)}` : null].filter((x): x is string => x !== null);
  return q.length ? `/ops/login?${q.join("&")}` : "/ops/login";
}

/** 6 桁の画面のパス（関所とログインの欄が送る先）。next が通らなければ今までどおり（/ops/mfa） */
export function opsMfaPathOf(rawNext?: unknown): string {
  const next = opsNextOf(rawNext);
  return next ? `/ops/mfa?next=${encodeURIComponent(next)}` : "/ops/mfa";
}

/** 6 桁が済んだ後の行き先。next が通らなければ今までどおり運営の最初の画面（/ops） */
export function opsLandOf(rawNext?: unknown): string {
  return opsNextOf(rawNext) ?? "/ops";
}
