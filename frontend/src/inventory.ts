export interface GearSlot {
  slot: string;
  name: string | null;
  augments: string[];
}

const SINGLE = ["Charm", "Head", "Face", "Neck", "Shoulders", "Arms", "Back", "Range", "Hands", "Primary",
  "Secondary", "Chest", "Legs", "Feet", "Waist", "Power Source", "Ammo"];
const PAIRED = ["Ear", "Wrist", "Fingers"];

/**
 * Reads the worn equipment from the file written by /outputfile inventory. Bags, bank and
 * everything else in the file are ignored, so they never leave the browser.
 */
export function parseInventory(text: string): GearSlot[] {
  const slots: GearSlot[] = [];
  const count = new Map<string, number>();
  let current: { location: string; entry: GearSlot } | undefined;
  for (const line of text.split(/\r?\n/)) {
    const [location, name] = line.split("\t");
    if (location.startsWith("General")) break;
    if (!name) continue;
    const item = name === "Empty" ? null : name.trim();
    const augment = /^(.+)-Slot\d+$/.exec(location);
    if (augment) {
      if (item && augment[1] === current?.location) current.entry.augments.push(item);
      continue;
    }
    if (!SINGLE.includes(location) && !PAIRED.includes(location)) continue;
    const seen = (count.get(location) ?? 0) + 1;
    count.set(location, seen);
    if (seen > (PAIRED.includes(location) ? 2 : 1)) continue;
    current = { location, entry: { slot: PAIRED.includes(location) ? `${location}${seen}` : location, name: item, augments: [] } };
    slots.push(current.entry);
  }
  return slots.some((slot) => slot.name) ? slots : [];
}
