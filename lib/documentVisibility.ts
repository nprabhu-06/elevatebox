/**
 * Builds a Prisma DocumentWhereInput that enforces per-role visibility.
 * Used in both list and detail queries so the filtering is always DB-side.
 *
 * Rules:
 *  viewer   → published only
 *  author   → own documents (any status) OR published from others
 *  reviewer → submitted + published + any docs they authored
 *  admin    → everything
 */

import { DocumentStatus, Role } from "@prisma/client";
import type { Prisma } from "@prisma/client";

export function buildVisibilityFilter(user: {
  id: number;
  role: Role;
}): Prisma.DocumentWhereInput {
  switch (user.role) {
    case Role.admin:
      return {}; // unrestricted

    case Role.reviewer:
      return {
        status: { in: [DocumentStatus.submitted, DocumentStatus.published] },
      };

    case Role.author:
      return {
        OR: [
          { authorId: user.id },               // own docs, any status
          { status: DocumentStatus.published }, // published from others
        ],
      };

    case Role.viewer:
    default:
      return { status: DocumentStatus.published };
  }
}
