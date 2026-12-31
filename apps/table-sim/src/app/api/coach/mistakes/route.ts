export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { loadMistakes } from "../../../../lib/coach-server";

export function GET() {
  try {
    return NextResponse.json({ mistakes: loadMistakes() });
  } catch (error) {
    console.error("Failed to load mistakes:", error);
    return NextResponse.json({ error: "Could not load your mistakes." }, { status: 500 });
  }
}
