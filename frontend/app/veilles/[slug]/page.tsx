"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorNote, Skeleton } from "@/components/ui";
import { WatchEditor } from "@/components/watch-editor";
import { api, type Watch } from "@/lib/api";

export default function EditWatchPage() {
  const { slug } = useParams<{ slug: string }>();
  const [watch, setWatch] = useState<Watch | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Watch>(`/api/watches/${slug}`).then(setWatch).catch((e: Error) => setError(e.message));
  }, [slug]);

  if (error) return <ErrorNote message={error} />;
  if (!watch) return <Skeleton className="h-[70vh]" />;
  return <WatchEditor key={watch.slug} slug={watch.slug} initial={watch.content ?? ""} />;
}
