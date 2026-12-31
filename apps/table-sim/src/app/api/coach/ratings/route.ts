export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { loadRatings } from "../../../../lib/coach-server";

export function GET() {
  try {
    return NextResponse.json({ ratings: loadRatings() });
  } catch (error) {
    console.error("Failed to load ratings:", error);
    return NextResponse.json({ error: "Could not load your ratings." }, { status: 500 });
  }
}
