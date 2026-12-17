"use client";

import { Eye, EyeOff, Lock, Mail, Radar } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { api } from "@/lib/api";
import { Button, Card, ErrorNote } from "./ui";

type AuthMode = "login" | "register" | "forgot" | "reset";

const CONTENT: Record<AuthMode, { title: string; description: string; submit: string }> = {
  login: { title: "Bon retour", description: "Connecte-toi à ton espace Radar.", submit: "Se connecter" },
  register: { title: "Créer ton compte", description: "Configure le compte unique de cette instance Radar.", submit: "Créer le compte" },
  forgot: { title: "Mot de passe oublié", description: "Nous t’enverrons un lien de réinitialisation si le compte existe.", submit: "Envoyer le lien" },
  reset: { title: "Nouveau mot de passe", description: "Choisis un nouveau mot de passe pour ton compte.", submit: "Réinitialiser" },
};

const fieldClass =
  "h-11 w-full rounded-lg border border-line bg-surface pl-10 pr-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/60 focus:border-accent focus:ring-2 focus:ring-accent/15";

function FieldIcon({ children }: { children: ReactNode }) {
  return <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">{children}</span>;
}

export function AuthForm({ mode, token }: { mode: AuthMode; token?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const content = CONTENT[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if ((mode === "register" || mode === "reset") && password !== confirmation) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login" || mode === "register") {
        const path = mode === "login" ? "/api/auth/login" : "/api/auth/register";
        await api(path, { method: "POST", body: JSON.stringify({ email, password }) });
        router.replace("/");
      } else if (mode === "forgot") {
        const result = await api<{ message: string }>("/api/auth/forgot-password", {
          method: "POST",
          body: JSON.stringify({ email }),
        });
        setMessage(result.message);
      } else if (!token) {
        setError("Ce lien de réinitialisation est invalide ou incomplet.");
      } else {
        const result = await api<{ message: string }>("/api/auth/reset-password", {
          method: "POST",
          body: JSON.stringify({ token, password }),
        });
        setMessage(result.message);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Une erreur est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Panneau de marque — masqué sur mobile */}
      <div className="relative hidden overflow-hidden bg-ink lg:flex lg:flex-col lg:justify-between lg:p-10">
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="size-72 rounded-full border border-canvas/10" />
          <div className="absolute size-48 rounded-full border border-canvas/10" />
          <div className="absolute size-24 rounded-full border border-canvas/15" />
          <span className="absolute size-2.5 rounded-full bg-accent" />
          <span className="absolute size-2.5 animate-ping rounded-full bg-accent" />
        </div>

        <Link href="/" className="relative flex items-center gap-2 text-lg font-semibold text-canvas">
          <span className="grid size-9 place-items-center rounded-xl bg-canvas text-ink">
            <Radar className="size-5" />
          </span>
          Radar
        </Link>

        <div className="relative max-w-sm text-canvas">
          <p className="text-2xl font-medium leading-snug">
            Ta veille d’offres tourne en continu, pendant que tu fais autre chose.
          </p>
          <p className="mt-3 text-sm text-canvas/60">
            Les nouvelles offres sont notées selon ton profil et triées automatiquement, sans que tu aies à relire chaque site toi-même.
          </p>
        </div>
      </div>

      {/* Formulaire */}
      <div className="grid place-items-center px-5 py-10 bg-white">
        <div className="w-full max-w-sm">
          <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold lg:hidden">
            <span className="grid size-9 place-items-center rounded-xl bg-ink text-canvas">
              <Radar className="size-5" />
            </span>
            Radar
          </Link>

          <Card className="p-6 sm:p-7 border-none shadow-none">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{content.title}</h1>
            <p className="mt-1.5 text-sm text-muted">{content.description}</p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              {(mode === "login" || mode === "register" || mode === "forgot") && (
                <label className="block space-y-1.5 text-sm font-medium text-ink">
                  E-mail
                  <div className="relative">
                    <FieldIcon><Mail className="size-4" /></FieldIcon>
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </label>
              )}

              {(mode === "login" || mode === "register" || mode === "reset") && (
                <label className="block space-y-1.5 text-sm font-medium text-ink">
                  Mot de passe
                  <div className="relative">
                    <FieldIcon><Lock className="size-4" /></FieldIcon>
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
                      required
                      minLength={12}
                      maxLength={128}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={`${fieldClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                      aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  {mode !== "login" && <span className="block text-xs font-normal text-muted">12 caractères minimum.</span>}
                </label>
              )}

              {(mode === "register" || mode === "reset") && (
                <label className="block space-y-1.5 text-sm font-medium text-ink">
                  Confirmer le mot de passe
                  <div className="relative">
                    <FieldIcon><Lock className="size-4" /></FieldIcon>
                    <input
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      required
                      minLength={12}
                      maxLength={128}
                      value={confirmation}
                      onChange={(event) => setConfirmation(event.target.value)}
                      className={fieldClass}
                    />
                  </div>
                </label>
              )}

              {error && <ErrorNote message={error} />}
              {message && (
                <p className="rounded-xl border border-success/25 bg-success/8 px-3.5 py-2.5 text-sm text-success">
                  {message}
                </p>
              )}

              <Button type="submit" variant="primary" loading={loading} className="w-full">
                {content.submit}
              </Button>
            </form>

            <div className="mt-5 flex flex-wrap justify-between gap-2 text-sm text-muted">
              {mode === "login" && (
                <>
                  <Link href="/register" className="hover:text-ink">Créer un compte</Link>
                  <Link href="/forgot-password" className="hover:text-ink">Mot de passe oublié ?</Link>
                </>
              )}
              {mode === "register" && <Link href="/login" className="hover:text-ink">Déjà inscrit ? Se connecter</Link>}
              {(mode === "forgot" || mode === "reset") && <Link href="/login" className="hover:text-ink">Retour à la connexion</Link>}
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}