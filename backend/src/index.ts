import express, { Request, Response } from "express";
import cors from "cors";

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
const PORT = process.env.PORT || 5000;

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
app.use(cors());
app.use(express.json());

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
  res.json({ status: "ok", demo: true });
});

app.listen(PORT, () => {
  console.log(`\n✅ Server running on http://localhost:${PORT}`);
  console.log(`📊 Frontend will be at http://localhost:5173`);
  console.log(`🧪 Demo mode (mock data - no database needed)\n`);
});
