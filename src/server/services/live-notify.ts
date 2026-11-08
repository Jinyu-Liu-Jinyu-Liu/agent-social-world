import { Client } from "@neondatabase/serverless";

type Subscriber = { onKey: (key: string) => void; onFailure: () => void };
type Entry = { subscribers: Set<Subscriber>; open: Promise<() => Promise<void>> };
const listeners = new WeakMap<object, Entry>();

async function openListener(connection: object, onKey: (key: string) => void, onFailure: () => void): Promise<() => Promise<void>> {
  const database = "db" in connection && connection.db && typeof connection.db === "object" ? connection.db : undefined;
  const client = "client" in connection ? connection.client : database && "$client" in database ? database.$client : undefined;
  if (client && typeof client === "object" && "listen" in client && typeof client.listen === "function") {
    return await client.listen("asw_live", onKey) as () => Promise<void>;
  }
  // LISTEN is session-scoped and must not use a transaction-pooling endpoint.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("A direct PostgreSQL connection is required for live notifications");
  const direct = new URL(url);
  // Neon documents the direct endpoint as the same host without its -pooler suffix.
  if (direct.hostname.endsWith(".neon.tech")) direct.hostname = direct.hostname.replace(/-pooler\./, ".");
  if (direct.hostname.includes("-pooler.")) throw new Error("A direct PostgreSQL connection is required for live notifications");
  const listener = new Client({ connectionString: direct.toString() });
  listener.on("error", onFailure);
  listener.on("notification", message => { if (message.channel === "asw_live" && message.payload) onKey(message.payload); });
  try { await listener.connect(); await listener.query("LISTEN asw_live"); }
  catch (error) { await listener.end().catch(() => {}); throw error; }
  return async () => { await listener.end(); };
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
