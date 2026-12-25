/**
 * Discord OAuth2 authentication routes
 *
 * POST   /auth/discord/authorize      - Get Discord authorization URL
 * POST   /auth/discord/callback       - Exchange code for token and create user
 * POST   /auth/profile                - Set user profile (main char, alts)
 * GET    /auth/me                     - Get current user (requires session)
 * POST   /auth/logout                 - Logout current user
 */

import { Request, Response, Router } from "express";
import crypto from "crypto";
import discordService from "../services/discord.js";

const router = Router();

// Simple session storage (replace with database later)
const sessions = new Map<string, { userId: string; userData: any; createdAt: number }>();

interface AuthRequest extends Request {
  userId?: string;
  sessionId?: string;
  user?: any;
}

// Middleware to check session
const requireAuth = (req: AuthRequest, res: Response, next: Function) => {
  const sessionId = req.cookies?.sessionId;

  if (!sessionId) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const session = sessions.get(sessionId);
  if (!session) {
    res.status(401).json({ error: "Session expired" });
    return;
  }

  req.userId = session.userId;
  req.user = session.userData;
  req.sessionId = sessionId;
  next();
};

/**
 * POST /auth/discord/authorize
 * Get Discord OAuth authorization URL
 */
router.post("/discord/authorize", (req: AuthRequest, res: Response) => {
  try {
    const { redirectUri } = req.body;

    if (!redirectUri) {
      res.status(400).json({ error: "redirectUri required" });
      return;
    }

    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = discordService.getAuthorizationUrl(redirectUri, state);

    res.json({
      authUrl,
      state,
    });
  } catch (error) {
    console.error("Authorization error:", error);
    res.status(500).json({ error: "Failed to generate authorization URL" });
  }
});

/**
 * POST /auth/discord/callback
 * Exchange authorization code for token and create/authenticate user
 */
router.post("/discord/callback", async (req: AuthRequest, res: Response) => {
  try {
    const { code, redirectUri } = req.body;

    if (!code || !redirectUri) {
      res.status(400).json({ error: "code and redirectUri required" });
      return;
    }

    const tokenData = await discordService.exchangeCodeForToken(code, redirectUri);
    const discordUser = await discordService.getCurrentUser(tokenData.access_token);

    const inAllowedServer = await discordService.isUserInAllowedServer(
      tokenData.access_token
    );

    if (!inAllowedServer) {
      res.status(403).json({
        error: "Not a member of allowed server",
        message: "You must be a member of the allowed Discord server to sign up",
      });
      return;
    }

    // Create session
    const sessionId = crypto.randomBytes(32).toString("hex");
    const userData = {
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

    sessions.set(sessionId, {
      userId: discordUser.id,
      userData,
      createdAt: Date.now(),
    });

    // Set session cookie
    res.cookie("sessionId", sessionId, {
      httpOnly: true,
      secure: false, // Set to true in production with HTTPS
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      sameSite: "lax",
    });

    res.json({
      success: true,
      user: userData,
      message: "Please complete your profile to continue",
    });
  } catch (error) {
    console.error("Callback error:", error);
    res.status(400).json({
      error: "Authentication failed",
      message: error instanceof Error ? error.message : "Unknown error",
    });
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
router.post("/profile", requireAuth, (req: AuthRequest, res: Response) => {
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
router.post("/logout", (req: AuthRequest, res: Response) => {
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
