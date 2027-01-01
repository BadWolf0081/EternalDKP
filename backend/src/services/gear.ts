// Worn equipment shown on character pages, replaced as a whole by each upload.
import profiles, { db, ProfileError } from "./profiles.js";

const SLOTS = new Set([
  "Charm", "Ear1", "Head", "Face", "Ear2", "Neck", "Shoulders", "Arms", "Back", "Wrist1", "Wrist2", "Range", "Hands",
  "Primary", "Secondary", "Fingers1", "Fingers2", "Chest", "Legs", "Feet", "Waist", "Power Source", "Ammo",
]);
const MAX_AUG_SLOT = 10;

export interface GearSlot {
  slot: string;
  name: string | null;
  augments: string[];
}

const isName = (value: unknown): value is string =>
  typeof value === "string" && value.trim() === value && value.length > 0 && value.length <= 255 && !/\p{Cc}/u.test(value);

/** Returns null unless the body is a list of known slots, each used once, with at least one item. */
export function readSlots(input: unknown): GearSlot[] | null {
  if (!Array.isArray(input) || input.length > SLOTS.size) return null;
  const seen = new Set<string>();
  const slots: GearSlot[] = [];
  for (const entry of input) {
    const { slot, name, augments } = (entry ?? {}) as Record<string, unknown>;
    if (typeof slot !== "string" || !SLOTS.has(slot) || seen.has(slot)) return null;
    if (name !== null && !isName(name)) return null;
    if (!Array.isArray(augments) || augments.length > MAX_AUG_SLOT || !augments.every(isName)) return null;
    seen.add(slot);
    slots.push({ slot, name, augments });
  }
  return slots.some((s) => s.name) ? slots : null;
}

async function owns(discordId: string, character: string) {
  const { mainCharacter, alts } = await profiles.get(discordId);
  return [mainCharacter, ...alts].some((name) => name?.toLowerCase() === character.toLowerCase());
}

export async function getGear(character: string, discordId: string) {
  const rows = await db.characterGear.findMany({
    where: { nameKey: character.toLowerCase() }, orderBy: [{ slot: "asc" }, { augSlot: "asc" }],
  });
  const slots = new Map<string, GearSlot>();
  for (const row of rows) {
    const entry = slots.get(row.slot) ?? { slot: row.slot, name: null, augments: [] };
    if (row.augSlot === 0) entry.name = row.name;
    else entry.augments.push(row.name);
    slots.set(row.slot, entry);
  }
  return {
    slots: [...slots.values()],
    uploadedAt: rows[0]?.uploadedAt.toISOString() ?? null,
    canUpload: await owns(discordId, character),
  };
}

export async function saveGear(character: string, discordId: string, slots: GearSlot[]) {
  if (!(await owns(discordId, character))) {
    throw new ProfileError("You can only upload inventory for your own characters.");
  }
  const nameKey = character.toLowerCase();
  const uploadedAt = new Date();
  const data = slots.flatMap(({ slot, name, augments }) => [
    ...(name ? [{ augSlot: 0, name }] : []),
    ...augments.map((augment, index) => ({ augSlot: index + 1, name: augment })),
  ].map((row) => ({ ...row, nameKey, slot, uploadedBy: discordId, uploadedAt })));
  await db.$transaction([
    db.characterGear.deleteMany({ where: { nameKey } }),
    db.characterGear.createMany({ data }),
  ]);
}
