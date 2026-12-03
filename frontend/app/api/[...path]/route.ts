/**
 * Proxy de l'API : le navigateur appelle /api/* sur le même domaine que l'interface,
 * le serveur Next relaie vers le backend (réseau Docker). Plus de CORS, plus d'URL figée au build,
 * et les flux SSE (timeline, assistant) sont transmis sans mise en tampon.
 */
import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BACKEND = (process.env.API_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
const HOP_BY_HOP = new Set(["connection", "keep-alive", "transfer-encoding", "content-encoding", "content-length", "host"]);
// Jeton partagé avec l'API : ajouté côté serveur, il n'est jamais visible dans le navigateur.
const API_TOKEN = process.env.RADAR_API_TOKEN ?? "";
// En-têtes qu'un navigateur ne doit pas pouvoir imposer à l'API.
const STRIPPED = new Set(["x-radar-token", "cookie", "authorization"]);

async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  // « .. » ou « . » permettraient de sortir de /api sur le backend (ex. /docs, /openapi.json).
  if (path.some((segment) => segment === "." || segment === ".." || segment.includes("/") || segment.includes("\\"))) {
    return Response.json({ detail: "Chemin invalide" }, { status: 400 });
  }
  const target = `${BACKEND}/api/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  const headers = new Headers();
  req.headers.forEach((value, key) => {
    const name = key.toLowerCase();
    if (!HOP_BY_HOP.has(name) && !STRIPPED.has(name)) headers.set(key, value);
  });
  if (API_TOKEN) headers.set("X-Radar-Token", API_TOKEN);
  const hasBody = !["GET", "HEAD"].includes(req.method);
  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: req.method,
      headers,
      body: hasBody ? await req.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: req.signal,
    });
  } catch {
    return Response.json({ detail: "API Radar injoignable (démarrage ou redémarrage en cours ?)" }, { status: 503 });
  }
  const out = new Headers();
  upstream.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) out.set(key, value);
  });
  if (out.get("content-type")?.includes("text/event-stream")) {
    out.set("Cache-Control", "no-cache, no-transform");
    out.set("X-Accel-Buffering", "no");
  }
  const body = upstream.status === 204 || upstream.status === 304 ? null : upstream.body;
  return new Response(body, { status: upstream.status, headers: out });
}

export { proxy as GET, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
