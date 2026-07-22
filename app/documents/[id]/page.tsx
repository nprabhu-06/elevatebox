import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { COOKIE_NAME, verifySession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { buildVisibilityFilter } from "@/lib/documentVisibility";
import DocumentActions from "./DocumentActions";
import "../documents.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const doc = await prisma.document.findUnique({
    where: { id: parseInt(id, 10) },
    select: { title: true },
  });
  return { title: doc ? `${doc.title} — Docs` : "Document — Docs" };
}

function statusBadge(status: string) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function fmtDate(d: Date) {
  return new Date(d).toLocaleString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

function arrowStatus(from: string | null, to: string | null) {
  if (!from && to) return <>→ <strong>{to}</strong></>;
  if (from === to) return <><strong>{from}</strong> (no change)</>;
  return <><strong>{from}</strong> → <strong>{to}</strong></>;
}

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // ── Auth ──────────────────────────────────────────────────────────────────
  const cookieStore = await cookies();
  const session = cookieStore.get(COOKIE_NAME)?.value;
  const userId = session ? await verifySession(session) : null;
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) redirect("/login");

  // ── Fetch document (visibility-gated) ────────────────────────────────────
  const { id: idParam } = await params;
  const documentId = parseInt(idParam, 10);
  if (isNaN(documentId)) notFound();

  const document = await prisma.document.findFirst({
    where: { AND: [{ id: documentId }, buildVisibilityFilter(user)] },
    include: { author: { select: { id: true, name: true } } },
  });

  if (!document) notFound();

  // ── Fetch audit history ───────────────────────────────────────────────────
  const history = await prisma.auditEvent.findMany({
    where: { documentId },
    select: {
      id: true,
      action: true,
      fromStatus: true,
      toStatus: true,
      comment: true,
      createdAt: true,
      actor: { select: { name: true } },
    },
    orderBy: { createdAt: "asc" },
  });

  return (
    <>
      {/* ── Nav ──────────────────────────────────────────────────────────── */}
      <nav className="topbar">
        <span className="topbar-brand">
          <Link href="/documents" style={{ color: "inherit" }}>📄 Docs</Link>
        </span>
        <span className="topbar-user">
          {user.name} · <span style={{ textTransform: "capitalize" }}>{user.role}</span>
        </span>
        <form action="/api/auth/logout" method="POST">
          <button className="btn btn-sm" type="submit">Sign out</button>
        </form>
      </nav>

      <div className="wrap">
        {/* ── Breadcrumb ───────────────────────────────────────────────────── */}
        <p style={{ fontSize: "0.8125rem", color: "var(--muted)", margin: "0 0 1rem" }}>
          <Link href="/documents">← Documents</Link>
        </p>

        {/* ── Header ───────────────────────────────────────────────────────── */}
        <h1 className="doc-title">{document.title}</h1>
        <p className="doc-meta">
          <span>{statusBadge(document.status)}</span>
          <span>v{document.version}</span>
          <span>by {document.author.name}</span>
          <span>updated {fmtDate(document.updatedAt)}</span>
        </p>

        {/* ── Action buttons (client component) ────────────────────────────── */}
        <DocumentActions
          doc={{
            id: document.id,
            status: document.status,
            version: document.version,
            authorId: document.authorId,
          }}
          user={{ id: user.id, role: user.role }}
        />

        {/* ── Body ─────────────────────────────────────────────────────────── */}
        <div className="doc-body">{document.body}</div>

        {/* ── History ──────────────────────────────────────────────────────── */}
        <section className="history-section">
          <div className="history-title">Audit history</div>

          {history.length === 0 ? (
            <p className="empty">No events yet.</p>
          ) : (
            history.map((ev) => (
              <div key={ev.id} className="event">
                <span className="event-action">{ev.action}</span>
                <span className="event-detail">
                  by <strong>{ev.actor.name}</strong>
                  {" · "}
                  {arrowStatus(ev.fromStatus, ev.toStatus)}
                  {ev.comment && (
                    <> · <em>"{ev.comment}"</em></>
                  )}
                </span>
                <span className="event-time">{fmtDate(ev.createdAt)}</span>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}
