import React, { useState } from "react";
import { MemberSnapshot } from "./MemberSnapshot";

interface ProfileCreationProps {
  user: {
    discordId: string;
    displayName: string;
    email: string;
    avatar: string | null;
  };
  onProfileComplete: (profile: { mainCharacter: string; alts: string[] }) => void;
}

export function ProfileCreation({ user, onProfileComplete }: ProfileCreationProps) {
  const [mainCharacter, setMainCharacter] = useState("");
  const [alts, setAlts] = useState<string[]>([""]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleAddAlt = () => {
    setAlts([...alts, ""]);
  };

  const handleRemoveAlt = (index: number) => {
    setAlts(alts.filter((_, i) => i !== index));
  };

  const handleAltChange = (index: number, value: string) => {
    const newAlts = [...alts];
    newAlts[index] = value;
    setAlts(newAlts);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (!mainCharacter.trim()) {
        setError("Main character name is required");
        setLoading(false);
        return;
      }

      const cleanedAlts = alts.filter((alt) => alt.trim() !== "");

      const response = await fetch("/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          mainCharacter: mainCharacter.trim(),
          alts: cleanedAlts,
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || "Failed to save profile");
      }

      onProfileComplete({
        mainCharacter: mainCharacter.trim(),
        alts: cleanedAlts,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold mb-2">Welcome to EternalDKP</h1>
          <p className="text-slate-300">Complete your profile to continue</p>
        </div>

        <MemberSnapshot />

        {/* User Info Card */}
        <div className="bg-slate-700 rounded-lg p-6 mb-8">
          <div className="flex items-center gap-4">
            {user.avatar && (
              <img
                src={user.avatar}
                alt={user.displayName}
                className="w-16 h-16 rounded-full"
              />
            )}
            <div>
              <p className="text-sm text-slate-400">Discord Account</p>
              <p className="text-2xl font-bold">{user.displayName}</p>
              <p className="text-sm text-slate-400">{user.email}</p>
            </div>
          </div>
        </div>

        {/* Profile Form */}
        <form onSubmit={handleSubmit} className="bg-slate-700 rounded-lg p-6">
          {/* Error Message */}
          {error && (
            <div className="bg-red-500/20 border border-red-500 text-red-200 px-4 py-3 rounded-lg mb-6">
              {error}
            </div>
          )}

          {/* Main Character */}
          <div className="mb-6">
            <label className="block text-sm font-semibold mb-2">
              Main Character <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={mainCharacter}
              onChange={(e) => setMainCharacter(e.target.value)}
              placeholder="e.g., Mage1"
              maxLength={64}
              className="w-full bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
              disabled={loading}
            />
            <p className="text-xs text-slate-400 mt-1">
              Your primary EverQuest character name
            </p>
          </div>

          {/* Alts */}
          <div className="mb-6">
            <label className="block text-sm font-semibold mb-2">
              Alt Characters
            </label>
            <p className="text-xs text-slate-400 mb-3">
              Add any alternate characters (optional)
            </p>

            {alts.map((alt, index) => (
              <div key={index} className="flex gap-2 mb-2">
                <input
                  type="text"
                  value={alt}
                  onChange={(e) => handleAltChange(index, e.target.value)}
                  placeholder={`Alt ${index + 1} (optional)`}
                  maxLength={64}
                  className="flex-1 bg-slate-800 border border-slate-600 rounded-lg px-4 py-2 text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                  disabled={loading}
                />
                {alts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveAlt(index)}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 rounded-lg transition disabled:opacity-50"
                    disabled={loading}
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddAlt}
              className="text-sm text-blue-400 hover:text-blue-300 mt-3"
              disabled={loading}
            >
              + Add another alt
            </button>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading || !mainCharacter.trim()}
            className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-600 disabled:cursor-not-allowed px-4 py-3 rounded-lg font-semibold transition mt-8"
          >
            {loading ? "Saving..." : "Complete Profile"}
          </button>

          <p className="text-xs text-slate-400 text-center mt-4">
            You can update this later in your account settings
          </p>
        </form>
      </div>
    </div>
  );
}
