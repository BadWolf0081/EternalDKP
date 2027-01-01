import { Router } from "express";
import { getBanner, getSite } from "../services/site.js";

const router = Router();

router.get("/", async (_req, res) => {
  try {
    res.set("Cache-Control", "no-store").json(await getSite());
  } catch (error) {
    console.error("Site settings failed:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Site settings are unavailable." });
  }
});

router.get("/banner", async (_req, res) => {
  try {
    const banner = await getBanner();
    if (!banner) {
      res.sendStatus(404);
      return;
    }
    res.set({ "Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff" })
      .type(banner.type).send(banner.bytes);
  } catch (error) {
    console.error("Banner failed:", error instanceof Error ? error.message : error);
    res.sendStatus(503);
  }
});

export default router;
