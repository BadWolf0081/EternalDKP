import { Router, type Response } from "express";
import { postAdjustment, previewAdjustment, type Adjustment } from "../services/adjustments.js";
import { getDecay, previewDecay, saveDecay, type DecaySettings } from "../services/decay.js";
import { addLoot, DISCOUNTS, listRemovedLoot, lootOptions, removeLoot, restoreLoot } from "../services/loot.js";
import profiles, { ProfileError } from "../services/profiles.js";
import { decideCharacter, deleteRaid, listNewCharacters, postRaid, previewRaid } from "../services/raids.js";
import { saveBanner, saveNames } from "../services/site.js";
import { requireAdmin, requireAuth, requireOrigin, type AuthRequest } from "./auth.js";

const router = Router();
router.use(requireAuth, requireAdmin);

async function send(res: Response, work: () => Promise<object | void>) {
  try {
    res.set("Cache-Control", "no-store").json((await work()) ?? { success: true });
  } catch (error) {
    if (error instanceof ProfileError) {
      res.status(409).json({ error: error.message });
      return;
    }
    console.error("Admin action failed:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "That did not save. Try again." });
  }
}

const invalid = (res: Response, error = "Invalid request.") => res.status(400).json({ error });
const text = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;

router.get("/alt-requests", (_req, res) => send(res, async () => ({ requests: await profiles.listAltRequests() })));

router.post("/alt-requests/:id", requireOrigin, (req: AuthRequest, res) => {
  const { approve } = req.body ?? {};
  if (typeof approve !== "boolean") return invalid(res);
  return send(res, () => profiles.decideAlt(req.params.id, req.userId!, approve));
});

router.get("/characters", (_req, res) => send(res, async () => ({ characters: await listNewCharacters() })));

router.post("/characters/:id", requireOrigin, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { action, altOf } = req.body ?? {};
  if (!Number.isSafeInteger(id) || !["main", "alt", "reject"].includes(action) ||
      (action === "alt" && !text(altOf, 64))) {
    return invalid(res);
  }
  return send(res, () => decideCharacter(id, { action, altOf: altOf?.trim() }, req.userId!));
});

router.post("/raids/preview", requireOrigin, (req, res) => {
  if (!text(req.body?.dump, 50_000)) return invalid(res, "Choose a raid dump file.");
  return send(res, async () => ({ attendees: await previewRaid(req.body.dump) }));
});

router.post("/raids", requireOrigin, (req: AuthRequest, res) => {
  const { dump, eventName, value, raidedAt, note, uploadKey, allowDuplicate } = req.body ?? {};
  if (!text(dump, 50_000)) return invalid(res, "Choose a raid dump file.");
  if (!text(eventName, 255)) return invalid(res, "Enter a raid name.");
  if (typeof value !== "string" || !/^\d{1,6}(\.\d{1,4})?$/.test(value)) {
    return invalid(res, "DKP must be a number such as 2.4.");
  }
  if (!Number.isSafeInteger(raidedAt) || raidedAt < 946_684_800 || raidedAt > Date.now() / 1000 + 86_400) {
    return invalid(res, "Enter a valid raid time.");
  }
  if (typeof uploadKey !== "string" || !/^[0-9a-f-]{36}$/i.test(uploadKey) ||
      (note != null && (typeof note !== "string" || note.length > 500))) {
    return invalid(res);
  }
  return send(res, async () => ({
    raidId: await postRaid({
      dump, eventName: eventName.trim(), value, raidedAt, note: note?.trim() || null, uploadKey,
      allowDuplicate: allowDuplicate === true,
    }, req.userId!),
  }));
});

router.post("/raids/:id/delete", requireOrigin, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return invalid(res);
  return send(res, () => deleteRaid(id, req.userId!));
});

router.get("/loot-options", (_req, res) => send(res, lootOptions));

router.post("/raids/:id/items", requireOrigin, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  const { character, itemName, basePrice, discount, entryKey } = req.body ?? {};
  if (!Number.isSafeInteger(id) || typeof entryKey !== "string" || !/^[0-9a-f-]{36}$/i.test(entryKey) ||
      !DISCOUNTS.includes(discount)) {
    return invalid(res);
  }
  if (!text(character, 64)) return invalid(res, "Enter a character.");
  if (!text(itemName, 255)) return invalid(res, "Enter an item name.");
  if (typeof basePrice !== "string" || !/^\d{1,6}(\.\d{1,4})?$/.test(basePrice)) {
    return invalid(res, "DKP must be a number such as 16 or 22.4.");
  }
  return send(res, () => addLoot(id, {
    character: character.trim(), itemName: itemName.trim().replace(/\s+/g, " "), basePrice, discount, entryKey,
  }, req.userId!));
});

router.post("/items/:id/delete", requireOrigin, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return invalid(res);
  return send(res, () => removeLoot(id, req.userId!));
});

router.get("/removed-items", (req, res) => {
  const { character } = req.query;
  if (!text(character, 64)) return invalid(res);
  return send(res, async () => ({ items: await listRemovedLoot(character) }));
});

router.post("/items/:id/restore", requireOrigin, (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id)) return invalid(res);
  return send(res, () => restoreLoot(id, req.userId!));
});

function adjustmentFrom(body: unknown): Adjustment | null {
  const { memberIds, mode, value } = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(memberIds) || !memberIds.length || memberIds.length > 5000 ||
      !memberIds.every((id) => Number.isSafeInteger(id)) || (mode !== "amount" && mode !== "percent") ||
      typeof value !== "string" || !/^-?\d{1,6}(\.\d{1,4})?$/.test(value) || !Number(value) ||
      (mode === "percent" && Math.abs(Number(value)) > 100)) {
    return null;
  }
  return { memberIds: memberIds as number[], mode, value };
}

const badAdjustment = "Select members and enter an amount above 0 (a percentage can be at most 100).";

router.post("/adjustments/preview", requireOrigin, (req, res) => {
  const adjustment = adjustmentFrom(req.body);
  if (!adjustment) return invalid(res, badAdjustment);
  return send(res, async () => ({ members: await previewAdjustment(adjustment) }));
});

router.post("/adjustments", requireOrigin, (req: AuthRequest, res) => {
  const adjustment = adjustmentFrom(req.body);
  const { reason, entryKey } = req.body ?? {};
  if (!adjustment) return invalid(res, badAdjustment);
  if (!text(reason, 500)) return invalid(res, "Enter the reason for this adjustment.");
  if (typeof entryKey !== "string" || !/^[0-9a-f-]{36}$/i.test(entryKey)) return invalid(res);
  return send(res, () => postAdjustment({ ...adjustment, reason: reason.trim(), entryKey }, req.userId!));
});

function decayFrom(body: unknown): DecaySettings | null {
  const { enabled, graceDays, amount, intervalDays } = (body ?? {}) as Record<string, unknown>;
  const days = (value: unknown, max: number): value is number =>
    Number.isSafeInteger(value) && (value as number) >= 1 && (value as number) <= max;
  if (typeof enabled !== "boolean" || !days(graceDays, 3650) || !days(intervalDays, 365) ||
      typeof amount !== "string" || !/^\d{1,6}(\.\d{1,4})?$/.test(amount) || !Number(amount)) {
    return null;
  }
  return { enabled, graceDays, amount, intervalDays };
}

const badDecay = "Enter whole days of at least 1 and a DKP amount above 0.";

router.get("/decay", (_req, res) => send(res, async () => ({ decay: await getDecay() })));

router.post("/decay/preview", requireOrigin, (req, res) => {
  const settings = decayFrom(req.body);
  if (!settings) return invalid(res, badDecay);
  return send(res, () => previewDecay(settings));
});

router.post("/decay", requireOrigin, (req: AuthRequest, res) => {
  const settings = decayFrom(req.body);
  if (!settings) return invalid(res, badDecay);
  return send(res, () => saveDecay(settings, req.userId!));
});

router.post("/site", requireOrigin, (req: AuthRequest, res) => {
  const { guildName, serverName } = req.body ?? {};
  if (!text(guildName, 64) || !text(serverName, 64)) return invalid(res, "Enter a guild name and a server name.");
  return send(res, () => saveNames(guildName.trim(), serverName.trim(), req.userId!));
});

router.post("/site/banner", requireOrigin, (req: AuthRequest, res) => {
  const { image } = req.body ?? {};
  if (image !== null && typeof image !== "string") return invalid(res);
  return send(res, () => saveBanner(image, req.userId!));
});

export default router;
