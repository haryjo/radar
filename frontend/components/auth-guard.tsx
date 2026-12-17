"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { MobileNav, Sidebar } from "./sidebar";

const PUBLIC_PATHS = new Set(["/login", "/register", "/forgot-password", "/reset-password"]);

export function AuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC_PATHS.has(pathname);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isPublic) {
      setAuthorized(false);
      setError("");
      return;
    }

    let active = true;
    setAuthorized(false);
    setError("");
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (response.status === 401) {
          router.replace("/login");
          return;
        }
        if (!response.ok) throw new Error("Impossible de vérifier la session. Réessaie.");
        if (active) setAuthorized(true);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Erreur de connexion.");
      });

    return () => {
      active = false;
    };
  }, [isPublic, pathname, router]);

  if (isPublic) return children;
  if (!authorized) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-sm text-muted" role="status">
        {error || "Vérification de la session…"}
      </div>
    );
  }
  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <main className="min-w-0 flex-1 px-5 pb-24 pt-8 md:px-10 md:pb-12 md:pt-10">
        <div className="animate-fade-in mx-auto max-w-6xl">{children}</div>
      </main>
      <MobileNav />
    </div>
  );
}
