import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { estAdmin } from "@/lib/admin.functions";
import { espaceUtilisateur, type Espace } from "@/lib/atelier/workflow";

export function useProfile() {
  return useQuery({
    queryKey: ["profil"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data, error }, role, espace] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
        estAdmin().catch(() => ({ admin: false })),
        espaceUtilisateur().catch((): Espace => "atelier"),
      ]);
      if (error) throw error;
      // L'administrateur a des crédits illimités (rien n'est débité côté serveur).
      return data ? { ...data, email: u.user.email ?? "", admin: role.admin, espace } : null;
    },
    staleTime: 0,
  });
}
