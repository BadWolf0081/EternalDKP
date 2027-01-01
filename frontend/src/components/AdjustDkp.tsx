import React, { useState } from "react";
import { button, field, send } from "../api";
import type { SnapshotMember } from "../memberSnapshot";
import { newKey } from "./RaidUpload";

interface Change {
  id: number;
  name: string;
  dkp: string;
  change: string;
  newDkp: string;
}

const unique = (values: (string | undefined)[]) => [...new Set(values.filter((v): v is string => !!v))].sort();

export function AdjustDkp({ members, onChange }: { members: SnapshotMember[]; onChange: () => Promise<void> }) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [search, setSearch] = useState("");
  const [className, setClassName] = useState("");
  const [rank, setRank] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [direction, setDirection] = useState<"add" | "remove">("add");
  const [mode, setMode] = useState<"amount" | "percent">("amount");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState<Change[] | null>(null);
  const [entryKey, setEntryKey] = useState(newKey);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Any edit makes the preview stale and is a new submission.
  const edited = () => {
    setPreview(null);
    setEntryKey(newKey());
    setError(null);
    setMessage(null);
  };

  const shown = members
    .filter((m) => (showInactive || !m.inactive)
      && (!className || m.className === className)
      && (!rank || m.rank === rank)
      && [m.name, ...(m.alts ?? [])].some((name) => name.toLowerCase().includes(search.trim().toLowerCase())))
    .sort((a, b) => a.name.localeCompare(b.name));
  const chosen = members.filter((m) => selected.has(m.id));

  const select = (ids: number[], on: boolean) => {
    const next = new Set(selected);
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    setSelected(next);
    edited();
  };

  const body = () => ({
    memberIds: chosen.map((m) => m.id),
    mode,
    value: `${direction === "remove" ? "-" : ""}${value.trim()}`,
  });

  const run = async (action: () => Promise<void>) => {
    setError(null);
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const showPreview = (event: React.FormEvent) => {
    event.preventDefault();
    void run(async () => setPreview((await send("/auth/admin/adjustments/preview", body())).members));
  };

  const changing = preview?.filter((row) => Number(row.change) !== 0).length ?? 0;

  const apply = () => {
    if (!window.confirm(`Adjust DKP for ${changing} member(s)?`)) return;
    void run(async () => {
      const { count } = await send("/auth/admin/adjustments", { ...body(), reason, entryKey });
      setSelected(new Set());
      setValue("");
      setReason("");
      setPreview(null);
      setEntryKey(newKey());
      setMessage(`Adjusted DKP for ${count} member(s).`);
      await onChange();
    });
  };

  return (
    <div className="space-y-3 text-sm">
      <h1 className="text-xl font-semibold">DKP adjustments</h1>
      <a href="#admin" className="text-sky-400 hover:underline">Back to admin</a>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {message && <p role="status" className="text-green-300">{message}</p>}

      <section aria-label="Members" className="max-w-2xl space-y-2 rounded bg-neutral-800 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="Search members" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} className={field} />
          <select aria-label="Class" value={className} onChange={(e) => setClassName(e.target.value)} className={field}>
            <option value="">All classes</option>
            {unique(members.map((m) => m.className)).map((name) => <option key={name}>{name}</option>)}
          </select>
          <select aria-label="Rank" value={rank} onChange={(e) => setRank(e.target.value)} className={field}>
            <option value="">All ranks</option>
            {unique(members.map((m) => m.rank)).map((name) => <option key={name}>{name}</option>)}
          </select>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />
            Show inactive
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={button} onClick={() => select(shown.map((m) => m.id), true)}>
            Select all shown ({shown.length})
          </button>
          <button type="button" className={button} onClick={() => select([...selected], false)}>Clear</button>
          <span>{chosen.length} selected</span>
        </div>
        <ul className="max-h-80 overflow-y-auto">
          {shown.map((member) => (
            <li key={member.id} className="odd:bg-neutral-900">
              <label className="flex items-center gap-2 px-2 py-1">
                <input type="checkbox" checked={selected.has(member.id)} onChange={(e) => select([member.id], e.target.checked)} />
                <span className="flex-1">{member.name}</span>
                <span className="w-32 text-neutral-400">{member.className}</span>
                <span className="w-20 text-right">{member.dkp}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <form onSubmit={showPreview} className="flex max-w-2xl flex-col gap-3 rounded bg-neutral-800 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Add or remove" value={direction} onChange={(e) => { setDirection(e.target.value as "add" | "remove"); edited(); }} className={field}>
            <option value="add">Add</option>
            <option value="remove">Remove</option>
          </select>
          <input
            required
            aria-label="Amount"
            inputMode="decimal"
            pattern="\d{1,6}(\.\d{1,4})?"
            placeholder="Amount"
            value={value}
            onChange={(e) => { setValue(e.target.value); edited(); }}
            className={field}
          />
          <select aria-label="Unit" value={mode} onChange={(e) => { setMode(e.target.value as "amount" | "percent"); edited(); }} className={field}>
            <option value="amount">DKP each</option>
            <option value="percent">% of each member's current DKP</option>
          </select>
        </div>
        <label className="flex flex-col gap-1">
          Reason (shown on each member's character page)
          <input required maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); setEntryKey(newKey()); }} className={field} />
        </label>
        <button type="submit" className={button} disabled={busy || !chosen.length}>Preview</button>
      </form>

      {preview && (
        <div className="max-w-2xl space-y-2">
          <table className="w-full text-left">
            <caption className="text-left font-semibold">Check before applying</caption>
            <thead>
              <tr>
                {["Member", "Current DKP", "Change", "New DKP"].map((title) => (
                  <th key={title} scope="col" className="px-2 py-1">{title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {preview.map((row) => (
                <tr key={row.id} className="odd:bg-neutral-800">
                  <td className="px-2 py-1">{row.name}</td>
                  <td className="px-2 py-1">{row.dkp}</td>
                  <td className="px-2 py-1">{row.change}</td>
                  <td className="px-2 py-1">{row.newDkp}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" className={button} disabled={busy || !changing || !reason.trim()} onClick={apply}>
            {busy ? "Applying..." : `Apply to ${changing} member(s)`}
          </button>
        </div>
      )}
    </div>
  );
}
