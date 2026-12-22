import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Download, EllipsisVertical, ExternalLink, Share, SquarePlus, X } from "lucide-react";
import { currentManifest, installPlatform, standalone, type InstallEvent, type InstallPlatform } from "@/lib/pwa-install";

type NativeInstall = { event: InstallEvent; manifest: string };
type InstallContextValue = { native: NativeInstall | null; installed: boolean; clear: () => void };
const InstallContext = createContext<InstallContextValue>({ native: null, installed: false, clear: () => {} });

/** Écoute dès le montage de la racine, avant l'enregistrement du service worker. */
export function InstallProvider({ children }: { children: ReactNode }) {
  const [native, setNative] = useState<NativeInstall | null>(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setNative({ event: event as InstallEvent, manifest: currentManifest() });
    };
    const onInstalled = () => { setInstalled(true); setNative(null); };
    const mq = window.matchMedia("(display-mode: standalone)");
    const sync = () => setInstalled(standalone());
    sync();
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    mq.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      mq.removeEventListener?.("change", sync);
    };
  }, []);
  return <InstallContext.Provider value={{ native, installed, clear: () => setNative(null) }}>{children}</InstallContext.Provider>;
}

export function InstallPrompt({ name = "BrodIA", logo, manifest = "/manifest.webmanifest" }: {
  name?: string;
  logo?: string | null;
  manifest?: string;
}) {
  const { native, installed, clear } = useContext(InstallContext);
  const [open, setOpen] = useState(false);
  const [platform, setPlatform] = useState<InstallPlatform>("desktop");
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [closed, setClosed] = useState(false);
  const key = "brodia-install-dismissed:" + manifest;
  useEffect(() => {
    if (standalone()) return;
    setPlatform(installPlatform(navigator.userAgent, navigator.maxTouchPoints));
    try { if (sessionStorage.getItem(key) === "1") { setClosed(true); return; } } catch { /* navigateur privé */ }
    const timer = window.setTimeout(() => setOpen(true), 900);
    return () => window.clearTimeout(timer);
  }, [key]);
  const dismiss = () => {
    setClosed(true); setOpen(false);
    try { sessionStorage.setItem(key, "1"); } catch { /* navigateur privé */ }
  };
  const reopen = () => { setClosed(false); setOpen(true); };
  // Ne jamais déclencher une installation préparée pour le manifeste d'un autre atelier.
  const available = native && native.manifest === manifest && currentManifest() === manifest;
  const install = async () => {
    if (!available) { setManual(true); return; }
    setBusy(true);
    try {
      await native.event.prompt();
      const choice = await native.event.userChoice;
      if (choice.outcome === "accepted") dismiss();
      else setManual(true);
    } catch { setManual(true); }
    finally { setBusy(false); clear(); }
  };
  if (installed) return null;
  if (!open || closed) return closed ? (
    <button type="button" onClick={reopen} className="fixed bottom-[max(.75rem,env(safe-area-inset-bottom))] right-3 z-50 flex min-h-11 items-center gap-2 rounded-full border border-primary/40 bg-[#17120f] px-4 py-2.5 text-xs font-bold text-primary shadow-xl" aria-label={"Installer " + name}><Download className="size-4" /> Installer</button>
  ) : null;
  const guided = manual || !available && platform === "ios" || !available && platform === "inapp";
  return (
    <aside role="region" aria-label={"Installer l'application " + name} className="fixed inset-x-3 bottom-[max(.8rem,env(safe-area-inset-bottom))] z-[55] mx-auto max-w-[400px] sm:inset-x-auto sm:right-5 sm:bottom-5 sm:mx-0 sm:w-[400px]">
      <div className="relative overflow-hidden rounded-[1.6rem] border border-orange-400/35 bg-[#161210] p-4 text-[#fffaf5] shadow-[0_16px_65px_-12px_rgba(0,0,0,.85)]">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-orange-400 to-transparent" />
        <button type="button" onClick={dismiss} aria-label="Fermer la carte d'installation" className="absolute right-2.5 top-2.5 grid size-9 place-items-center rounded-full text-neutral-400 hover:bg-white/10"><X className="size-4" /></button>
        <div className="flex items-center gap-3 pr-8">
          <img src={logo || "/icons/icon-192.png"} alt="" width={54} height={54} className="size-[54px] shrink-0 rounded-[14px] bg-white object-contain ring-1 ring-orange-300/40" />
          <div className="min-w-0">
            <p className="text-[15px] font-bold leading-tight">Installer {name}</p>
            <p className="mt-1 text-xs leading-relaxed text-[#bdb4ab]">Retrouvez votre application en un geste, sans passer par une boutique d'applications.</p>
          </div>
        </div>
        {guided && <div className="mt-3 rounded-xl border border-white/10 bg-white/[.04] p-3 text-[12px] leading-relaxed text-[#e2d8ce]" aria-live="polite">
          {platform === "ios" ? <ol className="space-y-2">
            <li className="flex items-center gap-2"><Share className="size-4 shrink-0 text-orange-400" /><span>Dans Safari, touchez <b>Partager</b>.</span></li>
            <li className="flex items-center gap-2"><SquarePlus className="size-4 shrink-0 text-orange-400" /><span>Choisissez <b>Sur l’écran d’accueil</b>, puis Ajouter.</span></li>
          </ol> : platform === "inapp" ? <p className="flex gap-2"><ExternalLink className="mt-0.5 size-4 shrink-0 text-orange-400" /><span>Ouvrez le menu du navigateur intégré puis <b>Ouvrir dans Chrome ou Safari</b>. Vous pourrez ensuite installer l'application.</span></p> : platform === "android" ? <ol className="space-y-2">
            <li className="flex items-center gap-2"><EllipsisVertical className="size-4 shrink-0 text-orange-400" /><span>Ouvrez le menu ⋮ dans Chrome.</span></li>
            <li className="flex items-center gap-2"><SquarePlus className="size-4 shrink-0 text-orange-400" /><span>Choisissez <b>Installer l’application</b> ou Ajouter à l'écran d'accueil.</span></li>
          </ol> : <p className="flex gap-2"><Download className="mt-0.5 size-4 shrink-0 text-orange-400" /><span>Dans Chrome ou Edge, utilisez l'icône d'installation de la barre d'adresse ou le menu Applications. Sur Safari Mac, choisissez Fichier → Ajouter au Dock.</span></p>}
        </div>}
        <div className="mt-4 flex gap-2">
          {(!guided || available) && <button type="button" onClick={() => void install()} disabled={busy} className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#ff9a49] to-[#f46b23] px-3 py-2.5 text-sm font-bold text-[#160e08] disabled:opacity-60"><Download className="size-4" />{busy ? "Installation…" : available ? "Installer" : "Installer l’application"}</button>}
          <button type="button" onClick={dismiss} className="min-h-11 grow rounded-xl border border-white/10 px-4 py-2.5 text-xs font-semibold text-[#d9d0c8]">{guided && !available ? "Compris" : "Plus tard"}</button>
        </div>
      </div>
    </aside>
  );
}
