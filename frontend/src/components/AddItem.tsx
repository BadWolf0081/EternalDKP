import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";
import { newKey } from "./RaidUpload";

interface Options {
  characters: string[];
  items: { name: string; price: string | null; isBase: boolean }[];
}

const DISCOUNTS = [35, 65];

// Display only; the server works out the charge.
export const charged = (base: string, discount: number) =>
  (Math.round((Math.round(Number(base) * 10_000) * (100 - discount)) / 100) / 10_000).toFixed(2);

/** The only exact or single partial match for what has been typed. */
function match(options: string[], typed: string): string | undefined {
  const wanted = typed.trim().toLowerCase();
  if (!wanted) return undefined;
  const found = options.filter((option) => option.toLowerCase().includes(wanted));
  return found.find((option) => option.toLowerCase() === wanted) ?? (found.length === 1 ? found[0] : undefined);
}

export function AddItem({ raidId }: { raidId: string }) {
  const [options, setOptions] = useState<Options>({ characters: [], items: [] });
  const [raidName, setRaidName] = useState("");
  const [character, setCharacter] = useState("");
  const [itemName, setItemName] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [discount, setDiscount] = useState(0);
  const [entryKey, setEntryKey] = useState(newKey);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get("/auth/admin/loot-options").then(setOptions, (err) => setError(err.message));
    get(`/api/history/raids/${raidId}`).then(
      ({ raid }) => setRaidName(`${raid.event ?? "Unknown event"} — ${new Date(raid.raidedAt * 1000).toLocaleDateString()}`),
      (err) => setError(err.message),
    );
  }, [raidId]);

  const itemNames = options.items.map((item) => item.name);
  const known = options.items.find((item) => item.name.toLowerCase() === itemName.trim().toLowerCase());

  // A changed entry is a new submission; only an identical retry reuses the key.
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setEntryKey(newKey());
    setAdded(null);
  };

  const pickItem = (name: string) => {
    edit(setItemName)(name);
    const price = options.items.find((item) => item.name.toLowerCase() === name.trim().toLowerCase())?.price;
    if (price) setBasePrice(price);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { value } = await send(`/auth/admin/raids/${raidId}/items`, {
        character, itemName, basePrice, discount, entryKey,
      });
      setAdded(`Added ${itemName.trim()} to ${character.trim()} for ${value} DKP.`);
      setCharacter("");
      setItemName("");
      setBasePrice("");
      setDiscount(0);
      setEntryKey(newKey());
      setOptions(await get("/auth/admin/loot-options"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Add item{raidName && `: ${raidName}`}</h1>
      <a href={`#raid/${raidId}`} className="text-sm text-sky-400 hover:underline">Back to raid</a>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {added && <p role="status" className="text-sm text-green-300">{added}</p>}
      <form onSubmit={submit} className="flex max-w-xl flex-col gap-3 rounded bg-neutral-800 p-3 text-sm">
        <label className="flex flex-col gap-1">
          Character
          <input
            required
            list="character-names"
            autoComplete="off"
            maxLength={64}
            value={character}
            onChange={(e) => edit(setCharacter)(e.target.value)}
            onBlur={() => {
              const name = match(options.characters, character);
              if (name && name !== character) edit(setCharacter)(name);
            }}
            className={field}
          />
        </label>
        <datalist id="character-names">{options.characters.map((name) => <option key={name} value={name} />)}</datalist>
        <label className="flex flex-col gap-1">
          Item name
          <input
            required
            list="item-names"
            autoComplete="off"
            maxLength={255}
            value={itemName}
            onChange={(e) => pickItem(e.target.value)}
            onBlur={() => {
              const name = match(itemNames, itemName);
              if (name && name !== itemName) pickItem(name);
            }}
            className={field}
          />
        </label>
        <datalist id="item-names">{itemNames.map((name) => <option key={name} value={name} />)}</datalist>
        <label className="flex flex-col gap-1">
          DKP (base price)
          <input
            required
            inputMode="decimal"
            pattern="\d{1,6}(\.\d{1,4})?"
            value={basePrice}
            onChange={(e) => edit(setBasePrice)(e.target.value)}
            className={field}
          />
          {known?.price && !known.isBase && (
            <span className="text-yellow-300">
              Last paid {known.price} on the old site, which may already include a discount.
            </span>
          )}
        </label>
        <fieldset className="flex gap-4">
          <legend className="sr-only">Discount</legend>
          {DISCOUNTS.map((percent) => (
            <label key={percent} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={discount === percent}
                onChange={(e) => edit(setDiscount)(e.target.checked ? percent : 0)}
              />
              {percent}% off
            </label>
          ))}
        </fieldset>
        {Number(basePrice) >= 0 && basePrice && <p>Will charge <strong>{charged(basePrice, discount)}</strong> DKP.</p>}
        <button type="submit" className={button} disabled={busy}>{busy ? "Adding..." : "Add item"}</button>
      </form>
    </div>
  );
}
