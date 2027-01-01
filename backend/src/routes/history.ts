import { Router, type Response } from "express";
import { getCharacterHistory, getRaid, listEvents, listItems, listRaids } from "../services/history.js";
import { getItemDetail, getItemIcon } from "../services/items.js";
import { requireAuth } from "./auth.js";

const router = Router();
router.use(requireAuth);

const id = (value: unknown) => (typeof value === "string" && /^[1-9]\d{0,8}$/.test(value) ? Number(value) : null);
const pageOf = (value: unknown) => (value === undefined ? 1 : id(value));
const badRequest = (res: Response) => res.status(400).json({ error: "Invalid request." });

async function send(res: Response, load: () => Promise<object | null>) {
  try {
    const data = await load();
    if (data) res.json(data);
    else res.status(404).json({ error: "Not found." });
  } catch (error) {
    console.error("History could not be read:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "History is unavailable right now." });
  }
}

router.get("/raids", (req, res) => {
  const page = pageOf(req.query.page);
  const event = req.query.event === undefined ? undefined : id(req.query.event);
  if (page === null || event === null) return badRequest(res);
  return send(res, () => listRaids(page, event));
});

router.get("/raids/:id", (req, res) => {
  const raidId = id(req.params.id);
  if (raidId === null) return badRequest(res);
  return send(res, () => getRaid(raidId));
});

router.get("/items", (req, res) => {
  const page = pageOf(req.query.page);
  const search = req.query.q ?? "";
  if (page === null || typeof search !== "string" || search.length > 64) return badRequest(res);
  return send(res, () => listItems(page, search.trim()));
});

router.get("/item", (req, res) => {
  const name = req.query.name;
  if (typeof name !== "string" || !name || name.length > 255) return badRequest(res);
  return send(res, () => getItemDetail(name));
});

router.get("/item/icon", async (req, res) => {
  const name = req.query.name;
  if (typeof name !== "string" || !name || name.length > 255) return badRequest(res);
  try {
    const icon = await getItemIcon(name);
    if (!icon) {
      res.set("Cache-Control", "private, max-age=3600").sendStatus(404);
      return;
    }
    res.set({ "Cache-Control": "private, max-age=2592000", "X-Content-Type-Options": "nosniff" })
      .type("image/png").send(icon);
  } catch (error) {
    console.error("Item icon failed:", error instanceof Error ? error.message : error);
    res.sendStatus(503);
  }
});

router.get("/events", (_req, res) => send(res, listEvents));

router.get("/characters/:name", (req, res) => {
  const page = pageOf(req.query.page);
  if (page === null || req.params.name.length > 64) return badRequest(res);
  return send(res, () => getCharacterHistory(req.params.name, page));
});

export default router;
