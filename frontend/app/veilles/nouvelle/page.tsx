"use client";

import clsx from "clsx";
import { FileText, MapPin, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui";
import { WatchEditor } from "@/components/watch-editor";
import { api, type WatchExample } from "@/lib/api";

const BLANK = "---\nnom: Nouvelle veille\nplanning: \"0 8 * * 1-5\"\n---\n\n# Objectif\n";

export default function NewWatchPage() {
  const [template, setTemplate] = useState<string | null>(null);
  const [examples, setExamples] = useState<WatchExample[]>([]);
  const [chosen, setChosen] = useState<string>("");
  const [blank, setBlank] = useState(BLANK);

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("modele");
    Promise.all([
      api<{ content: string }>("/api/watches/template").then((t) => t.content).catch(() => BLANK),
      api<WatchExample[]>("/api/watches/examples").catch(() => [] as WatchExample[]),
    ]).then(([empty, list]) => {
      setBlank(empty);
      setExamples(list);
      const example = list.find((e) => e.slug === wanted);
      setChosen(example?.slug ?? "");
      setTemplate(example?.content ?? empty);
    });
  }, []);

  function pick(slug: string) {
    const example = examples.find((e) => e.slug === slug);
    setChosen(slug);
    setTemplate(example?.content ?? blank);
  }

  if (template === null) return <Skeleton className="h-[70vh]" />;
  return (
    <>
      {examples.length > 0 && (
        <section className="mb-6">
          <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted">
            <Sparkles className="size-3.5 text-accent" />Partir d'un modèle : métiers courants, faciles à trouver et très demandés
          </p>
          <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
            <button
              onClick={() => pick("")}
              className={clsx("flex w-44 shrink-0 flex-col rounded-xl border p-3 text-left transition-colors",
                chosen === "" ? "border-accent bg-accent-soft/60" : "border-line bg-surface hover:border-ink/15")}
            >
              <FileText className="mb-1.5 size-4 text-muted" />
              <span className="text-[13px] font-medium">Veille vide</span>
              <span className="mt-0.5 text-[11px] text-muted">Je décris tout moi-même</span>
            </button>
            {examples.map((e) => (
              <button
                key={e.slug}
                onClick={() => pick(e.slug)}
                title={e.description}
                className={clsx("flex w-56 shrink-0 flex-col rounded-xl border p-3 text-left transition-colors",
                  chosen === e.slug ? "border-accent bg-accent-soft/60" : "border-line bg-surface hover:border-ink/15")}
              >
                <span className="text-[13px] font-medium leading-snug">{e.nom}</span>
                <span className="mt-1 line-clamp-2 text-[11px] leading-snug text-muted">{e.description}</span>
                {e.localisation && (
                  <span className="mt-auto flex items-center gap-1 pt-2 text-[11px] text-muted"><MapPin className="size-3" />{e.localisation}</span>
                )}
              </button>
            ))}
          </div>
        </section>
      )}
      <WatchEditor key={chosen || "vide"} initial={template} suggestedSlug={chosen} />
    </>
  );
}
