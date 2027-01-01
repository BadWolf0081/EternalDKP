import express, { Request, Response } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import config, { type ConfigManager } from "./config.js";
import authRoutes from "./routes/auth.js";
import standingsRoutes from "./routes/standings.js";
import bot from "./services/bot.js";
import { upgradeDatabase } from "./services/schema.js";

// Inline types
interface LootAward {
  id: string;
  guildId: string;
  raidId: string;
  itemId: string;
  accountId: string;
  characterId: string;
  itemName: string;
  recipientName: string;
  cost: string;
  awardedAt: string;
  reason?: string;
}

interface DkpBalance {
  accountId: string;
  accountLabel: string;
  balance: string;
}

interface LootResponse {
  loots: LootAward[];
  total: number;
}

const app = express();
const cfg = config.get();
const PORT = cfg.server.port;

// Mock data for demo
const mockLoots: LootAward[] = [
  {
    id: "loot-1",
    guildId: "test-guild",
    raidId: "raid-1",
    itemId: "item-1",
    accountId: "account-1",
    characterId: "char-1",
    itemName: "Epic Sword",
    recipientName: "Mage1",
    cost: "50.00",
    awardedAt: new Date(Date.now() - 3600000).toISOString(),
    reason: "Raid drop",
  },
  {
    id: "loot-2",
    guildId: "test-guild",
    raidId: "raid-1",
    itemId: "item-2",
    accountId: "account-2",
    characterId: "char-2",
    itemName: "Plate Armor",
    recipientName: "Warrior1",
    cost: "60.00",
    awardedAt: new Date(Date.now() - 7200000).toISOString(),
    reason: "Raid drop",
  },
  {
    id: "loot-3",
    guildId: "test-guild",
    raidId: "raid-1",
    itemId: "item-3",
    accountId: "account-3",
    characterId: "char-3",
    itemName: "Mana Gem",
    recipientName: "Cleric1",
    cost: "70.00",
    awardedAt: new Date(Date.now() - 10800000).toISOString(),
    reason: "Raid drop",
  },
];

const mockBalances: DkpBalance[] = [
  { accountId: "account-1", accountLabel: "Account1", balance: "-50.00" },
  { accountId: "account-2", accountLabel: "Account2", balance: "-60.00" },
  { accountId: "account-3", accountLabel: "Account3", balance: "-70.00" },
];

// Middleware
app.use(cors({ origin: cfg.api.corsOrigins, credentials: true }));
app.use(express.json());
app.use(cookieParser());

// Auth routes
app.use("/auth", authRoutes);
app.use("/api/standings", standingsRoutes);

// Routes
app.get("/api/loots", (req: Request, res: Response) => {
  const response: LootResponse = {
    loots: mockLoots,
    total: mockLoots.length,
  };
  res.json(response);
});

app.post("/api/loots", (req: Request, res: Response) => {
  const newLoot: LootAward = {
    id: `loot-${Date.now()}`,
    guildId: "test-guild",
    ...req.body,
    awardedAt: new Date().toISOString(),
  };
  res.status(201).json(newLoot);
});

app.get("/api/balances", (req: Request, res: Response) => {
  res.json(mockBalances);
});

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

app.listen(PORT, async () => {
  config.logConfig();
  console.log(`\n✅ Backend running on http://localhost:${PORT}`);
  console.log(`📊 Frontend at http://localhost:5173`);
  console.log(`🧪 Demo mode (mock data)\n`);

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
