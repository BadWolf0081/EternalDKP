import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";
import { characterHref } from "./MemberSnapshot";
import { LinkedMembers, type LinkedMember } from "./LinkedMembers";
import { SiteSettings, type Site } from "./SiteSettings";
import { DecaySettings } from "./DecaySettings";

interface MainChange {
  id: string;
  displayName: string;
  fromMain: string;
  toMain: string;
}

interface AltRequest {
  id: string;
  displayName: string;
  characterName: string;
  mainCharacter: string;
}

interface NewCharacter {
  id: number;
  name: string;
  className: string | null;
  claimedAs: string | null;
}

const Panel = ({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) => (
  <section aria-label={title} className="rounded bg-neutral-800 p-3">
    <h2 className="mb-2 text-lg font-semibold">{title}</h2>
    {empty ? <p className="text-sm text-neutral-400">Nothing waiting.</p> : <ul className="space-y-2 text-sm">{children}</ul>}
  </section>
);

const Decision = ({ onDecide }: { onDecide: (approve: boolean) => void }) => (
  <>
    <button type="button" className={button} onClick={() => onDecide(true)}>Approve</button>
    <button type="button" className={button} onClick={() => onDecide(false)}>Reject</button>
  </>
);

const character = (name: string) => <a href={characterHref(name)} className="text-sky-400 hover:underline">{name}</a>;

export function AdminPage({ mainNames, site, onChange }: {
  mainNames: string[]; site: Site; onChange: () => Promise<void>;
}) {
  const [changes, setChanges] = useState<MainChange[]>([]);
  const [altRequests, setAltRequests] = useState<AltRequest[]>([]);
  const [newCharacters, setNewCharacters] = useState<NewCharacter[]>([]);
  const [members, setMembers] = useState<LinkedMember[]>([]);
  const [altOf, setAltOf] = useState<Record<number, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    const [main, alts, characters, linked] = await Promise.all(
      ["main-changes", "alt-requests", "characters", "members"].map((path) => get(`/auth/admin/${path}`)),
    );
    setChanges(main.requests);
    setAltRequests(alts.requests);
    setNewCharacters(characters.characters);
    setMembers(linked.members);
  };

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
    // Refresh even after a failure: another admin may have changed the state.
    await Promise.all([onChange(), load()]).catch((err) => setError(err.message));
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Admin</h1>
      <div className="flex flex-wrap gap-2">
        <a href="#admin/raid-upload" className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700">
          Upload a raid dump
        </a>
        <a href="#admin/adjustments" className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700">
          DKP adjustments
        </a>
      </div>
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      <Panel title="New characters" empty={!newCharacters.length}>
        <datalist id="main-names">{mainNames.map((name) => <option key={name} value={name} />)}</datalist>
        {newCharacters.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-2">
            <span className="w-56">
              {character(item.name)} <span className="text-neutral-400">{item.className}</span>
              {item.claimedAs && <span className="text-neutral-400"> • linked as {item.claimedAs}</span>}
            </span>
            <button type="button" className={button} onClick={() => run(() => send(`/auth/admin/characters/${item.id}`, { action: "main" }))}>
              Approve as main
            </button>
            <input
              aria-label={`Main for ${item.name}`}
              list="main-names"
              placeholder="Alt of..."
              value={altOf[item.id] ?? ""}
              onChange={(event) => setAltOf({ ...altOf, [item.id]: event.target.value })}
              className={field}
            />
            <button
              type="button"
              className={button}
              disabled={!altOf[item.id]?.trim()}
              onClick={() => run(() => send(`/auth/admin/characters/${item.id}`, { action: "alt", altOf: altOf[item.id] }))}
            >
              Mark as alt
            </button>
            <button
              type="button"
              className={button}
              onClick={() => {
                if (window.confirm(`Reject ${item.name}? It will be hidden and never earn DKP.`)) {
                  void run(() => send(`/auth/admin/characters/${item.id}`, { action: "reject" }));
                }
              }}
            >
              Reject
            </button>
          </li>
        ))}
      </Panel>

      <Panel title="Alt approvals" empty={!altRequests.length}>
        {altRequests.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center gap-3">
            <span>
              {request.displayName}: add {character(request.characterName)} (has its own DKP) to {character(request.mainCharacter)}
            </span>
            <Decision onDecide={(approve) => run(() => send(`/auth/admin/alt-requests/${request.id}`, { approve }))} />
          </li>
        ))}
      </Panel>

      <Panel title="Main change approvals" empty={!changes.length}>
        {changes.map((request) => (
          <li key={request.id} className="flex flex-wrap items-center gap-3">
            <span>{request.displayName}: {request.fromMain} → {request.toMain}</span>
            <Decision onDecide={(approve) => run(() => send(`/auth/admin/main-changes/${request.id}`, { approve }))} />
          </li>
        ))}
      </Panel>

      <LinkedMembers
        members={members}
        onUnlink={(discordId, name) => run(() => send("/auth/admin/unlink", { discordId, name }))}
      />

      <DecaySettings onChange={onChange} />

      <SiteSettings site={site} onChange={onChange} />
    </div>
  );
}
