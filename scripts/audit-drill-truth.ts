/**
 * Says how far each drill's answer can be trusted, and why.
 *
 *   pnpm audit:truth                 every drill in content/drills
 *   pnpm audit:truth <file> --gate   fail unless every drill in the file can be dealt
 */
import fs from "node:fs";
import path from "node:path";
import { assessDrillTruth, type DrillTruth } from "../packages/core/src/drill-truth";
import { CanonicalDrillsFileSchema, type CanonicalDrill } from "../packages/core/src/schemas";
import { shiftSuits, SUIT_SHIFT_COUNT } from "../packages/core/src/suit-variants";

const args = process.argv.slice(2).filter((arg) => arg !== "--");
const gate = args.includes("--gate");
const target = path.resolve(args.find((arg) => !arg.startsWith("--")) ?? "content/drills");
const files = fs.statSync(target).isDirectory()
  ? fs.readdirSync(target).filter((file) => file.endsWith(".json")).sort().map((file) => path.join(target, file))
  : [target];

function problems(drill: CanonicalDrill, truth: DrillTruth): string[] {
  const found = truth.servable ? [] : [truth.detail];
  const prompt = drill.diagnostic_prompts?.[0];
  const right = prompt?.options?.filter((option) => option.matches_expected).length ?? 0;
  if (right !== 1) found.push(`The reason question has ${right} right answers. It needs exactly one.`);
  if (!drill.coaching_context?.common_mistake) found.push("No common mistake recorded.");
  for (let shift = 1; shift < SUIT_SHIFT_COUNT; shift += 1) {
    const tier = assessDrillTruth(shiftSuits(drill, shift)).tier;
    if (tier !== truth.tier) found.push(`Changing suits turns it from ${truth.tier} to ${tier}.`);
  }
  return found;
}

let failed = 0;
const totals: Record<string, number> = {};
for (const file of files) {
  const drills = CanonicalDrillsFileSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
  const tiers: Record<string, number> = {};
  const notes: string[] = [];
  for (const drill of drills) {
    const truth = assessDrillTruth(drill);
    tiers[truth.tier] = (tiers[truth.tier] ?? 0) + 1;
    totals[truth.tier] = (totals[truth.tier] ?? 0) + 1;
    if (gate) {
      const found = problems(drill, truth);
      if (found.length) failed += 1;
      notes.push(...found.map((text) => `  ${drill.drill_id}: ${text}`));
    } else if (truth.issues.length) {
      notes.push(`  ${drill.drill_id} (${truth.tier}): ${truth.issues[0]}`);
    }
  }
  console.log(`${path.basename(file)}: ${JSON.stringify(tiers)}`);
  if (notes.length) console.log(notes.join("\n"));
}
console.log(`Total: ${JSON.stringify(totals)}`);
if (gate) {
  console.log(failed ? `${failed} drills cannot be dealt yet.` : "Every drill can be dealt.");
  process.exit(failed ? 1 : 0);
}
