/**
 * Les URL d'offres viennent du web (pages lues, API, LLM) : on n'affiche en lien que du http(s).
 * Une URL « javascript: » ou « data: » s'exécuterait au clic (XSS) : elle est remplacée par undefined.
 */
export function safeUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
  } catch {
    return undefined;
  }
}
