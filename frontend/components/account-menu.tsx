"use client";

import { ChevronDown, LogOut } from "lucide-react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useToast } from "./toast";

function getIdentity(email: string) {
  const localPart = email.split("@", 1)[0].split("+", 1)[0];
  const words = localPart
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const name = words.length
    ? words
        .map((word) => word[0].toLocaleUpperCase("fr") + word.slice(1))
        .join(" ")
    : "Utilisateur";
  const initials =
    words.length > 1
      ? `${words[0][0]}${words[1][0]}`.toLocaleUpperCase("fr")
      : (words[0]?.slice(0, 2) ?? "U").toLocaleUpperCase("fr");
  return { name, initials };
}

const AVATAR_STYLE = "notionists";

function avatarUrl(seed: string) {
  return `https://api.dicebear.com/9.x/${AVATAR_STYLE}/svg?seed=${encodeURIComponent(seed)}&backgroundType=gradientLinear`;
}

export function AccountMenu({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { name, initials } = email
    ? getIdentity(email)
    : { name: "Compte", initials: "…" };

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    api<{ email: string }>("/api/auth/me")
      .then((user) => setEmail(user.email))
      .catch((error: unknown) => {
        toast(
          error instanceof Error
            ? error.message
            : "Impossible de charger le compte.",
          "error",
        );
      });
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  async function logout() {
    try {
      await api("/api/auth/logout", { method: "POST" });
      router.replace("/login");
    } catch (error) {
      toast(
        error instanceof Error
          ? error.message
          : "Impossible de fermer la session.",
        "error",
      );
    }
  }

  const menu = (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Menu du compte"
      className="w-60 rounded-xl border border-line bg-surface p-2 shadow-card"
    >
      <div className="border-b border-line px-2.5 pb-2.5 pt-1">
        <p className="truncate text-sm font-medium">{name}</p>
        <p className="truncate text-xs text-muted">
          {email || "Chargement du compte…"}
        </p>
      </div>
      <button
        role="menuitem"
        onClick={logout}
        className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-muted hover:bg-ink/[0.05] hover:text-ink"
      >
        <LogOut className="size-4" />
        Déconnexion
      </button>
    </div>
  );

  return (
    <>
      <div className={compact ? "" : "relative"}>
        <button
          ref={triggerRef}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label={`Compte ${name}`}
          onClick={() => setOpen((value) => !value)}
          className={
            compact
              ? "flex min-w-[52px] flex-1 shrink-0 flex-col items-center gap-0.5 text-[10px] text-muted"
              : "flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-ink/[0.04]"
          }
        >
          <span className="relative grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-soft text-xs font-semibold text-accent">
            {email && (
              <img
                src={avatarUrl(email)}
                alt=""
                className="absolute inset-0 size-full object-cover"
                onError={(event) => {
                  (event.currentTarget as HTMLImageElement).style.display =
                    "none";
                }}
              />
            )}
            {initials}
          </span>
          {compact ? (
            <span>Compte</span>
          ) : (
            <>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {name}
                </span>
                <span className="block truncate text-xs text-muted">
                  {email}
                </span>
              </span>
              <ChevronDown
                className={`size-4 shrink-0 text-muted transition-transform ${open ? "rotate-180" : ""}`}
              />
            </>
          )}
        </button>
        {open && !compact && (
          <div className="absolute bottom-full left-0 z-30 mb-2">{menu}</div>
        )}
      </div>
      {open &&
        compact &&
        mounted &&
        createPortal(
          <div className="fixed bottom-20 right-2 z-50">{menu}</div>,
          document.body,
        )}
    </>
  );
}
