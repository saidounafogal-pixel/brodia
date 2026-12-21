import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, MessageCircle, ShieldCheck, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { initiateCheckout, getPaymentAvailability } from "@/lib/payments/checkout.functions";
import { PAY_COUNTRIES } from "@/lib/payments/phone";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export type Pack = { code: string; name: string; credits: number; price_xof: number; highlight: boolean };
export const fcfa = (n: number) => n.toLocaleString("fr-FR") + " FCFA";

export function usePacks() {
  return useQuery({
    queryKey: ["packs"],
    queryFn: async () => {
      const { data } = await supabase.from("credit_packs").select("code,name,credits,price_xof,highlight").eq("active", true).order("sort_order");
      return (data ?? []) as Pack[];
    },
  });
}

/** Liste des packs de crédits. `minimum` met en avant les packs qui suffisent pour un modèle donné. */
/** Prix de référence d'un crédit (FCFA) : sert à afficher les crédits offerts de chaque pack. */
const PRIX_CREDIT = 500;

export function ListePacks({ onChoisir, minimum = 0 }: { onChoisir: (p: Pack) => void; minimum?: number }) {
  const { data: packs } = usePacks();
  return (
    <div className="space-y-2.5">
      {packs?.map((k) => (
        <button key={k.code} onClick={() => onChoisir(k)} disabled={k.credits < minimum}
          className={`flex w-full items-center justify-between rounded-2xl border p-4 text-left transition active:scale-[0.99] disabled:opacity-40 ${k.highlight ? "border-primary/60 bg-primary/10" : "border-white/10 bg-white/[0.03]"}`}>
          <div>
            <p className="flex items-center gap-2 font-display text-lg font-semibold">{k.name}{k.highlight && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-primary-foreground">Le plus choisi</span>}</p>
            <p className="text-sm text-muted-foreground">{k.credits} crédits{k.credits - Math.round(k.price_xof / PRIX_CREDIT) > 0 && <b className="text-primary"> dont {k.credits - Math.round(k.price_xof / PRIX_CREDIT)} offerts</b>} · {Math.round(k.price_xof / k.credits)} FCFA le crédit</p>
          </div>
          <p className="font-display text-lg font-bold text-primary">{fcfa(k.price_xof)}</p>
        </button>
      ))}
      <p className="flex items-center gap-2 pt-1 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 text-primary" />Paiement sécurisé par Mobile Money ou carte (Chariow).</p>
    </div>
  );
}

/** Formulaire de paiement d'un pack. `retour` : modèle du catalogue où revenir après le paiement. */
export function PaiementPack({ pack, onClose, telephone, email, retour }: { pack: Pack | null; onClose: () => void; telephone?: string | null | undefined; email?: string | null | undefined; retour?: string | undefined }) {
  const [pays, setPays] = useState("NE");
  const [tel, setTel] = useState(telephone ?? "");
  const [busy, setBusy] = useState(false);
  const { data: dispo } = useQuery({ queryKey: ["paiement-dispo"], queryFn: () => getPaymentAvailability() });
  const { data: wa } = useQuery({
    queryKey: ["whatsapp"],
    queryFn: async () => String((await supabase.from("app_settings").select("value").eq("key", "whatsapp_support").maybeSingle()).data?.value ?? ""),
  });
  const enLigne = !!pack && !!dispo?.packs.includes(pack.code);

  async function payer() {
    if (!pack) return;
    setBusy(true);
    try {
      const r = await initiateCheckout({ data: { pack: pack.code, countryCode: pays, phone: tel, retour } });
      if (!r.ok) { toast.error(r.message); return; }
      window.location.href = r.url;
    } catch (e) { toast.error(e instanceof Error ? e.message : "Paiement impossible."); }
    finally { setBusy(false); }
  }

  return (
    <Dialog open={!!pack} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm rounded-3xl border-white/10 bg-[oklch(0.18_0.012_45)]">
        {pack && (<>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Pack {pack.name}</DialogTitle>
            <DialogDescription>{pack.credits} crédits · {fcfa(pack.price_xof)}</DialogDescription>
          </DialogHeader>
          {enLigne ? (
            <div className="space-y-3">
              <select className="field" value={pays} onChange={(e) => setPays(e.target.value)} aria-label="Pays du numéro">
                {PAY_COUNTRIES.map((c) => <option key={c.iso} value={c.iso}>{c.name}</option>)}
              </select>
              <div className="relative">
                <Smartphone className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input className="field pl-11" inputMode="tel" placeholder="Numéro Mobile Money" value={tel} onChange={(e) => setTel(e.target.value)} />
              </div>
              <button onClick={payer} disabled={busy || tel.replace(/\D/g, "").length < 6} className="btn-or w-full py-3.5">
                {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : null} Payer {fcfa(pack.price_xof)}
              </button>
              <p className="text-xs text-muted-foreground">Vous validez ensuite le paiement sur la page Chariow puis sur votre téléphone. Les crédits arrivent automatiquement.</p>
            </div>
          ) : (
            <div className="space-y-3 text-sm">
              <p className="text-muted-foreground">Le paiement en ligne de ce pack arrive très bientôt. En attendant, rechargez directement auprès de l'équipe BrodIA.</p>
              {wa ? (
                <a className="btn-or w-full py-3.5" href={`https://wa.me/${wa}?text=${encodeURIComponent(`Bonjour, je souhaite le pack ${pack.name} (${pack.credits} crédits, ${fcfa(pack.price_xof)}) pour le compte ${email ?? ""}.`)}`}>
                  <MessageCircle className="h-5 w-5" /> Commander sur WhatsApp
                </a>
              ) : <p className="font-semibold">Contactez l'équipe BrodIA pour recharger.</p>}
            </div>
          )}
        </>)}
      </DialogContent>
    </Dialog>
  );
}
