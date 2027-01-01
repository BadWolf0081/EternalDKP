import React, { useEffect, useState } from "react";
import { button, get, send } from "../api";
import { parseInventory, type GearSlot } from "../inventory";
import { ClassIcon } from "./ClassIcon";
import { ItemName } from "./ItemName";
import { characterHref } from "./MemberSnapshot";

interface Gear {
  slots: GearSlot[];
  uploadedAt: string | null;
  canUpload: boolean;
}

// Column and row of each slot, as in the game's inventory window.
const LAYOUT: [string, number, number][] = [
  ["Ear1", 1, 1], ["Head", 2, 1], ["Face", 3, 1], ["Ear2", 4, 1],
  ["Chest", 1, 2], ["Neck", 4, 2],
  ["Arms", 1, 3], ["Back", 4, 3],
  ["Waist", 1, 4], ["Shoulders", 4, 4],
  ["Wrist1", 1, 5], ["Wrist2", 4, 5],
  ["Legs", 1, 6], ["Hands", 2, 6], ["Charm", 3, 6], ["Feet", 4, 6],
  ["Fingers1", 2, 7], ["Fingers2", 3, 7], ["Power Source", 4, 7],
  ["Primary", 1, 8], ["Secondary", 2, 8], ["Range", 3, 8], ["Ammo", 4, 8],
];
const label = (slot: string) => slot.replace(/\d$/, "");
const MAX_FILE_BYTES = 2_000_000;

export function GearPage({ name, className }: { name: string; className?: string }) {
  const [gear, setGear] = useState<Gear | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const path = `/api/gear/${encodeURIComponent(name)}`;

  useEffect(() => {
    get(path).then(setGear, (err: Error) => setError(err.message));
  }, [path]);

  const upload = async (file: File) => {
    setError(null);
    const slots = file.size <= MAX_FILE_BYTES ? parseInventory(await file.text()) : [];
    if (!slots.length) {
      setError("No worn equipment found. Choose the file made by /outputfile inventory.");
      return;
    }
    const other = /^(.+?)_[^_]+-Inventory\.txt$/i.exec(file.name)?.[1];
    if (other && other.toLowerCase() !== name.toLowerCase()
      && !window.confirm(`This file looks like it belongs to ${other}. Use it for ${name} anyway?`)) return;
    setBusy(true);
    try {
      setGear(await send(path, { slots }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
    setBusy(false);
  };

  const worn = new Map(gear?.slots.map((slot) => [slot.slot, slot]));

  return (
    <section aria-labelledby="gear-title" className="rounded bg-neutral-800 p-3">
      <h1 id="gear-title" className="text-lg font-semibold">
        <ClassIcon name={className} />{name}
      </h1>
      <p className="mb-3 text-sm">
        <a href={characterHref(name)} className="text-sky-400 hover:underline">DKP history</a>
        {gear?.uploadedAt && (
          <span className="ml-3 text-neutral-400">Updated {new Date(gear.uploadedAt).toLocaleDateString()}</span>
        )}
      </p>
      {error && <p role="alert" className="mb-2 text-sm text-red-300">{error}</p>}
      {gear?.canUpload && (
        <label className="mb-3 block text-sm">
          Upload inventory file (type <code>/outputfile inventory</code> in game). Only worn items are sent.
          <input
            type="file"
            accept=".txt,text/plain"
            disabled={busy}
            className={`${button} mt-1 block max-w-full`}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void upload(file);
            }}
          />
        </label>
      )}
      {!gear ? !error && <p>Loading...</p> : !gear.slots.length ? <p className="text-sm">No equipment uploaded yet.</p> : (
        <div className="flex flex-wrap items-start gap-6">
          <div className="grid w-max grid-cols-4 gap-1 rounded bg-neutral-950 p-2">
            {LAYOUT.map(([slot, column, row]) => {
              const item = worn.get(slot);
              return (
                <div
                  key={slot}
                  style={{ gridColumn: column, gridRow: row }}
                  className="flex h-14 w-14 items-center justify-center rounded border border-neutral-600 bg-neutral-800 sm:h-16 sm:w-16"
                >
                  {item?.name
                    ? <ItemName key={item.name} name={item.name} augments={item.augments} iconOnly />
                    : <span className="text-center text-[10px] text-neutral-500">{label(slot)}</span>}
                </div>
              );
            })}
            <div
              style={{ gridColumn: "2 / 4", gridRow: "2 / 6" }}
              className="flex flex-col items-center justify-center text-center text-sm"
            >
              <span className="text-lg font-semibold">{name}</span>
              <span className="text-neutral-400">{className}</span>
            </div>
          </div>
          <dl className="min-w-0 flex-1 basis-72 space-y-2 text-sm">
            {LAYOUT.map(([slot]) => {
              const item = worn.get(slot);
              if (!item?.name) return null;
              return (
                <div key={slot}>
                  <dt className="text-xs text-neutral-400">{label(slot)}</dt>
                  <dd>
                    <ItemName key={item.name} name={item.name} />
                    {item.augments.length > 0 && (
                      <ul className="ml-6 text-xs">
                        {item.augments.map((augment, index) => <li key={`${index}${augment}`}><ItemName name={augment} /></li>)}
                      </ul>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      )}
    </section>
  );
}
