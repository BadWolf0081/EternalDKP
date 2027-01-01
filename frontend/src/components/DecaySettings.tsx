import React, { useEffect, useState } from "react";
import { button, field, get, send } from "../api";

interface Decay {
  enabled: boolean;
  graceDays: string;
  amount: string;
  intervalDays: string;
}

export function DecaySettings({ onChange }: { onChange: () => Promise<void> }) {
  const [decay, setDecay] = useState<Decay | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    get("/auth/admin/decay")
      .then(({ decay }) => setDecay({
        ...decay, graceDays: String(decay.graceDays), intervalDays: String(decay.intervalDays),
      }))
      .catch((err) => setError(err.message));
  }, []);

  const edit = (changes: Partial<Decay>) => {
    setDecay({ ...decay!, ...changes });
    setMessage(null);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      const body = {
        ...decay!, graceDays: Number(decay!.graceDays), intervalDays: Number(decay!.intervalDays),
      };
      if (body.enabled) {
        const { count } = await send("/auth/admin/decay/preview", body);
        if (count && !window.confirm(`${count} member(s) will lose up to ${body.amount} DKP now. Save?`)) return;
      }
      const { count } = await send("/auth/admin/decay", body);
      setMessage(count ? `Saved. Decay charged ${count} member(s).` : "Saved.");
      await onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(false);
    }
  };

  const numberField = (label: string, key: "graceDays" | "amount" | "intervalDays", decimal = false) => (
    <label className="flex flex-col gap-1">
      {label}
      <input
        required
        inputMode={decimal ? "decimal" : "numeric"}
        pattern={decimal ? "\\d{1,6}(\\.\\d{1,4})?" : "\\d{1,4}"}
        value={decay![key]}
        onChange={(e) => edit({ [key]: e.target.value })}
        className={field}
      />
    </label>
  );

  return (
    <section aria-label="DKP decay" className="rounded bg-neutral-800 p-3 text-sm">
      <h2 className="mb-2 text-lg font-semibold">DKP decay</h2>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {message && <p role="status" className="text-green-300">{message}</p>}
      {decay && (
        <form onSubmit={save} className="flex max-w-sm flex-col gap-3">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={decay.enabled} onChange={(e) => edit({ enabled: e.target.checked })} />
            Enable inactivity decay
          </label>
          {decay.enabled && (
            <>
              {numberField("Days since last raid before decay begins", "graceDays")}
              {numberField("DKP removed each time", "amount", true)}
              {numberField("Repeat every (days)", "intervalDays")}
              <p className="text-neutral-400">Attending a raid stops decay. It never takes a balance below 0.</p>
            </>
          )}
          <button type="submit" className={button} disabled={busy}>{busy ? "Saving..." : "Save decay settings"}</button>
        </form>
      )}
    </section>
  );
}
