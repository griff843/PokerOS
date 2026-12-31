import { NextResponse } from "next/server";
import { z } from "zod";
import { submitRep } from "../../../../lib/coach-server";

const SubmissionSchema = z.object({
  attemptId: z.string().uuid(),
  dayKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  drillId: z.string().min(1),
  suitShift: z.number().int().min(0).max(3),
  action: z.string().min(1),
  reasonId: z.string().min(1),
  confidence: z.enum(["not_sure", "pretty_sure", "certain"]),
  elapsedMs: z.number().nonnegative(),
  mistakeId: z.string().nullable(),
  teachBack: z.string().max(4000).nullable(),
});

export async function POST(request: Request) {
  const parsed = SubmissionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid rep." }, { status: 400 });
  }
  try {
    return NextResponse.json(submitRep(parsed.data), { status: 201 });
  } catch (error) {
    console.error("Failed to save rep:", error);
    return NextResponse.json({ error: "That rep was not saved." }, { status: 500 });
  }
}
