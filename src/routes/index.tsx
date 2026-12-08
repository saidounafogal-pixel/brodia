import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { Camera, Sparkles, Download, Store, ScanLine, ArrowRight, Usb, Gauge, Ruler } from "lucide-react";
import { Logo } from "@/components/Logo";
import { PlanSVG, MOTIF_ACCUEIL } from "@/components/PlanSVG";
import { Prix } from "@/components/ui-brodia";
import { useSession } from "@/hooks/use-session";
import { useCatalogue, apercuUrl } from "@/lib/catalogue";
import { supabase } from "@/integrations/supabase/client";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export const Route = createFileRoute("/")({ component: Accueil });

const ETAPES = [
  { icon: Camera, titre: "Une photo", texte: "Capture Pinterest, photo d'un boubou ou d'une chemise : recadrez sur la broderie." },
  { icon: Sparkles, titre: "Numérisation fidèle", texte: "Chaque contour de votre photo est suivi au pixel près, sans rien redessiner. L'IA choisit les fils et écarte le tissu." },
  { icon: Usb, titre: "Sur la clé USB", texte: "Téléchargez le .DST, branchez la clé sur la brodeuse : elle fait le reste." },
];

const FAQ: [string, string][] = [
  ["Quelles machines sont compatibles ?", "Le format DST fonctionne avec les brodeuses Tajima et la grande majorité des machines chinoises multi-têtes. Nous fournissons aussi le format EXP (Melco)."],
  ["Combien de temps prend une numérisation ?", "Moins d'une minute. Le logiciel suit fidèlement chaque contour de votre photo, comme un logiciel de numérisation professionnel, et l'IA choisit les bons fils."],
  ["Et si le résultat n'est pas bon ?", "Si l'IA n'arrive pas à exploiter la photo, votre crédit est rendu automatiquement. Une photo nette, de face et bien recadrée donne les meilleurs fichiers."],
  ["Puis-je changer la taille d'un modèle ?", "Oui. Les modèles du catalogue sont recalculés à la largeur que vous choisissez : la densité des points reste correcte, contrairement à un simple agrandissement."],
  ["Comment payer ?", "Par Mobile Money ou carte, en achetant un pack de crédits. Les crédits n'expirent pas."],
];

function Accueil() {
  const session = useSession();
  const nav = useNavigate();
  useEffect(() => { if (session) void nav({ to: "/catalogue" }); }, [session]);
  const { data: modeles } = useCatalogue();
  const { data: packs } = useQuery({
    queryKey: ["packs"],
    queryFn: async () => (await supabase.from("credit_packs").select("code,name,credits,price_xof,highlight").eq("active", true).order("sort_order")).data ?? [],
  });

  return (
    <div className="min-h-screen overflow-x-hidden">
      <header className="mx-auto flex max-w-xl items-center justify-between px-5 pt-5">
        <Logo />
        <div className="flex items-center gap-4">
          <Link to="/visionneuse" className="hidden text-sm font-semibold text-muted-foreground sm:inline">Visionneuse DST</Link>
          <Link to="/catalogue" className="text-sm font-semibold text-muted-foreground">Catalogue</Link>
          <Link to="/auth" search={{ mode: "login" }} className="text-sm font-semibold text-primary">Connexion</Link>
        </div>
      </header>

      {/* Héros : tambour à broder avec motif qui se coud */}
      <section className="mx-auto max-w-xl px-5 pt-8">
        <div className="relative mx-auto aspect-square w-[82%] max-w-[360px]">
          <div className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle, oklch(0.24 0.05 272) 55%, transparent 56%)" }} />
          <div className="absolute inset-[3%] rounded-full border-[10px] border-[oklch(0.55_0.09_60)] shadow-[0_0_0_3px_oklch(0.42_0.08_55),0_30px_60px_-20px_rgba(0,0,0,.8),inset_0_0_40px_rgba(0,0,0,.5)]" />
          <div className="absolute inset-[3%] rounded-full border border-dashed border-primary/30" style={{ transform: "scale(0.9)" }} />
          <PlanSVG plan={MOTIF_ACCUEIL} className="absolute inset-[13%]" />
          <div className="absolute -right-1 top-[18%] rotate-[28deg]" style={{ animation: "aiguille 1.2s ease-in-out infinite" }}>
            <svg width="64" height="12" viewBox="0 0 64 12"><path d="M2 6 L56 6" stroke="#d9dce6" strokeWidth="3" strokeLinecap="round" /><ellipse cx="58" cy="6" rx="4" ry="2.4" fill="none" stroke="#d9dce6" strokeWidth="1.6" /><path d="M58 6 C 70 6, 70 30, 50 34" stroke="#e9c579" strokeWidth="1.4" fill="none" /></svg>
          </div>
        </div>
        <div className="mt-8 text-center animate-float-in">
          <p className="eyebrow">Couturiers · brodeurs · ateliers</p>
          <h1 className="mt-3 font-display text-[2.55rem] font-bold leading-[1.02]">
            Une broderie vous plaît ?<br /><span className="gold-text">Brodez-la ce soir.</span>
          </h1>
          <p className="mx-auto mt-4 max-w-md text-[17px] leading-relaxed text-muted-foreground">
            Choisissez un modèle prêt à broder, ou envoyez la photo d'une broderie : BrodIA en fait un fichier pour votre machine.
          </p>
          <Link to="/auth" search={{ mode: "signup" }} className="btn-or mt-7 w-full py-4 text-lg">Commencer gratuitement <ArrowRight className="h-5 w-5" /></Link>
          <Link to="/visionneuse" className="mt-3 block text-center text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline">Vérifier un fichier .DST gratuitement</Link>
          <p className="mt-3 text-sm text-muted-foreground">3 crédits offerts · sans engagement · paiement Mobile Money</p>
        </div>
        <div className="mt-8 grid grid-cols-3 gap-2 text-center">
          {[{ i: Gauge, t: "1 à 3 min", s: "par fichier" }, { i: Ruler, t: "À la taille", s: "de votre choix" }, { i: Download, t: "DST · EXP", s: "toutes machines" }].map(({ i: I, t, s }) => (
            <div key={t} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-2 py-3">
              <I className="mx-auto h-5 w-5 text-primary" /><p className="mt-1.5 text-sm font-bold">{t}</p><p className="text-[11px] text-muted-foreground">{s}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Vitrine du catalogue */}
      {modeles && modeles.length > 0 && (
        <section className="mt-14">
          <div className="mx-auto flex max-w-xl items-end justify-between px-5">
            <div><p className="eyebrow">Le catalogue</p><h2 className="mt-1 font-display text-3xl font-bold">Prêts à broder</h2></div>
            <Link to="/catalogue" className="flex items-center gap-1 text-sm font-bold text-primary">Tout voir <ArrowRight className="h-4 w-4" /></Link>
          </div>
          <div className="mx-auto mt-4 flex max-w-xl snap-x gap-3 overflow-x-auto px-5 pb-2 no-scrollbar">
            {modeles.slice(0, 8).map((m) => (
              <Link key={m.id} to="/catalogue/$slug" params={{ slug: m.slug }} className="w-40 shrink-0 snap-start overflow-hidden rounded-2xl border border-white/[0.08] bg-[oklch(0.22_0.04_272)]">
                <img src={apercuUrl(m)} alt={m.title} loading="lazy" className="aspect-[4/5] w-full object-cover" />
                <div className="p-2.5"><p className="truncate text-sm font-semibold">{m.title}</p><Prix n={m.price_credits} className="text-xs text-primary" /></div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Deux façons */}
      <section className="mx-auto mt-14 max-w-xl space-y-3 px-5">
        <p className="eyebrow">Deux façons de broder</p>
        <h2 className="font-display text-3xl font-bold">Choisissez, ou faites numériser</h2>
        <div className="grid gap-3">
          <Link to="/catalogue" className="card-creme seam relative overflow-hidden p-5">
            <Store className="h-7 w-7 text-[oklch(0.5_0.12_65)]" />
            <p className="mt-3 font-display text-xl font-bold">Le catalogue</p>
            <p className="mt-1 text-sm text-[oklch(0.35_0.04_272)]">Des modèles originaux, testés et prêts. Achetez, téléchargez à la taille voulue.</p>
          </Link>
          <Link to="/numeriser" className="card-atelier seam relative overflow-hidden p-5">
            <ScanLine className="h-7 w-7 text-primary" />
            <p className="mt-3 font-display text-xl font-bold">Sur mesure par l'IA</p>
            <p className="mt-1 text-sm text-muted-foreground">Vous avez vu un modèle ailleurs ? La photo suffit : fichier prêt en moins d'une minute.</p>
          </Link>
        </div>
      </section>

      {/* Comment ça marche */}
      <section className="mx-auto mt-14 max-w-xl px-5">
        <p className="eyebrow">Comment ça marche</p>
        <h2 className="mt-1 font-display text-3xl font-bold">Trois gestes</h2>
        <ol className="relative mt-6 space-y-6 border-l-2 border-dashed border-primary/40 pl-7">
          {ETAPES.map(({ icon: Icon, titre, texte }, i) => (
            <li key={titre} className="relative">
              <span className="absolute -left-[45px] grid h-9 w-9 place-items-center rounded-full bg-primary font-display font-bold text-primary-foreground shadow-lg shadow-primary/30">{i + 1}</span>
              <p className="flex items-center gap-2 font-display text-lg font-semibold"><Icon className="h-5 w-5 text-primary" />{titre}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{texte}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Tarifs */}
      {packs && packs.length > 0 && (
        <section className="mx-auto mt-14 max-w-xl px-5">
          <p className="eyebrow">Tarifs</p>
          <h2 className="mt-1 font-display text-3xl font-bold">Payez seulement ce que vous brodez</h2>
          <p className="mt-2 text-sm text-muted-foreground">1 crédit = 1 numérisation IA. Les modèles du catalogue coûtent de 1 à 3 crédits.</p>
          <div className="mt-5 grid grid-cols-3 gap-2">
            {packs.map((k) => (
              <div key={k.code} className={`rounded-2xl border p-3 text-center ${k.highlight ? "border-primary bg-primary/10" : "border-white/10 bg-white/[0.03]"}`}>
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{k.name}</p>
                <p className="mt-1 font-display text-3xl font-bold">{k.credits}</p>
                <p className="text-[11px] text-muted-foreground">crédits</p>
                <p className="mt-2 text-sm font-bold text-primary">{k.price_xof.toLocaleString("fr-FR")} FCFA</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="mx-auto mt-14 max-w-xl px-5">
        <h2 className="font-display text-3xl font-bold">Questions fréquentes</h2>
        <Accordion type="single" collapsible className="mt-3">
          {FAQ.map(([q, r]) => (
            <AccordionItem key={q} value={q} className="border-white/10">
              <AccordionTrigger className="text-left font-semibold">{q}</AccordionTrigger>
              <AccordionContent className="leading-relaxed text-muted-foreground">{r}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <section className="mx-auto mt-12 max-w-xl px-5 pb-14">
        <div className="card-atelier seam p-6 text-center">
          <p className="font-display text-2xl font-bold">Prêt à broder votre prochain modèle ?</p>
          <Link to="/auth" search={{ mode: "signup" }} className="btn-or mt-5 w-full py-4 text-lg">Créer mon compte</Link>
        </div>
        <div className="stitch-line mt-10 rounded-full opacity-60" />
        <p className="mt-4 text-center text-xs text-muted-foreground">© {new Date().getFullYear()} BrodIA · Fait à Niamey pour les ateliers d'Afrique</p>
      </section>
    </div>
  );
}
