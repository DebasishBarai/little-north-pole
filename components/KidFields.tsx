import type { ReactNode } from "react";
import { Kid, KidDetails, LIMITS } from "@/lib/letter";

export type FieldDef = { key: keyof KidDetails; label: (name: string) => string; examples: string[]; hint?: string; optional?: boolean; half?: boolean };

// Friendly examples shown as placeholders. Each child gets a different one so siblings don't look copied.
export const DETAIL_INPUTS: FieldDef[] = [
  {
    key: "deed",
    label: (n) => `One good thing ${n} did this year`,
    examples: ["helped Grandma carry the groceries", "shared a favorite toy with a new friend", "was brave at the doctor's office", "helped set the table every night"],
    hint: "Write it the way Santa would say it to them. Start with a word like helped, shared, tried or was brave.",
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
