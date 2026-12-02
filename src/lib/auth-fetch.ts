import { supabase } from "@/integrations/supabase/client";

/** fetch vers nos routes /api avec le jeton de session. */
export async function authFetch(url: string, init: RequestInit = {}) {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session) headers.set("authorization", `Bearer ${data.session.access_token}`);
  return fetch(url, { ...init, headers });
}
