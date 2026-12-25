import React, { useState } from "react";
import {
  MAX_SNAPSHOT_BYTES,
  parseMemberSnapshot,
  sortSnapshotMembers,
  type SnapshotMember,
  type SnapshotSortDirection,
  type SnapshotSortField,
} from "../memberSnapshot";

export function MemberSnapshot() {
  const [text, setText] = useState("");
  const [members, setMembers] = useState<SnapshotMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [field, setField] = useState<SnapshotSortField>("name");
  const [direction, setDirection] = useState<SnapshotSortDirection>("ascending");

  const loadSnapshot = () => {
    try {
      setMembers(parseMemberSnapshot(text));
      setText("");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read the snapshot.");
    }
  };

  const selectFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > MAX_SNAPSHOT_BYTES) {
      setError("The snapshot must be 1 MB or smaller.");
      return;
    }
    try {
      setText(await file.text());
      setError(null);
    } catch (err) {
      console.error("Could not read snapshot file:", err);
      setError("Could not read the selected file.");
    }
  };

  const changeSort = (next: SnapshotSortField) => {
    if (next === field) {
      setDirection(direction === "ascending" ? "descending" : "ascending");
    } else {
      setField(next);
      setDirection(next === "name" ? "ascending" : "descending");
    }
  };

  const heading = (label: string, key: SnapshotSortField) => (
    <th scope="col" aria-sort={field === key ? direction : "none"} className="px-4 py-3 text-left">
      <button type="button" onClick={() => changeSort(key)} className="font-semibold underline underline-offset-4">
        {label}{field === key ? (direction === "ascending" ? " ↑" : " ↓") : ""}
      </button>
    </th>
  );

  return (
    <section className="mb-12" aria-labelledby="member-snapshot-title">
      <h2 id="member-snapshot-title" className="text-2xl font-semibold mb-2">Member standings</h2>
      <p className="text-sm text-slate-300 mb-4">
        Temporary local snapshot only. It is not synchronized or shared and is cleared on refresh.
        Attendance and DKP are shown as reported in the source.
      </p>
      <div className="bg-slate-700 rounded-lg p-4 mb-4">
        <label htmlFor="snapshot-text" className="block font-semibold mb-2">Paste EQdkp Plus member-list text</label>
        <textarea
          id="snapshot-text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={4}
          className="w-full rounded bg-slate-800 border border-slate-500 p-3 text-white"
          placeholder="Paste ranked member rows here"
        />
        <label htmlFor="snapshot-file" className="block text-sm mt-3 mb-1">Or select a text file (up to 1 MB)</label>
        <input id="snapshot-file" type="file" accept=".txt,text/plain" onChange={selectFile} className="block text-sm" />
        {error && <p role="alert" className="mt-3 text-red-200">{error}</p>}
        <div className="flex flex-wrap gap-3 mt-4">
          <button type="button" onClick={loadSnapshot} className="rounded bg-indigo-600 hover:bg-indigo-700 px-4 py-2 font-semibold">
            Load snapshot
          </button>
          {members.length > 0 && (
            <button type="button" onClick={() => { setMembers([]); setText(""); setError(null); }} className="rounded bg-slate-600 hover:bg-slate-500 px-4 py-2">
              Clear snapshot
            </button>
          )}
        </div>
      </div>
      {members.length > 0 ? (
        <div className="overflow-x-auto rounded-lg bg-slate-700">
          <table className="w-full text-sm">
            <caption className="sr-only">Imported local member standings</caption>
            <thead className="bg-slate-800">
              <tr>{heading("Name", "name")}{heading("Attendance", "attendance")}{heading("DKP total", "dkp")}</tr>
            </thead>
            <tbody className="divide-y divide-slate-600">
              {sortSnapshotMembers(members, field, direction).map((member) => (
                <tr key={member.id}>
                  <td className="px-4 py-3">{member.name}</td>
                  <td className="px-4 py-3">{member.attendance}</td>
                  <td className="px-4 py-3 tabular-nums">{member.dkp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-slate-300">No snapshot loaded.</p>
      )}
    </section>
  );
}
