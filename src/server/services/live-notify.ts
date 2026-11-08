import { Client } from "@neondatabase/serverless";

type Subscriber = { onKey: (key: string) => void; onFailure: () => void };
type Entry = { subscribers: Set<Subscriber>; open: Promise<() => Promise<void>> };
const listeners = new WeakMap<object, Entry>();

async function openListener(connection: object, onKey: (key: string) => void, onFailure: () => void): Promise<() => Promise<void>> {
  if ("client" in connection) {
    const client = connection.client;
    if (client && typeof client === "object" && "listen" in client && typeof client.listen === "function") {
      return await client.listen("asw_live", onKey) as () => Promise<void>;
    }
  }
  // LISTEN is session-scoped and must not use a transaction-pooling endpoint.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("A direct PostgreSQL connection is required for live notifications");
  const direct = new URL(url);
  // Neon documents the direct endpoint as the same host without its -pooler suffix.
  if (direct.hostname.endsWith(".neon.tech")) direct.hostname = direct.hostname.replace(/-pooler\./, ".");
  if (direct.hostname.includes("-pooler.")) throw new Error("A direct PostgreSQL connection is required for live notifications");
  const client = new Client({ connectionString: direct.toString() });
  client.on("error", onFailure);
  client.on("notification", message => { if (message.channel === "asw_live" && message.payload) onKey(message.payload); });
  try { await client.connect(); await client.query("LISTEN asw_live"); }
  catch (error) { await client.end().catch(() => {}); throw error; }
  return async () => { await client.end(); };
}

/** One listener per process/DB; notifications are hints, so reconcile after subscribing. */
export async function subscribeLive(connection: object, onKey: (key: string) => void, onFailure: () => void): Promise<() => Promise<void>> {
  let entry = listeners.get(connection);
  if (!entry) {
    const subscribers = new Set<Subscriber>();
    const created: Entry = { subscribers, open: Promise.resolve().then(() => openListener(connection,
      key => { for (const subscriber of subscribers) subscriber.onKey(key); },
      () => {
        if (listeners.get(connection) === created) listeners.delete(connection);
        for (const subscriber of subscribers) subscriber.onFailure();
        void created.open.then(stop => stop()).catch(() => {});
      })) };
    entry = created;
    listeners.set(connection, entry);
  }
  const current = entry, subscriber = { onKey, onFailure };
  current.subscribers.add(subscriber);
  try { await current.open; }
  catch (error) { current.subscribers.delete(subscriber); if (listeners.get(connection) === current) listeners.delete(connection); throw error; }
  let closed = false;
  return async () => {
    if (closed) return;
    closed = true;
    current.subscribers.delete(subscriber);
    if (current.subscribers.size === 0 && listeners.get(connection) === current) {
      listeners.delete(connection);
      await (await current.open)();
    }
  };
}
