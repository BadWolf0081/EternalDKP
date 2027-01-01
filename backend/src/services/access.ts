// Officer levels: which Discord role grants what. Holders of the configured admin role can do everything.
import type { Prisma } from "../generated/profile/client.js";
import config from "../config.js";
import discordService from "./discord.js";
import { db } from "./profiles.js";

export const PERMISSIONS = [
  "raids.add", "raids.delete", "loot", "adjustments", "characters", "decay", "site",
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export interface Level {
  level: "officer" | "junior";
  rankName: string;
  roleId: string | null;
  permissions: Permission[];
}

export interface Access {
  isAdmin: boolean;
  permissions: Permission[];
}

const DEFAULTS: Level[] = [
  { level: "officer", rankName: "Officer", roleId: null, permissions: [] },
  { level: "junior", rankName: "Junior Officer", roleId: null, permissions: [] },
];

export async function getLevels(client: Prisma.TransactionClient = db): Promise<Level[]> {
  const rows = await client.rankRole.findMany();
  return DEFAULTS.map((fallback) => {
    const row = rows.find((candidate) => candidate.level === fallback.level);
    return row
      ? { level: fallback.level, rankName: row.rankName, roleId: row.roleId, permissions: JSON.parse(row.permissions) }
      : fallback;
  });
}

export async function saveLevels(levels: Level[], adminId: string): Promise<void> {
  await db.$transaction(levels.map(({ level, rankName, roleId, permissions }) => {
    const row = { rankName, roleId, permissions: JSON.stringify(permissions), updatedBy: adminId };
    return db.rankRole.upsert({ where: { level }, create: { level, ...row }, update: row });
  }));
}

/** Read from Discord on every request, so removing a role takes effect immediately. */
export async function accessFor(userId: string): Promise<Access> {
  const { serverId, adminRoleId } = config.get().discord;
  if (serverId && adminRoleId && await discordService.hasAdminRole(serverId, userId)) {
    return { isAdmin: true, permissions: [...PERMISSIONS] };
  }
  const none: Access = { isAdmin: false, permissions: [] };
  if (!serverId) return none;
  try {
    const levels = (await getLevels()).filter((level) => level.roleId && level.permissions.length);
    if (!levels.length) return none;
    const { roles } = await discordService.getGuildMember(serverId, userId);
    const granted = new Set(levels.filter((level) => roles.includes(level.roleId!)).flatMap((l) => l.permissions));
    return { isAdmin: false, permissions: PERMISSIONS.filter((permission) => granted.has(permission)) };
  } catch (error) {
    console.error("Permission check failed:", error instanceof Error ? error.message : error);
    return none;
  }
}

/** Everything the permissions page chooses from. */
export async function permissionChoices() {
  const ranks = await db.rosterCharacter.findMany({
    where: { guildRank: { not: null } }, distinct: ["guildRank"], select: { guildRank: true },
  });
  let roles: { id: string; name: string }[] = [];
  let rolesError: string | null = null;
  try {
    roles = await discordService.getRoles(config.get().discord.serverId!);
  } catch (error) {
    console.error("Loading Discord roles failed:", error instanceof Error ? error.message : error);
    rolesError = "Discord roles could not be loaded. Check the bot token and server id.";
  }
  return { levels: await getLevels(), ranks: ranks.map((r) => r.guildRank!).sort(), roles, rolesError };
}
