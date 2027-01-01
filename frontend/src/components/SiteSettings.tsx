import React, { useEffect, useState } from "react";
import { button, field, send } from "../api";

export interface Site {
  guildName: string;
  serverName: string;
  bannerUrl: string | null;
}

// Twice the displayed size, so the banner stays sharp on high-density screens.
const WIDTH = 960;
const HEIGHT = 192;

/** Redraws an image as a banner: cropped to the 5:1 strip, or shrunk to fit inside it. */
function makeBanner(image: ImageBitmap, crop: boolean, position: number): string {
  const canvas = document.createElement("canvas");
  const scale = crop
    ? Math.max(WIDTH / image.width, HEIGHT / image.height)
    : Math.min(1, WIDTH / image.width, HEIGHT / image.height);
  canvas.width = crop ? WIDTH : Math.max(1, Math.round(image.width * scale));
  canvas.height = crop ? HEIGHT : Math.max(1, Math.round(image.height * scale));
  const width = image.width * scale;
  const height = image.height * scale;
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    image, (canvas.width - width) * (position / 100), (canvas.height - height) * (position / 100), width, height,
  );
  return canvas.toDataURL("image/webp", 0.9);
}

export function SiteSettings({ site, onChange }: { site: Site; onChange: () => Promise<void> }) {
  const [guildName, setGuildName] = useState(site.guildName);
  const [serverName, setServerName] = useState(site.serverName);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState(true);
  const [position, setPosition] = useState(50);
  const [message, setMessage] = useState<{ text: string; failed?: boolean } | null>(null);

  useEffect(() => {
    setGuildName(site.guildName);
    setServerName(site.serverName);
  }, [site.guildName, site.serverName]);

  const preview = image ? makeBanner(image, crop, position) : null;

  const run = async (action: () => Promise<unknown>) => {
    setMessage(null);
    try {
      await action();
      await onChange();
      setMessage({ text: "Saved." });
    } catch (error) {
      setMessage({ text: (error as Error).message, failed: true });
    }
  };

  const choose = async (file?: File) => {
    setMessage(null);
    setImage(null);
    if (!file) return;
    try {
      setImage(await createImageBitmap(file));
    } catch {
      setMessage({ text: "That file could not be read as an image.", failed: true });
    }
  };

  return (
    <section aria-labelledby="site-title" className="space-y-3 rounded bg-neutral-800 p-3 text-sm">
      <h2 id="site-title" className="text-lg font-semibold">Site header</h2>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => send("/auth/admin/site", { guildName, serverName }));
        }}
      >
        <label className="flex flex-col gap-1">
          Guild name
          <input required maxLength={64} value={guildName} onChange={(e) => setGuildName(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1">
          Server name
          <input required maxLength={64} value={serverName} onChange={(e) => setServerName(e.target.value)} className={field} />
        </label>
        <button type="submit" className={button}>Save names</button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Import banner
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
        {site.bannerUrl && (
          <button
            type="button"
            className={button}
            onClick={() => {
              if (window.confirm("Remove the banner?")) void run(() => send("/auth/admin/site/banner", { image: null }));
            }}
          >
            Remove banner
          </button>
        )}
      </div>
      {preview && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={crop} onChange={(e) => setCrop(e.target.checked)} />
              Crop to fill the banner
            </label>
            {crop && (
              <label className="flex items-center gap-2">
                Crop position
                <input type="range" min={0} max={100} value={position} onChange={(e) => setPosition(Number(e.target.value))} />
              </label>
            )}
          </div>
          <img src={preview} alt="Banner preview" className="max-h-24 max-w-full rounded border border-neutral-600" />
          <button
            type="button"
            className={button}
            onClick={() => run(async () => {
              await send("/auth/admin/site/banner", { image: preview });
              setImage(null);
            })}
          >
            Use this banner
          </button>
        </div>
      )}
      {message && (
        <p role={message.failed ? "alert" : "status"} className={message.failed ? "text-red-300" : "text-green-400"}>
          {message.text}
        </p>
      )}
    </section>
  );
}
