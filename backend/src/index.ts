import express, { Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import config, { type ConfigManager } from "./config.js";
import authRoutes from "./routes/auth.js";
import standingsRoutes from "./routes/standings.js";
import historyRoutes from "./routes/history.js";
import siteRoutes from "./routes/site.js";
import gearRoutes from "./routes/gear.js";
import adminRoutes from "./routes/admin.js";
import bot from "./services/bot.js";
import { scheduleDecay } from "./services/decay.js";
import { upgradeDatabase } from "./services/schema.js";

const app = express();
const cfg = config.get();
const PORT = cfg.server.port;

// Middleware
app.use(cors({ origin: cfg.api.corsOrigins, credentials: true }));
// A banner upload is larger than the default body limit.
app.use("/auth/admin/site/banner", express.json({ limit: "1.5mb" }));
app.use(express.json());
app.use(cookieParser());

// Auth routes
app.use("/auth", authRoutes);
app.use("/auth/admin", adminRoutes);
app.use("/api/standings", standingsRoutes);
app.use("/api/history", historyRoutes);
app.use("/api/site", siteRoutes);
app.use("/api/gear", gearRoutes);

// Health check
app.get("/health", (req: Request, res: Response) => {
  res.json({
    status: "ok",
    environment: cfg.server.env,
    database: cfg.database.host,
  });
});

// Config info (development only)
app.get("/config", (req: Request, res: Response) => {
  if (cfg.server.env !== "development") {
    res.status(403).json({ error: "Not available in production" });
    return;
  }
  const dbUrl = (config as any).getDatabaseUrl();
  res.json({
    database: dbUrl.replace(/password[^@]*@/, "password:***@"),
    discord: cfg.discord.clientId ? "configured" : "not configured",
    port: cfg.server.port,
  });
});

try {
  await upgradeDatabase();
} catch (error) {
  console.error("❌ Database upgrade failed:", error instanceof Error ? error.message : error);
  process.exit(1);
}

scheduleDecay();

app.listen(PORT, async () => {
  config.logConfig();
  console.log(`\n✅ Backend running on http://localhost:${PORT}`);
  console.log(`📊 Frontend at http://localhost:5173\n`);

  // Start Discord bot if configured
  if (cfg.discord.botToken) {
    try {
      await bot.start();
      console.log(`🤖 Discord Bot started\n`);
    } catch (error) {
      console.error("❌ Failed to start Discord Bot:", error);
      console.log("   The bot is optional. Auth will still work.\n");
    }
  } else {
    console.log("⚠️  Discord bot not configured (DISCORD_BOT_TOKEN missing)\n");
  }
});
