import React, { useEffect, useRef, useState } from "react";
import { get } from "../api";

interface Detail {
  name: string;
  lines: { text: string; hero?: boolean }[][];
  url: string | null;
}

const WIDTH = 350;
const loaded = new Map<string, Promise<Detail | null>>();

function loadDetail(name: string) {
  let detail = loaded.get(name);
  if (!detail) {
    detail = get(`/api/history/item?name=${encodeURIComponent(name)}`).then((data) => data.item as Detail | null);
    loaded.set(name, detail);
    detail.catch(() => loaded.delete(name));
  }
  return detail;
}

function place(anchor: DOMRect): React.CSSProperties {
  const width = Math.min(WIDTH, window.innerWidth - 16);
  const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
  const below = window.innerHeight - anchor.bottom;
  return below >= anchor.top
    ? { left, width, top: anchor.bottom + 4, maxHeight: below - 12 }
    : { left, width, bottom: window.innerHeight - anchor.top + 4, maxHeight: anchor.top - 12 };
}

/**
 * An item name that previews the item's stats on hover, keyboard focus or tap.
 * `iconOnly` fills an equipment slot; `augments` are listed in its preview.
 */
export function ItemName({ name, iconOnly, augments }: { name: string; iconOnly?: boolean; augments?: string[] }) {
  const [style, setStyle] = useState<React.CSSProperties | null>(null);
  const [missingIcon, setMissingIcon] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null | "loading" | "error">("loading");
  const wrapper = useRef<HTMLSpanElement>(null);
  const timer = useRef<number>();

  const open = (delay = 0) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (!wrapper.current) return;
      setStyle(place(wrapper.current.getBoundingClientRect()));
      setDetail("loading");
      loadDetail(name).then(setDetail, () => setDetail("error"));
    }, delay);
  };
  const close = (delay = 0) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStyle(null), delay);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!style) return;
    const outside = (event: Event) => {
      if (!wrapper.current?.contains(event.target as Node)) close();
    };
    const escape = (event: KeyboardEvent) => event.key === "Escape" && close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape);
    };
  }, [style]);

  return (
    <span
      ref={wrapper}
      onPointerEnter={(event) => event.pointerType !== "touch" && open(style ? 0 : 150)}
      onPointerLeave={(event) => event.pointerType !== "touch" && close(200)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && close(200)}
    >
      <button
        type="button"
        aria-expanded={style !== null}
        aria-label={iconOnly ? name : undefined}
        className={iconOnly
          ? "flex h-12 w-12 items-center justify-center overflow-hidden text-[10px] leading-tight text-purple-300 sm:h-14 sm:w-14"
          : "text-left text-purple-300 hover:underline"}
        onClick={() => open()}
        onFocus={(event) => event.currentTarget.matches(":focus-visible") && open()}
      >
        {missingIcon !== name && (
          <img
            src={`/api/history/item/icon?name=${encodeURIComponent(name)}`}
            alt=""
            loading="lazy"
            onError={() => setMissingIcon(name)}
            className={iconOnly ? "h-10 w-10 sm:h-12 sm:w-12" : "mr-1.5 inline-block h-6 w-6 align-middle"}
          />
        )}
        {(!iconOnly || missingIcon === name) && name}
      </button>
      {style && (
        <span
          role="dialog"
          aria-label={`${name} stats`}
          aria-live="polite"
          style={style}
          className="fixed z-50 block overflow-y-auto whitespace-normal rounded border border-neutral-400 bg-neutral-800 p-2 text-left text-xs font-normal text-neutral-100 shadow-xl"
        >
          <span className="block text-lg">{typeof detail === "object" && detail ? detail.name : name}</span>
          {augments?.map((augment, index) => <span key={index} className="block text-sky-300">Augment: {augment}</span>)}
          {detail === "loading" && <span className="block">Loading...</span>}
          {detail === "error" && <span className="block text-red-200">Item details are unavailable right now.</span>}
          {detail === null && <span className="block text-neutral-400">No details found for this item.</span>}
          {typeof detail === "object" && detail && (
            <>
              {detail.lines.map((line, index) => (
                <span key={index} className="block whitespace-pre-wrap">
                  {line.map((part, i) => <span key={i} className={part.hero ? "text-purple-300" : undefined}>{part.text}</span>)}
                </span>
              ))}
              {detail.url && (
                <a href={detail.url} target="_blank" rel="noreferrer" className="mt-2 block text-sky-400 hover:underline">
                  Source: Allakhazam
                </a>
              )}
            </>
          )}
        </span>
      )}
    </span>
  );
}
