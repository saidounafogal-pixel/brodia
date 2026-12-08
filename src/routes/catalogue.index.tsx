import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Search, Sparkles, Check } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { PageTitle, Prix, CATEGORIES } from "@/components/ui-brodia";
import { useCatalogue, useAchats, apercuUrl, type Modele } from "@/lib/catalogue";
import { useSession } from "@/hooks/use-session";
import { useProfile } from "@/lib/profile";
import { Store } from "lucide-react";

export const Route = createFileRoute("/catalogue/")({
  head: () => ({ meta: [{ title: "Catalogue — BrodIA" }, { name: "description", content: "Modèles de broderie prêts à broder : fichiers DST pour machines à broder." }] }),
  component: () => <AppShell><Catalogue /></AppShell>,
});

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Catalogue() {
  const session = useSession();
  const { data, isLoading } = useCatalogue();
  const { data: achats } = useAchats(!!session);
  const [cat, setCat] = useState("tous");
  const [q, setQ] = useState("");
  const possedes = new Set((achats ?? []).map((a) => a.item_id));
  const cats = useMemo(() => CATEGORIES.filter((c) => c.code === "tous" || data?.some((m) => m.category === c.code)), [data]);
  const liste = (data ?? []).filter((m) => (cat === "tous" || m.category === cat) && (!q || norm(m.title + " " + m.tags.join(" ") + " " + (m.description ?? "")).includes(norm(q))));
  const vedettes = (data ?? []).filter((m) => m.featured);
  const { data: profil } = useProfile();
  const prenom = (profil?.full_name ?? "").split(" ")[0];

  return (
    <div className="space-y-5">
      {session && profil && (
        <div className="card-atelier flex items-center gap-3 p-4 animate-float-in">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Store className="h-5 w-5" /></span>
          <div className="min-w-0">
            <p className="truncate font-display text-lg font-bold leading-tight">{profil.atelier || `Bonjour ${prenom}`}</p>
            <p className="truncate text-sm text-muted-foreground">{profil.atelier ? `Bienvenue ${prenom} · ${profil.credits} crédit(s)` : `${profil.credits} crédit(s) disponible(s)`}</p>
          </div>
        </div>
      )}
      <PageTitle eyebrow="Prêts à broder" title="Le catalogue" sub="Des modèles originaux, numérisés avec soin. Achetez, téléchargez, brodez." />

      {!q && cat === "tous" && vedettes.length > 0 && (
        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 no-scrollbar animate-float-in">
          {vedettes.map((m) => (
            <Link key={m.id} to="/catalogue/$slug" params={{ slug: m.slug }} className="relative w-[78%] shrink-0 snap-center overflow-hidden rounded-[1.6rem] border border-white/10">
              <img src={apercuUrl(m)} alt={m.title} className="aspect-[4/5] w-full object-cover" />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0f1329] via-[#0f1329]/80 to-transparent p-4 pt-16">
                <p className="eyebrow flex items-center gap-1.5"><Sparkles className="h-3.5 w-3.5" />Coup de cœur</p>
                <p className="font-display text-2xl font-bold">{m.title}</p>
                <Prix n={m.price_credits} className="mt-1 text-sm text-primary" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input className="field pl-11" placeholder="Rechercher un modèle…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
        {cats.map((c) => (
          <button key={c.code} onClick={() => setCat(c.code)} className={`chip ${cat === c.code ? "!border-primary !bg-primary !text-primary-foreground" : ""}`}>{c.label}</button>
        ))}
      </div>

      {isLoading && <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton-or aspect-[4/5] rounded-2xl" />)}</div>}
      <div className="grid grid-cols-2 gap-3">
        {liste.map((m, i) => <Carte key={m.id} m={m} possede={possedes.has(m.id)} i={i} />)}
      </div>
      {data && !liste.length && <p className="py-8 text-center text-muted-foreground">{data.length ? "Aucun modèle ne correspond." : "Les premiers modèles arrivent bientôt. En attendant, numérisez votre propre broderie à partir d'une photo."}</p>}

      <Link to="/numeriser" className="card-atelier seam flex items-center gap-4 p-5">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-primary/15 text-primary"><Sparkles className="h-6 w-6" /></div>
        <div>
          <p className="font-display text-lg font-semibold">Vous avez votre propre modèle ?</p>
          <p className="text-sm text-muted-foreground">Envoyez la photo : l'IA le numérise pour vous.</p>
        </div>
      </Link>
    </div>
  );
}

function Carte({ m, possede, i }: { m: Modele; possede: boolean; i: number }) {
  return (
    <Link to="/catalogue/$slug" params={{ slug: m.slug }} className="group overflow-hidden rounded-[1.3rem] border border-white/[0.08] bg-[oklch(0.22_0.04_272)] animate-float-in" style={{ animationDelay: `${Math.min(i, 8) * 0.04}s` }}>
      <div className="relative">
        <img src={apercuUrl(m)} alt={m.title} loading="lazy" className="aspect-[4/5] w-full object-cover transition duration-500 group-active:scale-[1.03]" />
        {possede && <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-white"><Check className="h-3 w-3" />Acheté</span>}
      </div>
      <div className="p-3">
        <p className="truncate font-display text-[15px] font-semibold">{m.title}</p>
        <div className="mt-1 flex items-center justify-between text-xs text-muted-foreground">
          <span>{m.width_mm ? `${Math.round(Number(m.width_mm) / 10)}×${Math.round(Number(m.height_mm) / 10)} cm` : ""}</span>
          <Prix n={m.price_credits} className="text-primary" />
        </div>
      </div>
    </Link>
  );
}
