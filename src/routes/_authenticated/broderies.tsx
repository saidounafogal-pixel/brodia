import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Download, Layers } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/broderies")({ component: Broderies });

async function lien(path: string | null, nom?: string) {
  if (!path) return null;
  const { data } = await supabase.storage.from("designs").createSignedUrl(path, 3600, nom ? { download: nom } : undefined);
  return data?.signedUrl ?? null;
}

function Broderies() {
  const { data, isLoading } = useQuery({
    queryKey: ["broderies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("designs").select("id,title,status,width_mm,height_mm,points,threads,preview_path,dst_path,exp_path,created_at").eq("status", "pret").order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return Promise.all(data.map(async (d) => ({ ...d, apercu: await lien(d.preview_path) })));
    },
  });

  const dl = async (path: string | null, nom: string) => {
    const url = await lien(path, nom);
    if (!url) { toast.error("Fichier indisponible."); return; }
    window.location.href = url;
  };

  return (
    <div className="space-y-4 animate-float-in">
      <h1 className="font-display text-[1.9rem] font-bold">Mes broderies</h1>
      {isLoading && <p className="text-muted-foreground">Chargement…</p>}
      {data && !data.length && (
        <div className="rounded-3xl border border-border bg-card p-8 text-center">
          <Layers className="mx-auto h-10 w-10 text-primary" />
          <p className="mt-3 font-semibold">Aucune broderie pour l'instant</p>
          <Link to="/numeriser" className="mt-4 inline-block rounded-xl bg-primary px-5 py-3 font-semibold text-primary-foreground">Numériser ma première broderie</Link>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {data?.map((d) => {
          const nom = (d.title || "broderie").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w\-]+/g, "_").slice(0, 40);
          return (
            <div key={d.id} className="overflow-hidden rounded-2xl border border-border bg-card">
              <div className="aspect-[3/4] bg-secondary">{d.apercu && <img src={d.apercu} alt={d.title} className="h-full w-full object-contain p-2" loading="lazy" />}</div>
              <div className="p-3">
                <p className="truncate font-semibold">{d.title}</p>
                <p className="text-xs text-muted-foreground">{d.width_mm ? `${(Number(d.width_mm) / 10).toFixed(1)} × ${(Number(d.height_mm) / 10).toFixed(1)} cm` : ""} · {new Date(d.created_at).toLocaleDateString("fr-FR")}</p>
                <button onClick={() => dl(d.dst_path, `${nom}.dst`)} className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary py-2 text-sm font-bold text-primary-foreground"><Download className="h-4 w-4" />DST</button>
                {d.exp_path && <button onClick={() => dl(d.exp_path, `${nom}.exp`)} className="mt-1.5 w-full rounded-xl border border-border py-1.5 text-xs font-semibold">EXP</button>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
