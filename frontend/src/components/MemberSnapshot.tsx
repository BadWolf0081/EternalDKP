import React, { useState } from "react";
import {
  hasCharacter,
  rankByDkp,
  sortSnapshotMembers,
  type SnapshotMember,
  type SnapshotSortDirection,
  type SnapshotSortField,
} from "../memberSnapshot";
import { ClassIcon } from "./ClassIcon";
import { CharacterHistory } from "./History";
import { ItemName } from "./ItemName";

export const characterHref = (name: string) => `#character/${encodeURIComponent(name)}`;

const classColors: Record<string, string> = {
  bard: "text-teal-300",
  beastlord: "text-orange-400",
  berserker: "text-lime-300",
  cleric: "text-yellow-100",
  druid: "text-emerald-400",
  enchanter: "text-fuchsia-300",
  magician: "text-pink-400",
  monk: "text-neutral-100",
  necromancer: "text-lime-200",
  paladin: "text-rose-200",
  ranger: "text-violet-400",
  rogue: "text-yellow-300",
  "shadow knight": "text-red-400",
  shaman: "text-sky-400",
  warrior: "text-amber-500",
  wizard: "text-cyan-300",
};

const columns: { field: SnapshotSortField; label: string }[] = [
  { field: "name", label: "Name" },
  { field: "dkp", label: "Current" },
  { field: "attendance", label: "Raids (30 days)" },
  { field: "rank", label: "Rank" },
  { field: "className", label: "Class" },
  { field: "lastRaid", label: "Last Raid" },
  { field: "lastItem", label: "Last Item" },
  { field: "lastItemDate", label: "Last Item Date" },
  { field: "type", label: "Type" },
];

const attendanceColor = (percent: number | null) =>
  percent !== null && percent > 50 ? "text-green-400" : "text-neutral-400";

const dkpColor = (dkp: string) => (dkp.startsWith("-") ? "text-red-400" : "text-green-400");

const classColor = (name = "") => classColors[name.toLowerCase()] ?? "";

interface Props {
  members: SnapshotMember[];
  updatedAt: string;
  selectedName: string | null;
  isAdmin?: boolean;
  onChange: () => void;
}

export function MemberSnapshot({ members, updatedAt, selectedName, isAdmin, onChange }: Props) {
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [field, setField] = useState<SnapshotSortField>("dkp");
  const [direction, setDirection] = useState<SnapshotSortDirection>("descending");
  const [showInactive, setShowInactive] = useState(false);
  const active = members.filter((m) => !m.inactive);

  if (selectedName !== null) {
    const wanted = selectedName.toLowerCase();
    const member = members.find((m) => hasCharacter(m, (name) => name === wanted));
    const pool = member?.inactive ? members : active;
    const ranks = rankByDkp(pool);
    return (
      <section aria-labelledby="character-title">
        <a href="#" className="text-sm text-sky-400 underline">← Back to standings</a>
        <h2 id="character-title" className="mt-3 text-3xl font-bold">{member?.name ?? selectedName}</h2>
        {member ? (
          <dl className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["Current DKP", member.dkp],
              ["Raids (30 days)", member.attendance],
              ["DKP position", `${ranks.get(member.id)} of ${pool.length}`],
              ["Alts (shared DKP)", member.alts?.join(", ")],
              ["Class", member.className],
              ["Rank", member.rank],
              ["Type", member.type],
              ["Last raid", member.lastRaid],
              ["Last item", member.lastItem && <ItemName key="item" name={member.lastItem} />],
              ["Last item date", member.lastItemDate],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded bg-neutral-800 p-4">
                <dt className="text-sm text-neutral-400">{label}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">
                  {label === "Class" && <ClassIcon name={member.className} />}
                  {value ?? "—"}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="mt-4 text-neutral-300">No character by this name is in the standings.</p>
        )}
        {member && <CharacterHistory key={member.name} name={member.name} isAdmin={isAdmin} onChange={onChange} />}
      </section>
    );
  }

  const changeSort = (next: SnapshotSortField) => {
    if (next === field) {
      setDirection(direction === "ascending" ? "descending" : "ascending");
    } else {
      setField(next);
      setDirection(["dkp", "attendance", "lastRaid", "lastItemDate"].includes(next) ? "descending" : "ascending");
    }
  };

  const classes = [...new Set(members.flatMap((m) => (m.className ? [m.className] : [])))].sort();
  const query = search.trim().toLowerCase();
  // A search also finds inactive characters, so nobody's DKP looks missing.
  const listed = showInactive ? members : active;
  const ranks = rankByDkp(listed);
  const visible = sortSnapshotMembers(query ? members : listed, field, direction).filter(
    (member) => hasCharacter(member, (name) => name.includes(query))
      && (!classFilter || member.className === classFilter),
  );
  const control = "rounded border border-neutral-600 bg-neutral-800 px-2 py-1";

  return (
    <section aria-labelledby="standings-title">
      <h2 id="standings-title" className="border-b border-neutral-700 pb-1 text-2xl">Standings</h2>
      <div className="my-3 flex flex-wrap items-center gap-4 text-sm">
        <label className="flex items-center gap-2">
          Filter:
          <select value={classFilter} onChange={(event) => setClassFilter(event.target.value)} className={control}>
            <option value="">All classes</option>
            {classes.map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
        <input
          type="search"
          aria-label="Search characters"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search..."
          className={`${control} w-56 max-w-full`}
        />
        {active.length < members.length && (
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showInactive} onChange={(event) => setShowInactive(event.target.checked)} />
            Show inactive
          </label>
        )}
        <span className="text-neutral-400">
          {visible.length} of {members.length} characters • Updated {new Date(updatedAt).toLocaleString()}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full whitespace-nowrap text-sm">
          <caption className="sr-only">Guild member DKP standings</caption>
          <thead className="border-b border-sky-500 bg-neutral-700">
            <tr>
              <th scope="col" className="w-12 px-3 py-2 text-right">#</th>
              {columns.map((column) => (
                <th
                  key={column.field}
                  scope="col"
                  aria-sort={field === column.field ? direction : "none"}
                  className="px-3 py-2 text-left"
                >
                  <button type="button" onClick={() => changeSort(column.field)} className="font-semibold hover:underline">
                    {field === column.field ? (direction === "ascending" ? "▲ " : "▼ ") : ""}{column.label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((member) => (
              <tr key={member.id} className="odd:bg-neutral-900 even:bg-neutral-800 hover:bg-neutral-700">
                <td className="px-3 py-2 text-right tabular-nums">{ranks.get(member.id) ?? "—"}</td>
                <td className="px-3 py-2">
                  <a href={characterHref(member.name)} className="text-sky-400 hover:underline">{member.name}</a>
                                    {member.alts && <span className="ml-2 text-xs text-neutral-400" title={member.alts.join(", ")}>+{member.alts.length} alt{member.alts.length > 1 ? "s" : ""}</span>}
                                    {member.inactive && <span className="ml-2 text-xs text-neutral-500">inactive</span>}
                </td>
                <td className={`px-3 py-2 tabular-nums ${dkpColor(member.dkp)}`}>{member.dkp}</td>
                <td className={`px-3 py-2 tabular-nums ${attendanceColor(member.attendancePercent)}`}>
                  {member.attendance}
                </td>
                <td className="px-3 py-2">{member.rank ?? "—"}</td>
                <td className={`px-3 py-2 ${classColor(member.className)}`}>
                  <ClassIcon name={member.className} />
                  {member.className ?? "—"}
                </td>
                <td className="px-3 py-2 tabular-nums">{member.lastRaid ?? "—"}</td>
                <td className="px-3 py-2">{member.lastItem ? <ItemName name={member.lastItem} /> : "—"}</td>
                <td className="px-3 py-2 tabular-nums">{member.lastItemDate ?? "—"}</td>
                <td className="px-3 py-2">{member.type ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="p-4 text-neutral-400">No matching characters.</p>}
      </div>
    </section>
  );
}
