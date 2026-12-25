"use client";
// ★スマホだけの便（0367）: 今の店の「打刻する所」を字の辞書に入れる（描かない）。値が替わったら入れ直す。
import { useEffect } from "react";
import { setOffDutyWhere, type OffDutyWhere } from "@/lib/nox/punch/self-only";

export default function OffDutyWhereMark({ where }: { where: OffDutyWhere }) {
  useEffect(() => { setOffDutyWhere(where); return () => setOffDutyWhere("device"); }, [where]);
  return null;
}
