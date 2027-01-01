import { Router, type Response } from "express";
import { getGear, readSlots, saveGear } from "../services/gear.js";
import { ProfileError } from "../services/profiles.js";
import { requireAuth, requireOrigin, type AuthRequest } from "./auth.js";

const router = Router();
router.use(requireAuth);

function fail(res: Response, error: unknown) {
  if (error instanceof ProfileError) {
    res.status(403).json({ error: error.message });
    return;
  }
  console.error("Gear storage error:", error instanceof Error ? error.message : error);
  res.status(503).json({ error: "Equipment is unavailable. Try again later." });
}

router.get("/:name", async (req: AuthRequest, res) => {
  if (req.params.name.length > 64) {
    res.status(400).json({ error: "Invalid request." });
    return;
  }
  try {
    res.set("Cache-Control", "no-store").json(await getGear(req.params.name, req.userId!));
  } catch (error) {
    fail(res, error);
  }
});

router.post("/:name", requireOrigin, async (req: AuthRequest, res) => {
  const slots = readSlots(req.body?.slots);
  if (req.params.name.length > 64 || !slots) {
    res.status(400).json({ error: "That does not look like an inventory file." });
    return;
  }
  try {
    await saveGear(req.params.name, req.userId!, slots);
    res.json(await getGear(req.params.name, req.userId!));
  } catch (error) {
    fail(res, error);
  }
});

export default router;
