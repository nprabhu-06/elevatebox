import { NextRequest, NextResponse } from "next/server";
import { DocumentStatus, Role } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildVisibilityFilter } from "@/lib/documentVisibility";

// ── GET /api/documents ─────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const documents = await prisma.document.findMany({
    where: buildVisibilityFilter(user),
    select: {
      id:        true,
      title:     true,
      status:    true,
      version:   true,
      createdAt: true,
      updatedAt: true,
      author: { select: { id: true, name: true, email: true, role: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return NextResponse.json({ documents });
}

// ── POST /api/documents ──────────────────────────────────────────────────────
export async function POST(req: NextRequest) {
  // ── 1. Authentication ────────────────────────────────────────────────────
  const user = await getCurrentUser(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── 2. Authorization ─────────────────────────────────────────────────────
  if (user.role !== Role.author) {
    return NextResponse.json(
      { error: "Forbidden: only users with the 'author' role can create documents." },
      { status: 403 }
    );
  }

  // ── 3. Parse request body ────────────────────────────────────────────────
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  const input = raw as Record<string, unknown>;

  // ── 4. Validate fields ───────────────────────────────────────────────────
  const fields: Record<string, string> = {};

  if (!input.title || typeof input.title !== "string" || input.title.trim() === "") {
    fields.title = "title is required and must be a non-empty string.";
  }
  if (!input.body || typeof input.body !== "string" || input.body.trim() === "") {
    fields.body = "body is required and must be a non-empty string.";
  }

  if (Object.keys(fields).length > 0) {
    return NextResponse.json(
      { error: "Validation failed.", fields },
      { status: 400 }
    );
  }

  const title = (input.title as string).trim();
  const body  = (input.body  as string).trim();

  // ── 5. Persist (document + audit event in one transaction) ───────────────
  const { document, auditEvent } = await prisma.$transaction(async (tx) => {
    const document = await tx.document.create({
      data: {
        title,
        body,
        status: DocumentStatus.draft,
        authorId: user.id,
        version: 1,
      },
    });

    const auditEvent = await tx.auditEvent.create({
      data: {
        documentId: document.id,
        actorId:    user.id,
        action:     "created",
        fromStatus: null,
        toStatus:   DocumentStatus.draft,
      },
    });

    return { document, auditEvent };
  });

  return NextResponse.json({ document, auditEvent }, { status: 201 });
}
