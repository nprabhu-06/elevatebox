/**
 * Helpers for optimistic locking on the Document table.
 *
 * Pattern: every mutation passes expectedVersion. The WHERE clause includes
 * { id, version: expectedVersion }, so if another request already incremented
 * the version, updateMany returns count = 0 and we surface a 409.
 */

import type { Prisma } from "@prisma/client";

export const CONFLICT_MSG =
  "This document was changed by someone else. Please refresh.";

export class OptimisticLockConflict extends Error {
  constructor() {
    super(CONFLICT_MSG);
    this.name = "OptimisticLockConflict";
  }
}

export function isConflict(e: unknown): e is OptimisticLockConflict {
  return e instanceof OptimisticLockConflict;
}

/**
 * Attempts to update a document inside a transaction, gated on the version.
 *
 * - Merges `data` with `{ version: { increment: 1 }, updatedAt: new Date() }`.
 * - Throws `OptimisticLockConflict` (to be caught outside the transaction)
 *   if the version no longer matches, rolling back the whole transaction.
 * - Returns the updated document row.
 */
export async function updateDocumentLocked(
  tx: Prisma.TransactionClient,
  documentId: number,
  expectedVersion: number,
  data: Prisma.DocumentUpdateInput
) {
  const { count } = await tx.document.updateMany({
    where: { id: documentId, version: expectedVersion },
    data: { ...data, version: { increment: 1 }, updatedAt: new Date() },
  });

  if (count === 0) throw new OptimisticLockConflict();

  // Fetch the updated row so callers get the new version number etc.
  return tx.document.findUniqueOrThrow({ where: { id: documentId } });
}

/**
 * Parses and validates `expectedVersion` from a raw JSON body object.
 * Returns the number, or `null` if absent/invalid.
 */
export function parseExpectedVersion(input: Record<string, unknown>): number | null {
  const v = input.expectedVersion;
  if (typeof v === "number" && Number.isInteger(v) && v > 0) return v;
  return null;
}
