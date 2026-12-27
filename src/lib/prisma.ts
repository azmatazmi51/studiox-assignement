import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

function createClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 15 }) });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/** One client per process; survives hot reloads in development. */
export const prisma = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
