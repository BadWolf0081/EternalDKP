/**
 * Discord OAuth2 authentication routes
 *
 * GET    /auth/discord/start          - Start Discord authorization
 * GET    /auth/discord/callback       - Exchange code for token and create user
 * POST   /auth/profile                - Set user profile (main char, alts)
 * GET    /auth/me                     - Get current user (requires session)
 * POST   /auth/logout                 - Logout current user
 */

import { NextFunction, Request, Response, Router } from "express";
import crypto from "crypto";
import config from "../config.js";
import { accessFor, type Permission } from "../services/access.js";
import discordService from "../services/discord.js";
import profiles, { ProfileError } from "../services/profiles.js";
import sessions, { SESSION_LIFETIME_MS, type UserData } from "../services/sessions.js";

const router = Router();

const pendingStates = new Map<string, { browserToken: string; expiresAt: number }>();
const stateLifetime = 10 * 60 * 1000;
const appOrigin = config.get().server.appOrigin;
const redirectUri = `${appOrigin}/auth/discord/callback`;
const secureCookie = new URL(appOrigin).protocol === "https:";
const stateCookieOptions = {
  httpOnly: true,
  secure: secureCookie,
  sameSite: "lax" as const,
  path: "/auth/discord/callback",
};

export interface AuthRequest extends Request {
  userId?: string;
  sessionId?: string;
  user?: UserData;
}

// Middleware to check session
export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction) => {
  const sessionId = req.cookies?.sessionId;

  if (typeof sessionId !== "string" || !sessionId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  try {
    const user = await sessions.find(sessionId);
    if (!user) {
      res.status(401).json({ error: "Session expired" });
      return;
    }
    req.userId = user.discordId;
    req.user = user;
    req.sessionId = sessionId;
    next();
  } catch (error) {
    console.error("Session storage error:", error instanceof Error ? error.message : error);
    res.status(503).json({ error: "Login is unavailable. Try again later." });
  }
};

/** For routes that show less to visitors instead of refusing them. */
export const isSignedIn = async (req: Request): Promise<boolean> => {
  const sessionId = req.cookies?.sessionId;
  if (typeof sessionId !== "string" || !sessionId) return false;
  try {
    return Boolean(await sessions.find(sessionId));
  } catch (error) {
    console.error("Session storage error:", error instanceof Error ? error.message : error);
    return false;
  }
};

export const requireOrigin = (req: Request, res: Response, next: NextFunction) => {
  if (req.get("origin") !== appOrigin) {
    res.status(403).json({ error: "Invalid request origin" });
    return;
  }
  next();
};

router.get("/discord/start", (req: Request, res: Response) => {
  if (req.get("host")?.toLowerCase() !== new URL(appOrigin).host.toLowerCase()) {
    res.status(400).send("Open the application using the configured APP_ORIGIN.");
    return;
  }
  try {
    for (const [key, pending] of pendingStates) {
      if (pending.expiresAt <= Date.now()) pendingStates.delete(key);
    }
    const state = crypto.randomBytes(32).toString("hex");
    const browserToken = crypto.randomBytes(32).toString("hex");
    const authUrl = discordService.getAuthorizationUrl(redirectUri, state);
    pendingStates.set(state, { browserToken, expiresAt: Date.now() + stateLifetime });
    res.cookie("oauthBrowser", browserToken, { ...stateCookieOptions, maxAge: stateLifetime });
    res.set("Cache-Control", "no-store").redirect(authUrl);
  } catch (error) {
    console.error("Authorization error:", error);
    res.redirect(`${appOrigin}/?auth_error=failed`);
  }
});

router.get("/discord/callback", async (req: AuthRequest, res: Response) => {
  res.set("Cache-Control", "no-store");
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const pending = pendingStates.get(state);
  if (state) pendingStates.delete(state);
  const browserToken = req.cookies?.oauthBrowser;
  res.clearCookie("oauthBrowser", stateCookieOptions);
  if (!pending || pending.expiresAt <= Date.now() || typeof browserToken !== "string" ||
      browserToken !== pending.browserToken) {
    res.redirect(`${appOrigin}/?auth_error=invalid_state`);
    return;
  }
  if (req.query.error) {
    res.redirect(`${appOrigin}/?auth_error=denied`);
    return;
  }
  const code = typeof req.query.code === "string" ? req.query.code : "";
  if (!code) {
    res.redirect(`${appOrigin}/?auth_error=failed`);
    return;
  }
  try {
    const tokenData = await discordService.exchangeCodeForToken(code, redirectUri);
    const discordUser = await discordService.getCurrentUser(tokenData.access_token);

    const inAllowedServer = await discordService.isUserInAllowedServer(
      tokenData.access_token
    );

    if (!inAllowedServer) {
      res.redirect(`${appOrigin}/?auth_error=not_member`);
      return;
    }

    if (typeof req.cookies?.sessionId === "string") {
      await sessions.end(req.cookies.sessionId);
    }
    const sessionId = await sessions.login({
      discordId: discordUser.id,
      username: discordUser.username,
      displayName: discordUser.global_name || discordUser.username,
      avatar: discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
        : null,
    });

    // Set session cookie
    res.cookie("sessionId", sessionId, {
      httpOnly: true,
      secure: secureCookie,
      maxAge: SESSION_LIFETIME_MS,
      sameSite: "lax",
    });

    res.redirect(`${appOrigin}/`);
  } catch (error) {
    console.error("Callback error:", error);
    res.redirect(`${appOrigin}/?auth_error=failed`);
  }
});

/**
 * POST /auth/profile
 * Create/update user profile
 *
 * Body:
 * {
 *   mainCharacter: "CharacterName",
 *   alts: ["AltName1", "AltName2"]
 * }
 */
const isAdmin = async (userId: string) => (await accessFor(userId)).isAdmin;

export const requirePermission = (permission: Permission) =>
  async (req: AuthRequest, res: Response, next: NextFunction) => {
    if ((await accessFor(req.userId!)).permissions.includes(permission)) next();
    else res.status(403).json({ error: "You do not have permission to do that." });
  };

// Checked against Discord on every request, so removing the role takes effect immediately.
export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction) => {
  if (await isAdmin(req.userId!)) next();
  else res.status(403).json({ error: "Admin role required" });
};

const currentUser = async (req: AuthRequest) => {
  const profile = await profiles.get(req.userId!);
  return {
    ...req.user,
    ...profile,
    profileComplete: profile.mainCharacter !== null,
    ...(await accessFor(req.userId!)),
  };
};

function fail(res: Response, error: unknown) {
  if (error instanceof ProfileError) {
    res.status(409).json({ error: error.message });
    return;
  }
  console.error("Profile storage error:", error instanceof Error ? error.message : error);
  res.status(503).json({ error: "Character links are unavailable. Try again later." });
}

router.post("/profile", requireOrigin, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { mainCharacter, alts } = req.body;

    // Validate main character
    if (!mainCharacter || typeof mainCharacter !== "string") {
      res.status(400).json({ error: "mainCharacter required (string)" });
      return;
    }

    if (mainCharacter.length < 1 || mainCharacter.length > 64) {
      res.status(400).json({ error: "Main character name must be 1-64 characters" });
      return;
    }

    // Validate alts
    if (!Array.isArray(alts)) {
      res.status(400).json({ error: "alts must be an array" });
      return;
    }

    if (alts.length > 50) {
      res.status(400).json({ error: "Cannot have more than 50 alts" });
      return;
    }

    // Validate each alt
    for (const alt of alts) {
      if (typeof alt !== "string") {
        res.status(400).json({ error: "Alt names must be strings" });
        return;
      }
      if (alt.length < 1 || alt.length > 64) {
        res.status(400).json({ error: "Alt names must be 1-64 characters" });
        return;
      }
      if (alt.toLowerCase() === mainCharacter.toLowerCase()) {
        res.status(400).json({ error: "Alt cannot be the same as main character" });
        return;
      }
    }

    // An admin is the verifier, so their own officer claims need no approval.
    await profiles.save(req.userId!, mainCharacter, alts, req.user!.displayName, await isAdmin(req.userId!));
    res.json({ success: true, user: await currentUser(req) });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/main-change", requireOrigin, requireAuth, async (req: AuthRequest, res: Response) => {
  const toMain = req.body?.toMain;
  if (typeof toMain !== "string" || toMain.length < 1 || toMain.length > 64) {
    res.status(400).json({ error: "toMain required (string)" });
    return;
  }
  try {
    await profiles.requestMainChange(req.userId!, req.user!.displayName, toMain);
    res.json({ success: true, user: await currentUser(req) });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/main-change/withdraw", requireOrigin, requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await profiles.withdrawMainChange(req.userId!);
    res.json({ success: true, user: await currentUser(req) });
  } catch (error) {
    fail(res, error);
  }
});

router.get("/admin/main-changes", requireAuth, requirePermission("characters"), async (_req, res: Response) => {
  try {
    res.set("Cache-Control", "no-store").json({ requests: await profiles.listPending() });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/admin/main-changes/:id", requireOrigin, requireAuth, requirePermission("characters"), async (req: AuthRequest, res: Response) => {
  if (typeof req.body?.approve !== "boolean") {
    res.status(400).json({ error: "approve required (boolean)" });
    return;
  }
  try {
    await profiles.decide(req.params.id, req.userId!, req.body.approve);
    res.json({ success: true });
  } catch (error) {
    fail(res, error);
  }
});

router.get("/admin/members", requireAuth, requirePermission("characters"), async (_req, res: Response) => {
  try {
    res.set("Cache-Control", "no-store").json({ members: await profiles.listLinked() });
  } catch (error) {
    fail(res, error);
  }
});

router.post("/admin/unlink", requireOrigin, requireAuth, requirePermission("characters"), async (req: AuthRequest, res: Response) => {
  const { discordId, name } = req.body ?? {};
  if (typeof discordId !== "string" || !discordId || discordId.length > 32 ||
      typeof name !== "string" || !name || name.length > 64) {
    res.status(400).json({ error: "discordId and name required (strings)" });
    return;
  }
  try {
    await profiles.unlink(discordId, name, req.userId!);
    res.json({ success: true });
  } catch (error) {
    fail(res, error);
  }
});

/**
 * GET /auth/me
 * Get current user (requires session)
 */
router.get("/me", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    res.set("Cache-Control", "no-store").json(await currentUser(req));
  } catch (error) {
    fail(res, error);
  }
});

/**
 * POST /auth/logout
 * Logout and invalidate session
 */
router.post("/logout", requireOrigin, async (req: AuthRequest, res: Response) => {
  const sessionId = req.cookies?.sessionId;

  if (typeof sessionId === "string") {
    try {
      await sessions.end(sessionId);
    } catch (error) {
      console.error("Session storage error:", error instanceof Error ? error.message : error);
      res.status(503).json({ error: "Could not log out. Try again later." });
      return;
    }
  }

  res.clearCookie("sessionId");
  res.json({
    success: true,
    message: "Logged out successfully",
  });
});

export default router;
