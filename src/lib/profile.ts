import {useSession} from "@/hooks/use-session";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { estAdmin } from "@/lib/admin.functions";
import { monEspace, type MonEspace } from "@/lib/atelier/espace";

export function useProfile() {
  const session=useSession();
  return useQuery({
    queryKey: ["profil",session?.user.id],
    enabled:!!session,
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data, error }, role, espace] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
        estAdmin().catch(() => ({ admin: false })),
        monEspace().then((x) => JSON.parse(x) as MonEspace).catch((): MonEspace => ({ espace: "visiteur", atelier: null })),
      ]);
      if (error) throw error;
      // L'administrateur a des crédits illimités (rien n'est débité côté serveur).
      return data ? { ...data, email: u.user.email ?? "", admin: role.admin, espace: espace.espace, monAtelier: espace.atelier, region: espace.region??null, typeCompte: espace.type_compte??null, fidele: !!espace.fidele, test: espace.test?.actif ? espace.test : null, illimite: role.admin || !!espace.test?.actif } : null;
    },
    staleTime: 0,
  });
}
