import React, { useState } from "react";
import { rankByDkp, type SnapshotMember } from "../memberSnapshot";

/** What a visitor who is not signed in can see: names and current DKP. */
export function PublicStandings({ members }: { members: SnapshotMember[] }) {
  const [search, setSearch] = useState("");
  const ranks = rankByDkp(members);
  const query = search.trim().toLowerCase();
  const visible = members
    .filter((m) => m.name.toLowerCase().includes(query))
    .sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!);

  return (
    <section aria-labelledby="standings-title" className="max-w-xl">
      <h2 id="standings-title" className="border-b border-neutral-700 pb-1 text-2xl">Standings</h2>
      <input
        type="search"
        aria-label="Search characters"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Search..."
        className="my-3 w-56 max-w-full rounded border border-neutral-600 bg-neutral-800 px-2 py-1 text-sm"
      />
      <table className="w-full text-sm">
        <caption className="sr-only">Guild member DKP standings</caption>
        <thead className="border-b border-sky-500 bg-neutral-700">
          <tr>
            <th scope="col" className="w-12 px-3 py-2 text-right">#</th>
            <th scope="col" className="px-3 py-2 text-left">Name</th>
            <th scope="col" className="px-3 py-2 text-right">Current</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((member) => (
            <tr key={member.id} className="odd:bg-neutral-900 even:bg-neutral-800">
              <td className="px-3 py-2 text-right tabular-nums">{ranks.get(member.id)}</td>
              <td className="px-3 py-2">{member.name}</td>
              <td className={`px-3 py-2 text-right tabular-nums ${member.dkp.startsWith("-") ? "text-red-400" : "text-green-400"}`}>
                {member.dkp}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!visible.length && <p className="p-4 text-neutral-400">No matching characters.</p>}
    </section>
  );
}
