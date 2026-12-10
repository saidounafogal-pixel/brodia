import { ImportMaitre } from "./import-maitre";
import { ImportLotMaitres } from "./import-lot-maitres";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff, ImagePlus, Minus, Plus, Search, Star, Trash2, Wand2, X } from "lucide-react";
import { adminCatalogue, adminMajModele, adminCreerModele, adminSupprimerModele } from "@/lib/admin.functions";
import { Recadrage } from "@/components/Recadrage";
import { analyserCouleurs, tracerModele, type Analyse } from "@/lib/broderie/numeriser";
import type { Choix } from "@/lib/broderie/tracer";
import { BoutonCsv, Carte, Chargement, Filtres, Pastille, Vide, exportCsv, nb } from "./ui";

const CATS = [
  { k: "motif", label: "Motif" }, { k: "plastron", label: "Plastron" }, { k: "col", label: "Col" },
  { k: "bordure", label: "Bordure" }, { k: "manche", label: "Manche" }, { k: "ensemble", label: "Ensemble" },
] as const;
type Cat = (typeof CATS)[number]["k"];
const erreur = (e: unknown) => toast.error(e instanceof Error ? e.message : "Erreur");

export function Bibliotheque() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["admin-catalogue"], queryFn: () => adminCatalogue() });
  const [ajout, setAjout] = useState(false);
  const [maitre,setMaitre]=useState(false);
  const [lot,setLot]=useState(false);
  const [q, setQ] = useState("");
  const [f, setF] = useState<"tous" | "en_ligne" | "masques" | "vedettes">("tous");
  const maj = async (id: string, champs: Record<string, unknown>) => {
    try { await adminMajModele({ data: { id, ...champs } as never }); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] }); await qc.invalidateQueries({ queryKey: ["catalogue"] }); }
    catch (e) { erreur(e); }
  };
  const supprimer = async (id: string, titre: string) => {
    if (!confirm(`Supprimer « ${titre} » ? (S'il a déjà été acheté, il sera seulement retiré de la vente.)`)) return;
    try { const r = await adminSupprimerModele({ data: { id } }); toast.success(r.supprime ? "Modèle supprimé" : "Déjà acheté : retiré de la vente"); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] }); }
    catch (e) { erreur(e); }
  };
  const liste = useMemo(() => (data ?? []).filter((m) => (!q || `${m.title} ${m.category} ${(m.tags ?? []).join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    && (f === "tous" || (f === "en_ligne" && m.published) || (f === "masques" && !m.published) || (f === "vedettes" && m.featured))), [data, q, f]);
  if (isLoading) return <Chargement />;
  const ventes = (data ?? []).reduce((s, m) => s + m.sales_count, 0);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Carte><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Modèles</p><p className="font-display text-2xl font-bold">{data?.length ?? 0}</p></Carte>
        <Carte><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">En ligne</p><p className="font-display text-2xl font-bold">{data?.filter((m) => m.published).length ?? 0}</p></Carte>
        <Carte><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Vedettes</p><p className="font-display text-2xl font-bold">{data?.filter((m) => m.featured).length ?? 0}</p></Carte>
        <Carte><p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Ventes totales</p><p className="font-display text-2xl font-bold">{ventes}</p></Carte>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={()=>setLot(true)} className="btn-or px-5 py-3">Importer une collection</button>
        <button onClick={()=>setMaitre(true)} className="btn-or px-5 py-3">Importer DST / pack</button>
        <button onClick={() => setAjout(true)} className="btn-ligne px-5 py-3"><ImagePlus className="h-4 w-4" />Depuis une photo</button>
        <label className="relative min-w-[12rem] flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input className="field pl-10" placeholder="Rechercher un modèle" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <BoutonCsv onClick={() => exportCsv("bibliotheque", (data ?? []).map((m) => ({ titre: m.title, categorie: m.category, prix_credits: m.price_credits, en_ligne: m.published, vedette: m.featured, ventes: m.sales_count, points: m.points, largeur_mm: m.width_mm, hauteur_mm: m.height_mm, cree: m.created_at })))} />
      </div>
      <Filtres valeur={f} options={[{ k: "tous", label: "Tous" }, { k: "en_ligne", label: "En ligne" }, { k: "masques", label: "Masqués" }, { k: "vedettes", label: "Vedettes" }] as const} onChange={setF} />

      {!liste.length ? <Vide texte="Aucun modèle." /> : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {liste.map((m) => (
            <div key={m.id} className="card-atelier flex gap-3 p-3">
              <div className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-[#f3f2ee]">{m.preview_path && <img src={m.preview_path} alt="" className="h-full w-full object-contain p-1" />}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1">
                  <input defaultValue={m.title} onBlur={(e) => e.target.value.trim() !== m.title && e.target.value.trim().length >= 2 && maj(m.id, { title: e.target.value.trim() })}
                    className="w-full truncate rounded-md bg-transparent font-display font-semibold outline-none focus:bg-white/5" />
                  <button onClick={() => supprimer(m.id, m.title)} className="rounded-lg p-1 text-muted-foreground hover:text-rose-400" aria-label="Supprimer"><Trash2 className="h-4 w-4" /></button>
                </div>
                <p className="text-xs text-muted-foreground">{m.sales_count} vente(s) · {nb(m.points ?? 0)} pts · {m.width_mm ? `${(Number(m.width_mm) / 10).toFixed(1)} cm` : ""}</p>
                <select value={m.category} onChange={(e) => maj(m.id, { category: e.target.value })} className="mt-1.5 rounded-lg border border-white/10 bg-transparent px-2 py-1 text-xs">
                  {CATS.map((c) => <option key={c.k} value={c.k} className="bg-card">{c.label}</option>)}
                </select>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <div className="flex items-center rounded-full border border-white/10">
                    <button className="p-1.5" onClick={() => maj(m.id, { price_credits: Math.max(0, m.price_credits - 1) })}><Minus className="h-3.5 w-3.5" /></button>
                    <span className="px-1 text-xs font-bold">{m.price_credits} cr.</span>
                    <button className="p-1.5" onClick={() => maj(m.id, { price_credits: m.price_credits + 1 })}><Plus className="h-3.5 w-3.5" /></button>
                  </div>
                  <button onClick={() => maj(m.id, { published: !m.published })} className={`chip px-2 py-1 text-[11px] ${m.published ? "!border-emerald-500/50 !text-emerald-400" : ""}`}>{m.published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}{m.published ? "En ligne" : "Masqué"}</button>
                  <button onClick={() => maj(m.id, { featured: !m.featured })} className={`chip px-2 py-1 text-[11px] ${m.featured ? "!border-primary !text-primary" : ""}`}><Star className="h-3.5 w-3.5" />Vedette</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      {lot&&<ImportLotMaitres onClose={()=>setLot(false)} onDone={()=>{void qc.invalidateQueries({queryKey:["admin-catalogue"]});void qc.invalidateQueries({queryKey:["catalogue"]});}}/>}
      {maitre&&<ImportMaitre onClose={()=>setMaitre(false)} onDone={()=>{setMaitre(false);void qc.invalidateQueries({queryKey:["admin-catalogue"]});void qc.invalidateQueries({queryKey:["catalogue"]});}}/>}
      {ajout && <AjoutModele onClose={() => setAjout(false)} onDone={async () => { setAjout(false); await qc.invalidateQueries({ queryKey: ["admin-catalogue"] }); await qc.invalidateQueries({ queryKey: ["catalogue"] }); }} />}
    </div>
  );
}

/** Ajout d'un modèle : photo -> recadrage -> tracé direct (gratuit, sans IA) -> contrôle des fils -> publication. */
function AjoutModele({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const getCanvas = useRef<(() => HTMLCanvasElement) | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [analyse, setAnalyse] = useState<Analyse | null>(null);
  const [choix, setChoix] = useState<Choix>({});
  const [res, setRes] = useState<Awaited<ReturnType<typeof tracerModele>> | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [perle, setPerle] = useState(false);
  const [sym, setSym] = useState(false);
  const [f, setF] = useState({ title: "", description: "", category: "motif" as Cat, price: 2, largeur: 15, published: true, featured: false, tags: "" });

  const tracer = async (a: Analyse, c: Choix, perles = perle, symetrie = sym) => {
    setBusy("Tracé des contours…");
    try {
      const r = await tracerModele(a, c, f.largeur, f.title || "Modèle", "coton", { perles, symetrie });
      setRes(r); setApercu(r.cv.toDataURL("image/png"));
    } catch (e) { erreur(e); } finally { setBusy(null); }
  };
  const lancer = async () => {
    if (!getCanvas.current) return;
    setBusy("Lecture des couleurs…");
    try {
      const { toCanvas } = await import("@/lib/broderie/render");
      const a = await analyserCouleurs(toCanvas(getCanvas.current(), 1000), f.largeur);
      setAnalyse(a); setChoix(a.choix);
      await tracer(a, a.choix);
    } catch (e) { erreur(e); setBusy(null); }
  };
  const basculer = (i: number, hexDefaut: string) => setChoix((c) => ({ ...c, [i]: c[i] === "fond" ? hexDefaut : "fond" }));
  const publier = async () => {
    if (!res || !apercu) return;
    if (f.title.trim().length < 2) return void toast.error("Donnez un titre au modèle.");
    setBusy("Publication…");
    try {
      await adminCreerModele({ data: {
        title: f.title.trim(), description: f.description.trim(), category: f.category, price_credits: f.price, published: f.published, featured: f.featured,
        tags: f.tags.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 12),
        plan: JSON.stringify(res.plan), width_mm: res.stats.largeur_mm || f.largeur * 10, height_mm: res.stats.hauteur_mm || f.largeur * 10,
        points: res.stats.points, threads: res.stats.fils, stats: res.stats as unknown as Record<string, unknown>, apercuPng: apercu,
      } });
      toast.success(f.published ? "Modèle ajouté et en ligne" : "Modèle ajouté (masqué)");
      onDone();
    } catch (e) { erreur(e); } finally { setBusy(null); }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-6">
      <div className="mx-auto max-w-5xl rounded-3xl border border-white/10 bg-background p-4 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">Bibliothèque</p>
            <h2 className="font-display text-2xl font-bold">Ajouter un modèle</h2>
          </div>
          <button onClick={onClose} className="rounded-xl p-2 hover:bg-white/5" aria-label="Fermer"><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Photo de la broderie → tracé fidèle automatique (gratuit, sans crédit) → contrôle → publication.</p>

        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const fi = e.target.files?.[0]; if (fi) { setSrc(URL.createObjectURL(fi)); setAnalyse(null); setRes(null); setApercu(null); } }} />

        <div className="mt-5 grid gap-5 lg:grid-cols-2">
          <div className="space-y-3">
            {!src ? (
              <button onClick={() => input.current?.click()} className="dashed-gold grid h-72 w-full place-items-center rounded-3xl text-center">
                <span><ImagePlus className="mx-auto h-10 w-10 text-primary" /><span className="mt-3 block font-semibold">Choisir la photo du modèle</span><span className="text-sm text-muted-foreground">Bien de face, bien éclairée</span></span>
              </button>
            ) : !analyse ? (
              <>
                <Recadrage src={src} onReady={(g) => { getCanvas.current = g; }} />
                <label className="block text-sm font-semibold">Largeur brodée : {f.largeur} cm
                  <input type="range" min={5} max={30} step={0.5} value={f.largeur} onChange={(e) => setF({ ...f, largeur: Number(e.target.value) })} className="mt-2 w-full accent-[var(--gold)]" />
                </label>
                <div className="flex gap-2">
                  <button disabled={!!busy} onClick={lancer} className="btn-or flex-1 py-3"><Wand2 className="h-4 w-4" />{busy ?? "Numériser ce modèle"}</button>
                  <button onClick={() => input.current?.click()} className="btn-ligne px-4">Changer</button>
                </div>
              </>
            ) : (
              <>
                <div className="relative overflow-hidden rounded-3xl bg-[#f3f2ee]">
                  {apercu && <img src={apercu} alt="Simulation" className="max-h-[26rem] w-full object-contain" />}
                  {busy && <div className="absolute inset-0 grid place-items-center bg-black/40 text-sm font-semibold">{busy}</div>}
                </div>
                {res && <p className="text-xs text-muted-foreground">{(res.stats.largeur_mm / 10).toFixed(1)} × {(res.stats.hauteur_mm / 10).toFixed(1)} cm · {nb(res.stats.points)} points · {res.stats.fils.length} fil(s) · {res.stats.coupes} coupes · ≈ {res.stats.duree_min} min</p>}
                <Carte titre="Couleurs détectées">
                  <p className="mb-2 text-xs text-muted-foreground">Touchez une couleur pour la marquer « tissu » (non brodée) ou « fil ». Les ombres d'un même fil sont déjà regroupées.</p>
                  <div className="flex flex-wrap gap-2">
                    {analyse.groupes.map((g) => {
                      const fil = choix[g.index] !== "fond";
                      return (
                        <button key={g.index} onClick={() => basculer(g.index, analyse.choix[g.index] !== "fond" ? analyse.choix[g.index]! : g.hex)}
                          className={`flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs ${fil ? "border-primary/60" : "border-white/10 opacity-60"}`}>
                          <span className="h-4 w-4 rounded-full ring-1 ring-white/20" style={{ background: g.hex }} />
                          {fil ? <span className="flex items-center gap-1">→<span className="h-2.5 w-2.5 rounded-full ring-1 ring-white/30" style={{ background: choix[g.index] }} />fil</span> : "tissu"} <span className="text-muted-foreground">{(g.part * 100).toFixed(0)} %</span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={perle} onChange={(e) => { setPerle(e.target.checked); void tracer(analyse, choix, e.target.checked); }} className="accent-[var(--gold)]" />
                    Broderie perlée (rangs de petites perles, typique des boubous)
                  </label>
                  <label className="mt-2 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={sym} onChange={(e) => { setSym(e.target.checked); void tracer(analyse, choix, perle, e.target.checked); }} className="accent-[var(--gold)]" />
                    Correction par symétrie (rosaces floues ; inutile si le motif est net)
                  </label>
                  <div className="mt-3 flex gap-2">
                    <button disabled={!!busy} onClick={() => tracer(analyse, choix)} className="btn-ligne flex-1 py-2.5 text-sm">Recalculer</button>
                    <button onClick={() => { setAnalyse(null); setRes(null); setApercu(null); }} className="btn-ligne px-4 text-sm">Recadrer</button>
                  </div>
                </Carte>
              </>
            )}
          </div>

          <div className="space-y-3">
            <input className="field" placeholder="Titre du modèle (ex. Plastron Étoile du Sahel)" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <textarea className="field min-h-24" placeholder="Description (tenue conseillée, tissu, occasion…)" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            <div className="grid grid-cols-2 gap-2">
              <select className="field" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Cat })}>
                {CATS.map((c) => <option key={c.k} value={c.k} className="bg-card">{c.label}</option>)}
              </select>
              <label className="relative"><input className="field pr-16" type="number" min={0} max={100} value={f.price} onChange={(e) => setF({ ...f, price: Number(e.target.value) })} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">crédits</span></label>
            </div>
            <input className="field" placeholder="Mots-clés séparés par des virgules (bazin, mariage, homme…)" value={f.tags} onChange={(e) => setF({ ...f, tags: e.target.value })} />
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} />Mettre en ligne tout de suite</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} />Vedette</label>
            </div>
            <p className="rounded-2xl bg-white/[0.03] p-3 text-xs text-muted-foreground">Le client choisira lui-même la taille au moment du téléchargement : le fichier DST/EXP est recalculé à sa largeur. Ne publiez que des créations originales ou dont vous avez les droits.</p>
            <button disabled={!res || !!busy} onClick={publier} className="btn-or w-full py-3.5 disabled:opacity-50">{busy === "Publication…" ? busy : "Publier dans la bibliothèque"}</button>
            {!res && <Pastille ton="neutre">Numérisez d'abord le modèle</Pastille>}
          </div>
        </div>
      </div>
    </div>
  );
}
