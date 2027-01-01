import path from "node:path";
import { Router } from "express";
import config from "../config.js";
import { readHistoryStandings } from "../services/history.js";
import { readStandingsSnapshot } from "../services/standings.js";
import { readStandingsTable } from "../services/standingsDb.js";

const router = Router();

// Intentionally public: visitors can read standings without logging in (D018).
router.get("/", async (_req, res) => {
  res.set("Cache-Control", "no-store");
  const { snapshotPath } = config.get().standings;
  try {
    // The database wins; the snapshot file covers installs that have not loaded the SQL.
    const unreadable = (error: unknown) => {
      console.error("Standings table could not be read:", error instanceof Error ? error.message : error);
      return null;
    };
    const stored = await readHistoryStandings().catch(unreadable) ?? await readStandingsTable().catch(unreadable);
    if (stored) {
      res.json(stored);
      return;
    }
    if (!path.isAbsolute(snapshotPath)) throw new Error("The standings snapshot path must be absolute.");
    res.json(await readStandingsSnapshot(snapshotPath));
  } catch (error) {
    console.error("Standings snapshot could not be loaded:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Standings have not been imported yet or cannot be read." });
  }
});

export default router;
