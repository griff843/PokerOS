import { NextResponse } from "next/server";
import { z } from "zod";
import { gradeExplanation } from "../../../../lib/coach-server";

const GradeSchema = z.object({ attemptId: z.string().uuid(), matched: z.boolean() });

export async function POST(request: Request) {
  const parsed = GradeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid grade." }, { status: 400 });
  }
  try {
    return NextResponse.json(gradeExplanation(parsed.data.attemptId, parsed.data.matched));
  } catch (error) {
    console.error("Failed to grade explanation:", error);
    return NextResponse.json({ error: "That grade was not saved." }, { status: 500 });
  }
}
