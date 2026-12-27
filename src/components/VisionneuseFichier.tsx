/** Ouvre un fichier DST (numérisation ou modèle acheté) dans la visionneuse complète, en plein écran.
 *  Le fichier est lu dans le navigateur à partir d'un lien privé et temporaire : rien n'est rendu public. */
import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Visionneuse } from "@/components/Visionneuse";
import { lireDST } from "@/lib/broderie/analyse";
import type { Pattern } from "@/lib/broderie/design";
import { tissuMemorise } from "@/components/ChoixTissu";

/** Décode les points compacts renvoyés par le serveur (écarts en 0,1 mm et commande, entiers 16 bits). */
export function decoderPoints(b64: string, titre: string, threads: string[]): Pattern {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const v = new Int16Array(u8.buffer);
  const stitches: Pattern["stitches"] = [];
  let x = 0, y = 0;
  for (let i = 0; i + 2 < v.length; i += 3) { x += v[i]!; y += v[i + 1]!; stitches.push([x, y, v[i + 2]! as Pattern["stitches"][number][2]]); }
  const blocs = 1 + stitches.filter((s) => s[2] === 3).length;
  const fils = Array.from({ length: blocs }, (_, i) => threads[i] && /^#[0-9a-f]{6}$/i.test(threads[i]!) ? threads[i]! : ["#f2efe8", "#d9a54a", "#c0392b", "#2e86c1", "#27ae60"][i % 5]!);
  return { stitches, threads: fils, name: titre, fabric: "#111111" };
}

export function VisionneuseFichier({ titre, charger, chargerPattern, note, threads, onFermer }: { titre: string; charger?: () => Promise<{ url: string }>; chargerPattern?: () => Promise<Pattern>; note?: string | undefined; threads?: string[]; onFermer: () => void }) {
  const [p, setP] = useState<Pattern | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    let fini = false;
    (async () => {
      try {
        let pat: Pattern;
        if (chargerPattern) pat = await chargerPattern();
        else {
          const { url } = await charger!();
          const r = await fetch(url);
          if (!r.ok) throw Error("Fichier indisponible.");
          pat = lireDST(await r.arrayBuffer(), titre);
        }
        // couleurs réelles du modèle quand on les connaît (le DST ne contient pas les couleurs)
        const fils = (threads ?? []).filter((t) => /^#[0-9a-f]{6}$/i.test(t));
        if (fils.length) pat.threads = pat.threads.map((t, i) => fils[i] ?? t);
        if (!fini) setP(pat);
      } catch (e) { if (!fini) setErreur(e instanceof Error ? e.message : "Fichier illisible."); }
    })();
    return () => { fini = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // une seule lecture à l'ouverture
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", f);
    const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", f); document.body.style.overflow = o; };
  }, [onFermer]);
  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-background/98 backdrop-blur">
      <div className="mx-auto max-w-3xl space-y-3 p-3 pb-10">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-background/90 py-2 backdrop-blur">
          <div className="min-w-0"><p className="eyebrow">Visionneuse</p><p className="truncate font-display text-lg font-bold">{titre}</p></div>
          <button onClick={onFermer} aria-label="Fermer la visionneuse" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10"><X className="h-5 w-5" /></button>
        </div>
        {note && <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-200">{note}</p>}
        {erreur ? <p className="card-atelier p-4 text-sm text-rose-300">{erreur}</p>
          : !p ? <div className="flex h-[50vh] items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Chargement du fichier…</div>
          : <Visionneuse pattern={p} hauteur="h-[58vh]" tissu={tissuMemorise()} titre={titre} onCouleur={(i, hex) => setP({ ...p, threads: p.threads.map((t, k) => (k === i ? hex : t)) })} />}
      </div>
    </div>
  );
}
