export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { loadToday } from "../../../../lib/coach-server";

const MAX_EXTRA = 60;

export function GET(req: NextRequest) {
  try {
    const extra = Number.parseInt(req.nextUrl.searchParams.get("extra") ?? "0", 10);
    return NextResponse.json(loadToday({ extra: Number.isFinite(extra) ? Math.min(MAX_EXTRA, Math.max(0, extra)) : 0 }));
  } catch (error) {
    console.error("Failed to load today:", error);
    return NextResponse.json({ error: "Could not load today's hands." }, { status: 500 });
  }
}
