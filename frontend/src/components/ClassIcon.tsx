import React from "react";

// Original line drawings on a 24x24 grid, one per class.
const ICONS: Record<string, { color: string; path: string }> = {
  bard: { color: "#5eead4", path: "M9 18V5l10-2v13M9 18a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0M19 16a3 2.5 0 1 1-6 0a3 2.5 0 1 1 6 0" },
  beastlord: { color: "#fb923c", path: "M7 18c0-3 2-6 5-6s5 3 5 6c0 3-3 2-5 2s-5 1-5-2M5 11h.01M9 6h.01M15 6h.01M19 11h.01" },
  berserker: { color: "#bef264", path: "M12 3v18M12 6C8 3 4 5 4 9s4 6 8 3M12 6c4-3 8-1 8 3s-4 6-8 3" },
  cleric: { color: "#fef9c3", path: "M9 3h6v5h5v6h-5v7H9v-7H4V8h5z" },
  druid: { color: "#34d399", path: "M5 19C4 9 10 4 20 4c0 10-5 16-15 15M4 21L15 9" },
  enchanter: { color: "#f0abfc", path: "M2 12s4-7 10-7s10 7 10 7s-4 7-10 7S2 12 2 12M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0" },
  magician: { color: "#f472b6", path: "M12 2l5 10l-5 10l-5-10zM7 12h10M3 5h.01M21 5h.01M3 19h.01M21 19h.01" },
  monk: { color: "#f5f5f5", path: "M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0M12 3a4.5 4.5 0 0 1 0 9a4.5 4.5 0 0 0 0 9" },
  necromancer: { color: "#d9f99d", path: "M5 11a7 7 0 0 1 14 0v3l-3 2v5H8v-5l-3-2zM9 11h.01M15 11h.01M12 18v3" },
  paladin: { color: "#fecdd3", path: "M12 2l8 3v6c0 5-3 9-8 11c-5-2-8-6-8-11V5zM12 7v9M8 10h8" },
  ranger: { color: "#a78bfa", path: "M6 3c14 3 14 15 0 18M6 3v18M3 12h18M18 9l3 3l-3 3" },
  rogue: { color: "#fde047", path: "M20 4l-2 6l-7 7l-4-4l7-7zM5 12l7 7M9 15l-5 5" },
  "shadow knight": { color: "#f87171", path: "M12 2l8 3v6c0 5-3 9-8 11c-5-2-8-6-8-11V5zM8 10l3 2M16 10l-3 2M9 16h6" },
  shaman: { color: "#38bdf8", path: "M7 3h10l2 7l-3 9l-4 2l-4-2l-3-9zM9 10h1M14 10h1M9 15l3 2l3-2M12 3v5" },
  warrior: { color: "#f59e0b", path: "M4 4l13 13M20 4L7 17M4 20l4-4M20 20l-4-4M4 4v4M4 4h4M20 4v4M20 4h-4" },
  wizard: { color: "#67e8f9", path: "M14 2L5 14h6l-1 8l9-12h-6z" },
};

export function ClassIcon({ name }: { name?: string | null }) {
  const icon = ICONS[name?.toLowerCase() ?? ""];
  if (!icon) return null;
  return (
    <svg
      aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke={icon.color} strokeWidth="2.2"
      strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 inline-block h-4 w-4 shrink-0 align-text-bottom"
    >
      <path d={icon.path} />
    </svg>
  );
}
