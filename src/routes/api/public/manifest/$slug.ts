import { createFileRoute } from "@tanstack/react-router";

// Manifeste PWA propre à chaque atelier : l'application installée par ses clients porte son nom et sa couleur.
export const Route = createFileRoute("/api/public/manifest/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const slug = String(params.slug).slice(0, 150);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n: string, p: Record<string, unknown>) => Promise<{ data: { nom: string; couleur: string; logo: string | null } | null; error: unknown }>;
        const { data } = await rpc("atelier_public", { p_slug: slug });
        if (!data) return new Response("Atelier introuvable", { status: 404 });
        const court = data.nom.length > 12 ? data.nom.slice(0, 12).trim() : data.nom;
        const logo = data.logo?.startsWith("https://gpplgftpmrdnuyhkqivk.supabase.co/storage/v1/object/public/catalogue/ateliers/") ? data.logo : null;
        const manifeste = {
          id: "/a/" + encodeURIComponent(slug), name: data.nom, short_name: court, description: "Vos commandes, vos mesures et le catalogue de " + data.nom + ".",
          lang: "fr", start_url: "/a/" + encodeURIComponent(slug), scope: "/", display: "standalone", orientation: "portrait",
          background_color: "#0d0b0a", theme_color: "#0d0b0a",
          icons: logo ? [
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: logo, sizes: "512x512", type: "image/webp", purpose: "any" },
          ] : [
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        };
        return new Response(JSON.stringify(manifeste), { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "public, max-age=300" } });
      },
    },
  },
});
