"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

const PUBLIC_PATHS = new Set(["/login", "/register", "/forgot-password", "/reset-password"]);

export function AuthGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (PUBLIC_PATHS.has(pathname)) {
      setAuthorized(true);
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
  }, [pathname, router]);

  if (!authorized) {
    return (
      <div className="grid min-h-dvh place-items-center px-6 text-sm text-muted" role="status">
        {error || "Vérification de la session…"}
      </div>
    );
  }
  return children;
}
