# DESIGN.md

# Controlled Document Approval System – Design Notes

## Overview

This project implements a controlled document approval workflow with strict server-side enforcement of business rules. The primary goal is correctness rather than UI complexity. The system ensures that documents only move through valid workflow states, permissions are enforced on every API request, stale updates are prevented, and every important action is permanently recorded in an audit log.

---

# 1. Most Important Invariants

The following rules should never be violated under any circumstance:

- Documents can only move through the predefined workflow.

  ```
  draft → submitted
  submitted → approved
  submitted → rejected
  rejected → draft
  approved → published
  draft/submitted/approved/published → archived
  ```

- Invalid state transitions are always rejected by the server.

- Every state-changing operation creates exactly one corresponding AuditEvent.

- Document updates and audit log entries are committed atomically in the same database transaction.

- Permissions are enforced on the server for every request and are never trusted to the client UI.

- Stale client updates never overwrite newer changes.

---

# 2. Database vs Application Enforcement

The system uses both database constraints and application logic to maintain correctness.

### Database Responsibilities

- Prisma enums (`Role`, `DocumentStatus`) ensure only valid roles and document states can exist.
- Foreign key relationships enforce ownership and audit event integrity.
- The `version` field is used for optimistic concurrency control.
- Database transactions guarantee atomic writes.

### Application Responsibilities

- The `canTransition()` helper validates every workflow transition.
- API route handlers verify permissions based on role, ownership, and document state.
- Input validation rejects empty titles or bodies.
- Business rules such as "reviewers cannot approve their own document" are enforced in server code.

---

# 3. Permission Model

Permissions are enforced inside the API route handlers before any database modification.

### Viewer

- Can view published documents only.

### Author

- Can create documents.
- Can edit only their own draft or rejected documents.
- Can submit only their own draft documents.
- Cannot approve, reject, publish, or archive documents.

### Reviewer

- Can review submitted documents.
- Can approve or reject submitted documents.
- Cannot approve or reject their own documents.
- Can publish approved documents.

### Admin

- Has full visibility.
- Can publish approved documents.
- Can archive any document except one that is already archived.

The UI hides actions that are not allowed, but all permission checks are also enforced on the server.

---

# 4. Preventing Stale or Conflicting Updates

The project uses optimistic concurrency control.

Each document stores a `version` number.

Every mutating request sends an `expectedVersion`.

Database updates use both the document ID and version:

```ts
WHERE id = ?
AND version = expectedVersion
```

If another user has already modified the document, no rows are updated.

The API returns:

```
409 Conflict
```

with a clear message explaining that the document has changed and should be refreshed.

Every successful mutation increments the version number.

This prevents stale browser tabs from silently overwriting newer data.

---

# 5. Audit Log Consistency

Audit history is treated as part of the business data.

Every state-changing action executes inside a single `prisma.$transaction()`.

The transaction performs:

1. Document update
2. AuditEvent creation

If either operation fails, the transaction rolls back completely.

Each audit event records:

- Actor
- Action
- Timestamp
- Previous status
- New status
- Comment (when applicable)

This guarantees that document state and audit history can never become inconsistent.

---

# 6. Failure Cases Considered

During development, the project was audited for correctness. The review identified several edge cases which were fixed.

Examples include:

- Invalid workflow transitions.
- Missing server-side permission checks.
- Authors attempting to approve their own documents.
- Reject requests without comments.
- Editing submitted or published documents.
- Publishing documents from invalid states.
- Visibility rules enforced only in the UI.
- Missing optimistic locking.
- State updates occurring outside database transactions.
- Audit events that could become inconsistent with document state.

Addressing these issues significantly improved the overall correctness and reliability of the system.

---

# 7. Improvements with More Time

If this project were extended further, I would add:

- Automated integration and API tests.
- Better client-side error handling.
- Search and filtering.
- Pagination for documents and audit history.
- Restore-from-archive workflow.
- Email or notification support.
- Rich text editing.
- Better accessibility improvements.

---

# 8. Production Considerations

For a production deployment, several components would need to be upgraded.

Authentication would use a secure identity provider instead of seeded users.

Additional improvements would include:

- Secure password hashing.
- JWT or secure session management.
- CSRF protection.
- Rate limiting.
- Monitoring and centralized logging.
- Database backups.
- Metrics and alerting.
- Role management UI.
- CI/CD pipeline.
- Comprehensive automated testing.
- Distributed tracing and observability.

The core workflow, permission model, optimistic concurrency control, and transactional audit logging would remain unchanged, as these are fundamental correctness guarantees of the system.

---

# Design Philosophy

The focus of this project is correctness over complexity.

Rather than building a feature-rich application, the goal was to ensure that invalid actions are impossible, permissions are consistently enforced, concurrent updates are handled safely, and every important action leaves a reliable audit trail.

This approach reflects how real-world workflow systems prioritize data integrity and reliability over UI sophistication.