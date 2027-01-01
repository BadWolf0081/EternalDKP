import crypto from "node:crypto";
import { db } from "./profiles.js";

export interface UserData {
  discordId: string;
  username: string;
  displayName: string;
  avatar: string | null;
}

export const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

const hash = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

const sessions = {
  /** Records the Discord account and returns a new session token. */
  async login(user: UserData): Promise<string> {
    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date();
    const { discordId, username, displayName } = user;
    await db.$transaction(async (tx) => {
      const profile = await tx.characterProfile.findUnique({ where: { discordId } });
      const data = {
        username,
        displayName,
        lastLoginAt: now,
        mainCharacter: profile?.mainCharacter || null,
        alts: (profile && (JSON.parse(profile.alts) as string[]).join(", ")) || null,
      };
      await tx.discordUser.upsert({ where: { discordId }, create: { discordId, ...data }, update: data });
      await tx.loginSession.deleteMany({ where: { expiresAt: { lte: now } } });
      await tx.loginSession.create({
        data: {
          tokenHash: hash(token),
          discordId,
          userData: JSON.stringify(user),
          expiresAt: new Date(now.getTime() + SESSION_LIFETIME_MS),
        },
      });
    });
    return token;
  },

  async find(token: string): Promise<UserData | null> {
    const session = await db.loginSession.findUnique({ where: { tokenHash: hash(token) } });
    return session && session.expiresAt.getTime() > Date.now() ? JSON.parse(session.userData) : null;
  },

  async end(token: string): Promise<void> {
    await db.loginSession.deleteMany({ where: { tokenHash: hash(token) } });
  },
};

export default sessions;
