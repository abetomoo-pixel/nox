"use client";

// ★便 W-10 #10（2026-10-26・0186 起草＝フラグ MIG_0186_APPLIED の間だけ mount）: 特別営業日・臨時休業＝日付ごとに曜日の設定より優先。
//   store_special_days（店×日付で 1 行）・set_store_special_day／remove_store_special_day（owner／manager 自店）。シフトの定休日判定と予約の定休日判定も同じ表を見る（0186）。
import TimeInput from "@/components/ui/time-input"; // ★便 M5b M-51: 時刻欄の共通部品（時計アイコン・時と分を選ぶ・翌の表示）
import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import DatePicker from "@/components/ui/date-picker"; // ★日付の欄の便（12/26）
import * as t from "@/lib/nox/ui/theme";
import { Message } from "@/components/ui/toast";
import { specialDayLineOf, specialDayErrorOf, priceDowChoicesOf, DOW_JA, type SpecialDay } from "@/lib/nox/business-hours-special";
import { mig0201dOn } from "@/lib/nox/rules-0175/flag"; // ★0201d（裁定478）: 料金の曜日・過去の日と卓がある日は消せない
import { errJa } from "@/lib/nox/errors"; // ★裁定467（M-126）: 利用者向けの文言は辞書 1 本
import { bizToday, cutoffHmOf } from "@/lib/nox/jst-today"; // ★#82: 営業日の今日
import { bizDateRange } from "@/lib/nox/biz-date"; // ★#82: 営業日の窓

export default function SpecialDaysPanel({ storeId, editable }: { storeId: string; editable: boolean }) {
  const [rows, setRows] = useState<SpecialDay[]>([]);
  const [day, setDay] = useState("");
  const [kind, setKind] = useState<"closed" | "open">("closed");
  const [openHm, setOpenHm] = useState("20:00");
  const [closeHm, setCloseHm] = useState("26:00");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [priceDow, setPriceDow] = useState<number | null>(null); // ★0201d: 特別営業の料金の曜日（既定の選択なし＝null＝その日の曜日）
  const [dowChoices, setDowChoices] = useState<number[]>([]);
  const [lockedDays, setLockedDays] = useState<Set<string>>(new Set()); // ★0201d: 卓がある日（今日の営業日だけ・消すを出さない）

  const load = useCallback(async () => {
    if (!storeId) return;
    // ★#82: 「今日以降」の今日＝店の切替時刻で数えた営業日（暦の 0 時で切ると、0 時〜切替時刻の間は前の営業日の行が一覧から消えていた）
    const { data: st } = await createClient().from("stores").select("settings_json").eq("id", storeId).maybeSingle();
    const cutoff = cutoffHmOf((st as { settings_json?: unknown } | null)?.settings_json);
    const today = bizToday(cutoff);
    const { data } = await createClient().from("store_special_days").select(mig0201dOn() ? "day, kind, open_hm, close_hm, note, price_dow" : "day, kind, open_hm, close_hm, note").eq("store_id", storeId).gte("day", today).order("day");
    setRows((data ?? []) as unknown as SpecialDay[]);
    if (mig0201dOn() && ((data ?? []) as unknown as { day: string }[]).some((r) => r.day === today)) {
      // ★0201d: 今日の行＝卓が 1 つでもあれば消せない（server の store_day_has_checks が権威・ここは表示だけ）・★#82: 窓は営業日の窓（切替時刻〜翌日の切替時刻＝server の biz_date_of と同じ切り方）
      const win = bizDateRange(today, cutoff);
      const { count } = await createClient().from("checks").select("id", { count: "exact", head: true }).eq("store_id", storeId).gte("started_at", win.startIso).lt("started_at", win.endIso);
      setLockedDays(new Set((count ?? 0) > 0 ? [today] : []));
    } else setLockedDays(new Set());
    // ★便 M5b M-51 追補 2: 時刻の初期値＝店の営業時間（最初の営業曜日の開始／終了・閉店が開店以前なら翌日＝24 時超の形）。固定の 20:00〜26:00 をやめる
    const { data: bh } = await createClient().from("store_business_hours").select("dow, is_closed, open_hm, close_hm").eq("store_id", storeId).order("dow");
    const r = ((bh ?? []) as { is_closed: boolean; open_hm: string | null; close_hm: string | null }[]).find((x) => !x.is_closed && x.open_hm && x.close_hm);
    setDowChoices(priceDowChoicesOf((bh ?? []) as { dow: number; is_closed: boolean }[]));
    if (r) { const o = r.open_hm!.slice(0, 5), c = r.close_hm!.slice(0, 5); setOpenHm(o); setCloseHm(c <= o ? `${String(Number(c.slice(0, 2)) + 24).padStart(2, "0")}:${c.slice(3, 5)}` : c); }
  }, [storeId]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    const e = specialDayErrorOf({ day, kind, open_hm: openHm, close_hm: closeHm });
    if (e) { setMsg({ kind: "error", text: e }); return; }
    setBusy(true); setMsg(null);
    const { error } = await createClient().rpc("set_store_special_day", { p_store_id: storeId, p_day: day, p_kind: kind, p_open_hm: kind === "open" ? openHm : null, p_close_hm: kind === "open" ? closeHm : null, p_note: note.trim() || null, ...(mig0201dOn() ? { p_price_dow: kind === "open" ? priceDow : null } : {}) });
    setBusy(false);
    if (error) { setMsg({ kind: "error", text: /forbidden/.test(errJa(error.message)) ? "権限がありません（店長・管理者のみ）" : errJa(error.message) }); return; }
    setMsg({ kind: "success", text: `${day} を${kind === "closed" ? "臨時休業" : "臨時営業"}にしました` }); setDay(""); setNote(""); setPriceDow(null);
    await load();
  }
  async function remove(d: string) {
    if (!confirm(`${d} の臨時営業・臨時休業を消して曜日の設定に戻しますか？`)) return;
    setBusy(true);
    const { error } = await createClient().rpc("remove_store_special_day", { p_store_id: storeId, p_day: d });
    setBusy(false);
    setMsg(error ? { kind: "error", text: errJa(error.message) } : { kind: "success", text: `${d} を曜日の設定に戻しました` });
    await load();
  }

  return (
    <section className="nox-cardtop" style={t.card} data-special-days="1">
      <h2 style={{ fontSize: 15, fontWeight: 800, margin: "0 0 2px" }}>臨時営業・臨時休業</h2>{/* ★2026-11-22（相談役 17:50 の 3）: 言葉を「臨時営業」「臨時休業」にそろえた（DB の名前は変えない） */}
      <p style={{ fontSize: 11, color: "var(--v2-muted)", margin: "0 0 10px" }}>日付ごとの設定は曜日の設定より優先します（シフトの定休日・予約の受付も同じ）</p>
      {rows.length === 0 ? <p style={{ ...t.sub, margin: "0 0 10px" }}>今日以降の臨時営業・臨時休業はありません。</p> : (
        <ul style={{ listStyle: "none", padding: 0, margin: "0 0 10px", display: "grid", gap: 6 }}>
          {rows.map((r) => (
            <li key={r.day} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }} data-special-day={r.day}>
              <span className="num">{specialDayLineOf(r)}</span>
              {editable && !(mig0201dOn() && lockedDays.has(r.day)) && <button type="button" style={{ ...t.btnGhost, ...t.btnSm, marginLeft: "auto" }} disabled={busy} onClick={() => void remove(r.day)}>消す</button>}
              {editable && mig0201dOn() && lockedDays.has(r.day) && <span style={{ fontSize: 11, color: "var(--v2-muted)", marginLeft: "auto" }} data-special-day-locked="1">卓があるため変更できません</span>}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end" }}>
            <label className="nox-spday-f" style={t.fieldLabel}>日付<br /><DatePicker value={day} onChange={setDay} width="100%" ariaLabel="臨時営業・臨時休業の日付" testId="special-day" /></label>
            <div className="nox-seg" role="group" aria-label="設定内容">
              {([["closed", "臨時休業"], ["open", "臨時営業"]] as const).map(([k, l]) => <button key={k} type="button" className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{l}</button>)}
            </div>
            {kind === "open" && (
              <>
                <label style={t.fieldLabel}>開店<TimeInput value={openHm} onChange={setOpenHm} maxHour={23} style={{ ...t.input, maxWidth: 100 }} ariaLabel="開店" /></label>
                <label style={t.fieldLabel}>閉店<TimeInput value={closeHm} onChange={setCloseHm} style={{ ...t.input, maxWidth: 100 }} ariaLabel="閉店" /></label>
              </>
            )}
            {kind === "open" && mig0201dOn() && (/* ★0201d（裁定478）: 料金は何曜日と同じ（定休でない曜日・既定の選択なし＝その日の曜日） */
              <div style={t.fieldLabel} data-special-price-dow="1">料金は何曜日と同じ<br />
                <div className="nox-seg" role="group" aria-label="料金の曜日">
                  {dowChoices.map((d) => <button key={d} type="button" className={priceDow === d ? "on" : ""} onClick={() => setPriceDow(priceDow === d ? null : d)}>{DOW_JA[d]}</button>)}
                </div>
                <div style={{ fontSize: 11, color: "var(--v2-muted)" }}>{priceDow === null ? "選ばない＝その日の曜日の料金" : `${DOW_JA[priceDow]}曜の料金で計算します`}</div>
              </div>
            )}
            <label className="nox-spday-f" style={t.fieldLabel}>名称・理由<br /><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={100} placeholder="例: 年末年始" style={t.input} /></label>
          </div>
          <div className="nox-actions" style={{ marginTop: 10 }}>{/* ★便 BTN（裁定242） */}
            <button type="button" style={{ ...t.btnGold, ...t.btnSm }} disabled={busy || !day} onClick={() => void save()} data-special-day-save="1">保存する</button>
          </div>
        </>
      )}
      {msg && <div style={{ marginTop: 8 }}><Message kind={msg.kind}>{msg.text}</Message></div>}
    </section>
  );
}
