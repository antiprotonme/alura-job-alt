import { NextRequest, NextResponse } from "next/server";
import { DisciplineKey, SPECIALISTS } from "../../../lib/oficio-data";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const discipline = (searchParams.get("discipline") || "all") as DisciplineKey;
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const maxRate = Number(searchParams.get("maxRate") || "0");

  const filtered = SPECIALISTS.filter((s) => {
    const matchDisc = discipline === "all" || s.discipline === discipline;
    const matchQ = !q || s.keywords.toLowerCase().includes(q) || s.name.toLowerCase().includes(q);
    const numericRate = Number(s.rate.replace(/[^0-9]/g, "")) || 0;
    const matchRate = !maxRate || numericRate <= maxRate;
    return matchDisc && matchQ && matchRate;
  });

  return NextResponse.json({ specialists: filtered, total: filtered.length });
}
