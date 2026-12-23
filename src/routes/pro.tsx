import { createFileRoute, redirect } from "@tanstack/react-router";

/** Lien court du QR code d'enrôlement des ateliers (brodiaapp.com/pro) : inscription atelier directe, sans le choix client/atelier. */
export const Route = createFileRoute("/pro")({
  beforeLoad: () => { throw redirect({ to: "/auth", search: { mode: "signup", type: "atelier", src: "terrain" }, replace: true }); },
});
