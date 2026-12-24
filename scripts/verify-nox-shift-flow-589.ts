/**
 * verify-nox-shift-flow-589（シフトの流れの作り替え＝裁定589・590・R2＝画面／R1＝mig 0277・12/8 R2-V）
 *   (A) client だけで通る段（DB を使わない）：
 *     (1) 確定の知らせの入口の名簿（店の画面 7・まとめて追加 1・日の割当 1・自動確定の cron 1）＝人ごとに 1 通・LINE の種類は「シフトの確定」
 *     (2) 本人の希望の締切の純関数（lib/nox/mine/wish-deadline.ts）と本人の画面の配線
 *     (3) 店舗設定の鍵 2 つ（wish_off_deadline_days／_hm）の読み書き・断りの字（SPEC_R1R2_1207 3 節）・初期設定の差分
 *     (4) 2 店目へ写す名簿（store-copy-keys の part "settings"）
 *     (5) 束 H の物（帯・聞く窓・セルの印・点滅・ホームの帯・ナビの点・読みの関数）と期間・公開の段（①④・延長・催促）が無い事
 *     (6) 束 H の見た目の崩れ 2 つの直しが残る事
 *   (B) DB の段（0277 を当てた後でないと通らない）は docs/tmp/plan_1203/R/verify_after_0277.patch で足す。
 */
import fs from "node:fs";
import pg from "pg"; // ★(B)（0277 を当てた後）: DB の段
try { process.loadEnvFile(".env.local"); } catch { /* 無ければ env 直指定 */ }
import { offDeadlineMsOf, offDeadlinePassed, wishLastDayOf, inWishRange, offBlockedDaysOf, outOfRangeNoteOf, OFF_BLOCK_TEXT } from "../lib/nox/mine/wish-deadline";
import { WISH_OFF_DEADLINE_DEFAULT, WISH_OFF_DEADLINE_HM_OPTIONS, WISH_OFF_DEADLINE_KEYS, isWishOffDeadlineHm, isWishOffDeadlineDays, wishOffDeadlineOf, wishOffDeadlinePatchOf, wishOffDeadlineLabelOf, mineSettingsErrJa } from "../lib/nox/store/mine-settings";
import { rpcErrJa } from "../lib/nox/ui/rpc-err";
import { shiftAddedBody, shiftConfirmedBody, shiftConfirmedTargetsOf, SHIFT_PUBLISHED_LINE_KIND, CAST_NOTIF_BODY_MAX } from "../lib/nox/people/notify-text";
import { LINE_NOTIFY_LABEL, LINE_NOTIFY_DEFAULT } from "../lib/nox/line/notify-kinds";
import React from "react"; import { renderToStaticMarkup } from "react-dom/server";
import { bulkAdoptWhyOf, splitMarkedOf, wishAdoptableOf, wishListRowsOf } from "../lib/nox/shift/wish-list";
import { ENTRIES, runEntry, oneEach } from "./fixtures-confirm-entries"; // ★上の段の便: 確定の入口を動かす部品
import { STORE_SETTING_KEYS, copyKeysOf } from "../lib/nox/ops/store-copy-keys";
import { buildV5Plan, v5DefaultState, type V5Ctx } from "../lib/nox/setup/v5";
import { MINE_SETTINGS_DEFAULT } from "../lib/nox/store/mine-settings";
const src = (p: string) => fs.readFileSync(p, "utf8").replace(/\r/g, "");
let pass = 0; const fails: string[] = [];
const check = (label: string, ok: boolean, detail?: unknown) => { if (ok) pass++; else fails.push(`${label}${detail !== undefined ? `: ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}` : ""}`); };
const count = (s: string, x: string) => s.split(x).length - 1;
// 注（ブロックの注と行の // の後）を除いた字＝外した物の名前が注に残っていても数えない
const codeOf = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").split("\n").map((l) => l.replace(/(^|[^:"'`])\/\/.*$/, "$1")).join("\n");

// ── (1) 確定の知らせ ──
const sb = src("app/(manage)/shift/shift-board.tsx"), sa = src("app/(manage)/shift/shift-add-form.tsx"), dp = src("app/(manage)/shift/day-add-panel.tsx"), cron = src("app/api/cron/shift-auto-confirm/route.ts"), nt = src("lib/nox/people/notify.ts");
// ★上の段の便の張り替え（相談役 12/23 夜）: 前は「notifyConfirmed( が 7・1・1 か所」と字を数えていた。今は確定の入口を 1 つずつ本物のコードで動かし（偽の読み書き・DB なし）、本人への知らせの数を数える（下の entries）
async function entries() {
  (globalThis as unknown as { React: typeof React }).React = React; const WishListView = (await import("../app/(manage)/shift/wish-list-view")).default; // tsx は React を名前で読む形に変える
  for (const e of ENTRIES) {
    const r = await runEntry(e), ng = await runEntry(e, { failOn: e.commit }), cut = await runEntry(e, { cut: e.via === "そのまま" ? "入口" : "部品" });
    check(`sf(1-1 ${e.key}) ${e.name}＝確定の書込の後に、本人へ 1 人 1 通（${e.via}）`, oneEach(r, e.people, e.commit), r);
    check(`sf(1-1 ${e.key} 失敗) 確定の書込が失敗した時は知らせない`, ng.notices.length === 0 && ng.rpcs.includes(e.commit), ng);
    check(`sf(1-1 ${e.key} 抜く) 知らせの行（${e.via}）を抜いた字で動かすと 0 通＝この検査はその 1 行を見ている`, cut.notices.length === 0 && cut.rpcs.includes(e.commit), cut);
  }
  // ★相談役 12/24（⑪）: 画面の一覧に押した希望が入っていない時（1 回に読めるのは 1,000 行まで）も、採用した人へ 1 人 1 通
  for (const e of ENTRIES.filter((x) => x.file === "app/(manage)/shift/shift-board.tsx" && ["adopt", "adoptAll", "adjustWish"].includes(x.key))) { const r = await runEntry(e, { full: true }); check(`sf(1-1 ${e.key} 上限) ${e.name}＝一覧が 1,000 行で切れていても 1 人 1 通`, oneEach(r, e.people, e.commit), r); }
  // ★相談役 12/24 14:35 の 6: 一括採用は「相談」「外した」の印の日だけ残して、ほかを採用（1 件ずつの採用は今のまま手続きが断る）
  {
    const all = ENTRIES.find((x) => x.key === "adoptAll")!, D = "2026-12-29", D2 = "2026-12-30", m = (cast_id: string, date: string, mark: string) => ({ cast_id, date, mark });
    const some = await runEntry(all, { marks: [m("a", D2, "ask"), m("b", D2, "excluded")] }); // b の 30 日は押した希望に無い日＝関わらない
    check("sf(1-2 a) 印の日だけ残る＝印の無い 2 件を採用・本人へ 1 人 1 通", JSON.stringify(some.adopted) === JSON.stringify(["w1", "w3"]) && oneEach(some, ["a", "b"], "shift_confirm_bulk"), some);
    check("sf(1-2 b) 字は「残します」「残しました」＝「失敗」と出さない・確かめの数は採用する分だけ", some.asked[0] === "表示中の希望 2件を希望どおり一括採用（即確定）しますか？（「相談」か「外した」の印がある 1件は残します）" && some.msg === "2件を希望どおり採用し確定しました（2 人に通知）・「相談」か「外した」の印がある 1件は残しました", some);
    const every = await runEntry(all, { marks: [m("a", D, "excluded"), m("a", D2, "ask"), m("b", D, "ask")] });
    check("sf(1-2 c) 全部が印の日＝聞かない・書かない・知らせない・字も出さない（理由の字は押せないボタンの下の 1 つだけ＝★15:05 の 2）", every.asked.length === 0 && every.writes.length === 0 && every.notices.length === 0 && every.msg === "", every);
    const late = await runEntry(all, { markedLate: "w2" });
    check("sf(1-2 d) 読んだ後に印が付いて手続きが断った日も「残しました」に数える", oneEach(late, ["a", "b"], "shift_confirm_bulk") && late.msg === "2件を希望どおり採用し確定しました（2 人に通知）・「相談」か「外した」の印がある 1件は残しました", late);
    const none = await runEntry(all);
    check("sf(1-2 e) 印が無い時の字は前のまま", none.asked[0] === "表示中の希望 3件を希望どおり一括採用（即確定）しますか？" && none.msg === "3件を希望どおり採用し確定しました（2 人に通知）", none);
    const okMark = await runEntry(all, { marks: [m("a", D, "ask_in")] });
    check("sf(1-2 f) 「相談から出勤にした」の印は残さない", okMark.adopted.length === 3 && !okMark.msg.includes("残しました"), okMark);
    // ★相談役 12/24 15:05 の 2: ボタン・確かめの窓・終わりの字の 3 つの数が同じ（ボタンは本物の画面の部品を描いて読む）
    {
      const W3 = [["w1", "a", D], ["w2", "a", D2], ["w3", "b", D]].map(([id, cast_id, date]) => ({ id, cast_id, date, start_hm: "20:00", end_hm: "25:00", kind: "work" }));
      const draw = (marks: { cast_id: string; date: string }[]) => {
        const rows = wishListRowsOf(W3, [], W3, "2026-12-23"), { go, marked } = splitMarkedOf(rows.filter(wishAdoptableOf).map((r) => r.wish!), marks), no = () => undefined;
        const html = renderToStaticMarkup(React.createElement(WishListView, { rows, nums: { pending: 3, drafts: 0, applicants: 2 }, adoptIds: go.map((w) => w.id), adoptWhy: bulkAdoptWhyOf({ go: go.length, marked, open: 3 }), draftIds: [], err: null, canEdit: true, group: "date", onGroup: no, folded: new Set<string>(), onFold: no, nameOf: (x: string) => x, closedOf: () => false, onAdoptAll: no, onConfirmAll: no, acts: { adopt: no, adjustWish: no, reject: no, confirm: no, adjust: no, remove: no } }));
        return { html, btn: /<button[^>]*data-wish-bulk="\d"[^>]*>[^<]*(?:<!-- -->[^<]*)*<\/button>/.exec(html)?.[0].replace(/<!-- -->/g, "") ?? "" };
      };
      const num = (s: string) => Number(/(\d+)件/.exec(s)?.[1] ?? -1);
      for (const [nm, marks, n] of [["印なし", [], 3], ["印 1 つ", [m("a", D2, "ask")], 2], ["印 2 つ", [m("a", D, "ask"), m("b", D, "excluded")], 1]] as const) {
        const r = await runEntry(all, { marks: [...marks] }), b = draw([...marks]).btn;
        check(`sf(1-2 h ${nm}) ボタン・確かめの窓・終わりの字の数が同じ（${n}）`, num(b) === n && !b.includes("disabled") && b.includes('class="fill"') && num(r.asked[0] ?? "") === n && num(r.msg) === n && r.adopted.length === n, { b, r });
      }
      const z = draw([m("a", D, "ask"), m("a", D2, "ask"), m("b", D, "excluded")]);
      check("sf(1-2 i) 採用する数が 0＝押せない灰の形・理由の字が 1 つ", z.btn.includes("disabled") && z.btn.includes('class="off"') && num(z.btn) === 0 && z.html.split("「相談」か「外した」の印がある 3件は、一括採用に入りません。").length === 2, z.btn);
      check("sf(1-2 j) 理由の字の仕分け＝押せる時と未処理が無い時は出さない・休みや過ぎた日だけの時は別の字", bulkAdoptWhyOf({ go: 1, marked: 2, open: 3 }) === null && bulkAdoptWhyOf({ go: 0, marked: 0, open: 0 }) === null && (bulkAdoptWhyOf({ go: 0, marked: 0, open: 2 }) ?? "").startsWith("一括採用できる希望がありません。"));
      check("sf(1-2 k) 配線＝一覧と提出の状況のどちらも、印を除いた数がボタンの数・押した時は印の日も渡す（「残しました」の字が出る）", sb.includes("{ go: adoptGo, marked: adoptMarked } = splitMarkedOf(adoptWishes, stopMarks), adoptIds = adoptGo.map((w) => w.id);") && sb.includes("onAdoptAll={() => void approveAllWishes(adoptWishes)}") && sb.includes("{ go: todo, marked: todoMarked } = splitMarkedOf(todoWishes, stopMarks)") && sb.includes("void approveAllWishes(todoWishes); }}>希望どおり一括採用（{todo.length} 件）</button>") && sb.includes('if ("marks" in smk) setStopMarks(smk.marks);'));
    }
    check("sf(1-2 g) 希望の一覧は、開いた時に日付順", sb.includes('useState<"date" | "cast">("date")'));
  }
  // 名簿の外に、確定を書く所が増えていないか（増えたら ENTRIES に足す）
  const files: string[] = []; const dir = (p: string) => { for (const f of fs.readdirSync(p, { withFileTypes: true })) { const q = `${p}/${f.name}`; if (f.isDirectory()) dir(q); else if (/\.tsx?$/.test(f.name)) files.push(q); } }; dir("app"); dir("lib");
  const at = (x: RegExp) => files.map((f) => [f.replace("app/(manage)/shift/", ""), (codeOf(src(f)).match(x) ?? []).length] as const).filter(([, n]) => n > 0).map(([f, n]) => `${f}:${n}`).sort().join("・");
  const got = [at(/rpc\("shift_plan_confirm"/g), at(/rpc\("shift_confirm_bulk"/g), at(/rpc\("shift_set"/g), at(/confirmDraftOne\(s(?:b|upabase),/g), at(/ confirmShifts\(createClient\(\)/g)];
  check("sf(1-1 名簿) 確定を書ける所は名簿の入口だけ（shift_plan_confirm・shift_confirm_bulk・shift_set・まとめた部品を呼ぶ所・確かめの窓）",
    JSON.stringify(got) === JSON.stringify(["plan-cell-win.tsx:1・plan-ops.ts:2・shift-board.tsx:1", "shift-board.tsx:2", "day-add-panel.tsx:1・plan-ops.ts:3・shift-add-form.tsx:3・shift-board.tsx:2", "shift-board.tsx:3", "plan-confirm-win.tsx:1"]), got);
}
// ★門 17（300）: 既定の返りに lineFailed（LINE の通知が送れなかった数）を足した
check("sf(1-2) 一括（採用・まとめて確定）は確定できた分だけ人ごとに 1 通（送った人数を字に）・まとめて追加は保存できた日だけ・確定の時だけ",
  sb.includes("const r = done.length > 0 ? await notifyConfirmed(supabase, done) : { sent: 0, failed: [] as string[], lineFailed: 0 };")
  && sb.includes("const r = done > 0 ? await notifyConfirmed(supabase, tg.go.slice(0, done)) : { sent: 0, failed: [] as string[], lineFailed: 0 };")
  && count(sb, "人に通知${r.failed.length ?") === 2
  && sa.includes('if (selCast && savedDays.length > 0 && fStatus === "confirmed") await notifyConfirmed(supabase, savedDays.map((x) => ({ id: x.id, cast_id: selCast.id, date: x.date, start_hm: x.start, end_hm: x.end })));'));
check("sf(1-3) notifyConfirmed＝人ごとに 1 通・kind 'shift_added'・LINE の種類 shift_published・ref は最初の行（shifts:<id>）",
  nt.includes("export async function notifyConfirmed(") && nt.includes('kind: "shift_added", lineKind: SHIFT_PUBLISHED_LINE_KIND, body: shiftConfirmedBody(targets.get(id) ?? [])') && nt.includes('notifRefOf("shifts", firstId.get(id) as string)') && SHIFT_PUBLISHED_LINE_KIND === "shift_published");
check("sf(1-4) 自動確定の cron も人ごとに 1 通（アプリの中は cast_notifications に直に・LINE は店の shift_published が ON の時だけ・デモは送らない・失敗は確定を戻さない）",
  cron.includes("async function notifyAutoConfirmed(") && cron.includes('kind: "shift_added", body, ref: first ? notifRefOf("shifts", first.id) : null, created_by: null')
  && cron.includes('const lineOn = lineNotifyOnOf((store.settings_json ?? null) as Record<string, unknown> | null, "shift_published");') && cron.includes("if (!lineOn || isDemo) continue;")
  && cron.includes('.select("id, cast_id, date, start_hm, end_hm");') && cron.includes("catch (e) { console.error(`cron shift-auto-confirm: 知らせに失敗"));
const D1 = { date: "2026-12-09", start: "20:00", end: "25:00" }, D2 = { date: "2026-12-10", start: "21:00", end: "24:00" };
const many = Array.from({ length: 40 }, (_, i) => ({ date: `2027-01-${String(i % 28 + 1).padStart(2, "0")}`, start: "20:00", end: "25:00" }));
check("sf(1-5) 確定の字：1 日は今の 1 行（shiftAddedBody と同じ）・2 日以上は「シフトが N 日分確定しました。」に日を並べる・500 字を超えたら数だけ",
  shiftConfirmedBody([D1]) === shiftAddedBody(D1.date, D1.start, D1.end) && shiftConfirmedBody([D1, D2]).startsWith("シフトが 2 日分確定しました。12/9") && shiftConfirmedBody([D1, D2]).includes("、12/10")
  && shiftConfirmedBody(many) === "シフトが 40 日分確定しました。マイページで確認してください" && shiftConfirmedBody(many).length <= CAST_NOTIF_BODY_MAX, shiftConfirmedBody([D1, D2]));
const tg = shiftConfirmedTargetsOf([{ cast_id: "b", date: "2026-12-10", start_hm: "21:00", end_hm: "24:00" }, { cast_id: "a", date: "2026-12-11", start_hm: "20:00", end_hm: "25:00" }, { cast_id: "b", date: "2026-12-09", start_hm: "20:00", end_hm: "25:00" }]);
check("sf(1-6) 人ごとの束ね（日付の順）", tg.size === 2 && tg.get("b")?.map((d) => d.date).join() === "2026-12-09,2026-12-10" && tg.get("a")?.length === 1);
check("sf(1-7) LINE の種類の字は「シフトの確定」・鍵の名前と初めの値（OFF）はそのまま", LINE_NOTIFY_LABEL.shift_published === "シフトの確定" && LINE_NOTIFY_DEFAULT.shift_published === false, LINE_NOTIFY_LABEL.shift_published);
check("sf(1-8) 外し・時刻の変更は確定の行ならいつも（本人に見えるかの柵 castSeesDay／notifyOkOf は無い）",
  !codeOf(sb).includes("castSeesDay") && !codeOf(sa).includes("notifyOkOf") && !codeOf(dp).includes("notifyOkOf")
  && count(sb, 'if (s.status === "confirmed") void notifyCast(supabase, { castId: s.cast_id, kind: "shift_removed"') === 1 && count(sb, 'if (!error && s.status === "confirmed") void notifyCast(supabase, { castId: s.cast_id, kind: "shift_removed"') === 1
  && sb.includes('else if (adjTarget.status === "confirmed" && (adjTarget.start_hm !== st || adjTarget.end_hm !== en)) void notifyCast(supabase, { castId: adjTarget.cast_id, kind: "shift_changed"'));

// ── (2) 本人の希望の締切 ──
const DL = WISH_OFF_DEADLINE_DEFAULT;
const at = (s: string) => Date.parse(s);
check("sf(2-1) 締切＝(出勤日 − N 日) の HH:MM（日本の時刻）・既定 3 日前 21:00", DL.days === 3 && DL.hm === "21:00" && offDeadlineMsOf("2026-12-10", DL) === at("2026-12-07T21:00:00+09:00") && offDeadlineMsOf("2026-12-10", { days: 0, hm: "00:30" }) === at("2026-12-10T00:30:00+09:00"));
check("sf(2-2) 締切ちょうどは出せる・1 ms 後は過ぎた（DB と同じ「今 > 締切」）", !offDeadlinePassed("2026-12-10", DL, at("2026-12-07T21:00:00+09:00")) && offDeadlinePassed("2026-12-10", DL, at("2026-12-07T21:00:00+09:00") + 1));
check("sf(2-3) 出せる最後の日＝今日の月の翌月の末日（年またぎ・閏年）", wishLastDayOf("2026-12-08") === "2027-01-31" && wishLastDayOf("2027-01-31") === "2027-02-28" && wishLastDayOf("2028-01-15") === "2028-02-29" && wishLastDayOf("2026-11-30") === "2026-12-31");
check("sf(2-4) 範囲＝今日〜来月の末日（今日より前・来月の末日より後は外）", inWishRange("2026-12-08", "2026-12-08", "2027-01-31") && inWishRange("2027-01-31", "2026-12-08", "2027-01-31") && !inWishRange("2026-12-07", "2026-12-08", "2027-01-31") && !inWishRange("2027-02-01", "2026-12-08", "2027-01-31"));
const nowMs = at("2026-12-08T12:00:00+09:00");
const blk = offBlockedDaysOf({ cells: [null, "2026-12-07", "2026-12-08", "2026-12-11", "2026-12-12", "2026-12-20", "2027-02-01"], today: "2026-12-08", lastDay: "2027-01-31", deadline: DL, nowMs, confirmedDates: new Set(["2026-12-20", "2026-12-11"]) });
check("sf(2-5) 休みの押せない日：締切の過ぎた日は deadline・確定のある日は confirmed（締切より先に見る）・範囲の外と締切の前は入らない",
  blk.get("2026-12-08") === "deadline" && blk.get("2026-12-11") === "confirmed" && !blk.has("2026-12-12") && blk.get("2026-12-20") === "confirmed" && !blk.has("2026-12-07") && !blk.has("2027-02-01"), [...blk.entries()]);
check("sf(2-6) 理由の字（SPEC 3）・範囲の外の月の注", OFF_BLOCK_TEXT.deadline === "締切を過ぎています（休む時は店に連絡）" && outOfRangeNoteOf(0, "2027-02", "2026-12-08", "2027-01-31") === "この月は希望を出せません（出せるのは今日から来月の末日まで）" && outOfRangeNoteOf(3, "2027-02", "2026-12-08", "2027-01-31") === null);
const wf = src("app/mine/wishes/wish-form.tsx"), wp = src("app/mine/wishes/page.tsx");
check("sf(2-7) 本人の画面：期間の読み（shift_open_periods_mine）は無い・今日は営業日・来月の末日・休みの押せない日と理由の行・締切の字（店の設定）",
  !codeOf(wf).includes("shift_open_periods_mine") && wf.includes("const today = bizDateOf(new Date(nowMs).toISOString(), cutoff);") && wf.includes("const lastDay = wishLastDayOf(today);")
  && wf.includes("offBlockedDaysOf({ cells, today, lastDay, deadline: offDeadline, nowMs, confirmedDates })") && wf.includes("data-off-blocked-note={r}") && wf.includes("{wishOffDeadlineLabelOf(offDeadline)}")
  && wp.includes("<WishForm mode={mode} cutoff={cutoff} offDeadline={wishOffDeadlineOf(storeRow?.settings_json)} />"));

// ── (3) 店舗設定の鍵 2 つ ──
check("sf(3-1) 読み：無い・型違い・域の外は既定（3 日前 21:00）・域の中はそのまま",
  JSON.stringify(wishOffDeadlineOf(null)) === JSON.stringify(DL) && JSON.stringify(wishOffDeadlineOf({ wish_off_deadline_days: "5", wish_off_deadline_hm: "21:15" })) === JSON.stringify(DL)
  && JSON.stringify(wishOffDeadlineOf({ wish_off_deadline_days: 61, wish_off_deadline_hm: 2130 })) === JSON.stringify(DL) && JSON.stringify(wishOffDeadlineOf({ wish_off_deadline_days: 0, wish_off_deadline_hm: "23:30" })) === JSON.stringify({ days: 0, hm: "23:30" }));
check("sf(3-2) 域：日数は 0〜60 の整数・時刻は 30 分刻みの 48 個（00:00〜23:30）",
  isWishOffDeadlineDays(0) && isWishOffDeadlineDays(60) && !isWishOffDeadlineDays(61) && !isWishOffDeadlineDays(2.5) && !isWishOffDeadlineDays(-1)
  && WISH_OFF_DEADLINE_HM_OPTIONS.length === 48 && WISH_OFF_DEADLINE_HM_OPTIONS[0] === "00:00" && WISH_OFF_DEADLINE_HM_OPTIONS[47] === "23:30" && WISH_OFF_DEADLINE_HM_OPTIONS.every(isWishOffDeadlineHm) && !isWishOffDeadlineHm("21:15") && !isWishOffDeadlineHm("24:00"));
check("sf(3-3) 書き：変えた鍵だけ（差分なし＝{}）・鍵の名前 2 つ", JSON.stringify(wishOffDeadlinePatchOf(DL, DL)) === "{}" && JSON.stringify(wishOffDeadlinePatchOf(DL, { days: 5, hm: "21:00" })) === JSON.stringify({ wish_off_deadline_days: 5 })
  && JSON.stringify(wishOffDeadlinePatchOf(DL, { days: 3, hm: "20:30" })) === JSON.stringify({ wish_off_deadline_hm: "20:30" }) && JSON.stringify(WISH_OFF_DEADLINE_KEYS) === JSON.stringify(["wish_off_deadline_days", "wish_off_deadline_hm"]));
check("sf(3-4) 字：締切の字（SPEC 3）・受付の断り 4 語と鍵の断り 2 語（rpcErrJa・店舗設定の画面も同じ字）",
  wishOffDeadlineLabelOf({ days: 3, hm: "21:00" }) === "休みの希望の締切：出勤日の 3 日前 21:00"
  && rpcErrJa("past date") === "今日より前の日には希望を出せません。" && rpcErrJa("too far ahead") === "希望を出せるのは来月の末日までです。"
  && rpcErrJa("off deadline passed") === "休みの希望の締切を過ぎています。休む時は店に連絡してください。" && rpcErrJa("confirmed day") === "この日はシフトが確定しています。休む時は欠勤の連絡をしてください。"
  && rpcErrJa("bad wish_off_deadline_days") === "締切の日数は 0〜60 日で入れてください。" && rpcErrJa("bad wish_off_deadline_hm") === "締切の時刻は 30 分刻みで選んでください。"
  && mineSettingsErrJa("bad wish_off_deadline_days") === rpcErrJa("bad wish_off_deadline_days") && mineSettingsErrJa("bad wish_off_deadline_hm") === rpcErrJa("bad wish_off_deadline_hm"));
const panel = src("app/(manage)/master/mine-settings-panel.tsx");
check("sf(3-5) 店舗設定の画面：締切の行（日数＋時刻の選び）・同じ set_store_mine_settings に差分の鍵を足す・日数が域の外なら保存しない",
  panel.includes('data-wish-off-deadline-row="1"') && panel.includes("const patch = { ...mineSettingsPatchOf(cur, form), ...(dlBad ? {} : wishOffDeadlinePatchOf(curDl, dl)) };") && panel.includes("const dlBad = !isWishOffDeadlineDays(dl.days);")
  && panel.includes("WISH_OFF_DEADLINE_HM_OPTIONS.map((hm) => <option key={hm} value={hm}>{hm}</option>)") && panel.includes('rpc("set_store_mine_settings", { p_store_id: storeSel, p_settings: patch })'));
const ctx0: V5Ctx = { storeId: "11111111-1111-4111-8111-111111111111", deviceIdemKey: "00000000-0000-4000-8000-000000000001", staffIdemKeys: [],
  current: { round_unit: 1, round_mode: "down", time_mode: "fixed", time_per: "table", receipt: { address: "", tel: "", reg_no: "", footer: "" }, mine: { ...MINE_SETTINGS_DEFAULT }, tax: { business_tax_status: "taxable", price_display: "tax_excluded", invoice_status: "unregistered", invoice_reg_no: null, tax_rounding: "floor", card_surcharge_rate: null } } };
const planOf = (due: number, mode: "want" | "off" | "store") => { const S = v5DefaultState("2026-12-08"); S.shift.due = due; S.shift.mode = mode; return buildV5Plan(S, ctx0).steps; };
const mineArgsOf = (due: number, mode: "want" | "off" | "store"): Record<string, unknown> => (planOf(due, mode).find((x) => x.rpc === "set_store_mine_settings")?.args as { p_settings?: Record<string, unknown> } | undefined)?.p_settings ?? {};
check("sf(3-6) 初期設定：締切の日数（STEP 7）は set_store_mine_settings の差分の鍵（既定 3 と同じなら入れない・店が決める店は送らない）・最初のシフト期間（shift_period_set）は無い",
  mineArgsOf(5, "want").wish_off_deadline_days === 5 && !("wish_off_deadline_days" in mineArgsOf(3, "want")) && !("wish_off_deadline_days" in mineArgsOf(5, "store"))
  && !planOf(3, "want").some((x) => /shift_period/.test(x.rpc ?? "")), { d5: mineArgsOf(5, "want"), d3: mineArgsOf(3, "want"), store: mineArgsOf(5, "store") });

// ── (4) 2 店目へ写す名簿 ──
check("sf(4-1) 2 店目へ写す鍵の名簿に 2 鍵（part \"settings\"＝0277 の store_copy_settings の v_settings_keys と対）",
  STORE_SETTING_KEYS.wish_off_deadline_days?.part === "settings" && STORE_SETTING_KEYS.wish_off_deadline_hm?.part === "settings" && copyKeysOf("settings").includes("wish_off_deadline_days") && copyKeysOf("settings").includes("wish_off_deadline_hm"));

// ── (5) 束 H と期間・公開の段が無い ──
const gone = ["lib/nox/shift/publish-remind.ts", "lib/nox/shift/publish-remind-server.ts", "components/nox/publish-band.tsx", "lib/nox/shift/deadline-extend.ts"];
check("sf(5-1) 束 H の部品と締切の延長（裁定574）の file が無い", gone.every((p) => !fs.existsSync(p)), gone.filter((p) => fs.existsSync(p)));
const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${d}/${e.name}`)) : /\.(ts|tsx)$/.test(e.name) ? [`${d}/${e.name}`] : []));
const code = ["app", "components", "lib"].flatMap(walk).map((p) => [p, src(p).split("\n").filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join("\n")] as const);
const WORDS = ["publish-remind", "PublishHomeBand", "pubWarnDot", "askPublishFor", "isUnpublishedDay", "castSeesDay", "notifyOkOf", 'rpc("shift_period_publish"', 'rpc("shift_period_set"', 'rpc("shift_period_remove"', 'rpc("shift_open_periods_mine"', "data-pub-bands", "data-pub-ask", "data-cell-unpub", "remindWishBody", "shiftPublishedBody", "savePublishedDeadline"];
const hits = code.flatMap(([p, s]) => WORDS.filter((w) => s.includes(w)).map((w) => `${p}:${w}`));
check("sf(5-2) app・components・lib に束 H・公開・期間を作る・催促の呼び出しが無い（注の行は数えない）", hits.length === 0, hits);
const css = src("app/globals.css");
check("sf(5-3) CSS に束 H の帯・印・点滅・ナビの点が無い", !/\.nox-pubband|\.nox-unpub|\.nox-nav-dot|nox-cald--pubwarn/.test(css));
const nav = src("lib/nox/ui/nav-tabs.ts"), lay = src("app/(manage)/layout.tsx"), dash = src("app/(manage)/dashboard/page.tsx");
check("sf(5-4) ナビの「シフト」に赤い点が無い・ホームに公開の帯が無い", !nav.includes("dot?: boolean") && lay.includes('{ href: "/shift", label: "シフト" }') && !dash.includes("pubBand"));
check("sf(5-5) シフト作成は 2 段（① 提出一覧・② シフト配置）・① 期間を作る／④ 公開シフトの画面が無い",
  !codeOf(sb).includes('data-shift-publish="1"') && !codeOf(sb).includes('data-shift-build="1"') && !codeOf(sb).includes("作成して募集を始める") && !codeOf(sb).includes("キャストに公開する") && sb.includes('data-shift-submit="1"') && sb.includes('data-shift-place-head="1"'));

// ── (6) 束 H の見た目の崩れ 2 つの直しが残る ──
check("sf(6-1) 崩れ 1：凡例の札は古い `.nox-callegend i`（9px の四角）を外す 1 行が残る", css.includes(".nox-callegend .nox-cald-bd { position: static; font-style: normal; width: auto; height: auto; margin-right: 0; border: 0; vertical-align: baseline; }"));
check("sf(6-2) 崩れ 2：カレンダーの下の説明の 2 回目（セル＝状態色＋確定/必要人数）が無い・1 回目は 1 か所", !sb.includes("セル＝状態色＋確定/必要人数") && count(sb, "セル＝地色は必要人数の充足・中央は確定/必要人数") === 1);

// ── (B) DB の段（0277 を当てて収蔵した後・verify_after_0277.patch で足した）＝本番の関数を 1 つの取引の中で役を替えて呼ぶ（材料は取引の中だけ・最後に ROLLBACK）。
//   docs/tmp/plan_1203/R/trial_0277.mjs（全 106 件 OK）の段から、本体を流す所を抜いて代表を残した物。NOX-VERIFY-A1／A2 の fixture（scripts/seed-f0.ts）だけを使う
const MD5_0277 = { shift_day_visible_to_cast: "f6e9608b755cbc516c75d8b36a2c0dc1", shift_wish_submit: "d91b931187ed1ae3a23de0e8a9f93480", set_store_mine_settings: "66186eacf5e0bc60e3985ae24c976820", store_copy_settings: "93417970c573b5b0af66abddeca5eef9" /* ★03ck（丙・相談役 12/9・店舗設定の写す鍵の名簿の 1 行＝ar_deduct_cap_quarter を足し daily_pay_cap_tiers を外す）: 6f4fd958→93417970 */ /* ★束 T（0293・T-4: 'hours' の写しにシフトの時間の 2 列を足して作り直す）: 3c76ecd8→6f4fd958 */ /* ★束 E（0279 が 0277 の本文の上に延長の行の割合と指名のバックの列を足して作り直す・0277 の 2 鍵は残る）: 9f37dcf2…→3c76ecd8… */ } as const;
async function dbPart() {
  const MIG = "supabase/migrations/0277_shift_flow_589.sql";
  const mig = fs.existsSync(MIG) ? src(MIG) : "";
  check("sf(7-0) mig 0277 の収蔵：begin と commit が 1 つずつ・4 本の作り直し（本人に見える式・希望の受付・店の設定の白名単・2 店目へ写す名簿）", (mig.match(/^begin;$/gm) ?? []).length === 1 && (mig.match(/^commit;$/gm) ?? []).length === 1
    && ["shift_day_visible_to_cast", "shift_wish_submit", "set_store_mine_settings", "store_copy_settings"].every((f) => new RegExp(`create or replace function public\\.${f}\\(`, "i").test(mig)), MIG);
  const url = process.env.SUPABASE_DB_URL; if (!url) { fails.push("(7) SUPABASE_DB_URL が無い"); return; }
  const c = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false }, application_name: "nox-verify-shift-flow-589" }); await c.connect();
  const claims = async (auid: string) => { await c.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: auid, role: "authenticated" }), auid]); await c.query("set local role authenticated"); };
  type R = { ok: true; rows: Record<string, unknown>[] } | { ok: false; msg: string };
  const as = async (auid: string, sql: string, args: unknown[] = [], keep = false): Promise<R> => { await c.query("savepoint s1"); try { await claims(auid); const r = await c.query(sql, args); await c.query("reset role"); if (keep) await c.query("release savepoint s1"); else await c.query("rollback to savepoint s1"); return { ok: true, rows: r.rows }; } catch (e) { await c.query("rollback to savepoint s1"); await c.query("reset role"); return { ok: false, msg: (e as Error).message }; } };
  const res = (r: R) => (r.ok ? "ok" : r.msg);
  const q = async (sql: string, args: unknown[] = []) => (await c.query(sql, args)).rows as Record<string, unknown>[];
  const fn0 = (await q("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace"))[0].n as number;
  console.log(`[教訓128] pg_proc(public) before = ${fn0}`);
  try {
    await c.query("begin"); await c.query("set local lock_timeout = '5s'");
    const md5 = Object.fromEntries((await q("select proname n, md5(replace(prosrc, chr(13), '')) m from pg_proc where pronamespace = 'public'::regnamespace and proname = any($1::text[])", [Object.keys(MD5_0277)])).map((r) => [String(r.n), String(r.m)]));
    check("sf(7-1) 本番の 4 本の本文（prosrc の md5）＝0277 の定義", Object.entries(MD5_0277).every(([k, v]) => md5[k] === v), JSON.stringify(md5));
    const ppl = (await q("select u.email e, u.auth_user_id::text auid, u.id::text uid from public.users u where u.email in ('nox-verify-manager-a1@example.com','nox-verify-cast-a1a@example.com','nox-verify-cast-a1b@example.com','nox-verify-owner-a@example.com')")) as { e: string; auid: string; uid: string }[];
    const P = (x: string) => ppl.find((p) => p.e.startsWith(x))!;
    const mgr = P("nox-verify-manager-a1"), c1u = P("nox-verify-cast-a1a"), c2u = P("nox-verify-cast-a1b"), own = P("nox-verify-owner-a");
    const st = await q("select id::text id, name, org_id::text o from public.stores where name in ('NOX-VERIFY-A1','NOX-VERIFY-A2')");
    const A1 = String(st.find((s) => s.name === "NOX-VERIFY-A1")!.id), A2 = String(st.find((s) => s.name === "NOX-VERIFY-A2")!.id), org = String(st.find((s) => s.name === "NOX-VERIFY-A1")!.o);
    const cid = async (uid: string) => String((await q("select id::text id from public.casts where user_id = $1::uuid and store_id = $2 and is_active", [uid, A1]))[0].id);
    const c1 = await cid(c1u.uid), c2 = await cid(c2u.uid);
    const today = String((await q("select public.biz_date_of($1::uuid, now())::text d", [A1]))[0].d);
    const dd = async (n: number) => String((await q("select ($1::date + $2::int)::text d", [today, n]))[0].d);
    const Dm1 = await dd(-1), D1 = await dd(1), D2 = await dd(2), D5 = await dd(5), D6 = await dd(6), D10 = await dd(10);
    const E = String((await q("select (date_trunc('month', $1::date::timestamp) + interval '2 months' - interval '1 day')::date::text d", [today]))[0].d);
    const E1 = String((await q("select ($1::date + 1)::text d", [E]))[0].d);
    // 材料を空に（取引の中だけ）：c1 の昨日〜翌々月の 1 日の行と希望・A1 の臨時休業と曜日の定休・A1 の締切の 2 鍵
    await q("delete from public.shifts where cast_id = any($1::uuid[]) and date between $2::date and $3::date", [[c1, c2], Dm1, E1]);
    await q("delete from public.shift_wishes where cast_id = any($1::uuid[]) and date between $2::date and $3::date", [[c1, c2], Dm1, E1]);
    await q("delete from public.store_special_days where store_id = $1 and day between $2::date and $3::date", [A1, Dm1, E1]);
    await q("delete from public.store_business_hours where store_id = $1", [A1]);
    await q("update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) - 'wish_off_deadline_days' - 'wish_off_deadline_hm' where id = $1", [A1]);
    const wish = async (d: string, kind: "work" | "off") => res(await as(c1u.auid, "select public.shift_wish_submit($1::date, $2, $3, $4)::text id", [d, kind === "work" ? "20:00" : null, kind === "work" ? "25:00" : null, kind]));
    const insS = async (cast: string, d: string, s: string) => String((await q("insert into public.shifts (org_id, store_id, cast_id, date, start_hm, end_hm, status, created_by) values ($1, $2, $3::uuid, $4::date, '20:00', '24:00', $5, $6::uuid) returning id::text id", [org, A1, cast, d, s, mgr.uid]))[0].id);
    // (7-2) 受付の式（SPEC_R1R2_1207 2 節）
    const w = { today: await wish(today, "work"), past: await wish(Dm1, "work"), last: await wish(E, "work"), far: await wish(E1, "work"), offLast: await wish(E, "off"), offTomorrow: await wish(D1, "off"), outPeriod: await wish(D10, "work") };
    check("sf(7-2) 受付の式：出勤は今日から出せる（営業中も）・昨日は 'past date'・来月の末日まで・翌々月の 1 日は 'too far ahead'・休みは締切（既定 3 日前 21:00）の前なら通り明日は 'off deadline passed'・期間の外の日も通る（期間を見ない）",
      w.today === "ok" && /past date/.test(w.past) && w.last === "ok" && /too far ahead/.test(w.far) && w.offLast === "ok" && /off deadline passed/.test(w.offTomorrow) && w.outPeriod === "ok", JSON.stringify(w));
    await c.query("savepoint cd"); await insS(c1, D10, "confirmed"); const cdOff = await wish(D10, "off"), cdWork = await wish(D10, "work"); await c.query("rollback to savepoint cd");
    check("sf(7-3) 確定のある日の休みは 'confirmed day'（締切の前でも）・出勤の希望は通る", /confirmed day/.test(cdOff) && cdWork === "ok", `${cdOff}・${cdWork}`);
    // (7-4) 店の設定の鍵 2 つ（店長の役）と受付に効く事
    const setM = async (patch: string, keep = false) => res(await as(mgr.auid, "select public.set_store_mine_settings($1::uuid, $2::jsonb)", [A1, patch], keep));
    const bad = { d61: await setM('{"wish_off_deadline_days":61}'), hm: await setM('{"wish_off_deadline_hm":"21:15"}'), ty: await setM('{"wish_off_deadline_days":"5"}') };
    await c.query("savepoint ks"); const before2 = await wish(D2, "off"); const set2 = await setM('{"wish_off_deadline_days":0,"wish_off_deadline_hm":"23:30"}', true);
    const val = (await q("select settings_json -> 'wish_off_deadline_days' d, settings_json -> 'wish_off_deadline_hm' h from public.stores where id = $1", [A1]))[0]; const after2 = await wish(D2, "off"); await c.query("rollback to savepoint ks");
    check("sf(7-4) 店の設定の鍵：61 日は 'bad wish_off_deadline_days'・21:15 は 'bad wish_off_deadline_hm'・字の \"5\" は 'bad type'・0 日前 23:30 は入り（JSON の数と字）明後日の休みが既定では締切の後→通るに変わる",
      /bad wish_off_deadline_days/.test(bad.d61) && /bad wish_off_deadline_hm/.test(bad.hm) && /bad type/.test(bad.ty) && set2 === "ok" && val?.d === 0 && val?.h === "23:30" && /off deadline passed/.test(before2) && after2 === "ok", JSON.stringify({ bad, before2, set2, val, after2 }));
    // (7-5) 本人に見える行（SPEC 4 節）＝確定はいつの分でも見える（一度も公開していない期間の中でも）・今日以後の店の仮は見えない・今日より前の店の仮は見える・ほかの人の行は見えない
    await c.query("savepoint vis");
    await q("insert into public.shift_periods (org_id, store_id, start_date, end_date, status, created_by) values ($1, $2, $3::date, $4::date, 'open', $5::uuid)", [org, A1, D5, D10, mgr.uid]);
    const vC = await insS(c1, D6, "confirmed"), vP = await insS(c1, D5, "planned"), vY = await insS(c1, Dm1, "planned"), vO = await insS(c2, D6, "confirmed");
    const r1 = await as(c1u.auid, "select id::text id from public.shifts where id = any($1::uuid[])", [[vC, vP, vY, vO]]);
    const seen = new Set(r1.ok ? r1.rows.map((x) => String(x.id)) : []);
    const nul = (await q("select public.shift_day_visible_to_cast($1::uuid, $2::date, 'confirmed') a", [A1, D6]))[0].a;
    await c.query("rollback to savepoint vis");
    check("sf(7-5) 本人に見える行：未公開の期間の 6 日後の確定は見える・5 日後の店の仮は見えない・昨日の店の仮は見える・ほかの人の確定は見えない・auth が無い時の関数は false",
      r1.ok && seen.has(vC) && !seen.has(vP) && seen.has(vY) && !seen.has(vO) && nul === false, `${r1.ok ? [...seen].length : res(r1)}・${String(nul)}`);
    // (7-6) 2 店目へ写す（オーナーの役）：A1 の 2 鍵が A2 に写る
    await c.query("savepoint cp");
    await q("update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) || '{\"wish_off_deadline_days\":5,\"wish_off_deadline_hm\":\"20:30\"}'::jsonb where id = $1", [A1]);
    await q("update public.stores set settings_json = coalesce(settings_json, '{}'::jsonb) - 'setup_done' - 'wish_off_deadline_days' - 'wish_off_deadline_hm' where id = $1", [A2]);
    const cp = await as(own.auid, "select public.store_copy_settings($1::uuid, $2::uuid, array['settings'])::text j", [A1, A2], true);
    const cv = (await q("select settings_json -> 'wish_off_deadline_days' d, settings_json -> 'wish_off_deadline_hm' h from public.stores where id = $1", [A2]))[0];
    await c.query("rollback to savepoint cp");
    check("sf(7-6) 2 店目へ写す（store_copy_settings・settings）：A1 の締切の 2 鍵（5 日前 20:30）が A2 に写る", cp.ok && cv?.d === 5 && cv?.h === "20:30", `${res(cp)}・${JSON.stringify(cv)}`);
  } finally {
    await c.query("rollback").catch(() => undefined);
    const fn1 = (await q("select count(*)::int n from pg_proc where pronamespace = 'public'::regnamespace"))[0].n as number;
    console.log(`[教訓128] pg_proc(public) after = ${fn1}`);
    check("sf(7-7) 関数の数は前後で同じ（材料は取引の中だけ）", fn0 === fn1, `${fn0}→${fn1}`);
    await c.end();
  }
}
entries().catch((e) => fails.push("(1-1) 台本のエラー " + (e as Error).message)).then(dbPart).catch((e) => fails.push("(7) 台本のエラー " + (e as Error).message)).finally(() => {
  if (fails.length) { console.error(`verify:nox-shift-flow-589 FAIL ${fails.length}（pass ${pass}）`); for (const f of fails) console.error(" - " + f); process.exit(1); }
  console.log(`verify:nox-shift-flow-589 OK ${pass} checks（裁定589・590＝確定の知らせ・本人の締切・店の鍵 2 つ・写す名簿・束 H と期間・公開が無い・崩れ 2 つ／(B) 0277 の DB の段）`);
});
