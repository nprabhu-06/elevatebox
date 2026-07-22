import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildVisibilityFilter } from "@/lib/documentVisibility";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // ── 1. Authentication ────────────────────────────────────────────────────
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Resolve document ID ───────────────────────────────────────────────
  const { id: idParam } = await params;
  const documentId = parseInt(idParam, 10);
  if (isNaN(documentId)) {
    return NextResponse.json({ error: "Invalid document ID." }, { status: 400 });
  }

  // ── 3. Access check (same visibility rules as GET /api/documents/:id) ────
  // Return 404 for both "not found" and "not authorized" — don't leak existence.
  const document = await prisma.document.findFirst({
    where: { AND: [{ id: documentId }, buildVisibilityFilter(user)] },
    select: { id: true },
  });

  if (!document) {
    return NextResponse.json({ error: "Document not found." }, { status: 404 });
  }

  // ── 4. Return audit trail ────────────────────────────────────────────────
  const history = await prisma.auditEvent.findMany({
    where: { documentId },
    select: {
      id:         true,
      action:     true,
      fromStatus: true,
      toStatus:   true,
      comment:    true,
      createdAt:  true,
      actor: { select: { id: true, name: true, role: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return NextResponse.json({ documentId, history });
}
