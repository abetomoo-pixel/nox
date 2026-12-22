"use client";

// ★便 B M-70（2026-11-04）: 延長シミュレーションの表＝延長回数／終了時刻／加算／合計（税サ込）（人数割りの店は 1 人あたり）。
//   会計タブ「時間料金」の枠と、操作バー「見積」のポップオーバー（注文・指名・席タブからも同じ表）で同じ部品。計算は lib/nox/register/ext-estimate.ts（表示だけ）。
import * as t from "@/lib/nox/ui/theme";
import HelpQ from "@/components/nox/help/help-q"; // ★字の便 2
import { extEstimateEndLabelOf, extPer30Of, extPer30TextOf, type ExtEstimatePattern, type ExtEstimateRow } from "@/lib/nox/register/ext-estimate"; // ★M-83: 30 分あたり

const yen = (n: number) => `¥${n.toLocaleString("en-US")}`;

/** ★Agoora 指摘（2026-11-04 20:59）: 延長パターンごと（平日通常／週末通常／VIP 延長…）に 1 表。今の既定パターンは「適用中」の印 */
export default function ExtEstimateTable({ patterns, startedAtMs, units, cutoffHm, note = true }: {
  patterns: readonly ExtEstimatePattern[]; startedAtMs: number; units: number; /** ★言葉の便: 営業日の切り替え */ cutoffHm: string; note?: boolean;
}) {
  return (
    <div data-ext-estimate={patterns.length} style={{ display: "grid", gap: 10 }}>
      {patterns.map((p) => <PatternTable key={p.key} p={p} startedAtMs={startedAtMs} units={units} cutoffHm={cutoffHm} />)}
      {note && <p style={{ margin: 0 }} data-ext-estimate-note="1"><HelpQ spot="check.ext_estimate" /></p>}{/* ★字の便 2: 説明は［？］NX-0150 へ */}
    </div>
  );
}

function PatternTable({ p, startedAtMs, units, cutoffHm }: { p: ExtEstimatePattern; startedAtMs: number; units: number; cutoffHm: string }) {
  const rows: readonly ExtEstimateRow[] = p.rows;
  const perPerson = rows.some((r) => r.perPerson !== null);
  return (
    <div data-ext-estimate-pattern={p.key} data-ext-estimate-current={p.current ? "1" : "0"} style={{ display: "grid", gap: 4 }}>
      <p style={{ margin: 0, fontSize: 14, display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
        <b>{p.label}</b>
        {p.current && <span className="nox-stpill ok" data-ext-estimate-pill="current">適用中</span>}{!p.current && p.isDefault && <span className="nox-stpill" data-ext-estimate-pill="default">既定</span>}
        <span style={t.sub}>延長 <span className="num">{yen(p.extAmount * Math.max(1, units))}</span> / {p.extMin}分{units > 1 ? `（${yen(p.extAmount)}×${units}名）` : ""}</span>
        <span style={t.sub} className="num" data-ext-estimate-per30={extPer30Of(p.extAmount, p.extMin)}>{extPer30TextOf(p.extAmount, p.extMin, units > 1 || perPerson)}</span>{/* ★M-83（裁定454 の 4）: 単位が違うパターンを同じ尺で */}
      </p>
      <table className="nox-table nox-extest-table" style={{ width: "100%" }}>
        <thead><tr><th>延長回数</th><th>終了時刻</th><th className="num" style={{ textAlign: "right" }}>加算</th><th className="num" style={{ textAlign: "right" }}>合計（税サ込）</th>{perPerson && <th className="num" style={{ textAlign: "right" }}>1 人あたり</th>}</tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n} data-ext-estimate-row={r.n} data-ext-estimate-total={r.total}>
              <td className="num">{r.n} 回目</td>
              <td className="num">{extEstimateEndLabelOf(r.endAtMs, startedAtMs, cutoffHm)}</td>
              <td className="num">+{yen(r.add)}</td>
              <td className="num" style={{ fontWeight: 800 }}>{yen(r.total)}</td>
              {perPerson && <td className="num">{r.perPerson !== null ? yen(r.perPerson) : "—"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {/* ★見やすさ 1 の後半（相談役 12/18 10:02 の A）: 390 では表をやめ、1 回ぶんを 1 段に積む（「2 回目 22:00 まで」「＋¥35,000」「合計 ¥…」・数と単位は折らない）。表と同じ行・同じ値（CSS で幅により片方だけ出す） */}
      <ol className="nox-extest-list" data-ext-estimate-list={rows.length}>
        {rows.map((r) => (
          <li key={r.n} data-ext-estimate-srow={r.n}>
            <span className="num w">{r.n} 回目 {extEstimateEndLabelOf(r.endAtMs, startedAtMs, cutoffHm)} まで</span>
            <span className="num a">＋{yen(r.add)}</span>
            <span className="num t">合計 {yen(r.total)}{perPerson && r.perPerson !== null ? `（1 人 ${yen(r.perPerson)}）` : ""}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
