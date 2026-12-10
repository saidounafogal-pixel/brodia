import { useSession } from "@/hooks/use-session";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export type Modele = {
  id: string; slug: string; title: string; description: string | null; category: string; tags: string[];
  price_credits: number; width_mm: number | null; height_mm: number | null; points: number | null;
  threads: string[] | null; fabric: string | null; preview_path: string | null; featured: boolean; sales_count: number; created_at?: string; stats?: unknown;
};

export const apercuUrl = (m: Pick<Modele, "preview_path">) => m.preview_path ?? "";

export function useCatalogue() {
  return useQuery({
    queryKey: ["catalogue"],
    queryFn: async () => {
      // Supabase limite les réponses : lire des pages stables pour ne pas masquer
      // silencieusement les modèles au-delà de la première page.
      const items: Modele[] = [], taille = 200;
      for (let debut = 0; ; debut += taille) {
        const { data, error } = await supabase.from("catalogue_items")
          .select("id,slug,title,description,category,tags,price_credits,width_mm,height_mm,points,threads,fabric,preview_path,featured,sales_count,created_at,stats")
          .eq("published", true).order("featured", { ascending: false }).order("sort_order").order("id")
          .range(debut, debut + taille - 1);
        if (error) throw error;
        items.push(...(data as unknown as Modele[]));
        if (data.length < taille) break;
      }
      return items;
    },
    staleTime: 5 * 60_000,
  });
}

export function useAchats(enabled = true) {
  const session=useSession();
  return useQuery({
    queryKey: ["achats",session?.user.id],
    enabled:enabled&&!!session,
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return [];
      const achats:{item_id:string;created_at:string}[]=[];
      for(let debut=0;;debut+=200){
        const {data,error}=await supabase.from("purchases").select("item_id,created_at").eq("user_id",u.user.id).order("id").range(debut,debut+199);
        if(error)throw error;achats.push(...data);if(data.length<200)break;
      }
      return achats;
    },
  });
}

export const dureeMin = (points: number | null) => (points ? Math.max(1, Math.round(points / 700)) : null);
