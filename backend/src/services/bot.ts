/**
 * Discord Bot Service
 *
 * Runs as a separate process, connects to Discord
 * Currently for verification; can be extended for raid commands, etc.
 */

import { Client, GatewayIntentBits } from "discord.js";
import config from "../config.js";

export class DiscordBot {
  private client: Client;
  private cfg = config.get();

  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.DirectMessages,
      ],
    });

    this.setupEventHandlers();
  }

  private setupEventHandlers() {
    this.client.once("ready", () => {
      console.log(`✅ Discord Bot ready as: ${this.client.user?.tag}`);
      console.log(`📊 Servers: ${this.client.guilds.cache.size}`);
    });

    this.client.on("error", (error) => {
      console.error("Discord Bot error:", error);
    });

    this.client.on("warn", (warning) => {
      console.warn("Discord Bot warning:", warning);
    });
  }

  async start(): Promise<void> {
    if (!this.cfg.discord.botToken) {
      throw new Error("DISCORD_BOT_TOKEN not configured");
    }

    try {
      await this.client.login(this.cfg.discord.botToken);
      console.log("🤖 Discord Bot connected");
    } catch (error) {
      console.error("Failed to connect Discord Bot:", error);
      throw error;
    }
  }

  async stop(): Promise<void> {
    await this.client.destroy();
    console.log("🤖 Discord Bot disconnected");
  }

  getClient(): Client {
    return this.client;
  }

  isReady(): boolean {
    return this.client.isReady();
  }
}

// Export singleton
export default new DiscordBot();
