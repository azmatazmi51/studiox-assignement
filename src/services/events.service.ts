/**
 * Live updates over PostgreSQL LISTEN/NOTIFY. A notification sent inside a transaction goes out
 * only if it commits, and reaches every server process, not just the one that handled the write.
 */
import { Client } from "pg";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { LiveEvent } from "@/types/live";

const CHANNEL = "nexora_live";
const RETRY_MS = 3_000;

type Listener = (event: LiveEvent) => void;

interface Hub {
  listeners: Set<Listener>;
  client: Client | null;
}
const globalForHub = globalThis as unknown as { liveHub?: Hub };
const hub = (globalForHub.liveHub ??= { listeners: new Set(), client: null });

export async function publishEvent(tx: Prisma.TransactionClient, event: LiveEvent): Promise<void> {
  await tx.$executeRaw`SELECT pg_notify(${CHANNEL}, ${JSON.stringify(event)})`;
}

async function connect() {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  hub.client = client;
  const reconnect = () => {
    if (hub.client !== client) return;
    hub.client = null;
    client.end().catch(() => {});
    setTimeout(() => {
      if (!hub.client && hub.listeners.size > 0) void connect();
    }, RETRY_MS).unref();
  };
  client.on("error", reconnect);
  client.on("end", reconnect);
  client.on("notification", ({ payload }) => {
    if (!payload) return;
    const event = JSON.parse(payload) as LiveEvent;
    for (const listener of hub.listeners) listener(event);
  });
  try {
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
  } catch {
    reconnect();
  }
}

/** Returns the function that stops listening. */
export function subscribe(listener: Listener): () => void {
  hub.listeners.add(listener);
  if (!hub.client) void connect();
  return () => {
    hub.listeners.delete(listener);
    if (hub.listeners.size === 0 && hub.client) {
      const { client } = hub;
      hub.client = null;
      client.end().catch(() => {});
    }
  };
}

/** Changes whenever something was submitted, corrected, assigned or raised. Used for polling. */
export async function getDataVersion(factoryIds?: string[]): Promise<string> {
  const where = factoryIds && { factoryId: { in: factoryIds } };
  const [audit, alert] = await Promise.all([
    prisma.auditLog.findFirst({ where, orderBy: { createdAt: "desc" }, select: { id: true } }),
    prisma.alert.aggregate({ where, _max: { updatedAt: true }, _count: true }),
  ]);
  return [audit?.id, alert._max.updatedAt?.getTime(), alert._count].join(":");
}
