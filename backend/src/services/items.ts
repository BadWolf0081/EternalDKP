// Item stats for the hover preview, fetched from Allakhazam once and then served from the database.
import { clean } from "./eqdkp.js";
import { db } from "./profiles.js";

const SOURCE = "https://everquest.allakhazam.com";
const RETRY_MISSING_MS = 7 * 86_400_000;

export interface ItemDetail {
  name: string;
  lines: { text: string; hero?: boolean }[][];
  url: string | null;
}

// Decoded word by word because clean() trims and collapses the spacing between stats.
const decode = (value: string) => value.replace(/&nbsp;/g, " ").split(/(\s+)/)
  .map((part) => (/^\s*$/.test(part) ? part : clean(part))).join("");
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ""));
const comparable = (name: string) => name.toLowerCase().replace(/[`’]/g, "'").replace(/\s+/g, " ").trim();

/** Reduces the remote page to plain text, so none of its markup ever reaches a browser. */
export function parseItem(html: string): ItemDetail | null {
  const body = /<div class="eqitem[^"]*">([\s\S]*?)<\/div>/.exec(html)?.[1];
  const title = body && /<span class="iname">([\s\S]*?)<\/span>\s*(?:<br\s*\/?>)?/.exec(body);
  if (!body || !title) return null;

  const lines = body.slice(title.index + title[0].length).split(/<br\s*\/?>/).slice(0, 60).map((line) =>
    line.trim().split(/(<span class="herosta">[\s\S]*?<\/span>)/)
      .map((part) => ({ text: plain(part), ...(part.startsWith('<span class="herosta">') && { hero: true }) }))
      .filter((part) => part.text.trim()),
  ).filter((line) => line.length);
  const id = /\/db\/item\/(\d+)/.exec(html)?.[1];
  return { name: plain(title[1]).trim(), lines, url: id ? `${SOURCE}/db/item/${id}` : null };
}

async function download(name: string): Promise<ItemDetail | null> {
  const response = await fetch(`${SOURCE}/cluster/ihtml.pl?${new URLSearchParams({ item: name })}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Allakhazam returned ${response.status}`);
  const item = parseItem((await response.text()).slice(0, 100_000));
  // The lookup matches partial names, so anything but this exact item is treated as not found.
  return item && comparable(item.name) === comparable(name) ? item : null;
}

async function load(name: string): Promise<{ item: ItemDetail | null } | null> {
  // Only names from our own loot history and uploaded equipment are looked up.
  const query = { where: { name }, select: { name: true } };
  const known = await db.lootItem.findFirst(query) ?? await db.characterGear.findFirst(query);
  if (!known) return null;

  const cached = await db.itemDetail.findUnique({ where: { name: known.name } });
  if (cached?.detail) return { item: JSON.parse(cached.detail) as ItemDetail };
  if (cached && Date.now() - cached.fetchedAt.getTime() < RETRY_MISSING_MS) return { item: null };

  const item = await download(known.name);
  const row = { detail: item && JSON.stringify(item), fetchedAt: new Date() };
  await db.itemDetail.upsert({ where: { name: known.name }, create: { name: known.name, ...row }, update: row });
  return { item };
}

const pending = new Map<string, ReturnType<typeof load>>();

/** Returns null for an item that is neither in the history nor worn by anyone. Simultaneous requests share one lookup. */
export function getItemDetail(name: string) {
  const key = name.toLowerCase();
  let lookup = pending.get(key);
  if (!lookup) {
    lookup = load(name).finally(() => pending.delete(key));
    pending.set(key, lookup);
  }
  return lookup;
}

const MAX_ICON_BYTES = 100_000;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function get(path: string) {
  const response = await fetch(`${SOURCE}${path}`, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Allakhazam returned ${response.status}`);
  return response;
}

// A page of items asks for many icons at once; only two are fetched from Allakhazam at a time.
const slots: Promise<unknown>[] = [Promise.resolve(), Promise.resolve()];
let turn = 0;
function queued<T>(work: () => Promise<T>): Promise<T> {
  const slot = turn++ % slots.length;
  const result = slots[slot].then(work, work);
  slots[slot] = result.catch(() => undefined);
  return result;
}

async function loadIcon(name: string): Promise<Buffer | null> {
  const detail = await getItemDetail(name);
  const itemId = /\/db\/item\/(\d+)$/.exec(detail?.item?.url ?? "")?.[1];
  if (!itemId) return null;
  const row = await db.itemDetail.findUnique({ where: { name } });
  if (!row) return null;
  if (row.iconId !== null) {
    const stored = await db.itemIcon.findUnique({ where: { id: row.iconId } });
    if (stored) return Buffer.from(stored.image);
  } else if (row.iconCheckedAt && Date.now() - row.iconCheckedAt.getTime() < RETRY_MISSING_MS) {
    return null;
  }

  return queued(async () => {
    // The item's own icon is the first one on its page; the hover preview does not include it.
    const number = /\/pgfx\/item_(\d{1,7})\.png/.exec(await (await get(`/db/item/${itemId}`)).text())?.[1];
    let image: Buffer | null = null;
    if (number) {
      const id = Number(number);
      const stored = await db.itemIcon.findUnique({ where: { id } });
      image = stored ? Buffer.from(stored.image) : Buffer.from(await (await get(`/pgfx/item_${id}.png`)).arrayBuffer());
      if (image.length > MAX_ICON_BYTES || !image.subarray(0, 8).equals(PNG)) throw new Error("Unexpected icon file.");
      if (!stored) await db.itemIcon.createMany({ data: { id, image: new Uint8Array(image) }, skipDuplicates: true });
    }
    await db.itemDetail.update({
      where: { name: row.name }, data: { iconId: number ? Number(number) : null, iconCheckedAt: new Date() },
    });
    return image;
  });
}

const pendingIcons = new Map<string, Promise<Buffer | null>>();

/** The item's icon as PNG bytes, or null when there is none. */
export function getItemIcon(name: string) {
  const key = name.toLowerCase();
  let lookup = pendingIcons.get(key);
  if (!lookup) {
    lookup = loadIcon(name).finally(() => pendingIcons.delete(key));
    pendingIcons.set(key, lookup);
  }
  return lookup;
}
