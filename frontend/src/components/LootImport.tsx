import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";
import { entryKey, logOwner, readLootLog, type Drop } from "../lootLog";
import { charged } from "./AddItem";

interface Options {
  characters: string[];
  owners: Record<string, string>;
  items: { name: string; price: string | null; isBase: boolean }[];
}

interface RaidData {
  raid: { event: string | null; raidedAt: number };
  attendees: { name: string }[];
  items: { name: string; buyer: string }[];
}

interface Row {
  key: string;
  at: number;
  item: string;
  character: string;
  quantity: number;
  price: string | null;
  isBase: boolean;
  already: boolean;
}

const LIMIT = 500;
const PRICE = /^\d{1,6}(\.\d{1,4})?$/;

const lower = (value: string) => value.toLowerCase();

const localInput = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function buildRows(drops: Drop[], options: Options, raid: RaidData, from: string, to: string,
  everyone: boolean, added: string[]) {
  const start = new Date(from).getTime() / 1000;
  const end = new Date(to).getTime() / 1000;
  const roster = new Map(options.characters.map((name) => [lower(name), name]));
  const items = new Map(options.items.map((item) => [lower(item.name), item]));
  // A main or alt of anyone on the raid counts as being there.
  const pool = (name: string) => lower(options.owners[name] ?? name);
  const attended = new Set(raid.attendees.map((a) => pool(a.name)));
  const justAdded = new Set(added.map(lower));

  const onRaid = new Map<string, number>();
  for (const item of raid.items) {
    const id = lower(`${item.name}|${item.buyer}`);
    onRaid.set(id, (onRaid.get(id) ?? 0) + 1);
  }

  const seen = new Map<string, number>();
  const rows: Row[] = [];
  const unknown = new Map<string, { name: string; count: number; item: string }>();
  for (const drop of drops) {
    if (drop.at < start || drop.at > end) continue;
    const character = roster.get(lower(drop.looter));
    if (!character) {
      const entry = unknown.get(lower(drop.looter)) ?? { name: drop.looter, count: 0, item: drop.item };
      unknown.set(lower(drop.looter), { ...entry, count: entry.count + 1 });
      continue;
    }
    if (!everyone && !attended.has(pool(character)) && !justAdded.has(lower(character))) continue;
    const known = items.get(lower(drop.item));
    // Each copy of an item with a DKP price is its own purchase.
    const copies = known?.price && drop.quantity <= 10 ? drop.quantity : 1;
    for (let copy = 0; copy < copies; copy++) {
      const line = lower(`${drop.at}|${character}|${drop.item}`);
      const nth = seen.get(line) ?? 0;
      seen.set(line, nth + 1);
      const id = lower(`${drop.item}|${character}`);
      const existing = onRaid.get(id) ?? 0;
      onRaid.set(id, existing - 1);
      rows.push({
        key: entryKey(`${line}|${nth}`),
        at: drop.at,
        item: known?.name ?? drop.item,
        character,
        quantity: copies > 1 ? 1 : drop.quantity,
        price: known?.price ?? null,
        isBase: known?.isBase ?? false,
        already: existing > 0,
      });
    }
  }
  rows.sort((a, b) => Number(!a.price) - Number(!b.price) || a.at - b.at);
  return { rows, unknown: [...unknown.values()] };
}

export function LootImport({ raidId, canAddCharacters }: { raidId: string; canAddCharacters: boolean }) {
  const [added, setAdded] = useState<string[]>([]);
  const [altOf, setAltOf] = useState<Record<string, string>>({});
  const [options, setOptions] = useState<Options | null>(null);
  const [raid, setRaid] = useState<RaidData | null>(null);
  const [file, setFile] = useState<string | null>(null);
  const [drops, setDrops] = useState<Drop[] | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [everyone, setEveryone] = useState(false);
  const [pricedOnly, setPricedOnly] = useState(false);
  const [edits, setEdits] = useState<Record<string, { checked?: boolean; price?: string; discount?: number }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const loadRaid = async () => {
    const data: RaidData = await get(`/api/history/raids/${raidId}?t=${Date.now()}`);
    setRaid(data);
    return data;
  };

  useEffect(() => {
    get("/auth/admin/loot-options").then(setOptions, (err) => setError(err.message));
    loadRaid().then(({ raid }) => {
      const day = new Date(raid.raidedAt * 1000);
      day.setHours(0, 0, 0, 0);
      setFrom(localInput(day));
      day.setHours(23, 59);
      setTo(localInput(day));
    }, (err) => setError(err.message));
  }, [raidId]);

  const choose = async (selected: File | undefined) => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    setDrops(null);
    setEdits({});
    setFile(selected.name);
    try {
      setDrops(await readLootLog(selected));
    } catch (err) {
      setError(`That file could not be read: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const built = drops && options && raid
    ? buildRows(drops, options, raid, from, to, everyone, added)
    : { rows: [], unknown: [] };
  const rows = built.rows.filter((row) => !pricedOnly || row.price);

  const addCharacter = async (name: string, body: { action: "main" } | { action: "alt"; altOf: string }) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await send("/auth/admin/characters", { name, ...body });
      setOptions(await get("/auth/admin/loot-options"));
      setAdded((current) => [...current, name]);
      setMessage(body.action === "alt" ? `Added ${name} as an alt of ${body.altOf}.` : `Added ${name} as a new main.`);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };
  const view = rows.map((row) => {
    const edit = edits[row.key] ?? {};
    const price = edit.price ?? (row.price ?? "0");
    return {
      ...row,
      checked: edit.checked ?? Boolean(row.price && !row.already),
      base: price,
      discount: edit.discount ?? 0,
    };
  });
  const selected = view.filter((row) => row.checked);
  const total = selected.reduce((sum, row) => sum + (PRICE.test(row.base) ? Number(charged(row.base, row.discount)) : 0), 0);

  const change = (key: string, value: { checked?: boolean; price?: string; discount?: number }) =>
    setEdits((current) => ({ ...current, [key]: { ...current[key], ...value } }));

  const submit = async () => {
    const invalid = selected.find((row) => !PRICE.test(row.base));
    if (invalid) return setError(`Enter the DKP for ${invalid.item} (${invalid.character}).`);
    if (!window.confirm(`Charge ${total.toFixed(2)} DKP for ${selected.length} items?`)) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    let done = 0;
    try {
      for (const row of selected) {
        await send(`/auth/admin/raids/${raidId}/items`, {
          character: row.character, itemName: row.item, basePrice: row.base, discount: row.discount, entryKey: row.key,
        }).catch((err) => {
          throw new Error(`${row.item} (${row.character}): ${err.message}`);
        });
        done++;
        change(row.key, { checked: false });
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setMessage(`Imported ${done} of ${selected.length} items.`);
    await loadRaid().catch((err) => setError(err.message));
    setBusy(false);
  };

  const owner = file ? logOwner(file) : null;
  const title = raid ? `: ${raid.raid.event ?? "Unknown event"} — ${new Date(raid.raid.raidedAt * 1000).toLocaleDateString()}` : "";

  return (
    <div className="max-w-3xl space-y-3">
      <h1 className="text-xl font-semibold">Loot import{title}</h1>
      <a href={`#raid/${raidId}`} className="text-sm text-sky-400 hover:underline">Back to raid</a>
      <p className="text-sm text-neutral-400">
        The log is read on your computer. Only the items you import are sent to the site.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        EverQuest log file
        <input type="file" accept=".txt" disabled={busy} onChange={(e) => void choose(e.target.files?.[0])} />
      </label>
      {busy && !drops && <p role="status">Reading the log...</p>}
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {message && <p role="status" className="text-sm text-green-300">{message}</p>}

      {drops && (
        <div className="space-y-3 rounded bg-neutral-800 p-3 text-sm">
          <p className="font-semibold">{file}</p>
          {!owner && (
            <p className="text-yellow-300">
              Your own loot is skipped: keep the file name eqlog_Name_server.txt so the site knows who "You" is.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1">
              Loot from
              <input type="datetime-local" className={field} value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="flex flex-col gap-1">
              to
              <input type="datetime-local" className={field} value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />
              Include characters not on this raid
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={pricedOnly} onChange={(e) => setPricedOnly(e.target.checked)} />
              Only items with a DKP price
            </label>
          </div>
          <dl className="flex flex-wrap gap-8">
            {([["Loot detected", rows.length], ["Players matched", new Set(rows.map((r) => r.character)).size],
              ["DKP charges", total.toFixed(2)]] as const).map(([label, value]) => (
              <div key={label}>
                <dt className="text-neutral-400">{label}</dt>
                <dd className="text-2xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {!rows.length && (
            <p className="text-neutral-400">
              No loot in this time range.
              {drops.length > 0 && ` The last loot in this log is from ${new Date(drops[drops.length - 1].at * 1000).toLocaleString()}.`}
            </p>
          )}
          {built.unknown.length > 0 && (
            <section aria-label="Looters not on the roster" className="rounded border border-yellow-600 p-2">
              <h2 className="font-semibold">Looters not on the roster ({built.unknown.length})</h2>
              <p className="text-neutral-400">
                {canAddCharacters
                  ? "Add them to charge their loot. Leave anyone who is not in the guild."
                  : "Someone who can manage characters needs to add them."}
              </p>
              {canAddCharacters && (
                <ul>
                  <datalist id="loot-mains">
                    {options!.characters.filter((name) => !options!.owners[name]).map((name) => <option key={name} value={name} />)}
                  </datalist>
                  {built.unknown.map(({ name, count, item }) => (
                    <li key={name} className="flex flex-wrap items-center gap-2 py-1">
                      <span className="flex-1">
                        <strong>{name}</strong>{" "}
                        <span className="text-neutral-400">{item}{count > 1 && ` and ${count - 1} more`}</span>
                      </span>
                      <input
                        aria-label={`Main for ${name}`}
                        list="loot-mains"
                        placeholder="Alt of..."
                        className={field}
                        value={altOf[name] ?? ""}
                        onChange={(e) => setAltOf({ ...altOf, [name]: e.target.value })}
                      />
                      <button
                        type="button"
                        className={button}
                        disabled={busy || !altOf[name]?.trim()}
                        onClick={() => addCharacter(name, { action: "alt", altOf: altOf[name].trim() })}
                      >
                        Add as alt
                      </button>
                      <button
                        type="button"
                        className={button}
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`Add ${name} as a new main?`)) void addCharacter(name, { action: "main" });
                        }}
                      >
                        New main
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          <ul className="divide-y divide-neutral-700">
            {view.slice(0, LIMIT).map((row) => (
              <li key={row.key} className="flex flex-wrap items-center gap-3 py-2">
                <input
                  type="checkbox"
                  aria-label={`Import ${row.item} for ${row.character}`}
                  checked={row.checked}
                  onChange={(e) => change(row.key, { checked: e.target.checked })}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{row.item}{row.quantity > 1 && ` ×${row.quantity}`}</p>
                  <p className="text-neutral-400">
                    {row.character}
                    {options!.owners[row.character] && ` (alt of ${options!.owners[row.character]})`}
                    {" "}• {new Date(row.at * 1000).toLocaleTimeString()}
                    {row.already && <span className="text-yellow-300"> • already on this raid</span>}
                    {row.price && !row.isBase && <span className="text-yellow-300"> • price is last paid on the old site</span>}
                  </p>
                </div>
                <select
                  aria-label={`Discount for ${row.item}`}
                  className={field}
                  value={row.discount}
                  onChange={(e) => change(row.key, { discount: Number(e.target.value) })}
                >
                  <option value={0}>Full price</option>
                  <option value={35}>35% off</option>
                  <option value={65}>65% off</option>
                </select>
                <input
                  aria-label={`DKP for ${row.item}`}
                  inputMode="decimal"
                  className={`${field} w-24`}
                  value={row.base}
                  onChange={(e) => change(row.key, { price: e.target.value, checked: true })}
                />
              </li>
            ))}
          </ul>
          {rows.length > LIMIT && <p className="text-yellow-300">Showing the first {LIMIT}. Narrow the time range to see the rest.</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>{selected.length} selected purchases<br /><strong className="text-lg">{total.toFixed(2)} DKP</strong></p>
            <button type="button" className={button} disabled={busy || !selected.length} onClick={submit}>
              {busy ? "Importing..." : "Import selected loot"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
