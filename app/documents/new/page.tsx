import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { COOKIE_NAME, verifySession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import NewDocumentForm from "./NewDocumentForm";
import "../documents.css";

export const metadata = { title: "New Document — Docs" };

export default async function NewDocumentPage() {
  // ── Auth guard ─────────────────────────────────────────────────────────
  const cookieStore = await cookies();
  const session = cookieStore.get(COOKIE_NAME)?.value;
  const userId = session ? await verifySession(session) : null;
  if (!userId) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true, role: true },
  });
  if (!user) redirect("/login");

  // Only authors can create documents
  if (user.role !== "author") redirect("/documents");

  return (
    <>
      <nav className="topbar">
        <span className="topbar-brand">
          <Link href="/documents" style={{ color: "inherit" }}>📄 Docs</Link>
        </span>
        <span className="topbar-user">
          {user.name} · Author
        </span>
        <form action="/api/auth/logout" method="POST">
          <button className="btn btn-sm" type="submit">Sign out</button>
        </form>
      </nav>

      <div className="wrap" style={{ maxWidth: 700 }}>
        <p style={{ fontSize: "0.8125rem", color: "var(--muted)", margin: "0 0 1rem" }}>
          <Link href="/documents">← Documents</Link>
        </p>

        <h1 style={{ margin: "0 0 1.5rem", fontSize: "1.3rem", fontWeight: 700 }}>
          New document
        </h1>

        <NewDocumentForm />
      </div>
    </>
  );
}
