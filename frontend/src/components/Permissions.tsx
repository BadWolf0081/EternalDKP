import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";

interface Level {
  level: "officer" | "junior";
  rankName: string;
  roleId: string | null;
  permissions: string[];
}

interface Choices {
  levels: Level[];
  ranks: string[];
  roles: { id: string; name: string }[];
  rolesError: string | null;
}

const LABELS = {
  "raids.add": "Upload raids",
  "raids.delete": "Delete raids",
  loot: "Add, remove and restore items",
  adjustments: "DKP adjustments",
  characters: "Approve characters, alts and main changes, and unlink",
  decay: "DKP decay settings",
  site: "Site name and banner",
};

const TITLES = { officer: "Officer", junior: "Junior Officer" };

export function Permissions() {
  const [choices, setChoices] = useState<Choices | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    get("/auth/admin/permissions").then(setChoices).catch((err) => setError(err.message));
  }, []);

  if (!choices) return error ? <p role="alert" className="text-red-300">{error}</p> : <p>Loading...</p>;

  const update = (level: Level["level"], change: Partial<Level>) => {
    setMessage(null);
    setChoices({
      ...choices,
      levels: choices.levels.map((item) => (item.level === level ? { ...item, ...change } : item)),
    });
  };

  const save = async () => {
    setError(null);
    setMessage(null);
    try {
      await send("/auth/admin/permissions", { levels: choices.levels });
      setMessage("Saved.");
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Officer permissions</h1>
      <p className="text-sm text-neutral-400">
        The admin role can always do everything, and only it can open this page or verify officer characters.
      </p>
      {choices.rolesError && <p role="alert" className="text-sm text-red-300">{choices.rolesError}</p>}

      {choices.levels.map((level) => (
        <section key={level.level} aria-label={TITLES[level.level]} className="space-y-2 rounded bg-neutral-800 p-3 text-sm">
          <h2 className="text-lg font-semibold">{TITLES[level.level]}</h2>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2">
              Guild rank
              <select className={field} value={level.rankName} onChange={(e) => update(level.level, { rankName: e.target.value })}>
                {[...new Set([level.rankName, ...choices.ranks])].map((rank) => <option key={rank}>{rank}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2">
              Discord role
              <select
                className={field}
                value={level.roleId ?? ""}
                onChange={(e) => update(level.level, { roleId: e.target.value || null })}
              >
                <option value="">None</option>
                {level.roleId && !choices.roles.some((role) => role.id === level.roleId) && (
                  <option value={level.roleId}>Saved role {level.roleId}</option>
                )}
                {choices.roles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select>
            </label>
          </div>
          <fieldset>
            <legend className="mb-1 text-neutral-400">Can manage</legend>
            {Object.entries(LABELS).map(([permission, label]) => (
              <label key={permission} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={level.permissions.includes(permission)}
                  onChange={(e) => update(level.level, {
                    permissions: e.target.checked
                      ? [...level.permissions, permission]
                      : level.permissions.filter((item) => item !== permission),
                  })}
                />
                {label}
              </label>
            ))}
          </fieldset>
        </section>
      ))}

      <div className="flex items-center gap-3">
        <button type="button" className={button} onClick={save}>Save</button>
        {message && <span role="status" className="text-sm text-green-300">{message}</span>}
        {error && <span role="alert" className="text-sm text-red-300">{error}</span>}
      </div>
    </div>
  );
}
