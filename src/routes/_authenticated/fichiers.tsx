import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { NOMS_EMPLACEMENTS } from "@/lib/broderie/numeriser";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Store, ScanLine, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PageTitle, Vide, nomFichier } from "@/components/ui-brodia";
import { lienFichier } from "@/lib/catalogue.functions";
import { apercuUrl } from "@/lib/catalogue";

export const Route = createFileRoute("/_authenticated/fichiers")({ component: Fichiers });

function Fichiers() {
  const [onglet, setOnglet] = useState<"achats" | "numerisations">("achats");
  return (
    <div className="space-y-5">
      <PageTitle eyebrow="Ma bibliothèque" title="Mes fichiers" sub="Tout ce que vous avez acheté ou numérisé, prêt à retélécharger." />
      <div className="grid grid-cols-2 rounded-2xl border border-white/10 bg-white/[0.03] p-1">
        {(["achats", "numerisations"] as const).map((o) => (
          <button key={o} onClick={() => setOnglet(o)} className={`rounded-xl py-2.5 text-sm font-bold transition ${onglet === o ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>
            {o === "achats" ? "Achats du catalogue" : "Mes numérisations"}
          </button>
        ))}
      </div>
      {onglet === "achats" ? <Achats /> : <Numerisations />}
    </div>
  );
}

function Achats() {
  const { data, isLoading } = useQuery({
    queryKey: ["achats-detail"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data, error } = await supabase.from("purchases").select("created_at,item:catalogue_items(id,slug,title,preview_path,width_mm,height_mm)").eq("user_id", u.user!.id).order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as { created_at: string; item: { id: string; slug: string; title: string; preview_path: string | null; width_mm: number | null; height_mm: number | null } }[];
    },
  });
  if (isLoading) return <Grille />;
  if (!data?.length) return <Vide icon={<Store className="h-7 w-7" />} titre="Aucun achat pour l'instant" texte="Parcourez le catalogue : des modèles prêts à broder, à la taille de votre choix." action={{ to: "/catalogue", label: "Voir le catalogue" }} />;
  return (
    <div className="grid grid-cols-2 gap-3">
      {data.map(({ item, created_at }) => (
        <Link key={item.id} to="/catalogue/$slug" params={{ slug: item.slug }} className="overflow-hidden rounded-[1.3rem] border border-white/[0.08] bg-[oklch(0.22_0.04_272)]">
          <img src={apercuUrl(item)} alt={item.title} loading="lazy" className="aspect-[4/5] w-full object-cover" />
          <div className="p-3">
            <p className="truncate font-display font-semibold">{item.title}</p>
            <p className="text-xs text-muted-foreground">Acheté le {new Date(created_at).toLocaleDateString("fr-FR")}</p>
            <span className="btn-or mt-2 w-full py-2 text-sm"><Download className="h-4 w-4" />Télécharger</span>
          </div>
        </Link>
      ))}
    </div>
  );
}

function Numerisations() {
  const [busy, setBusy] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["broderies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("designs").select("id,title,status,width_mm,height_mm,preview_path,exp_path,created_at,stats").eq("status", "pret").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return Promise.all(data.map(async (d) => {
        const { data: s } = d.preview_path ? await supabase.storage.from("designs").createSignedUrl(d.preview_path, 3600) : { data: null };
        return { ...d, apercu: s?.signedUrl ?? null };
      }));
    },
  });
  const dl = async (id: string, format: "dst" | "exp", emplacement?: number) => {
    setBusy(id + format + (emplacement ?? ""));
    try {
      const { url } = await lienFichier({ data: { designId: id, format, ...(emplacement ? { emplacement } : {}) } });
      window.location.href = url;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Fichier indisponible."); }
    finally { setBusy(null); }
  };
  if (isLoading) return <Grille />;
  if (!data?.length) return <Vide icon={<ScanLine className="h-7 w-7" />} titre="Aucune numérisation" texte="Une broderie vous plaît ? Prenez-la en photo, l'IA en fait un fichier machine." action={{ to: "/numeriser", label: "Numériser une broderie" }} />;
  return (
    <div className="grid grid-cols-2 gap-3">
      {data.map((d) => (
        <div key={d.id} className="overflow-hidden rounded-[1.3rem] border border-white/[0.08] bg-[oklch(0.22_0.04_272)]">
          <div className="aspect-[4/5] bg-[oklch(0.95_0.025_85)]">{d.apercu && <img src={d.apercu} alt={d.title} className="h-full w-full object-contain p-2" loading="lazy" />}</div>
          <div className="p-3">
            <p className="truncate font-display font-semibold">{d.title}</p>
            <p className="text-xs text-muted-foreground">{d.width_mm ? `${(Number(d.width_mm) / 10).toFixed(1)} × ${(Number(d.height_mm) / 10).toFixed(1)} cm` : ""} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</p>
            <button onClick={() => dl(d.id, "dst")} className="btn-or mt-2 w-full py-2 text-sm">{busy === d.id + "dst" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}DST</button>
            {d.exp_path && <button onClick={() => dl(d.id, "exp")} className="btn-ligne mt-1.5 w-full py-1.5 text-xs">EXP</button>}
            {((d.stats as { emplacements?: { nom: string; dst?: string }[] } | null)?.emplacements ?? []).slice(1).map((e, i) => e.dst && (
              <button key={i} onClick={() => dl(d.id, "dst", i + 1)} className="btn-ligne mt-1.5 w-full py-1.5 text-xs">DST {NOMS_EMPLACEMENTS[e.nom] ?? e.nom}</button>
            ))}
            <Retour designId={d.id} />
          </div>
        </div>
      ))}
    </div>
  );
}

const DEFAUTS: [string, string][] = [["fil_casse", "Fil cassé, nœuds"], ["discontinu", "Trous, traits coupés"], ["trop_rempli", "Trop rempli, trop épais"], ["different", "Ne ressemble pas"], ["autre", "Autre"]];

/** Après la vraie broderie : le couturier dit si c'est réussi. Ces retours forment la mémoire d'atelier du logiciel. */
function Retour({ designId }: { designId: string }) {
  const [etat, setEtat] = useState<"rien" | "defaut" | "merci">("rien");
  const envoyer = async (reussi: boolean, defaut?: string) => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const { error } = await supabase.from("design_retours" as never).upsert({ design_id: designId, user_id: u.user.id, reussi, defaut: defaut ?? null, updated_at: new Date().toISOString() } as never);
    if (error) return void toast.error("Avis non enregistré.");
    setEtat("merci");
  };
  if (etat === "merci") return <p className="mt-2 text-center text-xs text-emerald-400">Merci, le logiciel apprend de votre avis.</p>;
  if (etat === "defaut") return (
    <div className="mt-2 flex flex-wrap gap-1">
      {DEFAUTS.map(([k, l]) => <button key={k} onClick={() => envoyer(false, k)} className="chip !px-2 !py-1 text-[11px]">{l}</button>)}
    </div>
  );
  return (
    <div className="mt-2">
      <p className="text-center text-[11px] text-muted-foreground">Une fois brodé :</p>
      <div className="mt-1 flex gap-1.5">
        <button onClick={() => envoyer(true)} className="btn-ligne flex-1 py-1 text-xs">Réussi</button>
        <button onClick={() => setEtat("defaut")} className="btn-ligne flex-1 py-1 text-xs">Raté</button>
      </div>
    </div>
  );
}

const Grille = () => <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton-or aspect-[4/5] rounded-2xl" />)}</div>;
export { nomFichier };
