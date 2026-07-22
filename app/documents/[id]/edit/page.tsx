import { cookies } from "next/headers";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import { COOKIE_NAME, verifySession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import EditDocumentForm from "./EditDocumentForm";
import "../../documents.css";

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
  return { title: doc ? `Edit: ${doc.title} — Docs` : "Edit — Docs" };
}

export default async function EditDocumentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // ── Auth ──────────────────────────────────────────────────────────────────
  const cookieStore = await cookies();
  const session = cookieStore.get(COOKIE_NAME)?.value;
  const userId = session ? await verifySession(session) : null;
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, role: true },
  });
  if (!user) redirect("/login");

  // ── Resolve document ──────────────────────────────────────────────────────
  const { id: idParam } = await params;
  const documentId = parseInt(idParam, 10);
  if (isNaN(documentId)) notFound();

  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: { id: true, title: true, body: true, status: true, version: true, authorId: true },
  });

  if (!document) notFound();

  // ── Access checks ─────────────────────────────────────────────────────────
  // Only the document owner can edit, and only in draft or rejected status.
  if (document.authorId !== user.id) {
    redirect(`/documents/${documentId}`);
  }
  if (document.status !== "draft" && document.status !== "rejected") {
    redirect(`/documents/${documentId}`);
  }

  return (
    <>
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

      <div className="wrap" style={{ maxWidth: 700 }}>
        <p style={{ fontSize: "0.8125rem", color: "var(--muted)", margin: "0 0 1rem" }}>
          <Link href={`/documents/${documentId}`}>← Back to document</Link>
        </p>

        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginBottom: "1.5rem" }}>
          <h1 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 700 }}>Edit document</h1>
          <span className={`badge badge-${document.status}`}>{document.status}</span>
          <span style={{ fontSize: "0.75rem", color: "var(--muted)" }}>v{document.version}</span>
        </div>

        <EditDocumentForm
          docId={document.id}
          initialTitle={document.title}
          initialBody={document.body}
          version={document.version}
        />
      </div>
    </>
  );
}
