"use client";

import clsx from "clsx";
import { AlertTriangle, ArrowUpRight, Briefcase, CalendarCheck, Check, Clock, EyeOff, Globe, MapPin, PanelRightOpen, Search, Send, Star, Wallet, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { api, type Offer, type OfferStatus } from "@/lib/api";
import { dateTime, hostname, hueOf, initials, relativeTime } from "@/lib/format";
import { Badge, Card, Chip, ScoreRing } from "./ui";
import { safeUrl } from "@/lib/safe-url";

/** Statuts de suivi : ils ne contactent personne et ne postulent jamais à ta place.
 *  Ils organisent ton suivi et apprennent tes goûts à l'agent (mémoire long terme). */
const ACTIONS: { status: OfferStatus; label: string; icon: typeof Star; help: string; when?: OfferStatus[] }[] = [
  { status: "interesse", label: "Intéressé", icon: Star, help: "À garder : l'agent favorisera les offres similaires" },
  { status: "postule", label: "J'ai postulé", icon: Send, help: "Marque que tu as envoyé ta candidature (suivi)" },
  { status: "entretien", label: "Entretien", icon: CalendarCheck, help: "Tu as obtenu un entretien", when: ["postule", "entretien"] },
  { status: "ignore", label: "Ignorer", icon: EyeOff, help: "Pas pour moi : l'agent évitera ce type d'offre" },
];

const SOURCE_LABEL: Record<string, string> = {
  web: "Web", jsonld: "Web (fiche structurée)", jobicy: "Jobicy", arbeitnow: "Arbeitnow", remoteok: "Remote OK",
  himalayas: "Himalayas", apify: "Apify", assistant: "Recherche express",
};


/** Monogramme coloré de l'entreprise, lisible en clair comme en sombre (aucune requête externe). */
export function CompanyAvatar({ name, url, size = 44 }: { name: string; url: string; size?: number }) {
  const label = name || hostname(url);
  const hue = hueOf(label);
  return (
    <div
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-xl border border-line text-[13px] font-semibold"
      style={{
        width: size,
        height: size,
        background: `color-mix(in oklch, oklch(0.7 0.12 ${hue}) 16%, var(--surface))`,
        color: `color-mix(in oklch, oklch(0.6 0.14 ${hue}) 75%, var(--ink))`,
      }}
    >
      {initials(label)}
    </div>
  );
}

export function OfferCard({ offer, onChange, watchName }: { offer: Offer; onChange: (offer: Offer) => void; watchName?: string }) {
  const [busy, setBusy] = useState<OfferStatus | null>(null);
  const [open, setOpen] = useState(false);

  async function setStatus(status: OfferStatus) {
    setBusy(status);
    try {
      onChange(await api<Offer>(`/api/offers/${offer.id}`, { method: "PATCH", body: JSON.stringify({ status }) }));
    } finally {
      setBusy(null);
    }
  }

  const facts = [offer.contract, offer.remote].filter(Boolean);

  return (
    <Card className={clsx("group animate-fade-in p-5 transition-all hover:border-ink/15", offer.status === "ignore" && "opacity-55")}>
      <div className="flex gap-4">
        <CompanyAvatar name={offer.company} url={offer.url} />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <a href={safeUrl(offer.url)} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium leading-snug hover:text-accent">
                <span className="truncate">{offer.title}</span>
                <ArrowUpRight className="size-3.5 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
              </a>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted">
                <span className="font-medium text-ink/80">{offer.company || hostname(offer.url)}</span>
                {offer.location && (
                  <span className="inline-flex items-center gap-0.5"><MapPin className="size-3" />{offer.location}</span>
                )}
                {facts.map((f) => <span key={f}>· {f}</span>)}
              </p>
            </div>
            <ScoreRing score={offer.score} />
          </div>

          {offer.summary && (
            <button onClick={() => setOpen(true)} className="mt-3 block text-left text-sm leading-relaxed text-ink/80 hover:text-ink" title="Voir le détail de l'offre">
              <span className="line-clamp-3">{offer.summary}</span>
            </button>
          )}

          {(offer.reasons.length > 0 || offer.red_flags.length > 0) && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {offer.reasons.map((r) => (
                <span key={r} className="inline-flex items-center gap-1 rounded-lg bg-success/10 px-2 py-1 text-[12px] text-ink/80">
                  <Check className="size-3 text-success" />{r}
                </span>
              ))}
              {offer.red_flags.map((r) => (
                <span key={r} className="inline-flex items-center gap-1 rounded-lg bg-warning/12 px-2 py-1 text-[12px] text-ink/80">
                  <AlertTriangle className="size-3 text-warning" />{r}
                </span>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-1">
              {offer.skills.slice(0, 5).map((s) => <Chip key={s}>{s}</Chip>)}
              <span className="ml-1 text-[11px] text-muted" title={offer.query ? `Trouvée avec la requête « ${offer.query} »` : undefined}>
                {SOURCE_LABEL[offer.source ?? "web"] ?? offer.source}
                {offer.query && <> · « {offer.query.length > 32 ? `${offer.query.slice(0, 32)}…` : offer.query} »</>}
                {watchName && <> · {watchName}</>} · {relativeTime(offer.found_at)}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {!offer.kept && offer.status === "new" && <Badge tone="amber">Proche</Badge>}
              <button
                onClick={() => setOpen(true)}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-muted hover:bg-ink/5 hover:text-ink"
                title="Voir toutes les informations de l'offre"
              >
                <PanelRightOpen className="size-3.5" />
                <span className="hidden sm:inline">Détails</span>
              </button>
              <a
                href={safeUrl(offer.contact) ?? safeUrl(offer.url)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-soft px-2 text-[12px] font-medium text-accent hover:opacity-85"
                title="Ouvre l'annonce d'origine pour postuler"
              >
                <ArrowUpRight className="size-3.5" />
                <span className="hidden sm:inline">Ouvrir l'offre</span>
              </a>
              {ACTIONS.filter((a) => !a.when || a.when.includes(offer.status)).map(({ status, label, icon: Icon, help }) => (
                <button
                  key={status}
                  onClick={() => setStatus(offer.status === status ? "new" : status)}
                  disabled={busy !== null}
                  title={help}
                  className={clsx(
                    "inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] transition-colors",
                    offer.status === status ? "bg-ink text-canvas" : "text-muted hover:bg-ink/5 hover:text-ink",
                  )}
                >
                  <Icon className={clsx("size-3.5", busy === status && "animate-pulse")} />
                  <span className="hidden sm:inline">{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
      {open && <OfferDetails offer={offer} watchName={watchName} busy={busy} onStatus={setStatus} onClose={() => setOpen(false)} />}
    </Card>
  );
}


/** Fiche complète d'une offre, en panneau latéral : toutes les informations au même endroit. */
function OfferDetails({ offer, watchName, busy, onStatus, onClose }: {
  offer: Offer;
  watchName?: string;
  busy: OfferStatus | null;
  onStatus: (status: OfferStatus) => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const facts: { icon: typeof MapPin; label: string; value: string }[] = [
    { icon: MapPin, label: "Lieu", value: offer.location },
    { icon: Briefcase, label: "Contrat", value: offer.contract },
    { icon: Globe, label: "Télétravail", value: offer.remote },
    { icon: Wallet, label: "Salaire", value: offer.salary },
    { icon: Clock, label: "Publiée", value: offer.published },
  ].filter((f) => f.value);
  const contact = safeUrl(offer.contact);

  // Rendu dans <body> : une carte animée (transform) casserait le positionnement « fixed »
  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={offer.title}>
      <button className="absolute inset-0 bg-ink/30 backdrop-blur-sm" onClick={onClose} aria-label="Fermer" />
      <div className="animate-fade-in relative flex h-full w-full max-w-xl flex-col border-l border-line bg-canvas shadow-2xl">
        <div className="flex items-start gap-4 border-b border-line p-5">
          <CompanyAvatar name={offer.company} url={offer.url} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-snug">{offer.title}</h2>
            <p className="mt-0.5 text-[13px] text-muted">{offer.company || hostname(offer.url)}</p>
          </div>
          <ScoreRing score={offer.score} />
          <button onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-ink/5 hover:text-ink" aria-label="Fermer">
            <X className="size-4" />
          </button>
        </div>

        <div className="scroll-thin flex-1 space-y-6 overflow-y-auto p-5">
          {facts.length > 0 && (
            <dl className="grid grid-cols-2 gap-3">
              {facts.map(({ icon: Icon, label, value }) => (
                <div key={label} className="rounded-xl border border-line bg-surface px-3 py-2.5">
                  <dt className="flex items-center gap-1.5 text-[11px] text-muted"><Icon className="size-3.5" />{label}</dt>
                  <dd className="mt-0.5 text-[13px] font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {offer.summary && (
            <section>
              <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wider text-muted">Résumé</h3>
              <p className="whitespace-pre-line text-sm leading-relaxed">{offer.summary}</p>
            </section>
          )}

          {offer.reasons.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wider text-muted">Pourquoi ce score</h3>
              <ul className="space-y-1.5">
                {offer.reasons.map((r) => (
                  <li key={r} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-success" />{r}</li>
                ))}
              </ul>
            </section>
          )}

          {offer.red_flags.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wider text-muted">Points d'attention</h3>
              <ul className="space-y-1.5">
                {offer.red_flags.map((r) => (
                  <li key={r} className="flex gap-2 text-sm"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />{r}</li>
                ))}
              </ul>
            </section>
          )}

          {offer.skills.length > 0 && (
            <section>
              <h3 className="mb-1.5 text-[12px] font-medium uppercase tracking-wider text-muted">Compétences</h3>
              <div className="flex flex-wrap gap-1.5">{offer.skills.map((s) => <Chip key={s}>{s}</Chip>)}</div>
            </section>
          )}

          <section className="rounded-xl bg-ink/[0.03] p-3 text-[12px] leading-relaxed text-muted">
            <p className="flex items-center gap-1.5"><Search className="size-3.5" />
              {SOURCE_LABEL[offer.source ?? "web"] ?? offer.source}
              {offer.query && <> · requête « {offer.query} »</>}
            </p>
            <p>Trouvée le {dateTime(offer.found_at)}{watchName ? ` par la veille « ${watchName} »` : offer.watch ? ` par la veille « ${offer.watch} »` : ""}</p>
            <p className="truncate">{hostname(offer.url)}</p>
          </section>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-line p-4">
          <a href={safeUrl(offer.url)} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3 text-[13px] font-medium text-canvas hover:opacity-90">
            <ArrowUpRight className="size-4" />Ouvrir l'annonce
          </a>
          {contact && contact !== safeUrl(offer.url) && (
            <a href={contact} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent-soft px-3 text-[13px] font-medium text-accent">
              <Send className="size-4" />Postuler
            </a>
          )}
          <div className="ml-auto flex flex-wrap gap-1">
            {ACTIONS.filter((a) => !a.when || a.when.includes(offer.status)).map(({ status, label, icon: Icon, help }) => (
              <button
                key={status}
                onClick={() => onStatus(offer.status === status ? "new" : status)}
                disabled={busy !== null}
                title={help}
                className={clsx(
                  "inline-flex h-8 items-center gap-1 rounded-md px-2 text-[12px] transition-colors",
                  offer.status === status ? "bg-ink text-canvas" : "text-muted hover:bg-ink/5 hover:text-ink",
                )}
              >
                <Icon className="size-3.5" />{label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
