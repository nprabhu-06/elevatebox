"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import styles from "./login.module.css";

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: "Admin",
  author: "Author",
  reviewer: "Reviewer",
  viewer: "Viewer",
};

const ROLE_COLORS: Record<string, string> = {
  admin: "#ef4444",
  author: "#3b82f6",
  reviewer: "#8b5cf6",
  viewer: "#22c55e",
};

export default function LoginButtons({ users }: { users: User[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleLogin(userId: number) {
    setLoading(userId);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) throw new Error("Login failed");
      const next = searchParams.get("next") ?? "/documents";
      router.push(next);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(null);
    }
  }

  return (
    <>
      {error && <p className={styles.error}>{error}</p>}
      <div className={styles.grid}>
        {users.map((user) => (
          <button
            key={user.id}
            className={styles.userCard}
            onClick={() => handleLogin(user.id)}
            disabled={loading !== null}
            style={
              {
                "--role-color": ROLE_COLORS[user.role] ?? "#64748b",
              } as React.CSSProperties
            }
          >
            <div className={styles.avatar}>
              {user.name.charAt(0).toUpperCase()}
            </div>
            <div className={styles.userInfo}>
              <span className={styles.userName}>{user.name}</span>
              <span className={styles.userEmail}>{user.email}</span>
            </div>
            <span
              className={styles.roleBadge}
              style={{ backgroundColor: ROLE_COLORS[user.role] + "22", color: ROLE_COLORS[user.role] }}
            >
              {ROLE_LABELS[user.role] ?? user.role}
            </span>
            {loading === user.id && (
              <span className={styles.spinner} aria-hidden />
            )}
          </button>
        ))}
      </div>
    </>
  );
}
