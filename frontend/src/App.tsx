import React, { useState, useEffect } from "react";
import "./index.css";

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

export default function App() {
  const [loots, setLoots] = useState<LootAward[]>([]);
  const [balances, setBalances] = useState<DkpBalance[]>([]);
  const [loading, setLoading] = useState(true);

  const API_URL = "http://localhost:5000";

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [lootsRes, balancesRes] = await Promise.all([
          fetch(`${API_URL}/api/loots?guildId=test-guild`),
          fetch(`${API_URL}/api/balances?guildId=test-guild`),
        ]);

        const lootsData = await lootsRes.json();
        const balancesData = await balancesRes.json();

        setLoots(lootsData.loots || []);
        setBalances(balancesData || []);
      } catch (error) {
        console.error("Failed to fetch data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  if (loading) {
    return <div className="p-4">Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6">
      <div className="max-w-6xl mx-auto">
        <h1 className="text-4xl font-bold mb-8">EternalDKP</h1>

        {/* Balances Section */}
        <div className="mb-12">
          <h2 className="text-2xl font-semibold mb-4">Account Balances</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {balances.map((balance) => (
              <div key={balance.accountId} className="bg-slate-700 rounded-lg p-4">
                <p className="text-slate-300 text-sm font-medium">{balance.accountLabel}</p>
                <p className="text-3xl font-bold text-green-400 mt-2">{balance.balance}</p>
                <p className="text-xs text-slate-400 mt-1">DKP</p>
              </div>
            ))}
          </div>
        </div>

        {/* Loot History Section */}
        <div>
          <h2 className="text-2xl font-semibold mb-4">Recent Loots</h2>
          <div className="bg-slate-700 rounded-lg overflow-hidden">
            <table className="w-full">
              <thead className="bg-slate-800">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Item</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Recipient</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Cost</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-600">
                {loots.map((loot) => (
                  <tr key={loot.id} className="hover:bg-slate-600 transition">
                    <td className="px-6 py-3">{loot.itemName}</td>
                    <td className="px-6 py-3">{loot.recipientName}</td>
                    <td className="px-6 py-3 text-orange-400 font-semibold">{loot.cost}</td>
                    <td className="px-6 py-3 text-slate-300">
                      {new Date(loot.awardedAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {loots.length === 0 && (
              <div className="p-6 text-center text-slate-400">No loot awards yet</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
