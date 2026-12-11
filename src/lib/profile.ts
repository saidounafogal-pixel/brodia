import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { estAdmin } from "@/lib/admin.functions";

export function useProfile() {
  return useQuery({
    queryKey: ["profil"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return null;
      const [{ data, error }, role] = await Promise.all([
        supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
        estAdmin().catch(() => ({ admin: false })),
      ]);
      if (error) throw error;
      // L'administrateur a des crédits illimités (rien n'est débité côté serveur).
      return data ? { ...data, email: u.user.email ?? "", admin: role.admin } : null;
    },
    staleTime: 0,
  });
}
