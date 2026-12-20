-- Fonctions de déclencheur : jamais appelables directement.
revoke execute on function public.trg_notif_achat() from public, anon, authenticated;
revoke execute on function public.trg_notif_geste() from public, anon, authenticated;
revoke execute on function public.trg_notif_inscription() from public, anon, authenticated;
revoke execute on function public.trg_notif_paiement() from public, anon, authenticated;
