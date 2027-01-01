import React, { useEffect, useState } from "react";
import "./index.css";
import { MemberSnapshot } from "./components/MemberSnapshot";
import { PublicStandings } from "./components/PublicStandings";
import { AddItem } from "./components/AddItem";
import { ItemList, RaidDetail, RaidList } from "./components/History";
import { Permissions } from "./components/Permissions";
import { LootImport } from "./components/LootImport";
import { ProfilePage } from "./components/ProfilePage";
import { GearPage } from "./components/GearPage";
import { AdminPage } from "./components/AdminPage";
import { RaidUpload } from "./components/RaidUpload";
import { AdjustDkp } from "./components/AdjustDkp";
import type { Site } from "./components/SiteSettings";
import type { AccountUser } from "./api";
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

function historyPage(hash: string, permissions: string[]) {
  const [, lootRaid, lootPage] = /^#raid\/(\d+)\/(add-item|import-loot)$/.exec(hash) ?? [];
  if (lootRaid) {
    if (!permissions.includes("loot")) return <p>You do not have permission to add items.</p>;
    return lootPage === "add-item"
      ? <AddItem key={lootRaid} raidId={lootRaid} />
      : <LootImport key={lootRaid} raidId={lootRaid} canAddCharacters={permissions.includes("characters")} />;
  }
  const [, page, id] = /^#(raids|raid|items)(?:\/(\d+))?$/.exec(hash) ?? [];
  if (page === "raids") return <RaidList key={id ?? "all"} eventId={id} permissions={permissions} />;
  if (page === "raid" && id) return <RaidDetail key={id} id={id} permissions={permissions} />;
  if (page === "items") return <ItemList />;
  return null;
}

export default function App() {
  const [hash, setHash] = useState(window.location.hash);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [standings, setStandings] = useState<Standings | null>(null);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState(selectedCharacter);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [site, setSite] = useState<Site | null>(null);

  const loadSite = async () => {
    try {
      const response = await fetch("/api/site");
      if (!response.ok) throw new Error("Site settings are unavailable.");
      const data: Site = await response.json();
      setSite(data);
      document.title = `${data.guildName} DKP`;
    } catch (error) {
      console.error("Failed to load site settings:", error);
    }
  };

  useEffect(() => {
    void loadSite();
  }, []);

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

  const loadStandings = async () => {
    try {
      const response = await fetch("/api/standings");
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.members)) {
        throw new Error(data.error || "Invalid standings response.");
      }
      setStandings(data);
      setStandingsError(null);
    } catch (error) {
      console.error("Failed to load standings:", error);
      setStandingsError("Standings are unavailable. Contact an officer.");
    }
  };

  useEffect(() => {
    const onHashChange = () => {
      setSelectedName(selectedCharacter());
      setHash(window.location.hash);
    };
    window.addEventListener("hashchange", onHashChange);

    // Login is optional, so an auth failure must not block the public standings.
    const checkAuth = async () => {
      await loadUser();
      setAuthLoading(false);
    };

    void checkAuth();
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Refetch on navigation so uploads and approvals show without a reload.
  useEffect(() => {
    void loadStandings();
  }, [hash]);

  const refresh = async () => {
    await Promise.all([loadUser(), loadStandings()]);
  };

  const handleLogout = async () => {
    try {
      await fetch("/auth/logout", { method: "POST", credentials: "same-origin" });
      setAuthUser(null);
      // Drop the member view before fetching the public one.
      setStandings(null);
      await loadStandings();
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

  const gearPage = (encoded: string) => {
    let name = encoded;
    try {
      name = decodeURIComponent(encoded);
    } catch {
      // A hand-typed address is used as written.
    }
    const own = (value: string) => value.toLowerCase() === name.toLowerCase();
    const className = standings?.members.find((m) => own(m.name))?.className;
    return <GearPage key={name} name={name} className={className} />;
  };

  const accountPage = () => {
    const gear = /^#gear\/([^/]+)$/.exec(hash)?.[1];
    if (gear) return gearPage(gear);
    if (hash === "#profile") {
      if (!authUser) return authLoading ? <p>Loading...</p> : <p>Log in with Discord to see your characters.</p>;
      return (
        <ProfilePage
          user={authUser}
          sharedDkp={poolRow?.dkp}
          onChange={refresh}
        />
      );
    }
    if (!["#admin", "#admin/raid-upload", "#admin/adjustments", "#admin/permissions"].includes(hash)) return null;
    // The server enforces access; this only avoids showing a page that cannot work.
    const denied = <p>You do not have permission to see this.</p>;
    if (!authUser?.permissions.length) return authLoading ? <p>Loading...</p> : denied;
    if (hash === "#admin/raid-upload") return authUser.permissions.includes("raids.add") ? <RaidUpload /> : denied;
    if (hash === "#admin/adjustments") {
      return authUser.permissions.includes("adjustments")
        ? <AdjustDkp members={standings?.members ?? []} onChange={loadStandings} />
        : denied;
    }
    if (hash === "#admin/permissions") return authUser.isAdmin ? <Permissions /> : denied;
    if (!site) return <p>Loading...</p>;
    return (
      <AdminPage
        isAdmin={authUser.isAdmin}
        permissions={authUser.permissions}
        mainNames={standings?.members.map((m) => m.name) ?? []}
        site={site}
        onChange={async () => { await Promise.all([refresh(), loadSite()]); }}
      />
    );
  };

  const links = [["#", "Standings"]];
  if (authUser) {
    links.push(["#raids", "Raids"], ["#items", "Items"]);
  }
  if (authUser?.permissions.length) links.push(["#admin", "Admin"]);

  const standingsPage = standingsError ? (
    <p role="alert" className="text-red-200">{standingsError}</p>
  ) : standings ? (
    <MemberSnapshot
      members={standings.members}
      updatedAt={standings.updatedAt}
      selectedName={selectedName}
      isAdmin={authUser?.permissions.includes("loot")}
      onChange={loadStandings}
    />
  ) : (
    <p>Loading standings...</p>
  );

  const visitorPage = () => {
    if (authLoading) return <p>Loading...</p>;
    if (hash && hash !== "#") return <p>Log in with Discord to see this.</p>;
    return standings ? <PublicStandings members={standings.members} /> : standingsPage;
  };

  return (
    <div className="min-h-screen bg-neutral-900 text-white">
      <header className="bg-neutral-950">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            {site?.bannerUrl && <img src={site.bannerUrl} alt="" className="max-h-24 max-w-full" />}
            <div>
              <p className="font-serif text-3xl font-bold italic">{site?.guildName}</p>
              <p className="text-sm text-neutral-400">{site?.serverName}</p>
            </div>
          </div>
          <div className="ml-auto">
            {!authLoading && (authUser ? (
              <div className="flex items-start gap-3 text-sm">
                <div className="flex flex-col items-end gap-1">
                  <span className="font-semibold">{authUser.displayName}</span>
                  <a href="#profile" className="text-sky-400 hover:underline">Edit Profile</a>
                </div>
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
        </div>
        <nav aria-label="Main" className="flex gap-5 bg-neutral-700 px-6 py-2 text-sm">
          {links.map(([href, label]) => (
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

        {authUser && !authUser.mainCharacter && hash !== "#profile" && (
          <a href="#profile" className="inline-block rounded bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700">
            Link your characters
          </a>
        )}
        {accountError && <p role="alert" className="text-sm text-red-300">{accountError}</p>}

        {authUser ? accountPage() ?? historyPage(hash, authUser.permissions) ?? standingsPage : visitorPage()}
      </main>
    </div>
  );
}
