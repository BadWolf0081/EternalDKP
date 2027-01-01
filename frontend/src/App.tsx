import React, { useEffect, useState } from "react";
import "./index.css";
import { ProfileCreation } from "./components/ProfileCreation";
import { MemberSnapshot } from "./components/MemberSnapshot";
import { EventList, ItemList, RaidDetail, RaidList } from "./components/History";
import { AccountPanel, type AccountUser } from "./components/AccountPanel";
import { hasCharacter, type SnapshotMember } from "./memberSnapshot";

interface AuthUser extends AccountUser {
  discordId: string;
  displayName: string;
  avatar: string | null;
}

interface Standings {
  members: SnapshotMember[];
  updatedAt: string;
}

const loginErrors: Record<string, string> = {
  invalid_state: "Login expired or could not be verified. Please try again.",
  denied: "Discord authorization was cancelled.",
  not_member: "You must be a member of the configured Discord server to sign in.",
  failed: "Discord sign-in failed. Check the backend logs and try again.",
};

function selectedCharacter(): string | null {
  const match = /^#character\/(.+)$/.exec(window.location.hash);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function historyPage(hash: string) {
  const [, page, id] = /^#(raids|raid|items|events)(?:\/(\d+))?$/.exec(hash) ?? [];
  if (page === "raids") return <RaidList key={id ?? "all"} eventId={id} />;
  if (page === "raid" && id) return <RaidDetail id={id} />;
  if (page === "items") return <ItemList />;
  if (page === "events") return <EventList />;
  return null;
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [standings, setStandings] = useState<Standings | null>(null);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState(selectedCharacter);
  const [linking, setLinking] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);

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

  useEffect(() => {
    const onHashChange = () => {
      setSelectedName(selectedCharacter());
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", onHashChange);

    const loadStandings = async () => {
      try {
        const response = await fetch("/api/standings");
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.members)) {
          throw new Error(data.error || "Invalid standings response.");
        }
        setStandings(data);
      } catch (error) {
        console.error("Failed to load standings:", error);
        setStandingsError("Standings are unavailable. Contact an officer.");
      }
    };

    // Login is optional, so an auth failure must not block the public standings.
    const checkAuth = async () => {
      await loadUser();
      setAuthLoading(false);
    };

    void loadStandings();
    void checkAuth();
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const handleLogout = async () => {
    try {
      await fetch("/auth/logout", { method: "POST", credentials: "same-origin" });
      setAuthUser(null);
      setLinking(false);
    } catch (error) {
      console.error("Logout failed:", error);
    }
  };

  const errorCode = new URLSearchParams(window.location.search).get("auth_error");
  const loginError = errorCode ? loginErrors[errorCode] || loginErrors.failed : null;
  // Mains and alts share one pool (D019). The imported row may still be under a former
  // main, so fall back to the only linked character that has one.
  const linked = new Set(
    (authUser?.mainCharacter ? [authUser.mainCharacter, ...authUser.alts] : []).map((name) => name.toLowerCase()),
  );
  const linkedRows = standings?.members.filter((m) => hasCharacter(m, (name) => linked.has(name))) ?? [];
  const main = authUser?.mainCharacter?.toLowerCase();
  const poolRow = linkedRows.find((m) => hasCharacter(m, (name) => name === main))
    ?? (linkedRows.length === 1 ? linkedRows[0] : undefined);

  return (
    <div className="min-h-screen bg-neutral-900 text-white">
      <header className="bg-neutral-950">
        <div className="flex min-h-[3rem] items-center justify-end gap-3 px-4 py-2">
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
        <div className="px-6 py-4">
          <p className="font-serif text-3xl font-bold italic">Echoes in Eternity</p>
          <p className="text-sm text-neutral-400">Povar</p>
        </div>
        <nav aria-label="Main" className="flex gap-5 bg-neutral-700 px-6 py-2 text-sm">
          {[["#", "Standings"], ["#raids", "Raids"], ["#items", "Items"], ["#events", "Events"]].map(([href, label]) => (
            <a key={href} href={href} className="hover:underline">{label}</a>
          ))}
        </nav>
      </header>

      <main className="space-y-4 px-4 py-4">
        {loginError && (
          <p role="alert" className="rounded border border-red-500 bg-red-500/20 px-4 py-3 text-sm text-red-200">
            {loginError}
          </p>
        )}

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

        {historyPage(hash) ?? (standingsError ? (
          <p role="alert" className="text-red-200">{standingsError}</p>
        ) : standings ? (
          <MemberSnapshot members={standings.members} updatedAt={standings.updatedAt} selectedName={selectedName} />
        ) : (
          <p>Loading standings...</p>
        ))}
      </main>
    </div>
  );
}
