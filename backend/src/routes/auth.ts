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
import discordService from "../services/discord.js";

const router = Router();

// Simple session storage (replace with database later)
interface UserData {
  discordId: string;
  displayName: string;
  email: string;
  avatar: string | null;
  profileComplete: boolean;
  mainCharacter: string | null;
  alts: string[];
}

const sessions = new Map<string, { userId: string; userData: UserData; createdAt: number }>();
const pendingStates = new Map<string, { browserToken: string; expiresAt: number }>();
const sessionLifetime = 7 * 24 * 60 * 60 * 1000;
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
export const requireAuth = (req: AuthRequest, res: Response, next: NextFunction) => {
  const sessionId = req.cookies?.sessionId;

  if (!sessionId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const session = sessions.get(sessionId);
  if (!session || Date.now() - session.createdAt >= sessionLifetime) {
    sessions.delete(sessionId);
    res.status(401).json({ error: "Session expired" });
    return;
  }

  req.userId = session.userId;
  req.user = session.userData;
  req.sessionId = sessionId;
  next();
};

const requireOrigin = (req: Request, res: Response, next: NextFunction) => {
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

    // Create session
    const sessionId = crypto.randomBytes(32).toString("hex");
    const userData: UserData = {
      discordId: discordUser.id,
      displayName: discordUser.global_name || discordUser.username,
      email: discordUser.email,
      avatar: discordUser.avatar
        ? `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png`
        : null,
      profileComplete: false,
      mainCharacter: null,
      alts: [],
    };

    if (typeof req.cookies?.sessionId === "string") {
      sessions.delete(req.cookies.sessionId);
    }
    sessions.set(sessionId, {
      userId: discordUser.id,
      userData,
      createdAt: Date.now(),
    });

    // Set session cookie
    res.cookie("sessionId", sessionId, {
      httpOnly: true,
      secure: secureCookie,
      maxAge: sessionLifetime,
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
router.post("/profile", requireOrigin, requireAuth, (req: AuthRequest, res: Response) => {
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

    // Update session with profile data
    if (req.sessionId) {
      const session = sessions.get(req.sessionId);
      if (session) {
        session.userData = {
          ...session.userData,
          mainCharacter,
          alts,
          profileComplete: true,
        };
      }
    }

    // TODO: Save to database
    // const user = await db.user.update({
    //   where: { discordId: req.userId },
    //   data: {
    //     mainCharacter,
    //     alts: JSON.stringify(alts),
    //     profileComplete: true,
    //   },
    // });

    res.json({
      success: true,
      message: "Profile created successfully",
      user: {
        ...req.user,
        mainCharacter,
        alts,
        profileComplete: true,
      },
    });
  } catch (error) {
    console.error("Profile error:", error);
    res.status(500).json({ error: "Failed to save profile" });
  }
});

/**
 * GET /auth/me
 * Get current user (requires session)
 */
router.get("/me", requireAuth, (req: AuthRequest, res: Response) => {
  res.json(req.user);
});

/**
 * POST /auth/logout
 * Logout and invalidate session
 */
router.post("/logout", requireOrigin, (req: AuthRequest, res: Response) => {
  const sessionId = req.cookies?.sessionId;

  if (sessionId) {
    sessions.delete(sessionId);
  }

  res.clearCookie("sessionId");
  res.json({
    success: true,
    message: "Logged out successfully",
  });
});

export default router;
