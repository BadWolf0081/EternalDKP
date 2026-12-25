import React, { useEffect, useState } from "react";
import {
  sortSnapshotMembers,
  type SnapshotMember,
  type SnapshotSortDirection,
  type SnapshotSortField,
} from "../memberSnapshot";

export function MemberSnapshot() {
  const [members, setMembers] = useState<SnapshotMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [field, setField] = useState<SnapshotSortField>("name");
  const [direction, setDirection] = useState<SnapshotSortDirection>("ascending");

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch("/api/standings", { credentials: "same-origin", signal: controller.signal });
        if (!response.ok) {
          throw new Error(response.status === 403
            ? "You do not have permission to view standings."
            : "Standings are unavailable. Contact an administrator.");
        }
        const data: { members: SnapshotMember[] } = await response.json();
        if (!Array.isArray(data.members)) throw new Error("Invalid standings response.");
        setMembers(data.members);
      } catch (err) {
        if (!controller.signal.aborted) {
          console.error("Failed to load standings:", err);
          setError(err instanceof Error ? err.message : "Could not load standings.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, []);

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
        Temporary EQdkp snapshot. Attendance and DKP are shown as reported in the source.
      </p>
      {loading ? <p>Loading standings...</p> : error ? <p role="alert" className="text-red-200">{error}</p> : members.length > 0 ? (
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
        <p className="text-slate-300">No standings available.</p>
      )}
    </section>
  );
}
