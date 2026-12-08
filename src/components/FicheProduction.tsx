import { Download, MessageCircle } from "lucide-react";
import type { Pattern } from "@/lib/broderie/design";
import type { Diagnostic } from "@/lib/broderie/analyse";
import { tissuPar, CONSIGNES_DURABILITE } from "@/lib/broderie/tissus";
import { renderPattern } from "@/lib/broderie/render";

/** Fiche de production : tout ce dont le brodeur a besoin à côté de la machine, pour une broderie qui dure. */
export function FicheProduction({ pattern, diag, tissu, titre }: { pattern: Pattern; diag: Diagnostic; tissu?: string | undefined; titre?: string | undefined }) {
  const t = tissuPar(tissu);
  const nom = titre || pattern.name || "Broderie";
  const texte = [
    `*Fiche de production BrodIA : ${nom}*`,
    `Taille : ${(diag.largeurMm / 10).toFixed(1)} × ${(diag.hauteurMm / 10).toFixed(1)} cm · ${diag.points.toLocaleString("fr-FR")} points · ≈ ${diag.dureeMin} min`,
    `Tissu : ${t.nom}`, `Entoilage : ${t.entoilage}`, `Aiguille : ${t.aiguille}`,
    `Ordre des fils : ${diag.couleurs.map((c, i) => `${i + 1}. ${pattern.threads[c.index]?.toUpperCase()}`).join(" · ")}`,
    "", ...CONSIGNES_DURABILITE.map((c) => `• ${c}`),
  ].join("\n");

  const image = () => {
    const W = 1080, pad = 56;
    const apercu = renderPattern(pattern, 3);
    const hA = Math.min(560, (apercu.height * (W - 2 * pad)) / apercu.width);
    const wA = (apercu.width * hA) / apercu.height;
    const H = 360 + hA + diag.couleurs.length * 46 + CONSIGNES_DURABILITE.length * 58 + 260;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fbf8f2"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#1c2140"; g.fillRect(0, 0, W, 150);
    g.fillStyle = "#e8b14c"; g.font = "bold 30px sans-serif"; g.fillText("BrodIA · Fiche de production", pad, 62);
    g.fillStyle = "#ffffff"; g.font = "bold 44px sans-serif"; g.fillText(nom.slice(0, 34), pad, 118);
    let y = 190;
    g.drawImage(apercu, (W - wA) / 2, y, wA, hA); y += hA + 50;
    g.fillStyle = "#1c2140"; g.font = "bold 30px sans-serif";
    g.fillText(`${(diag.largeurMm / 10).toFixed(1)} × ${(diag.hauteurMm / 10).toFixed(1)} cm   ·   ${diag.points.toLocaleString("fr-FR")} points   ·   ≈ ${diag.dureeMin} min`, pad, y); y += 54;
    g.font = "26px sans-serif"; g.fillStyle = "#333";
    for (const l of [`Tissu : ${t.nom}`, `Entoilage : ${t.entoilage}`, `Aiguille : ${t.aiguille}`]) { y = ligne(g, l, pad, y, W - 2 * pad, 34); }
    y += 20; g.font = "bold 28px sans-serif"; g.fillStyle = "#1c2140"; g.fillText("Ordre des fils", pad, y); y += 44;
    g.font = "26px sans-serif";
    diag.couleurs.forEach((c, i) => {
      g.fillStyle = pattern.threads[c.index] ?? "#888"; g.beginPath(); g.arc(pad + 16, y - 9, 16, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#0002"; g.stroke();
      g.fillStyle = "#333"; g.fillText(`${i + 1}.  ${pattern.threads[c.index]?.toUpperCase()}   —   ${c.points.toLocaleString("fr-FR")} points`, pad + 48, y);
      y += 46;
    });
    y += 16; g.font = "bold 28px sans-serif"; g.fillStyle = "#1c2140"; g.fillText("Pour une broderie qui dure", pad, y); y += 42;
    g.font = "24px sans-serif"; g.fillStyle = "#333";
    for (const c of CONSIGNES_DURABILITE) y = ligne(g, `• ${c}`, pad, y, W - 2 * pad, 32) + 8;
    g.fillStyle = "#888"; g.font = "22px sans-serif"; g.fillText("Faites toujours un essai sur une chute du même tissu.", pad, H - 40);
    const a = document.createElement("a"); a.href = cv.toDataURL("image/png"); a.download = `fiche_${nom.replace(/[^\w-]+/g, "_").slice(0, 40)}.png`; a.click();
  };

  return (
    <div className="card-atelier p-4">
      <p className="font-display text-base font-semibold">Fiche de production</p>
      <p className="mb-3 text-xs text-muted-foreground">À garder à côté de la machine ou à envoyer au brodeur.</p>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Tissu</dt><dd className="text-right font-semibold">{t.nom}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Entoilage</dt><dd className="text-right font-semibold">{t.entoilage}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Aiguille</dt><dd className="text-right font-semibold">{t.aiguille}</dd></div>
      </dl>
      <p className="mt-2 rounded-xl bg-white/[0.04] p-2.5 text-xs text-muted-foreground">{t.conseil}</p>
      <ul className="mt-3 space-y-1.5 text-xs text-foreground/85">{CONSIGNES_DURABILITE.map((c) => <li key={c} className="flex gap-2"><span className="mt-1.5 h-1 w-2.5 shrink-0 rounded-full bg-primary" />{c}</li>)}</ul>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={image} className="btn-ligne py-2.5 text-sm"><Download className="h-4 w-4" />Image de la fiche</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(texte)}`} target="_blank" rel="noreferrer" className="btn-ligne py-2.5 text-sm"><MessageCircle className="h-4 w-4" />WhatsApp</a>
      </div>
    </div>
  );
}

function ligne(g: CanvasRenderingContext2D, texte: string, x: number, y: number, max: number, h: number) {
  let l = "";
  for (const mot of texte.split(" ")) {
    if (g.measureText(l + mot).width > max && l) { g.fillText(l.trim(), x, y); y += h; l = ""; }
    l += mot + " ";
  }
  g.fillText(l.trim(), x, y);
  return y + h;
}
