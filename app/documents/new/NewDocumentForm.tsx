"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface FieldErrors {
  title?: string;
  body?: string;
}

export default function NewDocumentForm() {
  const router = useRouter();
  const [title, setTitle]       = useState("");
  const [body, setBody]         = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy]         = useState(false);

  // ── Client-side validation ───────────────────────────────────────────────
  function validate(): boolean {
    const errs: FieldErrors = {};
    if (!title.trim()) errs.title = "Title is required.";
    if (!body.trim())  errs.body  = "Body is required.";
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);

    if (!validate()) return; // stop here — server would reject anyway

    setBusy(true);
    try {
      const res = await fetch("/api/documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), body: body.trim() }),
      });

      const data = await res.json() as {
        document?: { id: number };
        error?: string;
        fields?: Record<string, string>;
      };

      if (!res.ok) {
        // Server-returned field errors (e.g. empty string that passed client but not server)
        if (data.fields) {
          setFieldErrors(data.fields as FieldErrors);
        } else {
          setServerError(data.error ?? "Something went wrong.");
        }
        return;
      }

      // Success — navigate to the new document's detail page
      router.push(`/documents/${data.document!.id}`);
    } catch {
      setServerError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      {serverError && (
        <div className="error-msg" role="alert">{serverError}</div>
      )}

      {/* Title */}
      <div className="field">
        <label htmlFor="title" className="field-label">Title</label>
        <input
          id="title"
          type="text"
          className={`field-input${fieldErrors.title ? " field-input--error" : ""}`}
          placeholder="Document title…"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (fieldErrors.title) setFieldErrors((p) => ({ ...p, title: undefined }));
          }}
          disabled={busy}
          autoFocus
        />
        {fieldErrors.title && (
          <span className="field-error" role="alert">{fieldErrors.title}</span>
        )}
      </div>

      {/* Body */}
      <div className="field">
        <label htmlFor="body" className="field-label">Body</label>
        <textarea
          id="body"
          className={`field-textarea${fieldErrors.body ? " field-input--error" : ""}`}
          placeholder="Write your document content here…"
          rows={12}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            if (fieldErrors.body) setFieldErrors((p) => ({ ...p, body: undefined }));
          }}
          disabled={busy}
        />
        {fieldErrors.body && (
          <span className="field-error" role="alert">{fieldErrors.body}</span>
        )}
      </div>

      {/* Actions */}
      <div style={{ display: "flex", gap: "0.625rem", marginTop: "1.25rem" }}>
        <button
          type="submit"
          className="btn-primary"
          disabled={busy}
        >
          {busy ? "Creating…" : "Create document"}
        </button>
        <a href="/documents" className="btn">Cancel</a>
      </div>
    </form>
  );
}
