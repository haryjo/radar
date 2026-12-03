/**
 * Protection optionnelle de l'interface par mot de passe (authentification HTTP Basic).
 * Active seulement si RADAR_UI_PASSWORD est défini : indispensable avant d'ouvrir le port 3000
 * au réseau local ou à Internet. Le nom d'utilisateur est libre, seul le mot de passe est vérifié.
 */
import { NextResponse, type NextRequest } from "next/server";

function safeEqual(a: string, b: string): boolean {
  // Comparaison en temps constant (évite de deviner le mot de passe caractère par caractère)
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export function proxy(request: NextRequest) {
  const password = process.env.RADAR_UI_PASSWORD;
  if (!password) return NextResponse.next();
  const header = request.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const sent = decoded.slice(decoded.indexOf(":") + 1);
      if (safeEqual(sent, password)) return NextResponse.next();
    } catch {
      // en-tête mal formé : on redemande les identifiants
    }
  }
  return new NextResponse("Authentification requise", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Radar", charset="UTF-8"' },
  });
}
