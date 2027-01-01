import path from "node:path";
import { Router } from "express";
import config from "../config.js";
import { readHistoryStandings } from "../services/history.js";
import { readStandingsSnapshot } from "../services/standings.js";
import { readStandingsTable } from "../services/standingsDb.js";
import type { SnapshotMember } from "../services/standings.js";
import { isSignedIn } from "./auth.js";

const router = Router();

// Public, but visitors who are not signed in get only the names and DKP of active members (D028).
router.get("/", async (req, res) => {
  res.set("Cache-Control", "no-store");
  const { snapshotPath } = config.get().standings;
  const signedIn = await isSignedIn(req);
  const reply = (standings: { members: SnapshotMember[]; updatedAt: string }) => res.json(signedIn ? standings : {
    updatedAt: standings.updatedAt,
    members: standings.members.filter((m) => !m.inactive).map(({ id, name, dkp }) => ({ id, name, dkp })),
  });
  try {
    // The database wins; the snapshot file covers installs that have not loaded the SQL.
    const unreadable = (error: unknown) => {
      console.error("Standings table could not be read:", error instanceof Error ? error.message : error);
      return null;
    };
    const stored = await readHistoryStandings().catch(unreadable) ?? await readStandingsTable().catch(unreadable);
    if (stored) {
      reply(stored);
      return;
    }
    if (!path.isAbsolute(snapshotPath)) throw new Error("The standings snapshot path must be absolute.");
    reply(await readStandingsSnapshot(snapshotPath));
  } catch (error) {
    console.error("Standings snapshot could not be loaded:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Standings have not been imported yet or cannot be read." });
  }
});

export default router;
