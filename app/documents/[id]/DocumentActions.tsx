"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface DocSnapshot {
  id: number;
  status: string;
  version: number;
  authorId: number;
}

interface ActorSnapshot {
  id: number;
  role: string;
}

export default function DocumentActions({
  doc,
  user,
}: {
  doc: DocSnapshot;
  user: ActorSnapshot;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [comment, setComment] = useState("");

  const { id, status, version, authorId } = doc;
  const { id: userId, role } = user;
  const isOwner = userId === authorId;

  // ── Derive available actions ────────────────────────────────────────────
  const can = {
    edit:    isOwner && (status === "draft" || status === "rejected"),
    submit:  isOwner && status === "draft",
    reopen:  isOwner && status === "rejected",
    approve: role === "reviewer" && !isOwner && status === "submitted",
    reject:  role === "reviewer" && !isOwner && status === "submitted",
    publish: (role === "reviewer" || role === "admin") && status === "approved",
    archive: role === "admin" && ["draft","submitted","approved","published"].includes(status),
  };

  const hasAny = Object.values(can).some(Boolean);
  if (!hasAny) return null;

  // ── Generic action caller ───────────────────────────────────────────────
  async function act(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/documents/${id}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: version, ...extra }),
      });
      const data = await res.json() as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Something went wrong.");
      } else {
        router.refresh(); // re-fetch server component data
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="actions-area">
      {error && <div className="error-msg">{error}</div>}

      <div className="action-row">
        {can.edit && (
          <a href={`/documents/${id}/edit`} className="btn">
            ✏️ Edit
          </a>
        )}

        {can.submit && (
          <button className="btn-primary" onClick={() => act("submit")} disabled={busy}>
            ↑ Submit for Review
          </button>
        )}

        {can.reopen && (
          <button onClick={() => act("reopen")} disabled={busy}>
            ↩ Reopen as Draft
          </button>
        )}

        {can.approve && (
          <button className="btn-success" onClick={() => act("approve")} disabled={busy}>
            ✓ Approve
          </button>
        )}

        {can.reject && !rejectOpen && (
          <button
            className="btn-danger"
            onClick={() => { setRejectOpen(true); setError(null); }}
            disabled={busy}
          >
            ✗ Reject…
          </button>
        )}

        {can.publish && (
          <button className="btn-primary" onClick={() => act("publish")} disabled={busy}>
            ↗ Publish
          </button>
        )}

        {can.archive && (
          <button
            onClick={() => {
              if (confirm("Archive this document? This cannot be undone.")) act("archive");
            }}
            disabled={busy}
          >
            🗄 Archive
          </button>
        )}
      </div>

      {/* Reject panel */}
      {rejectOpen && (
        <div className="reject-box">
          <textarea
            rows={3}
            placeholder="Rejection reason (required)…"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            autoFocus
          />
          <div className="reject-row">
            <button
              className="btn-danger"
              disabled={busy}
              onClick={() => {
                if (!comment.trim()) { setError("A rejection comment is required."); return; }
                act("reject", { comment });
                setRejectOpen(false);
                setComment("");
              }}
            >
              Confirm Reject
            </button>
            <button
              disabled={busy}
              onClick={() => { setRejectOpen(false); setComment(""); setError(null); }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
