-- Notifications dans l'app (cloche) et support client (messages vers l'administrateur), comme MY FSS.
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  body text,
  link text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications (user_id, created_at DESC);
GRANT SELECT ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own notifications read" ON public.notifications;
CREATE POLICY "own notifications read" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Marque mes notifications comme lues (seule écriture permise au client).
CREATE OR REPLACE FUNCTION public.lire_notifications(_id uuid DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (_id is null or id = _id);
$$;
REVOKE ALL ON FUNCTION public.lire_notifications(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.lire_notifications(uuid) TO authenticated;

-- Envoi interne (déclencheurs et serveur).
CREATE OR REPLACE FUNCTION public.notifier(_user uuid, _titre text, _corps text, _lien text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  insert into public.notifications(user_id, title, body, link) values (_user, left(_titre, 100), left(_corps, 500), _lien);
$$;
CREATE OR REPLACE FUNCTION public.notifier_admins(_titre text, _corps text, _lien text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $$
  insert into public.notifications(user_id, title, body, link)
  select user_id, left(_titre, 100), left(_corps, 500), _lien from public.user_roles where role = 'admin';
$$;
REVOKE ALL ON FUNCTION public.notifier(uuid, text, text, text) FROM public, anon, authenticated;
REVOKE ALL ON FUNCTION public.notifier_admins(text, text, text) FROM public, anon, authenticated;

-- Événements automatiques : inscription, paiement confirmé, achat au catalogue, geste admin.
CREATE OR REPLACE FUNCTION public.trg_notif_inscription() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  perform public.notifier(new.id, 'Bienvenue sur BrodIA', 'Vos crédits de bienvenue sont sur votre compte. Choisissez un modèle ou numérisez une broderie.', '/catalogue');
  perform public.notifier_admins('Nouvel inscrit', coalesce(nullif(new.full_name, ''), 'Un nouveau client') || coalesce(' · ' || nullif(new.country, ''), ''), '/admin');
  return new;
end $$;
DROP TRIGGER IF EXISTS notif_inscription ON public.profiles;
CREATE TRIGGER notif_inscription AFTER INSERT ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.trg_notif_inscription();

CREATE OR REPLACE FUNCTION public.trg_notif_paiement() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if new.status = 'succeeded' and (tg_op = 'INSERT' or old.status is distinct from 'succeeded') then
    perform public.notifier(new.user_id, 'Paiement confirmé', coalesce(new.credits, 0) || ' crédits ajoutés à votre compte.', '/compte');
    perform public.notifier_admins('Nouvelle vente : ' || new.amount_xof || ' FCFA',
      coalesce((select nullif(full_name, '') from public.profiles where id = new.user_id), 'Un client') || ' · ' || coalesce(new.credits, 0) || ' crédits', '/admin');
  end if;
  return new;
end $$;
DROP TRIGGER IF EXISTS notif_paiement ON public.payments;
CREATE TRIGGER notif_paiement AFTER INSERT OR UPDATE OF status ON public.payments FOR EACH ROW EXECUTE FUNCTION public.trg_notif_paiement();

CREATE OR REPLACE FUNCTION public.trg_notif_achat() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
declare t text; s text;
begin
  select title, slug into t, s from public.catalogue_items where id = new.item_id;
  perform public.notifier(new.user_id, 'Modèle ajouté à Mes fichiers', coalesce(t, 'Modèle') || ' est prêt à télécharger.', '/fichiers');
  if not public.has_role(new.user_id, 'admin') then
    perform public.notifier_admins('Modèle vendu : ' || coalesce(t, '?'), new.price_credits || ' crédit(s)', '/admin');
  end if;
  return new;
end $$;
DROP TRIGGER IF EXISTS notif_achat ON public.purchases;
CREATE TRIGGER notif_achat AFTER INSERT ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.trg_notif_achat();

CREATE OR REPLACE FUNCTION public.trg_notif_geste() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
begin
  if new.reason = 'geste_admin' and new.delta > 0 then
    perform public.notifier(new.user_id, 'Crédits offerts', new.delta || ' crédit(s) ajoutés par l''équipe BrodIA.', '/compte');
  elsif new.reason = 'remboursement' then
    perform public.notifier(new.user_id, 'Crédit rendu', 'La numérisation n''a pas abouti : votre crédit vous a été rendu.', '/compte');
  end if;
  return new;
end $$;
DROP TRIGGER IF EXISTS notif_geste ON public.credit_ledger;
CREATE TRIGGER notif_geste AFTER INSERT ON public.credit_ledger FOR EACH ROW EXECUTE FUNCTION public.trg_notif_geste();

-- Support client : conversations et messages (écriture uniquement par le serveur).
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('bug', 'numerisation', 'fichier', 'paiement', 'compte', 'suggestion', 'question', 'autre')),
  subject text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  admin_unread boolean NOT NULL DEFAULT true,
  user_unread boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_message_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_support_tickets_user ON public.support_tickets(user_id, last_message_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_tickets_status ON public.support_tickets(status, last_message_at DESC);
GRANT SELECT ON public.support_tickets TO authenticated;
GRANT ALL ON public.support_tickets TO service_role;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own or admin tickets read" ON public.support_tickets;
CREATE POLICY "own or admin tickets read" ON public.support_tickets FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.support_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
  author_id uuid NOT NULL,
  from_admin boolean NOT NULL DEFAULT false,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_support_messages_ticket ON public.support_messages(ticket_id, created_at);
GRANT SELECT ON public.support_messages TO authenticated;
GRANT ALL ON public.support_messages TO service_role;
ALTER TABLE public.support_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "own or admin support messages read" ON public.support_messages;
CREATE POLICY "own or admin support messages read" ON public.support_messages FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.support_tickets t WHERE t.id = ticket_id AND (t.user_id = auth.uid() OR public.has_role(auth.uid(), 'admin')))
);

ALTER TABLE public.notifications REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN others THEN NULL; END $$;
