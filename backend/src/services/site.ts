// How the site presents the guild: names and banner.
import { db, ProfileError } from "./profiles.js";

const DEFAULTS = { guildName: "Echoes in Eternity", serverName: "Povar" };
export const MAX_BANNER_BYTES = 800_000;

const SIGNATURES: Record<string, (bytes: Buffer) => boolean> = {
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/webp": (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
};

export async function getSite() {
  const row = await db.siteSetting.findUnique({
    where: { id: 1 }, select: { guildName: true, serverName: true, bannerType: true, updatedAt: true },
  });
  return {
    guildName: row?.guildName ?? DEFAULTS.guildName,
    serverName: row?.serverName ?? DEFAULTS.serverName,
    // The version changes the address, so a replaced banner is not served from cache.
    bannerUrl: row?.bannerType ? `/api/site/banner?v=${row.updatedAt.getTime()}` : null,
  };
}

export async function getBanner() {
  const row = await db.siteSetting.findUnique({ where: { id: 1 }, select: { banner: true, bannerType: true } });
  return row?.banner && row.bannerType ? { bytes: Buffer.from(row.banner), type: row.bannerType } : null;
}

async function save(data: Partial<typeof DEFAULTS> & { banner?: Uint8Array<ArrayBuffer> | null; bannerType?: string | null }, adminId: string) {
  await db.siteSetting.upsert({
    where: { id: 1 },
    create: { id: 1, ...DEFAULTS, ...data, updatedBy: adminId },
    update: { ...data, updatedBy: adminId },
  });
}

export const saveNames = (guildName: string, serverName: string, adminId: string) =>
  save({ guildName, serverName }, adminId);

/** Takes a base64 data URL; null removes the banner. */
export async function saveBanner(image: string | null, adminId: string): Promise<void> {
  if (image === null) return save({ banner: null, bannerType: null }, adminId);
  const [, type, encoded] = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(image) ?? [];
  const bytes = Buffer.from(encoded ?? "", "base64");
  if (!type || !SIGNATURES[type]?.(bytes)) throw new ProfileError("The banner must be a PNG, JPEG or WebP image.");
  if (bytes.length > MAX_BANNER_BYTES) throw new ProfileError("That banner is too large.");
  await save({ banner: new Uint8Array(bytes), bannerType: type }, adminId);
}
