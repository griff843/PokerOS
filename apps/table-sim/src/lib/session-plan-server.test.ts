import path from "node:path";
import { describe, expect, it } from "vitest";
import { readCanonicalDrillsFromDirectory } from "../../../../packages/core/src/drills";
import { createTableSimSessionPlan } from "./session-plan-server";

describe("createTableSimSessionPlan", () => {
  it("deals hands on day one, before there is any history to plan from", () => {
    const drills = readCanonicalDrillsFromDirectory(path.resolve(__dirname, "../../../../content/drills"));
    const plan = createTableSimSessionPlan({
      request: { count: 10, reviewRatio: 0.5, activePool: "baseline" },
      inputs: { drills, attempts: [], srs: [], now: new Date("2027-01-04T18:00:00.000Z") },
    });
    expect(plan.drills).toHaveLength(10);
  });
});
