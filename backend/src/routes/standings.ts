import path from "node:path";
import { Response, Router } from "express";
import config from "../config.js";
import discordService, { DiscordMemberNotFoundError } from "../services/discord.js";
import { readStandingsSnapshot } from "../services/standings.js";
import { requireAuth, type AuthRequest } from "./auth.js";

const router = Router();

router.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  res.set("Cache-Control", "no-store");
  const { snapshotPath, viewerIds } = config.get().standings;
  const guildId = config.get().discord.serverId;
  if (!guildId || !snapshotPath || !path.isAbsolute(snapshotPath) || viewerIds.length === 0) {
    console.error("Standings unavailable: configure the guild, absolute snapshot path, and viewer IDs.");
    res.status(503).json({ error: "Standings are not configured." });
    return;
  }
  if (!req.userId || !viewerIds.includes(req.userId)) {
    res.status(403).json({ error: "You do not have permission to view standings." });
    return;
  }
  if (req.query.guildId !== undefined && req.query.guildId !== guildId) {
    res.status(403).json({ error: "You do not have permission to view this guild." });
    return;
  }
  try {
    await discordService.getGuildMember(guildId, req.userId);
  } catch (error) {
    if (error instanceof DiscordMemberNotFoundError) {
      res.status(403).json({ error: "You are not a member of the configured Discord server." });
      return;
    }
    console.error("Standings membership verification failed:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Guild membership could not be verified." });
    return;
  }
  try {
    res.json({ members: await readStandingsSnapshot(snapshotPath) });
  } catch (error) {
    console.error("Standings snapshot could not be loaded:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Standings snapshot could not be loaded." });
  }
});

export default router;
