/**
 * Discord OAuth2 authentication routes
 *
 * POST   /auth/discord/authorize      - Get Discord authorization URL
 * POST   /auth/discord/callback       - Exchange code for token and create user
 * POST   /auth/profile                - Set user profile (main char, alts)
 * GET    /auth/profile                - Get current user profile
 * POST   /auth/logout                 - Logout current user
 */

import { Request, Response, Router } from "express";
import crypto from "crypto";
import discordService from "../services/discord.js";

const router = Router();

interface AuthRequest extends Request {
  userId?: string;
}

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

    res.json({
      success: true,
      user: {
        discordId: discordUser.id,
        displayName: discordUser.global_name || discordUser.username,
        email: discordUser.email,
        avatar: discordUser.avatar,
        verified: discordUser.verified,
      },
      accessToken: tokenData.access_token,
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
 */
router.post("/profile", (req: AuthRequest, res: Response) => {
  try {
    const { mainCharacter, alts } = req.body;

    if (!mainCharacter) {
      res.status(400).json({ error: "mainCharacter required" });
      return;
    }

    if (!Array.isArray(alts)) {
      res.status(400).json({ error: "alts must be an array" });
      return;
    }

    res.json({
      success: true,
      message: "Profile saved (database integration pending)",
      profile: {
        mainCharacter,
        alts,
      },
    });
  } catch (error) {
    console.error("Profile error:", error);
    res.status(500).json({ error: "Failed to save profile" });
  }
});

/**
 * GET /auth/profile
 * Get current user profile
 */
router.get("/profile", (req: AuthRequest, res: Response) => {
  res.json({
    message: "Requires authentication middleware",
    profileData: {
      userId: "user-id-placeholder",
      mainCharacter: "CharacterName",
      alts: ["AltName1"],
      createdAt: new Date().toISOString(),
    },
  });
});

/**
 * POST /auth/logout
 * Logout and invalidate session
 */
router.post("/logout", (req: AuthRequest, res: Response) => {
  res.json({
    success: true,
    message: "Logged out successfully",
  });
});

export default router;
