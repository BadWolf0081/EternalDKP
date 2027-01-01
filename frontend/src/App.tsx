import React, { useState, useEffect } from "react";
import "./index.css";
import { LoginPage } from "./components/LoginPage";
import { ProfileCreation } from "./components/ProfileCreation";
import { MemberSnapshot } from "./components/MemberSnapshot";
import { AccountPanel, type AccountUser } from "./components/AccountPanel";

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

interface AuthUser extends AccountUser {
  discordId: string;
  displayName: string;
  email: string;
  avatar: string | null;
}

export default function App() {
  const [loots, setLoots] = useState<LootAward[]>([]);
  const [balances, setBalances] = useState<DkpBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  const [linking, setLinking] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

  const API_URL = "";
  const loadUser = async () => {
    try {
      const response = await fetch("/auth/me", { credentials: "same-origin" });
      if (response.ok) setAuthUser(await response.json());
      else if (response.status === 401) setAuthUser(null);
      setAccountError(response.ok || response.status === 401 ? null : "Your account is unavailable right now.");
    } catch (error) {
      console.error("Failed to check auth:", error);
      setAccountError("Your account is unavailable right now.");
    }
  };

  // Check authentication status on mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const response = await fetch(`${API_URL}/auth/me`, {
          credentials: "include",
        });

        if (response.ok) {
          const user = await response.json();
          setAuthUser(user);
        } else if (response.status !== 401) {
          throw new Error(`Authentication check failed: HTTP ${response.status}`);
        }
      } catch (error) {
        console.error("Failed to check auth:", error);
        setAuthError(true);
      } finally {
        setAuthLoading(false);
      }
    };

    checkAuth();
  }, []);
    const checkAuth = async () => {
      await loadUser();
      setAuthLoading(false);
    };

  const handleProfileComplete = (profile: { mainCharacter: string; alts: string[] }) => {
    if (authUser) {
      setAuthUser({
        ...authUser,
        profileComplete: true,
        mainCharacter: profile.mainCharacter,
        alts: profile.alts,
      });
    }
  };

  const handleLogout = async () => {
    try {
      await fetch(`${API_URL}/auth/logout`, {
        method: "POST",
        credentials: "include",
      setAuthUser(null);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  useEffect(() => {
    if (!authUser || !authUser.profileComplete) {
      setLoading(false);
      return;
    }

    const fetchData = async () => {
      try {
        const [lootsRes, balancesRes] = await Promise.all([
          fetch(`${API_URL}/api/loots?guildId=test-guild`, {
            credentials: "include",
          }),
          fetch(`${API_URL}/api/balances?guildId=test-guild`, {
            credentials: "include",
          }),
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
  }, [authUser]);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p>Loading...</p>
        </div>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center">
        <div className="text-center">
          <p>Cannot reach the authentication service.</p>
          <button className="mt-4 underline" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }

  // Not authenticated - show login page
  if (!authUser) {
    return <LoginPage />;
  }

  // Authenticated but profile not complete - show profile creation
  if (!authUser.profileComplete) {
    return <ProfileCreation user={authUser} onProfileComplete={handleProfileComplete} />;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p>Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6">
      <div className="max-w-6xl mx-auto">
        {/* Header with user info and logout */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-4xl font-bold">EternalDKP</h1>
            <p className="text-slate-400 text-sm mt-1">Welcome, {authUser.mainCharacter}</p>
          </div>
          <button
            onClick={handleLogout}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition text-sm"
          >
            Logout
          </button>
        </div>

        <MemberSnapshot />

        {/* Balances Section */}
        <div className="mb-12">
          <h2 className="text-2xl font-semibold mb-4">Account Balances (demo)</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {balances.map((balance) => (
              <div key={balance.accountId} className="bg-slate-700 rounded-lg p-4">
                <p className="text-slate-300 text-sm font-medium">{balance.accountLabel}</p>
                <p className="text-3xl font-bold text-green-400 mt-2">{balance.balance}</p>
                <p className="text-xs text-slate-400 mt-1">DKP</p>
              </div>
            ))}
          </div>
          {!authLoading && (authUser ? (
            <div className="flex items-center gap-3 text-sm">
              <span>{authUser.displayName}</span>
              <button type="button" onClick={handleLogout} className="rounded bg-slate-700 px-3 py-2 hover:bg-slate-600">
                Logout
              </button>
            </div>
          ) : (
            <a href="/auth/discord/start" className="rounded bg-indigo-600 px-4 py-2 text-sm font-semibold hover:bg-indigo-700">
              Log in with Discord
            </a>
          ))}
        </div>
        <div>
          <h2 className="text-2xl font-semibold mb-4">Recent Loots (demo)</h2>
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
        {authUser && !authUser.mainCharacter && (linking ? (
          <ProfileCreation
            user={authUser}
            onProfileComplete={() => {
              setLinking(false);
              void loadUser();
            }}
          />
        ) : (
          <button type="button" onClick={() => setLinking(true)} className="rounded bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700">
            Link your characters
          </button>
        ))}

        {authUser && <AccountPanel user={authUser} sharedDkp={poolRow?.dkp} onChange={loadUser} />}
        {accountError && <p role="alert" className="text-sm text-red-300">{accountError}</p>}

    </div>
  );
}
