"use client";

import clsx from "clsx";
import { AlertTriangle, ArrowUpRight, Check, EyeOff, MapPin, Send, Star } from "lucide-react";
import { useState } from "react";
import { api, type Offer, type OfferStatus } from "@/lib/api";
import { hostname, hueOf, initials, relativeTime } from "@/lib/format";
import { Badge, Card, Chip, ScoreRing } from "./ui";

const ACTIONS: { status: OfferStatus; label: string; icon: typeof Star }[] = [
  { status: "interesse", label: "Intéressé", icon: Star },
  { status: "postule", label: "Postulé", icon: Send },
  { status: "ignore", label: "Ignorer", icon: EyeOff },
];

const STATUS_LABEL: Record<OfferStatus, string> = {
  new: "Nouvelle",
  interesse: "Intéressé",
  postule: "Postulé",
  entretien: "Entretien",
  ignore: "Ignorée",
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
              <a href={offer.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 font-medium leading-snug hover:text-accent">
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

          {offer.summary && <p className="mt-3 text-sm leading-relaxed text-ink/80">{offer.summary}</p>}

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
              <span className="ml-1 text-[11px] text-muted">
                {watchName && <>{watchName} · </>}{relativeTime(offer.found_at)}
              </span>
            </div>
            <div className="flex items-center gap-1">
              {offer.status !== "new" && offer.status !== "ignore" && <Badge tone="green" dot>{STATUS_LABEL[offer.status]}</Badge>}
              {ACTIONS.map(({ status, label, icon: Icon }) => (
                <button
                  key={status}
                  onClick={() => setStatus(offer.status === status ? "new" : status)}
                  disabled={busy !== null}
                  title={label}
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
    </Card>
  );
}
