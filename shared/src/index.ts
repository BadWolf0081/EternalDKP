// API types shared between frontend and backend

export interface LootAward {
  id: string;
  guildId: string;
  raidId: string;
  itemId: string;
  accountId: string;
  characterId: string;
  itemName: string;
  recipientName: string;
  cost: string; // Decimal serialized as string
  awardedAt: string; // ISO 8601
  reason?: string;
}

export interface DkpBalance {
  accountId: string;
  accountLabel: string;
  balance: string; // Decimal serialized as string
}

export interface LootResponse {
  loots: LootAward[];
  total: number;
}

export interface LootCreateRequest {
  raidId: string;
  itemId: string;
  accountId: string;
  characterId: string;
  itemName: string;
  recipientName: string;
  cost: string; // Decimal as string
  reason?: string;
}

export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}
