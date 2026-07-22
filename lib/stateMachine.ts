/**
 * Pure state-machine for document workflow transitions.
 * Zero database access — safe to unit-test in isolation.
 */

import { DocumentStatus, Role } from "@prisma/client";

// ─── Minimal shapes ──────────────────────────────────────────────────────────
// Using structural subsets rather than Prisma full models so tests can pass
// plain objects without importing the ORM.

export interface TransitionDocument {
  status: DocumentStatus;
  authorId: number;
}

export interface TransitionActor {
  id: number;
  role: Role;
}

/**
 * Named action strings.  These are also stored as AuditEvent.action so keep
 * them stable — changing a value is a breaking change to existing audit logs.
 */
export type TransitionAction =
  | "submit"   // draft        → submitted
  | "approve"  // submitted    → approved
  | "reject"   // submitted    → rejected  (comment required)
  | "reopen"   // rejected     → draft
  | "publish"  // approved     → published
  | "archive"; // draft|submitted|approved|published → archived

export interface TransitionResult {
  allowed: boolean;
  /** Human-readable explanation, present whenever allowed is false. */
  reason?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const deny = (reason: string): TransitionResult => ({ allowed: false, reason });
const allow = (): TransitionResult => ({ allowed: true });

// ─── State machine ───────────────────────────────────────────────────────────

/**
 * Determine whether `actor` may perform `action` on `document`.
 *
 * @param document - Current document (needs status + authorId only).
 * @param action   - The transition being attempted.
 * @param actor    - The user attempting the action (needs id + role).
 * @param comment  - Required for the "reject" action.
 */
export function canTransition(
  document: TransitionDocument,
  action: TransitionAction,
  actor: TransitionActor,
  comment?: string
): TransitionResult {
  const { status, authorId } = document;
  const { id: actorId, role } = actor;

  switch (action) {
    // ── submit ──────────────────────────────────────────────────────────────
    // draft → submitted   |   actor must be the document owner
    case "submit": {
      if (status !== DocumentStatus.draft) {
        return deny(
          `"submit" requires status "draft", but document is "${status}".`
        );
      }
      if (actorId !== authorId) {
        return deny("Only the document owner can submit it.");
      }
      return allow();
    }

    // ── approve ─────────────────────────────────────────────────────────────
    // submitted → approved   |   actor must be a reviewer AND not the author
    case "approve": {
      if (status !== DocumentStatus.submitted) {
        return deny(
          `"approve" requires status "submitted", but document is "${status}".`
        );
      }
      if (role !== Role.reviewer) {
        return deny("Only a reviewer can approve documents.");
      }
      if (actorId === authorId) {
        return deny("A reviewer cannot approve their own document.");
      }
      return allow();
    }

    // ── reject ──────────────────────────────────────────────────────────────
    // submitted → rejected   |   actor must be a reviewer, comment required
    case "reject": {
      if (status !== DocumentStatus.submitted) {
        return deny(
          `"reject" requires status "submitted", but document is "${status}".`
        );
      }
      if (role !== Role.reviewer) {
        return deny("Only a reviewer can reject documents.");
      }
      if (actorId === authorId) {
        return deny("A reviewer cannot reject their own document.");
      }
      if (!comment || comment.trim() === "") {
        return deny("A comment is required when rejecting a document.");
      }
      return allow();
    }

    // ── reopen ──────────────────────────────────────────────────────────────
    // rejected → draft   |   actor must be the document owner
    case "reopen": {
      if (status !== DocumentStatus.rejected) {
        return deny(
          `"reopen" requires status "rejected", but document is "${status}".`
        );
      }
      if (actorId !== authorId) {
        return deny("Only the document owner can reopen a rejected document.");
      }
      return allow();
    }

    // ── publish ─────────────────────────────────────────────────────────────
    // approved → published   |   actor must be reviewer or admin
    case "publish": {
      if (status !== DocumentStatus.approved) {
        return deny(
          `"publish" requires status "approved", but document is "${status}".`
        );
      }
      if (role !== Role.reviewer && role !== Role.admin) {
        return deny("Only a reviewer or admin can publish documents.");
      }
      return allow();
    }

    // ── archive ─────────────────────────────────────────────────────────────
    // draft|submitted|approved|published → archived   |   actor must be admin
    case "archive": {
      const archivable: DocumentStatus[] = [
        DocumentStatus.draft,
        DocumentStatus.submitted,
        DocumentStatus.approved,
        DocumentStatus.published,
      ];
      if (!archivable.includes(status)) {
        return deny(
          `"archive" is not allowed from status "${status}". ` +
            `Archivable statuses: ${archivable.join(", ")}.`
        );
      }
      if (role !== Role.admin) {
        return deny("Only an admin can archive documents.");
      }
      return allow();
    }

    // ── unknown ─────────────────────────────────────────────────────────────
    default: {
      // TypeScript narrows `action` to `never` here — if this branch is
      // reached at runtime it means an unrecognised string was passed.
      return deny(`Unknown action "${action as string}".`);
    }
  }
}
