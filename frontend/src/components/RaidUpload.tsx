import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";

interface RaidEvent {
  id: number;
  name: string;
  lastValue: string;
}

interface Attendee {
  name: string;
  className: string;
  status: "main" | "alt" | "pending" | "rejected";
  main: string;
  isNew: boolean;
}

// crypto.randomUUID is unavailable over plain http.
export const newKey = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (digit) =>
  (Number(digit) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(digit) / 4)))).toString(16));

const localTime = (date: Date) => new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** EverQuest names dumps like RaidRoster_povar-20250131-203000.txt. */
function dumpTime(fileName: string): string {
  const match = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/.exec(fileName);
  return match ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}` : localTime(new Date());
}

const result = (attendee: Attendee) =>
  attendee.status === "main" ? "Gets DKP"
    : attendee.status === "alt" ? `Alt of ${attendee.main} (only ${attendee.main} gets DKP)`
      : attendee.status === "pending" ? "Needs admin approval, 0 DKP for now" : "Rejected, no DKP";

export function RaidUpload() {
  const [events, setEvents] = useState<RaidEvent[]>([]);
  const [dump, setDump] = useState("");
  const [uploadKey, setUploadKey] = useState(newKey);
  const [eventName, setEventName] = useState("");
  const [value, setValue] = useState("");
  const [raidedAt, setRaidedAt] = useState("");
  const [note, setNote] = useState("");
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [posted, setPosted] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const loadEvents = () => get("/api/history/events").then((data) => setEvents(data.events));
  useEffect(() => {
    loadEvents().catch((err) => setError(err.message));
  }, []);

  const pickName = (name: string) => {
    setEventName(name);
    const known = events.find((event) => event.name.toLowerCase() === name.trim().toLowerCase());
    if (known) setValue(known.lastValue);
  };

  const completeName = () => {
    const typed = eventName.trim().toLowerCase();
    if (!typed) return;
    const matches = events.filter((event) => event.name.toLowerCase().includes(typed));
    const exact = matches.find((event) => event.name.toLowerCase() === typed);
    if (exact || matches.length === 1) pickName((exact ?? matches[0]).name);
  };

  const pickFile = async (file: File | undefined) => {
    setError(null);
    setPosted(null);
    setAttendees([]);
    setDump("");
    if (!file) return;
    try {
      const text = await file.text();
      setDump(text);
      setUploadKey(newKey());
      setRaidedAt(dumpTime(file.name));
      setAllowDuplicate(false);
      setAttendees((await send("/auth/admin/raids/preview", { dump: text })).attendees);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file.");
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const { raidId } = await send("/auth/admin/raids", {
        dump, eventName, value, note, uploadKey, allowDuplicate,
        raidedAt: Math.floor(new Date(raidedAt).getTime() / 1000),
      });
      setPosted(raidId);
      setDump("");
      setAttendees([]);
      await loadEvents();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <h1 className="text-xl font-semibold">Upload a raid dump</h1>
      <a href="#admin" className="text-sm text-sky-400 hover:underline">Back to admin</a>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
      {posted && (
        <p role="status" className="text-sm text-green-300">
          Raid posted. <a href={`#raid/${posted}`} className="underline">View it</a>
        </p>
      )}
      <form onSubmit={submit} className="flex max-w-xl flex-col gap-3 rounded bg-neutral-800 p-3 text-sm">
        <label className="flex flex-col gap-1">
          Raid dump file
          <input key={posted ?? 0} type="file" accept=".txt,text/plain" onChange={(e) => void pickFile(e.target.files?.[0])} />
        </label>
        <label className="flex flex-col gap-1">
          Raid name
          <input
            required
            list="raid-names"
            autoComplete="off"
            maxLength={255}
            value={eventName}
            onChange={(e) => pickName(e.target.value)}
            onBlur={completeName}
            className={field}
          />
        </label>
        <datalist id="raid-names">{events.map((event) => <option key={event.id} value={event.name} />)}</datalist>
        <label className="flex flex-col gap-1">
          DKP
          <input required inputMode="decimal" pattern="\d{1,6}(\.\d{1,4})?" value={value} onChange={(e) => setValue(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Raid time
          <input required type="datetime-local" value={raidedAt} onChange={(e) => setRaidedAt(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Note (optional)
          <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={allowDuplicate} onChange={(e) => setAllowDuplicate(e.target.checked)} />
          This is a separate raid even if the same name and attendees were already posted
        </label>
        <button type="submit" className={button} disabled={busy || !attendees.length}>
          {busy ? "Posting..." : `Post raid (${attendees.length} characters)`}
        </button>
      </form>

      {attendees.length > 0 && (
        <table className="w-full max-w-2xl text-left text-sm">
          <caption className="text-left font-semibold">Check before posting</caption>
          <thead>
            <tr>
              <th scope="col" className="px-2 py-1">Character</th>
              <th scope="col" className="px-2 py-1">Class</th>
              <th scope="col" className="px-2 py-1">Result</th>
            </tr>
          </thead>
          <tbody>
            {attendees.map((attendee) => (
              <tr key={attendee.name} className="odd:bg-neutral-800">
                <td className="px-2 py-1">{attendee.name}{attendee.isNew && <span className="text-yellow-300"> (new)</span>}</td>
                <td className="px-2 py-1">{attendee.className}</td>
                <td className="px-2 py-1">{result(attendee)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
