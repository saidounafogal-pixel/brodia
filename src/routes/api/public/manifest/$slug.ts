import { createFileRoute } from "@tanstack/react-router";

// Manifeste PWA propre à chaque atelier : l'application installée par ses clients porte son nom et sa couleur.
export const Route = createFileRoute("/api/public/manifest/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const slug = String(params.slug).slice(0, 150);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const rpc = supabaseAdmin.rpc.bind(supabaseAdmin) as unknown as (n: string, p: Record<string, unknown>) => Promise<{ data: { nom: string; couleur: string } | null; error: unknown }>;
        const { data } = await rpc("atelier_manifeste", { p_slug: slug });
        if (!data) return new Response("Atelier introuvable", { status: 404 });
        const court = data.nom.length > 12 ? data.nom.slice(0, 12).trim() : data.nom;
        const manifeste = {
          id: "/a/" + slug, name: data.nom, short_name: court, description: "Vos commandes, vos mesures et le catalogue de " + data.nom + ".",
          lang: "fr", start_url: "/atelier", scope: "/", display: "standalone", orientation: "portrait",
          background_color: "#171a33", theme_color: /^#[0-9a-f]{6}$/i.test(data.couleur) ? data.couleur : "#171a33",
          icons: [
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
