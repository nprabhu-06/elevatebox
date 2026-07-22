import { NextRequest, NextResponse } from "next/server";
import { DocumentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  updateDocumentLocked,
  parseExpectedVersion,
  isConflict,
  CONFLICT_MSG,
} from "@/lib/optimisticLock";
import { buildVisibilityFilter } from "@/lib/documentVisibility";

const EDITABLE_STATUSES: DocumentStatus[] = [
  DocumentStatus.draft,
  DocumentStatus.rejected,
];

// ── GET /api/documents/:id ──────────────────────────────────────────────────
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: idParam } = await params;
  const documentId = parseInt(idParam, 10);
  if (isNaN(documentId)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  // Single query: id filter AND visibility filter — 404 for both
  // "not found" and "not authorized" to avoid leaking document existence.
  const document = await prisma.document.findFirst({
    where: { AND: [{ id: documentId }, buildVisibilityFilter(user)] },
    include: {
      author: { select: { id: true, name: true, email: true, role: true } },
    },
  });

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  return NextResponse.json({ document });
}

// ── PATCH /api/documents/:id ────────────────────────────────────────────────
export async function PATCH(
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

  // ── 3. Ownership + status checks ─────────────────────────────────────────
  if (document.authorId !== user.id) {
    return NextResponse.json(
      { error: "Forbidden: only the document owner can edit it." },
      { status: 403 }
    );
  }
  if (!EDITABLE_STATUSES.includes(document.status)) {
    return NextResponse.json(
      {
        error:
          `Document cannot be edited in status "${document.status}". ` +
          `Editable statuses: ${EDITABLE_STATUSES.join(", ")}.`,
      },
      { status: 409 }
    );
  }

  // ── 4. Parse + validate body ─────────────────────────────────────────────
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const input = raw as Record<string, unknown>;

  const expectedVersion = parseExpectedVersion(input);
  if (expectedVersion === null) {
    return NextResponse.json(
      { error: "expectedVersion is required and must be a positive integer." },
      { status: 400 }
    );
  }

  const hasTitle = "title" in input;
  const hasBody  = "body"  in input;
  if (!hasTitle && !hasBody) {
    return NextResponse.json(
      { error: "Provide at least one of: title, body." },
      { status: 400 }
    );
  }

  const fields: Record<string, string> = {};
  if (hasTitle && (typeof input.title !== "string" || input.title.trim() === "")) {
    fields.title = "title must be a non-empty string.";
  }
  if (hasBody && (typeof input.body !== "string" || input.body.trim() === "")) {
    fields.body = "body must be a non-empty string.";
  }
  if (Object.keys(fields).length > 0) {
    return NextResponse.json({ error: "Validation failed.", fields }, { status: 400 });
  }

  const updateData: { title?: string; body?: string } = {};
  if (hasTitle) updateData.title = (input.title as string).trim();
  if (hasBody)  updateData.body  = (input.body  as string).trim();

  // ── 5. Persist ───────────────────────────────────────────────────────────
  try {
    const { document: updated, auditEvent } = await prisma.$transaction(async (tx) => {
      const document = await updateDocumentLocked(tx, documentId, expectedVersion, updateData);

      const auditEvent = await tx.auditEvent.create({
        data: {
          documentId: document.id,
          actorId:    user.id,
          action:     "edited",
          fromStatus: document.status,
          toStatus:   document.status,
          comment:    null,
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
