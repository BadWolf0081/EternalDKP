import React, { useEffect, useState } from "react";
import { send } from "../api";
import { ClassIcon } from "./ClassIcon";
import { ItemName } from "./ItemName";
import { characterHref } from "./MemberSnapshot";

interface Raid {
  id: number;
  eventId: number;
  event: string | null;
  note: string | null;
  value: string;
  raidedAt: number;
  attendees: number;
  items: number;
}

interface Item {
  id: number;
  name: string;
  value: string;
  awardedAt: number;
  raidId: number | null;
  buyer: string;
  removedAt?: number;
  removedBy?: string;
}

interface Adjustment {
  id: number;
  value: string;
  reason: string | null;
  adjustedAt: number;
  character: string;
}

const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString();
const link = "text-sky-400 hover:underline";
const control = "rounded border border-neutral-600 bg-neutral-800 px-2 py-1";

function useApi<T>(url: string) {
  const [result, setResult] = useState<{ url: string; data?: T; error?: string }>({ url });

  useEffect(() => {
    if (!url) return;
    const abort = new AbortController();
    (async () => {
      try {
        const response = await fetch(url, { signal: abort.signal });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);
        setResult({ url, data });
      } catch (error) {
        if (!abort.signal.aborted) {
          setResult({ url, error: (error as Error).message || "History is unavailable right now." });
        }
      }
    })();
    return () => abort.abort();
  }, [url]);

  return result.url === url ? result : { url, data: undefined, error: undefined };
}

const Status = ({ error }: { error?: string }) =>
  error ? <p role="alert" className="text-red-200">{error}</p> : <p>Loading...</p>;

function Table({ caption, headers, rows }: { caption: string; headers: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="border-b border-sky-500 bg-neutral-700">
          <tr>{headers.map((header) => <th key={header} scope="col" className="px-3 py-2 text-left">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="odd:bg-neutral-900 even:bg-neutral-800">
              {row.map((cell, column) => <td key={column} className="px-3 py-2 tabular-nums">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="p-4 text-neutral-400">Nothing recorded.</p>}
    </div>
  );
}

function Pager({ page, total, pageSize, onPage }: {
  page: number; total: number; pageSize: number; onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <div className="my-3 flex items-center gap-3 text-sm">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${control} disabled:opacity-40`}>
        Previous
      </button>
      <span>Page {page} of {pages} ({total} total)</span>
      <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${control} disabled:opacity-40`}>
        Next
      </button>
    </div>
  );
}

const raidLink = (id: number, label: React.ReactNode) => <a href={`#raid/${id}`} className={link}>{label}</a>;
const characterLink = (name: string) => <a href={characterHref(name)} className={link}>{name}</a>;

const RaidTable = ({ raids }: { raids: Raid[] }) => (
  <Table
    caption="Raids"
    headers={["Date", "Event", "Note", "Attendees", "Items", "DKP"]}
    rows={raids.map((raid) => [
      raidLink(raid.id, day(raid.raidedAt)), raidLink(raid.id, raid.event ?? "Unknown event"),
      raid.note, raid.attendees, raid.items, raid.value,
    ])}
  />
);

const ItemTable = ({ items, onRemove, onRestore }: {
  items: Item[]; onRemove?: (item: Item) => void; onRestore?: (item: Item) => void;
}) => (
  <Table
    caption="Items"
    headers={["Date", "Item", "Buyer", "DKP", "Raid", ...(onRemove || onRestore ? ["Admin"] : [])]}
    rows={items.map((item) => [
      day(item.awardedAt), <ItemName name={item.name} />, characterLink(item.buyer),
      item.removedAt ? <s className="text-neutral-500">{item.value}</s> : item.value,
      item.raidId ? raidLink(item.raidId, "View raid") : "—",
      ...(onRemove ? [(
        <button type="button" onClick={() => onRemove(item)} className="text-red-300 hover:underline">Remove</button>
      )] : []),
      ...(onRestore ? [item.removedAt ? (
        <span className="text-neutral-400">
          Removed {day(item.removedAt)} by {item.removedBy}{" "}
          <button type="button" onClick={() => onRestore(item)} className="text-sky-400 hover:underline">
            Undo removal
          </button>
        </span>
      ) : null] : []),
    ])}
  />
);

const AdjustmentTable = ({ adjustments }: { adjustments: Adjustment[] }) => (
  <Table
    caption="DKP adjustments"
    headers={["Date", "Character", "Reason", "DKP"]}
    rows={adjustments.map((a) => [day(a.adjustedAt), characterLink(a.character), a.reason, a.value])}
  />
);

const Title = ({ children }: { children: React.ReactNode }) =>
  <h2 className="mb-3 border-b border-neutral-700 pb-1 text-2xl">{children}</h2>;

export function RaidList({ eventId, permissions = [] }: { eventId?: string; permissions?: string[] }) {
  const [page, setPage] = useState(1);
  const { data, error } = useApi<{ raids: Raid[]; total: number; pageSize: number; event: string | null }>(
    `/api/history/raids?page=${page}${eventId ? `&event=${eventId}` : ""}`,
  );
  if (!data) return <Status error={error} />;
  return (
    <section>
      <Title>{data.event ? `Raids: ${data.event}` : "Raids"}</Title>
      {permissions.includes("raids.add") && (
        <a href="#admin/raid-upload" className="mb-3 inline-block rounded bg-blue-600 px-4 py-2 text-sm font-semibold hover:bg-blue-700">
          New raid
        </a>
      )}
      <RaidTable raids={data.raids} />
      <Pager page={page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
    </section>
  );
}

export function RaidDetail({ id, permissions = [] }: { id: string; permissions?: string[] }) {
  const canLoot = permissions.includes("loot");
  const canDelete = permissions.includes("raids.delete");
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [version, setVersion] = useState(0);
  const { data, error } = useApi<{
    raid: Raid;
    attendees: { name: string; className: string | null }[];
    items: Item[];
    adjustments: Adjustment[];
    deletable: boolean;
  }>(`/api/history/raids/${encodeURIComponent(id)}?v=${version}`);
  if (!data) return <Status error={error} />;
  const { raid, attendees, items, adjustments, deletable } = data;

  const removeItem = async (item: Item) => {
    if (!window.confirm(`Remove ${item.name} from ${item.buyer} and give back ${item.value} DKP?`)) return;
    setDeleteError(null);
    try {
      await send(`/auth/admin/items/${item.id}/delete`, {});
      setVersion(version + 1);
    } catch (err) {
      setDeleteError((err as Error).message);
    }
  };

  const remove = async () => {
    const question = `Delete ${raid.event ?? "this raid"} on ${day(raid.raidedAt)}? ` +
      `Its ${attendees.length} attendees lose the attendance and DKP from it. This cannot be undone on the site.`;
    if (!window.confirm(question)) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await send(`/auth/admin/raids/${raid.id}/delete`, {});
      window.location.hash = "#raids";
    } catch (err) {
      setDeleteError((err as Error).message);
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-4">
      <Title>{raid.event ?? "Unknown event"} — {day(raid.raidedAt)}</Title>
      <p className="text-sm text-neutral-300">{raid.value} DKP{raid.note ? ` • ${raid.note}` : ""}</p>
      {(canLoot || canDelete) && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {canLoot && ([["add-item", "Add item"], ["import-loot", "Import loot from log"]] as const).map(([page, label]) => (
            <a key={page} href={`#raid/${raid.id}/${page}`} className="rounded bg-blue-600 px-3 py-1 font-semibold hover:bg-blue-700">
              {label}
            </a>
          ))}
          {canDelete && (
            <>
              <button
                type="button"
                disabled={!deletable || deleting}
                onClick={remove}
                className="rounded bg-red-700 px-3 py-1 hover:bg-red-600 disabled:opacity-40"
              >
                Delete raid
              </button>
              {!deletable && <span className="text-neutral-400">Raids with loot or adjustments cannot be deleted.</span>}
            </>
          )}
          {deleteError && <span role="alert" className="text-red-300">{deleteError}</span>}
        </div>
      )}
      <h3 className="text-xl">Attendees ({attendees.length})</h3>
      <ul className="flex flex-wrap gap-2 text-sm">
        {attendees.map((a) => (
          <li key={a.name} className="rounded bg-neutral-800 px-2 py-1" title={a.className ?? undefined}>
            <ClassIcon name={a.className} />
            {characterLink(a.name)}
          </li>
        ))}
      </ul>
      <h3 className="text-xl">Items ({items.length})</h3>
      <ItemTable items={items} onRemove={canLoot ? removeItem : undefined} />
      {adjustments.length > 0 && (
        <>
          <h3 className="text-xl">Adjustments</h3>
          <AdjustmentTable adjustments={adjustments} />
        </>
      )}
    </section>
  );
}

export function ItemList() {
  const [input, setInput] = useState("");
  const [query, setQuery] = useState({ search: "", page: 1 });
  const { data, error } = useApi<{ items: Item[]; total: number; pageSize: number }>(
    `/api/history/items?page=${query.page}&q=${encodeURIComponent(query.search)}`,
  );
  return (
    <section>
      <Title>Items</Title>
      <form
        className="mb-3 flex gap-2 text-sm"
        onSubmit={(event) => {
          event.preventDefault();
          setQuery({ search: input.trim(), page: 1 });
        }}
      >
        <input
          type="search"
          aria-label="Search item or buyer"
          placeholder="Item or buyer..."
          maxLength={64}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className={`${control} w-64 max-w-full`}
        />
        <button type="submit" className={control}>Search</button>
      </form>
      {data ? (
        <>
          <ItemTable items={data.items} />
          <Pager page={query.page} total={data.total} pageSize={data.pageSize}
            onPage={(page) => setQuery({ ...query, page })} />
        </>
      ) : <Status error={error} />}
    </section>
  );
}

export function EventList() {
  const { data, error } = useApi<{
    events: { id: number; name: string; value: string; noAttendance: boolean; raids: number; lastRaid: number | null }[];
  }>("/api/history/events");
  if (!data) return <Status error={error} />;
  return (
    <section>
      <Title>Events</Title>
      <Table
        caption="Events"
        headers={["Event", "DKP", "Raids", "Last raid", "Attendance"]}
        rows={data.events.map((event) => [
          <a href={`#raids/${event.id}`} className={link}>{event.name}</a>,
          event.value, event.raids, event.lastRaid ? day(event.lastRaid) : "—",
          event.noAttendance ? "Not counted" : "Counted",
        ])}
      />
    </section>
  );
}

export function CharacterHistory({ name, isAdmin, onChange }: {
  name: string; isAdmin?: boolean; onChange: () => void;
}) {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const removed = useApi<{ items: Item[] }>(
    isAdmin ? `/auth/admin/removed-items?character=${encodeURIComponent(name)}&v=${version}` : "",
  );
  const { data, error } = useApi<{
    totals: { earned: string; spent: string; adjusted: string };
    attendance: { label: string; value: string }[];
    raids: Raid[];
    raidTotal: number;
    pageSize: number;
    items: Item[];
    adjustments: Adjustment[];
  }>(`/api/history/characters/${encodeURIComponent(name)}?page=${page}&v=${version}`);
  if (!data) return <Status error={error} />;

  const restore = async (item: Item) => {
    if (!window.confirm(`Give ${item.name} back to ${item.buyer} and charge ${item.value} DKP again?`)) return;
    setRestoreError(null);
    try {
      await send(`/auth/admin/items/${item.id}/restore`, {});
      setVersion(version + 1);
      onChange();
    } catch (err) {
      setRestoreError((err as Error).message);
    }
  };
  const items = [...data.items, ...(removed.data?.items ?? [])].sort((a, b) => b.awardedAt - a.awardedAt);

  const cards = [
    ["DKP earned", data.totals.earned], ["DKP spent", data.totals.spent], ["Adjustments", data.totals.adjusted],
    ...data.attendance.map((a) => [`Attendance: ${a.label}`, a.value]),
  ];
  return (
    <div className="mt-4 space-y-4">
      <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {cards.map(([label, value]) => (
          <div key={label} className="rounded bg-neutral-800 p-3">
            <dt className="text-sm text-neutral-400">{label}</dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <h3 className="text-xl">Items ({data.items.length})</h3>
      {(restoreError ?? removed.error) && (
        <p role="alert" className="text-red-300">{restoreError ?? removed.error}</p>
      )}
      <ItemTable items={items} onRestore={isAdmin ? restore : undefined} />
      <h3 className="text-xl">Adjustments ({data.adjustments.length})</h3>
      <AdjustmentTable adjustments={data.adjustments} />
      <h3 className="text-xl">Raids attended</h3>
      <RaidTable raids={data.raids} />
      <Pager page={page} total={data.raidTotal} pageSize={data.pageSize} onPage={setPage} />
    </div>
  );
}
