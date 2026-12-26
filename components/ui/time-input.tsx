"use client";

// ★便 M5b M-51（2026-11-02）: 時刻入力の共通部品＝正本 docs/handoff/mock/setup_v5.html の time 欄（時計アイコン付き・ダーク配色・48px）。
//   押すと時と分を選ぶ小窓が開く。小窓の欄に 26:00／2600 と打っても受け付ける（0〜47 時）。
//   表示は「翌02:00」（24 時以上）。after（開始の時刻）を渡すと、選んだ時刻が開始より前なら翌日として +24 時で返す＝保存する値の形（26:00）は変えない（変換は部品の中）。
//   値と表示の純関数は lib/nox/time/hhmm.ts（hmLabelOf／hmPickOf）と lib/nox/time/picker.ts（timePickerHoursOf 等）。RPC・意味づけは呼び出し側。
// ★M-145（2026-11-10 夜便・Agoora 要望）: ①開いたら今の値の時・分へ自動スクロールして真ん中で強調（空なら営業開始＝startAt）②時の列は営業日の順（切替時刻 dayStart から・翌は「翌」）
//   ③上部に「営業開始」「営業終了」のボタン（startAt／closeAt を渡したときだけ・押すと即入る）④開く向きは画面の空きで自動（下に入らなければ上・375 で切れない）
//   ⑤直接入力（26:00）は残す・キーボードの上下で時・分・Enter で決定 ⑥分の列は 15 分刻み（00／15／30／45）＝全画面で同じ（step は互換のため受けるが使わない）
//   ⑦列に無い分の値（20:20 など）は分の列を強調せず、入力欄にその値を出す。
//   ★旧版の不具合も直す＝正規表現の \d が d に化けていた 2 か所（after より前に「翌」が付かない・空のとき営業開始の時を選べない）。
// ★相談役 11/26 夜便 N の N1（2026-11-26）: 小窓が次のカードの「うしろ」に隠れた＝原因は重なり順（z-index）ではなく、カード（t.card）の overflow:hidden が
//   absolute の小窓をカードの下の端で切っていた（モーダルの中身の overflow:auto も同じ）。小窓は画面に固定（position:fixed）で一番近い .nox-dark の直下へ portal＝
//   どのカード・表・モーダルの中でも切れない（色の変数は .nox-dark の下なので同じ配色）。位置は欄の箱から計算し、スクロールと画面の大きさの変化で付いていく。
//   N1-e: 空の欄の初めの位置＝開始の欄は営業開始・終了の欄は営業終了（lib/nox/time/hhmm-input.ts の timeAnchorOf・timeEdgeOf）。見せるだけ＝決定まで値は書かない。
//   N1-f: 下の直接入力は 2610・0930・930・全角（２６１０・２６：１０）も受ける（typedTimeOf）。受けられない値は赤い文で理由を出す（黙って捨てない・丸めない）。
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { hmLabelOf, hmPickOf, punchHmLabelOf } from "@/lib/nox/time/hhmm";
import { timeAnchorOf, timeEdgeOf, timePopPlaceOf, typedTimeOf } from "@/lib/nox/time/hhmm-input";
import { TIME_PICKER_MINUTES, timePickerHoursOf, timePickerValueOf } from "@/lib/nox/time/picker";
import { Message } from "./toast";
import { useStoreHours } from "./store-hours-context";
import { lockPageScroll } from "@/lib/nox/ui/page-lock";

type TimeInputProps = {
  /** "HH:MM"（0〜47 時）・空＝未入力 */
  value: string; onChange: (v: string) => void;
  /** 互換のため受ける（分の列は 15 分刻みで固定＝M-145） */
  step?: number;
  /** 開始の時刻。渡すと「開始より前に選んだ時刻」は翌日（+24 時）として返す */
  after?: string | null;
  /** 時の上限（当日だけの欄は 23） */
  maxHour?: number;
  disabled?: boolean; ariaLabel?: string; placeholder?: string; width?: number | string;
  /** 翌日の時刻に「翌」を付ける（既定 true） */
  nextDayMark?: boolean;
  /** ★言葉の便の直し 4: 打刻の時刻の欄＝切り替えを過ぎた値を「翌 07:00」と出す（値は 31:00 のまま） */
  punch?: boolean;
  /** 旧 HmInput／type=time からの置き換え用＝幅（width）と flex だけ使う */
  style?: CSSProperties; required?: boolean; autoFocus?: boolean; className?: string;
  /** 空のとき小窓で真ん中に置く時（店の営業開始）＝「営業開始」のボタンにもなる */
  startAt?: string | null;
  /** 「営業終了」のボタン（渡したときだけ） */
  closeAt?: string | null;
  /** 営業日の切替時刻（時の列はここから並べる・既定 06:00） */
  dayStart?: string | null;
  /** ★N1-e: 開始の欄か終了の欄か（空のときの初めの位置＝開始は営業開始・終了は営業終了）。渡さなければ after を渡している欄・名前に「終了」「閉店」がある欄を終了とみなす */
  edge?: "start" | "end";
};

export default function TimeInput(props: TimeInputProps) {
  const { value, onChange, after, maxHour = 47, disabled, ariaLabel, placeholder = "時刻を選ぶ", width, nextDayMark = true, style, startAt: startAtProp, closeAt: closeAtProp, dayStart: dayStartProp } = props;
  const sh = useStoreHours(); // ★M-145: 渡されていない営業開始・営業終了・切替時刻はシェルの店の値で補う
  const startAt = startAtProp ?? sh.open, closeAt = closeAtProp ?? sh.close, dayStart = dayStartProp ?? sh.cutoff;
  // ★N1-e: 空のとき真ん中に置く時刻（after は「渡したかどうか」で見る＝開始が空で after={undefined} の終了の欄も終了）
  const edge = timeEdgeOf({ edge: props.edge, hasAfter: Object.prototype.hasOwnProperty.call(props, "after"), ariaLabel: ariaLabel ?? placeholder });
  const anchor = timeAnchorOf({ edge, startAtProp, closeAtProp, shopOpen: sh.open, shopClose: sh.close });
  const w = width ?? style?.width ?? style?.maxWidth;
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [typed, setTyped] = useState("");
  const [typedErr, setTypedErr] = useState<string | null>(null);
  const [hour, setHour] = useState<number | null>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLSpanElement>(null);
  const hourCol = useRef<HTMLSpanElement>(null);
  const minCol = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { const tg = e.target as Node; if (box.current && !box.current.contains(tg) && !(pop.current && pop.current.contains(tg))) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }; // ★便 9 b（Agoora 12/17）: 小窓の Esc で窓まで閉じない（窓・下の窓・メニューは window で聞く＝document で止める）
    document.addEventListener("mousedown", off); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  // ★12/17（相談役 03:10・案 B）: 小窓を開いている間は後ろの画面を止める（webkit の 390・375 で小窓の列を回し切ると後ろが 491→3015 へ動き、小窓が画面の外へ出たまま開いていた）。
  //   止め方は窓の 4 つと同じ lockPageScroll（html と body の両方）・閉じたら元の値へ戻す。小窓の中の列は今まで通り回る。
  useEffect(() => {
    if (!open) return;
    const unlock = lockPageScroll();
    return unlock;
  }, [open]);
  // ★N1: 小窓は画面に固定＝欄の箱から置き場を計算（描く前に置く・スクロールと画面の大きさの変化で付いていく・小窓の中の列のスクロールは無視）
  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = box.current?.getBoundingClientRect(); if (!r) return;
      setPos(timePopPlaceOf(r, pop.current?.offsetWidth ?? 160, window.innerWidth, window.innerHeight, up, pop.current?.offsetHeight || undefined)); // ★便 8: 高さも渡して画面の中に収める（［決定］が外へ出ない）
    };
    place();
    const onScroll = (e: Event) => { if (pop.current && e.target instanceof Node && pop.current.contains(e.target)) return; place(); };
    window.addEventListener("scroll", onScroll, true); window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", place); };
  }, [open, up, host]);
  const cur = /^(\d{2}):(\d{2})$/.exec(value);
  const curH = cur ? Number(cur[1]) % 24 : null, curM = cur ? Number(cur[2]) : null;
  const startH = anchor && /^\d{1,2}:/.test(anchor) ? Number(anchor.split(":")[0]) % 24 : null; // ★N1-e: 空のときの初めの時（開始の欄＝営業開始・終了の欄＝営業終了）
  const selH = hour ?? curH;
  const hours = timePickerHoursOf(dayStart ?? "06:00", maxHour);
  const minutes = TIME_PICKER_MINUTES;
  const curMOnList = curM !== null && (minutes as readonly number[]).includes(curM);
  const selM = curMOnList ? curM : 0; // ★裁定595（12/8 小さい物）: 時を選び直しても分は前の値（列に無い値・空は 00）を選んだ色のまま＝前は時を替えると分の色が消えて未選択に見えた
  // ①開いたら選んでいる時・分（空なら営業開始）を列の真ん中へ
  useEffect(() => {
    if (!open) return;
    const center = (col: HTMLSpanElement | null) => { const el = col?.querySelector<HTMLElement>("button.on, button[data-center]"); if (col && el) col.scrollTop = el.offsetTop - col.clientHeight / 2 + el.clientHeight / 2; };
    center(hourCol.current); center(minCol.current);
  }, [open, selH]);
  const pick = (h: number, m: number) => { onChange(timePickerValueOf(h, m, after ?? null, maxHour, dayStart ?? "06:00")); setOpen(false); setHour(null); };
  // 打った値: 24 時以上（26:00）はそのまま・24 時未満は選んだときと同じ規則（開始より前なら翌日）
  // ★N1-f: 2610／0930／930／全角も受ける・受けられない値は理由を赤で出す（値は書かない・小窓は開いたまま）
  const commitTyped = () => {
    const r = typedTimeOf(typed, maxHour);
    if (r.kind === "empty") { setTypedErr("時刻を入れてください（例 2610・26:10）"); return; }
    if (r.kind === "bad") { setTypedErr(r.err); return; }
    setTypedErr(null);
    if (r.h >= 24) { onChange(r.value); setOpen(false); } else { onChange(hmPickOf(r.h, r.m, after ?? null, maxHour)); setOpen(false); setHour(null); }
  };
  const am = after ? /^(\d{1,2}):(\d{2})/.exec(after) : null;
  const beforeAfter = !!cur && !!am && Number(cur[1]) < 24 && Number(cur[1]) * 60 + Number(cur[2]) < (Number(am[1]) % 24) * 60 + Number(am[2]);
  const label = value ? (nextDayMark ? (beforeAfter ? `${Number(cur![1]) + 24}:${cur![2]}` : props.punch ? punchHmLabelOf(value, dayStart) : hmLabelOf(value)) : value) : placeholder; // ★日付の欄の便（12/26）: 空の時は欄の字か「時刻を選ぶ」。前は店の開店時刻を薄く出し、入っているように見えた（小窓の初めの位置は今のまま＝anchor）
  const openPop = () => {
    // ④開く向き＝下に 330px 入らず上の方が広ければ上
    const r = box.current?.getBoundingClientRect(); const below = r ? window.innerHeight - r.bottom : 999; const above = r ? r.top : 0;
    setUp(below < 330 && above > below);
    setHost((box.current?.closest(".nox-dark") as HTMLElement | null) ?? document.body); // ★N1: 小窓の置き場＝一番近い .nox-dark（配色の変数を引き継ぐ）・無ければ body
    setOpen((o) => !o); setTyped(value && !curMOnList ? value : ""); setTypedErr(null); setHour(curH ?? startH);
  };
  const onKey = (e: React.KeyboardEvent) => {
    // ⑤キーボード＝上下で時（Shift で分）・Enter で決定
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Enter") return;
    if ((e.target as HTMLElement).tagName === "INPUT") return;
    e.preventDefault();
    const h0 = selH ?? startH ?? hours[0].h;
    if (e.key === "Enter") { pick(h0, curMOnList && curM !== null ? curM : 0); return; }
    const i = hours.findIndex((x) => x.h === h0); const ni = Math.max(0, Math.min(hours.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    setHour(hours[ni].h);
  };
  return (
    <span ref={box} className="nox-time" style={{ width: w, flex: style?.flex }} data-time-input="1">
      <button type="button" className="nox-time-btn num" disabled={disabled} aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open} data-empty={value ? undefined : "1"} onClick={openPop}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
        <span>{label}</span>
      </button>
      {open && host && createPortal(
        <span ref={pop} className={`nox-time-pop is-fixed${up ? " up" : ""}`} role="dialog" aria-label={`${ariaLabel ?? "時刻"}を選ぶ`} data-time-pop="1" data-time-edge={edge} tabIndex={-1} onKeyDown={onKey}
          style={pos ? { left: pos.left, top: pos.top ?? "auto", bottom: pos.bottom ?? "auto" } : { visibility: "hidden" }}>
          {(startAt || closeAt) && (
            <span className="nox-time-quick" data-time-quick="1">
              {startAt && Number(startAt.slice(0, 2)) <= maxHour && <button type="button" onClick={() => { onChange(startAt); setOpen(false); }}>営業開始</button>}
              {closeAt && Number(closeAt.slice(0, 2)) <= maxHour && <button type="button" onClick={() => { onChange(closeAt); setOpen(false); }}>営業終了</button>}
            </span>
          )}
          <span className="nox-time-cols">
            <span ref={hourCol} className="nox-time-col" aria-label="時" data-time-hours={hours.length}>{hours.map(({ h, next }) => (
              <button key={`${next ? "n" : "d"}${h}`} type="button" className={`num${selH === h ? " on" : ""}`} data-center={selH === null && startH === h ? "1" : undefined} onClick={() => setHour(h)}>{String(next ? h + 24 : h).padStart(2, "0")}</button>
            ))}</span>
            <span ref={minCol} className="nox-time-col" aria-label="分" data-time-minutes={minutes.length}>{minutes.map((m) => (
              <button key={m} type="button" className={`num${selH !== null && selM === m ? " on" : ""}`} data-time-min-on={selH !== null && selM === m ? "1" : undefined} disabled={selH === null} onClick={() => { if (selH !== null) pick(selH, m); }}>{String(m).padStart(2, "0")}</button>
            ))}</span>
          </span>
          <span className="nox-time-type">
            <input value={typed} inputMode="numeric" placeholder="例 26:00" aria-label="時刻を入力" className="num" aria-invalid={typedErr ? true : undefined}
              style={typedErr ? { borderColor: "var(--bad)" } : undefined}
              onChange={(e) => { setTyped(e.target.value); setTypedErr(null); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commitTyped(); } }} />
            <button type="button" onClick={commitTyped}>決定</button>
          </span>
          {typedErr && <Message kind="error" style={{ margin: 0, padding: "6px 8px", fontSize: 12, width: 0, minWidth: "100%", boxSizing: "border-box" }}>{typedErr}</Message>}
        </span>,
        host,
      )}
    </span>
  );
}
