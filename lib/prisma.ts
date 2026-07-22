import { PrismaClient } from "@prisma/client";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import path from "node:path";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

/**
 * Converts a relative `file:./dev.db` URL to an absolute `file:///D:/...`
 * URL that @libsql/client accepts on all platforms.
 */
function resolveDbUrl(): string {
  const raw = process.env.DATABASE_URL ?? "file:./dev.db";
  if (raw.startsWith("file:") && !raw.startsWith("file:///")) {
    const filePart = raw.slice("file:".length).replace(/^\/+/, "");
    const abs = path.resolve(process.cwd(), filePart).split(path.sep).join("/");
    return `file:///${abs}`;
  }
  return raw;
}

function createPrismaClient(): PrismaClient {
  const adapter = new PrismaLibSql({ url: resolveDbUrl() });
  return new PrismaClient({ adapter });
}

export const prisma: PrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
