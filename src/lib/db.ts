import { PrismaClient } from "@prisma/client";

const slowQueryMs = 2000;

function createClient() {
  const client = new PrismaClient({ log: [{ emit: "event", level: "query" }, "warn", "error"] });
  // Names the queries that hold database connections for long. Parameters are left out: they can hold
  // private data.
  client.$on("query", (event) => {
    if (event.duration >= slowQueryMs) console.warn(JSON.stringify({ timestamp: new Date().toISOString(), event: "db.slow_query", durationMs: event.duration, query: event.query.slice(0, 500) }));
  });
  return client;
}

const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createClient> };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
