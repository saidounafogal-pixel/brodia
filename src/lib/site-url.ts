/** Adresse publique de BrodIA. Les invitations et les retours de paiement ne dépendent jamais de l'hôte de la requête. */
export const BRODIA_ORIGIN = "https://brodiaapp.com";
export const LEGACY_BRODIA_HOST = "brodia.saidounafogal.workers.dev";
/** Anciennes adresses : la navigation y est renvoyée vers brodiaapp.com (brodia.site est bloqué par le DNS d'Airtel Niger). */
export const LEGACY_BRODIA_HOSTS = [LEGACY_BRODIA_HOST, "brodia.site", "www.brodia.site", "www.brodiaapp.com"];

export function atelierUrl(slug: string, invite?: string) {
  const url = new URL("/a/" + encodeURIComponent(slug), BRODIA_ORIGIN);
  if (invite) url.searchParams.set("invite", invite);
  return url.href;
}

export function campaignUrl(campaign: string) {
  const url = new URL("/catalogue", BRODIA_ORIGIN);
  url.searchParams.set("utm_campaign", campaign);
  return url.href;
}

/** Redirige uniquement la navigation publique. Les webhooks, API, ressources et POST historiques continuent de fonctionner. */
export function canonicalNavigation(request: Request): URL | null {
  const url = new URL(request.url);
  if (!LEGACY_BRODIA_HOSTS.includes(url.hostname) || !["GET", "HEAD"].includes(request.method)) return null;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_") || url.pathname.startsWith("/assets/")) return null;
  if (/\.[a-z0-9]{1,20}$/i.test(url.pathname)) return null;
  if (request.headers.get("sec-fetch-dest") !== "document" &&
      !request.headers.get("accept")?.includes("text/html")) return null;
  return new URL(BRODIA_ORIGIN + url.pathname + url.search);
}

/** Vrai si le texte lu est le QR d'enrôlement de l'équipe BrodIA (brodiaapp.com/pro ou une ancienne adresse). */
export function estLienEnrolement(texte: string): boolean {
  try {
    const url = new URL(texte.trim());
    const hotes = [new URL(BRODIA_ORIGIN).hostname, ...LEGACY_BRODIA_HOSTS];
    return url.protocol === "https:" && hotes.includes(url.hostname) && url.pathname.replace(/\/+$/, "") === "/pro";
  } catch {
    return false;
  }
}
