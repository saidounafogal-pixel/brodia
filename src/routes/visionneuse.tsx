import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FileUp, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Visionneuse } from "@/components/Visionneuse";
import { ChoixTissu, tissuMemorise } from "@/components/ChoixTissu";
import { lireDST } from "@/lib/broderie/analyse";
import type { Pattern } from "@/lib/broderie/design";

/** Outil gratuit : ouvrir n'importe quel fichier .DST pour le contrôler avant de broder. */
export const Route = createFileRoute("/visionneuse")({
  ssr: false,
  head: () => ({ meta: [
    { title: "Visionneuse DST gratuite · BrodIA" },
    { name: "description", content: "Ouvrez un fichier de broderie .DST : simulation point par point, nombre de points, taille, durée, couleurs et contrôle qualité. Gratuit." },
  ] }),
  component: Page,
});

function Page() {
  const input = useRef<HTMLInputElement>(null);
  const [p, setP] = useState<Pattern | null>(null);
  const [nom, setNom] = useState("");
  const [tissu, setTissu] = useState(tissuMemorise);
  const ouvrir = async (f: File) => {
    if (!/\.dst$/i.test(f.name)) return void toast.error("Choisissez un fichier .DST");
    try {
      const pat = lireDST(await f.arrayBuffer(), f.name);
      if (!pat.stitches.length) throw new Error();
      setP(pat); setNom(f.name);
    } catch { toast.error("Fichier illisible ou abîmé."); }
  };
  return (
    <div className="mx-auto max-w-5xl px-4 pb-16 pt-5">
      <div className="flex items-center justify-between"><Link to="/"><Logo /></Link><Link to="/auth" search={{ mode: "signup" }} className="chip text-xs">Créer un compte</Link></div>
      <p className="mt-8 eyebrow">Outil gratuit</p>
      <h1 className="font-display text-[2rem] font-bold leading-tight">Visionneuse de fichiers DST</h1>
      <p className="mt-2 max-w-2xl text-muted-foreground">Avant de lancer la machine, vérifiez le fichier : simulation point par point, taille réelle, durée, ordre des fils et contrôle qualité. Le fichier reste sur votre téléphone, rien n'est envoyé.</p>
      <input ref={input} type="file" accept=".dst,.DST" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void ouvrir(f); e.target.value = ""; }} />
      {!p ? (
        <button onClick={() => input.current?.click()} className="dashed-gold mt-6 grid h-64 w-full place-items-center rounded-3xl text-center"
          onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void ouvrir(f); }}>
          <span><FileUp className="mx-auto h-10 w-10 text-primary" /><span className="mt-3 block font-semibold">Ouvrir un fichier .DST</span><span className="text-sm text-muted-foreground">ou glissez-le ici</span></span>
        </button>
      ) : (
        <div className="mt-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-semibold">{nom}</p>
            <button onClick={() => input.current?.click()} className="chip text-xs"><FileUp className="h-3.5 w-3.5" />Autre fichier</button>
          </div>
          <p className="rounded-2xl bg-white/[0.04] p-3 text-xs text-muted-foreground">Un fichier DST ne contient pas les couleurs, seulement les changements de fil. Les couleurs affichées sont des exemples : touchez une pastille pour mettre vos vraies couleurs.</p>
          <div className="card-atelier p-4"><ChoixTissu valeur={tissu} onChange={setTissu} /></div>
          <Visionneuse pattern={p} tissu={tissu} titre={nom.replace(/\.dst$/i, "")} onCouleur={(i, hex) => setP({ ...p, threads: p.threads.map((t, k) => (k === i ? hex : t)) })} />
        </div>
      )}
      <p className="mt-8 flex items-center gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary" />Analyse faite dans votre navigateur. Aucun fichier n'est envoyé sur nos serveurs.</p>
    </div>
  );
}
