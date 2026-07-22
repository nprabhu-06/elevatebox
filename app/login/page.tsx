import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import LoginButtons from "./LoginButtons";
import styles from "./login.module.css";

export const metadata = {
  title: "Sign In — Docs",
  description: "Choose your account to continue.",
};

async function getUsers() {
  return prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true },
    orderBy: { id: "asc" },
  });
}

export default async function LoginPage() {
  const users = await getUsers();

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.logo} aria-hidden>
          📄
        </div>
        <h1 className={styles.heading}>Welcome back</h1>
        <p className={styles.sub}>Select your account to continue</p>

        <Suspense fallback={null}>
          <LoginButtons users={users} />
        </Suspense>


      </div>
    </main>
  );
}
