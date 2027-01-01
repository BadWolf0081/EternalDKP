import React, { useEffect, useState } from "react";
import { characterHref } from "./MemberSnapshot";
import { LinkedMembers, type LinkedMember } from "./LinkedMembers";

export interface AccountUser {
  mainCharacter: string | null;
  alts: string[];
  pendingMain: string | null;
  isAdmin: boolean;
}

interface MainChange {
  id: string;
  displayName: string;
  fromMain: string;
  toMain: string;
}

const button = "rounded bg-neutral-700 px-3 py-1 text-sm hover:bg-neutral-600";

async function send(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

interface Props {
  user: AccountUser;
  sharedDkp: string | undefined;
  onChange: () => Promise<void>;
}

export function AccountPanel({ user, sharedDkp, onChange }: Props) {
  const [requests, setRequests] = useState<MainChange[]>([]);
  const [members, setMembers] = useState<LinkedMember[]>([]);
  const [newAlt, setNewAlt] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = async () => {
    if (!user.isAdmin) return;
    const [pending, linked] = await Promise.all(["main-changes", "members"].map(async (path) => {
      const response = await fetch(`/auth/admin/${path}`, { credentials: "same-origin" });
      if (!response.ok) throw new Error("Could not load admin information.");
      return response.json();
    }));
    setRequests(pending.requests);
    setMembers(linked.members);
  };

  useEffect(() => {
    loadAdminData().catch((err) => setError(err.message));
  }, [user.isAdmin, user.mainCharacter, user.alts.join()]);

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
    // Refresh even after a failure: another admin or session may have changed the state.
    await Promise.all([onChange(), loadAdminData()]).catch((err) => setError(err.message));
  };

  const { mainCharacter } = user;

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

      {mainCharacter && (
        <section aria-labelledby="my-characters-title" className="rounded bg-neutral-800 p-3">
          <h2 id="my-characters-title" className="mb-2 text-lg font-semibold">
            My characters • {sharedDkp ? `${sharedDkp} shared DKP` : "main not in standings"}
          </h2>
          <ul className="space-y-1 text-sm">
            {[mainCharacter, ...user.alts].map((name, index) => (
              <li key={name} className="flex items-center gap-3">
                <a href={characterHref(name)} className="text-sky-400 hover:underline">{name}</a>
                <span className="text-neutral-400">{index === 0 ? "Main" : "Alt"}</span>
                {index > 0 && !user.pendingMain && (
                  <button type="button" className={button} onClick={() => run(() => send("/auth/main-change", { toMain: name }))}>
                    Request as main
                  </button>
                )}
              </li>
            ))}
          </ul>
          {user.pendingMain && (
            <p className="mt-2 text-sm text-yellow-300">Waiting for admin approval to make {user.pendingMain} your main.</p>
          )}
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!newAlt.trim()) return;
              void run(async () => {
                await send("/auth/profile", { mainCharacter, alts: [...user.alts, newAlt.trim()] });
                setNewAlt("");
              });
            }}
          >
            <input
              aria-label="New alt name"
              value={newAlt}
              onChange={(event) => setNewAlt(event.target.value)}
              placeholder="Alt name"
              maxLength={64}
              className="rounded border border-neutral-600 bg-neutral-900 px-2 py-1 text-sm"
            />
            <button type="submit" className={button}>Add alt</button>
          </form>
        </section>
      )}

      {user.isAdmin && (
        <section aria-labelledby="approvals-title" className="rounded bg-neutral-800 p-3">
          <h2 id="approvals-title" className="mb-2 text-lg font-semibold">Main change approvals</h2>
          {requests.length === 0 && <p className="text-sm text-neutral-400">No requests waiting.</p>}
          <ul className="space-y-2 text-sm">
            {requests.map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-3">
                <span>{request.displayName}: {request.fromMain} → {request.toMain}</span>
                {[true, false].map((approve) => (
                  <button
                    key={String(approve)}
                    type="button"
                    className={button}
                    onClick={() => run(() => send(`/auth/admin/main-changes/${request.id}`, { approve }))}
                  >
                    {approve ? "Approve" : "Reject"}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {user.isAdmin && (
        <LinkedMembers
          members={members}
          onUnlink={(discordId, name) => run(() => send("/auth/admin/unlink", { discordId, name }))}
        />
      )}
    </div>
  );
}
