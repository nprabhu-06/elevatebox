/**
 * getCurrentUser — reads the signed session cookie from a NextRequest,
 * verifies the signature, and returns the full User from the database.
 *
 * Import this ONLY in Node.js runtime contexts (Server Components, Route
 * Handlers, Server Actions). Do NOT import in middleware.ts — use
 * verifySession from lib/session.ts there instead.
 */

import type { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { COOKIE_NAME, verifySession } from "./session";

export type { User } from "@prisma/client";

export async function getCurrentUser(req: NextRequest) {
  const cookieValue = req.cookies.get(COOKIE_NAME)?.value;
  if (!cookieValue) return null;

  const userId = await verifySession(cookieValue);
  if (!userId) return null;

  return prisma.user.findUnique({ where: { id: userId } });
}
