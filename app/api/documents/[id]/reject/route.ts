import { NextRequest, NextResponse } from "next/server";
import { DocumentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canTransition } from "@/lib/stateMachine";
import {
  updateDocumentLocked,
  parseExpectedVersion,
  isConflict,
  CONFLICT_MSG,
} from "@/lib/optimisticLock";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // ── 1. Authentication ────────────────────────────────────────────────────
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Resolve document ──────────────────────────────────────────────────
  const { id: idParam } = await params;
  const documentId = parseInt(idParam, 10);
  if (isNaN(documentId)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  const document = await prisma.document.findUnique({ where: { id: documentId } });
  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  // ── 3. Parse body ────────────────────────────────────────────────────────
  // Both expectedVersion and comment come from the request body.
  let input: Record<string, unknown> = {};
  try {
    input = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const expectedVersion = parseExpectedVersion(input);
  if (expectedVersion === null) {
    return NextResponse.json(
      { error: "expectedVersion is required and must be a positive integer." },
      { status: 400 }
    );
  }

  const comment =
    typeof input.comment === "string" && input.comment.trim() !== ""
      ? input.comment.trim()
      : undefined;

  // ── 4. State-machine guard ───────────────────────────────────────────────
  // canTransition also enforces comment presence for "reject"
  const { allowed, reason } = canTransition(document, "reject", user, comment);
  if (!allowed) {
    return NextResponse.json({ error: reason }, { status: 409 });
  }

  // ── 5. Persist ───────────────────────────────────────────────────────────
  try {
    const { document: updated, auditEvent } = await prisma.$transaction(async (tx) => {
      const document = await updateDocumentLocked(tx, documentId, expectedVersion, {
        status: DocumentStatus.rejected,
      });

      const auditEvent = await tx.auditEvent.create({
        data: {
          documentId: document.id,
          actorId:    user.id,
          action:     "rejected",
          fromStatus: DocumentStatus.submitted,
          toStatus:   DocumentStatus.rejected,
          comment:    comment!, // guaranteed non-empty by canTransition
        },
      });

      return { document, auditEvent };
    });

    return NextResponse.json({ document: updated, auditEvent });
  } catch (e) {
    if (isConflict(e)) {
      return NextResponse.json({ error: CONFLICT_MSG }, { status: 409 });
    }
    throw e;
  }
}
