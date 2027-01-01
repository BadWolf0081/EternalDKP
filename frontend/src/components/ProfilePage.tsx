import React, { useState } from "react";
import { button, field, send, type AccountUser } from "../api";
import { characterHref } from "./MemberSnapshot";
import { ProfileCreation } from "./ProfileCreation";

interface Props {
  user: AccountUser & { discordId: string; displayName: string; avatar: string | null };
  sharedDkp: string | undefined;
  onChange: () => Promise<void>;
}

export function ProfilePage({ user, sharedDkp, onChange }: Props) {
  const [newAlt, setNewAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { mainCharacter, pendingAlts } = user;

  const run = async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    }
    await onChange();
  };

  if (!mainCharacter) {
    return (
      <>
        {user.pendingOfficerMain && (
          <p role="status" className="mb-3 text-sm text-yellow-300">
            Waiting for an admin to verify {user.pendingOfficerMain} as your main. Saving a different main replaces this request.
          </p>
        )}
        <ProfileCreation user={user} onProfileComplete={() => void onChange()} />
      </>
    );
  }

  const linked = [mainCharacter, ...user.alts];
  const character = (name: string, approved = true) => (
    <a
      href={approved ? `#gear/${encodeURIComponent(name)}` : characterHref(name)}
      className="text-sky-400 hover:underline"
    >
      {name}
    </a>
  );

  return (
    <section aria-labelledby="my-characters-title" className="max-w-2xl rounded bg-neutral-800 p-3">
      <h1 id="my-characters-title" className="mb-2 text-lg font-semibold">
        Edit Profile • {sharedDkp ? `${sharedDkp} shared DKP` : "main not in standings yet"}
      </h1>
      {error && <p role="alert" className="mb-2 text-sm text-red-300">{error}</p>}
      <p className="mb-2 text-xs text-neutral-400">Select a character to see its equipment or upload its inventory file.</p>
      <ul className="space-y-1 text-sm">
        {linked.map((name, index) => (
          <li key={name} className="flex items-center gap-3">
            {character(name)}
            <span className="text-neutral-400">{index === 0 ? "Main" : "Alt"}</span>
            {index > 0 && !user.pendingMain && (
              <button
                type="button"
                className={button}
                onClick={() => {
                  if (window.confirm(`Ask an admin to make ${name} your main instead of ${mainCharacter}?`)) {
                    void run(() => send("/auth/main-change", { toMain: name }));
                  }
                }}
              >
                Request as main
              </button>
            )}
          </li>
        ))}
        {pendingAlts.map((name) => (
          <li key={name} className="flex items-center gap-3">
            {character(name, false)}
            <span className="text-yellow-300">Alt waiting for admin approval</span>
          </li>
        ))}
      </ul>
      {user.pendingMain && (
        <p className="mt-2 flex flex-wrap items-center gap-3 text-sm text-yellow-300">
          Waiting for admin approval to make {user.pendingMain} your main.
          <button
            type="button"
            className={`${button} text-white`}
            onClick={() => run(() => send("/auth/main-change/withdraw", {}))}
          >
            Withdraw request
          </button>
        </p>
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
          className={field}
        />
        <button type="submit" className={button}>Add alt</button>
      </form>
      <p className="mt-2 text-xs text-neutral-400">
        An alt that is an officer character, or already has its own DKP or attendance, needs admin approval.
      </p>
    </section>
  );
}
