import type { ReactNode } from "react";
import { Kid, KidDetails, LIMITS } from "@/lib/letter";

export type FieldDef = { key: keyof KidDetails; label: (name: string) => string; examples: string[]; hint?: string; optional?: boolean; half?: boolean };

// Friendly examples shown as placeholders. Each child gets a different one so siblings don't look copied.
export const DETAIL_INPUTS: FieldDef[] = [
  {
    key: "deed",
    label: (n) => `One good thing ${n} did this year`,
    examples: ["helped Grandma carry the groceries", "shared a favorite toy with a new friend", "were brave at the doctor's office", "helped set the table every night"],
    hint: "Pick an idea or write your own, the way Santa would write it to them: helped, shared, tried or were brave.",
  },
  {
    key: "wish",
    label: (n) => `What ${n} is wishing for`,
    examples: ["a sparkly purple bike with a bell", "a dinosaur that roars", "a big box of art supplies", "a telescope to look at the stars"],
  },
  { key: "age", label: () => "Age", examples: ["6", "4", "8", "5"], half: true, optional: true },
  { key: "pet", label: () => "Pet's name", examples: ["Biscuit", "Pickles", "Mittens", "Nugget"], half: true, optional: true },
  {
    key: "goal",
    label: () => "Something they're working on",
    examples: ["being brave at the dentist", "tying your own shoes", "reading a book before bed", "sharing your toys"],
    optional: true,
  },
  { key: "city", label: () => "Hometown", examples: ["Austin, Texas", "Leeds, England", "Toronto, Ontario", "Denver, Colorado"], optional: true },
];

export const cleanAge = (value: string) => value.replace(/\D/g, "").slice(0, 2);

export function FieldInput({
  f,
  kid,
  i,
  onChange,
  onFocus,
  children,
}: {
  f: FieldDef;
  kid: Kid;
  i: number;
  onChange: (key: keyof KidDetails, value: string) => void;
  onFocus?: () => void;
  children?: ReactNode;
}) {
  return (
    <label className={f.half ? "col-span-1" : "col-span-2"}>
      <span className="label text-pine-2">
        {f.label(kid.name || "your child")}
        {f.optional && <span className="ml-2 font-normal normal-case tracking-normal text-ink/45">optional</span>}
      </span>
      <input
        name={`${f.key}-${i}`}
        className="field"
        value={kid[f.key]}
        maxLength={LIMITS[f.key]}
        inputMode={f.key === "age" ? "numeric" : undefined}
        autoComplete="off"
        placeholder={`e.g. ${f.examples[i % f.examples.length]}`}
        required={!f.optional}
        onFocus={onFocus}
        onChange={(e) => onChange(f.key, f.key === "age" ? cleanAge(e.target.value) : e.target.value)}
      />
      {f.hint && <span className="mt-1.5 block text-[15px] italic leading-snug text-ink/60">{f.hint}</span>}
      {children}
    </label>
  );
}

// The good deed and wish start filled with one of these ideas, rotated by child so siblings differ.
// Tapping a chip swaps the field to that idea; the field stays editable.
export type IdeaKey = "deed" | "wish";
export const ideasFor = (key: IdeaKey) => DETAIL_INPUTS.find((f) => f.key === key)!.examples;
export const ideaFor = (key: IdeaKey, i: number) => {
  const list = ideasFor(key);
  return list[i % list.length];
};

export function IdeaChips({ ideaKey, value, onPick }: { ideaKey: IdeaKey; value: string; onPick: (idea: string) => void }) {
  const current = value.trim().toLowerCase();
  return (
    <div className="mt-2.5 flex flex-wrap gap-2" role="group" aria-label={ideaKey === "deed" ? "Good deed ideas" : "Wish ideas"}>
      {ideasFor(ideaKey).map((idea) => {
        const on = idea.toLowerCase() === current;
        return (
          <button
            key={idea}
            type="button"
            aria-pressed={on}
            onClick={() => onPick(idea)}
            className={`rounded-full border-2 px-3 py-1 text-left text-[14px] leading-snug transition ${
              on ? "border-pine-2 bg-pine-2 text-snow" : "border-ink/20 text-ink/75 hover:border-ink/50"
            }`}
          >
            {idea}
          </button>
        );
      })}
    </div>
  );
}
