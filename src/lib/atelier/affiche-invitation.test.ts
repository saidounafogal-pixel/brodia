import { describe, expect, it } from "vitest";
import { cadreQr, donneesQr, nomFichierAffiche, pdfA4 } from "./affiche-invitation";

describe("affiche d'invitation", () => {
  it("encode exactement le lien public de l'atelier avec correction renforcée", () => {
    const qr = donneesQr("atelier-test-brodia-ddb2d821");
    expect(qr.url).toBe("https://brodiaapp.com/a/atelier-test-brodia-ddb2d821");
    expect(qr.modules.size).toBeGreaterThan(20);
    expect(qr.modules.get(0,0)).toBe(1);
  });
  it("préserve les 4 modules de silence et les pixels entiers", () => {
    for (const taille of [371,1244]) {
      const {pas,carre,silence,modules}=cadreQr(37,taille);
      expect(Number.isInteger(pas)).toBe(true);
      expect(silence).toBe(pas*4);
      expect(carre).toBe(modules*pas+silence*2);
      expect(carre).toBeLessThanOrEqual(taille);
    }
  });
  it("produit des noms de téléchargement lisibles et sûrs", () => {
    expect(nomFichierAffiche("Élégance Couture / Niamey", "pdf")).toBe("affiche-elegance-couture-niamey.pdf");
    expect(nomFichierAffiche("  ", "png")).toBe("affiche-atelier.png");
  });
  it("crée un PDF A4 et des offsets xref exacts", () => {
    const bytes=pdfA4(Uint8Array.of(0xff,0xd8,0xff,0xd9),2480,3508);
    const txt=new TextDecoder("latin1").decode(bytes);
    expect(txt).toContain("/MediaBox [0 0 595.28 841.89]");
    expect(txt).toContain("/Width 2480 /Height 3508");
    const pos=Number(txt.match(/startxref\n(\d+)/)?.[1]);
    expect(txt.slice(pos,pos+4)).toBe("xref");
    const rows=txt.slice(pos).split("\n").slice(3,8);
    for(let i=0;i<5;i++) {const off=Number(rows[i]?.slice(0,10));expect(txt.slice(off,off+7)).toBe((i+1)+" 0 obj");}
  });
});
