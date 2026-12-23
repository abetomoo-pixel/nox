// ★0172（裁定351・便 P172・2026-10-16）: 店舗向け利用規約（雛形 v0.9）の版と同意ゲートの純関数。
//   正本の本文＝docs/legal/terms_store_v0.9.md（/terms が build 時に読む＝force-static・/lp の public/lp 読取と同じ土台）。
//   同意＝terms_acceptances（org 単位・owner・冪等）＝RPC terms_accept(p_version)／判定＝terms_accepted_version_ok(p_version)（デモ org は常に true）。
//   ゲートの置き場＝(manage)/layout の org 読取直後（裁定351 案のとおり）＝本番 org（is_demo=false）で未同意なら /terms/accept へ。
//   DB 不触・env 不要＝suite p172 が pin。

/** 現行の規約版（terms_acceptances.terms_version に入る値）。版を上げる＝再同意（第16条 2 項） */
// ★裁定586（2026-12-07）: 利用規約 v1.0 を積む＝版 1.0（デモでない会社のオーナーに 1 回だけ再同意・'0.9' の同意の行は消さない）
// ★規約の便（相談役 12/23）: 版 1.1＝第6条 1 項・第12条（報酬・給与の計算と控除）・第13条（ヘルプの AI）。デモでない会社のオーナーに 1 回だけ再同意・'1.0' の同意の行は消さない
export const TERMS_VERSION = "1.1";
/** ★353 版 2（相談役 12/9 午前・Agoora の決め）: 効力発生日＝公開した日（"YYYY-MM-DD"）。日付を入れるのはこの 1 行だけ。
 *  空（公開の日が未定）の間は札を入れない＝下の TERMS_VERSION_LABEL は今の字のまま。入れると /terms の札が「1.0（効力発生日：YYYY 年 M 月 D 日）」になる。
 *  日付を入れても公開にはならない（公開の段取りは前の決めのまま＝全文に Agoora の「よい」→ 公開 → 弁護士の確認）。 */
export const TERMS_EFFECTIVE_DATE: string = "2026-12-24"; // ★1.1（相談役 12/23 夜・Agoora の「よい」は 12/24 朝）。1.0 は 2026-12-09 だった
/** 日付が空の間の札（今の字のまま） */
export const TERMS_VERSION_LABEL_UNDATED = "v0.9（雛形・弁護士確認前）";
/** "YYYY-MM-DD" → "YYYY 年 M 月 D 日"（月と日の頭の 0 は外す）。空・形が違う・無い日（2 月 30 日など）は null */
export function termsEffectiveDateTextOf(iso: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y} 年 ${mo} 月 ${d} 日`;
}
/** 札の字＝呼び方は TERMS_VERSION（"1.0"・v を付けない）・語は本文の「効力発生日」。日付が null の間は今の字のまま。/terms は前に「版: 」を付けて出す＝札の字に「版」は入れない */
export function termsVersionLabelOf(version: string, effectiveDate: string): string {
  const d = termsEffectiveDateTextOf(effectiveDate);
  return d ? `${version}（効力発生日：${d}）` : TERMS_VERSION_LABEL_UNDATED;
}
/** 画面（/terms の本文の上・ページの題）に出す版表示 */
export const TERMS_VERSION_LABEL = termsVersionLabelOf(TERMS_VERSION, TERMS_EFFECTIVE_DATE);
/** 同意の画面（/terms/accept）に出す版表示＝版だけ（★2026-11-21 相談役 18:40 の 2a：「雛形・弁護士確認前」は同意の画面から外す・規約の本文（/terms）の印は残す） */
export const TERMS_ACCEPT_LABEL = `v${TERMS_VERSION}`;
export const TERMS_PATH = "/terms";
export const TERMS_ACCEPT_PATH = "/terms/accept";

/** ★案ア（相談役 12/3 17:19 の決め・12/9 の束で積む）: 再同意の柵で /terms/accept へ回すのはオーナー（管理者＝auth_role 'owner'・admin も 'owner'）だけ。
 *  店長・スタッフ・キャスト・キオスクの本人セッション（cookie nox_kiosk_person）は通す＝オーナーの同意まで登録・打刻・レジを止めない。デモの会社は下の termsGateRedirectOf が今のまま通す。 */
export function termsGateAppliesOf(role: string | null | undefined, kioskPersonSession: boolean): boolean {
  return role === "owner" && !kioskPersonSession;
}

// ★2026-12-02（Agoora 17:09「利用規約のページを公開した状態で、弁護士の確認を入れる」）:
//   /terms に出す本文＝台帳の正（裁定520 の値を入れた v1.0 の案・sha256 d5b17928…＝台帳 6159・★裁定586 で第3条 2 項を決めの字にした後の md は sha256 d3c30916a82c93072617ce4e3fab1111619e1f066a592bd80c23c1f424f18463）。md はほかの字を変えない。
//   【弁護士確認】の印・下書きの注・社内の印は規約の字ではない＝出す側（ここ）で外す。外す字は下の表に全部書く（足さない・言い換えない）。
//   /terms/v1-draft（弁護士が見る案）は印つきのまま。★裁定586（2026-12-07）: 版は 1.0（上の TERMS_VERSION）・第3条 2 項は Agoora の決めの字（docs/tmp/terms_1202/v1.0/）。
// ★12/23: 1.1 の本文は docs/legal/terms_store_v1.1.md（1.0 の md は記録として残す）
export const TERMS_SOURCE = "docs/legal/terms_store_v1.1.md";
/** 公開のページで外す字（md の字そのまま・順に外す）。count＝外す回数（見つかった数が違えば missing に入る＝検査が赤） */
export const TERMS_PUBLIC_CUTS: readonly { label: string; find: string; count: number }[] = [
  { label: "題の括弧（版・雛形・起草日＝下書きの注）", find: "（v0.9・雛形・2026-10-14 起草）", count: 1 },
  { label: "前文の段（雛形の注・【弁護士確認】・L6／L7・裁定351 案）", find: "本書は弁護士回答 L6（2026-08-28／09-24／10-14）の「ローンチ前の店舗向け規約に最低限入れる見出し」を骨子にした**雛形**です。各条は【弁護士確認】を外すまで公開しません（デモ規約＝L7 とは別・本番 org の開通ゲートで同意を取る＝裁定351 案）。\n", count: 1 },
  { label: "1.0 からある 16 の条の見出しの【弁護士確認】", find: "【弁護士確認】", count: 16 },
  { label: "第1条 3 項の社内の印", find: "（裁定87・293-6 の責任分割）", count: 1 },
  { label: "第3条 1 項の社内の印（docs のパス）", find: "（課金ゲート＝docs/NOX_課金ゲート対象_v1.md の機能群）", count: 1 },
  { label: "第4条 3 項の印（要否は弁護士確認）", find: "（要否は弁護士確認）", count: 1 },
  { label: "第14条 3 項の社内の印", find: "（L6 回答）", count: 1 },
  { label: "第16条 2 項の社内の印（列の名前）", find: "＝terms_version の更新", count: 1 },
  { label: "末尾の区切り線と同意記録の注（裁定351 案・表の列）", find: "---\n同意記録（裁定351 案）: terms_acceptances（org_id・terms_version・accepted_at・accepted_by_user_id）。本番 org の初回ログイン（owner）で本規約への同意を必須ゲートとし、デモ org は除外します。", count: 1 },
];
/** 正の md → 公開の md（頭の HTML のコメント＝社内の覚えを外し、TERMS_PUBLIC_CUTS を順に外す）。missing＝数が合わなかった印（md が変わった合図） */
export function termsPublicMdOf(raw: string): { md: string; cut: number; missing: string[] } {
  let md = raw.replace(/\r\n/g, "\n").replace(/^﻿?\s*<!--[\s\S]*?-->\s*/, "");
  let cut = 0; const missing: string[] = [];
  for (const c of TERMS_PUBLIC_CUTS) {
    const n = md.split(c.find).length - 1;
    if (n !== c.count) { missing.push(`${c.label}（${n}/${c.count}）`); continue; }
    md = md.split(c.find).join(""); cut += n;
  }
  return { md, cut, missing };
}

/** 同意ゲート: 本番 org（isDemo=false）で現行版の同意が無ければ /terms/accept へ。デモ org・同意済み・/terms 配下は通す */
export function termsGateRedirectOf(isDemo: boolean, acceptedOk: boolean | null | undefined, pathname: string): string | null {
  if (isDemo) return null;
  if (acceptedOk === true) return null;
  if (pathname === TERMS_PATH || pathname.startsWith(TERMS_PATH + "/")) return null;
  return TERMS_ACCEPT_PATH;
}

/** 規約の md（docs/legal）→ 表示ブロック（h1／h2／段落／番号付き・箇条書き）。マークダウンの装飾（**・【】）は文字のまま＝太字だけ外す */
export type TermsBlock = { kind: "h1" | "h2" | "p" | "ol" | "ul" | "hr"; text?: string; items?: string[] };
export function termsBlocksOf(md: string): TermsBlock[] {
  const out: TermsBlock[] = [];
  const strip = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1").trim();
  let list: { kind: "ol" | "ul"; items: string[] } | null = null;
  const flush = () => { if (list) { out.push({ kind: list.kind, items: list.items }); list = null; } };
  for (const raw of md.replace(/\r\n/g, "\n").split("\n")) {
    const line = raw.trimEnd();
    if (line.trim() === "") { flush(); continue; }
    if (line.startsWith("# ")) { flush(); out.push({ kind: "h1", text: strip(line.slice(2)) }); continue; }
    if (line.startsWith("## ")) { flush(); out.push({ kind: "h2", text: strip(line.slice(3)) }); continue; }
    if (line.trim() === "---") { flush(); out.push({ kind: "hr" }); continue; }
    const ol = line.match(/^(\d+)\.\s+(.*)$/);
    if (ol) { if (!list || list.kind !== "ol") { flush(); list = { kind: "ol", items: [] }; } list.items.push(strip(ol[2])); continue; }
    const ul = line.match(/^[-*]\s+(.*)$/);
    if (ul) { if (!list || list.kind !== "ul") { flush(); list = { kind: "ul", items: [] }; } list.items.push(strip(ul[1])); continue; }
    flush(); out.push({ kind: "p", text: strip(line) });
  }
  flush();
  return out;
}
