import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { COOKIE_NAME, verifySession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { buildVisibilityFilter } from "@/lib/documentVisibility";
import "./documents.css";

export const metadata = { title: "Documents — Docs" };

function statusBadge(status: string) {
  return <span className={`badge badge-${status}`}>{status}</span>;
}

function fmt(date: Date) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit", month: "short", year: "numeric",
  });
}

export default async function DocumentsPage() {
  const cookieStore = await cookies();
  const session = cookieStore.get(COOKIE_NAME)?.value;
  const userId = session ? await verifySession(session) : null;
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) redirect("/login");

  const documents = await prisma.document.findMany({
    where: buildVisibilityFilter(user),
    select: {
      id:        true,
      title:     true,
      status:    true,
      version:   true,
      updatedAt: true,
      author: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  return (
    <>
      <nav className="topbar">
        <span className="topbar-brand">📄 Docs</span>
        <span className="topbar-user">
          {user.name} · <span style={{ textTransform: "capitalize" }}>{user.role}</span>
        </span>
        <form action="/api/auth/logout" method="POST">
          <button className="btn btn-sm" type="submit">Sign out</button>
        </form>
      </nav>

      <div className="wrap">
        <div className="page-heading">
          <h1>Documents</h1>
          {user.role === "author" && (
            <Link href="/documents/new" className="btn btn-primary">+ New document</Link>
          )}
        </div>

        {documents.length === 0 ? (
          <p className="empty">No documents visible to you yet.</p>
        ) : (
          <table className="doc-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Status</th>
                <th>Author</th>
                <th>Updated</th>
                <th>v</th>
              </tr>
            </thead>
            <tbody>
              {documents.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <Link href={`/documents/${doc.id}`}>{doc.title}</Link>
                  </td>
                  <td>{statusBadge(doc.status)}</td>
                  <td style={{ color: "var(--muted)" }}>{doc.author.name}</td>
                  <td style={{ color: "var(--muted)" }}>{fmt(doc.updatedAt)}</td>
                  <td style={{ color: "var(--muted)", fontSize: "0.75rem" }}>v{doc.version}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
