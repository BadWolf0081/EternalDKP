import React, { useState } from "react";

export interface LinkedMember {
  discordId: string;
  displayName: string;
  mainCharacter: string;
  alts: string[];
}

interface Props {
  members: LinkedMember[];
  onUnlink: (discordId: string, name: string) => void;
}

export function LinkedMembers({ members, onUnlink }: Props) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const visible = members.filter((member) =>
    [member.displayName, member.mainCharacter, ...member.alts].some((name) => name.toLowerCase().includes(query)),
  );

  const confirmUnlink = (member: LinkedMember, name: string) => {
    const effect = name === member.mainCharacter
      ? `${name} is their main, so ALL of their characters will be unlinked.`
      : `${name} will be unlinked.`;
    if (window.confirm(`${member.displayName}: ${effect} Continue?`)) onUnlink(member.discordId, name);
  };

  return (
    <section aria-labelledby="linked-title" className="rounded bg-neutral-800 p-3">
      <h2 id="linked-title" className="mb-2 text-lg font-semibold">Linked characters</h2>
      <input
        type="search"
        aria-label="Search linked characters"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Member or character..."
        className="mb-2 rounded border border-neutral-600 bg-neutral-900 px-2 py-1 text-sm"
      />
      {visible.length === 0 && <p className="text-sm text-neutral-400">No linked characters found.</p>}
      <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
        {visible.map((member) => (
          <li key={member.discordId} className="flex flex-wrap items-center gap-2">
            <span className="w-40 truncate font-semibold">{member.displayName}</span>
            {[member.mainCharacter, ...member.alts].map((name) => (
              <span key={name} className="flex items-center gap-1 rounded bg-neutral-900 px-2 py-1">
                {name}
                {name === member.mainCharacter && <span className="text-neutral-400">(main)</span>}
                <button
                  type="button"
                  className="ml-1 text-red-300 hover:underline"
                  aria-label={`Unlink ${name} from ${member.displayName}`}
                  onClick={() => confirmUnlink(member, name)}
                >
                  Unlink
                </button>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
