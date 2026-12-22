import { BRODIA_ORIGIN } from "@/lib/site-url";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Outlet, Link, createRootRouteWithContext, HeadContent, Scripts, type ErrorComponentProps } from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import appCss from "../styles.css?url";
import { Toaster } from "@/components/ui/sonner";
import { InstallProvider } from "@/components/InstallPrompt";
import { registerPwa } from "@/lib/pwa-register";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="font-display text-6xl gold-text">404</h1>
        <p className="mt-3 text-muted-foreground">Cette page n'existe pas.</p>
        <Link to="/" className="mt-6 inline-flex rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground">Accueil</Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <h1 className="font-display text-2xl">Un problème est survenu</h1>
        <p className="mt-2 text-sm text-muted-foreground">Réessaie dans un instant.</p>
        <button onClick={reset} className="mt-6 rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground">Réessayer</button>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "BrodIA — Couture sur mesure et gestion d'ateliers" },
      { name: "description", content: "Découvrez des tenues et des ateliers près de chez vous. Gérez les commandes, les clients et les broderies de votre atelier." },
      { name: "theme-color", content: "#0d0b0a" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-title", content: "BrodIA" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      // Aperçu des liens partagés (WhatsApp, Facebook, Telegram, X…).
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "BrodIA" },
      { property: "og:locale", content: "fr_FR" },
      { property: "og:url", content: BRODIA_ORIGIN + "/" },
      { property: "og:title", content: "BrodIA · La couture africaine, à portée de main" },
      { property: "og:description", content: "Modèles brodés, ateliers près de chez vous et suivi de vos commandes. Ateliers : clients, mesures, commandes et finances dans une seule application." },
      { property: "og:image", content: BRODIA_ORIGIN + "/og-brodia.jpg" },
      { property: "og:image:secure_url", content: BRODIA_ORIGIN + "/og-brodia.jpg" },
      { property: "og:image:type", content: "image/jpeg" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "BrodIA, la couture africaine à portée de main" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "BrodIA · La couture africaine, à portée de main" },
      { name: "twitter:description", content: "Modèles brodés, ateliers près de chez vous et suivi de vos commandes." },
      { name: "twitter:image", content: BRODIA_ORIGIN + "/og-brodia.jpg" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Manrope:wght@400;500;600;700;800&display=swap" },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/icons/apple-touch-icon-180.png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head><HeadContent /></head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  useEffect(() => { void registerPwa(); }, []);
  return (
    <QueryClientProvider client={queryClient}>
      <InstallProvider><Outlet /></InstallProvider>
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
