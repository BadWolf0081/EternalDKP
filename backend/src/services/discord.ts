/**
 * Discord OAuth2 and verification service
 *
 * Handles:
 * - OAuth2 authorization flow (Sign in with Discord)
 * - Guild membership verification
 * - Admin role checking
 * - User profile creation
 */

import config from "../config.js";

interface DiscordUser {
  id: string;
  username: string;
  global_name: string | null;
  avatar: string | null;
  discriminator: string;
  email: string;
  verified: boolean;
}

interface DiscordGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  permissions: string;
}

interface DiscordGuildMember {
  user?: DiscordUser;
  nick: string | null;
  roles: string[];
  joined_at: string;
}

export class DiscordMemberNotFoundError extends Error {}

export class DiscordService {
  private static readonly DISCORD_API = "https://discord.com/api/v10";
  private static readonly SCOPES = ["identify", "guilds"];

  private cfg = config.get();

  /**
   * Get Discord OAuth authorization URL
   * User redirects to this URL to authorize the app
   */
  getAuthorizationUrl(redirectUri: string, state: string): string {
    if (!this.cfg.discord.clientId) {
      throw new Error("DISCORD_CLIENT_ID not configured");
    }

    const params = new URLSearchParams({
      client_id: this.cfg.discord.clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: DiscordService.SCOPES.join(" "),
      state,
    });

    return `https://discord.com/oauth2/authorize?${params.toString()}`;
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(code: string, redirectUri: string): Promise<{
    access_token: string;
    refresh_token: string;
    expires_in: number;
  }> {
    if (!this.cfg.discord.clientId || !this.cfg.discord.clientSecret) {
      throw new Error("Discord OAuth not configured");
    }

    const response = await fetch(`${DiscordService.DISCORD_API}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.cfg.discord.clientId,
        client_secret: this.cfg.discord.clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        scope: DiscordService.SCOPES.join(" "),
      }).toString(),
    });

    if (!response.ok) {
      throw new Error(`Discord token exchange failed (HTTP ${response.status})`);
    }

    return response.json();
  }

  /**
   * Get current user info from Discord
   */
  async getCurrentUser(accessToken: string): Promise<DiscordUser> {
    const response = await fetch(`${DiscordService.DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch Discord user");
    }

    return response.json();
  }

  /**
   * Get user's guilds (servers)
   * Returns guilds where the user is a member
   */
  async getUserGuilds(accessToken: string): Promise<DiscordGuild[]> {
    const response = await fetch(`${DiscordService.DISCORD_API}/users/@me/guilds`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch user guilds");
    }

    return response.json();
  }

  /**
   * Check if user is in the configured server
   */
  async isUserInAllowedServer(accessToken: string): Promise<boolean> {
    if (!this.cfg.discord.serverId) {
      throw new Error("DISCORD_SERVER_ID not configured");
    }

    const guilds = await this.getUserGuilds(accessToken);
    return guilds.some((g) => g.id === this.cfg.discord.serverId);
  }

  /**
   * Get guild member info (requires bot token)
   * Used to verify role membership
   */
  async getGuildMember(
    guildId: string,
    userId: string
  ): Promise<DiscordGuildMember> {
    if (!this.cfg.discord.botToken) {
      throw new Error("DISCORD_BOT_TOKEN not configured");
    }

    const response = await fetch(
      `${DiscordService.DISCORD_API}/guilds/${guildId}/members/${userId}`,
      {
        headers: { Authorization: `Bot ${this.cfg.discord.botToken}` },
      }
    );

    if (!response.ok) {
      if (response.status === 404) {
        throw new DiscordMemberNotFoundError("User not found in guild");
      }
      throw new Error("Failed to fetch guild member");
    }

    return response.json();
  }

  /** The server's roles, without @everyone (requires bot token). */
  async getRoles(guildId: string): Promise<{ id: string; name: string }[]> {
    if (!this.cfg.discord.botToken) {
      throw new Error("DISCORD_BOT_TOKEN not configured");
    }
    const response = await fetch(`${DiscordService.DISCORD_API}/guilds/${guildId}/roles`, {
      headers: { Authorization: `Bot ${this.cfg.discord.botToken}` },
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch guild roles (HTTP ${response.status})`);
    }
    const roles: { id: string; name: string; position: number }[] = await response.json();
    return roles
      .filter((role) => role.id !== guildId)
      .sort((a, b) => b.position - a.position)
      .map(({ id, name }) => ({ id, name }));
  }

  /**
   * Check if user has admin role
   */
  async hasAdminRole(guildId: string, userId: string): Promise<boolean> {
    if (!this.cfg.discord.adminRoleId) {
      return false; // No admin role configured
    }

    try {
      const member = await this.getGuildMember(guildId, userId);
      return member.roles.includes(this.cfg.discord.adminRoleId);
    } catch (error) {
      console.error("Error checking admin role:", error);
      return false;
    }
  }

  /**
   * Verify OAuth configuration
   */
  validateConfiguration(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!this.cfg.discord.clientId) {
      errors.push("DISCORD_CLIENT_ID not configured");
    }
    if (!this.cfg.discord.clientSecret) {
      errors.push("DISCORD_CLIENT_SECRET not configured");
    }
    if (!this.cfg.discord.botToken) {
      errors.push("DISCORD_BOT_TOKEN not configured");
    }
    if (!this.cfg.discord.serverId) {
      errors.push("DISCORD_SERVER_ID not configured");
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

// Export singleton instance
export default new DiscordService();
