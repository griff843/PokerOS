"use client";

import { stableShuffle, tagLabel, VALID_TAGS, type RuleTag } from "@poker-coach/core/browser";
import type { TableSimDrill } from "@/lib/drill-schema";

const CHOICES = 7;

/** Every scored tag for this spot, plus stable distractors, so full marks are always reachable. */
function tagChoices(drill: TableSimDrill): RuleTag[] {
  const answers = [drill.answer, ...Object.values(drill.answer_by_pool ?? {})];
  const scored = [...new Set(answers.flatMap((answer) => answer?.required_tags ?? []))] as RuleTag[];
  const others = stableShuffle(VALID_TAGS.filter((tag) => !scored.includes(tag)), drill.drill_id);
  return stableShuffle([...scored, ...others.slice(0, Math.max(2, CHOICES - scored.length))], `${drill.drill_id}:order`);
}

interface TagSelectorProps {
  drill: TableSimDrill;
  selectedTags: string[];
  onToggleTag: (tag: string) => void;
}

export function TagSelector({ drill, selectedTags, onToggleTag }: TagSelectorProps) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-gray-500">
          Trigger
        </p>
        <p className="text-xs text-gray-500">Mark the cue you anchored on</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {tagChoices(drill).map((id) => {
          const selected = selectedTags.includes(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => onToggleTag(id)}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                selected
                  ? "bg-emerald-500/16 text-emerald-100 ring-1 ring-emerald-400/40"
                  : "bg-black/25 text-gray-400 ring-1 ring-white/6 hover:text-gray-200 hover:ring-white/12"
              }`}
            >
              {tagLabel(id)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
