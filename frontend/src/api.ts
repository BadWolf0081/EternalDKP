export interface AccountUser {
  mainCharacter: string | null;
  alts: string[];
  pendingMain: string | null;
  pendingAlts: string[];
  isAdmin: boolean;
  /** What this member may manage; admins have everything. */
  permissions: string[];
  pendingOfficerMain: string | null;
}

export const button = "rounded bg-neutral-700 px-3 py-1 text-sm hover:bg-neutral-600 disabled:opacity-50";
export const field = "rounded border border-neutral-600 bg-neutral-900 px-2 py-1 text-sm";

async function read(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed");
  return data;
}

export const get = async (path: string) => read(await fetch(path, { credentials: "same-origin" }));

export const send = async (path: string, body: unknown) => read(await fetch(path, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  credentials: "same-origin",
  body: JSON.stringify(body),
}));
