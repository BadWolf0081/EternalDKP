import React from "react";

export function LoginPage() {
  const errors: Record<string, string> = {
    invalid_state: "Login expired or could not be verified. Please try again.",
    denied: "Discord authorization was cancelled.",
    not_member: "You must be a member of the configured Discord server to sign in.",
    failed: "Discord sign-in failed. Check the backend logs and try again.",
  };
  const errorCode = new URLSearchParams(window.location.search).get("auth_error");
  const error = errorCode ? errors[errorCode] || errors.failed : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 to-slate-800 text-white p-6 flex items-center justify-center">
      <div className="max-w-md w-full">
        {/* Logo / Title */}
        <div className="text-center mb-12">
          <h1 className="text-5xl font-bold mb-2">EternalDKP</h1>
          <p className="text-xl text-slate-300">Guild Raid Management</p>
          <p className="text-sm text-slate-400 mt-2">For Echoes In Eternity</p>
        </div>

        {/* Login Card */}
        <div className="bg-slate-700/50 backdrop-blur border border-slate-600 rounded-lg p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold mb-2">Welcome</h2>
            <p className="text-slate-300 text-sm">
              Sign in with your Discord account to manage DKP and raid attendance
            </p>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-500/20 border border-red-500 text-red-200 px-4 py-3 rounded-lg mb-6 text-sm">
              {error}
            </div>
          )}

          {/* Discord Login Button */}
          <a
            href="/auth/discord/start"
            className="w-full bg-indigo-600 hover:bg-indigo-700 px-6 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-3"
          >
            <svg
              className="w-5 h-5"
              fill="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515a.074.074 0 0 0-.079.037c-.21.375-.444.864-.607 1.25a18.27 18.27 0 0 0-5.487 0c-.163-.386-.398-.875-.607-1.25a.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057a19.9 19.9 0 0 0 5.993 3.03a.078.078 0 0 0 .084-.028a14.975 14.975 0 0 0 1.293-2.1a.07.07 0 0 0-.038-.098a13.11 13.11 0 0 1-1.872-.892a.072.072 0 0 1-.007-.12a10.149 10.149 0 0 0 .372-.294a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.294a.072.072 0 0 1-.006.12a12.96 12.96 0 0 1-1.873.892a.077.077 0 0 0-.037.099c.36.698.772 1.362 1.293 2.1a.074.074 0 0 0 .084.028a19.963 19.963 0 0 0 6.002-3.03a.079.079 0 0 0 .033-.057c.5-4.796-.838-8.95-3.549-12.676a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-.965-2.157-2.156c0-1.193.95-2.157 2.157-2.157c1.211 0 2.176.964 2.157 2.157c0 1.19-.946 2.157-2.157 2.157zm7.975 0c-1.183 0-2.157-.965-2.157-2.156c0-1.193.95-2.157 2.157-2.157c1.211 0 2.176.964 2.157 2.157c0 1.19-.946 2.157-2.157 2.157z" />
            </svg>
            Sign in with Discord
          </a>

          {/* Info */}
          <div className="mt-6 p-4 bg-slate-800 rounded-lg">
            <p className="text-xs text-slate-400">
              <strong>Note:</strong> You must be a member of the{" "}
              <span className="text-slate-200">Echoes In Eternity</span> Discord server
              to sign up. If you're not in the server yet, ask a guild member for an
              invite.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="mt-8 text-center text-slate-400 text-sm">
          <p>© 2026 EternalDKP • For EverQuest Live</p>
        </div>
      </div>
    </div>
  );
}
