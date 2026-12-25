import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface ConfigSection {
  [key: string]: string | number | boolean;
}

export interface Config {
  database: {
    host: string;
    port: number;
    user: string;
    password: string;
    database: string;
    url?: string;
  };
  discord: {
    clientId?: string;
    clientSecret?: string;
    botToken?: string;
    serverId?: string;
    adminRoleId?: string;
  };
  server: {
    env: string;
    port: number;
    secretKey: string;
    appOrigin: string;
  };
  logging: {
    level: string;
    format: string;
  };
  api: {
    rateLimitRequests: number;
    rateLimitWindowMs: number;
    corsOrigins: string[];
  };
  standings: {
    snapshotPath: string;
    viewerIds: string[];
  };
}

export class ConfigManager {
  private config: Config;

  constructor() {
    this.config = this.loadConfig();
  }

  private loadConfig(): Config {
    // Priority: ENV > config.ini > defaults
    const appOrigin = String(process.env.APP_ORIGIN || this.getFromIni("server", "app_origin", "http://localhost:5173"));
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(appOrigin);
    } catch {
      throw new Error("APP_ORIGIN must be a valid HTTP(S) origin");
    }
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.origin !== appOrigin) {
      throw new Error("APP_ORIGIN must be an HTTP(S) origin without a path or trailing slash");
    }
    const dbUrl = process.env.DATABASE_URL || this.getFromIni("database", "url");
    const databaseConfig = {
      host: String(process.env.DB_HOST || this.getFromIni("database", "host", "127.0.0.1")),
      port: parseInt(String(process.env.DB_PORT || this.getFromIni("database", "port", "3306"))),
      user: String(process.env.DB_USER || this.getFromIni("database", "user", "eternaldkp")),
      password: String(process.env.DB_PASSWORD || this.getFromIni("database", "password", "")),
      database: String(process.env.DB_NAME || this.getFromIni("database", "database", "eternaldkp")),
      ...(dbUrl && { url: String(dbUrl) }),
    };

    const discordConfig = {
      clientId: (process.env.DISCORD_CLIENT_ID || this.getFromIni("discord", "client_id") || undefined) as string | undefined,
      clientSecret: (process.env.DISCORD_CLIENT_SECRET || this.getFromIni("discord", "client_secret") || undefined) as string | undefined,
      botToken: (process.env.DISCORD_BOT_TOKEN || this.getFromIni("discord", "bot_token") || undefined) as string | undefined,
      serverId: (process.env.DISCORD_SERVER_ID || this.getFromIni("discord", "server_id") || undefined) as string | undefined,
      adminRoleId: (process.env.DISCORD_ADMIN_ROLE_ID || this.getFromIni("discord", "admin_role_id") || undefined) as string | undefined,
    };

    const corsOriginsStr =
      process.env.CORS_ORIGINS ||
      this.getFromIni("api", "cors_origins", "http://localhost:5173,http://localhost:3000");
    const corsOrigins = typeof corsOriginsStr === "string" ? corsOriginsStr.split(",").map((s) => s.trim()) : [];

    return {
      database: databaseConfig,
      discord: discordConfig,
      server: {
        env: String(process.env.NODE_ENV || this.getFromIni("server", "env", "development")),
        port: parseInt(String(process.env.PORT || this.getFromIni("server", "port", "5000"))),
        secretKey: String(process.env.SECRET_KEY || this.getFromIni("server", "secret_key", "dev-secret")),
        appOrigin,
      },
      logging: {
        level: String(process.env.LOG_LEVEL || this.getFromIni("logging", "level", "info")),
        format: String(process.env.LOG_FORMAT || this.getFromIni("logging", "format", "text")),
      },
      api: {
        rateLimitRequests: parseInt(String(this.getFromIni("api", "rate_limit_requests", "100"))),
        rateLimitWindowMs: parseInt(String(this.getFromIni("api", "rate_limit_window_ms", "60000"))),
        corsOrigins,
      },
      standings: {
        snapshotPath: String(process.env.STANDINGS_SNAPSHOT_PATH || this.getFromIni("standings", "snapshot_path", "")),
        viewerIds: String(process.env.STANDINGS_VIEWER_IDS || this.getFromIni("standings", "viewer_discord_ids", ""))
          .split(",").map((id) => id.trim()).filter(Boolean),
      },
    };
  }

  private getFromIni(section: string, key: string, defaultValue?: string | number): string | number | undefined {
    try {
      const configPath = path.join(__dirname, "..", "..", "config.ini");
      if (!fs.existsSync(configPath)) {
        return defaultValue;
      }

      const content = fs.readFileSync(configPath, "utf-8");
      const lines = content.split("\n");
      let inSection = false;

      for (const line of lines) {
        const trimmed = line.trim();

        // Skip comments
        if (trimmed.startsWith("#")) continue;

        // Check for section header
        if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
          const currentSection = trimmed.slice(1, -1);
          inSection = currentSection === section;
          continue;
        }

        // Look for key in current section
        if (inSection && trimmed.includes("=")) {
          const [configKey, ...valueParts] = trimmed.split("=");
          const configKeyTrimmed = configKey.trim().replace(/_/g, "_");
          const keyToMatch = key.replace(/_/g, "_");

          if (configKeyTrimmed.toLowerCase() === keyToMatch.toLowerCase()) {
            return valueParts.join("=").trim();
          }
        }
      }

      return defaultValue;
    } catch (error) {
      console.warn(`Failed to read config: ${error}`);
      return defaultValue;
    }
  }

  public get(): Config {
    return this.config;
  }

  public getDatabaseUrl(): string {
    if (this.config.database.url) {
      return this.config.database.url;
    }
    const { host, port, user, password, database } = this.config.database;
    return `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${encodeURIComponent(database)}`;
  }

  public logConfig(): void {
    console.log(`
  ✅ Configuration Loaded
  ├── Environment: ${this.config.server.env}
  ├── Database: ${this.config.database.host}:${this.config.database.port}/${this.config.database.database}
  ├── Port: ${this.config.server.port}
  ├── Discord: ${this.config.discord.clientId ? "Configured" : "Not configured"}
  └── CORS Origins: ${this.config.api.corsOrigins.join(", ")}
    `);
  }
}

export default new ConfigManager();
